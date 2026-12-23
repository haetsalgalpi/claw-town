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
