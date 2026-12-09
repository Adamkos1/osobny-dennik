'use strict';
// Modul denníkov a zápisov (ArchiMate) → služba Správa denníkov a zápisov, rozhranie REST API.
// DFD procesy 2 a 3: 2.1 Vytvoriť denník, 2.2 Nastaviť denník, 2.3 Zostaviť prehľad denníkov,
// 3.1 Zapísať zápis, 3.2 Upraviť zápis, 3.3 Vygenerovať kľúčové slová, 3.4 Označiť zápis.
const { fail, wrap, hashSecret, todayIso, validDate } = require('../util');
const { extractKeywords } = require('../keywords');
const { setKeywords } = require('../db');

module.exports = function dennikyZapisy(ctx, app) {
  const { db, auth, notify, entryAudience, ownDiary, requireUnlocked, entryAccess, diaryOut, userCredentials, unlocked, unlockKey, UNLOCK_TTL_MS } = ctx;

  // ---------- výstupné tvary zápisu ----------
  const publicEntry = (e, role) => ({
    id: e.id, diaryId: e.diary_id, diaryName: e.diary_name, title: e.title, body: e.body,
    entryDate: e.entry_date, important: !!e.important, keywords: e.keywords ? e.keywords.split(',') : [],
    version: e.version, createdAt: e.created_at, updatedAt: e.updated_at, updatedByName: e.updated_by_name,
    archivedAt: e.archived_at, archiveReason: e.archive_reason,
    role, ownerName: role === 'owner' ? undefined : e.owner_name,
  });
  const listItem = (e) => ({
    id: e.id, diaryId: e.diary_id, diaryName: e.diary_name, title: e.title,
    preview: e.body.replace(/\s+/g, ' ').slice(0, 160), entryDate: e.entry_date, important: !!e.important,
    keywords: e.keywords ? e.keywords.split(',') : [], archivedAt: e.archived_at, archiveReason: e.archive_reason,
  });

  // ----- 2.3 Zostaviť prehľad denníkov, 2.1 Vytvoriť denník (UC.03, S.03) -----
  app.get('/api/diaries', auth, (req, res) => {
    const rows = db.prepare(`SELECT d.*,
        (SELECT count(*) FROM entries e WHERE e.diary_id = d.id AND e.archived_at IS NULL) AS entry_count,
        (SELECT count(*) FROM entries e WHERE e.diary_id = d.id AND e.archived_at IS NULL AND e.important = 1) AS important_count
      FROM diaries d WHERE d.owner_id = ? ORDER BY d.created_at, d.id`).all(req.user.id);
    res.json(rows.map((d) => {
      const out = diaryOut(req, d);
      if (out.locked) { delete out.entryCount; delete out.importantCount; }
      return out;
    }));
  });
  app.post('/api/diaries', auth, wrap((req, res) => {
    const name = String(req.body.name || '').trim();
    if (!name || name.length > 60) fail(400, 'Názov denníka musí mať 1 až 60 znakov.');
    if (db.prepare('SELECT 1 FROM diaries WHERE owner_id = ? AND name = ?').get(req.user.id, name)) fail(409, 'Denník s týmto názvom už máte.');
    const { lastInsertRowid } = db.prepare('INSERT INTO diaries (owner_id, name) VALUES (?, ?)').run(req.user.id, name);
    notify([req.user.id], { type: 'diaries.changed', origin: req.clientId });
    res.status(201).json(diaryOut(req, ownDiary(req, lastInsertRowid)));
  }));

  // ----- 2.2 Nastaviť denník – zabezpečenie a automatická archivácia (UC.06, S.12, S.16, S.19) -----
  app.put('/api/diaries/:id', auth, wrap((req, res) => {
    const d = ownDiary(req, req.params.id);
    requireUnlocked(req, d);
    const name = req.body.name !== undefined ? String(req.body.name).trim() : d.name;
    if (!name || name.length > 60) fail(400, 'Názov denníka musí mať 1 až 60 znakov.');
    const security = req.body.security ?? d.security;
    if (!['none', 'password', 'biometric'].includes(security)) fail(400, 'Neplatná úroveň zabezpečenia.');
    let lockHash = d.lock_hash;
    if (security === 'password' && (req.body.password || d.security !== 'password')) {
      if (String(req.body.password || '').length < 4) fail(400, 'Heslo denníka musí mať aspoň 4 znaky.');
      lockHash = hashSecret(String(req.body.password));
    }
    if (security === 'biometric' && userCredentials(req.user.id).length === 0) fail(400, 'Najprv si v nastaveniach účtu zaregistrujte biometriu.');
    if (security === 'none') lockHash = null;
    let autoArchive = req.body.autoArchiveDays === undefined ? d.auto_archive_days : req.body.autoArchiveDays;
    autoArchive = autoArchive ? Number(autoArchive) : null;
    if (autoArchive !== null && !(autoArchive >= 30 && autoArchive <= 3650)) fail(400, 'Archivácia musí byť 30 až 3650 dní.');
    db.prepare('UPDATE diaries SET name = ?, security = ?, lock_hash = ?, auto_archive_days = ? WHERE id = ?')
      .run(name, security, lockHash, autoArchive, d.id);
    if (security !== 'none') unlocked.set(unlockKey(req, d.id), Date.now() + UNLOCK_TTL_MS);
    notify([req.user.id], { type: 'diaries.changed', origin: req.clientId });
    res.json(diaryOut(req, ownDiary(req, d.id)));
  }));
  app.delete('/api/diaries/:id', auth, wrap((req, res) => {
    const d = ownDiary(req, req.params.id);
    requireUnlocked(req, d);
    if (db.prepare('SELECT count(*) FROM entries WHERE diary_id = ?').pluck().get(d.id) > 0) fail(409, 'Zmazať možno len prázdny denník.');
    db.prepare('DELETE FROM diaries WHERE id = ?').run(d.id);
    notify([req.user.id], { type: 'diaries.changed', origin: req.clientId });
    res.status(204).end();
  }));

  // ----- 3.1 Zapísať zápis + 3.3 Vygenerovať kľúčové slová (UC.08, S.04, S.06) -----
  function validateEntryInput(body, partial = false) {
    const title = body.title !== undefined ? String(body.title).trim() : undefined;
    const text = body.body !== undefined ? String(body.body) : undefined;
    if (!partial || title !== undefined) if (!title || title.length > 200) fail(400, 'Nadpis je povinný (najviac 200 znakov).');
    if (!partial || text !== undefined) if (!text || !text.trim()) fail(400, 'Text zápisu je povinný.');
    const entryDate = body.entryDate ? String(body.entryDate) : undefined;
    if (entryDate && !validDate(entryDate)) fail(400, 'Neplatný dátum zápisu.');
    return { title, text, entryDate };
  }
  app.post('/api/diaries/:id/entries', auth, wrap((req, res) => {
    const d = ownDiary(req, req.params.id);
    requireUnlocked(req, d);
    const { title, text, entryDate } = validateEntryInput(req.body);
    const { lastInsertRowid } = db.transaction(() => {
      const r = db.prepare(`INSERT INTO entries (diary_id, title, body, entry_date, updated_by)
        VALUES (?, ?, ?, ?, ?)`).run(d.id, title, text, entryDate || todayIso(), req.user.id);
      setKeywords(db, r.lastInsertRowid, extractKeywords(title, text)); // 3.3 Vygenerovať kľúčové slová
      return r;
    })();
    notify([req.user.id], { type: 'entry.changed', entryId: lastInsertRowid, diaryId: d.id, origin: req.clientId });
    res.status(201).json(publicEntry(entryAccess(req, lastInsertRowid).entry, 'owner'));
  }));

  // ----- 3.2 Upraviť zápis (UC.10, S.05) a 3.4 Označiť zápis (UC.11, S.07) -----
  app.put('/api/entries/:id', auth, wrap((req, res) => {
    const { entry, role } = entryAccess(req, req.params.id);
    if (role === 'read') fail(403, 'Zápis je zdieľaný len na čítanie.');
    const input = validateEntryInput(req.body, true);
    if (role === 'edit' && input.entryDate && input.entryDate !== entry.entry_date) fail(403, 'Spolupracovník nemôže meniť dátum zápisu.');
    if (Number(req.body.version) !== entry.version) {
      return res.status(409).json({ error: 'Zápis bol medzitým zmenený na inom zariadení.', current: publicEntry(entry, role) });
    }
    const title = input.title ?? entry.title;
    const text = input.text ?? entry.body;
    const entryDate = role === 'owner' ? (input.entryDate || entry.entry_date) : entry.entry_date;
    db.transaction(() => {
      db.prepare(`UPDATE entries SET title = ?, body = ?, entry_date = ?, version = version + 1,
        updated_at = datetime('now'), updated_by = ? WHERE id = ?`).run(title, text, entryDate, req.user.id, entry.id);
      setKeywords(db, entry.id, extractKeywords(title, text)); // 3.3 Vygenerovať kľúčové slová
    })();
    notify(entryAudience(entry.id, entry.owner_id), { type: 'entry.changed', entryId: entry.id, diaryId: entry.diary_id, origin: req.clientId });
    res.json(publicEntry(entryAccess(req, entry.id).entry, role));
  }));
  app.patch('/api/entries/:id/important', auth, wrap((req, res) => {
    const { entry, role } = entryAccess(req, req.params.id);
    if (role !== 'owner') fail(403, 'Označovať môže len autor denníka.');
    db.prepare(`UPDATE entries SET important = ?, version = version + 1, updated_at = datetime('now') WHERE id = ?`).run(req.body.important ? 1 : 0, entry.id);
    notify([entry.owner_id], { type: 'entry.changed', entryId: entry.id, diaryId: entry.diary_id, origin: req.clientId });
    res.json(publicEntry(entryAccess(req, entry.id).entry, role));
  }));

  Object.assign(ctx, { publicEntry, listItem });
};
