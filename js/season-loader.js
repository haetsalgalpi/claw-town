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
   · 🔁 자동 새로고침은 이 탭 세션에서 1회만 시도한다(sessionStorage 플래그).
     플래그를 쓴 뒤 다시 읽어 실제로 저장된 경우에만 자동 새로고침하고, 저장소를 쓸 수 없는
     환경(사파리 프라이빗·제한 인앱 등)에서는 자동 새로고침 없이 바로 수동 안내를 띄운다.
     오프라인 등으로 번들 로드가 실패하면 로비 재진입마다 새로고침을 반복하지 않고,
     간단한 안내와 '다시 시도' 버튼(수동 재시도)을 띄운다.
   · 클라이언트 시계는 표시용일 뿐이다 — 오픈 전 lmd_* 획득 저장은 서버(save_player)가 거부한다.
   ========================================================= */
(function(){
  'use strict';
  var V = 'R4Split4';
  var OPEN_AT = '2027-01-01T00:00:00+09:00';
  var PENDING_KEY = 'claw_season_pending_screen';
  var AUTO_RETRY_KEY = 'claw_season_auto_retry';
  var NOTICE_ID = 'clawSeasonRetryNotice';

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

  /* 🔁 자동 새로고침 1회 제한 — 같은 탭 세션에서 자동 재시도를 이미 썼는지 기억한다 */
  function autoRetryUsed(){
    try { return window.sessionStorage.getItem(AUTO_RETRY_KEY) === '1'; } catch(e){ return false; }
  }
  /* 쓰고 다시 읽어 실제로 저장된 경우에만 true — 저장소가 막힌 환경에서는 false 로 수동 안내로 보낸다 */
  function markAutoRetry(){
    try {
      window.sessionStorage.setItem(AUTO_RETRY_KEY, '1');
      return window.sessionStorage.getItem(AUTO_RETRY_KEY) === '1';
    } catch(e){ return false; }
  }
  function clearAutoRetry(){
    try { window.sessionStorage.removeItem(AUTO_RETRY_KEY); } catch(e){}
  }

  function retryNoticeText(){
    var msg = '시즌 업데이트를 불러오지 못했어요. 다시 시도해 주세요.';
    var btn = '다시 시도';
    try {
      if(window.I18n && typeof window.I18n.tr === 'function'){
        msg = window.I18n.tr(msg) || msg;
        btn = window.I18n.tr(btn) || btn;
      }
    } catch(e){}
    return { msg: msg, btn: btn };
  }
  function removeRetryNotice(){
    try {
      var old = document.getElementById(NOTICE_ID);
      if(old && old.parentNode) old.parentNode.removeChild(old);
    } catch(e){}
  }
  function retryFromNotice(){
    var box = document.getElementById(NOTICE_ID);
    var target = box ? (box.getAttribute('data-target') || '') : '';
    removeRetryNotice();
    try { if(target) window.sessionStorage.setItem(PENDING_KEY, target); } catch(e){}
    try { window.location.reload(); } catch(e){}
  }
  /* 번들 로드 실패 안내 — '다시 시도' 버튼은 사용자가 누를 때만 한 번 새로고침한다 */
  function showRetryNotice(target){
    if(document.getElementById(NOTICE_ID)) return;
    try {
      if(!document.body) return;
      var tx = retryNoticeText();
      var box = document.createElement('div');
      box.id = NOTICE_ID;
      box.setAttribute('role', 'alert');
      box.setAttribute('data-target', target || '');
      box.style.cssText = 'position:fixed;left:12px;right:12px;bottom:16px;z-index:99999;display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:14px;background:#2b2140;color:#fff;font:14px/1.4 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.28);';
      var span = document.createElement('span');
      span.style.cssText = 'flex:1;min-width:0;';
      span.textContent = tx.msg;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'clawSeasonRetryBtn';
      btn.textContent = tx.btn;
      btn.style.cssText = 'flex:0 0 auto;padding:8px 12px;border:0;border-radius:10px;background:#ff5fa2;color:#fff;font:600 14px/1 system-ui,sans-serif;cursor:pointer;';
      box.appendChild(span);
      box.appendChild(btn);
      document.body.appendChild(box);
    } catch(e){}
  }
  /* 화면 안내(첫 방문 투어 등)가 클릭을 가로채기 전에, 이 로더가 먼저 '다시 시도' 버튼을 받는다 */
  try {
    window.addEventListener('click', function(e){
      var t = e.target;
      if(t && t.closest && t.closest('#clawSeasonRetryBtn')){
        e.preventDefault();
        e.stopImmediatePropagation();
        retryFromNotice();
      }
    }, true);
  } catch(e){}

  function reloadTo(screen){
    if(!screen || bundleLoaded()) return;
    if(!shouldLoadNow()) return;
    if(autoRetryUsed()){
      /* 이미 자동 재시도를 한 번 했는데도 번들이 안 실렸다 — 새로고침하지 않고 수동 재시도 안내 */
      showRetryNotice(screen === 'lobby' ? 'lobby' : '');
      return;
    }
    if(!markAutoRetry()){
      /* sessionStorage 에 쓸 수 없는 환경 — 자동 새로고침을 하지 않고 바로 수동 재시도 안내 */
      showRetryNotice(screen === 'lobby' ? 'lobby' : '');
      return;
    }
    try { window.sessionStorage.setItem(PENDING_KEY, screen); } catch(e){}
    try { window.location.reload(); } catch(e){}
  }
  /* 새로고침으로 시즌 번들이 실제로 실린 뒤에만 맡겨 둔 화면을 돌려준다(한 번만) */
  function takePendingScreen(){
    try {
      var s = window.sessionStorage.getItem(PENDING_KEY);
      if(!s) return '';
      window.sessionStorage.removeItem(PENDING_KEY);
      if(!bundleLoaded()){
        /* 자동/수동 새로고침 뒤에도 번들을 못 실었다 — 안내와 수동 재시도 버튼 */
        showRetryNotice(s === 'lobby' ? 'lobby' : '');
        return '';
      }
      clearAutoRetry();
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
          if(autoRetryUsed() || !markAutoRetry()){ showRetryNotice(''); return; }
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

  function start(){
    if(bundleLoaded()) clearAutoRetry();
    watchAccount();
    watchScreen();
  }
  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', start);
  } else { start(); }
})();
