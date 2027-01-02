/* 2027년 2월 뽑기 기계 기획 데이터 검사 — 등급 구성·가격·ID/이름 중복·한영 문구.
   실행: node scripts/test-gacha-feb-2027-spec.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const spec = JSON.parse(read('docs/gacha-feb-2027/spec.json'));
const live = read('js/data.js') + read('js/myroom-data.js');
const ids = new Set([...live.matchAll(/\bid:\s*'([^']+)'/g)].map(m => m[1]));
const names = new Set([...live.matchAll(/\bname:\s*'([^']+)'/g)].map(m => m[1]));
assert.ok(ids.size > 300 && names.size > 300, '기존 데이터를 읽지 못했다');
const wired = ['confession_room', 'laundry_lane', 'starlight_train'].some(id => ids.has(id));   /* 게임에 넣은 뒤에는 중복 검사를 건너뛴다 */

const SLOTS = ['wall_left', 'main_display', 'rest_area', 'wall_right', 'decor_left', 'table',
  'decor_center', 'decor_right', 'background', 'floor', 'rug', 'special_display'];
const EXPECT = { confession_room: [4, 4, 3, 1], laundry_lane: [2, 5, 4, 2], starlight_train: [2, 5, 4, 2] };
const GRADES = ['easy', 'mid', 'hard', 'secret'];
const seenId = new Set(), seenName = new Set();
const HEX = /^#[0-9A-F]{6}$/;
function unique(id, ko) {
  assert.ok(!seenId.has(id) && !seenName.has(ko), '기획안 안에서 중복: ' + id + ' ' + ko);
  seenId.add(id); seenName.add(ko);
  if (!wired) assert.ok(!ids.has(id) && !names.has(ko), '기존 데이터와 중복: ' + id + ' ' + ko);
}
function bilingual(t, where) {
  assert.ok(/[가-힣]/.test(t.ko), where + ' 한국어 없음');
  assert.ok(t.en && !/[가-힣]/.test(t.en), where + ' 영어 확인');
}
assert.deepEqual(spec.machines.map(m => m.id), Object.keys(EXPECT));
for (const m of spec.machines) {
  bilingual(m.name, m.id); bilingual(m.title, m.id + ' 칭호');
  unique(m.id, m.name.ko);
  Object.values(m.palette).forEach(c => assert.match(c, HEX));
  assert.equal(m.cat === 'season', !!m.season);
  if (m.season) assert.ok(Date.parse(m.season.start) < Date.parse(m.season.end));
  /* 공방 뽑기는 기계와 함께 열고, 기계보다 먼저 닫지 않는다 */
  assert.equal(!!m.workshopSeason, m.furniture.craftOnly, m.id + ' 공방 기간');
  if (m.workshopSeason) assert.ok(m.workshopSeason.start === m.season.start && Date.parse(m.workshopSeason.end) >= Date.parse(m.season.end));
  assert.deepEqual(GRADES.map(g => m.dolls.filter(d => d.grade === g).length), EXPECT[m.id], m.id + ' 등급 구성');
  for (const d of m.dolls) {
    assert.ok(d.id.startsWith(m.prefix), d.id);
    assert.equal(d.stars, GRADES.indexOf(d.grade) + 1, d.id);
    unique(d.id, d.name.ko); bilingual(d.name, d.id); bilingual(d.line, d.id + ' 도감');
    assert.ok(d.look, d.id + ' 형태');
  }
  const f = m.furniture;
  assert.deepEqual(f.items.filter(i => i.slot !== 'room_fx').map(i => i.slot), SLOTS, m.id + ' 가구 칸');
  f.items.forEach(i => { unique(i.id, i.name.ko); bilingual(i.name, i.id); });
  if (f.craftOnly) {
    assert.ok(f.items.every(i => i.price === null), '공방 전용 가구에 상점 값이 있다');
    assert.deepEqual([1, 2, 3, 4].map(r => f.items.filter(i => i.rank === r).length), [5, 4, 3, 1]);
    assert.equal(f.items.filter(i => i.slot === 'room_fx').length, 1);
  } else {
    assert.equal(f.items.reduce((a, i) => a + i.price, 0), f.total, m.id + ' 가구 총합');
  }
}
/* 잃은 조각 11개가 시크릿 곰에게 모이는 구성 */
assert.equal(spec.machines[0].dolls.filter(d => d.lostPiece).length, 11);
assert.ok(!read('index.html').includes('gacha-feb-2027'), '기획 데이터는 게임이 읽지 않아야 한다');
const total = k => spec.machines.reduce((a, m) => a + (k === 'dolls' ? m.dolls : m.furniture.items).length, 0);
console.log(`PASS gacha-feb-2027 spec: 인형 ${total('dolls')} · 가구 ${total('furniture')} · 중복 0`);
