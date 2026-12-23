// ===== Newcomers Display Module (ES6) =====
// Talent Scouting: Rising subnets with strong momentum

import { esc, formatCompact, formatUsd, updatedText, fetchAgo, rankMap, rankDelta, subnetLink } from './shared.js';

/**
 * Zone of a subnet by its share of the daily emission. The limits are our own reading aid:
 * from 1.0 % high, from 0.5 % medium, from 0.2 % low, below that very low.
 */
function getEmissionHealth(sharePct) {
  const share = parseFloat(sharePct) || 0;
  if (share >= 1.0) return { zone: 'healthy', icon: '<span class="cx-dot healthy" aria-hidden="true"></span>', label: 'High share', class: 'emission-healthy' };
  if (share >= 0.5) return { zone: 'rising', icon: '<span class="cx-dot rising" aria-hidden="true"></span>', label: 'Medium share', class: 'emission-rising' };
  if (share >= 0.2) return { zone: 'struggling', icon: '<span class="cx-dot struggling" aria-hidden="true"></span>', label: 'Low share', class: 'emission-struggling' };
  return { zone: 'critical', icon: '<span class="cx-dot critical" aria-hidden="true"></span>', label: 'Very low share', class: 'emission-critical' };
}

// Newcomer criteria thresholds
const NEWCOMER_CRITERIA = {
  minRank: 11,               // Only subnets ranked 11+ (outside top 10)
  minRankImprovement: 1,     // >= 1 rank improvement in 7d
  minPoolLiquidity: 5000     // > 5K TAO in pool (real traction)
};

// Owner sales: share of the owner's 18 % emission share that was sold (90 days)
const DUMP_SCORE_THRESHOLDS = {
  aggressive: 100,  // above 100 %: left out of the list
  warning: 70       // above 70 %: marked
};

// PRO unlock state
let proUnlocked = false;

// Icons for newcomers
const starIcon = `<svg class="newcomer-star-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>`;
const fireIcon = `<svg class="newcomer-fire-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M12 23c-4.97 0-9-3.58-9-8 0-2.52 1.17-5.06 3-7.5 1.09-1.45 2.41-2.74 3.8-3.8.36-.27.84-.22 1.14.12.3.34.32.84.05 1.21-.84 1.14-1.4 2.43-1.67 3.47 1.1-.91 2.5-1.5 4.18-1.5 4.14 0 7.5 3.58 7.5 8s-3.58 8-8 8z"/></svg>`;
const chartIcon = `<svg class="newcomer-chart-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M3 13h2v8H3v-8zm6-6h2v14H9V7zm6-4h2v18h-2V3zm6 8h2v10h-2V11z"/></svg>`;
const hourglassIcon = `<svg class="newcomer-hourglass-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M6 2v6h.01L6 8.01 10 12l-4 4 .01.01H6V22h12v-5.99h-.01L18 16l-4-4 4-3.99-.01-.01H18V2H6zm10 14.5V20H8v-3.5l4-4 4 4zm-4-5l-4-4V4h8v3.5l-4 4z"/></svg>`;
const fallenAngelIcon = `<svg class="newcomer-fallen-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>`;

// Prospect titles - for confirmed rising talents
const prospectTitles = {
  1: { title: `${starIcon} TOP PROSPECT`, class: 'prospect-top' },
  2: { title: `${fireIcon} HOT PROSPECTS`, class: 'prospect-hot' },
  4: { title: `${chartIcon} PROSPECTS`, class: 'prospect-rising' }
};

/**
 * Share of the daily emission seven days ago, from the snapshot itself: value / sum of all values.
 * Returns { netuid: { oldShare, delta, trend } } in percentage points.
 */
function buildEmissionTrendMap(weekAgo, subnets) {
  const entries = weekAgo?.entries || [];
  const total = entries.reduce((sum, e) => sum + (Number(e.value) || 0), 0);
  if (!total) return {};
  const old = Object.fromEntries(entries.map(e => [String(e.id), (Number(e.value) || 0) / total * 100]));

  const map = {};
  for (const subnet of subnets) {
    const oldShare = old[String(subnet.netuid)];
    const share = (subnet.taostats_emission_share || 0) * 100;
    if (oldShare === undefined || !share) continue;
    const delta = share - oldShare;
    map[subnet.netuid] = { oldShare, delta, trend: delta >= 0.05 ? 'rising' : delta <= -0.05 ? 'falling' : 'stable' };
  }
  return map;
}

