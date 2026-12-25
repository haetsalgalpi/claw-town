/* 💥 파괴의 화신 — 진짜 3×3(9칸) · 대성공 5×5(25칸) 정사각형 · 경계 클램프 · 윗줄 부작용 없음 검증 (2026-12-25 BalPolish1)
   실행: node scripts/test-mine-demolition-3x3.cjs
   · js/mine.js move() 의 floor = (mode === 4 || mode === 5) ? b : (mode === true ? 0 : S.y)
   · 파괴의 화신(mode === true)만 지나온 윗줄까지 포함한 정사각형 — 옆 이동·아래 이동 모두 9칸/25칸
   · 균열(t===5) · 신출귀몰(mode === 4)은 기존 floor 동작 유지
   · 윗줄의 빈칸·바위·잠긴 상자·땅굴·얼음·거미줄·버섯 처리와 중복 지급 없음
   · docs/glossary-effects.md · 캐시버스터 BalPolish1 */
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
global.DollAwaken = null;
global.MineLink = { read: () => ({ items: [], sets: [null, null, null], best: 0, party: [] }), mine: () => ({}), save: () => {} };

require('../js/mine-data.js');
const D = global.MineData;
ok(!!D && Array.isArray(D.TILES) && D.TILES.length === 22, 'mine-data 로드');

/* mine.js 내부 move/collect/S 를 검증용으로 노출 (제품 코드는 한 줄도 바꾸지 않고 eval 직전에만 주입) */
let src = read('js/mine.js');
const anchor = '  window.MineScreen = {';
ok(src.includes(anchor), 'mine.js MineScreen 앵커 존재');
ok(src.includes("var floor = (mode === 4 || mode === 5) ? b : (mode === true ? 0 : S.y);"), 'floor 식 — 파괴의 화신만 0');
src = src.replace(anchor, '  window.__MineTest = { move: move, row: row, S: S, price: price, target: target };\n' + anchor);
vm.runInThisContext(src, { filename: 'js/mine.js' });
const T = global.__MineTest;
ok(!!T && typeof T.move === 'function' && !!T.S && typeof T.row === 'function', 'mine.js 로드 + __MineTest 노출');
const S = T.S;

const W = 7, H = 25;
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
const empties = () => { let c = 0; for(let j = 0; j < H; j++) for(let i = 0; i < W; i++) if(getTile(i, j) === 6) c++; return c; };
function rectAll(cx, cy, r, expectVal){
  let all = true;
  for(let j = Math.max(0, cy - r); j <= Math.min(H - 1, cy + r); j++)
    for(let i = Math.max(0, cx - r); i <= Math.min(W - 1, cx + r); i++)
      if(getTile(i, j) !== expectVal) all = false;
  return all;
}

/* ── 1) 파괴의 화신 기본 (radius 1) — 옆 이동 · 아래 이동 모두 진짜 3×3 = 9칸 (중심 = 도착 칸) ── */
{
  fresh(3, 10, { armed: true });
  T.move(4, 10);                                    /* 같은 줄 옆 → 중심 (4,10) */
  ok(empties() === 9, '파괴의 화신 옆 이동 = 9칸 (시작 빈칸 포함) — 실제 ' + empties());
  ok(rectAll(4, 10, 1, 6), '옆 이동 — 중심 (4,10) 기준 3×3(열 3~5·행 9~11) 전부 캠');
  ok(getTile(2, 10) === 0 && getTile(6, 10) === 0 && getTile(4, 8) === 0 && getTile(4, 12) === 0, '옆 3×3 밖은 그대로');
}
{
  fresh(3, 10, { armed: true });
  T.move(3, 11);                                    /* 아래 줄 → 중심 (3,11) */
  ok(empties() === 9, '파괴의 화신 아래 이동 = 9칸 (시작 빈칸 포함) — 실제 ' + empties());
  ok(rectAll(3, 11, 1, 6), '아래 이동 — 중심 (3,11) 기준 3×3(열 2~4·행 10~12) 전부 캠');
  ok(getTile(2, 9) === 0 && getTile(4, 13) === 0 && getTile(1, 11) === 0 && getTile(5, 11) === 0, '아래 3×3 밖은 그대로');
}

