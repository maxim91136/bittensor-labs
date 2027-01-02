// Hinweis bei veralteten Daten: Grenzen, fehlende Angaben, Text in beiden Sprachen.
import test from 'node:test';
import assert from 'node:assert';
import { oldestStale, noticeHtml } from '../js/modules/staleNotice.js';

const now = Date.parse('2027-01-01T06:00:00Z');

test('oldestStale: silent while every source is within its limit or has no stamp', () => {
  assert.equal(oldestStale([{ stamp: '2026-12-31T20:00:00Z', maxHours: 12 }, { stamp: null, maxHours: 12 }, { stamp: 'x', maxHours: 30 }], now), null);
});

test('oldestStale: returns the oldest of the overdue sources', () => {
  const d = oldestStale([
    { stamp: '2026-12-30T23:36:00Z', maxHours: 12 },
    { stamp: '2026-12-30T17:26:00Z', maxHours: 30 },
    { stamp: '2026-12-30T01:00:00Z', maxHours: 99 },
  ], now);
  assert.equal(d.toISOString(), '2026-12-30T17:26:00.000Z');
});

test('noticeHtml: date in English and German', () => {
  const html = noticeHtml(new Date('2026-12-30T17:26:00Z'));
  assert.match(html, /older than usual.*30 Dec 2026, 17:26 UTC/);
  assert.match(html, /älter als üblich.*30\.12\.2026, 17:26 Uhr UTC/);
});
