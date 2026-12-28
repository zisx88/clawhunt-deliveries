'use strict';
// Registers ONLY the whitelisted IPC channels; every reply is an envelope.
const CHANNELS = {
  'notes:list': (svc) => svc.list(),
  'notes:get': (svc, id) => svc.get(id),
  'notes:create': (svc, input) => svc.create(input || {}),
  'notes:update': (svc, id, patch) => svc.update(id, patch || {}),
  'notes:remove': (svc, id) => svc.remove(id),
  'notes:search': (svc, keyword) => svc.search(keyword),
  'notes:export': (svc, id) => svc.exportMarkdown(id),
};

function registerNoteHandlers(ipcMain, service) {
  for (const [channel, fn] of Object.entries(CHANNELS)) {
    ipcMain.handle(channel, async (_event, ...args) => {
      try {
        return { ok: true, data: fn(service, ...args) };
      } catch (err) {
        return { ok: false, error: String(err && err.message || err) };
      }
    });
  }
  return Object.keys(CHANNELS);
}

module.exports = { registerNoteHandlers, CHANNELS };
