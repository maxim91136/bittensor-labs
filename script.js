// ===== ES6 Module Imports =====
import * as MatrixSound from './js/modules/matrixSound.js';
import './js/modules/terminalBoot.js'; // Side-effect: runs boot animation
import {
  API_BASE,
  REFRESH_INTERVAL
} from './js/modules/config.js';
import {
  formatNumber,
  formatFull,
  formatExact,
  formatCompact,
  roundUpTo2
} from './js/modules/utils.js';
import {
  fetchNetworkData,
  fetchTaostats,
  fetchCmcData,
  fetchDexData,
  fetchFearAndGreed
} from './js/modules/api.js';
import {
  updateAthAtlPills,
  updateBlockTime,
  updateStakingApr
} from './js/modules/uiUpdates.js';
import {
  updateMarketConditionsCard,
  updateTokenEconomicsCard
} from './market-conditions.js';
import {
  initAllSeasonalEffects
} from './js/modules/seasonalEffects.js';
import {
  updateFearAndGreed
} from './js/modules/fearAndGreed.js';
import {
  updateVolumeSignal
} from './js/modules/volumeSignal.js';
import {
  setChartConfig,
  createPriceChart,
  refreshPriceChart as _refreshPriceChart
} from './js/modules/priceChart.js';
import {
  fetchTaoPrice,
  fetchPriceHistory as _fetchPriceHistory,
  fetchBtcPriceHistory,
  fetchEthPriceHistory,
  fetchSolPriceHistory,
  fetchEurUsdRate as _fetchEurUsdRate,
  fetchCirculatingSupply
} from './js/modules/priceFetchers.js';
import {
  setupDynamicTooltips
} from './js/modules/tooltipManager.js';
import { initBackToTop } from './js/modules/backToTop.js';
import { initJumpNavigation } from './js/modules/jumpNavigation.js';
import { initHeroNetwork } from './js/modules/heroNetwork.js';
import { initI18n } from './js/modules/i18n.js';
import {
  initRefreshControls,
  startAutoRefresh,
  ensureAutoRefreshStarted
} from './js/modules/refreshControls.js';
import {
  startHalvingCountdown,
  generateHalvingThresholds,
  findNextThresholdIndex,
  rotateToThreshold,
  saveLastHalving
} from './js/modules/halvingCountdown.js';
import {
  buildApiStatusHtml,
  animatePriceChange as _animatePriceChange,
  updateTaoPrice as _updateTaoPrice,
  updateMarketCapAndFDV
} from './js/modules/priceDisplay.js';
import {
  initTopSubnetsDisplay
} from './js/modules/topSubnetsDisplay.js';
import {
  initTopValidatorsDisplay
} from './js/modules/topValidatorsDisplay.js';
import {
  initTopWalletsDisplay
} from './js/modules/topWalletsDisplay.js';
import {
  initNewcomersDisplay
} from './js/modules/newcomersDisplay.js';
import {
  initAlphaPressureCard
} from './js/modules/alphaPressureDisplay.js';
import {
  loadDecentralizationHistory
} from './js/modules/decentralizationChart.js';
import {
  loadDecentralizationExpHistory
} from './js/modules/decentralizationExpChart.js';
import {
  initDeveloperActivityDisplay
} from './js/modules/developerActivityDisplay.js';
import {
  initThemeToggle
} from './js/modules/themeToggle.js';
import {
  initSoundToggle,
  initFngBadgePosition
} from './js/modules/uiHelpers.js';

// ===== State Management =====
let lastPrice = null;
let currentPriceRange = localStorage.getItem('priceRange') || '3';
let isLoadingPrice = false;
let showBtcComparison = localStorage.getItem('showBtcComparison') === 'true';
let showEthComparison = localStorage.getItem('showEthComparison') === 'true';
let showSolComparison = localStorage.getItem('showSolComparison') === 'true';
let showEurPrices = localStorage.getItem('showEurPrices') === 'true';
let showCandleChart = localStorage.getItem('showCandleChart') === 'true';
let showVolume = localStorage.getItem('showVolume') === 'true';

// Every request gets a time limit (15 s) unless the caller passes its own signal:
// one hanging API call must never freeze the rest of the page.
(function installFetchTimeout() {
  if (window._fetchTimeoutInstalled || typeof AbortController === 'undefined') return;
  window._fetchTimeoutInstalled = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = function (input, init = {}) {
    if (init && init.signal) return nativeFetch(input, init);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    return nativeFetch(input, { ...init, signal: ctrl.signal }).finally(() => clearTimeout(timer));
  };
})();

// Price chart loads on its own, independent of the rest of the dashboard
let _initialChartPromise = null;
function loadInitialPriceChart() {
  if (_initialChartPromise) return _initialChartPromise;
  _initialChartPromise = (async () => {
    try {
      const [, priceHistory] = await Promise.all([
        (showEurPrices && !eurUsdRate) ? fetchEurUsdRate().catch(() => null) : null,
        fetchPriceHistory(currentPriceRange)
      ]);
      if (priceHistory) {
        // Draw TAO right away; comparison lines follow as soon as they arrive
        syncChartConfig();
        createPriceChart(priceHistory, currentPriceRange, { btcHistory: null, ethHistory: null, solHistory: null });
      }
      if (showBtcComparison || showEthComparison || showSolComparison) {
        const [btcHistory, ethHistory, solHistory] = await Promise.all([
          showBtcComparison ? fetchBtcPriceHistory(currentPriceRange) : null,
          showEthComparison ? fetchEthPriceHistory(currentPriceRange) : null,
          showSolComparison ? fetchSolPriceHistory(currentPriceRange) : null
        ]);
        if (priceHistory && (btcHistory || ethHistory || solHistory)) {
          syncChartConfig();
          createPriceChart(priceHistory, currentPriceRange, { btcHistory, ethHistory, solHistory });
        }
      }
    } catch (e) {
      console.error('loadInitialPriceChart failed:', e);
      _initialChartPromise = null;
    }
  })();
  return _initialChartPromise;
}

// Wrapper: fetchPriceHistory with current OHLCV mode
async function fetchPriceHistory(range = '7') {
  return _fetchPriceHistory(range, { needsOHLCV: showCandleChart || showVolume });
}

// Wrapper: fetchEurUsdRate that syncs local eurUsdRate
let eurUsdRate = null;
async function fetchEurUsdRate() {
  eurUsdRate = await _fetchEurUsdRate();
  return eurUsdRate;
}

// Sync chart config on init
function syncChartConfig() {
  setChartConfig({
    showBtcComparison,
    showEthComparison,
    showSolComparison,
    showEurPrices,
    showCandleChart,
    showVolume,
    eurUsdRate
  });
}

// Wrapper: animatePriceChange with local state
function animatePriceChange(element, newPrice) {
  lastPrice = _animatePriceChange(element, newPrice, lastPrice);
}

// Wrapper: updateTaoPrice with local state
function updateTaoPrice(priceData) {
  _updateTaoPrice(priceData, {
    showEurPrices,
    eurUsdRate,
    onPriceUpdate: (price) => {
      lastPrice = price;
      tryUpdateMarketCapAndFDV();
    }
  });
}

// Helper: try updating market cap and FDV
function tryUpdateMarketCapAndFDV() {
  if (window.circulatingSupply && lastPrice) {
    updateMarketCapAndFDV(lastPrice, window.circulatingSupply);
  }
}

// Wrapper for refreshPriceChart that syncs config and passes fetchers
async function refreshPriceChart() {
  syncChartConfig();
  return _refreshPriceChart({
    range: currentPriceRange,
    fetchPriceHistory,
    fetchBtcPriceHistory,
    fetchEthPriceHistory,
    fetchSolPriceHistory
  });
}

// Track whether main dashboard init has completed
window._dashboardInitialized = false;
// Guard to prevent concurrent init runs
window._dashboardInitInProgress = false;

// Halving State
window.halvingDate = null;
window.halvingInterval = null;
window.circulatingSupply = null;
window._prevHalvingTs = null;
// Persisted snapshots for halving calculation and rotation
window._prevSupplyForHalving = null; // last snapshot of the supply used for halving computations
window._halvingIndex = 0; // index into the halving thresholds array
window._lastHalving = null; // { threshold, at: timestamp }
window._showSinceMs = 1000 * 60 * 60 * 24; // show "since" text for 24h after a halving
// Toggle to enable debugging messages in console: set `window._debug = true` at runtime
window._debug = false;

/**
 * Switch the Fear&Greed spoon variant at runtime.
 * Usage: window.setFngSpoonVariant('deep') or ('flat')
 */
