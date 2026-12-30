/* 스테인드글라스 빛무리 — 벽(가구 뒤)·바닥 빛그림자, 낮·밤 세기, 동작 줄이기, 공유 카드.
   실행: node scripts/test-stained-light.cjs   (캡처: SHOT=폴더) */
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core'), assert = require('node:assert/strict'), path = require('path');
const ROOT = path.join(__dirname, '..'), eq = assert.deepEqual;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/opt/pw-browsers/chromium' });
  try {
    await Promise.all([[390, 844, 'light'], [390, 844, 'dark'], [320, 568, 'light'], [320, 568, 'dark'], [1000, 800, 'light', true]].map(async ([width, height, theme, still], i) => {
      const U = `http://127.0.0.1:${8191 + i}/`, tag = `${width}-${theme}`, errors = [];
      const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: still ? 'reduce' : 'no-preference' }), p = await c.newPage();
      p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message));
      await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
      await p.route(U + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname); return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort()); });
      await p.goto(U, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.ClawTown && ClawTown.game && window.MyRoom);
      await p.addStyleTag({ content: '#dailyBannerModal,#residentTour{display:none!important}' });
      await p.evaluate(theme => {
        const s = ClawTown.game.state, R = MyRoom.state; s.residentTour = { index: 99, done: true, skipped: true };
        MyRoomData.ROOM_ITEMS.filter(x => x.theme === 'antique_shop').forEach(x => { R.owned[x.id] = true; R.layout[x.slot] = x.id; });
        s.got.tuxedo = s.found.tuxedo = 1; R.partner = 'tuxedo';
        ClawTown.game.setTheme(theme); ClawTown.game.showScreen('myroom');
      }, theme);
      await p.waitForSelector('#mrStageMain .mr-stained.floor.glow', { state: 'attached' }); await p.waitForTimeout(1200);
      const on = await p.evaluate(() => { const box = e => e.getBoundingClientRect(), h = box(document.querySelector('#mrStageMain .mr-layer')), st = box(document.getElementById('mrStageMain')), z = e => +getComputedStyle(e).zIndex;
        const furniture = Math.min(...[...document.querySelectorAll('#mrStageMain .mr-layer')].map(z));
        return [...document.querySelectorAll('#mrStageMain .mr-stained')].map(d => { const s = getComputedStyle(d), r = box(d), wall = d.matches('.wall');
          return [d.className.slice(11), s.mixBlendMode, s.pointerEvents, s.getPropertyValue('--o'), s.animationName, wall === (z(d) < furniture),
            Math.abs(r.width / r.height - 1.2) < .02 && (wall ? r.top + r.height * .09 > st.top - 4 && r.width >= h.width - 3 : Math.abs(r.width - h.width) < 3 && Math.abs(r.top - h.top) < h.height * .02)]; }); });
      const O = theme === 'dark' ? ['.44', '.64', '.48', '.72'] : ['.80', '.34', '.46', '.58'], A = still ? 'none' : 'mrStainBreathe';
      eq(on, ['wall tint', 'wall glow', 'floor tint', 'floor glow'].map((n, k) => [n, k % 2 ? 'screen' : 'multiply', 'none', O[k], A, true, true]), tag);
      eq(await p.evaluate(() => [document.querySelectorAll('.mr-stain').length, document.documentElement.scrollWidth <= innerWidth]), [0, true]);
      if (process.env.SHOT) await p.locator('#mrStageMain').screenshot({ path: path.join(process.env.SHOT, `stain-${tag}.png`) });
      /* 공유 카드 — 빛그림자를 뺀 카드와 벽·바닥 자리의 색이 달라야 한다 */
      if (width === 390) {
        const card = () => p.evaluate(async () => { const old = HTMLCanvasElement.prototype.toBlob; let got; const done = new Promise(r => { got = r; });
          HTMLCanvasElement.prototype.toBlob = function (cb, t) { got({ url: this.toDataURL(t), px: [[.40, .28], [.45, .75], [.93, .20]].map(q => [...this.getContext('2d').getImageData(34 + 832 * q[0] - 20, 240 + 693 * q[1] - 20, 40, 40).data].reduce((a, v, k) => (a[k % 4] += v / 1600, a), [0, 0, 0, 0]).slice(0, 3)) }); return old.call(this, cb, t); };
          document.getElementById('mrSaveCard').disabled = false; document.getElementById('mrSaveCard').click(); const r = await done; HTMLCanvasElement.prototype.toBlob = old; return r; });
        const lit = await card(); if (process.env.SHOT) require('fs').writeFileSync(path.join(process.env.SHOT, `stain-card-${tag}.png`), Buffer.from(lit.url.split(',')[1], 'base64'));
        await p.waitForTimeout(500); await p.evaluate(() => document.querySelectorAll('#mrStageMain .mr-stained').forEach(d => d.remove())); const bare = await card();
        const diff = lit.px.map((a, k) => Math.max(...a.map((v, j) => Math.abs(v - bare.px[k][j]))));
        assert(diff[1] > 4 && diff[2] < 1, '공유 카드 ' + JSON.stringify(diff));
      }
      eq(errors, [], tag); await c.close();
    }));
    console.log('PASS 스테인드글라스 빛무리');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
