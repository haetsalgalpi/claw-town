/* 숙련도 수치·계산·연결 검증 — 실행: node scripts/test-mastery.cjs */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const M = require('../js/mastery-data.js');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const ok = (c, m) => { assert.ok(c, m); n++; };

/* 점수표: 30칸, 0에서 시작, 단조 증가, 분야별로 서로 다른 배열 */
M.FIELDS.forEach(f => {
  const t = M.TABLES[f];
  eq(t.length, 30, f + ' 30칸'); eq(t[0], 0);
  for (let i = 1; i < 30; i++) ok(t[i] > t[i - 1], f + ' Lv.' + (i + 1));
  for (let lv = 1; lv <= 30; lv++) eq(M.levelOf(f, t[lv - 1]).level, lv, f + ' 경계 ' + lv);
  for (let lv = 2; lv <= 30; lv++) eq(M.levelOf(f, t[lv - 1] - 0.1).level, lv - 1, f + ' 직전 ' + lv);
});
ok(M.TABLES.mine !== M.TABLES.cook, '표가 서로 독립');
eq(M.FIELDS.map(f => M.TABLES[f][29]), [67620, 48000, 36000], '만렙 누적');
ok(M.levelOf('farm', 1e9).maxed);
eq(M.levelOf('nope', 1), null);
eq(M.levelOf('farm', 30), { level: 5, points: 30, maxed: false, into: 0, span: 21 });

/* 농사 */
eq([1, 2, 3, 4, 0, 5, 'x'].map(M.farmPoints), [1, 3, 9, 27, 0, 0, 0]);
const G = {}; vm.runInNewContext(read('js/garden-data.js'), { window: G, globalThis: G, module: undefined });
const D = G.GardenData;
ok(D && D.PLANTS.length === 24, '식물 24종');
const grade = id => (D.BY_ID[id] ? D.BY_ID[id].grade : '');
D.PLANTS.forEach(p => ok(M.FARM_RETRO[p.grade] > 0, p.id));
eq(M.farmRetro({ dex: { mini_sunflower: 2, rainbow_clover: 1, aurora_rose: 1, star_world_tree: 1, gone: 9 } }, grade), 2 + 3 + 9 + 27);
eq(M.farmRetro({ dex: { aurora_rose: 2 }, plots: [{ plant: 'aurora_rose', registered: true }, null, { plant: 'aurora_rose' }] }, grade), 9, '수확 전 꽃은 뺀다');
eq(M.farmRetro(null, grade), 0);

/* 광산 */
const run = o => M.minePoints(Object.assign({ mode: 'normal', stars: 0, base: 0, firstTarget: 35 }, o));
eq([1, 2, 3].map(s => run({ stars: s, base: 500 })), [20, 28, 40]);
eq([1, 2, 3].map(s => run({ mode: 'abyss', stars: s, base: 500 })), [24, 34, 48]);
eq(run({ base: 17 }), 0, '시작 직후 종료'); eq(run({ base: 18 }), 10);
eq(run({ stars: 1, base: 500, revived: true }), 20, '부활 판도 확정된 별대로');
eq(run({ stars: 3, base: 500, practice: true }), 0);
eq([0, 19, 1069, 2528].map(b => run({ mode: 'endless', base: b })), [0, 0, 53, 126]);
eq(run({ mode: 'other', base: 900 }), 0);
eq(run({ stars: 3, base: 500, flagged: true }), 0, '이상치 0점');

/* 요리 */
eq(M.cookPoints('dish', 90, true), 7.5); eq(M.cookPoints('sandwich', 60, true), 5); eq(M.cookPoints('potato', 28, true), 7);
eq(M.cookPoints('dish', 9999, true), 12.5, '상한'); eq(M.cookPoints('dish', 90, false), 0, '중도 포기');
eq(M.cookPoints('toString', 90, true), 0); eq(M.cookPoints('dish', -5, true), 0); eq(M.cookPoints('dish', NaN, true), 0);

/* 해금 조건 */
Object.keys(M.GATES).forEach(k => M.GATES[k].need.forEach((n, i, a) => ok(n >= 0 && n <= 30 && (!i || n >= a[i - 1]), k + ' ' + i)));
eq([M.GATES.plot.need.length, M.GATES.can.need.length, M.GATES.region.need.length], [9, 10, 6]);
D.SEEDS.forEach(s => ok(M.gateNeed('can', s.reqCanLv - 1) <= 14, s.name + ' 도달 가능'));
eq([M.gateNeed('plot', 3), M.gateNeed('can', 2), M.gateNeed('region', 9), M.gateNeed('x', 1)], [3, 3, 0, 0]);
eq(M.mineRetro({ n1_1: { stars: 3 }, n1_2: 1, h1_1: { stars: 2 }, x: 3, n1_3: null }), 40 + 20 + 34);
eq(M.openRegion({ n1_5: { stars: 1 }, n2_5: 2, n4_5: 3 }), 2); eq(M.openRegion(null), 0);

