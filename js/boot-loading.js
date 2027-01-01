/* 첫 로딩 화면 — 친칠라와 집게.
   <body> 맨 앞에서 바로 실행된다. 게임 시작은 뒤에서 그대로 진행되고, 이 화면은 위에 덮였다가 걷힌다.
   · 최소 1.3초(동작 줄이기는 0.5초), 최대 4.2초. 최대 시간이 되면 전환 효과 없이 바로 걷는다.
   · 로그인 복원은 게임이 보낸 요청의 Promise 를 같이 기다릴 뿐, 새 요청을 만들지 않는다.
   · 초대 링크(?room=)·계정 삭제(?account=delete)는 바로 들어간다. ?loading=off 는 확인용.
   · PR #49 의 로딩(body.to-boot)이 있으면 겹치지 않게 물러난다. */
(function (root, doc) {
  'use strict';
  var MIN_MS = 1300, CALM_MIN_MS = 500, MAX_MS = 4200, FADE_MS = 160;
  var TIPS = [
    ['인형 뽑기 기계는 시간이 지나면 새 인형으로 채워져요.', 'Claw machines refill with new plushies over time.'],
    ['소원의 분수는 하루에 한 번 빌 수 있어요.', 'You can make one wish a day at the fountain.'],
    ['식당 알바는 손이 빠를수록 코인이 더 많이 쌓여요.', 'The faster you work at the diner, the more coins you earn.']
  ];
  var TEXT = {
    ko: { name: '클로 타운', label: '불러오는 중', status: '마을 문을 여는 중…' },
    en: { name: 'Claw Town', label: 'Loading', status: 'Opening the town gate…' }
  };
  var started = Date.now(), active = false, sealed = false, total = 0, finished = 0, shown = 0;
  var el = null, fill = null, bar = null, pct = null, limit = 0;
  root.ClawLoading = { active: function () { return active; } };

  var query;
  try { query = new URLSearchParams(root.location.search); } catch (e) { query = null; }
  if (query && (query.get('room') || query.get('account') === 'delete' || query.get('loading') === 'off')) return;
  if (!doc.body || doc.body.classList.contains('to-boot')) return;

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
    el = doc.createElement('div');
    el.id = 'bootLoading'; el.className = 'boot-loading'; el.lang = lang;
    el.setAttribute('data-i18n-skip', '');
    el.innerHTML =
      '<p class="bl-logo" aria-hidden="true">' + t.name + '</p>' +
      '<div class="bl-stage" aria-hidden="true">' +
        '<svg class="bl-claw" viewBox="0 0 100 160" fill="none" stroke="#bf7b46" stroke-linecap="round" stroke-width="8">' +
          '<path d="M50 0V86"/><path d="M42 88Q0 116 34 148"/><path d="M58 88Q100 116 66 148"/><circle cx="50" cy="86" r="15" fill="#ffd67d"/></svg>' +
        '<img class="bl-doll" src="assets/dolls/mist_chinchilla.png" alt="" width="320" height="320"></div>' +
      '<p class="bl-tip">' + tip + '</p>' +
      '<div class="bl-meter"><div class="bl-bar" role="progressbar" aria-label="' + t.label + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>' +
        '<p class="bl-status"><span>' + t.status + '</span><b>0%</b></p></div>';
    doc.body.appendChild(el);
    fill = el.querySelector('.bl-bar i'); bar = el.querySelector('.bl-bar'); pct = el.querySelector('.bl-status b');
    root.addEventListener('keydown', swallow, true);

    var img = el.querySelector('img');
    wait(new Promise(function (ok) {
      if (img.complete && img.naturalWidth) return ok();
      img.onload = ok;
      img.onerror = function () { img.style.visibility = 'hidden'; ok(); };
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
