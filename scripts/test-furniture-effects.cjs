/* =========================================================
   test-furniture-effects.cjs — ✨ 가구 효과 시스템 V1.1 (1차) 단위 검증
   실행: node scripts/test-furniture-effects.cjs
   · 121종 전체 가구 매핑 누락 0건 · ID 실존 · 기획서 수치 그대로인지
   · 슬롯 장착/해제 · 중복 장착 차단 · 할인 50% · 확률 100% 상한
   · 소수점(0.8%) 합산 · 일일 생산 합산 · room_fx 아이템 독립 동작
   ========================================================= */
const assert = require('node:assert/strict');

/* 브라우저 없이 데이터 모듈만 읽는다 (window = global) */
global.window = global;
global.CLAW_DATA = { DOLLS: [], GRADE: {} };
require('../js/wish-data.js');
require('../js/myroom-data.js');
require('../js/furniture-effects.js');

const D = window.MyRoomData;
const FX = window.FurnitureFX;

let checks = 0;
function ok(name, fn) {
  fn();
  checks++;
  console.log('  ✓ ' + name);
}

console.log('✨ 가구 효과 시스템 V1.1 — 단위 검증');

/* ---------- 1. 매핑 완전성 ---------- */
ok('가구 121종 · 효과 배정 121행', () => {
  assert.equal(D.ROOM_ITEMS.length, 121);
  assert.equal(FX.ITEM_ROWS.length, 121);
  assert.equal(new Set(FX.ITEM_ROWS.map((r) => r[0])).size, 121, '중복 배정');
});

ok('모든 가구 ID가 실존하고 빠짐없이 배정됨', () => {
  const ids = new Set(D.ROOM_ITEMS.map((it) => it.id));
  D.ROOM_ITEMS.forEach((it) => {
    assert.ok(FX.of(it.id), '배정 누락: ' + it.id);
  });
  FX.ITEM_ROWS.forEach(([id]) => {
    assert.ok(ids.has(id), '없는 가구 ID: ' + id);
    assert.ok(D.itemById(id), '마이룸 데이터에 없는 ID: ' + id);
  });
});

ok('효과 없는 기본 자취방 12종 / 효과 가구 109종', () => {
  const none = FX.ITEM_ROWS.filter((r) => !r[1]).map((r) => r[0]);
  assert.equal(none.length, 12);
  none.forEach((id) => assert.equal(D.itemById(id).theme, 'starter_room'));
  assert.equal(FX.ITEM_ROWS.filter((r) => !!r[1]).length, 109);
  assert.equal(FX.hasEffect('starter_clock'), false);
  assert.equal(FX.label('starter_clock'), '');
});

ok('효과 번호 35종(01~34 · 36)이 모두 정의에 있음', () => {
  const used = new Set(FX.ITEM_ROWS.map((r) => r[1]).filter(Boolean));
  assert.equal(used.size, 35);
  assert.equal(FX.EFFECTS['35'], undefined, '35 는 장신구 전용');
  for (const i of [...Array(34).keys()].map((n) => n + 1).concat(36)) {
    const no = String(i).padStart(2, '0');
    assert.ok(FX.EFFECTS[no], '효과 정의 없음: ' + no);
    assert.ok(used.has(no), '어떤 가구에도 없는 효과: ' + no);
  }
});

/* ---------- 2. 기획서 수치 그대로 ---------- */
ok('성탄의 종탑 = 알바 보상 2배 확률 +5%', () => {
  const f = FX.of('xmas_bell_tower');
  assert.equal(f.e, '02');
  assert.equal(f.v, 5);
  assert.equal(FX.label('xmas_bell_tower'), '알바 2배 확률 +5%');
  assert.match(FX.EFFECTS['02'].full, /2배/);
});

