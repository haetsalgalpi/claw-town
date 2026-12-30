/* 시즌 출석판 표 검증 — 실행: node scripts/test-attendance.cjs */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8'), eq = assert.deepStrictEqual;
const w = { CLAW_DATA: { DOLLS: [] }, location: { search: '' } };
new Function('window', read('js/wish-data.js'))(w);
const doc = { readyState: 'loading', addEventListener() {}, getElementById: () => null };
new Function('window', 'document', read('js/attendance.js'))(w, doc);
const A = w.ClawAttend, b = A.BOARDS[0], at = s => A.boardNow(Date.parse(s));
eq([A.OPEN, A.current() === A.boardNow(Date.now()), A.ready()], [true, true, false], '스위치 켜짐');
if (Date.now() < Date.parse(b.start)) eq(A.current(), null, '오픈 전(12/27)에는 판 없음');
eq([at('2026-12-31T23:59:59+09:00'), at('2027-01-01T00:00:00+09:00') === b, at('2027-01-31T23:59:59+09:00') === b, at('2027-02-01T00:00:00+09:00')], [null, true, true, null], '기간');
eq(b.rewards.length, 28);
/* 1월 그림 옷 — css가 부르는 그림 9장이 모두 있다 */
eq(b.theme, 'newyear');
const art = [...new Set(read('css/attendance.css').match(/assets\/attendance\/[\w-]+\.webp/g))]; eq(art.length, 9); art.forEach(p => assert.ok(fs.existsSync(path.join(__dirname, '..', p)), p));
const sum = {};
b.rewards.flat().forEach(r => {
  const n = r[r.length - 1], k = r.length === 3 ? r[0] + ':' + r[1] : r[0];
  assert.ok(Number.isInteger(n) && n > 0 && ['coin', 'ticket', 'dia', 'mat', 'seed'].includes(r[0]), JSON.stringify(r));
  if (r[0] === 'mat') assert.ok(w.ClawWishData.materialByKey(r[1])); if (r[0] === 'seed') assert.ok(w.ClawWishData.seedByKey(r[1]));
  sum[k] = (sum[k] || 0) + n;
});
eq([sum.coin, sum.ticket, sum.dia, sum['mat:gem']], [1850, 6, 100, 12], '합계');
eq([7, 14, 21, 28].map(n => b.rewards[n - 1][0][0]), ['dia', 'dia', 'dia', 'dia'], '7칸마다 다이아');

/* 받는 중에 계정이 바뀔 때 — 시각을 1월 2일로 고정하고 가짜 서버로만 시험한다 */
const tick = () => new Promise(r => setImmediate(r));
async function run(when, change, order) {
  const src = read('js/attendance.js'), sent = [], toasts = [], D2 = class extends Date { static now() { return Date.parse('2027-01-02T12:00:00+09:00'); } };
  let saveDone, claimDone, readDone, acc = { id: 'a', token: 't1' }, refreshed = 0;
  const cloud = {
    get account() { return acc; }, pushSave: () => new Promise(r => { saveDone = r; }), refresh: () => { refreshed++; return Promise.resolve(); },
    rpcRaw: (name, p) => { sent.push([name, p.p_player_id, p.p_token]); return new Promise(r => { const f = d => r({ ok: true, data: d }); if (name === 'claim_attendance') claimDone = f; else if (order === 'slow-read') readDone = f; else f({ board: '2027-01', days: p.p_player_id === 'a' ? 1 : 0, today: false }); }); }
  };
  const win = { ClawCloud: cloud, ClawWishData: w.ClawWishData, ClawTools: { dia: 7 }, location: { search: '' }, ClawTown: { game: { toast: m => toasts.push(m) } } };
  const d = { readyState: 'loading', addEventListener() {}, getElementById: () => null };
  new Function('window', 'document', 'Date', src)(win, d, D2);
  const T = win.ClawAttend;
  T.ensure(); await tick();
  if (order === 'slow-read') { acc = change; T.ensure(); readDone({ board: '2027-01', days: 9, today: false }); await tick(); return { sent, info: T.info }; }
  eq(T.ready(), true, '받기 전 준비');
  T.claim(); T.claim();
  if (when === 'save') acc = change;
  saveDone({ ok: true }); await tick();
  const claims = () => sent.filter(s => s[0] === 'claim_attendance');
  if (when === 'reply') acc = change;
  if (claimDone) claimDone({ ok: true, board: '2027-01', days: 2, today: true, dia: 75 });
  await tick(); await tick();
  return { claims: claims(), last: sent[sent.length - 1], info: T.info, dia: win.ClawTools.dia, toasts, refreshed, busyFree: T.ready() };
}
(async () => {
  let r = await run();
  eq([r.claims.length, r.info.days, r.info.today, r.dia, r.toasts, r.refreshed], [1, 2, true, 75, ['출석 보상을 받았어요'], 1], '같은 계정은 한 번만 요청하고 받는다');
  for (const [name, to] of [['로그아웃', null], ['다른 계정', { id: 'b', token: 't2' }], ['같은 계정 재로그인', { id: 'a', token: 't2' }]]) {
    for (const when of ['save', 'reply']) {
      r = await run(when, to);
      eq([r.claims.length, r.dia, r.toasts, r.refreshed], [when === 'save' ? 0 : 1, 7, [], 0], name + ' ' + when + ' — 새 세션으로 요청·반영하지 않는다');
      if (when === 'reply') eq(r.claims[0], ['claim_attendance', 'a', 't1'], name + ' — 요청은 처음 계정으로만');
      if (to) eq([r.last, r.info.days, r.info.today, r.busyFree], [['get_attendance', to.id, 't2'], to.id === 'a' ? 1 : 0, false, true], name + ' ' + when + ' — 새 출석 정보를 다시 읽고 누를 수 있다');
      else eq(r.info, null, name + ' ' + when + ' — 옛 정보를 지운다');
    }
  }
  r = await run('', { id: 'a', token: 't2' }, 'slow-read');
  eq([r.info, r.sent.map(s => s[2])], [null, ['t1', 't2']], '늦게 온 옛 조회는 버리고 새 세션으로 다시 읽는다');
  console.log('attendance OK');
})().catch(e => { console.error(e); process.exit(1); });
