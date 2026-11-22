const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");
const root = path.resolve(__dirname, "..");

test("popup records, copies and removes a full-chat observation without conversation text", async () => {
  const elements = new Map();
  const ensure = (id) => {
    if (!elements.has(id)) elements.set(id, {
      textContent: "", checked: true, disabled: false, value: "", hidden: false,
      style: {}, dataset: {}, handlers: {},
      addEventListener(event, callback) { this.handlers[event] = callback; },
      setAttribute(name, value) { this[name] = value; },
      setCustomValidity() {}, reportValidity() {}
    });
    return elements.get(id);
  };
  const stored = {};
  const reportedText = [];
  const stats = {
    ready: true, totalTokens: 140814, userTokens: 2138, assistantTokens: 138673,
    messageCount: 988, userMessageCount: 25, assistantMessageCount: 963,
    source: "backend-api", mode: "backend-api · o200k_base", badgeVisible: true,
    debug: { partial: false }
  };
  const sandbox = {
    document: { getElementById: ensure },
    chrome: {
      runtime: { lastError: null },
      tabs: {
        query(_filter, callback) { callback([{ id: 5, url: "https://chatgpt.com/c/private-conversation-123" }]); },
        sendMessage(_tabId, _message, callback) { callback(stats); }
      },
      storage: {
        sync: {
          get(defaults, cb) { cb(defaults); },
          set(_data, cb) { cb?.(); }
        },
        local: {
          get(defaults, cb) { cb({ ...defaults, ...stored }); },
          set(obj, cb) { Object.assign(stored, obj); cb?.(); }
        }
      }
    },
    navigator: { clipboard: { async writeText(text) { reportedText.push(text); } } },
    TextEncoder, crypto: webcrypto, URL, Intl, Date, Promise
  };
  vm.createContext(sandbox);
  for (const file of ["capacity-guide.js", "limit-observations.js", "popup.js"]) {
    vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), sandbox, { filename: file });
  }
  for (let n = 0; n < 4; n += 1) await new Promise(setImmediate);
  assert.equal(ensure("markFullButton").disabled, false);
  assert.match(ensure("capacityPercent").textContent, /超过人工参考线/);
  assert.match(ensure("capacityGap").textContent, /超出人工参考线/);
  assert.match(ensure("roleBreakdown").textContent, /用户 25 · AI 963/);
  assert.doesNotMatch(ensure("capacityGap").textContent, /剩余/);

  ensure("observedMode").value = "thinking";
  ensure("observedReason").value = "full";
  await ensure("markFullButton").handlers.click();
  const samples = stored.gsdLimitObservationsV1;
  assert.equal(samples.length, 1);
  assert.equal(samples[0].declaredMode, "thinking");
  assert.equal(samples[0].reportedReason, "full");
  assert.equal(samples[0].messageCount, 988);
  assert.match(samples[0].key, /^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify(samples[0]), /private-conversation-123/);
  assert.match(ensure("markFullButton").textContent, /撤销/);

  await ensure("copyObservationsButton").handlers.click();
  assert.equal(reportedText.length, 1);
  assert.equal(JSON.parse(reportedText[0]).observations.length, 1);

  await ensure("markFullButton").handlers.click();
  assert.equal(stored.gsdLimitObservationsV1.length, 0);
  assert.match(ensure("markFullButton").textContent, /标记当前/);
});
