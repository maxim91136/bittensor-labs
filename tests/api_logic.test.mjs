// Pages Functions with their own logic: alpha pressure, alpha prices, ATH/ATL, price history, predictions,
// decentralization, network metrics, the price proxy and the subnet pages.
import test from 'node:test';
import assert from 'node:assert';
import { kv, ctx, json } from './helpers/ctx.mjs';

const mod = async f => (await import(`../functions/${f}.js`));
const at = (path, q = '') => `https://site.test${path}${q}`;

// ---------- alpha_pressure ----------
const subnet = (netuid, emission, extra = {}) => ({ netuid, subnet_name: `sn${netuid}`, estimated_emission_daily: emission, taostats_raw: {}, ...extra });

test('alpha_pressure: net flow over emission decides buying or selling, missing flow is no_data', async () => {
  const { onRequest } = await mod('api/alpha_pressure');
  const store = kv({
    top_subnets: { top_subnets: [subnet(1, 10), subnet(2, 10), subnet(3, 10), subnet(4, 0)] },
    tao_flow: { last_updated: '2026-12-10T00:00:00Z', subnets: {
      1: { net_flow_30d_tao: 600, net_flow_7d_tao: 280, net_flow_1d_tao: 10 },
      2: { net_flow_30d_tao: -300, net_flow_7d_tao: -140 }
    } }
  });
  const r = await onRequest(ctx({ store, url: at('/api/alpha_pressure') }));
  const body = await json(r);
  const by = Object.fromEntries(body.subnets.map(s => [s.netuid, s]));
  assert.equal(by[1].status, 'buying');
  assert.equal(by[1].alpha_pressure_30d, 200);
  assert.equal(by[2].status, 'selling');
  assert.equal(by[2].alpha_pressure_30d, -100);
  assert.equal(by[3].status, 'no_data');
  assert.equal(by[3].alpha_pressure_30d, null);
  assert.equal(by[4], undefined, 'a subnet without emission is left out');
  assert.equal(body.flow_source, 'onchain_pool_delta');
  assert.equal(body.summary.buying, 1);
  assert.equal(body.summary.selling, 1);
  assert.equal(body.summary.no_data, 1);
});

test('alpha_pressure: trend is improving, declining or reversing from the 7d against the 30d rate', async () => {
  const { onRequest } = await mod('api/alpha_pressure');
  const store = kv({
    top_subnets: { top_subnets: [subnet(1, 10), subnet(2, 10), subnet(3, 10), subnet(4, 10)] },
    tao_flow: { subnets: {
      1: { net_flow_30d_tao: 300, net_flow_7d_tao: 140 },   // 20/day vs 10/day
      2: { net_flow_30d_tao: 300, net_flow_7d_tao: 35 },    // 5/day vs 10/day
      3: { net_flow_30d_tao: 300, net_flow_7d_tao: -7 },    // positive month, negative week
      4: { net_flow_30d_tao: 300, net_flow_7d_tao: 70 }     // 10/day vs 10/day
    } }
  });
  const body = await json(await onRequest(ctx({ store, url: at('/api/alpha_pressure') })));
  const trend = Object.fromEntries(body.subnets.map(s => [s.netuid, s.trend]));
  assert.deepEqual(trend, { 1: 'improving', 2: 'declining', 3: 'reversing', 4: 'stable' });
});

test('alpha_pressure: Taostats rao fields are the fallback and are scaled to TAO', async () => {
  const { onRequest } = await mod('api/alpha_pressure');
  const s = subnet(7, 10, { taostats_raw: { net_flow_30_days: '3000000000000', net_flow_7_days: '700000000000', net_flow_1_day: '100000000000', owner: { ss58: '5ABCDEFGHIJKLMNOPQRSTUVWXYZ0123' } } });
  const store = kv({ top_subnets: { top_subnets: [s] }, owner_dump_scores: { subnets: [{ netuid: 7, dump_score: 12, dump_status: 'low', exchanges_used: ['x'] }] } });
  const body = await json(await onRequest(ctx({ store, url: at('/api/alpha_pressure') })));
  const got = body.subnets[0];
  assert.equal(got.net_flow_30d_tao, 3000);
  assert.equal(got.net_flow_1d_tao, 100);
  assert.equal(got.owner_short, '5ABCDE...0123');
  assert.equal(got.owner_dump_score, 12);
  assert.deepEqual(got.owner_exchanges_used, ['x']);
  assert.equal(body.flow_source, 'none');
});

