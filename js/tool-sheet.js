/* =========================================================
   tool-sheet.js — 도구 화면 (스탯 찍기 · 강화 · 초기화). 수치와 규칙은 tools.js
   · 가방 장비 탭과 정원 물뿌리개가 같은 화면을 연다. 숙련도가 꺼져 있으면 열리지 않는다.
   ========================================================= */
(function () {
  'use strict';
  var T = window.ClawTools, dlg = null, cur = 'can', plus = [0, 0, 0], view = 'tool', prev = 0, busy = false;
  var ART = { pickaxe: 'pickaxe', cookware: 'pan' };   /* assets/tools/<이름>_1~5.webp — 두 레벨마다 한 외형 */
  var MAT = {
    coins: { name: '코인', img: 'assets/bag/money.webp', go: 'work' },
    gem: { name: '별빛 보석', img: 'assets/workshop/gem.webp', go: 'workshop' },
    ore: { name: '원석', img: 'assets/mine/tiles/t03.webp', go: 'mine' },
    rainbow: { name: '무지개 원석', img: 'assets/mine/tiles/t09.webp', go: 'mine' },
    wood: { name: '목재', img: 'assets/workshop/wood.webp', go: 'workshop' },
    parts: { name: '장식 부품', img: 'assets/workshop/parts.webp', go: 'workshop' }
  };

  function game() { return window.ClawTown.game; }
  function fmt(n) { return n.toLocaleString('ko-KR'); }
  function have(id) {
    var s = game().state || {}, st = (s.workshop && s.workshop.stock) || {}, m = s.mine || {};
    return { level: window.ClawMastery.level(T.TOOLS[id].field), coins: game().coins(), gem: st.gem || 0, ore: m.ore || 0, rainbow: m.rainbow || 0, wood: st.wood || 0, parts: st.parts || 0 };
  }
  function look(lv) { return Math.ceil(lv / 2) - 1; }
  function art(id, i, cls) {
    var src = id === 'can' ? window.GardenData.canByLevel(i * 2 + 1).img : 'assets/tools/' + ART[id] + '_' + (i + 1) + '.webp';
    return '<img class="' + cls + '" src="' + src + '" alt="">';
  }
  function title(id, lv) { return id === 'can' ? window.GardenData.canByLevel(lv).name : T.TOOLS[id].name; }
  function show(id, i, n) {
    var s = T.TOOLS[id].stats[i], v = T.statValue(id, i, n);
    return s.unit === '×' ? '×' + v : '+' + v + s.unit;
  }
  function total(a) { return a[0] + a[1] + a[2]; }
  function can(id) { return !T.blocked(id, T.get(id).lv, have(id)); }
  function points(id) { return T.left(id, T.get(id)); }

  function statRow(st, s, i) {
    var id = cur, now = st.set[i], p = plus[i], rest = T.left(id, st) - total(plus);
    var up = rest > 0 && now + p < s.cap, pips = '';
    for (var k = 0; k < s.cap; k++) pips += '<i class="' + (k < now ? 'is-on' : k < now + p ? 'is-new' : '') + '"></i>';
    return '<li><div><b>' + s.name + '</b> <span>' + show(id, i, now) + '</span>' + (p ? ' <em>→ ' + show(id, i, now + p) + '</em>' : '') +
      (s.soon ? '<small class="ts-soon">' + s.soon + '</small>' : '') +
      '<div class="ts-pips" style="--n:' + s.cap + '">' + pips + '</div></div>' +
      '<button type="button" data-minus="' + i + '" aria-label="' + s.name + ' 빼기"' + (p ? '' : ' disabled') + '>−</button>' +
      '<button type="button" data-plus="' + i + '" class="ts-add" aria-label="' + s.name + ' 올리기"' + (up ? '' : ' disabled') + '>+</button></li>';
  }
  function foot(st) {
    var id = cur, c = T.costOf(id, st.lv), h = have(id), why = T.blocked(id, st.lv, h);
    if (total(plus)) return '<button type="button" class="ts-main is-apply" data-act="apply">스탯 적용하기</button>';
    if (why === 'max') return '<button type="button" class="ts-main" disabled>최고 레벨</button>';
    var costs = ['coins'].concat(T.MATS).filter(function (k) { return c[k]; }).map(function (k) {
      var ok = h[k] >= c[k];
      return '<span class="ts-cost' + (ok ? '' : ' is-short') + '"><img src="' + MAT[k].img + '" alt="' + MAT[k].name + '">' + (ok ? '' : fmt(h[k]) + ' / ') + fmt(c[k]) + '</span>';
    }).join('');
    var btn = why === 'level' ? '<button type="button" class="ts-main" disabled>🔒 ' + { farm: '농사', mine: '광산', cook: '요리' }[T.TOOLS[id].field] + ' Lv.' + c.need + '</button>'
      : why ? '<button type="button" class="ts-main is-go" data-go="' + MAT[why].go + '">' + MAT[why].name + ' 모으러 가기</button>'
      : '<button type="button" class="ts-main" data-act="upgrade">강화하기</button>';
    return '<div class="ts-next"><div><b>다음 Lv.' + (st.lv + 1) + '</b><small>포인트 +1</small></div><div>' + costs + '</div></div>' + btn;
  }
  function toolHtml(st) {
    var id = cur, t = T.TOOLS[id], n = look(st.lv), rest = points(id) - total(plus), bar = '', looks = '';
    for (var k = 1; k <= T.MAX; k++) bar += '<i' + (k <= st.lv ? ' class="is-on"' : '') + '></i>';
    for (k = 0; k < 5; k++) looks += '<li class="' + (k === n ? 'is-now' : k > n ? 'is-later' : '') + '">' + art(id, k, 'ts-look') + '<small>Lv.' + (k * 2 + 1) + '</small></li>';
    return '<header><div class="ts-tabs">' + T.IDS.map(function (x) {
        return '<button type="button" data-tool="' + x + '" aria-pressed="' + (x === id) + '">' + T.TOOLS[x].name + '</button>';
      }).join('') + '</div><button type="button" class="ts-close" data-act="close" aria-label="닫기">✕</button></header>' +
      '<div class="ts-hero">' + art(id, n, 'ts-art') + '<div><small>' + title(id, st.lv) + '</small><h2>Lv.' + st.lv + '</h2><div class="ts-bar">' + bar + '</div><small>' + t.place + '</small></div></div>' +
      '<ol class="ts-looks">' + looks + '</ol>' +
      '<div class="ts-head"><h3>스탯</h3><span class="ts-left' + (rest ? ' is-on' : '') + '">남은 포인트 ' + rest + '</span>' +
        '<button type="button" data-act="ask"' + (total(st.set) ? '' : ' disabled') + '>초기화</button>' + '</div>' +
      '<ul class="ts-stats">' + t.stats.map(function (s, i) { return statRow(st, s, i); }).join('') + '</ul>' +
      '<footer>' + foot(st) + '</footer>';
  }
  function popHtml(st) {
    if (view === 'done') return '<div class="ts-pop"><h2>강화 완료</h2><div class="ts-round">' + art(cur, look(st.lv), 'ts-art') + '</div>' +
      '<p class="ts-lv">Lv.' + prev + ' → <b>Lv.' + st.lv + '</b></p><p class="ts-gain"><span>스탯 포인트</span><b>+1</b></p>' +
      '<button type="button" class="ts-main" data-act="back">스탯 찍기</button></div>';
    var dia = T.dia;   /* 서버가 알려 준 다이아. 모르면 null 이고 누를 수 없다 */
    return '<div class="ts-pop"><h2>' + T.TOOLS[cur].name + ' 스탯 초기화</h2><p>포인트 ' + total(st.set) + '개를 돌려받아요<br>레벨은 그대로예요</p>' +
      (st.free ? '<button type="button" class="ts-main" data-act="reset">무료로 초기화<small>첫 1번 무료</small></button>'
        : '<button type="button" class="ts-main" data-act="reset"' + (T.preview || dia >= T.RESET_DIA ? '' : ' disabled') + '>다이아 ' + T.RESET_DIA + '개로 초기화' + (dia == null ? '' : '<small>보유 ' + fmt(dia) + '개</small>') + '</button>') +
      '<button type="button" class="ts-text" data-act="back">닫기</button></div>';
  }
  function render(focus) {
    var st = T.get(cur);
    dlg.innerHTML = '<div class="ts-body"' + (view === 'tool' ? '' : ' inert') + '>' + toolHtml(st) + '</div>' + (view === 'tool' ? '' : '<div class="ts-cover">' + popHtml(st) + '</div>');
    var el = (focus && dlg.querySelector(focus + ':not(:disabled)')) || dlg.querySelector(view === 'tool' ? '[aria-pressed="true"]' : '.ts-pop .ts-main');
    if (el) el.focus({ preventScroll: true });
  }
  /* 서버 답을 기다리는 동안은 누를 수 없다 */
  function run(job, after) {
    busy = true; dlg.setAttribute('aria-busy', 'true');
    job.then(function (ok) {
      busy = false; dlg.removeAttribute('aria-busy');
      if (ok) after();
      else if (ok === null) game().toast('서버에 연결하지 못했어요 · 잠시 후 다시 해 주세요');
      if (!T.on) dlg.close(); else if (dlg.open) render();
    });
  }
  function pick(id) { cur = id; plus = [0, 0, 0]; view = 'tool'; }
  function click(e) {
    if (e.target === dlg) { dlg.close(); return; }
    var b = e.target.closest('button');
    if (!b || b.disabled || busy) return;
    var d = b.dataset, st = T.get(cur);
    if (d.tool) { pick(d.tool); render(); }
    else if (d.plus) { plus[d.plus]++; render('[data-plus="' + d.plus + '"]'); }
    else if (d.minus) { plus[d.minus]--; render('[data-minus="' + d.minus + '"]'); }
    else if (d.go) { dlg.close(); var bag = document.getElementById('bagSheet'); if (bag && bag.open) bag.close(); game().showScreen(d.go); }
    else if (d.act === 'close') dlg.close();
    else if (d.act === 'ask') { plus = [0, 0, 0]; view = 'reset'; render(); }
    else if (d.act === 'back') { view = 'tool'; render(); }
    else if (d.act === 'apply') run(T.apply(cur, st.set.map(function (n, i) { return n + plus[i]; })), function () { plus = [0, 0, 0]; });
    else if (d.act === 'upgrade') { prev = st.lv; run(T.upgrade(cur, have(cur)), function () { view = 'done'; }); }
    else if (d.act === 'reset') run(T.reset(cur), function () { view = 'tool'; });
  }
  function open(id, onClose) {
    if (!T || !T.on || !T.TOOLS[id]) return false;
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'toolSheet';
      dlg.setAttribute('aria-label', '내 도구');
      dlg.addEventListener('click', click);
      dlg.addEventListener('cancel', function (e) { if (view !== 'tool') { e.preventDefault(); view = 'tool'; render(); } });
      document.body.append(dlg);
    }
    pick(id);
    dlg.onclose = onClose || null;
    if (!dlg.open) dlg.showModal();
    render();
    return true;
  }
  /* 가방 장비 탭 카드 */
  function cards() {
    return T.IDS.map(function (id) {
      var lv = T.get(id).lv, p = points(id);
      return { id: id, name: T.TOOLS[id].name, lv: lv, html: art(id, look(lv), 'ts-card-art'), badge: can(id) ? '강화' : p ? '포인트 ' + p : '' };
    });
  }
  window.ToolSheet = { open: open, cards: cards };
})();
