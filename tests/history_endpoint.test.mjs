// Shared handler of the *_history endpoints and the helpers the ranking cards use on top of it.
import test from 'node:test';
import assert from 'node:assert';
import { historyEndpoint, measured, snapshotAgo, tolerance, peakRanks, parseAges } from '../functions/_shared/history.js';
import { esc, formatCompact, formatUsd, updatedText, fetchAgo, rankMap, rankDelta, rankArrow, scoredDays } from '../js/modules/shared.js';

const HOUR = 3600e3, DAY = 24 * HOUR, NOW = Date.parse('2026-12-22T12:00:00Z');
const snap = (hoursAgo, entries = [{}]) => ({ _timestamp: new Date(NOW - hoursAgo * HOUR).toISOString(), entries });
const call = async (value, query = '', method = 'GET') => {
  const store = { get: async () => { if (value instanceof Error) throw value; return typeof value === 'string' || value == null ? value : JSON.stringify(value); } };
  const res = await historyEndpoint('k', 'test')({ request: new Request(`https://x.test/api/k${query}`, { method }), env: { METRICS_KV: store } });
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
};

test('ages are matched by time, not by position, and a gap stays a gap', async () => {
  // Snapshots every 3 to 21 hours, like the real ones
  const history = [snap(200), snap(170), snap(148), snap(40), snap(27), snap(10), snap(0)];
  const { body } = await call(history, '?ago=1d,7d,30d');
  assert.equal(body.newest, '2026-12-22T12:00:00.000Z');
  assert.equal(body.ago['1d']._timestamp, history[4]._timestamp);
  assert.equal(body.ago['7d']._timestamp, history[1]._timestamp);
  assert.equal(body.ago['30d'], null, 'nothing near 30 days');
  assert.equal(snapshotAgo([snap(0), snap(40)], 1, NOW), null, '16 hours off is too far for one day');
  assert.equal(snapshotAgo(null, 1, NOW), null);
  assert.deepEqual([tolerance(1), tolerance(7), tolerance(90)], [6 * HOUR, DAY, DAY]);
});

test('snapshots without a real reading are neither an age nor a peak', async () => {
  const at = (day, ...values) => ({ _timestamp: `2026-${day}T12:00:00Z`, entries: values.map((value, i) => ({ id: String(i), rank: i + 1, value })) });
  const history = [at('11-13', 1196, 985), at('11-20', 0, 0), at('11-28', 0, 331), at('12-05', 300, 200)];
  assert.deepEqual(measured(history, 'top_subnets_history'), history.slice(2));
  assert.deepEqual(measured(history, 'mcap_history'), [history[0], ...history.slice(2)], 'only the emissions were frozen');
  assert.deepEqual(measured(null), []);
  assert.deepEqual(peakRanks([history[2]]), { 1: 2 }, 'a zero has no rank');
  const { body } = await call(history, '?ago=7d,15d&peaks=1');
  assert.equal(body.ago['7d']._timestamp, history[2]._timestamp);
  assert.equal(body.ago['15d'], null, 'the day of zeros is a gap');
});

test('peaks, limit, latest and odd parameters', async () => {
  const history = [snap(48, [{ id: '5', rank: 2 }, { id: '6', rank: 9 }]), snap(24, [{ id: '5', rank: 7 }, { id: '6', rank: 4 }, { id: '7' }]), snap(0)];
  assert.deepEqual(peakRanks(history), { 5: 2, 6: 4 });
  assert.deepEqual((await call(history, '?ago=1d&peaks=1')).body.peaks, { 5: 2, 6: 4 });
  assert.equal((await call(history, '?ago=1d')).body.peaks, undefined);
  assert.equal((await call(history, '?limit=2')).body._count, 2);
  assert.equal((await call(history)).body.history.length, 3);
  assert.equal((await call(history, '?latest=1')).body.snapshot._timestamp, history[2]._timestamp);
  assert.equal((await call(history, '?ago=nonsense')).body.history.length, 3, 'unknown ages fall back to the plain answer');
  assert.deepEqual(parseAges('1d, 7d,0d,-3d,x,1000d'), [1, 7]);
  assert.equal(parseAges(Array.from({ length: 20 }, (_, i) => `${i + 1}d`).join()).length, 6);
});

test('empty, broken and unreachable storage', async () => {
  assert.equal((await call(null)).body._status, 'empty');
  assert.equal((await call('{broken')).status, 500);
  assert.equal((await call(new Error('down'))).status, 500);
  assert.equal((await call([], '', 'POST')).status, 405);
  assert.equal((await call([], '', 'OPTIONS')).status, 204);
  assert.equal((await call({ _timestamp: 'x' }, '?ago=1d')).body.newest, null);
  assert.equal((await historyEndpoint('k', 'x')({ request: new Request('https://x.test/'), env: {} })).status, 500);
});

test('card helpers: numbers, time, escaping, arrows', async () => {
  assert.equal(esc('<b a="1">\'&'), '&lt;b a=&quot;1&quot;&gt;&#39;&amp;');
  assert.equal(esc(null), '');
  assert.deepEqual([0, 5.25, 1500, 2.5e6].map(formatCompact), ['-', '5.3', '1.5K', '2.5M']);
  assert.deepEqual([0, 12, 1500, 2.5e6].map(formatUsd), ['', '$12', '$2K', '$2.5M']);
  assert.equal(updatedText(null), 'Updated: —');
  assert.equal(updatedText('nonsense'), 'Updated: —');
  assert.match(updatedText('2026-12-10T10:00:00Z'), /^Updated: Dec 10, 2026/);
  const map = rankMap({ entries: [{ id: 'a' }, { netuid: 8, rank: 4 }] });
  assert.deepEqual(map, { a: 1, 8: 4 });
  assert.equal(rankMap(null), null);
  assert.equal(rankMap({ entries: [] }), null);
  assert.equal(rankDelta(null, 'a', 1), undefined);
  assert.equal(rankDelta(map, 'z', 1), null);
  assert.equal(rankDelta(map, 8, 1), 3);
  assert.deepEqual([undefined, 0, null, 2, -2].map(rankArrow), ['', '', ' <span class="rank-new">NEW</span>', ' <span class="rank-up">▲2</span>', ' <span class="rank-down">▼2</span>']);
});

test('fetchAgo never throws and names every age', async () => {
  const real = globalThis.fetch;
  try {
    globalThis.fetch = async url => { assert.equal(url, '/api/k?ago=1d,7d&peaks=1'); return { ok: true, json: async () => ({ ago: { '1d': { entries: [] } }, peaks: { a: 1 } }) }; };
    assert.deepEqual(await fetchAgo('/api/k', ['1d', '7d'], { peaks: true }), { ago: { '1d': { entries: [] }, '7d': null }, peaks: { a: 1 } });
    globalThis.fetch = async () => ({ ok: false });
    assert.deepEqual(await fetchAgo('/api/k', ['1d']), { ago: { '1d': null }, peaks: null });
    globalThis.fetch = async () => { throw new Error('offline'); };
    assert.deepEqual(await fetchAgo('/api/k', ['1d']), { ago: { '1d': null }, peaks: null });
  } finally { globalThis.fetch = real; }
});

test('score history: only days with real emission data', () => {
  assert.deepEqual(scoredDays([{ date: '2026-12-01' }, { date: '2026-11-28' }, { date: '2026-11-27' }, {}]).map(e => e.date), ['2026-12-01', '2026-11-28']);
  assert.deepEqual(scoredDays(undefined), []);
});
