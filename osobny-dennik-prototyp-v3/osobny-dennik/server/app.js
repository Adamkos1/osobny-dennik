'use strict';
// Aplikačný server (ArchiMate: komponent Aplikačný server) – skladá sa zo šiestich modulov
// a poskytuje rozhrania REST API (/api/...) a WebSocket (/ws) pre Webový klient (PWA, priečinok public/).
const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const cookieParser = require('cookie-parser');
const { openDb } = require('./db');
const { createMailer } = require('./mailer');
const { HttpError } = require('./util');

const MODULY = [
  require('./moduly/synchronizacia'),   // proces 7
  require('./moduly/ucty'),             // proces 1
  require('./moduly/denniky-zapisy'),   // procesy 2 a 3
  require('./moduly/vyhladavanie'),     // proces 4
  require('./moduly/archivacia'),       // proces 5
  require('./moduly/zdielanie-export'), // proces 6
];

function createServer(opts = {}) {
  const port = opts.port ?? 3000;
  const dataDir = opts.dataDir || path.join(__dirname, '..', 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  // verejná adresa aplikácie – na hostingu Render sa doplní automaticky (RENDER_EXTERNAL_URL)
  const ORIGIN = (process.env.ORIGIN || process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`).replace(/\/$/, '');
  const dbFile = opts.dbFile || path.join(dataDir, 'dennik.db');
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });
  const ctx = {
    db: openDb(dbFile),
    sendMail: createMailer(path.join(dataDir, 'outbox')),
    RP_ID: process.env.RP_ID || new URL(ORIGIN).hostname, // doména pre biometriu (WebAuthn)
    ORIGIN,
    PUBLIC_URL: process.env.PUBLIC_URL || ORIGIN,
  };

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // za proxy hostingu (HTTPS)
  app.use(express.json({ limit: '6mb' }));
  app.use(cookieParser());
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.get('/vendor/simplewebauthn.js', (req, res) =>
    res.sendFile(path.join(__dirname, '..', 'node_modules', '@simplewebauthn', 'browser', 'dist', 'bundle', 'index.umd.min.js')));

  for (const modul of MODULY) modul(ctx, app);

  // ----- chyby -----
  app.use('/api', (req, res) => res.status(404).json({ error: 'Neznáma požiadavka.' }));
  app.use((err, req, res, next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Zápis je príliš veľký (limit 5 MB).' });
    if (String(err.message).includes('share_to_owner')) return res.status(400).json({ error: 'Zápis nemôžete zdieľať sám so sebou.' });
    console.error(err);
    res.status(500).json({ error: 'Neočakávaná chyba servera.' });
  });

  // ----- HTTP + WebSocket -----
  const server = http.createServer(app);
  const stopSync = ctx.attachSync(server);

  function close() {
    stopSync(); ctx.stopArchiver();
    return new Promise((r) => server.close(() => { ctx.db.close(); r(); }));
  }

  return { app, server, db: ctx.db, archiveOld: ctx.archiveOld, close, port, origin: ORIGIN };
}

module.exports = { createServer };
