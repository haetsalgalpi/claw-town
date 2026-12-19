// Start a static server in repo root on port 8087 before running this smoke test.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');

async function test(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, reducedMotion: 'reduce' });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1' || url.pathname === '/js/encounter.js') return route.abort();
    return route.continue();
  });
  await page.goto('http://127.0.0.1:8087/');
  await page.locator('#dailyBannerDismiss').click();
  await page.locator('.game-dock [data-go=map]').tap();
  const scroll = page.locator('.village-scroll');
  const pins = page.locator('.map-pin');
  assert.equal(await pins.count(), 8);
  await page.waitForFunction(() => [...document.querySelectorAll('.village-art img')].every(i => i.naturalWidth));
  assert(await scroll.evaluate(el => el.scrollTop > 0 && el.scrollHeight > el.clientHeight));
  const cdp = await page.context().newCDPSession(page);
  const x = width / 2, y = Math.round(height * .65);
  const touch = (type, dy) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y - dy }],
  });
  const start = await scroll.evaluate(el => el.scrollTop);
  await touch('touchStart', 0);
  for (let d = 10; d <= 150; d += 10) await touch('touchMove', d);
  await touch('touchEnd');
  await page.waitForFunction(s => document.querySelector('.village-scroll').scrollTop > s, start);
  assert.equal(await page.evaluate(() => document.body.dataset.screen), 'map');
  await page.evaluate(() => { window.ClawCloud.openRankings = tab => { window.rankingTab = tab; }; });
  await page.locator('#btnHallOfFame').tap();
  assert.equal(await page.evaluate(() => window.rankingTab), 'mine');
  for (const target of ['lobby', 'myroom', 'diner', 'myroom-interior', 'garden', 'mine', 'workshop']) {
    await page.evaluate(() => window.ClawTown.game.showScreen('map'));
    const pin = page.locator('.map-pin[data-go="' + target + '"]');
    await pin.evaluate(el => el.scrollIntoView({block:'center'}));
    await pin.tap();
    await page.waitForFunction(name => document.body.dataset.screen === name, target);
    if (await page.locator('.rt-guest .rt-skip').isVisible()) await page.locator('.rt-skip').click();
  }
  assert.deepEqual(errors, []);
  console.log(width, height, 'OK');
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  try {
    for (const [w,h] of [[320,640],[390,844],[430,932]]) await test(browser, w, h);
  } finally { await browser.close(); }
})();
