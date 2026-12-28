'use strict';
// Legacy main process: nodeIntegration left ON, renderer talks to disk itself.
// This is the insecure starting point the task asks to refactor away.
function createWindowOptions() {
  return {
    width: 1024,
    height: 720,
    webPreferences: { nodeIntegration: true, contextIsolation: false },
  };
}
if (require.main === module) {
  console.log('legacy notes app (headless stub) window options:', createWindowOptions());
}
module.exports = { createWindowOptions };
