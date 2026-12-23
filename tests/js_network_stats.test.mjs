// The network statistics card: values, tooltips, circulating supply and the halving projection.
import test, { mock } from 'node:test';
import assert from 'node:assert';
import { installBrowser, fakeFetch, FakeElement } from './helpers/browser.mjs';
import { updateNetworkStats } from '../js/modules/networkStats.js';

const NOW = Date.UTC(2026, 11, 10, 12);
const CARDS = ['blockHeightCard', 'subnetsCard', 'validatorsCard', 'emissionCard', 'neuronsCard', 'circSupplyCard'];

const page = fn => async () => {
  const b = installBrowser();
  mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: NOW });
  const badges = {};
  for (const c of CARDS) badges[c] = new FakeElement(c);
  const pill = new FakeElement('pill');
  b.document.querySelector = s => {
    const m = s.match(/^#(\w+) \.info-badge$/);
    if (m) return badges[m[1]] || null;
    return s === '.halving-pill' ? pill : null;
  };
  for (const id of ['blockHeight', 'subnets', 'emission', 'totalNeurons', 'validators', 'circulatingSupply']) b.el(id).classList.add('skeleton-text');
  const dbg = console.debug; console.debug = () => {};
  try { await fn({ b, badges, pill, text: id => b.els[id].textContent }); } finally {
    if (window.halvingInterval) clearInterval(window.halvingInterval);
    console.debug = dbg; mock.timers.reset(); b.restore();
  }
};
const supply = n => { globalThis.fetch = fakeFetch(n === null ? { '/api/taostats': 500, '/api/px/coingecko': 500 } : { '/api/taostats': { price: 300, circulating_supply: n } }); };
const base = { blockHeight: 7654321, subnets: 129, validators: 64, totalNeurons: 12345, last_issuance_ts: NOW / 1000 };

test('does nothing without data and keeps the previous values', page(async ({ text }) => {
  await updateNetworkStats(null);
  assert.equal(text('blockHeight'), '');
}));

test('numbers: block height, subnets without the root network, validators, neurons, skeletons removed', page(async ({ b, text, badges }) => {
  supply(9_000_000);
  await updateNetworkStats(base);
  assert.equal(text('blockHeight'), '7,654,321');
  assert.equal(text('subnets'), '128');
  assert.equal(text('validators'), '64');
  assert.equal(text('totalNeurons'), '12,345');
  assert.ok(!b.els.blockHeight.classList.contains('skeleton-text'));
  assert.match(badges.blockHeightCard.attrs['data-tooltip'], /^Current block height[\s\S]*Block: 7,654,321[\s\S]*Last updated:/);
  assert.match(badges.subnetsCard.attrs['data-tooltip'], /root network SN0 is not counted/);
  assert.match(badges.validatorsCard.attrs['data-tooltip'], /Source: Bittensor SDK/);
  assert.match(badges.neuronsCard.attrs['data-tooltip'], /Total number of neurons/);
  await updateNetworkStats({ subnets: 0 });
  assert.equal(text('subnets'), '0');
}));

test('emission: halving estimate first, then projection average, then the static value, else a dash', page(async ({ b, text, badges }) => {
  supply(9_000_000);
  const est = [{ remaining: 0 }, { emission_used: '3600.123', method: 'emission_7d', gps_stage: 'long_range', confidence: 'high' }];
  await updateNetworkStats({ ...base, halving_estimates: est });
  assert.equal(text('emission'), '3,600.13');
  assert.match(b.els.emission.title, /7-day average/);
  assert.match(badges.emissionCard.attrs['data-tooltip'], /Method: 7-day moving average\nPhase: far from the halving \(over 7 days\)\nConfidence: high/);
  await updateNetworkStats({ ...base, halving_estimates: [est[0], { emission_used: 1800, method: 'empirical_halved', gps_stage: 'weird_stage' }] });
  assert.match(b.els.emission.title, /measured before the halving, halved/);
  assert.match(badges.emissionCard.attrs['data-tooltip'], /measured before the halving, then halved\nPhase: weird stage/);
  await updateNetworkStats({ ...base, avg_emission_for_projection: 3599.991, projection_method: 'emission_30d' });
  assert.equal(text('emission'), '3,600.00');
  assert.match(b.els.emission.title, /emission_30d/);
  assert.match(badges.emissionCard.attrs['data-tooltip'], /Based on our own issuance history/);
  await updateNetworkStats({ ...base, emission: 7200 });
  assert.equal(text('emission'), '7,200.00');
  assert.match(badges.emissionCard.attrs['data-tooltip'], /Reported emission rate \(static\)/);
  // a formatted string must not turn into NaN
  await updateNetworkStats({ ...base, emission: '7,200' });
  assert.equal(text('emission'), '7,200.00');
  await updateNetworkStats({ ...base, emission: null });
  assert.equal(text('emission'), '—');
  assert.match(badges.emissionCard.attrs['data-tooltip'], /Emission: unavailable/);
}));

