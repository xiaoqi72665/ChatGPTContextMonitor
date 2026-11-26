const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const themes = require("../theme-presets.js");
const root = path.resolve(__dirname, "..");

test("six themes are present with unique IDs; invalid theme falls back to original auto mode", () => {
  assert.deepEqual(themes.THEMES.map(x => x.id),
    ["system","aurora","sunset","latte","tokyo","nord"]);
  assert.equal(new Set(themes.THEMES.map(x => x.id)).size,6);
  assert.equal(themes.normalize("aurora"),"aurora");
  assert.equal(themes.normalize("unknown"),"system");
  assert.equal(themes.normalize(undefined),"system");
});

test("shared palette covers the popup and floating badge without extra permissions", () => {
  const css = fs.readFileSync(path.join(root,"themes.css"),"utf8");
  const popup = fs.readFileSync(path.join(root,"popup.html"),"utf8");
  const manifest = JSON.parse(fs.readFileSync(path.join(root,"manifest.json"),"utf8"));
  const content = fs.readFileSync(path.join(root,"content.js"),"utf8");
  assert.deepEqual(manifest.content_scripts[0].css, ["themes.css","content.css"]);
  assert.match(popup,/href="themes.css"/);
  assert.match(popup,/src="theme-presets.js"/);
  for(const {id} of themes.THEMES) {
    assert.match(popup,new RegExp('data-theme-choice="'+id+'"'));
    assert.match(css,new RegExp('data-theme-choice="'+id+'"'));
    if(id!=="system") {
      assert.ok(css.includes(':root[data-theme="'+id+'"]'));
      assert.ok(css.includes('#tc-badge[data-theme="'+id+'"]'));
    }
  }
  assert.match(content,/changes\.themeId/);
  assert.match(content,/settings\.themeId/);
  assert.match(content,/themeId === "system"/);
  assert.deepEqual(manifest.permissions,["storage","activeTab"]);
});

test("colorful palettes provide background, text and colored progress gradients", () => {
  const css = fs.readFileSync(path.join(root,"themes.css"),"utf8");
  for(const id of ["aurora","sunset","latte","tokyo","nord"]) {
    const start = css.indexOf(':root[data-theme="'+id+'"]');
    const end = css.indexOf("}",start);
    const section = css.slice(start,end);
    for(const prop of ["--ui-card","--ui-text","--ui-muted","--ui-border","--ui-track","--ui-progress","--ui-accent"]) {
      assert.ok(section.includes(prop+":"), id+" missing "+prop);
    }
    assert.match(section,/--ui-progress:\s*linear-gradient\(/);
  }
});
