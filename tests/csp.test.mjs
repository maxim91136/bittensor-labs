// The page must work under its own Content-Security-Policy: no inline scripts, no inline handlers.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';

const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('the CSP allows only own scripts and the page needs nothing else', () => {
  const csp = read('_headers').match(/Content-Security-Policy: (.*)/)[1];
  assert.match(csp, /script-src 'self';/);
  const html = read('index.html');
  const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script[^>]*>/gi)]
    .filter(m => !/\bsrc=/.test(m[1]) && !/application\/ld\+json/.test(m[1]) && m[2].trim());
  assert.deepEqual(inline.map(m => m[0].slice(0, 80)), []);
  assert.ok(!/<[^>]+\son(click|load|error|input|change)=/i.test(html), 'inline handlers in index.html');
  for (const f of fs.readdirSync(new URL('../js/modules/', import.meta.url))) {
    assert.ok(!/\son(click|load|error|input|change)="/i.test(read(`js/modules/${f}`)), `inline handler in ${f}`);
  }
});

test('YouTube: no frame before the click, the privacy-friendly player after it', () => {
  let click, replaced;
  const button = { dataset: { yt: 'abc' }, addEventListener: (t, fn) => { click = fn; }, replaceWith: el => { replaced = el; } };
  const document = { getElementById: () => button, createElement: tag => ({ tag, focus() {} }) };
  vm.runInNewContext(read('youtube.js'), { document });
  assert.equal(replaced, undefined);
  click();
  assert.equal(replaced.tag, 'iframe');
  assert.equal(replaced.src, 'https://www.youtube-nocookie.com/embed/abc?autoplay=1');
  vm.runInNewContext(read('youtube.js'), { document: { getElementById: () => null } });
});
