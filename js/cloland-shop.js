/* 클로랜드 기념품점 시험판 화면 — 저장은 시험용 열쇠 하나만 쓰고 게임 저장·서버에는 닿지 않는다. */
(function () {
  'use strict';
  var C = window.ClolandShopConfig, K = window.ClolandShopCore, ART = window.ClolandShopArt;
  function $(id) { return document.getElementById(id); }
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  if (!window.ClolandGate.isOpen()) { location.replace('./'); return; }

  var en = read('clawtown_lang') === 'en', root = document.documentElement;
  root.lang = en ? 'en' : 'ko';
  function t(ko, e) { return en ? e : ko; }
  function nm(o) { return en ? o.en : o.ko; }
  function num(n) { return Math.round(n).toLocaleString('en-US'); }
  function clockText(ms) { var s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function dur(sec) { var m = Math.floor(sec / 60), r = sec % 60; return en ? m + 'm' + (r ? ' ' + r + 's' : '') : m + '분' + (r ? ' ' + r + '초' : ''); }

  /* ---------- 저장 ---------- */
  var s, saveBad = false, dirty = false;
  function load() { try { var o = K.upgrade(JSON.parse(read(C.saveKey))); return K.valid(o) ? o : null; } catch (e) { return null; } }
  function save() {
    try { localStorage.setItem(C.saveKey, JSON.stringify(s)); saveBad = false; dirty = false; } catch (e) { saveBad = true; }
    $('saveWarn').hidden = !saveBad;
    return !saveBad;
  }
  s = load() || K.create('early', Date.now() % 100000);
  /* 마을에서 들어오면 지금 진열대의 황수정 귀걸이 보너스를 그대로 쓴다 */
  try { var worn = sessionStorage.getItem('clawtown_cloland_test_bonus'); if (worn !== null) s.bonus = +worn || 0; } catch (e) {}

  /* 마을에서 받은 도감 — 없으면 시험용 8종을 모두 모은 것으로 본다. 인형 = [번호, 한글, 영문, 모았는지, 묶음, 그림] */
  var groups = [];
  try {
    var dex = JSON.parse(sessionStorage.getItem('clawtown_cloland_test_dolls'));
    if (dex && dex.list && dex.list.length) { groups = dex.groups; C.dolls = dex.list.concat(C.dolls.filter(function (d) { return !dex.list.some(function (x) { return x[0] === d[0]; }); }).map(function (d) { return [d[0], d[1], d[2], 0, -1, '']; })); }
  } catch (e) {}
  var mine = C.dolls.filter(function (d) { return d[3] !== 0; });

  /* ---------- 화면 상태 ---------- */
  var ui = { tab: 'show', furn: 'shelf', stand: 'shelf', slot: 0, product: 'postcard', n: 0, day: 0, speed: 1 };
  var TABS = [['store', '🏠', '매장', 'Store'], ['show', '🧺', '진열', 'Display'], ['craft', '🧵', '제작', 'Craft'], ['order', '🎫', '주문', 'Orders'], ['book', '📒', '장부', 'Ledger']];
  var toastTimer = 0;
  function toast(text) { var b = $('toast'); b.textContent = text; b.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { b.classList.remove('on'); }, 1900); }
  function dollOf(id) { return C.dolls.filter(function (d) { return d[0] === id; })[0]; }
  function itemName(key) { var p = K.productOf(key), d = dollOf(key.split(':')[1]); return nm(p) + (d ? ' · ' + dollName(d) : ''); }
  function dollName(d) { return (en ? d[2] : d[1]) || '???'; }
  function dollImg(id) { var d = dollOf(id); return (d && d[5]) || 'assets/dolls/' + id + '.png'; }
  /* 상품마다 마지막에 고른 인형을 기억한다 */
  function dollFor(product) { var id = (s.lastDoll || {})[product]; return mine.some(function (d) { return d[0] === id; }) ? id : (mine[0] || C.dolls[0])[0]; }
  function item(key) {
    var p = K.productOf(key), d = key.split(':')[1] || (p.doll && dollFor(p.id));
    return p.doll ? '<span class="item ' + p.doll + '"><img src="' + dollImg(d) + '" alt="" draggable="false"></span>' : '<span class="item">' + p.icon + '</span>';
  }
  function matIcon(m) { return m.img ? '<img src="' + m.img + '" alt="">' : '<span>' + m.icon + '</span>'; }
  function why(r) {
    switch (r.error) {
      case 'coins': return t('코인이 ' + num(r.need) + '개 모자라요', num(r.need) + ' more coins needed');
      case 'mats': return t('재료가 모자라요: ', 'Not enough: ') + Object.keys(r.lack).map(function (k) { return nm(C.mats[k]) + ' ' + r.lack[k]; }).join(', ');
      case 'full': return t('창고가 가득 찼어요', 'Storage is full');
      case 'busy': return t('지금 만드는 중이에요', 'Already crafting');
      case 'open': return t('영업이 끝나면 할 수 있어요', 'Available after closing');
      case 'none': return t('창고에 없어요. 제작해 주세요', 'None in storage. Craft more');
      case 'filled': return t('가득 찼어요', 'Already full');
      case 'held': return t('손님이 고른 상품이에요', 'Reserved by a guest');
      case 'empty': return t('진열대에 상품을 먼저 채워 주세요', 'Stock a display first');
      default: return t('지금은 할 수 없어요', 'Not available now');
    }
  }

  /* ---------- 매장 ---------- */
  var PLACE = { door: [130, 272, 110], clock: [212, 104, 46], shelf: [682, 276, 170], counter: [370, 400, 190], round: [945, 330, 150], glass: [1108, 330, 150], bench: [1262, 292, 150] };
  var PUT = {
    shelf: [0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (i) { return [43 + i % 3 * 42, 75 + Math.floor(i / 3) * 38, 33]; }),
    round: [[85, 24, 40], [44, 74, 38], [126, 74, 38]], glass: [[40, 62, 42], [85, 62, 42], [130, 62, 42]]
  };
  var SIZE = { door: [110, 176], clock: [60, 60], shelf: [170, 196], counter: [190, 96], round: [170, 134], glass: [170, 128], bench: [160, 112] };
  var world = $('world'), nodes = {}, guests = {}, clerk, mate, work;
  function u(n) { return 'calc(' + n + '*var(--u))'; }
  function buildWorld() {
    world.innerHTML = '<i class="wall-tint"></i><i class="floor-tint"></i>';
    Object.keys(PLACE).forEach(function (id) {
      var p = PLACE[id], b = document.createElement('button');
      b.type = 'button'; b.className = 'piece'; b.dataset.a = 'piece:' + id;
      b.style.cssText = 'left:' + u(p[0]) + ';top:' + u(p[1]) + ';width:' + u(p[2]) + ';z-index:' + (id === 'clock' ? 1 : p[1]);
      world.appendChild(b); nodes[id] = b;
    });
    clerk = document.createElement('div'); clerk.className = 'guest'; clerk.innerHTML = '<span style="background-image:url(assets/residents/residents-front.webp);background-position:0 ' + 100 / 17 + '%"></span>';
    clerk.style.transform = at(345, 380); clerk.style.zIndex = 399; world.appendChild(clerk);
    /* 단짝 계산원 — 없거나 그림을 못 읽으면 파코가 대신 선다. 보이는 모습만 다르고 능력은 같다 */
    var id = ''; try { id = sessionStorage.getItem('clawtown_cloland_test_mate') || ''; } catch (e) {}
    mate = null;
    if (/^\w+$/.test(id)) {
      mate = document.createElement('img'); mate.className = 'mate'; mate.alt = ''; mate.draggable = false; mate.hidden = true;
      mate.onload = function () { mate._ok = true; drawStaff(); }; mate.onerror = function () { mate._ok = false; drawStaff(); };
      mate.src = 'assets/dolls/' + id + '.png'; world.appendChild(mate);
    }
    work = document.createElement('div'); work.className = 'work'; work.hidden = true; work.style.cssText = 'left:' + u(PLACE.bench[0]) + ';top:' + u(172); world.appendChild(work);
  }
  function drawStaff() { var m = !!(mate && mate._ok); clerk.hidden = !s.hired || m; if (mate) mate.hidden = !s.hired || !m; }
  function hop() { if (!mate || mate.hidden) return; mate.classList.remove('hop'); void mate.offsetWidth; mate.classList.add('hop'); }
  function at(x, y) { return 'translate(' + u((x - 57.5).toFixed(1)) + ',' + u((y - 109).toFixed(1)) + ')'; }
  var drawn = {};
  function drawFurniture() {
    Object.keys(PLACE).forEach(function (id) {
      var open = K.hasFurn(s, id), slots = s.stands[id], sig = [open, s.skin[id], id === 'counter' ? 0 : JSON.stringify(slots && slots.map(function (a) { return a && a.n > a.held && a.key; }))].join('|');
      if (drawn[id] === sig) return; drawn[id] = sig;
      var html = ART.draw(id, s.skin[id]);
      if (open && slots) slots.forEach(function (a, i) {
        if (!a || a.n <= a.held) return; var q = PUT[id][i], z = SIZE[id], k = PLACE[id][2] / z[0];
        html += '<span class="put" style="left:' + q[0] / z[0] * 100 + '%;top:' + q[1] / z[1] * 100 + '%;--s:' + u(q[2] * k) + '">' + item(a.key) + '</span>';
      });
      if (id === 'glass') html += '<span class="front">' + ART.draw('glassFront', 0) + '</span>';
      if (!open) html += '<b class="lock">🔒 ' + t('명성 ', 'Fame ') + C.furniture[id].fame + '</b>';
      nodes[id].innerHTML = html; nodes[id].classList.toggle('shut', !open); nodes[id].setAttribute('aria-label', nm(C.furniture[id]));
    });
    [['wall', '.wall-tint', 2], ['floor', '.floor-tint', 4]].forEach(function (r) { world.querySelector(r[1]).style.background = s.skin[r[0]] ? ART.swatch(s.skin[r[0]])[r[2]] : 'none'; });
    drawStaff();
    work.hidden = !s.craft;
    if (s.craft) {
      if (work._k !== s.craft.key) { work._k = s.craft.key; work.innerHTML = item(s.craft.key) + '<div class="bar"><i></i></div>'; }
      var done = Math.min(100, 100 - s.craft.left / C.craft.sec / 10) + '%'; work.lastChild.firstChild.style.width = done;
      if ($('craftBar')) $('craftBar').style.width = done;
    }
  }
  function drawGuests() {
    var seen = {};
    s.guests.forEach(function (g) {
      seen[g.id] = 1; var n = guests[g.id];
      if (!n) { n = guests[g.id] = document.createElement('div'); n.className = 'guest'; n.innerHTML = '<span></span><b class="say" hidden></b><i class="bag" hidden>🛍️</i>'; n.dataset.a = 'pay'; world.appendChild(n); }
      var art = n.firstChild, moving = g.hold <= 0 && !g.still && !!g.path.length, frame = moving ? Math.floor((g.gone || 0) / 16) % 4 : 0, pos = frame * 100 / 3 + '% ' + g.who * 100 / 17 + '%';
      if (n._f !== g.face) { n._f = g.face; art.style.backgroundImage = 'url(assets/residents/residents-' + (g.face === 'side' ? 'v2' : g.face) + '.webp)'; }
      if (n._p !== pos) { n._p = pos; art.style.backgroundPosition = pos; }
      art.style.transform = g.face === 'side' && g.dir < 0 ? 'scaleX(-1)' : '';
      n.style.transform = at(g.x, g.y); n.style.zIndex = Math.round(g.y);
      n.classList.toggle('at-pay', !!g.atPay);
      var say = g.atPay ? 'pay' : g.look || '';
      if (n._s !== say) { n._s = say; var b = n.children[1]; b.hidden = !say; if (say === 'pay') b.textContent = t('계산해 주세요', 'Check out!'); else if (say) b.innerHTML = item(say); }
      n.children[2].hidden = !g.bag;
    });
    Object.keys(guests).forEach(function (id) { if (!seen[id]) { guests[id].remove(); delete guests[id]; } });
  }
  function text(el, v) { if (el.textContent !== v) el.textContent = v; }
  function lowSlots() {
    var out = [];
    K.STANDS.forEach(function (d) { if (K.hasFurn(s, d)) s.stands[d].forEach(function (a, i) { var n = a ? a.n - a.held : 0; if (n <= 1) out.push([d, i, n]); }); });
    return out.sort(function (a, b) { return a[2] - b[2]; });
  }
  function drawTop() {
    var f = K.fameOf(s.sat);
    text($('coins'), num(s.coins));
    var where = s.phase === 'prep' ? t('준비 중', 'Preparing') : s.phase === 'open' ? t('영업 중', 'Open') : t('마감 중', 'Closing');
    text($('status'), where + ' · ' + t('명성 ', 'Fame ') + f.level + (s.phase === 'prep' ? '' : ' · ' + t(s.day + '일째', 'Day ' + s.day)) + (ui.speed > 1 ? ' · ×' + ui.speed : ''));
    var w = f.need ? Math.floor(f.into / f.need * 100) : 100, bar = $('fame'); if (bar._w !== w) { bar._w = w; bar.firstElementChild.style.width = w + '%'; bar.setAttribute('aria-valuenow', w); }
    var o = $('openNow'); o.disabled = s.phase !== 'prep';
    text(o, s.phase === 'prep' ? t('영업 시작', 'Open shop') : s.phase === 'open' ? '⏱ ' + clockText(s.left) : t('마지막 손님 ' + s.guests.length + '명', s.guests.length + ' guests left'));
    var p = $('payNow'); p.hidden = !s.line.length; p.disabled = !K.ready(s); text(p, t('계산 ', 'Check out ') + s.line.length);
    var low = s.phase === 'open' ? lowSlots() : [], a = $('alert'), empty = low.filter(function (x) { return !x[2]; }).length; a.hidden = !low.length;
    text(a, empty ? t('빈칸 ' + empty, empty + ' empty') : t('곧 품절 ' + low.length, low.length + ' low'));
  }

  /* ---------- 관리 창 ---------- */
  function btn(a, label, cls, off) { return '<button type="button" class="' + (cls || 'go') + '" data-a="' + a + '"' + (off ? ' disabled' : '') + '>' + label + '</button>'; }
  function stepper(name, v, max) { return '<div class="step"><button type="button" data-a="' + name + ':-1" aria-label="' + t('줄이기', 'Less') + '"' + (v <= 1 ? ' disabled' : '') + '>−</button><b>' + v + '</b><button type="button" data-a="' + name + ':1" aria-label="' + t('늘리기', 'More') + '"' + (v >= max ? ' disabled' : '') + '>+</button></div>'; }
  function pct(v) { return (Math.round(v * 1000) / 10) + '%'; }
  function effect(id, lv) {
    var x = Object.assign({}, s, { furn: Object.assign({}, s.furn) }); x.furn[id] = lv;
    var cap = function () { return t('칸당 ', '') + K.slotCap(x, id) + t('개', ' per slot'); }, one = function (v) { return v.toFixed(1); };
    switch (id) {
      case 'door': return t('2분에 손님 평균 ', 'Guests per 2m: ~') + one(K.visitorMean(x)) + t('명', '');
      case 'clock': return t('최대 ', 'Up to ') + dur(K.hours(x).pop());
      case 'shelf': return cap() + t(' · 만족도 +', ' · joy +') + pct(K.lerp(0, C.shelfSatMax, lv));
      case 'round': return cap() + t(' · 하나 더 살 확률 ', ' · extra buy ') + pct(K.lerp(0, C.roundBonusMax, lv));
      case 'glass': return cap() + t(' · 만족도 +', ' · joy +') + pct(K.lerp(0, C.glassSatMax, lv));
      case 'bench': return t('한 번에 ' + K.batch(x) + '개 · 제작비 할인 ', K.batch(x) + ' at once · craft cost −') + pct(K.lerp(0, C.discountMax, lv));
      case 'counter': return t('알바 계산 ', 'Staff checkout ') + (K.staffMs(x) / 1000).toFixed(2) + t('초', 's');
      case 'floor': return t('손님 걸음 +', 'Walk speed +') + pct(K.lerp(C.walk.lv1, C.walk.lv50, lv) / C.walk.lv1 - 1);
      default: return t('모든 만족도 +', 'All joy +') + pct(K.lerp(0, C.wallSatMax, lv));
    }
  }
  /* 칸 수량·제작 개수처럼 몇 레벨마다 오르는 것은 다음 레벨을 따로 알려 준다 */
  function nextStep(id, lv) {
    var rows = id === 'bench' ? C.craft.batch : K.STANDS.indexOf(id) >= 0 ? C.slotCap : null, n = rows && rows.filter(function (r) { return r[0] > lv; })[0];
    return n ? '<p class="muted">Lv.' + n[0] + ': ' + (id === 'bench' ? t('한 번에 ' + n[1] + '개', n[1] + ' at once') : t('칸당 ' + n[1] + '개', n[1] + ' per slot')) + '</p>' : '';
  }
  function storeTab() {
    var id = ui.furn, f = C.furniture[id], open = K.hasFurn(s, id), lv = s.furn[id], cost = K.upgradeCost('furniture', lv), top = lv >= C.maxLevel;
    var html = '<div class="list" data-keep="f">' + Object.keys(C.furniture).map(function (k) {
      var ok = K.hasFurn(s, k);
      return '<button type="button" data-a="furn:' + k + '" aria-pressed="' + (k === id) + '"' + (ok ? '' : ' class="off"') + '>' + ART.draw(k, s.skin[k]) + '<span>' + nm(C.furniture[k]) + '<small>' + (ok ? 'Lv.' + s.furn[k] : '🔒 ' + t('명성 ', 'Fame ') + C.furniture[k].fame) + '</small></span></button>';
    }).join('') + '</div><div class="card" data-keep="fc"><h2>' + nm(f) + '<small>Lv.' + lv + '</small></h2>';
    if (!open) return html + '<p class="muted">' + t('명성 ' + f.fame + '이 되면 열려요', 'Opens at Fame ' + f.fame) + '</p></div>';
    html += '<p>' + effect(id, lv) + '</p>' + (top ? '' : '<p class="muted">→ ' + effect(id, lv + 1) + '</p>') + nextStep(id, lv);
    if (id === 'counter') html += '<p class="muted">' + t('알바 급여는 알바가 판 이익의 10%', 'Staff wage: 10% of the profit they make') + '</p>' + btn('hire', s.hired ? t('알바 쉬게 하기', 'Send staff home') : K.fame(s) < C.staff.fame ? '🔒 ' + t('알바 · 명성 ', 'Staff · Fame ') + C.staff.fame : t('알바 고용', 'Hire staff'), 'go alt', K.fame(s) < C.staff.fame);
    html += '<div class="swatches">' + [0, 1, 2, 3, 4, 5].map(function (n) { var ok = n <= K.skins(s, id), w = ART.swatch(n); return '<button type="button" data-a="skin:' + n + '" aria-pressed="' + (s.skin[id] === n) + '" aria-label="' + t('외형 ', 'Look ') + (n + 1) + '" style="background:linear-gradient(135deg,' + w[0] + ' 50%,' + w[2] + ' 50%)"' + (ok ? '' : ' disabled') + '>' + (ok ? '' : 'Lv.' + n * C.skinEvery) + '</button>'; }).join('') + '</div>';
    return html + '<div class="row end">' + btn('up', top ? t('최고 레벨', 'Max level') : t('강화 · ', 'Upgrade · ') + num(cost) + t('코인', ' coins'), 'go', top || s.coins < cost) + '</div></div>';
  }
  function showTab() {
    var d = ui.stand, open = K.hasFurn(s, d), a = s.stands[d][ui.slot], cap = K.slotCap(s, d), now = K.lastKey(s, d, ui.slot), free = function (x) { return x ? x.n - x.held : 0; };
    var html = '<div class="left"><div class="seg">' + K.STANDS.map(function (k) { return '<button type="button" data-a="stand:' + k + '" aria-pressed="' + (k === d) + '">' + { shelf: t('일반', 'Shelf'), round: t('중앙', 'Round'), glass: t('유리', 'Glass') }[k] + (K.hasFurn(s, k) ? '' : ' 🔒') + '</button>'; }).join('') + '</div>';
    if (!open) return html + '</div><div class="card"><h2>' + nm(C.furniture[d]) + '</h2><p class="muted">' + t('명성 ' + C.furniture[d].fame + '이 되면 열려요', 'Opens at Fame ' + C.furniture[d].fame) + '</p></div>';
    html += '<div class="cells">' + s.stands[d].map(function (x, i) { var k = K.lastKey(s, d, i), n = free(x); return '<button type="button" data-a="slot:' + i + '" aria-pressed="' + (i === ui.slot) + '" class="' + (k && n <= 1 ? 'low ' : '') + (k && !n ? 'gone' : '') + '" aria-label="' + (i + 1) + ' · ' + (k ? itemName(k) + ' ' + n + '/' + cap : t('빈칸', 'Empty')) + '">' + (k ? item(k) + '<sub>' + n + '/' + cap + '</sub>' : '+') + '</button>'; }).join('') + '</div></div>';
    /* 진열 중인 상품은 창고에 없어도 자리를 지켜, 연달아 누를 때 단추가 밀리지 않는다 */
    var seen = {}; Object.keys(s.stock).forEach(function (k) { seen[k] = 1; }); K.STANDS.forEach(function (q) { s.stands[q].forEach(function (x, i) { var k = K.lastKey(s, q, i); if (k) seen[k] = 1; }); });
    var keys = Object.keys(seen).sort(function (x, y) { return C.products.indexOf(K.productOf(x)) - C.products.indexOf(K.productOf(y)) || (x < y ? -1 : 1); }), can = K.refillAll(K.clone(s));
    html += '<div class="card show"><h2><span>' + (now ? itemName(now) : t('빈칸', 'Empty slot')) + '</span><small>' + free(a) + '/' + cap + '</small></h2><div class="row"><span class="muted">' + t('창고 ', 'Stored ') + K.stored(s) + '/' + C.warehouse + '</span>' + btn('take', t('빼기', 'Remove'), 'pull', !free(a)) + '</div>';
    html += keys.length ? '<div class="picks wrap" data-keep="p">' + keys.map(function (k) { var n = s.stock[k] || 0; return '<button type="button" data-a="key:' + k + '" aria-pressed="' + (k === now) + '"' + (n ? '' : ' class="off"') + ' aria-label="' + itemName(k) + ' ' + n + '">' + item(k) + '<sub>' + n + '</sub></button>'; }).join('') + '</div>' : '<p class="muted">' + t('창고가 비었어요. 제작 탭에서 만들어 주세요', 'Storage is empty. Make something in Craft') + '</p>';
    return html + '<div class="end">' + btn('fillAll', t('모두 채우기', 'Restock all') + (can ? ' +' + can : ''), 'go', !can) + '</div></div>';
  }
  function craftTab() {
    var id = ui.product, p = K.products[id], open = K.hasProduct(s, id), max = Math.max(1, K.craftMax(s, id)), n = Math.max(1, Math.min(ui.n || max, max)), lv = s.prod[id], cost = K.upgradeCost('product', lv), top = lv >= C.maxLevel;
    var shut = s.phase !== 'prep' && !C.craft.whileOpen;
    var html = '<div class="list" data-keep="c">' + C.products.map(function (x) {
      var ok = K.hasProduct(s, x.id); return '<button type="button" data-a="product:' + x.id + '" aria-pressed="' + (x.id === id) + '"' + (ok ? '' : ' class="off"') + '>' + item(K.keyOf(x.id, dollFor(x.id))) + '<span>' + nm(x) + '<small>' + (ok ? 'Lv.' + s.prod[x.id] + ' · ' + K.price(s, x.id) + t('코인', ' coins') : '🔒 ' + t('명성 ', 'Fame ') + x.fame) + '</small></span></button>';
    }).join('') + '</div><div class="card" data-keep="cc"><h2>' + nm(p) + '<small>' + t('창고 ', 'Stored ') + K.stored(s) + '/' + C.warehouse + '</small></h2>';
    if (!open) return html + '<p class="muted">' + t('명성 ' + p.fame + '이 되면 열려요', 'Opens at Fame ' + p.fame) + '</p></div>';
    if (p.doll && !mine.length) return html + '<p class="muted">' + t('뽑기에서 인형을 모으면 만들 수 있어요', 'Collect a plushie first to make this') + '</p></div>';
    if (p.doll) {
      var cur = dollFor(id), last = (s.recent || []).filter(function (k) { return k !== cur && mine.some(function (d) { return d[0] === k; }); }).slice(0, 5);
      html += '<button type="button" class="doll-now" data-a="dolls">' + item(K.keyOf(id, cur)) + '<span>' + dollName(dollOf(cur)) + '<b>' + t('인형 바꾸기', 'Change plushie') + '</b></span></button>';
      if (last.length) html += '<div class="picks last">' + last.map(function (k) { return '<button type="button" data-a="doll:' + k + '" aria-label="' + dollName(dollOf(k)) + '"><img src="' + dollImg(k) + '" alt="" draggable="false"></button>'; }).join('') + '</div>';
    }
    html += '<div class="mats">' + Object.keys(p.mats).map(function (k) { var need = p.mats[k] * n; return '<span class="' + (s.mats[k] < need ? 'bad' : '') + '" title="' + nm(C.mats[k]) + '">' + matIcon(C.mats[k]) + nm(C.mats[k]) + ' ' + need + '/' + num(s.mats[k]) + '</span>'; }).join('') + '<span>' + t('제작비 ', 'Cost ') + (Math.round(K.benchCost(s, id) * n * 100) / 100) + '</span><span>' + t('판매가 ', 'Price ') + K.price(s, id) + (top ? '' : ' → ' + K.price(s, id, lv + 1)) + '</span></div>';
    if (s.craft) html += '<p class="muted">' + t(itemName(s.craft.key) + ' ' + s.craft.n + '개 만드는 중', 'Making ' + s.craft.n + ' × ' + itemName(s.craft.key)) + '</p><button type="button" class="go tap" data-a="hurry"><i id="craftBar"></i><span>' + t('🔨 누르면 빨라져요', '🔨 Tap to speed up') + '</span></button>';
    else html += '<div class="row">' + stepper('n', n, max) + btn('craft:' + n, shut ? t('영업 뒤에', 'Closed only') : t('만들기', 'Craft'), 'go', shut) + '</div>';
    return html + '<div class="row end">' + btn('upProduct', top ? t('최고 레벨', 'Max level') : t('강화 · ', 'Upgrade · ') + num(cost) + t('코인', ' coins'), 'go alt', top || s.coins < cost) + '</div></div>';
  }
  function report(r, w) {
    var cell = function (l, v) { return '<div><small>' + l + '</small><b>' + v + '</b></div>'; };
    var list = Object.keys(r.byItem).sort(function (a, b) { return r.byItem[b] - r.byItem[a]; }), out = Object.keys(r.soldOut);
    return '<div class="stats">' + cell(t('방문', 'Visits'), r.visits) + cell(t('구매 손님', 'Buyers'), r.buyers) + cell(t('판매', 'Sold'), r.sold) + cell(t('직접 매출', 'Your sales'), num(r.direct)) + cell(t('알바 매출', 'Staff sales'), num(r.staff)) + cell(t('급여', 'Wage'), num(w)) +
      cell(t('받은 코인', 'Received'), num(r.direct + r.staff - w)) + cell(t('만족도', 'Joy'), '+' + num(r.sat)) + cell(t('못 산 상품', 'Missed'), r.missed) + '</div>' +
      (list.length ? '<p class="muted">' + t('많이 팔린 상품', 'Best sellers') + '</p><div class="sold">' + list.slice(0, 5).map(function (k) { return '<span>' + item(k) + itemName(k) + ' ' + r.byItem[k] + '</span>'; }).join('') + '</div>' : '') +
      (out.length ? '<p class="muted">' + t('품절된 상품: ', 'Sold out: ') + out.map(itemName).join(', ') + '</p>' : '');
  }
  function bookTab() {
    var rows = (s.today ? [null] : []).concat(s.history); ui.day = Math.min(ui.day, Math.max(0, rows.length - 1));
    if (!rows.length) return '<div class="card"><h2>' + t('장부', 'Ledger') + '</h2><p class="muted">' + t('첫 영업을 마치면 기록이 생겨요', 'Records appear after your first day') + '</p></div>';
    var r = rows[ui.day] || s.today, live = !rows[ui.day];
    return '<div class="list" data-keep="b" style="flex-basis:28%">' + rows.map(function (x, i) { return '<button type="button" data-a="day:' + i + '" aria-pressed="' + (i === ui.day) + '"><span>' + (x ? t(x.day + '일째', 'Day ' + x.day) : t('오늘', 'Today')) + '<small>' + num(x ? x.net : s.today.direct + s.today.staff) + '</small></span></button>'; }).join('') + '</div><div class="card" data-keep="bc">' + report(r, live ? K.wage(s) : r.wage) + (live ? '' : '<p class="muted">' + t('쓴 제작비 ', 'Crafting cost ') + num(r.cost) + '</p>') + '</div>';
  }
  var VIEW = { store: storeTab, show: showTab, craft: craftTab, book: bookTab, order: function () { return '<div class="card"><h2>' + t('주문', 'Orders') + '</h2><p class="muted">' + t('준비 중이에요', 'Coming soon') + '</p></div>'; } };
  var lastHtml = '', pressing = false;
  function drawPanel(force) {
    if (pressing && !force) return;
    var html = VIEW[ui.tab](); if (html === lastHtml) return;
    var p = $('panel'), keep = {}, focus = p.contains(document.activeElement) && document.activeElement.dataset.a;
    p.querySelectorAll('[data-keep]').forEach(function (e) { keep[e.dataset.keep] = [e.scrollTop, e.scrollLeft]; });
    p.innerHTML = lastHtml = html;
    p.querySelectorAll('[data-keep]').forEach(function (e) { var k = keep[e.dataset.keep]; if (k) { e.scrollTop = k[0]; e.scrollLeft = k[1]; } });
    if (focus) Array.prototype.some.call(p.querySelectorAll('[data-a]'), function (e) { if (e.dataset.a === focus) { e.focus({ preventScroll: true }); return true; } });
  }
  function drawTabs() { $('tabs').innerHTML = TABS.map(function (x) { return '<button type="button" role="tab" data-a="tab:' + x[0] + '" aria-selected="' + (x[0] === ui.tab) + '"><i>' + x[1] + '</i>' + t(x[2], x[3]) + '</button>'; }).join(''); }
  function drawAll(force) { drawTop(); drawFurniture(); drawGuests(); drawPanel(force); }

  /* ---------- 창 ---------- */
  var box = $('box'), pickSec = 120;
  function openBox(html, cls) { box.className = cls || ''; box.innerHTML = html; if (!box.open) box.showModal(); }
  function askOpen() {
    var hs = K.hours(s); if (hs.indexOf(pickSec) < 0) pickSec = hs[hs.length - 1];
    var r = K.visitorRange(s, pickSec);
    openBox('<h2>' + t('영업 시간', 'Opening hours') + '</h2><div class="seg">' + hs.map(function (h) { return '<button type="button" data-a="sec:' + h + '" aria-pressed="' + (h === pickSec) + '">' + dur(h) + '</button>'; }).join('') + '</div><p>' + t('예상 손님 ', 'Expected guests: ') + r[0] + '~' + r[1] + t('명', '') + '<br>' + t('진열한 상품 ', 'On display: ') + K.shown(s) + '/' + K.capacity(s) + '</p><div class="row">' + btn('close', t('닫기', 'Close'), 'go alt') + btn('start', t('영업 시작', 'Open shop')) + '</div>');
  }
  function menuBox() {
    openBox('<h2>' + t('시험 메뉴', 'Test menu') + '</h2><div class="col"><p class="muted">' + t('실제 게임의 코인과 재료는 바뀌지 않아요.', 'Your real game coins and materials never change.') + '</p>' +
      btn('gift', t('시험 재료 100개씩 · 코인 1,000 받기', 'Get 100 of each material · 1,000 coins'), 'go alt') +
      btn('speed', t('빠르기 ×', 'Speed ×') + ui.speed, 'go alt') +
      btn('bonus', t('황수정 귀걸이 +', 'Citrine Earrings +') + (s.bonus || 0) + '%', 'go alt') +
      btn('night', root.dataset.theme === 'dark' ? t('낮으로', 'Day view') : t('밤으로', 'Night view'), 'go alt') +
      '<label>' + t('손님 번호 (같은 번호면 같은 손님)', 'Guest seed (same seed, same guests)') + '<input id="seed" inputmode="numeric" maxlength="9" value="' + s.seed + '"></label><div class="row">' + btn('new:early', t('처음부터', 'New start')) + btn('new:late', t('만렙으로', 'Max level')) + '</div>' + btn('close', t('닫기', 'Close'), 'go alt') + '</div>');
  }
  function resetBox(kind, seed) { openBox('<h2>' + t('다시 시작할까요?', 'Start over?') + '</h2><p>' + t('지금 시험판 기록이 지워져요.', 'This test progress will be erased.') + '</p><div class="row">' + btn('close', t('그만두기', 'Cancel'), 'go alt') + btn('reset:' + kind + ':' + seed, t('다시 시작', 'Start over')) + '</div>'); }
  function doneBox(r) { openBox('<h2>' + t(r.day + '일째 마감', 'Day ' + r.day + ' closed') + '</h2>' + report(r, r.wage) + '<div class="row" style="margin-top:10px">' + btn('close', t('확인', 'OK')) + '</div>'); }

  /* 인형 고르기 — pk: 보는 묶음(fav·all·묶음 번호) · 찾는 말 · 지금 살펴보는 인형 */
  var pk = { tab: 'all', q: '', id: '' };
  function fav(id) { return (s.favs || []).indexOf(id) >= 0; }
  function squash(x) { return String(x).toLowerCase().replace(/\s/g, ''); }
  function dollList() {
    var q = squash(pk.q);
    return C.dolls.filter(function (d) {
      return (pk.tab === 'all' || (pk.tab === 'fav' ? fav(d[0]) : d[4] === +pk.tab)) && (!q || (d[3] !== 0 && squash(d[1] + ' ' + d[2]).indexOf(q) >= 0));
    }).sort(function (a, b) { return (b[3] !== 0) - (a[3] !== 0); });
  }
  function dollGrid() {
    var q = squash(pk.q), id = ui.product, list = dollList();
    if (!list.length) return '<p class="muted">' + (pk.tab === 'fav' && !q ? t('인형을 고르고 ☆를 누르면 여기에 모여요', 'Pick a plushie and tap ☆ to keep it here') : t('찾는 인형이 없어요', 'No plushies found')) + '</p>';
    return list.map(function (d) {
      var own = d[3] !== 0, n = s.stock[K.keyOf(id, d[0])] || 0;
      return '<button type="button" data-a="peek:' + d[0] + '" aria-pressed="' + (d[0] === pk.id) + '"' + (own ? '' : ' disabled') + ' aria-label="' + (own ? dollName(d) + (n ? ' · ' + t('창고 ', 'Stored ') + n : '') : t('아직 못 모은 인형', 'Not collected yet')) + '"><img src="' + dollImg(d[0]) + '" alt="" loading="lazy" draggable="false"><span>' + (own ? dollName(d) : '???') + '</span>' + (n ? '<sub>' + n + '</sub>' : '') + (own && fav(d[0]) ? '<i>★</i>' : '') + '</button>';
    }).join('');
  }
  function dollFoot() {
    /* 고른 인형이 지금 목록에 없으면 확정하지 못하게 한다 — 찾는 말을 지우면 돌아온다 */
    if (!dollList().some(function (d) { return d[0] === pk.id; })) return '<p class="muted">' + t('목록에서 인형을 골라 주세요', 'Pick a plushie from the list') + '</p>';
    var on = fav(pk.id), n = s.stock[K.keyOf(ui.product, pk.id)] || 0;
    return item(K.keyOf(ui.product, pk.id)) + '<div><b>' + dollName(dollOf(pk.id)) + '</b><small>' + t('창고 ', 'Stored ') + n + '</small></div><button type="button" class="star" data-a="fav" aria-pressed="' + on + '" aria-label="' + t('즐겨찾기', 'Favorite') + '">' + (on ? '★' : '☆') + '</button>' + btn('doll:' + pk.id, t('이 인형으로', 'Use this'));
  }
  function dollBox() {
    openBox('<header><h2>' + t('인형 고르기', 'Choose a plushie') + '</h2><button type="button" class="shut" data-a="close" aria-label="' + t('닫기', 'Close') + '">✕</button></header>' +
      '<div class="find"><button type="button" data-a="group:all">' + t('전체', 'All') + '</button><button type="button" data-a="group:fav">★ ' + t('즐겨찾기', 'Saved') + '</button>' +
      (groups.length ? '<select id="dollGroup" aria-label="' + t('테마별', 'By theme') + '"><option value="">' + t('테마별', 'Theme') + '</option>' + groups.map(function (g, i) { return C.dolls.some(function (d) { return d[4] === i; }) ? '<option value="' + i + '">' + (en ? g[1] : g[0]) + '</option>' : ''; }).join('') + '</select>' : '') +
      '</div><input id="dollFind" type="search" autocomplete="off" maxlength="20" placeholder="' + t('이름으로 찾기', 'Search by name') + '" aria-label="' + t('이름으로 찾기', 'Search by name') + '"><div id="dollGrid" class="dolls"></div><footer id="dollFoot"></footer>', 'pick');
    $('dollFind').value = pk.q; $('dollFind').addEventListener('input', function () { pk.q = this.value; $('dollGrid').scrollTop = 0; drawDolls(); });
    if ($('dollGroup')) $('dollGroup').addEventListener('change', function () { pk.tab = this.value || 'all'; $('dollGrid').scrollTop = 0; drawDolls(); });
    drawDolls();
    var on = $('dollGrid').querySelector('[aria-pressed=true]'); if (on) { on.scrollIntoView({ block: 'center' }); on.focus({ preventScroll: true }); }
  }
  function drawDolls() {
    var g = $('dollGrid'); if (!g) return;
    var top = g.scrollTop; g.innerHTML = dollGrid(); g.scrollTop = top; $('dollFoot').innerHTML = dollFoot();
    box.querySelectorAll('[data-a^=group]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.a === 'group:' + pk.tab); });
    if ($('dollGroup')) { var v = /^\d+$/.test(pk.tab) ? pk.tab : ''; $('dollGroup').value = v; $('dollGroup').classList.toggle('on', !!v); }
  }

  /* ---------- 누르기 ---------- */
  function done(r, ok) { if (r.ok) { if (ok) toast(ok); } else toast(why(r)); return r.ok; }
  function filled() { if (s.today) s.today.fills++; }
  function paid(r) { if (r.ok) toast('+' + num(r.coins) + t('코인', ' coins') + (r.fame ? ' · ' + t('명성 ' + r.fame + ' 달성!', 'Fame ' + r.fame + '!') : '')); }
  function look(x) { var v = $('view'); v.scrollTo({ left: x * world.offsetWidth / 1350 - v.clientWidth / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  var ACT = {
    tab: function (k) { ui.tab = k; drawTabs(); if (k === 'craft') look(PLACE.bench[0]); },
    /* 제작대 두드리기 — 매장의 제작대를 눌러도, 제작 탭 단추를 눌러도 같다 */
    hurry: function () {
      if (!K.hurry(s).ok) return;
      nodes.bench.classList.remove('hit'); void nodes.bench.offsetWidth; nodes.bench.classList.add('hit');
    },
    piece: function (id) {
      if (id === 'counter' && s.line.length) return ACT.pay();
      if (id === 'bench' && s.craft) return ACT.hurry();
      if (K.STANDS.indexOf(id) >= 0) { ACT.stand(id); ui.tab = 'show'; } else if (id === 'bench') ui.tab = 'craft'; else { ui.tab = 'store'; ui.furn = id; }
      drawTabs();
    },
    pay: function () { var g = K.ready(s); if (g) paid(K.pay(s, 'direct', g.id)); },
    furn: function (k) { ui.furn = k; if (PLACE[k]) look(PLACE[k][0]); },
    up: function () { done(K.upgradeFurniture(s, ui.furn), t('강화했어요', 'Upgraded')); },
    skin: function (n) { done(K.setSkin(s, ui.furn, +n)); },
    hire: function () { done(K.hire(s, !s.hired), s.hired ? t('알바가 쉬러 갔어요', 'Staff went home') : t('알바가 왔어요', 'Staff is here')); },
    stand: function (k) { if (ui.stand !== k) { ui.stand = k; ui.slot = 0; } look(PLACE[k][0]); },
    slot: function (i) { ui.slot = +i; var k = K.lastKey(s, ui.stand, ui.slot), a = s.stands[ui.stand][ui.slot]; if (K.refill(s, ui.stand, ui.slot)) filled(); else if (k && !(s.stock[k] > 0) && (!a || a.n - a.held < K.slotCap(s, ui.stand))) toast(why({ error: 'none' })); },
    key: function (k, d) {
      var was = s.stands[ui.stand][ui.slot]; if (!done(K.put(s, ui.stand, ui.slot, d ? k + ':' + d : k))) return;
      filled(); if (was) return;
      /* 빈칸을 채웠으면 다음 빈칸으로 넘어간다 */
      var a = s.stands[ui.stand], n = a.length; for (var j = 1; j < n; j++) if (!a[(ui.slot + j) % n]) { ui.slot = (ui.slot + j) % n; return; }
    },
    fillAll: function () { var n = K.refillAll(s); if (n) { filled(); toast(t(n + '개 채웠어요', n + ' restocked')); } },
    take: function () { var r = K.takeBack(s, ui.stand, ui.slot); done(r, r.ok && t(r.n + '개를 창고로 옮겼어요', r.n + ' returned')); },
    product: function (k) { ui.product = k; ui.n = 0; },
    dolls: function () { pk.id = dollFor(ui.product); pk.q = ''; pk.tab = 'all'; dollBox(); },
    group: function (k) { pk.tab = k; $('dollGrid').scrollTop = 0; drawDolls(); },
    peek: function (k) { pk.id = k; drawDolls(); var b = box.querySelector('[data-a="peek:' + k + '"]'); if (b) b.focus({ preventScroll: true }); },
    fav: function () { s.favs = fav(pk.id) ? s.favs.filter(function (k) { return k !== pk.id; }) : [pk.id].concat(s.favs || []); drawDolls(); (box.querySelector('.star') || box.querySelector('[data-a="group:fav"]')).focus(); },
    doll: function (k) {
      var was = dollFor(ui.product); (s.lastDoll = s.lastDoll || {})[ui.product] = k;
      s.recent = [k, was].concat(s.recent || []).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 6); if (box.open) box.close();
    },
    n: function (d) { var m = Math.max(1, K.craftMax(s, ui.product)); ui.n = Math.max(1, Math.min(m, (ui.n || m) + +d)); },
    craft: function (n) { done(K.craft(s, ui.product, K.products[ui.product].doll ? dollFor(ui.product) : null, +n)); },
    upProduct: function () { done(K.upgradeProduct(s, ui.product), t('강화했어요', 'Upgraded')); },
    day: function (i) { ui.day = +i; },
    sec: function (n) { pickSec = +n; askOpen(); },
    start: function () { var r = K.openShop(s, pickSec); box.close(); if (done(r, t('어서 오세요!', 'Welcome!'))) { ui.day = 0; look(195); } },
    close: function () { box.close(); },
    gift: function () { Object.keys(s.mats).forEach(function (k) { s.mats[k] += 100; }); s.coins += 1000; box.close(); toast(t('시험 재료를 받았어요', 'Test materials added')); },
    speed: function () { ui.speed = { 1: 2, 2: 4, 4: 1 }[ui.speed]; menuBox(); },
    bonus: function () { s.bonus = s.bonus >= 30 ? 0 : s.bonus >= 15 ? 30 : 15; try { sessionStorage.setItem('clawtown_cloland_test_bonus', s.bonus); } catch (e) {} drawAll(true); save(); menuBox(); },
    night: function () { theme(root.dataset.theme === 'dark' ? 'light' : 'dark'); menuBox(); },
    'new': function (kind) { resetBox(kind, parseInt($('seed').value, 10) >>> 0); },
    reset: function (kind, seed) { var had = s; s = K.create(kind, +seed); s.bonus = had.bonus; ['favs', 'lastDoll', 'recent'].forEach(function (k) { if (had[k]) s[k] = had[k]; }); ui.day = 0; ui.slot = 0; ui.n = 0; box.close(); toast(t('새로 시작했어요', 'Started over')); }
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    var a = b.dataset.a.split(':'); pressing = false;
    ACT[a[0]](a[1], a[2]); save(); drawAll(true);
  });
  document.addEventListener('pointerdown', function () { pressing = true; }, true);
  ['pointerup', 'pointercancel'].forEach(function (n) { document.addEventListener(n, function () { setTimeout(function () { pressing = false; }, 60); }, true); });
  $('openNow').addEventListener('click', askOpen);
  $('payNow').dataset.a = 'pay';
  $('menu').addEventListener('click', menuBox);
  $('alert').addEventListener('click', function () { var l = lowSlots()[0]; if (!l) return; ui.tab = 'show'; ACT.stand(l[0]); ui.slot = l[1]; drawTabs(); drawAll(true); });
  $('back').addEventListener('click', function () { save(); if (history.length > 1 && document.referrer.indexOf(location.origin) === 0) history.back(); else location.href = './'; });
  $('saveWarn').querySelector('button').addEventListener('click', function () { if (save()) toast(t('저장했어요', 'Saved')); });

  /* ---------- 시간 — 화면이 가려지면 멈추고, 돌아오면 그 자리에서 이어진다 ---------- */
  var lastAt = null, sinceSave = 0, sincePanel = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { lastAt = null; return; }
    var ms = lastAt == null ? 0 : Math.min(250, now - lastAt); lastAt = now;
    if (s.phase === 'prep' && !s.craft) return;
    K.step(s, ms * ui.speed).forEach(function (e) {
      if (e.type === 'paid' && e.by === 'staff') hop();
      if (e.type === 'crafted') toast(t(itemName(e.key) + ' ' + e.n + '개 완성', e.n + ' × ' + itemName(e.key) + ' ready'));
      else if (e.type === 'paid' && e.fame) toast(t('명성 ' + e.fame + ' 달성!', 'Fame ' + e.fame + '!'));
      else if (e.type === 'closing') toast(t('영업이 끝났어요. 남은 손님을 계산해 주세요', 'Closing time. Serve the last guests'));
      else if (e.type === 'settled') { save(); doneBox(e.row); }
      if (e.type !== 'paid') dirty = true;
    });
    drawTop(); drawFurniture(); drawGuests();
    sinceSave += ms; sincePanel += ms;
    if (sincePanel > 200) { sincePanel = 0; drawPanel(); }
    if (dirty || sinceSave > 1000) { sinceSave = 0; save(); }
  }
  document.addEventListener('visibilitychange', function () { lastAt = null; if (document.hidden) save(); });
  window.addEventListener('pagehide', save);

  /* 낮·밤은 들어올 때 마을과 맞추고, 시험 메뉴에서 바꿔 볼 수 있다 */
  function theme(v) {
    try { if (v) sessionStorage.setItem('clawtown_cloland_test_theme', v); else v = sessionStorage.getItem('clawtown_cloland_test_theme'); } catch (e) {}
    root.dataset.theme = v === 'dark' ? 'dark' : 'light';
  }
  function fit() { var v = $('view'); root.style.setProperty('--u', v.clientHeight / 440 + 'px'); }
  $('name').textContent = t('기념품점', 'Gift shop'); document.title = t('기념품점 시험판 · 클로 타운', 'Gift shop test · Claw Town');
  $('fame').setAttribute('aria-label', t('다음 명성까지', 'To next fame')); $('back').setAttribute('aria-label', t('마을로', 'Back to town')); $('menu').setAttribute('aria-label', t('시험 메뉴', 'Test menu'));
  $('view').setAttribute('aria-label', t('매장, 좌우로 밀어 보기', 'Shop floor, swipe sideways'));
  $('saveWarn').firstChild.textContent = t('저장하지 못했어요', 'Could not save'); $('saveWarn').lastChild.textContent = t('다시 저장', 'Retry');
  theme(); $('shop').hidden = false; fit(); new ResizeObserver(fit).observe($('view'));
  buildWorld(); drawTabs(); drawAll(true); save(); requestAnimationFrame(frame);
  window.ClolandShopTest = { state: function () { return s; }, set: function (n) { s = n; drawn = {}; drawAll(true); }, ui: ui };
})();
