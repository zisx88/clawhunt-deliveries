'use strict';
// Refactored main process: context isolation on, node integration off,
// all note access funnelled through the whitelisted IPC handlers.
const path = require('path');
const { createNoteService } = require('./services/noteService');
const { registerNoteHandlers } = require('./ipc/handlers');

function createWindowOptions() {
  return {
    width: 1024,
    height: 720,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  };
}

function wireIpc(ipcMain, dataDir) {
  const service = createNoteService({ dataDir });
  return registerNoteHandlers(ipcMain, service);
}

if (require.main === module) {
  console.log('notes app (headless stub) window options:', createWindowOptions());
}
module.exports = { createWindowOptions, wireIpc };
