/* 💥 파괴의 화신 0~5각 폭파 범위 개편 검증 (2027-01-02 DemolAw1)
   실행: node scripts/test-mine-demolition-3x3.cjs
   · 0각 십자 +(5칸) / 3×3 / 5×3 / 5×5 / 7×5 / 7×7 · 대성공 3×3 / 5×3 / 5×5 / 7×5 / 7×7 / 7×8
   · w=7 은 보드 가로 전체(0~6열) · h=8(7×8)은 중심 줄에서 위 3줄·아래 4줄 · 행 0 미만 제외
   · 각성 gem 보정 없음 · 성급 보정 STAR_BONUS[0].gem [0,0,1,2] 유지 · 성공 에너지 +2
   · 한·영 statText / gradeFx 가 모든 각성에서 정확한 모양을 표기
   · 십자·사각형 모두 못 부수는 바위(17)·열쇠 없는 잠긴 상자(20) 유지 · 간접 회복 절반
   · 균열(t===5)·신출귀몰(mode 4) 기존 floor 동작 유지 · 문서/캐시버스터/i18n 확인 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* ---------- 아주 작은 DOM 스텁 — mine.js 가 Node 에서 로드·이동할 만큼만 ---------- */
function fakeEl(){
  const set = new Set();
  return {
    style: { setProperty(){}, width: '', height: '', left: '', top: '' },
    dataset: {}, textContent: '', innerHTML: '', hidden: false, max: 0, value: 0,
    childElementCount: 0, open: false, offsetWidth: 0, clientWidth: 0, clientHeight: 0,
    classList: {
      add(...c){ c.forEach(x => set.add(x)); },
      remove(...c){ c.forEach(x => set.delete(x)); },
      toggle(c, on){ if(on === undefined) on = !set.has(c); if(on) set.add(c); else set.delete(c); return on; },
      contains(c){ return set.has(c); }
    },
    querySelector(){ return null; }, querySelectorAll(){ return []; },
    getBoundingClientRect(){ return { left: 0, top: 0, width: 0, height: 0 }; },
    appendChild(){}, removeChild(){}, addEventListener(){}, removeEventListener(){},
    setAttribute(){}, removeAttribute(){}, focus(){}, showModal(){}, close(){}
  };
}
const els = new Map();
const getEl = id => { if(!els.has(id)) els.set(id, fakeEl()); return els.get(id); };
const ls = {};
global.window = global;
global.document = {
  readyState: 'complete',
  getElementById: getEl,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener(){}, removeEventListener(){}, createElement: () => fakeEl(),
  body: fakeEl(), documentElement: fakeEl()
};
global.localStorage = {
  getItem: k => (Object.prototype.hasOwnProperty.call(ls, k) ? ls[k] : null),
  setItem: (k, v) => { ls[k] = String(v); },
  removeItem: k => { delete ls[k]; }
};
global.addEventListener = () => {};
global.matchMedia = () => ({ matches: false });
global.ClawTown = {
  game: {
    state: { got: {}, coins: 0 },
    writeProfile(){}, sfx(){}, toast(){},
    dollById(){ return null; }
  }
};
global.ClawCloud = null;
let AW_LVL = 0, STAR_NOW = 1;
global.DollAwaken = { levelOf: () => AW_LVL };
global.MineLink = { read: () => ({ items: [], sets: [null, null, null], best: 0, party: [] }), mine: () => ({}), save: () => {} };

require('../js/mine-data.js');
const D = global.MineData;
ok(!!D && Array.isArray(D.TILES) && D.TILES.length === 22, 'mine-data 로드');

