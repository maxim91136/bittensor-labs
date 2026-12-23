// Stand-in price: the wTAO/USDC pool on Ethereum and the ECB rate, each allowed to fail on its own.
import test from 'node:test';
import assert from 'node:assert';
import { onRequestGet, poolPrice, dayChange, ecbRate } from '../functions/api/live_price.js';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const slot = price => '0x' + BigInt(Math.round(Math.sqrt(price / 1000) * 2 ** 96)).toString(16).padStart(64, '0') + '0'.repeat(384);
const chain = price => [{ id: 2, result: { timestamp: '0x' + (NOW / 1000).toString(16) } }, { id: 1, result: slot(price) }];
const XML = `<Cube time='2026-12-22'><Cube currency='USD' rate='1.0690'/><Cube currency='JPY' rate='160.1'/></Cube>`;

test('poolPrice: price and block time, null for errors', () => {
  assert.deepEqual(poolPrice(chain(163.67)), { price: 163.67, time: NOW });
  assert.equal(poolPrice([{ id: 1, error: {} }, chain(1)[0]]), null);
  assert.equal(poolPrice([chain(1)[0], { id: 1, result: slot(0) }]), null);
  assert.equal(poolPrice({ error: 'rate limit' }), null);
});

test('dayChange: against the value a day before, a gap stays a gap', () => {
  assert.equal(dayChange(110, NOW, [[NOW - 86400000 + 60000, 100], [NOW - 1000, 5]]).toFixed(1), '10.0');
  assert.equal(dayChange(110, NOW, [[NOW - 80000000, 100]]), null);
  assert.equal(dayChange(110, NOW, undefined), null);
});

test('ecbRate: rate and day, null for anything else', () => {
  assert.deepEqual(ecbRate(XML), { rate: 1.069, day: '2026-12-22' });
  assert.equal(ecbRate('<html>'), null);
});

test('live_price: one source may fail, both failing is an error, a full answer is cached', async () => {
  const real = globalThis.fetch;
  const warn = console.warn;
  console.warn = () => {};
  delete globalThis.caches;
  const run = async (node, ecb) => {
    globalThis.fetch = async url => { const v = String(url).includes('publicnode') ? node : ecb; if (!v) throw new Error('down'); return v === 429 ? new Response('', { status: 429 }) : new Response(v); };
    const r = await onRequestGet({ env: { METRICS_KV: { get: async () => ({ data: { 3: [[NOW - 86400000, 100]] } }) } }, waitUntil() {} });
    return [r.status, await r.json()];
  };
  try {
    const node = JSON.stringify(chain(150));
    const [ok, both] = await run(node, XML);
    assert.deepEqual([ok, both.price, both.change24h, both.last_updated, both.usd_per_eur], [200, 150, 50, '2026-12-23T12:00:00.000Z', 1.069]);
    const [, only] = await run(429, XML);
    assert.deepEqual([only.price, only.last_updated, only.usd_per_eur], [null, null, 1.069]);
    assert.equal((await run(null, null))[0], 502);
    const store = new Map();
    globalThis.caches = { default: { match: async k => store.get(k.url)?.clone(), put: async (k, v) => { store.set(k.url, v); } } };
    await run(node, XML);
    assert.deepEqual((await run(null, null))[1], both, 'answered from the cache');
    const now = Date.now;
    const later = async ms => { Date.now = () => NOW + ms; store.delete('https://live-price.cache/v3'); return (await run(429, XML))[1]; };
    try {
      const kept = await later(10 * 60000);
      assert.deepEqual([kept.price, kept.last_updated], [150, both.last_updated], 'the last block counts with its own time');
      assert.equal((await later(16 * 60000)).price, null, 'but not for longer than a quarter of an hour');
    } finally { Date.now = now; }
  } finally { globalThis.fetch = real; console.warn = warn; delete globalThis.caches; }
});
