/* 🍑 모모 초안 테스트 — 레벨 B안 · 광산 점수제 순수 모듈 검증
   실행: node scripts/test-level-mine-score.cjs */
'use strict';
const assert = require('assert');
const L = require('../js/level-data.js');
const M = require('../js/mine-score.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

/* 레벨 곡선 */
ok(L.MAX_LEVEL === 50, '만렙 50');
ok(L.CUMULATIVE[50] === 48000, '누적 48,000XP');
ok(L.CUMULATIVE[40] === 12000, 'Lv40 = 12,000');
ok(L.CUMULATIVE[45] === 23200, 'Lv45 = 23,200');
for (let l = 2; l <= 50; l++) ok(L.CUMULATIVE[l] > L.CUMULATIVE[l - 1], '단조 증가 Lv' + l);
ok(L.levelOf(0).level === 1, '0XP = Lv1');
ok(L.levelOf(6990).level === 35, '도감 완성 하한 6,990 = Lv35');
ok(L.levelOf(8420).level === 37, '도감 완성 상한 8,420 = Lv37');
ok(L.levelOf(48000).maxed === true, '48,000 = 만렙');
ok(L.levelOf(999999).level === 50, '초과 XP도 Lv50 고정');

/* 소급: 확정 수집 100%만, 중복 id는 1회 */
const dolls = { a: { stars: 1 }, b: { stars: 2 }, c: { stars: 4 } };
ok(L.retroactiveXp(['a', 'b', 'c', 'a'], dolls) === 15 + 30 + 120, '소급 합산·중복 제외');
ok(L.retroactiveXp(['x'], dolls) === 0, '없는 id 무시');

/* 알바 성과 XP */
ok(L.partTimeXp(0.2, false) === 0, '30% 미만 0');
ok(L.partTimeXp(0.9, true) === 0, '중도포기 0');
ok(L.partTimeXp(0.5, false) === 2, '완료 2');
ok(L.partTimeXp(0.8, false) === 3, '잘함 3');
ok(L.partTimeXp(1, false) === 4, '완벽 4');

/* 광산 점수 공식 */
ok(M.baseScore({ depth: 100, ore: 10, rainbow: 2, relic: 1 }) === 200 + 20 + 40 + 30, '점수 공식');
ok(M.baseScore({}) === 0, '빈 런 0점');
ok(M.finalScore({ depth: 100, ore: 0, rainbow: 0, relic: 0 }, 12) === 224, '점수 보너스 +12%');
ok(M.mineXp(96, 0) === 1.92 && M.mineXp(1114, 0) === 22.28 && M.mineXp(2528, 0) === 50.56, '광산 XP = 기본 점수 ÷ 50 (소수 둘째 자리)');
ok(M.mineXp(1114, 12) === 24.95 && M.mineXp(96, 12) === 2.15, '가넷 귀걸이 +12% 적용 (1114→24.95 · 96→2.15)');
ok(M.mineXp(0, 12) === 0 && M.mineXp(-5, 12) === 0, '0점 = 0 XP');
ok(L.MINE_BASE_XP === 20 && L.MINE_XP_DIVISOR === 50, '호환 상수 MINE_BASE_XP 20 · 제수 50');
ok(M.baseScore(M.fromMineSummary({ deep: 100, loot: 10, rare: 2, relic: 1 })) === 290, 'mine.js 요약 어댑터');
ok(M.SCORE_ACC.scales[5] === 12 && M.XP_ACC.scales[5] === 12, '장신구 5강 각 +12%');

/* 중복 감쇠 100/60/40 */
ok(M.decayedBonusPct([12]) === 12, '1개 100%');
ok(M.decayedBonusPct([12, 12, 12]) === 12 + 7.2 + 4.8, '3개 감쇠 합산');
ok(M.decayedBonusPct([12, 12, 12, 12]) === 24, '4번째부터 0');

/* 주간 키 (월요일 KST) — 2026-12-23 수요일 → 2026-12-21 월요일 */
ok(M.weekKeyKst(new Date('2026-12-23T03:00:00+09:00')) === '2026-12-21', '주간 키 월요일');
ok(M.weekKeyKst(new Date('2026-12-21T00:00:00+09:00')) === '2026-12-21', '월요일 00:00 경계');
ok(M.WEEKLY_RESET_ENABLED === false && M.rankingKey(new Date('2026-12-23T03:00:00+09:00')) === 'preseason', '프리시즌 누적 키');
const best = M.weeklyBest([
  { weekKey: 'preseason', score: 100 }, { weekKey: 'preseason', score: 300 },
  { weekKey: '2026-12-14', score: 999 }], new Date('2026-12-23T03:00:00+09:00'));
ok(best && best.score === 300, '프리시즌 누적 최고 1회');

console.log('PASS ' + n + ' checks');

/* 실제 도감 전체 소급 합이 Lv35~37 (기념 2종 제외) */
global.window = global;
require('../js/data.js');
const all = CLAW_DATA.DOLLS.filter(d => d.grade !== 'memorial');
const byId = {}; all.forEach(d => byId[d.id] = d);
const total = L.retroactiveXp(all.map(d => d.id), byId);
const lv = L.levelOf(total).level;
ok(lv >= 35 && lv <= 37, '도감 완성 소급 ' + total + 'XP = Lv' + lv + ' (35~37)');
console.log('dex total', total, 'Lv' + lv, 'dolls', all.length);
