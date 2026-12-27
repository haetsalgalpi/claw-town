/* 광산 정산 저장 실패 — 실패하면 아무것도 남기지 않고, 다시 시도하면 한 번만 들어오는가
   실행: node scripts/test-mine-settle-retry.cjs (playwright-core · CHROME_BIN) */
'use strict';
const { chromium } = require('playwright-core'), assert = require('assert'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), URL0 = 'http://127.0.0.1:8097/', eq = assert.deepStrictEqual;

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  try {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })).newPage(), errors = [];
    p.setDefaultTimeout(6000); p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept());
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p.route(URL0 + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname); return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort()); });
    const boot = async () => {
      await p.goto(URL0, { waitUntil: 'domcontentloaded' });
      await p.waitForFunction(() => window.ClawTown && ClawTown.game && window.MineScreen);
      await p.addStyleTag({ content: '#dailyBannerModal { display: none !important; }' });
      /* 저장 실패는 프로필 저장만 막아 흉내 낸다. 서버 제출은 세기만 한다 */
      await p.evaluate(() => {
        const st = ClawTown.game.state; st.lastCoin = Date.now() + 9e6; st.residentTour = { index: 99, done: true, skipped: true }; st.featureGuides = { mine: true }; /* 안내는 이미 본 상태 */
        const store = ClawTown.storage, set = store.set.bind(store); window.__fail = false; window.__tries = 0;
        store.set = (k, v) => { if (k === 'profile' && window.__fail) { window.__tries++; return false; } return set(k, v); };
        window.__sent = []; window.__mastery = 0;
        if (window.ClawMastery) { ClawMastery.on = ClawMastery.on || (() => true); ClawMastery.mineRun = () => { window.__mastery++; }; }
      });
    };
    const read = saved => p.evaluate(saved => {
      const g = saved ? ClawTown.storage.get('profile', {}) : ClawTown.game.state, m = g.mine || {}, w = (g.workshop || {}).stock || {};
      return { coins: g.coins, earned: g.coinsEarned, ore: m.ore || 0, rainbow: m.rainbow || 0, relic: m.relic || 0, cloth: w.cloth || 0, best: m.best || 0, first25: !!m.first25,
        lastRun: m.lastRun || '', stages: m.stages || {}, claims: m.stageClaims || {}, xp: m.stageXp || 0, tickets: (m.tickets || {}).count };
    }, !!saved);
    const run = (mode, deep) => p.evaluate(([mode, deep]) => {
      document.querySelectorAll('dialog[open]').forEach(d => d.close()); ClawTown.game.showScreen('mine');
      MineScreen.ui.party = ['abyssinian', 'acorn_squirrel', 'alpaca_baby'];
      MineScreen.begin(true, mode === 'endless' ? undefined : { mode: 'normal', stageId: 'n1_1' });
      const s = MineScreen.state; s.deep = deep; s.record = deep; s.loot = 30; s.rare = 2; s.relic = 1;
      ClawTown.game.showScreen('myroom'); ClawTown.game.showScreen('mine');
      document.getElementById('mnPartyBtn').click();
    }, [mode, deep]);
    const ui = () => p.evaluate(() => ({ settling: MineScreen.state.settling, over: MineScreen.state.over, panel: document.getElementById('mnPanel').open, sum: document.getElementById('mnSummary').open, text: document.getElementById('mnSettle').textContent }));
    const settle = () => p.locator('#mnSettle').click();
    const failed = { settling: true, over: false, panel: true, sum: false, text: '정산 다시 시도' };
    const gain = (a, b) => ['coins', 'earned', 'ore', 'rainbow', 'relic', 'cloth', 'xp'].map(k => b[k] - a[k]);
    const wipe = () => p.evaluate(() => { const m = ClawTown.game.state.mine; m.stages = {}; m.stageClaims = {}; m.stageXp = 0; m.best = 0; m.first25 = false; m.lastRun = ''; ClawTown.game.writeProfile(); });

    /* 1) 기준: 저장이 되는 정산 한 번 */
    await boot(); await wipe(); let a = await read(); await run('normal', 200); const ticket = (await read()).tickets; await settle(); let z = await read();
    const want = gain(a, z), stars = z.stages.n1_1; assert(want[0] > 0 && want[2] >= 30 && stars.stars === 3, '3별 보상'); eq(await read(true), z);
    const mastery = await p.evaluate(() => __mastery);

    /* 2) 두 번 실패해도 메모리·저장이 그대로, 연타로 다시 시도하면 기준과 똑같이 한 번 */
    await wipe(); await run('normal', 200); a = await read(); const disk = await read(true);
    await p.evaluate(() => { __fail = true; __mastery = 0; }); await settle(); eq(await ui(), failed, '실패 안내'); eq(await read(), a, '실패 뒤 메모리'); eq(await read(true), disk, '실패 뒤 저장');
    await settle(); eq(await ui(), failed); eq(await read(), a, '두 번째 실패'); assert(await p.evaluate(() => __tries >= 2), '다시 저장을 시도한다');
    await p.evaluate(() => { __fail = false; const b = document.getElementById('mnSettle'); b.click(); b.click(); b.click(); });
    z = await read(); eq(gain(a, z), want, '재시도 뒤 보상'); eq([z.stages.n1_1, z.claims.n1_1, z.tickets], [stars, 3, a.tickets]); eq(await read(true), z, '저장됨');
    eq([await p.evaluate(() => __mastery), (await ui()).sum, (await ui()).over], [mastery, true, true], '숙련도 한 번');

    /* 2-2) 공방 재고가 비어 있던 사람도 실패한 보상이 남지 않는다 */
    for (const deep of [20, 40, 80, 200]) {
      await wipe(); await run('normal', deep); await p.evaluate(() => { ClawTown.game.state.workshop.stock = {}; __fail = true; }); a = await read();
      await settle(); await settle(); eq(await p.evaluate(() => ClawTown.game.state.workshop.stock), {}, '빈 재고 ' + deep);
      await p.evaluate(() => { __fail = false; document.getElementById('mnSettle').click(); });
      z = await read(); eq(z.cloth, (z.claims.n1_1 || 0) ? want[5] : 0, '원단 한 번 ' + deep); eq(await read(true), z);
    }

    /* 3) 실패한 채 다른 화면에 다녀오거나 앱을 다시 열어도 같은 판의 정산부터 */
    await wipe(); await run('normal', 200); a = await read(); const id = await p.evaluate(() => MineScreen.state.currentRun);
    await p.evaluate(() => { __fail = true; }); await settle();
    await p.evaluate(() => { ClawTown.game.showScreen('myroom'); ClawTown.game.showScreen('mine'); }); eq(await ui(), failed, '다녀온 뒤');
    await boot(); await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); ClawTown.game.showScreen('mine'); });
    eq([await ui(), await p.evaluate(() => MineScreen.state.currentRun)], [failed, id], '다시 열어도 같은 판'); eq((await read()).tickets, a.tickets);
    a = await read(); await settle(); z = await read(); eq([gain(a, z), z.stages.n1_1, z.lastRun], [want, stars, id], '다시 연 뒤 정산');
    await boot(); await p.evaluate(() => ClawTown.game.showScreen('mine')); eq([(await ui()).settling, gain(z, await read()).slice(2)], [false, [0, 0, 0, 0, 0]], '끝난 판은 다시 나오지 않는다');

    /* 4) 로그인한 무한 판: 점수는 저장이 된 뒤 한 번만 보낸다 */
    await p.evaluate(() => { window.ClawCloud = { account: { id: 'u1', token: 't' }, saveSoon() {}, pushSave() {}, rpcRaw: (f, b) => { __sent.push([f, b && (b.p_session_token || '')]); return Promise.resolve({ ok: false }); } }; });
    await run('endless', 60); await p.evaluate(() => { MineScreen.state.scoreSession = 's1'; __sent = []; __fail = true; }); a = await read();
    const sent = () => p.evaluate(() => __sent.filter(x => /^submit_/.test(x[0])));
    await settle(); await settle(); eq([await sent(), await read()], [[], a], '실패 중에는 보내지 않는다');
    await p.evaluate(() => { __fail = false; const b = document.getElementById('mnSettle'); b.click(); b.click(); });
    eq(await sent(), [['submit_mine_run', 's1']], '점수 한 번'); eq((await read()).ore - a.ore, 30);
    /* 5) 로그인한 스테이지 판: 서버 정산도 한 번. 보상은 서버가 준다 */
    await run('normal', 200); await p.evaluate(() => { MineScreen.state.stageSession = 'g1'; __sent = []; __fail = true; }); a = await read();
    await settle(); eq([await sent(), await read()], [[], a]);
    await p.evaluate(() => { __fail = false; const b = document.getElementById('mnSettle'); b.click(); b.click(); });
    eq(await sent(), [['submit_mine_stage_run', 'g1']], '서버 정산 한 번'); eq((await read()).coins, a.coins);
    eq(ticket != null, true); eq(errors, []); console.log('mine settle retry OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
