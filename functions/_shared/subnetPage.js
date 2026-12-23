// Subnet pages: the list (/subnet/) and one profile per subnet (/subnet/<netuid>), English and German.
// Pure functions, no network: the handlers pass in the stored data.
// Rules: every value comes from the stored data; a missing value reads "no data", never an estimate.
// Each time shown is the time of the stored data, never the time of the request.
import { SITE, esc, num, href, formats, shell, daily, timeChart, sparkline, intro } from './page.js';
import { snapshotAgo } from './history.js';

/**
 * The ranked list of subnets from the stored top_subnets payload (all subnets when present).
 * The root network (0) is not a subnet with emission of its own and stays out. A subnet without
 * emission is listed at the end with rank null: a shared zero is not a ranking.
 */
export function rankedList(raw, names = null) {
  const list = Array.isArray(raw?.all_subnets) && raw.all_subnets.length ? raw.all_subnets : (Array.isArray(raw?.top_subnets) ? raw.top_subnets : []);
  return list
    .map(s => ({ netuid: num(s?.netuid), s }))
    .filter(x => x.netuid !== null && x.netuid !== 0)
    .sort((a, b) => (num(b.s.estimated_emission_daily) ?? 0) - (num(a.s.estimated_emission_daily) ?? 0) || a.netuid - b.netuid)
    .map((x, i) => ({
      netuid: x.netuid,
      rank: (num(x.s.estimated_emission_daily) ?? 0) > 0 ? i + 1 : null,
      name: String([x.s.taostats_name, x.s.subnet_name, names?.[x.netuid]].find(known) || `SN${x.netuid}`),
      daily: num(x.s.estimated_emission_daily),
      share: num(x.s.emission_share_percent),
      neurons: num(x.s.neurons),
      validators: num(x.s.validators)
    }));
}

const known = name => Boolean(name) && !/^unknown$/i.test(name);

/** Names from the on-chain prices ({netuid: name}); they fill in where the ranking has none. */
export const namesOf = prices => Object.fromEntries((prices?.subnets || []).filter(s => known(s?.name)).map(s => [s.netuid, s.name]));

const entryOf = (snap, netuid) => snap?.entries?.find(e => String(e.id) === String(netuid)) ?? null;
/** A rank counts only with emission behind it. */
const rankOf = e => (e && num(e.value) !== 0 ? num(e.rank) : null);

/** Rank about one week ago from the history. Null if no snapshot is close enough. */
export function rankWeekAgo(history, netuid, nowIso) {
  const now = Date.parse(nowIso);
  if (!Number.isFinite(now)) return null;
  const snap = snapshotAgo(history, 7, now);
  const rank = rankOf(entryOf(snap, netuid));
  return rank === null ? null : { rank, at: snap._timestamp };
}

/** What the stored history says about one subnet, one value per day. */
export function profile(days, netuid) {
  const series = days.map(d => ({ t: d.t, e: entryOf(d, netuid) }));
  const first = series.findIndex(s => s.e);
  if (first < 0) return null;
  const own = series.slice(first).map(({ t, e }) => ({ t, value: e ? num(e.value) : null, rank: rankOf(e), name: e?.name ? String(e.name) : null }));
  const ranked = own.filter(d => d.rank !== null);
  const names = [];
  for (const d of own) if (d.name && names[names.length - 1]?.name !== d.name) names.push({ name: d.name, since: d.t });
  const top = (list, better) => list.reduce((a, b) => (a === null || better(b, a) ? b : a), null);
  return {
    own,
    since: own[0].t,
    late: first > 0,
    best: top(ranked, (a, b) => a.rank < b.rank),
    peak: top(own.filter(d => d.value !== null), (a, b) => a.value > b.value),
    topTen: ranked.filter(d => d.rank <= 10).length,
    led: ranked.filter(d => d.rank === 1).length,
    names
  };
}

const move = (f, m, lang) => {
  if (m === 0) return lang === 'de' ? 'unverändert' : 'unchanged';
  const word = m > 0 ? (lang === 'de' ? 'Plätze hoch' : 'up') : (lang === 'de' ? 'Plätze runter' : 'down');
  return `<span class="${m > 0 ? 'up' : 'down'}">${lang === 'de' ? `${Math.abs(m)} ${Math.abs(m) === 1 ? word.replace('Plätze', 'Platz') : word}` : `${word} ${Math.abs(m)}`}</span>`;
};

