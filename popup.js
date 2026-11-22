const capacityApi = globalThis.__tokenCounterCapacity;
const node = (id) => document.getElementById(id);
const badgeToggle = node("badgeToggle");
const limitModeNode = node("limitMode");
const customLimitRow = node("customLimitRow");
const customLimitNode = node("customLimit");
let settings = { ...capacityApi.DEFAULTS };
let latestStats = null;

const format = (value) => new Intl.NumberFormat("zh-CN").format(value || 0);
function display() {
  const stats = latestStats;
  node("totalTokens").textContent = stats?.ready ? format(stats.totalTokens) : "—";
  node("userTokens").textContent = stats?.ready ? format(stats.userTokens) : "—";
  node("assistantTokens").textContent = stats?.ready ? format(stats.assistantTokens) : "—";
  node("messageCount").textContent = stats?.ready ? format(stats.messageCount) + " 条消息" : "等待统计";

  const ref = capacityApi.evaluate(stats?.totalTokens, settings);
  const complete = stats?.ready && !stats?.debug?.partial && stats.totalTokens > 0;
  node("referenceStatus").textContent = !complete ? "历史数据尚未完整" : ref.overBy > 0
    ? "历史已过 " + format(ref.limit) + " Token 参考线"
    : ref.level === "critical" || ref.level === "warning" ? "可考虑准备 GSD 交接"
    : ref.level === "prepare" ? "可更新阶段记录" : "未到人工参考线";
}

function showSettings() {
  limitModeNode.value = settings.limitMode;
  customLimitNode.value = String(settings.customLimit);
  customLimitRow.hidden = settings.limitMode !== "custom";
  display();
}
function saveSettings(next) {
  settings = capacityApi.normalizeSettings({ ...settings, ...next });
  chrome.storage.sync.set(settings);
  showSettings();
}
function getChatTab() {
  return new Promise(resolve => chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    const tab = tabs[0];
    resolve(tab?.id && /^https:\/\/(chatgpt\.com|chat\.openai\.com)\//.test(tab.url || "") ? tab : null);
  }));
}
async function refreshPopup() {
  const tab = await getChatTab();
  if (!tab) {
    badgeToggle.disabled = true;
    node("statusLine").textContent = "打开 ChatGPT 对话后显示统计。";
    display();
    return;
  }
  badgeToggle.disabled = false;
  try {
    const stats = await new Promise((resolve, reject) => chrome.tabs.sendMessage(tab.id, { type: "refreshStats" }, response => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else resolve(response);
    }));
    latestStats = stats;
    badgeToggle.checked = Boolean(stats?.badgeVisible);
    display();
    node("statusLine").textContent = stats?.debug?.partial
      ? "当前仅有部分历史数据"
      : stats?.ready ? "历史统计已更新" : "统计暂不可用";
  } catch (_) {
    latestStats = null;
    display();
    node("statusLine").textContent = "请刷新 ChatGPT 标签页后重试。";
  }
}

badgeToggle.addEventListener("change", () => {
  chrome.storage.sync.set({ badgeVisible: badgeToggle.checked });
});
limitModeNode.addEventListener("change", () => saveSettings({ limitMode: limitModeNode.value }));
customLimitNode.addEventListener("change", () => {
  const n = Number(customLimitNode.value);
  if (!Number.isSafeInteger(n) || n < 1000 || n > 2000000) {
    customLimitNode.setCustomValidity("请输入 1,000 至 2,000,000 之间的整数");
    customLimitNode.reportValidity();
    return;
  }
  customLimitNode.setCustomValidity("");
  saveSettings({ customLimit: n });
});
chrome.storage.sync.get({ badgeVisible: true, ...capacityApi.DEFAULTS }, saved => {
  settings = capacityApi.normalizeSettings(saved);
  badgeToggle.checked = saved.badgeVisible !== false;
  showSettings();
  void refreshPopup();
});
