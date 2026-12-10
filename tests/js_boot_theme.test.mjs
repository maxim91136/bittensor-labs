// Terminal boot sequence, matrix glitch overlay, theme toggle, DL360 seal and the halving history endpoint.
import test, { mock } from 'node:test';
import assert from 'node:assert';
import { installBrowser, FakeElement } from './helpers/browser.mjs';
import { kv, ctx, json } from './helpers/ctx.mjs';

import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// These scripts run on import, so every test needs a fresh evaluation. Node caches module-syntax-detected
// .js files by path, query string or not, so a fresh copy under a new name is imported instead (no relative imports inside).
const dir = mkdtempSync(join(tmpdir(), 'fresh-'));
let n = 0;
const fresh = async f => {
  const copy = join(dir, `m${++n}.mjs`);
  writeFileSync(copy, readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
  return import(pathToFileURL(copy).href);
};

const run = fn => async () => {
  const b = installBrowser();
  mock.timers.enable({ apis: ['setTimeout'], now: 0 });
  try { await fn(b); } finally { mock.timers.reset(); b.restore(); }
};

// ---------- terminal boot ----------
function bootPage(b, { lines = true } = {}) {
  b.el('terminalBoot');
  if (lines) ['termLine1', 'termLine2', 'termLine3'].forEach(id => b.el(id));
  const done = [];
  b.document.addEventListener('terminalBootDone', () => done.push(1));
  return done;
}

test('terminalBoot: shows three lines, fades out, then announces it is done', run(async b => {
  const done = bootPage(b);
  await fresh('js/modules/terminalBoot.js');
  assert.equal(b.els.termLine1.textContent, '> connecting to bittensor...');
  assert.ok(b.els.termLine1.classes.has('visible'));
  mock.timers.tick(800); mock.timers.tick(800);
  assert.equal(b.els.termLine3.textContent, '> [pill me]');
  mock.timers.tick(600);          // all lines shown: wait, then fade
  mock.timers.tick(800);
  assert.ok(b.els.terminalBoot.classes.has('fade-out'));
  assert.equal(done.length, 0);
  mock.timers.tick(400);
  assert.ok(b.els.terminalBoot.classes.has('hidden'));
  assert.equal(done.length, 1);
}));

test('terminalBoot: missing line elements skip the animation but still announce the end', run(async b => {
  const done = bootPage(b, { lines: false });
  await fresh('js/modules/terminalBoot.js');
  assert.ok(b.els.terminalBoot.classes.has('hidden'));
  assert.equal(done.length, 1);
}));

test('terminalBoot: without the overlay nothing happens; waits for DOMContentLoaded while loading', run(async b => {
  await fresh('js/modules/terminalBoot.js');           // no overlay: silent
  b.document.readyState = 'loading';
  const done = bootPage(b);
  await fresh('js/modules/terminalBoot.js');
  assert.equal(b.els.termLine1.textContent, '');
  b.document.dispatchEvent({ type: 'DOMContentLoaded' });
  assert.equal(b.els.termLine1.textContent, '> connecting to bittensor...');
  assert.equal(done.length, 0);
}));

test('terminalBoot: a stuck sequence is hidden by the safety timeout', run(async b => {
  const done = bootPage(b);
  await fresh('js/modules/terminalBoot.js');
  b.els.termLine2.classList = null;                  // breaks the second step
  mock.timers.tick(800);
  assert.ok(b.els.terminalBoot.classes.has('hidden'));
  assert.equal(done.length, 1);
}));

test('terminalBoot: the forced timeout fires when the sequence never finishes', run(async b => {
  const done = bootPage(b);
  await fresh('js/modules/terminalBoot.js');
  mock.timers.tick(3000);
  assert.ok(b.els.terminalBoot.classes.has('fade-out'));
  mock.timers.tick(400);
  assert.equal(done.length, 1);
}));

// ---------- glitch overlay ----------
test('showMatrixGlitch: builds the overlay once, fills it with escaped glyphs and removes it again', run(async b => {
  await fresh('glitch.js');
  assert.equal(typeof window.showMatrixGlitch, 'function');
  b.document.body.classList.add('x');
  window.showMatrixGlitch({ duration: 100, fade: 50, rows: 5, glyphs: '<&>', palette: ['#111'] });
  const overlay = b.document.body.children[0];
  assert.equal(overlay.id, 'matrixGlitch');
  assert.equal(overlay.style.display, 'flex');
  const code = overlay.children[0];
  assert.equal((code.innerHTML.match(/<span style="color:#111;">/g) || []).length > 20, true);
  assert.ok(!/<span style="color:#111;"><</.test(code.innerHTML));
  assert.match(code.innerHTML, /&lt;|&amp;|&gt;/);
  assert.ok(overlay.classes.has('active'));
  mock.timers.tick(100);
  assert.ok(!overlay.classes.has('active'));
  mock.timers.tick(50);
  assert.equal(overlay.style.display, 'none');
}));

test('showMatrixGlitch: respects no-glitch, reuses its overlay, and survives errors', run(async b => {
  await fresh('glitch.js');
  b.document.body.classList.add('no-glitch');
  window.showMatrixGlitch();
  assert.equal(b.document.body.children.length, 0);
  b.document.body.classList.remove('no-glitch');
  b.els.matrixGlitch = new FakeElement('matrixGlitch');
  b.els.matrixGlitch.found['.matrix-glitch-code'] = new FakeElement('c');
  window.showMatrixGlitch();
  assert.equal(b.els.matrixGlitch.style.display, 'flex');
  assert.equal(b.document.body.children.length, 0);
  const err = console.error; console.error = () => {};
  window._debug = true;
  try { b.document.body.classList = null; assert.doesNotThrow(() => window.showMatrixGlitch()); } finally { console.error = err; delete window._debug; }
}));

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

// ---------- DL360 seal ----------
class FakeObserver { constructor(fn) { FakeObserver.fn = fn; } observe(el, opts) { FakeObserver.opts = opts; } }

function sealPage(b, { lang = 'de', footer = true } = {}) {
  globalThis.MutationObserver = FakeObserver;
  b.document.documentElement.lang = lang;
  const foot = new FakeElement('footer');
  b.document.currentScript = { getAttribute: k => (k === 'data-domain' ? 'bittensor-labs.com' : null) };
  const sel = footer ? { footer: foot } : {};
  b.document.querySelector = s => sel[s] || null;
  return foot;
}

test('dl360: appends the seal to the footer in German, relinks in English and does not duplicate', run(async b => {
  const foot = sealPage(b);
  await fresh('dl360.js');
  assert.equal(foot.children.length, 1);
  const a = foot.children[0].children[0];
  assert.equal(a.id, 'dl360-marke');
  assert.equal(a.href, 'https://dreierlabs.com/audit/#dl360-bittensor-labs.com');
  assert.equal(a.lastChild.textContent, 'Dreier-Labs-360-Siegel ↗');
  b.els['dl360-marke'] = a;
  b.document.documentElement.lang = 'en';
  FakeObserver.fn();
  assert.equal(a.href, 'https://dreierlabs.com/audit/#dl360-bittensor-labs.com'); // waiting for the next frame
  b.flushFrames();
  assert.equal(a.href, 'https://dreierlabs.com/en/audit/#dl360-bittensor-labs.com');
  assert.equal(foot.children.length, 1);
}));

test('dl360: without a footer it falls back to the privacy link, or to nothing', run(async b => {
  sealPage(b, { footer: false });
  await fresh('dl360.js');                           // nothing to attach to: silent
  const parent = new FakeElement('p');
  b.document.querySelector = s => (s.startsWith('a[href') ? { parentElement: parent } : null);
  await fresh('dl360.js');
  assert.equal(parent.children.length, 1);
  assert.deepEqual(FakeObserver.opts.attributeFilter, ['lang']);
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
