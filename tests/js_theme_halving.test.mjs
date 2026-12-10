// Theme toggle and the halving history endpoint.
import test, { mock } from 'node:test';
import assert from 'node:assert';
import { installBrowser, FakeElement } from './helpers/browser.mjs';
import { kv, ctx, json } from './helpers/ctx.mjs';

let n = 0;
const fresh = f => import(`../${f}?t=${++n}`);

const run = fn => async () => {
  const b = installBrowser();
  try { await fn(b); } finally { b.restore(); }
};

// ---------- theme toggle ----------
function themePage(b, store = {}) {
  ['bgToggleBtn', 'moonIcon', 'sunIcon', 'fngSpoonImage', 'mapThumb', 'refresh-indicator'].forEach(id => b.el(id));
  Object.entries(store).forEach(([k, v]) => localStorage.setItem(k, v));
  const disclaimer = new FakeElement('d'); disclaimer.classes.add('disclaimer-card');
  const child = new FakeElement('ch'); const link = new FakeElement('a');
  disclaimer.found['.disclaimer-text, .disclaimer-header h3, .coingecko-attribution, .source-label'] = [child];
  disclaimer.found.a = [link];
  const price = new FakeElement('p'); price.classes.add('price-pill');
  const halving = new FakeElement('h'); halving.classes.add('halving-pill');
  const footer = new FakeElement('f'); const para = new FakeElement('para'); footer.found.p = [para];
  const card = new FakeElement('card');
  const sel = {
    '.disclaimer-card, .price-pill, .halving-pill': [disclaimer, price, halving],
    '.site-footer': [footer],
    'header.site-header': b.el('hdr')
  };
  const origAll = b.document.querySelectorAll, origOne = b.document.querySelector;
  b.document.querySelectorAll = s => sel[s] || (s.startsWith('.dashboard-card') ? [card] : origAll(s));
  b.document.querySelector = s => sel[s] || origOne(s);
  return { disclaimer, child, link, price, halving, footer, para, card };
}

test('themeToggle: light mode paints inline fallbacks, dark mode clears them, the click flips and stores', run(async b => {
  const { initThemeToggle } = await fresh('js/modules/themeToggle.js');
  assert.equal(initThemeToggle(), null);              // buttons missing
  const p = themePage(b, { bgMode: 'light' });
  const ctl = initThemeToggle();
  assert.equal(ctl.isLightMode(), true);
  assert.ok(p.card.classes.has('light-bg'));
  assert.equal(b.els.fngSpoonImage.src, 'assets/fng-spoon-white.png');
  assert.equal(p.disclaimer.style.background, '#fff');
  assert.equal(p.child.style.webkitTextFillColor, '#000');
  assert.equal(p.link.style.color, '#22c55e');
  assert.equal(p.price.style.borderLeft, '4px solid #22c55e');
  assert.equal(p.halving.style.borderLeft, '4px solid #ff6b35');
  assert.equal(p.footer.style.background, '#dadada');
  assert.equal(p.para.style.color, '#222');
  assert.equal(b.els.mapThumb.src, 'assets/miner-map-thumb-light.png');
  b.els.mapThumb.onerror();
  assert.equal(b.els.mapThumb.src, 'assets/miner-map-thumb.png');
  assert.equal(b.els.hdr.style.background, '#dadada');
  assert.deepEqual([b.els.moonIcon.style.display, b.els.sunIcon.style.display], ['none', 'inline']);

  b.els.bgToggleBtn.click();                          // light -> dark
  assert.equal(ctl.isLightMode(), false);
  assert.equal(localStorage.getItem('bgMode'), 'dark');
  assert.equal(p.disclaimer.style.background, '');
  assert.equal(p.link.style.color, undefined);
  assert.equal(p.footer.style.background, '');
  assert.equal(b.els.fngSpoonImage.src, 'assets/fng-spoon-black.png');
  assert.deepEqual([b.els.moonIcon.style.display, b.els.sunIcon.style.display], ['inline', 'none']);
  b.els.bgToggleBtn.click();                          // dark -> light
  assert.equal(localStorage.getItem('bgMode'), 'light');
  assert.equal(ctl.isLightMode(), true);
}));

test('themeToggle: starts dark by default and tolerates missing optional elements', run(async b => {
  const { initThemeToggle } = await fresh('js/modules/themeToggle.js');
  ['bgToggleBtn', 'moonIcon', 'sunIcon'].forEach(id => b.el(id));
  const ctl = initThemeToggle();
  assert.equal(ctl.isLightMode(), false);
  ctl.setLightMode(true);
  assert.equal(ctl.isLightMode(), true);
}));

// ---------- halving history endpoint ----------
test('halving: preflight, KV missing, empty, array and object formats, and errors', async () => {
  const { onRequest } = await import('../functions/api/halving.js');
  assert.equal((await onRequest(ctx({ method: 'OPTIONS' }))).status, 204);
  assert.equal((await onRequest(ctx())).status, 500);
  const empty = await onRequest(ctx({ store: kv() }));
  assert.deepEqual(await json(empty), { halvings: [], last_halving: null, _status: 'no_halvings_yet' });
  const arr = await json(await onRequest(ctx({ store: kv({ halving_history: JSON.stringify([{ block: 1 }, { block: 2 }]) }) })));
  assert.deepEqual([arr.halvings.length, arr.last_halving.block, arr._status], [2, 2, 'ok']);
  const obj = await json(await onRequest(ctx({ store: kv({ halving_history: JSON.stringify({ halvings: [{ block: 9 }] }) }) })));
  assert.equal(obj.last_halving.block, 9);
  const none = await json(await onRequest(ctx({ store: kv({ halving_history: JSON.stringify({}) }) })));
  assert.equal(none.last_halving, null);
  const bad = await onRequest(ctx({ store: kv({ halving_history: '{nope' }) }));
  assert.equal(bad.status, 500);
});
