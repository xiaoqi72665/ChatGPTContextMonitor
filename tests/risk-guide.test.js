const test = require("node:test");
const assert = require("node:assert/strict");
const risk = require("../risk-guide.js");

function fixture(roles = []) {
  const mapping = { root: { parent: null, message: null } };
  let parent = "root";
  roles.forEach((role, index) => {
    const id = "m" + index;
    mapping[id] = {parent, message: {author: {role}, metadata: {}}};
    parent = id;
  });
  return {mapping, current_node: parent};
}
test("Plus heuristic measures selected structural branch not historical tokens", () => {
  const m = risk.measure(fixture(["assistant", "tool", "assistant", "user"]), true);
  assert.equal(m.available, true);
  assert.equal(m.effective, 3);
  assert.equal(m.roles.tool, 1);
  assert.equal(risk.evaluate({ ...m, effective: 990 }, true).percent, 50);
});
test("hidden and system nodes reduce the experimental effective load", () => {
  const f = fixture(["assistant", "assistant", "tool", "system"]);
  f.mapping.m1.message.metadata.is_hidden = true;
  const m = risk.measure(f,true);
  assert.equal(m.hidden, 1);
  assert.equal(m.effective, 1);
  const other = fixture(["assistant", "tool"]);
  other.mapping.m1.metadata = {is_visually_hidden_from_conversation:true};
  assert.equal(risk.measure(other,true).effective, 1);
});
test("paginated long conversation can use merged messages with an approximation flag", () => {
  const data = {
    mapping: {last: {parent:"missing",message:{author:{role:"assistant"}}}},
    current_node: "last",
    messages: [
      {author:{role:"user"}},
      {author:{role:"assistant"}},
      {author:{role:"tool"}}
    ]
  };
  const result = risk.measure(data, false);
  assert.equal(result.available,true);
  assert.equal(result.approximate,true);
  assert.equal(result.effective,2);
  assert.equal(risk.evaluate(result,true).usable,true);
});
test("incomplete or missing mapping never becomes a fabricated percentage", () => {
  assert.equal(risk.evaluate(risk.measure({},false),true).usable,false);
  assert.equal(risk.evaluate(risk.measure(fixture(["assistant"]),false),true).label,"数据不足");
  assert.equal(risk.evaluate(null,false).display,"—");
});
test("70/85/97% thresholds and over 100% do not falsely mean confirmed full", () => {
  function r(load) { return risk.evaluate({available:true,effective:load},true); }
  assert.equal(r(1000).level,"normal");
  assert.equal(r(1386).level,"watch");
  assert.equal(r(1683).level,"handoff");
  assert.equal(r(1921).level,"high");
  assert.equal(r(2800).display,"100%+");
  assert.equal(r(2800).confirmed,false);
  assert.equal(r(100).percent,5);
});
test("only a native maximum-length notice can mark full", () => {
  assert.equal(risk.matchesOfficialLimitNotice("You've reached the maximum length for this conversation."), true);
  assert.equal(risk.matchesOfficialLimitNotice("此对话已达到最大长度"),true);
  assert.equal(risk.matchesOfficialLimitNotice("Too many requests, try again later"),false);
  const confirmed = risk.evaluate(null,false,true);
  assert.equal(confirmed.confirmed,true);
  assert.equal(confirmed.display,"已满");
});
