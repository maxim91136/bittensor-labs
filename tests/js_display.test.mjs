// Display helpers: API status, price pill, market cap, ATH/ATL, block time, staking APR, halving countdown.
import test, { mock } from 'node:test';
import assert from 'node:assert';
import { installBrowser, fakeFetch, FakeElement } from './helpers/browser.mjs';
import * as D from '../js/modules/priceDisplay.js';
import * as UI from '../js/modules/uiUpdates.js';
import * as H from '../js/modules/halvingCountdown.js';

const run = (fn, opts) => async () => {
  const b = installBrowser(opts);
  const ce = console.error, cw = console.warn;
  console.error = console.warn = () => {};
  try { await fn(b); } finally { console.error = ce; console.warn = cw; mock.timers.reset(); b.restore(); }
};

// ---------- buildApiStatusHtml ----------
test('buildApiStatusHtml: all sources fine is ok', () => {
  const r = D.buildApiStatusHtml({
    networkData: {}, taostats: { price: 1, volume_24h: 2 }, taoPrice: { _source: 'taostats', price: 1 },
    fearAndGreed: { yesterday: {} }, dexData: { pairs: [1], total_volume_24h: 5 },
    cmcData: { fear_and_greed: { value: 1 }, global_metrics: { btc_dominance: 50 } }
  });
  assert.equal(r.overallStatus, 'ok');
  assert.equal(r.statuses.coingeckoStatus, 'partial', 'CoinGecko unused but a price exists');
  assert.match(r.html, /tooltip-chip ok">OK<\/span> Bittensor SDK/);
});

test('buildApiStatusHtml: a critical failure is an error, a non-critical one only a warning', () => {
  const base = { networkData: {}, taostats: { price: 1, volume_24h: 2 }, taoPrice: { _source: 'taostats', price: 1 }, fearAndGreed: { last_week: {} }, dexData: { pairs: [1], total_volume_24h: 5 }, cmcData: { fear_and_greed: { value: 1 }, global_metrics: { btc_dominance: 50 } } };
  assert.equal(D.buildApiStatusHtml({ ...base, networkData: null }).overallStatus, 'error');
  assert.equal(D.buildApiStatusHtml({ ...base, cmcData: null }).statuses.cmcStatus, 'error');
  assert.equal(D.buildApiStatusHtml({ ...base, dexData: null }).overallStatus, 'warning');
  assert.equal(D.buildApiStatusHtml({ ...base, fearAndGreed: null }).overallStatus, 'warning');
  const partial = D.buildApiStatusHtml({ ...base, taostats: { price: 1 }, dexData: { pairs: [1] }, cmcData: { fear_and_greed: { value: 1 } }, fearAndGreed: {}, taoPrice: { _source: 'coingecko', price: 2 } });
  assert.deepEqual([partial.statuses.taostatsStatus, partial.statuses.dexStatus, partial.statuses.cmcStatus, partial.statuses.altMeStatus, partial.statuses.coingeckoStatus, partial.statuses.uniswapStatus], ['partial', 'partial', 'partial', 'partial', 'ok', 'partial']);
  const none = D.buildApiStatusHtml({});
  assert.equal(none.overallStatus, 'error');
  assert.equal(D.buildApiStatusHtml({ taoPrice: { _source: 'taostats', price: 0 } }).statuses.uniswapStatus, 'error');
});

// ---------- price display ----------
test('animatePriceChange: flash green or red, nothing for the first price, class removed after 600 ms', run(() => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const el = new FakeElement();
  assert.equal(D.animatePriceChange(el, 5, null), 5);
  assert.equal(el.classes.size, 0);
  assert.equal(D.animatePriceChange(el, 6, 5), 6);
  assert.ok(el.classList.contains('blink-green'));
  mock.timers.tick(600);
  assert.equal(el.classes.size, 0);
  D.animatePriceChange(el, 4, 5);
  assert.ok(el.classList.contains('blink-red'));
  mock.timers.tick(600);
  D.animatePriceChange(el, 5, 5);
  assert.equal(el.classes.size, 0);
}));

