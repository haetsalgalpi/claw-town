/* 소원의 분수 다이아 확률표 — 실행: node scripts/test-wish-dia.cjs */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), eq = assert.deepStrictEqual;
const src = fs.readFileSync(path.join(__dirname, '../js/wish-data.js'), 'utf8');
const boot = s => { const w = { CLAW_DATA: { DOLLS: [] } }; new Function('window', s)(w); return w.ClawWishData; };
const sum = (t, k) => t.filter(r => !k || r.type === k).reduce((a, r) => a + r.weight, 0), me = { id: 'a' };
let D = boot(src.replace('DIA_OPEN = true', 'DIA_OPEN = false'));
eq([D.dailyFor(me) === D.daily, D.dailyFor(null) === D.daily], [true, true], '꺼지면 지금 표 그대로');
D = boot(src);
eq(D.dailyFor(me) !== D.daily, true, '스위치 켜짐 (DIA_OPEN = true)');
const t = D.dailyFor(me);
eq([sum(t), sum(t, 'coin'), sum(t, 'resetTicket'), sum(t, 'mat'), sum(t, 'seed'), sum(t, 'dia')], [100, 28, 15, 29, 18, 10]);
eq(t.filter(r => r.type === 'dia').map(r => [r.amount, r.weight]), [[1, 2], [2, 2], [3, 2], [4, 2], [5, 2]]);
assert.ok(t.every(r => r.weight > 0));
eq([D.dailyFor(null) === D.daily, sum(D.daily), D.daily.length], [true, 100, 17], '게스트는 지금 표 그대로');
for (let i = 0; i < 100; i++) assert.notStrictEqual(D.localWish(D.initial(), Date.now(), (i + .5) / 100).reward.type, 'dia', '기기에서 다이아를 만들지 않는다');
console.log('wish dia OK');
