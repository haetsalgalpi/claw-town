// Run with node scripts/test-tool-art.cjs. No browser, server or saved player data.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const dialog = {
  setAttribute() {}, addEventListener() {}, showModal() { this.open = true; },
  querySelector() { return null; }
};
const window = {
  ClawMastery: { on: false, preview: false, level: () => 30 },
  ClawTown: { game: { state: {}, coins: () => 0 } }
};
const context = vm.createContext({
  window, document: { createElement: () => dialog, body: { append() {} } }
});
for (const file of ['garden-data', 'tools', 'tool-sheet']) {
  vm.runInContext(read('js/' + file + '.js'), context, { filename: file });
}
for (const name of ['toolbox', ...['pan', 'pickaxe'].flatMap(type =>
  [1, 2, 3, 4, 5].map(tier => type + '_' + tier))]) {
  const file = path.join(__dirname, '../assets/tools', name + '.webp');
  const header = fs.readFileSync(file);
  assert.equal(header.toString('ascii', 8, 12), 'WEBP', file);
}
const { ToolSheet, ClawTools, GardenData } = window;
assert.equal(ToolSheet.open('can'), false);
window.ClawMastery.on = true;
const types = ['can', 'pickaxe', 'cookware'];
function expected(id, lv) {
  if (id === 'can') return GardenData.canByLevel(lv).img;
  const name = id === 'pickaxe' ? 'pickaxe' : 'pan';
  return 'assets/tools/' + name + '_' + Math.ceil(lv / 2) + '.webp';
}
function src(html, cls) {
  return html.match(new RegExp('<img class="' + cls + '" src="([^"]+)"'))?.[1];
}
for (let lv = 1; lv <= 10; lv++) {
  ClawTools.sync(Object.fromEntries(types.map(id => [id, { lv, set: [0, 0, 0] }])));
  const cards = ToolSheet.cards();
  for (const id of types) {
    const card = cards.find(c => c.id === id);
    assert.equal(card.lv, lv);
    assert.equal(src(card.html, 'ts-card-art'), expected(id, lv));
    assert.equal(ToolSheet.open(id), true);
    const html = dialog.innerHTML;
    assert.equal(src(html, 'ts-art'), expected(id, lv));
    const looks = [...html.matchAll(/<li class="([^"]*)">(<img class="ts-look"[^>]+>)/g)];
    assert.equal(looks.length, 5);
    assert.equal(looks.filter(m => m[1] === 'is-now').length, 1);
    looks.forEach((m, i) => {
      assert.equal(src(m[2], 'ts-look'), expected(id, i * 2 + 1));
      assert.equal(m[1] === 'is-now', i === Math.floor((lv - 1) / 2));
    });
  }
}
console.log('Tool art OK: disabled gate, 30 cards, 30 detail views, 150 thumbnails');
