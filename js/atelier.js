/* =========================================================
   atelier.js — 🌸 햇살갈피의 작은 작업실
   · 파코의 공방 천장 전등(ws-lamp)으로 들어오는 구경용 공간
   · 원화(864×1536)의 피니 (174,683) · 빈 의자 (432,690) · 지피 (688,681)
     세 곳을 누르면 한·영 대사 15쌍이 순환한다.
   · 규칙: 대상별 첫 줄(1번) 고정 → 이후 2~4번을 섞어 한 바퀴(직전 줄 연속 금지)
           바로 앞 대사가 짝 조건이면 대상 전환 시 짝 대사 1회 후 일반 순환
           한 번에 한 줄 · 저장·보상·재화 변화 없음
   ========================================================= */
(function () {
  'use strict';

  var IMG_W = 864, IMG_H = 1536;
  var TARGETS = [
    { id: 'pini', cx: 174, cy: 683, w: 220, h: 320, img: 'assets/workshop/atelier_pini.webp',
      name: '피니', aria: '피니와 이야기하기' },
    { id: 'chair', cx: 432, cy: 690, w: 240, h: 320, img: 'assets/workshop/atelier_chair.webp',
      name: '빈 의자', aria: '빈 의자와 이야기하기' },
    { id: 'gipi', cx: 688, cy: 681, w: 230, h: 330, img: 'assets/workshop/atelier_gipi.webp',
      name: '지피', aria: '지피와 이야기하기' }
  ];
  var T = {};
  TARGETS.forEach(function (t) { T[t.id] = t; });

  var LINES = {
    pini: [
      { n: 1, ko: '쉿, 지피가 잠깐 눈 붙이는 중이에요.' },
      { n: 2, ko: '지금 이 방에서 안 자는 건 저뿐이에요.' },
      { n: 3, ko: '지피가 고른 노랑만 열두 가지예요.' },
      { n: 4, ko: '수첩에 발도장 찍은 범인이 둘이나 돼요.' }
    ],
    gipi: [
      { n: 1, ko: '안 잤어! 눈 감고 색깔 고르고 있었어.' },
      { n: 2, ko: '내 커피에 있던 얼음… 누가 다 먹었어?' },
      { n: 3, ko: '연필 좀 잡아 줄래? 날개에 쥐 났어.' },
      { n: 4, ko: '꿈에서 딱 맞는 색을 봤는데… 아, 꿈이래.' }
    ],
    chair: [
      { n: 1, ko: '사장님이 ‘ㄱㄱ’라고 하셨어. 이제 시작이야!' },
      { n: 2, ko: '케이크 위 딸기는 사장님 몫이야.' },
      { n: 3, ko: '아이스티에 맺힌 물방울이 또르르 굴러간다.' },
      { n: 4, ko: '의자가 아직 따뜻해. 방금까지 여기 있었나 봐.' }
    ]
  };
  /* 순서가 있는 짝 대사 — 앞 대사 번호가 맞을 때 대상 전환 1회만 */
  var PAIRS = [
    { after: 'pini:3', to: 'gipi', ko: '다 달라! 이건 버터고, 이건 버터 끝부분이야.' },
    { after: 'gipi:2', to: 'pini', ko: '얼음이 녹을 만큼 색을 오래 골랐거든요.' },
    { after: 'chair:2', to: 'gipi', ko: '난 딸기가 몇 개인지 세어만 봤어. 진짜로.' }
  ];

  var stage = null, bubble = null, portrait = null, nameEl = null, lineEl = null, tailEl = null, backEl = null;
  var state = fresh();
  var shown = null;   /* { id, ko } — 언어가 바뀌면 같은 줄을 다시 번역해 보여 준다 */

  function tr(s) { return (window.I18n && window.I18n.t) ? window.I18n.t(s) : s; }

  function fresh() {
    var s = { last: null, targets: {} };
    TARGETS.forEach(function (t) {
      s.targets[t.id] = { first: true, bag: [], last: null };
    });
    return s;
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var x = a[i]; a[i] = a[j]; a[j] = x;
    }
    return a;
  }

  /* 대상별 한 줄 뽑기 — 첫 줄 고정, 이후 2~4번을 섞어 한 바퀴 */
  function draw(id) {
    var q = state.targets[id];
    if (q.first) {
      q.first = false;
      q.last = 1;
      return 1;
    }
    if (!q.bag.length) {
      var rest = [];
      LINES[id].forEach(function (l) { if (l.n !== 1) rest.push(l.n); });
      for (var tries = 0; tries < 24; tries++) {
        shuffle(rest);
        if (rest[0] !== q.last) break;
      }
      /* 무작위로 같은 줄이 맨 앞에 남으면 자리를 맞바꿔 연속을 막는다 */
      if (rest.length > 1 && rest[0] === q.last) {
        var tmp = rest[0]; rest[0] = rest[1]; rest[1] = tmp;
      }
      q.bag = rest;
    }
    var n = q.bag.shift();
    q.last = n;
    return n;
  }

  function lineOf(id, n) {
    var list = LINES[id];
    for (var i = 0; i < list.length; i++) if (list[i].n === n) return list[i];
    return list[0];
  }

  function pairFor(last, targetId) {
    for (var i = 0; i < PAIRS.length; i++) {
      if (PAIRS[i].after === last && PAIRS[i].to === targetId) return PAIRS[i];
    }
    return null;
  }

  function tap(id) {
    if (!T[id] || !bubble) return;
    var pair = state.last ? pairFor(state.last, id) : null;
    var ko;
    if (pair) {
      ko = pair.ko;
      state.last = 'pair:' + pair.after + '>' + id;
    } else {
      var n = draw(id);
      ko = lineOf(id, n).ko;
      state.last = id + ':' + n;
    }
    show(id, ko);
  }

  function show(id, ko) {
    var t = T[id];
    shown = { id: id, ko: ko };
    bubble.dataset.atk = id;
    portrait.src = t.img;
    portrait.alt = '';
    nameEl.textContent = tr(t.name);
    lineEl.textContent = tr(ko);
    bubble.hidden = false;
    bubble.classList.remove('show');
    void bubble.offsetWidth;
    bubble.classList.add('show');
    placeBubble(id);
  }

  function layout() {
    if (!stage) return;
    var w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    var s = Math.max(w / IMG_W, h / IMG_H);
    var dw = IMG_W * s;
    var ox = (w - dw) / 2;   /* 배경 center top/cover */
    var oy = 0;
    TARGETS.forEach(function (t) {
      var b = stage.querySelector('[data-atk="' + t.id + '"]');
      if (!b) return;
      b.style.left = (ox + (t.cx - t.w / 2) * s) + 'px';
      b.style.top = (oy + (t.cy - t.h / 2) * s) + 'px';
      b.style.width = (t.w * s) + 'px';
      b.style.height = (t.h * s) + 'px';
    });
    stage.__map = { s: s, ox: ox, oy: oy, w: w, h: h };
    if (bubble && !bubble.hidden && bubble.dataset.atk) placeBubble(bubble.dataset.atk);
  }

  function placeBubble(id) {
    var t = T[id], m = stage && stage.__map;
    if (!t || !m || !bubble || bubble.hidden) return;
    var cx = m.ox + t.cx * m.s;
    var targetTop = m.oy + (t.cy - t.h / 2) * m.s;
    var bw = bubble.offsetWidth, bh = bubble.offsetHeight;
    var left = Math.min(Math.max(8, cx - bw / 2), Math.max(8, m.w - bw - 8));
    var top = Math.max(8, targetTop - bh - 14);
    bubble.style.left = left + 'px';
    bubble.style.top = top + 'px';
    if (tailEl) tailEl.style.left = Math.min(Math.max(18, cx - left), Math.max(18, bw - 18)) + 'px';
  }

  function enter() {
    state = fresh();
    shown = null;
    if (bubble) {
      bubble.hidden = true;
      bubble.classList.remove('show');
      delete bubble.dataset.atk;
    }
    layout();
    requestAnimationFrame(layout);
    setTimeout(layout, 80);
  }

  function relabel() {
    if (backEl) backEl.textContent = tr('← 공방');
    TARGETS.forEach(function (t) {
      var b = stage && stage.querySelector('[data-atk="' + t.id + '"]');
      if (b) b.setAttribute('aria-label', tr(t.aria));
    });
    if (shown && bubble && !bubble.hidden) {
      nameEl.textContent = tr(T[shown.id].name);
      lineEl.textContent = tr(shown.ko);
      placeBubble(shown.id);
    }
  }

  function build() {
    stage = document.getElementById('atelierStage');
    if (!stage || stage.dataset.ready === '1') return;
    stage.dataset.ready = '1';
    var html = '<button type="button" class="atk-back" data-go="workshop"></button>';
    TARGETS.forEach(function (t) {
      html += '<button type="button" class="atk-target" data-atk="' + t.id + '" aria-label=""></button>';
    });
    html += '<div class="atk-bubble" role="status" aria-live="polite" hidden>' +
      '<img class="atk-portrait" alt="" draggable="false">' +
      '<div class="atk-copy"><b class="atk-name"></b><p class="atk-line"></p></div>' +
      '<span class="atk-tail" aria-hidden="true"></span></div>';
    stage.innerHTML = html;
    backEl = stage.querySelector('.atk-back');
    bubble = stage.querySelector('.atk-bubble');
    portrait = stage.querySelector('.atk-portrait');
    nameEl = stage.querySelector('.atk-name');
    lineEl = stage.querySelector('.atk-line');
    tailEl = stage.querySelector('.atk-tail');
    backEl.textContent = tr('← 공방');
    stage.querySelectorAll('.atk-target').forEach(function (b) {
      var id = b.dataset.atk;
      b.setAttribute('aria-label', tr(T[id].aria));
      b.addEventListener('click', function () { tap(id); });
    });
    if (window.ResizeObserver) {
      try { new ResizeObserver(function () { layout(); }).observe(stage); } catch (e) {}
    }
    window.addEventListener('resize', layout);
  }

  document.addEventListener('claw:screen', function (e) {
    if (e.detail && e.detail.name === 'atelier') {
      build();
      relabel();
      enter();
    }
  });
  if (window.I18n && window.I18n.onChange) {
    window.I18n.onChange(function () { build(); relabel(); });
  }

  function init() { build(); layout(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.Atelier = { layout: layout, targets: TARGETS, lines: LINES, pairs: PAIRS, reset: enter };
})();
