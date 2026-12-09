'use strict';
// Modul archivácie (ArchiMate) → služba Archivácia a obnova zápisov, rozhranie REST API.
// DFD proces 5: 5.1 Zmazať zápis, 5.2 Obnoviť zápis, 5.3 Archivovať staršie zápisy.
const { fail, wrap } = require('../util');

const ARCHIVE_INTERVAL_MS = 60 * 60 * 1000; // aktér Čas: kontrola starších zápisov raz za hodinu

module.exports = function archivacia(ctx, app) {
  const { db, auth, notify, entryAudience, isUnlocked, entryAccess, publicEntry, listItem } = ctx;

  // ----- 5.3 Archivovať staršie zápisy – spúšťa aktér Čas (UC.17, S.19) -----
  function archiveOld(now = new Date()) {
    const today = now.toISOString().slice(0, 10);
    const rows = db.prepare(`SELECT e.id, e.diary_id, d.owner_id FROM entries e JOIN diaries d ON d.id = e.diary_id
      WHERE e.archived_at IS NULL AND e.important = 0 AND d.auto_archive_days IS NOT NULL
        AND e.entry_date < date(?, '-' || d.auto_archive_days || ' days')`).all(today);
    const upd = db.prepare(`UPDATE entries SET archived_at = datetime('now'), archive_reason = 'auto' WHERE id = ?`);
    db.transaction(() => rows.forEach((r) => upd.run(r.id)))();
    const owners = new Map();
    rows.forEach((r) => owners.set(r.owner_id, [...(owners.get(r.owner_id) || []), r.diary_id]));
    for (const [owner, diaries] of owners) notify([owner], { type: 'archive.changed', diaryIds: [...new Set(diaries)] });
    return rows.length;
  }

  // ----- 5.1 Zmazať zápis (UC.15 «include» UC.17, S.10) -----
  app.delete('/api/entries/:id', auth, wrap((req, res) => {
    // UC.06 Zmazať zápis «include» UC.14 Archivovať zápis
    const { entry, role } = entryAccess(req, req.params.id);
    if (role !== 'owner') fail(403, 'Mazať môže len autor denníka.');
    const audience = entryAudience(entry.id, entry.owner_id);
    db.prepare(`UPDATE entries SET archived_at = datetime('now'), archive_reason = 'deleted' WHERE id = ?`).run(entry.id);
    notify(audience, { type: 'entry.archived', entryId: entry.id, diaryId: entry.diary_id, origin: req.clientId });
    res.status(204).end();
  }));

  // ----- archív, 5.2 Obnoviť zápis (UC.16) a zmazanie natrvalo -----
  app.get('/api/archive', auth, (req, res) => {
    const diaries = db.prepare('SELECT * FROM diaries WHERE owner_id = ?').all(req.user.id).filter((d) => isUnlocked(req, d));
    if (!diaries.length) return res.json([]);
    const rows = db.prepare(`SELECT e.*, d.name AS diary_name FROM entries_v e JOIN diaries d ON d.id = e.diary_id
      WHERE e.archived_at IS NOT NULL AND e.diary_id IN (${diaries.map(() => '?').join(',')})
      ORDER BY e.archived_at DESC, e.id DESC`).all(...diaries.map((d) => d.id));
    res.json(rows.map(listItem));
  });
  app.get('/api/archive/:id', auth, wrap((req, res) => {
    const { entry, role } = entryAccess(req, req.params.id, { includeArchived: true });
    if (role !== 'owner' || !entry.archived_at) fail(404, 'Zápis v archíve neexistuje.');
    res.json(publicEntry(entry, role));
  }));
  app.post('/api/archive/:id/restore', auth, wrap((req, res) => {
    const { entry, role } = entryAccess(req, req.params.id, { includeArchived: true });
    if (role !== 'owner' || !entry.archived_at) fail(404, 'Zápis v archíve neexistuje.');
    db.prepare(`UPDATE entries SET archived_at = NULL, archive_reason = NULL, version = version + 1 WHERE id = ?`).run(entry.id);
    notify(entryAudience(entry.id, entry.owner_id), { type: 'entry.changed', entryId: entry.id, diaryId: entry.diary_id, origin: req.clientId });
    res.json(publicEntry(entryAccess(req, entry.id).entry, 'owner'));
  }));
  app.delete('/api/archive/:id', auth, wrap((req, res) => {
    const { entry, role } = entryAccess(req, req.params.id, { includeArchived: true });
    if (role !== 'owner' || !entry.archived_at) fail(404, 'Zápis v archíve neexistuje.');
    db.prepare('DELETE FROM entries WHERE id = ?').run(entry.id);
    notify([entry.owner_id], { type: 'archive.changed', diaryIds: [entry.diary_id], origin: req.clientId });
    res.status(204).end();
  }));

  const timer = setInterval(archiveOld, ARCHIVE_INTERVAL_MS);
  archiveOld();
  const stop = () => clearInterval(timer);

  Object.assign(ctx, { archiveOld, stopArchiver: stop });
};
