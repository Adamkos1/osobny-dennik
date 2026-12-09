'use strict';
// Automatické testy aplikačnej logiky nad dočasnou databázou (node --test).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServer } = require('../server/app');
const { extractKeywords } = require('../server/keywords');
const { parseQuery } = require('../server/search');

let srv; let base; let dir;

test.before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dennik-test-'));
  srv = createServer({ port: 0, dataDir: dir });
  await new Promise((r) => srv.server.listen(0, r));
  base = `http://127.0.0.1:${srv.server.address().port}`;
});
test.after(async () => { await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); });

function client() {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body && JSON.stringify(body) });
    const set = res.headers.getSetCookie?.() || [];
    const sid = set.find((c) => c.startsWith('sid='));
    if (sid) cookie = sid.split(';')[0];
    const text = await res.text();
    let data = null; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data, headers: res.headers };
  };
}
let n = 0;
async function newUser(name = 'Test') {
  const c = client();
  const email = `u${++n}@example.com`;
  const r = await c('POST', '/api/register', { name, email, password: 'heslo1234' });
  assert.equal(r.status, 201);
  const diaries = await c('GET', '/api/diaries');
  return { c, email, diaryId: diaries.data[0].id };
}

test('kľúčové slová sa generujú z obsahu a zlučujú tvary slov', () => {
  const k = extractKeywords('Výlet na Rysy', 'Na Rysoch bolo krásne. Z Rysov je výhľad do Poľska. Výlet sa vydaril.');
  assert.ok(k.includes('výlet'));
  assert.equal(k.filter((w) => w.startsWith('rys')).length, 1);
});

test('vyhľadávací dopyt automaticky rozpozná dátum a slová', () => {
  const q = parseQuery('10.2026 chata', new Date(2026, 9, 12));
  assert.deepEqual([q.from, q.to, q.terms], ['2026-10-01', '2026-10-31', ['chata']]);
  assert.equal(parseQuery('12.10.2026').from, '2026-10-12');
  assert.equal(parseQuery('včera', new Date(2026, 9, 12)).from, '2026-10-11');
});

test('zápis vyžaduje nadpis aj text, dátum je voliteľný', async () => {
  const { c, diaryId } = await newUser();
  assert.equal((await c('POST', `/api/diaries/${diaryId}/entries`, { title: '', body: 'x' })).status, 400);
  assert.equal((await c('POST', `/api/diaries/${diaryId}/entries`, { title: 'x', body: '   ' })).status, 400);
  const r = await c('POST', `/api/diaries/${diaryId}/entries`, { title: 'Dnes', body: 'Text' });
  assert.equal(r.status, 201);
  assert.equal(r.data.entryDate, new Date().toLocaleDateString('sv-SE'));
});

test('dlhý zápis (1 milión znakov) sa uloží bez obmedzenia', async () => {
  const { c, diaryId } = await newUser();
  const body = 'Slovo '.repeat(170000);
  const r = await c('POST', `/api/diaries/${diaryId}/entries`, { title: 'Dlhý', body });
  assert.equal(r.status, 201);
  assert.equal((await c('GET', `/api/entries/${r.data.id}`)).data.body.length, body.length);
});

test('vyhľadávanie ignoruje diakritiku a nájde iné tvary slova', async () => {
  const { c, diaryId } = await newUser();
  await c('POST', `/api/diaries/${diaryId}/entries`, { title: 'Hory', body: 'Boli sme v Tatrách na chate.', entryDate: '2026-09-05' });
  await c('POST', `/api/diaries/${diaryId}/entries`, { title: 'Škola', body: 'Prednáška o prípadoch použitia.', entryDate: '2026-10-01' });
  assert.equal((await c('GET', '/api/search?q=tatry')).data.results.length, 1);
  assert.equal((await c('GET', '/api/search?q=pripad')).data.results[0].title, 'Škola');
  assert.equal((await c('GET', '/api/search?q=9.2026')).data.results[0].title, 'Hory');
  assert.equal((await c('GET', '/api/search?q=10.2026 tatry')).data.results.length, 0);
});

