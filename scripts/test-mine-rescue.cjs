/* 광산 행동력 소진 창 — 닫기·뒤로가기로 정산을 건너뛸 수 없고, 정산·부활은 한 번만 되는가
   실행: node scripts/test-mine-rescue.cjs (playwright-core · CHROME_BIN) */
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
    await p.goto(URL0, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.ClawTown && ClawTown.game);
    await p.addStyleTag({ content: '#dailyBannerModal { display: none !important; }' });
    /* 다이아 상점은 흉내만 낸다: 부활 요청을 세고, 답은 시험이 정한 때 준다 */
    await p.evaluate(() => {
      const st = ClawTown.game.state; st.lastCoin = Date.now() + 9e6; st.residentTour = { index: 99, done: true, skipped: true };
      const shop = window.ClawDiaShop; window.__rev = [];
      shop.visible = () => true; shop.canRevive = () => true; shop.reviveInfo = () => ({ price: 20, left: 5, limit: 5, dia: 100 });
      shop.revive = run => new Promise(r => window.__rev.push({ run, reply: r }));
    });
    const get = () => p.evaluate(() => { const s = MineScreen.state, m = ClawTown.game.state.mine; return { ore: m.ore || 0, stars: ((m.stages || {}).n1_1 || {}).stars || 0, rescue: !!s.rescue, open: document.getElementById('mnPanel').open, mine: document.getElementById('screen-mine').classList.contains('active') }; });
    const shut = { rescue: true, open: true, mine: true };
    const part = ({ rescue, open, mine }) => ({ rescue, open, mine });
    /* 목표를 넘긴 판에서 행동력이 다 떨어진 순간 */
    const drain = async () => {
      await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); ClawTown.game.showScreen('mine'); });
      await p.evaluate(() => { MineScreen.ui.party = ['abyssinian', 'acorn_squirrel', 'alpaca_baby']; MineScreen.begin(true, { mode: 'normal', stageId: 'n1_1' });
const s = MineScreen.state; s.deep = 60; s.loot = 30; s.lives = 0; s.team = []; s.energy = 3; s.cap = 3; s.shield = 0;
        /* 바로 아래 칸만 3으로 캘 수 있는 암석, 둘레는 4짜리 → 한 칸 캐면 행동력이 끝난다 */
        for (let j = s.y + 1; j <= s.y + 12; j++) s.grid.set(j, [2, 2, 2, 2, 2, 2, 2]);
        s.grid.set(s.y, [2, 2, 2, 2, 2, 2, 2]); s.discount.add((s.y + 1) * 7 + s.x); s.discCut.set((s.y + 1) * 7 + s.x, 1); ClawTown.game.showScreen('myroom'); ClawTown.game.showScreen('mine');
        window.__cell = `.mn-cell[data-i="${s.x}"][data-j="${s.y + 1}"]`; });
      await p.locator(await p.evaluate(() => __cell)).click(); await p.waitForTimeout(150);
      eq(part(await get()), shut, '소진 창이 열린다');
    };
    /* 1) X 는 보이지 않고, 눌러도·뒤로가기를 거듭해도 창이 남는다 */
    await drain(); const start = await get();
    eq(await p.locator('#mnPanelClose').isVisible(), false, 'X 숨김');
    await p.evaluate(() => document.getElementById('mnPanelClose').click()); eq(part(await get()), shut, 'X');
    for (let i = 0; i < 4; i++) await p.keyboard.press('Escape');
    await p.waitForTimeout(100); eq(part(await get()), shut, '뒤로가기');
    await p.evaluate(() => document.getElementById('mnPanel').close()); await p.waitForTimeout(100); eq(part(await get()), shut, '브라우저가 닫아도');
    /* 2) 다른 화면에 다녀와도 소진 창부터 */
    await p.evaluate(() => ClawTown.game.showScreen('myroom')); await p.waitForTimeout(100); eq((await get()).open, false);
    await p.evaluate(() => ClawTown.game.showScreen('mine')); await p.waitForTimeout(100); eq(part(await get()), shut, '다녀온 뒤');
    /* 3) 정산하면 별과 원석이 한 번 들어온다 */
    await p.locator('#mnSettle').click(); await p.waitForTimeout(200); const paid = await get();
    eq([paid.ore - start.ore >= 30, paid.stars >= 1, paid.rescue], [true, true, false], '정산');
    await p.evaluate(() => { document.getElementById('mnSettle').click(); document.getElementById('mnPanelClose').click(); }); eq((await get()).ore, paid.ore, '두 번 정산되지 않는다');
    /* 4) 부활 답을 기다리는 동안은 정산도 부활도 다시 되지 않는다. 화면을 다시 그려도 그대로 */
    await drain(); const wait = await get();
    await p.locator('#mnRevive').click();
    await p.evaluate(() => { const s = document.getElementById('mnSettle'), r = document.getElementById('mnRevive'); s.disabled = false; r.disabled = false; s.click(); r.click(); });
    await p.evaluate(() => { ClawTown.game.showScreen('myroom'); ClawTown.game.showScreen('mine'); });
    eq(await p.evaluate(() => [document.getElementById('mnSettle').disabled, document.getElementById('mnRevive').disabled, __rev.length]), [true, true, 1], '기다리는 중');
    eq([(await get()).ore, part(await get())], [wait.ore, shut]);
    /* 5) 연결 실패면 다시 고를 수 있고, 성공하면 이어서 판다 */
    await p.evaluate(() => __rev[0].reply(null)); await p.waitForTimeout(50);
    eq(await p.evaluate(() => [document.getElementById('mnSettle').disabled, document.getElementById('mnRevive').disabled]), [false, false], '실패 뒤');
    await p.locator('#mnRevive').click(); await p.evaluate(() => __rev[1].reply(true)); await p.waitForTimeout(100);
    eq(await p.evaluate(() => { const s = MineScreen.state; return [s.revived, s.over, s.energy > 0, s.rescue, document.getElementById('mnPanel').open]; }), [true, false, true, false, false], '부활');
    /* 6) 탐험 중 편성 창은 전처럼 X 로 닫고 이어서 판다 */
    await p.evaluate(() => document.getElementById('mnPartyBtn').click()); eq(await p.locator('#mnPanelClose').isVisible(), true);
    await p.locator('#mnPanelClose').click(); await p.waitForTimeout(100); eq([(await get()).open, (await get()).mine], [false, true], '편성 닫기');
    eq(errors, []); console.log('mine rescue OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