window.setFngSpoonVariant = function(variant) {
  try {
    const card = document.getElementById('fngCard');
    if (!card) return false;
    if (variant === 'flat') {
      card.classList.add('fng-spoon-flat');
    } else {
      card.classList.remove('fng-spoon-flat');
    }
    // Toggle display of variant groups (additional safeguard)
    document.querySelectorAll('.spoon-variant').forEach(g => {
      if (g.classList.contains('variant-' + variant)) g.style.display = '';
      else g.style.display = 'none';
    });
    return true;
  } catch (e) {
    console.warn('setFngSpoonVariant failed', e);
    return false;
  }
};

/**
 * Use user-supplied graphics for the spoon gauge.
 * darkPath and lightPath are relative URLs to the images (e.g. 'assets/fng-spoon-dark.png').
 * The image will switch when `body.light-bg` toggles.
 */
window.useFngGraphics = async function(darkPath = '/assets/fng-spoon-black.png', lightPath = '/assets/fng-spoon-white.png') {
  try {
    const imgEl = document.getElementById('fngSpoonImage');
    if (!imgEl) return false;

    const checkImage = (url) => new Promise(resolve => {
      const i = new Image();
      i.onload = () => resolve(true);
      i.onerror = () => resolve(false);
      i.src = url;
    });

    const darkOk = await checkImage(darkPath);
    const lightOk = await checkImage(lightPath);
    if (!darkOk && !lightOk) {
      return false;
    }

    // choose appropriate source based on current theme
    const chooseSrc = () => {
      const isLight = document.body.classList.contains('light-bg');
      if (isLight && lightOk) return lightPath;
      if (!isLight && darkOk) return darkPath;
      // fallback to whichever exists
      return darkOk ? darkPath : lightPath;
    };

    // set initial
    imgEl.src = chooseSrc();

    // observe theme changes on body and switch image accordingly
    const mo = new MutationObserver(() => {
      try { imgEl.src = chooseSrc(); } catch (e) {}
    });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    return true;
  } catch (e) {
    if (window._debug) console.warn('useFngGraphics failed', e);
    return false;
  }
};


