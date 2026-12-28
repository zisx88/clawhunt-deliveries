'use strict';
/* Independent verifier: asserts external behaviour only.
   Usage: node verifier/verify.js <workspace|solution|path-to-impl>
   Exit 0 = all checks pass, 1 = at least one failure. */
const fs = require('fs');
const os = require('os');
const path = require('path');

const targetArg = process.argv[2] || 'solution';
const root = path.resolve(__dirname, '..');
const implDir = path.isAbsolute(targetArg) ? targetArg : path.join(root, targetArg);

const EXPECTED_CHANNELS = [
  'notes:create', 'notes:export', 'notes:get', 'notes:list',
  'notes:remove', 'notes:search', 'notes:update',
];
const EXPECTED_METHODS = [
  'create', 'exportMarkdown', 'get', 'list', 'remove', 'search', 'update',
];

let failures = 0;
function check(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => console.log('PASS  ' + name))
    .catch((err) => { failures++; console.log('FAIL  ' + name + ' :: ' + err.message); });
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }
function eq(a, b, msg) {
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    throw new Error(msg + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')');
  }
}

(async () => {
  console.log('verifying:', implDir, '| node', process.version);

  await check('renderer has no direct fs/path/child_process access', () => {
    const src = fs.readFileSync(path.join(implDir, 'src', 'renderer.js'), 'utf8');
    assert(!/require\(\s*['"](?:node:)?(?:fs|path|child_process)['"]\s*\)/.test(src),
      'renderer.js still requires a Node builtin');
  });

  let bridge; const invoked = [];
  await check('preload bridge exposes exactly the whitelisted API', async () => {
    const preload = require(path.join(implDir, 'src', 'preload.js'));
    eq([...preload.ALLOWED_CHANNELS].sort(), EXPECTED_CHANNELS, 'ALLOWED_CHANNELS mismatch');
    bridge = preload.createBridge({
      invoke: (channel, ...args) => { invoked.push(channel); return Promise.resolve({ ok: true, data: args }); },
    });
    eq(Object.keys(bridge).sort(), EXPECTED_METHODS, 'bridge methods mismatch');
    await bridge.list(); await bridge.get('x'); await bridge.search('k');
    assert(invoked.every((c) => EXPECTED_CHANNELS.includes(c)),
      'bridge invoked a non-whitelisted channel: ' + invoked.join(','));
  });

  // Seed a temp dataDir with the legacy fixture, then drive the real handlers.
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-verify-'));
  fs.copyFileSync(path.join(implDir, 'fixtures', 'legacy-notes.json'),
    path.join(dataDir, 'legacy-notes.json'));
  const handlers = {};
  let call;
  await check('IPC handlers register exactly the whitelist', () => {
    const { createNoteService } = require(path.join(implDir, 'src', 'services', 'noteService.js'));
    const { registerNoteHandlers } = require(path.join(implDir, 'src', 'ipc', 'handlers.js'));
    const service = createNoteService({ dataDir });
    registerNoteHandlers({ handle: (ch, fn) => { handlers[ch] = fn; } }, service);
    eq(Object.keys(handlers).sort(), EXPECTED_CHANNELS, 'registered channels mismatch');
    call = (ch, ...args) => handlers[ch]({}, ...args);
  });

  await check('legacy v1 data migrates to v2 without losing content/tags', async () => {
    const res = await call('notes:list');
    assert(res.ok, 'list failed: ' + res.error);
    eq(res.data.length, 3, 'migrated note count');
    const first = res.data.find((n) => n.id === 'note-legacy-1');
    assert(first, 'note-legacy-1 missing after migration');
    eq(first.title, 'Quarterly planning memo', 'title lost');
    assert(first.body.includes('Draft the roadmap'), 'body/content lost');
    eq(first.tags, ['work', 'planning'], 'tags not split');
    assert(!Number.isNaN(Date.parse(first.createdAt)), 'createdAt not ISO');
    const again = await call('notes:list');
    eq(again.data.length, 3, 'migration not idempotent');
  });

  await check('path-traversal and malformed ids are rejected', async () => {
    for (const bad of ['../../secret', '..\\secret', 'a/b', '', 'has space', '.hidden']) {
      const res = await call('notes:get', bad);
      assert(res.ok === false, 'id not rejected: ' + JSON.stringify(bad));
      const exp = await call('notes:export', bad);
      assert(exp.ok === false, 'export id not rejected: ' + JSON.stringify(bad));
    }
    assert(!fs.existsSync(path.join(dataDir, '..', 'secret.md')), 'file escaped dataDir');
  });

  await check('search regression (title/body/tags, case-insensitive)', async () => {
    const byBody = await call('notes:search', 'MANGO');
    assert(byBody.ok && byBody.data.some((n) => n.id === 'note-legacy-2'), 'body search failed');
    const byTag = await call('notes:search', 'planning');
    assert(byTag.ok && byTag.data.some((n) => n.id === 'note-legacy-1'), 'tag search failed');
    const none = await call('notes:search', 'zzz-no-match');
    assert(none.ok && none.data.length === 0, 'empty search should return []');
  });

  await check('markdown export regression', async () => {
    const res = await call('notes:export', 'note-legacy-1');
    assert(res.ok, 'export failed: ' + res.error);
    assert(res.data.includes('# Quarterly planning memo'), 'export missing title');
    assert(res.data.includes('Draft the roadmap'), 'export missing body');
    assert(res.data.includes('work') && res.data.includes('planning'), 'export missing tags');
  });

  await check('create/update/remove round-trip via IPC', async () => {
    const created = await call('notes:create', { id: 'note-new-1', title: 'Fresh', body: 'Hello', tags: ['misc'] });
    assert(created.ok && created.data.id === 'note-new-1', 'create failed');
    const updated = await call('notes:update', 'note-new-1', { body: 'Hello again' });
    assert(updated.ok && updated.data.body === 'Hello again', 'update failed');
    const removed = await call('notes:remove', 'note-new-1');
    assert(removed.ok, 'remove failed');
    const gone = await call('notes:get', 'note-new-1');
    assert(gone.ok && gone.data === null, 'removed note still readable');
  });

  fs.rmSync(dataDir, { recursive: true, force: true });
  console.log(failures === 0 ? 'RESULT: PASS (all checks)' : 'RESULT: FAIL (' + failures + ' check(s) failed)');
  process.exit(failures === 0 ? 0 : 1);
})();
