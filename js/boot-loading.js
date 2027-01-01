/* 첫 로딩 화면 — 글자 로고와 인형.
   <body> 맨 앞에서 바로 실행된다. 게임 시작은 뒤에서 그대로 진행되고, 이 화면은 위에 덮였다가 걷힌다.
   · 로고: 종이 오려 붙인 '클로 타운'(한글 4글자)·'Claw Town'(영문 8글자)을 글자마다 투명 WebP 로 잘라
     원래 자리·기울기·간격 그대로 겹쳐 두고, 왼쪽부터 차례로 뿅뽕뵹뾰로롱 튀어 오르게 한다(동작 줄이기면 바로 표시).
     글자를 못 읽으면 원래 글씨 제목으로 대신한다.
   · 인형: 이 기기에 저장된 '나의 단짝'(claw_town_orig_v1:myroom → partner)이 있으면 그 인형을 먼저 띄운다.
     없거나 게스트·첫 방문·저장값이 깨졌으면 DOLL_POOL 에서 들어올 때마다 무작위로 한 마리 고른다.
     그림을 못 읽으면 조용히 풀의 다른 인형으로 바꾸고, 모두 실패하면 그림만 숨기고 화면은 그대로 진행한다.
   · 최소 1.3초(동작 줄이기 0.5초), 최대 4.2초. 최대 시간이 되면 전환 효과 없이 바로 걷는다.
   · 로그인 복원은 게임이 보낸 요청의 Promise 를 같이 기다릴 뿐, 새 요청을 만들지 않는다.
   · 초대 링크(?room=)·계정 삭제(?account=delete)는 바로 들어간다. ?loading=off 는 확인용.
   · PR #49 의 로딩(body.to-boot)이 있으면 겹치지 않게 물러난다. */
