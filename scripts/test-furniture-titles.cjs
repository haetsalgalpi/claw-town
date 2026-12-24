/* 🏠 가구 세트 칭호 2종 — 정의 · 해금 판정 · 시즌 숨김 · 아이콘 · 서버 화이트리스트 · EN 번역 검증
   실행: node scripts/test-furniture-titles.cjs
   · 클라이언트: js/cloud.js (TITLES · progressOf · titleSeasonHidden) · js/myroom-data.js
   · 서버: supabase/migrations/2026-12-24_furniture_titles_starlit_antique.sql (title_badge)
   · 아이콘: assets/titles/title_starlit_cottage_master.png · title_antique_shop_master.png (256×256 RGBA) */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const srcCloud = read('js/cloud.js');
const srcSql = read('supabase/migrations/2026-12-24_furniture_titles_starlit_antique.sql');
const srcI18n = read('js/i18n-en.js');
const srcIndex = read('index.html');

const expect = [
  { id: 'starlit_cottage_master', name: '별을 담는 오두막지기', cond: '별빛 오두막 12종 완성', themeId: 'starlit_cottage',
    emoji: '🌠', icon: 'title_starlit_cottage_master.png', badge: '🌠 별을 담는 오두막지기',
    en: 'Starlit Cottage Keeper', enCond: 'Collect all 12 Starlit Cottage items', season: null },
  { id: 'antique_shop_master', name: '시간을 파는 가게 주인', cond: '골동품 가게 12종 완성', themeId: 'antique_shop',
    emoji: '🕰️', icon: 'title_antique_shop_master.png', badge: '🕰️ 시간을 파는 가게 주인',
    en: 'Keeper of the Time Shop', enCond: 'Collect all 12 Antique Shop items', season: '2027-01-01T00:00:00+09:00' },
];

/* ── 1) 정의 (id · 이름 · 조건 · 아이콘 · 등급) ── */
expect.forEach(t => {
  ok(srcCloud.includes("id:'" + t.id + "'") && srcCloud.includes("name:'" + t.name + "'") &&
     srcCloud.includes("cond:'" + t.cond + "'"), 'cloud.js 정의 ' + t.id);
  ok(srcCloud.includes("themeId:'" + t.themeId + "'") && srcCloud.includes("icon:'" + t.icon + "'"), t.id + ' themeId/icon');
  ok(srcSql.includes("when '" + t.id + "'") && srcSql.includes("'" + t.badge + "'"), 'SQL title_badge ' + t.id);
  ok(srcI18n.includes('"' + t.name + '": "' + t.en + '"'), 'EN 이름 ' + t.id);
  ok(srcI18n.includes('"' + t.cond + '": "' + t.enCond + '"'), 'EN 조건 ' + t.id);
});
ok(srcSql.includes("when 'starlit_cottage_master' then '🌠 별을 담는 오두막지기'"), 'SQL 오두막 케이스');
ok(srcSql.includes("when 'antique_shop_master'    then '🕰️ 시간을 파는 가게 주인'"), 'SQL 골동품 케이스');
/* 기존 칭호 케이스 보존(대표 + 레벨·광산 신규 포함) */
['acorn_cottage_master','pearl_palace_master','colorful_atelier_master','myroom_strawberry','flower_magician',
 'level_10','level_30','level_40','level_50','mine_first_shovel','mine_rainbow_hunter','mine_starlit_vein',
 'mine_guardian_angel','aquarium_master','hidden_retry'].forEach(id =>
  ok(srcSql.includes("when '" + id + "'"), 'SQL 기존 id 보존 ' + id));
ok(/when ''[a-z0-9_]+''\s+then/.test(srcSql) === false, 'SQL 이중 따옴표 없음');
{
  const labels = (srcSql.match(/when '[a-z0-9_]+'\s+then/g) || []).length;
  ok(labels === 76, 'SQL title_badge 라벨 76개 (기존 74 + 신규 2) — ' + labels);
}

