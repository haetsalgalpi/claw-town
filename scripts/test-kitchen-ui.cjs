/* 🌱🍳 내 텃밭 · 요리하기 · 5엔진 직접 요리 — 실제 브라우저(Playwright Chromium) 검증
   실행: node scripts/test-kitchen-ui.cjs
     (playwright-core · CHROME_BIN · SHOT=폴더 이면 화면 캡처 저장)
   검증 범위
   · A) 새 계정: 3×3 텃밭 9칸 · 씨앗 심기(부족 우선 17종/6종 토글) · 성장 링%+남은 시간 · 수확 pill ·
         재료 바구니 · 왕실 정원(기존 마법의 정원) 이동 · 토스트가 하단 바 위 · keep-all
   · B) 요리하기 2열 보드(14종) · 상세(보유/필요·부족 안내 문구·내 텃밭 이동 → 복원)
   · C) 5엔진 실동작: 붓기(덜 붓기·딱 맞춤·넘침 닦기) · 썰기(스와이프 3번+버튼) ·
         섞기(원 드래그·방향 전환 무벌점+버튼) · 굽기(구간 밖 실패·팬 위로 튕기기 공중제비+버튼) ·
         토핑(2×2 트레이·틀린 재료 흔들림·쌓기) · 3단계 크림스튜 · 액체별 주전자
   · D) 완성 확인 갱신/교체 안내 · 완성 카드 15:00 카운트다운 · 단일 결제 · 충돌 · 저장 실패 · 우회 차단
   · E) 320/390 KO/EN 가로 넘침·말줄임·영어 한글 누출·깨진 그림 없음
   · F) 주방 알바 3종 회귀 + 토스트가 독 위
   · G) 기존 계정(마법 정원·공방·광산) 보존 + 왕실 정원 이동 */
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SHOT = process.env.SHOT ? path.resolve(process.env.SHOT) : '';
const BASE_ORIGIN = 'http://127.0.0.1:8095';
const URL0 = BASE_ORIGIN + '/index.html?loading=off';
const D = require('../js/kitchen-data.js');
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

let browser;
async function shot(pg, name) {
  if (!SHOT) return;
  fs.mkdirSync(SHOT, { recursive: true });
  await pg.evaluate("(()=>{const t=document.getElementById('toast'); if(t) t.classList.remove('on');})()");
  await pg.screenshot({ path: path.join(SHOT, name) });
}
function baseProfile(extra) {
  return Object.assign({
    coins: 100, tickets: 0, got: {}, found: {}, machine: 'a1', theme: 'light', buff: null, foodBuff: null,
    potatoTotal: 0, coinsEarned: 0, coinsSpent: 0, peakCoins: 0, shiftsCompleted: 0, dollsSold: 0, version: 1
  }, extra || {});
}
function kitchen(stock, rev, plots) {
  return {
    v: 1, revision: rev === undefined ? 1 : rev,
    plots: plots || [null, null, null, null, null, null, null, null, null],
    stock: stock || {}, harvests: 0, planted: 0
  };
}
function allIngredientStock(n) {
  const s = {};
  D.ingredientOrder.forEach(id => { s[id] = n === undefined ? 2 : n; });
  return s;
}

async function newPage(opts) {
  opts = opts || {};
  const w = opts.w || 390, h = opts.h || 844;
  const ctx = await browser.newContext({
    viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce'
  });
  const pg = await ctx.newPage();
  pg._errs = [];
  pg._missing = [];
  pg.on('pageerror', e => pg._errs.push('pageerror: ' + (e.stack || e.message)));
  pg.on('console', m => { if (m.type() === 'error') pg._errs.push('console: ' + m.text()); });
  await pg.clock.install();
  const seed = opts.profile === undefined ? baseProfile() : opts.profile;
  const lang = opts.lang || 'ko';
  await pg.addInitScript(({ seed, lang }) => {
    try {
      const KEY = 'claw_town_orig_v1:profile';
      if (seed && !localStorage.getItem(KEY)) localStorage.setItem(KEY, JSON.stringify(seed));
      localStorage.setItem('clawtown_lang', lang);
    } catch (e) {}
  }, { seed, lang });
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await pg.route(BASE_ORIGIN + '/**', r => {
    const f = decodeURIComponent(new URL(r.request().url()).pathname);
    const fp = ROOT + (f === '/' ? '/index.html' : f);
    if (!fs.existsSync(fp)) { pg._missing.push(f); return r.abort(); }
    return r.fulfill({ path: fp }).catch(() => r.abort());
  });
  await pg.goto(URL0, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction("window.ClawTown && ClawTown.game && window.ClawKitchen && window.KitchenData && window.KitchenCore");
  await pg.clock.runFor(260);
  if (await pg.$('#cloudModal.on')) await pg.click('#cloudClose');
  if (await pg.evaluate("!!(document.getElementById('townGuide') && document.getElementById('townGuide').open)")) {
    await pg.evaluate("document.getElementById('townGuide').close()");
  }
  return { ctx, pg };
}
async function closePage(p) {
  eq(p.pg._errs, [], '브라우저 오류 없음');
  eq(p.pg._missing, [], '없는 로컬 파일 요청 없음');
  await p.ctx.close();
}
const state = pg => pg.evaluate("ClawKitchen.state()");
const gameState = pg => pg.evaluate("(()=>{const s=ClawTown.game.state; return {coins:s.coins, coinsEarned:s.coinsEarned, coinsSpent:s.coinsSpent, peakCoins:s.peakCoins, shiftsCompleted:s.shiftsCompleted, sandwichOrders:s.sandwichOrders, potatoTotal:s.potatoTotal, foodBuff:s.foodBuff&&JSON.parse(JSON.stringify(s.foodBuff)), kitchen:JSON.parse(JSON.stringify(s.kitchen)), garden:s.garden&&JSON.parse(JSON.stringify(s.garden))};})()");
const stored = pg => pg.evaluate("JSON.parse(localStorage.getItem('claw_town_orig_v1:profile'))");
const cookState = async pg => (await state(pg)).cook;

async function gotoField(pg) { await pg.evaluate("ClawTown.game.showScreen('field')"); await pg.clock.runFor(140); }
async function gotoMenu(pg) { await pg.evaluate("ClawTown.game.showScreen('menu')"); await pg.clock.runFor(160); }
async function plantUI(pg, plot, crop) {
  await pg.click(`#ktPlots .kt-plot[data-plot="${plot}"]`); await pg.clock.runFor(70);
  await pg.click(`#ktPickList .kt-pick-row[data-crop="${crop}"]`); await pg.clock.runFor(90);
}
async function harvestUI(pg, plot) { await pg.click(`#ktPlots .kt-plot[data-plot="${plot}"]`); await pg.clock.runFor(120); }
async function openDish(pg, dish) { await pg.click(`#menuGrid .kt-dish-card[data-dish="${dish}"]`); await pg.clock.runFor(160); }
async function startCook(pg) { await pg.click('#ktStartBtn'); await pg.clock.runFor(180); }
async function holdPourToTarget(pg, pid) {
  await pg.evaluate(`(()=>{const b=document.getElementById('ktAlt'); b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:${pid || 7}}));})()`);
  for (let i = 0; i < 80; i++) {
    await pg.clock.runFor(70);
    const ml = await pg.evaluate("Number(document.getElementById('ktEngine').dataset.ml)");
    if (ml >= 186) break;
  }
  await pg.evaluate(`document.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:${pid || 7}}))`);
}
async function waitFlipInZone(pg, want) {
  for (let i = 0; i < 600; i++) {
    const iz = await pg.evaluate("document.getElementById('ktEngine').dataset.inZone");
    if (iz === (want ? '1' : '0')) return;
    await pg.clock.runFor(16);
  }
  throw new Error('flip zone not reached: ' + want);
}
/* 모든 단계를 탭 대체 조작만으로 완주해 완성 확인 단계까지 */
async function cookToFinal(pg) {
  for (let guard = 0; guard < 6; guard++) {
    const s = await state(pg);
    if (!s.cook || s.cook.phase !== 'step') break;
    const step = s.cook.step, eng = s.cook.engine;
    if (step === 'pour') {
      await holdPourToTarget(pg);
      await pg.clock.runFor(1400);
    } else if (step === 'chop') {
      for (let i = 0; i < eng.need; i++) { await pg.click('#ktAlt'); await pg.clock.runFor(400); }
      await pg.clock.runFor(1400);
    } else if (step === 'stir') {
      const left = eng.need - eng.turns;
      for (let i = 0; i < left; i++) { await pg.click('#ktAlt'); await pg.clock.runFor(70); }
      await pg.clock.runFor(1200);
    } else if (step === 'flip') {
      await waitFlipInZone(pg, true);
      await pg.click('#ktAlt');
      await pg.clock.runFor(2200);
    } else if (step === 'topping') {
      for (let i = 0; i < 6; i++) {
        const s2 = await state(pg);
        if (!s2.cook || s2.cook.phase !== 'step' || !s2.cook.engine || !s2.cook.engine.next) break;
        await pg.click(`#ktTray .kt-tray-btn[data-ing="${s2.cook.engine.next}"]`);
        await pg.clock.runFor(320);
      }
      await pg.clock.runFor(1500);
    }
    await pg.clock.runFor(300);
  }
  return (await state(pg)).cook;
}

async function overflowCheck(pg, label) {
  const r = await pg.evaluate(() => {
    const vw = window.innerWidth;
    const out = [];
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) out.push('document:' + document.documentElement.scrollWidth);
    const scope = document.querySelector('.modal.on .modal-card') || document.querySelector('.screen.active');
    if (!scope) return out;
    const bb = scope.getBoundingClientRect();
    if (bb.left < -1 || bb.right > vw + 1) out.push('scope:' + Math.round(bb.left) + '-' + Math.round(bb.right));
    if (scope.scrollWidth > scope.clientWidth + 1) out.push('scope-scroll:' + scope.scrollWidth + '>' + scope.clientWidth);
    scope.querySelectorAll('button,img,.kt-dish-name,.kt-dish-short,.kt-pip-badge,.kt-cook-pill,.kt-fbtn,.kt-top-title,.kt-ing-row,.kt-tray-btn,.kt-detail-head').forEach(el => {
      if (el.closest('.kt-bg')) return;
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) return;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') return;
      if (b.right > vw + 1 || b.left < -1) out.push((el.id || el.className || el.tagName) + ':' + Math.round(b.left) + '-' + Math.round(b.right));
    });
    /* 말줄임(…)으로 잘린 이름·배지 없음 */
    scope.querySelectorAll('.kt-dish-name,.kt-dish-short,.kt-pip-badge,.kt-cook-dishname,.kt-cook-stepname,.kt-fbtn,.kt-top-title,.kt-tray-btn b,.kt-detail-head h2').forEach(el => {
      if (el.closest('.kt-bg')) return;
      if (el.scrollWidth > el.clientWidth + 1.5) out.push('ellipsis:' + (el.className || el.tagName) + ':"' + el.textContent.trim().slice(0, 18) + '"');
    });
    return out;
  });
  eq(r, [], label + ' 가로 넘침·말줄임 없음');
}
function noHangul(text, label) {
  ok(!/[\uac00-\ud7a3]/.test(text), label + ' 에 한국어가 남지 않음: ' + JSON.stringify((text.match(/[\uac00-\ud7a3]+/g) || []).slice(0, 6)));
}
async function imagesLoaded(pg, label) {
  await pg.waitForTimeout(40);
  const bad = await pg.evaluate(() => {
    const out = [];
    document.querySelectorAll('img').forEach(img => {
      if (img.closest('.kt-bg')) return;
      const r = img.getBoundingClientRect();
      if (!r.width || !r.height) return;
      if (!img.complete || img.naturalWidth === 0) out.push(img.getAttribute('src'));
    });
    return out;
  });
  eq(bad, [], label + ' 깨진 그림 없음');
}

