// ===== Alpha Pressure Display Module (ES6) =====
// Shows subnet alpha token buying/selling pressure with filters and favorites

import { esc, updatedText, subnetLink } from './shared.js';

const FAVORITES_KEY = 'alphaPressure_favorites';
const DISPLAY_LIMIT_KEY = 'alphaPressure_limit';

/**
 * Get favorites from localStorage
 */
function getFavorites() {
  try {
    return JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]');
  } catch {
    return [];
  }
}

/**
 * Save favorites to localStorage
 */
function saveFavorites(favorites) {
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
}

/**
 * Toggle favorite status for a netuid
 */
function toggleFavorite(netuid) {
  const favorites = getFavorites();
  const idx = favorites.indexOf(netuid);
  if (idx >= 0) {
    favorites.splice(idx, 1);
  } else {
    favorites.push(netuid);
  }
  saveFavorites(favorites);
  return favorites;
}

/**
 * Initialize Alpha Pressure Card with filters and favorites
 */
export function initAlphaPressureCard() {
  const container = document.getElementById('alphaPressureCard');
  if (!container) return;

  // Store state
  let currentFilter = 'all';
  let searchQuery = '';
  let allData = [];
  let apiTimestamp = null;
  let showExpanded = false;

  // Setup filter buttons
  const filterBtns = container.querySelectorAll('.filter-btn');
  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.filter;
      renderTable(allData, currentFilter, showExpanded, apiTimestamp, searchQuery);
    });
  });

  // Setup search input
  const searchInput = container.querySelector('#alphaPressureSearch');
  if (searchInput) {
    let debounceTimer;
    searchInput.addEventListener('input', (e) => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        searchQuery = e.target.value.trim().toLowerCase();
        renderTable(allData, currentFilter, showExpanded, apiTimestamp, searchQuery);
      }, 150);
    });

    // Clear search on Escape
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        searchInput.value = '';
        searchQuery = '';
        renderTable(allData, currentFilter, showExpanded, apiTimestamp, searchQuery);
      }
    });
  }

  // Load data
  loadAlphaPressureData().then(result => {
    allData = result.subnets;
    apiTimestamp = result.timestamp;
    renderTable(allData, currentFilter, showExpanded, apiTimestamp, searchQuery);
  });

  // Show more / less. One listener on the table body: the row is rebuilt on every render.
  document.getElementById('alphaPressureList')?.addEventListener('click', (e) => {
    if (!e.target.closest?.('.expand-btn')) return;
    showExpanded = !showExpanded;
    renderTable(allData, currentFilter, showExpanded, apiTimestamp, searchQuery);
  });
}

/**
 * Fetch Alpha Pressure data from API
 */
async function loadAlphaPressureData() {
  try {
    const res = await fetch('/api/alpha_pressure?limit=150');
    if (!res.ok) throw new Error('Failed to fetch');
    const data = await res.json();
    return {
      subnets: data.subnets || [],
      timestamp: data.flow_updated || null
    };
  } catch (err) {
    console.error('Error loading alpha pressure:', err);
    return { subnets: [], timestamp: null };
  }
}

/**
 * Render the table based on current filter and search
 */
