/* 서버 강제 코인 리셋(resetEpoch, CoinReset1) — cloud.js applyCloudState/mergeLocalDelta/pushSave 흐름 검증
   실행: node scripts/test-coin-reset-epoch.cjs (playwright-core · CHROME_BIN)
   외부 요청은 모두 막고, 서버는 이 파일 안에서 save_seq · _coinResetEpoch 규칙만 흉내 낸다.
   ① 일반 유저(epoch 0): 기존 mergeLocalDelta 코인 합산 동일
   ② srvEpoch 1 > cliEpoch 0: prev.coins 619,680 · base.coins 64,395 · srvCoins 342,050 · srvPeak 386,860
      → coins 342,050 · peakCoins 386,860 강제 덮어쓰기, 재저장 시 dCoins 0 (p_coins 342,050 · p_state._coinResetEpoch 1)
   ③ epoch 1 동기화 뒤 일반 코인 증가(+100) 정상 동작
   ④ save_player 응답이 더 큰 epoch 를 돌려주면(로컬이 리셋 전 표시값을 들고 자동 저장한 순간) 즉시 서버 값으로 덮어쓴다
   ⑤ conflict 응답에 더 큰 epoch 가 실려도 서버 값으로 덮어쓴다
   ⑥ 클라가 서버보다 큰 epoch 를 보내도 서버 epoch 는 그대로다(로컬도 그대로) */
'use strict';
const { chromium } = require('playwright-core'), assert = require('assert'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), URL0 = 'http://127.0.0.1:8086/', eq = assert.deepStrictEqual;
const copy = v => JSON.parse(JSON.stringify(v));
const int = v => { v = Number(v); return isFinite(v) ? Math.floor(v) : 0; };

