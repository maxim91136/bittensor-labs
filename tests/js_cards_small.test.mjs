// Top validators card and developer activity card.
import test, { mock } from 'node:test';
import assert from 'node:assert';
import { installBrowser, fakeFetch, FakeElement } from './helpers/browser.mjs';
import { loadTopValidatorsDisplay, initTopValidatorsDisplay } from '../js/modules/topValidatorsDisplay.js';
import { initDeveloperActivityDisplay, fetchGitHubActivity, updateDeveloperActivityCard } from '../js/modules/developerActivityDisplay.js';

const run = fn => async () => {
  const b = installBrowser();
  const ce = console.error, cw = console.warn;
  console.error = console.warn = () => {};
  try { await fn(b); } finally { console.error = ce; console.warn = cw; mock.timers.reset(); b.restore(); }
};
const v = (hotkey, extra = {}) => ({ hotkey, name: `V-${hotkey}`, stake_formatted: '1.0M τ', dominance: 4.2, nominators: 12345, ...extra });

test('top validators: rows with stake, dominance, nominators and the update time', run(async b => {
  const list = new FakeElement('list'), upd = b.el('validatorsUpdate');
  globalThis.fetch = fakeFetch({ '/api/top_validators_history': 500, '/api/top_validators': { last_updated: '2026-12-10T10:00:00Z', top_validators: [v('a'), v('b', { name: null, stake_formatted: null, dominance: null, nominators: null })] } });
  await loadTopValidatorsDisplay(list);
  assert.match(list.innerHTML, /<td class="validator-col">V-a<\/td>/);
  assert.match(list.innerHTML, /12,345/);
  assert.match(list.innerHTML, /Validator 2<\/td>\s*<td class="stake-col">—<\/td>\s*<td class="dominance-col">—<\/td>\s*<td class="nominators-col">—/);
  assert.match(upd.textContent, /^Updated: /);
  assert.ok(!/rank-(up|down|new)/.test(list.innerHTML), 'no history, no arrows');
}));

test('top validators: rank changes against the snapshot of a day ago, NEW for unknown ones, at most ten rows', run(async () => {
  const list = new FakeElement('list');
  const hist = { ago: { '1d': { entries: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] } } };
  const top = ['c', 'a', 'b', 'x'].map(k => v(k));
  globalThis.fetch = fakeFetch({ '/api/top_validators_history': hist, '/api/top_validators': { top_validators: top } });
  await loadTopValidatorsDisplay(list);
  assert.match(list.innerHTML, /1 <span class="rank-up">▲2<\/span>/);
  assert.match(list.innerHTML, /2 <span class="rank-down">▼1<\/span>/);
  assert.match(list.innerHTML, /3 <span class="rank-down">▼1<\/span>/);
  assert.match(list.innerHTML, /4 <span class="rank-new">NEW<\/span>/);
  globalThis.fetch = fakeFetch({ '/api/top_validators_history': hist, '/api/top_validators': { top_validators: Array.from({ length: 15 }, (_, i) => v(`k${i}`)) } });
  await loadTopValidatorsDisplay(list);
  assert.equal(list.innerHTML.match(/<tr>/g).length, 10);
}));

test('top validators: empty data, API errors and unreadable history are handled', run(async () => {
  const list = new FakeElement('list');
  globalThis.fetch = fakeFetch({ '/api/top_validators_history': 500, '/api/top_validators': { top_validators: [] } });
  await loadTopValidatorsDisplay(list);
  assert.match(list.innerHTML, /No validator data available/);
  globalThis.fetch = fakeFetch({ '/api/top_validators_history': 500, '/api/top_validators': 500 });
  await loadTopValidatorsDisplay(list);
  assert.match(list.innerHTML, /Error loading validator data/);
  const broken = { ok: true, json: async () => { throw new Error('bad json'); } };
  globalThis.fetch = async url => (String(url).includes('history') ? broken : { ok: true, json: async () => ({ top_validators: [v('a')] }) });
  await loadTopValidatorsDisplay(list);
  assert.match(list.innerHTML, /V-a/);
  await loadTopValidatorsDisplay(null);
  globalThis.fetch = fakeFetch({ '/api/top_validators': { top_validators: [{ ...v('a'), name: '<img src=x onerror=1>' }] } });
  await loadTopValidatorsDisplay(list);
  assert.ok(!list.innerHTML.includes('<img'), 'on-chain names are escaped');
}));

