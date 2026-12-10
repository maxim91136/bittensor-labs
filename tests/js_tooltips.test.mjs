// Tooltip manager on a desktop (hover) device. The manager is a singleton fixed at first use; touch is in its own file.
import test, { mock } from 'node:test';
import assert from 'node:assert';
import { installBrowser, FakeElement } from './helpers/browser.mjs';
import { getTooltipManager, setupDynamicTooltips } from '../js/modules/tooltipManager.js';

const badge = (tip, extra = {}) => { const e = new FakeElement('b'); e.attrs['data-tooltip'] = tip; Object.assign(e.attrs, extra); return e; };
const tip = () => getTooltipManager().tooltip;

test('tooltips on desktop: hover shows and hides, click toggles, outside click and Escape close, text vs html', async () => {
  const sound = []; 
  const normal = badge('Plain <b>text</b>'), rich = badge('<i>rich</i>', { 'data-tooltip-html': 'true' });
  const noText = new FakeElement('n'), inCard = badge('skip'); inCard.closestMap = { '.taotensor-card': {} };
  const halving = badge('Halving info'), price = badge('Price info');
  const b = installBrowser({ selectors: { '.info-badge': [normal, rich, noText, inCard], '.halving-pill': [halving], '.price-pill': [price] } });
  mock.timers.enable({ apis: ['setTimeout'], now: 0 });
  try {
    const tm = getTooltipManager();
    assert.equal(tm, getTooltipManager());
    assert.ok(!tm.isTouch);
    assert.equal(tip().attrs.role, 'tooltip');
    assert.equal(inCard.listeners.mouseenter, undefined);          // inside the taotensor card: left alone
    setupDynamicTooltips({ MatrixSound: { play: n => sound.push(n) } });

    normal.dispatch('mouseenter');
    assert.ok(tip().classes.has('visible'));
    assert.equal(tip().children[0].textContent, 'Plain <b>text</b>');
    assert.equal(tip().attrs['aria-hidden'], 'false');
    assert.equal(tip().dataset.position, 'bottom');
    assert.equal(tip().style.top, '34px');                          // bottom 20 + 6 + 8
    assert.equal(tip().style.left, '8px');                          // centred target pushed in from the left edge
    assert.ok(!tip().classes.has('has-close'));
    normal.dispatch('mouseleave');
    assert.ok(!tip().classes.has('visible'));
    assert.equal(tip().attrs['aria-hidden'], 'true');

    rich.dispatch('mouseenter');
    assert.equal(tip().children[0].innerHTML, '<i>rich</i>');
    noText.dispatch('mouseenter');                                  // no text: stays as it was
    rich.dispatch('mouseleave');

    normal.dispatch('click');                                       // persistent with close button
    assert.ok(tip().classes.has('has-close'));
    const close = tip().children.find(c => c.className === 'tooltip-close');
    assert.equal(close.attrs['aria-label'], 'Close tooltip');
    mock.timers.tick(10_000);
    assert.ok(tip().classes.has('visible'));                        // persistent: no auto-hide
    normal.dispatch('click');                                       // same target: toggle off
    assert.ok(!tip().classes.has('visible'));
    normal.dispatch('click');
    close.dispatch('click');
    assert.ok(!tip().classes.has('visible'));

    normal.dispatch('focus');
    assert.ok(tip().classes.has('visible'));
    b.document.dispatchEvent({ type: 'click', target: tip() });     // inside the tooltip: stays
    b.document.dispatchEvent({ type: 'click', target: normal });    // on the badge itself: stays
    assert.ok(tip().classes.has('visible'));
    b.document.dispatchEvent({ type: 'click', target: new FakeElement('x') });
    assert.ok(!tip().classes.has('visible'));
    normal.dispatch('focus');
    b.document.dispatchEvent({ type: 'keydown', key: 'Enter' });
    assert.ok(tip().classes.has('visible'));
    b.document.dispatchEvent({ type: 'keydown', key: 'Escape' });
    assert.ok(!tip().classes.has('visible'));

    // halving pill: wide, click plays a sound and auto-hides after 5 s
    halving.dispatch('mouseenter');
    assert.ok(tip().classes.has('wide'));
    halving.dispatch('mouseleave');
    halving.dispatch('click');
    assert.deepEqual(sound, ['halving-click']);
    mock.timers.tick(4999);
    assert.ok(tip().classes.has('visible'));
    mock.timers.tick(1);
    assert.ok(!tip().classes.has('visible'));
    halving.dispatch('focus'); halving.dispatch('blur');
    assert.ok(!tip().classes.has('visible'));

    // price pill: not wide, click plays its own sound
    price.dispatch('mouseenter');
    assert.ok(!tip().classes.has('wide'));
    price.dispatch('mouseleave');
    price.dispatch('click');
    assert.equal(sound.at(-1), 'pill-click');
    price.dispatch('focus'); price.dispatch('blur');
    assert.ok(!tip().classes.has('visible'));
    price.attrs['data-tooltip'] = '';
    price.dispatch('click');                                        // empty text: nothing shown
    assert.ok(!tip().classes.has('visible'));
  } finally { mock.timers.reset(); b.restore(); }
});

test('tooltip position: flips above when below does not fit, and stays inside the viewport', () => {
  const b = installBrowser();
  try {
    const tm = getTooltipManager();
    const rect = (o) => ({ top: 0, left: 0, width: 100, height: 20, right: 100, bottom: 20, ...o });
    tip().getBoundingClientRect = () => rect({ width: 300, height: 100 });
    const target = new FakeElement('t');
    target.getBoundingClientRect = () => rect({ top: 700, bottom: 720, left: 1200, width: 50 });
    tm.show(target, { text: 'x', autoHide: 0 });
    assert.equal(tip().dataset.position, 'top');
    assert.equal(tip().style.top, `${700 - 100 - 6 - 8}px`);
    assert.equal(tip().style.left, `${1280 - 300 - 8}px`);          // pushed back from the right edge
    tm.hide();
    target.getBoundingClientRect = () => rect({ top: 2, bottom: 790, left: 0, width: 10 });
    tm.show(target, { text: 'y', autoHide: 0 });
    assert.equal(tip().dataset.position, 'bottom');                // top would not fit either
    assert.equal(tip().style.left, '8px');                         // pushed in from the left edge
    tm.hide();
  } finally { b.restore(); }
});
