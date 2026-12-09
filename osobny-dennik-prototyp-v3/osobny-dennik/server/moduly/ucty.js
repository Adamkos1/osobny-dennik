'use strict';
// Modul účtov a zabezpečenia (ArchiMate) → služba Správa účtu a prístupu, rozhranie REST API.
// DFD proces 1: 1.1 Zaregistrovať účet, 1.2 Prihlásiť používateľa, 1.3 Zaregistrovať biometriu, 1.4 Odomknúť denník.
const crypto = require('crypto');
const webauthn = require('@simplewebauthn/server');
const { HttpError, fail, wrap, hashSecret, verifySecret } = require('../util');

const UNLOCK_TTL_MS = 10 * 60 * 1000; // odomknutý denník sa po 10 min nečinnosti zamkne

module.exports = function ucty(ctx, app) {
  const { db, RP_ID, ORIGIN } = ctx;

  const unlocked = new Map();    // `${token}:${diaryId}` -> expirácia
  const challenges = new Map();  // kľúč -> { challenge, exp }

  // ---------- relácie a prihlásenie ----------
  function createSession(res, userId) {
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, userId);
    res.cookie('sid', token, { httpOnly: true, sameSite: 'lax', maxAge: 30 * 24 * 3600 * 1000 });
  }
  function userFromToken(token) {
    if (!token) return null;
    return db.prepare(`SELECT u.id, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`).get(token) || null;
  }
  const auth = (req, res, next) => {
    req.user = userFromToken(req.cookies.sid);
    if (!req.user) return next(new HttpError(401, 'Nie ste prihlásený.'));
    req.token = req.cookies.sid;
    req.clientId = req.get('X-Client-Id') || null;
    next();
  };

  // ---------- zabezpečenie denníkov (S.12, S.16) ----------
  const unlockKey = (req, diaryId) => `${req.token}:${diaryId}`;
  function isUnlocked(req, diary) {
    if (diary.security === 'none') return true;
    const key = unlockKey(req, diary.id);
    const exp = unlocked.get(key);
    if (!exp || exp < Date.now()) { unlocked.delete(key); return false; }
    unlocked.set(key, Date.now() + UNLOCK_TTL_MS);
    return true;
  }
  function ownDiary(req, id) {
    const d = db.prepare('SELECT * FROM diaries WHERE id = ? AND owner_id = ?').get(id, req.user.id);
    if (!d) fail(404, 'Denník neexistuje.');
    return d;
  }
  function requireUnlocked(req, diary) {
    if (!isUnlocked(req, diary)) fail(423, `Denník „${diary.name}“ je zamknutý.`);
  }
  function entryAccess(req, entryId, { includeArchived = false } = {}) {
    const e = db.prepare(`SELECT e.*, d.owner_id, d.security, d.name AS diary_name, u.name AS owner_name, ue.name AS updated_by_name
      FROM entries_v e JOIN diaries d ON d.id = e.diary_id JOIN users u ON u.id = d.owner_id
      LEFT JOIN users ue ON ue.id = e.updated_by WHERE e.id = ?`).get(entryId);
    if (!e || (e.archived_at && !includeArchived)) fail(404, 'Zápis neexistuje.');
    if (e.owner_id === req.user.id) {
      requireUnlocked(req, { id: e.diary_id, security: e.security, name: e.diary_name });
      return { entry: e, role: 'owner' };
    }
    if (e.archived_at) fail(404, 'Zápis neexistuje.');
    const share = db.prepare('SELECT permission FROM shares WHERE entry_id = ? AND recipient_id = ?').get(entryId, req.user.id);
    if (!share) fail(404, 'Zápis neexistuje.');
    return { entry: e, role: share.permission };
  }
  const diaryOut = (req, d) => ({
    id: d.id, name: d.name, security: d.security, autoArchiveDays: d.auto_archive_days,
    locked: !isUnlocked(req, d), entryCount: d.entry_count ?? undefined, importantCount: d.important_count ?? undefined,
  });

  // ---------- WebAuthn (biometria, API.03) ----------
  function putChallenge(key, challenge) { challenges.set(key, { challenge, exp: Date.now() + 5 * 60 * 1000 }); }
  function takeChallenge(key) {
    const c = challenges.get(key); challenges.delete(key);
    if (!c || c.exp < Date.now()) fail(400, 'Overenie vypršalo, skúste znova.');
    return c.challenge;
  }
  const userCredentials = (userId) => db.prepare('SELECT * FROM credentials WHERE user_id = ?').all(userId);
  const credDescriptor = (c) => ({ id: c.id, transports: c.transports ? JSON.parse(c.transports) : undefined });
  async function verifyAssertion(response, expectedChallenge, userId) {
    const cred = db.prepare('SELECT * FROM credentials WHERE id = ?').get(response?.id);
    if (!cred || (userId && cred.user_id !== userId)) fail(400, 'Neznámy biometrický kľúč.');
    let result;
    try {
      result = await webauthn.verifyAuthenticationResponse({
        response, expectedChallenge, expectedOrigin: ORIGIN, expectedRPID: RP_ID, requireUserVerification: true,
        credential: { id: cred.id, publicKey: new Uint8Array(cred.public_key), counter: cred.counter, transports: credDescriptor(cred).transports },
      });
    } catch (err) { fail(400, 'Biometrické overenie zlyhalo.'); }
    if (!result.verified) fail(400, 'Biometrické overenie zlyhalo.');
    db.prepare('UPDATE credentials SET counter = ? WHERE id = ?').run(result.authenticationInfo.newCounter, cred.id);
    return cred;
  }

  // ----- 1.1 Zaregistrovať účet (UC.01, S.01), 1.2 Prihlásiť používateľa (UC.02, S.02) -----
  app.post('/api/register', wrap((req, res) => {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!name || name.length > 60) fail(400, 'Zadajte meno (najviac 60 znakov).');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Zadajte platný e-mail.');
    if (password.length < 8) fail(400, 'Heslo musí mať aspoň 8 znakov.');
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) fail(409, 'Účet s týmto e-mailom už existuje.');
    const { lastInsertRowid } = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(name, email, hashSecret(password));
    db.prepare('INSERT INTO diaries (owner_id, name) VALUES (?, ?)').run(lastInsertRowid, 'Môj denník');
    createSession(res, lastInsertRowid);
    res.status(201).json({ id: lastInsertRowid, name, email });
  }));
  app.post('/api/login', wrap((req, res) => {
    const u = db.prepare('SELECT * FROM users WHERE email = ?').get(String(req.body.email || '').trim().toLowerCase());
    if (!u || !verifySecret(String(req.body.password || ''), u.password_hash)) fail(401, 'Nesprávny e-mail alebo heslo.');
    createSession(res, u.id);
    res.json({ id: u.id, name: u.name, email: u.email });
  }));
  app.post('/api/logout', auth, (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
    for (const k of unlocked.keys()) if (k.startsWith(req.token + ':')) unlocked.delete(k);
    res.clearCookie('sid').status(204).end();
  });
  app.get('/api/me', auth, (req, res) => {
    res.json({ ...req.user, passkeys: userCredentials(req.user.id).length });
  });

  // ----- 1.3 Zaregistrovať biometriu (UC.07, S.15) a biometrické prihlásenie (UC.02) -----
  app.post('/api/webauthn/register/options', auth, wrap(async (req, res) => {
    const options = await webauthn.generateRegistrationOptions({
      rpName: 'Osobný denník', rpID: RP_ID, userName: req.user.email, userDisplayName: req.user.name,
      userID: new TextEncoder().encode(`user-${req.user.id}`), attestationType: 'none',
      excludeCredentials: userCredentials(req.user.id).map(credDescriptor),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    });
    putChallenge(`reg:${req.token}`, options.challenge);
    res.json(options);
  }));
  app.post('/api/webauthn/register/verify', auth, wrap(async (req, res) => {
    const expectedChallenge = takeChallenge(`reg:${req.token}`);
    let v;
    try {
      v = await webauthn.verifyRegistrationResponse({ response: req.body, expectedChallenge, expectedOrigin: ORIGIN, expectedRPID: RP_ID, requireUserVerification: true });
    } catch (err) { fail(400, 'Registrácia biometrie zlyhala.'); }
    if (!v.verified) fail(400, 'Registrácia biometrie zlyhala.');
    const c = v.registrationInfo.credential;
    db.prepare('INSERT INTO credentials (id, user_id, public_key, counter, transports) VALUES (?, ?, ?, ?, ?)')
      .run(c.id, req.user.id, Buffer.from(c.publicKey), c.counter, JSON.stringify(c.transports || []));
    res.status(201).json({ passkeys: userCredentials(req.user.id).length });
  }));
  app.post('/api/webauthn/login/options', wrap(async (req, res) => {
    const options = await webauthn.generateAuthenticationOptions({ rpID: RP_ID, userVerification: 'required' });
    const key = crypto.randomBytes(16).toString('hex');
    putChallenge(`login:${key}`, options.challenge);
    res.cookie('wa', key, { httpOnly: true, sameSite: 'strict', maxAge: 5 * 60 * 1000 });
    res.json(options);
  }));
  app.post('/api/webauthn/login/verify', wrap(async (req, res) => {
    const cred = await verifyAssertion(req.body, takeChallenge(`login:${req.cookies.wa}`));
    const u = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(cred.user_id);
    createSession(res, u.id);
    res.clearCookie('wa').json(u);
  }));

  // ----- 1.4 Odomknúť denník (UC.05, S.12, S.16) -----
  app.post('/api/diaries/:id/lock', auth, wrap((req, res) => {
    const d = ownDiary(req, req.params.id);
    unlocked.delete(unlockKey(req, d.id));
    res.json(diaryOut(req, d));
  }));
  app.post('/api/diaries/:id/unlock/options', auth, wrap(async (req, res) => {
    const d = ownDiary(req, req.params.id);
    if (d.security !== 'biometric') fail(400, 'Denník nie je zabezpečený biometriou.');
    const options = await webauthn.generateAuthenticationOptions({
      rpID: RP_ID, userVerification: 'required', allowCredentials: userCredentials(req.user.id).map(credDescriptor),
    });
    putChallenge(`unlock:${req.token}:${d.id}`, options.challenge);
    res.json(options);
  }));
  app.post('/api/diaries/:id/unlock', auth, wrap(async (req, res) => {
    const d = ownDiary(req, req.params.id);
    if (d.security === 'password') {
      if (!verifySecret(String(req.body.password || ''), d.lock_hash)) fail(403, 'Nesprávne heslo denníka.');
    } else if (d.security === 'biometric') {
      await verifyAssertion(req.body.assertion, takeChallenge(`unlock:${req.token}:${d.id}`), req.user.id);
    }
    unlocked.set(unlockKey(req, d.id), Date.now() + UNLOCK_TTL_MS);
    res.json(diaryOut(req, d));
  }));

  Object.assign(ctx, { auth, userFromToken, isUnlocked, ownDiary, requireUnlocked, entryAccess, diaryOut, userCredentials, unlocked, unlockKey, UNLOCK_TTL_MS });
};
