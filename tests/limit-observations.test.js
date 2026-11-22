const test = require("node:test");
const assert = require("node:assert/strict");
const obs = require("../limit-observations.js");
const key = "a".repeat(64);
const stats = { ready: true, totalTokens: 140814, userTokens: 2138, assistantTokens: 138673, messageCount: 988, userMessageCount: 10, assistantMessageCount: 978, source: "backend-api", debug: { partial: false } };
test("captures only numeric observations and a hashed conversation key", () => {
 const record = obs.makeObservation(key, { ...stats, conversationId: "PRIVATE", text: "PRIVATE" }, "thinking", "full", "2026-11-23T00:00:00.000Z");
 assert.equal(record.key, key);
 assert.equal(record.quality, "complete");
 assert.equal(record.userMessageCount, 10);
 assert.equal(record.assistantSharePercent, 98.5);
 assert.equal(record.declaredMode, "thinking");
 assert.equal(record.reportedReason, "full");
 assert.ok(!JSON.stringify(record).includes("PRIVATE"));
});
test("partial data is labeled, unknown model stays unknown", () => {
 const record = obs.makeObservation(key, { ...stats, debug: { partial: true } }, "unspecified", "something");
 assert.equal(record.quality, "partial");
 assert.equal(record.declaredMode, "unknown");
 assert.equal(record.reportedReason, "unknown");
});
test("requires usable stats and hashed id", () => {
 assert.throws(() => obs.makeObservation("raw-id", stats), /hash/);
 assert.throws(() => obs.makeObservation(key, { ...stats, ready: false }), /No counted/);
});
test("upsert is idempotent, trim is bounded, remove works", () => {
 const first = obs.makeObservation(key, stats);
 const replacement = { ...first, reportedReason: "too-long" };
 assert.deepEqual(obs.mergeObservation([first], replacement), [replacement]);
 const many = Array.from({ length: 104 }, (_, i) => ({ key: String(i), recordedAt: "2026-01-01" }));
 const merged = obs.mergeObservation(many, first);
 assert.equal(merged.length, 100);
 assert.equal(obs.removeObservation([first, replacement], key).length, 0);
});
test("empty and malformed stats never create misleading percentages", () => {
 assert.equal(obs.summarize({}).assistantSharePercent, 0);
 assert.equal(obs.summarize({ totalTokens: 2, assistantTokens: Infinity }).assistantTokens, 0);
});
