# GSD 对话长度预警 · 轻量进度条 v0.4.0

正式项目：`D:\1Acommon3\DoingProject\ChatGPTContextMonitor`。

ChatGPT 页面右上方的小卡片保留「历史 Token」「消息条数」，增加一条细的**实验风险进度条**。点击扩展图标可看用户与 AI Token 明细和折叠的「ⓘ」说明。

进度条参考开源项目 `SpendinFR/UsageChatgpt`：根据当前分支的助手消息、工具消息、隐藏及系统消息估算结构负载，再与社区的 Plus 1,980 经验值比较。长对话分页数据可能只能得到近似负载。**这不是 ChatGPT 官方上下文百分比，也没有针对 GPT-6 的充分验证。**

2026-11-23 用户纠正：四张截图前三张为 GPT-6，第四张为旧模型。该旧模型样本不可用于 GPT-6 满额校准。只有检测到 ChatGPT 明确的最大对话长度提示时才显示「已满」，其他时候的 100%+ 仍是实验参考。

更新后打开 `chrome://extensions` 点击「重新加载」，刷新 ChatGPT。运行 `npm.cmd run check` 做本地自动测试；真实 Chrome UI 仍需人工检查。避免在 UI 中添加额外复杂设置、已满样本管理或长篇常驻说明。
