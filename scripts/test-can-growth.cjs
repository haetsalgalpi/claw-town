/* 물뿌리개 성장 배율 — 실행: node scripts/test-can-growth.cjs */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
new Function('window', fs.readFileSync(path.join(__dirname, '../js/garden-data.js'), 'utf8'))(globalThis);
const D = globalThis.GardenData, all = Array.from({ length: 10 }, (_, i) => D.canByLevel(i + 1));
assert.deepStrictEqual(all.map(c => c.mul), [1.2, 1.3, 1.4, 1.5, 1.7, 1.9, 2.1, 2.2, 2.3, 2.5]);
assert.ok(all.every((c, i) => !i || c.mul > all[i - 1].mul), '레벨이 오르면 항상 빨라진다');
assert.deepStrictEqual([all.reduce((a, c) => a + c.coins, 0), all.reduce((a, c) => a + c.gems, 0)], [80000, 158], '비용은 그대로');
console.log('can growth OK');
