/* 💍 황수정 귀걸이(t=2) 재료 판매 보너스 + 03 용어 통일 검증 (2026-12-24 CitrineMat1)
   실행: node scripts/test-citrine-mat-sell.cjs
   · 정본: js/mine-link.js MineAccessories.citrinePct() · js/garden.js matSellGain()/matSellBonusPct()
     · js/myroom.js 상점 판매 탭 미리보기 · js/workshop-mine.js 안내 · js/game.js · js/furniture-effects.js · js/i18n-en.js
   · 확정 규칙: 진열대 인형이 찬 황수정 귀걸이(t=2)만 · 가구 03/핫초코 03 제외 · 상한 30% · Math.floor 버림 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const noop = () => {};

function fakeEl() {
  return new Proxy({}, {
    get(t, k) {
      if (k === 'classList') return { add: noop, remove: noop, toggle: noop, contains: () => false };
      if (k === 'style' || k === 'dataset') return {};
      if (k === 'querySelector') return () => null;
      if (k === 'querySelectorAll') return () => [];
      if (k === 'addEventListener' || k === 'removeEventListener' || k === 'appendChild' || k === 'removeChild' || k === 'append') return noop;
      if (k === 'getContext') return () => null;
      if (k === 'getBoundingClientRect') return () => ({ left: 0, top: 0, width: 0, height: 0 });
      if (k === 'children' || k === 'childElementCount') return 0;
      if (k === 'textContent' || k === 'innerHTML' || k === 'value') return '';
      return undefined;
    },
    set() { return true; }
  });
}

function loadAll(state, plush) {
  const el = fakeEl();
  global.window = global;
  global.document = {
    readyState: 'complete', addEventListener: noop, removeEventListener: noop,
    getElementById: () => el, querySelector: () => null, querySelectorAll: () => [],
    createElement: () => el, body: el, documentElement: el, hidden: false,
    fonts: { ready: Promise.resolve() }
  };
  global.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
  global.matchMedia = () => ({ matches: false });
  Object.defineProperty(global, 'navigator', { value: { userAgent: '', vibrate: noop }, configurable: true, writable: true });
  global.requestAnimationFrame = noop;
  global.setInterval = () => 0;
  global.clearInterval = noop;
  global.setTimeout = () => 0;
  global.clearTimeout = noop;
  global.addEventListener = noop;
  global.removeEventListener = noop;
  global.IntersectionObserver = function () { this.observe = noop; this.disconnect = noop; };
  global.Image = function () { return {}; };
  global.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({}), text: () => Promise.resolve('') });
  global.MyRoom = { state: { plush: plush || {} } };
  global.ClawTown = {
    storage: { get: () => null, set: () => true, del: noop, keys: () => [] },
    game: {
      state, writeProfile: () => true, coins: () => state.coins,
      earnCoins: (x) => { state.coins += x; }, spendCoins: (x) => { state.coins -= x; },
      sfx: noop, toast: noop
    }
  };
  global.ClawCloud = null;
  global.FurnitureFX = null;
  ['mine-data.js', 'mine-link.js', 'garden-data.js', 'garden.js'].forEach(f => {
    const p = require.resolve(path.join(ROOT, 'js', f));
    delete require.cache[p];
    require(p);
  });
  return { Link: global.MineLink, Acc: global.MineAccessories, G: global.ClawGarden };
}

const mkState = (over) => Object.assign({
  coins: 1000, tickets: 0, got: {}, garden: null, foodBuff: null,
  mine: { ore: 34, rainbow: 6, relic: 0, items: [], sets: [null, null, null], next: 1, best: 0, first25: true, lastRun: '' },
  workshop: { revision: 0, stock: { cotton: 25, thread: 13, cloth: 7 }, plans: {}, locked: {}, crafted: {}, gift: -1 }
}, over);

/* ── 1) 수식 — +21% / +30% / 상한 30% / 버림 · 정가 역전 없음 ── */
{
  const st = mkState({});
  const env = loadAll(st, {});
  const G = env.G;
  ok(G.sellBonusCap === 30, '보너스 상한 30');
  const exp = [
    [5, 1, 21, 6], [5, 10, 21, 60], [5, 1, 30, 6], [5, 10, 30, 65],
    [8, 1, 21, 9], [8, 10, 21, 96], [8, 1, 30, 10], [8, 10, 30, 104],
    [12, 1, 21, 14], [12, 10, 21, 145], [12, 1, 30, 15], [12, 10, 30, 156],
    [5, 10, 45, 65], [8, 10, 45, 104], [12, 10, 45, 156]   /* +45% 여도 30% 캡 */
  ];
  exp.forEach(([p, q, pct, want]) => ok(G.sellGain(p, q, pct) === want, `sellGain(${p},${q},${pct}) = ${G.sellGain(p, q, pct)} (기대 ${want})`));
  ok(G.sellGain(5, 1, 30) < 7 && G.sellGain(8, 1, 30) < 11 && G.sellGain(12, 1, 30) < 16, '+30% 에도 1개 판매가 < 상점 정가 7/11/16 (floor)');
  ok(Math.round(12 * 1.30) === 16 && G.sellGain(12, 1, 30) === 15, 'round 면 16이지만 floor 로 15');
  ok(G.sellGain(5, 1, 0) === 5 && G.sellGain(5, 10, 0) === 50 && G.sellGain(5, 1) === 5, '보너스 0 이면 기존 단가 그대로');
}

