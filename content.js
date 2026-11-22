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
const HIDDEN_METADATA_KEYS = [
  "is_visually_hidden_from_conversation",
  "is_user_system_message",
  "is_contextual_answers_system_message"
];
const conversationPages = globalThis.__chatgptConversationPages;
const refreshPolicy = globalThis.__tokenCounterRefreshPolicy;
const tokenCounting = globalThis.__tokenCounterCounting;

let currentStats = createEmptyStats();
let settings = { badgeVisible: true, ...globalThis.__tokenCounterCapacity.DEFAULTS };
let badgeNodes;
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
    currentStats = stats;
    renderStats();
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
    fallbacks: []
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
      <div class="tc-head">
        <div class="tc-brand">
          <div>
            <span class="tc-label">Token 估算</span>
            <span class="tc-title">对话 Token</span>
          </div>
        </div>
        <div class="tc-total">
          <span class="tc-value" data-tc-total>0</span>
          <span class="tc-submeta" data-tc-total-words>0 词段</span>
        </div>
      </div>
      <div class="tc-grid">
        <div class="tc-stat">
          <span class="tc-stat-label">我的消息</span>
          <span class="tc-stat-value" data-tc-user>0</span>
          <span class="tc-stat-meta" data-tc-user-words>0 词段</span>
        </div>
        <div class="tc-stat">
          <span class="tc-stat-label">AI 回复</span>
          <span class="tc-stat-value" data-tc-assistant>0</span>
          <span class="tc-stat-meta" data-tc-assistant-words>0 词段</span>
        </div>
      </div>
      <section class="tc-capacity">
        <div class="tc-capacity-top">
          <strong>GSD 历史交接参考</strong>
          <span data-tc-capacity-label>Thinking · 128K 历史参考</span>
        </div>
        <div class="tc-capacity-bar" data-tc-capacity-bar role="progressbar" aria-label="历史累计相对参考阈值" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <div data-tc-capacity-fill></div>
        </div>
        <div class="tc-capacity-meta">
          <span data-tc-capacity-percent>等待统计</span>
          <span data-tc-capacity-gap>人工参考线</span>
        </div>
        <p class="tc-capacity-advice" data-tc-capacity-advice>等待完整历史统计</p>
        <p class="tc-capacity-disclaimer">历史文本累计 ≠ 模型当前上下文；无法推算真实剩余额度。</p>
        <p class="tc-capacity-quality" data-tc-capacity-quality>历史数据状态：等待读取</p>
      </section>
      <p class="tc-role-details" data-tc-role-details>用户消息 0 · AI 消息 0</p>
      <div class="tc-footer">
        <span data-tc-messages>0 条消息</span>
        <span class="tc-footer-mode" data-tc-mode>正在加载分词器</span>
      </div>
      <div class="tc-debug" data-tc-debug>数据来源：加载中</div>
    </div>
  `;

  document.documentElement.appendChild(root);
  badgeNodes = {
    root,
    badge: root.querySelector(`#${BADGE_ID}`),
    total: root.querySelector("[data-tc-total]"),
    user: root.querySelector("[data-tc-user]"),
    assistant: root.querySelector("[data-tc-assistant]"),
    totalWords: root.querySelector("[data-tc-total-words]"),
    userWords: root.querySelector("[data-tc-user-words]"),
    assistantWords: root.querySelector("[data-tc-assistant-words]"),
    mode: root.querySelector("[data-tc-mode]"),
    messages: root.querySelector("[data-tc-messages]"),
    debug: root.querySelector("[data-tc-debug]"),
    capacityLabel: root.querySelector("[data-tc-capacity-label]"),
    capacityBar: root.querySelector("[data-tc-capacity-bar]"),
    capacityFill: root.querySelector("[data-tc-capacity-fill]"),
    capacityPercent: root.querySelector("[data-tc-capacity-percent]"),
    capacityGap: root.querySelector("[data-tc-capacity-gap]"),
    capacityAdvice: root.querySelector("[data-tc-capacity-advice]"),
    capacityQuality: root.querySelector("[data-tc-capacity-quality]"),
    roleDetails: root.querySelector("[data-tc-role-details]")
  };

  syncTheme();
  applyVisibility();
}

