/* 꼬마 재단사 양복점 — 기획(spec.json)과 게임 데이터(js/little-tailor.js)·영문이 같은지, 중복이 없는지 검사.
   실행: node scripts/test-little-tailor-spec.cjs */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), eq = assert.deepEqual;
const load = files => { const w = {}, c = vm.createContext({ window: w, console }); files.forEach(f => vm.runInContext(read('js/' + f + '.js'), c)); return w; };
const m = JSON.parse(read('docs/little-tailor/spec.json')), before = ['data', 'paint-world', 'bubbly-bathhouse', 'push-machine', 'aquarium-data', 'wish-data'];
const old = load(before).CLAW_DATA, w = load(before.concat('little-tailor', 'collections', 'i18n-en')), D = w.CLAW_DATA;
const EN = {}; (function walk(o) { for (const k in o) typeof o[k] === 'string' ? EN[k] = o[k] : walk(o[k]); })(Object.fromEntries(Object.entries(w).filter(([k]) => /I18N|EN/i.test(k))));
const GRADES = ['easy', 'mid', 'hard', 'secret'], machine = D.MACHINES.find(x => x.id === m.id), C = w.ClawCollections;
eq([m.id, m.prefix, m.cat, m.season], ['little_tailor', 'lt_', 'theme', null]);
eq(GRADES.map(g => m.dolls.filter(d => d.grade === g).length), [5, 4, 3, 2], '등급 구성');
eq([...machine.dolls], m.dolls.map(d => d.id), '기계 인형'); eq([machine.name, EN[machine.name], machine.collection.title, EN[machine.collection.title]], [m.name.ko, m.name.en, m.title.ko, m.title.en]);
eq(D.DOLLS.length - old.DOLLS.length, 14);
for (const d of m.dolls) {
  const g = D.DOLLS.find(x => x.id === d.id), b = fs.readFileSync(path.join(__dirname, '..', g.img));
  eq([g.name, g.grade, g.stars, g.desc, EN[g.name], EN[g.desc]], [d.name.ko, d.grade, GRADES.indexOf(d.grade) + 1, d.line.ko, d.name.en, d.line.en], d.id);
  assert.ok(d.look && !old.DOLLS.some(x => x.id === d.id || x.name === d.name.ko || EN[x.name] === d.name.en), '기존 인형과 중복: ' + d.id);
  eq([b.readUInt32BE(16), b.readUInt32BE(20)], [320, 320], d.id); assert.ok(b.length < 60000, d.id + ' ' + b.length);
  const k = b.indexOf('tRNS'); assert.ok(k > 0 && b.subarray(k + 4, k + 4 + b.readUInt32BE(k - 4)).includes(0), d.id + ' 투명 배경 없음');
}
const banner = D.EVENT_BANNERS.find(x => x.id === 'little-tailor'), c = machine.collection;
for (const t of [machine.short, machine.blurb, c.titleDesc, c.intro, banner.kicker, banner.title, banner.desc]) assert.ok(EN[t] && !/[가-힣]/.test(EN[t]), '영문 없음: ' + t);
assert.equal(machine.openAt, '2027-01-10T00:00:00+09:00');
/* 여는 날 전에는 단계 보상(200종)도, 컬렉션도 보이지 않는다 */
if (!(Date.now() >= Date.parse(machine.openAt))) {
  assert.ok(!C.milestones.some(x => x.goal > 196), '200종 목표가 미리 보임'); assert.ok(!C.groups('all').some(g => g.machine === m.id), '컬렉션이 미리 보임');
  eq(banner.openAt, machine.openAt);
}
console.log(`PASS little-tailor: 인형 ${m.dolls.length} · 기획·게임·영문 일치 · 오픈 전 숨김`);
