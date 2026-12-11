// ===== ES6 Module Imports =====
import * as MatrixSound from './js/modules/matrixSound.js';
import './js/modules/terminalBoot.js'; // Side-effect: runs boot animation
import {
  API_BASE,
  REFRESH_INTERVAL
} from './js/modules/config.js';
import {
  formatCompact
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
  fetchEurUsdRate as _fetchEurUsdRate
} from './js/modules/priceFetchers.js';
import {
  setupDynamicTooltips
} from './js/modules/tooltipManager.js';
import { updateNetworkStats } from './js/modules/networkStats.js';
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
  startHalvingCountdown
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

  updateNetworkStats(networkData, { tryUpdateMarketCapAndFDV });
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

  await updateNetworkStats(networkData, { tryUpdateMarketCapAndFDV });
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
        embed.classList.add('is-started');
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