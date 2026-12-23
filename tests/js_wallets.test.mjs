// Top wallets card, the TAO distribution, the decentralization score and the experimental TDS / EDS / hybrid scores.
import test, { mock } from 'node:test';
import assert from 'node:assert';
import { installBrowser, fakeFetch, FakeElement } from './helpers/browser.mjs';
import { loadTopWalletsDisplay, loadDistribution, loadDecentralization, loadExperimentalDecentralization, initTopWalletsDisplay } from '../js/modules/topWalletsDisplay.js';

const run = fn => async () => {
  const b = installBrowser();
  const ce = console.error, cw = console.warn;
  console.error = console.warn = () => {};
  try { await fn(b); } finally { console.error = ce; console.warn = cw; mock.timers.reset(); b.restore(); }
};
const w = (address, extra = {}) => ({ address, address_short: `${address.slice(0, 3)}…`, balance_total: 1_234_567.8, dominance: 3.14159, staked_percent: 88.8, ...extra });

test('top wallets: rows, identity, number formats and rank changes against the snapshot of a day ago', run(async b => {
  const list = new FakeElement('list'), upd = b.el('walletsUpdate');
  globalThis.fetch = fakeFetch({
    '/api/top_wallets_history': { ago: { '1d': { entries: [{ id: 'aaa' }, { id: 'bbb' }, { id: 'ccc' }] } } },
    '/api/top_wallets': { last_updated: '2026-12-10T10:00:00Z', wallets: [w('ccc', { identity: 'Foundation' }), w('aaa'), w('bbb'), w('new', { balance_total: null, dominance: null, staked_percent: null, address_short: null })] }
  });
  await loadTopWalletsDisplay(list);
  const html = list.innerHTML;
  assert.match(html, /<span class="wallet-identity">Foundation<\/span><span class="wallet-address">ccc…<\/span>/);
  assert.match(html, /<span class="wallet-address wallet-address-only">aaa…<\/span>/);
  assert.match(html, /1,234,568 τ/);
  assert.match(html, /3\.14%/);
  assert.match(html, /88\.80%/);
  assert.match(html, /1 <span class="rank-up">▲2<\/span>/);
  assert.match(html, /2 <span class="rank-down">▼1<\/span>/);
  assert.match(html, /4 <span class="rank-new">NEW<\/span>/);
  assert.match(html, /Unknown[\s\S]*—[\s\S]*—[\s\S]*—/);
  assert.match(upd.textContent, /^Updated: /);
}));

test('top wallets: empty list, API error and broken history', run(async () => {
  const list = new FakeElement('list');
  globalThis.fetch = fakeFetch({ '/api/top_wallets_history': 500, '/api/top_wallets': { wallets: [] } });
  await loadTopWalletsDisplay(list);
  assert.match(list.innerHTML, /No wallet data available/);
  globalThis.fetch = fakeFetch({ '/api/top_wallets': 500, '/api/top_wallets_history': 500 });
  await loadTopWalletsDisplay(list);
  assert.match(list.innerHTML, /Error loading wallet data/);
  globalThis.fetch = async url => (String(url).includes('history') ? { ok: true, json: async () => { throw new Error('bad'); } } : { ok: true, json: async () => ({ wallets: [w('abc')] }) });
  await loadTopWalletsDisplay(list);
  assert.match(list.innerHTML, /abc…/);
  assert.equal(await loadTopWalletsDisplay(null), undefined);
}));

test('distribution: thresholds, brackets, sample size and time', run(async b => {
  const ids = ['percentile1', 'percentile3', 'percentile5', 'percentile10', 'bracket10000', 'bracket1000', 'bracket100', 'bracket10', 'distributionMeta', 'distributionUpdate'];
  ids.forEach(i => b.el(i));
  globalThis.fetch = fakeFetch({ '/api/distribution': {
    percentiles: { 1: { threshold: 12345.6 }, 3: { threshold: 2000 }, 5: { threshold: 900 }, 10: { threshold: 120 } },
    brackets: { 10000: { count: 1500, percentage: 0.5 }, 1000: { count: 12, percentage: 3 }, 100: { count: 3, percentage: 4 }, 10: { count: 4, percentage: 5 } },
    sample_size: 123456, last_updated: '2026-12-10T10:00:00Z' } });
  await loadDistribution();
  assert.equal(b.els.percentile1.textContent, '≥ 12,346 τ');
  assert.equal(b.els.percentile10.textContent, '≥ 120 τ');
  assert.equal(b.els.bracket10000.textContent, '1,500 (0.5%)');
  assert.equal(b.els.bracket10.textContent, '4 (5%)');
  assert.equal(b.els.distributionMeta.textContent, 'Largest 123,456 wallets');
  assert.match(b.els.distributionUpdate.textContent, /^Updated: /);
  globalThis.fetch = fakeFetch({ '/api/distribution': {
    percentiles: {}, brackets: { 10: { count: 20000, percentage: 10 }, 100: { count: 6757, percentage: 3.38 } },
    sample_size: 20000, total_wallets: 200000, total_wallets_source: 'taostats' } });
  await loadDistribution();
  assert.equal(b.els.bracket10.textContent, '≥ 20,000', 'the whole sample is above the limit: the real number is unknown');
  assert.equal(b.els.bracket100.textContent, '6,757 (3.38%)');
  assert.equal(b.els.distributionMeta.textContent, 'Largest 20,000 wallets of about 200,000 (assumed)');
  b.els.percentile1.textContent = 'keep';
  globalThis.fetch = fakeFetch({ '/api/distribution': { nothing: true } });
  await loadDistribution();
  assert.equal(b.els.percentile1.textContent, 'keep');
  globalThis.fetch = fakeFetch({ '/api/distribution': 500 });
  await loadDistribution();
  globalThis.fetch = fakeFetch({ '/api/distribution': new Error('x') });
  await loadDistribution();
}));

