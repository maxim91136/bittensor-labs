import { cached, html, langOf, messagePage, read } from '../_shared/page.js';
import { renderHalving } from '../_shared/halvingPage.js';

export async function onRequestGet(context) {
  return cached(context, async () => {
    const lang = langOf(context.request.url);
    const page = renderHalving(await read(context.env, 'metrics'), lang);
    return page ? html(page) : html(lang === 'de' ? messagePage(lang, 'Gerade keine Daten', 'Ohne gemessene Emission gibt es kein Datum.') : messagePage(lang, 'No data right now', 'Without measured emission there is no date.'), 503, 'no-store');
  });
}
