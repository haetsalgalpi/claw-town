/* 다이아 상점 품목표 검증 — 실행: node scripts/test-dia-shop.cjs */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), eq = assert.deepStrictEqual;
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8'), src = read('js/dia-shop.js');
const boot = (search, s = src) => { const w = { location: { search } }; new Function('window', 'document', s)(w, { addEventListener() {} }); return w.ClawDiaShop; };
(async () => {
  const S = boot('');
  eq([S.OPEN, S.visible(), S.info, S.canRevive()], [true, true, null, false], '스위치 켜짐');
  const S0 = boot('', src.replace('var OPEN = true', 'var OPEN = false'));
  eq([S0.OPEN, S0.visible(), S0.canRevive()], [false, false, false], '꺼짐 상태 재현');
  const by = id => S.ITEMS.find(i => i.id === id);
  eq(new Set(S.ITEMS.map(i => i.id)).size, S.ITEMS.length);
  S.ITEMS.forEach(i => {
    assert.ok(i.price > 0 && i.limit > 0 && i.n > 0 && ['day', 'week'].includes(i.period), i.id);
    if (i.group) assert.ok(['coin', 'ticket', 'mat', 'seed'].includes(i.group) && fs.existsSync(path.join(__dirname, '..', i.img)), i.id);
  });
  eq(['mine_ticket', 'gem', 'rainbow', 'awaken', 'mine_revive', 'button', 'wood', 'parts', 'fabric', 'paint', 'seed_violet', 'seed_star', 'coin_500'].map(k => [by(k).price, by(k).limit]), [[30, 2], [15, 3], [12, 5], [200, 1], [20, 5], [15, 1], [15, 1], [15, 1], [18, 2], [18, 2], [32, 1], [35, 1], [30, 2]]);
  eq([by('coin_500').n, by('coin_500').group], [500, 'coin'], '코인 500개');
  eq(by('reset_ticket'), undefined, '초기화 티켓은 일반 상점에서만 판다');
  /* 씨앗은 정원 상점과 같은 물뿌리개 레벨부터 */
  const g = {}; new Function('window', read('js/garden-data.js'))(g); const G = Object.values(g)[0];
  eq([by('seed_violet').can, by('seed_star').can], [G.seedById(3).reqCanLv, G.seedById(4).reqCanLv]);
  const L = boot('?dia=1'); eq(await L.buy('seed_violet'), false, '레벨이 낮으면 살 수 없다');
  eq(by('mine_revive').group, '', '부활은 상점에 보이지 않는다');
  /* 미리보기: 한도와 부족 */
  const P = boot('?dia=1');
  eq([await P.buy('awaken'), await P.buy('gem'), await P.buy('gem'), await P.buy('gem'), P.info.dia], [false, true, true, false, 90]);
  eq([P.canRevive(), await P.revive('run-1'), P.info.dia, P.reviveInfo().left], [true, true, 70, 4]);
  await P.revive('run-2'); await P.revive('run-3'); await P.revive('run-4'); eq([P.info.dia, P.canRevive()], [10, false], '20개보다 적으면 제안하지 않는다');
  eq(await P.buy('nope'), false);
  assert.ok(/var REVIVE_BY = 'dia'/.test(read('js/mine.js')), '광산 부활은 다이아');
  /* 상점이 열리기 전에는 광고 부활이 그대로 남는다 */
  const fn = /function byDia\(\)\{.*\}/.exec(read('js/mine.js'))[0], kind = shop => new Function('window', "var REVIVE_BY = 'dia'; " + fn + ' return byDia();')({ ClawDiaShop: shop });
  eq([kind(S0), kind(S), kind(P), kind(undefined)], [false, true, true, false], '꺼짐이면 광고, 켜지면 다이아');
  eq([S0.OPEN, S.OPEN], [false, true], '기본값은 켜짐(서버 적용 완료)');
  /* 상단 바: 로그인 전 0 · 받기 전 null · 다른 곳에서 받은 다이아도 반영 · 계정이 바뀌면 옛 값을 보이지 않는다 */
  const w = { location: { search: '' }, ClawTools: { dia: 999 }, ClawCloud: { account: null, rpcRaw: (n, a) => Promise.resolve({ ok: true, data: { dia: a.p_player_id === 'a' ? 40 : 7, used: {} } }) } };
  new Function('window', 'document', src)(w, { addEventListener() {} });
  const bal = () => w.ClawDiaShop.balance(), tick = () => new Promise(r => setTimeout(r, 5));
  eq(bal(), 0); w.ClawCloud.account = { id: 'a', token: 't' }; eq(bal(), null); await tick(); eq(bal(), 40);
  w.ClawTools.dia = 55; eq([bal(), w.ClawDiaShop.info.dia], [55, 55]);
  w.ClawCloud.account = { id: 'b', token: 't' }; eq(bal(), null); await tick(); eq(bal(), 7);
  w.ClawCloud.account = null; eq(bal(), 0);
  /* 구매 중 계정 전환: 저장을 기다리는 사이 바뀌면 요청 0회, 그대로면 1회, 늦은 응답은 새 계정 잔액을 바꾸지 않는다 */
  const scene = async (when, next) => {
    const buys = [], a = { id: 'a', token: 't' }; let saved, bought;
    const c = { account: a, refresh: () => Promise.resolve(), pushSave: () => new Promise(r => { saved = r; }),
      rpcRaw: (n, q) => n === 'buy_dia_item' ? (buys.push(q.p_player_id), new Promise(r => { bought = r; })) : Promise.resolve({ ok: true, data: { dia: q.p_player_id === 'a' ? 100 : 7, used: {} } }) };
    const v = { location: { search: '' }, ClawTools: { dia: null }, ClawCloud: c };
    new Function('window', 'document', src)(v, { addEventListener() {} });
    v.ClawDiaShop.balance(); await tick();
    const done = v.ClawDiaShop.buy('gem'); await tick();
    if (when === 'save') { c.account = next; if (next) v.ClawDiaShop.balance(); }
    saved({ ok: true }); await tick();
    if (when === 'reply') { c.account = next; if (next) { v.ClawDiaShop.balance(); await tick(); } }
    if (bought) bought({ ok: true, data: { ok: true, dia: 75, used: { gem: 1 } } });
    const ok = await done; await tick(); return [buys, ok, v.ClawDiaShop.balance()];
  };
  const other = { id: 'b', token: 'u' };
  eq(await scene('', null), [['a'], true, 75]);
  eq(await scene('save', other), [[], null, 7]);
  eq(await scene('save', null), [[], null, 0]);
  eq(await scene('save', { id: 'a', token: 'new' }), [[], null, 100], '다시 로그인한 세션');
  eq(await scene('reply', other), [['a'], null, 7]);
  eq(await scene('reply', null), [['a'], null, 0]);
  console.log('dia shop OK');
})().catch(e => { console.error(e); process.exit(1); });
