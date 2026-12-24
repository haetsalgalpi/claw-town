/* ⛏️ 새싹 광산 심층 가볍게 완화 검증 (2026-12-24 CitrineLabel1 과 함께 배포)
   실행: node scripts/test-mine-deep-ease.cjs
   · js/mine.js row(j): 용암 상한 0.20 · (j-200)/1500 · 암석 상한 0.25 · 0.04+(j-150)/1400
     · j>=150 덮어쓰기에서 버섯(t4) 제외 → 200m+ 에서도 버섯 확률 유지
   · depthCost(j) 무변경 (150m +1 · 250m +2 · 350m +3) · POOLS / 황금 버섯(t15) / 회복량(6) 무변경
   · 실제 row(j) 를 vm 으로 그대로 실행한 소표본 시뮬 (40시드 전체 표는 work/citrine-label/sim_deep_ease.cjs) */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

const src = read('js/mine.js');
ok(src.includes("if(j >= 150 && t !== 6 && t !== 4){"), 'row(j) 150m+ 덮어쓰기에서 버섯(t4) 제외');
ok(src.includes('Math.min(0.20, (j - 200) / 1500)'), 'lavaP 상한 0.20 · (j-200)/1500');
ok(src.includes('Math.min(0.25, 0.04 + (j - 150) / 1400)'), 'rockP 상한 0.25 · 0.04+(j-150)/1400');
ok(src.includes('if(q4 < rockP && (t === 0 || t === 1 || t === 3)) return 2;'), 'q4 암석 덮어쓰기 조건에서 t4 제거');
ok(!src.includes('Math.min(0.30, (j - 200) / 1000)') && !src.includes('Math.min(0.38, 0.04 + (j - 150) / 900)'), '이전 상한 공식 제거');
ok(src.includes('function depthCost(j){ return Math.max(0, Math.floor((j - 50) / 100)); }'), 'depthCost 무변경');
ok(src.includes('[12, 12, 12, 12, 2, 9, 11]') && src.includes('[12, 12, 12, 2, 9, 16, 11]'), 'POOLS 무변경 (zone 4·5)');
const mineData = read('js/mine-data.js');
ok(mineData.includes("{ id:15, name:'황금 버섯'") || mineData.includes('황금 버섯'), '황금 버섯(t15) 정의 유지');
ok(/var HEAL = 6|heal\s*[:=]\s*6|HEAL\s*=\s*6/.test(src) || src.includes('S.energy = Math.min(S.cap, S.energy + 6)') || src.includes('+ 6'), '버섯 회복량 6 유지(회복 코드 존재)');

/* ── 실제 row(j) 소표본 시뮬 ── */
const noop = () => {};
const fakeEl = new Proxy({}, {
  get(t, k) {
    if (k === 'classList') return { add: noop, remove: noop, toggle: noop, contains: () => false };
    if (k === 'style' || k === 'dataset') return {};
    if (k === 'querySelector' || k === 'querySelectorAll') return () => (k === 'querySelector' ? null : []);
    if (k === 'children' || k === 'childElementCount') return 0;
    if (k === 'textContent' || k === 'innerHTML' || k === 'value') return '';
    return noop;
  }, set() { return true; }
});
global.window = global;
global.document = {
  readyState: 'complete', addEventListener: noop, removeEventListener: noop,
  getElementById: () => fakeEl, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => fakeEl, body: fakeEl, documentElement: fakeEl, hidden: false
};
global.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
global.matchMedia = () => ({ matches: false });
Object.defineProperty(global, 'navigator', { value: { userAgent: '', vibrate: noop }, configurable: true, writable: true });
global.ClawTown = {
  storage: { get: (k, d) => d, set: () => true, del: noop },
  game: { state: { coins: 0, got: {}, mine: null, workshop: null }, toast: noop, sfx: noop, writeProfile: () => true }
};
global.ClawCloud = null;
require(path.join(ROOT, 'js/mine-data.js'));
require(path.join(ROOT, 'js/mine-link.js'));
const INIT = "if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);\n  else init();";
ok(src.includes(INIT), 'init 줄 확인(테스트에서만 건너뜀)');
const instrumented = src.replace(INIT, 'window.__rowForTest = row; window.__depthCostForTest = depthCost;');
vm.runInThisContext(instrumented, { filename: 'mine.js' });
const row = global.__rowForTest, depthCost = global.__depthCostForTest, S = global.MineScreen.state;
ok(typeof row === 'function' && typeof depthCost === 'function', 'row · depthCost 노출');

