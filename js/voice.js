/* =========================================================
   js/voice.js — NPC 공용 단일 음성 재생기 (ClawVoice)
   ---------------------------------------------------------
   · 모든 NPC(리나·파코·에단) 음성은 이 재생기 하나만 쓴다.
   · 음성 ID: rina_01~10 / paco_01~10 / ethan_01~10 (본편 더빙)
     추가 효과음·감탄사: rina_sfx_* / paco_sfx_* / ethan_sfx_* (2026-12-21)
     파일 경로: assets/voices/{rina|paco|ethan}/{voiceId}.mp3
   · 파일이 아직 없으면(매니페스트에 없으면) 요청조차 하지 않고
     조용히 넘어가서 대사가 지연·오류 없이 진행된다.
   · 2026-12-25 VoiceFix1 — 모바일 자동재생 차단·끊김 안정화:
     - 매번 new Audio() 를 만들지 않고 재사용하는 <audio> 하나(player)만 쓴다.
     - 첫 사용자 제스처(pointerdown·touchstart·click·keydown)에서 무음 WAV로
       한 번 잠금 해제한다. 재생 중인 음성이 있으면 건드리지 않고, 실패하면
       다음 제스처에서 조용히 다시 시도한다.
     - 유저 제스처 직후(userActivation.isActive)에는 150ms 디바운스를 기다리지
       않고 같은 제스처 안에서 바로 재생한다(모바일 자동재생 정책 보호).
       제스처가 아니면 기존처럼 연타가 끝난 뒤 150ms 후 마지막 줄만 재생한다.
     - stop() 은 removeAttribute('src') 를 쓰지 않고 pause()+currentTime=0 만 한다
       (요소의 잠금 해제 상태를 잃지 않게).
     - 재생 거부(NotAllowedError 등)는 내부 lastError 에만 조용히 기록한다.
   ========================================================= */