test('alpha_pressure: filter by netuids, sort order and limit; broken side data is ignored', async () => {
  const { onRequest } = await mod('api/alpha_pressure');
  const store = kv({
    top_subnets: { top_subnets: [subnet(1, 5), subnet(2, 50), subnet(3, 20)] },
    owner_dump_scores: '{broken', tao_flow: '{broken'
  });
  const run = async q => (await json(await onRequest(ctx({ store, url: at('/api/alpha_pressure', q) })))).subnets.map(s => s.netuid);
  assert.deepEqual((await run('?netuids=1,3')).sort((a, b) => a - b), [1, 3]);
  assert.deepEqual(await run('?sort=emission'), [2, 3, 1]);
  assert.deepEqual(await run('?sort=emission&limit=2'), [2, 3]);
  assert.equal((await run('?sort=flow')).length, 3);
});

test('alpha_pressure: no subnet data is a 404', async () => {
  const { onRequest } = await mod('api/alpha_pressure');
  const r = await onRequest(ctx({ store: kv(), url: at('/api/alpha_pressure') }));
  assert.equal(r.status, 404);
});

// ---------- alpha_prices ----------
test('alpha_prices: list, sort, top, single subnet and the not-found case', async () => {
  const { onRequest } = await mod('api/alpha_prices');
  const store = kv({ alpha_prices: { _timestamp: 't', _source: 's', total_subnets: 3, subnets: [
    { netuid: 1, pool_liquidity_tao: 5, tao_in_pool: 1 }, { netuid: 2, pool_liquidity_tao: 50, tao_in_pool: 2 }, { netuid: 3, pool_liquidity_tao: 20, tao_in_pool: 9 }
  ] } });
  const get = async q => onRequest(ctx({ store, url: at('/api/alpha_prices', q) }));
  assert.deepEqual((await json(await get(''))).subnets.map(s => s.netuid), [1, 2, 3]);
  assert.deepEqual((await json(await get('?sort=liquidity'))).subnets.map(s => s.netuid), [2, 3, 1]);
  assert.deepEqual((await json(await get('?sort=tao_in&top=2'))).subnets.map(s => s.netuid), [3, 2]);
  assert.equal((await json(await get('?netuid=2'))).pool_liquidity_tao, 50);
  assert.equal((await get('?netuid=99')).status, 404);
  assert.equal((await onRequest(ctx({ store: kv(), url: at('/api/alpha_prices') }))).status, 404);
});

// ---------- ath-atl ----------
test('ath-atl-health: only freshness fields are exposed', async () => {
  const { onRequest } = await mod('api/ath-atl-health');
  const r = await onRequest(ctx({ store: kv({ tao_ath_atl: { updated: 'u', source: 's', ath: 1 } }) }));
  assert.deepEqual(await json(r), { updated: 'u', source: 's', _source: 'kv' });
  assert.equal((await onRequest(ctx({ store: kv() }))).status, 404);
  assert.equal((await onRequest(ctx({ store: kv({ tao_ath_atl: '{nope' }) }))).status, 500);
});

test('ath-atl: cached value wins; live fetch fills an empty cache; stale cache is the fallback', async () => {
  const { onRequest } = await mod('api/ath-atl');
  const real = globalThis.fetch;
  const warn = console.warn; console.warn = () => {};
  try {
    globalThis.fetch = async () => { throw new Error('no network expected'); };
    const hit = await onRequest(ctx({ store: kv({ tao_ath_atl: { ath: 9 } }) }));
    assert.equal((await json(hit))._source, 'kv');

    const market = { market_data: { ath: { usd: 700 }, ath_date: { usd: 'd1' }, atl: { usd: 1 }, atl_date: { usd: 'd2' } } };
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => market });
    const store = kv();
    const live = await json(await onRequest(ctx({ store })));
    assert.equal(live._source, 'coingecko');
    assert.equal(live.ath, 700);
    assert.ok(store.puts.includes('tao_ath_atl'));

    globalThis.fetch = async () => ({ ok: false, status: 429, json: async () => ({}) });
    const malformed = kv({ tao_ath_atl: '{nope' });
    assert.equal((await onRequest(ctx({ store: malformed }))).status, 500);
    assert.equal((await onRequest(ctx({ store: kv() }))).status, 500);

    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ market_data: {} }) });
    assert.equal((await onRequest(ctx({ store: kv() }))).status, 500);
    assert.equal((await onRequest(ctx({ method: 'OPTIONS', store: kv() }))).status, 204);
    assert.equal((await onRequest(ctx())).status, 500);
  } finally { globalThis.fetch = real; console.warn = warn; }
});

