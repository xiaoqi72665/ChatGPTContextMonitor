(function (root) {
  "use strict";

  const PRESETS = Object.freeze({
    thinking: Object.freeze({ limit: 128000, label: "Thinking · 128K 历史参考" }),
    instant: Object.freeze({ limit: 54000, label: "Instant · 54K 历史参考" })
  });
  const DEFAULTS = Object.freeze({ limitMode: "thinking", customLimit: 128000 });

  function normalizeSettings(input = {}) {
    const limitMode = Object.hasOwn(PRESETS, input.limitMode) || input.limitMode === "custom"
      ? input.limitMode
      : DEFAULTS.limitMode;
    const rawLimit = Number(input.customLimit);
    const customLimit = Number.isSafeInteger(rawLimit) && rawLimit >= 1000 && rawLimit <= 2000000
      ? rawLimit
      : DEFAULTS.customLimit;
    return { limitMode, customLimit };
  }

  function getThreshold(settings) {
    const chosen = normalizeSettings(settings);
    return chosen.limitMode === "custom"
      ? { limit: chosen.customLimit, label: "自定义 · " + chosen.customLimit.toLocaleString("zh-CN") + " 历史参考" }
      : PRESETS[chosen.limitMode];
  }

  function evaluate(tokens, settings) {
    const { limit, label } = getThreshold(settings);
    const counted = Number.isFinite(tokens) && tokens > 0 ? Math.floor(tokens) : 0;
    const ratio = counted / limit;
    const percent = Math.round(ratio * 1000) / 10;
    const level = ratio >= 0.95 ? "critical" : ratio >= 0.85 ? "warning" : ratio >= 0.70 ? "prepare" : "normal";
    const advice = level === "critical"
      ? "已到达人工历史参考线附近，可检查是否需要 GSD HANDOFF；这不代表对话已满。"
      : level === "warning"
        ? "建议整理 HANDOFF、未解决问题和下一阶段任务；仅作为工作节奏提醒。"
        : level === "prepare"
          ? "建议更新 STATE、SUMMARY，作为日常 GSD 里程碑。"
          : "暂无交接提醒；仍需以实际对话表现判断。";
    return {
      counted, limit, label, percent, level, advice,
      width: Math.min(100, Math.max(0, percent)),
      gap: Math.max(0, limit - counted),
      overBy: Math.max(0, counted - limit)
    };
  }

  const api = { PRESETS, DEFAULTS, normalizeSettings, getThreshold, evaluate };
  root.__tokenCounterCapacity = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