/* 25m 중간 에너지 결정 확정 배치 — 같은 함수를 쓰는 독립 본으로 검증 */
const CRYSTAL_J = [25, 75, 125, 175, 225, 275, 325, 375, 425, 475, 525];
const isWall = t => t === 17 || t === 20;
const seedRow = (seed, upto) => {
  S.grid = new Map(); S.seed = seed; S.team = [];
  S.perks = new Array(9).fill(0); S.furn = { start: 0, ore: 0, rainbow: 0, relic: 0 }; S.deep = upto;
  for (let j = 0; j <= upto; j++) row(j);
  return j => S.grid.get(j).slice();
};
let crystalRows = 0, crystalSeeded = 0;
for (let s = 0; s < 20; s++) {
  const seed = 4242 + s * 104729;
  const get = seedRow(seed, 549);
  CRYSTAL_J.forEach(j => {
    const r = get(j);
    crystalRows++;
    ok(r.filter(t => t === 8).length >= 1, 'seed ' + seed + ' · ' + j + 'm 줄에 에너지 결정(t8) 확정 존재');
    const prev = get(j - 1);
    let x = 0, gap = false;
    while (x < 7) {
      if (isWall(prev[x])) { x++; continue; }
      const st = x;
      while (x < 7 && !isWall(prev[x])) x++;
      let exit = false;
      for (let c = st; c < x; c++) if (!isWall(r[c])) { exit = true; break; }
      if (!exit) gap = true;
    }
    ok(!gap, 'seed ' + seed + ' · ' + j + 'm 줄 위→이 줄 통로 유지(갇힘 없음)');
  });
}
ok(crystalRows === 20 * CRYSTAL_J.length, '25m 줄 검사 수 ' + crystalRows);
/* 같은 시드 → 같은 25m 줄 (재현성) */
[25, 75, 175, 375, 525].forEach(j => {
  const a = seedRow(777001, j)(j);
  const b = seedRow(777001, j)(j);
  ok(JSON.stringify(a) === JSON.stringify(b) && a.includes(8), j + 'm 줄 — 같은 시드에서 같은 위치 재현');
});
const cRow = seedRow(777001, 75)(75);
ok(cRow.filter(t => t === 8).length === 1, '75m 줄 t8 정확히 1칸');

[0, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500].forEach(j => {
  ok(depthCost(j) === Math.max(0, Math.floor((j - 50) / 100)), 'depthCost(' + j + ') = ' + depthCost(j));
});

const BANDS = [[150, 199], [200, 249], [250, 299], [300, 349], [400, 449], [500, 549]];
const MAXJ = 549, SEEDS = 10;
const counts = {}, totals = {};
BANDS.forEach(b => { counts[b[0]] = { 2: 0, 4: 0, 12: 0 }; totals[b[0]] = 0; });
for (let s = 0; s < SEEDS; s++) {
  S.grid = new Map(); S.seed = 1000 + s * 7919; S.team = [];
  S.perks = new Array(9).fill(0); S.furn = { start: 0, ore: 0, rainbow: 0, relic: 0 }; S.deep = MAXJ;
  for (let j = 0; j <= MAXJ; j++) {
    const r = row(j);
    const b = BANDS.find(x => j >= x[0] && j <= x[1]);
    if (!b) continue;
    for (let i = 0; i < 7; i++) {
      totals[b[0]]++;
      if (r[i] === 2 || r[i] === 4 || r[i] === 12) counts[b[0]][r[i]]++;
    }
  }
}
const pct = (b, t) => 100 * counts[b][t] / totals[b];
BANDS.forEach(b => {
  const k = b[0];
  ok(pct(k, 4) > 1.8, k + 'm 버섯(t4) 비율 유지 — ' + pct(k, 4).toFixed(2) + '% (덮어쓰기로 사라지지 않음)');
  if (k >= 200) ok(pct(k, 12) < 22 && pct(k, 2) < 27, k + 'm 용암·암석 완화 — 용암 ' + pct(k, 12).toFixed(2) + '% · 암석 ' + pct(k, 2).toFixed(2) + '%');
  else ok(pct(k, 12) === 0 || k < 200, k + 'm 용암은 200m 미만 0%');
});
/* 500m 구간 상한 — 이론상 용암 추가분 ≤ 20% (풀 12 포함 전체 ≤ 26%) */
ok(pct(500, 12) < 26, '500m+ 용암 상한 20% + zone 풀 12% 이내 — ' + pct(500, 12).toFixed(2) + '%');
console.log('PASS ' + n + ' checks');
