// The DL360 seal script runs once when imported, so the whole flow is one test.
import test from 'node:test';
import assert from 'node:assert';
import { installBrowser, FakeElement } from './helpers/browser.mjs';

class FakeObserver { constructor(fn) { FakeObserver.fn = fn; } observe(el, opts) { FakeObserver.opts = opts; } }

test('dl360: appends the seal to the footer in German, relinks in English and does not duplicate', async () => {
  const b = installBrowser();
  try {
    globalThis.MutationObserver = FakeObserver;
    b.document.documentElement.lang = 'de';
    const foot = new FakeElement('footer');
    b.document.currentScript = { getAttribute: k => (k === 'data-domain' ? 'bittensor-labs.com' : null) };
    b.document.querySelector = s => (s === 'footer' ? foot : null);
    await import('../dl360.js');
    assert.equal(foot.children.length, 1);
    const a = foot.children[0].children[0];
    assert.equal(a.id, 'dl360-marke');
    assert.equal(a.href, 'https://dreierlabs.com/audit/#dl360-bittensor-labs.com');
    assert.equal(a.lastChild.textContent, 'Dreier-Labs-360-Siegel ↗');
    assert.deepEqual(FakeObserver.opts.attributeFilter, ['lang']);
    b.els['dl360-marke'] = a;                       // the page now contains the seal
    b.document.documentElement.lang = 'en';
    FakeObserver.fn(); FakeObserver.fn();           // two mutations, one rebuild
    assert.equal(b.frames.length, 1);
    b.flushFrames();
    assert.equal(a.href, 'https://dreierlabs.com/en/audit/#dl360-bittensor-labs.com');
    assert.match(a.title, /Seal/);
    assert.equal(foot.children.length, 1);
  } finally { delete globalThis.MutationObserver; b.restore(); }
});