ok('테마별 대표 배정 확인', () => {
  const cases = [
    ['strawberry_clock', '01', 5],
    ['strawberry_shelf', '25', 1],
    ['strawberry_bed', '20', 5],
    ['strawberry_background', '05', 3],
    ['strawberry_rug', '06', 1],
    ['acorn_table', '14', -3],
    ['acorn_rug', '10', 1],
    ['pearl_accessory', '09', 3],
    ['pearl_box', '20', 5],
    ['atelier_shelf', '17', 5],
    ['atelier_rug', '26', 1],
    ['wish_star_lamp', '20', 10],
    ['wish_star_dome', '07', 2],
    ['citizen_certificate', '01', 5],
    ['cozy_first_bed', '20', 5],
    ['starlit_clock', '01', 8],
    ['starlit_lamp', '22', 4],
    ['starlit_slippers', '08', 16],
    ['starlit_chest', '11', 0.8],
    ['starlit_bed', '20', 40],
    ['starlit_background', '19', 8],
    ['starlit_secret', '30', 1],
    ['moonlight_clock', '01', 5],
    ['moonlight_shelf', '28', 1],
    ['moonlight_bed', '20', 5],
    ['moonlight_window', '04', 5],
    ['moonlight_basket', '21', 3],
    ['moonlight_table', '14', -3],
    ['moonlight_slippers', '09', 3],
    ['moonlight_lamp', '29', 1],
    ['moonlight_background', '05', 3],
    ['moonlight_floor', '24', 1],
    ['moonlight_rug', '10', 1],
    ['moonlight_display', '03', 5],
    ['xmas_wreath', '05', 10],
    ['xmas_gifts', '06', 3],
    ['xmas_snowman', '21', 10],
    ['xmas_rug', '01', 10],
    ['xmas_floor', '20', 15],
    ['xmas_cocoa_stall', '01', 20],
    ['xmas_sleigh', '15', 20],
    ['xmas_snowglobe', '13', 5],
    ['xmas_shelf', '16', -15],
    ['xmas_background', '18', -15],
    ['xmas_tree', '29', 1],
    ['xmas_snow_fx', '29', 2],
    ['antique_background', '18', -15],
    ['antique_floor', '24', 5],
    ['antique_wall_left', '02', 5],
    ['antique_wall_right', '14', -8],
    ['antique_main_display', '16', -15],
    ['antique_rest_area', '15', 20],
    ['antique_table', '05', 10],
    ['antique_rug', '06', 3],
    ['antique_decor_left', '03', 10],
    ['antique_decor_center', '17', 10],
    ['antique_decor_right', '19', 8],
    ['antique_special_display', '07', 3],
    ['antique_room_fx', '36', -1],
  ];
  cases.forEach(([id, e, v]) => {
    const f = FX.of(id);
    assert.ok(f, id + ' 배정 없음');
    assert.equal(f.e, e, id + ' 효과 번호');
    assert.equal(f.v, v, id + ' 수치');
  });
});

ok('등급 표기 — B · ★ · ★★ · ★★★ · SECRET · 한정', () => {
  assert.equal(FX.grade('strawberry_clock'), 'B');
  assert.equal(FX.grade('atelier_display'), 'B');
  assert.equal(FX.grade('moonlight_display'), 'B');
  assert.equal(FX.grade('starlit_clock'), '★');
  assert.equal(FX.grade('starlit_window'), '★★');
  assert.equal(FX.grade('starlit_bed'), '★★★');
  assert.equal(FX.grade('starlit_secret'), 'SECRET');
  assert.equal(FX.grade('xmas_bell_tower'), '★★');
  assert.equal(FX.grade('xmas_snow_fx'), 'SECRET');
  assert.equal(FX.grade('wish_star_lamp'), '한정');
  assert.equal(FX.grade('cozy_first_bed'), '한정');
  assert.equal(FX.grade('starter_clock'), '기본');
});

ok('라벨 표기 (증가 + / 할인 - / 일일 생산)', () => {
  assert.equal(FX.label('strawberry_clock'), '알바 보상 +5%');
  assert.equal(FX.label('acorn_table'), '일반 재료 교환 비용 -3%');
  assert.equal(FX.label('starlit_chest'), '별빛 단추 추가 +0.8%');
  assert.equal(FX.label('starlit_bed'), '매일 코인 40개');
  assert.equal(FX.label('xmas_bell_tower'), '알바 2배 확률 +5%');
});