/* mine.js 내부 move/collect/S 를 검증용으로 노출 (제품 코드는 한 줄도 바꾸지 않고 eval 직전에만 주입) */
let src = read('js/mine.js');
const anchor = '  window.MineScreen = {';
ok(src.includes(anchor), 'mine.js MineScreen 앵커 존재');
ok(src.includes('var floor = (mode === 4 || mode === 5) ? b : S.y;'), 'floor 식 — 파괴의 화신은 blastCells 로 분리');
ok(src.includes('function blastCells(a, b, p, great){'), 'blastCells 함수 존재');
src = src.replace(anchor, '  window.__MineTest = { move: move, row: row, S: S, price: price, target: target };\n' + anchor);
vm.runInThisContext(src, { filename: 'js/mine.js' });
const T = global.__MineTest;
ok(!!T && typeof T.move === 'function' && !!T.S && typeof T.row === 'function', 'mine.js 로드 + __MineTest 노출');
const S = T.S;

const W = 7, H = 30;
function setAwake(lvl, stars){ AW_LVL = lvl; STAR_NOW = stars || 1; }
function setDollStars(v){
  global.ClawTown.game.dollById = () => ({ stars: v });
}
function fresh(x, y, over){
  S.seed = 20261225; S.practice = true; S.over = false; S.settling = false; S.waiting = false;
  S.x = x; S.y = y; S.deep = y; S.energy = 20; S.cap = 30; S.steps = 0; S.loot = 0; S.rare = 0; S.relic = 0;
  S.team = [0, 1, 2]; S.active = ['d0', 'd1', 'd2']; S.bonus = []; S.furn = { start:0, ore:0, rainbow:0, relic:0 };
  S.perks = [0,0,0,0,0,0,0,0,0]; S.charge = new Array(12).fill(99); S.gate = 9999; S.limit = 18; S.shield = 0; S.lives = 0;
  S.discount = new Set(); S.discCut = new Map(); S.trail = {}; S.keys = 0; S.web = false; S.lavaTurn = 1;
  S.record = 0; S.historyList = []; S.pCut = {}; S.grade = 'normal'; S.jumpFree = false; S.colGemFree = false; S.backBonus = 0;
  S.armed = false; S.used = false; S.grid = new Map();
  for(let j = 0; j < H; j++) S.grid.set(j, new Array(W).fill(0));
  if(over) Object.assign(S, over);
  S.grid.get(S.y)[S.x] = 6;          /* 서 있는 칸은 이미 캔 빈칸 */
}
const setTile = (i, j, t) => { S.grid.get(j)[i] = t; };
const getTile = (i, j) => S.grid.get(j)[i];
function emptySet(){
  const s = new Set();
  for(let j = 0; j < H; j++) for(let i = 0; i < W; i++) if(getTile(i, j) === 6) s.add(i + ',' + j);
  return s;
}
function setKey(i, j){ return i + ',' + j; }
function eqSets(a, b, label){
  const same = a.size === b.size && [...a].every(x => b.has(x));
  if(!same){
    const extra = [...a].filter(x => !b.has(x));
    const miss = [...b].filter(x => !a.has(x));
    assert.fail(label + ' — actual=' + a.size + ' expected=' + b.size + ' extra=' + JSON.stringify(extra) + ' missing=' + JSON.stringify(miss));
  }
  n++;
}
/* 기대 칸 목록 — 제품 코드와 별개로 스펙에서 직접 계산한다 */
function expectedCells(shape, w, h, a, b){
  const out = new Set();
  if(shape === 'cross'){
    [[a,b],[a-1,b],[a+1,b],[a,b-1],[a,b+1]].forEach(([i,j]) => {
      if(i >= 0 && i <= 6 && j >= 0) out.add(setKey(i, j));
    });
    return out;
  }
  const c0 = w >= 7 ? 0 : a - Math.floor(w / 2);
  const c1 = w >= 7 ? 6 : c0 + w - 1;
  const r0 = b - Math.floor((h - 1) / 2);
  const r1 = r0 + h - 1;
  for(let j = Math.max(0, r0); j <= r1; j++)
    for(let i = Math.max(0, c0); i <= Math.min(6, c1); i++) out.add(setKey(i, j));
  return out;
}
const BASE = [['cross', 1, 1], ['rect', 3, 3], ['rect', 5, 3], ['rect', 5, 5], ['rect', 7, 5], ['rect', 7, 7]];
const GREAT = [['rect', 3, 3], ['rect', 5, 3], ['rect', 5, 5], ['rect', 7, 5], ['rect', 7, 7], ['rect', 7, 8]];
const BASE_N = [5, 9, 15, 25, 35, 49];
const GREAT_N = [9, 15, 25, 35, 49, 56];
const BASE_LABEL_KO = ['십자 + (5칸)', '3×3', '5×3', '5×5', '7×5', '7×7'];
const GREAT_LABEL_KO = ['3×3', '5×3', '5×5', '7×5', '7×7', '7×8'];
const BASE_LABEL_EN = ['Cross (5)', '3×3', '5×3', '5×5', '7×5', '7×7'];
const GREAT_LABEL_EN = ['3×3', '5×3', '5×5', '7×5', '7×7', '7×8'];

