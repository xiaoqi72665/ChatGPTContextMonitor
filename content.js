const ROOT_ID = "tc-root";
const BADGE_ID = "tc-badge";
const SETTINGS_KEY = "badgeVisible";
const BACKEND_PAGE_TURNS = 1000;
const BACKEND_FALLBACK_PAGE_TURNS = 100;
const BACKEND_PAGE_SIZE_REJECTION_STATUSES = new Set([400, 413, 422]);
const AUTO_REFRESH_INTERVAL_MS = 60_000;
const MANUAL_REFRESH_INTERVAL_MS = 5_000;
const MUTATION_DEBOUNCE_MS = 3_000;
const RATE_LIMIT_BACKOFF_MS = 120_000;
const STOP_BUTTON = [
  'button[data-testid="stop-button"]', 'button[aria-label="Stop generating"]',
  'button[aria-label="Stop streaming"]', 'button[aria-label="停止生成"]',
  'button[aria-label="停止生成回复"]', 'button[aria-label="停止流式传输"]', 'button[aria-label="停止响应"]',
  'form button[type="button"][aria-label="停止"]'
].join(",");
const SEND_BUTTON = [
  'button[data-testid="send-button"]', 'button[type="submit"][data-testid="composer-submit-button"]',
  'button[aria-label="Send prompt"]', 'button[aria-label="Send message"]',
  'button[aria-label="发送"]', 'button[aria-label="发送消息"]'
].join(",");
const BRANCH_ACTION = [
  '[data-testid="previous-response"]', '[data-testid="next-response"]',
  '[data-testid="previous-response-button"]', '[data-testid="next-response-button"]',
  '[data-testid="regenerate-response"]', '[data-testid="regenerate-button"]'
].join(",");
const BRANCH_LABEL = /^(?:previous response|next response|try again|regenerate(?: response)?|上(?:一条|一个)回复|下(?:一条|一个)回复|重试|重新生成(?:回复)?)$/i;
const EDIT_LABEL = /^(?:send|save and submit|发送|保存并提交)$/i;
const HIDDEN_METADATA_KEYS = [
  "is_visually_hidden_from_conversation",
  "is_user_system_message",
  "is_contextual_answers_system_message"
];
const conversationPages = globalThis.__chatgptConversationPages;
const refreshPolicy = globalThis.__tokenCounterRefreshPolicy;
const tokenCounting = globalThis.__tokenCounterCounting;

let currentStats = createEmptyStats();
let settings = { badgeVisible: true, themeId: globalThis.__chatGsdThemes.DEFAULT_THEME };
let badgeNodes;
let wakeServiceStatus;
let serviceSnapshot;
const turnCache = new Map();
const refreshController = globalThis.__tokenCounterRefreshController.createRefreshController({
  getConversationId,
  loadStats: collectStats,
  createEmptyStats,
  policy: refreshPolicy,
  autoIntervalMs: AUTO_REFRESH_INTERVAL_MS,
  manualIntervalMs: MANUAL_REFRESH_INTERVAL_MS,
  backoffMs: RATE_LIMIT_BACKOFF_MS,
  debounceMs: MUTATION_DEBOUNCE_MS,
  onStats(stats) {
    const previous = currentStats;
    currentStats = stats;
    if (!badgeNodes?.root.isConnected || previous.conversationId !== stats.conversationId || previous.lastUpdated !== stats.lastUpdated ||
        previous.ready !== stats.ready || previous.debug?.riskLoad !== stats.debug?.riskLoad) {
      renderStats();
    } else {
      renderMode();
    }
  }
});

function createEmptyStats() {
  return {
    ready: false,
    totalTokens: 0,
    userTokens: 0,
    assistantTokens: 0,
    totalWords: 0,
    userWords: 0,
    assistantWords: 0,
    messageCount: 0,
    userMessageCount: 0,
    assistantMessageCount: 0,
    mode: "loading",
    source: "loading",
    debug: createEmptyDebug(),
    lastUpdated: null
  };
}

function createEmptyDebug() {
  return {
    source: "loading",
    turnsExported: 0,
    mappingNodes: 0,
    messagesArrayLength: 0,
    paginationPages: 0,
    candidate: null,
    contentTypes: "none",
    partial: false,
    currentNode: null,
    fallbacks: [],
    riskLoad: null
  };
}

