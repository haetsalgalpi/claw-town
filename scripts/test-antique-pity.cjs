/* 스테인드글라스 빛무리 — 확정 천장 15 → 14회. 실제 게임 화면에서 장착·해제·놓침·확정·저장을 확인한다.
   실행: node scripts/test-antique-pity.cjs   (캡처: SHOT=폴더) */
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), eq = assert.deepEqual;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/opt/pw-browsers/chromium' });
  try {
    await Promise.all([[390, 844, 'ko', 8161], [320, 568, 'en', 8162]].map(async ([w, h, lang, port]) => {
      const U = `http://127.0.0.1:${port}/`, c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }), p = await c.newPage(), errors = [];
      p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message));
      await c.addInitScript(l => localStorage.setItem('clawtown_lang', l), lang);
      await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
      await p.route(U + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname);
        /* 집게를 인형 없는 자리에 두고도 확정이 되는지 보려고 집게 상태만 밖으로 꺼낸다 */
        if (f === '/js/game.js') { const s = fs.readFileSync(ROOT + f, 'utf8'), k = '  function pityMax(){'; assert.equal(s.split(k).length, 2); return r.fulfill({ contentType: 'text/javascript', body: s.replace(k, '  window.__claw = () => claw; window.__phase = () => phase; window.__hud = () => updateHud();\n' + k) }); }
        return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort()); });
      const shot = n => process.env.SHOT && p.screenshot({ path: path.join(process.env.SHOT, `${n}-${w}-${lang}.png`) });
      const open = async () => {
        await p.goto(U, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.ClawTown && ClawTown.game && window.MyRoom && MyRoom.fx && window.__claw);
        await p.addStyleTag({ content: '#dailyBannerModal,#residentTour{display:none!important}' });
        await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); const s = ClawTown.game.state;
          s.residentTour = { index: 99, done: true, skipped: true }; s.featureGuides = { mine: true, dex: true, events: true, workshop: true, garden: true }; s.coins = 9999; s.firstPull = true;
          ClawTown.game.showScreen('lobby'); ClawTown.game.showScreen('room'); });
        await p.waitForTimeout(400);
      };
      const equip = on => p.evaluate(on => { FurnitureFX.current(); const real = MyRoom.fx.__t || MyRoom.fx.totals; MyRoom.fx.__t = real; MyRoom.fx.totals = on ? () => FurnitureFX.totals(['antique_room_fx', null, null]) : real; __hud(); }, on);
      const hud = () => p.evaluate(() => [document.getElementById('hudPity').textContent, document.getElementById('pityTip').hidden, document.getElementById('pityTipLess').hidden]);
      const pity = n => p.evaluate(n => { if (n != null) ClawTown.game.state.pity = n; __hud(); return ClawTown.game.state.pity; }, n);
      /* 인형을 모두 치우고 놓치기 */
      const idle = () => p.waitForFunction(() => __phase() === 'idle', null, { timeout: 20000 });
      const miss = async () => { await idle(); await p.evaluate(() => { const G = ClawTown.game; G.startDrop(); window.__pit = G.world.pit.splice(0); });
        await p.waitForFunction(() => __phase() !== 'idle'); await idle(); return p.evaluate(() => { ClawTown.game.world.pit.push(...__pit); return ClawTown.game.state.pity; }); };
      /* 난수를 늘 실패로 고정하고 뽑기 — 확정이면 그래도 잡아서 0으로 돌아간다 */
      const pull = async () => { await idle(); await p.evaluate(() => { window.__R = Math.random; Math.random = () => .999999; ClawTown.game.startDrop(); });
        await p.waitForFunction(() => __phase() !== 'idle'); await idle(); return p.evaluate(() => { Math.random = __R; return ClawTown.game.state.pity; }); };

      await open();
      await pity(13); eq(await hud(), ['13 / 15', false, true], '미장착');
      await equip(true); eq(await hud(), ['13 / 14', true, false], '장착'); eq(await pity(), 13, '장착해도 횟수 유지');
      eq(await miss(), 14, '14번째 놓침'); eq((await hud())[0], '14 / 14'); await shot('hud-14');
      eq(await pull(), 0, '장착: 14번 뒤 확정');
      await p.keyboard.press('Escape'); await open(); await equip(false);
      await pity(14); eq((await hud())[0], '14 / 15'); eq(await miss(), 15, '미장착: 14에서 놓치면 15'); eq((await hud())[0], '15 / 15');
      /* 15가 쌓인 채 장착 → 표시는 14/14, 저장값은 15 그대로. 해제하면 15/15 */
      await equip(true); eq((await hud())[0], '14 / 14'); eq(await pity(), 15);
      eq(await miss(), 15, '빈 기계에서 놓쳐도 줄지 않는다');
      await equip(false); eq((await hud())[0], '15 / 15'); eq(await pull(), 0, '미장착: 15번 뒤 확정');
      await p.keyboard.press('Escape'); await open(); await equip(true); await pity(14); await equip(false); eq(await pity(), 14, '해제해도 14 유지');

      /* 저장에 넣고 다시 켠 뒤 실제 가구 효과 화면에서 본다 — 배지·합산·일일 생산 없음 */
      await p.evaluate(() => { const k = Object.keys(localStorage).find(k => /:myroom$/.test(k)) || 'claw_town_orig_v1:myroom', m = JSON.parse(localStorage[k] || '{}');
        m.owned = Object.assign({}, m.owned, { antique_room_fx: true }); m.effectSlots = ['antique_room_fx', null, null]; m.unlockedEffectSlots = 3; localStorage[k] = JSON.stringify(m); });
      await open(); eq(await p.evaluate(() => MyRoom.fx.slots()[0]), 'antique_room_fx', '저장된 장착'); await pity(14); eq((await hud())[0], '14 / 14', '실제 장착');
      eq(await p.evaluate(() => { const c = FurnitureFX.current(); return [c.dailyGains(), FurnitureFX.dailyMail('2027-01-01', c)]; }), [{}, null], '도안 조각 우편 없음');
      await p.evaluate(() => ClawTown.game.showScreen('myroom-fx')); await p.waitForTimeout(500);
      const text = await p.locator('#screen-myroom-fx').innerText(); await shot('fx');
      assert(text.includes(lang === 'en' ? 'Guaranteed catch 1 miss sooner' : '확정 천장 -1회'), text.slice(0, 600));
      if (lang === 'en') assert(!/[가-힣]/.test(await p.evaluate(() => document.getElementById('pityTipLess').innerHTML)), '영어 안내');
      eq(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, '가로 넘침 없음');
      eq(errors, []); await c.close();
    }));
    console.log('PASS 확정 천장: 장착 14 · 미장착 15 · 해제 유지 · 일일 생산 없음 (390 ko · 320 en)');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