/* ── 0) 데이터 · 문구 ── */
{
  ok(D.TALENTS[0].name === '파괴의 화신', '재능 0 이름 유지');
  ok(D.TALENTS[0].desc === '선택한 칸 주변을 무료 채굴', '재능 0 desc 갱신 — ' + D.TALENTS[0].desc);
  const p0 = D.AW.PARAM[0];
  ok(JSON.stringify(p0.shape) === JSON.stringify(['cross','rect','rect','rect','rect','rect']), 'AW_PARAM[0].shape');
  ok(JSON.stringify(p0.w) === JSON.stringify([1,3,5,5,7,7]) && JSON.stringify(p0.h) === JSON.stringify([1,3,3,5,5,7]), 'AW_PARAM[0].w/h');
  ok(JSON.stringify(p0.greatShape) === JSON.stringify(['rect','rect','rect','rect','rect','rect']), 'AW_PARAM[0].greatShape');
  ok(JSON.stringify(p0.greatW) === JSON.stringify([3,5,5,7,7,7]) && JSON.stringify(p0.greatH) === JSON.stringify([3,3,5,5,7,8]), 'AW_PARAM[0].greatW/greatH');
  ok(JSON.stringify(p0.gem) === JSON.stringify([0,0,0,0,0,0]), 'AW_PARAM[0].gem — 각성 원석 보정 없음');
  ok(!('radius' in p0), 'AW_PARAM[0] 에 옛 radius 없음');
  ok(JSON.stringify(D.AW.STAR_BONUS[0].gem) === JSON.stringify([0,0,1,2]), 'STAR_BONUS[0].gem 유지 [0,0,1,2]');
  ok(JSON.stringify(D.AW.CHARGE_CUT) === JSON.stringify([0,0,2,2,3,3]), 'AW_CHARGE_CUT 유지 [0,0,2,2,3,3]');
  for(let L = 0; L < 6; L++){
    const v = D.talentParams(0, L, 1);
    ok(v.shape === BASE[L][0] && v.greatShape === GREAT[L][0], 'L' + L + ' talentParams shape');
    ok(v.greatW === GREAT[L][1] && v.greatH === GREAT[L][2], 'L' + L + ' talentParams greatW/H');
    ok(v.gem === 0, 'L' + L + ' 1성 각성 gem 0');
    ok(v.chargeCut === [0,0,2,2,3,3][L], 'L' + L + ' chargeCut ' + v.chargeCut);
    ok(D.talentParams(0, L, 3).gem === 1 && D.talentParams(0, L, 4).gem === 2, 'L' + L + ' 3성 +1 · 4성 +2 성급 gem');
  }
}
{
  /* KO 문구 */
  delete global.I18n;
  for(let L = 0; L < 6; L++){
    ok(D.statText(0, L, 1) === BASE_LABEL_KO[L] + ' 무료 채굴', 'KO statText L' + L + ' — ' + D.statText(0, L, 1));
    const g = D.gradeFx(0, L, 'good', 1);
    ok(g && g.main === BASE_LABEL_KO[L] + ' 무료 채굴' && g.add === '에너지 +2' && g.delta === '⚡ +2', 'KO 성공 L' + L + ' — ' + JSON.stringify(g));
    const gr = D.gradeFx(0, L, 'great', 1);
    ok(gr && gr.main === GREAT_LABEL_KO[L] + ' 대폭파' && gr.add === '범위 확장' && gr.delta === GREAT_LABEL_KO[L] + ' 폭파', 'KO 대성공 L' + L + ' — ' + JSON.stringify(gr));
  }
  ok(D.statText(0, 3, 3) === '5×5 무료 채굴 · 원석 +1', 'KO 3성 원석 +1 — ' + D.statText(0, 3, 3));
  ok(D.statText(0, 5, 4) === '7×7 무료 채굴 · 원석 +2', 'KO 4성 원석 +2 — ' + D.statText(0, 5, 4));
  ok(D.gradeFx(0, 0, 'great', 4).main === '3×3 대폭파 · 원석 +2', 'KO 대성공 4성 gem suffix — ' + D.gradeFx(0, 0, 'great', 4).main);
  ok(D.gradeFx(0, 0, 'good', 4).main === '십자 + (5칸) 무료 채굴 · 원석 +2', 'KO 성공 4성 gem suffix');
  ok(D.gradeFx(0, 0, 'normal', 1) === null, 'normal 판정은 null');
}
{
  /* EN 문구 */
  global.I18n = { getLang: () => 'en' };
  for(let L = 0; L < 6; L++){
    ok(D.statText(0, L, 1) === BASE_LABEL_EN[L] + ' free dig', 'EN statText L' + L + ' — ' + D.statText(0, L, 1));
    const g = D.gradeFx(0, L, 'good', 1);
    ok(g && g.main === BASE_LABEL_EN[L] + ' free dig' && g.add === 'Energy +2' && g.delta === 'Energy +2', 'EN 성공 L' + L + ' — ' + JSON.stringify(g));
    const gr = D.gradeFx(0, L, 'great', 1);
    ok(gr && gr.main === GREAT_LABEL_EN[L] + ' big blast' && gr.add === 'wider range' && gr.delta === GREAT_LABEL_EN[L] + ' blast', 'EN 대성공 L' + L + ' — ' + JSON.stringify(gr));
  }
  ok(D.statText(0, 0, 4) === 'Cross (5) free dig · ore +2', 'EN 4성 gem suffix — ' + D.statText(0, 0, 4));
  delete global.I18n;
  ok(D.statTextEn(0, 5, 1) === '7×7 free dig', 'statTextEn 직접 호출 L5');
  ok(D.statTextEn(0, 0, 1) === 'Cross (5) free dig', 'statTextEn 직접 호출 L0');
}

