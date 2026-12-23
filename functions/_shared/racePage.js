// The race: the top subnets by daily emission, day by day over the stored history.
// Pure functions, no network. The page is complete without its script: it then shows the last day.
import { esc, num, href, formats, shell, daily, intro } from './page.js';

export const LANES = 10;
const KEEP = 20;      // a few more than shown, so that a bar entering the top 10 comes from somewhere
const COLOURS = 6;    // validated palette; further leaders keep the neutral bar

/** Compact race data: days [[t, [[id, value], …]]], names per id with the day they start, reigns of the leaders. */
export function raceData(history) {
  const names = {};
  const days = daily(history).map(({ t, entries }, i) => {
    const top = entries.map(e => [String(e?.id), num(e?.value), e?.name]).filter(([id, v]) => v > 0 && id !== '0').sort((a, b) => b[1] - a[1]).slice(0, KEEP);
    for (const [id, , name] of top) {
      const known = (names[id] ??= []);
      const text = String(name || `SN${id}`);
      if (known[known.length - 1]?.[1] !== text) known.push([i, text]);
    }
    return [t, top.map(([id, v]) => [id, Math.round(v * 100) / 100])];
  }).filter(d => d[1].length);
  const reigns = [];
  days.forEach(([, top], i) => {
    const id = top[0][0];
    const run = reigns[reigns.length - 1];
    if (run?.id === id) run.to = i; else reigns.push({ id, from: i, to: i });
  });
  const leaders = [...new Set(reigns.map(r => r.id))];
  return { days, names, reigns, leaders };
}

export const nameAt = (names, id, day) => (names[id] || []).filter(n => n[0] <= day).pop()?.[1] ?? names[id]?.[0]?.[1] ?? `SN${id}`;
const colour = (leaders, id) => { const i = leaders.indexOf(id); return i >= 0 && i < COLOURS ? `--c:var(--s${i + 1})` : ''; };

export function renderRace(history, lang = 'en') {
  const race = raceData(history);
  if (race.days.length < 2) return null;
  const f = formats(lang);
  const de = lang === 'de';
  const { days, names, reigns, leaders } = race;
  const end = days.length - 1;
  const [lastT, lastTop] = days[end];
  const max = lastTop[0][1];
  const link = id => href(lang, `/subnet/${id}`);
  const lanes = lastTop.slice(0, LANES).map(([id, v], i) => `<div class="racer" style="transform:translateY(${i * 50}px);--w:${(v / max).toFixed(4)};${colour(leaders, id)}"><i></i><span class="pos">${i + 1}</span><a class="who" href="${link(id)}"><small>SN${id}</small>${esc(nameAt(names, id, end))}</a><span class="val">${f.n(v)} τ</span></div>`).join('');
  const band = reigns.map(r => `<span style="flex:${r.to - r.from + 1};${colour(leaders, r.id)}" title="${esc(nameAt(names, r.id, r.to))}, ${f.day(days[r.from][0])} – ${f.day(days[r.to][0])}"></span>`).join('');
  const total = id => reigns.filter(r => r.id === id).reduce((n, r) => n + r.to - r.from + 1, 0);
  const now = new Map(lastTop.map(([id], i) => [id, i + 1]));
  const rows = leaders.map(id => {
    const own = reigns.filter(r => r.id === id);
    const top = Math.max(...days.map(d => (d[1][0][0] === id ? d[1][0][1] : 0)));
    return { id, days: total(id), row: `<tr><td><span class="key" style="${colour(leaders, id)}"></span><a href="${link(id)}"><small>SN${id}</small>${esc(nameAt(names, id, own[own.length - 1].to))}</a></td><td>${f.n(total(id))}</td><td class="opt">${f.tao(top, 0)}</td><td>${now.has(id) ? `#${now.get(id)}` : de ? `hinter Platz ${KEEP}` : `below #${KEEP}`}</td></tr>` };
  }).sort((a, b) => b.days - a.days).map(r => r.row).join('');
  const span = `${f.day(days[0][0])} – ${f.day(lastT)}`;
  const body = `<p class="kicker">${span}</p>
<h1>${de ? 'Das Rennen der Subnets' : 'The race of the subnets'}</h1>
<p class="lead">${de ? `Jeden Tag verteilt Bittensor neue TAO, und die Reihenfolge der größten Empfänger verschiebt sich laufend. ${leaders.length === 1 ? 'Ein Subnet stand in dieser Zeit' : `<strong>${leaders.length} Subnets</strong> standen in dieser Zeit`} auf Platz\u00a01.` : `Every day Bittensor hands out new TAO, and the order of those who get the most keeps shifting. ${leaders.length === 1 ? 'One subnet' : `<strong>${leaders.length} subnets</strong>`} held first place in this time.`}</p>
${intro(lang)}
<div class="race card" data-from="${esc(f.day(days[0][0]))}">
<div class="race-bar"><button class="play" type="button" data-play="${de ? '▶ Abspielen' : '▶ Play'}" data-stop="${de ? '❚❚ Anhalten' : '❚❚ Pause'}" hidden>${de ? '▶ Abspielen' : '▶ Play'}</button><button class="speed" type="button" aria-label="${de ? 'Tempo' : 'Speed'}" hidden>1×</button><input type="range" min="0" max="${end}" value="${end}" step="0.01" aria-label="${de ? 'Tag wählen' : 'Choose a day'}" hidden></div>
<div class="stage" aria-live="off">${lanes}<div class="day">${f.day(lastT)}</div></div>
<div class="band" aria-hidden="true">${band}<em></em></div>
<p class="note">${de ? 'Der Streifen zeigt, wer wann vorne lag. Balken: Emission in TAO pro Tag, letzter Stand jedes Tages. Zwischen zwei Tagen gleitet die Anzeige nur.' : 'The strip shows who led when. Bars: emission in TAO per day, last reading of each day. Between two days the display merely glides.'}</p></div>
<section class="card"><h2>${de ? 'Wer vorne lag' : 'Who led'}</h2><div class="scroll"><table class="left"><thead><tr><th>Subnet</th><th>${de ? 'Tage auf Platz 1' : 'Days in first place'}</th><th class="opt">${de ? 'Bestwert pro Tag' : 'Best day'}</th><th>${de ? 'Rang heute' : 'Rank now'}</th></tr></thead><tbody>${rows}</tbody></table></div>
<p class="note">${de ? 'Tage mit Daten' : 'Days on record'}: ${f.n(days.length)}. ${de ? 'Ältere Werte fehlen, weil die Quelle bis Ende November 2026 keine brauchbaren Emissionen lieferte.' : 'Older values are left out: until late November 2026 the source delivered no usable emission data.'} ${de ? 'Stand' : 'Data as of'} ${f.time(lastT)}. ${de ? 'Die Emission ist eine Schätzung aus dem Anteil, den Taostats meldet. Ein Rang ist keine Empfehlung.' : 'Emission is an estimate derived from the share reported by Taostats. A rank is no recommendation.'}</p></section>`;
  return shell({
    lang, path: '/race/', body, script: '/pages/race.js?v=2',
    title: `${de ? 'Das Rennen der Bittensor-Subnets' : 'The race of the Bittensor subnets'} | Bittensor-Labs`,
    description: de ? `Die Top 10 nach täglicher Emission als bewegtes Rennen, Tag für Tag: ${span}.` : `The top 10 by daily emission as a moving race, day by day: ${span}.`,
    data: { days, names, leaders: leaders.slice(0, COLOURS), base: href(lang, '/subnet/') }
  });
}