function ensureBadge() {
  if (document.getElementById(ROOT_ID)) {
    return;
  }

  const root = document.createElement("div");
  root.id = ROOT_ID;
  root.innerHTML = `
    <div id="${BADGE_ID}">
      <div class="tc-line">
        <span class="tc-name">历史 Token</span>
        <strong class="tc-number" data-tc-total>—</strong>
        <span class="tc-info" title="历史累计估算，不是 ChatGPT 剩余额度。点击浏览器扩展图标查看详情。">ⓘ</span>
        <span class="service-dot" data-tc-service data-service-state="unknown" role="img" aria-label="OpenAI 服务状态未知" title="OpenAI 服务状态未知"></span>
      </div>
      <div class="tc-progress">
        <div class="tc-track" data-tc-risk-bar role="progressbar" aria-label="对话长度风险经验进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <div data-tc-risk-fill></div>
        </div>
        <strong data-tc-risk-percent>—</strong>
      </div>
      <div class="tc-bottom">
        <span data-tc-messages>正在统计</span>
        <span data-tc-hint>—</span>
      </div>
      <span class="tc-hidden-status" data-tc-mode>正在加载分词器</span>
    </div>
  `;

  document.documentElement.appendChild(root);
  badgeNodes = {
    root,
    badge: root.querySelector(`#${BADGE_ID}`),
    total: root.querySelector("[data-tc-total]"),
    messages: root.querySelector("[data-tc-messages]"),
    hint: root.querySelector("[data-tc-hint]"),
    riskBar: root.querySelector("[data-tc-risk-bar]"),
    riskFill: root.querySelector("[data-tc-risk-fill]"),
    riskPercent: root.querySelector("[data-tc-risk-percent]"),
    mode: root.querySelector("[data-tc-mode]"),
    service: root.querySelector("[data-tc-service]")
  };

  syncTheme();
  applyVisibility();
  renderServiceLight();
}

function renderServiceLight() {
  const snapshot = serviceSnapshot?.expiresAt > Date.now() ? serviceSnapshot : null;
  const label = `OpenAI 服务状态：${snapshot?.label || "未知"}`;
  const dot = badgeNodes.service;
  dot.dataset.serviceState = snapshot?.state || "unknown";
  dot.setAttribute("aria-label", label);
  dot.title = label;
}

function syncTheme() {
  if (!badgeNodes?.badge) {
    return;
  }

  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const documentDark =
    document.documentElement.classList.contains("dark") ||
    document.body?.classList.contains("dark");
  const themeId = globalThis.__chatGsdThemes.normalize(settings.themeId);
  badgeNodes.badge.dataset.theme = themeId;
  badgeNodes.badge.classList.toggle("tc-dark", themeId === "system" && (prefersDark || documentDark));
}

function applyVisibility() {
  if (!badgeNodes?.root) {
    return;
  }

  badgeNodes.root.classList.toggle("tc-hidden", !settings.badgeVisible);
}

