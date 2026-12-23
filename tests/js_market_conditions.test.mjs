// The Market Conditions card and the Token Economics card on the page.
import test, { mock } from 'node:test';
import assert from 'node:assert';
import { installBrowser, fakeFetch, FakeElement } from './helpers/browser.mjs';
import { updateMarketConditionsCard, updateTokenEconomicsCard } from '../market-conditions.js';

const NOW = Date.parse('2026-12-09T12:00:00Z');
const hoursAgo = h => new Date(NOW - h * 3600e3).toISOString();
const history = Array.from({ length: 60 }, (_, i) => ({ _timestamp: hoursAgo(25 - (25 * i) / 59), volume_24h: i < 3 ? 100e6 : 110e6 }));

const run = fn => async () => {
  const b = installBrowser();
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const log = console.log, warn = console.warn; console.log = () => {}; console.warn = () => {};
  try { await fn(b); } finally { console.log = log; console.warn = warn; mock.timers.reset(); b.restore(); }
};

function marketCard(b) {
  const card = b.el('marketConditionsCard');
  const parts = {};
  for (const id of ['marketSignal', 'marketVolume', 'marketPrice', 'marketPhase']) {
    parts[id] = new FakeElement(id); parts[id].found['.metric-value'] = new FakeElement('v');
    card.found['#' + id] = parts[id];
  }
  for (const id of ['marketPhaseSection', 'marketMAGrid', 'marketConfidence', 'marketLastUpdated']) card.found['#' + id] = parts[id] = new FakeElement(id);
  for (const id of ['marketVolumeValue', 'marketVolumeChange', 'marketVolumeTurnover']) parts.marketVolume.found['#' + id] = parts[id] = new FakeElement(id);
  return { card, parts };
}

const feeds = {
  '/api/taostats_history': history,
  '/api/taostats_aggregates': { ma_short: 118e6, ma_med: 119e6, ma_3d: null, ma_7d: 1.5e9, pct_change_vs_ma_short: 0.0123, pct_change_vs_ma_med: -0.014, pct_change_vs_ma_7d: 0, last_updated: '2026-12-09T10:00:00Z' },
  '/api/ath-atl': { ath: 800, atl: 40 },
  '/api/cmc?type=fng': { value: 70, value_classification: 'Greed' },
  '/api/fear_and_greed_index': { current: { value: 60 } },
  '/api/taostats': { price: 400, circulating_supply: 9_000_000 }
};

