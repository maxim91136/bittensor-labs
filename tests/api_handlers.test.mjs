// Behaviour shared by the simple Pages Functions that read one KV key: CORS preflight, missing binding,
// read errors, empty and filled keys. The expected status for an empty key is part of each endpoint's contract.
import test from 'node:test';
import assert from 'node:assert';
import { kv, ctx, json } from './helpers/ctx.mjs';

// file -> [KV key, status when the key is empty]
const SIMPLE = {
  block_time: ['block_time', 404],
  cmc: ['cmc_data', 404],
  dex: ['dex_data', 404],
  distribution: ['distribution', 404],
  fear_and_greed_index: ['fear_and_greed_index', 404],
  github_activity: ['github_activity', 404],
  staking_apy: ['staking_apy', 404],
  taostats: ['taostats_latest', 404],
  taostats_aggregates: ['taostats_aggregates', 404],
  top_subnets: ['top_subnets', 404],
  top_validators: ['top_validators', 404],
  top_wallets: ['top_wallets', 404]
};

for (const [file, [key, emptyStatus]] of Object.entries(SIMPLE)) {
  const { onRequest } = await import(`../functions/api/${file}.js`);

  test(`${file}: preflight answers 204 with CORS headers`, async () => {
    const r = await onRequest(ctx({ method: 'OPTIONS', store: kv() }));
    assert.equal(r.status, 204);
    assert.equal(r.headers.get('Access-Control-Allow-Origin'), '*');
  });

  test(`${file}: missing KV binding is a 500 JSON error`, async () => {
    const r = await onRequest(ctx());
    assert.equal(r.status, 500);
    assert.match(r.headers.get('Content-Type'), /application\/json/);
    assert.ok((await json(r)).error);
  });

  test(`${file}: read error is a 500 JSON error`, async () => {
    const r = await onRequest(ctx({ store: kv({ [key]: new Error('boom') }) }));
    assert.equal(r.status, 500);
    assert.ok((await json(r)).error);
  });

  test(`${file}: empty key answers ${emptyStatus}`, async () => {
    const r = await onRequest(ctx({ store: kv() }));
    assert.equal(r.status, emptyStatus);
  });

  test(`${file}: stored data is passed through and read from "${key}"`, async () => {
    const store = kv({ [key]: { marker: 42 } });
    const r = await onRequest(ctx({ store }));
    assert.equal(r.status, 200);
    assert.equal((await json(r)).marker, 42);
    assert.ok(store.calls.includes(key), `expected a read of ${key}, got ${store.calls}`);
  });
}

// ---------- dex (query types) ----------
test('dex: preflight, missing KV, empty, the three views, the full document and bad JSON', async () => {
  const { onRequest } = await import('../functions/api/dex.js');
  const data = { pairs: [{ a: 1 }], pair_count: 1, total_volume_24h: 12, recent_trades: [{ t: 1 }], _timestamp: 'T' };
  const store = kv({ dex_data: JSON.stringify(data) });
  const get = type => onRequest(ctx({ url: `https://site.test/api/dex${type ? `?type=${type}` : ''}`, store }));
  assert.equal((await onRequest(ctx({ method: 'OPTIONS' }))).status, 204);
  assert.equal((await onRequest(ctx())).status, 500);
  assert.equal((await onRequest(ctx({ store: kv() }))).status, 404);
  assert.deepEqual(await json(await get('pairs')), { pairs: [{ a: 1 }], pair_count: 1, _timestamp: 'T' });
  assert.deepEqual(await json(await get('volume')), { total_volume_24h: 12, pair_count: 1, _timestamp: 'T' });
  assert.deepEqual(await json(await get('trades')), [{ t: 1 }]);
  assert.deepEqual(await json(await get()), data);
  const noTrades = await onRequest(ctx({ url: 'https://site.test/api/dex?type=trades', store: kv({ dex_data: JSON.stringify({}) }) }));
  assert.equal(noTrades.status, 404);
  const empty = await onRequest(ctx({ url: 'https://site.test/api/dex?type=pairs', store: kv({ dex_data: JSON.stringify({}) }) }));
  assert.deepEqual(await json(empty), { pairs: [], pair_count: 0 });
  assert.equal((await onRequest(ctx({ store: kv({ dex_data: '{bad' }) }))).status, 500);
});