/* ── 1) 기본 폭파 — 0~5각 옆 이동 · 아래 이동 모두 정확한 모양 ── */
for(let L = 0; L < 6; L++){
  setAwake(L, 1);
  {
    fresh(3, 10, { armed: true });
    T.move(4, 10);                                 /* 옆 이동 → 중심 (4,10) */
    const want = expectedCells(BASE[L][0], BASE[L][1], BASE[L][2], 4, 10);
    want.add(setKey(3, 10));                       /* 시작 빈칸 */
    eqSets(emptySet(), want, 'L' + L + ' 기본 옆 이동');
    ok(emptySet().size === BASE_N[L], 'L' + L + ' 기본 옆 이동 칸 수 = ' + BASE_N[L] + ' — 실제 ' + emptySet().size);
  }
  {
    fresh(3, 10, { armed: true });
    T.move(3, 11);                                 /* 아래 이동 → 중심 (3,11) */
    const want = expectedCells(BASE[L][0], BASE[L][1], BASE[L][2], 3, 11);
    want.add(setKey(3, 10));
    eqSets(emptySet(), want, 'L' + L + ' 기본 아래 이동');
    ok(emptySet().size === BASE_N[L], 'L' + L + ' 기본 아래 이동 칸 수 = ' + BASE_N[L] + ' — 실제 ' + emptySet().size);
  }
}
{
  /* 0각 십자는 대각선을 캐지 않는다 */
  setAwake(0, 1);
  fresh(3, 10, { armed: true });
  T.move(4, 10);                                   /* 중심 (4,10) */
  ok(getTile(4, 10) === 6 && getTile(3, 10) === 6 && getTile(5, 10) === 6 && getTile(4, 9) === 6 && getTile(4, 11) === 6, '0각 십자 5칸 캠');
  ok(getTile(3, 9) === 0 && getTile(5, 9) === 0 && getTile(3, 11) === 0 && getTile(5, 11) === 0, '0각 십자 — 대각선 4칸 그대로');
}