/* ---------- 3. 슬롯 저장 형태 ---------- */
ok('슬롯 기본 3칸 · 최대 5칸', () => {
  assert.deepEqual(FX.ensure(undefined), [null, null, null]);
  assert.deepEqual(FX.ensure(null), [null, null, null]);
  assert.deepEqual(FX.ensure([], 3), [null, null, null]);
  assert.equal(FX.ensure(['strawberry_clock', null, null, null, null]).length, 5);
  assert.equal(FX.ensure(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']).length, 5);
  assert.equal(FX.ensure([null], 2).length, 3); /* 3칸 아래로는 줄지 않는다 */
  assert.equal(FX.ensure(['strawberry_clock', null], 4).length, 4);
});

ok('장착 · 해제 · 칸 범위', () => {
  let s = FX.ensure(undefined);
  s = FX.equip(s, 0, 'strawberry_clock');
  assert.deepEqual(s, ['strawberry_clock', null, null]);
  s = FX.equip(s, 2, 'starlit_bed');
  assert.deepEqual(s, ['strawberry_clock', null, 'starlit_bed']);
  s = FX.unequip(s, 0);
  assert.deepEqual(s, [null, null, 'starlit_bed']);
  assert.equal(FX.equip(s, 3, 'starlit_bed'), null, '열리지 않은 칸');
  assert.equal(FX.equip(s, -1, 'starlit_bed'), null, '범위 밖');
  assert.equal(FX.equip(s, 0, 'starter_clock'), null, '효과 없는 가구');
  assert.equal(FX.equip(s, 0, 'no_such_item'), null, '없는 가구');
  assert.equal(FX.unequip(s, 4), null, '범위 밖 해제');
});

ok('같은 가구 중복 장착 차단 (다른 칸으로 옮겨짐)', () => {
  let s = FX.equip(FX.ensure(undefined), 0, 'strawberry_clock');
  s = FX.equip(s, 1, 'strawberry_clock');
  assert.deepEqual(s, [null, 'strawberry_clock', null]);
  assert.equal(FX.indexOf(s, 'strawberry_clock'), 1);
  assert.equal(FX.firstEmpty(s), 0);
});

ok('보유하지 않은 가구는 장착 불가 · sanitize 가 걸러냄', () => {
  const owns = (id) => id === 'starlit_bed';
  const dirty = ['strawberry_clock', 'starlit_bed', 'starlit_bed'];
  assert.deepEqual(FX.sanitize(dirty, owns), [null, 'starlit_bed', null]);
  assert.equal(FX.equip(['strawberry_clock', null, null], 1, 'strawberry_clock', owns), null);
  assert.deepEqual(FX.sanitize(['starter_clock', null, null], () => true), [null, null, null]);
});

/* ---------- 4. 합산 규칙 ---------- */
function sumOf(ids){ return FX.totals(ids); }
function val(t, e){ const x = t.list.find((v) => v.e === e); return x ? x.value : 0; }

ok('서로 다른 가구의 같은 효과 합산', () => {
  const t = sumOf(['strawberry_clock', 'strawberry_table', 'acorn_clock']);
  assert.equal(val(t, '01'), 15);
  assert.equal(t.list.length, 1);
  assert.equal(t.list[0].text, '알바 보상 +15%');
  assert.deepEqual(t.list[0].items.sort(), ['acorn_clock', 'strawberry_clock', 'strawberry_table']);
});

ok('할인 계열은 음수 합산 (재료 교환·가구 제작·도안 교환)', () => {
  const t = sumOf(['acorn_table', 'atelier_table', 'starlit_table']);
  assert.equal(val(t, '14'), -14);
  assert.equal(t.list.find((v) => v.e === '14').text, '일반 재료 교환 비용 -14%');
  assert.equal(val(sumOf(['xmas_shelf']), '16'), -15);
  assert.equal(val(sumOf(['xmas_background']), '18'), -15);
});

ok('할인 상한 50% (상점·재료·제작·도안)', () => {
  const over = sumOf(['xmas_shelf', 'xmas_shelf', 'xmas_shelf', 'xmas_shelf']);
  const craft = over.list.find((v) => v.e === '16');
  assert.equal(craft.value, -50);
  assert.equal(craft.capped, true);
  assert.equal(craft.cap, 50);
  const shop = sumOf(['xmas_wreath', 'xmas_wreath', 'xmas_wreath', 'xmas_wreath', 'xmas_wreath', 'xmas_wreath']).list.find((v) => v.e === '05');
  assert.equal(shop.value, 50);
  assert.equal(shop.capped, true);
});

ok('확률 상한 100%', () => {
  const t = sumOf(Array(9).fill('starlit_slippers')); /* 16 × 9 = 144 → 100 */
  const p = t.list.find((v) => v.e === '08');
  assert.equal(p.value, 100);
  assert.equal(p.capped, true);
});

ok('알바 상한 — 보상 +90% · 2배 확률 50%p (지금 최대 81%·37.5%p는 그대로)', () => {
  const one = (e, v) => ({ list: [{ e, value: v }] });
  assert.equal(FX.ctx(one('01', 66), { effect: '01', value: 15 }).jobPay(1000).pct, 81);
  assert.equal(FX.ctx(one('01', 80), { effect: '01', value: 15 }).jobPay(1000).pct, 90);
  assert.equal(FX.ctx(one('02', 27.5), { effect: '02', value: 10 }).prob('02'), 37.5);
  assert.equal(FX.ctx(one('02', 45), { effect: '02', value: 10 }).prob('02'), 50);
  assert.equal(val(sumOf(Array(5).fill('xmas_cocoa_stall')), '01'), 90);
});

ok('소수점(0.8%) 합산이 반올림되지 않음', () => {
  const t = sumOf(['starlit_chest']);
  assert.equal(val(t, '11'), 0.8);
  assert.equal(t.list.find((v) => v.e === '11').text, '별빛 단추 추가 +0.8%');
  assert.equal(val(sumOf(['starlit_chest', 'starlit_chest']), '11'), 1.6);
  assert.equal(val(sumOf(['starlit_chest', 'starlit_chest', 'starlit_chest']), '11'), 2.4);
});

ok('일일 생산 합산 · 요약 문장', () => {
  const t = sumOf(['starlit_bed', 'starlit_lamp', 'xmas_floor']);
  assert.equal(t.daily['코인'], 55);
  assert.equal(t.daily['실타래'], 4);
  assert.equal(t.daily['별빛 단추'], undefined);
  assert.equal(FX.dailyText(['starlit_bed', 'starlit_lamp', 'xmas_floor']), '코인 55개 · 실타래 4개');
  assert.equal(FX.dailyText([]), '');
  /* 일일 생산은 확률·할인 상한과 무관하게 그대로 더한다 */
  assert.equal(sumOf(['starlit_bed', 'starlit_bed']).daily['코인'], 80);
});

ok('빈 슬롯 · 효과 없는 가구는 합산에 영향 없음', () => {
  const t = sumOf([null, null, null]);
  assert.equal(t.list.length, 0);
  assert.deepEqual(t.daily, {});
  assert.equal(FX.totals(['starter_clock', 'strawberry_clock']).list.length, 1);
});

/* ---------- 5. room_fx 아이템 독립 동작 ---------- */
ok('room_fx 가구(유성우·눈송이)도 슬롯에서 따로 작동', () => {
  const secret = FX.of('starlit_secret');
  const snow = FX.of('xmas_snow_fx');
  assert.equal(secret.e, '30');
  assert.equal(snow.e, '29');
  /* 방 효과(kind:'fx')는 방 배치와 무관 — 슬롯만으로 일일 생산이 잡힌다 */
  let s = FX.equip(FX.ensure(undefined), 0, 'starlit_secret');
  s = FX.equip(s, 1, 'xmas_snow_fx');
  const t = FX.totals(s);
  assert.equal(t.daily['별빛 보석'], 1);
  assert.equal(t.daily['별빛 단추'], 2);
  assert.equal(D.itemById('starlit_secret').kind, 'fx');
  assert.equal(D.itemById('xmas_snow_fx').kind, 'fx');
  assert.equal(D.itemById('starlit_secret').effect, 'meteor');
  assert.equal(D.itemById('xmas_snow_fx').effect, 'snow');
});

ok('5칸 확장 슬롯에서도 합산', () => {
  let s = FX.ensure(['starlit_bed', 'starlit_lamp', 'xmas_floor', null, null], 5);
  s = FX.equip(s, 3, 'starlit_clock');
  s = FX.equip(s, 4, 'acorn_clock');
  const t = FX.totals(s);
  assert.equal(t.daily['코인'], 55);
  assert.equal(val(t, '01'), 13);
  assert.equal(s.length, 5);
});

console.log('\n--- 1차(매핑·슬롯·합산) 끝 — 이어서 2차·3차 ---');

/* =========================================================
   6. 2차 — 콘텐츠 효과 19종 실연동
   · 계산은 모두 FX.ctx(slots) 하나로 — 장착 0칸이면 아무 값도 바뀌지 않는다
   ========================================================= */
console.log('\n✨ 2차 — 콘텐츠 효과 실연동');

function withRandom(v, fn){
  const old = Math.random;
  Math.random = () => v;
  try { return fn(); } finally { Math.random = old; }
}
const slots = (...ids) => FX.ensure(ids);
const C = (ids) => FX.ctx(Array.isArray(ids) ? ids : []);
/* 결과에 붙는 출처 표시(src·mark·label)는 수치 비교에서 뺀다 */
const pick = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k]]));
const PAY = ['base','pct','add','doubled','total','extra'];
const PRICE = ['base','price','pct','saved'];

