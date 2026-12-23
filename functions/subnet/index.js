import { renderIndex, notFoundPage, PAGE_HEADERS } from '../_shared/subnetPage.js';
import { cached, loadTop, loadNames } from './_data.js';

export async function onRequestGet(context) {
  return cached(context, async () => {
    const raw = await loadTop(context.env);
    if (!raw) return new Response(notFoundPage(), { status: 503, headers: { ...PAGE_HEADERS, 'Cache-Control': 'no-store' } });
    return new Response(renderIndex(raw, await loadNames(context.env)), { status: 200, headers: PAGE_HEADERS });
  });
}
