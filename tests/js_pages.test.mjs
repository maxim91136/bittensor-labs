// The scripts of the pages beside the dashboard, each loaded once like a classic script.
import test from 'node:test';
import assert from 'node:assert';
import { installBrowser, FakeElement } from './helpers/browser.mjs';

class El extends FakeElement {
  replaceChildren(...c) { this.children = []; this.append(...c); }
  insertBefore(el) { this.appendChild(el); return el; }
}
const setup = (selectors, opts = {}) => {
  const b = installBrowser({ selectors, ...opts });
  b.document.createElement = tag => new El(tag);
  b.document.createElementNS = (_, tag) => new El(tag);
  b.document.createTextNode = text => ({ data: text });
  return b;
};

test('pages.js: theme and language are kept, the table filters, the chart reads out the nearest point', async () => {
  const theme = new El('theme');
  const de = Object.assign(new El('de'), { dataset: { lang: 'de' } });
  const search = Object.assign(new El('search'), { dataset: { filter: '#t' } });
  const rows = ['SN1 One', 'SN2 Two'].map(textContent => ({ cells: [{}, { textContent }], hidden: false }));
  const svg = new El('svg');
  const figure = Object.assign(new El('figure'), { clientWidth: 400, dataset: { chart: JSON.stringify({ p: [[0, 5, '#1', 'Mon'], [50, null, null, 'Tue'], [100, 9, '#2', 'Wed']], w: 100, T: 0, B: 20 }) } });
  figure.found.svg = svg;
  const b = setup({ '.theme': theme, '.lang a': [de], '[data-filter]': [search], '#t tbody tr': rows, '[data-chart]': [figure] }, { storage: { bgMode: 'light' } });
  try {
    await import('../pages/pages.js');
    const root = b.document.documentElement;
    assert.ok(root.classes.has('light'));
    b.document.dispatchEvent({ type: 'DOMContentLoaded' });
    theme.click();
    assert.equal(localStorage.getItem('bgMode'), 'dark');
    theme.click();
    assert.equal(localStorage.getItem('bgMode'), 'light');
    de.click();
    assert.equal(localStorage.getItem('bl_lang_choice'), 'de');
    search.value = ' two ';
    search.dispatch('input');
    assert.deepEqual(rows.map(r => r.hidden), [true, false]);
    search.value = '';
    search.dispatch('input');
    assert.deepEqual(rows.map(r => r.hidden), [false, false]);
    const tip = figure.children[0];
    tip.offsetWidth = 40;
    assert.equal(tip.hidden, true);
    svg.dispatch('pointermove', { clientX: 70 });
    assert.equal(tip.hidden, false);
    assert.equal(tip.children[0].textContent, '#2');
    assert.equal(tip.children[1], 'Wed');
    svg.dispatch('pointerleave');
    assert.equal(tip.hidden, true);
  } finally { b.restore(); }
});

test('halving.js: counts down and stops at zero', async () => {
  const cells = [new El(), new El(), new El(), new El()];
  const box = Object.assign(new El('box'), { dataset: { until: String(Date.now() + 2 * 86400000 + 3 * 3600000 + 4 * 60000 + 5500) } });
  box.found.b = cells;
  const b = setup({ '[data-until]': box });
  let tick;
  Object.defineProperty(globalThis, 'setInterval', { value: fn => { tick = fn; }, configurable: true, writable: true });
  const now = Date.now;
  try {
    await import('../pages/halving.js');
    assert.deepEqual(cells.map(c => c.textContent), ['2', '3', '4', '5']);
    Date.now = () => now() + 1e10;
    tick();
    assert.deepEqual(cells.map(c => c.textContent), ['0', '0', '0', '0']);
  } finally { Date.now = now; b.restore(); }
});

test('race.js: plays from the start to the end, a stop rests on a whole day, the slider moves the day', async () => {
  const names = { 1: [[0, 'One']], 2: [[0, 'Two'], [2, 'Zwei']], 3: [[1, 'Three']] };
  const day = (d, list) => [Date.parse('2026-12-01T12:00:00Z') + d * 86400000, list];
  const data = { days: [day(0, [['1', 10], ['2', 5]]), day(1, [['2', 12], ['1', 10], ['3', 1]]), day(2, [['2', 14], ['3', 9]])], names, leaders: ['1', '2'], base: '/subnet/' };
  const [play, speed, slider, label, mark] = ['play', 'speed', 'slider', 'day', 'mark'].map(n => new El(n));
  play.dataset = { play: 'Play', stop: 'Pause' };
  const stage = Object.assign(new El('stage'), { clientHeight: 550 });
  const b = setup({ '.stage': stage, '.play': play, '.speed': speed, '.race input': slider, '.day': label, '.band em': mark });
  b.el('data').textContent = JSON.stringify(data);
  const saved = [globalThis.ResizeObserver, globalThis.setTimeout];
  let start;
  globalThis.ResizeObserver = class { observe() {} };
  globalThis.setTimeout = fn => { start = fn; };
  let clock = performance.now();
  const step = ms => { clock += ms; b.frames.shift()?.(clock); };
  const visible = () => stage.children.filter(c => c.style.display !== 'none').map(c => c.children[2].children[1].data);
  try {
    await import('../pages/race.js');
    assert.match(label.textContent, /3 Dec 2026/);
    assert.deepEqual(visible().sort(), ['Three', 'Zwei']);
    start();
    assert.equal(play.textContent, 'Pause');
    step(-50);                                   // a frame stamped before the start must not run backwards
    assert.match(label.textContent, /1 Dec 2026/);
    clock += 50;
    step(90);
    assert.ok(Number(slider.value) > 0 && Number(slider.value) < 1);
    play.click();
    assert.equal(slider.value, '0');
    assert.equal(play.textContent, 'Play');
    b.frames.length = 0;
    speed.click();
    assert.equal(speed.textContent, '2×');
    speed.click();
    assert.equal(speed.textContent, '½×');
    speed.click();
    slider.value = '1.4';
    slider.dispatch('input');
    assert.match(label.textContent, /2 Dec 2026/);
    slider.dispatch('change');
    assert.equal(slider.value, '1');
    assert.deepEqual(visible().sort(), ['One', 'Three', 'Two']);
    play.click();
    clock = performance.now();
    for (let i = 0; i < 20; i++) step(100);
    assert.equal(slider.value, '2');
    assert.equal(play.textContent, 'Play');
    play.click();
    b.document.hidden = true;
    b.document.dispatchEvent({ type: 'visibilitychange' });
    assert.equal(play.textContent, 'Play');
  } finally { [globalThis.ResizeObserver, globalThis.setTimeout] = saved; b.restore(); }
});

test('pageLinks: links to the pages follow the language at the moment of use', async () => {
  const b = setup({});
  try {
    const { initPageLinks, localPath } = await import('../js/modules/pageLinks.js');
    assert.equal(localPath('/race/', 'de'), '/de/race/');
    initPageLinks();
    const link = { dataset: { page: '/subnet/5' }, href: '' };
    const target = { closest: () => link };
    b.document.dispatchEvent({ type: 'pointerdown', target });
    assert.equal(link.href, '/subnet/5');
    b.document.documentElement.lang = 'de';
    b.document.dispatchEvent({ type: 'click', target });
    assert.equal(link.href, '/de/subnet/5');
    b.document.dispatchEvent({ type: 'click', target: {} });
  } finally { b.restore(); }
});
