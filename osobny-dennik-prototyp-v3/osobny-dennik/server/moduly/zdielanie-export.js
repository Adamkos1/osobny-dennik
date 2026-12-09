'use strict';
// Modul zdieľania a exportu (ArchiMate) → služba Zdieľanie a export zápisov, rozhranie REST API.
// DFD proces 6: 6.1 Zdieľať zápis e-mailom, 6.2 Odoslať zápis do inej aplikácie (v klientovi), 6.3 Exportovať zápisy.
// Externý komponent E-mailová služba (SMTP) → služba Odosielanie e-mailov (server/mailer.js).
const { fail, wrap } = require('../util');
const { entriesToTxt, entriesToPdf, skDate } = require('../export');

module.exports = function zdielanieExport(ctx, app) {
  const { db, auth, notify, ownDiary, requireUnlocked, entryAccess, listItem, sendMail, PUBLIC_URL } = ctx;

  // ----- 6.1 Zdieľať zápis e-mailom (UC.19, S.11) -----
  app.get('/api/entries/:id/shares', auth, wrap((req, res) => {
    const { entry, role } = entryAccess(req, req.params.id);
    if (role !== 'owner') fail(403, 'Zdieľanie spravuje len autor.');
    res.json(db.prepare(`SELECT s.id, s.permission, s.created_at AS createdAt, u.name, u.email FROM shares s
      JOIN users u ON u.id = s.recipient_id WHERE s.entry_id = ? ORDER BY s.id`).all(entry.id));
  }));
  app.post('/api/entries/:id/shares', auth, wrap(async (req, res) => {
    const { entry, role } = entryAccess(req, req.params.id);
    if (role !== 'owner') fail(403, 'Zdieľať môže len autor.');
    const permission = req.body.permission === 'edit' ? 'edit' : 'read';
    const email = String(req.body.email || '').trim().toLowerCase();
    const recipient = db.prepare('SELECT id, name, email FROM users WHERE email = ?').get(email);
    if (!recipient) fail(404, 'Používateľ s týmto e-mailom nemá účet v aplikácii.');
    if (recipient.id === req.user.id) fail(400, 'Zápis nemôžete zdieľať sám so sebou.');
    db.prepare(`INSERT INTO shares (entry_id, recipient_id, permission) VALUES (?, ?, ?)
      ON CONFLICT (entry_id, recipient_id) DO UPDATE SET permission = excluded.permission`).run(entry.id, recipient.id, permission);
    await sendMail({
      to: recipient.email,
      subject: `${req.user.name} s vami zdieľa zápis „${entry.title}“`,
      text: `Dobrý deň, ${recipient.name},\n\n${req.user.name} s vami zdieľa zápis „${entry.title}“ zo dňa ${skDate(entry.entry_date)} `
        + `(${permission === 'edit' ? 'môžete ho čítať aj upravovať' : 'len na čítanie'}).\n\nOtvoriť zápis: ${PUBLIC_URL}/#/shared/${entry.id}\n\nOsobný denník`,
    });
    notify([recipient.id], { type: 'shared.changed' });
    res.status(201).json({ ok: true, recipient: { name: recipient.name, email: recipient.email }, permission });
  }));
  app.delete('/api/shares/:id', auth, wrap((req, res) => {
    const s = db.prepare(`SELECT s.*, d.owner_id FROM shares s JOIN entries e ON e.id = s.entry_id JOIN diaries d ON d.id = e.diary_id WHERE s.id = ?`).get(req.params.id);
    if (!s || s.owner_id !== req.user.id) fail(404, 'Zdieľanie neexistuje.');
    db.prepare('DELETE FROM shares WHERE id = ?').run(s.id);
    notify([s.recipient_id], { type: 'shared.changed' });
    res.status(204).end();
  }));
  app.get('/api/shared-with-me', auth, (req, res) => {
    const rows = db.prepare(`SELECT e.*, d.name AS diary_name, u.name AS owner_name, s.permission FROM shares s
      JOIN entries e ON e.id = s.entry_id JOIN diaries d ON d.id = e.diary_id JOIN users u ON u.id = d.owner_id
      WHERE s.recipient_id = ? AND e.archived_at IS NULL ORDER BY e.entry_date DESC`).all(req.user.id);
    res.json(rows.map((r) => ({ ...listItem(r), ownerName: r.owner_name, permission: r.permission })));
  });

  // ----- 6.3 Exportovať zápisy (UC.21, S.18) – 6.2 (UC.20) rieši klient cez Web Share API -----
  const fileName = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'zapis';
  async function sendExport(res, entries, heading, base, format) {
    if (format === 'pdf') {
      const pdf = await entriesToPdf(entries, heading);
      res.type('application/pdf').attachment(`${base}.pdf`).send(pdf);
    } else {
      res.type('text/plain; charset=utf-8').attachment(`${base}.txt`).send(entriesToTxt(entries, heading));
    }
  }
  app.get('/api/entries/:id/export', auth, wrap(async (req, res) => {
    const { entry } = entryAccess(req, req.params.id);
    await sendExport(res, [entry], null, fileName(entry.title), req.query.format);
  }));
  app.get('/api/diaries/:id/export', auth, wrap(async (req, res) => {
    const d = ownDiary(req, req.params.id);
    requireUnlocked(req, d);
    const rows = db.prepare(`SELECT * FROM entries_v WHERE diary_id = ? AND archived_at IS NULL ORDER BY entry_date, id`).all(d.id);
    if (!rows.length) fail(400, 'Denník neobsahuje žiadne zápisy.');
    await sendExport(res, rows, d.name, fileName(d.name), req.query.format);
  }));
};
