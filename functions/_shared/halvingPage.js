// The halving page: where the supply stands, when the next halvings are due, how the date is worked out.
// Pure functions, no network. Every date is a projection from measured emission and is labelled as one.
import { SITE, esc, num, href, formats, shell, timeChart, intro } from './page.js';

const DAY = 24 * 3600 * 1000;
const CAP = 21e6;
// From the source of the chain: 1 τ per block, halved with every step; one block every 12 seconds.
const BLOCK_SECONDS = 12;
const SOURCE = 'https://github.com/opentensor/subtensor/blob/main/pallets/subtensor/src/coinbase/block_emission.rs';

/**
 * The plan from the stored network metrics: supply, measured emission and one step per threshold.
 * Each step after the next one uses half the emission of the step before.
 */
export function halvingPlan(metrics) {
  const issued = num(metrics?.totalIssuanceHuman);
  const rate = num(metrics?.emission_30d) ?? num(metrics?.avg_emission_for_projection);
  const ts = num(metrics?.last_issuance_ts);
  const last = metrics?.last_halving ?? null;
  if (!(issued > 0) || !(rate > 0) || !(ts > 0)) return null;
  const at = ts * 1000;
  const steps = [];
  let from = issued;
  let when = at;
  let pace = rate;
  for (let i = 1; i <= 6; i++) {
    const threshold = CAP * (1 - 1 / 2 ** i);
    if (threshold <= issued) {
      steps.push({ n: i, threshold, done: true, at: num(last?.threshold) === threshold ? num(last.at) : null, block: num(last?.threshold) === threshold ? num(last.block) : null });
      continue;
    }
    when += (threshold - from) / pace * DAY;
    steps.push({ n: i, threshold, done: false, at: when, before: pace, after: pace / 2 });
    from = threshold;
    pace /= 2;
  }
  const next = steps.find(s => !s.done);
  if (!next) return null;
  const start = CAP * (1 - 1 / 2 ** (next.n - 1));
  const full = 86400 / BLOCK_SECONDS / 2 ** (next.n - 1);
  return { at, issued, rate, full, steps, next, start, progress: (issued - start) / (next.threshold - start) };
}

/** Points for the two charts, from the last halving on. */
export function curves(plan) {
  const past = plan.steps.filter(s => s.done && s.at).pop();
  const future = plan.steps.filter(s => !s.done).slice(0, 4);
  const supply = [...(past ? [[past.at, past.threshold]] : []), [plan.at, plan.issued], ...future.map(s => [s.at, s.threshold])];
  const pace = [[past?.at ?? plan.at, plan.rate], [plan.at, plan.rate]];
  future.forEach((s, i) => { pace.push([s.at, s.before]); if (i < future.length - 1) pace.push([s.at, s.after]); });
  return { supply, pace };
}

