/* 🍑 모모 초안 (2026-12-23) — 유저 레벨 B안 · 순수 계산 모듈
   확정: 만렙 50 · 누적 48,000XP · 도감 완성 시 Lv35~37 · Lv40≈12,000 · Lv45≈23,200
   소급: 도감 확정 수집 XP 100%만 (과거 중복·알바·광산 제외)
   알바: 정산 시 성과 XP (중도포기/30% 미만 0 · 완료 2 · 잘함 3 · 완벽 4, 세션당 1회, 상한 없음)
   UI 연결·서버 지급은 피니 통합 단계에서 한다. 이 파일은 수치 정본 + 계산만 담당한다. */
(function (global) {
  'use strict';

  var MAX_LEVEL = 50;
  /* 누적 XP 앵커 (레벨: 누적XP). 사이는 선형 보간 후 반올림 — 단조 증가 보장 */
  var ANCHORS = [[1,0],[10,200],[20,1220],[30,4210],[35,6990],[37,8420],[40,12000],[45,23200],[50,48000]];
  var CUMULATIVE = [0]; /* index = 레벨, CUMULATIVE[1] = 0 */
  for (var lv = 1; lv <= MAX_LEVEL; lv++) {
    var a = ANCHORS[0], b = ANCHORS[ANCHORS.length - 1];
    for (var i = 0; i < ANCHORS.length - 1; i++) {
      if (lv >= ANCHORS[i][0] && lv <= ANCHORS[i + 1][0]) { a = ANCHORS[i]; b = ANCHORS[i + 1]; break; }
    }
    var t = b[0] === a[0] ? 0 : (lv - a[0]) / (b[0] - a[0]);
    CUMULATIVE[lv] = Math.round(a[1] + (b[1] - a[1]) * t);
  }
  CUMULATIVE[MAX_LEVEL] = 48000;

  /* 도감 확정 수집 XP — 등급별 해금 XP (소급·신규 동일) */
  var UNLOCK_XP = { 1: 15, 2: 30, 3: 60, 4: 120 };
  /* 광산 XP (2026-12-25 변경): 예전 정액 20 → 기본 점수(v_base) ÷ 50 × (1 + 가넷 귀걸이 %), 0점=0 XP, 소수 둘째 자리 반올림.
     서버 public.submit_mine_run 과 js/mine-score.js mineXp() 가 같은 식을 쓴다.
     MINE_BASE_XP = 20 · MINE_XP_DIVISOR = 50 은 예전 정액 값·제수 — 호환용으로만 남긴다(계산은 mineXp). */
  var MINE_BASE_XP = 20;
  var MINE_XP_DIVISOR = 50;
  /* 중간 보상 레벨 (피니 id 24: Lv42·45·48) */
  var REWARD_LEVELS = [42, 45, 48];

  /* 🎁 레벨 마일스톤 보상 정본 (2026-12-23 시은 님 확정 · 모모 초안 id=113 + Lv.10 '동네 꼬마' 추가)
     서버 public._level_rewards() 와 같은 값 — 배열/설정 기반이라 Lv.60~100 확장은 항목 추가만 하면 된다.
     · coins: 코인  · tickets: 초기화 티켓  · seeds: { 씨앗id: 수량 }
     · gems: 별빛 보석(workshop.stock.gem)  · rainbow: 무지개 원석(mine.rainbow)
     · awakenTicket: 각성 티켓(1장 = 각성 시 모자란 인형 1마리 대체 · 전 등급 · 실패 시에도 소모)
     · title: 레벨 전용 칭호 id (level_10 · level_30 · level_40 · level_50) */
  var LEVEL_REWARDS = [
    { level: 5,  coins: 100, seeds: { 1: 3 } },
    { level: 10, coins: 200, tickets: 1, title: 'level_10' },
    { level: 15, coins: 300, seeds: { 2: 3 } },
    { level: 20, coins: 500, tickets: 2, seeds: { 3: 2 } },
    { level: 25, coins: 800, gems: 3, seeds: { 4: 1 } },
    { level: 30, gems: 5, rainbow: 3, awakenTicket: 1, title: 'level_30' },
    { level: 35, gems: 8, rainbow: 5 },
    { level: 40, gems: 10, awakenTicket: 1, title: 'level_40' },
    { level: 42, gems: 10, rainbow: 5 },
    { level: 45, awakenTicket: 1, gems: 10 },
    { level: 48, awakenTicket: 1, rainbow: 10 },
    { level: 50, awakenTicket: 2, gems: 20, title: 'level_50' }
  ];
  var LEVEL_REWARD_LEVELS = LEVEL_REWARDS.map(function(r){ return r.level; });
  var LEVEL_TITLES = {
    level_10: { id: 'level_10', level: 10, name: '동네 꼬마',           en: 'Neighborhood Kid',          emoji: '🐤' },
    level_30: { id: 'level_30', level: 30, name: '마을의 단골손님',     en: 'Town Regular',              emoji: '🏡' },
    level_40: { id: 'level_40', level: 40, name: '골목길이 외운 얼굴', en: 'Familiar Face',             emoji: '🏮' },
    level_50: { id: 'level_50', level: 50, name: '마을이 기억하는 이름', en: 'Name the Town Remembers', emoji: '🌟' }
  };
  var AWAKEN_TICKET_NAME = '각성 티켓';
  function levelReward(level){
    level = Number(level) || 0;
    for (var i = 0; i < LEVEL_REWARDS.length; i++) if (LEVEL_REWARDS[i].level === level) return LEVEL_REWARDS[i];
    return null;
  }
  /* level 까지 달성한 마일스톤 목록 */
  function reachedRewards(level){
    level = Number(level) || 0;
    return LEVEL_REWARDS.filter(function(r){ return r.level <= level; });
  }
  /* level 까지 달성했지만 아직 안 받은 마일스톤 목록 — claimed 는 서버 level_reward_claims(레벨 배열) */
  function unclaimedRewards(level, claimed){
    var got = {};
    (claimed || []).forEach(function(lv){ got[Number(lv)] = true; });
    return reachedRewards(level).filter(function(r){ return !got[r.level]; });
  }

  function levelOf(xp) {
    xp = Math.max(0, Number(xp) || 0);
    var level = 1;
    for (var l = 2; l <= MAX_LEVEL; l++) { if (xp >= CUMULATIVE[l]) level = l; else break; }
    var cur = CUMULATIVE[level];
    var next = level >= MAX_LEVEL ? null : CUMULATIVE[level + 1];
    return { level: level, xp: xp, intoLevel: xp - cur,
             needForNext: next === null ? 0 : next - xp,
             span: next === null ? 0 : next - cur, maxed: level >= MAX_LEVEL };
  }

  /* 소급 XP: 확정 수집(도감에 등록된 종)만 100%. foundIds=등록된 인형 id 목록,
     dollsById={id:{stars}} — 중복 보유·과거 알바/광산은 세지 않는다. */
  function retroactiveXp(foundIds, dollsById) {
    var seen = {}, sum = 0;
    (foundIds || []).forEach(function (id) {
      if (seen[id]) return; seen[id] = true;
      var d = dollsById && dollsById[id];
      if (d) sum += UNLOCK_XP[d.stars] || 0;
    });
    return sum;
  }

  /* 알바 성과 XP — 정산 시 1회. ratio=성과 비율(0~1), quit=중도포기.
     구간 경계(완료/잘함/완벽)는 초안값 — 피니 통합 시 알바 판정 등급과 맞춰 확정한다. */
  function partTimeXp(ratio, quit) {
    if (quit || !(ratio >= 0.3)) return 0;
    if (ratio >= 0.95) return 4;  /* 완벽 */
    if (ratio >= 0.7) return 3;   /* 잘함 */
    return 2;                     /* 완료 */
  }

  /* 정원 수확 XP — 시은 님 확정 (2026-12-23): 일반 0.1 · 중급 0.33 · 고급 1.25 · 희귀 4
     서버 public._garden_harvest_xp / claim_garden_harvest_xp 와 같은 값 */
  var GARDEN_HARVEST_XP = { 1: 0.1, 2: 0.33, 3: 1.25, 4: 4 };
  function gardenHarvestXp(seedId) { return GARDEN_HARVEST_XP[Number(seedId)] || 0; }
  /* XP 표시 — 소수 둘째 자리까지, 끝자리 0 제거 (0.1 · 0.33 · 1.25 · 4 · 5.68) */
  function fmtXp(v) {
    var n = Math.round((Number(v) || 0) * 100) / 100;
    if (!isFinite(n) || n === 0) n = 0;
    return String(n);
  }
  /* 수확 목록의 XP 합계 — 0.1 + 0.33 + 1.25 + 4 = 5.68 (부동소수 오차 없이 1/100 단위로 합산) */
  function sumGardenHarvestXp(list) {
    var cents = 0;
    (list || []).forEach(function (h) {
      var seed = (h && typeof h === 'object') ? (h.seed != null ? h.seed : h.id) : h;
      cents += Math.round(gardenHarvestXp(seed) * 100);
    });
    return cents / 100;
  }

  var api = { MAX_LEVEL: MAX_LEVEL, CUMULATIVE: CUMULATIVE, UNLOCK_XP: UNLOCK_XP,
              REWARD_LEVELS: REWARD_LEVELS, MINE_BASE_XP: MINE_BASE_XP, MINE_XP_DIVISOR: MINE_XP_DIVISOR, levelOf: levelOf,
              LEVEL_REWARDS: LEVEL_REWARDS, LEVEL_REWARD_LEVELS: LEVEL_REWARD_LEVELS,
              LEVEL_TITLES: LEVEL_TITLES, AWAKEN_TICKET_NAME: AWAKEN_TICKET_NAME,
              levelReward: levelReward, reachedRewards: reachedRewards, unclaimedRewards: unclaimedRewards,
              retroactiveXp: retroactiveXp, partTimeXp: partTimeXp,
              GARDEN_HARVEST_XP: GARDEN_HARVEST_XP, gardenHarvestXp: gardenHarvestXp,
              sumGardenHarvestXp: sumGardenHarvestXp, fmtXp: fmtXp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.ClawLevel = api;
})(typeof window !== 'undefined' ? window : globalThis);
