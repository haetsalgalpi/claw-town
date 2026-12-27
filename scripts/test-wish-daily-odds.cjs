// Offline only. Exercise the guest draw and both published summaries, not server payouts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const window = { CLAW_DATA: { DOLLS: [] } };
for (const file of ['js/wish-data.js', 'js/i18n-en.js']) {
  vm.runInNewContext(read(file), { window }, { filename: file });
}
const data = window.ClawWishData;
const groups = {
  coin: ['코인', 'Coins', 'coinCredits'],
  resetTicket: ['티켓', 'Tickets', 'ticketCredits'],
  mat: ['공방 재료', 'Workshop materials', 'matCredits'],
  seed: ['정원 씨앗', 'Garden seeds', 'seedCredits']
};
const totals = new Map();
const midnight = Date.parse('2027-01-01T00:00:00+09:00');
const before = midnight - 1;
assert.equal(data.midnight(before), midnight);
let bucket = 0;
for (const reward of data.daily) {
  const { type, amount, key, weight } = reward;
  assert.ok(Object.hasOwn(groups, type), 'Review new reward type: ' + type);
  assert.ok(Number.isSafeInteger(amount) && amount > 0);
  assert.ok(Number.isSafeInteger(weight) && weight > 0);
  totals.set(type, (totals.get(type) || 0) + weight);
  const field = groups[type][2];
  const expected = data.initial();
  expected.lastWishDate = '2026-12-31';
  expected.totalWishes = 1;
  if (typeof expected[field] === 'object') {
    assert.ok(Object.hasOwn(expected[field], key), 'Unknown reward: ' + key);
    expected[field][key] = amount;
  } else expected[field] = amount;
  // Deterministically cover every 1% interval without rounding at boundaries.
  for (let i = 0; i < weight; i++, bucket++) {
    const roll = (bucket + 0.5) / 100;
    const result = data.localWish(data.initial(), before, roll);
    assert.deepEqual(result.reward, reward);
    assert.deepEqual(result.state, expected);
    const saved = data.normalize(JSON.parse(JSON.stringify(result.state)));
    assert.equal(data.localWish(saved, before, roll), null);
    const next = data.localWish(saved, midnight, roll);
    assert.equal(next.state.totalWishes, 2);
    assert.equal(next.state.lastWishDate, '2027-01-01');
    assert.equal(data.localWish(next.state, midnight, roll), null);
  }
}
assert.equal(bucket, 100);
const summary = read('index.html').match(/<summary data-i18n-html="([^"]*wish-odds-hint[^"]*)">([\s\S]*?)<\/summary>/);
assert.ok(summary, 'Missing daily wish odds summary');
const key = summary[1].replaceAll('&quot;', '"');
assert.equal(key, summary[2]);
for (const [lang, html] of [key, window.I18N_EN.html[key]].entries()) {
  const expected = Object.keys(groups).map(type => groups[type][lang] + ' ' + totals.get(type) + '%');
  assert.ok(html?.includes('<span class="wish-odds-hint">' + expected.join(' · ') + '</span>'),
    'Daily odds summary mismatch: ' + expected.join(' · '));
}
console.log('PASS: daily wish guest credits, KST rollover, KO/EN odds', data.daily.length, 'rows,', bucket, 'intervals');
