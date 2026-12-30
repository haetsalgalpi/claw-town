/* 뽑기 저장 실패 — node scripts/test-pull-save.cjs
   브라우저·네트워크·플레이어 데이터 없이 game.js 의 실제 저장 함수를 가짜 저장소로 돌린다. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync(require.resolve('../js/game.js'), 'utf8');
const adapter = fs.readFileSync(require.resolve('../js/storage.js'), 'utf8');
const state = src.match(/  var pullSave = \{[^\n]+\};/)[0];
const fns = ['recordPullResult', 'saveProfile', 'savePit', 'savePull', 'pullSavePending', 'flushPullSave', 'warnPullSave',
  'retryPullSave', 'resetPullSave', 'refillAtOf', 'pityMax', 'fillPit', 'loadMachine', 'winDoll', 'winDolls', 'grantDoll', 'announceCollections', 'celebrateDoll', 'releaseHold', 'finishAttempt', 'enterMachine']
  .map(n => { const m = src.match(new RegExp('  function ' + n + '\\([\\s\\S]*?\\n  }')); assert.ok(m, n); return m[0]; });
const collect = src.match(/    var won = world\.collectChute\(\);\n    if\(won\.length\)\{[\s\S]*?\n    \}\n/)[0];
const noop = () => {};
const NS = 'claw_town_orig_v1:';

function boot(disk) {
  const fail = { profile: false, pit: false, refill: false }, writes = [], toasts = [], timers = new Map();
  let tid = 0;
  const doll = id => ({ id, def: { id, name: id, stars: 1, grade: 'easy' }, r: 10, x: 0, y: 0 });
  const BY = { a: doll('a').def, b: doll('b').def, c: doll('c').def };
  const app = {
    window: { localStorage: {
      getItem: k => disk.has(k) ? disk.get(k) : null,
      setItem(k, v) {
        const kind = k.slice(NS.length).split(':')[0];
        if (fail[kind]) throw new Error('quota');
        writes.push(kind); disk.set(k, v);
      } } },
    document: { getElementById: () => ({}), dispatchEvent: noop }, Event: class {},
    toast: t => toasts.push(t),
    setTimeout(fn, ms) { timers.set(++tid, { fn, ms }); return tid; },
    clearTimeout(id) { timers.delete(id); },
    checkHidden: noop, reconcileCollectionClaims: noop, reconcileWish: noop, updateCollectionBadges: noop,
    Collections: { remember: noop, machines: [] }, SND: { play: noop }, winSfx: noop, foundOf: () => true,
    fxctx: () => null, updateWallet: noop, updateHud: noop, confetti: noop, openWinModal: noop,
    burst: noop, currentSkin: () => null, emitDollWon: noop, dust: noop, rnd: () => 0, clamp: (v, a, b) => Math.min(b, Math.max(a, v)),
    PH: { CLUTCH: { momentum: 0, throwBase: 0, throwDist: 0 } }, resetCrane: noop, showScreen: noop,
    seasonVisible: () => true, seasonOpen: () => true, MACHINE_BY: { a1: { id: 'a1' }, a2: { id: 'a2' } },
    machineById: () => ({ target: 3 }), DATA: { MACHINE_TARGET: 3 }, REFILL_MS: 3600000, PITY_MAX: 15, pickTypeForMachine: noop,
    Hidden: { state: s => s, result(s, won) { s.results++; }, acquire: noop },
    pullPending: true, firstPull: false, paidPull: false, attemptWon: false, phase: 'release', DOLLS_BY: BY,
    claw: { hold: null, x: 0, y: 0 },
    world: {
      pit: [doll('a'), doll('b'), doll('c')], dropping: [], wake: noop,
      geo: { prongLen: 1, chute: { x0: 0, x1: 1, yTop: 0 } },
      serialize() { return { list: this.pit.map(p => ({ id: p.id })) }; },
      load(d) { this.pit = d.list.map(x => doll(x.id)); return true; },
      makePit() { this.pit = [doll('a'), doll('b'), doll('c')]; }
    }
  };
  vm.runInNewContext([adapter, state, ...fns].join('\n'), app);
  app.Store = app.window.ClawTown.storage;
  app.S = app.Store.get('profile', { machine: 'a1', got: {}, found: {}, pity: 0, results: 0 });
  return { app, fail, writes, toasts, timers,
    ids: () => app.world.pit.map(p => p.id).join(''),
    win() {
      const b = app.world.pit[0];
      app.pullPending = true; app.phase = 'release';
      app.claw.hold = { b, dx: 0, dy: 0, tilt: 0, tiltVel: 0 };
      app.releaseHold('win');
      return b.id;
    },
    /* 굴러 나온 인형 — game.js update() 의 회수 줄을 그대로 실행한다 */
    roll(n) { const won = app.world.pit.splice(0, n); app.world.collectChute = () => won; vm.runInContext(collect, app); },
    retry() { const [id, t] = timers.entries().next().value; timers.delete(id); t.fn(); return t.ms; } };
}
const onDisk = disk => {
  const g = k => JSON.parse(disk.get(NS + k) || 'null');
  return { got: (g('profile') || { got: {} }).got, pit: (g('pit:a1') || { list: [] }).list.map(x => x.id).join(''), refill: g('refill:a1') };
};
const start = () => { const disk = new Map(); const t = boot(disk); t.app.saveProfile(); t.app.fillPit(); t.writes.length = 0; return { disk, t }; };

