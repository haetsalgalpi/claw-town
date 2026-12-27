const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

let timer = null;
const events = {};
let shown = 0, writes = 0, pending = true, visible = false;
const window = {
  ClawTown: { game: { state: { tries: 1 }, writeProfile() { writes++; return true; } } },
  ClawOpening: { pending: () => pending },
  NpcDialogue: { show() { shown++; return true; } }
};
const document = {
  addEventListener(name, listener) { events[name] = listener; },
  getElementById: id => id === 'screen-myroom' ? { classList: { contains: c => c === 'active' } } : null,
  querySelector: s => s === '#openingOverlay:not([hidden])' && visible ? {} : null,
  querySelectorAll: () => []
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/encounter.js'), 'utf8'), {
  window, document,
  setTimeout(cb) { timer = cb; return 1; },
  clearTimeout() { timer = null; }
});
const enc = window.ClawEncounter;
enc.chance = 1;
function enterRoom() {
  events['claw:screen']({ detail: { name: 'myroom' } });
}
function runEncounterTimer() {
  enterRoom();
  assert.equal(enc.pendingScreen, 'myroom');
  const callback = timer;
  timer = null;
  callback();
  assert.equal(enc.pendingScreen, null);
}
enterRoom(); // First screen never schedules an encounter.
assert.equal(timer, null);
// Before the letter, during it, and while the overlay fades out.
for ([pending, visible] of [[true,false],[true,true],[false,true]]) {
  runEncounterTimer();
  assert.equal(enc.blockReason(), 'opening');
  assert.equal(shown, 0);
  assert.equal(writes, 0);
}
visible = false;
assert.equal(enc.blockReason(), null);
runEncounterTimer();
assert.equal(shown, 1);
assert.equal(enc.today().shown, 1);
runEncounterTimer(); // A fast re-entry must respect the cooldown.
assert.equal(enc.today().shown, 1);
assert.equal(shown, 1);
delete window.ClawOpening;
assert.equal(enc.blockReason(), null);
console.log('PASS opening encounter guard');