function renderTable(subnets, filter = 'all', expanded = false, timestamp = null, searchQuery = '') {
  const displayList = document.getElementById('alphaPressureList');
  const summaryEl = document.getElementById('alphaPressureSummary');
  const updateEl = document.getElementById('alphaPressureUpdate');
  if (!displayList) return;

  // Rows without flow data (status 'no_data', pressure null) cannot be ranked or formatted.
  subnets = subnets.filter(s => s.alpha_pressure_30d !== null && s.alpha_pressure_30d !== undefined);
  if (subnets.length === 0) {
    displayList.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;">TAO flow data is temporarily unavailable.</td></tr>';
    if (summaryEl) summaryEl.innerHTML = '';
    return;
  }

  const favorites = getFavorites();
  const limit = expanded ? 30 : 10;  // 5+5 default, 15+15 expanded

  // Apply search filter first
  let searchedSubnets = subnets;
  if (searchQuery) {
    searchedSubnets = subnets.filter(s => {
      const name = (s.name || '').toLowerCase();
      const netuid = String(s.netuid);
      return name.includes(searchQuery) || netuid.includes(searchQuery);
    });
  }

  // Filter and prepare data
  let displayData = [];

  // If searching, show all matches sorted by pressure
  if (searchQuery) {
    displayData = [...searchedSubnets].sort((a, b) => a.alpha_pressure_30d - b.alpha_pressure_30d);
  } else if (filter === 'all') {
    // Show mix: worst sellers + best buyers
    const sorted = [...searchedSubnets].sort((a, b) => a.alpha_pressure_30d - b.alpha_pressure_30d);
    const worst = sorted.slice(0, Math.ceil(limit / 2));
    const best = sorted.slice(-Math.ceil(limit / 2)).reverse();
    displayData = [...worst, { separator: true }, ...best];
  } else if (filter === 'favorites') {
    displayData = searchedSubnets.filter(s => favorites.includes(s.netuid));
  } else if (filter === 'buying') {
    // Buying: >= 0% (positive = market absorbs emissions)
    displayData = searchedSubnets
      .filter(s => s.alpha_pressure_30d >= 0)
      .sort((a, b) => b.alpha_pressure_30d - a.alpha_pressure_30d)
      .slice(0, limit);
  } else if (filter === 'selling') {
    // Selling: < 0% (negative = net selling beyond emissions)
    displayData = searchedSubnets
      .filter(s => s.alpha_pressure_30d < 0)
      .sort((a, b) => a.alpha_pressure_30d - b.alpha_pressure_30d)
      .slice(0, limit);
  } else if (filter === 'sales') {
    // Owners who sold more than 30% of their emission share (moderate, high, aggressive)
    displayData = searchedSubnets
      .filter(s => s.owner_dump_score !== null && s.owner_dump_score > 30)
      .sort((a, b) => b.owner_dump_score - a.owner_dump_score);
  }

  if (displayData.length === 0) {
    let emptyMsg = 'No data available';
    if (searchQuery) emptyMsg = `No subnets matching "${esc(searchQuery)}"`;
    else if (filter === 'favorites') emptyMsg = 'No favorites yet. Click ★ to add.';
    else if (filter === 'sales') emptyMsg = 'No notable owner sales.';
    displayList.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:20px;">${emptyMsg}</td></tr>`;
    return;
  }

  const rows = displayData.map(s => {
    // Separator row
    if (s.separator) {
      return `<tr class="separator-row"><td colspan="7">─── Most buying ───</td></tr>`;
    }

    const isFavorite = favorites.includes(s.netuid);
    const pressure = s.alpha_pressure_30d;
    const pressureFormatted = pressure >= 0 ? `+${pressure.toFixed(0)}%` : `${pressure.toFixed(0)}%`;

    // Format flows with color
    const flow7d = s.net_flow_7d_tao || 0;
    const flow30d = s.net_flow_30d_tao || 0;
    const flow7dFormatted = flow7d >= 0 ? `+${Math.round(flow7d).toLocaleString('en-US')}` : Math.round(flow7d).toLocaleString('en-US');
    const flow30dFormatted = flow30d >= 0 ? `+${Math.round(flow30d).toLocaleString('en-US')}` : Math.round(flow30d).toLocaleString('en-US');
    const flow7dClass = flow7d >= 0 ? 'flow-positive' : 'flow-negative';
    const flow30dClass = flow30d >= 0 ? 'flow-positive' : 'flow-negative';

    // Color class based on pressure (simple: positive = green, negative = red)
    const pressureClass = pressure >= 0 ? 'pressure-buying' : 'pressure-selling';

    // Owner dump indicator - show both 30d and 90d scores
    const ownerDumpScore = s.owner_dump_score;  // Primary (90d based)
    const ownerDumpScore30d = s.owner_dump_score_30d;
    const ownerDumpScore90d = s.owner_dump_score_90d || ownerDumpScore;
    const ownerDumpStatus = s.owner_dump_status || '';
    let ownerDumpClass = 'owner-unknown';
    let ownerDumpDisplay = '—';

    if (ownerDumpScore !== null && ownerDumpScore !== undefined) {
      // Show both scores: 90d | 30d
      const score30 = Math.round(ownerDumpScore30d || 0);
      const score90 = Math.round(ownerDumpScore90d || 0);

      if (ownerDumpScore > 30) {
        // Notable: show emoji + both scores
        ownerDumpDisplay = `${score90}%<span class="owner-30d">/${score30}%</span>`;
        if (ownerDumpStatus === 'moderate') ownerDumpClass = 'owner-moderate';
        else if (ownerDumpStatus === 'high') ownerDumpClass = 'owner-high';
        else if (ownerDumpStatus === 'aggressive') ownerDumpClass = 'owner-aggressive';
      } else {
        // Healthy: show checkmark + scores
        ownerDumpDisplay = `${score90}%<span class="owner-30d">/${score30}%</span>`;
        ownerDumpClass = 'owner-healthy';
      }
    }

    // Owner tooltip with 30d + 90d scores and exchange info
    const exchangesUsed = s.owner_exchanges_used || [];
    const score30d = s.owner_dump_score_30d;
    const score90d = s.owner_dump_score_90d || ownerDumpScore;
    const outflow30d = s.owner_outflow_30d_tao || 0;
    const outflow90d = s.owner_outflow_90d_tao || 0;
    const ownerTooltip = ownerDumpScore !== null
      ? `Owner Sell Ratio:\nEstimated at the current emission\n• 90d: ${Math.round(score90d)}% (${Math.round(outflow90d)}τ)\n• 30d: ${Math.round(score30d || 0)}% (${Math.round(outflow30d)}τ)\nTo CEX: ${s.owner_to_exchange_90d_tao || s.owner_to_exchange_tao || 0}τ${exchangesUsed.length ? '\nExchanges: ' + exchangesUsed.join(', ') : ''}`
      : 'Owner data not available';

    return `<tr data-netuid="${s.netuid}">
      <td class="fav-col">
        <button class="fav-btn ${isFavorite ? 'active' : ''}" data-netuid="${s.netuid}" title="Add to favorites">
          ${isFavorite ? '★' : '☆'}
        </button>
      </td>
      <td class="subnet-col">
        ${subnetLink(s.netuid, `<span class="subnet-name">${esc(s.name)}</span>`)}
        <span class="subnet-id">SN${s.netuid}</span>
      </td>
      <td class="flow-col ${flow7dClass}">${flow7dFormatted}</td>
      <td class="flow-col ${flow30dClass}">${flow30dFormatted}</td>
      <td class="pressure-col ${pressureClass}"><span class="cx-dot ${pressure >= 0 ? 'up' : 'down'}" aria-hidden="true"></span> ${pressureFormatted}</td>
      <td class="owner-col ${ownerDumpClass}" title="${esc(ownerTooltip)}">${ownerDumpDisplay}</td>
      <td class="trend-col">${({ improving: '<span class="cx-trend up" title="Improving">↗</span>', declining: '<span class="cx-trend down" title="Declining">↘</span>', reversing: '<span class="cx-trend warn" title="Reversing">⟲</span>' })[s.trend] || ''}</td>
    </tr>`;
  }).join('');

  // Add expand/collapse row
  const totalCount = filter === 'all' ? subnets.length : displayData.filter(s => !s.separator).length;
  const showingCount = displayData.filter(s => !s.separator).length;
  const expandRow = totalCount > limit ? `
    <tr class="expand-row">
      <td colspan="7" style="text-align:center;padding:8px;">
        <button type="button" class="expand-btn" aria-expanded="${expanded}">
          ${expanded ? '▲ Show Less' : `▼ Show More (${totalCount} total)`}
        </button>
      </td>
    </tr>
  ` : '';

  displayList.innerHTML = rows + expandRow;

  // Add click handlers for favorite buttons
  displayList.querySelectorAll('.fav-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const netuid = parseInt(btn.dataset.netuid);
      const newFavorites = toggleFavorite(netuid);
      const isNowFavorite = newFavorites.includes(netuid);
      btn.classList.toggle('active', isNowFavorite);
      btn.textContent = isNowFavorite ? '★' : '☆';
      updateFavoritesCount(subnets);
    });
  });

  // Update summary (simple: buying vs selling)
  if (summaryEl) {
    const buying = subnets.filter(s => s.alpha_pressure_30d >= 0).length;
    const selling = subnets.filter(s => s.alpha_pressure_30d < 0).length;
    summaryEl.innerHTML = `
      <span class="summary-item summary-good" title="Buying (≥0% - market absorbs emissions)"><span class="cx-dot up" aria-hidden="true"></span> ${buying}</span>
      <span class="summary-item summary-bad" title="Selling (<0% - net selling beyond emissions)"><span class="cx-dot down" aria-hidden="true"></span> ${selling}</span>
    `;
  }

  // Update timestamp
  if (updateEl) updateEl.textContent = updatedText(timestamp);

  updateFavoritesCount(subnets);
}

/**
 * Update the favorites count badge
 */
function updateFavoritesCount(subnets) {
  const favBtn = document.querySelector('.filter-btn[data-filter="favorites"]');
  if (favBtn) {
    const favorites = getFavorites();
    const count = subnets.filter(s => favorites.includes(s.netuid)).length;
    const badge = favBtn.querySelector('.fav-count') || document.createElement('span');
    badge.className = 'fav-count';
    badge.textContent = count > 0 ? ` (${count})` : '';
    if (!favBtn.querySelector('.fav-count')) {
      favBtn.appendChild(badge);
    }
  }
}

/**
 * Legacy function for backwards compatibility
 */
export async function loadAlphaPressureDisplay(displayList, options = {}) {
  if (!displayList) return;
  initAlphaPressureCard();
}