async function updateNetworkStats(data) {
  if (!data) return; // Keep previous values on API failure
  // Keep previous supply snapshot for delta-based emission fallback and crossing detection
  const prevSupplyTs = window._prevSupplyTs ?? null;
  const prevHalvingSupply = (window._prevHalvingSupply !== undefined) ? window._prevHalvingSupply : null;
  const prevHalvingTs = window._prevHalvingTs ?? null;
  const nowTs = Date.now();
  const elements = {
    blockHeight: document.getElementById('blockHeight'),
    subnets: document.getElementById('subnets'),
    emission: document.getElementById('emission'),
    totalNeurons: document.getElementById('totalNeurons'),
    validators: document.getElementById('validators'),
    circulatingSupply: document.getElementById('circulatingSupply'),
    progress: document.querySelector('.stat-progress')
  };

    if (data.blockHeight !== undefined) {
      if (elements.blockHeight) {
        elements.blockHeight.textContent = formatFull(data.blockHeight);
        elements.blockHeight.classList.remove('skeleton-text');
      }
      // Update Block Height tooltip
      const blockHeightBadge = document.querySelector('#blockHeightCard .info-badge');
      if (blockHeightBadge) {
        const tooltipLines = [
          'Current block height of the Bittensor blockchain',
          `Block: ${formatFull(data.blockHeight)}`,
          'Source: Network API'
        ];
        if (data.last_issuance_ts) {
          tooltipLines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
        }
        blockHeightBadge.setAttribute('data-tooltip', tooltipLines.join('\n'));
      }
    }
    if (data.subnets !== undefined) {
      if (elements.subnets) {
  // Subtract 1 to exclude Subtensor (subnet 0) from the displayed subnet count
        const displaySubnets = data.subnets > 0 ? data.subnets - 1 : 0;
        elements.subnets.textContent = formatFull(displaySubnets);
        elements.subnets.classList.remove('skeleton-text');
      }
      // Update Subnets tooltip with source + timestamp
      const subnetsBadge = document.querySelector('#subnetsCard .info-badge');
      if (subnetsBadge) {
        const lines = ['Active subnets in the Bittensor network (the root network SN0 is not counted)', '', 'Source: Bittensor SDK (on-chain)'];
        if (data.last_issuance_ts) lines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
        subnetsBadge.setAttribute('data-tooltip', lines.join('\n'));
      }
    }
    if (data.validators !== undefined) {
      if (elements.validators) {
        elements.validators.textContent = formatFull(data.validators);
        elements.validators.classList.remove('skeleton-text');
      }
      // Update Validators tooltip with source + timestamp
      const validatorsBadge = document.querySelector('#validatorsCard .info-badge');
      if (validatorsBadge) {
        const lines = ['Number of active validators securing the network', '', 'Source: Bittensor SDK (on-chain)'];
        if (data.last_issuance_ts) lines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
        validatorsBadge.setAttribute('data-tooltip', lines.join('\n'));
      }
    }
    // Show the projection average when available (more accurate for halving)
    if (elements.emission) {
      // Use emission from next halving estimate (GPS-based, tracks current methodology)
      if (data && data.halving_estimates && data.halving_estimates.length > 1) {
        const nextHalving = data.halving_estimates[1]; // Next halving (current is [0])
        const emissionUsed = Number(nextHalving.emission_used);
        const roundedUp = roundUpTo2(emissionUsed);
        elements.emission.textContent = roundedUp.toFixed(2);

        // Build tooltip with GPS methodology
        const method = nextHalving.method || 'unknown';
        const gpsStage = nextHalving.gps_stage || 'unknown';
        const days = method.replace('emission_', '').replace(/d$/, '');
        const methodLabel = method === 'empirical_halved' ? 'measured before the halving, halved' : `${days}-day average`;
        elements.emission.title = `Emission per day (${methodLabel}): ${formatExact(emissionUsed)} TAO`;
      } else if (data && data.avg_emission_for_projection !== undefined && data.avg_emission_for_projection !== null) {
        // Fallback to avg_emission_for_projection
        const avgVal = Number(data.avg_emission_for_projection);
        const roundedUp = roundUpTo2(avgVal);
        elements.emission.textContent = roundedUp.toFixed(2);
        elements.emission.title = `Avg emission used for projection (${data.projection_method ?? 'unknown'}) — exact: ${formatExact(avgVal)} TAO/day`;
      } else if (data && (data.emission !== undefined && data.emission !== null)) {
        const emissionVal = Number(data.emission);
        const roundedUp2 = roundUpTo2(emissionVal);
        elements.emission.textContent = roundedUp2.toFixed(2);
        elements.emission.title = `Reported emission (static) from /api/network — exact: ${formatExact(emissionVal)} TAO/day`;
      } else {
        elements.emission.textContent = '—';
        elements.emission.title = '';
      }
      elements.emission.classList.remove('skeleton-text');

      // Update the emission card info-badge tooltip with projection metadata (if available)
      try {
        const emissionBadge = document.querySelector('#emissionCard .info-badge');
        if (emissionBadge) {
          const lines = [];

          // Show GPS methodology if halving estimates available
          if (data && data.halving_estimates && data.halving_estimates.length > 1) {
            const nextHalving = data.halving_estimates[1];
            const method = nextHalving.method || 'unknown';
            const gpsStage = nextHalving.gps_stage || 'unknown';
            const confidence = nextHalving.confidence || data.projection_confidence || 'unknown';

            // Method label
            const methodLabel = method === 'empirical_halved' ? 'measured before the halving, then halved' :
                               method.startsWith('emission_') ? `${method.replace('emission_', '').replace(/d$/, '')}-day moving average` :
                               method;

            // GPS stage label
            const stageLabels = {
              'post_halving_stabilization': 'settling after the halving (first 7 days)',
              'terminal_approach_transition': 'transition, close to the halving',
              'long_range_transition': 'transition, far from the halving',
              'terminal_approach': 'close to the halving (under 7 days)',
              'long_range': 'far from the halving (over 7 days)'
            };
            const stageLabel = stageLabels[gpsStage] || gpsStage.replace(/_/g, ' ');

            lines.push('Daily emission used for the halving forecast.');
            lines.push('');
            lines.push(`Method: ${methodLabel}`);
            lines.push(`Phase: ${stageLabel}`);
            lines.push(`Confidence: ${confidence}`);
            lines.push('');
            lines.push('Source: Bittensor chain (calculated)');
          } else if (data && data.avg_emission_for_projection !== undefined && data.avg_emission_for_projection !== null) {
            lines.push('Avg emission rate used for halving projections');
            lines.push('Based on our own issuance history');
            lines.push('');
            lines.push('Source: Bittensor SDK (calculated)');
          } else if (data && data.emission !== undefined && data.emission !== null) {
            lines.push('Reported emission rate (static)');
            lines.push('');
            lines.push('Source: Bittensor SDK (on-chain)');
          } else {
            lines.push('Emission: unavailable');
          }

          if (data.last_issuance_ts) lines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
          emissionBadge.setAttribute('data-tooltip', lines.join('\n'));
        }
      } catch (e) {
        if (window._debug) console.debug('Failed to set emission info-badge tooltip', e);
      }
    }
    if (data.totalNeurons !== undefined) {
      if (elements.totalNeurons) {
        elements.totalNeurons.textContent = formatFull(data.totalNeurons);
        elements.totalNeurons.classList.remove('skeleton-text');
      }
      // Update Neurons tooltip with source + timestamp
      const neuronsBadge = document.querySelector('#neuronsCard .info-badge');
      if (neuronsBadge) {
        const lines = ['Total number of neurons in the network', '', 'Source: Bittensor SDK (on-chain)'];
        if (data.last_issuance_ts) lines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
        neuronsBadge.setAttribute('data-tooltip', lines.join('\n'));
      }
    }

  const circSupply = await fetchCirculatingSupply();
  const supplyEl = document.getElementById('circulatingSupply');
  if (supplyEl && circSupply) {
    const current = (circSupply / 1_000_000).toFixed(2);
    supplyEl.textContent = `${current}M τ`;
    supplyEl.title = `Source: ${window._circSupplySource || 'unknown'} — ${formatExact(circSupply)} TAO`;
    window.circulatingSupply = circSupply;
    // Save the timestamp and previous supply for next update
    window._prevSupplyTs = nowTs;
    // debug: mark that we have circ supply from external source
    if (window._circSupplySource && window._debug) console.debug('circ supply source:', window._circSupplySource);
    // Update Circ Supply tooltip with source + timestamp
    const circBadge = document.querySelector('#circSupplyCard .info-badge');
    if (circBadge) {
      const source = window._circSupplySource || 'Taostats';
      const lines = [
        'Current circulating supply of TAO tokens',
        `Exact: ${formatExact(circSupply)} TAO`,
        '',
        `Source: ${source}`
      ];
      if (data.last_issuance_ts) lines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
      circBadge.setAttribute('data-tooltip', lines.join('\n'));
    }
  } else {
    const emissionPerBlock = 1;
    let fallbackSupply = typeof data.blockHeight === 'number' && data.blockHeight > 0
      ? data.blockHeight * emissionPerBlock
      : null;
    if (supplyEl && fallbackSupply) {
      const current = (fallbackSupply / 1_000_000).toFixed(2);
      supplyEl.textContent = `${current}M τ`;
      supplyEl.title = `Source: fallback — ${formatExact(fallbackSupply)} TAO`;
      window.circulatingSupply = fallbackSupply;
      window._prevSupplyTs = nowTs;
      if (window._debug) console.debug('circ supply fallback to block-derived supply');
      // Update Circ Supply tooltip (fallback)
      const circBadge = document.querySelector('#circSupplyCard .info-badge');
      if (circBadge) {
        const lines = [
          'Current circulating supply of TAO tokens',
          `Exact: ${formatExact(fallbackSupply)} TAO`,
          '',
          'Source: Block-derived (fallback)'
        ];
        if (data.last_issuance_ts) lines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
        circBadge.setAttribute('data-tooltip', lines.join('\n'));
      }
    }
  }
  tryUpdateMarketCapAndFDV();

  // Choose the supply value used for Halving calculations:
  // Prefer on-chain `totalIssuanceHuman` returned by /api/network, otherwise fallback to Taostats circulating supply.
  // Halving uses on-chain TotalIssuance when available, otherwise we fall back to circulatingSupply
  const supplyForHalving = (data && data.totalIssuanceHuman !== undefined && data.totalIssuanceHuman !== null)
    ? Number(data.totalIssuanceHuman)
    : (window.circulatingSupply ?? null);
  if (data && data.totalIssuanceHuman !== undefined && data.totalIssuanceHuman !== null) {
    window._halvingSupplySource = 'on-chain';
    if (window._debug) console.debug('Halving: using on-chain totalIssuanceHuman for halving calculation', Number(data.totalIssuanceHuman));
  } else {
    window._halvingSupplySource = (window._circSupplySource || 'taostats');
    if (window._debug) console.debug('Halving: falling back to circulatingSupply for halving calculation');
  }

  // Use generated thresholds to support future halving events (first threshold only)
  const thresholds = generateHalvingThresholds(21_000_000, 6);
  window.halvingThresholds = thresholds;
  // Determine the active threshold index for the current supply
  const currentSupplyForHalving = Number(supplyForHalving ?? 0);
  // Store previous index for crossing detection
  const prevHalvingIndex = window._halvingIndex ?? 0;
  window._halvingIndex = findNextThresholdIndex(thresholds, currentSupplyForHalving);
  const HALVING_SUPPLY = thresholds.length ? thresholds[window._halvingIndex] : 10_500_000;
  // For crossing detection, use the PREVIOUS threshold (not the new one!)
  const PREV_HALVING_THRESHOLD = thresholds[prevHalvingIndex];
  // Prefer avg_emission_for_projection returned by /api/network for both
  // display and halving projection logic. Fall back to `emission` (static)
  // when projection average is not available.
  let emissionPerDay = null;
  let emissionSource = 'unknown';
  if (data && (data.avg_emission_for_projection !== undefined && data.avg_emission_for_projection !== null)) {
    emissionPerDay = Number(data.avg_emission_for_projection);
    emissionSource = 'projection_avg';
    if (window._debug) console.debug('Using avg_emission_for_projection from /api/network:', emissionPerDay, 'TAO/day');
  } else if (data && (data.emission !== undefined && data.emission !== null)) {
    emissionPerDay = typeof data.emission === 'string'
      ? parseFloat(data.emission.replace(/,/g, ''))
      : Number(data.emission);
    emissionSource = 'static_emission';
    if (Number.isFinite(emissionPerDay) && emissionPerDay > 0 && window._debug) {
      console.debug('Emission from /api/network used (static):', emissionPerDay, 'TAO/day');
    }
  }
  // fallback: estimate emission from previous supply snapshot
  // Use previous halving supply snapshot when available so we estimate emission for the same supply basis.
  // Use previous halving snapshot if present for a consistent emission estimate.
  // Use the previous snapshot for the same selected source for consistent delta estimates
  const basePrevSupply = (window._prevSupplyForHalving !== undefined && window._prevSupplyForHalving !== null)
    ? window._prevSupplyForHalving
    : (prevHalvingSupply ?? (window._prevCircSupply ?? null));
  const basePrevTs = prevHalvingSupply !== null ? prevHalvingTs : prevSupplyTs;
  if ((!emissionPerDay || !Number.isFinite(emissionPerDay) || emissionPerDay <= 0) && basePrevSupply !== null && basePrevTs) {
    const supplyDelta = Number((supplyForHalving ?? window.circulatingSupply)) - Number(basePrevSupply);
    const msDelta = nowTs - basePrevTs;
    if (msDelta > 0) {
      const daysDelta = msDelta / (24 * 60 * 60 * 1000);
      const estimate = supplyDelta / daysDelta;
      if (Number.isFinite(estimate) && estimate > 0) {
        emissionPerDay = estimate;
        if (window._debug) console.debug('Emission fallback estimate from supply delta:', emissionPerDay, 'TAO/day');
      }
    }
  }
  // If we couldn't infer emission and there was no previous snapshot to compare, log for debugging
  if ((!emissionPerDay || !Number.isFinite(emissionPerDay) || emissionPerDay <= 0) && (!basePrevSupply || !basePrevTs)) {
    if (window._debug) console.debug('Emission estimate unavailable: no /api/network emission and no previous halving snapshot to estimate from');
  }

  // Compute halving date simply by remaining supply / emission per day
  const remaining = (supplyForHalving !== null && supplyForHalving !== undefined) ? (HALVING_SUPPLY - supplyForHalving) : null;
  // halvingThresholds already generated above
  // detect crossing: previous < OLD_threshold <= current (use PREV_HALVING_THRESHOLD!)
  const prevHalvingSupplyForCrossing = (window._prevSupplyForHalving !== undefined && window._prevSupplyForHalving !== null)
    ? window._prevSupplyForHalving
    : ((window._prevHalvingSupply !== undefined) ? window._prevHalvingSupply : (window._prevCircSupply ?? null));
  const crossing = prevHalvingSupplyForCrossing !== null && prevHalvingSupplyForCrossing < PREV_HALVING_THRESHOLD && supplyForHalving >= PREV_HALVING_THRESHOLD;
  if (crossing) {
    // record last halving with timestamp (ms) and persist to localStorage
    // Save the threshold we just CROSSED (not the next one!)
    const halvingTimestamp = Date.now();
    saveLastHalving(PREV_HALVING_THRESHOLD, halvingTimestamp);
    window.halvingJustHappened = { threshold: PREV_HALVING_THRESHOLD, at: new Date(halvingTimestamp) };
    // UI: quick animation on pill, if present
    const pill = document.querySelector('.halving-pill');
    if (pill) {
      pill.classList.add('just-halved');
      setTimeout(() => pill.classList.remove('just-halved'), 8000);
    }
    // Don't set halvingDate here - let it fall through to calculate NEXT halving below
  }

  // Always calculate next halving if we have remaining supply (even after crossing!)
  if (remaining !== null && remaining > 0) {
    // Use ETA from backend if available (more accurate, uses historical emission data)
    if (data && Array.isArray(data.halving_estimates) && data.halving_estimates.length > 0) {
      // Find first estimate with remaining > 0 (skip past halvings!)
      const nextEstimate = data.halving_estimates.find(est => est.remaining > 0);
      const nextHalvingEta = nextEstimate?.eta;
      if (nextHalvingEta) {
        window.halvingDate = new Date(nextHalvingEta);
        if (window._debug) console.debug('Using backend ETA for next halving:', nextHalvingEta);
      } else if (emissionPerDay && emissionPerDay > 0) {
        // Fallback to local calculation if backend ETA missing
        window.halvingDate = rotateToThreshold(thresholds, window._halvingIndex, currentSupplyForHalving, emissionPerDay);
        if (window._debug) console.debug('Backend ETA missing, using local calculation');
      } else {
        window.halvingDate = null;
      }
    } else if (emissionPerDay && emissionPerDay > 0) {
      // Fallback: no backend estimates available
      window.halvingDate = rotateToThreshold(thresholds, window._halvingIndex, currentSupplyForHalving, emissionPerDay);
    } else {
      window.halvingDate = null;
    }
  } else {
    window.halvingDate = null;
  }

  // update pill tooltip and include projection metadata (method, confidence, sample)
  // Precompute avg emission (if available) so tooltip logic can reference it safely
  const avg = (data && (data.avg_emission_for_projection !== undefined && data.avg_emission_for_projection !== null))
    ? Number(data.avg_emission_for_projection)
    : (data && (data.emission !== undefined && data.emission !== null) ? Number(data.emission) : null);
  const halvingPill = document.querySelector('.halving-pill');
  if (halvingPill) {
    const remainingSafe = Math.max(0, remaining || 0);
    const halvingSourceLabel = (window._halvingSupplySource === 'on-chain') ? 'On-chain (TotalIssuance)' : 'Taostats (circulating_supply)';
    const halvingLines = [
      `Next threshold: ${formatExact(HALVING_SUPPLY)} TAO`,
      `Remaining: ${formatExact(remainingSafe)} TAO`,
      `Source: ${halvingSourceLabel}`
    ];
    // Use last_halving from data (API) or fallback to window._lastHalving (halving module)
    const lastHalving = (data && data.last_halving) || window._lastHalving;
    if (lastHalving) {
      const dt = new Date(lastHalving.at);
      // Format UTC time explicitly
      const year = dt.getUTCFullYear();
      const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const day = String(dt.getUTCDate()).padStart(2, '0');
      const hours = String(dt.getUTCHours()).padStart(2, '0');
      const mins = String(dt.getUTCMinutes()).padStart(2, '0');
      const secs = String(dt.getUTCSeconds()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day} ${hours}:${mins}:${secs} UTC`;

      // Pre-halving emission: use actual measured value from backend (Doug's Cheat)
      // Fallback to doubling current emission if not available
      const preHalvingEmission = (data && data.pre_halving_emission) ? data.pre_halving_emission : (avg !== null ? avg * 2 : null);
      if (preHalvingEmission !== null) {
        halvingLines.push(`Last reached: ${formatNumber(lastHalving.threshold)} → ${dateStr} → Avg emission used: ${formatExact(preHalvingEmission)} TAO/day`);
      } else {
        halvingLines.push(`Last reached: ${formatNumber(lastHalving.threshold)} @ ${dateStr}`);
      }
    }

    // Add projection metadata from /api/network if available
    if (data) {
      const method = data.projection_method ?? (data.avg_emission_for_projection ? 'projection' : 'unknown');
      const confidence = data.projection_confidence ?? 'unknown';
      halvingLines.push(`Halving projection confidence: ${confidence}`);

      // Helper to format ETA as ISO UTC date+time
      const formatEtaFromMs = (etaMs) => {
        const d = new Date(etaMs);
        const year = d.getUTCFullYear();
        const month = String(d.getUTCMonth() + 1).padStart(2, '0');
        const day = String(d.getUTCDate()).padStart(2, '0');
        const hours = String(d.getUTCHours()).padStart(2, '0');
        const mins = String(d.getUTCMinutes()).padStart(2, '0');
        return `${year}-${month}-${day} ${hours}:${mins} UTC`;
      };

      // Get all emission values for alternatives
      const emission7d = data.emission_7d;
      const emission30d = data.emission_30d;
      const emission86d = data.emission_86d;
      const baseTimeMs = data.last_issuance_ts ? data.last_issuance_ts * 1000 : Date.now();

      // Determine method label for display with GPS indicators
      const getMethodLabel = (m) => {
        if (m === 'emission_86d') return '86d';
        if (m === 'emission_30d') return '30d';
        if (m === 'emission_7d') return '7d';
        if (m === 'empirical_halved') return 'Doug\'s Cheat';
        if (m === 'theoretical') return 'Theoretical';
        return m ? m.replace('emission_', '') : '?';
      };

      // Get GPS stage emoji and label
      const getGpsStageLabel = (stage) => {
        if (!stage) return null;
        const stages = {
          'post_halving_stabilization': 'Stage 1: Post-Halving Stabilization',
          'terminal_approach_transition': 'Stage 2: Terminal Approach (Transition)',
          'long_range_transition': 'Stage 2: Long-Range (Transition)',
          'terminal_approach': 'Stage 3: Terminal Approach',
          'long_range': 'Stage 2: Long-Range'
        };
        return stages[stage] || null;
      };

      // Get confidence label with visual indicator
      const getConfidenceLabel = (conf) => {
        if (conf === 'empirical_halved') return '●●●●● Doug\'s Cheat (Empirical)';
        if (conf === 'protocol_defined') return '●●●●● Protocol-Defined';
        if (conf === 'high') return '●●●●○ High';
        if (conf === 'medium') return '●●●○○ Medium';
        if (conf === 'low') return '●●○○○ Low';
        return conf;
      };

      // Include halving projections with all available alternatives
      if (Array.isArray(data.halving_estimates) && data.halving_estimates.length) {
        halvingLines.push('Halving projections:');

        // Filter out already-reached thresholds (remaining <= 0)
        const futureHalvings = data.halving_estimates.filter(h => h.remaining > 0);

        // Determine how many halvings are already completed
        // If first future halving is step=2, then halving #1 is done (current_done=1)
        const currentHalvingsDone = futureHalvings.length > 0 && futureHalvings[0].step !== undefined
          ? futureHalvings[0].step - 1
          : 0;

        futureHalvings.slice(0, 3).forEach((h, idx) => {
          const step = h.step !== undefined ? `#${h.step}` : '';
          const t = formatNumber(h.threshold);
          const usedEmission = h.emission_used;
          const usedEtaMs = h.eta ? new Date(h.eta).getTime() : null;

          // Format: #X threshold - method - ~Xd → date time (emission/day)
          const methodLabel = getMethodLabel(h.method || method);
          const etaDateTime = usedEtaMs ? formatEtaFromMs(usedEtaMs) : '?';
          const daysAway = h.days !== undefined ? `~${Math.round(h.days)}d` : '';
          const rateFormatted = usedEmission ? Math.round(usedEmission).toLocaleString('en-US') : '?';

          halvingLines.push(`${step} ${t} - ${methodLabel} - ${daysAway} → ${etaDateTime} (${rateFormatted}/day)`);
        });

        // Add GPS methodology explanation
        if (futureHalvings.length > 0 && futureHalvings[0]) {
          const first = futureHalvings[0];
          halvingLines.push('');
          halvingLines.push('═══ Triple-Precision GPS Methodology ═══');

          if (first.method === 'empirical_halved') {
            // Doug's Cheat Phase (0-7d post-halving)
            const daysSince = first.days_since_halving !== undefined ? first.days_since_halving.toFixed(1) : '?';
            const daysUntilClean = first.data_clean_in_days !== undefined ? first.data_clean_in_days.toFixed(1) : '?';

            // Calculate pre-halving emission from current emission
            const currentEmission = first.emission_used || 0;
            const preHalvingEmission = currentEmission * 2; // Reverse the halving
            const theoretical = 3600; // Theoretical post-halving value

            halvingLines.push('');
            halvingLines.push('Doug\'s Cheat Active (Stage 1)');
            halvingLines.push(`   └─ ${daysSince}d post-halving | Clean in: ${daysUntilClean}d`);
            halvingLines.push('');
            halvingLines.push('What: Using REAL pre-halving emission from chain history');
            halvingLines.push('Why: 7d/30d averages contaminated with pre-halving data');
            halvingLines.push(`How: Measured ${preHalvingEmission.toFixed(2)} τ/day → halved to ${currentEmission.toFixed(2)} τ/day`);
            halvingLines.push(`     (vs theoretical ${theoretical} - ${((Math.abs(currentEmission - theoretical) / theoretical) * 100).toFixed(2)}% more accurate!)`);
            halvingLines.push('');
            halvingLines.push('Next stages:');
            halvingLines.push('  Day 7-30:  Transition (7d clean, 30d contaminated)');
            halvingLines.push('  Day 30+:   Full GPS (<7d: terminal 7d, >7d: stable 30d)');

          } else if (first.method === 'theoretical') {
            // Theoretical fallback
            halvingLines.push('');
            halvingLines.push('Theoretical Emission (Fallback)');
            halvingLines.push('   └─ Historical data unavailable');
            halvingLines.push('');
            halvingLines.push('Using protocol-defined 7200/2^n τ/day');
            halvingLines.push('Switches to Doug\'s Cheat when history available');

          } else {
            // Normal GPS operation (>30d post-halving)
            halvingLines.push('');
            halvingLines.push('Full GPS Operation (Stage 3)');
            halvingLines.push('   └─ All empirical data clean');
            halvingLines.push('');
            halvingLines.push('Distance-adaptive precision:');
            halvingLines.push('  <30d away: 7d average (real-time precision)');
            halvingLines.push('  >30d away: 30d average (noise-resistant stability)');
          }
        }
      }
    }
    // Use last_issuance_ts from Network API for timestamp
    if (data && data.last_issuance_ts) {
      halvingLines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
    }

    halvingPill.setAttribute('data-tooltip', halvingLines.join('\n'));
    // Apply a confidence CSS class to the halving pill so UX can visually
    // indicate projection confidence. Keep classes additive and remove
    // previous ones to avoid class leakage between updates.
    try {
      const conf = (data && data.projection_confidence) ? String(data.projection_confidence).toLowerCase() : null;
      halvingPill.classList.remove('confidence-low', 'confidence-medium', 'confidence-high');
      if (conf === 'low') halvingPill.classList.add('confidence-low');
      else if (conf === 'medium') halvingPill.classList.add('confidence-medium');
      else if (conf === 'high') halvingPill.classList.add('confidence-high');
    } catch (e) {
      if (window._debug) console.debug('Failed to apply halving pill confidence class', e);
    }
  }
  // We intentionally don't add a new stat-card for the halving; keep the pill-only UI.
  // store previous circulating and halving-supply snapshots for next refresh
  window._prevCircSupply = window.circulatingSupply;
  if (supplyForHalving !== null && supplyForHalving !== undefined) {
    window._prevSupplyForHalving = supplyForHalving; // persist the chosen snapshot
    window._prevHalvingSupply = supplyForHalving; // keep legacy var used elsewhere
    window._prevHalvingTs = nowTs;
  }

  // Map preview only contains a thumbnail + button to open interactive map (no KPIs)

  startHalvingCountdown();
}


