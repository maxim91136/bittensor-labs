// Price fetchers: the fallback chains Binance → Taostats → CoinGecko, caching and the EUR rate.
import test from 'node:test';
import assert from 'node:assert';
import { installBrowser, fakeFetch } from './helpers/browser.mjs';
import * as P from '../js/modules/priceFetchers.js';

const run = fn => async () => {
  const b = installBrowser();
  const d = console.debug; console.debug = () => {};
  try { await fn(b); } finally { console.debug = d; b.restore(); }
};
const klines = n => Array.from({ length: n }, (_, i) => [1000 + i, '1', '3', '0.5', String(2 + i), String(10 + i)]);
const BIN = '/api/px/binance';
const CG = '/api/px/coingecko';

test('fetchTaoPrice: Binance first', run(async () => {
  globalThis.fetch = fakeFetch({ [`${BIN}/ticker/24hr`]: { lastPrice: '300.5', priceChangePercent: '-2.5', quoteVolume: '1000' } });
  const p = await P.fetchTaoPrice();
  assert.equal(p._source, 'binance');
  assert.equal(p.price, 300.5);
  assert.equal(p.change24h, -2.5);
  assert.equal(p.volume_24h, 1000);
}));

test('fetchTaoPrice: Taostats next, with the 24h change from the aggregates as a fallback', run(async () => {
  globalThis.fetch = fakeFetch({ [`${BIN}`]: 503, '/api/taostats_aggregates': { price_24h_pct: 4.2 }, '/api/taostats': { price: 310, circulating_supply: 9e6, volume_24h: 5 } });
  const p = await P.fetchTaoPrice();
  assert.equal(p._source, 'taostats');
  assert.equal(p.change24h, 4.2);
  globalThis.fetch = fakeFetch({ [`${BIN}`]: 503, '/api/taostats_aggregates': new Error('x'), '/api/taostats': { price: 310, circulating_supply: 9e6, percent_change_24h: 1 } });
  assert.equal((await P.fetchTaoPrice()).change24h, 1);
}));

test('fetchTaoPrice: a stored price older than 15 minutes gives way to the live wTAO price', run(async () => {
  const stored = at => ({ price: 310, circulating_supply: 9e6, volume_24h: 5, percent_change_24h: 1, last_updated: new Date(at).toISOString() });
  const live = { price: 163.7, change24h: -2, last_updated: '2026-12-23T12:00:00Z', _source: 'DexScreener (wTAO)', usd_per_eur: 1.07 };
  const table = { [BIN]: 403, '/api/taostats_aggregates': 404, '/api/live_price': live };
  globalThis.fetch = fakeFetch({ ...table, '/api/taostats': stored(Date.now() - 60000) });
  assert.equal((await P.fetchTaoPrice())._source, 'taostats');
  globalThis.fetch = fakeFetch({ ...table, '/api/taostats': stored(Date.now() - 3600000) });
  const p = await P.fetchTaoPrice();
  assert.deepEqual([p._source, p.price, p.change24h, p.volume_24h], ['DexScreener (wTAO)', 163.7, -2, 5]);
  globalThis.fetch = fakeFetch({ ...table, '/api/live_price': 502, '/api/taostats': stored(Date.now() - 3600000) });
  assert.equal((await P.fetchTaoPrice()).price, 310, 'the stored price stays, with its own time');
  globalThis.fetch = fakeFetch(table);
  P.setEurUsdRate(null);
  assert.equal(await P.fetchEurUsdRate(), 1.07);
  P.setEurUsdRate(null);
}));

test('fetchTaoPrice: CoinGecko last, an error object when everything fails', run(async () => {
  globalThis.fetch = fakeFetch({ [BIN]: 503, '/api/taostats': 500, [`${CG}/simple/price`]: { bittensor: { usd: 290, usd_24h_change: 3 } } });
  const p = await P.fetchTaoPrice();
  assert.deepEqual([p._source, p.price, p.change24h], ['coingecko', 290, 3]);
  globalThis.fetch = fakeFetch({ [BIN]: new Error('x'), '/api/taostats': 500, [CG]: new Error('x') });
  const e = await P.fetchTaoPrice();
  assert.equal(e._source, 'error');
  assert.equal(e.price, null);
}));

