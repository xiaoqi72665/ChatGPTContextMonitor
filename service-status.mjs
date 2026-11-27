const ORIGIN = "https://status.openai.com";
const CACHE_KEY = "openaiServiceStatus";
const UPDATE_MS = 4 * 60_000;
const MAX_AGE_MS = 5 * 60_000;
const RETRY_MS = 30_000;
const PATHS = ["summary", "components", "incidents"];

const COMPONENT_STATUS = {
  operational: ["normal", "正常"],
  degraded_performance: ["issue", "性能下降"],
  partial_outage: ["issue", "部分中断"],
  major_outage: ["issue", "严重中断"],
  under_maintenance: ["maintenance", "维护中"]
};
const SUMMARY_STATUS = {
  none: "normal", minor: "issue", major: "issue", critical: "issue", maintenance: "maintenance"
};
const INCIDENT_STATUS = {
  investigating: ["issue", "调查中"],
  identified: ["issue", "已定位"],
  monitoring: ["issue", "观察中"],
  in_progress: ["maintenance", "维护中"],
  verifying: ["maintenance", "验证中"]
};
const INACTIVE = new Set(["resolved", "postmortem", "scheduled", "completed"]);
const LABELS = { normal: "正常", issue: "异常", maintenance: "维护中", unknown: "未知" };

const CHATGPT = {
  "01JMXBNJXGV1T5GT2M9XA83XNG": "Conversations",
  "01JMXBNJXG1S2D9V65P1ZZTD94": "Login",
  "01KX45G1SH21AX5DT93D4HMF0P": "ChatGPT Work",
  "01KMKFAMWKQ81YWSE1Z18R6VHR": "Codex in ChatGPT Desktop",
  "01JNKS9D9S72PMP1938PVFFQN4": "Compliance API",
  "01JMXBNJXGKKP51D4DEJ2HZJ8Q": "Search",
  "01JMXBNJXG1YMQPPCPCQX3MPA2": "File uploads",
  "01JMXBNJXGGT5SR5DB9J7GYY48": "Voice mode",
  "01JSFK5QX36ZRW0TW0ZV0ZYFXQ": "GPTs",
  "01JQ7EKW990MSPSWVXC7VPV2ZJ": "Image Generation",
  "01JSYVYQSWMJ9QG35XHP08BHA7": "Deep Research",
  "01JSG1XMJ9RVJJQ0E85NVSJ2AZ": "Agent",
  "01M3Q6NERHVE2WPPAQRHBAC6XB": "dots",
  "01M3Q6NERHS4BG0HQ85VAR1SRH": "Space",
  "01KX45G1SHQQ9DTAX9S4W7FV8G": "Sites",
  "01K6TVGGGDCP0PPGCHXAG3AQX8": "Connectors/Apps"
};
const CODEX = {
  "01JVCV8YSWZFRSM1G5CVP253SK": "Codex Web",
  "01KMP3KP5MGE23B80K1EK4S8PV": "Codex API",
  "01KMKFAMWKNQ84Z1766MV08ZDE": "CLI",
  "01KMP3KP5M8X0EBTVW6KN327EE": "VS Code extension"
};
const API = { "01JMXBRMFESJCBGJR10PDD3WCQ": "Files", "01JSM5RTJWHRWDTS6Q604VEW3B": "Login" };
const GROUPS = { ChatGPT: CHATGPT, Codex: CODEX, APIs: API };

function aggregate(states) {
  for (const state of ["issue", "maintenance", "unknown"]) {
    if (states.includes(state)) return state;
  }
  return states.length ? "normal" : "unknown";
}

function lookup(map, key) {
  return typeof key === "string" && Object.hasOwn(map, key) ? map[key] : undefined;
}

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function date(value) {
  const timestamp = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? timestamp : null;
}

function overview(data) {
  const description = text(data?.status?.description);
  return {
    description,
    state: lookup(SUMMARY_STATUS, data?.status?.indicator) || "unknown",
    updatedAt: date(data?.page?.updated_at)
  };
}

