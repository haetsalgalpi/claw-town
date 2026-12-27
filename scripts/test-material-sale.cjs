/* 로그인한 계정의 재료 판매 — 많이 팔아도 전부 받고, 다시 보내도 한 번만, 두 기기가 같은 재료를 팔아도 한 번만 팔리는가 · 손님은 그대로
   실행: node scripts/test-material-sale.cjs (playwright-core · CHROME_BIN)
   외부 요청은 모두 막고, 서버는 이 파일 안에서 저장 번호와 판매 규칙만 흉내 낸다. */
'use strict';
const { chromium } = require('playwright-core'), assert = require('assert'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), URL0 = 'http://127.0.0.1:8094/', eq = assert.deepStrictEqual;
const copy = v => JSON.parse(JSON.stringify(v));
const PRICE = { cotton: 5, thread: 8, cloth: 12, ore: 4, rainbow: 30 };
const db = { coins: 1000, tickets: 0, seq: 3, state: null, sales: {}, calls: [], mode: '' };
const player = () => ({ id: 'p1', nickname: 'TEST', coins: db.coins, tickets: db.tickets, save_seq: db.seq, state: copy(db.state) });
const bag = k => k === 'ore' || k === 'rainbow' ? db.state.game.mine : db.state.game.workshop.stock;
function sell(a) {
  db.calls.push(a.p_ref);
  if (db.mode === 'down') throw new Error('down');
  if (db.mode === 'limit') return { ok: false, error: 'limit', left: 1200 };
  const old = db.sales[a.p_ref];
  if (old) return { ok: true, duplicate: true, ...old, save_seq: db.seq };
  const have = bag(a.p_item)[a.p_item] || 0;
  if (have < a.p_qty) return { ok: false, error: 'short', have };
  const coins = PRICE[a.p_item] * a.p_qty;
  bag(a.p_item)[a.p_item] = have - a.p_qty; db.coins += coins; db.state.game.coins = db.coins; db.seq++;
  if (a.p_item !== 'ore' && a.p_item !== 'rainbow') db.state.game.workshop.revision++;
  db.sales[a.p_ref] = { item: a.p_item, qty: a.p_qty, pct: 0, coins };
  if (db.mode === 'lost') throw new Error('answer lost');
  return { ok: true, item: a.p_item, qty: a.p_qty, pct: 0, coins, save_seq: db.seq };
}
function handle(name, a) {
  if (name === 'get_player' && db.mode === 'noread') throw new Error('down');
  if (name === 'get_player') return { ok: true, player: player(), coupons_used: 0 };
  if (name === 'save_player') {
    if (a.p_base_seq !== db.seq) return { ok: false, conflict: true, server_seq: db.seq, player: player() };
    db.coins = a.p_coins; db.tickets = a.p_tickets; db.state = copy(a.p_state); db.seq++;
    return { ok: true, player: player(), save_seq: db.seq };
  }
  if (name === 'sell_material') return sell(a);
  return { ok: true };
}

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  try {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })).newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept());
    await p.exposeFunction('__rpc', (n, a) => handle(n, a));
    await p.addInitScript(() => {
      const q = { from() { return this; }, select() { return this; }, order() { return this; }, limit: () => Promise.resolve({ data: [] }), channel() { return this; }, on() { return this; }, subscribe() { return this; } };
      window.supabase = { createClient: () => ({ ...q, rpc: (n, a) => window.__rpc(n, a || {}).then(data => ({ data, error: null }), e => ({ data: null, error: { message: String(e) } })) }) };
    });
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p.route(URL0 + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname); return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort()); });
    await p.goto(URL0, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.ClawTown && ClawTown.game);
    const game = await p.evaluate(() => JSON.parse(JSON.stringify(ClawTown.game.state)));
    Object.assign(game, { coins: 1000, lastCoin: Date.now() + 9e6, residentTour: { owner: 'p1', index: 99, done: true, skipped: true }, workshopTour: { owner: 'p1', index: 99, skipped: true, granted: true },
      workshop: { stock: { cotton: 14614, thread: 20, cloth: 9 }, revision: 1, plans: {}, locked: {}, crafted: {}, gift: -1 } });
    game.mine = Object.assign({ items: [], sets: [null, null, null], next: 1, best: 0, relic: 0 }, game.mine, { ore: 40, rainbow: 3 });
    db.state = { game, myroom: {}, onboarding_completed: true };
    await p.evaluate(() => { localStorage.clear(); ClawTown.storage.set('account', { id: 'p1', token: 'tok', nickname: 'TEST', save_seq: 3 }); });
    await p.goto(URL0, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.ClawTown && ClawTown.cloud && ClawTown.cloud.isSynced());
    await p.waitForTimeout(1200);
    await p.evaluate(() => { window.__said = []; new MutationObserver(() => __said.push(document.getElementById('toast').textContent)).observe(document.getElementById('toast'), { childList: true }); });
    const now = k => p.evaluate(k => [ClawTown.game.coins(), k === 'ore' ? ClawTown.game.state.mine.ore : ClawTown.game.state.workshop.stock[k] || 0], k);
    const go = (k, q) => p.evaluate(([k, q]) => Promise.resolve(ClawGarden.sell(k, q)), [k, q]);
    const check = async (k, want, what) => {
      eq(await now(k), want, what + ': 이 기기');
      await p.evaluate(() => ClawTown.cloud.pushSave()); await p.waitForFunction(() => ClawTown.cloud.saveIdle());
      eq([db.coins, bag(k)[k] || 0], want, what + ': 서버');
    };

    /* 1) 대량 판매 — 저장할 때 늘 수 있는 코인보다 많아도 전부 받는다 */
    eq(await go('cotton', 'all'), 73070); await check('cotton', [74070, 0], '대량');
    /* 2) 판매하는 동안 한 번 더 눌러도 요청은 하나 */
    let calls = db.calls.length;
    eq(await p.evaluate(() => Promise.all([ClawGarden.sell('ore', 10), ClawGarden.sell('ore', 10)])), [40, 0], '연타');
    eq(db.calls.length, calls + 1); await check('ore', [74110, 30], '연타');
    /* 3) 팔린 뒤 답을 못 받음 → 서버가 먼저 바뀐 것을 알아채고 요청 없이 최신 개수로 바꾼다 */
    db.mode = 'lost'; eq(await go('thread', 5), 0); db.mode = ''; calls = db.calls.length;
    eq(await go('thread', 5), 0); eq(db.calls.length, calls, '충돌이면 요청하지 않음'); await check('thread', [74150, 15], '답을 못 받은 뒤');
    /* 3-2) 답을 못 받은 뒤 서버 상태를 이미 받았어도 같은 번호로 물어서 두 번 팔지 않는다 */
    db.mode = 'lost'; eq(await go('thread', 2), 0); db.mode = ''; await p.evaluate(() => ClawTown.cloud.refresh());
    eq(await go('thread', 2), 0); eq(db.calls.at(-1), db.calls.at(-2), '같은 요청 번호'); await check('thread', [74166, 13], '다시 보내기');
    /* 4) 연결이 끊기면 재료도 코인도 그대로 */
    db.mode = 'down'; eq(await go('cloth', 2), 0); db.mode = ''; await check('cloth', [74166, 9], '연결 끊김');
    /* 5) 하루 상한이면 그대로 */
    db.mode = 'limit'; eq(await go('cloth', 3), 0); db.mode = ''; await check('cloth', [74166, 9], '하루 상한');
    /* 6) 다른 기기가 같은 재료를 먼저 다 팔았으면 이 기기에서는 팔리지 않고 최신 개수로 바뀐다 */
    db.state.game.workshop.stock.cloth = 0; db.state.game.workshop.revision++; db.coins += 108; db.state.game.coins = db.coins; db.seq++;
    eq(await go('cloth', 9), 0); await check('cloth', [74274, 0], '두 기기');
    /* 6-2) 팔린 뒤 새로 받기가 실패 → 성공했다고 하지 않고, 받을 때까지 더 팔지 않는다. 재조회만으로 풀린다 */
    db.mode = 'noread'; calls = db.calls.length;
    eq(await go('ore', 4), 0, '못 받음'); eq(db.calls.length, calls + 1); eq(await now('ore'), [74274, 30], '아직 옛 보유량');
    eq([await go('ore', 4), await go('thread', 1)], [0, 0], '받기 전 재판매'); eq(db.calls.length, calls + 1, '판매 요청을 다시 보내지 않는다');
    db.mode = ''; eq(await go('ore', 4), 0, '이번에는 받기만'); eq(db.calls.length, calls + 1); await check('ore', [74290, 26], '재조회로 복구');
    eq(await go('ore', 1), 4, '그다음부터 판매'); await check('ore', [74294, 25], '복구 뒤');
    /* 6-3) 못 받은 채 계정이 바뀌면 새 계정은 막히지 않는다 */
    db.mode = 'noread'; eq(await go('ore', 1), 0);
    eq(await p.evaluate(() => { const c = window.ClawCloud, d = { id: 'p2', token: 'x', save_seq: 1 }, push = c.pushSave, raw = c.rpcRaw, ref = c.refresh, own = Object.getOwnPropertyDescriptor(c, 'account'); let sent = null;
      Object.defineProperty(c, 'account', { configurable: true, get: () => d }); c.pushSave = () => Promise.resolve({ ok: true }); c.refresh = () => { d.save_seq = 2; return Promise.resolve(); };
      c.rpcRaw = (n, a) => { sent = a.p_player_id; return Promise.resolve({ ok: true, data: { ok: true, coins: 4, pct: 0, save_seq: 2 } }); };
      return ClawGarden.sell('ore', 1).then(g => { Object.assign(c, { pushSave: push, rpcRaw: raw, refresh: ref }); Object.defineProperty(c, 'account', own); return [g, sent]; });
    }), [4, 'p2'], '새 계정');
    db.mode = ''; await p.evaluate(() => ClawTown.cloud.refresh()); await check('ore', [74298, 24], '원래 계정');
    /* 7) 실제 화면 — 상점 판매 탭 */
    await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); MyRoom.openInterior ? MyRoom.openInterior('sell') : ClawTown.game.showScreen('myroom-interior'); });
    await p.waitForTimeout(400);
    if (!await p.locator('[data-sell-mat="ore"]').count()) await p.evaluate(() => { const t = [...document.querySelectorAll('[data-mr][data-v="sell"]')][0]; if (t) t.click(); });
    await p.locator('[data-sell-mat="ore"] .shop-qty-input').fill('24');
    await p.locator('[data-sell-mat="ore"] .shop-sell-go').click();
    await p.waitForFunction(() => /보유 0개/.test(document.querySelector('[data-sell-mat="ore"]').innerText));
    await check('ore', [74394, 0], '상점');
    /* 8) 기다리는 사이 로그아웃하면 요청하지 않는다 */
    calls = db.calls.length;
    eq(await p.evaluate(() => { const c = window.ClawCloud, push = c.pushSave; window.__acc = Object.getOwnPropertyDescriptor(c, 'account');
      c.pushSave = () => push().then(r => { Object.defineProperty(c, 'account', { configurable: true, get: () => null }); return r; });
      return ClawGarden.sell('thread', 5).then(g => { c.pushSave = push; return g; }); }), 0, '로그아웃');
    eq(db.calls.length, calls); eq((await now('thread'))[1], 13);
    /* 9) 손님은 서버를 부르지 않고 바로 받는다 */
    eq(await p.evaluate(() => ClawGarden.sell('thread', 5)), 40, '손님'); eq(db.calls.length, calls); eq(await now('thread'), [74434, 8]);

    eq(await p.evaluate(() => __said.filter(m => /팔아|판매|보유량|연결|오늘은/.test(m))), [
      '🪙 몽글솜 14614개를 팔아 73,070코인을 받았어요', '🪙 일반 원석 10개를 팔아 40코인을 받았어요', '연결을 확인한 뒤 다시 시도해 주세요', '보유량이 바뀌었어요. 다시 확인해 주세요.', '연결을 확인한 뒤 다시 시도해 주세요', '이미 판매됐어요 · 보유량을 확인해 주세요',
      '연결을 확인한 뒤 다시 시도해 주세요', '오늘은 재료를 1,200코인어치까지 더 팔 수 있어요', '보유량이 바뀌었어요. 다시 확인해 주세요.', '판매는 끝났어요 · 보유량을 아직 못 받았어요. 연결을 확인해 주세요', '판매는 끝났어요 · 보유량을 아직 못 받았어요. 연결을 확인해 주세요', '판매는 끝났어요 · 보유량을 아직 못 받았어요. 연결을 확인해 주세요',
      '보유량을 새로 받았어요. 확인하고 다시 팔아 주세요', '🪙 일반 원석 1개를 팔아 4코인을 받았어요', '판매는 끝났어요 · 보유량을 아직 못 받았어요. 연결을 확인해 주세요', '🪙 일반 원석 1개를 팔아 4코인을 받았어요', '🪙 일반 원석 24개를 팔아 96코인을 받았어요', '🪙 실타래 5개를 팔아 40코인을 받았어요'], '안내');
    eq(errors, []); console.log('material sale OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