test('top validators: init needs both elements and returns a refresh function', run(async b => {
  assert.equal(initTopValidatorsDisplay(), null);
  b.el('topValidatorsDisplayTable');
  assert.equal(initTopValidatorsDisplay(), null);
  const list = b.el('topValidatorsDisplayList');
  globalThis.fetch = fakeFetch({ '/api/top_validators_history': 500, '/api/top_validators': { top_validators: [v('a')] } });
  const refresh = initTopValidatorsDisplay();
  await new Promise(r => setImmediate(r));
  assert.match(list.innerHTML, /V-a/);
  list.innerHTML = '';
  refresh();
  await new Promise(r => setImmediate(r));
  assert.match(list.innerHTML, /V-a/);
}));

const ACTIVITY = {
  _timestamp: new Date(Date.now() - 5 * 3600e3).toISOString(),
  totals: { active_devs_30d: 1234, active_devs_7d: 56, commits_30d: 4321, commits_7d: 78, total_contributors: 9876 },
  repos: [{ repo: 'opentensor/bittensor', commits_30d: 100 }, { repo: 'opentensor/subtensor', commits_30d: 50 }, { repo: 'opentensor/idle' }]
};

test('developer activity: headline numbers, repository bars scaled to the busiest repo, relative time', run(async b => {
  const ids = ['devActiveDevs30d', 'devActiveDevs7d', 'devCommits30d', 'devCommits7d', 'devContributors', 'devReposList', 'devActivityUpdate'];
  ids.forEach(i => b.el(i));
  updateDeveloperActivityCard(ACTIVITY);
  assert.equal(b.els.devActiveDevs30d.textContent, '1,234');
  assert.equal(b.els.devActiveDevs7d.textContent, '+56 (7d)');
  assert.equal(b.els.devCommits30d.textContent, '4,321');
  assert.equal(b.els.devContributors.textContent, '9,876');
  const html = b.els.devReposList.innerHTML;
  assert.match(html, /title="opentensor\/bittensor">bittensor <span class="dev-repo-archived">archived<\/span><\/span>[\s\S]*width: 100%/);
  assert.match(html, /width: 50%/);
  assert.match(html, /width: 0%[\s\S]*0 commits/);
  assert.equal(b.els.devActivityUpdate.textContent, 'Updated: 5h ago');
}));

test('developer activity: relative time wording and missing numbers', run(async b => {
  b.el('devActivityUpdate'); b.el('devActiveDevs30d'); b.el('devActiveDevs7d');
  const at = h => updateDeveloperActivityCard({ totals: {}, _timestamp: new Date(Date.now() - h * 3600e3).toISOString() });
  at(0); assert.equal(b.els.devActivityUpdate.textContent, 'Updated: Just now');
  at(30); assert.equal(b.els.devActivityUpdate.textContent, 'Updated: 1 day ago');
  at(80); assert.equal(b.els.devActivityUpdate.textContent, 'Updated: 3 days ago');
  assert.equal(b.els.devActiveDevs30d.textContent, '—');
  assert.equal(b.els.devActiveDevs7d.textContent, '', 'untouched without a 7d number');
  updateDeveloperActivityCard(null);
  updateDeveloperActivityCard({});
}));

test('developer activity: fetch, init and refresh', run(async b => {
  globalThis.fetch = fakeFetch({ '/api/github_activity': ACTIVITY });
  assert.equal((await fetchGitHubActivity()).totals.commits_7d, 78);
  globalThis.fetch = fakeFetch({ '/api/github_activity': 500 });
  assert.equal(await fetchGitHubActivity(), null);
  assert.equal(await initDeveloperActivityDisplay(), null, 'no card on the page');
  b.el('devActivityCard'); b.el('devCommits30d');
  globalThis.fetch = fakeFetch({ '/api/github_activity': ACTIVITY });
  const refresh = await initDeveloperActivityDisplay();
  assert.equal(b.els.devCommits30d.textContent, '4,321');
  b.els.devCommits30d.textContent = '';
  await refresh();
  assert.equal(b.els.devCommits30d.textContent, '4,321');
  globalThis.fetch = fakeFetch({ '/api/github_activity': 500 });
  await refresh();
  assert.equal(b.els.devCommits30d.textContent, '4,321', 'a failed refresh keeps the numbers');
}));
