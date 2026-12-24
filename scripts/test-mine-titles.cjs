/* ⛏️ 광산 칭호 4종 — 정의 · 해금 판정 · 아이콘 · 서버 화이트리스트 · EN 번역 검증
   실행: node scripts/test-mine-titles.cjs
   · 클라이언트: js/cloud.js (TITLES · progressOf · ctx) · js/hidden-titles.js · js/mine-link.js · js/mine.js
   · 서버: supabase/migrations/2026-12-23_mine_titles_4.sql (title_badge · _p0_hidden_title_ids)
   · 아이콘: assets/titles/mine_*.png (256×256 RGBA) */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const srcCloud = read('js/cloud.js');
const srcHidden = read('js/hidden-titles.js');
const srcMine = read('js/mine.js');
const srcLink = read('js/mine-link.js');
const srcSql = read('supabase/migrations/2026-12-23_mine_titles_4.sql');
const srcI18n = read('js/i18n-en.js');
const srcIndex = read('index.html');

/* ── 1) 4종 정의 (id · 이름 · 조건 · 아이콘 · 등급) ── */
const expect = [
  { id: 'mine_first_shovel',   name: '반짝이는 첫 삽',     cond: '광산 최고 깊이 50m 달성',  goal: 50,  rarity: 'uncommon',  badge: '⛏️ 반짝이는 첫 삽',     en: 'Shiny First Dig' },
  { id: 'mine_starlit_vein',   name: '별빛 광맥의 주인',   cond: '광산 최고 깊이 200m 달성', goal: 200, rarity: 'rare',      badge: '✨ 별빛 광맥의 주인',   en: 'Master of Starlit Veins' },
  { id: 'mine_guardian_angel', name: '무사히 돌아오길',    cond: '광산 최고 깊이 350m 달성', goal: 350, rarity: 'legendary', badge: '👼 무사히 돌아오길',    en: 'Safe Return' },
];
expect.forEach(t => {
  ok(srcCloud.includes("id:'" + t.id + "'") && srcCloud.includes("name:'" + t.name + "'") && srcCloud.includes("cond:'" + t.cond + "'"), 'cloud.js 정의 ' + t.id);
  ok(srcCloud.includes("metric:'mineBest', goal:" + t.goal + ", unit:'m'"), t.id + ' goal ' + t.goal + 'm');
  ok(srcSql.includes("when '" + t.id + "'") && srcSql.includes("'" + t.badge + "'"), 'SQL title_badge ' + t.id);
  ok(srcI18n.includes('"' + t.name + '": "' + t.en + '"'), 'EN 이름 ' + t.id);
  ok(srcI18n.includes('"' + t.cond + '": "Reach a max mine depth of ' + t.goal + 'm"'), 'EN 조건 ' + t.id);
});
/* 히든 — 무지개 원석 사냥꾼 */
ok(srcHidden.includes("['mine_rainbow_hunter', '무지개 원석 사냥꾼', '한 판에 무지개 원석 10개 획득'"), 'hidden-titles.js 정의');
ok(srcSql.includes("when 'mine_rainbow_hunter'") && srcSql.includes("'🌈 무지개 원석 사냥꾼'"), 'SQL title_badge 히든');
ok(/_p0_hidden_title_ids[\s\S]*'hidden_starter_room','mine_rainbow_hunter'/.test(srcSql), 'SQL _p0_hidden_title_ids 에 히든 id 추가');
ok(srcI18n.includes('"무지개 원석 사냥꾼": "Rainbow Ore Hunter"'), 'EN 히든 이름');
ok(srcI18n.includes('"한 판에 무지개 원석 10개 획득": "Collect 10 Rainbow Ores in one run"'), 'EN 히든 조건');
ok(srcHidden.includes('unlock(12, !!(profile.mine && (Number(profile.mine.bestRunRainbow) || 0) >= 10))'), 'hidden check — 한 판 10개 판정');
ok(srcMine.includes('b.bestRunRainbow = Math.max(Number(b.bestRunRainbow) || 0, S.rare)'), 'mine.js settled — 한 판 최고 무지개 기록');
ok(srcLink.includes("'bestRunRainbow'") && srcLink.includes('bestRunRainbow: m.bestRunRainbow || 0'), 'mine-link.js read/write 최고 기록');
/* SQL 은 기존 12종 히든 id 를 그대로 유지(누락 0) */
['hidden_retry','hidden_lucky_day','hidden_hamsters','hidden_owl','hidden_hoarder','hidden_potatoes',
 'hidden_broke','hidden_cats','hidden_one_more','hidden_duplicates','hidden_first_secret','hidden_starter_room']
  .forEach(id => ok(srcSql.includes("'" + id + "'"), 'SQL 기존 히든 id 보존 ' + id));

