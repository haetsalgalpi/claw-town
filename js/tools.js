/* =========================================================
   tools.js — 곡괭이 · 조리도구 (물뿌리개는 garden-data.js 의 CAN 을 그대로 쓴다)
   · 숙련도(js/mastery.js)가 꺼져 있으면 효과·강화·저장이 전혀 없다.
   · 켠 뒤 단계와 비용은 서버가 정한다. sync() 로 받은 단계만 쓰고 화면은 스스로 올리지 않는다.
   · 로컬 미리 보기(?mastery=1)에서는 이 기기에서만 올려 볼 수 있다. 코인·원석은 쓰지 않는다.
   ========================================================= */
(function (root) {
  'use strict';
  /* levels[0] = 처음부터 가진 1단계. need: 숙련도 레벨 · ore: 일반 원석 */
  var TOOLS = {
    pickaxe: { field: 'mine', name: '곡괭이', effect: 'energy', levels: [
      { value: 0 },
      { value: 1, need: 3, coins: 1000, ore: 10 },
      { value: 2, need: 12, coins: 8000, ore: 40 },
      { value: 3, need: 22, coins: 25000, ore: 100 }
    ] },
    /* wait: 연회장이 열릴 때까지 강화할 수 없다 (1단계 효과만) */
    /* quality: 성 연회장 고품질 확률 %p — 연회장이 생길 때까지 자리만 두고 아무 데도 적용하지 않는다 */
    cookware: { field: 'cook', name: '조리도구', effect: 'jobPct', wait: 'banquet', levels: [
      { value: 1, quality: 2 },
      { value: 2, quality: 4, need: 3, coins: 1000, ore: 0 },
      { value: 3, quality: 6, need: 12, coins: 8000, ore: 0 },
      { value: 4, quality: 8, need: 22, coins: 25000, ore: 0 }
    ] }
  };
  var KEY = 'toolsPreview', state = null;

  function clampLv(id, n) {
    n = Math.floor(Number(n));
    return Math.max(1, Math.min(TOOLS[id].levels.length, isFinite(n) ? n : 1));
  }
  function valueAt(id, lv) { return TOOLS[id].levels[clampLv(id, lv) - 1].value; }
  function nextOf(id, lv) { return TOOLS[id].levels[clampLv(id, lv)] || null; }
  /* 강화할 수 있는가. have: { level(숙련도), coins, ore } → '' 또는 막힌 이유 */
  function blocked(id, lv, have) {
    var n = nextOf(id, lv);
    if (!n) return 'max';
    if (TOOLS[id].wait) return TOOLS[id].wait;
    if (have.level < n.need) return 'level';
    if (have.coins < n.coins) return 'coins';
    if (have.ore < n.ore) return 'ore';
    return '';
  }

  function M() { return root.ClawMastery; }
  function on() { return !!(M() && M().on); }
  function preview() { return on() && M().preview; }
  function store() { return root.ClawTown && root.ClawTown.storage; }
  function load() {
    if (state) return state;
    var raw = preview() && store() ? store().get(KEY, null) : null;
    state = {};
    Object.keys(TOOLS).forEach(function (id) { state[id] = clampLv(id, raw && raw[id]); });
    return state;
  }
  function level(id) { return on() && TOOLS[id] ? load()[id] : 1; }
  function value(id) { return on() && TOOLS[id] ? valueAt(id, load()[id]) : 0; }

  var api = {
    TOOLS: TOOLS, valueAt: valueAt, nextOf: nextOf, blocked: blocked,
    level: level,
    energy: function () { return value('pickaxe'); },
    jobPct: function () { return value('cookware'); },
    sync: function (levels) {
      if (!on() || preview() || !levels) return;
      load();
      Object.keys(TOOLS).forEach(function (id) { if (levels[id] != null) state[id] = clampLv(id, levels[id]); });
    },
    tryPreview: function (id) {
      if (!preview() || !TOOLS[id]) return false;
      if (blocked(id, load()[id], { level: M().level(TOOLS[id].field), coins: Infinity, ore: Infinity })) return false;
      state[id]++;
      if (store()) store().set(KEY, state);
      return true;
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ClawTools = api;
})(typeof window !== 'undefined' ? window : globalThis);
