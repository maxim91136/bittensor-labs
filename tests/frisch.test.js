const test = require("node:test"), assert = require("node:assert");
const f = require("../frisch.js");
const el = (o) => Object.assign({ nodeType: 1, tagName: "DIV", scrollTop: 0, scrollLeft: 0, parentElement: null, hasAttribute: () => false }, o);
test("Standalone-Erkennung", () => {
  assert.equal(f.istApp({ navigator: { standalone: true } }), true);
  assert.equal(f.istApp({ navigator: {}, matchMedia: () => ({ matches: true }) }), true);
  assert.equal(f.istApp({ navigator: {}, matchMedia: () => ({ matches: false }) }), false);
  assert.equal(f.istApp({ navigator: {} }), false);
});
test("Schwelle beim Ziehen", () => {
  assert.equal(f.bereit(f.zugWeg(100)), false);
  assert.equal(f.bereit(f.zugWeg(146)), true);
  assert.equal(f.bereit(f.SCHWELLE - 1), false);
  assert.equal(f.bereit(f.SCHWELLE), true);
});
test("Eigene Gesten haben Vorrang", () => {
  assert.equal(f.sperrig(el({ tagName: "CANVAS" })), true);
  assert.equal(f.sperrig(el({ tagName: "INPUT" })), true);
  assert.equal(f.sperrig(el({ hasAttribute: (a) => a === "data-keinzug" })), true);
  const kind = el({ parentElement: el({ scrollTop: 12 }) });
  assert.equal(f.sperrig(kind), true);
  assert.equal(f.sperrig(el({ parentElement: el({}) })), false);
});
test("Zurückkehren erst nach 30 s", () => assert.equal(f.WEG_MS, 30000));
