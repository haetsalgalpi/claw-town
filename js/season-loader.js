/* =========================================================
   season-loader.js — 🗓 시즌 번들 로더 (R4 · 잃어버린 한 짝 보관소)
   · 2027-01-01 00:00 KST 오픈 전에는 일반 유저에게 시즌 번들을 싣지 않는다.
     (R4 데이터·문구·CSS 는 js/r4-lost-mitten.js · css/r4-lost-mitten.css 에만 있고,
      기본 data.js · i18n-en.js · mine-data.js · app.css/town.css 에는 없다.)
   · 오픈 시각이 지났거나, 이 기기에 클로타운 시장 계정이 저장돼 있으면
     지금 바로 시즌 번들과 전용 CSS 를 싣는다.
   · 시장 계정이 새 기기에서 로그인하면(계정 변경 알림) 한 번 새로고침해서
     시즌 번들을 싣는다. 로그아웃 후에도 기존 seasonVisible 가드가 미리보기를 막는다.
   · ⏰ 자정(오픈 시각) 전부터 켜 둔 화면에서 오픈 후 뽑기방(lobby)에 다시 들어오면:
     번들이 아직 안 실렸으므로, 들어가려던 화면을 sessionStorage 에 맡겨 두고 새로고침한다.
     새로고침 뒤 이 로더가 시즌 번들을 싣고, game.js 가 맡겨 둔 뽑기방 화면을 이어서 연다.
   · 클라이언트 시계는 표시용일 뿐이다 — 오픈 전 lmd_* 획득 저장은 서버(save_player)가 거부한다.
   ========================================================= */
(function(){
  'use strict';
  var V = 'R4Split2';
  var OPEN_AT = '2027-01-01T00:00:00+09:00';
  var PENDING_KEY = 'claw_season_pending_screen';

  function openNow(){
    try { return Date.now() >= Date.parse(OPEN_AT); } catch(e){ return false; }
  }
  function storedMayor(){
    try {
      var raw = window.localStorage.getItem('claw_town_orig_v1:account');
      if(!raw) return false;
      var acc = JSON.parse(raw);
      return !!(acc && acc.nickname && String(acc.nickname).replace(/\s+/g, '') === '클로타운시장');
    } catch(e){ return false; }
  }
  function mayorNow(){
    try {
      return !!(window.ClawCloud && typeof window.ClawCloud.isMayor === 'function' && window.ClawCloud.isMayor());
    } catch(e){ return false; }
  }
  function bundleLoaded(){
    return !!(window.ClawSeason && window.ClawSeason.has('lost_mitten_desk'));
  }
  function shouldLoadNow(){
    return openNow() || storedMayor();
  }

  if(shouldLoadNow()){
    document.write('<link rel="stylesheet" href="css/r4-lost-mitten.css?v=' + V + '">');
    document.write('<script src="js/r4-lost-mitten.js?v=' + V + '"><\/script>');
  }

  function reloadTo(screen){
    if(!screen || bundleLoaded()) return;
    if(!shouldLoadNow()) return;
    try { window.sessionStorage.setItem(PENDING_KEY, screen); } catch(e){}
    try { window.location.reload(); } catch(e){}
  }
  /* 새로고침으로 시즌 번들이 실제로 실린 뒤에만 맡겨 둔 화면을 돌려준다(한 번만) */
  function takePendingScreen(){
    try {
      var s = window.sessionStorage.getItem(PENDING_KEY);
      if(!s) return '';
      window.sessionStorage.removeItem(PENDING_KEY);
      if(!bundleLoaded()) return '';
      return s === 'lobby' ? 'lobby' : '';
    } catch(e){ return ''; }
  }

  window.ClawSeasonLoader = {
    openAt: OPEN_AT,
    loaded: bundleLoaded,
    shouldLoadNow: shouldLoadNow,
    takePendingScreen: takePendingScreen
  };

  /* 시장 계정이 로그인해서 지금 막 시즌 번들이 필요해지면 한 번 새로고침 */
  function watchAccount(){
    try {
      if(!window.ClawCloud || typeof window.ClawCloud.onChange !== 'function') return;
      window.ClawCloud.onChange(function(){
        if(bundleLoaded()) return;
        if(mayorNow() || shouldLoadNow()){
          try { window.location.reload(); } catch(e){}
        }
      });
    } catch(e){}
  }

  /* ⏰ 자정 전부터 켜 둔 화면: 오픈 시각이 지난 뒤 뽑기방에 다시 들어오면
     시즌 번들을 싣기 위해 새로고침하고, 들어가려던 화면을 맡겨 둔다. */
  function watchScreen(){
    try {
      document.addEventListener('claw:screen', function(e){
        try {
          if(bundleLoaded()) return;
          var name = e && e.detail && e.detail.name;
          if(name !== 'lobby') return;
          if(!shouldLoadNow()) return;
          reloadTo('lobby');
        } catch(err){}
      });
    } catch(e){}
  }

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', function(){ watchAccount(); watchScreen(); });
  } else { watchAccount(); watchScreen(); }
})();