test('zmazaný zápis sa archivuje a dá sa obnoviť', async () => {
  const { c, diaryId } = await newUser();
  const e = (await c('POST', `/api/diaries/${diaryId}/entries`, { title: 'Na zmazanie', body: 'obsah' })).data;
  assert.equal((await c('DELETE', `/api/entries/${e.id}`)).status, 204);
  assert.equal((await c('GET', `/api/diaries/${diaryId}/entries`)).data.length, 0);
  const archive = (await c('GET', '/api/archive')).data;
  assert.equal(archive[0].archiveReason, 'deleted');
  assert.equal((await c('POST', `/api/archive/${e.id}/restore`)).status, 200);
  assert.equal((await c('GET', `/api/diaries/${diaryId}/entries`)).data.length, 1);
});

test('aktér Čas archivuje staršie zápisy okrem dôležitých', async () => {
  const { c, diaryId } = await newUser();
  await c('PUT', `/api/diaries/${diaryId}`, { autoArchiveDays: 183 });
  const old = (await c('POST', `/api/diaries/${diaryId}/entries`, { title: 'Starý', body: 'a', entryDate: '2024-01-01' })).data;
  const imp = (await c('POST', `/api/diaries/${diaryId}/entries`, { title: 'Starý dôležitý', body: 'b', entryDate: '2024-01-02' })).data;
  await c('PATCH', `/api/entries/${imp.id}/important`, { important: true });
  srv.archiveOld();
  const left = (await c('GET', `/api/diaries/${diaryId}/entries`)).data.map((e) => e.id);
  assert.deepEqual(left, [imp.id]);
  assert.equal((await c('GET', '/api/archive')).data.find((e) => e.id === old.id).archiveReason, 'auto');
});

test('zamknutý denník nevydá zápisy bez hesla', async () => {
  const { c, diaryId } = await newUser();
  await c('POST', `/api/diaries/${diaryId}/entries`, { title: 'Tajné', body: 'tajomstvo' });
  assert.equal((await c('PUT', `/api/diaries/${diaryId}`, { security: 'password', password: '1234' })).status, 200);
  await c('POST', `/api/diaries/${diaryId}/lock`);
  assert.equal((await c('GET', `/api/diaries/${diaryId}/entries`)).status, 423);
  assert.equal((await c('GET', '/api/search?q=tajomstvo')).data.results.length, 0);
  assert.equal((await c('POST', `/api/diaries/${diaryId}/unlock`, { password: 'zle' })).status, 403);
  assert.equal((await c('POST', `/api/diaries/${diaryId}/unlock`, { password: '1234' })).status, 200);
  assert.equal((await c('GET', `/api/diaries/${diaryId}/entries`)).data.length, 1);
});

test('biometriu denníka nemožno zapnúť bez zaregistrovaného zariadenia', async () => {
  const { c, diaryId } = await newUser();
  assert.equal((await c('PUT', `/api/diaries/${diaryId}`, { security: 'biometric' })).status, 400);
});

test('zdieľanie: čitateľ len číta, spolupracovník upravuje text', async () => {
  const author = await newUser('Autor');
  const reader = await newUser('Čitateľ');
  const collab = await newUser('Spolupracovník');
  const e = (await author.c('POST', `/api/diaries/${author.diaryId}/entries`, { title: 'Spoločný', body: 'text' })).data;
  assert.equal((await author.c('POST', `/api/entries/${e.id}/shares`, { email: reader.email, permission: 'read' })).status, 201);
  assert.equal((await author.c('POST', `/api/entries/${e.id}/shares`, { email: collab.email, permission: 'edit' })).status, 201);
  assert.equal((await author.c('POST', `/api/entries/${e.id}/shares`, { email: author.email })).status, 400);
  assert.equal((await reader.c('GET', `/api/entries/${e.id}`)).data.role, 'read');
  assert.equal((await reader.c('PUT', `/api/entries/${e.id}`, { body: 'zmena', version: 1 })).status, 403);
  assert.equal((await collab.c('PUT', `/api/entries/${e.id}`, { body: 'doplnený text', version: 1 })).status, 200);
  assert.equal((await collab.c('DELETE', `/api/entries/${e.id}`)).status, 403);
  // evidencia, kto zápis naposledy upravil (S.05)
  assert.equal((await author.c('GET', `/api/entries/${e.id}`)).data.updatedByName, 'Spolupracovník');
  assert.equal(fs.readdirSync(path.join(dir, 'outbox')).length >= 2, true);
});

