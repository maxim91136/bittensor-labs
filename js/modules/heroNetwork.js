// ===== Hero network map, emission flow and collapsible "Network data" (ES6 module) =====
// Reads the same APIs as the rest of the page; renders the constellation (hero),
// the emission streams and folds the deep-dive cards. No external requests.

import { nextHalvingDate } from './halvingCountdown.js';
import { esc } from './shared.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const ORANGE = '#fb923c';
const SKY = '#38bdf8';
const FOLD_KEY = 'bl_open_cards_v2';
// Cards that always stay open
const ALWAYS_OPEN = new Set(['priceChartCard']);

function fmt(n, d = 0) {
  return Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
function compactUsd(n) {
  if (!isFinite(n)) return '—';
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  return '$' + fmt(n, 0);
}
function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}
async function getJson(url) {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    return null;
  }
}
// Deterministic pseudo-random (so the "dust" does not jump on every refresh)
function rand(seed) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

// ---------- data ----------
function subnetList(top) {
  const list = (top?.top_subnets || []).map(s => ({
    id: s.netuid,
    name: s.subnet_name || s.taostats_name || `SN${s.netuid}`,
    share: (Number(s.taostats_emission_share) || 0) * 100
  })).filter(s => s.id !== 0 && s.share > 0);
  list.sort((a, b) => b.share - a.share);
  return list;
}

function halvingProgress(net) {
  const issued = Number(net?.totalIssuanceHuman);
  const thresholds = (net?.halvingThresholds || []).map(Number).filter(isFinite).sort((a, b) => a - b);
  if (!isFinite(issued) || !thresholds.length) return null;
  const next = thresholds.find(t => t > issued);
  if (!next) return null;
  const prevs = thresholds.filter(t => t <= issued);
  const prev = prevs.length ? prevs[prevs.length - 1] : 0;
  return { issued, next, prev, pct: (issued - prev) / (next - prev), eta: nextHalvingDate(net) };
}

// ---------- constellation ----------
function el(tag, attrs, text) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (text != null) n.textContent = text;
  return n;
}