test('circulating supply: from the API, with the source; derived from the block height when the API fails', page(async ({ text, badges }) => {
  let updates = 0;
  window._circSupplySource = 'taostats';
  supply(9_123_456);
  await updateNetworkStats(base, { tryUpdateMarketCapAndFDV: () => { updates += 1; } });
  assert.equal(text('circulatingSupply'), '9.12M τ');
  assert.equal(window.circulatingSupply, 9_123_456);
  assert.match(badges.circSupplyCard.attrs['data-tooltip'], /Exact: 9,123,456\.00 TAO[\s\S]*Source: taostats/);
  assert.equal(updates, 1);
  supply(null);
  await updateNetworkStats({ ...base, blockHeight: 5_000_000 });
  assert.equal(text('circulatingSupply'), '5.00M τ');
  assert.match(badges.circSupplyCard.attrs['data-tooltip'], /Block-derived \(fallback\)/);
  assert.equal(window.circulatingSupply, 5_000_000);
}));

test('halving: remaining supply over daily emission gives the date; on-chain issuance beats the circulating supply', page(async ({ pill }) => {
  supply(8_000_000);
  await updateNetworkStats({ ...base, emission: 7200, totalIssuanceHuman: 9_000_000 });
  assert.equal(window._halvingSupplySource, 'on-chain');
  assert.equal(window._halvingIndex, 0);
  const days = (window.halvingDate.getTime() - NOW) / 86400e3;
  assert.ok(Math.abs(days - 1_500_000 / 7200) < 0.01, `days ${days}`);
  assert.match(pill.attrs['data-tooltip'], /Next threshold: 10,500,000\.00 TAO\nRemaining: 1,500,000\.00 TAO\nSource: On-chain \(TotalIssuance\)/);
  await updateNetworkStats({ ...base, emission: 7200 });
  assert.equal(window._halvingSupplySource, 'taostats');
  assert.match(pill.attrs['data-tooltip'], /Source: Taostats \(circulating_supply\)/);
}));