export function renderHalving(metrics, lang = 'en') {
  const plan = halvingPlan(metrics);
  if (!plan) return null;
  const f = formats(lang);
  const de = lang === 'de';
  const { next, steps, progress } = plan;
  const round = 2 * Math.PI * 80;
  const year = t => String(new Date(t).getUTCFullYear());
  const { supply, pace } = curves(plan);
  const million = v => `${f.n(v / 1e6, v % 1e6 ? 1 : 0)}${de ? '\u00a0Mio.' : 'M'}`;
  const days = de ? 'Tage' : 'days';
  const missing = next.threshold - plan.issued;
  const ways = [
    { name: de ? 'Bei vollem Tempo' : 'At full pace', rate: plan.full },
    { name: de ? 'Wie in den letzten 30 Tagen' : 'As in the last 30 days', rate: plan.rate }
  ].map(w => ({ ...w, days: missing / w.rate, at: plan.at + missing / w.rate * DAY }));
  const rows = steps.map(s => `<tr><td>${s.n}</td><td class="wrap">${s.done ? `${s.at ? f.day(s.at) : f.none} · ${de ? 'geschehen' : 'done'}` : `${de ? 'etwa ' : 'about '}${f.month(s.at)}`}</td><td>${f.n(s.threshold)} τ</td><td class="opt">${s.done ? '–' : `${f.n(s.before)} → ${f.n(s.after)} τ`}</td></tr>`).join('');
  const past = steps.filter(s => s.done && s.at).pop();

  const body = `<div class="halving-hero"><div>
<p class="kicker">${de ? 'Das nächste Halving' : 'The next halving'}</p>
<h1>${de ? `Etwa ${f.month(next.at)}` : `About ${f.month(next.at)}`}</h1>
<p class="lead">${de ? `Bei <strong>${f.n(next.threshold)} τ</strong> halbiert Bittensor die Zahl neuer TAO. Es fehlen noch <strong>${f.n(next.threshold - plan.issued)} τ</strong>, zuletzt kamen <strong>${f.n(plan.rate)} τ</strong> pro Tag dazu.` : `At <strong>${f.n(next.threshold)} τ</strong> Bittensor halves the number of new TAO. <strong>${f.n(next.threshold - plan.issued)} τ</strong> are still missing, and lately <strong>${f.n(plan.rate)} τ</strong> were added per day.`}</p>
<div class="count">${ways.map(w => `<div>${w.name}<b>${f.day(w.at)}</b>${f.n(w.days)} ${days}</div>`).join('')}</div>
<p class="note">${de ? 'Beides sind Hochrechnungen, kein fester Termin. Werden mehr TAO zurückgegeben als zuletzt, wird es später. Stand der Daten' : 'Both are projections, not a fixed date. If more TAO are recycled than lately, it gets later. Data as of'} ${f.time(plan.at)}.</p>
</div>
<svg class="ring" viewBox="0 0 200 200" role="img" aria-label="${de ? 'Fortschritt bis zum nächsten Halving' : 'Progress to the next halving'}: ${f.pct(progress * 100, 1)}"><circle class="bg" cx="100" cy="100" r="80"/><circle class="fg" cx="100" cy="100" r="80" transform="rotate(-90 100 100)" stroke-dasharray="${(round * progress).toFixed(1)} ${round.toFixed(1)}"/><text x="100" y="103">${f.pct(progress * 100, 1)}</text><text class="s" x="100" y="120">${de ? 'des Weges geschafft' : 'of the way done'}</text></svg></div>
<section class="golden" aria-label="${de ? 'Verlauf und Hochrechnung' : 'History and projection'}">
${timeChart({ points: supply, title: de ? 'Ausgegebene TAO' : 'TAO issued', sub: de ? 'gestrichelt: Hochrechnung, Grenze 21 Mio.' : 'dashed: projection, cap 21M', format: million, dayText: year, now: plan.at, ceiling: CAP, cls: 'o' })}
${timeChart({ points: pace, title: de ? 'Neue TAO pro Tag' : 'New TAO per day', sub: de ? 'halbiert sich mit jeder Stufe' : 'halves with every step', format: v => f.n(v), dayText: year, now: plan.at, width: 420, height: 320 })}
</section>
<section class="card"><h2>${de ? 'Alle Stufen' : 'All steps'}</h2><div class="scroll"><table><thead><tr><th>#</th><th>${de ? 'Zeitpunkt' : 'When'}</th><th>${de ? 'Bei ausgegebenen' : 'At a supply of'}</th><th class="opt">${de ? 'Neue TAO pro Tag' : 'New TAO per day'}</th></tr></thead><tbody>${rows}</tbody></table></div></section>
${intro(lang)}
<section class="golden"><div class="card"><h2>${de ? 'So entsteht das Datum' : 'How the date comes about'}</h2>
<p>${de ? `Bittensor kennt kein festes Halving-Datum. Entscheidend ist, wie viele TAO es gibt: Es fehlen ${f.n(missing)}. Geteilt durch die neuen TAO pro Tag ergibt das die Tage.` : `Bittensor has no fixed halving date. What counts is how many TAO exist: ${f.n(missing)} are missing. Divided by the new TAO per day, that gives the days.`}</p>
<p><strong>${f.n(missing)} ÷ ${f.n(plan.full)} = ${f.n(ways[0].days)} ${days}</strong><br>${de ? `Volles Tempo laut <a href="${SOURCE}" rel="noopener">Quellcode der Kette</a>: alle 12 Sekunden ein Block mit ${f.n(plan.full * BLOCK_SECONDS / 86400, 1)} τ.` : `Full pace according to the <a href="${SOURCE}" rel="noopener">source code of the chain</a>: one block of ${f.n(plan.full * BLOCK_SECONDS / 86400, 1)} τ every 12 seconds.`}</p>
<p><strong>${f.n(missing)} ÷ ${f.n(plan.rate)} = ${f.n(ways[1].days)} ${days}</strong><br>${de ? 'Gemessen in den letzten 30 Tagen. Das ist weniger, weil zurückgegebene TAO (Recycling) wieder abgezogen werden.' : 'Measured over the last 30 days. It is less because recycled TAO are subtracted again.'}</p>
<p class="note">${de ? 'Jede weitere Stufe rechnet mit der Hälfte des gemessenen Tempos davor. Je weiter weg, desto ungenauer: Schon 1 % weniger Emission verschiebt den nächsten Termin um etwa' : 'Every further step uses half of the measured pace before it. The farther away, the less certain: just 1% less emission moves the next date by about'} ${f.n((next.threshold - plan.issued) / plan.rate / 99)} ${days}.</p></div>
<div class="card proof"><h2>${de ? 'Schon einmal gelungen' : 'It worked before'}</h2><p>${past ? (de ? `Das erste Halving kam am ${f.time(past.at)}${past.block ? `, Block ${f.n(past.block)}` : ''}. Die Minute wurde vorab veröffentlicht.` : `The first halving came on ${f.time(past.at)}${past.block ? `, block ${f.n(past.block)}` : ''}. The minute had been published in advance.`) : ''}</p>
<div class="chips"><a href="https://www.reddit.com/r/bittensor_/comments/1pn6jwx/halving_is_arriving_1331_utc_about_41_minutes_to/" rel="noopener">${de ? 'Vorhersage auf Reddit' : 'Prediction on Reddit'}</a><a href="https://www.reddit.com/r/bittensor_/comments/1pni7j2/bittensorlabscom_called_the_tao_halving_to_the/" rel="noopener">${de ? 'Ergebnis auf Reddit' : 'Result on Reddit'}</a></div></div></section>`;
  const title = `${de ? `Bittensor-Halving: etwa ${f.month(next.at)}` : `Bittensor halving: about ${f.month(next.at)}`} | Bittensor-Labs`;
  const description = de ? `Wann das nächste TAO-Halving bei ${f.n(next.threshold)} τ kommt, auf zwei Wegen gerechnet. Mit allen Stufen und Rechenweg.` : `When the next TAO halving at ${f.n(next.threshold)} τ is due, worked out in two ways. With all steps and the method.`;
  return shell({ lang, path: '/halving/', title, description, body });
}
