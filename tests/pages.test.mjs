// The pages beside the dashboard: race, halving, their handlers in both languages.
import test from 'node:test';
import assert from 'node:assert';
import { raceData, nameAt, renderRace } from '../functions/_shared/racePage.js';
import { halvingPlan, curves, renderHalving } from '../functions/_shared/halvingPage.js';
import { timeChart, sparkline, linePath, langOf, href, read } from '../functions/_shared/page.js';
import { kv, ctx } from './helpers/ctx.mjs';

const DAY = 86400000;
const T0 = Date.parse('2026-12-01T12:00:00Z');
const snap = (d, list) => ({ _timestamp: new Date(T0 + d * DAY).toISOString(), entries: list.map(([id, value, name]) => ({ id, value, name })) });
const history = [
  snap(0, [['1', 10, 'One'], ['2', 8, 'Two <b>'], ['0', 99, 'root']]),
  snap(1, [['1', 9, 'One'], ['2', 11, 'Two <b>']]),
  snap(2, [['2', 12, 'Zwei'], ['3', 7, null], ['1', 0, 'One']]),
  { _timestamp: 'broken', entries: [] }
];
const metrics = {
  totalIssuanceHuman: 11859639.06, emission_30d: 3586.376, last_issuance_ts: 1797981474,
  last_halving: { threshold: 10500000, at: 1765805460000, block: 7103976 }
};

test('race: one reading per day, root and zero stay out, reigns add up, names follow their day', () => {
  const r = raceData(history);
  assert.equal(r.days.length, 3);
  assert.deepEqual(r.days[2][1], [['2', 12], ['3', 7]]);
  assert.deepEqual(r.reigns, [{ id: '1', from: 0, to: 0 }, { id: '2', from: 1, to: 2 }]);
  assert.deepEqual(r.leaders, ['1', '2']);
  assert.deepEqual([nameAt(r.names, '2', 1), nameAt(r.names, '2', 2), nameAt(r.names, '3', 2), nameAt(r.names, '9', 0)], ['Two <b>', 'Zwei', 'SN3', 'SN9']);
});