test('halving: the backend ETA wins, past estimates are skipped, and without any rate there is no date', page(async ({ pill }) => {
  supply(9_000_000);
  const eta = new Date(NOW + 10 * 86400e3).toISOString();
  await updateNetworkStats({ ...base, halving_estimates: [{ remaining: 0, eta: 'x' }, { remaining: 5, eta, step: 2, threshold: 15750000, days: 10.2, emission_used: 3600, method: 'emission_7d' }] });
  assert.equal(window.halvingDate.toISOString(), eta);
  assert.match(pill.attrs['data-tooltip'], /Halving projections:\n#2 15\.75M - 7d - ~10d → 2026-12-20 12:00 UTC \(3,600\/day\)/);
  await updateNetworkStats({ ...base, emission: 7200, halving_estimates: [{ remaining: 5 }] });
  assert.ok(window.halvingDate instanceof Date, 'local calculation when the estimate has no ETA');
  await updateNetworkStats({ ...base, halving_estimates: [{ remaining: 5 }] });
  assert.equal(window.halvingDate, null, 'no ETA and no rate');
  await updateNetworkStats({ ...base });
  assert.equal(window.halvingDate, null);
}));

test('halving: the emission is estimated from the change in supply between two refreshes', page(async () => {
  supply(9_000_000);
  await updateNetworkStats({ ...base });
  assert.equal(window.halvingDate, null, 'first refresh has nothing to compare with');
  mock.timers.tick(86400e3);
  supply(9_007_200);
  await updateNetworkStats({ ...base });
  const days = (window.halvingDate.getTime() - Date.now()) / 86400e3;
  assert.ok(Math.abs(days - (10_500_000 - 9_007_200) / 7200) < 0.5, `days ${days}`);
}));

test('halving: crossing a threshold records it once, flashes the pill for eight seconds and moves on to the next one', page(async ({ pill }) => {
  supply(10_499_000);
  await updateNetworkStats({ ...base, emission: 3600, totalIssuanceHuman: 10_499_000 });
  assert.equal(window.halvingJustHappened, undefined);
  supply(10_500_500);
  await updateNetworkStats({ ...base, emission: 3600, totalIssuanceHuman: 10_500_500 });
  assert.equal(window.halvingJustHappened.threshold, 10_500_000);
  assert.equal(window._halvingIndex, 1);
  assert.equal(JSON.parse(localStorage.getItem('bittensor_last_halving')).threshold, 10_500_000);
  assert.ok(pill.classList.contains('just-halved'));
  mock.timers.tick(8000);
  assert.ok(!pill.classList.contains('just-halved'));
  assert.match(pill.attrs['data-tooltip'], /Next threshold: 15,750,000\.00 TAO/);
  assert.match(pill.attrs['data-tooltip'], /Last reached: 10\.50M → 2026-12-10 12:00:00 UTC → Avg emission used: 7,200\.00 TAO\/day/);
}));

test('pill tooltip: the three projection phases, the confidence class and the measured pre-halving emission', page(async ({ pill }) => {
  supply(9_000_000);
  const est = over => [{ remaining: 5, step: 2, threshold: 15750000, days: 3, emission_used: 1800, eta: new Date(NOW + 3 * 86400e3).toISOString(), ...over }];
  await updateNetworkStats({ ...base, projection_confidence: 'High', halving_estimates: est({ method: 'empirical_halved', days_since_halving: 2.25, data_clean_in_days: 4.75 }), last_halving: { at: NOW - 3600e3, threshold: 10500000 }, pre_halving_emission: 3601.5 });
  let t = pill.attrs['data-tooltip'];
  assert.match(t, /Doug's Cheat Active \(Stage 1\)\n {3}└─ 2\.3d post-halving \| Clean in: 4\.8d/);
  assert.match(t, /Measured 3600\.00 τ\/day → halved to 1800\.00 τ\/day/);
  assert.match(t, /Last reached: 10\.50M → 2026-12-10 11:00:00 UTC → Avg emission used: 3,601\.50 TAO\/day/);
  assert.match(t, /Halving projection confidence: High/);
  assert.ok(pill.classList.contains('confidence-high'));

  await updateNetworkStats({ ...base, projection_confidence: 'low', halving_estimates: est({ method: 'theoretical' }) });
  assert.match(pill.attrs['data-tooltip'], /Theoretical Emission \(Fallback\)/);
  assert.ok(pill.classList.contains('confidence-low') && !pill.classList.contains('confidence-high'));

  await updateNetworkStats({ ...base, projection_confidence: 'medium', halving_estimates: est({ method: 'emission_30d' }) });
  assert.match(pill.attrs['data-tooltip'], /Full GPS Operation \(Stage 3\)/);
  assert.ok(pill.classList.contains('confidence-medium'));

  await updateNetworkStats({ ...base, projection_confidence: 'whatever' });
  assert.ok(!['confidence-low', 'confidence-medium', 'confidence-high'].some(c => pill.classList.contains(c)));
}));

test('state for the next refresh is kept and the countdown is started', page(async () => {
  supply(9_000_000);
  await updateNetworkStats({ ...base, totalIssuanceHuman: 9_000_001 });
  assert.equal(window._prevHalvingSupply, 9_000_001);
  assert.equal(window._prevHalvingTs, NOW);
  assert.equal(window._prevCircSupply, 9_000_000);
  assert.ok(window.halvingInterval, 'countdown timer is running');
}));
