/* ⛏️ 원석 교환 2종 + 프리셋 정규화(빈 세트) 단위 검증
   실행: node scripts/test-preset-ore-exchange.cjs
   · js/workshop-data.js oreTrades 비율 — 일반 원석 30 → 무지개 원석 1 · 무지개 원석 10 → 별빛 단추 1
   · js/workshop-core.js transact(action:'ore-trade') — 성공·다중·부족·잘못된 수량·없는 id·입력 불변·revision
   · js/mine-link.js mine() 정규화 — room 이 깨진/빈 프리셋 세트는 null 로 정리 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* ── 1) 데이터 정의 ── */
require('../js/workshop-data.js');
const C = globalThis.WorkshopData;
ok(Array.isArray(C.oreTrades) && C.oreTrades.length === 2, 'oreTrades 2종');
ok(JSON.stringify(C.oreTrades[0]) === JSON.stringify([{ ore: 30 }, { rainbow: 1 }]), '일반 원석 30 → 무지개 원석 1 (30:1)');
ok(JSON.stringify(C.oreTrades[1]) === JSON.stringify([{ rainbow: 10 }, { button: 1 }]), '무지개 원석 10 → 별빛 단추 1 (10:1)');
ok(!('ore' in C.names) && !('rainbow' in C.names), 'C.names 에는 원석을 넣지 않는다(가방 재료 목록 오염 방지)');
ok(C.trades.length === 10 && JSON.stringify(C.trades[4]) === JSON.stringify([{ button: 1 }, { gem: 1 }]), '기존 별빛 단추→보석 교환 유지');

/* ── 2) transact ore-trade ── */
require('../js/workshop-core.js');
const K = globalThis.WorkshopCore;
const env = { now: Date.now(), rng: () => 0.5, doll: () => null, item: () => null };
const mk = () => ({ coins: 5, workshop: { revision: 2, stock: { button: 0 } }, mine: { ore: 30, rainbow: 5, items: [], sets: [null, null, null] } });
const run = (st, cmd) => {
  try { return { ok: true, r: K.transact(st, { owned: {} }, cmd, env) }; }
  catch (e) { return { ok: false, err: e.message }; }
};
{
  const st = mk(), before = JSON.stringify(st);
  const r = run(st, { action: 'ore-trade', id: 0, count: 1, revision: 2 });
  ok(JSON.stringify(st) === before, '입력 state 불변');
  ok(r.ok && r.r.next.mine.ore === 0 && r.r.next.mine.rainbow === 6, '30→1 후 ore 0 · rainbow 6');
  ok(r.r.gains.rainbow === 1 && !('ore' in r.r.gains), 'gains = { rainbow: 1 }');
  ok(r.r.next.workshop.revision === 3 && r.r.next.workshop.stock.button === 0, 'workshop.revision +1 · 단추 변화 없음');
}
{
  const st = mk(); st.mine.rainbow = 10;
  const r = run(st, { action: 'ore-trade', id: 1, count: 1, revision: 2 });
  ok(r.ok && r.r.next.mine.rainbow === 0 && r.r.next.workshop.stock.button === 1, '무지개 10→단추 1');
  ok(r.r.gains.button === 1 && !('rainbow' in r.r.gains), 'gains = { button: 1 }');
}
{
  const st = mk(); st.mine.ore = 60;
  const r = run(st, { action: 'ore-trade', id: 0, count: 2, revision: 2 });
  ok(r.ok && r.r.next.mine.ore === 0 && r.r.next.mine.rainbow === 7 && r.r.gains.rainbow === 2, '다중 교환 2회');
}
{
  const st = mk(); st.mine.rainbow = 20; st.workshop.stock.button = 1;
  const r = run(st, { action: 'ore-trade', id: 1, count: 2, revision: 2 });
  ok(r.ok && r.r.next.mine.rainbow === 0 && r.r.next.workshop.stock.button === 3 && r.r.gains.button === 2, '무지개 20→단추 2 (기존 단추 1 + 2)');
}
{
  const st = mk(); st.mine.ore = 29;
  const r = run(st, { action: 'ore-trade', id: 0, count: 1, revision: 2 });
  ok(!r.ok && r.err === '보유 수량이 부족해요.', '일반 원석 29 부족 차단');
}
{
  const st = mk();
  const r = run(st, { action: 'ore-trade', id: 1, count: 1, revision: 2 });
  ok(!r.ok && r.err === '보유 수량이 부족해요.', '무지개 5 부족 차단');
}
{
  const st = mk();
  ok([-1, 0, 1.5, NaN, Infinity, '1'].every(c => {
    const x = run(st, { action: 'ore-trade', id: 0, count: c, revision: 2 });
    return !x.ok && x.err === '교환 수량 오류';
  }), '음수·0·소수·NaN·Infinity·문자열 거절');
  const x = run(st, { action: 'ore-trade', id: 7, count: 1, revision: 2 });
  ok(!x.ok && x.err === '없는 교환', '없는 교환 id 거절');
  const y = run(st, { action: 'ore-trade', id: 0, count: 1, revision: 1 });
  ok(!y.ok && y.err === '보유량이 바뀌었어요. 다시 확인해 주세요.', 'revision 불일치 거절');
}
{
  const st = { coins: 0, workshop: { revision: 1, stock: {} } };
  const r = run(st, { action: 'ore-trade', id: 0, count: 1, revision: 1 });
  ok(!r.ok && r.err === '보유 수량이 부족해요.', 'mine 없는 세이브도 안전하게 거절');
}
{
  /* 교환은 가구 효과 14·15(재료 교환 비용/추가)를 적용하지 않는다 — 비율 고정 */
  const st = mk();
  const v = 30;
  const r = run(st, { action: 'ore-trade', id: 0, count: 1, revision: 2 });
  ok(r.ok && r.r.next.mine.ore === v - 30 && r.r.next.mine.rainbow === 6, '고정 비율 30:1 유지');
}

