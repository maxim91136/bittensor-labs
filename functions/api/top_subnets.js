export async function onRequest(context) {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': '*',
    'Content-Type': 'application/json; charset=utf-8'
  };
  if (context.request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  const KV = context.env?.METRICS_KV;
  if (!KV) {
    return new Response(JSON.stringify({ error: 'KV not bound' }), { status: 500, headers: cors });
  }

  try {
    const raw = await KV.get('top_subnets', { type: 'json' });
    if (!raw) {
      return new Response(JSON.stringify({ error: 'No top_subnets data found', _status: 'empty' }), { status: 404, headers: cors });
    }
    return new Response(JSON.stringify(raw), { status: 200, headers: { ...cors, 'Cache-Control': 'public, max-age=300' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: 'Failed to fetch top_subnets', details: e.message }), { status: 500, headers: cors });
  }
}
