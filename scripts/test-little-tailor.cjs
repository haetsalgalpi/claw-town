/* 꼬마 재단사 양복점 — 실제 화면에서 오픈 전 숨김 · 시장 미리보기 · 오픈 뒤 공개를 확인한다.
   실행: node scripts/test-little-tailor.cjs   (캡처: SHOT=폴더) */
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), eq = assert.deepEqual, SECRET = /재단사|양복점|첫 옷을 지은 손|Tailor|First Outfit/;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/opt/pw-browsers/chromium' });
  try {
    await Promise.all([['user', 390, 844, 'ko', 8171], ['mayor', 390, 844, 'ko', 8172], ['mayor', 320, 568, 'en', 8173], ['open', 320, 568, 'ko', 8174]].map(async ([who, w, h, lang, port]) => {
      const U = `http://127.0.0.1:${port}/`, tag = `${who}-${w}-${lang}`, seen = [], errors = [], see = who !== 'user';
      const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }), p = await c.newPage();
      p.setDefaultTimeout(10000); p.on('pageerror', e => errors.push(e.message)); p.on('request', r => seen.push(r.url()));
      await c.addInitScript(l => localStorage.setItem('clawtown_lang', l), lang);
      if (who === 'mayor') await c.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { ClawCloud.isMayor = () => true; }));
      await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
      await p.route(U + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname);
        if (f === '/js/little-tailor.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(ROOT + f, 'utf8').replace(/OPEN_AT = '[^']*'/, "OPEN_AT = '" + (who === 'open' ? '2020' : '2999') + "-01-01T00:00:00+09:00'") });
        return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort()); });
      const shot = n => process.env.SHOT && p.screenshot({ path: path.join(process.env.SHOT, `${n}-${tag}.png`) });
      await p.goto(U, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.ClawTown && ClawTown.game && window.ClawCloud);
      await p.addStyleTag({ content: '#dailyBannerModal,#residentTour{display:none!important}' });
      const go = n => p.evaluate(n => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); ClawTown.game.showScreen(n); }, n).then(() => p.waitForTimeout(500));
      await p.evaluate(() => { const s = ClawTown.game.state; s.residentTour = { index: 99, done: true, skipped: true }; s.featureGuides = { mine: true, dex: true, events: true, workshop: true, garden: true }; s.coins = 999; });
      /* 로비 · 도감 · 마을 배너에 나오는지 — 숨긴 화면의 글자까지 본다 */
      const text = () => p.evaluate(() => document.body.textContent.replace(/\s+/g, ' ') + [...document.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label')).join(' '));
      if (who === 'user') await p.evaluate(() => { ClawTown.game.state.machine = 'little_tailor'; });
      for (const n of ['lobby', 'dex', 'town', 'home', 'events', 'myroom', 'room', 'profile']) {
        await go(n).catch(() => {}); if (!see) assert(!SECRET.test(await text()), `${n} 화면에 미리 보임: ` + (await text()).match(SECRET));
      }
      if (!see) {
        eq(await p.evaluate(() => ClawTown.game.state.machine), 'a1', '저장에 있어도 기본 기계로');
        await p.evaluate(() => { [...document.querySelectorAll('.dex-tab')].forEach(t => t.click()); }); await p.waitForTimeout(300); assert(!SECRET.test(await text()), '수집 탭');
        await p.waitForTimeout(500); eq(seen.filter(u => /lt_|little_tailor_master|banner-little-tailor/.test(u)), [], '그림을 미리 받지 않음');
      } else {
        await go('lobby');
        const card = p.locator('#screen-lobby button.is-theme:visible').filter({ hasText: lang === 'en' ? 'Tailor' : '양복점' }).first();
        if (who === 'mayor') { await p.evaluate(() => { document.querySelectorAll('.modal.on').forEach(m => m.classList.remove('on')); document.getElementById('arcadeExtraBtn').click(); }); await card.scrollIntoViewIfNeeded(); await shot('lobby'); await card.evaluate(e => e.click()); }
        else await p.evaluate(() => { ClawTown.game.state.machine = 'little_tailor'; ClawTown.game.showScreen('lobby'); ClawTown.game.showScreen('room'); });
        await p.waitForTimeout(1500); eq(await p.evaluate(() => ClawTown.game.state.machine), 'little_tailor');
        const pit = await p.evaluate(() => { const W = ClawTown.game.world, g = W.geo; return { n: W.pit.length, out: W.pit.filter(b => !isFinite(b.x + b.y) || b.y > g.floorY + 5 || b.x > g.pitR + 5).length, own: W.pit.every(b => /^lt_/.test(b.def.id)) }; });
        assert(pit.n > 5 && !pit.out && pit.own, JSON.stringify(pit)); await shot('room');
        await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await p.waitForTimeout(300); await shot('room-dark'); await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
        await go('dex'); await p.waitForTimeout(500); assert(/재단사|Tailor/.test(await text()), '도감에 보임');
        await go('map');
        await p.evaluate(() => { const s = [...document.querySelectorAll('.tw-ev-slide.copy-wide')].find(e => e.getBoundingClientRect().width); if (s) s.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(500);
        const fit = await p.evaluate(() => [...document.querySelectorAll('.tw-ev-slide.copy-wide')].filter(e => e.getBoundingClientRect().width).map(s => { const a = s.getBoundingClientRect(), t = s.querySelector('.tw-ev-body').getBoundingClientRect(); return [t.top >= a.top, t.bottom <= Math.min(...[...document.querySelectorAll('[data-ev-dot]')].map(d => d.getBoundingClientRect()).filter(r => r.width).map(r => r.top)), +((t.left - a.left) / a.width).toFixed(2), +((t.right - a.left) / a.width).toFixed(2)]; }));
        assert(fit.length && fit.every(f => f[0] && f[1] && f[2] > .37 && f[3] < .61), '배너 글자 자리 ' + JSON.stringify(fit)); await shot('banner');
        if (lang === 'en') assert(!/[가-힣]/.test(await p.evaluate(() => document.querySelector('.tw-ev-slide.copy-wide').textContent)), '배너 영문');
      }
      if (lang === 'en') { // 인형 수가 바뀌어도 로비 문구가 같은 형식인지
        const subs = await p.evaluate(async () => { const e = document.getElementById('lobbySub'), out = [];
          for (const n of [184, 196, 210, 222]) { e.textContent = `상시 3 · 테마 7 · 시즌 · 마을 친구 ${n}명`; await new Promise(r => setTimeout(r, 200)); out.push(e.textContent); } return out; });
        eq(subs, [184, 196, 210, 222].map(n => `3 always-on · 7 themed · seasonal · ${n} town pals`), '로비 영문');
      }
      eq(errors, []); await c.close();
    }));
    console.log('PASS 양복점: 일반 유저 숨김 · 시장 미리보기 · 오픈 뒤 공개');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
