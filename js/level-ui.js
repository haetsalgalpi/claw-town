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

  /* 🎁 레벨 보상 상태 — 서버 정본(get_level_reward_state · claim_level_rewards)
     level: 서버가 player_progress.xp 로 계산한 현재 레벨 · claimed: 수령 완료 레벨 배열
     awakenTicket: 서버 원장 잔액 · claiming: 수령 요청 진행 중(중복 클릭 방지) */
  var REWARD_GAP = 15000;
  var reward = { accountId: null, level: 0, claimed: [], awakenTicket: 0, loaded: false, loading: false,
                 lastTry: 0, claiming: false, syncing: null };
  var TICKET_IMG = 'assets/ui/tickets/awaken.png?v=TicketsArt1';
  var RESET_TICKET_IMG = 'assets/ui/tickets/reset.png?v=TicketsArt1';
  var SEED_NAMES = { 1: ['일반 씨앗', 'Basic Seed'], 2: ['중급 씨앗', 'Fine Seed'], 3: ['고급 씨앗', 'Premium Seed'], 4: ['희귀 씨앗', 'Rare Seed'] };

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

  function game(){ return (window.ClawTown && window.ClawTown.game) || null; }
  function toastMsg(msg){ try { var g = game(); if (g && g.toast) g.toast(msg); } catch (e) {} }
  function ticketCount(){
    var g = game();
    var hasLocal = !!(g && g.state && g.state.awakenTicket != null && isFinite(Number(g.state.awakenTicket)));
    var n = hasLocal ? Number(g.state.awakenTicket) : (reward.loaded ? reward.awakenTicket : 0);
    return Math.max(0, Math.floor(Number(n) || 0));
  }
  function currentLevel(){ var i = info(); return i ? i.level : 0; }
  function rewardLevel(){ return reward.loaded ? reward.level : currentLevel(); }
  function unclaimedLevels(){
    if (!account()) return [];
    return L.unclaimedRewards(rewardLevel(), reward.claimed).map(function(r){ return r.level; });
  }
  function setTicketLocal(n, persist){
    n = Math.max(0, Math.floor(Number(n) || 0));
    reward.awakenTicket = n;
    try {
      var g = game();
      if (g && g.state) { g.state.awakenTicket = n; if (persist && g.writeProfile) g.writeProfile(); }
    } catch (e) {}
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
          fetchRewardState(false);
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
    if (state.syncing || state.synced) {
      if (state.synced) fetchRewardState(false);
      return;
    }
    if (state.retryTimer) return;                    /* 저장 완료를 기다리는 중 */
    if (Date.now() - state.lastTry < RETRY_GAP) return;
    sync();
  }

  /* ---------- 레벨 보상 서버 현황 ---------- */
  function fetchRewardState(force){
    var c = cloud(), acc = account();
    if (!acc || !c || !c.rpcRaw) { reward.loaded = false; reward.claimed = []; return Promise.resolve(null); }
    if (reward.accountId !== acc.id) {
      reward.accountId = acc.id; reward.loaded = false; reward.loading = false; reward.syncing = null;
      reward.level = 0; reward.claimed = []; reward.awakenTicket = 0; reward.claiming = false; reward.lastTry = 0;
    }
    if (reward.loading) return reward.syncing || Promise.resolve(null);
    if (!force && reward.loaded && Date.now() - reward.lastTry < REWARD_GAP) return Promise.resolve(null);
    reward.loading = true; reward.lastTry = Date.now();
    var id = acc.id;
    reward.syncing = c.rpcRaw('get_level_reward_state', { p_player_id: acc.id, p_token: acc.token }).then(function(r){
      reward.loading = false;
      if (reward.accountId !== id) return null;
      var d = (r && r.ok) ? r.data : null;
      if (d && d.ok) {
        reward.loaded = true;
        reward.level = Math.max(1, Math.floor(Number(d.level) || 0));
        reward.claimed = Array.isArray(d.claimed) ? d.claimed.map(Number) : [];
        setTicketLocal(d.awakenTicket, false);
        render();
        if (isRewardsOpen()) renderRewards();
        return d;
      }
      render();
      return null;
    });
    return reward.syncing;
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
        '<span class="lv-bar"><i style="width:0%"></i></span></div>' + rewardBtnHTML();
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
      '</div>' + rewardBtnHTML();
  }
  /* 레벨 카드 안 「레벨 보상 보기 / 받기」 버튼 — 미수령 보상이 있으면 빨간 점·배지 */
  function rewardBtnHTML(){
    var u = unclaimedLevels().length;
    var guest = !account();
    var label = guest ? (isEn() ? 'Level Rewards' : '레벨 보상 보기')
                      : (u > 0 ? (isEn() ? 'Level Rewards' : '레벨 보상 받기') : (isEn() ? 'Level Rewards' : '레벨 보상 보기'));
    return '<button type="button" class="lv-reward-btn' + (u > 0 ? ' has-dot' : '') + '" data-lvl-rewards aria-haspopup="dialog">' +
      '<span class="lv-reward-ico" aria-hidden="true">🎁</span>' +
      '<span class="lv-reward-label">' + label + '</span>' +
      (u > 0 ? '<span class="lv-reward-dot" aria-hidden="true">' + (isEn() ? ('+' + u) : ('+' + u)) + '</span>' : '') +
      '<span class="lv-reward-arrow" aria-hidden="true">›</span></button>';
  }
  function cardHTML(){ return '<div class="lv-card" id="lvCard" role="group" aria-label="레벨과 경험치">' + cardInner() + '</div>'; }

  function dotPaint(){
    var on = !!(reward.loaded && account() && unclaimedLevels().length > 0);
    ['profileRewardBadge', 'tabProfileRewardBadge'].forEach(function(id){
      var el = document.getElementById(id);
      if (el) el.hidden = !on;
    });
  }
  function render(){
    stripPaint();
    dotPaint();
    var card = document.getElementById('lvCard');
    if (card) card.innerHTML = cardInner();
  }

  /* ---------- 🎁 레벨 보상 모달 ---------- */
  function ensureDialog(){
    var dlg = document.getElementById('lvRewardsDlg');
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.id = 'lvRewardsDlg';
    dlg.className = 'game-sheet lr-dlg';
    dlg.setAttribute('aria-label', isEn() ? 'Level rewards' : '레벨 보상');
    dlg.innerHTML = '<header class="lr-head"><h2>🎁 ' + (isEn() ? 'Level Rewards' : '레벨 보상') + '</h2>' +
      '<button type="button" class="lr-close" data-lr-close aria-label="' + (isEn() ? 'Close' : '닫기') + '">×</button></header>' +
      '<div id="lrBody" class="lr-body"></div>';
    document.body.appendChild(dlg);
    dlg.addEventListener('click', function(e){
      if (e.target === dlg) { dlg.close(); return; }          /* 바깥을 누르면 닫기 */
      var t = e.target.closest ? e.target.closest('[data-lr-close],[data-lr-claim]') : null;
      if (!t) return;
      if (t.hasAttribute('data-lr-close')) { dlg.close(); return; }
      if (t.hasAttribute('data-lr-claim')) { e.preventDefault(); claimLevelRewards(); }
    });
    dlg.addEventListener('close', function(){ render(); });
    return dlg;
  }
  function isRewardsOpen(){ var d = document.getElementById('lvRewardsDlg'); return !!(d && d.open); }
  function titleName(tid){
    var t = L.LEVEL_TITLES && L.LEVEL_TITLES[tid];
    if (!t) return tid;
    return isEn() ? t.en : t.name;
  }
  function rewardParts(r){
    var out = [];
    var ko = !isEn();
    if (r.coins) out.push('🪙 ' + (ko ? ('코인 ' + fmt(r.coins)) : (fmt(r.coins) + ' Coins')));
    if (r.tickets) out.push('<img class="lr-inline-ico" src="' + RESET_TICKET_IMG + '" alt="" width="16" height="16"> ' +
      (ko ? ('초기화 티켓 ' + r.tickets) : ('Refill ticket ×' + r.tickets)));
    if (r.seeds) Object.keys(r.seeds).forEach(function(id){
      var nm = SEED_NAMES[id] || [id, id];
      out.push('🌱 ' + (ko ? (nm[0] + ' ' + r.seeds[id]) : (nm[1] + ' ×' + r.seeds[id])));
    });
    if (r.gems) out.push('<img class="lr-inline-ico" src="assets/workshop/gem.webp" alt="" width="16" height="16"> ' + (ko ? ('별빛 보석 ' + r.gems) : ('Starlight gems ×' + r.gems)));
    if (r.rainbow) out.push('🌈 ' + (ko ? ('무지개 원석 ' + r.rainbow) : ('Rainbow Ore ×' + r.rainbow)));
    if (r.awakenTicket) out.push('<img class="lr-inline-ico" src="' + TICKET_IMG + '" alt="" width="18" height="18"> ' +
      (ko ? ('각성 티켓 ' + r.awakenTicket) : ('Awakening Ticket ×' + r.awakenTicket)));
    var titles = Array.isArray(r.titles) ? r.titles : (r.title ? [r.title] : []);
    titles.forEach(function(tid){
      if (tid) out.push('🏅 ' + (ko ? ('칭호 「' + titleName(tid) + '」') : ('Title “' + titleName(tid) + '”')));
    });
    return out;
  }
  function rewardLine(r){
    return rewardParts(r).map(function(s){ return '<span class="lr-item">' + s + '</span>'; }).join('');
  }
  function rewardSummaryText(rw){ return rewardParts(rw).map(function(s){ return s.replace(/<[^>]*>/g, '').trim(); }).join(' · '); }
  function renderRewards(){
    var dlg = ensureDialog();
    var body = dlg.querySelector('#lrBody');
    if (!body) return;
    var acc = account();
    var ko = !isEn();
    var level = reward.loaded ? reward.level : currentLevel();
    var claimed = reward.claimed || [];
    var tickets = ticketCount();
    var ready = acc ? L.unclaimedRewards(level, claimed) : [];
    var html = '';
    html += '<div class="lr-top">' +
      '<div class="lr-now"><small>' + (ko ? '지금 레벨' : 'Current level') + '</small><b>Lv.' + level + '</b></div>' +
      '<div class="lr-ticket" title="' + (ko ? '각성 티켓' : 'Awakening Ticket') + '">' +
        '<img class="lr-ticket-ico" src="' + TICKET_IMG + '" width="32" height="32" alt="">' +
        '<span class="lr-ticket-txt"><small>' + (ko ? '각성 티켓' : 'Awakening Ticket') + '</small>' +
          '<b><span class="lr-ticket-n">' + tickets + '</span>' + (ko ? '장' : '') + '</b></span>' +
      '</div>' +
      '</div>';
    html += '<p class="lr-lead">' + (ko ? '레벨을 올리면 보상을 받아요.' : 'Earn rewards as you level up.') + '</p>';
    if (!acc) {
      html += '<p class="lr-guest">' + (ko ? '로그인하면 레벨 보상을 받을 수 있어요.' : 'Log in to claim level rewards.') + '</p>';
    } else if (ready.length) {
      html += '<button type="button" class="lr-claim-all" data-lr-claim="all"' + (reward.claiming ? ' disabled' : '') + '>' +
        (reward.claiming ? (ko ? '받는 중…' : 'Claiming…')
          : (ko ? ('받을 보상 ' + ready.length + '개 모두 받기') : ('Claim ' + ready.length + ' reward' + (ready.length > 1 ? 's' : '')))) + '</button>';
    } else if (level > 0) {
      html += '<p class="lr-alldone">' + (ko ? '받을 수 있는 보상을 모두 받았어요!' : 'All reached rewards are claimed!') + '</p>';
    }
    html += '<ul class="lr-list">';
    L.LEVEL_REWARDS.forEach(function(r){
      var isDone = claimed.indexOf(r.level) >= 0;
      var isReady = !isDone && r.level <= level;
      var st = isDone ? 'done' : (isReady ? 'ready' : 'locked');
      var btn;
      if (!acc) btn = '<span class="lr-state">' + (isReady ? '🔓' : '🔒') + '</span>';
      else if (isDone) btn = '<span class="lr-state is-done">✓ ' + (ko ? '받음' : 'Claimed') + '</span>';
      else if (isReady) btn = '<button type="button" class="lr-btn" data-lr-claim="' + r.level + '"' + (reward.claiming ? ' disabled' : '') + '>' + (ko ? '받기' : 'Claim') + '</button>';
      else btn = '<span class="lr-state">' + (ko ? '미달성' : 'Locked') + '</span>';
      html += '<li class="lr-row is-' + st + '" data-lv="' + r.level + '">' +
        '<span class="lr-lv">Lv.' + r.level + '</span>' +
        '<div class="lr-sum">' + rewardLine(r) + '</div>' +
        '<div class="lr-act">' + btn + '</div>' +
      '</li>';
    });
    html += '</ul>';
    body.innerHTML = html;
  }
  function openRewards(){
    var dlg = ensureDialog();
    if (isEn()) dlg.setAttribute('aria-label', 'Level rewards');
    renderRewards();
    if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
    if (account()) { fetchRewardState(true).then(function(){ if (isRewardsOpen()) renderRewards(); }); }
  }

  /* 서버 claim_level_rewards 응답을 이 기기 상태에 반영한다.
     · 코인·초기화 티켓: players.coins/tickets + mailbox 누계(mailbox grantLocal 과 같은 규칙)
     · 씨앗·별빛 보석·무지개 원석·칭호: 서버가 state 에 적은 값과 같게 로컬에도 더한다(정원·공방 revision +1)
     · 각성 티켓: 서버 원장 잔액으로 덮어쓴다 */
  function applyClaimResult(d, acc){
    var c = cloud(), g = game();
    reward.loaded = true;
    reward.level = Math.max(1, Math.floor(Number(d.level) || 0));
    reward.claimed = Array.isArray(d.claimedLevels) ? d.claimedLevels.map(Number) : [];
    reward.awakenTicket = Math.max(0, Math.floor(Number(d.awakenTicket) || 0));
    if (g && g.state) {
      var st = g.state;
      var rw = d.rewards || {};
      if (d.credits) st.mailbox = { coinCredits: Number(d.credits.coins) || 0, ticketCredits: Number(d.credits.tickets) || 0 };
      var coins = Math.floor(Number(rw.coins) || 0), tickets = Math.floor(Number(rw.tickets) || 0);
      if (coins || tickets) {
        if (g.addCurrency) g.addCurrency(coins, tickets, 'mail');
        else { st.coins = (Number(st.coins) || 0) + coins; st.tickets = (Number(st.tickets) || 0) + tickets; }
      }
      if (rw.seeds && typeof rw.seeds === 'object') {
        if (!st.garden || typeof st.garden !== 'object') st.garden = { seeds: {}, revision: 0 };
        if (!st.garden.seeds || typeof st.garden.seeds !== 'object') st.garden.seeds = {};
        Object.keys(rw.seeds).forEach(function(id){
          st.garden.seeds[id] = (Number(st.garden.seeds[id]) || 0) + (Number(rw.seeds[id]) || 0);
        });
        st.garden.revision = (Number(st.garden.revision) || 0) + 1;
      }
      if (Number(rw.gems) > 0) {
        if (!st.workshop || typeof st.workshop !== 'object') st.workshop = { revision: 0, stock: {}, plans: {}, locked: {}, crafted: {}, gift: -1 };
        if (!st.workshop.stock || typeof st.workshop.stock !== 'object') st.workshop.stock = {};
        st.workshop.stock.gem = (Number(st.workshop.stock.gem) || 0) + Math.floor(Number(rw.gems));
        st.workshop.revision = (Number(st.workshop.revision) || 0) + 1;
      }
      if (Number(rw.rainbow) > 0) {
        if (!st.mine || typeof st.mine !== 'object') st.mine = {};
        st.mine.rainbow = (Number(st.mine.rainbow) || 0) + Math.floor(Number(rw.rainbow));
      }
      if (Array.isArray(rw.titles) && rw.titles.length) {
        st.mailTitles = (st.mailTitles && typeof st.mailTitles === 'object') ? st.mailTitles : {};
        rw.titles.forEach(function(tid){ if (tid) st.mailTitles[tid] = true; });
      }
      st.awakenTicket = reward.awakenTicket;
      if (d.player && c && c.applyGrant) c.applyGrant(d.player, { coins:coins, tickets:tickets, rainbow:rw.rainbow, stock:{ gem:rw.gems } });
      if (g.writeProfile) g.writeProfile();
      if (g.refreshWallet) g.refreshWallet();
      if (c && c.pushSave) { try { c.pushSave(); } catch (e) {} }
    }
  }
  function claimLevelRewards(){
    var c = cloud(), acc = account();
    if (!acc || !c || !c.rpcRaw) return Promise.resolve(null);
    if (reward.claiming) return Promise.resolve(null);
    var ko = !isEn();
    reward.claiming = true;
    if (isRewardsOpen()) renderRewards();
    return c.rpcRaw('claim_level_rewards', { p_player_id: acc.id, p_token: acc.token }).then(function(r){
      reward.claiming = false;
      var d = (r && r.ok) ? r.data : null;
      if (!d || !d.ok) {
        toastMsg((r && r.error) || (d && d.error) || (ko ? '보상을 받지 못했어요 · 잠시 후 다시 시도해 주세요' : 'Could not claim rewards · please try again'));
        if (isRewardsOpen()) renderRewards();
        return null;
      }
      var got = Array.isArray(d.claimed) ? d.claimed : [];
      if (!got.length) {
        reward.loaded = true;
        reward.level = Math.floor(Number(d.level) || reward.level);
        if (Array.isArray(d.claimedLevels)) reward.claimed = d.claimedLevels.map(Number);
        reward.awakenTicket = Math.max(0, Math.floor(Number(d.awakenTicket) || 0));
        setTicketLocal(reward.awakenTicket, true);
        toastMsg(ko ? '이미 받은 보상이에요' : 'Already claimed');
        render(); if (isRewardsOpen()) renderRewards();
        return d;
      }
      applyClaimResult(d, acc);
      var sum = rewardParts(d.rewards || {}).map(function(s){ return s.replace(/<[^>]*>/g, '').trim(); }).join(' · ');
      toastMsg('🎁 ' + (ko ? ('레벨 보상 수령! ' + sum) : ('Level rewards claimed! ' + sum)));
      render();
      if (isRewardsOpen()) renderRewards();
      return d;
    }).catch(function(){
      reward.claiming = false;
      toastMsg(ko ? '서버에 연결하지 못했어요 · 잠시 후 다시 시도해 주세요' : 'Could not connect · please try again');
      if (isRewardsOpen()) renderRewards();
      return null;
    });
  }

  /* ---------- 🎟️ 각성 티켓 1장 차감 (각성은 이 성공 뒤에 호출한다) ---------- */
  function makeNonce(){
    try { if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID(); } catch (e) {}
    var s = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c){
      var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
    return 'aw-' + Date.now().toString(36) + '-' + s;
  }
  function spendAwakenTicket(dollId){
    var c = cloud(), acc = account();
    if (!acc || !c || !c.rpcRaw) return Promise.resolve({ ok:false, error:'login_required' });
    var nonce = makeNonce();
    return c.rpcRaw('spend_awaken_ticket', {
      p_player_id: acc.id, p_token: acc.token, p_nonce: nonce, p_doll_id: String(dollId || '')
    }).then(function(r){
      var d = (r && r.ok) ? r.data : null;
      if (!d || !d.ok) return { ok:false, error: (d && d.error) || (r && r.error) || 'failed' };
      setTicketLocal(d.awakenTicket, true);
      if (reward.loaded) reward.awakenTicket = Math.max(0, Math.floor(Number(d.awakenTicket) || 0));
      render();
      return { ok:true, duplicate: !!d.duplicate, awakenTicket: reward.awakenTicket };
    }).catch(function(){ return { ok:false, error:'network' }; });
  }

  /* ---------- 알바 성과 XP (서버 세션) ----------
     startPartTime(): 알바 시작 시 토큰 발급. 실패/비로그인 → '' (조용히 넘어감).
     settlePartTime(token, ratio, quit): save_player 선저장 뒤 settle_parttime_xp.
       · 감자 알바: 45초 완주(completed) = 완벽(ratio 1) · 중도 포기 = quit
       · 샌드위치 알바: 5접시 완주(perfect) = 완벽(ratio 1) · 미완주/포기 = 0
       · 서버는 '완료 횟수(shiftsCompleted+sandwichShifts) 증가'가 없으면 XP를 주지 않는다.
     반환: 이번에 오른 XP(0~4). 어떤 실패에도 reject 하지 않는다. */
  function startPartTime(job){
    var c = cloud(), acc = account();
    if (!acc || !c || !c.rpcRaw) return Promise.resolve('');
    /* 숙련도가 켜져 있으면 어떤 알바인지도 세션에 적는다 */
    var on = !!(window.ClawMasteryCloud && window.ClawMastery.on);
    return c.rpcRaw(on ? 'start_parttime_job' : 'start_parttime_session', Object.assign({ p_player_id: acc.id, p_token: acc.token }, on ? { p_job: job } : null)).then(function(r){
      return (r && r.ok && typeof r.data === 'string' && r.data.length >= 16) ? r.data : '';
    }).catch(function(){ return ''; });
  }
  function settlePartTime(sessionToken, ratio, quit, baseCoins){
    var c = cloud(), acc = account();
    if (!sessionToken || !acc || !c || !c.rpcRaw || !c.pushSave) return Promise.resolve(0);
    var pRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
    function attempt(tries){
      /* 세이브(shiftsCompleted 증가)를 save_player 로 먼저 올린다 — 서버가 완료 횟수 증가를 확인할 수 있게 */
      return Promise.resolve(c.pushSave()).then(function(saved){
        if (!saved || !saved.ok || account() !== acc) return 0;
        var on = !!(window.ClawMasteryCloud && window.ClawMastery.on);
        return c.rpcRaw(on ? 'settle_parttime_job' : 'settle_parttime_xp', Object.assign({
          p_player_id: acc.id, p_token: acc.token, p_session_token: sessionToken,
          p_ratio: pRatio, p_quit: !!quit
        }, on ? { p_base_coins: Math.max(0, Math.floor(Number(baseCoins) || 0)) } : null)).then(function(r){
          if (r && r.ok) {
            if (on && r.data) window.ClawMastery.sync(r.data.mastery);
            var gained = Number(on ? r.data && r.data.xp : r.data) || 0;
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

  /* ---------- 알바 실력 점수 (주간 랭킹) ----------
     끝까지 한 판만 보낸다. 조리도구로 늘어난 시간은 빼고 기본 제한 시간 기준으로 맞춘다.
       · 감자 = 깎은 개수×10 · 접시 = 맞힌 접시×10 (둘 다 기본 시간으로 환산) · 샌드위치 = 60초에서 걸린 시간을 뺀 초
     비로그인·실패는 조용히 넘어간다 — 알바 정산을 막지 않는다. */
  function jobScore(game, value, limit, base){
    if (game === 'sandwich') return Math.max(0, Math.round(base - value));
    return Math.max(0, Math.round(value * 10 * base / Math.max(base, limit)));
  }
  function submitJobScore(sessionToken, game, score){
    var c = cloud(), acc = account();
    if (!sessionToken || !acc || !c || !c.rpcRaw || !(score > 0)) return Promise.resolve(false);
    return c.rpcRaw('submit_parttime_score', { p_player_id: acc.id, p_token: acc.token, p_session_token: sessionToken, p_game: game, p_score: score })
      .then(function(r){ return !!(r && r.ok && r.data === true); }).catch(function(){ return false; });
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
      window.ClawMasteryCloud?.refresh();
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
          reward.accountId = null; reward.loaded = false; reward.claimed = []; reward.claiming = false;
          render();
          return;
        }
        if (state.accountId !== acc.id) {
          state.accountId = acc.id; state.xp = cacheGet(acc.id); state.synced = false; state.syncing = null; state.lastTry = 0;
          reward.accountId = acc.id; reward.loaded = false; reward.claimed = []; reward.claiming = false; reward.lastTry = 0;
        }
        render();
        ensure();
      });
    }
    document.addEventListener('claw:screen', function(e){
      if (e.detail && e.detail.name === 'myroom') { render(); ensure(); }
    });
    document.addEventListener('claw:i18n', function(){ render(); if (isRewardsOpen()) renderRewards(); });
    /* 레벨 카드의 「레벨 보상」 버튼은 카드가 자주 다시 그려지므로 문서 위임으로 받는다 */
    document.addEventListener('click', function(e){
      var t = e.target && e.target.closest ? e.target.closest('[data-lvl-rewards]') : null;
      if (!t) return;
      e.preventDefault();
      openRewards();
    });
    var acc = account();
    if (acc) { state.accountId = acc.id; state.xp = cacheGet(acc.id); render(); ensure(); }
  }

  window.ClawLevelUI = {
    sync: function(){ return sync(); },
    refresh: function(){ window.ClawMasteryCloud?.refresh(); return sync(); },
    ensure: ensure,
    xp: function(){ return state.xp; },
    level: function(){ var i = info(); return i ? i.level : null; },
    info: info,
    cardHTML: cardHTML,
    render: render,
    startPartTime: startPartTime,
    settlePartTime: settlePartTime,
    jobScore: jobScore,
    submitJobScore: submitJobScore,
    claimGardenHarvest: claimGardenHarvest,
    /* 🎁 레벨 보상 · 🎟️ 각성 티켓 */
    openRewards: openRewards,
    claimLevelRewards: claimLevelRewards,
    refreshRewardState: function(){ return fetchRewardState(true); },
    rewardState: function(){ return { level: rewardLevel(), claimed: (reward.claimed || []).slice(), awakenTicket: ticketCount(), loaded: reward.loaded }; },
    unclaimedLevels: unclaimedLevels,
    ticketCount: ticketCount,
    spendAwakenTicket: spendAwakenTicket
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