/* ── 2) 대성공(great) 폭파 — 0~5각 옆 · 아래 모두 ── */
for(let L = 0; L < 6; L++){
  setAwake(L, 1);
  {
    fresh(3, 10, { armed: true, grade: 'great' });
    T.move(4, 10);                                 /* 중심 (4,10) */
    const want = expectedCells(GREAT[L][0], GREAT[L][1], GREAT[L][2], 4, 10);
    want.add(setKey(3, 10));
    eqSets(emptySet(), want, 'L' + L + ' 대성공 옆 이동');
    ok(emptySet().size === GREAT_N[L], 'L' + L + ' 대성공 옆 이동 칸 수 = ' + GREAT_N[L] + ' — 실제 ' + emptySet().size);
  }
  {
    fresh(3, 10, { armed: true, grade: 'great' });
    T.move(3, 11);                                 /* 중심 (3,11) */
    const want = expectedCells(GREAT[L][0], GREAT[L][1], GREAT[L][2], 3, 11);
    want.add(setKey(3, 10));
    eqSets(emptySet(), want, 'L' + L + ' 대성공 아래 이동');
    ok(emptySet().size === GREAT_N[L], 'L' + L + ' 대성공 아래 이동 칸 수 = ' + GREAT_N[L] + ' — 실제 ' + emptySet().size);
  }
}