function renderConstellation(host, subs, total, halving) {
  if (!host || !subs.length) return;
  const W = 640, H = 520, cx = 320, cy = 260;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', focusable: 'false' });
  const defs = el('defs', {});
  const grad = el('radialGradient', { id: 'cxCore', cx: '50%', cy: '50%', r: '50%' });
  grad.append(el('stop', { offset: '0%', 'stop-color': '#7dd3fc', 'stop-opacity': '0.5' }), el('stop', { offset: '100%', 'stop-color': '#7dd3fc', 'stop-opacity': '0' }));
  defs.append(grad);
  svg.append(defs);

  const top = subs.slice(0, 12);
  const rest = Math.max(0, (total || subs.length) - top.length);
  // dust: all other subnets
  for (let i = 0; i < rest; i++) {
    const a = rand(i + 1) * Math.PI * 2;
    const r = 215 + rand(i + 101) * 70;
    svg.append(el('circle', { class: 'cx-dust', cx: (cx + r * Math.cos(a) * 1.25).toFixed(1), cy: (cy + r * Math.sin(a) * 0.92).toFixed(1), r: (0.8 + rand(i + 501) * 2.2).toFixed(1) }));
  }
  const maxShare = top[0].share || 1;
  const nodes = top.map((s, i) => {
    const a = -Math.PI / 2 + i * (2 * Math.PI / top.length);
    const r = i % 2 === 0 ? 175 : 140;
    return { ...s, a, x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), rad: 5 + s.share * 1.6 * (9.2 / Math.max(maxShare, 1)) };
  });
  nodes.forEach(n => svg.append(el('line', { class: 'cx-spoke', x1: cx, y1: cy, x2: n.x.toFixed(1), y2: n.y.toFixed(1), 'stroke-opacity': (0.15 + n.share / 30).toFixed(2), 'stroke-width': (0.6 + n.share / 4).toFixed(1) })));
  nodes.forEach((n, i) => {
    const m = nodes[(i + 1) % nodes.length];
    svg.append(el('line', { class: 'cx-ring', x1: n.x.toFixed(1), y1: n.y.toFixed(1), x2: m.x.toFixed(1), y2: m.y.toFixed(1) }));
  });
  svg.append(el('circle', { cx, cy, r: 90, fill: 'url(#cxCore)' }));
  // halving ring around the core
  const rr = 48, C = 2 * Math.PI * rr;
  svg.append(el('circle', { class: 'cx-halving-track', cx, cy, r: rr }));
  if (halving) {
    svg.append(el('circle', { class: 'cx-halving-arc', cx, cy, r: rr, 'stroke-dasharray': `${(C * Math.min(1, Math.max(0, halving.pct))).toFixed(1)} ${C.toFixed(1)}`, transform: `rotate(-90 ${cx} ${cy})` }));
  }
  svg.append(el('circle', { class: 'cx-core', cx, cy, r: 32 }));
  svg.append(el('text', { class: 'cx-core-label', x: cx, y: cy + 9, 'text-anchor': 'middle' }, 'τ'));
  nodes.forEach(n => {
    svg.append(el('circle', { class: 'cx-node', cx: n.x.toFixed(1), cy: n.y.toFixed(1), r: n.rad.toFixed(1), stroke: n.share > 5 ? ORANGE : SKY }));
    const lx = n.x + (n.rad + 8) * Math.cos(n.a);
    const ly = n.y + (n.rad + 8) * Math.sin(n.a);
    const c = Math.cos(n.a), s = Math.sin(n.a);
    const anchor = c > 0.2 ? 'start' : c < -0.2 ? 'end' : 'middle';
    const dy = Math.abs(s) < 0.7 ? 4 : s > 0 ? 14 : -6;
    const t = el('text', { class: 'cx-node-label', x: lx.toFixed(1), y: (ly + dy).toFixed(1), 'text-anchor': anchor });
    t.append(el('tspan', { class: 'cx-node-id' }, `SN${n.id}`));
    t.append(el('tspan', { class: 'cx-node-name' }, ` ${n.name}`));
    t.append(el('tspan', { class: 'cx-node-share' }, ` · ${n.share.toFixed(1)}%`));
    svg.append(t);
  });
  host.replaceChildren(svg);
}

// ---------- emission flow ----------
function renderFlow(host, subs, daily, total) {
  if (!host || !subs.length) return;
  const top = subs.slice(0, 9);
  const mid = subs.slice(9, 12);
  const restShare = Math.max(0, 100 - subs.slice(0, 12).reduce((a, s) => a + s.share, 0));
  const restCount = Math.max(0, (total || subs.length) - 12);
  const segs = [
    ...top.map(s => ({ label: `SN${s.id} ${s.name}`, share: s.share })),
    { label: mid.map(s => `SN${s.id}`).join(' · '), share: mid.reduce((a, s) => a + s.share, 0) },
    { label: `${restCount} other subnets`, share: restShare, rest: true }
  ].filter(s => s.share > 0);
  const sum = segs.reduce((a, s) => a + s.share, 0) || 100;

  // Wide: streams
  const H = 380, x0 = 24, x1 = 250, x2 = 700, gap = 4;
  const svg = el('svg', { viewBox: `0 0 960 ${H}`, class: 'cx-flow-svg', 'aria-hidden': 'true', focusable: 'false' });
  svg.append(el('rect', { class: 'cx-flow-source', x: x0, y: 60, width: x1 - x0, height: H - 120, rx: 10 }));
  svg.append(el('text', { class: 'cx-flow-big', x: x0 + 20, y: H / 2 - 8 }, `${fmt(daily, 0)} τ`));
  svg.append(el('text', { class: 'cx-flow-small', x: x0 + 20, y: H / 2 + 18 }, 'emitted per day'));
  let yL = 60, yR = 14;
  const span = (H - 120), spanR = (H - 28 - gap * (segs.length - 1));
  segs.forEach((s, i) => {
    const th = span * s.share / sum, tR = spanR * s.share / sum, mx = (x1 + x2) / 2;
    const d = `M${x1},${yL.toFixed(1)} C${mx},${yL.toFixed(1)} ${mx},${yR.toFixed(1)} ${x2},${yR.toFixed(1)} L${x2},${(yR + tR).toFixed(1)} C${mx},${(yR + tR).toFixed(1)} ${mx},${(yL + th).toFixed(1)} ${x1},${(yL + th).toFixed(1)} Z`;
    svg.append(el('path', { d, class: s.rest ? 'cx-stream cx-stream-rest' : i < 3 ? 'cx-stream cx-stream-top' : 'cx-stream' }));
    const t = el('text', { class: 'cx-flow-label', x: x2 + 10, y: (yR + tR / 2 + 4).toFixed(1) }, s.label + ' ');
    t.append(el('tspan', { class: 'cx-flow-pct' }, `${s.share.toFixed(1)}%`));
    svg.append(t);
    yL += th; yR += tR + gap;
  });

  // Narrow: bar list (same data)
  const list = document.createElement('ol');
  list.className = 'cx-flow-list';
  const maxShare = Math.max(...segs.map(s => s.share));
  list.innerHTML = segs.map((s, i) => `<li><span class="cx-fl-name">${esc(s.label)}</span><span class="cx-fl-bar"><span style="width:${(s.share / maxShare * 100).toFixed(1)}%" class="${s.rest ? 'rest' : i < 3 ? 'top' : ''}"></span></span><span class="cx-fl-pct">${s.share.toFixed(1)}%</span></li>`).join('');

  host.replaceChildren(svg, list);
}