test('updateTaoPrice: formats USD and EUR, colours the 7d change, writes the tooltip, calls back', run(b => {
  const price = b.el('taoPrice'), pill = b.el('taoPricePill'), c7 = b.el('priceChange7d');
  price.classList.add('skeleton-text');
  window._taostats = { percent_change_7d: 3.456, percent_change_1h: -0.1, percent_change_30d: 12 };
  window._priceSource = 'taostats';
  let called = null;
  D.updateTaoPrice({ price: 300, change24h: 1.5 }, { onPriceUpdate: p => { called = p; } });
  assert.equal(price.textContent, '$300.00');
  assert.ok(!price.classList.contains('skeleton-text'));
  assert.equal(c7.textContent, '7d +3.46%');
  assert.ok(c7.classList.contains('positive'));
  assert.ok(pill.classList.contains('price-up'));
  assert.match(pill.attrs['data-tooltip'], /^Price changes:\n1h: -0\.10%\n24h: \+1\.50%\n7d: \+3\.46%\n30d: \+12\.00%\n60d: —\n90d: —\nSource: taostats/);
  assert.equal(called, 300);
  assert.equal(window._lastPriceData.price, 300);

  D.updateTaoPrice({ price: 300 }, { showEurPrices: true, eurUsdRate: 1.2 });
  assert.equal(price.textContent, '€250.00');

  window._taostats = { percent_change_7d: -2 };
  D.updateTaoPrice({ price: 300 });
  assert.ok(c7.classList.contains('negative') && pill.classList.contains('price-down'));
  window._taostats = { percent_change_7d: 0.1 };
  D.updateTaoPrice({ price: 300 });
  assert.ok(c7.classList.contains('neutral') && pill.classList.contains('price-neutral'));
}));

test('updateTaoPrice: without a 7d value the 24h change drives the pill; no price shows N/A', run(b => {
  const price = b.el('taoPrice'), pill = b.el('taoPricePill');
  D.updateTaoPrice({ price: 10, change24h: -3 });
  assert.ok(pill.classList.contains('price-down'));
  D.updateTaoPrice({ price: 10, change24h: 3 });
  assert.ok(pill.classList.contains('price-up') && !pill.classList.contains('price-down'));
  D.updateTaoPrice({ price: 10, change24h: 0 });
  assert.ok(pill.classList.contains('price-neutral'));
  pill.classList.add('price-up');
  D.updateTaoPrice({ price: null });
  assert.equal(price.textContent, 'N/A');
  assert.equal(pill.classes.size, 0);
  document.getElementById = () => null;
  D.updateTaoPrice({ price: 1 });
}));

test('updateMarketCapAndFDV: market cap from the circulating supply, FDV from 21M, tooltips name the sources', run(b => {
  const mc = b.el('marketCap'), fdv = b.el('fdv');
  const mcBadge = new FakeElement(), fdvBadge = new FakeElement();
  b.document.querySelector = s => ({ '#marketCapCard .info-badge': mcBadge, '#fdvCard .info-badge': fdvBadge })[s] || null;
  window._circSupplySource = 'taostats';
  D.updateMarketCapAndFDV(300, 9_000_000);
  assert.equal(mc.textContent, '$2.70B');
  assert.equal(fdv.textContent, '$6.30B');
  assert.match(mcBadge.attrs['data-tooltip'], /Exact: \$2,700,000,000/);
  assert.match(mcBadge.attrs['data-tooltip'], /Sources: Taostats \(price\), taostats \(supply\)/);
  assert.match(fdvBadge.attrs['data-tooltip'], /Exact: \$6,300,000,000/);
  mc.textContent = 'keep';
  D.updateMarketCapAndFDV(null, 9e6);
  assert.equal(mc.textContent, 'keep');
}));

// ---------- UI updates ----------
test('updateAthAtlPills: writes values and dates, ignores errors', run(async b => {
  const ids = ['athValue', 'athDate', 'atlValue', 'atlDate'].map(i => b.el(i));
  globalThis.fetch = fakeFetch({ '/api/ath-atl': { ath: 757.5, ath_date: '2024-04-11T00:00:00Z', atl: 1.2, atl_date: '2023-03-01T12:00:00Z' } });
  await UI.updateAthAtlPills();
  assert.equal(ids[0].textContent, '$757.50');
  assert.equal(ids[2].textContent, '$1.20');
  assert.match(ids[1].textContent, /2024/);
  assert.match(ids[3].textContent, /2023/);
  globalThis.fetch = fakeFetch({ '/api/ath-atl': 500 });
  await UI.updateAthAtlPills();
  assert.equal(ids[0].textContent, '$757.50', 'previous values stay');
}));

