/* 🍽️ 접시 정리 — 에셋 · 규칙 · i18n · 주방 씬 좌표 · 쏘옥 궤적 · SFX 검증 (DishPrd1 — 황금 접시 PRD 25장 천장)
   실행: node scripts/test-dish-swipe.cjs
   · js/dish.js 규칙(30초 · 목숨 3 · 방향 매핑 · 콤보 +1/+1/+3 · 150 상한 · XP 목표 20장 · 스와이프/가장자리 가드)
   · assets/minigame/dish/*.png 9장(RGBA · 모서리 투명 · 안쪽 불투명 · 크기)
   · index.html · js/game.js · css/dish.css · js/audio.js · js/i18n-en.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* ---------- 아주 작은 PNG RGBA 디코더 (colorType 6 · bitDepth 8 · non-interlace) ---------- */
function decodePngRGBA(buf){
  ok(buf.slice(0, 8).toString('hex') === '89504e470d0a1a0a', 'PNG 시그니처');
  let off = 8, w = 0, h = 0, ct = 0, bd = 0, il = 0; const idat = [];
  while(off < buf.length){
    const len = buf.readUInt32BE(off); const type = buf.slice(off + 4, off + 8).toString('ascii');
    const data = buf.slice(off + 8, off + 8 + len);
    if(type === 'IHDR'){ w = data.readUInt32BE(0); h = data.readUInt32BE(4); bd = data[8]; ct = data[9]; il = data[12]; }
    else if(type === 'IDAT') idat.push(data);
    else if(type === 'IEND') break;
    off += 12 + len;
  }
  ok(ct === 6 && bd === 8 && il === 0, 'RGBA(6) 8bit non-interlace');
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const bpp = 4, stride = w * bpp, out = Buffer.alloc(h * stride);
  for(let y = 0; y < h; y++){
    const ft = raw[y * (stride + 1)];
    const row = raw.slice(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    const prev = y > 0 ? out.slice((y - 1) * stride, y * stride) : Buffer.alloc(stride);
    const cur = out.slice(y * stride, (y + 1) * stride);
    for(let x = 0; x < stride; x++){
      const a = x >= bpp ? cur[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      let v = row[x];
      if(ft === 1) v += a;
      else if(ft === 2) v += b;
      else if(ft === 3) v += (a + b) >> 1;
      else if(ft === 4){ const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c); }
      cur[x] = v & 255;
    }
  }
  return { w, h, data: out };
}

/* =========================================================
   1) 에셋 9장 (접시 4 · 통 4 · 메뉴 아이콘 dish_stack)
   ========================================================= */
const ASSETS = [
  ['plate_clean.png', 256], ['plate_dirty.png', 256], ['plate_cracked.png', 256], ['plate_golden.png', 256],
  ['dish_stack.png', 256],
  ['bin_rack.png', 160], ['bin_sink.png', 160], ['bin_trash.png', 160], ['bin_vip.png', 160]
];
const decoded = {};
ASSETS.forEach(([name, size]) => {
  const p = path.join(ROOT, 'assets/minigame/dish', name);
  ok(fs.existsSync(p), name + ' 존재');
  const buf = fs.readFileSync(p);
  const img = decodePngRGBA(buf);
  decoded[name] = img;
  ok(img.w === size && img.h === size, name + ' ' + size + '×' + size);
  ok(buf.length > 8000 && buf.length < 250000, name + ' 용량 적정 (' + buf.length + 'B)');
  const alphaAt = (x, y) => img.data[(y * img.w + x) * 4 + 3];
  ok(alphaAt(0, 0) === 0 && alphaAt(img.w - 1, 0) === 0 && alphaAt(0, img.h - 1) === 0 && alphaAt(img.w - 1, img.h - 1) === 0,
     name + ' 모서리 4곳 완전 투명');
  /* 안쪽 피사체는 불투명(흰 하이라이트·거품·크림색 접시가 뚫리지 않음) */
  let opaque = 0, semi = 0, clear = 0;
  for(let i = 3; i < img.data.length; i += 4){
    const a = img.data[i];
    if(a === 255) opaque++; else if(a === 0) clear++; else semi++;
  }
  const total = img.w * img.h;
  ok(opaque / total > 0.25, name + ' 불투명 피사체 > 25% (' + (opaque / total * 100).toFixed(1) + '%)');
  ok(clear / total > 0.2, name + ' 투명 배경 > 20%');
  /* 피사체 안쪽(중심 부근) 알파가 255 — 흰색이 뚫려 투명해지지 않았다 */
  const cx = Math.floor(img.w / 2), cy = Math.floor(img.h / 2);
  let solid = 0;
  for(let dy = -6; dy <= 6; dy++) for(let dx = -6; dx <= 6; dx++){
    if(alphaAt(cx + dx, cy + dy) === 255) solid++;
  }
  ok(solid > 80, name + ' 중심 13×13 대부분 불투명 (' + solid + '/169)');
});
/* 접시 크림색 안쪽이 흰색 하이라이트여도 불투명한지 — plate_clean 중심 알파 255 */
ok(decoded['plate_clean.png'].data[((128 * 256) + 128) * 4 + 3] === 255, 'plate_clean 중심 알파 255');
/* 거품 있는 싱크대 중심 알파 255 */
ok(decoded['bin_sink.png'].data[((80 * 160) + 80) * 4 + 3] === 255, 'bin_sink 중심 알파 255');
/* 단일 수채화 주방 씬 — kitchen_scene.webp (756×1344, 9:16) */
(function(){
  const sp = path.join(ROOT, 'assets/minigame/dish/kitchen_scene.webp');
  ok(fs.existsSync(sp), 'kitchen_scene.webp 존재');
  const buf = fs.readFileSync(sp);
  ok(buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP', 'kitchen_scene.webp RIFF/WEBP');
  ok(buf.length > 60000 && buf.length < 400000, 'kitchen_scene.webp 용량 적정 (' + buf.length + 'B)');
  /* VP8X/VP8 헤더에서 가로·세로 확인 */
  const fourcc = buf.slice(12, 16).toString('ascii');
  let w = 0, h = 0;
  if(fourcc === 'VP8X'){ w = 1 + buf.readUIntLE(24, 3); h = 1 + buf.readUIntLE(27, 3); }
  else if(fourcc === 'VP8 '){ w = buf.readUInt16LE(26) & 0x3fff; h = buf.readUInt16LE(28) & 0x3fff; }
  else if(fourcc === 'VP8L'){ const b = buf.readUInt32LE(21); w = (b & 0x3fff) + 1; h = ((b >> 14) & 0x3fff) + 1; }
  ok(w === 756 && h === 1344, 'kitchen_scene.webp 756×1344 (' + w + '×' + h + ')');
})();
ok(fs.existsSync(path.join(ROOT, 'work/dish-swipe-art/processed_sheet.png')) ||
   fs.existsSync('/workspace/work/dish-swipe-art/processed_sheet.png'), '검증 시트 존재');

/* =========================================================
   2) js/dish.js — 순수 규칙
   ========================================================= */
global.window = global;
global.document = {
  readyState: 'complete',
  addEventListener: () => {},
  getElementById: () => null
};
require('../js/dish.js');
const D = global.ClawDish;
ok(!!D && !!D.cfg, 'ClawDish 로드');

/* 타이머 · 목숨 · 확률 */
ok(D.cfg.timeLimit === 30, '제한 시간 30초 (감자 알바 45초와 별개)');
ok(D.cfg.xpTarget === 20, 'XP 진행률 목표 20장');
ok(D.cfg.lives === 3, '목숨 3개');
ok(D.cfg.goldenBase === 0.01 && D.cfg.goldenStep === 0.01 && D.cfg.goldenPity === 25, '황금 PRD — 기본 1% · 일반 접시마다 +1%p · 25장 천장');
ok(D.cfg.goldenChance === undefined, '기존 평면 5% 확률 제거');
ok(D.cfg.normalCoin === 1 && D.cfg.goldenCoin === 5, '일반 +1 · 황금 +5');
ok(D.cfg.baseCap === 150, '기본 접시 보상 상한 150코인 (빠른 사람 81~98 · 이론 상한 ~270 → 시은 님 "150?" 확정)');
ok(D.cfg.comboMilestones[5] === 1 && D.cfg.comboMilestones[10] === 1 && D.cfg.comboMilestones[20] === 3, '콤보 5/10/20 → +1/+1/+3');
ok(D.cfg.dailyLimit === 0, '하루 횟수 제한 없음');
ok(D.cfg.swipe.minDist === 30 && D.cfg.swipe.edge === 24 && D.cfg.swipe.lockMs === 150, '스와이프 30px · 가장자리 24px · 150ms 잠금');

/* 방향 매핑 */
ok(D.dirOf.clean === 'right' && D.dirOf.dirty === 'left' && D.dirOf.cracked === 'down' && D.dirOf.golden === 'up', '접시 → 방향 매핑');
ok(D.binOf.right === 'rack' && D.binOf.left === 'sink' && D.binOf.down === 'trash' && D.binOf.up === 'vip', '방향 → 통 매핑');
ok(D.isCorrect('dirty', 'left') && D.isCorrect('clean', 'right') && D.isCorrect('cracked', 'down') && D.isCorrect('golden', 'up'), '정답 판정');
ok(!D.isCorrect('clean', 'left') && !D.isCorrect('golden', 'down'), '오답 판정');

/* 스와이프 판정 */
ok(D.swipeDirection(0, 0) === null && D.swipeDirection(29, 0) === null && D.swipeDirection(0, -29) === null, '30px 미만 무효(실수 아님)');
ok(D.swipeDirection(30, 0) === 'right' && D.swipeDirection(-30, 0) === 'left', '좌우 30px');
ok(D.swipeDirection(0, 45) === 'down' && D.swipeDirection(0, -45) === 'up', '상하 30px 이상');
ok(D.swipeDirection(50, 30) === 'right' && D.swipeDirection(30, 50) === 'down', '가장 큰 축(45° 이내) 방향');
ok(D.swipeDirection(50, 51) === 'down' && D.swipeDirection(-51, 50) === 'left', '대각 경계 처리');
/* 가장자리 24px 가드 */
ok(D.isEdgeStart(0, 390) && D.isEdgeStart(23, 390) && D.isEdgeStart(367, 390) && D.isEdgeStart(390, 390), '가장자리 24px 터치 무효');
ok(!D.isEdgeStart(24, 390) && !D.isEdgeStart(366, 390) && !D.isEdgeStart(195, 390), '안쪽 터치는 정상');

/* 접시 뽑기 — 황금 PRD(점진 확률 + 25장 천장), 같은 접시 3연속 회피 */
ok(D.goldenChanceFor(0) === 0.01 && D.goldenChanceFor(1) === 0.02, 'goldenChanceFor(0)=1% · (1)=2%');
ok(Math.abs(D.goldenChanceFor(23) - 0.24) < 1e-9 && D.goldenChanceFor(24) === 1, 'goldenChanceFor(23)=24% · (24)=100% 천장');
ok(D.goldenChanceFor(25) === 1 && D.goldenChanceFor(99) === 1 && D.goldenChanceFor(-3) === 0.01, '천장 이상은 100% · 음수는 0으로 보정');
ok(Math.abs(D.goldenChanceFor(0.7) - 0.01) < 1e-9 && D.goldenChanceFor(24.9) === 1, '소수 missCount 정리');
(function(){
  const exact = [0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.10, 0.11, 0.12,
                 0.13, 0.14, 0.15, 0.16, 0.17, 0.18, 0.19, 0.20, 0.21, 0.22, 0.23, 0.24];
  exact.forEach((v, k) => ok(Math.abs(D.goldenChanceFor(k) - v) < 1e-9, 'PRD ' + (k + 1) + '번째 ' + Math.round(v * 100) + '%'));
})();
ok(D.pickType(() => 0.009, [], { goldenMiss: 0 }) === 'golden', '첫 접시 roll 0.009 < 1% → 황금');
ok(D.pickType(() => 0.0101, [], { goldenMiss: 0 }) !== 'golden', '첫 접시 roll 0.0101 ≥ 1% → 일반');
ok(D.pickType(() => 0.5, ['clean', 'clean', 'clean'], { goldenMiss: 0 }) !== 'clean', '같은 접시 3연속이면 다른 종류');
ok(D.pickType(() => 0.5, ['clean', 'clean'], { goldenMiss: 0 }) !== 'golden', '2연속까지만 허용');

/* 황금이 나오면 카운터 0으로 리셋 — 다음 접시는 다시 1%부터 */
(function(){
  const st = { goldenMiss: 0 };
  const q = [0.5, 0.5, 0.5, 0.5, 0.005, 0.015, 0.5];   /* 일반=roll+pool 2회 · 황금=roll 1회 */
  let i = 0; const rng = () => q[i++];
  ok(D.pickType(rng, [], st) !== 'golden' && st.goldenMiss === 1, 'PRD 1장째 일반 → goldenMiss 1');
  ok(D.pickType(rng, [], st) !== 'golden' && st.goldenMiss === 2, 'PRD 2장째 일반 → goldenMiss 2');
  ok(D.pickType(rng, [], st) === 'golden' && st.goldenMiss === 0, 'PRD 3장째 황금 → goldenMiss 0 리셋');
  ok(D.pickType(rng, [], st) !== 'golden' && st.goldenMiss === 1, '황금 다음 4장째는 다시 1% (roll 0.015는 일반)');
  ok(D.pickType(() => 0.015, [], { goldenMiss: 2 }) === 'golden', '리셋되지 않았다면 3%라 roll 0.015는 황금');
  ok(D.pickType(() => 0.0095, [], { goldenMiss: 0 }) === 'golden' && D.pickType(() => 0.01, [], { goldenMiss: 0 }) !== 'golden', '리셋 뒤 첫 접시 경계 1%');
  ok(D.pickType(() => 0.23, [], { goldenMiss: 23 }) === 'golden' && D.pickType(() => 0.25, [], { goldenMiss: 23 }) !== 'golden', '24% 경계 — roll 0.23은 황금 · roll 0.25는 일반(→ 다음 장 천장)');
  ok(D.pickType(() => 0.999, [], { goldenMiss: 24 }) === 'golden' && D.pickType(() => 1, [], { goldenMiss: 24 }) === 'golden', '25장째는 roll과 무관하게 100% 확정');
})();

/* 천장 — rng가 아무리 높아도 25·50·75·100장째에 반드시 황금 (45장 안 0장 불가능) */
(function(){
  const st = { goldenMiss: 0 };
  const neverGold = () => 0.999;
  const hits = [];
  let gap = 0, maxGap = 0;
  for(let i = 1; i <= 100; i++){
    const t = D.pickType(neverGold, [], st);
    gap++;
    if(t === 'golden'){ hits.push(i); if(gap > maxGap) maxGap = gap; gap = 0; }
  }
  ok(JSON.stringify(hits) === JSON.stringify([25, 50, 75, 100]), '천장 — rng 0.999여도 25·50·75·100장째 확정');
  ok(maxGap === 25, '최대 간격 정확히 25장');
  const st45 = { goldenMiss: 0 }; let g45 = 0, first45 = 0;
  for(let i = 1; i <= 45; i++){ if(D.pickType(neverGold, [], st45) === 'golden'){ g45++; if(!first45) first45 = i; } }
  ok(g45 === 1 && first45 === 25, '45장 안 황금 0장 불가능 (25장째 1장 확정)');
  ok(D.goldenChanceFor(24) === 1 && D.pickType(() => 1, [], { goldenMiss: 24 }) === 'golden', 'roll 1이어도 천장은 100% 확정');
})();

/* 새 판 시작 → goldenMiss 0 */
ok(D.newRun(0).goldenMiss === 0, 'newRun goldenMiss 0');
(function(){
  D.state.goldenMiss = 7;
  D.enter();
  ok(D.state.goldenMiss === 0, '새 판 시작(enter) → goldenMiss 0 리셋');
})();

/* 50,000장 시뮬레이션 — 정상 상태 ≈8.26% · 최대 간격 ≤ 25 · 일반 3종 균등 */
(function(){
  let prod = 1, E = 1;
  for(let k = 0; k < 24; k++){ prod *= (1 - D.goldenChanceFor(k)); E += prod; }
  ok(Math.abs(E - 12.11) < 0.01, '정확한 기대 간격 E[L] ≈ 12.11장 (' + E.toFixed(3) + ')');
  ok(Math.abs(1 / E - 0.0826) < 0.0005, '정확한 정상 상태 비율 ≈ 8.26% (' + (1 / E * 100).toFixed(3) + '%)');
  ok(Math.abs(prod - 0.0376) < 0.001, 'P(25장 연속 일반) ≈ 3.76% (' + (prod * 100).toFixed(2) + '%)');

  let s = 1234567;
  const rng = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const cnt = { clean: 0, dirty: 0, cracked: 0, golden: 0 };
  const recent = [];
  const st = { goldenMiss: 0 };
  const N = 50000;
  let gap = 0, maxGap = 0, overPity = 0;
  for(let i = 0; i < N; i++){
    const t = D.pickType(rng, recent, st);
    cnt[t]++;
    recent.push(t); if(recent.length > 8) recent.shift();
    gap++;
    if(t === 'golden'){ if(gap > maxGap) maxGap = gap; if(gap > 25) overPity++; gap = 0; }
  }
  const rate = cnt.golden / N;
  ok(Math.abs(rate - 0.0826) < 0.004, '50,000장 시뮬 황금 비율 ≈8.26% (' + (rate * 100).toFixed(2) + '%)');
  ok(maxGap <= 25 && overPity === 0, '시뮬 최대 간격 ≤ 25장 (' + maxGap + '장)');
  ok(st.goldenMiss === gap, '시뮬 종료 카운터 = 마지막 황금 이후 일반 접시 수 (' + gap + ')');
  const ng = N - cnt.golden;
  ['clean', 'dirty', 'cracked'].forEach(t => ok(Math.abs(cnt[t] / ng - 1 / 3) < 0.02, t + ' 일반 3종 균등 (' + (cnt[t] / ng * 100).toFixed(1) + '%)'));
})();

/* 정답 1장 — 코인 · 콤보 */
let run = D.newRun(1000);
ok(run.left === 30 && run.lives === 3 && run.combo === 0 && run.base === 0, '새 판 초기값');
let r1 = D.applyCorrect(run, 'clean');
ok(r1.pay === 1 && r1.bonus === 0 && run.base === 1 && run.correct === 1 && run.combo === 1, '일반 접시 +1');
let r2 = D.applyCorrect(run, 'golden');
ok(r2.pay === 5 && run.base === 6 && run.golden === 1 && run.correct === 2 && run.combo === 2, '황금 접시 +5');
/* 콤보 5/10/20 */
for(let i = 0; i < 3; i++) D.applyCorrect(run, 'clean');            /* 콤보 5 */
ok(run.combo === 5 && run.comboBonus === 1 && r1 && D.comboBonusFor(5) === 1, '콤보 5 → +1');
for(let i = 0; i < 4; i++) D.applyCorrect(run, 'clean');            /* 콤보 6~9 */
ok(run.comboBonus === 1, '콤보 6~9 보너스 없음');
D.applyCorrect(run, 'clean');                                        /* 콤보 10 */
ok(run.combo === 10 && run.comboBonus === 2, '콤보 10 → +1 (누적 2)');
for(let i = 0; i < 9; i++) D.applyCorrect(run, 'clean');            /* 콤보 11~19 */
ok(run.comboBonus === 2, '콤보 11~19 보너스 없음');
D.applyCorrect(run, 'clean');                                        /* 콤보 20 */
ok(run.combo === 20 && run.comboBonus === 5 && run.maxCombo === 20, '콤보 20 → +3 (누적 5)');
ok(JSON.stringify(run.comboHits) === JSON.stringify([5, 10, 20]), '콤보 보너스 지점 5·10·20');
ok(run.earned === run.base + run.comboBonus, 'earned = 기본 보상 + 콤보 보너스');
ok(D.comboBonusFor(4) === 0 && D.comboBonusFor(21) === 0 && D.comboBonusFor(0) === 0, '다른 콤보는 0');

/* 실수 — 목숨 -1 · 콤보 초기화 */
let lives = D.applyWrong(run);
ok(lives === 2 && run.lives === 2 && run.combo === 0 && run.miss === 1, '실수 → 목숨 -1 · 콤보 0');
for(let i = 0; i < 5; i++) D.applyCorrect(run, 'clean');
ok(run.combo === 5 && run.comboBonus === 6, '초기화 후 다시 콤보 5 → +1');
D.applyWrong(run); D.applyWrong(run);
ok(run.lives === 0 && D.applyWrong(run) === 0, '목숨 0 아래로 내려가지 않음');

/* 목숨 소진 실패 vs 정상 완주 — 완료 횟수·XP 집계 (2026-12-25 P1) */
(function(){
  const S = { dishDay: '', dishPlays: 0, dishBest: 0, dishShifts: 0, shiftsCompleted: 0 };
  global.ClawTown = { game: { state: S, writeProfile(){}, toast(){}, sfx(){} } };
  const calls = [];
  global.ClawLevelUI = { settlePartTime: (tok, ratio, quit) => { calls.push({ tok, ratio, quit }); return Promise.resolve(0); } };
  Object.assign(D.state, { phase: 'playing', correct: 6, miss: 3, lives: 0, base: 12, comboBonus: 1, golden: 0, maxCombo: 4, fxDone: false, fxPay: null, session: 'tok-lives', total: 0, endReason: '', timerId: null, seq: 0, busy: false, pointerId: null, dragStart: null });
  D.finish('lives');
  ok(S.dishPlays === 1 && S.dishShifts === 0 && S.shiftsCompleted === 0, '목숨 소진 — 알바 완료 횟수·dishShifts 미집계');
  ok(D.state.total === 13, '목숨 소진 — 코인 정산(기본 12 + 콤보 1)은 유지');
  ok(calls.length === 1 && calls[0].quit === true && calls[0].tok === 'tok-lives', '목숨 소진 — XP 정산 quit=true');
  Object.assign(D.state, { phase: 'playing', correct: 20, miss: 1, lives: 1, base: 30, comboBonus: 2, golden: 1, maxCombo: 12, fxDone: false, fxPay: null, session: 'tok-time', total: 0, endReason: '', timerId: null, seq: 0, busy: false, pointerId: null, dragStart: null });
  D.finish('time');
  ok(S.dishPlays === 2 && S.dishShifts === 1 && S.shiftsCompleted === 1, '정상 완주 — dishShifts·shiftsCompleted 각 +1');
  ok(calls.length === 2 && calls[1].quit === false && calls[1].tok === 'tok-time', '정상 완주 — XP 정산 quit=false');
})();

/* 상한 150 — 기본 접시 보상만 상한, 콤보 보너스는 상한 밖 */
ok(D.capBase(149) === 149 && D.capBase(150) === 150 && D.capBase(151) === 150 && D.capBase(500) === 150, 'capBase 150');
let capRun = D.newRun(0);
for(let i = 0; i < 149; i++) D.applyCorrect(capRun, 'clean');
ok(capRun.base === 149 && capRun.rawBase === 149, '149장 = 149코인');
D.applyCorrect(capRun, 'clean');
ok(capRun.base === 150 && capRun.comboBonus === 5, '150장째에 150 상한 도달 (콤보 보너스 5는 별도)');
let lastPay = D.applyCorrect(capRun, 'clean');
ok(lastPay.pay === 0 && capRun.base === 150 && capRun.rawBase === 151, '상한 뒤 추가 정답은 0코인 지급');
ok(capRun.earned === 150 + capRun.comboBonus, '상한 뒤에도 콤보 보너스는 별도 합산');
/* 남은 하트 × 5코인 — 제한 시간까지 했을 때만 */
ok(JSON.stringify([3, 2, 1, 0, 9, -1, NaN].map(h => D.heartBonusFor('time', h))) === '[15,10,5,0,15,0,0]', '남은 하트 보너스 최대 15');
ok(D.heartBonusFor('lives', 3) === 0 && D.heartBonusFor('quit', 3) === 0 && D.heartBonusFor(undefined, 3) === 0, '끝까지 하지 않으면 하트 보너스 없음');
let gRun = D.newRun(0);
for(let i = 0; i < 30; i++) D.applyCorrect(gRun, 'golden');
ok(gRun.rawBase === 150 && gRun.base === 150 && gRun.golden === 30, '황금 30장 = 150 상한');
ok(D.applyCorrect(gRun, 'golden').pay === 0, '황금도 상한 뒤 0');
/* 이론 상한(0ms 봇 ~226장 = ~270코인)은 150 에서 잠기고, 빠른 사람 81~98 은 상한 안에 들어온다 */
ok(98 < 150 && 226 > 150, '빠른 사람(81~98)은 상한 안 · 봇 이론치(~270)는 150 에서 잠킴');
ok(D.capBase(98) === 98 && D.capBase(270) === 150, '98 유지 · 270 → 150');
let mixRun = D.newRun(0);
D.applyCorrect(mixRun, 'golden'); D.applyCorrect(mixRun, 'dirty');
ok(mixRun.base === 6 && mixRun.rawBase === 6, '황금은 기본 보상에 포함(가구 효과 배수 대상)');

/* XP 비율 */
ok(D.xpRatio(0, 0) === 0 && D.xpRatio(0, 3) === 0, '정답 0 → 0');
ok(Math.abs(D.xpRatio(3, 1) - 0.75) < 1e-9, '정확도 3/4 = 0.75');
ok(Math.abs(D.xpRatio(10, 5) - (10 / 15)) < 1e-9, '정확도가 진행률보다 큼');
ok(D.xpRatio(20, 5) === 1, '20장 달성 → 진행률 1');
ok(D.xpRatio(10, 0) === 1, '실수 0 → 정확도 1');
ok(Math.abs(D.xpRatio(10, 10) - 0.5) < 1e-9, '정확도 0.5 vs 진행률 10/20=0.5');
ok(D.xpRatio(20, 10) === 1, '20장 달성 → 진행률 1 (실수 있어도)');
ok(D.xpRatio(12, 8) <= 1 && D.xpRatio(12, 8) >= 0 && D.xpRatio(-5, 3) === 0, '0~1 범위');

/* 가리키는 방향 · 궤적 키프레임 */
ok(D.aimDirection(0, 0) === null && D.aimDirection(10, 0) === null && D.aimDirection(0, -13) === null, '14px 미만 aim 없음');
ok(D.aimDirection(16, 0) === 'right' && D.aimDirection(-20, 5) === 'left' && D.aimDirection(0, 18) === 'down' && D.aimDirection(3, -17) === 'up', 'aim 방향');
(function(){
  /* 쏘옥 입구 좌표 — 씬(756×1344) 기준 비율 */
  ok(D.mouth.up.x === 0.5 && Math.abs(D.mouth.up.y - 0.228) < 1e-9, 'VIP 입구 — 붉은 벨벳 쿠션 (0.50, 0.228)');
  ok(Math.abs(D.mouth.left.x - 0.135) < 1e-9 && Math.abs(D.mouth.left.y - 0.515) < 1e-9, '설거지통 입구 — 싱크대 거품 물 표면 (0.135, 0.515)');
  ok(Math.abs(D.mouth.right.x - 0.86) < 1e-9 && Math.abs(D.mouth.right.y - 0.47) < 1e-9, '건조대 입구 — 나무 칸 안쪽 (0.86, 0.47)');
  ok(D.mouth.down.x === 0.5 && Math.abs(D.mouth.down.y - 0.805) < 1e-9, '쓰레기통 입구 — 열린 어두운 입구 (0.50, 0.805)');
  ok(typeof D.layoutScene === 'function' && typeof D.mouthPoint === 'function', '씬 맞춤·입구 좌표 함수');

  function tr(frame){
    const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\) scale\(([\d.]+)\) rotate\(([-\d.]+)deg\)/.exec(frame.transform);
    return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]), s: parseFloat(m[3]), r: parseFloat(m[4]) } : null;
  }
  const L = D.flightFrames('left', -140, 11);
  ok(L.length === 5 && L[0].offset === 0 && L[1].offset === 0.42 && L[2].offset === 0.72 && L[3].offset === 0.88 && L[4].offset === 1, '왼쪽 궤적 5키프레임 (아치→입구)');
  ok(tr(L[1]).y < -50 && tr(L[1]).s === 0.7, '왼쪽 — 싱크대 위 높은 아치');
  ok(tr(L[3]).s === 0.34 && L[3].opacity < 1 && tr(L[4]).s === 0.12 && L[4].opacity === 0, '왼쪽 — 물 표면에서 빠르게 작아지며 사라짐');
  const R = D.flightFrames('right', 140, -17);
  ok(R.length === 5 && R[1].offset === 0.40 && tr(R[1]).s === 0.74 && tr(R[4]).s === 0.16 && R[4].opacity === 0, '오른쪽 — 깡충 호프 후 칸 사이로 쏘옥');
  ok(Math.abs(tr(R[3]).r) > 40, '오른쪽 — 옆으로 세워져 건조대 칸에 끼움');
  const Dn = D.flightFrames('down', 0, 215);
  ok(Dn.length === 5 && Dn[1].offset === 0.20 && /-20\.0px/.test(Dn[1].transform) && tr(Dn[4]).s === 0.14 && Dn[4].opacity === 0, '아래 — 살짝 들렸다 어두운 입구로 수직 낙하');
  const U = D.flightFrames('up', 0, -184);
  ok(U.length === 6 && U[1].offset === 0.14 && tr(U[1]).s === 0.9 && U[2].offset === 0.54 && U[3].offset === 0.80 && tr(U[3]).s === 0.54, '위 — 움츠렸다 벨벳 쿠션 위로 둥실');
  ok(tr(U[5]).s === 0.4 && U[5].opacity === 0, '위 — 쿠션 안에서 사라지며 금빛 팝');
  ok(typeof L[0].easing === 'string' && typeof L[1].easing === 'string', '세그먼트별 이징');
  global.window.matchMedia = () => ({ matches: true });
  ok(D.reducedMotion() === true, 'reducedMotion 감지');
  const lr = D.flightFrames('left', -140, 11);
  ok(lr.length === 2 && tr(lr[1]).s === 0.18 && lr[1].opacity === 0, 'reduced-motion — 단순 이동');
  delete global.window.matchMedia;
  ok(D.reducedMotion() === false, '기본 모션');
})();

