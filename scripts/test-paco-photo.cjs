// 🖼️ 공방 사진 대사 — 최근 3건 중복 방지 (최근 선택 + localStorage 복원 + 폴백)
// 실행: node scripts/test-paco-photo.cjs
const assert = require('node:assert/strict');
require('../js/workshop-data.js');
require('../js/workshop-core.js');
global.window = global;

const memoriesTexts = [
  '아, 그 사진? 리나랑 소풍 갔을 때 찍은 거야.',
  '저날 리나가 얼마나 신나 했는지 몰라.',
  '리나는 어릴 때부터 인형을 참 좋아했어. 지금도 그렇지만.',
  '내가 만든 가구의 첫 번째 손님은 언제나 리나였지.',
  '공방 일을 마치고 리나와 함께 보내는 시간이 하루 중 가장 즐거워.',
  '가끔 리나가 공방 일을 도와주겠다고 하는데, 오히려 일이 늘어날 때도 있지. 하하.',
  '저 토끼 인형도 내가 만들어 준 거야. 리나가 참 좋아했지.',
];
const KEY = 'claw_paco_recent_photos';

const state = { got: {}, found: {} };
global.ClawTown = {
  game: {
    state,
    writeProfile: () => true,
    dolls: [],
  },
};
global.ClawCloud = { account: { id: 'A' } };
global.MyRoom = { state: { owned: {} } };
global.setInterval = () => {};
global.WorkshopPractice = { active: () => false };
global.Ethan = { active: () => false };

let clickHandler = null;
const bench = {
  classList: { contains: (c) => c === 'ws-home' },
  addEventListener: (type, fn) => {
    if (type === 'click') clickHandler = fn;
  },
  getBoundingClientRect: () => ({ width: 390, height: 844, top: 0, right: 390, left: 0, bottom: 844 }),
};
global.document = {
  addEventListener() {},
  hidden: false,
  getElementById: (id) => (id === 'bench' ? bench : null),
  querySelector: () => null,
};

let shown = [];
let showResult = true;
global.NpcDialogue = {
  busy: false,
  show(actor, key, lines, finish) {
    assert.equal(actor.name, '파코');
    if (!showResult) return false;
    shown.push({ key, text: lines[0][1] });
    if (typeof finish === 'function') finish();
    return true;
  },
};

const store = new Map();
const fakeStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

function loadPaco() {
  delete require.cache[require.resolve('../js/paco.js')];
  clickHandler = null;
  require('../js/paco.js');
  assert.ok(typeof clickHandler === 'function', 'bench click handler 등록');
}

// 모바일 390×844 · right top / cover 좌표 계산으로 사진 영역(552..845, 245..480)을 누른다.
function clickPhoto() {
  const rect = bench.getBoundingClientRect();
  const scale = Math.max(rect.width / 864, rect.height / 1536);
  const targetX = 700, targetY = 360; // 원화 좌표
  const clientX = rect.right - (864 - targetX) * scale;
  const clientY = rect.top + targetY * scale;
  clickHandler({ currentTarget: bench, target: bench, clientX, clientY });
}

function textToIndex(text) {
  const i = memoriesTexts.indexOf(text);
  assert.ok(i >= 0, '알 수 없는 사진 대사: ' + text);
  return i;
}

function recentFrom(textsOrShown, start) {
  return textsOrShown.slice(Math.max(0, start), start + 3).map((s) => textToIndex(s.text));
}

