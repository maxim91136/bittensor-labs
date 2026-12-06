// ===== Style switcher + collapsible sections (ES6 module) =====
// Three visitor-selectable styles (calm / terminal / pro) on <html data-style>.
// Sections below the price chart collapse to their header; state is remembered.

const STYLE_KEY = 'bl_style';
const FOLD_KEY = 'bl_open_sections';
const STYLES = [
  { id: 'calm', label: 'Calm' },
  { id: 'terminal', label: 'Terminal' },
  { id: 'pro', label: 'Pro' }
];
const DEFAULT_STYLE = 'calm';

// Cards that stay open always (top of the page, legal text)
const ALWAYS_OPEN = new Set(['marketConditionsCard', 'priceChartCard', 'subnetsCard']);

function storeGet(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
function storeSet(key, val) {
  try { localStorage.setItem(key, val); } catch (e) { /* private mode etc. */ }
}

// Charts drawn while hidden have zero size: nudge Chart.js to re-measure
function refreshCharts() {
  requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
}

export function applyStyle(id) {
  const style = STYLES.some(s => s.id === id) ? id : DEFAULT_STYLE;
  document.documentElement.setAttribute('data-style', style);
  document.querySelectorAll('.style-switch button').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.style === style));
  });
  storeSet(STYLE_KEY, style);
  refreshCharts();
}

function buildSwitcher() {
  // Below the sticky header (not inside it), so the header stays compact on phones
  const header = document.querySelector('.site-header');
  if (!header || document.querySelector('.style-switch')) return;
  const wrap = document.createElement('div');
  wrap.className = 'style-switch-wrap';
  const group = document.createElement('div');
  group.className = 'style-switch';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Page style');
  STYLES.forEach(s => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.style = s.id;
    b.textContent = s.label;
    b.addEventListener('click', () => applyStyle(s.id));
    group.appendChild(b);
  });
  const label = document.createElement('span');
  label.className = 'style-switch-label';
  label.textContent = 'Style';
  wrap.append(label, group);
  header.insertAdjacentElement('afterend', wrap);
}

// ---------- Collapsible sections ----------
function openIds() {
  try { return new Set(JSON.parse(storeGet(FOLD_KEY) || '[]')); } catch (e) { return new Set(); }
}
function saveOpen() {
  const ids = [...document.querySelectorAll('.fold-card.is-open')].map(c => c.id);
  storeSet(FOLD_KEY, JSON.stringify(ids));
  const btn = document.getElementById('foldAllBtn');
  const all = [...document.querySelectorAll('.fold-card')];
  if (btn) btn.textContent = all.length && all.every(c => c.classList.contains('is-open')) ? 'Close all' : 'Open all';
}
function setOpen(card, open) {
  card.classList.toggle('is-open', open);
  const head = card.querySelector(':scope > .card-header');
  if (head) head.setAttribute('aria-expanded', String(open));
  if (open) refreshCharts();
}

function buildFolds() {
  const cards = [...document.querySelectorAll('.dashboard-card[id]')]
    .filter(c => !ALWAYS_OPEN.has(c.id) && c.querySelector(':scope > .card-header'));
  if (!cards.length) return;
  const remembered = openIds();

  cards.forEach(card => {
    card.classList.add('fold-card');
    const head = card.querySelector(':scope > .card-header');
    head.setAttribute('role', 'button');
    head.setAttribute('tabindex', '0');
    const toggle = (e) => {
      // Let real controls inside the header (info badge, buttons, links) work normally
      if (e.target.closest('.info-badge, button, a, input, select')) return;
      setOpen(card, !card.classList.contains('is-open'));
      saveOpen();
    };
    head.addEventListener('click', toggle);
    head.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(e); }
    });
    setOpen(card, remembered.has(card.id));
  });

  // "Open all / Close all" above the first collapsible card
  const first = cards[0];
  if (first && first.parentElement && !document.getElementById('foldAllBtn')) {
    const bar = document.createElement('div');
    bar.className = 'fold-tools';
    const hint = document.createElement('span');
    hint.textContent = 'Deep dives · tap a section to open it';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'foldAllBtn';
    btn.textContent = 'Open all';
    btn.addEventListener('click', () => {
      const all = [...document.querySelectorAll('.fold-card')];
      const openAll = !all.every(c => c.classList.contains('is-open'));
      all.forEach(c => setOpen(c, openAll));
      saveOpen();
    });
    bar.append(hint, btn);
    first.parentElement.insertBefore(bar, first);
  }

  // Jump navigation and #hash links open their target
  const openTarget = (hash) => {
    if (!hash || hash.length < 2) return;
    let el = null;
    try { el = document.querySelector(hash); } catch (e) { return; }
    const card = el && el.closest('.fold-card');
    if (card && !card.classList.contains('is-open')) { setOpen(card, true); saveOpen(); }
  };
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', () => openTarget(a.getAttribute('href')));
  });
  window.addEventListener('hashchange', () => openTarget(location.hash));
  openTarget(location.hash);
  saveOpen();
}

export function initStyleSwitcher() {
  applyStyle(storeGet(STYLE_KEY) || DEFAULT_STYLE);
  buildSwitcher();
  applyStyle(document.documentElement.getAttribute('data-style'));
  buildFolds();
}
