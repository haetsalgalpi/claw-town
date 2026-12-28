/* =========================================================
   title-onboarding.js — 클로 타운 부팅 개편 (feat/title-onboarding-v1)
   ---------------------------------------------------------
   흐름: 로딩(#screen-loading) → 타이틀(#screen-title: Google[플래그 OFF] · 게스트 · 기존 계정 로그인 · 최초 동의)
         → 시작 → 마이룸 → [신규 유저] 성 관리인 임명장 봉투 → 종이(지피 letter.webp) + 시장 도장 '톡'
         → 마이룸 밖으로 나가면 리나 첫 인사 → 기존 리나 튜토리얼(ResidentTour) 연결
   ---------------------------------------------------------
   · 기존 계정(튜토리얼 완료·복귀 투어·플레이 기록 있음)은 임명장 오프닝을 다시 보지 않는다.
   · 상태 저장: ClawTown.storage 의 `openingV1:<accountId|guest>` (서버 state.game 화이트리스트와 무관한 기기 기록).
   · 동의 기록: `onboardingConsentV1` — v(스키마) · 개인정보처리방침 버전 · 이용약관 버전(초안 슬롯) ·
     ageOk(만 14세 이상 boolean) · checkedAt(ISO) · checkedYear(확인 연도 정수).
     **출생연도는 만 14세 판정에만 쓰고 저장하지 않는다**(구버전 기록의 birthYear 는 읽을 때 지운다).
     만 14세 미만(ageOk:false, checkedYear=올해)은 게스트만 — 가입(signup)·Google OAuth 를 isAgeBlocked() 로 막는다.
     지난해 ageOk:false 기록은 needsAgeRecheck() 로 구분해 틀린 '만 14세 미만' 안내 대신
     올해 재확인 안내 + 동의·연령 확인 시트를 다시 띄운다(openAgeRecheck).
     hasConsentRecord() 는 v·privacy·terms 버전까지 비교해 문서가 바뀌면 재동의를 띄운다.
     PR #38(개인정보처리방침 미확정 6곳)은 임의 확정하지 않고 링크·체크 UI 슬롯만 둔다.
   · Google OAuth 클라이언트 ID 는 아직 미발급(2026-12-30 예정) → GOOGLE_AUTH_ENABLED = false.
   · LORE_V0_1.md §8 비공개 설정은 쓰지 않는다(임명장 문구는 평범·유쾌한 공문 톤).
   ========================================================= */