/* ── 2) 대성공(great) — 5×5 = 25칸, 옆 이동 · 아래 이동 모두 ── */
{
  fresh(3, 10, { armed: true, grade: 'great' });
  T.move(2, 10);                                    /* 중심 (2,10) */
  ok(empties() === 25, '대성공 5×5 옆 이동 = 25칸 — 실제 ' + empties());
  ok(rectAll(2, 10, 2, 6), '대성공 옆 — 중심 (2,10) 기준 5×5(열 0~4·행 8~12) 전부 캠');
  ok(getTile(5, 10) === 0 && getTile(2, 7) === 0 && getTile(2, 13) === 0 && getTile(0, 10) === 6, '대성공 5×5 밖은 그대로');
}
{
  fresh(3, 10, { armed: true, grade: 'great' });
  T.move(3, 11);                                    /* 중심 (3,11) */
  ok(empties() === 25, '대성공 5×5 아래 이동 = 25칸 — 실제 ' + empties());
  ok(rectAll(3, 11, 2, 6), '대성공 아래 — 중심 (3,11) 기준 5×5(열 1~5·행 9~13) 전부 캠');
  ok(getTile(3, 14) === 0 && getTile(0, 11) === 0 && getTile(6, 11) === 0, '대성공 아래 5×5 밖은 그대로');
}

/* ── 3) 맵 좌/우/상단 경계 클램프 ── */
{
  fresh(1, 10, { armed: true });
  T.move(0, 10);                                    /* 중심 (0,10) — 왼쪽 벽 클램프 */
  ok(empties() === 6, '왼쪽 경계 3×3 클램프 = 2열×3줄 = 6칸 — 실제 ' + empties());
  ok(rectAll(0, 10, 1, 6) && getTile(2, 10) === 0 && getTile(2, 9) === 0 && getTile(2, 11) === 0, '왼쪽 클램프 — 열 0~1만, 열 2 그대로');
}
{
  fresh(5, 10, { armed: true });
  T.move(6, 10);                                    /* 중심 (6,10) — 오른쪽 벽 클램프 */
  ok(empties() === 6, '오른쪽 경계 3×3 클램프 = 2열×3줄 = 6칸 — 실제 ' + empties());
  ok(rectAll(6, 10, 1, 6) && getTile(4, 10) === 0 && getTile(4, 9) === 0 && getTile(4, 11) === 0, '오른쪽 클램프 — 열 5~6만, 열 4 그대로');
}
{
  fresh(2, 0, { armed: true });
  T.move(3, 0);                                     /* 중심 (3,0) — 맨 윗줄 클램프 */
  ok(empties() === 6, '상단 경계 3×3 클램프 = 3열×2줄 = 6칸 — 실제 ' + empties());
  ok(rectAll(3, 0, 1, 6) && getTile(2, 2) === 0 && getTile(3, 2) === 0 && getTile(4, 2) === 0, '상단 클램프 — 행 0~1만, 행 2 그대로');
}

