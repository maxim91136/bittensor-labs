// Top subnets card: three views (emissions, market cap, ML ranking), rank changes, the overlay and error handling.
import test, { mock } from 'node:test';
import assert from 'node:assert';
import { installBrowser, fakeFetch, FakeElement } from './helpers/browser.mjs';
import { loadTopSubnetsDisplay, initTopSubnetsDisplay } from '../js/modules/topSubnetsDisplay.js';

const run = fn => async () => {
  const b = installBrowser();
  const ce = console.error, cw = console.warn;
  console.error = console.warn = () => {};
  try { await fn(b); } finally { console.error = ce; console.warn = cw; mock.timers.reset(); b.restore(); }
};

const subnets = Array.from({ length: 12 }, (_, i) => ({ netuid: i + 1, subnet_name: i === 2 ? null : `Net${i + 1}`, taostats_name: i === 2 ? 'TaoName' : undefined, taostats_emission_share: 0.1 - i * 0.005, estimated_emission_daily: 360 - i * 10 }));
subnets.push({ netuid: 99 });
subnets.unshift({ netuid: 0, subnet_name: 'root', taostats_emission_share: 1, estimated_emission_daily: 3600 });
const alpha = [
  { netuid: 5, name: 'Five', alpha_price: 1.23456, tao_in_pool: 2_500_000, market_cap_tao: 9_000_000, emission_share: 0.05, emission_daily: 100 },
  { netuid: 1, alpha_price: 0.5, tao_in_pool: 1500, market_cap_tao: 2_000, emission_share: 0.1, emission_daily: 360 },
  { netuid: 7, alpha_price: 0.1, tao_in_pool: 10, market_cap_tao: 500, emission_share: 0, emission_daily: 0 },
  { netuid: 8, alpha_price: 0.1, tao_in_pool: 10, market_cap_tao: 0 }
];
const preds = Array.from({ length: 12 }, (_, i) => ({ netuid: 12 - i, subnet_name: i === 0 ? undefined : `P${12 - i}`, probability: i === 1 ? 0 : 0.5 - i * 0.03, current_emission_daily: i === 2 ? 0 : 200 - i, trend_indicators: { rank_delta_7d: i === 0 ? 3 : i === 1 ? -4 : 0 } }));
const history = { '1d': { entries: [{ id: '2' }, { id: '1' }, { id: '3' }, { id: '4' }] }, '7d': { entries: [{ id: '4', rank: 1 }, { id: '1', rank: 5 }] } };
const mcapHistory = { '1d': { entries: [{ id: '5' }, { id: '1' }, { id: '7' }] }, '7d': { entries: [{ id: '1' }, { id: '5' }, { id: '7' }] } };
const API = { '/api/top_subnets_history': { ago: history }, '/api/top_subnets': { last_updated: '2026-12-10T10:00:00Z', top_subnets: subnets }, '/api/alpha_prices': { subnets: alpha }, '/api/subnet_predictions': { predictions: preds }, '/api/taostats': { price: 300 }, '/api/mcap_history': { ago: mcapHistory } };

