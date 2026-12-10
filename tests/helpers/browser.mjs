// A deliberately small stand-in for the browser, enough to run the dashboard modules under node:test.
// Elements exist only when a test registers them, so "element missing" paths are real paths.
/** A canvas 2D context that accepts every call and records the method names. */
export function canvasContext() {
  const calls = [];
  return new Proxy({ calls }, {
    get(t, k) { if (k in t) return t[k]; if (k === 'measureText') return () => ({ width: 10 }); return (...a) => { calls.push(k); }; },
    set(t, k, v) { t[k] = v; return true; }
  });
}

export class FakeElement {
  constructor(id = '') {
    this.id = id;
    this.textContent = '';
    this._html = '';
    this.className = '';
    this.value = '';
    this.title = '';
    this.hidden = false;
    this.style = { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; }, getPropertyValue(k) { return this[k] || ''; } };
    this.dataset = {};
    this.attrs = {};
    this.children = [];
    this.listeners = {};
    this.found = {};          // selector -> element (or array for querySelectorAll)
    const classes = new Set();
    this.classes = classes;
    this.classList = {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      toggle: (c, force) => { const on = force === undefined ? !classes.has(c) : force; on ? classes.add(c) : classes.delete(c); return on; },
      contains: c => classes.has(c)
    };
  }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = v; this.children = []; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  hasAttribute(k) { return k in this.attrs; }
  appendChild(c) { if (c && typeof c === 'object') c.parentNode = this; this.children.push(c); return c; }
  append(...c) { c.forEach(x => this.appendChild(x)); }
  remove() { this.removed = true; if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(x => x !== this); this.parentNode = null; }
  get lastChild() { return this.children[this.children.length - 1] || null; }
  getContext() { return this._ctx ||= canvasContext(); }
  addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
  removeEventListener(t, fn) { this.listeners[t] = (this.listeners[t] || []).filter(f => f !== fn); }
  dispatch(t, ev = {}) { (this.listeners[t] || []).forEach(fn => fn({ target: this, preventDefault() {}, stopPropagation() {}, ...ev })); }
  click() { this.dispatch('click'); }
  querySelector(sel) {
    const f = this.found[sel];
    if (f !== undefined) return Array.isArray(f) ? f[0] || null : f || null;
    if (sel.startsWith('.')) return this.children.find(c => c && String(c.className || '').split(/\s+/).includes(sel.slice(1))) || null;
    return null;
  }
  querySelectorAll(sel) { const f = this.found[sel]; return Array.isArray(f) ? f : f ? [f] : []; }
  contains(other) { return other === this || this.children.includes(other); }
  getBoundingClientRect() { return { top: 0, left: 0, width: 100, height: 20, right: 100, bottom: 20 }; }
  closest(sel) { return (this.closestMap || {})[sel] || null; }
  focus() {}
  blur() {}
}

export function memoryStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: k => { m.delete(k); },
    clear: () => m.clear(),
    get size() { return m.size; }
  };
}

const KEYS = ['addEventListener', 'removeEventListener', 'scrollTo', 'scrollY', 'innerWidth', 'innerHeight', 'window', 'document', 'localStorage', 'sessionStorage', 'navigator', 'location', 'requestAnimationFrame', 'setInterval', 'clearInterval', 'matchMedia', 'getComputedStyle'];

/** Installs fake browser globals and returns helpers; call restore() in a finally block. */
export function installBrowser({ ids = [], storage = {}, selectors = {}, fetchImpl } = {}) {
  const saved = {};
  for (const k of KEYS) saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);
  const savedFetch = globalThis.fetch;
  const els = {};
  for (const id of ids) els[id] = new FakeElement(id);
  const listeners = {};
  const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  const document = {
    readyState: 'complete',
    body: new FakeElement('body'),
    head: new FakeElement('head'),
    documentElement: Object.assign(new FakeElement('html'), { clientWidth: 1280, lang: 'en' }),
    getElementById: id => els[id] || null,
    querySelector: s => { const f = selectors[s]; return Array.isArray(f) ? f[0] || null : f || null; },
    querySelectorAll: s => { const f = selectors[s]; return Array.isArray(f) ? f : f ? [f] : []; },
    createElement: tag => new FakeElement(tag),
    addEventListener: (t, fn) => { (listeners[t] ||= []).push(fn); },
    removeEventListener: (t, fn) => { listeners[t] = (listeners[t] || []).filter(f => f !== fn); },
    dispatchEvent: ev => { (listeners[ev.type] || []).forEach(fn => fn(ev)); return true; },
    listeners
  };
  def('window', globalThis);
  def('document', document);
  def('localStorage', memoryStorage(storage));
  def('sessionStorage', memoryStorage());
  def('navigator', { language: 'en-US', userAgent: 'node-test' });
  def('location', { href: 'https://site.test/', hostname: 'site.test', search: '', pathname: '/', hash: '' });
  def('matchMedia', () => ({ matches: false, addEventListener() {}, addListener() {} }));
  def('getComputedStyle', () => ({ getPropertyValue: () => '' }));
  const winListeners = {};
  def('addEventListener', (t, fn) => { (winListeners[t] ||= []).push(fn); });
  def('removeEventListener', (t, fn) => { winListeners[t] = (winListeners[t] || []).filter(f => f !== fn); });
  const scrolls = [];
  def('scrollTo', arg => { scrolls.push(arg); });
  def('scrollY', 0);
  def('innerWidth', 1280);
  def('innerHeight', 800);
  const frames = [];
  def('requestAnimationFrame', fn => { frames.push(fn); return frames.length; });
  if (fetchImpl) globalThis.fetch = fetchImpl;
  const stateKeys = Object.keys(globalThis).filter(k => k.startsWith('_') || k.startsWith('halving') || k === 'circulatingSupply');
  return {
    document, els, frames, listeners, winListeners, scrolls,
    flushFrames() { let n = 0; while (frames.length && n++ < 100) frames.shift()(performance.now()); },
    fireWindow(type, ev = {}) { (winListeners[type] || []).forEach(fn => fn({ type, ...ev })); },
    el(id) { return els[id] || (els[id] = new FakeElement(id)); },
    restore() {
      for (const k of KEYS) { if (saved[k]) Object.defineProperty(globalThis, k, saved[k]); else delete globalThis[k]; }
      globalThis.fetch = savedFetch;
      for (const k of Object.keys(globalThis)) if ((k.startsWith('_') || k.startsWith('halving')) && !stateKeys.includes(k)) delete globalThis[k];
    }
  };
}

/** A fetch stand-in answering from a table of url-prefix -> body (object) or Error / number (status). */
export function fakeFetch(table) {
  const calls = [];
  const fn = async (url, opts) => {
    calls.push(String(url));
    const key = Object.keys(table).filter(k => String(url).startsWith(k)).sort((a, b) => b.length - a.length)[0];
    const v = key === undefined ? 404 : table[key];
    if (v instanceof Error) throw v;
    if (typeof v === 'number') return { ok: false, status: v, json: async () => ({}), text: async () => '' };
    return { ok: true, status: 200, json: async () => v, text: async () => (typeof v === 'string' ? v : JSON.stringify(v)) };
  };
  fn.calls = calls;
  return fn;
}
