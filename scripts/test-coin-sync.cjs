/* 다른 기기가 저장한 뒤 이 기기가 지급(우편·레벨·교환권·분수·쿠폰)을 받아도 서로의 코인을 덮어쓰거나 두 번 더하지 않는가 + 가방 보유량 갱신
   실행: node scripts/test-coin-sync.cjs (playwright-core · CHROME_BIN)
   외부 요청은 모두 막고, 서버는 이 파일 안에서 save_seq 규칙만 흉내 낸다. */
'use strict';
const { chromium } = require('playwright-core'), assert = require('assert'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), URL0 = 'http://127.0.0.1:8086/', eq = assert.deepStrictEqual;
const copy = v => JSON.parse(JSON.stringify(v));
const db = { coins: 1000, tickets: 0, seq: 3, state: null, saveDown: false, grant: null };
const player = () => ({ id: 'p1', nickname: 'TEST', coins: db.coins, tickets: db.tickets, save_seq: db.seq, state: copy(db.state) });
function handle(name, a) {
  if (name === 'get_player') return { ok: true, player: player(), coupons_used: 0 };
  if (name === 'save_player') {
    if (db.saveDown) throw new Error('down');
    if (a.p_base_seq !== db.seq) return { ok: false, conflict: true, server_seq: db.seq, player: player() };
    db.coins = a.p_coins; db.tickets = a.p_tickets; db.state = copy(a.p_state); db.seq++;
    return { ok: true, player: player(), save_seq: db.seq };
  }
  if (db.grant && db.grant[name]) return db.grant[name](a);
  return { ok: true };
}
const add = (coins, change) => { const g = db.state.game; if (change) change(g); g.coins += coins; db.coins = g.coins; db.seq++; };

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
    Object.assign(game, { coins: 1000, lastCoin: Date.now() + 9e6, mailbox: { coinCredits: 0, ticketCredits: 0 }, residentTour: { owner: 'p1', index: 99, done: true, skipped: true }, workshopTour: { owner: 'p1', index: 99, skipped: true, granted: true },
      workshop: { stock: { gem: 5 }, revision: 1, plans: {}, locked: {}, crafted: {}, gift: -1 } });
    db.state = { game, myroom: {}, onboarding_completed: true };
    await p.evaluate(() => { localStorage.clear(); ClawTown.storage.set('account', { id: 'p1', token: 'tok', nickname: 'TEST', save_seq: 3 }); });
    await p.goto(URL0, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.ClawTown && ClawTown.cloud && ClawTown.cloud.isSynced());
    const settle = async () => { await p.evaluate(() => ClawTown.cloud.pushSave()); await p.waitForFunction(() => ClawTown.cloud.saveIdle()); };
    const now = () => p.evaluate(() => [ClawTown.game.coins(), ClawTown.game.state.tickets, ClawTown.game.state.workshop.stock.gem]);
    const same = async (want, what) => { await settle(); eq(await now(), want, what + ': 이 기기'); eq([db.coins, db.tickets, db.state.game.workshop.stock.gem], want, what + ': 서버'); };
    const grant = (n, coins, tickets, gem) => p.evaluate(([n, coins, tickets, gem, pl]) => {
      const c = ClawTown.cloud, st = ClawTown.game.state;
      st.mailbox = copyBox(pl); st.workshop.stock.gem += gem; st.workshop.revision++; ClawTown.game.addCurrency(coins, tickets, 'mail');
      function copyBox(x) { return JSON.parse(JSON.stringify(x.state.game.mailbox)); }
      ClawCloud.applyGrant(pl, { coins, tickets, stock: { gem } }, n);
    }, [n, coins, tickets, gem, player()]);
    const server = (coins, tickets, gem) => { db.tickets += tickets; add(coins, g => { g.tickets = db.tickets; g.workshop.stock.gem += gem; g.workshop.revision++; g.mailbox.coinCredits += coins; g.mailbox.ticketCredits += tickets; }); };
    await p.waitForTimeout(1200); await same([1000, 0, 5], '처음');

    /* 1) 다른 기기가 3,000 을 벌어 저장한 뒤 이 기기가 지급을 받는다 */
    add(3000); server(100, 2, 4); await grant(1, 100, 2, 4); await same([4100, 2, 9], '다른 기기 + 지급');
    /* 2) 평소: 지급 뒤 이 기기에서 더 벌고 저장 */
    server(50, 0, 0); await grant(1, 50, 0, 0); await p.evaluate(() => ClawTown.game.earnCoins(7)); await same([4157, 2, 9], '평소 지급');
    /* 3) 지급 직후 저장이 실패하고 다시 맞춰도 한 번 */
    server(20, 1, 1); db.saveDown = true; await grant(1, 20, 1, 1); await p.evaluate(() => ClawTown.cloud.pushSave()); db.saveDown = false;
    await p.evaluate(() => ClawTown.cloud.refresh()); await p.waitForTimeout(400); await same([4177, 3, 10], '저장 실패 뒤');
    /* 4) 번호를 올리지 않은 응답(이미 받음 등) + 다른 기기가 한 번 저장 */
    add(500); await grant(0, 0, 0, 0); await p.evaluate(() => ClawTown.game.earnCoins(1)); await same([4678, 3, 10], '지급 없는 응답');

    /* 5) 쿠폰: 실제 화면 코드 */
    db.grant = { redeem_coupon: () => { add(200); return { ok: true, coins: 200, tickets: 0, coupons_used: 1, save_seq: db.seq }; } };
    add(10); await p.evaluate(() => ClawTown.cloud.redeem('X')); await same([4888, 3, 10], '쿠폰');

    /* 6) 분수: 실제 화면 코드. 상태 조회와 소원 모두 */
    const wish = await p.evaluate(() => JSON.parse(JSON.stringify(ClawWishData.initial())));
    db.grant = {
      get_wish_fountain: () => ({ ok: true, state: wish, save_seq: db.seq, serverNow: Date.now() }),
      make_fountain_wish: () => { Object.assign(wish, { totalWishes: wish.totalWishes + 1, coinCredits: wish.coinCredits + 30 }); add(30, g => { g.wishFountain = copy(wish); g.wishOwner = 'p1'; });
        return { ok: true, state: copy(wish), reward: { type: 'coin', amount: 30 }, save_seq: db.seq, serverNow: Date.now() }; } };
    await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); ClawTown.game.showScreen('events'); });
    await p.waitForTimeout(800); add(5);
    const button = p.locator('#wishMake').first();
    await button.click(); await p.waitForTimeout(1200); await same([4923, 3, 10], '분수');

    /* 7) 가방을 열어 둔 채 코인이 바뀌면 목록과 상세가 따라간다 */
    await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); ClawTown.game.showScreen('myroom'); document.getElementById('bagOpen').click(); });
    const first = () => p.locator('.bag-grid b').first().innerText(), detail = () => p.locator('#bagSheet section > b').innerText();
    eq(await first(), '4923'); await p.evaluate(() => ClawTown.game.earnCoins(1)); eq(await first(), '4924', '목록');
    await p.locator('.bag-grid button').first().click(); await p.evaluate(() => ClawTown.game.earnCoins(76)); eq(await detail(), '보유 5,000개', '상세');
    await p.locator('#bagSheet section button').first().click(); eq(await first(), '5000', '목록으로 돌아온 뒤');
    eq(errors, []); console.log('coin sync OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
