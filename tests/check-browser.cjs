// Run with Playwright available to Node. Optionally pass a web-platform-tests checkout.
const {chromium, firefox, webkit} = require('playwright');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');

const fixtures = process.argv[2] && readFileSync(join(process.argv[2],
  'html/semantics/embedded-content/the-img-element/srcset/parse-a-srcset-attribute.html'), 'utf8');

async function check(browser, dpr) {
  const page = await browser.newPage({deviceScaleFactor: dpr});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(/^https?:/, route => {
    errors.push('Unexpected request for ' + route.request().url());
    return route.abort();
  });
  await page.setContent('<!doctype html><body></body>');
  for (const file of ['srcset.js', 'measure.js']) {
    await page.addScriptTag({path: join(__dirname, '../site', file)});
  }
  const results = await page.evaluate(async fixture => {
    const probe = ImageProbe.create();
    const src = 'https://example.org/original.jpg';
    const srcset = 'https://example.org/small.jpg 400w, medium.jpg 800w, large.jpg 1600w';
    const samples = [];
    for (const [width, sizes] of [
      [400, '(max-width: 500px) 100vw, 50vw'],
      [800, '(max-width: 500px) 100vw, 50vw'],
      [800, 'calc(100vw - 20px)'],
      [1024, 'min(960px, 80vw)'],
      [1024, '25%, invalid, 640px'],
      [1024, 'auto, 72px'],
      [400, ''],
    ]) {
      const measured = probe.measure(sizes, width);
      const actual = await probe.current(srcset, src, sizes, width);
      samples.push([measured.slot, actual.slot, actual.index, actual.dpr]);
    }
    probe.destroy();
    const mismatches = [];
    let count = 0;
    if (fixture) {
      const template = document.createElement('template');
      template.innerHTML = fixture;
      for (const img of template.content.querySelectorAll('img[srcset][data-expect]')) {
        const input = img.getAttribute('srcset');
        const first = Srcset.parse(input).find(row => !row.error)?.url ?? '';
        if (first !== img.dataset.expect) mismatches.push({input, first, expected:img.dataset.expect});
        count++;
      }
    }
    return {samples, count, mismatches};
  }, fixtures);
  await page.close();
  assert.deepEqual(errors, []);
  const expected = [400, 400, 780, 819.2, 640, 72, 400];
  for (const [i, [slot, native, index, device]] of results.samples.entries()) {
    assert.ok(Math.abs(slot - expected[i]) < 0.1, 'Computed slot ' + slot);
    // Chromium uses the viewport width for an eager image with sizes="auto, 72px".
    const observedSlot = i === 5 && browser.browserType().name() === 'chromium' ? 1024 : slot;
    assert.ok(native !== null && Math.abs(native - observedSlot) <= 1.01, 'Measured slot ' + native);
    assert.ok(index >= 0 && index < 3, 'Browser should use a width candidate');
    assert.equal(device, dpr);
  }
  if (fixtures) assert.ok(results.count > 0);
  assert.deepEqual(results.mismatches, []);
  console.log(browser.browserType().name(), dpr + 'x', results.samples.length, 'sizes checks,', results.count, 'srcset fixtures');
}

(async () => {
  for (const engine of [chromium, firefox, webkit]) {
    const browser = await engine.launch();
    try {
      for (const dpr of [1, 2]) await check(browser, dpr);
    } finally {
      await browser.close();
    }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
