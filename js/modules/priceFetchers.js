// ===== Price Fetchers Module (ES6) =====
// All price-related API fetch functions

import { API_BASE, COINGECKO_API } from './config.js';
import { normalizeRange, getCachedPrice, setCachedPrice } from './utils.js';
import { fetchTaostats, fetchTaostatsAggregates, fetchT } from './api.js';

// Module-level state
const STORED_PRICE_MAX_AGE = 15 * 60 * 1000;
let _eurUsdRate = null;

/**
 * Get cached EUR/USD rate
 * @returns {number|null}
 */
export function getEurUsdRate() {
  return _eurUsdRate;
}

/**
 * Set EUR/USD rate (for use by external code)
 * @param {number} rate
 */
export function setEurUsdRate(rate) {
  _eurUsdRate = rate;
}

/**
 * Fetch current TAO price: Taostats → live wTAO price → CoinGecko.
 * Taostats values are stored; once they are older than a quarter of an hour, the live wTAO price replaces them.
 * @returns {Promise<{price: number|null, change24h: number|null, volume_24h: number|null, last_updated: string|null, _source: string}>}
 */
export async function fetchTaoPrice() {
  const taostats = await fetchTaostats();

  // Try to get price_24h_pct from our aggregates as fallback
  let aggregatesPriceChange = null;
  try {
    const aggregates = await fetchTaostatsAggregates();
    if (aggregates?.price_24h_pct != null) {
      aggregatesPriceChange = aggregates.price_24h_pct;
    }
  } catch (e) {
    // ignore
  }

  const age = Date.now() - Date.parse(taostats?.last_updated);
  if (!(age < STORED_PRICE_MAX_AGE)) {
    const live = await fetchLivePrice();
    if (live?.price) return { ...live, volume_24h: taostats?.volume_24h ?? null };
  }

  if (taostats && taostats.price) {
    return {
      price: taostats.price,
      change24h: taostats.percent_change_24h ?? aggregatesPriceChange ?? null,
      last_updated: taostats.last_updated ?? null,
      volume_24h: taostats.volume_24h ?? null,
      _source: 'taostats'
    };
  }

  // Last fallback: CoinGecko
  const url = `${COINGECKO_API}/simple/price?ids=bittensor&vs_currencies=usd&include_24hr_change=true`;
  try {
    const res = await fetchT(url);
    const data = await res.json();
    return {
      price: data.bittensor?.usd ?? null,
      change24h: data.bittensor?.usd_24h_change ?? null,
      last_updated: null,
      _source: 'coingecko'
    };
  } catch (err) {
    return { price: null, change24h: null, last_updated: null, _source: 'error' };
  }
}

/**
 * Fetch TAO price history
 * @param {string} range - Time range ('1', '3', '7', '30', '60', '90', 'max')
 * @param {Object} options - Options
 * @param {boolean} options.needsOHLCV - Whether OHLCV data is needed (candlestick/volume mode)
 * @returns {Promise<{prices: Array, ohlcv: Array|null, volume: Array|null, source: string}|null>}
 */