/* ── 2) citrinePct — 진열대 인형이 찬 황수정 귀걸이(t=2)만 합산 ── */
const seven = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'];
const got7 = {}; seven.forEach(id => { got7[id] = 1; });
{
  const items = seven.map((id, i) => ({ uid: i + 1, t: 2, lv: 5, owner: id }));
  items.push({ uid: 50, t: 2, lv: 5, owner: null });          /* 미착용 */
  items.push({ uid: 51, t: 2, lv: 5, owner: 'not_on_shelf' }); /* 진열 밖 */
  items.push({ uid: 52, t: 0, lv: 5, owner: 'd1' });           /* 다른 생활 장신구 */
  items.push({ uid: 53, t: 10, lv: 5, owner: 'd2' });          /* 탐험 장신구 */
  const st = mkState({ got: got7, mine: { ore: 34, rainbow: 6, relic: 0, items, sets: [null, null, null], next: 60, best: 0, first25: true, lastRun: '' } });
  const env = loadAll(st, { main_display: seven.slice() });
  ok(env.Acc.citrineRawPct() === 21 && env.Acc.citrinePct() === 21, '지원님 구성 5강 7개 = +21% (미착용·진열 밖·다른 장신구 제외)');
  ok(env.G.sellBonusPct() === 21, 'ClawGarden.sellBonusPct() = 21');
}
{
  const fifteen = Array.from({ length: 15 }, (_, i) => 'd' + (i + 1));
  const got15 = {}; fifteen.forEach(id => { got15[id] = 1; });
  const items = fifteen.map((id, i) => ({ uid: i + 1, t: 2, lv: 5, owner: id }));
  const st = mkState({ got: got15, mine: { ore: 34, rainbow: 6, relic: 0, items, sets: [null, null, null], next: 60, best: 0, first25: true, lastRun: '' } });
  const env = loadAll(st, { main_display: fifteen });
  ok(env.Acc.citrineRawPct() === 45 && env.Acc.citrinePct() === 30, '+45% 원값 → 상한 +30%');
  ok(env.G.sellGain(5, 1) === 6 && env.G.sellGain(5, 10) === 65 && env.G.sellGain(12, 1) === 15 && env.G.sellGain(12, 10) === 156, '+45% 장착 시 실제 계산도 +30% 캡');
}
{
  /* 가구 03(+25%) · 핫초코 03(+15%)만 있고 황수정 귀걸이가 없을 때 → 재료 판매 보너스 0% */
  const st = mkState({ got: { d1: 1 }, foodBuff: { code: '03', pct: 15, until: Date.now() + 600000 } });
  const env = loadAll(st, { main_display: ['d1'] });
  global.FurnitureFX = { current: () => ({ up: (c) => c === '03' ? 40 : 0, value: (c) => c === '03' ? 40 : 0, prob: () => 0, list: () => [{ e: '03', value: 40 }] }) };
  ok(env.Acc.citrinePct() === 0 && env.G.sellBonusPct() === 0, '가구 03 + 핫초코 03 만으로는 재료 판매 보너스 0%');
  ok(env.G.sellGain(12, 1, 0) === 12, '보너스 0 이면 cloth 12 → 12');
  global.FurnitureFX = null;
}

