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

// Exercise the real screen and visibility handlers too. No timers, storage or network.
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
}
console.log('PASS: 300 screen/visibility cycles through game handlers');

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
