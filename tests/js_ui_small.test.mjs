// Fear & Greed card, sound toggle, badge position, jump menu, back-to-top button.
import test from 'node:test';
import assert from 'node:assert';
import { installBrowser, fakeFetch, FakeElement } from './helpers/browser.mjs';
import { mapFngToClass, animateSpoonNeedle, testSpoonGauge, updateFearAndGreed } from '../js/modules/fearAndGreed.js';
import { initSoundToggle, initFngBadgePosition } from '../js/modules/uiHelpers.js';
import { initJumpNavigation } from '../js/modules/jumpNavigation.js';
import { initBackToTop } from '../js/modules/backToTop.js';

const run = fn => async () => {
  const b = installBrowser();
  const cl = console.log; console.log = () => {};
  try { await fn(b); } finally { console.log = cl; b.restore(); }
};

test('mapFngToClass: fear is red, greed green, neutral and unknown yellow, empty is neutral', () => {
  assert.equal(mapFngToClass('Extreme Fear'), 'fng-red');
  assert.equal(mapFngToClass('greed'), 'fng-green');
  assert.equal(mapFngToClass('Neutral'), 'fng-yellow');
  assert.equal(mapFngToClass('Mystery'), 'fng-yellow');
  assert.equal(mapFngToClass(''), 'fng-neutral');
  assert.equal(mapFngToClass(null), 'fng-neutral');
});

function spoon(b) {
  const group = b.el('fngNeedleGroup'), circle = b.el('fngNeedleCircle');
  const path = b.el('spoonPath');
  path.getTotalLength = () => 200;
  path.getPointAtLength = d => ({ x: d, y: d / 2 });
  return { group, circle };
}

test('needle: position along the path, colour by zone, clamped to 0..100, silent without the element', run(b => {
  const { group, circle } = spoon(b);
  const at = (v, colour) => { animateSpoonNeedle(v); assert.equal(circle.attrs.fill, colour, `value ${v}`); };
  animateSpoonNeedle(50);
  assert.equal(group.attrs.transform, 'translate(100, 50)');
  at(10, '#ef4444'); at(30, '#f59e0b'); at(50, '#eab308'); at(60, '#84cc16'); at(90, '#22c55e');
  animateSpoonNeedle(250);
  assert.equal(group.attrs.transform, 'translate(200, 100)');
  animateSpoonNeedle(-5);
  assert.equal(group.attrs.transform, 'translate(0, 0)');
  delete b.els.spoonPath;
  animateSpoonNeedle(10);
}));

test('testSpoonGauge: sets value, class, card colour and the side label', run(b => {
  spoon(b);
  const card = b.el('fngCard'), val = b.el('fngValueCenter'), cls = b.el('fngClass'), side = new FakeElement('side');
  b.document.querySelector = s => (s === '#fngCard .fng-side-status .status-text' ? side : null);
  const cases = [[10, 'Extreme Fear', 'fng-red', 'FEAR'], [30, 'Fear', 'fng-red', 'FEAR'], [50, 'Neutral', 'fng-yellow', 'NEUTRAL'], [60, 'Greed', 'fng-green', 'GREED'], [90, 'Extreme Greed', 'fng-green', 'GREED']];
  for (const [v, name, css, label] of cases) {
    assert.equal(testSpoonGauge(v), true);
    assert.equal(cls.textContent, name);
    assert.equal(val.textContent, String(v));
    assert.ok(card.classList.contains(css));
    assert.equal(side.textContent, label);
  }
  assert.equal(card.classes.size, 1, 'only one colour class at a time');
  testSpoonGauge();
  assert.equal(val.textContent, '50');
}));

test('updateFearAndGreed: value, class, needle, tooltip with both sources, timeline', run(async b => {
  spoon(b);
  const card = b.el('fngCard'), val = b.el('fngValueCenter'), cls = b.el('fngClass'), info = b.el('fngInfo'), tl = b.el('fngTimelineText'), side = new FakeElement('side');
  b.document.querySelector = s => (s === '#fngCard .fng-side-status .status-text' ? side : null);
  globalThis.fetch = fakeFetch({
    '/api/cmc?type=fng': { value: 72, value_classification: 'Greed', last_updated: '2026-12-10T10:00:00Z' },
    '/api/fear_and_greed_index': { current: { value: 70 }, yesterday: { value: 65, value_classification: 'Greed', timestamp: '1765360000' }, last_week: { value: 50, value_classification: 'Neutral' }, last_month: { value: 20, value_classification: 'Extreme Fear' } }
  });
  await updateFearAndGreed();
  assert.equal(val.textContent, '72');
  assert.equal(cls.textContent, 'Greed');
  assert.ok(card.classList.contains('fng-green'));
  assert.equal(side.textContent, 'GREED');
  assert.match(info.attrs['data-tooltip'], /^Current: CoinMarketCap\nUpdated: .*\n\nHistorical: Alternative\.me\nUpdated: /);
  assert.equal(tl.textContent, 'Now: 72 | Yesterday: 65 | Week: 50 | Month: 20');
  assert.equal(tl.attrs.title, 'Now: Greed | Yesterday: Greed | Week: Neutral | Month: Extreme Fear');
  assert.equal(window._fearAndGreed._source, 'coinmarketcap');
}));

