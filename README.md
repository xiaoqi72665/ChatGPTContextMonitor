<p align="center">
  <img src="docs/images/overview.png" alt="ChatGPT Context Monitor 浮窗预览" width="100%">
</p>

<h1 align="center">ChatGPT Context Monitor</h1>

<p align="center">
  一个轻量的 Chrome 扩展：统计 ChatGPT 长对话的历史 Token，并用小巧的悬浮卡片提醒 GSD 交接时机。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white" alt="Chrome Manifest V3">
  <img src="https://img.shields.io/badge/version-0.5.0-7C6EE6" alt="Version 0.5.0">
  <img src="https://img.shields.io/badge/tests-40%20passing-16A34A" alt="40 tests passing">
  <img src="https://img.shields.io/badge/tokenization-local-0F9D8A" alt="Local tokenization">
</p>

> **重要说明：** 历史 Token 是对话文本统计；风险进度条是实验性结构负载参考。它们都不是 ChatGPT 官方公布的上下文剩余量。

## 界面预览

<p align="center">
  <img src="docs/images/popup-themes.png" alt="插件弹窗的官方服务状态、组件与对话统计" width="340">
</p>

截图由 Chromium 实际加载 v0.5.0 扩展生成。对话与事故数据使用测试样本。

## 功能

- **完整历史统计**：读取当前对话选中的消息分支，并分页获取历史记录。
- **Token 统计**：使用本地 `o200k_base` 分词器，分别统计用户消息、AI 回复和总量。
- **轻量悬浮卡片**：在 ChatGPT 页面右上角显示历史 Token、消息数和风险进度。
- **GSD 交接提醒**：根据消息结构负载提供经验风险提示，方便提前整理 HANDOFF。
- **六套配色**：跟随系统、极光渐变、蜜桃日落、奶油拿铁、东京夜色和冰川蓝。
- **后台分批计算**：把 Token 计算放到扩展 Service Worker，减少长对话统计对页面的阻塞。
- **OpenAI 服务状态**：浮窗状态灯显示正常、异常、维护或未知，扩展弹窗可查官方组件、进行中事故和更新时间。
- **本地设置**：记忆悬浮窗开关和主题选择。

## 安装

当前以 Chrome 开发者模式加载未打包扩展：

1. 使用已有权限从私有仓库下载 `v0.5.0` 源码并完整解压，或从 Git 检出该标签。
2. 打开 `chrome://extensions`，开启右上角的「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择包含 `manifest.json` 的项目目录。
4. 打开或刷新 ChatGPT 对话页面，即可看到右上角悬浮卡片。
5. 点击浏览器工具栏中的扩展图标，可查看统计明细、切换配色或关闭悬浮显示。

已安装的用户可更新原目录，在扩展管理页点击「重新加载」，再刷新 ChatGPT。使用当前版 Chrome。分词器已包含在 `vendor/` 中，可直接加载。

## 使用说明

- 打开已有 ChatGPT 对话后，扩展会读取当前选中的对话分支并统计历史消息。
- 切换对话时，悬浮卡片会跟随当前会话；新对话不会沿用上一条会话的统计。
- 点击扩展图标会请求刷新统计。发送、编辑或切换分支会触发更新。滚动与历史消息重挂不调度整段统计。
- 展开「OpenAI 服务」查看官方组件和当前事故。状态快照在可见时约每四分钟刷新，断网或过期会标为未知。
- 主题和悬浮显示开关会保存在 Chrome 扩展设置中。

### 如何理解风险进度条

风险条使用社区实验性结构负载参考值（Plus 参考线为 1,980），不是 OpenAI 官方上限，也没有经过 GPT-6 的充分校准。

- 进度达到 100% 或超过 100%，**不代表** ChatGPT 对话已经满额。
- 只有检测到 ChatGPT 明确的最大对话长度提示，才会显示「已满」。
- 历史 Token 与结构风险是两种不同统计口径，不应当作服务端上下文剩余量。
- 工具调用、隐藏系统提示、多模态附件、服务端压缩等因素，可能使真实上下文占用与本地统计不同。

## 隐私与权限

所有 Token 分词和统计都在本机完成，不会把聊天文本发送给第三方 Token 统计服务。

扩展需要访问 ChatGPT 自身的页面与后端接口，以读取当前登录会话可访问的对话数据：

| 权限 | 用途 |
| --- | --- |
| `https://chatgpt.com/*`、`https://chat.openai.com/*` | 在 ChatGPT 页面运行，并读取当前会话的历史数据 |
| `https://status.openai.com/*` | 由后台读取官方公开服务状态和事故公告 |
| `storage` | 保存主题与悬浮窗显示偏好 |
| `activeTab` | 扩展弹窗与当前 ChatGPT 标签页交互 |

统计请求仅面向 ChatGPT 自身服务，使用当前登录会话读取已有对话。页面内的计数缓存有上限，保留内容指纹及数值。主题与浮窗偏好通过 Chrome 同步存储。
服务状态使用浏览器会话内的共享缓存，查询不携带账号、Cookie、鉴权或对话内容。扩展没有项目自有上报服务。

## 开发与测试

开发验证使用 Node.js 24、Chrome Extension Manifest V3 和本地 `js-tiktoken`。参见 [贡献指南](CONTRIBUTING.md)。

```powershell
npm ci
npm run check
```

`npm run check` 会执行 JavaScript 语法检查和自动化测试。

可选的浏览器回归测试使用 Playwright：

```powershell
npm install --no-save --package-lock=false playwright
npx playwright install chromium
npm run test:browser
```

浏览器测试使用隔离的临时配置目录和拦截的模拟响应，不会读取当前登录的 ChatGPT 账号。

## 项目结构

| 路径 | 说明 |
| --- | --- |
| `manifest.json` | Manifest V3 配置、权限和入口 |
| `content.js` | 对话读取、统计、缓存及悬浮卡片 |
| `conversation-pages.js` | 历史消息分页与分支处理 |
| `refresh-controller.js`、`refresh-policy.js` | 刷新节流、导航和取消控制 |
| `background.mjs`、`token-counting.js` | 后台分批 Token 计算 |
| `service-status.mjs`、`service-status-client.js` | 官方服务状态、缓存与界面订阅 |
| `risk-guide.js` | 实验性结构负载风险估算 |
| `theme-presets.js`、`themes.css` | 六套主题配置 |
| `popup.html`、`popup.css`、`popup.js` | 扩展弹窗与设置 |
| `vendor/` | 本地分词器运行文件 |
| `tests/`、`scripts/browser-smoke.cjs` | 自动化与浏览器回归测试 |

## 来源与许可证

本项目是在 [evigalar6/chatgpt_convo_token_counter](https://github.com/evigalar6/chatgpt_convo_token_counter) 基础上进行的本地化与功能扩展，并保留上游项目的核心实现。

**上游仓库当前未提供明确的 LICENSE 文件。** 在取得原作者授权或确认适用许可证之前，本项目不会声明 MIT、GPL 等开源许可证，也不应公开再分发上游派生代码。当前源码托管应保持私有。

内置依赖许可和参考来源见 [第三方版权声明](THIRD-PARTY-NOTICES.md)。

本项目是非官方浏览器扩展，与 OpenAI 没有官方隶属关系。
