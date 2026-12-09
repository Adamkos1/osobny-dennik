'use strict';
// Modul synchronizácie (ArchiMate: Modul synchronizácie → služba Synchronizácia zmien, rozhranie WebSocket).
// DFD proces 7: 7.1 Určiť adresátov zmeny, 7.2 Doručiť zmenu. Požiadavka S.13.
const { WebSocketServer } = require('ws');

module.exports = function synchronizacia(ctx) {
  const { db } = ctx;
  const sockets = new Map();     // userId -> Set<WebSocket>

  // 7.2 Doručiť zmenu
  function notify(userIds, msg) {
    const payload = JSON.stringify(msg);
    for (const uid of new Set(userIds)) {
      for (const ws of sockets.get(uid) || []) if (ws.readyState === 1) ws.send(payload);
    }
  }
  // 7.1 Určiť adresátov zmeny – autor a všetci, s ktorými je zápis zdieľaný
  const entryAudience = (entryId, ownerId) => [
    ownerId,
    ...db.prepare('SELECT recipient_id FROM shares WHERE entry_id = ?').pluck().all(entryId),
  ];

  // pripojenie WebSocket k HTTP serveru (overenie relácie cez cookie)
  function attach(server) {
    const wss = new WebSocketServer({ noServer: true });
    server.on('upgrade', (req, socket, head) => {
      const cookies = Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=').map(decodeURIComponent)));
      const user = req.url === '/ws' ? ctx.userFromToken(cookies.sid) : null;
      if (!user) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); socket.destroy(); return; }
      wss.handleUpgrade(req, socket, head, (ws) => {
        if (!sockets.has(user.id)) sockets.set(user.id, new Set());
        sockets.get(user.id).add(ws);
        ws.isAlive = true;
        ws.on('pong', () => { ws.isAlive = true; });
        ws.on('close', () => sockets.get(user.id)?.delete(ws));
        ws.send(JSON.stringify({ type: 'hello' }));
      });
    });
    const heartbeat = setInterval(() => {
      for (const set of sockets.values()) for (const ws of set) {
        if (!ws.isAlive) { ws.terminate(); continue; }
        ws.isAlive = false; ws.ping();
      }
    }, 30000);
    return () => {
      clearInterval(heartbeat);
      for (const set of sockets.values()) for (const ws of set) ws.terminate();
    };
  }

  Object.assign(ctx, { notify, entryAudience, attachSync: attach });
};
