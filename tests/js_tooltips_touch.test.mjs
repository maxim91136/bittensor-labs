// Tooltip manager on a touch device: taps open persistent tooltips with a close button, hover is not wired.
import test from 'node:test';
import assert from 'node:assert';
import { installBrowser, FakeElement } from './helpers/browser.mjs';
import { getTooltipManager, setupDynamicTooltips } from '../js/modules/tooltipManager.js';

test('tooltips on touch: no hover handlers, tap opens with a close button and stays', async () => {
  const b = installBrowser();
  globalThis.ontouchstart = null;
  const mk = tip => { const e = new FakeElement('e'); e.attrs['data-tooltip'] = tip; return e; };
  const info = mk('tap me'), halving = mk('h'), price = mk('p');
  b.document.querySelectorAll = s => ({ '.info-badge': [info], '.halving-pill': [halving], '.price-pill': [price] }[s] || []);
  try {
    setupDynamicTooltips();                                         // default: window.MatrixSound (absent)
    const tm = getTooltipManager();
    assert.equal(tm.isTouch, true);
    assert.equal(info.listeners.mouseenter, undefined);
    assert.equal(price.listeners.mouseenter, undefined);
    info.dispatch('click');
    assert.ok(tm.tooltip.classes.has('has-close'));
    halving.dispatch('click');
    assert.ok(tm.tooltip.classes.has('wide'));
    assert.equal(tm.hideTimer, null);                               // persistent on touch
    price.dispatch('click');
    assert.ok(tm.tooltip.classes.has('visible'));
    tm.tooltip.children.find(c => c.className === 'tooltip-close').dispatch('click');
    assert.ok(!tm.tooltip.classes.has('visible'));
  } finally { delete globalThis.ontouchstart; b.restore(); }
});