/* ── 2) 아이콘 — 256×256 RGBA PNG · 캐시버스터 ── */
expect.forEach(t => {
  const p = path.join(ROOT, 'assets/titles', t.icon);
  ok(fs.existsSync(p), '아이콘 존재 ' + t.icon);
  const buf = fs.readFileSync(p);
  ok(buf.slice(1, 4).toString() === 'PNG', t.icon + ' PNG 시그니처');
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20), colorType = buf[25];
  ok(w === 256 && h === 256, t.icon + ' 256×256 (' + w + '×' + h + ')');
  ok(colorType === 6, t.icon + ' RGBA(6) (' + colorType + ')');
  ok(buf.length > 20000 && buf.length < 400000, t.icon + ' 크기 적정 (' + buf.length + 'B)');
});
ok(/TITLE_ICON_VER = '20261224MoonCloudFix'/.test(srcCloud), 'TITLE_ICON_VER 갱신');
/* 2026-12-24 CitrineMat1 — i18n-en.js 가 황수정 귀걸이 재료 판매 보너스·용어 통일로 더 새 버스터로 갱신됨 */
const BUSTER = { 'cloud.js': 'MoonlightFix1', 'i18n-en.js': 'CitrineMat1', 'myroom-data.js': 'A3Antique2' };
Object.keys(BUSTER).forEach(f => {
  ok(new RegExp('js/' + f.replace('.', '\\.') + '\\?v=' + BUSTER[f]).test(srcIndex), 'index.html 캐시버스터 ' + f);
});
ok(!/cloud\.js\?v=MineScoreGuide1/.test(srcIndex) && !/i18n-en\.js\?v=PresetOreEx1/.test(srcIndex), '캐시버스터 후퇴 없음');