/* ── 3) sellMaterial 실제 지급 === 미리보기 (1코인도 안 어긋남) ── */
{
  const items = seven.map((id, i) => ({ uid: i + 1, t: 2, lv: 5, owner: id }));
  const st = mkState({ got: got7, coins: 1000, workshop: { revision: 0, stock: { cotton: 25, thread: 13, cloth: 7 }, plans: {}, locked: {}, crafted: {}, gift: -1 },
    mine: { ore: 34, rainbow: 6, relic: 0, items, sets: [null, null, null], next: 60, best: 0, first25: true, lastRun: '' } });
  const env = loadAll(st, { main_display: seven });
  const G = env.G;
  const pct = G.sellBonusPct();
  ok(pct === 21, '실제 판매 보너스 21%');
  const cases = [['cotton', 1, 6], ['cotton', 10, 60], ['thread', 1, 9], ['thread', 10, 96], ['cloth', 1, 14], ['cloth', 6, 87], ['ore', 1, 4], ['ore', 10, 48], ['rainbow', 1, 36]];
  cases.forEach(([k, q, want]) => {
    const preview = G.sellGain(G.sellPrice(k), q);
    const before = st.coins;
    const got = G.sell(k, q);
    ok(preview === want && got === want && st.coins - before === want, `${k} ${q}개 — 미리보기 ${preview} · 지급 ${got} · 코인 증가 ${st.coins - before} (기대 ${want})`);
  });
  ok(st.workshop.stock.cotton === 14 && st.workshop.stock.thread === 2 && st.workshop.stock.cloth === 0 && st.mine.ore === 23 && st.mine.rainbow === 5, '재료 차감 정확');
  /* sellCatalog — bonusPct 21 전달 */
  const cat = G.sellCatalog();
  ok(cat.garden.every(e => e.bonusPct === 21) && cat.mine.every(e => e.bonusPct === 21), 'sellCatalog 모든 항목 bonusPct 21');
  /* sellGain 인자 없이 호출해도 현재 21% 기준 */
  ok(G.sellGain(5, 1) === 6 && G.sellGain(12, 10) === 145, 'sellGain 기본 인자 = 현재 보너스');
  global.FurnitureFX = null;
}

