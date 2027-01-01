const assert = require('node:assert/strict');
require('../js/workshop-data.js');
require('../js/workshop-core.js');
global.window = global;
const state = { got: {}, found: {} };
global.ClawTown = {
  game: {
    state,
    writeProfile: () => true,
    dolls: Array.from({ length: 201 }, (_, i) => ({ id: String(i), stars: i === 49 ? 4 : 1 })),
  },
};
global.ClawCloud = { account: { id: 'A' } };
global.MyRoom = { state: { owned: {} } };
let tick,
  shop = false;
global.setInterval = (fn) => {
  tick = fn;
};
global.document = {
  addEventListener() {},
  getElementById: () => ({ addEventListener() {} }),
  querySelector: (q) => shop && q === '#screen-workshop.active',
};
const shown = [];
global.NpcDialogue = {
  busy: true,
  show(actor, key, lines, finish) {
    assert.equal(actor.name, '파코');
    shown.push(key);
    finish();
  },
};
Date.now = () => Date.parse('2026-12-12T00:00:00Z');
require('../js/paco.js');
const season = WorkshopCore.active(Date.now());
Paco.visit(season);
for (let i = 0; i < 201; i++) {
  Paco.discovery(state, state, String(i));
  state.found[i] = true;
  Paco.discovery(state, state, String(i));
}
tick();
assert.equal(shown.length, 0);
NpcDialogue.busy = false;
for (let i = 0; i < 8; i++) tick();
assert.deepEqual(shown, ['doll', 'dex50', 'dex100', 'dex150', 'dex200']);
shop = true;
tick();
tick();
Paco.visit(season);
tick();
assert.deepEqual(shown.slice(5), ['visit', 'season:' + season.id]);
const set = WorkshopData.sets[season.set],
  id = set.find((x) => x.rank === 4).id;
const next = {
  ...state,
  workshop: {
    ...WorkshopCore.inventory(state),
    crafted: Object.fromEntries(set.map((x) => [x.id, true])),
  },
};
for (let i = 0; i < 2; i++) {
  Paco.transaction(
    next,
    { action: 'draw', season: season.id },
    { results: Array(10).fill({ plan: id }) },
  );
  Paco.transaction(next, { action: 'craft' }, { furniture: id });
}
assert.equal(state.paco.events.plan, undefined);
Object.assign(state, JSON.parse(JSON.stringify(next)));
for (let i = 0; i < 8; i++) tick();
assert.deepEqual(shown.slice(7), [
  'plan',
  'secretPlan:' + season.id,
  'craft',
  'secretCraft:' + season.id,
  'complete:' + season.id,
]);
const old = { ...state, paco: null };
Paco.discovery(state, old, '49');
assert.equal(old.paco, null);
ClawCloud.account.id = 'B';
Paco.visit(null);
tick();
assert.equal(shown.at(-1), 'visit');
console.log('PASS Paco');
