/* =========================================================
   castle.js — 성 화면 연결부 (방 목록·조건은 castle-data.js)
   · ENABLED=false 인 동안 지도 버튼과 화면을 만들지 않는다.
   · 화면 점검: 로컬 웹 주소에서만(앱 제외) ?castle=<캐릭터 레벨>&farm=·&mine=·&cook=<숙련도 레벨>
   ========================================================= */
(function () {
  'use strict';
  var ENABLED = false;
  var C = window.ClawCastleData;
  var q = new URLSearchParams(location.search);
  var preview = !window.Capacitor && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && Number(q.get('castle')) > 0;
  var on = !!C && (ENABLED || preview);
  var pin = null, list = null;

  function stats() {
    var g = window.ClawTown && window.ClawTown.game, st = (g && g.state) || {};
    var L = window.ClawLevelUI, M = window.ClawMastery;
    var lv = function (f) { return M && M.level ? M.level(f) : 0; };
    var s = { level: L && L.level ? L.level() || 0 : 0, farm: lv('farm'), mine: lv('mine'), cook: lv('cook'),
              dex: Object.keys(st.found || {}).filter(function (k) { return st.found[k] > 0; }).length, furniture: furniture() };
    if (preview) { s.level = Number(q.get('castle')); ['farm', 'mine', 'cook'].forEach(function (f) { s[f] = Number(q.get(f)) || s[f]; }); }
    return s;
  }
  /* 무료로 받는 기본 방 가구와 우편 전용 가구를 뺀 보유 가구 수 (마이룸 집계와 같은 기준) */
  function furniture() {
    var R = window.MyRoom, D = window.MyRoomData, own = (R && R.state && R.state.owned) || {};
    return ((D && D.ROOM_ITEMS) || []).filter(function (it) { return it.theme !== 'starter_room' && !it.mailOnly && own[it.id]; }).length;
  }
  function build() {
    var atlas = document.querySelector('#screen-map .atlas'), map = document.getElementById('screen-map');
    if (!atlas || !map) return false;
    pin = document.createElement('button');
    pin.type = 'button'; pin.className = 'map-pin castle-pin'; pin.dataset.go = 'castle'; pin.hidden = true;
    pin.innerHTML = '<span>성</span>';
    atlas.appendChild(pin);
    var sec = document.createElement('section');
    sec.id = 'screen-castle'; sec.className = 'screen'; sec.setAttribute('aria-label', '성');
    sec.innerHTML = '<div class="room-head"><button class="back" data-go="map">← 지도</button>' +
      '<h2 class="screen-title">성</h2></div><ul class="castle-rooms"></ul>';
    map.insertAdjacentElement('afterend', sec);
    list = sec.querySelector('ul');
    return true;
  }
  function paint() {
    if (!pin) return;
    var s = stats();
    pin.hidden = !C.canEnter(s);
    var tap = document.getElementById('castleTap');
    if (tap) tap.hidden = !pin.hidden;   /* 들어갈 수 있으면 '곧 들어갈 수 있을 거 같다' 연출을 뺀다 */
    list.innerHTML = C.rooms(s).map(function (r) {
      return '<li class="castle-room' + (r.open ? ' is-open' : '') + '"><b>' + r.name + '</b><span>' +
        (r.open ? '열림' : r.missing.join(' · ') || '잠김') + '</span></li>';
    }).join('');
  }
  window.ClawCastle = { get on() { return on; }, stats: stats, paint: paint };
  if (!on || !build()) return;
  document.addEventListener('claw:screen', function (e) {
    if (e.detail.name === 'map' || e.detail.name === 'castle') paint();
  });
  paint();
})();
