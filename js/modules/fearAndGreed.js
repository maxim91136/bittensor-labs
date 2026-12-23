// ===== Fear & Greed UI Module (ES6) =====
// Value, class, history and source tooltip of the card

import { fetchFearAndGreed } from './api.js';
import { esc } from './shared.js';

/**
 * Map F&G classification to CSS class
 */
export function mapFngToClass(classification) {
  if (!classification) return 'fng-neutral';
  const c = String(classification).toLowerCase();
  if (c.includes('fear')) return 'fng-red';
  if (c.includes('greed')) return 'fng-green';
  if (c.includes('neutral')) return 'fng-yellow';
  return 'fng-yellow';
}

/**
 * Update Fear & Greed display with latest data
 */
export async function updateFearAndGreed() {
  const infoBadge = document.getElementById('fngInfo');
  const data = await fetchFearAndGreed();

  // Store globally for API status tooltip
  window._fearAndGreed = data;

  if (!data || !data.current) {
    return;
  }

  const cur = data.current;
  const value = cur.value != null && cur.value !== '' ? Number(cur.value) : null;

  // Color class
  const card = document.getElementById('fngCard');
  if (card) {
    card.classList.remove('fng-red','fng-yellow','fng-green');
    card.classList.add(mapFngToClass(cur.value_classification));
  }

  // Tooltip: show sources + last-updated (hybrid: CMC current + Alternative.me historical)
  let cmcTs = cur.timestamp || null;
  let altTs = data.yesterday?.timestamp || null;

  // Convert unix seconds to ms if needed
  if (altTs && typeof altTs === 'string' && altTs.length === 10 && !isNaN(Number(altTs))) {
    altTs = Number(altTs) * 1000;
  }

  // Build tooltip based on source
  let tooltipText;
  if (data._source === 'coinmarketcap') {
    // Hybrid mode: CMC current + Alternative.me historical
    const cmcUpdated = cmcTs ? new Date(cmcTs).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
    const altUpdated = altTs ? new Date(altTs).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
    tooltipText = `Current: CoinMarketCap\nUpdated: ${cmcUpdated}\n\nHistorical: Alternative.me\nUpdated: ${altUpdated}`;
  } else {
    // Pure Alternative.me mode
    const updatedText = altTs ? new Date(altTs).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
    tooltipText = `Source: Alternative.me\n\nLast updated: ${updatedText}`;
  }
  try { if (infoBadge) infoBadge.setAttribute('data-tooltip', tooltipText); } catch (e) {}

  // Now → Yesterday → Week → Month
  const entries = {};
  if (data.last_month) entries['Month'] = data.last_month;
  if (data.last_week) entries['Week'] = data.last_week;
  if (data.yesterday) entries['Yesterday'] = data.yesterday;
  entries['Now'] = cur;

  renderCleanFng(value, cur.value_classification, order_entries(entries));
}

function order_entries(entries) {
  return ['Now', 'Yesterday', 'Week', 'Month'].filter(k => entries[k]).map(k => [k, entries[k]]);
}

// Plain gauge for the redesigned card: big value, label, scale bar, four past values
function renderCleanFng(value, label, rows) {
  const body = document.querySelector('#fngCard .fng-card-body');
  if (!body) return;
  let box = document.getElementById('cxFng');
  if (!box) {
    box = document.createElement('div');
    box.id = 'cxFng';
    box.className = 'cx-fng';
    body.prepend(box);
  }
  const ok = typeof value === 'number' && !isNaN(value);
  const pct = ok ? Math.max(0, Math.min(100, value)) : 0;
  const tone = v => (v < 25 ? 'xfear' : v < 45 ? 'fear' : v <= 55 ? 'neutral' : v <= 75 ? 'greed' : 'xgreed');
  box.innerHTML = `
    <div class="cx-fng-top">
      <span class="cx-fng-value cx-fng-${ok ? tone(pct) : 'neutral'}">${ok ? Math.round(pct) : '—'}</span>
      <span class="cx-fng-label">${esc(label || '—')}</span>
    </div>
    <div class="cx-fng-scale" aria-hidden="true"><span class="cx-fng-marker" style="left:${pct}%"></span></div>
    <div class="cx-fng-ticks" aria-hidden="true"><span>0</span><span>50</span><span>100</span></div>
    <ul class="cx-fng-history">${rows.map(([k, e]) => `<li><span class="cx-fng-h-label">${k}</span><span class="cx-fng-h-val cx-fng-${tone(Number(e.value))}">${esc(e.value)}</span></li>`).join('')}</ul>`;
}
