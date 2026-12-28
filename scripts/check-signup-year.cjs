// Run from repository root with node scripts/check-signup-year.cjs
const assert = require('node:assert/strict');
const vm = require('node:vm');
const src = require('node:fs').readFileSync('js/cloud.js','utf8');
const code = [
  src.match(/var MIN_ACCOUNT_AGE = \d+;/)[0],
  src.match(/function ageBoundaryYear[\s\S]*?function ageGateStatus[\s\S]*?\n  }/)[0],
  src.match(/var stopAgeWatch[\s\S]*?(?=  function bindAuth)/)[0],
  src.match(/function refreshAgeGate[\s\S]*?\n    }/)[0]
].join('\n');
assert.match(src,/function close\(\)[^}]*clearAgeWatch\(\)/);
assert.match(src,/function bindAuth\(\){\s*clearAgeWatch\(\)/);
assert.match(src,/if \(form.birthyear\) {\s*watchAgeYear\(form, refreshAgeGate\)/);
let count = 0;
for (const start of [2026,2027,2028])
for (const event of ['timer','focus','visibilitychange'])
for (const busy of ['', '1'])
for (const age of [12,13,14,15]) {
  let year = start;
  const listeners = {}, nodes = {birthdayQBlock:{},birthdayAskNote:{},birthAgeBlock:{}};
  const events = {
    addEventListener(k,f){ assert.ok(!listeners[k]); listeners[k]=f; },
    removeEventListener(k,f){ assert.equal(listeners[k],f); delete listeners[k]; }
  };
  const submit = {dataset:{busy}};
  const select = {value:String(start-age),options:[{value:'',text:'Select year'},{value:String(start)}],
    add(o){this.options.push(o)}};
  const form = {birthyear:select,birthdaypassed:{value:age===14?'no':''},
    isConnected:true,querySelector:()=>submit};
  const ctx = vm.createContext({
    form, window:events, document:{...events,getElementById:id=>nodes[id]},errEl(){},
    Date:class extends Date { constructor(...a){super(...(a.length?a:[year,11,31,23,59,59]))} },
    Option:class { constructor(text,value){this.text=text;this.value=value} },
    setTimeout(f,ms){assert.equal(ms,1050);listeners.timer=f;return 1},
    clearTimeout(id){if(id)delete listeners.timer}
  });
  vm.runInContext(code+'\nrefreshAgeGate(); watchAgeYear(form,refreshAgeGate);',ctx);
  listeners.focus();
  assert.equal(form.birthdaypassed.value,age===14?'no':'');
  assert.equal(submit.disabled,age<=14 || !!busy);
  year++;
  listeners[event]();
  assert.equal(select.value,String(start-age));
  assert.equal(select.options[0].text,'Select year');
  assert.equal(select.options[1].value,String(year));
  assert.equal(select.options.at(-1).value,'1930');
  assert.equal(form.birthdaypassed.value,'');
  assert.equal(nodes.birthdayQBlock.hidden,age!==13);
  assert.equal(nodes.birthdayAskNote.hidden,age!==13);
  assert.equal(nodes.birthAgeBlock.hidden,age!==12);
  assert.equal(submit.disabled,age<=13 || !!busy);
  form.isConnected=false;
  listeners.focus();
  assert.deepEqual(listeners,{});
  count++;
}
console.log(count+' signup rollover cases passed');