test('ath-atl: an equal or newer entry in KV is not overwritten by the live fetch', async () => {
  const { onRequest } = await mod('api/ath-atl');
  const real = globalThis.fetch;
  const warn = console.warn; console.warn = () => {};
  try {
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ market_data: { ath: { usd: 5 }, atl: { usd: 1 } } }) });
    // first read returns nothing (cache miss), the re-read before writing sees a far-future entry
    let reads = 0;
    const store = { async get() { reads += 1; return reads === 1 ? null : JSON.stringify({ updated: '2999-01-01T00:00:00Z' }); }, async put() { throw new Error('must not write'); } };
    const r = await onRequest({ request: new Request(at('/x')), env: { METRICS_KV: store } });
    assert.equal(r.status, 200);
  } finally { globalThis.fetch = real; console.warn = warn; }
});

// ---------- alpha_pressure_history ----------
test('alpha_pressure_history: newest first, limit, netuid filter, empty and error cases', async () => {
  const { onRequest } = await mod('api/alpha_pressure_history');
  const hist = [1, 2, 3].map(n => ({ _timestamp: `t${n}`, entries: [{ id: '8', n }, { id: '9', n }], summary: {} }));
  const store = kv({ alpha_pressure_history: hist });
  const body = await json(await onRequest(ctx({ store, url: at('/api/x', '?limit=2') })));
  assert.deepEqual(body.history.map(h => h._timestamp), ['t3', 't2']);
  const one = await json(await onRequest(ctx({ store, url: at('/api/x', '?netuid=8&limit=1') })));
  assert.deepEqual(one.history[0].entries.map(e => e.id), ['8']);
  assert.deepEqual((await json(await onRequest(ctx({ store: kv(), url: at('/api/x') })))).history, []);
  assert.deepEqual((await json(await onRequest(ctx({ store: kv({ alpha_pressure_history: { not: 'array' } }), url: at('/api/x') })))).history, []);
  assert.equal((await onRequest(ctx({ store: kv({ alpha_pressure_history: '{nope' }), url: at('/api/x') }))).status, 500);
  assert.equal((await onRequest(ctx({ method: 'OPTIONS', store: kv() }))).status, 204);
  assert.equal((await onRequest(ctx())).status, 500);
});

// ---------- price_history ----------
test('price_history: ranges, comparison coins, candles and the 404 cases', async () => {
  const { onRequest } = await mod('api/price_history');
  const data = { _timestamp: 't', _source: 'taostats', data: { 7: [[1, 2]], 30: [[3, 4]] }, ohlcv: { 7: [{ x: 1, o: 1, h: 3, l: 0, c: 2, v: 9 }] }, compare: { eth: { 7: [[1, 5]] } } };
  const get = async q => onRequest(ctx({ store: kv({ price_history: data }), url: at('/api/price_history', q) }));
  assert.deepEqual((await json(await get(''))).prices, [[1, 2]]);
  assert.deepEqual((await json(await get('?range=30'))).prices, [[3, 4]]);
  assert.equal((await json(await get('?range=all'))).data[7][0][1], 2);
  assert.equal((await json(await get('?coin=eth'))).coin, 'eth');
  assert.equal((await get('?coin=sol')).status, 404);
  const candles = await json(await get('?ohlcv=1'));
  assert.deepEqual(candles.volume, [{ x: 1, y: 9 }]);
  assert.equal(candles.prices.length, candles.volume.length, 'a volume bar belongs to every point of the line');
  assert.deepEqual(candles.ohlcv[0], { x: 1, o: 1, h: 3, l: 0, c: 2 });
  assert.equal((await get('?range=999')).status, 404);
  assert.equal((await onRequest(ctx({ store: kv(), url: at('/api/price_history') }))).status, 404);
  assert.equal((await onRequest(ctx({ store: kv({ price_history: '{nope' }), url: at('/api/price_history') }))).status, 500);
  assert.equal((await onRequest(ctx({ method: 'OPTIONS', store: kv() }))).status, 204);
  assert.equal((await onRequest(ctx())).status, 500);
});

