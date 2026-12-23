// Alpha pressure card: worst and best performers, filters, search, favourites, owner dump column.
import test, { mock } from 'node:test';
import assert from 'node:assert';
import { installBrowser, fakeFetch, FakeElement } from './helpers/browser.mjs';
import { initAlphaPressureCard } from '../js/modules/alphaPressureDisplay.js';

const run = fn => async () => {
  const b = installBrowser();
  const ce = console.error, cw = console.warn;
  console.error = console.warn = () => {};
  mock.timers.enable({ apis: ['setTimeout'] });
  try { await fn(b); } finally { console.error = ce; console.warn = cw; mock.timers.reset(); b.restore(); }
};
const settle = () => new Promise(r => setImmediate(r));

// 24 subnets: pressure from -120 to +110 in steps of 10
const subnets = Array.from({ length: 24 }, (_, i) => ({
  netuid: i + 1, name: `Sub${i + 1}`, alpha_pressure_30d: -120 + i * 10, net_flow_7d_tao: (i - 12) * 100.4, net_flow_30d_tao: (i - 12) * 400.6,
  owner_dump_score: i === 3 ? 95 : i === 5 ? 12 : i === 7 ? 40 : null, owner_dump_score_30d: 20, owner_dump_score_90d: i === 3 ? 95 : 12,
  owner_dump_status: i === 3 ? 'aggressive' : i === 7 ? 'moderate' : '', owner_dump_emoji: '', owner_outflow_30d_tao: 10, owner_outflow_90d_tao: 30,
  owner_exchanges_used: i === 3 ? ['MEXC', 'Gate'] : [], owner_to_exchange_90d_tao: 5,
  trend: ['improving', 'declining', 'reversing', 'stable'][i % 4]
}));
subnets.push({ netuid: 99, name: 'NoFlow', alpha_pressure_30d: null });

function card(b) {
  const container = b.el('alphaPressureCard');
  const btns = ['all', 'favorites', 'buying', 'selling', 'sales'].map(f => { const x = new FakeElement(f); x.dataset.filter = f; return x; });
  container.found['.filter-btn'] = btns;
  const search = new FakeElement('search');
  container.found['#alphaPressureSearch'] = search;
  const favBtn = new FakeElement('fav');
  b.document.querySelector = s => (s === '.filter-btn[data-filter="favorites"]' ? favBtn : null);
  const list = b.el('alphaPressureList'), summary = b.el('alphaPressureSummary'), upd = b.el('alphaPressureUpdate');
  return { container, btns, search, favBtn, list, summary, upd };
}
const names = html => [...html.matchAll(/<span class="subnet-id">SN(\d+)<\/span>/g)].map(m => Number(m[1]));

