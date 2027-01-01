/* 🧮 광산 점수 계산 공식 표기 3곳 + a3 신규 12종 재능·성격 명시 매핑 검증
   실행: node scripts/test-mine-score-guide.cjs
   · 정산 팝업 계산 내역(js/mine.js paintScoreCalc · css/mine.css .mn-sum-calc · index.html #mnSumCalc)
   · 명예의 전당 광산 점수 탭 공식 1줄(js/cloud.js · css/cloud.css .rk-score-formula, 점수 탭에서만)
   · 광산 도움말 점수 계산 블록(js/mine.js guideHTML)
   · EN 번역(js/i18n-en.js mineScoreGuide) · 캐시버스터 MineScoreGuide1(index.html)
   · js/mine-data.js TALENT_OF — a3 신규 12종 추가 · 기존 184종 무변경 · 4성 12재능 커버
   · js/partner-dialogues.js OF — a3 신규 12종 + pini_pink·gipi_butter 추가 · 기존 159종 무변경 */
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* ── 1) 점수 공식 순수 계산 — 공식 변경 없음 ── */
const S = require('../js/mine-score.js');
const base = S.fromMineSummary({ deep: 100, loot: 10, rare: 2, relic: 1 });
ok(S.baseScore(base) === 290, '깊이×2 + 원석×2 + 무지개×20 + 유물×30 = 290');
ok(S.finalScore(base, 0) === 290 && S.finalScore(base, 12) === 324 && S.finalScore(base, 24) === 359, '토파즈 보너스 소수 버림');
ok(S.finalScore({ depth: 0, ore: 0, rainbow: 0, relic: 0 }, 12) === 0, '모두 0이면 0점');
ok(S.baseScore({ depth: 1, ore: 0, rainbow: 1, relic: 1 }) === 52, '깊이 1m=2 · 무지개=20 · 유물=30');

/* ── 2) index.html — 정산 팝업 계산 줄 + 캐시버스터 ── */
const idx = read('index.html');
ok(idx.includes('<p class="mn-sum-calc" id="mnSumCalc" hidden></p>'), 'index.html #mnSumCalc');
ok(idx.indexOf('id="mnSumCalc"') > idx.indexOf('id="mnSumScoreRow"') && idx.indexOf('id="mnSumCalc"') < idx.indexOf('id="mnSumAcc"'),
   '#mnSumCalc — 이번 판 점수(row) 아래 · 장신구 보너스(acc) 위');