/** `extra`: { prices, flow, owner }, the stored payloads as they are; each may be missing. */
export function renderSubnet(raw, history, netuid, extra = {}, lang = 'en') {
  const { prices = null, flow = null, owner = null } = extra;
  const f = formats(lang);
  const de = lang === 'de';
  const list = rankedList(raw, namesOf(prices));
  const at = list.findIndex(x => x.netuid === netuid);
  if (at < 0) return null;
  const s = list[at];
  const ranked = list.filter(x => x.rank !== null).length;
  const stamp = typeof raw?.last_updated === 'string' ? raw.last_updated : null;
  const prev = stamp ? rankWeekAgo(history, netuid, stamp) : null;
  const days = daily(history);
  const p = profile(days, netuid);
  const price = prices?.subnets?.find(x => x?.netuid === netuid) ?? {};
  const fl = flow?.subnets?.[String(netuid)] ?? {};
  const own = owner?.subnets?.find(x => x?.netuid === netuid) ?? {};
  const net30 = num(fl.net_flow_30d_tao);

  const lead = s.rank === null
    ? (de ? 'Bekommt zurzeit keine Emission und hat deshalb keinen Rang.' : 'No emission at the moment, therefore no rank.')
    : (de ? `Rang <strong>#${s.rank}</strong> von ${ranked} Subnets mit Emission. Pro Tag gehen geschätzt <strong>${f.tao(s.daily)}</strong> hierher, das sind ${f.pct(s.share)} der gesamten Emission.`
      : `Rank <strong>#${s.rank}</strong> of ${ranked} subnets with emission. An estimated <strong>${f.tao(s.daily)}</strong> per day goes here, ${f.pct(s.share)} of the whole emission.`);

  const week = prev === null ? f.none : `#${prev.rank}<small>${f.day(prev.at)}${s.rank === null ? '' : `, ${de ? 'seitdem' : 'since then'} ${move(f, prev.rank - s.rank, lang)}`}</small>`;
  const facts = [
    [de ? 'Rang vor einer Woche' : 'Rank a week ago', week],
    [de ? 'Bester Rang' : 'Best rank', p?.best ? `#${p.best.rank}<small>${f.day(p.best.t)}</small>` : f.none],
    [de ? 'Tage in den Top 10' : 'Days in the top 10', p ? `${f.n(p.topTen)}<small>${de ? `von ${f.n(p.own.length)} Tagen mit Daten` : `of ${f.n(p.own.length)} days on record`}</small>` : f.none],
    [de ? 'Höchste Emission' : 'Highest emission', p?.peak ? `${f.tao(p.peak.value, 1)}<small>${de ? 'pro Tag' : 'per day'}, ${f.day(p.peak.t)}</small>` : f.none],
    [de ? 'Alpha-Preis' : 'Alpha price', num(price.alpha_price) === null ? f.none : f.tao(num(price.alpha_price), 4)],
    [de ? 'Marktkapitalisierung' : 'Market cap', num(price.market_cap_tao) === null ? f.none : `${f.compact(num(price.market_cap_tao))}\u00a0τ`],
    [de ? 'TAO im Pool' : 'TAO in the pool', num(price.tao_in_pool) === null ? f.none : `${f.compact(num(price.tao_in_pool))}\u00a0τ`],
    [de ? 'TAO-Fluss, 30 Tage' : 'TAO flow, 30 days', net30 === null ? f.none : `<span class="${net30 < 0 ? 'down' : 'up'}">${f.signed(net30)} τ</span><small>${net30 < 0 ? (de ? 'mehr raus als rein' : 'more out than in') : (de ? 'mehr rein als raus' : 'more in than out')}</small>`],
    ['Owner Sell Ratio', num(own.dump_score_30d) === null ? f.none : `${f.pct(num(own.dump_score_30d), 0)}<small>${de ? 'Abfluss ÷ Anteil des Owners, 30 Tage' : 'owner outflow ÷ owner take, 30 days'}</small>`],
    [de ? 'Neuronen' : 'Neurons', f.n(s.neurons)],
    [de ? 'Validatoren' : 'Validators', f.n(s.validators)]
  ];
  if (p?.led) facts.splice(3, 0, [de ? 'Tage auf Platz 1' : 'Days in first place', f.n(p.led)]);
  else facts.push([de ? 'In den Daten seit' : 'On record since', p ? `${f.day(p.since)}${p.late ? '' : `<small>${de ? 'Beginn der Aufzeichnung' : 'start of the record'}</small>`}` : f.none]);

  const dayText = (t, year) => f.day(t, year);
  const span = p ? `${f.day(p.since)} – ${f.day(p.own[p.own.length - 1].t)}` : '';
  const charts = p ? timeChart({ points: p.own.map(d => [d.t, d.value]), title: de ? 'Emission pro Tag' : 'Emission per day', sub: `τ, ${span}`, format: v => f.n(v, v !== 0 && v < 10 ? 1 : 0), dayText, cls: 'o' })
    + timeChart({ points: p.own.map(d => [d.t, d.rank]), title: de ? 'Rang' : 'Rank', sub: de ? 'oben ist besser' : 'higher is better', format: v => `#${Math.round(v)}`, dayText, invert: true, width: 420, height: 320 }) : '';
  const weekly = p ? p.own.filter((_, i, a) => (a.length - 1 - i) % 7 === 0).reverse() : [];
  const table = weekly.length > 1 ? `<details><summary>${de ? 'Werte als Tabelle (wöchentlich)' : 'Values as a table (weekly)'}</summary><div class="scroll"><table class="left"><thead><tr><th>${de ? 'Tag' : 'Day'}</th><th>${de ? 'Rang' : 'Rank'}</th><th>${de ? 'Emission pro Tag' : 'Emission per day'}</th></tr></thead><tbody>${weekly.map(d => `<tr><td>${f.day(d.t)}</td><td>${d.rank === null ? '–' : `#${d.rank}`}</td><td>${f.tao(d.value)}</td></tr>`).join('')}</tbody></table></div></details>` : '';
  const renamed = p && p.names.length > 1 ? `<p class="note">${de ? 'Dieser Platz trug vorher andere Namen' : 'This slot had other names before'}: ${p.names.slice(0, -1).map(n => `${esc(n.name)} (${de ? 'ab' : 'from'} ${f.day(n.since)})`).join(', ')}. ${de ? 'Die Kurven zeigen den Platz, nicht das Team.' : 'The charts show the slot, not the team.'}</p>` : '';

  const near = (x, text) => (x && x.rank !== null && s.rank !== null ? `<a href="${href(lang, `/subnet/${x.netuid}`)}"><small>${text}</small>SN${x.netuid} ${esc(x.name)}</a>` : '');
  const title = `${s.name} (SN${s.netuid}): ${de ? 'Emission, Rang und Verlauf' : 'emission, rank and history'} | Bittensor-Labs`;
  const description = de
    ? `Bittensor-Subnet ${s.netuid} (${s.name}): ${s.rank === null ? 'zurzeit ohne Emission' : `Rang #${s.rank} von ${ranked}, ${f.tao(s.daily)} pro Tag`}. Stand ${f.day(stamp)}.`
    : `Bittensor subnet ${s.netuid} (${s.name}): ${s.rank === null ? 'no emission at the moment' : `rank #${s.rank} of ${ranked}, ${f.tao(s.daily)} per day`}. As of ${f.day(stamp)}.`;
  const path = `/subnet/${s.netuid}`;
  const body = `<p class="kicker"><a href="${href(lang, '/subnet/')}">${de ? 'Alle Subnets' : 'All subnets'}</a> · Subnet ${s.netuid}</p>
<h1>${esc(s.name)}</h1>
<p class="lead">${lead}</p>
${charts ? `<section class="golden" aria-label="${de ? 'Verlauf' : 'History'}">${charts}</section>${table}${renamed}` : `<p class="note">${de ? 'Noch kein Verlauf vorhanden.' : 'No history yet.'}</p>`}
<section><h2>${de ? 'Kennzahlen' : 'Key figures'}</h2><dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></section>
<section class="steps" aria-label="${de ? 'Nachbarn in der Rangliste' : 'Neighbours in the ranking'}">${near(list[at - 1], de ? '← Ein Platz davor' : '← One place ahead')}${near(list[at + 1], de ? 'Ein Platz dahinter →' : 'One place behind →')}</section>
<section>${intro(lang)}<p class="note">${de ? 'Stand der Rangliste' : 'Ranking as of'} ${f.time(stamp)}; ${de ? 'Preise' : 'prices'} ${f.time(prices?._timestamp)}; ${de ? 'TAO-Fluss' : 'TAO flow'} ${f.time(flow?.last_updated)}; ${de ? 'Owner-Daten' : 'owner data'} ${f.time(owner?._timestamp)}. ${de ? 'Die Emission ist eine Schätzung aus dem Anteil, den Taostats meldet. Alle Angaben beschreiben Daten und sind keine Empfehlung.' : 'Emission is an estimate derived from the share reported by Taostats. All figures describe data and are no recommendation.'}</p></section>`;
  const jsonld = { '@context': 'https://schema.org', '@type': 'Dataset', name: title.split(' | ')[0], description, url: SITE + href(lang, path), inLanguage: lang, dateModified: stamp ?? undefined, license: 'https://creativecommons.org/licenses/by/4.0/', creator: { '@type': 'Organization', name: 'Dreier Labs', url: 'https://dreierlabs.com/' } };
  return shell({ lang, path, title, description, body, jsonld });
}

