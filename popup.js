const riskApi = globalThis.__chatGsdRisk;
const themesApi = globalThis.__chatGsdThemes;
const node = id => document.getElementById(id);
const badgeToggle = node("badgeToggle");
const themeChoices = [...document.querySelectorAll("[data-theme-choice]")];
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
    node("statusLine").textContent = stats?.debug?.partial ? "历史不完整，进度暂不可用" : "统计已更新";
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
