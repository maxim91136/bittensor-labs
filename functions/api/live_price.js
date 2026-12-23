// The TAO price while the exchange feed is refused: wTAO on its deepest pool (DexScreener), and the
// euro reference rate of the ECB. Both free and without a key. Only the few numbers shown are passed on.
const WTAO = '0x77E06c9eCCf2E797fd462A92B6D7642EF85b0A44';
const DEX = `https://api.dexscreener.com/latest/dex/tokens/${WTAO}`;
const ECB = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
const MIN_LIQUIDITY = 250000; // US dollars; a thinner pool is no price for the whole market

/** The deepest pool that sells wTAO, or null. */
export function dexPrice(data) {
  const pools = (data?.pairs || []).filter(p => p.baseToken?.address?.toLowerCase() === WTAO.toLowerCase()
    && Number(p.priceUsd) > 0 && Number(p.liquidity?.usd) >= MIN_LIQUIDITY);
  if (!pools.length) return null;
  const pool = pools.reduce((a, b) => (b.liquidity.usd > a.liquidity.usd ? b : a));
  return { price: Number(pool.priceUsd), change24h: Number.isFinite(pool.priceChange?.h24) ? pool.priceChange.h24 : null };
}

/** Dollars per euro and the day of the rate, or null. */
export function ecbRate(xml) {
  const day = /time=['"](\d{4}-\d\d-\d\d)['"]/.exec(xml)?.[1];
  const rate = Number(/currency=['"]USD['"]\s+rate=['"]([\d.]+)['"]/.exec(xml)?.[1]);
  return day && rate > 0 ? { rate, day } : null;
}

async function load(url, read) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'bittensor-labs' }, signal: globalThis.AbortSignal.timeout(8000) });
    if (!res.ok) console.warn(`live_price: ${new URL(url).hostname} answered ${res.status}`);
    return res.ok ? await read(res) : null;
  } catch { return null; }
}

export async function onRequestGet(context) {
  const cache = globalThis.caches?.default;
  const key = new Request('https://live-price.cache/v1');
  const lastKey = new Request('https://live-price.cache/last');
  const hit = await cache?.match(key);
  if (hit) return hit;

  const [now, eur] = await Promise.all([
    load(DEX, async r => dexPrice(await r.json())),
    load(ECB, async r => ecbRate(await r.text()))
  ]);
  // DexScreener reports the price at the time of the request. When it stays silent for a moment,
  // the last answer counts for up to ten minutes, with its own time.
  const fresh = now && { ...now, last_updated: new Date().toISOString() };
  const dex = fresh ?? await (await cache?.match(lastKey))?.json() ?? null;
  const body = {
    price: dex?.price ?? null,
    change24h: dex?.change24h ?? null,
    last_updated: dex?.last_updated ?? null,
    _source: 'DexScreener (wTAO)',
    usd_per_eur: eur?.rate ?? null,
    eur_day: eur?.day ?? null
  };
  const res = new Response(JSON.stringify(body), {
    status: dex || eur ? 200 : 502,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' }
  });
  if (cache && fresh) context.waitUntil(cache.put(lastKey, new Response(JSON.stringify(fresh), { headers: { 'Cache-Control': 'public, max-age=600' } })));
  if (cache && fresh && eur) context.waitUntil(cache.put(key, res.clone()));
  return res;
}
