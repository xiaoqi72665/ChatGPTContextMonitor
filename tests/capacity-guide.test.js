const { test } = require("node:test");
const assert = require("node:assert/strict");
const capacity = require("../capacity-guide.js");

test("defaults to Plus Thinking input reference", () => {
  const result = capacity.evaluate(64000);
  assert.equal(result.limit, 128000);
  assert.equal(result.percent, 50);
  assert.equal(result.gap, 64000);
  assert.equal(result.level, "normal");
});
test("preset and custom limits work without claiming real remaining context", () => {
  assert.equal(capacity.evaluate(27000, { limitMode: "instant" }).percent, 50);
  assert.equal(capacity.evaluate(50000, { limitMode: "custom", customLimit: 100000 }).percent, 50);
  assert.equal(capacity.normalizeSettings({ limitMode: "custom", customLimit: "not-a-number" }).customLimit, 128000);
  assert.equal(capacity.normalizeSettings({ limitMode: "bad-mode" }).limitMode, "thinking");
  assert.equal(capacity.normalizeSettings({ limitMode: "custom", customLimit: -5 }).customLimit, 128000);
});
test("GSD warning boundaries and over-limit display", () => {
  assert.equal(capacity.evaluate(89599).level, "normal");
  assert.equal(capacity.evaluate(89600).level, "prepare");
  assert.equal(capacity.evaluate(108800).level, "warning");
  assert.equal(capacity.evaluate(121600).level, "critical");
  const exceeded = capacity.evaluate(200000);
  assert.equal(exceeded.width, 100);
  assert.equal(exceeded.gap, 0);
  assert.ok(exceeded.percent > 100);
});
