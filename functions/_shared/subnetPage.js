// Server-rendered short pages per subnet (/subnet/<netuid>) and an index (/subnet/).
// Pure functions, no network: the handlers pass in the KV data.
// Rules: every value comes from the stored data; a missing value shows "no data", never an estimate.
// The data time is the stored `last_updated`, never the time of the request.

const SITE = 'https://bittensor-labs.com';
const WEEK_MS = 7 * 24 * 3600 * 1000;
const TOLERANCE_MS = 24 * 3600 * 1000;

export const PAGE_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'public, max-age=300, s-maxage=600',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'"
};

export function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const num = v => (typeof v === 'number' && Number.isFinite(v)) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Stored ISO time as "22 Dec 2026, 20:50 UTC" inside a <time> element; "no data" when it is missing or broken. */
export function timeText(iso) {
  const t = new Date(typeof iso === 'string' ? iso : NaN);
  if (Number.isNaN(t.getTime())) return 'no data';
  const two = n => String(n).padStart(2, '0');
  return `<time datetime="${esc(iso)}">${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]} ${t.getUTCFullYear()}, ${two(t.getUTCHours())}:${two(t.getUTCMinutes())} UTC</time>`;
}
const fmt = (v, d) => v === null ? 'no data' : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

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
      name: String(x.s.taostats_name || x.s.subnet_name || names?.[x.netuid] || `SN${x.netuid}`),
      daily: num(x.s.estimated_emission_daily),
      share: num(x.s.emission_share_percent),
      neurons: num(x.s.neurons),
      validators: num(x.s.validators)
    }));
}

/** Rank about one week ago from the history (snapshots {_timestamp, entries:[{rank,id,name,value}]}). Null if no snapshot is close enough. */
export function rankWeekAgo(history, netuid, nowIso) {
  if (!Array.isArray(history)) return null;
  const now = Date.parse(nowIso);
  if (!Number.isFinite(now)) return null;
  let best = null;
  for (const snap of history) {
    const t = Date.parse(snap?._timestamp);
    if (!Number.isFinite(t)) continue;
    const d = Math.abs(t - (now - WEEK_MS));
    if (d <= TOLERANCE_MS && (best === null || d < best.d)) best = { d, snap, t };
  }
  if (!best || !Array.isArray(best.snap.entries)) return null;
  const e = best.snap.entries.find(x => String(x.id) === String(netuid));
  const rank = e ? num(e.rank) : null;
  return rank === null ? null : { rank, at: best.snap._timestamp };
}

const CSS = `body{margin:0;background:#0a0e12;color:#cfd8e3;font:16px/1.55 system-ui,sans-serif}main{max-width:720px;margin:0 auto;padding:24px 16px}a{color:#e8a13a}h1{font-size:24px;margin:0 0 8px;color:#fff}dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 18px;margin:18px 0}dt{color:#8a97a6}dd{margin:0;font-variant-numeric:tabular-nums}.note{color:#8a97a6;font-size:14px}table{border-collapse:collapse;width:100%}td,th{padding:5px 8px;border-top:1px solid #1d2733;text-align:left}th{color:#8a97a6;font-weight:600}@media(max-width:480px){dl{grid-template-columns:1fr}dt{margin-top:6px}}`;

function shell(title, description, canonical, body) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><title>${esc(title)}</title>
<meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(canonical)}">
<style>${CSS}</style></head><body><main>
${body}
<p class="note"><a href="/">Live dashboard</a> · <a href="/subnet/">All subnets</a> · <a href="/llms.txt">About the data</a> · Bittensor-Labs.com, a project by <a href="https://dreierlabs.com">Dreier Labs</a>. Not financial advice.</p>
</main></body></html>
`;
}

export function renderSubnet(raw, history, netuid, names = null) {
  const list = rankedList(raw, names);
  const ranked = list.filter(x => x.rank !== null).length;
  const s = list.find(x => x.netuid === netuid);
  if (!s) return null;
  const stamp = typeof raw?.last_updated === 'string' ? raw.last_updated : null;
  const prev = stamp ? rankWeekAgo(history, netuid, stamp) : null;
  const move = prev && s.rank !== null ? prev.rank - s.rank : null;
  const moveText = prev === null ? 'no data' : `#${prev.rank} (snapshot ${esc(prev.at.slice(0, 10))})` + (move === null ? '' : move === 0 ? ', unchanged' : move > 0 ? `, up ${move}` : `, down ${-move}`);
  const title = `Subnet ${s.netuid} ${s.name}: emission and rank | Bittensor-Labs`;
  const desc = `Bittensor subnet ${s.netuid} (${s.name}): ${s.rank === null ? 'no emission at the moment' : `rank #${s.rank} of ${ranked} by estimated daily emission`}` + (stamp ? `, data as of ${stamp.slice(0, 16).replace('T', ' ')} UTC.` : '.');
  const body = `<h1>Subnet ${s.netuid}: ${esc(s.name)}</h1>
<p>${s.rank === null ? 'No emission at the moment, therefore no rank.' : `Rank <strong>#${s.rank}</strong> of ${ranked} subnets with emission.`}</p>
<dl>
<dt>Estimated daily emission</dt><dd>${fmt(s.daily, 2)} τ</dd>
<dt>Share of emission</dt><dd>${s.share === null ? 'no data' : fmt(s.share, 2) + ' %'}</dd>
<dt>Rank a week ago</dt><dd>${moveText}</dd>
<dt>Neurons</dt><dd>${fmt(s.neurons, 0)}</dd>
<dt>Validators</dt><dd>${fmt(s.validators, 0)}</dd>
<dt>Data as of</dt><dd>${timeText(stamp)}</dd>
</dl>
<p class="note">Values are a snapshot of free-tier public data and may be delayed. Emission is an estimate derived from the share reported by Taostats. The date above is the time of the data, not of your visit.</p>`;
  return shell(title, desc, `${SITE}/subnet/${s.netuid}`, body);
}

export function renderIndex(raw, names = null) {
  const list = rankedList(raw, names);
  const ranked = list.filter(x => x.rank !== null).length;
  const stamp = typeof raw?.last_updated === 'string' ? raw.last_updated : null;
  const rows = list.map(x => `<tr><td>${x.rank ?? '–'}</td><td><a href="/subnet/${x.netuid}">SN${x.netuid} ${esc(x.name)}</a></td><td>${fmt(x.daily, 2)} τ</td></tr>`).join('\n');
  const body = `<h1>Bittensor subnets</h1>
<p>${list.length} subnets, ${ranked} of them with emission, ranked by estimated daily emission. Data as of ${timeText(stamp)}.</p>
<table><thead><tr><th>#</th><th>Subnet</th><th>Emission/day</th></tr></thead><tbody>
${rows}
</tbody></table>`;
  return shell('Bittensor subnets ranked by emission | Bittensor-Labs', `All ${list.length} Bittensor subnets ranked by estimated daily emission, one short page each.`, `${SITE}/subnet/`, body);
}

export function renderSitemap(raw) {
  const urls = [`${SITE}/subnet/`, ...rankedList(raw).map(x => `${SITE}/subnet/${x.netuid}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`;
}

export function notFoundPage() {
  return shell('Subnet not found | Bittensor-Labs', 'This subnet is not in the current data.', `${SITE}/subnet/`, '<h1>Subnet not found</h1><p>This number is not in the current data. See <a href="/subnet/">all subnets</a>.</p>');
}