(function () {
  'use strict';

  var DEBOUNCE_MS = 150;
  var ID_RE = /^(rina|paco|ethan)_(?:\d{2}|sfx_[a-z0-9]+)$/;
  /* 8kHz 모노 16bit 1샘플 무음 WAV — 잠금 해제 전용(들리지 않음) */
  var UNLOCK_SRC = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';
  var GESTURES = ['pointerdown', 'touchstart', 'click', 'keydown'];
  var GESTURE_OPTS = { once: false, passive: true, capture: true };

  var seq = 0;
  var activeToken = 0;
  var timer = null;
  var pending = null;   /* { id, src } */
  var current = null;   /* 재생 중인 player 요소 */
  var currentId = null;
  var player = null;    /* 단일 재사용 <audio> */
  var unlocked = false;
  var unlocking = false;
  var lastError = null;
  var unlockBound = false;

  function normalize(id) {
    if (typeof id !== 'string') return null;
    id = id.trim();
    return ID_RE.test(id) ? id : null;
  }

  function srcFor(id) {
    id = normalize(id);
    if (!id) return null;
    return 'assets/voices/' + id.split('_')[0] + '/' + id + '.mp3';
  }

  /* build:www 가 assets/voices 아래 실제 mp3 를 스캔해 manifest.js 에 적어 둔다.
     아직 파일이 없는 음성은 매니페스트에 없으므로 404 요청을 만들지 않는다. */
  function available(id) {
    var manifest = window.ClawVoiceManifest;
    if (!manifest) return false;
    var ids = Array.isArray(manifest) ? manifest : manifest.ids;
    return Array.isArray(ids) && ids.indexOf(id) >= 0;
  }

  function muted() {
    try {
      var game = window.ClawTown && window.ClawTown.game;
      if (game && game.state && game.state.mute === true) return true;
    } catch (e) {}
    try {
      if (window.ClawAudio && window.ClawAudio.enabled === false) return true;
    } catch (e) {}
    return false;
  }

  function activationActive() {
    try {
      return !!(window.navigator && window.navigator.userActivation && window.navigator.userActivation.isActive);
    } catch (e) { return false; }
  }

  /* 배경음악(js/audio.js)이 있으면 대사가 나오는 동안만 살짝 낮춘다(duck).
     재생 중인 요소가 있는지(current)만 보고 맞추므로 어느 경로로 끝나도 풀린다. */
  function syncDuck() {
    try {
      if (window.ClawAudio && typeof window.ClawAudio.duck === 'function') {
        window.ClawAudio.duck(!!current);
      }
    } catch (e) {}
  }

  /* ---------- 단일 재사용 <audio> ---------- */
  function onEnded() {
    if (player && current === player) {
      current = null;
      currentId = null;
      syncDuck();
    }
  }
  function onError() {
    lastError = 'media-error';
    if (player && current === player) {
      current = null;
      currentId = null;
      syncDuck();
    }
  }

  function ensurePlayer() {
    if (player) return player;
    if (typeof window.Audio !== 'function') return null;
    try {
      var el = new Audio();
      el.preload = 'auto';
      try { el.playsInline = true; el.setAttribute('playsinline', ''); } catch (e) {}
      if (typeof el.addEventListener === 'function') {
        el.addEventListener('ended', onEnded);
        el.addEventListener('error', onError);
      }
      player = el;
    } catch (e) { player = null; }
    return player;
  }

  /* ---------- 첫 사용자 제스처 잠금 해제 ---------- */
  function unbindUnlock() {
    if (!unlockBound) return;
    unlockBound = false;
    for (var i = 0; i < GESTURES.length; i++) {
      try { window.removeEventListener(GESTURES[i], onGesture, GESTURE_OPTS); } catch (e) {}
    }
  }
  function bindUnlock() {
    if (unlockBound || !window.addEventListener) return;
    unlockBound = true;
    for (var i = 0; i < GESTURES.length; i++) {
      try { window.addEventListener(GESTURES[i], onGesture, GESTURE_OPTS); } catch (e) {}
    }
  }
  function onGesture() {
    unlock();
  }

  /* 무음 1샘플로 요소를 한 번 깨운다. 재생 중인 음성이 있으면 건드리지 않는다.
     실패(자동재생 정책 등)해도 오류·콘솔 출력 없이 리스너를 남겨 다음 제스처에 재시도. */
  function unlock() {
    if (unlocked || unlocking) return;
    if (currentId) return;               /* 말하고 있는 음성을 끊지 않는다 */
    var el = ensurePlayer();
    if (!el) return;
    unlocking = true;
    var prevMuted;
    try { prevMuted = !!el.muted; el.muted = true; el.src = UNLOCK_SRC; } catch (e) {
      unlocking = false;
      return;
    }
    var p;
    try { p = el.play(); } catch (e) {
      unlocking = false;
      recordError(e);
      try { el.muted = prevMuted; } catch (e2) {}
      return;
    }
    if (!p || typeof p.then !== 'function') {
      unlocking = false;
      unlocked = true;
      try { el.muted = prevMuted; } catch (e) {}
      unbindUnlock();
      return;
    }
    p.then(function () {
      unlocking = false;
      if (currentId) return;             /* 그 사이 새 음성이 시작됐으면 그대로 둔다 */
      try { el.pause(); el.currentTime = 0; el.muted = prevMuted; } catch (e) {}
      unlocked = true;
      unbindUnlock();
    }, function (err) {
      unlocking = false;
      recordError(err);
      if (currentId) return;
      try { el.pause(); el.currentTime = 0; el.muted = prevMuted; } catch (e) {}
      /* 잠금 해제 실패 — 리스너를 남겨 두고 다음 제스처에서 다시 시도한다 */
    });
  }

  function recordError(err) {
    if (err == null) { lastError = 'play-rejected'; return; }
    if (typeof err === 'string') { lastError = err; return; }
    lastError = err.name || err.message || 'play-rejected';
  }

  function clearPending() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    pending = null;
  }

  /* 재생 중인 음성만 안전하게 멈춘다. src 는 지우지 않는다(잠금 해제 유지). */
  function haltCurrent() {
    if (!current || !player) {
      current = null;
      currentId = null;
      return;
    }
    try { player.pause(); } catch (e) {}
    try { player.currentTime = 0; } catch (e) {}
    current = null;
    currentId = null;
    activeToken = 0;
    syncDuck();
  }

  /* 모든 예약과 재생을 즉시 취소한다. 패널 닫기·대사 전환·음소거에서 호출. */
  function stop() {
    seq++;
    clearPending();
    haltCurrent();
  }

  function play(voiceId) {
    var id = normalize(voiceId);
    if (!id) {
      stop();
      return false;
    }
    if (muted() || !available(id)) {
      stop();
      return false;
    }
    return queue({ id: id, src: srcFor(id) });
  }

  /* 파일 경로를 직접 아는 예전 장면(줄마다 경로가 적힌 대사)도 같은
     단일 채널·디바운스로 재생한다. */
  function playSrc(src, voiceId) {
    if (typeof src !== 'string' || !src.trim()) {
      stop();
      return false;
    }
    if (muted()) {
      stop();
      return false;
    }
    return queue({ id: normalize(voiceId) || null, src: src.trim() });
  }

  function queue(job) {
    /* 새 요청은 이전 재생과 예약을 즉시 끊는다(단일 채널). */
    seq++;
    var token = seq;
    clearPending();
    haltCurrent();

    /* 유저 제스처 안에서 불린 첫 요청은 제스처를 날리지 않는다 */
    if (activationActive()) {
      start(job, token);
      return true;
    }

    pending = job;
    timer = setTimeout(function () {
      timer = null;
      if (token !== seq || pending !== job) return;
      pending = null;
      if (muted()) return;
      start(job, token);
    }, DEBOUNCE_MS);
    return true;
  }

  function start(job, token) {
    var src = job.src;
    if (!src) return;
    if (token !== seq) return;
    var el = ensurePlayer();
    if (!el) return;
    activeToken = token;
    current = el;
    currentId = job.id;
    syncDuck();

    /* 제스처 안에서 바로 재생하면 이 요소의 잠금은 풀린 상태다 */
    if (activationActive()) {
      unlocked = true;
      unbindUnlock();
    }

    function clearThis() {
      if (current === el && activeToken === token) {
        current = null;
        currentId = null;
        syncDuck();
      }
    }

    try { el.preload = 'auto'; } catch (e) {}
    try { el.src = src; } catch (e) { recordError(e); clearThis(); return; }

    var played;
    try { played = el.play(); } catch (e) { recordError(e); clearThis(); return; }
    if (played && typeof played.then === 'function') {
      played.then(
        function () {
          /* 더 새로운 줄이 이 요소를 넘겨받았으면 건드리지 않는다 */
          if (token !== activeToken) return;
          if (current !== el) {
            try { el.pause(); el.currentTime = 0; } catch (e) {}
            return;
          }
          lastError = null;
        },
        function (err) {
          /* 파일 없음·자동재생 차단 등은 조용히 기록만 한다. 대사는 계속 진행된다. */
          recordError(err);
          if (token !== activeToken) return;
          clearThis();
        }
      );
    }
  }

  bindUnlock();

  window.ClawVoice = {
    DEBOUNCE_MS: DEBOUNCE_MS,
    play: play,
    playSrc: playSrc,
    stop: stop,
    srcFor: srcFor,
    isValidId: function (id) { return !!normalize(id); },
    available: function (id) { id = normalize(id); return !!id && available(id); },
    isMuted: muted,
    get pending() { return pending ? (pending.id || pending.src) : null; },
    get current() { return currentId; },
    get playing() { return !!current && !!player && player.paused === false; },
    get unlocked() { return unlocked; },
    get lastError() { return lastError; }
  };
})();
