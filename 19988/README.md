# Electron 桌面端 · 重构迁移 · 专家题（ClawHunt #19988）

选题：Electron 桌面笔记应用重构迁移——渲染进程直连文件系统改为
preload IPC 白名单 + 主进程服务层，并兼容迁移旧版 v1 数据格式，
保留搜索/导出功能。

## 交付物清单
- `task.md` — 任务说明（背景/目标/约束/验收标准/启动方式）
- `workspace/` — 初始工程（不安全旧实现 + 虚构旧格式夹具，可独立启动复现）
- `solution/` — 参考解（同结构：preload 白名单、IPC handlers、服务层迁移）
- `verifier/verify.js` — 独立验收脚本（mock Electron 接口，断言外部行为）
- `SOURCE.md` — 来源与授权说明
- `evidence/workspace-verify.log` — 初始工程复现失败的真实运行日志
- `evidence/solution-verify.log` — 参考解全部通过的真实运行日志

## 验证（Node ≥ 18，无第三方依赖）
```bash
node verifier/verify.js workspace   # 预期 FAIL（复现问题）
node verifier/verify.js solution    # 预期 PASS（8 项全过）
```
verifier 覆盖：渲染层无 fs 直连、IPC 通道白名单、路径穿越被拒、
旧夹具迁移内容/标签不丢且幂等、搜索与导出回归、增删改往返。
不完整实现必失败；满足外部契约的不同正确实现均可通过。
