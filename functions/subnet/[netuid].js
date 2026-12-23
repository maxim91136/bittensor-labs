import { cached, html, langOf, messagePage, read } from '../_shared/page.js';
import { renderSubnet } from '../_shared/subnetPage.js';

export async function onRequestGet(context) {
  return cached(context, async () => {
    const lang = langOf(context.request.url);
    const id = /^\d{1,4}$/.test(context.params.netuid) ? Number(context.params.netuid) : null;
    const raw = id === null ? null : await read(context.env, 'top_subnets');
    if (raw) {
      const [history, prices, flow, owner] = await Promise.all(['top_subnets_history', 'alpha_prices', 'tao_flow', 'owner_dump_scores'].map(k => read(context.env, k)));
      const page = renderSubnet(raw, history, id, { prices, flow, owner }, lang);
      if (page) return html(page);
    }
    return html(lang === 'de' ? messagePage(lang, 'Subnet nicht gefunden', 'Diese Nummer kommt in den aktuellen Daten nicht vor.') : messagePage(lang, 'Subnet not found', 'This number is not in the current data.'), 404, 'public, max-age=60');
  });
}