// ===== Version fetch and apply =====
async function fetchAndApplyVersion() {
  try {
    const res = await fetch('/VERSION', { cache: 'no-store' });
    if (!res.ok) return;
    let text = await res.text();
    if (!text) return;
    text = text.trim();
    if (!text) return;
    // Normalize: remove leading 'v' for processing, then re-add a single 'v' prefix.
    let raw = text.replace(/^v/i, '');
    // Normalize prerelease labels that use the `label.number` format to `labelnumber` (e.g. rc.1 -> rc1)
    raw = raw.replace(/-(rc|alpha|beta)\.(\d+)/i, (m, label, num) => `-${label}${num}`);
    // Keep other semver dots intact (e.g., 1.0.0). Ensure final display uses a single leading 'v'.
    text = `v${raw}`;
    const el = document.getElementById('siteVersion');
    if (el) el.textContent = text;
    // Optionally expose globally for other scripts
    window._siteVersion = text;
  } catch (err) {
    // Silent fallback — keep embedded version
    console.warn('⚠️ Could not fetch version:', err?.message || err);
  }
}

// Ensure the version is applied on page load
try {
  // Script is loaded with `defer`, but ensure DOM available
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', fetchAndApplyVersion);
  } else {
    fetchAndApplyVersion();
  }
} catch (err) {
  console.warn('⚠️ Version loader failed to run:', err && err.message);
}