/* ── 3) mine-link 정규화 — 깨진/빈 프리셋 세트 ── */
function freshLink(mine) {
  const state = { mine: mine };
  global.window = globalThis;
  global.document = { readyState: 'complete', addEventListener: () => {}, getElementById: () => null, dispatchEvent: () => {} };
  global.ClawTown = { storage: { get: () => null, set: () => true, del: () => {} }, game: { state: state, writeProfile: () => true } };
  global.ClawCloud = null;
  delete require.cache[require.resolve('../js/mine-link.js')];
  require('../js/mine-link.js');
  return { link: globalThis.MineLink, state: state };
}
{
  const { link } = freshLink({ ore: 0, rainbow: 0, items: [], next: 1,
    sets: [{ room: null, gear: [] }, { room: null, gear: [[1, 'mainecoon']] }, { room: {}, gear: [] }] });
  const m = link.mine();
  ok(m.sets[0] === null && m.sets[1] === null && m.sets[2] === null, 'room=null/빈 room 세트 → null 정리');
}
{
  const good = { room: { layout: { main_display: 'starter_shelf' }, plush: { main_display: ['mainecoon', null, null] }, partner: 'mainecoon' }, gear: [[1, 'mainecoon']] };
  const { link } = freshLink({ ore: 0, rainbow: 0, items: [], next: 1, sets: [good, null, null] });
  const m = link.mine();
  ok(m.sets[0] && JSON.stringify(m.sets[0].room) === JSON.stringify(good.room) && m.sets[0].gear.length === 1, '정상 세트 유지');
  ok(m.sets[1] === null && m.sets[2] === null, '빈 칸 유지');
}

/* ── 4) 화면 연결 확인 ── */
{
  const src = read('js/workshop.js');
  ok(/function oreTrades\(\)/.test(src) && /<h3>⛏️ 원석 교환<\/h3>/.test(src), '공방 재료 교환 탭에 원석 교환 섹션');
  ok(src.includes("button('ore-trade', i, '교환')") && src.includes('assets/mine/tiles/t03.webp') && src.includes('assets/mine/tiles/t09.webp'),
    '원석 교환 버튼 · 원석 아이콘 재사용');
  ok(src.includes('class="ws-pair"'), '원석 교환 줄 — 교환 전→후 아이콘 한 쌍');
  const wcss = read('css/workshop.css');
  ok(wcss.includes("[data-ws='ore-trade']") && wcss.includes('#bench .ws-pair img'), 'CSS — 원석 교환 버튼 색·아이콘 쌍');
  const my = read('js/myroom.js');
  ok(/function planSet\(/.test(my) && /function cutMessage\(/.test(my) && /function applyGearFromSet\(/.test(my), '프리셋 계획·경고·장신구 검증 함수');
  ok(/function ownsPresetItem\(/.test(my) && /presetDollCount\(/.test(my), '보유 검증 함수');
  const idx = read('index.html');
  ok(/js\/myroom\.js\?v=SubClean1/.test(idx) && /js\/workshop\.js\?v=CastlePuff1/.test(idx) &&
     /js\/workshop-core\.js\?v=PresetOreEx1/.test(idx) && /js\/workshop-data\.js\?v=Antique600/.test(idx) &&
     /js\/mine-link\.js\?v=AccRate1/.test(idx) && /js\/i18n-en\.js\?v=ConfessDex1/.test(idx) &&
     /css\/workshop\.css\?v=P1Glossary1/.test(idx), '캐시버스터 P1Glossary1 (+ workshop-core PresetOreEx1 · workshop-data Antique600 · mine-link MineP3Live1 · i18n-en MineRebal1)');
  const en = read('js/i18n-en.js');
  ok(en.includes('가구를 바꾸면 진열장 칸이 좁아져 인형 {0}마리가 진열에서 빠져요.') && en.includes('⛏️ Ore Exchange'), 'EN 번역 추가');
}

console.log('PASS ' + n + ' checks');