// ---------- hero numbers ----------
let heroStats = null;
/** Price tiles: the live price of the header where there is one, so that both show the same number. */
export function showHeroPrice() {
  const ts = heroStats, live = window._lastPriceData?.price ? window._lastPriceData : null;
  const price = Number(live?.price ?? ts?.price);
  if (!(price > 0)) return;
  // Dollars or euros, as chosen in the chart: the header has already written it
  setText('cx-price', live && document.getElementById('taoPrice')?.textContent || '$' + fmt(price, 2));
  const ch = document.getElementById('cx-change');
  if (ch) {
    const c24 = Number(live?.change24h ?? ts?.percent_change_24h ?? ts?.price_change_24h ?? NaN), c7 = Number(ts?.percent_change_7d ?? ts?.price_change_7d ?? NaN);
    const part = (v, l) => isFinite(v) ? `<span class="${v >= 0 ? 'cx-up' : 'cx-down'}">${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%\u00a0${l}</span>` : '';
    ch.innerHTML = [part(c24, '24h'), part(c7, '7d')].filter(Boolean).join(' · ');
  }
  const cap = ts?.circulating_supply ? price * Number(ts.circulating_supply) : Number(ts?.market_cap);
  if (cap > 0) setText('cx-mcap', compactUsd(cap));
  if (ts && isFinite(ts.volume_24h)) setText('cx-vol', `Volume 24h ${compactUsd(Number(ts.volume_24h))}`);
}

async function updateHero() {
  const [net, ts, top] = await Promise.all([
    getJson('/api/network'),
    getJson('/api/taostats'),
    getJson('/api/top_subnets')
  ]);
  const subs = subnetList(top);
  // network.subnets counts the root network (SN0) too; it gets no subnet emission
  const total = Number(net?.subnets) > 0 ? Number(net.subnets) - 1 : subs.length;
  // emission_daily can be empty; the 7-day and 30-day averages are the same quantity
  const daily = [net?.emission_daily, net?.emission_7d, net?.emission_30d].map(Number).find(v => isFinite(v) && v > 0) || 0;
  const halving = net ? halvingProgress(net) : null;

  if (net) {
    if (total && daily) setText('cx-headline', `${fmt(total)} subnets compete for ${fmt(daily)} τ a day.`);
    if (net.blockHeight) setText('cx-block', `· Block ${fmt(net.blockHeight)}`);
    if (net.validators) setText('cx-validators', fmt(net.validators));
    if (net.totalNeurons) setText('cx-neurons', `${fmt(net.totalNeurons)} neurons`);
  }
  if (halving) {
    setText('cx-halving-pct', `${Math.round(halving.pct * 100)}%`);
    const eta = halving.eta ? ` · ~${halving.eta.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })}` : '';
    setText('cx-halving-sub', `${(halving.issued / 1e6).toFixed(2)}M of ${(halving.next / 1e6).toFixed(2)}M τ${eta}`);
  }
  heroStats = ts;
  showHeroPrice();
  if (subs.length) {
    const top3 = subs.slice(0, 3).reduce((a, s) => a + s.share, 0);
    setText('cx-lede', `One map of the Bittensor network: where emission flows, what TAO trades at, and how far the next halving is. The three largest subnets take ${Math.round(top3)}% of today’s emission.`);
    renderConstellation(document.getElementById('cx-constellation'), subs, total, halving);
    if (daily) {
      renderFlow(document.getElementById('cx-flow'), subs, daily, total);
      setText('cx-flow-meta', `Today’s split of ${fmt(daily)} τ across ${fmt(total)} subnets`);
    }
  }
}

