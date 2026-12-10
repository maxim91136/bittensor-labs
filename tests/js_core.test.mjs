// Pure helpers and API wrappers of the dashboard modules.
import test from 'node:test';
import assert from 'node:assert';
import { installBrowser, fakeFetch, FakeElement } from './helpers/browser.mjs';
import * as U from '../js/modules/utils.js';
import * as C from '../js/modules/config.js';
import * as A from '../js/modules/api.js';

const quiet = fn => async () => {
  const w = console.warn, e = console.error, d = console.debug;
  console.warn = console.error = console.debug = () => {};
  try { await fn(); } finally { console.warn = w; console.error = e; console.debug = d; }
};

test('config: endpoints are same-origin and TTLs are ordered', () => {
  assert.equal(C.API_BASE, '/api');
  assert.ok(C.BINANCE_API.startsWith('/api/px/') && C.COINGECKO_API.startsWith('/api/px/'));
  assert.ok(C.PRICE_CACHE_TTL < C.PRICE_CACHE_TTL_MAX);
  assert.ok(C.REFRESH_INTERVAL > 0);
});

test('utils: number formats', () => {
  assert.equal(U.formatNumber(1500000), '1.50M');
  assert.equal(U.formatNumber(2500), '2.50K');
  assert.equal(U.formatNumber(12), '12');
  assert.equal(U.formatFull(1234567.6), '1,234,568');
  assert.equal(U.formatFull(null), '—');
  assert.equal(U.formatFull('abc'), '—');
  assert.equal(U.formatExact(1234.5), '1,234.50');
  assert.equal(U.formatExact(undefined), '—');
  assert.equal(U.formatCompact(2_500_000_000), '2.50B');
  assert.equal(U.formatCompact(3_200_000), '3.20M');
  assert.equal(U.formatCompact(999), '999');
  assert.equal(U.formatPrice(1234.5), '$1,234.50');
  assert.equal(U.formatPrice(null), 'N/A');
  assert.equal(U.roundUpTo2(1.231), 1.24);
  assert.ok(Number.isNaN(U.roundUpTo2(null)));
  assert.equal(U.formatPercent(1.234), '+1.23%');
  assert.equal(U.formatPercent(-0.5), '-0.50%');
  assert.equal(U.formatPercent('x'), '—');
});

test('utils: percent lookup supports plain and nested keys', () => {
  assert.equal(U.readPercentValue(null, ['a']), null);
  assert.equal(U.readPercentValue({ a: 0 }, ['a']), 0);
  assert.equal(U.readPercentValue({ market: { pct: 4 } }, ['x', 'market.pct']), 4);
  assert.equal(U.readPercentValue({ market: {} }, ['market.pct']), null);
});

test('utils: range names are normalised', () => {
  assert.equal(U.normalizeRange('1Y'), '365');
  assert.equal(U.normalizeRange(' year '), '365');
  assert.equal(U.normalizeRange('ALL'), 'max');
  assert.equal(U.normalizeRange(30), '30');
  assert.equal(U.normalizeRange(undefined), '');
});

test('utils: emoji are stripped and indentation is cleaned', () => {
  assert.equal(U.stripEmoji('🟢 Buying'), 'Buying');
  assert.equal(U.stripEmoji('a  ⚠️ b'), 'a b');
  assert.equal(U.stripEmoji(null), '');
});

test('utils: price cache honours the TTL, the longer one for 365 days, and broken entries', quiet(async () => {
  const b = installBrowser();
  const real = Date.now;
  try {
    U.setCachedPrice('7', { p: 1 });
    assert.deepEqual(U.getCachedPrice('7'), { p: 1 });
    assert.equal(U.getCachedPrice('30'), null);
    Date.now = () => real() + C.PRICE_CACHE_TTL + 1000;
    assert.equal(U.getCachedPrice('7'), null);
    assert.equal(localStorage.getItem('tao_price_7'), null, 'expired entry is removed');
    Date.now = real;
    U.setCachedPrice('365', { p: 2 });
    Date.now = () => real() + C.PRICE_CACHE_TTL + 1000;
    assert.deepEqual(U.getCachedPrice('365'), { p: 2 });
    Date.now = () => real() + C.PRICE_CACHE_TTL_MAX + 1000;
    assert.equal(U.getCachedPrice('365'), null);
    localStorage.setItem('tao_price_1', '{broken');
    assert.equal(U.getCachedPrice('1'), null);
    localStorage.setItem = () => { throw new Error('quota'); };
    U.setCachedPrice('7', {});
  } finally { Date.now = real; b.restore(); }
}));

