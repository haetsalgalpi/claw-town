/* =========================================================
   level-ui.js — 🎖️ 레벨 B안(만렙 50 · 48,000XP) 화면 · 서버 연동
   ---------------------------------------------------------
   · 계산 정본: js/level-data.js (window.ClawLevel)
   · 서버 정본: public.player_progress · public.xp_ledger
       claim_retroactive_xp  — 첫 호출에만 도감 확정 수집 소급 XP를 1회 지급하고
                               이미 소급했으면 현재 XP를 그대로 돌려준다(중복 지급 없음 · 0XP 정상값).
   · 화면: 상단 HUD 닉네임 캡슐 안 레벨(#levelStrip: 이름 옆 Lv.N·%, 아래 핑크 진행바)
          · 내 정보 모달 레벨 카드(#lvCard: 상세 XP 수치)
   · 2026-12-23 LevelHudMove: 마이룸 왼쪽 벽 레벨 스트립을 상단 닉네임 캡슐 하나로 통합.
     캡슐에는 Lv.N + 진행률(%) + 미니 XP 바만, 5,730 / 5,878 XP 상세는 프로필 카드에서.
   · 알바 성과 XP: 시작 start_parttime_session → 완료 정산 시 save_player(pushSave) 선저장
                   → settle_parttime_xp. 실패해도 알바·광산 본 흐름은 막지 않는다.
   · 광산 점수: mine.js 가 start_mine_run · submit_mine_run 을 직접 호출하고,
                결과를 받은 뒤 ClawLevelUI.refresh() 로 XP 표시를 맞춘다.
   · 정원 수확 XP: garden.js 가 수확 결과를 pushSave 하기 전에 claimGardenHarvest(list) 를 부른다.
                서버 claim_garden_harvest_xp 가 세이브의 밭 상태(씨앗·심은 시각)·최소 성장 시간·
                xp_ledger 유일 ref 로 검증해 지급하고, 받은 만큼 상단 캡슐·레벨 카드에 바로 반영한다.
   ========================================================= */