test('race page: complete without script, data is inert JSON, too little history gives nothing', () => {
  const en = renderRace(history);
  assert.equal((en.match(/class="racer"/g) || []).length, 2);
  assert.match(en, /<strong>2 subnets<\/strong> held first place/);
  assert.match(en, /below #20/);
  const json = en.match(/<script type="application\/json" id="data">(.*?)<\/script>/i)[1];
  assert.ok(!json.includes('<'));
  assert.equal(JSON.parse(json).days.length, 3);
  const de = renderRace(history.slice(1), 'de');
  assert.match(de, /Ein Subnet stand in dieser Zeit auf Platz\u00a01/);
  assert.match(de, /href="\/de\/subnet\/2"/);
  assert.equal(renderRace(history.slice(0, 1)), null);
  assert.equal(renderRace(null), null);
});

test('halving: next date from supply and measured emission, every later step at half the pace', () => {
  const p = halvingPlan(metrics);
  assert.equal(p.next.n, 2);
  assert.equal(new Date(p.next.at).toISOString().slice(0, 7), '2029-12');
  assert.equal(p.steps[0].at, 1765805460000);
  assert.equal(p.steps[2].before, metrics.emission_30d / 2);
  assert.ok(Math.abs((p.steps[3].at - p.steps[2].at) - (p.steps[2].at - p.steps[1].at)) < 1000);
  assert.ok(Math.abs(p.progress - 0.259) < 0.001);
  const c = curves(p);
  assert.equal(c.supply[1][1], metrics.totalIssuanceHuman);
  assert.equal(c.pace.at(-1)[1], metrics.emission_30d / 8);
});

test('halving: no measured emission, no date; no stored halving, no invented one', () => {
  assert.equal(halvingPlan(null), null);
  assert.equal(halvingPlan({ ...metrics, emission_30d: null }), null);
  assert.equal(halvingPlan({ ...metrics, totalIssuanceHuman: 20999999 }), null);
  assert.equal(renderHalving({}), null);
  const page = renderHalving({ ...metrics, last_halving: null });
  assert.match(page, /no data · done/);
  assert.ok(!page.includes('The first halving came on'));
});

test('halving page: German and English', () => {
  assert.match(renderHalving(metrics, 'de'), /Etwa Dezember 2029/);
  const en = renderHalving(metrics);
  assert.match(en, /About December 2029/);
  assert.match(en, /At full pace<b>7 Dec 2029<\/b>1,081 days/);
  assert.match(en, /As in the last 30 days<b>11 Dec 2029<\/b>1,085 days/);
  assert.match(en, /÷ 3,600 = 1,081 days/);
  assert.match(en, /block 7,103,976/);
});

test('charts: gaps break the line, too few points give no chart', () => {
  assert.equal(linePath([[0, 1], [1, null], [2, 3], [3, 4]], x => x, y => y), 'M0.0 1.0M2.0 3.0L3.0 4.0');
  assert.equal(sparkline([null, 1]), '');
  assert.match(sparkline([0, 0, 0]), /<path d="M2\.0 24\.0/);
  const opt = { title: 'a', sub: 'b', format: String, dayText: String };
  assert.equal(timeChart({ points: [[0, 1]], ...opt }), '');
  assert.ok(!timeChart({ points: [[0, 1], [1, null], [2, 3]], ...opt }).includes('class="area'));
  assert.match(timeChart({ points: [[0, 1], [1, 2], [2, 3]], now: 1, ...opt }), /line ahead/);
});

test('language from the address', async () => {
  assert.deepEqual(['https://x/de/race/', 'https://x/de', 'https://x/race/', 'https://x/design'].map(langOf), ['de', 'de', 'en', 'en']);
  assert.equal(href('de', '/race/'), '/de/race/');
  assert.equal(await read({ METRICS_KV: kv({ a: new Error('down') }) }, 'a'), null);
  assert.equal(await read({}, 'a'), null);
  const old = { _timestamp: '2026-11-12T00:00:00Z', entries: [{ id: '1', value: 5 }] }, zero = { _timestamp: '2026-11-20T00:00:00Z', entries: [{ id: '1', value: 0 }] }, real = { _timestamp: '2026-11-28T00:00:00Z', entries: [{ id: '1', value: 5 }] };
  assert.deepEqual(await read({ METRICS_KV: kv({ top_subnets_history: [old, zero, real] }) }, 'top_subnets_history'), [real], 'frozen and zero days are left out');
});

test('handlers answer in both languages, with an honest message when data is missing', async () => {
  const store = kv({ top_subnets_history: history, metrics, top_subnets: { last_updated: '2026-12-03T12:00:00Z', all_subnets: [{ netuid: 2, subnet_name: 'Zwei', estimated_emission_daily: 12 }] } });
  const page = async (file, path, params, s = store) => {
    const { onRequestGet } = await import(`../functions/${file}`);
    const res = await onRequestGet(ctx({ url: `https://site.test${path}`, store: s, params }));
    return [res.status, await res.text(), res.headers.get('Content-Security-Policy')];
  };
  for (const [file, path, params, text] of [
    ['race/index.js', '/race/', {}, 'The race of the subnets'], ['de/race/index.js', '/de/race/', {}, 'Das Rennen der Subnets'],
    ['halving/index.js', '/halving/', {}, 'The next halving'], ['de/halving/index.js', '/de/halving/', {}, 'Das nächste Halving'],
    ['subnet/index.js', '/subnet/', {}, 'Every subnet'], ['de/subnet/index.js', '/de/subnet/', {}, 'Alle Subnets'],
    ['subnet/[netuid].js', '/subnet/2', { netuid: '2' }, 'Key figures'], ['de/subnet/[netuid].js', '/de/subnet/2', { netuid: '2' }, 'Kennzahlen']
  ]) {
    const [status, body, csp] = await page(file, path, params);
    assert.equal(status, 200, path);
    assert.ok(body.includes(text), path);
    assert.match(csp, /script-src 'self';/);
  }
  assert.equal((await page('subnet/[netuid].js', '/subnet/77', { netuid: '77' }))[0], 404);
  const wrong = await page('de/subnet/[netuid].js', '/de/subnet/abc', { netuid: 'abc' });
  assert.deepEqual([wrong[0], wrong[1].includes('Subnet nicht gefunden'), wrong[1].includes('noindex')], [404, true, true]);
  for (const f of ['race/index.js', 'halving/index.js', 'subnet/index.js']) for (const p of ['/x/', '/de/x/']) assert.equal((await page(f, p, {}, kv()))[0], 503);
});