/* ── 2) 아이콘 — 256×256 RGBA PNG · 캐시버스터 ── */
['mine_first_shovel.png', 'mine_rainbow_hunter.png', 'mine_starlit_vein.png', 'mine_guardian_angel.png'].forEach(f => {
  const p = path.join(ROOT, 'assets/titles', f);
  ok(fs.existsSync(p), '아이콘 존재 ' + f);
  const buf = fs.readFileSync(p);
  ok(buf.slice(1, 4).toString() === 'PNG', f + ' PNG 시그니처');
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20), colorType = buf[25];
  ok(w === 256 && h === 256, f + ' 256×256 (' + w + '×' + h + ')');
  ok(colorType === 6, f + ' RGBA(6) (' + colorType + ')');
  ok(buf.length > 20000 && buf.length < 400000, f + ' 크기 적정 (' + buf.length + 'B)');
});
ok(/TITLE_ICON_VER = '20261223MineTitles'/.test(srcCloud), 'TITLE_ICON_VER 갱신');
/* 2026-12-23 MineAcc12 · MineScoreGuide1 · 2026-12-24 PresetOreEx1 에서 cloud.js · mine.js · mine-link.js · i18n-en.js 는 더 새 버스터로 갱신됨 */
const MINE_TITLE_BUSTER = { 'cloud.js': 'MineScoreGuide1', 'hidden-titles.js': 'MineTitles1', 'mine-link.js': 'PresetOreEx1', 'mine.js': 'MineScoreGuide1', 'i18n-en.js': 'PresetOreEx1' };
Object.keys(MINE_TITLE_BUSTER).forEach(f => {
  ok(new RegExp('js/' + f.replace('.', '\\.') + '\\?v=' + MINE_TITLE_BUSTER[f]).test(srcIndex), 'index.html 캐시버스터 ' + f);
});
ok(!/cloud\.js\?v=LevelRank1/.test(srcIndex) && !/mine\.js\?v=LevelMineScore1/.test(srcIndex), '캐시버스터 후퇴 없음');

