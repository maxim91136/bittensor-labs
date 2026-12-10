// Shared helpers for the Pages Functions tests: a fake request context with a fake METRICS_KV.
export function kv(values = {}) {
  const calls = [];
  const puts = [];
  return {
    calls,
    puts,
    values,
    async get(key, type) {
      calls.push(key);
      const v = values[key];
      if (v instanceof Error) throw v;
      if (v === undefined || v === null) return null;
      const s = typeof v === 'string' ? v : JSON.stringify(v);
      const wantsJson = type === 'json' || (type && type.type === 'json');
      return wantsJson ? JSON.parse(s) : s;
    },
    async put(key, value) { values[key] = value; puts.push(key); },
    async list() { return { keys: [] }; }
  };
}

export function ctx({ method = 'GET', url = 'https://site.test/api/x', store, env = {}, params = {}, body, headers = {} } = {}) {
  const init = { method, headers };
  if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    request: new Request(url, init),
    env: store === undefined ? { ...env } : { METRICS_KV: store, ...env },
    params,
    waitUntil() {}
  };
}

export async function json(res) {
  return JSON.parse(await res.text());
}