test('updateBlockTime: shows seconds and a tooltip with the source; dash on missing data; nothing without the element', run(async b => {
  const el = b.el('blockTime'), badge = new FakeElement();
  b.document.querySelector = s => (s === '#blockTimeCard .info-badge' ? badge : null);
  el.classList.add('skeleton-text');
  globalThis.fetch = fakeFetch({ '/api/block_time': { avg_block_time: 12.04, status: 'ok', deviation: 0.04, blocks_analyzed: 150, _source: 'on-chain', last_updated: '2026-12-10T10:00:00Z' } });
  await UI.updateBlockTime();
  assert.equal(el.textContent, '12.0s');
  assert.ok(!el.classList.contains('skeleton-text'));
  assert.match(badge.attrs['data-tooltip'], /last 150 blocks/);
  assert.match(badge.attrs['data-tooltip'], /Deviation: 0\.04s/);
  assert.match(badge.attrs['data-tooltip'], /Source: Bittensor SDK \(on-chain\)/);
  assert.match(badge.attrs['data-tooltip'], /Last updated:/);
  globalThis.fetch = fakeFetch({ '/api/block_time': { avg_block_time: 12, _source: 'taostats_fallback' } });
  await UI.updateBlockTime();
  assert.match(badge.attrs['data-tooltip'], /Taostats Block API \(fallback\)/);
  globalThis.fetch = fakeFetch({ '/api/block_time': 500 });
  await UI.updateBlockTime();
  assert.equal(el.textContent, '—');
  b.document.getElementById = () => null;
  await UI.updateBlockTime();
}));

test('updateStakingApr: percent, tooltip, and the price badge tooltip from the global data', run(async b => {
  const el = b.el('stakingApr'), badge = new FakeElement(), priceBadge = new FakeElement();
  b.document.querySelector = s => ({ '#stakingAprCard .info-badge': badge, '#taoPriceCard .info-badge': priceBadge })[s] || null;
  window._taostats = { price: 301 };
  globalThis.fetch = fakeFetch({ '/api/staking_apy': { avg_apr: 17.456, simple_avg_apr: 16, min_apr: 5, max_apr: 25, validators_analyzed: 40, last_updated: '2026-12-10T10:00:00Z' } });
  await UI.updateStakingApr();
  assert.equal(el.textContent, '17.46%');
  assert.match(badge.attrs['data-tooltip'], /top 40 validators/);
  assert.match(badge.attrs['data-tooltip'], /Range: 5\.00% to 25\.00%/);
  assert.match(priceBadge.attrs['data-tooltip'], /Price: \$301/);
  globalThis.fetch = fakeFetch({ '/api/staking_apy': { avg_apr: 1 } });
  await UI.updateStakingApr();
  assert.match(badge.attrs['data-tooltip'], /Simple Avg: —/);
  globalThis.fetch = fakeFetch({ '/api/staking_apy': 500 });
  await UI.updateStakingApr();
  assert.equal(el.textContent, '—');
}));

// ---------- halving ----------
test('halving thresholds: 21M supply halves towards the maximum', () => {
  assert.deepEqual(H.generateHalvingThresholds(), [10500000, 15750000, 18375000, 19687500, 20343750, 20671875]);
  assert.deepEqual(H.generateHalvingThresholds(100, 2), [50, 75]);
});

test('findNextThresholdIndex: first threshold above the supply, last when past all, 0 for bad input', () => {
  const t = [10, 20, 30];
  assert.equal(H.findNextThresholdIndex(t, 5), 0);
  assert.equal(H.findNextThresholdIndex(t, 10), 1);
  assert.equal(H.findNextThresholdIndex(t, 25), 2);
  assert.equal(H.findNextThresholdIndex(t, 99), 2);
  assert.equal(H.findNextThresholdIndex([], 5), 0);
  assert.equal(H.findNextThresholdIndex(null, 5), 0);
  assert.equal(H.findNextThresholdIndex(), 0);
});

test('rotateToThreshold: date from remaining supply and daily emission, null without a usable rate', () => {
  const real = Date.now;
  Date.now = () => 1_000_000;
  try {
    const d = H.rotateToThreshold([100, 200], 0, 50, 10);
    assert.equal(d.getTime(), 1_000_000 + 5 * 86400e3);
    assert.equal(H.rotateToThreshold([100, 200], 9, 150, 10).getTime(), 1_000_000 + 5 * 86400e3, 'index is clamped');
    assert.equal(H.rotateToThreshold([100], 0, 500, 10).getTime(), 1_000_000, 'already past: now');
    assert.equal(H.rotateToThreshold([100], 0, 50, 0), null);
    assert.equal(H.rotateToThreshold([], 0, 50, 5), null);
    assert.equal(H.rotateToThreshold([100], 0, 50, Infinity).getTime(), 1_000_000);
  } finally { Date.now = real; }
});

