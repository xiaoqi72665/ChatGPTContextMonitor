# ChatGPT Context Monitor 0.5.0

**评审状态**：Discovery / Discuss 已通过。Phase 1 的实现与验证记录见 [Phase 1](PHASE-1.md)。

把现有 Chrome MV3 扩展升级为适合长对话日常使用的监控工具。保留当前选中分支的历史 Token、消息数、实验性 GSD 风险提示、原生满额提示识别、六套主题和悬浮窗开关。新增 OpenAI 官方状态摘要和故障详情。项目可独立本地安装，当前 GitHub 仓库保持 Private。

- [STATE](STATE.md) 记录 Git、测试和交接证据。
- [REQUIREMENTS](REQUIREMENTS.md) 定义 0.5.0 行为。
- [ROADMAP](ROADMAP.md) 定义四个 Phase 的验收标准。

## 现有实现与初步诊断

| 观察 | 已确认的行为与待验证的影响 |
| --- | --- |
| [全页观察器](../content.js#L781) | 在 `document.documentElement` 上观察所有后代的增删和文本变化，只排除浮窗自身。侧栏等无关变更也会调度统计。现有控制器会节流并合并请求，但节流期间的调度仍可能造成稍后重新抓取。原生历史上卷与生成过程有同样的触发路径，触发频率和耗时待实测。 |
| [取数与整理](../content.js#L188) | 每轮先取会话凭据，再取最新一大批消息。活动分支不完整时向前分页。完整 mapping 已有跳过分页的机制。合并、排序、候选归一化和风险计算都走页面 JS，部分路径会重复遍历同一批消息。需按阶段采样量化开销。 |
| [分词与缓存](../token-counting.js#L8) | 缺失文本已经分批送给 [Service Worker](../background.mjs)，仍会在页面生成完整文本键、查缓存、计算词数和汇总。按角色加全文的 Map 跨对话累计且无上限。控制器的结果和尝试记录也是跨对话 Map。 |
| [渲染与弹窗](../content.js#L690) | 每次发布进度都会查询全页提示节点并重写浮窗。浮窗固定定位，有模糊背景效果。源码未发现对 ChatGPT 滚动容器的滚动位置写入。弹窗打开时会强制请求历史统计。当前有额外工作量的证据，滚动回弹的因果关系待开关对照。 |

## 建议技术选型

1. **缩小触发范围。** 复用已有刷新控制器的去抖、共享在途任务、对话切换取消和 429 冷却。保留现有轻量 URL 检查作为 SPA 导航兜底。用对话容器中已确认的发送完成、编辑、重生成、选中分支变化信号触发统计。容器重挂时重新定位，滚动造成的 DOM 重挂或流式文本变化只用于判断是否出现了语义变化。选择器与信号先在真实页面验证。主题和满额提示检测独立更新，合并进度渲染。参考 Refined GitHub 的按选择器、范围和生命周期监听方式。 [观察器实现](https://github.com/refined-github/refined-github/blob/main/source/helpers/selector-observer.tsx)
2. **先做可证明的增量。** 首次进入、手动校准及无法证明连续的分支变化继续使用完整历史路径。只在后端证据能确认当前分支的新尾部与已知基线相接、旧贡献仍有效时复用已有计数与风险数据，且新路径须与完整统计对照。先测小范围读取的 payload 能否支撑此结论。证据不足就按需走完整分支，仍可用消息级计数缓存避免重复分词。以消息 ID 配合角色和内容版本为键，版本不可靠时使用可验证的内容指纹或重算。缓存只保留数值、有限元数据及有限对话数，淘汰时保证本轮累计结果仍完整。复用现有分词器与批处理。只有 profile 显示同步长任务时，再拆分对应处理步骤并在批间让出页面主线程。
3. **让 ChatGPT 自己处理滚动。** 扩展只更新固定浮窗，避免因统计或服务状态刷新触发原生容器的读写交替。若开关对照显示明确差异，使用 trace 判断来自额外 JS、渲染或浮窗合成，并复测。TanStack Virtual 将列表尺寸变化时的偏移补偿交给虚拟列表拥有方，本扩展采用这个边界，保留 ChatGPT 自己的列表和滚动锚定。 [TanStack Virtual API](https://tanstack.com/virtual/latest/docs/api/virtualizer)
4. **复用 MV3 后台接入官方状态。** 由现有 Service Worker 接收内容脚本和弹窗的状态请求，固定官方 URL，单独管理状态刷新和对话刷新。仅活跃可见浮窗约每 4 分钟触发一次，弹窗打开或标签回到前台时按缓存新鲜度读取。用 `chrome.storage.session` 保存共享快照，用单个在途请求合并并发，避免 worker 休眠后丢失缓存。快照最长有效 5 分钟，超时、断网或返回无效时对应状态标未知。建议只增加 `https://status.openai.com/*` 主机权限，请求省略凭据。参考 Chrome 的权限与生命周期约定及 check-statuspage 的全组件检查和 JSON 样本测试。 [Chrome 跨域请求](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests) · [Chrome Storage](https://developer.chrome.com/docs/extensions/reference/api/storage) · [check-statuspage](https://github.com/atc0005/check-statuspage)

## 状态接口核验

| OpenAI 官方接口 | 2026-11-27 本机观察 | 选型 |
| --- | --- | --- |
| [summary.json](https://status.openai.com/api/v2/summary.json) | HTTP 200，整体状态、25 个组件，响应缺少事故与维护数组 | 取官方整体状态 |
| [components.json](https://status.openai.com/api/v2/components.json) | HTTP 200，37 个组件，无产品分组字段，有两项同名 Login | 全组件清单与节点状态的来源 |
| [incidents/unresolved.json](https://status.openai.com/api/v2/incidents/unresolved.json) | HTTP 404，HTML | 以已验证的事故列表接口替代，404 不代表无故障 |
| [incidents.json](https://status.openai.com/api/v2/incidents.json) | HTTP 200，本次有 25 项，均已解决。样本含更新正文及时间，缺少组件关联和事件短链 | 客户端筛选 `investigating`、`identified`、`monitoring` 及明确进行中的维护，按更新时间展示最近的官方更新。结果仅覆盖接口返回窗口，弹窗文案用「官方列表当前未列出进行中事故」。事件专属链接缺失时使用[官方事故历史](https://status.openai.com/history) |
| [scheduled-maintenances/active.json](https://status.openai.com/api/v2/scheduled-maintenances/active.json) | HTTP 404 | 由官方组件或事故明确标记识别维护，不提供维护排期 |

OpenAI 使用与 Statuspage 部分兼容的公共路径，返回内容与 [Atlassian 通用说明](https://developer.status.atlassian.com/api) 有差异。官方状态页已验证 ChatGPT 是产品分组、并列有 APIs 下的 Files 和 ChatGPT 下的 File uploads。关键节点以已核对的 ID 识别，弹窗保留所有组件与官方名称。分组缺失时只对可确认的关键组件提供分组摘要，未知组件仍显示在完整列表。状态缓存新鲜度依据本地成功获取时间，官方内容更新时间单列显示。 [OpenAI 状态页](https://status.openai.com/)

## 开源准备

- 上游为 `evigalar6/chatgpt_convo_token_counter`。核查其默认分支树 `9a2b3d05f1e229ff0caa013584395283060075cc`、GitHub 许可证字段与许可证 API，未找到明确授权。现有 README 已署名并说明派生关系。公开派生源码前，须取得明确再分发授权并落实其署名和版权条款，或经单独确认走独立实现路线。公开审查应覆盖旧提交、打包档和素材。 [上游仓库](https://github.com/evigalar6/chatgpt_convo_token_counter) · [GitHub 许可证说明](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository)
- 锁文件与 npm 元数据均标明 `js-tiktoken@1.0.21` 和传递依赖 `base64-js@1.5.1` 为 MIT。对照相应 npm 发布包，`o200k_base.mjs` 与 `base64-js.js` 的文本一致，分词器核心与 lite 入口只有导入路径差异，`base64-esm.mjs` 则有实质文本差异。base64-js 发布包含 Jameson Little 的 MIT 版权声明。js-tiktoken 发布包未附许可证正文，其源仓库提供 MIT 正文。当前项目未随附第三方许可证文件。发布前补全相关声明并核对 ESM 改写、包装文件和素材的来源。 [js-tiktoken 许可证](https://github.com/dqbd/tiktoken/blob/main/LICENSE) · [base64-js 许可证](https://github.com/beatgammit/base64-js/blob/master/LICENSE) · [OpenAI tiktoken](https://github.com/openai/tiktoken)
- README 已含开发者模式安装、使用和演示截图。Phase 4 更新状态权限、隐私说明、兼容性和合成截图，补贡献与测试指南，核对主题参考、图标、截图、对话观察文档和 Git 历史的发布范围。
