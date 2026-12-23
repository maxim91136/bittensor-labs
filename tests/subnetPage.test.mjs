import test from 'node:test';
import assert from 'node:assert';
import { rankedList, rankWeekAgo, renderSubnet, renderIndex, renderSitemap, profile } from '../functions/_shared/subnetPage.js';
import { esc, daily, formats } from '../functions/_shared/page.js';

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
  assert.match(h, /300\.50\u00a0τ/);
  assert.match(h, /datetime="2026-12-10T12:00:00\.000Z"/);
  assert.match(h, /#2<small>3 Dec 2026, since then <span class="up">up 1</);
  assert.ok(!h.includes('<b>x</b>'));
  assert.match(h, /Validators<\/dt><dd>no data/);
});
test('no history: "no data", never a guess', () => {
  assert.match(renderSubnet(raw, null, 3), /Rank a week ago<\/dt><dd>no data/);
});
test('unknown subnet gives null', () => {
  assert.equal(renderSubnet(raw, history, 999), null);
});
test('index and sitemap list every subnet, in both languages', () => {
  assert.equal((renderIndex(raw, history).match(/href="\/subnet\/\d+"/g) || []).length, 3);
  assert.equal((renderIndex(raw, history, null, 'de').match(/href="\/de\/subnet\/\d+"/g) || []).length, 3);
  const map = renderSitemap(raw);
  assert.equal((map.match(/<loc>/g) || []).length, 12);
  assert.match(map, /\/de\/race\/</);
});
test('pages load only own files and carry no inline code', () => {
  const h = renderSubnet(raw, history, 64) + renderIndex(raw, history);
  for (const [, attrs] of h.matchAll(/<script\b([^>]*)>/gi)) assert.match(attrs, /src="\/pages\/|type="application\/ld\+json"/);
  assert.ok(!/(src|<link rel="stylesheet" href)="https?:/i.test(h));
  assert.ok(!/\son\w+=/i.test(h.replace(/<svg[\s\S]*?<\/svg>/g, '')));
  assert.equal(esc('<&"\'>'), '&lt;&amp;&quot;&#39;&gt;');
});
test('root network is left out, a subnet without emission has no rank, names fill in from the prices', () => {
  const r = { ...raw, all_subnets: [...raw.all_subnets, { netuid: 0, taostats_name: 'root', estimated_emission_daily: 0 }, { netuid: 109, estimated_emission_daily: 0 }] };
  const l = rankedList(r, { 109: 'armeni', 64: 'other' });
  assert.deepEqual(l.map(x => [x.netuid, x.rank]), [[64, 1], [9, 2], [3, 3], [109, null]]);
  assert.equal(l[3].name, 'armeni');
  assert.equal(rankedList({ all_subnets: [{ netuid: 5, subnet_name: 'Unknown' }] })[0].name, 'SN5');
  assert.match(l[0].name, /^Chutes/);
  assert.equal(renderSubnet(r, history, 0), null);
  assert.match(renderSubnet(r, history, 109), /No emission at the moment, therefore no rank/);
  assert.match(renderSubnet(r, history, 64), /of 3 subnets with emission/);
  assert.match(renderIndex(r), /4 subnets, 3 of them with emission/);
});
test('profile: one value per day, gaps stay gaps, zero emission has no rank, renamed slots are named', () => {
  const day = (d, entries) => ({ _timestamp: `2026-12-0${d}T10:00:00Z`, entries });
  const h = [
    day(1, [{ rank: 1, id: '7', name: 'Old', value: 9 }]),
    { _timestamp: '2026-12-01T20:00:00Z', entries: [{ rank: 2, id: '7', name: 'Old', value: 8 }] },
    day(2, []),
    day(3, [{ rank: 1, id: '7', name: 'New', value: 12 }]),
    day(4, [{ rank: 5, id: '7', name: 'New', value: 0 }])
  ];
  const p = profile(daily(h), 7);
  assert.deepEqual(p.own.map(d => d.rank), [2, null, 1, null]);
  assert.deepEqual([p.best.rank, p.peak.value, p.topTen, p.led, p.late], [1, 12, 2, 1, false]);
  assert.deepEqual(p.names.map(n => n.name), ['Old', 'New']);
  assert.equal(profile(daily(h), 8), null);
  const page = renderSubnet({ last_updated: '2026-12-04T10:00:00Z', all_subnets: [{ netuid: 7, subnet_name: 'New', estimated_emission_daily: 3 }] }, h, 7,
    { prices: { _timestamp: 'x', subnets: [{ netuid: 7, alpha_price: 0.5, market_cap_tao: 25000, tao_in_pool: 900 }] }, flow: { subnets: { 7: { net_flow_30d_tao: -1200 } } }, owner: { subnets: [{ netuid: 7, dump_score_30d: 134 }] } }, 'de');
  assert.match(page, /trug vorher andere Namen: Old/);
  assert.match(page, /\u22121\.200 τ/);
  assert.match(page, /134\u00a0%/);
  assert.match(page, /Preise keine Daten/);
  assert.match(page, /hreflang="en" href="https:\/\/bittensor-labs\.com\/subnet\/7"/);
});
test('formats: German and English, a missing or broken value is "no data"', () => {
  const [en, de] = [formats('en'), formats('de')];
  assert.match(en.time('2026-12-22T20:50:03+00:00'), />22 Dec 2026, 20:50 UTC</);
  assert.deepEqual([en.time('x'), en.day(null), de.n(null), de.month('x'), de.compact(null), de.signed(null)], ['no data', 'no data', 'keine Daten', 'keine Daten', 'keine Daten', 'keine Daten']);
  assert.deepEqual([de.n(1234.5, 1), en.compact(25000), en.compact(1500), en.signed(3), en.signed(0)], ['1.234,5', '25K', '1,500', '+3', '0']);
});
