// Run with node scripts/test-consent-new-year.cjs. No network or persistent storage.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const src = require('node:fs').readFileSync(require.resolve('../js/title-onboarding.js'), 'utf8');

function run(start, offset, answer) {
  let year = start;
  const writes = [], screens = [];
  const nodes = {};
  for (const name of ['BirthYear', 'BirthdayPassed', 'BirthdayAsk', 'AgeYoung',
    'ConsentSubmit', 'ConsentErr', 'AgreePrivacy', 'AgreeTerms']) {
    nodes['to' + name] = {
      dataset: {}, value: '', checked: false, hidden: true,
      options: [{value: ''}], classList: {toggle() {}},
      addEventListener(event, fn) { this[event] = fn; },
      insertAdjacentHTML(where, html) {
        assert.equal(where, 'beforeend');
        this.value = ''; // Simulate removal of the previous selected option.
        for (const m of html.matchAll(/value="(\d+)"/g)) this.options.push({value: m[1]});
      }
    };
  }
  const context = {
    Date: class extends Date { constructor() { super(year, 0, 1, 12); } },
    document: {readyState: 'loading', addEventListener() {}, querySelector: () => null,
      getElementById: id => nodes[id]},
    ClawTown: {storage: {get: () => null, set(k, v) { writes.push(v); return true; }},
      game: {showScreen: name => screens.push(name), toast() {}}},
    setTimeout() {}
  };
  context.window = context;
  vm.runInNewContext(src, context);
  const api = context.ClawTitleOnboarding;
  api.openAgeRecheck(false);
  const sel = nodes.toBirthYear;
  const selected = String(api.boundaryYear() + offset);
  sel.value = selected;
  sel.change();
  nodes.toAgreePrivacy.checked = nodes.toAgreeTerms.checked = true;
  assert.equal(nodes.toBirthdayAsk.hidden, offset !== 0);
  if (offset === 0) nodes.toBirthdayPassed.value = 'no';
  year++;
  nodes.toConsentSubmit.click();
  if (offset === 1) {
    assert.equal(writes.length, 0);
    assert.deepEqual(screens, ['title']);
    assert.equal(nodes.toBirthdayAsk.hidden, false, 'birthday question must be visible after New Year');
    assert.equal(nodes.toAgeYoung.hidden, true);
    nodes.toBirthdayPassed.value = answer;
    nodes.toBirthdayPassed.change();
    nodes.toConsentSubmit.click();
  }
  assert.equal(sel.value, selected);
  assert.equal(sel.options[0].value, '');
  assert.equal(sel.options[1].value, String(year));
  assert.equal(sel.options.length, year - 1930 + 2);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].checkedYear, year);
  assert.equal(writes[0].ageOk, offset === 0 || (offset === 1 && answer === 'yes'));
  assert.equal('birthYear' in writes[0], false);
  assert.deepEqual(screens, ['title', 'myroom']);
}
for (const start of [2026, 2027, 2028]) {
  for (const [offset, answer] of [[1, 'yes'], [1, 'no'], [0, ''], [2, '']]) run(start, offset, answer);
}
console.log('PASS: 12 year transitions with the consent sheet open');
