# 0.5.0 GSD 状态与交接

**日期**：2026-11-27（Asia/Shanghai）

**当前阶段**：Phase 1、2 的现有实现与验证成果通过教学审核。Phase 3 已完成 Plan / Execute / Verify，待教学审核。真实 Network / Performance 定量采样并入 Phase 4。

## Git 恢复

- 工作目录为 `D:\1Acommon3\DoingProject\ChatGPTContextMonitor`。开始时本地 `main` 工作区干净，基线 HEAD 为 `e8a1a50eff398a3febcae531b608a153cc85bc7a`，提交为产品 README 与截图。
- GitHub 默认分支为 `main`，实时查询得到远端 HEAD 为 `ebac1cf743aee09da856516aed13063a4d77d40e`。本地 `github-main` 跟踪它。两个 `main` 基线无共同祖先，远端为独立初始化提交。基线树差异仅为四个本地历史说明文件。源码、依赖及测试一致。本轮以本地维护历史为基线，保留分支关系。
- `manifest.json`、`package.json` 与线上初始提交均对应 v0.4.2。提交和版本号存在，未发现本地发行标签。通过 GitHub 元数据确认仓库为 `PRIVATE`。
- 本项目工作区和可访问的本地 Git 引用未发现既有 STATE、HANDOFF、PROJECT、REQUIREMENTS 或 ROADMAP。现行依据为 [README](../README.md) 和代码。历史依据为 [GSD 使用说明](../GSD-使用说明.md)、[v0.3.0 验收记录](../PHASE-GSD-OBSERVATION-VERIFICATION.md) 和 [对话上限观察](../CHAT-LIMIT-OBSERVATIONS.md)。其中旧验收记录是当时的结果，不能作为当前通过证明。此次 STATE 同时承担交接。

## 验证记录

| 检查 | 结果 |
| --- | --- |
| `npm.cmd run check` | Node v24.20.0，语法检查和 34/34 用例通过。 |
| 原版 `npm.cmd run test:browser` | 初始环境缺 Playwright。在仓库外临时安装 Playwright 1.65.1，默认 Headless Shell 等不到扩展 worker。显式指定 Chrome for Testing 159.0.8154.6 的完整浏览器后，worker 和首轮分支统计通过。脚本在第 97 行失败，旧断言要求新对话显示 `0`，当前 UI 显示 `—`。另有旧浮窗 title 断言。 |
| 临时诊断副本 | 在仓库外临时对齐缺省显示及旧 title 断言后，完成合成浏览器用例，覆盖真实 worker、合成 1,000 条消息、URL-only SPA 切换、取消、503、429 及 1000→100 请求回退。脚本的单次 rAF 探针四舍五入为 0 ms，此值不提供帧间隔分布或真实对话性能结论。原脚本仍需在获准后修正。 |
| 无关 DOM 探针 | 使用未改源码的 v0.4.2 和合成网络响应。首轮请求完成后，只在页面追加一个无关 `aside`。约 3,006 ms 后浮窗进入等待刷新，请求计数仍为 1。约 59,716 ms 后完成第二次相同的 `num_turns=1000` 完整对话请求，计数增至 2。单次实验确认误触发，真实滚动影响待对照。 |
| OpenAI 官方公共接口 | 本机测试整体和完整组件接口返回 200，指定的未解决事故接口返回 404，官方事故列表替代接口返回 200。响应细节和选型见 [PROJECT](PROJECT.md)。 |

## Phase 1 进度

- 已采集真实 v0.4.2 滚动启用/禁用几何。禁用状态也观察到原生历史装载。
- 已恢复浏览器测试入口，完成语义触发、有界缓存与分批计数。浏览器与单测覆盖见 [Phase 1 记录](PHASE-1.md)。
- 121 秒合成对照中，首轮后的完整历史请求由 1 次降到 0 次，统计值与滚动位置一致。页面 JS 堆在该样本中由 4.91 MB 降至 1.84 MB。
- 在候选版真实 Chrome 中验证了 287 条和 713 条会话，以及独立测试会话的同 URL 消息更新。补上真实中文「停止」按钮导致的生成期间提前刷新。当前仓库保持 Private。

## Phase 2 进度

- 真实长对话的历史插入使滚动高度和位置同步增加 2,130 px。滚动、静置、原生回到底部的观测及证据限制见 [Phase 2 记录](PHASE-2.md)。
- 保留原生滚动机制。真实请求计数、帧间隔与长任务合并到 Phase 4 采样。

## Phase 3 进度

- 复用现有 Service Worker 接入官方摘要、完整组件与事故列表，浮窗与弹窗读取共享快照。官方联网、故障夹具、断网与恢复、键盘和减少动态效果均已验证。详见 [Phase 3 验收](PHASE-3.md)。
- 版本号在 Phase 4 发布时更新，当前 GitHub 仓库继续保持 Private。