/* ── 3) 경계 클램프 · w=7 가로 전체 · 7×8 세로 위치 ── */
{
  /* 1각 기본 3×3 — 맨 윗줄 클램프: 중심 (3,0) 이면 행 0~1 만 (3열×2줄 = 6칸) */
  setAwake(1, 1);
  fresh(2, 0, { armed: true });
  T.move(3, 0);
  const want = expectedCells('rect', 3, 3, 3, 0); want.add(setKey(2, 0));
  eqSets(emptySet(), want, '1각 3×3 상단 클램프');
  ok(emptySet().size === 6, '상단 클램프 3×3 = 6칸 — 실제 ' + emptySet().size);
}
{
  /* 0각 십자 — 왼쪽 벽 클램프: 중심 (0,10) → 4칸 */
  setAwake(0, 1);
  fresh(1, 10, { armed: true });
  T.move(0, 10);
  const want = expectedCells('cross', 1, 1, 0, 10); want.add(setKey(1, 10));
  eqSets(emptySet(), want, '0각 십자 왼쪽 클램프');
  ok(emptySet().size === 4, '0각 십자 왼쪽 클램프 = 4칸 — 실제 ' + emptySet().size);
}
{
  /* 3각 기본 5×5 — 왼쪽 벽에서 중심 열 기준 클램프: 열 0~2 × 행 9~13 = 15칸 */
  setAwake(3, 1);
  fresh(0, 10, { armed: true });
  T.move(0, 11);                                   /* 중심 (0,11) */
  const want = expectedCells('rect', 5, 5, 0, 11); want.add(setKey(0, 10));
  eqSets(emptySet(), want, '3각 5×5 왼쪽 클램프');
  ok(emptySet().size === 15, '3각 5×5 왼쪽 클램프 = 15칸 — 실제 ' + emptySet().size);
  ok(getTile(3, 11) === 0, '3각 5×5 클램프 — 열 3은 안 캠');
}
{
  /* 4각 기본 7×5 — 왼쪽 벽에서도 w=7 은 보드 가로 전체(0~6열) × 행 9~13 = 35칸 */
  setAwake(4, 1);
  fresh(0, 10, { armed: true });
  T.move(0, 11);                                   /* 중심 (0,11) */
  const want = expectedCells('rect', 7, 5, 0, 11); want.add(setKey(0, 10));
  eqSets(emptySet(), want, '4각 7×5 왼쪽 벽 = 가로 전체');
  ok(emptySet().size === 35, '4각 7×5 왼쪽 벽에서도 35칸 — 실제 ' + emptySet().size);
  ok(getTile(6, 9) === 6 && getTile(6, 13) === 6 && getTile(0, 9) === 6, '4각 7×5 가로 전체 — 양끝 열 포함');
  ok(getTile(3, 8) === 0 && getTile(3, 14) === 0, '4각 7×5 세로 범위 밖(행 8·14)은 그대로');
}
{
  /* 5각 대성공 7×8 — 중심 (3,11): 위 3줄(행 8~10) + 아래 4줄(행 12~15) = 행 8~15 × 7열 = 56칸 */
  setAwake(5, 1);
  fresh(3, 10, { armed: true, grade: 'great' });
  T.move(3, 11);
  const want = expectedCells('rect', 7, 8, 3, 11); want.add(setKey(3, 10));
  eqSets(emptySet(), want, '5각 대성공 7×8');
  ok(emptySet().size === 56, '5각 대성공 7×8 = 56칸 — 실제 ' + emptySet().size);
  ok(getTile(0, 8) === 6 && getTile(6, 15) === 6 && getTile(3, 8) === 6 && getTile(3, 15) === 6, '7×8 — 행 8(위 3) ~ 행 15(아래 4) 포함');
  ok(getTile(3, 7) === 0 && getTile(3, 16) === 0, '7×8 — 행 7·16 은 그대로');
}
{
  /* 5각 대성공 7×8 — 위쪽 경계 클램프: 중심 (3,2) → 행 0~6 (7줄) × 7열 = 49칸 */
  setAwake(5, 1);
  fresh(3, 1, { armed: true, grade: 'great' });
  T.move(3, 2);
  const want = expectedCells('rect', 7, 8, 3, 2); want.add(setKey(3, 1));
  eqSets(emptySet(), want, '5각 대성공 7×8 상단 클램프');
  ok(emptySet().size === 49, '7×8 상단 클램프 = 49칸 — 실제 ' + emptySet().size);
  ok(getTile(0, 0) === 6 && getTile(6, 6) === 6 && getTile(3, 6) === 6, '7×8 상단 — 행 0~6 포함');
}

