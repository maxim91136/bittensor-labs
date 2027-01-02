// Sagt Besuchern, wenn die Daten deutlich älter sind als sonst.
// Grenzen in Stunden, knapp über den längsten gewöhnlichen Abständen der Datenläufe.
export const SOURCES = [
  { url: '/api/dex', field: '_timestamp', maxHours: 12 },
  { url: '/api/taostats', field: '_timestamp', maxHours: 30 },
  { url: '/api/top_subnets', field: 'generated_at', maxHours: 30 },
];

/* Ältester Stand unter den überfälligen Quellen, sonst null. Fehlende Angaben zählen nicht. */
export function oldestStale(stamps, now = Date.now()) {
  const late = stamps
    .map(s => ({ t: Date.parse(s.stamp), max: s.maxHours }))
    .filter(s => Number.isFinite(s.t) && now - s.t > s.max * 3600000)
    .map(s => s.t);
  return late.length ? new Date(Math.min(...late)) : null;
}

export function noticeHtml(date) {
  const when = locale => date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
  return `<span lang="en">Some data here is older than usual. Oldest update: ${when('en-GB')} UTC.</span>`
    + `<span lang="de">Ein Teil der Daten ist älter als üblich. Ältester Stand: ${when('de-DE')} Uhr UTC.</span>`;
}

export async function showStaleNotice(doc = document) {
  const stamps = await Promise.all(SOURCES.map(async s => {
    try {
      const res = await fetch(s.url, { cache: 'no-store' });
      return { stamp: res.ok ? (await res.json())[s.field] : null, maxHours: s.maxHours };
    } catch {
      return { stamp: null, maxHours: s.maxHours };
    }
  }));
  const date = oldestStale(stamps);
  const header = doc.querySelector('.site-header');
  if (!date || !header) return;
  const p = doc.createElement('p');
  p.className = 'stale-notice';
  p.setAttribute('role', 'status');
  p.innerHTML = noticeHtml(date);
  header.after(p);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.querySelector) showStaleNotice();
