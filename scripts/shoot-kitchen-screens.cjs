/* 📸 내 텃밭 · 요리하기 · 5엔진 직접 요리 — v2 시안 실화면 캡처
   실행:
     CHROME_BIN=... PLAYWRIGHT=playwright-core SHOT=../downloads/cooking/v2-screenshots \
       node scripts/shoot-kitchen-screens.cjs
   결과(기본 ../downloads/cooking/v2-screenshots):
     01-garden-390-ko.png          02-menu-390-ko.png
     03-detail-shortage-390-ko.png 04-pour-390-ko.png
     04b-pour-water-390-ko.png     05-stir-390-ko.png
     06-chop-390-ko.png            07-flip-390-ko.png
     08-flip-midair-390-ko.png     09-topping-390-ko.png
     10-done-buff-390-ko.png       11-menu-320-en.png
     12-topping-320-en.png         13-garden-320-ko.png
     14-tools-sheet.png (별도 합성)
   ※ 06(썰기 칼질 순간)·08(공중제비)은 CSS 애니메이션 실시간 프레임이라
     reducedMotion:no-preference 컨텍스트에서 실제 시간으로 기다려 찍는다. */
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.env.SHOT || path.join(ROOT, '../downloads/cooking/v2-screenshots'));
const ORIGIN = 'http://127.0.0.1:8095';
const URL0 = ORIGIN + '/index.html?loading=off';

function baseProfile(extra) {
  return Object.assign({
    coins: 120, tickets: 0, got: {}, found: {}, machine: 'a1', theme: 'light', buff: null, foodBuff: null,
    potatoTotal: 0, coinsEarned: 0, coinsSpent: 0, peakCoins: 0, shiftsCompleted: 0, dollsSold: 0, version: 1
  }, extra || {});
}

