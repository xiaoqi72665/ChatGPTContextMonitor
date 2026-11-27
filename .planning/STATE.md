# 0.5.0 GSD 状态与交接

**日期**：2026-11-27（Asia/Shanghai）

**当前阶段**：Discovery / Onboard、需求和路线图已整理。等待 ChatGPT 教学审核及用户确认技术方案，随后才进入 Plan / Execute。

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

## 进入 Plan 前需要确认

1. 审核 [0.5.0 需求](REQUIREMENTS.md)、[技术选型与来源核验](PROJECT.md) 和 [Phase 验收标准](ROADMAP.md)。
2. 确认续接条件不足时走完整校准，以及采用官方 `incidents.json` 并在事故来源失败时显示未知的方案。
3. 获准后先完成真实浏览器 v0.4.2 基线和扩展开关滚动对照，再根据采样把具体的缓存上限和阈值写入任务级计划。

真实登录会话的滚动因果、性能前后对比和内存采样仍待验证。当前源码、版本和浏览器测试均沿用 v0.4.2 基线。