test('fetchPriceHistory: Taostats is preferred, then cached', run(async () => {
  globalThis.fetch = fakeFetch({ '/api/price_history?range=7': { prices: [[1, 2]] } });
  const h = await P.fetchPriceHistory('7');
  assert.equal(h.source, 'taostats');
  globalThis.fetch = fakeFetch({});
  assert.equal((await P.fetchPriceHistory('7')).source, 'taostats', 'answered from the cache without a request');
  assert.equal(globalThis.fetch.calls.length, 0);
}));

test('fetchPriceHistory: Binance klines become prices, candles and volume; hourly for a week, daily beyond', run(async () => {
  globalThis.fetch = fakeFetch({ '/api/price_history': 500, [`${BIN}/klines`]: klines(3) });
  const h = await P.fetchPriceHistory('7');
  assert.equal(h.source, 'binance');
  assert.deepEqual(h.prices[0], [1000, 2]);
  assert.deepEqual(h.ohlcv[0], { x: 1000, o: 1, h: 3, l: 0.5, c: 2 });
  assert.deepEqual(h.volume[1], { x: 1001, y: 11 });
  assert.match(globalThis.fetch.calls.find(c => c.includes('klines')), /interval=1h&limit=168$/);
  await P.fetchPriceHistory('30');
  assert.match(globalThis.fetch.calls.filter(c => c.includes('klines')).at(-1), /interval=1d&limit=30$/);
  await P.fetchPriceHistory('max');
  assert.match(globalThis.fetch.calls.filter(c => c.includes('klines')).at(-1), /interval=1d&limit=1000$/);
}));

test('fetchPriceHistory: candle mode skips Taostats lines, falls back to Taostats candles, then CoinGecko', run(async () => {
  globalThis.fetch = fakeFetch({ [`${BIN}/klines`]: 500, '/api/price_history?range=30&ohlcv=1': { prices: [[1, 2]], ohlcv: [{ x: 1 }], volume: [{ x: 1, y: 2 }] } });
  const h = await P.fetchPriceHistory('30', { needsOHLCV: true });
  assert.equal(h.source, 'taostats');
  assert.equal(h.volume.length, 1);
  assert.ok(!globalThis.fetch.calls.some(c => c.startsWith('/api/price_history?range=30&') && !c.includes('ohlcv')));
  globalThis.fetch = fakeFetch({ [BIN]: 500, '/api/price_history': 500, [`${CG}/coins/bittensor/market_chart`]: { prices: [[5, 6]] } });
  const cg = await P.fetchPriceHistory('90');
  assert.equal(cg.source, 'coingecko');
  assert.match(globalThis.fetch.calls.at(-1), /days=90&interval=daily$/);
  const week = await P.fetchPriceHistory('3');
  assert.match(globalThis.fetch.calls.at(-1), /days=3$/);
  assert.equal(week.source, 'coingecko');
}));

test('fetchPriceHistory: max shows the stored year while Binance refuses', run(async () => {
  globalThis.fetch = fakeFetch({ [`${BIN}/klines`]: 403, [CG]: 429, '/api/price_history?range=365': { prices: [[1, 2], [3, 4]] } });
  const h = await P.fetchPriceHistory('max');
  assert.equal(h.source, 'taostats');
  assert.equal(h.prices.length, 2);
}));

