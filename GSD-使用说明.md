# GSD 对话监测 · 彩色主题版 v0.4.1

项目目录：`D:\1Acommon3\DoingProject\ChatGPTContextMonitor`

保留迷你悬浮卡片，显示历史 Token、消息条数和实验性风险进度条。点击扩展图标查看详细数据，以及一排**配色圆点**；单击圆点即可切换整个浮窗和弹窗的配色。主题选择保存在 Chrome 同步设置中，所有 ChatGPT 对话共用。

当前配色：**跟随系统（默认） / 极光渐变 / 蜜桃日落 / 奶油拿铁 / 东京夜色 / 冰川蓝**。其中拿铁参考 Catppuccin Latte，东京参考 Tokyo Night，冰川参考 Nord；极光和蜜桃是在这些界面设计原则上自选的渐变。正常进度条采用主题渐变，长度风险升高时仍使用黄色、橙色、红色等警示色。

参考配色：
- https://catppuccin.com/palette/
- https://github.com/tokyo-night/tokyo-night-vscode-theme
- https://www.nordtheme.com/docs/colors-and-palettes/
- https://www.radix-ui.com/colors/docs/palette-composition/composing-a-palette

注意：进度条仍是社区实验结构负载估算，**不是 GPT-6 官方上下文剩余额度**；超过 100% 不证明对话满额。旧四张截图中前三张为 GPT-6，第四张是旧模型，不能混合校准。

**更新方法**：打开 `chrome://extensions`，重新加载现有扩展，然后刷新 ChatGPT 页面。无需重新安装。

**验证**：`npm.cmd run check` 运行语法与单元/模拟交互测试；真实 Chrome 外观和用户点击验收需重新加载后确认。
