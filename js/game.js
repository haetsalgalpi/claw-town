/* =========================================================
   game.js — 클로 타운 본체
   뽑기방 · 마을 · 식당 · 도감 · 테마 · 전광판
   ========================================================= */
(function(){
  'use strict';

  var DATA = window.CLAW_DATA;
  var Store = window.ClawTown.storage;
  var PH = window.ClawTown.physics;
  var clamp = PH.clamp, lerp = PH.lerp, rnd = PH.rnd;

  /* ---------- 웹에서도 나는 손맛(진동) ----------
     `claw:haptic` 을 듣는 곳은 js/android.js 안드로이드 네이티브 앱(Haptics)뿐이라,
     모바일 웹 브라우저에서는 집게·획득 순간에 아무 느낌이 없었다.
     같은 이벤트를 웹에서는 짧게 navigator.vibrate 로 울려 준다(앱은 네이티브가 맡음). */
  var HAPTIC_MS = 18;
  var NATIVE_HAPTIC = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  /* ---------- 진동 설정 (내 정보 → 진동 켜기/끄기) ----------
     localStorage `clawtown_vibrate` 에 'on' | 'off' 로 저장한다(기본 켜기).
     웹(Vibration API)과 앱(Capacitor Haptics) 모두 이 값을 먼저 확인하므로,
     끄면 뽑기·광산·각성·안내서 어디에서도 진동이 울리지 않는다. */
  var VIBE_KEY = 'clawtown_vibrate';
  function vibrationOn(){
    try{ return localStorage.getItem(VIBE_KEY) !== 'off'; }catch(e){ return true; }
  }
  function setVibration(on){
    try{ localStorage.setItem(VIBE_KEY, on ? 'on' : 'off'); }catch(e){}
    try{ document.dispatchEvent(new CustomEvent('claw:vibration', { detail:{ on: !!on } })); }catch(e){}
  }
  function webVibrate(pattern){
    if(!vibrationOn()) return false;
    try{
      if(typeof navigator.vibrate !== 'function') return false;
      navigator.vibrate(pattern);
      return true;
    }catch(e){ return false; }
  }
  window.ClawVibration = { KEY: VIBE_KEY, isOn: vibrationOn, setOn: setVibration, vibrate: webVibrate };
  function haptic(ms){
    if(!vibrationOn()) return false;
    if(NATIVE_HAPTIC) return false;
    return webVibrate(ms || HAPTIC_MS);
  }
  window.ClawHaptic = haptic;
  document.addEventListener('claw:haptic', function(){ haptic(HAPTIC_MS); });

  var DOLLS = DATA.DOLLS;
  var DOLLS_BY = {};
  DOLLS.forEach(function(d){ DOLLS_BY[d.id] = d; });
  /* ★4 기념 인형 — 기계·도감 누적 수·판매·각성·광산 어디에도 넣지 않는 우편 전용 인형.
     도감에서는 아래 '기념' 구역에만 보이고, 보통 도감 수는 BASE_DOLLS 로 센다. */
  var GIFT_DOLLS = DOLLS.filter(function(d){ return !!d.commemorative; });
  var GIFT_SET = {};
  GIFT_DOLLS.forEach(function(d){ GIFT_SET[d.id] = true; });
  var BASE_DOLLS = DOLLS.filter(function(d){ return !GIFT_SET[d.id]; });
  function isGiftDoll(id){ return !!GIFT_SET[id]; }
  var MACHINES = DATA.MACHINES;
  var MACHINE_BY = {};
  MACHINES.forEach(function(m){
    m.pool = (m.dolls || []).map(function(id){ return DOLLS_BY[id]; }).filter(Boolean);
    MACHINE_BY[m.id] = m;
  });
  /* 테마·시즌 기계 인형은 그림 여백이 커서 작아 보인다.
     도감 id·물리·확률은 그대로 두고 표시 배율만 올려 기본 인형과 체감 크기를 맞춘다.
     기계별 배율은 data.js MACHINES[].imgBoost (상시 기관 인형의 보이는 키·면적과 실측 비교).
     날개·깃털이 넓은 종은 과하게 겹치지 않게 상한을 낮춘다. */
  var IMG_BOOST_CAP = {
    guardian_phoenix:1.07, ancient_crystal_dragon:1.08, dreamcatcher_owl:1.02,
    baby_mandragora:1.03, strawberry_parfait_princess:1.06,
    sleeping_baby_dragon:1.10, lullaby_musicbox_cat:1.10, star_candy_bear:1.10
  };
  MACHINES.forEach(function(m){
    if(!m.imgBoost) return;
    m.pool.forEach(function(d){
      if(d.imgBoost) return;
      d.imgBoost = IMG_BOOST_CAP[d.id] || m.imgBoost;
    });
  });
  var ROT_MS = DATA.ROTATION.rotateIntervalMs;
  var REFILL_MS = DATA.MACHINE_REFILL_MS;
  var PITY_MAX = DATA.PITY_MAX;
  var SECRET_COUNT = DOLLS.filter(function(d){ return d.grade === 'secret'; }).length;
  /* ---------- 기계 아이콘 (이모지 대신 쓰는 자체 SVG) ---------- */
  var MACHINE_ICONS = {
    cake: '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<ellipse cx="12" cy="21.2" rx="9.4" ry="1.8" fill="#ffd9e4"/>' +
      '<path d="M4.6 13.2h14.8v5.6c0 1.4-1.1 2.4-2.4 2.4H7c-1.3 0-2.4-1-2.4-2.4z" fill="#f7c9a0" stroke="#a4693f" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<path d="M4.6 15.2c1.5 1.1 3 .1 4.5.8 1.3.6 2.2 1.4 3.6.8 1.4-.6 2.3-1.3 3.7-.7 1.1.5 2 .8 3 .2" fill="none" stroke="#fff6ea" stroke-width="1.5" stroke-linecap="round"/>' +
      '<path d="M4.6 10.4c0-1.7 1.2-2.8 2.9-2.8h9c1.7 0 2.9 1.1 2.9 2.8v2.8H4.6z" fill="#fff3dc" stroke="#a4693f" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<path d="M7.6 7.8c.9 0 1 1 .6 1.9-.3.7-.3 1.2 0 1.5M12 7.8c.9 0 1 1 .6 1.9-.3.7-.3 1.2 0 1.5M16.4 7.8c.9 0 1 1 .6 1.9-.3.7-.3 1.2 0 1.5" fill="none" stroke="#f5a9c4" stroke-width="1.5" stroke-linecap="round"/>' +
      '<path d="M9.4 5.2c0-1.6 1.2-2.7 2.6-2.7s2.6 1.1 2.6 2.7c0 1.4-1.2 2.3-2.6 2.3S9.4 6.6 9.4 5.2z" fill="#e8506e" stroke="#b8324e" stroke-width="1.1"/>' +
      '<path d="M12 2.6c-.5-1-1.6-1.2-2.3-.7.4.9 1.3 1.3 2.3 1.3.9 0 1.8-.5 2.2-1.4-.8-.5-1.8-.2-2.2.8z" fill="#79b45a"/>' +
      '</svg>',
    paw: '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<ellipse cx="12" cy="15.8" rx="5.3" ry="4.5" fill="#ffb8d8" stroke="#a05478" stroke-width="1.4"/>' +
      '<ellipse cx="5.9" cy="10.2" rx="2.2" ry="2.5" fill="#ffb8d8" stroke="#a05478" stroke-width="1.3"/>' +
      '<ellipse cx="9.9" cy="6.9" rx="2.1" ry="2.5" fill="#ffb8d8" stroke="#a05478" stroke-width="1.3"/>' +
      '<ellipse cx="14.4" cy="6.9" rx="2.1" ry="2.5" fill="#ffb8d8" stroke="#a05478" stroke-width="1.3"/>' +
      '<ellipse cx="18.2" cy="10.4" rx="2.1" ry="2.4" fill="#ffb8d8" stroke="#a05478" stroke-width="1.3"/>' +
      '</svg>',
    rice: '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M12 3.4c1 0 1.7.6 2.6 2.2l4.4 7.6c.9 1.6 1.3 2.4 1.3 3.3 0 1.9-1.5 3.3-3.4 3.3H7.1c-1.9 0-3.4-1.4-3.4-3.3 0-.9.4-1.7 1.3-3.3l4.4-7.6C10.3 4 11 3.4 12 3.4z" fill="#fffaf0" stroke="#8a5a3a" stroke-width="1.5" stroke-linejoin="round"/>' +
      '<path d="M8.6 20h6.8v-3.6c0-.6-.5-1.1-1.1-1.1H9.7c-.6 0-1.1.5-1.1 1.1z" fill="#33403a"/>' +
      '<circle cx="10.2" cy="11.6" r=".85" fill="#3a2a24"/><circle cx="13.8" cy="11.6" r=".85" fill="#3a2a24"/>' +
      '</svg>',
    sparkle: '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M12 2.4l2.1 6.2 6.2 2.1-6.2 2.1L12 19l-2.1-6.2L3.7 10.7l6.2-2.1z" fill="#ffe9a8" stroke="#d8a52b" stroke-width="1.3" stroke-linejoin="round"/>' +
      '<path d="M18.6 15.2l.9 2.5 2.5.9-2.5.9-.9 2.5-.9-2.5-2.5-.9 2.5-.9z" fill="#c4d9f5" stroke="#7a90c0" stroke-width="1"/>' +
      '</svg>',
    moon: '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M15.8 3.2a8.4 8.4 0 1 0 4.8 14.2A9.2 9.2 0 0 1 15.8 3.2z" fill="#ffe9a8" stroke="#d8b04a" stroke-width="1.5" stroke-linejoin="round"/>' +
      '<path d="M6.4 4.6l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z" fill="#f2e9ff" stroke="#b8a5e8" stroke-width="1"/>' +
      '<circle cx="4.6" cy="16.4" r=".9" fill="#ffe9a8"/><circle cx="8.2" cy="19" r=".7" fill="#c4d9f5"/>' +
      '</svg>',
    wand: '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M4.6 19.4 15 9" stroke="#6b4a8e" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M4.6 19.4 15 9" stroke="#dfc080" stroke-width="1.3" stroke-linecap="round"/>' +
      '<path d="M16.6 3.4l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5L11.6 8.4l3.5-1.5z" fill="#ffe9a8" stroke="#c9a44a" stroke-width="1.3" stroke-linejoin="round"/>' +
      '<circle cx="8.6" cy="7.4" r="1" fill="#a58ad8"/><circle cx="5.4" cy="12.4" r=".8" fill="#65c9a5"/>' +
      '</svg>',
    gift: '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<rect x="3.6" y="10" width="16.8" height="10.4" rx="2" fill="#e85a6e" stroke="#9a3040" stroke-width="1.5"/>' +
      '<rect x="3.6" y="6.4" width="16.8" height="3.6" rx="1.4" fill="#f2808f" stroke="#9a3040" stroke-width="1.4"/>' +
      '<path d="M12 6.4v14" stroke="#fff0cc" stroke-width="2"/>' +
      '<path d="M12 6.2c-1.4-2.6-5.4-2.4-5.4.2 0 1.6 2.6 1.8 5.4-.2 2.8 2 5.4 1.8 5.4.2 0-2.6-4-2.8-5.4-.2z" fill="#fff0cc" stroke="#9a3040" stroke-width="1.2"/>' +
      '</svg>',
    strawberry: '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M12 21.6c-4.4-2.4-6.8-6.1-6.8-9.6 0-2 1.6-3.4 3.6-3.4 1.3 0 2.4.6 3.2 1.6.8-1 1.9-1.6 3.2-1.6 2 0 3.6 1.4 3.6 3.4 0 3.5-2.4 7.2-6.8 9.6z" fill="#e8506e" stroke="#b8324e" stroke-width="1.1" stroke-linejoin="round"/>' +
      '<circle cx="9.6" cy="12.2" r=".7" fill="#ffe2a1"/><circle cx="12.6" cy="14.4" r=".7" fill="#ffe2a1"/><circle cx="14.6" cy="11.4" r=".7" fill="#ffe2a1"/><circle cx="10.4" cy="16.4" r=".7" fill="#ffe2a1"/><circle cx="13.4" cy="18.2" r=".6" fill="#ffe2a1"/>' +
      '<path d="M12 8.4c-.3-2-2.2-3.3-4.4-2.8.4 1.5 1.6 2.5 3.1 2.7-.7.4-1.9.4-2.6.1.3 1.1 1.4 1.7 2.4 1.5.9 1.1 2.4 1.4 3.5.7-.7-.2-1.4-.6-1.9-1.2 1.5-.2 2.7-1.2 3.1-2.7-2.2-.5-4.1.8-4.4 2.8z" fill="#79b45a"/>' +
      '</svg>'
  };
  function machineIconHTML(m){
    return (m && m.icon && MACHINE_ICONS[m.icon]) ? MACHINE_ICONS[m.icon] : '';
  }

  /* ---------- 저장 프로필 ---------- */
  /* 우편 보상 누계 사본 — 서버 save_player 가 이 값과 서버 누계의 차액만 코인·티켓에 더한다.
     그래서 이 값을 잃은 채 저장하면 이미 받은 보상이 매번 다시 더해진다(무한 복사 버그).
     키를 기본값에 반드시 두어, 새로고침 뒤에도 세이브에 남게 한다. */
  function mailboxCopy(v){
    if(!v || typeof v !== 'object' || Array.isArray(v)) return null;
    return {
      coinCredits: Math.max(0, Math.floor(Number(v.coinCredits) || 0)),
      ticketCredits: Math.max(0, Math.floor(Number(v.ticketCredits) || 0))
    };
  }
  /* 우편 칭호는 항상 '객체'로 둔다 — null 을 보내면 서버의 합집합(null || {})이
     배열 [null, {}] 을 만들고, 저장할 때마다 원소가 늘어나 세이브가 부풀어 오른다. */
  function mailTitlesCopy(v){
    return (v && typeof v === 'object' && !Array.isArray(v)) ? Object.assign({}, v) : {};
  }
  var S = {
    coins: DATA.START_COINS, tickets: 0, awakenTicket: 0, pity: 0, tries: 0, streak: 0,
    got: {}, found: {}, machine: 'a1', theme: 'light', buff: null, foodBuff: null, potatoTotal: 0,
    coinsEarned: 0, coinsSpent: 0, peakCoins: 0, shiftsCompleted: 0, dollsSold: 0,
    featureGuides: null, residentTour: null, workshop:null, paco:null, workshopTour:null,
    sandwichOrders: 0, sandwichShifts: 0, sandwichDay: '', sandwichPlays: 0,
    dishDay: '', dishPlays: 0, dishBest: 0, dishShifts: 0,
    wishGuest: null, wishFountain: null, wishOwner: null,
    pushMachines: null, hiddenTitles: null, collectionClaims: {}, collectionCompleted: {},
    vouchers: {},   /* 우편으로 받은 특수 재화 (가구 교환권 등) */
    mailbox: null,  /* 우편 보상 누계(coinCredits·ticketCredits) — 서버가 확정한 값의 사본 */
    mailTitles: {}, /* 우편으로 받은 칭호 — 항상 객체(비어 있어도) */
    garden: null,   /* 마법의 정원 — 밭·물뿌리개·도감 (js/garden.js) */
    kitchen: null,  /* 🌱 내 텃밭 — 작물 밭·식재료 재고 (js/kitchen-core.js · kitchen.js) */
    mine: null,     /* ⛏️ 새싹 광산 — 원석·장신구·프리셋 (js/mine-link.js) */
    ads: null,      /* 📺 보상형 광고 — 오늘·이번 주 받은 횟수 (js/ads.js, KST 날짜로 초기화) */
    awakening: null,/* ✨ 인형 각성 — { 인형id: 단계 } (js/mine-link.js DollAwaken) */
    encounter: null,/* 🎙️ 우연한 만남 — KST 날짜별 상한·본 대사 (js/encounter.js) */
    mute: false, bgm: true, lastCoin: 0, version: 1
  };
  /* 게스트 기본값의 사본 — 로그아웃할 때 이 기기의 세이브를 버리고 여기로 되돌린다.
     (S 는 loadProfile 이 곧바로 덮어쓰므로 그 전에 떠 둔다) */
  var DEFAULT_PROFILE = JSON.stringify(S);
  (function loadProfile(){
    var p = Store.get('profile', null);
    if(p && typeof p === 'object'){
      Object.keys(S).forEach(function(k){ if(p[k] !== undefined) S[k] = p[k]; });
      if(!S.got || typeof S.got !== 'object') S.got = {};
      if(!S.found || typeof S.found !== 'object') S.found = {};
      if(S.awakening && (typeof S.awakening !== 'object' || Array.isArray(S.awakening))) S.awakening = {};
      /* 예전 저장값에는 발견 기록이 따로 없으니 보유분으로 채운다 */
      Object.keys(S.got).forEach(function(k){ if(S.got[k] > 0) S.found[k] = true; });
      /* 푸쉬 뽑기 — 처음 들어올 때는 기계가 하나뿐이라 aquariumPush 하나로 저장했다 */
      if(p.pushMachines && typeof p.pushMachines === 'object') S.pushMachines = Object.assign({}, p.pushMachines);
      else if(p.aquariumPush) S.pushMachines = { aquarium:p.aquariumPush };
    }
    if(!S.pushMachines || typeof S.pushMachines !== 'object') S.pushMachines = {};
    else S.pushMachines = Object.assign({}, S.pushMachines);
    if(!S.vouchers || typeof S.vouchers !== 'object') S.vouchers = {};
    /* 우편 보상 누계·우편 칭호는 저장값에서 그대로 받아 두되 사본으로 (원본 공유 금지) */
    S.mailbox = mailboxCopy(S.mailbox);
    S.mailTitles = mailTitlesCopy(S.mailTitles);
    S.collectionClaims = Object.assign({}, S.collectionClaims);
    S.collectionCompleted = Object.assign({}, S.collectionCompleted);
    if(!S.lastCoin) S.lastCoin = Date.now();
    if(!MACHINE_BY[S.machine] || MACHINE_BY[S.machine].locked) S.machine = 'a1';
    if(S.theme !== 'light' && S.theme !== 'dark') S.theme = 'light';
    /* 천장이 28 → 15로 내려갔다 — 예전 저장값이 더 쌓여 있으면 다음 시도에 바로 확정 */
    S.pity = Math.min(PITY_MAX, Math.max(0, Math.floor(S.pity || 0)));
    if(typeof S.bgm !== 'boolean') S.bgm = true;
    /* 🌱 내 텃밭 — 기존 저장에는 없는 새 필드만 채운다(다른 진행도·마법 정원은 그대로) */
    if(window.ClawKitchenCore && window.ClawKitchenCore.ensureProfile) window.ClawKitchenCore.ensureProfile(S);
  })();
  /* ---------- ✨ 가구 효과 도우미 ----------
     2차 실연동 — 장착 슬롯이 0개면 아무 값도 바뀌지 않는다(기존과 100% 동일).
     수치는 js/furniture-effects.js 의 ctx() 만 본다. */
  function fxctx(){
    try { return window.FurnitureFX && window.FurnitureFX.current ? window.FurnitureFX.current() : null; }
    catch(e){ return null; }
  }
  /* 확정 천장 — 가구 효과 36(스테인드글라스 빛무리)을 장착하면 14번, 아니면 15번.
     저장된 S.pity 는 장착·해제로 바꾸지 않고, 비교·증가·표시만 이 값을 쓴다. */
  function pityMax(){
    var c = fxctx();
    return PITY_MAX - (c && c.value('36') ? 1 : 0);
  }
  /* 알바 보상 — 01 증가(%) 뒤 02 확률이면 2배.
     가구와 음식(식당 15분 효과)이 같이 올렸으면 그렇다고 적는다. */
  function fxJobPay(base){
    var out = { base:base, add:0, doubled:false, total:base, extra:0, line:'', label:'', mark:'✨' };
    var c = fxctx();
    if(!c || !c.any() || !(base > 0)) return out;
    var r = c.jobPay(base);
    if(r.extra > 0){
      r.line = (r.label || '✨ 가구 효과') + ' +' + r.extra + ' 코인' + (r.doubled ? ' · 2배 발동!' : '');
    }
    return r;
  }
  /* 효과 출처 이름 — '✨ 가구 효과' · '🍽️ 음식 효과' · '✨🍽️ 가구·음식 효과' */
  function fxTag(code){
    var c = fxctx();
    return (c && c.fxLabel) ? c.fxLabel(code) : '✨ 가구 효과';
  }
  /* 인형 판매(교환) — 03 판매가 증가(%). cnt 개 합계와 단가 표시를 함께 돌려준다 */
  function fxSell(unit, cnt){
    var base = unit * cnt;
    var out = { unit:unit, cnt:cnt, pct:0, unitEff:unit, total:base, bonus:0, label:'' };
    var c = fxctx();
    if(!c || !c.any() || !(base > 0)) return out;
    var p = c.up('03');
    if(!p) return out;
    out.pct = p;
    out.unitEff = Math.round(unit * (1 + p / 100) * 100) / 100;
    out.total = Math.round(base * (1 + p / 100));
    out.bonus = out.total - base;
    out.label = fxTag('03');
    return out;
  }
  function changeCoins(amount, track){
    // Capture the pre-spend balance for profiles created before peakCoins existed.
    S.peakCoins = Math.max(S.peakCoins, S.coins);
    S.coins += amount;
    S.peakCoins = Math.max(S.peakCoins, S.coins);
    if(track && amount > 0) S.coinsEarned += amount;
    if(track && amount < 0) S.coinsSpent -= amount;
  }
  var Hidden = window.ClawHiddenTitles;
  var hiddenNotice = null;
  var pullPending = false, firstPull = false;
  function checkHidden(room, starter){
    room = room || Store.get('myroom', null);
    var data = window.MyRoomData;
    room = room && data ? Object.assign({}, room, {itemById:data.itemById}) : null;
    if(!Hidden.check(S, room, DOLLS_BY, starter)) return false;
    if(hiddenNotice === null){
      hiddenNotice = setTimeout(function(){
        hiddenNotice = null;
        toast('숨겨진 칭호를 발견했어요!');
      }, 250);
    }
    return true;
  }
  function recordPullResult(won){
    if(!pullPending) return;
    Hidden.result(Hidden.state(S), won);
    pullPending = false;
  }
  var Collections = window.ClawCollections;
  function reconcileCollectionClaims(){
    var saved = Store.get('profile', null) || {};
    Object.assign(S.collectionCompleted, saved.collectionCompleted || {});
    Object.keys(saved.collectionClaims || {}).forEach(function(id){
      if(Object.prototype.hasOwnProperty.call(S.collectionClaims,id)) return;
      var coins = saved.collectionClaims[id];
      if(!Number.isSafeInteger(coins) || coins < 0) return;
      S.collectionClaims[id] = coins;
      creditCollectionCoins(coins);
    });
  }
  function creditCollectionCoins(coins){
    S.coins += coins;
    // Compatible with the activity progress fields when those titles are installed.
    if(Number.isSafeInteger(S.coinsEarned)) S.coinsEarned += coins;
  }
  /* ---------- 푸쉬 뽑기 ----------
     기계마다 판 상태를 profile.pushMachines[기계 id] 에 따로 담는다.
     판정·이동 계산은 js/push-machine.js, 테마 배치와 인형은 js/aquarium-data.js 가 맡는다.
     다른 푸쉬 기계를 더할 때 이 파일은 그대로 둔다. */
  function pushMachineId(id){
    var reg = window.ClawPushMachines;
    var def = reg && reg.get(id);
    if(def) return def.id;
    var list = reg ? reg.ids() : [];
    return list.length ? list[0] : null;
  }
  function pushEngine(id){ return window.ClawPushModel.engine(id); }
  function pushBoards(){
    if(!S.pushMachines || typeof S.pushMachines !== 'object') S.pushMachines = {};
    return S.pushMachines;
  }
  function pushBoardOf(profile, id){
    var engine = pushEngine(id);
    if(!engine) return null;
    var box = profile && profile.pushMachines;
    var saved = box && typeof box === 'object' ? box[id] : null;
    if(!saved && profile && profile.aquariumPush) saved = profile.aquariumPush;   /* 옛 저장값 */
    return engine.normalize(saved);
  }
  function pushBoard(id){
    id = pushMachineId(id);
    return pushBoardOf({pushMachines:pushBoards()}, id);
  }
  function refreshPush(id, force){
    id = pushMachineId(id);
    var engine = pushEngine(id);
    if(!engine) return {error:'푸쉬 뽑기 기계를 찾지 못했어요'};
    var board = pushBoard(id);
    var saved = Store.get('profile',null);
    if(saved && pushBoardOf(saved,id).revision !== board.revision){
      return {error:'다른 탭의 진행 기록이 있어요. 새로고침 후 이어서 해 주세요.'};
    }
    if(force && S.tickets<=0) return {error:'기계 초기화 티켓이 없어요'};
    var next = engine.refresh(board,Date.now(),force);
    if(next === board) return {board:board,changed:false};
    var account = window.ClawCloud && window.ClawCloud.account;
    reconcileWish(account ? account.id : null);
    if(force && S.tickets<=0) return {error:'기계 초기화 티켓이 없어요'};
    var boards = Object.assign({},pushBoards()); boards[id] = next;
    var profile = Object.assign({},S,{pushMachines:boards,tickets:S.tickets-(force ? 1 : 0)});
    if(!Store.set('profile',profile)) return {error:'새 판을 저장하지 못했어요.'};
    Object.assign(S,profile);
    updateWallet();
    return {board:next,changed:true};
  }
  const prices = window.WorkshopData.prices;
  function pullPrice(){ return prices[machineById(S.machine).cat]; }
  function playPush(id, aim){
    if(typeof id === 'object' && id !== null){ aim = id; id = null; }   /* playPush(aim) 옛 호출 */
    id = pushMachineId(id);
    var engine = pushEngine(id);
    if(!engine) return {error:'푸쉬 뽑기 기계를 찾지 못했어요'};
    var refresh = refreshPush(id,false);
    if(refresh.error) return refresh;
    if(refresh.changed) return {error:'새 인형이 채워졌어요. 다시 조준해 주세요.'};
    if(S.coins<prices.theme) return {error:'코인이 부족해요 · 마을 식당에서 코인을 벌 수 있어요'};
    reconcileCollectionClaims();
    var account = window.ClawCloud && window.ClawCloud.account;
    reconcileWish(account ? account.id : null);
    var shot = engine.shoot(refresh.board,aim);
    if(shot.error) return shot;
    var savedBoard = shot.state;
    /* 판을 다 뺐으면 곧바로 다음 판을 채운다 */
    if(!savedBoard.dolls.length){
      savedBoard = engine.boardFor(savedBoard.index+1, savedBoard.revision, Date.now());
      shot.boardCleared = true;
    }
    var boards = Object.assign({},pushBoards()); boards[id] = savedBoard;
    var next = Object.assign({},S,{
      pushMachines:boards, coins:S.coins-prices.theme, coinsSpent:S.coinsSpent+prices.theme, tries:S.tries+1,
      peakCoins:Math.max(S.peakCoins,S.coins), got:Object.assign({},S.got),found:Object.assign({},S.found),
      hiddenTitles:S.hiddenTitles ? JSON.parse(JSON.stringify(S.hiddenTitles)) : null,
      collectionCompleted:Object.assign({},S.collectionCompleted)
    });
    var hidden = Hidden.state(next);
    var first = Hidden.beginPull(hidden,Date.now());
    Hidden.result(hidden,shot.won.length>0);
    var wins = [];
    shot.won.forEach(function(w,i){
      var doll = DOLLS_BY[w.id];
      if(!doll) return;
      Hidden.acquire(hidden,doll, first && i===0);
      var had = next.got[doll.id] || 0;
      next.got[doll.id] = had+1;
      next.found[doll.id] = true;
      wins.push({id:doll.id, name:doll.name, def:doll, had:had, count:had+1});
    });
    if(!wins.length && shot.won.length) return {error:'인형 정보를 찾지 못했어요. 기계를 초기화해 주세요.'};
    /* ✨ 가구 효과 07 — 뽑기 성공 시 확률로 같은 인형 1마리 더 */
    var pushDupCtx = fxctx();
    if(wins.length && pushDupCtx && pushDupCtx.any() && pushDupCtx.chance('07')){
      var dupWin = wins[Math.floor(Math.random() * wins.length)];
      next.got[dupWin.id] = (next.got[dupWin.id] || 0) + 1;
      dupWin.count += 1;
      shot.dupFx = dupWin.name;
    }
    var room = Store.get('myroom',null), data = window.MyRoomData;
    var unlocked = Hidden.check(next,room && data ? Object.assign({},room,{itemById:data.itemById}) : null,DOLLS_BY);
    Collections.remember(next);
    window.Paco?.discovery(S,next);
    if(!Store.set('profile',next)) return {error:'뽑기 결과를 저장하지 못했어요. 다시 시도해 주세요.'};
    Object.assign(S,next);
    updateWallet();
    updateCollectionBadges();
    /* 🛡️ 뽑은 인형은 5초 디바운스를 기다리지 않고 바로 서버에 올린다 (기기 전환·앱 종료 직후 유실 방지) */
    try { if (window.ClawCloud && window.ClawCloud.pushSave) window.ClawCloud.pushSave(); } catch(e){}
    if(unlocked) toast('숨겨진 칭호를 발견했어요!');
    shot.wins = wins;
    return shot;
  }
  /* 발사 연출이 끝난 뒤 획득 카드 — 여러 마리면 한 장에 모아 보여준다 */
  function pushReward(shot){
    if(!shot || !shot.wins || !shot.wins.length) return;
    document.dispatchEvent(new Event('claw:haptic'));
    var wins = shot.wins;
    wins.forEach(function(w){
      if(w.def.stars>=3 && window.ClawCloud) window.ClawCloud.postPull(w.def.name,w.def.stars);
    });
    if(shot.dupFx) toast(fxTag('07') + ' · ' + shot.dupFx + ' 1마리 더 받았어요');
    if(wins.length === 1 && wins[0].had > 0) return;
    confetti();
    if(wins.length === 1){ openWinModal(wins[0].def,'push'); return; }
    openMultiWin(wins);
  }
  function openMultiWin(wins){
    openModal(
      '<div class="win-card win-multi">' +
        '<span class="win-badge">GOTCHA! ×' + wins.length + '</span>' +
        '<h2>한 번에 ' + wins.length + '마리!</h2>' +
        '<div class="win-multi-grid">' + wins.map(function(w){
          return '<figure class="wm-item"><div class="wm-art" data-wmid="' + w.id + '"></div>' +
            '<figcaption><b>' + w.def.name + '</b><small>' +
            (w.had ? '보유 ' + w.count + '개' : '처음 만난 친구') + '</small></figcaption></figure>';
        }).join('') + '</div>' +
        '<div class="win-actions"><button class="btn ghost" id="winDex">도감 보기</button>' +
        '<button class="btn primary" id="winAgain">한 번 더</button></div>' +
      '</div>'
    );
    wins.forEach(function(w){
      var host = document.querySelector('[data-wmid="' + w.id + '"]');
      if(!host) return;
      var cv = document.createElement('canvas');
      host.appendChild(cv);
      renderDollInto(cv, w.id, 92);
    });
    $('winAgain').addEventListener('click', closeModal);
    $('winDex').addEventListener('click', function(){ closeModal(); showScreen('dex'); });
  }

  var Wish = window.ClawWishData;
  function wishState(owner){
    return Wish.normalize(owner ? (S.wishOwner === owner ? S.wishFountain : null) : S.wishGuest) || Wish.initial();
  }
  /* 새 보상(공방 재료·정원 씨앗)은 코인·티켓과 같은 '누계(credit) 차액' 규칙으로 인벤토리에 넣는다.
     서버/기기가 남긴 누계와 이 기기 사본의 차이만 더하므로 어느 기기에서 받아도 한 번만 들어간다. */
  function creditGain(from,to,key){
    var a = from && Number(from[key]) || 0, b = to && Number(to[key]) || 0;
    return b > a ? b - a : 0;
  }
  function wishGrantItems(old,next,gamestate){
    var mats = Wish.materials.filter(function(m){ return creditGain(old.matCredits,next.matCredits,m.key) > 0; });
    var seeds = Wish.seeds.filter(function(s){ return creditGain(old.seedCredits,next.seedCredits,s.key) > 0; });
    if(mats.length){
      var base = gamestate.workshop && typeof gamestate.workshop === 'object' ? gamestate.workshop
        : {revision:0,stock:{},plans:{},locked:{},crafted:{},gift:-1};
      var stock = Object.assign({}, base.stock || {});
      mats.forEach(function(m){
        stock[m.key] = Math.max(0, Math.floor(Number(stock[m.key]) || 0)) + creditGain(old.matCredits,next.matCredits,m.key);
      });
      gamestate.workshop = Object.assign({}, base, {stock:stock, revision:(Math.floor(Number(base.revision)) || 0) + 1});
    }
    if(seeds.length){
      var g = gamestate.garden && typeof gamestate.garden === 'object' ? gamestate.garden : null;
      if(!g) g = {v:2, can:1, unlocked:3, plots:[null,null,null,null,null,null,null,null,null],
        dex:{}, seeds:{}, harvests:0, planted:0, dexRewards:{}, bulk:false, tour:null, seen:0};
      var bag = Object.assign({}, g.seeds || {});
      seeds.forEach(function(s){
        bag[s.id] = Math.max(0, Math.floor(Number(bag[s.id]) || 0)) + creditGain(old.seedCredits,next.seedCredits,s.key);
      });
      gamestate.garden = Object.assign({}, g, {seeds:bag, revision:(Math.floor(Number(g.revision)) || 0) + 1});
    }
  }
  function wishProfile(next,owner){
    var old = wishState(owner);
    if(old.totalWishes > next.totalWishes || old.coinCredits > next.coinCredits ||
      old.ticketCredits > next.ticketCredits || old.claimedMilestones.some(function(id){ return !next.claimedMilestones.includes(id); }) ||
      Wish.materials.some(function(m){ return creditGain(next.matCredits,old.matCredits,m.key) > 0; }) ||
      Wish.seeds.some(function(s){ return creditGain(next.seedCredits,old.seedCredits,s.key) > 0; })){
      return null;
    }
    var coins = next.coinCredits - old.coinCredits;
    var gamestate = Object.assign({},S,{
      got:Object.assign({},S.got),found:Object.assign({},S.found),
      coins:S.coins+coins,tickets:S.tickets+next.ticketCredits-old.ticketCredits,
      coinsEarned:S.coinsEarned+coins,peakCoins:Math.max(S.peakCoins,S.coins+coins)
    });
    wishGrantItems(old,next,gamestate);
    Wish.awards(next,'doll').forEach(function(r){
      gamestate.got[r.id] = Math.max(1,gamestate.got[r.id] || 0);
      gamestate.found[r.id] = true;
    });
    if(owner){ gamestate.wishOwner=owner; gamestate.wishFountain=next; }
    else gamestate.wishGuest=next;
    return gamestate;
  }
  function reconcileWish(owner){
    var saved = Store.get('profile',null);
    if(!saved) return;
    var cached = owner ? (saved.wishOwner === owner && saved.wishFountain) : saved.wishGuest;
    var next = cached && Wish.normalize(cached);
    var update = next && wishProfile(next,owner);
    if(update) Object.assign(S,update);
  }
  function applyWishState(state,owner){
    reconcileWish(owner);
    var next = wishProfile(state,owner);
    if(next)window.Paco?.discovery(S,next);
    if(!next || !Store.set('profile',next)) return false;
    Object.assign(S,next);
    updateWallet();
    updateCollectionBadges();
    if(window.ClawFountain) window.ClawFountain.updateBadge();
    return true;
  }

  function saveProfile(){
    checkHidden();
    try {
      reconcileCollectionClaims();
      var account = window.ClawCloud && window.ClawCloud.account;
      reconcileWish(account ? account.id : null);
      Collections.remember(S);
      var saved = Store.set('profile', S);
      if(saved) updateCollectionBadges();
      return saved;
    } catch(e){ return false; }
  }

  /* ---------- 소리 — WebAudio로 합성하는 효과음·배경음악 (js/audio.js, 외부 파일 없음) ---------- */
  var SND = {
    get enabled(){ return window.ClawAudio ? window.ClawAudio.enabled : false; },
    get bgm(){ return window.ClawAudio ? window.ClawAudio.bgmEnabled : false; },
    play: function(name, opt){ if(window.ClawAudio) window.ClawAudio.sfx(name, opt); },
    setEnabled: function(v){ if(window.ClawAudio) window.ClawAudio.setMaster(v); },
    setBgm: function(v){ if(window.ClawAudio) window.ClawAudio.setBgm(v); },
    scene: function(name){ if(window.ClawAudio) window.ClawAudio.setScene(name); },
    tension: function(power){ if(window.ClawAudio) window.ClawAudio.setTension(power); },
    motor: function(on){ if(!window.ClawAudio) return; if(on) window.ClawAudio.motor(); else window.ClawAudio.motorStop(); },
    /* 저장된 설정(전체 음소거·배경음악)을 오디오 모듈에 그대로 알린다 */
    apply: function(){
      if(!window.ClawAudio) return;
      window.ClawAudio.init({ master: S.mute !== true, bgm: S.bgm !== false });
    }
  };
  /* 인형 등급 → 획득 효과음 (일반 두 음 / 희귀 종소리 / 시크릿 팡파르) */
  function winSfx(def){
    if(!def) return 'gotCommon';
    var stars = def.stars || 0;
    if(stars >= 4 || def.grade === 'secret') return 'gotSecret';
    if(stars === 3 || def.grade === 'hard') return 'gotRare';
    return 'gotCommon';
  }
  function renderSoundBtn(){
    var b = $('btnSound');
    if(!b) return;
    var on = SND.enabled;
    /* 상단 바 아이콘 버튼 — 켜짐은 스피커, 꺼짐은 아이콘 위에 빗금(off 클래스) */
    b.classList.toggle('off', !on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    var label = on ? '소리 끄기' : '소리 켜기';
    b.setAttribute('aria-label', label);
    b.title = label;
  }
  function toggleSound(){
    var on = !SND.enabled;
    S.mute = !on;              /* 켜져 있으면 끄고, 꺼져 있으면 켠다 */
    SND.setEnabled(on);
    /* 음소거하면 지금 재생 중인 NPC 음성과 예약도 함께 멈춘다 */
    if (!on && window.ClawVoice) window.ClawVoice.stop();
    saveProfile();
    renderSoundBtn();
    renderBgmBtn();
    if(on) SND.play('tap');
  }
  function renderBgmBtn(){
    var b = $('btnBgm');
    if(!b) return;
    b.classList.toggle('off', !SND.bgm);
    b.setAttribute('aria-pressed', SND.bgm ? 'true' : 'false');
    b.setAttribute('aria-label', SND.bgm ? '배경음악 끄기' : '배경음악 켜기');
    b.title = SND.bgm ? '배경음악 끄기' : '배경음악 켜기';
    var t = b.querySelector('small');
    if(t) t.textContent = SND.bgm ? '음악' : '음악 꺼짐';
  }
  function toggleBgm(){
    var on = !SND.bgm;
    S.bgm = on;
    SND.setBgm(on);
    saveProfile();
    renderBgmBtn();
    if(on) SND.play('tap');
  }

  /* ---------- 사운드 3채널 볼륨 UI (SoundVol1) — 0 끄기 · 50 기본 · 100 더 크게 ---------- */
  var VOL_ROWS = [['volBgm', 'bgm'], ['volSfx', 'sfx'], ['volVoice', 'voice']];
  function soundVol(ch){
    try {
      if(window.ClawAudio && typeof window.ClawAudio.getVolume === 'function'){
        var v = window.ClawAudio.getVolume(ch);
        if(typeof v === 'number' && isFinite(v)) return Math.max(0, Math.min(100, Math.round(v)));
      }
    } catch(e){}
    return 50;
  }
  function volText(v){
    if(v <= 0) return I18n.t('끄기');
    if(v === 50) return I18n.t('기본 (50)');
    return String(v);
  }
  function renderVolumeUI(){
    for(var i = 0; i < VOL_ROWS.length; i++){
      var id = VOL_ROWS[i][0], ch = VOL_ROWS[i][1];
      var input = $(id), out = $(id + 'Val');
      var v = soundVol(ch);
      if(input){
        if(Number(input.value) !== v) input.value = String(v);
        input.setAttribute('aria-valuetext', volText(v));
      }
      if(out) out.textContent = volText(v);
    }
  }
  function setSoundVolume(ch, val, preview){
    var wasBgmOff = (ch === 'bgm' && !SND.bgm);
    var out = Number(val);
    try {
      if(window.ClawAudio && typeof window.ClawAudio.setVolume === 'function'){
        var r = window.ClawAudio.setVolume(ch, val);
        if(typeof r === 'number') out = r;
      }
    } catch(e){}
    /* #btnBgm 이 꺼져 있는데 배경음악 슬라이더를 0보다 올리면 자동으로 켠다 */
    if(ch === 'bgm' && out > 0 && wasBgmOff){
      S.bgm = true;
      SND.setBgm(true);
      saveProfile();
      renderBgmBtn();
    }
    renderVolumeUI();
    /* 효과음 슬라이더에서 손을 뗄 때(change) 가벼운 미리듣기 1회 */
    if(preview && ch === 'sfx' && out > 0 && SND.enabled) SND.play('tap');
  }
  function resetSoundVolumes(){
    for(var i = 0; i < VOL_ROWS.length; i++) setSoundVolume(VOL_ROWS[i][1], 50, false);
    renderVolumeUI();
  }

  /* 음식 버프 — 한 판 시작할 때마다 1판씩 소모 */
  function consumeBuff(){
    if(!S.buff || !(S.buff.left > 0)){ S.buff = null; renderBuff(); return; }
    S.buff.left -= 1;
    if(S.buff.left <= 0) S.buff = null;
    saveProfile(); renderBuff();
  }

  /* ---------- DOM ---------- */
  function $(id){ return document.getElementById(id); }
  var canvas = $('game'), ctx = canvas.getContext('2d');
  var potCanvas = $('potato'), potCtx = potCanvas.getContext('2d');
  var modal = $('modal'), modalBody = $('modalBody');
  /* 뽑기 성공 반응(claw:doll-won) — 결과 모달이 닫힌 뒤 리나·파코·에단이 한마디 한다.
     첫 획득(모달)은 닫힐 때, 중복 획득은 토스트 뒤에 한 번만 알린다. */
  var winReaction = null, winModalOpen = false;
  var lastFocus = null;

  /* ---------- 세계 ---------- */
  var world = new PH.World();
  var claw = { x: null, y: 0, open: 1, tx: null, vx: 0, speed: 0, prevSpeed: 0,
               sway: 0, amp: 0, hold: null, targetY: 0, closeT: 0, releaseT: 0, ax: 0, tickT: 0 };
  var phase = 'idle';
  var T = 0, lastTs = 0, currentScreen = 'myroom', rafId = null;
  var lobbyHourSlot = null;   /* 로비에 그려 둔 테마 로테이션 시각(UTC epoch hour) */
  var carryTapCount = 0, carryTapAt = 0;
  var motorOn = false;        /* 크레인 모터음이 울리는 중인지 */
  var attemptWon = false;
  var paidPull = false;       /* 이번 시도가 코인을 낸 유료 뽑기인지 (💍 31 환급 판정) */
  var particles = [];
  var dpr = 1;
  var stars = [];
  var keys = { left: false, right: false };
  var uiTimer = null;

  /* ---------- 작은 유틸 ---------- */
  var toastTimer = null;
  function toast(msg){
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ t.classList.remove('on'); }, 2600);
  }
  function fmtClock(ms){
    var s = Math.max(0, Math.ceil(ms/1000));
    return String(Math.floor(s/60)).padStart(2,'0') + ':' + String(s%60).padStart(2,'0');
  }
  function stars5(n){ var s = ''; for(var i=0;i<5;i++) s += (i < n ? '★' : '☆'); return s; }
  function el(tag, cls, html){
    var e = document.createElement(tag);
    if(cls) e.className = cls;
    if(html !== undefined) e.innerHTML = html;
    return e;
  }

  /* ---------- 인형 그리기 ---------- */
  /* PNG 인형 이미지 — 처음 그릴 때 비동기로 불러오고,
     도착하면 그 전에 그려 둔 캔버스(도감·수집 썸네일)를 다시 그린다. */
  var IMG_CACHE = {}, IMG_WAIT = [], SIL_CACHE = {};

  function dollImage(src){
    if(!src) return null;
    var im = IMG_CACHE[src];
    if(im === null) return null;                       /* 불러오기 실패 → 벡터 아트로 대체 */
    if(!im){
      im = new Image();
      IMG_CACHE[src] = im;
      im.onload = function(){ flushImgWait(src); };
      im.onerror = function(){ IMG_CACHE[src] = null; };
      im.src = src;
    }
    return (im.complete && im.naturalWidth > 0) ? im : null;
  }
  function flushImgWait(){
    var list = IMG_WAIT; IMG_WAIT = [];
    list.forEach(function(job){
      if(job.cv && job.cv.isConnected !== false) renderDollInto(job.cv, job.id, job.size, job.opts);
    });
  }
  /* 이미지가 차지할 단위 크기(그리기 좌표계 = 반지름 1)
     imgBoost — 테마 기계(디저트·꿈나라·마법학교) 인형을 기본 인형과 같은 체감 크기로 올린다. */
  function dollBox(def, im){
    var h = (def.imgScale || 2.06) * (def.imgBoost || 1);
    var ar = (im && im.naturalWidth && im.naturalHeight) ? im.naturalWidth / im.naturalHeight : 1;
    return { w: h * ar, h: h, y: def.imgY || 0 };
  }
  /* 실루엣용 오프스크린 캔버스 — 이미지를 단색으로 채운 형태 */
  function dollSilCanvas(src, im){
    var hit = SIL_CACHE[src];
    if(hit) return hit;
    var ar = im.naturalWidth / im.naturalHeight;
    var L = 256;
    var cw = ar >= 1 ? L : Math.max(1, Math.round(L * ar));
    var ch = ar >= 1 ? Math.max(1, Math.round(L / ar)) : L;
    var cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    var c2 = cv.getContext('2d');
    c2.drawImage(im, 0, 0, cw, ch);
    c2.globalCompositeOperation = 'source-in';
    var g = c2.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, SIL.top); g.addColorStop(1, SIL.dark);
    c2.fillStyle = g;
    c2.fillRect(0, 0, cw, ch);
    SIL_CACHE[src] = cv;
    return cv;
  }
  /* 단위 좌표계에 이미지 인형을 그린다. 그렸으면 true */
  function drawDollUnit(c, def, opts){
    var im = dollImage(def.img);
    if(!im) return false;
    var b = dollBox(def, im);
    var art = opts.sil ? dollSilCanvas(def.img, im) : im;
    if(!art) return false;
    c.drawImage(art, -b.w / 2, -b.h / 2 + b.y, b.w, b.h);
    return true;
  }
  function drawDollAt(c, def, x, y, r, rot, opts){
    opts = opts || {};
    c.save();
    c.translate(x, y);
    if(opts.shadow !== false){
      /* 접촉 그림자 — 바닥에 닿은 인형만 아주 옅고 부드럽게 */
      c.save();
      c.translate(0, r*(opts.shadowY === undefined ? 0.97 : opts.shadowY));
      c.scale(1, 0.20);
      var sg = c.createRadialGradient(0, 0, 0, 0, 0, r*0.86);
      sg.addColorStop(0, 'rgba(14,6,24,.26)');
      sg.addColorStop(0.55, 'rgba(14,6,24,.12)');
      sg.addColorStop(1, 'rgba(14,6,24,0)');
      c.fillStyle = sg;
      c.beginPath(); c.arc(0, 0, r*0.86, 0, 6.2832); c.fill();
      c.restore();
    }
    c.rotate(rot || 0);
    c.scale(r, r * (opts.squash || 1));
    try {
      if(!(def.img && drawDollUnit(c, def, opts))){
        var fn = ART[def.id] || ART.mochi_bear;
        fn(c, opts.sil ? SIL : def.c);
      }
    } catch(e){ /* 한 종의 오류가 화면 전체를 막지 않게 */ }
    c.restore();
  }
  function renderDollInto(cv, id, size, opts){
    opts = opts || {};
    var def = DOLLS_BY[id];
    if(!def) return;
    var d = Math.min(window.devicePixelRatio || 1, 2);
    var px = Math.round(size * d);
    cv.width = px; cv.height = px;
    cv.style.width = size + 'px'; cv.style.height = size + 'px';
    var c = cv.getContext('2d');
    c.setTransform(1,0,0,1,0,0);
    c.clearRect(0,0,px,px);
    c.setTransform(d,0,0,d,0,0);
    drawDollAt(c, def, size/2, size*0.56, size*0.31, 0, { shadow:false, sil: !!opts.sil });
    if(def.img && !dollImage(def.img)) IMG_WAIT.push({ cv:cv, id:id, size:size, opts:opts });
  }
  function makeThumb(id, size, opts){
    var cv = document.createElement('canvas');
    renderDollInto(cv, id, size, opts);
    return cv;
  }

  /* =========================================================
     마을 · 전광판
     ========================================================= */
  /* =========================================================
     마을 이벤트 슬라이드 배너
     — 자동 순환 · 좌우 버튼 · 인디케이터 점 · 터치 스와이프
     — .tw-events 마크업마다 하나씩 붙는다 (마을 지도 상단 · 첫 방문 팝업)
     ========================================================= */
  var EV_MS = 6000;
  var evCars = [];
  var evReduced = false;
  try { evReduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch(e){}

  /* 시즌 배너 운영 기간 — 오픈 전에는 클로타운 시장 계정에만 미리 보인다.
     기간이 끝나면 모두에게 닫힌다. season 필드가 없는 배너는 항상 보인다. */
  function bannerSeasonOpen(b){
    if(!b || !b.season) return true;
    var now = Date.now();
    var s = b.season.start ? Date.parse(b.season.start) : -Infinity;
    var e = b.season.end ? Date.parse(b.season.end) : Infinity;
    if(now >= e) return false;
    if(now >= s) return true;
    return isMayorAccount();
  }
  function bannerList(){
    var raw;
    if(DATA.EVENT_BANNERS && DATA.EVENT_BANNERS.length) raw = DATA.EVENT_BANNERS;
    else raw = (DATA.BILLBOARD_SLIDES || []).map(function(x){
      return { id:x.id, title:x.title, desc:x.body, bg:'linear-gradient(110deg,#ffe6f1,#fff4f9)' };
    });
    var list = raw.filter(bannerSeasonOpen);
    /* first:true 배너(1월 출석판 등 1순위)를 맨 앞으로 — 나머지는 지금 순서 그대로 */
    if(list.some(function(b){ return b && b.first; })){
      list.sort(function(a, b){ return (b && b.first ? 1 : 0) - (a && a.first ? 1 : 0); });
    }
    return list;
  }
  /* 그림에 글씨가 구워진 배너는 영어용 그림(imageEn)을 따로 쓴다 */
  function bannerImage(b){
    if(!b) return '';
    var en = false;
    try { en = !!(window.I18n && I18n.getLang && I18n.getLang() === 'en'); } catch(e){}
    return (en && b.imageEn) ? b.imageEn : b.image;
  }

  function renderEventsInto(car){
    var track = car.track, dots = car.dots;
    if(!track) return;
    var list = bannerList();
    track.innerHTML = '';
    list.forEach(function(b, i){
      var slide = el('button', 'tw-ev-slide' + (b.image ? ' has-img' : ''));
      if(b.imageHasText) slide.classList.add('has-copy');
      if(b.centerCopy) slide.classList.add('has-center-copy');
      slide.type = 'button';
      slide.setAttribute('data-ev', String(i));
      slide.setAttribute('aria-label', (i + 1) + ' / ' + list.length + ' · ' + b.title + (b.desc ? ' — ' + b.desc : ''));
      slide.style.setProperty('--ev-bg', b.bg || 'linear-gradient(110deg,#ffe6f1,#fff4f9)');
      if(b.image){
        var im = document.createElement('img');
        im.className = 'tw-ev-img'; im.src = bannerImage(b); im.alt = ''; im.decoding = 'async';
        slide.appendChild(im);
      }
      var body = el('span', 'tw-ev-body');
      if(b.kicker){
        slide.classList.add('collection-promo');
        body.appendChild(el('span','promo-kicker',b.kicker));
      }
      body.appendChild(el('b', '', b.title));
      if(b.desc) body.appendChild(el('small', '', b.desc));
      slide.appendChild(body);
      if(b.icon) slide.appendChild(el('span', 'tw-ev-icon', b.icon));
      track.appendChild(slide);
    });
    if(dots){
      dots.innerHTML = '';
      list.forEach(function(_, i){
        var d = document.createElement('i');
        d.setAttribute('data-ev-dot', String(i));
        d.setAttribute('role', 'tab');
        d.setAttribute('aria-label', (i + 1) + '번째 이벤트');
        dots.appendChild(d);
      });
    }
    car.index = 0;
    paintEvents(car);
  }

  function paintEvents(car){
    var track = car.track; if(!track) return;
    var n = bannerList().length || 1;
    car.index = ((car.index % n) + n) % n;
    track.style.transform = 'translateX(' + (-car.index * 100) + '%)';
    var dots = car.dots;
    if(dots){
      Array.prototype.forEach.call(dots.children, function(d, i){
        var on = i === car.index;
        d.className = on ? 'on' : '';
        d.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    /* 지도 배너를 접어 두었으면 칩에 지금 배너 제목을 보여 준다 */
    if(car.root && car.root.id === 'mapBanner') syncMapBannerChip();
  }

  function restartEventTimer(car){
    if(car.timer){ clearInterval(car.timer); car.timer = null; }
    if(evReduced) return;
    car.timer = setInterval(function(){
      if(car.paused || document.hidden) return;
      /* 화면에 없을 때(다른 화면·닫힌 시트)는 돌리지 않는다 */
      if(!car.root.getClientRects().length) return;
      car.index++; paintEvents(car);
    }, EV_MS);
  }
  function restartEventTimers(){ evCars.forEach(function(car){ restartEventTimer(car); }); }
  function goEvent(car, step){ car.index += step; paintEvents(car); restartEventTimer(car); }

  function runBannerAction(b){
    /* 매일 첫 방문 팝업처럼 배너 바깥에서도 같은 동작을 알고 싶어 할 때 */
    try { document.dispatchEvent(new CustomEvent('claw:banner-action', { detail:{ id: b && b.id } })); } catch(e){}
    var a = (b && b.action) || {};
    if(a.attendance){
      /* 이벤트 화면으로 간 뒤 시즌 이벤트(출석판) 탭을 연다 — claw:screen 직후라 패널 전환이 이어진다 */
      showScreen('events');
      var seasonTab = document.getElementById('seasonTab');
      if(seasonTab && seasonTab.getAttribute('aria-pressed') !== 'true') seasonTab.click();
      return;
    }
    if(a.roomTheme && window.MyRoom){
      window.MyRoom.ui.interiorTab = 'theme';
      window.MyRoom.ui.themePreview = a.roomTheme;
      showScreen('myroom-interior');
      return;
    }
    if(a.machine){ enterMachine(a.machine); return; }
    if(a.theme){
      applyTheme(a.theme === 'light' ? 'light' : 'dark');
      toast(a.theme === 'light' ? '☀️ 낮 마을로 바꿨어요' : '🌙 밤 마을로 바꿨어요');
      return;
    }
    if(a.go && a.go !== 'town'){ showScreen(a.go); return; }
    toast('🌸 클로 타운에 오신 걸 환영해요');
  }

  function bindEventCarousel(car){
    var viewport = car.viewport, track = car.track;
    var prev = car.root.querySelector('.tw-ev-arrow.prev');
    var next = car.root.querySelector('.tw-ev-arrow.next');
    if(prev) prev.addEventListener('click', function(){ goEvent(car, -1); });
    if(next) next.addEventListener('click', function(){ goEvent(car, 1); });
    /* 배너 탭 → 그 이벤트로 이동. 포인터 캡처 때문에 클릭 대상이 뷰포트로 오는 경우가
       있어(모바일·데스크톱 둘 다) 지금 보이는 슬라이드로 처리한다. */
    car.root.addEventListener('click', function(e){
      var slide = e.target && e.target.closest ? e.target.closest('.tw-ev-slide') : null;
      if(!slide && e.target !== viewport) return;
      if(car.swiped){ car.swiped = false; return; }
      var idx = slide ? parseInt(slide.getAttribute('data-ev'), 10) : car.index;
      var banner = bannerList()[idx];
      if(!banner) return;
      var dlg = car.root.closest('dialog');
      if(dlg && dlg.open) dlg.close();
      runBannerAction(banner);
    });
    var dots = car.dots;
    if(dots) dots.addEventListener('click', function(e){
      var d = e.target && e.target.getAttribute ? e.target.getAttribute('data-ev-dot') : null;
      if(d === null) return;
      car.index = parseInt(d, 10) || 0;
      paintEvents(car); restartEventTimer(car);
    });
    if(viewport && track){
      viewport.addEventListener('pointerdown', function(e){
        if(e.pointerType === 'mouse' && e.button !== 0) return;
        car.drag = { x:e.clientX, dx:0 };
        car.swiped = false;
        try { viewport.setPointerCapture(e.pointerId); } catch(err){}
        track.classList.add('dragging');
        car.paused = true;
      });
      viewport.addEventListener('pointermove', function(e){
        if(!car.drag) return;
        car.drag.dx = e.clientX - car.drag.x;
        track.style.transform = 'translateX(calc(' + (-car.index * 100) + '% + ' + car.drag.dx + 'px))';
      });
      function endDrag(){
        if(!car.drag) return;
        var dx = car.drag.dx;
        car.drag = null;
        track.classList.remove('dragging');
        car.paused = false;
        car.swiped = Math.abs(dx) > 8;
        if(Math.abs(dx) > 38) car.index += dx < 0 ? 1 : -1;
        paintEvents(car);
        restartEventTimer(car);
      }
      viewport.addEventListener('pointerup', endDrag);
      viewport.addEventListener('pointercancel', endDrag);
      viewport.addEventListener('pointerleave', function(){ if(car.drag) endDrag(); });
    }
  }

  function initEventCarousels(){
    evCars = [];
    Array.prototype.forEach.call(document.querySelectorAll('.tw-events'), function(root){
      if(!root.querySelector('.tw-ev-track')) return;
      var car = {
        root: root,
        track: root.querySelector('.tw-ev-track'),
        viewport: root.querySelector('.tw-ev-viewport'),
        dots: root.querySelector('.tw-ev-dots'),
        index: 0, timer: null, paused: false, drag: null, swiped: false
      };
      evCars.push(car);
      renderEventsInto(car);
      bindEventCarousel(car);
    });
    evBannerSig = bannerList().map(function(b){ return b.id; }).join(',');
    restartEventTimers();
  }
  /* 계정(시장 계정 로그인/로그아웃)이나 시즌 운영 기간이 바뀌어 배너 목록이 달라지면
     모든 배너 캐러셀을 다시 그린다. 목록이 그대로면 아무 일도 하지 않는다. */
  var evBannerSig = '';
  function refreshEventCarousels(){
    var sig = bannerList().map(function(b){ return b.id; }).join(',');
    if(sig === evBannerSig) return;
    evBannerSig = sig;
    evCars.forEach(function(car){ renderEventsInto(car); restartEventTimer(car); });
  }

  /* =========================================================
     마을 지도 이벤트 배너 접기 / 펼치기
     — 기본은 펼침. 접으면 지도 위쪽에 얇은 알약 칩만 남아 지도가 트인다.
     — 접힌 상태는 저장해 화면 이동·새로고침 뒤에도 그대로 유지한다.
     ========================================================= */
  var MAP_BANNER_KEY = 'mapBannerCollapsed';

  function mapBannerCollapsed(){
    try { return Store.get(MAP_BANNER_KEY, false) === true; } catch(e){ return false; }
  }
  function mapBannerCar(){
    for(var i = 0; i < evCars.length; i++){
      if(evCars[i].root && evCars[i].root.id === 'mapBanner') return evCars[i];
    }
    return null;
  }
  function syncMapBannerChip(){
    var txt = $('mapBannerChipText');
    if(!txt) return;
    var car = mapBannerCar();
    var b = car ? bannerList()[car.index] : null;
    var title = (b && b.title) || '이벤트 배너';
    txt.textContent = title;
    var chip = $('mapBannerChip');
    if(chip) chip.setAttribute('aria-label', '이벤트 배너 펼치기 · ' + title);
  }
  function applyMapBannerCollapsed(collapsed, persist){
    var top = $('mapTop');
    if(top) top.classList.toggle('is-collapsed', !!collapsed);
    var chip = $('mapBannerChip');
    if(chip){
      chip.hidden = !collapsed;
      chip.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    }
    var btn = $('mapBannerToggle');
    if(btn) btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    if(collapsed) syncMapBannerChip();
    if(persist){
      try { Store.set(MAP_BANNER_KEY, !!collapsed); } catch(e){}
    }
  }
  function bindMapBannerToggle(){
    var btn = $('mapBannerToggle');
    var chip = $('mapBannerChip');
    if(btn) btn.addEventListener('click', function(){ applyMapBannerCollapsed(true, true); });
    if(chip) chip.addEventListener('click', function(){ applyMapBannerCollapsed(false, true); });
    /* 지난번에 접어 두었으면 그대로 접힌 채로 시작한다 */
    applyMapBannerCollapsed(mapBannerCollapsed(), false);
  }

  /* =========================================================
     매일 첫 방문 — 가운데 큰 이벤트 배너 팝업
     — 그날 처음 들어온 때 한 번만 뜨고, 닫으면 그날은 다시 뜨지 않는다
     — 다른 창(로그인·마을 안내서)이 떠 있으면 비켜 준 뒤에 뜬다
     ========================================================= */
  var DAILY_KEY = 'dailyBannerSeen';
  var dailyEl = null, dailyOpen = false, dailyWait = null, dailyTries = 0;

  function localDayKey(){
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function dailyBannerSeen(){
    try { return Store.get(DAILY_KEY, '') === localDayKey(); } catch(e){ return true; }
  }
  function markDailyBannerSeen(){
    try { Store.set(DAILY_KEY, localDayKey()); } catch(e){}
  }
  function otherWindowOpen(){
    var list = document.querySelectorAll('dialog[open], .modal.on');
    for(var i = 0; i < list.length; i++){ if(list[i] !== dailyEl) return true; }
    return false;
  }
  function openDailyBanner(){
    if(!dailyEl) dailyEl = $('dailyBannerModal');
    if(!dailyEl || dailyOpen) return;
    dailyOpen = true;
    dailyEl.classList.remove('hidden');
    dailyEl.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(function(){ dailyEl.classList.add('on'); });
    var card = dailyEl.querySelector('.daily-card');
    if(card) setTimeout(function(){
      try { card.focus({ preventScroll:true }); } catch(e){ try { card.focus(); } catch(err){} }
    }, 80);
  }
  function closeDailyBanner(){
    if(!dailyEl) dailyEl = $('dailyBannerModal');
    if(!dailyEl || !dailyOpen) return;
    dailyOpen = false;
    markDailyBannerSeen();
    dailyEl.classList.remove('on');
    dailyEl.setAttribute('aria-hidden', 'true');
    setTimeout(function(){ if(!dailyOpen) dailyEl.classList.add('hidden'); }, 240);
  }
  function tryShowDailyBanner(){
    if(window.ResidentTour?.active()) return;
    if(dailyOpen || dailyBannerSeen() || !bannerList().length) return;
    if(currentScreen !== 'myroom') return;
    if(otherWindowOpen()) return;
    openDailyBanner();
  }
  function scheduleDailyBanner(){
    if(dailyWait){ clearInterval(dailyWait); dailyWait = null; }
    if(dailyOpen || dailyBannerSeen() || currentScreen !== 'myroom') return;
    dailyTries = 0;
    var tick = function(){
      dailyTries++;
      tryShowDailyBanner();
      if(dailyOpen || dailyBannerSeen() || dailyTries >= 25 || currentScreen !== 'myroom'){
        if(dailyWait){ clearInterval(dailyWait); dailyWait = null; }
      }
    };
    dailyWait = setInterval(tick, 700);
    setTimeout(tick, 500);
  }
  function bindDailyBanner(){
    var el = $('dailyBannerModal');
    if(!el) return;
    dailyEl = el;
    var close = $('dailyBannerClose'), dismiss = $('dailyBannerDismiss');
    if(close) close.addEventListener('click', closeDailyBanner);
    if(dismiss) dismiss.addEventListener('click', closeDailyBanner);
    el.addEventListener('click', function(e){ if(e.target === el) closeDailyBanner(); });
    document.addEventListener('keydown', function(e){
      if(dailyOpen && e.key === 'Escape'){
        e.preventDefault(); e.stopPropagation(); closeDailyBanner();
      }
    }, true);
    /* 팝업 안의 배너를 눌러 이동하면 팝업을 닫고 그 화면으로 간다 */
    document.addEventListener('claw:banner-action', function(){ if(dailyOpen) closeDailyBanner(); });
    document.addEventListener('claw:screen', function(e){
      var name = e.detail && e.detail.name;
      if(name === 'myroom') scheduleDailyBanner();
      else if(dailyOpen) closeDailyBanner();
    });
    document.addEventListener('claw:account-closed', function(){ if(!dailyOpen) tryShowDailyBanner(); });
    /* 마을 안내서 같은 <dialog>가 닫히면 바로 다시 시도한다 */
    document.addEventListener('close', function(){ if(!dailyOpen && !dailyBannerSeen()) tryShowDailyBanner(); }, true);
  }

  /* =========================================================
     마을 소식 전광판 — 오른쪽에서 왼쪽으로 흐르는 한 줄
     실제 소식(cloud.js live_events)이 없으면 게임 팁·공지를 보여 준다
     — .tw-marquee 마다 하나씩 채운다 (마을 지도 하단 · 마을 화면)
     ========================================================= */
  var mqLastText = '', mqTips = false;
  function setMarquee(items){
    mqTips = !(items && items.length);
    var lines = mqTips ? (DATA.MARQUEE_TIPS || []).map(function(s){ return window.I18n && I18n.t ? I18n.t(s) : s; }) : items;
    mqLastText = lines.join('   ✦   ');
    Array.prototype.forEach.call(document.querySelectorAll('.tw-marquee'), function(root){
      fillMarquee(root, mqLastText);
    });
  }

  /* 언어를 바꾸면 기본 문구를 다시 번역한다. 실제 소식은 그대로 둔다 */
  document.addEventListener('claw:i18n', function(){ if(mqTips) setMarquee(null); });

  function fillMarquee(root, text){
    var track = root.querySelector('.tw-mq-track');
    if(!track) return;
    var all = track.querySelectorAll('.tw-mq-line');
    if(!all.length){ track.innerHTML = '<span class="tw-mq-line"></span>'; all = track.querySelectorAll('.tw-mq-line'); }
    all[0].textContent = text;
    if(all.length < 2){
      var clone = document.createElement('span');
      clone.className = 'tw-mq-line';
      clone.setAttribute('aria-hidden', 'true');
      track.appendChild(clone);
      all = track.querySelectorAll('.tw-mq-line');
    }
    all[1].textContent = text;
    var sr = root.querySelector('[role="status"]');
    if(sr) sr.textContent = text;
    requestAnimationFrame(function(){ measureMarquee(root); });
  }

  /* 흐를지(한 줄이 짧은지)는 실제 보이는 폭으로 정한다 — 숨은 화면에서는 0이라 나중에 다시 잰다 */
  function measureMarquee(root){
    var track = root.querySelector('.tw-mq-track');
    if(!track) return;
    var line = track.querySelector('.tw-mq-line');
    var win = track.parentNode;
    if(!line || !win || !win.clientWidth) return;
    track.classList.remove('is-short');
    track.style.removeProperty('--mq-dur');
    var w = line.scrollWidth || 0, vw = win.clientWidth;
    if(w <= vw + 24) track.classList.add('is-short');
    else track.style.setProperty('--mq-dur', Math.max(12, Math.round(w / 52)) + 's');
  }

  function remeasureMarquees(){
    Array.prototype.forEach.call(document.querySelectorAll('.tw-marquee'), function(root){
      var line = root.querySelector('.tw-mq-line');
      if(!line || !line.textContent){ if(mqLastText) fillMarquee(root, mqLastText); return; }
      measureMarquee(root);
    });
  }

  /* =========================================================
     마을 날씨 연출 — 낮엔 벚꽃잎, 밤엔 별
     ========================================================= */
  function buildWeatherFx(){
    var pet = $('twPetals');
    if(pet && !pet.children.length){
      var kinds = ['petal-1', 'petal-2', 'petal-3', 'petal-4'];
      var small = (window.innerWidth || 390) < 520;
      var count = small ? 12 : 18;
      for(var i = 0; i < count; i++){
        var d = el('span', 'pte');
        d.style.setProperty('--x', (Math.random() * 104 - 2).toFixed(1) + '%');
        d.style.setProperty('--s', (8 + Math.random() * 13).toFixed(1) + 'px');
        d.style.setProperty('--d', (11 + Math.random() * 11).toFixed(1) + 's');
        d.style.setProperty('--dl', (-Math.random() * 20).toFixed(1) + 's');
        d.style.setProperty('--sw', (Math.round(Math.random() * 44 - 22)) + 'px');
        d.style.setProperty('--po', (0.62 + Math.random() * 0.36).toFixed(2));
        var im = document.createElement('img');
        im.src = 'assets/ui/' + kinds[i % kinds.length] + '.png';
        im.alt = ''; im.decoding = 'async';
        d.appendChild(im);
        pet.appendChild(d);
      }
    }
    var sky = $('twSky');
    if(sky && !sky.children.length){
      var n = (window.innerWidth || 390) < 520 ? 16 : 26;
      for(var j = 0; j < n; j++){
        var st = document.createElement('i');
        st.style.left = (Math.random() * 98).toFixed(1) + '%';
        st.style.top = (Math.random() * 60).toFixed(1) + '%';
        st.style.setProperty('--s', (1.6 + Math.random() * 2.2).toFixed(1) + 'px');
        st.style.setProperty('--d', (2.4 + Math.random() * 3.4).toFixed(1) + 's');
        st.style.setProperty('--dl', (-Math.random() * 4).toFixed(1) + 's');
        sky.appendChild(st);
      }
    }
  }

  function renderTown(){
    var vBase = visibleBaseDolls();
    var collected = vBase.filter(function(d){ return foundOf(d.id); }).length;
    $('townCollected').textContent = collected + ' / ' + vBase.length;
    $('townPity').textContent = S.pity;
    $('townPotato').textContent = S.potatoTotal;
    if($('townSecret')) $('townSecret').textContent = visibleDolls().filter(function(d){ return d.grade === 'secret'; }).length;

    /* 가게 이름판 — 문구는 DATA.TOWN_PLACES 하나에서만 고친다 */
    DATA.TOWN_PLACES.forEach(function(p){
      var node = document.querySelector('[data-place="' + p.id + '"]');
      if(!node) return;
      var nm = node.querySelector('.shop-name'), sub = node.querySelector('.shop-sub');
      if(nm && p.name) nm.textContent = p.name;
      if(sub && p.sub) sub.textContent = p.sub;
    });

    /* 뽑기방 현황판 — 기계 대수와 도감 수를 실제 데이터로 */
    var clawSub = document.querySelector('[data-place="clawroom"] .shop-sub');
    if(clawSub){
      var cntCat = function(cat){
        var n = MACHINES.filter(function(m){ return m.cat === cat && seasonVisible(m); }).length;
        /* 푸쉬 뽑기(푸른 바다 친구들 등)도 테마 뽑기라서 같은 대수로 센다 */
        if(cat === 'theme') n += pushLobbyDefs().length;
        return n;
      };
      clawSub.innerHTML = '<span class="sub-part">상시 ' + cntCat('always') + ' · 테마 ' + cntCat('theme') +
        ' · 시즌 ' + cntCat('season') + '</span><i class="sub-dot"> · </i>' +
        '<span class="sub-part sub-keep">마을 친구 ' + visibleBaseDolls().length + '명</span>';
    }

    renderTownFriends(false);
  }

  /* 마을 친구들 — 도감에서 랜덤 6명을 뽑아 3×2로 */
  function renderTownFriends(animate){
    var sg = $('townShowGrid');
    if(!sg) return;
    sg.innerHTML = '';
    /* 마을 친구들 — 기념 인형은 우편 전용이라 여기 섞지 않는다
       (오픈 전 시즌 인형은 일반 유저에게 숨긴다) */
    var pool = visibleBaseDolls().filter(function(d){ return d.source !== 'wish'; });
    for(var pi = pool.length - 1; pi > 0; pi--){
      var rj = Math.floor(Math.random() * (pi + 1));
      var tmp = pool[pi]; pool[pi] = pool[rj]; pool[rj] = tmp;
    }
    pool.slice(0, 6).forEach(function(d2, idx){
      var cell2 = el('div', 'ts-cell' + (animate ? ' pop' : ''));
      if(animate) cell2.style.animationDelay = (idx * 45) + 'ms';
      cell2.setAttribute('role', 'button');
      cell2.tabIndex = 0;
      cell2.setAttribute('aria-label', d2.name + ' 도감에서 보기');
      var thumb = el('div', 'ts-thumb');
      thumb.appendChild(makeThumb(d2.id, 160));
      cell2.appendChild(thumb);
      var body = el('div', 'ts-body');
      body.appendChild(el('b', '', d2.name));
      var meta = el('span', 'ts-meta');
      meta.appendChild(el('small', '', stars5(d2.stars)));
      var gr = DATA.GRADE[d2.grade] || DATA.GRADE.mid;
      meta.appendChild(el('i', 'ts-grade', gr.label));
      body.appendChild(meta);
      cell2.appendChild(body);
      cell2.appendChild(el('span', 'ts-arrow', '›'));
      cell2.addEventListener('click', function(){ openDetail(d2, true); });
      cell2.addEventListener('keydown', function(e){
        if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); openDetail(d2, true); }
      });
      sg.appendChild(cell2);
    });
    var totalEl = $('townShowTotal');
    if(totalEl) totalEl.textContent = visibleBaseDolls().length + '종';
    var hintEl = $('townShowHint');
    if(hintEl) hintEl.textContent = '랜덤 6명';
  }

  /* =========================================================
     화면 전환
     ========================================================= */
  function showScreen(name){
    if(currentScreen==='room' && name!=='room' && phase!=='idle' && window.ResidentTour?.free()) return;
    if(currentScreen==='potato' && name!=='potato' && POT.active && window.ResidentTour?.active()) stopPotato(false);
    if(currentScreen === 'room' && name !== 'room' && phase !== 'idle'){
      /* 뽑기 도중에 나가면 잡고 있던 인형을 내려놓고 정리한다 */
      /* 이탈 시에는 아래 savePull에서 프로필 성공 후 판을 한 번만 쓴다. */
      if(claw.hold) releaseHold('slip', true);
      recordPullResult(false);
      phase = 'idle'; claw.open = 1;
      claw.y = world.geo.railY + world.geo.baseR*0.85;
      savePull();
    }
    var previous = currentScreen;
    currentScreen = name;
    if(motorOn){ SND.motor(false); motorOn = false; }
    SND.tension(0);
    /* 배경음악 — 새싹 광산은 자기 곡, 나머지 화면은 오르골 한 곡 */
    SND.scene(name === 'mine' ? 'mine' : (name === 'town' ? 'town' : (name === 'push' ? 'push' : 'room')));
    document.querySelectorAll('.screen').forEach(function(sec){
      sec.classList.toggle('active', sec.id === 'screen-' + name);
    });
    /* 뽑기방 루프는 room 화면일 때만 — 이탈 시 예약을 취소하고 들어오면 다시 시작한다 */
    if(name === 'room') startRoomLoop(); else stopRoomLoop();
    /* 화면이 바뀌면 보이게 된 전광판 폭으로 다시 잰다 */
    remeasureMarquees();
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch(e){ window.scrollTo(0,0); }
    if(name === 'room'){
      loadMachine();
      renderRoomChrome();
      setTimeout(resize, 30);
      updateHud();
    } else if(name === 'town'){
      renderTown();
    } else if(name === 'lobby'){
      renderLobby();
    } else if(name === 'dex'){
      renderDex();
    } else if(name === 'diner'){
      renderDinerHome();
    } else if(name === 'menu'){
      renderMenu();
    } else if(name === 'work'){
      renderAlba();
    } else if(name === 'potato'){
      renderWork();
      if(POT.active) startPotLoop();
    }
    if(name !== 'potato') stopPotLoop();
    /* 마이룸 등 바깥 모듈이 화면 전환을 알 수 있게 */
    try { document.dispatchEvent(new CustomEvent('claw:screen', { detail:{ name:name, previous:previous } })); } catch(e){}
  }

  /* =========================================================
     기계 · 리필
     ========================================================= */
  function machineById(id){ return MACHINE_BY[id] || MACHINES[0]; }

  /* =========================================================
     기계 스킨 — 기계 데이터의 skin(팔레트·장식·연출·장면)만으로
     테마 기계를 입힌다. 다른 테마도 skin 데이터를 넣으면 그대로 동작.
     ========================================================= */
  var SKIN_VARS = { main:'--sk-main', sub:'--sk-sub', cream:'--sk-cream', point:'--sk-point',
                    butter:'--sk-butter', inner:'--sk-inner', innerTop:'--sk-innerTop',
                    innerBot:'--sk-innerBot', text:'--sk-text' };
  var SKIN_DECOR = ['creamWave','icing','cakeSheet','fruit','sugarLights','sprinkles','wafer','clawCherry',
                    'cloudWave','moonGlyph','starLights','constellation','cloudFloor','moonGlow',
                    'goldTrim','archTrim','candleGlyph','gemStuds','archWindow','magicCircle','library',
                    'snowCap','candyCane','garland','bellGlyph','snowGlass','snowFall','clawBow'];
  /* 간판 양옆 장식 — 스킨의 decor.moonGlyph / decor.candleGlyph 로 켜고 끈다 */
  var MQ_GLYPHS = {
    moon: '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M15.6 3.4a8.2 8.2 0 1 0 5 13.6A9 9 0 0 1 15.6 3.4z" fill="#FFE5A0" stroke="#c9a44a" stroke-width="1.3" stroke-linejoin="round"/>' +
      '<path d="M6.6 5.4l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z" fill="#FFF8EF" stroke="#B8A5E8" stroke-width=".9"/>' +
      '<circle cx="5.4" cy="16.6" r=".9" fill="#C4D9F5"/><circle cx="8.6" cy="19" r=".7" fill="#FFE5A0"/>' +
      '</svg>',
    candle: '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M12 2.6c1.9 2.2 3 3.8 3 5.3a3 3 0 0 1-6 0c0-1.5 1.1-3.1 3-5.3z" fill="#b98ae8" stroke="#6b4a9e" stroke-width="1.1"/>' +
      '<rect x="8.6" y="10.4" width="6.8" height="10.6" rx="2.4" fill="#FFF6E2" stroke="#a08a60" stroke-width="1.3"/>' +
      '<path d="M9.4 12.4c1.2 1 3.2 1 4.4 0" fill="none" stroke="#DFC080" stroke-width="1.2"/>' +
      '<circle cx="10.6" cy="15.6" r=".8" fill="#8a6a3a"/><circle cx="13.4" cy="15.6" r=".8" fill="#8a6a3a"/>' +
      '</svg>',
    /* 크리스마스 — 잎과 금색 방울 */
    bell: '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M12 3.2c3.6 0 6.4 2.9 6.4 6.5 0 2.7.6 4.4 1.5 5.6H4.1c.9-1.2 1.5-2.9 1.5-5.6 0-3.6 2.8-6.5 6.4-6.5z" fill="#E8C46A" stroke="#b8862e" stroke-width="1.3" stroke-linejoin="round"/>' +
      '<path d="M10.2 17.4a1.9 1.9 0 0 0 3.6 0z" fill="#E8C46A" stroke="#b8862e" stroke-width="1.1"/>' +
      '<path d="M12 3.2V1.8" stroke="#b8862e" stroke-width="1.4" stroke-linecap="round"/>' +
      '<path d="M8.4 5.6c1.6-1.4 4-1.9 6-1" fill="none" stroke="#FFF3E2" stroke-width="1.1" stroke-linecap="round"/>' +
      '</svg>'
  };
  function skinOf(m){ return (m && m.skin) || null; }
  function currentSkin(){ return skinOf(machineById(S.machine)); }
  function applyMachineSkin(m){
    var cab = document.querySelector('.cabinet');
    if(!cab) return;
    SKIN_DECOR.forEach(function(k){ cab.classList.remove('sk-' + k); });
    var sk = skinOf(m);
    if(!sk){ cab.removeAttribute('data-skin'); return; }
    cab.setAttribute('data-skin', sk.id);
    var p = sk.palette || {};
    Object.keys(SKIN_VARS).forEach(function(k){
      if(p[k]) cab.style.setProperty(SKIN_VARS[k], p[k]);
    });
    var d = sk.decor || {};
    SKIN_DECOR.forEach(function(k){ if(d[k]) cab.classList.add('sk-' + k); });
    var gL = document.querySelector('.mq-glyph.l'), gR = document.querySelector('.mq-glyph.r');
    var glyph = d.moonGlyph ? 'moon' : (d.candleGlyph ? 'candle' : (d.bellGlyph ? 'bell' : ''));
    [gL, gR].forEach(function(node){
      if(!node) return;
      node.innerHTML = glyph ? MQ_GLYPHS[glyph] : '';
      node.style.display = glyph ? 'block' : 'none';
    });
  }

  function pickTypeForMachine(h, allowSecret){
    var pool = machineById(S.machine).pool;
    var r = Math.random()*100, g;
    if(h < 0.42){
      if(r < 5 && allowSecret !== false) g = 'secret'; else if(r < 40) g = 'hard'; else if(r < 78) g = 'mid'; else g = 'easy';
    } else if(h < 0.72){
      if(r < 18) g = 'hard'; else if(r < 60) g = 'mid'; else g = 'easy';
    } else {
      if(r < 6) g = 'hard'; else if(r < 32) g = 'mid'; else g = 'easy';
    }
    var cand = pool.filter(function(d){ return d.grade === g; });
    if(!cand.length) cand = allowSecret === false ? pool.filter(function(d){return d.grade !== 'secret';}) : pool;
    return cand[Math.floor(Math.random()*cand.length)];
  }

  function fillPit(){
    var m = machineById(S.machine);
    world.makePit(pickTypeForMachine, m.target || DATA.MACHINE_TARGET);
    savePit(Date.now());
  }

  /* 뽑기 저장 — 프로필(보유 인형)을 먼저 쓰고, 성공했을 때만 판을 쓴다.
     판만 먼저 저장되면 뽑은 인형이 판에도 보유 목록에도 없는 상태로 남는다.
     실패한 판은 기계별로 들고 있다가 같은 상태를 다시 저장한다(지급은 다시 하지 않는다). */
  var pullSave = { profile:false, pits:{}, groups:[], timer:null, wait:5000, told:false };
  function pullSavePending(){ return pullSave.profile || Object.keys(pullSave.pits).length > 0; }
  function savePit(refillAt){
    var held = pullSave.pits[S.machine], pit = world.serialize();
    /* 보충 시각을 판에도 함께 적는다 — refill: 만 저장에 실패해도 다시 켰을 때 또 채우지 않게 */
    pit.refillAt = refillAt || refillAtOf(S.machine);
    pullSave.pits[S.machine] = { pit: pit, refill: refillAt || (held && held.refill) || 0 };
    return flushPullSave();
  }
  function savePull(){
    pullSave.profile = !saveProfile();
    savePit();
    return !pullSave.profile;
  }
  function flushPullSave(){
    /* 저장이 막혀 미뤄 둔 컬렉션 완성 알림은 프로필이 저장된 뒤에 보낸다 */
    if(!pullSave.profile && pullSave.groups.length) announceCollections(pullSave.groups.splice(0));
    if(!pullSave.profile) Object.keys(pullSave.pits).forEach(function(mid){
      var p = pullSave.pits[mid];
      if(Store.set('pit:' + mid, p.pit) && (!p.refill || Store.set('refill:' + mid, p.refill))) delete pullSave.pits[mid];
    });
    if(!pullSavePending()){
      if(pullSave.told) toast('뽑기 결과를 저장했어요.');
      resetPullSave();
      return true;
    }
    /* 판만 못 쓴 경우에는 인형이 이미 저장돼 있어 알리지 않고 다시 저장만 한다 */
    if(pullSave.profile && !pullSave.told){
      pullSave.told = true;
      warnPullSave();
    }
    if(!pullSave.timer) pullSave.timer = setTimeout(retryPullSave, pullSave.wait);
    return false;
  }
  function warnPullSave(){ toast('뽑기 결과를 아직 저장하지 못했어요. 창을 닫지 말아 주세요.'); }
  function retryPullSave(){
    pullSave.timer = null;
    pullSave.wait = Math.min(60000, pullSave.wait * 2);
    if(pullSave.profile) pullSave.profile = !saveProfile();
    flushPullSave();
  }
  /* 저장이 끝났거나, 다른 세이브를 불러와 들고 있던 판이 더는 맞지 않을 때 비운다 */
  function resetPullSave(){
    if(pullSave.timer) clearTimeout(pullSave.timer);
    pullSave.profile = false; pullSave.pits = {}; pullSave.groups = []; pullSave.timer = null;
    pullSave.wait = 5000; pullSave.told = false;
  }

  function refillAtOf(mid){
    var held = pullSave.pits[mid];
    if(held && held.refill) return held.refill;
    var pit = Store.get('pit:' + mid, null);
    return Math.max(Number(pit && pit.refillAt) || 0, Number(Store.get('refill:' + mid, 0)) || 0);
  }
  function refillRemainFor(mid){
    var at = refillAtOf(mid);
    if(!at) return REFILL_MS;
    var el2 = Date.now() - at;
    if(el2 < 0) return REFILL_MS;
    if(el2 >= REFILL_MS) return 0;
    return REFILL_MS - el2;
  }
  function refillRemain(){ return refillRemainFor(S.machine); }

  function loadMachine(){
    var mid = S.machine;
    /* 오픈 전 시즌 기계를 일반 유저 세이브가 들고 있으면 기본 기계로 돌린다 */
    var guardM = MACHINE_BY[mid];
    if(guardM && guardM.cat === 'season' && !seasonVisible(guardM)){ mid = S.machine = 'a1'; }
    /* 아직 저장하지 못한 판이 있으면 저장소의 옛 판 대신 그 판을 쓴다(뽑은 인형이 되살아나지 않게) */
    var held = pullSave.pits[mid];
    var saved = held ? held.pit : Store.get('pit:' + mid, null);
    var loaded = false;
    if(saved) loaded = world.load(saved, DOLLS_BY);
    var at = refillAtOf(mid), now = Date.now();
    /* 적힌 시각이 미래면(기기 시계를 앞당겼다 되돌린 경우) 판은 그대로 두고 지금부터 다시 센다 */
    if(!at || at > now){ at = now; if(loaded) savePit(now); }
    if(now - at >= REFILL_MS){
      fillPit();
    } else if(!loaded){
      fillPit();
    }
    resetCrane();
  }

  function resetCrane(){
    var g = world.geo;
    if(motorOn){ SND.motor(false); motorOn = false; }
    claw.x = (g.pitL + g.pitR) / 2;
    claw.y = g.railY + g.baseR*0.85;
    claw.tx = null; claw.vx = 0; claw.speed = 0; claw.prevSpeed = 0;
    claw.open = 1; claw.hold = null;
    carryTapCount = 0; carryTapAt = 0;
    phase = 'idle';
  }

  /* 로비에서 기계를 골라 들어간다 */
  /* 시즌 기계 운영 기간 — 데이터(season.start/end)만 고치면 열고 닫힌다.
     · 오픈 전(now < start): 일반 유저(비로그인 포함)에게는 기계·뽑기가 보이지 않고 열리지도 않는다.
     · 클로타운 시장 계정(ClawCloud.isMayor)은 오픈 전에도 미리 열어 뽑고 확인할 수 있다.
     · 종료 후(now >= end)에는 모두에게 닫힌다(모은 인형·도감은 그대로). */
  function seasonStartMs(m){ return (m && m.season && m.season.start) ? Date.parse(m.season.start) : -Infinity; }
  function seasonEndMs(m){ return (m && m.season && m.season.end) ? Date.parse(m.season.end) : Infinity; }
  function seasonStarted(m){ return !m || !m.season || Date.now() >= seasonStartMs(m); }
  /* 이 유저가 지금 이 시즌 기계를 볼 수 있는가 — 오픈 전에는 시장 계정만 */
  function seasonVisible(m){
    if(!m || !m.season) return true;
    if(seasonStarted(m)) return true;
    return isMayorAccount();
  }
  function seasonOpen(m){
    if(!m || !m.season) return true;
    var t = Date.now();
    var s = seasonStartMs(m), e = seasonEndMs(m);
    if(t >= e) return false;
    if(t >= s) return true;
    return isMayorAccount();
  }
  function seasonEnded(m){
    if(!m || !m.season || !m.season.end) return false;
    return Date.now() >= Date.parse(m.season.end);
  }
  /* 시즌 기계 목록(오픈 빠른 순) */
  function seasonMachines(){
    return MACHINES.filter(function(m){ return m.cat === 'season'; }).slice().sort(function(a, b){
      return seasonStartMs(a) - seasonStartMs(b);
    });
  }
  /* 로비 시즌 슬롯에 보여 줄 기계 한 대.
     · 시장 계정: 가장 최신 시즌(오픈 전 미리보기 포함)을 슬롯에 보여 준다.
     · 일반 유저: 오픈한 시즌 중 지금 운영 중인 것, 없으면 가장 최근에 열렸던 것(종료 표시).
       아직 오픈 전인 시즌은 절대 고르지 않는다. */
  function seasonSlotMachine(){
    var list = seasonMachines().filter(seasonVisible);
    if(!list.length) return null;
    if(isMayorAccount()) return list[list.length - 1];
    var now = Date.now();
    var open = list.filter(function(m){ return now < seasonEndMs(m); });
    if(open.length) return open[open.length - 1];
    return list[list.length - 1];
  }
  function seasonPlaceholder(){
    return { id:null, name:'시즌 뽑기', short:'시즌 뽑기', pool:[], tint:'#b8a8e0',
             cat:'season', locked:true, ended:false, push:false, placeholder:true };
  }
  /* 오픈 전 시즌 기계에 속한 인형은 일반 유저의 도감·수집·전시 목록에서 숨긴다 */
  function seasonMachineOfDoll(d){
    for(var i=0;i<MACHINES.length;i++){
      var m = MACHINES[i];
      if(m.cat === 'season' && m.season && m.pool && m.pool.indexOf(d) >= 0) return m;
    }
    return null;
  }
  function dollHidden(d){
    var m = seasonMachineOfDoll(d);
    return !!(m && !seasonVisible(m));
  }
  function visibleBaseDolls(){ return BASE_DOLLS.filter(function(d){ return !dollHidden(d); }); }
  function visibleDolls(){ return DOLLS.filter(function(d){ return !dollHidden(d); }); }

  function enterMachine(mid){
    var target = MACHINE_BY[mid];
    if(target && target.locked){ toast('🎄 ' + target.name + '은 아직 준비 중이에요'); return; }
    if(target && !seasonOpen(target)){
      toast('🎄 ' + target.name + '은 ' + ((target.season && target.season.label) || '시즌') + '에만 열렸어요 · 모은 인형은 도감에 그대로 있어요');
      return;
    }
    /* 테마 기계는 지금 시간대의 LIVE 2대만 들어갈 수 있다(클로타운 시장 계정은 전체 허용).
       이벤트 배너처럼 기계로 바로 들어오는 길도 여기서 막고 다음 오픈 시각을 알려 준다. */
    if(target && target.cat === 'theme' && !themeLiveIds()[mid]){
      var nextOpen = themeNextOpen(mid);
      if(nextOpen) toast(themeClosedToast(nextOpen));
      else toast('지금은 이 기계가 닫혀 있어요');
      return;
    }
    if(mid && mid !== S.machine){
      if(phase !== 'idle'){ toast('집게가 움직이는 중이에요 · 잠시 후에'); return; }
      savePit();
      S.machine = mid; saveProfile();
    }
    showScreen('room');
  }

  /* =========================================================
     뽑기방 로비 — 상시 3대 · 테마 6대(크레인 5 + 푸쉬 1) · 시즌 1대
     ========================================================= */
  /* 테마 뽑기 — 1시간마다 LIVE 2대가 바뀐다.
     기준은 기기 시각·시간대가 아니라 UTC epoch 시간(ms/3600000)이다.
     그래서 어느 폰·어느 나라에서 접속해도 같은 시각에 같은 2대가 열린다.
     로비에는 이 2대만 보이고, 도감에는 172종 전체가 그대로 남는다. */
  function themeHourSlot(){ return Math.floor(Date.now() / 3600000); }
  /* 클로타운 시장 계정은 테마 기계를 전부 볼 수 있다 (운영·검수용).
     일반 유저·비로그인은 아래처럼 세계 공통 1시간 2대만 보인다. */
  function isMayorAccount(){
    var cc = window.ClawCloud;
    try { if(cc && typeof cc.isMayor === 'function' && cc.isMayor()) return true; } catch(e){}
    var acc = cc && cc.account;
    return !!(acc && acc.nickname === '클로타운 시장');
  }
  /* 테마 기계 풀 — 크레인 테마 4대 + 푸쉬 테마(푸른 바다 친구들 등)를 함께 센다.
     푸쉬 뽑기도 테마 뽑기라서 같은 1시간 2대 로테이션에 들어간다. */
  function pushLobbyDefs(){
    var reg = window.ClawPushMachines;
    if(!reg) return [];
    return reg.ids().map(function(id){ return reg.get(id); }).filter(Boolean);
  }
  function themePool(){
    var pool = [];
    MACHINES.forEach(function(m){ if(m.cat === 'theme' && !m.locked) pool.push(m.id); });
    pushLobbyDefs().forEach(function(d){ pool.push(d.id); });
    return pool;
  }
  /* 이번 시간에 LIVE인 테마 기계 id 목록(풀 순서 유지).
     일반 계정은 2대, 클로타운 시장 계정은 풀 전체. */
  function themeLiveList(){
    var pool = themePool(), list = [];
    if(pool.length < 2) return list;
    if(isMayorAccount()) return pool.slice();
    var i = themeHourSlot() % pool.length;
    list.push(pool[i], pool[(i+1) % pool.length]);
    return list;
  }
  function themeLiveIds(){
    var out = {};
    themeLiveList().forEach(function(id){ out[id] = true; });
    return out;
  }
  /* 닫힌 테마 기계가 다시 LIVE가 되는 가장 가까운 시간대.
     themePool() 길이를 매번 그대로 쓰기 때문에 테마 기계가 늘거나 줄어도 자동으로 맞춰진다.
     LIVE 목록은 themeLiveList() 와 같은 규칙(현재 시간대 % 풀 길이, 그 다음 칸)을 쓴다.
     계산할 수 없으면 null. */
  function themeNextOpen(mid){
    var pool = themePool(), L = pool.length;
    if(L < 2) return null;
    var p = pool.indexOf(mid);
    if(p < 0) return null;
    var slot = themeHourSlot();
    var cur = ((slot % L) + L) % L;
    var delta = -1;
    for(var k = 0; k < L; k++){
      var liveAt = (cur + k) % L;
      if(liveAt === p || (liveAt + 1) % L === p){ delta = k; break; }
    }
    if(delta < 0) return null;
    var openMs = (slot + delta) * 3600000;
    var at = new Date(openMs);
    var hm = String(at.getHours()).padStart(2, '0') + ':' + String(at.getMinutes()).padStart(2, '0');
    return { slot: slot + delta, deltaSlots: delta, at: at, hm: hm, remainMs: Math.max(0, openMs - Date.now()) };
  }
  /* 다음 오픈까지 남은 시간 — '약 N분 뒤' / '약 N시간 뒤' / 'N시간 M분 뒤' */
  function themeOpenRemainText(ms){
    var mins = Math.max(1, Math.ceil(ms / 60000));
    var h = Math.floor(mins / 60), m = mins % 60;
    var key, vars;
    if(mins < 60){ key = '약 {0}분 뒤'; vars = [mins]; }
    else if(m === 0){ key = '약 {0}시간 뒤'; vars = [h]; }
    else { key = '{0}시간 {1}분 뒤'; vars = [h, m]; }
    if(window.I18n && I18n.t) return I18n.t(key, vars);
    return key.replace('{0}', vars[0]).replace('{1}', vars[1] == null ? '' : vars[1]);
  }
  function themeClosedToast(info){
    var remain = themeOpenRemainText(info.remainMs);
    var key = '지금은 닫혀 있어요 · 다음 오픈 {0} ({1})';
    if(window.I18n && I18n.t) return I18n.t(key, [info.hm, remain]);
    return '지금은 닫혀 있어요 · 다음 오픈 ' + info.hm + ' (' + remain + ')';
  }

  /* 카드 미리보기 — 희귀한 친구부터 보여 줘서 어떤 기계인지 한눈에 */
  function lobbyThumbs(m){
    return m.pool.slice().sort(function(a, b){
      return (b.stars || 0) - (a.stars || 0);
    }).slice(0, 3);
  }

  function machineCard(m, live){
    var owned = m.pool.filter(function(d){ return foundOf(d.id); }).length;
    var rem = refillRemainFor(m.id);
    var ended = seasonEnded(m);
    var shut = m.locked || ended;
    var card = el('button', 'machine-card' + (m.id === S.machine ? ' now' : '') +
      (shut ? ' is-locked' : '') + (m.cat === 'theme' ? ' is-theme' : ''));
    card.type = 'button';
    card.style.setProperty('--tint', m.tint);
    card.setAttribute('aria-label', m.name + (m.locked ? ' · 준비 중' : (ended ? ' · 시즌 종료' : ' 뽑기 화면으로')));

    var badges = '';
    if(m.cat === 'theme'){
      badges += live ? '<span class="mc-live">LIVE</span>'
                     : '<span class="mc-wait">체험 가능</span>';
    }
    if(m.cat === 'season' && !m.locked && !ended) badges += '<span class="mc-season">시즌 한정</span>';
    if(ended) badges += '<span class="mc-soon">시즌 종료</span>';
    if(m.locked) badges += '<span class="mc-soon">준비 중</span>';

    var thumbs = '';
    if(m.locked){
      /* 준비 중 카드는 빈 칸을 늘어놓지 않고 한 줄로 짧게 */
    } else {
      lobbyThumbs(m).forEach(function(){ thumbs += '<span class="mc-thumb"></span>'; });
    }

    card.innerHTML =
      (badges ? '<span class="mc-badges">' + badges + '</span>' : '') +
      '<span class="mc-head">' +
        ((machineIconHTML(m) || m.emoji) ? '<span class="mc-ico" aria-hidden="true">' + (machineIconHTML(m) || m.emoji) + '</span>' : '') +
        '<span class="mc-name"><b>' + m.name + '</b><small>' + prices[m.cat] + '코인 · ' + m.blurb + '</small></span>' +
      '</span>' +
      (thumbs ? '<span class="mc-strip">' + thumbs + '</span>' : '') +
      '<span class="mc-foot">' +
        (m.locked
          ? '<span class="mc-count">' + (m.seasonNote || '곧 열려요') + '</span>'
          : '<span class="mc-count">모은 친구 <b>' + owned + '</b> / ' + m.pool.length + '</span>' +
            (m.season
              ? '<span class="mc-refill">' + (m.season.label || '시즌 한정') + (ended ? ' · 종료' : ' 운영') + '</span>'
              : '<span class="mc-refill' + (rem <= 0 ? ' ready' : '') + '" data-mid="' + m.id + '">' +
                (rem <= 0 ? '새 인형 준비됨' : '새 인형까지 ' + fmtClock(rem)) + '</span>')) +
      '</span>';

    card.addEventListener('click', function(){ enterMachine(m.id); });
    if(!m.locked){
      var slots = card.querySelectorAll('.mc-thumb');
      lobbyThumbs(m).forEach(function(d, i){
        if(slots[i]) slots[i].appendChild(makeThumb(d.id, 76));
      });
    }
    return card;
  }

  function pushRefillRemain(id){
    var st = pushBoard(id), eng = pushEngine(id);
    if(!st || !eng) return 0;
    return Math.max(0, eng.refillMs - (Date.now() - (st.refillAt || 0)));
  }

  /* 푸쉬 테마 기계도 로비에서 같은 모양의 카드로 보여 준다 */
  function pushMachineCard(def){
    var pool = (def.dolls || []).map(function(id){ return DOLLS_BY[id]; }).filter(Boolean);
    var owned = pool.filter(function(d){ return foundOf(d.id); }).length;
    var rem = pushRefillRemain(def.id);
    var card = el('button', 'machine-card is-theme is-push');
    card.type = 'button';
    card.style.setProperty('--tint', '#3fa9d8');
    card.setAttribute('data-go', 'push');
    card.setAttribute('data-push-machine', def.id);
    card.setAttribute('aria-label', def.name + ' 푸쉬 뽑기 화면으로');
    card.innerHTML =
      '<span class="mc-badges"><span class="mc-live">LIVE</span><span class="mc-push">푸쉬</span></span>' +
      '<span class="mc-head">' +
        '<span class="mc-ico" aria-hidden="true">🐠</span>' +
        '<span class="mc-name"><b>' + def.name + '</b><small>' + prices.theme + '코인 · ' + (def.note || '푸쉬 뽑기 · 테마') + '</small></span>' +
      '</span>' +
      '<span class="mc-strip"></span>' +
      '<span class="mc-foot">' +
        '<span class="mc-count">모은 친구 <b>' + owned + '</b> / ' + pool.length + '</span>' +
        '<span class="mc-refill' + (rem <= 0 ? ' ready' : '') + '" data-push-mid="' + def.id + '">' +
          (rem <= 0 ? '새 친구 준비됨' : '새 친구까지 ' + fmtClock(rem)) + '</span>' +
      '</span>';
    var strip = card.querySelectorAll('.mc-strip')[0];
    pool.slice().sort(function(a, b){ return (b.stars || 0) - (a.stars || 0); }).slice(0, 3)
      .forEach(function(d){
        var slot = el('span', 'mc-thumb');
        slot.appendChild(makeThumb(d.id, 76));
        strip.appendChild(slot);
      });
    return card;
  }

  /* =========================================================
     새 뽑기방 로비 — 일러스트 스테이지(941×1672)에 기계 6대를 맞춘다
     좌상단 분홍 · 우상단 노랑 · 좌중단 민트 = 상시 3대
     우중단 보라 · 좌하단 하늘 = 1시간 LIVE 테마 2대
     우하단 코랄 = 시즌 한정 1대
     좌표(px)는 배경 그림(assets/arcade-lobby-bg.webp) 픽셀 기준이며
     css/arcade-lobby.css 의 스타일과 짝을 이룬다.
     ========================================================= */
  var ARCADE_W = 941, ARCADE_H = 1672;
  var ARCADE_SLOT_GEOM = [
    { btn:[124,214,450,672],   sign:[168,226,406,273],   glass:[159,326,414,497],   pill:[263,549,387,596],   bodyTop:282,  bodyRight:445 },
    { btn:[488,214,814,672],   sign:[532,226,768,273],   glass:[523,328,775,497],   pill:[623,550,746,595],   bodyTop:282,  bodyRight:805 },
    { btn:[124,675,450,1124],  sign:[168,683,407,730],   glass:[161,782,414,952],   pill:[264,1004,387,1051], bodyTop:742,  bodyRight:445 },
    { btn:[488,675,814,1124],  sign:[534,683,772,730],   glass:[523,782,775,952],   pill:[624,1004,748,1051], bodyTop:742,  bodyRight:806 },
    { btn:[124,1127,450,1590], sign:[167,1133,405,1180], glass:[158,1235,414,1409], pill:[264,1462,387,1510], bodyTop:1190, bodyRight:445 },
    { btn:[488,1127,814,1590], sign:[534,1133,774,1180], glass:[523,1236,782,1409], pill:[625,1463,750,1510], bodyTop:1190, bodyRight:813 }
  ];
  function arcadeEscape(s){
    return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];
    });
  }
  function arcadeInfo(m){
    if(!m) return null;
    return { id:m.id, name:m.name, short:m.short || m.name, pool:m.pool || [], tint:m.tint || '#ffa8cf',
             cat:m.cat, locked:!!m.locked, ended:seasonEnded(m), push:false, placeholder:false };
  }
  function arcadePushInfo(def){
    var pool = (def.dolls || []).map(function(id){ return DOLLS_BY[id]; }).filter(Boolean);
    return { id:def.id, name:def.name, short:def.short || def.name, pool:pool, tint:'#3fa9d8',
             cat:'theme', locked:false, ended:false, push:true, placeholder:false, def:def };
  }
  function arcadeThemeItem(id){
    var m = MACHINE_BY[id];
    if(m) return arcadeInfo(m);
    var reg = window.ClawPushMachines;
    var def = reg && reg.get(id);
    return def ? arcadePushInfo(def) : null;
  }
  function arcadePlaceholder(){
    return { id:null, name:'테마 뽑기', short:'테마 뽑기', pool:[], tint:'#b8a8e0',
             cat:'theme', locked:true, ended:false, push:false, placeholder:true };
  }
  function arcadePct(box, ref){
    return {
      l: (box[0]-ref[0]) / (ref[2]-ref[0]) * 100,
      t: (box[1]-ref[1]) / (ref[3]-ref[1]) * 100,
      w: (box[2]-box[0]) / (ref[2]-ref[0]) * 100,
      h: (box[3]-box[1]) / (ref[3]-ref[1]) * 100
    };
  }
  function arcadeBoxStyle(node, box, ref){
    var p = arcadePct(box, ref);
    node.style.left = p.l.toFixed(3) + '%';
    node.style.top = p.t.toFixed(3) + '%';
    node.style.width = p.w.toFixed(3) + '%';
    node.style.height = p.h.toFixed(3) + '%';
  }

  /* 스테이지 한 칸(기계 1대) — 간판 이름 · 유리창 미리보기 · 바닥 1줄 라벨 · 뱃지 */
  function arcadeCard(info, slot){
    var g = ARCADE_SLOT_GEOM[slot];
    var ref = g.btn;
    var live = !!(info && info.cat === 'theme' && !info.placeholder);
    var season = !!(info && info.cat === 'season');
    var shut = !info || info.locked || info.ended;
    var isPush = !!(info && info.push);
    var cls = 'machine-card arcade-machine' +
      (info && info.id && info.id === S.machine ? ' now' : '') +
      (shut ? ' is-locked' : '') +
      (isPush ? ' is-push is-theme' : (live ? ' is-theme' : ''));
    var card = el('button', cls);
    card.type = 'button';
    if(info && info.tint) card.style.setProperty('--tint', info.tint);
    card.setAttribute('data-arcade-slot', String(slot));
    if(info && info.id) card.setAttribute('data-machine-id', info.id);
    card.style.left = (ref[0] / ARCADE_W * 100).toFixed(3) + '%';
    card.style.top = (ref[1] / ARCADE_H * 100).toFixed(3) + '%';
    card.style.width = ((ref[2] - ref[0]) / ARCADE_W * 100).toFixed(3) + '%';
    card.style.height = ((ref[3] - ref[1]) / ARCADE_H * 100).toFixed(3) + '%';

    if(!info || info.placeholder){
      card.setAttribute('aria-label', '테마 뽑기 준비 중');
    } else if(isPush){
      card.setAttribute('aria-label', info.name + ' 푸쉬 뽑기 화면으로');
    } else {
      card.setAttribute('aria-label', info.name + (info.locked ? ' · 준비 중' : (info.ended ? ' · 시즌 종료' : ' 뽑기 화면으로')));
    }

    var badge = '';
    if(info && live) badge = '<span class="am-badge am-live">LIVE</span>';
    else if(info && season && info.ended) badge = '<span class="am-badge am-soon">시즌 종료</span>';
    else if(info && season) badge = '<span class="am-badge am-season">시즌</span>';
    else if(!info || info.locked || info.placeholder) badge = '<span class="am-badge am-soon">준비 중</span>';

    /* 간판은 짧은 이름을 쓴다 — 한국어는 기계 이름 그대로, 영어는 더 짧은 short 이름의 번역을 쓴다.
       (영어 긴 이름이 간판을 꽉 채우지 않도록. 언어가 바뀌면 renderLobby 가 다시 그린다.) */
    var signLabel = info ? info.name : '테마 뽑기';
    if(window.I18n && I18n.getLang && I18n.getLang() === 'en' && I18n.t){
      signLabel = I18n.t((info && info.short) || signLabel);
    }

    card.innerHTML =
      badge +
      '<span class="am-sign"><span class="am-name" data-i18n-skip>' + arcadeEscape(signLabel) + '</span></span>' +
      '<span class="am-glass" aria-hidden="true"></span>' +
      '<span class="am-pill"></span>';

    var signEl = card.querySelector('.am-sign');
    var glassEl = card.querySelector('.am-glass');
    var pillEl = card.querySelector('.am-pill');
    var badgeEl = card.querySelector('.am-badge');
    arcadeBoxStyle(signEl, g.sign, ref);
    arcadeBoxStyle(glassEl, g.glass, ref);
    arcadeBoxStyle(pillEl, g.pill, ref);
    if(badgeEl){
      badgeEl.style.top = ((g.bodyTop - 12 - ref[1]) / (ref[3] - ref[1]) * 100).toFixed(3) + '%';
      badgeEl.style.right = ((ref[2] - (g.bodyRight + 4)) / (ref[2] - ref[0]) * 100).toFixed(3) + '%';
    }

    /* 기계 하단 출구통 옆 빈 패널에는 짧은 1줄만: 모은 수 / 전체 · 가격 */
    var pill;
    if(!info || info.placeholder || info.locked){
      pill = '준비 중';
    } else if(info.ended){
      pill = '시즌 종료';
    } else {
      var owned = info.pool.filter(function(d){ return foundOf(d.id); }).length;
      pill = owned + '/' + info.pool.length + ' · ' + prices[info.cat] + '코인';
    }
    pillEl.textContent = pill;

    if(info && !info.placeholder && !info.locked && !info.ended && info.pool.length){
      /* 유리창 안에는 희귀한 친구부터 3종을 미리 보여 준다 */
      lobbyThumbs({ pool: info.pool }).forEach(function(d){
        var box = el('span', 'am-doll');
        var cv = makeThumb(d.id, 128);
        box.appendChild(cv);
        glassEl.appendChild(box);
        fitLobbyDollFloor(box, cv, d);
      });
    }

    if(info && !info.placeholder){
      if(isPush){
        /* 푸쉬 기계는 기존 푸쉬 화면으로 보낸다 (push-screen.js + data-go 처리) */
        card.setAttribute('data-go', 'push');
        card.setAttribute('data-push-machine', info.id);
      } else {
        card.addEventListener('click', function(){ enterMachine(info.id); });
      }
    }
    return card;
  }

  /* =========================================================
     뽑기방 로비 대표 인형 — 유리창 바닥(선반) 밀착
     ---------------------------------------------------------
     renderDollInto 는 인형을 캔버스 가운데보다 약간 아래(size*0.56)에, 반지름
     size*0.31 로 그리며, 그림마다 아래쪽 투명 여백이 달라(약 8~22%) 캔버스
     하단에 그대로 두면 인형 발끝이 유리창 바닥에서 떠 보인다(또는 잘린다).
     캔버스에서 가장 아래 불투명 픽셀 줄을 찾아, 그 여백만큼 .am-doll 을
     --sink(cqw) 로 내려 발끝이 선반 선에 나란히 닿게 맞춘다.
     (유리창 높이보다 인형이 작아 아래로 내려도 위쪽은 남는다.) */
  var LOBBY_DOLL_CQW = 14.5;        /* .am-doll 의 width/height(cqw) */
  function lobbyDollSink(box, cv){
    if(!cv || !cv.width || !cv.height) return;
    var w = cv.width, h = cv.height, data;
    try { data = cv.getContext('2d').getImageData(0, 0, w, h).data; } catch(e){ return; }
    var bottom = -1;
    for(var y = h - 1; y >= 0 && bottom < 0; y--){
      for(var x = 0; x < w; x++){
        if(data[(y * w + x) * 4 + 3] > 40){ bottom = y; break; }
      }
    }
    if(bottom < 0) return;
    var frac = (bottom + 1) / h;                               /* 캔버스 높이 대비 발끝 위치 */
    var sink = (1 - frac) * LOBBY_DOLL_CQW + 0.05;             /* 발끝을 선반 선에 맞추는 내림값(cqw) */
    box.style.setProperty('--sink', sink.toFixed(3) + 'cqw');
  }
  function fitLobbyDollFloor(box, cv, def){
    lobbyDollSink(box, cv);
    if(def && def.img){
      var im = IMG_CACHE[def.img];
      if(!im || !im.complete || !im.naturalWidth){
        if(!im) im = dollImage(def.img);          /* 없으면 만들며 비동기 로드를 시작한다 */
        if(!im) im = IMG_CACHE[def.img];
        if(im && im.addEventListener){
          /* PNG 인형은 도착한 뒤 캔버스가 다시 그려지므로(flushImgWait) 그 다음에 다시 잰다 */
          im.addEventListener('load', function(){ lobbyDollSink(box, cv); });
        }
      }
    }
  }

  /* 간판 글자가 간판 밖으로 넘치지 않도록 스테이지 폭 기준으로 폰트 크기를 맞춘다.
     한 줄에 안 들어가면 두 줄로 접고, 그래도 크면 간판 높이에 맞춰 더 줄인다. */
  function fitArcadeSigns(){
    if(currentScreen !== 'lobby') return;
    var stage = $('arcadeStage');
    if(!stage || !stage.clientWidth) return;
    var base = stage.clientWidth * (30 / ARCADE_W);
    var range = document.createRange ? document.createRange() : null;
    function textWidth(el){
      if(range && range.selectNodeContents){ range.selectNodeContents(el); return range.getBoundingClientRect().width; }
      return el.scrollWidth;
    }
    var signs = stage.querySelectorAll('.am-sign');
    for(var i=0;i<signs.length;i++){
      var sign = signs[i];
      var name = sign.querySelector('.am-name');
      if(!name) continue;
      var fs = base, guard = 0;
      name.style.whiteSpace = 'nowrap';
      name.style.fontSize = fs.toFixed(2) + 'px';
      var minOne = base * 0.72;
      /* 간판 안쪽 양끝에 살짝 여유를 두고(94%) 한 줄에 들어가는지 잰다 */
      var avail = name.clientWidth * 0.94;
      while(textWidth(name) > avail && fs > minOne && guard++ < 80){
        fs -= Math.max(0.25, base * 0.025);
        name.style.fontSize = fs.toFixed(2) + 'px';
      }
      if(textWidth(name) > avail){
        /* 한 줄로 안 들어가면 두 줄로 접어 간판 높이 안에 맞춘다 */
        name.style.whiteSpace = 'normal';
        var maxH = sign.clientHeight * 0.84;
        guard = 0;
        while(name.scrollHeight > maxH && fs > base * 0.4 && guard++ < 80){
          fs -= 0.25;
          name.style.fontSize = fs.toFixed(2) + 'px';
        }
      }
    }
  }
  var arcadeFitRaf = 0, arcadeFitTimer = 0;
  function scheduleArcadeFit(){
    if(arcadeFitRaf) cancelAnimationFrame(arcadeFitRaf);
    arcadeFitRaf = requestAnimationFrame(function(){
      arcadeFitRaf = 0;
      fitArcadeSigns();
      clearTimeout(arcadeFitTimer);
      arcadeFitTimer = setTimeout(fitArcadeSigns, 100);
    });
  }

  function renderLobby(){
    var host = $('lobbyGrid');
    if(!host) return;
    host.innerHTML = '';

    var liveList = themeLiveList();
    lobbyHourSlot = themeHourSlot();

    var grid = el('div', 'lobby-grid arcade-grid');
    var items = [
      arcadeInfo(MACHINE_BY['a1']) || arcadePlaceholder(),
      arcadeInfo(MACHINE_BY['a2']) || arcadePlaceholder(),
      arcadeInfo(MACHINE_BY['a3']) || arcadePlaceholder(),
      liveList[0] ? (arcadeThemeItem(liveList[0]) || arcadePlaceholder()) : arcadePlaceholder(),
      liveList[1] ? (arcadeThemeItem(liveList[1]) || arcadePlaceholder()) : arcadePlaceholder(),
      arcadeInfo(seasonSlotMachine()) || seasonPlaceholder()
    ];
    items.forEach(function(info, slot){ grid.appendChild(arcadeCard(info, slot)); });
    host.appendChild(grid);

    /* 클로타운 시장처럼 테마가 2대 넘게 모두 열린 계정: 남은 테마는 '테마 전체 보기' 패널에 그대로 보존 */
    var extraIds = isMayorAccount() ? liveList.slice(2) : [];
    if(extraIds.length){
      var toggle = el('button', 'arcade-extra-btn');
      toggle.type = 'button';
      toggle.id = 'arcadeExtraBtn';
      toggle.setAttribute('aria-controls', 'arcadeExtra');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.innerHTML = '🎭 테마 전체 보기 <b>' + extraIds.length + '</b>';
      host.appendChild(toggle);

      var panel = el('div', 'arcade-extra');
      panel.id = 'arcadeExtra';
      panel.hidden = true;
      var box = el('div', 'arcade-extra-panel');
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-label', '테마 뽑기');
      var head = el('div', 'arcade-extra-head');
      head.innerHTML = '<b>🎭 테마 뽑기</b><button type="button" class="arcade-extra-close">닫기</button>';
      box.appendChild(head);
      var extraGrid = el('div', 'lobby-grid arcade-extra-grid');
      extraIds.forEach(function(id){
        var info = arcadeThemeItem(id);
        if(!info) return;
        if(info.push && info.def) extraGrid.appendChild(pushMachineCard(info.def));
        else if(MACHINE_BY[id]) extraGrid.appendChild(machineCard(MACHINE_BY[id], true));
      });
      box.appendChild(extraGrid);
      panel.appendChild(box);
      host.appendChild(panel);
      function setExtraOpen(open){
        panel.hidden = !open;
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      toggle.addEventListener('click', function(){ setExtraOpen(panel.hidden); });
      panel.addEventListener('click', function(e){
        if(e.target === panel || (e.target.closest && e.target.closest('.arcade-extra-close'))) setExtraOpen(false);
      });
    }
    /* 클로타운 시장 계정: 시즌 슬롯에 없는 다른 시즌 기계(지난·진행 중 시즌)도 이어서 열어 볼 수 있다 */
    if(isMayorAccount()){
      var slotM = seasonSlotMachine();
      var extraSeasons = seasonMachines().filter(function(m){ return m !== slotM; });
      if(extraSeasons.length){
        var sTog = el('button', 'arcade-extra-btn');
        sTog.type = 'button';
        sTog.id = 'arcadeSeasonBtn';
        sTog.setAttribute('aria-controls', 'arcadeSeasonExtra');
        sTog.setAttribute('aria-expanded', 'false');
        sTog.innerHTML = '🧤 시즌 전체 보기 <b>' + extraSeasons.length + '</b>';
        host.appendChild(sTog);
        var sPanel = el('div', 'arcade-extra');
        sPanel.id = 'arcadeSeasonExtra';
        sPanel.hidden = true;
        var sBox = el('div', 'arcade-extra-panel');
        sBox.setAttribute('role', 'dialog');
        sBox.setAttribute('aria-label', '시즌 뽑기');
        var sHead = el('div', 'arcade-extra-head');
        sHead.innerHTML = '<b>🧤 시즌 뽑기</b><button type="button" class="arcade-extra-close">닫기</button>';
        sBox.appendChild(sHead);
        var sGrid = el('div', 'lobby-grid arcade-extra-grid');
        extraSeasons.forEach(function(m){ sGrid.appendChild(machineCard(m, true)); });
        sBox.appendChild(sGrid);
        sPanel.appendChild(sBox);
        host.appendChild(sPanel);
        sTog.addEventListener('click', function(){
          sPanel.hidden = !sPanel.hidden;
          sTog.setAttribute('aria-expanded', sPanel.hidden ? 'false' : 'true');
        });
        sPanel.addEventListener('click', function(e){
          if(e.target === sPanel || (e.target.closest && e.target.closest('.arcade-extra-close'))) sPanel.hidden = true;
        });
      }
    }
    scheduleArcadeFit();
  }
  function updateLobbyClocks(){
    if(currentScreen !== 'lobby') return;
    /* 정각(1시간)이 지나면 테마 LIVE 2대를 새 조합으로 다시 그린다 */
    if(lobbyHourSlot !== null && themeHourSlot() !== lobbyHourSlot){
      renderLobby();
      toast('🎭 테마 뽑기 2대가 새로 바뀌었어요');
      return;
    }
    var els = document.querySelectorAll('.mc-refill');
    for(var i=0;i<els.length;i++){
      var pid = els[i].getAttribute('data-push-mid');
      if(pid){
        var prem = pushRefillRemain(pid);
        els[i].textContent = prem <= 0 ? '새 친구 준비됨' : '새 친구까지 ' + fmtClock(prem);
        els[i].classList.toggle('ready', prem <= 0);
        continue;
      }
      var mid = els[i].getAttribute('data-mid');
      if(!mid) continue;
      var rem = refillRemainFor(mid);
      els[i].textContent = rem <= 0 ? '새 인형 준비됨' : '새 인형까지 ' + fmtClock(rem);
      els[i].classList.toggle('ready', rem <= 0);
    }
  }

  /* =========================================================
     HUD · 방 화면
     ========================================================= */
  function updateWallet(){
    $('coinNum').textContent = S.coins;
    if($('hudCoin')) $('hudCoin').textContent = S.coins;
    if($('ticketCount')) $('ticketCount').textContent = S.tickets;
    if($('grabSub')) $('grabSub').textContent = window.ResidentTour?.free() ? '무료' : pullPrice()+' 🪙';
  }
  function updateHud(){
    updateWallet();
    updateFoodStatus();
    if(!$('hudPity')) return;
    var mm = $('machineMissing');
    if(mm){
      var missing = machineById(S.machine).pool.filter(function(d){return !foundOf(d.id);}).length;
      mm.textContent = '미보유 ' + missing + '종 보기';
    }
    var pMax = pityMax();
    $('hudPity').textContent = Math.min(S.pity, pMax) + ' / ' + pMax;
    $('pityFill').style.width = Math.min(100, (S.pity / pMax) * 100) + '%';
    $('pityTip').hidden = pMax !== PITY_MAX;
    $('pityTipLess').hidden = pMax === PITY_MAX;
    var rem = refillRemain();
    $('hudRefill').textContent = fmtClock(rem);
    var rb = $('refillBadge');
    if(rb){
      rb.textContent = '새 인형까지 ' + fmtClock(rem);
      rb.classList.remove('ready');
      if(world.pit.length === 0){
        rb.textContent = '인형이 다 떨어졌어요 · 🎟️로 새 판';
        rb.classList.add('ready');
      }
    }
    renderBuff();
  }
  function renderBuff(){
    var row = $('buffRow');
    if(!row) return;
    row.innerHTML = '';
    if(S.buff && S.buff.left > 0 && DATA.BUFFS[S.buff.id]){
      var b = DATA.BUFFS[S.buff.id];
      row.appendChild(el('span', 'buff-chip', b.emoji + ' ' + b.name + ' · ' + S.buff.left + '판'));
    }
  }

  function renderRoomChrome(){
    var m = machineById(S.machine);
    if(m && m.cat === 'season' && !seasonVisible(m)){ S.machine = 'a1'; m = machineById('a1'); }
    $('marqueeEmoji').innerHTML = machineIconHTML(m) || m.emoji;
    $('marqueeName').textContent = m.name;
    var mqSeason = $('marqueeSeason');
    if(mqSeason){
      if(m.season && !seasonEnded(m)){ mqSeason.textContent = m.season.label || '시즌 한정'; mqSeason.hidden = false; }
      else mqSeason.hidden = true;
    }
    document.querySelector('.cabinet').style.setProperty('--tint', m.tint);
    applyMachineSkin(m);

    if($('roomSub')){
      $('roomSub').textContent = m.blurb;
    }

    var strip = $('poolStrip');
    strip.innerHTML = '';
    var ownedCount = 0;
    m.pool.forEach(function(d){
      var owned = foundOf(d.id);
      if(owned) ownedCount++;
      var grade = DATA.GRADE[d.grade] ? DATA.GRADE[d.grade].label : '';
      var cell = el('div', 'pool-cell ' + (owned ? 'owned' : 'locked') +
        (d.grade === 'hard' ? ' rare' : '') + (d.grade === 'secret' ? ' secret' : ''));
      cell.setAttribute('role', 'button');
      cell.setAttribute('tabindex', '0');
      cell.setAttribute('aria-label', (owned ? d.name : '미보유 인형') +
        (grade ? ' · ' + grade : '') + ' · ' + stars5(d.stars));
      cell.title = owned ? d.name + ' · ' + grade : '미보유 인형 · ' + grade + ' · 자세히 보기';
      var art = el('div', 'pc-art');
      art.appendChild(makeThumb(d.id, 128));
      cell.appendChild(art);
      cell.appendChild(el('span', 'pc-name', owned ? d.name : '???'));
      cell.appendChild(el('span', 'pc-meta', grade + ' <b class="pc-star">' + stars5(d.stars) + '</b>'));
      cell.appendChild(el('span', 'pc-badge', owned ? '✓' : '🔒'));
      cell.addEventListener('click', function(){ openDetail(d); });
      cell.addEventListener('keydown', function(ev){
        if(ev.key === 'Enter' || ev.key === ' '){ ev.preventDefault(); openDetail(d); }
      });
      strip.appendChild(cell);
    });
    $('poolCount').textContent = m.pool.length + '종 · 보유 ' + ownedCount + '종';

    bannerIndex = 0;
    renderBanner(true);
    renderBuff();
    updateHud();
  }

  var bannerIndex = 0, bannerTimer = null;
  function renderBanner(force){
    var m = machineById(S.machine);
    var list = m.banners || [];
    var box = $('machineBanner');
    if(!list.length){ box.style.display = 'none'; return; }
    box.style.display = '';
    var s = list[bannerIndex % list.length];
    box.style.setProperty('--banner', s.tint);
    var ico = (s.icon && MACHINE_ICONS[s.icon]) ? MACHINE_ICONS[s.icon] : (s.emoji || '');
    box.innerHTML =
      '<span class="b-tag">' + s.tag + '</span>' +
      '<span class="b-emoji">' + ico + '</span>' +
      '<span class="b-text"><b>' + s.title + '</b><small>' + s.body + '</small></span>';
    if(!force){
      box.classList.remove('swap'); void box.offsetWidth; box.classList.add('swap');
    }
  }

  /* =========================================================
     캔버스 크기
     ========================================================= */
  function makeStars(){
    stars = [];
    for(var i=0;i<26;i++){
      stars.push({ x:rnd(0.03,0.97), y:rnd(0.03,0.55), s:rnd(0.6,1.9), a:rnd(0.10,0.5), p:rnd(0,6.28) });
    }
  }
  function resize(){
    var rect = canvas.getBoundingClientRect();
    if(!rect.width) return;
    var w = Math.max(220, Math.round(rect.width));
    var h = Math.max(220, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2.25);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    world.resize(w, h);
    if(claw.x === null) claw.x = (world.geo.pitL + world.geo.pitR)/2;
    claw.x = clamp(claw.x, world.geo.pitL + world.geo.baseR*0.5, world.geo.pitR - world.geo.baseR*0.5);
    makeStars();
  }

  /* =========================================================
     뽑기 조작
     ========================================================= */
  function limitClawX(){
    var g = world.geo;
    var min = g.pitL + g.baseR*0.45;
    var max = g.pitR - g.baseR*0.45;
    claw.x = clamp(claw.x, min, max);
    if(claw.tx !== null) claw.tx = clamp(claw.tx, min, max);
  }

  function tourGuarantee(){
    return window.ResidentTour?.free() && S.residentTour.attempts === 3;
  }

  function startDrop(){
    if(phase !== 'idle'){
      if(phase === 'carry') tapCarryStop();
      return;
    }
    if(!world.pit.length){ toast('인형이 다 떨어졌어요 · 🎟️ 초기화 티켓을 써 보세요'); return; }
    var free = window.ResidentTour?.free();
    if(window.ResidentTour?.active() && !free) return;
    if(!seasonOpen(machineById(S.machine))){ toast('시즌 운영 기간이 아니에요'); return; }
    if(!free && S.coins < pullPrice()){ toast('코인이 부족해요 · 식당 알바나 잠시 후 충전을 기다려 주세요 🪙'); return; }
    if(free){
      if(!window.ResidentTour.reserve()) return;
      paidPull = false;
    } else { changeCoins(-pullPrice(), true); paidPull = true; }
    S.tries++; S.streak++;
    firstPull = Hidden.beginPull(Hidden.state(S), Date.now());
    pullPending = true;
    SND.motor(true); motorOn = true;
    consumeBuff();
    saveProfile(); updateWallet();

    attemptWon = false;
    /* 확정 뽑기 — 집게를 가장 가까운 인형 위로 데려다준다 */
    if(tourGuarantee() || S.pity >= pityMax()){
      var near = null, nd = 1e9;
      for(var q=0;q<world.pit.length;q++){
        var pb = world.pit[q];
        if(pb.held) continue;
        var dq0 = Math.abs(pb.x - claw.x);
        if(dq0 < nd){ nd = dq0; near = pb; }
      }
      if(near) claw.x = clamp(near.x, world.geo.pitL + world.geo.baseR*0.5, world.geo.pitR - world.geo.baseR*0.5);
    }
    var c = world.findContact(claw.x);
    claw.hold = null;
    claw.open = 1;
    carryTapCount = 0; carryTapAt = 0;
    var g = world.geo;
    claw.targetY = c ? clamp(c.top + c.b.r*0.20 - g.prongLen*0.82, g.railY + g.baseR*1.1, g.maxDropY) : g.maxDropY;
    phase = 'descend';
    document.getElementById('cabHint').textContent = '집게가 내려가요…';
  }

  function tapCarryStop(){
    if(tourGuarantee()) return;
    var now = performance.now ? performance.now() : Date.now();
    if(!carryTapAt || now - carryTapAt > 750) carryTapCount = 0;
    carryTapAt = now;
    carryTapCount++;
    if(carryTapCount < 2){
      toast('한 번 더 누르면 그 자리에 서요 (' + carryTapCount + '/2) ✋');
      return;
    }
    carryTapCount = 0; carryTapAt = 0;
    claw.vx = 0; claw.speed = 0; claw.prevSpeed = 0;
    if(claw.hold) releaseHold('slip');
    claw.open = 1;
    phase = 'idle';
    finishAttempt(false);
    toast('그 자리에 그대로 섰어요 ✋');
  }

  function resolveGrab(){
    claw.hold = null;
    var c = world.findContact(claw.x);
    var d = c ? c.b : null;
    var g = world.geo;
    if(d){
      var reach = claw.y + g.prongLen*1.20;
      if(d.y - d.r*0.70 > reach && !tourGuarantee() && S.pity < pityMax()) d = null;
    }
    /* 확정 뽑기 — 집게 아래 가장 가까운 인형 */
    if(!d && (tourGuarantee() || S.pity >= pityMax())){
      var best = null, bd = 1e9;
      for(var q=0;q<world.pit.length;q++){
        var pb = world.pit[q];
        if(pb.held) continue;
        var dq = Math.abs(pb.x - claw.x);
        if(dq < bd){ bd = dq; best = pb; }
      }
      if(best && (tourGuarantee() || bd < best.r*2.8)) d = best;
    }
    if(!d){
      /* 빈 집게 — 스치고 지나간 인형을 살짝 밀어 준다 */
      if(c && c.b){
        var bb = c.b;
        var dir = (claw.x < bb.x) ? 1 : -1;
        world.wake(bb); bb.touched = true;
        bb.vx += dir*rnd(120,220); bb.vy -= rnd(20,70); bb.av += dir*rnd(2,6);
        dust(bb.x, bb.y + bb.r*0.4, 4);
      }
      SND.play('clawMiss');
      return;
    }
    var def = d.def;
    var dd = d.x - claw.x;
    var cogX = (def.cog ? def.cog.x : 0) * d.r;
    var off = Math.abs(dd - cogX) / d.r;
    var prob = PH.grabChance(def, off);
    var buffId = S.buff && S.buff.left > 0 ? S.buff.id : null;
    if(buffId === 'ramen') prob *= 1.15;
    else if(buffId === 'cutlet'){ prob *= 1.30; if(def.grade === 'hard' || def.grade === 'secret') prob *= 1.25; }
    prob = Math.min(1, prob);
    var guaranteed = tourGuarantee() || S.pity >= pityMax();
    if(guaranteed) prob = 1;
    var willSlip = Math.random() > prob;

    var distNorm = clamp((d.x - g.chute.x1)/Math.max(1, g.pitR - g.chute.x1), 0, 1);
    var distFactor = 0.78 + 0.62*distNorm;
    var slipFrac = PH.CLUTCH.slipNear + (PH.CLUTCH.slipFar - PH.CLUTCH.slipNear)*distNorm
                 + rnd(-PH.CLUTCH.slipJitter, PH.CLUTCH.slipJitter);
    if(buffId === 'water') slipFrac *= 0.74;
    var spanGuess = Math.max(1, claw.x - (g.chute.x0 + g.chute.x1)/2);
    var minFrac = clamp(PH.CLUTCH.minCarryPx/spanGuess, 0, 0.94);
    var carryLoad = PH.carryLoad(def);
    var slipAt = clamp(Math.max(slipFrac, minFrac, PH.CLUTCH.slipMin) / carryLoad, 0.05, 0.95);

    claw.hold = {
      b: d, dx: d.x - claw.x, dy: d.y - (claw.y + g.prongLen*0.82),
      r: d.r, grip: def.grip, weight: def.weight, cogX: cogX, off: off,
      tilt: 0, tiltVel: 0, stress: 0, carryLoad: carryLoad,
      willSlip: willSlip, slipAt: willSlip ? slipAt : 2,
      buff: buffId, distNorm: distNorm, distFactor: distFactor,
      carryFrom: claw.x, carryProg: 0, seed: rnd(0, 6.28),
      guaranteed: guaranteed, startY: claw.y
    };
    d.held = true; d.touched = true; d.vx = 0; d.vy = 0; d.av = 0;
    world.wake(d);
    dust(d.x, d.y + d.r*0.4, 5);
    document.dispatchEvent(new Event('claw:haptic'));
    SND.play('grab');            /* 집게가 닫히며 잡는 순간 — 경쾌한 딱 */
    claw.hold.tiltVel = (willSlip && !guaranteed)
      ? (dd >= 0 ? 1 : -1)*rnd(1.8, 3.2)
      : rnd(-0.5, 0.5) + (off > 0.22 ? Math.sign(dd - claw.x)*1.0 : 0);
  }

  function releaseHold(mode, deferPitSave){
    var h = claw.hold;
    if(!h) return;
    var b = h.b, g = world.geo;
    var gx = claw.x, gy = claw.y + g.prongLen*0.82;
    var cos = Math.cos(h.tilt), sin = Math.sin(h.tilt);
    var rx = h.dx*cos - h.dy*sin, ry = h.dx*sin + h.dy*cos;
    b.held = false; b.inChute = false; b.touched = true;
    world.wake(b);
    claw.hold = null;

    if(mode === 'win'){
      b.x = gx + rx; b.y = gy + ry;
      world.dropping.push({ id: b.id, x: b.x, y: b.y, vy: 60, rot: b.ang, spin: rnd(-4,4) });
      world.pit = world.pit.filter(function(x){ return x !== b; });
      SND.play('chute');         /* 출구로 떨어질 때 — 폭신한 퐁 */
      winDoll(b, 'pull');
      return;
    }
    b.x = gx + rx; b.y = gy + ry;
    var carryV = claw.speed || 0;
    var distN = (h.distNorm === undefined) ? 0.4 : h.distNorm;
    var dirGo = Math.sign(carryV) || -1;
    var travel = (h.carryFrom === undefined) ? 130 : Math.max(0, h.carryFrom - gx);
    var momScale = clamp(travel/110, 0.38, 1);
    b.vx = carryV*PH.CLUTCH.momentum*momScale + h.tiltVel*b.r*0.65
         + dirGo*(PH.CLUTCH.throwBase + PH.CLUTCH.throwDist*distN)*momScale + rnd(-24,24);
    b.vy = rnd(10,55) + Math.abs(h.tiltVel)*34;
    b.av = clamp(h.tiltVel*2.9 + b.vx/b.r*0.65 + rnd(-5,5), -12, 12);
    dust(b.x, b.y, 4);
    if(!deferPitSave) savePit();
  }

  function finishAttempt(win){
    phase = 'idle';
    claw.open = 1;
    document.getElementById('cabHint').innerHTML = '← → 이동 · <b>뽑기</b> · 복귀 중 2번 탭하면 정지';
    if(!win){
      if(attemptWon){ updateHud(); return; }
      recordPullResult(false);
      window.ResidentTour?.miss();
      S.pity = Math.max(S.pity, Math.min(pityMax(), S.pity + 1));
      savePull(); updateHud();
      SND.play('slip');
    }
  }

  function winDoll(b, source){ winDolls([b], source); }
  /* 같은 순간에 나온 인형은 모두 지급한 뒤 한 번만 저장한다.
     하나씩 저장하면 판에서는 전부 빠졌는데 뒤쪽 인형은 아직 보유 목록에 없는 상태가 기록된다. */
  function winDolls(list, source){
    var wins = list.map(grantDoll).filter(Boolean);
    if(!wins.length) return;
    var saved = savePull();
    updateWallet();
    /* 🛡️ 방금 뽑은 인형은 5초 디바운스를 기다리지 않고 바로 서버에 올린다 */
    var immediatePush = (saved && window.ClawCloud && window.ClawCloud.pushSave) ? window.ClawCloud.pushSave() : null;
    /* 완성한 컬렉션은 마지막 인형이 몇 개든 한 번만 알린다. 저장하지 못했으면 저장된 뒤로 미룬다 */
    var done = Collections.machines.filter(function(group){
      return group.claimTitle && wins.some(function(w){ return w.firstDiscovery && group.members.includes(w.def.id); }) && Collections.progress(S,group,0).ready;
    }).map(function(group){ return group.name; });
    if(saved) announceCollections(done, immediatePush);
    else pullSave.groups = pullSave.groups.concat(done);
    wins.forEach(function(w){ celebrateDoll(w, source); });
  }
  /* 보유 목록에 더하기만 한다 — 저장은 winDolls 가 모아서 한다 */
  function grantDoll(b){
    var def = b.def || DOLLS_BY[b.id];
    if(!def) return null;
    attemptWon = true;
    Hidden.acquire(Hidden.state(S), def, pullPending && firstPull);
    recordPullResult(true);
    document.dispatchEvent(new Event('claw:haptic'));
    SND.play(winSfx(def));       /* 일반 두 음 / 희귀 종소리 / 시크릿 팡파르 */
    var had = S.got[def.id] || 0;
    var firstDiscovery = !foundOf(def.id);
    if(firstDiscovery) window.Paco?.discovery(S,S,def.id);
    S.got[def.id] = had + 1;
    /* ✨ 가구 효과 07 — 같은 인형 1마리 추가 획득 */
    var dupCtx = fxctx();
    var dup = !!(dupCtx && dupCtx.any() && dupCtx.chance('07'));
    if(dup) S.got[def.id] += 1;
    window.ResidentTour?.won(def.id);
    S.found[def.id] = true;
    S.pity = 0; S.streak = 0;
    return { def: def, had: had, firstDiscovery: firstDiscovery, dup: dup };
  }
  /* 서버가 완성 기록(found)을 확인하고 전광판에 올릴 수 있도록 저장을 먼저 밀어 올린다 */
  function announceCollections(names, pushed){
    var cloud = window.ClawCloud;
    if(!names.length || !cloud || !cloud.postCollection) return;
    /* 응답을 기다리는 동안 다른 계정으로 바뀌면 보내지 않는다 */
    var owner = function(){ return cloud.account ? cloud.account.id : null; }, id = owner();
    pushed = pushed || (cloud.pushSave && cloud.pushSave());
    names.forEach(function(name){
      if(pushed && pushed.then) pushed.then(function(r){ if(r && r.ok && owner() === id) cloud.postCollection(name); });
      else cloud.postCollection(name);
    });
  }
  function celebrateDoll(win, source){
    var def = win.def, had = win.had, dup = win.dup;
    /* ★★★ 이상은 실시간 전광판으로 (로그인 + 닉네임이 있을 때만 서버가 받아 준다) */
    if(def.stars >= 3 && window.ClawCloud){
      try { window.ClawCloud.postPull(def.name, def.stars); } catch(e){}
    }
    /* 💍 장신구 생활 효과 35 — 유료 뽑기 성공 시 1코인 환급 (31~34 는 광산 가구 효과가 쓴다) */
    if(paidPull){
      var refundCtx = fxctx();
      if(refundCtx && refundCtx.any() && refundCtx.chance('35')){
        changeCoins(1, false);
        saveProfile(); updateWallet();
        setTimeout(function(){ toast(fxTag('35') + ' · 뽑기 성공 환급 +1 코인'); }, 900);
      }
    }
    var reaction = { id: def.id, name: def.name, stars: def.stars, grade: def.grade, isNew: had === 0, dup: !!dup, source: source };
    if(had === 0){
      confetti();
      winReaction = reaction;
      openWinModal(def, source, dup);
    } else {
      saveProfile(); updateWallet();
      if(dup) toast(fxTag('07') + ' · ' + def.name + ' 1마리 더 받았어요');
      /* 중복 획득은 모달 없이 끝난다 — 반짝임이 지나간 뒤 조용히 알린다 */
      setTimeout(function(){ emitDollWon(reaction); }, 600);
    }
    burst((world.geo.chute.x0 + world.geo.chute.x1)/2, world.geo.chute.yTop + 10, 14,
          ['#ffd23f','#ff5fa2','#3fe6ff','#ffffff'], 1);
    var sk = currentSkin();
    if(sk && sk.fx){
      if(sk.fx.win === 'sugar') dessertWinFx(def, sk);
      else if(sk.fx.win === 'stardust') dreamlandWinFx(def, sk);
      else if(sk.fx.win === 'spark') magicWinFx(def, sk);
      else if(sk.fx.win === 'snow') xmasWinFx(def, sk);
    }
  }

  /* 산타의 선물 공방 획득 연출 — 눈송이·금빛 별, 시크릿은 북극성 폭발과 리본 조각 */
  function xmasWinFx(def, sk){
    var g = world.geo;
    var cx = (g.chute.x0 + g.chute.x1)/2, cy = g.chute.yTop + 12;
    var i, secret = def && def.grade === 'secret';
    var north = !!(sk && sk.fx && sk.fx.secret === 'northstar' && secret);

    /* 눈송이 — 모든 등급 */
    var snowCols = ['#FFFFFF','#FFF3E2','#E8F0FF'];
    for(i=0;i<(secret?22:13);i++){
      particles.push({ shape:'snow', x:cx + rnd(-24,24), y:cy + rnd(-10,10),
        vx:rnd(-95,95), vy:rnd(-215,-60), life:rnd(.9,1.8), max:1.8,
        r:rnd(3,6), col:snowCols[i%snowCols.length], rot:rnd(0,6), spin:rnd(-5,5), g:0.30 });
    }
    /* 금빛·빨강 스파크 */
    for(i=0;i<(secret?16:9);i++){
      particles.push({ shape:'star', x:cx + rnd(-22,22), y:cy + rnd(-8,8),
        vx:rnd(-110,110), vy:rnd(-240,-70), life:rnd(.7,1.5), max:1.5,
        r:rnd(2,4.6), col:['#FFD86B','#E8505A','#FFF3E2'][i%3], rot:rnd(0,6), spin:rnd(-6,6), g:0.45 });
    }
    /* 레어 이상 — 금빛 고리 */
    if(def && (secret || def.grade === 'hard')){
      particles.push({ shape:'ring', x:cx, y:cy, vx:0, vy:0, life:1.1, max:1.1,
        r:22, col:'#D9A94A', rot:0, spin:0, g:0 });
    }
    /* 시크릿 — 북극성처럼 크게 터지는 별과 리본 조각 */
    if(north){
      for(i=0;i<14;i++){
        particles.push({ shape:'star', x:cx + rnd(-44,44), y:cy + rnd(-22,8),
          vx:rnd(-150,150), vy:rnd(-260,-80), life:rnd(1.1,2.1), max:2.1,
          r:rnd(3.4,6.4), col:['#FFE9A8','#FFFFFF','#FFD86B'][i%3], rot:rnd(0,6), spin:rnd(-4,4), g:0.34 });
      }
      for(i=0;i<10;i++){
        particles.push({ shape:'ribbon', x:cx + rnd(-34,34), y:cy + rnd(-14,6),
          vx:rnd(-120,120), vy:rnd(-220,-60), life:rnd(1.0,1.9), max:1.9,
          r:rnd(4,7), col:i%2 ? '#C8323C' : '#2F6B47', rot:rnd(0,6), spin:rnd(-7,7), g:0.4 });
      }
      particles.push({ shape:'ring', x:cx, y:cy, vx:0, vy:0, life:1.6, max:1.6,
        r:34, col:'#FFF3E2', rot:0, spin:0, g:0 });
    }
  }

  /* 꿈나라 획득 연출 — 일반은 작은 별빛, 레어는 초승달+별가루,
     은하수 꿈의 요정은 보라·분홍 별빛 은하수, 드림캐쳐 부엉이는 파스텔 깃털+금빛 별가루 */
  function dreamlandWinFx(def, sk){
    var g = world.geo;
    var cx = (g.chute.x0 + g.chute.x1)/2, cy = g.chute.yTop + 12;
    var i, secret = def && def.grade === 'secret';
    var owl = def && def.id === 'dreamcatcher_owl';
    var fairy = def && def.id === 'milkyway_dream_fairy';

    var starCols = ['#FFF8EF','#FFE5A0','#DCD4F5','#F4ECFF'];
    for(i=0;i<(secret?26:14);i++){
      particles.push({ shape:'star', x:cx + rnd(-24,24), y:cy + rnd(-10,10),
        vx:rnd(-80,80), vy:rnd(-200,-60), life:rnd(.8,1.6), max:1.6,
        r:rnd(2.2,5), col:starCols[i%starCols.length], rot:rnd(0,6), spin:rnd(-4,4), g:0.32 });
    }
    /* 레어 이상 — 초승달 조각 */
    if(def && (secret || def.grade === 'hard')){
      for(i=0;i<(secret?10:5);i++){
        particles.push({ shape:'moon', x:cx + rnd(-30,30), y:cy + rnd(-14,6),
          vx:rnd(-70,70), vy:rnd(-190,-50), life:rnd(1.0,1.8), max:1.8,
          r:rnd(4,7), col:i%3 ? '#FFE5A0' : '#C4D9F5', rot:rnd(0,6), spin:rnd(-3,3), g:0.24 });
      }
    }
    if(fairy){
      var gal = ['#B8A5E8','#F2A0C8','#C4D9F5','#FFF0FA','#FFE5A0'];
      for(i=0;i<30;i++){
        var a = rnd(0,6.2832), sp = rnd(30,120);
        particles.push({ shape:'star', x:cx + Math.cos(a)*10, y:cy + Math.sin(a)*8,
          vx:Math.cos(a)*sp, vy:Math.sin(a)*sp*0.7 - 110, life:rnd(1.2,2.2), max:2.2,
          r:rnd(1.8,4.4), col:gal[i%gal.length], rot:rnd(0,6), spin:rnd(-2,2), g:0.12 });
      }
    }
    if(owl){
      var feath = ['#F2B8D8','#C4D9F5','#DCD4F5','#FFE5A0','#FFF8EF'];
      for(i=0;i<18;i++){
        particles.push({ shape:'feather', x:cx + rnd(-34,34), y:cy + rnd(-12,6),
          vx:rnd(-60,60), vy:rnd(-160,-40), life:rnd(1.2,2.1), max:2.1,
          r:rnd(4,7), col:feath[i%feath.length], rot:rnd(0,6), spin:rnd(-2.5,2.5), g:0.18 });
      }
    }
  }

  /* 마법학교 획득 연출 — 노멀·보통은 금빛·보랏빛 입자, 레어는 회전 마법진+보석,
     크리스탈 드래곤은 수정 결정+자수정 마법진+보랏빛 오로라, 피닉스는 황금·코랄 불꽃 날개 */
  function magicWinFx(def, sk){
    var g = world.geo;
    var cx = (g.chute.x0 + g.chute.x1)/2, cy = g.chute.yTop + 12;
    var i, secret = def && def.grade === 'secret';
    var dragon = def && def.id === 'ancient_crystal_dragon';
    var phoenix = def && def.id === 'guardian_phoenix';

    var cols = ['#DFC080','#A58AD8','#FFF0CC','#65C9A5'];
    for(i=0;i<(secret?24:13);i++){
      particles.push({ shape:'star', x:cx + rnd(-22,22), y:cy + rnd(-10,10),
        vx:rnd(-90,90), vy:rnd(-210,-60), life:rnd(.7,1.5), max:1.5,
        r:rnd(2.2,5), col:cols[i%cols.length], rot:rnd(0,6), spin:rnd(-5,5), g:0.4 });
    }
    /* 레어 이상 — 금빛 마법진이 퍼져 나간다 */
    if(def && (secret || def.grade === 'hard')){
      particles.push({ shape:'ring', x:cx, y:cy, vx:0, vy:0, life:1.1, max:1.1,
        r:26, col:'#DFC080', rot:0, spin:0, g:0 });
      particles.push({ shape:'ring', x:cx, y:cy, vx:0, vy:0, life:1.5, max:1.5,
        r:16, col:'#A58AD8', rot:0, spin:0, g:0 });
      for(i=0;i<8;i++){
        particles.push({ shape:'crystal', x:cx + rnd(-26,26), y:cy + rnd(-8,8),
          vx:rnd(-100,100), vy:rnd(-190,-60), life:rnd(.9,1.6), max:1.6,
          r:rnd(3,5.6), col:i%2 ? '#D8BCFF' : '#8FE0D0', rot:rnd(0,6), spin:rnd(-6,6), g:0.5 });
      }
    }
    if(dragon){
      for(i=0;i<16;i++){
        particles.push({ shape:'crystal', x:cx + rnd(-40,40), y:cy + rnd(-16,8),
          vx:rnd(-130,130), vy:rnd(-240,-80), life:rnd(1.1,2.0), max:2.0,
          r:rnd(3.4,6.4), col:['#D8BCFF','#A58AD8','#8FE0D0','#F0E8FF'][i%4],
          rot:rnd(0,6), spin:rnd(-8,8), g:0.42 });
      }
      for(i=0;i<3;i++){
        particles.push({ shape:'ring', x:cx, y:cy, vx:0, vy:0, life:1.4 + i*0.25, max:1.4 + i*0.25,
          r:20 + i*10, col:i ? '#A58AD8' : '#DFC080', rot:0, spin:0, g:0 });
      }
    }
    if(phoenix){
      for(i=0;i<26;i++){
        var dir = i%2 ? 1 : -1;
        particles.push({ shape:'feather', x:cx + rnd(-30,30), y:cy + rnd(-10,8),
          vx:dir*rnd(30,150), vy:rnd(-230,-70), life:rnd(1.2,2.1), max:2.1,
          r:rnd(4,7.5), col:['#FFD86B','#FFE9A8','#F08A9A','#FFF0CC'][i%4],
          rot:rnd(0,6), spin:dir*rnd(2,5), g:0.26 });
      }
    }
  }

  /* 디저트 왕국 획득 연출 — 설탕 별·스프링클, 시크릿은 금빛 반짝임+딸기 꽃잎 */
  function dessertWinFx(def, sk){
    var g = world.geo;
    var cx = (g.chute.x0 + g.chute.x1)/2, cy = g.chute.yTop + 12;
    var p = (sk && sk.palette) || {};
    var royal = !!(sk.fx && sk.fx.secret === 'royal' && def && def.grade === 'secret');
    var i;
    var starCols = royal ? ['#FFE9A8','#FFD86B','#FFF6D8'] : ['#FFF3DC','#FFFFFF','#FFE2A1'];
    for(i=0;i<(royal?24:14);i++){
      particles.push({ shape:'star', x:cx + rnd(-22,22), y:cy + rnd(-10,10),
        vx:rnd(-100,100), vy:rnd(-240,-70), life:rnd(.6,1.3), max:1.3,
        r:rnd(2.6,6), col:starCols[i%starCols.length], rot:rnd(0,6), spin:rnd(-5,5), g:0.55 });
    }
    var spCols = [p.main||'#F5A9C4', p.point||'#E86A85', p.butter||'#FFE2A1', '#BFF0D0', '#CBB8F5'];
    for(i=0;i<(royal?16:10);i++){
      particles.push({ shape:'sprinkle', x:cx + rnd(-26,26), y:cy + rnd(-8,8),
        vx:rnd(-130,130), vy:rnd(-260,-90), life:rnd(.7,1.4), max:1.4,
        r:rnd(4,7), col:spCols[i%spCols.length], rot:rnd(0,6), spin:rnd(-9,9), g:0.8 });
    }
    if(royal){
      for(i=0;i<14;i++){
        particles.push({ shape:'petal', x:cx + rnd(-40,40), y:cy + rnd(-20,6),
          vx:rnd(-150,150), vy:rnd(-220,-60), life:rnd(1.0,1.9), max:1.9,
          r:rnd(3.4,6.2), col:i%3 ? '#F7A7BE' : '#E8506E', rot:rnd(0,6), spin:rnd(-6,6), g:0.4 });
      }
      for(i=0;i<10;i++){
        particles.push({ shape:'star', x:cx + rnd(-50,50), y:cy + rnd(-30,10),
          vx:rnd(-60,60), vy:rnd(-140,-30), life:rnd(1.2,2.0), max:2.0,
          r:rnd(2,4), col:'#FFE9A8', rot:rnd(0,6), spin:rnd(-3,3), g:0.25 });
      }
    }
  }

  /* ---------- 파티클 ---------- */
  function dust(x, y, n){
    for(var i=0;i<n;i++){
      particles.push({ x:x, y:y, vx:rnd(-60,60), vy:rnd(-90,10), life:rnd(0.25,0.55),
                       max:0.55, r:rnd(2,5), col:'rgba(255,240,255,.7)', rot:0, spin:0 });
    }
  }
  function burst(x, y, n, cols, scale){
    for(var i=0;i<n;i++){
      var a = rnd(0, Math.PI*2), sp = rnd(80, 220)*scale;
      particles.push({ x:x, y:y, vx:Math.cos(a)*sp, vy:Math.sin(a)*sp - 60, life:rnd(0.5,1.1),
                       max:1.1, r:rnd(2,5), col:cols[i % cols.length], rot:rnd(0,6), spin:rnd(-8,8) });
    }
  }
  function confetti(){
    var g = world.geo;
    for(var i=0;i<70;i++){
      particles.push({ x:rnd(g.W*0.15,g.W*0.85), y:rnd(-40, g.H*0.25),
                       vx:rnd(-50,50), vy:rnd(40,160), life:rnd(1.6,2.6), max:2.6,
                       r:rnd(3,6), col:['#ff5fa2','#ffd23f','#3fe6ff','#a273ff','#5df0a8'][i%5],
                       rot:rnd(0,6), spin:rnd(-6,6) });
    }
  }

  /* =========================================================
     게임 루프
     ========================================================= */
  function update(dt){
    var g = world.geo;

    for(var s2=0;s2<PH.PHYS.SUB;s2++) world.physStep(dt/PH.PHYS.SUB);
    var won = world.collectChute();
    if(won.length){
      SND.play('chute');
      winDolls(won, 'roll');
    }

    /* 집게 이동 (idle) */
    var moving = false;
    if(phase === 'idle'){
      var dir = 0;
      if(keys.left) dir -= 1;
      if(keys.right) dir += 1;
      if(dir !== 0){
        claw.x += dir * g.W * 0.60 * dt;
        claw.tx = null; moving = true;
        claw.speed = dir * g.W * 0.60;
        claw.tickT = (claw.tickT || 0) - dt;
      } else if(claw.tx !== null){
        var tdx = claw.tx - claw.x;
        var step = g.W * 1.2 * dt;
        if(Math.abs(tdx) <= step){ claw.x = claw.tx; claw.tx = null; }
        else { claw.x += (tdx > 0 ? step : -step); moving = true; }
        claw.speed = (tdx > 0 ? step : -step)/dt;
      } else {
        claw.speed = 0;
      }
      limitClawX();
      claw.y = lerp(claw.y, g.railY + g.baseR*0.85, 1-Math.pow(0.002, dt));
      claw.open = lerp(claw.open, 1, 1-Math.pow(0.01, dt));
    } else {
      claw.speed = lerp(claw.speed || 0, 0, 1-Math.pow(0.02, dt));
    }

    /* 흔들림 */
    var holding = claw.hold ? 1 : 0;
    var targetAmp = (moving ? 0.05 : 0.010) + holding*0.026;
    if(phase === 'carry' || phase === 'lift') targetAmp += 0.010;
    if(S.buff && S.buff.left > 0 && S.buff.id === 'water') targetAmp *= 0.55;
    claw.amp = lerp(claw.amp, targetAmp, 1-Math.pow(0.05, dt));
    claw.ax = clamp((claw.speed - claw.prevSpeed)/Math.max(0.008, dt), -2600, 2600);
    claw.prevSpeed = claw.speed;
    claw.sway = Math.sin(T*2.7)*claw.amp;

    /* 잡은 인형의 기울기·힘 빠짐 */
    if(claw.hold){
      var h = claw.hold, def = h.b.def;
      var leanX = (h.dx - h.cogX)/h.r;
      var eqAngle = Math.atan2(-leanX, 0.55);
      var inst = Math.max(0, -(def.cog ? def.cog.y : 0));
      var looseness = (0.95 + 1.15*(1.25 - def.grip)) * (1 + inst*0.90);
      var tiltTarget = clamp(eqAngle*looseness*h.carryLoad, -1.15, 1.15);
      var stiff = 19 * clamp(1 - inst*2.0, 0.30, 1) * (0.72 + def.grip*0.42);
      h.tiltVel += ((tiltTarget - h.tilt)*stiff - h.tiltVel*3.4 - claw.ax*0.0035*h.carryLoad) * dt;
      h.tilt += h.tiltVel * dt;
      if(Math.abs(h.tilt) > 1.4){ h.tilt = Math.sign(h.tilt)*1.4; h.tiltVel *= -0.45; }

      var load = Math.abs(h.tilt)*1.15 + Math.max(0, def.weight-1)*0.50 + Math.abs(def.cog ? def.cog.x : 0)*0.55;
      if(load > 0.34) h.stress += Math.max(0, load-0.34) * (1.75 - def.grip) * 2.3 * h.carryLoad * dt / (h.distFactor || 1);
      else if(Math.abs(h.tilt) < 0.16) h.stress -= 0.40*dt;
      h.stress = clamp(h.stress, 0, 2.5);

      if(phase === 'lift'){
        if(h.stress > PH.CLUTCH.stressHold) h.stress = PH.CLUTCH.stressHold;
        if(Math.abs(h.tilt) > 1.34){ h.tilt = Math.sign(h.tilt)*1.34; h.tiltVel *= -0.4; }
      }
      if(phase === 'carry' && h.willSlip){
        var wf = clamp((h.carryProg || 0)/Math.max(0.2, h.slipAt), 0, 1);
        h.tiltVel += Math.sin(T*13 + (h.seed || 0)) * 3.6 * wf * wf * dt;
      }
    }

    /* 단계 진행 */
    if(phase !== 'descend' && motorOn){ SND.motor(false); motorOn = false; }   /* 모터는 내려가는 동안만 */
    var speed = g.H * 1.05;
    if(phase === 'descend'){
      var cc = world.findContact(claw.x);
      if(cc){
        var stop = clamp(cc.top + cc.b.r*0.20 - g.prongLen*0.82, g.railY + g.baseR*0.9, g.maxDropY);
        if(stop < claw.targetY) claw.targetY = stop;
      }
      claw.y += speed*dt;
      if(claw.y >= claw.targetY){ claw.y = claw.targetY; phase = 'close'; claw.closeT = 0; }
    } else if(phase === 'close'){
      claw.closeT += dt;
      claw.open = clamp(1 - claw.closeT/0.30, 0, 1);
      if(claw.open <= 0){
        resolveGrab();
        if(phase === 'close'){ phase = 'lift'; if(claw.hold) claw.hold.startY = claw.y; }
      }
    } else if(phase === 'lift'){
      claw.y -= speed*0.90*dt;
      if(claw.y <= g.railY + g.baseR*0.85){
        claw.y = g.railY + g.baseR*0.85;
        phase = 'carry';
        carryTapCount = 0; carryTapAt = 0;
        if(claw.hold){ claw.hold.carryFrom = claw.x; claw.hold.carryProg = 0; }
        document.getElementById('cabHint').innerHTML = '출구로 이동 중 · <b>한 번 더</b> 탭하면 정지';
      }
    } else if(phase === 'carry'){
      var cx = (g.chute.x0 + g.chute.x1)/2 + g.baseR*0.15;
      var cdx = cx - claw.x;
      var want = clamp(cdx*3.6, -g.W*0.85, g.W*0.85);
      claw.vx = lerp(claw.vx, want, 1-Math.pow(0.0025, dt));
      claw.x += claw.vx*dt;
      claw.speed = claw.vx;

      var hc = claw.hold;
      if(hc && !hc.guaranteed){
        var from = (hc.carryFrom === undefined) ? claw.x : hc.carryFrom;
        var span = Math.max(1, from - cx);
        var prog = clamp((from - claw.x)/span, 0, 1);
        hc.carryProg = prog;
        var give = false;
        if(hc.willSlip && prog >= hc.slipAt) give = true;
        if(!give && hc.stress >= 0.78 && prog >= 0.48) give = true;
        if(!give && hc.stress >= 1.15 && prog >= 0.32) give = true;
        if(!give && Math.abs(hc.tilt) > 1.30 && hc.stress >= 0.70 && prog >= 0.30) give = true;
        if(give) releaseHold('slip');
      }
      if(Math.abs(cdx) < 2.5){
        claw.x = cx; claw.vx = 0; claw.speed = 0;
        phase = 'lower'; claw.releaseT = 0;
      }
    } else if(phase === 'lower'){
      claw.y += speed*0.8*dt;
      if(claw.y >= g.chute.yTop + 4){ claw.y = g.chute.yTop + 4; phase = 'release'; claw.releaseT = 0; }
    } else if(phase === 'release'){
      claw.releaseT += dt;
      claw.open = clamp(claw.releaseT/0.28, 0, 1);
      if(claw.open > 0.42 && claw.hold){
        releaseHold('win');
        phase = 'idle';
        claw.open = 1;
        updateHud();
      } else if(claw.open >= 1 && !claw.hold){
        phase = 'idle';
        finishAttempt(false);
      }
    }

    /* 파티클 */
    for(var p=particles.length-1;p>=0;p--){
      var pt = particles[p];
      pt.life -= dt;
      pt.vy += 420*dt*(pt.g === undefined ? 1 : pt.g);
      pt.x += pt.vx*dt; pt.y += pt.vy*dt;
      pt.rot += (pt.spin||0)*dt;
      if(pt.life <= 0) particles.splice(p,1);
    }
    /* 통으로 떨어지는 인형 */
    for(var k=world.dropping.length-1;k>=0;k--){
      var dd = world.dropping[k];
      dd.vy += 1700*dt; dd.y += dd.vy*dt; dd.rot += dd.spin*dt;
      dd.x = lerp(dd.x, (g.chute.x0 + g.chute.x1)/2, 1-Math.pow(0.01,dt));
      if(dd.y > g.chute.yTop + 18){
        burst((g.chute.x0+g.chute.x1)/2, g.chute.yTop+8, 8, ['#ffd23f','#ff5fa2','#46e0ff','#ffffff'], 0.8);
        world.dropping.splice(k,1);
      }
    }
  }

  /* =========================================================
     그리기
     ========================================================= */
  var SCENE = {
    dark: {
      sky:['#2b1a4f','#1a1030','#0d0718'], glow1:'rgba(255,95,162,.20)', glow2:'rgba(63,230,255,.12)',
      star:'#ffe9ff', floor1:'#3a2056', floor2:'#1c0d2c', floorLine:'rgba(255,150,200,.16)',
      chute1:'#3a2459', chute2:'#120822', chuteGloss:'rgba(255,255,255,.12)',
      glass:'rgba(170,220,255,.10)', glassEdge:'rgba(210,240,255,.30)', glassTop:'rgba(230,250,255,.55)',
      rail1:'#d9c8f0', rail2:'#6a4a8a', railShine:'rgba(255,255,255,.4)',
      cord:'rgba(220,230,255,.55)', claw1:'#f2e9ff', claw2:'#b8a4d8', claw3:'#7a5a9a',
      text:'rgba(255,235,255,.72)', sub:'rgba(200,180,255,.55)', vignette:'rgba(6,2,14,.5)',
      drop:'rgba(120,235,255,.65)'
    },
    light: {
      sky:['#ffeaf7','#e6f2ff','#f6e9ff'], glow1:'rgba(255,150,205,.45)', glow2:'rgba(130,210,255,.35)',
      star:'#ff8fc8', floor1:'#ffc6e4', floor2:'#d9a6dd', floorLine:'rgba(200,90,160,.30)',
      chute1:'#ff8ec8', chute2:'#a864c8', chuteGloss:'rgba(255,255,255,.55)',
      glass:'rgba(255,255,255,.45)', glassEdge:'rgba(168,110,196,.55)', glassTop:'rgba(255,255,255,.95)',
      rail1:'#ffffff', rail2:'#d6b4ec', rail3:'#b48ed0', railShine:'rgba(255,255,255,.9)',
      cord:'rgba(120,80,150,.45)', claw1:'#ffffff', claw2:'#d8c4f0', claw3:'#9a74c0',
      text:'rgba(90,40,110,.85)', sub:'rgba(120,80,150,.6)', vignette:'rgba(140,60,160,.10)',
      drop:'rgba(150,50,150,.72)'
    }
  };

  function currentTheme(){ return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }

  /* 기계 스킨이 있으면 그 스킨의 장면을, 없으면 기본 장면을 쓴다 */
  function sceneOf(m){
    var sk = skinOf(m || machineById(S.machine));
    var t = currentTheme();
    return (sk && sk.scene && sk.scene[t]) || SCENE[t];
  }

  /* 안쪽 벽의 은은한 장식 — 인형보다 채도를 낮게, 테마별로 다른 결을 그린다 */
  function drawSkinBack(th, g){
    var sk = currentSkin();
    if(!sk || !sk.decor) return;
    var d = sk.decor;
    var p = sk.palette || {};

    /* 꿈나라 — 은은한 초승달과 별자리 */
    if(d.moonGlow){
      var mx = g.W*0.80, my = g.railY + (g.floorY - g.railY)*0.20, mr = Math.min(g.W, g.H)*0.11;
      ctx.save();
      ctx.globalAlpha = (currentTheme() === 'light') ? 0.20 : 0.34;
      ctx.fillStyle = p.point || '#FFE5A0';
      ctx.beginPath();
      ctx.arc(mx, my, mr, Math.PI*0.42, Math.PI*1.58, false);
      ctx.arc(mx + mr*0.34, my - mr*0.06, mr*1.02, Math.PI*1.58, Math.PI*0.42, true);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = 0.10;
      ctx.strokeStyle = p.sub || '#C4D9F5'; ctx.lineWidth = 1;
      var sx = g.W*0.16, sy = g.railY + (g.floorY - g.railY)*0.42;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx+18, sy-12); ctx.lineTo(sx+36, sy-4); ctx.lineTo(sx+54, sy-18); ctx.stroke();
      [0,18,36,54].forEach(function(o, i){
        ctx.beginPath(); ctx.arc(sx+o, sy+[0,-12,-4,-18][i], 1.6, 0, 6.2832); ctx.fillStyle = p.point || '#FFE5A0'; ctx.fill();
      });
      ctx.restore();
    }
    /* 마법학교 — 아치형 창문 */
    if(d.archWindow){
      ctx.save();
      ctx.globalAlpha = 0.15;
      var ah = (g.floorY - g.railY)*0.44, aw = Math.max(22, g.W*0.15);
      for(var a=0;a<3;a++){
        var ax = g.W*(0.18 + a*0.32) - aw*0.0, ay = g.railY + (g.floorY - g.railY)*0.12;
        ctx.beginPath();
        ctx.moveTo(ax - aw/2, ay + ah);
        ctx.lineTo(ax - aw/2, ay + ah*0.42);
        ctx.quadraticCurveTo(ax, ay - ah*0.14, ax + aw/2, ay + ah*0.42);
        ctx.lineTo(ax + aw/2, ay + ah);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,240,204,.10)'; ctx.fill();
        ctx.strokeStyle = p.point || '#DFC080'; ctx.lineWidth = 1.2; ctx.stroke();
      }
      ctx.restore();
    }
    /* 마법학교 — 흐릿한 도서관 실루엣 (넓은 책 묶음 몇 개만, 아주 옅게) */
    if(d.library){
      ctx.save();
      var light = currentTheme() === 'light';
      var top2 = g.railY + (g.floorY - g.railY)*0.34, bot2 = g.floorY - g.baseR*1.5;
      var shelfH = Math.max(28, (bot2 - top2) / 2);
      for(var s=0;s<2;s++){
        var y2 = top2 + s*shelfH + shelfH*0.62;
        ctx.globalAlpha = light ? 0.032 : 0.06;
        ctx.fillStyle = light ? '#594080' : '#0e0818';
        var bx2 = g.W*0.02;
        while(bx2 < g.W*0.98){
          var bw = 40 + ((bx2*5) % 52);
          ctx.fillRect(bx2, y2 - shelfH*0.40, bw, shelfH*0.36);
          bx2 += bw + 22 + ((bx2*3) % 40);
        }
        ctx.globalAlpha = light ? 0.035 : 0.06;
        ctx.fillRect(0, y2, g.W, 2);
      }
      ctx.restore();
    }
    /* 디저트 — 안쪽 벽 스프링클 */
    if(d.sprinkles){
      var top = g.railY + g.baseR*0.4, bot = g.floorY - g.baseR*1.2;
      var cols = [p.point || '#E86A85', p.butter || '#FFE2A1', p.cream || '#FFF3DC'];
      ctx.save();
      for(var i=0;i<30;i++){
        var sx2 = ((i*137 + 41) % 991) / 991 * g.W;
        var sy2 = top + ((i*233 + 17) % 977) / 977 * (bot - top);
        ctx.globalAlpha = 0.10 + 0.05*Math.sin(T*0.9 + i*1.7);
        var col = cols[i % cols.length];
        ctx.fillStyle = col;
        if(i % 5 === 0){
          star(ctx, sx2, sy2, 3.2, col, (i*0.4) % 3.14);
        } else {
          ctx.save(); ctx.translate(sx2, sy2); ctx.rotate((i * 0.7) % 3.14);
          ctx.fillRect(-2.4, -0.9, 4.8, 1.8);
          ctx.restore();
        }
      }
      ctx.restore();
    }
    /* 크리스마스 — 안쪽 벽에 흐릿한 눈송이 */
    if(d.snowGlass){
      var lightS = currentTheme() === 'light';
      var topS = g.railY + g.baseR*0.60, botS = g.floorY - g.baseR*1.30;
      ctx.save();
      ctx.lineCap = 'round';
      for(var q=0;q<15;q++){
        var fx2 = ((q*317 + 53) % 997)/997 * g.W;
        var fy2 = topS + ((q*211 + 31) % 983)/983 * (botS - topS);
        var fr = 3.4 + ((q*7) % 5)*0.9;
        ctx.globalAlpha = (lightS ? 0.26 : 0.20) * (0.75 + 0.25*Math.sin(T*0.7 + q*1.3));
        snowflakePath(ctx, fx2, fy2, fr);
        ctx.strokeStyle = lightS ? '#E0A08C' : '#FFE9C0';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* 눈송이 한 송이 — 여섯 갈래와 짧은 가지 */
  function snowflakePath(c, x, y, r){
    c.beginPath();
    for(var i=0;i<6;i++){
      var a = i*Math.PI/3 + 0.26;
      var dx = Math.cos(a), dy = Math.sin(a);
      c.moveTo(x, y);
      c.lineTo(x + dx*r, y + dy*r);
      var bx = x + dx*r*0.62, by = y + dy*r*0.62;
      var px = -dy, py = dx;
      c.moveTo(bx - px*r*0.24, by - py*r*0.24);
      c.lineTo(bx + px*r*0.24, by + py*r*0.24);
    }
  }

  /* 크리스마스 — 공방 안을 천천히 흩날리는 눈 */
  function drawSnowFall(th, g){
    var top = g.railY + 4, bot = g.floorY + 6, span = bot - top;
    ctx.save();
    for(var i=0;i<26;i++){
      var sp = 0.35 + ((i*37) % 11)/22;
      var yy = top + ((T*sp*26 + i*67) % span);
      var xx = (((i*149) % 1000)/1000*g.W + Math.sin(T*0.55 + i*1.7)*10) % g.W;
      if(xx < 0) xx += g.W;
      var rr = 1.2 + ((i*13) % 5)*0.42;
      ctx.globalAlpha = 0.30 + 0.30*Math.sin(T*1.1 + i*0.9);
      ctx.fillStyle = '#FFFDF6';
      ctx.beginPath(); ctx.arc(xx, yy, rr, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }

  /* 바닥 — 테마별 결 */
  function drawSkinFloor(th, g){
    var sk = currentSkin();
    if(!sk || !sk.decor) return;
    var d = sk.decor;
    var p = sk.palette || {};
    var fy = g.floorY, step = Math.max(9, g.baseR*0.62);

    /* 크리스마스 — 바닥 아래쪽에 깔린 눈밭 */
    if(d.snowCap){
      ctx.save();
      ctx.globalAlpha = (currentTheme() === 'light') ? 0.60 : 0.34;
      ctx.fillStyle = '#FFFFFF';
      var snowY = fy + (g.H - fy)*0.72;
      var sr = Math.max(10, g.baseR*0.52);
      ctx.fillRect(0, snowY, g.W, g.H - snowY);
      for(var sx4 = -sr; sx4 < g.W + sr; sx4 += sr*1.35){
        ctx.beginPath(); ctx.arc(sx4, snowY, sr, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha *= 0.55;
      for(var sx5 = -sr; sx5 < g.W + sr; sx5 += sr*1.9){
        ctx.beginPath(); ctx.arc(sx5 + sr*0.6, snowY + sr*1.1, sr*0.8, 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    }

    /* 꿈나라 — 발치에 깔린 뭉게구름 */
    if(d.cloudFloor){
      ctx.save();
      ctx.globalAlpha = (currentTheme() === 'light') ? 0.42 : 0.20;
      ctx.fillStyle = p.cream || '#FFF8EF';
      var rr = Math.max(9, g.baseR*0.42);
      for(var i=0;i<Math.ceil(g.W/(rr*1.5))+1;i++){
        var cx2 = i*rr*1.5 - rr*0.4, cy2 = fy + rr*0.55 + Math.sin(i*1.7)*2;
        ctx.beginPath(); ctx.arc(cx2, cy2, rr, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.arc(cx2 + rr*0.7, cy2 + rr*0.25, rr*0.72, 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    }
    /* 마법학교 — 은은한 금빛 마법진 */
    if(d.magicCircle){
      ctx.save();
      var ccx = g.W*0.5, ccy = g.floorY + (g.H - g.floorY)*0.42;
      var cr = Math.min(g.W*0.30, (g.H - g.floorY)*1.25);
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = p.point || '#DFC080';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(ccx, ccy, cr, cr*0.34, 0, 0, 6.2832); ctx.stroke();
      ctx.globalAlpha = 0.13;
      ctx.beginPath(); ctx.ellipse(ccx, ccy, cr*0.66, cr*0.22, 0, 0, 6.2832); ctx.stroke();
      for(var k=0;k<8;k++){
        var a2 = k/8*6.2832 + T*0.05;
        ctx.globalAlpha = 0.20;
        ctx.beginPath();
        ctx.moveTo(ccx + Math.cos(a2)*cr, ccy + Math.sin(a2)*cr*0.34);
        ctx.lineTo(ccx + Math.cos(a2+3.1416)*cr, ccy + Math.sin(a2+3.1416)*cr*0.34);
        ctx.stroke();
      }
      ctx.restore();
    }
    /* 디저트 — 딸기 웨이퍼 결 */
    if(d.wafer){
      ctx.save();
      ctx.globalAlpha = 0.13;
      ctx.strokeStyle = p.point || '#E86A85';
      ctx.lineWidth = 1.2;
      for(var x=0; x<g.W+step; x+=step){
        ctx.beginPath(); ctx.moveTo(x, fy); ctx.lineTo(x + step*0.42, g.H); ctx.stroke();
      }
      for(var y=fy + step*0.5; y<g.H; y+=step*0.55){
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(g.W, y); ctx.stroke();
      }
      ctx.globalAlpha = 0.20;
      for(var i2=0;i2<10;i2++){
        var sx3 = (i2*173 % 97)/97*g.W, sy3 = fy + 10 + (i2*67 % 89)/89*(g.H - fy - 12);
        ctx.fillStyle = p.butter || '#FFE2A1';
        ctx.beginPath(); ctx.arc(sx3, sy3, 1.6, 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawSecretAura(c, b){
    var radius = b.r*1.55;
    var phase = evReduced ? 0 : performance.now()*0.0016;
    c.save();
    c.translate(b.x, b.y);
    var halo = c.createRadialGradient(0,0,b.r*0.45,0,0,radius);
    halo.addColorStop(0,'rgba(255,229,135,.54)');
    halo.addColorStop(.65,'rgba(255,202,98,.35)');
    halo.addColorStop(1,'rgba(210,173,254,0)');
    c.fillStyle = halo;
    c.fillRect(-radius,-radius,2*radius,2*radius);
    for(var i=0;i<4;i++){
      var angle = i*1.57 + .4;
      var x = Math.cos(angle)*radius*.78, y = Math.sin(angle)*radius*.78;
      var size = b.r*(.10+.045*Math.sin(phase*2+i));
      c.fillStyle = i%2 ? '#ffe2a2' : '#fff5df';
      c.beginPath();
      c.moveTo(x,y-size*1.5); c.lineTo(x+size*.32,y-size*.3); c.lineTo(x+size,y);
      c.lineTo(x+size*.32,y+size*.3); c.lineTo(x,y+size*1.5);
      c.lineTo(x-size*.32,y+size*.3); c.lineTo(x-size,y); c.lineTo(x-size*.32,y-size*.3);
      c.closePath(); c.fill();
    }
    c.restore();
  }

  function drawScene(){
    var g = world.geo, W = g.W, H = g.H;
    var th = sceneOf();
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,W,H);

    /* 배경 */
    var bg = ctx.createLinearGradient(0,0,0,H);
    bg.addColorStop(0, th.sky[0]); bg.addColorStop(0.55, th.sky[1]); bg.addColorStop(1, th.sky[2]);
    ctx.fillStyle = bg; ctx.fillRect(0,0,W,H);
    var gl = ctx.createRadialGradient(W*0.5,-H*0.1,10, W*0.5,H*0.4,W*0.9);
    gl.addColorStop(0, th.glow1); gl.addColorStop(0.5, th.glow2); gl.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle = gl; ctx.fillRect(0,0,W,H);

    /* 별 · 반짝이 */
    for(var i=0;i<stars.length;i++){
      var s = stars[i];
      var a = s.a * (0.55 + 0.45*Math.sin(T*1.6 + s.p));
      ctx.globalAlpha = a;
      ctx.fillStyle = th.star;
      ctx.beginPath(); ctx.arc(s.x*W, s.y*H, s.s, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 기계 스킨 — 안쪽 벽의 은은한 패턴 */
    drawSkinBack(th, g);
    /* 크리스마스 — 흩날리는 눈 */
    var skSnow = currentSkin();
    if(skSnow && skSnow.decor && skSnow.decor.snowFall) drawSnowFall(th, g);

    /* 유리 반사 */
    ctx.save(); ctx.globalAlpha = 0.10; ctx.strokeStyle = '#fff'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(W*0.06, H*0.06); ctx.lineTo(W*0.30, H*0.5); ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(W*0.14, H*0.04); ctx.lineTo(W*0.34, H*0.34); ctx.stroke();
    ctx.restore();

    /* 바닥 */
    var fy = g.floorY;
    var fg = ctx.createLinearGradient(0, fy - 8, 0, H);
    fg.addColorStop(0, th.floor1); fg.addColorStop(1, th.floor2);
    ctx.fillStyle = fg; ctx.fillRect(0, fy - 8, W, H - fy + 8);
    ctx.strokeStyle = th.floorLine; ctx.lineWidth = 1;
    for(var L=1;L<5;L++){
      var ly = fy + (H-fy)*(L/5);
      ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(W, ly); ctx.stroke();
    }
    ctx.save(); ctx.globalAlpha = 0.30;
    for(var sp=0; sp<26; sp++){
      var sx = (sp*97 % 1000)/1000*W, sy = fy + 6 + (sp*53 % 100)/100*(H-fy-8);
      ctx.fillStyle = th.star; ctx.fillRect(sx, sy, 1.4, 1.4);
    }
    ctx.restore();

    /* 기계 스킨 — 딸기 웨이퍼 바닥 */
    drawSkinFloor(th, g);

    /* 출구통 */
    var ch = g.chute;
    ctx.save();
    ctx.beginPath();
    roundRectPath(ctx, ch.x0, ch.yTop, ch.x1-ch.x0, ch.yBot-ch.yTop, 10);
    var cg = ctx.createLinearGradient(0, ch.yTop, 0, ch.yBot);
    cg.addColorStop(0, th.chute1); cg.addColorStop(1, th.chute2);
    ctx.fillStyle = cg; ctx.fill();
    ctx.clip();
    ctx.globalAlpha = 0.55; ctx.fillStyle = th.chuteGloss;
    ctx.beginPath(); ctx.ellipse(ch.x0 + 6, ch.yTop + 18, 10, 24, 0.3, 0, 6.2832); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
    /* 통 입구 배지 테두리 — 스킨이 있으면 바닐라 크림 테두리 한 줄 */
    ctx.save();
    ctx.strokeStyle = th.glassEdge; ctx.lineWidth = 2;
    ctx.beginPath(); roundRectPath(ctx, ch.x0, ch.yTop, ch.x1-ch.x0, ch.yBot-ch.yTop, 10); ctx.stroke();
    ctx.restore();
    var skn = currentSkin();
    if(skn && skn.decor && skn.decor.giftChute){
      /* 선물상자 출구 — 레드 몸통에 금색 리본 테두리 */
      ctx.save();
      ctx.strokeStyle = 'rgba(232,197,140,.95)'; ctx.lineWidth = 2.6;
      ctx.beginPath(); roundRectPath(ctx, ch.x0 + 1.5, ch.yTop + 1.5,
        ch.x1-ch.x0 - 3, ch.yBot-ch.yTop - 3, 9); ctx.stroke();
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.moveTo((ch.x0+ch.x1)/2, ch.yTop + 4); ctx.lineTo((ch.x0+ch.x1)/2, ch.yBot - 4);
      ctx.stroke();
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(ch.x0 + 4, ch.yTop + (ch.yBot-ch.yTop)*0.22);
      ctx.lineTo(ch.x1 - 4, ch.yTop + (ch.yBot-ch.yTop)*0.22);
      ctx.stroke();
      ctx.restore();
    }
    if(skn && skn.decor && skn.decor.cakeSheet){
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = (skn.palette && skn.palette.cream) || '#FFF3DC';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); roundRectPath(ctx, ch.x0 + 2.2, ch.yTop + 2.2,
        ch.x1-ch.x0 - 4.4, ch.yBot-ch.yTop - 4.4, 8); ctx.stroke();
      ctx.restore();
    }
    /* 출구 표시 */
    ctx.save();
    ctx.fillStyle = th.drop; ctx.font = 'bold ' + Math.max(9, g.baseR*0.38) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(window.I18n && I18n.t ? I18n.t('출구') : '출구', (ch.x0+ch.x1)/2, ch.yTop + 17);
    ctx.restore();

    /* 출구통 칸막이(턱) — wallTop부터 바닥까지 단단한 유리벽 */
    var wx = ch.x1;
    ctx.save();
    var wg = ctx.createLinearGradient(wx, ch.wallTop, wx + 10, ch.wallTop);
    wg.addColorStop(0, th.glass); wg.addColorStop(0.5, 'rgba(255,255,255,.02)'); wg.addColorStop(1, th.glass);
    ctx.fillStyle = wg;
    ctx.fillRect(wx - 2, ch.wallTop, 7, ch.yBot - ch.wallTop);
    ctx.strokeStyle = th.glassEdge; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(wx, ch.wallTop); ctx.lineTo(wx, ch.yBot); ctx.stroke();
    ctx.fillStyle = th.glassTop;
    ctx.fillRect(wx - 2, ch.wallTop, 7, 3);
    ctx.restore();

    /* 오른쪽 벽 */
    ctx.save();
    ctx.strokeStyle = th.glassEdge; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(g.pitR + 1, g.railY); ctx.lineTo(g.pitR + 1, fy); ctx.stroke();
    ctx.restore();

    /* 레일 + 트롤리 */
    ctx.save();
    var rg = ctx.createLinearGradient(0, g.railY - 6, 0, g.railY + 6);
    rg.addColorStop(0, th.rail1); rg.addColorStop(0.5, th.rail2); rg.addColorStop(1, th.rail3 || th.rail2);
    ctx.fillStyle = rg;
    ctx.fillRect(0, g.railY - 4, W, 8);
    ctx.globalAlpha = 0.6; ctx.fillStyle = th.railShine;
    ctx.fillRect(0, g.railY - 3, W, 1.6);
    ctx.restore();

    /* 집게 그리기 */
    drawCrane(th);

    /* 무대 조명 — 어두운 테마에서 인형이 배경에 묻히지 않도록 아주 옅게 깔아 준다 */
    if(currentTheme() === 'dark'){
      var stg = ctx.createRadialGradient(W*0.55, g.floorY - g.baseR*1.7, g.baseR*0.5,
                                         W*0.55, g.floorY - g.baseR*1.2, W*0.92);
      stg.addColorStop(0, 'rgba(255,255,255,.11)');
      stg.addColorStop(0.5, 'rgba(255,255,255,.045)');
      stg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.save(); ctx.fillStyle = stg; ctx.fillRect(0, g.railY, W, fy - g.railY); ctx.restore();
    }

    /* 인형들 — 스킨이 noDollShadow면 개별 타원 그림자를 그리지 않는다 */
    var skNow = currentSkin();
    var noDollShadow = !!(skNow && skNow.decor && skNow.decor.noDollShadow);
    var list = world.pit.slice().sort(function(a,b){ return a.y - b.y; });    for(var d=0; d<list.length; d++){
      var b = list[d];
      if(b.held) continue;
      if(b.def.grade === 'secret') drawSecretAura(ctx, b);
      drawDollAt(ctx, b.def, b.x, b.y, b.r, b.ang,
        { shadow: !noDollShadow && (b.y + b.r*0.72) >= g.floorY });
    }
    /* 떨어지는 인형 */
    for(var k=0;k<world.dropping.length;k++){
      var dp = world.dropping[k];
      drawDollAt(ctx, DOLLS_BY[dp.id], dp.x, dp.y, g.baseR * (DOLLS_BY[dp.id].size||1), dp.rot, { shadow:false });
    }

    /* 파티클 */
    for(var p=0;p<particles.length;p++){
      var pt = particles[p];
      ctx.save(); ctx.globalAlpha = Math.max(0, pt.life/pt.max);
      ctx.fillStyle = pt.col;
      ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot||0);
      if(pt.shape === 'star'){
        star(ctx, 0, 0, pt.r, pt.col, 0);
      } else if(pt.shape === 'snow'){
        ctx.strokeStyle = pt.col; ctx.lineWidth = Math.max(0.7, pt.r*0.16); ctx.lineCap = 'round';
        snowflakePath(ctx, 0, 0, pt.r*1.6);
        ctx.stroke();
      } else if(pt.shape === 'ribbon'){
        ctx.beginPath();
        ctx.moveTo(-pt.r*0.9, -pt.r*0.24);
        ctx.quadraticCurveTo(0, -pt.r*0.62, pt.r*0.9, -pt.r*0.24);
        ctx.quadraticCurveTo(0, pt.r*0.18, -pt.r*0.9, -pt.r*0.24);
        ctx.closePath(); ctx.fill();
      } else if(pt.shape === 'petal'){
        ctx.beginPath(); ctx.ellipse(0, 0, pt.r*1.05, pt.r*0.46, 0, 0, 6.2832); ctx.fill();
      } else if(pt.shape === 'sprinkle'){
        ctx.fillRect(-pt.r*0.5, -pt.r*0.16, pt.r, pt.r*0.32);
      } else if(pt.shape === 'moon'){
        ctx.beginPath(); ctx.arc(0, 0, pt.r, 0, 6.2832); ctx.fill();
        ctx.save(); ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath(); ctx.arc(pt.r*0.42, -pt.r*0.22, pt.r*0.92, 0, 6.2832); ctx.fill(); ctx.restore();
      } else if(pt.shape === 'crystal'){
        ctx.beginPath(); ctx.moveTo(0, -pt.r); ctx.lineTo(pt.r*0.62, 0);
        ctx.lineTo(0, pt.r); ctx.lineTo(-pt.r*0.62, 0); ctx.closePath(); ctx.fill();
      } else if(pt.shape === 'feather'){
        ctx.beginPath(); ctx.ellipse(0, 0, pt.r*1.5, pt.r*0.55, 0, 0, 6.2832); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(-pt.r*1.2, 0); ctx.lineTo(pt.r*1.2, 0); ctx.stroke();
      } else if(pt.shape === 'ring'){
        var k2 = 1 - pt.life/pt.max;
        ctx.globalAlpha = Math.max(0, pt.life/pt.max) * 0.9;
        ctx.strokeStyle = pt.col; ctx.lineWidth = 1.8 + k2*1.6;
        ctx.beginPath(); ctx.ellipse(0, pt.r*0.30, pt.r*(0.6 + k2*1.9), pt.r*(0.20 + k2*0.62), 0, 0, 6.2832); ctx.stroke();
      } else {
        ctx.fillRect(-pt.r/2, -pt.r/2, pt.r, pt.r);
      }
      ctx.restore();
    }

    /* 비네트 */
    var vg = ctx.createRadialGradient(W/2, H*0.45, W*0.25, W/2, H*0.45, W*0.85);
    vg.addColorStop(0,'rgba(0,0,0,0)'); vg.addColorStop(1, th.vignette);
    ctx.fillStyle = vg; ctx.fillRect(0,0,W,H);

    /* 비었을 때 */
    if(!world.pit.length){
      ctx.save();
      ctx.fillStyle = 'rgba(10,5,20,.55)'; ctx.fillRect(0, g.railY, W, fy - g.railY);
      ctx.fillStyle = th.text; ctx.textAlign = 'center';
      ctx.font = 'bold ' + Math.max(13, W*0.045) + 'px system-ui, sans-serif';
      ctx.fillText('인형이 다 떨어졌어요', W/2, H*0.42);
      ctx.font = Math.max(10, W*0.032) + 'px system-ui, sans-serif';
      ctx.fillText('🎟️ 초기화 티켓으로 새 판을 채워 보세요', W/2, H*0.42 + 24);
      ctx.restore();
    }
  }

  function roundRectPath(c, x, y, w, h, r){
    r = Math.min(r, w/2, h/2);
    c.beginPath();
    c.moveTo(x+r, y);
    c.arcTo(x+w, y, x+w, y+h, r);
    c.arcTo(x+w, y+h, x, y+h, r);
    c.arcTo(x, y+h, x, y, r);
    c.arcTo(x, y, x+w, y, r);
    c.closePath();
  }

  function drawCrane(th){
    var g = world.geo;
    var cx = claw.x + claw.sway*g.baseR;
    var topY = g.railY;
    var cy = claw.y;

    /* 트롤리 */
    ctx.save();
    ctx.translate(cx, topY);
    var tg = ctx.createLinearGradient(0,-10,0,10);
    tg.addColorStop(0, th.claw1); tg.addColorStop(1, th.claw3);
    ctx.fillStyle = tg;
    roundRectPath(ctx, -16, -8, 32, 16, 5); ctx.fill();
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#fff';
    ctx.fillRect(-12, -6, 20, 2.5);
    ctx.restore();

    /* 스킨 — 연결부 작은 체리 장식 */
    var skc = currentSkin();
    if(skc && skc.decor && skc.decor.clawCherry){
      ctx.save();
      ctx.translate(cx, topY + 3);
      ctx.fillStyle = '#d8324e';
      ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 0.55; ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(-1.1, -1.2, 1.0, 0.7, -0.6, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 1; ctx.strokeStyle = '#6ba03f'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0.4, -3); ctx.quadraticCurveTo(2.2, -6.4, 4.6, -5.6); ctx.stroke();
      ctx.restore();
    }

    /* 스킨 — 연결부 빨간 리본 장식 (크리스마스) */
    if(skc && skc.decor && skc.decor.clawBow){
      var br = Math.max(7, g.baseR*0.44);
      ctx.save();
      ctx.translate(cx, topY + 1);
      /* 리본 날개 두 장 */
      for(var sg=-1; sg<=1; sg+=2){
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(sg*br*0.85, -br*0.75, sg*br*1.30, -br*0.10);
        ctx.quadraticCurveTo(sg*br*1.05, br*0.30, 0, br*0.06);
        ctx.closePath();
        var rg = ctx.createLinearGradient(0, -br*0.6, 0, br*0.3);
        rg.addColorStop(0, '#E0505A'); rg.addColorStop(1, '#B02430');
        ctx.fillStyle = rg; ctx.fill();
        ctx.strokeStyle = 'rgba(217,169,74,.85)'; ctx.lineWidth = 0.9; ctx.stroke();
      }
      /* 가운데 매듭 + 작은 눈송이 */
      ctx.beginPath(); ctx.ellipse(0, 0, br*0.24, br*0.30, 0, 0, 6.2832);
      ctx.fillStyle = '#D93A46'; ctx.fill();
      ctx.strokeStyle = 'rgba(217,169,74,.9)'; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.strokeStyle = '#FFF3E2'; ctx.lineWidth = 0.85; ctx.lineCap = 'round';
      snowflakePath(ctx, 0, 0, br*0.16);
      ctx.stroke();
      ctx.restore();
    }

    /* 줄 */
    ctx.save();
    ctx.strokeStyle = th.cord; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cx, topY + 6); ctx.lineTo(cx, cy - 2); ctx.stroke();
    ctx.globalAlpha = 0.4; ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(cx - 1, topY + 6); ctx.lineTo(cx - 1, cy - 2); ctx.stroke();
    ctx.restore();

    /* 집게 머리 */
    ctx.save();
    ctx.translate(cx, cy);
    var hg = ctx.createLinearGradient(-10,-8,10,10);
    hg.addColorStop(0, th.claw1); hg.addColorStop(0.6, th.claw2); hg.addColorStop(1, th.claw3);
    ctx.fillStyle = hg;
    roundRectPath(ctx, -11, -7, 22, 15, 5); ctx.fill();
    ctx.strokeStyle = th.claw3; ctx.lineWidth = 1; ctx.stroke();

    /* 집게발 두 개 — open 1(벌어짐) ~ 0(닫힘) */
    var spread = g.baseR*(0.26 + 0.52*claw.open);
    var len = g.prongLen;
    for(var sgn=-1; sgn<=1; sgn+=2){
      var bx = sgn*5, by = 5;
      var tipX = sgn*(2.2 + spread*0.55), tipY = len;
      var midX = sgn*(6 + spread*0.80), midY = len*0.52;
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = th.claw3; ctx.lineWidth = Math.max(4, g.baseR*0.19);
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(midX, midY, tipX, tipY); ctx.stroke();
      ctx.strokeStyle = th.claw2; ctx.lineWidth = Math.max(2.6, g.baseR*0.12);
      ctx.beginPath(); ctx.moveTo(bx - sgn*1.0, by); ctx.quadraticCurveTo(midX - sgn*1.2, midY, tipX - sgn*0.8, tipY - 1.6); ctx.stroke();
      ctx.globalAlpha = 0.55; ctx.strokeStyle = th.claw1; ctx.lineWidth = Math.max(1.2, g.baseR*0.045);
      ctx.beginPath(); ctx.moveTo(bx - sgn*2.0, by + 1); ctx.quadraticCurveTo(midX - sgn*2.4, midY, tipX - sgn*2.0, tipY - 3); ctx.stroke();
      ctx.globalAlpha = 1;
      /* 안쪽으로 살짝 걸리는 발끝 */
      ctx.strokeStyle = th.claw2; ctx.lineWidth = Math.max(3, g.baseR*0.11);
      ctx.beginPath(); ctx.moveTo(tipX, tipY);
      ctx.quadraticCurveTo(tipX - sgn*(2 + 4*claw.open), tipY + 2, tipX - sgn*(4 + 7*claw.open), tipY - 3); ctx.stroke();
      ctx.restore();
    }
    /* 중앙 고무 패드 */
    ctx.fillStyle = th.claw3;
    ctx.beginPath(); ctx.ellipse(0, 8, 5.5, 3.2, 0, 0, 6.2832); ctx.fill();
    ctx.restore();

    /* 잡고 있는 인형 */
    if(claw.hold){
      var h = claw.hold;
      var gx = claw.x + claw.sway*g.baseR;
      var gy = claw.y + g.prongLen*0.82;
      var cos = Math.cos(h.tilt), sin = Math.sin(h.tilt);
      var rx = h.dx*cos - h.dy*sin;
      var ry = h.dx*sin + h.dy*cos;
      drawDollAt(ctx, h.b.def, gx + rx, gy + ry, h.r, h.tilt, { squash: 1 });
    }
  }

  /* =========================================================
     메인 RAF
     ========================================================= */
  /* 뽑기방('room') 화면이고 탭이 보일 때만 rAF 예약 — 다른 화면·숨김 상태에선 vsync를 깨우지 않는다 */
  function loop(ts){
    rafId = null;
    if(currentScreen !== 'room' || document.hidden) return;
    rafId = requestAnimationFrame(loop);
    if(!lastTs) lastTs = ts;
    var dt = (ts - lastTs)/1000;
    lastTs = ts;
    if(dt > 0.05) dt = 0.05;
    if(dt <= 0) dt = 0.016;
    T += dt;
    try { update(dt); drawScene(); }
    catch(e){ if(!window.__ctRuntimeErr){ window.__ctRuntimeErr = 1; console.error(e); } }
  }
  function startRoomLoop(){
    if(rafId !== null || currentScreen !== 'room' || document.hidden) return;
    lastTs = 0;
    rafId = requestAnimationFrame(loop);
  }
  function stopRoomLoop(){
    if(rafId !== null){ cancelAnimationFrame(rafId); rafId = null; }
  }

  /* =========================================================
     모달
     ========================================================= */
  function openModal(html){
    modalBody.innerHTML = html;
    modal.classList.remove('hidden');
    requestAnimationFrame(function(){ modal.classList.add('on'); });
    modal.setAttribute('aria-hidden','false');
  }
  function emitDollWon(detail){
    try { document.dispatchEvent(new CustomEvent('claw:doll-won', { detail: detail || {} })); } catch(e){}
  }
  function closeModal(){
    modal.classList.remove('on');
    modal.setAttribute('aria-hidden','true');
    setTimeout(function(){
      if(modal.getAttribute('aria-hidden') === 'true') modal.classList.add('hidden');
    }, 220);
    if(winModalOpen && winReaction){
      var reaction = winReaction;
      winModalOpen = false;
      winReaction = null;
      /* 결과 창에 가려 읽지 못한 저장 안내를 다시 보여 준다 */
      if(pullSave.profile) warnPullSave();
      /* 결과 모달이 완전히 닫힌 뒤에 알린다 */
      setTimeout(function(){ emitDollWon(reaction); }, 260);
    }
  }
  $('modalClose').addEventListener('click', closeModal);
  modal.addEventListener('click', function(e){ if(e.target === modal) closeModal(); });

  function openWinModal(def, source, dupFx){
    var grade = DATA.GRADE[def.grade] || DATA.GRADE.mid;
    winModalOpen = true;
    openModal(
      '<div class="win-card">' +
        '<span class="win-badge">' + (source === 'roll' ? 'ROLL IN!' : 'GOTCHA!') + '</span>' +
        '<div class="win-art" id="winArt"></div>' +
        '<h2>' + def.name + '</h2>' +
        '<div class="stars">' + stars5(def.stars) + '</div>' +
        '<div class="dd-meta">' + grade.label + ' · ' + (DATA.DIFF_TEXT[def.grade] || '') + ' · 도감 ' +
          (S.got[def.id]||1) + '개</div>' +
        (dupFx ? '<div class="win-fx">' + fxTag('07') + ' · 같은 인형 1마리 더 받았어요</div>' : '') +
        '<p>' + def.desc + '</p>' +
        (def.tip ? '<div class="win-tip">💡 ' + def.tip + '</div>' : '') +
        '<div class="win-actions">' +
          '<button class="btn ghost" id="winDex">도감 보기</button>' +
          '<button class="btn primary" id="winAgain">한 번 더</button>' +
        '</div>' +
      '</div>'
    );
    if(window.ResidentTour?.active()){
      $('winAgain').textContent = '확인';
      $('winDex').hidden = true;
    }
    renderDollInto($('winArt').appendChild(document.createElement('canvas')), def.id, 170);
    $('winAgain').addEventListener('click', closeModal);
    $('winDex').addEventListener('click', function(){ closeModal(); showScreen('dex'); });
  }

  function openDetail(def, revealName, showMachines){
    var owned = S.got[def.id] || 0;
    var found = foundOf(def.id);
    var gift = isGiftDoll(def.id);
    var grade = DATA.GRADE[def.grade] || DATA.GRADE.mid;
    /* ✨ 인형 각성 — 단계 배지 · 재능 수치 · 공방 각성 탭 바로가기 */
    var MD = window.MineData, AWK = window.DollAwaken;
    var talIdx = MD ? MD.talentOf(def.id) : 0;
    var talName = MD ? (MD.TALENTS[talIdx] || {}).name || '' : '';
    var awLv = AWK ? AWK.levelOf(def.id) : 0;
    var awMaxLv = MD ? MD.AW.ACTIVE_MAX : 3;
    var awStat = MD ? MD.statText(talIdx, awLv, def.stars || 1) : '';
    var awNext = (MD && awLv < awMaxLv) ? MD.statText(talIdx, awLv + 1, def.stars || 1) : '';
    var awPlan = AWK ? AWK.plan(def.id) : null;
    /* 기념 인형은 각성·광산 재능 대상이 아니다 — 상세에서 각성 칸을 그리지 않는다 */
    var awHtml = (found && !gift) ? (
      '<div class="dd-aw">' +
        '<div class="dd-aw-head"><span class="aw-badge lv' + awLv + (awLv >= awMaxLv ? ' master' : '') + '">' +
          '<img class="aw-ico" src="assets/mine/badge_awaken_' + (awLv >= awMaxLv ? '3' : '1') +
          '.webp" alt="" aria-hidden="true" draggable="false" decoding="async">★' + awLv + '각</span>' +
          '<span class="dd-aw-talent">' + (MD ? '<img src="' + MD.TALENTS[talIdx].icon + '" alt="">' : '') + talName + '</span></div>' +
        '<p class="dd-aw-stat"><b>' + awStat + '</b>' +
          (awNext ? ' <em>→</em> ' + awNext : ' · 최고 단계') + '</p>' +
        '<span class="dd-aw-star" aria-hidden="true">' + '★'.repeat(awLv) + '☆'.repeat(Math.max(0, awMaxLv - awLv)) + '</span>' +
        '<button type="button" class="btn primary dd-aw-go" id="ddAwake">공방에서 각성하기 →</button>' +
      '</div>') : '';
    openModal(
      '<div class="dex-detail">' +
        '<div class="dd-art" id="ddArt"></div>' +
        '<h2>' + ((found || revealName) ? def.name : '???') + '</h2>' +
        '<div class="stars">' + stars5(def.stars) + '</div>' +
        '<div class="dd-meta">' + grade.label +
          (DATA.DIFF_TEXT[def.grade] ? ' · ' + DATA.DIFF_TEXT[def.grade] : '') +
          ' · 보유 ' + owned + '개</div>' +
        awHtml +
        (gift ? '<p class="dd-gift">🎁 획득처 · 기념 우편</p>'
              : def.source === 'wish' ? '<p>획득처 · 소원의 분수</p>'
              : pushMachineOfDoll(def.id) ? '<p>획득처 · ' + pushMachineOfDoll(def.id).name + '</p>' : '') +
        (found
          ? (def.line ? '<p class="dd-line">“' + def.line + '”</p>' : '') +
            '<p>' + def.desc + '</p>' + (def.tip ? '<div class="dd-tip">💡 ' + def.tip + '</div>' : '')
          : '<p>아직 만나지 못한 인형이에요.' +
            (gift || showMachines || def.source === 'wish' || pushMachineOfDoll(def.id) ? ''
              : ' ' + machineNameOf(def.id) + '에서 만날 수 있어요.') +
            (gift ? ' 기념 우편으로 만날 수 있어요.' : '') + '</p>') +
        (showMachines ? '<div id="ddMachines" class="collection-machine-links"></div>' : '') +
      '</div>'
    );
    var art = $('ddArt');
    var cv = art.appendChild(document.createElement('canvas'));
    renderDollInto(cv, def.id, 190);
    if(!found && (!revealName || showMachines)) cv.style.filter = 'brightness(.35) grayscale(1)';
    if(awHtml){
      var awGo = $('ddAwake');
      if(awGo) awGo.addEventListener('click', function(){
        closeModal();
        if(window.WorkshopAwaken && window.WorkshopAwaken.open) window.WorkshopAwaken.open(def.id);
        else showScreen('workshop');
      });
    }
    if(showMachines){
      var pm = pushMachineOfDoll(def.id);
      if(pm){
        var pushLink = el('button','mini',pm.name + ' 가기');
        pushLink.type = 'button';
        pushLink.addEventListener('click',function(){ closeModal();showScreen('push'); });
        $('ddMachines').appendChild(pushLink);
      }
      Collections.machineIds(def.id).forEach(function(id){
        var m = MACHINE_BY[id];
        var available = seasonOpen(m) && (m.cat !== 'theme' || themeLiveIds()[id]);
        var b = el('button','mini');
        b.type = 'button';
        b.textContent = m.name + (available ? ' 가기' : ' · 지금은 닫혀 있어요');
        b.disabled = !available;
        b.addEventListener('click',function(){
          if(!seasonOpen(m) || (m.cat === 'theme' && !themeLiveIds()[id])){
            toast('지금은 이 기계가 닫혀 있어요');
            return;
          }
          closeModal();
          enterMachine(id);
        });
        $('ddMachines').appendChild(b);
      });
    }
  }

  /* 푸쉬 뽑기 인형이면 그 기계 이름 — source 가 기계 id 와 같다 */
  function pushMachineOfDoll(id){
    var reg = window.ClawPushMachines, def = DOLLS_BY[id] && DOLLS_BY[id].source;
    if(!reg || !def) return null;
    var hit = reg.get(def);
    if(hit) return hit;
    var found = null;
    reg.ids().forEach(function(mid){
      var m = reg.get(mid);
      if(!found && m && (m.dolls || []).indexOf(id) >= 0) found = m;
    });
    return found;
  }
  function machineNameOf(id){
    var pm = pushMachineOfDoll(id);
    if(pm) return pm.name;
    for(var i=0;i<MACHINES.length;i++){
      if(MACHINES[i].pool.some(function(d){ return d.id === id; })) return MACHINES[i].name;
    }
    return '뽑기방';
  }

  /* =========================================================
     도감
     ========================================================= */
  var dexFilter = 'all';
  var missingOnly = false;
  var dexTab = 'all';
  /* 🔍 도감 검색 · 희귀도 · 재능 필터 (전체 도감 탭 전용)
     · 검색어는 인형 이름(한/영)과 재능 이름(한/영)에 걸린다
     · 미발견 인형은 이름이 '???' 로 가려지므로 이름·재능 검색에는 걸리지 않는다
     · 희귀도는 미발견 카드에도 원래 보이므로 미발견 인형도 그대로 거른다 */
  var dexQuery = '';
  var dexRarity = 'all';
  var dexTalent = 'all';
  var dexEnFlat = null;

  function dexEnMap(){
    if(dexEnFlat) return dexEnFlat;
    dexEnFlat = {};
    (function walk(o){
      if(!o || typeof o !== 'object') return;
      Object.keys(o).forEach(function(k){
        if(k === 'meta') return;
        var v = o[k];
        if(typeof v === 'string'){ dexEnFlat[k] = v; }
        else if(v && typeof v === 'object') walk(v);
      });
    })(window.I18N_EN || null);
    return dexEnFlat;
  }
  function dexEnText(ko){
    var m = dexEnMap();
    return m[ko] || '';
  }
  function dexNormQuery(v){
    return String(v || '').replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function dexHasNewFilter(){
    return !!(dexQuery || dexRarity !== 'all' || dexTalent !== 'all');
  }
  function dexTalentIdx(d){
    var MD = window.MineData;
    if(!MD || !MD.TALENTS || !MD.talentOf || isGiftDoll(d.id)) return -1;
    return MD.talentOf(d.id);
  }
  function dexPass(d){
    if(dexRarity !== 'all' && d.grade !== dexRarity) return false;
    var ti = dexTalentIdx(d);
    if(dexTalent !== 'all'){
      /* 미발견 인형의 재능은 도감에서 아직 보여 주지 않는다 */
      if(ti < 0 || String(ti) !== String(dexTalent) || !foundOf(d.id)) return false;
    }
    if(dexQuery){
      if(!foundOf(d.id)) return false;
      var MD = window.MineData;
      var talKo = (ti >= 0 && MD && MD.TALENTS[ti]) ? MD.TALENTS[ti].name : '';
      var hay = [d.name, dexEnText(d.name), talKo, talKo ? dexEnText(talKo) : ''].join(' ').toLowerCase();
      var tokens = dexQuery.split(' ');
      for(var i=0;i<tokens.length;i++) if(tokens[i] && hay.indexOf(tokens[i]) < 0) return false;
    }
    return true;
  }
  function buildDexTools(){
    var rar = $('dexRarity'), tal = $('dexTalent');
    if(rar && !rar.childElementCount){
      var rarOpts = [{ id:'all', label:'전체' }];
      Object.keys(DATA.GRADE).forEach(function(g){ rarOpts.push({ id:g, label:DATA.GRADE[g].label }); });
      rarOpts.forEach(function(o){
        var b = el('button', 'dex-chip', o.label);
        b.type = 'button';
        b.setAttribute('data-rarity', o.id);
        b.addEventListener('click', function(){ dexRarity = o.id; renderDex(); });
        rar.appendChild(b);
      });
    }
    if(tal && !tal.childElementCount){
      var MD = window.MineData;
      var talOpts = [{ id:'all', label:'전체', icon:'' }].concat(
        (MD && MD.TALENTS ? MD.TALENTS : []).map(function(t, k){ return { id:String(k), label:t.name, icon:t.icon || '' }; })
      );
      talOpts.forEach(function(o){
        var b = el('button', 'dex-chip');
        b.type = 'button';
        b.setAttribute('data-talent', o.id);
        if(o.icon){
          var im = document.createElement('img');
          im.src = o.icon; im.alt = ''; im.draggable = false; im.setAttribute('aria-hidden', 'true');
          b.appendChild(im);
        }
        b.appendChild(document.createTextNode(o.label));
        b.addEventListener('click', function(){ dexTalent = o.id; renderDex(); });
        tal.appendChild(b);
      });
    }
  }
  function paintDexTools(shown, hasNew){
    buildDexTools();
    var rar = $('dexRarity'), tal = $('dexTalent');
    if(rar) rar.querySelectorAll('[data-rarity]').forEach(function(b){
      var on = b.getAttribute('data-rarity') === dexRarity;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if(tal) tal.querySelectorAll('[data-talent]').forEach(function(b){
      var on = b.getAttribute('data-talent') === dexTalent;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var inp = $('dexSearch');
    if($('dexSearchClear')) $('dexSearchClear').hidden = !(inp && inp.value);
    if($('dexActive')) $('dexActive').hidden = !hasNew;
    if($('dexCount')) $('dexCount').textContent = hasNew ? ('총 ' + shown + '종') : '';
  }
  function bindDexTools(){
    var inp = $('dexSearch');
    if(!inp) return;
    inp.addEventListener('input', function(){
      dexQuery = dexNormQuery(inp.value);
      if(currentScreen === 'dex') renderDex();
    });
    inp.addEventListener('keydown', function(e){
      if(e.key !== 'Escape' || !inp.value) return;
      inp.value = ''; dexQuery = '';
      if(currentScreen === 'dex') renderDex();
    });
    if($('dexSearchClear')) $('dexSearchClear').addEventListener('click', function(){
      inp.value = ''; dexQuery = ''; inp.focus();
      if(currentScreen === 'dex') renderDex();
    });
    if($('dexReset')) $('dexReset').addEventListener('click', function(){
      inp.value = ''; dexQuery = ''; dexRarity = 'all'; dexTalent = 'all';
      if(currentScreen === 'dex') renderDex();
    });
  }
  function foundOf(id){ return !!(S.found && S.found[id]) || (S.got[id] || 0) > 0; }
  function coinValueOf(d){ return DATA.COIN_VALUE[d.grade] || 3; }

  function setDexTab(t){
    dexTab = t;
    document.querySelectorAll('.dex-tab').forEach(function(b){
      var on = b.getAttribute('data-dex') === t;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    renderDex();
  }

  /* 같은 인형을 코인으로 바꾼다 — 도감 발견 기록은 그대로 남는다 */
  function exchangeDoll(id, n){
    var d = DOLLS_BY[id];
    if(!d || d.source === 'wish' || isGiftDoll(id)) return;
    var have = S.got[id] || 0;
    var cnt = (n === 'all') ? have : Math.min(have, 1);
    if(cnt <= 0){ toast('바꿀 인형이 없어요'); return; }
    var pay = fxSell(coinValueOf(d), cnt);
    var gain = pay.total;
    S.got[id] = have - cnt;
    S.found[id] = true;
    changeCoins(gain, true);
    S.dollsSold += cnt;
    saveProfile(); updateWallet(); updateHud();
    try { if (window.ClawCloud && window.ClawCloud.pushSave) window.ClawCloud.pushSave(); } catch(e){}
    toast(d.name + ' ' + cnt + '개 교환 · +' + gain + ' 코인' + (pay.bonus > 0 ? ' · ' + (pay.label || '✨ 가구 효과') + ' +' + pay.bonus : ''));
    renderDex();
  }
  function exchangeAll(){
    var total = 0, count = 0, bonus = 0;
    DOLLS.forEach(function(d){
      if(d.source === 'wish' || isGiftDoll(d.id)) return;
      var have = S.got[d.id] || 0;
      if(have > 0){
        var pay = fxSell(coinValueOf(d), have);
        total += pay.total;
        bonus += pay.bonus;
        count += have;
        S.got[d.id] = 0;
        S.found[d.id] = true;
      }
    });
    if(!count){ toast('바꿀 인형이 없어요'); return; }
    changeCoins(total, true);
    S.dollsSold += count;
    saveProfile(); updateWallet(); updateHud();
    try { if (window.ClawCloud && window.ClawCloud.pushSave) window.ClawCloud.pushSave(); } catch(e){}
    toast('인형 ' + count + '개 교환 · +' + total + ' 코인' + (bonus > 0 ? ' · ' + fxTag('03') + ' +' + bonus : ''));
    renderDex();
  }

  function renderSwap(){
    var list = $('swapList');
    if(!list) return;
    list.innerHTML = '';
    var rows = DOLLS.filter(function(d){ return d.source !== 'wish' && !isGiftDoll(d.id) && (S.got[d.id] || 0) > 0; });
    var total = 0, count = 0;
    var sellFx = fxctx();
    var sellPct = sellFx && sellFx.any() ? sellFx.up('03') : 0;
    rows.forEach(function(d){
      var pay = fxSell(coinValueOf(d), S.got[d.id]);
      total += pay.total; count += S.got[d.id];
    });
    if($('dexSummary')) $('dexSummary').textContent = count ? (count + '개 교환 가능') : '교환할 인형 없음';
    if($('swapTotal')) $('swapTotal').textContent = total ? '+' + total + ' 코인' + (sellPct ? ' · ✨' + sellPct + '%' : '') : '';
    if($('btnSwapAll')) $('btnSwapAll').disabled = !count;

    if(!rows.length){
      list.innerHTML = '<p class="swap-empty">아직 바꿀 인형이 없어요.<br>뽑기방에서 같은 친구를 한 개 더 뽑으면 여기서 코인으로 바꿀 수 있어요.</p>';
      return;
    }
    rows.forEach(function(d){
      var have = S.got[d.id] || 0;
      var pay = fxSell(coinValueOf(d), 1);
      var value = pay.unitEff;
      var row = el('div', 'swap-row' + (d.grade === 'hard' ? ' rare' : '') + (d.grade === 'secret' ? ' secret' : ''));
      row.innerHTML =
        '<span class="sw-art"></span>' +
        '<span class="sw-info"><b>' + d.name + '</b>' +
          '<small>' + (DATA.GRADE[d.grade] ? DATA.GRADE[d.grade].label : '') + ' · 보유 ' + have + '개</small></span>' +
        '<span class="sw-worth">' + value + '<small>코인</small>' +
          (pay.pct ? '<small class="sw-fx">✨ +' + pay.pct + '%</small>' : '') +
        '</span>' +
        '<span class="sw-actions">' +
          '<button class="sw-btn" type="button" data-act="one">1개</button>' +
          '<button class="sw-btn all" type="button" data-act="all">모두</button>' +
        '</span>';
      row.querySelector('.sw-art').appendChild(makeThumb(d.id, 72));
      row.querySelector('[data-act="one"]').addEventListener('click', function(){ exchangeDoll(d.id, 1); });
      row.querySelector('[data-act="all"]').addEventListener('click', function(){ exchangeDoll(d.id, 'all'); });
      list.appendChild(row);
    });
  }

  var collectionCategory = 'all';
  var collectionExpanded = {milestones:false,machines:true,special:true};
  var collectionClaimPending = false;

  function updateCollectionBadges(){
    var count = Object.keys(Collections.claim(S,'all').claims).length;
    var homeBadge = $('homeDexBadge');
    homeBadge.hidden = !count;
    homeBadge.textContent = count;
    var badge = $('dexCollectionBadge');
    if(badge){
      badge.hidden = !count;
      badge.textContent = count;
    }
    document.querySelectorAll('.dex-reward-dot').forEach(function(dot){ dot.hidden = !count; });
  }

  function collectReward(id,onClaim){
    if(collectionClaimPending) return;
    collectionClaimPending = true;
    function collect(){
      reconcileCollectionClaims();
      var result = Collections.claim(S,'all',id);
      if(!Object.keys(result.claims).length){
        updateWallet();
        if(currentScreen === 'dex') renderDex();
        if(onClaim) onClaim();
        return;
      }
      Object.assign(S.collectionClaims,result.claims);
      creditCollectionCoins(result.coins);
      if(!saveProfile()){
        creditCollectionCoins(-result.coins);
        Object.keys(result.claims).forEach(function(key){ delete S.collectionClaims[key]; });
        toast('보상을 저장하지 못했어요. 다시 시도해 주세요.');
        return;
      }
      updateWallet();
      if(currentScreen === 'dex') renderDex();
      if(onClaim) onClaim();
      SND.play('win');
      var titles = Collections.machines.filter(function(g){ return g.claimTitle && g.id in result.claims; });
      var rewards = titles.map(function(g){return '칭호 「'+g.title+'」';});
      if(result.coins) rewards.push('+'+result.coins.toLocaleString('ko-KR')+' 코인');
      toast('수집 보상 · '+rewards.join(' · '));
    }
    var task = navigator.locks
      ? navigator.locks.request('claw-town-collection-claims',collect)
      : Promise.resolve().then(collect);
    task.catch(function(){ toast('보상을 저장하지 못했어요. 다시 시도해 주세요.'); })
      .finally(function(){ collectionClaimPending = false; });
  }

  function collectionButton(label,handler,enabled){
    var b = el('button',enabled ? 'btn primary' : 'btn');
    b.type = 'button';
    b.textContent = label;
    b.disabled = !enabled;
    if(enabled) b.addEventListener('click',handler);
    return b;
  }
  function collectionArt(id,size,locked){
    var art = makeThumb(id,size,{sil:locked});
    art.setAttribute('aria-hidden','true');
    if(locked) art.classList.add('collection-silhouette');
    return art;
  }
  function collectionProgress(group,pr){
    var block = el('span','collection-progress-block');
    var count = Math.min(pr.count,pr.goal);
    var pct = Math.round(count/pr.goal*1000)/10;
    block.appendChild(el('span','collection-progress-label',count+'/'+pr.goal+'종 · '+pct+'%'));
    var meter = el('progress','collection-progress');
    meter.value = count;
    meter.max = pr.goal;
    meter.setAttribute('aria-label',group.name+' 수집률');
    block.appendChild(meter);
    return block;
  }
  function collectionFooter(group,pr,onClaim){
    var footer = el('div','collection-card-footer');
    if(group.coins) footer.appendChild(el('b','collection-coins',group.coins.toLocaleString('ko-KR')+' 코인'));
    footer.appendChild(collectionButton(pr.claimed ? '수령 완료' : pr.ready ? '보상 받기' : '수집 진행 중',
      function(){ collectReward(group.id,onClaim); },pr.ready));
    return footer;
  }
  function showCollectionDetail(group,refresh){
    var current = modalBody.querySelector('.collection-detail');
    if(refresh && (!current || current.dataset.group !== group.id || modal.getAttribute('aria-hidden') === 'true')) return;
    var detail = el('section','collection-detail');
    detail.dataset.group = group.id;
    var heading = el('h2');
    heading.textContent = group.name;
    detail.appendChild(heading);
    var pr = Collections.progress(S,group,0);
    detail.appendChild(collectionProgress(group,pr));
    var roster = el('div','collection-roster');
    group.members.forEach(function(id){
      var doll = DOLLS_BY[id], found = foundOf(id), masked = !found && doll.grade === 'secret';
      var item = el('div','collection-member');
      item.appendChild(collectionArt(id,52,!found));
      var name = el('b');
      name.textContent = masked ? '???' : doll.name;
      item.appendChild(name);
      item.appendChild(el('small','',found ? '획득' : '미획득'));
      if(!masked){
        var location = el('small');
        location.textContent = Collections.machineIds(id).map(function(mid){ return MACHINE_BY[mid].name; }).join(' · ');
        item.appendChild(location);
        var link = el('button','mini','인형 정보');
        link.type = 'button';
        link.addEventListener('click',function(){
          openDetail(doll,true,true);
          var back = el('button','mini','← 컬렉션으로');
          back.type = 'button';
          back.addEventListener('click',function(){ showCollectionDetail(group,false); });
          modalBody.appendChild(back);
        });
        item.appendChild(link);
      }
      roster.appendChild(item);
    });
    detail.appendChild(roster);
    detail.appendChild(collectionFooter(group,pr,function(){ showCollectionDetail(group,true); }));
    if(!refresh) openModal('');
    modalBody.replaceChildren(detail);
  }
  function renderCollectionCard(entry,kind){
    var group = entry.group, pr = entry.pr;
    var card = el('article','collection-card'+(pr.ready ? ' ready' : '')+(pr.claimed ? ' claimed' : ''));
    var body = el(kind === 'special' ? 'button' : 'div','collection-card-main');
    if(kind === 'special'){
      body.type = 'button';
      body.setAttribute('aria-haspopup','dialog');
      body.addEventListener('click',function(){ showCollectionDetail(group,false); });
    }
    var title = el(kind === 'special' ? 'strong' : 'h4','collection-card-title');
    title.textContent = group.name;
    body.appendChild(title);
    if(group.members){
      var picks = group.machine
        ? group.members.filter(function(id){ return DOLLS_BY[id].grade !== 'secret'; }).slice(0,3)
        : group.members.slice(0,3);
      var row = el('span','collection-members');
      picks.forEach(function(id){ row.appendChild(collectionArt(id,40,kind === 'special' && !foundOf(id))); });
      body.appendChild(row);
    }
    body.appendChild(collectionProgress(group,pr));
    card.appendChild(body);
    if(group.machine){
      var award = el('div','collection-machine-art');
      if(group.icon){
        var icon = document.createElement('img');
        icon.className = 'collection-machine-badge';
        icon.src = 'assets/titles/'+group.icon+'?v=AntiqueTitle1';
        icon.alt = '';
        award.appendChild(icon);
      } else {
        var badge = el('span','collection-title-badge');
        badge.style.backgroundPosition = (group.badge%4)*100/3 + '% ' + Math.floor(group.badge/4)*50 + '%';
        badge.setAttribute('aria-hidden','true');
        award.appendChild(badge);
      }
      award.appendChild(el('span','','전설 · '+group.title));
      card.appendChild(award);
    }
    card.appendChild(collectionFooter(group,pr));
    if(group.intro) card.appendChild(el('p','collection-intro',group.intro));
    return card;
  }
  function collectionSection(key,label,entries){
    var details = el('details','collection-section');
    details.open = collectionExpanded[key];
    details.addEventListener('toggle',function(){ collectionExpanded[key]=details.open; });
    var heading = el('summary');
    heading.textContent = label;
    if(key !== 'milestones'){
      var complete = entries.filter(function(x){ return x.pr.complete; }).length;
      var ready = entries.filter(function(x){ return x.pr.ready; }).length;
      heading.appendChild(el('small','',complete+'/'+entries.length+' 완성'+(ready ? ' · 받을 보상 '+ready+'개' : '')));
    }
    details.appendChild(heading);
    return details;
  }
  function showCollectionCards(list,parent,kind){
    if(!list.length) return;
    var grid = el('div','collection-grid collection-grid-'+kind);
    list.slice().sort(function(a,b){ return Number(b.pr.ready)-Number(a.pr.ready); }).forEach(function(entry){
      grid.appendChild(renderCollectionCard(entry,kind));
    });
    parent.appendChild(grid);
  }
  function renderCollections(){
    var host = $('collectionWrap'), total = Collections.total(S);
    var entries = Collections.groups('all').map(function(group){
      return {group:group,pr:Collections.progress(S,group,total)};
    });
    var tiers = entries.filter(function(x){ return !!x.group.goal; });
    var machines = entries.filter(function(x){ return !!x.group.machine; });
    var special = entries.filter(function(x){ return !!x.group.category; });
    host.innerHTML = '';
    var top = el('div','collection-toolbar');
    var ready = entries.filter(function(x){ return x.pr.ready; }).length;
    top.appendChild(el('h3','',ready ? '받을 수 있는 보상 '+ready+'개' : '받을 수 있는 보상 없음'));
    if(ready) top.appendChild(collectionButton('모두 받기',function(){ collectReward(); },true));
    host.appendChild(top);

    var milestoneBlock = el('section','collection-milestone-block');
    milestoneBlock.appendChild(el('h3','','전체 도감 수집 보상'));
    var next = tiers.find(function(x){ return !x.pr.complete; });
    var previous = tiers.filter(function(x){ return x.pr.ready; });
    showCollectionCards([next].filter(Boolean).concat(previous),milestoneBlock,'tier');
    var allTiers = collectionSection('milestones','전체 단계별 보상 보기',tiers);
    showCollectionCards(tiers,allTiers,'tier');
    milestoneBlock.appendChild(allTiers);
    host.appendChild(milestoneBlock);

    var machineSection = collectionSection('machines','기계별 컬렉션',machines);
    showCollectionCards(machines,machineSection,'machine');
    host.appendChild(machineSection);

    var specialSection = collectionSection('special','특별 컬렉션',special);
    var filters = el('div','dex-filters');
    var specialCards = el('div');
    function filterSpecial(){
      specialCards.innerHTML = '';
      showCollectionCards(special.filter(function(x){
        return collectionCategory === 'all' || x.group.category === collectionCategory;
      }),specialCards,'special');
    }
    Object.keys(Object.assign({all:'전체'},Collections.categories)).forEach(function(id){
      var b = el('button','dfilter'+(id === collectionCategory ? ' on' : ''),Collections.categories[id] || '전체');
      b.type = 'button';
      b.setAttribute('aria-pressed',id === collectionCategory ? 'true' : 'false');
      b.addEventListener('click',function(){
        collectionCategory = id;
        filters.querySelectorAll('button').forEach(function(btn){
          btn.classList.toggle('on',btn === b);
          btn.setAttribute('aria-pressed',btn === b ? 'true' : 'false');
        });
        filterSpecial();
      });
      filters.appendChild(b);
    });
    filterSpecial();
    specialSection.appendChild(filters);
    specialSection.appendChild(specialCards);
    host.appendChild(specialSection);
    /* 푸쉬 뽑기 테마 — 등록된 기계 순서대로 한 칸씩 */
    var pushReg = window.ClawPushMachines;
    (pushReg ? pushReg.ids() : []).forEach(function(id){
      var def = pushReg.get(id);
      var t = def && def.title;
      if(!def || !t) return;
      renderSourceCollection(host,{id:def.id,name:def.name,
        members:(t.machineGroup && t.machineGroup.members) || def.dolls || [],title:t});
    });
    renderSourceCollection(host,{id:'wish:fountain',name:'소원의 분수',members:Wish.dolls.map(function(d){return d.id;})});
  }
  function renderSourceCollection(host,group){
    var progress = Collections.progress(S,group,0);
    var section = el('section','collection-milestone-block wish-collection');
    section.appendChild(el('h3','',group.name));
    var shelf = el('div','wish-collection-grid');
    group.members.forEach(function(id){
      var d = DOLLS_BY[id];
      var found = foundOf(d.id), masked = !found && d.grade === 'secret';
      var item = el(masked ? 'span' : 'button','collection-member');
      item.appendChild(collectionArt(d.id,64,!found));
      var name = el('small');
      name.textContent = masked ? '???' : d.name;
      item.appendChild(name);
      if(!masked){
        item.type='button';
        item.addEventListener('click',function(){ openDetail(d,true,!!pushMachineOfDoll(d.id)); });
      }
      shelf.appendChild(item);
    });
    section.appendChild(shelf);
    section.appendChild(collectionProgress(group,progress));
    if(group.title){
      var label = el('div','collection-machine-art');
      var badge = document.createElement('img');
      badge.className = 'collection-machine-badge';
      badge.src = 'assets/titles/'+group.title.icon+'?v=AntiqueTitle1';
      badge.alt = '';
      label.appendChild(badge);
      label.appendChild(el('span','',group.title.name + (progress.complete ? ' · 해금 완료' : ' · '+progress.goal+'종 수집 보상')));
      section.appendChild(label);
    }
    host.appendChild(section);
  }

  /* 도감 카드 한 장 — 일반 도감과 '기념' 구역이 같은 모양을 쓴다 */
  function dexCardEl(d){
    var ownership = S.got[d.id] || 0;
    var found = foundOf(d.id);
    var gift = isGiftDoll(d.id);
    var card = el('div', 'dex-card' + (found ? '' : ' locked') +
      (d.grade === 'hard' ? ' rare' : '') + (d.grade === 'secret' ? ' secret' : '') +
      (gift ? ' memorial' : ''));
    var awLv = (found && !gift && window.DollAwaken) ? window.DollAwaken.levelOf(d.id) : 0;
    card.setAttribute('data-doll', d.id);
    card.innerHTML =
      '<div class="dc-art"></div>' +
      (ownership ? '<span class="dc-own">×' + ownership + '</span>'
                 : (found ? '<span class="dc-own zero">0</span>' : '<span class="dc-lock">🔒</span>')) +
      '<div class="dc-name">' + (found ? d.name : '???') + '</div>' +
      '<div class="dc-grade"><span class="dc-grade-l">' + (DATA.GRADE[d.grade] ? DATA.GRADE[d.grade].label : '') + '</span> ' + stars5(d.stars) + '</div>' +
      (awLv
        ? '<span class="dc-aw" aria-label="각성 ' + awLv + '각">★' + awLv + '</span>' : '');
    card.querySelector('.dc-art').appendChild(makeThumb(d.id, 144));
    card.addEventListener('click', function(){ openDetail(d); });
    return card;
  }
  /* 🩷 기념 구역 머리 — 보통 도감 수·완성률에 들어가지 않는다는 걸 한 줄로 알린다 */
  function giftHeadEl(){
    var got = 0;
    GIFT_DOLLS.forEach(function(d){ if(foundOf(d.id)) got++; });
    var head = el('div', 'dex-section-head memorial');
    head.innerHTML = '<b>🩷 기념 인형 <span class="dex-gift-n">' + got + ' / ' + GIFT_DOLLS.length + '</span></b>' +
      '<small>우편으로만 만나는 특별한 친구예요 · 기존 도감 완성률에는 들어가지 않아요</small>';
    return head;
  }

  function renderDex(){
    var isSwap = (dexTab === 'swap');
    var isCollection = dexTab === 'collection';
    $('dexFilters').hidden = dexTab !== 'all';
    $('dexGrid').hidden = dexTab !== 'all';
    if($('dexTools')) $('dexTools').hidden = dexTab !== 'all';
    $('swapWrap').hidden = !isSwap;
    $('collectionWrap').hidden = !isCollection;
    updateCollectionBadges();
    if(isCollection){
      $('dexSummary').textContent = Collections.total(S)+' / '+visibleBaseDolls().length+' 모음';
      renderCollections();
      return;
    }
    if(isSwap){ renderSwap(); return; }
    if($('dexSummary')) $('dexSummary').textContent = '';

    var filters = $('dexFilters');
    filters.innerHTML = '';
    /* 숨겨진(오픈 전) 시즌 기계 필터가 선택돼 있으면 전체로 돌린다 */
    var selM = MACHINE_BY[dexFilter];
    if(selM && selM.cat === 'season' && !seasonVisible(selM)) dexFilter = 'all';
    var pushReg = window.ClawPushMachines;
    var pushOpts = (pushReg ? pushReg.ids() : []).map(function(id){ return {id:id,label:pushReg.get(id).name}; });
    var opts = [{ id:'all', label:'전체' }, { id:'owned', label:'모은 인형' }].concat(pushOpts).concat(
      MACHINES.filter(function(m){ return !m.locked && m.pool.length && seasonVisible(m); }).map(function(m){
        return { id:m.id, label:(m.emoji ? m.emoji + ' ' : '') + m.short };
      })
    );
    if(GIFT_DOLLS.length) opts.push({ id:'gift', label:'🩷 기념' });
    opts.forEach(function(o){
      var b = el('button', 'dfilter' + (dexFilter === o.id ? ' on' : ''), o.label);
      b.addEventListener('click', function(){ dexFilter = o.id; if(o.id === 'owned') missingOnly = false; renderDex(); });
      filters.appendChild(b);
    });

    var toggle = el('button', 'dfilter' + (missingOnly ? ' on' : ''), '미보유만 보기');
    toggle.setAttribute('aria-pressed', String(missingOnly));
    toggle.addEventListener('click', function(){
      missingOnly = !missingOnly;
      if(missingOnly && dexFilter === 'owned') dexFilter = 'all';
      renderDex();
    });
    filters.appendChild(toggle);
    var giftOnly = (dexFilter === 'gift');
    var hasNew = dexHasNewFilter();
    var list = DOLLS.filter(function(d){
      if(dollHidden(d)) return false;
      if(!giftOnly && isGiftDoll(d.id)) return false;
      if(giftOnly && !isGiftDoll(d.id)) return false;
      if(missingOnly && foundOf(d.id)) return false;
      if(dexFilter === 'all' || giftOnly) return true;
      if(dexFilter === 'owned') return foundOf(d.id);
      var pm = pushReg && pushReg.get(dexFilter);
      if(pm) return (pm.dolls || []).indexOf(d.id) >= 0;
      var m = MACHINE_BY[dexFilter];
      return m && m.pool.indexOf(d) >= 0;
    }).filter(dexPass);
    /* 전체 보기에서는 기념 인형을 맨 끝 '기념' 구역에 따로 붙인다 — 기존 흐름을 끊지 않는다.
       새 필터가 켜져 있으면 기념 인형도 같은 조건으로 거르고, 맞는 게 있을 때만 구역을 연다. */
    var giftList = [];
    if(dexFilter === 'all'){
      giftList = GIFT_DOLLS.filter(function(d){ return !dollHidden(d); }).filter(dexPass);
      if(hasNew && missingOnly) giftList = giftList.filter(function(d){ return !foundOf(d.id); });
    }
    var shown = list.length + giftList.length;
    var collected = visibleBaseDolls().filter(function(d){ return foundOf(d.id); }).length;
    /* 기념 인형은 보통 도감 수에 넣지 않는다 — 기념 구역 머리에 따로 센다 */
    $('dexSummary').textContent = collected + ' / ' + visibleBaseDolls().length + ' 모음';

    var grid = $('dexGrid');
    grid.innerHTML = '';
    if(missingOnly && !list.length && !hasNew) grid.appendChild(el('p','','모두 수집했어요!'));
    if(hasNew && !shown) grid.appendChild(el('p','dex-empty','조건에 맞는 인형이 없어요'));
    if(giftOnly && list.length) grid.appendChild(giftHeadEl());
    list.forEach(function(d){ grid.appendChild(dexCardEl(d)); });
    if(dexFilter === 'all' && GIFT_DOLLS.length && (!hasNew || giftList.length)){
      grid.appendChild(giftHeadEl());
      (hasNew ? giftList : GIFT_DOLLS).forEach(function(d){ grid.appendChild(dexCardEl(d)); });
    }
    paintDexTools(shown, hasNew);
  }

  /* =========================================================
     식당
     ========================================================= */

  var DINER_ART = 'assets/renewal-v2/';
  var FOOD_MENU = [
    ['strawberry-milk', '딸기우유', 15, '01', 15, '알바 보상 +15%'],
    ['lemonade', '레몬에이드', 15, 'growth', 20, '정원 성장 속도 +20%'],
    ['hot-chocolate', '핫초코', 10, '03', 15, '인형 판매가 +15% (재료 판매 제외)'],
    ['toast', '버터 토스트', 20, '05', -5, '마이룸 가구 상점 구매 -5% (재료 상점·추천 특가·씨앗·음식·뽑기 제외)'],
    ['sandwich', '햄치즈 샌드위치', 20, 'seed', 10, '씨앗 미소모 확률 +10%p'],
    ['omelette', '오므라이스', 35, '16', -10, '가구 도안 제작 비용 -10% (장신구 제외)'],
    ['stew', '크림스튜', 25, '14', -10, '일반 재료 교환 비용 -10% (원석·도안·인형 제외)'],
    ['cutlet', '돈까스', 40, '07', 10, '인형 추가 획득 확률 +10%p'],
    ['hamburg', '함박스테이크', 30, '15', 20, '일반 재료 교환 1개 추가 확률 +20%p (거래당 1회 · 원석·도안·인형 제외)'],
    ['pancake', '팬케이크', 25, '12', 20, '정원 수확량 +20% (별빛 단추 제외)'],
    ['pudding', '푸딩', 15, '02', 10, '알바 보상 2배 확률 +10%p'],
    ['shortcake', '딸기 쇼트케이크', 40, '11', 2, '별빛 단추 추가 획득 확률 +2%p'],
    ['apple-pie', '애플파이', 20, '17', 20, '도안 분해 보상 +20%'],
    ['parfait', '파르페', 40, '19', 10, '도안 뽑기 별빛 보석 환급 확률 +10%p']
  ].map(function(row){
    return { id:row[0], name:row[1], price:row[2], effect:row[3], value:row[4], desc:row[5] };
  });

  function activeFood(now){
    var buff = S.foodBuff;
    return buff && buff.startedAt <= now && buff.expiresAt > now
      ? FOOD_MENU.find(function(food){ return food.id === buff.id; }) : null;
  }

  function foodArt(food){
    return '<img src="' + DINER_ART + food.id + '.png" alt="" draggable="false">';
  }

  function updateFoodStatus(){
    if(document.hidden) return;
    var now = Date.now();
    var food = activeFood(now);
    ['menuBuff', 'hudFood'].forEach(function(id){
      var host = $(id);
      if(!host) return;
      if(!food){
        /* 이미 비어 있으면 매초 다시 비우지 않는다 */
        if(!host.hidden || host.firstChild){ host.hidden = true; host.replaceChildren(); host.dataset.food = ''; host._foodText = ''; }
        return;
      }
      if(host.hidden) host.hidden = false;
      if(host.dataset.food !== food.id || !host.firstChild){
        host.innerHTML = foodArt(food) + '<span></span>';
        host.dataset.food = food.id;
        host._foodText = '';
      }
      var time = fmtClock(S.foodBuff.expiresAt - now);
      var text = id === 'menuBuff' ? food.name + ' · ' + food.desc + ' · ' + time : time;
      if(host._foodText !== text){ host.lastChild.textContent = text; host._foodText = text; }
      if(host.title !== food.desc) host.title = food.desc;
    });
  }

  function renderMenu(){
    /* 🌱 마을 식당 — 오늘의 메뉴 → 직접 요리(js/kitchen.js) */
    if(window.ClawKitchen && typeof window.ClawKitchen.renderMenu === 'function'){
      window.ClawKitchen.renderMenu();
      return;
    }
    var grid = $('menuGrid');
    if(grid) grid.replaceChildren();
    updateFoodStatus();
  }

  function showFoodDetail(food){
    /* 요리 상세·직접 조리·완성 확인은 kitchen.js 하나로 통한다.
       즉시 구매(buyTimedFood) 버튼은 더 이상 만들지 않는다. */
    if(window.ClawKitchen && typeof window.ClawKitchen.openDish === 'function'){
      window.ClawKitchen.openDish(typeof food === 'string' ? food : (food && food.id));
    }
  }

  function foodById(id){
    for(var i = 0; i < FOOD_MENU.length; i++) if(FOOD_MENU[i].id === id) return FOOD_MENU[i];
    return null;
  }

  setInterval(function(){ if(!document.hidden) updateFoodStatus(); }, 1000);

  function renderDinerHome(){
    updateFoodStatus();
  }

  /* ---------- 주방 알바 선택 ----------
     새 알바는 이 배열에 한 줄만 추가하면 선택 화면과 라우팅에 바로 붙는다. */
  var ALBA_JOBS = [
    { id:'potato', go:'potato', name:'감자 깎기',
      desc:'45초 동안 감자 껍질을 벗겨 코인을 벌어요',
      tags:['한 개 +2', '황금 +8', '필러'], art:'potato' },
    { id:'sandwich', go:'sandwich', name:'샌드위치 만들기',
      desc:'60초 안에 주문서대로 5접시를 완성해요',
      tags:['접시 +2~8', '완주 40~60'], art:'sandwich' },
    { id:'dish', go:'dish', name:'접시 정리',
      desc:'30초 동안 접시를 알맞은 곳에 정리해요',
      tags:['정답 +1', '황금 +5', '콤보 보너스'], art:'dish' }
  ];
  function albaArt(kind){
    if(kind === 'sandwich'){
      return '<img src="assets/minigame/sandwich/sandwich_icon.png" alt="" draggable="false">';
    }
    if(kind === 'dish'){
      return '<img src="assets/minigame/dish/dish_stack.png" alt="" draggable="false">';
    }
    return '<img src="' + DINER_ART + 'potato-basket.png" alt="" draggable="false">';
  }
  function renderAlba(){
    var host = $('albaList');
    if(!host) return;
    host.innerHTML = ALBA_JOBS.map(function(j){
      return '<button class="alba-card" type="button" data-alba="' + j.go + '">' +
          '<span class="alba-card-art" aria-hidden="true">' + albaArt(j.art) + '</span>' +
          '<span class="alba-card-body">' +
            '<b>' + j.name + '</b>' +
            '<small>' + j.desc + '</small>' +
            '<span class="alba-tags">' + j.tags.map(function(t){ return '<span>' + t + '</span>'; }).join('') + '</span>' +
          '</span>' +
          '<span class="alba-go">시작하기 ›</span>' +
        '</button>';
    }).join('');
    window.ClawMastery?.paint();
  }

  function renderWork(){
    if(!POT.active && !POT.complete){
      $('potatoMsg').textContent = '알바를 시작하면 감자가 나와요';
    }
    drawPotato();
    updatePeelBar();
  }

  /* 즉시 구매 경로 차단 — 마을 식당은 직접 조리(js/kitchen.js)만 쓴다.
     완성된 조리 세션의 결제는 kitchen.js 가 commitProfile 로 한 번에 저장한다. */
  function buyMenu(food){
    return false;
  }

  /* kitchen.js 가 만든 "새 프로필"을 한 번에 저장한다.
     · 저장(Store.set)이 성공한 뒤에만 메모리 S 와 지갑·버프 UI 를 바꾼다.
     · 실패하면 S 도 저장소도 그대로 — 비용·버프가 남지 않는다. */
  function commitProfile(next){
    if(!next || typeof next !== 'object') return false;
    if(window.ClawKitchenCore && window.ClawKitchenCore.profileCoinsHealthy &&
       !window.ClawKitchenCore.profileCoinsHealthy(next)) return false;
    var ok = false;
    try { ok = Store.set('profile', next); } catch(e){ ok = false; }
    if(!ok) return false;
    Object.assign(S, next);
    try { updateWallet(); } catch(e){}
    try { updateFoodStatus(); } catch(e){}
    try {
      if(currentScreen === 'menu' && window.ClawKitchen && window.ClawKitchen.renderMenu) window.ClawKitchen.renderMenu();
    } catch(e){}
    return true;
  }

  /* =========================================================
     감자 깎기 알바 — 도마 위에서 껍질을 벗긴다
     ========================================================= */
  var POT = {
    active:false, left:0, timer:null, kind:'normal', peeled:0, total:100,
    paths:[], curPath:null, pile:[], fx:[], specks:[], eyes:[], smudge:[],
    cov:null, inBody:null, need:0, have:0, cw:0, ch:0,
    x:0, y:0, rx:0, ry:0, rot:0, complete:false, earned:0,
    GW:46, GH:36,
    dragging:false, lastX:0, lastY:0, msg:'', raf:null, lastT:0,
    px:-999, py:-999, ang:-0.5, hover:false, swish:0, t:0,
    xpSession:'', xpSid:0          /* 알바 성과 XP 서버 세션 토큰 · 늦은 응답 가드 */
  };
  function potSize(){
    var rect = potCanvas.getBoundingClientRect();
    var W = Math.max(220, Math.round(rect.width));
    var H = Math.max(160, Math.round(rect.height));
    var d = Math.min(window.devicePixelRatio || 1, 2);
    if(potCanvas.width !== Math.round(W*d) || potCanvas.height !== Math.round(H*d)){
      potCanvas.width = Math.round(W*d); potCanvas.height = Math.round(H*d);
    }
    potCtx.setTransform(d,0,0,d,0,0);
    POT.cw = W; POT.ch = H;
    return { W:W, H:H };
  }

  /* ---------- 감자 모양 3종 (알감자 · 길쭉이 · 못난이) ---------- */
  function makeShape(i){
    var p1 = Math.random()*6.283, p2 = Math.random()*6.283, p3 = Math.random()*6.283;
    if(i === 0) return { i:0, w1:0.022, w2:0.014, w3:0.008, p1:p1, p2:p2, p3:p3, ax:1.00, ay:0.94 };
    if(i === 1) return { i:1, w1:0.032, w2:0.020, w3:0.010, p1:p1, p2:p2, p3:p3, ax:1.15, ay:0.70 };
    return { i:2, w1:0.088, w2:0.062, w3:0.034, p1:p1, p2:p2, p3:p3, ax:0.98, ay:0.88 };
  }
  function shapeMul(a){
    var c = POT.shapeCfg;
    if(!c) return 1;
    return 1 + c.w1*Math.sin(3*a + c.p1) + c.w2*Math.cos(5*a + c.p2) + c.w3*Math.sin(7*a + c.p3);
  }
  function insideShape(lx, ly){
    var d = Math.hypot(lx, ly);
    if(d > 1.4) return false;
    return d <= shapeMul(Math.atan2(ly, lx)) + 0.015;
  }

  function potPath(c, x, y, rx, ry, rot){
    c.save();
    c.translate(x, y); c.rotate(rot);
    c.beginPath();
    var n = 40;
    for(var i=0;i<=n;i++){
      var a = i/n*Math.PI*2;
      var wob = shapeMul(a);
      var px = Math.cos(a)*rx*wob, py = Math.sin(a)*ry*wob;
      if(i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
    c.restore();
  }
  function wobblePath(c, rx, ry){
    c.beginPath();
    var n = 40;
    for(var i=0;i<=n;i++){
      var a = i/n*Math.PI*2;
      var wob = shapeMul(a);
      var px = Math.cos(a)*rx*wob, py = Math.sin(a)*ry*wob;
      if(i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
  }
  function rrect(c, x, y, w, h, r){
    r = Math.min(r, w/2, h/2);
    c.beginPath();
    c.moveTo(x+r, y);
    c.arcTo(x+w, y, x+w, y+h, r);
    c.arcTo(x+w, y+h, x, y+h, r);
    c.arcTo(x, y+h, x, y, r);
    c.arcTo(x, y, x+w, y, r);
    c.closePath();
  }

  /* 주방 팔레트 — 라이트(낮 주방) / 다크(밤 주방) */
  function potPalette(){
    var light = document.documentElement.getAttribute('data-theme') === 'light';
    if(light){
      return {
        wall1:'#ffeacb', wall2:'#ffdcb2', stripe:'rgba(255,255,255,.28)', tile:'rgba(206,148,96,.18)',
        shelf:'#fff6e6', shelfLine:'#d9a970',
        counter1:'#fff4e4', counter2:'#f4dfc8', counterEdge:'#d8b693', counterGrain:'rgba(178,138,104,.30)',
        board1:'#e6b273', board2:'#c48843', boardEdge:'#8a5a22', grain:'rgba(88,48,12,.30)',
        shadow:'rgba(96,52,16,.20)', hole:'rgba(120,74,32,.5)'
      };
    }
    return {
      wall1:'#3b2450', wall2:'#291737', stripe:'rgba(255,255,255,.04)', tile:'rgba(255,255,255,.055)',
      shelf:'#573a68', shelfLine:'#241334',
      counter1:'#63424c', counter2:'#432a33', counterEdge:'#24141c', counterGrain:'rgba(0,0,0,.26)',
      board1:'#9c6e4e', board2:'#744c34', boardEdge:'#2a1a14', grain:'rgba(20,8,10,.45)',
      shadow:'rgba(0,0,0,.45)', hole:'rgba(8,3,6,.7)'
    };
  }

  function drawJar(c, x, y, r, col, p){
    c.save();
    c.fillStyle = col; c.strokeStyle = 'rgba(70,40,20,.5)'; c.lineWidth = 1.4;
    rrect(c, x-r, y-r*1.8, r*2, r*1.8, 3); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.45)';
    rrect(c, x-r, y-r*2.1, r*2, r*0.42, 2); c.fill(); c.stroke();
    c.restore();
  }

  function drawKitchen(c, W, H, p){
    /* 벽 */
    var wg = c.createLinearGradient(0,0,0,H*0.52);
    wg.addColorStop(0, p.wall1); wg.addColorStop(1, p.wall2);
    c.fillStyle = wg; c.fillRect(0,0,W,H*0.52);
    /* 벽지 세로 줄 */
    c.fillStyle = p.stripe;
    for(var x=8; x<W; x+=26) c.fillRect(x, 0, 11, H*0.52);
    /* 벽 타일 */
    c.strokeStyle = p.tile; c.lineWidth = 1.4;
    for(var ty=H*0.17; ty<H*0.52; ty+=17){
      c.beginPath(); c.moveTo(0,ty); c.lineTo(W,ty); c.stroke();
    }
    for(var tx=0; tx<W; tx+=34){
      c.beginPath(); c.moveTo(tx,H*0.17); c.lineTo(tx,H*0.52); c.stroke();
    }
    /* 선반 */
    c.fillStyle = p.shelf;
    rrect(c, W*0.045, H*0.105, W*0.30, 5, 2.5); c.fill();
    c.strokeStyle = p.shelfLine; c.lineWidth = 1.2; c.stroke();
    drawJar(c, W*0.105, H*0.105, 7, '#e08a72', p);
    drawJar(c, W*0.185, H*0.105, 6, '#8fc9a6', p);
    drawJar(c, W*0.255, H*0.105, 5.2, '#ffcf8a', p);
    /* 걸이 고리 + 행주 */
    c.strokeStyle = p.shelfLine; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(W*0.44, H*0.02); c.lineTo(W*0.44, H*0.11); c.stroke();
    c.fillStyle = '#ffd9e6'; c.strokeStyle = 'rgba(150,80,110,.5)'; c.lineWidth = 1.2;
    rrect(c, W*0.415, H*0.11, W*0.05, H*0.10, 3); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(150,80,110,.35)';
    for(var k=1;k<4;k++){
      c.beginPath(); c.moveTo(W*0.418, H*(0.11+k*0.025)); c.lineTo(W*0.462, H*(0.11+k*0.025)); c.stroke();
    }
    /* 카운터 */
    var cg = c.createLinearGradient(0, H*0.50, 0, H);
    cg.addColorStop(0, p.counter1); cg.addColorStop(0.5, p.counter2); cg.addColorStop(1, p.counterEdge);
    c.fillStyle = cg; c.fillRect(0, H*0.50, W, H*0.50);
    /* 대리석 결 */
    c.save(); c.strokeStyle = p.counterGrain; c.lineCap = 'round';
    for(var i=0;i<3;i++){
      var yy = H*0.575 + i*H*0.105;
      c.lineWidth = i%2 ? 1.1 : 1.9; c.globalAlpha = .45;
      c.beginPath(); c.moveTo(-6, yy);
      c.bezierCurveTo(W*0.25, yy-5, W*0.55, yy+6, W, yy-2);
      c.stroke();
    }
    c.globalAlpha = .3; c.fillStyle = p.counterGrain;
    for(var v=0; v<26; v++){
      var vx = (v*97 % W), vy = H*0.54 + (v*53 % Math.round(H*0.3));
      c.beginPath(); c.arc(vx, vy, 0.9 + (v%3)*0.4, 0, 6.2832); c.fill();
    }
    c.restore();
    /* 카운터 앞턱 */
    c.save(); c.fillStyle = 'rgba(0,0,0,.14)';
    c.fillRect(0, H*0.885, W, H*0.115); c.restore();
    c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(0, H*0.885); c.lineTo(W, H*0.885); c.stroke();
  }

  function drawBoard(c, W, H, p){
    var bx = W*0.09, bw = W*0.82, by = H*0.225, bh = H*0.60, r = 18;
    /* 그림자 */
    c.save(); c.globalAlpha = .85; c.fillStyle = p.shadow;
    c.beginPath(); c.ellipse(W/2, by+bh+7, bw*0.46, 9.5, 0, 0, 6.2832); c.fill(); c.restore();
    /* 보드 몸 */
    var g = c.createLinearGradient(0, by, 0, by+bh);
    g.addColorStop(0, p.board1); g.addColorStop(.55, p.board2); g.addColorStop(1, p.boardEdge);
    c.fillStyle = g; rrect(c, bx, by, bw, bh, r); c.fill();
    c.strokeStyle = p.boardEdge; c.lineWidth = 2.4; c.stroke();

    c.save();
    rrect(c, bx+1, by+1, bw-2, bh-2, r-1); c.clip();
    /* 나뭇결 */
    c.strokeStyle = p.grain; c.lineCap = 'round';
    for(var i=0;i<8;i++){
      c.lineWidth = i%3 === 0 ? 2.1 : 1.2;
      c.globalAlpha = .3 + (i%3)*0.12;
      var yy = by + bh*(0.08 + i*0.108);
      c.beginPath(); c.moveTo(bx-4, yy);
      c.bezierCurveTo(bx+bw*0.28, yy+4, bx+bw*0.58, yy-5, bx+bw+4, yy+2.5);
      c.stroke();
    }
    /* 옹이 */
    c.globalAlpha = .3; c.lineWidth = 1.6;
    c.beginPath(); c.ellipse(bx+bw*0.74, by+bh*0.30, 10, 5.5, .25, 0, 6.2832); c.stroke();
    c.beginPath(); c.ellipse(bx+bw*0.30, by+bh*0.78, 7, 4, -.2, 0, 6.2832); c.stroke();
    /* 사용감 — 칼자국 */
    c.globalAlpha = .25; c.strokeStyle = p.grain; c.lineWidth = 1.1;
    for(var j=0;j<6;j++){
      var sx = bx + bw*(0.18 + j*0.12), sy = by + bh*(0.62 + (j%3)*0.08);
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx+8, sy+2); c.stroke();
    }
    c.restore();

    /* 테두리 하이라이트 */
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1.8;
    rrect(c, bx+3, by+3, bw-6, bh-6, r-4); c.stroke();
    /* 손잡이 구멍 */
    c.fillStyle = p.hole;
    c.beginPath(); c.arc(bx+22, by+bh*0.5, 6.5, 0, 6.2832); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 1.3;
    c.beginPath(); c.arc(bx+22, by+bh*0.5-1, 6.5, 3.4, 6.0); c.stroke();
    return { bx:bx, by:by, bw:bw, bh:bh };
  }

  function potSkin(kind){
    if(kind === 'golden') return {
      s1:'#ffe89a', s2:'#e9b83c', s3:'#a9741a',
      speck:'120,80,10', speckA:.42, eye:'#8a5c10',
      flesh1:'#fffbe0', flesh2:'#f4dd9c', edge:'120,80,10', outline:'rgba(120,80,10,.5)'
    };
    if(kind === 'rotten') return {
      s1:'#aab26c', s2:'#7d8446', s3:'#4e5626',
      speck:'40,48,16', speckA:.55, eye:'#333b16',
      flesh1:'#e9eec4', flesh2:'#c9cf92', edge:'48,56,20', outline:'rgba(38,46,14,.55)'
    };
    return {
      s1:'#e3b47a', s2:'#c1843f', s3:'#8a5222',
      speck:'88,50,16', speckA:.5, eye:'#63390f',
      flesh1:'#fff6cc', flesh2:'#f0dda0', edge:'110,64,20'
    };
  }

  function newPotato(){
    var sz = potSize();
    var r = Math.random();
    POT.kind = r < 0.12 ? 'rotten' : (r < 0.24 ? 'golden' : 'normal');
    POT.peeled = 0;
    POT.complete = false;
    POT.paths = []; POT.curPath = null; POT.lastPoint = null;
    POT.pile = [];
    POT.fx = [];
    POT.swish = 0;
    /* 모양은 0 → 1 → 2 순서로 돌아가며 나온다 (시작은 랜덤) */
    if(typeof POT.shapeSeq !== 'number') POT.shapeSeq = Math.floor(Math.random()*3);
    POT.shapeCfg = makeShape(POT.shapeSeq % 3);
    POT.shapeSeq = (POT.shapeSeq + 1) % 3;
    var base = Math.min(sz.W*0.195, 86);
    POT.rx = base * POT.shapeCfg.ax;
    POT.ry = base * POT.shapeCfg.ay;
    POT.x = sz.W/2 + rnd(-sz.W*0.03, sz.W*0.03);
    POT.y = sz.H*0.66;
    POT.rot = rnd(-0.18, 0.18);
    POT.total = 100;
    buildCoverage(sz.W, sz.H);
    /* 흙 묻은 껍질 반점 — 감자마다 새로 */
    POT.specks = [];
    for(var i=0;i<48;i++){
      var a = Math.random()*Math.PI*2, rr = Math.sqrt(Math.random())*0.92;
      POT.specks.push({
        x: Math.cos(a)*rr, y: Math.sin(a)*rr*0.84,
        r: 0.012 + Math.random()*0.055, a: .22 + Math.random()*0.55
      });
    }
    /* 흙이 묻은 넓은 얼룩 */
    POT.smudge = [];
    for(var k=0;k<4;k++){
      var a2 = Math.random()*Math.PI*2, r2 = 0.25 + Math.random()*0.55;
      POT.smudge.push({ x: Math.cos(a2)*r2, y: Math.sin(a2)*r2*0.8, r: 0.18 + Math.random()*0.16 });
    }
    /* 감자 눈(싹 자국) */
    POT.eyes = [];
    var eyePos = [[-0.52,0.20],[-0.22,-0.46],[0.18,0.42],[0.48,0.02],[0.06,-0.16],[-0.36,0.52]];
    eyePos.forEach(function(q){
      POT.eyes.push({ x:q[0]*(1+Math.random()*0.05), y:q[1]*(1+Math.random()*0.05), s: .055+Math.random()*0.03 });
    });
    POT.tipsShown = POT.tipsShown || {};
    POT.msg = '';
    if(!POT.tipsShown[POT.kind]){
      POT.tipsShown[POT.kind] = true;
      POT.msg = POT.kind === 'rotten' ? '썩은 감자예요 · 버리기로 치워 주세요'
              : POT.kind === 'golden' ? '황금 감자! 끝까지 깎으면 +8 코인'
              : '필러로 문질러 껍질을 벗겨 보세요';
    }
    $('potatoMsg').textContent = POT.msg;
    $('btnThrow').disabled = POT.kind !== 'rotten';
    drawPotato(); updatePeelBar();
  }

  /* ---------- 껍질이 벗겨진 면적(%) — 칠한 자리를 격자로 세어 본다 ---------- */
  var COVER_DONE = 75;      /* 껍질 75% 이상 벗겨야 완성 */
  function buildCoverage(W, H){
    var GW = POT.GW, GH = POT.GH;
    POT.cov = new Uint8Array(GW * GH);
    POT.inBody = new Uint8Array(GW * GH);
    POT.need = 0; POT.have = 0;
    var cos = Math.cos(-POT.rot), sin = Math.sin(-POT.rot);
    for(var gy=0; gy<GH; gy++){
      for(var gx=0; gx<GW; gx++){
        var cx = (gx + 0.5) / GW * W, cy = (gy + 0.5) / GH * H;
        var dx = cx - POT.x, dy = cy - POT.y;
        var lx = (dx*cos - dy*sin) / POT.rx, ly = (dx*sin + dy*cos) / POT.ry;
        if(insidePotato(lx, ly)){ POT.inBody[gy*GW + gx] = 1; POT.need++; }
      }
    }
    POT.peeled = 0;
  }
  function markCoverage(x, y, w){
    if(!POT.inBody || !POT.need) return;
    var GW = POT.GW, GH = POT.GH, W = POT.cw, H = POT.ch;
    var r = w * 0.72;
    var gx0 = Math.max(0, Math.floor((x - r) / W * GW));
    var gx1 = Math.min(GW - 1, Math.floor((x + r) / W * GW));
    var gy0 = Math.max(0, Math.floor((y - r) / H * GH));
    var gy1 = Math.min(GH - 1, Math.floor((y + r) / H * GH));
    for(var gy=gy0; gy<=gy1; gy++){
      for(var gx=gx0; gx<=gx1; gx++){
        var i = gy*GW + gx;
        if(!POT.inBody[i] || POT.cov[i]) continue;
        var cx = (gx + 0.5) / GW * W, cy = (gy + 0.5) / GH * H;
        if(Math.hypot(cx - x, cy - y) <= r){ POT.cov[i] = 1; POT.have++; }
      }
    }
    POT.peeled = POT.have / POT.need * 100;
  }

  function updatePeelBar(){
    var pct = POT.kind === 'rotten' ? 0 : Math.min(100, POT.peeled);
    $('peelBar').style.width = pct + '%';
    $('potatoScore').textContent = '손질 ' + (POT.count || 0) + '개 · ' + POT.earned + '코인';
  }

  /* ---------- 껍질 조각(말린 리본) ---------- */
  function drawCurl(c, x, y, r, rot, col, hi){
    c.save(); c.translate(x, y); c.rotate(rot);
    c.lineCap = 'round';
    c.strokeStyle = col; c.lineWidth = Math.max(1.8, r*0.46);
    c.beginPath(); c.arc(0, 0, r, Math.PI*0.12, Math.PI*1.35); c.stroke();
    c.globalAlpha = .55;
    c.strokeStyle = hi; c.lineWidth = Math.max(0.8, r*0.14);
    c.beginPath(); c.arc(0, 0, r*0.98, Math.PI*0.35, Math.PI*0.9); c.stroke();
    c.globalAlpha = 1;
    c.restore();
  }

  /* 껍질이 벗겨진 자리 — 필러가 지나간 길을 따라 이어진 띠 */
  function drawPeelPath(c, pth, color, grow){
    var pts = pth.pts;
    if(!pts || !pts.length) return;
    c.strokeStyle = color;
    c.lineWidth = Math.max(1.5, pth.w + (grow || 0));
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath();
    var x0 = pts[0].x - POT.x, y0 = pts[0].y - POT.y;
    c.moveTo(x0, y0);
    if(pts.length === 1){ c.lineTo(x0 + 0.4, y0 + 0.4); }
    else {
      for(var i=1;i<pts.length;i++){
        var x = pts[i].x - POT.x, y = pts[i].y - POT.y;
        c.lineTo(x, y);
      }
    }
    c.stroke();
  }
  function addPeelPoint(x, y, w){
    if(!POT.curPath || POT.curPath.pts.length >= 46){
      POT.curPath = { w: w, pts: [] };
      POT.paths.push(POT.curPath);
      if(POT.paths.length > 46) POT.paths.shift();
      var prev = POT.lastPoint;
      if(prev) POT.curPath.pts.push({ x: prev.x, y: prev.y });
    }
    POT.curPath.pts.push({ x: x, y: y });
    POT.lastPoint = { x: x, y: y };
  }

  /* ---------- 필러 ---------- */
  function drawPeeler(c, x, y, ang){
    c.save();
    c.translate(x, y); c.rotate(ang);
    c.scale(2.0, 2.0);
    c.globalAlpha = .97;
    /* 그림자 */
    c.fillStyle = 'rgba(60,30,10,.18)';
    c.beginPath(); c.ellipse(8, 8, 20, 7, 0, 0, 6.2832); c.fill();
    /* 손잡이 */
    var hg = c.createLinearGradient(0,-5,0,6);
    hg.addColorStop(0, '#a8ecd0'); hg.addColorStop(1, '#54b291');
    c.fillStyle = hg; c.strokeStyle = '#2f7a62'; c.lineWidth = 1.6;
    rrect(c, 8, -5.4, 20, 10.8, 5.4); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 1.2;
    for(var i=0;i<2;i++){
      c.beginPath(); c.moveTo(15+i*5, -3.4); c.lineTo(15+i*5, 3.4); c.stroke();
    }
    /* 목 */
    c.fillStyle = '#cfd8de'; c.strokeStyle = '#5f6d78'; c.lineWidth = 1.5;
    rrect(c, 3, -3.4, 7, 6.8, 2); c.fill(); c.stroke();
    /* 날 머리 */
    var bl = c.createLinearGradient(-12,-6,0,6);
    bl.addColorStop(0, '#eef4f8'); bl.addColorStop(.55, '#c3d0d8'); bl.addColorStop(1, '#96a6b2');
    c.fillStyle = bl; c.strokeStyle = '#5f6d78'; c.lineWidth = 1.7;
    c.beginPath();
    c.moveTo(1, -6.2); c.lineTo(-9, -6.2); c.quadraticCurveTo(-13.5, 0, -9, 6.2); c.lineTo(1, 6.2);
    c.quadraticCurveTo(3.5, 0, 1, -6.2);
    c.closePath(); c.fill(); c.stroke();
    /* 날 구멍 */
    c.fillStyle = '#5f6d78';
    c.beginPath(); c.ellipse(-6.4, 0, 3.4, 2.3, 0, 0, 6.2832); c.fill();
    /* 칼날 하이라이트 */
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.3;
    c.beginPath(); c.moveTo(-1.6,-4.6); c.quadraticCurveTo(-3.2,0,-1.6,4.6); c.stroke();
    c.restore();
  }

  function ensureBg(W, H, d){
    var light = document.documentElement.getAttribute('data-theme') === 'light';
    var key = W + 'x' + H + (light ? 'L' : 'D');
    if(POT.bg && POT.bgKey === key) return;
    var cv = document.createElement('canvas');
    cv.width = Math.round(W*d); cv.height = Math.round(H*d);
    var cx = cv.getContext('2d');
    cx.setTransform(d,0,0,d,0,0);
    var p = potPalette();
    drawKitchen(cx, W, H, p);
    drawBoard(cx, W, H, p);
    POT.bg = cv; POT.bgKey = key;
  }

  var potArt = {};
  ['round', 'long', 'irregular'].forEach(function(shape){
    ['raw', 'peeled', 'gold_raw', 'gold_peeled', 'rotten'].forEach(function(kind){
      loadPotArt('potato_' + shape + '_' + kind);
    });
  });
  loadPotArt('potato-kitchen', 'webp');
  loadPotArt('peeler');
  ['normal', 'golden'].forEach(function(kind){
    for(var i = 0; i < (kind === 'golden' ? 3 : 5); i++) loadPotArt('peel-' + kind + '-' + i);
  });

  function loadPotArt(name, ext){
    var img = new Image();
    img.src = DINER_ART + name + '.' + (ext || 'png');
    potArt[name] = img;
  }

  function potSprite(peeled){
    var shape = ['round', 'long', 'irregular'][POT.shapeCfg.i];
    var kind = POT.kind === 'rotten' ? 'rotten' :
      (POT.kind === 'golden' ? 'gold_' : '') + (peeled ? 'peeled' : 'raw');
    return potArt['potato_' + shape + '_' + kind];
  }

  function potArtReady(img){
    return img && img.complete && img.naturalWidth;
  }

  function insidePotato(x, y){
    var art = potSprite(false);
    if(!potArtReady(art)) return insideShape(x, y);
    if(Math.abs(x) >= 1 || Math.abs(y) >= 1) return false;
    if(!art.hitMask){
      var canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      var c = canvas.getContext('2d');
      c.drawImage(art, 0, 0, 64, 64);
      art.hitMask = c.getImageData(0, 0, 64, 64).data;
    }
    var col = Math.floor((x + 1) * 32), row = Math.floor((y + 1) * 32);
    return art.hitMask[(row * 64 + col) * 4 + 3] >= 96;
  }

  function drawPotSprite(c){
    var raw = potSprite(false);
    var flesh = potSprite(true);
    if(!potArtReady(raw) || !potArtReady(flesh)) return false;
    var layer = POT.peelLayer || (POT.peelLayer = document.createElement('canvas'));
    var size = Math.ceil(Math.max(POT.rx, POT.ry) * 2 + 8);
    if(layer.width !== size || layer.height !== size) layer.width = layer.height = size;
    var mask = layer.getContext('2d');
    var center = size / 2;
    mask.clearRect(0, 0, size, size);
    mask.save();
    mask.translate(center, center);
    mask.drawImage(raw, -POT.rx, -POT.ry, POT.rx * 2, POT.ry * 2);
    if(POT.kind !== 'rotten'){
      mask.globalCompositeOperation = 'source-atop';
      if(POT.complete){
        mask.drawImage(flesh, -POT.rx, -POT.ry, POT.rx * 2, POT.ry * 2);
      }else if(POT.paths.length){
        var cut = POT.cutLayer || (POT.cutLayer = document.createElement('canvas'));
        if(cut.width !== size || cut.height !== size) cut.width = cut.height = size;
        var brush = cut.getContext('2d');
        brush.clearRect(0, 0, size, size);
        brush.save();
        brush.translate(center, center);
        brush.lineCap = brush.lineJoin = 'round';
        POT.paths.forEach(function(path){ drawPeelPath(brush, path, '#fff', 0); });
        brush.globalCompositeOperation = 'source-in';
        brush.drawImage(flesh, -POT.rx, -POT.ry, POT.rx * 2, POT.ry * 2);
        brush.restore();
        mask.drawImage(cut, -center, -center);
      }
    }
    mask.restore();
    c.drawImage(layer, -center, -center);
    return true;
  }

  function drawPeelSprite(c, particle){
    var art = potArt[particle.art];
    if(!potArtReady(art)){
      drawCurl(c, particle.x, particle.y, particle.r, particle.rot, particle.col, particle.hi);
      return;
    }
    c.save();
    c.translate(particle.x, particle.y);
    c.rotate(particle.rot);
    var h = particle.r * art.height / art.width;
    c.drawImage(art, -particle.r, -h, particle.r * 2, h * 2);
    c.restore();
  }

  /* ---------- 메인 드로잉 ---------- */
  function drawPotato(){
    var sz = potSize();
    var W = sz.W, H = sz.H, c = potCtx;
    var d = Math.min(window.devicePixelRatio||1,2);
    c.setTransform(d,0,0,d,0,0);
    c.clearRect(0,0,W,H);

    /* 배경(주방 + 도마)은 한 번만 그려 두고 매 프레임 복사한다 */
    var p = potPalette();
    var kitchen = potArt['potato-kitchen'];
    if(potArtReady(kitchen)){
      c.save();
      if(document.documentElement.dataset.theme === 'dark') c.filter = 'brightness(.64)';
      var scale = Math.min(W / kitchen.width, H / kitchen.height);
      var width = kitchen.width * scale, height = kitchen.height * scale;
      c.drawImage(kitchen, (W - width) / 2, (H - height) / 2, width, height);
      c.restore();
    }else{
      ensureBg(W, H, d);
      c.drawImage(POT.bg, 0, 0, W, H);
    }

    if(!POT.rx){
      if(!POT.shapeCfg) POT.shapeCfg = makeShape(0);
      var base0 = Math.min(W*0.195, 86);
      POT.rx = base0*POT.shapeCfg.ax; POT.ry = base0*POT.shapeCfg.ay;
      POT.x = W/2; POT.y = H*0.66; POT.rot = -0.06;
    }

    /* 도마 위 껍질 더미 (감자 뒤) */
    var sk = potSkin(POT.kind);
    POT.pile.forEach(function(q){
      drawPeelSprite(c, q);
    });

    /* 감자 그림자 */
    c.save(); c.globalAlpha = .3; c.fillStyle = p.shadow;
    c.beginPath(); c.ellipse(POT.x + POT.rx*0.06, POT.y + POT.ry*0.92, POT.rx*0.95, POT.ry*0.34, 0, 0, 6.2832); c.fill();
    c.restore();

    var idle = (!POT.active && POT.peeled === 0 && !POT.complete);
    if(idle) c.globalAlpha = 0.9;

    /* 몸통 + 껍질 */
    c.save();
    c.translate(POT.x, POT.y); c.rotate(POT.rot);
    if(!drawPotSprite(c)){
    wobblePath(c, POT.rx, POT.ry);
    var g = c.createRadialGradient(-POT.rx*0.34, -POT.ry*0.42, 3, 0, 0, POT.rx*1.25);
    g.addColorStop(0, sk.s1); g.addColorStop(.55, sk.s2); g.addColorStop(1, sk.s3);
    c.fillStyle = g; c.fill();
    /* 윤곽 — 도마 위에서 또렷하게 */
    c.strokeStyle = sk.outline; c.lineWidth = 1.8; c.lineJoin = 'round'; c.stroke();

    c.save(); wobblePath(c, POT.rx, POT.ry); c.clip();

    /* 흙 얼룩 */
    (POT.smudge || []).forEach(function(m){
      var dg = c.createRadialGradient(m.x*POT.rx, m.y*POT.ry, 1, m.x*POT.rx, m.y*POT.ry, m.r*POT.rx);
      dg.addColorStop(0, 'rgba(' + sk.speck + ',.26)');
      dg.addColorStop(1, 'rgba(' + sk.speck + ',0)');
      c.fillStyle = dg;
      c.beginPath(); c.arc(m.x*POT.rx, m.y*POT.ry, m.r*POT.rx, 0, 6.2832); c.fill();
    });

    /* 흙 반점 */
    POT.specks.forEach(function(s){
      c.globalAlpha = s.a * sk.speckA;
      c.fillStyle = 'rgb(' + sk.speck + ')';
      c.beginPath();
      c.ellipse(s.x*POT.rx, s.y*POT.ry, s.r*POT.rx, s.r*POT.ry*0.8, s.x*2, 0, 6.2832);
      c.fill();
    });
    c.globalAlpha = 1;

    /* 감자 눈 — 껍질에 패인 자국 */
    POT.eyes.forEach(function(e){
      var ex = e.x*POT.rx, ey = e.y*POT.ry, er = e.s*POT.rx;
      c.globalAlpha = .55; c.fillStyle = 'rgb(' + sk.speck + ')';
      c.beginPath(); c.ellipse(ex, ey, er*1.25, er*0.72, .5, 0, 6.2832); c.fill();
      c.globalAlpha = .8;
      c.beginPath(); c.ellipse(ex - er*0.4, ey - er*0.12, er*0.34, er*0.24, .5, 0, 6.2832); c.fill();
      c.beginPath(); c.ellipse(ex + er*0.35, ey + er*0.2, er*0.28, er*0.2, .5, 0, 6.2832); c.fill();
      c.globalAlpha = 1;
    });

    /* 아래쪽 그늘 + 위쪽 하이라이트 */
    var sh = c.createRadialGradient(POT.rx*0.35, POT.ry*0.55, POT.rx*0.1, POT.rx*0.2, POT.ry*0.5, POT.rx*1.15);
    sh.addColorStop(0, 'rgba(60,26,6,.30)'); sh.addColorStop(1, 'rgba(60,26,6,0)');
    c.fillStyle = sh; c.fillRect(-POT.rx*1.3, -POT.ry*1.3, POT.rx*2.6, POT.ry*2.6);
    var hi = c.createRadialGradient(-POT.rx*0.35, -POT.ry*0.45, 2, -POT.rx*0.3, -POT.ry*0.4, POT.rx*0.95);
    hi.addColorStop(0, 'rgba(255,255,255,.32)'); hi.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = hi; c.fillRect(-POT.rx*1.3, -POT.ry*1.3, POT.rx*2.6, POT.ry*2.6);
    c.restore();

    /* 껍질 벗긴 자리 — 필러가 지나간 길 */
    c.save(); wobblePath(c, POT.rx, POT.ry); c.clip();
    c.lineCap = 'round'; c.lineJoin = 'round';
    POT.paths.forEach(function(pth){
      drawPeelPath(c, pth, 'rgba(' + sk.edge + ',.5)', 3.4);
    });
    POT.paths.forEach(function(pth){
      drawPeelPath(c, pth, sk.flesh2, 0);
    });
    POT.paths.forEach(function(pth){
      drawPeelPath(c, pth, sk.flesh1, -pth.w*0.45);
    });
    c.restore();
    }
    /* 얼굴은 그림(스프라이트) 위에도 그린다 — 그림 파일에 표정이 없어서 눈·입이 사라지면 감자가 밋밋해진다 */
    drawPotatoFace(c, POT.kind, POT.rx, POT.ry);
    c.restore();

    /* 썩은 감자 냄새 + 파리 */
    if(POT.kind === 'rotten'){
      c.save();
      c.strokeStyle = 'rgba(140,180,110,.55)'; c.lineWidth = 2; c.lineCap = 'round';
      for(var s2=0;s2<2;s2++){
        var ph = (POT.t/700 + s2*0.9) % 1;
        var sx0 = POT.x + (s2 ? POT.rx*0.55 : -POT.rx*0.6);
        c.globalAlpha = 0.6*(1-ph);
        c.beginPath();
        for(var k=0;k<14;k++){
          var ky = POT.y - POT.ry*0.9 - ph*POT.ry*0.9 - k*2.2;
          var kx = sx0 + Math.sin(k*0.8 + POT.t/260)*4;
          if(k===0) c.moveTo(kx, ky); else c.lineTo(kx, ky);
        }
        c.stroke();
      }
      var fa = POT.t/420;
      var fx = POT.x + Math.cos(fa)*POT.rx*1.35;
      var fy = POT.y - POT.ry*0.75 + Math.sin(fa*1.6)*7;
      c.globalAlpha = .85;
      c.fillStyle = '#2c2c34';
      c.beginPath(); c.ellipse(fx, fy, 2.6, 2, 0, 0, 6.2832); c.fill();
      c.strokeStyle = 'rgba(230,240,255,.7)'; c.lineWidth = 0.9;
      c.beginPath(); c.moveTo(fx-1, fy-1.6); c.lineTo(fx-3, fy-4); c.moveTo(fx+1, fy-1.6); c.lineTo(fx+3, fy-4); c.stroke();
      c.restore();
    }

    /* 완성 반짝임 */
    if(POT.complete){
      c.save(); c.globalAlpha = .9;
      sparkle(c, POT.x - POT.rx*0.7, POT.y - POT.ry*0.8, 9, '#fff8c0');
      sparkle(c, POT.x + POT.rx*0.8, POT.y - POT.ry*0.3, 7, '#ffffff');
      sparkle(c, POT.x - POT.rx*0.2, POT.y + POT.ry*0.8, 6, '#fff0a0');
      c.restore();
    }

    /* 떨어지는 껍질 조각 */
    POT.fx.forEach(function(f2){
      var a = Math.min(1, f2.life/220);
      c.save(); c.globalAlpha = a;
      drawPeelSprite(c, f2);
      c.restore();
    });

    if(POT.hover && !POT.complete && POT.kind !== 'rotten'){
      var peeler = potArt.peeler;
      if(potArtReady(peeler)){
        c.save();
        c.translate(POT.px, POT.py);
        c.rotate(POT.ang + 0.7);
        c.drawImage(peeler, -10, -13, 28, 28 * peeler.height / peeler.width);
        c.restore();
      }else{
        drawPeeler(c, POT.px, POT.py, POT.ang);
      }
    }
    c.globalAlpha = 1;
  }

  /* 감자 몸통 좌표계(중심 0,0) 안에서 얼굴을 그린다 */
  function drawPotatoFace(c, kind, rx, ry){
    var ex = rx*0.32, ey = -ry*0.06, er = Math.max(2.4, rx*0.072);
    c.save();
    /* 볼터치 */
    c.fillStyle = kind === 'rotten' ? 'rgba(150,120,160,.35)' : 'rgba(255,120,110,.30)';
    c.beginPath(); c.ellipse(-rx*0.58, ry*0.16, rx*0.15, ry*0.10, 0, 0, 6.2832); c.fill();
    c.beginPath(); c.ellipse(rx*0.58, ry*0.16, rx*0.15, ry*0.10, 0, 0, 6.2832); c.fill();

    if(kind === 'rotten'){
      c.strokeStyle = '#2f3614'; c.lineWidth = Math.max(1.8, rx*0.045); c.lineCap = 'round';
      [-1,1].forEach(function(sgn){
        var cx = sgn*ex;
        c.beginPath();
        c.moveTo(cx-er*0.9, ey-er*0.9); c.lineTo(cx+er*0.9, ey+er*0.9);
        c.moveTo(cx+er*0.9, ey-er*0.9); c.lineTo(cx-er*0.9, ey+er*0.9);
        c.stroke();
      });
      /* 시큼한 입 */
      c.beginPath();
      c.moveTo(-rx*0.20, ry*0.30);
      c.quadraticCurveTo(-rx*0.08, ry*0.18, 0, ry*0.30);
      c.quadraticCurveTo(rx*0.08, ry*0.42, rx*0.20, ry*0.30);
      c.stroke();
      /* 멍 */
      c.fillStyle = 'rgba(120,80,150,.35)';
      c.beginPath(); c.ellipse(-rx*0.45, ry*0.52, rx*0.16, ry*0.10, .3, 0, 6.2832); c.fill();
      c.beginPath(); c.ellipse(rx*0.5, -ry*0.3, rx*0.12, ry*0.08, -.4, 0, 6.2832); c.fill();
    } else if(kind === 'golden'){
      /* 반짝이는 별 눈 */
      [-1,1].forEach(function(sgn){
        var cx = sgn*ex;
        c.fillStyle = '#fffbe0'; c.strokeStyle = '#a9741a'; c.lineWidth = 1.2;
        c.beginPath();
        for(var i=0;i<10;i++){
          var a = -Math.PI/2 + i*Math.PI/5;
          var rr = i%2 ? er*0.52 : er*1.25;
          var px = cx + Math.cos(a)*rr, py = ey + Math.sin(a)*rr;
          if(i===0) c.moveTo(px,py); else c.lineTo(px,py);
        }
        c.closePath(); c.fill(); c.stroke();
      });
      c.strokeStyle = '#7a4a0c'; c.lineWidth = Math.max(1.8, rx*0.042); c.lineCap = 'round';
      c.beginPath(); c.arc(0, ry*0.14, rx*0.20, 0.25*Math.PI, 0.75*Math.PI); c.stroke();
      /* 반짝이 */
      c.fillStyle = 'rgba(255,252,220,.9)';
      [[-0.75,-0.5,3.2],[0.8,-0.62,2.4],[0.62,0.6,2.8],[-0.62,0.62,2.2]].forEach(function(q){
        c.beginPath(); c.arc(q[0]*rx, q[1]*ry, q[2], 0, 6.2832); c.fill();
      });
    } else {
      /* 초롱초롱 눈 */
      [-1,1].forEach(function(sgn){
        var cx = sgn*ex;
        c.fillStyle = '#40260f';
        c.beginPath(); c.ellipse(cx, ey, er, er*1.12, 0, 0, 6.2832); c.fill();
        c.fillStyle = '#fffdf4';
        c.beginPath(); c.arc(cx - er*0.3, ey - er*0.38, er*0.34, 0, 6.2832); c.fill();
        c.beginPath(); c.arc(cx + er*0.32, ey + er*0.35, er*0.16, 0, 6.2832); c.fill();
      });
      /* 입 */
      c.strokeStyle = '#40260f'; c.lineWidth = Math.max(1.7, rx*0.04); c.lineCap = 'round';
      c.beginPath(); c.arc(0, ry*0.14, rx*0.17, 0.18*Math.PI, 0.82*Math.PI); c.stroke();
    }
    c.restore();
  }

  function peelAt(x, y, dist, px, py){
    if(!POT.active || POT.complete || POT.kind === 'rotten') return;
    var dx = x - POT.x, dy = y - POT.y;
    /* 회전 보정 */
    var cos = Math.cos(-POT.rot), sin = Math.sin(-POT.rot);
    var rx = (dx*cos - dy*sin) / POT.rx, ry = (dx*sin + dy*cos) / POT.ry;
    if(!insidePotato(rx, ry)) return;

    var w = Math.max(13, Math.min(26, 10 + dist*0.9));
    if(px === undefined || px === null){ px = x - 2; py = y - 2; }
    addPeelPoint(x, y, w);

    /* 껍질 리본 + 부스러기 */
    var peelArt = 'peel-' + POT.kind + '-' + Math.floor(Math.random() * (POT.kind === 'golden' ? 3 : 5));
    if(POT.fx.length < 100 && Math.random() < 0.7){
      var ang = Math.atan2(y - py, x - px);
      POT.fx.push({
        x: x, y: y, art: peelArt,
        vx: Math.cos(ang + 1.2) * (0.4 + Math.random()*0.7),
        vy: -0.5 - Math.random()*0.7,
        r: 4.4 + Math.random()*3.8,
        rot: Math.random()*6.28, vr: (Math.random()-0.5)*0.004,
        life: 520 + Math.random()*260,
        col: POT.kind === 'golden' ? '#c99a22' : '#b57a3e',
        hi: 'rgba(255,255,255,.35)'
      });
    }
    if(POT.fx.length < 100 && Math.random() < 0.8){
      POT.fx.push({
        x: x + (Math.random()-0.5)*10, y: y + (Math.random()-0.5)*8,
        vx: (Math.random()-0.5)*0.5, vy: -0.2 - Math.random()*0.4,
        r: 1.2 + Math.random()*1.6, rot: 0, vr: 0,
        life: 320 + Math.random()*200,
        crumb: true, art: peelArt,
        col: POT.kind === 'golden' ? '#d8ab34' : '#b07a42',
        hi: 'rgba(255,255,255,.3)'
      });
    }

    POT.swish = 180;
    markCoverage(x, y, w);
    updatePeelBar();
    drawPotato();
    if(POT.peeled >= COVER_DONE) completePotato();
  }

  function completePotato(){
    POT.complete = true;
    POT.count = (POT.count || 0) + 1;
    var gain = POT.kind === 'golden' ? 8 : 2;
    changeCoins(gain, true);
    S.potatoTotal++;
    POT.earned += gain;
    saveProfile(); updateWallet(); updatePeelBar();
    $('potatoMsg').textContent = '';
    $('peelBar').style.width = '100%';
    drawPotato();
    toast((POT.kind === 'golden' ? '황금 감자' : '감자') + ' 완성 · +' + gain + ' 코인');
    setTimeout(function(){
      if(POT.active) newPotato();
    }, 450);
  }

  function startPotato(){
    if(POT.active){
      stopPotato();
      return;
    }
    Hidden.state(S).jobActive = true;
    saveProfile();
    POT.active = true; POT.left = 45 + (window.ClawTools?.jobTime() || 0);   /* 조리도구 제한 시간 스탯 */
    POT.earned = 0; POT.count = 0; POT.complete = false;
    POT.tipsShown = {};
    /* 🎖️ 알바 성과 XP — 서버 세션 토큰 발급(실패해도 알바는 그대로 진행) */
    POT.xpSession = '';
    var xpSid = ++POT.xpSid;
    if(window.ClawLevelUI && window.ClawLevelUI.startPartTime){
      window.ClawLevelUI.startPartTime('potato').then(function(tok){
        if(tok && POT.active && POT.xpSid === xpSid) POT.xpSession = tok;
      });
    }
    $('btnPotatoLabel').textContent = '그만두기';
    $('btnPotato').classList.add('running');
    $('potatoShift').textContent = '남은 시간 0:' + POT.left;
    newPotato();
    startPotLoop();
    clearInterval(POT.timer);
    POT.timer = setInterval(function(){
      POT.left -= 1;
      if(POT.left <= 0){ stopPotato(true); return; }
      $('potatoShift').textContent = '남은 시간 0:' + String(POT.left).padStart(2,'0');
    }, 1000);
  }
  function stopPotato(completed){
    if(!POT.active) return;
    POT.active = false;
    var hidden = Hidden.state(S);
    hidden.jobActive = false;
    if(completed){
      S.shiftsCompleted++;
      window.ClawMastery?.job('potato', POT.earned, true);
      window.ResidentTour?.worked();
      hidden.jobStreak++;
    } else {
      hidden.jobStreak = 0;
    }
    /* ✨ 가구 효과 — 이번 알바 수입 전체(감자 합계)에 01·02 를 적용해 마지막에 정산
       (POT.fx 는 껍질 조각 배열이므로 절대 쓰지 않는다 — POT.fxPay) */
    POT.fxPay = POT.earned > 0 ? fxJobPay(POT.earned) : null;
    if(POT.fxPay && POT.fxPay.extra > 0){ changeCoins(POT.fxPay.extra, true); updateWallet(); }
    saveProfile();
    /* 🎖️ 알바 성과 XP — save_player 선저장 뒤 settle_parttime_xp.
       45초 완주(completed) = 완벽(ratio 1 · 4XP) · 중도 포기 = 0XP. 실패해도 본 흐름은 막지 않는다. */
    var xpTok = POT.xpSession || '';
    POT.xpSession = '';
    if(xpTok && window.ClawLevelUI && window.ClawLevelUI.settlePartTime){
      window.ClawLevelUI.settlePartTime(xpTok, completed ? 1 : 0, !completed, POT.earned).then(function(xp){
        if(!(xp > 0)) return;
        var en = false; try { en = !!(window.I18n && window.I18n.getLang && window.I18n.getLang() === 'en'); } catch(e){}
        var line = (en ? '✨ Shift XP +' : '✨ 알바 경험치 +') + xp + ' XP';
        var pm = $('potatoMsg');
        if(pm) pm.innerHTML += '<br>' + line;
        else toast(line);
      });
    }
    clearInterval(POT.timer); POT.timer = null;
    stopPotLoop();
    $('btnPotatoLabel').textContent = '알바 시작';
    $('btnPotato').classList.remove('running');
    $('potatoShift').textContent = '대기 중';
    $('btnThrow').disabled = true;
    $('potatoMsg').innerHTML = POT.earned > 0
      ? ('이번 알바 수입 +' + POT.earned + ' 코인' + (POT.fxPay && POT.fxPay.line ? '<br>' + POT.fxPay.line : ''))
      : '알바를 마쳤어요';
    drawPotato();
    if(POT.earned > 0) toast('감자 알바 수입 +' + POT.earned + ' 코인' + (POT.fxPay && POT.fxPay.extra > 0 ? ' · ' + (POT.fxPay.mark || '✨') + ' 효과 +' + POT.fxPay.extra : ''));
    POT.complete = true;
  }

  function throwPotato(){
    if(!POT.active) return;
    if(POT.kind !== 'rotten'){ return; }
    $('potatoMsg').textContent = '';
    toast('썩은 감자를 버렸어요');
    POT.paths = []; POT.curPath = null; POT.pile = []; POT.peeled = 0;
    newPotato();
  }

  /* ---------- 애니메이션 루프 (껍질 조각 · 필러) ---------- */
  function potLoop(t){
    if(!POT.active){ POT.raf = null; POT.lastT = 0; return; }
    var dt = POT.lastT ? Math.min(50, t - POT.lastT) : 16;
    POT.lastT = t; POT.t = t;
    POT.swish = Math.max(0, POT.swish - dt);
    updateFx(dt);
    drawPotato();
    POT.raf = requestAnimationFrame(potLoop);
  }
  function startPotLoop(){
    if(POT.raf) return;
    POT.lastT = 0;
    POT.raf = requestAnimationFrame(potLoop);
  }
  function stopPotLoop(){
    if(POT.raf){ cancelAnimationFrame(POT.raf); POT.raf = null; }
    POT.lastT = 0;
  }
  /* 떨어진 껍질은 감자 옆 빈 자리에 쌓인다 */
  function landPeel(f){
    var side = Math.random() < 0.5 ? -1 : 1;
    var x = f.x;
    if(Math.abs(x - POT.x) < POT.rx*1.02) x = POT.x + side*POT.rx*(1.02 + Math.random()*0.55);
    var H = potCanvas.getBoundingClientRect().height;
    POT.pile.push({
      x: x, y: H*0.70 + Math.random()*H*0.055,
      art: f.art, r: (f.r || 4)*1.05, rot: Math.random()*6.28, col: f.col, hi: 'rgba(255,255,255,.35)'
    });
  }

  function updateFx(dt){
    var boardY = potCanvas.getBoundingClientRect().height * 0.735;
    for(var i=POT.fx.length-1; i>=0; i--){
      var f = POT.fx[i];
      f.life -= dt;
      f.vy += 0.0016*dt;
      f.x += f.vx*dt*0.06;
      f.y += f.vy*dt*0.06;
      f.rot += f.vr*dt;
      if(f.y > boardY && !f.crumb && POT.pile.length < 70){
        landPeel(f);
        POT.fx.splice(i,1);
        continue;
      }
      if(f.life <= 0){
        if(!f.crumb && POT.pile.length < 70) landPeel(f);
        POT.fx.splice(i,1);
      }
    }
  }

  /* 포인터 */
  function potPoint(e){
    var r = potCanvas.getBoundingClientRect();
    var t = e.touches ? e.touches[0] : e;
    return { x:(t.clientX - r.left), y:(t.clientY - r.top) };
  }
  potCanvas.addEventListener('pointerdown', function(e){
    var p = potPoint(e);
    POT.px = p.x; POT.py = p.y; POT.hover = true;
    if(!POT.active){ drawPotato(); return; }
    if($('potatoMsg') && $('potatoMsg').textContent && $('potatoMsg').textContent !== '알바를 시작하면 감자가 나와요'){
      $('potatoMsg').textContent = '';
    }
    try { potCanvas.setPointerCapture && potCanvas.setPointerCapture(e.pointerId); } catch(err){}
    POT.dragging = true;
    POT.lastX = p.x; POT.lastY = p.y;
    POT.curPath = null;
    POT.lastPoint = null;
    peelAt(p.x, p.y, 4, p.x - 3, p.y + 2);
  });
  potCanvas.addEventListener('pointermove', function(e){
    var p = potPoint(e);
    if(POT.px > -900){
      var dx = p.x - POT.px, dy = p.y - POT.py;
      if(Math.abs(dx) + Math.abs(dy) > 0.8) POT.ang = Math.atan2(dy, dx) + Math.PI;
    }
    POT.px = p.x; POT.py = p.y; POT.hover = true;
    if(!POT.active){ return; }
    if(!POT.dragging){ drawPotato(); return; }
    var dist = Math.hypot(p.x - POT.lastX, p.y - POT.lastY);
    var lx = POT.lastX, ly = POT.lastY;
    POT.lastX = p.x; POT.lastY = p.y;
    if(dist > 1) peelAt(p.x, p.y, dist, lx, ly);
    else drawPotato();
    POT.swish = 180;
  });
  potCanvas.addEventListener('pointerleave', function(){
    POT.hover = false;
    if(POT.active) drawPotato();
  });
  window.addEventListener('pointerup', function(){ POT.dragging = false; });


  /* =========================================================
     테마
     ========================================================= */
  function applyTheme(mode){
    document.documentElement.setAttribute('data-theme', mode);
    S.theme = mode; saveProfile();
    $('themeBtn').classList.toggle('is-light', mode === 'light');
    if($('themeName')) $('themeName').textContent = mode === 'light' ? '낮' : '밤';
    var meta = document.querySelector('meta[name="theme-color"]');
    if(meta) meta.setAttribute('content', mode === 'light' ? '#fff8ee' : '#120b22');
    try { document.dispatchEvent(new CustomEvent('claw:theme', { detail:{ mode:mode } })); } catch(err){}
  }

  /* =========================================================
     코인 충전 · 티켓
     ========================================================= */
  function tickCoins(){
    var now = Date.now();
    if(document.visibilityState !== 'hidden' && Hidden.visit(Hidden.state(S), now)) saveProfile();
    var el2 = now - (S.lastCoin || now);
    if(el2 >= DATA.COIN_REFILL_MS){
      var cycles = Math.min(30, Math.floor(el2 / DATA.COIN_REFILL_MS));
      S.lastCoin = (S.lastCoin || now) + cycles*DATA.COIN_REFILL_MS;
      var gain = Math.min(cycles*DATA.COIN_REFILL_AMOUNT, Math.max(0, DATA.COIN_CAP - S.coins));
      if(gain > 0){
        changeCoins(gain, true);
        toast('🪙 코인 +' + gain + ' 충전됐어요');
      }
      saveProfile(); updateWallet();
    }
    if(currentScreen === 'lobby') updateLobbyClocks();
    /* 기계 리필 안내 갱신 */
    if(currentScreen === 'room'){
      if(Date.now() - refillAtOf(S.machine) >= REFILL_MS){
        fillPit();
        toast('🕹️ 기계에 새 인형이 채워졌어요');
        updateHud();
      } else {
        updateHud();
      }
    }
  }

  function useTicket(){
    SND.play('ticket');
    if(S.tickets <= 0){
      toast('🎟️ 티켓이 없어요 · 상점 > 아이템에서 35코인으로 살 수 있어요');
      return;
    }
    if(phase !== 'idle'){ toast('집게가 움직이는 중이에요 · 잠시 후에'); return; }
    S.tickets--;
    saveProfile(); updateWallet();
    fillPit();
    resetCrane();
    updateHud();
    toast('🎟️ 새 판으로 채웠어요! 인형 ' + world.pit.length + '개');
  }

  /* =========================================================
     좌우 이동 — 꾹 누르는 동안 프레임마다 이어서 움직인다
     ========================================================= */
  function bindHoldMove(btn, dir){
    if(!btn) return;
    var downAt = 0, held = false;
    function press(e){
      if(e && e.preventDefault) e.preventDefault();
      if(held) return;
      held = true; downAt = (window.performance && performance.now()) || Date.now();
      try { btn.setPointerCapture && btn.setPointerCapture(e.pointerId); } catch(err){}
      if(dir < 0) keys.left = true; else keys.right = true;
      btn.classList.add('on');
    }
    function release(e){
      if(!held) return;
      held = false;
      if(dir < 0) keys.left = false; else keys.right = false;
      btn.classList.remove('on');
      var now = (window.performance && performance.now()) || Date.now();
      /* 아주 짧게 톡 누른 경우에만 한 칸 이동 */
      if(now - downAt < 170 && phase === 'idle'){
        var base = (claw.tx === null || claw.tx === undefined) ? claw.x : claw.tx;
        claw.tx = base + dir * world.geo.W * 0.12;
      }
      downAt = 0;
    }
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
    btn.addEventListener('contextmenu', function(e){ e.preventDefault(); });
    /* 포인터가 버튼 밖에서 떼어져도 확실히 멈춘다 */
    window.addEventListener('pointerup', function(){ if(held) release(); });
    window.addEventListener('pointercancel', function(){ if(held) release(); });
    window.addEventListener('blur', function(){ if(held) release(); });
  }

  /* =========================================================
     이벤트 연결
     ========================================================= */
  function bind(){
    document.body.addEventListener('click', function(e){
      var a = e.target.closest('[data-alba]');
      if(a){ showScreen(a.getAttribute('data-alba')); return; }
      var t = e.target.closest('[data-go]');
      if(t){ showScreen(t.getAttribute('data-go')); }
    });
    $('themeBtn').addEventListener('click', function(){
      applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
      if(currentScreen === 'room') drawScene();
      if(currentScreen === 'diner') drawPotato();
    });
    bindHoldMove($('btnLeft'), -1);
    bindHoldMove($('btnRight'), 1);
    $('btnGrab').addEventListener('click', function(){ startDrop(); });
    $('btnTicket').addEventListener('click', useTicket);
    /* 예전 HTML이 캐시에 남아 버튼이 없을 수 있다 — 없으면 조용히 건너뛴다 */
    if($('machineMissing')) $('machineMissing').addEventListener('click', function(){
      dexFilter = S.machine; missingOnly = true;
      setDexTab('all'); showScreen('dex');
    });
    $('btnSound').addEventListener('click', toggleSound);
    renderSoundBtn();
    if($('btnBgm')) $('btnBgm').addEventListener('click', toggleBgm);
    renderBgmBtn();
    VOL_ROWS.forEach(function(pair){
      var input = $(pair[0]), ch = pair[1];
      if(!input) return;
      input.addEventListener('input', function(){ setSoundVolume(ch, input.value, false); });
      input.addEventListener('change', function(){ setSoundVolume(ch, input.value, ch === 'sfx'); });
    });
    if($('svReset')) $('svReset').addEventListener('click', resetSoundVolumes);
    window.addEventListener('claw:volume', renderVolumeUI);
    renderVolumeUI();
    document.querySelectorAll('.dex-tab').forEach(function(b){
      b.addEventListener('click', function(){ setDexTab(b.getAttribute('data-dex')); });
    });
    bindDexTools();
    if($('btnSwapAll')) $('btnSwapAll').addEventListener('click', exchangeAll);
    if($('btnHallOfFame')) $('btnHallOfFame').addEventListener('click', function(){
      if(window.ClawCloud && window.ClawCloud.openRankings) window.ClawCloud.openRankings('mine');
      else toast('🏆 명예의 광장은 잠시 후에 다시 열어 주세요');
    });
    if($('btnShowRefresh')) $('btnShowRefresh').addEventListener('click', function(){
      renderTownFriends(true);
      var btn = $('btnShowRefresh');
      btn.classList.remove('spin'); void btn.offsetWidth; btn.classList.add('spin');
    });
    $('btnPotato').addEventListener('click', startPotato);
    $('btnThrow').addEventListener('click', throwPotato);

    window.addEventListener('keydown', function(e){
      if(currentScreen !== 'room') return;
      if(e.key === 'ArrowLeft' || e.key === 'a'){ keys.left = true; e.preventDefault(); }
      else if(e.key === 'ArrowRight' || e.key === 'd'){ keys.right = true; e.preventDefault(); }
      else if(e.key === ' ' || e.key === 'Enter'){
        if(e.target && e.target.tagName === 'BUTTON' && e.target.id !== 'btnGrab') return;
        e.preventDefault(); startDrop();
      } else if(e.key === 'Escape'){ closeModal(); }
    });
    window.addEventListener('keyup', function(e){
      if(e.key === 'ArrowLeft' || e.key === 'a') keys.left = false;
      if(e.key === 'ArrowRight' || e.key === 'd') keys.right = false;
    });
    window.addEventListener('resize', function(){
      if(currentScreen === 'room'){ resize(); }
      if(currentScreen === 'diner'){ drawPotato(); }
    });
    document.addEventListener('visibilitychange', function(){
      if(document.hidden){ stopRoomLoop(); return; }
      tickCoins();
      startRoomLoop();
    });
    /* 모달 ESC */
    document.addEventListener('keydown', function(e){
      if(e.key === 'Escape') closeModal();
    });
  }

  /* =========================================================
     시작
     ========================================================= */
  function init(){
    var hidden = Hidden.state(S);
    if(hidden.jobActive){
      hidden.jobActive = false;
      hidden.jobStreak = 0;
    }
    applyTheme(S.theme);
    SND.apply();               /* 저장된 음소거·배경음악 설정 */
    DOLLS.forEach(function(d){ if(d.img && !dollHidden(d)) dollImage(d.img); });   /* PNG 인형 미리 불러오기 (오픈 전 시즌 인형은 숨김) */
    bind();
    bindDailyBanner();
    initEventCarousels();
    bindMapBannerToggle();
    buildWeatherFx();
    setMarquee(null);
    window.addEventListener('resize', function(){ remeasureMarquees(); });
    renderTown();
    renderMenu();
    loadMachine();          /* 첫 화면이 마을이어도 기계 상태는 준비 */
    renderRoomChrome();
    updateWallet();
    tickCoins();
    uiTimer = setInterval(tickCoins, 5000);
    bannerTimer = setInterval(function(){
      bannerIndex++;
      if(currentScreen === 'room') renderBanner(false);
    }, ROT_MS);
    /* 도감·방문 기록 */
    var invitedRoom = '';
    try { invitedRoom = new URLSearchParams(location.search).get('room') || ''; } catch(e){}
    showScreen(invitedRoom.trim() ? 'myroom-visit' : 'myroom');
    /* 오늘 처음 들어왔으면 가운데 큰 이벤트 배너 팝업을 띄운다 */
    scheduleDailyBanner();
    updateCollectionBadges();
    startRoomLoop();
    setTimeout(function(){ if(currentScreen === 'room') resize(); }, 100);
    /* 로그인/로그아웃으로 시장 계정이 바뀌면 로비·배너·도감을 다시 그린다 */
    if(window.ClawCloud && window.ClawCloud.onChange){
      window.ClawCloud.onChange(function(){
        refreshEventCarousels();
        if(currentScreen === 'lobby') renderLobby();
        else if(currentScreen === 'dex') renderDex();
        else if(currentScreen === 'room') renderRoomChrome();
      });
    }
    /* 영어/한국어 전환 때 로비 간판 이름과 글꼴 크기를 다시 맞춘다 */
    document.addEventListener('claw:i18n', function(){ if(currentScreen === 'lobby') renderLobby(); });
    /* 언어를 바꾸면 그림에 글씨가 구워진 배너는 그 언어용 그림으로 다시 그린다 */
    document.addEventListener('claw:i18n', function(){
      evCars.forEach(function(car){ renderEventsInto(car); restartEventTimer(car); });
    });
    if(window.ResizeObserver && $('arcadeStage')){
      try { new ResizeObserver(function(){ if(currentScreen === 'lobby') scheduleArcadeFit(); }).observe($('arcadeStage')); } catch(e){}
    }
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* 콘솔·테스트용 최소 공개 API (읽기 위주) */
  window.ClawTown.setMarquee = setMarquee;
  window.ClawTown.refreshFriends = function(){ renderTownFriends(true); };
  window.ClawTown.game = {
    state: S,
    world: world,
    machines: MACHINES,
    dolls: DOLLS,
    drawDollAt: drawDollAt,
    showScreen: showScreen,
    playPush: playPush,
    pushReward: pushReward,
    pushState: pushBoard,
    refreshPush: refreshPush,
    openModal: openModal, closeModal: closeModal,
    openDailyBanner: openDailyBanner, closeDailyBanner: closeDailyBanner,
    bannerSeenToday: dailyBannerSeen,
    setMapBannerCollapsed: function(v){ applyMapBannerCollapsed(!!v, true); },
    mapBannerCollapsed: mapBannerCollapsed,
    wishState: wishState,
    reconcileGuestWish: function(){ reconcileWish(null); updateWallet(); },
    applyWishState: applyWishState,
    startDrop: startDrop,
    useTicket: useTicket,
    startPotato: startPotato,
    buyMenu: buyMenu,
    activeFood: activeFood,
    foodMenu: function(){ return FOOD_MENU; },
    foodById: foodById,
    renderMenu: renderMenu,
    updateFoodStatus: updateFoodStatus,
    updateWallet: updateWallet,
    commitProfile: commitProfile,
    potato: POT,
    get phase(){ return phase; },
    get claw(){ return claw; },
    /* --- 마이룸 연동용 (읽기 + 코인 차감만) --- */
    coins: function(){ return S.coins; },
    theme: function(){ return currentTheme(); },
    setTheme: function(mode){ applyTheme(mode === 'light' ? 'light' : 'dark'); },
    spendCoins: function(n){
      n = Math.max(0, Math.floor(n || 0));
      if(!n) return true;
      if(S.coins < n) return false;
      changeCoins(-n, true); saveProfile(); updateWallet(); return true;
    },
    /* 알바 수입 — '벌어들인 코인' 집계에 넣고 바로 저장한다(샌드위치 알바가 쓴다) */
    earnCoins: function(n){
      n = Math.max(0, Math.floor(n || 0));
      if(!n) return 0;
      changeCoins(n, true); saveProfile(); updateWallet(); return n;
    },
    /* 쿠폰 등으로 들어온 코인·티켓을 바로 반영 (계정 동기화도 함께) */
    addCurrency: function(coins, tickets, source){      var c = Math.max(0, Math.floor(coins || 0));
      var t = Math.max(0, Math.floor(tickets || 0));
      if(!c && !t) return;
      changeCoins(c, source === 'coupon' || source === 'mail'); S.tickets += t;
      saveProfile(); updateWallet();
    },
    refreshWallet: function(){ saveProfile(); updateWallet(); },
    /* 지금 메모리 사본을 이 기기 저장소에 기록한다 (클라우드 저장의 기준 만들기용) */
    pullPrice:pullPrice,
    writeProfile: function(){ return saveProfile(); },
    /* 로그아웃 — 이 기기에 남은 계정 세이브를 버리고 게스트 기본값으로 되돌린다.
       · 메모리 사본(S)만 되돌리고 저장소에는 쓰지 않는다. 저장소의 계정 세이브는
         cloud 쪽(logout)이 지우므로, '한 번도 놀지 않은 새 기기'와 같은 상태가 된다.
       · 소리·테마는 계정이 아니라 기기 설정이라 그대로 남긴다.
       (이걸 하지 않으면 로그아웃 뒤 메모리에 남은 이전 계정의 코인이 다음 저장에 실린다) */
    resetToGuest: function(){
      var prefs = { mute: S.mute === true, bgm: S.bgm !== false, theme: S.theme === 'dark' ? 'dark' : 'light' };
      var k;
      for(k in S) if(Object.prototype.hasOwnProperty.call(S, k)) delete S[k];
      Object.assign(S, JSON.parse(DEFAULT_PROFILE));
      S.mute = prefs.mute; S.bgm = prefs.bgm; S.theme = prefs.theme;
      S.lastCoin = Date.now();
      resetPullSave();
      applyTheme(S.theme);
      updateWallet();
      updateCollectionBadges();
      renderRoomChrome();
      loadMachine();
      if(currentScreen === 'room') renderBanner(false);
      return true;
    },
    /* 클라우드 세이브를 이 기기에 적용한 뒤 — 메모리 사본(S)을 저장소에서 다시 읽는다.
       다시 읽지 않으면 다음 saveProfile() 이 복원한 진행도를 옛(새 기기의 초기) 진행도로 되돌린다. */
    reloadFromStore: function(){
      var p = Store.get('profile', null);
      if(!p || typeof p !== 'object') return false;
      var k;
      for(k in S) if(Object.prototype.hasOwnProperty.call(S, k)) delete S[k];
      Object.assign(S, p);
      /* 서버 상태에 없던 키도 기본값을 다시 깔아 둔다 — mailbox 키가 사라지면
         다음 저장에서 save_player 가 우편 보상을 또 더한다. */
      if(!S.got || typeof S.got !== 'object') S.got = {};
      if(!S.found || typeof S.found !== 'object') S.found = {};
      if(S.awakening && (typeof S.awakening !== 'object' || Array.isArray(S.awakening))) S.awakening = {};
      if(!S.pushMachines || typeof S.pushMachines !== 'object') S.pushMachines = {};
      if(!S.vouchers || typeof S.vouchers !== 'object') S.vouchers = {};
      S.mailbox = mailboxCopy(S.mailbox);
      S.mailTitles = mailTitlesCopy(S.mailTitles);
      if(window.ClawKitchenCore && window.ClawKitchenCore.ensureProfile) window.ClawKitchenCore.ensureProfile(S);
      resetPullSave();
      applyTheme(S.theme);
      updateWallet();
      updateCollectionBadges();
      renderRoomChrome();
      loadMachine();
      if(currentScreen === 'room') renderBanner(false);
      return true;
    },
    checkHiddenRoom: function(room, starter){ if(checkHidden(room, starter)) saveProfile(); },
    makeThumb: function(id, size){ return makeThumb(id, size); },
    toast: toast,
    sfx: function(name, opt){ SND.play(name, opt); },
    tension: function(power){ SND.tension(power); },
    winSfx: winSfx,
    dollById: function(id){ return DOLLS_BY[id] || null; },
    /* 보유 인형 — 실제로 뽑아서 S.got 에 쌓인 수량만 */
    ownedDolls: function(){
      return DOLLS.filter(function(d){ return ((S.got && S.got[d.id]) || 0) > 0; })
        .map(function(d){ return { id:d.id, name:d.name, grade:d.grade, count:S.got[d.id] || 0 }; });
    }
  };
})();
