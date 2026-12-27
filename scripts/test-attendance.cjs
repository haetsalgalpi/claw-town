/* 시즌 출석판 표 검증 — 실행: node scripts/test-attendance.cjs */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8'), eq = assert.deepStrictEqual;
const w = { CLAW_DATA: { DOLLS: [] }, location: { search: '' } };
new Function('window', read('js/wish-data.js'))(w);
const doc = { readyState: 'loading', addEventListener() {}, getElementById: () => null };
new Function('window', 'document', read('js/attendance.js'))(w, doc);
const A = w.ClawAttend, b = A.BOARDS[0], at = s => A.boardNow(Date.parse(s));
eq([A.OPEN, A.current() === A.boardNow(Date.now()), A.ready()], [true, true, false], '스위치 켜짐');
if (Date.now() < Date.parse(b.start)) eq(A.current(), null, '오픈 전(12/27)에는 판 없음');
eq([at('2026-12-31T23:59:59+09:00'), at('2027-01-01T00:00:00+09:00') === b, at('2027-01-31T23:59:59+09:00') === b, at('2027-02-01T00:00:00+09:00')], [null, true, true, null], '기간');
eq(b.rewards.length, 28);
const sum = {};
b.rewards.flat().forEach(r => {
  const n = r[r.length - 1], k = r.length === 3 ? r[0] + ':' + r[1] : r[0];
  assert.ok(Number.isInteger(n) && n > 0 && ['coin', 'ticket', 'dia', 'mat', 'seed'].includes(r[0]), JSON.stringify(r));
  if (r[0] === 'mat') assert.ok(w.ClawWishData.materialByKey(r[1])); if (r[0] === 'seed') assert.ok(w.ClawWishData.seedByKey(r[1]));
  sum[k] = (sum[k] || 0) + n;
});
eq([sum.coin, sum.ticket, sum.dia, sum['mat:gem']], [1850, 6, 100, 12], '합계');
eq([7, 14, 21, 28].map(n => b.rewards[n - 1][0][0]), ['dia', 'dia', 'dia', 'dia'], '7칸마다 다이아');
console.log('attendance OK');