/* ── 4) 이미 빈칸(t=6) 건너뜀 · 윗줄 타일 부작용 없음 (중심 (4,10) · 열 3~5 · 행 9~11) ── */
{
  fresh(3, 10, { armed: true });
  setTile(3, 9, 4);   setTile(4, 9, 17);  setTile(5, 9, 20);   /* 윗줄: 버섯 · 못 부수는 바위 · 잠긴 상자 */
  setTile(3, 11, 10); setTile(4, 11, 11); setTile(5, 11, 21);  /* 아래줄: 땅굴 · 얼음 · 거미줄 */
  setTile(5, 10, 6);                                            /* 반경 안 이미 캔 빈칸 */
  const e0 = empties();                                         /* (3,10) 시작 빈칸 1 + (5,10) = 2 */
  T.move(4, 10);
  ok(getTile(4, 9) === 17, '윗줄 못 부수는 바위(17) 유지');
  ok(getTile(5, 9) === 20, '열쇠 없는 잠긴 상자(20) 유지');
  ok(S.y === 10 && S.x === 4, '탭한 칸으로만 이동 (땅굴·얼음 이동 효과는 collect()에서 실행되지 않음)');
  ok(getTile(3, 9) === 6 && getTile(4, 10) === 6, '윗줄 버섯(4) 캠 · 탭한 칸 캠');
  ok(S.energy === 20 + 3, '윗줄(간접) 버섯 회복은 절반(+3) — 실제 +' + (S.energy - 20));
  ok(S.web === false, '거미줄(21)은 간접 칸(stepped=false)이라 S.web 그대로');
  ok(getTile(5, 10) === 6 && empties() === e0 + 5, '이미 빈칸은 건너뛰고 새로 캔 칸은 5개 — 실제 ' + (empties() - e0));
}
{
  /* 윗줄의 땅굴·얼음·거미줄은 캐지되 이동·거미줄 효과를 발동하지 않는다 */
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

/* ── 5) 균열(t===5) · 신출귀몰(mode 4)은 기존 floor 동작 유지 ── */
{
  fresh(3, 10, { armed: false });
  setTile(4, 10, 5);                                /* 같은 줄 옆 균열 → 중심 (4,10) */
  T.move(4, 10);
  ok(empties() === 6, '균열(t5) 옆 = 기존 6칸 (3열×2줄: 탭한 줄+아래 줄) — 실제 ' + empties());
  ok(getTile(3, 9) === 0 && getTile(4, 9) === 0 && getTile(5, 9) === 0, '균열 옆은 윗줄을 캐지 않음 (기존 유지)');
}
{
  fresh(3, 10, { armed: false });
  setTile(3, 11, 5);                                /* 아래 줄 균열 → 중심 (3,11) */
  T.move(3, 11);
  ok(empties() === 9, '균열(t5) 아래 = 기존 9칸 — 실제 ' + empties());
  ok(getTile(2, 9) === 0 && getTile(3, 9) === 0 && getTile(4, 9) === 0, '균열 아래도 윗줄 미포함 (기존 유지)');
}
{
  fresh(3, 10, { armed: 4 });
  setTile(5, 11, 5);                                /* 신출귀몰로 균열 칸에 착지 → 중심 (5,11) */
  T.move(5, 11);
  ok(empties() === 7, '신출귀몰(mode 4) + 균열 = 기존 floor=b 동작 6칸 (시작 칸 밖이라 +1) — 실제 ' + empties());
  ok(getTile(4, 11) === 6 && getTile(5, 11) === 6 && getTile(6, 11) === 6 && getTile(4, 12) === 6 && getTile(5, 12) === 6 && getTile(6, 12) === 6 &&
     getTile(4, 10) === 0 && getTile(5, 10) === 0 && getTile(6, 10) === 0, 'mode 4 영역 = 행 11~12·열 4~6 6칸, 윗줄(행 10) 미포함');
  ok(getTile(4, 10) === 0 && getTile(5, 10) === 0 && getTile(4, 9) === 0, 'mode 4 는 윗줄 미포함 (기존 유지)');
}

/* ── 6) 문서 · 캐시버스터 ── */
{
  const doc = read('docs/glossary-effects.md');
  ok(doc.includes('진짜 3×3(9칸)') && doc.includes('floor = 0') && doc.includes('5×5(25칸) 정사각형'), '사전 — 파괴의 화신 진짜 정사각형');
  ok(doc.includes('균열: 아래 줄 9칸 · 옆 6칸') && doc.includes('땅굴(`10`)·얼음(`11`)'), '사전 — 균열 기존 동작 · 이동 효과 미실행');
  const idx = read('index.html');
  ok(idx.includes('js/mine.js?v=MineUiPolish1'), '캐시버스터 mine.js MineUiPolish1');
}

console.log('💥 test-mine-demolition-3x3: ' + n + ' checks OK');
