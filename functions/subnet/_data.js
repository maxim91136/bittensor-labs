// Reads the stored payloads for the subnet pages. The edge cache keeps the finished page for 10 minutes.
export async function cached(context, build) {
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(new URL(context.request.url).toString(), { method: 'GET' });
  if (cache) { const hit = await cache.match(key); if (hit) return hit; }
  const res = await build();
  if (cache && res.status === 200) context.waitUntil(cache.put(key, res.clone()));
  return res;
}

export async function loadTop(env) {
  if (!env?.METRICS_KV) return null;
  return env.METRICS_KV.get('top_subnets', { type: 'json' });
}

export async function loadHistory(env) {
  try { return await env.METRICS_KV.get('top_subnets_history', { type: 'json' }); } catch { return null; }
}

/** Names from the on-chain prices ({netuid: name}); they fill in where the ranking has no name yet. */
export async function loadNames(env) {
  try {
    const p = await env.METRICS_KV.get('alpha_prices', { type: 'json' });
    return Object.fromEntries((p?.subnets || []).filter(s => s?.name).map(s => [s.netuid, s.name]));
  } catch { return null; }
}
