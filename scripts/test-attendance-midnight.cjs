/* node scripts/test-attendance-midnight.cjs — KST 자정을 넘긴 응답과 정상 응답 비교 */
'use strict';
const assert = require('node:assert/strict');
const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../js/attendance.js'), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));

async function check(action, late) {
  let time = Date.parse('2027-01-01T23:59:59+09:00');
  const midnight = time + 1000;
  let reads = 0, claims = 0, refreshes = 0, finish;
  const response = today => ({ ok: true, data: { ok: true, board: '2027-01', days: 1, today } });
  const win = { ClawCloud: {
    account: { id: 'mock', token: 'test' },
    pushSave: async () => ({ ok: true }),
    refresh: async () => { refreshes++; },
    rpcRaw(name) {
      if (name === 'get_attendance') {
        reads++;
        if (reads > 1 || action === 'claim') return Promise.resolve(response(false));
      } else {
        assert.equal(name, 'claim_attendance');
        claims++;
      }
      return new Promise(resolve => { finish = () => resolve(response(true)); });
    }
  } };
  const Clock = class extends Date { static now() { return time; } };
  new Function('window', 'document', 'Date', src)(win, { getElementById: () => null }, Clock);
  const a = win.ClawAttend;
  a.ensure();
  await tick();
  if (action === 'claim') {
    assert.equal(a.ready(), true);
    a.claim();
    await tick();
  }
  if (late) time = midnight + 1000;
  finish();
  await tick();
  if (!late) {
    assert.equal(a.ready(), false);
    assert.equal(reads, 1);
    time = midnight + 1000;
  }
  a.ensure();
  await tick();
  time += 60000;
  a.ensure();
  await tick();
  const expected = action === 'claim' ? 1 : 0;
  assert.deepEqual([reads, claims, refreshes, a.ready()], [2, expected, expected, true], action + ' late=' + late);
}
(async () => {
  for (const action of ['read', 'claim']) for (const late of [false, true]) await check(action, late);
  console.log('출석 조회·수령 KST 자정 전후 통과');
})().catch(e => { console.error(e); process.exitCode = 1; });
