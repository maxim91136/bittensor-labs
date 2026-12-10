// Synthesized sounds, checked against a fake Web Audio context. The module reads storage and the document when imported.
import test from 'node:test';
import assert from 'node:assert';
import { installBrowser } from './helpers/browser.mjs';

const param = log => new Proxy({ value: 0 }, { get(t, k) { return k in t ? t[k] : (...a) => log.push([k, ...a]); }, set(t, k, v) { t[k] = v; return true; } });
const node = (kind, log) => new Proxy({ kind, gain: param(log), frequency: param(log) }, {
  get(t, k) { return k in t ? t[k] : (...a) => { log.push([kind, k, ...a]); }; },
  set(t, k, v) { t[k] = v; log.push([kind, 'set', k, v]); return true; }
});
class FakeAudio {
  constructor() { FakeAudio.made.push(this); this.log = []; this.state = 'suspended'; this.currentTime = 1; this.sampleRate = 100; this.destination = {}; this.resumed = false; }
  resume() { this.resumed = true; }
  createOscillator() { return node('osc', this.log); }
  createGain() { return node('gain', this.log); }
  createBiquadFilter() { return node('filter', this.log); }
  createBufferSource() { return node('source', this.log); }
  createBuffer(ch, len) { const data = new Float32Array(len); return { getChannelData: () => data, data }; }
}
FakeAudio.made = [];

test('MatrixSound: unlock once, every sound plays on the context, toggling mutes and is remembered', async () => {
  const b = installBrowser({ storage: { matrixSoundEnabled: 'true' } });
  globalThis.AudioContext = FakeAudio;
  window.AudioContext = FakeAudio;
  const warn = console.warn; const warned = []; console.warn = (...a) => warned.push(a.join(' '));
  try {
    const sound = await import('../js/modules/matrixSound.js');
    assert.deepEqual(['click', 'touchstart', 'keydown'].map(t => b.document.listeners[t]?.length), [1, 1, 1]);
    assert.equal(sound.isEnabled(), true);

    b.document.dispatchEvent({ type: 'click' });              // first interaction unlocks
    const ctx = FakeAudio.made[0];
    assert.equal(ctx.resumed, true);
    assert.ok(ctx.log.some(l => l[0] === 'osc' && l[1] === 'start'));
    sound.unlockAudio();
    assert.equal(FakeAudio.made.length, 1);                   // already unlocked, no second context

    for (const type of ['boot-power-up', 'boot-typing', 'boot-ready', 'glitch', 'pill-click', 'halving-click', 'refresh-beep']) {
      const before = ctx.log.length;
      sound.play(type);
      assert.ok(ctx.log.length > before, type);
    }
    const sines = ctx.log.filter(l => l[0] === 'osc' && l[1] === 'set' && l[2] === 'type').length;
    assert.equal(sines, 6);                                 // six of the sounds are sine blips
    sound.play('nonsense');
    assert.match(warned.at(-1), /Unknown sound type/);

    assert.equal(sound.toggleSound(), false);
    assert.equal(localStorage.getItem('matrixSoundEnabled'), 'false');
    const n = ctx.log.length;
    sound.play('glitch');
    assert.equal(ctx.log.length, n);                          // muted
    assert.equal(sound.toggleSound(), true);

    ctx.createOscillator = () => { throw new Error('no audio'); };
    sound.play('boot-typing');
    assert.match(warned.at(-1), /playback error/);
  } finally { console.warn = warn; delete globalThis.AudioContext; b.restore(); }
});
