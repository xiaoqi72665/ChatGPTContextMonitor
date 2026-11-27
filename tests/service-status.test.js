const assert = require("node:assert/strict");
const test = require("node:test");
const all = require("./fixtures/openai-components.json");

const summary = { status: { indicator: "none", description: "All Systems Operational" } };
const noIncidents = { incidents: [] };
const components = { components: all };
const origin = "https://status.openai.com";

test("uses complete components, preserves both Login identities and flags missing nodes", async () => {
  const { normalizeStatus } = await import("../service-status.mjs");
  const status = normalizeStatus([summary, components, noIncidents], 1);
  assert.equal(status.state, "normal");
  assert.equal(status.nodes.items.length, 37);
  assert.deepEqual(status.nodes.items.filter((row) => row.name === "Login").map((row) => row.group), ["APIs", "ChatGPT"]);
  assert.deepEqual(status.nodes.groups.map((item) => [item.name, item.state]), [["ChatGPT", "normal"], ["Codex", "normal"]]);
  const missing = normalizeStatus([summary, {
    components: all.filter((row) => row.name !== "Voice mode")
  }, noIncidents], 1);
  assert.equal(missing.state, "unknown");
  assert.equal(missing.nodes.items.find((row) => row.name === "Voice mode").state, "unknown");
});

test("surfaces active incidents and component severities with independent fallback", async () => {
  const { normalizeStatus } = await import("../service-status.mjs");
  const incident = {
    name: "Chat history delay", status: "monitoring",
    shortlink: "https://untrusted.example/incident",
    incident_updates: [
      { body: "Earlier", created_at: "2026-11-26T08:00:00Z" },
      { body: "<b>Service is recovering</b>", display_at: "2026-11-26T09:00:00Z" }
    ]
  };
  const result = normalizeStatus([null, components, { incidents: [
    { status: "resolved" }, { status: "scheduled" }, incident, { status: "undocumented" }
  ] }], 1);
  assert.equal(result.summary.state, "unknown");
  assert.equal(result.state, "issue");
  assert.equal(result.events.complete, false);
  assert.deepEqual(result.events.items, [{
    name: incident.name, state: "issue", label: "观察中", body: "<b>Service is recovering</b>",
    updatedAt: Date.parse("2026-11-26T09:00:00Z"), url: origin + "/history"
  }]);
  const missingBody = normalizeStatus([summary, components, {
    incidents: [{ status: "in_progress", name: "Scheduled maintenance" }]
  }], 1);
  assert.equal(missingBody.state, "maintenance");
  assert.equal(missingBody.events.items[0].body, "");
  for (const [status, state, label] of [
    ["degraded_performance", "issue", "性能下降"],
    ["partial_outage", "issue", "部分中断"],
    ["major_outage", "issue", "严重中断"],
    ["under_maintenance", "maintenance", "维护中"],
    ["unrecognized", "unknown", "未知"]
  ]) {
    const mixed = normalizeStatus([summary, {
      components: all.map((row) => row.name === "Conversations" ? { ...row, status } : row)
    }, null], 1);
    assert.equal(mixed.state, state);
    assert.equal(mixed.events.complete, false);
    assert.equal(mixed.nodes.items.find((row) => row.name === "Conversations").label, label);
  }
});

test("merges concurrent fetches, shares session cache on restart, expires and recovers", async () => {
  const { createServiceStatus } = await import("../service-status.mjs");
  const cache = {};
  const requests = [];
  let clock = 500;
  let fail;
  const storage = {
    async get(key) { return { [key]: cache[key] }; },
    async set(value) { Object.assign(cache, value); }
  };
  const request = async (url, options) => {
    requests.push(url);
    assert.match(url, /^https:\/\/status\.openai\.com\/api\/v2\/(summary|components|incidents)\.json$/);
    assert.equal(options.credentials, "omit");
    assert.equal(options.cache, "no-store");
    assert.equal(options.referrerPolicy, "no-referrer");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    if (fail === "offline") throw new TypeError("Network unavailable");
    if (fail === "timeout") throw new DOMException("Timed out", "TimeoutError");
    const path = url.split("/").pop().split(".")[0];
    if (path === "incidents" && typeof fail === "number") return { ok: false, status: fail };
    return { ok: true, json: async () => {
      if (path === "incidents" && fail === "json") throw new SyntaxError("Invalid JSON");
      return { summary, components, incidents: noIncidents }[path];
    } };
  };
  const options = { storage, request, now: () => clock };
  const get = createServiceStatus(options);
  const normal = await get();
  assert.equal(normal.state, "normal");
  assert.equal(normal.refreshAt - normal.checkedAt, 240_000);
  assert.equal(normal.expiresAt - normal.checkedAt, 300_000);
  const restart = createServiceStatus(options);
  assert.deepEqual(await restart(), normal);
  assert.equal(requests.length, 3);

  clock = normal.expiresAt + 1;
  for (const failure of [429, 404, 503, "timeout", "offline", "json"]) {
    fail = failure;
    const previous = requests.length;
    const [left, right] = await Promise.all([restart(), restart()]);
    assert.deepEqual(left, right);
    assert.equal(left.state, "unknown");
    assert.equal(left.events.complete, false);
    assert.equal(requests.length, previous + 3);
    assert.equal((await restart()).state, "unknown");
    assert.equal(requests.length, previous + 3);
    clock = left.refreshAt;
  }
  fail = null;
  assert.equal((await restart()).state, "normal");
});
