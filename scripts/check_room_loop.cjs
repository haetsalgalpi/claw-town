// node scripts/check_room_loop.cjs — no browser, network or player data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync(require.resolve('../js/game.js'), 'utf8');
const init = src.match(/var T = 0, lastTs = 0, currentScreen = 'myroom', rafId = [^;]+;/);
assert.ok(init, 'review room state declaration');
const functions = ['loop', 'startRoomLoop', 'stopRoomLoop'].map(name => {
  const match = src.match(new RegExp('  function ' + name + '\\([\\s\\S]*?\\n  }'));
  assert.ok(match, name);
  return match[0];
});
for (const first of [0, 1, 0xffffffff]) {
  let next = first, draws = 0;
  const queue = new Map(), steps = [];
  const room = { document: {hidden:false},
    requestAnimationFrame(fn) { const id = next++ >>> 0; queue.set(id, fn); return id; },
    cancelAnimationFrame(id) { queue.delete(id); },
    update(dt) { steps.push(dt); }, drawScene() { draws++; }
  };
  vm.runInNewContext([init[0], ...functions].join('\n'), room);
  room.startRoomLoop();
  assert.equal(queue.size, 0);
  room.currentScreen = 'room';
  for (let i = 1; i <= 100; i++) {
    room.startRoomLoop();
    room.startRoomLoop();
    assert.equal(queue.size, 1, 'duplicate frame');
    const [id, tick] = queue.entries().next().value;
    queue.delete(id);
    tick(i * 60000);
    assert.equal(queue.size, 1);
    assert.equal(draws, i);
    assert.equal(steps.length, i);
    assert.equal(steps[i - 1], 0.016, 'resume without elapsed background time');
    room.document.hidden = true;
    room.stopRoomLoop();
    room.startRoomLoop();
    assert.equal(queue.size, 0, 'hidden frame');
    room.document.hidden = false;
  }
}
console.log('PASS: 300 room cycles including zero and unsigned wrap');