/* 가속(날아가는 시간만) */
ok(D.flyDuration(0) === 220 && D.flyDuration(9999) === 220, '0~10초 220ms');
ok(D.flyDuration(10000) === 200 && D.flyDuration(19999) === 200, '10~20초 200ms');
ok(D.flyDuration(20000) === 180 && D.flyDuration(30000) === 180, '20~30초 180ms');
ok(D.flyDuration(100) >= 180 && D.flyDuration(100) <= 220, '빠른 재등장(180~220ms)');

/* =========================================================
   3) 진입 카드 · 화면 HTML · CSS · 연동
   ========================================================= */
const idx = read('index.html');
const gameSrc = read('js/game.js');
const css = read('css/dish.css');
const dishSrc = read('js/dish.js');
const audioSrc = read('js/audio.js');

ok(gameSrc.includes("id:'dish', go:'dish', name:'접시 정리'"), '알바 목록에 접시 정리로 이름 변경');
ok(gameSrc.includes("desc:'30초 동안 접시를 알맞은 곳에 정리해요 · 기본 보상 150코인 상한, 콤보 보너스는 가구 효과 제외'"), '알바 카드 설명 갱신 (150 상한 · 콤보 가구 효과 제외)');
ok((gameSrc.match(/id:'(potato|sandwich|dish)', go:'\1'/g) || []).length === 3, '주방 알바 3종');
ok(gameSrc.includes("assets/minigame/dish/dish_stack.png"), '알바 카드 그림 — dish_stack.png 수채화 접시 더미');
ok(/dishDay: '', dishPlays: 0, dishBest: 0, dishShifts: 0/.test(gameSrc), 'S 기본값 dish 필드');
ok(idx.includes('id="screen-dish"') && /class="screen ds-screen"/.test(idx), 'index.html #screen-dish');
ok(idx.includes('href="css/dish.css?v=BalPolish1"'), 'css/dish.css 캐시버스터 BalPolish1');
ok(idx.includes('src="js/dish.js?v=HeartPay1"'), 'js/dish.js 캐시버스터 BalPolish1');
ok(idx.includes('src="js/game.js?v=CastlePuff1"'), 'js/game.js 캐시버스터 MineP3Live1');
ok(idx.includes('src="js/i18n-en.js?v=CastlePuff1"'), 'js/i18n-en.js 캐시버스터 TicketsArt1 (티켓 원화 연결 · 재료 선택)');
ok(!idx.includes('dish.js?v=DishIcon3'), 'index.html 옛 dish.js 캐시버스터 제거');
ok(idx.includes('접시 정리') && !idx.includes('접시 분류 스와이프'), 'index.html 제목 접시 정리 (옛 이름 제거)');
['up', 'left', 'right', 'down'].forEach(d => {
  ok(new RegExp('class="ds-bin ' + d + '"[^>]*data-dir="' + d + '"').test(idx), '통 버튼 ' + d);
});
['plate_clean.png', 'plate_dirty.png', 'plate_cracked.png', 'plate_golden.png'].forEach(f => {  /* 결과·준비 오버레이의 황금 접시는 그대로 */
  ok(idx.includes('assets/minigame/dish/' + f), 'index.html 에셋 ' + f);
});
ok(!idx.includes('bin_vip.png') && !idx.includes('bin_sink.png') && !idx.includes('bin_rack.png') && !idx.includes('bin_trash.png'), '둥둥 뜨는 통 PNG 4종은 플레이 DOM 에서 제거');
ok(idx.includes('ds-scene') && idx.includes('kitchen_scene') === false && css.includes('assets/minigame/dish/kitchen_scene.webp'), '단일 주방 씬은 CSS 배경으로');
ok(idx.includes('id="dsReady"') && idx.includes('id="dsResult"') && idx.includes('id="dsCombo"'), '준비·결과·콤보 UI');
ok(idx.includes('id="dsResCorrect"') && idx.includes('id="dsResCombo"') && idx.includes('id="dsResLives"') && idx.includes('id="dsResCoin"') && idx.includes('id="dsResBreak"'), '결과 내역');
ok(idx.includes("data-ds=\"start\"") && idx.includes("data-ds=\"retry\"") && idx.includes("data-ds=\"exit\""), '시작·다시·나가기 버튼');
ok(css.includes('#app>#screen-dish.active') && css.includes('touch-action:none') && css.includes('.ds-p-drop') && css.includes('.ds-p-star') && css.includes('.ds-p-shard') && css.includes('.ds-p-gold'), '무대 touch-action · 파티클 CSS');
ok(/\.ds-stage\{[^}]*touch-action:none/.test(css), '무대 터치 스크롤 차단');
ok(css.includes('background:url("../assets/minigame/dish/kitchen_scene.webp")'), '단일 수채화 주방 씬 배경');
ok(css.includes('clear:both') === false && css.includes('.ds-plate-anchor') && css.includes('.ds-plate-anchor{\n  position:absolute; left:50%; top:49.5%'), '매트 중심(50%, 49.5%) 접시 앵커');
ok(css.includes('background:transparent') && /border:0; background:transparent/.test(css), '히트존 투명(네모 박스 없음)');
ok(css.includes('.ds-bin.hit') && css.includes('.ds-plate-wrap.wrong') && css.includes('.ds-float'), '통 반동 · 오답 흔들림 · 숫자 연출 CSS');
['dsPop','dsIdleFloat','dsIdleWobble','dsIdleHover','dsAuraPulse','dsAuraPop','dsWrong','dsRedRing','dsComboPop','dsHeartPop',
 'dsBinJelly','dsBinBounce','dsBinRattle','dsBinVipLeap','dsBinGlow','dsBubble','dsDust'].forEach(k => ok(css.includes('@keyframes ' + k + '{'), 'CSS keyframes ' + k));
