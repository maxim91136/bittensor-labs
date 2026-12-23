import { renderSitemap } from './_shared/subnetPage.js';
import { read } from './_shared/page.js';

export async function onRequestGet(context) {
  const raw = await read(context.env, 'top_subnets');
  return new Response(renderSitemap(raw || {}), { status: 200, headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