// ---------- subnet_predictions ----------
test('subnet_predictions: default and closest date, top_n, compact format and error cases', async () => {
  const { onRequest } = await mod('api/subnet_predictions');
  const raw = { _generated_at: 'g', model_version: 'm', configuration: { c: 1 }, predictions_by_date: [
    { target_date: '2026-12-11', days_ahead: 1, confidence: 'high', predictions: [{ netuid: 1 }, { netuid: 2 }, { netuid: 3 }], top_5_contenders: [], data_quality: 'q', market_insights: 'i' },
    { target_date: '2026-12-20', days_ahead: 10, confidence: 'low', predictions: [{ netuid: 9 }], top_5_contenders: [] }
  ] };
  const get = async (q, store = kv({ subnet_predictions: raw })) => onRequest(ctx({ store, url: at('/api/subnet_predictions', q) }));
  const def = await json(await get(''));
  assert.equal(def.target_date, '2026-12-11');
  assert.equal(def.data_quality, 'q');
  assert.equal((await json(await get('?target_date=2026-12-19'))).target_date, '2026-12-20');
  assert.equal((await json(await get('?top_n=2'))).predictions.length, 2);
  const compact = await json(await get('?format=compact'));
  assert.equal(compact.data_quality, undefined);
  assert.equal((await get('', kv())).status, 404);
  assert.equal((await get('?target_date=2026-12-19', kv({ subnet_predictions: { predictions_by_date: [] } }))).status, 404);
  assert.equal((await get('', kv({ subnet_predictions: new Error('x') }))).status, 500);
  assert.equal((await onRequest(ctx({ method: 'POST', store: kv() }))).status, 405);
  assert.equal((await onRequest(ctx({ method: 'OPTIONS', store: kv() }))).status, 204);
  assert.equal((await onRequest(ctx())).status, 500);
});

// ---------- decentralization ----------
for (const [file, key, emptyStatus] of [['decentralization', 'decentralization_score', 404], ['decentralization_history', 'decentralization_history', 404], ['decentralization_exp_history', 'decentralization_exp_history', 200]]) {
  test(`${file}: KV passthrough, empty case and errors`, async () => {
    const { onRequest } = await mod(`api/${file}`);
    assert.equal((await json(await onRequest(ctx({ store: kv({ [key]: { score: 7 } }) })))).score, 7);
    assert.equal((await onRequest(ctx({ store: kv() }))).status, emptyStatus);
    assert.equal((await onRequest(ctx({ store: kv({ [key]: new Error('x') }) }))).status, 500);
    assert.equal((await onRequest(ctx())).status, 500);
  });
  test(`${file}: answers the CORS preflight`, async () => {
    const { onRequest } = await mod(`api/${file}`);
    const res = await onRequest(ctx({ method: 'OPTIONS', store: kv() }));
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
    assert.match(res.headers.get('Access-Control-Allow-Methods'), /OPTIONS/);
  });
}

// ---------- R2 histories ----------
const r2 = files => ({ async get(key) { return key in files ? { json: async () => files[key] } : null; } });
const keyFor = (prefix, date) => `${prefix}/${date.slice(0, 4)}/${date.slice(5, 7)}/${date.slice(8, 10)}.json`;

