// ===== Shared helpers for the ranking cards (ES6 module) =====

/** Escape text that comes from outside (on-chain names, identities) before it goes into HTML. */
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** 12345 -> "12.3K"; missing or zero -> "-" */
export function formatCompact(num) {
  if (!num || num === 0) return '-';
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toFixed(1);
}

/** Dollar value, compact; missing or zero -> "" */
export function formatUsd(num) {
  if (!num || num === 0) return '';
  if (num >= 1000000) return '$' + (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return '$' + (num / 1000).toFixed(0) + 'K';
  return '$' + num.toFixed(0);
}

/** "Updated: Dec 22, 2026, 8:45 PM", always the time of the data. Without one: "Updated: —". */
export function updatedText(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return 'Updated: —';
  return `Updated: ${d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`;
}

/**
 * Snapshots of a history endpoint at given ages, chosen by time ("1d", "7d"), never by count:
 * the snapshots arrive irregularly, so "the last 168 entries" can be a week or two months.
 * An age without a close enough snapshot is null.
 * @returns {Promise<{ago: Object, peaks: Object|null}>}
 */
export async function fetchAgo(endpoint, ages, { peaks = false } = {}) {
  const none = { ago: Object.fromEntries(ages.map(a => [a, null])), peaks: null };
  try {
    const res = await fetch(`${endpoint}?ago=${ages.join(',')}${peaks ? '&peaks=1' : ''}`);
    if (!res.ok) return none;
    const data = await res.json();
    return { ago: { ...none.ago, ...(data.ago || {}) }, peaks: data.peaks || null };
  } catch (e) {
    return none;
  }
}

/** {id: rank} of one snapshot; null if there is no snapshot. Entries with the value 0 are only listed, not ranked. */
export function rankMap(snapshot) {
  const list = snapshot?.entries;
  if (!Array.isArray(list) || !list.length) return null;
  const map = {};
  list.forEach((e, i) => { if (e.value === undefined || Number(e.value) > 0) map[String(e.id ?? e.netuid)] = Number(e.rank) || i + 1; });
  return map;
}

/** Places gained since the snapshot (positive = up). undefined: no snapshot. null: had no rank in it (new). */
export function rankDelta(map, id, rank) {
  if (!map) return undefined;
  const old = map[String(id)];
  return old === undefined ? null : old - rank;
}

/** Arrow next to the rank. */
export function rankArrow(delta) {
  if (delta === null) return ' <span class="rank-new">NEW</span>';
  if (delta > 0) return ` <span class="rank-up">▲${delta}</span>`;
  if (delta < 0) return ` <span class="rank-down">▼${-delta}</span>`;
  return '';
}

/** Link to the profile page of a subnet; pageLinks.js adds the language. `inner` is finished HTML. */
export const subnetLink = (netuid, inner) => `<a class="sn-link" href="/subnet/${Number(netuid)}" data-page="/subnet/${Number(netuid)}">${inner}</a>`;

/**
 * Days with a real decentralization score. Before 28 November 2026 the emission shares behind it were
 * frozen or missing and a fixed 50 took their place: the jump on that day is no change in the network.
 */
export const scoredDays = entries => (Array.isArray(entries) ? entries : []).filter(e => e?.date >= '2026-11-28');
