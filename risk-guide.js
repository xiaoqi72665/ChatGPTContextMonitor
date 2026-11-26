(function (root) {
  "use strict";
  // Experimental Plus heuristic from SpendinFR/UsageChatgpt (not an OpenAI limit).
  const PLUS_EFFECTIVE_REFERENCE = 1980;

  function measure(conversation, branchComplete) {
    const nodes = conversation?.mapping;
    let current = conversation?.current_node;
    const visited = new Set();
    const branch = [];
    while (nodes && current && nodes[current] && !visited.has(current)) {
      visited.add(current);
      branch.push(nodes[current]);
      current = nodes[current].parent;
    }
    const exactBranch = Boolean(branchComplete && !current && visited.size > 0);
    // When a very long conversation required pagination, the merged messages
    // provide a useful but less precise estimate (edits may include siblings).
    const entries = exactBranch ? branch :
      Array.isArray(conversation?.messages) ? conversation.messages : [];
    if (!entries.length) return { available: false, reason: "missing-structure" };
    const roles = { assistant: 0, tool: 0, system: 0 };
    let hidden = 0;
    for (const entry of entries) {
      const msg = entry?.message || entry;
      if (!msg) continue;
      const role = msg.author?.role || msg.role || msg.sender?.role;
      if (Object.hasOwn(roles, role)) roles[role]++;
      const meta = { ...(entry?.metadata || {}), ...(msg.metadata || {}) };
      if (["is_visually_hidden_from_conversation", "is_hidden",
        "is_user_system_message", "is_contextual_answers_system_message"]
        .some(key => meta[key] === true || meta[key] === "true")) hidden++;
    }
    return {
      available: true, approximate: !exactBranch,
      roles, hidden, branchNodes: entries.length,
      effective: Math.max(0, roles.assistant + roles.tool - hidden - roles.system)
    };
  }

  function evaluate(metrics, ready, confirmed = false) {
    if (confirmed) return { usable: true, confirmed: true, percent: 100,
      display: "已满", label: "官方提示已满", level: "confirmed", width: 100 };
    if (!ready || !metrics?.available) return { usable: false, confirmed: false,
      percent: null, display: "—", label: "数据不足", level: "unknown", width: 0 };
    const ratio = metrics.effective / PLUS_EFFECTIVE_REFERENCE;
    const percent = Math.round(ratio * 100);
    const level = ratio >= 0.97 ? "high" : ratio >= 0.85 ? "handoff" :
      ratio >= 0.7 ? "watch" : "normal";
    const label = level === "high" ? "高风险 · 建议交接" :
      level === "handoff" ? "准备交接" : level === "watch" ? "留意长度" : "正常";
    return { usable: true, confirmed: false, percent,
      display: percent >= 100 ? "100%+" : percent + "%",
      width: Math.min(100, Math.max(0, percent)), label, level,
      effective: metrics.effective, reference: PLUS_EFFECTIVE_REFERENCE };
  }

  function matchesOfficialLimitNotice(text) {
    const content = String(text || "");
    return /maximum length for this conversation/i.test(content) ||
      /you(?:'|’)?ve reached the maximum length/i.test(content) ||
      /此对话.{0,20}(达到|已达|超过).{0,12}(最大长度|长度上限)/.test(content) ||
      /对话.{0,8}已达.{0,8}(最大长度|长度上限)/.test(content);
  }

  const api = { PLUS_EFFECTIVE_REFERENCE, measure, evaluate, matchesOfficialLimitNotice };
  root.__chatGsdRisk = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