function normalizeText(text) {
  return text.replace(/\u00a0/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function getConversationId() {
  const match = window.location.pathname.match(/\/(?:c|chat)\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    credentials: "include",
    cache: "no-store",
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    const error = new Error(`${response.status} ${response.statusText}`);
    error.status = response.status;
    throw error;
  }

  return response.json();
}

function getCookieValue(name) {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|; )${escapedName}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : "";
}

async function getAuthContext(signal) {
  const session = await fetchJson(`${window.location.origin}/api/auth/session`, { signal });
  const accessToken = session?.accessToken || session?.access_token || null;
  const accountId =
    session?.account?.id ||
    session?.accountId ||
    session?.account_id ||
    getCookieValue("_account") ||
    "";
  return { accessToken, accountId };
}

async function getBackendConversation(conversationId, { signal, onProgress }) {
  if (!conversationId) {
    throw new Error("No conversation id in URL");
  }

  onProgress("loading session");
  const { accessToken, accountId } = await getAuthContext(signal);
  if (!accessToken) {
    throw new Error("No session access token");
  }

  const targetPath = `/backend-api/conversation/${conversationId}`;
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "OAI-Language": navigator.language || "en-US",
    "x-openai-target-path": targetPath,
    "x-openai-target-route": "/backend-api/conversation/{conversation_id}"
  };
  if (accountId) {
    headers["chatgpt-account-id"] = accountId;
  }
  const deviceId = getCookieValue("oai-did");
  if (deviceId) {
    headers["oai-device-id"] = deviceId;
  }

  let pageTurns = BACKEND_PAGE_TURNS;
  async function fetchConversationBatch(path, batchHeaders, beforeMessageId = null) {
    const query = new URLSearchParams({
      include_has_versions: "true",
      num_turns: String(pageTurns)
    });
    if (beforeMessageId) {
      query.set("before", beforeMessageId);
    }

    try {
      return await fetchJson(`${window.location.origin}${path}?${query}`, {
        headers: batchHeaders,
        signal
      });
    } catch (error) {
      if (
        pageTurns !== BACKEND_FALLBACK_PAGE_TURNS &&
        BACKEND_PAGE_SIZE_REJECTION_STATUSES.has(error?.status)
      ) {
        pageTurns = BACKEND_FALLBACK_PAGE_TURNS;
        return fetchConversationBatch(path, batchHeaders, beforeMessageId);
      }
      throw error;
    }
  }

  onProgress("loading conversation");
  const initialConversation = await fetchConversationBatch(targetPath, headers);
  const pagingTargetPath = `/backend-api/conversations/${conversationId}/messages`;
  let pageNumber = 0;
  const result = await conversationPages.collectConversationPages({
    initialConversation,
    fetchPage: (beforeMessageId) => {
      pageNumber += 1;
      onProgress(`loading older messages · page ${pageNumber}`);
      const pagingHeaders = {
        ...headers,
        "x-openai-target-path": pagingTargetPath,
        "x-openai-target-route": "/backend-api/conversations/{conversation_id}/messages"
      };
      return fetchConversationBatch(pagingTargetPath, pagingHeaders, beforeMessageId);
    }
  });

  return {
    ...result.conversation,
    __tokenCounterPaginationPages: result.pagesFetched
  };
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isHiddenMessage(message, node) {
  const metadata = {
    ...(isPlainObject(node?.metadata) ? node.metadata : {}),
    ...(isPlainObject(message?.metadata) ? message.metadata : {})
  };

  return HIDDEN_METADATA_KEYS.some((key) => metadata[key] === true || metadata[key] === "true");
}

function extractMessageRole(message) {
  const role = message?.author?.role || message?.role || message?.sender?.role;
  return role === "user" || role === "assistant" ? role : null;
}

function extractTextPart(part) {
  if (typeof part === "string") {
    return part;
  }

  if (!isPlainObject(part)) {
    return "";
  }

  if (typeof part.text === "string") {
    return part.text;
  }

  if (typeof part.content === "string") {
    return part.content;
  }

  if (Array.isArray(part.parts)) {
    return part.parts.map(extractTextPart).filter(Boolean).join("\n");
  }

  return "";
}

function extractMessageText(message) {
  const content = message?.content;

  if (typeof content === "string") {
    return normalizeText(content);
  }

  if (!isPlainObject(content)) {
    return "";
  }

  const parts = Array.isArray(content.parts) ? content.parts : null;
  if (parts) {
    return normalizeText(parts.map(extractTextPart).filter(Boolean).join("\n"));
  }

  if (typeof content.text === "string") {
    return normalizeText(content.text);
  }

  if (typeof content.content === "string") {
    return normalizeText(content.content);
  }

  return "";
}

function toTurn(entry) {
  const node = isPlainObject(entry) && isPlainObject(entry.message) ? entry : null;
  const message = node ? node.message : entry;
  const role = extractMessageRole(message);

  if (!role || isHiddenMessage(message, node)) {
    return null;
  }

  const text = extractMessageText(message);
  if (!text) {
    return null;
  }

  return {
    id: message?.id || node?.id || null,
    role,
    text,
    contentType: String(message?.content?.content_type || "unknown"),
    createTime: message?.create_time || message?.createTime || null
  };
}

function summarizeContentTypes(turns) {
  const counts = new Map();
  for (const turn of turns) {
    const key = turn.contentType || "unknown";
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .map(([type, count]) => `${type}=${count}`)
    .join(", ");
}

function normalizeTurns(entries) {
  const turns = [];
  const seen = new Set();

  for (const entry of entries || []) {
    const turn = toTurn(entry);
    if (!turn) {
      continue;
    }

    const key = turn.id || `${turn.role}\n${turn.text}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    turns.push(turn);
  }

  return turns;
}

function getMappingNodes(data) {
  return isPlainObject(data?.mapping) ? data.mapping : null;
}

function getMappingPath(data) {
  const mapping = getMappingNodes(data);
  let currentNode = data?.current_node;

  if (!mapping || !currentNode) {
    return [];
  }

  const path = [];
  const visited = new Set();

  while (currentNode && mapping[currentNode] && !visited.has(currentNode)) {
    visited.add(currentNode);
    const node = mapping[currentNode];
    path.push(node);
    currentNode = node?.parent;
  }

  return path.reverse();
}

function addCandidate(candidates, label, entries) {
  const turns = normalizeTurns(entries);
  if (!turns.length) {
    return;
  }

  const textLength = turns.reduce((total, turn) => total + turn.text.length, 0);
  candidates.push({
    label,
    turns,
    score: turns.length * 100000 + textLength
  });
}

function findConversationObjects(value, results = [], visited = new Set()) {
  if (!value || typeof value !== "object" || visited.has(value) || results.length > 20) {
    return results;
  }

  visited.add(value);

  if (
    isPlainObject(value) &&
    (isPlainObject(value.mapping) || Array.isArray(value.messages) || Array.isArray(value.linear_conversation))
  ) {
    results.push(value);
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      findConversationObjects(item, results, visited);
    }
    return results;
  }

  for (const item of Object.values(value)) {
    findConversationObjects(item, results, visited);
  }

  return results;
}

function parseJsonScript(text) {
  try {
    return JSON.parse(text);
  } catch (_error) {
    return null;
  }
}

function getPageStateConversations() {
  const conversations = [];
  const scripts = Array.from(document.querySelectorAll('script[type="application/json"], script#__NEXT_DATA__'));

  for (const script of scripts) {
    const data = parseJsonScript(script.textContent || "");
    if (data) {
      conversations.push(...findConversationObjects(data));
    }
  }

  return conversations;
}

function extractCandidatesFromConversation(data, source) {
  const candidates = [];

  addCandidate(candidates, `${source}:messages`, data?.messages);
  addCandidate(candidates, `${source}:linear_conversation`, data?.linear_conversation);
  addCandidate(candidates, `${source}:mapping_path`, getMappingPath(data));

  return candidates;
}

function chooseBestCandidate(candidates) {
  return candidates.sort((a, b) => b.score - a.score)[0] || null;
}

async function getBackendTurns(debug, conversationId, options) {
  const conversation = await getBackendConversation(conversationId, options);
  const candidates = extractCandidatesFromConversation(conversation, "backend-api");
  const best = chooseBestCandidate(candidates);

  debug.mappingNodes = Object.keys(conversation?.mapping || {}).length;
  debug.messagesArrayLength = Array.isArray(conversation?.messages) ? conversation.messages.length : 0;
  debug.paginationPages = conversation?.__tokenCounterPaginationPages || 0;
  debug.currentNode = conversation?.current_node || null;
  debug.riskLoad = globalThis.__chatGsdRisk.measure(conversation, conversationPages.hasCompleteActiveMapping(conversation));

  if (!best) {
    throw new Error("Backend conversation had no user/assistant turns");
  }

  return {
    source: "backend-api",
    turns: best.turns,
    debug: {
      ...debug,
      source: "backend-api",
      turnsExported: best.turns.length,
      candidate: best.label,
      contentTypes: summarizeContentTypes(best.turns)
    }
  };
}

function getPageStateTurns(debug, conversationId) {
  const candidates = [];
  const conversations = getPageStateConversations().filter((conversation) =>
    (conversation.conversation_id || conversation.id) === conversationId
  );

  for (const conversation of conversations) {
    candidates.push(...extractCandidatesFromConversation(conversation, "page-state"));
  }

  const best = chooseBestCandidate(candidates);
  if (!best) {
    throw new Error("Page state had no user/assistant turns");
  }

  const conversation = conversations[0] || {};
  return {
    source: "page-state",
    turns: best.turns,
    debug: {
      ...debug,
      source: "page-state",
      turnsExported: best.turns.length,
      mappingNodes: Object.keys(conversation?.mapping || {}).length,
      messagesArrayLength: Array.isArray(conversation?.messages) ? conversation.messages.length : 0,
      currentNode: conversation?.current_node || null,
      candidate: best.label,
      contentTypes: summarizeContentTypes(best.turns),
      partial: true
    }
  };
}

async function collectConversationTurns(conversationId, options) {
  const debug = createEmptyDebug();

  try {
    return await getBackendTurns(debug, conversationId, options);
  } catch (error) {
    if (options.signal.aborted) throw error;
    debug.fallbacks.push(`backend-api: ${error.message}`);
  }

  try {
    return getPageStateTurns(debug, conversationId);
  } catch (error) {
    debug.fallbacks.push(`page-state: ${error.message}`);
  }

  return {
    source: "unavailable",
    turns: [],
    debug: {
      ...debug,
      source: "unavailable",
      turnsExported: 0,
      contentTypes: "none",
      partial: true
    }
  };
}

function countTextsInBackground(texts, signal) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error, counts) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      if (error) reject(error);
      else resolve(counts);
    };
    const onAbort = () => finish(signal.reason || new Error("Counting cancelled"));
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      chrome.runtime.sendMessage({ type: "tokenizeTexts", texts }, (response) => {
        const error = chrome.runtime.lastError;
        if (error || response?.error || !response) {
          finish(new Error(`Tokenizer unavailable: ${error?.message || response?.error || "no response"}. Reload the extension and ChatGPT tab.`));
        } else {
          finish(null, response.counts);
        }
      });
    } catch (error) {
      finish(error);
    }
  });
}

async function collectStats(conversationId, options) {
  const conversation = await collectConversationTurns(conversationId, options);

  const stats = {
    ready: conversation.source !== "unavailable",
    totalTokens: 0,
    userTokens: 0,
    assistantTokens: 0,
    totalWords: 0,
    userWords: 0,
    assistantWords: 0,
    messageCount: 0,
    userMessageCount: 0,
    assistantMessageCount: 0,
    mode:
      conversation.source === "backend-api"
        ? "backend-api · o200k_base"
        : conversation.source === "unavailable"
          ? "full conversation unavailable · retrying"
          : `${conversation.source} partial · o200k_base`,
    source: conversation.source,
    debug: conversation.debug,
    lastUpdated: Date.now()
  };

  const counts = await tokenCounting.countConversation(conversation.turns, {
    countTexts: countTextsInBackground,
    cache: turnCache,
    signal: options.signal,
    onProgress: (done, total) => options.onProgress(`counting messages · ${done}/${total}`)
  });
  return { ...stats, ...counts, lastUpdated: Date.now() };
}

function formatCount(value) {
  return new Intl.NumberFormat().format(value);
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

function formatCompactTokens(value) {
  if (!Number.isFinite(value) || value < 0) return "—";
  if (value < 10000) return formatCount(value);
  if (value >= 1000000) return (value / 1000000).toFixed(2).replace(/\.0+$/, "") + "M";
  return (value / 1000).toFixed(1).replace(/\.0$/, "") + "K";
}

function nativeLengthNoticeVisible() {
  return [...document.querySelectorAll('[role="alert"],[data-testid*="toast"],[data-testid*="error-banner"]')]
    .some(el => globalThis.__chatGsdRisk.matchesOfficialLimitNotice(el.textContent));
}

function responseStats() {
  return { ...currentStats, nativeLimitConfirmed: nativeLengthNoticeVisible() };
}

function renderMode() {
  const mode = translateStatus(currentStats.mode || "loading tokenizer");
  if (badgeNodes.mode.textContent !== mode) badgeNodes.mode.textContent = mode;
}

function renderStats() {
  ensureBadge();
  syncTheme();
  applyVisibility();

  badgeNodes.total.textContent = currentStats.ready ? formatCompactTokens(currentStats.totalTokens) : "—";
  badgeNodes.messages.textContent = currentStats.ready
    ? `${formatCount(currentStats.messageCount)} 条消息`
    : "正在统计";
  renderMode();
  renderRisk(nativeLengthNoticeVisible());
}

function renderRisk(confirmed) {
  const valid = currentStats.ready && !currentStats.debug?.partial && currentStats.totalTokens > 0;
  const result = globalThis.__chatGsdRisk.evaluate(currentStats.debug?.riskLoad, valid, confirmed);
  badgeNodes.riskBar.dataset.level = result.level;
  badgeNodes.riskBar.setAttribute("aria-valuenow", String(result.width));
  badgeNodes.riskFill.style.transform = `scaleX(${result.width / 100})`;
  badgeNodes.riskPercent.textContent = result.display;
  badgeNodes.hint.textContent = result.label;
  badgeNodes.hint.dataset.level = ["handoff", "high", "confirmed"].includes(result.level) ? "notice" : "normal";
  badgeNodes.badge.title = "经验进度来自 Plus 技术消息负载实验指标，不是官方剩余额度。点击扩展图标查看说明。";
}

function updateStats(options) {
  return refreshController.refresh(options);
}

function scheduleUpdate(options) {
  refreshController.schedule(options);
}

function scheduleNavigationUpdate() {
  refreshController.checkNavigation();
}

function readSettings() {
  return new Promise((resolve) => {
    chrome.storage.sync.get({ [SETTINGS_KEY]: true, themeId: globalThis.__chatGsdThemes.DEFAULT_THEME }, (result) => {
      settings = { badgeVisible: Boolean(result[SETTINGS_KEY]), themeId: globalThis.__chatGsdThemes.normalize(result.themeId) };
      resolve();
    });
  });
}

function installMessaging() {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "getStats") {
      scheduleNavigationUpdate();
      sendResponse({ ...responseStats(), badgeVisible: settings.badgeVisible });
      return false;
    }

    if (message?.type === "setVisibility") {
      settings.badgeVisible = Boolean(message.visible);
      applyVisibility();
      wakeServiceStatus?.();
      sendResponse({ ok: true, badgeVisible: settings.badgeVisible });
      return false;
    }

    if (message?.type === "refreshStats") {
      void updateStats({ force: true }).then(() => {
        sendResponse({ ...responseStats(), badgeVisible: settings.badgeVisible });
      });
      return true;
    }

    return false;
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "sync") return;
    if (changes[SETTINGS_KEY]) {
      settings.badgeVisible = Boolean(changes[SETTINGS_KEY].newValue);
      applyVisibility();
      wakeServiceStatus?.();
    }
    if (changes.themeId) {
      settings.themeId = globalThis.__chatGsdThemes.normalize(changes.themeId.newValue);
      syncTheme();
    }
  });
}

async function installObservers() {
  ensureBadge();
  await readSettings();
  renderStats();
  installMessaging();
  wakeServiceStatus = globalThis.__watchServiceStatus((snapshot) => {
    serviceSnapshot = snapshot;
    renderServiceLight();
  }, () => settings.badgeVisible);

  const themeObserver = new MutationObserver(syncTheme);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  themeObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncTheme);
  watchConversationActions();
  scheduleUpdate({ force: true, delay: 0 });
}

function watchConversationActions() {
  let id = getConversationId();
  let refreshAt = 0;
  let generating = false;
  let confirmed = false;

  function check() {
    // History tiles are remounted during scroll. Only action controls and generation state signal a change.
    const nextId = getConversationId();
    if (nextId !== id) {
      id = nextId;
      refreshAt = 0;
      generating = false;
      confirmed = false;
    }
    scheduleNavigationUpdate();
    if (document.hidden || !id) return;

    const wasGenerating = generating;
    generating = [...document.querySelectorAll(`main :is(${STOP_BUTTON})`)]
      .some((button) => button.checkVisibility({ visibilityProperty: true }));
    if (generating || wasGenerating) refreshAt = Date.now() + MUTATION_DEBOUNCE_MS;
    if (!refreshAt && !confirmed) return;

    const notice = nativeLengthNoticeVisible();
    if (notice !== confirmed) renderRisk(notice);
    confirmed = notice;
    if (refreshAt && !generating && Date.now() >= refreshAt) {
      refreshAt = 0;
      if (!notice) scheduleUpdate({ force: true, delay: 0 });
    }
  }

  function markChange() {
    if (getConversationId() !== id) check();
    refreshAt = Date.now() + MUTATION_DEBOUNCE_MS;
  }

  document.addEventListener("submit", (event) => {
    const submitter = event.submitter;
    if (!submitter || !event.target.closest?.("main")) return;
    if (submitter.matches(SEND_BUTTON) || EDIT_LABEL.test(submitter.textContent.trim())) markChange();
  }, true);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing || event.shiftKey ||
        !event.target.closest?.('main [contenteditable="true"]')) return;
    const form = event.target.closest("form");
    if (form?.querySelector(`:is(${SEND_BUTTON}):enabled`)) markChange();
  }, true);
  document.addEventListener("click", (event) => {
    const action = event.target.closest?.('button,[role="menuitem"]');
    if (!action || action.disabled || action.getAttribute("aria-disabled") === "true") return;
    const inThread = action.closest("main");
    if ((inThread && action.matches(`${SEND_BUTTON},${BRANCH_ACTION}`)) ||
        ((inThread || action.matches('[role="menuitem"]')) &&
          BRANCH_LABEL.test(action.getAttribute("aria-label") || action.textContent.trim()))) {
      markChange();
    }
  }, true);
  window.addEventListener("popstate", check);
  document.addEventListener("visibilitychange", check);
  window.setInterval(check, 1_000);
}

void installObservers();
