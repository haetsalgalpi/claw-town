/* =========================================================
   myroom.js — 🏠 마이룸 (메인 · 인테리어 · 인형 배치)
   · 기존 뽑기 물리/확률/코인 경제/저장 데이터는 건드리지 않는다.
   · 마이룸 저장은 storage 네임스페이스의 'myroom' 키 하나만 쓴다.
   ========================================================= */
(function(){
  'use strict';

  var D = window.MyRoomData;
  var Store = window.ClawTown.storage;
  var KEY = 'myroom';
  var AR = D.STAGE_AR;
  var WELCOME = '드디어 나만의 공간이 생겼어요! 아직은 조금 허름하지만 괜찮아요. 소중한 인형들과 함께 천천히 채워 나가요. ♡';

  function game(){ return window.ClawTown.game; }
  function $(id){ return document.getElementById(id); }
  function el(tag, cls, html){
    var e = document.createElement(tag);
    if(cls) e.className = cls;
    if(html !== undefined) e.innerHTML = html;
    return e;
  }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){
    return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]; }); }
  function fmt(n){ return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  /* =========================================================
     저장 상태
     ========================================================= */
  var S = {
    v: 1,
    layout: {},        /* slotId -> itemId */
    owned: {},         /* itemId -> true */
    plush: {},         /* displaySlotId -> [dollId|null, ...] */
    partner: null,     /* 나의 단짝 — 방 한가운데 대왕 인형(인형 id) */
    granted: false,    /* starter_room 최초 지급 완료 */
    welcome: false,    /* 최초 안내 닫음 */
    /* ✨ 가구 효과 슬롯 — 보유한 효과 가구를 장착한다(방 배치와 무관).
       unlockedEffectSlots 는 열린 칸 수(기본 3 · 최대 5, 추후 해금). */
    effectSlots: [null, null, null],
    unlockedEffectSlots: 3
  };

  function defaultLayout(){
    var map = {};
    D.ROOM_ITEMS.forEach(function(it){
      if(it.theme === 'starter_room' && !(it.slot in map)) map[it.slot] = it.id;
    });
    return map;
  }
  function capacityOf(slotId){
    var it = D.itemById(S.layout[slotId]);
    return (it && it.plushSlots) ? it.plushSlots.length : 0;
  }
  /* 진열 칸 수가 줄면 넘치는 인형은 지우지 않고 자동 해제 */
  function fitPlush(slotId){
    var cap = capacityOf(slotId);
    var arr = S.plush[slotId] || [];
    if(cap === 0 && !arr.length){ delete S.plush[slotId]; return; }
    if(arr.length > cap) arr = arr.slice(0, cap);   /* 넘치는 인형은 지우지 않고 해제 */
    while(arr.length < cap) arr.push(null);
    S.plush[slotId] = arr;
  }

  /* =========================================================
     ✨ 가구 효과 — 슬롯 저장값 · 보유 판정
     ========================================================= */
  var FX = window.FurnitureFX || null;
  function fxEnsure(raw, unlocked){
    if(!FX) return [null, null, null];
    return FX.ensure(raw, unlocked);
  }
  function fxSlots(){
    S.effectSlots = fxEnsure(S.effectSlots, S.unlockedEffectSlots);
    S.unlockedEffectSlots = S.effectSlots.length;
    return S.effectSlots;
  }
  /* 효과 가구 보유 판정 — 소원의 분수 보상 가구는 분수 기록에서 본다.
     분수 모듈이 아직 없으면(스크립트 순서) 함부로 '미보유'로 빼지 않는다. */
  function ownsFx(id){
    var it = D.itemById(id);
    if(!it) return false;
    if(it.rewardOnly){
      if(window.ClawFountain && window.ClawFountain.ownsFurniture) return window.ClawFountain.ownsFurniture(id);
      return true;
    }
    return !!S.owned[id];
  }
  function fxLabelOf(id){
    return FX ? FX.label(id) : '';
  }
  function fxGradeOf(id){
    return FX ? FX.grade(id) : '';
  }
  /* =========================================================
     ✨ 가구 효과 — 상점 (05 할인 · 06 환급)
     · 05 는 0원 상품을 건드리지 않고, 합산 상한 50% · 할인 후 최소 1코인
     · 장착이 0개면 shopPrice() 는 언제나 원가 그대로다
     ========================================================= */
  function fxctx(){
    try { return FX && FX.current ? FX.current() : null; } catch(e){ return null; }
  }
  function shopPrice(price){
    var base = Math.max(0, Math.floor(Number(price) || 0));
    var c = fxctx();
    if(!c || !c.any()) return { base:base, price:base, pct:0, saved:0, mark:'✨' };
    return c.price(base);
  }
  /* 할인 출처 표시 — '🍽️' 음식만 · '✨' 가구만 · '✨🍽️' 둘 다 */
  function priceMark(p){
    var c = fxctx();
    return (p && p.src && c && c.srcMark) ? c.srcMark(p.src) : '✨';
  }
  /* 가격 표기 — 할인 중이면 원가에 취소선 */
  function priceTag(price, cls){
    var p = shopPrice(price);
    if(!p.pct) return '<span class="' + (cls || '') + '">🪙 ' + fmt(p.price) + '</span>';
    return '<span class="' + (cls || '') + ' mr-fx-price">' +
      '<s>' + fmt(p.base) + '</s> 🪙 <b>' + fmt(p.price) + '</b>' +
      '<small>' + priceMark(p) + '-' + p.pct + '%</small></span>';
  }
  /* 상점 타일 가격 — 할인 중이면 어느 효과(가구·음식)가 깎았는지 함께 적는다
     · 재료 상점(plain)은 05 상점 할인 제외 — 정가만 적고 할인 배지도 붙이지 않는다 */
  function shopTilePrice(it, plain){
    if(!it || !it.price) return '무료 구매';
    if(plain) return it.price + ' 코인';
    var p = shopPrice(it.price);
    return p.price + ' 코인' + (p.pct ? ' <em class="shop-off">' + priceMark(p) + '-' + p.pct + '%</em>' : '');
  }
  /* 06 — 실결제 금액의 50% 환급 확률. 발동하면 코인을 돌려주고 토스트로 알린다. */
  function refundRoll(paid){
    var c = fxctx();
    if(!c || !c.any() || !(paid > 0)) return 0;
    if(!c.chance('06')) return 0;
    var back = Math.max(1, Math.floor(paid / 2));
    var g = game();
    if(g && g.earnCoins) g.earnCoins(back);
    if(g && g.sfx) g.sfx('ticket');
    if(g && g.toast) g.toast('✨ 가구 효과 발동! 50% 환급 +' + fmt(back) + ' 코인');
    return back;
  }

  function normalizeIntro(text){
    if(typeof text !== 'string') return '';
    return Array.from(text.replace(/\s+/gu, ' ').trim()).slice(0,30).join('');
  }

  function load(){
    var p = null;
    try { p = Store.get(KEY, null); } catch(e){}
    S.intro = normalizeIntro(p && p.intro);
    if(p && typeof p === 'object'){
      if(p.layout && typeof p.layout === 'object') S.layout = p.layout;
      if(p.owned && typeof p.owned === 'object') S.owned = p.owned;
      if(p.plush && typeof p.plush === 'object') S.plush = p.plush;
      S.partner = (typeof p.partner === 'string' && p.partner) ? p.partner : null;
      S.granted = !!p.granted;
      S.welcome = !!p.welcome;
      S.effectSlots = fxEnsure(p.effectSlots, p.unlockedEffectSlots);
      S.unlockedEffectSlots = S.effectSlots.length;
    }
  }
  function save(starterReturned){
    try { Store.set(KEY, S); } catch(e){ return; }
    game().checkHiddenRoom(S, starterReturned);
  }

  /* 클라우드 세이브를 이 기기에 적용한 뒤 — 메모리 사본을 저장소에서 다시 읽는다.
     · 이 기기의 옛 방 배치를 들고 있으면 다음 저장이 복원한 방을 덮어쓰므로,
       로그인으로 방을 복원했을 때 바로 최신 상태로 맞춰 둔다.
     · grantStarter() 는 부르지 않는다 — 복원한 방에 기본 가구를 끼워 넣지 않기 위해서다. */
  function reloadFromStore(){
    S.layout = {}; S.owned = {}; S.plush = {}; S.partner = null;
    S.granted = false; S.welcome = false;
    S.effectSlots = [null, null, null]; S.unlockedEffectSlots = 3;
    load();
    var name = currentScreen();
    if(name === 'myroom'){ resetPreview(); renderMain(); }
    else if(name === 'myroom-interior'){ resetPreview(); renderInterior(); }
    else if(name === 'myroom-plush'){ resetPreview(); renderPlush(); }
  }

  function starterComplete(layout){
    var starter = defaultLayout();
    return D.ROOM_SLOTS.every(function(slot){ return layout[slot.id] === starter[slot.id]; });
  }
  function returnedToStarter(wasStarter){
    if(wasStarter || !starterComplete(S.layout)) return false;
    return D.ROOM_ITEMS.filter(function(it){
      return it.theme !== 'starter_room' && !it.mailOnly && S.owned[it.id];
    }).length >= 30;
  }

  /* 최초 입장 — starter_room 12종 무료 지급 + 12슬롯 자동 적용 */
  function grantStarter(){
    var changed = false;
    D.ROOM_ITEMS.forEach(function(it){
      if(it.theme !== 'starter_room') return;
      if(!S.owned[it.id]){ S.owned[it.id] = true; changed = true; }
      if(!S.layout[it.slot]){ S.layout[it.slot] = it.id; changed = true; }
    });
    D.ROOM_SLOTS.forEach(function(sl){ fitPlush(sl.id); });
    if(!S.granted){ S.granted = true; changed = true; }
    if(changed) save();
    return changed;
  }

  /* =========================================================
     화면 상태(임시) — 저장하지 않는다
     ========================================================= */
  /* =========================================================
     상점 카테고리 — 항목만 늘리면 탭이 옆으로 붙는다
     (유료 재화 등 새 카테고리는 이 배열에 한 줄 추가하면 된다)
     ========================================================= */
  var SHOP_CATS = [
    { id:'general', name:'추천', art:'recommended' },
    { id:'items', name:'아이템', art:'items' },
    { id:'materials', name:'재료', art:'materials' },
    { id:'furniture', name:'가구', art:'furniture' },
    { id:'dia', name:'다이아', img:'assets/ui/currency/diamond.png' },
    { id:'sell', name:'판매', emoji:'💰' }
  ];
  function diaShopOpen(){ return !!(window.ClawDiaShop && window.ClawDiaShop.visible()); }

  var UI = {
    shopCat: 'general',    /* 상점 상단 카테고리 탭 */
    interiorTab: 'kind',
    group: 'all',
    pickerSlot: null,      /* 선택한 슬롯 */
    pickerSel: null,       /* 미리보기 중인 아이템 */
    pickerFilter: 'all',
    themePreview: null,    /* 테마 전체 미리보기 중인 테마 id */
    plushTab: 'manage',
    target: null,
    chosenDoll: null,
    partnerPick: null,       /* 단짝으로 맞이할 인형 미리보기 */
    partnerChoosing: false,  /* 단짝 고르는 목록 펼침 */
    voucherItem: null,     /* 교환 확인 중인 가구 id */
    fxFilter: 'all',       /* ✨ 가구 효과 — 보유 가구 필터 */
    fxSlot: null,          /* ✨ 가구 효과 — 장착할 칸 (null 이면 목록 모드) */
    busy: false
  };

  /* 미리보기 레이아웃 (미적용 아이템 포함) */
  function previewLayout(){
    var map = {}, k;
    for(k in S.layout) map[k] = S.layout[k];
    if(UI.themePreview){
      D.ROOM_ITEMS.forEach(function(it){
        if(it.theme === UI.themePreview) map[it.slot] = it.id;
      });
      return map;
    }
    if(UI.pickerSlot && UI.pickerSel) map[UI.pickerSlot] = UI.pickerSel;
    return map;
  }
  function resetPreview(){ UI.pickerSlot = null; UI.pickerSel = null; UI.pickerFilter = 'all'; UI.themePreview = null; UI.fxSlot = null; }

  /* =========================================================
     시즌 한정 판매
     season: { start:'12-01', end:'12-31' } — 해를 넘기는 기간(예: 12-01~01-06)도 지원
     시즌이 끝나도 이미 구매한 아이템의 적용·교체는 계속 허용한다.
     ========================================================= */
  function mdNum(s){
    var m = String(s || '').split('-');
    return (parseInt(m[0],10)||0) * 100 + (parseInt(m[1],10)||0);
  }
  function seasonState(theme){
    if(!theme || !theme.season) return 'always';
    var now = new Date();
    var md = (now.getMonth()+1) * 100 + now.getDate();
    var a = mdNum(theme.season.start), b = mdNum(theme.season.end);
    var open = a <= b ? (md >= a && md <= b) : (md >= a || md <= b);
    return open ? 'open' : 'closed';
  }
  function seasonClosedFor(it){
    if(!it || S.owned[it.id]) return false;
    return seasonState(D.themeById(it.theme)) === 'closed';
  }

  /* =========================================================
     무대(방) 그리기
     ========================================================= */
  function isNight(){ return game().theme() !== 'light'; }

  /* 나이트 발광 자리 — nightGlow(1곳) 또는 nightGlows(여러 곳) */
  function glowSpots(it){
    if(it.nightGlows && it.nightGlows.length) return it.nightGlows;
    if(it.nightGlow) return [ it.nightGlow ];
    return [];
  }
  function coins(){ return game().coins(); }

  /* 우편으로 받은 가구 교환권 수량 (없으면 0) */
  function voucherCount(){
    try{
      var g = game();
      var box = (g && g.state && g.state.vouchers) || {};
      var v = box.furniture_voucher;
      if(v == null){
        var saved = Store.get('profile', null) || {};
        v = (saved.vouchers || {}).furniture_voucher;
      }
      var n = (typeof v === 'number') ? v : Number((v && v.amount) || 0);
      return n > 0 ? Math.floor(n) : 0;
    }catch(e){ return 0; }
  }
  /* 비로그인(게스트) 교환 — 이 기기 세이브에서만 1장 차감 */
  function spendLocalVoucher(){
    try{
      var g = game(), vs = g.state.vouchers;
      var v = vs && vs.furniture_voucher;
      if(v == null) return;
      var n = (typeof v === 'number' ? v : Number(v.amount || 0)) - 1;
      if(n > 0){
        if(typeof v === 'number') vs.furniture_voucher = n; else v.amount = n;
      } else {
        delete vs.furniture_voucher;
      }
    }catch(e){}
  }

  function itemHeightPct(it){
    var w = it.w || 1, h = it.h || 1;
    return it.place.w * (h / w) * AR;   /* 무대 세로 % */
  }

  /* =========================================================
     🌤 분위기 이펙트 — 낮 빛알갱이 / 밤 불티
     · 방 위에 얹히는 전용 레이어(.mr-fx)에만 그린다 — pointer-events:none 이라
       인형 배치·단짝 클릭·가구 클릭·HUD 버튼을 가리지 않는다
     · 인형 배치 편집·상점 미리보기처럼 조작 중인 화면은 그리지 않는다(CPU 절약)
     · 무대 크기(px)를 --fx-w·--fx-h 로 넘겨 입자 이동 거리를 화면 크기에 맞춘다
     ========================================================= */
  var EMBER_COUNT = 18;    /* 밤 불티 개수 — 풍성한 연출 유지(시은 님 취향, 12→18 복구) */
  var EMBER_COUNT_MIXED = 18; /* 눈송이·유성우 방 효과와 겹칠 때도 18개 그대로(6→18 복구) */
  var MOTE_COUNT = 12;     /* 낮 빛알갱이 개수 — 12개 */

  function rnd(a, b){ return a + Math.random() * (b - a); }
  function fxNum(n, d){ return Number(Number(n).toFixed(d == null ? 3 : d)); }

  function fxSize(host){
    var w = host.clientWidth || host.offsetWidth || 0;
    var h = host.clientHeight || host.offsetHeight || 0;
    if(!w && host.getBoundingClientRect) w = Math.round(host.getBoundingClientRect().width);
    if(!h && host.getBoundingClientRect) h = Math.round(host.getBoundingClientRect().height);
    if(!w) w = 360;
    if(!h) h = Math.round(w / 1.2);
    return { w: w, h: h };
  }
  /* 방 좌표계 — .mr-layer 상자가 실제 방(가구가 서는 자리)이다.
     전체 화면 마이룸(#mrStageMain)에서는 이 상자가 무대보다 작고 가운데에 떠 있어,
     창문 자리·입자를 방 좌표로 환산해야 무대 위에서 제자리에 맞는다. */
  function fxGeom(host){
    var s = fxSize(host);
    var g = { w: s.w, h: s.h, bx: 0, by: 0, bw: s.w, bh: s.h };
    var box = host.querySelector('.mr-layer');
    if(box && host.getBoundingClientRect){
      var hr = host.getBoundingClientRect(), br = box.getBoundingClientRect();
      if(br.width > 1 && br.height > 1){
        g.bx = br.left - hr.left; g.by = br.top - hr.top;
        g.bw = br.width; g.bh = br.height;
      }
    }
    return g;
  }
  function fitFx(fx){
    var host = fx && fx.parentNode;
    if(!host) return null;
    var g = fxGeom(host);
    fx.style.setProperty('--fx-w', g.w + 'px');
    fx.style.setProperty('--fx-h', g.h + 'px');
    /* 빛그림자는 무대가 아니라 가구가 놓이는 방 틀에 맞춘다.
       세로로 긴 화면에서는 방 틀 위 빈 벽이 넓으니 벽 빛을 그만큼 키워 위로 올린다 */
    var k = 1 + Math.min(.6, Math.max(0, g.by / g.bh) * .7);
    host.querySelectorAll('.mr-stained').forEach(function(d){
      var s = d.classList.contains('wall') ? k : 1;
      d.style.width = g.bw * s + 'px'; d.style.height = g.bh * s + 'px';
      d.style.left = g.bx + g.bw * .40 * (1 - s) + 'px';
      d.style.top = g.by + g.bh * (.5 * (1 - s) - (s - 1) / 3) + 'px';
    });
    return g;
  }

  /* 밤 — 은은한 금빛 불티 (자리·이동거리는 비율로 넣어 무대 크기가 바뀜에 따라 같이 움직인다) */
  function fxEmbers(fx, g){
    var count = (fx.getAttribute('data-snow') === '1' || fx.getAttribute('data-meteor') === '1'
      || fx.getAttribute('data-stained') === '1' || fx.getAttribute('data-rehearsal') === '1') ? EMBER_COUNT_MIXED : EMBER_COUNT;
    for(var i = 0; i < count; i++){
      var e = el('div', 'mr-ember' + (i % 5 === 0 ? ' hot' : ''));
      e.style.setProperty('--px', fxNum(rnd(0.06, 0.94), 3));
      e.style.setProperty('--py', fxNum(rnd(0.16, 0.94), 3));
      e.style.setProperty('--sz', fxNum(rnd(10, 21), 1) + 'px');
      e.style.setProperty('--d', fxNum(rnd(14, 25), 1) + 's');
      e.style.setProperty('--delay', fxNum(-rnd(0, 24), 1) + 's');
      e.style.setProperty('--gd', fxNum(rnd(4.5, 8.5), 1) + 's');
      e.style.setProperty('--gdelay', fxNum(-rnd(0, 8), 1) + 's');
      e.style.setProperty('--sway', fxNum(rnd(-0.055, 0.055), 3));
      e.style.setProperty('--rise', fxNum(-rnd(0.13, 0.33), 3));
      e.appendChild(el('i'));
      fx.appendChild(e);
    }
  }

  /* 낮 — 일렁이는 햇살(빛줄기·광선·바닥 번짐)은 넣지 않는다.
     · 화면 전체를 블렌드 레이어로 덮으면 방 효과(눈송이)가 가려지고 방이 하얗게 뜬다
     · 밤 불티와 같은 결로, 방 안을 아주 천천히 떠다니는 작은 빛알갱이만 남긴다 */
  function fxDayMotes(fx, g){
    for(var i = 0; i < MOTE_COUNT; i++){
      var m = el('div', 'mr-mote' + (i % 6 === 0 ? ' warm' : ''));
      m.style.setProperty('--px', fxNum(rnd(0.05, 0.95), 3));
      m.style.setProperty('--py', fxNum(rnd(0.12, 0.92), 3));
      m.style.setProperty('--sz', fxNum(rnd(5, 11), 1) + 'px');
      m.style.setProperty('--o', fxNum(rnd(.30, .58), 2));
      m.style.setProperty('--d', fxNum(rnd(19, 33), 1) + 's');
      m.style.setProperty('--delay', fxNum(-rnd(0, 30), 1) + 's');
      m.style.setProperty('--sway', fxNum(rnd(-0.05, 0.05), 3));
      m.style.setProperty('--rise', fxNum(-rnd(0.10, 0.26), 3));
      fx.appendChild(m);
    }
  }

  /* =========================================================
     ❄ 방 효과 — 사르르 눈송이 (room_fx · xmas_snow_fx)
     · 밤 불티·낮 햇살과 같은 .mr-fx 레이어에 겹쳐 그려 서로 자연스럽게 어우러진다
     · 바탕(.mr-flake)이 위→아래로 사르르 내려가고, 안쪽 조각(i)이 좌우로 살랑인다
       → 움직임은 transform 뿐이라 60fps. 필터(번짐)는 큰 조각에만 준다
     · 크기·속도·폭은 JS가 변수로 넣어 방 크기가 달라져도 비율이 유지된다
     ========================================================= */
  var SNOW_COUNT = 26;     /* 눈송이 개수 — 풍성한 연출 유지(시은 님 취향, 12→26 복구) */

  function fxSnow(fx, g){
    var layer = el('div', 'mr-snow');
    layer.setAttribute('aria-hidden', 'true');
    for(var i = 0; i < SNOW_COUNT; i++){
      var star = i % 3 === 0;          /* 3개 중 1개는 여섯 갈래 결정 — 큰 조각은 모두 결정 */
      var big = i % 6 === 0;
      var f = el('div', 'mr-flake' +
        (star ? ' star' : '') + (big ? ' big' : '') +
        (!star && i % 3 === 1 ? ' blue' : !star && i % 3 === 2 ? ' pink' : ''));
      f.style.setProperty('--px', fxNum(rnd(0.015, 0.985), 3));
      f.style.setProperty('--sz', fxNum(star ? (big ? rnd(24, 32) : rnd(14, 22)) : rnd(8, 15), 1) + 'px');
      f.style.setProperty('--o', fxNum(star ? rnd(.82, 1) : rnd(.5, .8), 2));
      f.style.setProperty('--d', fxNum(rnd(9, 18), 1) + 's');
      f.style.setProperty('--delay', fxNum(-rnd(0, 18), 1) + 's');
      f.style.setProperty('--sway', fxNum(rnd(0.012, 0.055), 3));
      f.style.setProperty('--sd', fxNum(rnd(2.4, 5.6), 1) + 's');
      f.appendChild(el('i'));
      layer.appendChild(f);
    }
    fx.appendChild(layer);
  }

  /* =========================================================
     🌠 방 효과 — 유성우 (room_fx · starlit_secret)
     · 위에서 대각선으로 금빛·연보라 별똥별이 간간이 스쳐 지나가고, 작은 별빛이 반짝인다
     · 눈송이와 같은 .mr-fx 레이어에 겹쳐 그린다 → 인형·가구·HUD 조작을 가리지 않는다
     · 움직임은 transform·opacity 뿐. 궤적 길이·폭은 --fx-w·--fx-h 에 비례한다
     ========================================================= */
  var METEOR_COUNT = 5;    /* 한 번에 흐르는 별똥별 — 많으면 산만해진다 */
  var TWINKLE_COUNT = 10;  /* 잔별 반짝임 — 14→10개로 줄여 불티와 겹쳐도 가볍게 */

  function fxMeteor(fx, g){
    var layer = el('div', 'mr-meteor');
    layer.setAttribute('aria-hidden', 'true');
    for(var i = 0; i < METEOR_COUNT; i++){
      var m = el('div', 'mr-shoot' + (i % 3 === 2 ? ' pale' : ''));
      m.style.setProperty('--px', fxNum(rnd(0.46, 1.02), 3));
      m.style.setProperty('--py', fxNum(rnd(-0.02, 0.42), 3));
      m.style.setProperty('--len', fxNum(rnd(0.19, 0.32), 3));
      m.style.setProperty('--dx', fxNum(-rnd(0.36, 0.54), 3));
      m.style.setProperty('--dy', fxNum(rnd(0.30, 0.46), 3));
      m.style.setProperty('--ang', fxNum(rnd(136, 146), 1) + 'deg');
      m.style.setProperty('--o', fxNum(rnd(0.8, 1), 2));
      m.style.setProperty('--d', fxNum(rnd(6.5, 10.5), 1) + 's');
      m.style.setProperty('--delay', fxNum(-rnd(0, 11), 1) + 's');
      m.appendChild(el('i'));
      layer.appendChild(m);
    }
    for(var j = 0; j < TWINKLE_COUNT; j++){
      var t = el('div', 'mr-twinkle' + (j % 4 === 0 ? ' big' : ''));
      t.style.setProperty('--px', fxNum(rnd(0.04, 0.96), 3));
      t.style.setProperty('--py', fxNum(rnd(0.04, 0.92), 3));
      t.style.setProperty('--sz', fxNum(rnd(6, 16), 1) + 'px');
      t.style.setProperty('--o', fxNum(rnd(0.45, 0.95), 2));
      t.style.setProperty('--d', fxNum(rnd(3.2, 7.5), 1) + 's');
      t.style.setProperty('--delay', fxNum(-rnd(0, 8), 1) + 's');
      layer.appendChild(t);
    }
    fx.appendChild(layer);
  }

  /* =========================================================
     🕰 방 효과 — 스테인드글라스 빛무리 (room_fx · antique_room_fx)
     · 아치 창문의 꽃무늬가 벽과 바닥에 빛그림자로 비친다 (그림: antique_room_fx_light.webp)
     · 벽 빛은 가구·인형 뒤에, 바닥 빛은 깔개와 가구 위에 비친다
     · 색을 먹이는 층과 빛을 더하는 층 두 겹씩. 방 그림과 섞이도록 .mr-fx 안이 아니라 무대에 바로 얹는다
     · 움직임은 opacity·transform 뿐. 동작 줄이기 설정에서는 CSS가 애니메이션을 끈다
     ========================================================= */
  function fxStained(host, before){
    ['wall tint', 'wall glow', 'floor tint', 'floor glow'].forEach(function(kind){
      var d = el('div', 'mr-stained ' + kind);
      d.setAttribute('aria-hidden', 'true');
      host.insertBefore(d, before);
    });
  }

  /* 💌 방 효과 — 연습실 스탠드 조명 (room_fx · cfr_room_fx)
     · 양쪽 가장자리의 크림색 조명이 천천히 켜졌다 잦아들고, 접은 종이 하트가 드문드문 내려온다
     · 하트 그림은 원화의 조명 옆면에서 오려 냈다. 동작 줄이기에서는 멈춘 빛만 남는다(CSS) */
  var HEART_COUNT = 6;
  function fxRehearsal(fx){
    var layer = el('div', 'mr-rehearsal');
    layer.setAttribute('aria-hidden', 'true');
    for(var i = 0; i < HEART_COUNT; i++){
      var h = el('div', 'mr-heart');
      h.style.setProperty('--px', fxNum((i + rnd(.15, .85)) / HEART_COUNT, 3));
      h.style.setProperty('--sz', fxNum(rnd(12, 19), 1) + 'px');
      h.style.setProperty('--d', fxNum(rnd(17, 25), 1) + 's');
      h.style.setProperty('--delay', fxNum(-rnd(0, 25), 1) + 's');
      h.style.setProperty('--sway', fxNum(rnd(.02, .05), 3));
      h.style.setProperty('--sd', fxNum(rnd(3.4, 5.6), 1) + 's');
      h.appendChild(el('i'));
      layer.appendChild(h);
    }
    fx.appendChild(layer);
  }

  /* 입자 채우기 — 무대 크기를 읽은 뒤에만 그린다. 화면이 꺼져 있어 크기가 0이면
     다시 불릴 때까지 기다렸다가(화면에 나타나면) 제대로 그린다. */
  function fxFill(fx, night, force){
    if(fx.getAttribute('data-filled') === '1') return true;
    var g = fitFx(fx);
    if(!g || g.w < 8 || g.h < 8){
      if(!force) return false;
      g = { w: 360, h: 300, bx: 0, by: 0, bw: 360, bh: 300 };
    }
    if(night) fxEmbers(fx, g);
    else fxDayMotes(fx, g);
    if(fx.getAttribute('data-snow') === '1') fxSnow(fx, g);
    if(fx.getAttribute('data-meteor') === '1') fxMeteor(fx, g);
    if(fx.getAttribute('data-rehearsal') === '1') fxRehearsal(fx);
    fx.setAttribute('data-filled', '1');
    return true;
  }

  function buildFx(host, night, fxItem){
    if(!host) return;
    /* 13번째 슬롯 '방 효과' — room_fx 의 효과(눈송이·유성우·빛무리)를 같은 레이어에 함께 그린다 */
    var snow = !!(fxItem && fxItem.kind === 'fx' && fxItem.effect === 'snow');
    var meteor = !!(fxItem && fxItem.kind === 'fx' && fxItem.effect === 'meteor');
    var stained = !!(fxItem && fxItem.kind === 'fx' && fxItem.effect === 'stained');
    var rehearsal = !!(fxItem && fxItem.kind === 'fx' && fxItem.effect === 'rehearsal');
    var fx = el('div', 'mr-fx ' + (night ? 'mr-fx-night' : 'mr-fx-day') +
      (snow ? ' mr-fx-snow' : '') + (meteor ? ' mr-fx-meteor' : '') +
      (stained ? ' mr-fx-stained' : ''));
    fx.setAttribute('aria-hidden', 'true');
    if(snow) fx.setAttribute('data-snow', '1');
    if(meteor) fx.setAttribute('data-meteor', '1');
    if(stained) fx.setAttribute('data-stained', '1');
    if(rehearsal) fx.setAttribute('data-rehearsal', '1');

    host.appendChild(fx);
    if(stained) fxStained(host, fx);
    if(fxFill(fx, night)) return fx;

    /* 아직 화면이 꺼져 있어 크기를 못 읽었다 — 나타날 때까지 잠깐 기다렸다 그린다 */
    var tries = 0;
    (function retry(){
      if(!fx.isConnected) return;
      if(fxFill(fx, night)) return;
      if(++tries > 40){ fxFill(fx, night, true); return; }   /* 최대 ~0.7초 */
      if(window.requestAnimationFrame) requestAnimationFrame(retry);
      else setTimeout(retry, 24);
    })();
    return fx;
  }

  /* =========================================================
     🧸 나의 단짝 — 방 한가운데 대왕 인형 · 머리 위 말풍선
     · 자리: 왼쪽 진열장과 오른쪽 창문 사이, 러그·침대 위쪽 가운데
     · 좌표는 방 무대 기준 left(가로 %) · bottom(세로 %) · w(가로 %)
     · 말풍선은 방 무대 안에서만 움직인다 — HUD·화면 밖으로 잘리지 않게
     ========================================================= */
  var PARTNER_PLACE = { left: 30.8, bottom: 37.8, w: 37.0 };
  var BUBBLE_MS = 3800;                     /* 말풍선 유지 시간 */
  var partnerRecent = {};                   /* 인형 id -> 최근에 띄운 대사 3개 */
  var bubbleTimer = null;

  function partnerData(){ return window.ClawPartner || null; }
  function partnerDoll(){
    var id = S.partner;
    return id ? game().dollById(id) : null;
  }
  function clearBubbleTimer(){
    if(bubbleTimer){ clearTimeout(bubbleTimer); bubbleTimer = null; }
  }

  /* 말풍선 자리 — 인형 머리 위, 넘치면 방 안쪽으로 밀거나 얼굴 아래로 내린다 */
  function placeBubble(host, node, b){
    var hr = host.getBoundingClientRect();
    var nr = node.getBoundingClientRect();
    var bw = b.offsetWidth, bh = b.offsetHeight;
    var cx = nr.left - hr.left + nr.width / 2;
    var headY = nr.top - hr.top + nr.height * 0.30;
    var left = cx - bw / 2;
    var maxLeft = hr.width - bw - 8;
    if(left > maxLeft) left = maxLeft;
    if(left < 8) left = 8;
    var top = headY - bh - 8;
    if(top < 8) top = nr.top - hr.top + nr.height * 0.52;   /* 위가 좁으면 얼굴 아래로 */
    if(top + bh > hr.height - 8) top = Math.max(8, hr.height - bh - 8);
    b.style.left = Math.round(left) + 'px';
    b.style.top = Math.round(top) + 'px';
    b.style.setProperty('--tail', Math.round(Math.min(Math.max(cx - left, 16), bw - 16)) + 'px');
  }

  function showPartnerLine(host, node, dollId){
    var P = partnerData();
    if(!P || !host || !node) return;
    var text = P.pick(dollId, partnerRecent[dollId] || []);
    if(!text) return;
    partnerRecent[dollId] = [text].concat(partnerRecent[dollId] || []).slice(0, 3);

    var b = host.querySelector('.mr-partner-bubble');
    if(!b){
      b = el('div', 'mr-partner-bubble');
      b.setAttribute('role', 'status');
      host.appendChild(b);
    }
    clearBubbleTimer();
    b.textContent = text;
    b.classList.remove('show');
    b.style.visibility = 'hidden';
    placeBubble(host, node, b);
    b.style.visibility = '';
    void b.offsetWidth;
    b.classList.add('show');
    bubbleTimer = setTimeout(function(){
      bubbleTimer = null;
      b.classList.remove('show');
    }, BUBBLE_MS);
  }

  function bumpPartner(node){
    if(!node) return;
    node.classList.remove('tap');
    void node.offsetWidth;
    node.classList.add('tap');
  }

  /* 진열 자리 위치 — 아이템 상자 기준 % → 무대 기준 % */
  function plushRect(it, slot){
    var hStage = itemHeightPct(it);
    return {
      left: it.place.left + it.place.w * (slot.x / 100) - it.place.w * (slot.w / 100) / 2,
      bottom: it.place.bottom + hStage * (slot.y / 100),
      width: it.place.w * (slot.w / 100)
    };
  }

  function renderStage(host, opt){
    if(!host) return;
    opt = opt || {};
    var layout = opt.layout || S.layout;
    var plush = opt.plush || S.plush;
    var night = isNight();
    var plushMode = !!opt.plushMode;

    host.className = 'mr-stage' + (night ? ' night' : '') + (opt.cls ? ' ' + opt.cls : '');
    host.removeAttribute('data-cutout');
    clearBubbleTimer();
    host.innerHTML = '';

    /* 1·2 — 배경 · 바닥 (독립 레이어: 배경과 바닥은 서로를 바꾸지 않는다) */
    var bg = D.itemById(layout.background);
    var fl = D.itemById(layout.floor);
    var wall = el('div', 'mr-wall');
    var floor = el('div', 'mr-floor');
    if(bg){
      var bgPic = (night && bg.nightImg) ? bg.nightImg : bg.img;
      wall.style.backgroundImage = 'url("' + bgPic + '")';
      if(bg.nightTint) wall.setAttribute('data-night', bg.nightTint);
      /* 하단이 뚫린(야외) 배경 — 바닥 레이어를 위로 늘려 흰 공백을 가린다 */
      if(bg.cutout) host.setAttribute('data-cutout', '1');
    }
    if(fl){
      floor.style.backgroundImage = 'url("' + fl.img + '")';
      if(fl.nightTint) floor.setAttribute('data-night', fl.nightTint);
      if(bg && bg.floorTop != null) floor.style.top = bg.floorTop + '%';
    }
    if(opt.highlight === 'background') wall.classList.add('sel');
    if(opt.highlight === 'floor') floor.classList.add('sel');
    host.appendChild(wall);
    host.appendChild(floor);
    var shade = el('div', 'mr-shade');
    host.appendChild(shade);

    /* 3~6 — 벽면 장식 · 후면 가구 · 러그 · 전면 가구·소품 */
    var layers = {};
    D.ROOM_SLOTS.forEach(function(sl){
      if(sl.layer < 3) return;
      var it = D.itemById(layout[sl.id]);
      if(!it) return;
      /* 13번째 '방 효과' 는 무대에 그림을 두지 않는다 — 아래 buildFx 에서 눈을 내린다 */
      if(it.kind === 'fx') return;
      if(!layers[sl.layer]){
        layers[sl.layer] = el('div', 'mr-layer');
        layers[sl.layer].style.zIndex = sl.layer;
        host.appendChild(layers[sl.layer]);
      }
      var node = el('div', 'mr-item mr-' + sl.id.replace(/_/g,'-'));
      node.setAttribute('data-item', it.id);
      node.setAttribute('data-slot', sl.id);
      node.style.left = it.place.left + '%';
      node.style.width = it.place.w + '%';
      node.style.bottom = it.place.bottom + '%';
      if(it.kind === 'bg') return;

      if(sl.id === 'wall_right'){
        var pic = (night && it.night) ? it.night : it.img;
        node.classList.add('mr-window');
        node.innerHTML = '<img src="' + pic + '" alt="' + esc(it.name) + '" draggable="false">';
      } else {
        node.innerHTML = '<img src="' + it.img + '" alt="' + esc(it.name) + '" draggable="false">';
      }
      if(night){
        var spots = glowSpots(it);
        spots.forEach(function(sp){
          var gx0 = (sp.x == null ? 50 : sp.x);
          var gl = el('div', 'mr-lampglow');
          gl.style.left = (gx0 - sp.r) + '%';
          gl.style.top = (sp.y - sp.r) + '%';
          gl.style.width = (sp.r * 2) + '%';
          node.appendChild(gl);
        });
        if(it.nightAura) node.classList.add('glowwarm');
      }
      if(opt.highlight && opt.highlight === sl.id) node.classList.add('sel');
      layers[sl.layer].appendChild(node);
    });

    /* 7 — 진열된 인형 */
    var plushLayer = el('div', 'mr-layer mr-plush-layer');
    plushLayer.style.zIndex = 7;
    host.appendChild(plushLayer);
    D.ROOM_SLOTS.forEach(function(sl){
      if(!sl.plush) return;
      var it = D.itemById(layout[sl.id]);
      if(!it || !it.plushSlots) return;
      var arr = plush[sl.id] || [];
      it.plushSlots.forEach(function(ps, idx){
        var doll = arr[idx];
        if(!doll) return;
        var r = plushRect(it, ps);
        var node = el(plushMode ? 'button' : 'div', 'mr-plush');
        node.setAttribute('data-plush', sl.id + ':' + idx);
        node.style.left = r.left + '%';
        node.style.bottom = r.bottom + '%';
        node.style.width = r.width + '%';
        if(plushMode){
          node.classList.add('live');
          bindPlushSlot(node, sl.id, idx, doll);
        }
        var cv = game().makeThumb(doll, 132);
        node.appendChild(cv);
        plushLayer.appendChild(node);
      });
      /* 빈 자리 표시 (인형 배치 화면에서만) */
      if(plushMode && opt.showEmpty){
        it.plushSlots.forEach(function(ps, idx){
          if(arr[idx]) return;
          var r = plushRect(it, ps);
          var e2 = el('button', 'mr-plush-empty');
          bindPlushSlot(e2, sl.id, idx);
          e2.setAttribute('data-plush-empty', sl.id + ':' + idx);
          e2.style.left = (r.left + r.width * 0.19) + '%';
          e2.style.bottom = r.bottom + '%';
          e2.style.width = (r.width * 0.62) + '%';
          e2.innerHTML = '<span>+</span>';
          plushLayer.appendChild(e2);
        });
      }
    });

    /* 7.5 — 나의 단짝 : 방 한가운데 대왕 인형 (터치하면 말풍선) */
    var partnerId = (opt.partner !== undefined) ? opt.partner : S.partner;
    if(!opt.plushMode && partnerId){
      var pDoll = game().dollById(partnerId);
      if(pDoll){
        var pLayer = el('div', 'mr-layer mr-partner-layer');
        pLayer.style.zIndex = 7;
        var pNode = el('div', 'mr-partner live');
        pNode.setAttribute('data-partner', pDoll.id);
        pNode.setAttribute('role', 'button');
        pNode.setAttribute('tabindex', '0');
        pNode.setAttribute('aria-label', pDoll.name + '에게 말 걸기');
        pNode.style.left = PARTNER_PLACE.left + '%';
        pNode.style.bottom = PARTNER_PLACE.bottom + '%';
        pNode.style.width = PARTNER_PLACE.w + '%';
        pNode.appendChild(game().makeThumb(pDoll.id, 380));
        pLayer.appendChild(pNode);
        host.appendChild(pLayer);
      }
    }

    /* 8 — 유리 앞면(스노우볼 등) : 인형 위에 얇게 덮어 구슬 속에 들어간 것처럼
       가구와 같은 .mr-layer 좌표계에 넣어야 위치·크기가 가구와 맞는다(전체 화면 방은 레이어가 무대 상자와 다르다) */
    var glassLayer = null;
    D.ROOM_SLOTS.forEach(function(sl){
      var it = D.itemById(layout[sl.id]);
      if(!it || !it.glass) return;
      var g = it.glass, ih = itemHeightPct(it);
      var gnode = el('div', 'mr-glass');
      gnode.setAttribute('data-glass', it.id);
      gnode.style.left = (it.place.left + it.place.w * (g.left / 100)) + '%';
      gnode.style.width = (it.place.w * (g.w / 100)) + '%';
      gnode.style.height = (ih * (g.h / 100)) + '%';
      gnode.style.bottom = (it.place.bottom + ih * ((100 - g.top - g.h) / 100)) + '%';
      if(!glassLayer){
        glassLayer = el('div', 'mr-layer mr-glass-layer');
        glassLayer.style.zIndex = 8;
        host.appendChild(glassLayer);
      }
      glassLayer.appendChild(gnode);
    });

    /* 9 — 야간 조명 번짐 */
    if(night){
      var lampIt = D.itemById(layout.decor_right);
      if(lampIt && lampIt.nightGlow){
        var glow = el('div', 'mr-nightglow');
        var gx = lampIt.place.left + lampIt.place.w * (lampIt.nightGlow.x / 100);
        var gh = itemHeightPct(lampIt);
        var gyTop = 100 - lampIt.place.bottom - gh;
        var gy = gyTop + gh * (lampIt.nightGlow.y / 100);
        var gr = lampIt.place.w * 2.4;
        glow.style.left = (gx - gr / 2) + '%';
        glow.style.top = (gy - gr / 2) + '%';
        glow.style.width = gr + '%';
        host.appendChild(glow);
      }
    }

    /* 10 — 분위기 이펙트 (낮 햇살·빛 먼지 / 밤 불티) + 13번째 방 효과(눈송이)
       · 인형 배치 편집·상점 미리보기처럼 조작하는 화면은 opt.fx:false 로 끈다 */
    if(!plushMode && opt.fx !== false) buildFx(host, night, D.itemById(layout.room_fx));
  }

  /* ---------- 화면 헤더 ---------- */
  var ICON_GRID = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">' +
    '<rect x="1.6" y="1.6" width="5.4" height="5.4" rx="1.6"/><rect x="9" y="1.6" width="5.4" height="5.4" rx="1.6"/>' +
    '<rect x="1.6" y="9" width="5.4" height="5.4" rx="1.6"/><rect x="9" y="9" width="5.4" height="5.4" rx="1.6"/></svg>';
  var ICON_THEME = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">' +
    '<path d="M8 1.8 14 5 8 8.2 2 5z"/><path d="M2.8 8.2 8 10.9 13.2 8.2"/><path d="M2.8 11.2 8 13.9 13.2 11.2"/></svg>';

  /* =========================================================
     헤더 · 코인
     ========================================================= */
  function headHTML(title, backGo, backLabel, ico){
    return '' +
      '<button class="back mr-back" type="button" data-go="' + backGo + '" aria-label="' + esc(backLabel) + '">←</button>' +
      '<h2 class="mr-title"><i class="mr-title-ico">' + (ico || '🏠') + '</i><span>' + esc(title) + '</span></h2>' +
      '<span class="mr-coin"><i aria-hidden="true">🪙</i><b>' + fmt(coins()) + '</b></span>';
  }

  /* 상단 바 — 다이아(서버가 알려 준 값, 받기 전에는 '-') · 별빛 보석 */
  function syncHud(){
    var st = window.ClawTown.game && window.ClawTown.game.state, shop = window.ClawDiaShop;
    var dia = shop ? shop.balance() : 0, gem = st && st.workshop && st.workshop.stock && st.workshop.stock.gem;
    [['hudDia', dia === null ? '-' : fmt(dia)], ['hudGem', fmt(Number(gem) || 0)]].forEach(function(r){
      var box = $(r[0]);
      if(box && box.textContent !== r[1]) box.textContent = r[1];
    });
  }
  function syncCoins(){
    syncHud();
    var c = fmt(coins());
    var list = document.querySelectorAll('.mr-coin b');
    for(var i=0;i<list.length;i++){ if(list[i].textContent !== c) list[i].textContent = c; }
    var sc = $('shopSellCoins'); if(sc && sc.textContent !== c) sc.textContent = c;
  }

  /* =========================================================
     메인 화면
     ========================================================= */
  function renderMain(){
    renderStage($('mrStageMain'), { cls:'mr-stage-main' });

    var w = $('mrWelcome');
    if(w){
      var show = !S.welcome;
      w.hidden = !show;
      w.innerHTML = show
        ? '<div class="mr-welcome-cat" aria-hidden="true"></div>' +
          '<p class="mr-welcome-txt">' + esc(WELCOME) + '</p>' +
          '<button class="mr-welcome-close" type="button" data-mr="welcome-close" aria-label="안내 닫기">✕</button>'
        : '';
    }
    var names = $('mrMainDolls');
    if(names){
      var n = 0;
      for(var k in S.plush){ (S.plush[k]||[]).forEach(function(d){ if(d) n++; }); }
      names.textContent = n > 0 ? '진열한 인형 ' + n + '명' : '진열장이 비어 있어요';
    }
    syncCoins();
  }

  /* =========================================================
     인테리어 화면
     ========================================================= */
  function renderInterior(){
    var head = $('mrHeadInt');
    if(head) head.innerHTML = headHTML('상점', UI.fromMap ? 'map' : 'myroom', UI.fromMap ? '마을로' : '마이룸으로', '🛍️');

    /* 상점 상단 카테고리 탭 — 배열(SHOP_CATS)만 늘리면 가로로 붙는다 */
    var shopBar = $('shopCats');
    if(shopBar){
      if(!shopCatById(UI.shopCat) || (UI.shopCat === 'dia' && !diaShopOpen())) UI.shopCat = SHOP_CATS[0].id;
      shopBar.innerHTML = SHOP_CATS.filter(function(c){
        return c.id === 'dia' ? diaShopOpen() : c.id !== 'items' || shopProducts().length;
      }).map(function(c){
        var on = c.id === UI.shopCat;
        var catIco = c.emoji
          ? '<em class="shop-cat-emoji">' + c.emoji + '</em>'
          : '<img src="' + (c.img || 'assets/renewal-v2/' + c.art + '.png') + '" alt="">';
        return '<button class="shop-cat' + (on ? ' on' : '') + '" type="button" role="tab"' +
          ' aria-selected="' + on + '" data-mr="shop-cat" data-v="' + c.id + '">' +
          '<span class="shop-cat-ico" aria-hidden="true">' + catIco + '</span>' +
          esc(c.name) + '</button>';
      }).join('');
    }
    if(UI.shopCat === 'sell'){ renderSellTab(); return; }
    if(UI.shopCat !== 'furniture'){ renderGeneral(); return; }
    if(UI.interiorTab === 'catalog'){ renderGeneral(); return; }

    var tabs = $('mrIntTabs');
    if(tabs){
      tabs.innerHTML =
        '<button class="mr-tab" type="button" data-mr="int-tab" data-v="catalog">상품</button>' +
        '<button class="mr-tab' + (UI.interiorTab==='kind'?' on':'') + '" type="button" role="tab" aria-selected="' + (UI.interiorTab==='kind') + '" data-mr="int-tab" data-v="kind">' +
          ICON_GRID + '종류별</button>' +
        '<button class="mr-tab' + (UI.interiorTab==='theme'?' on':'') + '" type="button" role="tab" aria-selected="' + (UI.interiorTab==='theme') + '" data-mr="int-tab" data-v="theme">' +
          ICON_THEME + '테마별</button>';
    }

    renderStage($('mrStageInt'), {
      layout: previewLayout(),
      highlight: UI.pickerSlot,
      fx: false,                 /* 상점 미리보기는 조작 중 — 반짝임 없이 가볍게 */
      cls: 'mr-stage-int'
    });

    var stage = $('mrStageInt');
    if(stage) stage.hidden = false;
    var wrap = stage ? stage.closest('.mr-stage-wrap') : null;
    if(wrap) wrap.hidden = false;
    if(tabs) tabs.hidden = false;
    var prod = $('shopProducts');
    if(prod) prod.hidden = true;

    var badge = $('mrAppliedBadge');
    if(badge){
      var cur = D.itemById(UI.pickerSlot ? (S.layout[UI.pickerSlot]) : null);
      if(UI.pickerSlot){
        var sl = D.slotById(UI.pickerSlot);
        badge.innerHTML = '<span class="mr-badge-ico">✔</span> 현재 적용 중 · <b>' +
          esc(cur ? cur.name : '없음') + '</b>';
        badge.hidden = false;
      } else {
        badge.hidden = true;
      }
    }

    var slots = $('mrSlots');
    var themes = $('mrThemes');
    var picker = $('mrPicker');
    var cats = $('mrCats');
    if(UI.interiorTab === 'theme'){
      if(cats) cats.hidden = true;
      if(slots) slots.hidden = true;
      if(picker) picker.hidden = true;
      if(themes){ themes.hidden = false; renderThemes(themes); }
    } else if(UI.pickerSlot){
      if(cats) cats.hidden = true;
      if(slots) slots.hidden = true;
      if(themes) themes.hidden = true;
      if(picker){ picker.hidden = false; renderPicker(picker); }
    } else {
      if(cats){ cats.hidden = false; renderCats(cats); }
      if(slots){ slots.hidden = false; renderSlotGrid(slots); }
      if(themes) themes.hidden = true;
      if(picker) picker.hidden = true;
    }
    syncCoins();
  }

  /* =========================================================
     상점 · 상품 목록 (추천 · 아이템 · 재료 · 가구)
     · 품목은 CLAW_DATA.SHOP_PRODUCTS 배열에만 추가하면 카드가 붙는다
     ========================================================= */
  function shopCatById(id){
    for(var i=0;i<SHOP_CATS.length;i++) if(SHOP_CATS[i].id === id) return SHOP_CATS[i];
    return null;
  }
  function shopProducts(){ return (window.CLAW_DATA && window.CLAW_DATA.SHOP_PRODUCTS) || []; }

  function renderGeneral(){
    var stage = $('mrStageInt');
    if(stage) stage.hidden = true;
    var wrap = stage ? stage.closest('.mr-stage-wrap') : null;
    if(wrap) wrap.hidden = true;
    var tabs = $('mrIntTabs');
    if(tabs) tabs.hidden = true;
    ['mrCats','mrSlots','mrThemes','mrPicker','mrAppliedBadge'].forEach(function(id){
      var e = $(id); if(e) e.hidden = true;
    });

    var host = $('shopProducts');
    if(!host) return;
    host.hidden = false;
    delete host.dataset.period;
    if(UI.shopCat === 'dia'){ window.ClawDiaShop.render(host); syncCoins(); return; }
    var g = game();
    var certificate = D.itemById('citizen_certificate');
    var owned = !!S.owned[certificate.id] || S.layout[certificate.slot] === certificate.id;
    var category = UI.shopCat;
    /* 테마에 속하지 않는 단품 가구(theme:null, 예: 광산 단품 4종)의 필터 값 */
    var SHOP_SINGLE = '__single';
    /* 가구 상품 목록 — 기본 자취방 가구(0코인·이미 보유)는 상품이 아니므로 뺀다 */
    function onSale(it){
      return buyableItem(it) && !it.rewardOnly && !seasonClosedFor(it) && it.price > 0 && it.theme !== 'starter_room';
    }
    var hasSingle = D.ROOM_ITEMS.some(function(it){ return !it.theme && onSale(it); });
    var products = category === 'furniture' ? D.ROOM_ITEMS.filter(function(it){
      var key = it.theme || SHOP_SINGLE;
      return onSale(it) && (!UI.shopTheme || key === UI.shopTheme);
    }) : category === 'materials'
      ? Object.entries(WorkshopData.materialShop).map(function(entry){
          var id = entry[0];
          return { id:id, name:WorkshopData.names[id], price:entry[1][0], kind:'material',
            img:'assets/workshop/' + id + '.webp' };
        })
      : category === 'items' ? shopProducts() : owned ? [] : [{
        id:certificate.id, name:certificate.name, img:certificate.img, price:0, kind:'certificate'
      }];
    var pages = Math.max(1, Math.ceil(products.length / 16));
    UI.shopPage = Math.min(UI.shopPage || 0, pages - 1);
    var now = Date.now();
    host.dataset.period = String(WorkshopCore.period(now));
    host.innerHTML = (category === 'general' ? '<div class="shop-adgift" id="shopAdGift"></div><div class="shop-featured"></div><div class="shop-deals"></div>' : '') +
      (category === 'furniture' ? '<div class="shop-pages"><label>테마 <select id="shopTheme"><option value="">전체</option>' +
        (hasSingle ? '<option value="' + SHOP_SINGLE + '"' + (UI.shopTheme === SHOP_SINGLE ? ' selected' : '') + '>단품 소품</option>' : '') +
        D.ROOM_THEMES.filter(function(theme){
          return D.ROOM_ITEMS.some(function(it){ return it.theme === theme.id && onSale(it); });
        }).map(function(theme){
          return '<option value="' + esc(theme.id) + '"' + (UI.shopTheme === theme.id ? ' selected' : '') + '>' +
            esc(theme.name) + '</option>';
        }).join('') + '</select></label><button type="button" data-mr="int-tab" data-v="kind">방에서 미리보기</button></div>' : '') +
      (category === 'materials' ? '<p class="shop-restock">재입고까지 <time id="shopRestock"></time></p><p class="shop-fx-note">재료는 가구 효과(상점 할인·구매 환급) 대상이 아니에요</p>' : '') +
      '<div class="shop-grid">' + products.slice(UI.shopPage * 16, UI.shopPage * 16 + 16).map(function(it){
        var left = it.kind === 'material' ? WorkshopCore.materialRemaining(g.state, it.id, now) : null;
        var action = category === 'furniture' ? 'shop-furniture' : it.kind === 'certificate' ? 'certificate' : 'shop-detail';
        return '<button type="button" class="shop-tile' + (left === 0 ? ' sold-out' : '') +
          '" data-mr="' + action + '" data-v="' + esc(it.id) + '">' + productArt(it) +
          '<b>' + esc(it.name) + '</b><span>' + (category === 'furniture' && ownsItem(it) ? '보유' : shopTilePrice(it, category === 'materials')) +
          '</span>' + (left === null ? '' : '<small>' + (left ? '남은 수량 ' + left : '품절') + '</small>') + '</button>';
      }).join('') + '</div>' + (pages > 1 ? '<div class="shop-pages">' +
        '<button data-mr="shop-page" data-v="-1"' + (UI.shopPage === 0 ? ' disabled' : '') + '>이전</button>' +
        '<span>' + (UI.shopPage + 1) + ' / ' + pages + '</span>' +
        '<button data-mr="shop-page" data-v="1"' + (UI.shopPage + 1 === pages ? ' disabled' : '') + '>다음</button></div>' : '');
    var themeFilter = $('shopTheme');
    if(themeFilter) themeFilter.addEventListener('change', function(){
      UI.shopTheme = themeFilter.value;
      UI.shopPage = 0;
      renderInterior();
    });
    renderAdGift(host.querySelector('.shop-adgift'), now);
    renderFeatured(host.querySelector('.shop-featured'), now);
    renderDeals(host.querySelector('.shop-deals'), now);
    shopRestock();
    syncCoins();
  }

  /* =========================================================
     📺 광고 보상 — 보상형 광고 (js/ads.js · Phase 3 확장)
     · 시은 님 확정(id=186 · #46722 · #46733): 유료 BM 전 전 재화를 광고로 선오픈
       · 광산 입장권 +1장 × 하루 3회 (단일 입장권 풀 count 에 상한 없이 적립 · 광산 안 팝업 없음 — 이 섹션으로 이동)
       · 코인 300 × 5회 · 일반 재화(원석·원단·초기화 티켓) × 5회
       · 무지개 원석 +1 × 1/일 · 별빛 보석 +1 × 1/일 · 각성 티켓 1장 × 1/주(서버 RPC 배포 후)
       · 슬롯별 한도만 — 하루 총 상한 없음(시은 님 [#47409]) · '광고 제거' 패스(adFree) 훅
     · 횟수는 KST 00:00 에 새로 시작하고, 세이브의 ads 필드에 남긴다
     · 웹 브라우저·ID 미설정 빌드에서는 광고를 부르지 않고 안내만 적는다
     ========================================================= */
  /* 광고 보상 카드 — 큰 아이콘(실제 게임 아트 · 없으면 이모지) + 짧은 이름 + 우상단 카운트 + 짧은 버튼.
     부제·설명 줄은 넣지 않는다(시은 님 [#47255] "글씨가 너무 많아 상점에 / 다 설명할 필요는 없어"). */
  function adGiftCard(ads, slot, now){
    var kind = slot.kind, title = slot.name;
    var why = ads.blockReason(kind, now);
    var on = !why;
    var lim = ads.limit(kind);
    var used = Math.min(lim, lim - ads.remaining(kind, now));
    /* 🎁 재료 선택(item) 카드 — 광고 준비 전·한도 소진이어도 카드를 눌러 10종 목록 팝업을 열 수 있다 */
    var picker = !!(kind === 'item' && ads.ITEM_REWARDS && ads.ITEM_REWARDS.length);
    var act = on ? '📺 받기' : why === 'daily-limit' ? '완료' : picker ? '고르기' : '준비 중';
    var nameEn = title;
    try { if(window.I18n && window.I18n.t) nameEn = window.I18n.t(title); } catch(e){}
    var ico = slot.img
      ? '<img src="' + esc(slot.img) + '" alt="" draggable="false" decoding="async">'
      : '<span class="adgift-emoji" aria-hidden="true">' + slot.icon + '</span>';
    return '<button type="button" class="adgift' + (on ? '' : ' is-off') + (picker ? ' has-pick' : '') + '" data-mr="ad-gift" data-v="' + kind + '"' +
      (on || picker ? '' : ' disabled aria-disabled="true"') + ' aria-label="' + esc(nameEn + ' · ' + used + '/' + lim) + '">' +
      '<span class="adgift-ico" aria-hidden="true">' + ico + '</span>' +
      '<span class="adgift-txt"><b>' + esc(title) + '</b></span>' +
      (picker ? '<span class="adgift-info" aria-hidden="true">?</span>' : '') +
      '<span class="adgift-count" data-ad-count="' + kind + '">' + used + '/' + lim + '</span>' +
      '<span class="adgift-act">' + esc(act) + '</span></button>';
  }
  function renderAdGift(host, now){
    if(!host) return;
    var ads = window.ClawAds;
    if(!ads){ host.hidden = true; host.innerHTML = ''; return; }
    host.hidden = false;
    if(ads.adFree()){
      host.innerHTML = '<div class="adgift-head"><b>📺 광고 보상</b></div>' +
        '<p class="adgift-note">' + esc(ads.notice('coin', now)) + '</p>';
      return;
    }
    var st = ads.status();
    var cards = ads.SHOP_SLOTS.map(function(s){ return adGiftCard(ads, s, now); }).join('');
    var note = '';
    if(!st.ready) note = '<p class="adgift-note">' + esc(ads.notice('coin', now)) + '</p>';
    if(ads.SHOP_SLOTS.some(function(s){ return s.kind === 'dia'; })) note += '<p class="adgift-note">다이아는 8~20개가 같은 확률로 나와요</p>';
    host.innerHTML = '<div class="adgift-head"><b>📺 광고 보상</b></div>' +
      '<div class="adgift-grid">' + cards + '</div>' + note;
  }

  /* 🎁 재료 선택 상자 — 상점 광고 보상 kind 'item' (10종 중 택1 · 시은 님 [#48622]).
     · 목록·아이콘·이름은 ClawAds.ITEM_REWARDS 를 그대로 읽는다(지급표가 바뀌면 팝업도 따라간다).
     · 광고 SDK 설정 전(웹·ID 비어 있음·준비 중)에는 목록만 보여 주고, 행을 고르거나 받기를 눌러도
       지급하지 않고 ads.notice('item') 안내만 띄운다 — 임의 무상 지급 없음.
     · 광고가 준비되면 고른 id 로 ads.show('item', { choice: id }) → ads.claim('item', { choice }) 로 지급. */
  function openItemPicker(){
    var ads = window.ClawAds, g = game();
    if(!ads || !Array.isArray(ads.ITEM_REWARDS) || !ads.ITEM_REWARDS.length) return;
    var list = ads.ITEM_REWARDS;
    var now = Date.now();
    var why = ads.blockReason('item', now);
    var lim = ads.limit('item');
    var dialog = document.createElement('dialog');
    dialog.className = 'shop-detail food-detail adpick-dialog';
    dialog.setAttribute('aria-label', '재료 선택');
    dialog.innerHTML = '<h2>재료 선택</h2>' +
      '<p class="adpick-sub">광고를 보면 고른 재료 1개를 받아요 · 하루 ' + lim + '번</p>' +
      '<div class="adpick-list" role="radiogroup" aria-label="받을 재료">' +
        list.map(function(it){
          return '<button type="button" class="adpick-row" role="radio" aria-checked="false" data-adpick="' + esc(it.id) + '">' +
            '<span class="adpick-ico">' + (it.img ? '<img src="' + esc(it.img) + '" alt="" draggable="false" decoding="async">' : '<em aria-hidden="true">' + (it.icon || '🎁') + '</em>') + '</span>' +
            '<b>' + esc(it.name) + '</b></button>';
        }).join('') +
      '</div>' +
      '<p class="adpick-note" hidden></p>' +
      '<button type="button" class="btn primary adpick-go" data-adpick-go disabled>받기</button> ' +
      '<button type="button" class="btn ghost" data-close>닫기</button>';
    var pick = '', busy = false;
    var note = dialog.querySelector('.adpick-note');
    var go = dialog.querySelector('[data-adpick-go]');
    function showNote(msg){ note.textContent = msg; note.hidden = false; }
    function refresh(){
      dialog.querySelectorAll('[data-adpick]').forEach(function(row){
        row.setAttribute('aria-checked', row.getAttribute('data-adpick') === pick ? 'true' : 'false');
      });
      go.disabled = !pick || busy;
    }
    dialog.querySelectorAll('[data-adpick]').forEach(function(row){
      row.addEventListener('click', function(){
        pick = row.getAttribute('data-adpick');
        refresh();
        /* 아직 광고를 쓸 수 없으면 고르는 순간 안내한다 — 지급 없음 */
        if(why) showNote(ads.notice('item', now));
        else note.hidden = true;
      });
    });
    go.addEventListener('click', function(){
      if(!pick || busy) return;
      if(why){ showNote(ads.notice('item', now)); return; }
      var activeWhy = ads.blockReason('item');
      if(activeWhy){ showNote(ads.notice('item')); return; }
      busy = true; refresh();
      ads.show('item', { choice: pick }).then(function(r){
        busy = false;
        if(!r.ok){
          refresh();
          showNote(r.reason === 'daily-limit' ? '오늘 몫은 다 받았어요 · 내일 00:00 KST'
            : r.reason === 'not-earned' ? '광고를 끝까지 봐야 받을 수 있어요'
            : r.reason === 'busy' ? '광고를 준비하고 있어요 · 잠시 뒤 다시 눌러 주세요'
            : r.reason === 'pending' ? '서버 준비 중이에요'
            : r.reason === 'choice-required' ? '받을 재료를 골라 주세요'
            : ads.notice('item'));
          return;
        }
        g.sfx && g.sfx('gotCommon');
        toast('🎁 광고 보상 · ' + (r.itemName || '선물') + ' 받았어요');
        dialog.close();
        renderInterior();
      }).catch(function(){
        busy = false; refresh();
        showNote('광고를 불러오지 못했어요 · 잠시 뒤 다시 시도해 주세요');
      });
    });
    dialog.querySelector('[data-close]').onclick = function(){ dialog.close(); };
    dialog.addEventListener('close', function(){ dialog.remove(); });
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  /* 광고를 재생하고 보상을 받는다 — 결과는 토스트로 알리고 화면을 다시 그린다 */
  function openAdGift(kind){
    var ads = window.ClawAds, g = game();
    if(!ads) return;
    if(kind === 'item' && Array.isArray(ads.ITEM_REWARDS) && ads.ITEM_REWARDS.length){ openItemPicker(); return; }
    var why = ads.blockReason(kind);
    if(why){ toast(ads.notice(kind)); return; }
    var host = document.querySelector('#shopProducts .shop-adgift');
    if(host && host.classList.contains('busy')) return;
    if(host) host.classList.add('busy');
    ads.show(kind).then(function(r){
      if(host) host.classList.remove('busy');
      if(!r.ok){
        toast(r.reason === 'daily-limit' ? '오늘 몫은 다 받았어요 · 내일 00:00 KST'
          : r.reason === 'not-earned' ? '광고를 끝까지 봐야 받을 수 있어요'
          : r.reason === 'busy' ? '광고를 준비하고 있어요 · 잠시 뒤 다시 눌러 주세요'
          : r.reason === 'pending' ? '서버 준비 중이에요'
          : r.reason === 'choice-required' ? '받을 재료를 골라 주세요'
          : r.reason === 'login' ? '로그인하면 받을 수 있어요'
          : r.reason === 'unavailable' || r.reason === 'server' ? '지금은 받을 수 없어요 · 잠시 뒤 다시 시도해 주세요'
          : ads.notice(kind));
        renderInterior();
        return;
      }
      if(r.kind === 'dia'){
        g.sfx && g.sfx('gotRare');
        toast('다이아 ' + r.count + '개를 받았어요');
      } else if(r.kind === 'coin'){
        g.sfx && g.sfx('gotRare');
        toast('🪙 광고 보상 · 코인 ' + fmt(ads.COIN_REWARD) + '개를 받았어요');
      } else if(r.kind === 'ticket'){
        g.sfx && g.sfx('gotRare');
        toast('🎫 광고 보상 · 광산 입장권 +' + (r.count || 1) + '장을 받았어요');
      } else if(r.kind === 'item'){
        g.sfx && g.sfx('gotCommon');
        toast((r.icon || '🎁') + ' 광고 보상 · ' + (r.itemName || '선물') + ' 받았어요');
      } else {
        g.sfx && g.sfx('gotRare');
        toast('✨ 광고 보상 받았어요');
      }
      renderInterior();
    }).catch(function(){
      if(host) host.classList.remove('busy');
      toast('광고를 불러오지 못했어요 · 잠시 뒤 다시 시도해 주세요');
    });
  }

  /* =========================================================
     상점 · 판매 탭 (정원 재료 + 광산 재료 → 코인)
     · 목록·단가·보유량·판매는 모두 ClawGarden(정원 재료 판매 시트와 같은 함수)이 읽고 쓴다
     · 카드마다 − / 숫자 입력 / + / 최대 로 판매 수량을 직접 정하고,
       입력칸 아래 판매 버튼이 입력 수량 × 단가(+N🪙)를 실시간으로 미리 보여 준다
     · 입력칸은 보유 수량을 넘으면 즉시 최대값으로 자동 클램핑하고, 0·음수·빈 값은 판매 버튼을 잠근다
     · 판매 버튼은 누르는 순간 저장값을 다시 읽어 초과 판매와 연타를 막는다
     ========================================================= */
  function sellApi(){ return (window.ClawGarden && window.ClawGarden.sell) ? window.ClawGarden : null; }
  function sellPctText(p){ return String(Math.round(Number(p) * 100) / 100); }
  function sellGainOf(price, qty, pct){
    var api = sellApi();
    if(api && api.sellGain) return api.sellGain(price, qty, pct);
    var p = Math.max(0, Math.min(30, Number(pct) || 0));
    return Math.floor(Number(price) * Number(qty) * (1 + p / 100) + 1e-9);
  }
  function sellCardHTML(it){
    var have = Math.max(0, Number(it.have) || 0), price = Math.max(0, Number(it.price) || 0);
    var pct = Math.max(0, Math.min(30, Number(it.bonusPct) || 0));
    var empty = have < 1, init = empty ? 0 : 1, key = esc(it.key);
    var off = empty ? ' disabled' : '';
    return '<article class="shop-sell-card' + (empty ? ' is-empty' : '') + '" data-sell-mat="' + key +
        '" data-price="' + price + '" data-have="' + have + '" data-bonus="' + pct + '">' +
      '<span class="shop-sell-art"><em aria-hidden="true">' + (it.icon || '') + '</em>' +
        (it.img ? '<img src="' + esc(it.img) + '" alt="" loading="lazy" decoding="async" onerror="this.style.display=\'none\'">' : '') + '</span>' +
      '<div class="shop-sell-txt"><b>' + esc(it.name) + '</b>' +
        '<em class="shop-sell-have">보유 ' + fmt(have) + '개</em>' +
        '<small>개당 ' + fmt(price) + '🪙' + (pct > 0 ? '<em class="shop-sell-bonus">💍 +' + sellPctText(pct) + '%</em>' : '') + '</small></div>' +
      '<div class="shop-sell-buy">' +
        '<div class="shop-qty" role="group" aria-label="판매 수량">' +
          '<button type="button" class="shop-qty-btn" data-mr="sell-step" data-v="' + key + '" data-step="-1" aria-label="수량 줄이기"' + (empty || init <= 1 ? ' disabled' : '') + '>−</button>' +
          '<input type="number" class="shop-qty-input" data-mr="sell-qty" data-v="' + key + '" inputmode="numeric" pattern="[0-9]*" min="1" max="' + have + '" step="1" value="' + init + '" aria-label="판매 수량"' + off + '>' +
          '<button type="button" class="shop-qty-btn" data-mr="sell-step" data-v="' + key + '" data-step="1" aria-label="수량 늘리기"' + (empty || init >= have ? ' disabled' : '') + '>+</button>' +
          '<button type="button" class="shop-qty-max" data-mr="sell-max" data-v="' + key + '"' + (empty || init >= have ? ' disabled' : '') + '>최대</button>' +
        '</div>' +
        '<button type="button" class="shop-sell-go" data-mr="sell-mat" data-v="' + key + '"' + off + '>' +
          '<b>판매</b><i class="shop-sell-gain">(+' + fmt(empty ? 0 : sellGainOf(price, init, pct)) + '🪙)</i></button>' +
      '</div></article>';
  }
  function sellQtyOf(card){
    var input = card.querySelector('.shop-qty-input');
    var have = Number(card.getAttribute('data-have')) || 0;
    var raw = input ? String(input.value).trim() : '';
    var n = raw === '' ? 0 : Math.floor(Number(raw));
    if(!isFinite(n) || n < 0) n = 0;
    if(n > have) n = have;
    return n;
  }
  /* 입력칸·버튼 상태와 미리 보기(+N🪙)를 다시 칠한다 — 목록 전체를 다시 그리지 않아 입력 포커스가 유지된다 */
  function syncSellCard(card){
    if(!card) return 0;
    var price = Number(card.getAttribute('data-price')) || 0;
    var have = Number(card.getAttribute('data-have')) || 0;
    var bonus = Math.max(0, Math.min(30, Number(card.getAttribute('data-bonus')) || 0));
    var n = sellQtyOf(card);
    var gain = card.querySelector('.shop-sell-gain');
    if(gain) gain.textContent = '(+' + fmt(sellGainOf(price, n, bonus)) + '🪙)';
    var go = card.querySelector('.shop-sell-go');
    if(go) go.disabled = have < 1 || n < 1 || n > have;
    var minus = card.querySelector('[data-mr="sell-step"][data-step="-1"]');
    if(minus) minus.disabled = have < 1 || n <= 1;
    var plus = card.querySelector('[data-mr="sell-step"][data-step="1"]');
    if(plus) plus.disabled = have < 1 || n >= have;
    var maxBtn = card.querySelector('[data-mr="sell-max"]');
    if(maxBtn) maxBtn.disabled = have < 1 || n >= have;
    return n;
  }
  /* + / − 버튼 — 빈 값·0·음수는 0에서 출발해 1~보유 수량 안으로 잡는다 */
  function stepSellQty(card, delta){
    var input = card.querySelector('.shop-qty-input');
    var have = Number(card.getAttribute('data-have')) || 0;
    if(!input || have < 1) return;
    var raw = String(input.value).trim();
    var cur = raw === '' ? 0 : Math.floor(Number(raw));
    if(!isFinite(cur) || cur < 0) cur = 0;
    var next = Math.max(1, Math.min(have, cur + delta));
    input.value = String(next);
    syncSellCard(card);
  }
  /* 숫자 입력 — 보유 수량을 넘으면 즉시 최대 수량으로 클램핑, 0·음수·빈 값은 미리 보기 0·버튼 잠금 */
  function onSellQtyInput(input){
    var card = input && input.closest ? input.closest('.shop-sell-card') : null;
    if(!card) return;
    var have = Number(card.getAttribute('data-have')) || 0;
    var raw = String(input.value).trim();
    if(raw !== ''){
      var n = Math.floor(Number(raw));
      if(isFinite(n) && n > have) input.value = String(have);
      else if(isFinite(n) && n < 1) input.value = '';
    }
    syncSellCard(card);
  }
  /* 변경 확정(포커스 아웃·엔터·스피너) — 0·음수·빈 값은 1, 초과는 보유 수량으로 맞춘다 */
  function onSellQtyChange(input){
    var card = input && input.closest ? input.closest('.shop-sell-card') : null;
    if(!card) return;
    var have = Number(card.getAttribute('data-have')) || 0;
    if(have < 1){ input.value = '0'; syncSellCard(card); return; }
    var raw = String(input.value).trim();
    var n = raw === '' ? 1 : Math.floor(Number(raw));
    if(!isFinite(n) || n < 1) n = 1;
    if(n > have) n = have;
    input.value = String(n);
    syncSellCard(card);
  }
  function renderSellTab(){
    var stage = $('mrStageInt');
    if(stage) stage.hidden = true;
    var wrap = stage ? stage.closest('.mr-stage-wrap') : null;
    if(wrap) wrap.hidden = true;
    var tabs = $('mrIntTabs');
    if(tabs) tabs.hidden = true;
    ['mrCats','mrSlots','mrThemes','mrPicker','mrAppliedBadge'].forEach(function(id){
      var e = $(id); if(e) e.hidden = true;
    });
    var host = $('shopProducts');
    if(!host) return;
    host.hidden = false;
    delete host.dataset.period;
    var api = sellApi();
    if(!api){ host.innerHTML = '<p class="shop-restock">지금은 판매할 수 없어요</p>'; return; }
    var cat = api.sellCatalog ? api.sellCatalog() : { garden: [], mine: [] };
    function sec(icon, title, list){
      return '<section class="shop-sell-sec"><h3>' + icon + ' ' + esc(title) + '</h3><div class="shop-sell-list">' +
        list.map(sellCardHTML).join('') + '</div></section>';
    }
    host.innerHTML = '<div class="shop-sell">' +
      '<div class="shop-sell-wallet"><span>🪙 보유 코인</span><b id="shopSellCoins">' + fmt(coins()) + '</b></div>' +
      '<p class="shop-sell-sub">정원에서 수확한 재료와 광산에서 캔 원석을 코인으로 팔아요 · 수량을 입력하고 판매를 누르면 바로 팔려요</p>' +
      sec('🌿', '정원 재료', cat.garden) +
      sec('⛏️', '광산 재료', cat.mine) +
      '<p class="shop-sell-note">별빛 단추·별빛 보석·유물 같은 핵심 재화는 팔 수 없어요</p>' +
      '</div>';
    syncCoins();
  }
  function doShopSell(key, qty){
    var api = sellApi();
    if(!api) return 0;
    var sold = api.sell(key, qty === 'all' ? 'all' : Number(qty));
    if(sold && sold.then){
      /* 서버 답을 기다리는 동안 판매 버튼을 잠근다. 팔리지 않았어도 바뀐 보유량을 다시 그린다 */
      document.querySelectorAll('#shopProducts .shop-sell-go').forEach(function(b){ b.disabled = true; });
      return sold.then(function(gain){
        syncCoins();
        if(currentScreen() === 'myroom-interior') renderInterior();
        return gain;
      });
    }
    if(sold > 0){ syncCoins(); renderInterior(); }
    return sold;
  }

  /* =========================================================
     상점 추천 · 오늘의 추천 특가 (재료 9종 중 매일 4종 25% 할인)
     · 날짜(한국 시간)를 시드로 뽑으므로 같은 날엔 모두 같은 4종
     · 일반 재료 상점의 12시간 한도와 따로, 24시간 한도의 절반만 살 수 있다
     · 재료 상점·추천 특가는 05 할인·06 환급 효과를 받지 않는다 — 특가(−25%) 그대로, 정가 그대로
     ========================================================= */
  var DEAL_PCT = (window.WorkshopData && WorkshopData.recommend && WorkshopData.recommend.discountPct) || 25;
  function dealNow(){ return Date.now(); }
  /* 다음 자정(00:00 KST)까지 남은 초 */
  function dealSeconds(){
    var now = dealNow(), KST = 9 * 3600000;
    var next = (Math.floor((now + KST) / 86400000) + 1) * 86400000 - KST;
    return Math.max(0, Math.ceil((next - now) / 1000));
  }
  function dealClockText(){
    var s = dealSeconds();
    return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
      .map(function(n){ return String(n).padStart(2, '0'); }).join(':');
  }
  function renderDeals(host, now){
    if(!host) return;
    var g = game();
    var ids = WorkshopCore.recommendIds(now);
    host.dataset.day = WorkshopCore.dayKey(now);
    host.innerHTML = '<div class="shop-deals-head"><b>🔥 오늘의 추천 특가</b>' +
        '<span class="shop-deals-off">-' + DEAL_PCT + '%</span>' +
        '<small>매일 00:00 KST 변경 · 다음 변경까지 <time class="shop-deals-time">' + dealClockText() + '</time></small></div>' +
      '<div class="shop-deal-grid">' + ids.map(function(id){
        var row = WorkshopData.materialShop[id];
        /* 추천 특가는 −25% 특가 그대로 — shopPrice(05 할인)를 겹치지 않는다 */
        var pay = WorkshopCore.recommendPrice(id);
        var left = WorkshopCore.recommendRemaining(g.state, id, now);
        return '<button type="button" class="shop-deal' + (left ? '' : ' sold-out') +
          '" data-mr="shop-deal" data-v="' + esc(id) + '">' +
          '<span class="shop-deal-off">-' + DEAL_PCT + '%</span>' +
          '<img src="assets/workshop/' + esc(id) + '.webp" alt="" draggable="false">' +
          '<b>' + esc(WorkshopData.names[id]) + '</b>' +
          '<span class="shop-deal-price"><s>' + fmt(row[0]) + '</s> 🪙 <b>' + fmt(pay) + '</b></span>' +
          '<small>' + (left ? '남은 수량 ' + left : '오늘 완료') + '</small></button>';
      }).join('') + '</div>' +
      '<p class="shop-fx-note">추천 특가는 가구 효과(상점 할인·구매 환급) 대상이 아니에요</p>';
  }
  /* 1초마다 남은 시간을 다시 적고, 날짜가 바뀌면 추천 4종을 새로 뽑아 다시 그린다 */
  function dealClock(){
    if(document.hidden || !$('screen-myroom-interior').classList.contains('active')) return;
    var host = document.querySelector('#shopProducts .shop-deals');
    if(!host || !host.dataset.day) return;
    var now = dealNow();
    if(host.dataset.day !== WorkshopCore.dayKey(now)){ renderInterior(); return; }
    var clock = host.querySelector('.shop-deals-time');
    var text = dealClockText();
    if(clock && clock.textContent !== text) clock.textContent = text;
  }
  setInterval(dealClock, 1000);

  function openDealDetail(id){
    var g = game();
    var row = WorkshopData.materialShop[id];
    if(!row) return;
    var now = dealNow();
    if(WorkshopCore.recommendIds(now).indexOf(id) < 0) return;
    var name = WorkshopData.names[id];
    /* 추천 특가는 −25% 특가 그대로 — 05 할인 중첩·06 환급 없음 */
    var sale = WorkshopCore.recommendPrice(id);
    var unit = sale;
    var unitNote = '';
    var day = WorkshopCore.dayKey(now);
    var max = WorkshopCore.recommendRemaining(g.state, id, now);
    var owned = WorkshopCore.inventory(g.state).stock[id] || 0;
    var dialog = document.createElement('dialog');
    dialog.className = 'shop-detail food-detail deal-detail';
    dialog.innerHTML = '<span class="shop-deal-flag">🔥 오늘의 추천 -' + DEAL_PCT + '%</span>' +
      productArt({ img:'assets/workshop/' + id + '.webp' }) + '<h2>' + esc(name) + '</h2>' +
      '<p>공방 제작 및 재료 교환에 사용해요.</p>' +
      '<p>보유 ' + owned + '개 · <s>' + fmt(row[0]) + '</s> → <b>' + fmt(unit) + '코인</b>' + unitNote +
      ' · 오늘 구매 가능 ' + max + '개</p>' +
      (max ? '<div class="shop-quantity"><button type="button" data-step="-1" aria-label="수량 줄이기">−</button>' +
        '<output>1</output><button type="button" data-step="1" aria-label="수량 늘리기">+</button>' +
        '<button type="button" data-step="max">최대</button></div>' : '') +
      '<p data-total></p><button type="button" class="btn primary" data-purchase>구매</button> ' +
      '<button type="button" class="btn ghost" data-close>닫기</button>' +
      '<small class="deal-detail-note">매일 00:00 KST 에 추천 4종이 바뀌고, 한도도 함께 처음으로 돌아가요.</small>';
    var count = 1;
    var buy = dialog.querySelector('[data-purchase]');
    function refresh(){
      var value = dialog.querySelector('output');
      if(value) value.textContent = count;
      dialog.querySelector('[data-total]').textContent = max ? '총 ' + fmt(count * unit) + '코인' : '오늘은 다 샀어요';
      buy.disabled = !max || g.state.coins < count * unit;
    }
    dialog.querySelectorAll('[data-step]').forEach(function(button){
      button.addEventListener('click', function(){
        count = button.dataset.step === 'max' ? max : Math.max(1, Math.min(max, count + Number(button.dataset.step)));
        refresh();
      });
    });
    dialog.querySelector('[data-close]').onclick = function(){ dialog.close(); };
    dialog.addEventListener('close', function(){ dialog.remove(); });
    buy.addEventListener('click', async function(){
      buy.disabled = true;
      try{
        await window.Workshop.buyRecommend(id, count, unit, day);
        g.toast(name + ' ' + count + '개 추천 특가로 구매했어요');
      }catch(error){
        g.toast(error.message);
      }
      dialog.close();
      renderInterior();
    });
    refresh();
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  var FEATURED_PRODUCTS = [
    { id:'buttonGift', render:function(){ window.Workshop?.gift(); } }
  ];

  function renderFeatured(host, now){
    if(!host) return;
    var products = FEATURED_PRODUCTS.filter(function(product){
      return (!product.startsAt || product.startsAt <= now) && (!product.endsAt || product.endsAt > now);
    });
    host.hidden = !products.length;
    if(!products.length) return;
    host.innerHTML = '<div class="shop-featured-track">' + products.map(function(product){
      return '<div id="' + esc(product.id) + '"></div>';
    }).join('') + '</div>';
    products.forEach(function(product){ product.render($(product.id)); });
    if(products.length < 2) return;
    var track = host.firstElementChild;
    var pages = document.createElement('div');
    pages.className = 'shop-featured-pages';
    products.forEach(function(product, index){
      var dot = document.createElement('button');
      dot.type = 'button';
      dot.textContent = String(index + 1);
      dot.addEventListener('click', function(){ track.scrollTo({left:track.clientWidth * index, behavior:'smooth'}); });
      pages.appendChild(dot);
    });
    track.addEventListener('scroll', function(){
      var selected = Math.round(track.scrollLeft / track.clientWidth);
      Array.from(pages.children).forEach(function(dot, index){
        dot.setAttribute('aria-current', String(index === selected));
      });
    });
    pages.firstChild.setAttribute('aria-current', 'true');
    host.appendChild(pages);
  }

  function shopRestock(){
    if(document.hidden) return;
    var clock = $('shopRestock');
    var now = Date.now();
    var host = $('shopProducts');
    if(!host || host.hidden || !host.dataset.period || !$('screen-myroom-interior').classList.contains('active')) return;
    if(Number(host.dataset.period) !== WorkshopCore.period(now)){ renderInterior(); return; }
    if(!clock) return;
    var periodMs = 12 * 3600000;
    var seconds = Math.ceil((periodMs - (now + 9 * 3600000) % periodMs) / 1000);
    var text = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
      .map(function(n){ return String(n).padStart(2, '0'); }).join(':');
    if(clock.textContent !== text) clock.textContent = text;
  }
  setInterval(shopRestock, 1000);

  /* 일반 상품(아이템)을 한 번에 살 수 있는 최대 수량 — 1~99개 */
  var GOOD_BUY_MAX = 99;

  /* 상점 상세 모달 — 재료는 12시간 재고 한도까지, 일반 상품(아이템)은
     지금 코인으로 살 수 있는 만큼(1~99개) − / 숫자 입력 / + / 최대로 수량을 골라 한 번에 산다 */
  function openShopDetail(id){
    var g = game();
    var row = Object.hasOwn(WorkshopData.materialShop, id) ? WorkshopData.materialShop[id] : null;
    var good = shopProducts().find(function(it){ return it.id === id; });
    if(!row && !good) return;
    var name = row ? WorkshopData.names[id] : good.name;
    var art = row ? { img:'assets/workshop/' + id + '.webp' } : good;
    /* 재료 상점은 05 할인 제외 — 정가(row[0]) 그대로. 일반 상품은 기존처럼 shopPrice 적용 */
    var unitPay = row ? { base:row[0], price:row[0], pct:0, saved:0 } : shopPrice(good.price);
    var unit = unitPay.price;
    var unitNote = unitPay.pct ? ' (' + priceMark(unitPay) + '-' + unitPay.pct + '%)' : '';
    var period = WorkshopCore.period(Date.now());
    /* 재료: 남은 재고 한도 / 일반 상품: 지금 코인으로 살 수 있는 최대 개수(최소 1 · 최대 99) */
    var max = row ? WorkshopCore.materialRemaining(g.state, id, Date.now())
      : Math.max(1, Math.min(GOOD_BUY_MAX, Math.floor(coins() / Math.max(1, unit))));
    var owned = row ? WorkshopCore.inventory(g.state).stock[id] || 0 : g.state.tickets || 0;
    var qtyHTML = row
      ? (max ? '<div class="shop-quantity"><button type="button" data-step="-1" aria-label="수량 줄이기">−</button>' +
          '<output>1</output><button type="button" data-step="1" aria-label="수량 늘리기">+</button>' +
          '<button type="button" data-step="max">최대</button></div>' : '')
      : '<div class="shop-quantity shop-buy-qty" role="group" aria-label="구매 수량">' +
          '<button type="button" class="shop-qty-btn" data-step="-1" aria-label="수량 줄이기">−</button>' +
          '<input type="number" class="shop-qty-input" data-qty-input inputmode="numeric" pattern="[0-9]*" min="1" max="' + max + '" step="1" value="1" aria-label="구매 수량">' +
          '<button type="button" class="shop-qty-btn" data-step="1" aria-label="수량 늘리기">+</button>' +
          '<button type="button" class="shop-qty-max" data-step="max">최대</button></div>';
    var dialog = document.createElement('dialog');
    dialog.className = 'shop-detail food-detail';
    dialog.innerHTML = productArt(art) + '<h2>' + esc(name) + '</h2><p>' +
      esc(row ? '공방 제작 및 재료 교환에 사용해요.' : good.desc) + '</p><p>보유 ' + owned +
      '개 · 개당 ' + unit + '코인' + unitNote + (row ? ' · 구매 가능 ' + max + '개' : '') + '</p>' + qtyHTML +
      '<p data-total></p><button type="button" class="btn primary" data-purchase>구매</button> ' +
      '<button type="button" class="btn ghost" data-close>닫기</button>';
    var count = 1;
    var buy = dialog.querySelector('[data-purchase]');
    var qtyInput = dialog.querySelector('[data-qty-input]');
    var totalEl = dialog.querySelector('[data-total]');
    var minusBtn = dialog.querySelector('[data-step="-1"]');
    var plusBtn = dialog.querySelector('[data-step="1"]');
    var maxBtn = dialog.querySelector('[data-step="max"]');
    function refresh(){
      var value = dialog.querySelector('output');
      if(value) value.textContent = count;
      if(qtyInput && qtyInput.value !== String(count) && document.activeElement !== qtyInput) qtyInput.value = String(count);
      totalEl.textContent = max ? '총 ' + fmt(count * unit) + '코인' : '품절';
      buy.disabled = !max || count < 1 || coins() < count * unit;
      if(qtyInput){
        if(minusBtn) minusBtn.disabled = count <= 1;
        if(plusBtn) plusBtn.disabled = count >= max;
        if(maxBtn) maxBtn.disabled = count >= max;
      }
    }
    function setCount(n){
      count = Math.max(1, Math.min(max, Math.floor(Number(n) || 1)));
      if(qtyInput) qtyInput.value = String(count);
      refresh();
    }
    if(minusBtn) minusBtn.addEventListener('click', function(){ if(!minusBtn.disabled) setCount(count - 1); });
    if(plusBtn) plusBtn.addEventListener('click', function(){ if(!plusBtn.disabled) setCount(count + 1); });
    if(maxBtn) maxBtn.addEventListener('click', function(){ if(!maxBtn.disabled) setCount(max); });
    if(qtyInput){
      /* 숫자 직접 입력 — 최대를 넘으면 즉시 최대로 클램핑, 0·음수·빈 값은 구매 버튼을 잠근다 */
      qtyInput.addEventListener('input', function(){
        var raw = String(qtyInput.value).trim();
        var n = raw === '' ? 0 : Math.floor(Number(raw));
        if(!isFinite(n) || n < 0) n = 0;
        if(n > max){ n = max; qtyInput.value = String(max); }
        count = n;
        refresh();
      });
      /* 확정(포커스 아웃·엔터·스피너) — 빈 값·0·음수는 1, 최대 초과는 최대로 맞춘다 */
      qtyInput.addEventListener('change', function(){
        var raw = String(qtyInput.value).trim();
        var n = raw === '' ? 1 : Math.floor(Number(raw));
        if(!isFinite(n) || n < 1) n = 1;
        setCount(n);
      });
    }
    dialog.querySelector('[data-close]').onclick = function(){ dialog.close(); };
    dialog.addEventListener('close', function(){ dialog.remove(); });
    buy.addEventListener('click', async function(){
      buy.disabled = true;
      try{
        if(row){ await window.Workshop.buyMaterial(id, count, unit, period); g.toast(name + ' ' + count + '개 구매했어요'); }
        else if(count >= 1) buyGood(good, count);
        /* 재료 상점 구매는 06 환급 없음 — 일반 상품(buyGood)만 기존처럼 환급 판정 */
      }catch(error){
        g.toast(error.message);
      }
      dialog.close();
      renderInterior();
    });
    refresh();
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  /* 상품 그림 — 전용 이미지(data.js 의 img) > 이모지 순 */
  function productArt(it){
    if(it.img) return '<img src="' + esc(it.img) + '" alt="" draggable="false">';
    return '<span class="shop-good-emoji">' + (it.emoji || '🎁') + '</span>';
  }

  /* 일반 상품 구매 — count 개를 한 번에 결제하고 상품 종류별 보유량을 count 만큼 늘린다
     · 05 할인(shopPrice)은 개당 단가, 06 환급(refundRoll)은 총 결제액 기준으로 1회만 판정 */
  function buyGood(it, count){
    if(!it) return;
    var g = game();
    var n = Math.floor(Number(count) || 1);
    if(!isFinite(n) || n < 1) n = 1;
    n = Math.min(GOOD_BUY_MAX, n);
    var pay = shopPrice(it.price);
    var total = pay.price * n;
    if(coins() < total){
      g.toast('코인이 모자라요 · 알바로 코인을 벌어 보세요');
      g.sfx('slip');
      return;
    }
    if(!g.spendCoins(total)) return;
    if(it.kind === 'ticket') g.state.tickets = (Number(g.state.tickets) || 0) + n;
    g.refreshWallet();
    g.sfx('ticket');
    var msg = it.name + ' ' + n + '개 구매했어요' + (it.kind === 'ticket' ? ' · 뽑기방에서 사용' : '');
    g.toast(msg + (pay.pct ? ' · ' + priceMark(pay) + ' 할인 -' + pay.pct + '%' : ''));
    refundRoll(total);
    renderInterior();
  }

  function renderCats(host){
    host.innerHTML = D.ROOM_GROUPS.map(function(g){
      return '<button class="mr-cat' + (UI.group===g.id?' on':'') + '" type="button" data-mr="group" data-v="' + g.id + '">' +
        esc(g.name) + '</button>';
    }).join('');
  }

  function renderSlotGrid(host){
    var list = D.ROOM_SLOTS.filter(function(sl){
      return UI.group === 'all' || sl.group === UI.group;
    });
    host.innerHTML = list.map(function(sl){
      var it = D.itemById(S.layout[sl.id]);
      var thumb = it ? '<img src="' + it.img + '" alt="" draggable="false">' : '<span class="mr-slot-none">＋</span>';
      return '<button class="mr-slot" type="button" data-mr="slot" data-v="' + sl.id + '">' +
          '<span class="mr-slot-art">' + thumb + '</span>' +
          '<span class="mr-slot-no">' + sl.no + '</span>' +
          '<span class="mr-slot-name">' + esc(sl.name) + '</span>' +
          (it ? '<span class="mr-slot-badge">적용 중</span>' : '') +
        '</button>';
    }).join('');
    if(!list.length) host.innerHTML = '<p class="mr-empty">이 종류의 자리가 아직 없어요</p>';
  }

  /* 테마 컬렉션 목록 — 13번째 방 효과(kind:'fx')는 세지 않는다.
     테마 완성도·칭호는 기존 12종 그대로이고, 눈송이는 공방 SECRET 보상이다. */
  function themeItems(themeId){
    return D.ROOM_ITEMS.filter(function(it){ return it.theme === themeId && it.kind !== 'fx'; });
  }
  function missingCoins(themeId){
    return themeItems(themeId).filter(buyableItem).reduce(function(sum, it){
      return sum + (S.owned[it.id] ? 0 : shopPrice(it.price || 0).price);
    }, 0);
  }
  /* 일괄 구매 금액 — 원가 합계(취소선 표시용) */
  function missingCoinsBase(themeId){
    return themeItems(themeId).filter(buyableItem).reduce(function(sum, it){
      return sum + (S.owned[it.id] ? 0 : (it.price || 0));
    }, 0);
  }
  /* 상점에서 살 수 있는 가구만 — 공방 제작 전용(craftOnly)·우편 한정(mailOnly)은 제외 */
  function buyableItem(it){
    return !it.craftOnly && !it.mailOnly && it.price != null;
  }

  function renderThemes(host){
    var bar = '';
    if(UI.themePreview){
      var pth = D.themeById(UI.themePreview) || {};
      bar = '<div class="mr-preview-bar">' +
          '<span class="mr-preview-ico" aria-hidden="true">🔍</span>' +
          '<b>' + esc((pth.emoji ? pth.emoji + ' ' : '') + (pth.name || '')) + ' 전체 미리보기</b>' +
          '<button class="mr-preview-night" type="button" data-mr="theme-night">' +
            (isNight() ? '☀️ 낮으로' : '🌙 밤으로') + '</button>' +
          '<button class="mr-preview-close" type="button" data-mr="theme-preview-close" aria-label="미리보기 닫기">✕</button>' +
        '</div>';
    }

    var cards = D.ROOM_THEMES.filter(function(th){ return !D.themeHidden(th.id); }).map(function(th){
      if(th.soon){
        return '<div class="mr-theme soon">' +
            '<span class="mr-theme-emoji">' + th.emoji + '</span>' +
            '<div class="mr-theme-body"><b>' + esc(th.name) + '</b>' +
              '<small>' + esc(th.sub) + '</small></div>' +
            '<span class="mr-theme-soon">준비 중</span>' +
          '</div>';
      }
      var items = themeItems(th.id);
      var own = items.filter(function(it){ return S.owned[it.id]; }).length;
      var applied = items.filter(function(it){ return S.layout[it.slot] === it.id; }).length;
      var miss = items.filter(function(it){ return !S.owned[it.id]; });
      var buyMiss = miss.filter(buyableItem);
      var missCoin = missingCoins(th.id);
      var missBase = missingCoinsBase(th.id);
      var missTag = missCoin < missBase
        ? '<s>' + fmt(missBase) + '</s> 🪙 <b>' + fmt(missCoin) + '</b> ✨'
        : '🪙 ' + fmt(missCoin);
      var full = own >= items.length && items.length > 0;
      var previewing = UI.themePreview === th.id;
      var closed = seasonState(th) === 'closed';

      var cover = th.cover
        ? '<img src="' + th.cover + '" alt="" draggable="false">'
        : '<span class="mr-tc-emoji" aria-hidden="true">' + th.emoji + '</span>';

      var seasonTag = th.season
        ? '<span class="mr-tc-season' + (closed ? ' off' : '') + '">' +
            (closed ? '시즌 종료' : '❄ 시즌 한정') + '</span>'
        : '';

      var actions = '' +
        '<button class="mr-tc-btn ghost" type="button" data-mr="theme-preview" data-v="' + th.id + '"' +
          (previewing ? ' disabled' : '') + '>' + (previewing ? '미리보기 중' : '전체 미리보기') + '</button>' +
        '<button class="mr-tc-btn ghost" type="button" data-mr="theme-apply" data-v="' + th.id + '"' +
          (own === 0 ? ' disabled' : '') + '>' + (own === 0 ? '보유분 적용' : '보유 ' + own + '종 적용') + '</button>' +
        (miss.length
          ? (buyMiss.length
            ? '<button class="mr-tc-btn gold" type="button" data-mr="theme-buy" data-v="' + th.id + '"' +
                (coins() < missCoin || closed ? ' disabled' : '') + '>' +
                (closed ? '시즌 종료 · 신규 구매 불가' : '미보유 ' + buyMiss.length + '종 구매 · ' + missTag) + '</button>'
            : '<button class="mr-tc-btn gold" type="button" data-go="workshop">🌠 공방에서 제작</button>')
          : '<button class="mr-tc-btn done" type="button" disabled>전체 보유 ✓</button>');

      return '<div class="mr-theme-card' + (previewing ? ' on' : '') + '" style="--tint:' + (th.accent || '#f28cab') + '">' +
          '<button class="mr-tc-cover" type="button" data-mr="theme-preview" data-v="' + th.id + '" aria-label="' + esc(th.name) + ' 전체 미리보기">' +
            cover +
            '<span class="mr-tc-shade"></span>' +
            seasonTag +
            '<span class="mr-tc-tag">' + th.emoji + ' ' + esc(th.name) + '</span>' +
            '<span class="mr-tc-count">보유 ' + own + ' / ' + items.length + '</span>' +
          '</button>' +
          '<div class="mr-theme-body">' +
            '<small>' + esc(th.sub) + '</small>' +
            '<div class="mr-theme-bar"><i style="width:' + Math.round(own / items.length * 100) + '%"></i></div>' +
            '<span class="mr-theme-count">' + (th.total ? '총 ' + fmt(th.total) + '코인 · ' : '') +
              (miss.length
                ? buyMiss.length
                  ? '미보유 ' + buyMiss.length + '종 · 🪙 ' + fmt(missCoin) + (missCoin < missBase ? ' (✨할인)' : '')
                  : '🌠 공방에서 제작 ' + miss.length + '종'
                : '전체 보유') +
              (applied === items.length && items.length ? ' · 방 전체 적용 중' : applied ? ' · ' + applied + '종 적용 중' : '') + '</span>' +
            '<div class="mr-tc-actions">' + actions + '</div>' +
          '</div>' +
        '</div>';
    }).join('');

    host.innerHTML = bar + renderSpecial() + cards;
  }

  /* =========================================================
     💌 우편함 한정 특별 가구
     · 테마 컬렉션(ROOM_THEMES)과 분리된 독립 분류 — 완성 진행도·칭호에 영향 없음
     · 보유하면 어느 테마의 방에도 그대로 적용할 수 있다
     ========================================================= */
  function renderSpecial(){
    var list = D.specialItems ? D.specialItems() : [];
    if(!list.length) return '';
    var cards = list.map(function(it){
      var own = !!S.owned[it.id];
      var on = S.layout[it.slot] === it.id;
      var btn = !own && it.id === 'citizen_certificate'
        ? '<button class="mr-tc-btn" data-mr="shop-cat" data-v="general">추천에서 무료 구매</button>'
        : !own
        ? '<button class="mr-tc-btn" type="button" disabled>💌 우편함에서 받기</button>'
        : on
          ? '<button class="mr-tc-btn done" type="button" disabled>지금 적용 중</button>'
          : '<button class="mr-tc-btn gold" type="button" data-mr="special-apply" data-v="' + it.id + '">내 방에 적용</button>';
      return '<div class="mr-sp-card' + (on ? ' on' : '') + '">' +
          '<span class="mr-sp-art"><img src="' + it.img + '" alt="" draggable="false"></span>' +
          '<div class="mr-sp-body">' +
            '<span class="mr-sp-tag">' + esc(it.acquire || '💌 우편함 한정') + '</span>' +
            '<b>' + esc(it.name) + '</b>' +
            '<small>' + esc(it.desc || '') + '</small>' +
            fxBadgeLine(it.id, 'fx-badge'),
            '<span class="mr-sp-state">' +
              (own ? (on ? '지금 이 방에 있어요' : '보유 중 · 다른 테마 방에도 어울려요') : '아직 받지 않았어요') +
            '</span>' +
            '<div class="mr-tc-actions">' + btn + '</div>' +
          '</div>' +
        '</div>';
    }).join('');
    return '<div class="mr-special">' +
        '<div class="mr-special-head"><b>💌 특별 가구</b>' +
          '<small>이사 축하 선물 · 어떤 테마와도 섞어 놓을 수 있어요</small></div>' +
        '<div class="mr-special-list">' + cards + '</div>' +
      '</div>';
  }

  function ownsItem(it){
    if(!it.rewardOnly) return !!S.owned[it.id];
    return window.ClawFountain.ownsFurniture(it.id);
  }
  function itemState(it){
    if(!ownsItem(it)) return 'new';
    if(S.layout[it.slot] === it.id) return 'applied';
    return 'owned';
  }

  function renderPicker(host){
    var sl = D.slotById(UI.pickerSlot);
    var items = D.itemsForSlot(UI.pickerSlot);
    var filtered = items.filter(function(it){
      var st = itemState(it);
      if(UI.pickerFilter === 'owned') return st !== 'new';
      if(UI.pickerFilter === 'new') return st === 'new';
      if(UI.pickerFilter === 'limited') return !!it.limited;
      return true;
    });
    var sel = D.itemById(UI.pickerSel);
    var st = sel ? itemState(sel) : null;
    var owned = sel ? ownsItem(sel) : false;
    var enough = sel ? coins() >= shopPrice(sel.price || 0).price : false;
    var closed = sel ? seasonClosedFor(sel) : false;
    var vcount = voucherCount();

    var filters = [
      { id:'all', name:'전체' }, { id:'owned', name:'보유' },
      { id:'new', name:'미보유' }, { id:'limited', name:'한정' }
    ];

    var cards = filtered.map(function(it){
      var s2 = itemState(it);
      var badge = s2 === 'applied' ? '<span class="mr-item-badge on">적용 중</span>'
                : s2 === 'owned' ? '<span class="mr-item-badge">보유</span>'
                : '<span class="mr-item-badge lock">미보유</span>';
      return '<button class="mr-item-card' + (UI.pickerSel === it.id ? ' sel' : '') + '" type="button" ' +
          'data-mr="pick" data-v="' + it.id + '">' +
          '<span class="mr-item-art"><img src="' + it.img + '" alt="" draggable="false">' + gradeChip(it.id) + '</span>' +
          badge +
          '<span class="mr-item-name">' + esc(it.name) + '</span>' +
          '<span class="mr-item-price">' + (it.craftOnly ? '공방 제작' : it.mailOnly ? esc(it.acquire || '💌 우편함 한정')
            : it.rewardOnly ? '소원의 우물' : it.price > 0 ? priceTag(it.price) : '무료') + '</span>' +
          fxBadgeLine(it.id, 'mr-item-fx') +
        '</button>';
    }).join('');

    /* 다음 컬렉션 자리 — 상점이 허전하지 않게, 가격은 정하지 않는다 */
    var soonCard = '';
    for(var si=0; si<2; si++){
      soonCard += '<div class="mr-item-card soon">' +
          '<span class="mr-item-art"><span class="mr-item-lock">🔒</span></span>' +
          '<span class="mr-item-name">다음 컬렉션</span>' +
          '<span class="mr-item-price">준비 중</span></div>';
    }

    host.innerHTML =
      '<div class="mr-pick-head">' +
        '<button class="mr-pick-back" type="button" data-mr="pick-back">←</button>' +
        '<div class="mr-pick-title"><b>' + sl.no + ' ' + esc(sl.name) + '</b>' +
          '<small>' + (sel ? esc(sel.desc || '') : '바꿀 가구를 골라 보세요') + '</small></div>' +
      '</div>' +
      '<div class="mr-filters">' + filters.map(function(f){
        return '<button class="mr-filter' + (UI.pickerFilter===f.id?' on':'') + '" type="button" ' +
          'data-mr="pick-filter" data-v="' + f.id + '">' + f.name + '</button>';
      }).join('') + '</div>' +
      '<div class="mr-item-list">' + (cards || '<p class="mr-empty">조건에 맞는 가구가 없어요</p>') + soonCard + '</div>' +
      '<div class="mr-pick-actions">' +
        (owned
          ? '<button class="mr-btn-primary" type="button" data-mr="apply"' +
              (st === 'applied' ? ' disabled' : '') + '>' +
              (st === 'applied' ? '지금 적용 중' : '적용하기') + '</button>'
          : sel && sel.craftOnly ? '<button class="mr-btn-buy" type="button" data-go="workshop">공방에서 제작</button>'
          : sel && sel.rewardOnly ? '<button class="mr-btn-buy" type="button" disabled>소원의 우물 보상</button>'
          : sel && sel.id === 'citizen_certificate' ? '<button class="mr-btn-buy" data-mr="shop-cat" data-v="general">추천에서 무료 구매</button>'
          : sel && sel.mailOnly ? '<button class="mr-btn-buy" type="button" disabled>💌 우편함에서 받는 특별 가구예요</button>'
          : !sel ? '<button class="mr-btn-buy" type="button" disabled>가구를 골라 주세요</button>'
          : closed ? '<button class="mr-btn-buy" type="button" disabled>시즌 한정 · 지금은 구매할 수 없어요</button>'
          : '<button class="mr-btn-buy" type="button" data-mr="buy"' + (!enough ? ' disabled' : '') + '>' +
              '구매하기 · ' + priceTag(sel.price || 0) + '</button>' +
            (vcount > 0
              ? '<button class="mr-btn-voucher" type="button" data-mr="voucher">' +
                  '<span class="mvc-ico" aria-hidden="true">🎟️</span>' +
                  '<span class="mvc-txt">가구 교환권 1장으로 교환<small>보유 ' + vcount + '장 · 우편으로 받은 선물</small></span>' +
                '</button>'
              : '')) +
      '</div>'
    ;
  }

  /* =========================================================
     ✨ 가구 효과 화면
     · 보유한 효과 가구를 슬롯(기본 3칸 · 최대 5칸)에 장착한다 — 방 배치와 무관
     · 같은 가구는 한 칸만, 같은 효과는 서로 더해진다(상점 할인 50% · 확률 100% 상한)
     ========================================================= */
  var FX_GRADE_ORDER = { 'B':1, '★':2, '★★':3, '★★★':4, 'SECRET':5, '한정':6 };

  function gradeChip(id){
    var g = fxGradeOf(id);
    if(!g || g === '기본') return '';
    return '<i class="fx-grade" data-g="' + esc(g) + '">' + esc(g) + '</i>';
  }
  function fxBadgeLine(id, cls){
    var text = fxLabelOf(id);
    if(!text) return '';
    var def = FX.effect(id);
    return '<span class="' + (cls || 'fx-badge') + '"><i aria-hidden="true">' +
      (def ? FX.iconHtml(def.no) : '✨') + '</i>' + esc(text) + '</span>';
  }
  function fxOwnedList(){
    if(!FX) return [];
    return D.ROOM_ITEMS.filter(function(it){ return FX.hasEffect(it.id) && ownsFx(it.id); });
  }
  function fxSortValue(it){
    var f = FX.of(it.id) || {};
    return (FX_GRADE_ORDER[fxGradeOf(it.id)] || 0) * 1000 + Number(f.e || 0);
  }
  function fxFilterMatch(it, filter){
    if(!FX || filter === 'all') return true;
    var def = FX.effect(it.id);
    if(!def) return false;
    if(filter === 'always') return FX.acquireOf(it.id) !== 'season';
    if(filter === 'season') return FX.acquireOf(it.id) === 'season';
    return def.cat === filter;
  }

  function renderEffects(){
    if(!FX) return;
    var head = $('fxHead');
    if(head) head.innerHTML = headHTML('가구 효과', 'myroom', '마이룸으로', '✨');
    var host = $('fxBody');
    if(!host) return;

    var slots = fxSlots();
    var picking = UI.fxSlot != null;
    var sum = FX.totals(slots);
    var filled = slots.filter(Boolean).length;

    /* ---- 슬롯 ---- */
    var slotHTML = slots.map(function(id, i){
      var it = id ? D.itemById(id) : null;
      var no = '<span class="fx-slot-no">' + (i + 1) + '</span>';
      var pick = UI.fxSlot === i ? ' picking' : '';
      if(!it){
        return '<div class="fx-slot-wrap">' +
            '<button class="fx-slot empty' + pick + '" type="button" data-mr="fx-slot" data-i="' + i + '">' +
              no +
              '<span class="fx-slot-plus" aria-hidden="true">＋</span>' +
              '<span class="fx-slot-hint">가구 고르기</span>' +
            '</button>' +
          '</div>';
      }
      return '<div class="fx-slot-wrap">' +
          '<button class="fx-slot' + pick + '" type="button" data-mr="fx-slot" data-i="' + i + '">' +
            no +
            '<span class="fx-slot-art"><img src="' + it.img + '" alt="" draggable="false">' + gradeChip(it.id) + '</span>' +
            '<b class="fx-slot-name">' + esc(it.name) + '</b>' +
            '<span class="fx-slot-fx">' + esc(fxLabelOf(it.id)) + '</span>' +
          '</button>' +
          '<button class="fx-slot-free" type="button" data-mr="fx-unequip" data-i="' + i + '">해제</button>' +
        '</div>';
    }).join('');

    var lockHTML = '';
    for(var li = slots.length; li < FX.SLOT_MAX; li++){
      lockHTML += '<div class="fx-lock"><span aria-hidden="true">🔒</span>' +
        '<b>' + (li + 1) + '번 칸</b><small>추후 해금 예정</small></div>';
    }

    /* ---- 합산 요약 ---- */
    var effectChips = sum.list.filter(function(x){ return x.type !== 'daily'; }).map(function(x){
      return '<span class="fx-sum-chip" data-t="' + x.type + '">' +
          '<i aria-hidden="true">' + FX.iconHtml(x.e) + '</i>' +
          '<b>' + esc(x.text) + '</b>' +
          (x.capped ? '<small>최대 ' + x.cap + (x.unit || '') + '</small>' : '') +
        '</span>';
    }).join('');
    var dailyChips = sum.dailyList.map(function(d){
      return '<span class="fx-daily-chip"><i aria-hidden="true">' + FX.iconHtml(d.e) + '</i>' + esc(d.text) + '</span>';
    }).join('');

    var dailyBox = sum.dailyList.length
      ? '<div class="fx-daily">' +
          '<div class="fx-daily-head"><b>🗓️ 매일 0시 우편함 지급 (보관 7일)</b>' +
            '<small>한국 시간 0시가 지나 첫 접속에 우편 한 통으로 도착해요</small></div>' +
          '<div class="fx-daily-list">' + dailyChips + '</div>' +
        '</div>'
      : '<div class="fx-daily off"><div class="fx-daily-head"><b>🗓️ 매일 0시 우편함 지급 (보관 7일)</b>' +
          '<small>일일 생산 효과가 있는 가구를 담으면 여기에 모여요</small></div></div>';

    /* ---- 보유 가구 목록 ---- */
    var owned = fxOwnedList().sort(function(a, b){ return fxSortValue(b) - fxSortValue(a); });
    var filtered = owned.filter(function(it){ return fxFilterMatch(it, UI.fxFilter); });

    var filters = FX.FILTERS.map(function(f){
      return '<button class="fx-filter' + (UI.fxFilter === f.id ? ' on' : '') + '" type="button" ' +
        'data-mr="fx-filter" data-v="' + f.id + '">' + esc(f.name) + '</button>';
    }).join('');

    var cards = filtered.map(function(it){
      var at = slots.indexOf(it.id);
      var here = at === UI.fxSlot && picking;
      var cls = at >= 0 ? ' on' : '';
      var btn = picking
        ? '<button class="fx-card-btn' + (here ? ' done' : at >= 0 ? ' move' : '') + '" type="button" ' +
            'data-mr="fx-pick" data-v="' + it.id + '"' + (here ? ' disabled' : '') + '>' +
            (here ? '이 칸에 있음' : at >= 0 ? '이리로 옮기기' : '이 칸에 장착') + '</button>'
        : '<button class="fx-card-btn' + (at >= 0 ? ' done' : '') + '" type="button" ' +
            'data-mr="fx-equip" data-v="' + it.id + '"' + (at >= 0 ? ' disabled' : '') + '>' +
            (at >= 0 ? (at + 1) + '번 칸 장착 중' : '장착하기') + '</button>';
      return '<article class="fx-card' + cls + '">' +
          '<span class="fx-card-art"><img src="' + it.img + '" alt="" draggable="false">' + gradeChip(it.id) + '</span>' +
          '<b class="fx-card-name">' + esc(it.name) + '</b>' +
          fxBadgeLine(it.id, 'fx-card-fx') +
          btn +
        '</article>';
    }).join('');

    var ownEmpty = owned.length
      ? ''
      : '<div class="fx-empty">' +
          '<b>아직 효과가 있는 가구가 없어요</b>' +
          '<small>상점의 테마 가구나 공방 도안으로 만든 가구에 효과가 붙어 있어요.</small>' +
          '<button type="button" class="fx-empty-btn" data-go="myroom-interior">가구 상점 가기</button>' +
        '</div>';

    var pickBar = picking
      ? '<div class="fx-pickbar">' +
          '<b>' + (UI.fxSlot + 1) + '번 칸에 담을 가구</b>' +
          '<small>같은 가구는 한 칸에만 담을 수 있어요</small>' +
          '<button type="button" data-mr="fx-cancel">취소</button>' +
        '</div>'
      : '';

    /* ---- 🎀 마이룸 프리셋 · 진열대 생활 효과 ---- */
    function presetPanel(){
      var sets = presetSets();
      if(!sets) return '';
      var cards = sets.map(function(set, n){
        /* 깨진/빈 세트(room 이 없는 프리셋)는 저장된 세트로 보여 주지 않는다 */
        var has = !!(set && set.room && typeof set.room === 'object' && !Array.isArray(set.room));
        var head = '<header><b>세트 ' + (n + 1) + '</b>' +
          (has ? '<small>저장됨</small>' : '<small class="off">빈칸</small>') + '</header>';
        if(!has){
          return '<article class="mp-set empty">' + head +
            '<p class="mp-desc">비어 있어요</p>' +
            '<div class="mp-acts"><button type="button" class="mp-save" data-mr="preset-save" data-i="' + n + '">저장</button></div>' +
            '</article>';
        }
        var room = set.room || {};
        var furn = Object.keys(room.layout || {}).length;
        var plush = 0;
        Object.keys(room.plush || {}).forEach(function(k){
          (room.plush[k] || []).forEach(function(id){ if(id) plush++; });
        });
        var gear = (set.gear || []).length;
        return '<article class="mp-set">' + head +
          '<p class="mp-desc"><b>' + furn + '</b>가구 · <b>' + plush + '</b>인형' + (gear ? ' · <b>' + gear + '</b>장신구' : '') + '</p>' +
          '<div class="mp-acts">' +
            '<button type="button" class="mp-apply" data-mr="preset-apply" data-i="' + n + '" data-part="all">전체</button>' +
            '<button type="button" class="mp-apply" data-mr="preset-apply" data-i="' + n + '" data-part="room">가구만</button>' +
            '<button type="button" class="mp-apply" data-mr="preset-apply" data-i="' + n + '" data-part="dolls">진열+장신구</button>' +
            '<button type="button" class="mp-save" data-mr="preset-save" data-i="' + n + '" aria-label="세트 ' + (n + 1) + ' 덮어쓰기">저장</button>' +
          '</div></article>';
      }).join('');

      var acc = (window.MineAccessories && window.MineAccessories.totals) ? window.MineAccessories.totals() : { list: [] };
      var chips = acc.list.map(function(x){
        return '<span class="mp-chip"><i aria-hidden="true">💍</i>' + esc(x.text) + '</span>';
      }).join('');
      var worn = '';
      if(window.MineGear && window.MineLink){
        worn = window.MineLink.shelf().map(function(id){
          var it = window.MineGear.itemOfDoll(id);
          if(!it) return '';
          var doll = game().dollById(id);
          return '<li><img src="assets/dolls/' + esc(id) + '.png" alt="" draggable="false"><span>' +
            esc(doll ? doll.name : id) + '</span><em>' + esc(window.MineGear.describe(it.t, it.lv)) + '</em></li>';
        }).filter(Boolean).join('');
      }
      return '<section class="fx-panel mp-panel">' +
        '<div class="fx-panel-head"><h3>🎀 마이룸 프리셋</h3>' +
          '<small>가구 배치와 진열 인형·장신구를 세 칸에 저장해 두고 한 번에 바꿔 입어요</small></div>' +
        '<div class="mp-grid">' + cards + '</div>' +
        '<div class="mp-live">' +
          '<b>💍 진열대 생활 효과</b>' +
          (chips ? '<div class="mp-chips">' + chips + '</div>' : '<p class="mp-hint">진열대에 놓인 인형이 장신구를 끼면 생활 효과가 켜져요</p>') +
          (worn ? '<ul class="mp-worn">' + worn + '</ul>' : '') +
        '</div></section>';
    }

    host.innerHTML =
      presetPanel() +
      '<section class="fx-panel">' +
        '<div class="fx-panel-head"><h3>✨ 가구 효과 슬롯</h3>' +
          '<small>보유한 가구를 담으면 효과가 켜져요 · 방에 놓지 않아도 돼요</small></div>' +
        '<div class="fx-slots">' + slotHTML + '</div>' +
        (lockHTML ? '<div class="fx-locks">' + lockHTML + '</div>' : '') +
      '</section>' +
      /* 가구를 고르는 동안에는 합산 요약을 잠시 접는다 — 슬롯 바로 아래에서 고른다 */
      (picking ? '' :
      '<section class="fx-panel">' +
        '<div class="fx-panel-head"><h3>지금 적용 중인 효과</h3>' +
          '<small>' + (filled ? filled + '개 가구 · 효과 ' + sum.list.length + '종' : '장착한 가구가 없어요') + '</small></div>' +
        (effectChips
          ? '<div class="fx-sums">' + effectChips + '</div>'
          : sum.dailyList.length
            ? '<p class="fx-none">매일 생산 효과만 담겨 있어요 · 아래 지급 예정을 확인해 주세요</p>'
            : '<p class="fx-none">슬롯에 가구를 담으면 여기에 합산 효과가 보여요</p>') +
        dailyBox +
      '</section>') +
      '<section class="fx-panel fx-list-panel">' +
        '<div class="fx-panel-head"><h3>보유 가구</h3>' +
          '<small>' + (owned.length ? owned.length + '종 · 효과 있는 가구만' : '효과 있는 가구만 모아 보여요') + '</small></div>' +
        pickBar +
        '<div class="fx-filters">' + filters + '</div>' +
        (ownEmpty || (cards
          ? '<div class="fx-cards">' + cards + '</div>'
          : '<p class="fx-none">이 분류에 담을 가구가 없어요</p>')) +
      '</section>';

    if(picking && host.querySelector('.fx-pickbar')) host.querySelector('.fx-pickbar').scrollIntoView({ block:'nearest' });
    syncCoins();
  }

  /* 장착/해제 — 저장까지 한 번에 */
  function fxApply(next, msg){
    if(!next) return false;
    S.effectSlots = next;
    S.unlockedEffectSlots = next.length;
    save();
    if(game().sfx) game().sfx('tap');
    if(msg) game().toast(msg);
    return true;
  }

  /* =========================================================
     인형 배치 화면
     ========================================================= */
  var DISPLAYS = [
    { id:'main_display', label:'대형 진열장' },
    { id:'special_display', label:'특별 진열대' }
  ];

  function slotName(display, index){
    var shelf = DISPLAYS.find(function(d){ return d.id === display; });
    return shelf.label + ' ' + (index + 1) + '번';
  }

  function bindPlushSlot(button, display, index, id){
    button.type = 'button';
    button.dataset.mr = 'pslot';
    button.dataset.d = display;
    button.dataset.i = index;
    var doll = game().dollById(id);
    button.setAttribute('aria-label', slotName(display,index) + ' · ' + (doll ? doll.name : '빈칸'));
    button.setAttribute('aria-pressed', String(!!UI.target && UI.target.display === display && UI.target.index === index));
  }

  /* 인형이 낀 장신구 효과 요약 — 없으면 '' */
  function dollGearText(id){
    if(!window.MineGear || !id) return '';
    try{
      var it = window.MineGear.itemOfDoll(id);
      return it ? window.MineGear.describe(it.t, it.lv) : '';
    }catch(e){ return ''; }
  }

  function renderPlush(){
    var partner = UI.plushTab === 'partner';
    var screen = $('screen-myroom-plush');
    screen.classList.toggle('placing', !partner);
    $('mrHeadPlush').innerHTML = headHTML('인형 배치', 'myroom', '마이룸으로');
    $('mrPlushTabs').innerHTML = ['manage','partner'].map(function(tab){
      var on = tab === UI.plushTab;
      return '<button class="mr-tab' + (on ? ' on' : '') + '" type="button" role="tab" aria-selected="' + on +
        '" data-mr="plush-tab" data-v="' + tab + '">' + (tab === 'manage' ? '인형 배치' : '나의 단짝') + '</button>';
    }).join('');
    var bar = $('mrPlushBar'), list = $('mrPlushList');
    bar.hidden = $('mrPlushFilters').hidden = partner;
    if(partner){
      renderStage($('mrStagePlush'), {partner:UI.partnerPick || S.partner || null, fx:false, cls:'mr-stage-plush'});
      list.className = 'mr-plush-list mr-partner-panel';
      renderPartnerPanel(list);
    } else {
      if(UI.target && UI.target.index >= capacityOf(UI.target.display)) UI.target = null;
      renderStage($('mrStagePlush'), {plushMode:true, showEmpty:true, fx:false, cls:'mr-stage-plush'});
      renderSlotBar(bar);
      list.className = 'mr-plush-list mr-doll-grid';
      renderOwnedDolls(list);
    }
    syncCoins();
  }

  function renderSlotBar(bar){
    var target = UI.target;
    var current = target && game().dollById(S.plush[target.display][target.index]);
    var chosen = game().dollById(UI.chosenDoll);
    var note = '칸이나 인형을 먼저 골라 주세요';
    if(chosen) note = chosen.name + ' · 놓을 칸을 골라 주세요';
    if(target) note = slotName(target.display,target.index) + (current ? ' · ' + current.name : ' · 빈칸');
    var curGear = current ? dollGearText(current.id) : '';
    bar.innerHTML = '<div class="mr-selection"><b aria-live="polite">' + esc(note) + '</b>' +
      (curGear ? '<span class="mr-selection-gear">💍 ' + esc(curGear) + '</span>' : '') +
      (current ? '<button type="button" data-mr="remove">회수</button>' : '') +
      (target || chosen ? '<button type="button" data-mr="unselect">선택 해제</button>' : '') +
      '<button type="button" data-mr="clear-shelves">전체 회수</button></div>';
    var strip = el('div','mr-slot-strip');
    DISPLAYS.forEach(function(shelf){
      var items = S.plush[shelf.id] || [];
      if(!items.length) return;
      strip.appendChild(el('span','mr-shelf-label',shelf.label));
      items.forEach(function(id,index){
        var wrap = el('span','mr-pslot-wrap');
        var button = el('button','mr-pslot');
        bindPlushSlot(button,shelf.id,index,id);
        if(id){
          button.appendChild(game().makeThumb(id,72));
          if(dollGearText(id)) wrap.classList.add('has-gear');
        } else {
          button.textContent = index + 1;
        }
        wrap.appendChild(button);
        /* 채워진 칸은 우상단 × 로 한 번에 회수 */
        if(id){
          var x = el('button','mr-pslot-x','×');
          x.type = 'button';
          x.dataset.mr = 'pslot-remove';
          x.dataset.d = shelf.id;
          x.dataset.i = index;
          x.setAttribute('aria-label', slotName(shelf.id,index) + ' · 인형 회수');
          x.title = '회수';
          wrap.appendChild(x);
        }
        strip.appendChild(wrap);
      });
    });
    bar.prepend(strip);
    var selected = strip.querySelector('[aria-pressed=true]');
    if(selected){
      var sr = selected.getBoundingClientRect(), st = strip.getBoundingClientRect();
      strip.scrollLeft = strip.scrollLeft + (sr.left - st.left) - (strip.clientWidth - sr.width)/2;
    }
    bar.querySelector('[data-mr=clear-shelves]').disabled = !DISPLAYS.some(function(shelf){
      return (S.plush[shelf.id] || []).some(Boolean);
    });
  }

  /* =========================================================
     🧸 나의 단짝 — 맞이하기 · 바꾸기 · 진열장으로 돌려보내기
     ========================================================= */
  function renderPartnerPanel(host){
    var cur = partnerDoll();
    var pickId = UI.partnerPick || null;
    var pick = pickId ? game().dollById(pickId) : null;
    var owned = game().ownedDolls();
    if(!cur) UI.partnerChoosing = true;   /* 아직 단짝이 없으면 고르는 목록부터 */
    var choosing = !!UI.partnerChoosing;

    var head = cur
      ? '<div class="mr-pc mr-pc-on">' +
          '<span class="mr-pc-art" data-thumb="' + cur.id + '"></span>' +
          '<div class="mr-pc-body">' +
            '<span class="mr-pc-tag">지금 나의 단짝</span>' +
            '<b>' + esc(cur.name) + '</b>' +
            '<small>방 한가운데에서 기다리고 있어요 · 인형을 눌러 말을 걸어 보세요</small>' +
          '</div>' +
        '</div>'
      : '<div class="mr-pc">' +
          '<div class="mr-pc-body">' +
            '<span class="mr-pc-tag">나의 단짝</span>' +
            '<b>아직 함께할 단짝이 없어요.</b>' +
            '<small>보유한 인형 중 한 명을 방 한가운데로 불러 보세요.</small>' +
          '</div>' +
        '</div>';

    var actions = cur
      ? '<div class="mr-pc-actions">' +
          '<button class="mr-btn-primary" type="button" data-mr="partner-change">단짝 바꾸기</button>' +
          '<button class="mr-btn-ghost" type="button" data-mr="partner-clear">진열장으로 돌려보내기</button>' +
        '</div>'
      : '';

    var chooser = '';
    if(choosing){
      var grid = owned.length ? owned.map(function(d){
        return '<button class="mr-doll' + (pickId===d.id ? ' on' : '') + '" type="button" data-mr="partner-pick" data-v="' + d.id + '">' +
            '<span class="mr-doll-art" data-thumb="' + d.id + '"></span>' +
            '<span class="mr-doll-name">' + esc(d.name) + '</span>' +
            '<span class="mr-doll-count">보유 ' + d.count + '</span>' +
          '</button>';
      }).join('') : '<p class="mr-empty">아직 보유한 인형이 없어요.<br>뽑기방에서 인형을 뽑아 오면 여기에서 단짝으로 맞이할 수 있어요.</p>';
      chooser = '<div class="mr-pc-choose">' +
          '<b>어느 인형과 함께할까요?</b>' +
          '<small>' + (pick ? '「' + esc(pick.name) + '」 미리 보기 중' : (cur ? '인형을 고르면 방 가운데에 먼저 보여 드려요' : '인형을 고르면 방 가운데에 먼저 보여 드려요')) + '</small>' +
          '<div class="mr-doll-grid">' + grid + '</div>' +
          (pick ? '<button class="mr-btn-primary mr-pc-go" type="button" data-mr="partner-set">' +
            (cur ? '단짝 바꾸기' : '단짝으로 맞이하기') + '</button>' : '') +
        '</div>';
    }

    host.innerHTML = head + actions + chooser;
    host.querySelectorAll('[data-thumb]').forEach(function(box){
      box.appendChild(game().makeThumb(box.getAttribute('data-thumb'), 120));
    });
  }

  function setPartner(id){
    if(!id){ return; }
    var doll = game().dollById(id);
    if(!doll){ toast('보유하지 않은 인형이에요'); return; }
    S.partner = id;
    save();
    game().sfx && game().sfx('win');
    toast('「' + doll.name + '」을(를) 나의 단짝으로 맞이했어요');
    UI.partnerChoosing = false;
    UI.partnerPick = null;
    renderPlush();
  }

  function clearPartner(){
    if(!S.partner) return;
    S.partner = null;
    save();
    game().sfx && game().sfx('drop');
    toast('단짝을 진열장으로 돌려보냈어요');
    UI.partnerPick = null;
    UI.partnerChoosing = true;
    renderPlush();
  }

  function displayedCounts(){
    var counts = {};
    DISPLAYS.forEach(function(shelf){
      (S.plush[shelf.id] || []).forEach(function(id){
        if(id) counts[id] = (counts[id] || 0) + 1;
      });
    });
    return counts;
  }

  function renderOwnedDolls(host){
    var query = $('mrDollSearch').value.trim().toLowerCase();
    var grade = $('mrDollGrade').value;
    var owned = game().ownedDolls();
    var placed = displayedCounts();
    var scroll = host.scrollTop;
    host.innerHTML = owned.filter(function(d){
      return (!grade || d.grade === grade) && d.name.toLowerCase().includes(query);
    }).map(function(d){
      var count = placed[d.id] || 0;
      var spare = d.count - count;
      var gear = dollGearText(d.id);
      return '<div class="mr-doll-wrap' + (count ? ' placed' : '') + '">' +
        '<button class="mr-doll' + (count ? ' on' : '') + '" type="button" data-mr="place" data-v="' + d.id +
        '" aria-pressed="' + (count ? 'true' : 'false') + '"' +
        ' aria-label="' + esc(d.name) + (count ? ' · 진열대에서 회수' : ' · 진열대에 놓기') + '">' +
        '<span class="mr-doll-art" data-thumb="' + d.id + '"></span>' +
        '<span class="mr-doll-name">' + esc(d.name) + '</span>' +
        '<span class="mr-doll-count">' + (count ? '진열 중 ' + count + '/' + d.count : '보유 ' + d.count) + '</span>' +
        (gear ? '<span class="mr-doll-gear">💍 ' + esc(gear) + '</span>' : '') +
        '</button>' +
        (count ? '<span class="mr-doll-flag">진열 중</span>' : '') +
        (count && spare > 0 ? '<button class="mr-doll-plus" type="button" data-mr="doll-add" data-v="' + d.id +
          '" aria-label="' + esc(d.name) + ' 한 개 더 진열">＋</button>' : '') +
        '</div>';
    }).join('') || '<p class="mr-empty">' + (owned.length ? '조건에 맞는 인형이 없어요.' : '뽑기방에서 인형을 뽑아 보세요!') + '</p>';
    host.querySelectorAll('[data-thumb]').forEach(function(box){
      box.appendChild(game().makeThumb(box.dataset.thumb,96));
    });
    host.scrollTop = scroll;
  }

  /* =========================================================
     동작
     ========================================================= */
  function toast(msg){ game().toast(msg); }

  function openSlot(slotId){
    UI.pickerSlot = slotId;
    UI.pickerFilter = 'all';
    UI.pickerSel = S.layout[slotId] || (D.itemsForSlot(slotId)[0] || {}).id || null;
    renderInterior();
  }

  function applyItem(it){
    if(!it) return;
    if(!ownsItem(it)){ toast('아직 보유하지 않은 가구예요'); return; }
    var wasStarter = starterComplete(S.layout);
    S.layout[it.slot] = it.id;
    if(D.slotById(it.slot).plush) fitPlush(it.slot);
    save(returnedToStarter(wasStarter));
    game().sfx && game().sfx('tap');
    toast('「' + it.name + '」 적용했어요');
    resetPreview();
    renderInterior();
  }

  function buyItem(it){
    if(!it || UI.busy) return;
    if(ownsItem(it)){ applyItem(it); return; }
    if(it.craftOnly) return;
    if(it.mailOnly){ toast('💌 우편함에서 받을 수 있는 특별 가구예요'); return; }
    if(it.rewardOnly){ toast('소원의 우물에서 받을 수 있어요'); return; }
    if(seasonClosedFor(it)){
      toast('「' + (D.themeById(it.theme) || {}).name + '」는 시즌 한정이에요 · 지금은 새로 살 수 없어요');
      return;
    }
    var pay = shopPrice(it.price);
    if(coins() < pay.price){ toast('🪙 코인이 ' + fmt(pay.price - coins()) + '개 부족해요'); return; }
    UI.busy = true;
    var ok = game().spendCoins(pay.price);
    UI.busy = false;
    if(!ok){ toast('코인이 부족해요'); return; }
    S.owned[it.id] = true;
    S.layout[it.slot] = it.id;
    if(D.slotById(it.slot).plush) fitPlush(it.slot);
    save();
    game().sfx && game().sfx('win');
    toast('「' + it.name + '」 구매하고 적용했어요' + (pay.pct ? ' · ✨ 할인 -' + pay.pct + '%' : ''));
    refundRoll(pay.price);
    resetPreview();
    renderInterior();
  }

  /* ---------- 가구 교환권 (우편 보상) — 1장으로 미보유 가구 1개 ----------
     · 로그인 상태면 서버 RPC(use_furniture_voucher)가 교환권 차감·소유 기록을
       원자적으로 처리한다. 로그인 전(게스트)에는 같은 규칙으로 이 기기에서만. */
  function exchangeVoucher(it){
    if(!it || UI.busy) return;
    if(ownsItem(it)){ applyItem(it); return; }
    if(it.craftOnly) return;
    if(it.mailOnly){ toast('💌 우편함 한정 가구는 교환권으로 바꿀 수 없어요'); return; }
    if(it.rewardOnly){ toast('소원의 우물에서 받을 수 있어요'); return; }
    if(seasonClosedFor(it)){
      toast('「' + (D.themeById(it.theme) || {}).name + '」는 시즌 한정이에요 · 지금은 새로 바꿀 수 없어요');
      return;
    }
    if(voucherCount() < 1){
      toast('🎟️ 가구 교환권이 없어요 · 우편함의 선물에서 받을 수 있어요');
      return;
    }
    openVoucherConfirm(it);
  }

  function openVoucherConfirm(it){
    if(!game().openModal) { doExchange(it); return; }
    game().openModal(
      '<div class="mr-vconf">' +
        '<div class="vc-art" aria-hidden="true">🎟️</div>' +
        '<h2>가구 교환권 1장으로 바꿀까요?</h2>' +
        '<p>「' + esc(it.name) + '」을(를) 내 방에 받아요.<br>' +
          '<small>보유한 교환권 ' + voucherCount() + '장 → ' + Math.max(0, voucherCount() - 1) + '장</small></p>' +
        '<div class="vc-actions">' +
          '<button class="vc-cancel" type="button" data-mr="voucher-no">취소</button>' +
          '<button class="vc-ok" type="button" data-mr="voucher-yes">교환하기</button>' +
        '</div>' +
      '</div>');
    UI.voucherItem = it.id;
  }

  function doExchange(it){
    if(!it || UI.busy) return;
    if(voucherCount() < 1){ toast('🎟️ 가구 교환권이 없어요'); return; }
    UI.busy = true;

    var finish = function(vouchers, owned){
      UI.busy = false;
      try{
        var g = game();
        if(vouchers && typeof vouchers === 'object') g.state.vouchers = vouchers;
        if(owned && typeof owned === 'object') S.owned = Object.assign({}, S.owned, owned);
      }catch(e){}
      S.owned[it.id] = true;
      S.layout[it.slot] = it.id;
      if(D.slotById(it.slot).plush) fitPlush(it.slot);
      save();
      game().sfx && game().sfx('win');
      toast('🎟️ 가구 교환권 1장으로 「' + it.name + '」을(를) 받았어요');
      resetPreview();
      renderInterior();
      /* 상단바·내 정보의 특수 재화 수량까지 바로 맞춘다 */
      if(game().refreshWallet) game().refreshWallet();
      if(window.ClawCloud && window.ClawCloud.emit) window.ClawCloud.emit();
    };

    var acc = window.ClawCloud && window.ClawCloud.account;
    if(acc && acc.id && acc.token && window.ClawCloud.rpc){
      window.ClawCloud.rpc('use_furniture_voucher', {
        p_player_id: acc.id, p_secret: acc.token, p_item_id: it.id
      }).then(function(r){
        if(!r || r.ok === false){
          UI.busy = false;
          toast('⚠️ ' + ((r && r.error) || '교환하지 못했어요 · 잠시 후 다시 시도해 주세요'));
          return;
        }
        /* use_furniture_voucher 는 성공 시 save_seq +1 — 그래서 bumps 1 (다른 기기가 먼저 저장했으면 다음 저장에서 합친다) */
        if(r.player && window.ClawCloud.applyGrant) window.ClawCloud.applyGrant(r.player, null, 1);
        finish(r.vouchers, r.owned);
      }).catch(function(){
        UI.busy = false;
        toast('연결을 확인한 뒤 다시 시도해 주세요');
      });
      return;
    }

    /* 로그인 전 — 이 기기에서만 같은 규칙으로 */
    spendLocalVoucher();
    finish(null, null);
  }

  function applyTheme(themeId){
    var items = themeItems(themeId);
    var ownItems = items.filter(function(it){ return S.owned[it.id]; });
    if(!ownItems.length){ toast('이 테마의 가구를 아직 가지고 있지 않아요'); return; }
    var wasStarter = starterComplete(S.layout);
    ownItems.forEach(function(it){
      S.layout[it.slot] = it.id;
      if(D.slotById(it.slot).plush) fitPlush(it.slot);
    });
    save(returnedToStarter(wasStarter));
    resetPreview();
    renderInterior();
    toast('「' + (D.themeById(themeId)||{}).name + '」 ' + ownItems.length + '종을 한 번에 적용했어요');
  }

  function buyTheme(themeId){
    var items = themeItems(themeId);
    var miss = items.filter(function(it){ return !S.owned[it.id] && buyableItem(it); });
    var total = missingCoins(themeId);
    if(!miss.length){ toast('이 테마는 상점에서 살 수 있는 가구를 모두 가지고 있어요'); return; }
    if(seasonState(D.themeById(themeId)) === 'closed'){
      toast('「' + ((D.themeById(themeId) || {}).name || '') + '」는 시즌 한정이에요 · 다음 시즌에 다시 만나요');
      return;
    }
    if(coins() < total){ toast('🪙 코인이 ' + fmt(total - coins()) + '개 부족해요'); return; }
    if(!game().spendCoins(total)){ toast('코인이 부족해요'); return; }
    miss.forEach(function(it){ S.owned[it.id] = true; });
    items.filter(function(it){ return S.owned[it.id]; }).forEach(function(it){
      S.layout[it.slot] = it.id;
      if(D.slotById(it.slot).plush) fitPlush(it.slot);
    });
    save();
    game().sfx && game().sfx('win');
    toast('「' + (D.themeById(themeId) || {}).name + '」 ' + miss.length + '종을 구매하고 전부 적용했어요');
    refundRoll(total);
    resetPreview();
    renderInterior();
  }

  function previewTheme(themeId){
    if(UI.themePreview === themeId){
      UI.themePreview = null;
    } else {
      UI.themePreview = themeId;
      UI.pickerSlot = null;
      UI.pickerSel = null;
    }
    renderInterior();
  }

  function resetPlacement(){
    UI.target = null;
    UI.chosenDoll = null;
  }

  function nextEmpty(target){
    var slots = [];
    DISPLAYS.forEach(function(shelf){
      (S.plush[shelf.id] || []).forEach(function(id,index){
        slots.push({display:shelf.id, index:index});
      });
    });
    var start = slots.findIndex(function(s){ return s.display === target.display && s.index === target.index; }) + 1;
    return slots.slice(start).concat(slots.slice(0,start)).find(function(s){
      return !S.plush[s.display][s.index];
    }) || null;
  }

  function selectPlacement(display,index,dollId){
    /* 칸 고르기 — 고른 칸이 기준이 된다 */
    if(display){
      if(index < 0 || index >= capacityOf(display)) return;
      UI.target = {display:display, index:index};
      renderPlush();
      return;
    }
    var owned = game().ownedDolls().find(function(d){ return d.id === dollId; });
    if(!owned) return;
    var count = displayedCounts()[dollId] || 0;
    /* ① 이미 진열 중인 인형 → 누르면 바로 회수(토글) */
    if(count > 0){
      removeOne(dollId);
      return;
    }
    /* ② 미진열 인형 → 고른 칸(차 있으면 교체), 없으면 첫 빈 칸에 바로 놓기 */
    var slot = UI.target || firstEmpty();
    if(!slot){
      toast('빈 칸이 없어요. 뺄 칸을 골라 주세요');
      return;
    }
    var replaced = S.plush[slot.display][slot.index];
    putDoll(dollId, slot, replaced && replaced !== dollId ? replaced : null);
  }

  /* 빈 칸 찾기 — 대형 진열장 → 특별 진열대 순 */
  function firstEmpty(){
    for(var i = 0; i < DISPLAYS.length; i++){
      var arr = S.plush[DISPLAYS[i].id] || [];
      for(var j = 0; j < arr.length; j++) if(!arr[j]) return {display:DISPLAYS[i].id, index:j};
    }
    return null;
  }

  /* 한 개 놓기 · 자리 교체면 replacedId 안내 */
  function putDoll(dollId, slot, replacedId){
    if(!slot || !S.plush[slot.display]) return;
    S.plush[slot.display][slot.index] = dollId;
    UI.chosenDoll = null;
    save();
    var doll = game().dollById(dollId);
    var was = replacedId ? game().dollById(replacedId) : null;
    if(game().sfx) game().sfx('drop');
    toast('「' + (doll ? doll.name : dollId) + '」 ' + slotName(slot.display, slot.index) + '에 놓았어요' +
      (was ? ' · 「' + was.name + '」은(는) 보유 목록으로 돌아갔어요' : ''));
    UI.target = nextEmpty(slot);
    renderPlush();
  }

  /* 한 개 회수 — 가장 뒤에 놓인 칸부터 */
  function removeOne(dollId){
    var hit = null;
    DISPLAYS.forEach(function(shelf){
      (S.plush[shelf.id] || []).forEach(function(id, index){
        if(id === dollId) hit = {display:shelf.id, index:index};
      });
    });
    if(!hit) return false;
    S.plush[hit.display][hit.index] = null;
    save();
    var doll = game().dollById(dollId);
    if(game().sfx) game().sfx('drop');
    toast('「' + (doll ? doll.name : dollId) + '」 진열대에서 회수했어요');
    renderPlush();
    return true;
  }

  /* 보유 수량이 남아 있으면 한 개 더 진열 */
  function addCopy(dollId){
    var owned = game().ownedDolls().find(function(d){ return d.id === dollId; });
    if(!owned) return;
    if((displayedCounts()[dollId] || 0) >= owned.count){ toast('더 놓을 인형이 없어요'); return; }
    var slot = (UI.target && !S.plush[UI.target.display][UI.target.index]) ? UI.target : firstEmpty();
    if(!slot){ toast('빈 칸이 없어요. 뺄 칸을 골라 주세요'); return; }
    putDoll(dollId, slot, null);
  }

  /* =========================================================
     화면 전환 훅
     ========================================================= */
  var MY = { myroom:1, 'myroom-interior':1, 'myroom-plush':1, 'myroom-fx':1 };

  function onScreen(name){
    if(!MY[name]){ resetPreview(); return; }
    grantStarter();
    if(name === 'myroom'){
      resetPreview();
      renderMain();
    } else if(name === 'myroom-interior'){
      renderInterior();
    } else if(name === 'myroom-plush'){
      resetPlacement();
      UI.partnerPick = null;
      UI.partnerChoosing = false;
      renderPlush();
    } else if(name === 'myroom-fx'){
      UI.fxSlot = null;
      renderEffects();
    }
  }

  /* 방문자의 레이아웃은 읽기 전용 복사본으로 렌더링한다. */
  var publicRoom = null;
  function renderPublicRoom(room){
    publicRoom = room;
    var layout = defaultLayout();
    var plush = {};
    D.ROOM_SLOTS.forEach(function(slot){
      var item = D.itemById(room && room.layout && room.layout[slot.id]);
      if(item && item.slot === slot.id) layout[slot.id] = item.id;
      var applied = D.itemById(layout[slot.id]);
      var count = applied && applied.plushSlots ? applied.plushSlots.length : 0;
      var shown = room && room.plush && room.plush[slot.id];
      if(!count || !Array.isArray(shown)) return;
      plush[slot.id] = shown.slice(0,count).map(function(id){
        return typeof id === 'string' && game().dollById(id) ? id : null;
      });
    });
    renderStage($('mrStageVisit'), { cls:'mr-stage-main', layout:layout, plush:plush,
      partner:(room && typeof room.partner === 'string' && game().dollById(room.partner)) ? room.partner : null });
  }

  function onTheme(){
    var n = currentScreen();
    if(n === 'myroom-visit'){ renderPublicRoom(publicRoom); return; }
    if(!MY[n]) return;
    if(n === 'myroom') renderMain();
    else if(n === 'myroom-interior') renderInterior();
    else if(n === 'myroom-plush') renderPlush();
    else if(n === 'myroom-fx') renderEffects();
  }
  function currentScreen(){
    var sec = document.querySelector('.screen.active');
    return sec ? sec.id.replace(/^screen-/, '') : '';
  }

  /* =========================================================
     이벤트
     ========================================================= */
  function bind(){
    var grade = $('mrDollGrade');
    Object.keys(window.CLAW_DATA.GRADE).forEach(function(key){
      grade.add(new Option(window.CLAW_DATA.GRADE[key].label,key));
    });
    function filterDolls(){
      $('mrPlushList').scrollTop = 0;
      renderOwnedDolls($('mrPlushList'));
    }
    $('mrDollSearch').addEventListener('input',filterDolls);
    grade.addEventListener('change',filterDolls);
    /* 상점 판매 탭 — 수량 입력칸의 숫자를 실시간으로 읽어 미리 보기(+N🪙)와 버튼 상태를 맞춘다 */
    document.addEventListener('input', function(e){
      var inp = e.target && e.target.closest ? e.target.closest('.shop-qty-input') : null;
      if(inp) onSellQtyInput(inp);
    });
    document.addEventListener('change', function(e){
      var inp = e.target && e.target.closest ? e.target.closest('.shop-qty-input') : null;
      if(inp) onSellQtyChange(inp);
    });
    document.querySelectorAll('[data-go="myroom-plush"]').forEach(function(button){
      button.addEventListener('click',function(){
        UI.plushTab = button.id === 'mrPartnerEntry' ? 'partner' : 'manage';
      });
    });
    document.addEventListener('click', function(e){
      var t = e.target.closest('[data-mr]');
      if(!t) return;
      var act = t.getAttribute('data-mr');
      if(act === 'welcome-close'){
        S.welcome = true; save();
        var w = $('mrWelcome'); if(w){ w.hidden = true; w.innerHTML = ''; }
        return;
      }
      if(act === 'certificate'){
        if(!window.ClawCloud.account){ window.ClawCloud.open('login'); return; }
        var cert = D.itemById('citizen_certificate');
        if(S.owned[cert.id] || S.layout[cert.slot] === cert.id) return;
        if(!Store.set(KEY, Object.assign({}, S, {owned:Object.assign({}, S.owned, {[cert.id]:true})}))){
          toast('저장 공간을 확인하고 다시 시도해 주세요'); return;
        }
        absorbOwned([cert.id]);
        toast(cert.name + '을 받았어요');
        return;
      }
      if(act === 'fx-slot'){
        if(!FX || currentScreen() !== 'myroom-fx') return;
        UI.fxSlot = Number(t.getAttribute('data-i'));
        renderEffects();
        return;
      }
      if(act === 'fx-cancel'){ UI.fxSlot = null; renderEffects(); return; }
      if(act === 'fx-filter'){ UI.fxFilter = t.getAttribute('data-v'); renderEffects(); return; }
      if(act === 'fx-unequip'){
        if(!FX) return;
        var fi = Number(t.getAttribute('data-i'));
        var was = fxSlots()[fi];
        fxApply(FX.unequip(fxSlots(), fi), was ? (D.itemById(was) || {}).name + ' 효과를 뺐어요' : '');
        if(UI.fxSlot === fi) UI.fxSlot = null;
        renderEffects();
        return;
      }
      if(act === 'fx-pick'){
        if(!FX || UI.fxSlot == null) return;
        var pickId = t.getAttribute('data-v');
        var pickIt = D.itemById(pickId);
        if(!pickIt) return;
        if(!fxApply(FX.equip(fxSlots(), UI.fxSlot, pickId, ownsFx), pickIt.name + ' 효과를 담았어요')) return;
        UI.fxSlot = null;
        renderEffects();
        return;
      }
      if(act === 'fx-equip'){
        if(!FX) return;
        var fxId = t.getAttribute('data-v');
        var fxIt = D.itemById(fxId);
        if(!fxIt) return;
        var free = FX.firstEmpty(fxSlots());
        if(free < 0){ game().toast('슬롯이 가득 찼어요 · 바꿀 칸을 먼저 눌러 주세요'); return; }
        if(fxApply(FX.equip(fxSlots(), free, fxId, ownsFx), fxIt.name + ' 효과를 ' + (free + 1) + '번 칸에 담았어요')) renderEffects();
        return;
      }
      if(act === 'preset-save'){
        if(!presetSets()) return;
        var pn = Number(t.getAttribute('data-i'));
        var setsNow = presetSets();
        if(setsNow[pn] && !confirm('세트 ' + (pn + 1) + '에 지금 방을 덮어쓸까요?')) return;
        if(!presetSave(pn)){ game().toast('프리셋을 저장하지 못했어요'); return; }
        game().sfx && game().sfx('tap');
        game().toast('세트 ' + (pn + 1) + '에 지금 방을 저장했어요');
        renderEffects();
        return;
      }
      if(act === 'preset-apply'){
        if(!presetSets()) return;
        var an = Number(t.getAttribute('data-i'));
        var part = t.getAttribute('data-part') || 'all';
        var pres = presetApply(an, part);
        if(!pres.ok){
          if(pres.reason === 'empty') game().toast('이 세트는 아직 비어 있어요');
          return;
        }
        game().sfx && game().sfx('ticket');
        var extra = '';
        if(pres.plan && pres.plan.skippedFurniture.length){
          extra += ' · ' + presetText('보유하지 않은 가구 {0}개 제외', [pres.plan.skippedFurniture.length]);
        }
        if(pres.plan && pres.plan.skippedDolls.length){
          extra += ' · ' + presetText('진열할 수 없는 인형 {0}개 제외', [pres.plan.skippedDolls.length]);
        }
        game().toast('세트 ' + (an + 1) + ' ' + (part === 'room' ? '가구만' : part === 'dolls' ? '진열·장신구' : '전체') + ' 적용 완료' + extra);
        renderEffects();
        return;
      }
      if(act === 'shop-cat'){
        UI.shopCat = t.getAttribute('data-v');
        UI.shopPage = 0;
        if(UI.shopCat === 'furniture') UI.interiorTab = 'kind';
        resetPreview();
        renderInterior();
        return;
      }
      if(act === 'sell-step'){
        if(t.disabled) return;
        var stepCard = t.closest('.shop-sell-card');
        if(stepCard){ stepSellQty(stepCard, Number(t.getAttribute('data-step')) || 0); game().sfx && game().sfx('tap'); }
        return;
      }
      if(act === 'sell-max'){
        if(t.disabled) return;
        var maxCard = t.closest('.shop-sell-card');
        if(maxCard){
          var maxInput = maxCard.querySelector('.shop-qty-input');
          if(maxInput) maxInput.value = maxCard.getAttribute('data-have') || '0';
          syncSellCard(maxCard);
          game().sfx && game().sfx('tap');
        }
        return;
      }
      if(act === 'sell-mat'){
        if(t.disabled) return;
        var sellKey = t.getAttribute('data-v');
        var sellCard = t.closest('.shop-sell-card');
        if(!sellCard){
          doShopSell(sellKey, t.getAttribute('data-qty') || '1');
          return;
        }
        var sellHave = Number(sellCard.getAttribute('data-have')) || 0;
        var sellInput = sellCard.querySelector('.shop-qty-input');
        var sellQty = sellQtyOf(sellCard);
        if(sellInput){
          if(sellHave < 1 || sellQty < 1){ onSellQtyChange(sellInput); return; }
          if(String(sellInput.value).trim() !== String(sellQty)) sellInput.value = String(sellQty);
        }
        if(sellHave < 1 || sellQty < 1) return;
        doShopSell(sellKey, sellQty);
        return;
      }
      if(act === 'shop-furniture'){
        var item = D.itemById(t.getAttribute('data-v'));
        if(item){ UI.interiorTab = 'kind'; UI.pickerSlot = item.slot; UI.pickerSel = item.id; renderInterior(); }
        return;
      }
      if(act === 'shop-detail'){ openShopDetail(t.getAttribute('data-v')); return; }
      if(act === 'shop-deal'){ openDealDetail(t.getAttribute('data-v')); return; }
      if(act === 'ad-gift'){ openAdGift(t.getAttribute('data-v')); return; }
      if(act === 'shop-page'){ UI.shopPage += Number(t.getAttribute('data-v')); renderInterior(); return; }
      if(act === 'buy-good'){
        var goods = shopProducts().filter(function(p){ return p.id === t.getAttribute('data-v'); });
        buyGood(goods[0]);
        return;
      }
      if(act === 'int-tab'){ UI.interiorTab = t.getAttribute('data-v'); resetPreview(); renderInterior(); return; }
      if(act === 'group'){ UI.group = t.getAttribute('data-v'); renderInterior(); return; }
      if(act === 'slot'){ openSlot(t.getAttribute('data-v')); return; }
      if(act === 'pick-back'){ resetPreview(); renderInterior(); return; }
      if(act === 'pick-filter'){ UI.pickerFilter = t.getAttribute('data-v'); renderInterior(); return; }
      if(act === 'pick'){ UI.pickerSel = t.getAttribute('data-v'); renderInterior(); return; }
      if(act === 'apply'){ applyItem(D.itemById(UI.pickerSel)); return; }
      if(act === 'buy'){ buyItem(D.itemById(UI.pickerSel)); return; }
      if(act === 'voucher'){ exchangeVoucher(D.itemById(UI.pickerSel)); return; }
      if(act === 'voucher-no'){ if(game().closeModal) game().closeModal(); return; }
      if(act === 'voucher-yes'){
        var vItem = D.itemById(UI.voucherItem);
        if(game().closeModal) game().closeModal();
        doExchange(vItem);
        return;
      }
      if(act === 'theme-apply'){ applyTheme(t.getAttribute('data-v')); return; }
      if(act === 'theme-buy'){ buyTheme(t.getAttribute('data-v')); return; }
      if(act === 'theme-preview'){ previewTheme(t.getAttribute('data-v')); return; }
      if(act === 'special-apply'){ applyItem(D.itemById(t.getAttribute('data-v'))); return; }
      if(act === 'theme-preview-close'){ UI.themePreview = null; renderInterior(); return; }
      if(act === 'theme-night'){
        if(game().setTheme) game().setTheme(isNight() ? 'light' : 'dark');
        else { var tb = $('themeBtn'); if(tb) tb.click(); }
        return;
      }
      if(act === 'plush-tab'){
        resetPlacement();
        UI.plushTab = t.getAttribute('data-v');
        if(UI.plushTab === 'partner'){ UI.partnerPick = null; UI.partnerChoosing = false; }
        renderPlush();
        return;
      }
      if(act === 'partner-pick'){ UI.partnerPick = t.getAttribute('data-v'); UI.partnerChoosing = true; renderPlush(); return; }
      if(act === 'partner-set'){ setPartner(UI.partnerPick); return; }
      if(act === 'partner-clear'){ clearPartner(); return; }
      if(act === 'partner-change'){ UI.partnerChoosing = true; UI.partnerPick = null; renderPlush(); return; }
      if(act === 'pslot'){ selectPlacement(t.dataset.d, Number(t.dataset.i)); return; }
      /* 슬롯 우상단 × — 한 번에 회수 */
      if(act === 'pslot-remove'){
        var rd = t.dataset.d, ri = Number(t.dataset.i);
        var rarr = S.plush[rd];
        if(!rarr || !rarr[ri]) return;
        var rname = game().dollById(rarr[ri]);
        rarr[ri] = null;
        save();
        if(game().sfx) game().sfx('drop');
        toast('「' + (rname ? rname.name : '인형') + '」 회수했어요');
        renderPlush();
        return;
      }
      if(act === 'doll-add'){ addCopy(t.dataset.v); return; }
      if(act === 'place'){ selectPlacement(null, null, t.dataset.v); return; }
      if(act === 'unselect'){ resetPlacement(); renderPlush(); return; }
      if(act === 'remove' && UI.target){
        S.plush[UI.target.display][UI.target.index] = null;
        save();
        renderPlush();
        return;
      }
      if(act === 'clear-shelves'){
        game().openModal('<h2>진열한 인형을 모두 회수할까요?</h2><p>단짝과 보유 수량은 그대로예요.</p>' +
          '<button type="button" class="btn ghost" data-mr="keep-shelves">취소</button> ' +
          '<button type="button" class="btn primary" data-mr="confirm-clear">전체 회수</button>');
        return;
      }
      if(act === 'keep-shelves'){ game().closeModal(); return; }
      if(act === 'confirm-clear'){
        game().closeModal();
        if(currentScreen() !== 'myroom-plush') return;
        DISPLAYS.forEach(function(shelf){ (S.plush[shelf.id] || []).fill(null); });
        resetPlacement();
        save();
        renderPlush();
      }
    });

    /* 나의 단짝 — 터지면 통통 튀며 머리 위에 말풍선 */
    document.addEventListener('click', function(e){
      var p = e.target.closest('[data-partner]');
      if(!p) return;
      var host = p.closest('.mr-stage');
      if(!host) return;
      bumpPartner(p);
      game().sfx && game().sfx('tap');
      showPartnerLine(host, p, p.getAttribute('data-partner'));
    });
    /* 창 크기가 바뀌어도 떠 있는 말풍선이 인형 머리 위에 남게 */
    window.addEventListener('resize', function(){
      var b = document.querySelector('.mr-partner-bubble.show');
      if(!b || !b.parentNode) return;
      var node = b.parentNode.querySelector('[data-partner]');
      if(node) placeBubble(b.parentNode, node, b);
    });
    document.addEventListener('keydown', function(e){
      if(e.key !== 'Enter' && e.key !== ' ') return;
      var a = document.activeElement;
      var p = a && a.closest ? a.closest('[data-partner]') : null;
      if(!p) return;
      e.preventDefault();
      p.click();
    });

    /* 코인 표시 동기화 (10분 충전 등) — 화면이 보일 때만, 값이 바뀔 때만 쓴다 */
    setInterval(function(){
      if(document.hidden) return;
      if(MY[currentScreen()]) syncCoins();
      else syncHud();
    }, 1000);

    /* 방 무대 크기가 바뀌면 이펙트 입자 이동 거리를 다시 맞춘다 (회전·창 크기 변경) */
    window.addEventListener('resize', function(){
      var list = document.querySelectorAll('.mr-fx');
      for(var i = 0; i < list.length; i++) fitFx(list[i]);
    });
  }

  /* =========================================================
     시작
     ========================================================= */
  load();
  document.addEventListener('claw:screen', function(e){
    if(!e.detail) return;
    if(e.detail.name === 'myroom-interior' && !['myroom-interior','dex','wish-fountain'].includes(e.detail.previous)){
      UI.fromMap = e.detail.previous === 'map';
      if(UI.fromMap){ UI.shopCat = 'general'; UI.shopPage = 0; }
    }
    onScreen(e.detail.name);
  });
  document.addEventListener('claw:theme', onTheme);
  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', function(){ grantStarter(); bind(); });
  } else {
    grantStarter();
    bind();
  }

  /* 우편 보상으로 받은 가구를 이 기기의 저장 상태에도 바로 반영한다.
     · 우편함에서 수령한 뒤 새로고침 없이 인테리어·방에 보이고 저장되도록
     · 이미 있는 가구는 건드리지 않고 소유 목록에만 더한다(장착 중인 가구 교체 없음) */
  function absorbOwned(ids){
    var added = 0;
    (ids || []).forEach(function(id){
      if(id && D.itemById(id) && !S.owned[id]){ S.owned[id] = true; added++; }
    });
    if(added){
      save();
      if(MY[currentScreen()]) onScreen(currentScreen());
    }
    return added;
  }

  /* =========================================================
     🎀 마이룸 프리셋 — 가구 배치 + 진열 인형을 한 묶음으로
     ========================================================= */
  function captureSet(){
    var plush = {};
    Object.keys(S.plush || {}).forEach(function(k){ plush[k] = (S.plush[k] || []).slice(); });
    return { layout: Object.assign({}, S.layout), plush: plush, partner: S.partner || null, effectSlots: fxSlots().slice() };
  }
  function presetText(text, vars){
    try { return (window.I18n && window.I18n.t) ? window.I18n.t(text, vars) : text; }
    catch(e){ return text; }
  }
  /* 실제 보유 수 — got[id] 가 1 이상이어야 진열·단짝·장신구 주인으로 인정한다 */
  function presetDollCount(id){
    try {
      var g = game();
      var n = (g && g.state && g.state.got) ? Number(g.state.got[id]) : 0;
      return (isFinite(n) && n > 0) ? Math.floor(n) : 0;
    } catch(e){ return 0; }
  }
  /* 가구 보유 판정 — 소원의 분수 보상 가구(rewardOnly)는 분수 기록에서 본다(ownsFx 와 같은 규칙) */
  function ownsPresetItem(id){
    var it = D.itemById(id);
    return !!(it && ownsFx(id));
  }
  /* 계획한 배치의 진열 칸 수 */
  function capacityIn(layout, slotId){
    var it = D.itemById(layout[slotId]);
    return (it && it.plushSlots) ? it.plushSlots.length : 0;
  }
  /* 프리셋 적용 계획 — 아무것도 바꾸지 않고 결과와 경고만 계산한다.
     · 가구: 존재 + 그 슬롯의 가구 + 실제 보유 확인. 못 놓는 가구는 건너뛴다
     · 진열 인형: 존재 + 실제 보유 수만큼만(중복 초과분 제거)
     · 가구 효과 슬롯: '전체' 적용에서만 바뀐다. 보유한 효과 가구만 한 번씩, 열린 칸 수만큼 담는다.
       슬롯을 저장하지 않던 옛 프리셋이면 지금 슬롯을 그대로 둔다
     · 단짝: '전체' 적용에서만 바뀐다 — '가구만'은 단짝을 건드리지 않는다
     · 진열장 칸이 줄어 빠지는 인형은 cut 에 모은다(적용 전 확인창용) */
  function planSet(room, part){
    var mode = (part === 'room' || part === 'dolls') ? part : 'all';
    var out = { ok:false, mode:mode, layout:null, plush:null, partner:S.partner, effectSlots:null,
      cut:[], skippedFurniture:[], skippedDolls:[] };
    if(!room || typeof room !== 'object' || Array.isArray(room)) return out;
    out.ok = true;

    var layout = S.layout;
    if(mode !== 'dolls'){
      layout = {};
      var srcL = (room.layout && typeof room.layout === 'object' && !Array.isArray(room.layout)) ? room.layout : {};
      D.ROOM_SLOTS.forEach(function(sl){
        var id = srcL[sl.id];
        if(typeof id !== 'string' || !id) return;
        var it = D.itemById(id);
        if(!it || it.slot !== sl.id) return;
        if(!ownsPresetItem(id)){ out.skippedFurniture.push(it.name); return; }
        layout[sl.id] = id;
      });
      out.layout = layout;
    }

    if(mode === 'all'){
      var pid = (typeof room.partner === 'string' && room.partner) ? room.partner : null;
      out.partner = (pid && game().dollById(pid) && presetDollCount(pid) > 0) ? pid : null;
      if(FX && Array.isArray(room.effectSlots)){
        var want = fxEnsure(room.effectSlots, fxSlots().length);
        out.effectSlots = FX.sanitize(want, ownsPresetItem);
        want.forEach(function(id){
          var fit = id && D.itemById(id);
          if(fit && !ownsPresetItem(id) && out.skippedFurniture.indexOf(fit.name) < 0) out.skippedFurniture.push(fit.name);
        });
      }
    }

    if(mode === 'dolls' || mode === 'all'){
      var srcP = (room.plush && typeof room.plush === 'object' && !Array.isArray(room.plush)) ? room.plush : {};
      var used = {}, nextPlush = {};
      DISPLAYS.forEach(function(d){
        var arr = Array.isArray(srcP[d.id]) ? srcP[d.id] : [];
        var cap = capacityIn(layout, d.id);
        var clean = [];
        arr.forEach(function(id){
          if(typeof id !== 'string' || !id) return;
          var doll = game().dollById(id);
          if(!doll){ out.skippedDolls.push(id); return; }
          var have = presetDollCount(id);
          var u = used[id] || 0;
          if(u >= have){ out.skippedDolls.push(doll.name); return; }   /* 미보유 · 보유 수를 넘는 중복 */
          used[id] = u + 1;
          clean.push(id);
        });
        if(clean.length > cap){
          clean.slice(cap).forEach(function(id){
            out.cut.push({ shelf:d.label, id:id, name:(game().dollById(id) || {}).name || id });
          });
          clean = clean.slice(0, cap);
        }
        nextPlush[d.id] = clean;
      });
      out.plush = nextPlush;
    } else {
      var keep = {};
      DISPLAYS.forEach(function(d){
        var arr0 = (S.plush[d.id] || []).slice();
        var cap0 = capacityIn(layout, d.id);
        if(arr0.length > cap0){
          for(var ci = cap0; ci < arr0.length; ci++){
            var cid = arr0[ci];
            if(!cid) continue;
            out.cut.push({ shelf:d.label, id:cid, name:(game().dollById(cid) || {}).name || cid });
          }
        }
        keep[d.id] = arr0.slice(0, cap0);
      });
      out.plush = keep;
    }
    return out;
  }
  /* 계획을 실제 상태에 반영하고 저장한다 — 확인을 통과한 뒤에만 부른다 */
  function applyPlan(plan){
    if(!plan || !plan.ok) return false;
    if(plan.mode !== 'dolls') S.layout = plan.layout;
    if(plan.mode === 'all') S.partner = plan.partner;
    if(plan.mode === 'all' && plan.effectSlots) S.effectSlots = plan.effectSlots.slice();
    if(plan.mode === 'room'){
      DISPLAYS.forEach(function(d){
        var cap = capacityIn(S.layout, d.id);
        var arr = (plan.plush[d.id] || []).slice();
        if(arr.length > cap) arr = arr.slice(0, cap);
        while(arr.length < cap) arr.push(null);
        if(cap === 0 && !arr.length) delete S.plush[d.id];
        else S.plush[d.id] = arr;
      });
    } else {
      var next = {};
      DISPLAYS.forEach(function(d){
        var cap = capacityIn(S.layout, d.id);
        var arr = (plan.plush[d.id] || []).slice();
        if(arr.length > cap) arr = arr.slice(0, cap);
        while(arr.length < cap) arr.push(null);
        if(cap === 0 && !arr.length) return;
        next[d.id] = arr;
      });
      S.plush = next;
    }
    if(S.partner && !game().dollById(S.partner)) S.partner = null;
    save();
    var name = currentScreen();
    if(name === 'myroom'){ resetPreview(); renderMain(); }
    else if(name === 'myroom-interior'){ resetPreview(); renderInterior(); }
    else if(name === 'myroom-plush'){ resetPreview(); renderPlush(); }
    return true;
  }
  /* part: 'all' 전체 · 'room' 가구만 · 'dolls' 진열 인형만
     opts.confirmed 가 참일 때만 칸이 모자라 빠지는 인형이 있는 적용을 허용한다 */
  function applySet(room, part, opts){
    var plan = planSet(room, part);
    if(!plan.ok) return false;
    if(plan.cut.length && !(opts && opts.confirmed)) return false;
    return applyPlan(plan);
  }
  /* 칸 부족 경고 문구 — 빠지는 인형 개수와 이름을 알린다 */
  function cutMessage(plan){
    var n = plan.cut.length;
    var counts = {}, order = [];
    plan.cut.forEach(function(c){
      var nm = c.name || c.id;
      if(!counts[nm]){ counts[nm] = 0; order.push(nm); }
      counts[nm]++;
    });
    var list = order.map(function(nm){ return counts[nm] > 1 ? nm + ' ×' + counts[nm] : nm; }).join(', ');
    var head = plan.mode === 'room'
      ? presetText('가구를 바꾸면 진열장 칸이 좁아져 인형 {0}마리가 진열에서 빠져요.', [n])
      : presetText('진열장 칸이 모자라 인형 {0}마리가 진열에서 빠져요.', [n]);
    return head + '\n' + presetText('빠지는 인형: {0}', [list]) + '\n\n' + presetText('적용할까요?', []);
  }
  /* 장신구 주인 — 존재 + 실제 보유 확인, 같은 인형에는 1개만(equip 규칙과 일치) */
  function applyGearFromSet(set){
    if(!window.MineGear) return;
    var items = window.MineGear.list();
    var byUid = {};
    items.forEach(function(it){ byUid[it.uid] = it; });
    var assigned = {}, usedOwner = {};
    var gear = (set && Array.isArray(set.gear)) ? set.gear : [];
    gear.forEach(function(g){
      if(!Array.isArray(g)) return;
      var uid = g[0], owner = g[1];
      if(!Number.isSafeInteger(uid) || typeof owner !== 'string' || !owner) return;
      if(!byUid[uid] || assigned[uid] !== undefined) return;
      if(!game().dollById(owner) || presetDollCount(owner) <= 0) return;
      if(usedOwner[owner]) return;              /* 한 인형에 장신구 1개만 */
      assigned[uid] = owner;
      usedOwner[owner] = uid;
    });
    items.forEach(function(it){ it.owner = assigned[it.uid] || null; });
    window.MineLink.save();
  }

  /* 프리셋 저장/적용 — 광산 모듈이 있을 때만 */
  function presetSets(){
    try{
      var m = window.MineLink && window.MineLink.mine();
      return (m && Array.isArray(m.sets)) ? m.sets : null;
    }catch(e){ return null; }
  }
  function presetSave(n){
    var sets = presetSets();
    if(!sets) return false;
    sets[n] = {
      room: captureSet(),
      gear: (window.MineGear ? window.MineGear.list() : [])
        .filter(function(it){ return it.owner; })
        .map(function(it){ return [it.uid, it.owner]; })
    };
    window.MineLink.save();
    return true;
  }
  /* 반환 { ok, reason:'empty'|'cancel', plan } — 빈 세트와 사용자가 취소한 경우를 구분한다 */
  function presetApply(n, part){
    var sets = presetSets();
    if(!sets || !sets[n] || !sets[n].room) return { ok:false, reason:'empty' };
    var set = sets[n];
    var plan = planSet(set.room, part);
    if(!plan.ok) return { ok:false, reason:'empty' };
    if(plan.cut.length){
      var ok = false;
      try { ok = window.confirm(cutMessage(plan)); } catch(e){ ok = false; }
      if(!ok) return { ok:false, reason:'cancel', plan:plan };
    }
    if(!applyPlan(plan)) return { ok:false, reason:'empty' };
    if(part !== 'room' && window.MineGear) applyGearFromSet(set);
    return { ok:true, plan:plan };
  }

  window.MyRoom = {
    state: S,
    captureSet: captureSet,
    applySet: applySet,
    presetApply: presetApply,
    planSet: planSet,
    normalizeIntro: normalizeIntro,
    setIntro: function(text){
      var next = normalizeIntro(text);
      if(!Store.set(KEY, Object.assign({},S,{intro:next}))) return false;
      S.intro = next;
      return true;
    },
    ui: UI,
    syncCoins: syncCoins,
    render: function(name){ onScreen(name); },
    reloadFromStore: reloadFromStore,
    renderPublicRoom: renderPublicRoom,
    absorbOwned: absorbOwned,
    partnerSet: setPartner,
    partnerClear: clearPartner,
    partnerState: function(){ return { id:S.partner, choosing:!!UI.partnerChoosing, pick:UI.partnerPick }; },
    /* 테스트용 — 낮/밤을 바로 바꿔 이펙트를 확인한다 ( 낮 = light 테마 ) */
    fxMode: function(mode){
      if(mode && game().setTheme) game().setTheme(mode === 'day' || mode === 'light' ? 'light' : 'dark');
      return isNight() ? 'night' : 'day';
    },
    specialItems: function(){ return D.specialItems ? D.specialItems() : []; },
    /* ✨ 가구 효과 — 테스트·다른 모듈이 합산 결과를 읽을 수 있게 */
    fx: {
      slots: function(){ return fxSlots().slice(); },
      totals: function(){ return FX ? FX.totals(fxSlots()) : { list: [], daily: {}, dailyList: [] }; },
      owns: function(id){ return ownsFx(id); },
      render: renderEffects
    },
    _renderStage: renderStage
  };
})();