/* ── 3) 런타임 — cloud.js TITLES / progressOf / ctx ── */
const mem = {};
global.window = global;
global.window.addEventListener = () => {};
global.window.removeEventListener = () => {};
global.location = { search: '', href: 'http://localhost/', hostname: 'localhost' };
global.window.ClawTown = {
  storage: {
    get: (k, d) => (k in mem) ? mem[k] : d,
    set: (k, v) => { mem[k] = v; return true; },
    del: k => { delete mem[k]; },
    keys: () => Object.keys(mem)
  },
  game: { state: { coins: 0, coinsSpent: 0, got: {}, found: {}, mine: { best: 0 } } }
};
global.window.CLAW_SUPABASE = {};
global.window.ClawWishData = { titles: [] };
global.window.ClawAquarium = { title: [] };
global.window.ClawCollections = { machines: [] };
global.document = { readyState: 'loading', addEventListener: () => {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
require('../js/hidden-titles.js');
require('../js/cloud.js');
const C = window.ClawCloud;
const H = window.ClawHiddenTitles;

expect.forEach(t => {
  const ti = C.titleById(t.id);
  ok(ti && ti.name === t.name && ti.goal === t.goal && ti.rarity === t.rarity && ti.category === 'activity', t.id + ' 로드');
  ok(ti.metric === 'mineBest' && ti.unit === 'm' && ti.icon === t.id + '.png', t.id + ' metric/icon');
  ok(typeof ti.desc === 'string' && ti.desc.length > 10, t.id + ' 설명');
  ok(srcI18n.includes('"' + ti.desc + '": '), t.id + ' EN 설명');
});
const hid = C.titleById('mine_rainbow_hunter');
ok(hid && hid.name === '무지개 원석 사냥꾼' && hid.category === 'hidden' && hid.rarity === 'hidden', '히든 칭호 로드');
ok(H.titles.length === 13 && H.titles[12].id === 'mine_rainbow_hunter' && H.titles[12].icon === 'mine_rainbow_hunter.png', '히든 목록 끝(13번째) · index 12');
ok(typeof hid.desc === 'string' && hid.desc.length > 10 && srcI18n.includes('"' + hid.desc + '": '), '히든 설명 + EN');
ok(C.titles.filter(x => x.id === 'mine_rainbow_hunter').length === 1, '히든 중복 정의 없음');

/* 최고 깊이 50/200/350m 경계 — 기존 유저 소급 포함 */
function depthCase(best) { mem.profile = { mine: { best } }; return C.ctx().mineBest; }
const depthDone = (id, best) => { mem.profile = { mine: { best } }; return C.progressOf(C.titleById(id)).done; };
ok(depthCase(0) === 0 && depthCase(undefined) === 0 && depthCase(322) === 322, 'ctx().mineBest');
ok(depthDone('mine_first_shovel', 49) === false && depthDone('mine_first_shovel', 50) === true, '50m 경계');
ok(depthDone('mine_starlit_vein', 199) === false && depthDone('mine_starlit_vein', 200) === true, '200m 경계');
ok(depthDone('mine_guardian_angel', 349) === false && depthDone('mine_guardian_angel', 350) === true, '350m 경계');
/* 기존 유저 소급 — 서버 기록(래츠 1000m · 햇빛 322m · 팡치 178m) */
ok(depthDone('mine_first_shovel', 1000) && depthDone('mine_starlit_vein', 1000) && depthDone('mine_guardian_angel', 1000), '1000m = 3종 모두 소급 해금');
ok(depthDone('mine_first_shovel', 322) && depthDone('mine_starlit_vein', 322) && !depthDone('mine_guardian_angel', 322), '322m = 50·200m 해금, 350m 잠김');
ok(depthDone('mine_first_shovel', 178) && !depthDone('mine_starlit_vein', 178) && !depthDone('mine_guardian_angel', 178), '178m = 50m 해금만');
mem.profile = { mine: { best: 242 } };
let pr = C.progressOf(C.titleById('mine_starlit_vein'));
ok(pr.done && pr.pct === 100 && pr.text === '200 / 200m', '진행도 표시 200 / 200m');
mem.profile = { mine: { best: 35 } };
pr = C.progressOf(C.titleById('mine_first_shovel'));
ok(!pr.done && pr.pct === 70 && pr.text === '35 / 50m', '진행도 표시 35 / 50m (70%)');

/* 히든 — 잠김/해금 표시 */
mem.profile = { hiddenTitles: { unlocked: {} } };
ok(C.progressOf(hid).done === false && C.unlocked('mine_rainbow_hunter') === false, '히든 잠김');
mem.profile = { hiddenTitles: { unlocked: { mine_rainbow_hunter: true } } };
ok(C.progressOf(hid).done === true && C.unlocked('mine_rainbow_hunter') === true, '히든 해금');

/* ── 4) 히든 해금 판정 — 한 판 무지개 원석 10개 ── */
const base = () => ({ coins: 5, coinsSpent: 0, got: {}, hiddenTitles: null, mine: { bestRunRainbow: 9 } });
let p = base();
ok(H.check(p, null, {}, false) === false && !p.hiddenTitles.unlocked.mine_rainbow_hunter, '9개는 잠김');
p.mine.bestRunRainbow = 10;
ok(H.check(p, null, {}, false) === true && p.hiddenTitles.unlocked.mine_rainbow_hunter === true, '10개에서 해금');
ok(H.check(p, null, {}, false) === false, '같은 기록으로 다시 알리지 않음');
p = base(); p.mine.bestRunRainbow = 14;
ok(H.check(p, null, {}, false) === true && p.hiddenTitles.unlocked.mine_rainbow_hunter === true, '14개도 해금');
p = base(); p.mine = undefined;
ok(H.check(p, null, {}, false) === false, 'mine 기록 없는 세이브는 잠김');
/* 다른 히든 칭호 판정은 그대로 (index 12 추가로 index 0~11 이 밀리지 않는다) */
p = base(); p.hiddenTitles = { unlocked: {}, nights: {}, resultStreak: -10, jobStreak: 0, lastDoll: '', repeatDolls: 0, pullDay: -1, dailyPulls: 0 };
ok(H.check(p, null, {}, false) === true && p.hiddenTitles.unlocked.hidden_retry === true && !p.hiddenTitles.unlocked.mine_rainbow_hunter, '기존 히든 index 유지');

/* ── 5) MineLink — bestRunRainbow 저장·최댓값 유지 ── */
global.document.dispatchEvent = () => {};
global.window.WorkshopCore = { inventory: () => ({ stock: {} }) };
global.window.ClawCloud = { saveSoon: () => {} };
const gameState = { coins: 100, got: {}, hiddenTitles: null,
  mine: { ore: 0, rainbow: 0, best: 0, relic: 0, items: [], sets: [null, null, null], next: 1 },
  workshop: { revision: 0, stock: {} } };
window.ClawTown.game = { state: gameState, writeProfile: () => true, earnCoins: amt => { gameState.coins += amt; } };
require('../js/mine-link.js');
const L = window.MineLink;
ok(L.read().bestRunRainbow === 0, '초기 bestRunRainbow 0');
let bag = L.read(); const baseline = bag.stock.slice();
bag.best = 120; bag.bestRunRainbow = 10; bag.stock[3] += 5; bag.stock[4] += 10;
ok(L.write(bag, baseline) === true, 'MineLink.write 성공');
ok(gameState.mine.best === 120 && gameState.mine.bestRunRainbow === 10, 'best · bestRunRainbow 저장');
let bag2 = L.read(); bag2.bestRunRainbow = 4;
ok(L.write(bag2, L.read().stock.slice()) === true && gameState.mine.bestRunRainbow === 10, '낮은 기록은 최고치를 덮지 않음');
bag2 = L.read(); bag2.bestRunRainbow = 12;
ok(L.write(bag2, L.read().stock.slice()) === true && gameState.mine.bestRunRainbow === 12, '높은 기록 갱신');
/* 저장 직후 히든 판정(게임 saveProfile 의 checkHidden 경로와 같은 순서) */
gameState.mine.bestRunRainbow = 10;
ok(H.check(gameState, null, {}, false) === true && gameState.hiddenTitles.unlocked.mine_rainbow_hunter === true, '저장 뒤 히든 해금');
/* mine() 정리 — 잘못된 값 방어 */
gameState.mine.bestRunRainbow = -3;
ok(L.mine().bestRunRainbow === 0, '음수 → 0 정리');
gameState.mine.bestRunRainbow = 'x';
ok(L.mine().bestRunRainbow === 0, '문자 → 0 정리');

/* ── 6) i18n-en.js 문법·키 확인 ── */
global.window.I18N_EN = undefined;
require('../js/i18n-en.js');
const flat = {};
(function walk(o){ Object.keys(o || {}).forEach(k => { if (k === 'meta') return; const v = o[k]; if (typeof v === 'string') flat[k] = v; else if (v && typeof v === 'object') walk(v); }); })(window.I18N_EN);
expect.forEach(t => ok(flat[t.name] === t.en, 'i18n-en 실제 로드 ' + t.name));
ok(flat['무지개 원석 사냥꾼'] === 'Rainbow Ore Hunter' && flat['한 판에 무지개 원석 10개 획득'] === 'Collect 10 Rainbow Ores in one run', 'i18n-en 히든');
expect.forEach(t => {
  const ti = C.titleById(t.id);
  ok(typeof flat[ti.desc] === 'string' && /[A-Za-z]/.test(flat[ti.desc]), 'i18n-en 설명 번역 로드 ' + t.id);
});
ok(typeof flat[C.titleById('mine_rainbow_hunter').desc] === 'string', 'i18n-en 히든 설명 로드');

console.log('PASS ' + n + ' checks');