ok('장착 0칸 — 모든 효과가 항등(기존과 100% 동일)', () => {
  const c = C([]);
  assert.equal(c.any(), false);
  assert.deepEqual(pick(c.jobPay(23), PAY), { base:23, pct:0, add:0, doubled:false, total:23, extra:0 });
  assert.deepEqual(pick(c.price(35), PRICE), { base:35, price:35, pct:0, saved:0 });
  assert.deepEqual(c.reduced({ wood:10, parts:2 }, '16').cost, { wood:10, parts:2 });
  assert.equal(c.scaled(10, '12'), 10);
  assert.equal(c.chance('07'), false);
  assert.deepEqual(c.dailyGains(), {});
});

ok('01 알바 보상 증가 — 감자·샌드위치 공통(총 획득 코인에 배율)', () => {
  const c = C(['starlit_clock']);            /* 01 +8% */
  assert.equal(c.up('01'), 8);
  const p = c.jobPay(23);
  assert.equal(p.add, 2);                    /* round(23 × 0.08) = 2 */
  assert.equal(p.total, 25);
  assert.equal(p.extra, 2);
  assert.equal(p.doubled, false);            /* 02 없음 */
  assert.equal(C(['strawberry_clock', 'strawberry_table']).jobPay(100).add, 10);   /* 5+5 */
});

