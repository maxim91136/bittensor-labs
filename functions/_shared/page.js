// Frame, formats and small charts for the server-rendered pages (subnets, race, halving).
// Every page exists in English (/x/) and German (/de/x/). Pure functions, no network.

import { measured } from './history.js';

export const SITE = 'https://bittensor-labs.com';
const DAY = 24 * 3600 * 1000;

export const PAGE_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'public, max-age=300, s-maxage=600',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; img-src 'self'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'"
};

export function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** A finite number, also from a numeric string; anything else is null (a gap). */
export const num = v => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

/** Language of a request: German below /de/, otherwise English. */
export const langOf = url => (/^\/de(\/|$)/.test(new URL(url).pathname) ? 'de' : 'en');
/** Address of a page in a language: href('de', '/race/') -> '/de/race/'. */
export const href = (lang, path) => (lang === 'de' ? `/de${path}` : path);

export function formats(lang) {
  const de = lang === 'de';
  const loc = de ? 'de-DE' : 'en-US';
  const none = de ? 'keine Daten' : 'no data';
  const n = (v, d = 0) => (v === null ? none : v.toLocaleString(loc, { minimumFractionDigits: d, maximumFractionDigits: d }));
  const valid = t => { const d = new Date(t ?? NaN); return Number.isNaN(d.getTime()) ? null : d; };
  const day = (t, year = true) => {
    const d = valid(t);
    return d ? d.toLocaleDateString(de ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' }) : none;
  };
  return {
    none, n, day,
    month: t => { const d = valid(t); return d ? d.toLocaleDateString(de ? 'de-DE' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : none; },
    pct: (v, d = 2) => (v === null ? none : `${n(v, d)}${de ? '\u00a0' : ''}%`),
    signed: (v, d = 0) => (v === null ? none : `${v > 0 ? '+' : v < 0 ? '\u2212' : ''}${n(Math.abs(v), d)}`),
    tao: (v, d = 2) => (v === null ? none : `${n(v, d)}\u00a0τ`),
    compact: v => (v === null ? none : Math.abs(v) < (de ? 1e6 : 1e4) ? n(v) : v.toLocaleString(loc, { notation: 'compact', maximumFractionDigits: 1 })),
    /** Stored time as readable text inside <time>; the machine value stays in the attribute. */
    time: iso => {
      const d = valid(iso);
      if (!d) return none;
      const clock = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
      return `<time datetime="${esc(new Date(d).toISOString())}">${day(d)}, ${clock} UTC</time>`;
    }
  };
}

const NAV = [['/', 'Dashboard', 'Dashboard'], ['/subnet/', 'Subnets', 'Subnets'], ['/race/', 'Race', 'Rennen'], ['/halving/', 'Halving', 'Halving']];

/**
 * The page frame. `path` is the English path; the German one is derived from it.
 * `data` (optional) is embedded as JSON for the page's own script, never as code.
 */
export function shell({ lang, path, title, description, body, script = null, data = null, jsonld = null, index = true }) {
  const de = lang === 'de';
  const self = SITE + href(lang, path);
  const json = v => JSON.stringify(v).replace(/</g, '\\u003c');
  const nav = NAV.map(([p, en, ge]) => `<a href="${p === '/' ? '/' : href(lang, p)}"${p !== '/' && path.startsWith(p) ? ' aria-current="page"' : ''}>${de ? ge : en}</a>`).join('');
  return `<!DOCTYPE html>
<html lang="${lang}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${index ? `<link rel="canonical" href="${esc(self)}">
<link rel="alternate" hreflang="en" href="${esc(SITE + path)}"><link rel="alternate" hreflang="de" href="${esc(`${SITE}/de${path}`)}"><link rel="alternate" hreflang="x-default" href="${esc(SITE + path)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Bittensor-Labs"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(self)}"><meta property="og:image" content="${SITE}/assets/og.png"><meta name="twitter:card" content="summary_large_image">` : '<meta name="robots" content="noindex">'}
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/pages/pages.css?v=2"><script src="/pages/pages.js?v=1"></script>
${jsonld ? `<script type="application/ld+json">${json(jsonld)}</script>` : ''}</head><body>
<a class="skip" href="#main">${de ? 'Zum Inhalt' : 'Skip to content'}</a>
<header class="top"><div class="wrap"><a class="mark" href="/"><b aria-hidden="true">τ</b>bittensor-labs</a><nav aria-label="${de ? 'Bereiche' : 'Sections'}">${nav}</nav>
<div class="lang" role="group" aria-label="${de ? 'Sprache' : 'Language'}"><a href="${esc(path)}" lang="en" data-lang="en"${de ? '' : ' aria-current="true"'}>EN</a><a href="${esc(`/de${path}`)}" lang="de" data-lang="de"${de ? ' aria-current="true"' : ''}>DE</a></div>
<button class="theme" type="button" aria-label="${de ? 'Hell oder dunkel' : 'Light or dark'}"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg></button></div></header>
<main id="main" class="wrap">
${body}
</main>
<footer><div class="wrap">Bittensor-Labs.com, ${de ? 'ein Projekt von' : 'a project by'} <a href="https://dreierlabs.com">Dreier Labs</a>. ${de ? 'Unabhängig, nicht mit Opentensor verbunden. Keine Anlageberatung.' : 'Independent, not affiliated with Opentensor. Not financial advice.'} <a href="/llms.txt">${de ? 'Über die Daten' : 'About the data'}</a> · <a href="https://dreierlabs.com/impressum.html">Impressum</a> · <a href="https://dreierlabs.com/datenschutz.html">${de ? 'Datenschutz' : 'Privacy'}</a></div></footer>
${data ? `<script type="application/json" id="data">${json(data)}</script>` : ''}${script ? `<script src="${script}" defer></script>` : ''}
</body></html>
`;
}

/** One sentence for people who do not know the network. */
export const intro = lang => `<p class="note">${lang === 'de' ? 'Bittensor ist ein Netzwerk, das vor allem KI-Arbeit mit der eigenen Münze TAO (τ) belohnt. Ein Subnet ist darin ein eigener Wettbewerb um eine Aufgabe, die Emission sein Anteil an den neuen TAO.' : 'Bittensor is a network that rewards mostly AI work with its own coin TAO (τ). A subnet is a separate competition for one task in it, and emission is its share of the new TAO.'}</p>`;

/** The last snapshot of every UTC day, oldest first: [{ t, entries }]. */
export function daily(history) {
  const days = new Map();
  for (const snap of Array.isArray(history) ? history : []) {
    const t = Date.parse(snap?._timestamp);
    if (!Number.isFinite(t) || !Array.isArray(snap.entries)) continue;
    const key = Math.floor(t / DAY);
    if (!days.has(key) || days.get(key).t < t) days.set(key, { t, entries: snap.entries });
  }
  return [...days.values()].sort((a, b) => a.t - b.t);
}

/** SVG path through points [[x, y|null]]; a gap breaks the line instead of being bridged. */
export function linePath(points, x, y) {
  let pen = false;
  return points.map(([a, b]) => {
    if (b === null) { pen = false; return ''; }
    const cmd = `${pen ? 'L' : 'M'}${x(a).toFixed(1)} ${y(b).toFixed(1)}`;
    pen = true;
    return cmd;
  }).join('');
}

const niceStep = span => {
  const p = 10 ** Math.floor(Math.log10(span / 4 || 1));
  return [1, 2, 2.5, 5, 10].map(m => m * p).find(s => span / s <= 5) || p * 10;
};

/**
 * A line chart over time. `invert` puts small values on top (ranks). The points travel along as JSON
 * for the hover script; `now` splits measured (solid) from projected (dashed). Without the
 * script the chart is complete anyway.
 */
export function timeChart({ points, title, sub, format, dayText, invert = false, now = null, ceiling = null, cls = '', width = 560, height = 260 }) {
  const known = points.filter(p => p[1] !== null);
  if (known.length < 2) return '';
  const L = 54, R = 12, T = 12, B = 32;
  const [t0, t1] = [points[0][0], points[points.length - 1][0]];
  const max = Math.max(...known.map(p => p[1]));
  const step = Math.max(niceStep(invert ? max - 1 : max), invert ? 1 : 0);
  const [lo, hi] = invert ? [1, Math.max(max, 2)] : [0, ceiling ?? (Math.ceil(max / step) * step || 1)];
  const x = t => L + (t - t0) / (t1 - t0) * (width - L - R);
  const y = v => (invert ? T + (v - lo) / (hi - lo) * (height - T - B) : height - B - (v - lo) / (hi - lo) * (height - T - B));
  const ticks = invert ? [1] : [];
  for (let v = invert ? step : 0; v <= hi + 1e-9; v += step) if (!ticks.length || v - ticks[ticks.length - 1] > step * .4) ticks.push(v);
  const labels = [0, .25, .5, .75, 1].map(f => t0 + f * (t1 - t0));
  const last = now === null ? known[known.length - 1] : known.filter(p => p[0] <= now).pop();
  const d = linePath(now === null ? points : points.filter(p => p[0] <= now), x, y);
  const ahead = now === null ? '' : `<path class="line ahead ${cls}" d="${linePath(points.filter(p => p[0] >= now), x, y)}"/>`;
  const area = invert || now !== null || known.length !== points.length ? '' : `<path class="area ${cls}" d="${d}L${x(t1).toFixed(1)} ${y(0)}L${x(t0).toFixed(1)} ${y(0)}Z"/>`;
  const dots = JSON.stringify({ p: points.map(([t, v]) => [Math.round(x(t) * 10) / 10, v === null ? null : Math.round(y(v) * 10) / 10, v === null ? null : format(v), dayText(t)]), w: width, T, B: height - B });
  return `<figure class="chart card" data-chart="${esc(dots)}"><figcaption><b>${esc(title)}</b><span>${esc(sub)}</span></figcaption>
<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(`${title}. ${sub}`)}">
${ticks.map(v => `<line class="grid" x1="${L}" x2="${width - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${esc(format(v))}</text>`).join('')}
${labels.map((t, i) => `<text${i % 2 ? ' class="opt"' : ''} x="${x(t).toFixed(1)}" y="${height - 6}" text-anchor="${i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}">${esc(dayText(t, false))}</text>`).join('')}
${area}${ahead}<path class="line ${cls}" d="${d}"/><circle class="dot" cx="${x(last[0]).toFixed(1)}" cy="${y(last[1]).toFixed(1)}" r="5"/></svg></figure>`;
}

/** A tiny line without axes for tables. */
export function sparkline(values) {
  const known = values.filter(v => v !== null);
  if (known.length < 2) return '';
  const hi = Math.max(...known) || 1;
  const d = linePath(values.map((v, i) => [i, v]), i => 2 + i / (values.length - 1) * 106, v => 24 - v / hi * 21);
  return `<svg class="spark" viewBox="0 0 110 26" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
}

/** Stored JSON under a key, or null when it is missing or unreadable. A history comes with real readings only. */
export async function read(env, key) {
  try {
    const value = (await env.METRICS_KV.get(key, { type: 'json' })) ?? null;
    return key.endsWith('_history') && Array.isArray(value) ? measured(value, key) : value;
  } catch { return null; }
}

/** Finished pages stay in the edge cache for ten minutes. */
export async function cached(context, build) {
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(new URL(context.request.url).toString(), { method: 'GET' });
  if (cache) { const hit = await cache.match(key); if (hit) return hit; }
  const res = await build();
  if (cache && res.status === 200) context.waitUntil(cache.put(key, res.clone()));
  return res;
}

export const html = (text, status = 200, cache = null) => new Response(text, { status, headers: cache ? { ...PAGE_HEADERS, 'Cache-Control': cache } : PAGE_HEADERS });

export function messagePage(lang, title, text) {
  return shell({ lang, path: '/subnet/', title: `${title} | Bittensor-Labs`, description: text, index: false, body: `<h1>${esc(title)}</h1><p class="lead">${esc(text)}</p><p><a href="${href(lang, '/subnet/')}">${lang === 'de' ? 'Alle Subnets' : 'All subnets'}</a></p>` });
}
