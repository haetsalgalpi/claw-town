/* 다이아 광고 보상 검증 — 실행: node scripts/test-dia-ad.cjs */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const eq = assert.deepStrictEqual, read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
function boot(open, account) {
  const calls = [], reply = [], state = { ads: null };
  const w = { ClawTown: { game: { state, writeProfile: () => true, addCurrency() {} } }, ClawTools: { dia: null }, shown: 0,
    ClawCloud: { account, rpcRaw: (n, a) => { calls.push(a); const r = reply.shift(); return r === 'throw' ? Promise.reject(new Error('net')) : Promise.resolve(r ? { ok: true, data: r } : { ok: false }); } },
    Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { AdMob: { initialize: () => Promise.resolve(), addListener: () => null, prepareRewardVideoAd: () => Promise.resolve(), showRewardVideoAd: () => { w.shown++; return Promise.resolve({ amount: 1 }); } } } } };
  w.window = w;
  const ctx = vm.createContext(Object.assign(w, { setTimeout: (f, ms) => { if (ms <= 1500) Promise.resolve().then(f); return 1; }, clearTimeout() {}, console, Promise, Date, Math, JSON }));
  vm.runInContext(read('js/ads.js'), ctx);
  const A = w.ClawAds; A.CONFIG.rewardedUnitId = 'ca-app-pub-0000000000000000/0000000000'; A.CONFIG.appId = 'ca-app-pub-0000000000000000~0000000000'; if (open) A.PENDING.dia = false;
  return { w, A, calls, reply, state };
}
const me = { id: 'a', token: 't' };
(async () => {
  /* 잠긴 동안: 상점에 보이지 않고 광고도 부르지 않는다 */
  let b = boot(false, me);
  eq([b.A.SHOP_SLOTS.some(s => s.kind === 'dia'), (await b.A.show('dia')).reason, b.w.shown, b.calls.length], [false, 'pending', 0, 0]);
  /* 연 뒤: 카드가 보이고 서버가 뽑은 개수를 그대로 쓴다 */
  b = boot(true, me); const slot = b.A.SHOP_SLOTS.find(s => s.kind === 'dia');
  eq([slot.name, b.A.limit('dia'), fs.existsSync(path.join(__dirname, '..', slot.img))], ['다이아 8~20', 5, true]);
  b.reply.push({ ok: true, kind: 'dia', amount: 17, dia: 87 });
  let r = await b.A.show('dia'); eq([r.ok, r.count, b.w.ClawTools.dia, b.A.remaining('dia'), b.calls[0].p_kind], [true, 17, 87, 4, 'dia']);
  /* 끊기면 같은 번호로 다시 보낸다. 끝내 안 되면 다음 광고도 그 번호로 받는다 */
  b.calls.length = 0; b.reply.push('throw', null, { ok: true, amount: 9, dia: 96 });
  r = await b.A.show('dia'); eq([r.count, b.calls.length, new Set(b.calls.map(c => c.p_claim_id)).size], [9, 3, 1]);
  const used = b.calls[0].p_claim_id; b.calls.length = 0; b.reply.push(null, null, null);
  r = await b.A.show('dia'); eq([r.ok, r.reason, b.A.remaining('dia')], [false, 'server', 3]); const lost = b.calls[0].p_claim_id;
  b.reply.push({ ok: true, duplicate: true, amount: 12, dia: 108 }); const seen = b.w.shown; r = await b.A.show('dia'); eq(b.w.shown, seen, '못 받은 몫은 광고 없이'); eq([r.count, b.calls.at(-1).p_claim_id === lost, lost !== used], [12, true, true]);
  b.reply.push({ ok: false, error: 'limit' }); eq((await b.A.show('dia')).reason, 'daily-limit');
  /* 못 받은 몫은 다른 계정으로 넘어가지 않는다 */
  b = boot(true, me); b.reply.push(null, null, null); await b.A.show('dia'); b.w.ClawCloud.account = { id: 'b', token: 't' };
  b.reply.push({ ok: true, amount: 8, dia: 8 }); await b.A.show('dia'); eq([b.w.shown, b.calls.at(-1).p_claim_id === b.calls[0].p_claim_id], [2, false]);
  /* 기기에서 직접 줄 수 없고, 로그인 전에는 광고를 틀지 않는다 */
  eq(b.A.claim('dia').ok, false);
  b = boot(true, null); eq([(await b.A.show('dia')).reason, b.w.shown], ['login', 0]);
  console.log('dia ad OK');
})().catch(e => { console.error(e); process.exit(1); });