test('updateFearAndGreed: Alternative.me alone, missing value, no data at all', run(async b => {
  spoon(b);
  const val = b.el('fngValueCenter'), cls = b.el('fngClass'), info = b.el('fngInfo'), side = new FakeElement('side');
  b.document.querySelector = s => (s === '#fngCard .fng-side-status .status-text' ? side : null);
  globalThis.fetch = fakeFetch({ '/api/cmc?type=fng': 500, '/api/fear_and_greed_index': { current: { value: 40, value_classification: 'Fear' }, yesterday: { timestamp: 1765360000000 } } });
  await updateFearAndGreed();
  assert.match(info.attrs['data-tooltip'], /^Source: Alternative\.me\n\nLast updated: /);
  assert.equal(val.textContent, '40');
  globalThis.fetch = fakeFetch({ '/api/cmc?type=fng': 500, '/api/fear_and_greed_index': { current: { value: 0, value_classification: 'Odd' } } });
  await updateFearAndGreed();
  assert.equal(val.textContent, '—');
  assert.equal(cls.textContent, '—');
  assert.equal(side.textContent, '0', 'an unknown class falls back to the plain number');
  val.textContent = 'keep';
  globalThis.fetch = fakeFetch({ '/api/cmc?type=fng': 500, '/api/fear_and_greed_index': 500 });
  await updateFearAndGreed();
  assert.equal(val.textContent, 'keep');
  assert.equal(window._fearAndGreed, null);
}));

test('sound toggle: icons follow the state, click toggles and plays the ready sound only when on', run(b => {
  const btn = b.el('soundToggleBtn'), on = b.el('soundOnIcon'), off = b.el('soundOffIcon'), note = b.el('soundMusicNote');
  let enabled = false; const played = [];
  const sound = { isEnabled: () => enabled, toggleSound: () => { enabled = !enabled; }, play: n => played.push(n) };
  initSoundToggle(sound);
  assert.deepEqual([on.style.display, off.style.display, note.style.color], ['none', 'inline', '#ef4444']);
  btn.click();
  assert.deepEqual([on.style.display, off.style.display, note.style.color], ['inline', 'none', '#22c55e']);
  assert.deepEqual(played, ['boot-ready']);
  btn.click();
  assert.deepEqual(played, ['boot-ready'], 'switching off is silent');
  delete b.els.soundToggleBtn;
  initSoundToggle(sound);
}));

test('sound toggle: works without the music note', run(b => {
  b.el('soundToggleBtn'); b.el('soundOnIcon'); b.el('soundOffIcon');
  initSoundToggle({ isEnabled: () => true, toggleSound() {}, play() {} });
  assert.equal(b.els.soundOnIcon.style.display, 'inline');
}));

test('badge position: centred at the bottom from 800 px, reset below, on resize and on load', run(b => {
  const badge = new FakeElement('badge');
  b.document.querySelector = s => (s === '.fng-side-status' ? badge : null);
  initFngBadgePosition();
  assert.deepEqual([badge.style.left, badge.style.bottom, badge.style.transform], ['50%', '20px', 'translateX(-50%)']);
  window.innerWidth = 390;
  b.fireWindow('resize');
  assert.deepEqual([badge.style.left, badge.style.bottom, badge.style.transform], ['', '', '']);
  b.document.querySelector = () => null;
  b.fireWindow('resize');
  b.document.readyState = 'loading';
  window.innerWidth = 1280;
  b.document.querySelector = s => (s === '.fng-side-status' ? badge : null);
  initFngBadgePosition();
  assert.equal(badge.style.left, '', 'waits for DOMContentLoaded');
  b.document.dispatchEvent({ type: 'DOMContentLoaded' });
  assert.equal(badge.style.left, '50%');
}));

test('jump menu: toggles, closes on a link, outside click and Escape', run(b => {
  const toggle = b.el('jumpNavToggle'), menu = b.el('jumpNavMenu');
  const link = new FakeElement('a');
  menu.found.a = [link];
  initJumpNavigation();
  toggle.click();
  assert.ok(menu.classList.contains('open'));
  assert.equal(toggle.attrs['aria-expanded'], 'true');
  link.click();
  assert.ok(!menu.classList.contains('open'));
  assert.equal(toggle.attrs['aria-expanded'], 'false');
  toggle.click();
  b.document.dispatchEvent({ type: 'click', target: toggle });
  assert.ok(menu.classList.contains('open'), 'a click on the toggle itself is not "outside"');
  b.document.dispatchEvent({ type: 'click', target: new FakeElement('elsewhere') });
  assert.ok(!menu.classList.contains('open'));
  toggle.click();
  b.document.dispatchEvent({ type: 'keydown', key: 'Enter' });
  assert.ok(menu.classList.contains('open'));
  b.document.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.ok(!menu.classList.contains('open'));
  delete b.els.jumpNavMenu;
  initJumpNavigation();
}));

test('back to top: shows after 400 px of scrolling, scrolls smoothly to the top', run(b => {
  const btn = b.el('backToTop');
  initBackToTop();
  b.flushFrames();
  assert.ok(!btn.classList.contains('visible'));
  window.scrollY = 600;
  b.fireWindow('scroll');
  b.fireWindow('scroll');
  assert.equal(b.frames.length, 1, 'one frame per scroll burst');
  b.flushFrames();
  assert.ok(btn.classList.contains('visible'));
  window.scrollY = 10;
  b.fireWindow('scroll');
  b.flushFrames();
  assert.ok(!btn.classList.contains('visible'));
  btn.click();
  assert.deepEqual(b.scrolls.at(-1), { top: 0, behavior: 'smooth' });
  delete b.els.backToTop;
  initBackToTop();
}));