// Setup tooltips after DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setupDynamicTooltips({ MatrixSound }));
} else {
  setupDynamicTooltips({ MatrixSound });
}

// ===== API Status Helper =====
// Updates both the tooltip AND the status badge using improved classification
async function updateApiStatus(networkData, taostats, taoPrice) {
  try {
    const infoBadge = document.querySelector('#apiStatusCard .info-badge');
    const apiStatusEl = document.getElementById('apiStatus');
    const apiStatusIcon = document.querySelector('#apiStatusCard .stat-icon svg');

    // Fetch all additional data sources in parallel
    const [cmcData, dexData, fearAndGreed] = await Promise.all([
      fetchCmcData().catch(() => null),
      fetchDexData().catch(() => null),
      fetchFearAndGreed().catch(() => null)
    ]);

    const result = buildApiStatusHtml({ networkData, taostats, taoPrice, fearAndGreed, dexData, cmcData });

    // Update tooltip
    if (infoBadge) {
      infoBadge.setAttribute('data-tooltip', result.html);
      infoBadge.setAttribute('data-tooltip-html', 'true');
    }

    // Update badge based on overallStatus
    // Critical APIs (SDK, Taostats, Binance, CMC) → error = red
    // Non-critical (DexScreener, Alternative.me) → error = yellow warning
    // All OK (CoinGecko PARTIAL is fine) → green
    const colorMap = { ok: '#22c55e', warning: '#eab308', error: '#ef4444' };
    const color = colorMap[result.overallStatus] || '#22c55e';

    if (apiStatusEl) {
      let badgeText = 'OK';
      let badgeClass = 'ok';
      if (result.overallStatus === 'error') {
        badgeText = 'Error';
        badgeClass = 'error';
      } else if (result.overallStatus === 'warning') {
        badgeText = 'Warning';
        badgeClass = 'partial';
      }
      apiStatusEl.innerHTML = `<span class="api-status-badge ${badgeClass} api-status-large">${badgeText}</span>`;
    }

    // Update SVG icon colors
    if (apiStatusIcon) {
      const circle = apiStatusIcon.querySelector('circle');
      if (circle) circle.setAttribute('stroke', color);
      const polyline = apiStatusIcon.querySelector('polyline');
      if (polyline) polyline.setAttribute('stroke', color);
    }
  } catch (e) {
    if (window._debug) console.debug('updateApiStatus failed', e);
  }
}

