// The TAO price between two runs of the stored Taostats data: read from the wTAO/USDC pool on Ethereum (Uniswap v3),
// with the time of the block, and the euro reference rate of the ECB. Both free and without a key.
const POOL = '0xf763Bb342eB3d23C02ccB86312422fe0c1c17E94'; // token0 wTAO (9 decimals), token1 USDC (6 decimals)
const NODE = 'https://ethereum-rpc.publicnode.com'; // free, no key; its terms allow showing the data to visitors
const ECB = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
const SLOT0 = '0x3850c7bd';
const DAY = 86400000;
const KEEP = 15 * 60000; // how old a block may be when the node turns the next request down

/** Price and block time from the answers to slot0() and the latest block, or null. */
export function poolPrice(answers) {
  const by = id => (Array.isArray(answers) ? answers : []).find(a => a.id === id)?.result;
  const slot = by(1);
  const time = Number(by(2)?.timestamp) * 1000;
  if (!/^0x[0-9a-f]{64}/i.test(slot || '') || !(time > 0)) return null;
  const root = Number(BigInt(slot.slice(0, 66))) / 2 ** 96;
  const price = root * root * 1000;
  return price > 0 ? { price: Math.round(price * 100) / 100, time } : null;
}

/** Change in percent against the stored price a day before, or null when none lies within half an hour. */
export function dayChange(price, time, series) {
  const near = (series || []).reduce((a, p) => (!a || Math.abs(p[0] - time + DAY) < Math.abs(a[0] - time + DAY) ? p : a), null);
  return near && near[1] > 0 && Math.abs(near[0] - time + DAY) <= DAY / 48 ? (price / near[1] - 1) * 100 : null;
}

/** Dollars per euro and the day of the rate, or null. */
export function ecbRate(xml) {
  const day = /time=['"](\d{4}-\d\d-\d\d)['"]/.exec(xml)?.[1];
  const rate = Number(/currency=['"]USD['"]\s+rate=['"]([\d.]+)['"]/.exec(xml)?.[1]);
  return day && rate > 0 ? { rate, day } : null;
}

async function load(url, read, init = {}) {
  try {
    const res = await fetch(url, { ...init, signal: globalThis.AbortSignal.timeout(5000) });
    if (!res.ok) console.warn(`live_price: ${new URL(url).hostname} answered ${res.status}`);
    return res.ok ? await read(res) : null;
  } catch { return null; }
}

function fromChain() {
  const body = JSON.stringify([
    { jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: POOL, data: SLOT0 }, 'latest'] },
    { jsonrpc: '2.0', id: 2, method: 'eth_getBlockByNumber', params: ['latest', false] }
  ]);
  return load(NODE, async r => poolPrice(await r.json()), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
}

export async function onRequestGet(context) {
  const cache = globalThis.caches?.default;
  const key = new Request('https://live-price.cache/v3');
  const lastKey = new Request('https://live-price.cache/last-block');
  const hit = await cache?.match(key);
  if (hit) return hit;

  const [fresh, eur, stored] = await Promise.all([
    fromChain(),
    load(ECB, async r => ecbRate(await r.text())),
    context.env?.METRICS_KV?.get('price_history', 'json').catch(() => null)
  ]);
  // The free node turns down about every second request. The last block read then still counts, with its own time.
  const last = fresh ? null : await (await cache?.match(lastKey))?.json();
  const chain = fresh ?? (last && Date.now() - last.time < KEEP ? last : null);
  const body = {
    price: chain?.price ?? null,
    change24h: chain ? dayChange(chain.price, chain.time, stored?.data?.['3']) : null,
    last_updated: chain ? new Date(chain.time).toISOString() : null,
    _source: 'Uniswap (wTAO)',
    usd_per_eur: eur?.rate ?? null,
    eur_day: eur?.day ?? null
  };
  const res = new Response(JSON.stringify(body), {
    status: chain || eur ? 200 : 502,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${fresh ? 60 : 15}` }
  });
  if (cache && fresh) context.waitUntil(cache.put(lastKey, new Response(JSON.stringify(fresh), { headers: { 'Cache-Control': `public, max-age=${KEEP / 1000}` } })));
  if (cache && res.ok) context.waitUntil(cache.put(key, res.clone()));
  return res;
}
