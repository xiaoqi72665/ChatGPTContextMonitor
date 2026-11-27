# ChatGPTContextMonitor · GSD 对话 Token 监测

这是用户本地维护的 **ChatGPT Conversation Token Counter** 中文化及 GSD 开发交接预警版本。

- 本地项目源代码：`D:\1Acommon3\DoingProject\ChatGPTContextMonitor`
- 旧安装目录已清理；请在 Chrome 中重新加载上面的正式项目目录。
- 原始上游：<https://github.com/evigalar6/chatgpt_convo_token_counter>
- 主要实现：本地 o200k_base Token 统计、完整历史分页、迷你悬浮卡片、实验性长度风险进度条、六套可切换配色方案和简洁的插件弹窗。

**正式项目仓库是唯一开发位置。** 旧插件目录已删除。请在 `chrome://extensions` 移除旧路径对应的扩展，然后通过「加载已解压的扩展程序」选择本项目目录；以后在本目录修改源码后，直接点击「重新加载」即可。

## 使用方法

打开已有 ChatGPT 对话，右上角迷你卡片显示历史 Token、消息数和实验性风险进度条。点击浏览器扩展图标查看明细、选择主题配色及「ⓘ」说明。暂不提供模型相关的精确剩余额度预测。

统计的是历史文本累计 Token，不是 ChatGPT 服务端剩余容量。交接提示只做参考，详细说明见 `GSD-使用说明.md`。

详见：
- `GSD-使用说明.md` — 使用说明
- `CHAT-LIMIT-OBSERVATIONS.md` — 四个真实已满对话的历史观察记录（不再提供样本标记界面）

## 验证

在本目录执行 `npm.cmd run check`；浏览器实际加载和弹窗行为需要独立 UI 验收。

## 项目与授权

本仓库是已有扩展的本地维护快照。上游源码是否允许公开再分发，需要以原作者实际许可证为准；当前副本仅供用户本地自用。
