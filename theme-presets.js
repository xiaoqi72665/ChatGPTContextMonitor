(function (root) {
  "use strict";
  const DEFAULT_THEME = "system";
  const THEMES = Object.freeze([
    Object.freeze({id: "system", name: "跟随系统"}),
    Object.freeze({id: "aurora", name: "极光渐变"}),
    Object.freeze({id: "sunset", name: "蜜桃日落"}),
    Object.freeze({id: "latte", name: "奶油拿铁"}),
    Object.freeze({id: "tokyo", name: "东京夜色"}),
    Object.freeze({id: "nord", name: "冰川蓝"})
  ]);
  const ids = new Set(THEMES.map(theme => theme.id));
  function normalize(value) {
    return ids.has(value) ? value : DEFAULT_THEME;
  }
  const api = { DEFAULT_THEME, THEMES, normalize };
  root.__chatGsdThemes = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