test('fetchPriceHistory: nothing available is null', run(async () => {
  globalThis.fetch = fakeFetch({});
  assert.equal(await P.fetchPriceHistory('14'), null);
  globalThis.fetch = fakeFetch({ [CG]: { prices: [] } });
  assert.equal(await P.fetchPriceHistory('15'), null);
  globalThis.fetch = fakeFetch({ [CG]: new Error('x'), [BIN]: new Error('x'), '/api/price_history': new Error('x') });
  assert.equal(await P.fetchPriceHistory('16'), null);
  assert.equal(await P.fetchPriceHistory('max'), null);
}));

for (const [name, fn, coin, symbol, slug] of [['BTC', P.fetchBtcPriceHistory, 'btc', 'BTCUSDT', 'bitcoin'], ['ETH', P.fetchEthPriceHistory, 'eth', 'ETHUSDT', 'ethereum'], ['SOL', P.fetchSolPriceHistory, 'sol', 'SOLUSDT', 'solana']]) {
  test(`${name} comparison: own API, then Binance, then CoinGecko, then null; results are cached`, run(async () => {
    globalThis.fetch = fakeFetch({ [`/api/price_history?range=7&coin=${coin}`]: { prices: [[1, 1]] } });
    assert.deepEqual(await fn('7'), [[1, 1]]);
    globalThis.fetch = fakeFetch({});
    assert.deepEqual(await fn('7'), [[1, 1]], 'cached');

    globalThis.fetch = fakeFetch({ [`${BIN}/klines?symbol=${symbol}`]: klines(2) });
    assert.deepEqual(await fn('30'), [[1000, 2], [1001, 3]]);

    globalThis.fetch = fakeFetch({ [BIN]: 500, [`${CG}/coins/${slug}/market_chart`]: { prices: [[9, 9]] } });
    assert.deepEqual(await fn('60'), [[9, 9]]);

    globalThis.fetch = fakeFetch({});
    assert.equal(await fn('90'), null);
    globalThis.fetch = fakeFetch({ [CG]: { prices: [] }, [BIN]: new Error('x') });
    assert.equal(await fn('91'), null);
    globalThis.fetch = fakeFetch({ [CG]: new Error('x'), [BIN]: new Error('x') });
    assert.equal(await fn('92'), null);
    assert.equal(await fn('max'), null, 'max has no own series and no fallback data here');
  }));
}

test('EUR/USD rate: taken from Binance, remembered, null (never a made-up rate) when unreachable', run(async () => {
  globalThis.fetch = fakeFetch({ [`${BIN}/ticker/price`]: 500 });
  assert.equal(await P.fetchEurUsdRate(), null);
  assert.equal(P.getEurUsdRate(), null);
  P.setEurUsdRate(null);
  globalThis.fetch = fakeFetch({ [`${BIN}/ticker/price`]: { price: '1.08' } });
  assert.equal(await P.fetchEurUsdRate(), 1.08);
  globalThis.fetch = fakeFetch({});
  assert.equal(await P.fetchEurUsdRate(), 1.08, 'second call does not fetch');
  P.setEurUsdRate(null);
  globalThis.fetch = fakeFetch({ [BIN]: new Error('x') });
  assert.equal(await P.fetchEurUsdRate(), null);
}));

test('fetchCirculatingSupply: Taostats, then CoinGecko, then null; the source is recorded', run(async () => {
  globalThis.fetch = fakeFetch({ '/api/taostats': { price: 1, circulating_supply: 9e6 } });
  assert.equal(await P.fetchCirculatingSupply(), 9e6);
  assert.equal(window._circSupplySource, 'taostats');
  globalThis.fetch = fakeFetch({ '/api/taostats': 500, [`${CG}/coins/bittensor`]: { market_data: { circulating_supply: 8e6 } } });
  assert.equal(await P.fetchCirculatingSupply(), 8e6);
  assert.equal(window._circSupplySource, 'coingecko');
  globalThis.fetch = fakeFetch({ '/api/taostats': 500, [CG]: new Error('x') });
  assert.equal(await P.fetchCirculatingSupply(), null);
  assert.equal(window._circSupplySource, 'fallback');
}));