(function(){
  'use strict';

  var Store = window.ClawTown.storage;
  var MIN_LOADING_MS = 1300;      /* 로딩 연출 최소 표시(지피 제안 1.25초 + 여유) */
  var HARD_TIMEOUT_MS = 4200;     /* 세션이 느려도 여기서는 타이틀로 넘어간다 */
  var RESTORE_WAIT_MS = 2600;     /* 세션 복원 응답을 기다리는 상한(넘으면 이 기기 세이브로 계속) */
  var GREET_DELAY_MS = 420;       /* 화면 전환 뒤 리나가 말을 거는 여유 */
  var GOOGLE_AUTH_ENABLED = false;/* Google OAuth 클라이언트 발급 전까지 OFF — 버튼은 준비 중 안내 */
  var CONSENT_KEY = 'onboardingConsentV1';
  var OPENING_PREFIX = 'openingV1:';
  var CONSENT_VERSION = 2;                   /* v1(출생연도 저장) 기록은 재동의 — 버전 비교 대상 */
  var PRIVACY_VERSION = 'claw-privacy-v1';   /* js/cloud.js PRIVACY_VERSION 과 같은 값 */
  /* [시은 님 확인 후 확정 필요] 이용약관 문서가 아직 없음 — 준비 중 슬롯만 기록한다.
     문서를 확정하면 새 버전 문자열로 올리고, hasConsentRecord() 가 전원 재동의를 띄우게 한다. */
  var TERMS_VERSION = 'terms-draft-v1';
  var MSG_UNDER14 = '만 14세 미만은 계정을 만들 수 없어요. 게스트로 플레이해 주세요.';
  var MSG_AGE_RECHECK = '올해 연령 확인이 다시 필요해요. 생년월일 확인 화면을 열어 드릴게요.';
  var INSIDE_MYROOM = { 'myroom':1, 'myroom-interior':1, 'myroom-fx':1, 'myroom-plush':1, 'myroom-visit':1 };

  /* 로딩 중 보여 주는 짧은 일상 팁(스포 없음) */
  var LOAD_TIPS = [
    '인형 뽑기 기계는 시간이 지나면 새 인형으로 채워져요.',
    '소원의 분수는 하루에 한 번 빌 수 있어요.',
    '마이룸에 가구를 놓으면 매일 작은 선물을 만들어 줘요.',
    '새싹 광산은 입장권 5장으로 시작할 수 있어요.',
    '식당 알바는 손이 빠를수록 코인이 더 많이 쌓여요.',
    '친구 방에 하트를 누르면 둘 다 기뻐해요.',
    '인형 도감을 채우면 레벨 보상이 차곡차곡 쌓여요.'
  ];
  /* 타이틀 화면에서 미리 받아 두는 그림 — 진행률 바가 실제 로딩 결과를 반영한다 */
  var LOAD_IMAGES = [
    'assets/ui/title-town.webp',
    'assets/ui/opening-letter.webp',   /* 임명장 편지지(PR #48 715f63f letter.webp, TitleOnboardV5) — 봉투 열 때 로딩 멈춤 없게 미리 받는다 */
    'assets/dolls/mist_chinchilla.png',
    'assets/rina/guide.webp'
  ];

  var I18n = window.I18n;
  function tr(text){ return I18n ? I18n.t(text) : text; }

  function $(id){ return document.getElementById(id); }
  function currentScreen(){
    var el = document.querySelector('#app > .screen.active');
    return el ? el.id.replace(/^screen-/, '') : '';
  }
  function account(){
    return (window.ClawCloud && window.ClawCloud.account) || null;
  }

  function handlesBoot(){
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
    if (q) {
      /* 디버그·기존 스크립트용 끄기 스위치 */
      if (q.get('to') === 'off' || q.get('onboarding') === 'off') return false;
      /* 초대 링크(?room=) 방문과 웹 계정 삭제(?account=delete)는 기존 직행 흐름을 그대로 쓴다 */
      if (q.get('room') || q.get('account') === 'delete') return false;
    }
    if (!window.ClawCloud) return false;
    return true;
  }

  /* =========================================================
     1) 로딩 화면 — 실측 진행률 + 친칠라·집게 1.25초 연출 + 타임아웃 안전장치
     ========================================================= */
  var bootStarted = false, titleShown = false, lastPct = -1;

  function setLoadProgress(pct){
    pct = Math.max(0, Math.min(100, Math.round(pct)));
    if (pct < lastPct) pct = lastPct;   /* 뒤로 가지 않는 진행률 */
    lastPct = pct;
    var fill = $('toLoadFill'), bar = $('toLoadBar'), txt = $('toLoadPct');
    if (fill) fill.style.width = pct + '%';
    if (bar) bar.setAttribute('aria-valuenow', String(pct));
    if (txt) txt.textContent = pct + '%';
  }

  function delay(ms){
    return new Promise(function(resolve){ setTimeout(resolve, ms); });
  }
  function preloadImage(src){
    return new Promise(function(resolve){
      var done = false, img = new Image();
      function fin(){ if (done) return; done = true; resolve(); }
      img.onload = function(){
        if (img.decode) img.decode().then(fin, fin); else fin();
      };
      img.onerror = fin;
      img.src = src;
      setTimeout(fin, 2500);
    });
  }
  function restoreTask(){
    return new Promise(function(resolve){
      /* cloud.js 의 DOMContentLoaded init(bootSync)이 시작된 뒤에 refresh()를 불러
         이미 진행 중인 세션 복원 Promise 를 그대로 기다린다. */
      setTimeout(function(){
        var cloud = window.ClawCloud;
        if (!cloud || !cloud.isLoggedIn || !cloud.isLoggedIn()) return resolve();
        var settled = false, p = null;
        function fin(){ if (!settled) { settled = true; resolve(); } }
        try { p = cloud.refresh(); } catch (e) { p = null; }
        if (p && typeof p.then === 'function') p.then(fin, fin); else fin();
        setTimeout(fin, RESTORE_WAIT_MS);
      }, 0);
    });
  }

  function runLoading(){
    var tipEl = $('toLoadTip');
    if (tipEl) tipEl.textContent = tr(LOAD_TIPS[Math.floor(Math.random() * LOAD_TIPS.length)]);
    setLoadProgress(4);

    var tasks = [];
    /* 글꼴 */
    tasks.push((document.fonts && document.fonts.ready)
      ? document.fonts.ready.then(function(){}, function(){})
      : Promise.resolve());
    /* 타이틀에 쓸 그림들 */
    LOAD_IMAGES.forEach(function(src){ tasks.push(preloadImage(src)); });
    /* 세션 복원(로그인 유지) */
    tasks.push(restoreTask());
    /* 귀여운 연출을 잠깐 즐길 수 있는 최소 표시 시간 */
    tasks.push(delay(MIN_LOADING_MS));

    var finished = 0, total = tasks.length, settled = false;
    function finishLoading(){
      if (settled) return;
      settled = true;
      setLoadProgress(100);
      setTimeout(showTitle, 160);
    }
    tasks.forEach(function(p){
      Promise.resolve(p).then(function(){
        finished++;
        if (!settled) setLoadProgress(4 + (finished / total) * 96);
      }, function(){
        finished++;
        if (!settled) setLoadProgress(4 + (finished / total) * 96);
      });
    });
    Promise.all(tasks).then(finishLoading, finishLoading);
    setTimeout(finishLoading, HARD_TIMEOUT_MS);   /* 타임아웃 안전장치 */
  }

  function boot(){
    if (bootStarted) return;
    bootStarted = true;
    var game = window.ClawTown.game;
    if (document.body.classList.contains('to-boot')) document.body.classList.remove('to-boot');
    game.showScreen('loading');
    var loadingEl = $('screen-loading');
    if (loadingEl) {
      /* 연출은 로딩 화면이 실제로 보이기 시작한 이 순간부터 1.3초 */
      requestAnimationFrame(function(){ requestAnimationFrame(function(){ loadingEl.classList.add('is-playing'); }); });
    }
    runLoading();
  }

  /* =========================================================
     2) 타이틀 화면
     ========================================================= */
  var panel = 'home';      /* home | consent */
  var titleBound = false;
  var googleIntent = false; /* Google 버튼에서 동의 시트를 연 것인지 — 동의 뒤 OAuth 로 이어 간다 */

  function currentYear(){ return new Date().getFullYear(); }
  function birthYearOptions(){
    var now = currentYear();
    var html = '';
    for (var y = now; y >= 1930; y--) html += '<option value="' + y + '">' + y + '</option>';
    return html;
  }
  function boundaryYear(){ return currentYear() - 14; }
  /* 'none' 연도 미선택 · 'ask' 경계 연도(올해-14)인데 생일 여부 미선택 · 'young' 만 14세 미만 · 'ok' 계정 가능 */
  function ageStatus(year, passed){
    if (!year) return 'none';
    var boundary = boundaryYear();
    if (year > boundary) return 'young';
    if (year < boundary) return 'ok';
    if (passed === 'yes') return 'ok';
    if (passed === 'no') return 'young';
    return 'ask';
  }

  function consentError(key){
    var el = $('toConsentErr');
    if (!el) return;
    el.textContent = key ? tr(key) : '';
    el.classList.toggle('on', !!key);
    el.dataset.msgKey = key || '';
  }

  function refreshConsent(){
    var yearSel = $('toBirthYear');
    var now = String(currentYear());
    if (yearSel && yearSel.dataset.filled !== now) {
      // Keep the translated placeholder and selection across New Year.
      var selected = yearSel.value;
      yearSel.options.length = 1;
      yearSel.insertAdjacentHTML('beforeend', birthYearOptions());
      yearSel.value = selected;
      yearSel.dataset.filled = now;
    }
    var year = parseInt(yearSel && yearSel.value, 10) || 0;
    var passedSel = $('toBirthdayPassed');
    var passed = passedSel ? passedSel.value : '';
    var status = ageStatus(year, passed);
    var ask = $('toBirthdayAsk'), young = $('toAgeYoung'), submit = $('toConsentSubmit');
    if (ask) ask.hidden = (year !== boundaryYear());
    if (young) young.hidden = (status !== 'young');
    if (submit) submit.textContent = status === 'young' ? tr('게스트로 계속하기') : tr('동의하고 시작하기');
  }

  function renderTitleView(){
    var acc = account();
    var logged = !!(acc && acc.id);
    var view = logged ? 'return' : (panel === 'consent' ? 'consent' : 'home');
    var home = $('toViewHome'), ret = $('toViewReturn'), con = $('toViewConsent');
    if (home) home.hidden = view !== 'home';
    if (ret) ret.hidden = view !== 'return';
    if (con) con.hidden = view !== 'consent';
    if (view === 'return') {
      var nick = $('toGreetNick');
      if (nick) nick.textContent = acc.nickname || '';
    }
    if (view === 'consent') refreshConsent();
    var lb = $('toLangBtn');
    if (lb) {
      var cur = (I18n && I18n.getLang && I18n.getLang()) || 'ko';
      lb.textContent = cur === 'ko' ? 'EN' : '한국어';
      lb.setAttribute('aria-label', cur === 'ko' ? 'Switch to English' : '한국어로 바꾸기');
    }
    var note = $('toGoogleNote');
    if (note && view !== 'home') note.hidden = true;
  }

  function showTitle(){
    if (titleShown) return;
    titleShown = true;
    bindTitle();
    if (panel === 'return') panel = 'home';
    renderTitleView();
    window.ClawTown.game.showScreen('title');
  }

  function openConsent(){
    panel = 'consent';
    consentError('');
    renderTitleView();
    var sel = $('toBirthYear');
    if (sel) setTimeout(function(){ try { sel.focus({ preventScroll:true }); } catch (e) {} }, 80);
  }
  function closeConsent(){
    googleIntent = false;
    panel = 'home';
    renderTitleView();
  }

  /* 작년 ageOk:false 기록을 가입 모달·Google 버튼에서 만났을 때 —
     틀린 '만 14세 미만' 안내 대신 올해 재확인 안내를 띄우고 동의·연령 확인 시트를 다시 연다.
     가입 모달이 열려 있으면 먼저 닫아 시트와 겹치지 않게 하고, 인게임이면 타이틀 화면으로 돌아온다. */
  function openAgeRecheck(fromGoogle){
    googleIntent = !!fromGoogle;
    try { if (window.ClawCloud && typeof window.ClawCloud.close === 'function') window.ClawCloud.close(); } catch (e) {}
    panel = 'consent';
    consentError('');
    if (!titleShown) {
      showTitle();
    } else {
      var game = window.ClawTown && window.ClawTown.game;
      if (game && currentScreen() !== 'title') game.showScreen('title');
      renderTitleView();
    }
    var sel = $('toBirthYear');
    if (sel) setTimeout(function(){ try { sel.focus({ preventScroll:true }); } catch (e) {} }, 80);
    try {
      var g = window.ClawTown && window.ClawTown.game;
      if (g && g.toast) g.toast(tr(MSG_AGE_RECHECK));
    } catch (e) {}
    return MSG_AGE_RECHECK;
  }

  /* 동의 기록 읽기 — 구버전(v1) 기록에 남아 있을 수 있는 birthYear·at 키는 읽는 즉시 지워 저장에서도 없앤다.
     (출생연도는 만 14세 판정에만 쓰고 저장·전송하지 않는다) */
  function readConsent(){
    var rec = Store.get(CONSENT_KEY, null);
    if (!rec || typeof rec !== 'object') return null;
    if (Object.prototype.hasOwnProperty.call(rec, 'birthYear') || Object.prototype.hasOwnProperty.call(rec, 'at')) {
      var cleaned = {};
      for (var k in rec) {
        if (!Object.prototype.hasOwnProperty.call(rec, k)) continue;
        if (k === 'birthYear' || k === 'at') continue;
        cleaned[k] = rec[k];
      }
      try { Store.set(CONSENT_KEY, cleaned); } catch (e) {}
      rec = cleaned;
    }
    return rec;
  }

  /* 시트를 다시 띄울지(재동의 필요) 판단 — 게스트 재진입 무한 루프 방지용.
     v · privacy · terms 버전이 모두 지금 값과 같고 ageOk 가 boolean 이어야 유효.
     ageOk === false 인 기록은 그 해까지만 유효 — 해가 바뀌면 만 14세가 됐을 수 있으니 다시 묻는다. */
  function hasConsentRecord(){
    var rec = readConsent();
    if (!rec) return false;
    if (rec.v !== CONSENT_VERSION) return false;
    if (rec.privacy !== PRIVACY_VERSION) return false;
    if (rec.terms !== TERMS_VERSION) return false;
    if (typeof rec.ageOk !== 'boolean') return false;
    if (typeof rec.checkedAt !== 'string' || !rec.checkedAt) return false;
    if (typeof rec.checkedYear !== 'number') return false;
    if (rec.ageOk === false && rec.checkedYear !== currentYear()) return false;
    return true;
  }

  /* 만 14세 이상으로 확인된 유효한 기록인가 — Google OAuth 등 계정 가입 게이트 통과 조건 */
  function isAgeOk(){
    var rec = readConsent();
    return !!(rec && rec.ageOk === true && hasConsentRecord());
  }

  /* 만 14세 미만으로 판정된 기록이 **올해** 것인가 — 계정 가입·OAuth 차단 조건.
     해가 바뀐 작년 ageOk:false 기록은 올해 만 14세가 됐을 수 있으므로 차단하지 않는다(needsAgeRecheck 로 재확인).
     기록이 아예 없으면 false — 시트를 거치지 않는 기존 흐름(?to=off 등)은 막지 않는다. */
  function isAgeBlocked(){
    var rec = readConsent();
    return !!(rec && rec.ageOk === false && rec.checkedYear === currentYear());
  }

  /* 지난해 이전에 만 14세 미만(ageOk:false)으로 판정된 기록인가 — 해가 바뀌어 올해 다시 확인이 필요하다.
     틀린 '만 14세 미만' 안내로 막지 않고 재확인 안내 + 동의·연령 확인 시트를 다시 띄운다. */
  function needsAgeRecheck(){
    var rec = readConsent();
    return !!(rec && rec.ageOk === false && rec.checkedYear !== currentYear());
  }

  function enterGame(){
    var game = window.ClawTown.game;
    if (currentScreen() !== 'myroom') game.showScreen('myroom');
    setTimeout(maybeShowLetter, 80);
  }

  function submitConsent(){
    // The sheet can remain open across midnight without a change event.
    refreshConsent();
    var yearSel = $('toBirthYear');
    var passedSel = $('toBirthdayPassed');
    var year = parseInt(yearSel && yearSel.value, 10) || 0;
    var passed = passedSel ? passedSel.value : '';
    var status = ageStatus(year, passed);
    if (!year) return consentError('출생연도를 선택해 주세요');
    if (status === 'ask') return consentError('생일이 지났는지 선택해 주세요');
    var okPrivacy = $('toAgreePrivacy'), okTerms = $('toAgreeTerms');
    if (!okPrivacy || !okPrivacy.checked || !okTerms || !okTerms.checked) {
      return consentError('필수 항목에 모두 동의해 주세요');
    }
    consentError('');
    var ok = status === 'ok';
    /* 출생연도는 만 14세 여부 판정에만 쓰고 **저장하지 않는다**(서버로도 보내지 않는다).
       남기는 것은 판정 결과(ageOk) · 확인 시점(checkedAt·checkedYear) · 동의한 문서 버전뿐이다.
       만 14세 미만이어도 게스트 플레이는 그대로 허용(계정 가입만 제한 — PR #38 초안과 같은 규칙). */
    var saved = Store.set(CONSENT_KEY, {
      v: CONSENT_VERSION,
      privacy: PRIVACY_VERSION,
      terms: TERMS_VERSION,           /* [시은 님 확인 후 확정] 이용약관 문서 버전 슬롯 */
      ageOk: ok,
      checkedAt: new Date().toISOString(),
      checkedYear: currentYear()      /* 확인 연도(출생연도 아님) — 만 14세 미만 판정은 그 해까지만 유효 */
    });
    if (!saved) return consentError('저장 공간을 확인하고 다시 시도해 주세요');
    var wantGoogle = googleIntent;
    googleIntent = false;
    if (wantGoogle && ok && GOOGLE_AUTH_ENABLED && window.ClawCloud && typeof window.ClawCloud.signInWithGoogle === 'function') {
      /* Google 버튼에서 동의 시트를 거쳐 온 경우 — 동의·연령 통과 뒤 OAuth [2026-12-30 실연결 시 확인] */
      window.ClawCloud.signInWithGoogle();
      return;
    }
    enterGame();
  }

  /* Google 버튼 — GOOGLE_AUTH_ENABLED 보다 먼저 동의·연령 게이트를 둔다.
     1) 동의 기록이 없으면 동의 시트를 먼저 띄운다(동의하면 그때 OAuth).
     2) 만 14세 미만(ageOk:false)이면 OAuth 를 부르지 않고 게스트 계속만 안내한다.
     3) 게이트를 통과했고 플래그가 켜져 있으면 Supabase Auth Google 로그인을 호출한다.
     플래그가 꺼져 있으면 기존처럼 준비 중 안내만 띄운다. */
  function startGoogle(){
    if (isAgeBlocked()) {
      try { window.ClawTown.game.toast(tr(MSG_UNDER14)); } catch (e) {}
      return;
    }
    if (needsAgeRecheck()) {
      /* 작년 ageOk:false — 틀린 '만 14세 미만' 안내 대신 올해 재확인 안내 + 동의 시트 재오픈 */
      openAgeRecheck(true);
      return;
    }
    if (!hasConsentRecord()) {
      googleIntent = true;
      openConsent();
      return;
    }
    if (!isAgeOk()) {
      try { window.ClawTown.game.toast(tr(MSG_UNDER14)); } catch (e) {}
      return;
    }
    if (GOOGLE_AUTH_ENABLED) {
      /* [2026-12-30 Google OAuth 클라이언트 발급 후] Supabase Auth Google 로그인 연결 자리.
         cloud.js 에 signInWithGoogle 이 생기면 여기서 바로 호출한다. */
      if (window.ClawCloud && typeof window.ClawCloud.signInWithGoogle === 'function') {
        window.ClawCloud.signInWithGoogle();
        return;
      }
    }
    var note = $('toGoogleNote');
    if (note) note.hidden = false;
  }

  function startGuest(){
    if (hasConsentRecord()) { enterGame(); return; }
    openConsent();
  }

  function switchAccount(){
    if (!account()) return;
    var msg = '이 기기에서 로그아웃할까요?';
    var ok = true;
    try { ok = window.confirm(tr(msg)); } catch (e) {}
    if (!ok) return;
    try { window.ClawCloud.logout(); } catch (e) {}
    panel = 'home';
    renderTitleView();
  }

  function bindTitle(){
    if (titleBound) return;
    titleBound = true;
    var on = function(id, fn){
      var el = $(id);
      if (el) el.addEventListener('click', fn);
    };
    on('toLangBtn', function(){
      if (!I18n || !I18n.setLang) return;
      I18n.setLang(I18n.getLang() === 'en' ? 'ko' : 'en');
    });
    on('toBtnGoogle', startGoogle);
    on('toBtnGuest', startGuest);
    on('toBtnLogin', function(){ try { window.ClawCloud.open('login'); } catch (e) {} });
    on('toBtnStart', enterGame);
    on('toBtnSwitch', switchAccount);
    on('toConsentSubmit', submitConsent);
    on('toConsentCancel', closeConsent);
    on('toTermsLink', function(){
      try { window.ClawTown.game.toast(tr('이용약관 문서는 아직 준비 중이에요')); } catch (e) {}
    });
    var yearSel = $('toBirthYear');
    if (yearSel) yearSel.addEventListener('change', function(){
      var passedSel = $('toBirthdayPassed');
      if (passedSel) passedSel.value = '';
      consentError('');
      refreshConsent();
    });
    var passedSel = $('toBirthdayPassed');
    if (passedSel) passedSel.addEventListener('change', function(){ consentError(''); refreshConsent(); });
    var okPrivacy = $('toAgreePrivacy'), okTerms = $('toAgreeTerms');
    if (okPrivacy) okPrivacy.addEventListener('change', function(){ consentError(''); });
    if (okTerms) okTerms.addEventListener('change', function(){ consentError(''); });
    document.addEventListener('claw:i18n', function(){
      if (currentScreen() !== 'title') return;
      var err = $('toConsentErr');
      var key = err && err.dataset.msgKey;
      renderTitleView();
      if (key) consentError(key);
    });
  }

  /* =========================================================
     3) 신규 유저 오프닝 — 성 관리인 임명장 → (마이룸 밖) 리나 첫 인사 → 기존 튜토리얼 연결
     ========================================================= */
  var letterOpen = false;
  var greetingOpen = false;
  var greetTimer = null;
  /* 봉투를 '나중에 볼게요'/Esc 로 닫은 세션 — 그 세션에서는 배너·안내서를 막지 않는다.
     다음 마이룸 재진입 때 false 로 돌아오고, 봉투를 다시 보여 준다. */
  var deferredOwner = null;
  function deferredThisSession(){ return deferredOwner !== null && deferredOwner === ownerId(); }

  function ownerId(){
    var acc = account();
    return acc && acc.id ? String(acc.id) : 'guest';
  }
  function openingKey(owner){ return OPENING_PREFIX + owner; }
  function readOpening(owner){
    var r = Store.get(openingKey(owner), null);
    return (r && typeof r === 'object' && r.v === 1) ? r : null;
  }
  function writeOpening(rec){ Store.set(openingKey(rec.owner), rec); }

  /* 게스트로 임명장·인사를 마친 뒤 가입하면 같은 오프닝을 다시 보지 않게 계정 쪽으로 옮긴다.
     ⚠ 기존 계정(플레이 기록 있음)으로 로그인할 때는 옮기지 않는다 — activeOpening() 에서
     기존 유저 판정을 먼저 통과한 '신규 계정'에만 복사한다. */
  function migrateGuestOpening(owner){
    if (owner === 'guest') return null;
    var mine = readOpening(owner);
    if (mine) return mine;
    var guest = readOpening('guest');
    if (guest && (guest.letterOpened || guest.greeted)) {
      var copy = Object.assign({}, guest, { owner: owner, migratedFromGuest: true });
      writeOpening(copy);
      return copy;
    }
    return null;
  }

  /* 이 기기 세이브에 이미 놀이 흔적이 있는가 — 있으면 기존 유저(임명장 오프닝 없음).
     ⚠ garden·mine·hiddenTitles 는 새 게스트에도 모듈이 기본값을 깔아 두므로 '객체인지'가 아니라
     실제 진행 값(수확·심기·광산 깊이·원석 등)으로 판정한다. */
  function hasPlayedBefore(){
    var S = window.ClawTown && window.ClawTown.game && window.ClawTown.game.state;
    if (!S) return false;
    if ((S.tries || 0) > 0 || (S.shiftsCompleted || 0) > 0 || (S.potatoTotal || 0) > 0 ||
        (S.sandwichShifts || 0) > 0 || (S.dishShifts || 0) > 0 || (S.dollsSold || 0) > 0) return true;
    if (S.got && Object.keys(S.got).length > 0) return true;
    if (S.found && Object.keys(S.found).length > 0) return true;
    if (S.pushMachines && Object.keys(S.pushMachines).length > 0) return true;
    if (S.vouchers && Object.keys(S.vouchers).length > 0) return true;
    if (S.mailTitles && Object.keys(S.mailTitles).length > 0) return true;
    if (S.collectionClaims && Object.keys(S.collectionClaims).length > 0) return true;
    if (S.collectionCompleted && Object.keys(S.collectionCompleted).length > 0) return true;
    if (S.wishFountain || S.wishGuest) return true;
    var w = S.workshop;
    if (w && typeof w === 'object' && ((w.plans && Object.keys(w.plans).length) ||
        (w.crafted && Object.keys(w.crafted).length))) return true;
    if (S.paco && typeof S.paco === 'object' && Object.keys(S.paco).length > 0) return true;
    var g = S.garden;
    if (g && typeof g === 'object' && ((g.dex && Object.keys(g.dex).length) || (g.harvests || 0) > 0 ||
        (g.planted || 0) > 0 || (g.plots && g.plots.some(function(p){ return !!p; })) || g.tour)) return true;
    var m = S.mine;
    if (m && typeof m === 'object' && ((m.best || 0) > 0 || (m.ore || 0) > 0 || (m.rainbow || 0) > 0 ||
        (m.relic || 0) > 0 || (m.items && m.items.length > 0) || (m.stages && Object.keys(m.stages).length > 0) ||
        (m.stageClaims && Object.keys(m.stageClaims).length > 0) || (m.stageXp || 0) > 0 ||
        (m.sets && m.sets.some(function(s){ return !!s; })) || (m.next || 1) > 1)) return true;
    /* 기본 코인(20)과 달라졌으면 이미 뽑기·알바·구매를 해 본 세이브다 */
    if (typeof S.coins === 'number' && S.coins !== 20) return true;
    return false;
  }

  /* 지금 사용자의 오프닝 기록. 오프닝이 필요 없는 사용자(기존 유저·완료)는 null.
     신규 유저면 첫 호출 때 기록을 만들어 둔다(봉투를 열지 않고 껐어도 다음에 다시 보여 준다). */
  function activeOpening(){
    var owner = ownerId();
    var rec = readOpening(owner);
    if (rec) return rec;
    var S = (window.ClawTown.game && window.ClawTown.game.state) || {};
    var tour = S.residentTour;
    /* 기존 튜토리얼 완료·복귀 투어·이미 마을 안내를 본 계정은 오프닝을 다시 띄우지 않는다 */
    if (tour && (tour.done || tour.skipped || tour.returning)) return null;
    var acc = account();
    if (acc && acc.id && Store.get('townGuide:' + acc.id, false)) return null;
    if (hasPlayedBefore()) return null;
    /* 여기까지 통과한 신규 계정이면 게스트 때 마친 오프닝을 계정 쪽으로 옮긴다 */
    if (owner !== 'guest') {
      rec = migrateGuestOpening(owner);
      if (rec) return rec;
    }
    rec = { v:1, owner: owner, letterOpened: false, greeted: false, done: false, startedAt: Date.now() };
    writeOpening(rec);
    return rec;
  }

  /* 임명장·첫 인사가 끝나기 전까지는 기존 리나 튜토리얼·첫 방문 배너·안내서를 잠시 비켜 둔다.
     단 사용자가 봉투를 명시적으로 '나중에'(또는 Esc) 닫은 세션에서는 막지 않는다 —
     영영 봉투를 열지 않는 유저가 배너·안내서를 영구히 못 보는 일을 막기 위함(PR #49 모모 선택 개선). */
  function openingPending(){
    var rec = activeOpening();
    return !!(rec && !rec.done && !deferredThisSession());
  }
  function holdTour(){
    var rec = activeOpening();
    return !!(rec && !rec.done && !deferredThisSession());
  }

  function openLetter(rec){
    var el = $('openingOverlay');
    if (!el || letterOpen) return;
    letterOpen = true;
    el.hidden = false;
    el.setAttribute('aria-hidden', 'false');
    el.classList.remove('is-open', 'is-stamped');
    var wrap = el.querySelector('.to-envelope-wrap');
    var letter = $('toLetter');
    if (wrap) wrap.hidden = false;
    if (letter) { letter.hidden = true; letter.classList.remove('is-stamped'); }
    requestAnimationFrame(function(){ el.classList.add('on'); });
    setTimeout(function(){
      var env = $('toEnvelope');
      try { if (env) env.focus({ preventScroll:true }); } catch (e) {}
    }, 80);
  }

  function openEnvelope(){
    if (!letterOpen) return;
    var rec = activeOpening();
    var el = $('openingOverlay');
    var letter = $('toLetter');
    if (!rec || !el || !letter) return;
    if (rec.letterOpened) return;
    el.classList.add('is-open');
    var wrap = el.querySelector('.to-envelope-wrap');
    if (wrap) setTimeout(function(){ if (letterOpen) wrap.hidden = true; }, 260);
    letter.hidden = false;
    rec.letterOpened = true;
    rec.letterOpenedAt = Date.now();
    writeOpening(rec);
    try { window.ClawTown.game.sfx('tap'); } catch (e) {}
    /* 종이가 올라온(380ms) 뒤에 시장 도장이 '톡' 찍힌다 — 동작 줄이기 설정이면 기다리지 않고 바로 보여 준다 */
    var stampNow = function(){
      if (!letterOpen) return;
      letter.classList.add('is-stamped');
      try { window.ClawTown.game.sfx('tok'); } catch (e) {}
      try { if (navigator.vibrate) navigator.vibrate(18); } catch (e) {}
    };
    var reducedMotion = false;
    try { reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
    if (reducedMotion) stampNow();
    else setTimeout(stampNow, 430);
    setTimeout(function(){
      var b = $('toLetterDone');
      try { if (b) b.focus({ preventScroll:true }); } catch (e) {}
    }, 400);
  }

  function closeLetter(){
    var el = $('openingOverlay');
    if (!el || !letterOpen) return;
    letterOpen = false;
    el.classList.remove('on', 'is-open');
    el.setAttribute('aria-hidden', 'true');
    setTimeout(function(){ if (!letterOpen) el.hidden = true; }, 200);
    var rec = activeOpening();
    if (rec && rec.letterOpened && !rec.greeted) {
      try {
        window.ClawTown.game.toast(tr('임명장을 받았어요! 마을로 나가 볼까요?'));
        window.ClawTown.game.sfx('gotCommon');
      } catch (e) {}
    } else if (rec && !rec.letterOpened && !rec.done) {
      /* '나중에 볼게요'/Esc — 이 세션에서는 배너·안내서를 막지 않고 다음 마이룸 재진입 때 다시 권한다.
         리나 첫 인사는 봉투를 실제로 열어 임명장을 받은 뒤(letterOpened)에만 연결된다. */
      deferredOwner = rec.owner;
      rec.deferredAt = Date.now();
      rec.deferredCount = (rec.deferredCount || 0) + 1;
      writeOpening(rec);
      try { document.dispatchEvent(new CustomEvent('claw:opening-deferred')); } catch (e) {}
    }
  }

  function maybeShowLetter(){
    if (letterOpen || deferredThisSession()) return;
    if (currentScreen() !== 'myroom') return;
    if (document.querySelector('.modal.on, #cloudModal[aria-hidden="false"], #townGuide[open], dialog[open]')) return;
    var rec = activeOpening();
    if (!rec || rec.letterOpened || rec.done) return;
    openLetter(rec);
  }

  /* 마이룸 밖(마을·지도·뽑기방 등)으로 나가면 리나가 먼저 말을 건다 */
  function tryGreet(){
    greetTimer = null;
    var name = currentScreen();
    if (!name || name === 'title' || name === 'loading' || INSIDE_MYROOM[name]) return;
    if (letterOpen || greetingOpen) return;
    var rec = activeOpening();
    if (!rec || rec.done || rec.greeted || !rec.letterOpened) return;
    var line = '어? 처음 보는 얼굴이네? 이사 왔어?';
    greetingOpen = true;
    var shown = false;
    var hasShow = !!(window.NpcDialogue && typeof window.NpcDialogue.show === 'function');
    if (hasShow) {
      try {
        shown = window.NpcDialogue.show(
          { id:'rina', name:'리나' }, 'opening',
          [['wave', line]],
          function(){ greetingOpen = false; finishGreeting(rec); }
        );
      } catch (e) {
        console.warn('[title-onboarding] NpcDialogue.show failed', e);
        shown = false;
      }
    }
    if (!shown) {
      /* 조용히 완료 처리하되 최소 콘솔 흔적은 남긴다 */
      if (!hasShow) console.warn('[title-onboarding] NpcDialogue.show unavailable — completing first greeting without dialogue');
      else console.warn('[title-onboarding] NpcDialogue.show returned falsy — completing first greeting without dialogue');
      greetingOpen = false;
      finishGreeting(rec);
    }
  }

  function finishGreeting(rec){
    rec.greeted = true;
    rec.done = true;
    rec.greetedAt = Date.now();
    writeOpening(rec);
    var acc = account();
    if (acc) {
      /* 기존 리나 튜토리얼 연결 — 새 투어의 첫 인사 줄은 방금 나눈 대사로 대신하고
         다음 줄("아직 마을에 대해 잘 모르지? 내가 구경시켜 줄게!")부터 이어 간다. */
      var tour = window.ClawTown.game.state && window.ClawTown.game.state.residentTour;
      if (tour && tour.started && !tour.done && tour.step === 'arrival' && (!tour.line || tour.line < 2)) {
        tour.line = 2;
        tour.revision = (tour.revision || 0) + 1;
        try { window.ClawTown.game.writeProfile(); } catch (e) {}
      }
      if (window.ResidentTour && typeof window.ResidentTour.kick === 'function') {
        try { window.ResidentTour.kick(); } catch (e) {}
      }
    } else {
      /* 게스트는 계정 전용 튜토리얼(ResidentTour.active) 전 단계까지 — 가입하면 그때 기존 튜토리얼이 이어진다 */
      try {
        window.ClawTown.game.toast(tr('인형 뽑기방에 가서 첫 인형을 뽑아 봐! 마을 지도에서 뽑기방을 눌러!'));
      } catch (e) {}
    }
    try { document.dispatchEvent(new CustomEvent('claw:opening-done')); } catch (e) {}
  }

  function onScreenChange(e){
    var name = e.detail && e.detail.name;
    if (!name || name === 'loading' || name === 'title') return;
    if (name === 'myroom') {
      /* 마이룸 재진입 — '나중에' 로 닫았던 봉투를 다시 권한다 */
      deferredOwner = null;
      setTimeout(maybeShowLetter, 70);
      return;
    }
    if (INSIDE_MYROOM[name]) return;
    var rec = activeOpening();
    if (rec && rec.letterOpened && !rec.greeted && !rec.done) {
      if (greetTimer) clearTimeout(greetTimer);
      greetTimer = setTimeout(tryGreet, GREET_DELAY_MS);
    }
  }

  function bindOpening(){
    var el = $('openingOverlay');
    if (!el || el.dataset.bound) return;
    el.dataset.bound = '1';
    var env = $('toEnvelope');
    if (env) env.addEventListener('click', openEnvelope);
    var done = $('toLetterDone');
    if (done) done.addEventListener('click', closeLetter);
    var later = $('toEnvelopeLater');
    if (later) later.addEventListener('click', closeLetter);
    document.addEventListener('claw:screen', onScreenChange);
    document.addEventListener('claw:account-closed', function(){
      setTimeout(maybeShowLetter, 250);
    });
    document.addEventListener('keydown', function(e){
      if (e.key !== 'Escape') return;
      if (letterOpen) { e.preventDefault(); closeLetter(); }
      else if (currentScreen() === 'title' && panel === 'consent') { e.preventDefault(); closeConsent(); }
    });
    if (window.ClawCloud && window.ClawCloud.onChange) {
      window.ClawCloud.onChange(function(){
        if (currentScreen() === 'title') {
          if (!account()) panel = panel === 'consent' ? 'consent' : 'home';
          renderTitleView();
        } else if (currentScreen() === 'myroom') {
          /* 같은 계정의 갱신이나 계정 창 닫기만으로 '나중에'를 취소하지 않는다. */
          if (!deferredThisSession()) deferredOwner = null;
          setTimeout(maybeShowLetter, 90);
        }
      });
    }
    document.addEventListener('claw:i18n', function(){
      if (currentScreen() === 'title' && panel === 'consent') refreshConsent();
    });
  }

  /* 공개 API — game.js init 이 boot() 를 부르고, 다른 모듈이 오프닝 진행 여부를 묻는다 */
  window.ClawTitleOnboarding = {
    handlesBoot: handlesBoot,
    boot: boot,
    titleShown: function(){ return titleShown; },
    ageStatus: ageStatus,
    boundaryYear: boundaryYear,
    /* 동의 기록·연령 게이트 — cloud.js signup()/회원가입 폼과 startGoogle() 이 쓴다 */
    hasConsentRecord: hasConsentRecord,
    isAgeOk: isAgeOk,
    isAgeBlocked: isAgeBlocked,
    needsAgeRecheck: needsAgeRecheck,
    openAgeRecheck: openAgeRecheck,
    ageRecheckMessage: function(){ return MSG_AGE_RECHECK; },
    under14Message: function(){ return MSG_UNDER14; },
    consentRecord: function(){ return readConsent(); },
    _constants: { MIN_LOADING_MS: MIN_LOADING_MS, HARD_TIMEOUT_MS: HARD_TIMEOUT_MS, GOOGLE_AUTH_ENABLED: GOOGLE_AUTH_ENABLED,
                  CONSENT_KEY: CONSENT_KEY, OPENING_PREFIX: OPENING_PREFIX,
                  CONSENT_VERSION: CONSENT_VERSION, PRIVACY_VERSION: PRIVACY_VERSION, TERMS_VERSION: TERMS_VERSION }
  };
  window.ClawOpening = {
    pending: openingPending,
    holdTour: holdTour,
    maybeShowLetter: maybeShowLetter,
    activeOpening: activeOpening,
    ownerId: ownerId,
    hasPlayedBefore: hasPlayedBefore,
    closeLetter: closeLetter,
    deferred: deferredThisSession
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindOpening);
  } else {
    bindOpening();
  }
})();
