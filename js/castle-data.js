/* =========================================================
   castle-data.js — 성 방 목록과 입장 조건 (화면·저장 없음)
   · 방을 늘릴 때는 ROOMS 에 한 줄만 추가한다.
   · need: { level: 캐릭터 레벨, farm·mine·cook: 숙련도 레벨, dex: 도감 종 수, furniture: 보유 가구 수 }
     가구는 상점 구매·공방 제작·보상을 모두 세고, 처음에 무료로 받는 기본 가구는 뺀다. 우편으로만 받는 가구도 뺀다
   · after: 먼저 열려 있어야 하는 방 · draft: 조건이 정해지지 않아 화면에 나오지 않는 방
   ========================================================= */
(function (global) {
  'use strict';
  var OPEN_LEVEL = 15;   /* 지도에서 성에 들어갈 수 있는 캐릭터 레벨 */
  var ROOMS = [
    { id: 'hall', name: '중앙 홀', need: { level: 15 } },
    { id: 'garden', name: '정원', need: { farm: 10 }, after: 'hall' },
    { id: 'greenhouse', name: '온실', need: { farm: 20 }, after: 'garden' },
    { id: 'vault', name: '보석 금고', need: { mine: 15 }, after: 'hall' },
    { id: 'banquet', name: '연회장', need: { cook: 12 }, after: 'hall' },
    { id: 'gallery', name: '전시실', need: { dex: 30 }, after: 'hall' },
    { id: 'shop', name: '기념품점', need: { furniture: 10 }, after: 'hall' }
  ];
  var LABEL = {
    level: function (n) { return 'Lv.' + n; },
    farm: function (n) { return '농사 Lv.' + n; },
    mine: function (n) { return '광산 Lv.' + n; },
    cook: function (n) { return '요리 Lv.' + n; },
    dex: function (n) { return '도감 ' + n + '종'; },
    furniture: function (n) { return '가구 ' + n + '개'; }
  };
  function n0(v) { v = Math.floor(Number(v)); return isFinite(v) && v > 0 ? v : 0; }

  function canEnter(stats) { return n0(stats && stats.level) >= OPEN_LEVEL; }
  /* stats: { level, farm, mine, cook, dex, furniture } → [{ id, name, open, missing:['농사 Lv.5'] }] */
  function rooms(stats, list) {
    var s = stats || {}, open = {};
    return (list || ROOMS).filter(function (r) { return !r.draft; }).map(function (r) {
      var missing = Object.keys(r.need).filter(function (k) { return n0(s[k]) < r.need[k]; })
        .map(function (k) { return LABEL[k](r.need[k]); });
      open[r.id] = !missing.length && canEnter(s) && (!r.after || !!open[r.after]);
      return { id: r.id, name: r.name, open: open[r.id], missing: missing };
    });
  }

  var api = { OPEN_LEVEL: OPEN_LEVEL, ROOMS: ROOMS, LABEL: LABEL, canEnter: canEnter, rooms: rooms };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.ClawCastleData = api;
})(typeof window !== 'undefined' ? window : globalThis);