// ── 1) localStorage 사용 가능 — 30회 연속 클릭에서 직전 3건과 겹침 0
Object.defineProperty(window, 'localStorage', { value: fakeStorage, configurable: true, writable: true });
loadPaco();
const N = 30;
const savedSnapshots = [];
for (let k = 0; k < N; k++) {
  clickPhoto();
  savedSnapshots.push(JSON.parse(store.get(KEY)));
}
assert.equal(shown.length, N, '30회 모두 대화 표시');
const idx = shown.map((s) => textToIndex(s.text));
for (let k = 0; k < N; k++) {
  const recent = idx.slice(Math.max(0, k - 3), k);
  assert.ok(!recent.includes(idx[k]), `${k + 1}번째(${idx[k]})가 직전 3건 ${JSON.stringify(recent)}과 겹침`);
}
for (let k = 0; k < N; k++) {
  // 최근 3건 배열이 localStorage 에 그대로 남아 있는지
  const window3 = idx.slice(Math.max(0, k - 2), k + 1);
  assert.deepEqual(savedSnapshots[k], window3, `${k + 1}번째 후 저장 배열`);
}
const last3 = idx.slice(-3);
console.log('PASS 30회 연속 클릭 — 직전 3건 겹침 0 · 저장 배열', JSON.stringify(store.get(KEY)), '· 인덱스 분포', JSON.stringify(idx));

// ── 2) 새로고침 뒤에도 최근 3건 회피 (localStorage 복원)
shown = [];
loadPaco();
clickPhoto();
clickPhoto();
clickPhoto();
assert.equal(shown.length, 3);
const resumed = idx.concat(shown.map((s) => textToIndex(s.text)));
for (let k = idx.length; k < resumed.length; k++) {
  const recent = resumed.slice(k - 3, k);
  assert.ok(!recent.includes(resumed[k]), `${k + 1}번째(새로고침 뒤 ${k - idx.length + 1}번)가 직전 3건 ${JSON.stringify(recent)}과 겹침`);
}
console.log('PASS 새로고침 복원 — 이전 최근 3건', JSON.stringify(last3), '→ 새 3건', JSON.stringify(resumed.slice(idx.length)));

// ── 3) 깨진 localStorage 값은 무시
store.set(KEY, '{not json');
shown = [];
loadPaco();
for (let k = 0; k < 12; k++) clickPhoto();
for (let k = 3; k < 12; k++) {
  const recent = shown.slice(k - 3, k).map((s) => textToIndex(s.text));
  assert.ok(!recent.includes(textToIndex(shown[k].text)));
}
console.log('PASS 깨진 저장값 폴백 — 12회 정상');

// ── 4) localStorage 접근 실패(사생활 보호 모드 등) — 메모리 배열 폴백
Object.defineProperty(window, 'localStorage', {
  configurable: true,
  get() {
    throw new Error('SecurityError: localStorage blocked');
  },
});
shown = [];
loadPaco();
for (let k = 0; k < N; k++) clickPhoto();
const idx2 = shown.map((s) => textToIndex(s.text));
for (let k = 0; k < N; k++) {
  const recent = idx2.slice(Math.max(0, k - 3), k);
  assert.ok(!recent.includes(idx2[k]), `저장소 차단 ${k + 1}번째(${idx2[k]})가 직전 3건 ${JSON.stringify(recent)}과 겹침`);
}
console.log('PASS localStorage 차단 — 30회 연속 클릭 직전 3건 겹침 0');

// ── 5) 대화가 실제로 열리지 않으면(NpcDialogue.show=false) 최근 기록을 남기지 않는다
Object.defineProperty(window, 'localStorage', { value: fakeStorage, configurable: true, writable: true });
store.clear();
shown = [];
loadPaco();
clickPhoto();
const before = JSON.parse(store.get(KEY));
showResult = false;
for (let k = 0; k < 5; k++) clickPhoto();
assert.deepEqual(JSON.parse(store.get(KEY)), before, '열리지 않은 클릭은 기록 없음');
showResult = true;
clickPhoto();
const after = JSON.parse(store.get(KEY));
assert.equal(after.length, 2);
assert.notEqual(after[1], before[0], '열리지 않은 클릭의 인덱스가 기록에 섞이지 않음');
console.log('PASS 닫힌 대화는 최근 기록 없음');

console.log('PASS PacoPhotoDedup');