test('decentralization_r2_history: date range, field mapping, sort and missing days', async () => {
  const { onRequest } = await mod('api/decentralization_r2_history');
  const bucket = r2({
    [keyFor('decentralization', '2026-12-02')]: { date: '2026-12-02', score: 60, rating: 'ok', wallet_analysis: { wallet_score: 1 }, validator_analysis: { validator_score: 2, nakamoto_coefficient: 3 }, subnet_analysis: { subnet_score: 4, nakamoto_coefficient: 5 } },
    [keyFor('decentralization', '2026-12-01')]: { score: 50 }
  });
  const r = await onRequest(ctx({ env: { METRICS_R2: bucket }, url: at('/api/x', '?start_date=2026-12-01&end_date=2026-12-03') }));
  const body = await json(r);
  assert.deepEqual(body.entries.map(e => e.date), ['2026-12-01', '2026-12-02']);
  assert.equal(body.entries[1].validator_nakamoto, 3);
  assert.deepEqual(body.stats, { requested: 3, fetched: 2, missing: 1 });
  const byDays = await json(await onRequest(ctx({ env: { METRICS_R2: bucket }, url: at('/api/x', '?days=2') })));
  assert.equal(byDays.stats.requested, 2);
  assert.equal((await onRequest(ctx())).status, 500);
  assert.equal((await onRequest(ctx({ method: 'OPTIONS' }))).status, 200);
});

test('decentralization_exp_r2_history: maps tds, eds and hybrid', async () => {
  const { onRequest } = await mod('api/decentralization_exp_r2_history');
  const bucket = r2({ [keyFor('decentralization_exp', '2026-12-01')]: { date: '2026-12-01', tds: 1, eds: 2, hybrid: 3 } });
  const body = await json(await onRequest(ctx({ env: { METRICS_R2: bucket }, url: at('/api/x', '?start_date=2026-12-01&end_date=2026-12-01') })));
  assert.deepEqual([body.entries[0].tds, body.entries[0].eds, body.entries[0].hybrid], [1, 2, 3]);
  assert.equal((await onRequest(ctx())).status, 500);
  assert.equal((await onRequest(ctx({ method: 'OPTIONS' }))).status, 200);
});

// ---------- network ----------
test('network: block height is taken live when newer, KV values pass through, issuance time is never refreshed', async () => {
  const { onRequest } = await mod('api/network');
  const real = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ result: { number: '0x64' } }) });
    const store = kv({ metrics: { blockHeight: 50, validators: 3, subnets: 4, emission: '1,000', last_issuance_ts: 123, circulatingSupply: 9e6, _source: 'kv-x' } });
    const body = await json(await onRequest(ctx({ store })));
    assert.equal(body.blockHeight, 100);
    assert.equal(body.last_issuance_ts, 123);
    assert.equal(body.emission_7d, 1000);
    assert.equal(body.supplyUsed, 'circulating');
    assert.equal(body._source, 'kv-x');
    assert.deepEqual(body.halvingThresholds.slice(0, 3), [10500000, 15750000, 18375000]);

    globalThis.fetch = async () => { throw new Error('rpc down'); };
    const old = await json(await onRequest(ctx({ store: kv({ metrics: { blockHeight: 50 } }) })));
    assert.equal(old.blockHeight, 50);
    assert.equal(old.last_issuance_ts, null);
    assert.equal(old.supplyUsed, 'total');

    const none = await json(await onRequest(ctx()));
    assert.equal(none._source, 'kv-cache');
    assert.equal(none.emission, null, 'no invented emission');
    assert.equal(none.emission_7d, null);

    globalThis.fetch = async () => ({ ok: false, json: async () => ({ error: { message: 'x' } }) });
    const fallback = await json(await onRequest(ctx({ store: kv({ metrics: new Error('x') }) })));
    assert.equal(fallback._fallback, true);
    assert.equal((await onRequest(ctx({ method: 'OPTIONS' }))).status, 200);
  } finally { globalThis.fetch = real; }
});

