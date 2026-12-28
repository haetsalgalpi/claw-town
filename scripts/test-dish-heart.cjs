/* 접시 정리 — 제한 시간까지 하면 남은 하트 하나당 5코인을 실제로 받고 결과에 보이는가
   실행: node scripts/test-dish-heart.cjs (playwright-core · CHROME_BIN) */
'use strict';
const { chromium } = require('playwright-core'), assert = require('assert'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), URL0 = 'http://127.0.0.1:8095/', eq = assert.deepStrictEqual;

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  try {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })).newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install();
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p.route(URL0 + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname); return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort()); });
    await p.goto(URL0, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.ClawTown && ClawTown.game);
    const text = () => p.evaluate(() => document.getElementById('dsResBreak').innerText.split('\n').map(s => s.trim()).filter(Boolean));
    /* wrong 번 틀린 뒤 시간을 끝까지 보내거나 나간다 → 늘어난 코인 */
    const play = async (wrong, leave) => {
      await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); ClawTown.game.showScreen('dish'); ClawTown.game.state.lastCoin = Date.now() + 9e6; });
      const before = await p.evaluate(() => ClawTown.game.coins());
      await p.evaluate(() => ClawDish.start()); await p.clock.runFor(700);
      for (let i = 0; i < wrong; i++) { await p.evaluate(() => ClawDish.judge(ClawDish.isCorrect(ClawDish.state.current, 'up') ? 'left' : 'up')); await p.clock.runFor(1200); }
      if (leave) await p.evaluate(() => ClawDish.exit()); else await p.clock.runFor(31000);
      return await p.evaluate(() => ClawTown.game.coins()) - before;
    };
    eq([await play(0), await text()], [15, ['접시 보상 +0', '콤보 보너스 +0', '남은 하트 보너스 +15']], '하트 3개');
    eq(await p.locator('#dsResCoin').innerText(), '+15');
    eq([await play(2), await text()], [5, ['접시 보상 +0', '콤보 보너스 +0', '남은 하트 보너스 +5']], '하트 1개');
    eq([await play(3), (await text()).some(s => s.includes('남은 하트'))], [0, false], '하트를 다 씀');
    eq(await play(0, true), 0, '중간에 나감');
    eq(errors, []); console.log('dish heart OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
