const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");

test("minimal UI keeps only the basic counter and no sample recorder", () => {
  const popup = fs.readFileSync(path.join(root, "popup.html"), "utf8");
  const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
  assert.match(popup, /历史累计 Token/);
  assert.match(popup, /<details class="help">/);
  assert.doesNotMatch(popup, /已满样本|标记当前对话已满|复制已满样本/);
  assert.match(content, /data-tc-total/);
  assert.match(content, /data-tc-messages/);
  assert.match(content, /data-tc-mode/);
  assert.doesNotMatch(content, /__tokenCounterObservations/);
  assert.equal(fs.existsSync(path.join(root, "limit-observations.js")), false);
});

test("compact numbers match readable Chinese counters", () => {
  const src = fs.readFileSync(path.join(root, "content.js"), "utf8");
  const m = src.match(/function formatCompactTokens\(value\) \{[\s\S]*?\n\}/);
  assert.ok(m);
  const sandbox = {formatCount: (n) => String(n)};
  vm.runInNewContext(m[0] + "; this.f = formatCompactTokens;", sandbox);
  assert.equal(sandbox.f(988), "988");
  assert.equal(sandbox.f(140814), "140.8K");
  assert.equal(sandbox.f(597801), "597.8K");
  assert.equal(sandbox.f(1000000), "1M");
});

test("popup shows compact overview and applies manual reference settings", async () => {
  const ids = new Map();
  function el(id) {
    if (!ids.has(id)) ids.set(id, {
      textContent: "", value: "", hidden: false, checked: true, disabled: false,
      handlers: {}, addEventListener(type, fn) {this.handlers[type] = fn;},
      setCustomValidity() {}, reportValidity() {}
    });
    return ids.get(id);
  }
  const changes = [];
  const stats = {ready: true, totalTokens: 140814, userTokens: 2138, assistantTokens: 138673,
    messageCount: 988, debug: {partial: false}, badgeVisible: true};
  const sandbox = {
    document: {getElementById: el},
    chrome: {
      runtime: {lastError: null},
      tabs: {
        query(_arg, cb) {cb([{id: 9, url:"https://chatgpt.com/c/test-conversation"}]);},
        sendMessage(_id, _msg, cb) {cb(stats);}
      },
      storage: {sync: {
        get(defaults, cb) {cb(defaults);},
        set(value) {changes.push(value);}
      }}
    },
    globalThis: null, Intl, Promise, Number
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const file of ["capacity-guide.js","popup.js"]) {
    vm.runInContext(fs.readFileSync(path.join(root,file),"utf8"),sandbox,{filename:file});
  }
  for (let i=0;i<3;i++) await new Promise(setImmediate);
  assert.equal(el("totalTokens").textContent, "140,814");
  assert.equal(el("messageCount").textContent, "988 条消息");
  assert.match(el("referenceStatus").textContent, /已过/);
  el("limitMode").value = "custom";
  el("limitMode").handlers.change();
  assert.equal(el("customLimitRow").hidden, false);
  el("customLimit").value = "700000";
  el("customLimit").handlers.change();
  assert.equal(changes.at(-1).customLimit, 700000);
  assert.equal(el("referenceStatus").textContent, "未到人工参考线");
});
