// Run the actual opening listeners against an offline account and a fake clock.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../js/title-onboarding.js'), 'utf8');

for (const how of ['later', 'escape']) {
  const handlers = {}, saved = new Map(), timers = [];
  const overlay = {
    hidden: true, dataset: {}, querySelector: () => null,
    classList: { add() {}, remove() {} }, setAttribute() {}
  };
  const document = {
    dispatchEvent(event) { handlers[event.type]?.(event); },
    addEventListener(name, fn) { handlers[name] = fn; },
    getElementById(id) {
      if (id === 'openingOverlay') return overlay;
      if (id === 'toEnvelopeLater') return { addEventListener(_, fn) { handlers.later = fn; } };
      return null;
    },
    querySelector: s => s === '#app > .screen.active' ? { id: 'screen-myroom' } : null
  };
  const window = {
    ClawTown: {
      game: { state: {} },
      storage: { get: k => saved.get(k), set: (k, v) => saved.set(k, structuredClone(v)) }
    },
    ClawCloud: { account: null, onChange(fn) { handlers.change = fn; } }
  };
  vm.runInNewContext(source, {
    document, window, CustomEvent: class { constructor(type) { this.type = type; } }, requestAnimationFrame: fn => fn(),
    setTimeout(fn, ms) { timers.push({ fn, ms }); }
  });
  function flush() {
    while (timers.length) timers.sort((a,b) => a.ms - b.ms).shift().fn();
  }
  function enter() { handlers['claw:screen']({ detail: { name: 'myroom' } }); flush(); }
  function defer() {
    if (how === 'later') handlers.later();
    else handlers.keydown({ key: 'Escape', preventDefault() {} });
    flush();
    assert.equal(overlay.hidden, true);
    assert.equal(window.ClawOpening.deferred(), true);
  }
  let deferredCount = 0;
  handlers['claw:opening-deferred'] = () => deferredCount++;
  enter();
  assert.equal(overlay.hidden, false);
  defer();
  assert.equal(deferredCount, 1);
  handlers['claw:account-closed']();
  flush();
  assert.equal(overlay.hidden, true, 'closing account panel must respect Later');
  handlers.change();
  flush();
  assert.equal(overlay.hidden, true, 'same account refresh must respect Later');
  assert.equal(window.ClawOpening.pending(), false);
  assert.equal(window.ClawOpening.holdTour(), false);
  enter();
  assert.equal(overlay.hidden, false);
  assert.equal(window.ClawOpening.pending(), true);
  defer();
  assert.equal(deferredCount, 2);
  window.ClawCloud.account = { id: 'fresh' };
  handlers.change();
  flush();
  assert.equal(overlay.hidden, false, 'new account has its own opening');
  assert.equal(window.ClawOpening.deferred(), false);
  assert.equal(window.ClawOpening.activeOpening().owner, 'fresh');
}
console.log('PASS opening deferral, account panel, re-entry and account switch');
