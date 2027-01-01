/* 공통 원화 아이콘 18종: 파일·크기·투명, 화면 연결, 남은 선 아이콘 참조
   실행: node scripts/test-ui-icons.cjs */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.resolve(__dirname, '..'), idx = fs.readFileSync(ROOT + '/index.html', 'utf8');
const NAMES = 'mail myroom decorate dex town events profile bgm sound guide coupon news interior plush partner invite save_card theme'.split(' ');
let total = 0;
for (const n of NAMES) {
  const b = fs.readFileSync(`${ROOT}/assets/ui/icons/${n}.webp`); total += b.length;
  assert.strictEqual(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 16), 'RIFFWEBPVP8X', n + ': 투명 WebP');
  assert.ok(b[20] & 0x10, n + ': 알파 채널');
  assert.deepStrictEqual([b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1], [192, 192], n + ': 192×192');
  assert.ok(idx.includes(`src="assets/ui/icons/${n}.webp"`), n + ': 화면에서 쓰인다');
}
assert.ok(total < 300 * 1024, '18장 합계 300KB 미만 ' + total);
assert.strictEqual(fs.readdirSync(ROOT + '/assets/ui/icons').length, NAMES.length, '쓰지 않는 파일 없음');
/* 라벨이 있는 버튼은 라벨만, 소리 버튼은 aria-label 로 읽힌다 */
for (const m of idx.matchAll(/<img[^>]*assets\/ui\/icons\/[^>]*>/g)) assert.ok(/class="game-icon ui-art"/.test(m[0]) && /alt=""/.test(m[0]), m[0]);
const svg = fs.readFileSync(ROOT + '/assets/ui/game-icons.svg', 'utf8');
for (const m of idx.matchAll(/game-icons\.svg#([\w-]+)/g)) assert.ok(svg.includes(`id="${m[1]}"`), '선 아이콘 ' + m[1]);
console.log('ui-icons OK', NAMES.length, Math.round(total / 1024) + 'KB');
