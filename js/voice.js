/* =========================================================
   js/voice.js — NPC 공용 단일 음성 재생기 (ClawVoice)
   ---------------------------------------------------------
   · 모든 NPC(리나·파코·에단) 음성은 이 재생기 하나만 쓴다.
   · 음성 ID: rina_01~10 / paco_01~10 / ethan_01~10 (본편 더빙)
     추가 효과음·감탄사: rina_sfx_* / paco_sfx_* / ethan_sfx_* (2026-12-21)
     파일 경로: assets/voices/{rina|paco|ethan}/{voiceId}.mp3
   · 파일이 아직 없으면(매니페스트에 없으면) 요청조차 하지 않고
     조용히 넘어가서 대사가 지연·오류 없이 진행된다.
   · 새 재생 요청이 오면 재생 중인 오디오와 대기 타이머를 즉시 멈추고,
     연타가 끝난 뒤 150ms 후 현재 줄만 재생한다.
   · 늦게 로드된 이전 줄은 시퀀스 토큰이 달라 재생하지 않는다.
   ========================================================= */
(function () {
  'use strict';

  var DEBOUNCE_MS = 150;
  var ID_RE = /^(rina|paco|ethan)_(?:\d{2}|sfx_[a-z0-9]+)$/;

  var seq = 0;
  var timer = null;
  var pending = null;   /* { id, src } */
  var current = null;
  var currentId = null;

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

  /* 배경음악(js/audio.js)이 있으면 대사가 나오는 동안만 살짝 낮춘다(duck).
     재생 중인 요소가 있는지(current)만 보고 맞추므로 어느 경로로 끝나도 풀린다. */
  function syncDuck() {
    try {
      if (window.ClawAudio && typeof window.ClawAudio.duck === 'function') {
        window.ClawAudio.duck(!!current);
      }
    } catch (e) {}
  }

  function detach(el) {
    if (!el) return;
    try { el.onended = el.onerror = el.onloadedmetadata = el.oncanplay = null; } catch (e) {}
  }

  function pauseElement(el) {
    if (!el) return;
    detach(el);
    try { el.pause(); } catch (e) {}
    try { el.currentTime = 0; } catch (e) {}
    try { el.removeAttribute('src'); } catch (e) {}
    try { if (typeof el.load === 'function') el.load(); } catch (e) {}
  }

  function clearPending() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    pending = null;
  }

  function haltCurrent() {
    var el = current;
    current = null;
    currentId = null;
    pauseElement(el);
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
    var el;
    try { el = new Audio(); } catch (e) { return; }
    current = el;
    currentId = job.id;
    syncDuck();

    function stale() {
      return token !== seq || current !== el;
    }
    function onReady() {
      /* 토큰이 바뀐 뒤 늦게 도착한 이전 줄은 재생하지 않는다. */
      if (stale()) {
        pauseElement(el);
        return;
      }
    }
    function onFail() {
      if (current === el) {
        current = null;
        currentId = null;
        syncDuck();
      }
    }

    try {
      el.preload = 'auto';
      if (typeof el.addEventListener === 'function') {
        el.addEventListener('loadedmetadata', onReady);
        el.addEventListener('canplay', onReady);
        el.addEventListener('error', onFail);
        el.addEventListener('ended', onFail);
      }
    } catch (e) {}

    try { el.src = src; } catch (e) { onFail(); return; }

    var played;
    try { played = el.play(); } catch (e) { onFail(); return; }
    if (played && typeof played.then === 'function') {
      played.then(
        function () {
          if (stale()) pauseElement(el);
        },
        function () {
          /* 파일 없음·자동재생 차단 등은 조용히 넘긴다. 대사는 계속 진행된다. */
          if (current === el) {
            current = null;
            currentId = null;
            syncDuck();
          }
        }
      );
    }
  }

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
    get playing() { return !!current && current.paused === false; }
  };
})();
