// The volume traffic light: change calculation, signal rules and the card update.
import test, { mock } from 'node:test';
import assert from 'node:assert';
import { installBrowser, fakeFetch, FakeElement } from './helpers/browser.mjs';
import * as V from '../js/modules/volumeSignal.js';

const WEEKDAY = Date.parse('2026-12-09T12:00:00Z'); // Wednesday
const WEEKEND = Date.parse('2026-12-12T12:00:00Z'); // Saturday
const at = (ms, fn) => async () => {
  const b = installBrowser();
  mock.timers.enable({ apis: ['Date'], now: ms });
  const log = console.log; console.log = () => {};
  try { await fn(b); } finally { console.log = log; mock.timers.reset(); b.restore(); }
};
const hoursAgo = h => new Date(WEEKDAY - h * 3600e3).toISOString();

test('calculateVolumeChange: needs history and a current volume', at(WEEKDAY, () => {
  assert.equal(V.calculateVolumeChange(null, 5), null);
  assert.equal(V.calculateVolumeChange([{ _timestamp: hoursAgo(1), volume_24h: 1 }], 5), null);
  assert.equal(V.calculateVolumeChange([{}, {}], 0), null);
  assert.equal(V.calculateVolumeChange([{ _timestamp: hoursAgo(30), volume_24h: 0 }, { _timestamp: hoursAgo(1), volume_24h: 5 }], 10), null);
}));

test('calculateVolumeChange: compares with the entry closest to 24h ago and rates the coverage', at(WEEKDAY, () => {
  const mk = (n, spanH) => Array.from({ length: n }, (_, i) => ({ _timestamp: hoursAgo(spanH - (spanH * i) / (n - 1)), volume_24h: i < 3 ? 100 : 120 }));
  const high = V.calculateVolumeChange(mk(60, 25), 150);
  assert.equal(high.confidence, 'high');
  assert.equal(high.samples, 60);
  assert.equal(high.oldVolume, 100);
  assert.equal(Math.round(high.change), 50);
  assert.equal(V.calculateVolumeChange(mk(35, 18), 150).confidence, 'medium');
  assert.equal(V.calculateVolumeChange(mk(5, 5), 150).confidence, 'low');
  const unsorted = [{ _timestamp: hoursAgo(1), volume_24h: 90 }, { _timestamp: hoursAgo(26), volume_24h: 50 }, { _timestamp: hoursAgo(23), volume_24h: 80 }];
  assert.equal(V.calculateVolumeChange(unsorted, 100).oldVolume, 50, 'the newest entry older than 24h is used');
}));

test('getVolumeSignal: missing data is neutral', at(WEEKDAY, () => {
  assert.equal(V.getVolumeSignal(null, 1).signal, 'neutral');
  assert.equal(V.getVolumeSignal(5, null).signal, 'neutral');
}));

test('getVolumeSignal: the four basic quadrants on a weekday', at(WEEKDAY, () => {
  const s = (v, p) => V.getVolumeSignal(v, p).signal;
  assert.equal(s(10, 5), 'green');
  assert.equal(s(10, -5), 'red');
  assert.equal(s(10, 0), 'orange');
  assert.equal(s(-10, 5), 'yellow');
  assert.equal(s(-10, -5), 'red');
  assert.equal(s(0, 0), 'neutral');
  assert.match(V.getVolumeSignal(10, 5).tooltip, /^Bullish\nVolume: \+10\.00%\nPrice: \+5\.00%/);
  assert.match(V.getVolumeSignal(-10, 5).tooltip, /Weak momentum/);
}));

test('getVolumeSignal: weekends raise the threshold by half and say so', at(WEEKEND, () => {
  assert.equal(V.getVolumeSignal(4, 4).signal, 'neutral', '4% is below the 4.5% weekend threshold');
  assert.equal(V.getVolumeSignal(6, 6).signal, 'green');
  assert.match(V.getVolumeSignal(6, 6).tooltip, /Weekend/);
}));

