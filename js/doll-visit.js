/* =========================================================
   doll-visit.js — 🐾 단짝 인형 마실 V1
   ---------------------------------------------------------
   다른 마을에 사는 유저의 '나의 단짝' 인형 3~5마리가 마을 지도(#screen-map)에
   놀러 와 천천히 산책한다. 인형을 누르면 작은 카드가 열리고
   '마이룸 구경하기'(기존 ClawCloud.visitMyRoom) · '🚩 신고'(PR #38 연동 지점)를 쓴다.

   · 데이터: 기존 공개 읽기 RPC 만 쓴다 — get_level_ranking(폴백 get_rankings)으로
     후보 닉네임을 받고, 후보별 get_public_myroom 으로 myroom.partner(단짝 인형)와
     myroom.intro(한 줄 소개)를 읽는다.
   · 본인 · 운영자('클로타운 시장') 제외. 유효한 인형 이미지가 있는 유저만 최대 5명 랜덤.
   · 오류 · 오프라인 · 0명이면 조용히 숨김(가짜 닉네임 없음). DB 쓰기 · RPC 추가 0건.
   · 신규 원화 0장: 기존 assets/dolls/*.png 만 재사용한다.
   · prefers-reduced-motion 이면 움직이지 않고 자리에 서 있기만 한다.
   · 튜토리얼 · 모달 · 대화상자가 열리면 CSS(:has) + JS 가드로 포인터·노출을 막는다.
   ========================================================= */