test('market conditions: fills signal, volume, price, phase, moving averages, confidence and time', run(async b => {
  globalThis.fetch = fakeFetch(feeds);
  const { card, parts } = marketCard(b);
  await updateMarketConditionsCard(150e6, 4.5);
  assert.match(parts.marketSignal.className, /^market-metric signal-/);
  assert.ok(parts.marketSignal.found['.metric-value'].textContent.length > 0);
  assert.equal(parts.marketVolumeValue.textContent, '$150.00M');
  assert.equal(parts.marketVolumeChange.textContent, '+50.00%');
  assert.ok(parts.marketVolumeChange.classes.has('positive'));
  assert.equal(parts.marketVolumeTurnover.textContent, '(4.17% turnover)');
  const price = parts.marketPrice.found['.metric-value'];
  assert.equal(price.textContent, '+4.50%');
  assert.ok(price.classes.has('positive'));
  assert.match(parts.marketPhaseSection.innerHTML, /ATL: <span class="positive">\+900\.00%<\/span> \| ATH: <span class="negative">-50\.00%<\/span>/);
  assert.match(parts.marketPhaseSection.className, /^market-phase-section/);
  assert.ok(['phase-bullish', 'phase-bearish', 'phase-neutral'].some(c => parts.marketPhaseSection.classes.has(c)));
  assert.ok(['Bullish', 'Bearish', 'Caution', 'Watch', 'Neutral'].includes(parts.marketPhase.found['.metric-value'].textContent));
  const grid = parts.marketMAGrid.innerHTML;
  assert.match(grid, /Last 3 readings:<\/span>\s*<span class="ma-value">\$118\.00M<\/span>\s*<span class="ma-change positive">\+1\.23%/);
  assert.match(grid, /Last 10 readings/); assert.match(grid, /negative">-1\.40%/); assert.match(grid, /MA-7d:<\/span>\s*<span class="ma-value">\$1\.50B/);
  assert.ok(!/MA-3d/.test(grid));                       // no value, no row
  assert.match(parts.marketConfidence.textContent, /^Confidence: high \(60 samples, 25\.0h data\)$|^Confidence: /);
  assert.match(parts.marketLastUpdated.textContent, /Dec 9, 2026/);
  assert.ok(!card.classes.has('light-bg'));
  b.document.body.classList.add('light-bg');
  await updateMarketConditionsCard(150e6, -2.25);
  assert.ok(card.classes.has('light-bg'));
  assert.equal(price.textContent, '-2.25%');
  assert.ok(price.classes.has('negative') && !price.classes.has('positive'));
}));

test('market conditions: without aggregates or ATH data, with a falling volume and no price change', run(async b => {
  globalThis.fetch = fakeFetch({ ...feeds, '/api/taostats_aggregates': 500, '/api/ath-atl': 500, '/api/taostats': 500 });
  const { parts } = marketCard(b);
  await updateMarketConditionsCard(50e6, null);
  assert.equal(parts.marketVolumeChange.textContent, '-50.00%');
  assert.ok(parts.marketVolumeChange.classes.has('negative'));
  assert.equal(parts.marketVolumeTurnover.textContent, '');
  assert.ok(!/ATL:/.test(parts.marketPhaseSection.innerHTML));
  assert.equal(parts.marketMAGrid.innerHTML, '');
  assert.equal(parts.marketLastUpdated.textContent, '—');   // neither source carries a time
  assert.equal(parts.marketPrice.found['.metric-value'].textContent, '');
}));

test('market conditions: a missing card only warns; formats for small and huge volumes', run(async b => {
  const warns = []; console.warn = m => warns.push(m);
  await updateMarketConditionsCard(1, 1);
  assert.match(warns[0], /Card not found/);
  globalThis.fetch = fakeFetch(feeds);
  const { parts } = marketCard(b);
  for (const [vol, text] of [[2.5e9, '$2.50B'], [5e3, '$5.00k'], [500, '$500']]) {
    await updateMarketConditionsCard(vol, 0);
    assert.equal(parts.marketVolumeValue.textContent, text);
  }
}));

test('token economics: issued share and tooltip, timestamp variants, failures, light mode', run(async b => {
  const warns = []; console.warn = (...a) => warns.push(a);
  await updateTokenEconomicsCard();                      // no card: nothing
  const card = b.el('tokenEconomicsCard');
  const issued = new FakeElement('i'), badge = new FakeElement('b');
  card.found['#issuedPercentValue'] = issued; card.found['.info-badge'] = badge;
  globalThis.fetch = fakeFetch({ '/api/network': { totalIssuance: 1, totalIssuanceHuman: 10_500_000, last_issuance_ts: Date.parse('2026-12-09T09:00:00Z') / 1000 } });
  await updateTokenEconomicsCard();
  assert.equal(issued.textContent, '50.00%');
  assert.match(badge.attrs['data-tooltip'], /Source: Bittensor SDK\nLast updated: Dec 9, 2026/);
  globalThis.fetch = fakeFetch({ '/api/network': { totalIssuance: 1, totalIssuanceHuman: 21_000_000, _timestamp: '2026-12-08T09:00:00Z' } });
  b.document.body.classList.add('light-bg');
  await updateTokenEconomicsCard();
  assert.equal(issued.textContent, '100.00%');
  assert.match(badge.attrs['data-tooltip'], /Last updated: Dec 8, 2026/);
  assert.ok(card.classes.has('light-bg'));
  globalThis.fetch = fakeFetch({ '/api/network': { totalIssuance: 0 } });
  b.document.body.classList.remove('light-bg');
  await updateTokenEconomicsCard();
  assert.ok(!/Last updated/.test(badge.attrs['data-tooltip']));
  assert.ok(!card.classes.has('light-bg'));
  globalThis.fetch = fakeFetch({ '/api/network': 500 });
  await updateTokenEconomicsCard();
  assert.match(String(warns.at(-1)[0]), /Failed to update Token Economics/);
}));
