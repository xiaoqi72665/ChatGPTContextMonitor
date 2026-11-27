const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");

test("compact badge has a risk progress bar without extra management UI", () => {
  const popup = fs.readFileSync(path.join(root, "popup.html"), "utf8");
  const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
  assert.match(popup, /对话长度风险/);
  assert.match(popup, /riskBar/);
  assert.match(popup, /<details class="help">/);
  assert.doesNotMatch(popup, /样本|JSON|手动标记/);
  assert.match(content, /data-tc-risk-bar/);
  assert.match(content, /data-tc-risk-percent/);
  assert.match(content, /data-tc-total/);
  assert.match(content, /data-tc-messages/);
  assert.match(content, /data-tc-mode/);
  assert.match(content, /__chatGsdRisk\.measure\(conversation,/);
});
test("compact numbers remain readable", () => {
  const src = fs.readFileSync(path.join(root, "content.js"), "utf8");
  const m = src.match(/function formatCompactTokens\(value\) \{[\s\S]*?\n\}/);
  assert.ok(m);
  const sandbox = {formatCount: n => String(n)};
  vm.runInNewContext(m[0] + "; this.f = formatCompactTokens;", sandbox);
  assert.equal(sandbox.f(988), "988");
  assert.equal(sandbox.f(140814), "140.8K");
  assert.equal(sandbox.f(597801), "597.8K");
  assert.equal(sandbox.f(1000000), "1M");
});
test("popup displays experiment risk score and keeps visible toggle", async () => {
  const nodes = new Map();
  function el(id) {
    if (!nodes.has(id)) nodes.set(id, {
      textContent: "", checked: true, disabled: false, value: "", style: {}, dataset: {},
      handlers: {}, addEventListener(type, fn) { this.handlers[type] = fn; },
      setAttribute(name, value) {this[name] = value;}
    });
    return nodes.get(id);
  }
  const themeButtons = ["system", "aurora", "sunset", "latte", "tokyo", "nord"].map(name => {
    const button = el("theme-" + name);
    button.dataset = { themeChoice: name };
    button.setAttribute = function (key, value) { this[key] = value; };
    return button;
  });
  const storageWrites = [];
  let stats = {
    ready:true, totalTokens:140814, userTokens:2138, assistantTokens:138673,
    messageCount:988, badgeVisible:true, nativeLimitConfirmed:false,
    debug: {partial:false,riskLoad:{
      available:true,effective:990,roles:{assistant:600,tool:400,system:0},hidden:10
    }}
  };
  let reloadPopup;
  const sandbox = {
    __watchServiceStatus() {},
    document: {
      getElementById: el,
      querySelectorAll() { return themeButtons; },
      documentElement: { dataset: {} }
    },
    chrome: {
      runtime: {lastError:null},
      tabs: {
        query(_q, cb) {cb([{id:9,url:"https://chatgpt.com/c/test"}]);},
        sendMessage(_id,_msg,cb) {cb(stats);}
      },
      storage: {sync:{
        get(defaults,cb) {reloadPopup = () => cb(defaults); reloadPopup();},
        set(value) {storageWrites.push(value);}
      }}
    },
    Intl, Promise, Number
  };
  vm.createContext(sandbox);
  for (const file of ["risk-guide.js","theme-presets.js","popup.js"]) {
    vm.runInContext(fs.readFileSync(path.join(root,file),"utf8"),sandbox,{filename:file});
  }
  for (let i=0;i<3;i++) await new Promise(setImmediate);
  assert.equal(el("totalTokens").textContent,"140,814");
  assert.equal(el("messageCount").textContent,"988 条消息");
  assert.equal(el("riskPercent").textContent,"50%");
  assert.equal(el("riskFill").style.transform,"scaleX(0.5)");
  assert.equal(el("riskBar").dataset.level,"normal");
  assert.match(el("riskDetails").textContent,/990 \/ 1,980/);
  el("badgeToggle").checked=false;
  el("badgeToggle").handlers.change();
  assert.equal(storageWrites[0].badgeVisible,false);
  themeButtons.find(button => button.dataset.themeChoice === "aurora").handlers.click();
  assert.equal(sandbox.document.documentElement.dataset.theme, "aurora");
  assert.equal(storageWrites.at(-1).themeId, "aurora");
  assert.equal(themeButtons.find(button => button.dataset.themeChoice === "aurora")["aria-pressed"], "true");
  assert.equal(themeButtons.find(button => button.dataset.themeChoice === "system")["aria-pressed"], "false");
  assert.equal(el("statusLine").textContent, "统计已更新");
  stats = { ready: false, source: "no-conversation" };
  reloadPopup();
  for (let i=0;i<3;i++) await new Promise(setImmediate);
  assert.equal(el("totalTokens").textContent, "—");
  assert.match(el("statusLine").textContent, /请先打开一个已保存的 ChatGPT 对话/);
});