test('getVolumeSignal: a price spike on thin volume is called out, with the traded share when known', at(WEEKDAY, () => {
  window.circulatingSupply = 1000;
  const r = V.getVolumeSignal(2, 12, 5);
  assert.equal(r.signal, 'yellow');
  assert.match(r.tooltip, /^Low Volume Spike/);
  assert.match(r.tooltip, /Traded: 0\.5000% of supply/);
  const r2 = V.getVolumeSignal(-4, 12, 5);
  assert.match(r2.tooltip, /Price surge on low liquidity/);
}));

test('getVolumeSignal: both falling is bearish; with aligned averages and high confidence it reads as a decline on reduced interest', at(WEEKDAY, () => {
  const red = V.getVolumeSignal({ change: -1, confidence: 'low', samples: 10, hoursOfData: 5 }, -1);
  assert.equal(red.signal, 'red');
  assert.match(red.tooltip, /Confidence: low \(10 samples, 5h data\)/);
  const aligned = { ma_short: 3, ma_med: 2, ma_3d: 1, ma_7d: 1 };
  const calm = V.getVolumeSignal({ change: -4, confidence: 'high', samples: 80, hoursOfData: 24 }, -4, null, aligned);
  assert.equal(calm.signal, 'red');
  assert.match(calm.tooltip, /Decline on reduced interest/);
}));

test('getVolumeSignal: strict mode forces red on a clear double drop', at(WEEKDAY, () => {
  V.applyVolumeConfig({ STRICT_DOWN_ALWAYS_RED: true });
  try {
    const r = V.getVolumeSignal({ change: -10, confidence: 'high', samples: 80, hoursOfData: 24 }, -10, null, { ma_short: 3, ma_med: 2, ma_3d: 1, ma_7d: 1 });
    assert.equal(r.signal, 'red');
  } finally { V.applyVolumeConfig({ STRICT_DOWN_ALWAYS_RED: false }); }
}));

test('getVolumeSignal: aligned averages with a strong price move are an immediate sustained green', at(WEEKDAY, () => {
  const r = V.getVolumeSignal(1, 9, null, { ma_short: 3, ma_med: 2, ma_3d: 1, ma_7d: 1 });
  assert.equal(r.signal, 'green');
  assert.match(r.tooltip, /^Strong Bullish/);
}));

test('getVolumeSignal: a marginal sustained move needs two checks in a row', at(WEEKDAY, () => {
  const agg = { ma_short: 3, ma_med: 2, ma_3d: 1, ma_7d: 1 };
  const first = V.getVolumeSignal(7, 0, null, agg);
  assert.notEqual(first.tooltip.split('\n')[0], 'Strong Bullish');
  const second = V.getVolumeSignal(7, 0, null, agg);
  assert.match(second.tooltip, /^Strong Bullish/);
  assert.equal(window._sustainedBullishCount, 2);
  V.getVolumeSignal(0, 0, null, agg);
  assert.equal(window._sustainedBullishCount, 0);
}));

