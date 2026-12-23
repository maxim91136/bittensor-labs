// Moves the race. Values and places glide between two days; the numbers shown are those of the nearer day.
(() => {
  'use strict';
  const LANES = 10;
  const data = JSON.parse(document.getElementById('data').textContent);
  const stage = document.querySelector('.stage');
  const [play, speed, slider, dayText, mark] = ['.play', '.speed', '.race input', '.day', '.band em'].map(s => document.querySelector(s));
  const locale = document.documentElement.lang === 'de' ? 'de-DE' : 'en-GB';
  const home = document.documentElement.lang === 'de' ? '/de/subnet/' : '/subnet/';
  const number = new Intl.NumberFormat(document.documentElement.lang === 'de' ? 'de-DE' : 'en-US', { maximumFractionDigits: 0 });
  const end = data.days.length - 1;
  const DAYS_PER_SECOND = Math.max(1.8, end / 30); // a longer record still takes half a minute at most
  const lookup = data.days.map(([, top]) => new Map(top.map(([id, v], i) => [id, { v, i }])));
  const racers = new Map();
  let at = end;
  let factor = 1;
  let running = false;
  let before = 0;

  const nameAt = (id, day) => { const n = data.names[id]; let text = n[0][1]; for (const [from, t] of n) if (from <= day) text = t; return text; };

  function racer(id) {
    if (racers.has(id)) return racers.get(id);
    const el = document.createElement('div'); el.className = 'racer';
    const slot = data.leaders.indexOf(id);
    if (slot >= 0) el.style.setProperty('--c', `var(--s${slot + 1})`);
    const pos = document.createElement('span'); pos.className = 'pos';
    const who = document.createElement('a'); who.className = 'who'; who.href = `${home}${Number(id)}`;
    const small = document.createElement('small'); small.textContent = `SN${id}`;
    const name = document.createTextNode('');
    who.append(small, name);
    const val = document.createElement('span'); val.className = 'val';
    el.append(document.createElement('i'), pos, who, val);
    stage.insertBefore(el, dayText);
    const r = { el, pos, name, val };
    racers.set(id, r);
    return r;
  }

  function draw() {
    const a = Math.floor(at);
    const b = Math.min(end, a + 1);
    const f = at - a;
    const ease = f * f * (3 - 2 * f);
    const near = f < .5 ? a : b;
    const lane = stage.clientHeight / (LANES + 1);
    const max = data.days[a][1][0][1] * (1 - f) + data.days[b][1][0][1] * f;
    const seen = new Set([...lookup[a].keys(), ...lookup[b].keys()]);
    for (const [id, r] of racers) if (!seen.has(id)) r.el.style.display = 'none';
    for (const id of seen) {
      const p = lookup[a].get(id);
      const q = lookup[b].get(id);
      const place = (p ? p.i : LANES + 2) * (1 - ease) + (q ? q.i : LANES + 2) * ease;
      if (place > LANES + .5) { if (racers.has(id)) racers.get(id).el.style.display = 'none'; continue; }
      const r = racer(id);
      const v = (p ?? q).v * (1 - f) + (q ?? p).v * f;
      const shown = (near === a ? p : q) ?? p ?? q;
      r.el.style.display = '';
      r.el.style.transform = `translateY(${(place * lane).toFixed(1)}px)`;
      r.el.style.opacity = Math.max(0, Math.min(1, LANES - place)).toFixed(2);
      r.el.style.zIndex = String(LANES * 2 - Math.round(place));
      r.el.style.setProperty('--w', (v / max).toFixed(4));
      r.pos.textContent = String(shown.i + 1);
      r.name.textContent = nameAt(id, near);
      r.val.textContent = `${number.format(shown.v)} τ`;
    }
    dayText.textContent = new Date(data.days[near][0]).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    slider.value = String(at);
    slider.setAttribute('aria-valuetext', dayText.textContent);
    mark.style.setProperty('--at', String((at + .5) / (end + 1)));
  }

  function frame(now) {
    if (!running) return;
    at = Math.min(end, at + Math.max(0, Math.min(.1, (now - before) / 1000)) * DAYS_PER_SECOND * factor);
    before = now;
    draw();
    if (at >= end) run(false); else requestAnimationFrame(frame);
  }
  function run(on) {
    running = on;
    play.textContent = on ? play.dataset.stop : play.dataset.play;
    if (!on) return;
    if (at >= end) at = 0;
    before = performance.now();
    requestAnimationFrame(frame);
  }

  stage.querySelectorAll('.racer').forEach(el => el.remove());
  [play, speed, slider].forEach(el => { el.hidden = false; });
  // A stop rests on a whole day, so that no two bars stay half way past each other.
  const settle = () => { run(false); at = Math.round(at); draw(); };
  play.addEventListener('click', () => { if (running) settle(); else run(true); });
  slider.addEventListener('change', settle);
  speed.addEventListener('click', () => { factor = factor === 1 ? 2 : factor === 2 ? .5 : 1; speed.textContent = `${factor === .5 ? '½' : factor}×`; });
  slider.addEventListener('input', () => { run(false); at = Number(slider.value); draw(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && running) settle(); });
  new ResizeObserver(draw).observe(stage);
  draw();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && !location.hash) setTimeout(() => run(true), 900);
})();
