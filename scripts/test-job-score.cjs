/* 알바 실력 점수 — 세 종목을 실제 화면에서 끝내 보내는 값을 확인한다. 실행: node scripts/test-job-score.cjs */
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core'), assert = require('node:assert/strict'), path = require('path');
const ROOT = path.join(__dirname, '..'), eq = assert.deepEqual, U = 'http://127.0.0.1:8185/';
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/opt/pw-browsers/chromium' });
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } }), errors = []; p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message));
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p.route(U + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname); return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort()); });
    await p.goto(U, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.ClawTown && ClawTown.game && window.ClawCloud && window.ClawDish && window.ClawSandwich);
    await p.evaluate(() => { let n = 0; window.sent = [];
      window.ClawCloud = Object.assign({}, ClawCloud, { account: { id: 'u', token: 't' }, pushSave: () => Promise.resolve({ ok: true }),
        rpcRaw: (name, a) => { if (/^start_parttime/.test(name)) return Promise.resolve({ ok: true, data: 'session-token-00' + ++n }); if (name === 'submit_parttime_score') { sent.push([a.p_session_token.slice(-1), a.p_game, a.p_score]); return Promise.resolve(window.bad ? { ok: false, error: 'x' } : { ok: true, data: true }); } return Promise.resolve({ ok: true, data: 0 }); } });
      window.L = ClawLevelUI; });
    eq(await p.evaluate(() => [L.jobScore('potato', 12, 45, 45), L.jobScore('potato', 16, 60, 45), L.jobScore('dish', 40, 30, 30), L.jobScore('sandwich', 22, 0, 60), L.jobScore('sandwich', 70, 0, 60)]), [120, 120, 400, 38, 0], '늘어난 시간은 유리하지 않다');
    const T = () => p.waitForTimeout(150), sent = () => p.evaluate(() => sent.splice(0));
    const run = async quit => {
      await p.evaluate(() => { ClawTown.game.showScreen('potato'); document.getElementById('btnPotato').click(); }); await T();
      await p.evaluate(q => { const P = ClawTown.game.potato; P.count = 12; if (q) document.getElementById('btnPotato').click(); else P.left = 1; }, quit); await p.waitForTimeout(1200);
      await p.evaluate(() => { ClawTown.game.showScreen('dish'); ClawDish.start(); }); await p.waitForFunction(() => ClawDish.state.phase === 'playing'); await T();
      await p.evaluate(q => { ClawDish.state.correct = 40; ClawDish.finish(q ? 'lives' : 'time'); }, quit); await T();
      await p.evaluate(() => { ClawTown.game.showScreen('sandwich'); ClawSandwich.start(); }); await p.waitForFunction(() => ClawSandwich.state.phase === 'playing'); await T();
      await p.evaluate(q => { const G = ClawSandwich.state; if (q) return ClawSandwich.leave(); G.done = 4; G.left = 38; ClawSandwich.order().forEach(x => ClawSandwich.addIngredient(x)); ClawSandwich.submit(); }, quit); await p.waitForTimeout(1800);
    };
    await run(false); const done = await sent(); assert([37, 38].includes(done[2] && done[2][2]), JSON.stringify(done)); done[2][2] = 38;
    eq(done, [['1', 'potato', 120], ['2', 'dish', 400], ['3', 'sandwich', 38]]);
    await run(true); eq(await sent(), [], '그만두거나 실패한 판은 보내지 않는다');
    await p.evaluate(() => { window.bad = 1; }); eq(await p.evaluate(() => L.submitJobScore('session-token-009', 'dish', 10)), false, '서버 실패는 조용히');
    eq(await p.evaluate(() => { ClawCloud.account = null; sent.length = 0; return L.submitJobScore('session-token-009', 'dish', 10).then(() => sent.length); }), 0, '비로그인은 보내지 않는다');
    eq(errors, []); console.log('PASS 알바 실력 점수: 세 종목 완주만 전송 · 조리도구 시간 보정 · 실패는 조용히');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