/* ── 4) UI 소스 — 배지·미리보기·토스트 ── */
{
  const garden = read('js/garden.js');
  ok(garden.includes('MAT_SELL_BONUS_CAP = 30') && garden.includes("Math.floor(Number(price) * Number(qty) * (1 + p / 100) + 1e-9)"), 'garden.js 상한 30 · floor + epsilon');
  ok(garden.includes("var pctTag = pct > 0 ? '<em class=\"gd-sell-bonus\">💍 +' + fmtPct(pct) + '%</em>' : '';"), '정원 판매 시트 💍 +X% 배지');
  ok(garden.includes("<i>+' + fmt(g1) + '🪙</i>") && garden.includes("<i>+' + fmt(g10) + '🪙</i>") && garden.includes("<i>+' + fmt(gall) + '🪙</i>"), '정원 시트 버튼 실제 지급액(1개/10개/전부)');
  ok(/say\('🪙 ' \+ m\.name \+ ' ' \+ qty \+ '개를 팔아 ' \+ fmt\(gain\) \+ '코인을 받았어요' \+ \(pct > 0 \? ' · 💍 \+' \+ fmtPct\(pct\) \+ '%' : ''\)\);/.test(garden), '판매 토스트 💍 +X% 출처');
  ok(garden.includes('sellGain: matSellGain, sellBonusPct: matSellBonusPct, sellBonusCap: MAT_SELL_BONUS_CAP'), 'ClawGarden sellGain · sellBonusPct 공개');
  ok(/function matSellBonusPct\(\)[\s\S]*?MineAccessories[\s\S]*?citrinePct/.test(garden) && !/function matSellBonusPct\(\)[\s\S]*?FurnitureFX/.test(garden), 'matSellBonusPct 는 MineAccessories.citrinePct 만 읽는다 (FurnitureFX 미사용)');
  const my = read('js/myroom.js');
  ok(my.includes("data-bonus=\"' + pct + '\"") && my.includes('sellGainOf(price, init, pct)') && my.includes("shop-sell-bonus\">💍 +' + sellPctText(pct) + '%</em>"), '상점 판매 카드 💍 +X% 배지 · 실제 지급 미리보기');
  ok(my.includes("if(gain) gain.textContent = '(+' + fmt(sellGainOf(price, n, bonus)) + '🪙)';"), '상점 판매 탭 미리보기 = sellGainOf (실지급과 같은 함수)');
  ok(read('css/garden.css').includes('.gd-sell-txt small .gd-sell-bonus') && read('css/renewal-v2.css').includes('.shop-sell-txt small .shop-sell-bonus'), '판매 배지 CSS');
}

/* ── 5) 용어 통일 — 03 인형 전용은 '인형 판매가' · 황수정 귀걸이는 '판매가' ── */
{
  const gameSrc = read('js/game.js');
  const fxSrc = read('js/furniture-effects.js');
  const i18n = read('js/i18n-en.js');
  const md = read('js/mine-data.js');
  const mine = read('js/mine.js');
  const wm = read('js/workshop-mine.js');
  ok(gameSrc.includes("'인형 판매가 +15% (재료 판매 제외)'") && !gameSrc.includes('인형 판매 가격'), '핫초코 03 = 인형 판매가 +15% (재료 판매 제외)');
  ok(fxSrc.includes("full:'인형 판매가 증가'") && !fxSrc.includes('인형 판매 가격'), '가구 03 full = 인형 판매가 증가');
  ok(i18n.includes('"인형 판매가": "Plushie price"') && i18n.includes('"인형 판매가 증가": "Increases plushie price"') && i18n.includes('"인형 판매가 +15% (재료 판매 제외)": "Plushie price +15% (material sales excluded)"'), 'EN 03 = Plushie price 통일 (+ 재료 판매 제외)');
  ok(!i18n.includes('인형 판매 가격') && !/Plushie sale price/.test(i18n), 'EN/사전에 옛 표기 없음');
  ok(i18n.includes('"판매가": "Sale price"') && i18n.includes('"판매가 +{0}%": "Sale price +{0}%"'), '황수정 귀걸이 EN 판매가 = Sale price 유지');
  ok(md.includes("label:'판매가'") && !md.includes("label:'인형 판매가'"), 'ACC[2].label = 판매가 유지');
  ok(mine.includes("'판매가', '2배'") && !mine.includes("'인형판매'"), 'ACC_BADGE[2] = 판매가 유지');
  ok(wm.includes('마이룸 진열대 인형 착용 시 적용 · 인형·재료 판매') && !wm.includes('인형 교환에서만'), '공방 안내 — 마이룸 진열대 인형 착용 시 적용 · 인형·재료 판매');
  ok(i18n.includes('"마이룸 진열대 인형 착용 시 적용 · 인형·재료 판매": "Applies when worn by a plushie on display · plushie & material sales"'), 'EN 안내문');
}

console.log('PASS ' + n + ' checks');
