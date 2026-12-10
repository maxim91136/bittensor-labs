import { renderSitemap } from './_shared/subnetPage.js';
import { loadTop } from './subnet/_data.js';

export async function onRequestGet(context) {
  const raw = await loadTop(context.env);
  return new Response(renderSitemap(raw || {}), { status: 200, headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
