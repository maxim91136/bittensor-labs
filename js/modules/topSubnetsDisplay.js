// ===== Top Subnets Display Module (ES6) =====
// Display card showing top 10 subnets with toggle views: Emissions, Market Cap, Hybrid

import { esc, formatCompact, formatUsd, updatedText, fetchAgo, rankMap, rankDelta, rankArrow, subnetLink } from './shared.js';

// Module state
let currentView = 'emissions';
let proUnlocked = false; // Easter egg: fake paywall
let cachedData = {
  topSubnets: [],
  alphaPrices: {},
  predictions: [],
  emissionAgo: {},   // rank maps one and seven days ago, by emission
  mcapAgo: {},       // the same by market cap
  taoPrice: null,
  lastUpdated: null
};

/**
 * Fetch all required data for all views
 */
async function fetchAllData() {
  const [currentRes, emissionAgo, alphaRes, predictionsRes, taostatsRes, mcapAgo] = await Promise.all([
    fetch('/api/top_subnets'),
    fetchAgo('/api/top_subnets_history', ['1d', '7d']),
    fetch('/api/alpha_prices'),
    fetch('/api/subnet_predictions?top_n=20'),
    fetch('/api/taostats'),
    fetchAgo('/api/mcap_history', ['1d', '7d'])
  ]);

  // Top subnets (emissions)
  if (currentRes.ok) {
    const data = await currentRes.json();
    cachedData.topSubnets = (data.top_subnets || []).filter(s => Number(s.netuid) !== 0);  // SN0 is the root network, not a subnet
    cachedData.lastUpdated = data.last_updated || null;
  }

  // Alpha prices (market cap)
  if (alphaRes.ok) {
    const data = await alphaRes.json();
    cachedData.alphaPrices = {};
    (data.subnets || []).forEach(s => {
      cachedData.alphaPrices[s.netuid] = s;
    });
  }

  // Predictions (hybrid)
  if (predictionsRes.ok) {
    const data = await predictionsRes.json();
    cachedData.predictions = data.predictions || [];
  }

  // Rank changes: each view is compared with its own ranking
  const maps = snaps => ({ d1: rankMap(snaps.ago['1d']), d7: rankMap(snaps.ago['7d']) });
  cachedData.emissionAgo = maps(emissionAgo);
  cachedData.mcapAgo = maps(mcapAgo);

  // TAO price for USD conversion
  if (taostatsRes.ok) {
    const data = await taostatsRes.json();
    cachedData.taoPrice = data.price || null;
  }
}

/**
 * Get sorted data based on current view
 */
function getSortedData() {
  const alphaPrices = cachedData.alphaPrices;

  // Build predictions lookup for momentum data
  const predictionsMap = {};
  cachedData.predictions.forEach(p => {
    predictionsMap[p.netuid] = p;
  });

  if (currentView === 'emissions') {
    // Use top_subnets data (already sorted by emission)
    return cachedData.topSubnets.slice(0, 10).map((subnet, idx) => ({
      rank: idx + 1,
      netuid: subnet.netuid,
      name: subnet.subnet_name || subnet.taostats_name || `SN${subnet.netuid}`,
      share: ((subnet.taostats_emission_share || 0) * 100).toFixed(2),
      daily: (subnet.estimated_emission_daily || 0).toFixed(2),
      alpha: alphaPrices[subnet.netuid] || {},
      trend: predictionsMap[subnet.netuid]?.trend_indicators
    }));
  }

  if (currentView === 'mcap') {
    // Sort alpha prices by market cap
    const sorted = Object.values(alphaPrices)
      .filter(s => s.market_cap_tao && s.market_cap_tao > 0)
      .sort((a, b) => (b.market_cap_tao || 0) - (a.market_cap_tao || 0))
      .slice(0, 10);

    // alpha_prices now includes emission data merged from top_subnets KV
    // Fallback to topSubnets for any missing data
    const topSubnetsMap = {};
    cachedData.topSubnets.forEach(s => {
      topSubnetsMap[s.netuid] = s;
    });

    return sorted.map((alpha, idx) => {
      // Primary source: emission data merged into alpha_prices
      // Fallback: topSubnets data for subnets in top emissions
      const fallback = topSubnetsMap[alpha.netuid] || {};
      const emissionShare = alpha.emission_share ?? fallback.taostats_emission_share ?? 0;
      const emissionDaily = alpha.emission_daily ?? fallback.estimated_emission_daily ?? 0;

      return {
        rank: idx + 1,
        netuid: alpha.netuid,
        name: alpha.name || fallback.subnet_name || `SN${alpha.netuid}`,
        share: (emissionShare * 100).toFixed(2),
        daily: emissionDaily.toFixed(2),
        alpha: alpha,
        trend: predictionsMap[alpha.netuid]?.trend_indicators
      };
    });
  }

  if (currentView === 'hybrid') {
    // Use prediction probabilities
    const predictions = cachedData.predictions.slice(0, 10);

    return predictions.map((pred, idx) => {
      const alpha = alphaPrices[pred.netuid] || {};
      return {
        rank: idx + 1,
        netuid: pred.netuid,
        name: pred.subnet_name || `SN${pred.netuid}`,
        probability: pred.probability,
        daily: pred.current_emission_daily ? pred.current_emission_daily.toFixed(2) : '-',
        alpha: alpha,
        trend: pred.trend_indicators
      };
    });
  }

  return [];
}

