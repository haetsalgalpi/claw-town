/* 꼬마 재단사 양복점 기획 데이터 검사 — 등급 구성·ID/이름 중복·한영 문구.
   실행: node scripts/test-little-tailor-spec.cjs */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const m = JSON.parse(read('docs/little-tailor/spec.json')), live = read('js/data.js') + read('js/myroom-data.js'), en = read('js/i18n-en.js');
const all = k => new Set([...live.matchAll(new RegExp('\\b' + k + ":\\s*'([^']+)'", 'g'))].map(x => x[1]));
const ids = all('id'), names = all('name'), enNames = new Set([...en.matchAll(/:\s*"((?:[^"\\]|\\.)*)"/g)].map(x => x[1].toLowerCase()));
assert.ok(ids.size > 300 && names.size > 300 && enNames.size > 1000, '기존 데이터를 읽지 못했다');
const wired = ids.has(m.id);   /* 게임에 넣은 뒤에는 기존 데이터와의 중복 검사를 건너뛴다 */
const GRADES = ['easy', 'mid', 'hard', 'secret'], seen = new Set();
function unique(id, name) {
  for (const v of [id, name.ko, name.en.toLowerCase()]) { assert.ok(!seen.has(v), '기획안 안에서 중복: ' + v); seen.add(v); }
  if (!wired) assert.ok(!ids.has(id) && !names.has(name.ko) && !enNames.has(name.en.toLowerCase()), '기존 데이터와 중복: ' + id);
}
function bilingual(t, where) { assert.ok(/[가-힣]/.test(t.ko), where + ' 한국어'); assert.ok(t.en && !/[가-힣]/.test(t.en), where + ' 영어'); }
assert.deepEqual([m.id, m.prefix, m.cat, m.season], ['little_tailor', 'lt_', 'theme', null]);
Object.values(m.palette).forEach(c => assert.match(c, /^#[0-9A-F]{6}$/));
bilingual(m.name, m.id); bilingual(m.title, '칭호'); unique(m.id, m.name);
assert.deepEqual(GRADES.map(g => m.dolls.filter(d => d.grade === g).length), [4, 4, 3, 2], '등급 구성');
for (const d of m.dolls) {
  assert.match(d.id, /^lt_[a-z_]+$/); assert.equal(d.stars, GRADES.indexOf(d.grade) + 1, d.id);
  unique(d.id, d.name); bilingual(d.name, d.id); bilingual(d.line, d.id + ' 도감'); assert.ok(d.look, d.id + ' 형태');
}
assert.ok(!read('index.html').includes('little-tailor'), '기획 데이터는 게임이 읽지 않아야 한다');
console.log(`PASS little-tailor spec: 인형 ${m.dolls.length} · 중복 0`);
