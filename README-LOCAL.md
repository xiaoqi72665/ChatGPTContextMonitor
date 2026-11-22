# ChatGPTContextMonitor · GSD 对话 Token 监测

这是用户本地维护的 **ChatGPT Conversation Token Counter** 中文化及 GSD 开发交接预警版本。

- 本地项目源代码：`D:\1Acommon3\DoingProject\ChatGPTContextMonitor`
- 当前浏览器已安装插件所读取的旧目录：`D:\chatgpt_convo_token_counter-main`
- 原始上游：<https://github.com/evigalar6/chatgpt_convo_token_counter>
- 主要实现：Chrome MV3、o200k_base 本地 Token 统计、选定对话分支/历史分页、中文统计面板、GSD 历史累计进度参考。

**注意：两套文件现在是独立副本。** 当前 Chrome 扩展尚未改为从项目仓库加载；今后在项目仓库修改源码，不会自动更新已安装的旧路径。需要部署时再复制到旧安装路径并在 `chrome://extensions` 重新加载，或者手动重新加载项目目录。

## 使用方法

打开已有 ChatGPT 对话，查看右上角悬浮面板；点击浏览器扩展图标可以设置 Thinking 128K、Instant 54K 或自定义参考阈值。设置会保存在浏览器。

统计的是历史文本累计 Token，**不是服务端当前上下文用量，更不是聊天剩余额度**。超过 100% 可以继续聊天，未达到 100% 也可能触发对话限制。进度条只能作为 GSD 交接提醒。

详见：
- `GSD-使用说明.md` — 使用说明
- `CHAT-LIMIT-OBSERVATIONS.md` — 四个真实已满对话的统计样本与改进方向

## 验证

在本目录执行 `npm.cmd run check`；浏览器实际加载和弹窗行为需要独立 UI 验收。

## 项目与授权

本仓库是已有扩展的本地维护快照。上游源码是否允许公开再分发，需要以原作者实际许可证为准；当前副本仅供用户本地自用。
