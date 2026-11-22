const totalNode = document.getElementById("totalTokens");
const userNode = document.getElementById("userTokens");
const assistantNode = document.getElementById("assistantTokens");
const statusNode = document.getElementById("statusLine");
const badgeToggle = document.getElementById("badgeToggle");

const capacityApi = globalThis.__tokenCounterCapacity;
const limitModeNode = document.getElementById("limitMode");
const customLimitRow = document.getElementById("customLimitRow");
const customLimitNode = document.getElementById("customLimit");
const capacityPercentNode = document.getElementById("capacityPercent");
const capacityLimitNode = document.getElementById("capacityLimit");
const capacityBarNode = document.getElementById("capacityBar");
const capacityFillNode = document.getElementById("capacityFill");
const capacityGapNode = document.getElementById("capacityGap");
const capacityAdviceNode = document.getElementById("capacityAdvice");
let capacitySettings = { ...capacityApi.DEFAULTS };
let latestStats = null;

function renderCapacitySettings() {
  const setting = capacityApi.normalizeSettings(capacitySettings);
  limitModeNode.value = setting.limitMode;
  customLimitNode.value = String(setting.customLimit);
  customLimitRow.hidden = setting.limitMode !== "custom";
  renderCapacityStats();
}

function renderCapacityStats() {
  const capacity = capacityApi.evaluate(latestStats?.totalTokens, capacitySettings);
  capacityLimitNode.textContent = "参考线：" + formatCount(capacity.limit);
  const ready = latestStats?.ready && !latestStats?.debug?.partial && latestStats?.totalTokens > 0;
  capacityPercentNode.textContent = ready ? capacity.percent.toFixed(1) + "%" : "等待统计";
  capacityBarNode.dataset.level = ready ? capacity.level : "normal";
  capacityBarNode.setAttribute("aria-valuenow", String(ready ? capacity.width : 0));
  capacityFillNode.style.width = (ready ? capacity.width : 0) + "%";
  capacityGapNode.textContent = ready
    ? "距离参考线 " + formatCount(capacity.gap) + " Tokens（非真实余量）"
    : "等待完整历史统计";
  capacityAdviceNode.textContent = ready ? capacity.advice : "暂不触发交接提醒。";
}

function updateCapacitySettings(next) {
  capacitySettings = capacityApi.normalizeSettings({ ...capacitySettings, ...next });
  chrome.storage.sync.set(capacitySettings);
  renderCapacitySettings();
}

function formatCount(value) {
  return new Intl.NumberFormat().format(value || 0);
}

function setStats(stats) {
  latestStats = stats;
  renderCapacityStats();
  totalNode.textContent = formatCount(stats?.totalTokens);
  userNode.textContent = formatCount(stats?.userTokens);
  assistantNode.textContent = formatCount(stats?.assistantTokens);
}

function setStatus(text) {
  statusNode.textContent = text;
}

function getActiveChatTab() {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0];
      if (!tab?.id || !tab.url) {
        resolve(null);
        return;
      }

      const supported =
        tab.url.startsWith("https://chatgpt.com/") ||
        tab.url.startsWith("https://chat.openai.com/");
      resolve(supported ? tab : null);
    });
  });
}

function sendToTab(tabId, message) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }

      resolve(response);
    });
  });
}

function translateStatus(value) {
  const replacements = [
    ["open a saved conversation", "请打开已保存的对话"],
    ["full conversation unavailable", "无法获取完整对话"],
    ["loading older messages", "正在加载历史消息"],
    ["loading conversation", "正在加载对话"],
    ["loading session", "正在获取登录状态"],
    ["counting messages", "正在统计消息"],
    ["cached backend", "已缓存的完整数据"],
    ["rate-limit cooldown", "限流冷却中"],
    ["retry pending", "等待重试"],
    ["waiting to refresh", "等待刷新"],
    ["refresh failed", "刷新失败"],
    ["retrying", "重试中"],
    ["backend-api", "完整历史接口"],
    ["backend-cache", "历史缓存"],
    ["page-state", "页面数据"],
    ["tokenizer", "分词器"],
    ["not ready", "尚未就绪"],
    ["PARTIAL", "不完整"],
    ["partial", "部分数据"],
    ["complete", "完整"],
    ["unavailable", "不可用"],
    ["loading", "加载中"]
  ];
  let text = String(value ?? "");
  for (const [english, chinese] of replacements) text = text.replaceAll(english, chinese);
  return text.replace(/\bpage (\d+)\b/g, (_all, number) => "第 " + number + " 页");
}

async function refreshPopup() {
  const tab = await getActiveChatTab();
  if (!tab) {
    setStats(null);
    badgeToggle.checked = true;
    badgeToggle.disabled = true;
    setStatus("请先打开 ChatGPT 对话页面，再查看 Token 统计。");
    return;
  }

  badgeToggle.disabled = false;

  try {
    const stats = await sendToTab(tab.id, { type: "refreshStats" });
    badgeToggle.checked = Boolean(stats?.badgeVisible);
    setStats(stats);
    setStatus(`已统计 ${formatCount(stats?.messageCount)} 条消息 · ${translateStatus(stats?.mode || "tokenizer")}`);
  } catch (error) {
    setStats(null);
    setStatus("请刷新一次 ChatGPT 标签页，让扩展重新连接。");
  }
}

badgeToggle.addEventListener("change", async () => {
  chrome.storage.sync.set({ badgeVisible: badgeToggle.checked });

  const tab = await getActiveChatTab();
  if (!tab) {
    return;
  }

  try {
    await sendToTab(tab.id, {
      type: "setVisibility",
      visible: badgeToggle.checked
    });
  } catch (_error) {
    setStatus("悬浮面板设置已保存；如未生效，请刷新 ChatGPT 页面。");
  }
});

limitModeNode.addEventListener("change", () => {
  updateCapacitySettings({ limitMode: limitModeNode.value });
});

customLimitNode.addEventListener("change", () => {
  const requested = Number(customLimitNode.value);
  if (!Number.isSafeInteger(requested) || requested < 1000 || requested > 2000000) {
    customLimitNode.setCustomValidity("请输入 1,000 至 2,000,000 之间的整数。");
    customLimitNode.reportValidity();
    return;
  }
  customLimitNode.setCustomValidity("");
  updateCapacitySettings({ customLimit: requested });
});

chrome.storage.sync.get(capacityApi.DEFAULTS, (saved) => {
  capacitySettings = capacityApi.normalizeSettings(saved);
  renderCapacitySettings();
  void refreshPopup();
});