// ===== Data Refresh =====
async function refreshDashboard() {
  const [networkData, taoPrice, taostats] = await Promise.all([
    fetchNetworkData(),
    fetchTaoPrice(),
    fetchTaostats()
  ]);
  // Expose taostats globally for tooltips and other UI pieces
  window._taostats = taostats ?? null;

  // LAST UPDATE - set BEFORE updateNetworkStats/updateTaoPrice so tooltips have access
  const priceUpdateEl = document.getElementById('priceLastUpdate');
  let lastUpdated = null;
  if (taoPrice && taoPrice.last_updated) {
    lastUpdated = taoPrice.last_updated;
  } else if (taoPrice && taoPrice._timestamp) {
    lastUpdated = taoPrice._timestamp;
  }
  // Expose lastUpdated and price source globally for tooltips BEFORE other updates
  window._lastUpdated = lastUpdated;
  window._priceSource = taoPrice?._source || null;
  if (window._debug) console.log('DEBUG lastUpdated:', lastUpdated, 'taoPrice.last_updated:', taoPrice?.last_updated, 'source:', taoPrice?._source);

  // Fetch EUR rate if needed for pill display
  if (showEurPrices && !eurUsdRate) {
    await fetchEurUsdRate();
  }

  updateNetworkStats(networkData);
  updateTaoPrice(taoPrice);

  // Update UI display for last update time in Price Chart card (date + time)
  if (lastUpdated) {
    const d = new Date(lastUpdated);
    const dd = d.getDate().toString().padStart(2, '0');
    const mo = (d.getMonth() + 1).toString().padStart(2, '0');
    const hh = d.getHours().toString().padStart(2, '0');
    const mm = d.getMinutes().toString().padStart(2, '0');
    if (priceUpdateEl) priceUpdateEl.textContent = `Updated: ${d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`;
  } else {
    if (priceUpdateEl) priceUpdateEl.textContent = `Updated: —`;
  }

  // Get volume from taostats!
  const volumeEl = document.getElementById('volume24h');
  if (volumeEl && taostats && typeof taostats.volume_24h === 'number') {
  volumeEl.textContent = `$${formatCompact(taostats.volume_24h)}`;
  }

  // Update Volume Signal (Ampelsystem)
  // Prefer Binance (taoPrice) for real-time 24h change, fallback to Taostats
  const priceChange24h = taoPrice?.change24h ?? taostats?.percent_change_24h ?? null;
  if (taostats?.volume_24h) {
    updateVolumeSignal(taostats.volume_24h, priceChange24h, lastPrice);
    // Update Market Conditions Card
    if (typeof updateMarketConditionsCard === 'function') {
      try {
        await updateMarketConditionsCard(taostats.volume_24h, priceChange24h);
      } catch (e) {
        if (window._debug) console.debug('updateMarketConditionsCard failed', e);
      }
    }
    // Update Token Economics Card
    if (typeof updateTokenEconomicsCard === 'function') {
      try {
        await updateTokenEconomicsCard();
      } catch (e) {
        if (window._debug) console.debug('updateTokenEconomicsCard failed', e);
      }
    }
    // Update Fear & Greed card (fetch from Worker KV via API)
    try { updateFearAndGreed(); } catch (e) { if (window._debug) console.debug('updateFearAndGreed failed', e); }
  }

  // Update Block Time and Staking APR cards
  await updateBlockTime();
  await updateStakingApr();

  // Update API status (badge + tooltip) with improved classification
  await updateApiStatus(networkData, taostats, taoPrice);
}

// Initialize refresh controls with callbacks
initRefreshControls({ refreshDashboard, MatrixSound });

// ===== Initialization =====
async function initDashboard() {
  if (window._dashboardInitialized) return;
  if (window._dashboardInitInProgress) return;
  window._dashboardInitInProgress = true;
  let initSucceeded = false;
  try {
    loadInitialPriceChart(); // not awaited: chart must not wait for the other cards
    const [networkData, taoPrice, taostats] = await Promise.all([
      fetchNetworkData(),
      fetchTaoPrice(),
      fetchTaostats()
    ]);
  // Expose taostats globally and update UI after available
  window._taostats = taostats ?? null;

  // First load got nothing at all (e.g. slow/hanging request): try once more shortly after
  if (!networkData && !taostats && !window._initRetryDone) {
    window._initRetryDone = true;
    setTimeout(() => { try { refreshDashboard(); } catch (e) { /* ignore */ } }, 4000);
  }

  // Set lastUpdated BEFORE updates so tooltips have access (same as refreshDashboard)
  let lastUpdated = null;
  if (taoPrice && taoPrice.last_updated) {
    lastUpdated = taoPrice.last_updated;
  } else if (taoPrice && taoPrice._timestamp) {
    lastUpdated = taoPrice._timestamp;
  }
  window._lastUpdated = lastUpdated;
  window._priceSource = taoPrice?._source || null;

  // Update price chart footer with last update time (date + time)
  const priceUpdateEl = document.getElementById('priceLastUpdate');
  if (lastUpdated) {
    const d = new Date(lastUpdated);
    const dd = d.getDate().toString().padStart(2, '0');
    const mo = (d.getMonth() + 1).toString().padStart(2, '0');
    const hh = d.getHours().toString().padStart(2, '0');
    const mm = d.getMinutes().toString().padStart(2, '0');
    if (priceUpdateEl) priceUpdateEl.textContent = `Updated: ${d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`;
  } else {
    if (priceUpdateEl) priceUpdateEl.textContent = `Updated: —`;
  }

  // Fetch EUR rate if needed for pill display
  if (showEurPrices && !eurUsdRate) {
    await fetchEurUsdRate();
  }

  await updateNetworkStats(networkData);
  updateTaoPrice(taoPrice);

    // TAO Tensor Law iframe fallback: hide iframe if blocked and show a friendly fallback message
    (function(init) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init(); })(function() {
      const embed = document.getElementById('taotensorEmbed');
      const frame = document.getElementById('taotensorFrame');
      if (!embed || !frame) return;
      // The embed is loaded only after an explicit click (GDPR: no connection to taotensorlaw.com before that).
      // If the iframe cannot load due to X-Frame-Options, we detect via a timeout and 'load' event.
      let loaded = false;
      let started = false;
      const loadBtn = document.getElementById('taotensorLoad');
      function startLoad() {
        if (started) return;
        started = true;
        if (loadBtn) loadBtn.style.display = 'none';
        frame.addEventListener('load', function() { loaded = true; });
        frame.src = frame.dataset.src || 'https://taotensorlaw.com';
        setTimeout(function() {
          if (!loaded) embed.classList.add('fallback-active');
        }, 4000);
      }
      if (loadBtn) loadBtn.addEventListener('click', startLoad);
      // Modal / full-screen behavior for the embed
      const openBtn = document.getElementById('taotensorFullBtn');
      const modal = document.getElementById('taotensorModal');
      const modalContent = document.getElementById('taotensorModalContent');
      const closeBtn = document.getElementById('taotensorModalClose');
      let originalParent = null;
      const placeholder = document.createElement('div');
      placeholder.className = 'tao-embed-placeholder';

      function openModal() {
        if (!embed || !frame) return;
        startLoad();
        // If we are in fallback mode, just open in a new tab instead
        if (embed.classList.contains('fallback-active')) {
          window.open('https://taotensorlaw.com', '_blank');
          return;
        }
        if (modal.classList.contains('active')) return;
        originalParent = frame.parentNode;
        // Reserve a placeholder where the frame was
        originalParent.replaceChild(placeholder, frame);
        // Move iframe into modal content so it keeps state
        modalContent.appendChild(frame);
        modal.classList.add('active');
        modal.setAttribute('aria-hidden', 'false');
        try { frame.focus(); } catch (e) {}
      }

      function closeModal() {
        if (!originalParent) return;
        if (!modal.classList.contains('active')) return;
        // Move iframe back to its original location
        modalContent.removeChild(frame);
        originalParent.replaceChild(frame, placeholder);
        modal.classList.remove('active');
        modal.setAttribute('aria-hidden', 'true');
        try { frame.focus(); } catch (e) {}
      }

      // Hook up the buttons
      if (openBtn) openBtn.addEventListener('click', (e) => {
        // If the embed failed (fallback) then allow the anchor's default behaviour
        // so the user can open the model in a new tab. Otherwise, prevent
        // navigation and open the modal in-place.
        if (embed && embed.classList.contains('fallback-active')) {
          // Let the link open in a new tab (anchor has target="_blank")
          return;
        }
        e.preventDefault();
        openModal();
      });
      // On mobile screens, intercept a tap on the overlay to open the modal (avoid clipped iframe tooltips)
      const overlay = document.getElementById('taotensorOverlay');
      if (overlay) {
        overlay.addEventListener('click', (e) => {
          // If embed fallback is active, open external link instead
          if (embed && embed.classList.contains('fallback-active')) return;
          openModal();
        });
      }
      // Hide overlay when fallback is active or when the iframe fails to load
      function updateOverlayVisibility() {
        if (!overlay) return;
        if (embed && embed.classList.contains('fallback-active')) {
          overlay.setAttribute('aria-hidden', 'true');
        } else {
          overlay.setAttribute('aria-hidden', 'false');
        }
      }
      // Initialize overlay visibility now and after fallback detection timeout
      updateOverlayVisibility();
      setTimeout(updateOverlayVisibility, 1600);
      if (closeBtn) closeBtn.addEventListener('click', closeModal);
      // Allow clicking outside the modal body to close it
      if (modal) {
        modal.addEventListener('click', function(e) {
          if (e.target === modal) closeModal();
        });
      }
      // Escape key to close
      document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && modal && modal.classList.contains('active')) {
          closeModal();
        }
      });
    });

  // Fill initial volume and expose taostats globally
  window._taostats = taostats ?? null;
  window._taostats = taostats ?? null;
  const volumeEl = document.getElementById('volume24h');
  if (volumeEl && taostats && typeof taostats.volume_24h === 'number') {
    volumeEl.textContent = `$${formatCompact(taostats.volume_24h)}`;
  }

  // Initial Volume Signal (Ampelsystem) update
  // Prefer Binance (taoPrice) for real-time 24h change, fallback to Taostats
  const initPriceChange24h = taoPrice?.change24h ?? taostats?.percent_change_24h ?? null;
  if (taostats?.volume_24h) {
    updateVolumeSignal(taostats.volume_24h, initPriceChange24h, lastPrice);
    // Update Market Conditions Card on init
    if (typeof updateMarketConditionsCard === 'function') {
      try {
        await updateMarketConditionsCard(taostats.volume_24h, initPriceChange24h);
      } catch (e) {
        if (window._debug) console.debug('init updateMarketConditionsCard failed', e);
      }
    }
    // Update Token Economics Card on init
    if (typeof updateTokenEconomicsCard === 'function') {
      try {
        await updateTokenEconomicsCard();
      } catch (e) {
        if (window._debug) console.debug('init updateTokenEconomicsCard failed', e);
      }
    }
    try { updateFearAndGreed(); } catch (e) { if (window._debug) console.debug('init updateFearAndGreed failed', e); }
  }

  // Update API status (badge + tooltip) with improved classification
  await updateApiStatus(networkData, taostats, taoPrice);

  await loadInitialPriceChart();
    startHalvingCountdown();
    startAutoRefresh();
    // Auto-load user-supplied FNG graphics if present (assets/fng-spoon-*.png)
    try {
      if (window.useFngGraphics) {
          window.useFngGraphics('/assets/fng-spoon-black.png','/assets/fng-spoon-white.png');
        }
    } catch (e) { if (window._debug) console.debug('auto useFngGraphics failed', e); }
    // Mark initialization completed
    initSucceeded = true;
  } catch (err) {
    console.error('initDashboard failed:', err);
  } finally {
    // Always clear the in-progress flag
    window._dashboardInitInProgress = false;
    if (initSucceeded) window._dashboardInitialized = true;
  }
}