/**
 * Sort the subnets outside the top 10 into rising and falling ones.
 * weekAgo: snapshot of the emission ranking seven days ago (null = not available)
 * peaks:   best rank of every subnet over the stored history
 * sales:   { netuid: owner sell ratio over 90 days in percent }
 * forSale: netuids whose owner has scheduled a transfer
 */
export function identifyNewcomers({ subnets, alphaPrices, weekAgo, peaks, sales = {}, forSale = [] }) {
  const oldRanks = rankMap(weekAgo);
  const trends = buildEmissionTrendMap(weekAgo, subnets);
  const prospects = [];
  const fallenAngels = [];

  subnets.forEach((subnet, idx) => {
    const { netuid } = subnet;
    const rank = idx + 1;
    const alpha = alphaPrices[netuid] || {};
    const poolLiquidity = alpha.tao_in_pool || 0;
    const sold = sales[netuid] ?? null;
    if (rank < NEWCOMER_CRITERIA.minRank || poolLiquidity < NEWCOMER_CRITERIA.minPoolLiquidity) return;
    if (forSale.includes(Number(netuid))) return;
    if (sold !== null && sold > DUMP_SCORE_THRESHOLDS.aggressive) return;

    const share = ((subnet.taostats_emission_share || 0) * 100).toFixed(2);
    const peakRank = peaks?.[netuid];
    const ranked = Number(subnet.taostats_emission_share) > 0; // without emission the place is only the order of the list
    const entry = {
      rank,
      ranked,
      netuid,
      name: subnet.subnet_name || subnet.taostats_name || `SN${netuid}`,
      share,
      emissionHealth: getEmissionHealth(share),
      emissionTrend: trends[netuid] || null,
      rank7dDelta: rankDelta(oldRanks, netuid, rank) ?? null,
      poolLiquidity,
      marketCapTao: alpha.market_cap_tao || 0,
      isDeepUnderdog: rank >= 30,
      isFallenGiant: Boolean(peakRank && peakRank <= 10 && rank >= 30),
      peakRank,
      ownerDumpScore: sold,
      hasWarningDump: sold !== null && sold > DUMP_SCORE_THRESHOLDS.warning
    };

    if (!oldRanks) { if (ranked) prospects.push(entry); }       // no comparison yet: show as a watch list
    else if (entry.isFallenGiant) fallenAngels.push(entry);     // regardless of the last week
    else if (ranked && entry.rank7dDelta >= NEWCOMER_CRITERIA.minRankImprovement) prospects.push(entry);
    else if (entry.rank7dDelta <= -NEWCOMER_CRITERIA.minRankImprovement) fallenAngels.push(entry);
  });

  if (oldRanks) {
    const score = e => e.rank7dDelta * (e.isDeepUnderdog ? 1.5 : 1);
    prospects.sort((a, b) => score(b) - score(a));
    // Former top-10 subnets first, the deepest fall on top; then the largest loss within the week
    const fall = e => e.rank - e.peakRank;
    fallenAngels.sort((a, b) => (b.isFallenGiant - a.isFallenGiant)
      || (a.isFallenGiant ? fall(b) - fall(a) : a.rank7dDelta - b.rank7dDelta));
  } else {
    prospects.sort((a, b) => b.poolLiquidity - a.poolLiquidity);
  }

  return { prospects: prospects.slice(0, 5), fallenAngels: fallenAngels.slice(0, 3), isCollectingData: !oldRanks };
}

/**
 * Render newcomers table with ranking titles
 * Shows graded prospect titles (TOP PROSPECT → HOT PROSPECTS → PROSPECTS) + FALLEN ANGELS
 */
