// The glitch overlay script defines window.showMatrixGlitch when it is imported (once per process).
import test, { mock } from 'node:test';
import assert from 'node:assert';
import { installBrowser, FakeElement } from './helpers/browser.mjs';

let loaded = false;
const load = async () => { if (!loaded) { loaded = true; await import('../glitch.js'); } };
const run = fn => async () => {
  const b = installBrowser();
  mock.timers.enable({ apis: ['setTimeout'], now: 0 });
  try { await fn(b); } finally { mock.timers.reset(); b.restore(); }
};

test('showMatrixGlitch: builds the overlay once, fills it with escaped glyphs and removes it again', run(async b => {
  await load();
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
  await load();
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

