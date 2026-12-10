// Auto-refresh countdown with its triple-click pause, and the two Matrix easter eggs it triggers.
import test, { mock } from 'node:test';
import assert from 'node:assert';
import { installBrowser } from './helpers/browser.mjs';
import * as rc from '../js/modules/refreshControls.js';
import { showSystemFailureEasterEgg, triggerNeoEasterEgg, resetNeoEasterEgg } from '../js/modules/easterEggs.js';

const sound = () => { const played = []; return { played, play: n => played.push(n) }; };
const run = fn => async () => {
  const b = installBrowser();
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_000_000 });
  try { await fn(b); } finally { mock.timers.reset(); resetNeoEasterEgg(); b.restore(); }
};
const esc = b => b.document.dispatchEvent({ type: 'keydown', key: 'Escape' });
const typed = el => el.children.map(c => c.textContent).join('');

// ---------- system failure overlay ----------
test('system failure: ignores early clicks, needs three quick clicks, then resumes everything', run(b => {
  const snd = sound(), calls = [];
  showSystemFailureEasterEgg({
    setRefreshPaused: v => calls.push(['paused', v]), setRefreshCountdown: v => calls.push(['count', v]), REFRESH_SECONDS: 42,
    renderRefreshIndicator: () => calls.push(['render']), startAutoRefresh: () => calls.push(['start']), MatrixSound: snd
  });
  const overlay = b.document.body.children.find(c => c.id === 'systemFailureOverlay');
  assert.ok(overlay);
  assert.deepEqual(snd.played, ['glitch']);
  const sub = overlay.children.find(c => /RESTORE/.test(c.textContent));
  assert.equal(sub.textContent, '[ TRIPLE-CLICK OR ESC TO RESTORE ]');
  overlay.onclick();                                 // too early (before 500 ms)
  assert.equal(sub.textContent, '[ TRIPLE-CLICK OR ESC TO RESTORE ]');
  mock.timers.tick(500);
  overlay.onclick();
  assert.equal(sub.textContent, '[ 2 MORE CLICKS ]');
  mock.timers.tick(400);
  assert.equal(sub.textContent, '[ TRIPLE-CLICK OR ESC TO RESTORE ]');
  mock.timers.tick(500);                             // the first click is now too old to count
  overlay.onclick(); overlay.onclick(); overlay.onclick();
  assert.deepEqual(calls, []);                       // closing takes 300 ms
  mock.timers.tick(300);
  assert.deepEqual(calls, [['paused', false], ['count', 42], ['render'], ['start']]);
  assert.equal(snd.played.at(-1), 'boot-ready');
  assert.ok(overlay.removed);
}));

test('system failure: Escape closes, a second call replaces the first, helpers are optional', run(b => {
  b.els.systemFailureOverlay = b.el('old');
  showSystemFailureEasterEgg();
  assert.ok(b.els.old.removed);
  const first = b.document.body.children.at(-1);
  esc(b);
  mock.timers.tick(300);
  assert.ok(first.removed);
  esc(b);                                            // listener is gone, no second close
  assert.equal(b.document.listeners.keydown.length, 0);
  b.els.systemFailureStyles = b.el('s');
  showSystemFailureEasterEgg({});                    // styles already present
  assert.equal(b.document.head.children.length, 1);
}));

// ---------- Neo easter egg ----------
test('Neo: shows the snippet once, fades it after 30 s, the Morpheus message types out and closes', run(b => {
  const snd = sound();
  triggerNeoEasterEgg(snd);
  const snippet = b.document.body.children.at(-1);
  assert.match(snippet.textContent + snippet.innerHTML, /Neo/);
  assert.deepEqual(snd.played, ['glitch']);
  triggerNeoEasterEgg(snd);                          // only once
  assert.equal(b.document.body.children.length, 1);
  mock.timers.tick(100);
  assert.equal(snippet.style.opacity, '1');
  snippet.dispatch('click');                         // open Morpheus
  mock.timers.tick(300);
  assert.ok(snippet.removed);
  const overlay = b.document.body.children.at(-1);
  mock.timers.tick(600);
  const box = overlay.children[1];
  const text = box.children[0];
  assert.ok(typeof text.textContent === 'string');
  for (let i = 0; i < 4000; i++) mock.timers.tick(50); // the whole text is typed out (chained timers need small steps)
  assert.ok(text.textContent.length > 50);
  assert.ok(snd.played.includes('boot-typing'));
  assert.match(box.children.at(-1).textContent, /ESC or click to close/);
  esc(b);
  mock.timers.tick(500);
  assert.ok(overlay.removed);
}));

test('Neo: the snippet fades by itself; a click on the Morpheus overlay also closes it; mobile layout', run(b => {
  b.document.body.children.length = 0;
  triggerNeoEasterEgg();
  const snippet = b.document.body.children.at(-1);
  mock.timers.tick(30_000);
  assert.equal(snippet.style.opacity, '0');
  mock.timers.tick(500);
  assert.ok(snippet.removed);
  resetNeoEasterEgg();
  window.innerWidth = 400;
  triggerNeoEasterEgg();
  const s2 = b.document.body.children.at(-1);
  s2.dispatch('click');
  const overlay = b.document.body.children.at(-1);
  mock.timers.tick(700);
  assert.match(overlay.children[1].children[0].style.cssText || '', /15px/);
  overlay.dispatch('click');
  mock.timers.tick(500);
  assert.ok(overlay.removed);
}));