// Exercise the real screen and visibility handlers too. No timers, persistent storage or network.
const adapter = fs.readFileSync(require.resolve('../js/storage.js'), 'utf8');
const pullState = src.match(/  var pullSave = \{[^\n]+\};/);
assert.ok(pullState, 'review pull save state');
const saves = ['releaseHold', 'recordPullResult', 'saveProfile', 'refillAtOf', 'savePit', 'savePull', 'pullSavePending',
  'flushPullSave', 'warnPullSave', 'retryPullSave', 'resetPullSave'].map(name => {
  const fn = src.match(new RegExp('  function ' + name + '\\([\\s\\S]*?\\n  }'));
  assert.ok(fn, name);
  return fn[0];
});
const screen = src.match(/  function showScreen\(name\)\{[\s\S]*?\n  \}/);
const visibility = src.match(/document\.addEventListener\('visibilitychange', function\(\)\{[\s\S]*?\n    \}\);/);
assert.ok(screen && visibility, 'review screen and visibility wiring');
const noop = () => {};
for (const first of [0, 1, 0xffffffff]) {
  let next = first, onVisibility, draws = 0;
  const queue = new Map(), steps = [];
  const app = {
    document: {
      hidden: false, querySelectorAll: () => [],
      addEventListener(type, fn) { assert.equal(type, 'visibilitychange'); onVisibility = fn; },
      dispatchEvent: noop
    },
    CustomEvent: class {}, window: {scrollTo: noop}, SND: {scene: noop, tension: noop},
    motorOn: false, phase: 'idle', tickCoins: noop, remeasureMarquees: noop,
    loadMachine: noop, renderRoomChrome: noop, setTimeout: noop, resize: noop,
    updateHud: noop, renderTown: noop, stopPotLoop: noop,
    requestAnimationFrame(fn) { const id = next++ >>> 0; queue.set(id, fn); return id; },
    cancelAnimationFrame(id) { queue.delete(id); },
    update(dt) { steps.push(dt); }, drawScene() { draws++; }
  };
  vm.runInNewContext([init[0], ...functions, screen[0], visibility[0]].join('\n'), app);
  function hide(hidden) {
    app.document.hidden = hidden;
    onVisibility();
    onVisibility();
  }
  function tick(ms) {
    assert.equal(queue.size, 1);
    const [id, fn] = queue.entries().next().value;
    queue.delete(id);
    fn(ms);
    assert.equal(queue.size, 1);
  }
  for (let i = 0; i < 100; i++) {
    app.showScreen('room');
    hide(true);
    assert.equal(queue.size, 0, 'background must cancel even frame zero');
    app.showScreen('town');
    hide(false);
    assert.equal(queue.size, 0, 'town must stay stopped on foreground');
    hide(true);
    app.showScreen('room');
    assert.equal(queue.size, 0, 'hidden room must not start');
    hide(false);
    tick(100000 * i + 1);
    tick(100000 * i + 501);
    assert.deepEqual(steps.splice(0), [0.016, 0.05], 'resume and slow frame cap');
    app.showScreen('myroom');
    assert.equal(queue.size, 0, 'leaving claw room cancels pending frame');
    assert.equal(draws, 2 * (i + 1));
  }

  // The free tutorial must keep its active pull. A normal exit must
  // settle the interrupted pull once, even if navigation repeats.
  for (const phase of ['descend', 'close', 'lift', 'carry', 'lower', 'release']) {
    for (const hidden of [false, true]) {
      next = first;
      let free = true, releases = 0, results = 0, profiles = 0, pits = 0;
      const held = ['lift', 'carry', 'lower'].includes(phase);
      // Persist only to this test's in-memory map via the game's JSON adapter.
      const memory = new Map();
      app.window.localStorage = {
        getItem(key) { return memory.get(key) ?? null; },
        setItem(key, value) {
          if (key.endsWith(':profile')) profiles++;
          if (key.endsWith(':pit:a1')) pits++;
          memory.set(key, value);
        }
      };
      vm.runInContext([adapter, pullState[0], ...saves].join('\n'), app);
      Object.assign(app, {
        Store: app.window.ClawTown.storage, S: {machine:'a1', misses:0},
        pullPending: true, checkHidden: noop, reconcileCollectionClaims: noop,
        reconcileWish: noop, Collections: {remember:noop}, updateCollectionBadges: noop,
        Hidden: {state: s => s, result(s, won) { assert.equal(won, false); results++; s.misses++; }},
        ResidentTour: { free: () => free },
        claw: { hold: held ? {b:{r:10}, dx:0, dy:0, tilt:0, tiltVel:0} : null, x:100, open: 0, y: 123 },
        world: { wake(b) { assert.equal(b.held, false); releases++; }, geo: { prongLen:10, railY: 10, baseR: 20 },
          serialize() { return { held: Boolean(app.claw.hold), marker:phase }; } },
        rnd: () => 0, clamp: (x, min, max) => Math.max(min, Math.min(x, max)),
        dust: noop, PH: { CLUTCH: { momentum:0, throwBase:0, throwDist:0 } },
      });
      app.window.ResidentTour = app.ResidentTour;
      app.showScreen('room');
      app.phase = phase;
      if (hidden) hide(true);
      app.showScreen('town');
      assert.equal(app.currentScreen, 'room');
      assert.equal(app.phase, phase);
      assert.equal(Boolean(app.claw.hold), held);
      assert.deepEqual([releases, results, profiles, pits], [0, 0, 0, 0]);
      assert.equal(memory.size, 0);
      assert.equal(app.pullPending, true);
      assert.equal(queue.size, hidden ? 0 : 1);
      if (hidden) hide(false);
      assert.equal(queue.size, 1);
      free = false;
      if (hidden) hide(true);
      app.showScreen('town');
      app.showScreen('myroom');
      hide(false);
      assert.equal(app.currentScreen, 'myroom');
      assert.equal(queue.size, 0);
      assert.equal(app.phase, 'idle');
      assert.equal(app.claw.hold, null);
      assert.equal(app.claw.open, 1);
      assert.equal(app.claw.y, 27);
      assert.equal(app.pullPending, false);
      assert.deepEqual([...memory.keys()].map(k => k.slice(app.Store.namespace.length)),
        ['profile', 'pit:a1'], 'exit must persist the profile before the released pit');
      app.S.misses = 999;
      assert.equal(app.Store.get('profile').misses, 1);
      const restored = app.Store.get('pit:a1');
      assert.ok(restored, 'missing pit snapshot for a1');
      assert.equal(restored.held, false);
      assert.equal(restored.marker, phase);
      assert.deepEqual([releases, results, profiles, pits], [Number(held), 1, 1, 1]);
    }
  }
}
console.log('PASS: 300 screen/visibility cycles through game handlers');
console.log('PASS: 36 tutorial guard and interrupted pull pairs with JSON readback');

