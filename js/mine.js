/* =========================================================
   mine.js — ⛏️ 새싹 광산 화면 (지하 6지역 · 7×8 블록 보드)
   · 재화: 몽글솜·실타래·자투리 원단·일반 원석·무지개 원석·코인 (MineLink)
   · 장신구: MineGear (공방 장신구 탭과 같은 저장소)
   · 진행 중 탐험은 이 기기(localStorage)에만 체크포인트한다.
   ========================================================= */
(function(){
  'use strict';

  var D = window.MineData;
  var $ = function(id){ return document.getElementById(id); };
  /* 시작 에너지 — 첫 판은 장신구 없이 15~20m에서 아쉽게 끝나고, 사파이어 목걸이로 기록을 넓혀 간다 */
  var START_ENERGY = 30;
  /* 쉼터 간격(m)과 강화별 상한 — 1회성·비중첩 강화 3종(폭발 전문가·황금 손길·행운의 부적)만 1회, 나머지는 무제한 */
  var CAMP_STEP = 50;
  var BOOST_CAPS = [Infinity, Infinity, Infinity, 1, Infinity, Infinity, 1, 1, Infinity];
  var FALLBACK_BOOST = -1;   /* 남은 강화가 3종 미만일 때 함께 내주는 보양식(에너지 +5) */
  var FALLBACK_HEAL = 5;
  function game(){ return window.ClawTown && window.ClawTown.game; }
  function Link(){ return window.MineLink; }
  function Gear(){ return window.MineGear; }
  /* 🗺️ 광산 스테이지 데이터 · 규칙 모듈 (js/mine-stages-data.js). 없으면 기존 무한모드만 동작한다. */
  function Stages(){ return window.ClawMineStages || null; }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){
    return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]; }); }
  function sfx(n){ try{ if(game() && game().sfx) game().sfx(n); }catch(e){} }
  function toast(m){ try{ if(game() && game().toast) game().toast(m); }catch(e){} }
  /* 원석 그림 — 별빛 보석(💎)과 헷갈리지 않게 광산에서는 이 그림을 쓴다 */
  var ORE = '<img class="mn-ore" src="assets/mine/tiles/t03.webp" alt="">';
  function fmt(n){ return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  /* ---------------- ✨ 가구 효과(광산) ----------------
     마이룸 '가구 효과' 슬롯에 장착한 가구의 광산 효과 31~34 를 합산해 읽는다.
     · 31 광산 시작 에너지(int, 상한 15) · 32 광산 원석 추가(%) · 33 무지개 원석 확률(%) · 34 광산 유물 확률(%)
     · 장착한 가구가 없거나 마이룸을 아직 못 읽으면 모두 0 → 기존 동작과 같다.
     · 탐험을 시작할 때(begin) 값을 S.furn 에 스냅샷으로 담아 두고 그 판 내내 그 값을 쓴다. */
  function blankFurn(){ return { start:0, ore:0, rainbow:0, relic:0 }; }
  function furnFx(){
    var out = blankFurn();
    try{
      var c = (window.FurnitureFX && window.FurnitureFX.current) ? window.FurnitureFX.current() : null;
      if(!c) return out;
      out.start = Math.min(15, Math.max(0, Math.round(c.value('31') || 0)));
      out.ore = c.prob('32');
      out.rainbow = c.prob('33');
      out.relic = c.prob('34');
    }catch(e){}
    return out;
  }
  function cleanFurn(f){
    if(!f || typeof f !== 'object') return blankFurn();
    function n(v, max){ v = Number(v); return isFinite(v) && v > 0 ? Math.min(max, v) : 0; }
    return { start:Math.round(n(f.start, 15)), ore:n(f.ore, 100), rainbow:n(f.rainbow, 100), relic:n(f.relic, 100) };
  }

  /* ---------------- 손맛 — 타격음·진동·흔들림·파편·플로팅 텍스트 ---------------- */
  var FX = { reduce:false };
  try{ FX.reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }catch(e){}
  /* 칸 종류(0~21)별 타격음과 진동 길이(ms) */
  var DIG_SFX = { 0:'digDirt', 1:'digStone', 2:'digRock', 3:'digGem', 4:'digHeal', 5:'digBomb',
    7:'digChest', 8:'digHeal', 9:'digRainbow', 10:'digDirt', 11:'digStone', 12:'digRock',
    13:'digBoost', 14:'digRelic', 15:'digHeal', 16:'digBoost', 17:'digRock', 18:'digRock',
    19:'digBoost', 20:'digChest', 21:'digDirt' };
  var DIG_BUZZ = { 0:10, 1:18, 2:19, 3:28, 4:12, 5:32, 7:22, 8:14, 9:34, 10:10, 11:16, 12:26, 13:20, 14:32, 15:16, 16:20,
    17:24, 18:26, 19:16, 20:26, 21:12 };
  function buzz(p){ try{ if(FX.reduce) return; if(window.ClawVibration) window.ClawVibration.vibrate(p); }catch(e){} }
  function shake(kind){
    if(FX.reduce) return;
    var wrap = document.querySelector('#screen-mine .mn-board-wrap');
    if(!wrap) return;
    var cls = kind === 'strong' ? 'mn-shake-strong' : kind === 'mid' ? 'mn-shake-mid' : 'mn-shake-soft';
    wrap.classList.remove('mn-shake-soft', 'mn-shake-mid', 'mn-shake-strong');
    void wrap.offsetWidth;
    wrap.classList.add(cls);
    setTimeout(function(){ wrap.classList.remove(cls); }, 320);
  }
  function cellAt(i, j){
    var b = $('mnBoard');
    return b ? b.querySelector('.mn-cell[data-i="' + i + '"][data-j="' + j + '"]') : null;
  }
  /* 오버레이(#mnFx)는 보드 바깥에 있어 draw()가 판을 갈아도 끊기지 않는다 */
  function fxPoint(cell){
    var fx = $('mnFx');
    if(!fx || !cell) return null;
    var f = fx.getBoundingClientRect(), r = cell.getBoundingClientRect();
    if(!r.width && !r.height) return null;
    return { fx:fx, x:r.left - f.left + r.width / 2, y:r.top - f.top + r.height / 2, size:r.width };
  }
  function floatText(pt, text, cls, lane){
    if(!pt || !text) return;
    var el = document.createElement('span');
    el.className = 'mn-float' + (cls ? ' ' + cls : '');
    el.textContent = text;
    el.style.left = pt.x + 'px';
    el.style.top = (pt.y - 12 - (lane || 0) * 24) + 'px';
    el.style.animationDelay = ((lane || 0) * 70) + 'ms';
    pt.fx.appendChild(el);
    setTimeout(function(){ if(el.parentNode) el.parentNode.removeChild(el); }, 1400);
  }
  function sparks(pt, color, n){
    if(!pt || FX.reduce) return;
    var fx = pt.fx;
    if(fx.childElementCount > 44) return;   /* 연타해도 DOM이 쌓이지 않게 */
    for(var i = 0; i < n; i++){
      var s = document.createElement('i');
      var ang = (Math.PI * 2 * i) / n + Math.random() * 0.7;
      var dist = pt.size * (0.34 + Math.random() * 0.6);
      var size = 3 + Math.random() * 3.4;
      s.className = 'mn-spark';
      s.style.left = pt.x + 'px';
      s.style.top = pt.y + 'px';
      s.style.width = size + 'px';
      s.style.height = size + 'px';
      s.style.background = color || '#fff3cf';
      s.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
      s.style.setProperty('--dy', (Math.sin(ang) * dist - pt.size * 0.18).toFixed(1) + 'px');
      fx.appendChild(s);
      (function(node){ setTimeout(function(){ if(node.parentNode) node.parentNode.removeChild(node); }, 780); })(s);
    }
  }
  function hitCell(i, j){
    var c = cellAt(i, j);
    if(!c || FX.reduce) return;
    c.classList.remove('hit');
    void c.offsetWidth;
    c.classList.add('hit');
    setTimeout(function(){ c.classList.remove('hit'); }, 340);
  }
  /* 한 칸 캔 직후의 피드백 — 소리는 항상, 그림은 info.silent 일 때 생략 */
  function hitFx(info){
    if(!info) return;
    var t = info.t;
    if(t === 6 && !info.blast){                 /* 이미 캔 빈칸으로 이동 */
      sfx('tap');
      return;
    }
    var kind = info.blast ? 'strong'
      : (t === 2 || t === 5 || t === 9 || t === 12 || t === 14 || t === 18 || t === 20) ? 'strong'
        : (t === 1 || t === 3 || t === 7 || t === 11 || t === 17 || t === 19) ? 'mid' : 'soft';
    sfx(info.blast ? 'digBomb' : (DIG_SFX[t] || 'digDirt'));
    buzz(info.blast ? 32 : (DIG_BUZZ[t] || 12));
    if(info.silent) return;                     /* 정산 팝업이 덮는 순간엔 소리만 */
    shake(kind);
    hitCell(info.i, info.j);
    var pt = fxPoint(cellAt(info.i, info.j));
    if(!pt) return;
    sparks(pt, (D.TILES[t] && D.TILES[t].color) || '#c68660', kind === 'strong' ? 9 : kind === 'mid' ? 7 : 5);
    var lane = 0;
    if(info.gain > 0) floatText(pt, '+' + '⚡' + info.gain, 'gain', lane++);
    if(info.cost > 0) floatText(pt, '-' + '⚡' + info.cost, 'cost', lane++);
    if(info.loot > 0) floatText(pt, '+' + info.loot, 'gem ore', lane++);
    if(info.rare > 0) floatText(pt, '+' + '🌈' + info.rare, 'rare', lane++);
    if(info.relic > 0) floatText(pt, '+' + '🏺' + info.relic, 'relic', lane++);
  }

  /* ---------------- 상태 ---------------- */
  var S = {
    /* 🗺️ 모드 — 'endless'(기본·기존 무한모드) · 'normal'(탐험) · 'abyss'(심연). stage* 는 스테이지 판일 때만 채워진다. */
    mode:'endless', stageId:null, stageZone:null, stageDef:null, revived:false, rescue:false, reviving:false, stageOutcome:null,
    seed:0, x:3, y:0, energy: START_ENERGY, cap: START_ENERGY, deep:0, loot:0, steps:0,
    grid:new Map(), trail:{}, discount:new Set(), discCut:new Map(), perks:new Array(9).fill(0), gate:CAMP_STEP, limit:18,
    charge:new Array(12).fill(0), rare:0, relic:0, shield:0, lives:0, used:false, armed:false,
    over:true, settling:false, waiting:false, practice:false,
    active:[], team:[], bonus:[], historyList:[], currentRun:'', record:0,
    furn:blankFurn(),
    milestonePaid:false, fresh:true, summary:null,
    scoreSession:'',
    /* 🎫 P3 — 서버 스테이지 세션 토큰(start_mine_stage_run 응답) · 시작 시각(20초 제출 가드용) */
    stageSession:'', stageStartedAt:0,
    grade:'normal', jumpFree:false, colGemFree:false, backBonus:0,
    pCut:{}, keys:0, web:false, lavaTurn:0
  };
  var U = { party:[], filter:'all', search:'', ready:false,
    view:null, hubTab:null, hubZones:null, continueTarget:null, sumNext:null, hubTopZone:0, popStage:null,
    stagePending:false, endlessPending:false };
  var BAG = null;
  function bag(){ if(!BAG) BAG = Link().read(); return BAG; }
  function refreshBag(){ BAG = null; }

  function runKey(){
    var acc = window.ClawCloud && window.ClawCloud.account;
    return 'claw.mine.run.v7:' + (acc ? acc.id : 'guest');
  }

  /* ---------------- 마지막 탐험대 기억 ----------------
     U.party(최대 3마리)를 프로필·클라우드(game.mine.party)와 이 기기(localStorage)에 함께 저장한다.
     탐험대를 바꿀 때마다·탐험을 시작할 때 저장하고, 편성 창을 열거나 새로고침하면 되살린다. */
  function partyKey(){
    var acc = window.ClawCloud && window.ClawCloud.account;
    return 'claw.mine.party.v1:' + (acc ? acc.id : 'guest');
  }
  function cleanPartyIds(ids){
    var out = [];
    (Array.isArray(ids) ? ids : []).forEach(function(id){
      if(typeof id === 'string' && id && out.indexOf(id) < 0 && out.length < 3) out.push(id);
    });
    return out;
  }
  function saveParty(){
    var party = cleanPartyIds(U.party);
    try{
      var ls = null;
      try{ ls = JSON.parse(localStorage.getItem(partyKey()) || 'null'); }catch(e){ ls = null; }
      var lsSame = Array.isArray(ls) && ls.length === party.length && ls.every(function(id, i){ return id === party[i]; });
      if(!lsSame) localStorage.setItem(partyKey(), JSON.stringify(party));
    }catch(e){}
    try{
      var m = Link().mine();
      if(!m) return;
      var same = Array.isArray(m.party) && m.party.length === party.length &&
        m.party.every(function(id, i){ return id === party[i]; });
      if(same) return;
      m.party = party.slice();
      if(Link().save) Link().save();      /* 프로필 저장 + 클라우드 세이브 예약 */
      refreshBag();
    }catch(e){}
  }
  function savedPartyIds(){
    var b = bag();
    if(b && Array.isArray(b.party) && b.party.length) return b.party.slice();
    try{
      var ls = JSON.parse(localStorage.getItem(partyKey()) || 'null');
      if(Array.isArray(ls)) return ls.slice();
    }catch(e){}
    return [];
  }
  /* 지금 고를 수 있는 인형(보유 + 필요할 때 체험 인형)만 남기고, 같은 재능은 앞에 고른 한 마리만 유지 */
  function sanitizeParty(ids){
    var valid = {};
    available().forEach(function(d){ valid[d.id] = d.talent; });
    var out = [], used = {};
    cleanPartyIds(ids).forEach(function(id){
      if(!Object.prototype.hasOwnProperty.call(valid, id)) return;
      var k = valid[id];
      if(used[k]) return;
      used[k] = true;
      out.push(id);
    });
    return out;
  }
  /* 저장해 둔 마지막 탐험대를 되살린다 — 유효한 인형이 없으면 false */
  function restoreParty(){
    var saved = savedPartyIds();
    if(!saved.length) return false;
    var clean = sanitizeParty(saved);
    if(!clean.length) return false;
    U.party = clean;
    saveParty();       /* 빠진 인형·중복 재능을 정리한 결과를 다시 저장 */
    return true;
  }

  /* ---------------- 인형 · 재능 ---------------- */
  function talentOf(id){ return D.talentOf(id); }
  /* ✨ 각성 — 재능 k 를 가진 탐험대 인형의 각성 단계(0~3)와 그 단계의 재능 수치 */
  function awLevelOf(k){
    var idx = S.team.indexOf(k);
    var id = idx >= 0 ? S.active[idx] : '';
    if(!id || !window.DollAwaken) return 0;
    return window.DollAwaken.levelOf(id);
  }
  /* 재능 k 를 가진 탐험대 인형의 성급(1~4) — 등급별 재능 보정에 쓴다 */
  function starOf(k){
    var idx = S.team.indexOf(k);
    var id = idx >= 0 ? S.active[idx] : '';
    return id ? (dollStars(id) || 1) : 1;
  }
  function TP(k){ return D.talentParams ? D.talentParams(k, awLevelOf(k), starOf(k)) : {}; }
  function statOf(k, lvl, stars){
    if(lvl === undefined) lvl = awLevelOf(k);
    if(stars === undefined) stars = starOf(k);
    return D.statText ? D.statText(k, lvl, stars) : '';
  }
  /* 재능 버튼·카드에 붙는 각성 배지 */
  function awBadge(lvl, cls){
    if(!lvl) return '';
    return '<span class="aw-badge lv' + lvl + (cls ? ' ' + cls : '') + '">★' + lvl + '각</span>';
  }
  /* 카드용 — 인형 id 로 단계를 읽는다 */
  function awOf(id){
    return (id && window.DollAwaken) ? window.DollAwaken.levelOf(id) : 0;
  }
  function dollName(id){
    var d = game() && game().dollById ? game().dollById(id) : null;
    return d ? d.name : id;
  }
  function dollStars(id){
    var d = game() && game().dollById ? game().dollById(id) : null;
    return d ? (d.stars || 0) : 0;
  }
  function ownedMap(){
    var got = (game() && game().state && game().state.got) || {};
    return got;
  }
  /* 고를 수 있는 인형 — 보유 인형 먼저, 재능 3종이 안 되면 체험 인형으로 채운다 */
  function available(){
    var got = ownedMap();
    var list = [], seen = {};
    Object.keys(got).forEach(function(id){
      /* 기념 인형(우편 전용)은 광산 재능·탐험대 대상이 아니다 */
      var def = game() && game().dollById ? game().dollById(id) : null;
      if(def && def.commemorative) return;
      if(got[id] > 0 && !seen[id]){
        seen[id] = true;
        list.push({ id:id, name:dollName(id), stars:dollStars(id), talent:talentOf(id), owned:true });
      }
    });
    list.sort(function(a, b){ return (b.stars - a.stars) || a.name.localeCompare(b.name, 'ko'); });
    var talents = {};
    list.forEach(function(d){ talents[d.talent] = true; });
    if(Object.keys(talents).length < 3){
      var ids = Object.keys(D.TALENT_OF);
      ids.forEach(function(id){
        if(Object.keys(talents).length >= 3 || seen[id]) return;
        var t = talentOf(id);
        if(talents[t]) return;
        talents[t] = true;
        seen[id] = true;
        list.push({ id:id, name:dollName(id), stars:dollStars(id), talent:t, owned:false });
      });
    }
    return list;
  }
  function autoParty(){
    var list = available(), picked = [], used = {};
    var got = ownedMap();
    for(var i = 0; i < list.length && picked.length < 3; i++){
      var d = list[i];
      if(used[d.talent]) continue;
      /* 체험 인형보다 실제 보유 인형을 먼저 */
      if(!d.owned && picked.length + (list.length - i) > 3 && !got[d.id]) {
        /* 뒤에 보유 인형이 남아 있으면 건너뛴다 */
        var later = list.slice(i + 1).some(function(x){ return x.owned && !used[x.talent]; });
        if(later) continue;
      }
      used[d.talent] = true;
      picked.push(d.id);
    }
    /* 재능이 모자라면 남은 인형으로 채운다 */
    for(var j = 0; j < list.length && picked.length < 3; j++){
      if(picked.indexOf(list[j].id) < 0) picked.push(list[j].id);
    }
    return picked;
  }
  function equipped(dollId){
    var items = bag().items || [];
    for(var i = 0; i < items.length; i++) if(items[i].owner === dollId) return items[i];
    return null;
  }
  /* ---------------- 장신구 합산 · 중복 착용 감쇠 ----------------
     탐험대 공용 효과 장신구(사파이어 목걸이 6 · 다이아몬드 반지 8 · 월장석 펜던트 9 ·
     가넷 귀걸이 10 · 토파즈 브로치 11)를 여러 인형이 같이 착용하면,
     같은 종류 안에서 효과가 큰 순서대로 100% · 60% · 40%만 적용한다.
     · 서로 다른 종류는 각각 100% · 기본 수치(시작 에너지 30, 버섯 회복 6)는 감쇠 없음
     · 에너지(6)·회복(9) 보너스는 감쇠 합산 뒤 한 번만 반올림, 확률(8)·경험치(10)·점수(11)는 소수를 그대로 둔다
     · 자수정 팔찌(7)는 착용자 재능별 개별 처리(begin 에서 S.bonus[7] 을 따로 채움) · 생활 장신구(0~5)는 감쇠 없음 */
  var ACC_DECAY = [1, 0.6, 0.4];
  var ACC_SHARED = [6, 8, 9, 10, 11];
  function sum(ids){
    var totals = new Array(12).fill(0), seen = {}, groups = {};
    ids.forEach(function(id){
      if(seen[id]) return;
      seen[id] = true;
      var a = equipped(id);
      if(!a || !D.ACC[a.t]) return;
      var v = D.ACC[a.t].scales[a.lv] || 0;
      if(ACC_SHARED.indexOf(a.t) >= 0) (groups[a.t] = groups[a.t] || []).push(v);
      else totals[a.t] += v;
    });
    ACC_SHARED.forEach(function(t){
      var vals = groups[t] || [];
      vals.sort(function(a, b){ return b - a; });
      var s = 0;
      for(var i = 0; i < vals.length; i++) s += vals[i] * (ACC_DECAY[i] || 0);
      totals[t] = (t === 8 || t === 10 || t === 11) ? Math.round(s * 100) / 100 : Math.round(s);
    });
    return totals;
  }
  /* 소수 확률(다이아몬드 반지)을 짧게 표시 — 43.4 / 25 */
  function fmtBonus(n){ return String(Math.round(n * 100) / 100); }
  function talentIcon(k){ return D.TALENTS[k] ? D.TALENTS[k].icon : ''; }
  /* ---------------- 장신구 표시 ----------------
     탐험대 인형이 낀 장신구를 이름·강화·효과까지 짧게 보여 준다.
     · 탐험용(kind 'mine')은 초록, 생활용(kind 'life')은 분홍으로 구분.
     · 긴 목록용으로 🔍 태그(짧은 효과)도 같이 제공한다. */
  var ACC_BADGE = ['알바', '정원', '판매가', '2배', '교환', '환급', '시작', '충전', '원석', '버섯', '경험치', '점수'];
  /* 좁은 카드·슬롯용 짧은 이름 (긴 목록인 안내 모달에서는 전체 이름) */
  var ACC_SHORT = ['루비', '에메랄드', '황수정', '진주', '오팔', '분홍수정', '사파이어', '자수정', '다이아몬드', '월장석', '가넷', '토파즈'];
  /* 영어 모드인지 — 장신구 단위('칸')처럼 숫자 뒤에 붙는 말을 옮길 때 쓴다 */
  function isEn(){
    try{ return !!(window.I18n && I18n.getLang && I18n.getLang() === 'en'); }catch(e){ return false; }
  }
  function accOf(id){
    var a = equipped(id);
    if(!a || !D.ACC[a.t]) return null;
    var def = D.ACC[a.t];
    var lv = Math.max(0, Math.min(5, a.lv | 0));
    var minus = /[−-]\s*$/.test(def.label);            /* '본인 충전 −' 처럼 부호가 붙은 라벨 */
    return {
      t:a.t, def:def, lv:lv, mine:def.kind === 'mine',
      unit:(def.unit === '칸' && isEn()) ? ' tiles' : (def.unit || ''), value:def.scales[lv],
      label:minus ? def.label.replace(/\s*[−-]\s*$/, '') : def.label,
      sign:minus ? '−' : '+',
      badge:ACC_BADGE[a.t] || def.label
    };
  }
  /* 카드·슬롯·안내 — 💍 이름+강화 · 효과 (short 면 좁은 카드용 짧은 이름·효과) */
  function accTag(id, cls, short, noDot){
    var a = accOf(id);
    if(!a) return '';
    var name = short ? (ACC_SHORT[a.t] || a.def.name) : a.def.name;
    var label = short ? a.badge : a.label;
    return '<span class="mn-acc ' + (a.mine ? 'mine' : 'life') + (cls ? ' ' + cls : '') + '">' +
      '<i aria-hidden="true">💍</i><b>' + esc(name) + '</b><u>+' + a.lv + '</u>' +
      (noDot ? '' : '<span class="mn-acc-dot" aria-hidden="true">·</span>') +
      '<span class="mn-acc-fx"><em>' + esc(label) + '</em><i>' + a.sign + a.value + esc(a.unit) + '</i></span></span>';
  }
  /* 재능 버튼용 짧은 배지 — 💍 시작+5 */
  function accBadge(id){
    var a = accOf(id);
    if(!a) return '';
    return '<span class="mn-acc-badge ' + (a.mine ? 'mine' : 'life') + '" title="' +
      esc(a.def.name) + ' +' + a.lv + ' · ' + esc(a.label) + ' ' + a.sign + a.value + esc(a.unit) + '">' +
      '<i aria-hidden="true">💍</i><em>' + esc(a.badge) + '</em><b>' + a.sign + a.value + esc(a.unit) + '</b></span>';
  }
  function portrait(id, cls){
    return '<img class="' + (cls || 'mn-face') + '" src="assets/dolls/' + esc(id) + '.png" alt="" draggable="false" decoding="async">';
  }

  /* ---------------- 재능 컷인 — 풀스크린 삐까뻔쩍 연출 + 원탭 타이밍 바 ----------------
     · 액티브: 화면을 꽉 채우는 풀스크린 컷인이 뜨고, 아래 타이밍 바가 움직인다.
       한 번 탭한 위치로 일반 / 성공 / 대성공이 갈리고, 그 판정이 실제 효과에 반영된다.
       탭하지 않으면 2.6초 뒤 자동으로 일반 처리.
     · 패시브: 같은 풀스크린 스타일로 자동 재생(탭하면 바로 스킵), 판정 바는 없다.
     · 재능 12종마다 배경 그라데이션·스피드라인·빛줄기·파티클 종류와 색이 다르다.
     · 겹쳐 눌러도 하나만 뜨고, 화면을 떠나면 효과 없이 걷힌다. */
  var CUT = { el:null, timer:0, auto:0, raf:0, apply:null, bar:null, done:false };
  var CUT_MS = 640;            /* 판정 뒤 결과를 보여 주는 시간 */
  var CUT_PASSIVE_MS = 1500;   /* 패시브 자동 재생 길이 */
  var CUT_AUTO_MS = 2600;      /* 탭이 없을 때 자동 일반까지 */
  var CUT_SWEEP_MS = 950;      /* 타이밍 바가 한쪽 끝까지 가는 시간 */
  /* 판정 구간 — 0(왼쪽)~1(오른쪽) */
  var BAR_GREAT = 0.09;        /* 가운데 ± → 대성공 */
  var BAR_GOOD = 0.23;         /* 가운데 ± → 성공 */
  var CUT_COL = [
    [255, 106, 61], [61, 218, 151], [247, 201, 72], [255, 119, 169], [51, 214, 230], [143, 124, 245],
    [240, 145, 58], [90, 169, 247], [107, 139, 255], [255, 176, 58], [47, 201, 166], [185, 140, 255]
  ];
  var CUT_COL2 = [
    [255, 209, 102], [216, 255, 233], [255, 243, 196], [255, 214, 230], [214, 251, 255], [228, 220, 255],
    [255, 226, 194], [219, 234, 255], [224, 232, 255], [255, 240, 207], [214, 255, 246], [240, 228, 255]
  ];
  /* 재능별 짧은 한마디 — 컷인 배너에 이름과 함께 뜬다 */
  var CUT_LINE = ['전부 부숴 버려!', '기운을 채워 줄게', '오늘은 운이 좋아', '아직 끝이 아니야!',
    '어디든 한 걸음에', '잠깐, 돌아가자', '아직 쓰러지지 않아', '내가 지켜 줄게',
    '길은 이미 보인다', '냄새가 나는데?', '다 보석이 된다!', '별이 말해 줬어'];
  /* 파티클 개수 — 재능마다 조금씩 다르게 */
  var CUT_PARTS = [30, 20, 24, 22, 26, 24, 26, 22, 24, 26, 24, 30];
  /* 고퀄 이펙트 프레임 — 테마마다 한 장(가운데가 투명한 액자 그림)을 컷인 전체에 깔아 감싼다 */
  var CUT_FRAME_DIR = 'assets/mine/cutin/';
  var CUT_FRAME = {};          /* src → 미리 받아 둔 Image */
  function cutinFrameSrc(k){
    var theme = (D.AW && D.AW.THEME[k]) || null;
    return (theme && theme.frame) ? CUT_FRAME_DIR + theme.frame : '';
  }
  /* 광산에 들어올 때 네 장을 조용히 미리 받아 둔다 — 컷인 순간에 빈 액자가 뜨지 않게 */
  function cutinPreloadFrames(){
    if(typeof Image !== 'function') return;
    for(var k = 0; k < CUT_COL.length; k++){
      var src = cutinFrameSrc(k);
      if(!src || CUT_FRAME[src]) continue;
      var img = new Image();
      img.decoding = 'async';
      img.src = src;
      CUT_FRAME[src] = img;
    }
  }
  function cutinDropParticles(host, k){
    var spark = (D.AW && D.AW.THEME[k]) ? D.AW.THEME[k].spark : 'star';
    var n = FX.reduce ? 0 : (CUT_PARTS[k] || 24);
    for(var i = 0; i < n; i++){
      var s = document.createElement('i');
      var kind = i % 4 === 0 ? spark : (i % 3 === 0 ? 'dot' : spark);
      s.className = 'mn-cutin-part k-' + kind;
      s.style.setProperty('--x', (6 + Math.random() * 88).toFixed(2) + '%');
      s.style.setProperty('--d', (Math.random() * 0.9).toFixed(2) + 's');
      s.style.setProperty('--dr', (2.6 + Math.random() * 2.2).toFixed(2) + 's');
      s.style.setProperty('--s', (0.35 + Math.random() * 0.9).toFixed(2));
      s.style.setProperty('--r', Math.round(Math.random() * 360) + 'deg');
      host.appendChild(s);
    }
  }
  function cutinClear(){
    if(CUT.timer){ clearTimeout(CUT.timer); CUT.timer = 0; }
    if(CUT.auto){ clearTimeout(CUT.auto); CUT.auto = 0; }
    if(CUT.raf){ cancelAnimationFrame(CUT.raf); CUT.raf = 0; }
    var el = CUT.el;
    CUT.el = null; CUT.apply = null; CUT.bar = null; CUT.done = false;
    if(el && el.parentNode) el.parentNode.removeChild(el);
  }
  /* 화면을 떠날 때 — 컷인만 걷고 효과는 적용하지 않는다 */
  function cutinDrop(){ cutinClear(); S.grade = 'normal'; S.jumpFree = false; S.colGemFree = false; S.backBonus = 0; }
  /* 판정 위치(0~1) → 일반 / 성공 / 대성공 */
  function judgeAt(p){
    var d = Math.abs(p - 0.5);
    if(d <= BAR_GREAT) return 'great';
    if(d <= BAR_GOOD) return 'good';
    return 'normal';
  }
  /* 컷인을 걷고(판정 뒤) 그 순간 효과를 적용한다 */
  function cutinEnd(grade){
    if(!CUT.el) return;
    if(CUT.timer){ clearTimeout(CUT.timer); CUT.timer = 0; }
    if(CUT.auto){ clearTimeout(CUT.auto); CUT.auto = 0; }
    if(CUT.raf){ cancelAnimationFrame(CUT.raf); CUT.raf = 0; }
    var el = CUT.el, apply = CUT.apply;
    CUT.el = null; CUT.apply = null; CUT.bar = null;
    if(el && el.parentNode){
      el.classList.add('out');
      setTimeout(function(){ if(el.parentNode) el.parentNode.removeChild(el); }, 240);
    }
    if(apply){ try{ apply(grade || 'normal'); }catch(e){} }
  }
  /* 타이밍 바 — 움직이는 마커가 가운데 대성공 구간에 있을 때 탭하면 대성공 */
  function startBar(el, k){
    var track = el.querySelector('.mn-cutin-marker');
    var host = el.querySelector('.mn-cutin-bar');
    if(!track || !host) return;
    CUT.bar = { host:host, p:0, t0:performance.now(), stopped:false };
    function tick(now){
      if(!CUT.bar || CUT.bar.stopped) return;
      var t = (now - CUT.bar.t0) / CUT_SWEEP_MS;      /* 한쪽 끝까지 가는 시간 */
      var ph = t % 2;                                  /* 0~1 왕복 */
      var p = ph <= 1 ? ph : 2 - ph;
      CUT.bar.p = p;
      host.style.setProperty('--p', p.toFixed(4));
      CUT.raf = requestAnimationFrame(tick);
    }
    CUT.raf = requestAnimationFrame(tick);
  }
  function barResolve(el, grade){
    if(!CUT.bar || CUT.bar.stopped) return;
    CUT.bar.stopped = true;
    if(CUT.raf){ cancelAnimationFrame(CUT.raf); CUT.raf = 0; }
    if(CUT.auto){ clearTimeout(CUT.auto); CUT.auto = 0; }
    var p = CUT.bar.p;
    el.classList.add('judged', 'grade-' + grade);
    el.style.setProperty('--p', p.toFixed(4));
    var verdict = el.querySelector('.mn-cutin-verdict');
    if(verdict){
      verdict.textContent = grade === 'great' ? '대성공!' : grade === 'good' ? '성공!' : '일반';
      verdict.className = 'mn-cutin-verdict on ' + grade;
    }
    var bar = el.querySelector('.mn-cutin-bar');
    if(bar) bar.classList.add('locked', grade);
    cutinFxShow(el, grade);        /* 성공·대성공이면 효과 표시를 그 자리에서 바꾼다 */
    if(grade === 'great'){
      sfx('timingGreat');
      buzz([12, 26, 12, 26, 40]);
      el.classList.add('great');
      var nm = el.querySelector('.mn-cutin-name b');
      toast('✨ 대성공! ' + (nm ? nm.textContent : ''));
    } else if(grade === 'good'){
      sfx('timingGood');
      buzz(18);
    } else {
      sfx('timingMiss');
      buzz(8);
    }
    if(CUT.timer){ clearTimeout(CUT.timer); CUT.timer = 0; }
    CUT.timer = setTimeout(function(){ cutinEnd(grade); }, grade === 'great' ? CUT_MS + 260 : CUT_MS);
  }
  /* 성공·대성공으로 확정된 순간 — 컷인 가운데 효과 표시를 판정 결과로 갈아 끼운다.
     기본 수치만 보이면 무엇이 얼마나 더 붙었는지 알 수 없어서, 배지 + 실제 효과 + 더 붙은 값으로 나눠 보여 준다. */
  function cutinFxShow(el, grade){
    var host = el.querySelector('.mn-cutin-fx');
    if(!host || !grade || grade === 'normal') return;
    var fx = cutinFx(Number(el.getAttribute('data-k')), grade);
    if(!fx) return;
    host.className = 'mn-cutin-fx on ' + grade;
    host.innerHTML =
      '<span class="mn-cutin-fx-badge">' + esc(fx.badge) + '</span>' +
      '<b class="mn-cutin-fx-main">' + esc(fx.main) + '</b>' +
      (fx.add ? '<span class="mn-cutin-fx-add">' + esc(fx.add) + '</span>' : '');
  }
  /* 재능 k · 지금 각성 단계와 인형 성급의 성공/대성공 효과 — 수치는 mine-data 의 gradeFx 하나로 맞춘다 */
  function cutinFx(k, grade){
    return (D.gradeFx && isFinite(k)) ? D.gradeFx(k, awLevelOf(k), grade, starOf(k)) : null;
  }
  /* 보드 한 줄 뒤에 붙는 판정 꼬리 — ' · 성공 ⚡ +2' 처럼 짧게(일반이면 빈 문자열) */
  function noteFx(k, grade){
    var fx = cutinFx(k, grade);
    if(!fx) return '';
    return ' · ' + fx.tag + (fx.delta ? ' ' + fx.delta : '');
  }
  /* 판정 꼬리를 붙일 때는 본문을 먼저 번역해 둔다 — 문장 뒤에 ' · …' 이 붙으면
     사전의 문장 통째 키가 안 맞아 한국어가 남기 때문 */
  function tr(s){
    try{ return (window.I18n && window.I18n.t) ? window.I18n.t(s) : s; }catch(e){ return s; }
  }
  function cutin(k, dollId, apply, opts){
    opts = opts || {};
    var passive = !!opts.passive;
    if(!dollId && S.active.length) dollId = S.active[0];
    var frame = document.querySelector('#screen-mine .mn-frame');
    if(!frame){ if(apply) apply('normal'); return false; }
    cutinClear();                              /* 겹쳐 눌러도 컷인은 하나만 */
    k = (k >= 0 && k < D.TALENTS.length) ? k : 0;
    var tal = D.TALENTS[k];
    var theme = (D.AW && D.AW.THEME[k]) || { key:'blast', g:['#ff6a3d', '#ff9f43', '#4a0d14'], spark:'fire' };
    var lvl = awLevelOf(k);
    var starLv = dollId ? (dollStars(dollId) || 1) : starOf(k);
    var statNow = D.statText ? D.statText(k, lvl, starLv) : tal.desc;
    var el = document.createElement('div');
    el.className = 'mn-cutin k-' + theme.key + (passive ? ' passive' : '') + ' lv' + lvl;
    el.setAttribute('data-k', k);
    el.setAttribute('data-spark', theme.spark);
    el.setAttribute('aria-hidden', 'true');
    el.style.setProperty('--c1', CUT_COL[k].join(','));
    el.style.setProperty('--c2', CUT_COL2[k].join(','));
    el.style.setProperty('--g1', theme.g[0]);
    el.style.setProperty('--g2', theme.g[1]);
    el.style.setProperty('--g3', theme.g[2]);
    el.style.setProperty('--ice', theme.ice || '#fff');
    el.innerHTML =
      (cutinFrameSrc(k) ? '<img class="mn-cutin-frame" src="' + esc(cutinFrameSrc(k)) + '" alt="" aria-hidden="true" decoding="async" draggable="false">' : '') +
      '<span class="mn-cutin-sky"></span><span class="mn-cutin-rays"></span>' +
      '<span class="mn-cutin-lines"></span><span class="mn-cutin-beam b1"></span>' +
      '<span class="mn-cutin-beam b2"></span><span class="mn-cutin-beam b3"></span>' +
      '<span class="mn-cutin-flash"></span><span class="mn-cutin-burst"></span><span class="mn-cutin-ring"></span>' +
      '<span class="mn-cutin-parts" aria-hidden="true"></span>' +
      '<span class="mn-cutin-tag">' + (passive ? '패시브 발동' : '재능 발동') + '</span>' +
      '<div class="mn-cutin-stage">' +
        '<figure class="mn-cutin-art"><span class="mn-cutin-halo"></span>' +
          '<img src="assets/dolls/' + esc(dollId) + '.png" alt="" draggable="false" decoding="async"></figure>' +
        '<div class="mn-cutin-txt">' +
          '<span class="mn-cutin-name"><b>' + esc(tal.name) + '</b><i>!</i></span>' +
          '<u>' + esc(CUT_LINE[k]) + '</u>' +
          '<em class="mn-cutin-fx"><span class="mn-cutin-fx-base">' + esc(statNow) + '</span></em>' +
          '<span class="mn-cutin-lv">★' + lvl + '각</span>' +
        '</div>' +
      '</div>' +
      (passive ? '' :
        '<div class="mn-cutin-bar" role="button" tabindex="0" aria-label="타이밍 바 · 눌러서 판정">' +
          '<p class="mn-cutin-bar-hint">타이밍에 맞춰 탭!</p>' +
          '<div class="mn-cutin-track">' +
            '<span class="mn-cutin-zone norm"></span><span class="mn-cutin-zone good"></span>' +
            '<span class="mn-cutin-zone great"></span><span class="mn-cutin-zone good r"></span>' +
            '<span class="mn-cutin-marker"></span>' +
          '</div>' +
          '<ul class="mn-cutin-legend"><li class="norm">일반</li><li class="good">성공</li><li class="great">대성공</li></ul>' +
        '</div>') +
      '<span class="mn-cutin-verdict"></span>' +
      (passive ? '<span class="mn-cutin-skip">탭해서 건너뛰기</span>' : '');
    document.body.appendChild(el);
    cutinDropParticles(el.querySelector('.mn-cutin-parts'), k);
    CUT.el = el; CUT.apply = apply || null; CUT.done = false;
    sfx('skillCut', { k:k });
    buzz(passive ? 14 : [10, 22, 8]);
    if(passive){
      el.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); cutinEnd('normal'); });
      CUT.timer = setTimeout(function(){ cutinEnd('normal'); }, CUT_PASSIVE_MS);
      return true;
    }
    startBar(el, k);
    function tap(e){
      if(e){ e.preventDefault(); e.stopPropagation(); }
      if(!CUT.el || CUT.done) return;
      CUT.done = true;
      barResolve(CUT.el, judgeAt(CUT.bar ? CUT.bar.p : 0.5));
    }
    el.addEventListener('click', tap);
    el.addEventListener('keydown', function(e){
      if(e.key === ' ' || e.key === 'Enter') tap(e);
    });
    /* 일정 시간 안에 탭하지 않으면 자동 일반 */
    CUT.auto = setTimeout(function(){
      if(!CUT.el || CUT.done) return;
      CUT.done = true;
      barResolve(CUT.el, 'normal');
    }, CUT_AUTO_MS);
    return true;
  }
  /* 액티브 '성공'의 공통 보너스 — 에너지 2 환급 */
  function goodBonus(grade){
    if(grade !== 'good') return 0;
    var before = S.energy;
    S.energy = Math.min(S.cap, S.energy + 2);
    return S.energy - before;
  }

  /* 패시브 재능 — 한 판에 재능별 처음 실제로 터진 순간에만 컷인 한 번.
     효과는 이미 적용된 뒤라 apply 없이 연출만 얹고, 다른 컷인이 떠 있으면 다음 발동에 양보한다. */
  function passiveCut(k){
    if(!S.active.length || S.over || S.settling || S.waiting) return false;
    if(S.team.indexOf(k) < 0 || S.pCut[k]) return false;
    if(CUT.el) return false;
    if(!document.querySelector('#screen-mine .mn-frame')) return false;   /* 광산 화면 밖이면 건너뛴다 */
    S.pCut[k] = 1;
    return cutin(k, S.active[S.team.indexOf(k)], null, { passive:true });
  }

  /* ---------------- 지형 생성 (시드 고정) ---------------- */
  /* 🗺️ 스테이지 판(탐험·심연)은 지역을 S.stageZone 으로 고정한다 — 50m 를 넘어도 같은 지역의
     기믹·원석 곡선·특수 타일 풀을 그대로 쓴다. 무한모드(기본)는 기존처럼 50m마다 다음 지역. */
  function isStageRun(){ return !!(S.stageDef && S.stageZone != null); }
  function isAbyssRun(){ return !!(S.stageDef && S.stageDef.mode === 'abyss'); }
  function zone(j){ return isStageRun() ? S.stageZone : Math.min(5, Math.floor(j / 50)); }
  function roll(i, j, salt){
    salt = salt || 0;
    var n = S.seed ^ Math.imul(i + 11, 73856093) ^ Math.imul(j + 37, 19349663) ^ Math.imul(salt + 17, 83492791);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  /* 150m부터 100m마다 +1 — 상한 없이 계속 올라간다(깊이 도전의 벽) */
  function depthCost(j){ return Math.max(0, Math.floor((j - 50) / 100)); }
  /* 지역별 특수 타일 풀 — 심층(200m+)은 용암·암석 위주, 별빛 은하굴은 황금 버섯·땅굴 없이 용암이 많다.
     마그마 동굴(4)·별빛 은하굴(5)에는 얼음(11) 1칸을 넣어 흐르는 용암(t18)의 얼음 상호작용이 실제 플레이에서도 나오게 했다. */
  var POOLS = [
    [8, 7, 10, 13, 14, 15, 16],
    [4, 8, 8, 10, 13, 16],
    [11, 11, 3, 9, 8, 13],
    [7, 7, 14, 14, 16, 10],
    [12, 12, 12, 2, 9, 16, 11],
    [12, 12, 12, 12, 2, 9, 11]
  ];
  /* 2지역부터 한 칸이 황금 버섯(최대 에너지 +5)이 될 확률. 뒤로 갈수록 귀하다.
     1지역은 POOLS 로 이미 약 0.93% 나와서 0. 무한모드는 149m 까지만 드물게 나온다. */
  var STAGE_GOLDEN_P = [0, 0.0075, 0.006, 0.0045, 0.003, 0.0015];
  var ENDLESS_GOLDEN_P = [0, 0.004, 0.002, 0, 0, 0];
  /* ---------------- 지역 기믹 4종 (t17~t21) ---------------- */
  var GI = D.GIMMICK || {};
  var GI_ROCK = GI.rock || { maxPerRow:2, probByZone:[0, 0.03, 0.055, 0.055, 0.065, 0.075] };
  var GI_LAVA = GI.lava || { spreadEvery:2, maxPerTurn:2, blockCap:12, maxDangerPerRow:3, rowChanceByZone:[0, 0, 0, 0, 0.10, 0.14] };
  var GI_WEB = GI.web || { rowChanceByZone:[0, 0.12, 0, 0, 0, 0.14] };
  /* 지역별 원석 확률 — mine-data.js 의 ORE_CURVE (값이 없으면 예전 고정값으로 폴백) */
  var ORE_CURVE = D.ORE_CURVE || {
    oreByZone:  [0.13, 0.13, 0.13, 0.13, 0.13, 0.13],
    rainByZone: [0.12, 0.12, 0.12, 0.12, 0.12, 0.12]
  };
  /* 깊이별 추가 원석 확률(안 A) — mine-data.js 의 ORE_EXTRA (값이 없으면 예전처럼 추가 없음) */
  var ORE_EXTRA = D.ORE_EXTRA || [0, 0, 0, 0, 0, 0];
  function isWallLike(t){ return t === 17 || t === 20; }   /* 바위 · 잠긴 상자는 열쇠 없이는 지나갈 수 없는 벽으로 본다 */
  function setTile(i, j, t){
    var r = row(j).slice();
    r[i] = t;
    S.grid.set(j, r);
  }
  function tileName(t, j){
    var reg = D.REGIONS[zone(j)];
    if(t === 17 && reg && reg.rockName) return reg.rockName;   /* 잊혀진 유적 — 유적 석벽 */
    return D.TILES[t] ? D.TILES[t].name : '';
  }
  /* 윗줄(row(j-1))의 통과 가능 구간마다 아래줄(row(j))로 내려갈 칸이 하나 이상 있는지 — 갇힘 방지 */
  function segmentsHaveExit(j, arr){
    if(j <= 0) return true;
    var prev = row(j - 1);
    var x = 0;
    while(x < 7){
      if(isWallLike(prev[x])){ x++; continue; }
      var s = x;
      while(x < 7 && !isWallLike(prev[x])) x++;
      var ok = false;
      for(var c = s; c < x; c++){ if(!isWallLike(arr[c])){ ok = true; break; } }
      if(!ok) return false;
    }
    return true;
  }
  /* 같은 50m 구간 안에서 열쇠(t19)는 위쪽 줄, 잠긴 보물상자(t20)는 그보다 아래 줄 (2쌍)
     · b = 그 50m 구간 번호(기존 그대로) · z = 지역 판정(스테이지 판에서는 S.stageZone 고정) */
  function keyChestPlan(b, zOverride){
    var z = (zOverride != null) ? zOverride : Math.min(5, b);
    if(z !== 2 && z !== 3 && z !== 5) return null;
    var base = b * 50;
    var k1 = base + 6 + Math.floor(roll(0, b, 30) * 5);
    var c1 = k1 + 8 + Math.floor(roll(1, b, 31) * 6);
    var k2 = base + 26 + Math.floor(roll(2, b, 32) * 5);
    var c2 = k2 + 8 + Math.floor(roll(3, b, 33) * 6);
    return { keys:[k1, k2], chests:[c1, c2] };
  }
  /* 심연(하드) 기믹 확률표 (§4.5) — 탐험 GIMMICK 과 별도 표. 없으면 같은 수치로 폴백. */
  var ABYSS_GM = (function(){
    var M = Stages();
    return (M && M.ABYSS_GIMMICK) ? M.ABYSS_GIMMICK : {
      rockByZone:[0.03, 0.05, 0.085, 0.085, 0.10, 0.11],
      webByZone:[0.10, 0.18, 0, 0, 0, 0.21],
      lavaByZone:[0, 0, 0, 0, 0.15, 0.20]
    };
  })();
  /* 기본 지형 위에 지역 기믹을 시드 고정으로 얹는다 — 탐험 새싹 광산(zone 0)은 손대지 않는다.
     심연은 같은 자리에서 확률만 강화(×1.5 + 새싹 광산에도 바위·거미줄)된다. */
  function applyGimmicks(a, j){
    var z = zone(j), b = Math.floor(j / 50);
    var abyss = isAbyssRun();
    if(z === 0 && !abyss) return a;
    var first = (j % 50 === 0);            /* 지역 첫 줄(50m 경계)은 기믹 없음 */
    var i, k;
    /* 1) 열쇠 · 잠긴 보물상자 */
    var plan = keyChestPlan(b, z);
    if(plan && !first){
      var isKey = plan.keys.indexOf(j) >= 0;
      var isChest = plan.chests.indexOf(j) >= 0;
      if(isKey || isChest){
        var salt = isKey ? (34 + plan.keys.indexOf(j)) : (36 + plan.chests.indexOf(j));
        for(k = 0; k < 7; k++){
          var ci = Math.floor(roll(k, j, salt) * 7) % 7;
          if(a[ci] >= 17) continue;
          if(isChest){
            var tc = a.slice(); tc[ci] = 20;
            if(!segmentsHaveExit(j, tc)) continue;
          }
          a[ci] = isChest ? 20 : 19;
          break;
        }
      }
    }
    /* 2) 못 부수는 바위(t17) — 한 줄 최대 2칸 · 3연속 금지 · 열쇠/상자 칸 금지 · 경로 보장 */
    var rp = abyss ? ((ABYSS_GM.rockByZone && ABYSS_GM.rockByZone[z]) || 0)
                   : ((GI_ROCK.probByZone && GI_ROCK.probByZone[z]) || 0);
    if(rp > 0 && !first){
      var placed = 0, cap = GI_ROCK.maxPerRow || 2;
      for(i = 0; i < 7 && placed < cap; i++){
        if(a[i] === 19 || a[i] === 20) continue;
        if(roll(i, j, 20) >= rp) continue;
        if(i >= 2 && a[i-1] === 17 && a[i-2] === 17) continue;
        if(i >= 1 && i <= 4 && a[i-1] === 17 && a[i+1] === 17) continue;
        if(i <= 4 && a[i+1] === 17 && a[i+2] === 17) continue;
        var tr1 = a.slice(); tr1[i] = 17;
        var cnt = 0, dgr = 0;
        for(k = 0; k < 7; k++){
          if(tr1[k] === 17) cnt++;
          if(tr1[k] === 12 || tr1[k] === 17 || tr1[k] === 18) dgr++;
        }
        if(cnt > cap) continue;
        if(dgr >= 4) continue;                         /* 한 줄 위험 칸(용암+바위) 4칸 이상 금지 */
        if(!segmentsHaveExit(j, tr1)) continue;
        a[i] = 17; placed++;
      }
    }
    /* 3) 끈적 거미줄(t21) — 한 줄 최대 1칸 */
    var wp = abyss ? ((ABYSS_GM.webByZone && ABYSS_GM.webByZone[z]) || 0)
                   : ((GI_WEB.rowChanceByZone && GI_WEB.rowChanceByZone[z]) || 0);
    if(wp > 0 && !first && roll(0, j, 21) < wp){
      for(k = 0; k < 7; k++){
        var wi = Math.floor(roll(k + 1, j, 22) * 7) % 7;
        if(a[wi] >= 17 || a[wi] === 6) continue;
        a[wi] = 21; break;
      }
    }
    /* 4) 흐르는 용암(t18) — 흙·돌·암석 위에만, 한 줄 위험 칸(용암+바위) 4칸 미만 */
    var lp = abyss ? ((ABYSS_GM.lavaByZone && ABYSS_GM.lavaByZone[z]) || 0)
                   : ((GI_LAVA.rowChanceByZone && GI_LAVA.rowChanceByZone[z]) || 0);
    if(lp > 0 && !first && roll(0, j, 23) < lp){
      for(k = 0; k < 7; k++){
        var li = Math.floor(roll(k + 1, j, 24) * 7) % 7;
        var lv = a[li];
        if(lv !== 0 && lv !== 1 && lv !== 2) continue;
        var tl = a.slice(); tl[li] = 18;
        var danger = 0;
        for(var d2 = 0; d2 < 7; d2++){ var tv = tl[d2]; if(tv === 12 || tv === 17 || tv === 18) danger++; }
        if(danger >= 4) continue;
        if(!segmentsHaveExit(j, tl)) continue;
        a[li] = 18; break;
      }
    }
    return a;
  }
  /* 흐르는 용암 확산 — 턴마다 S.lavaTurn +1, 매 2턴마다 한 번 */
  function dangerInRow(j){
    var r = row(j), n = 0;
    for(var i = 0; i < 7; i++){ var t = r[i]; if(t === 12 || t === 17 || t === 18) n++; }
    return n;
  }
  function hasNeighborTile(i, j, t){
    var d = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for(var k = 0; k < 4; k++){
      var ni = i + d[k][0], nj = j + d[k][1];
      if(ni < 0 || ni > 6 || nj < 0) continue;
      if(row(nj)[ni] === t) return true;
    }
    return false;
  }
  function spreadLava(){
    var b = Math.floor(S.y / 50);
    if(isStageRun()){ if(zone(S.y) < 4) return false; }   /* 스테이지: 고정 지역이 마그마(4)·별빛 은하굴(5)일 때만 확산 */
    else if(b < 4) return false;            /* 마그마 동굴(200~249m) · 별빛 은하굴(250m~) 전용 */
    var start = b * 50, end = start + 49;
    var changed = false, sources = [];
    /* 이번 50m 구간을 모두 펼쳐 활성 용암 상한(12칸)을 정확히 센다.
       얼음과 맞닿은 t18은 굳고, 나머지는 위쪽 줄을 뺀 칸으로 번질 수 있다 */
    for(var j = start; j <= end; j++){
      var r = row(j);
      for(var i = 0; i < 7; i++){
        if(r[i] !== 18) continue;
        if(hasNeighborTile(i, j, 11)){       /* 얼음(t11)과 맞닿은 흐르는 용암은 굳는다 */
          setTile(i, j, 1);
          changed = true;
        } else sources.push([i, j]);
      }
    }
    var count = 0;
    for(var jc = start; jc <= end; jc++){
      var rc = row(jc);
      for(var ic = 0; ic < 7; ic++) if(rc[ic] === 18) count++;
    }
    var cap = GI_LAVA.blockCap || 12;
    if(count >= cap) return changed;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    var cands = [], seen = {};
    for(var s = 0; s < sources.length; s++){
      var si = sources[s][0], sj = sources[s][1];
      for(var d = 0; d < 4; d++){
        var ni = si + dirs[d][0], nj = sj + dirs[d][1];
        if(ni < 0 || ni > 6) continue;
        if(nj < S.y || nj < start || nj > end) continue;      /* 지나온 위쪽 줄 제외 */
        if(ni === S.x && nj === S.y) continue;                /* 플레이어 칸 제외 */
        var tt = row(nj)[ni];
        if(tt !== 6 && tt !== 0) continue;                    /* 빈칸·흙만 (열쇠·상자·바위·용암 제외) */
        if(dangerInRow(nj) >= (GI_LAVA.maxDangerPerRow || 3)) continue;   /* 위험 칸 4칸 차는 줄 금지 */
        var ck = ni + ',' + nj;
        if(seen[ck]) continue;
        seen[ck] = true;
        cands.push({ i:ni, j:nj, k:roll(ni + 7 * (nj - start), S.lavaTurn, 41) });
      }
    }
    if(!cands.length) return changed;
    cands.sort(function(x, y){ return x.k - y.k || x.j - y.j || x.i - y.i; });
    var added = 0, maxAdd = GI_LAVA.maxPerTurn || 2;
    for(var c = 0; c < cands.length && added < maxAdd; c++){
      if(count >= cap) break;
      var ci2 = cands[c].i, cj2 = cands[c].j;
      var cur = row(cj2)[ci2];
      if(cur !== 6 && cur !== 0) continue;
      if(dangerInRow(cj2) >= (GI_LAVA.maxDangerPerRow || 3)) continue;
      setTile(ci2, cj2, 18);
      count++; added++; changed = true;
    }
    return changed;
  }
  function advanceLava(){
    S.lavaTurn = (S.lavaTurn || 0) + 1;
    if(S.lavaTurn % (GI_LAVA.spreadEvery || 2) !== 0) return false;
    return spreadLava();
  }
  function row(j){
    if(!S.grid.has(j)){
      var n = S.seed ^ Math.imul(j + 1, 2654435761);
      var r = function(){ n = (Math.imul(1664525, n) + 1013904223) >>> 0; return n / 4294967296; };
      var z = zone(j);
      /* 지역별 계단식 원석 확률 — 보석(t3) 폭을 oreP 로 줄이고 남는 폭(0.13 − oreP)은 흙·돌에 비례(38:20) 배분.
         보석은 [0.84 − oreP, 0.84) 구간에 놓이고 버섯·균열·빈칸 경계(0.84~0.90)는 그대로다. */
      var oreP = ORE_CURVE.oreByZone[z];
      if(!(oreP >= 0 && oreP <= 0.13)) oreP = 0.13;
      var spare = 0.13 - oreP;
      var qDirt = 0.38 + spare * (0.38 / 0.58);
      var qStone = 0.58 + spare;
      var qRock = 0.71 + spare;
      var a = [];
      for(var c = 0; c < 7; c++){
        var q = r();
        a.push(q < qDirt ? 0 : q < qStone ? 1 : q < qRock ? 2 : q < 0.84 ? 3 : q < 0.87 ? 4 : q < 0.90 ? 5 : 6);
      }
      if(j === 0) a = [6, 6, 6, 6, 6, 6, 6];
      if(j === 1) a = [0, 1, 3, 0, 1, 4, 2];
      if(j === 3) a[3] = 5;
      if(j >= 4){
        var chestP = S.team.indexOf(9) >= 0 ? (TP(9).chest || 0) : 0;
        var zoneRainP = ORE_CURVE.rainByZone[z];
        if(!(zoneRainP >= 0 && zoneRainP <= 1)) zoneRainP = 0.12;
        var rainP = Math.max(zoneRainP, S.team.indexOf(11) >= 0 ? (TP(11).rainbow || 0) : 0);
        /* ✨ 가구 효과 33 — 무지개 원석 확률 보너스를 더한다(상한 100%) */
        rainP = Math.min(1, rainP + (S.furn.rainbow || 0) / 100);
        a = a.map(function(t, i){
          var q2 = roll(i, j, 1), pool = POOLS[z];
          if(roll(i, j, 78) < (isStageRun() ? STAGE_GOLDEN_P : ENDLESS_GOLDEN_P)[z]) return 15;
          if(q2 < 0.065) return pool[Math.floor(roll(i, j, 2) * pool.length)];
          if(z >= 2 && q2 < 0.09) return 2;
          if((t === 1 && chestP && roll(i, j, 3) < chestP) || (S.perks[7] && q2 > 0.97)) return 7;
          if(t === 3 && roll(i, j, 4) < rainP) return 9;
          /* 150m+ 심층 — 깊어질수록 용암·암석이 늘어 유료 칸 밀도가 올라간다
             · 2026-12-24 심층 가볍게 완화: 용암 상한 30→20%(350m 10% · 500m 20%) · 암석 상한 38→25%(444m+)
             · 버섯(t4)은 덮어쓰기에서 제외해 200m+에서도 버섯 확률(~2.73%)이 그대로 남는다.
             · depthCost(j)(150m +1 · 250m +2 · 350m +3)는 그대로 둔다. */
          if(j >= 150 && t !== 6 && t !== 4){
            var q3 = roll(i, j, 5), q4 = roll(i, j, 6);
            var lavaP = j >= 200 ? Math.min(0.20, (j - 200) / 1500) : 0;
            var rockP = Math.min(0.25, 0.04 + (j - 150) / 1400);
            if(q3 < lavaP) return 12;
            if(q4 < rockP && (t === 0 || t === 1 || t === 3)) return 2;
          }
          return t;
        });
        applyGimmicks(a, j);
        /* 25m 중간 에너지 결정(확정 1칸) — 50m 쉼터 한가운데 줄(j % 50 === 25).
           · 기믹·용암·암석 덮어쓰기가 모두 끝난 뒤에 놓아 절대 덮이지 않는다.
           · 열은 시드 고정 roll(0, j, 77) 로 정하고, 벽·열쇠·잠긴 상자이거나 갇힘 우려가 있으면 다른 열을 찾는다.
           · 효과는 기존 t=8 그대로(cost 1 + depthCost · 직접 +10 / 간접 +5) — 250m+ 에서도 순이익 +7. */
        if(j % 50 === 25 && a.indexOf(8) < 0){
          var midCol = Math.floor(roll(0, j, 77) * 7) % 7;
          var midPlain = { 0:1, 1:1, 2:1, 12:1, 18:1, 21:1 };
          var midSkip = { 8:1, 14:1, 15:1, 17:1, 19:1, 20:1 };
          var midPlaced = -1;
          for(var midPass = 0; midPass < 3 && midPlaced < 0; midPass++){
            for(var mc = 0; mc < 7; mc++){
              var midTry = (midCol + mc) % 7;
              if(midPass === 0 ? !midPlain[a[midTry]] : (midPass === 1 ? !!midSkip[a[midTry]] : isWallLike(a[midTry]))) continue;
              var midArr = a.slice(); midArr[midTry] = 8;
              if(!segmentsHaveExit(j, midArr)) continue;
              midPlaced = midTry; break;
            }
          }
          a[midPlaced >= 0 ? midPlaced : midCol] = 8;
        }
      }
      S.grid.set(j, a);
    }
    return S.grid.get(j);
  }
  function price(i, j, from){
    if(from === undefined) from = S.y;
    var t = row(j)[i];
    if(D.TILES[t].blocked) return Infinity;          /* 못 부수는 바위 — cost 0 이어도 최우선으로 차단 */
    if((S.armed !== 4 || i === S.x) && j === from + 1 && j <= S.deep && S.team.indexOf(5) >= 0) return 0;
    var c = D.TILES[t].cost;
    if(!c || S.shield) return 0;
    if(S.discount.has(j * 7 + i)) c = Math.max(0, c - ((S.discCut && S.discCut.get(j * 7 + i)) || 2));
    if(!c) return 0;
    /* 불굴의 용사 — 각성 단계마다 발동 기준 에너지가 올라간다 */
    var braveP = (S.team.indexOf(6) >= 0 && S.energy <= S.cap * (TP(6).brave || 0.25)) ? 1 : 0;
    var minus = (t === 2 ? S.perks[0] : 0) + braveP;
    var depth = (t === 3 && S.discount.has(j * 7 + i)) ? 0 : depthCost(j);
    var p = Math.max(1, c - minus) + depth;
    if(S.web) p += 1;                                 /* 끈적 거미줄 — 다음 유료 채굴 1칸 +1 */
    return p;
  }
  function need(k){
    /* 충전 하한 — 일반 재능 6칸, 치유의 천사(1)·수호천사(7) 12칸 아래로는 줄지 않는다 */
    var floor = (k === 1 || k === 7) ? 12 : 6;
    var base = Math.max(floor,
      S.limit + (k === 4 ? 4 : 0) - ((S.bonus[7] && S.bonus[7][k]) || 0));
    /* 2각부터 재능 충전 2칸 단축 + 4성 천재 전략가(8)는 1칸 더 단축 (인형마다) */
    var idx = S.team.indexOf(k), id = idx >= 0 ? S.active[idx] : '';
    var cut = (id && window.DollAwaken && D.talentParams) ? (D.talentParams(k, awLevelOf(k), starOf(k)).chargeCut || 0) : 0;
    return Math.max(floor, base - cut);
  }

  /* ---------------- 화면 그리기 ---------------- */
  /* 깊이 구간 — 흙(0~29m) → 바위(30~79m) → 심층(80~149m) → 심연(150m+) */
  function depthBand(j){ return j < 30 ? 0 : j < 80 ? 1 : j < 150 ? 2 : 3; }
  /* 두 색을 t(0~1)만큼 섞는다 — 판 테두리·홈을 깊이에 맞춰 어둡게 물들일 때 쓴다 */
  function mixHex(a, b, t){
    function rgb(h){
      h = String(h).replace('#', '');
      if(h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    var A = rgb(a), B = rgb(b), out = '#';
    for(var i = 0; i < 3; i++){
      out += ('0' + Math.round(A[i] + (B[i] - A[i]) * t).toString(16)).slice(-2);
    }
    return out;
  }
  function paintChrome(){
    var z = zone(S.y), reg = D.REGIONS[z];
    /* css/mine.css 안에서 var() 를 쓰므로 경로는 그 파일 기준(../assets)으로 건넨다 */
    var photo = 'url("../' + reg.bg + '")';
    var scr = $('screen-mine');
    scr.style.setProperty('--mn-photo', photo);
    /* 내려갈수록 짙어지는 어둠(0~240m 에서 0→1) · 심연은 +0.22 더 어둡게 — 바위 톤 구간 */
    var deep = Math.min(1, S.y / 240 + (isAbyssRun() ? 0.22 : 0));
    scr.style.setProperty('--mn-deep', deep.toFixed(3));
    /* 🗺️ 심연 시각 변주용 속성 — 스테이지 판일 때만 모드·지역을 붙이고 무한이면 뗀다 */
    if(isStageRun()){
      scr.dataset.mode = S.stageDef.mode;
      scr.dataset.zone = String(S.stageZone);
    } else {
      delete scr.dataset.mode; delete scr.dataset.zone;
    }
    /* 깊이감은 돌 그림이 아니라 판 홈·테두리·바깥 배경 쪽에서 만든다 */
    scr.style.setProperty('--mn-board', mixHex(reg.shade, '#120f1d', .52 * deep));
    scr.style.setProperty('--mn-board-line', mixHex('#654539', '#2a2438', .58 * deep));
    scr.style.setProperty('--mn-board-edge', mixHex('#3a2a24', '#100d18', .62 * deep));
    scr.dataset.band = String(depthBand(S.y));
    paintStageHud();
    $('mnZone').textContent = reg.name;
    /* 🗺️ 스테이지 판(normal/abyss)은 무한모드 문구(지하 N지역·최고 Nm·쉼터 Nm) 대신 스테이지 안내로 바꾼다.
       무한 모드 HUD 는 기존 그대로. */
    if(isStageRun()){
      $('mnZoneSub').textContent = hubTabLabel(S.stageDef.mode) + ' ' + S.stageDef.no;
    } else {
      $('mnZoneSub').textContent = z === 5 ? '지하 최심부'
        : '지하 ' + (z + 1) + '지역 · ' + z * 50 + '~' + (z * 50 + 49) + 'm';
    }
    $('mnDepth').textContent = S.y + ' m';
    $('mnPower').textContent = S.energy + ' / ' + S.cap;
    $('mnLoot').textContent = S.loot;
    $('mnRare').textContent = S.rare;
    if($('mnKeys')){ $('mnKeys').hidden = !(S.keys > 0); if(S.keys > 0) $('mnKeysN').textContent = S.keys; }
    if($('mnWeb')) $('mnWeb').hidden = !S.web;
    if(isStageRun()){
      var bestRec = 0, pr = stagesProg()[S.stageDef.id];
      if(pr && typeof pr === 'object') bestRec = Math.max(0, Math.floor(Number(pr.best) || 0));
      $('mnBest').textContent = bestRec > 0
        ? (isEn() ? 'Best ' + fmt(bestRec) : '최고 ' + fmt(bestRec) + '점')
        : (isEn() ? 'Goal ' + fmt(S.stageDef.targets[0]) : '목표 ' + fmt(S.stageDef.targets[0]) + '점');
      if($('mnBest').classList) $('mnBest').classList.toggle('stage', true);
    } else {
      $('mnBest').textContent = '최고 ' + S.record + ' m';
      if($('mnBest').classList) $('mnBest').classList.toggle('stage', false);
    }
    var bar = $('mnBar');
    bar.max = S.cap; bar.value = Math.max(0, S.energy);
    /* 6 아래부터 채굴이 막힐 수 있다 — 시작 에너지가 적은 초반 판도 노랑을 거쳐 빨강이 되게 개수 기준을 함께 본다 */
    if($('mnGauge')) $('mnGauge').dataset.level = S.energy <= 6 || S.energy <= S.cap * .25 ? 'low' : S.energy <= 9 || S.energy <= S.cap * .4 ? 'mid' : 'full';
    if(isStageRun()){
      var stNext = S.stageDef;
      $('mnNext').textContent = stNext.no + ' · ' + (isEn() ? 'No shelter' : '쉼터 없음') + ' · ' +
        (isEn() ? '3★ goal ' + fmt(stNext.targets[2]) : '3★ 목표 ' + fmt(stNext.targets[2]) + '점') +
        (S.shield ? ' · 🛡️' + S.shield : '');
    } else {
      $('mnNext').textContent = '쉼터 ' + S.gate + 'm · ' +
        (z < 5 ? '다음 지역 ' + ((z + 1) * 50 - S.y) + 'm' : '최심부') +
        (depthCost(S.y) ? ' · 비용 +' + depthCost(S.y) : '') +
        (S.shield ? ' · 🛡️' + S.shield : '');
    }
  }

  function paintBoard(){
    var board = $('mnBoard');
    if(!board) return;
    var top = Math.max(0, S.y - (S.armed === 5 ? 3 : 2));
    board.dataset.past = top > 0 ? '1' : '0';   /* 지나온 줄이 보일 때만 판 위쪽을 어둠에 잠근다 */
    /* 내 줄에서부터 아래로 부드럽게 어둠이 내려오는 위치(%) — .mn-fall 그라데이션 */
    board.style.setProperty('--mn-here', (Math.max(0, S.y - top) / 8 * 100).toFixed(1) + '%');
    var html = '<span class="mn-fall" aria-hidden="true"></span>';
    for(var j = top; j < top + 8; j++){
      for(var i = 0; i < 7; i++){
        var t = row(j)[i], def = D.TILES[t];
        var d = Math.abs(i - S.x) + Math.abs(j - S.y);
        var blocked = !!def.blocked;
        var c = blocked ? 0 : price(i, j);
        if(S.armed === true || S.armed === 5) c = 0;
        var ok = target(i, j);
        var sealed = j < S.y && S.armed !== 5;
        var above = S.y - j;                 /* 지나온 위쪽 줄 — 1이 바로 위, 3까지(시간 여행자) */
        var below = Math.min(7, Math.max(0, j - S.y));   /* 앞쪽 줄 — 멀수록 랜턴 빛이 조금씩 약해진다 */
        var cls = sealed ? 'sealed passed' : !d ? 'here' : ok ? 'near' : (t === 6 ? 'open' : 'far');
        if(blocked) cls += ' blocked';
        var inner;
        if(ok && S.armed === 5) inner = '<span class="mn-face" aria-hidden="true">⏪</span>';
        else if(!d) inner = S.active[0] ? portrait(S.active[0], 'mn-face') : '';
        else if(t === 6) inner = '';
        else inner = '<img class="mn-tile" src="' + def.art + '" alt="" draggable="false" decoding="async">' +
          (c ? '<i>' + c + '</i>' : '');
        var label = sealed ? '지나온 층' : (i + 1) + '열 · ' + tileName(t, j) +
          (blocked ? ' · ' + D.TILE_FX[17] : (c ? ' · 에너지 ' + c : '')) +
          (t === 20 && S.keys <= 0 ? ' · 🔒' : '');
        html += '<button type="button" class="mn-cell ' + cls + '"' +
          ' data-i="' + i + '" data-j="' + j + '" data-t="' + t + '" style="--below:' + below + '"' +
          (sealed ? ' data-above="' + Math.min(3, above) + '"' : '') +
          (ok ? '' : ' disabled') + ' aria-label="' + label + '">' + inner + '</button>';
      }
    }
    board.innerHTML = html;
  }

  function partyAction(k){
    if(k === 1) return '회복 +' + (TP(1).heal || 6);
    return ['폭파', '회복', '', '', '순간이동', '되돌리기', '', '보호막', '열 선택', '', '변환', '별 읽기'][k] || '';
  }
  function paintTeam(){
    var host = $('mnTeam');
    if(!host) return;
    host.innerHTML = S.team.map(function(k, idx){
      var dollId = S.active[idx];
      var lvl = awOf(dollId);
      var passive = [2, 3, 6, 9, 11].indexOf(k) >= 0;
      var selected = k === 0 ? S.armed === true : S.armed === k;
      var disabled = passive || S.charge[k] < need(k) ||
        (k === 1 && S.energy === S.cap) || (k === 5 && !S.y) || (k === 4 && !canJump());
      var sub = passive ? (k === 3 && S.used ? '사용 완료' : '자동')
        : S.charge[k] < need(k) ? S.charge[k] + '/' + need(k)
          : selected ? '취소' : partyAction(k);
      return '<button type="button" class="mn-member' + (selected ? ' armed' : (!disabled ? ' ready' : '')) + (disabled ? ' info' : '') +
        (lvl ? ' awake lv' + lvl : '') +
        '" data-k="' + k + '" data-idx="' + idx + '"' + (disabled ? ' aria-disabled="true"' : '') +
        ' aria-label="' + esc(D.TALENTS[k].name + ' · ★' + lvl + '각 · ' + D.TALENTS[k].desc) + '"' +
        ' style="--fill:' + (passive ? 0 : Math.round(100 * Math.min(1, S.charge[k] / need(k)))) + '%">' +
        '<img src="assets/dolls/' + esc(dollId) + '.png" alt="" draggable="false" decoding="async">' +
        '<b>' + esc(D.TALENTS[k].name) + awBadge(lvl) + '</b><small>' + esc(sub) + '</small>' + accBadge(dollId) + '</button>';
    }).join('');
  }

  /* 보드는 남은 높이에 맞춰 7:8 비율을 유지한 채 줄인다 (짧은 화면에서 팀 줄을 덮지 않게) */
  function fitBoard(){
    var wrap = document.querySelector('#screen-mine .mn-board-wrap');
    var board = $('mnBoard');
    if(!wrap || !board) return;
    var w = wrap.clientWidth, h = wrap.clientHeight;
    if(!w || !h) return;
    var bw = Math.min(w, Math.floor(h * 7 / 8));
    var bh = Math.round(bw * 8 / 7);
    board.style.width = bw + 'px';
    board.style.height = bh + 'px';
    fitLantern(wrap, w, h, bw, bh);
  }
  /* 랜턴 — 내가 서 있는 줄 주변만 은은하게 밝혀 아래로 내려가는 방향을 만든다 */
  function fitLantern(wrap, w, h, bw, bh){
    var lan = wrap.querySelector('.mn-lantern');
    if(!lan) return;
    var top = Math.max(0, S.y - (S.armed === 5 ? 3 : 2));
    var cx = (w - bw) / 2 + (S.x + 0.5) / 7 * bw;
    var cy = (h - bh) / 2 + (S.y - top + 0.82) / 8 * bh;
    lan.style.width = Math.round(bw * 1.05) + 'px';
    lan.style.height = Math.round(bh * 0.56) + 'px';
    lan.style.left = Math.round(cx) + 'px';
    lan.style.top = Math.round(cy) + 'px';
  }

  function draw(msg){
    paintChrome();
    paintBoard();
    paintTeam();
    syncPlayNav();  /* 플레이 화면이면 하단 탭 바 숨김 상태 유지 (복원된 판 포함) */
    fitBoard();   /* 팀 줄까지 그린 뒤 남은 높이로 보드를 맞춘다 */
    var note = $('mnNote');
    if(S.y < S.deep && S.team.indexOf(5) >= 0){
      note.textContent = '↓ ' + S.deep + 'm까지 아래로 무료 · 옆길은 비용 발생';
    } else note.textContent = msg || '';
    checkpoint();
  }

  /* ---------------- 이동 ---------------- */
  function landing(j){ return S.trail[j] === undefined ? S.x : S.trail[j]; }
  function blockedLanding(i, j){
    if(j < 0 || i < 0 || i > 6) return true;
    var t = row(j)[i];
    return !!D.TILES[t].blocked || (t === 20 && S.keys <= 0);
  }
  function target(i, j, mode){
    if(mode === undefined) mode = S.armed;
    if(i < 0 || i > 6 || j < 0) return false;
    var t = row(j)[i];
    if(D.TILES[t].blocked) return false;          /* 못 부수는 바위는 어떤 이동·재능으로도 착지 불가 */
    var dx = Math.abs(i - S.x), dy = j - S.y;
    if(mode === 8) return j === S.y + 1;
    if(mode === 5) return dy < 0 && dy >= -(TP(5).back || 3) && i === landing(j);
    if(dy < 0 || dx + dy === 0) return false;
    if(mode === 4) return Math.max(dx, dy) <= (TP(4).jump || 5) && price(i, j) <= S.energy && !(t === 20 && S.keys <= 0);
    return dx + dy === 1;
  }
  function canJump(){
    for(var j = S.y; j <= S.y + 7; j++){
      for(var i = 0; i < 7; i++) if(target(i, j, 4)) return true;
    }
    return false;
  }
  function stuck(){
    if([7, 8].some(function(k){ return S.team.indexOf(k) >= 0 && S.charge[k] >= need(k); })) return false;
    if((S.team.indexOf(0) >= 0 && S.charge[0] >= need(0)) || (S.team.indexOf(1) >= 0 && S.charge[1] >= need(1))) return false;
    if((S.team.indexOf(5) >= 0 && S.charge[5] >= need(5) && S.y > 0) ||
       (S.team.indexOf(4) >= 0 && S.charge[4] >= need(4) && canJump())) return false;
    var q = [[S.x, S.y]], seen = {};
    for(var qi = 0; qi < q.length; qi++){
      var a = q[qi][0], b = q[qi][1], key = b * 7 + a;
      if(seen[key]) continue;
      seen[key] = true;
      var nb = [[a + 1, b], [a - 1, b], [a, b + 1]];
      for(var ni = 0; ni < nb.length; ni++){
        var i2 = nb[ni][0], j2 = nb[ni][1];
        if(i2 < 0 || i2 > 6 || j2 < 0) continue;
        var t = row(j2)[i2];
        if(D.TILES[t].blocked || (t === 20 && S.keys <= 0)) continue;   /* 바위·열쇠 없는 잠긴 상자는 벽 */
        if(t === 6) q.push([i2, j2]);
        else if(price(i2, j2, b) <= S.energy) return false;
      }
    }
    return true;
  }

  /* indirect = 폭파 반경 안에서 밟지 않고 함께 캐인 칸 — 에너지 회복은 절반만
     stepped = 이번 이동에서 직접 밟고 들어간 칸 — 끈적 거미줄은 직접 밟았을 때만 디버프 */
  function collect(i, j, out, indirect, stepped){
    var v = row(j)[i];
    if(D.TILES[v].blocked) return;                       /* 못 부수는 바위 — 폭발·범위·변환에도 안 깨짐 */
    if(v === 20 && S.keys <= 0) return;                  /* 열쇠 없는 잠긴 상자는 그대로 유지 */
    var r = row(j).slice();
    r[i] = 6;
    S.grid.set(j, r);
    if(v === 19){ S.keys++; out.key = (out.key || 0) + 1; }
    if(v === 20){
      S.keys--; out.lockUsed = (out.lockUsed || 0) + 1;
      var gem = 4 + Math.floor(roll(i, j, 25) * 5);      /* 보석 4~8 */
      var ore = 1 + Math.floor(roll(i, j, 26) * 2);      /* 일반 원석 1~2 */
      S.loot += gem + ore;
      if(roll(i, j, 27) < 0.25){                         /* 25% 확률로 유물 1 또는 무지개 원석 1 */
        if(roll(i, j, 28) < 0.5){ S.relic++; out.relic = true; }
        else { S.rare++; out.rainbow = true; }
      }
      out.chest = true;
    }
    if(v === 21 && stepped) S.web = true;                /* 끈적 거미줄 — 다음 유료 채굴 1칸 +1 */
    if(v === 3 || v === 9){
      /* 행운의 손 — 각성 단계별 확률(0각 15% → 5각 55%)로 원석 +1개. 다이아몬드 반지(90)·깊이 보너스(92)와 독립인 salt 91 */
      var luck = S.team.indexOf(2) >= 0 ? TP(2) : null;
      /* ✨ 가구 효과 32 — 다이아몬드 반지(장신구 8)와 합산한 확률로 원석 +1개(상한 100%) */
      var ringP = Math.min(100, (S.bonus[8] || 0) + (S.furn.ore || 0));
      var gain = 1 + ((ringP && roll(i, j, 90) * 100 < ringP) ? 1 : 0);
      /* 깊이별 추가 원석 — 다이아몬드 반지 판정(90)과 독립인 salt 92. 실패해도 기본 1개는 그대로 */
      var extraChance = ORE_EXTRA[zone(j)] || 0;
      if(extraChance > 0 && roll(i, j, 92) < extraChance) gain += 1;
      if(luck && luck.extra && roll(i, j, 91) < luck.extra){ gain += 1; out.luck = true; }
      S.loot += gain + ((S.perks[6] && roll(i, j, 7) < 0.25) ? 1 : 0);
    }
    if(v === 4){
      var heal = 6 + (S.bonus[9] || 0) + 3 * S.perks[2];
      S.energy += indirect ? Math.floor(heal / 2) : heal;
    }
    if(v === 7){ S.loot += 2 + Math.floor(roll(i, j, 8) * 5); out.chest = true; }
    if(v === 8) S.energy += indirect ? 5 : 10;
    if(v === 9){ S.rare++; out.rainbow = true; }
    if(v === 13) S.charge = S.charge.map(function(_, k){ return need(k); });
    if(v === 14){
      /* ✨ 가구 효과 34 — 유물 등장 확률 보너스(기본 30% + N%, 상한 100%) */
      var relicP = Math.min(1, 0.3 + (S.furn.relic || 0) / 100);
      if(roll(i, j, 9) < relicP){ S.relic++; out.relic = true; }
      else S.loot += 2;
    }
    if(v === 15){
      /* 탐험 1지역만 +3 — 먹은 판과 못 먹은 판의 차이를 줄인다. 심연·무한과 다른 지역은 +5 */
      var goldUp = isStageRun() && !isAbyssRun() && zone(j) === 0 ? 3 : 5;
      S.cap += goldUp; S.energy += indirect ? Math.floor(goldUp / 2) : goldUp;
    }
    S.energy = Math.min(S.cap, S.energy);
  }

  /* 파괴의 화신 — 각성 단계·대성공 여부에 맞는 폭파 칸 목록(행 우선 순서).
     · 십자(cross): 중심 + 상하좌우 1칸(5칸), 경계 클램프
     · 사각형(rect): w×h 를 중심 (a,b) 기준으로 잡는다. 홀수 h 는 위아래 정가운데,
       h 8(7×8)은 위 3줄·아래 4줄(깊은 층 쪽으로 한 줄 더). w 7은 보드 가로 전체(0~6열).
       행 0 미만은 제외하고 열은 0~6으로 클램프한다. */
  function blastCells(a, b, p, great){
    var out = [];
    var shape = great ? p.greatShape : p.shape;
    if(shape === 'cross'){
      for(var cj = b - 1; cj <= b + 1; cj++){
        for(var ci = a - 1; ci <= a + 1; ci++){
          if(ci < 0 || ci > 6 || cj < 0) continue;
          if(Math.abs(ci - a) + Math.abs(cj - b) > 1) continue;
          out.push([ci, cj]);
        }
      }
      return out;
    }
    var w = Math.max(1, Math.floor((great ? p.greatW : p.w) || 1));
    var h = Math.max(1, Math.floor((great ? p.greatH : p.h) || 1));
    var c0 = w >= 7 ? 0 : a - Math.floor(w / 2);
    var c1 = w >= 7 ? 6 : c0 + w - 1;
    var r0 = b - Math.floor((h - 1) / 2);
    var r1 = r0 + h - 1;
    for(var j = Math.max(0, r0); j <= r1; j++){
      for(var i = Math.max(0, c0); i <= Math.min(6, c1); i++) out.push([i, j]);
    }
    return out;
  }

  function move(a, b){
    if(S.over || S.settling || !target(a, b)) return;
    if(S.armed === 8){
      var colP = TP(8);
      for(var j2 = S.y + 1; j2 <= S.y + (colP.layers || 5); j2++){
        S.discount.add(j2 * 7 + a);
        if(S.discCut) S.discCut.set(j2 * 7 + a, colP.cut || 2);
      }
      /* 대성공 — 그 열의 첫 보석 1칸을 바로 무료로 */
      if(S.grade === 'great' && S.colGemFree){
        for(var jg = S.y + 1; jg <= S.y + (colP.layers || 5); jg++){
          if(row(jg)[a] === 3){ S.discount.add(jg * 7 + a); if(S.discCut) S.discCut.set(jg * 7 + a, 99); break; }
        }
      }
      S.charge[8] = 0; S.armed = false;
      S.colGemFree = false; S.grade = 'normal';
      return finish((a + 1) + '열 ' + (colP.layers || 5) + '칸 비용 −' + (colP.cut || 2));
    }
    var mode = S.armed, t = row(b)[a];
    if(t === 20 && S.keys <= 0){
      /* 잠긴 보물상자 — 열쇠가 없으면 캐지지 않고 제자리 유지 · 에너지·턴 소모 없음 */
      sfx('tap');
      return draw(tr('🔒 열쇠가 필요해'));
    }
    var free = mode === true || mode === 5 || (mode === 4 && S.grade === 'great' && S.jumpFree) ||
      ((mode === false || mode === 4) && a === S.x && b === S.y + 1 && b <= S.deep && S.team.indexOf(5) >= 0);
    var cost = free ? 0 : price(a, b);
    if(cost > S.energy) return draw('에너지가 부족해. 다른 길이나 재능을 써 봐!');
    var paid = !free && cost > 0 && !!D.TILES[t].cost;   /* 이번이 유료 채굴 1칸인가 */
    if(!free && S.shield && D.TILES[t].cost) S.shield--;
    if(paid && S.web) S.web = false;                     /* 유료 채굴 1칸을 마쳐 거미줄 해제 */
    /* 불굴의 용사 — 각성 단계의 기준 이하에서 할인이 실제로 적용되는 채굴인가 (지불 전에 판정) */
    var braveP = S.team.indexOf(6) >= 0 ? (TP(6).brave || 0.25) : 0;
    var brave = !free && cost > 0 && !!D.TILES[t].cost &&
      S.team.indexOf(6) >= 0 && S.energy <= S.cap * braveP;
    var dx = Math.sign(a - S.x), dy = Math.sign(b - S.y);
    /* 균열(t===5) · 신출귀몰(4) · 시간 여행자(5)는 기존 floor 동작 유지.
       파괴의 화신(mode === true)은 각성 단계별 shape/w/h 로 따로 계산한다(blastCells). */
    var floor = (mode === 4 || mode === 5) ? b : S.y;
    var before = S.loot, old = S.energy, beforeRare = S.rare, beforeRelic = S.relic, extra = '';
    var beforeKeys = S.keys;
    S.energy -= cost; S.steps++; S.trail[S.y] = S.x; S.x = a; S.y = b;
    if(t !== 6 && !mode && !free && !(cost === 0 && D.TILES[t].cost)){
      S.charge = S.charge.map(function(n, k){ return Math.min(need(k), n + 1); });
    }
    if(mode) S.charge[mode === true ? 0 : mode] = 0;
    S.armed = false;
    var out = {};
    if(mode === true){
      /* 파괴의 화신 — 각성 0~5각 폭파 모양(십자/3×3/5×3/5×5/7×5/7×7 · 대성공 3×3~7×8) · 성급 보정 gem */
      var bp = TP(0);
      var blastGem = bp.gem || 0;
      if(blastGem) S.loot += blastGem;
      var bcells = blastCells(S.x, S.y, bp, S.grade === 'great');
      for(var bi2 = 0; bi2 < bcells.length; bi2++){
        var bi = bcells[bi2][0], bj = bcells[bi2][1];
        /* 밟은 중심 칸 말고 함께 캐인 칸은 회복 절반 */
        collect(bi, bj, out, bi !== S.x || bj !== S.y, bi === S.x && bj === S.y);
      }
    } else {
      var radius = t === 5 ? 1 + S.perks[3] : 0;
      for(var jj = Math.max(floor, S.y - radius); jj <= S.y + radius; jj++){
        for(var ii = Math.max(0, S.x - radius); ii <= Math.min(6, S.x + radius); ii++){
          collect(ii, jj, out, false, ii === S.x && jj === S.y);
        }
      }
    }
    if(t === 16){
      for(var j3 = S.y; j3 <= S.y + 2; j3++){
        for(var i3 = Math.max(0, S.x - 2); i3 <= Math.min(6, S.x + 2); i3++){
          if([3, 9].indexOf(row(j3)[i3]) >= 0) collect(i3, j3, out);
        }
      }
    }
    if(t === 10 || (t === 11 && dy >= 0)){
      S.trail[S.y] = S.x;
      if(t === 10){
        /* 땅굴 — 착지 칸이 못 부수는 바위(또는 열쇠 없는 잠긴 상자)면 앞 칸에서 멈춘다 */
        var ty = S.y + 3 + Math.floor(roll(S.x, S.y, 11) * 5);
        while(ty > S.y && blockedLanding(S.x, ty)) ty--;
        S.y = ty;
      } else {
        /* 얼음 활주 — 2칸씩 미끄러지다 막힌 칸 앞에서 멈춘다 */
        var sx2 = S.x, sy2 = S.y;
        for(var st = 1; st <= 2; st++){
          var nx2 = Math.max(0, Math.min(6, S.x + st * dx));
          var ny2 = S.y + st * dy;
          if(blockedLanding(nx2, ny2)) break;
          sx2 = nx2; sy2 = ny2;
        }
        S.x = sx2; S.y = sy2;
      }
      collect(S.x, S.y, out, false, true);
    }
    S.deep = Math.max(S.deep, S.y);
    if(!S.practice && S.deep > S.record) S.record = S.deep;
    var lavaFx = advanceLava();                          /* 매 2턴마다 흐르는 용암 확산·굳음 */
    /* 시간 여행자 대성공 — 복귀하면서 에너지 +4 */
    if(mode === 5 && S.grade === 'great' && S.backBonus){
      S.energy = Math.min(S.cap, S.energy + S.backBonus);
    }
    S.grade = 'normal'; S.jumpFree = false; S.backBonus = 0;
    if(out.relic) extra += ' 🏺+1';
    if(S.rare > beforeRare) extra += ' 🌈+' + (S.rare - beforeRare);
    if(out.key && !(t === 19 && out.key === 1)) extra += ' 🔑+' + out.key;
    if(out.lockUsed) extra += ' 🔑-' + out.lockUsed;
    var head = mode === 5 ? '⏪ 복귀' : mode === true ? '💥 폭파' : t === 19 ? '🔑 열쇠 +1' : D.TILES[t].name;
    var msg = head + '　⚡ ' + (S.energy > old ? '+' : '') + (S.energy - old) +
      (S.loot > before ? '　⛏️ +' + (S.loot - before) : '') + extra +
      (lavaFx ? ' · 🌋 용암 확산' : '');
    var info = { t:t, i:a, j:b, blast:mode === true, cost:cost,
      gain:Math.max(0, S.energy - old + cost), loot:S.loot - before,
      rare:S.rare - beforeRare, relic:S.relic - beforeRelic };
    if(!isStageRun() && S.deep >= S.gate){ draw(msg); hitFx(info); camp(); passiveFx(out, brave); return; }   /* 스테이지 판은 쉼터 없음(CAMP_STEP 무시) */
    finish(msg);
    info.silent = S.over || !!S.settling;
    hitFx(info);
    passiveFx(out, brave);
  }

  /* 패시브 첫 발동 컷인 — 이번 이동에서 실제로 터진 재능만, 한 판에 한 번 */
  function passiveFx(out, brave){
    if(!out) return;
    if(out.rainbow) passiveCut(11);      /* 별을 읽는 자 — 무지개 원석 */
    if(out.luck) passiveCut(2);          /* 행운의 손 — 원석 +1개 확률 발동 */
    if(out.chest) passiveCut(9);         /* 보물 사냥꾼 — 상자 */
    if(brave) passiveCut(6);             /* 불굴의 용사 — 저에너지 할인 */
  }

  /* 이번 판 점수(로컬 계산) — submitScoreRun 과 같은 식. 토파즈 브로치 점수 보너스% 반영 */
  function localScoreOf(d){
    var M = window.ClawMineScore;
    var base = M ? M.fromMineSummary(d) : { depth:d.deep, ore:d.loot, rainbow:d.rare, relic:d.relic };
    var basePts = M ? M.baseScore(base)
      : Math.max(0, ((base.depth|0)*2 + (base.ore|0)*2 + (base.rainbow|0)*20 + (base.relic|0)*30));
    return M ? M.finalScore(base, accBonusPct(11))
      : Math.floor(basePts * (1 + accBonusPct(11) / 100));
  }
  /* 🗺️ 별 판정 — 저장된 이전 별(prevStars)을 기준으로 이번 판 결과(별·최초 클리어 차액)를 계산한다.
     · 부활한 판(S.revived)도 점수대로 별을 받는다.
     · settled()가 저장 별을 갱신하기 전에(prevStars) 호출해야 한다 — 그래야 차액이 중복되지 않는다.
     · P1 에서는 계산값만 결과 객체에 담는다(보상·XP 실제 지급은 P2/P3 — firstClearDiff 가 지급할 차액). */
  function judgeStageRun(){
    if(!S.stageDef || S.practice) return null;
    var MS = Stages();
    if(!MS) return null;
    var score = localScoreOf({ deep:S.deep, loot:S.loot, rare:S.rare, relic:S.relic });
    /* 🗺️ P2: 이전 별은 '이미 보상을 받은 최대 별'(stageClaims) 기준 — 지급과 같은 원장이라 어긋나지 않는다.
       (P1 세이브처럼 stageClaims 가 없는 기록은 0 에서 시작해 다음 정산에 미지급 별 보상을 차액으로 정산한다) */
    var prevStars = claimedStarsOf(S.stageDef.id);
    var stars = MS.starsForScore(S.stageDef, score);
    var diff = MS.firstClearDiff(S.stageDef, prevStars, stars);
    return { score: score, stars: stars, prevStars: prevStars, diff: diff };
  }
  function finish(msg, manual){
    if(!S.over && S.energy < 6 && stuck()){
      if(S.team.indexOf(3) >= 0 && !S.used){
        /* 기적의 주인공 — 각성 단계마다 부활 에너지가 오른다 */
        var revive = TP(3).revive || 10;
        S.energy = revive; S.used = true; msg = '🐱 기적의 주인공! 에너지 +' + revive;
        /* 한 탐험에 한 번뿐인 부활 — 이때만 패시브도 컷인을 띄우다(판정 바 없이 자동) */
        cutin(3, S.active[S.team.indexOf(3)], null, { passive:true });
      } else if(S.lives){
        S.lives--; S.energy = 10; msg = '🥪 비상식량! 에너지 +10';
      } else {
        S.over = true;
      }
    }
    if(S.over){
      /* 📺 행동력이 다 떨어져 끝났고, 이번 판 부활을 아직 안 썼으면 부활을 먼저 제안한다.
         ('정산하고 귀환'처럼 직접 끝낸 판(manual) · P2 테스트 흐름에는 제안하지 않는다)
         · 다이아 부족·하루 5회 소진·서버 준비 전이면 reviveReady()=false → 바로 정산으로 간다. */
      if(!manual && !S.revived && reviveReady()){
        S.over = true; S.settling = false; S.rescue = true;
        U.party = S.active.slice();
        saveParty();
        paintPanel();
        openPanel();
        return null;
      }
      S.rescue = false;
      return settleAndOpen();
    } else {
      draw(msg);
    }
  }

  /* 숙련도 — 토파즈 보너스 전 기본 점수와 이번 판 별로 계산한다 */
  function awardMastery(d){
    var SC = window.ClawMineScore;
    if(!window.ClawMastery || !window.ClawMastery.on || !SC || !d) return;
    window.ClawMastery.mineRun({
      mode:d.mode, stars:d.stars, practice:d.practice,
      base:SC.baseScore(SC.fromMineSummary(d)),
      firstTarget:d.stage && d.stage.targets ? d.stage.targets[0] : 0
    });
  }
  /* 정산하고 결과(스테이지는 정산 팝업 · 그 밖은 탐험대 편성 창)를 연다 */
  function settleAndOpen(){
    var prevBest = bag().best || 0;
    S.over = false; S.settling = false; checkpoint(true);      /* 저장에 실패한 채 앱을 닫아도 이 판의 정산부터 이어 간다 */
    S.settling = true;
    U.party = S.active.slice();
    saveParty();
    S.stageOutcome = judgeStageRun();      /* settled() 가 저장 별을 갱신하기 전에 이번 판 별·차액을 계산 */
    if(settled()){
      S.over = true; S.settling = false;
      sfx(S.relic ? 'gotSecret' : 'gotRare');
      paintPanel();
      var sum = summaryOf(prevBest);
      submitScoreRun(sum);                /* 실제 런이면 서버에 점수·XP 제출(연습 런 제외 — 스테이지 판은 P1 에서 로컬만) */
      awardMastery(sum);
      openSummary(sum);
      return sum;
    } else {
      paintPanel();
      openPanel();
      return null;
    }
  }

  /* ---------------- 📺 광고 부활 (보상형 광고 · 광산 인게임 광고는 부활만 [#46733]) ----------------
     · 지금은 광고 대신 다이아로 부활한다(REVIVE_BY='dia' · 값과 한도는 js/dia-shop.js). 광고로 되돌리려면 'ad'
     · 한 판에 1번만, 하루 5번까지
     · 웹 브라우저·광고 ID 미설정 빌드에서는 제안하지 않는다
     · 부활한 판도 점수대로 0~3★ (주간 랭킹 집계에서는 서버가 뺀다) */
  var REVIVE_BY = 'dia';
  /* 다이아 상점이 열리기 전(OPEN=false)에는 지금처럼 광고 부활을 쓴다. 병합만으로 부활이 꺼지지 않게 */
  function byDia(){ return REVIVE_BY === 'dia' && !!(window.ClawDiaShop && window.ClawDiaShop.visible()); }
  function reviveReady(){
    if(S.revived) return false;
    if(byDia()) return !S.practice && window.ClawDiaShop.canRevive();
    var ads = window.ClawAds;
    if(!ads) return false;
    try{ return ads.can('revive'); }catch(e){ return false; }
  }
  function reviveRun(){
    S.revived = true;
    S.rescue = false;
    S.over = false; S.settling = false;
    S.energy = Math.min(S.cap, Math.max(0, S.energy) + 20);
    checkpoint();
    closeDlg($('mnPanel'));
    sfx('gotRare');
    draw(byDia() ? '부활했어요 · ⚡ +20' : '📺 광고 보고 부활했어요 · ⚡ +20');
  }
  /* 부활 답을 기다리는 동안은 정산도 부활도 다시 누를 수 없다 — 다이아만 쓰거나 두 번 정산하는 일이 없게 */
  function reviving(on){
    S.reviving = on;
    if(S.rescue) paintPanel(); else $('mnSettle').disabled = false;
  }
  function reviveByDia(){
    if(!S.rescue || S.reviving || !reviveReady()) return;
    var run = S.currentRun;
    reviving(true);
    window.ClawDiaShop.revive(run).then(function(ok){
      reviving(false);
      if(S.currentRun !== run || !S.rescue) return;
      if(ok) return reviveRun();
      toast(ok === null ? '연결을 확인한 뒤 다시 시도해 주세요.' : '지금은 부활할 수 없어요');
      paintPanel();
    });
  }
  function reviveByAd(){
    var ads = window.ClawAds;
    if(!S.rescue || S.reviving || !reviveReady()) return;
    var btn = $('mnRevive'), run = S.currentRun;
    reviving(true);
    if(btn) btn.textContent = '광고를 불러오는 중…';
    ads.show('revive').then(function(r){
      reviving(false);
      if(S.currentRun !== run || !S.rescue) return;
      if(!r.ok){
        toast(r.reason === 'daily-limit' ? '오늘 부활은 다 썼어요 · 내일 00:00 KST'
          : r.reason === 'ad-free' ? '광고 제거 패스 사용 중이에요'
          : r.reason === 'not-earned' ? '광고를 끝까지 봐야 부활할 수 있어요'
          : '광고를 불러오지 못했어요 · 잠시 뒤 다시 시도해 주세요');
        paintPanel();
        return;
      }
      reviveRun();
    }).catch(function(){
      toast('광고를 불러오지 못했어요 · 잠시 뒤 다시 시도해 주세요');
      reviving(false);
    });
  }

  /* ---------------- 저장 · 정산 ---------------- */
  function checkpoint(settling){
    if(!S.currentRun || S.over || S.settling) return;
    try{
      localStorage.setItem(runKey(), JSON.stringify({
        currentRun:S.currentRun, active:S.active, team:S.team, bonus:S.bonus, practice:S.practice,
        seed:S.seed, x:S.x, y:S.y, energy:S.energy, cap:S.cap, deep:S.deep, loot:S.loot,
        steps:S.steps, grid:Array.from(S.grid), trail:S.trail, rare:S.rare, relic:S.relic,
        shield:S.shield, discount:Array.from(S.discount), discCut:Array.from(S.discCut || []), perks:S.perks, gate:S.gate, gateStep:CAMP_STEP,
        limit:S.limit, lives:S.lives, used:S.used, historyList:S.historyList,
        keys:S.keys, web:!!S.web, lavaTurn:S.lavaTurn || 0,
        waiting:S.waiting, settling:!!settling, pCut:S.pCut, furn:S.furn, toolScore:S.toolScore, scoreSession:S.scoreSession,
        mode:S.mode, stageId:S.stageId, revived:!!S.revived,
        stageSession:S.stageSession, stageStartedAt:S.stageStartedAt
      }));
    }catch(e){}
  }
  function restore(){
    var data;
    try{ data = JSON.parse(localStorage.getItem(runKey())); }catch(e){ return false; }
    if(!data || !data.currentRun || bag().lastRun === data.currentRun) return false;
    if(!Array.isArray(data.active) || data.active.length !== 3) return false;
    if(!Array.isArray(data.grid) || !Array.isArray(data.discount) || !Number.isSafeInteger(data.seed)) return false;
    if(![data.loot, data.rare, data.relic, data.deep].every(function(n){ return Number.isSafeInteger(n) && n >= 0; })) return false;
    var rows = new Map(data.grid);
    if(!rows.has(data.y)) return false;
    var bad = false;
    rows.forEach(function(a){ if(!Array.isArray(a) || a.length !== 7 || a.some(function(t){ return !D.TILES[t]; })) bad = true; });
    if(bad) return false;
    S.currentRun = data.currentRun; S.active = data.active; S.team = data.team; S.bonus = data.bonus || [];
    S.practice = !!data.practice; S.seed = data.seed; S.x = data.x; S.y = data.y;
    /* 🗺️ 모드 복원 — 예전 세이브에는 없으니 무한모드(endless)로 폴백 */
    var stDef = ((data.mode === 'normal' || data.mode === 'abyss') && typeof data.stageId === 'string' && Stages()) ? Stages().getStage(data.stageId) : null;
    S.stageDef = stDef; S.mode = stDef ? stDef.mode : 'endless';
    S.stageId = stDef ? stDef.id : null; S.stageZone = stDef ? stDef.zone : null;
    S.revived = !!data.revived; S.rescue = false; S.stageOutcome = null;
    S.energy = data.energy; S.cap = data.cap || (stDef ? stDef.energy : START_ENERGY); S.deep = data.deep; S.loot = data.loot;
    S.steps = data.steps || 0; S.grid = rows; S.trail = data.trail || {};
    S.rare = data.rare; S.relic = data.relic; S.shield = data.shield || 0;
    /* 지역 기믹 상태 — 예전 세이브에 없으면 기본값으로 복원 */
    S.keys = (typeof data.keys === 'number' && isFinite(data.keys) && data.keys > 0) ? Math.floor(data.keys) : 0;
    S.web = !!data.web;
    S.lavaTurn = (typeof data.lavaTurn === 'number' && isFinite(data.lavaTurn) && data.lavaTurn >= 0) ? Math.floor(data.lavaTurn) : 0;
    S.discount = new Set(data.discount); S.discCut = new Map(data.discCut || []); S.perks = data.perks || new Array(9).fill(0);
    S.gate = data.gate || CAMP_STEP; S.limit = data.limit || 18; S.lives = data.lives || 0;
    /* 예전 간격(35m·25m)으로 저장된 탐험 — 다음 쉼터 예정 지점을 새 간격(50m 배수)에 맞춰 보정.
       예전 간격의 쉼터에서 멈춰 있던 저장은 그 자리에서 강화를 고르게 두고, 다음 쉼터는 새 간격을 따른다. */
    legacyCampStops = 0;
    if(data.gateStep !== CAMP_STEP){
      var oldStops = (data.gate || data.gateStep || 35) - (data.gateStep || 35);
      if(data.waiting && oldStops > 0) legacyCampStops = oldStops;
      S.gate = (Math.floor(S.deep / CAMP_STEP) + 1) * CAMP_STEP;
    }
    S.used = !!data.used; S.historyList = data.historyList || [];
    S.pCut = (data.pCut && typeof data.pCut === 'object') ? data.pCut : {};
    /* 광산 가구 효과 스냅샷 — 예전 세이브에는 없으니 0으로 */
    S.furn = cleanFurn(data.furn);
    S.toolScore = Math.max(0, Math.min(5, Number(data.toolScore) || 0));
    S.scoreSession = (typeof data.scoreSession === 'string') ? data.scoreSession : '';
    S.stageSession = (stDef && typeof data.stageSession === 'string') ? data.stageSession : '';
    S.stageStartedAt = (S.stageSession && isFinite(Number(data.stageStartedAt))) ? Number(data.stageStartedAt) : 0;
    S.waiting = stDef ? false : !!data.waiting; S.settling = data.settling === true; S.armed = false; S.over = false;
    U.party = S.active.slice();
    saveParty();
    return true;
  }
  function milestoneDue(){ return !S.practice && S.deep >= 25 && !bag().first25; }
  /* 🎁 스테이지 최초 클리어 보상 — 로컬 지급 단일 창구 (Phase 2)
     · ClawMineStages.firstClearDiff(stage, 이전 별, 이번 별) 의 차액을 bagOut(정산 스냅샷)에 얹는다.
       코인(bagOut.stock[5])·원석([3])·무지개([4])·원단([2])·유물(bagOut.relic) 은 기존 MineLink.write → apply() 경로가 그대로 반영한다.
     · XP 보너스(diff.xpBonus)는 로컬 XP 경로가 없다(레벨 XP 정본 = 서버 player_progress / xp_ledger) →
       settled() 가 state.mine.stageXp 누계에만 적어 두고, P3 submit_mine_stage_run RPC 가 stageClaims 와 함께 1회 지급한다.
     · 멱등: state.mine.stageClaims[stageId] = 지급한 최대 별(0~3). 같은 별·낮은 별이면 diff.isZero 로 0 지급.
     · P3 전환점: 이 함수 하나만 서버 RPC(응답 reward·xpBonus)로 바꾸면 된다. */
  function claimStageReward(stage, fromStars, toStars, bagOut){
    var MS = Stages();
    if(!MS || !stage || !bagOut || !Array.isArray(bagOut.stock)) return null;
    var diff = MS.firstClearDiff(stage, fromStars, toStars);
    if(!diff || diff.isZero) return diff;
    var r = diff.reward || {};
    bagOut.stock[2] += (r.cloth | 0);
    bagOut.stock[3] += (r.ore | 0);
    bagOut.stock[4] += (r.rainbow | 0);
    bagOut.stock[5] += (r.coins | 0);
    bagOut.relic = (Number(bagOut.relic) || 0) + (r.relic | 0);
    return diff;
  }
  function settled(){
    if(bag().lastRun === S.currentRun) return true;
    var b = Link().read();
    var baseline = b.stock.slice();
    var claimSm = null, undo = null;
    /* 🎫 P3 — 서버가 확정하는 스테이지 판이면: 최초 클리어 보상은 서버 응답으로 받고(로컬 지급 0),
       제출 응답이 save_seq 를 올리기 전까지 클라우드 자동 저장을 잠시 잠근다(응답 뒤 한 번에 올림). */
    var serverStage = !!(S.stageDef && S.stageOutcome && S.stageSession && serverAcc());
    if(serverStage){ try{ if(Link().holdCloudSave) Link().holdCloudSave(true); }catch(e){} }
    if(!S.practice){
      S.milestonePaid = milestoneDue();
      if(S.milestonePaid) b.first25 = true;
      b.best = Math.max(S.record, b.best || 0);
      /* ⛏️ 한 판 무지개 원석 최고 기록 — 히든 칭호 '무지개 원석 사냥꾼'(한 판 10개) 판정용 */
      b.bestRunRainbow = Math.max(Number(b.bestRunRainbow) || 0, S.rare);
      b.stock[3] += S.loot;
      b.stock[4] += S.rare + (S.milestonePaid ? 1 : 0);
      b.relic = (b.relic || 0) + S.relic;
      /* 🗺️ 스테이지 판 진행 저장 — 별(최고)·최고 점수·마지막 도전 + 🎁 최초 클리어 보상(차액) 지급을
         같은 틱 · 같은 저장(Link().write)에 묶는다. stageClaims 가 지급 원장이라 재클리어·새로고침 중복 지급 0. */
      if(S.stageDef && S.stageOutcome){
        var sm = Link().mine ? Link().mine() : null;
        if(sm && sm.stages){
          undo = JSON.parse(JSON.stringify({ stages:sm.stages, stageLast:sm.stageLast || null, stageClaims:sm.stageClaims || {}, stageXp:sm.stageXp || 0 }));
          claimSm = sm;
          var rec0 = sm.stages[S.stageDef.id] || { stars:0, best:0 };
          sm.stages[S.stageDef.id] = {
            stars: Math.max(rec0.stars | 0, S.stageOutcome.stars | 0),
            best: Math.max(rec0.best | 0, Math.max(0, Math.floor(S.stageOutcome.score || 0)))
          };
          sm.stageLast = (Stages() && Stages().normalizeStageLast)
            ? Stages().normalizeStageLast({ mode:S.stageDef.mode, id:S.stageDef.id })
            : { mode:S.stageDef.mode, id:S.stageDef.id };
          if(!sm.stageClaims || typeof sm.stageClaims !== 'object' || Array.isArray(sm.stageClaims)) sm.stageClaims = {};
          var claimed0 = Math.max(0, Math.min(3, sm.stageClaims[S.stageDef.id] | 0));
          var newStars = sm.stages[S.stageDef.id].stars | 0;
          if(newStars > claimed0 && !serverStage){
            var prevXp = Math.max(0, Math.floor(Number(sm.stageXp) || 0));
            var diff = claimStageReward(S.stageDef, claimed0, newStars, b);
            sm.stageClaims[S.stageDef.id] = newStars;
            sm.stageXp = prevXp + (diff ? (diff.xpBonus | 0) : 0);
          }
        }
      }
    }
    b.lastRun = S.currentRun;
    var ok = Link().write(b, baseline);
    /* 저장 실패 → 별·지급 원장도 되돌림(다시 정산할 때 같은 차액을 다시 계산해 넣는다) */
    if(!ok && claimSm && undo) Object.assign(claimSm, undo);
    if(!ok && serverStage) releaseCloudHold(false);
    refreshBag();
    if(!ok){ S.settling = true; return false; }
    try{ localStorage.removeItem(runKey()); }catch(e){}
    return true;
  }

  /* ---------------- 시작 · 쉼터 ---------------- */
  /* 스테이지 시작 옵션 { mode:'normal'|'abyss', stageId } → 스테이지 정의. 없거나 무효면 null(무한모드). */
  function resolveStageDef(opts){
    if(!opts || opts.mode === 'endless' || opts.mode === '무한') return null;
    var MS = Stages();
    if(!MS) return null;
    var id = opts.stageId || opts.id || null;
    if(id){
      var st = MS.getStage(id);
      if(!st) return null;                        /* 없는 stageId → 무한모드로 안전 폴백 */
      if(opts.mode && opts.mode !== st.mode) return null;
      return st;
    }
    if(opts.mode === 'normal' || opts.mode === 'abyss') return MS.listByMode(opts.mode)[0] || null;
    return null;
  }
  function begin(fresh, opts){
    if(S.settling) return;
    /* 🗺️ 스테이지 판(탐험·심연) — 옵션이 없으면 기존 그대로 무한모드(100% 호환) */
    var stDef = resolveStageDef(opts);
    S.stageDef = stDef; S.mode = stDef ? stDef.mode : 'endless';
    S.stageId = stDef ? stDef.id : null; S.stageZone = stDef ? stDef.zone : null;
    S.revived = false; S.rescue = false; S.stageOutcome = null; S.hudKeep = false; S.hud = null;
    S.currentRun = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    S.waiting = false; S.milestonePaid = false;
    if(fresh) S.seed = 1 + Math.floor(Math.random() * 2147483646);
    S.active = U.party.slice();
    saveParty();                        /* 탐험 시작 시 고른 탐험대를 마지막 편성으로 저장 */
    S.practice = !fresh;
    S.bonus = sum(S.active);
    S.bonus[7] = {};
    S.active.forEach(function(id){
      var a = equipped(id);
      if(a && a.t === 7) S.bonus[7][talentOf(id)] = D.ACC[7].scales[a.lv];
    });
    S.team = S.active.map(talentOf);
    S.grid = new Map(); S.x = 3; S.y = 0; S.deep = 0; S.loot = 0; S.steps = 0;
    /* ✨ 가구 효과(광산) — 이 판에 쓸 합산값을 시작할 때 한 번 읽는다 */
    S.furn = furnFx();
    /* 스테이지는 시작 에너지 고정(스테이지별) · 무한은 기존 30 + 사파이어·가구 31 */
    var baseEnergy = stDef ? stDef.energy : START_ENERGY;
    S.energy = S.cap = baseEnergy + (S.bonus[6] || 0) + S.furn.start + (window.ClawTools ? window.ClawTools.energy() : 0);
    /* ⛏️ 곡괭이 스탯 — 시작할 때 읽은 값을 그 판 내내 쓴다. 꺼져 있으면 0 */
    S.toolScore = window.ClawTools?.mineScore() || 0;
    S.furn.rainbow = Math.min(100, S.furn.rainbow + (window.ClawTools?.mineLuck() || 0));
    S.used = false; S.armed = false; S.over = false; S.settling = false;
    S.trail = {}; S.limit = 18;
    /* 탐험 시작은 풀충전이 아니라 50% 충전 상태에서 출발한다 */
    S.charge = []; for(var k = 0; k < 12; k++) S.charge.push(Math.floor(need(k) / 2));
    S.rare = 0; S.relic = 0; S.shield = 0; S.lives = 0;
    S.keys = 0; S.web = false; S.lavaTurn = 0;
    S.discount = new Set(); S.discCut = new Map(); S.gate = CAMP_STEP; S.perks = new Array(9).fill(0); S.historyList = [];
    S.grade = 'normal'; S.jumpFree = false; S.colGemFree = false; S.backBonus = 0;
    S.pCut = {};
    /* 🎫 P3 — 서버가 발급한 세션 토큰(스테이지: start_mine_stage_run · 무한: start_mine_run)을 그대로 쓴다.
       없으면(게스트·오프라인·연습) 예전 경로: 스테이지 세션 없음 · 무한은 startScoreSession 이 비동기 발급. */
    var preSess = (opts && typeof opts.session === 'string') ? opts.session : '';
    S.stageSession = stDef ? preSess : '';
    S.stageStartedAt = (stDef && preSess) ? Date.now() : 0;
    S.scoreSession = (!stDef && preSess) ? preSess : '';
    if(!S.scoreSession) startScoreSession();   /* 새 지형(실제 런)만 서버 세션 발급 — 연습은 제외 */
    closeDlg($('mnPanel'));
    sfx('ticket');
    draw('← ↓ → 노란 칸으로 이동해. 위로는 못 돌아가!');
  }

  /* ---------------- 쉼터 오터치 방지 ----------------
     쉼터에 도착하면 강화 카드를 바로 내주지 않고, 먼저 '특수능력 고르기' 보호 화면을 한 번 거친다.
     꾹 누르거나 연타하던 손가락이 쉼터 선택을 그대로 누르지 않도록,
     보호 버튼과 강화 카드 모두 (1) 쉼터가 뜬 뒤·선택지가 열린 뒤 일정 시간이 지나고,
     (2) 기준 시점보다 나중에 새로 누른 포인터(pointerdown)에서 온 탭일 때만 반응한다. */
  var REST_GUARD_MS = 350;
  var REST_ARM_MS = 350;
  var rest = { stage:'closed', shownAt:0, pickAt:0, timer:0, pointers:{}, downAt:0, bound:false };
  var legacyCampStops = 0;
  function nowMs(){ return Date.now(); }
  function restReset(){
    if(rest.timer){ clearTimeout(rest.timer); rest.timer = 0; }
    rest.stage = 'closed'; rest.shownAt = 0; rest.pickAt = 0;
    var guard = $('mnRestGuard'), pick = $('mnRestPick');
    if(guard){ guard.hidden = false; guard.classList.remove('ready'); }
    if(pick){ pick.hidden = true; pick.classList.remove('ready'); }
  }
  function restPaint(){
    var guard = $('mnRestGuard'), pick = $('mnRestPick');
    if(rest.stage === 'guard'){
      if(guard){ guard.hidden = false; guard.classList.toggle('ready', nowMs() >= rest.shownAt + REST_GUARD_MS); }
      if(pick){ pick.hidden = true; pick.classList.remove('ready'); }
    } else if(rest.stage === 'pick'){
      if(guard){ guard.hidden = true; guard.classList.remove('ready'); }
      if(pick){ pick.hidden = false; pick.classList.toggle('ready', nowMs() >= rest.pickAt + REST_ARM_MS); }
    } else {
      if(guard){ guard.hidden = false; guard.classList.remove('ready'); }
      if(pick){ pick.hidden = true; pick.classList.remove('ready'); }
    }
  }
  function restTimer(ms, fn){
    if(rest.timer){ clearTimeout(rest.timer); rest.timer = 0; }
    rest.timer = setTimeout(function(){ rest.timer = 0; fn(); }, ms);
  }
  function restPointerHeld(){
    for(var id in rest.pointers) if(rest.pointers[id]) return true;
    return false;
  }
  /* since(기준 시점) 이후에 새로 누른 탭이고, 잠금 시간 armMs가 지났을 때만 통과 */
  function restTapReady(e, since, armMs){
    if(restPointerHeld()) return false;
    if(nowMs() - since < armMs) return false;
    if(e && e.detail > 0 && rest.downAt < since) return false;   /* 기준 시점 전에 누른 손가락에서 온 클릭 */
    return true;
  }
  function bindRestPointers(){
    if(rest.bound) return;
    rest.bound = true;
    document.addEventListener('pointerdown', function(e){
      rest.pointers[e.pointerId] = true;
      rest.downAt = nowMs();
    }, true);
    var release = function(e){ delete rest.pointers[e.pointerId]; };
    document.addEventListener('pointerup', release, true);
    document.addEventListener('pointercancel', release, true);
    /* 창을 벗어나 손을 떼면 pointerup 이 오지 않을 수 있다 — 누른 손가락 상태를 비운다 */
    window.addEventListener('blur', function(){ rest.pointers = {}; });
  }
  function openRestPick(e){
    if(rest.stage !== 'guard') return;
    if(!restTapReady(e, rest.shownAt, REST_GUARD_MS)) return;
    rest.stage = 'pick'; rest.pickAt = nowMs();
    restPaint();
    restTimer(REST_ARM_MS, function(){
      if(rest.stage === 'pick'){
        rest.pickAt = Math.min(rest.pickAt, nowMs() - REST_ARM_MS);
        var pick = $('mnRestPick'); if(pick) pick.classList.add('ready');
      }
    });
    sfx('tap');
  }
  function closeRest(){
    restReset();
    closeDlg($('mnRest'));
  }

  function camp(resuming){
    if(isStageRun()) return;               /* 스테이지 판은 쉼터 없음 */
    var dlg = $('mnRest');
    var stops = resuming ? (legacyCampStops || (S.gate - CAMP_STEP) || S.deep) : S.gate;
    legacyCampStops = 0;
    if(!resuming) S.gate += CAMP_STEP;
    S.waiting = true;
    checkpoint();
    $('mnCamp').textContent = '🏕️ ' + stops + ' m 쉼터' +
      (stops === CAMP_STEP && milestoneDue() ? ' · 귀환 시 🌈 +1' : '');
    var ids = D.BOOSTS.map(function(_, k){ return k; })
      .filter(function(k){ return (S.perks[k] || 0) < BOOST_CAPS[k]; });
    ids.sort(function(a, b){ return roll(a, stops, 17) - roll(b, stops, 17); });
    var cards = ids.slice(0, 3);
    /* 남은 강화가 3종보다 적거나 하나도 없으면 보양식 카드를 함께 내준다 — 쉼터에서 막히지 않게 */
    if(cards.length < 3) cards.push(FALLBACK_BOOST);
    $('mnCards').innerHTML = cards.map(function(k){
      if(k === FALLBACK_BOOST){
        return '<button type="button" class="mn-boost mn-boost-fallback" data-boost="' + FALLBACK_BOOST + '">' +
          '<span class="mn-boost-emoji" aria-hidden="true">🍲</span>' +
          '<span><b>따뜻한 보양식</b><small>에너지 +' + FALLBACK_HEAL + ' 회복</small></span></button>';
      }
      return '<button type="button" class="mn-boost" data-boost="' + k + '">' +
        '<img src="' + D.BOOSTS[k].icon + '" alt="" draggable="false" decoding="async">' +
        '<span><b>' + esc(D.BOOSTS[k].name) + '</b><small>' + esc(D.BOOSTS[k].desc) + '</small></span></button>';
    }).join('');
    /* 강화 카드는 바로 활성화하지 않고 보호 화면(1번 터치)부터 — 연타 중 오터치 방지 */
    rest.stage = 'guard'; rest.shownAt = nowMs(); rest.pickAt = 0;
    restPaint();
    restTimer(REST_GUARD_MS, function(){
      if(rest.stage === 'guard'){
        rest.shownAt = Math.min(rest.shownAt, nowMs() - REST_GUARD_MS);
        var guard = $('mnRestGuard'); if(guard) guard.classList.add('ready');
      }
    });
    if(!dlg.open) dlg.showModal();
  }
  function chooseBoost(k, e){
    if(!S.waiting || rest.stage !== 'pick') return;
    if(!restTapReady(e, rest.pickAt, REST_ARM_MS)) return;
    if(k === FALLBACK_BOOST){
      S.waiting = false;
      S.energy = Math.min(S.cap, S.energy + FALLBACK_HEAL);
      closeRest();
      sfx('drop');
      finish('따뜻한 보양식 — 에너지 +' + FALLBACK_HEAL);
      return;
    }
    if((S.perks[k] || 0) >= BOOST_CAPS[k]) return;   /* 이미 상한에 닿은 강화 */
    S.waiting = false;
    S.perks[k]++;
    S.historyList.push(k);
    if(k === 1){ S.cap += 10; S.energy += 10; }
    if(k === 4) S.energy = Math.min(S.cap, S.energy + 15);
    if(k === 5){ S.limit -= 1; S.charge = S.charge.map(function(n, kk){ return Math.min(need(kk), n); }); }
    if(k === 8) S.lives++;
    closeRest();
    sfx('drop');
    finish(D.BOOSTS[k].name + ' 적용!');
  }

  /* ---------------- 편성 대화상자 ---------------- */
  function closeDlg(dlg){ if(dlg && dlg.open) dlg.close(); }

  /* 재능 아래 배너 — 고른 재능의 아이콘·이름·효과 설명을 바로 읽게.
     '전체'일 때는 배너를 띄우지 않는다: 바로 위 3칸이 이미 각 인형의 재능을 적고 있어서
     같은 내용을 한 번 더 쌓으면 인형 목록이 그만큼 좁아진다(2026-12-18 가독성 개선). */
  function paintChipNote(){
    var host = $('mnChipNote');
    if(!host) return;
    var k = U.filter === 'all' ? NaN : Number(U.filter), t = D.TALENTS[k];
    if(!t){ host.hidden = true; host.innerHTML = ''; return; }
    host.hidden = false;
    host.className = 'mn-chip-note on';
    host.innerHTML = '<img src="' + t.icon + '" alt="">' +
      '<span class="mn-chip-note-txt"><b>' + esc(t.name) + '</b><em>' + esc(t.desc) + '</em></span>';
  }

  /* 준비 화면의 장신구 합산 효과 — 지금 고른 탐험대에 실제로 적용될 수치(감쇠 포함)를 보여 주고,
     같은 종류 중복 착용 감쇠(100% · 60% · 40%) 안내를 함께 붙인다.
     2026-12-22 시은 님 요청: 인형 목록이 넓게 보이도록 기본은 접힘 — 한 줄 머리(제목 + 요약 칩 + ▸)만
     보이고, 누르면 배지·안내가 펼쳐진다(다시 누르면 접힘). */
  var bonusExpanded = false;
  function bonusSummary(eff, amCount, furnCount){
    var parts = [];
    if(eff[6]) parts.push('시작 에너지 +' + fmtBonus(eff[6]));
    if(eff[8]) parts.push('일반 원석 추가 +' + fmtBonus(eff[8]) + '%');
    if(eff[9]) parts.push('일반 버섯 회복 +' + fmtBonus(eff[9]));
    if(eff[10]) parts.push('광산 경험치 +' + fmtBonus(eff[10]) + '%');
    if(eff[11]) parts.push('광산 점수 +' + fmtBonus(eff[11]) + '%');
    if(amCount) parts.push('자수정 팔찌 ' + amCount + '명');
    if(furnCount) parts.push('가구 효과 ' + furnCount + '개');
    return parts.join(' · ');
  }
  function bonusHTML(ids){
    var eff = sum(ids), chips = [], am = [];
    if(eff[6]) chips.push('<span class="mn-bonus-chip">시작 에너지 +' + fmtBonus(eff[6]) + '</span>');
    if(eff[8]) chips.push('<span class="mn-bonus-chip">일반 원석 추가 +' + fmtBonus(eff[8]) + '%</span>');
    if(eff[9]) chips.push('<span class="mn-bonus-chip">일반 버섯 회복 +' + fmtBonus(eff[9]) + '</span>');
    if(eff[10]) chips.push('<span class="mn-bonus-chip">광산 경험치 +' + fmtBonus(eff[10]) + '%</span>');
    if(eff[11]) chips.push('<span class="mn-bonus-chip">광산 점수 +' + fmtBonus(eff[11]) + '%</span>');
    (ids || []).forEach(function(id){
      var a = equipped(id);
      if(!a || a.t !== 7) return;                        /* 자수정 팔찌 — 감쇠 없이 착용자별 적용 */
      var k = talentOf(id);
      am.push('<span class="mn-bonus-chip amethyst">본인 충전 −' + fmtBonus(D.ACC[7].scales[a.lv] || 0) + '칸 · ' + esc(D.TALENTS[k].name) + '</span>');
    });
    var all = chips.concat(am);
    var fc = furnChips();
    var sumTxt = bonusSummary(eff, am.length, fc.length);
    var sumChip = sumTxt
      ? '<span class="mn-bonus-chip sum">' + esc(sumTxt) + '</span>'
      : '<span class="mn-bonus-chip none">장신구 효과 없음</span>';
    return '<button type="button" class="mn-bonus-toggle" id="mnBonusToggle" aria-expanded="' +
        (bonusExpanded ? 'true' : 'false') + '" aria-controls="mnBonusBody" aria-label="' +
        (bonusExpanded ? '장신구 합산 효과 접기' : '장신구 합산 효과 펼치기') + '">' +
        '<span class="mn-bonus-head"><i aria-hidden="true">💍</i><span>장신구 합산 효과</span></span>' +
        '<span class="mn-bonus-sum">' + sumChip + '</span>' +
        '<span class="mn-bonus-caret" aria-hidden="true">' + (bonusExpanded ? '▾' : '▸') + '</span>' +
      '</button>' +
      '<div class="mn-bonus-body" id="mnBonusBody"' + (bonusExpanded ? '' : ' hidden') + '>' +
        '<div class="mn-bonus-chips">' +
        (all.length ? all.join('') : '<span class="mn-bonus-chip none">장신구 효과 없음</span>') +
        '</div>' +
        '<p class="mn-bonus-note">같은 종류의 장신구를 여러 인형이 착용하면 효과가 큰 순서대로 100% · 60% · 40%만 적용돼요</p>' +
        (am.length ? '<p class="mn-bonus-note">자수정 팔찌는 착용한 인형마다 따로 적용돼요 · 패시브 재능 제외 · 충전 하한 6칸(치유·수호천사 12칸)</p>' : '') +
        furnBonusHTML(fc) + toolBonusHTML() +
      '</div>';
  }
  /* ⛏️ 곡괭이 스탯 — 도구 화면이 켜져 있을 때만 */
  function toolBonusHTML(){
    var T = window.ClawTools;
    if(!T || !T.on) return '';
    var chips = [['시작 에너지 +', T.energy(), ''], ['광산 점수 +', T.mineScore(), '%'], ['무지개 전환 +', T.mineLuck(), '%p']]
      .filter(function(c){ return c[1]; })
      .map(function(c){ return '<span class="mn-bonus-chip furn">' + c[0] + fmtBonus(c[1]) + c[2] + '</span>'; });
    return chips.length ? '<p class="mn-bonus-head"><i aria-hidden="true">⛏️</i><span>곡괭이</span></p><div class="mn-bonus-chips">' + chips.join('') + '</div>' : '';
  }

  /* ✨ 가구 효과(광산) — 마이룸 '가구 효과' 슬롯에 담은 광산 가구가 있으면 합산값을 보여 준다 */
  function furnChips(){
    var f = furnFx(), chips = [];
    if(f.start) chips.push('<span class="mn-bonus-chip furn">광산 시작 에너지 +' + f.start + '</span>');
    if(f.ore) chips.push('<span class="mn-bonus-chip furn">광산 원석 추가 +' + fmtBonus(f.ore) + '%</span>');
    if(f.rainbow) chips.push('<span class="mn-bonus-chip furn">무지개 전환 +' + fmtBonus(f.rainbow) + '%p</span>');
    if(f.relic) chips.push('<span class="mn-bonus-chip furn">수상한 알 유물 +' + fmtBonus(f.relic) + '%p</span>');
    return chips;
  }
  function furnBonusHTML(fc){
    var chips = fc || furnChips();
    if(!chips.length) return '';
    return '<p class="mn-bonus-head"><i aria-hidden="true">✨</i><span>가구 효과 (광산)</span></p>' +
      '<div class="mn-bonus-chips">' + chips.join('') + '</div>';
  }
  /* 펼침/접힘 — #mnBonus 상자만 다시 그린다(아래 인형 목록 #mnPick 스크롤은 그대로).
     i18n 이 aria-label 같은 속성의 원문을 요소별로 기억하므로, 속성까지 새로 번역되도록 통째로 다시 그린다. */
  function setBonusOpen(open){
    bonusExpanded = !!open;
    var host = $('mnBonus'); if(!host) return;
    var hadFocus = document.activeElement && document.activeElement.id === 'mnBonusToggle';
    host.innerHTML = bonusHTML(U.party);
    host.classList.toggle('open', bonusExpanded);
    if(hadFocus){
      var btn = $('mnBonusToggle');
      if(btn){ try { btn.focus({ preventScroll:true }); } catch(e){ btn.focus(); } }
    }
  }

  function paintPanel(){
    var slots = [0, 1, 2].map(function(i){
      var id = U.party[i];
      if(!id){
        return '<div class="mn-slot"><span>＋</span><span>인형을 골라 주세요</span></div>';
      }
      var k = talentOf(id);
      var lv = awOf(id);
      return '<div class="mn-slot filled' + (lv ? ' awake lv' + lv : '') + '">' +
        '<button type="button" class="mn-slot-x" data-remove="' + i + '" aria-label="' + esc(dollName(id)) + ' 빼기">×</button>' +
        '<img src="assets/dolls/' + esc(id) + '.png" alt="" draggable="false">' +
        '<b>' + esc(dollName(id)) + awBadge(lv) + '</b>' +
        '<span class="mn-talent-mini"><img src="' + talentIcon(k) + '" alt="">' + esc(D.TALENTS[k].name) + '</span>' +
        '<span class="mn-slot-tag">' + esc(statOf(k, lv, dollStars(id) || 1)) + '</span>' +
        accTag(id, 'mn-slot-acc', true, true) +
        '</div>';
    }).join('');
    $('mnSlots').innerHTML = slots;
    var bonusHost = $('mnBonus');
    if(bonusHost){
      bonusHost.innerHTML = bonusHTML(U.party);
      bonusHost.classList.toggle('open', bonusExpanded);
    }

    var chips = [{ id:'all', name:'전체', icon:'' }].concat(D.TALENTS.map(function(t, k){
      return { id:String(k), name:t.name, icon:t.icon };
    })).map(function(c){
      return '<button type="button" class="mn-chipbtn' + (U.filter === c.id ? ' on' : '') + '" data-chip="' + c.id + '">' +
        (c.icon ? '<img src="' + c.icon + '" alt="">' : '') + esc(c.name) + '</button>';
    }).join('');
    $('mnChips').innerHTML = chips;
    paintChipNote();

    var q = U.search.trim();
    var list = available().filter(function(d){
      if(U.filter !== 'all' && String(d.talent) !== U.filter) return false;
      if(q && (d.name + ' ' + D.TALENTS[d.talent].name).indexOf(q) < 0) return false;
      return true;
    });
    /* 고른 인형을 맨 위로 */
    list.sort(function(a, b){
      return (U.party.indexOf(b.id) >= 0 ? 1 : 0) - (U.party.indexOf(a.id) >= 0 ? 1 : 0);
    });
    /* 카드 한 장에 이름 / 재능·별 / 지금 내 수치 / 재능 설명 — 각각 한 줄로 또렷하게.
       다음 각성 미리보기(→)는 카드에서 뺐다(공방 '인형 각성' 탭에서 본다). */
    $('mnPick').innerHTML = list.length ? list.slice(0, 200).map(function(d){
      var k = d.talent, on = U.party.indexOf(d.id) >= 0, lv = awOf(d.id);
      var stars = '★'.repeat(Math.min(4, d.stars || 0));
      return '<button type="button" class="mn-card' + (on ? ' on' : '') + (lv ? ' awake lv' + lv : '') + '" data-pick="' + esc(d.id) + '">' +
        '<img class="mn-card-face" src="assets/dolls/' + esc(d.id) + '.png" alt="" draggable="false" decoding="async">' +
        '<span class="mn-card-txt"><b>' + esc(d.name) + awBadge(lv) + '</b>' +
        '<small><img src="' + talentIcon(k) + '" alt=""><span class="mn-card-tal">' + esc(D.TALENTS[k].name) + '</span>' +
          '<em class="mn-card-star">' + stars + '</em></small></span>' +
        '<span class="mn-card-stat">' + esc(statOf(k, lv, d.stars || 1)) + '</span>' +
        '<span class="mn-card-desc">' + esc(D.TALENTS[k].desc) + '</span>' +
        accTag(d.id, 'mn-card-acc', true, true) +
        (d.owned ? '' : '<span class="mn-card-trial">체험 인형</span>') +
        '</button>';
    }).join('') : '<p class="mn-empty">조건에 맞는 인형이 없어요</p>';

    $('mnStart').disabled = U.party.length !== 3;
    $('mnSame').disabled = U.party.length !== 3 || !S.seed;
    var rescue = !!(S.rescue && !S.settling);
    /* 부활 제안이면 편성표(인형 검색·재능 칩·3마리 그리드)를 숨기고 핵심 부활 카드만 작게 (css/mine.css .is-rescue) */
    var panel = $('mnPanel');
    if(panel) panel.classList.toggle('is-rescue', rescue);
    /* 부활을 제안하는 창에서는 같은 지형 시작을 숨긴다 — 아직 정산하지 않은 원석을 잃지 않게 */
    $('mnSame').hidden = !S.seed || S.settling || rescue;
    /* 지금 고른 3마리는 바로 위 3칸에 이름이 다 있으니, 여기엔 진행만 짧게 적는다 */
    $('mnInfo').textContent = U.party.length
      ? '(' + U.party.length + '/3) · 같은 재능은 교체'
      : '재능 3종을 골고루 넣으면 탐험에 유리해요';

    /* 정산 내역은 #mnSummary 팝업이 맡고, 이 화면은 새 탐험 준비에만 집중한다 */
    var result = '';
    if(S.settling){
      result = '<span>정산을 저장하지 못했어요. 다시 시도하거나 광산을 다시 열어 주세요.</span>';
    } else if(rescue){
      result = byDia() ? '<span>이 자리에서 이어서 캘 수 있어요</span>' : '<span>광고를 보면 이 자리에서 이어서 캘 수 있어요</span>';
    } else if(S.seed){
      var tail = S.deep + ' m · ' + ORE + ' ' + S.loot + ' · 🌈 ' + S.rare + (S.relic ? ' · 🏺 ' + S.relic : '');
      if(S.practice) tail += ' · 연습 지형 (보상 없음)';
      result = '<span>지난 탐험</span> <b>' + tail + '</b>';
    } else if(!bag().first25){
      result = '<span>첫 25m 도달 후 정산하면 무지개 원석 1개를 더 받아요!</span>';
    }
    $('mnResult').innerHTML = result;
    $('mnPanelTitle').textContent = rescue ? '⚡ 행동력 소진'
      : ((S.over && S.seed) ? '새 탐험 준비' : '탐험대 편성');
    $('mnStart').textContent = S.seed ? (S.over ? '새 지형' : '새로 시작') : '탐험 시작';

    /* 행동력 소진 창은 부활이나 정산으로만 끝난다 — 닫고 나가면 이번 판 별·원석이 정산되지 않는다 */
    $('mnPanelClose').hidden = rescue;
    $('mnSettle').hidden = S.over && !rescue;
    $('mnSettle').disabled = rescue && !!S.reviving;
    /* 🗺️ 스테이지 판 HUD 별 강조 — 1★ '1★ 달성 · 정산' 은은한 강조 · 3★ '클리어 정산' 뚜렷한 강조 */
    var settleEmph = (!S.over && !S.settling) ? stageSettleEmphasis() : null;
    $('mnSettle').className = 'mn-btn ghost' + (settleEmph ? ' ' + settleEmph.cls : '');
    $('mnSettle').textContent = S.settling ? '정산 다시 시도' : (settleEmph ? settleEmph.text : '정산하고 귀환');
    $('mnResume').hidden = S.over || S.settling;
    $('mnStart').hidden = S.settling || rescue;
    $('mnForge').hidden = S.settling;
    /* 📺 광고 부활 버튼 — 부활 제안 중에만 보인다 */
    var rv = $('mnRevive');
    if(rv && byDia()){
      var ri = window.ClawDiaShop ? window.ClawDiaShop.reviveInfo() : { price:20, left:0, limit:5, dia:0 };
      rv.hidden = !rescue;
      rv.className = 'mn-btn dia';
      rv.disabled = !!S.reviving || !reviveReady();
      rv.innerHTML = '<img src="assets/ui/currency/diamond.png" alt="다이아"><b>' + ri.price + '</b> <span>부활 · ⚡ +20</span> <small>보유 ' + ri.dia + '</small>';
      rv.title = '한 판에 1번, 하루 ' + ri.limit + '번까지 부활할 수 있어요';
    } else if(rv){
      var ads = window.ClawAds;
      var left = ads ? ads.remaining('revive') : 0;
      var cap = ads ? ads.limit('revive') : 5;
      rv.hidden = !rescue;
      rv.disabled = !!S.reviving || !(ads && ads.can('revive'));
      rv.textContent = '📺 광고 보고 부활 · ⚡ +20 (오늘 ' + left + '/' + cap + ')';
      rv.title = '한 판에 1번, 하루 ' + cap + '번까지 부활할 수 있어요';
    }
  }

  function openPanel(){
    bonusExpanded = false;                 /* 편성 화면을 열면 합산 효과는 접힌 채로 — 인형 목록부터 넓게 */
    if(!U.party.length) restoreParty();
    if(U.party.length){
      var clean = sanitizeParty(U.party);
      if(clean.join('|') !== U.party.join('|')){ U.party = clean; saveParty(); }
    }
    paintPanel();
    var dlg = $('mnPanel');
    if(!dlg.open) dlg.showModal();
  }

  /* ---------------- 🏆 광산 점수제 · 프리시즌 랭킹 서버 연동 ----------------
     · 실제 런(새 지형 begin(true))만 서버 세션을 발급받는다 — 연습(S.practice · '같은 지형')은 호출·제출 모두 제외.
     · 점수 = 깊이×2 + 일반 원석×2 + 무지개×20 + 유물×30 (+ 시작 시 서버가 고정한 점수 장신구 보너스).
     · mine.js 종료 요약({deep, loot, rare, relic}) → {depth, ore, rainbow, relic} 매핑은 ClawMineScore.fromMineSummary.
       (loot = 상자 보석을 포함한 일반 원석 합계 — 어댑터 정의대로 ore 로 그대로 넘긴다)
     · 서버 응답을 못 받어도 게임 흐름은 막지 않는다 — 결과 화면엔 로컬 계산 점수를 먼저 보여 준다. */
  function cloudApi(){ return window.ClawCloud || null; }
  function cloudAcc(){ var c = cloudApi(); return (c && c.account) ? c.account : null; }
  /* 광산 경험치(t=10 · 가넷 귀걸이) / 광산 점수(t=11 · 토파즈 브로치) 보너스 %
     시작(begin) 때 sum() 으로 고정한 S.bonus 를 쓰고, 예전 체크포인트처럼 없으면 장착 목록에서 다시 계산한다. */
  /* 점수(11)에는 이 판을 시작할 때의 곡괭이 스탯을 더한다 — 서버 세션의 점수 보너스와 같은 값이어야 한다 */
  function accBonusPct(type){ return ownAccPct(type) + (type === 11 ? S.toolScore || 0 : 0); }
  function ownAccPct(type){
    if(S.bonus && S.bonus[type] != null && isFinite(Number(S.bonus[type]))) return Number(S.bonus[type]);
    var M = window.ClawMineScore;
    if(!M) return 0;
    var def = D.ACC[type];
    if(!def) return 0;
    var items = (bag().items || []), vals = [];
    S.active.forEach(function(id){
      items.forEach(function(it){
        if(it && it.owner === id && (it.t | 0) === type){
          var lv = Math.max(0, Math.min(5, it.lv | 0));
          vals.push((def.scales && def.scales[lv]) || 0);
        }
      });
    });
    return M.decayedBonusPct(vals);
  }
  function startScoreSession(){
    S.scoreSession = '';
    if(S.practice) return;
    if(S.stageDef) return;                 /* 🗺️ 스테이지 판은 무한 랭킹(mine_runs) 세션을 받지 않는다 — P3 에서 submit_mine_stage_run 로 제출 */
    var c = cloudApi(), acc = cloudAcc();
    if(!acc || !c || !c.rpcRaw) return;
    var run = S.currentRun;
    c.rpcRaw('start_mine_run', { p_player_id:acc.id, p_token:acc.token }).then(function(r){
      if(r && r.ok && typeof r.data === 'string' && r.data.length >= 16 && S.currentRun === run && !S.practice){
        S.scoreSession = r.data;
      }
    }).catch(function(){});
  }
  function submitScoreRun(d){
    if(!d || d.practice) return;
    var M = window.ClawMineScore;
    var base = M ? M.fromMineSummary(d) : { depth:d.deep, ore:d.loot, rainbow:d.rare, relic:d.relic };
    var basePts = M ? M.baseScore(base)
      : Math.max(0, ((base.depth|0)*2 + (base.ore|0)*2 + (base.rainbow|0)*20 + (base.relic|0)*30));
    /* 2026-12-23 확정: t=11 토파즈 브로치 = 점수 보너스 · t=10 가넷 귀걸이 = 경험치 보너스
       2026-12-25 변경: 광산 XP = 기본 점수(토파즈 전) ÷ 50 × (1 + 가넷%) — 0점은 0 XP */
    d.score = M ? M.finalScore(base, accBonusPct(11))
      : Math.floor(basePts * (1 + accBonusPct(11) / 100));
    d.xp = M ? M.mineXp(basePts, accBonusPct(10))
      : (basePts > 0 ? Math.round((basePts / 50) * (1 + accBonusPct(10) / 100) * 100) / 100 : 0);   /* 서버와 같은 공식 — 응답 실패 시에도 이 값을 보여 준다 */
    d.xpPending = true;
    /* 🗺️ 스테이지 판(탐험·심연)은 무한 랭킹(mine_runs)에 넣지 않는다.
       🎫 P3: 로그인 + 서버 세션(stageSession)이 있으면 submit_mine_stage_run 이 별·최초 보상·XP 를 서버에서 확정한다.
       게스트·오프라인(세션 없음)은 예전처럼 로컬 정산 결과만 보여 준다. */
    if(d.mode === 'normal' || d.mode === 'abyss'){
      if(serverAcc() && S.stageSession){
        submitStageRun(d);
        return;
      }
      d.xpPending = false; d.stageLocal = true;
      releaseCloudHold(true);
      return;
    }
    var c = cloudApi(), acc = cloudAcc(), tok = S.scoreSession || '';
    S.scoreSession = '';
    if(!acc || !c || !c.rpcRaw || !tok){
      d.xpPending = false; d.offline = true;
      return;
    }
    c.rpcRaw('submit_mine_run', {
      p_player_id:acc.id, p_token:acc.token, p_session_token:tok,
      p_depth:base.depth | 0, p_ore:base.ore | 0, p_rainbow:base.rainbow | 0, p_relic:base.relic | 0
    }).then(function(r){
      d.xpPending = false;
      if(r && r.ok && r.data != null && isFinite(Number(r.data))){
        d.score = Math.floor(Number(r.data)); d.submitted = true;
      } else {
        d.submitFailed = true;
      }
      if(S.summary === d) paintSummary(d);
      if(window.ClawLevelUI && window.ClawLevelUI.refresh) window.ClawLevelUI.refresh();
    }).catch(function(){
      d.xpPending = false; d.submitFailed = true;
      if(S.summary === d) paintSummary(d);
    });
  }

  /* ---------------- 🎫 P3: 서버 단일 입장권 풀 · 스테이지/무한 판 RPC -------------
     · 로그인 유저: 허브에 들어올 때마다 get_mine_tickets 로 서버 입장권 {day, count} 를 맞춘다.
     · 스테이지 시작: start_mine_stage_run 이 (tickets_enforced=true 이면) 1장을 차감하고 세션 토큰을 발급한다.
     · 스테이지 정산: submit_mine_stage_run 이 별·최초 클리어 보상·XP 를 서버에서 확정한다.
     · 무한모드 시작: start_mine_run 이 1장 차감 + 세션 토큰 → 정산은 기존 submit_mine_run 그대로.
     · 비로그인(게스트)·오프라인·RPC 실패는 예전 로컬 경로로 안전하게 내려간다(크래시 0). */
  function serverAcc(){
    var c = cloudApi(), acc = cloudAcc();
    if(!c || !c.rpcRaw || !acc || !acc.id || !acc.token) return null;
    return acc;
  }
  /* 서버가 확정한 입장권 {day, count} → 기기 사본(state.mine.tickets)에 반영 */
  function applyServerTickets(t){
    var MS = Stages(), m = mineState();
    if(!MS || !m || !t || typeof t !== 'object') return null;
    var n = Math.floor(Number(t.count));
    if(!isFinite(n) || n < 0) return null;
    var day = (typeof t.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.day)) ? t.day : (MS.kstDay ? MS.kstDay() : '');
    var prev = m.tickets || {};
    m.tickets = MS.normalizeTickets({ day: day, count: n }, null);
    if(prev.day !== m.tickets.day || prev.count !== m.tickets.count){ try{ Link().save(); }catch(e){} }
    paintHubTickets();
    return m.tickets;
  }
  var tkSyncAt = 0, tkSyncP = null;
  function syncTickets(force){
    var acc = serverAcc(), c = cloudApi();
    if(!acc) return null;
    if(!force && Date.now() - tkSyncAt < 8000) return tkSyncP;
    if(tkSyncP) return tkSyncP;
    tkSyncP = c.rpcRaw('get_mine_tickets', { p_player_id: acc.id, p_token: acc.token }).then(function(r){
      tkSyncP = null;
      if(!r || !r.ok || !r.data || typeof r.data !== 'object') return null;
      if(!isFinite(Number(r.data.count))) return null;
      tkSyncAt = Date.now();
      applyServerTickets(r.data);
      return r.data;
    }).catch(function(){ tkSyncP = null; return null; });
    return tkSyncP;
  }
  /* 서버 오류 문구 → 사용자 안내 */
  function serverErrKind(err){
    var e = String(err || '');
    if(/no ticket/i.test(e)) return 'no-ticket';
    if(/abyss locked/i.test(e)) return 'abyss-locked';
    if(/stage locked/i.test(e)) return 'stage-locked';
    if(/unknown stage/i.test(e)) return 'unknown-stage';
    if(/too short/i.test(e)) return 'too-short';
    return 'other';
  }
  function sayServerErr(kind){
    if(kind === 'no-ticket'){
      toast('오늘 입장권을 다 썼어요 · 상점에서 입장권을 받아 보세요');
      openShopAdRewards();
    } else if(kind === 'abyss-locked'){
      toast('탐험 30판을 모두 클리어하면 열려요');
    } else if(kind === 'stage-locked'){
      toast('앞 스테이지를 먼저 클리어해 주세요');
    } else if(kind === 'unknown-stage'){
      toast('알 수 없는 스테이지예요');
    }
  }
  /* 스테이지 정산 RPC — 응답의 서버 확정값(별·보상·XP·firstClear)을 결과에 반영하고 기기 상태에 미러한다 */
  function submitStageRun(d){
    var c = cloudApi(), acc = serverAcc();
    var tok = S.stageSession || '';
    if(!c || !acc || !tok){ d.xpPending = false; d.stageLocal = true; releaseCloudHold(); return; }
    d.xpPending = true; d.stageLocal = false;
    var attempt = 0, done = false;
    var safety = setTimeout(function(){ if(!done){ releaseCloudHold(); } }, 15000);
    function finish(r, data){
      done = true; clearTimeout(safety);
      if(data && typeof data === 'object' && data.ok !== false && data.stageId){
        onStageSubmitted(d, data);
        return;
      }
      var kind = serverErrKind(r && r.error);
      if(kind === 'too-short' && attempt < 2){
        attempt++;
        setTimeout(fire, 4000);
        return;
      }
      d.xpPending = false; d.submitFailed = true;
      releaseCloudHold(true);
      if(S.summary === d) paintSummary(d);
    }
    function fire(){
      c.rpcRaw('submit_mine_stage_run', {
        p_player_id: acc.id, p_token: acc.token, p_session_token: tok,
        p_depth: Math.max(0, d.deep | 0), p_ore: Math.max(0, d.loot | 0),
        p_rainbow: Math.max(0, d.rare | 0), p_relic: Math.max(0, d.relic | 0),
        p_revived: !!d.revived
      }).then(function(r){
        finish(r, r && r.ok ? r.data : null);
      }).catch(function(){ finish(null, null); });
    }
    /* 서버 제출 가드(시작 20초 뒤만) — 짧은 판은 잠시 기다렸다 제출한다 */
    var wait = S.stageStartedAt ? Math.max(0, 21500 - (Date.now() - S.stageStartedAt)) : 0;
    if(wait > 0) setTimeout(fire, wait); else fire();
  }
  function stageDiffFromServer(st, res){
    var got = Array.isArray(res.firstClear) ? res.firstClear : [];
    var rw = res.rewards || {};
    var from = Math.max(0, Math.min(3, res.prevStars | 0)), to = Math.max(0, Math.min(3, res.stars | 0));
    return {
      from: from, to: to, gainedStars: got,
      reward: { coins: Number(rw.coins) || 0, ore: Number(rw.ore) || 0, cloth: Number(rw.cloth) || 0,
                relic: Number(rw.relic) || 0, rainbow: Number(rw.rainbow) || 0 },
      xpBonus: Number(res.xpFirst) || 0, isZero: got.length === 0
    };
  }
  function onStageSubmitted(d, res){
    d.xpPending = false; d.submitted = true;
    if(isFinite(Number(res.score))) d.score = Math.floor(Number(res.score));
    if(isFinite(Number(res.stars))) d.stars = Math.max(0, Math.min(3, res.stars | 0));
    if(isFinite(Number(res.prevStars))) d.prevStars = Math.max(0, Math.min(3, res.prevStars | 0));
    if(isFinite(Number(res.xp))) d.xp = Number(res.xp);
    d.xpFirst = Number(res.xpFirst) || 0;
    d.revived = !!res.revived;
    d.firstClearDiff = stageDiffFromServer(d.stage || S.stageDef, res);
    applyStageServerResult(res);
    if(S.summary === d) paintSummary(d);
    if(window.ClawLevelUI && window.ClawLevelUI.refresh) window.ClawLevelUI.refresh();
  }
  /* 서버가 확정 지급한 최초 클리어 보상·진행·XP 대기 누계를 이 기기 상태에 미러한다.
     (이 함수가 서버 원장과 기기 사본을 맞춘 뒤 pushSave 로 한 번에 올린다) */
  function applyStageServerResult(res){
    var g = game(), MS = Stages(), m = mineState();
    if(!g || !m) return;
    var rw = res.rewards || {};
    var coins = Math.max(0, Number(rw.coins) || 0), ore = Math.max(0, Number(rw.ore) || 0),
        cloth = Math.max(0, Number(rw.cloth) || 0), relic = Math.max(0, Number(rw.relic) || 0),
        rainbow = Math.max(0, Number(rw.rainbow) || 0);
    try{ if(coins || ore || cloth || rainbow) Link().apply([0, 0, cloth, ore, rainbow, coins]); }catch(e){}
    if(relic) m.relic = Math.max(0, (Number(m.relic) || 0) + relic);
    if(MS && res.stageId){
      if(!m.stages || typeof m.stages !== 'object' || Array.isArray(m.stages)) m.stages = {};
      var rec0 = m.stages[res.stageId] || { stars:0, best:0 };
      m.stages[res.stageId] = {
        stars: Math.max(rec0.stars | 0, Math.max(0, Math.min(3, res.newStars | 0))),
        best: Math.max(rec0.best | 0, Math.max(0, res.best | 0))
      };
      m.stageLast = MS.normalizeStageLast ? MS.normalizeStageLast({ mode: res.mode, id: res.stageId }) : { mode: res.mode, id: res.stageId };
      var c0 = (m.stageClaims && typeof m.stageClaims === 'object' && !Array.isArray(m.stageClaims)) ? (m.stageClaims[res.stageId] | 0) : 0;
      if(!m.stageClaims || typeof m.stageClaims !== 'object' || Array.isArray(m.stageClaims)) m.stageClaims = {};
      m.stageClaims[res.stageId] = Math.max(0, Math.min(3, Math.max(c0, res.newStars | 0)));
      var xf = Math.floor(Number(res.xpFirst) || 0);
      if(xf > 0) m.stageXp = Math.max(0, Math.floor(Number(m.stageXp) || 0) - xf);
    }
    try{ if(g.writeProfile) g.writeProfile(); }catch(e){}
    if(res.player && window.ClawCloud) window.ClawCloud.applyGrant(res.player, { coins:coins, ore:ore, cloth:cloth, relic:relic, rainbow:rainbow, stageXp:Number(res.xpFirst) || 0 });
    releaseCloudHold(true);
    try{ document.dispatchEvent(new CustomEvent('mine:change')); }catch(e){}
    refreshBag();
  }
  /* 제출을 기다리는 동안 잠가 둔 클라우드 저장을 풀고 한 번에 올린다 */
  function releaseCloudHold(push){
    try{ if(Link() && Link().holdCloudSave) Link().holdCloudSave(false); }catch(e){}
    if(push && window.ClawCloud && window.ClawCloud.pushSave){ try{ window.ClawCloud.pushSave(); }catch(e){} }
  }

  /* ---------------- 탐험 정산 팝업 ---------------- */
  function summaryOf(prevBest){
    var best = prevBest || 0;
    var st = S.stageDef || null;
    var out = S.stageOutcome || null;
    return {
      deep:S.deep, best:best, steps:S.steps,
      loot:S.loot, rare:S.rare, relic:S.relic,
      bonus:!!S.milestonePaid, practice:!!S.practice,
      record:!S.practice && S.deep > best,
      zone:D.REGIONS[zone(S.y)],
      team:S.active.slice(),
      /* 🗺️ 스테이지 결과 정보 (P1: 내부 로직·반환값만 — 팝업 UI 는 P2) */
      mode: st ? st.mode : 'endless',
      stageId: st ? st.id : null,
      stageNo: st ? st.no : null,
      stage: st,
      stars: out ? out.stars : 0,
      prevStars: out ? out.prevStars : 0,
      revived: !!S.revived,
      firstClearDiff: out ? out.diff : null
    };
  }
  function countUp(el, to){
    if(!el) return;
    if(FX.reduce || to <= 0){ el.textContent = String(to); return; }
    var n = 0, step = Math.max(1, Math.round(to / 14));
    el.textContent = '0';
    var timer = setInterval(function(){
      n = Math.min(to, n + step);
      el.textContent = String(n);
      if(n >= to) clearInterval(timer);
    }, 34);
  }
  /* 🧮 이번 판 점수 계산 내역 — 항별 실제 기여(깊이 m×2 · 원석×2 · 무지개×20 · 유물×30)를
     한 줄로 보여 준다. 토파즈 브로치(점수 보너스)가 있으면 배수와 버림 결과까지 덧붙인다.
     · 0인 항은 숨기고, 모두 0이면 '깊이 0'만 보여 준다.
     · 마지막 결과는 화면의 '이번 판 점수'(d.score)를 그대로 써서 표시 숫자와 어긋나지 않게 한다. */
  function paintScoreCalc(d){
    var el = $('mnSumCalc');
    if(!el) return;
    if(!d || d.practice){ el.hidden = true; el.innerHTML = ''; return; }
    var n = function(v){ return Math.max(0, Math.floor(Number(v) || 0)); };
    var deep = n(d.deep), ore = n(d.loot), rainbow = n(d.rare), relic = n(d.relic);
    var parts = [];
    if(deep) parts.push('<span>' + esc('깊이 ' + deep + 'm×2=' + fmt(deep * 2)) + '</span>');
    if(ore) parts.push('<span>' + esc('원석 ' + ore + '×2=' + fmt(ore * 2)) + '</span>');
    if(rainbow) parts.push('<span>' + esc('무지개 ' + rainbow + '×20=' + fmt(rainbow * 20)) + '</span>');
    if(relic) parts.push('<span>' + esc('유물 ' + relic + '×30=' + fmt(relic * 30)) + '</span>');
    if(!parts.length) parts.push('<span>' + esc('깊이 0') + '</span>');
    var base = deep * 2 + ore * 2 + rainbow * 20 + relic * 30;
    var html = parts.join('<i>+</i>') + '<i>=</i><b>' + fmt(base) + '</b>';
    var pct = accBonusPct(11);
    if(pct > 0){
      var mult = Math.round((1 + pct / 100) * 1000) / 1000;
      html += '<i>→</i><span>×' + esc(String(mult)) + '</span><i>=</i><b>' +
        esc(d.score == null ? '…' : fmt(Math.max(0, Math.floor(Number(d.score) || 0)))) + '</b>' +
        '<small>' + esc('(소수 버림)') + '</small>';
    }
    el.hidden = false;
    el.innerHTML = html;
  }
  function paintSummary(d){
    var dlg = $('mnSummary');
    if(!dlg || !d) return;
    paintStageSummary(d);
    $('mnSumZone').textContent = d.zone ? d.zone.name : '';
    countUp($('mnSumDepth'), d.deep);
    /* 스테이지 판은 깊이 최고 기록(NEW!·이전 최고)보다 별·점수가 주인공 — 기록 줄은 숨긴다 */
    var stageSum = !!(d.stage && (d.mode === 'normal' || d.mode === 'abyss') && !d.practice);
    $('mnSumNew').hidden = stageSum ? true : !d.record;
    var best = $('mnSumBest');
    if(d.practice || stageSum){
      best.innerHTML = '';
    } else if(d.record){
      best.innerHTML = d.best
        ? '<span>이전 최고</span> <b>' + d.best + ' m</b>'
        : '<span>첫 기록이에요!</span>';
    } else if(d.best > d.deep){
      best.innerHTML = '<b>최고 ' + d.best + ' m</b>';
    } else {
      best.innerHTML = '';   /* 이번 깊이가 최고 기록과 같으면 두 번 쓰지 않는다 */
    }
    var cards = [];
    if(!d.practice){
      if(d.loot > 0) cards.push({ icon:ORE, n:'+' + d.loot, label:'원석' });
      if(d.rare > 0) cards.push({ icon:'🌈', n:'+' + d.rare, label:'무지개 원석' });
      if(d.relic > 0) cards.push({ icon:'🏺', n:'+' + d.relic, label:'유물' });
      if(d.bonus) cards.push({ icon:'🎁', n:'+1', label:'첫 25m 보너스' });
    }
    $('mnSumLoot').innerHTML = cards.length
      ? cards.map(function(c, i){
          return '<li class="mn-sum-card" style="animation-delay:' + (i * 70) + 'ms">' +
            '<i>' + c.icon + '</i><b>' + c.n + '</b><small>' + esc(c.label) + '</small></li>';
        }).join('')
      : '<li class="mn-sum-none"><span>' + (d.practice ? '연습 지형 · 보상 없음' : '이번 탐험엔 보상이 없어요') + '</span></li>';
    /* 🏆 이번 판 점수 · 경험치 (연습 지형은 점수·XP 없음) */
    var srow = $('mnSumScoreRow');
    if(srow){
      srow.hidden = !!d.practice;
      if(!d.practice){
        var art = window.ClawArt;
        if($('mnSumTrophy')) $('mnSumTrophy').innerHTML = art ? art.slot('mineTrophy') : '🏆';
        if($('mnSumXpIco')) $('mnSumXpIco').innerHTML = art ? art.slot('xpIcon') : '✨';
        if($('mnSumScore')) $('mnSumScore').textContent = (d.score == null) ? '…' : fmt(Math.max(0, Math.floor(Number(d.score) || 0)));
        if($('mnSumScoreUnit')) $('mnSumScoreUnit').textContent = isEn() ? 'pts' : '점';
        var xv = (d.xp == null) ? null : (Math.round(Number(d.xp) * 100) / 100);
        if($('mnSumXp')){
          $('mnSumXp').textContent = (xv == null) ? '…' : ('+' + (Math.floor(xv) === xv ? fmt(xv) : xv));
        }
        /* 경험치는 로그인 + 서버 제출 성공 시에만 실제 적립된다 — 상태를 정직하게 나눠 적는다.
           0점(0 XP)은 서버가 _grant_xp 를 호출하지 않으므로 상태도 'XP 없음'으로 적는다. */
        var xst = $('mnSumXpState');
        if(xst){
          var xcls = '', xtxt = '';
          if(xv === 0){ xtxt = 'XP 없음'; xcls = 'off'; }
          else if(d.xpPending){ xtxt = '지급 확인 중…'; }
          else if(d.submitted){ xtxt = '적립 완료'; xcls = 'ok'; }
          else if(d.submitFailed){ xtxt = '제출 실패 (미지급)'; xcls = 'fail'; }
          else if(d.stageLocal){ xtxt = '서버 지급 예정'; xcls = 'off'; }
          else if(d.offline){ xtxt = '로그인 시 지급'; xcls = 'off'; }
          xst.textContent = xtxt;
          xst.className = 'mn-sum-xp-state' + (xcls ? ' ' + xcls : '');
          var xcell = $('mnSumXpCell');
          if(xcell) xcell.classList.toggle('not-yet', !d.submitted && xv !== 0);
        }
      }
    }
    /* 🧮 이번 판 점수 계산 내역 (연습 지형은 숨김) */
    paintScoreCalc(d);
    /* 💎 장신구 보너스 — 이번 판 점수·경험치에 반영된 %를 짧게 보여 준다 (연습 지형·보너스 없음은 숨김) */
    var accNote = $('mnSumAcc');
    if(accNote){
      var accParts = [];
      if(!d.practice){
        var xpPct = accBonusPct(10), scPct = ownAccPct(11);
        if(xpPct) accParts.push('<span>' + esc('경험치 +' + fmtBonus(xpPct) + '%') + '</span>');
        if(scPct) accParts.push('<span>' + esc('점수 +' + fmtBonus(scPct) + '%') + '</span>');
      }
      accNote.hidden = !accParts.length;
      accNote.innerHTML = accParts.length
        ? '<b>💍 ' + esc('장신구 보너스') + '</b>' + accParts.join('<i> · </i>')
        : '';
      if(!d.practice && S.toolScore){
        accNote.hidden = false;
        accNote.innerHTML += (accParts.length ? '<br>' : '') + '<b>⛏️ ' + esc('곡괭이') + '</b><span>' + esc('점수 +' + fmtBonus(S.toolScore) + '%') + '</span>';
      }
    }
    $('mnSumTeam').innerHTML = d.team.map(function(id){
      var k = talentOf(id);
      return '<div class="mn-sum-doll"><img src="assets/dolls/' + esc(id) + '.png" alt="" decoding="async">' +
        '<b>' + esc(dollName(id)) + '</b><small><img src="' + talentIcon(k) + '" alt="">' +
        esc(D.TALENTS[k].name) + '</small></div>';
    }).join('');
    $('mnSumNote').textContent = '이동 ' + d.steps + '회';
  }
  function openSummary(d){
    var dlg = $('mnSummary');
    if(!dlg) return;
    S.summary = d;
    paintSummary(d);
    if(!dlg.open) dlg.showModal();
    sfx('mineSettle');
    buzz([16, 30, 16]);
  }

  /* ---------------- 상태 저장/반영 ---------------- */
  function commitGear(fn){
    var r = fn();
    if(r && r.error){ toast(r.error); return false; }
    refreshBag();
    paintPanel();
    draw($('mnNote').textContent);
    return true;
  }

  /* ---------------- 이벤트 ---------------- */
  function bind(){
    var screen = $('screen-mine');
    if(!screen || screen.dataset.bound) return;
    screen.dataset.bound = '1';
    bindRestPointers();

    screen.addEventListener('click', function(e){
      /* 🗺️ 허브 · HUD (Phase 2) */
      var hubTabBtn = e.target.closest('#mnHubTabs [data-mntab]');
      if(hubTabBtn){ selectHubTab(hubTabBtn.getAttribute('data-mntab')); sfx('tap'); return; }
      var hubCont = e.target.closest('#mnHubContinue');
      if(hubCont){ sfx('tap'); continueNow(); return; }
      /* 🗺️ 스테이지 맵 노드 탭 → 작은 도전 팝업 */
      var nodeBtn = e.target.closest('.mn-node[data-mnstage]');
      if(nodeBtn){ sfx('tap'); openStagePop(nodeBtn.getAttribute('data-mnstage')); return; }
      var spopGo = e.target.closest('[data-spop-go]');
      if(spopGo){
        var spopId = spopGo.getAttribute('data-spop-go');
        if(spopGo.disabled) return;
        sfx('tap');
        if(startStage(spopId)) closeStagePop();
        return;
      }
      if(e.target.closest('#mnSpopX') || e.target.closest('[data-spop-close]')){ sfx('tap'); closeStagePop(); return; }
      var hubShop = e.target.closest('#mnHubShop');
      if(hubShop){ sfx('tap'); openShopAdRewards(); return; }
      var hudKeep = e.target.closest('#mnHudKeep');
      if(hudKeep){ S.hudKeep = true; sfx('tap'); paintStageHud(); return; }
      var hudSettle = e.target.closest('#mnHudSettle');
      if(hudSettle){
        if(isStageRun() && S.currentRun && !S.over && !S.settling){
          sfx('tap'); S.over = true; finish('스테이지 클리어');
        }
        return;
      }
      /* 준비 화면(판 진행 중 아님)의 뒤로가기 → 마이룸 대신 광산 허브로 */
      var backBtn = e.target.closest('#screen-mine .mn-back');
      if(backBtn && U.view === 'board' && !(S.currentRun && !S.over)){
        e.preventDefault(); e.stopPropagation(); showHub(); return;
      }
      var restGo = e.target.closest('#mnRestGo');
      if(restGo){ openRestPick(e); return; }
      var cell = e.target.closest('.mn-cell');
      if(cell && !cell.disabled){
        move(Number(cell.getAttribute('data-i')), Number(cell.getAttribute('data-j')));
        return;
      }
      var mem = e.target.closest('.mn-member');
      if(mem){
        var k = Number(mem.getAttribute('data-k'));
        var who = S.active[Number(mem.getAttribute('data-idx'))] || S.active[0];
        var selected = k === 0 ? S.armed === true : S.armed === k;
        /* 지금 쓸 수 없는 재능(패시브·충전 중)도 탭하면 무엇을 하는 재능인지 짧게 알려 준다 */
        if(mem.getAttribute('aria-disabled') === 'true'){
          var tal = D.TALENTS[k];
          var line = tal.name + ' · ' + tal.desc;
          if(k === 3 && S.used) line = tal.name + ' · 사용 완료 · ' + tal.desc;
          else if([2, 3, 6, 9, 11].indexOf(k) < 0 && S.charge[k] < need(k)){
            line = tal.name + ' (' + S.charge[k] + '/' + need(k) + ') · ' + tal.desc;
          }
          sfx('tap');
          toast(line);
          return;
        }
        /* 이미 켜 둔 재능을 다시 누르면 컷인 없이 바로 취소 */
        if(selected){ S.armed = false; S.grade = 'normal'; S.jumpFree = false; S.colGemFree = false; S.backBonus = 0; return draw('선택 취소'); }
        if(k === 7){
          return cutin(k, who, function(grade){
            var add = TP(7).shield || 3;
            if(grade === 'good') add += 1;
            if(grade === 'great') add += 2;
            S.shield += add; S.charge[k] = 0; S.armed = false;
            draw(tr('🛡️ 무료 채굴 ' + S.shield + '회') + noteFx(k, grade));
          });
        }
        if(k === 10){
          return cutin(k, who, function(grade){
            var maxN = TP(10).convert || 4;
            if(grade === 'good') maxN += 1;
            if(grade === 'great') maxN += 2;
            var count = 0, first = null;
            for(var j = S.y; j <= S.y + 2 && count < maxN; j++){
              for(var i = Math.max(0, S.x - 2); i <= Math.min(6, S.x + 2) && count < maxN; i++){
                if(row(j)[i] <= 1){
                  var r2 = row(j).slice(); r2[i] = 3; S.grid.set(j, r2);
                  S.discount.add(j * 7 + i);
                  if(S.discCut) S.discCut.set(j * 7 + i, 2);
                  if(!first) first = [i, j];
                  count++;
                }
              }
            }
            /* 대성공 — 변환된 첫 칸이 무지개 원석으로 승격 */
            if(grade === 'great' && first){
              var r3 = row(first[1]).slice(); r3[first[0]] = 9; S.grid.set(first[1], r3);
              if(S.discCut) S.discCut.set(first[1] * 7 + first[0], 99);
            }
            S.armed = false;
            if(count) S.charge[k] = 0;
            finish(count ? tr('원석 ' + count + '칸 변환') + noteFx(k, grade) : tr('주변에 흙이나 돌이 없어'));
          });
        }
        if(k === 1){
          return cutin(k, who, function(grade){
            var heal = TP(1).heal || 6;
            if(grade === 'good') heal += 2;
            if(grade === 'great') heal = Math.min(14, Math.round(heal * 1.5) + 2);
            S.armed = false;
            S.energy = Math.min(S.cap, S.energy + heal); S.charge[1] = 0;
            if(grade === 'great') S.shield += 1;
            sfx('digHeal');
            buzz(14);
            var hp = fxPoint(cellAt(S.x, S.y));
            if(hp){ sparks(hp, '#9fe7c2', 6); floatText(hp, '+' + '⚡' + heal, 'gain', 0); }
            draw(tr('🐰 에너지 +' + heal) + noteFx(k, grade));
          });
        }
        /* 나머지 액티브 재능(폭파·순간이동·돌아가기·열 선택) — 판정이 끝나면 대상 선택으로 */
        return cutin(k, who, function(grade){
          S.grade = grade || 'normal';
          goodBonus(grade);
          S.jumpFree = grade === 'great';
          S.backBonus = grade === 'great' ? 4 : 0;
          S.colGemFree = grade === 'great';
          S.armed = k === 0 ? true : k;
          draw(tr(k === 8 ? '아래 노란 칸에서 열을 골라 줘'
            : k === 5 ? '⏪ 돌아갈 층 선택 · 무료 복귀'
              : k === 4 ? '노란 칸으로 이동 · 도착 칸 비용만 소모'
                : '폭파할 노란 칸을 선택해!') + noteFx(k, grade));
        });
      }
      var bonusToggle = e.target.closest('#mnBonusToggle');
      if(bonusToggle){ setBonusOpen(!bonusExpanded); sfx('tap'); return; }
      var chip = e.target.closest('[data-chip]');
      if(chip){ U.filter = chip.getAttribute('data-chip'); paintPanel(); return; }
      var card = e.target.closest('[data-pick]');
      if(card){
        var id = card.getAttribute('data-pick');
        pickDoll(id);
        return;
      }
      var rm = e.target.closest('[data-remove]');
      if(rm){ U.party.splice(Number(rm.getAttribute('data-remove')), 1); saveParty(); paintPanel(); return; }
      var boost = e.target.closest('[data-boost]');
      if(boost){ chooseBoost(Number(boost.getAttribute('data-boost')), e); return; }
    });

    $('mnSearch').addEventListener('input', function(){ U.search = this.value; paintPanel(); });
    $('mnPartyBtn').onclick = function(){
      if(!U.party.length) restoreParty();
      if(!U.party.length) U.party = autoParty();
      openPanel();
    };
    $('mnStart').onclick = function(){
      if(U.party.length !== 3) return;
      if(S.rescue && !S.settling) return;      /* 부활 제안 중에는 새 지형을 시작하지 않는다 */
      if(!S.over && !window.confirm('지금 탐험을 보상 없이 끝내고 새로 시작할까요?')) return;
      /* 🗺️ 스테이지 판에서 '새로 시작'은 같은 스테이지를 새 지형으로 다시 시작(무한으로 빠지지 않게) — P3 서버 RPC 경유 */
      if(isStageRun()){ startStage(S.stageDef.id); return; }
      startEndless();   /* 🎫 P3 — 무한모드도 서버 start_mine_run 경유 (입장권 차감·부족 안내) */
    };
    $('mnSame').onclick = function(){
      if(U.party.length !== 3) return;
      if(S.rescue && !S.settling) return;      /* 부활 제안 중에는 새 지형을 시작하지 않는다 */
      if(!S.over && !window.confirm('지금 탐험을 보상 없이 끝내고 같은 지형으로 다시 시작할까요?')) return;
      if(isStageRun()) begin(false, { mode: S.stageDef.mode, stageId: S.stageDef.id });
      else begin(false);
    };
    $('mnResume').onclick = function(){ closeDlg($('mnPanel')); };
    $('mnSettle').onclick = function(){
      if((S.over && !S.rescue) || S.reviving) return;
      if(S.settling){ closeDlg($('mnPanel')); settleAndOpen(); return; }      /* 정산 다시 시도 — 성공하면 over 가 되어 거듭 눌러도 한 번 */
      if(!window.confirm('지금까지 캔 원석을 정산하고 귀환할까요?')) return;
      closeDlg($('mnPanel'));
      S.rescue = false;
      S.over = true;
      finish('탐험 완료', true);
    };
    if($('mnRevive')) $('mnRevive').onclick = function(){ return byDia() ? reviveByDia() : reviveByAd(); };
    $('mnExit').onclick = function(){ closeDlg($('mnPanel')); game().showScreen('myroom'); };
    $('mnForge').onclick = function(){
      closeDlg($('mnPanel'));
      if(window.WorkshopMine && window.WorkshopMine.open) window.WorkshopMine.open();
      else game().showScreen('workshop');
    };
    $('mnAwaken').onclick = function(){
      closeDlg($('mnPanel'));
      var who = U.party[0] || (S.active && S.active[0]) || '';
      if(window.WorkshopAwaken && window.WorkshopAwaken.open) window.WorkshopAwaken.open(who);
      else game().showScreen('workshop');
    };
    /* 정산 팝업 → 스테이지면 다음 스테이지/광산으로, 무한이면 새 탐험 준비(#mnPanel)로 이어 준다 */
    $('mnSumNext').onclick = function(){
      var d = S.summary;
      if(d && d.stage && (d.mode === 'normal' || d.mode === 'abyss') && !d.practice){
        var nid = U.sumNext;
        closeDlg($('mnSummary'));
        if(nid) startStage(nid); else showHubFor(d.mode, d.stage.zone);
        return;
      }
      closeDlg($('mnSummary')); openPanel();
    };
    $('mnSumRetry').onclick = function(){
      var d = S.summary;
      if(!d || !d.stageId) return;
      var id = d.stageId;
      closeDlg($('mnSummary'));
      startStage(id);
    };
    $('mnSumMine').onclick = function(){
      var d = S.summary;
      closeDlg($('mnSummary'));
      if(d && d.stage && (d.mode === 'normal' || d.mode === 'abyss')) showHubFor(d.mode, d.stage.zone);
      else showHub();
    };
    $('mnSumForge').onclick = function(){
      closeDlg($('mnSummary'));
      if(window.WorkshopMine && window.WorkshopMine.open) window.WorkshopMine.open();
      else game().showScreen('workshop');
    };
    $('mnSumTown').onclick = function(){ closeDlg($('mnSummary')); game().showScreen('town'); };
    $('mnSummary').addEventListener('cancel', function(e){
      /* ESC 로도 빠져나갈 수 있게 — 무한은 선택 화면으로 · 스테이지는 광산 허브로 */
      e.preventDefault(); closeSummaryTo();
    });
    $('mnPanelClose').onclick = function(){
      if(S.rescue && !S.settling) return;
      /* 새 탐험 준비 화면에서는 나가기(#mnExit), 탐험 중 편성으로 열었으면 보드로 복귀 */
      if(S.over || S.settling){
        closeDlg($('mnPanel'));
        game().showScreen('myroom');
        return;
      }
      closeDlg($('mnPanel'));
      sfx('tap');
      draw('계속 탐험해요');
    };
    $('mnSumClose').onclick = function(){ closeSummaryTo(); };
    $('mnHelp').onclick = function(){
      $('mnBook').innerHTML = guideHTML();
      var dlg = $('mnGuide');
      dlg.scrollTop = 0;                 /* 다시 열 때마다 맨 위(내 탐험대 3인 재능)부터 */
      dlg.showModal();
      dlg.scrollTop = 0;
    };
    $('mnGuideClose').onclick = function(){ closeDlg($('mnGuide')); };
    $('mnRest').addEventListener('cancel', function(e){ e.preventDefault(); });
    $('mnPanel').addEventListener('cancel', function(e){ if(S.over || S.settling) e.preventDefault(); });
    /* 뒤로가기를 거듭 누르면 브라우저가 막지 못하게 닫기도 한다 — 소진 창이면 바로 다시 연다 */
    $('mnPanel').addEventListener('close', function(){
      if(S.rescue && !S.settling && $('screen-mine').classList.contains('active')) openPanel();
    });

    var fitTimer = null;
    window.addEventListener('resize', function(){
      clearTimeout(fitTimer);
      fitTimer = setTimeout(function(){
        if($('screen-mine').classList.contains('active')) fitBoard();
        if($('mnHub') && !$('mnHub').hidden){ syncHubTopInset(); fitHubSignName(); fitHubContinueLabel(); }
      }, 120);
    });
    document.addEventListener('claw:screen', function(e){
      if(e.detail.name === 'mine'){ open(); return; }
      /* 다른 화면으로 나가면 광산 대화상자를 모두 닫는다(모달이 남아 화면을 가리지 않게) */
      cutinDrop();
      restReset();
      closeStagePop();
      closeDlg($('mnPanel')); closeDlg($('mnRest')); closeDlg($('mnGuide')); closeDlg($('mnSummary'));
      syncPlayNav();   /* 광산을 떠나면 어떤 경로든 하단 탭 바를 즉시 복원 */
    });
    document.addEventListener('mine:change', function(){ refreshBag(); });
    /* 언어를 바꾸면 지금 떠 있는 정산 팝업·선택 화면을 그 언어로 다시 그린다 */
    if(window.I18n && window.I18n.onChange){
      window.I18n.onChange(function(){
        var dlg = $('mnSummary');
        if(dlg && dlg.open && S.summary) paintSummary(S.summary);
        if($('mnPanel').open) paintPanel();
        if(U.view === 'hub') renderHub({ scroll: false, pop: U.popStage });
        if(isStageRun()) paintStageHud();
        var book = $('mnBook');
        if($('mnGuide').open && book) book.innerHTML = guideHTML();
      });
    }
  }

  function pickDoll(id){
    var at = U.party.indexOf(id);
    if(at >= 0){ U.party.splice(at, 1); saveParty(); sfx('tap'); return paintPanel(); }
    var k = talentOf(id);
    var same = U.party.findIndex(function(x){ return talentOf(x) === k; });
    if(same >= 0) U.party[same] = id;
    else {
      if(U.party.length >= 3) U.party.shift();
      U.party.push(id);
    }
    saveParty();
    sfx('tap');
    paintPanel();
  }

  /* 도움말의 무지개 전환 안내 — 실제 row(j) 산식과 같은 값으로 계산한다.
     · 별을 읽는 자(11) 미보유: 지역 기본 전환율 2~12% 안내 (가구 33 보너스가 있으면 함께 표시)
     · 보유: 현재 지역(진행 중) 기준 rainP = min(1, max(지역 기본, 재능 11) + 가구 33/100)
     · 현장(패널)에서는 시작 지역(0구역) 기준으로 보여 준다. */
  function rainGuideHTML(team){
    var inRun = !!(S.currentRun && !S.over);
    var z = inRun ? zone(Math.max(0, Math.floor(Number(S.y) || 0))) : 0;
    var zoneP = ORE_CURVE.rainByZone[z];
    if(!(zoneP >= 0 && zoneP <= 1)) zoneP = 0.02;
    var furnP = 0;
    try { var f = furnFx(); furnP = Math.max(0, Number(f.rainbow) || 0); } catch(e){}
    var toolP = window.ClawTools?.mineLuck() || 0;
    var toolTxt = toolP > 0 ? ' <span>· 곡괭이</span> <b>+' + fmtBonus(toolP) + '%p</b>' : '';
    var hit = null;
    (team || []).forEach(function(id){ if(!hit && talentOf(id) === 11) hit = id; });
    if(!hit){
      return '<span>지역 전환율</span> <b>2~12%</b>' +
        (furnP > 0 ? ' <span>· 가구 33</span> <b>+' + fmtBonus(furnP) + '%p</b>' : '') + toolTxt;
    }
    var tp = D.talentParams ? D.talentParams(11, (window.DollAwaken ? window.DollAwaken.levelOf(hit) : 0), (dollStars(hit) || 1)) : {};
    var talP = Number(tp.rainbow) || 0;
    furnP += toolP;
    var cur = Math.min(1, Math.max(zoneP, talP) + furnP / 100);
    return '<span>현재 지역 전환율</span> <b>' + (Math.round(cur * 1000) / 10) + '%</b>' +
      '<span> · 별을 읽는 자·가구 33 반영</span>' + toolTxt;
  }
  function guideHTML(){
    /* 내 탐험대 3인 재능 → 전체 재능 12종 → 이번 탐험·강화 → 블록 순서 */
    var team = S.active.length ? S.active : U.party;
    var teamRows = team.length ? team.map(function(id){
      var k = talentOf(id), t = D.TALENTS[k], lv = awOf(id), starLv = dollStars(id) || 1;
      /* 문구는 조각마다 따로 넣는다 — 조각 하나가 사전과 똑같아야 영어로 바뀐다 */
      return '<li class="mn-guide-talent on"><img src="' + t.icon + '" alt="">' +
        '<span><b><span>' + esc(t.name) + '</span>' + awBadge(lv) + '</b>' +
        '<em><span class="mn-g-stat">' + esc(statOf(k, lv, starLv)) + '</span><span class="mn-g-desc">' + esc(t.desc) + '</span></em>' +
        '<small><span>' + esc(dollName(id)) + '</span>' +
        (lv < D.AW.ACTIVE_MAX
          ? '<span class="mn-g-next"> → <b>★' + (lv + 1) + '각</b> ' + esc(statOf(k, lv + 1, starLv)) + '</span>'
          : '<span class="mn-g-next"> · 최고 단계</span>') +
        '</small>' + accTag(id) + '</span></li>';
    }).join('') : '<li class="mn-guide-none"><span>탐험대를 아직 고르지 않았어요</span></li>';
    var talents = D.TALENTS.map(function(t, k){
      var inTeam = team.some(function(id){ return talentOf(id) === k; });
      return '<li class="mn-guide-talent' + (inTeam ? ' mine' : '') + '">' +
        '<img src="' + t.icon + '" alt="">' +
        '<span><b>' + esc(t.name) + '</b><em>' + esc(t.desc) + '</em></span></li>';
    }).join('');
    var tiles = D.TILES.map(function(t, k){
      if(k === 6) return '';
      var costTxt = t.blocked
        ? (D.TILE_FX[k] ? esc(D.TILE_FX[k]) : '채굴 불가')
        : ((t.cost ? '⚡' + t.cost : '무료') + (D.TILE_FX[k] ? ' · ' + esc(D.TILE_FX[k]) : ''));
      return '<li><img src="' + t.art + '" alt="">' + esc(t.name) + '<em>' + costTxt + '</em></li>';
    }).join('');
    var boosts = S.historyList.length
      ? '<h3>이번 탐험 강화</h3><ul>' + S.historyList.map(function(k){
        return '<li><img src="' + D.BOOSTS[k].icon + '" alt="">' + esc(D.BOOSTS[k].name) + '<em>' + esc(D.BOOSTS[k].desc) + '</em></li>';
      }).join('') + '</ul>'
      : '';
    return '<h3>내 탐험대 재능</h3><ul class="mn-guide-list">' + teamRows + '</ul>' +
      '<h3>전체 재능 12종</h3><ul class="mn-guide-all">' + talents + '</ul>' +
      '<h3>이번 탐험</h3>' +
      '<p>150m부터 100m마다 유료 채굴 비용이 +1씩 계속 늘어나고, 50m마다 쉼터가 나와요.</p>' +
      '<p><span>4m부터 일반 원석이 무지개 원석으로 바뀌어요</span> · ' + rainGuideHTML(team) + '</p>' +
      '<p>🌈 ' + S.rare + '　🏺 ' + S.relic + '　🛡️ ' + S.shield + '　🥪 ' + S.lives + '</p>' +
      '<h3>깊이별 추가 원석</h3>' +
      '<p>원석 블록을 캘 때 깊이에 따라 원석 1개를 더 얻을 수 있어요 — 새싹 광산 0% · 반딧불 동굴 5% · 수정 광산 10% · 잊혀진 유적 15% · 마그마 동굴 22% · 별빛 은하굴 30%. 다이아몬드 반지·행운의 손 효과와 각각 따로 판정되어, 모두 함께 성공하면 한 블록에서 최대 4개까지 나와요.</p>' +
      '<h3>지역 기믹</h3>' +
      '<p>지역마다 기믹이 나와요 — 못 부수는 바위는 못 캐고, 흐르는 용암은 2턴마다 번지며, 잠긴 보물상자는 열쇠가 필요하고, 거미줄은 다음 유료 채굴을 +1 해요.</p>' +
      '<h3>점수 계산</h3>' +
      '<p>점수 = 깊이×2 + 일반 원석×2 + 무지개 원석×20 + 유물×30</p>' +
      '<p>깊이 1m당 2점 · 일반 원석 2점 · 무지개 원석 20점 · 유물 30점</p>' +
      '<p>토파즈 브로치 착용 시 최종 점수에 보너스 % 적용 (소수점 버림)</p>' +
      '<p>' + esc('광산 XP = 기본 점수 ÷ 50 (가넷 귀걸이 +% 적용 · 토파즈 브로치 제외 · 0점=0 XP)') + '</p>' +
      boosts +
      '<h3>블록</h3><ul>' + tiles + '</ul>' +
      '<p>칸 아래 숫자는 그 칸을 캘 때 드는 에너지예요. 노란 테두리는 지금 갈 수 있는 칸!</p>';
  }

  /* =========================================================
     🗺️ 광산 스테이지 Phase 2 — 허브(3탭) · HUD · 정산 팝업(스테이지) · 심연 변주
     ========================================================= */
  function mineState(){
    try{ return (Link() && Link().mine) ? Link().mine() : null; }catch(e){ return null; }
  }
  function stagesProg(){
    var m = mineState();
    return (m && m.stages && typeof m.stages === 'object') ? m.stages : {};
  }
  function starsOfId(prog, id){
    var r = prog ? prog[id] : null;
    var v = (r && typeof r === 'object') ? r.stars : r;
    v = Math.floor(Number(v) || 0);
    return Math.max(0, Math.min(3, v));
  }
  function stageClaimsMap(){
    var m = mineState();
    if(!m) return {};
    if(!m.stageClaims || typeof m.stageClaims !== 'object' || Array.isArray(m.stageClaims)) m.stageClaims = {};
    return m.stageClaims;
  }
  function claimedStarsOf(id){
    var c = stageClaimsMap();
    var v = c[id];
    v = (typeof v === 'number' && isFinite(v)) ? Math.floor(v) : 0;
    return Math.max(0, Math.min(3, v));
  }
  function clearedCount(mode){
    var MS = Stages(); if(!MS) return 0;
    var n = 0;
    MS.regionsSummary(mode || 'normal', stagesProg()).forEach(function(r){ n += (r.cleared || 0); });
    return n;
  }
  function hubTabLabel(tab){
    var MS = Stages();
    var L = MS && MS.MODE_LABELS && MS.MODE_LABELS[tab];
    if(!L) return tab;
    return isEn() ? L.en : L.ko;
  }
  function starStripHTML(stars, total){
    var h = '';
    for(var i = 1; i <= (total || 3); i++) h += '<i class="' + (i <= stars ? 'on' : '') + '">★</i>';
    return h;
  }

  /* ---------- HUD (스테이지 모드 normal / abyss 에서만 표시 · 무한 모드는 숨김) ---------- */
  function stageHudInfo(){
    if(!isStageRun() || !Stages()) return null;
    var st = S.stageDef;
    var score = localScoreOf({ deep:S.deep, loot:S.loot, rare:S.rare, relic:S.relic });
    var stars = Stages().starsForScore(st, score);
    var t = st.targets || [0, 0, 0];
    var next = stars < 3 ? t[stars] : null;
    return { score:score, stars:stars, next:next, need:(next == null ? 0 : Math.max(0, next - score)), targets:t, stage:st };
  }
  function stageSettleEmphasis(){
    if(!isStageRun()) return null;
    var info = stageHudInfo();
    if(!info || info.stars < 1) return null;
    if(info.stars >= 3) return { text:'클리어 정산', cls:'star3' };
    return { text:'1★ 달성 · 정산', cls:'star1' };
  }
  function paintStageHud(){
    var hud = $('mnStageHud');
    if(!hud) return;
    if(!isStageRun()){ hud.hidden = true; S.hud = null; return; }
    var info = stageHudInfo();
    if(!info){ hud.hidden = true; S.hud = null; return; }
    S.hud = info;
    hud.hidden = false;
    hud.classList.toggle('abyss', S.mode === 'abyss');
    var t = info.targets;
    $('mnStageNo').textContent = S.stageDef.no;
    $('mnStageScore').textContent = fmt(info.score);
    if($('mnStageScoreUnit')) $('mnStageScoreUnit').textContent = isEn() ? 'pts' : '점';
    var starsEl = $('mnStageStars');
    if(starsEl){
      var cells = starsEl.querySelectorAll('i');
      for(var i = 0; i < cells.length; i++) cells[i].classList.toggle('on', (i + 1) <= info.stars);
    }
    var full = info.stars >= 3;
    var nextEl = $('mnStageNext');
    if(nextEl){
      nextEl.textContent = full ? '3★ 달성! 🎉' : ('다음 별까지 ' + fmt(info.need) + '점');
      nextEl.classList.toggle('done', full);
    }
    var top = Math.max(1, t[2] || 1);
    if($('mnStageFill')) $('mnStageFill').style.width = Math.max(0, Math.min(100, info.score / top * 100)).toFixed(1) + '%';
    if($('mnStageTick1')) $('mnStageTick1').style.left = Math.min(100, t[0] / top * 100).toFixed(1) + '%';
    if($('mnStageTick2')) $('mnStageTick2').style.left = Math.min(100, t[1] / top * 100).toFixed(1) + '%';
    hud.classList.toggle('three', full);
    hud.classList.toggle('star1', info.stars >= 1 && !full);
    if($('mnStageCele')) $('mnStageCele').hidden = !(full && !S.hudKeep);
    /* 편성 패널이 열려 있으면 정산 버튼 라벨도 같이 맞춘다 */
    if($('mnPanel') && $('mnPanel').open && !S.over) paintPanel();
  }

  /* ---------- 허브 — 🗺️ 세로 스크롤 일러스트 스테이지 맵 (탐험 | 심연 | 무한 3탭) ---------- */
  /* 지역 원화 map_0..5.webp(720×1280 · 9:16) 위 5개 노드 좌표 [x%, y%] — 격자 오버레이로 실측해 S자 길 위에 맞췄다 */
  var MAP_NODE_POS = [
    [[47,10],[65,24],[33,41],[64,59],[42,76]],   /* 1 새싹 광산 */
    [[34,17],[68,29],[21,47],[68,63],[37,82]],   /* 2 반딧불 동굴 */
    [[45,16],[23,33],[70,51],[72,74],[50,88]],   /* 3 수정 광산 */
    [[48,22],[78,33],[22,49],[79,62],[22,78]],   /* 4 잊혀진 유적 */
    [[47,14],[21,32],[79,46],[19,58],[46,82]],   /* 5 마그마 동굴 */
    [[33,17],[70,30],[18,46],[75,62],[50,86]]    /* 6 별빛 은하굴 */
  ];
  var MAP_IMGS = ['assets/mine/map_0.webp','assets/mine/map_1.webp','assets/mine/map_2.webp',
                  'assets/mine/map_3.webp','assets/mine/map_4.webp','assets/mine/map_5.webp'];

  /* 📱 하단 탭 바 숨김 (MineUiPolish1) — 광산 '플레이 화면'(보드 뷰)이 열려 있는 동안에만 body.mn-playing-hide-nav 를 켜서
     앱 하단 탭 바(.game-dock)를 숨기고 그 높이만큼 보드를 키운다. 허브·정산 뒤 허브 복귀·다른 화면 이동·뒤로 가기 등
     어떤 경로로 빠져나가도 이 클래스가 남지 않게 화면 전환(claw:screen)과 뷰 전환(showHubView/showBoardView)마다 다시 맞춘다. */
  function setPlayNavHidden(hide){
    var body = document.body;
    if(body && body.classList && body.classList.toggle) body.classList.toggle('mn-playing-hide-nav', !!hide);
  }
  function syncPlayNav(){
    var scr = $('screen-mine');
    var active = !!(scr && scr.classList && scr.classList.contains('active'));
    var boardView = !!(active && U.view === 'board');
    setPlayNavHidden(boardView);
    return boardView;
  }
  function showHubView(){
    U.view = 'hub';
    closeDlg($('mnPanel'));
    closeStagePop();
    if($('mnHub')) $('mnHub').hidden = false;
    if($('mnFrame')) $('mnFrame').hidden = true;
    syncPlayNav();                 /* 허브로 오면 하단 탭 바 즉시 복원 */
  }
  function showBoardView(){
    U.view = 'board';
    closeStagePop();
    if($('mnHub')) $('mnHub').hidden = true;
    if($('mnFrame')) $('mnFrame').hidden = false;
    syncPlayNav();                 /* 플레이 화면 동안만 하단 탭 바 숨김 */
    fitBoard();                    /* 탭 바가 사라진 높이로 보드를 바로 다시 맞춘다 */
  }
  function hubDefaultZone(mode, cont){
    if(cont && cont.stage && cont.mode === mode) return cont.stage.zone;
    var MS = Stages();
    if(!MS) return 0;
    var list = MS.regionsSummary(mode, stagesProg());
    for(var i = 0; i < list.length; i++) if(list[i].unlocked && !list[i].complete) return list[i].zone;
    return 0;
  }
  function hubOpenZone(mode){
    if(U.hubZones && U.hubZones[mode] != null && U.hubZones[mode] >= 0) return U.hubZones[mode];
    return hubDefaultZone(mode, U.continueTarget);
  }
  function hubTabOf(tab){ return tab === 'abyss' ? 'abyss' : (tab === 'endless' ? 'endless' : 'normal'); }
  function hubFocusStage(tab){
    var MS = Stages();
    if(!MS) return null;
    var m = mineState();
    var cont = U.continueTarget;
    var last = MS.normalizeStageLast ? MS.normalizeStageLast(m ? m.stageLast : null) : null;
    if(cont && cont.stage && cont.stage.mode === tab) return cont.stage.id;
    if(last && last.mode === tab && last.id) return last.id;
    var zone = hubOpenZone(tab);
    var list = MS.listByMode(tab);
    for(var i = 0; i < list.length; i++) if(list[i].zone === zone) return list[i].id;
    return list.length ? list[0].id : null;
  }
  function hubFocusZone(tab, focusId){
    var MS = Stages();
    var st = (MS && focusId) ? MS.getStage(focusId) : null;
    if(st && st.mode === tab) return st.zone;
    var z = hubOpenZone(tab);
    return (z >= 0 && z <= 5) ? z : 0;
  }
  function applyHubTheme(tab, zone){
    var scr = $('screen-mine');
    var hub = $('mnHub');
    if(!scr) return;
    var t = hubTabOf(tab);
    var z = (zone != null) ? zone : hubFocusZone(t === 'abyss' ? 'abyss' : 'normal', null);
    z = (z >= 0 && z <= 5) ? z : 0;
    scr.dataset.mode = (t === 'abyss') ? 'abyss' : 'normal';
    scr.dataset.zone = String(z);
    if(hub) hub.dataset.mode = (t === 'abyss') ? 'abyss' : (t === 'endless' ? 'endless' : 'normal');
    var reg = D.REGIONS[z] || D.REGIONS[0];
    scr.style.setProperty('--mn-photo', 'url("../' + reg.bg + '")');
    scr.style.setProperty('--mn-deep', '0');
    scr.dataset.band = '0';
  }

  /* ---- 노드·맵 마크업 ---- */
  function bestOfId(prog, id){
    var r = prog ? prog[id] : null;
    var v = (r && typeof r === 'object') ? r.best : 0;
    v = Math.floor(Number(v) || 0);
    return Math.max(0, v);
  }
  function mapNodeHTML(st, cell, xy, isCur){
    var stars = cell.stars | 0, u = !!cell.unlocked, boss = !!st.isBoss;
    var cls = 'mn-node';
    if(!u) cls += ' locked';
    else if(stars >= 3) cls += ' done';
    else if(stars >= 1) cls += ' cleared';
    else cls += ' open';
    if(boss) cls += ' boss';
    if(isCur && u) cls += ' cur';
    var sh = '';
    for(var i = 1; i <= 3; i++) sh += '<i class="' + (i <= stars ? 'on' : '') + '">★</i>';
    var aria = (isEn() ? 'Stage ' : '스테이지 ') + st.no
      + (boss ? (isEn() ? ' boss' : ' 보스') : '')
      + (u ? '' : (isEn() ? ', locked' : ', 잠김'));
    var h = '<button type="button" class="' + cls + '" data-mnstage="' + st.id + '" style="left:' + xy[0] + '%;top:' + xy[1] + '%"' +
      ((xy[1] <= 12) ? ' data-top="1"' : '') +
      ' aria-label="' + esc(aria) + '"' + (u ? '' : ' aria-disabled="true"') + '>';
    if(boss) h += '<span class="mn-node-crown" aria-hidden="true">👑</span>';
    if(isCur && u) h += '<span class="mn-node-ptr" aria-hidden="true">▼</span>';
    h += '<span class="mn-node-stars" aria-hidden="true">' + sh + '</span>';
    h += '<span class="mn-node-pad"><span class="mn-node-no">' + esc(st.no) + '</span>' +
      (u ? '' : '<span class="mn-node-ico" aria-hidden="true">🔒</span>') + '</span>';
    h += '</button>';
    return h;
  }
  function hubMapZoneHTML(mode, r, curId, targetZone){
    var MS = Stages();
    var z = r.zone;
    var img = MAP_IMGS[z] || MAP_IMGS[0];
    var pos = MAP_NODE_POS[z] || MAP_NODE_POS[0];
    var eager = Math.abs(z - targetZone) <= 1;   /* 첫 화면 지역 + 인접 지역만 즉시 로드, 나머지는 lazy */
    /* MineHubKit1 — 위쪽 블리드 얼룩 제거. 상단은 .mn-hub-topbg 파치먼트 그라데이션이 맡고,
       지역 리본은 두루마리 에셋(ribbon_zone.webp) + ① 지역명 ★ N/15 로 그린다 */
    var starTxt = '★ ' + r.stars + '/' + r.maxStars;
    var h = '<section class="mn-zone-map" data-mnzone="' + z + '" aria-label="' + r.no + '. ' + esc(r.region) + '">';
    h += '<img class="mn-zone-img" src="' + img + '" alt="" draggable="false" decoding="async" loading="' + (eager ? 'eager' : 'lazy') + '"' + (eager ? ' fetchpriority="high"' : '') + '>';
    h += '<span class="mn-zone-shade" aria-hidden="true"></span>';
    h += '<span class="mn-zone-ribbon"><span class="mn-ribbon-in">' +
      '<span class="mn-ribbon-no">' + r.no + '</span>' +
      '<span class="mn-ribbon-name">' + esc(r.region) + '</span>' +
      '<span class="mn-ribbon-stars' + (r.stars >= r.maxStars ? ' full' : '') + '" aria-hidden="true"><i class="mn-ribbon-star"></i><b>' + r.stars + '/' + r.maxStars + '</b></span>' +
      '<span class="mn-ribbon-vh">' + starTxt + '</span>' +
      '</span></span>';
    r.list.forEach(function(cell, i){
      var st = MS.getStage(cell.id);
      if(!st) return;
      h += mapNodeHTML(st, cell, pos[i] || [50, 50], cell.id === curId);
    });
    h += '</section>';
    return h;
  }
  function hubMapHTML(mode, curId, targetZone){
    var MS = Stages();
    if(!MS) return '';
    var list = MS.regionsSummary(mode, stagesProg());
    var html = '<div class="mn-map-track">';
    list.forEach(function(r){ html += hubMapZoneHTML(mode, r, curId, targetZone); });
    html += '</div>';
    return html;
  }

  /* ---- 자동 스크롤 · 헤더 동기화 ---- */
  function scrollHubToNode(id, smooth){
    var body = $('mnHubBody');
    if(!body || !id || !body.querySelector || !body.getBoundingClientRect) return;
    var node = body.querySelector('.mn-node[data-mnstage="' + id + '"]');
    if(!node || !node.getBoundingClientRect) return;
    var br = body.getBoundingClientRect(), nr = node.getBoundingClientRect();
    var target = body.scrollTop + (nr.top + nr.height / 2) - (br.top + br.height / 2) - 18;
    if(target < 0) target = 0;
    if(body.scrollTo) body.scrollTo({ top: target, behavior: smooth ? 'smooth' : 'auto' });
    else body.scrollTop = target;
  }
  function hubApplyZoneHeader(z){
    var MS = Stages();
    var tab = U.hubTab;
    U.hubTopZone = z;
    if(MS && (tab === 'normal' || tab === 'abyss')){
      var r = MS.regionsSummary(tab, stagesProg())[z];
      if(r){
        if($('mnHubTitle')) $('mnHubTitle').textContent = r.region;
        if($('mnHubSub')) $('mnHubSub').textContent = hubTabLabel(tab) + ' · ' + (z + 1) + ' / 6';
        fitHubSignName();
      }
    }
    var scr = $('screen-mine');
    if(scr && (tab === 'normal' || tab === 'abyss')){
      scr.dataset.zone = String(z);
      var reg = D.REGIONS[z] || D.REGIONS[0];
      scr.style.setProperty('--mn-photo', 'url("../' + reg.bg + '")');
    }
  }
  function hubSyncTop(){
    var body = $('mnHubBody');
    if(!body || !body.querySelectorAll || !body.getBoundingClientRect || !body.clientHeight) return;
    var zones = body.querySelectorAll('.mn-zone-map');
    if(!zones || !zones.length) return;
    var br = body.getBoundingClientRect();
    var mid = body.scrollTop + body.clientHeight * 0.44;
    var best = 0, bestD = 1e12;
    for(var i = 0; i < zones.length; i++){
      var zr = zones[i].getBoundingClientRect();
      var c = body.scrollTop + (zr.top + zr.height / 2 - br.top);
      var d = Math.abs(c - mid);
      if(d < bestD){ bestD = d; best = i; }
    }
    hubApplyZoneHeader(best);
  }
  function bindHubScroll(){
    var body = $('mnHubBody');
    if(!body || !body.addEventListener || body.dataset.hubScroll) return;
    body.dataset.hubScroll = '1';
    var raf = 0;
    body.addEventListener('scroll', function(){
      if(raf) return;
      var fn = function(){ raf = 0; hubSyncTop(); };
      if(window.requestAnimationFrame) raf = window.requestAnimationFrame(fn);
      else fn();
    }, { passive: true });
  }

  /* ---- 스테이지 도전 팝업 (#mnStagePop) ---- */
  function stageRewardChips(r){
    var parts = [];
    if(!r) return '';
    if(r.coins) parts.push('<span>🪙 ' + fmt(r.coins) + '</span>');
    if(r.ore) parts.push('<span>' + ORE + ' ' + fmt(r.ore) + '</span>');
    if(r.cloth) parts.push('<span>🧵 ' + fmt(r.cloth) + '</span>');
    if(r.relic) parts.push('<span>🏺 ' + fmt(r.relic) + '</span>');
    if(r.rainbow) parts.push('<span>🌈 ' + fmt(r.rainbow) + '</span>');
    return parts.join('');
  }
  /* 탐험 지역 숙련도 조건 — 별이 하나라도 있는 지역은 막지 않는다 */
  function regionNeed(st){
    if(!window.ClawMastery || !st || st.mode !== 'normal') return 0;
    var prog = stagesProg() || {};
    for(var id in prog) if(id.indexOf('n' + (st.zone + 1) + '_') === 0 && starsOfId(prog, id) > 0) return 0;
    return window.ClawMastery.need('region', st.zone);
  }
  function stagePopHTML(st, cell){
    var MS = Stages();
    var stars = cell ? (cell.stars | 0) : 0;
    var best = cell ? (cell.best | 0) : 0;
    var u = cell ? !!cell.unlocked : !!(MS && MS.isUnlocked(st.id, stagesProg()));
    var claimed = claimedStarsOf(st.id);
    var t = st.targets || [0, 0, 0];
    var xp = st.xpBonus || [0, 0, 0];
    var sh = '';
    for(var i = 1; i <= 3; i++) sh += '<i class="' + (i <= stars ? 'on' : '') + '">★</i>';
    var h = '<div class="mn-spop-veil" data-spop-close></div>';
    h += '<div class="mn-spop-sheet" role="dialog" aria-modal="true" aria-labelledby="mnSpopTitle">';
    h += '<button type="button" class="mn-spop-x" id="mnSpopX" aria-label="닫기">×</button>';
    h += '<header class="mn-spop-head">';
    h += '<span class="mn-spop-no' + (st.isBoss ? ' boss' : '') + '">' + esc(st.no) + '</span>';
    h += '<div class="mn-spop-titles"><small class="mn-spop-mode">' + esc(hubTabLabel(st.mode)) + '</small><h3 id="mnSpopTitle">' + esc(st.region) + '</h3></div>';
    if(st.isBoss) h += '<span class="mn-spop-boss">👑 ' + (isEn() ? 'Boss' : '보스') + '</span>';
    h += '</header>';
    h += '<div class="mn-spop-starrow"><span class="mn-spop-stars" aria-hidden="true">' + sh + '</span>' +
      '<span class="mn-spop-best' + (best > 0 ? '' : ' none') + '">' +
      (best > 0 ? (isEn() ? 'Best ' + fmt(best) : '내 최고 ' + fmt(best) + '점') : (isEn() ? 'Not played yet' : '아직 도전 전')) + '</span></div>';
    h += '<ul class="mn-spop-stats">';
    h += '<li><small>' + (isEn() ? 'Energy' : '시작 에너지') + '</small><b>⚡ ' + st.energy + '</b></li>';
    h += '<li class="mn-spop-targets"><span><b>1★</b>' + fmt(t[0]) + '</span><span><b>2★</b>' + fmt(t[1]) + '</span><span><b>3★</b>' + fmt(t[2]) + '</span></li>';
    h += '</ul>';
    h += '<p class="mn-spop-label">' + (isEn() ? 'First clear rewards' : '최초 클리어 보상') + '</p>';
    h += '<ul class="mn-spop-rewards">';
    for(var k = 1; k <= 3; k++){
      var r = (st.reward && st.reward[k]) || null;
      var got = claimed >= k;
      h += '<li class="' + (got ? 'claimed' : '') + '"><span class="mn-spop-rk">★' + k + (got ? ' ✓' : '') + '</span>' +
        '<span class="mn-spop-rv">' + stageRewardChips(r) + '</span><small>+' + fmt(xp[k - 1] || 0) + ' XP</small></li>';
    }
    h += '</ul>';
    var needLv = u ? regionNeed(st) : 0;
    if(needLv){ u = false; h += '<p class="mn-spop-lock">🔒 ' + (isEn() ? 'Mining Lv.' + needLv : '광산 Lv.' + needLv) + '</p>'; }
    else if(!u) h += '<p class="mn-spop-lock">🔒 ' + (MS && MS.starNeed(st.id) > 1 ? tr('앞 스테이지 ★' + MS.starNeed(st.id)) : isEn() ? 'Clear the previous stage first' : '이전 스테이지를 먼저 클리어해 주세요') + '</p>';
    h += '<button type="button" class="mn-btn primary mn-spop-go" id="mnSpopGo" data-spop-go="' + st.id + '"' + (u ? '' : ' disabled aria-disabled="true"') + '>' +
      (isEn() ? 'Challenge' : '도전') + '</button>';
    h += '</div>';
    return h;
  }
  function openStagePop(stageId){
    var MS = Stages(), st = MS && MS.getStage(stageId);
    var host = $('mnStagePop');
    if(!st || !host) return false;
    var prog = stagesProg();
    var cell = { stars: starsOfId(prog, st.id), best: bestOfId(prog, st.id), unlocked: MS.isUnlocked(st.id, prog) };
    U.popStage = st.id;
    host.innerHTML = stagePopHTML(st, cell);
    host.hidden = false;
    if(host.classList) host.classList.add('open');
    if(host.setAttribute) host.setAttribute('data-mode', st.mode);
    return true;
  }
  function closeStagePop(){
    var host = $('mnStagePop');
    U.popStage = null;
    if(!host) return;
    host.hidden = true;
    if(host.classList) host.classList.remove('open');
    host.innerHTML = '';
  }

  /* 🎫 허브 입장권 배지 · 0장이면 하단 도전 버튼이 '상점에서 입장권 받기 →'로 바뀐다 (MINE_TICKETS_ENFORCED=true 일 때만) */
  function paintHubTickets(tk){
    var MS = Stages(), m = mineState();
    if(!tk && MS) tk = MS.getTickets(m ? m.tickets : null);
    if(!tk) return;
    if($('mnHubTicketN')) $('mnHubTicketN').textContent = tk.count + '/' + tk.refillTarget;
    if($('mnHubTicket')) $('mnHubTicket').classList.toggle('zero', tk.count <= 0);
    var noTk = ticketsEnforced() && tk.count <= 0;
    var contBtn = $('mnHubContinue'), contLabel = $('mnHubContinueLabel'), contGo = $('mnHubContinueGo');
    if(contBtn) contBtn.classList.toggle('zero-ticket', !!noTk);
    if(contLabel) contLabel.textContent = noTk ? tr('상점에서 입장권 받기 →') : (isEn() ? 'Challenge' : '도전하기');
    if(contGo) contGo.textContent = noTk ? '🎫' : tr('도전');
  }

  /* ---- MineHubKit1: 나무 간판·CTA 글자 자동 축소 + 상단 여백 실측 보정 ----
     · 간판(#mnHubTitle)은 safe_text_pct(간판 안쪽 78%×62%)을 넘지 않게 폰트 크기를 0.5px 씩 줄인다.
     · --mn-hub-top 은 레일(.mn-tab-rail) 아래 끝(+잠금 안내 칩)에서 첫 지역 리본이 바로 시작하도록 실측한다.
     · 테스트 하네스의 가짜 DOM 에서는 clientWidth/getBoundingClientRect 가 없어 그대로 빠져나온다. */
  function fitHubSignName(){
    var el = $('mnHubTitle'), host = el && el.parentNode;
    if(!el || !host || !host.clientWidth || typeof el.scrollWidth !== 'number') return;
    var max = (window.innerWidth && window.innerWidth <= 340) ? 14.5 : 17;
    var size = max;
    if(el.style) el.style.fontSize = size + 'px';
    var guard = 0;
    while(size > 9 && el.scrollWidth > host.clientWidth + 0.5 && guard++ < 40){
      size -= 0.5;
      if(el.style) el.style.fontSize = size + 'px';
    }
  }
  function fitHubContinueLabel(){
    var btn = $('mnHubContinue'), lb = $('mnHubContinueLabel'), no = $('mnHubContinueNo');
    if(!btn || !lb || !btn.clientWidth || typeof lb.scrollWidth !== 'number') return;
    var size = (window.innerWidth && window.innerWidth <= 340) ? 15 : 17;
    function tooWide(){
      var noW = (no && no.textContent) ? (no.offsetWidth || 0) + 5 : 0;
      return (lb.scrollWidth + noW) > (btn.clientWidth - 84);
    }
    if(lb.style) lb.style.fontSize = size + 'px';
    if(no && no.style) no.style.fontSize = size + 'px';
    var guard = 0;
    while(size > 11 && tooWide() && guard++ < 24){
      size -= 0.5;
      if(lb.style) lb.style.fontSize = size + 'px';
      if(no && no.style) no.style.fontSize = size + 'px';
    }
  }
  function syncHubTopInset(){
    var hub = $('mnHub');
    if(!hub || !hub.querySelector || typeof hub.getBoundingClientRect !== 'function') return;
    var rail = hub.querySelector('.mn-tab-rail');
    if(!rail || typeof rail.getBoundingClientRect !== 'function') return;
    var hr = hub.getBoundingClientRect(), rr = rail.getBoundingClientRect();
    if(!hr.height || !rr.height) return;
    var bottom = rr.bottom;
    var lock = $('mnHubLock');
    if(lock && !lock.hidden && typeof lock.getBoundingClientRect === 'function'){
      var lr = lock.getBoundingClientRect();
      if(lr.height > 0 && lr.bottom > bottom) bottom = lr.bottom;
    }
    var top = Math.max(60, Math.round(bottom - hr.top + 2));
    if(hub.style && hub.style.setProperty) hub.style.setProperty('--mn-hub-top', top + 'px');
  }

  function renderHub(opts){
    opts = opts || {};
    var MS = Stages();
    if(!MS) return;
    var m = mineState();
    var prog = stagesProg();
    var tk = MS.getTickets(m ? m.tickets : null);
    var unlocked = MS.isAbyssAndEndlessUnlocked(prog);
    var tab = (U.hubTab === 'abyss') ? 'abyss' : (U.hubTab === 'endless' ? 'endless' : 'normal');
    if(tab === 'endless' && unlocked) tab = 'normal';
    U.hubTab = tab;
    /* 입장권 — 단일 풀 N/5 (자정 충전 기준선 5 · 상한 없음). 예: 3/5 · 5/5 · 172/5 */
    paintHubTickets(tk);
    var contBtn = $('mnHubContinue');
    /* 탭 */
    ['normal', 'abyss', 'endless'].forEach(function(t){
      var b = $('mnTab' + t.charAt(0).toUpperCase() + t.slice(1));
      if(!b) return;
      var span = b.querySelector ? b.querySelector('.mn-tab-t') : null;
      if(span) span.textContent = hubTabLabel(t);
      b.classList.toggle('on', t === tab);
      b.setAttribute('aria-selected', t === tab ? 'true' : 'false');
      b.classList.toggle('locked', t !== 'normal' && !unlocked);
    });
    if($('mnTabAbyssLock')) $('mnTabAbyssLock').hidden = unlocked;
    if($('mnTabEndlessLock')) $('mnTabEndlessLock').hidden = unlocked;
    /* 바로 이어하기 */
    var cont = MS.getContinueTarget(prog, m ? m.stageLast : null);
    U.continueTarget = cont;
    var cReg = $('mnHubContinueRegion'), cNo = $('mnHubContinueNo'), cMeta = $('mnHubContinueMeta');
    if(cont && cont.mode === 'endless'){
      if(cReg) cReg.textContent = '무한 탐험';
      if(cNo) cNo.textContent = '';
      if(cMeta) cMeta.textContent = '';
    } else if(cont && cont.stage){
      if(cReg) cReg.textContent = cont.stage.region;
      if(cNo) cNo.textContent = cont.stage.no;
      var contNeed = regionNeed(cont.stage);
      if(cMeta) cMeta.textContent = contNeed ? (isEn() ? '🔒 Mining Lv.' + contNeed : '🔒 광산 Lv.' + contNeed) : '★ ' + starsOfId(prog, cont.stage.id) + '/3 · ' +
        (isEn() ? 'Goal ' + fmt(cont.stage.targets[0]) : '목표 ' + fmt(cont.stage.targets[0]) + '점');
    } else {
      if(cReg) cReg.textContent = '새싹 광산';
      if(cNo) cNo.textContent = '1-1';
      if(cMeta) cMeta.textContent = '';
    }
    if(contBtn && contBtn.classList) contBtn.classList.toggle('no-meta', !(cMeta && cMeta.textContent));
    /* 잠금 안내 칩 + 잠금 박스 */
    var cleared = clearedCount('normal');
    var lockedTab = (tab !== 'normal' && !unlocked);
    if($('mnHub') && $('mnHub').classList) $('mnHub').classList.toggle('locked-tab', lockedTab);
    if($('mnHubLock')) $('mnHubLock').hidden = !lockedTab;
    if($('mnHubLockTxt')) $('mnHubLockTxt').textContent = isEn()
      ? 'Unlocks after clearing all 30 Explore · ' + cleared + '/30'
      : '탐험 30판 클리어 시 해금 · ' + cleared + '/30';
    var lbox = $('mnHubLockedBox');
    if(lbox){
      lbox.hidden = !lockedTab;
      if(lockedTab){
        lbox.innerHTML = '<b>🔒 ' + (tab === 'endless' ? (isEn() ? 'Endless Expedition' : '무한 탐험') : (isEn() ? 'Abyss' : '심연')) + '</b>' +
          '<p>' + (isEn() ? 'Clear all 30 Explore stages to unlock' : '탐험 30판을 모두 클리어하면 열려요') + '</p>' +
          (tab === 'endless' ? '<p class="mn-hub-locked-sub">' + (isEn() ? 'The endless mine and score ranking open after all 30 Explore stages' : '지금의 끝없는 광산 탐험과 점수 랭킹은 탐험 30판을 모두 클리어하면 열려요') + '</p>' : '') +
          '<p class="mn-hub-locked-n">' + cleared + '/30</p>';
      } else {
        lbox.innerHTML = '';
      }
    }
    /* 본문 — 세로 스크롤 스테이지 맵 (무한 잠금 탭은 빈 화면 + 잠금 박스) */
    /* 잠금 안내 칩 표시 여부까지 반영해 상단 여백을 실측 보정 (리본이 레일 바로 아래에서 시작) */
    syncHubTopInset();
    var body = $('mnHubBody');
    var focusId = null, focusZone = 0;
    var keepScroll = (opts.scroll === false);
    if(tab === 'normal' || tab === 'abyss'){
      focusId = opts.focus || hubFocusStage(tab);
      focusZone = hubFocusZone(tab, focusId);
      if(body){
        body.innerHTML = hubMapHTML(tab, focusId, focusZone);
        if(!keepScroll) body.scrollTop = 0;
      }
      bindHubScroll();
      hubApplyZoneHeader(focusZone);
      if(!keepScroll) scrollHubToNode(focusId, !!opts.smooth);
      else hubSyncTop();
    } else {
      if(body) body.innerHTML = '';
      U.hubTopZone = 0;
      if($('mnHubTitle')) $('mnHubTitle').textContent = isEn() ? 'Endless' : '무한';
      if($('mnHubSub')) $('mnHubSub').textContent = hubTabLabel('endless');
    }
    applyHubTheme(tab, focusZone);
    /* 간판·CTA 글자 자동 축소(실브라우저) */
    fitHubSignName();
    fitHubContinueLabel();
    if(opts.pop) openStagePop(opts.pop);
  }
  function showHub(opts){
    opts = opts || {};
    var MS = Stages();
    if(!MS) return;
    var m = mineState();
    var prog = stagesProg();
    var unlocked = MS.isAbyssAndEndlessUnlocked(prog);
    var cont = MS.getContinueTarget(prog, m ? m.stageLast : null);
    U.continueTarget = cont;
    if(opts.tab) U.hubTab = opts.tab;
    if(!U.hubTab) U.hubTab = (cont && cont.mode === 'abyss' && unlocked) ? 'abyss' : 'normal';
    if(opts.zone != null && (U.hubTab === 'normal' || U.hubTab === 'abyss')){
      if(!U.hubZones) U.hubZones = { normal:null, abyss:null };
      U.hubZones[U.hubTab] = opts.zone;
    }
    showHubView();
    renderHub({ focus: opts.focus || null, pop: opts.pop || null, smooth: false });
    /* 🎫 P3 — 로그인 유저는 허브에 들어올 때마다 서버 단일 입장권 풀 {day, count} 를 맞춘다 (게스트는 no-op) */
    try{ syncTickets(false); }catch(e){}
  }
  function showHubFor(mode, zone){
    var tab = (mode === 'abyss') ? 'abyss' : 'normal';
    U.hubTab = tab;
    if(zone != null){
      if(!U.hubZones) U.hubZones = { normal:null, abyss:null };
      U.hubZones[tab] = zone;
    }
    showHub();
  }
  function selectHubTab(tab){
    var MS = Stages();
    if(!MS) return;
    var unlocked = MS.isAbyssAndEndlessUnlocked(stagesProg());
    if(tab === 'endless' && unlocked){ U.hubTab = 'endless'; switchToEndless(); return; }
    var changed = (U.hubTab !== tab);
    U.hubTab = tab;
    renderHub({ smooth: changed });
  }
  function continueNow(){
    var t = U.continueTarget;
    if(!t) return;
    if(hubTicketBlocked()){ openShopAdRewards(); return; }
    if(t.mode === 'endless') switchToEndless();
    else if(t.stageId) startStage(t.stageId);
  }
  /* 🎫 입장권 소모 강제 플래그(MS.CONFIG.MINE_TICKETS_ENFORCED) — P3 전환 전에는 false 라 항상 통과 */
  function ticketsEnforced(){
    var MS = Stages();
    return !!(MS && MS.CONFIG && MS.CONFIG.MINE_TICKETS_ENFORCED === true);
  }
  function hubTicketBlocked(){
    if(!ticketsEnforced()) return false;
    var MS = Stages(), m = mineState();
    if(!MS || !m) return false;
    return MS.getTickets(m.tickets).count <= 0;
  }
  /* 1판 시작 전 입장권 1장 소모 — 단일 풀 count−1. 0장이면 상점 입장권 섹션으로 안내
     (광산 안에서 광고 팝업을 띄우지 않는다 · 확정 [#46722]) */
  function spendTicketForRun(){
    if(!ticketsEnforced()) return true;
    var MS = Stages(), m = mineState();
    if(!MS || !m) return true;
    var next = MS.spendTicket ? MS.spendTicket(m.tickets) : null;
    if(!next){
      toast('오늘 입장권을 다 썼어요 · 상점에서 입장권을 받아 보세요');
      openShopAdRewards();
      return false;
    }
    m.tickets = next;
    try{ Link().save(); }catch(e){}
    return true;
  }
  /* 상점 → 추천 탭의 광고 보상 섹션(#shopAdGift)으로 이동·스크롤 */
  function openShopAdRewards(){
    try{
      closeStagePop();
      closeDlg($('mnPanel')); closeDlg($('mnSummary'));
      var MR = window.MyRoom;
      if(MR && MR.ui){ MR.ui.shopCat = 'general'; MR.ui.shopPage = 0; MR.ui.fromMap = false; }
      var g = window.ClawTown && window.ClawTown.game;
      if(g && g.showScreen) g.showScreen('myroom-interior');
      setTimeout(function(){
        var el = document.getElementById('shopAdGift');
        if(el && el.scrollIntoView){
          try{ el.scrollIntoView({ block:'start', behavior:'smooth' }); }catch(e){ el.scrollIntoView(); }
        }
        setTimeout(function(){ if(el && el.scrollIntoView) el.scrollIntoView({ block:'start' }); }, 260);
      }, 80);
      return true;
    }catch(e){ return false; }
  }
  function switchToEndless(){
    var MS = Stages();
    if(!MS) return;
    if(!MS.isAbyssAndEndlessUnlocked(stagesProg())){ toast('탐험 30판을 모두 클리어하면 열려요'); return; }
    showBoardView();
    S.stageDef = null; S.mode = 'endless'; S.stageId = null; S.stageZone = null;
    S.revived = false; S.stageOutcome = null; S.hudKeep = false;
    S.stageSession = ''; S.stageStartedAt = 0; S.scoreSession = '';
    S.over = true;
    S.x = 3; S.y = 0; S.deep = 0; S.loot = 0; S.rare = 0; S.relic = 0;
    S.energy = S.cap = START_ENERGY;
    if(!U.party.length) restoreParty();
    if(!U.party.length) U.party = autoParty();
    S.active = U.party.slice(); S.team = S.active.map(talentOf); S.bonus = sum(S.active);
    var scr = $('screen-mine');
    if(scr){ delete scr.dataset.mode; delete scr.dataset.zone; scr.style.setProperty('--mn-deep', '0'); }
    paintChrome(); paintBoard(); paintTeam(); fitBoard();
    $('mnNote').textContent = '탐험대를 정하고 광산에 들어가 보자!';
    openPanel();
    window.FeatureGuides?.mine();
  }
  /* 🎫 스테이지 시작 — 로그인 유저는 서버가 1장 차감 + 세션 토큰 발급(start_mine_stage_run, tickets_enforced=true).
     게스트는 기기 입장권으로 로컬 진행. 서버 오류가 입장권·잠금이면 안내하고, 그 밖(오프라인 등)은 로컬 폴백. */
  function startStage(stageId){
    var MS = Stages(), st = MS && MS.getStage(stageId);
    if(!st) return false;
    if(!MS.isUnlocked(st.id, stagesProg())){
      toast(MS.starNeed(st.id) > 1 ? '앞 스테이지에서 별 ' + MS.starNeed(st.id) + '개가 필요해요' : '앞 스테이지를 먼저 클리어해 주세요');
      return false;
    }
    var needLv = regionNeed(st);
    if(needLv){ toast('광산 Lv.' + needLv + '에 들어갈 수 있어요'); return false; }
    if(!U.party.length) restoreParty();
    if(U.party.length !== 3) U.party = autoParty();
    if(U.party.length !== 3){ toast('탐험대를 먼저 골라 주세요'); return false; }
    var acc = serverAcc();
    if(!acc){
      if(!spendTicketForRun()) return false;
      enterStage(st, '');
      return true;
    }
    if(U.stagePending) return false;
    U.stagePending = true;
    cloudApi().rpcRaw('start_mine_stage_run', { p_player_id: acc.id, p_token: acc.token, p_stage_id: st.id }).then(function(r){
      U.stagePending = false;
      if(r && r.ok && typeof r.data === 'string' && r.data.length >= 16){
        enterStage(st, r.data);
        syncTickets(true);          /* 서버가 1장 차감한 새 count 로 맞춘다 */
        return;
      }
      var kind = serverErrKind(r && r.error);
      if(kind === 'no-ticket' || kind === 'abyss-locked' || kind === 'stage-locked' || kind === 'unknown-stage'){
        sayServerErr(kind);
        return;
      }
      fallbackLocalStage(st);       /* 오프라인 · 예상 밖 오류 — 예전 로컬 경로 */
    }).catch(function(){ U.stagePending = false; fallbackLocalStage(st); });
    return true;
  }
  function enterStage(st, session){
    closeStagePop();
    closeDlg($('mnSummary')); closeDlg($('mnPanel'));
    if(!U.hubZones) U.hubZones = { normal:null, abyss:null };
    U.hubTab = st.mode; U.hubZones[st.mode] = st.zone;
    showBoardView();
    begin(true, { mode: st.mode, stageId: st.id, session: session || '' });
  }
  function fallbackLocalStage(st){
    if(!spendTicketForRun()) return false;
    enterStage(st, '');
    return true;
  }
  /* 무한모드 새 탐험 — 로그인 유저는 start_mine_run 이 1장 차감 + 세션 토큰 발급. 부족하면 상점으로 안내 */
  function startEndless(){
    var acc = serverAcc();
    if(!acc){
      if(!spendTicketForRun()) return false;
      begin(true);
      return true;
    }
    if(U.endlessPending) return false;
    U.endlessPending = true;
    cloudApi().rpcRaw('start_mine_run', { p_player_id: acc.id, p_token: acc.token }).then(function(r){
      U.endlessPending = false;
      if(r && r.ok && typeof r.data === 'string' && r.data.length >= 16){
        begin(true, { session: r.data });
        syncTickets(true);
        return;
      }
      var kind = serverErrKind(r && r.error);
      if(kind === 'no-ticket'){ sayServerErr(kind); return; }
      if(!spendTicketForRun()) return;
      begin(true);
    }).catch(function(){ U.endlessPending = false; if(!spendTicketForRun()) return; begin(true); });
    return true;
  }

  function closeSummaryTo(){
    var d = S.summary;
    closeDlg($('mnSummary'));
    if(d && d.stage && (d.mode === 'normal' || d.mode === 'abyss') && !d.practice) showHubFor(d.mode, d.stage.zone);
    else openPanel();
  }

  /* ---------- 정산 팝업 — 스테이지 모드 블록 (별 · 최초 보상 · 다음 스테이지/다시 도전/광산으로) ---------- */
  function paintStageSummary(d){
    var host = $('mnSumStage');
    var stageMode = !!(d && d.stage && (d.mode === 'normal' || d.mode === 'abyss') && !d.practice);
    if(host) host.hidden = !stageMode;
    U.sumNext = null;
    if(!stageMode){
      if($('mnSummaryTitle')) $('mnSummaryTitle').textContent = '탐험 정산';
      if($('mnSumNext')){ $('mnSumNext').hidden = false; $('mnSumNext').disabled = false; $('mnSumNext').textContent = '인형·지형 고르기'; $('mnSumNext').className = 'mn-btn primary'; }
      if($('mnSumRetry')) $('mnSumRetry').hidden = true;
      if($('mnSumMine')) $('mnSumMine').hidden = true;
      if($('mnSumTown')) $('mnSumTown').hidden = false;
      return false;
    }
    var MS = Stages(), st = d.stage;
    if($('mnSummaryTitle')) $('mnSummaryTitle').textContent = '스테이지 정산';
    if($('mnSumStageNo')) $('mnSumStageNo').textContent = st.no;
    if($('mnSumStageName')) $('mnSumStageName').textContent = st.region;
    if($('mnSumStarsBig')) $('mnSumStarsBig').innerHTML = starStripHTML(d.stars, 3);
    if($('mnSumRevive')) $('mnSumRevive').hidden = !d.revived;
    var first = $('mnSumFirst');
    if(first){
      var diff = d.firstClearDiff;
      var html = '';
      if(diff && !diff.isZero){
        var r = diff.reward || {};
        var parts = [];
        if(r.coins) parts.push('<span>🪙 +' + fmt(r.coins) + '</span>');
        if(r.ore) parts.push('<span>' + ORE + ' +' + fmt(r.ore) + '</span>');
        if(r.cloth) parts.push('<span>🧵 +' + fmt(r.cloth) + '</span>');
        if(r.relic) parts.push('<span>🏺 +' + fmt(r.relic) + '</span>');
        if(r.rainbow) parts.push('<span>🌈 +' + fmt(r.rainbow) + '</span>');
        /* 🎫 P3 — 서버 제출 판은 응답 전까지 '지급 확인 중…', 실패하면 제출 실패로 정직하게 표기 */
        var grantTxt = d.submitted ? '지급 완료' : d.submitFailed ? '제출 실패 (미지급)' : d.xpPending ? '지급 확인 중…' : '지급 완료';
        html += '<p class="mn-sum-first-title"><span>최초 클리어 보상</span><em class="mn-sum-granted">' + esc(grantTxt) + '</em></p>';
        html += '<ul class="mn-sum-first-list">' + parts.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ul>';
        if(diff.xpBonus) html += '<p class="mn-sum-first-xp"><span>보너스 XP</span> <b>+' + fmt(diff.xpBonus) + '</b><small>' +
          esc(d.submitted ? '적립 완료' : d.submitFailed ? '제출 실패 (미지급)' : '서버 반영 대기') + '</small></p>';
      } else if(!(d.stars >= 1)){
        html += '<p class="mn-sum-first-zero">1★ 이상을 달성하면 별 보상을 받아요</p>';
      } else {
        html += '<p class="mn-sum-first-zero">이미 받은 별 보상</p>';
      }
      first.innerHTML = html;
    }
    var next = null;
    if(MS){
      var nx = MS.nextStage(st.id);
      if(nx && d.stars >= 1 && MS.isUnlocked(nx.id, stagesProg())){ next = nx; U.sumNext = nx.id; }
    }
    var nbtn = $('mnSumNext'), rbtn = $('mnSumRetry'), mbtn = $('mnSumMine');
    if(nbtn){
      if(next){ nbtn.hidden = false; nbtn.disabled = false; nbtn.textContent = '다음 스테이지'; nbtn.className = 'mn-btn primary'; }
      else if(MS && nx && d.stars >= 1 && MS.starNeed(nx.id) > d.stars){ nbtn.hidden = false; nbtn.disabled = true; nbtn.textContent = '🔒 다음 스테이지 ★' + MS.starNeed(nx.id); nbtn.className = 'mn-btn ghost'; }
      else { nbtn.hidden = true; nbtn.textContent = ''; }
    }
    if(rbtn){ rbtn.hidden = false; rbtn.textContent = '다시 도전'; rbtn.className = 'mn-btn' + (next ? '' : ' primary'); }
    if(mbtn){ mbtn.hidden = false; mbtn.textContent = '광산으로'; mbtn.className = 'mn-btn ghost'; }
    if($('mnSumTown')) $('mnSumTown').hidden = true;
    return true;
  }

  /* ---------------- 화면 열기 ---------------- */
  function open(){
    enterMine();
    /* 파코의 광산 안내는 탐험대 편성 패널·보드 흐름에 맞춰진 대사라 무한 모드 준비 화면/복원된 무한 판에서만 띄운다
       (허브에서는 대사가 가리킬 대상이 없고 탭을 막아 버린다) */
    if(U.view === 'board' && !isStageRun()) window.FeatureGuides?.mine();
  }

  function enterMine(){
    bind();
    refreshBag();
    cutinPreloadFrames();          /* 프레임 4종을 미리 받아 컷인이 바로 뜨게 */
    var b = bag();
    S.record = b.best || 0;
    if(!U.ready){
      U.ready = true;
      var restored = restore();
      if(restored){
        showBoardView();
        if(S.settling){ draw(''); openPanel(); return; }
        if(S.waiting) camp(true);
        else draw('저장한 탐험을 이어가요');
        return;
      }
    }
    /* 소진 창·정산 실패 창이 뜬 채 다른 화면에 다녀왔으면 그 창부터 다시 — 정산하지 않은 판을 잃지 않게 */
    if(S.currentRun && (S.rescue || S.settling)){
      showBoardView();
      draw($('mnNote').textContent);
      openPanel();
      return;
    }
    if(S.currentRun && !S.over){
      showBoardView();
      if(S.waiting){ camp(true); return; }   /* 쉼터 선택 중에 화면을 나갔다 돌아오면 보호 단계부터 다시 */
      draw($('mnNote').textContent);
      return;
    }
    if(!U.party.length) restoreParty();
    if(!U.party.length) U.party = autoParty();
    /* 🗺️ 진행 중인 판이 없으면 스테이지 허브(3탭) ― 무한 탭은 기존 진입 화면을 그대로 연다 */
    showHub();
  }

  /* 모듈을 읽자마자 화면 전환을 지켜본다 — 첫 진입 이벤트를 놓치지 않게 */
  function init(){
    bind();
    var screen = $('screen-mine');
    if(screen && screen.classList.contains('active')) open();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.MineScreen = {
    open: open,
    state: S,
    ui: U,
    begin: begin,
    draw: draw,
    restStage: function(){ return rest.stage; },
    /* 검수·미리보기용 — 장신구 합산 효과(감쇠 포함)를 그대로 계산한다 */
    bonusOf: function(ids){ return sum(ids || (S.active.length ? S.active : U.party)); },
    /* 검수·미리보기용 — 지금 장착한 가구의 광산 효과 합산값(31~34) */
    furnOf: function(){ return furnFx(); },
    /* 검수·미리보기용 — 재능 컷인을 그대로 띄운다(효과는 적용하지 않음) */
    cutin: function(k, dollId, passive){
      return cutin(k, dollId || S.active[0], null, { passive: !!passive });
    }
  };
})();