(function(){
  'use strict';

  var L = window.ClawLevel;
  var CACHE_PREFIX = 'levelProgress:';   /* 계정별 마지막 XP 캐시(오프라인 표시용) */
  var RETRY_GAP = 20000;                  /* 서버 실패 뒤 자동 재시도 간격 */
  var state = { accountId: null, xp: null, synced: false, syncing: null, lastTry: 0, retryTimer: 0 };
  var IDLE_WAIT = 600;                    /* 서버 저장이 끝나기를 기다렸다 다시 시도하는 간격 */

  function cloud(){ try { return window.ClawCloud || null; } catch (e) { return null; } }
  function account(){ var c = cloud(); return (c && c.account) ? c.account : null; }
  function Store(){ return window.ClawTown.storage; }
  function Art(){ return window.ClawArt || null; }
  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c];
    });
  }
  function isEn(){ try { return !!(window.I18n && window.I18n.getLang && window.I18n.getLang() === 'en'); } catch (e) { return false; } }
  function num(v){ var n = Number(v); return isFinite(n) ? Math.max(0, Math.round(n * 100) / 100) : 0; }
  function fmt(n){ return Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('ko-KR'); }
  function fmtXp(n){
    var v = Math.round((Number(n) || 0) * 100) / 100;
    return (Math.floor(v) === v) ? fmt(v) : v.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  }

  function cacheGet(id){
    try {
      var c = Store().get(CACHE_PREFIX + id, null);
      if (c && typeof c === 'object' && isFinite(Number(c.xp))) return num(c.xp);
    } catch (e) {}
    return null;
  }
  function cacheSet(id, xp){ try { Store().set(CACHE_PREFIX + id, { xp: xp, at: Date.now() }); } catch (e) {} }

  /* ---------- 서버 동기화 ---------- */
  function sync(){
    var c = cloud(), acc = account();
    if (!acc || !c || !c.rpcRaw) {
      if (state.accountId && !acc) { state.accountId = null; state.xp = null; state.synced = false; state.syncing = null; render(); }
      return Promise.resolve(null);
    }
    if (state.accountId !== acc.id) {
      state.accountId = acc.id; state.xp = cacheGet(acc.id); state.synced = false; state.syncing = null;
    }
    if (state.syncing) return state.syncing;
    /* ✅ 이 기기 기록을 올리는 중(save_player 진행·대기)이면 소급을 미룬다 — 서버 found 가 비어 있는
       순간에 claim 하면 0XP 로 1회 소급이 소모된다. 저장이 가만해지면 다시 부른다. */
    if (c.saveIdle && !c.saveIdle() && (state.idleTries || 0) < 12) {
      state.idleTries = (state.idleTries || 0) + 1;
      if (!state.retryTimer) {
        state.retryTimer = setTimeout(function(){ state.retryTimer = 0; sync(); }, IDLE_WAIT);
      }
      return Promise.resolve(state.xp);
    }
    state.idleTries = 0;
    state.lastTry = Date.now();
    var id = acc.id;
    state.syncing = c.rpcRaw('claim_retroactive_xp', { p_player_id: acc.id, p_token: acc.token }).then(function(r){
      state.syncing = null;
      if (state.accountId !== id) return state.xp;
      if (r && r.ok) {
        var v = Number(r.data);
        if (isFinite(v)) {
          state.xp = num(v); state.synced = true; cacheSet(id, state.xp);
          render();
          return state.xp;
        }
      }
      render();
      return state.xp;
    });
    return state.syncing;
  }
  /* 로그인·복원·화면 진입에서 불려도 서버 호출을 아끼도록: 같은 계정에 이미 값이 있으면 건너뛴다 */
  function ensure(){
    var acc = account();
    if (!acc) { sync(); return; }
    if (state.accountId !== acc.id) {
      state.accountId = acc.id; state.xp = cacheGet(acc.id); state.synced = false; state.syncing = null; state.lastTry = 0;
    }
    if (state.syncing || state.synced) return;
    if (state.retryTimer) return;                    /* 저장 완료를 기다리는 중 */
    if (Date.now() - state.lastTry < RETRY_GAP) return;
    sync();
  }

  /* ---------- 표시 ---------- */
  function info(){
    if (!account()) {
      return { level: 1, xp: 0, intoLevel: 0, span: 200, needForNext: 200, pct: 0, maxed: false, guest: true, estimated: false };
    }
    if (state.xp == null) return null;
    var i = L.levelOf(state.xp);
    i.pct = i.maxed ? 100 : Math.max(0, Math.min(100, Math.floor(i.intoLevel / (i.span || 1) * 100)));
    i.guest = false; i.estimated = !state.synced;
    return i;
  }
  function nextTotal(i){ return i.maxed ? L.CUMULATIVE[L.MAX_LEVEL] : L.CUMULATIVE[Math.min(L.MAX_LEVEL, i.level + 1)]; }

  function stripPaint(){
    var btn = document.getElementById('btnProfile');
    var strip = document.getElementById('levelStrip');
    var lv = document.getElementById('levelLabel');
    var pct = document.getElementById('levelPct');
    var bar = document.getElementById('levelBar');
    var fill = document.getElementById('levelFill');
    if (!strip || !lv || !pct || !bar || !fill) return;
    var i = info();
    var guest = !i || !!i.guest;
    if (btn) btn.classList.toggle('is-guest', guest);
    strip.classList.toggle('is-guest', guest);
    if (!i) {
      strip.classList.add('is-loading');
      lv.textContent = 'Lv.–';
      pct.textContent = '–';
      bar.setAttribute('aria-valuenow', '0');
      bar.setAttribute('aria-valuetext', isEn() ? 'Loading XP' : '경험치 불러오는 중');
      fill.style.width = '0%';
      return;
    }
    strip.classList.remove('is-loading');
    if (i.guest) {
      lv.textContent = 'Lv.1';
      pct.textContent = '0%';
      bar.setAttribute('aria-valuenow', '0');
      bar.removeAttribute('aria-valuetext');
      fill.style.width = '0%';
      return;
    }
    var p = Math.max(0, Math.min(100, Math.floor(i.pct || 0)));
    var detail = i.maxed
      ? (fmtXp(state.xp) + ' XP · ' + (isEn() ? 'MAX' : '만렙'))
      : (fmtXp(state.xp) + ' / ' + fmt(nextTotal(i)) + ' XP');
    lv.textContent = 'Lv.' + i.level;
    pct.textContent = p + '%';
    fill.style.width = p + '%';
    bar.setAttribute('aria-valuenow', String(p));
    bar.setAttribute('aria-valuetext',
      (isEn() ? ('Level ' + i.level) : ('레벨 ' + i.level)) + ', ' + p + '% · ' + detail);
  }

  /* 내 정보 모달 안 레벨 카드 */
  function cardInner(){
    var badge = Art() ? Art().slot('levelBadge', { w: 56, h: 56 }) : '';
    var i = info();
    if (!i) {
      return '<span class="lv-card-badge">' + badge + '</span>' +
        '<div class="lv-card-info"><div class="lv-card-head"><b class="lv-card-lv">Lv.–</b>' +
        '<span class="lv-card-xp">' + (isEn() ? 'Loading XP…' : '경험치 불러오는 중…') + '</span></div>' +
        '<span class="lv-bar"><i style="width:0%"></i></span></div>';
    }
    var maxed = !!i.maxed;
    var pct = Math.max(0, Math.min(100, Math.floor(i.pct || 0)));
    var line = fmtXp(state.xp) + ' / ' + fmt(nextTotal(i)) + ' XP';
    var sub = maxed
      ? (isEn() ? 'Max level reached!' : '최고 레벨 달성!')
      : (isEn()
        ? (fmt(Math.ceil(i.needForNext)) + ' XP to Lv.' + (i.level + 1))
        : ('다음 레벨까지 ' + fmt(Math.ceil(i.needForNext)) + ' XP'));
    return '<span class="lv-card-badge">' + badge + '</span>' +
      '<div class="lv-card-info">' +
        '<div class="lv-card-head"><b class="lv-card-lv">Lv.' + i.level + '</b>' +
          '<span class="lv-card-xp">' + line + '</span></div>' +
        '<span class="lv-bar"><i style="width:' + pct + '%"></i></span>' +
        '<div class="lv-card-foot"><small class="lv-card-sub">' + sub + '</small>' +
          '<span class="lv-card-pct">' + pct + '%</span></div>' +
      '</div>';
  }
  function cardHTML(){ return '<div class="lv-card" id="lvCard" role="group" aria-label="레벨과 경험치">' + cardInner() + '</div>'; }

  function render(){
    stripPaint();
    var card = document.getElementById('lvCard');
    if (card) card.innerHTML = cardInner();
  }

  /* ---------- 알바 성과 XP (서버 세션) ----------
     startPartTime(): 알바 시작 시 토큰 발급. 실패/비로그인 → '' (조용히 넘어감).
     settlePartTime(token, ratio, quit): save_player 선저장 뒤 settle_parttime_xp.
       · 감자 알바: 45초 완주(completed) = 완벽(ratio 1) · 중도 포기 = quit
       · 샌드위치 알바: 5접시 완주(perfect) = 완벽(ratio 1) · 미완주/포기 = 0
       · 서버는 '완료 횟수(shiftsCompleted+sandwichShifts) 증가'가 없으면 XP를 주지 않는다.
     반환: 이번에 오른 XP(0~4). 어떤 실패에도 reject 하지 않는다. */
  function startPartTime(){
    var c = cloud(), acc = account();
    if (!acc || !c || !c.rpcRaw) return Promise.resolve('');
    return c.rpcRaw('start_parttime_session', { p_player_id: acc.id, p_token: acc.token }).then(function(r){
      return (r && r.ok && typeof r.data === 'string' && r.data.length >= 16) ? r.data : '';
    }).catch(function(){ return ''; });
  }
  function settlePartTime(sessionToken, ratio, quit){
    var c = cloud(), acc = account();
    if (!sessionToken || !acc || !c || !c.rpcRaw || !c.pushSave) return Promise.resolve(0);
    var pRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
    function attempt(tries){
      /* 세이브(shiftsCompleted 증가)를 save_player 로 먼저 올린다 — 서버가 완료 횟수 증가를 확인할 수 있게 */
      return Promise.resolve(c.pushSave()).then(function(saved){
        if (!saved || !saved.ok || account() !== acc) return 0;
        return c.rpcRaw('settle_parttime_xp', {
          p_player_id: acc.id, p_token: acc.token, p_session_token: sessionToken,
          p_ratio: pRatio, p_quit: !!quit
        }).then(function(r){
          if (r && r.ok) {
            var gained = Number(r.data) || 0;
            if (gained > 0) return sync().then(function(){ return gained; });
            return 0;
          }
          /* 다른 저장이 먼저 올라가던 중이었을 수 있다 — 한 번만 다시 시도 */
          if (tries > 0) return new Promise(function(res){ setTimeout(res, 900); }).then(function(){ return attempt(tries - 1); });
          return 0;
        });
      });
    }
    return attempt(1).catch(function(){ return 0; });
  }

  /* ---------- 정원 수확 XP (서버 검증) ----------
     list: [{ plot, seed, planted_at }] — 방금 수확한 밭 칸들
       · 서버가 세이브의 밭 상태(씨앗·심은 시각)·씨앗별 최소 성장 시간·
         xp_ledger 유일 ref(garden:<plot>:<planted_at>) 로 검증해 지급한다.
       · 비로그인·실패 → 0 (조용히 넘어감 · 정원 수확 흐름을 막지 않는다).
     반환: 이번에 새로 받은 XP 합계 (Promise<number>). reject 하지 않는다. */
  function claimGardenHarvest(list){
    var c = cloud(), acc = account();
    if (!acc || !c || !c.rpcRaw || !Array.isArray(list) || !list.length) return Promise.resolve(0);
    var payload = [];
    list.forEach(function(h){
      if (!h) return;
      var plot = Number(h.plot), seed = Number(h.seed), planted = Number(h.planted_at);
      if (!(plot >= 0 && plot <= 8) || !(seed >= 1 && seed <= 4) || !isFinite(planted)) return;
      payload.push({ plot: plot, seed: seed, planted_at: Math.round(planted) });
    });
    if (!payload.length) return Promise.resolve(0);
    var id = acc.id;
    return c.rpcRaw('claim_garden_harvest_xp', {
      p_player_id: acc.id, p_token: acc.token, p_harvests: payload
    }).then(function(r){
      if (!(r && r.ok)) return 0;
      var gained = Math.max(0, Math.round((Number(r.data) || 0) * 100) / 100);
      if (gained > 0) {
        /* 상단 캡슐·레벨 카드 즉시 갱신(낙관 반영) 뒤 서버 누적 XP 로 확정한다 */
        if (state.accountId === id && state.xp != null) {
          state.xp = num(state.xp + gained); state.synced = true; cacheSet(id, state.xp); render();
        }
        sync();
      }
      return gained;
    }).catch(function(){ return 0; });
  }

  /* ---------- 초기화 ---------- */
  function init(){
    render();
    var c = cloud();
    if (c && c.onChange) {
      c.onChange(function(){
        var acc = account();
        if (!acc) {
          if (state.accountId) { state.accountId = null; state.xp = null; state.synced = false; state.syncing = null; state.lastTry = 0; }
          render();
          return;
        }
        if (state.accountId !== acc.id) {
          state.accountId = acc.id; state.xp = cacheGet(acc.id); state.synced = false; state.syncing = null; state.lastTry = 0;
        }
        render();
        ensure();
      });
    }
    document.addEventListener('claw:screen', function(e){
      if (e.detail && e.detail.name === 'myroom') { render(); ensure(); }
    });
    document.addEventListener('claw:i18n', render);
    var acc = account();
    if (acc) { state.accountId = acc.id; state.xp = cacheGet(acc.id); render(); ensure(); }
  }

  window.ClawLevelUI = {
    sync: function(){ return sync(); },
    refresh: function(){ return sync(); },
    ensure: ensure,
    xp: function(){ return state.xp; },
    level: function(){ var i = info(); return i ? i.level : null; },
    info: info,
    cardHTML: cardHTML,
    render: render,
    startPartTime: startPartTime,
    settlePartTime: settlePartTime,
    claimGardenHarvest: claimGardenHarvest
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
