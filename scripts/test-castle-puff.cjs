/* 마을 성 연기 · 뽑기 결과 토스트 삭제 · 별빛 보석 아이콘
   실행: node scripts/test-castle-puff.cjs (playwright-core · CHROME_BIN, SHOT=폴더 이면 화면 저장) */
'use strict';
const { chromium } = require('playwright-core'), assert = require('assert'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), URL0 = 'http://127.0.0.1:8098/', eq = assert.deepStrictEqual;
const GEM = 'assets/workshop/gem.webp';

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  try {
    for (const [w, h, lang, motion] of [[390, 844, 'ko', 'no-preference'], [320, 568, 'en', 'no-preference'], [320, 568, 'ko', 'reduce'], [390, 844, 'en', 'no-preference']]) {
      const tag = `${w}-${lang}`, en = lang === 'en';
      const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, reducedMotion: motion });
      await c.addInitScript(l => localStorage.setItem('clawtown_lang', l), lang);
      const p = await c.newPage(), errors = [];
      p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept());
      await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
      await p.route(URL0 + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname); return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort()); });
      const shot = n => process.env.SHOT && p.screenshot({ path: path.join(process.env.SHOT, `${n}-${tag}.png`) });
      await p.goto(URL0, { waitUntil: 'domcontentloaded' });
      await p.waitForFunction(() => window.ClawTown && ClawTown.game && window.ClawAudio);
      // 첫 로딩 가림막이 사라진 뒤 대화창과 지도 입력을 준비한다.
      await p.locator('#bootLoading').waitFor({ state: 'detached' });
      await p.addStyleTag({ content: '#dailyBannerModal { display: none !important; }' });
      await p.evaluate(() => {
        document.querySelectorAll('dialog[open]').forEach(d => d.close());
        const s = ClawTown.game.state; s.residentTour = { index: 99, done: true, skipped: true }; s.featureGuides = { mine: true, dex: true, events: true, workshop: true, garden: true };
        window.__t = []; new MutationObserver(() => __t.push(document.getElementById('toast').textContent)).observe(document.getElementById('toast'), { childList: true, characterData: true, subtree: true });
      });

      /* 1. 성 — 한 번 누르면 연기 한 묶음, 연타해도 하나, 끝나면 사라지고 다시 눌린다 */
      await p.evaluate(() => { ClawTown.game.showScreen('map'); document.querySelector('.village-scroll').scrollTop = 0; });
      await p.waitForTimeout(300);
      const hit = await p.evaluate(() => { const r = document.getElementById('castleTap').getBoundingClientRect(), n = [0, 0];
        for (let x = .05; x < 1; x += .1) for (let y = .05; y < 1; y += .1) { const e = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y); n[e && e.id === 'castleTap' ? 0 : 1]++; } return n; });
      assert(hit[0] >= 40, '성을 누를 수 있는 자리 ' + hit);
      const spot = await p.evaluate(() => { const r = document.getElementById('castleTap').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * .85]; });
      for (let i = 0; i < 4; i++) await p.mouse.click(...spot);   /* 이어서 5번이면 시험판 암호 창 (test-cloland-shop.cjs) */
      eq(await p.locator('.castle-puff').count(), 1, '연타해도 한 묶음');
      await p.waitForTimeout(700);
      eq(await p.locator('.castle-puff p').innerText(), en ? "Looks like we'll be able to go inside soon.." : '곧 들어갈 수 있을 거 같다..');
      const box = await p.locator('.castle-puff p').boundingBox(); assert(box.x >= 0 && box.x + box.width <= w, '문구가 화면 안 ' + JSON.stringify(box));
      const seen = await p.evaluate(() => { const r = document.querySelector('.castle-puff p').getBoundingClientRect(), m = document.querySelector('#screen-map .map-banner').getBoundingClientRect(); return r.top - m.bottom; });
      assert(seen >= 0, '문구가 위쪽 배너에 가리지 않음 ' + seen);
      eq(await p.locator('.castle-puff i').first().isVisible(), motion !== 'reduce');
      eq(await p.evaluate(() => document.getElementById('castleTap').getAttribute('aria-label')), en ? 'Town castle' : '마을 성');
      eq(await p.evaluate(() => document.body.dataset.screen), 'map');
      await shot('castle');
      await p.waitForFunction(() => !document.querySelector('.castle-puff')); await p.mouse.click(...spot); eq(await p.locator('.castle-puff').count(), 1, '다시 누름');
      /* 건물 단추는 그대로 눌린다 */
      const pins = await p.evaluate(() => { const c = document.getElementById('castleTap').getBoundingClientRect(); return [...document.querySelectorAll('.atlas .map-pin')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.top < c.bottom && r.bottom > c.top && r.left < c.right && r.right > c.left; }).length; });
      eq(pins, 0, '건물 단추와 겹치지 않음');

      /* 2. 뽑기 — 굴러 들어감·중복·놓침에 토스트가 없고 획득과 저장은 그대로 */
      const pull = await p.evaluate(async () => {
        const G = ClawTown.game, s = G.state, wait = ms => new Promise(r => setTimeout(r, ms));
        s.coins = 500; G.showScreen('lobby'); G.showScreen('room'); await wait(500);
        const def = G.world.pit[0].def, real = G.world.collectChute, sfx = [], old = ClawAudio.sfx; ClawAudio.sfx = (n, o) => { sfx.push(n); return old(n, o); };
        s.got[def.id] = 1; s.found[def.id] = true; let won = 0; document.addEventListener('claw:doll-won', () => won++); __t.length = 0;
        G.world.collectChute = () => { G.world.collectChute = real; return [{ def, id: def.id }]; };
        await wait(900); const dup = [s.got[def.id], __t.slice(), !!document.querySelector('.modal.on .win-card')];
        const pity = s.pity; __t.length = 0; G.startDrop(); const pit = G.world.pit.splice(0);
        for (let i = 0; i < 160 && s.pity === pity; i++) await wait(50);
        await wait(300); const miss = [s.pity - pity, __t.slice(), document.getElementById('hudPity').textContent]; G.world.pit.push(...pit);
        __t.length = 0; G.pushReward({ wins: [{ def, name: def.name, had: 2, count: 3 }] }); await wait(100);
        return { dup, miss, push: __t.slice(), sfx: sfx.length > 0 };
      });
      eq(pull.dup, [2, [], false], '중복 획득'); eq([pull.miss[0], pull.miss[1]], [1, []], '놓침'); assert(/^1 \/ \d+$/.test(pull.miss[2]), pull.miss[2]); eq(pull.push, [], '밀기 중복'); assert(pull.sfx, '소리');

      /* 3. 별빛 보석 — 정원·물뿌리개·레벨 보상·가구 효과에 파란 다이아 그림글자가 없다 */
      await p.evaluate(() => { const g = ClawTown.game.state; g.coins = 99999; ClawTown.game.showScreen('garden'); });
      await p.waitForTimeout(400);
      eq(await p.locator('.gd-gem img').getAttribute('src'), GEM);
      await shot('garden');
      await p.evaluate(() => { ClawTown.game.state.garden.can = 4; ClawGarden.openCanSheet(); });
      await p.waitForTimeout(400);
      const next = p.locator('.gd-cannext'); eq(await next.locator('img[src="' + GEM + '"]').count(), 2, '물뿌리개 비용');
      if (en) { const all = await p.evaluate(() => document.querySelector('.gd-cannow').parentElement.innerText); assert(!/[가-힣]|likes/.test(all), all); }
      await shot('can');
      const rw = await p.evaluate(() => { ClawLevelUI.openRewards(); return new Promise(r => setTimeout(() => r([...document.querySelectorAll('.lr-item')].map(e => e.innerHTML).filter(t => /별빛 보석|Starlight gems/.test(t))), 400)); });
      assert(rw.length && rw.every(t => t.includes(GEM) && !t.includes('💎')), '레벨 보상 ' + rw[0]);
      await p.evaluate(() => document.querySelector('.lr-item img[src="assets/workshop/gem.webp"]').scrollIntoView({ block: 'center' })); await shot('level');
      eq(await p.evaluate(() => ['19', '30', '32'].map(k => /gem\.webp/.test(FurnitureFX.iconHtml(k)))), [true, true, false], '가구 효과 아이콘 — 광산 원석은 그대로');
      eq(errors, [], tag);
      await c.close();
    }
    console.log('castle puff OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
