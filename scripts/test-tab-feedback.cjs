/* 하단 탭 — 누르면 소리 한 번 · 아이콘 움찔 · 지금 탭 표시
   실행: node scripts/test-tab-feedback.cjs (playwright-core · CHROME_BIN) */
'use strict';
const { chromium } = require('playwright-core'), assert = require('assert'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), URL0 = 'http://127.0.0.1:8098/', eq = assert.deepStrictEqual;

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  try {
    for (const motion of ['no-preference', 'reduce']) {
      const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: motion })).newPage(), errors = [];
      p.setDefaultTimeout(6000); p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept());
      await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
      await p.route(URL0 + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname); return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort()); });
      await p.goto(URL0, { waitUntil: 'domcontentloaded' });
      await p.waitForFunction(() => window.ClawTown && ClawTown.game && window.ClawAudio);
      await p.addStyleTag({ content: '#dailyBannerModal { display: none !important; }' });
      await p.evaluate(() => {
        document.querySelectorAll('dialog[open]').forEach(d => d.close()); ClawTown.game.state.residentTour = { index: 99, done: true, skipped: true }; ClawTown.game.state.featureGuides = { mine: true, dex: true, events: true, workshop: true, garden: true };
        window.__s = []; const sfx = ClawAudio.sfx; ClawAudio.sfx = (n, o) => { __s.push(n); return sfx(n, o); };
        window.__pop = 0; document.querySelector('.game-dock').addEventListener('animationstart', e => { if (e.animationName === 'dock-pop') __pop++; });
      });
      const now = () => p.evaluate(() => [...document.querySelectorAll('.game-dock [aria-current]')].map(t => [t.dataset.go, t.getAttribute('aria-current'), getComputedStyle(t, '::after').height]));
      const press = async sel => { await p.evaluate(() => { __s = []; __pop = 0; }); await p.locator('.game-dock ' + sel).click(); await p.waitForTimeout(350); eq(await p.evaluate(() => document.querySelectorAll('.is-pop').length), 0, sel + ' is-pop 해제'); return p.evaluate(() => [__s.filter(n => n === 'tab').length, __pop]); };
      const pop = motion === 'reduce' ? 0 : 1;
      for (const go of ['map', 'dex', 'events', 'myroom', 'map']) {
        eq(await press(`[data-go="${go}"]`), [1, pop], go + ' 소리·움찔 한 번'); eq(await now(), [[go, 'page', '3px']], go + ' 표시');
      }
      if (process.env.SHOT && pop) await p.screenshot({ path: process.env.SHOT });
      eq(await press('[data-go="map"]'), [1, pop], '같은 탭을 다시 눌러도 한 번');
      /* 마을에서 들어간 화면은 마을 탭 표시가 남는다 */
      await p.evaluate(() => ClawTown.game.showScreen('mine')); eq(await now(), [['map', 'true', '3px']], '광산');
      await p.evaluate(() => ClawTown.game.showScreen('myroom')); eq(await now(), [['myroom', 'page', '3px']], '마이룸');
      /* 프로필 창이 열리면 프로필 탭만, 닫으면 원래 탭만 */
      const marked = () => p.evaluate(() => [...document.querySelectorAll('.game-dock button')].filter(t => getComputedStyle(t, '::after').content !== 'none' && getComputedStyle(t).backgroundColor === 'rgb(246, 213, 208)').map(t => t.id || t.dataset.go));
      eq(await marked(), ['myroom']); eq(await press('#tabProfile'), [1, pop], '프로필'); eq(await marked(), ['tabProfile'], '프로필 열림');
      if (process.env.SHOT2 && pop) await p.screenshot({ path: process.env.SHOT2 });
      await p.evaluate(() => document.getElementById('cloudModal').setAttribute('aria-hidden', 'true')); eq(await marked(), ['myroom'], '프로필 닫힘');
      /* 소리를 끄면 소리 장치를 만들지 않는다 */
      eq(await p.evaluate(() => { let n = 0; const A = window.AudioContext, o = A.prototype.createOscillator; A.prototype.createOscillator = function () { n++; return o.call(this); };
        ClawAudio.setMaster(true); ClawAudio.sfx('tab'); const on = n; ClawAudio.setMaster(false); n = 0; ClawAudio.sfx('tab'); return [on, n]; }), [2, 0], '무음');
      eq(errors, []); await p.close();
    }
    console.log('tab feedback OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