const DEC = {
  score: 72, rating: 'Good', last_updated: '2026-12-10T10:00:00Z',
  components: { wallet_score: 60, validator_score: 70, subnet_score: 80 },
  validator_analysis: { nakamoto_coefficient: 5, gini: 0.8123, top_10_concentration: 0.456, total_validators: 64 },
  subnet_analysis: { nakamoto_coefficient: 20, emission_hhi: 0.05678, top_5_emission_concentration: 0.3333, total_subnets: 128 },
  wallet_analysis: { whales_10k_plus: { count: 300, percentage: 1.234 }, top_1_percent: { threshold_tao: 4567.8 }, total_wallets: 45000 }
};
const DEC_IDS = ['decentralizationScore', 'decentralizationRating', 'decentralizationBar', 'decentralizationDescription', 'walletScore', 'validatorScore', 'subnetScore', 'validatorNakamoto', 'validatorNakamotoContext', 'validatorGini', 'validatorTop10', 'totalValidators', 'subnetNakamoto', 'subnetNakamotoContext', 'subnetHHI', 'subnetTop5', 'totalSubnets', 'whaleCount', 'whalePercent', 'top1Threshold', 'totalWallets', 'decentralizationUpdate'];

test('decentralization: score, rating, description by band, components and metrics', run(async b => {
  DEC_IDS.forEach(i => b.el(i));
  globalThis.fetch = fakeFetch({ '/api/decentralization': DEC });
  await loadDecentralization();
  const t = id => b.els[id].textContent;
  assert.equal(t('decentralizationScore'), '72');
  assert.equal(t('decentralizationRating'), 'Good');
  assert.equal(b.els.decentralizationRating.className, 'score-rating good');
  assert.equal(b.els.decentralizationBar.style.width, '72%');
  assert.match(t('decentralizationDescription'), /^Good distribution/);
  assert.deepEqual([t('walletScore'), t('validatorScore'), t('subnetScore')], ['60', '70', '80']);
  assert.equal(t('validatorNakamoto'), '5');
  assert.equal(t('validatorNakamotoContext'), 'Low');
  assert.equal(b.els.validatorNakamotoContext.className, 'metric-context low');
  assert.equal(t('subnetNakamotoContext'), 'Good');
  assert.equal(t('validatorGini'), '0.812');
  assert.equal(t('validatorTop10'), '46%');
  assert.equal(t('subnetHHI'), '0.0568');
  assert.equal(t('subnetTop5'), '33.33%');
  assert.equal(t('whalePercent'), '1.23%');
  assert.equal(t('top1Threshold'), '4568 τ');
  assert.equal(t('totalWallets'), '45k');
  assert.match(t('decentralizationUpdate'), /^Updated: /);
}));

test('decentralization: description bands, Nakamoto wording and missing parts', run(async b => {
  DEC_IDS.forEach(i => b.el(i));
  const load = async d => { globalThis.fetch = fakeFetch({ '/api/decentralization': d }); await loadDecentralization(); };
  for (const [score, text] of [[85, /well distributed/], [55, /Moderate concentration/], [40, /Concerning/], [10, /High centralization risk/]]) {
    await load({ score });
    assert.match(b.els.decentralizationDescription.textContent, text);
  }
  await load({ score: 1, validator_analysis: { nakamoto_coefficient: 2 }, subnet_analysis: { nakamoto_coefficient: 10 }, wallet_analysis: { total_wallets: 5000 } });
  assert.equal(b.els.validatorNakamotoContext.textContent, 'Critical');
  assert.equal(b.els.subnetNakamotoContext.textContent, 'Moderate');
  assert.equal(b.els.totalWallets.textContent, '5.0k');
  assert.equal(b.els.validatorGini.textContent, '—');
  assert.equal(b.els.decentralizationRating.textContent, '—');
  await load({ score: 1, wallet_analysis: { total_wallets: 500 } });
  assert.equal(b.els.totalWallets.textContent, '500');
  b.els.decentralizationScore.textContent = 'keep';
  await load({ error: 'nope' });
  assert.equal(b.els.decentralizationScore.textContent, 'keep');
  globalThis.fetch = fakeFetch({ '/api/decentralization': 500 });
  await loadDecentralization();
  globalThis.fetch = fakeFetch({ '/api/decentralization': new Error('x') });
  await loadDecentralization();
}));