(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  try {
    /* ============================================================
       A) 새 계정 — 3×3 텃밭 · 씨앗 심기 · 성장 링 · 수확 · 바구니 · 정원
       ============================================================ */
    {
      const p = await newPage({ profile: baseProfile({ coins: 20 }), w: 390, h: 844, lang: 'ko' });
      const pg = p.pg;
      let gs = await gameState(pg);
      ok(gs.kitchen && gs.kitchen.plots.length === 9 && gs.kitchen.plots.every(x => x === null) && gs.garden && gs.garden.plots.every(x => x === null) && gs.garden.can === 1 && gs.coins === 20, '새 계정: 9칸 텃밭 자동 생성 · 빈 마법 정원 · 20코인');
      await pg.evaluate("ClawTown.game.showScreen('diner')"); await pg.clock.runFor(120);
      const choices = await pg.evaluate("[...document.querySelectorAll('#screen-diner .choice')].map(b=>b.getAttribute('data-go'))");
      eq(choices, ['menu', 'work', 'field'], '식당 입구: 요리하기 · 주방 알바하기 · 내 텃밭');
      await pg.click('#screen-diner .choice[data-go=field]'); await pg.clock.runFor(180);
      ok((await state(pg)).screen === 'field', '내 텃밭 진입');
      ok(await pg.evaluate("(()=>{const h=document.querySelector('#screen-field .game-hud, .game-hud'); return getComputedStyle(document.querySelector('.game-hud')).display;})()") === 'none', '텃밭 전체 화면(상단 전역 HUD 숨김)');
      ok(await pg.evaluate("getComputedStyle(document.querySelector('.game-dock')).display === 'none'"), '텃밭 전체 화면(하단 독 숨김)');
      eq(await pg.evaluate("document.getElementById('ktBack').textContent"), '← 식당 입구', '텃밭 뒤로가기 문구');
      eq(await pg.evaluate("document.querySelectorAll('#ktPlots .kt-plot').length"), 9, '3×3 밭 9칸');
      eq(await pg.evaluate("document.querySelectorAll('#ktPlots .kt-plot.is-empty').length"), 9, '빈 밭 9칸');
      eq(await pg.evaluate("getComputedStyle(document.getElementById('ktPlots')).gridTemplateColumns.split(' ').length"), 3, '밭 3열 그리드');
      ok(await pg.evaluate("document.querySelector('#screen-field .kt-field-bg img').getAttribute('src')") === 'assets/garden/garden.jpg', '텃밭 풀밭 배경 garden.jpg');
      const fieldTxt = await pg.evaluate("document.getElementById('screen-field').innerText");
      ok(fieldTxt.includes('씨앗 심기') && fieldTxt.includes('재료 바구니') && fieldTxt.includes('왕실 정원 →'), '하단 3버튼: 씨앗 심기·재료 바구니·왕실 정원');
      eq(await pg.evaluate("!!document.querySelector('#screen-field .kt-top small, #screen-field .kt-top p')"), false, '텃밭 머리 아래 부제 없음');
      eq(await pg.evaluate("!!document.getElementById('ktStock')"), false, '풀밭 위 재고 줄 없음(바구니로 분리)');
      await imagesLoaded(pg, '텃밭 빈 밭');
      await overflowCheck(pg, '텃밭 390 KO');
      await shot(pg, 'a-field-empty.png');

      /* 빈 밭 터치 → 선택창(추천 17종) */
      await pg.click('#ktPlots .kt-plot[data-plot="0"]'); await pg.clock.runFor(90);
      ok(await pg.evaluate("document.getElementById('ktPickSheet').open") === true, '밭 터치 → 작물 선택창');
      eq(await pg.evaluate("document.querySelectorAll('#ktPickList .kt-pick-row').length"), 17, '기본 추천 17종(사용처 없는 6종 숨김)');
      ok(await pg.evaluate("!document.querySelector('#ktPickList .kt-pick-row[data-crop=\"cucumber\"]')"), '기본 목록에 미사용 작물 없음');
      ok(await pg.evaluate("document.querySelectorAll('#ktPickList .kt-pick-row.is-short').length > 0"), '부족 재료 작물 먼저 강조');
      await pg.click('#ktPickMore'); await pg.clock.runFor(70);
      ok(await pg.evaluate("document.querySelectorAll('#ktPickList .kt-pick-row').length === 23 && !!document.querySelector('#ktPickList .kt-pick-row[data-crop=\"cucumber\"]')"), '그 외 작물 보기 → 23종');
      await pg.click('#ktPickMore'); await pg.clock.runFor(70);
      await pg.click('#ktPickList .kt-pick-row[data-crop="strawberry"]'); await pg.clock.runFor(100);
      ok(await pg.evaluate("document.getElementById('ktPickSheet').open") === false, '파종 후 선택창 닫힘');
      /* 하단 「씨앗 심기」 → 첫 빈 밭(1) 선택창 */
      await pg.click('#ktSeedBtn'); await pg.clock.runFor(80);
      ok(await pg.evaluate("document.getElementById('ktPickSheet').open") === true, '하단 씨앗 심기 → 선택창');
      await pg.click('#ktPickList .kt-pick-row[data-crop="milk-squash"]'); await pg.clock.runFor(100);
      gs = await gameState(pg);
      ok(gs.coins === 16 && gs.kitchen.planted === 2 && gs.kitchen.plots[0].crop === 'strawberry' && gs.kitchen.plots[1].crop === 'milk-squash', '파종 2개(씨앗값 4코인)');
      ok(await pg.evaluate("document.querySelector('#ktPlots .kt-plot[data-plot=\"1\"] .kt-art').getAttribute('src')") === 'assets/kitchen/crops/cucumber-young.webp', '젖소호박 새싹 = 공유 새싹 파일');
      ok(await pg.evaluate("document.querySelector('#ktPlots .kt-plot[data-plot=\"1\"] .kt-plot-label b').textContent") === '젖소호박', '공유 새싹도 실제 작물 이름 표시');
      ok(await pg.evaluate("document.querySelectorAll('#ktPlots .kt-plot.is-young .kt-grow-ring').length === 2"), '성장 중 밭에 원형 진행 링');
      /* 15초 뒤: 진행률 % + 남은 시간 */
      await pg.clock.runFor(15000);
      const mid = await pg.evaluate("(()=>{const el=document.querySelector('#ktPlots .kt-plot[data-plot=\"0\"]'); return {pct:el.querySelector('.kt-pct').textContent, time:el.querySelector('.kt-time').textContent, off:Number(el.querySelector('.kt-ring-fg').getAttribute('stroke-dashoffset'))};})()");
      ok(/^\d+%$/.test(mid.pct) && parseInt(mid.pct, 10) >= 40 && parseInt(mid.pct, 10) <= 60, '성장 링 진행률 표시 ' + mid.pct);
      ok(/^00:1[3-6]$/.test(mid.time), '남은 시간 표시 ' + mid.time);
      ok(mid.off > 1 && mid.off < 95, '진행 링이 절반쯤 채워짐');
      /* 토스트가 하단 3버튼 바 위로 + keep-all */
      await pg.evaluate("ClawTown.game.toast('아직 자라는 중이에요 · 00:15')"); await pg.clock.runFor(40); await pg.waitForTimeout(320);
      const toastPos = await pg.evaluate("(()=>{const t=document.getElementById('toast'); const b=t.getBoundingClientRect(); const bar=document.querySelector('.kt-field-bar').getBoundingClientRect(); return {on:t.classList.contains('on'), bottom:b.bottom, barTop:bar.top, wb:getComputedStyle(t).wordBreak};})()");
      ok(toastPos.on && toastPos.bottom <= toastPos.barTop + 1, '텃밭 토스트가 하단 버튼 바 위에 뜬다 (' + Math.round(toastPos.bottom) + ' ≤ ' + Math.round(toastPos.barTop) + ')');
      eq(toastPos.wb, 'keep-all', '토스트 한글 줄바꿈 keep-all');
      await overflowCheck(pg, '텃밭 성장 중 390 KO');
      await shot(pg, 'a-field-growing.png');
      /* 16초 더 → 성숙 */
      await pg.clock.runFor(17000);
      eq(await pg.evaluate("[...document.querySelectorAll('#ktPlots .kt-plot')].map(b=>b.dataset.stage)"), ['mature', 'mature', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty'], '30초 뒤 성숙');
      ok(await pg.evaluate("document.querySelectorAll('#ktPlots .kt-ready-pill').length === 2 && document.querySelector('#ktPlots .kt-ready-pill').textContent.includes('수확')"), '다 자란 밭에 수확 pill');
      await shot(pg, 'a-field-ready.png');

      /* 씨앗 심기: 빈 밭이 7개 남아 있음 */
      await pg.click('#ktSeedBtn'); await pg.clock.runFor(60);
      ok(await pg.evaluate("document.getElementById('ktPickSheet').open") === true, '빈 밭 남았을 때 씨앗 심기 열림');
      await pg.evaluate("document.getElementById('ktPickSheet').close()");
      /* 수확 */
      await harvestUI(pg, 0);
      ok((await pg.evaluate("document.getElementById('toast').textContent")).includes('딸기 ×1 수확!'), '수확 토스트');
      await harvestUI(pg, 1);
      gs = await gameState(pg);
      ok(gs.kitchen.stock.strawberry === 1 && gs.kitchen.stock.milk === 1 && gs.kitchen.plots[0] === null && gs.kitchen.plots[1] === null && gs.kitchen.harvests === 2, '수확: 재고 딸기1·우유1 · 밭 비움');
      let sp = await stored(pg);
      ok(sp.kitchen.stock.strawberry === 1 && sp.kitchen.stock.milk === 1 && sp.coins === 16, '기기 저장에 재고·코인 반영');

      /* 재료 바구니 */
      await pg.click('#ktBasketBtn'); await pg.clock.runFor(80);
      ok(await pg.evaluate("document.getElementById('ktBasketSheet').open") === true, '재료 바구니 열림');
      const basket = await pg.evaluate("document.getElementById('ktBasketList').innerText");
      ok(basket.includes('딸기') && basket.includes('×1') && basket.includes('우유') && basket.includes('×1') && basket.split('×').length === 3, '바구니: 수확한 재료 2종 + 개수');
      ok(await pg.evaluate("document.querySelector('#ktBasketList .kt-basket-item img').getAttribute('src')") === 'assets/kitchen/crops/strawberry-harvest.webp', '바구니 실제 수확물 WebP 아이콘');
      await overflowCheck(pg, '재료 바구니 390 KO');
      await imagesLoaded(pg, '재료 바구니');
      await shot(pg, 'a-basket.png');
      await pg.click('[data-dismiss]', { strict: false }).catch(() => {});
      await pg.evaluate("document.getElementById('ktBasketSheet').close()"); await pg.clock.runFor(60);

      /* 왕실 정원 → 기존 마법의 정원 화면(데이터 초기화 없음) */
      await pg.click('#ktGardenBtn'); await pg.clock.runFor(260);
      ok((await state(pg)).screen === 'garden', '왕실 정원 → 기존 마법의 정원 화면');
      ok(await pg.evaluate("document.querySelectorAll('#gdGrid .gd-plot').length === 9"), '마법의 정원 9칸 그대로 동작');
      ok((await pg.evaluate("document.getElementById('toast').textContent")).includes('마법의 정원으로 이동해요'), '왕실 정원 이동 안내(기존 정원)');
      await gotoMenu(pg);
      /* 새 계정에서도 저장 유지 + 새로고침 */
      await pg.reload({ waitUntil: 'domcontentloaded' });
      await pg.waitForFunction("window.ClawTown && ClawTown.game && window.ClawKitchen");
      await pg.clock.runFor(300);
      if (await pg.$('#cloudModal.on')) await pg.click('#cloudClose');
      gs = await gameState(pg);
      ok(gs.kitchen.stock.strawberry === 1 && gs.kitchen.plots.length === 9 && gs.coins === 16, '새로고침 후 9칸 텃밭·재고 유지');
      await closePage(p);
    }

    /* ============================================================
       B) 요리하기 2열 보드 · 상세 · 부족 안내 → 텃밭 → 돌아오면 복원
       ============================================================ */
    {
      const p = await newPage({ profile: baseProfile({ coins: 100, kitchen: kitchen({ flour: 2 }) }), w: 390, h: 844, lang: 'ko' });
      const pg = p.pg;
      await gotoMenu(pg);
      ok(await pg.evaluate("document.querySelector('#screen-menu .kt-top-title').textContent") === '요리하기', '요리하기 제목만(부제 없음)');
      eq(await pg.evaluate("!!document.querySelector('#screen-menu .kt-top small, #screen-menu .kt-top p')"), false, '요리하기 머리 아래 부제 없음');
      eq(await pg.evaluate("document.getElementById('ktMenuCoins').textContent"), '100', '요리하기 코인 표시');
      eq(await pg.evaluate("document.querySelectorAll('#menuGrid .kt-dish-card').length"), 14, '메뉴 카드 14종');
      eq(await pg.evaluate("getComputedStyle(document.getElementById('menuGrid')).gridTemplateColumns.split(' ').length"), 2, '카드 2열 보드');
      ok(await pg.evaluate("document.getElementById('ktBuffPill').hidden === true"), '버프 없을 때 상단 pill 숨김');
      ok(await pg.evaluate("!document.querySelector('#menuGrid .kt-card-status') && !document.querySelector('#menuGrid .kt-dish-card .kt-ribbon')"), '예전 상태 배지·리본 없음(버프 없을 때)');
      /* 카드 구성 */
      const card = await pg.evaluate("(()=>{const c=document.querySelector('#menuGrid .kt-dish-card[data-dish=\"sandwich\"]'); return {img:c.querySelector('.kt-dish-img').getAttribute('src'), name:c.querySelector('.kt-dish-name').textContent, short:c.querySelector('.kt-dish-short').textContent, pips:[...c.querySelectorAll('.kt-ing-pip')].map(p=>({ok:p.classList.contains('is-ok'), badge:p.querySelector('.kt-pip-badge').textContent})), cost:c.querySelector('.kt-dish-cost b').textContent};})()");
      ok(card.img === 'assets/renewal-v2/sandwich.png' && card.name === '햄치즈 샌드위치' && card.short === '씨앗 유지 +10%p', '카드: 그림·이름·한 줄 효과');
      eq(card.pips.length, 4, '카드: 재료 4개 스프라이트');
      ok(card.pips[0].ok && card.pips[0].badge === '✓' && !card.pips[1].ok && card.pips[1].badge === '0/1' && !card.pips[3].ok && card.pips[3].badge === '0/1', '카드: 충분 ✓ · 부족 0/1 배지');
      eq(card.cost, '20', '카드: 코인 가격');
      await imagesLoaded(pg, '요리하기 보드');
      await overflowCheck(pg, '요리하기 390 KO');
      await shot(pg, 'b-menu-390.png');

      /* 상세 — 샌드위치 부족 3종 */
      await openDish(pg, 'sandwich');
      ok(await pg.evaluate("!!document.querySelector('.kt-detail[data-dish=\"sandwich\"]')"), '요리 상세 열림');
      ok(await pg.evaluate("document.getElementById('ktStartBtn').disabled === true"), '재료 부족 → 조리 시작 비활성');
      eq(await pg.evaluate("document.querySelectorAll('.kt-detail .kt-ing-row.is-short').length"), 3, '4재료 중 3개 부족');
      const detailTxt = await pg.evaluate("document.querySelector('.kt-detail').innerText");
      ok(detailTxt.includes('씨앗 미소모 확률 +10%p') && detailTxt.includes('15분') && detailTxt.includes('보유 2 / 필요 1') && detailTxt.includes('보유 0 / 필요 1'), '상세: 전체 효과·15분·보유/필요');
      ok(detailTxt.includes('재료가 부족해요') && detailTxt.includes('요리를 완성하면 15분 동안 효과가 적용돼요'), '상세: 부족 사유·버프 안내');
      const shortTxt = await pg.evaluate("document.getElementById('ktShortBox').innerText");
      ok(shortTxt.includes('양상추는 내 텃밭에서 수확해요'), '부족 안내: 양상추는 내 텃밭에서 수확해요');
      ok(shortTxt.includes('고기버섯에서 고기를 수확해요') && shortTxt.includes('치즈튤립에서 치즈를 수확해요'), '부족 안내: 작물→재료(중복 없음)');
      ok(!/양상추\s*\/\s*양상추|양상추 작물에서/.test(detailTxt), '부족 안내 문구 중복 없음');
      ok(await pg.evaluate("!!document.getElementById('ktGardenGo') && document.getElementById('ktGardenGo').textContent") === '내 텃밭 가기', '내 텃밭 가기 버튼');
      await overflowCheck(pg, '상세 부족 390 KO');
      await imagesLoaded(pg, '상세 부족');
      await shot(pg, 'b-detail-shortage.png');
      /* 텃밭 이동 → 복원 */
      await pg.click('#ktGardenGo'); await pg.clock.runFor(220);
      ok((await state(pg)).screen === 'field' && (await state(pg)).returnDish === 'sandwich', '텃밭 이동 + 복원할 메뉴 기억');
      ok(await pg.evaluate("document.getElementById('modal').classList.contains('on')") === false, '이동 시 모달 닫힘');
      eq(await pg.evaluate("document.getElementById('ktBack').textContent"), '← 요리로 돌아가기', '복귀 버튼 문구');
      await pg.click('#ktPlots .kt-plot[data-plot="4"]'); await pg.clock.runFor(80);
      ok(await pg.evaluate("document.querySelectorAll('#ktPickList .kt-pick-row').length === 17 && !!document.querySelector('#ktPickList .kt-pick-row.is-short[data-crop=\"lettuce\"]')"), '텃밭 선택창: 추천 17종·부족 양상추 강조');
      await pg.click('#ktPickList .kt-pick-row[data-crop="lettuce"]'); await pg.clock.runFor(100);
      ok(await pg.evaluate("document.getElementById('ktPickSheet').open") === false, '파종 후 선택창 닫힘');
      await pg.clock.runFor(31000);
      await harvestUI(pg, 4);
      ok((await gameState(pg)).kitchen.stock.lettuce === 1, '양상추 수확');
      await pg.click('#ktBack'); await pg.clock.runFor(240);
      ok((await state(pg)).screen === 'menu', '복귀 → 요리하기');
      ok(await pg.evaluate("!!document.querySelector('.kt-detail[data-dish=\"sandwich\"]') && document.getElementById('modal').classList.contains('on')"), '돌아오면 샌드위치 상세 복원');
      const lettuceRow = await pg.evaluate("document.querySelector('.kt-ing-row[data-ing=\"lettuce\"]').innerText");
      ok(lettuceRow.includes('보유 1 / 필요 1') && !(await pg.evaluate("document.querySelector('.kt-ing-row[data-ing=\"lettuce\"]').classList.contains('is-short')")), '양상추 1/1 충족(부족 표시 해제)');
      ok(await pg.evaluate("!document.querySelector('#ktShortBox .kt-short-line[data-ing=\"lettuce\"]') && document.querySelectorAll('#ktShortBox .kt-short-line').length === 2"), '부족 안내에서 양상추 빠짐(2종 남음)');
      ok(await pg.evaluate("document.getElementById('ktStartBtn').disabled === true"), '다른 재료 부족 → 비활성 유지');
      await pg.click('#ktDetailClose'); await pg.clock.runFor(260);
      ok(await pg.evaluate("document.getElementById('modal').classList.contains('on')") === false, '상세 닫기');
      ok((await state(pg)).screen === 'menu', '닫기 후 메뉴 유지');
      await pg.click('#screen-menu .kt-back'); await pg.clock.runFor(140);
      ok((await state(pg)).screen === 'diner', '요리하기 뒤로가기 → 식당 입구');
      await closePage(p);
    }

    /* ============================================================
       C1) 붓기(덜 붓기·딱 맞춤·넘침) → 섞기(원 드래그·방향 전환·버튼) → 완성 카드
       ============================================================ */
    {
      const stock = allIngredientStock(2);
      const p = await newPage({ profile: baseProfile({ coins: 200, kitchen: kitchen(stock) }), w: 390, h: 844, lang: 'ko' });
      const pg = p.pg;

      /* --- 붓기: 넘침 → 닦고 같은 단계 재시도 --- */
      await gotoMenu(pg); await openDish(pg, 'lemonade'); await startCook(pg);
      ok((await state(pg)).screen === 'cook' && (await state(pg)).cook.step === 'pour', '레몬에이드 조리 시작 → 붓기');
      ok(await pg.evaluate("getComputedStyle(document.querySelector('.game-hud')).display === 'none' && getComputedStyle(document.querySelector('.game-dock')).display === 'none'"), '조리 화면 전체 화면(HUD·독 숨김)');
      ok(await pg.evaluate("document.getElementById('ktEngine').dataset.engine === 'pour' && document.getElementById('ktEngine').dataset.liquid === 'syrup'"), '붓기 엔진 · 시럽');
      ok(await pg.evaluate("document.querySelector('#ktPitcher img').getAttribute('src')") === 'assets/kitchen/tools/pitcher-water.webp', '시럽은 연두 주전자(pitcher-water)');
      ok(await pg.evaluate("document.querySelector('.kt-cup-art').getAttribute('src')") === 'assets/kitchen/tools/measuring-cup.webp', '측정컵 도구 그림');
      eq(await pg.evaluate("[...document.querySelectorAll('.kt-tick-txt')].map(t=>t.textContent)"), ['50', '100', '150', '200', '250', '300'], 'ml 눈금 50~300 (50 간격, 1·2·3·8 아님)');
      ok(await pg.evaluate("Number(document.getElementById('ktTargetBand').getAttribute('y')) > 0 && !!document.querySelector('.kt-target-band')"), '노란 점선 목표 구간');
      ok((await pg.evaluate("document.getElementById('ktAltLabel').textContent")).includes('꾹 눌러 붓기'), '꾹 눌러 붓기 버튼');
      await overflowCheck(pg, '붓기 390 KO');
      await shot(pg, 'c-pour-start.png');
      /* 덜 붓기(약 65ml) */
      await pg.evaluate("document.getElementById('ktAlt').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:3}))");
      await pg.clock.runFor(1100);
      await pg.evaluate("document.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:3}))");
      await pg.clock.runFor(60);
      let eng = (await cookState(pg)).engine;
      ok(eng.ml >= 50 && eng.ml < 180 && eng.pouring === false && eng.locked === false && eng.done === false, '덜 부음(' + eng.ml + 'ml) → 같은 단계 유지');
      ok((await pg.evaluate("document.getElementById('ktHint').textContent")).includes('조금 더 부어요'), '덜 부으면 더 붓기 안내');
      /* 넘침: 230ml 이상 붓고 놓기 → 닦고 같은 단계 */
      await pg.evaluate("document.getElementById('ktAlt').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:4}))");
      for (let i = 0; i < 80; i++) { await pg.clock.runFor(70); const ml = await pg.evaluate("Number(document.getElementById('ktEngine').dataset.ml)"); if (ml >= 232) break; }
      await pg.evaluate("document.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:4}))");
      await pg.clock.runFor(60);
      ok((await cookState(pg)).engine.locked === true && await pg.evaluate("document.getElementById('ktEngine').classList.contains('is-over')"), '넘침 → 닦기 잠금');
      ok((await pg.evaluate("document.getElementById('ktHint').textContent")).includes('조금 넘쳤어요'), '넘침 안내');
      await pg.clock.runFor(700);
      eng = (await cookState(pg)).engine;
      ok(eng.ml === 0 && eng.locked === false && !(await pg.evaluate("document.getElementById('ktEngine').classList.contains('is-over')")), '넘침 뒤 0ml로 닦고 같은 단계 재시도(벌점 없음)');
      /* 딱 맞게: 180~220 구간에서 손 떼기 */
      await holdPourToTarget(pg, 5); await pg.clock.runFor(70);
      ok((await cookState(pg)).engine.locked === true && (await pg.evaluate("document.getElementById('ktHint').textContent")).includes('딱 맞았어요'), '목표 구간에서 손 뗌 → 성공');
      await pg.clock.runFor(520); await shot(pg, 'c-pour-perfect.png');
      await pg.clock.runFor(700);
      let cs = await cookState(pg);
      ok(cs.stepIndex === 1 && cs.step === 'stir', '붓기 완료 → 섞기 단계');
      ok(await pg.evaluate("document.querySelectorAll('#ktCookDots i.is-on').length === 1 && document.querySelectorAll('#ktCookDots i.is-cur').length === 1"), '단계 점: 1완료·2현재');
      ok((await pg.evaluate("document.querySelector('#ktPill') ? 1 : document.querySelector('.kt-cook-pill').innerText")).includes('레몬에이드') && (await pg.evaluate("document.querySelector('.kt-cook-pill').innerText")).includes('섞기'), '조리 상단 pill: 레몬에이드 · 섞기');

      /* --- 섞기: 원 드래그 --- */
      await imagesLoaded(pg, '섞기 화면');
      await overflowCheck(pg, '섞기 390 KO');
      await shot(pg, 'c-stir-start.png');
      const sb = await pg.locator('#ktStirStage').boundingBox();
      const cx = sb.x + sb.width / 2, cy = sb.y + sb.height / 2, rr = sb.width * 0.42;
      await pg.mouse.move(cx, cy - rr); await pg.mouse.down();
      for (let a = 0; a <= 120; a += 12) {
        const rad = (a - 90) * Math.PI / 180;
        await pg.mouse.move(cx + rr * Math.cos(rad), cy + rr * Math.sin(rad));
      }
      let st = await cookState(pg);
      ok(st.engine.turns >= 1 && st.step === 'stir', '원 드래그 → 섞기 진행 ' + st.engine.turns + '/4');
      const turnsAfterCW = st.engine.turns, accAfterCW = st.engine.acc;
      /* 방향을 바꿔 되돌려도 진행도가 줄지 않는다(살짝 흔들림만) */
      for (let a = 120; a >= 60; a -= 12) {
        const rad = (a - 90) * Math.PI / 180;
        await pg.mouse.move(cx + rr * Math.cos(rad), cy + rr * Math.sin(rad));
      }
      await pg.mouse.up(); await pg.clock.runFor(40);
      st = await cookState(pg);
      ok(st.engine.turns === turnsAfterCW && st.engine.acc >= accAfterCW, '방향 전환: 진행도 유지(벌점 없음)');
      ok((await pg.evaluate("document.getElementById('ktHint').textContent")).includes('방향은 상관없어요'), '방향 전환 안내 문구');
      ok((await pg.evaluate("document.getElementById('ktAltLabel').textContent")).includes('젓기 ('), '젓기 버튼에 진행 수');
      /* 나머지는 버튼으로 */
      for (let i = 0; i < 4; i++) {
        const c0 = await cookState(pg);
        if (!c0 || c0.phase !== 'step' || c0.step !== 'stir' || !c0.engine.done) {
          if (c0 && c0.engine && c0.engine.turns < 4) { await pg.click('#ktAlt'); await pg.clock.runFor(90); }
        }
      }
      await pg.clock.runFor(1300);
      cs = await cookState(pg);
      ok(cs && cs.phase === 'final', '섞기 완료 → 완성 확인');
      ok(await pg.evaluate("document.getElementById('ktFinalCard') && document.getElementById('ktEatBtn').textContent") === '완성해서 먹기', '완성해서 먹기 버튼');
      ok((await pg.evaluate("document.getElementById('ktFinalNotice').textContent")).includes('요리를 완성하면 15분 동안 효과가 적용돼요'), '첫 식사 버프 안내');
      ok((await gameState(pg)).coins === 200, '완성 확인 단계에서는 아직 결제 전');
      await overflowCheck(pg, '완성 확인 390 KO');
      await shot(pg, 'c-final.png');
      /* 완성해서 먹기 — 한 번만 결제 */
      await pg.click('#ktEatBtn'); await pg.clock.runFor(220);
      ok((await cookState(pg)).phase === 'done', '완성·버프 시작');
      let gs = await gameState(pg);
      ok(gs.coins === 185 && gs.coinsSpent === 15 && gs.foodBuff && gs.foodBuff.id === 'lemonade' && gs.foodBuff.effect === 'growth' && gs.foodBuff.value === 20 && gs.foodBuff.expiresAt - gs.foodBuff.startedAt === 900000, '레몬에이드 완성: 15코인 결제 · 정원 성장 +20% 버프 15분');
      ok(gs.kitchen.stock.lemon === 1 && gs.kitchen.stock.sugar === 1, '재료 1개씩 소모(2→1)');
      const doneTxt = await pg.evaluate("document.getElementById('ktDoneCard').innerText");
      ok(doneTxt.includes('레몬에이드') && doneTxt.includes('정원 성장 속도 +20%') && doneTxt.includes('15:00') && doneTxt.includes('-15 코인') && doneTxt.includes('남은 코인 185'), '완성 카드: 요리·효과·15:00·코인');
      ok(await pg.evaluate("document.querySelectorAll('#ktDoneCard img').length === 1"), '완성 카드: 그림 1장만(중복 없음)');
      ok((doneTxt.match(/레몬에이드/g) || []).length === 1 && !doneTxt.includes('완성!'), '완성 카드: 이름·제목 중복 없음');
      await overflowCheck(pg, '완성 카드 390 KO');
      await imagesLoaded(pg, '완성 카드');
      await shot(pg, 'c-done.png');
      await pg.clock.runFor(1100);
      ok(await pg.evaluate("['14:59','14:58'].includes(document.getElementById('ktDoneTime').textContent)"), '완성 카드 남은 시간이 줄어든다');
      await pg.click('#ktDoneOk'); await pg.clock.runFor(260);
      ok((await state(pg)).screen === 'menu' && (await state(pg)).cook === null, '확인 → 요리하기 복귀');
      ok(await pg.evaluate("document.getElementById('ktBuffPill').hidden === false && document.getElementById('ktBuffPill').innerText.includes('정원 성장 속도 +20%')"), '메뉴 상단 현재 버프 pill');
      ok(await pg.evaluate("document.querySelectorAll('#menuGrid .kt-dish-card.is-active').length === 1 && document.querySelector('#menuGrid .kt-dish-card.is-active').dataset.dish === 'lemonade' && document.querySelector('#menuGrid .kt-dish-card.is-active .kt-ribbon').textContent === '적용 중'"), '적용 중 카드 강조 + 리본');
      await overflowCheck(pg, '메뉴 버프 390 KO');
      await shot(pg, 'c-menu-buff.png');
      await closePage(p);
    }

    /* ============================================================
       C2) 썰기(스와이프 3번 + 버튼) → 토핑(2×2 · 틀린 재료 · 쌓기)
       ============================================================ */
    {
      const stock = allIngredientStock(2);
      const p = await newPage({ profile: baseProfile({ coins: 200, kitchen: kitchen(stock) }), w: 390, h: 844, lang: 'ko' });
      const pg = p.pg;
      await gotoMenu(pg); await openDish(pg, 'sandwich'); await startCook(pg);
      ok((await cookState(pg)).step === 'chop', '샌드위치: 썰기 시작');
      ok(await pg.evaluate("document.querySelector('.kt-board-art').getAttribute('src') === 'assets/kitchen/tools/cutting-board.webp' && document.querySelector('.kt-knife-art').getAttribute('src') === 'assets/kitchen/tools/kitchen-knife.webp'"), '도마·과도 도구 그림');
      ok(await pg.evaluate("document.querySelector('#ktChopItem .kt-half-l') && document.getElementById('ktChopItem').dataset.ing === 'lettuce'"), '도마 위 재료 = 양상추');
      ok((await pg.evaluate("document.getElementById('ktAltLabel').textContent")) === '썰기 (0/3)', '썰기 버튼 0/3');
      await overflowCheck(pg, '썰기 390 KO');
      await shot(pg, 'c-chop-start.png');
      /* 위→아래 스와이프 1번 */
      const cb = await pg.locator('#ktChopStage').boundingBox();
      await pg.mouse.move(cb.x + cb.width * 0.45, cb.y + cb.height * 0.25);
      await pg.mouse.down();
      await pg.mouse.move(cb.x + cb.width * 0.45, cb.y + cb.height * 0.45, { steps: 4 });
      await pg.mouse.move(cb.x + cb.width * 0.45, cb.y + cb.height * 0.8, { steps: 6 });
      await pg.mouse.up();
      await pg.clock.runFor(60);
      let st = await cookState(pg);
      ok(st.engine.cuts === 0 && st.engine.busy === true, '스와이프 → 썰기 진행 중');
      await shot(pg, 'c-chop-cut.png');
      await pg.clock.runFor(380);
      st = await cookState(pg);
      ok(st.engine.cuts === 1 && (await pg.evaluate("document.querySelectorAll('#ktChopPile .kt-slice').length")) === 1, '썰기 1/3: 조각이 옆에 쌓임');
      ok((await pg.evaluate("document.getElementById('ktAltLabel').textContent")) === '썰기 (1/3)', '썰기 버튼 1/3');
      /* 나머지 2번은 버튼 */
      await pg.click('#ktAlt'); await pg.clock.runFor(390);
      ok((await cookState(pg)).engine.cuts === 2, '버튼 썰기 2/3');
      await pg.click('#ktAlt'); await pg.clock.runFor(430);
      ok((await pg.evaluate("document.querySelectorAll('#ktChopPile .kt-slice').length")) === 3 && (await cookState(pg)).engine.done === true, '썰기 3/3 완료 · 조각 3개');
      await pg.clock.runFor(1400);
      st = await cookState(pg);
      ok(st.stepIndex === 1 && st.step === 'topping', '썰기 완료 → 토핑 단계');
      /* 토핑 */
      await shot(pg, 'c-topping-start.png');
      eq(await pg.evaluate("document.querySelectorAll('#ktTray .kt-tray-btn').length"), 4, '토핑 트레이 4종');
      eq(await pg.evaluate("getComputedStyle(document.getElementById('ktTray')).gridTemplateColumns.split(' ').length"), 2, '토핑 트레이 2×2 (3+1 고아 없음)');
      ok(await pg.evaluate("document.querySelectorAll('#ktStack .kt-tlayer').length === 0 && !!document.querySelector('#ktStack .kt-tstack-base')"), '처음엔 바닥(base)만 — 완성 요리 미리 보여주지 않음');
      ok(await pg.evaluate("document.getElementById('ktSlotGhost').getAttribute('src') === 'assets/kitchen/crops/fluffy-wheat-harvest.webp' && !document.getElementById('ktSlot').classList.contains('is-hidden')"), '다음 목표 점선 틀 + 재료 힌트');
      ok(await pg.evaluate("document.getElementById('ktSlot').innerText.includes('↓')"), '아래로 향하는 스파클 화살표');
      /* 틀린 재료 → 흔들림만 */
      await pg.click('#ktTray .kt-tray-btn[data-ing="cheese"]'); await pg.clock.runFor(60);
      ok((await cookState(pg)).engine.placed.length === 0 && await pg.evaluate("document.querySelector('#ktTray .kt-tray-btn[data-ing=\"cheese\"]').classList.contains('is-wrong')"), '틀린 재료 → 흔들림·진행 없음');
      ok((await pg.evaluate("document.getElementById('ktHint').textContent")).includes('다른 재료예요'), '틀린 재료 안내');
      await pg.clock.runFor(400);
      ok(await pg.evaluate("document.querySelector('#ktTray .kt-tray-btn[data-ing=\"cheese\"]').classList.contains('is-wrong') === false"), '틀린 재료 흔들림 끝나고 재시도 가능');
      for (const ing of ['flour', 'meat', 'cheese', 'lettuce']) {
        await pg.click(`#ktTray .kt-tray-btn[data-ing="${ing}"]`); await pg.clock.runFor(330);
      }
      const layers = await pg.evaluate("[...document.querySelectorAll('#ktStack .kt-tlayer')].map(i=>i.getAttribute('src'))");
      eq(layers, ['assets/kitchen/crops/fluffy-wheat-harvest.webp', 'assets/kitchen/crops/steak-mushroom-harvest.webp', 'assets/kitchen/crops/cheese-tulip-harvest.webp', 'assets/kitchen/crops/lettuce-harvest.webp'], '토핑 레이어가 순서대로 실제로 쌓임(4층)');
      ok(await pg.evaluate("document.querySelectorAll('#ktTray .kt-tray-btn.is-done').length === 4 && document.getElementById('ktSlot').classList.contains('is-hidden')"), '다 올리면 트레이 ✓·목표 틀 숨김');
      const layerBottom = await pg.evaluate("[...document.querySelectorAll('#ktStack .kt-tlayer')].map(i=>parseFloat(i.style.getPropertyValue('--layer-i')))");
      eq(layerBottom, [0, 1, 2, 3], '레이어 높낮이 순서');
      await overflowCheck(pg, '토핑 390 KO');
      await shot(pg, 'c-topping-done.png');
      await pg.clock.runFor(1400);
      ok((await cookState(pg)).phase === 'final', '토핑 완료 → 완성 확인');
      /* 그만두기 → 세션 취소·코인 그대로 */
      await pg.click('#ktCancel'); await pg.clock.runFor(240);
      ok((await state(pg)).screen === 'menu' && (await state(pg)).cook === null && (await gameState(pg)).coins === 200, '그만두기 → 요리하기 · 결제 없음');
      ok((await pg.evaluate("document.getElementById('toast').textContent")).includes('조리를 그만뒀어요'), '그만두기 토스트');
      await closePage(p);
    }

    /* ============================================================
       C3) 토핑(2개 균형) → 굽기(구간 밖 실패 · 팬 위로 튕기기 · 공중제비)
       ============================================================ */
    {
      const stock = allIngredientStock(2);
      const p = await newPage({ profile: baseProfile({ coins: 200, kitchen: kitchen(stock) }), w: 390, h: 844, lang: 'ko' });
      const pg = p.pg;
      await gotoMenu(pg); await openDish(pg, 'toast'); await startCook(pg);
      ok((await cookState(pg)).step === 'topping', '버터 토스트: 토핑 시작');
      eq(await pg.evaluate("document.querySelectorAll('#ktTray .kt-tray-btn').length"), 2, '토핑 2종');
      ok(await pg.evaluate("document.getElementById('ktTray').classList.contains('kt-tray-2') && getComputedStyle(document.getElementById('ktTray')).gridTemplateColumns.split(' ').length === 2"), '2종 트레이 균형 2칸');
      await pg.click('#ktTray .kt-tray-btn[data-ing="flour"]'); await pg.clock.runFor(330);
      await pg.click('#ktTray .kt-tray-btn[data-ing="butter"]'); await pg.clock.runFor(1400);
      let st = await cookState(pg);
      ok(st.stepIndex === 1 && st.step === 'flip', '토핑 2개 완료 → 굽기');
      ok(await pg.evaluate("!!document.querySelector('.kt-gauge path.kt-gauge-zone') && !!document.getElementById('ktGaugeMarker')"), '굽기: 곡선 타이밍 게이지 + 스패출러 표시');
      ok(await pg.evaluate("document.querySelector('.kt-burner-art').getAttribute('src').includes('burner-base.webp') && document.querySelector('.kt-pan-art').getAttribute('src').includes('skillet-pan.webp')"), '버너 위 스킬렛팬 도구 그림');
      ok(await pg.evaluate("document.querySelector('#ktPanFood').getAttribute('src')") === 'assets/renewal-v2/toast.png', '팬 안에 음식 그림');
      ok((await pg.evaluate("document.getElementById('ktAltLabel').textContent")) === '뒤집기!', '뒤집기! 버튼');
      /* 구간 밖에서 실패 → 같은 단계 유지 (시계를 잠가 표시를 구간 밖 시작점에 고정) */
      const flipPauseAt = await pg.evaluate('Date.now()');
      await pg.clock.pauseAt(flipPauseAt + 80);   /* evaluate 와 pauseAt 사이에 시계가 흐르므로 여유분 */
      ok((await cookState(pg)).engine.inZone === false && (await pg.evaluate("document.getElementById('ktEngine').dataset.inZone")) === '0', '굽기 시작: 표시가 노란 구간 밖(시작점)');
      await pg.click('#ktAlt'); await pg.clock.runFor(40);
      ok((await cookState(pg)).step === 'flip' && (await cookState(pg)).engine.flying === false && (await cookState(pg)).engine.done === false, '구간 밖 뒤집기 → 실패·같은 단계 유지');
      ok((await pg.evaluate("document.getElementById('ktHint').textContent")).includes('타이밍을 다시 맞춰요'), '구간 밖 안내');
      ok(await pg.evaluate("document.getElementById('ktPanWrap').classList.contains('is-shake')"), '팬이 살짝 흔들림');
      await pg.clock.resume();
      await pg.clock.runFor(500);
      await overflowCheck(pg, '굽기 390 KO');
      await imagesLoaded(pg, '굽기');
      await shot(pg, 'c-flip-aim.png');
      /* 노란 구간에서 팬을 위로 쓱 튕기기 */
      await waitFlipInZone(pg, true);
      const fb = await pg.locator('#ktFlipStage').boundingBox();
      const fx = fb.x + fb.width * 0.5, fy = fb.y + fb.height * 0.62;
      await pg.mouse.move(fx, fy); await pg.mouse.down();
      await pg.mouse.move(fx, fy - 14, { steps: 2 });
      await pg.mouse.move(fx, fy - 46, { steps: 4 });
      await pg.mouse.up();
      await pg.clock.runFor(30);
      st = await cookState(pg);
      ok(st.engine.flying === true && (await pg.evaluate("document.getElementById('ktEngine').dataset.state")) === 'flying', '팬을 위로 튕기기 → 날아오름(flying)');
      ok(await pg.evaluate("document.getElementById('ktPanFoodClip').classList.contains('is-flying') && document.getElementById('ktPanWrap').classList.contains('is-tossing')"), '음식 공중제비 + 팬 들썩임 클래스');
      await overflowCheck(pg, '굽기 비행 390 KO');
      await shot(pg, 'c-flip-flying.png');
      await pg.clock.runFor(950);
      ok((await cookState(pg)).engine.done === true && await pg.evaluate("document.getElementById('ktPanFoodClip').classList.contains('is-cooked') && document.getElementById('ktEngine').dataset.state === 'done'"), '착지 → 구운 면 표시(done)');
      await shot(pg, 'c-flip-landed.png');
      await pg.clock.runFor(1300);
      ok((await cookState(pg)).phase === 'final', '굽기 완료 → 완성 확인');
      await pg.click('#ktCancel'); await pg.clock.runFor(240);
      ok((await state(pg)).screen === 'menu', '취소 → 요리하기');
      await closePage(p);
    }

    /* ============================================================
       C4) 크림스튜 3단계(썰기 → 붓기(생크림) → 섞기) · 3단계 점 · 원 드래그 완주
       + C5) 레몬에이드=연두 주전자 / 팬케이크=젖소 주전자(반죽)
       ============================================================ */
    {
      const stock = allIngredientStock(2);
      const p = await newPage({ profile: baseProfile({ coins: 200, kitchen: kitchen(stock) }), w: 390, h: 844, lang: 'ko' });
      const pg = p.pg;
      await gotoMenu(pg); await openDish(pg, 'stew'); await startCook(pg);
      ok((await cookState(pg)).stepCount === 3, '크림스튜만 3단계');
      eq(await pg.evaluate("document.querySelectorAll('#ktCookDots i').length"), 3, '단계 점 3개');
      ok(await pg.evaluate("document.querySelectorAll('#ktCookDots i.is-cur').length === 1 && document.querySelectorAll('#ktCookDots i.is-on').length === 0"), '첫 단계 점 활성');
      ok(await pg.evaluate("document.getElementById('ktChopItem').dataset.ing === 'potato'"), '스튜 썰기: 첫 재료 감자');
      await pg.click('#ktAlt'); await pg.clock.runFor(400);
      ok(await pg.evaluate("document.getElementById('ktChopItem').dataset.ing === 'carrot'"), '두 번째 썰기: 당근');
      await pg.click('#ktAlt'); await pg.clock.runFor(400);
      await pg.click('#ktAlt'); await pg.clock.runFor(1400);
      let cs = await cookState(pg);
      ok(cs.stepIndex === 1 && cs.step === 'pour' && cs.engine.targetMin === 180, '2단계: 붓기(생크림)');
      ok(await pg.evaluate("document.getElementById('ktEngine').dataset.liquid === 'cream' && document.querySelector('#ktCupLiquid').classList.contains('liq-cream')"), '생크림 액체');
      ok(await pg.evaluate("document.querySelector('#ktPitcher img').getAttribute('src') === 'assets/kitchen/tools/pitcher-milk.webp'"), '생크림 = 젖소 주전자(pitcher-milk)');
      await overflowCheck(pg, '스튜 붓기 390 KO');
      await shot(pg, 'c4-stew-pour.png');
      await holdPourToTarget(pg, 9); await pg.clock.runFor(1400);
      cs = await cookState(pg);
      ok(cs.stepIndex === 2 && cs.step === 'stir', '3단계: 섞기');
      ok(await pg.evaluate("document.querySelectorAll('#ktCookDots i.is-on').length === 2 && document.querySelectorAll('#ktCookDots i.is-cur').length === 1"), '단계 점 2완료·3현재');
      /* 한 바퀴 원 드래그로 완주 */
      const sb = await pg.locator('#ktStirStage').boundingBox();
      const cx = sb.x + sb.width / 2, cy = sb.y + sb.height / 2, rr = sb.width * 0.4;
      await pg.mouse.move(cx, cy - rr); await pg.mouse.down();
      for (let a = 0; a <= 400; a += 20) {
        const rad = (a - 90) * Math.PI / 180;
        await pg.mouse.move(cx + rr * Math.cos(rad), cy + rr * Math.sin(rad));
      }
      await pg.mouse.up(); await pg.clock.runFor(60);
      cs = await cookState(pg);
      ok(cs.engine.done === true && cs.engine.turns === 4, '원 드래그 한 바퀴+ → 섞기 4/4 완료');
      await pg.clock.runFor(1300);
      ok((await cookState(pg)).phase === 'final', '스튜 3단계 완주 → 완성 확인');
      await pg.click('#ktCancel'); await pg.clock.runFor(240);

      /* 팬케이크(붓기 반죽) = 젖소 주전자 */
      await openDish(pg, 'pancake'); await startCook(pg);
      ok(await pg.evaluate("document.getElementById('ktEngine').dataset.liquid === 'batter' && document.querySelector('#ktPitcher img').getAttribute('src') === 'assets/kitchen/tools/pitcher-milk.webp' && document.querySelector('#ktCupLiquid').classList.contains('liq-batter')"), '팬케이크 반죽 = 젖소 주전자(pitcher-milk)');
      await pg.click('#ktCookBack'); await pg.clock.runFor(240);
      ok((await state(pg)).screen === 'menu' && (await state(pg)).cook === null && (await gameState(pg)).coins === 200, '조리 화면 ← 뒤로가기 = 그만두기(결제 없음)·세션 취소');
      await closePage(p);
    }

    /* ============================================================
       D) 버프 갱신·교체·만료 · 충돌 · 저장 실패 · 연타 1회 결제 · 우회 차단
       ============================================================ */
    {
      const T0 = Date.now();
      const oldBuff = { id: 'strawberry-milk', effect: '01', value: 15, startedAt: T0 - 600000, expiresAt: T0 + 300000 };
      const p = await newPage({ profile: baseProfile({ coins: 200, foodBuff: oldBuff, kitchen: kitchen(allIngredientStock(2)) }), w: 390, h: 844, lang: 'ko' });
      const pg = p.pg;
      await gotoMenu(pg);
      ok(await pg.evaluate("document.getElementById('ktBuffPill').hidden === false && document.getElementById('ktBuffPill').innerText.includes('알바 보상 +15%')"), '메뉴 상단 버프 pill(효과)');
      ok(await pg.evaluate("document.querySelectorAll('#menuGrid .kt-dish-card.is-active .kt-ribbon').length === 1 && document.querySelector('#menuGrid .kt-dish-card.is-active').dataset.dish === 'strawberry-milk'"), '적용 중 요리 핑크 강조·리본');
      await shot(pg, 'd-menu-active.png');
      /* 같은 음식 상세 → 갱신 안내 */
      await openDish(pg, 'strawberry-milk');
      ok((await pg.evaluate("document.getElementById('ktDetailNotice').textContent")).includes('같은 요리를 적용 중이에요') && (await pg.evaluate("document.getElementById('ktDetailNotice').classList.contains('is-refresh')")), '같은 음식 상세: 갱신 안내');
      await pg.click('#ktDetailClose'); await pg.clock.runFor(240);
      /* 다른 음식 상세 → 교체 안내 */
      await openDish(pg, 'strawberry-milk'); await startCook(pg);
      /* 조리 중 기존 버프가 그대로 흐른다 */
      const b0 = (await gameState(pg)).foodBuff;
      await pg.clock.runFor(3000);
      ok((await gameState(pg)).foodBuff.startedAt === b0.startedAt && (await gameState(pg)).foodBuff.expiresAt === b0.expiresAt, '조리 중 기존 버프 유지·시간만 흐름');
      let cs = await cookToFinal(pg);
      ok(cs.phase === 'final', '갱신 시험: 완성 확인');
      ok((await pg.evaluate("document.getElementById('ktFinalNotice').textContent")).includes('누적되지 않고 15분으로 다시 채워져요') && (await pg.evaluate("document.getElementById('ktFinalNotice').classList.contains('is-refresh')")), '완성 확인 단계에 갱신 안내(누적 아님)');
      await shot(pg, 'd-final-refresh.png');
      const startedBefore = Date.now();
      await pg.click('#ktEatBtn'); await pg.clock.runFor(200);
      let gs = await gameState(pg);
      ok(gs.foodBuff.id === 'strawberry-milk' && gs.foodBuff.startedAt >= startedBefore && gs.foodBuff.expiresAt === gs.foodBuff.startedAt + 900000, '같은 음식 15분으로 갱신(남은 시간에 더하지 않음)');
      ok(gs.foodBuff.expiresAt < b0.expiresAt + 900000, '갱신은 누적이 아니다');
      await pg.click('#ktDoneOk'); await pg.clock.runFor(240);
      /* 다른 음식 = 교체 */
      await openDish(pg, 'lemonade');
      ok((await pg.evaluate("document.getElementById('ktDetailNotice').textContent")).includes('딸기우유 효과가 끝나고 레몬에이드 효과로 바뀌어요 · 15분'), '다른 음식 상세: 교체 안내');
      await pg.click('#ktStartBtn'); await pg.clock.runFor(160);
      cs = await cookToFinal(pg);
      ok(cs.phase === 'final', '교체 시험: 완성 확인');
      ok((await pg.evaluate("document.getElementById('ktFinalNotice').textContent")).includes('딸기우유 효과가 끝나고 레몬에이드 효과로 바뀌어요') && (await pg.evaluate("document.getElementById('ktFinalNotice').classList.contains('is-replace')")), '완성 확인 단계에 교체 안내');
      /* 연속 클릭 1회만 결제 */
      const cBefore = (await gameState(pg)).coins;
      await pg.evaluate("(()=>{const b=document.getElementById('ktEatBtn'); b.click(); b.click();})()");
      await pg.clock.runFor(160);
      gs = await gameState(pg);
      ok(gs.coins === cBefore - 15 && gs.foodBuff.id === 'lemonade' && gs.foodBuff.effect === 'growth' && gs.foodBuff.value === 20, '연속 클릭: 1회만 결제·교체');
      await pg.click('#ktDoneOk'); await pg.clock.runFor(240);
      /* 즉시 구매 우회 차단 */
      const bypassBefore = await gameState(pg);
      const buyRet = await pg.evaluate("ClawTown.game.buyMenu(ClawTown.game.foodById('lemonade'))");
      ok(buyRet === false && (await gameState(pg)).coins === bypassBefore.coins, 'buyMenu 우회 차단');
      ok(await pg.evaluate("!document.getElementById('buyTimedFood') && !document.querySelector('[id*=buyTimedFood]')"), 'buyTimedFood 버튼 없음');
      /* 만료: 짧은 버프로 바꿔 시간 경과 → pill 숨김·강조 해제 */
      await pg.evaluate("(()=>{const s=ClawTown.game.state; s.foodBuff={id:'lemonade',effect:'growth',value:20,startedAt:Date.now(),expiresAt:Date.now()+3000}; ClawTown.game.commitProfile(JSON.parse(JSON.stringify(s)));})()");
      await gotoMenu(pg); await pg.clock.runFor(100);
      ok(await pg.evaluate("document.querySelectorAll('#menuGrid .kt-dish-card.is-active').length === 1"), '만료 전 적용 중 카드');
      await pg.clock.runFor(4200);
      ok(await pg.evaluate("ClawTown.game.activeFood(Date.now()) === null && document.getElementById('ktBuffPill').hidden === true && document.querySelectorAll('#menuGrid .kt-dish-card.is-active').length === 0"), '만료 후 버프 pill 숨김·카드 강조 해제');
      /* 만료된 버프 → 새 버프 안내 */
      await openDish(pg, 'toast');
      ok((await pg.evaluate("document.getElementById('ktDetailNotice').textContent")).includes('요리를 완성하면 15분 동안 효과가 적용돼요') && !(await pg.evaluate("document.getElementById('ktDetailNotice').classList.contains('is-refresh')")), '만료 버프는 갱신 안내 없음');
      await pg.click('#ktDetailClose'); await pg.clock.runFor(220);
      await closePage(p);
    }
    {
      /* 저장 실패 · 다른 탭 충돌 */
      const p = await newPage({ profile: baseProfile({ coins: 200, kitchen: kitchen(allIngredientStock(2)) }), w: 390, h: 844, lang: 'ko' });
      const pg = p.pg;
      await gotoMenu(pg); await openDish(pg, 'strawberry-milk'); await startCook(pg);
      await cookToFinal(pg);
      ok((await cookState(pg)).phase === 'final', '저장 실패 시험: 완성 확인');
      const beforeFail = await gameState(pg);
      await pg.evaluate("window.__origSet = ClawTown.storage.set; ClawTown.storage.set = function(){ return false; };");
      await pg.click('#ktEatBtn'); await pg.clock.runFor(160);
      ok((await cookState(pg)).phase === 'save_failed' && await pg.evaluate("!!document.querySelector('.kt-error-card[data-code=\"save_failed\"]')"), '저장 실패 → 오류 카드');
      ok((await pg.evaluate("document.getElementById('ktErrMsg').textContent")).includes('비용은 빠져나가지 않았어요'), '저장 실패: 결제 안 됨 안내');
      const afterFail = await gameState(pg);
      ok(afterFail.coins === beforeFail.coins && JSON.stringify(afterFail.kitchen) === JSON.stringify(beforeFail.kitchen) && afterFail.foodBuff === null && JSON.stringify((await stored(pg)).foodBuff) === 'null', '저장 실패: 비용·재료·버프 없음');
      await pg.evaluate("ClawTown.storage.set = window.__origSet;");
      await pg.click('#ktErrClose'); await pg.clock.runFor(240);
      ok((await state(pg)).screen === 'menu' && (await state(pg)).cook === null, '오류 닫기 → 요리하기');

      /* 다른 탭 저장 충돌: 덮어쓰지 않고 새로고침 안내 */
      await openDish(pg, 'strawberry-milk'); await startCook(pg);
      await cookToFinal(pg);
      await pg.evaluate("(()=>{ const k='claw_town_orig_v1:profile'; const p=JSON.parse(localStorage.getItem(k)); p.coins += 7; p.kitchen.revision += 1; localStorage.setItem(k, JSON.stringify(p)); })()");
      const beforeConflict = await gameState(pg);
      await pg.click('#ktEatBtn'); await pg.clock.runFor(160);
      ok((await cookState(pg)).phase === 'conflict' && await pg.evaluate("!!document.querySelector('.kt-error-card[data-code=\"stale\"]') && !!document.getElementById('ktReloadBtn')"), '다른 탭 저장 충돌 감지');
      ok((await pg.evaluate("document.getElementById('ktErrMsg').textContent")).includes('새로고침'), '충돌: 새로고침 안내');
      const afterConflict = await gameState(pg);
      ok(afterConflict.coins === beforeConflict.coins && afterConflict.foodBuff === null && (await stored(pg)).coins === beforeConflict.coins + 7, '충돌: 이 탭이 덮어쓰지 않음·다른 탭 값 유지');
      await pg.click('#ktErrClose'); await pg.clock.runFor(240);
      await pg.reload({ waitUntil: 'domcontentloaded' });
      await pg.waitForFunction("window.ClawTown && ClawTown.game && window.ClawKitchen");
      await pg.clock.runFor(260);
      if (await pg.$('#cloudModal.on')) await pg.click('#cloudClose');
      ok((await gameState(pg)).coins === beforeConflict.coins + 7 && (await gameState(pg)).foodBuff === null, '새로고침하면 다른 탭 저장이 반영');
      await closePage(p);
    }

    /* ============================================================
       E) 320px · 390px · 한국어/영어 — 넘침·말줄임·영어 한글 누출·깨진 그림 없음
       ============================================================ */
    for (const cfg of [
      { w: 390, h: 844, lang: 'ko', tag: '390-ko' },
      { w: 320, h: 640, lang: 'ko', tag: '320-ko' },
      { w: 320, h: 640, lang: 'en', tag: '320-en' },
      { w: 390, h: 844, lang: 'en', tag: '390-en' }
    ]) {
      const p = await newPage({ profile: baseProfile({ coins: 120, kitchen: kitchen({ flour: 2, milk: 1, strawberry: 1, butter: 1, egg: 1, meat: 1, cheese: 1, lettuce: 1, apple: 1, potato: 1, carrot: 1, sugar: 1, lemon: 1 }) }), w: cfg.w, h: cfg.h, lang: cfg.lang });
      const pg = p.pg;
      await gotoField(pg);
      if (cfg.lang === 'en') { noHangul(await pg.evaluate("document.querySelector('#screen-field .kt-top').innerText"), '텃밭 머리 ' + cfg.tag); noHangul(await pg.evaluate("document.querySelector('.kt-field-bar').innerText"), '텃밭 하단 바 ' + cfg.tag); }
      await overflowCheck(pg, '텃밭 ' + cfg.tag);
      await imagesLoaded(pg, '텃밭 ' + cfg.tag);
      if (cfg.tag === '320-ko') await shot(pg, 'e-field-320-ko.png');
      await pg.click('#ktSeedBtn'); await pg.clock.runFor(70);
      if (cfg.lang === 'en') noHangul(await pg.evaluate("document.getElementById('ktPickSheet').innerText"), '작물 선택창 ' + cfg.tag);
      await overflowCheck(pg, '작물 선택 ' + cfg.tag);
      await pg.evaluate("document.getElementById('ktPickSheet').close()");
      await pg.click('#ktBasketBtn'); await pg.clock.runFor(70);
      if (cfg.lang === 'en') noHangul(await pg.evaluate("document.getElementById('ktBasketSheet').innerText"), '재료 바구니 ' + cfg.tag);
      await overflowCheck(pg, '재료 바구니 ' + cfg.tag);
      await pg.evaluate("document.getElementById('ktBasketSheet').close()");

      await gotoMenu(pg);
      const menuTxt = await pg.evaluate("document.getElementById('screen-menu').innerText");
      if (cfg.lang === 'en') noHangul(menuTxt, '메뉴 보드 ' + cfg.tag);
      await overflowCheck(pg, '메뉴 ' + cfg.tag);
      await imagesLoaded(pg, '메뉴 ' + cfg.tag);
      ok(await pg.evaluate("document.querySelectorAll('#menuGrid .kt-dish-card').length") === 14, '메뉴 14종 ' + cfg.tag);
      if (cfg.tag === '320-en') await shot(pg, 'e-menu-320-en.png');
      if (cfg.tag === '320-ko') await shot(pg, 'e-menu-320-ko.png');

      await openDish(pg, 'sandwich');
      const detailTxt = await pg.evaluate("document.querySelector('.kt-detail').innerText");
      if (cfg.lang === 'en') noHangul(detailTxt, '상세 ' + cfg.tag);
      await overflowCheck(pg, '상세 ' + cfg.tag);
      await imagesLoaded(pg, '상세 ' + cfg.tag);
      await pg.click('#ktDetailClose'); await pg.clock.runFor(240);

      /* 토핑 2×2 화면(샌드위치) 320 EN·KO */
      await openDish(pg, 'sandwich'); await startCook(pg);
      if (cfg.tag === '320-en' || cfg.tag === '320-ko') {
        await overflowCheck(pg, '썰기 ' + cfg.tag);
        if (cfg.lang === 'en') noHangul(await pg.evaluate("document.querySelector('#screen-cook').innerText"), '썰기 ' + cfg.tag);
        for (let i = 0; i < 3; i++) { await pg.click('#ktAlt'); await pg.clock.runFor(400); }
        await pg.clock.runFor(1400);
        if (cfg.lang === 'en') noHangul(await pg.evaluate("document.querySelector('#screen-cook').innerText"), '토핑 ' + cfg.tag);
        await overflowCheck(pg, '토핑 ' + cfg.tag);
        await imagesLoaded(pg, '토핑 ' + cfg.tag);
        await shot(pg, cfg.tag === '320-en' ? 'e-topping-320-en.png' : 'e-topping-320-ko.png');
      }
      await pg.evaluate("ClawKitchen.cancel()"); await pg.clock.runFor(240);
      ok((await state(pg)).screen === 'menu', '취소 후 메뉴 ' + cfg.tag);

      /* 붓기·굽기 320 EN 넘침 */
      if (cfg.tag === '320-en' || cfg.tag === '320-ko') {
        await openDish(pg, 'pancake'); await startCook(pg);
        if (cfg.lang === 'en') noHangul(await pg.evaluate("document.querySelector('#screen-cook').innerText"), '붓기 ' + cfg.tag);
        await overflowCheck(pg, '붓기 ' + cfg.tag);
        await holdPourToTarget(pg); await pg.clock.runFor(1500);
        if (cfg.lang === 'en') noHangul(await pg.evaluate("document.querySelector('#screen-cook').innerText"), '굽기 ' + cfg.tag);
        await overflowCheck(pg, '굽기 ' + cfg.tag);
        await imagesLoaded(pg, '굽기 ' + cfg.tag);
        await pg.evaluate("ClawKitchen.cancel()"); await pg.clock.runFor(240);
      }
      if (cfg.lang === 'en') {
        /* 영어 — 붓기 → 섞기 → 완성 확인 → 완성 카드까지 한글 누출 0 */
        await openDish(pg, 'strawberry-milk'); await startCook(pg);
        if (cfg.tag === '320-en') noHangul(await pg.evaluate("document.querySelector('#screen-cook').innerText"), '붓기(en) ' + cfg.tag);
        await cookToFinal(pg);
        ok((await cookState(pg)).phase === 'final', '완성 확인(en) ' + cfg.tag);
        noHangul(await pg.evaluate("document.querySelector('#screen-cook').innerText"), '완성 확인 ' + cfg.tag);
        await overflowCheck(pg, '완성 확인(en) ' + cfg.tag);
        await pg.click('#ktEatBtn'); await pg.clock.runFor(240);
        ok((await cookState(pg)).phase === 'done', '완성 카드(en) ' + cfg.tag);
        noHangul(await pg.evaluate("document.getElementById('ktDoneCard').innerText"), '완성 카드 ' + cfg.tag);
        await overflowCheck(pg, '완성 카드(en) ' + cfg.tag);
        await imagesLoaded(pg, '완성 카드(en) ' + cfg.tag);
        await pg.click('#ktDoneOk'); await pg.clock.runFor(240);
        ok((await state(pg)).screen === 'menu', '완성 뒤 메뉴(en) ' + cfg.tag);
      }
      await closePage(p);
    }

    /* ============================================================
       F) 주방 알바 3종 회귀 + 토스트가 독 위
       ============================================================ */
    {
      const p = await newPage({ profile: baseProfile({ coins: 20 }), w: 390, h: 844, lang: 'ko' });
      const pg = p.pg;
      await pg.evaluate("ClawTown.game.showScreen('diner')"); await pg.clock.runFor(100);
      await pg.click('#screen-diner .choice[data-go=work]'); await pg.clock.runFor(160);
      ok((await state(pg)).screen === 'work', '주방 알바 화면');
      const alba = await pg.evaluate("[...document.querySelectorAll('#albaList .alba-card')].map(b=>b.dataset.alba+':'+b.innerText.replace(/\\n/g,'|'))");
      ok(alba.length === 3, '알바 3종 카드');
      ok(alba.some(x => x.startsWith('potato:') && x.includes('감자 깎기') && x.includes('필러')), '감자 깎기 카드');
      ok(alba.some(x => x.startsWith('sandwich:') && x.includes('샌드위치 만들기') && x.includes('완주 40~60')), '샌드위치 만들기 카드');
      ok(alba.some(x => x.startsWith('dish:') && x.includes('접시 정리') && x.includes('콤보 보너스')), '접시 정리 카드');

      /* 감자 깎기 — 시작·45초 완주 */
      await pg.click('#albaList .alba-card[data-alba="potato"]'); await pg.clock.runFor(160);
      ok((await state(pg)).screen === 'potato', '감자 깎기 진입');
      await pg.evaluate("ClawTown.game.toast('알바 시작! 독 위 토스트')"); await pg.clock.runFor(40); await pg.waitForTimeout(320);
      const tp = await pg.evaluate("(()=>{const t=document.getElementById('toast').getBoundingClientRect(); const d=document.querySelector('.game-dock').getBoundingClientRect(); return {bottom:t.bottom, dockTop:d.top, on:document.getElementById('toast').classList.contains('on')};})()");
      ok(tp.on && tp.bottom <= tp.dockTop + 1, '알바 화면 토스트가 하단 독 위 (' + Math.round(tp.bottom) + ' ≤ ' + Math.round(tp.dockTop) + ')');
      await pg.click('#btnPotato'); await pg.clock.runFor(1200);
      ok(await pg.evaluate("ClawTown.game.potato.active === true"), '감자 알바 진행 중');
      const shifts0 = (await gameState(pg)).shiftsCompleted;
      const coinsP0 = (await gameState(pg)).coins;
      for (let i = 0; i < 90; i++) { await pg.clock.runFor(1000); if (await pg.evaluate("ClawTown.game.potato.active === false")) break; }
      const gsP = await pg.evaluate("({active:ClawTown.game.potato.active, complete:ClawTown.game.potato.complete, earned:ClawTown.game.potato.earned})");
      ok(gsP.active === false && gsP.complete === true && (await gameState(pg)).shiftsCompleted === shifts0 + 1 && (await gameState(pg)).coins === coinsP0 + gsP.earned, '감자 깎기 45초 완주·보상');

      /* 샌드위치 만들기 — 한 접시 제출 */
      await pg.click('#screen-potato .back'); await pg.clock.runFor(160);
      await pg.click('#albaList .alba-card[data-alba="sandwich"]'); await pg.clock.runFor(200);
      ok((await state(pg)).screen === 'sandwich', '샌드위치 알바 진입');
      await pg.evaluate("ClawSandwich.start()"); await pg.clock.runFor(100);
      const order = await pg.evaluate("ClawSandwich.order()");
      ok(order.length >= 3 && order[0] === 'bread_bottom' && order[order.length - 1] === 'bread_top', '주문서 생성');
      const coinsS0 = (await gameState(pg)).coins;
      const reward0 = await pg.evaluate("ClawSandwich.rewardForOrder(0)");
      await pg.evaluate("(()=>{ ClawSandwich.order().forEach(id => ClawSandwich.addIngredient(id)); ClawSandwich.submit(); })()");
      await pg.clock.runFor(100);
      ok((await gameState(pg)).coins === coinsS0 + reward0 && await pg.evaluate("ClawSandwich.state.done === 1"), '샌드위치 접시 보상 지급 +' + reward0);
      await pg.clock.runFor(1400);

      /* 접시 정리 — 30초 종료·남은 하트 보너스 */
      await pg.evaluate("ClawTown.game.showScreen('work')"); await pg.clock.runFor(160);
      await pg.click('#albaList .alba-card[data-alba="dish"]'); await pg.clock.runFor(200);
      ok((await state(pg)).screen === 'dish', '접시 정리 진입');
      await pg.evaluate("ClawDish.start()"); await pg.clock.runFor(700);
      const coinsD0 = (await gameState(pg)).coins;
      await pg.clock.runFor(31000);
      const deltaD = (await gameState(pg)).coins - coinsD0;
      ok(deltaD === 15 && (await pg.evaluate("document.getElementById('dsResBreak').innerText")).includes('남은 하트 보너스 +15'), '접시 정리 남은 하트 보너스 +15코인');
      await pg.evaluate("ClawTown.game.showScreen('work')"); await pg.clock.runFor(150);
      await closePage(p);
    }

    /* ============================================================
       G) 기존 계정(마법 정원·공방·광산) 보존 · 4칸 저장 승계
       ============================================================ */
    {
      const garden = {
        v: 2, revision: 11, can: 5, unlocked: 7,
        plots: [{ seed: 2, plant: 'moon_lily_valley', plantedAt: 1, baseReadyAt: 2, readyAt: 9999999999999, wateredAt: null, mult: 1 }].concat([null, null, null, null, null, null, null, null]),
        dex: { moon_lily_valley: 2 }, seeds: { 1: 3, 2: 0, 3: 0, 4: 0 }, harvests: 9, planted: 12,
        dexRewards: { common: true }, titleEarned: { flower_wizard: true }, tour: { completed: true }, bulk: false, seen: 0
      };
      const legacyKitchen = {
        v: 1, revision: 6,
        plots: [
          { crop: 'strawberry', plantedAt: 1, readyAt: 2 }, null, null,
          { crop: 'milk-squash', plantedAt: 1, readyAt: 2 }
        ],
        stock: { flour: 2, milk: 1 }, harvests: 4, planted: 6
      };
      const old = baseProfile({
        coins: 300, coinsSpent: 50, peakCoins: 500, got: { a1: 2 }, found: { a1: true },
        workshop: { revision: 7, stock: { cotton: 4, thread: 2 }, plans: { p1: 1 }, crafted: { f1: 2 } },
        garden, mine: { revision: 2, ore: 5, rainbow: 1 },
        hiddenTitles: { unlocked: { h1: true }, nights: {}, resultStreak: 0, jobStreak: 0, lastDoll: '', repeatDolls: 0, pullDay: -1, dailyPulls: 0 },
        vouchers: { v1: 1 }, buff: null, kitchen: legacyKitchen
      });
      const p = await newPage({ profile: old, w: 390, h: 844, lang: 'ko' });
      const pg = p.pg;
      let gs = await gameState(pg);
      ok(gs.kitchen.plots.length === 9 && gs.kitchen.plots[0].crop === 'strawberry' && gs.kitchen.plots[3].crop === 'milk-squash' && gs.kitchen.plots[4] === null, '예전 4칸 저장 → 9칸 승계(작물·위치 보존)');
      ok(gs.kitchen.stock.flour === 2 && gs.kitchen.stock.milk === 1 && gs.kitchen.revision === 6, '승계 시 재고·revision 보존');
      eq(gs.garden, garden, '기존 계정: 마법 정원 그대로');
      eq((await stored(pg)).workshop, old.workshop, '기존 계정: 공방 재고 그대로');
      const gardenCore = g => ({ can: g.can, unlocked: g.unlocked, plot0: g.plots[0], dex: g.dex, seeds: g.seeds, harvests: g.harvests, planted: g.planted, dexRewards: g.dexRewards, titleEarned: g.titleEarned });
      const gardenSnap = JSON.stringify(gardenCore(gs.garden));
      /* 왕실 정원 버튼으로 기존 정원 진입 */
      await gotoField(pg);
      await pg.click('#ktGardenBtn'); await pg.clock.runFor(280);
      ok((await state(pg)).screen === 'garden' && await pg.evaluate("document.querySelectorAll('#gdGrid .gd-plot').length === 9"), '마법 정원 9칸 그대로');
      ok((await pg.evaluate("document.getElementById('gdCoins').textContent")) === '300', '정원 지갑 표시');
      eq(await pg.evaluate("(()=>{const g=ClawTown.game.state.garden; return JSON.stringify({can:g.can, unlocked:g.unlocked, plot0:g.plots[0], dex:g.dex, seeds:g.seeds, harvests:g.harvests, planted:g.planted, dexRewards:g.dexRewards, titleEarned:g.titleEarned});})()"), gardenSnap, '왕실 정원 이동이 정원 데이터를 바꾸지 않는다');
      /* 기존 계정에서 수확→요리해도 정원·공방·광산 그대로 */
      await gotoField(pg);
      await harvestUI(pg, 3);   // 4번째 밭(인덱스 3) 젖소호박 수확
      ok((await gameState(pg)).kitchen.stock.milk === 2 && (await gameState(pg)).kitchen.plots[3] === null && (await gameState(pg)).kitchen.plots.length === 9, '승계 4번째 밭 수확 → 9칸 유지·재고 +1');
      await harvestUI(pg, 0);   // 1번째 밭 딸기 수확
      ok((await gameState(pg)).kitchen.stock.strawberry === 1 && (await gameState(pg)).kitchen.plots[0] === null, '승계 1번째 밭 수확');
      await gotoMenu(pg); await openDish(pg, 'strawberry-milk');
      ok(await pg.evaluate("document.getElementById('ktStartBtn').disabled === false"), '딸기·우유로 딸기우유 조리 가능');
      await pg.click('#ktStartBtn'); await pg.clock.runFor(160);
      await cookToFinal(pg);
      await pg.click('#ktEatBtn'); await pg.clock.runFor(200);
      gs = await gameState(pg);
      ok(gs.foodBuff && gs.foodBuff.id === 'strawberry-milk', '기존 계정 딸기우유 완성');
      ok(JSON.stringify(gardenCore(gs.garden)) === gardenSnap, '조리 후에도 마법 정원(밭·물뿌리개·도감·칭호) 그대로');
      eq((await stored(pg)).workshop, old.workshop, '조리 후에도 공방 재고 그대로');
      const mineStored = (await stored(pg)).mine;
      ok(mineStored.ore === old.mine.ore && mineStored.rainbow === old.mine.rainbow && mineStored.revision === old.mine.revision && Array.isArray(mineStored.items), '광산 원석·revision 그대로');
      eq((await stored(pg)).vouchers, old.vouchers, '교환권 그대로');
      ok((await stored(pg)).garden.plots[0].plant === 'moon_lily_valley' && (await stored(pg)).garden.titleEarned.flower_wizard === true, '정원 작물·칭호 유지');
      ok((await stored(pg)).kitchen.plots.length === 9, '기기 저장도 9칸으로 저장');
      await closePage(p);
    }

    console.log('kitchen ui OK — ' + checks + ' checks' + (SHOT ? ' · screenshots: ' + SHOT : ''));
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
  }
})();
