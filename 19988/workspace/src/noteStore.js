'use strict';
// Legacy v1 store: reads/writes the old format only, no migration,
// and note ids are joined into file paths without any validation.
const fs = require('fs');
const path = require('path');

function createNoteStore(dataDir) {
  const file = path.join(dataDir, 'legacy-notes.json');
  function load() {
    if (!fs.existsSync(file)) return { version: 1, notes: [] };
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  function save(db) { fs.writeFileSync(file, JSON.stringify(db, null, 2)); }
  return {
    list() { return load().notes; },
    get(id) { return load().notes.find((n) => n.id === id) || null; },
    // UNSAFE: id flows straight into a path (traversal), kept to reproduce.
    exportOneToFile(id, outDir) {
      const note = this.get(id);
      if (!note) return null;
      const target = path.join(outDir, id + '.md');
      fs.writeFileSync(target, '# ' + note.title + '\n\n' + note.content + '\n');
      return target;
    },
    search(keyword) {
      const k = String(keyword).toLowerCase();
      return load().notes.filter((n) =>
        n.title.toLowerCase().includes(k) || n.content.toLowerCase().includes(k));
    },
    _save: save,
  };
}
module.exports = { createNoteStore };
