/* 숙련도·도구 서버 연결부 검증 — 실행: node scripts/test-mastery-cloud.cjs */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const eq = assert.deepStrictEqual, read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const tick = async () => { for (let i = 0; i < 30; i++) await null; };

function boot(enabled, account) {
  const calls = [], timers = [], reply = {}, on = [];
  const cloud = { account, saveIdle: () => true, onChange: f => on.push(f),
    rpcRaw: (n, a) => { calls.push([n, a]); const r = reply[n]; return Promise.resolve(r === undefined ? { ok: false, error: 'x' } : { ok: true, data: r }); },
    pushSave: () => { calls.push(['pushSave']); return Promise.resolve({ ok: cloud.saveOk !== false }); },
    refresh: () => { calls.push(['refresh']); return Promise.resolve({}); } };
  const T = { sync: v => { T.last = v; }, clear: () => { T.last = null; } };
  const M = { enabled, on: false, sync: v => { M.last = v; M.on = true; }, clear: () => { M.on = false; M.last = null; }, paint() {} };
  const w = { ClawCloud: cloud, ClawMastery: M, ClawTools: T, ClawAds: { shown: 0, show: k => { w.ClawAds.shown++; return Promise.resolve({ ok: k === 'tool_reset' }); } } };
  vm.runInNewContext(read('js/mastery-cloud.js'), { window: w, document: { readyState: 'complete', body: { dataset: {} }, addEventListener() {} }, Promise, Object, Date, Math,
    setTimeout: f => { timers.push(f); return timers.length; } });
  return { w, cloud, calls, timers, reply, M, T, change: a => { cloud.account = a; on.forEach(f => f()); }, names: () => calls.map(c => c[0]) };
}
const A = { id: 'a', token: 't' }, tools = { can: { lv: 2 } };
(async () => {
  /* 꺼짐: 서버를 부르지 않고 연결도 만들지 않는다 */
  let b = boot(false, A); await tick();
  eq([b.calls.length, b.w.ClawMasteryCloud, b.T.server], [0, undefined, undefined]);
  /* 게스트: 부르지 않는다 → 로그인하면 두 값을 받아 켠다 → 로그아웃하면 비운다 */
  b = boot(true, null); await tick(); eq(b.calls.length, 0);
  b.reply.get_mastery = { farm: 3 }; b.reply.get_tools = tools; b.change(A); b.change(A); await tick();
  eq(b.names(), ['get_mastery', 'get_tools']); eq([b.M.last, b.T.last], [{ farm: 3 }, tools]);
  b.change(null); eq([b.M.on, b.T.last], [false, null]);
  /* 한쪽만 오면 켜지 않는다 */
  b = boot(true, A); b.reply.get_mastery = { farm: 3 }; await tick(); eq(b.M.on, false);
  /* 강화: 저장 → 요청 → 새 상태 받기. 저장이 안 되면 요청하지 않는다 */
  b = boot(true, A); await tick(); b.calls.length = 0;
  b.reply.upgrade_tool = { ok: true, tools }; eq(await b.T.server.upgrade('can', 1), true);
  eq(b.names(), ['pushSave', 'upgrade_tool', 'refresh']); eq([b.calls[1][1].p_tool, b.calls[1][1].p_lv], ['can', 1]); eq(b.T.last, tools);
  b.reply.upgrade_tool = { ok: false, error: 'stale', tools: { can: { lv: 3 } } }; eq([await b.T.server.upgrade('can', 1), b.T.last.can.lv], [false, 3], '거절돼도 최신 값은 받는다');
  b.calls.length = 0; b.cloud.saveOk = false; eq([await b.T.server.upgrade('can', 1), b.names()], [null, ['pushSave']]);
  /* 광고 초기화: 서버가 확인한 광고 하나를 실패하면 다시 쓰고, 성공하면 버린다 */
  b.reply.claim_ad_reward = { ok: true }; b.calls.length = 0;
  eq(await b.T.server.reset('can', false), null); b.reply.reset_tool = { ok: true, tools }; eq(await b.T.server.reset('can', false), true);
  const refs = b.calls.filter(c => c[0] === 'reset_tool').map(c => c[1].p_ref); eq([refs[0], b.w.ClawAds.shown], [refs[1], 1]);
  await b.T.server.reset('can', false); eq(b.w.ClawAds.shown, 2);
  await b.T.server.reset('can', true); eq([b.w.ClawAds.shown, b.calls.at(-1)[1].p_method], [2, 'free']);
  /* 점수 새로 받기는 켜진 뒤에만, 잇달아 불러도 한 번 */
  b.w.ClawMasteryCloud.refresh(); eq(b.timers.length, 0); b.M.on = true; b.w.ClawMasteryCloud.refresh(); b.w.ClawMasteryCloud.refresh(); eq(b.timers.length, 1);
  console.log('mastery-cloud OK');
})().catch(e => { console.error(e); process.exit(1); });
