// EN/DE switch: dictionary, pattern rules for dynamic text, date and number formats, and applying it to the page.
import test from 'node:test';
import assert from 'node:assert';
import { installBrowser, FakeElement } from './helpers/browser.mjs';
import { translate, setLanguage, initI18n, browserLanguage } from '../js/modules/i18n.js';

test('translate: exact dictionary strings, with surrounding whitespace kept', () => {
  assert.equal(translate('Network data'), 'Netzwerkdaten');
  assert.equal(translate('  Next halving \n'.trim()), 'Nächstes Halving');
  assert.equal(translate('\t TAO price '), '\t TAO-Kurs ');
});

test('translate: strings without letters or digits, null and unknown text pass through', () => {
  assert.equal(translate(null), null);
  assert.equal(translate(undefined), undefined);
  assert.equal(translate('—'), '—');
  assert.equal(translate('   '), '   ');
  assert.equal(translate('Completely unknown sentence'), 'Completely unknown sentence');
});

test('translate: pattern rules for dynamic sentences', () => {
  assert.equal(translate('128 subnets compete for 3,600 τ a day.'), '128 Subnets konkurrieren um 3.600 τ pro Tag.');
  assert.equal(translate('Source: Bittensor SDK (on-chain)'), 'Quelle: Bittensor SDK (on-chain)');
  assert.equal(translate('Sources: Uniswap (price), taostats (supply)'), 'Quellen: Uniswap (price), taostats (supply)');
  assert.equal(translate('Exact: 9,123,456.00 TAO'), 'Exakt: 9.123.456,00 TAO');
  assert.equal(translate('Updated: 5h ago'), 'Aktualisiert: vor 5 Std.');
  assert.equal(translate('Updated: 12m ago'), 'Aktualisiert: vor 12 Min.');
  assert.equal(translate('Updated: yesterday'), 'Aktualisiert: yesterday');
  assert.equal(translate('Volume 24h $1.2M'), 'Volumen 24h $1,2\u00a0Mio.');
  assert.equal(translate('64 commits'), '64 Commits');
  assert.equal(translate('12 other subnets'), '12 weitere Subnets');
  assert.equal(translate('▲ Show Less'), '▲ Weniger anzeigen');
  assert.equal(translate('▼ Show More (42 total)'), '▼ Mehr anzeigen (42 gesamt)');
  assert.equal(translate('Was rank #7'), 'War Rang #7');
  assert.equal(translate('Auto-refresh in 30s - Triple-click to pause'), 'Aktualisierung in 30 s · Dreifachklick pausiert');
  assert.equal(translate('Range: 5.00% to 25.00%'), 'Spanne: 5,00% bis 25,00%');
});

test('translate: halving tooltip lines and sentiment words', () => {
  assert.equal(translate('Method: 7-day moving average'), 'Methode: gleitender 7-Tage-Durchschnitt');
  assert.equal(translate('Method: something new'), 'Methode: something new');
  assert.equal(translate('Phase: far from the halving (over 7 days)'), 'Phase: weit vom Halving entfernt (über 7 Tage)');
  assert.equal(translate('Confidence: high'), 'Konfidenz: hoch');
  assert.equal(translate('Confidence: low (10 samples, 5h data)'), 'Konfidenz: niedrig (10 Messpunkte, 5 h Daten)');
  assert.equal(translate('Market: Bullish (+10.00% Vol. MA 3d/7d)'), 'Markt: bullisch (+10,00% Vol.-MA 3T/7T)');
  assert.equal(translate('Sentiment: Extreme Fear (12)'), 'Stimmung: extreme Angst (12)');
  assert.equal(translate('Now: 40 | Yesterday: 35 | Week: 30 | Month: 20'), 'Jetzt: 40 | Gestern: 35 | Woche: 30 | Monat: 20');
  assert.equal(translate('Now: Fear | Yesterday: Greed | Week: Neutral | Month: Extreme Greed'), 'Jetzt: Angst | Gestern: Gier | Woche: neutral | Monat: extreme Gier');
});

test('translate: multi-line text is translated line by line', () => {
  const src = 'Current block height of the Bittensor blockchain\nBlock: 7,654,321\nSource: Network API';
  assert.equal(translate(src), 'Aktuelle Blockhöhe der Bittensor-Blockchain\nBlock: 7.654.321\nQuelle: Network API');
});

test('translate: dates and clock times get German formats, version numbers stay', () => {
  assert.equal(translate('Last updated: Dec 7, 2026, 1:59 PM'), 'Zuletzt aktualisiert: 7. Dez. 2026, 13:59');
  assert.equal(translate('Last updated: Mar 3, 2027, 12:05 AM'), 'Zuletzt aktualisiert: 3. März 2027, 00:05');
  assert.equal(translate('Last updated: Apr 11, 2024'), 'Zuletzt aktualisiert: 11. Apr. 2024');
  assert.equal(translate('Expected ~Dec 2030'), 'Expected ~Dez. 2030');
  assert.equal(translate('at 4:13 PM'), 'at 16:13');
  assert.equal(translate('Version 0.9.3 build'), 'Version 0.9.3 build');
  assert.equal(translate('1,234.56 and 12.5'), '1.234,56 and 12,5');
});

// ---------- applying it to the page ----------
const textNode = (text, parent = { closest: () => null }) => ({ nodeType: 3, textContent: text, parentElement: parent });

