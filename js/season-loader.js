/* =========================================================
   season-loader.js — 🗓 시즌 번들 로더 (R4 · 잃어버린 한 짝 보관소)
   · 2027-01-01 00:00 KST 오픈 전에는 일반 유저에게 시즌 번들을 싣지 않는다.
     (R4 데이터·문구·CSS 는 js/r4-lost-mitten.js · css/r4-lost-mitten.css 에만 있고,
      기본 data.js · i18n-en.js · mine-data.js · app.css/town.css 에는 없다.)
   · 오픈 시각이 지났거나, 이 기기에 클로타운 시장 계정이 저장돼 있으면
     지금 바로 시즌 번들과 전용 CSS 를 싣는다.
   · 시장 계정이 새 기기에서 로그인하면(계정 변경 알림) 한 번 새로고침해서
     시즌 번들을 싣는다. 로그아웃 후에도 기존 seasonVisible 가드가 미리보기를 막는다.
   · 클라이언트 시계는 표시용일 뿐이다 — 오픈 전 lmd_* 획득 저장은 서버(save_player)가 거부한다.
   ========================================================= */
(function(){
  'use strict';
  var V = 'R4Split1';
  var OPEN_AT = '2027-01-01T00:00:00+09:00';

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

  window.ClawSeasonLoader = {
    openAt: OPEN_AT,
    loaded: bundleLoaded,
    shouldLoadNow: shouldLoadNow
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
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchAccount);
  else watchAccount();
})();