{ // 정상: 프로필 → 판 순서, 알림·재시도 없음
  const { disk, t } = start();
  t.win();
  assert.equal(t.writes[0], 'profile');
  assert.ok(t.writes.indexOf('pit') > t.writes.indexOf('profile'));
  assert.deepEqual(onDisk(disk).got, { a: 1 }); assert.equal(onDisk(disk).pit, 'bc');
  assert.equal(t.toasts.length, 0); assert.equal(t.timers.size, 0);
}
for (const mode of ['profile', 'both']) { // 프로필 실패: 판도 쓰지 않아 인형이 사라지지 않는다
  const { disk, t } = start();
  t.fail.profile = true; t.fail.pit = mode === 'both';
  t.win();
  assert.deepEqual(onDisk(disk).got, {}); assert.equal(onDisk(disk).pit, 'abc', '판만 저장되면 안 된다');
  assert.equal(t.toasts.length, 1); assert.equal(t.timers.size, 1);
  // 이 상태에서 앱이 꺼졌다 켜지면 인형은 판에 그대로 있다
  const again = boot(new Map(disk)); again.app.loadMachine(); assert.equal(again.ids(), 'abc');
  // 방을 나갔다 들어와도 뽑은 인형이 되살아나지 않는다
  t.app.loadMachine(); assert.equal(t.ids(), 'bc');
  assert.equal(t.retry(), 5000); assert.equal(t.retry(), 10000);
  assert.equal(t.toasts.length, 1, '알림은 한 번'); assert.equal(t.timers.size, 1);
  t.fail.profile = t.fail.pit = false;
  t.retry();
  assert.deepEqual(onDisk(disk).got, { a: 1 }, '재시도로 두 번 지급하지 않는다'); assert.equal(onDisk(disk).pit, 'bc');
  assert.equal(t.app.S.results, 1); assert.equal(t.toasts.length, 2); assert.equal(t.timers.size, 0);
}
{ // 판만 실패: 인형은 저장됨, 다른 기계로 옮겨도 원래 판을 기억한다
  const { disk, t } = start();
  t.fail.pit = true;
  t.win();
  assert.deepEqual(onDisk(disk).got, { a: 1 }); assert.equal(t.toasts.length, 0); assert.equal(t.timers.size, 1);
  t.app.phase = 'idle'; t.app.enterMachine('a2'); t.app.loadMachine();
  t.app.enterMachine('a1'); t.app.loadMachine(); assert.equal(t.ids(), 'bc');
  t.fail.pit = false; t.retry();
  assert.equal(onDisk(disk).pit, 'bc'); assert.ok(disk.has(NS + 'pit:a2')); assert.equal(t.timers.size, 0);
}
{ // 실패가 남은 채 놓치거나 새로 채워도 판이 프로필보다 먼저 저장되지 않는다
  const { disk, t } = start();
  const old = onDisk(disk).refill;
  t.fail.profile = true; t.win();
  t.app.attemptWon = false; t.app.pullPending = true; t.app.finishAttempt(false);
  t.app.fillPit();
  assert.equal(onDisk(disk).pit, 'abc'); assert.equal(onDisk(disk).refill, old);
  t.app.world.pit.pop(); t.app.savePit();
  t.fail.profile = false; t.retry();
  assert.equal(onDisk(disk).pit, 'ab'); assert.ok(onDisk(disk).refill >= old);
  assert.deepEqual(onDisk(disk).got, { a: 1 }); assert.equal(t.app.S.pity, 1);
}
{ // 계정 전환·복원: 들고 있던 판과 재시도를 버린다
  const { disk, t } = start();
  t.fail.profile = true; t.win();
  t.app.resetPullSave(); t.fail.profile = false;
  assert.equal(t.timers.size, 0); assert.equal(onDisk(disk).pit, 'abc'); assert.equal(t.app.pullSavePending(), false);
  assert.equal(src.split('resetPullSave();').length - 1, 3, '저장 완료 · 로그아웃 · 복원');
}
{ // 두 개가 같은 순간에 나올 때: 어느 쓰기 직후에 꺼져도 인형이 사라지지 않는다
  for (const same of [false, true]) for (let cut = 0; cut <= 4; cut++) for (const mode of ['kill', 'pit']) {
    const { disk, t } = start();
    if (same) { t.app.world.pit[1] = { ...t.app.world.pit[0] }; t.app.savePit(); }
    const total = s => Object.values(s.got).reduce((a, b) => a + b, 0) + s.pit.length, first = t.app.world.pit.map(p => p.id);
    t.writes.length = 0;
    const ls = t.app.window.localStorage, set = ls.setItem; let n = 0;
    ls.setItem = (k, v) => { if (n >= cut || (mode === 'pit' && k.includes('pit:'))) throw new Error('quota'); n++; set.call(ls, k, v); };
    t.roll(2);
    const now = onDisk(disk); assert.ok(total(now) >= 3, `사라진 인형 ${mode} ${cut} ${JSON.stringify(now)}`);
    if (now.pit.length === 1) assert.equal(total(now), 3);
    assert.ok([0, 2].includes(Object.values(now.got).reduce((a, b) => a + b, 0)), '하나만 지급된 상태는 기록되지 않는다');
    ls.setItem = set; for (const [id, x] of [...t.timers]) { if (x.ms === 5000) { t.timers.delete(id); x.fn(); } else t.timers.delete(id); } /* 600ms 는 획득 알림 */
    const end = onDisk(disk); assert.equal(total(end), 3); assert.equal(end.pit, first[2]); assert.equal(t.timers.size, 0);
    assert.deepEqual(end.got, same ? { a: 2 } : { a: 1, b: 1 }); assert.equal(t.app.S.results, 1);
  }
  const { t } = start(); t.roll(2); assert.deepEqual(t.writes.slice(0, 2), ['profile', 'pit']); assert.equal(t.writes.filter(x => x === 'pit').length, 1, '판은 한 번만 쓴다');
}
{ // 마지막 두 종류가 동시에 나와 컬렉션을 완성해도 서버 올리기·완성 알림은 한 번
  for (const [n, want] of [[1, []], [2, ['세트']], [3, ['세트', '셋']]]) {
    const { t } = start(), posts = []; let pushes = 0;
    t.app.foundOf = id => !!t.app.S.found[id];
    t.app.Collections.machines = [{ name: '세트', claimTitle: '세트', members: ['a', 'b'] }, { name: '셋', claimTitle: '셋', members: ['c'] }, { name: '없음', claimTitle: '', members: ['a'] }];
    t.app.Collections.progress = (s, g) => ({ ready: g.members.every(m => s.found[m]) });
    t.app.window.ClawCloud = { pushSave: () => { pushes++; return { then: f => f({ ok: true }) }; }, postCollection: x => posts.push(x) };
    t.roll(n); assert.deepEqual(posts, want); assert.equal(pushes, 1);
    t.app.world.makePit(); t.roll(n); assert.deepEqual(posts, want, '이미 완성한 컬렉션은 다시 알리지 않는다');
  }
}
{ // 저장이 막힌 채 완성하면 알림을 미뤘다가, 저장된 뒤 한 번만 보낸다
  const setup = () => {
    const { t } = start(), posts = [], ok = { value: true };
    t.app.foundOf = id => !!t.app.S.found[id];
    t.app.Collections.machines = [{ name: '세트', claimTitle: '세트', members: ['a', 'b'] }];
    t.app.Collections.progress = (s, g) => ({ ready: g.members.every(m => s.found[m]) });
    t.app.window.ClawCloud = { pushSave: () => ({ then: f => f({ ok: ok.value }) }), postCollection: x => posts.push(x) };
    t.fail.profile = true; t.roll(2); assert.deepEqual(posts, [], '저장 전에는 알리지 않는다');
    return { t, posts, ok };
  };
  { const { t, posts } = setup();
    t.app.retryPullSave(); assert.deepEqual(posts, [], '재시도도 실패하면 계속 미룬다');
    t.fail.profile = false; t.app.retryPullSave(); assert.deepEqual(posts, ['세트']);
    t.app.savePull(); t.app.retryPullSave(); assert.deepEqual(posts, ['세트'], '한 번만 보낸다'); }
  { const { t, posts } = setup(); // 판만 계속 막혀 있어도 인형은 저장됐으니 알린다
    t.fail.profile = false; t.fail.pit = true; t.app.retryPullSave(); assert.deepEqual(posts, ['세트']);
    t.fail.pit = false; t.app.retryPullSave(); assert.deepEqual(posts, ['세트']); }
  { const { t, posts } = setup(); // 재시도 전에 다음 뽑기가 먼저 저장돼도 알린다
    t.fail.profile = false; t.roll(1); assert.deepEqual(posts, ['세트']); }
  { const { t, posts } = setup(); // 다른 계정 세이브를 불러오면 버린다
    t.app.resetPullSave(); t.fail.profile = false; t.app.savePull(); assert.deepEqual(posts, []); }
  { const { t, posts, ok } = setup(); // 서버 저장이 실패하면 알리지 않는다
    ok.value = false; t.fail.profile = false; t.app.retryPullSave(); assert.deepEqual(posts, []); }
  for (const retry of [true, false]) for (const next of ['p1', 'p2', null]) { // 서버 응답을 기다리는 사이 계정이 바뀌면 보내지 않는다
    const { t, posts } = setup(), wait = [], cloud = t.app.window.ClawCloud;
    if (!retry) { t.app.resetPullSave(); t.app.S.found = {}; t.app.world.makePit(); }
    cloud.account = { id: 'p1' }; cloud.pushSave = () => ({ then: f => wait.push(f) });
    t.fail.profile = false; if (retry) t.app.retryPullSave(); else t.roll(2);
    assert.equal(wait.length, 1); assert.deepEqual(posts, []);
    cloud.account = next && { id: next };
    wait[0]({ ok: true }); assert.deepEqual(posts, next === 'p1' ? ['세트'] : []);
  }
}
{ // 판은 저장되고 보충 시각만 실패: 다시 켜도 또 채우지 않는다
  const HOUR = 3600000, put = (disk, k, v) => disk.set(NS + k, JSON.stringify(v)), get = (disk, k) => JSON.parse(disk.get(NS + k));
  const reopen = (disk, block) => { const t = boot(disk); let fills = 0; const make = t.app.world.makePit; t.app.world.makePit = function () { fills++; make.call(this); }; Object.assign(t.fail, block); t.app.loadMachine(); return { t, fills }; };
  const expired = () => { const { disk } = start(), old = Date.now() - HOUR - 1; put(disk, 'pit:a1', { list: [{ id: 'c' }] }); put(disk, 'refill:a1', old); return { disk, old }; };
  { const { disk, old } = expired(), a = reopen(disk, { refill: true });
    assert.equal(a.fills, 1); assert.equal(get(disk, 'refill:a1'), old); assert.equal(onDisk(disk).pit, 'abc');
    a.t.win(); assert.equal(onDisk(disk).pit, 'bc');
    const b = reopen(disk, { refill: true }); assert.equal(b.fills, 0, '두 번 채우지 않는다'); assert.equal(b.t.ids(), 'bc');
    b.t.win(); /* 다시 켠 뒤의 뽑기도 보충 시각을 지우지 않는다 */
    const c = reopen(disk, {}); assert.equal(c.fills, 0); assert.equal(c.t.ids(), 'c');
    const p = get(disk, 'pit:a1'); p.refillAt -= HOUR; put(disk, 'pit:a1', p); /* 한 시간이 지나면 정상으로 채운다 */
    assert.equal(reopen(disk, {}).fills, 1); assert.equal(get(disk, 'refill:a1'), get(disk, 'pit:a1').refillAt); }
  { const { disk, old } = expired(), a = reopen(disk, { pit: true }); /* 반대로 판만 실패: 옛 판 · 옛 시각이 함께 남아 다시 켜면 한 번 채운다 */
    assert.equal(a.fills, 1); assert.equal(onDisk(disk).pit, 'c'); assert.equal(get(disk, 'refill:a1'), old);
    a.t.app.loadMachine(); assert.equal(a.fills, 1, '같은 접속에서는 다시 채우지 않는다');
    const b = reopen(disk, {}); assert.equal(b.fills, 1); assert.equal(b.t.ids(), 'abc'); assert.equal(reopen(disk, {}).fills, 0); }
  { const { disk } = start(); put(disk, 'pit:a1', { list: [{ id: 'b' }] }); put(disk, 'refill:a1', Date.now() - 1000); /* 예전 저장: 판에 시각이 없다 */
    const a = reopen(disk, {}); assert.equal(a.fills, 0); assert.equal(a.t.ids(), 'b'); a.t.app.savePit(); assert.equal(get(disk, 'pit:a1').refillAt, get(disk, 'refill:a1')); }
}
{ // 기기 시계를 앞당겼다 되돌린 경우: 판은 그대로, 지금부터 한 주기만 기다리면 채워진다
  const HOUR = 3600000, get = (disk, k) => JSON.parse(disk.get(NS + k)), put = (disk, k, v) => disk.set(NS + k, JSON.stringify(v));
  for (const mode of ['both', 'pit', 'refill']) {
    const { disk, t } = start(); t.win();
    const p = get(disk, 'pit:a1'), future = Date.now() + 24 * HOUR;
    if (mode !== 'refill') p.refillAt = future; put(disk, 'pit:a1', p);
    if (mode !== 'pit') put(disk, 'refill:a1', future);
    const a = boot(disk), before = Date.now(); a.app.loadMachine();
    assert.equal(a.ids(), 'bc', mode + ' 판 보존');
    for (const at of [get(disk, 'refill:a1'), get(disk, 'pit:a1').refillAt]) assert.ok(at >= before && at <= Date.now(), mode + ' 지금 시각으로 바로잡음');
    const q = get(disk, 'pit:a1'); q.refillAt -= HOUR; put(disk, 'pit:a1', q); put(disk, 'refill:a1', get(disk, 'refill:a1') - HOUR);
    const b = boot(disk); b.app.loadMachine(); assert.equal(b.ids(), 'abc', mode + ' 한 주기 뒤 보충');
  }
  { // 바로잡은 시각도 저장이 막히면 프로필보다 먼저 쓰지 않고, 같은 접속에서는 계속 줄어든다
    const { disk, t } = start(); t.fail.profile = true; t.win(); const held = t.app.pullSave.pits.a1; held.refill = held.pit.refillAt = Date.now() + 24 * HOUR;
    t.app.loadMachine(); assert.equal(t.ids(), 'bc'); assert.equal(onDisk(disk).pit, 'abc'); assert.ok(t.app.refillAtOf('a1') <= Date.now());
  }
}
console.log('PASS: 뽑기 저장 순서 · 동시 획득 · 실패 · 재시도 · 기계 이동 · 계정 전환');
