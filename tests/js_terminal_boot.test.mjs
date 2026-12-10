// Terminal boot runs once when its module is imported, so this file holds the one full run.
import test, { mock } from 'node:test';
import assert from 'node:assert';
import { installBrowser } from './helpers/browser.mjs';

test('terminalBoot: shows three lines, fades out, then announces it is done', async () => {
  const b = installBrowser();
  mock.timers.enable({ apis: ['setTimeout'], now: 0 });
  try {
    ['terminalBoot', 'termLine1', 'termLine2', 'termLine3'].forEach(id => b.el(id));
    const done = [];
    b.document.addEventListener('terminalBootDone', () => done.push(1));
    await import('../js/modules/terminalBoot.js');
    assert.equal(b.els.termLine1.textContent, '> connecting to bittensor...');
    assert.ok(b.els.termLine1.classes.has('visible'));
    mock.timers.tick(800); mock.timers.tick(800);
    assert.equal(b.els.termLine3.textContent, '> [pill me]');
    mock.timers.tick(600);          // all lines shown: wait, then fade
    mock.timers.tick(800);
    assert.ok(b.els.terminalBoot.classes.has('fade-out'));
    assert.equal(done.length, 0);
    mock.timers.tick(400);
    assert.ok(b.els.terminalBoot.classes.has('hidden'));
    assert.equal(done.length, 1);
    mock.timers.tick(5000);         // the safety timeout was cancelled, nothing else fires
    assert.equal(done.length, 1);
  } finally { mock.timers.reset(); b.restore(); }
});
