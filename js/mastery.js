/* =========================================================
   mastery.js — 숙련도 연결부 (수치는 mastery-data.js)
   · ENABLED=false 인 동안 저장·표시·지급이 전혀 없다. 서버 연동이 끝나면 켠다.
   · 화면 점검: 로컬 주소(localhost·127.0.0.1)에서만 ?mastery=1 로 미리 볼 수 있다.
     미리 보기 점수는 이 기기의 별도 키에만 남고 프로필·클라우드에는 들어가지 않는다.
   ========================================================= */
(function () {
  'use strict';
  var ENABLED = false;
  var KEY = 'masteryPreview';
  var M = window.ClawMasteryData;
  var preview = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) &&
    new URLSearchParams(location.search).get('mastery') === '1';
  var on = !!M && (ENABLED || preview);
  var state = null, pending = {}, timer = 0;

  function store() { return window.ClawTown && window.ClawTown.storage; }
  function load() {
    if (state) return state;
    var raw = preview && store() ? store().get(KEY, null) : null;
    state = { farm: 0, mine: 0, cook: 0 };
    if (raw && typeof raw === 'object') {
      M.FIELDS.forEach(function (f) { state[f] = M.r1(raw[f]); });
    } else if (preview) {
      var game = window.ClawTown && window.ClawTown.game, D = window.GardenData;
      if (game && game.state && D) {
        state.farm = M.farmRetro(game.state.garden, function (id) {
          return D.BY_ID[id] ? D.BY_ID[id].grade : '';
        });
      }
      persist();
    }
    return state;
  }
  function persist() { if (preview && store()) store().set(KEY, state); }

  function chipText(field) {
    var i = M.levelOf(field, load()[field]);
    return M.NAMES[field] + ' Lv.' + i.level + (i.maxed ? '' : ' · ' + i.into + '/' + i.span);
  }
  function paint() {
    if (!on) return;
    document.querySelectorAll('[data-mastery]').forEach(function (el) {
      el.textContent = chipText(el.getAttribute('data-mastery'));
      el.hidden = false;
    });
  }
  function announce() {
    timer = 0;
    var lines = [];
    M.FIELDS.forEach(function (f) {
      if (pending[f] == null) return;
      var now = M.levelOf(f, state[f]).level;
      if (now > pending[f]) lines.push(M.NAMES[f] + ' Lv.' + now);
    });
    pending = {};
    var g = window.ClawTown && window.ClawTown.game;
    if (lines.length && g && g.toast) g.toast('⬆️ ' + lines.join(' · '));
  }
  /* 일괄 수확처럼 한꺼번에 들어온 점수는 알림 하나로 묶는다. 여러 레벨을 건너뛰어도 마지막 레벨만 알린다. */
  function add(field, points) {
    points = M.r1(points);
    if (!on || !(points > 0) || M.FIELDS.indexOf(field) < 0) return 0;
    var before = M.levelOf(field, load()[field]).level;
    if (pending[field] == null) pending[field] = before;
    state[field] = M.r1(state[field] + points);
    persist();
    paint();
    if (!timer) timer = setTimeout(announce, 1400);
    return points;
  }

  window.ClawMastery = {
    get on() { return on; },
    paint: paint,
    harvest: function (seedId) { return on ? add('farm', M.farmPoints(seedId)) : 0; },
    mineRun: function (run) { return on ? add('mine', M.minePoints(run)) : 0; },
    job: function (job, baseCoins, completed) { return on ? add('cook', M.cookPoints(job, baseCoins, completed)) : 0; }
  };
})();
