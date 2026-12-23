// Shared script of the pages beside the dashboard: theme, language, table search, chart read-out.
// Runs in <head> so that the light mode is set before the first paint.
(() => {
  'use strict';
  const root = document.documentElement;
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
  root.classList.toggle('light', store.get('bgMode') === 'light');

  function readOut(figure) {
    const svg = figure.querySelector('svg');
    const { p, w, T, B } = JSON.parse(figure.dataset.chart);
    const make = name => document.createElementNS('http://www.w3.org/2000/svg', name);
    const cross = make('line'); cross.setAttribute('class', 'cross'); cross.setAttribute('y1', T); cross.setAttribute('y2', B);
    const dot = make('circle'); dot.setAttribute('class', 'dot'); dot.setAttribute('r', 5);
    const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true;
    const show = on => { cross.style.display = dot.style.display = on ? '' : 'none'; tip.hidden = !on; };
    svg.append(cross, dot); figure.append(tip); show(false);
    const known = p.filter(q => q[1] !== null);
    svg.addEventListener('pointermove', e => {
      const box = svg.getBoundingClientRect();
      const x = (e.clientX - box.left) / box.width * w;
      const q = known.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a));
      cross.setAttribute('x1', q[0]); cross.setAttribute('x2', q[0]);
      dot.setAttribute('cx', q[0]); dot.setAttribute('cy', q[1]);
      const value = document.createElement('b'); value.textContent = q[2];
      tip.replaceChildren(value, q[3]);
      show(true);
      const half = tip.offsetWidth / 2;
      const left = svg.offsetLeft === undefined ? box.left - figure.getBoundingClientRect().left : svg.offsetLeft;
      tip.style.left = `${Math.min(Math.max(left + q[0] / w * box.width, half + 4), figure.clientWidth - half - 4)}px`;
    });
    svg.addEventListener('pointerleave', () => show(false));
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelector('.theme')?.addEventListener('click', () => store.set('bgMode', root.classList.toggle('light') ? 'light' : 'dark'));
    document.querySelectorAll('.lang a').forEach(a => a.addEventListener('click', () => store.set('bl_lang_choice', a.dataset.lang)));
    document.querySelectorAll('[data-filter]').forEach(input => {
      const rows = [...document.querySelectorAll(`${input.dataset.filter} tbody tr`)];
      input.addEventListener('input', () => {
        const q = input.value.trim().toLowerCase();
        rows.forEach(r => { r.hidden = q !== '' && !r.cells[1].textContent.toLowerCase().includes(q); });
      });
    });
    document.querySelectorAll('[data-chart]').forEach(readOut);
  });
})();
