# GSD 对话 Token 统计 · 轻量版

当前浏览器扩展只保留一张小卡片：**历史 Token 估算、消息数、简短交接提示**。用户/AI Token 明细与参考值设置放到扩展弹窗；说明默认折叠在「ⓘ」中。

打开 `chrome://extensions`，点击「ChatGPT 对话 Token 统计器」的**重新加载**，然后刷新 ChatGPT 页面。以后直接在 `D:\1Acommon3\DoingProject\ChatGPTContextMonitor` 开发、提交和加载。

注意：历史累计 Token ≠ ChatGPT 当前实际上下文，也不等于官方剩余额度。Thinking 128K / Instant 54K 是用于 GSD 整理习惯的人工参考线，不是实际对话终止点。即使超过参考线，仍然可能正常聊天。

已移除“手动记录已满样本”的 UI、程序模块及相关测试；先前若有浏览器本地样本数据，不在此次更新中主动删除。四个真实已满对话的统计观察依然留在 `CHAT-LIMIT-OBSERVATIONS.md` 作为历史资料。

验证：`npm.cmd run check`。浏览器中实际外观、悬浮开关和切换页面还需重新加载后确认。
