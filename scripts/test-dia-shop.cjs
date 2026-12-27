/* 다이아 상점 품목표 검증 — 실행: node scripts/test-dia-shop.cjs */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), eq = assert.deepStrictEqual;
const src = fs.readFileSync(path.join(__dirname, '../js/dia-shop.js'), 'utf8');
const boot = search => { const w = { location: { search } }; new Function('window', 'document', src)(w, {}); return w.ClawDiaShop; };
(async () => {
  const S = boot('');
  eq([S.OPEN, S.visible(), S.info], [false, false, null], '기본 꺼짐');
  eq(S.ITEMS.map(i => [i.id, i.price, i.limit, i.period]), [['mine_ticket', 40, 2, 'day'], ['gem', 25, 3, 'day'], ['rainbow', 15, 5, 'day'], ['awaken', 200, 1, 'week']]);
  S.ITEMS.forEach(i => assert.ok(fs.existsSync(path.join(__dirname, '..', i.img)), i.img));
  /* 미리보기: 한도와 부족 */
  const P = boot('?dia=1');
  eq([await P.buy('awaken'), await P.buy('gem'), await P.buy('gem'), await P.buy('gem'), P.info.dia], [false, true, true, false, 70]);
  eq(await P.buy('nope'), false);
  console.log('dia shop OK');
})().catch(e => { console.error(e); process.exit(1); });