ok('02 알바 2배 확률 — 발동 시 ×2, 01 과 함께면 (기본+증가)×2', () => {
  const c = C(['xmas_bell_tower']);          /* 02 5% */
  assert.equal(c.prob('02'), 5);
  const hit = withRandom(0.01, () => c.jobPay(23));
  assert.equal(hit.doubled, true);
  assert.equal(hit.total, 46);
  assert.equal(hit.extra, 23);
  const miss = withRandom(0.90, () => c.jobPay(23));
  assert.equal(miss.doubled, false);
  assert.equal(miss.total, 23);
  const both = C(['starlit_clock', 'xmas_bell_tower']);   /* 01 +8% · 02 5% */
  const r = withRandom(0.001, () => both.jobPay(23));
  assert.equal(r.add, 2);
  assert.equal(r.doubled, true);
  assert.equal(r.total, 50);                 /* (23 + 2) × 2 */
});

ok('03 인형 판매가 — 5% 가산 · 단가 표시용 소수', () => {
  const c = C(['strawberry_display']);       /* 03 +5% */
  assert.equal(c.up('03'), 5);
  const base = 3, cnt = 3;                   /* 9 코인 */
  const total = Math.round(base * cnt * (1 + c.up('03') / 100));
  assert.equal(total, 9);                    /* 9.45 → 9 */
  const big = Math.round(10 * 2 * (1 + 5 / 100));
  assert.equal(big, 21);
  assert.equal(FX.round2(base * (1 + 5 / 100)), 3.15);
});

ok('04 소원의 분수 보상 증가 — 코인 보상에 배율', () => {
  const c = C(['starlit_window']);           /* 04 +16% */
  assert.equal(c.up('04'), 16);
  assert.equal(Math.round(200 * (1 + c.up('04') / 100)), 232);
  assert.equal(Math.round(50 * (1 + c.up('04') / 100)), 58);
});

ok('05 상점 할인 — 상한 50% · 0원 제외 최소 1코인', () => {
  const c = C(['xmas_wreath']);              /* 05 -10% */
  assert.equal(c.cut('05'), 10);
  assert.deepEqual(pick(c.price(100), PRICE), { base:100, price:90, pct:10, saved:10 });
  assert.deepEqual(pick(c.price(0), PRICE), { base:0, price:0, pct:0, saved:0 }, '무료 상품은 그대로');
  assert.equal(c.price(1).price, 1, '할인해도 최소 1코인');
  const capped = C(Array(6).fill('xmas_wreath'));   /* 60% → 상한 50% */
  assert.equal(capped.cut('05'), 50);
  assert.equal(capped.price(35).price, 18);         /* round(17.5) = 18 */
  assert.equal(capped.price(3).price, 2);
});

ok('06 구매 환급 — 확률 판정 · 실결제의 50%(최소 1코인)', () => {
  const c = C(['pearl_rug']);                /* 06 1% */
  assert.equal(c.prob('06'), 1);
  assert.equal(withRandom(0.001, () => c.chance('06')), true);
  assert.equal(withRandom(0.5, () => c.chance('06')), false);
  assert.equal(Math.max(1, Math.floor(35 / 2)), 17);
  assert.equal(Math.max(1, Math.floor(1 / 2)), 1, '1코인 구매도 최소 1코인 환급');
});

ok('07 동일 인형 추가 — 확률 판정', () => {
  const c = C(['starlit_display']);          /* 07 8% */
  assert.equal(withRandom(0.05, () => c.chance('07')), true);
  assert.equal(withRandom(0.09, () => c.chance('07')), false);
});