test('top subnets: emissions view lists ten rows with names, shares, rank changes and alpha data', run(async b => {
  globalThis.fetch = fakeFetch(API);
  const list = new FakeElement('list'), upd = b.el('subnetsUpdate');
  await loadTopSubnetsDisplay(list);
  const html = list.innerHTML;
  assert.equal((html.match(/class="rank-col"/g) || []).length, 10);
  assert.match(html, /<span class="sn-id">SN1<\/span> Net1/);
  assert.match(html, /SN3<\/span> TaoName/, 'taostats name when the subnet has none');
  assert.match(html, /<td class="share-col">10\.00%<\/td>/);
  assert.match(html, /<td class="daily-col">360\.00τ<\/td>/);
  assert.match(html, /▲1<\/span>/, 'subnet 1 moved from 2 to 1');
  assert.match(html, /▼1<\/span>/, 'subnet 2 moved from 1 to 2');
  assert.match(html, /<span class="rank-new">NEW<\/span>/);
  assert.match(html, /champion-first/);
  assert.match(html, /CONTENDERS/);
  assert.match(html, /rank-7d-up">7d: \+4/, 'subnet 1: fifth a week ago');
  assert.ok(!html.includes('root'), 'SN0 is not a subnet');
  assert.match(html, /<td class="price-col">0\.5000τ<\/td>/);
  assert.match(html, /<td class="pool-col">1\.5Kτ<\/td>/);
  assert.match(html, /<td class="mcap-col">2\.0Kτ <span class="mcap-usd">\(\$600K\)<\/span>/);
  assert.match(html, /<td class="price-col">-<\/td>/);
  assert.match(upd.textContent, /^Updated: /);
  assert.ok(!html.includes('pro-overlay'));
}));

test('top subnets: market cap view sorts by cap, flags zero emission and shows 7-day moves', run(async b => {
  globalThis.fetch = fakeFetch(API);
  const list = b.el('topSubnetsDisplayList');
  const table = b.el('topSubnetsDisplayTable');
  const toggle = b.el('subnetsViewToggle');
  const header = new FakeElement('th');
  header.textContent = '→#1';
  b.document.querySelector = s => (s === '.subnets-display-table th.share-col' ? header : null);
  const refresh = initTopSubnetsDisplay();
  assert.equal(typeof refresh, 'function');
  await new Promise(r => setTimeout(r, 5));

  const mkBtn = view => { const btn = new FakeElement(view); btn.dataset.view = view; btn.closest = () => btn; return btn; };
  const mcapBtn = mkBtn('mcap');
  const other = mkBtn('emissions');
  toggle.found['.toggle-btn'] = [other, mcapBtn];
  toggle.dispatch('click', { target: { closest: () => null } });
  toggle.dispatch('click', { target: mcapBtn });
  assert.ok(mcapBtn.classList.contains('active'));
  const html = list.innerHTML;
  assert.equal((html.match(/class="rank-col"/g) || []).length, 3, 'only subnets with a market cap');
  assert.ok(html.indexOf('Five') < html.indexOf('SN1</span>'), 'largest first');
  assert.match(html, /<div class="rank-7d rank-7d-up">7d: \+1<\/div>/);
  assert.match(html, /rank-7d-down">7d: -1/);
  assert.match(html, /zero-emission-row/);
  assert.match(html, /<span class="zero-emission">0\.00τ<\/span>/);
  assert.match(html, /emission-warning/);
  assert.match(html, /9\.0Mτ/);
  assert.ok(!/rank-new|rank-up|rank-down/.test(html), 'compared with the market cap ranking, not the emission ranking');
  assert.equal(header.textContent, 'Share');
  toggle.dispatch('click', { target: mcapBtn });
  assert.ok(table);
}));

test('top subnets: ML view hides ranks below three behind the PRO overlay until it is clicked', run(async b => {
  globalThis.fetch = fakeFetch(API);
  const list = b.el('topSubnetsDisplayList');
  b.el('topSubnetsDisplayTable');
  const toggle = b.el('subnetsViewToggle');
  const header = new FakeElement('th');
  b.document.querySelector = s => (s === '.subnets-display-table th.share-col' ? header : null);
  const btn = new FakeElement('hybrid');
  btn.dataset.view = 'hybrid';
  btn.closest = () => btn;
  toggle.found['.toggle-btn'] = [btn];
  const overlay = b.el('proOverlayBtn');
  initTopSubnetsDisplay();
  await new Promise(r => setTimeout(r, 5));
  toggle.dispatch('click', { target: btn });
  let html = list.innerHTML;
  assert.equal(header.textContent, '→#1');
  assert.ok(header.classList.contains('prob-header'));
  assert.match(html, /blurred-row/);
  assert.match(html, /pro-overlay-row/);
  assert.match(html, /SN12<\/span> SN12/, 'prediction without a name falls back to SNx');
  assert.match(html, /<td class="share-col prob-col">50\.0%<\/td>/);
  assert.match(html, /<td class="share-col prob-col">-<\/td>/, 'zero probability shows a dash');
  assert.match(html, /<td class="daily-col">-τ<\/td>/);
  assert.ok(!/rank-new|rank-up|rank-down/.test(html), 'no previous-rank arrows in this view');
  assert.match(html, /rank-7d-up">7d: \+3/);
  assert.match(html, /momentum-up/);
  assert.match(html, /momentum-down/);
  overlay.click();
  html = list.innerHTML;
  assert.ok(!html.includes('blurred-row'));
  assert.ok(!html.includes('pro-overlay-row'));
}));

test('top subnets: errors and missing elements', run(async b => {
  const list = new FakeElement('list');
  globalThis.fetch = fakeFetch({ '/api/top_subnets_history': 500, '/api/top_subnets': 500, '/api/alpha_prices': 500, '/api/subnet_predictions': 500, '/api/taostats': 500, '/api/mcap_history': 500 });
  await loadTopSubnetsDisplay(list);
  assert.ok(!list.innerHTML.includes('Error'), 'the old data is shown again');
  globalThis.fetch = () => { throw new Error('offline'); };
  await loadTopSubnetsDisplay(list);
  assert.match(list.innerHTML, /Error loading subnet data/);
  await loadTopSubnetsDisplay(null);
  assert.equal(initTopSubnetsDisplay(), null);
}));