/* ── 3) 런타임 — myroom-data.js + cloud.js TITLES / progressOf / titleSeasonHidden ── */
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
  game: { state: { coins: 0, coinsSpent: 0, got: {}, found: {} } }
};
global.window.CLAW_SUPABASE = {};
global.window.ClawWishData = { titles: [], furniture: [] };
global.window.ClawAquarium = { title: [] };
global.window.ClawCollections = { machines: [] };
global.document = { readyState: 'loading', addEventListener: () => {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
require('../js/myroom-data.js');
require('../js/hidden-titles.js');
require('../js/cloud.js');
const C = window.ClawCloud;
const D = window.MyRoomData;

expect.forEach(t => {
  const ti = C.titleById(t.id);
  ok(ti && ti.name === t.name && ti.cond === t.cond && ti.rarity === 'legendary' &&
     ti.category === 'myroom' && ti.themeId === t.themeId && ti.icon === t.icon, t.id + ' 로드');
  ok(ti.emoji === t.emoji && typeof ti.desc === 'string' && ti.desc.length > 20, t.id + ' 이모지·설명');
  ok(srcI18n.includes('"' + ti.desc + '": '), t.id + ' EN 설명');
  if (t.season) ok(ti.season && ti.season.start === t.season && ti.season.end === '2027-03-01T00:00:00+09:00', t.id + ' 시즌 기간');
  else ok(!ti.season, t.id + ' 시즌 없음(상시)');
});
/* 테마별 아이템 — 각 12종 + 13번째 방 효과 1종 */
const items = id => D.ROOM_ITEMS.filter(it => it.theme === id && it.kind !== 'fx').map(it => it.id);
const fx = id => D.ROOM_ITEMS.filter(it => it.theme === id && it.kind === 'fx').map(it => it.id);
const starlit = items('starlit_cottage'), starlitFx = fx('starlit_cottage');
const antique = items('antique_shop'), antiqueFx = fx('antique_shop');
ok(starlit.length === 12 && starlitFx.length === 1, '별빛 오두막 12종 + 방 효과 1종 (' + starlit.length + '+' + starlitFx.length + ')');
ok(antique.length === 12 && antiqueFx.length === 1, '골동품 가게 12종 + 방 효과 1종 (' + antique.length + '+' + antiqueFx.length + ')');

function owned(list) {
  const o = {};
  list.forEach(id => { o[id] = true; });
  return o;
}
function setOwned(list) {
  mem.myroom = { owned: owned(list) };
}

/* 별빛 오두막 — 11종 잠김 / 12종 해금 / 방 효과만 더해도 12종 기준 유지 */
setOwned(starlit.slice(0, 11));
let ti = C.titleById('starlit_cottage_master');
let pr = C.progressOf(ti);
ok(!pr.done && pr.text === '11 / 12종' && pr.pct === 92 && C.unlocked('starlit_cottage_master') === false, '오두막 11종 잠김 (11/12종 92%)');
setOwned(starlit.slice(0, 11).concat(starlitFx));
pr = C.progressOf(ti);
ok(!pr.done && pr.text === '11 / 12종', '오두막 11종+방효과 = 여전히 잠김 (방 효과는 12종에서 제외)');
setOwned(starlit);
pr = C.progressOf(ti);
ok(pr.done && pr.text === '12 / 12종' && pr.pct === 100 && C.unlocked('starlit_cottage_master') === true, '오두막 12종 해금 (12/12종 100%)');
setOwned(starlit.concat(starlitFx));
pr = C.progressOf(ti);
ok(pr.done && pr.text === '12 / 12종', '오두막 12종+방효과 = 해금 유지 (목표 12종)');
ok(C.ctx().themeDone === 1, '오두막 완성 → themeDone 1');

/* 골동품 가게 — 11종 잠김 / 12종 해금 */
setOwned(antique.slice(0, 11));
ti = C.titleById('antique_shop_master');
pr = C.progressOf(ti);
ok(!pr.done && pr.text === '11 / 12종' && pr.pct === 92 && C.unlocked('antique_shop_master') === false, '골동품 11종 잠김');
setOwned(antique);
pr = C.progressOf(ti);
ok(pr.done && pr.text === '12 / 12종' && pr.pct === 100 && C.unlocked('antique_shop_master') === true, '골동품 12종 해금');

/* 기존 테마 완성 칭호 회귀 — 도토리 오두막 12종 */
const acorn = items('acorn_cottage');
setOwned(acorn.slice(0, 11));
ok(C.unlocked('acorn_cottage_master') === false, '도토리 11종 잠김');
setOwned(acorn);
ok(C.unlocked('acorn_cottage_master') === true, '도토리 12종 해금');
/* 아직 테마가 없는 칭호(마법학교 기숙사)는 0 / 12 */
ok(C.progressOf(C.titleById('myroom_magic_dorm')).done === false, '미출시 테마 칭호 잠김 유지');

/* ── 4) 시즌 숨김 — 골동품 가게는 2027-01-01 전까지 일반 유저에게 숨김, 클로타운 시장만 미리보기 ── */
const realNow = Date.now;
const before = Date.parse('2026-12-24T10:59:00+09:00');
const atOpen = Date.parse('2027-01-01T00:00:00+09:00');
const after = Date.parse('2027-01-02T00:00:00+09:00');
const ant = C.titleById('antique_shop_master');
const sta = C.titleById('starlit_cottage_master');
Date.now = () => before;
ok(C.titleSeasonHidden(ant) === true, '골동품 — 오픈 전 일반 유저 숨김');
ok(C.titleSeasonHidden(sta) === false, '별빛 오두막 — 상시라 숨김 없음');
Date.now = () => atOpen;
ok(C.titleSeasonHidden(ant) === false, '골동품 — 2027-01-01 00:00 정각부터 표시');
Date.now = () => after;
ok(C.titleSeasonHidden(ant) === false, '골동품 — 오픈 후 표시');
Date.now = realNow;
/* 시장 계정 미리보기 — account 저장소에 시장 닉네임이 있으면 오픈 전에도 보인다 */
mem.account = { id: 'mayor', token: 'tok-0123456789abcdef', nickname: '클로타운 시장' };
delete require.cache[require.resolve('../js/cloud.js')];
Date.now = () => before;
require('../js/cloud.js');
const C2 = window.ClawCloud;
ok(C2.isMayor() === true, '시장 계정 판별');
ok(C2.titleSeasonHidden(C2.titleById('antique_shop_master')) === false, '골동품 — 시장 계정은 오픈 전 미리보기');
ok(C2.titleSeasonHidden(C2.titleById('starlit_cottage_master')) === false, '별빛 오두막 — 시장도 상시 표시');
Date.now = realNow;

/* ── 5) i18n-en.js 문법·키 확인 ── */
global.window.I18N_EN = undefined;
require('../js/i18n-en.js');
const flat = {};
(function walk(o){ Object.keys(o || {}).forEach(k => { if (k === 'meta') return; const v = o[k]; if (typeof v === 'string') flat[k] = v; else if (v && typeof v === 'object') walk(v); }); })(window.I18N_EN);
expect.forEach(t => {
  ok(flat[t.name] === t.en, 'i18n-en 실제 로드 ' + t.name);
  ok(flat[t.cond] === t.enCond, 'i18n-en 실제 로드 ' + t.cond);
  const d = srcCloud.includes(t.id) && (function(){ try { return C.titleById(t.id).desc; } catch(e){ return ''; } })();
  ok(typeof flat[d] === 'string' && /[A-Za-z]/.test(flat[d]), 'i18n-en 설명 번역 로드 ' + t.id);
});

console.log('PASS ' + n + ' checks');
