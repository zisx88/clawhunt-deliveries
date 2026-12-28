# Electron 笔记应用重构迁移
背景:旧版渲染进程直连fs读写笔记,id直拼路径;磁盘留v1数据(content/tag逗号串/ts秒)。重构堵安全洞、不丢旧数据、不坏搜索/导出。
目标:1)src/renderer.js 不得 require fs/path/child_process(含 node:),只用 window.notes。2)src/preload.js 导出 ALLOWED_CHANNELS 与 createBridge(ipcRenderer),bridge 仅 list/get/create/update/remove/search/exportMarkdown,只调白名单通道 notes:list/get/create/update/remove/search/export。3)src/services/noteService.js 导出 createNoteService({dataDir});src/ipc/handlers.js 导出 registerNoteHandlers(ipcMain,service) 只注册白名单,回复信封 {ok:true,data}/{ok:false,error}。4)id 仅 [A-Za-z0-9_-]+,穿越/非法 id 拒绝。5)dataDir 有 v1 数据(fixtures/legacy-notes.json 样例)时首载自动迁移 v2:content→body、tag 拆 tags 数组、ts→createdAt/updatedAt ISO,内容不丢、幂等。6)搜索(标题/正文/标签,大小写不敏感)与 Markdown 导出(含标题/正文/标签)回归可用。
约束:通道名/方法名/信封不变;零第三方依赖,Node≥18;只写 dataDir;虚构数据。
验收:五件齐全;verify workspace FAIL复现、solution全PASS;断言白名单/无直连/穿越被拒/迁移不丢幂等/搜索导出回归;不完整必败,合契约的不同实现均过。
