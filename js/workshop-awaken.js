/* =========================================================
   workshop-awaken.js — 파코의 공방 「✨ 인형 각성」 탭
   · 보유 인형 목록(각성 단계·가능 여부 필터·정렬)
   · 각성 전 → 후 수치 비교 · 필요 재료(중복 인형·원석·무지개·유물) · 성공 확률
   · 각성 실행은 DollAwaken.tryLevel (js/mine-link.js) — 실패해도 재료는 소모된다
   · 도감 상세의 「공방에서 각성하기 →」 와 광산 편성의 「인형 각성」 이 이 탭을 연다
   ========================================================= */
(function(){
  'use strict';

  var $ = function(id){ return document.getElementById(id); };
  function game(){ return window.ClawTown && window.ClawTown.game; }
  function D(){ return window.MineData; }
  function AW(){ return window.DollAwaken; }
  function Link(){ return window.MineLink; }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){
    return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]; }); }
  function toast(m){ try{ game().toast(m); }catch(e){} }
  function sfx(n, o){ try{ game().sfx(n, o); }catch(e){} }
  function fmt(n){ return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function dollName(id){
    var d = game() && game().dollById ? game().dollById(id) : null;
    return d ? d.name : id;
  }
  function dollOf(id){ return (game() && game().dollById) ? game().dollById(id) : null; }
  function isEn(){ try{ return !!(window.I18n && I18n.getLang && I18n.getLang() === 'en'); }catch(e){ return false; } }
  function t(ko, en){ return isEn() ? en : ko; }

  var U = { doll:'', filter:'all', sort:'level', q:'' };

  /* ✨ 각성 배지 그림 — 0~2각은 별 크리스탈, 최고 단계(★3 마스터)는 초승달 별 */
  var BADGE_STAR = 'assets/mine/badge_awaken_1.webp';
  var BADGE_MASTER = 'assets/mine/badge_awaken_3.webp';
  function isMaster(lv){ return lv >= ((D() && D().AW && D().AW.ACTIVE_MAX) || 3); }
  function badgeIcon(lv){
    return '<img class="aw-ico" src="' + (isMaster(lv) ? BADGE_MASTER : BADGE_STAR) +
      '" alt="" aria-hidden="true" draggable="false" decoding="async">';
  }
  function awBadgeHTML(lv, extra){
    return '<span class="aw-badge lv' + lv + (isMaster(lv) ? ' master' : '') + (extra ? ' ' + extra : '') + '">' +
      badgeIcon(lv) + '★' + lv + '각</span>';
  }

  /* ---------- 보유 인형 ---------- */
  function ownedIds(){
    var out = [];
    try{
      (Link().ownedDolls() || []).forEach(function(d){
        /* ★4 기념 인형은 각성하지 않는다 — 중복 획득이 없어 재료를 채울 수 없다 */
        var def = dollOf(d && d.id);
        if(def && def.commemorative) return;
        if(d && d.id) out.push(d.id);
      });
    }catch(e){}
    return out;
  }
  function levelOf(id){ return AW() ? AW().levelOf(id) : 0; }
  function planOf(id){ return AW() ? AW().plan(id) : null; }
  function ready(id){
    var p = planOf(id);
    return !!(p && !p.max && p.ok);
  }
  function filtered(){
    var ids = ownedIds();
    var q = (U.q || '').trim().toLowerCase();
    ids = ids.filter(function(id){
      if(q && String(dollName(id)).toLowerCase().indexOf(q) < 0) return false;
      var lv = levelOf(id);
      if(U.filter === 'ready') return ready(id);
      if(U.filter === 'awake') return lv > 0;
      if(U.filter === 'zero') return lv === 0;
      if(U.filter === 'max') return lv >= D().AW.ACTIVE_MAX;
      return true;
    });
    ids.sort(function(a, b){
      if(U.sort === 'name') return String(dollName(a)).localeCompare(String(dollName(b)), 'ko');
      if(U.sort === 'ready'){
        var ra = ready(a) ? 0 : 1, rb = ready(b) ? 0 : 1;
        if(ra !== rb) return ra - rb;
      }
      return (levelOf(b) - levelOf(a)) || String(dollName(a)).localeCompare(String(dollName(b)), 'ko');
    });
    return ids;
  }
  function ensureDoll(){
    var ids = filtered();
    if(U.doll && ids.indexOf(U.doll) >= 0) return U.doll;
    U.doll = ids[0] || '';
    return U.doll;
  }

  /* ---------- 재료 ---------- */
  function stock(){
    var m = (Link() && Link().mine) ? (Link().mine() || {}) : {};
    return { ore:m.ore || 0, rainbow:m.rainbow || 0, relic:m.relic || 0 };
  }
  /* 🎟️ 만능 각성 티켓 — 서버 원장 잔액의 표시 캐시(state.awakenTicket) */
  function ticketCount(){
    try{ return (AW() && AW().awakenTickets) ? AW().awakenTickets() : 0; }catch(e){ return 0; }
  }
  var TICKET_IMG = 'assets/ui/awaken-ticket.png?v=LevelRewards1';
  function matChip(icon, label, have, need, key){
    var lack = have < need;
    return '<span class="' + (lack ? 'lack' : '') + '" data-mat="' + key + '">' +
      '<i aria-hidden="true">' + icon + '</i>' + label + ' <b>' + fmt(have) + '</b>/' + fmt(need) + '</span>';
  }

  /* ---------- 한 인형 카드 ---------- */
  function cardHTML(id){
    var D0 = D(), A = AW();
    var lv = levelOf(id), k = D0.talentOf(id), tal = D0.TALENTS[k];
    var p = planOf(id) || { max:true };
    var max = D0.AW.ACTIVE_MAX;
    var doll = dollOf(id);
    var stars = (doll && doll.stars) || 1;        /* 성급(1~4) 보정도 함께 넘긴다 */
    var now = D0.statText(k, lv, stars);
    var next = lv < max ? D0.statText(k, lv + 1, stars) : '';
    var st = stock();
    var dupHave = Math.max(0, (A ? A.ownedCount(id) : 1) - 1);
    /* 재능 충전 칸 — 2각부터 2칸 줄고, 4성 천재 전략가(8)는 1칸 더 줄어든다
       (광산 need() 와 같은 계산: 기본 18칸 · 신출귀몰 +4 · 하한 12/6칸) */
    var baseFloor = (k === 1 || k === 7) ? 12 : 6;
    var baseNeed = Math.max(baseFloor, 18 + (k === 4 ? 4 : 0));
    var cutNow = D0.talentParams ? (D0.talentParams(k, lv, stars).chargeCut || 0) : (D0.AW.CHARGE_CUT[lv] || 0);
    var cutNext = lv < max && D0.talentParams ? (D0.talentParams(k, lv + 1, stars).chargeCut || 0) : cutNow;
    var needNow = Math.max(baseFloor, baseNeed - cutNow);
    var needNext = lv < max ? Math.max(baseFloor, baseNeed - cutNext) : needNow;
    var costHTML = '';
    if(!p.max){
      costHTML = '<div class="wsa-cost">' +
        matChip('🐾', '같은 인형', dupHave, p.need.dup, 'dup') +
        matChip('⛏️', '원석', st.ore, p.need.ore, 'ore') +
        (p.need.rainbow ? matChip('🌈', '무지개', st.rainbow, p.need.rainbow, 'rainbow') : '') +
        (p.need.relic ? matChip('🏺', '유물', st.relic, p.need.relic, 'relic') : '') +
        '</div>';
    }
    var rateHTML = p.max
      ? '<div class="wsa-rate"><b>★' + lv + '각 · 최고 단계</b><small>지금은 ' + max + '각까지 열려 있어요</small></div>'
      : '<div class="wsa-rate"><b>성공 확률 ' + p.rate + '%</b>' +
          '<small>실패해도 재료는 소모돼요</small>' +
          '<span class="wsa-rate-bar"><i style="width:' + p.rate + '%"></i></span></div>';
    var btn = p.max
      ? '<button type="button" class="wsa-btn" disabled>★' + max + '각 완료</button>'
      : '<button type="button" class="wsa-btn" data-wsa-go="' + esc(id) + '"' + (p.ok ? '' : ' disabled') + '>' +
          (p.ok ? '각성하기 · ' + p.rate + '%' : '재료 부족') + '</button>';
    /* 🎟️ 같은 인형이 정확히 1마리 모자라면 만능 각성 티켓 1장으로 대체할 수 있다 */
    var tickets = ticketCount();
    var ticketHTML = '';
    if(!p.max && p.dupTicketOk){
      var tko = !isEn();
      ticketHTML = tickets >= 1
        ? '<div class="wsa-ticket-box">' +
            '<img class="wsa-ticket-ico" src="' + TICKET_IMG + '" alt="" width="44" height="44">' +
            '<span class="wsa-ticket-txt"><b>' + t('같은 인형이 1마리 부족해요', '1 duplicate doll short') + '</b>' +
              '<small>' + t('만능 각성 티켓 1장으로 대체할 수 있어요 · 각성 실패 시에도 티켓은 소모돼요', 'Use 1 Universal Awakening Ticket instead · still used if awakening fails') + '</small></span>' +
            '<button type="button" class="wsa-btn ticket" data-wsa-ticket="' + esc(id) + '">' +
              t('🎟️ 만능 각성 티켓 1장으로 대체', '🎟️ Use 1 Universal Awakening Ticket') + '</button>' +
          '</div>'
        : '<p class="wsa-ticket-hint">' +
            t('같은 인형이 1마리 부족해요 · 만능 각성 티켓이 있으면 1장으로 대체할 수 있어요', '1 duplicate doll short · a Universal Awakening Ticket can cover it') + '</p>';
    }
    return '<div class="wsa-card">' +
      '<div class="wsa-hero">' +
        '<span class="wsa-hero-img lv' + lv + '"><img src="assets/dolls/' + esc(id) + '.png" alt="" draggable="false" decoding="async"></span>' +
        '<div class="wsa-hero-txt">' +
          '<h3>' + esc(dollName(id)) + '</h3>' +
          '<span class="wsa-stars">' + '★'.repeat(Math.min(4, (doll && doll.stars) || 0)) + '</span>' +
          '<small><img src="' + tal.icon + '" alt="" style="width:14px;height:14px;vertical-align:-2px"> ' +
            '<span>' + esc(tal.name) + '</span> · ' + awBadgeHTML(lv) + ' <span>' + t('/ ' + max + '각', '/ ★' + max) + '</span></small>' +
          '<small><span>' + t('보유 ' + (A ? A.ownedCount(id) : 1) + '마리', 'Owned ' + (A ? A.ownedCount(id) : 1)) + '</span> · ' +
            '<span>' + t('중복 ' + dupHave + '마리', 'Duplicates ' + dupHave) + '</span></small>' +
        '</div>' +
      '</div>' +
      '<div class="wsa-compare">' +
        '<div class="now"><small><span>' + t('지금', 'Now') + '</span>' + (lv ? ' <b>★' + lv + '각</b>' : '') + '</small><b>' + esc(now) + '</b>' +
          '<small class="wsa-charge">' + t('충전 ' + needNow + '칸', 'Charge ' + needNow) + '</small></div>' +
        '<div class="arrow" aria-hidden="true">→</div>' +
        '<div class="next"><small>' + (next ? '<b>★' + (lv + 1) + '각</b>' : t('최고', 'Max')) + '</small><b>' + esc(next || '—') + '</b>' +
          '<small class="wsa-charge' + (needNext < needNow ? ' up' : '') + '">' + t('충전 ' + needNext + '칸', 'Charge ' + needNext) + '</small></div>' +
      '</div>' +
      '<p class="wsa-perk">' + (isEn()
        ? '<b>★2</b> talent charge −2 tiles · <b>★3</b> stronger talent + sparkling ring · higher doll grade = stronger talent'
        : '★2각 <b>재능 충전 2칸 단축</b> · ★3각 <b>재능 강화 + 반짝 테두리</b> · 인형 등급이 높을수록 재능이 강해져요') + '</p>' +
      costHTML + ticketHTML + rateHTML +
      '<div class="wsa-acts">' + btn +
        '<button type="button" class="wsa-btn ghost" data-go="mine">⛏️ 광산</button>' +
      '</div>' +
    '</div>';
  }

  /* ---------- 본문 ---------- */
  function render(){
    var host = $('awakenPanel');
    if(!host) return;
    var D0 = D();
    if(!D0 || !AW()){ host.innerHTML = '<p class="wsa-empty">각성 정보를 불러오지 못했어요.</p>'; return; }
    var all = ownedIds();
    if(!all.length){
      host.innerHTML = '<div class="wsa-empty">아직 보유한 인형이 없어요.<br>인형을 뽑으면 여기서 각성할 수 있어요.</div>';
      return;
    }
    var ids = filtered();
    ensureDoll();
    var st = stock();
    var total = AW().total(), awake = AW().possessed();
    var chips = [
      ['all', '<span>전체</span> <b>' + all.length + '</b>'],
      ['ready', '<span>각성 가능</span>'],
      ['awake', '<span>1각 이상</span> <b>' + awake + '</b>'],
      ['zero', '<span>0각</span>'],
      ['max', '<span>' + t(D0.AW.ACTIVE_MAX + '각', '★' + D0.AW.ACTIVE_MAX) + '</span>']
    ].map(function(c){
      return '<button type="button" class="wsa-chip' + (U.filter === c[0] ? ' on' : '') + '" data-wsa-filter="' + c[0] + '">' + c[1] + '</button>';
    }).join('');
    var sorts = [['level', '각성 높은 순'], ['ready', '각성 가능 먼저'], ['name', '이름 순']].map(function(s){
      return '<button type="button" class="wsa-chip' + (U.sort === s[0] ? ' on' : '') + '" data-wsa-sort="' + s[0] + '"><span>' + s[1] + '</span></button>';
    }).join('');
    var rail = ids.length ? ids.map(function(id){
      var lv = levelOf(id);
      return '<button type="button" class="wsa-doll' + (id === U.doll ? ' on' : '') + (ready(id) ? ' ready' : '') + '" data-wsa-doll="' + esc(id) + '">' +
        (ready(id) ? '<i class="wsa-ready">' + t('각성 가능', 'Ready') + '</i>' : '') +
        '<img src="assets/dolls/' + esc(id) + '.png" alt="" draggable="false" decoding="async">' +
        '<span>' + esc(dollName(id)) + '</span>' +
        '<span class="aw-badge lv' + lv + (isMaster(lv) ? ' master' : '') + '">' + badgeIcon(lv) + '★' + lv + '</span>' +
      '</button>';
    }).join('') : '<p class="wsa-empty">조건에 맞는 인형이 없어요.</p>';

    host.innerHTML =
      '<div class="wsa">' +
        '<div class="wsa-top">' +
          '<b><img class="wsa-title-badge" src="' + BADGE_STAR + '" alt="" aria-hidden="true" draggable="false" decoding="async">✨ 인형 각성</b>' +
          '<small>중복 인형 + 광산 원석·유물로 재능을 깨워요</small>' +
          '<span class="wsa-mat"><i>⛏️</i><span>원석</span> ' + fmt(st.ore) + '</span>' +
          '<span class="wsa-mat"><i>🌈</i>' + fmt(st.rainbow) + '</span>' +
          '<span class="wsa-mat"><i>🏺</i>' + fmt(st.relic) + '</span>' +
          '<span class="wsa-mat wsa-ticket-chip" title="' + t('만능 각성 티켓', 'Universal Awakening Ticket') + '">' +
            '<img class="wsa-ticket-mini" src="' + TICKET_IMG + '" alt="" width="20" height="20">' +
            '<span>' + t('만능 각성 티켓', 'Ticket') + '</span> ' + fmt(ticketCount()) + '</span>' +
          '<span class="wsa-mat"><i>★</i>' + t('총 ' + total + '각', total + '★') + '</span>' +
        '</div>' +
        '<div class="wsa-filters">' + chips + '</div>' +
        '<div class="wsa-filters">' + sorts + '</div>' +
        '<div class="wsa-rail">' + rail + '</div>' +
        (U.doll ? cardHTML(U.doll) : '') +
        '<p class="wsa-note">각성은 인형 종류마다 한 번씩 쌓여요 · 같은 인형은 도감·보유에 1마리를 남기고 써요 · ' +
          t('실패하면 재료만 사라지고 단계는 그대로예요 (만능 각성 티켓도 실패 시 소모)', 'on failure only the materials are lost (a Universal Awakening Ticket is also spent on failure)') + '</p>' +
      '</div>';
  }

  /* ---------- 성공·실패 연출 ---------- */
  function flash(ok, name, lv, rate){
    var el = document.createElement('div');
    el.className = 'wsa-flash' + (ok ? '' : ' fail') + (ok && isMaster(lv) ? ' master' : '');
    el.innerHTML = '<div style="text-align:center">' +
      (ok
        ? '<img class="wsa-flash-badge" src="' + (isMaster(lv) ? BADGE_MASTER : BADGE_STAR) +
          '" alt="" aria-hidden="true" draggable="false" decoding="async">'
        : '') +
      '<b>' + (ok ? '각성 성공!' : '아쉬워요…') + '</b>' +
      '<p style="margin:12px 0 0;font:800 14px/1.5 system-ui;color:rgba(255,255,255,.92);text-shadow:0 1px 4px rgba(0,0,0,.5)">' +
        esc(name) + (ok ? ' · ★' + lv + '각 달성!' : ' · 성공 확률 ' + rate + '% · 재료가 사라졌어요') +
      '</p></div>';
    document.body.appendChild(el);
    setTimeout(function(){ if(el.parentNode) el.parentNode.removeChild(el); }, ok ? 1450 : 1650);
  }

  /* ---------- 이벤트 ---------- */
  document.addEventListener('click', function(e){
    var el = e.target.closest('[data-wsa-go],[data-wsa-doll],[data-wsa-filter],[data-wsa-sort],[data-wsa-ticket]');
    if(!el) return;
    var d = el.dataset;
    if(d.wsaDoll){ U.doll = d.wsaDoll; render(); return; }
    if(d.wsaFilter){ U.filter = d.wsaFilter; render(); return; }
    if(d.wsaSort){ U.sort = d.wsaSort; render(); return; }
    if(d.wsaTicket){
      var tid = d.wsaTicket;
      var tp = planOf(tid);
      if(!tp || tp.max || !tp.dupTicketOk) return;
      if(tp.awakenTicket < 1){ toast(t('만능 각성 티켓이 없어요.', 'No Universal Awakening Ticket.')); render(); return; }
      if(!window.ClawLevelUI || !window.ClawLevelUI.spendAwakenTicket){ toast(t('지금은 티켓을 사용할 수 없어요.', 'Ticket is not available right now.')); return; }
      var tname = dollName(tid);
      if(!window.confirm(t(
        tname + ' ★' + tp.to + '각에 만능 각성 티켓 1장을 사용할까요?\n\n성공 확률 ' + tp.rate + '% · 실패해도 티켓과 재료가 사라져요\n같은 인형 1마리 대신 티켓 1장을 사용해요',
        'Use 1 Universal Awakening Ticket for ' + tname + ' ★' + tp.to + '?\n\nSuccess ' + tp.rate + '% · ticket and materials are lost even on failure\nReplaces 1 missing duplicate doll'))) return;
      if(el.disabled) return;
      el.disabled = true;
      window.ClawLevelUI.spendAwakenTicket(tid).then(function(r){
        if(!r || !r.ok){
          toast(r && r.error === 'no_ticket'
            ? t('만능 각성 티켓이 없어요.', 'No Universal Awakening Ticket.')
            : t('티켓을 사용하지 못했어요 · 잠시 후 다시 시도해 주세요', 'Could not use the ticket · please try again'));
          render(); return;
        }
        var res = AW().tryLevel(tid, { useTicket:true });
        if(res.error){ toast(res.error); render(); return; }
        flash(res.success, tname, res.level, res.rate);
        sfx(res.success ? 'awaken' : 'awakenFail');
        try{ if(window.ClawVibration) window.ClawVibration.vibrate(res.success ? [18, 40, 18, 40, 60] : [30, 60, 30]); }catch(err){}
        toast(res.success
          ? t('✨ ' + tname + ' ★' + res.level + '각! 티켓으로 재능이 깨어났어요', '✨ ' + tname + ' ★' + res.level + '! Awakened with a ticket')
          : t('아쉬워요 · ' + tname + '은(는) 그대로예요 (성공 확률 ' + res.rate + '% · 티켓 소모)', 'So close · ' + tname + ' stays as it is (rate ' + res.rate + '% · ticket used)'));
        if(window.FurnitureFX && window.FurnitureFX.refresh) { try{ window.FurnitureFX.refresh(); }catch(err){} }
        document.dispatchEvent(new CustomEvent('mine:change'));
        setTimeout(render, 10);
      });
      return;
    }
    if(d.wsaGo){
      var id = d.wsaGo;
      var p = planOf(id);
      if(!p || p.max) return;
      if(!p.ok){ toast('재료가 부족해요 · ' + (AW().lackText(p) || '')); return; }
      var name = dollName(id);
      var need = p.need;
      var cost = '같은 인형 ' + need.dup + '마리 · 일반 원석 ' + need.ore +
        (need.rainbow ? ' · 무지개 원석 ' + need.rainbow : '') + (need.relic ? ' · 유물 ' + need.relic : '');
      if(!window.confirm(name + ' ★' + p.to + '각에 도전할까요?\n\n' +
        '성공 확률 ' + p.rate + '% · 실패하면 재료만 사라져요\n' + cost)) return;
      if(el.disabled) return;
      el.disabled = true;
      var res = AW().tryLevel(id);
      if(res.error){ toast(res.error); render(); return; }
      flash(res.success, name, res.level, res.rate);
      sfx(res.success ? 'awaken' : 'awakenFail');
      try{ if(window.ClawVibration) window.ClawVibration.vibrate(res.success ? [18, 40, 18, 40, 60] : [30, 60, 30]); }catch(err){}
      toast(res.success
        ? '✨ ' + name + ' ★' + res.level + '각! 재능이 깨어났어요'
        : '아쉬워요 · ' + name + '은(는) 그대로예요 (성공 확률 ' + res.rate + '%)');
      if(window.FurnitureFX && window.FurnitureFX.refresh) { try{ window.FurnitureFX.refresh(); }catch(err){} }
      document.dispatchEvent(new CustomEvent('mine:change'));
      setTimeout(render, 10);
      return;
    }
  });

  window.WorkshopAwaken = {
    render: render,
    open: function(dollId){
      if(dollId) U.doll = dollId;
      U.filter = 'all';
      window.__wsStartTab = 'awaken';
      var g = game();
      if(g && g.showScreen) g.showScreen('workshop');
    },
    select: function(dollId){ if(dollId) U.doll = dollId; },
    state: U
  };
})();
