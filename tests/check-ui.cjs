const pw = require('playwright');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {join} = require('node:path');

async function run(engine) {
  const browser = await pw[engine].launch();
  try {
    const page = await browser.newPage({viewport:{width:1240,height:1050},deviceScaleFactor:1});
    const errors = [];
    page.setDefaultTimeout(5500);
    page.on('pageerror', e => errors.push(e.message));
    await page.route(/^https?:/, route => {
      errors.push('Unexpected request for ' + route.request().url());
      return route.abort();
    });
    await page.goto(pathToFileURL(join(__dirname,'../site/index.html')).href);
    await page.waitForSelector('.native');
    assert.equal(await page.locator('#model').innerText(),'peak-1200.jpg');
    await page.selectOption('#samples','1');
    await page.waitForSelector('.native');
    assert.equal(await page.locator('#model').innerText(),'lake@2x.jpg');
    await page.click('#actual');
    await page.waitForFunction(() => document.querySelector('#model').textContent === 'lake.jpg');
    await page.click('.link');
    assert.equal(await page.evaluate(() => document.activeElement.id),'srcset');
    await page.fill('#srcset','https://example.org/abc.jpg 50w');
    await page.waitForFunction(() => document.querySelector('#native').textContent.startsWith('https:'));
    await page.setViewportSize({width:360,height:760});
    await page.selectOption('#samples','5');
    await page.waitForSelector('.native');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),360);
    const values = ['example.jpg','large.jpg 800w','50vw','800','2'];
    const link = page.url() + '#' + encodeURIComponent(JSON.stringify(values));
    await page.goto(link);
    await page.waitForFunction(() => document.querySelector('#src').value === 'example.jpg');
    await page.locator('.skip').press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id),'main');
    assert.equal(page.url(),link);
    assert.equal(await page.inputValue('#src'),'example.jpg');
    assert.deepEqual(errors,[]);
    console.log(engine, 'passed');
  } finally {
    await browser.close();
  }
}
(async () => {
  for (const engine of ['chromium','firefox','webkit']) await run(engine);
})();