/* 흉내 낸 서버 — save_player 의 resetEpoch 규칙(2026-12-27)만 옮긴 것 */
const db = { coins: 1000, tickets: 0, seq: 3, state: null, epoch: 0, lastSave: null, forceCount: 0 };
const player = () => ({ id: 'p1', nickname: 'TEST', coins: db.coins, tickets: db.tickets, save_seq: db.seq, state: copy(db.state) });
function handle(name, a) {
  if (name === 'get_player') return { ok: true, player: player(), coupons_used: 0 };
  if (name === 'save_player') {
    if (a.p_base_seq !== db.seq) return { ok: false, conflict: true, server_seq: db.seq, save_seq: db.seq, coin_reset_epoch: db.epoch, player: player() };
    db.lastSave = copy(a);
    const st = a.p_state || {}, srvEpoch = db.epoch;
    const cliEpoch = Math.max(int(st._coinResetEpoch), int(st.game && st.game._coinResetEpoch));
    const force = srvEpoch > 0 && srvEpoch > cliEpoch;
    let ns = copy(st);
    delete ns._coinResetEpoch;
    delete (ns.game || {})._coinResetEpoch;       /* 서버 화이트리스트: game 에 없는 키 */
    if (force) {
      db.forceCount++;
      const g = ns.game || (ns.game = {});
      g.coins = db.coins;                          /* 서버 코인 유지 */
      g.tickets = Math.min(g.tickets == null ? db.tickets : g.tickets, db.tickets);
      g.peakCoins = Math.max(int(db.state.game && db.state.game.peakCoins), db.coins);  /* 서버 최고치 유지 */
      ns._sec = db.state._sec;                     /* 버킷 그대로 */
    } else {
      db.coins = int(a.p_coins); db.tickets = int(a.p_tickets);
      if (ns.game) ns.game.coins = db.coins;
    }
    if (srvEpoch > 0) ns._coinResetEpoch = srvEpoch;   /* 서버 epoch 는 항상 서버 값 */
    db.state = ns; db.seq++;
    return { ok: true, player: player(), save_seq: db.seq, capped: false, coin_reset_epoch: srvEpoch, coin_reset: force };
  }
  return { ok: true };
}
/* 다른 기기가 번 만큼 서버에 반영 (코인 증감 포함) */
const add = (coins, change) => { const g = db.state.game; if (change) change(g); g.coins = int(g.coins) + coins; db.coins = g.coins; db.seq++; };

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

    const boot = async (extra) => {
      await p.evaluate((extra) => {
        localStorage.clear();
        ClawTown.storage.set('account', { id: 'p1', token: 'tok', nickname: 'TEST', save_seq: extra.save_seq });
        ClawTown.storage.set('saveOwner', 'p1');
        ClawTown.storage.set('profile', extra.profile);
        if (extra.base) ClawTown.storage.set('syncBase:p1', extra.base);
        if (extra.epochKey != null) ClawTown.storage.set('coinResetEpoch:p1', extra.epochKey);
      }, extra);
      await p.goto(URL0, { waitUntil: 'domcontentloaded' });
      await p.waitForFunction(() => window.ClawTown && ClawTown.cloud && ClawTown.cloud.isSynced());
    };
    const settle = async () => { await p.evaluate(() => ClawTown.cloud.pushSave()); await p.waitForFunction(() => ClawTown.cloud.saveIdle()); await p.waitForTimeout(250); };
    const local = () => p.evaluate(() => ({
      coins: ClawTown.game.coins(), peak: ClawTown.game.state.peakCoins,
      profCoins: (ClawTown.storage.get('profile', {}) || {}).coins, profPeak: (ClawTown.storage.get('profile', {}) || {}).peakCoins,
      epoch: ClawTown.storage.get('coinResetEpoch:p1', 0) || 0,
      baseCoins: ((ClawTown.storage.get('syncBase:p1', {}) || {}).game || {}).coins,
      baseEpoch: (ClawTown.storage.get('syncBase:p1', {}) || {}).epoch || 0
    }));
    const srv = () => ({ coins: db.coins, gCoins: int(db.state.game.coins), peak: int(db.state.game.peakCoins), epoch: db.epoch, seq: db.seq, stateEpoch: db.state._coinResetEpoch == null ? 0 : int(db.state._coinResetEpoch) });

    /* ───────── ① 일반 유저(epoch 0): 기존 mergeLocalDelta 코인 합산 그대로 ───────── */
    await p.evaluate(() => { localStorage.clear(); });
    await p.goto(URL0, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.ClawTown && ClawTown.cloud && !ClawTown.cloud.isLoggedIn());
    db.coins = 1000; db.tickets = 0; db.seq = 3; db.epoch = 0;
    db.state = { game: copy(game), myroom: {}, onboarding_completed: true };
    db.state.game.coins = 1000; db.state.game.peakCoins = 1000;
    await boot({ save_seq: 3, profile: copy(db.state.game) });
    await p.waitForTimeout(300);
    let L = await local(); let S = srv();
    eq([L.coins, L.epoch, L.baseEpoch, L.baseCoins], [1000, 0, 0, 1000], '① 처음: 일반 유저 epoch 0');
    /* 다른 기기가 3,000 을 벌어 저장 → 이 기기는 +50 벌고 자동 저장(충돌 → 델타 합산) */
    add(3000); await p.evaluate(() => ClawTown.game.earnCoins(50));
    await settle(); await p.waitForTimeout(300);
    L = await local(); S = srv();
    eq([L.coins, S.coins, S.gCoins], [4050, 4050, 4050], '① 일반 유저 델타 합산(1000+3000+50)');
    eq([S.epoch, S.stateEpoch, db.forceCount, L.epoch], [0, 0, 0, 0], '① 일반 유저: epoch 0 · 강제 리셋 0회');

    /* ───────── ② srvEpoch 1 > cliEpoch 0: 619,680 → 342,050 강제 덮어쓰기 ───────── */
    db.epoch = 1; db.coins = 342050; db.seq += 1;
    db.state.game.coins = 342050; db.state.game.peakCoins = 386860; db.state._coinResetEpoch = 1;
    db.state._sec = { coins: 5000, ts: Math.round(Date.now() / 1000) };
    const stale = copy(db.state.game);
    Object.assign(stale, { coins: 619680, peakCoins: 619680 });
    const base = { seq: db.seq - 1, epoch: 0, game: Object.assign(copy(db.state.game), { coins: 64395, peakCoins: 386860 }), myroom: {} };
    await boot({ save_seq: db.seq - 1, profile: stale, base: base });      /* 새로고침 → bootSync → get_player */
    await p.waitForFunction(() => ClawTown.game.coins() === 342050, null, { timeout: 8000 });
    await p.waitForTimeout(400);
    L = await local(); S = srv();
    eq([L.coins, L.peak, L.profCoins, L.profPeak], [342050, 386860, 342050, 386860], '② 강제 덮어쓰기: 메모리·저장 profile coins 342,050 · peakCoins 386,860');
    eq([L.epoch, L.baseEpoch, L.baseCoins, S.coins, S.peak, S.epoch], [1, 1, 342050, 342050, 386860, 1], '② epoch 1 · syncBase 갱신');
    const before = db.seq;
    await settle(); await p.waitForTimeout(300);
    S = srv(); L = await local();
    eq([db.forceCount, db.lastSave.p_coins, int(db.lastSave.p_state._coinResetEpoch), db.lastSave.p_state.game.coins], [0, 342050, 1, 342050], '② 재저장: p_coins 342,050 · p_state._coinResetEpoch 1 → dCoins 0 (강제 0회)');
    eq([S.coins, S.gCoins, S.peak, S.seq, S.epoch], [342050, 342050, 386860, before + 1, 1], '② 재저장 뒤 서버 값 그대로(seq 만 +1)');

    /* ───────── ③ epoch 1 동기화 뒤 일반 코인 증가(+100) 정상 ───────── */
    await p.evaluate(() => ClawTown.game.earnCoins(100));
    await settle(); await p.waitForTimeout(300);
    L = await local(); S = srv();
    eq([L.coins, S.coins, S.gCoins, S.peak, int(db.lastSave.p_state._coinResetEpoch)], [342150, 342150, 342150, 386860, 1], '③ epoch 1 뒤 +100 정상 반영');
    eq([L.epoch, db.forceCount], [1, 0], '③ epoch 유지 · 강제 0회');

    /* ───────── ④ 자동 저장 응답이 더 큰 epoch(2)와 서버 코인을 돌려주면 즉시 덮어쓴다 ───────── */
    /* 서버에 epoch 2 리셋이 적용됨(코인 342,050 · 최고 386,860), 이 기기는 아직 epoch 1 + 342,150 */
    db.epoch = 2; db.coins = 342050; db.state.game.coins = 342050; db.state.game.peakCoins = 386860; db.state._coinResetEpoch = 2;
    await p.evaluate(() => ClawTown.cloud.pushSave());       /* 로컬 옛 값을 그대로 올림 → 서버가 강제 리셋 */
    await p.waitForTimeout(900); await p.waitForFunction(() => ClawTown.cloud.saveIdle(), null, { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(500);
    L = await local(); S = srv();
    eq([db.forceCount, db.lastSave.p_coins], [1, 342150], '④ 옛 로컬 값(342,150)을 올린 저장은 서버가 강제(1회)');
    eq([L.coins, L.peak, L.profCoins, L.profPeak, L.epoch], [342050, 386860, 342050, 386860, 2], '④ 응답의 epoch 2 를 받아 즉시 서버 값으로 덮어쓰기');
    eq([S.coins, S.gCoins, S.peak], [342050, 342050, 386860], '④ 서버 값 유지');
    await settle(); await p.waitForTimeout(300);
    L = await local(); S = srv();
    eq([db.forceCount, db.lastSave.p_coins, int(db.lastSave.p_state._coinResetEpoch)], [1, 342050, 2], '④ 덮어쓴 뒤 저장은 epoch 2 · dCoins 0');

    /* ───────── ⑤ conflict 응답에 더 큰 epoch(3)가 실려도 서버 값으로 덮어쓴다 ───────── */
    db.epoch = 3; db.coins = 342050; db.state.game.coins = 342050; db.state.game.peakCoins = 386860; db.state._coinResetEpoch = 3;
    db.seq += 1;                                             /* 다른 기기가 먼저 저장 → 이 기기 저장은 conflict */
    await p.evaluate(() => ClawTown.game.earnCoins(30));     /* 로컬 342,080 */
    await settle(); await p.waitForTimeout(600);
    L = await local(); S = srv();
    eq([L.coins, L.peak, L.epoch, L.baseEpoch, L.baseCoins], [342050, 386860, 3, 3, 342050], '⑤ conflict 경로에서도 강제 덮어쓰기 · epoch 3');
    eq([S.coins, S.gCoins, S.peak, S.epoch], [342050, 342050, 386860, 3], '⑤ 서버 값 유지');
    /* conflict 뒤 로컬 델타(다른 진행)가 없었으므로 강제 저장은 추가되지 않는다 */
    eq(db.forceCount, 1, '⑤ conflict 경로에서 서버 강제 저장은 추가 0회');

    /* ───────── ⑥ 클라가 서버보다 큰 epoch(99)를 보내도 서버 epoch 는 그대로(3) ───────── */
    await p.evaluate(() => ClawTown.game.earnCoins(100));
    await settle(); await p.waitForTimeout(300);
    L = await local(); S = srv();
    eq([L.coins, S.coins, S.epoch, S.stateEpoch, int(db.lastSave.p_state._coinResetEpoch)], [342150, 342150, 3, 3, 3], '⑥ epoch 3 유지 · +100 정상');

    eq(errors, []);
    console.log('coin reset epoch OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