async function openPage(browser, opts) {
  const ctx = await browser.newContext({
    viewport: { width: opts.w, height: opts.h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    reducedMotion: opts.reducedMotion || 'reduce'
  });
  const pg = await ctx.newPage();
  pg._errs = [];
  pg.on('pageerror', e => pg._errs.push(String(e.stack || e.message)));
  pg.on('console', m => { if (m.type() === 'error') pg._errs.push(m.text()); });
  await pg.clock.install();
  const lang = opts.lang || 'ko';
  const seed = opts.profile;
  await pg.addInitScript(({ seed, lang }) => {
    try {
      if (seed) localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(seed));
      localStorage.setItem('clawtown_lang', lang);
    } catch (e) {}
  }, { seed, lang });
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await pg.route(ORIGIN + '/**', r => {
    const f = decodeURIComponent(new URL(r.request().url()).pathname);
    return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort());
  });
  await pg.goto(URL0, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction("window.ClawTown && ClawTown.game && window.ClawKitchen && window.KitchenCore");
  await pg.clock.runFor(320);
  if (await pg.$('#cloudModal.on')) await pg.click('#cloudClose');
  if (await pg.evaluate("!!(document.getElementById('townGuide') && document.getElementById('townGuide').open)")) {
    await pg.evaluate("document.getElementById('townGuide').close()");
  }
  return { ctx, pg };
}
async function cleanShot(pg, name) {
  await pg.evaluate("(()=>{const t=document.getElementById('toast'); if(t) t.classList.remove('on');})()");
  await pg.waitForTimeout(260);   /* 화면 전환·모달(.25s) 끝난 뒤 */
  await pg.screenshot({ path: path.join(OUT, name) });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  const errors = [];
  try {
    /* ---------- 1) 390 KO: 텃밭 · 메뉴 · 상세 · 붓기 · 섞기 · 토핑 · 완성 ---------- */
    {
      const now = Date.now();
      const plots = [
        { crop: 'strawberry', plantedAt: now - 18000, readyAt: now + 12000 },   // 60%
        { crop: 'milk-squash', plantedAt: now - 31000, readyAt: now - 1000 },   // 수확 가능
        { crop: 'lettuce', plantedAt: now - 15000, readyAt: now + 15000 },      // 50%
        { crop: 'tomato', plantedAt: now - 33000, readyAt: now - 3000 },        // 수확 가능
        null, null, null, null, null
      ];
      const kitchen = {
        v: 1, revision: 3, plots,
        stock: { strawberry: 2, milk: 1, flour: 2, butter: 1, meat: 1, egg: 1, sugar: 1 },
        harvests: 4, planted: 4
      };
      const p = await openPage(browser, { w: 390, h: 844, lang: 'ko', profile: baseProfile({ coins: 120, kitchen }) });
      const pg = p.pg;
      await pg.evaluate("ClawTown.game.showScreen('field')"); await pg.clock.runFor(200);
      await cleanShot(pg, '01-garden-390-ko.png');

      /* 02 메뉴: 「적용 중」 리본·버프 pill 이 보이도록 딸기우유 버프를 켜 둔 상태로 찍는다 */
      await pg.evaluate("(()=>{const s=ClawTown.game.state; const n=Date.now(); s.foodBuff={id:'strawberry-milk',effect:'01',value:15,startedAt:n-9000,expiresAt:n+891000}; ClawTown.game.commitProfile(JSON.parse(JSON.stringify(s)));})()");
      await pg.evaluate("ClawTown.game.showScreen('menu')"); await pg.clock.runFor(220);
      await cleanShot(pg, '02-menu-390-ko.png');

      /* 상세(부족)는 버프 없는 첫 안내 문구가 보이게 버프를 지우고 찍는다 */
      await pg.evaluate("(()=>{const s=ClawTown.game.state; s.foodBuff=null; ClawTown.game.commitProfile(JSON.parse(JSON.stringify(s)));})()");
      await pg.evaluate("(()=>{const s=ClawTown.game.state; s.kitchen.stock={flour:2,meat:1}; s.kitchen.revision++; ClawTown.game.commitProfile(JSON.parse(JSON.stringify(s)));})()");
      await pg.clock.runFor(120);
      await pg.click('#menuGrid .kt-dish-card[data-dish="sandwich"]'); await pg.clock.runFor(220);
      await cleanShot(pg, '03-detail-shortage-390-ko.png');
      await pg.click('#ktDetailClose'); await pg.clock.runFor(260);

      /* 요리 재고 채우기 */
      await pg.evaluate("(()=>{const s=ClawTown.game.state; s.kitchen.stock={strawberry:2,milk:2,flour:2,butter:1,meat:1,cheese:1,lettuce:1,potato:1,carrot:1,apple:1,egg:1,sugar:1,lemon:1,chocolate:1,onion:1,rice:1,tomato:1}; s.kitchen.revision++; ClawTown.game.commitProfile(JSON.parse(JSON.stringify(s)));})()");
      await pg.clock.runFor(120);

      /* 04 붓기 — 190ml 붓는 중(노란 구간 진입) */
      await pg.click('#menuGrid .kt-dish-card[data-dish="strawberry-milk"]'); await pg.clock.runFor(180);
      await pg.click('#ktStartBtn'); await pg.clock.runFor(220);
      await pg.evaluate("document.getElementById('ktAlt').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1}))");
      for (let i = 0; i < 80; i++) {
        await pg.clock.runFor(60);
        const ml = await pg.evaluate("Number(document.getElementById('ktEngine').dataset.ml)");
        if (ml >= 190) break;
      }
      /* 화면을 찍는 동안 붓기가 계속 흘러 넘치지 않도록 시계를 잠시 멈춘다 */
      { const tPause = await pg.evaluate('Date.now()'); await pg.clock.pauseAt(tPause + 250); }
      await pg.evaluate("(()=>{const t=document.getElementById('toast'); if(t) t.classList.remove('on');})()");
      await pg.waitForTimeout(320);   /* 붓는 자세·물줄기 전환(.28s) 끝난 뒤 */
      await pg.screenshot({ path: path.join(OUT, '04-pour-390-ko.png') });
      await pg.evaluate("document.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:1}))");
      await pg.clock.resume();
      await pg.clock.runFor(1050);

      /* 05 섞기 — 2/4 진행(딸기우유 핑크빛) */
      await pg.clock.runFor(120);
      await pg.click('#ktAlt'); await pg.clock.runFor(120);
      await pg.click('#ktAlt'); await pg.clock.runFor(420);
      okFinal(await pg.evaluate("ClawKitchen.state().cook && ClawKitchen.state().cook.step"), 'stir');
      await cleanShot(pg, '05-stir-390-ko.png');
      await pg.click('#ktAlt'); await pg.clock.runFor(120);
      await pg.click('#ktAlt');
      await pg.clock.runFor(1300);
      okFinal(await pg.evaluate("ClawKitchen.state().cook && ClawKitchen.state().cook.phase"), 'final');
      await pg.click('#ktEatBtn'); await pg.clock.runFor(280);
      await cleanShot(pg, '10-done-buff-390-ko.png');
      await pg.click('#ktDoneOk'); await pg.clock.runFor(280);
      errors.push(...pg._errs.map(e => 'page1: ' + e));
      await p.ctx.close();
    }

    /* ---------- 1b) 390 KO: 붓기(시럽 · 물주전자 pitcher-water) — 주둥이→물줄기 연결 확인 ---------- */
    {
      const kitchen = {
        v: 1, revision: 1, plots: [null, null, null, null, null, null, null, null, null],
        stock: { lemon: 2, sugar: 2 }, harvests: 0, planted: 0
      };
      const pw = await openPage(browser, { w: 390, h: 844, lang: 'ko', profile: baseProfile({ coins: 120, kitchen }) });
      const pgw = pw.pg;
      await pgw.evaluate("ClawTown.game.showScreen('menu')"); await pgw.clock.runFor(200);
      await pgw.click('#menuGrid .kt-dish-card[data-dish="lemonade"]'); await pgw.clock.runFor(180);
      await pgw.click('#ktStartBtn'); await pgw.clock.runFor(220);
      await pgw.evaluate("document.getElementById('ktAlt').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1}))");
      for (let i = 0; i < 80; i++) {
        await pgw.clock.runFor(60);
        const ml = await pgw.evaluate("Number(document.getElementById('ktEngine').dataset.ml)");
        if (ml >= 190) break;
      }
      { const tPause = await pgw.evaluate('Date.now()'); await pgw.clock.pauseAt(tPause + 250); }
      await pgw.evaluate("(()=>{const t=document.getElementById('toast'); if(t) t.classList.remove('on');})()");
      await pgw.waitForTimeout(340);
      await pgw.screenshot({ path: path.join(OUT, '04b-pour-water-390-ko.png') });
      errors.push(...pgw._errs.map(e => 'page1b: ' + e));
      await pw.ctx.close();
    }

    /* ---------- 1c) 320 KO: 붓기(딸기우유) — 320px에서도 눈금·물줄기 잘림 없음 ---------- */
    {
      const kitchen = {
        v: 1, revision: 1, plots: [null, null, null, null, null, null, null, null, null],
        stock: { strawberry: 2, milk: 2 }, harvests: 0, planted: 0
      };
      const p3 = await openPage(browser, { w: 320, h: 640, lang: 'ko', profile: baseProfile({ coins: 120, kitchen }) });
      const pg3 = p3.pg;
      await pg3.evaluate("ClawTown.game.showScreen('menu')"); await pg3.clock.runFor(200);
      await pg3.click('#menuGrid .kt-dish-card[data-dish="strawberry-milk"]'); await pg3.clock.runFor(180);
      await pg3.click('#ktStartBtn'); await pg3.clock.runFor(220);
      await pg3.evaluate("document.getElementById('ktAlt').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1}))");
      for (let i = 0; i < 80; i++) {
        await pg3.clock.runFor(60);
        const ml = await pg3.evaluate("Number(document.getElementById('ktEngine').dataset.ml)");
        if (ml >= 190) break;
      }
      { const tPause = await pg3.evaluate('Date.now()'); await pg3.clock.pauseAt(tPause + 250); }
      await pg3.evaluate("(()=>{const t=document.getElementById('toast'); if(t) t.classList.remove('on');})()");
      await pg3.waitForTimeout(340);
      await pg3.screenshot({ path: path.join(OUT, '04c-pour-320-ko.png') });
      errors.push(...pg3._errs.map(e => 'page1c: ' + e));
      await p3.ctx.close();
    }

    /* ---------- 2) 390 KO: 썰기 순간(실시간) · 굽기 · 공중제비(실시간) · 토핑 ---------- */
    {
      const kitchen = {
        v: 1, revision: 1, plots: [null, null, null, null, null, null, null, null, null],
        stock: { flour: 3, butter: 2, meat: 2, cheese: 2, lettuce: 2, potato: 2, carrot: 2, milk: 2, egg: 2 },
        harvests: 0, planted: 0
      };
      /* 06 썰기 — 칼이 도마를 가르는 순간(실시간 CSS) */
      const p6 = await openPage(browser, { w: 390, h: 844, lang: 'ko', profile: baseProfile({ coins: 120, kitchen }), reducedMotion: 'no-preference' });
      const pg6 = p6.pg;
      await pg6.evaluate("ClawTown.game.showScreen('menu')"); await pg6.clock.runFor(200);
      await pg6.click('#menuGrid .kt-dish-card[data-dish="stew"]'); await pg6.clock.runFor(180);
      await pg6.click('#ktStartBtn'); await pg6.clock.runFor(220);
      await pg6.click('#ktAlt');
      await pg6.waitForTimeout(150);   /* 칼 스윙 중간 + 재료 반으로 갈라짐 */
      await pg6.evaluate("(()=>{const t=document.getElementById('toast'); if(t) t.classList.remove('on');})()");
      await pg6.screenshot({ path: path.join(OUT, '06-chop-390-ko.png') });
      errors.push(...pg6._errs.map(e => 'page6: ' + e));
      await p6.ctx.close();

      /* 07 굽기(조준) · 08 굽기(공중제비) · 09 토핑 */
      const p7 = await openPage(browser, { w: 390, h: 844, lang: 'ko', profile: baseProfile({ coins: 120, kitchen }), reducedMotion: 'no-preference' });
      const pg7 = p7.pg;
      await pg7.evaluate("ClawTown.game.showScreen('menu')"); await pg7.clock.runFor(200);
      await pg7.click('#menuGrid .kt-dish-card[data-dish="pancake"]'); await pg7.clock.runFor(180);
      await pg7.click('#ktStartBtn'); await pg7.clock.runFor(220);
      /* 붓기(반죽) 완주 */
      await pg7.evaluate("document.getElementById('ktAlt').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:2}))");
      for (let i = 0; i < 90; i++) {
        await pg7.clock.runFor(60);
        const ml = await pg7.evaluate("Number(document.getElementById('ktEngine').dataset.ml)");
        if (ml >= 184) break;
      }
      { const tPause = await pg7.evaluate('Date.now()'); await pg7.clock.pauseAt(tPause + 250); }
      await pg7.evaluate("document.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:2}))");
      await pg7.clock.resume();
      await pg7.clock.runFor(1300);
      /* 07: 노란 구간에 표시가 들어왔을 때 — 시계를 잠가 표시를 고정한다 */
      for (let i = 0; i < 600; i++) {
        if (await pg7.evaluate("document.getElementById('ktEngine').dataset.inZone") === '1') break;
        await pg7.clock.runFor(16);
      }
      { const tPause = await pg7.evaluate('Date.now()'); await pg7.clock.pauseAt(tPause + 250); }
      await cleanShot(pg7, '07-flip-390-ko.png');
      /* 08: 팬을 위로 튕긴 직후 공중제비(실시간 330ms, 시계는 잠긴 채라 착지 타이머는 아직) */
      await pg7.evaluate("document.getElementById('ktAlt').click()");
      await pg7.waitForTimeout(330);
      await pg7.evaluate("(()=>{const t=document.getElementById('toast'); if(t) t.classList.remove('on');})()");
      await pg7.screenshot({ path: path.join(OUT, '08-flip-midair-390-ko.png') });
      await pg7.clock.resume();
      await pg7.clock.runFor(2400);
      errors.push(...pg7._errs.map(e => 'page7: ' + e));
      await p7.ctx.close();

      const p9 = await openPage(browser, { w: 390, h: 844, lang: 'ko', profile: baseProfile({ coins: 120, kitchen }) });
      const pg9 = p9.pg;
      await pg9.evaluate("ClawTown.game.showScreen('menu')"); await pg9.clock.runFor(200);
      await pg9.click('#menuGrid .kt-dish-card[data-dish="sandwich"]'); await pg9.clock.runFor(180);
      await pg9.click('#ktStartBtn'); await pg9.clock.runFor(220);
      for (let i = 0; i < 3; i++) { await pg9.click('#ktAlt'); await pg9.clock.runFor(400); }
      await pg9.clock.runFor(1350);
      await pg9.click('#ktTray .kt-tray-btn[data-ing="flour"]'); await pg9.clock.runFor(360);
      await pg9.click('#ktTray .kt-tray-btn[data-ing="meat"]'); await pg9.clock.runFor(520);
      await cleanShot(pg9, '09-topping-390-ko.png');
      errors.push(...pg9._errs.map(e => 'page9: ' + e));
      await p9.ctx.close();
    }

    /* ---------- 3) 320 EN 메뉴 · 320 EN 토핑 · 320 KO 텃밭 ---------- */
    {
      const kitchen = {
        v: 1, revision: 1,
        plots: [
          { crop: 'strawberry', plantedAt: Date.now() - 21000, readyAt: Date.now() + 9000 },
          { crop: 'milk-squash', plantedAt: Date.now() - 31000, readyAt: Date.now() - 1000 },
          { crop: 'lettuce', plantedAt: Date.now() - 6000, readyAt: Date.now() + 24000 },
          null, null, null, null, null, null
        ],
        stock: { flour: 2, meat: 1, cheese: 1, lettuce: 1, milk: 1, strawberry: 1, butter: 1, egg: 1 },
        harvests: 2, planted: 3
      };
      const p11 = await openPage(browser, { w: 320, h: 640, lang: 'en', profile: baseProfile({ coins: 120, kitchen }) });
      const pg11 = p11.pg;
      await pg11.evaluate("ClawTown.game.showScreen('menu')"); await pg11.clock.runFor(220);
      await cleanShot(pg11, '11-menu-320-en.png');
      /* 12: 320 EN 토핑 — 샌드위치 */
      await pg11.click('#menuGrid .kt-dish-card[data-dish="sandwich"]'); await pg11.clock.runFor(180);
      await pg11.click('#ktStartBtn'); await pg11.clock.runFor(220);
      for (let i = 0; i < 3; i++) { await pg11.click('#ktAlt'); await pg11.clock.runFor(400); }
      await pg11.clock.runFor(1350);
      await pg11.click('#ktTray .kt-tray-btn[data-ing="flour"]'); await pg11.clock.runFor(360);
      await pg11.click('#ktTray .kt-tray-btn[data-ing="meat"]'); await pg11.clock.runFor(520);
      await cleanShot(pg11, '12-topping-320-en.png');
      errors.push(...pg11._errs.map(e => 'page11: ' + e));
      await p11.ctx.close();

      const p13 = await openPage(browser, { w: 320, h: 640, lang: 'ko', profile: baseProfile({ coins: 120, kitchen }) });
      const pg13 = p13.pg;
      await pg13.evaluate("ClawTown.game.showScreen('field')"); await pg13.clock.runFor(220);
      await cleanShot(pg13, '13-garden-320-ko.png');
      errors.push(...pg13._errs.map(e => 'page13: ' + e));
      await p13.ctx.close();
    }

    if (errors.length) console.error('console/page errors:\n' + errors.join('\n'));
    else console.log('no console/page errors');
    console.log('screenshots saved to', OUT);
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exit(1); });

function okFinal(v, want) {
  if (v !== want) console.error('expected phase ' + want + ', got ' + v);
}
