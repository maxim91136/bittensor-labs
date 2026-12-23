import { cached, html, langOf, messagePage, read } from '../_shared/page.js';
import { renderIndex } from '../_shared/subnetPage.js';

export async function onRequestGet(context) {
  return cached(context, async () => {
    const lang = langOf(context.request.url);
    const [raw, history, prices] = await Promise.all(['top_subnets', 'top_subnets_history', 'alpha_prices'].map(k => read(context.env, k)));
    if (!raw) return html(lang === 'de' ? messagePage(lang, 'Gerade keine Daten', 'Die Liste kommt wieder, sobald Daten da sind.') : messagePage(lang, 'No data right now', 'The list returns as soon as there is data.'), 503, 'no-store');
    return html(renderIndex(raw, history, prices, lang));
  });
}