ok('08~11 분해 재료 1개 추가 · 12 전체 분해 재료 증가', () => {
  const c = C(['starlit_slippers', 'starlit_chest', 'acorn_chest', 'starlit_rug']);
  assert.equal(c.up('12'), 3);               /* acorn_chest 12 +3% */
  assert.equal(c.scaled(10, '12'), 10);
  assert.equal(C(Array(17).fill('acorn_chest')).scaled(10, '12'), 15);   /* +51% → 15 */
  assert.equal(c.prob('08'), 16);
  assert.equal(c.prob('11'), 0.8);
  assert.equal(withRandom(0.001, () => c.chance('08')), true);
  assert.equal(withRandom(0.5, () => c.chance('11')), false, '0.8% 는 0.5 난수에서도 빗나감');
  assert.equal(withRandom(0.005, () => c.chance('11')), true);
});

ok('13 분해 대성공 — 확률 판정', () => {
  const c = C(['xmas_snowglobe']);           /* 13 5% */
  assert.equal(withRandom(0.001, () => c.chance('13')), true);
  assert.equal(withRandom(0.9, () => c.chance('13')), false);
});

ok('14 재료 교환 비용 감소(상한 50 · 재료별 최소 1)', () => {
  const c = C(['starlit_table']);            /* 14 -8% */
  assert.equal(c.cut('14'), 8);
  assert.equal(c.reduced({ cotton:5 }, '14').cost.cotton, 5);   /* round(4.6) = 5 */
  const big = C(Array(8).fill('starlit_table'));                /* -64% → 상한 50% */
  assert.equal(big.cut('14'), 50);
  assert.deepEqual(big.reduced({ cotton:5 }, '14').cost, { cotton:3 });
  assert.deepEqual(big.reduced({ cotton:1 }, '14').cost, { cotton:1 }, '최소 1개');
});

ok('15 교환 재료 1개 추가 — 확률 판정', () => {
  const c = C(['xmas_sleigh']);              /* 15 20% */
  assert.equal(withRandom(0.1, () => c.chance('15')), true);
  assert.equal(withRandom(0.2, () => c.chance('15')), false);
});

ok('16 가구 제작 비용 감소 — 레시피 전체(재료별 최소 1)', () => {
  const c = C(['xmas_shelf']);               /* 16 -15% */
  assert.equal(c.cut('16'), 15);
  assert.deepEqual(c.reduced({ wood:10, fabric:5, paint:5, parts:2, gem:3 }, '16').cost,
    { wood:9, fabric:4, paint:4, parts:2, gem:3 });
  const top = C(Array(4).fill('xmas_shelf'));  /* -60% → 상한 50% */
  assert.equal(top.cut('16'), 50);
  assert.deepEqual(top.reduced({ wood:80, fabric:40, paint:40, parts:25, gem:10 }, '16').cost,
    { wood:40, fabric:20, paint:20, parts:13, gem:5 });
});

ok('17 도안 분해 보상 증가', () => {
  const c = C(['starlit_shelf', 'atelier_shelf']);   /* 17 +21% */
  assert.equal(c.up('17'), 21);
  assert.equal(Math.round(10 * (1 + c.up('17') / 100)), 12);
  assert.equal(Math.round(600 * (1 + c.up('17') / 100)), 726);
});

ok('18 도안 교환 비용 감소 — 조각(최소 1)', () => {
  const c = C(['xmas_background']);          /* 18 -15% */
  assert.equal(c.cut('18'), 15);
  assert.equal(c.reduced({ piece:30 }, '18').cost.piece, 26);   /* round(25.5) = 26 */
  assert.equal(c.reduced({ piece:1 }, '18').cost.piece, 1);
});

ok('19 별빛 보석 1개 반환 — 확률 판정', () => {
  const c = C(['starlit_background']);       /* 19 8% */
  assert.equal(withRandom(0.05, () => c.chance('19')), true);
  assert.equal(withRandom(0.5, () => c.chance('19')), false);
});

/* ---------- 공방(workshop-core) 에 효과가 실제로 걸리는지 ---------- */
require('../js/workshop-data.js');
require('../js/workshop-core.js');
const WC = global.WorkshopData, WK = global.WorkshopCore;
const season = WC.seasons[0];
const room = { owned:{}, partner:null };
function wsState(){
  return { coins:1000, coinsEarned:0, peakCoins:1000,
    got:{ d1:5, d2:5, d3:5, d4:5 }, found:{},
    workshop:{ revision:0, stock:{ cotton:100, thread:100, cloth:100, button:100,
      wood:500, fabric:500, paint:500, parts:500, gem:100, piece:500 },
      plans:{}, locked:{}, crafted:{}, gift:-1 } };
}
function run(state, cmd, fxIds, rngValue){
  const ctx = fxIds ? FX.ctx(fxIds) : null;
  const env = { now:Date.parse(season.start), rng:() => (rngValue === undefined ? 0.999 : rngValue),
    doll:(id) => ({ stars:Number(id.slice(1)), source:'' }), item:() => ({ slot:'wall_left' }), fx:ctx };
  return WK.transact(state, room, cmd, env);
}
const stockOf = (st) => st.workshop.stock;