/* 연결부: 꺼짐 = 저장·지급 0, 로컬 미리 보기만 동작 */
function boot(host, search, game, enabled) {
  const saved = {}, toasts = [], els = ['farm', 'mine', 'cook'].map(f => ({ hidden: true, textContent: '', getAttribute: () => f }));
  let tick = null;
  const w = { ClawMasteryData: M, GardenData: D, ClawTown: {
    storage: { get: (k, d) => (k in saved ? JSON.parse(saved[k]) : d), set: (k, v) => { saved[k] = JSON.stringify(v); } },
    game: { state: game || {}, toast: t => toasts.push(t) } } };
  vm.runInNewContext(read('js/mastery.js').replace('ENABLED = false', 'ENABLED = ' + !!enabled), { window: w, location: { hostname: host, search }, URLSearchParams,
    document: { querySelectorAll: () => els }, setTimeout: fn => { tick = fn; return 1; } });
  return { m: w.ClawMastery, saved, toasts, els, flush: () => tick && tick() };
}
[['clawtown.example', '?mastery=1'], ['localhost', '']].forEach(([h, s]) => {
  const b = boot(h, s);
  eq(b.m.on, false, h + ' 꺼짐'); eq(b.m.harvest(4), 0); eq(b.m.job('dish', 90, true), 0); b.m.paint();
  eq(b.m.need('plot', 8), 0, '꺼지면 조건 없음'); eq(b.m.need('region', 5), 0); eq(Object.keys(b.saved).length, 0, '저장 없음'); ok(b.els.every(e => e.hidden), '표시 없음');
});
const p = boot('localhost', '?mastery=1', { garden: { dex: { mini_sunflower: 2 } } });
p.m.paint(); eq(p.els[0].textContent, '농사 Lv.1 · 2/3', '소급');
for (let i = 0; i < 9; i++) p.m.harvest(1);
p.m.mineRun({ mode: 'normal', stars: 3, base: 500 });
p.flush();
eq(p.toasts, ['⬆️ 농사 Lv.3 · 광산 Lv.5'], '여러 레벨·여러 분야를 한 번에');
for (let i = 0; i < 10; i++) p.m.job('sandwich', 40, true);
eq(JSON.parse(p.saved.masteryPreview).cook, 33, '소수 누적 오차 없음');
/* 켠 상태: 화면은 점수를 더하지 않고 서버 누적만 보여 준다 */
const s = boot('clawtown.example', '', {}, true);
eq([s.m.on, s.m.enabled, s.m.need('plot', 8)], [false, true, 0], '서버 값을 받기 전에는 꺼진 것과 같다'); eq(s.m.harvest(4), 0); eq(s.m.job('dish', 90, true), 0);
s.m.sync({}); eq(s.m.on, false); s.flush();   /* 빈 응답 뒤 첫 값에 레벨업 알림이 뜨면 안 된다 */
s.m.sync({ farm: 35, mine: 0, cook: 'x' }); s.flush();
eq([s.m.on, s.els[0].hidden], [true, false]); eq(s.els[0].textContent, '농사 Lv.5 · 5/21'); eq(s.m.harvest(4), 0, '켜져도 화면은 더하지 않는다'); eq(s.toasts, [], '첫 동기화는 알림 없음');
s.m.sync({ farm: 90 }); s.flush();
eq(s.toasts, ['⬆️ 농사 Lv.7']); eq(s.m.level('farm'), 7); eq(s.m.level('nope'), 0);
eq([s.m.need('plot', 5), s.m.need('plot', 6), s.m.need('can', 6), s.m.need('region', 5)], [0, 10, 9, 0]);
M.GATES.region.need = [0, 0, 5, 8, 12, 15];
s.m.sync({ region: 3 }); eq([s.m.need('region', 3), s.m.need('region', 4)], [0, 12], '조건을 넣어도 이미 열린 지역 유지'); s.flush();
M.GATES.region.need = [0, 0, 0, 0, 0, 0]; eq(Object.keys(s.saved).length, 0, '기기 저장 없음');
s.m.clear(); eq([s.m.on, s.m.level('farm'), s.m.need('plot', 8), s.els[0].hidden], [false, 0, 0, true], '로그아웃하면 꺼진다');
s.m.sync({ farm: 9000 }); s.flush(); eq([s.m.level('farm'), s.toasts.length], [23, 1], '다른 계정 첫 값도 알림 없음');
p.m.clear(); eq(p.m.on, true, '미리 보기는 그대로');
ok(!/ENABLED = true/.test(read('js/mastery.js')), '병합 기본값은 꺼짐');
console.log('mastery OK · ' + n + ' checks');