test('alpha pressure: default view shows the five worst and five best, a separator, summary counts and the time', run(async b => {
  globalThis.fetch = fakeFetch({ '/api/alpha_pressure': { _timestamp: '2026-12-11T00:00:00Z', flow_updated: '2026-12-10T10:00:00Z', subnets } });
  const c = card(b);
  initAlphaPressureCard();
  await settle();
  const html = c.list.innerHTML;
  assert.deepEqual(names(html), [1, 2, 3, 4, 5, 24, 23, 22, 21, 20]);
  assert.match(html, /separator-row/);
  assert.match(html, /▼ Show More \(24 total\)/);
  assert.match(html, /<td class="pressure-col pressure-selling"><span class="cx-dot down" aria-hidden="true"><\/span> -120%<\/td>/);
  assert.match(html, /pressure-buying">.* \+110%/);
  assert.match(html, /flow-negative">-1,205<\/td>/);
  assert.match(html, /flow-positive">\+1,104<\/td>/);
  assert.match(html, /<span class="cx-trend up" title="Improving">↗<\/span>/);
  assert.match(html, /<span class="cx-trend warn" title="Reversing">⟲<\/span>/);
  assert.match(c.summary.innerHTML, /summary-good[\s\S]*> 12<\/span>\s*<span class="summary-item summary-bad"[\s\S]*> 12<\/span>/);
  assert.match(c.upd.textContent, /^Updated: Dec 10, 2026/, 'time of the flow data, not of the request');
  assert.ok(!html.includes('NoFlow'), 'subnets without flow data are left out');
}));

test('alpha pressure: expanding raises the limit to 30 and back', run(async b => {
  const many = Array.from({ length: 40 }, (_, i) => ({ netuid: i + 1, name: `S${i + 1}`, alpha_pressure_30d: i - 20 }));
  globalThis.fetch = fakeFetch({ '/api/alpha_pressure': { subnets: many } });
  const c = card(b);
  initAlphaPressureCard();
  await settle();
  assert.equal(names(c.list.innerHTML).length, 10);
  const click = hit => c.list.dispatch('click', { target: { closest: s => (hit && s === '.expand-btn' ? {} : null) } });
  assert.ok(!c.list.innerHTML.includes('onclick'), 'inline handlers are blocked by the CSP');
  click(false);
  assert.equal(names(c.list.innerHTML).length, 10);
  click(true);
  assert.equal(names(c.list.innerHTML).length, 30);
  assert.match(c.list.innerHTML, /▲ Show Less/);
  click(true);
  assert.equal(names(c.list.innerHTML).length, 10);
  assert.match(c.list.innerHTML, /▼ Show More \(40 total\)/);
}));

test('alpha pressure: filters buying, selling, owner sales, favourites and their empty messages', run(async b => {
  globalThis.fetch = fakeFetch({ '/api/alpha_pressure': { subnets } });
  const c = card(b);
  initAlphaPressureCard();
  await settle();
  const pick = f => { c.btns.find(x => x.dataset.filter === f).click(); return c.list.innerHTML; };
  assert.deepEqual(names(pick('buying')).slice(0, 3), [24, 23, 22]);
  assert.equal(names(pick('buying')).length, 10);
  assert.ok(names(pick('selling')).slice(0, 2).join() === '1,2');
  assert.deepEqual(names(pick('sales')), [4, 8], 'owner dump score above 30, highest first');
  assert.match(pick('favorites'), /No favorites yet/);
  assert.ok(c.btns[2].classList.contains('active') === false);
  assert.ok(c.btns.find(x => x.dataset.filter === 'favorites').classList.contains('active'));
  assert.ok(!c.btns[0].classList.contains('active'));
}));

test('alpha pressure: favourites are stored, shown in their filter and counted on the button', run(async b => {
  globalThis.fetch = fakeFetch({ '/api/alpha_pressure': { subnets } });
  const c = card(b);
  const fav = Object.assign(new FakeElement('f1'), { dataset: { netuid: '3' } });
  c.list.found['.fav-btn'] = [fav];
  initAlphaPressureCard();
  await settle();
  fav.click();
  assert.deepEqual(JSON.parse(localStorage.getItem('alphaPressure_favorites')), [3]);
  assert.equal(fav.textContent, '★');
  assert.ok(fav.classList.contains('active'));
  assert.equal(c.favBtn.children.at(-1).textContent, ' (1)');
  const again = Object.assign(new FakeElement('f2'), { dataset: { netuid: '3' } });
  c.list.found['.fav-btn'] = [again];       // a re-render creates fresh buttons
  c.btns.find(x => x.dataset.filter === 'favorites').click();
  assert.deepEqual(names(c.list.innerHTML), [3]);
  assert.match(c.list.innerHTML, /fav-btn active"[\s\S]*★/);
  again.click();
  assert.deepEqual(JSON.parse(localStorage.getItem('alphaPressure_favorites')), []);
  assert.equal(again.textContent, '☆');
  localStorage.setItem('alphaPressure_favorites', '{broken');
  c.btns[0].click();
  assert.equal(names(c.list.innerHTML).length, 10, 'broken storage counts as no favourites');
}));

test('alpha pressure: search by name or number after a short pause, Escape clears it', run(async b => {
  globalThis.fetch = fakeFetch({ '/api/alpha_pressure': { subnets } });
  const c = card(b);
  initAlphaPressureCard();
  await settle();
  c.search.dispatch('input', { target: { value: ' SUB2 ' } });
  assert.equal(names(c.list.innerHTML).length, 10, 'nothing before the pause');
  mock.timers.tick(150);
  assert.deepEqual(names(c.list.innerHTML), [2, 20, 21, 22, 23, 24].sort((a, b) => (-120 + (a - 1) * 10) - (-120 + (b - 1) * 10)));
  c.search.dispatch('input', { target: { value: 'nothing' } });
  mock.timers.tick(150);
  assert.match(c.list.innerHTML, /No subnets matching "nothing"/);
  c.search.dispatch('input', { target: { value: '<img src=x>' } });
  mock.timers.tick(150);
  assert.ok(!c.list.innerHTML.includes('<img'), 'the search text is escaped');
  c.search.dispatch('keydown', { key: 'a' });
  assert.match(c.list.innerHTML, /No subnets matching/);
  c.search.dispatch('keydown', { key: 'Escape' });
  assert.equal(c.search.value, '');
  assert.equal(names(c.list.innerHTML).length, 10);
}));

test('alpha pressure: owner dump column wording and tooltip', run(async b => {
  globalThis.fetch = fakeFetch({ '/api/alpha_pressure': { subnets } });
  const c = card(b);
  initAlphaPressureCard();
  await settle();
  c.btns.find(x => x.dataset.filter === 'sales').click();
  const html = c.list.innerHTML;
  assert.match(html, /owner-aggressive" title="Owner Sell Ratio:\nEstimated at the current emission\n• 90d: 95% \(30τ\)\n• 30d: 20% \(10τ\)\nTo CEX: 5τ\nExchanges: MEXC, Gate">95%<span class="owner-30d">\/20%<\/span>/);
  assert.match(html, /owner-moderate/);
  c.btns.find(x => x.dataset.filter === 'selling').click();
  assert.match(c.list.innerHTML, /owner-healthy/);
  assert.match(c.list.innerHTML, /owner-unknown" title="Owner data not available">—/);
}));

test('alpha pressure: unavailable data, API failure and a page without the card', run(async b => {
  const c = card(b);
  globalThis.fetch = fakeFetch({ '/api/alpha_pressure': { subnets: [{ netuid: 1, name: 'x', alpha_pressure_30d: null }] } });
  initAlphaPressureCard();
  await settle();
  assert.match(c.list.innerHTML, /TAO flow data is temporarily unavailable/);
  assert.equal(c.summary.innerHTML, '');
  globalThis.fetch = fakeFetch({ '/api/alpha_pressure': 500 });
  initAlphaPressureCard();
  await settle();
  assert.match(c.list.innerHTML, /temporarily unavailable/);
  delete b.els.alphaPressureCard;
  assert.equal(initAlphaPressureCard(), undefined);
}));
