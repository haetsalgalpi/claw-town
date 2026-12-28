/* =========================================================
   tools.js — 도구 3종(물뿌리개 · 곡괭이 · 조리도구) 레벨 1~10 과 스탯 (화면은 tool-sheet.js)
   · 레벨 1개마다 스탯 포인트 1개. 레벨 L 이면 L 포인트를 나눠 찍는다.
   · 숙련도(js/mastery.js)가 꺼져 있으면 효과·강화·저장이 전혀 없고, 물뿌리개는 지금처럼 레벨만 쓴다.
   · 켠 뒤 레벨·스탯은 서버가 정한다. sync() 로 받은 값만 쓰고 화면은 스스로 바꾸지 않는다.
   · 로컬 미리 보기(?mastery=1)에서는 이 기기에서만 바꿔 볼 수 있다. 코인·재료는 쓰지 않는다.
   ========================================================= */
(function (root) {
  'use strict';
  /* 강화 비용 · index = 지금 레벨. 물뿌리개는 garden-data.js 의 CAN 값을 쓴다 */
  var NEED = [0, 0, 3, 4, 6, 8, 9, 11, 14, 18];
  var COINS = [0, 500, 1000, 2000, 3500, 5000, 8000, 12000, 18000, 30000];
  var MATS = ['gem', 'ore', 'rainbow', 'wood', 'parts'];
  var COST = {
    pickaxe: { ore: [0, 24, 36, 60, 84, 120, 168, 216, 240, 252], rainbow: [0, 0, 0, 5, 8, 11, 16, 20, 24, 26] },
    cookware: { wood: [0, 14, 21, 35, 49, 70, 98, 126, 140, 147], parts: [0, 7, 11, 18, 25, 35, 49, 63, 70, 72] }
  };
  var RESET_DIA = 50;   /* 스탯 초기화 값. 물뿌리개 첫 1번은 무료 */
  var MAX = 10;

  /* 스탯: cap = 찍을 수 있는 포인트(도구마다 합 15) · per = 1포인트 값 · soon = 아직 적용하지 않는 자리에 적을 안내
     물뿌리개 성장 속도는 예전 레벨별 배율을 포인트로 옮긴 값이라 cap 10 을 낮추면 기존 유저가 느려진다 */
  var TOOLS = {
    can: { field: 'farm', name: '물뿌리개', place: '정원에서 써요', stats: [
      { id: 'speed', name: '성장 속도', cap: 10, unit: '×' },
      { id: 'double', name: '수확 2배', cap: 3, per: 5, unit: '%' },
      { id: 'rare', name: '희귀 꽃', cap: 2, per: 5, unit: '%p' }
    ] },
    pickaxe: { field: 'mine', name: '곡괭이', place: '광산에서 써요', stats: [
      { id: 'energy', name: '시작 에너지', cap: 3, per: 1, unit: '' },
      { id: 'score', name: '광산 점수', cap: 5, per: 1, unit: '%' },
      { id: 'luck', name: '대박 채굴', cap: 7, per: 0.2, unit: '%p' }
    ] },
    /* 1레벨 포인트는 알바 코인에 들어 있다. 연회장 고품질은 연회장이 열린 뒤부터 적용한다 */
    cookware: { field: 'cook', name: '조리도구', place: '주방 알바에서 써요', stats: [
      { id: 'job', name: '알바 코인', cap: 5, per: 1, unit: '%' },
      { id: 'quality', name: '연회장 고품질', cap: 6, per: 1.5, unit: '%p', soon: '연회장이 열리면 적용' },
      { id: 'time', name: '제한 시간', cap: 4, per: 1, unit: '초' }
    ] }
  };
  var IDS = Object.keys(TOOLS), KEY = 'toolStatsPreview', state = null, synced = false;

  function int(v) { v = Math.floor(Number(v)); return isFinite(v) ? v : 0; }
  function clampLv(v) { return Math.max(1, Math.min(MAX, int(v))); }
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function canOf(lv) { var D = root.GardenData; return D ? D.canByLevel(lv) : null; }

  /* 처음 상태 — 물뿌리개는 가진 포인트를 모두 성장 속도에, 조리도구는 1포인트를 알바 코인에 넣어 지금과 같게 시작한다 */
  function initial(id, lv) {
    lv = clampLv(lv);
    var first = id === 'can' ? lv : id === 'cookware' ? 1 : 0;
    return { lv: lv, set: [first, 0, 0], free: id === 'can' };   /* free: 무료 초기화가 남았는가 */
  }
  /* 상한이나 레벨보다 많이 찍힌 값은 믿지 않고 처음 상태로 돌린다 */
  function normalize(id, raw, lv) {
    var r = raw || {}, base = initial(id, r.lv || lv);
    if (!Array.isArray(r.set)) return base;
    var set = TOOLS[id].stats.map(function (s, i) { return int(r.set[i]); });
    var ok = set.every(function (n, i) { return n >= 0 && n <= TOOLS[id].stats[i].cap; }) && sum(set) <= base.lv;
    return { lv: base.lv, set: ok ? set : base.set, free: id === 'can' && r.free !== false };
  }
  function left(id, st) { return st.lv - sum(st.set); }
  function statValue(id, i, n) {
    var s = TOOLS[id].stats[i];
    if (id === 'can' && s.id === 'speed') return n ? canOf(n).mul : 1;
    return Math.round(n * s.per * 10) / 10;
  }
  function costOf(id, lv) {
    if (lv >= MAX) return null;
    var c = id === 'can' ? canOf(lv + 1) : null, out = { need: NEED[lv], coins: c ? c.coins : COINS[lv] };
    MATS.forEach(function (k) { out[k] = c ? (k === 'gem' ? c.gems : 0) : COST[id][k] ? COST[id][k][lv] : 0; });
    return out;
  }
  /* 강화할 수 있는가. have: { level(숙련도), coins, 재료(MATS) } → '' 또는 막힌 이유 */
  function blocked(id, lv, have) {
    var c = costOf(id, lv);
    if (!c) return 'max';
    if (have.level < c.need) return 'level';
    return ['coins'].concat(MATS).filter(function (k) { return have[k] < c[k]; })[0] || '';
  }
  /* 찍기 확인 — 줄일 수 없고, 상한과 남은 포인트를 넘을 수 없다 */
  function canApply(id, st, next) {
    if (!Array.isArray(next) || next.length !== 3) return false;
    return next.every(function (n, i) { return int(n) === n && n >= st.set[i] && n <= TOOLS[id].stats[i].cap; }) &&
      sum(next) > sum(st.set) && sum(next) <= st.lv;
  }
  /* 희귀 꽃 — 가장 낮은 등급 확률을 덜어 가장 좋은 등급으로 옮긴다 (희귀 씨앗은 전설, 나머지는 희귀) */
  function shiftOdds(odds, pct, top) {
    var out = Object.assign({}, odds), rest = pct;
    ['common', 'uncommon', 'rare', 'secret'].some(function (g) {
      if (g === top) return true;
      var t = Math.min(out[g] || 0, rest);
      out[g] = Math.round(((out[g] || 0) - t) * 100) / 100; rest -= t;
      return rest <= 0;
    });
    out[top] = Math.round(((out[top] || 0) + pct - Math.max(0, rest)) * 100) / 100;
    return out;
  }

  function M() { return root.ClawMastery; }
  function preview() { return !!(M() && M().on && M().preview); }
  function on() { return preview() || (synced && !!(M() && M().on)); }   /* 서버 값을 받기 전에는 꺼진 것과 같다 */
  function store() { return root.ClawTown && root.ClawTown.storage; }
  function gardenLv() { var g = root.ClawTown && root.ClawTown.game && root.ClawTown.game.state; return (g && g.garden && g.garden.can) || 1; }
  function load() {
    if (state) return state;
    var raw = (preview() && store() ? store().get(KEY, null) : null) || {};
    state = {};
    IDS.forEach(function (id) { state[id] = normalize(id, raw[id], id === 'can' ? gardenLv() : 1); });
    return state;
  }
  function save() { if (preview() && store()) store().set(KEY, state); }
  function get(id) { return on() && TOOLS[id] ? load()[id] : null; }
  function stat(id, key) {
    var st = get(id), i = TOOLS[id].stats.findIndex(function (s) { return s.id === key; });
    return st && !TOOLS[id].stats[i].soon ? statValue(id, i, st.set[i]) : key === 'speed' ? 1 : 0;
  }

  function ask(what, id, arg) { return api.server ? api.server[what](id, arg) : Promise.resolve(null); }

  var api = {
    TOOLS: TOOLS, IDS: IDS, MATS: MATS, MAX: MAX, RESET_DIA: RESET_DIA, initial: initial, normalize: normalize, left: left, statValue: statValue,
    costOf: costOf, blocked: blocked, canApply: canApply, shiftOdds: shiftOdds,
    get on() { return on(); },
    get preview() { return preview(); },
    get: function (id) { var s = get(id); return s && { lv: s.lv, set: s.set.slice(), free: s.free }; },
    level: function (id) { var s = get(id); return s ? s.lv : 1; },
    energy: function () { return on() ? stat('pickaxe', 'energy') : 0; },
    jobPct: function () { return on() ? stat('cookware', 'job') : 0; },
    mineScore: function () { return on() ? stat('pickaxe', 'score') : 0; },   /* 서버도 판을 시작할 때 같은 값을 세션에 적어야 한다 */
    mineLuck: function () { return on() ? stat('pickaxe', 'luck') : 0; },     /* 일반 원석 → 무지개 원석 전환 %p */
    jobTime: function () { return on() ? stat('cookware', 'time') : 0; },
    growth: function () { return on() ? stat('can', 'speed') : 0; },       /* 0 = 꺼짐, 물뿌리개 레벨 배율을 쓴다 */
    doubleHarvest: function () { return on() ? stat('can', 'double') : 0; },
    odds: function (seed) {
      var p = on() ? stat('can', 'rare') : 0;
      return p ? shiftOdds(seed.odds, p, seed.odds.common || seed.id < 4 ? 'rare' : 'secret') : seed.odds;
    },
    /* 서버 값 반영: { can:{lv,set,free}, … } */
    sync: function (next) {
      if (!M() || !M().on || preview() || !next || !IDS.every(function (id) { return next[id]; })) return;
      state = {}; synced = true;
      IDS.forEach(function (id) { state[id] = normalize(id, next[id]); });
    },
    clear: function () { if (!preview()) { state = null; synced = false; api.dia = null; } },
    /* 아래 셋은 Promise 를 준다: true 성공 · false 거절 · null 연결 실패.
       미리 보기에서는 이 기기에서 바꾸고, 켠 뒤에는 server(mastery-cloud.js)에 요청한다 */
    server: null,
    dia: null,   /* 가진 다이아 — 서버가 알려 준 값만 보여 준다 */
    upgrade: function (id, have) {
      if (!on() || !TOOLS[id] || blocked(id, load()[id].lv, have)) return Promise.resolve(false);
      if (!preview()) return ask('upgrade', id, state[id].lv);
      state[id].lv++; save(); return Promise.resolve(true);
    },
    apply: function (id, next) {
      if (!on() || !TOOLS[id] || !canApply(id, load()[id], next)) return Promise.resolve(false);
      if (!preview()) return ask('apply', id, next.slice());
      state[id].set = next.slice(); save(); return Promise.resolve(true);
    },
    reset: function (id) {
      if (!on() || !TOOLS[id] || !sum(load()[id].set)) return Promise.resolve(false);
      if (!preview()) return ask('reset', id, state[id].free);
      state[id].set = [0, 0, 0]; state[id].free = false; save(); return Promise.resolve(true);
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ClawTools = api;
})(typeof window !== 'undefined' ? window : globalThis);