export async function fetchPriceHistory(range = '7', options = {}) {
  const { needsOHLCV = false } = options;
  const key = normalizeRange(range);

  // Use different cache key for OHLCV mode
  const cacheKey = needsOHLCV ? `${key}_ohlcv` : key;

  const cached = getCachedPrice?.(cacheKey);
  if (cached) return cached;

  // Our own stored history (Taostats). Max: everything stored, at least the last year.
  for (const stored of key === 'max' ? ['max', '365'] : [key]) {
    try {
      const res = await fetchT(`${API_BASE}/price_history?range=${stored}${needsOHLCV ? '&ohlcv=1' : ''}`, { cache: 'no-store' });
      const data = res.ok ? await res.json() : null;
      if (data?.prices?.length) {
        const result = { prices: data.prices, ohlcv: data.ohlcv || null, volume: data.volume || null, source: 'taostats' };
        setCachedPrice?.(cacheKey, result);
        return result;
      }
    } catch (e) {
      if (window._debug) console.debug('Stored price history failed:', e);
    }
  }

  const days = key === 'max' ? 365 : parseInt(key, 10);
  // Fallback to CoinGecko (limited to 365 days on free tier)
  if (days && days > 0) {
    const cgDays = Math.min(days, 365); // CoinGecko free tier limit
    const interval = cgDays <= 7 ? '' : '&interval=daily';
    const endpoint = `${COINGECKO_API}/coins/bittensor/market_chart?vs_currency=usd&days=${cgDays}${interval}`;
    try {
      const res = await fetchT(endpoint, { cache: 'no-store' });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data?.prices?.length) return null;
      if (window._debug) console.debug(`Price history from CoinGecko (${key}):`, data.prices.length, 'points');
      const result = { prices: data.prices, ohlcv: null, volume: null, source: 'coingecko' };
      setCachedPrice?.(cacheKey, result);
      return result;
    } catch { return null; }
  }

  return null;
}

/**
 * Comparison coin for the chart: our own stored series (Coin Metrics), else CoinGecko; null if unavailable.
 * @param {string} coin - btc, eth or sol
 * @param {string} slug - name of the coin at CoinGecko
 */
async function fetchCompare(coin, slug, range) {
  const key = normalizeRange(range);
  const cacheKey = `${coin}_${key}`;
  const cached = getCachedPrice?.(cacheKey);
  if (cached) return cached;
  const days = key === 'max' ? 365 : (parseInt(key, 10) || 7);
  const urls = (key === 'max' ? ['max', '365'] : [key]).map(k => `${API_BASE}/price_history?range=${k}&coin=${coin}`);
  urls.push(`${COINGECKO_API}/coins/${slug}/market_chart?vs_currency=usd&days=${Math.min(days, 365)}${days <= 7 ? '' : '&interval=daily'}`);
  for (const url of urls) {
    try {
      const res = await fetchT(url, { cache: 'no-store' }, 6000);
      const data = res.ok ? await res.json() : null;
      if (data?.prices?.length) {
        setCachedPrice?.(cacheKey, data.prices);
        return data.prices;
      }
    } catch (e) {
      if (window._debug) console.debug(`${coin} history failed:`, e);
    }
  }
  return null;
}

export const fetchBtcPriceHistory = (range = '7') => fetchCompare('btc', 'bitcoin', range);
export const fetchEthPriceHistory = (range = '7') => fetchCompare('eth', 'ethereum', range);
export const fetchSolPriceHistory = (range = '7') => fetchCompare('sol', 'solana', range);

/** wTAO price (Uniswap pool, from the chain) and the euro reference rate (ECB) from our own API; null if unavailable. */
async function fetchLivePrice() {
  try {
    const res = await fetchT(`${API_BASE}/live_price`);
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

/**
 * Euro reference rate of the ECB (dollars per euro)
 * @returns {Promise<number|null>}
 */
export async function fetchEurUsdRate() {
  if (_eurUsdRate) return _eurUsdRate;
  const live = await fetchLivePrice();
  if (live?.usd_per_eur) return (_eurUsdRate = live.usd_per_eur);
  // No rate: prices stay in dollars and are labelled as such. The next call tries again.
  return null;
}

/**
 * Fetch circulating supply from Taostats or CoinGecko
 * @returns {Promise<number|null>}
 */
export async function fetchCirculatingSupply() {
  const taostats = await fetchTaostats();
  if (taostats && taostats.circulating_supply) {
    window._circSupplySource = taostats._source || 'taostats';
    return taostats.circulating_supply;
  }
  try {
    const res = await fetchT(`${COINGECKO_API}/coins/bittensor`);
    const data = await res.json();
    window._circSupplySource = 'coingecko';
    return data.market_data?.circulating_supply ?? null;
  } catch (err) {
    window._circSupplySource = 'fallback';
    return null;
  }
}
