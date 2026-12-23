import { cached, html, langOf, messagePage, read } from '../_shared/page.js';
import { renderRace } from '../_shared/racePage.js';

export async function onRequestGet(context) {
  return cached(context, async () => {
    const lang = langOf(context.request.url);
    const page = renderRace(await read(context.env, 'top_subnets_history'), lang);
    return page ? html(page) : html(lang === 'de' ? messagePage(lang, 'Noch kein Rennen', 'Dafür braucht es mindestens zwei Tage mit Daten.') : messagePage(lang, 'No race yet', 'It needs at least two days of data.'), 503, 'no-store');
  });
}
