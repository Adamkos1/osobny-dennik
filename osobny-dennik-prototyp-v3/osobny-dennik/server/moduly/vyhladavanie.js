'use strict';
// Modul vyhľadávania (ArchiMate) → služba Vyhľadávanie zápisov, rozhranie REST API.
// DFD proces 4: 4.1 Zostaviť zoznam zápisov, 4.2 Vyhľadať zápisy, 4.3 Zobraziť zápis.
const { wrap } = require('../util');
const { parseQuery, toFtsQuery } = require('../search');

module.exports = function vyhladavanie(ctx, app) {
  const { db, auth, isUnlocked, ownDiary, requireUnlocked, entryAccess, publicEntry, listItem } = ctx;

  // ----- 4.1 Zostaviť zoznam zápisov + triedenie (UC.04, UC.12, UC.13, S.08) -----
  const SORTS = {
    date_desc: 'e.entry_date DESC, e.id DESC',
    date_asc: 'e.entry_date ASC, e.id ASC',
    important: 'e.important DESC, e.entry_date DESC, e.id DESC',
  };
  app.get('/api/diaries/:id/entries', auth, wrap((req, res) => {
    const d = ownDiary(req, req.params.id);
    requireUnlocked(req, d);
    const order = SORTS[req.query.sort] || SORTS.date_desc;
    const rows = db.prepare(`SELECT e.*, d.name AS diary_name FROM entries_v e JOIN diaries d ON d.id = e.diary_id
      WHERE e.diary_id = ? AND e.archived_at IS NULL ORDER BY ${order}`).all(d.id);
    res.json(rows.map(listItem));
  }));

  // ----- 4.3 Zobraziť zápis (UC.09) -----
  app.get('/api/entries/:id', auth, wrap((req, res) => {
    const { entry, role } = entryAccess(req, req.params.id);
    res.json(publicEntry(entry, role));
  }));

  // ----- 4.1 prehľad Dôležité (S.07) -----
  app.get('/api/important', auth, (req, res) => {
    const diaries = db.prepare('SELECT * FROM diaries WHERE owner_id = ?').all(req.user.id).filter((d) => isUnlocked(req, d));
    if (!diaries.length) return res.json([]);
    const rows = db.prepare(`SELECT e.*, d.name AS diary_name FROM entries_v e JOIN diaries d ON d.id = e.diary_id
      WHERE e.important = 1 AND e.archived_at IS NULL AND e.diary_id IN (${diaries.map(() => '?').join(',')})
      ORDER BY e.entry_date DESC, e.id DESC`).all(...diaries.map((d) => d.id));
    res.json(rows.map(listItem));
  });

  // ----- 4.2 Vyhľadať zápisy (UC.14, S.09, S.14) -----
  app.get('/api/search', auth, wrap((req, res) => {
    const started = process.hrtime.bigint();
    const q = parseQuery(req.query.q);
    const diaries = db.prepare('SELECT * FROM diaries WHERE owner_id = ?').all(req.user.id).filter((d) => isUnlocked(req, d));
    const lockedSkipped = db.prepare(`SELECT count(*) FROM diaries WHERE owner_id = ? AND security <> 'none'`).pluck().get(req.user.id)
      - diaries.filter((d) => d.security !== 'none').length;
    if (!diaries.length || (!q.terms.length && !q.from)) return res.json({ query: q, results: [], lockedSkipped });
    const ids = diaries.map((d) => d.id);
    const params = [...ids];
    let dateSql = '';
    if (q.from) { dateSql = ' AND e.entry_date BETWEEN ? AND ?'; params.push(q.from, q.to); }
    let rows;
    if (q.terms.length) {
      rows = db.prepare(`SELECT e.*, d.name AS diary_name,
          snippet(entries_fts, 1, char(1), char(2), '…', 14) AS snip
        FROM entries_fts CROSS JOIN entries_v e ON e.id = entries_fts.rowid JOIN diaries d ON d.id = e.diary_id
        WHERE entries_fts MATCH ? AND e.archived_at IS NULL AND e.diary_id IN (${ids.map(() => '?').join(',')})${dateSql}
        ORDER BY bm25(entries_fts, 5.0, 1.0, 3.0) LIMIT 100`).all(toFtsQuery(q.terms), ...params);
    } else {
      rows = db.prepare(`SELECT e.*, d.name AS diary_name, NULL AS snip FROM entries_v e JOIN diaries d ON d.id = e.diary_id
        WHERE e.archived_at IS NULL AND e.diary_id IN (${ids.map(() => '?').join(',')})${dateSql}
        ORDER BY e.entry_date DESC LIMIT 100`).all(...params);
    }
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    res.set('Server-Timing', `search;dur=${ms.toFixed(1)}`);
    res.json({ query: q, lockedSkipped, results: rows.map((r) => ({ ...listItem(r), snippet: r.snip })) });
  }));
};
