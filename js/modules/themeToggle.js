// ===== Theme Toggle Module (ES6) =====
// Light/dark mode switching

import { recolorCharts } from './chartInk.js';

/**
 * Apply light or dark mode styles to all elements
 * @param {boolean} active - True for light mode, false for dark mode
 * @param {Object} elements - DOM element references
 */
function applyThemeStyles(active, elements) {
  const { moonIcon, sunIcon, elementsToToggle } = elements;

  // Toggle light-bg class on all elements
  elementsToToggle.forEach(el => {
    if (!el) return;
    if (active) {
      el.classList.add('light-bg');
    } else {
      el.classList.remove('light-bg');
    }
  });

  // Swap the miner map thumbnail once per theme change
  const mapThumb = document.getElementById('mapThumb');
  if (mapThumb) {
    if (active) {
      const lightSrc = 'assets/miner-map-thumb-light.png';
      mapThumb.onerror = function() { mapThumb.onerror = null; mapThumb.src = 'assets/miner-map-thumb.png'; mapThumb.style.filter = ''; };
      mapThumb.src = lightSrc;
      mapThumb.style.filter = 'none';
    } else {
      mapThumb.onerror = null;
      mapThumb.src = 'assets/miner-map-thumb.png';
      mapThumb.style.filter = '';
    }
  }

  // Colours come from the tokens in ui.css (html body.light-bg); nothing is set inline here.
  recolorCharts();
  moonIcon.style.display = active ? 'none' : 'inline';
  sunIcon.style.display = active ? 'inline' : 'none';
}

/**
 * Initialize theme toggle functionality
 * @returns {Object|null} Theme controller with setLightMode function, or null if elements not found
 */
export function initThemeToggle() {
  const btn = document.getElementById('bgToggleBtn');
  const moonIcon = document.getElementById('moonIcon');
  const sunIcon = document.getElementById('sunIcon');

  if (!btn || !moonIcon || !sunIcon) return null;

  const body = document.body;
  const header = document.querySelector('header.site-header');
  const refreshIndicator = document.getElementById('refresh-indicator');

  // Safari-friendly element collection
  const elementsToToggle = [
    body,
    header,
    refreshIndicator,
    ...Array.from(document.querySelectorAll('.dashboard-card, .stat-card, .market-conditions-card, .price-pill, .halving-pill, .ath-atl-pill, .whitepaper-btn, #bgToggleBtn, #soundToggleBtn, .stat-value, .info-badge, .pill-value, .disclaimer-card, .site-footer, .pill-currency-toggle'))
  ];

  const elements = { moonIcon, sunIcon, elementsToToggle };

  // Create setLightMode function bound to elements
  function setLightMode(active) {
    applyThemeStyles(active, elements);
  }

  // Initial state from localStorage
  setLightMode(localStorage.getItem('bgMode') === 'light');

  // Toggle on click
  btn.addEventListener('click', function() {
    const isLight = body.classList.contains('light-bg');
    setLightMode(!isLight);
    localStorage.setItem('bgMode', isLight ? 'dark' : 'light');
  });

  // Return controller for external use
  return {
    setLightMode,
    isLightMode: () => body.classList.contains('light-bg')
  };
}
