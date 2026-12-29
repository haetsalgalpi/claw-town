/* 💍 장신구 제작비 · 강화 성공 확률 (AccRate1) — 비용표, 성공/실패, 분해 환급
   실행: node scripts/test-acc-upgrade-rate.cjs   (확률은 Math.random 을 고정해 확인) */
'use strict';
const assert = require('assert');
global.window = global;
require('../js/mine-data.js');
const D = global.MineData;
const HEAVY = [3, 4, 5, 8, 9, 10, 11];
const UP = [[25, 12, 0, 40], [50, 25, 1, 90], [100, 50, 2, 180], [190, 95, 5, 350], [340, 170, 9, 650]];
const RATE = [100, 85, 70, 50, 35];

/* 1) 비용표 — 12종 모두 */
const vec = (t, r) => { const v = [0, 0, 0, r[1], r[2], r[3]]; v[D.ACC[t].mat] = r[0]; return v; };
assert.strictEqual(D.ACC.length, 12);
for (let t = 0; t < 12; t++) {
  assert.deepStrictEqual(D.cost(t, -1), vec(t, HEAVY.includes(t) ? [60, 35, 2, 80] : [45, 25, 1, 50]), '첫 제작 ' + t);
  UP.forEach((r, lv) => assert.deepStrictEqual(D.cost(t, lv), vec(t, r), t + '번 ' + (lv + 1) + '강'));
}
RATE.forEach((r, lv) => assert.strictEqual(D.upgradeRate(lv), r));
assert.strictEqual(D.upgradeRate(5), 0);

/* 2) 직행 합계 · 실패를 포함한 평균 */
const sum = i => UP.reduce((a, r) => a + r[i], [45, 25, 1, 50][i]);
assert.deepStrictEqual([0, 1, 2, 3].map(sum), [750, 377, 18, 1360]);
const avg = i => Math.round(UP.reduce((a, r, lv) => a + r[i] / (RATE[lv] / 100), [45, 25, 1, 50][i]));
assert.deepStrictEqual([0, 1, 2, 3].map(avg), [1623, 814, 41, 3010]);

/* 3) 강화 — 실제 저장 상태로 */
let writes = 0;
function env(items, over) {
  const s = Object.assign({ coins: 100000, got: {}, mine: { ore: 10000, rainbow: 1000, items, next: 99 },
    workshop: { revision: 0, stock: { cotton: 10000, thread: 10000, cloth: 10000 } } }, over);
  writes = 0;
  global.document = { dispatchEvent() {} };
  global.ClawTown = { storage: {}, game: { state: s, writeProfile() { writes++; return true; },
    earnCoins(x) { s.coins += x; }, spendCoins(x) { s.coins -= x; } } };
  delete require.cache[require.resolve('../js/mine-link.js')];
  require('../js/mine-link.js');
  return s;
}
const real = Math.random;
const roll = (v, fn) => { Math.random = () => v; try { return fn(); } finally { Math.random = real; } };
const now = () => global.MineLink.stockOf();
for (let t = 0; t < 12; t++) for (let lv = 0; lv < 5; lv++) for (const win of [true, false]) {
  if (!win && RATE[lv] === 100) continue;
  const s = env([{ uid: 1, t, lv, owner: 'baby_seal' }]);
  const a = now();
  const r = roll(win ? RATE[lv] / 100 - 0.0001 : RATE[lv] / 100, () => global.MineGear.upgrade(1));
  const at = `${t}번 ${lv}→${lv + 1} ${win ? '성공' : '실패'}`;
  assert.deepStrictEqual(r, { ok: true, success: win, lv: win ? lv + 1 : lv, rate: RATE[lv] }, at);
  assert.deepStrictEqual(s.mine.items, [{ uid: 1, t, lv: win ? lv + 1 : lv, owner: 'baby_seal' }], at + ' — 단계·착용');
  assert.deepStrictEqual(now().map((n, i) => a[i] - n), D.cost(t, lv), at + ' — 재료는 한 번만');
  assert.ok(writes >= 1, at + ' — 저장');
}
/* 1강은 어떤 값이 나와도 성공 */
env([{ uid: 1, t: 0, lv: 0, owner: null }]);
assert.strictEqual(roll(0.999999, () => global.MineGear.upgrade(1)).success, true);

/* 4) 재료가 하나라도 1개 모자라거나 5강이면 아무것도 쓰지 않는다 */
for (let i = 2; i < 6; i++) {
  const c = D.cost(2, 4), h = c.slice(); h[i]--;
  const s = env([{ uid: 1, t: 2, lv: 4, owner: null }], { coins: h[5],
    mine: { ore: h[3], rainbow: h[4], items: [{ uid: 1, t: 2, lv: 4, owner: null }], next: 2 },
    workshop: { revision: 0, stock: { cotton: 0, thread: 0, cloth: h[2] } } });
  assert.ok(roll(0, () => global.MineGear.upgrade(1)).error);
  assert.deepStrictEqual(now(), h); assert.strictEqual(s.mine.items[0].lv, 4);
}
env([{ uid: 1, t: 2, lv: 5, owner: null }]);
let a = now();
assert.ok(global.MineGear.upgrade(1).error); assert.deepStrictEqual(now(), a);

/* 5) 분해 — 실패로 쓴 재료는 세지 않고, 예전 비용으로 만든 장신구도 쓴 것보다 많이 받지 않는다 */
const OLD = [[20, 10], [40, 20], [70, 35], [120, 60], [200, 100]];
for (let t = 0; t < 12; t++) for (let lv = 0; lv <= 5; lv++) {
  env([{ uid: 1, t, lv, owner: null }]);
  const back = global.MineGear.refund({ t, lv }), m = D.ACC[t].mat, first = D.cost(t, -1);
  const want = k => Math.floor(UP.slice(0, lv).reduce((x, r) => x + r[k], k ? first[3] : first[m]) / 2);
  assert.strictEqual(back[m], want(0)); assert.strictEqual(back[3], want(1));
  assert.strictEqual(back[4] + back[5], 0);
  const paid = k => OLD.slice(0, lv).reduce((x, r) => x + r[k], (HEAVY.includes(t) ? [50, 30] : [30, 20])[k]);
  assert.ok(back[m] < paid(0) && back[3] < paid(1), '예전 장신구 분해 이득 없음 ' + t + '/' + lv);
}
env([{ uid: 1, t: 2, lv: 3, owner: null }]);
const before = global.MineGear.refund(global.MineGear.find(1));
for (let i = 0; i < 5; i++) assert.strictEqual(roll(0.99, () => global.MineGear.upgrade(1)).success, false);
assert.deepStrictEqual(global.MineGear.refund(global.MineGear.find(1)), before);

/* 6) 실제 난수로 굴린 비율 */
[1, 2, 3, 4].forEach(lv => {
  const s = env([{ uid: 1, t: 0, lv, owner: null }]); let win = 0; const N = 6000;
  for (let i = 0; i < N; i++) {
    s.mine.items[0].lv = lv; s.coins = s.mine.ore = s.mine.rainbow = s.workshop.stock.cotton = 10000;
    if (global.MineGear.upgrade(1).success) win++;
  }
  assert.ok(Math.abs(win / N * 100 - RATE[lv]) < 3.5, `${lv + 1}강 실제 비율 ${win / N}`);
});
console.log('acc upgrade rate OK');
