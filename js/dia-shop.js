/* =========================================================
   dia-shop.js — 다이아 상점 (상점 → 다이아)
   · 값 차감·한도·지급은 서버만 한다. 이 파일의 품목표는 보여 주는 용도이고 서버 표와 같아야 한다.
   · OPEN 이 false 면 탭이 보이지 않고 서버도 부르지 않는다. 미리보기는 주소에 ?dia=1 (저장·지급 없음)
   · 스탯 초기화(다이아 50)는 도구 화면에서만 판다.
   ========================================================= */
(function () {
  'use strict';
  var OPEN = false;   /* 서버 적용이 끝나면 true */
  var ITEMS = [
    { id: 'mine_ticket', name: '광산 입장권', img: 'assets/ui/tickets/mine.png', price: 40, limit: 2, period: 'day' },
    { id: 'gem', name: '별빛 보석', img: 'assets/workshop/gem.webp', price: 25, limit: 3, period: 'day' },
    { id: 'rainbow', name: '무지개 원석', img: 'assets/mine/tiles/t09.webp', price: 15, limit: 5, period: 'day' },
    { id: 'awaken', name: '각성 티켓', img: 'assets/ui/tickets/awaken.png', price: 200, limit: 1, period: 'week' }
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
  /* '' = 살 수 있음 */
  function blocked(it) { return !info ? 'load' : !left(it) ? 'limit' : info.dia < it.price ? 'dia' : ''; }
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
    if (id !== who) { who = id; info = null; refs = {}; lastTry = 0; }
    if (info && readDay !== kstDay()) { info = null; lastTry = 0; }
  }
  function load(force) {
    if (preview || !who || loading || (!force && Date.now() - lastTry < GAP_MS)) return;
    loading = true; lastTry = Date.now();
    call('get_dia_shop').then(function (d) { take(d); loading = false; paint(); });
  }
  /* 세이브를 먼저 올리고 → 서버가 빼고 지급하고 → 서버 상태를 다시 받는다.
     답을 못 받으면 같은 번호로 다시 보내서 다이아를 두 번 빼지 않는다. true 성공 · false 거절 · null 연결 실패 */
  function buy(id) {
    var it = item(id);
    if (!it || busy || blocked(it)) return Promise.resolve(false);
    if (preview) { info.dia -= it.price; info.used[id] = (info.used[id] || 0) + 1; paint(); return Promise.resolve(true); }
    var ref = refs[id] || (refs[id] = 'dshop_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10));
    var me = who;
    busy = true;
    return cloud().pushSave().then(function (s) {
      return s && s.ok ? call('buy_dia_item', { p_item: id, p_price: it.price, p_ref: ref }) : null;
    }).then(function (d) {
      if (!d || who !== me) return null;
      delete refs[id];
      take(d);
      if (d.ok !== true) return false;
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
      '<div class="shop-grid dia-grid">' + ITEMS.map(function (it) {
        var out = info && !left(it);
        return '<button type="button" class="shop-tile' + (out ? ' sold-out' : '') + '" data-dia="' + it.id + '"' + (info && !out ? '' : ' disabled') + '>' +
          '<img src="' + it.img + '" alt=""><b>' + it.name + '</b>' + price(it.price) + '<small>' + (out ? '품절' : info ? per(it) : ' ') + '</small></button>';
      }).join('') + '</div></div>';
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
    d.innerHTML = '<img src="' + it.img + '" alt=""><h2>' + it.name + '</h2><p>' + price(it.price) + '</p>' +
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
  window.ClawDiaShop = { ITEMS: ITEMS, OPEN: OPEN, preview: preview, visible: visible, render: render, open: open, buy: buy, get info() { return info; } };
})();
