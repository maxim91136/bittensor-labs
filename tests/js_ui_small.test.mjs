// Fear & Greed card, sound toggle, badge position, jump menu, back-to-top button.
import test from 'node:test';
import assert from 'node:assert';
import { installBrowser, fakeFetch, FakeElement } from './helpers/browser.mjs';
import { mapFngToClass, updateFearAndGreed } from '../js/modules/fearAndGreed.js';
import { initSoundToggle } from '../js/modules/uiHelpers.js';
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

const gauge = b => { const body = new FakeElement('body'); body.prepend = el => { b.els.cxFng = el; }; b.document.querySelector = s => (s === '#fngCard .fng-card-body' ? body : null); };

test('updateFearAndGreed: value, class, history and tooltip with both sources', run(async b => {
  gauge(b);
  const card = b.el('fngCard'), info = b.el('fngInfo');
  globalThis.fetch = fakeFetch({
    '/api/cmc?type=fng': { value: 72, value_classification: 'Greed', last_updated: '2026-12-10T10:00:00Z' },
    '/api/fear_and_greed_index': { current: { value: 70 }, yesterday: { value: 65, value_classification: 'Greed', timestamp: '1765360000' }, last_week: { value: 50, value_classification: 'Neutral' }, last_month: { value: 20, value_classification: 'Extreme Fear' } }
  });
  await updateFearAndGreed();
  const html = b.els.cxFng.innerHTML;
  assert.match(html, /cx-fng-value cx-fng-greed">72</);
  assert.match(html, /cx-fng-label">Greed</);
  assert.match(html, /left:72%/);
  assert.deepEqual([...html.matchAll(/cx-fng-h-label">(\w+)<\/span><span class="[^"]*">(\d+)</g)].map(m => `${m[1]} ${m[2]}`), ['Now 72', 'Yesterday 65', 'Week 50', 'Month 20']);
  assert.ok(card.classList.contains('fng-green'));
  assert.match(info.attrs['data-tooltip'], /^Current: CoinMarketCap\nUpdated: .*\n\nHistorical: Alternative\.me\nUpdated: /);
  assert.equal(window._fearAndGreed._source, 'coinmarketcap');
}));

test('updateFearAndGreed: Alternative.me alone, zero is a value, missing value, no data at all', run(async b => {
  gauge(b);
  const info = b.el('fngInfo');
  const load = async current => {
    globalThis.fetch = fakeFetch({ '/api/cmc?type=fng': 500, '/api/fear_and_greed_index': { current, yesterday: { value: 1, timestamp: 1765360000000 } } });
    await updateFearAndGreed();
    return b.els.cxFng.innerHTML;
  };
  assert.match(await load({ value: 40, value_classification: 'Fear' }), /cx-fng-fear">40</);
  assert.match(info.attrs['data-tooltip'], /^Source: Alternative\.me\n\nLast updated: /);
  assert.match(await load({ value: 0, value_classification: 'Extreme Fear' }), /cx-fng-xfear">0</);
  assert.match(await load({ value: null, value_classification: 'Odd' }), /cx-fng-neutral">—</);
  b.els.cxFng.innerHTML = 'keep';
  globalThis.fetch = fakeFetch({ '/api/cmc?type=fng': 500, '/api/fear_and_greed_index': 500 });
  await updateFearAndGreed();
  assert.equal(b.els.cxFng.innerHTML, 'keep');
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
