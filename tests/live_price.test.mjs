// Stand-in price: deepest wTAO pool and the ECB rate, each allowed to fail on its own.
import test from 'node:test';
import assert from 'node:assert';
import { onRequestGet, dexPrice, ecbRate } from '../functions/api/live_price.js';

const WTAO = { address: '0x77e06c9eccf2e797fd462a92b6d7642ef85b0a44' };
const pool = (priceUsd, usd, baseToken = WTAO) => ({ baseToken, priceUsd, liquidity: { usd }, priceChange: { h24: -2.1 } });
const XML = `<Cube time='2026-12-22'><Cube currency='USD' rate='1.0690'/><Cube currency='JPY' rate='160.1'/></Cube>`;

test('dexPrice: deepest pool of wTAO; thin pools and other tokens do not count', () => {
  assert.deepEqual(dexPrice({ pairs: [pool('150', 3e5), pool('163.7', 2e6), pool('1', 9e9, { address: '0x1' })] }), { price: 163.7, change24h: -2.1 });
  assert.equal(dexPrice({ pairs: [pool('150', 1000)] }), null);
  assert.equal(dexPrice(null), null);
});

test('ecbRate: rate and day, null for anything else', () => {
  assert.deepEqual(ecbRate(XML), { rate: 1.069, day: '2026-12-22' });
  assert.equal(ecbRate('<html>'), null);
});

test('live_price: one source may fail, both failing is an error', async () => {
  const real = globalThis.fetch;
  delete globalThis.caches;
  const run = async (dex, ecb) => {
    globalThis.fetch = async url => { const v = String(url).includes('dexscreener') ? dex : ecb; if (!v) throw new Error('down'); return new Response(v); };
    const r = await onRequestGet({ waitUntil() {} });
    return [r.status, await r.json()];
  };
  try {
    const dex = JSON.stringify({ pairs: [pool('163.7', 2e6)] });
    const [ok, both] = await run(dex, XML);
    assert.deepEqual([ok, both.price, both.usd_per_eur, both.eur_day], [200, 163.7, 1.069, '2026-12-22']);
    const [, only] = await run(null, XML);
    assert.deepEqual([only.price, only.last_updated, only.usd_per_eur], [null, null, 1.069]);
    assert.equal((await run(null, null))[0], 502);
    const store = new Map();
    globalThis.caches = { default: { match: async k => store.get(k.url)?.clone(), put: async (k, v) => { store.set(k.url, v); } } };
    const [, first] = await run(dex, XML);
    assert.deepEqual((await run(null, null))[1], first, 'answered from the cache');
    store.delete('https://live-price.cache/v1');
    const [, last] = await run(null, XML);
    assert.deepEqual([last.price, last.last_updated], [163.7, first.last_updated], 'the last price keeps its own time');
  } finally { globalThis.fetch = real; delete globalThis.caches; }
});