/* ── 4) 특수 타일 처리 — 1각 3×3(기존 3×3 검증 유지) ── */
{
  setAwake(1, 1);
  fresh(3, 10, { armed: true });
  setTile(3, 9, 4);   setTile(4, 9, 17);  setTile(5, 9, 20);   /* 윗줄: 버섯 · 못 부수는 바위 · 잠긴 상자 */
  setTile(3, 11, 10); setTile(4, 11, 11); setTile(5, 11, 21);  /* 아래줄: 땅굴 · 얼음 · 거미줄 */
  setTile(5, 10, 6);                                            /* 반경 안 이미 캔 빈칸 */
  const e0 = emptySet().size;                                   /* (3,10) 시작 빈칸 1 + (5,10) = 2 */
  T.move(4, 10);
  ok(getTile(4, 9) === 17, '윗줄 못 부수는 바위(17) 유지');
  ok(getTile(5, 9) === 20, '열쇠 없는 잠긴 상자(20) 유지');
  ok(S.y === 10 && S.x === 4, '탭한 칸으로만 이동 (땅굴·얼음 이동 효과는 collect()에서 실행되지 않음)');
  ok(getTile(3, 9) === 6 && getTile(4, 10) === 6, '윗줄 버섯(4) 캠 · 탭한 칸 캠');
  ok(S.energy === 20 + 3, '윗줄(간접) 버섯 회복은 절반(+3) — 실제 +' + (S.energy - 20));
  ok(S.web === false, '거미줄(21)은 간접 칸(stepped=false)이라 S.web 그대로');
  ok(getTile(5, 10) === 6 && emptySet().size === e0 + 5, '이미 빈칸은 건너뛰고 새로 캔 칸은 5개 — 실제 ' + (emptySet().size - e0));
}
{
  /* 윗줄의 땅굴·얼음·거미줄은 캐지되 이동·거미줄 효과를 발동하지 않는다 */
  setAwake(1, 1);
  fresh(3, 10, { armed: true });
  setTile(3, 9, 10);  /* 땅굴 */
  setTile(4, 9, 11);  /* 얼음 */
  setTile(5, 9, 21);  /* 끈적 거미줄 */
  T.move(4, 10);
  ok(S.y === 10 && S.x === 4, '윗줄 땅굴을 캐도 층 하강 없음');
  ok(S.web === false, '윗줄 거미줄은 stepped=false 라 다음 비용 +1 없음');
  ok(getTile(3, 9) === 6 && getTile(4, 9) === 6 && getTile(5, 9) === 6, '윗줄 땅굴·얼음·거미줄 칸은 빈칸이 됨');

  fresh(3, 10, { armed: true });
  setTile(4, 10, 21); /* 중심 칸이 거미줄이면 stepped=true → 발동 */
  T.move(4, 10);
  ok(S.web === true, '중심 칸(stepped) 거미줄은 기존대로 발동');

  fresh(3, 10, { armed: true });
  setTile(4, 9, 3);   /* 윗줄 보석 — 한 번만 지급 */
  const beforeLoot = S.loot;
  T.move(4, 10);
  const lootOnce = S.loot - beforeLoot;
  ok(lootOnce >= 1 && lootOnce <= 2, '윗줄 보석 1칸당 원석 1~2개(중복 지급 없음) — ' + lootOnce);
}
{
  /* 5각 대성공 7×8 — 중심은 빈 칸, 범위 안의 17·20 유지 */
  setAwake(5, 1);
  fresh(3, 10, { armed: true, grade: 'great' });
  const rocks = [[0, 8], [6, 15], [1, 11]];
  rocks.forEach(([i, j]) => setTile(i, j, 17));
  setTile(2, 12, 20);  setTile(5, 12, 20);
  T.move(3, 11);
  ok(S.x === 3 && S.y === 11, '7×8 중심 (3,11) 착지');
  rocks.forEach(([i, j]) => ok(getTile(i, j) === 17, '7×8 범위 안 못 부수는 바위 유지 (' + i + ',' + j + ')'));
  ok(getTile(2, 12) === 20 && getTile(5, 12) === 20, '7×8 범위 안 열쇠 없는 잠긴 상자 유지');
  ok(getTile(0, 8) === 17 && getTile(6, 15) === 17 && getTile(1, 11) === 17, '17 칸은 빈칸 처리되지 않음');
  ok(emptySet().size === 56 - 5, '7×8 — 56칸 중 17 3칸 + 잠긴 상자 2칸 제외 = 51칸 — 실제 ' + emptySet().size);
}

/* ── 5) 성급 gem 은 유지, 각성 gem 은 없음 · 균열 타일 위에서도 재능 모양 적용 ── */
{
  setDollStars(4);
  setAwake(0, 4);       /* 4성 0각 — 성급 +2 */
  fresh(3, 10, { armed: true });
  T.move(4, 10);
  ok(S.loot === 2, '4성 0각 십자 폭파 — 성급 원석 +2 (실제 ' + S.loot + ')');
  setDollStars(1);
  setAwake(5, 1);       /* 1성 5각 — 각성 gem 0 */
  fresh(3, 10, { armed: true });
  T.move(4, 10);
  ok(S.loot === 0, '1성 5각 — 각성 원석 보정 없음 (실제 ' + S.loot + ')');
  global.ClawTown.game.dollById = () => null;   /* 원래 스텁으로 복구 */
}
{
  /* 파괴의 화신으로 균열(t5)을 터뜨리면 균열 radius 보다 재능 각성 모양이 우선한다 */
  setAwake(1, 1);
  fresh(3, 10, { armed: true });
  setTile(4, 10, 5);    /* 중심 (4,10) 균열 */
  T.move(4, 10);
  const want = expectedCells('rect', 3, 3, 4, 10); want.add(setKey(3, 10));
  eqSets(emptySet(), want, '파괴의 화신 + 균열 칸 → 1각 3×3');
  ok(emptySet().size === 9, '파괴의 화신 + 균열 칸 = 9칸 — 실제 ' + emptySet().size);
}

