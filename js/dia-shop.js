/* =========================================================
   dia-shop.js — 다이아 상점 (상점 → 다이아)
   · 값 차감·한도·지급은 서버만 한다. 이 파일의 품목표는 보여 주는 용도이고 서버 표와 같아야 한다.
   · OPEN 이 false 면 탭이 보이지 않고 서버도 부르지 않는다. 미리보기는 주소에 ?dia=1 (저장·지급 없음)
   · 스탯 초기화(다이아 50)는 도구 화면에서만 판다.
   ========================================================= */
(function () {
  'use strict';
  var OPEN = true;    /* 2026-12-27 1월 오픈 — 서버 적용 완료 */
  /* 상품을 늘릴 때는 여기와 서버 표에 한 줄씩 더한다. n = 한 번에 받는 개수 · can = 필요한 물뿌리개 레벨(정원 상점과 같다) · group 순서대로 화면에 나온다 */
  var GROUPS = [['coin', '코인'], ['ticket', '티켓'], ['mat', '재료'], ['seed', '씨앗']];
  var ITEMS = [
    { id: 'coin_500', group: 'coin', name: '코인', n: 500, img: 'assets/ui/wish_coin.png', price: 30, limit: 2, period: 'day' },
    { id: 'mine_ticket', group: 'ticket', name: '광산 입장권', n: 1, img: 'assets/ui/tickets/mine.png', price: 30, limit: 2, period: 'day' },
    { id: 'awaken', group: 'ticket', name: '각성 티켓', n: 1, img: 'assets/ui/tickets/awaken.png', price: 200, limit: 1, period: 'week' },
    { id: 'gem', group: 'mat', name: '별빛 보석', n: 1, img: 'assets/workshop/gem.webp', price: 15, limit: 3, period: 'day' },
    { id: 'button', group: 'mat', name: '별빛 단추', n: 1, img: 'assets/workshop/button.webp', price: 15, limit: 1, period: 'day' },
    { id: 'rainbow', group: 'mat', name: '무지개 원석', n: 1, img: 'assets/mine/tiles/t09.webp', price: 12, limit: 5, period: 'day' },
    { id: 'wood', group: 'mat', name: '목재', n: 10, img: 'assets/workshop/wood.webp', price: 15, limit: 1, period: 'day' },
    { id: 'parts', group: 'mat', name: '장식 부품', n: 5, img: 'assets/workshop/parts.webp', price: 15, limit: 1, period: 'day' },
    { id: 'fabric', group: 'mat', name: '패브릭', n: 10, img: 'assets/workshop/fabric.webp', price: 18, limit: 2, period: 'day' },
    { id: 'paint', group: 'mat', name: '페인트', n: 10, img: 'assets/workshop/paint.webp', price: 18, limit: 2, period: 'day' },
    { id: 'seed_violet', group: 'seed', name: '고급 씨앗', n: 3, img: 'assets/garden/seed-violet.webp', price: 32, limit: 1, period: 'day', can: 5 },
    { id: 'seed_star', group: 'seed', name: '희귀 씨앗', n: 1, img: 'assets/garden/seed-star.webp', price: 35, limit: 1, period: 'day', can: 8 },
    /* 상점에는 보이지 않고 광산 부활 버튼만 쓴다 */
    { id: 'mine_revive', group: '', name: '광산 부활', n: 1, img: '', price: 20, limit: 5, period: 'day' }
  ];
  var DIA = 'assets/ui/currency/diamond.png', GAP_MS = 20000;
  var preview = false;
  try { preview = /[?&]dia=1(?:&|$)/.test(window.location.search); } catch (e) {}
  var info = preview ? { dia: 120, used: { gem: 1 } } : null;   /* 서버가 알려 준 값만 쓴다 */
  var who = null, readDay = '', loading = false, busy = false, lastTry = 0, refs = {}, host = null;

  function cloud() { return window.ClawCloud; }
  function game() { return window.ClawTown.game; }
  function account() { var c = cloud(); return (c && c.account) || null; }
  function kstDay() { return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10); }
  function fmt(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  function item(id) { return ITEMS.filter(function (i) { return i.id === id; })[0] || null; }
  function left(it) { return info ? Math.max(0, it.limit - (Number(info.used[it.id]) || 0)) : 0; }
  function canLevel() { var g = window.ClawTown && game() && game().state; return (g && g.garden && Number(g.garden.can)) || 1; }
  /* '' = 살 수 있음 */
  function blocked(it) { return !info ? 'load' : it.can && canLevel() < it.can ? 'can' : !left(it) ? 'limit' : info.dia < it.price ? 'dia' : ''; }
  function visible() { return OPEN || preview; }

  function call(name, args) {
    var a = account(), c = cloud();
    if (!a || !c.rpcRaw) return Promise.resolve(null);
    return c.rpcRaw(name, Object.assign({ p_player_id: a.id, p_token: a.token }, args)).then(function (r) {
      return account() && account().id === a.id && r && r.ok ? r.data : null;
    }).catch(function () { return null; });
  }
  function take(d) {
    if (!d || typeof d.dia !== 'number' || !d.used) return false;
    info = { dia: d.dia, used: d.used };
    readDay = kstDay();
    if (window.ClawTools) window.ClawTools.dia = d.dia;
    return true;
  }
  function check() {
    if (preview) return;
    var a = account(), id = a ? a.id : null;
    if (id !== who) { who = id; info = null; refs = {}; lastTry = 0; if (window.ClawTools) window.ClawTools.dia = null; }
    /* 출석·분수·주간 랭킹에서 받은 다이아도 바로 반영한다 */
    if (info && window.ClawTools && typeof window.ClawTools.dia === 'number') info.dia = window.ClawTools.dia;
    if (info && readDay !== kstDay()) { info = null; lastTry = 0; }
  }
  function load(force) {
    if (preview || !who || loading || (!force && Date.now() - lastTry < GAP_MS)) return;
    loading = true; lastTry = Date.now();
    call('get_dia_shop').then(function (d) { take(d); loading = false; paint(); });
  }
  /* 세이브를 먼저 올리고 → 서버가 빼고 지급하고 → 서버 상태를 다시 받는다.
     답을 못 받으면 같은 번호로 다시 보내서 다이아를 두 번 빼지 않는다. true 성공 · false 거절 · null 연결 실패 */
  function buy(id, once) {
    var it = item(id), run = id === 'mine_revive';   /* once: 부활은 판 번호로 만든 요청 번호 — 앱을 다시 켜도 같은 판에 두 번 빼지 않는다 */
    if (!it || busy || blocked(it)) return Promise.resolve(false);
    if (preview) { info.dia -= it.price; info.used[id] = (info.used[id] || 0) + 1; paint(); return Promise.resolve(true); }
    var ref = once || refs[id] || (refs[id] = 'dshop_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10));
    /* 산 사람을 고정한다. 저장을 기다리는 사이 로그아웃하거나 계정이 바뀌면 요청하지 않는다 */
    var buyer = account(), me = buyer && buyer.id, token = buyer && buyer.token;
    if (!me || me !== who) return Promise.resolve(null);
    function same() { var a = account(); return !!a && a.id === me && a.token === token && who === me; }
    busy = true;
    /* 부활은 세이브를 바꾸지 않는다. 진행 중인 판이 흔들리지 않게 저장·새로 받기를 하지 않는다 */
    return (run ? Promise.resolve({ ok: true }) : cloud().pushSave()).then(function (s) {
      return s && s.ok && same() ? call('buy_dia_item', { p_item: id, p_price: it.price, p_ref: ref }) : null;
    }).then(function (d) {
      if (!d || !same()) return null;
      delete refs[id];
      take(d);
      if (d.ok !== true) return false;
      if (run) return true;
      var link = window.MineLink, n = Number(d.mineTickets);
      /* 입장권은 세이브가 아니라 서버 표에 있다. 여기서 세이브를 다시 받으면 옛 개수로 돌아간다 */
      if (id === 'mine_ticket' && d.mineTickets != null && isFinite(n)) { if (link && link.setTickets) link.setTickets({ day: kstDay(), count: n }); return true; }
      return cloud().refresh().then(function () { return true; });
    }).catch(function () { return null; }).then(function (ok) { busy = false; paint(); return ok; });
  }

  function per(it) { return (it.period === 'week' ? '이번 주 ' : '오늘 ') + left(it) + '개 남음'; }
  function price(n) { return '<span class="dia-price"><img src="' + DIA + '" alt="다이아">' + fmt(n) + '</span>'; }
  function paint() {
    if (!host || !host.isConnected || !host.querySelector('.dia-shop')) return;
    draw();
  }
  function draw() {
    var login = !preview && !account();
    host.innerHTML = '<div class="dia-shop"><div class="dia-have"><b>보유 다이아</b>' + (info ? price(info.dia) : '<span>' + (login ? '-' : loading ? '…' : '-') + '</span>') + '</div>' +
      (login ? '<p class="dia-note">로그인하면 이용할 수 있어요</p>'
        : info || loading ? '' : '<p class="dia-note"><button type="button" class="btn ghost" data-dia="load">다시 불러오기</button></p>') +
      GROUPS.map(function (g) {
        return '<h3 class="dia-group">' + g[1] + '</h3><div class="shop-grid dia-grid">' + ITEMS.filter(function (it) { return it.group === g[0]; }).map(tile).join('') + '</div>';
      }).join('') + '</div>';
  }
  function tile(it) {
    var out = info && !left(it), shut = info && blocked(it) === 'can';
    return '<button type="button" class="shop-tile' + (out ? ' sold-out' : '') + '" data-dia="' + it.id + '"' + (info && !out && !shut ? '' : ' disabled') + '>' +
      '<img src="' + it.img + '" alt=""><b>' + it.name + '</b><i>' + (it.n > 1 ? '×' + it.n : '') + '</i>' + price(it.price) + '<small>' + (shut ? '물뿌리개 Lv.' + it.can : out ? '품절' : info ? per(it) : ' ') + '</small></button>';
  }
  function render(el) {
    host = el;
    check();
    load();
    draw();
    if (!host.dataset.diaBound) {
      host.dataset.diaBound = '1';
      host.addEventListener('click', function (e) {
        var t = e.target.closest('[data-dia]');
        if (!t || t.disabled) return;
        if (t.getAttribute('data-dia') === 'load') { load(true); draw(); } else open(t.getAttribute('data-dia'));
      });
    }
  }
  function open(id) {
    var it = item(id);
    if (!it || !info || document.querySelector('dialog.dia-buy')) return;
    var d = document.createElement('dialog'), why = blocked(it);
    d.className = 'shop-detail food-detail dia-buy';
    d.innerHTML = '<img src="' + it.img + '" alt=""><h2>' + it.name + '</h2>' + (it.n > 1 ? '<b class="dia-n">×' + it.n + '</b>' : '') + '<p>' + price(it.price) + '</p>' +
      '<p class="dia-after">보유 ' + fmt(info.dia) + (why ? '' : ' → ' + fmt(info.dia - it.price)) + '</p>' +
      '<button type="button" class="btn primary" data-buy' + (why ? ' disabled' : '') + '>' + (why === 'dia' ? '다이아가 부족해요' : why === 'limit' ? '품절' : '구매') + '</button> ' +
      '<button type="button" class="btn ghost" data-close>닫기</button>';
    d.addEventListener('close', function () { d.remove(); });
    d.addEventListener('cancel', function (e) { if (busy) e.preventDefault(); });
    d.addEventListener('click', function (e) {
      if (busy) return;
      if (e.target === d || e.target.closest('[data-close]')) return d.close();
      var b = e.target.closest('[data-buy]');
      if (!b || b.disabled) return;
      b.disabled = true; b.textContent = '구매 중…';
      buy(id).then(function (ok) {
        if (ok === null) { b.disabled = false; b.textContent = '다시 시도'; return game().toast('연결을 확인한 뒤 다시 시도해 주세요.'); }
        d.close();
        game().toast(ok ? '구매했어요' : '지금은 살 수 없어요');
      });
    });
    document.body.appendChild(d);
    d.showModal();
  }
  /* 광산 부활 — 다이아가 모자라거나 오늘 몫을 다 썼으면 제안하지 않는다 */
  function ensure() { if (!visible()) return; check(); load(); }
  /* 상단 바에 보일 다이아. 로그인 전 0 · 아직 못 받았으면 null */
  function balance() {
    if (preview) return info.dia;
    if (!visible() || !account()) return 0;
    if (account().id !== who || !info) { ensure(); return null; }
    check();
    return info ? info.dia : null;
  }
  function reviveInfo() { var it = item('mine_revive'); return { price: it.price, left: left(it), limit: it.limit, dia: info ? info.dia : 0 }; }
  function canRevive() { return visible() && !blocked(item('mine_revive')); }
  function revive(runId) { return buy('mine_revive', 'revive_' + String(runId).replace(/[^A-Za-z0-9_-]/g, '')); }
  if (visible()) document.addEventListener('claw:screen', ensure);

  window.ClawDiaShop = { ensure: ensure, balance: balance, canRevive: canRevive, reviveInfo: reviveInfo, revive: revive, ITEMS: ITEMS, OPEN: OPEN, preview: preview, visible: visible, render: render, open: open, buy: buy, get info() { return info; } };
})();