/* 2026-12-24 CitrineMat1 — 황수정 귀걸이 재료 판매 보너스·용어 통일로 mine.css · mine-data.js · mine.js · workshop-mine.js · mine-link.js · i18n-en.js 갱신 */
const BUSTERS = {
  'css/mine.css': 'SubClean1', 'css/cloud.css': 'MineScoreGuide1', 'js/cloud.js': 'JanBan1',
  'js/i18n-en.js': 'ConfessDex1', 'js/mine-data.js': 'Confess1', 'js/mine.js': 'B8Dec28',
  'js/partner-dialogues.js': 'MineScoreGuide1'
};
Object.keys(BUSTERS).forEach(f => {
  ok(new RegExp(f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\?v=' + BUSTERS[f]).test(idx), '캐시버스터 MineScoreGuide1 ' + f);
});
ok(/js\/mine-score\.js\?v=BalPolish1/.test(idx) && /js\/workshop-mine\.js\?v=AccRate1/.test(idx) && /js\/mine-link\.js\?v=AccRate1/.test(idx),
   '변경 파일 BalPolish1/mine-link MineP3Live1 · 변경 없는 workshop-mine 기존 캐시버스터 유지');
ok(!/css\/mine\.css\?v=MineAcc12/.test(idx) && !/js\/mine\.js\?v=MineAcc12/.test(idx) && !/js\/cloud\.js\?v=BagSync1/.test(idx) && !/js\/i18n-en\.js\?v=MineAcc12/.test(idx) && !/js\/cloud\.js\?v=MineScoreGuide1/.test(idx) && !/js\/i18n-en\.js\?v=PresetOreEx1/.test(idx),
   '캐시버스터 후퇴 없음');

/* ── 3) mine.js — 정산 계산 내역 · 도움말 점수 계산 ── */
const mine = read('js/mine.js');
ok(mine.includes('function paintScoreCalc(d)') && mine.includes('paintScoreCalc(d);'), 'paintScoreCalc 정의·호출');
ok(mine.includes("if(deep) parts.push('<span>' + esc('깊이 ' + deep + 'm×2=' + fmt(deep * 2)) + '</span>');"), '깊이 항');
ok(mine.includes("if(ore) parts.push('<span>' + esc('원석 ' + ore + '×2=' + fmt(ore * 2)) + '</span>');"), '원석 항');
ok(mine.includes("if(rainbow) parts.push('<span>' + esc('무지개 ' + rainbow + '×20=' + fmt(rainbow * 20)) + '</span>');"), '무지개 항');
ok(mine.includes("if(relic) parts.push('<span>' + esc('유물 ' + relic + '×30=' + fmt(relic * 30)) + '</span>');"), '유물 항');
ok(mine.includes("var pct = accBonusPct(11);") && mine.includes("var mult = Math.round((1 + pct / 100) * 1000) / 1000;") &&
   mine.includes("'<small>' + esc('(소수 버림)') + '</small>'"), '토파즈 보너스 배수 · 소수 버림 표기');
ok(mine.includes("esc(d.score == null ? '…' : fmt(Math.max(0, Math.floor(Number(d.score) || 0))))"),
   '마지막 결과는 이번 판 점수(d.score) 그대로 — 표시 숫자와 일치');
ok(mine.includes("if(!d || d.practice){ el.hidden = true; el.innerHTML = ''; return; }"), '연습 지형은 계산 줄 숨김');
ok(mine.includes("if(!parts.length) parts.push('<span>' + esc('깊이 0') + '</span>');"), '모두 0일 때 깊이 0');
/* 도움말 — 점수 계산 섹션 1블록 */
ok(mine.includes("'<h3>점수 계산</h3>' +"), '도움말 점수 계산 제목');
ok(mine.includes("'<p>점수 = 깊이×2 + 일반 원석×2 + 무지개 원석×20 + 유물×30</p>' +"), '도움말 공식');
ok(mine.includes("'<p>깊이 1m당 2점 · 일반 원석 2점 · 무지개 원석 20점 · 유물 30점</p>' +"), '도움말 항별 점수');
ok(mine.includes("'<p>토파즈 브로치 착용 시 최종 점수에 보너스 % 적용 (소수점 버림)</p>' +"), '도움말 토파즈 보괘');
ok(mine.includes("'<p>' + esc('광산 XP = 기본 점수 ÷ 50 (가넷 귀걸이 +% 적용 · 토파즈 브로치 제외 · 0점=0 XP)') + '</p>' +"), '도움말 광산 XP = 기본 점수 ÷ 50');
ok(mine.indexOf('<h3>점수 계산</h3>') > mine.indexOf('<h3>지역 기믹</h3>') && mine.indexOf('<h3>점수 계산</h3>') < mine.indexOf("'<h3>블록</h3><ul>'"),
   '도움말 섹션 순서 — 지역 기믹 다음 · 블록 앞');
/* 시뮬레이션 — 100m·원석 10·무지개 2·유물 1 (토파즈 5강 +12%) */
{
  const d = { deep: 100, loot: 10, rare: 2, relic: 1 };
  const parts = [];
  if (d.deep) parts.push('깊이 ' + d.deep + 'm×2=' + (d.deep * 2));
  if (d.loot) parts.push('원석 ' + d.loot + '×2=' + (d.loot * 2));
  if (d.rare) parts.push('무지개 ' + d.rare + '×20=' + (d.rare * 20));
  if (d.relic) parts.push('유물 ' + d.relic + '×30=' + (d.relic * 30));
  const sum = d.deep * 2 + d.loot * 2 + d.rare * 20 + d.relic * 30;
  const mult = Math.round((1 + 12 / 100) * 1000) / 1000;
  const txt = parts.join(' + ') + ' = ' + sum + ' → ×' + mult + ' = ' + S.finalScore(S.fromMineSummary(d), 12) + ' (소수 버림)';
  ok(txt === '깊이 100m×2=200 + 원석 10×2=20 + 무지개 2×20=40 + 유물 1×30=30 = 290 → ×1.12 = 324 (소수 버림)', '계산 줄 텍스트 예시 일치');
}

/* ── 4) cloud.js — 명예의 전당 광산 점수 탭 공식 1줄 (점수 탭 전용) ── */
const cloud = read('js/cloud.js');
ok(cloud.includes('if (scoreTab) html += \'<p class="rk-score-formula">점수 = 깊이×2 + 원석×2 + 무지개×20 + 유물×30 (+토파즈)</p>\';'),
   '명예의 전당 공식 1줄 (scoreTab 조건)');
const pFormula = cloud.indexOf('rk-score-formula');
const pTabsEnd = cloud.indexOf("html += '</div>';\n    /* 🧮 광산 점수 탭에서만");
ok(pTabsEnd > 0 && pFormula > pTabsEnd && pFormula < cloud.indexOf('if (curLoading && !curData)'), '공식은 탭 아래 · 목록 위');
ok((cloud.match(/rk-score-formula/g) || []).length === 1, '공식은 한 곳에서만 렌더');
const cssCloud = read('css/cloud.css');
ok(cssCloud.includes('.rk-score-formula{') && cssCloud.includes('word-break:keep-all') && cssCloud.includes('overflow-wrap:anywhere'), 'cloud.css 공식 칩 스타일');
const cssMine = read('css/mine.css');
ok(cssMine.includes('.mn-sum-calc{') && cssMine.includes('.mn-sum-calc[hidden]') && cssMine.includes('.mn-sum-calc span{ white-space:nowrap; }'), 'mine.css 계산 줄 스타일');

/* ── 5) i18n-en — 모든 새 문구 영문 ── */
delete global.window;
global.window = global;
delete global.I18N_EN;
require('../js/i18n-en.js');
const EN = global.I18N_EN.mineScoreGuide || {};
const EN_EXPECT = {
  '점수 계산': 'Score',
  '점수 = 깊이×2 + 일반 원석×2 + 무지개 원석×20 + 유물×30': 'Score = Depth×2 + Ore×2 + Rainbow Ore×20 + Relic×30',
  '깊이 1m당 2점 · 일반 원석 2점 · 무지개 원석 20점 · 유물 30점': '2 pts per 1 m of depth · 2 per ore · 20 per rainbow ore · 30 per relic',
  '토파즈 브로치 착용 시 최종 점수에 보너스 % 적용 (소수점 버림)': 'Topaz Brooch adds its bonus % to the final score (rounded down)',
  '점수 = 깊이×2 + 원석×2 + 무지개×20 + 유물×30 (+토파즈)': 'Score = Depth×2 + Ore×2 + Rainbow×20 + Relic×30 (+Topaz)',
  '깊이 {0}m×2={0}': 'Depth {0}m×2={0}',
  '원석 {0}×2={0}': 'Ore {0}×2={0}',
  '무지개 {0}×20={0}': 'Rainbow {0}×20={0}',
  '유물 {0}×30={0}': 'Relic {0}×30={0}',
  '깊이 0': 'Depth 0',
  '(소수 버림)': '(rounded down)',
  '광산 XP = 기본 점수 ÷ 50 (가넷 귀걸이 +% 적용 · 토파즈 브로치 제외 · 0점=0 XP)': 'Mine XP = base score ÷ 50 (Garnet Earrings +% applied · Topaz Brooch excluded · 0 pts = 0 XP)'
};
Object.keys(EN_EXPECT).forEach(k => ok(EN[k] === EN_EXPECT[k], 'EN ' + k));

/* ── 6) js/mine-data.js TALENT_OF — a3 신규 12종 ── */
function loadMineData(src) {
  const ctx = { console };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return ctx.MineData;
}
const MD = loadMineData(read('js/mine-data.js'));
const T = MD.TALENT_OF;
const A3_NEW = ['drizzle_tadpole', 'dew_snail', 'dew_axolotl', 'maple_koala', 'frost_crane', 'mist_chinchilla',
                'moss_golem', 'gale_wolf_pup', 'pearl_shell_bunny', 'stardust_bat', 'aurora_reindeer', 'sunset_haetae'];
const TALENT_EXPECT = {
  aurora_reindeer: 9, sunset_haetae: 6,
  drizzle_tadpole: 4, dew_snail: 1, dew_axolotl: 2, maple_koala: 8, frost_crane: 5,
  mist_chinchilla: 7, moss_golem: 0, gale_wolf_pup: 3, pearl_shell_bunny: 10, stardust_bat: 11
};
ok(Object.keys(T).length === 222, 'TALENT_OF 222종 (196 + 양복점 14 + 고백 연습실 12)');
A3_NEW.forEach(id => ok(T[id] === TALENT_EXPECT[id], 'TALENT_OF ' + id + ' → ' + TALENT_EXPECT[id] + ' ' + MD.TALENTS[T[id]].name));
ok(!('pini_pink' in T) && !('gipi_butter' in T), '기념 인형 2종은 TALENT_OF 제외 유지');
/* 기존 184종 무변경 (삽입 전 목록 해시 — 2026-12-23 MineAcc12 기준) */
{
  const rest = {};
  Object.keys(T).forEach(k => { if (!A3_NEW.includes(k) && !/^(lt|cfr)_/.test(k)) rest[k] = T[k]; });
  const h = crypto.createHash('sha256').update(Object.keys(rest).sort().map(k => k + ':' + rest[k]).join(',')).digest('hex');
  ok(Object.keys(rest).length === 184 && h === 'e3cacab6900eb3de575d7029bacb3610130084db92633a4309f7f91311eac0e9', '기존 TALENT_OF 184종 무변경');
}
/* 재능 분포 고르게 (12종 16~20종 · 222종 평균 18.5 · 양복점·고백 연습실은 확정 4종 재능에 배정) */
{
  const cnt = {};
  Object.keys(T).forEach(k => { cnt[T[k]] = (cnt[T[k]] || 0) + 1; });
  for (let i = 0; i < 12; i++) ok((cnt[i] || 0) >= 16 && (cnt[i] || 0) <= 20, '재능 ' + i + ' 분포 적정 (' + (cnt[i] || 0) + ')');
}
/* 양복점 14종 — 확정 재능 4종 (10 연금술사 4 · 8 천재 전략가 4 · 2 행운의 손 3 · 11 별을 읽는 자 3) */
{
  const LT = {
    10: ['lt_button_chick', 'lt_skein_lamb', 'lt_shoes', 'lt_bowtie'],
    8: ['lt_chalk', 'lt_pattern_dachshund', 'lt_beret_bear', 'lt_scissor_raccoon'],
    2: ['lt_pincushion_cat', 'lt_sewing_hamster', 'lt_apron_rabbit'],
    11: ['lt_count_fox', 'lt_starcloak_swan', 'lt_little_tailor']
  };
  const want = Object.keys(LT).flatMap(k => LT[k]);
  const have = Object.keys(T).filter(k => k.startsWith('lt_'));
  ok(have.length === 14 && want.length === 14 && want.every(id => have.includes(id)), '양복점 14종 전부 배정');
  Object.keys(LT).forEach(k => LT[k].forEach(id => ok(T[id] === +k, '양복점 재능 ' + id + ' → ' + k + ' ' + MD.TALENTS[k].name)));
}
/* 고백 연습실 12종 — 확정 재능 4종 (3 기적의 주인공 3 · 5 시간 여행자 3 · 9 보물 사냥꾼 3 · 6 불굴의 용사 3) */
{
  const CFR = {
    3: ['cfr_mic', 'cfr_stove', 'cfr_bear'],
    5: ['cfr_letter', 'cfr_paper', 'cfr_crab'],
    9: ['cfr_daisy', 'cfr_parrot', 'cfr_kangaroo'],
    6: ['cfr_sloth', 'cfr_flamingo', 'cfr_giraffe']
  };
  const want = Object.keys(CFR).flatMap(k => CFR[k]);
  const have = Object.keys(T).filter(k => k.startsWith('cfr_'));
  ok(have.length === 12 && want.length === 12 && want.every(id => have.includes(id)), '고백 연습실 12종 전부 배정');
  Object.keys(CFR).forEach(k => CFR[k].forEach(id => ok(T[id] === +k, '고백 연습실 재능 ' + id + ' → ' + k + ' ' + MD.TALENTS[k].name)));
}
/* 4성(시크릿 · 기념 제외) 12개 재능 모두 최소 1종 */
{
  const FOUR = ['mainecoon', 'aurora_fox', 'cherry_deer', 'golden_potato_fairy', 'claw_raccoon_boss', 'coin_fairy',
    'rainbow_alpaca', 'strawberry_parfait_princess', 'milkyway_dream_fairy', 'dreamcatcher_owl', 'ancient_crystal_dragon',
    'guardian_phoenix', 'xmas_angel', 'lmd_moa', 'aurora_reindeer', 'sunset_haetae', 'food_royal_tea_rabbit'];
  const cov = {};
  FOUR.forEach(id => { const k = T[id]; if (typeof k === 'number') cov[k] = (cov[k] || 0) + 1; });
  for (let i = 0; i < 12; i++) ok((cov[i] || 0) >= 1, '4성 재능 ' + i + ' ' + MD.TALENTS[i].name + ' ≥ 1종');
  ok(T.aurora_reindeer === 9 && T.sunset_haetae === 6, '4성 비어 있던 재능 9·6 1:1 채움');
}
/* 기존 id 글자로 재능을 돌리던 임시 배정과 달라졌는지 — 새 12종은 전부 표에 존재 */
A3_NEW.forEach(id => ok(typeof T[id] === 'number' && !!MD.TALENTS[T[id]], 'talentOf 명시 ' + id));

/* ── 7) js/partner-dialogues.js OF — a3 신규 12종 + 기념 2종 성격 명시 ── */
function loadPartner(src) {
  const ctx = { console };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return ctx.ClawPartner;
}
const PT = loadPartner(read('js/partner-dialogues.js'));
const OF = PT.OF;
const P_NEW = ['pini_pink', 'gipi_butter'].concat(A3_NEW);
const P_EXPECT = {
  pini_pink: 'p01', gipi_butter: 'p06',
  drizzle_tadpole: 'p04', dew_snail: 'p05', dew_axolotl: 'p07', maple_koala: 'p07', frost_crane: 'p02',
  mist_chinchilla: 'p03', moss_golem: 'p08', gale_wolf_pup: 'p11', pearl_shell_bunny: 'p12',
  stardust_bat: 'p10', aurora_reindeer: 'p09', sunset_haetae: 'p08'
};
ok(Object.keys(OF).length === 173, 'OF 173종 (159 + 14)');
P_NEW.forEach(id => ok(OF[id] === P_EXPECT[id], 'OF ' + id + ' → ' + P_EXPECT[id]));
P_NEW.forEach(id => ok(OF[id] && PT.LINES[OF[id]] && PT.LINES[OF[id]].length === 25, '성격 대사 25종 연결 ' + id));
/* 기존 159종 무변경 (2026-12-23 MineAcc12 기준 해시) */
{
  const rest = {};
  Object.keys(OF).forEach(k => { if (!P_NEW.includes(k)) rest[k] = OF[k]; });
  const h = crypto.createHash('sha256').update(Object.keys(rest).sort().map(k => k + ':' + rest[k]).join(',')).digest('hex');
  ok(Object.keys(rest).length === 159 && h === '8516ac72618b9a825dd120dbb6a8db774bde16154414b1e2819d6d9e428ec956', '기존 OF 159종 무변경');
}
/* 한쪽으로 쏠리지 않게 — 성격별 14~15종 */
{
  const cnt = {};
  Object.keys(OF).forEach(k => { cnt[OF[k]] = (cnt[OF[k]] || 0) + 1; });
  for (let i = 1; i <= 12; i++) {
    const key = 'p' + (i < 10 ? '0' : '') + i;
    ok((cnt[key] || 0) >= 14 && (cnt[key] || 0) <= 15, '성격 ' + key + ' 분포 (' + (cnt[key] || 0) + ')');
  }
}

console.log('PASS ' + n + ' checks');