// Prevent link clicks on info-badge controls

document.addEventListener('DOMContentLoaded', () => {
  (async () => {
    updateAthAtlPills(); // independent of the dashboard data, start right away
    await initDashboard();
    await updateBlockTime();
    await updateStakingApr();

    // Debug overlay logic
    if (window._debug) {
      const overlay = document.getElementById('debugOverlay');
      if (overlay) overlay.style.display = 'block';
      if (typeof window.updateDebugStatus === 'function') window.updateDebugStatus();
      const btn = document.getElementById('debugRetryBtn');
      if (btn) btn.onclick = () => {
        if (window._debug) console.log('Debug: manual retry triggered');
        refreshDashboard();
        if (typeof window.updateDebugStatus === 'function') setTimeout(window.updateDebugStatus, 1200);
      };
    }

    // Prevent link clicks on info-badge controls
    document.querySelectorAll('.stat-card .info-badge').forEach(badge => {
      badge.addEventListener('click', function(e) {
        e.stopPropagation();
        e.preventDefault();
      });
      badge.addEventListener('touchstart', function(e) {
        e.stopPropagation();
      });
    });

    // Time range buttons for the chart
    document.querySelectorAll('.time-btn[data-range]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const range = btn.getAttribute('data-range'); // "7", "30", "365"
        if (range === currentPriceRange) return; // No reload if same
        currentPriceRange = range;
        // Persist user's selection so it survives reloads (client-side only)
        try { localStorage.setItem('priceRange', currentPriceRange); } catch (e) { /* ignore */ }

        // Update button UI (only time range buttons, not toggles)
        document.querySelectorAll('.time-btn[data-range]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        // Show chart skeleton (optional)
        const priceCard = btn.closest('.dashboard-card');
        if (priceCard) priceCard.classList.add('loading');

        // Fetch EUR rate if needed
        if (showEurPrices && !eurUsdRate) await fetchEurUsdRate();

        // Load data and redraw chart
        const priceHistory = await fetchPriceHistory(currentPriceRange);
        const [btcHistory, ethHistory, solHistory] = await Promise.all([
          showBtcComparison ? fetchBtcPriceHistory(currentPriceRange) : null,
          showEthComparison ? fetchEthPriceHistory(currentPriceRange) : null,
          showSolComparison ? fetchSolPriceHistory(currentPriceRange) : null
        ]);
        if (priceHistory) {
          syncChartConfig();
          createPriceChart(priceHistory, currentPriceRange, { btcHistory, ethHistory, solHistory });
        }
        // Hide skeleton
        if (priceCard) priceCard.classList.remove('loading');
      });
    });

    // Ensure the correct active button is set from persisted preference (if any)
    try {
      document.querySelectorAll('.time-btn[data-range]').forEach(b => b.classList.remove('active'));
      const activeBtn = document.querySelector(`.time-btn[data-range="${currentPriceRange}"]`);
      if (activeBtn) activeBtn.classList.add('active');
    } catch (e) { /* ignore */ }

    // Helper: Disable candle/volume when entering compare mode
    function disableCandleVolumeIfNeeded() {
      const hasComparison = showBtcComparison || showEthComparison || showSolComparison;
      if (hasComparison && (showCandleChart || showVolume)) {
        showCandleChart = false;
        showVolume = false;
        localStorage.setItem('showCandleChart', 'false');
        localStorage.setItem('showVolume', 'false');
        const candleToggle = document.getElementById('candleToggle');
        const volumeToggle = document.getElementById('volumeToggle');
        if (candleToggle) candleToggle.classList.remove('active');
        if (volumeToggle) volumeToggle.classList.remove('active');
      }
    }

    // Helper: Disable compare toggles when entering candle or volume mode
    function disableCompareIfNeeded() {
      if (!showCandleChart && !showVolume) return; // Only when candle or volume is being enabled
      const hasComparison = showBtcComparison || showEthComparison || showSolComparison;
      if (hasComparison) {
        showBtcComparison = false;
        showEthComparison = false;
        showSolComparison = false;
        localStorage.setItem('showBtcComparison', 'false');
        localStorage.setItem('showEthComparison', 'false');
        localStorage.setItem('showSolComparison', 'false');
        const btcToggle = document.getElementById('btcToggle');
        const ethToggle = document.getElementById('ethToggle');
        const solToggle = document.getElementById('solToggle');
        if (btcToggle) btcToggle.classList.remove('active');
        if (ethToggle) ethToggle.classList.remove('active');
        if (solToggle) solToggle.classList.remove('active');
      }
    }

    // BTC comparison toggle button
    const btcToggle = document.getElementById('btcToggle');
    if (btcToggle) {
      if (showBtcComparison) btcToggle.classList.add('active');
      btcToggle.addEventListener('click', () => {
        showBtcComparison = !showBtcComparison;
        localStorage.setItem('showBtcComparison', showBtcComparison);
        btcToggle.classList.toggle('active', showBtcComparison);
        disableCandleVolumeIfNeeded();
        refreshPriceChart();
      });
    }

    // Shared EUR toggle handler (used by both chart and pill toggles)
    async function handleEurToggle() {
      showEurPrices = !showEurPrices;
      localStorage.setItem('showEurPrices', showEurPrices);

      // Sync both toggle buttons
      const eurToggle = document.getElementById('eurToggle');
      const pillToggle = document.getElementById('pillCurrencyToggle');
      if (eurToggle) eurToggle.classList.toggle('active', showEurPrices);
      if (pillToggle) {
        pillToggle.textContent = showEurPrices ? '€' : '$';
        pillToggle.classList.toggle('active', showEurPrices);
      }

      // Fetch EUR rate if enabling
      if (showEurPrices && !eurUsdRate) {
        await fetchEurUsdRate();
      }

      // Update the price pill
      if (window._lastPriceData) {
        updateTaoPrice(window._lastPriceData);
      }

      // Reload chart with EUR conversion
      refreshPriceChart();
    }

    // EUR currency toggle button (chart)
    const eurToggle = document.getElementById('eurToggle');
    if (eurToggle) {
      if (showEurPrices) eurToggle.classList.add('active');
      eurToggle.addEventListener('click', handleEurToggle);
    }

    // EUR currency toggle button (pill)
    const pillCurrencyToggle = document.getElementById('pillCurrencyToggle');
    if (pillCurrencyToggle) {
      // Set initial state
      pillCurrencyToggle.textContent = showEurPrices ? '€' : '$';
      if (showEurPrices) pillCurrencyToggle.classList.add('active');
      pillCurrencyToggle.addEventListener('click', (e) => {
        e.stopPropagation(); // Don't trigger pill tooltip
        handleEurToggle();
      });
    }

    // ETH comparison toggle button
    const ethToggle = document.getElementById('ethToggle');
    if (ethToggle) {
      if (showEthComparison) ethToggle.classList.add('active');
      ethToggle.addEventListener('click', () => {
        showEthComparison = !showEthComparison;
        localStorage.setItem('showEthComparison', showEthComparison);
        ethToggle.classList.toggle('active', showEthComparison);
        disableCandleVolumeIfNeeded();
        refreshPriceChart();
      });
    }

    // SOL comparison toggle button
    const solToggle = document.getElementById('solToggle');
    if (solToggle) {
      if (showSolComparison) solToggle.classList.add('active');
      solToggle.addEventListener('click', () => {
        showSolComparison = !showSolComparison;
        localStorage.setItem('showSolComparison', showSolComparison);
        solToggle.classList.toggle('active', showSolComparison);
        disableCandleVolumeIfNeeded();
        refreshPriceChart();
      });
    }

    // Candle chart toggle
    const candleToggle = document.getElementById('candleToggle');
    if (candleToggle) {
      if (showCandleChart) candleToggle.classList.add('active');
      candleToggle.addEventListener('click', () => {
        showCandleChart = !showCandleChart;
        localStorage.setItem('showCandleChart', showCandleChart);
        candleToggle.classList.toggle('active', showCandleChart);
        disableCompareIfNeeded(); // Disable BTC/ETH/SOL compare when entering candle mode
        refreshPriceChart();
      });
    }

    // Volume bars toggle
    const volumeToggle = document.getElementById('volumeToggle');
    if (volumeToggle) {
      if (showVolume) volumeToggle.classList.add('active');
      volumeToggle.addEventListener('click', () => {
        showVolume = !showVolume;
        localStorage.setItem('showVolume', showVolume);
        volumeToggle.classList.toggle('active', showVolume);
        disableCompareIfNeeded(); // Disable BTC/ETH/SOL compare when entering volume mode
        refreshPriceChart();
      });
    }

    // Note: API status tooltip is set by refreshDashboard() via buildApiStatusHtml()
    // No default needed here - would overwrite the real data already fetched by initDashboard()
  })();

  // Background toggle button (now handled by themeToggle module)
  initThemeToggle();

  // Sound toggle button (now handled by uiHelpers module)
  initSoundToggle(MatrixSound);
});