test('utils: animateValue ends exactly on the target for whole and fractional numbers', () => {
  const b = installBrowser();
  try {
    const whole = new FakeElement(), frac = new FakeElement();
    U.animateValue(whole, 0, 1000, 10);
    U.animateValue(frac, 0, 2.5, 10);
    const run = () => { let n = 0; while (b.frames.length && n++ < 100) b.frames.shift()(performance.now() + 1e6); };
    run();
    assert.equal(whole.textContent, '1,000');
    assert.equal(frac.textContent, '2.5');
  } finally { b.restore(); }
});

test('api: every wrapper returns data on success and null on failure', quiet(async () => {
  const b = installBrowser();
  try {
    globalThis.fetch = fakeFetch({
      '/api/network': { blockHeight: 1 },
      '/api/taostats': { price: 300, circulating_supply: 9e6, _timestamp: 'T' },
      '/api/block_time': { s: 12 }, '/api/staking_apy': { apy: 5 }, '/api/ath-atl': { ath: 1 },
      '/api/taostats_aggregates': { ma: 1 }, '/api/cmc?type=fng': { value: 40, value_classification: 'Fear', last_updated: 'L' },
      '/api/fear_and_greed_index': { current: { value: 30 }, yesterday: { value: 20 }, last_week: 1, last_month: 2 },
      '/api/cmc': { x: 1 }, '/api/dex': { d: 1 }
    });
    assert.deepEqual(await A.fetchNetworkData(), { blockHeight: 1 });
    const ts = await A.fetchTaostats();
    assert.equal(ts._source, 'taostats');
    assert.equal(ts.last_updated, 'T');
    assert.deepEqual(await A.fetchBlockTime(), { s: 12 });
    assert.deepEqual(await A.fetchStakingApr(), { apy: 5 });
    assert.deepEqual(await A.fetchAthAtl(), { ath: 1 });
    assert.deepEqual(await A.fetchTaostatsAggregates(), { ma: 1 });
    assert.deepEqual(await A.fetchCmcData(), { x: 1 });
    assert.deepEqual(await A.fetchDexData(), { d: 1 });
    const fng = await A.fetchFearAndGreed();
    assert.equal(fng._source, 'coinmarketcap');
    assert.equal(fng.current.value, 40);
    assert.equal(fng.yesterday.value, 20);

    globalThis.fetch = fakeFetch({});
    for (const f of [A.fetchNetworkData, A.fetchTaostats, A.fetchBlockTime, A.fetchStakingApr, A.fetchAthAtl, A.fetchTaostatsAggregates, A.fetchCmcData, A.fetchDexData, A.fetchFearAndGreed]) {
      assert.equal(await f(), null, f.name);
    }
    globalThis.fetch = fakeFetch({ '/api': new Error('offline') });
    for (const f of [A.fetchNetworkData, A.fetchTaostats, A.fetchBlockTime, A.fetchStakingApr, A.fetchAthAtl, A.fetchTaostatsAggregates, A.fetchCmcData, A.fetchDexData, A.fetchFearAndGreed]) {
      assert.equal(await f(), null, f.name);
    }
  } finally { b.restore(); }
}));

test('api: Taostats data without price or supply is rejected', quiet(async () => {
  const b = installBrowser();
  try {
    globalThis.fetch = fakeFetch({ '/api/taostats': { price: 300 } });
    assert.equal(await A.fetchTaostats(), null);
  } finally { b.restore(); }
}));

test('api: Fear & Greed falls back to Alternative.me alone, and fetchT aborts hanging requests', quiet(async () => {
  const b = installBrowser();
  try {
    globalThis.fetch = fakeFetch({ '/api/cmc?type=fng': 500, '/api/fear_and_greed_index': { current: { value: 55 } } });
    const fng = await A.fetchFearAndGreed();
    assert.equal(fng._source, 'alternative.me');
    assert.equal(fng.current.value, 55);
    globalThis.fetch = (url, opts) => new Promise((_, reject) => opts.signal.addEventListener('abort', () => reject(new Error('aborted'))));
    await assert.rejects(A.fetchT('/x', {}, 5), /aborted/);
  } finally { b.restore(); }
}));
