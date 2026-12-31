/* =========================================================
   attendance.js — 시즌 출석판 (이벤트 → 시즌 이벤트)
   · 하루 한 칸(한국 시간 0시). 빠진 날이 있어도 다음 칸부터 이어진다. 28칸이라 1월은 3일까지 빠져도 다 채운다.
   · 날짜 판정과 보상 지급은 서버만 한다. 이 파일의 보상표는 보여 주는 용도이고 서버 표와 같아야 한다.
   · OPEN 이 false 면 아무것도 보이지 않고 서버도 부르지 않는다. 미리보기는 주소에 ?attend=1 (저장·지급 없음)
   ========================================================= */
(function () {
  'use strict';
  var OPEN = true;    /* 2026-12-27 1월 오픈 — 서버 적용 완료 */
  /* 새 달은 여기에 한 줄 더한다. 보상 = [종류, 개수] 또는 [재료·씨앗, 이름, 개수] */
  var BOARDS = [{
    id: '2027-01', name: '1월 출석판', until: '1월 31일까지', theme: 'newyear',
    start: '2027-01-01T00:00:00+09:00', end: '2027-02-01T00:00:00+09:00',
    rewards: [
      [['coin', 100]], [['mat', 'wood', 3]], [['ticket', 1]], [['seed', 'green', 3]], [['mat', 'button', 2]], [['coin', 200]], [['dia', 15]],
      [['mat', 'fabric', 3]], [['coin', 150]], [['mat', 'gem', 2]], [['seed', 'violet', 2]], [['ticket', 1]], [['coin', 250]], [['dia', 20]],
      [['mat', 'parts', 3]], [['coin', 200]], [['mat', 'button', 3]], [['mat', 'gem', 2]], [['ticket', 2]], [['coin', 300]], [['dia', 25]],
      [['mat', 'paint', 3]], [['coin', 250]], [['seed', 'star', 1]], [['mat', 'gem', 3]], [['ticket', 2]], [['coin', 400]], [['dia', 40], ['mat', 'gem', 5]]
    ]
  }];
  var WEEK = 7, GAP_MS = 20000;
  var preview = false;
  try { preview = /[?&]attend=1(?:&|$)/.test(window.location.search); } catch (e) {}
  var info = preview ? { board: BOARDS[0].id, days: 3, today: false } : null;   /* 서버가 알려 준 값만 쓴다 */
  var who = null, busy = false, loading = false, lastTry = 0, readDay = '';

  function $(id) { return document.getElementById(id); }
  function cloud() { return window.ClawCloud; }
  function account() { var c = cloud(); return (c && c.account) || null; }
  /* 로그인 한 번 = 계정 + 토큰. 같은 계정으로 다시 로그인해도 다른 세션이다 */
  function session() { var a = account(); return a ? a.id + '|' + a.token : null; }
  function kstDay() { return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10); }
  function boardById(id) { return BOARDS.filter(function (b) { return b.id === id; })[0] || null; }
  function boardNow(now) {
    return BOARDS.filter(function (b) { return Date.parse(b.start) <= now && now < Date.parse(b.end); })[0] || null;
  }
  /* 지금 보여 줄 판 */
  function current() { return preview ? BOARDS[0] : OPEN ? boardNow(Date.now()) : null; }
  function known() { var b = current(); return !!(b && info && info.board === b.id); }
  function ready() { return !busy && known() && !info.today && info.days < current().rewards.length; }

  function call(name) {
    var a = account(), c = cloud(), s = session();
    if (!a || !c.rpcRaw) return Promise.resolve(null);
    return c.rpcRaw(name, { p_player_id: a.id, p_token: a.token }).then(function (r) {
      return session() === s && r && r.ok ? r.data : null;
    }).catch(function () { return null; });
  }
  /* 자정을 넘겨 도착한 응답은 요청일 기준으로 기록해 ensure에서 새 날짜를 다시 조회한다. */
  function take(d, requestedDay) {
    if (!d || !d.board) return false;
    info = { board: d.board, days: Number(d.days) || 0, today: d.today === true };
    readDay = requestedDay;
    return true;
  }
  function load() {
    if (preview || loading || busy || !current() || !account()) return;
    var requestedDay = kstDay(); loading = true; lastTry = Date.now();
    call('get_attendance').then(function (d) { take(d, requestedDay); loading = false; ensure(); });
  }
  /* 세이브를 먼저 올리고 → 서버가 지급하고 → 서버 상태를 다시 받는다. 같은 날 다시 눌러도 서버가 한 번만 준다.
     기다리는 사이 로그아웃하거나 다시 로그인했으면 요청하지 않고, 늦게 온 답도 쓰지 않는다 */
  function claim() {
    if (!ready()) return;
    if (preview) { info.days++; info.today = info.days >= current().rewards.length; toast('출석 보상을 받았어요'); return paint(); }
    busy = true; paint();
    var mine = who, requestedDay = kstDay();
    function same() { return !!mine && who === mine && session() === mine; }
    cloud().pushSave().then(function (r) { return same() && r && r.ok ? call('claim_attendance') : null; }).then(function (d) {
      if (!same()) return null;
      if (!take(d, requestedDay) || d.ok !== true) { toast('지금은 받을 수 없어요 · 잠시 뒤 다시 시도해 주세요'); return null; }
      if (window.ClawTools && typeof d.dia === 'number') window.ClawTools.dia = d.dia;
      return cloud().refresh().then(function () { if (same() && !d.duplicate) toast('출석 보상을 받았어요'); });
    }).catch(function () { if (same()) toast('지금은 받을 수 없어요 · 잠시 뒤 다시 시도해 주세요'); }).then(function () { busy = false; ensure(); });
  }
  function toast(m) { var g = window.ClawTown && window.ClawTown.game; if (g && g.toast) g.toast(m); }

  function look(r) {
    var W = window.ClawWishData, item;
    if (r[0] === 'coin') return { name: '코인', n: r[1], img: 'assets/ui/wish_coin.png' };
    if (r[0] === 'ticket') return { name: '초기화 티켓', n: r[1], img: 'assets/ui/tickets/reset.png?v=TicketsArt1' };
    if (r[0] === 'dia') return { name: '다이아', n: r[1], img: 'assets/ui/currency/diamond.png' };
    item = r[0] === 'mat' ? W.materialByKey(r[1]) : W.seedByKey(r[1]);
    return { name: item.name, n: r[2], img: item.img };
  }
  function cell(b, i) {
    var n = i + 1, got = n <= info.days, next = n === info.days + 1 && !info.today, items = b.rewards[i].map(look);
    return '<li class="att-cell' + (n % WEEK === 0 ? ' big' : '') + (got ? ' got' : '') + (next ? ' next' : '') + '"' + (next ? ' aria-current="step"' : '') + '>' +
      '<b class="att-n">' + n + '</b><span class="att-items">' + items.map(function (it) {
        return '<span class="att-item"><img src="' + it.img + '" alt="' + it.name + '" decoding="async"><i>' + it.n + '</i></span>';
      }).join('') + '</span>' + (got ? '<span class="att-seal" role="img" aria-label="출석 완료"><svg viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="21" rx="7.5" ry="6"/><circle cx="6.5" cy="14" r="3.2"/><circle cx="12.4" cy="8.6" r="3.4"/><circle cx="19.6" cy="8.6" r="3.4"/><circle cx="25.5" cy="14" r="3.2"/></svg></span>' : '') + '</li>';
  }
  function paint() {
    var host = $('attendBoard'), b = current(), dot = $('seasonDot');
    if (dot) dot.hidden = !ready();
    if (window.ClawFountain && window.ClawFountain.updateBadge) window.ClawFountain.updateBadge();
    if (!host) return;
    host.hidden = !b;
    if (!b) { host.innerHTML = ''; return; }
    var login = !preview && !account(), full = known() && info.days >= b.rewards.length, show = known() ? info : { days: 0, today: true };
    var keep = info; info = show;
    var cells = b.rewards.map(function (_, i) { return cell(b, i); }).join('');
    info = keep;
    host.setAttribute('aria-busy', String(busy || loading));
    var head = '<div class="wish-heading"><h3>' + b.name + '</h3><b>' + show.days + ' / ' + b.rewards.length + '</b></div>' + '<p class="att-sub">' + b.until + ' · 하루 한 칸</p>';
    host.classList.toggle('att-newyear', b.theme === 'newyear');   /* 달마다 다른 그림 옷 — css/attendance.css */
    host.innerHTML = '<div class="att-hero">' + head + '</div>' +
      '<button type="button" class="btn primary att-go" data-att="' + (login ? 'login' : known() ? 'claim' : 'load') + '"' + (login || ready() || (!known() && !loading) ? '' : ' disabled') + '>' +
      (login ? '로그인하고 출석하기' : full ? '모두 채웠어요' : !known() ? (loading ? '불러오는 중…' : '다시 불러오기') : info.today ? '오늘 출석 완료' : '출석하기') + '</button><ol class="att-grid">' + cells + '</ol>';
  }
  /* 화면을 옮기거나 계정이 바뀌거나 자정이 지나면 다시 확인한다 */
  function ensure() {
    if (!preview) {
      var s = session();
      if (s !== who) { who = s; info = null; lastTry = 0; }
      if (info && readDay !== kstDay()) { info = null; lastTry = 0; }
      if (who && !known() && Date.now() - lastTry > GAP_MS) load();
    }
    paint();
  }
  function init() {
    var host = $('attendBoard');
    if (!host) return;
    host.addEventListener('click', function (e) {
      var t = e.target.closest('[data-att]'), act = t && t.getAttribute('data-att');
      if (act === 'claim') claim();
      else if (act === 'load') { load(); paint(); }
      else if (act === 'login') { var me = $('profileFallback'); if (me && me.closest('button')) me.closest('button').click(); }
    });
    if (preview || OPEN) {
      document.addEventListener('claw:screen', ensure);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) ensure(); });
      if (cloud() && cloud().onChange) cloud().onChange(ensure);
      setInterval(ensure, 60000);
    }
    ensure();
  }
  window.ClawAttend = { BOARDS: BOARDS, OPEN: OPEN, preview: preview, boardNow: boardNow, boardById: boardById, current: current, ready: ready, ensure: ensure, claim: claim, get info() { return info; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
