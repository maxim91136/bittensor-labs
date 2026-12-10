// The three chunked history endpoints (one KV key per UTC day plus a legacy key) and the four snapshot-list endpoints.
import test from 'node:test';
import assert from 'node:assert';
import { kv, ctx, json } from './helpers/ctx.mjs';

const day = (offset = 0) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - offset);
  return d.toISOString().slice(0, 10);
};

const CHUNKED = [
  { file: 'taostats_history', prefix: 'taostats_history', stamp: '_timestamp', a: { _timestamp: '2026-12-01T10:00:00Z', v: 1 }, b: { _timestamp: '2026-12-01T11:00:00Z', v: 2 } },
  { file: 'network-history', prefix: 'network_history', stamp: '_timestamp', a: { _timestamp: '2026-12-01T10:00:00Z', v: 1 }, b: { _timestamp: '2026-12-01T11:00:00Z', v: 2 } },
  { file: 'issuance_history', prefix: 'issuance_history', stamp: 'ts', a: { ts: 1000, v: 1 }, b: { ts: 2000, v: 2 } }
];

for (const c of CHUNKED) {
  const { onRequest } = await import(`../functions/api/${c.file}.js`);
  const get = (store, q = '') => onRequest(ctx({ store, url: `https://site.test/api/x${q}` }));

  test(`${c.file}: preflight and missing KV`, async () => {
    assert.equal((await onRequest(ctx({ method: 'OPTIONS', store: kv() }))).status, 204);
    assert.equal((await onRequest(ctx())).status, 500);
  });

  test(`${c.file}: no data at all is a 404`, async () => {
    const r = await get(kv());
    assert.equal(r.status, 404);
    assert.equal((await json(r))._status, 'empty');
  });

  test(`${c.file}: legacy key is used when no day chunk exists`, async () => {
    const r = await get(kv({ [c.prefix]: [c.a] }));
    assert.equal(r.status, 200);
    assert.deepEqual(await json(r), [c.a]);
  });

  test(`${c.file}: day chunks are merged, de-duplicated and sorted; limit keeps the newest`, async () => {
    const store = kv({ [`${c.prefix}_${day(0)}`]: [c.b, c.a], [`${c.prefix}_${day(1)}`]: [c.a] });
    assert.deepEqual(await json(await get(store)), [c.a, c.b]);
    assert.deepEqual(await json(await get(store, '?limit=1')), [c.b]);
  });

  test(`${c.file}: malformed chunk is ignored, a single object counts as one entry`, async () => {
    const store = kv({ [`${c.prefix}_${day(0)}`]: '{not json', [`${c.prefix}_${day(1)}`]: c.a });
    assert.deepEqual(await json(await get(store)), [c.a]);
  });

  test(`${c.file}: read error is a 500`, async () => {
    const r = await get(kv({ [c.prefix]: new Error('boom'), [`${c.prefix}_${day(0)}`]: new Error('boom') }));
    assert.equal(r.status, 500);
  });

  test(`${c.file}: POST stores into today's chunk and the legacy key, skipping duplicates`, async () => {
    const store = kv();
    const r = await onRequest(ctx({ method: 'POST', store, body: [c.b, c.a] }));
    assert.equal(r.status, 200);
    assert.ok(store.puts.includes(`${c.prefix}_${day(0)}`));
    assert.ok(store.puts.includes(c.prefix));
    assert.deepEqual(JSON.parse(store.values[`${c.prefix}_${day(0)}`]), [c.a, c.b]);
    await onRequest(ctx({ method: 'POST', store, body: c.a }));
    assert.equal(JSON.parse(store.values[`${c.prefix}_${day(0)}`]).length, 2);
  });

  test(`${c.file}: POST fills a missing timestamp`, async () => {
    const store = kv();
    await onRequest(ctx({ method: 'POST', store, body: { x: 1 } }));
    const stored = JSON.parse(store.values[`${c.prefix}_${day(0)}`]);
    assert.equal(stored.length, 1);
    assert.ok(stored[0][c.stamp]);
  });

  test(`${c.file}: POST keeps only the newest entries up to the chunk limit`, async () => {
    const store = kv();
    const mk = n => ({ [c.stamp]: c.stamp === 'ts' ? n : `2026-12-01T10:0${n}:00Z`, n });
    await onRequest(ctx({ method: 'POST', store, env: { CHUNK_MAX_ENTRIES: '2' }, body: [mk(1), mk(2), mk(3)] }));
    assert.deepEqual(JSON.parse(store.values[`${c.prefix}_${day(0)}`]).map(e => e.n), [2, 3]);
  });

  test(`${c.file}: POST with a write token needs the right header`, async () => {
    const env = { WRITE_TOKEN: 'secret' };
    const bad = await onRequest(ctx({ method: 'POST', store: kv(), env, body: [c.a] }));
    assert.equal(bad.status, 401);
    const wrong = await onRequest(ctx({ method: 'POST', store: kv(), env, body: [c.a], headers: { 'X-WRITE-TOKEN': 'nope' } }));
    assert.equal(wrong.status, 401);
    const store = kv();
    const ok = await onRequest(ctx({ method: 'POST', store, env, body: [c.a], headers: { 'X-WRITE-TOKEN': 'secret' } }));
    assert.equal(ok.status, 200);
  });

  test(`${c.file}: POST with invalid JSON is a 400, other methods a 405`, async () => {
    assert.equal((await onRequest(ctx({ method: 'POST', store: kv(), body: '{nope' }))).status, 400);
    assert.equal((await onRequest(ctx({ method: 'DELETE', store: kv() }))).status, 405);
  });
}

// ----- snapshot lists: ?limit=N, ?latest=1 -----
for (const [file, key] of [['mcap_history', 'mcap_history'], ['top_subnets_history', 'top_subnets_history'], ['top_validators_history', 'top_validators_history'], ['top_wallets_history', 'top_wallets_history']]) {
  const { onRequest } = await import(`../functions/api/${file}.js`);
  const snaps = [{ n: 1 }, { n: 2 }, { n: 3 }];
  const get = (store, q = '') => onRequest(ctx({ store, url: `https://site.test/api/x${q}` }));

  test(`${file}: guards (preflight, method, KV binding)`, async () => {
    assert.equal((await onRequest(ctx({ method: 'OPTIONS', store: kv() }))).status, 204);
    assert.equal((await onRequest(ctx({ method: 'POST', store: kv() }))).status, 405);
    assert.equal((await onRequest(ctx())).status, 500);
  });

  test(`${file}: empty history is an empty list, not an error`, async () => {
    const r = await get(kv());
    assert.equal(r.status, 200);
    assert.deepEqual((await json(r)).history, []);
  });

  test(`${file}: full list, limit and latest`, async () => {
    const store = kv({ [key]: snaps });
    const all = await json(await get(store));
    assert.equal(all._count, 3);
    assert.equal((await json(await get(store, '?limit=2'))).history[0].n, 2);
    assert.equal((await json(await get(store, '?latest=1'))).snapshot.n, 3);
  });

  test(`${file}: a single object is wrapped, broken JSON and read errors are 500`, async () => {
    assert.equal((await json(await get(kv({ [key]: { n: 9 } })))).history[0].n, 9);
    assert.equal((await get(kv({ [key]: '{nope' }))).status, 500);
    assert.equal((await get(kv({ [key]: new Error('boom') }))).status, 500);
  });
}
