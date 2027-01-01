/* 두 기기 저장 충돌에서 광산 결과가 사라지거나 두 번 들어가지 않는가
   실행: node scripts/test-mine-conflict.cjs (playwright-core · CHROME_BIN)
   외부 요청은 모두 막고, 서버는 이 파일 안에서 save_seq 규칙만 흉내 낸다. */
'use strict';
const { chromium } = require('playwright-core'), assert = require('assert'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), URL0 = 'http://127.0.0.1:8086/', eq = assert.deepStrictEqual;
const copy = v => JSON.parse(JSON.stringify(v));
const db = { coins: 1000, tickets: 0, seq: 3, state: null, saveDown: false, stage: null };
const player = () => ({ id: 'p1', nickname: 'TEST', coins: db.coins, tickets: db.tickets, save_seq: db.seq, state: copy(db.state) });
/* 운영 서버처럼 키 순서를 바꿔 저장한다 */
const sorted = v => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
function handle(name, a) {
  if (name === 'get_player') return { ok: true, player: player(), coupons_used: 0 };
  if (name === 'save_player') {
    if (db.saveDown) throw new Error('down');
    if (a.p_base_seq !== db.seq) return { ok: false, conflict: true, server_seq: db.seq, player: player() };
    db.coins = a.p_coins; db.tickets = a.p_tickets; db.state = sorted(copy(a.p_state)); db.seq++;
    return { ok: true, player: player(), save_seq: db.seq };
  }
  if (name === 'submit_mine_stage_run') return db.stage(a);
  return { ok: true };
}
/* 다른 기기가 서버에 먼저 저장한 것 */
function other(change) { change(db.state.game); db.coins = db.state.game.coins; db.seq++; }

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
    await p.waitForFunction(() => window.ClawTown && ClawTown.game && window.MineLink);
    const game = await p.evaluate(() => { return JSON.parse(JSON.stringify(ClawTown.game.state)); });
    Object.assign(game, { coins: 1000, mailbox: { coinCredits: 0, ticketCredits: 0 }, residentTour: { owner: 'p1', index: 99, done: true, skipped: true }, workshopTour: { owner: 'p1', index: 99, skipped: true, granted: true },
      workshop: { stock: { gem: 5, cloth: 10 }, revision: 1, plans: {}, locked: {}, crafted: {}, gift: -1 },
      mine: { ore: 100, rainbow: 5, relic: 1, best: 50, bestRunRainbow: 2, stages: { n1_1: { stars: 1, best: 40 } }, stageClaims: { n1_1: 1 }, stageXp: 0, next: 4, party: [], sets: [null, null, null], first25: false, lastRun: '', stageLast: null,
        items: [{ uid: 1, t: 6, lv: 1, owner: null }, { uid: 2, t: 8, lv: 0, owner: 'abyssinian' }, { uid: 3, t: 9, lv: 0, owner: null }] } });
    // Seed the mock server after replacing game.mine, using the same KST ticket defaults as the client.
    game.mine.tickets = await p.evaluate(() => window.ClawMineStages.normalizeTickets());
    db.state = sorted({ game, myroom: {}, onboarding_completed: true });
    await p.evaluate(() => { localStorage.clear(); ClawTown.storage.set('account', { id: 'p1', token: 'tok', nickname: 'TEST', save_seq: 3 }); });
    await p.goto(URL0, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.ClawTown && ClawTown.cloud && ClawTown.cloud.isSynced());
    const settle = async () => { await p.evaluate(() => ClawTown.cloud.pushSave()); await p.waitForFunction(() => ClawTown.cloud.saveIdle()); };
    const mine = () => p.evaluate(() => JSON.parse(JSON.stringify(ClawTown.game.state.mine)));
    const same = async what => eq(sorted(await mine()), db.state.game.mine, what + ': 기기와 서버가 같다');
    await p.waitForTimeout(1500); await settle();

    /* 1) 재료 · 별 · 최고 기록 · 장신구 */
    other(g => { g.coins += 5; g.mine.ore -= 30; g.mine.best = 90; g.mine.stages.n1_1 = { stars: 3, best: 70 }; g.mine.stageClaims.n1_1 = 3; g.mine.party = ['alpaca_baby'];
      g.mine.items.find(x => x.uid === 1).lv = 2; g.mine.items.find(x => x.uid === 3).owner = 'alpaca_baby'; g.mine.items.push({ uid: 4, t: 0, lv: 0, owner: null }); g.mine.next = 5; });
    await p.evaluate(() => { const m = ClawTown.game.state.mine; m.ore += 40; m.rainbow += 2; m.relic += 1; m.best = 80; m.bestRunRainbow = 4; m.lastRun = 'run-a';
      m.stages.n1_1 = { stars: 2, best: 60 }; m.stages.n1_2 = { stars: 2, best: 55 }; m.stageClaims.n1_2 = 2;
      m.items.find(x => x.uid === 1).lv = 2; m.items.find(x => x.uid === 1).owner = 'alpaca_baby'; m.items = m.items.filter(x => x.uid !== 2); m.items.push({ uid: 4, t: 10, lv: 0, owner: null }); m.next = 5; ClawTown.game.earnCoins(20); });
    await settle();
    let m = await mine();
    eq([m.ore, m.rainbow, m.relic, m.best, m.bestRunRainbow, m.lastRun, m.party], [110, 7, 2, 90, 4, 'run-a', ['alpaca_baby']]);
    eq(m.stages, { n1_1: { stars: 3, best: 70 }, n1_2: { stars: 2, best: 55 } }); eq(m.stageClaims, { n1_1: 3, n1_2: 2 });
    eq(m.items.map(x => [x.uid, x.t, x.lv, x.owner]), [[1, 6, 3, 'alpaca_baby'], [3, 9, 0, null], [4, 0, 0, null], [5, 10, 0, null]], '두 기기의 강화·장착·분해·제작을 모두 살리고, 인형 하나에 하나만');
    eq([m.next, await p.evaluate(() => ClawTown.game.coins()), db.coins], [6, 1025, 1025]); await same('충돌');

    /* 2) 다시 맞춰도 늘지 않는다 */
    await p.evaluate(() => ClawTown.cloud.refresh()); await p.waitForTimeout(400); await settle(); eq((await mine()).ore, 110); await same('재동기화');

    /* 3) 이 기기에서 바꾼 것이 없으면 서버 값 그대로 */
    other(g => { g.mine.ore = 7; g.mine.items = g.mine.items.filter(x => x.uid !== 5); });
    await p.evaluate(() => ClawTown.game.earnCoins(1)); await settle(); m = await mine(); eq([m.ore, m.items.length], [7, 3]); await same('변경 없음');

    /* 4) 스테이지 보상을 받은 직후 저장이 실패하고 다시 맞춰도 보상은 한 번 */
    db.stage = a => { const base = a.p_depth * 2 + a.p_ore * 2; const g = db.state.game; g.mine.ore += 12; g.coins += 200; g.workshop.stock.cloth += 3; g.mine.stages.n1_3 = { stars: 1, best: base }; g.mine.stageClaims.n1_3 = 1; db.coins = g.coins; db.seq++;
      return { ok: true, stageId: 'n1_3', mode: 'normal', score: base, stars: 1, prevStars: 0, newStars: 1, best: base, firstClear: [1], rewards: { coins: 200, ore: 12, cloth: 3, relic: 0, rainbow: 0 }, xp: 1, xpFirst: 6, revived: false, flagged: false, player: player(), save_seq: db.seq }; };
    const before = await p.evaluate(() => [ClawTown.game.state.mine.ore, ClawTown.game.coins(), ClawTown.game.state.workshop.stock.cloth]);
    db.saveDown = true;
    await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); ClawTown.game.showScreen('mine');
      MineScreen.ui.party = ['abyssinian', 'acorn_squirrel', 'alpaca_baby']; MineScreen.begin(true, { mode: 'normal', stageId: 'n1_3', session: 'session-token-000001' }); MineScreen.state.stageStartedAt = Date.now() - 60000; MineScreen.state.deep = 20; MineScreen.state.loot = 9; document.getElementById('mnSettle').click(); });
    await p.waitForFunction(o => ClawTown.game.state.mine.ore >= o + 21, before[0]); await p.waitForTimeout(500);
    const got = await p.evaluate(() => [ClawTown.game.state.mine.ore, ClawTown.game.coins(), ClawTown.game.state.workshop.stock.cloth]);
    eq(got[0] - before[0], 9 + 12, '캔 원석 9 + 보상 12');
    db.saveDown = false; await p.evaluate(() => ClawTown.cloud.refresh()); await p.waitForTimeout(400); await settle();
    eq(await p.evaluate(() => [ClawTown.game.state.mine.ore, ClawTown.game.coins(), ClawTown.game.state.workshop.stock.cloth]), got, '보상이 한 번 더 더해지지 않는다'); await same('스테이지 보상');

    /* 5) 판을 하는 사이 다른 기기가 저장했어도 그 진행이 남고 보상은 한 번 */
    other(g => { g.coins += 7; g.mine.rainbow += 3; });
    const mid = await p.evaluate(() => [ClawTown.game.state.mine.ore, ClawTown.game.coins(), ClawTown.game.state.mine.rainbow]);
    await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); MineScreen.begin(true, { mode: 'normal', stageId: 'n1_3', session: 'session-token-000002' });
      MineScreen.state.stageStartedAt = Date.now() - 60000; MineScreen.state.deep = 20; MineScreen.state.loot = 5; document.getElementById('mnSettle').click(); });
    await p.waitForFunction(o => ClawTown.game.state.mine.ore >= o + 17, mid[0]); await p.waitForTimeout(800); await settle();
    eq(await p.evaluate(() => [ClawTown.game.state.mine.ore, ClawTown.game.coins(), ClawTown.game.state.mine.rainbow]), [mid[0] + 17, mid[1] + 207, mid[2] + 3]); await same('다른 기기 + 스테이지 보상');
    eq(errors, []); console.log('mine conflict OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