test('súbežná úprava z dvoch zariadení vráti konflikt 409', async () => {
  const { c, diaryId } = await newUser();
  const e = (await c('POST', `/api/diaries/${diaryId}/entries`, { title: 'Verzia', body: 'v1' })).data;
  assert.equal((await c('PUT', `/api/entries/${e.id}`, { body: 'z mobilu', version: 1 })).status, 200);
  const r = await c('PUT', `/api/entries/${e.id}`, { body: 'z počítača', version: 1 });
  assert.equal(r.status, 409);
  assert.equal(r.data.current.body, 'z mobilu');
});

test('export do TXT a PDF zachová diakritiku', async () => {
  const { c, diaryId } = await newUser();
  const e = (await c('POST', `/api/diaries/${diaryId}/entries`, { title: 'Ťažký deň', body: 'Čučoriedky, ľad, ôsmy' })).data;
  const txt = await c('GET', `/api/entries/${e.id}/export?format=txt`);
  assert.match(txt.data, /Čučoriedky, ľad, ôsmy/);
  const pdf = await fetch(`${base}/api/diaries/${diaryId}/export?format=pdf`, { headers: { cookie: '' } });
  assert.equal(pdf.status, 401);
  const res = await c('GET', `/api/entries/${e.id}/export?format=pdf`);
  assert.equal(res.headers.get('content-type'), 'application/pdf');
});

test('kľúčové slová sú uložené v tabuľkách keywords a entry_keywords (M:N) a dajú sa vyhľadať', async () => {
  const { c, diaryId } = await newUser();
  const a = (await c('POST', `/api/diaries/${diaryId}/entries`, { title: 'Lyžovačka', body: 'Lyžovačka na Chopku, lyžovačka bola super.' })).data;
  const b = (await c('POST', `/api/diaries/${diaryId}/entries`, { title: 'Ďalšia lyžovačka', body: 'Znova lyžovačka v Jasnej.' })).data;
  const shared = srv.db.prepare(`SELECT count(DISTINCT ek.entry_id) FROM entry_keywords ek JOIN keywords k ON k.id = ek.keyword_id
    WHERE ek.entry_id IN (?, ?) AND k.word = ?`).pluck().get(a.id, b.id, a.keywords[0]);
  assert.equal(shared, 2); // jedno slovo opisuje dva zápisy
  assert.equal((await c('GET', `/api/search?q=${encodeURIComponent(a.keywords[0])}`)).data.results.length, 2);
  // číselník: neexistujúce oprávnenie databáza odmietne (referenčná integrita)
  assert.throws(() => srv.db.prepare("INSERT INTO shares (entry_id, recipient_id, permission) VALUES (?, 1, 'admin')").run(a.id));
});

test('registrácia a prihlásenie: úspech, duplicitný e-mail a nesprávne heslo sú odmietnuté (UC.01, UC.02)', async () => {
  const c = client();
  assert.equal((await c('POST', '/api/register', { name: 'Ema', email: 'ema@example.com', password: 'heslo1234' })).status, 201);
  const dup = await client()('POST', '/api/register', { name: 'Ema 2', email: 'EMA@example.com', password: 'heslo1234' });
  assert.equal(dup.status, 409);
  assert.equal((await client()('POST', '/api/register', { name: 'Kratke', email: 'k@example.com', password: '123' })).status, 400);
  const bad = await client()('POST', '/api/login', { email: 'ema@example.com', password: 'zleheslo' });
  assert.equal(bad.status, 401);
  assert.equal(bad.data.error, 'Nesprávny e-mail alebo heslo.');
  const ok = client();
  assert.equal((await ok('POST', '/api/login', { email: 'ema@example.com', password: 'heslo1234' })).status, 200);
  assert.equal((await ok('GET', '/api/me')).data.name, 'Ema');
});

test('denník: vytvorenie, duplicitný názov a zmazanie neprázdneho denníka (UC.03)', async () => {
  const { c, diaryId } = await newUser();
  const d = await c('POST', '/api/diaries', { name: 'Škola' });
  assert.equal(d.status, 201);
  assert.equal((await c('POST', '/api/diaries', { name: 'Škola' })).status, 409);
  assert.equal((await c('POST', '/api/diaries', { name: '' })).status, 400);
  await c('POST', `/api/diaries/${diaryId}/entries`, { title: 'A', body: 'B' });
  assert.equal((await c('DELETE', `/api/diaries/${diaryId}`)).status, 409);
});
