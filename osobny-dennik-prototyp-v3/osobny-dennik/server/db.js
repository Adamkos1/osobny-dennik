'use strict';
// Vstavaná SQLite v Node.js (node:sqlite) – netreba kompilovať natívny modul.
const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 60),
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS credentials (
  id          TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key  BLOB NOT NULL,
  counter     INTEGER NOT NULL DEFAULT 0,
  transports  TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- číselníky (logický model: UROVEN_ZABEZPECENIA, OPRAVNENIE, DOVOD_ARCHIVACIE)
CREATE TABLE IF NOT EXISTS security_levels (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS permissions (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS archive_reasons (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL
);
INSERT OR IGNORE INTO security_levels VALUES ('none', 'bez zabezpečenia'), ('password', 'heslo denníka'), ('biometric', 'biometria');
INSERT OR IGNORE INTO permissions VALUES ('read', 'len na čítanie'), ('edit', 'aj na úpravu');
INSERT OR IGNORE INTO archive_reasons VALUES ('deleted', 'zmazaný autorom'), ('auto', 'automaticky archivovaný');

CREATE TABLE IF NOT EXISTS diaries (
  id                INTEGER PRIMARY KEY,
  owner_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name              TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 60),
  security          TEXT NOT NULL DEFAULT 'none' REFERENCES security_levels(code),
  lock_hash         TEXT,
  auto_archive_days INTEGER CHECK (auto_archive_days IS NULL OR auto_archive_days BETWEEN 30 AND 3650),
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (security <> 'password' OR lock_hash IS NOT NULL),
  UNIQUE (owner_id, name)
);

CREATE TABLE IF NOT EXISTS entries (
  id             INTEGER PRIMARY KEY,
  diary_id       INTEGER NOT NULL REFERENCES diaries(id) ON DELETE CASCADE,
  title          TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
  body           TEXT NOT NULL CHECK (length(trim(body)) >= 1),
  entry_date     TEXT NOT NULL CHECK (entry_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  important      INTEGER NOT NULL DEFAULT 0 CHECK (important IN (0, 1)),
  archived_at    TEXT,
  archive_reason TEXT REFERENCES archive_reasons(code),
  version        INTEGER NOT NULL DEFAULT 1,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by     INTEGER REFERENCES users(id),
  CHECK ((archived_at IS NULL) = (archive_reason IS NULL))
);
CREATE INDEX IF NOT EXISTS ix_entries_diary ON entries (diary_id, archived_at, entry_date);

CREATE TABLE IF NOT EXISTS shares (
  id           INTEGER PRIMARY KEY,
  entry_id     INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission   TEXT NOT NULL REFERENCES permissions(code),
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (entry_id, recipient_id)
);

CREATE TRIGGER IF NOT EXISTS shares_not_owner BEFORE INSERT ON shares
WHEN NEW.recipient_id = (SELECT d.owner_id FROM entries e JOIN diaries d ON d.id = e.diary_id WHERE e.id = NEW.entry_id)
BEGIN SELECT RAISE(ABORT, 'share_to_owner'); END;

-- kľúčové slová (logický model: KLUCOVE_SLOVO a väzobná tabuľka ZAPIS_SLOVO pre vzťah M:N)
CREATE TABLE IF NOT EXISTS keywords (
  id   INTEGER PRIMARY KEY,
  word TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS entry_keywords (
  entry_id   INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  keyword_id INTEGER NOT NULL REFERENCES keywords(id) ON DELETE CASCADE,
  PRIMARY KEY (entry_id, keyword_id)
);
CREATE INDEX IF NOT EXISTS ix_entry_keywords_keyword ON entry_keywords (keyword_id);

-- pohľad: zápis spolu s jeho kľúčovými slovami (v poradí podľa váhy)
CREATE VIEW IF NOT EXISTS entries_v AS
SELECT e.*, COALESCE((SELECT group_concat(word, ',') FROM (
    SELECT k.word FROM entry_keywords ek JOIN keywords k ON k.id = ek.keyword_id
    WHERE ek.entry_id = e.id ORDER BY ek.rowid)), '') AS keywords
FROM entries e;

-- fulltextový index pre vyhľadávanie (S.09): nadpis, text a kľúčové slová bez diakritiky
CREATE VIRTUAL TABLE IF NOT EXISTS entries_fts USING fts5(
  title, body, keywords,
  tokenize = 'unicode61 remove_diacritics 2'
);
CREATE TRIGGER IF NOT EXISTS entries_ad AFTER DELETE ON entries BEGIN
  DELETE FROM entries_fts WHERE rowid = OLD.id;
END;
`;

// Tenký obal, ktorý poskytuje pohodlné API: prepare().get/all/run, pluck() a transaction().
class Statement {
  constructor(stmt, pluck = false) { this.stmt = stmt; this.isPluck = pluck; }
  pluck() { return new Statement(this.stmt, true); }
  run(...args) {
    const r = this.stmt.run(...args);
    return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
  }
  get(...args) {
    const row = this.stmt.get(...args);
    if (row === undefined) return undefined;
    return this.isPluck ? Object.values(row)[0] : { ...row };
  }
  all(...args) {
    const rows = this.stmt.all(...args);
    return this.isPluck ? rows.map((r) => Object.values(r)[0]) : rows.map((r) => ({ ...r }));
  }
}

class Db {
  constructor(file) {
    this.raw = new DatabaseSync(file);
    this.cache = new Map();
  }
  prepare(sql) {
    if (!this.cache.has(sql)) this.cache.set(sql, this.raw.prepare(sql));
    return new Statement(this.cache.get(sql));
  }
  exec(sql) { this.raw.exec(sql); }
  transaction(fn) {
    return (...args) => {
      this.raw.exec('BEGIN');
      try { const r = fn(...args); this.raw.exec('COMMIT'); return r; } catch (e) { this.raw.exec('ROLLBACK'); throw e; }
    };
  }
  close() { this.raw.close(); }
}

// uloží kľúčové slová zápisu do tabuliek keywords / entry_keywords a obnoví fulltextový index
function setKeywords(db, entryId, words) {
  db.prepare('DELETE FROM entry_keywords WHERE entry_id = ?').run(entryId);
  for (const w of words) {
    db.prepare('INSERT OR IGNORE INTO keywords (word) VALUES (?)').run(w);
    const kid = db.prepare('SELECT id FROM keywords WHERE word = ?').pluck().get(w);
    db.prepare('INSERT OR IGNORE INTO entry_keywords (entry_id, keyword_id) VALUES (?, ?)').run(entryId, kid);
  }
  reindexEntry(db, entryId);
}

function reindexEntry(db, entryId) {
  db.prepare('DELETE FROM entries_fts WHERE rowid = ?').run(entryId);
  db.prepare('INSERT INTO entries_fts (rowid, title, body, keywords) SELECT id, title, body, keywords FROM entries_v WHERE id = ?').run(entryId);
}

function openDb(file) {
  const db = new Db(file);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(SCHEMA);
  return db;
}

module.exports = { setKeywords, reindexEntry, openDb };