(function (root, doc) {
  'use strict';
  var MIN_MS = 1300, CALM_MIN_MS = 500, MAX_MS = 4200, FADE_MS = 160;
  var STORE_NS = 'claw_town_orig_v1:';         /* js/storage.js 와 같은 저장소 이름 */
  var DOLL_DIR = 'assets/dolls/';
  /* 게스트·첫 방문 랜덤 풀 — 상시 기계에 있는 인형 중 귀여운 10종.
     전부 320×320 투명 PNG 이고, 미출시·기념·시즌 한정 인형은 넣지 않는다. */
  var DOLL_POOL = [
    'mist_chinchilla', 'ragdoll', 'capybara_yuzu', 'redpanda', 'baby_seal',
    'bichon', 'quokka', 'strawberry_cat', 'cloud_sheep', 'melon_frog'
  ];
  var TIPS = [
    ['인형 뽑기 기계는 시간이 지나면 새 인형으로 채워져요.', 'Claw machines refill with new plushies over time.'],
    ['소원의 분수는 하루에 한 번 빌 수 있어요.', 'You can make one wish a day at the fountain.'],
    ['식당 알바는 손이 빠를수록 코인이 더 많이 쌓여요.', 'The faster you work at the diner, the more coins you earn.']
  ];
  var TEXT = {
    ko: { label: '불러오는 중', status: '마을 문을 여는 중…' },
    en: { label: 'Loading', status: 'Opening the town gate…' }
  };
  /* 글자 로고 — assets/ui/boot-logo/*.webp (원본 2172×724 투명 PNG 에서 글자별로 잘라 900px 기준으로 줄임).
     glyphs: [파일, width, height, left%, top%, width%, height%] — % 는 로고 최종 테두리(한글 1799×584 · 영문 2108×437) 기준.
     한글은 떨어진 획(ㅋ·ㅡ·ㄹ 등)을 한 음절로 묶어 4장, 영문은 알파벳 8장. */
  var LOGO_DIR = 'assets/ui/boot-logo/', LOGO_V = '?v=BootLogo1';
  var LOGO = {
    ko: {
      name: '클로 타운', aspect: '1799 / 584', step: '90ms',
      glyphs: [
        ['ko-1.webp', 235, 296, -0.2223, -0.6849, 26.1256, 101.3699],   /* 클 */
        ['ko-2.webp', 211, 208, 24.6804, 15.7534, 23.4019, 71.0616],    /* 로 */
        ['ko-3.webp', 227, 222, 50.6392, 10.9589, 25.1807, 76.0274],    /* 타 */
        ['ko-4.webp', 216, 263, 76.2646, 3.4247, 23.9578, 90.0685]      /* 운 */
      ]
    },
    en: {
      name: 'Claw Town', aspect: '2108 / 437', step: '60ms',
      glyphs: [
        ['en-1.webp', 145, 188, -0.1898, 0.2288, 16.129, 100.6865],     /* C */
        ['en-2.webp', 52, 183, 15.5123, 0.6865, 5.74, 97.9405],         /* l */
        ['en-3.webp', 114, 131, 21.1575, 28.3753, 12.666, 70.0229],     /* a */
        ['en-4.webp', 149, 134, 31.3093, 24.2563, 16.556, 71.8535],     /* w */
        ['en-5.webp', 132, 188, 50.0474, -0.9153, 14.6584, 100.9153],   /* T */
        ['en-6.webp', 116, 128, 60.3416, 27.9176, 12.8558, 68.4211],    /* o */
        ['en-7.webp', 145, 131, 71.8691, 24.4851, 16.0816, 70.4805],    /* w */
        ['en-8.webp', 120, 134, 86.8596, 25.1716, 13.3302, 72.0824]     /* n */
      ]
    }
  };
  /* 글자 로고 HTML — 글자마다 제자리에 겹쳐 두고 CSS 가 차례로 튀어 오르게 한다 */
  function logoHtml(lang) {
    var L = LOGO[lang], s = '<div class="bl-logo" role="img" aria-label="' + L.name + '" data-logo-lang="' + lang + '" style="aspect-ratio:' + L.aspect + ';--bl-step:' + L.step + '">';
    for (var i = 0; i < L.glyphs.length; i++) {
      var g = L.glyphs[i];
      s += '<img class="bl-letter" src="' + LOGO_DIR + g[0] + LOGO_V + '" width="' + g[1] + '" height="' + g[2] + '" alt="" draggable="false"' +
        ' style="left:' + g[3] + '%;top:' + g[4] + '%;width:' + g[5] + '%;height:' + g[6] + '%;--bl-i:' + i + '">';
    }
    return s + '<span class="bl-logo-text" aria-hidden="true">' + L.name + '</span></div>';
  }
  var started = Date.now(), active = false, sealed = false, total = 0, finished = 0, shown = 0;
  var el = null, fill = null, bar = null, pct = null, limit = 0;
  root.ClawLoading = { active: function () { return active; }, pool: DOLL_POOL.slice() };

  var query;
  try { query = new URLSearchParams(root.location.search); } catch (e) { query = null; }
  if (query && (query.get('room') || query.get('account') === 'delete' || query.get('loading') === 'off')) return;
  if (!doc.body || doc.body.classList.contains('to-boot')) return;

  /* 이 기기에 저장된 '나의 단짝' 인형 id. 저장값이 없거나 깨졌거나 인형 id 모양이 아니면 '' */
  function savedPartner() {
    try {
      var raw = root.localStorage.getItem(STORE_NS + 'myroom');
      if (!raw) return '';
      var room = JSON.parse(raw);
      var id = room && room.partner;
      if (typeof id !== 'string') return '';
      id = id.trim();
      return /^[a-z0-9_]{1,40}$/.test(id) ? id : '';
    } catch (e) { return ''; }
  }
  /* 아직 안 해 본 풀 인형 중 하나. except 에는 이미 시도한 id 가 true 로 들어 있다 */
  function randomPoolId(except) {
    var left = [];
    for (var i = 0; i < DOLL_POOL.length; i++) if (!except || !except[DOLL_POOL[i]]) left.push(DOLL_POOL[i]);
    return left.length ? left[Math.floor(Math.random() * left.length)] : '';
  }
  /* DOM 에 넣기 전에 인형을 바로 정한다(깜빡임 없음). 단짝이 있으면 단짝, 없으면 랜덤 풀 */
  function pickDoll() {
    var partner = savedPartner();
    if (partner) return { id: partner, source: 'partner' };
    return { id: randomPoolId(null), source: 'random' };
  }

  function calm() { try { return !!root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function swallow(e) { e.preventDefault(); e.stopImmediatePropagation(); }

  function paint(value) {
    shown = Math.max(shown, Math.round(value));   /* 뒤로 가지 않는다 */
    if (fill) fill.style.width = shown + '%';
    if (bar) bar.setAttribute('aria-valuenow', String(shown));
    if (pct) pct.textContent = shown + '%';
  }
  /* 가림막과 입력 차단을 푼다. 여러 번 불려도 처음 한 번만 */
  function finish(now) {
    if (!active) return;
    active = false;
    clearTimeout(limit);
    root.removeEventListener('keydown', swallow, true);
    if (el) {
      paint(100);
      if (now || Date.now() - started + FADE_MS > MAX_MS) el.remove();
      else { el.classList.add('is-leaving'); setTimeout(function () { el.remove(); }, FADE_MS); }
    }
    doc.dispatchEvent(new Event('claw:loading-done'));
  }
  function step() {
    finished++;
    if (!active) return;
    paint(finished / total * 100);
    if (sealed && finished >= total) finish(false);
  }
  function wait(p) { total++; Promise.resolve(p).then(step, step); }

  active = true;
  limit = setTimeout(function () { finish(true); }, MAX_MS);
  try {
    var lang = 'ko';
    try { if (root.localStorage.getItem('clawtown_lang') === 'en') lang = 'en'; } catch (e) {}
    var t = TEXT[lang], tip = TIPS[Math.floor(Math.random() * TIPS.length)][lang === 'en' ? 1 : 0];
    var doll = pickDoll();
    el = doc.createElement('div');
    el.id = 'bootLoading'; el.className = 'boot-loading'; el.lang = lang;
    el.setAttribute('data-i18n-skip', '');
    el.innerHTML =
      logoHtml(lang) +
      '<div class="bl-stage" aria-hidden="true">' +
        '<img class="bl-doll" src="' + DOLL_DIR + doll.id + '.png" alt="" width="320" height="320" data-doll-id="' + doll.id + '" data-doll-source="' + doll.source + '"></div>' +
      '<p class="bl-tip">' + tip + '</p>' +
      '<div class="bl-meter"><div class="bl-bar" role="progressbar" aria-label="' + t.label + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>' +
        '<p class="bl-status"><span>' + t.status + '</span><b>0%</b></p></div>';
    doc.body.appendChild(el);
    fill = el.querySelector('.bl-bar i'); bar = el.querySelector('.bl-bar'); pct = el.querySelector('.bl-status b');
    /* 글자 그림을 하나라도 못 읽으면 로고 자리에 원래 글씨 제목을 대신 보여 준다 */
    var logo = el.querySelector('.bl-logo'), letters = logo.querySelectorAll('.bl-letter');
    function logoFail() { logo.classList.add('is-fallback'); }
    for (var li = 0; li < letters.length; li++) {
      letters[li].addEventListener('error', logoFail);
      if (letters[li].complete && !letters[li].naturalWidth) logoFail();
    }
    root.addEventListener('keydown', swallow, true);

    var img = el.querySelector('.bl-doll');   /* 첫 img 는 글자 로고라 인형을 클래스로 찾는다 */
    wait(new Promise(function (ok) {
      var tried = {}, settled = false;
      tried[doll.id] = true;
      function done() { if (settled) return; settled = true; ok(); }
      /* 그림을 읽었으면 끝. 못 읽었으면(없는 인형 id·파일 오류) 아직 안 해 본 풀 인형으로 바꿔 다시 시도한다 */
      function settle() {
        if (settled) return;
        if (!active || img.naturalWidth) return done();
        img.onload = img.onerror = null;
        var next = randomPoolId(tried);
        if (!next) { img.style.visibility = 'hidden'; return done(); }   /* 전부 실패 — 그림만 숨기고 진행 */
        tried[next] = true;
        img.setAttribute('data-doll-id', next);
        img.setAttribute('data-doll-source', 'fallback');
        img.onload = settle; img.onerror = settle;
        img.src = DOLL_DIR + next + '.png';
      }
      img.onload = settle; img.onerror = settle;
      if (img.complete) settle();
    }));
    wait(doc.fonts && doc.fonts.ready);
    wait(new Promise(function (ok) { setTimeout(ok, calm() ? CALM_MIN_MS : MIN_MS); }));
    /* 게임 시작(document 의 DOMContentLoaded)에서 복원 요청이 나간다. window 는 그 바로 다음, 응답이 오기 전에 불려서
       refresh() 가 진행 중인 Promise 를 그대로 준다. 이미 걷힌 뒤라면 부르지 않는다(새 요청이 되기 때문) */
    wait(new Promise(function (ok) {
      function ready() {
        sealed = true;
        if (!active) return ok();
        var cloud = root.ClawCloud, p = null;
        try { if (cloud && cloud.isLoggedIn && cloud.isLoggedIn()) p = cloud.refresh(); } catch (e) {}
        Promise.resolve(p).then(ok, ok);
      }
      root.addEventListener('DOMContentLoaded', ready, { once: true });
    }));
  } catch (e) { finish(true); }
})(window, document);
