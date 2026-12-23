import { renderSubnet, notFoundPage, PAGE_HEADERS } from '../_shared/subnetPage.js';
import { cached, loadTop, loadHistory, loadNames } from './_data.js';

export async function onRequestGet(context) {
  return cached(context, async () => {
    const id = /^\d{1,4}$/.test(context.params.netuid) ? Number(context.params.netuid) : null;
    const raw = id === null ? null : await loadTop(context.env);
    const html = raw ? renderSubnet(raw, await loadHistory(context.env), id, await loadNames(context.env)) : null;
    if (!html) return new Response(notFoundPage(), { status: 404, headers: { ...PAGE_HEADERS, 'Cache-Control': 'public, max-age=60' } });
    return new Response(html, { status: 200, headers: PAGE_HEADERS });
  });
}
