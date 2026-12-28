'use strict';
// Main-process note service (v2). Owns all disk access; migrates legacy v1
// data on first load; rejects unsafe ids so nothing escapes dataDir.
const fs = require('fs');
const path = require('path');

const ID_PATTERN = /^[A-Za-z0-9_-]+$/;

function assertValidId(id) {
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
    throw new Error('invalid note id');
  }
}

function migrateV1(db) {
  const notes = (db.notes || []).map((n) => {
    const iso = new Date((n.ts || 0) * 1000).toISOString();
    return {
      id: n.id,
      title: n.title || '',
      body: n.content || '',
      tags: String(n.tag || '').split(',').map((t) => t.trim()).filter(Boolean),
      createdAt: iso,
      updatedAt: iso,
    };
  });
  return { version: 2, notes };
}

function createNoteService({ dataDir }) {
  if (!dataDir) throw new Error('dataDir is required');
  fs.mkdirSync(dataDir, { recursive: true });
  const v2File = path.join(dataDir, 'notes.json');
  const v1File = path.join(dataDir, 'legacy-notes.json');

  function load() {
    if (fs.existsSync(v2File)) {
      const db = JSON.parse(fs.readFileSync(v2File, 'utf8'));
      if (db.version === 2) return db;
      const migrated = migrateV1(db);
      save(migrated);
      return migrated;
    }
    if (fs.existsSync(v1File)) {
      const migrated = migrateV1(JSON.parse(fs.readFileSync(v1File, 'utf8')));
      save(migrated);
      return migrated;
    }
    return { version: 2, notes: [] };
  }
  function save(db) { fs.writeFileSync(v2File, JSON.stringify(db, null, 2)); }

  return {
    list() { return load().notes; },
    get(id) {
      assertValidId(id);
      return load().notes.find((n) => n.id === id) || null;
    },
    create(input) {
      const db = load();
      const now = new Date().toISOString();
      const note = {
        id: input.id || 'note-' + Date.now().toString(36),
        title: String(input.title || ''),
        body: String(input.body || ''),
        tags: Array.isArray(input.tags) ? input.tags.map(String) : [],
        createdAt: now,
        updatedAt: now,
      };
      assertValidId(note.id);
      if (db.notes.some((n) => n.id === note.id)) throw new Error('duplicate note id');
      db.notes.push(note);
      save(db);
      return note;
    },
    update(id, patch) {
      assertValidId(id);
      const db = load();
      const note = db.notes.find((n) => n.id === id);
      if (!note) throw new Error('note not found');
      if (patch.title !== undefined) note.title = String(patch.title);
      if (patch.body !== undefined) note.body = String(patch.body);
      if (patch.tags !== undefined) note.tags = patch.tags.map(String);
      note.updatedAt = new Date().toISOString();
      save(db);
      return note;
    },
    remove(id) {
      assertValidId(id);
      const db = load();
      const before = db.notes.length;
      db.notes = db.notes.filter((n) => n.id !== id);
      if (db.notes.length === before) throw new Error('note not found');
      save(db);
      return { removed: id };
    },
    search(keyword) {
      const k = String(keyword || '').toLowerCase();
      if (!k) return load().notes;
      return load().notes.filter((n) =>
        n.title.toLowerCase().includes(k) ||
        n.body.toLowerCase().includes(k) ||
        n.tags.some((t) => t.toLowerCase().includes(k)));
    },
    exportMarkdown(id) {
      const note = this.get(id);
      if (!note) throw new Error('note not found');
      const tagLine = note.tags.length ? '\nTags: ' + note.tags.join(', ') + '\n' : '';
      return '# ' + note.title + '\n' + tagLine + '\n' + note.body + '\n';
    },
  };
}

module.exports = { createNoteService, migrateV1, ID_PATTERN };
