(function (root) {
  "use strict";

  const PRESETS = Object.freeze({
    thinking: Object.freeze({ limit: 128000, label: "Thinking · 128K 输入参考" }),
    instant: Object.freeze({ limit: 54000, label: "Instant · 54K 总上下文参考" })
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
      ? { limit: chosen.customLimit, label: "自定义 · " + chosen.customLimit.toLocaleString("zh-CN") + " Token 参考" }
      : PRESETS[chosen.limitMode];
  }

  function evaluate(tokens, settings) {
    const { limit, label } = getThreshold(settings);
    const counted = Number.isFinite(tokens) && tokens > 0 ? Math.floor(tokens) : 0;
    const ratio = counted / limit;
    const percent = Math.round(ratio * 1000) / 10;
    const level = ratio >= 0.95 ? "critical" : ratio >= 0.85 ? "warning" : ratio >= 0.70 ? "prepare" : "normal";
    const advice = level === "critical"
      ? "历史累计已接近或超过参考阈值，建议尽快完成 GSD HANDOFF。"
      : level === "warning"
        ? "建议整理 HANDOFF、未解决问题和下一阶段任务。"
        : level === "prepare"
          ? "建议更新 STATE、SUMMARY，准备阶段交接信息。"
          : "暂无交接提醒，可以继续当前开发阶段。";
    return {
      counted, limit, label, percent, level, advice,
      width: Math.min(100, Math.max(0, percent)),
      gap: Math.max(0, limit - counted)
    };
  }

  const api = { PRESETS, DEFAULTS, normalizeSettings, getThreshold, evaluate };
  root.__tokenCounterCapacity = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