/**
 * Update table header based on view
 */
function updateTableHeader() {
  const shareHeader = document.querySelector('.subnets-display-table th.share-col');
  if (!shareHeader) return;

  if (currentView === 'hybrid') {
    shareHeader.textContent = '→#1';
    shareHeader.classList.add('prob-header');
  } else {
    shareHeader.textContent = 'Share';
    shareHeader.classList.remove('prob-header');
  }
}

/**
 * Titles above the ranks: champion, second, third, challengers (4 and 5), contenders (from 6)
 */
const crownIcon = `<svg class="champion-crown-icon" viewBox="0 0 24 20" fill="currentColor" aria-hidden="true"><path d="M2 16h20v3H2v-3zm1-1L5 6l4 5 3-8 3 8 4-5 2 9H3z"/></svg>`;
const medalIcon = `<svg class="champion-medal-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 2h4l1 4 1-4h4l-3 7.3a7 7 0 1 1-4 0L7 2zm5 9.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z"/></svg>`;

const championTitles = {
  1: { title: `${crownIcon} CHAMPION`, class: 'champion-first' },
  2: { title: `${medalIcon} SECOND PLACE`, class: 'champion-second' },
  3: { title: `${medalIcon} THIRD PLACE`, class: 'champion-third' },
  4: { title: 'CHALLENGERS', class: 'champion-challenger' },
  6: { title: 'CONTENDERS', class: 'champion-contender' }
};

/**
 * Render the table rows
 */
