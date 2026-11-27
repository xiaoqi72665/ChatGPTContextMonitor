# Phase 3 · OpenAI 官方服务状态

**日期**：2026-11-27（Asia/Shanghai）。**基线**：`1e8abc4`。Phase 1、2 现有实现与验证成果通过教学审核。真实 Network / Performance 定量采样移入 Phase 4。

## Plan / Execute

- 现有 Service Worker 同时服务 Token 分词与状态消息。只向 `status.openai.com` 发送三个固定 GET，不携带 Cookie、账号、鉴权或对话正文。
- 官方摘要、组件、事故各自校验。以完整组件端点为清单，用已核对的 ID 区分 ChatGPT Login、API Login、Files 与 File uploads。ChatGPT 和 Codex 的分组汇总标出异常、维护及未知。进行中事故显示最新公告正文和更新时间。缺少可用官方事故链接时打开官方历史。
- 背景共享一次在途请求和 `chrome.storage.session` 快照。可见界面约 4 分钟复查，传输或 JSON 解析失败后 30 秒可重试，单路请求 7 秒超时，快照到 5 分钟过期。故障和缺失数据不会显示正常，已知异常和维护仍有独立提示。
- 固定浮窗新增 8 px 状态灯，保留宽度、主题和历史统计。仅状态灯颜色在 140 ms 内过渡，系统减少动态效果时即时切换。弹窗用原生折叠面板，支持键盘，异常节点优先列出，组件列表在自身区域滚动。

## Verify

| 项目 | 结果 |
| --- | --- |
| 真实 HTTP / Schema | `summary.json` 200、25 个摘要组件。 `components.json` 200、37 个完整组件。 `incidents.json` 200、25 个事故样本均已解决。 `incidents/unresolved.json` 404，扩展采用官方事故列表。 |
| 真实扩展联网 | 隔离 Chrome for Testing 的 MV3 worker 实际请求官方接口，写入 session 快照。真实弹窗在普通标签环境显示正常、37 个组件、两个产品正常及无公开进行中事故。 |
| 自动化降级 | 覆盖缺失组件、重复名称、未知枚举、降级、部分／严重中断、维护、活跃／已解决事故、缺失正文或链接、429／404／503、超时、断网、畸形 JSON、过期、重新联网、并发及重启后的缓存复用。 |
| 浏览器界面 | 验证异常灯的可访问名称、浮窗固定 232 px、弹窗键盘展开、37 行组件、异常优先、官方说明按文本显示、检查时间、断网未知与连线恢复、减少动态效果。既有 Token、历史分页和滚动回归全绿。 |

验收时官方接口未报告活跃事故，实际事故 UI 由隔离夹具覆盖。官方事故列表只反映接口返回窗口。真实登录会话的 Network / Performance 定量采样仍在 Phase 4。

[官方摘要](https://status.openai.com/api/v2/summary.json) · [完整组件](https://status.openai.com/api/v2/components.json) · [事故列表](https://status.openai.com/api/v2/incidents.json)
