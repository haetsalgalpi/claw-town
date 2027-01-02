/* 🌱🍳 kitchen-core — 내 텃밭 파종·수확 · 요리 14종 · 저장 안전성 검증
   실행: node scripts/test-kitchen-core.cjs
   · 새 계정(왕성 없음) 딸기우유 1회 완성 / 기존 계정 보존
   · 14종 성공 · 재료 1개 부족 · 코인 부족 · 취소 · 저장 실패 · 중복 터치
   · 새로고침·오프라인 경과 · 저장 버전 충돌 · 음수/NaN 차단
   · 버프 갱신/교체/만료 · 조리 중 기존 버프 흐름 · foodGrowth 연동 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };

const D = require('../js/kitchen-data.js');
const C = require('../js/kitchen-core.js');
ok(D && C, 'KitchenData · KitchenCore 로드');

/* FOOD_MENU (game.js) — 효과·값의 정본 */
const gameSrc = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
const block = gameSrc.match(/var FOOD_MENU = \[([\s\S]*?)\]\.map\(/)[1];
const FOODS = {};
const re = /\['([^']+)',\s*'([^']+)',\s*(\d+),\s*'([^']+)',\s*(-?\d+),\s*'([^']+)'\]/g;
let m;
while ((m = re.exec(block))) FOODS[m[1]] = { id: m[1], name: m[2], price: +m[3], effect: m[4], value: +m[5], desc: m[6] };
ok(Object.keys(FOODS).length === 14, 'FOOD_MENU 14종');

function newProfile(coins) {
  return {
    coins: coins === undefined ? 20 : coins, tickets: 0, pity: 0, tries: 0, streak: 0,
    got: {}, found: {}, machine: 'a1', theme: 'light', buff: null, foodBuff: null,
    potatoTotal: 0, coinsEarned: 0, coinsSpent: 0, peakCoins: 0, shiftsCompleted: 0, dollsSold: 0,
    workshop: null, garden: null, mine: null, version: 1
  };
}
function ready(stock, coins, extra) {
  const p = newProfile(coins);
  C.ensureProfile(p);
  Object.keys(stock || {}).forEach(k => { p.kitchen.stock[k] = stock[k]; });
  if (extra) Object.assign(p, extra);
  return p;
}
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function fullStock(dishId, minus) {
  const s = {};
  D.dishIngredients(dishId).forEach(x => { s[x.id] = x.qty; });
  if (minus) s[minus] = Math.max(0, (s[minus] || 0) - 1);
  return s;
}
function cookOnce(dishId, p, now, opt) {
  const b = C.beginCook(p, FOODS[dishId], now, 'tok-' + dishId + '-' + now);
  assert.ok(b.ok, 'begin ' + dishId + ' ' + b.code);
  return { b, f: C.finishCook(b.session, p, now + 1000, opt || {}) };
}

/* ============================================================
   1) 새 계정(왕성·마법 정원 없음) — 딸기우유 1회 끝까지
   ============================================================ */
{
  let p = newProfile(20);                    // 새 계정 시작 코인 20
  ok(p.garden === null && !p.kitchen, '새 계정: 정원·텃밭 없음');
  C.ensureProfile(p);
  ok(p.kitchen && p.kitchen.plots.length === D.FIELD_PLOTS && D.FIELD_PLOTS === 9 && p.kitchen.plots.every(x => x === null), '빈 밭 9칸 생성');
  const startSnap = JSON.stringify(p);

  let r = C.plant(p, 0, 'strawberry', 1000);
  ok(r.ok && r.cost === 2, '딸기 파종');
  ok(p.kitchen.plots[0] === null && p.coins === 20 && p.kitchen.revision === 0, '파종 전 원본 불변');
  let p1 = r.next;
  ok(p1.coins === 18 && p1.coinsSpent === 2 && p1.peakCoins === 20, '파종 코인 차감·peak·spent');
  let r2 = C.plant(p1, 1, 'milk-squash', 1000);
  ok(r2.ok, '젖소호박 파종');
  let p2 = r2.next;
  ok(p2.coins === 16 && p2.kitchen.plots[0].readyAt === 1000 + D.growMs('strawberry'), '두 번째 파종');
  /* 아직 안 자람 */
  let h0 = C.harvest(p2, 0, 30999);
  ok(!h0.ok && h0.code === 'not_ready' && h0.remainMs === 1, '30초 전 수확 불가');
  /* 밭 비우기 + 재고 증가가 한 벌 */
  let h1 = C.harvest(p2, 0, 31000);
  ok(h1.ok && h1.ingredient === 'strawberry' && h1.qty === 1, '딸기 수확');
  let p3 = h1.next;
  ok(p3.kitchen.plots[0] === null && p3.kitchen.stock.strawberry === 1 && p3.kitchen.harvests === 1, '딸기 밭 비움+재고');
  let h2 = C.harvest(p3, 1, 31000);
  ok(h2.ok && h2.ingredient === 'milk' && h2.qty === 1, '젖소호박 → 우유');
  let p4 = h2.next;
  ok(p4.kitchen.stock.milk === 1 && p4.coins === 16, '우유 재고');
  /* 재접속(저장→불러오기) 모사 */
  const reloaded = JSON.parse(JSON.stringify(p4));
  C.ensureProfile(reloaded);
  eq(reloaded.kitchen, p4.kitchen, '재접속 후 kitchen 유지');
  /* 조리 — 왕성·정원 없이 */
  const b = C.beginCook(reloaded, FOODS['strawberry-milk'], 32000);
  ok(b.ok && b.session.status === 'cooking', '조리 세션 시작');
  ok(b.session.base.coins === 16 && b.session.base.kitchenRevision === p4.kitchen.revision, '세션 기준 저장');
  const beforeCook = JSON.stringify(reloaded);
  const f = C.finishCook(b.session, reloaded, 35000);
  ok(f.ok, '딸기우유 완성');
  const next = f.next;
  ok(next.coins === 1 && next.coinsSpent === 19 && next.peakCoins === 20, '한 번만 결제: 20-4-15=1');
  ok(next.kitchen.stock.strawberry === 0 && next.kitchen.stock.milk === 0, '재료 소모');
  ok(next.buff === null, '기존 buff 정리');
  eq(next.foodBuff, { id: 'strawberry-milk', effect: FOODS['strawberry-milk'].effect, value: FOODS['strawberry-milk'].value, startedAt: 35000, expiresAt: 35000 + 900000 }, 'foodBuff 15분');
  ok(next.kitchen.revision === p4.kitchen.revision + 1, 'kitchen revision 증가');
  ok(next.garden === null, '정원 없음 그대로');
  ok(JSON.stringify(reloaded) === beforeCook, '완성 계산이 원본 프로필을 바꾸지 않는다');
  ok(f.result.relation === 'none' && f.result.cost === 15 && f.result.buffMs === 900000, '결과 요약');
  /* 저장 실패 모사 — next 를 저장하지 않으면 원본 그대로(비용·버프 없음) */
  ok(reloaded.coins === 16 && reloaded.foodBuff === null, '저장 실패 시 비용·버프 없음');
  /* 같은 세션 재사용 금지 */
  const again = C.finishCook(b.session, reloaded, 36000);
  ok(!again.ok && again.code === 'session_used', '한 세션 두 번 결제 불가');
  ok(reloaded.coins === 16 && reloaded.foodBuff === null, '중복 결제 시도 후에도 원본 그대로');
}

/* ============================================================
   2) 기존 계정 보존 — 마법 정원·도감·강화·재고·칭호
   ============================================================ */
{
  const old = {
    coins: 500, tickets: 3, coinsEarned: 1200, coinsSpent: 200, peakCoins: 900,
    got: { a1: 2 }, found: { a1: true }, machine: 'a3', theme: 'dark', buff: { id: 'x', left: 2 },
    foodBuff: null, workshop: { revision: 7, stock: { cotton: 4, thread: 2 }, plans: { p1: 1 }, crafted: { f1: 2 } },
    garden: {
      v: 2, revision: 11, can: 5, unlocked: 7,
      plots: [{ seed: 2, plant: 'moon_lily_valley', plantedAt: 1, baseReadyAt: 2, readyAt: 9999999999999, wateredAt: null, mult: 1 }],
      dex: { moon_lily_valley: 2 }, seeds: { 1: 3, 2: 0, 3: 0, 4: 0 }, harvests: 9, planted: 12,
      dexRewards: { common: true }, titleEarned: { flower_wizard: true }, tour: { completed: true }
    },
    mine: { revision: 2, ore: 5, rainbow: 1, items: [{ uid: 1, t: 'g1', lv: 2 }] },
    hiddenTitles: { unlocked: { h1: true } }, vouchers: { v1: 1 }, version: 1
  };
  const before = clone(old);
  C.ensureProfile(old);
  ok(old.kitchen && old.kitchen.plots.length === D.FIELD_PLOTS, '기존 저장에 kitchen 필드만 추가');
  const withoutKitchen = clone(old); delete withoutKitchen.kitchen;
  eq(withoutKitchen, before, '기존 필드(정원·도감·강화·재고·칭호) 그대로');
  ok(JSON.stringify(old.garden) === JSON.stringify(before.garden) && old.garden.can === 5 && old.garden.unlocked === 7 &&
     old.garden.plots[0].plant === 'moon_lily_valley' && old.garden.titleEarned.flower_wizard === true, '마법 정원 보존');

  /* 누락 필드만 보완 */
  const partial = { coins: 30, garden: clone(before.garden), kitchen: { plots: [{ crop: 'strawberry', plantedAt: 10, readyAt: 20 }], stock: { strawberry: 2, milk: 1 }, revision: 4 } };
  C.ensureProfile(partial);
  ok(partial.kitchen.revision === 4 && partial.kitchen.stock.strawberry === 2 && partial.kitchen.stock.milk === 1 &&
     partial.kitchen.plots.length === D.FIELD_PLOTS && partial.kitchen.plots[0].crop === 'strawberry' && partial.kitchen.plots[1] === null &&
     partial.kitchen.harvests === 0 && partial.kitchen.planted === 0 && partial.kitchen.v === 1, '누락 필드만 보완');
  ok(JSON.stringify(partial.garden) === JSON.stringify(before.garden), '보완 후에도 정원 그대로');

  /* 기존 계정에서 파종→수확→요리해도 정원·공방·칭호 그대로 */
  let p = clone(before); C.ensureProfile(p);
  let r = C.plant(p, 3, 'strawberry', 1000); ok(r.ok, '기존 계정 파종');
  let p1 = r.next;
  let h = C.harvest(p1, 3, 1000 + D.growMs('strawberry')); ok(h.ok, '기존 계정 수확');
  let p2 = h.next;
  /* 정원 성장 효과 요리(레몬에이드) — foodGrowth 훅이 next.garden 복사본만 바꾼다 */
  C.ensureProfile(p2);
  p2.kitchen.stock.lemon = 1; p2.kitchen.stock.sugar = 1;
  const gardenSnap = JSON.stringify(p2.garden);
  let hookCalled = 0;
  const b = C.beginCook(p2, FOODS['lemonade'], 40000);
  const f = C.finishCook(b.session, p2, 41000, {
    foodGrowth: function (next, now) {
      hookCalled++;
      ok(next !== p2 && next.garden === p2.garden, '훅에는 새 프로필, garden 은 아직 공유');
      next.garden = JSON.parse(JSON.stringify(next.garden));
      next.garden.plots[0].readyAt -= 5000;
      ok(now === 41000, '훅 시각 = 최종 확정 시각');
    }
  });
  ok(f.ok && hookCalled === 1, 'foodGrowth 훅 1회');
  ok(JSON.stringify(p2.garden) === gardenSnap, '원본 정원 플롯 불변');
  ok(f.next.garden.plots[0].readyAt === 9999999999999 - 5000 && f.next.garden.can === 5 && f.next.garden.unlocked === 7, '정원 성장 효과 반영 + 나머지 보존');
  eq(f.next.garden.dex, before.garden.dex, '도감 보존');
  eq(f.next.workshop, before.workshop, '공방 재고·도안 보존');
  eq(f.next.mine, before.mine, '광산 보존');
  eq(f.next.hiddenTitles, before.hiddenTitles, '숨겨진 칭호 보존');
  eq(f.next.got, before.got, '인형 보유 보존');
  ok(f.next.foodBuff.id === 'lemonade' && f.next.foodBuff.effect === 'growth' && f.next.foodBuff.value === 20, '레몬에이드 정원 성장 효과');
  /* 훅이 실패하면 완성되지 않는다 */
  C.ensureProfile(p2); p2.kitchen.stock.lemon = 1; p2.kitchen.stock.sugar = 1;
  const b2 = C.beginCook(p2, FOODS['lemonade'], 42000);
  const f2 = C.finishCook(b2.session, p2, 43000, { foodGrowth: function () { throw new Error('boom'); } });
  ok(!f2.ok && f2.code === 'invalid_state' && p2.foodBuff === null, 'foodGrowth 실패 시 완성 취소');
  ok(b2.session.status === 'cooking', '훅 실패는 세션을 소비하지 않는다');
}

/* ============================================================
   3) 14종 — 성공 · 재료 1개 부족 · 코인 부족
   ============================================================ */
D.recipeOrder.forEach((id, idx) => {
  const cost = D.dishCost(id);
  const food = FOODS[id];
  ok(food && cost === food.price, id + ' 조리비=기존 가격');

  /* 성공 */
  let p = ready(fullStock(id), cost);
  const snap = JSON.stringify(p);
  const { b, f } = cookOnce(id, p, 100000 + idx * 10000);
  ok(f.ok, id + ' 성공');
  ok(f.next.coins === 0 && f.next.coinsSpent === cost && f.next.peakCoins === cost, id + ' 코인·누적 기록');
  D.dishIngredients(id).forEach(x => ok(f.next.kitchen.stock[x.id] === 0, id + ' 재료 소모 ' + x.id));
  ok(f.next.foodBuff.id === id && f.next.foodBuff.expiresAt - f.next.foodBuff.startedAt === 900000, id + ' 버프 15분');
  ok(JSON.stringify(p) === snap, id + ' 원본 불변');

  /* 재료 하나 부족 — 시작 차단 */
  const missing = D.dishIngredients(id)[0].id;
  let pShort = ready(fullStock(id, missing), cost);
  let bs = C.beginCook(pShort, food, 300000);
  ok(!bs.ok && bs.code === 'missing_ingredient', id + ' 재료 부족 시작 차단');
  ok(bs.missing && bs.missing[0].id === missing, id + ' 부족 재료 표시');
  const stShort = C.cookStatus(pShort, id, 300000);
  ok(!stShort.canCook && stShort.missing.length === 1 && stShort.missing[0].short === 1, id + ' cookStatus 부족');
  ok(stShort.ingredients.find(x => x.id === missing).ok === false, id + ' 부족 표시');

  /* 재료 하나 부족 — 완료 직전 재검증(조리 중 재고가 바뀐 경우) */
  let pOk = ready(fullStock(id), cost);
  let bm = C.beginCook(pOk, food, 310000); ok(bm.ok, id + ' 시작(완료 재검증용)');
  let pChanged = clone(pOk); pChanged.kitchen.stock[missing] = 0;
  let fm = C.finishCook(bm.session, pChanged, 311000);
  ok(!fm.ok && fm.code === 'missing_ingredient', id + ' 완료 재검증 재료 부족');
  ok(!fm.next, id + ' 재검증 실패 시 next 없음');
  ok(pChanged.coins === cost && pChanged.foodBuff === null, id + ' 재검증 실패 시 비용·버프 없음');

  /* 코인 부족 — 시작 차단 */
  let pPoor = ready(fullStock(id), cost - 1);
  let bc = C.beginCook(pPoor, food, 320000);
  ok(!bc.ok && bc.code === 'insufficient_coins', id + ' 코인 부족 시작 차단');
  ok(C.cookStatus(pPoor, id, 320000).canCook === false && C.cookStatus(pPoor, id, 320000).coinsOk === false, id + ' cookStatus 코인 부족');

  /* 코인 부족 — 완료 직전 재검증 */
  let pOk2 = ready(fullStock(id), cost);
  let bm2 = C.beginCook(pOk2, food, 330000); ok(bm2.ok, id + ' 시작(코인 재검증용)');
  let pPoor2 = clone(pOk2); pPoor2.coins = cost - 1;
  let fc = C.finishCook(bm2.session, pPoor2, 331000);
  ok(!fc.ok && fc.code === 'insufficient_coins', id + ' 완료 재검증 코인 부족');
  ok(pPoor2.coins === cost - 1 && pPoor2.foodBuff === null, id + ' 코인 부족 시 변화 없음');
});

/* ============================================================
   4) 취소 · 저장 실패 · 중복 터치
   ============================================================ */
{
  let p = ready(fullStock('strawberry-milk'), 50);
  const snap = JSON.stringify(p);
  let b = C.beginCook(p, FOODS['strawberry-milk'], 500000);
  ok(C.cancelCook(b.session) === true && b.session.status === 'cancelled', '취소');
  ok(C.cancelCook(b.session) === false, '이미 취소한 세션 재취소 불가');
  let f = C.finishCook(b.session, p, 501000);
  ok(!f.ok && f.code === 'session_cancelled', '취소 후 완성 불가');
  ok(JSON.stringify(p) === snap, '취소 후 비용·버프 없음');

  /* 저장 실패: next 가 있는데 저장하지 않았다 → 원본 그대로 + 세션은 소비 */
  let b2 = C.beginCook(p, FOODS['strawberry-milk'], 502000);
  let f2 = C.finishCook(b2.session, p, 503000);
  ok(f2.ok && f2.next.coins === 35, '완성 계산');
  let saveOk = false;                          // 저장 실패 모사
  if (saveOk) p = f2.next;
  ok(p.coins === 50 && p.foodBuff === null && p.kitchen.stock.strawberry === 1, '저장 실패 시 비용·재료·버프 그대로');
  let f2b = C.finishCook(b2.session, p, 504000);
  ok(!f2b.ok && f2b.code === 'session_used', '저장 실패 뒤에도 같은 세션 재사용 불가(중복 결제 방지)');

  /* 연속 터치(더블 클릭) */
  let b3 = C.beginCook(p, FOODS['strawberry-milk'], 505000);
  let first = C.finishCook(b3.session, p, 506000);
  let second = C.finishCook(b3.session, p, 506000);
  ok(first.ok && !second.ok && second.code === 'session_used', '연속 완성 터치 1회만 결제');
  let pAfter = first.next;
  let third = C.finishCook(b3.session, pAfter, 506001);
  ok(!third.ok && third.code === 'session_used' && pAfter.coins === 35, '이미 반영된 프로필에도 중복 결제 없음');
  /* 재고 연타 수확 방지 */
  let hp = ready({}, 10);
  let pr = C.plant(hp, 0, 'strawberry', 1000); let p5 = pr.next;
  let h1 = C.harvest(p5, 0, 40000); let h2 = C.harvest(h1.next, 0, 40000);
  ok(h1.ok && !h2.ok && h2.code === 'empty', '수확 연타 시 두 번째는 빈 밭');
  ok(h1.next.kitchen.stock.strawberry === 1 && h1.next.kitchen.harvests === 1, '재고 1개만 증가');
}

/* ============================================================
   5) 새로고침 · 오프라인 경과 (저장된 시각)
   ============================================================ */
{
  let p = ready({}, 30);
  let r = C.plant(p, 0, 'strawberry', 1000); let p1 = r.next;
  /* 저장 → 새로고침(문자열 경계) */
  let saved = JSON.stringify(p1);
  let p2 = JSON.parse(saved); C.ensureProfile(p2);
  ok(C.stageOf(p2.kitchen.plots[0], 1000) === 'young', '파종 직후 새싹');
  ok(C.stageOf(p2.kitchen.plots[0], 1000 + 29999) === 'young', '30초 전 새싹');
  ok(C.stageOf(p2.kitchen.plots[0], 1000 + 30000) === 'mature', '30초 뒤 성숙');
  ok(C.stageOf(p2.kitchen.plots[0], 1000 + 86400000) === 'mature', '하루 뒤에도 성숙');
  let early = C.harvest(p2, 0, 1000 + 29999); ok(!early.ok && early.code === 'not_ready' && early.remainMs === 1, '오프라인 29999ms 아직');
  let late = C.harvest(p2, 0, 1000 + 86400000); ok(late.ok && late.qty === 1, '오프라인 경과 후 수확');
  ok(late.next.kitchen.stock.strawberry === 1, '오프라인 수확 재고');
  /* 정규화가 밭을 지우지 않는다 */
  let p3 = JSON.parse(saved); C.ensureProfile(p3);
  eq(p3.kitchen.plots, p1.kitchen.plots, '새로고침 후 밭 유지');
}

/* ============================================================
   6) 저장 버전 · 다른 탭/기기 충돌 (isStale)
   ============================================================ */
{
  let p = ready(fullStock('strawberry-milk'), 50);
  let b = C.beginCook(p, FOODS['strawberry-milk'], 600000, 'session-1');
  ok(C.isStale(p, clone(p), b.session) === false, '저장값 = 메모리 = 세션 기준 → 충돌 아님');
  ok(C.isStale(p, null, b.session) === false, '저장값 없음 → 충돌 아님');
  let savedCoins = clone(p); savedCoins.coins = 49;
  ok(C.isStale(p, savedCoins, b.session) === true, '다른 탭이 코인을 바꿈 → 충돌');
  let savedRev = clone(p); savedRev.kitchen.revision += 1;
  ok(C.isStale(p, savedRev, b.session) === true, '다른 탭이 kitchen revision 을 바꿈 → 충돌');
  let savedBuff = clone(p); savedBuff.foodBuff = { id: 'toast', startedAt: 1, expiresAt: 2 };
  ok(C.isStale(p, savedBuff, b.session) === true, '다른 탭이 버프를 바꿈 → 충돌');
  let liveCoins = clone(p); liveCoins.coins = 51;
  ok(C.isStale(liveCoins, clone(liveCoins), b.session) === true, '조리 중 메모리 코인이 세션 기준과 다름 → 충돌');
  let liveRev = clone(p); liveRev.kitchen.revision += 2;
  ok(C.isStale(liveRev, clone(liveRev), b.session) === true, '조리 중 kitchen 이 바뀜 → 충돌');
  let liveBuff = clone(p); liveBuff.foodBuff = { id: 'toast', startedAt: 40, expiresAt: 900040 };
  ok(C.isStale(liveBuff, clone(liveBuff), b.session) === true, '조리 중 버프가 바뀜 → 충돌');
  /* 충돌 시 새 프로필을 만들지 않고 저장하지 않는다 */
  const conf = C.isStale(p, savedRev, b.session);
  ok(conf === true && p.coins === 50 && b.session.status === 'cooking', '충돌 감지만 하고 자동 저장 없음');
  C.cancelCook(b.session);
  ok(C.finishCook(b.session, p, 601000).code === 'session_cancelled', '충돌 세션은 완성 불가');
}

/* ============================================================
   7) 음수 · 누락 · NaN · 비정상 값 차단
   ============================================================ */
{
  const dish = FOODS['strawberry-milk'];
  const badCoins = [NaN, -1, -100, '50', Infinity, null, undefined, 1.5];
  badCoins.forEach(v => {
    let p = ready(fullStock('strawberry-milk'), 50);
    p.coins = v;
    ok(C.plant(p, 0, 'strawberry', 1000).code === 'invalid_state', '비정상 코인 파종 차단 ' + String(v));
    let b = C.beginCook(p, dish, 1000);
    ok(!b.ok && b.code === 'invalid_state', '비정상 코인 조리 시작 차단 ' + String(v));
  });
  /* 완료 재검증에서도 차단 */
  [NaN, -5, '20', undefined].forEach(v => {
    let p = ready(fullStock('strawberry-milk'), 50);
    let b = C.beginCook(p, dish, 1000);
    let px = clone(p); px.coins = v;
    let f = C.finishCook(b.session, px, 2000);
    ok(!f.ok && f.code === 'invalid_state', '비정상 코인 완료 차단 ' + String(v));
    ok(!f.next, '차단 시 next 없음 ' + String(v));
  });
  /* coinsSpent / peakCoins 비정상 */
  [NaN, -1, '3'].forEach(v => {
    let p = ready(fullStock('strawberry-milk'), 50); p.coinsSpent = v;
    ok(C.plant(p, 0, 'strawberry', 1000).code === 'invalid_state', 'coinsSpent 비정상 파종 차단 ' + String(v));
    ok(C.finishCook(C.beginCook(ready(fullStock('strawberry-milk'), 50), dish, 1000).session, p, 2000).code === 'invalid_state', 'coinsSpent 비정상 완료 차단 ' + String(v));
    let q = ready(fullStock('strawberry-milk'), 50); q.peakCoins = v;
    ok(C.plant(q, 0, 'strawberry', 1000).code === 'invalid_state', 'peakCoins 비정상 차단 ' + String(v));
  });
  /* 재고 비정상 — 완료 차단 */
  [NaN, -1, '1', 0.5, Infinity, null].forEach(v => {
    let p = ready(fullStock('strawberry-milk'), 50);
    let b = C.beginCook(p, dish, 1000);
    let px = clone(p); px.kitchen.stock.strawberry = v;
    let f = C.finishCook(b.session, px, 2000);
    ok(!f.ok && f.code === 'invalid_state', '비정상 재고 완료 차단 ' + String(v));
    let hp = ready({}, 10); hp.kitchen.stock.strawberry = v;
    let pp = C.plant(hp, 0, 'strawberry', 1000);
    ok(pp.code === 'invalid_state', '비정상 재고 파종 차단 ' + String(v));
    let hh = clone(hp); hh.kitchen.plots = [{ crop: 'strawberry', plantedAt: 1, readyAt: 2 }, null, null, null];
    ok(C.harvest(hh, 0, 1000).code === 'invalid_state', '비정상 재고 위에 수확 차단 ' + String(v));
  });
  /* 재고 누락 개별 키 → 부족으로 처리(비정상 아님). 코인 누락 → 차단 */
  let pNoCoin = ready(fullStock('strawberry-milk'), 50); delete pNoCoin.coins;
  ok(C.plant(pNoCoin, 0, 'strawberry', 1000).code === 'invalid_state', '코인 누락 차단');
  ok(C.beginCook(pNoCoin, dish, 1000).code === 'invalid_state', '코인 누락 조리 차단');
  /* kitchen 자체가 없거나 망가짐 */
  let broken = ready(fullStock('strawberry-milk'), 50); broken.kitchen = null;
  ok(C.beginCook(broken, dish, 1000).code === 'invalid_state', 'kitchen 없음 차단');
  let broken2 = ready(fullStock('strawberry-milk'), 50); broken2.kitchen.plots = 'x';
  ok(C.beginCook(broken2, dish, 1000).code === 'invalid_state', 'plots 배열 아님 차단');
  let broken3 = ready(fullStock('strawberry-milk'), 50); broken3.kitchen.stock = [];
  ok(C.beginCook(broken3, dish, 1000).code === 'invalid_state', 'stock 배열 차단');
  /* 정규화는 비정상 값을 0 으로 복구하되 정상 값은 유지 */
  const norm = C.normalizeKitchen({ plots: [{ crop: 'potato', plantedAt: 1, readyAt: 5 }, { crop: 'nope', plantedAt: 1, readyAt: 2 }, null], stock: { strawberry: -3, milk: 2, 'bad-key': 9, egg: NaN }, revision: -1 });
  ok(norm.plots.length === D.FIELD_PLOTS && norm.plots[0].crop === 'potato' && norm.plots[1] === null, '정규화 밭 9칸');
  eq(norm.stock, { strawberry: 0, milk: 2, egg: 0 }, '정규화 재고(음수/NaN 복구, 알 수 없는 키 제거, 정상 유지)');
  ok(norm.revision === 0, '정규화 revision');
  /* 잘못된 작물·밭 번호 */
  let pv = ready({}, 10);
  ok(C.plant(pv, 0, 'unknown-crop', 1000).code === 'unknown_crop', '모르는 작물');
  ok(C.plant(pv, 0, 'constructor', 1000).code === 'unknown_crop', '프로토타입 키 작물 차단');
  ok(C.plant(pv, 9, 'strawberry', 1000).code === 'bad_plot', '밭 범위 밖(9)');
  ok(C.plant(ready({}, 10), 8, 'strawberry', 1000).ok === true, '9번째 밭(인덱스 8) 파종 가능');
  ok(C.plant(pv, -1, 'strawberry', 1000).code === 'bad_plot', '음수 밭 번호');
  let r0 = C.plant(pv, 0, 'strawberry', 1000);
  ok(C.plant(r0.next, 0, 'strawberry', 1000).code === 'occupied', '이미 심은 밭');
  /* 코인 부족(정상 값)과 비정상 값 구분 */
  ok(C.plant(ready({}, 1), 0, 'strawberry', 1000).code === 'insufficient_coins', '코인 부족은 별도 코드');
}

/* ============================================================
   8) 버프 갱신 · 교체 · 만료 · 조리 중 기존 버프 흐름
   ============================================================ */
{
  const T = 700000;
  /* 기존 딸기우유 버프가 5분 남음 (T-10분 시작, T+5분 만료) */
  const oldBuff = { id: 'strawberry-milk', effect: '01', value: 15, startedAt: T - 600000, expiresAt: T + 300000 };
  let p = ready(fullStock('strawberry-milk'), 50, { foodBuff: oldBuff });

  /* 조리 중 기존 버프가 그대로 흐른다 */
  let b = C.beginCook(p, FOODS['strawberry-milk'], T);
  ok(b.ok, '버프 있는 상태에서 조리 시작');
  ok(C.buffState(p, T + 10000).remainMs === 290000, '조리 중 기존 버프 10초 흐름');
  ok(C.buffState(p, T + 20000).remainMs === 280000, '조리 중 기존 버프 계속 흐름');
  ok(p.foodBuff.expiresAt === T + 300000 && p.foodBuff.startedAt === T - 600000, '조리 중 기존 버프 값 불변');
  ok(C.cookStatus(p, 'strawberry-milk', T + 20000).relation === 'refresh', '같은 음식 → 갱신 안내');
  let f = C.finishCook(b.session, p, T + 20000);
  ok(f.ok && f.result.relation === 'refresh', '같은 음식 갱신');
  eq(f.next.foodBuff, { id: 'strawberry-milk', effect: '01', value: 15, startedAt: T + 20000, expiresAt: T + 20000 + 900000 }, '같은 음식은 15분으로 갱신(누적 아님)');
  ok(f.next.foodBuff.expiresAt === T + 20000 + 900000 && f.next.foodBuff.expiresAt < oldBuff.expiresAt + 900000, '남은 시간에 더하지 않는다');

  /* 다른 음식 → 교체 */
  let p2 = ready(fullStock('lemonade'), 50, { foodBuff: oldBuff });
  ok(C.cookStatus(p2, 'lemonade', T).relation === 'replace', '다른 음식 → 교체 안내');
  let c2 = C.beginCook(p2, FOODS['lemonade'], T);
  let f2 = C.finishCook(c2.session, p2, T + 5000);
  ok(f2.ok && f2.result.relation === 'replace' && f2.result.prevBuffId === 'strawberry-milk', '다른 음식 교체 결과');
  ok(f2.next.foodBuff.id === 'lemonade' && f2.next.foodBuff.effect === 'growth' && f2.next.foodBuff.expiresAt === T + 5000 + 900000, '이전 효과 교체 + 15분');
  ok(Object.keys(f2.next).filter(k => /buff/i.test(k)).length === 2 && f2.next.buff === null, '버프 필드는 buff(null) + foodBuff 하나');

  /* 만료된 버프 → 안내 없음, 새 버프 */
  let expired = { id: 'strawberry-milk', effect: '01', value: 15, startedAt: T - 1000000, expiresAt: T - 1 };
  let p3 = ready(fullStock('lemonade'), 50, { foodBuff: expired });
  ok(C.buffState(p3, T) === null, '만료 버프는 비활성');
  ok(C.cookStatus(p3, 'lemonade', T).relation === 'none', '만료 후에는 교체 안내 없음');
  let c3 = C.beginCook(p3, FOODS['lemonade'], T);
  let f3 = C.finishCook(c3.session, p3, T + 1000);
  ok(f3.ok && f3.result.relation === 'none' && f3.next.foodBuff.id === 'lemonade' && f3.next.foodBuff.startedAt === T + 1000, '만료 뒤 새 버프');
  ok(C.buffState(f3.next, T + 1000) !== null && C.buffState(f3.next, T + 1000 + 900000) === null, '15분 뒤 만료');
  /* 아직 시작 전 버프(startedAt > now)는 비활성 */
  ok(C.buffState({ foodBuff: { id: 'x', startedAt: T + 10, expiresAt: T + 900010 } }, T) === null, '미래 startedAt 비활성');
  /* 잘못된 foodBuff 모양도 안전 */
  [null, {}, { id: 'x' }, { startedAt: 'a', expiresAt: 'b' }, 'oops', []].forEach(v => {
    ok(C.buffState({ foodBuff: v }, T) === null, '비정상 foodBuff 무시 ' + JSON.stringify(v));
  });
}

/* ============================================================
   9) 예비: peakCoins·coinsSpent 누적 & 우회 경로 없음
   ============================================================ */
{
  let p = ready({}, 100, { peakCoins: 150, coinsSpent: 0 });
  let r = C.plant(p, 0, 'potato', 1000); let p1 = r.next;
  ok(p1.coins === 98 && p1.peakCoins === 150 && p1.coinsSpent === 2, 'peakCoins 는 기존 최고값 유지');
  let p2 = ready({}, 100, { peakCoins: 0, coinsSpent: 10 });
  let r2 = C.plant(p2, 0, 'potato', 1000);
  ok(r2.next.peakCoins === 100 && r2.next.coinsSpent === 12, 'peakCoins 는 지출 전 잔고까지 올라간다');
  ok(!/id="buyTimedFood"/.test(gameSrc) && /function buyMenu\(food\)\{\s*return false;\s*\}/.test(gameSrc), '즉시 구매 우회 경로 차단(game.js)');
  ok(!/foodBuff\s*:/.test(gameSrc.replace(/foodBuff:\s*null/g, '')), 'game.js 가 직접 foodBuff 를 만들지 않는다(완성 확인은 kitchen-core 한 곳)');
}

/* ============================================================
   10) 예전 4칸 저장 → 9칸 승계 (작물·재고 보존)
   ============================================================ */
{
  const legacy = {
    coins: 40, coinsSpent: 0, peakCoins: 40,
    kitchen: {
      v: 1, revision: 4,
      plots: [
        { crop: 'strawberry', plantedAt: 1000, readyAt: 1000 + D.growMs('strawberry') },
        null,
        null,
        { crop: 'milk-squash', plantedAt: 1000, readyAt: 1000 + D.growMs('milk-squash') }
      ],
      stock: { milk: 2, flour: 1 }, harvests: 3, planted: 5
    }
  };
  ok(C.kitchenHealthy(legacy.kitchen) === true, '예전 4칸 저장도 건강한 상태로 인정');
  ok(C.kitchenHealthy(Object.assign({}, legacy.kitchen, { plots: legacy.kitchen.plots.concat([null]) })) === false, '4·9칸 아닌 밭 길이(5칸)는 거부');
  const before = JSON.stringify(legacy);
  const p = clone(legacy);
  C.ensureProfile(p);
  ok(p.kitchen.plots.length === 9, '4칸 → 9칸으로 늘어남');
  ok(p.kitchen.plots[0] && p.kitchen.plots[0].crop === 'strawberry' && p.kitchen.plots[3] && p.kitchen.plots[3].crop === 'milk-squash', '기존 작물 위치·종류 보존');
  ok([1, 2, 4, 5, 6, 7, 8].every(i => p.kitchen.plots[i] === null), '새 밭 5칸은 빈 밭');
  ok(p.kitchen.stock.milk === 2 && p.kitchen.stock.flour === 1 && p.kitchen.harvests === 3 && p.kitchen.planted === 5 && p.kitchen.revision === 4, '재고·누적·revision 보존');
  ok(JSON.stringify(legacy) === before, '승계 계산이 원본을 바꾸지 않는다');
  /* 정규화 없이 바로 파종해도 9칸 저장으로 올라간다 */
  const raw = clone(legacy);
  ok(C.kitchenHealthy(raw.kitchen) === true, '정규화 전 4칸도 plant 진입 가능');
  const r = C.plant(raw, 5, 'carrot', 5000);
  ok(r.ok && r.next.kitchen.plots.length === 9, '4칸 저장에 바로 파종 → 9칸 저장');
  ok(r.next.kitchen.plots[5].crop === 'carrot' && r.next.kitchen.plots[0].crop === 'strawberry' && r.next.kitchen.plots[3].crop === 'milk-squash', '파종 뒤에도 기존 작물 유지');
  ok(r.next.kitchen.revision === 5 && r.next.coins === 38, 'revision 증가·씨앗값 차감');
  const h = C.harvest(raw, 3, 1000 + D.growMs('milk-squash'));
  ok(h.ok && h.ingredient === 'milk' && h.next.kitchen.plots.length === 9 && h.next.kitchen.stock.milk === 3, '4칸 저장의 4번째 밭 수확 → 9칸 저장·재고 +1');
  ok(h.next.kitchen.plots[3] === null && h.next.kitchen.plots[0].crop === 'strawberry', '수확한 밭만 비고 나머지 유지');
  /* 새로고침(문자열 경계) 후에도 9칸 유지 */
  const rl = JSON.parse(JSON.stringify(r.next)); C.ensureProfile(rl);
  eq(rl.kitchen, r.next.kitchen, '승계 후 재접속 유지');
}

console.log('kitchen core OK — ' + n + ' checks');
