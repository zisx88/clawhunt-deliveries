'use strict';
// Legacy renderer: reaches straight into the filesystem. The refactor must
// remove this and go through a preload whitelist bridge instead.
const fs = require('fs');
const path = require('path');

function loadNotesFromDisk(dataDir) {
  const file = path.join(dataDir, 'legacy-notes.json');
  return JSON.parse(fs.readFileSync(file, 'utf8')).notes;
}
function renderList(notes) {
  return notes.map((n) => '<li>' + n.title + '</li>').join('');
}
module.exports = { loadNotesFromDisk, renderList };
