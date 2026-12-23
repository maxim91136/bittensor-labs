// Price chart: a choice made while the chart is still loading must not get lost.
import test from 'node:test';
import assert from 'node:assert';
import { installBrowser } from './helpers/browser.mjs';
import { refreshPriceChart, isChartRefreshing } from '../js/modules/priceChart.js';

test('refreshPriceChart: requests during a refresh are not dropped, the newest one follows', async () => {
  const b = installBrowser();
  try {
    const asked = [];
    const load = range => refreshPriceChart({ range, fetchPriceHistory: async r => { asked.push(r); await new Promise(ok => setTimeout(ok, 5)); return [[1, 2]]; } });
    const first = load('max');
    await Promise.all([load('7'), load('3')]);
    await first;
    assert.deepEqual(asked, ['max', '3']);
    assert.equal(isChartRefreshing(), false);
  } finally { b.restore(); }
});