// ---------- refresh controls ----------
test('refresh indicator: shows the countdown ring, the failure state, and tolerates a missing element', run(b => {
  rc.renderRefreshIndicator();                       // no element: nothing happens
  const el = b.el('refresh-indicator');
  rc.renderRefreshIndicator();
  assert.match(el.innerHTML, /refresh-label">60</);
  assert.equal(el.title, 'Auto-refresh in 60s - Triple-click to pause');
  assert.deepEqual(rc.getRefreshState(), { countdown: 60, paused: false, autoRefreshCount: 0 });
}));

test('refresh controls: countdown, glitch every third refresh, Neo after the fifth, single click refreshes', run(b => {
  const el = b.el('refresh-indicator'), snd = sound();
  let refreshed = 0, glitches = [];
  window.showMatrixGlitch = o => glitches.push(o.duration);
  rc.initRefreshControls({ refreshDashboard: () => refreshed++, MatrixSound: snd });
  assert.equal(el.onclick, rc.handleRefreshClick);
  rc.ensureAutoRefreshStarted();
  rc.ensureAutoRefreshStarted();                     // second call changes nothing
  mock.timers.tick(5000);
  assert.equal(rc.getRefreshState().countdown, 55);
  assert.match(el.innerHTML, /refresh-label">55</);
  mock.timers.tick(55_000);
  assert.deepEqual([refreshed, rc.getRefreshState().autoRefreshCount, snd.played], [1, 1, ['refresh-beep']]);
  mock.timers.tick(120_000);                         // refreshes 2 and 3: glitch on the third
  assert.deepEqual(glitches, [360]);
  mock.timers.tick(120_000);                         // 4 and 5: Neo egg
  assert.equal(rc.getRefreshState().autoRefreshCount, 5);
  assert.ok(snd.played.includes('glitch'));
  assert.equal(refreshed, 5);
  mock.timers.tick(10_000);
  rc.handleRefreshClick();                           // single click: reset and refresh
  assert.equal(rc.getRefreshState().countdown, 60);
  assert.equal(refreshed, 6);
  delete window.showMatrixGlitch;
}));

test('refresh controls: triple click pauses with a failure screen, cooldown blocks clicks, closing resumes', run(b => {
  const el = b.el('refresh-indicator'), snd = sound();
  let refreshed = 0; const glitches = [];
  window.showMatrixGlitch = o => glitches.push(o.duration);
  rc.initRefreshControls({ refreshDashboard: () => refreshed++, MatrixSound: snd });
  rc.startAutoRefresh();
  rc.handleRefreshClick(); rc.handleRefreshClick(); rc.handleRefreshClick();
  assert.equal(rc.isRefreshPaused(), true);
  assert.equal(el.innerHTML.includes('SYS_FAIL'), true);
  assert.ok(el.classes.has('system-failure'));
  assert.deepEqual(glitches, [800]);
  assert.equal(snd.played.includes('glitch'), true);
  rc.startAutoRefresh();                             // paused: ignored
  const overlay = b.document.body.children.find(c => c.id === 'systemFailureOverlay');
  assert.ok(overlay);
  const before = snd.played.length;
  rc.handleRefreshClick();                           // cooldown: only a beep
  assert.equal(snd.played.length, before + 1);
  assert.equal(snd.played.at(-1), 'refresh-beep');
  mock.timers.tick(31_000);
  mock.timers.tick(500);
  overlay.onclick(); overlay.onclick(); overlay.onclick();
  mock.timers.tick(300);                             // the overlay resumes the system
  assert.equal(rc.isRefreshPaused(), false);
  assert.equal(rc.getRefreshState().countdown, 60);
  mock.timers.tick(1000);
  assert.equal(rc.getRefreshState().countdown, 59);
  assert.equal(el.classes.has('system-failure'), false);
  delete window.showMatrixGlitch;
}));

test('refresh controls: toggling the pause by hand resumes with a beep, the setup waits for the DOM', run(b => {
  const snd = sound();
  rc.initRefreshControls({ MatrixSound: snd });
  rc.toggleRefreshPause();                           // pause
  assert.equal(rc.isRefreshPaused(), true);
  mock.timers.tick(31_000);
  rc.toggleRefreshPause();                           // resume
  assert.equal(rc.isRefreshPaused(), false);
  assert.equal(snd.played.at(-1), 'refresh-beep');
  mock.timers.tick(1000);
  b.document.readyState = 'loading';
  const el = b.el('refresh-indicator');
  rc.initRefreshControls({});
  b.document.dispatchEvent({ type: 'DOMContentLoaded' });
  assert.equal(el.onclick, rc.handleRefreshClick);
}));
