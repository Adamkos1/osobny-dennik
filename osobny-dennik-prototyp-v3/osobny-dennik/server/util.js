'use strict';
// Spoločné pomocné funkcie pre všetky moduly servera.
const crypto = require('crypto');

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function hashSecret(secret) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(secret, salt, 32);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}
function verifySecret(secret, stored) {
  if (!stored) return false;
  const [, salt, hash] = stored.split('$');
  const actual = crypto.scryptSync(String(secret), Buffer.from(salt, 'base64'), 32);
  return crypto.timingSafeEqual(actual, Buffer.from(hash, 'base64'));
}
const todayIso = () => new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD v miestnom čase
const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().startsWith(s);

module.exports = { HttpError, fail, wrap, hashSecret, verifySecret, todayIso, validDate };