const EXP_IDS = ['tdsScore', 'edsScore', 'hybridScore', 'expCexHoldings', 'expValTop10', 'expOwnershipGini', 'expStakeSpread', 'expDecentralizationUpdate'];

test('experimental decentralization: technical score from exchange holdings and validator concentration, economic score and hybrid', run(async b => {
  EXP_IDS.forEach(i => b.el(i));
  const wallets = [{ identity: 'Binance Hot', balance_total: 100 }, { identity: 'Someone', balance_total: 700 }, { identity: null, balance_total: 200 }];
  const validators = Array.from({ length: 12 }, () => ({ stake_share: 0.02 }));
  globalThis.fetch = fakeFetch({ '/api/decentralization': DEC, '/api/top_wallets': { wallets }, '/api/top_validators': { top_validators: validators } });
  await loadExperimentalDecentralization();
  const t = id => b.els[id].textContent;
  // CEX share 10% -> score 80; top-10 validators hold 20% -> score 80; TDS = 80
  assert.equal(t('tdsScore'), '80');
  assert.equal(t('expCexHoldings'), '10.0%');
  assert.equal(t('expValTop10'), '20.0%');
  // EDS = (60*.35 + 80*.35 + (1-.8123)*100*.15 + 80*.15) / 1.0 = 21 + 28 + 2.8155 + 12 = 63.8 -> 64
  assert.equal(t('edsScore'), '64');
  assert.equal(t('hybridScore'), '72');
  assert.equal(t('expOwnershipGini'), '0.812');
  assert.equal(t('expStakeSpread'), '80.0%');
  assert.match(t('expDecentralizationUpdate'), /^Updated: /);
}));

test('experimental decentralization: scores use only the parts that exist', run(async b => {
  EXP_IDS.forEach(i => b.el(i));
  globalThis.fetch = fakeFetch({ '/api/decentralization': { components: { wallet_score: 50 } }, '/api/top_wallets': 500, '/api/top_validators': 500 });
  await loadExperimentalDecentralization();
  assert.equal(b.els.tdsScore.textContent, '—');
  assert.equal(b.els.edsScore.textContent, '50');
  assert.equal(b.els.hybridScore.textContent, '50', 'EDS alone');
  assert.equal(b.els.expCexHoldings.textContent, '—');
  globalThis.fetch = fakeFetch({ '/api/decentralization': { components: {} }, '/api/top_wallets': { wallets: [{ identity: 'Kraken', balance_total: 25 }, { balance_total: 75 }] }, '/api/top_validators': 500 });
  await loadExperimentalDecentralization();
  assert.equal(b.els.tdsScore.textContent, '50', 'only the exchange part: 25% held, so 100 - 2 × 25');
  assert.equal(b.els.edsScore.textContent, '—');
  assert.equal(b.els.hybridScore.textContent, '50', 'TDS alone');
  globalThis.fetch = fakeFetch({ '/api/decentralization': { components: {} }, '/api/top_wallets': { wallets: [{ identity: 'Binance', balance_total: 90 }, { balance_total: 10 }] }, '/api/top_validators': { top_validators: [] } });
  await loadExperimentalDecentralization();
  assert.equal(b.els.tdsScore.textContent, '50', 'zero cap: exchange 90% scores 0, validators 100 → average 50');
  globalThis.fetch = fakeFetch({ '/api/decentralization': 500 });
  await loadExperimentalDecentralization();
  globalThis.fetch = fakeFetch({ '/api/decentralization': { error: 'x' } });
  await loadExperimentalDecentralization();
  globalThis.fetch = fakeFetch({ '/api/decentralization': new Error('x') });
  await loadExperimentalDecentralization();
}));

test('init: needs the table and list; returns refresh functions that reload everything', run(async b => {
  assert.equal(initTopWalletsDisplay(), null);
  b.el('topWalletsDisplayTable');
  const list = b.el('topWalletsDisplayList');
  globalThis.fetch = fakeFetch({ '/api/top_wallets': { wallets: [w('abc')] }, '/api/top_wallets_history': 500, '/api/distribution': 500, '/api/decentralization': 500, '/api/top_validators': 500 });
  const api = initTopWalletsDisplay();
  await new Promise(r => setImmediate(r));
  assert.match(list.innerHTML, /abc…/);
  list.innerHTML = '';
  api.refreshAll();
  await new Promise(r => setImmediate(r));
  assert.match(list.innerHTML, /abc…/);
  assert.deepEqual(Object.keys(api).sort(), ['refreshAll', 'refreshDecentralization', 'refreshDistribution', 'refreshExperimental', 'refreshWallets']);
}));
