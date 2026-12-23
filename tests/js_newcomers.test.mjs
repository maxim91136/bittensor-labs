// Talent scouting card: who counts as a newcomer, who as a fallen angel, owner dump filter, PRO overlay.
import test, { mock } from 'node:test';
import assert from 'node:assert';
import { installBrowser, fakeFetch, FakeElement } from './helpers/browser.mjs';
import { loadNewcomersDisplay, initNewcomersDisplay } from '../js/modules/newcomersDisplay.js';

const run = fn => async () => {
  const b = installBrowser();
  const ce = console.error, cw = console.warn;
  console.error = console.warn = () => {};
  try { await fn(b); } finally { console.error = ce; console.warn = cw; mock.timers.reset(); b.restore(); }
};

// 40 subnets, netuid equals rank
const top = Array.from({ length: 40 }, (_, i) => ({ netuid: i + 1, subnet_name: i + 1 === 16 ? null : `N${i + 1}`, taostats_name: i + 1 === 16 ? 'TaoName16' : undefined, taostats_emission_share: i + 1 === 15 ? 0.0105 : i + 1 === 17 ? 0.006 : i + 1 === 18 ? 0.003 : 0.001 }));
const alpha = top.map(s => ({ netuid: s.netuid, tao_in_pool: s.netuid === 14 ? 4999 : 5000 + s.netuid * 100, market_cap_tao: (5000 + s.netuid * 100) * 3 }));
// Ranking a week ago; the values add up to 3,600 (SN1 is the rest)
const week = (moves, values = {}) => {
  const entries = Object.entries(moves).map(([id, d]) => ({ id, rank: Number(id) + d, value: values[id] ?? 1 }));
  const rest = 3600 - entries.reduce((s, e) => s + e.value, 0);
  return { ago: { '7d': { entries: [...entries, { id: '1', rank: 1, value: rest }] } }, peaks: { 35: 3, 15: 16 } };
};
const history = week({ 31: 4, 15: 5, 25: 3, 12: 9, 13: 1, 21: 9, 20: -2, 35: 0, 36: -1 }, { 35: 36, 15: 18 });
const dump = { for_sale_netuids: [21], subnets: [{ netuid: 12, owner_dump_score_90d: 130 }, { netuid: 13, owner_dump_score_90d: 80, owner_dump_emoji: 'x' }, { netuid: 25, owner_dump_score: 10 }] };
const API = { '/api/top_subnets_history': history, '/api/top_subnets': { top_subnets: top }, '/api/alpha_prices': { subnets: alpha }, '/api/taostats': { price: 300 }, '/api/alpha_pressure': dump };
const without = (obj, ...keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

test('newcomers without 7-day data: ranked by pool size, intro row, no titles', run(async b => {
  globalThis.fetch = fakeFetch({ ...API, '/api/top_subnets_history': 500, '/api/top_subnets': { top_subnets: top, last_updated: '2026-12-10T10:00:00Z' } });
  const list = new FakeElement('list'), upd = b.el('newcomersUpdate');
  await loadNewcomersDisplay(list);
  const html = list.innerHTML;
  assert.match(html, /prospect-intro-row/);
  assert.ok(!/prospect-title-row/.test(html));
  const names = [...html.matchAll(/<span class="sn-id">SN(\d+)<\/span>/g)].map(m => Number(m[1]));
  assert.deepEqual(names, [40, 39, 38, 37, 36], 'five largest pools');
  assert.match(html, /<span class="momentum-tbd">\.\.\.<\/span>/);
  assert.match(upd.textContent, /^Updated: Dec 10, 2026/, 'time of the data');
}));

test('newcomers with 7-day data: rising ones scored (deep underdogs weigh 1.5x), dumpers and for-sale subnets excluded, small pools excluded', run(async () => {
  globalThis.fetch = fakeFetch(API);
  const list = new FakeElement('list');
  await loadNewcomersDisplay(list);
  const html = list.innerHTML;
  const prospectPart = html.slice(0, html.indexOf('FALLEN ANGELS'));
  const order = [...prospectPart.matchAll(/<span class="sn-id">SN(\d+)<\/span>/g)].map(m => Number(m[1]));
  assert.deepEqual(order, [31, 15, 25, 13]);
  assert.ok(!order.includes(12), 'owner dumps more than 100%');
  assert.ok(!order.includes(21), 'listed for sale');
  assert.ok(!html.includes('SN14<'), 'pool under 5,000 τ');
  assert.match(html, /prospect-top/);
  assert.match(html, /prospect-hot/);
  assert.match(html, /prospect-rising/);
  assert.match(html, /<span class="momentum-badge rising deep-underdog">\+4<\/span>/);
  assert.match(html, /<span class="momentum-badge rising">\+5<\/span>/);
  assert.match(html, /deep-underdog-row/);
  assert.match(html, /has-dump-warning/);
  assert.match(html, /Owner sold 80% of the 18% emission share \(90 days, estimated at today's emission\)/);
  assert.match(html, /newcomer-row blurred-row/, 'ranks below the first are hidden until unlocked');
  assert.match(html, /newcomersProOverlayBtn/);
  assert.match(html, /SN15<\/span> N15/);
  assert.match(html, /title="High share \(\+0\.55 points vs 7d ago\)">.*↗/s);
  assert.match(html, /<td class="pool-col">6\.5Kτ<\/td>/);
  assert.match(html, /<span class="mcap-usd">\(\$/);
}));

test('newcomers: fallen angels are former top-10 subnets first, then the ones losing rank', run(async () => {
  globalThis.fetch = fakeFetch(API);
  const list = new FakeElement('list');
  await loadNewcomersDisplay(list);
  const html = list.innerHTML;
  const angels = html.slice(html.indexOf('FALLEN ANGELS'));
  const order = [...angels.matchAll(/<span class="sn-id">SN(\d+)<\/span>/g)].map(m => Number(m[1]));
  assert.deepEqual(order, [35, 20, 36]);
  assert.match(angels, /fallen-giant-row/);
  assert.match(angels, /<span class="giant-badge"[^>]*>ex-top 10<\/span>/);
  assert.match(angels, /title="Was rank #3">↓32<\/span>/);
  assert.match(angels, /<span class="momentum-badge falling">-2<\/span>/);
  assert.match(html, /prospect-title-row prospect-fallen blurred-row/);
}));

test('newcomers: a place without emission is no rank, neither today nor a week ago', run(async () => {
  const subnets = top.map(s => (s.netuid === 36 ? { ...s, taostats_emission_share: 0 } : s));
  const ago = week({ 31: 9, 25: 5, 36: -9 });
  ago.ago['7d'].entries.find(e => e.id === '31').value = 0;
  globalThis.fetch = fakeFetch({ ...API, '/api/top_subnets': { top_subnets: subnets }, '/api/top_subnets_history': ago });
  const list = new FakeElement('list');
  await loadNewcomersDisplay(list);
  const html = list.innerHTML;
  assert.ok(!html.includes('SN31<'), 'came from a place without emission: no jump of 9 places');
  assert.match(html, /SN25</);
  assert.match(html, /<td class="rank-col">–<\/td>\s*<td class="subnet-col">.*SN36<.*no emission<\/span>/s);
}));

test('newcomers: emission health zones and trend arrows follow the share thresholds', run(async () => {
  const hist = week({ 17: 2, 18: 2, 19: 2 }, { 17: 7.2, 18: 3.6 });
  hist.ago['7d'].entries.find(e => e.id === '19').value = undefined;
  globalThis.fetch = fakeFetch({ ...API, '/api/top_subnets_history': hist });
  const list = new FakeElement('list');
  await loadNewcomersDisplay(list);
  const html = list.innerHTML;
  assert.match(html, /emission-rising/, 'SN17 at 0.60%');
  assert.match(html, /emission-struggling/, 'SN18 at 0.30%');
  assert.match(html, /emission-critical/, 'SN19 at 0.10%');
  assert.match(html, /Medium share \(\+0\.40 points vs 7d ago\)/, 'SN17 rose from 0.20% to 0.60%');
  assert.match(html, /Low share \(\+0\.20 points vs 7d ago\)/);
  assert.match(html, /Very low share \(\+0\.10 points/);
}));

test('newcomers: empty result, API errors and missing list', run(async b => {
  const list = new FakeElement('list');
  globalThis.fetch = fakeFetch({ ...API, '/api/top_subnets': { top_subnets: [] } });
  await loadNewcomersDisplay(list);
  assert.match(list.innerHTML, /No rising talents found/);
  globalThis.fetch = fakeFetch({ '/api/top_subnets': 500, '/api/alpha_prices': 500, '/api/top_subnets_history': 500, '/api/taostats': 500, '/api/alpha_pressure': 500 });
  await loadNewcomersDisplay(list);
  assert.match(list.innerHTML, /No rising talents found/);
  globalThis.fetch = () => { throw new Error('offline'); };
  await loadNewcomersDisplay(list);
  assert.match(list.innerHTML, /Error loading newcomers/);
  await loadNewcomersDisplay(null);
  assert.equal(initNewcomersDisplay(), null);
  assert.deepEqual(Object.keys(without({ a: 1, b: 2 }, 'a')), ['b']);
  void b;
}));

test('newcomers: init returns a refresh function; clicking the PRO overlay reveals every row', run(async b => {
  globalThis.fetch = fakeFetch(API);
  const list = b.el('newcomersDisplayList');
  const overlay = b.el('newcomersProOverlayBtn');
  const refresh = initNewcomersDisplay();
  await new Promise(r => setTimeout(r, 5));
  assert.match(list.innerHTML, /blurred-row/);
  overlay.click();
  assert.ok(!list.innerHTML.includes('blurred-row'));
  assert.ok(!list.innerHTML.includes('newcomersProOverlayBtn'));
  list.innerHTML = '';
  refresh();
  await new Promise(r => setTimeout(r, 5));
  assert.ok(list.innerHTML.includes('newcomer-row'));
}));