/* ── 6) 균열(t===5) · 신출귀몰(mode 4)은 기존 floor 동작 유지 ── */
{
  fresh(3, 10, { armed: false });
  setTile(4, 10, 5);                                /* 같은 줄 옆 균열 → 중심 (4,10) */
  T.move(4, 10);
  ok(emptySet().size === 6, '균열(t5) 옆 = 기존 6칸 (3열×2줄: 탭한 줄+아래 줄) — 실제 ' + emptySet().size);
  ok(getTile(3, 9) === 0 && getTile(4, 9) === 0 && getTile(5, 9) === 0, '균열 옆은 윗줄을 캐지 않음 (기존 유지)');
}
{
  fresh(3, 10, { armed: false });
  setTile(3, 11, 5);                                /* 아래 줄 균열 → 중심 (3,11) */
  T.move(3, 11);
  ok(emptySet().size === 9, '균열(t5) 아래 = 기존 9칸 — 실제 ' + emptySet().size);
  ok(getTile(2, 9) === 0 && getTile(3, 9) === 0 && getTile(4, 9) === 0, '균열 아래도 윗줄 미포함 (기존 유지)');
}
{
  fresh(3, 10, { armed: 4 });
  setTile(5, 11, 5);                                /* 신출귀몰로 균열 칸에 착지 → 중심 (5,11) */
  T.move(5, 11);
  ok(emptySet().size === 7, '신출귀몰(mode 4) + 균열 = 기존 floor=b 동작 6칸 (시작 칸 밖이라 +1) — 실제 ' + emptySet().size);
  ok(getTile(4, 11) === 6 && getTile(5, 11) === 6 && getTile(6, 11) === 6 && getTile(4, 12) === 6 && getTile(5, 12) === 6 && getTile(6, 12) === 6 &&
     getTile(4, 10) === 0 && getTile(5, 10) === 0 && getTile(6, 10) === 0, 'mode 4 영역 = 행 11~12·열 4~6 6칸, 윗줄(행 10) 미포함');
}

/* ── 7) 문서 · 캐시버스터 · i18n ── */
{
  const doc = read('docs/glossary-effects.md');
  ok(doc.includes('파괴의 화신 0~5각') && doc.includes('십자 `+`') && doc.includes('7×8 (56칸)'), '사전 — 파괴의 화신 0~5각 폭파 표');
  ok(doc.includes('floor = 0') && doc.includes('blastCells') && doc.includes('w=7` 은 보드 가로 전체'), '사전 — blastCells · w=7 가로 전체');
  ok(doc.includes('균열: 아래 줄 9칸 · 옆 6칸') && doc.includes('20칸') && doc.includes('15칸'), '사전 — 균열 기존 동작 유지');
  ok(doc.includes('땅굴(`10`)·얼음(`11`)'), '사전 — 이동 효과 미실행');
  const idx = read('index.html');
  ok(idx.includes('js/mine-data.js?v=DemolAw1'), '캐시버스터 mine-data.js DemolAw1');
  ok(idx.includes('js/mine.js?v=DemolAw1'), '캐시버스터 mine.js DemolAw1');
  const en = read('js/i18n-en.js');
  ok(en.includes('"선택한 칸 주변을 무료 채굴": "Free-dig tiles around target"'), 'i18n-en — 재능 0 desc 번역');
  ok(!en.includes('"선택한 칸과 주변 8칸을 무료 채굴"'), 'i18n-en — 옛 desc 제거');
}

console.log('💥 test-mine-demolition-3x3 (0~5각 폭파 범위): ' + n + ' checks OK');
