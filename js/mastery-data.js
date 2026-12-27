/* =========================================================
   mastery-data.js — 농사·광산·요리 숙련도 수치와 계산 (화면·저장 없음)
   · 분야마다 필요 점수표가 따로 있다. 한 분야만 조정할 때 다른 분야는 건드리지 않는다.
   · 계정 레벨 XP(js/level-data.js)와는 별개다.
   · 점수는 0.1 단위. 부동소수 오차가 쌓이지 않게 더할 때마다 r1() 로 정리한다.
   ========================================================= */
(function (global) {
  'use strict';

  var MAX_LEVEL = 30;
  var FIELDS = ['farm', 'mine', 'cook'];
  var NAMES = { farm: '농사', mine: '광산', cook: '요리' };

  /* 누적 점수 · index 0 = Lv.1 */
  var TABLES = {
    /* 농사는 밭 3칸으로 시작하므로 초반이 낮다. 하루 상한이 없어서 Lv.27부터는 구간을 3배로 늘렸다.
       켠 뒤에 표를 올리면 이미 오른 레벨이 내려가므로, 조정은 낮추는 쪽으로만 한다 */
    farm: [0, 3, 9, 18, 30, 51, 81, 120, 171, 234, 370, 580, 850, 1160, 1500,
           1950, 2490, 3130, 3900, 4830, 5930, 7250, 8830, 10720, 12990, 15690, 25410, 37050, 50970, 67620],
    /* 광산은 입장권이 제한이라 판 수 기준 — Lv.5 약 2판, Lv.10 약 12판 */
    mine: [0, 5, 13, 25, 40, 75, 125, 195, 290, 400, 520, 680, 890, 1160, 1500,
           2050, 2770, 3720, 4970, 6570, 8620, 11040, 13510, 16400, 19790, 23780, 28460, 33960, 40420, 48000],
    /* 요리는 횟수 제한이 없어 플레이 시간 기준 — 분당 약 10점, Lv.5 약 5분, Lv.10 약 35분 */
    cook: [0, 8, 18, 32, 50, 85, 130, 190, 265, 350, 480, 660, 895, 1175, 1500,
           2000, 2600, 3310, 4160, 5180, 6400, 7860, 9590, 11670, 14150, 17120, 20660, 24900, 29960, 36000]
  };

  /* 농사 — 수확 1칸, 씨앗 등급별 */
  var FARM_SEED = { 1: 1, 2: 3, 3: 9, 4: 27 };
  /* 농사 소급 — 도감에는 꽃만 남고 어떤 씨앗이었는지는 없어서 꽃 등급으로 어림한다 */
  var FARM_RETRO = { common: 1, uncommon: 3, rare: 9, secret: 27 };

  /* 광산 — 탐험·심연은 별 개수별, 무한모드는 기본 점수 비례 */
  var MINE_STARS = { normal: [10, 20, 28, 40], abyss: [12, 24, 34, 48] };
  /* 상한 없음 — 멀리 갈수록 계속 더 받는다 */
  var ENDLESS_DIV = 20;

  /* 요리 — 기본 코인(가구 효과·콤보 제외) ÷ div. cap = 한 판에 인정하는 기본 코인 */
  var COOK = {
    dish: { div: 12, cap: 150 },
    sandwich: { div: 12, cap: 60 },
    potato: { div: 4, cap: 120 }
  };

  /* 숙련도로 여는 콘텐츠 — 값은 필요 레벨, 0 = 조건 없음
     plot: 새로 여는 밭(1~9번). 이미 연 밭은 그대로 쓴다
     성 정원 밭 1~9번은 농사 Lv. 10·10·11·13·16·19·22·26·28 — 성 정원을 만들 때 여기에 넣는다
     can: 물뿌리개 다음 레벨(Lv.1~10). 씨앗은 이미 물뿌리개 레벨로 열리므로 따로 걸지 않는다
     region: 탐험 지역(1~6). 지금은 앞 판 별 개수로 열어서 조건을 비워 뒀다. 넣으면 별이 하나라도 있거나 조건이 생기기 전에 열려 있던 지역은 그대로 들어간다 */
  var GATES = {
    plot: { field: 'farm', need: [0, 0, 0, 3, 5, 7, 10, 12, 15] },
    can: { field: 'farm', need: [0, 0, 3, 4, 6, 8, 9, 11, 14, 18] },
    region: { field: 'mine', need: [0, 0, 0, 0, 0, 0] }
  };
  function gateNeed(kind, index) {
    var g = GATES[kind];
    return (g && g.need[index]) || 0;
  }

  function n0(v) { v = Number(v); return isFinite(v) && v > 0 ? v : 0; }
  function r1(v) { return Math.round(n0(v) * 10) / 10; }

  function farmPoints(seedId) { return FARM_SEED[Number(seedId)] || 0; }

  /* garden: profile.garden · gradeOf(plantId) → 'common'…
     다 자란 꽃은 수확 전에 이미 도감에 올라가 있으므로 그만큼 뺀다(수확할 때 또 받는다). */
  function farmRetro(garden, gradeOf) {
    var g = garden || {}, count = {}, sum = 0;
    Object.keys(g.dex || {}).forEach(function (id) { count[id] = Math.floor(n0(g.dex[id])); });
    (g.plots || []).forEach(function (p) {
      if (p && p.registered && count[p.plant] > 0) count[p.plant]--;
    });
    Object.keys(count).forEach(function (id) { sum += count[id] * (FARM_RETRO[gradeOf(id)] || 0); });
    return sum;
  }

  /* 부활한 판의 별 상한은 별 판정(mine-stages-data.js)이 정한 값을 그대로 쓴다.
     run: { mode, stars, base, firstTarget, flagged } — 별 0개는 1★ 목표의 절반을 넘겨야 받는다(시작 직후 종료 방지) */
  function minePoints(run) {
    if (!run || run.practice || run.flagged) return 0;
    var base = n0(run.base), t = MINE_STARS[run.mode];
    if (t) {
      var s = Math.max(0, Math.min(3, Math.floor(n0(run.stars))));
      if (s === 0 && !(base > 0 && base * 2 >= n0(run.firstTarget))) return 0;
      return t[s];
    }
    if (run.mode !== 'endless') return 0;
    return Math.floor(base / ENDLESS_DIV);
  }

  function starsOf(stages, id) {
    var r = stages && stages[id];
    return Math.min(3, Math.floor(n0(r && typeof r === 'object' ? r.stars : r)));
  }
  /* 광산 소급 — 판 기록이 아니라 스테이지별 최고 별만 남아 있어 한 판씩만 친다. stages: { n1_1: { stars } } */
  function mineRetro(stages) {
    var sum = 0;
    Object.keys(stages || {}).forEach(function (id) {
      var t = id[0] === 'n' ? MINE_STARS.normal : id[0] === 'h' ? MINE_STARS.abyss : null;
      var s = starsOf(stages, id);
      if (t && s > 0) sum += t[s];
    });
    return sum;
  }
  /* 지금 들어갈 수 있는 가장 뒤 탐험 지역(0~5). 앞 지역 5판째까지 별이 있으면 다음 지역이 열려 있다 */
  function openRegion(stages) {
    var z = 0;
    while (z < 5 && starsOf(stages, 'n' + (z + 1) + '_5') > 0) z++;
    return z;
  }

  function cookPoints(job, baseCoins, completed) {
    var c = Object.prototype.hasOwnProperty.call(COOK, job) ? COOK[job] : null;
    if (!c || !completed) return 0;
    return r1(Math.min(c.cap, n0(baseCoins)) / c.div);
  }

  function levelOf(field, points) {
    var t = TABLES[field];
    if (!t) return null;
    var p = r1(points), lv = 1;
    while (lv < MAX_LEVEL && p >= t[lv]) lv++;
    var maxed = lv >= MAX_LEVEL, from = t[lv - 1];
    return { level: lv, points: p, maxed: maxed,
             into: maxed ? 0 : r1(p - from), span: maxed ? 0 : t[lv] - from };
  }

  var api = { MAX_LEVEL: MAX_LEVEL, FIELDS: FIELDS, NAMES: NAMES, TABLES: TABLES, FARM_SEED: FARM_SEED,
              FARM_RETRO: FARM_RETRO, MINE_STARS: MINE_STARS, ENDLESS_DIV: ENDLESS_DIV, COOK: COOK, r1: r1,
              farmPoints: farmPoints, farmRetro: farmRetro, mineRetro: mineRetro, openRegion: openRegion, GATES: GATES, gateNeed: gateNeed, minePoints: minePoints,
              cookPoints: cookPoints, levelOf: levelOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.ClawMasteryData = api;
})(typeof window !== 'undefined' ? window : globalThis);