(function(){
  'use strict';
  if (window.__clawDollVisitLoaded) return;
  window.__clawDollVisitLoaded = true;

  var LS_KEY = 'clawtown_doll_visit_v1';     /* 기기별 ON/OFF (기본 켜짐) */
  var MAX_VISITORS = 5;                      /* 놀러 오는 단짝 인형 최대 5마리 */
  var FETCH_LIMIT = 100;                     /* 공개 랭킹에서 받아올 후보 수 */
  var BATCH_SIZE = 12;                       /* 한 번에 공개 마이룸을 조회할 후보 수 */
  var MAX_CANDIDATES = 24;                   /* 후보 조회 상한 (2묶음) */
  var STALE_MS = 10 * 60 * 1000;             /* 10분 지나면 다시 뽑는다 */
  var NICK_MAX = 24;                         /* 비정상적으로 긴 닉네임은 거른다 */
  var INTRO_MAX = 60;                        /* 한 줄 소개 표시 길이 상한 (XSS 안전: textContent) */

  /* ---------- 산책 구역 (마을 지도 atlas 좌표 %, x:0~100 · y:0~100) ----------
     무대(aspect 1:3)의 바닥 · 강길 · 광장 위를 지나가도록 4갈래 길을 둔다.
     건물·핀 라벨·배너 위로는 되도록 올라가지 않는다. */
  var LANES = [
    /* 광장 — 상점 앞 벽돌 바닥. 상점 간판(43.3~45.5%)을 가리지 않게 그 아래를 지난다 */
    { id: 'plaza', pts: [[40.9,50.0],[43.4,49.88],[46.2,50.12],[48.9,49.9],[49.8,50.08],[47.0,50.2],[44.0,50.12],[41.9,50.06]] },
    /* 마을 길 — 광장에서 공방 왼편을 돌아 분수(명예의 전당) 옆을 지나 다리까지 */
    { id: 'road',  pts: [[56,51.4],[52,53.2],[48,55.2],[42,56.8],[38.5,57.3],[38,59.4],[40,61.2],[46,62.8],[50,64.8],[51.5,66.8],[49,68.7],[44,70.3],[38,71.8],[31,73.2],[25,74.5],[20,76],[16,77.3]] },
    /* 동쪽 눈밭 — 분수 오른편 울타리 아래 빈 들 */
    { id: 'field', pts: [[54,66.4],[62,67],[70,66.3],[78,66.9],[85,66.5]] },
    /* 다리 밑 오솔길 — 광산 왼편을 돌아 내려가는 길 */
    { id: 'lower', pts: [[28.5,77.4],[33,78.6],[37,79.7],[39.5,81],[37.5,82.6],[33,84],[28,85.4],[24.5,87],[23,88.8],[25,90.3],[28.8,91.7],[33.5,93]] }
  ];
  /* 5번째 손님은 가장 긴 'road' 길을 함께 쓴다 (광장 길이 짧아 겹치지 않게) */
  var LANE_FOR = [0, 1, 2, 3, 1];

  /* ---------- 상태 ---------- */
  var enabled = readEnabled();
  var screen = null, atlas = null, scroller = null, layer = null;
  var popEl = null, popImg = null, popName = null, popLine = null, popIntro = null;
  var visitors = [];             /* 놀러 온 단짝 인형 목록 */
  var popVisitor = null;         /* 지금 말을 거는 인형 (걷기 멈춤) */
  var loadedAt = 0, loading = null, lastSelf = null;
  var raf = 0, lastTs = 0;
  var visitingFromMap = false;   /* '마이룸 구경하기'로 떠났는지 (돌아오면 마을) */
  var mq = null;
  try { mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch(e){ mq = null; }

  /* ---------- 작은 도구 ---------- */
  function readEnabled(){
    try { return localStorage.getItem(LS_KEY) !== 'off'; } catch(e){ return true; }
  }
  function writeEnabled(on){
    try { localStorage.setItem(LS_KEY, on ? 'on' : 'off'); } catch(e){}
  }
  function prefersReduced(){ return !!(mq && mq.matches); }
  function normNick(s){
    return String(s == null ? '' : s).toLowerCase().replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '');
  }
  function isMayorNick(nick){ return normNick(nick) === '클로타운시장'; }
  function cloud(){ return window.ClawCloud || null; }
  function game(){ return (window.ClawTown && window.ClawTown.game) || null; }
  function selfNick(){
    try {
      var cc = cloud();
      return (cc && cc.getNickname && cc.getNickname()) || (cc && cc.account && cc.account.nickname) || '';
    } catch(e){ return ''; }
  }
  function toast(msg){
    try {
      var g = game();
      if (g && g.toast) { g.toast(msg); return; }
    } catch(e){}
    console.log('[doll-visit]', msg);
  }
  function clamp(v, a, b){ return v < a ? a : (v > b ? b : v); }

  /* ---------- 길(레인) 계산 — % 좌표, 세로 1% = 가로 3% (무대 1:3) ---------- */
  function buildLane(def){
    var pts = def.pts, cum = [0], len = 0, i;
    for (i = 1; i < pts.length; i++) {
      var dx = pts[i][0] - pts[i - 1][0];
      var dy = (pts[i][1] - pts[i - 1][1]) * 3;
      len += Math.sqrt(dx * dx + dy * dy);
      cum.push(len);
    }
    return { id: def.id, pts: pts, cum: cum, len: len };
  }
  var lanes = LANES.map(buildLane);

  function lanePoint(lane, dist){
    dist = clamp(dist, 0, lane.len);
    var i = 1;
    while (i < lane.cum.length - 1 && lane.cum[i] < dist) i++;
    var a = lane.pts[i - 1], b = lane.pts[i];
    var seg = (lane.cum[i] - lane.cum[i - 1]) || 1;
    var t = (dist - lane.cum[i - 1]) / seg;
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, dx: b[0] - a[0] };
  }

  /* ---------- 공개 데이터 읽기 (읽기 전용) ---------- */
  function shuffle(arr){
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* 후보 닉네임 — 공개 랭킹(get_level_ranking) 우선, 실패하면 get_rankings 목록들에서 */
  function fetchCandidates(){
    var cc = cloud();
    if (!cc || !cc.rpcRaw) return Promise.resolve([]);
    return Promise.resolve().then(function(){
      return cc.rpcRaw('get_level_ranking', { p_limit: FETCH_LIMIT });
    }).then(function(res){
      if (res && res.ok && Array.isArray(res.data) && res.data.length) return res.data;
      return cc.rpc('get_rankings', { p_kind: 'dex' }).then(function(r){
        if (!r || r.ok === false) return [];
        var out = [];
        ['dex', 'coins', 'likes', 'dolls', 'alba', 'potato', 'mine', 'awaken'].forEach(function(k){
          if (Array.isArray(r[k])) r[k].forEach(function(row){ if (row && row.nickname) out.push(row); });
        });
        return out;
      });
    }).catch(function(){ return []; });
  }

  /* 본인 · 운영자 제외 + 중복 제거 + 랜덤 섞기 */
  function pickCandidates(rows){
    var selfN = normNick(selfNick());
    var seen = {}, out = [];
    (rows || []).forEach(function(r){
      var nick = r && typeof r.nickname === 'string' ? r.nickname.trim() : '';
      if (!nick || nick.length > NICK_MAX) return;
      var n = normNick(nick);
      if (!n || isMayorNick(nick)) return;
      if (selfN && n === selfN) return;
      if (seen[n]) return;
      seen[n] = 1;
      out.push(nick);
    });
    return shuffle(out);
  }

  function loadRoom(nick){
    var cc = cloud();
    if (!cc || !cc.rpc) return Promise.resolve(null);
    var acc = cc.account;
    return Promise.resolve().then(function(){
      return cc.rpc('get_public_myroom', {
        p_nickname: nick,
        p_viewer_nickname: (acc && acc.nickname) || null
      });
    }).catch(function(){ return null; });
  }

  /* 한 줄 소개 정리 — 제어문자 제거 · 공백 접기 · 길이 제한 (표시는 textContent 로만) */
  function cleanIntro(s){
    if (typeof s !== 'string') return '';
    var t = s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    return t.length > INTRO_MAX ? t.slice(0, INTRO_MAX).trim() + '…' : t;
  }

  /* 인형이 지금 공개 화면에 보여도 되는지 — 기존 인형 + 이미지 경로 + 오픈 전 시즌 가림 */
  function dollPublic(def, g){
    if (!def || !def.img || typeof def.img !== 'string') return false;
    if (!/^assets\/dolls\/[A-Za-z0-9_\-]+\.png$/.test(def.img)) return false;   /* 기존 인형 이미지 경로만 */
    var ms = (g && Array.isArray(g.machines)) ? g.machines : [];
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (!m || m.cat !== 'season' || !m.season || !Array.isArray(m.pool)) continue;
      var has = false;
      for (var k = 0; k < m.pool.length; k++) {
        var x = m.pool[k];
        if (x === def || (x && x.id === def.id)) { has = true; break; }
      }
      if (!has) continue;
      var start = Date.parse(m.season.start || '');
      if (isFinite(start) && Date.now() < start) {
        try { if (cloud() && cloud().isMayor && cloud().isMayor()) return true; } catch(e){}
        return false;     /* 아직 열리지 않은 시즌 인형은 숨긴다 */
      }
    }
    return true;
  }

  /* 단짝 인형 id — myroom.partner 우선, 없으면 방에 진열된 인형 중 첫 번째 */
  function roomDollId(room, g){
    if (!room || typeof room !== 'object') return null;
    function ok(id){
      if (typeof id !== 'string' || !id) return null;
      var def = g.dollById(id);
      return (def && def.img) ? id : null;
    }
    var p = ok(room.partner);
    if (p) return p;
    var plush = room.plush;
    if (plush && typeof plush === 'object') {
      var keys = Object.keys(plush);
      for (var i = 0; i < keys.length; i++) {
        var arr = plush[keys[i]];
        if (!Array.isArray(arr)) continue;
        for (var j = 0; j < arr.length; j++) {
          var id = ok(arr[j]);
          if (id) return id;
        }
      }
    }
    return null;
  }

  function visitorFromRoom(res, fallbackNick){
    var g = game();
    if (!g || !g.dollById) return null;
    if (!res || res.ok === false) return null;
    var nick = (typeof res.nickname === 'string' && res.nickname.trim()) ? res.nickname.trim() : (fallbackNick || '');
    if (!nick || nick.length > NICK_MAX) return null;
    if (isMayorNick(nick)) return null;
    var sn = normNick(selfNick());
    if (sn && normNick(nick) === sn) return null;
    var room = (res.myroom && typeof res.myroom === 'object') ? res.myroom : null;
    if (!room) return null;
    var dollId = roomDollId(room, g);
    if (!dollId) return null;
    var def = g.dollById(dollId);
    if (!dollPublic(def, g)) return null;
    return {
      nickname: nick,
      dollId: dollId,
      dollName: def.name || '',
      dollImg: def.img,
      intro: cleanIntro(room.intro)
    };
  }

  function verifyImage(src){
    return new Promise(function(resolve){
      try {
        var im = new Image();
        im.onload = function(){ resolve(im.naturalWidth > 0 && im.naturalHeight > 0); };
        im.onerror = function(){ resolve(false); };
        im.src = src;
      } catch(e){ resolve(false); }
    });
  }

  /* 후보 묶음 → 최대 5명의 유효한 손님 (인형 이미지가 실제로 열리는지까지 확인) */
  function sampleFrom(cands){
    if (!cands.length) return Promise.resolve([]);
    return Promise.all(cands.map(loadRoom)).then(function(rooms){
      var out = [];
      var chain = Promise.resolve();
      rooms.forEach(function(res, idx){
        chain = chain.then(function(){
          if (out.length >= MAX_VISITORS) return;
          var v = visitorFromRoom(res, cands[idx]);
          if (!v) return;
          return verifyImage(v.dollImg).then(function(ok){
            if (ok && out.length < MAX_VISITORS) out.push(v);
          });
        });
      });
      return chain.then(function(){ return out; });
    }).catch(function(){ return []; });
  }

  function fetchVisitors(){
    return fetchCandidates().then(function(rows){
      var cands = pickCandidates(rows).slice(0, MAX_CANDIDATES);
      if (!cands.length) return [];
      return sampleFrom(cands.slice(0, BATCH_SIZE)).then(function(first){
        if (first.length >= MAX_VISITORS || cands.length <= BATCH_SIZE) return first;
        return sampleFrom(cands.slice(BATCH_SIZE)).then(function(rest){
          return first.concat(rest).slice(0, MAX_VISITORS);
        });
      });
    }).catch(function(){ return []; });
  }

  /* ---------- 레이어 · 인형 그리기 ---------- */
  function ensureLayer(){
    if (!atlas) {
      screen = document.getElementById('screen-map');
      atlas = screen ? screen.querySelector('.atlas') : null;
      scroller = screen ? screen.querySelector('.village-scroll') : null;
    }
    if (!atlas) return null;
    if (!layer || layer.parentNode !== atlas) {
      var old = atlas.querySelector('.dv-layer');
      if (old) old.parentNode.removeChild(old);
      layer = document.createElement('div');
      layer.className = 'dv-layer';
      layer.id = 'dollVisitLayer';
      layer.setAttribute('role', 'group');
      layer.setAttribute('aria-label', '다른 마을에서 놀러 온 단짝 인형');
      layer.hidden = true;
      atlas.appendChild(layer);
      popEl = null;
    }
    return layer;
  }

  function isMapActive(){
    return !!(screen && screen.classList.contains('active'));
  }

  function hideLayer(){
    closePop();
    stop();
    if (layer) { layer.hidden = true; layer.textContent = ''; }
    popEl = null;
    visitors = [];
  }

  function renderVisitors(){
    if (!ensureLayer()) return;
    layer.textContent = '';
    popEl = null; popImg = null; popName = null; popLine = null; popIntro = null;
    popVisitor = null;

    visitors.forEach(function(v, i){
      v.lane = lanes[LANE_FOR[i] !== undefined ? LANE_FOR[i] : (i % lanes.length)];
      /* 같은 길을 두 마리가 쓰면 서로 다른 쪽에서 출발 */
      var slot = Math.floor(i / LANES.length);
      v.dir = (slot % 2 === 0) ? 1 : -1;
      v.speed = 1.5 + Math.random() * 0.9;                 /* 무대 가로폭 1% / 초 — 천천히 */
      v.dist = v.lane.len * (v.dir > 0 ? (0.14 + Math.random() * 0.42) : (0.56 + Math.random() * 0.34));
      v.pauseUntil = 0;
      v.px = 0; v.py = 0;

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dv-doll';
      btn.setAttribute('aria-label', v.nickname + '님 마을에서 놀러 온 단짝 인형 — 눌러서 인사하기');

      var art = document.createElement('span');
      art.className = 'dv-doll-art';
      art.style.animationDelay = (-(i * 0.37)).toFixed(2) + 's';
      var img = document.createElement('img');
      img.src = v.dollImg;
      img.alt = '';
      img.draggable = false;
      img.decoding = 'async';
      art.appendChild(img);

      var tag = document.createElement('span');
      tag.className = 'dv-doll-tag';
      tag.setAttribute('data-i18n-skip', '');             /* 닉네임은 사용자가 쓴 글 — 번역기가 건드리지 않게 */
      tag.textContent = v.nickname;

      btn.appendChild(art);
      btn.appendChild(tag);
      btn.addEventListener('click', function(ev){
        if (ev && ev.stopPropagation) ev.stopPropagation();
        togglePop(v, btn);
      });

      layer.appendChild(btn);
      v.el = btn; v.artEl = art; v.imgEl = img; v.tagEl = tag;
    });

    if (!visitors.length) { layer.hidden = true; return; }
    layer.hidden = false;
    paintAll();
  }

  function place(v){
    if (!v.el) return;
    var ax = atlas.clientWidth || 1, ay = atlas.clientHeight || 1;
    var p = lanePoint(v.lane, v.dist);
    v.px = p.x; v.py = p.y;
    v.el.style.transform = 'translate3d(' + (p.x / 100 * ax).toFixed(1) + 'px,' + (p.y / 100 * ay).toFixed(1) + 'px,0) translate(-50%,-100%)';
    v.el.classList.toggle('is-left', (p.dx * v.dir) < -0.001);
  }
  function paintAll(){ for (var i = 0; i < visitors.length; i++) place(visitors[i]); }

  /* ---------- 산책 루프 (비동기 연출) ---------- */
  function running(){
    return enabled && !!layer && !layer.hidden && isMapActive() && !document.hidden && !prefersReduced();
  }
  function stop(){ if (raf) { cancelAnimationFrame(raf); raf = 0; } }
  function kick(){
    if (raf || !running()) return;
    lastTs = (window.performance && performance.now) ? performance.now() : Date.now();
    raf = requestAnimationFrame(frame);
  }
  function frame(now){
    raf = 0;
    if (!running()) return;
    var dt = Math.min(0.06, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    for (var i = 0; i < visitors.length; i++) {
      var v = visitors[i];
      if (v === popVisitor) continue;                    /* 말을 거는 인형은 멈춤 */
      if (now < (v.pauseUntil || 0)) continue;
      v.dist += v.dir * v.speed * dt;
      if (v.dist >= v.lane.len) {
        v.dist = v.lane.len; v.dir = -1; v.pauseUntil = now + 1400 + Math.random() * 2600;
      } else if (v.dist <= 0) {
        v.dist = 0; v.dir = 1; v.pauseUntil = now + 1400 + Math.random() * 2600;
      } else if (Math.random() < 0.012) {
        v.pauseUntil = now + 900 + Math.random() * 1500;  /* 가끔 멈춰 서서 머무는 */
      }
      place(v);
    }
    raf = requestAnimationFrame(frame);
  }

  /* ---------- 작은 카드(팝업) ---------- */
  function overlayOpen(){
    try {
      if (document.querySelector('.modal.on')) return true;
      if (document.querySelector('dialog[open]')) return true;
      var rt = document.getElementById('residentTour');
      if (rt && !rt.hidden && getComputedStyle(rt).display !== 'none') return true;
    } catch(e){}
    return false;
  }

  function ensurePop(){
    if (popEl && popEl.parentNode === layer) return popEl;
    popEl = document.createElement('div');
    popEl.className = 'dv-pop';
    popEl.setAttribute('role', 'dialog');
    popEl.setAttribute('aria-label', '놀러 온 친구에게 인사');
    popEl.hidden = true;
    popEl.innerHTML =
      '<button type="button" class="dv-pop-close" aria-label="닫기">×</button>' +
      '<div class="dv-pop-top">' +
        '<span class="dv-pop-art"><img alt="" draggable="false" decoding="async"></span>' +
        '<span class="dv-pop-who"><b class="dv-pop-name"></b><span class="dv-pop-line"></span></span>' +
      '</div>' +
      '<p class="dv-pop-intro" data-i18n-skip hidden></p>' +
      '<div class="dv-pop-acts">' +
        '<button type="button" class="dv-btn-room">마이룸 구경하기</button>' +
        '<button type="button" class="dv-btn-report" aria-label="이 친구 신고">🚩 신고</button>' +
      '</div>';
    layer.appendChild(popEl);
    popImg = popEl.querySelector('.dv-pop-art img');
    popName = popEl.querySelector('.dv-pop-name');
    popLine = popEl.querySelector('.dv-pop-line');
    popIntro = popEl.querySelector('.dv-pop-intro');
    popEl.querySelector('.dv-pop-close').addEventListener('click', closePop);
    popEl.querySelector('.dv-btn-room').addEventListener('click', onVisit);
    popEl.querySelector('.dv-btn-report').addEventListener('click', onReport);
    return popEl;
  }

  function togglePop(v, el){
    if (popVisitor === v) { closePop(); return; }
    openPop(v, el);
  }

  function openPop(v, el){
    if (!enabled || !layer || overlayOpen()) return;
    ensurePop();
    popVisitor = v;
    popImg.src = v.dollImg;
    popName.textContent = v.dollName || '';
    popLine.textContent = v.nickname + '님 마을에서 놀러 왔어요!';
    if (v.intro) { popIntro.textContent = v.intro; popIntro.hidden = false; }
    else { popIntro.textContent = ''; popIntro.hidden = true; }
    for (var i = 0; i < visitors.length; i++) visitors[i].el.classList.toggle('is-open', visitors[i] === v);
    if (el) el.setAttribute('aria-expanded', 'true');
    popEl.hidden = false;
    placePop();
  }

  function closePop(){
    if (popVisitor && popVisitor.el) { popVisitor.el.classList.remove('is-open'); popVisitor.el.removeAttribute('aria-expanded'); }
    popVisitor = null;
    if (popEl) popEl.hidden = true;
    kick();
  }

  function placePop(){
    if (!popVisitor || !popEl || popEl.hidden || !atlas) return;
    var ar = atlas.getBoundingClientRect();
    if (!ar.width || !ar.height) return;
    var ax = ar.width, ay = ar.height;
    var pw = popEl.offsetWidth || Math.min(ax * 0.62, 250);
    var ph = popEl.offsetHeight || 120;
    var halfPct = (pw / 2) / ax * 100 + 1.2;
    var cx = clamp(popVisitor.px, halfPct, 100 - halfPct);
    popEl.style.left = cx.toFixed(2) + '%';
    var tail = (popVisitor.px - cx) / 100 * ax;
    popEl.style.setProperty('--tail', clamp(tail, -(pw / 2 - 16), (pw / 2 - 16)).toFixed(1) + 'px');

    /* 안전 구역 — 상단 배너(.map-top)와 하단 전광판(.map-bottom)을 피한다 */
    var sr = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    var topEl = screen.querySelector('.map-top');
    var tOver = topEl ? Math.max(0, topEl.getBoundingClientRect().bottom - sr.top) : 0;
    var botEl = screen.querySelector('.map-bottom');
    var bOver = botEl ? Math.max(0, sr.bottom - botEl.getBoundingClientRect().top) : 0;
    var safeTop = sr.top + tOver + 4, safeBottom = sr.bottom - bOver - 4;

    var feetY = ar.top + (popVisitor.py / 100) * ay;        /* 인형 발 (뷰포트 좌표) */
    var gapUp = 0.13 * ax + 8;                              /* 인형 키(13cqw) + 여백 */
    var tag = popVisitor.tagEl;
    var tagBottom = tag ? tag.getBoundingClientRect().bottom : (feetY + 20);
    var gapDown = Math.max(8, tagBottom - feetY + 4);       /* 닉네임 태그 아래 */
    var aboveTop = feetY - gapUp - ph;
    var belowTop = feetY + gapDown;
    var below = false, top;
    if (aboveTop >= safeTop) top = aboveTop;
    else if (belowTop + ph <= safeBottom) { below = true; top = belowTop; }
    else {
      var spaceAbove = feetY - gapUp - safeTop;
      var spaceBelow = safeBottom - (feetY + gapDown);
      if (spaceAbove >= spaceBelow) top = Math.max(safeTop, aboveTop);
      else { below = true; top = Math.min(belowTop, safeBottom - ph); }
    }
    popEl.classList.toggle('is-below', below);
    popEl.style.top = ((top - ar.top) / ay * 100).toFixed(2) + '%';
  }

  /* ---------- 카드 버튼 ---------- */
  function onVisit(){
    var v = popVisitor;
    if (!v) return;
    var cc = cloud();
    closePop();
    if (!cc || typeof cc.visitMyRoom !== 'function') { toast('지금은 마이룸을 구경할 수 없어요. 잠시 후 다시 시도해 주세요.'); return; }
    visitingFromMap = true;
    /* 기존 마이룸 방문 함수 — 돌아오면 마을 지도로 */
    cc.visitMyRoom(v.nickname, { returnScreen: 'map' });
    setTimeout(function(){ visitingFromMap = false; }, 9000);
  }

  function onReport(){
    var v = popVisitor;
    if (!v) return;
    /* 🚩 [PR #38 연동 지점]
       PR #38(feat/privacy-age-gate-draft)의 supabase/migrations/2026-12-22_player_reports_draft.sql 이
       라이브 DB에 적용되면 이 버튼을 아래 RPC 호출로 바꾼다 —
         ClawCloud.rpc('report_player', { p_player_id: me.id, p_secret: me.token,
             p_target_nickname: v.nickname, p_reason: '...', p_detail: null, p_context: 'town_visit' })
       그 전까지는 접수(쓰기) 0건 — 준비 중 안내 토스트만 띄운다. */
    toast('🚩 신고 기능은 준비 중이에요 · 지금은 운영자 메일(haetsalgalpi@gmail.com)로 알려 주세요');
  }

  /* ---------- 새로 뽑기 ---------- */
  function refresh(){
    if (!enabled) return Promise.resolve([]);
    if (loading) return loading;
    if (!ensureLayer()) return Promise.resolve([]);
    closePop();
    stop();
    loading = fetchVisitors().then(function(list){
      loading = null;
      if (!enabled) return [];
      visitors = list;
      loadedAt = Date.now();
      lastSelf = normNick(selfNick());
      renderVisitors();
      if (visitors.length && isMapActive()) kick();
      return visitors;
    }).catch(function(){
      loading = null;
      hideLayer();
      return [];
    });
    return loading;
  }

  function onEnterMap(){
    if (!enabled) return;
    if (!ensureLayer()) return;
    var self = normNick(selfNick());
    if (visitors.length && self === lastSelf && (Date.now() - loadedAt) < STALE_MS) {
      layer.hidden = false;
      paintAll();
      kick();
      return;
    }
    refresh();
  }

  /* ---------- 설정 토글 (설정 시트 안의 작은 버튼) ---------- */
  function paintToggle(){
    var btn = document.getElementById('dvToggle');
    if (!btn) return;
    btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    btn.classList.toggle('off', !enabled);
  }
  function setEnabled(on){
    on = !!on;
    if (enabled === on) return enabled;
    enabled = on;
    writeEnabled(enabled);
    paintToggle();
    if (!enabled) { hideLayer(); }
    else if (isMapActive()) { lastSelf = null; refresh(); }
    return enabled;
  }

  /* ---------- 이벤트 연결 ---------- */
  function bind(){
    var tgl = document.getElementById('dvToggle');
    if (tgl) tgl.addEventListener('click', function(){ setEnabled(!enabled); });

    document.addEventListener('claw:screen', function(e){
      var name = e && e.detail && e.detail.name;
      if (name === 'map') { onEnterMap(); return; }
      closePop();
      stop();
      if (name === 'myroom-visit' && visitingFromMap) {
        visitingFromMap = false;
        var back = document.getElementById('mrVisitBack');
        if (back) back.textContent = '← 마을로';
      } else if (name !== 'myroom-visit') {
        visitingFromMap = false;
      }
    });

    document.addEventListener('click', function(e){
      if (!popVisitor) return;
      var t = e.target;
      if (popEl && t && popEl.contains && popEl.contains(t)) return;
      if (t && t.closest && t.closest('.dv-doll')) return;
      closePop();
    }, true);

    document.addEventListener('keydown', function(e){
      if (e.key === 'Escape' && popVisitor) closePop();
    });

    document.addEventListener('visibilitychange', function(){
      if (document.hidden) stop(); else kick();
    });
    if (mq && mq.addEventListener) mq.addEventListener('change', function(){ applyMotion(); });
    else if (mq && mq.addListener) mq.addListener(function(){ applyMotion(); });

    window.addEventListener('resize', function(){
      if (!layer || layer.hidden) return;
      paintAll();
      if (popVisitor) placePop();
    });

    if (scroller) scroller.addEventListener('scroll', function(){ if (popVisitor) placePop(); }, { passive: true });

    document.addEventListener('claw:i18n', function(){ paintToggle(); });
  }

  function applyMotion(){
    if (prefersReduced()) { stop(); paintAll(); }
    else kick();
  }

  /* ---------- 시작 ---------- */
  function init(){
    ensureLayer();
    paintToggle();
    bind();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.ClawDollVisit = {
    get enabled(){ return enabled; },
    isEnabled: function(){ return enabled; },
    setEnabled: setEnabled,
    refresh: refresh,
    closePop: closePop,
    list: function(){
      return visitors.map(function(v){
        return { nickname: v.nickname, dollId: v.dollId, dollName: v.dollName, intro: v.intro, lane: v.lane ? v.lane.id : '' };
      });
    },
    lanes: function(){ return lanes.map(function(l){ return { id: l.id, len: +l.len.toFixed(2) }; }); }
  };
})();
