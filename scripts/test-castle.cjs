/* 성 뼈대 검증 — 실행: node scripts/test-castle.cjs */
'use strict';
const assert = require('assert');
const C = require('../js/castle-data.js');
const open = s => C.rooms(s).filter(r => r.open).map(r => r.id);
assert.strictEqual(C.canEnter({ level: 14 }), false);
assert.strictEqual(C.canEnter({ level: 15 }), true);
assert.strictEqual(C.canEnter(null), false);
assert.deepStrictEqual(open({ level: 14, farm: 30 }), [], '레벨 전에는 전부 잠김');
assert.deepStrictEqual(open({ level: 15 }), ['hall']);
assert.deepStrictEqual(open({ level: 15, farm: 10 }), ['hall', 'garden']);
assert.deepStrictEqual(open({ level: 15, farm: 20 }), ['hall', 'garden', 'greenhouse']);
assert.deepStrictEqual(open({ level: 15, mine: 14, cook: 11 }), ['hall']);
assert.deepStrictEqual(open({ level: 15, mine: 15, cook: 12 }), ['hall', 'vault', 'banquet']);
assert.deepStrictEqual(C.rooms({ level: 15 })[1].missing, ['농사 Lv.10']);
assert.deepStrictEqual(open({ level: 15, dex: 29, furniture: 9 }), ['hall']);
assert.deepStrictEqual(open({ level: 15, dex: 30, furniture: 10 }), ['hall', 'gallery', 'shop']);
assert.deepStrictEqual(C.rooms({ level: 50 }, [{ id: 'x', name: 'x', need: {}, draft: true }]), [], '미정 방은 숨김');
const ids = C.ROOMS.map(r => r.id);
assert.strictEqual(new Set(ids).size, ids.length);
C.ROOMS.forEach((r, i) => {
  Object.keys(r.need).forEach(k => assert.ok(C.LABEL[k], r.id + ' ' + k));
  if (r.after) assert.ok(ids.indexOf(r.after) >= 0 && ids.indexOf(r.after) < i, r.id + ' 순서');
});
assert.ok(/var ENABLED = false/.test(require('fs').readFileSync(__dirname + '/../js/castle.js', 'utf8')), '기본 꺼짐');
/* 기념품점 가구 수 · 앱에서는 미리 보기 꺼짐 */
const src = require('fs').readFileSync(__dirname + '/../js/castle.js', 'utf8');
assert.ok(/!window\.Capacitor && \/\^\(localhost/.test(src), '앱은 주소가 localhost 라도 미리 보기 꺼짐');
assert.ok(/theme !== 'starter_room' && !it\.mailOnly && own/.test(src), '기본·우편 전용 가구 제외');
console.log('castle OK');