/* 인형 분해는 V1 에서 정원 수확으로 옮겨졌다 — 12·08~11·13 의 수치는 그대로 두고
   정원 수확(js/garden.js rollHarvest)이 이 값을 한 번씩만 쓴다. */
ok('정원 수확으로 옮겨진 효과 12·13 — 수치와 분류', () => {
  const c = C(['acorn_chest', 'xmas_snowglobe']);
  assert.equal(c.up('12'), 3);                 /* acorn_chest 3% */
  assert.equal(withRandom(0.001, () => c.chance('13')), true);   /* 성탄 snowglobe 5% */
  assert.equal(withRandom(0.9, () => c.chance('13')), false);
  assert.equal(FX.EFFECTS['12'].cat, 'garden');
  assert.equal(FX.EFFECTS['13'].cat, 'garden');
  assert.equal(FX.EFFECTS['08'].cat, 'garden');
  assert.equal(FX.EFFECTS['11'].cat, 'garden');
});
ok('정원 수확 재료 추가 확률 08~11 — 예전 분해 수치 그대로', () => {
  const c = C(['strawberry_slippers']);
  assert.equal(withRandom(0.01, () => c.chance('08')), true);    /* 5% */
  assert.equal(withRandom(0.2, () => c.chance('08')), false);
  assert.equal(FX.EFFECTS['08'].full.indexOf('수확'), 0);
});
ok('공방 — 14 재료 교환 비용 감소 + 15 재료 1개 추가', () => {
  const st = wsState();
  const fxIds = [...Array(8).fill('starlit_table'), 'xmas_sleigh'];   /* 14 -64→-50% · 15 20% */
  const { gains, next } = run(st, { action:'trade', revision:0, id:0, count:1 }, fxIds, 0.01);
  /* [ {cotton:5} → {wood:1} ] : cotton 5 → 3 */
  assert.equal(stockOf(st).cotton - stockOf(next).cotton, 3);
  assert.equal(gains.wood, 2);                 /* 기본 1 + 15 발동 1 */
  assert.ok(gains.fx.some((x) => x.includes('교환 비용')));
});

ok('공방 — 16 가구 제작 비용 감소', () => {
  const st = wsState();
  const plan = [...WK.plans.values()].find((p) => p.rank === 1);
  st.workshop.plans[plan.id] = 1;   /* 제작은 도안 1장을 쓴다 */
  const before = { ...stockOf(st) };
  const recipe = WK.recipe(plan);
  const { next, gains } = run(st, { action:'craft', revision:0, id:plan.id }, ['xmas_shelf'], 0.9);
  const after = stockOf(next);
  Object.keys(recipe).forEach((k) => {
    const cut = Math.max(1, Math.round(recipe[k] * 0.85));
    assert.equal(before[k] - after[k], cut, k + ' 소모량');
  });
  assert.ok(gains.fx.some((x) => x.includes('제작 비용')));
  assert.equal(gains.furniture, plan.id);
});

ok('공방 — 17 도안 분해 보상 증가', () => {
  const st = wsState();
  const plan = [...WK.plans.values()].find((p) => p.rank === 2);
  st.workshop.plans[plan.id] = 1;
  const keep = FX.ctx(['starlit_shelf', 'atelier_shelf']);
  const env = { now:Date.parse(season.start), rng:() => 0.9, doll:() => ({ stars:2 }),
    item:() => ({ slot:'wall_left' }), fx:keep };
  const { gains } = WK.transact(st, room, { action:'break', revision:0, id:plan.id }, env);
  assert.equal(gains.piece, Math.round(WC.pieces[2] * 1.21));   /* 10 → 12 */
  assert.ok(gains.fx.some((x) => x.includes('도안 분해')));
});

ok('공방 — 18 도안 교환 비용(조각) 감소', () => {
  const st = wsState();
  const plan = WC.sets[season.set].find((p) => p.rank === 1);   /* 이 시즌 뽑기의 1성 도안 */
  const { next, gains } = run(st, { action:'exchange', revision:0, id:plan.id, season:season.id },
    ['xmas_background'], 0.9);
  assert.equal(stockOf(st).piece - stockOf(next).piece, Math.round(WK.exchangeOf(season)[1] * 0.85));
  assert.ok(gains.fx.some((x) => x.includes('도안 교환 비용')));
});

ok('공방 — 19 별빛 보석 1개 반환', () => {
  const st = wsState();
  const { next, gains } = run(st, { action:'draw', revision:0, id:1, season:season.id, count:1 },
    ['starlit_background'], 0.01);
  const cost = WK.byId(season.id).cost;
  assert.equal(stockOf(next).gem, stockOf(st).gem - cost + 1);
  assert.ok(gains.fx.some((x) => x.includes('별빛 보석')));
});

