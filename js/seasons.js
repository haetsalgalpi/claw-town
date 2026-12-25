/* ❄️ 클로 타운 계절 배경 (Seasons1)
   - 한국 시간(Asia/Seoul) 기준 현재 월로 계절을 정해 <html data-season>에 적는다.
   - 겨울: 11·12·1·2월 / 봄: 3·4월 / 여름: 5·6·7·8월 / 가을: 9·10월
   - 겨울에는 마을 건물 위에 눈 레이어(img.snow-layer) 9장을 겹쳐 끼워 넣는다.
     (trophy 분수는 눈이 쌓이지 않도록 의도적으로 제외)
   - CSS는 html[data-season=...] 로 계절 배경(낮/밤)만 골라 불러온다. */
(function (root) {
  'use strict';
  var SEASONS = ['spring', 'summer', 'autumn', 'winter'];
  var SNOW_BUILDINGS = ['castle', 'home', 'shop', 'garden', 'ethan', 'mine', 'arcade', 'cafe', 'workshop'];

  function seasonForMonth(m) {
    m = Number(m);
    if (m === 11 || m === 12 || m === 1 || m === 2) return 'winter';
    if (m === 3 || m === 4) return 'spring';
    if (m === 5 || m === 6 || m === 7 || m === 8) return 'summer';
    if (m === 9 || m === 10) return 'autumn';
    return 'winter';
  }

  function seoulMonth(now) {
    var d = now instanceof Date ? now : new Date();
    try {
      if (typeof Intl !== 'undefined' && Intl.DateTimeFormat) {
        var parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', month: 'numeric' }).formatToParts(d);
        for (var i = 0; i < parts.length; i++) {
          if (parts[i].type === 'month') {
            var n = parseInt(parts[i].value, 10);
            if (n >= 1 && n <= 12) return n;
          }
        }
      }
    } catch (e) {}
    return d.getMonth() + 1;
  }

  function isSeason(v) { return typeof v === 'string' && SEASONS.indexOf(v) >= 0; }

  // 검증용 안전 훅: ?season=spring|summer|autumn|winter 또는 window.__clawSeason (UI 없음)
  function currentSeason(now) {
    try {
      var search = root.location && typeof root.location.search === 'string' ? root.location.search : '';
      if (search) {
        var m = /[?&]season=([a-z]+)/i.exec(search);
        if (m && isSeason(m[1].toLowerCase())) return m[1].toLowerCase();
      }
      if (isSeason(root.__clawSeason)) return root.__clawSeason;
    } catch (e) {}
    return seasonForMonth(seoulMonth(now));
  }

  function applySeason(doc, now) {
    doc = doc || root.document;
    if (!doc || !doc.documentElement) return null;
    var s = currentSeason(now);
    doc.documentElement.dataset.season = s;
    return s;
  }

  function snowLayerFor(src) {
    var m = /(?:^|\/)assets\/village\/(day|night)\/([a-z]+)\.webp(?:[?#].*)?$/.exec(src || '');
    if (!m) return null;
    var id = m[2];
    if (SNOW_BUILDINGS.indexOf(id) < 0) return null;
    return { id: id, mode: m[1], src: 'assets/village/snow/' + id + '-snow.webp' };
  }

  function addSnowLayers(doc) {
    doc = doc || root.document;
    if (!doc) return 0;
    if (doc.documentElement.dataset.season !== 'winter') return 0;
    var art = doc.querySelector('#screen-map .village-art');
    if (!art) return 0;
    var imgs = art.querySelectorAll('.village-day > img, .village-night > img');
    var added = 0;
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      if (img.classList && img.classList.contains('snow-layer')) continue;
      var info = snowLayerFor((img.getAttribute && img.getAttribute('src')) || img.src);
      if (!info) continue;
      var next = img.nextElementSibling;
      if (next && next.classList && next.classList.contains('snow-layer') && next.getAttribute('data-snow') === info.id) continue;
      var snow = img.cloneNode(false);
      snow.setAttribute('src', info.src);
      snow.setAttribute('alt', '');
      snow.setAttribute('data-snow', info.id);
      snow.setAttribute('data-snow-mode', info.mode);
      snow.setAttribute('draggable', 'false');
      snow.setAttribute('aria-hidden', 'true');
      snow.className = (img.className ? img.className + ' ' : '') + 'snow-layer';
      if (img.parentNode) {
        img.parentNode.insertBefore(snow, img.nextSibling);
        added++;
      }
    }
    return added;
  }

  var api = {
    SEASONS: SEASONS.slice(),
    SNOW_BUILDINGS: SNOW_BUILDINGS.slice(),
    seasonForMonth: seasonForMonth,
    seoulMonth: seoulMonth,
    currentSeason: currentSeason,
    applySeason: applySeason,
    snowLayerFor: snowLayerFor,
    addSnowLayers: addSnowLayers,
    isWinter: function (doc) {
      doc = doc || root.document;
      return !!doc && doc.documentElement.dataset.season === 'winter';
    },
  };
  root.ClawSeasons = api;

  // <head>에서 바로 실행: 첫 페인트 전에 계절을 정한다.
  if (root.document) {
    try { applySeason(root.document); } catch (e) {}
    var run = function () {
      try { applySeason(root.document); addSnowLayers(root.document); } catch (e) {}
    };
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', run);
    else run();
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