test('last halving: saved to storage and window, loaded back, shown as UTC time', run(b => {
  const el = b.el('lastHalvingDate');
  H.updateLastHalvingDisplay();
  assert.equal(el.textContent, '-');
  H.saveLastHalving(10500000, Date.UTC(2026, 11, 10, 14, 5));
  assert.equal(el.textContent, '2026-12-10 14:05');
  assert.equal(JSON.parse(localStorage.getItem('bittensor_last_halving')).threshold, 10500000);
  delete window._lastHalving;
  assert.equal(H.loadLastHalvingFromStorage().threshold, 10500000);
  localStorage.setItem('bittensor_last_halving', '{"x":1}');
  delete window._lastHalving;
  assert.equal(H.loadLastHalvingFromStorage(), null);
  localStorage.setItem('bittensor_last_halving', '{broken');
  assert.equal(H.loadLastHalvingFromStorage(), null);
  localStorage.setItem = () => { throw new Error('quota'); };
  H.saveLastHalving(1, 2);
}));

test('fetchHalvingFromAPI: authoritative data wins and is cached; failures give null', run(async b => {
  const el = b.el('lastHalvingDate');
  globalThis.fetch = fakeFetch({ '/api/halving': { last_halving: { threshold: 5, at: Date.UTC(2026, 0, 2, 3, 4) } } });
  const r = await H.fetchHalvingFromAPI();
  assert.equal(r.threshold, 5);
  assert.equal(el.textContent, '2026-01-02 03:04');
  assert.equal(JSON.parse(localStorage.getItem('bittensor_last_halving')).threshold, 5);
  globalThis.fetch = fakeFetch({ '/api/halving': { last_halving: null } });
  assert.equal(await H.fetchHalvingFromAPI(), null);
  globalThis.fetch = fakeFetch({ '/api/halving': 500 });
  assert.equal(await H.fetchHalvingFromAPI(), null);
  globalThis.fetch = fakeFetch({ '/api/halving': new Error('x') });
  assert.equal(await H.fetchHalvingFromAPI(), null);
}));

test('updateHalvingCountdown: calculating, countdown, just halved, halved N ago', run(b => {
  const el = b.el('halvingCountdown');
  const now = Date.UTC(2026, 11, 10, 12);
  mock.timers.enable({ apis: ['Date'], now });
  window._showSinceMs = 86400e3;
  window._lastHalving = null;
  window.halvingDate = null;
  H.updateHalvingCountdown();
  assert.equal(el.textContent, 'Calculating...');
  window.halvingDate = new Date(now + (2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000);
  H.updateHalvingCountdown();
  assert.equal(el.textContent, '2d 03h 04m 05s');
  window.halvingDate = new Date(now - 1);
  H.updateHalvingCountdown();
  assert.equal(el.textContent, 'Halved!');
  window._lastHalving = { at: now - 3000 };
  H.updateHalvingCountdown();
  assert.equal(el.textContent, 'Halved!');
  window._lastHalving = { at: now - (5 * 3600 + 7 * 60) * 1000 };
  H.updateHalvingCountdown();
  assert.equal(el.textContent, 'Halved 5h 7m ago');
  window._lastHalving = { at: now - 20 * 60 * 1000 };
  H.updateHalvingCountdown();
  assert.equal(el.textContent, 'Halved 20m ago');
  b.document.getElementById = () => null;
  H.updateHalvingCountdown();
}));

test('startHalvingCountdown: loads the stored halving and ticks every second', run(async b => {
  mock.timers.enable({ apis: ['setInterval', 'Date'], now: Date.UTC(2026, 11, 10) });
  const el = b.el('halvingCountdown');
  globalThis.fetch = fakeFetch({ '/api/halving': 500 });
  window.halvingDate = new Date(Date.UTC(2026, 11, 10) + 90_000);
  window._showSinceMs = 86400e3;
  H.startHalvingCountdown();
  assert.equal(el.textContent, '0d 00h 01m 30s');
  mock.timers.tick(2000);
  assert.equal(el.textContent, '0d 00h 01m 28s');
  H.startHalvingCountdown();
  clearInterval(window.halvingInterval);
}));
