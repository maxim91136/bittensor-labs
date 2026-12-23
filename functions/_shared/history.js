// One handler for all *_history endpoints (validators, wallets, subnets, market cap).
//
// Query parameters:
//   ?limit=N         only the last N snapshots (default: all)
//   ?latest=1        only the most recent snapshot
//   ?ago=1d,7d       for each age the snapshot closest to it, counted back from the newest one.
//                    The snapshots arrive irregularly (every 3 to 21 hours), so ages are matched
//                    by time, never by position. Too far off (see tolerance) = null, no substitute.
//   ?ago=…&peaks=1   additionally the best rank of every entry over the whole history

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const MAX_AGES = 6;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, max-age=300, s-maxage=600'
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: CORS });
const time = snap => Date.parse(snap?._timestamp);

/** Allowed distance for an age of n days: 6 h for a day, 1 day for a week and more. */
export const tolerance = days => Math.max(6 * HOUR, Math.min(DAY, days * DAY / 7));

/**
 * The subnet emissions stored before this day are no measurements: from August to 12 November 2026
 * the source repeated the same 20 shares day after day, from 13 to 27 November it delivered only zeros.
 */
const SINCE = { top_subnets_history: Date.parse('2026-11-13T00:00:00Z') };

/** Snapshots that hold a real reading: not from a frozen period, and with at least one value above zero. */
export const measured = (history, key) => (Array.isArray(history) ? history : [])
  .filter(snap => Array.isArray(snap?.entries) && !(time(snap) < SINCE[key]) && snap.entries.some(e => e?.value === undefined || Number(e.value) > 0));

/** The snapshot closest to `days` before `from` (ms); null if none is within the tolerance. */
export function snapshotAgo(history, days, from) {
  let best = null;
  for (const snap of Array.isArray(history) ? history : []) {
    const off = Math.abs(time(snap) - (from - days * DAY));
    if (off <= tolerance(days) && (best === null || off < best.off)) best = { off, snap };
  }
  return best?.snap ?? null;
}

/** Best (lowest) rank of every id over the whole history; a rank without a value behind it does not count. */
export function peakRanks(history) {
  const peaks = {};
  for (const snap of history) {
    for (const e of snap?.entries || []) {
      if (e?.rank && Number(e.value ?? 1) > 0 && (!peaks[e.id] || e.rank < peaks[e.id])) peaks[e.id] = e.rank;
    }
  }
  return peaks;
}

/** "1d,7d" -> [1, 7]; anything else is dropped. */
export function parseAges(text) {
  return String(text || '').split(',').map(a => /^(\d{1,3})d$/.exec(a.trim())).filter(Boolean)
    .map(m => Number(m[1])).filter(n => n > 0).slice(0, MAX_AGES);
}

export function historyEndpoint(key, label) {
  return async function onRequest({ request, env }) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
    const KV = env?.METRICS_KV;
    if (!KV) return json({ error: 'KV not bound' }, 500);

    try {
      const raw = await KV.get(key);
      if (!raw) return json({ error: `No ${label} history found`, _source: key, _status: 'empty', history: [] });

      let history;
      try {
        history = JSON.parse(raw);
      } catch {
        return json({ error: 'Invalid history data' }, 500);
      }
      if (!Array.isArray(history)) history = [history];

      const params = new URL(request.url).searchParams;
      if (params.get('latest') === '1' && history.length > 0) {
        return json({ _source: key, _count: 1, snapshot: history[history.length - 1] });
      }

      const ages = parseAges(params.get('ago'));
      if (ages.length) {
        history = measured(history, key);
        const newest = Math.max(...history.map(time).filter(Number.isFinite));
        const body = {
          _source: key,
          _count: history.length,
          newest: Number.isFinite(newest) ? new Date(newest).toISOString() : null,
          ago: Object.fromEntries(ages.map(d => [`${d}d`, snapshotAgo(history, d, newest)]))
        };
        if (params.get('peaks') === '1') body.peaks = peakRanks(history);
        return json(body);
      }

      const limit = parseInt(params.get('limit') || '0', 10);
      if (limit > 0 && limit < history.length) history = history.slice(-limit);
      return json({ _source: key, _count: history.length, history });
    } catch (e) {
      return json({ error: `Failed to fetch ${label} history`, details: e.message }, 500);
    }
  };
}