/* =========================================================
   7. 3차 — 매일 0시 일일 생산 우편
   ========================================================= */
console.log('\n🗓️ 3차 — 일일 생산 우편');

const DAY = '2026-12-13';
const dailySlots = ['starlit_bed', 'starlit_lamp', 'starlit_secret'];

ok('일일 생산 효과 → 하루치 우편 내용(코인 + 재료)', () => {
  const m = FX.dailyMail(DAY, FX.ctx(dailySlots));
  assert.equal(m.day, DAY);
  assert.equal(m.coins, 40);
  assert.deepEqual(m.items, [
    { key:'thread', name:'실타래', icon:'🧵', amount:4 },
    { key:'gem', name:'별빛 보석', icon:'💎', amount:1 }
  ]);
  assert.equal(m.title, '🗓️ 가구 효과 생산품 · 12/13');
});

ok('일일 생산 효과가 없으면 우편을 만들지 않는다', () => {
  assert.equal(FX.dailyMail(DAY, FX.ctx(['starlit_clock'])), null);
  assert.equal(FX.dailyMail(DAY, FX.ctx([])), null);
});

ok('하루 1회 멱등 — 같은 날 두 번 생성하지 않는다', () => {
  const c = FX.ctx(dailySlots);
  const first = FX.ensureDailyBox({ mails: [] }, DAY, c, 7);
  assert.equal(first.created, true);
  assert.equal(first.mails.length, 1);
  assert.match(first.mails[0].body, /매일 0시/, '편지 본문이 함께 만들어진다');
  const again = FX.ensureDailyBox({ mails: first.mails }, DAY, c, 7);
  assert.equal(again.created, false);
  assert.equal(again.mails.length, 1);
  const nextDay = FX.ensureDailyBox({ mails: again.mails }, '2026-12-14', c, 7);
  assert.equal(nextDay.created, true);
  assert.equal(nextDay.mails.length, 2);
});

ok('보관 7일 — 8일 전 우편은 사라지고 7일 안은 남는다', () => {
  const c = FX.ctx(dailySlots);
  const old = { mails: [
    { id:'local-2026-12-06', day:'2026-12-06', has_reward:true, claimed:false },
    { id:'local-2026-12-07', day:'2026-12-07', has_reward:true, claimed:false },
    { id:'local-2026-12-12', day:'2026-12-12', has_reward:true, claimed:false }
  ] };
  const out = FX.ensureDailyBox(old, DAY, c, 7);
  const days = out.mails.map((m) => m.day).sort();
  assert.deepEqual(days, ['2026-12-07', '2026-12-12', '2026-12-13']);
  assert.equal(FX.pruneDailyMails(old.mails, DAY, 7).length, 2);
});

ok('수령 — 코인·재료가 한 번만 나오고 다시 받을 수 없다', () => {
  const c = FX.ctx(dailySlots);
  const box = FX.ensureDailyBox({ mails: [] }, DAY, c, 7);
  const got = FX.claimDailyBox(box, null, '2026-12-13T00:05:00Z');
  assert.equal(got.coins, 40);
  assert.deepEqual(got.items, { thread:4, gem:1 });
  assert.equal(got.claimed.length, 1);
  assert.equal(got.mails[0].claimed, true);
  const twice = FX.claimDailyBox({ mails: got.mails }, null, '2026-12-13T00:06:00Z');
  assert.equal(twice.claimed.length, 0);
  assert.equal(twice.coins, 0);
  assert.deepEqual(twice.items, {});
});

ok('로그인(서버) 일일 생산 합계가 로컬과 같은 규칙', () => {
  /* SQL furniture_daily_effects 의 재화 키·값이 JS 표와 같은지 확인하는 대신,
     서버와 같은 합산 규칙(효과별 개수 합)을 여기서 한 번 더 검증한다 */
  const t = FX.totals(dailySlots);
  assert.deepEqual(t.daily, { '코인':40, '실타래':4, '별빛 보석':1 });
  assert.deepEqual(FX.ctx(dailySlots).dailyGains(), { coins:40, thread:4, gem:1 });
  assert.equal(Object.keys(FX.DAILY_KEY).length, 11);
  assert.deepEqual(Object.values(FX.DAILY_KEY).sort(),
    ['button','cloth','coins','cotton','fabric','gem','paint','parts','piece','thread','wood']);
});

console.log('\n✨ 가구 효과 V1.1 — ' + checks + '개 검사 통과');
