/* 곡괭이·조리도구 검증 — 실행: node scripts/test-tools.cjs */
'use strict';
const assert = require('assert');
const T = require('../js/tools.js');
Object.keys(T.TOOLS).forEach(id => {
  const L = T.TOOLS[id].levels;
  assert.strictEqual(L[0].value, id === 'cookware' ? 1 : 0, id + ' 1단계 효과');
  for (let i = 1; i < L.length; i++) {
    assert.ok(L[i].value > L[i - 1].value, id + ' 단계마다 효과가 오른다');
    if (i > 1) assert.ok(L[i].need > L[i - 1].need && L[i].coins > L[i - 1].coins);
  }
  assert.strictEqual(T.nextOf(id, L.length), null);
  assert.strictEqual(T.valueAt(id, 99), L[L.length - 1].value); assert.strictEqual(T.valueAt(id, 'x'), L[0].value);
});
assert.deepStrictEqual([T.valueAt('pickaxe', 4), T.valueAt('cookware', 4)], [3, 4], '최대 +3 · +4%');
const have = o => Object.assign({ level: 30, coins: 1e9, ore: 1e9 }, o);
assert.deepStrictEqual([have(), have({ level: 2 }), have({ coins: 999 }), have({ ore: 9 })].map(h => T.blocked('pickaxe', 1, h)), ['', 'level', 'coins', 'ore']);
assert.strictEqual(T.blocked('pickaxe', 4, have()), 'max');
assert.strictEqual(T.blocked('cookware', 1, have()), 'banquet', '조리도구 강화는 연회장과 함께');
/* 숙련도가 꺼져 있으면 효과 0 */
assert.deepStrictEqual([T.energy(), T.jobPct(), T.level('pickaxe'), T.tryPreview('pickaxe')], [0, 0, 1, false]);
/* 켠 상태: 서버 단계만 반영 */
globalThis.ClawMastery = { on: true, preview: false, level: () => 30 };
T.sync({ pickaxe: 3, cookware: 99 });
assert.deepStrictEqual([T.energy(), T.jobPct(), T.tryPreview('pickaxe')], [2, 4, false]);
/* 알바 보상: 조리도구만 / 다른 효과와 합산 */
require('../js/furniture-effects.js');
const c = globalThis.FurnitureFX.ctx([], null);
assert.ok(c.any());
let r = c.jobPay(100); assert.deepStrictEqual([r.pct, r.extra, r.label], [4, 4, '🍳 조리도구 효과']);
r = globalThis.FurnitureFX.ctx([], { effect: '01', value: 10 }).jobPay(100);
assert.deepStrictEqual([r.pct, r.extra, r.label], [14, 14, '🍲 음식·조리도구 효과']);
/* 합산 상한: 알바 보상 +90% · 2배 확률 50%p */
const FX = globalThis.FurnitureFX;
const tot = (e, v) => ({ list: [{ e: e, value: v }] });
assert.deepStrictEqual([81, 86, 87].map(v => FX.ctx(tot('01', v), null).jobPay(1000).pct), [85, 90, 90]);
assert.strictEqual(FX.ctx(tot('01', 80), { effect: '01', value: 15 }).jobPay(1000).pct, 90, '음식까지 더해도 90');
assert.strictEqual(FX.ctx(tot('02', 45), { effect: '02', value: 10 }).prob('02'), 50);
globalThis.ClawMastery.on = false;
assert.strictEqual(FX.ctx(tot('01', 66), { effect: '01', value: 15 }).jobPay(1000).pct, 81, '지금 최대 +81%는 그대로');
assert.ok(!globalThis.FurnitureFX.ctx([], null).any()); assert.strictEqual(c.jobPay(100).extra, 0);
console.log('tools OK');
