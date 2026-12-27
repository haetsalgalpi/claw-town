/* =========================================================
   weekly-rank.js — 광산 주간 랭킹 (광산 허브 → 주간 랭킹)
   · 순위·정산·지급은 서버만 한다. 화면은 서버가 준 값을 보여 주기만 한다.
   · 점수 = 이번 주 스테이지 최고 점수 5개의 합. 월요일 0시(한국 시간)에 새로 시작한다. 보상은 눌러서 받는다.
   · OPEN 이 false 면 버튼이 보이지 않고 서버도 부르지 않는다. 미리보기는 주소에 ?rank=1 (예시 순위 · 지급 없음)
   ========================================================= */
(function () {
  'use strict';
  var OPEN = true;    /* 2026-12-27 1월 오픈 — 서버 적용 완료(첫 주는 2027-01-04 월요일 시작) */
  var BOARD = 'mine', DIA = 'assets/ui/currency/diamond.png', GAP_MS = 10000, DAY = 86400000;
  var preview = false;
  try { preview = /[?&]rank=1(?:&|$)/.test(window.location.search); } catch (e) {}
  var data = preview ? sample() : null;
  var who = null, loading = false, busy = false, failed = false, lastTry = 0;

  function sample() {
    var monday = new Date(Date.now() + 9 * 3600000); monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7); monday.setUTCHours(0, 0, 0, 0);
    var names = ['별사탕', '구름빵', '모찌', '초코칩', '달토끼', '솜뭉치', '체리콕', '라떼', '보리', '콩떡'];
    return { ok: true, week: monday.toISOString().slice(0, 10), ends: monday.getTime() + 7 * DAY - 9 * 3600000, slots: 5, minEntries: 3, players: 24,
      top: names.map(function (n, i) { return { rank: i + 1, nickname: n, score: 1204 - i * 83 - i * i * 3, me: false }; }),
      me: { rank: 12, score: 236, entries: 4 }, due: { week: shift(monday.toISOString().slice(0, 10), -7), rank: 3, dia: 150 },
      rewards: [{ from: 1, to: 1, dia: 300 }, { from: 2, to: 2, dia: 200 }, { from: 3, to: 3, dia: 150 }, { from: 4, to: 10, dia: 80 }, { from: 11, to: null, dia: 10 }] };
  }
  function $(id) { return document.getElementById(id); }
  function cloud() { return window.ClawCloud; }
  function account() { var c = cloud(); return (c && c.account) || null; }
  function on() { return preview || OPEN; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function shift(day, n) { return new Date(Date.parse(day + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10); }
  function md(day) { return Number(day.slice(5, 7)) + '.' + Number(day.slice(8, 10)); }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function left(ms) { var h = Math.floor(ms / 3600000); return h >= 24 ? Math.floor(h / 24) + '일 남음' : h >= 1 ? h + '시간 남음' : '곧 끝나요'; }
  function ranks(r) { return r.to === r.from ? r.from + '위' : r.to ? r.from + '~' + r.to + '위' : '참가'; }
  function toast(m) { var g = window.ClawTown && window.ClawTown.game; if (g && g.toast) g.toast(m); }

  function call(name) {
    var a = account(), c = cloud(), id = a ? a.id : null;
    if (!c || !c.rpcRaw) return Promise.resolve(null);
    return c.rpcRaw(name, { p_player_id: id, p_token: a ? a.token : null, p_board: BOARD }).then(function (r) {
      var now = account(); return (now ? now.id : null) === id && r && r.ok ? r.data : null;
    }).catch(function () { return null; });
  }
  function load() {
    if (preview || !OPEN || loading || busy) return;
    loading = true; lastTry = Date.now(); paint();
    call('get_weekly_rank').then(function (d) { loading = false; failed = !d; if (d) data = d; paint(); });
  }
  function claim() {
    if (busy || !data || !data.due) return;
    if (preview) { toast('랭킹 보상을 받았어요'); data.due = null; return paint(); }
    if (!account()) return;
    busy = true; paint();
    call('claim_weekly_rank').then(function (d) {
      busy = false;
      if (!d || d.ok !== true) { toast('지금은 받을 수 없어요 · 잠시 뒤 다시 시도해 주세요'); return paint(); }
      if (data) data.due = null;
      if (window.ClawTools && typeof d.dia === 'number') window.ClawTools.dia = d.dia;
      toast('랭킹 보상을 받았어요'); paint();
    });
  }

  function rowsHtml() {
    if (!data.top.length) return '<p class="rank-state">첫 기록을 남겨 보세요</p>';
    return '<ol class="rk-list wr-list">' + data.top.map(function (r) {
      return '<li class="rk-row rk-' + r.rank + (r.me ? ' me' : '') + '"><span class="rk-no">' + r.rank + '</span><span class="rk-who"><b class="rk-name" data-i18n-skip>' + esc(r.nickname) + '</b></span><span class="rk-score"><b>' + num(r.score) + '</b></span></li>';
    }).join('') + '</ol>';
  }
  function meHtml() {
    if (!preview && !account()) return '<button type="button" class="rk-me rk-login" data-wr="login"><span class="rk-me-score">로그인하고 참가하기</span></button>';
    var m = data.me;
    return '<div class="rk-me' + (m ? '' : ' quiet') + '"><span class="rk-me-label">내 순위</span>' + (m
      ? '<b class="rk-me-rank">' + m.rank + '위</b><span class="wr-count">' + m.entries + ' / ' + data.slots + '판</span><span class="rk-me-score"><b>' + num(m.score) + '</b></span>'
      : '<span class="rk-me-score">이번 주 기록이 아직 없어요</span>') + '</div>';
  }
  function dueHtml() {
    var d = data.due; if (!d) return '';
    return '<div class="wr-due"><b>' + (data.week && d.week === shift(data.week, -7) ? '지난주 ' + d.rank + '위' : '지난 랭킹 보상') + '</b><span class="wr-dia"><img src="' + DIA + '" alt="다이아">' + num(d.dia) + '</span>' +
      '<button type="button" class="btn primary" data-wr="claim"' + (busy ? ' disabled' : '') + '>받기</button></div>';
  }
  function bodyHtml() {
    if (!data) return '<p class="rank-state">' + (failed ? '순위를 아직 불러올 수 없어요' : '순위를 불러오는 중이에요…') + '</p>' + (failed ? '<button type="button" class="btn wr-retry" data-wr="load">다시 불러오기</button>' : '');
    if (data.ok !== true) return dueHtml() + '<p class="rank-state">지금은 쉬는 주예요</p>';
    return '<p class="wr-when"><span>' + md(data.week) + ' ~ ' + md(shift(data.week, 6)) + '</span><b>' + left(data.ends - Date.now()) + '</b></p>' +
      '<p class="wr-rule">스테이지 최고 점수 ' + data.slots + '개의 합 · 부활한 판 제외</p>' + dueHtml() +
      '<ul class="wr-rewards">' + (data.rewards || []).map(function (r) {
        return '<li><small>' + ranks(r) + '</small><span class="wr-dia"><img src="' + DIA + '" alt="다이아">' + num(r.dia) + '</span></li>';
      }).join('') + '</ul><p class="wr-min">참가 보상은 스테이지 ' + data.minEntries + '개 이상</p>' + rowsHtml();
  }
  function shown() { return on() && (preview || !!(data && (data.ok === true || data.due))); }
  function paint() {
    var b = $('wrOpen'), dlg = $('wrDialog'), body = $('wrBody'), foot = $('wrFoot');
    if (!b || !dlg) return;
    b.hidden = !shown();
    b.classList.toggle('due', !!(data && data.due));
    $('wrOpenRank').textContent = data && data.me ? data.me.rank + '위' : '';
    if (!dlg.open) return;
    var top = body.scrollTop;
    body.setAttribute('aria-busy', String(loading || busy));
    body.innerHTML = bodyHtml(); body.scrollTop = top;
    foot.innerHTML = data && data.ok === true ? meHtml() : '';
  }
  function open() {
    var dlg = $('wrDialog'); if (!dlg || dlg.open) return;
    dlg.showModal(); $('wrBody').scrollTop = 0; paint(); load();
  }
  /* 광산 허브가 보일 때마다 확인한다. 판을 끝내고 돌아오면 새 점수가 바로 보인다 */
  function ensure() {
    if (!on()) return;
    var a = account(), id = a ? a.id : null, hub = $('mnHub');
    if (!preview && id !== who) { who = id; data = null; failed = false; lastTry = 0; }
    if (data && data.ok === true && !preview && Date.now() >= data.ends) { data = null; lastTry = 0; }
    if (hub && !hub.hidden && hub.offsetParent !== null && Date.now() - lastTry > GAP_MS) load();
    paint();
  }
  function init() {
    var b = $('wrOpen'), dlg = $('wrDialog'), hub = $('mnHub');
    if (!b || !dlg) return;
    b.addEventListener('click', open);
    dlg.addEventListener('click', function (e) {
      var t = e.target.closest('[data-wr]'), act = t && t.getAttribute('data-wr');
      if (act === 'close' || e.target === dlg) dlg.close();
      else if (act === 'claim') claim();
      else if (act === 'load') load();
      else if (act === 'login') { dlg.close(); var me = $('profileFallback'); if (me && me.closest('button')) me.closest('button').click(); }
    });
    if (on()) {
      document.addEventListener('claw:screen', ensure);
      if (cloud() && cloud().onChange) cloud().onChange(ensure);
      if (hub && window.MutationObserver) new MutationObserver(ensure).observe(hub, { attributes: true, attributeFilter: ['hidden'] });
      setInterval(ensure, 60000);
    }
    ensure();
  }
  window.ClawWeeklyRank = { OPEN: OPEN, preview: preview, open: open, ensure: ensure, claim: claim, left: left, ranks: ranks, shift: shift, md: md, esc: esc, get data() { return data; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
