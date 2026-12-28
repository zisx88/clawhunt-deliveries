# 任务：Electron 桌面笔记应用重构迁移（渲染进程去文件系统直连 + 旧数据格式迁移）

## 背景
一个 Electron 桌面笔记应用的早期版本图省事：渲染进程开了 `nodeIntegration`，
页面代码直接 `require('fs')` 读写磁盘上的笔记文件，笔记 id 直接拼进文件路径。
同时磁盘上还留着上一代（v1）数据格式：正文字段叫 `content`、标签是一个逗号
分隔的字符串、时间是秒级时间戳 `ts`。现在要做一次重构迁移，既堵住安全洞，
又不能丢老用户的数据，还不能弄坏已有的搜索和导出功能。

初始代码在 `workspace/`，可直接用 Node 运行其数据层（Electron 本体不在本题
依赖内，主进程/预加载层以可注入的 mock 接口形式组织，便于独立验收）。

## 目标
1. 渲染进程不再直连文件系统：`src/renderer.js` 不得 `require` `fs`、`path`、
   `child_process`（含 `node:` 前缀写法），只能通过预加载脚本暴露的
   `window.notes` API 工作。
2. 预加载层实行 IPC 白名单：`src/preload.js` 导出 `ALLOWED_CHANNELS` 与
   `createBridge(ipcRenderer)`；bridge 只暴露
   `list/get/create/update/remove/search/exportMarkdown` 七个方法，
   且只调用白名单通道：
   `notes:list`、`notes:get`、`notes:create`、`notes:update`、
   `notes:remove`、`notes:search`、`notes:export`。
3. 主进程服务层：`src/services/noteService.js` 导出
   `createNoteService({ dataDir })`，实现 list/get/create/update/remove/
   search/exportMarkdown；`src/ipc/handlers.js` 导出
   `registerNoteHandlers(ipcMain, service)`，只注册上述白名单通道，
   处理结果统一为信封 `{ ok: true, data }` / `{ ok: false, error }`。
4. 路径穿越防护：笔记 id 只允许 `[A-Za-z0-9_-]+`，含 `../`、斜杠、空值等
   非法 id 必须被拒绝（信封 `ok:false`），不得读写 dataDir 之外文件。
5. 旧数据迁移：dataDir 中存在 v1 格式数据（`fixtures/legacy-notes.json`
   即样例）时，服务首次加载须自动迁移到 v2：
   `content → body`、逗号标签串拆为 `tags` 数组、`ts`（秒）→
   `createdAt/updatedAt`（ISO 字符串），标题与正文内容不得丢失；
   迁移须幂等（重复加载不重复生成、不报错）。
6. 功能回归：关键词搜索（标题/正文/标签，大小写不敏感）与 Markdown 导出
   （含标题、正文、标签）在重构后保持可用。

## 约束
- 不得改动白名单通道名、bridge 方法名与信封格式（验收按外部行为核对）。
- 不引入第三方依赖；仅用 Node 内置模块（Node ≥ 18）。
- 数据文件只写在传入的 `dataDir` 内；全部使用虚构数据。

## 验收标准
1. 任务说明、初始 workspace、参考解、verifier、来源授权说明齐全。
2. 一条命令可启动/复现：`node verifier/verify.js workspace` 稳定复现
   初始问题（失败），`node verifier/verify.js solution` 全部通过。
3. verifier 独立断言外部行为：IPC 白名单、渲染层无 fs 直连、路径穿越被拒、
   旧夹具迁移后内容/标签不丢且幂等、搜索与导出回归（功能+回归+安全）。
4. 不完整实现（如仍直连 fs、跳过迁移、放行穿越 id）必失败；
   不同正确实现只要满足上述外部契约即通过，不绑定内部写法。
5. 全部原创合成代码与虚构数据，无真实数据/凭证/隐私。

## 环境启动方式
```bash
node --version          # ≥ 18
node verifier/verify.js workspace   # 预期：FAIL（复现问题）
node verifier/verify.js solution    # 预期：PASS
```