// ---------- price proxy ----------
test('px proxy: only allow-listed hosts, paths and parameters pass', async () => {
  const { onRequestGet } = await mod('api/px/[[path]]');
  const realFetch = globalThis.fetch;
  const hadCaches = 'caches' in globalThis;
  const store = new Map();
  const calls = [];
  globalThis.caches = { default: { async match(k) { return store.get(k.url); }, async put(k, v) { store.set(k.url, v); } } };
  globalThis.fetch = async url => { calls.push(String(url)); return new Response('{"ok":1}', { status: 200 }); };
  const run = (path, q = '') => onRequestGet({ params: { path }, request: new Request(at('/api/px/x', q)), waitUntil(p) { return p; } });
  try {
    assert.equal((await run(['evil', 'x'])).status, 404);
    assert.equal((await run(['binance', 'ticker', '24hr'])).status, 404);
    assert.equal((await run(['coingecko', 'simple', 'price'], '?ids=bittensor&other=1')).status, 200);
    assert.equal(calls[0], 'https://api.coingecko.com/api/v3/simple/price?ids=bittensor', 'unknown parameters are dropped');
    assert.equal((await run(['coingecko', 'simple', 'price'], '?ids=../../etc')).status, 400);
    assert.equal((await run(['coingecko', 'coins', 'bittensor'])).status, 200);
    assert.equal(calls.length, 2);
    await run(['coingecko', 'coins', 'bittensor']);
    assert.equal(calls.length, 2, 'second call is answered from the cache');
    globalThis.fetch = async () => { throw new Error('down'); };
    assert.equal((await run(['coingecko', 'simple', 'price'], '?ids=other')).status, 502);
    assert.equal((await onRequestGet({ params: {}, request: new Request(at('/x')), waitUntil() {} })).status, 404);
  } finally {
    globalThis.fetch = realFetch;
    if (!hadCaches) delete globalThis.caches;
  }
});

// ---------- subnet pages ----------
const topRaw = { last_updated: '2026-12-10T12:00:00+00:00', all_subnets: [{ netuid: 64, subnet_name: 'Chutes', estimated_emission_daily: 300, emission_share_percent: 4, neurons: 10, validators: 2 }] };

test('subnet pages: detail, index and sitemap render from KV; bad ids and missing data are handled', async () => {
  const realCaches = globalThis.caches;
  delete globalThis.caches;
  try {
    const detail = await mod('subnet/[netuid]');
    const index = await mod('subnet/index');
    const sitemap = await mod('sitemap-subnets.xml');
    const store = kv({ top_subnets: topRaw });
    const call = (fn, params = {}, s = store) => fn({ request: new Request(at('/subnet/64')), env: { METRICS_KV: s }, params, waitUntil() {} });

    const ok = await call(detail.onRequestGet, { netuid: '64' });
    assert.equal(ok.status, 200);
    assert.match(await ok.text(), /Chutes/);
    assert.equal((await call(detail.onRequestGet, { netuid: '9999' })).status, 404);
    assert.equal((await call(detail.onRequestGet, { netuid: 'abc' })).status, 404);
    assert.equal((await call(detail.onRequestGet, { netuid: '64' }, kv())).status, 404);

    assert.equal((await call(index.onRequestGet)).status, 200);
    assert.equal((await call(index.onRequestGet, {}, kv())).status, 503);

    const sm = await call(sitemap.onRequestGet);
    assert.match(sm.headers.get('Content-Type'), /xml/);
    assert.match(await sm.text(), /\/subnet\/64/);
    const emptyMap = await sitemap.onRequestGet({ env: {} });
    assert.equal(emptyMap.status, 200);
  } finally { if (realCaches) globalThis.caches = realCaches; }
});

test('subnet pages: the edge cache serves a finished page and stores a fresh one', async () => {
  const { cached, read } = await mod('_shared/page');
  const realCaches = globalThis.caches;
  const store = new Map();
  const stored = [];
  globalThis.caches = { default: { async match(k) { return store.get(k.url); }, async put(k, v) { store.set(k.url, v); stored.push(k.url); } } };
  try {
    let builds = 0;
    const c = { request: new Request(at('/subnet/1')), waitUntil() {} };
    const first = await cached(c, async () => { builds += 1; return new Response('page', { status: 200 }); });
    assert.equal(await first.text(), 'page');
    const second = await cached(c, async () => { builds += 1; return new Response('other', { status: 200 }); });
    assert.equal(await second.text(), 'page');
    assert.equal(builds, 1);
    await cached({ request: new Request(at('/subnet/2')), waitUntil() {} }, async () => new Response('x', { status: 404 }));
    assert.equal(stored.length, 1, 'only 200 answers are cached');
  } finally { if (realCaches) globalThis.caches = realCaches; else delete globalThis.caches; }
  assert.equal(await read({}, 'top_subnets'), null);
  assert.deepEqual(await read({ METRICS_KV: kv({ top_subnets: [1] }) }, 'top_subnets'), [1]);
});
