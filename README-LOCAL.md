# ChatGPTContextMonitor · GSD 对话 Token 监测

这是用户本地维护的 **ChatGPT Conversation Token Counter** 中文化及 GSD 开发交接预警版本。

- 本地项目源代码：`D:\1Acommon3\DoingProject\ChatGPTContextMonitor`
- 旧安装目录已清理；请在 Chrome 中重新加载上面的正式项目目录。
- 原始上游：<https://github.com/evigalar6/chatgpt_convo_token_counter>
- 主要实现：Chrome MV3、o200k_base 本地 Token 统计、选定对话分支/历史分页、中文统计面板、GSD 历史累计交接参考，以及仅本机保存的“实际已满”样本。

**正式项目仓库是唯一开发位置。** 旧插件目录已删除。请在 `chrome://extensions` 移除旧路径对应的扩展，然后通过「加载已解压的扩展程序」选择本项目目录；以后在本目录修改源码后，直接点击「重新加载」即可。

## 使用方法

打开已有 ChatGPT 对话，查看右上角悬浮面板；点击浏览器扩展图标可以设置 Thinking 128K、Instant 54K 或自定义参考阈值。设置会保存在浏览器。

统计的是历史文本累计 Token，**不是服务端当前上下文用量，更不是聊天剩余额度**。超过人工参考线仍可能继续聊天。可在弹窗手工记录对话已满及提示类型，供后续分析；仅本机存储匿名化统计样本。

详见：
- `GSD-使用说明.md` — 使用说明
- `CHAT-LIMIT-OBSERVATIONS.md` — 四个真实已满对话的统计样本与改进方向

## 验证

在本目录执行 `npm.cmd run check`；浏览器实际加载和弹窗行为需要独立 UI 验收。

## 项目与授权

本仓库是已有扩展的本地维护快照。上游源码是否允许公开再分发，需要以原作者实际许可证为准；当前副本仅供用户本地自用。