// ===== Top Subnets Display Card (Main Grid) =====
let _refreshTopSubnets = null;
document.addEventListener('DOMContentLoaded', function() {
  _refreshTopSubnets = initTopSubnetsDisplay();
  if (_refreshTopSubnets) {
    const originalRefreshDashboard = window.refreshDashboard;
    window.refreshDashboard = async function() {
      await originalRefreshDashboard.call(this);
      _refreshTopSubnets();
    };
  }
});

// ===== Newcomers Display Card (Talent Scouting) =====
let _refreshNewcomers = null;
document.addEventListener('DOMContentLoaded', function() {
  _refreshNewcomers = initNewcomersDisplay();
  if (_refreshNewcomers) {
    const origRefreshDash = window.refreshDashboard;
    window.refreshDashboard = async function() {
      await origRefreshDash.call(this);
      _refreshNewcomers();
    };
  }
});

// ===== Top Validators Display =====
let _refreshTopValidators = null;
document.addEventListener('DOMContentLoaded', function() {
  _refreshTopValidators = initTopValidatorsDisplay();
  if (_refreshTopValidators) {
    const origRefresh = window.refreshDashboard;
    window.refreshDashboard = async function() {
      await origRefresh.call(this);
      _refreshTopValidators();
    };
  }
});

// ===== Top Wallets Display =====
let _refreshTopWallets = null;
document.addEventListener('DOMContentLoaded', function() {
  _refreshTopWallets = initTopWalletsDisplay();
  if (_refreshTopWallets) {
    const currentRefresh = window.refreshDashboard;
    window.refreshDashboard = async function() {
      await currentRefresh.call(this);
      _refreshTopWallets.refreshAll();
    };
  }
});

// ===== Alpha Pressure Card =====
document.addEventListener('DOMContentLoaded', function() {
  initAlphaPressureCard();
});

// ===== Decentralization Score History Charts =====
document.addEventListener('DOMContentLoaded', function() {
  // Load initial charts
  loadDecentralizationHistory(30);
  loadDecentralizationExpHistory(7);

  // History range button handlers
  const historyBtns = document.querySelectorAll('.history-btn');
  historyBtns.forEach(btn => {
    btn.addEventListener('click', function() {
      const days = parseInt(this.dataset.days);
      const chartType = this.dataset.chartType; // 'exp' for Dec 2.0, undefined for Dec 1.0

      // Get the parent section to target buttons within that section only
      const parentSection = this.closest('.decentralization-history-section');
      if (parentSection) {
        const sectionBtns = parentSection.querySelectorAll('.history-btn');
        sectionBtns.forEach(b => b.classList.remove('active'));
        this.classList.add('active');

        // Update title within this section
        const titleEl = parentSection.querySelector('.history-title');
        if (titleEl) {
          titleEl.textContent = `Score History (${days} days)`;
        }
      }

      // Load appropriate chart
      if (chartType === 'exp') {
        loadDecentralizationExpHistory(days);
      } else {
        loadDecentralizationHistory(days);
      }
    });
  });
});

// ===== Developer Activity Card =====
let _refreshDeveloperActivity = null;
document.addEventListener('DOMContentLoaded', async function() {
  _refreshDeveloperActivity = await initDeveloperActivityDisplay();
  if (_refreshDeveloperActivity) {
    const origRefresh = window.refreshDashboard;
    window.refreshDashboard = async function() {
      await origRefresh.call(this);
      _refreshDeveloperActivity();
    };
  }
});

// Old Top Subnets Tooltip handler removed - now uses standard data-tooltip

// Initialize seasonal effects (imported from module)
document.addEventListener('DOMContentLoaded', initAllSeasonalEffects);

// Initialize UX enhancements
document.addEventListener('DOMContentLoaded', () => {
  initBackToTop();
  initJumpNavigation();
  try { initHeroNetwork(); } catch (e) { console.error('initHeroNetwork failed', e); }
  try { initI18n(); } catch (e) { console.error('initI18n failed', e); }
});

// ===== Force Fear & Greed Badge Position on Desktop =====
initFngBadgePosition();

// ===== Terminal Boot Event Handlers =====
// If the terminal boot hides or races with our dashboard init, ensure we re-run init
document.addEventListener('terminalBootDone', async () => {
  try {
    // If dashboard already initialized, do nothing
    if (window._dashboardInitialized) return;
    // If an init is in progress, wait a bit and return
    if (window._dashboardInitInProgress) return;
    // Try to initialize dashboard now that terminal overlay is gone
    await initDashboard();
    // Also ensure other key UI pieces are refreshed in case they failed earlier
    try { await updateAthAtlPills(); } catch (e) {}
    try { await updateBlockTime(); } catch (e) {}
    try { await updateStakingApr(); } catch (e) {}
  } catch (err) {
    if (window._debug) console.warn('terminalBootDone handler error', err);
  }
});

// After terminal boot, double-check key UI elements and trigger a refresh if still empty
document.addEventListener('terminalBootDone', () => {
  ensureAutoRefreshStarted();
  // short delay to let any pending UI updates settle
  setTimeout(() => {
    try {
      const priceEl = document.getElementById('taoPrice');
      const changeEl = document.getElementById('priceChange');
      const halvingEl = document.getElementById('halvingCountdown');
      const needRefresh = (
        !priceEl || priceEl.textContent.trim() === '' || priceEl.classList.contains('skeleton-text')
      );
      if (needRefresh) {
        if (window._debug) console.log('terminalBootDone fallback: triggering refreshDashboard()');
        refreshDashboard();
      }
    } catch (e) {
      if (window._debug) console.warn('terminalBootDone fallback check failed', e);
    }
  }, 1200);
});

// ===== ES6 Module Exports =====
// Volume signal functions moved to js/modules/volumeSignal.js