import test from 'node:test';
import assert from 'node:assert';
import { rankedList, rankWeekAgo, timeText, renderSubnet, renderIndex, renderSitemap, esc } from '../functions/_shared/subnetPage.js';

const raw = {
  last_updated: '2026-12-10T12:00:00+00:00',
  all_subnets: [
    { netuid: 3, subnet_name: 'low', estimated_emission_daily: 10, emission_share_percent: 0.1, neurons: 256, validators: 8 },
    { netuid: 64, taostats_name: 'Chutes <b>x</b>', estimated_emission_daily: 300.5, emission_share_percent: 4.2, neurons: 100, validators: 'x' },
    { netuid: 9, estimated_emission_daily: 50 }
  ]
};
const history = [
  { _timestamp: '2026-12-03T12:10:00+00:00', entries: [{ rank: 1, id: '9' }, { rank: 2, id: '64' }, { rank: 3, id: '3' }] },
  { _timestamp: '2026-12-09T12:00:00+00:00', entries: [{ rank: 1, id: '64' }] }
];

test('ranking follows emission and names fall back to SNx', () => {
  const l = rankedList(raw);
  assert.deepEqual(l.map(x => x.netuid), [64, 9, 3]);
  assert.equal(l[1].name, 'SN9');
});
test('rank a week ago uses the snapshot closest to seven days, else nothing', () => {
  assert.equal(rankWeekAgo(history, 64, raw.last_updated).rank, 2);
  assert.equal(rankWeekAgo([history[1]], 64, raw.last_updated), null);
  assert.equal(rankWeekAgo(null, 64, raw.last_updated), null);
});
test('subnet page: values, escaping, data time, gaps are marked', () => {
  const h = renderSubnet(raw, history, 64);
  assert.match(h, /Rank <strong>#1<\/strong> of 3/);
  assert.match(h, /300\.50 τ/);
  assert.match(h, /2026-12-10T12:00:00\+00:00/);
  assert.match(h, /#2 \(snapshot 2026-12-03\), up 1/);
  assert.ok(!h.includes('<b>x</b>'));
  assert.match(h, /Validators<\/dt><dd>no data/);
});
test('no history: "no data", never a guess', () => {
  assert.match(renderSubnet(raw, null, 3), /Rank a week ago<\/dt><dd>no data/);
});
test('unknown subnet gives null', () => {
  assert.equal(renderSubnet(raw, history, 999), null);
});
test('index and sitemap list every subnet', () => {
  assert.equal((renderIndex(raw).match(/href="\/subnet\/\d+"/g) || []).length, 3);
  assert.equal((renderSitemap(raw).match(/<loc>/g) || []).length, 4);
});
test('no scripts and no external hosts in pages', () => {
  const h = renderSubnet(raw, history, 64) + renderIndex(raw);
  assert.ok(!/<script/i.test(h));
  assert.ok(!/src=/i.test(h));
  assert.equal(esc('<&"\'>'), '&lt;&amp;&quot;&#39;&gt;');
});

test('root network is left out, a subnet without emission has no rank, names fill in from the prices', () => {
  const r = { ...raw, all_subnets: [...raw.all_subnets, { netuid: 0, taostats_name: 'root', estimated_emission_daily: 0 }, { netuid: 109, estimated_emission_daily: 0 }] };
  const l = rankedList(r, { 109: 'armeni', 64: 'other' });
  assert.deepEqual(l.map(x => [x.netuid, x.rank]), [[64, 1], [9, 2], [3, 3], [109, null]]);
  assert.equal(l[3].name, 'armeni');
  assert.match(l[0].name, /^Chutes/);
  assert.equal(renderSubnet(r, history, 0), null);
  assert.match(renderSubnet(r, history, 109), /No emission at the moment, therefore no rank/);
  assert.match(renderSubnet(r, history, 64), /of 3 subnets with emission/);
  assert.match(renderIndex(r), /4 subnets, 3 of them with emission/);
});
test('times read as text, a broken time is "no data"', () => {
  assert.match(timeText('2026-12-22T20:50:03+00:00'), />22 Dec 2026, 20:50 UTC</);
  assert.equal(timeText('x'), 'no data');
  assert.equal(timeText(null), 'no data');
});
