'use strict';
// Preload bridge: the renderer only ever sees these seven methods, and they
// only ever invoke whitelisted channels. No fs/path/electron leaks through.
const ALLOWED_CHANNELS = [
  'notes:list', 'notes:get', 'notes:create', 'notes:update',
  'notes:remove', 'notes:search', 'notes:export',
];

function createBridge(ipcRenderer) {
  const call = (channel) => (...args) => {
    if (!ALLOWED_CHANNELS.includes(channel)) throw new Error('channel not allowed');
    return ipcRenderer.invoke(channel, ...args);
  };
  return Object.freeze({
    list: call('notes:list'),
    get: call('notes:get'),
    create: call('notes:create'),
    update: call('notes:update'),
    remove: call('notes:remove'),
    search: call('notes:search'),
    exportMarkdown: call('notes:export'),
  });
}

// Real Electron wiring (skipped under plain Node / verifier mocks).
try {
  const { contextBridge, ipcRenderer } = require('electron');
  if (contextBridge && ipcRenderer) {
    contextBridge.exposeInMainWorld('notes', createBridge(ipcRenderer));
  }
} catch (_) { /* not running inside Electron */ }

module.exports = { ALLOWED_CHANNELS, createBridge };
