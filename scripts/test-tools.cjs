/* 도구 레벨·스탯 검증 — 실행: node scripts/test-tools.cjs */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const eq = assert.deepStrictEqual, read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
new Function('window', read('js/garden-data.js') + ';')(globalThis);
const D = globalThis.GardenData || require('../js/garden-data.js'); globalThis.GardenData = D;
const T = require('../js/tools.js'), RICH = { level: 30, coins: 1e9, gem: 1e9, ore: 1e9, rainbow: 1e9, wood: 1e9, parts: 1e9 };
/* 비용 · 필요 레벨 */
T.IDS.forEach(id => {
  let c = null;
  for (let lv = 1; lv < 10; lv++) { const n = T.costOf(id, lv); if (c) assert.ok(n.need >= c.need && n.coins > c.coins, id + lv); c = n; }
  eq(T.costOf(id, 10), null);
});
for (let lv = 1; lv < 10; lv++) { const c = T.costOf('can', lv), g = D.canByLevel(lv + 1); eq([c.coins, c.gem, c.ore], [g.coins, g.gems, 0], '물뿌리개 비용은 지금 게임 값'); }
const M = require('../js/mastery-data.js');
(async () => {
for (let lv = 1; lv < 10; lv++) eq(T.costOf('can', lv).need, M.gateNeed('can', lv), '농사 조건 일치');
eq([{}, { level: 2 }, { coins: 9 }, { gem: 2 }].map(o => T.blocked('can', o.level ? 2 : 3, { ...RICH, ...o })), ['', 'level', 'coins', 'gem']);
eq([T.blocked('pickaxe', 10, RICH), T.blocked('cookware', 1, RICH), T.blocked('cookware', 2, { ...RICH, level: 2 }), T.blocked('pickaxe', 1, { ...RICH, ore: 3 })], ['max', '', 'level', 'ore']);
eq([T.blocked('pickaxe', 3, { ...RICH, rainbow: 4 }), T.blocked('cookware', 1, { ...RICH, wood: 13 }), T.blocked('cookware', 1, { ...RICH, parts: 6 })], ['rainbow', 'wood', 'parts']);
/* 재료 총합 */
eq(T.IDS.map(id => T.MATS.map(k => [1, 2, 3, 4, 5, 6, 7, 8, 9].reduce((a, lv) => a + T.costOf(id, lv)[k], 0))), [[158, 0, 0, 0, 0], [0, 1200, 110, 0, 0], [0, 0, 0, 700, 350]]);
/* 확정 배분표: 도구마다 상한 합 15 */
eq(T.IDS.map(id => T.TOOLS[id].stats.map(s => s.cap)), [[10, 3, 2], [3, 5, 7], [5, 6, 4]]);
eq(T.IDS.map(id => T.TOOLS[id].stats.map((s, i) => T.statValue(id, i, s.cap))), [[D.canByLevel(10).mul, 15, 10], [3, 5, 1.4], [5, 9, 4]], '최대 효과');
/* 전환: 기존 물뿌리개 유저의 성장 배율이 그대로 */
for (let lv = 1; lv <= 10; lv++) { const s = T.normalize('can', null, lv); eq([s.lv, T.left('can', s), T.statValue('can', 0, s.set[0]), s.free], [lv, 0, D.canByLevel(lv).mul, true]); }
eq(T.statValue('can', 0, 0), 1);
eq([T.normalize('pickaxe', null, 1).set, T.normalize('cookware', null, 1).set], [[0, 0, 0], [1, 0, 0]]);
/* 이상한 값은 처음 상태로 */
eq(T.normalize('can', { lv: 3, set: [3, 3, 0] }).set, [3, 0, 0], '포인트 초과');
eq(T.normalize('can', { lv: 10, set: [0, 4, 0] }).set, [10, 0, 0], '항목 상한');
eq(T.normalize('can', { lv: 10, set: [0, -1, 0] }).set, [10, 0, 0]);
eq(T.normalize('can', { lv: 99, set: 'x' }).lv, 10);
eq(T.normalize('can', { lv: 5, set: [1, 2, 1], free: false }), { lv: 5, set: [1, 2, 1], free: false });
/* 찍기 규칙 */
const st = { lv: 5, set: [2, 1, 0] };
eq([[3, 1, 0], [3, 2, 0], [3, 2, 1], [1, 1, 3], [2, 1, 0], [2.5, 1, 0], [2, 1], [2, 3, 0], [2, 1, 2], [2, 4, 0]].map(n => T.canApply('can', st, n)), [true, true, false, false, false, false, false, true, true, false]);
eq(T.canApply('pickaxe', { lv: 10, set: [3, 0, 0] }, [4, 0, 0]), false); eq(T.canApply('cookware', { lv: 5, set: [1, 0, 0] }, [2, 1, 1]), true);
/* 희귀 꽃: 합 100 유지 */
D.SEEDS.forEach(s => [5, 10].forEach(p => {
  const top = s.id < 4 ? 'rare' : 'secret', o = T.shiftOdds(s.odds, p, top), sum = Object.values(o).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 100) < .001 && Object.values(o).every(v => v >= 0), s.name); eq(o[top], Math.round((s.odds[top] + p) * 100) / 100);
}));
/* 꺼짐: 효과 0, 저장 없음 */
eq([T.mineScore(), T.mineLuck(), T.jobTime()], [0, 0, 0]);
eq([T.on, T.energy(), T.jobPct(), T.growth(), T.doubleHarvest(), T.get('can'), T.level('can'), await T.upgrade('can', RICH), await T.apply('can', [1, 0, 0]), await T.reset('can')], [false, 0, 0, 0, 0, null, 1, false, false, false]);
assert.strictEqual(T.odds(D.SEEDS[3]), D.SEEDS[3].odds, '꺼지면 확률표 그대로');
/* 켠 상태: 서버 값만 쓰고 화면은 바꾸지 못한다 */
globalThis.ClawMastery = { on: true, preview: false, level: () => 30 };
eq([T.on, T.growth(), T.jobPct()], [false, 0, 0], '서버 값을 받기 전에는 꺼진 것과 같다');
T.sync({ can: { lv: 10, set: [5, 3, 0] } }); eq(T.on, false, '세 도구가 다 와야 켠다');
T.sync({ can: { lv: 10, set: [5, 3, 0], free: false }, pickaxe: { lv: 4, set: [2, 2, 0] }, cookware: { lv: 1, set: [1, 0, 0] } });
eq([T.energy(), T.jobPct(), T.growth(), T.doubleHarvest(), await T.upgrade('can', RICH), await T.apply('pickaxe', [2, 2, 0]), await T.apply('cookware', [1, 1, 0])], [2, 1, 1.7, 15, false, false, false]);
/* 켠 뒤에는 요청만 하고, 값은 서버 답(sync)으로만 바뀐다 */
eq([await T.upgrade('pickaxe', RICH), T.level('pickaxe')], [null, 4], '연결부가 없으면 실패');
const asked = []; T.server = { upgrade: (...a) => { asked.push(['upgrade', ...a]); return Promise.resolve(true); }, apply: (...a) => { asked.push(['apply', ...a]); return Promise.resolve(false); }, reset: (...a) => { asked.push(['reset', ...a]); return Promise.resolve(true); } };
T.sync({ can: { lv: 10, set: [5, 2, 0], free: true }, pickaxe: { lv: 4, set: [2, 2, 0] }, cookware: { lv: 1, set: [1, 0, 0] } });
eq([await T.upgrade('pickaxe', RICH), await T.apply('can', [5, 3, 0]), await T.reset('can'), await T.upgrade('can', RICH)], [true, false, true, false]);
eq(asked, [['upgrade', 'pickaxe', 4], ['apply', 'can', [5, 3, 0]], ['reset', 'can', true]], '화면 규칙에 막히면 서버를 부르지 않는다'); eq(T.get('can').set, [5, 2, 0]);
T.sync({ can: { lv: 10, set: [5, 3, 0], free: false }, pickaxe: { lv: 4, set: [2, 2, 0] }, cookware: { lv: 1, set: [1, 0, 0] } });
eq([T.mineScore(), T.mineLuck(), T.jobTime()], [2, 0, 0]);
const canRow = T.get('can');
T.sync({ can: canRow, pickaxe: { lv: 10, set: [0, 3, 7] }, cookware: { lv: 10, set: [1, 5, 4] } }); eq([T.mineScore(), T.mineLuck(), T.jobTime()], [3, 1.4, 4]);
T.sync({ can: canRow, pickaxe: { lv: 4, set: [2, 2, 0] }, cookware: { lv: 1, set: [1, 0, 0] } });
T.get('can').set[0] = 9; eq(T.growth(), 1.7, '밖에서 바꿀 수 없다');
/* 알바 보상 합산과 상한 */
require('../js/furniture-effects.js');
const FX = globalThis.FurnitureFX, tot = (e, v) => ({ list: [{ e, value: v }] });
let r = FX.ctx([], null).jobPay(100); eq([r.pct, r.extra, r.label], [1, 1, '🍳 조리도구 효과']);
r = FX.ctx([], { effect: '01', value: 10 }).jobPay(100); eq([r.pct, r.extra, r.label], [11, 11, '🍲 음식·조리도구 효과']);
eq([81, 89, 90].map(v => FX.ctx(tot('01', v), null).jobPay(1000).pct), [82, 90, 90]);
T.clear(); eq([T.on, T.get('can'), T.growth()], [false, null, 0], '로그아웃하면 꺼진다');
/* 미리 보기: 강화 → 찍기 → 초기화 */
delete require.cache[require.resolve('../js/tools.js')];
const saved = {}; globalThis.ClawMastery = { on: true, preview: true, level: () => 30 };
globalThis.ClawTown = { storage: { get: (k, d) => k in saved ? JSON.parse(saved[k]) : d, set: (k, v) => { saved[k] = JSON.stringify(v); } }, game: { state: { garden: { can: 7 } } } };
const P = require('../js/tools.js');
eq([P.growth(), await P.upgrade('can', RICH), P.get('can').lv, await P.apply('can', [7, 1, 0]), P.doubleHarvest()], [2.1, true, 8, true, 5]);
eq([await P.reset('can'), P.get('can'), await P.reset('can')], [true, { lv: 8, set: [0, 0, 0], free: false }, false]);
eq([P.growth(), await P.upgrade('cookware', RICH), await P.apply('cookware', [2, 0, 0]), P.jobPct(), await P.reset('cookware'), P.jobPct()], [1, true, true, 2, true, 0]);
eq(JSON.parse(saved.toolStatsPreview).can.lv, 8); eq(globalThis.ClawTown.game.state.garden.can, 7, '실제 물뿌리개는 그대로');
['pickaxe', 'pan'].forEach(n => [1, 2, 3, 4, 5].forEach(i => assert.ok(fs.existsSync(path.join(__dirname, '../assets/tools', n + '_' + i + '.webp')))));
const idx = read('index.html'), at = f => idx.indexOf('js/' + f + '?v=');
assert.ok(['mastery.js', 'tools.js', 'garden.js', 'tool-sheet.js', 'mastery-cloud.js', 'bag.js'].every((f, i, a) => at(f) > 0 && (!i || at(f) > at(a[i - 1]))), 'index.html 불러오는 순서');
console.log('tools OK');
})().catch(e => { console.error(e); process.exit(1); });