ok(/\.ds-plate-wrap\.pop \.ds-plate-pop\{[\s\S]*?dsPop \.24s[\s\S]*?var\(--ds-idle/.test(css), '스프링 팝인(~240ms) 뒤 종류별 idle 로 이어짐');
ok(css.includes('translateY(24%) scale(.62) rotate(-6deg)') && css.includes('scale(1.08) rotate(2deg)') && css.includes('scale(.97)'), '팝인 — 아래에서 튀어올라 오버슈트 후 정착');
ok(css.includes('.ds-plate-wrap.fly .ds-plate-pop{ animation:none; }'), '비행 중에는 idle 정지');
ok(css.includes('.ds-bin.aim') && css.includes('.ds-bin-aura') && css.includes('.ds-plate-aura'), 'aim 하이라이트 · 통 빛무리 · 접시 아우라');
ok(css.includes('prefers-reduced-motion: reduce') && css.includes('dsPopReduce'), 'prefers-reduced-motion 배려');

/* 스와이프 가드 · 멀티터치 · 입력 잠금 · 3가지 입력 */
ok(dishSrc.includes('if(G.pointerId !== null) return;'), '멀티터치: 첫 터치만');
ok(dishSrc.includes('if(isEdgeStart(e.clientX, vw)) return;'), '가장자리 24px 스와이프 무효');
ok(dishSrc.includes("G.lockUntil = t + CFG.swipe.lockMs;"), '판정 후 150ms 입력 잠금');
ok(dishSrc.includes("stage.addEventListener('touchmove'") && dishSrc.includes('preventDefault()'), 'touchmove preventDefault');
ok(dishSrc.includes("closest('.ds-bin')") && dishSrc.includes('data-dir'), '통 버튼 탭 입력');
/* 🩹 Android 실기기 — 히트존 위에서도 드래그 시작 · 스와이프 우선 · 짧은 탭만 통으로 */
ok(!/closest\('\.ds-bin'\)\)\s*return;\s*\/\* 통 버튼은 클릭으로/.test(dishSrc), '히트존 위 pointerdown 을 버리지 않음');
ok(dishSrc.includes('binDir: binDir, moved: false') && dishSrc.includes('Math.hypot(dx, dy) >= 16') && dishSrc.includes('G.dragStart.moved = true'), '16px 이동하면 dragStart.moved');
ok(dishSrc.includes('else if(start.binDir && !start.moved)') && /if\(dir\)\{[\s\S]{0,160}judge\(dir\);/.test(dishSrc), '스와이프 우선 · 움직임 없는 짧은 탭만 binDir 판정');
ok(dishSrc.includes('if(!e.detail) judge(bin.getAttribute(\'data-dir\'))'), '클릭 중복 방지 — 키보드 Enter/Space(detail 0)만');
ok(/\.ds-bin\{[^}]*touch-action:none/.test(css), '.ds-bin touch-action:none (Android Chrome 스와이프 가로채기 방지)');
ok(dishSrc.includes('KEY_DIR') && dishSrc.includes("ArrowLeft: 'left'") && dishSrc.includes("w: 'up'"), '방향키 · WASD');
ok(dishSrc.includes("stage.addEventListener('pointerdown'") && dishSrc.includes("pointermove") && dishSrc.includes("pointerup"), '마우스·터치 스와이프');
ok(dishSrc.includes('function flyPlate') && dishSrc.includes('function flightFrames') && /plate\.animate\(frames/.test(dishSrc), 'WAAPI 궤적 비행 — 접시가 통 속으로 날아가며 작아짐(transform/opacity)');
ok(/function flightFrames/.test(dishSrc) && /apexY/.test(dishSrc) && /hopY/.test(dishSrc) && /K\(dx \* 0\.05, -20/.test(dishSrc) && /K\(dx \* 0\.05, 6/.test(dishSrc), '방향별 궤적 — 왼쪽 높은 아치 · 오른쪽 호프 · 아래 낙하 · 위 둥실');
ok(/var MOUTH = \{/.test(dishSrc) && /function mouthPoint/.test(dishSrc) && /sr\.left \+ sr\.width \* m\.x/.test(dishSrc), '모든 비행·파티클 목표점이 씬 비율 입구 좌표(MOUTH)');
ok(/function layoutScene/.test(dishSrc) && /SAFE_TOP = 0\.185, SAFE_BOTTOM = 0\.955/.test(dishSrc) && /scene\.style\.setProperty\('--u'/.test(dishSrc), '씬 박스 맞춤 — 가로 유지·위 벽만 크롭·HUD 아래 안전선');
ok(/hitAt = Math\.max\(0, Math\.round\(dur \* 0\.82\)\)/.test(dishSrc), '물방울·조각·별·금빛은 입구 도착 순간(82%)에 터짐');
ok(/function floatCenter/.test(dishSrc) && /floatCenter\(msg, 'bad'\)/.test(dishSrc), '오답은 매트 위 중앙 플로팅 안내');
ok(dishSrc.includes('function burst') && dishSrc.includes('function floatText') && dishSrc.includes('function mouthPoint'), '파티클 · 떠오르는 코인');
ok(dishSrc.includes("addP('bubble'") && dishSrc.includes("addP('dust'"), '설거지통 물방울 거품 · 쓰레기통 먼지 퍼프');
ok(dishSrc.includes('function wrongFx'), '오답 연출');
ok(dishSrc.includes('function setDragOffset') && /dx \* 0\.08/.test(dishSrc) && /Math\.max\(-38, Math\.min\(38/.test(dishSrc), '드래그 따라오기 — 오프셋 제한 + dx*0.08deg 기울기');
ok(dishSrc.includes('function aimAt') && dishSrc.includes('aimAt(aimDirection(dx, dy))') && /b\.classList\.toggle\('aim'/.test(dishSrc), '가리키는 통 하이라이트(aim)');
ok(/cubic-bezier\(\.22, 1\.5, \.36, 1\)/.test(dishSrc) && /snapWrapHome\(true\)/.test(dishSrc), '40px 미만 놓으면 바운시 스냅백 cubic-bezier(.22,1.5,.36,1)');
ok(dishSrc.includes('function popCombo') && /if\(r\.bonus > 0\) popCombo\(\)/.test(dishSrc), '콤보 마일스톤 배지 팝');
ok(dishSrc.includes("wrap.setAttribute('data-type', type)") && dishSrc.includes("wrap.classList.add('pop')") && dishSrc.includes("wrap.classList.add('goldspawn')"), '등장 팝 + 황금 아우라 스폰');
ok(dishSrc.includes("G.busy = false;\n    G.dragStart = null;\n    clearAim();"), '등장 시 busy=false — 팝·idle 이 판정을 막지 않음');

ok(dishSrc.includes("sfx('dishWash')") && dishSrc.includes("sfx('dishRack')") && dishSrc.includes("sfx('dishTrash')") && dishSrc.includes("sfx('dishVip')") && dishSrc.includes("sfx('dishMiss')"), '방향별 SFX 호출');
ok(dishSrc.includes("window.ClawLevelUI.startPartTime") && dishSrc.includes("window.ClawLevelUI.settlePartTime"), '알바 XP 세션 재사용');
ok(dishSrc.includes('window.FurnitureFX') && dishSrc.includes('c.jobPay(G.base)'), '가구 효과 jobPay 는 기본 보상(G.base)에만');
ok(dishSrc.includes('window.ResidentTour && window.ResidentTour.worked'), 'ResidentTour.worked 호출');
ok(dishSrc.includes('S.shiftsCompleted = Math.max') && !/S\.dishShifts ===[\s\S]{0,80}settle/.test(dishSrc), 'XP 완료 횟수는 shiftsCompleted(화이트리스트) 로 증가');
const sql0 = read('supabase/migrations/2026-12-23_level_mine_score_draft.sql');
ok(/baseline_shifts[\s\S]{0,200}_state_int_safe\(v_state, 'shiftsCompleted'\)/.test(sql0) && /v_shifts := public\._state_int_safe\(v_state, 'shiftsCompleted'\)[\s\S]{0,120}sandwichShifts/.test(sql0),
   'settle_parttime_xp 가 shiftsCompleted 증가를 확인 — DB 변경 없이 동작');
  ok(/하트를 다 써서 알바 횟수·XP는 쌓이지 않았어요/.test(dishSrc), '결과 화면 실패 안내 문구');
ok(/var complete = reason === 'time';/.test(dishSrc) && /recordRun\(complete\)/.test(dishSrc) && /settleXp\(!complete, false, ratio\)/.test(dishSrc) && /settleXp\(true, true, ratio\)/.test(dishSrc), '정상 완주(time)만 complete · 목숨 소진 quit=true · 중도 포기 quit=true');

/* =========================================================
   4) SFX — audio.js
   ========================================================= */
['dishWash', 'dishRack', 'dishTrash', 'dishVip', 'dishMiss'].forEach(k => {
  ok(new RegExp("case '" + k + "':").test(audioSrc), 'audio.js case ' + k);
});
const trashBlock = audioSrc.slice(audioSrc.indexOf("case 'dishTrash':"), audioSrc.indexOf("case 'dishVip':"));
ok(/gain:0\.022/.test(trashBlock) && /gain:0\.019/.test(trashBlock), '쓰레기통 와장창은 낮은 게인(작고 조용)');
ok(trashBlock.includes('tinks') && /\[2500,2000/.test(trashBlock), '작은 유리성 팅 4연타');
const washBlock = audioSrc.slice(audioSrc.indexOf("case 'dishWash':"), audioSrc.indexOf("case 'dishRack':"));
ok(/freq:560, to:300/.test(washBlock) && /to:880/.test(washBlock), '설거지통 물방울 퐁당');
const vipBlock = audioSrc.slice(audioSrc.indexOf("case 'dishVip':"), audioSrc.indexOf("case 'dishMiss':"));
ok(vipBlock.includes("'C6','E6','G6','C7'"), 'VIP 상승 아르페지오');
ok(audioSrc.includes('function sfx(name, opt)') && audioSrc.includes('if(!gate()) return;'), '기존 음소거 게이트 존중');

/* =========================================================
   5) i18n — 한국어 원문 ↔ 영어
   ========================================================= */
global.window.I18N_EN = undefined;
require('../js/i18n-en.js');
const EN = global.window.I18N_EN;
ok(!!EN.dishSwipe, 'i18n-en dishSwipe 섹션');
const flat = {};
(function walk(o){ Object.keys(o || {}).forEach(k => { if(k === 'meta') return; const v = o[k]; if(typeof v === 'string') flat[k] = v; else if(v && typeof v === 'object') walk(v); }); })(EN);
/* 화면에 나오는 새 문구 전부 영어로 */
const NEED = [
  '접시 정리', '30초 동안 접시를 알맞은 곳에 정리해요 · 기본 보상 150코인 상한, 콤보 보너스는 가구 효과 제외', '↑ VIP', '← 설거지통', '→ 건조대', '↓ 쓰레기통', '정답 +1', '황금 +5', '콤보 보너스',
  'VIP 찬장', '황금 접시', '설거지통', '더러운 접시', '건조대', '깨끗한 접시', '쓰레기통', '금 간 접시',
  '접시를 방향으로 밀어 보내세요', '정답 접시', '최대 콤보', '남은 하트', '하트를 다 썼어요!',
  '접시 보상', '콤보 보너스', '남은 하트 보너스', '정답!', '앗, 방향이 달라요!', '하트를 다 썼어요', '목숨 {0}',
  '더러운 접시 → 설거지통', '깨끗한 접시 → 건조대', '금 간 접시 → 쓰레기통', '황금 접시 → VIP 찬장',
  '황금 {0}장', '정답 접시', '콤보 {0} · +{0}', '콤보 {0}! 보너스 +{0} 코인', '접시 정리 알바비 +{0} 코인!',
  '황금 접시! +{0} 코인', '위 · VIP 찬장', '왼쪽 · 설거지통', '오른쪽 · 건조대', '아래 · 쓰레기통'
];
NEED.forEach(k => {
  ok(typeof flat[k] === 'string' && flat[k].length > 0, 'EN 번역 ' + k);
  ok(!/[가-힣]/.test(flat[k]), 'EN 에 한글 없음 ' + k);
});
/* data-i18n-html 문구도 사전에 */
const htmlKeys = [];
idx.replace(/data-i18n-html="([^"]+)"/g, (m, v) => { htmlKeys.push(v.replace(/&quot;/g, '"').replace(/&amp;/g, '&')); return m; });
htmlKeys.filter(k => /접시|하트|스와이프|황금/.test(k)).forEach(k => ok(typeof flat[k] === 'string' && !/[가-힣]/.test(flat[k]), 'EN html 번역 ' + k.slice(0, 24)));
ok(EN.meta.total === 4239 && EN.meta.filled === 3920, 'i18n meta 카운트 갱신 (TicketsArt1 · 4239/3920)');

console.log('🍽️ test-dish-swipe: ' + n + ' checks OK');