function pageWith(nodes, elements = []) {
  const b = installBrowser();
  const body = new FakeElement('body');
  body.nodeType = 1;
  body.querySelectorAll = () => elements;
  b.document.body = body;
  b.document.createTreeWalker = () => { let i = 0; return { nextNode: () => nodes[i++] || null }; };
  b.document.querySelectorAll = sel => (sel === '*' ? elements : []);
  b.document.querySelector = () => null;
  const saved = { NodeFilter: globalThis.NodeFilter, MutationObserver: globalThis.MutationObserver };
  globalThis.NodeFilter = { SHOW_TEXT: 4 };
  const observed = [];
  globalThis.MutationObserver = class { constructor(cb) { this.cb = cb; observed.push(this); } observe() {} };
  return { b, observed, restore() { b.restore(); globalThis.NodeFilter = saved.NodeFilter; globalThis.MutationObserver = saved.MutationObserver; } };
}

test('setLanguage: German rewrites text nodes and attributes, English restores the originals, skipped areas stay', () => {
  const skipParent = { closest: () => ({}) };
  const nodes = [textNode('Network data'), textNode('Network data', skipParent), textNode('Unknown words')];
  const el = new FakeElement('x');
  el.nodeType = 1;
  el.closest = () => null;
  el.setAttribute('data-tooltip', 'Source: Taostats');
  const html = new FakeElement('h');
  html.nodeType = 1;
  html.closest = () => null;
  html.setAttribute('title', '<b>Markup</b> tooltips stay');
  const p = pageWith(nodes, [el, html]);
  try {
    setLanguage('de');
    assert.equal(document.documentElement.lang, 'de');
    assert.equal(localStorage.getItem('bl_lang_choice'), 'de');
    assert.equal(nodes[0].textContent, 'Netzwerkdaten');
    assert.equal(nodes[1].textContent, 'Network data', 'skipped');
    assert.equal(nodes[2].textContent, 'Unknown words');
    assert.equal(el.attrs['data-tooltip'], 'Quelle: Taostats');
    assert.equal(html.attrs.title, '<b>Markup</b> tooltips stay');
    assert.equal(p.observed.length, 1);

    setLanguage('de');
    assert.equal(nodes[0].textContent, 'Netzwerkdaten', 'own writes are not translated twice');

    setLanguage('en');
    assert.equal(document.documentElement.lang, 'en');
    assert.equal(nodes[0].textContent, 'Network data');
    assert.equal(el.attrs['data-tooltip'], 'Source: Taostats');
    assert.equal(p.observed.length, 1, 'one observer is reused');

    setLanguage('anything');
    assert.equal(document.documentElement.lang, 'en');
  } finally { p.restore(); }
});

test('initI18n: builds the switch once next to the refresh indicator and starts in the saved language', () => {
  const p = pageWith([]);
  try {
    const parent = new FakeElement('bar');
    parent.insertBefore = (n, ref) => { parent.inserted = [n, ref]; };
    const anchor = p.b.el('refresh-indicator');
    anchor.parentElement = parent;
    localStorage.setItem('bl_lang_choice', 'de');
    const buttons = [];
    p.b.document.querySelectorAll = sel => (sel === '.cx-lang button' ? buttons : []);
    initI18n();
    const [wrap, ref] = parent.inserted;
    assert.equal(ref, anchor);
    assert.equal(wrap.className, 'cx-lang i18n-skip');
    assert.deepEqual(wrap.children.map(b => b.dataset.lang), ['en', 'de']);
    wrap.children[0].click();
    assert.equal(document.documentElement.lang, 'en');
    wrap.children[1].click();
    assert.equal(document.documentElement.lang, 'de');
  } finally { p.restore(); }
});

test('initI18n: without an anchor or with an existing switch nothing is inserted', () => {
  const p = pageWith([]);
  try {
    initI18n();
    p.b.document.querySelector = s => (s === '.cx-lang' ? {} : null);
    initI18n();
    assert.equal(document.documentElement.lang, 'en');
  } finally { p.restore(); }
});

test('browserLanguage: German only if it comes before English', () => {
  assert.equal(browserLanguage({ languages: ['de-DE', 'de', 'en'] }), 'de');
  assert.equal(browserLanguage({ languages: ['en-US', 'de'] }), 'en');
  assert.equal(browserLanguage({ languages: ['fr-FR', 'de-AT', 'en'] }), 'de');
  assert.equal(browserLanguage({ languages: ['fr-FR'] }), 'en');
  assert.equal(browserLanguage({ language: 'de-CH' }), 'de');
  assert.equal(browserLanguage({}), 'en');
});

test('initI18n: first visit follows a German browser without storing anything', () => {
  const p = pageWith([]);
  try {
    navigator.language = 'de-DE';
    initI18n();
    assert.equal(document.documentElement.lang, 'de');
    assert.equal(localStorage.getItem('bl_lang_choice'), null);
  } finally { p.restore(); }
});

test('initI18n: a saved choice beats the browser', () => {
  const p = pageWith([]);
  try {
    navigator.language = 'de-DE';
    localStorage.setItem('bl_lang_choice', 'en');
    initI18n();
    assert.equal(document.documentElement.lang, 'en');
  } finally { p.restore(); }
});

test('initI18n: the old automatic value bl_lang no longer overrides a German browser', () => {
  const p = pageWith([]);
  try {
    navigator.language = 'de-DE';
    localStorage.setItem('bl_lang', 'en');
    initI18n();
    assert.equal(document.documentElement.lang, 'de');
  } finally { p.restore(); }
});