function components(data) {
  const rows = new Map();
  const expected = new Map(Object.entries(GROUPS).flatMap(([group, nodes]) =>
    Object.entries(nodes).map(([id, name]) => [id, { id, name, group }])
  ));
  const valid = Array.isArray(data?.components) && data.components.length > 0;
  let complete = valid;
  for (const entry of valid ? data.components : []) {
    const id = text(entry?.id);
    const name = text(entry?.name);
    if (!id || !name || rows.has(id)) {
      complete = false;
      continue;
    }
    const [state, label] = lookup(COMPONENT_STATUS, entry.status) || ["unknown", LABELS.unknown];
    if (state === "unknown") complete = false;
    rows.set(id, { id, name, group: expected.get(id)?.group || "", state, label });
  }
  for (const [id, item] of expected) {
    if (rows.has(id)) continue;
    complete = false;
    rows.set(id, { ...item, state: "unknown", label: LABELS.unknown });
  }
  const items = [...rows.values()];
  const groups = ["ChatGPT", "Codex"].map((name) => {
    const state = aggregate(items.filter((row) => row.group === name).map((row) => row.state));
    return { name, state, label: LABELS[state] };
  });
  return { valid, complete, items, groups };
}

function incidentLink(value) {
  try {
    const url = new URL(value, ORIGIN);
    if (url.origin === ORIGIN && url.pathname.startsWith("/incidents/") && !url.username && !url.password) {
      return url.href;
    }
  } catch {}
  return `${ORIGIN}/history`;
}

function incidents(data) {
  const items = [];
  let complete = Array.isArray(data?.incidents);
  for (const entry of complete ? data.incidents : []) {
    const status = lookup(INCIDENT_STATUS, entry?.status);
    if (!status) {
      if (!INACTIVE.has(entry?.status)) complete = false;
      continue;
    }
    const updates = Array.isArray(entry.incident_updates) ? entry.incident_updates : [];
    const latest = updates.filter((update) => text(update?.body)).sort((a, b) =>
      (date(b.display_at || b.updated_at || b.created_at) || 0) -
      (date(a.display_at || a.updated_at || a.created_at) || 0)
    )[0];
    items.push({
      name: text(entry.name) || "未提供事故名称",
      state: status[0],
      label: status[1],
      body: text(latest?.body),
      updatedAt: date(latest?.display_at || latest?.updated_at || latest?.created_at || entry.updated_at),
      url: incidentLink(entry.url || entry.shortlink)
    });
  }
  items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return { items, complete };
}

export function normalizeStatus([summaryData, componentData, incidentData], checkedAt) {
  const summary = overview(summaryData);
  const nodes = components(componentData);
  const events = incidents(incidentData);
  const complete = summary.state !== "unknown" && nodes.complete && events.complete;
  const retry = [summaryData, componentData, incidentData].some((source) => source == null);
  const state = aggregate([
    summary.state, ...nodes.items.map((row) => row.state), ...events.items.map((event) => event.state),
    complete ? "normal" : "unknown"
  ]);
  return {
    state, label: LABELS[state], summary, nodes, events, checkedAt,
    refreshAt: checkedAt + (retry ? RETRY_MS : UPDATE_MS),
    expiresAt: checkedAt + MAX_AGE_MS
  };
}

export function createServiceStatus({ storage, request = fetch, now = Date.now }) {
  let inFlight;
  let latest;

  async function read() {
    if (!latest) {
      latest = (await storage?.get(CACHE_KEY).catch(() => ({})))?.[CACHE_KEY];
    }
    if (latest && now() >= latest.checkedAt && now() < latest.refreshAt && now() < latest.expiresAt) {
      return latest;
    }
    const results = await Promise.allSettled(PATHS.map(async (path) => {
      const response = await request(`${ORIGIN}/api/v2/${path}.json`, {
        credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
        redirect: "error", signal: AbortSignal.timeout(7_000)
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    }));
    latest = normalizeStatus(results.map((item) => item.value), now());
    await storage?.set({ [CACHE_KEY]: latest }).catch(() => {});
    return latest;
  }

  return () => {
    inFlight ||= read().finally(() => { inFlight = null; });
    return inFlight;
  };
}