// ---------- collapsible cards (everything below the price chart) ----------
const head = (card) => card.querySelector(':scope > .card-header, :scope > .market-header');
function readOpen() {
  try { return new Set(JSON.parse(localStorage.getItem(FOLD_KEY) || '[]')); } catch (e) { return new Set(); }
}
function saveOpen() {
  try { localStorage.setItem(FOLD_KEY, JSON.stringify([...document.querySelectorAll('.fold-card.is-open')].map(c => c.id))); } catch (e) { /* ignore */ }
  document.querySelectorAll('.cx-fold-all').forEach(btn => {
    const cards = [...document.querySelectorAll(btn.dataset.scope + ' .fold-card')];
    btn.textContent = cards.length && cards.every(c => c.classList.contains('is-open')) ? 'Close all' : 'Open all';
  });
}
function setOpen(card, open) {
  card.classList.toggle('is-open', open);
  const h = head(card);
  if (h) h.setAttribute('aria-expanded', String(open));
  if (open) requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
}
function initFolds() {
  const cards = [...document.querySelectorAll('main .dashboard-card[id], main .market-conditions-card[id]')]
    .filter(c => !ALWAYS_OPEN.has(c.id) && head(c));
  const remembered = readOpen();
  cards.forEach(card => {
    card.classList.add('fold-card');
    const h = head(card);
    h.classList.add('fold-head');
    h.setAttribute('role', 'button');
    h.setAttribute('tabindex', '0');
    const toggle = (e) => {
      if (e.target.closest('.info-badge, button, a, input, select')) return;
      setOpen(card, !card.classList.contains('is-open'));
      saveOpen();
    };
    h.addEventListener('click', toggle);
    h.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(e); } });
    setOpen(card, remembered.has(card.id));
  });
  // "Open all / Close all" per section
  document.querySelectorAll('.cx-section-title').forEach(title => {
    const grid = title.nextElementSibling;
    if (!grid || title.querySelector('.cx-fold-all')) return;
    if (!grid.id) grid.id = 'grid-' + title.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cx-fold-all';
    btn.dataset.scope = '#' + grid.id;
    btn.addEventListener('click', () => {
      const all = [...grid.querySelectorAll('.fold-card')];
      const openAll = !all.every(c => c.classList.contains('is-open'));
      all.forEach(c => setOpen(c, openAll));
      saveOpen();
    });
    title.append(btn);
  });
  const openTarget = (hash) => {
    if (!hash || hash.length < 2) return;
    let t = null;
    try { t = document.querySelector(hash); } catch (e) { return; }
    const card = t && t.closest('.fold-card');
    if (card && !card.classList.contains('is-open')) { setOpen(card, true); saveOpen(); }
  };
  document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', () => openTarget(a.getAttribute('href'))));
  window.addEventListener('hashchange', () => openTarget(location.hash));
  openTarget(location.hash);
  saveOpen();
}

export function initHeroNetwork() {
  initFolds();
  updateHero().catch(e => console.error('hero update failed', e));
  // refresh with the rest of the page (data updates at most every few minutes)
  setInterval(() => updateHero().catch(() => {}), 5 * 60 * 1000);
}