function renderNewcomers(displayList, prospects, fallenAngels, taoPrice, isCollectingData = false) {
  if (prospects.length === 0 && fallenAngels.length === 0) {
    displayList.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:20px;color:#949494;">
      ${starIcon} No rising talents found matching criteria
    </td></tr>`;
    return;
  }

  // PRO overlay HTML (only show if not unlocked)
  const proOverlay = proUnlocked ? '' : `<tr class="pro-overlay-row">
    <td colspan="6">
      <div class="pro-overlay" id="newcomersProOverlayBtn" style="cursor:pointer;">
        <span class="pro-badge">PRO</span>
        <span class="pro-text">Unlock full talent scouting</span>
        <span class="pro-joke">[jk, just click → this is open source]</span>
      </div>
    </td>
  </tr>`;

  let html = '';

  // Intro header when COLLECTING data - we don't know yet if they're prospects or fallen angels
  if (isCollectingData && prospects.length > 0) {
    html += `<tr class="prospect-intro-row">
      <td colspan="6">TOP PROSPECT <span class="or-text">or</span> FALLEN ANGEL<span class="question-mark">?!</span></td>
    </tr>`;
  }

  // Render prospects with graded titles (TOP PROSPECT → HOT PROSPECTS → PROSPECTS)
  // Only show graded titles when we have momentum data (not during collection)
  prospects.forEach((item, idx) => {
    const listRank = idx + 1;
    const poolDisplay = formatCompact(item.poolLiquidity);
    const mcapDisplay = formatCompact(item.marketCapTao);
    const mcapUsd = taoPrice ? formatUsd(item.marketCapTao * taoPrice) : '';

    // Blur rows 2+ (teaser mode) unless unlocked
    const isBlurred = listRank > 1 && !proUnlocked;

    // Add graded title row before certain positions (only when we have momentum data)
    if (!isCollectingData && prospectTitles[listRank]) {
      const prospect = prospectTitles[listRank];
      const titleBlurClass = isBlurred ? ' blurred-row' : '';
      html += `<tr class="prospect-title-row ${prospect.class}${titleBlurClass}">
        <td colspan="6">${prospect.title}</td>
      </tr>`;
    }

    // Momentum display - show "..." if no data yet
    const momentumDisplay = item.rank7dDelta !== null
      ? `<span class="momentum-badge rising${item.isDeepUnderdog ? ' deep-underdog' : ''}">+${item.rank7dDelta}</span>`
      : `<span class="momentum-tbd">...</span>`;
    const rowClass = isBlurred ? 'newcomer-row blurred-row' : 'newcomer-row';

    // Emission health indicator with trend arrow
    const healthIcon = item.emissionHealth?.icon || '';
    const healthClass = item.emissionHealth?.class || '';
    const trend = item.emissionTrend;
    const trendArrow = trend ? (trend.trend === 'rising' ? '↗' : trend.trend === 'falling' ? '↘' : '') : '';
    const trendDelta = trend && trend.delta ? (trend.delta > 0 ? `+${trend.delta.toFixed(2)}` : trend.delta.toFixed(2)) : '';
    const trendTooltip = trend ? `${item.emissionHealth?.label || ''} (${trendDelta} points vs 7d ago)` : (item.emissionHealth?.label || '');

    // Owner sold between 70 and 100 % of the emission share: marked (above 100 % is left out)
    const dumpWarning = item.hasWarningDump
      ? ` <span class="dump-warning" title="Owner sold ${Math.round(item.ownerDumpScore)}% of the 18% emission share (90 days, estimated at today's emission)">!</span>`
      : '';

    html += `<tr class="${rowClass}${item.isDeepUnderdog ? ' deep-underdog-row' : ''}${item.hasWarningDump ? ' has-dump-warning' : ''}">
      <td class="rank-col">${item.rank}</td>
      <td class="subnet-col">${subnetLink(item.netuid, `<span class="sn-id">SN${item.netuid}</span> ${esc(item.name)}`)}${dumpWarning}</td>
      <td class="share-col ${healthClass}"><span class="health-icon" title="${trendTooltip}">${healthIcon}${trendArrow}</span>${item.share}%</td>
      <td class="momentum-col">${momentumDisplay}</td>
      <td class="pool-col">${poolDisplay}τ</td>
      <td class="mcap-col">${mcapDisplay}τ${mcapUsd ? ` <span class="mcap-usd">(${mcapUsd})</span>` : ''}</td>
    </tr>`;

    // Insert PRO overlay AFTER first data row
    if (listRank === 1) {
      html += proOverlay;
    }
  });

  // Render FALLEN ANGELS section (only when we have momentum data)
  if (fallenAngels.length > 0 && !isCollectingData) {
    const titleBlurred = !proUnlocked ? ' blurred-row' : '';
    html += `<tr class="prospect-title-row prospect-fallen${titleBlurred}">
      <td colspan="6">${fallenAngelIcon} FALLEN ANGELS</td>
    </tr>`;

    fallenAngels.forEach((item) => {
      const poolDisplay = formatCompact(item.poolLiquidity);
      const mcapDisplay = formatCompact(item.marketCapTao);
      const mcapUsd = taoPrice ? formatUsd(item.marketCapTao * taoPrice) : '';
      const isBlurred = !proUnlocked;

      // Fallen giants show total fall from peak, regular fallen angels show 7d momentum
      let momentumDisplay;
      if (!item.ranked) {
        momentumDisplay = `<span class="momentum-badge falling"${item.peakRank ? ` title="Was rank #${item.peakRank}"` : ''}>no emission</span>`;
      } else if (item.isFallenGiant && item.peakRank) {
        const totalFall = item.rank - item.peakRank;
        momentumDisplay = `<span class="momentum-badge fallen-giant" title="Was rank #${item.peakRank}">↓${totalFall}</span>`;
      } else {
        momentumDisplay = `<span class="momentum-badge falling">${item.rank7dDelta}</span>`;
      }
      const rowClass = isBlurred ? 'newcomer-row blurred-row' : 'newcomer-row';
      const giantClass = item.isFallenGiant ? ' fallen-giant-row' : '';

      // Emission health indicator with trend arrow
      const healthIcon = item.emissionHealth?.icon || '';
      const healthClass = item.emissionHealth?.class || '';
      const trend = item.emissionTrend;
      const trendArrow = trend ? (trend.trend === 'rising' ? '↗' : trend.trend === 'falling' ? '↘' : '') : '';
      const trendDelta = trend && trend.delta ? (trend.delta > 0 ? `+${trend.delta.toFixed(2)}` : trend.delta.toFixed(2)) : '';
      const trendTooltip = trend ? `${item.emissionHealth?.label || ''} (${trendDelta} points vs 7d ago)` : (item.emissionHealth?.label || '');

      html += `<tr class="${rowClass}${giantClass}">
        <td class="rank-col">${item.ranked ? item.rank : '–'}</td>
        <td class="subnet-col">${subnetLink(item.netuid, `<span class="sn-id">SN${item.netuid}</span> ${esc(item.name)}`)}${item.isFallenGiant ? ' <span class="giant-badge" title="Former Top 10">ex-top 10</span>' : ''}</td>
        <td class="share-col ${healthClass}"><span class="health-icon" title="${trendTooltip}">${healthIcon}${trendArrow}</span>${item.share}%</td>
        <td class="momentum-col">${momentumDisplay}</td>
        <td class="pool-col">${poolDisplay}τ</td>
        <td class="mcap-col">${mcapDisplay}τ${mcapUsd ? ` <span class="mcap-usd">(${mcapUsd})</span>` : ''}</td>
      </tr>`;
    });
  }

  displayList.innerHTML = html;

  // Add click handler for PRO unlock
  const proBtn = document.getElementById('newcomersProOverlayBtn');
  if (proBtn) {
    proBtn.addEventListener('click', () => {
      proUnlocked = true;
      renderNewcomers(displayList, prospects, fallenAngels, taoPrice, isCollectingData);
    });
  }
}

/**
 * Load and display newcomers
 */
export async function loadNewcomersDisplay(displayList) {
  if (!displayList) return;

  try {
    const body = async res => (res.ok ? res.json() : {});
    const [current, alpha, taostats, pressure, history] = await Promise.all([
      fetch('/api/top_subnets').then(body),
      fetch('/api/alpha_prices').then(body),
      fetch('/api/taostats').then(body),
      fetch('/api/alpha_pressure?limit=150').then(body),   // owner sales, scheduled transfers
      fetchAgo('/api/top_subnets_history', ['7d'], { peaks: true })
    ]);

    const { prospects, fallenAngels, isCollectingData } = identifyNewcomers({
      subnets: (current.top_subnets || []).filter(s => Number(s.netuid) !== 0),
      alphaPrices: Object.fromEntries((alpha.subnets || []).map(s => [s.netuid, s])),
      weekAgo: history.ago['7d'],
      peaks: history.peaks,
      sales: Object.fromEntries((pressure.subnets || []).map(s => [s.netuid, s.owner_dump_score_90d ?? s.owner_dump_score ?? null])),
      forSale: pressure.for_sale_netuids || []
    });
    renderNewcomers(displayList, prospects, fallenAngels, taostats.price || 0, isCollectingData);

    const updateEl = document.getElementById('newcomersUpdate');
    if (updateEl) updateEl.textContent = updatedText(current.last_updated);
  } catch (err) {
    console.error('Error loading newcomers:', err);
    displayList.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;">Error loading newcomers</td></tr>';
  }
}

/**
 * Initialize newcomers display
 */
export function initNewcomersDisplay() {
  const displayList = document.getElementById('newcomersDisplayList');
  if (!displayList) return null;

  // Initial load
  loadNewcomersDisplay(displayList);

  // Return refresh function
  return () => loadNewcomersDisplay(displayList);
}