function syncTheme() {
  if (!badgeNodes?.badge) {
    return;
  }

  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const documentDark =
    document.documentElement.classList.contains("dark") ||
    document.body?.classList.contains("dark");
  badgeNodes.badge.classList.toggle("tc-dark", prefersDark || documentDark);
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

function renderCapacity() {
  const result = globalThis.__tokenCounterCapacity.evaluate(currentStats.totalTokens, settings);
  badgeNodes.capacityLabel.textContent = result.label;
  const usable = currentStats.ready && !currentStats.debug?.partial && currentStats.totalTokens > 0;
  badgeNodes.capacityBar.dataset.level = usable ? (result.overBy > 0 ? "over" : result.level) : "normal";
  badgeNodes.capacityBar.setAttribute("aria-valuenow", String(usable ? result.width : 0));
  badgeNodes.capacityFill.style.width = (usable ? result.width : 0) + "%";
  badgeNodes.capacityPercent.textContent = usable
    ? result.overBy > 0 ? "已超过人工参考线" : `历史参考进度 ${result.percent.toFixed(1)}%`
    : "等待统计";
  badgeNodes.capacityGap.textContent = usable
    ? result.overBy > 0 ? "超出参考线 " + formatCount(result.overBy) + " Tokens" : "距离人工参考线 " + formatCount(result.gap) + " Tokens"
    : "等待完整历史统计";
  badgeNodes.capacityQuality.textContent = !currentStats.ready ? "数据未就绪" : currentStats.debug?.partial ? "仅部分历史（不触发提醒）" : "历史读取完整（非当前上下文）";
  badgeNodes.capacityAdvice.textContent = usable ? result.advice : "暂不提醒交接（需要完整历史数据）。";
}

function renderStats() {
  ensureBadge();
  syncTheme();
  applyVisibility();

  badgeNodes.total.textContent = formatCount(currentStats.totalTokens);
  badgeNodes.user.textContent = formatCount(currentStats.userTokens);
  badgeNodes.assistant.textContent = formatCount(currentStats.assistantTokens);
  badgeNodes.totalWords.textContent = `${formatCount(currentStats.totalWords)} 词段`;
  badgeNodes.userWords.textContent = `${formatCount(currentStats.userWords)} 词段`;
  badgeNodes.assistantWords.textContent = `${formatCount(currentStats.assistantWords)} 词段`;
  badgeNodes.messages.textContent = `${formatCount(currentStats.messageCount)} 条消息`;
  const summary = globalThis.__tokenCounterObservations.summarize(currentStats);
  badgeNodes.roleDetails.textContent = `用户 ${formatCount(summary.userMessageCount)} 条 · AI ${formatCount(summary.assistantMessageCount)} 条 · AI Token 占比 ${summary.assistantSharePercent}%`;
  badgeNodes.mode.textContent = translateStatus(currentStats.mode || "loading tokenizer");
  renderCapacity();
  const lastError = currentStats.debug?.fallbacks?.[0];
  badgeNodes.debug.textContent = currentStats.debug
    ? `数据来源：${currentStats.debug.source} · 当前分支消息：${currentStats.debug.turnsExported} · 原始消息：${currentStats.debug.messagesArrayLength} · 历史分页：${currentStats.debug.paginationPages} · ${!currentStats.ready ? "未就绪" : currentStats.debug.partial ? "不完整" : "完整"}${lastError ? ` · ${lastError}` : ""}`
    : "数据来源：加载中";
  badgeNodes.badge.title = currentStats.debug
    ? [
        `数据来源：${currentStats.debug.source}`,
        `当前分支消息：${currentStats.debug.turnsExported}`,
        `消息映射节点：${currentStats.debug.mappingNodes}`,
        `原始消息：${currentStats.debug.messagesArrayLength}`,
        `分页数量：${currentStats.debug.paginationPages}`,
        `统计来源候选：${currentStats.debug.candidate || "无"}`,
        `内容类型：${currentStats.debug.contentTypes || "无"}`,
        `完整性：${currentStats.debug.partial ? "部分数据" : "完整"}`,
        `当前节点：${currentStats.debug.currentNode || "无"}`,
        `回退记录：${currentStats.debug.fallbacks?.length ? currentStats.debug.fallbacks.join(" | ") : "无"}`
      ].join("\n")
    : "";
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
    chrome.storage.sync.get({ [SETTINGS_KEY]: true, ...globalThis.__tokenCounterCapacity.DEFAULTS }, (result) => {
      settings = { badgeVisible: Boolean(result[SETTINGS_KEY]), ...globalThis.__tokenCounterCapacity.normalizeSettings(result) };
      resolve();
    });
  });
}

function installMessaging() {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "getStats") {
      scheduleNavigationUpdate();
      sendResponse({ ...currentStats, badgeVisible: settings.badgeVisible });
      return false;
    }

    if (message?.type === "setVisibility") {
      settings.badgeVisible = Boolean(message.visible);
      applyVisibility();
      sendResponse({ ok: true, badgeVisible: settings.badgeVisible });
      return false;
    }

    if (message?.type === "refreshStats") {
      void updateStats({ force: true }).then(() => {
        sendResponse({ ...currentStats, badgeVisible: settings.badgeVisible });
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
    }
    if (changes.limitMode || changes.customLimit) {
      settings = {
        ...settings,
        ...globalThis.__tokenCounterCapacity.normalizeSettings({
          limitMode: changes.limitMode?.newValue ?? settings.limitMode,
          customLimit: changes.customLimit?.newValue ?? settings.customLimit
        })
      };
      renderStats();
    }
  });
}

async function installObservers() {
  ensureBadge();
  await readSettings();
  renderStats();
  installMessaging();

  const observer = new MutationObserver((mutations) => {
    const root = document.getElementById(ROOT_ID);
    const hasConversationMutation = mutations.some(
      (mutation) => !root || !root.contains(mutation.target)
    );
    if (hasConversationMutation) {
      scheduleUpdate();
    }
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true
  });

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncTheme);
  window.addEventListener("popstate", scheduleNavigationUpdate);
  // ChatGPT's history calls run in another JavaScript world. Check the URL as
  // well as DOM mutations so SPA navigation never depends on patching history.
  window.setInterval(scheduleNavigationUpdate, 1_000);
  window.addEventListener("load", () => scheduleUpdate());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) scheduleUpdate();
  });

  scheduleUpdate({ force: true, delay: 0 });
}

void installObservers();