// A frame may observe the new state before the visibility listener runs.
// Exercise the callback guards independently of cancellation by the listener.
for (const state of ['hidden', 'left']) {
  const queue = new Map();
  let next = 0, draws = 0;
  const steps = [];
  const app = {
    document: {hidden: false},
    requestAnimationFrame(fn) { const id = next++; queue.set(id, fn); return id; },
    cancelAnimationFrame(id) { queue.delete(id); },
    update(dt) { steps.push(dt); }, drawScene() { draws++; }
  };
  vm.runInNewContext([init[0], ...functions].join('\n'), app);
  app.currentScreen = 'room';
  function deliver(ts) {
    assert.equal(queue.size, 1, state + ': exactly one pending frame');
    const [id, fn] = queue.entries().next().value;
    queue.delete(id);
    fn(ts);
  }
  for (let i = 0; i < 100; i++) {
    app.startRoomLoop();
    const start = 60000 * i + 1;
    deliver(start);
    deliver(start + 20);
    if (state === 'hidden') app.document.hidden = true;
    else app.currentScreen = 'town';
    deliver(start + 40);
    assert.equal(queue.size, 0, state + ': inactive callback must not reschedule');
    assert.equal(app.rafId, null, state + ': release the pending handle');
    assert.equal(draws, 2 * (i + 1), state + ': no inactive draw');
    assert.deepEqual(steps.splice(0), [0.016, 0.020], state + ': resume and normal frame');
    app.document.hidden = false;
    app.currentScreen = 'room';
  }
}
console.log('PASS: 200 inactive callback cycles before cancellation');

// Switch machines while the first save is blocked. Reopening must use the
// newest pending snapshot, then the durable copy after the retry succeeds.
for (const blocked of ['profile', 'pit:a1', 'refill:a1']) {
  const disk = new Map(), timers = new Set(), writes = [];
  let fail = false, marker = 'new-a1', loaded;
  const app = vm.createContext({
    window: {localStorage: {
      getItem: key => disk.get(key) ?? null,
      setItem(key, value) {
        writes.push(key.slice(key.indexOf(':') + 1));
        if (fail && key.endsWith(':' + blocked)) throw Error('quota');
        disk.set(key, value);
      }
    }},
    S: {machine: 'a1', misses: 1}, MACHINE_BY: {}, DOLLS_BY: {},
    checkHidden: noop, reconcileCollectionClaims: noop, reconcileWish: noop,
    Collections: {remember: noop}, updateCollectionBadges: noop, toast: noop,
    Date: {now: () => 10000}, REFILL_MS: 5000, resetCrane: noop,
    fillPit() { assert.fail('unexpected refill during recovery: ' + blocked); },
    setTimeout(fn) { timers.add(fn); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
    world: {
      serialize: () => ({marker}),
      load(pit) { loaded = pit.marker; return true; }
    }
  });
  const loaders = ['pityMax', 'loadMachine', 'finishAttempt'].map(name => {
    const fn = src.match(new RegExp('  function ' + name + '\\([\\s\\S]*?\\n  }'));
    assert.ok(fn, name);
    return fn[0];
  });
  vm.runInContext([adapter, pullState[0], ...saves, ...loaders].join('\n'), app);
  const store = app.Store = app.window.ClawTown.storage;
  store.set('pit:a1', {marker: 'stale'});
  store.set('refill:a1', 1);
  writes.length = 0;
  fail = true;
  // Start with a clean queue. A missed pull must keep the new pity count
  // pending if the profile write fails, without writing the pit first.
  Object.assign(app, {
    claw: {}, document: {getElementById: () => ({})}, SND: {play: noop},
    attemptWon: false, pullPending: true, PITY_MAX: 10, fxctx: () => null, updateHud: noop,
    Hidden: {state: s => s, result(s, won) { assert.equal(won, false); s.misses++; }}
  });
  app.S.pity = 0;
  app.finishAttempt(false);
  assert.deepEqual(writes, blocked === 'profile' ? ['profile'] : ['profile', 'pit:a1']);
  assert.equal(app.pullSave.profile, blocked === 'profile');
  // A refill while storage is blocked must survive subsequent pit updates.
  writes.length = 0;
  app.savePit(9000);
  // Do not advance the refill clock for a pit that was never committed.
  const expected = blocked === 'profile' ? [] :
    blocked === 'pit:a1' ? ['pit:a1'] : ['pit:a1', 'refill:a1'];
  assert.deepEqual(writes, expected);
  assert.equal(store.get('refill:a1'), 1);
  marker = 'latest-a1';
  app.savePit();
  app.S.machine = 'a2';
  marker = 'new-a2';
  app.savePit(9500);
  function reopen() {
    for (const [mid, expected] of [['a1', 'latest-a1'], ['a2', 'new-a2']]) {
      app.S.machine = mid;
      loaded = null;
      app.loadMachine();
      assert.equal(loaded, expected, blocked);
    }
  }
  function retry() {
    assert.equal(timers.size, 1);
    const [fn] = timers;
    timers.delete(fn);
    fn();
  }
  retry();
  assert.ok(app.pullSavePending());
  reopen();
  fail = false;
  retry();
  assert.equal(timers.size, 0);
  assert.equal(app.pullSavePending(), false);
  assert.equal(store.get('profile').misses, 2);
  assert.equal(store.get('profile').pity, 1);
  assert.equal(store.get('refill:a1'), 9000);
  assert.equal(store.get('refill:a2'), 9500);
  reopen();
}
console.log('PASS: machine switching across profile, pit and refill write failures');
