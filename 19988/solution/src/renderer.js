'use strict';
// Refactored renderer: talks only to window.notes (preload bridge).
// No filesystem, no Node builtins, no direct IPC access.
async function refreshList(notesApi) {
  const res = await notesApi.list();
  if (!res.ok) throw new Error(res.error);
  return res.data.map((n) => '<li>' + n.title + '</li>').join('');
}
async function searchAndRender(notesApi, keyword) {
  const res = await notesApi.search(keyword);
  if (!res.ok) throw new Error(res.error);
  return res.data.map((n) => '<li>' + n.title + '</li>').join('');
}
module.exports = { refreshList, searchAndRender };
