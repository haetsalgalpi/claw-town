const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

let shown = 0, writes = 0, pending = true, visible = false;
const window = {
  ClawTown: { game: { state: { tries: 1 }, writeProfile() { writes++; } } },
  ClawOpening: { pending: () => pending },
  NpcDialogue: { show() { shown++; return true; } }
};
const document = {
  addEventListener() {},
  getElementById: id => id === 'screen-myroom' ? { classList: { contains: c => c === 'active' } } : null,
  querySelector: s => s === '#openingOverlay:not([hidden])' && visible ? {} : null,
  querySelectorAll: () => []
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/encounter.js'), 'utf8'), { window, document });
const enc = window.ClawEncounter;
enc.chance = 1;
// Before the letter, during it, and while the overlay fades out.
for ([pending, visible] of [[true,false],[true,true],[false,true]]) {
  assert.equal(enc.attempt('myroom'), null);
  assert.equal(enc.blockReason(), 'opening');
  assert.equal(shown, 0);
  assert.equal(writes, 0);
}
visible = false;
assert.equal(enc.blockReason(), null);
assert.ok(enc.attempt('myroom'));
assert.equal(shown, 1);
delete window.ClawOpening;
assert.equal(enc.blockReason(), null);
console.log('PASS opening encounter guard');
