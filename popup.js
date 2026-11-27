const riskApi = globalThis.__chatGsdRisk;
const themesApi = globalThis.__chatGsdThemes;
const node = id => document.getElementById(id);
const badgeToggle = node("badgeToggle");
const themeChoices = [...document.querySelectorAll("[data-theme-choice]")];

function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}

const statusTime = new Intl.DateTimeFormat("zh-CN", { dateStyle: "short", timeStyle: "medium" });

function statusRow(item) {
  const row = element("li");
  const label = item.group ? `${item.group} · ${item.name}` : item.name;
  const state = element("span", item.label, "service-row-state");
  state.dataset.serviceState = item.state;
  row.append(element("span", label), state);
  return row;
}

function renderServiceStatus(snapshot) {
  const details = node("serviceState");
  const label = snapshot?.label || "未知";
  if (details.textContent !== label) details.textContent = label;
  node("serviceDot").dataset.serviceState = snapshot?.state || "unknown";

  const summary = snapshot?.summary;
  const description = summary?.state === "normal" ? "正常" : summary?.description;
  node("serviceOverview").textContent = summary?.state && summary.state !== "unknown"
    ? `官方总体状态：${description || (summary.state === "maintenance" ? "维护中" : "异常")}`
    : "官方总体状态未知";
  node("serviceTime").textContent = snapshot
    ? `检查时间 ${statusTime.format(snapshot.checkedAt)}${summary?.updatedAt ? ` · 官方更新 ${statusTime.format(summary.updatedAt)}` : ""}`
    : "当前无法确认查询结果";

  const events = snapshot?.events;
  const incidentRows = (events?.items || []).map((item) => {
    const card = element("article", null, "service-incident");
    const link = element("a", "官方说明 ↗");
    link.href = item.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    card.append(
      element("strong", item.name),
      element("p", item.updatedAt ? `${item.label} · ${statusTime.format(item.updatedAt)}` : item.label, "service-meta"),
      element("p", item.body || "官方暂无说明正文。"),
      link
    );
    return card;
  });
  if (!events?.complete) incidentRows.push(element("p", "事故列表状态未知", "service-meta"));
  else if (!incidentRows.length) incidentRows.push(element("p", "官方列表当前未列出进行中事故", "service-meta"));
  node("serviceIncidents").replaceChildren(...incidentRows);

  const severity = { issue: 0, maintenance: 1, unknown: 2, normal: 3 };
  const components = [...(snapshot?.nodes?.items || [])].sort((a, b) => severity[a.state] - severity[b.state]);
  node("serviceGroups").replaceChildren(...(snapshot?.nodes?.groups || []).map(statusRow));
  node("serviceCoverage").textContent = snapshot?.nodes?.complete ? `全部组件 · ${components.length}`
    : snapshot?.nodes?.valid ? "组件数据不完整" : "组件状态未知";
  const list = node("serviceComponents");
  list.hidden = !components.length;
  list.replaceChildren(...components.map(statusRow));
}
function applyPopupTheme(value) {
  const selected = themesApi.normalize(value);
  document.documentElement.dataset.theme = selected;
  for (const button of themeChoices) {
    button.setAttribute("aria-pressed", String(button.dataset.themeChoice === selected));
  }
}
const format = n => new Intl.NumberFormat("zh-CN").format(n || 0);
function render(stats) {
  const ready = Boolean(stats?.ready);
  node("totalTokens").textContent = ready ? format(stats.totalTokens) : "—";
  node("userTokens").textContent = ready ? format(stats.userTokens) : "—";
  node("assistantTokens").textContent = ready ? format(stats.assistantTokens) : "—";
  node("messageCount").textContent = ready ? format(stats.messageCount) + " 条消息" : "正在统计";
  const result = riskApi.evaluate(stats?.debug?.riskLoad, ready && !stats?.debug?.partial, Boolean(stats?.nativeLimitConfirmed));
  node("riskPercent").textContent = result.display;
  node("riskStatus").textContent = result.label;
  node("riskBar").dataset.level = result.level;
  node("riskBar").setAttribute("aria-valuenow", String(result.width));
  node("riskFill").style.transform = `scaleX(${result.width / 100})`;
  const load = stats?.debug?.riskLoad;
  node("riskDetails").textContent = result.usable && load?.available
    ? "经验负载 " + format(load.effective) + " / " + format(riskApi.PLUS_EFFECTIVE_REFERENCE) +
      " · AI " + format(load.roles.assistant) + " · 工具 " + format(load.roles.tool)
    : "暂未获取完整对话结构；不会使用 Token 总量伪造进度。";
}
function getChatTab() {
  return new Promise(resolve => chrome.tabs.query({ active:true, currentWindow:true }, tabs => {
    const tab = tabs[0];
    resolve(tab?.id && /^https:\/\/(chatgpt\.com|chat\.openai\.com)\//.test(tab.url || "") ? tab : null);
  }));
}
async function refreshPopup() {
  const tab = await getChatTab();
  if (!tab) {
    badgeToggle.disabled = true;
    render(null);
    node("statusLine").textContent = "请先打开一个 ChatGPT 对话。";
    return;
  }
  try {
    const stats = await new Promise((resolve, reject) => chrome.tabs.sendMessage(tab.id, {type:"refreshStats"}, reply => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else resolve(reply);
    }));
    badgeToggle.checked = stats?.badgeVisible !== false;
    render(stats);
    node("statusLine").textContent = stats?.source === "no-conversation" ? "请先打开一个已保存的 ChatGPT 对话。"
      : stats?.debug?.partial ? "历史不完整，进度暂不可用"
      : !stats?.ready ? "正在等待完整历史"
      : stats.source === "backend-cache" ? "显示此前的完整统计"
      : "统计已更新";
  } catch {
    render(null);
    node("statusLine").textContent = "请刷新 ChatGPT 标签页后重试。";
  }
}
badgeToggle.addEventListener("change", () => {
  chrome.storage.sync.set({ badgeVisible: badgeToggle.checked });
});
for (const button of themeChoices) {
  button.addEventListener("click", () => {
    const selected = themesApi.normalize(button.dataset.themeChoice);
    applyPopupTheme(selected);
    chrome.storage.sync.set({ themeId: selected });
  });
}
chrome.storage.sync.get({ badgeVisible: true, themeId: themesApi.DEFAULT_THEME }, saved => {
  badgeToggle.checked = saved.badgeVisible !== false;
  applyPopupTheme(saved.themeId);
  void refreshPopup();
});
globalThis.__watchServiceStatus(renderServiceStatus);