test('getVolumeSignal: market phase and Fear & Greed are written into the tooltip', at(WEEKDAY, () => {
  const fng = c => ({ current: { value: '80', value_classification: c } });
  const bull = V.getVolumeSignal(10, 5, null, { ma_3d: 110, ma_7d: 100 }, fng('Extreme Greed'));
  assert.match(bull.tooltip, /Market: Bullish \(\+10\.00% Vol\. MA 3d\/7d\)/);
  assert.match(bull.tooltip, /Extreme Greed \(80\)/);
  const bear = V.getVolumeSignal(10, 5, null, { ma_3d: 90, ma_7d: 100 }, fng('Fear'));
  assert.match(bear.tooltip, /Market: Bearish/);
  assert.match(bear.tooltip, /panic\?/);
  const neutral = V.getVolumeSignal(10, 5, null, { ma_3d: 101, ma_7d: 100 }, fng('Extreme Fear'));
  assert.match(neutral.tooltip, /Market: Neutral \(\+1\.00%/);
  const only = V.getVolumeSignal(10, 5, null, null, fng('Greed'));
  assert.match(only.tooltip, /Sentiment: greed \(80\)/);
}));

test('applyVolumeConfig: overrides are stored on window and bad input is survived', at(WEEKDAY, () => {
  assert.equal(V.applyVolumeConfig({ VOLUME_SIGNAL_THRESHOLD: 3 }), true);
  assert.equal(window.VOLUME_SIGNAL_CONFIG.VOLUME_SIGNAL_THRESHOLD, 3);
  assert.equal(V.applyVolumeConfig(null), true);
  const real = console.warn; console.warn = () => {};
  Object.defineProperty(window, 'VOLUME_SIGNAL_CONFIG', { configurable: true, get() { throw new Error('x'); } });
  try { assert.equal(V.applyVolumeConfig({}), false); } finally { console.warn = real; delete window.VOLUME_SIGNAL_CONFIG; }
}));

test('fetchVolumeHistory: reads the history, caches it for a minute, and returns null on failure', at(WEEKDAY, async () => {
  globalThis.fetch = fakeFetch({ '/api/taostats_history': [{ _timestamp: 'x', volume_24h: 1 }] });
  const first = await V.fetchVolumeHistory();
  assert.equal(first.length, 1);
  await V.fetchVolumeHistory();
  assert.equal(globalThis.fetch.calls.length, 1, 'served from cache');
  mock.timers.tick(61000);
  globalThis.fetch = fakeFetch({ '/api/taostats_history': [] });
  assert.equal(await V.fetchVolumeHistory(), null, 'empty list');
  mock.timers.tick(61000);
  globalThis.fetch = fakeFetch({ '/api/taostats_history': 500 });
  assert.equal(await V.fetchVolumeHistory(), null);
}));

test('updateVolumeSignal: sets the card class and the tooltip, only touching classes when the signal changes', at(WEEKDAY, async b => {
  const card = new FakeElement('card'), badge = new FakeElement('badge'), sub = new FakeElement('sub');
  card.found['.info-badge'] = badge;
  card.found['.stat-sub'] = sub;
  b.el('volume24h').closestMap = { '.stat-card': card };
  const history = Array.from({ length: 60 }, (_, i) => ({ _timestamp: hoursAgo(25 - i * 0.4), volume_24h: 100 }));
  const serve = () => fakeFetch({
    '/api/taostats_history': history,
    '/api/taostats_aggregates': { ma_short: 2e6, ma_med: 1.5e6, ma_3d: 1.2e3, ma_7d: 900, pct_change_vs_ma_short: 0.1, last_updated: '2026-12-09T10:00:00Z' },
    '/api/cmc?type=fng': 500, '/api/fear_and_greed_index': 500
  });
  mock.timers.tick(61000);
  globalThis.fetch = serve();
  await V.updateVolumeSignal(150, 8, 300);
  assert.ok(card.classList.contains('blink-green'));
  assert.match(badge.attrs['data-tooltip'], /^TAO trading volume in the last 24 hours\n\n/);
  assert.match(badge.attrs['data-tooltip'], /Moving Averages:\nLast 3 readings: \$2\.00M \(\+10\.00%\)/);
  assert.match(badge.attrs['data-tooltip'], /Last updated:/);
  assert.equal(sub.removed, true);
  card.classList.add('blink-red');
  await V.updateVolumeSignal(150, 8, 300);
  assert.ok(card.classList.contains('blink-red'), 'unchanged signal leaves classes alone');
}));

test('updateVolumeSignal: a page without the volume card is left alone', at(WEEKDAY, async () => {
  globalThis.fetch = fakeFetch({});
  await V.updateVolumeSignal(1, 1, 1);
}));