export function renderIndex(raw, history = null, prices = null, lang = 'en') {
  const f = formats(lang);
  const de = lang === 'de';
  const list = rankedList(raw, namesOf(prices));
  const ranked = list.filter(x => x.rank !== null).length;
  const stamp = typeof raw?.last_updated === 'string' ? raw.last_updated : null;
  const days = daily(history).map(d => new Map(d.entries.map(e => [String(e.id), e])));
  const every = Math.max(1, Math.floor(days.length / 45));
  const thin = days.filter((_, i) => (days.length - 1 - i) % every === 0);
  const before = new Map((snapshotAgo(history, 7, Date.parse(stamp))?.entries || []).map(e => [String(e.id), rankOf(e)]));
  const price = new Map((prices?.subnets || []).map(s => [s.netuid, num(s.alpha_price)]));
  const rows = list.map(x => {
    const was = before.get(String(x.netuid)) ?? null;
    const m = was !== null && x.rank !== null ? was - x.rank : null;
    const cost = price.get(x.netuid) ?? null;
    return `<tr><td>${x.rank ?? '–'}</td><td><a href="${href(lang, `/subnet/${x.netuid}`)}"><small>SN${x.netuid}</small>${esc(x.name)}</a></td><td>${m === null ? '–' : m === 0 ? '0' : `<span class="${m > 0 ? 'up' : 'down'}">${m > 0 ? '▲' : '▼'} ${Math.abs(m)}</span>`}</td><td>${f.tao(x.daily)}</td><td class="opt">${f.pct(x.share)}</td><td class="opt">${cost === null ? '–' : f.tao(cost, 4)}</td><td class="opt">${sparkline(thin.map(d => num(d.get(String(x.netuid))?.value)))}</td></tr>`;
  }).join('\n');
  const body = `<h1>${de ? 'Alle Subnets auf einen Blick' : 'Every subnet at a glance'}</h1>
<p class="lead">${de ? `${list.length} Subnets, ${ranked} davon mit Emission, geordnet nach geschätzter Emission pro Tag. Jeder Name führt zum Profil mit Verlauf.` : `${list.length} subnets, ${ranked} of them with emission, ranked by estimated daily emission. Every name leads to a profile with its history.`}</p>
${intro(lang)}
<input class="search" type="search" data-filter="#subnets" placeholder="${de ? 'Name oder Nummer suchen' : 'Search name or number'}" aria-label="${de ? 'Subnet suchen' : 'Search subnets'}">
<div class="card scroll"><table id="subnets"><thead><tr><th>#</th><th>Subnet</th><th>7\u00a0${de ? 'Tage' : 'days'}</th><th>${de ? 'Emission/Tag' : 'Emission/day'}</th><th class="opt">${de ? 'Anteil' : 'Share'}</th><th class="opt">${de ? 'Alpha-Preis' : 'Alpha price'}</th><th class="opt">${de ? 'Verlauf' : 'History'}</th></tr></thead><tbody>
${rows}
</tbody></table></div>
<p class="note">${de ? 'Stand' : 'Data as of'} ${f.time(stamp)}. ${de ? 'Verlauf: Emission pro Tag seit Beginn der Aufzeichnung, jede Linie mit eigenem Maßstab.' : 'History: emission per day since the start of the record, each line on its own scale.'}</p>`;
  return shell({ lang, path: '/subnet/', title: de ? 'Alle Bittensor-Subnets nach Emission | Bittensor-Labs' : 'All Bittensor subnets ranked by emission | Bittensor-Labs', description: de ? `Alle ${list.length} Bittensor-Subnets nach geschätzter täglicher Emission, mit Verlauf und Profil.` : `All ${list.length} Bittensor subnets ranked by estimated daily emission, each with history and profile.`, body });
}

export function renderSitemap(raw) {
  const paths = ['/subnet/', '/race/', '/halving/', ...rankedList(raw).map(x => `/subnet/${x.netuid}`)];
  const urls = paths.flatMap(p => [`${SITE}${p}`, `${SITE}/de${p}`]);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`;
}