function renderTable(displayList) {
  const data = getSortedData();
  const ago = currentView === 'mcap' ? cachedData.mcapAgo : cachedData.emissionAgo;

  // Update header for current view
  updateTableHeader();

  if (data.length === 0) {
    displayList.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;">No data available</td></tr>';
    return;
  }

  const taoPrice = cachedData.taoPrice || 0;

  const rows = data.map(item => {
    // For hybrid view: blur rows 4-10 (teaser mode) - unless unlocked
    const isBlurred = currentView === 'hybrid' && item.rank > 3 && !proUnlocked;

    // Title row above ranks 1, 2, 3, 4 and 6
    let championRow = '';
    if (championTitles[item.rank]) {
      const champ = championTitles[item.rank];
      const titleBlurClass = isBlurred ? ' blurred-row' : '';
      championRow = `<tr class="champion-title-row ${champ.class}${titleBlurClass}">
        <td colspan="7">${champ.title}</td>
      </tr>`;
    }
    const alphaPrice = item.alpha.alpha_price ? item.alpha.alpha_price.toFixed(4) : '-';
    const taoInPool = formatCompact(item.alpha.tao_in_pool);
    const marketCapTao = item.alpha.market_cap_tao || 0;
    const marketCap = formatCompact(marketCapTao);
    const marketCapUsd = taoPrice ? formatUsd(marketCapTao * taoPrice) : '';

    // Arrow: rank change over about 24 hours. Not in the hybrid view, whose order is the model's own.
    const changeHtml = currentView === 'hybrid' ? '' : rankArrow(rankDelta(ago.d1, item.netuid, item.rank));

    // 7 days. Hybrid: the emission rank movement the model worked with.
    const rankDelta7d = (currentView === 'hybrid'
      ? item.trend?.rank_delta_7d
      : rankDelta(ago.d7, item.netuid, item.rank)) || 0;
    let rank7dHtml = '';
    if (rankDelta7d !== 0) {
      const sign = rankDelta7d > 0 ? '+' : '';
      const colorClass = rankDelta7d > 0 ? 'rank-7d-up' : 'rank-7d-down';
      rank7dHtml = `<div class="rank-7d ${colorClass}">7d: ${sign}${rankDelta7d}</div>`;
    }

    // Third column: Share (%) or Probability (%) depending on view
    let thirdColValue, thirdColClass;
    if (currentView === 'hybrid') {
      thirdColValue = item.probability ? `${(item.probability * 100).toFixed(1)}%` : '-';
      thirdColClass = 'share-col prob-col';
    } else {
      thirdColValue = `${item.share}%`;
      thirdColClass = 'share-col';
    }

    // Market cap view: subnets that currently receive no emission are marked
    const isZeroEmission = currentView === 'mcap' && parseFloat(item.daily) === 0;

    // Momentum indicator for strong movers (2+ rank change in 7d)
    // Uses rankDelta7d which is already calculated per-view above
    let momentumClass = '';
    if (rankDelta7d >= 2) {
      momentumClass = 'momentum-up';
    } else if (rankDelta7d <= -2) {
      momentumClass = 'momentum-down';
    }

    // Build row classes
    let rowClass = '';
    if (isBlurred) rowClass = 'blurred-row';
    else if (isZeroEmission) rowClass = 'zero-emission-row';
    if (momentumClass) rowClass += ' ' + momentumClass;

    // Warning indicator for zero emission subnets
    const emissionWarning = isZeroEmission ? ' <span class="emission-warning" title="No emission at the moment">!</span>' : '';

    return `${championRow}<tr class="${rowClass}">
      <td class="rank-col">${item.rank}${changeHtml}${rank7dHtml}</td>
      <td class="subnet-col">${subnetLink(item.netuid, `<span class="sn-id">SN${item.netuid}</span> ${esc(item.name)}`)}${emissionWarning}</td>
      <td class="${thirdColClass}">${thirdColValue}</td>
      <td class="daily-col">${isZeroEmission ? '<span class="zero-emission">0.00τ</span>' : item.daily + 'τ'}</td>
      <td class="price-col">${alphaPrice === '-' ? '-' : alphaPrice + 'τ'}</td>
      <td class="pool-col">${taoInPool === '-' ? '-' : taoInPool + 'τ'}</td>
      <td class="mcap-col">${marketCap === '-' ? '-' : `${marketCap}τ${marketCapUsd ? ` <span class="mcap-usd">(${marketCapUsd})</span>` : ''}`}</td>
    </tr>`;
  }).join('');

  // Add Pro overlay after row 3 for hybrid view (unless unlocked)
  if (currentView === 'hybrid' && data.length > 3 && !proUnlocked) {
    const proOverlay = `<tr class="pro-overlay-row">
      <td colspan="7">
        <div class="pro-overlay" id="proOverlayBtn" style="cursor:pointer;">
          <span class="pro-badge">PRO</span>
          <span class="pro-text">Unlock full ML predictions <span class="pro-joke">[jk, just click → this is open source]</span></span>
        </div>
      </td>
    </tr>`;
    // Insert after 3rd data row (accounting for title rows)
    // Ranks 1-3 each have title + data = 6 </tr> tags total
    const rowsArray = rows.split('</tr>');
    rowsArray.splice(6, 0, '</tr>' + proOverlay);
    displayList.innerHTML = rowsArray.join('</tr>');

    // Add click handler to unlock
    const overlayBtn = document.getElementById('proOverlayBtn');
    if (overlayBtn) {
      overlayBtn.addEventListener('click', () => {
        proUnlocked = true;
        renderTable(displayList);
      });
    }
  } else {
    displayList.innerHTML = rows;
  }
}

/**
 * Handle view toggle
 */
function setupViewToggle(displayList) {
  const toggleContainer = document.getElementById('subnetsViewToggle');
  if (!toggleContainer) return;

  toggleContainer.addEventListener('click', (e) => {
    const btn = e.target.closest('.toggle-btn');
    if (!btn) return;

    const view = btn.dataset.view;
    if (view === currentView) return;

    // Update active state
    toggleContainer.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    // Switch view
    currentView = view;
    renderTable(displayList);
  });
}

/**
 * Load and display top 10 subnets with ranking changes and alpha prices
 * @param {HTMLElement} displayList - The tbody element to populate
 */
export async function loadTopSubnetsDisplay(displayList) {
  if (!displayList) return;

  try {
    await fetchAllData();
    renderTable(displayList);

    // Update timestamp from API data
    const updateEl = document.getElementById('subnetsUpdate');
    if (updateEl) updateEl.textContent = updatedText(cachedData.lastUpdated);
  } catch (err) {
    console.error('Error loading top subnets for display:', err);
    displayList.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;">Error loading subnet data</td></tr>';
  }
}

/**
 * Initialize top subnets display card
 * @returns {Function|null} The refresh function, or null if elements not found
 */
export function initTopSubnetsDisplay() {
  const displayTable = document.getElementById('topSubnetsDisplayTable');
  const displayList = document.getElementById('topSubnetsDisplayList');

  if (!displayTable || !displayList) return null;

  // Setup view toggle buttons
  setupViewToggle(displayList);

  // Initial load
  loadTopSubnetsDisplay(displayList);

  // Return the refresh function for external use
  return () => loadTopSubnetsDisplay(displayList);
}
