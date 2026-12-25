/* 🍑 모모 초안 (2026-12-23) — 광산 점수제 · 주간 랭킹 순수 계산 모듈
   확정: 점수 = 깊이×2 + 일반 원석×2 + 무지개 원석×20 + 유물×30 (런 내 상한 없음)
   주간 랭킹 = 주간 최고 1회 · 월요일 00:00 KST 리셋 · 게스트 공식 랭킹 제외
   장신구: XP 보너스와 점수 보너스 분리, 각 5강 +12% · 출전 인형 착용분만 · 시작 시 고정
   중복 감쇠 100/60/40% (같은 종류, 큰 순서) — 생활 장신구는 감쇠 없음(mine-data scales) */
(function (global) {
  'use strict';

  var ACC_DECAY = [1, 0.6, 0.4];
  /* 신규 장신구 2종 정의 (2026-12-23 확정 — js/mine-data.js ACC[10]·ACC[11] 과 같은 값)
     · ACC[10] = 가넷 귀걸이 → 광산 경험치 (t=10)
     · ACC[11] = 토파즈 브로치 → 광산 점수 (t=11) */
  var XP_ACC = { t: 10, name: '가넷 귀걸이', kind: 'mine', label: '광산 경험치', unit: '%',
                 scales: [2, 4, 6, 8, 10, 12] };
  var SCORE_ACC = { t: 11, name: '토파즈 브로치', kind: 'mine', label: '광산 점수', unit: '%',
                    scales: [2, 4, 6, 8, 10, 12] };

  function baseScore(run) {
    run = run || {};
    var n = function (v) { return Math.max(0, Math.floor(Number(v) || 0)); };
    return n(run.depth) * 2 + n(run.ore) * 2 + n(run.rainbow) * 20 + n(run.relic) * 30;
  }

  /* 출전 인형이 착용한 같은 종류 장신구 값 목록 → 감쇠 합산 % (100/60/40, 4번째부터 0) */
  function decayedBonusPct(values) {
    var vals = (values || []).map(function (v) { return Number(v) || 0; })
      .sort(function (a, b) { return b - a; });
    var sum = 0;
    for (var i = 0; i < vals.length; i++) sum += vals[i] * (ACC_DECAY[i] || 0);
    return Math.round(sum * 100) / 100;
  }

  /* 최종 점수: 기본 점수에 점수 장신구 보너스 적용 (시작 시 고정한 보너스 %를 넘긴다) */
  function finalScore(run, scoreBonusPct) {
    return Math.floor(baseScore(run) * (1 + (Number(scoreBonusPct) || 0) / 100));
  }
  /* 광산 XP (2026-12-25 변경) = 기본 점수(baseScore, 토파즈 브로치 적용 전) ÷ 50 × (1 + 가넷 귀걸이 XP 보너스%)
     · 서버 public.submit_mine_run 과 같은 식: round((v_base / 50.0) * (1 + v_sess.xp_bonus / 100.0), 2)
     · 토파즈 브로치(점수 보너스)는 XP에 적용하지 않는다 — 반드시 기본 점수를 넘긴다
     · 0점은 0 XP · 소수 둘째 자리 반올림 (numeric(12,2)와 동일) */
  function mineXp(baseScore, xpBonusPct) {
    var b = Math.max(0, Number(baseScore) || 0);
    if (b <= 0) return 0;
    return Math.round(((b / 50) * (1 + (Number(xpBonusPct) || 0) / 100)) * 100) / 100;
  }
  /* mine.js 종료 요약({deep, loot, rare, relic}) → 점수 입력 어댑터.
     loot는 상자 보석 포함 일반 원석 합계 — '일반 원석' 정의로 그대로 쓴다. */
  function fromMineSummary(summary) {
    summary = summary || {};
    return { depth: summary.deep, ore: summary.loot, rainbow: summary.rare, relic: summary.relic };
  }

  /* 주간 키: 해당 주 월요일 날짜(KST) 'YYYY-MM-DD'. 월요일 00:00 KST 리셋과 같은 경계 */
  function weekKeyKst(date) {
    var kst = new Date((date ? date.getTime() : Date.now()) + 9 * 3600 * 1000);
    var dow = kst.getUTCDay();               /* KST 기준 요일 (0=일) */
    var back = (dow + 6) % 7;                /* 월요일까지 되돌릴 일수 */
    kst.setUTCDate(kst.getUTCDate() - back);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return kst.getUTCFullYear() + '-' + p(kst.getUTCMonth() + 1) + '-' + p(kst.getUTCDate());
  }

  /* 정규 오픈 전 프리시즌: 주간 리셋 OFF, 누적 최고점('preseason').
     정규 오픈 때 이 스위치만 true로 켜면 월요일 00:00 KST 주간 리셋. */
  var WEEKLY_RESET_ENABLED = false;
  function rankingKey(date) {
    return WEEKLY_RESET_ENABLED ? weekKeyKst(date) : 'preseason';
  }

  /* 최고 1회: 현재 랭킹 기간(프리시즌 누적/주간) 기록 목록에서 최대 점수 1건 */
  function weeklyBest(runs, date) {
    var key = rankingKey(date), best = null;
    (runs || []).forEach(function (r) {
      if (!r || r.weekKey !== key) return;
      if (!best || r.score > best.score) best = r;
    });
    return best;
  }

  var api = { ACC_DECAY: ACC_DECAY, SCORE_ACC: SCORE_ACC, XP_ACC: XP_ACC,
              baseScore: baseScore, decayedBonusPct: decayedBonusPct,
              finalScore: finalScore, mineXp: mineXp, fromMineSummary: fromMineSummary,
              weekKeyKst: weekKeyKst, rankingKey: rankingKey,
              WEEKLY_RESET_ENABLED: WEEKLY_RESET_ENABLED, weeklyBest: weeklyBest };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.ClawMineScore = api;
})(typeof window !== 'undefined' ? window : globalThis);
