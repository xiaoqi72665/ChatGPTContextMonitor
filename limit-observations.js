(function (root) {
  "use strict";
  const STORAGE_KEY = "gsdLimitObservationsV1";
  const MAX_RECORDS = 100;
  const MODES = ["unknown", "thinking", "instant"];
  const REASONS = ["full", "too-long", "send-blocked", "unknown"];
  const numberOrZero = (value) => Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
  function summarize(stats) {
    const total = numberOrZero(stats?.totalTokens);
    const assistant = numberOrZero(stats?.assistantTokens);
    const user = numberOrZero(stats?.userTokens);
    return {
      totalTokens: total,
      userTokens: user,
      assistantTokens: assistant,
      messageCount: numberOrZero(stats?.messageCount),
      userMessageCount: numberOrZero(stats?.userMessageCount),
      assistantMessageCount: numberOrZero(stats?.assistantMessageCount),
      assistantSharePercent: total ? Math.round((assistant / total) * 1000) / 10 : 0,
      quality: !stats?.ready ? "unavailable" : stats?.debug?.partial ? "partial" : "complete",
      source: ["backend-api", "backend-cache", "page-state"].includes(stats?.source) ? stats.source : "unknown"
    };
  }
  function makeObservation(hashedConversationId, stats, mode = "unknown", reason = "unknown", when = new Date().toISOString()) {
    if (!/^[0-9a-f]{64}$/.test(hashedConversationId)) throw new Error("Invalid conversation hash");
    if (!stats?.ready || !stats?.messageCount) throw new Error("No counted conversation available");
    if (!Number.isFinite(Date.parse(when))) throw new Error("Invalid observation date");
    return {
      key: hashedConversationId,
      recordedAt: when,
      declaredMode: MODES.includes(mode) ? mode : "unknown",
      reportedReason: REASONS.includes(reason) ? reason : "unknown",
      ...summarize(stats)
    };
  }
  function mergeObservation(records, record) {
    const existing = Array.isArray(records) ? records.filter(item => item && item.key !== record.key) : [];
    return [record, ...existing].slice(0, MAX_RECORDS);
  }
  function removeObservation(records, key) {
    return (Array.isArray(records) ? records : []).filter(item => item && item.key !== key);
  }
  const api = { STORAGE_KEY, MAX_RECORDS, summarize, makeObservation, mergeObservation, removeObservation };
  root.__tokenCounterObservations = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
