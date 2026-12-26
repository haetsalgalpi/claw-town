/* 🔊 SoundVol1 — 사운드 3채널 볼륨 조절(0 끄기 · 50 기본 · 100 더 크게) 검증
 *
 * 실행: node scripts/test-sound-volume.cjs
 *
 *   1) js/audio.js — 0→0 / 25→0.5 / 50→1.0 / 75→1.5 / 100→2.0 게인 매핑,
 *      sfxBus·bgmBus 배율, 덕킹·음소거 호환, 소프트 리미터, localStorage 저장/복원/클램핑,
 *      claw:volume 이벤트, BGM 슬라이더 >0 자동 ON, 비라우팅 요소 볼륨 폴백
 *   2) js/voice.js — 성우 0 ~ 2.0 증폭 라우팅, routed 실패 폴백, volume 0 재생·덕킹 스킵,
 *      공개 API 호환, getVolume/setVolume 연동
 *   3) index.html · js/game.js · css/game-shell.css · js/i18n-en.js — UI·EN 번역·캐시버스터
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log('  ✓ ' + m); };
const eq = (a, b, m) => { assert.strictEqual(a, b, m + ' (got ' + a + ', want ' + b + ')'); n++; console.log('  ✓ ' + m); };
const near = (a, b, m) => { assert.ok(Math.abs(a - b) < 1e-6, m + ' (got ' + a + ', want ' + b + ')'); n++; console.log('  ✓ ' + m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* =========================================================
   공용 모의 객체
   ========================================================= */
class FakeParam {
  constructor(v) { this.value = v; this.calls = []; }
  setValueAtTime(v) { this.calls.push(['set', v]); this.value = v; }
  exponentialRampToValueAtTime(v) { this.calls.push(['exp', v]); this.value = v; }
  setTargetAtTime(v) { this.calls.push(['target', v]); this.value = v; }
  cancelScheduledValues() { this.calls.push(['cancel']); }
  setValueCurveAtTime(c) { this.value = c[c.length - 1]; }
}
class FakeGain {
  constructor(v) { this.gain = new FakeParam(v); this._out = null; }
  connect(d) { this._out = d; return d; }
}
class FakeComp {
  constructor() {
    this.threshold = new FakeParam(-24); this.knee = new FakeParam(30); this.ratio = new FakeParam(12);
    this.attack = new FakeParam(0.003); this.release = new FakeParam(0.25); this._out = null;
  }
  connect(d) { this._out = d; return d; }
}
class FakeNode {
  constructor() { this._out = null; }
  connect(d) { this._out = d; return d; }
}
class FakeAudioContext {
  constructor() {
    this.state = 'running'; this.currentTime = 0; this.sampleRate = 8000;
    this.destination = { name: 'destination' };
    this.gains = []; this.comps = []; this.sources = []; this.mediaSources = [];
    FakeAudioContext.last = this;
  }
  createGain() { const g = new FakeGain(1); this.gains.push(g); return g; }
  createDynamicsCompressor() { const c = new FakeComp(); this.comps.push(c); return c; }
  createOscillator() { const o = new FakeNode(); o.frequency = new FakeParam(440); o.type = 'sine'; o.start = () => {}; o.stop = () => {}; return o; }
  createBufferSource() { const s = new FakeNode(); s.buffer = null; s.start = () => {}; s.stop = () => {}; return s; }
  createBiquadFilter() { const f = new FakeNode(); f.frequency = new FakeParam(1000); f.Q = new FakeParam(1); f.type = 'lowpass'; return f; }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createMediaElementSource(el) {
    if (FakeAudioContext.throwMediaSource) throw new Error('media-source-failed');
    const s = { el, _out: null, connect(d) { this._out = d; return d; } };
    this.mediaSources.push(s);
    return s;
  }
  resume() { this.state = 'running'; return Promise.resolve(); }
}
class FakeAudioEl {
  constructor() {
    FakeAudioEl.created.push(this);
    this.src = ''; this.loop = false; this.preload = ''; this.paused = true; this.volume = 1;
    this.currentTime = 0; this.attrs = {};
  }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener() {}
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
}
FakeAudioEl.created = [];
class FakeStorage {
  constructor(initial, throwOnSet) { this.map = Object.assign({}, initial || {}); this.throwOnSet = !!throwOnSet; }
  getItem(k) { return Object.prototype.hasOwnProperty.call(this.map, k) ? this.map[k] : null; }
  setItem(k, v) { if (this.throwOnSet) throw new Error('quota'); this.map[k] = String(v); }
}

function loadAudio(opts) {
  opts = opts || {};
  FakeAudioEl.created = [];
  FakeAudioContext.throwMediaSource = !!opts.throwMediaSource;
  const events = [];
  const win = {};
  const doc = { hidden: false, addEventListener() {} };
  const store = opts.store || new FakeStorage();
  const ctx = {
    window: win, document: doc, localStorage: store,
    Audio: FakeAudioEl, AudioContext: FakeAudioContext,
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    setTimeout, clearTimeout, Promise, Date, Math, console, Object, Array, String, Number, isFinite, JSON, Float32Array, Error,
  };
  win.window = win;
  win.Audio = FakeAudioEl;
  win.AudioContext = FakeAudioContext;
  win.CustomEvent = ctx.CustomEvent;
  win.localStorage = store;
  win.dispatchEvent = (e) => { events.push(e); };
  win.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(read('js/audio.js'), ctx);
  return { A: win.ClawAudio, ctx: ctx, store, events, win };
}

/* =========================================================
   1) js/audio.js — 3채널 볼륨
   ========================================================= */
(async () => {
console.log('\n[1] js/audio.js — 3채널 볼륨 · 게인 매핑 · 저장 · 리미터');
{
  const L = loadAudio();
  const A = L.A;
  ok(A && typeof A.getVolume === 'function' && typeof A.setVolume === 'function' && typeof A.getVolumes === 'function',
    'ClawAudio 공개 API 추가: getVolume · setVolume · getVolumes');
  ['init', 'unlock', 'sfx', 'setMaster', 'setBgm', 'setScene', 'setTrack', 'setTension', 'motor', 'motorStop', 'chime', 'box', 'duck'].forEach((k) =>
    ok(typeof A[k] === 'function', '기존 ClawAudio API 유지: ' + k));
  ok('enabled' in A && 'bgmEnabled' in A && 'state' in A && 'scene' in A && 'bgmLevel' in A && 'bus' in A, '기존 getter 유지');

  eq(JSON.stringify(A.getVolumes()), JSON.stringify({ bgm: 50, sfx: 50, voice: 50 }), '기본값 모두 50');
  eq(A.getVolume('bgm'), 50, 'getVolume(bgm) = 50');
  eq(A.getVolume('sfx'), 50, 'getVolume(sfx) = 50');
  eq(A.getVolume('voice'), 50, 'getVolume(voice) = 50');
  eq(A.getVolume('nope'), null, '알 수 없는 채널 → null');
  eq(A.setVolume('nope', 10), false, '알 수 없는 채널 setVolume → false');

  /* 게인 매핑 — 0 → 0, 25 → 0.5, 50 → 1.0, 75 → 1.5, 100 → 2.0 */
  [[0, 0], [25, 0.5], [50, 1.0], [75, 1.5], [100, 2.0]].forEach(([v, g]) => {
    near(A.volumeToGain(v), g, '게인 매핑 ' + v + ' → ' + g + '×');
  });

  /* 컨텍스트 생성(unlock) — 기존 소리 구조는 50 에서 그대로 */
  A.unlock();
  const C = FakeAudioContext.last;
  ok(!!C, 'unlock 시 AudioContext 생성');
  eq(A.state, 'running', '컨텍스트 running');
  ok(!!A.limiter, '소프트 리미터(DynamicsCompressorNode) 존재');
  eq(A.limiter.threshold.value, -6, '리미터 threshold -6');
  eq(A.limiter.knee.value, 12, '리미터 knee 12');
  eq(A.limiter.ratio.value, 8, '리미터 ratio 8');
  eq(A.limiter.attack.value, 0.005, '리미터 attack 0.005');
  eq(A.limiter.release.value, 0.1, '리미터 release 0.1');
  const master = A.bus.master, comp = master._out;
  eq(comp.threshold.value, -18, '기존 컴프레서(-18/3) 유지');
  ok(comp._out === A.limiter && A.limiter._out === C.destination, '연결 순서: master → comp → limiter → destination');
  await sleep(5);

  /* SFX 버스 배율 — 50 에서 기존 sfxLevel 0.85 와 동일 */
  near(A.bus.sfx.gain.value, 0.85, 'sfx 50 = 기존 0.85 (1.0×)');
  [[25, 0.425], [50, 0.85], [75, 1.275], [100, 1.7], [0, 0]].forEach(([v, want]) => {
    eq(A.setVolume('sfx', v), v, 'setVolume(sfx, ' + v + ')');
    near(A.bus.sfx.gain.value, want, 'sfxBus gain @' + v + ' = ' + want);
  });
  A.setVolume('sfx', 50);

  /* BGM 버스 배율 — 50 에서 기존 BG_ON_LEVEL 0.52 와 동일, 100 → 1.04, 25 → 0.26, 0 → 바닥값 0.0001 */
  near(A.bus.bgm.gain.value, 0.52, 'bgm 50 = 기존 0.52 (1.0×)');
  eq(A.bgmLevel, 0.52, 'bgmLevel 0.52 유지');
  eq(A.bgmEnabled, true, '기본 bgmEnabled true');
  [[25, 0.26], [75, 0.78], [100, 1.04], [50, 0.52]].forEach(([v, want]) => {
    A.setVolume('bgm', v);
    near(A.bus.bgm.gain.value, want, 'bgmBus gain @' + v + ' = ' + want);
  });
  A.setVolume('bgm', 0);
  near(A.bus.bgm.gain.value, 0.0001, 'bgm 0 = 무음 바닥값 0.0001');
  A.setVolume('bgm', 100);

  /* 덕킹 — 기존 BG_DUCK_LEVEL 0.20 기준 × 배율 */
  A.duck(true);
  near(A.bus.bgm.gain.value, 0.40, '덕킹 @100 = 0.20 × 2.0 = 0.40');
  A.setVolume('bgm', 50);
  near(A.bus.bgm.gain.value, 0.20, '덕킹 @50 = 기존 0.20 그대로');
  A.duck(false);
  near(A.bus.bgm.gain.value, 0.52, '덕킹 해제 @50 = 0.52');

  /* claw:volume 커스텀 이벤트 */
  L.events.length = 0;
  A.setVolume('voice', 75);
  const ev = L.events[L.events.length - 1];
  ok(ev && ev.type === 'claw:volume', 'setVolume → claw:volume 이벤트 발행');
  eq(ev.detail.channel, 'voice', '이벤트 detail.channel = voice');
  eq(ev.detail.value, 75, '이벤트 detail.value = 75');
  eq(JSON.stringify(ev.detail.volumes), JSON.stringify({ bgm: 50, sfx: 50, voice: 75 }), '이벤트 detail.volumes 스냅샷');
  eq(A.setVolume('voice', 100), 100, 'setVolume(voice, 100)');
  eq(A.getVolume('voice'), 100, 'getVolume(voice) = 100');

  /* 클램핑 · NaN */
  eq(A.setVolume('sfx', 150), 100, '150 → 100 클램핑');
  eq(A.setVolume('sfx', -20), 0, '-20 → 0 클램핑');
  eq(A.setVolume('sfx', 37.6), 38, '37.6 → 반올림 38');
  eq(A.setVolume('sfx', 'abc'), 38, 'NaN 문자열은 무시하고 유지');
  eq(A.setVolume('sfx', NaN), 38, 'NaN 은 무시하고 유지');
  eq(A.setVolume('sfx', 50), 50, 'sfx 50 복귀');

  /* localStorage 저장 */
  const saved = JSON.parse(L.store.getItem('clawSoundVolumes'));
  eq(JSON.stringify(saved), JSON.stringify({ bgm: 50, sfx: 50, voice: 100 }), 'localStorage clawSoundVolumes JSON 저장');

  /* 음소거(#btnSound) — 전체 0, 해제 시 슬라이더 값으로 복귀 */
  A.setVolume('bgm', 75);
  A.setVolume('sfx', 70);
  A.setMaster(false);
  near(A.bus.master.gain.value, 0.0001, 'setMaster(false) → master 0.0001 (전체 0)');
  eq(A.enabled, false, 'setMaster(false) → enabled false');
  eq(JSON.stringify(A.getVolumes()), JSON.stringify({ bgm: 75, sfx: 70, voice: 100 }), '음소거 시 슬라이더 값 유지');
  await sleep(400);   /* stopBgm 페이드 타이머 통과 */
  A.setMaster(true);
  near(A.bus.master.gain.value, 0.95, 'setMaster(true) → master 0.95 복귀');
  eq(A.enabled, true, 'setMaster(true) → enabled true');
  await sleep(5);
  near(A.bus.bgm.gain.value, 0.78, '음소거 해제 뒤 BGM = 0.52 × 1.5 = 0.78 (슬라이더 값 복귀)');
  near(A.bus.sfx.gain.value, 1.19, '음소거 해제 뒤 SFX = 0.85 × 1.4 = 1.19 (슬라이더 값 복귀)');

  /* BGM OFF(#btnBgm) 상태에서 배경음악 슬라이더 >0 → 자동 ON */
  A.setBgm(false);
  eq(A.bgmEnabled, false, 'setBgm(false) → bgmEnabled false');
  await sleep(350);
  A.setVolume('bgm', 0);
  eq(A.bgmEnabled, false, 'bgm 0 으로 내려도 자동 ON 되지 않음');
  A.setVolume('bgm', 60);
  eq(A.bgmEnabled, true, 'BGM OFF 상태에서 슬라이더 60 → 자동 ON');
  await sleep(5);
  near(A.bus.bgm.gain.value, 0.624, '자동 ON 뒤 BGM = 0.52 × 1.2 = 0.624');

  /* 50 일 때 기존 볼륨 그대로라는 계산 근거 */
  eq(A.volumeToGain(50), 1, '50 → 정확히 1.0 (기존과 100% 동일)');
  n++; console.log('  ✓ audio.js 3채널 볼륨·게인 매핑·덕킹·음소거·자동 ON 검증');
}

/* ---------------------------------------------------------
   1-2) localStorage 복원 · 손상/범위 초과/NaN 클램핑 · 저장소 차단
   --------------------------------------------------------- */
console.log('\n[1-2] localStorage 저장/복원/클램핑');
{
  const store = new FakeStorage({ clawSoundVolumes: JSON.stringify({ bgm: 25, sfx: 75, voice: 100 }) });
  let L = loadAudio({ store });
  eq(JSON.stringify(L.A.getVolumes()), JSON.stringify({ bgm: 25, sfx: 75, voice: 100 }), '저장된 값 복원');

  const bad = new FakeStorage({ clawSoundVolumes: '{broken json' });
  L = loadAudio({ store: bad });
  eq(JSON.stringify(L.A.getVolumes()), JSON.stringify({ bgm: 50, sfx: 50, voice: 50 }), '손상 JSON → 기본값 50');

  const out = new FakeStorage({ clawSoundVolumes: JSON.stringify({ bgm: 250, sfx: -30, voice: 'abc' }) });
  L = loadAudio({ store: out });
  eq(JSON.stringify(L.A.getVolumes()), JSON.stringify({ bgm: 100, sfx: 0, voice: 50 }), '범위 초과 클램핑 · NaN 필드 기본값');

  const partial = new FakeStorage({ clawSoundVolumes: JSON.stringify({ bgm: 75, sfx: null }) });
  L = loadAudio({ store: partial });
  eq(JSON.stringify(L.A.getVolumes()), JSON.stringify({ bgm: 75, sfx: 50, voice: 50 }), '일부 필드 누락 → 기본값 보충');

  const blocked = new FakeStorage({}, true);
  L = loadAudio({ store: blocked });
  eq(L.A.setVolume('sfx', 100), 100, '저장소 차단 시에도 setVolume 반영');
  eq(L.A.getVolume('sfx'), 100, '저장소 차단 시 메모리 폴백');
  n++; console.log('  ✓ 저장/복원/클램핑/차단 폴백 검증');
}

/* ---------------------------------------------------------
   1-3) 비라우팅 폴백 — element.volume 은 1.0 을 넘을 수 없다
   --------------------------------------------------------- */
console.log('\n[1-3] BGM 비라우팅 폴백 (element.volume ≤ 1.0)');
{
  const L = loadAudio({ throwMediaSource: true });
  const A = L.A;
  A.setVolume('bgm', 50);
  A.unlock();
  await sleep(5);
  const el = FakeAudioEl.created[0];
  ok(!!el, 'BGM <audio> 요소 생성');
  ok(!!A.limiter, '폴백에서도 리미터 존재');
  near(el.volume, 0.52, '비라우팅 @50 = 0.52');
  A.setVolume('bgm', 100);
  near(el.volume, 1.0, '비라우팅 @100 = min(1, 1.04) = 1.0');
  A.setVolume('bgm', 25);
  near(el.volume, 0.26, '비라우팅 @25 = 0.26');
  A.setVolume('bgm', 0);
  near(el.volume, 0, '비라우팅 @0 = 0');
  n++; console.log('  ✓ 비라우팅 요소 볼륨 폴백 검증');
}

/* =========================================================
   2) js/voice.js — 성우 0 ~ 2.0 증폭 · 폴백 · 0 스킵
   ========================================================= */
console.log('\n[2] js/voice.js — 성우 채널 볼륨 라우팅');
{
  class VAudio {
    constructor() {
      VAudio.created.push(this);
      this.src = ''; this.preload = ''; this.paused = true; this.muted = false; this.currentTime = 0;
      this.volume = 1; this.crossOrigin = null; this.evt = {}; this.attrs = {}; this.playCalls = 0;
    }
    addEventListener(t, f) { (this.evt[t] = this.evt[t] || []).push(f); }
    removeEventListener() {}
    setAttribute(k, v) { this.attrs[k] = v; }
    play() { this.playCalls++; this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
    emit(t) { (this.evt[t] || []).slice().forEach((f) => f()); }
  }
  VAudio.created = [];
  function fakeVoiceCtx(opts) {
    opts = opts || {};
    const c = {
      state: 'running', destination: { name: 'dest' },
      gains: [], sources: [],
      createGain() { const g = { gain: { value: 0 }, _out: null, connect(d) { this._out = d; return d; } }; this.gains.push(g); return g; },
      createMediaElementSource(el) {
        if (opts.throwMedia) throw new Error('media-source-failed');
        const s = { el, _out: null, connect(d) { this._out = d; return d; } }; this.sources.push(s); return s;
      },
      resume() { this.state = 'running'; return Promise.resolve(); },
    };
    return c;
  }
  function loadVoice(opts) {
    opts = opts || {};
    VAudio.created = [];
    const winListeners = {};
    const state = { voice: opts.voice == null ? 50 : opts.voice };
    const inputNode = { name: 'limiter' };
    const vctx = opts.ctx === undefined ? fakeVoiceCtx(opts) : opts.ctx;
    const win = {};
    win.addEventListener = (t, f) => { (winListeners[t] = winListeners[t] || []).push(f); };
    win.removeEventListener = (t, f) => { winListeners[t] = (winListeners[t] || []).filter((x) => x !== f); };
    win.Audio = VAudio;
    win.navigator = { userActivation: { isActive: false } };
    win.ClawVoiceManifest = { ids: ['rina_02', 'rina_03', 'paco_01', 'ethan_04', 'rina_06'] };
    win.ClawTown = { game: { state: { mute: false } } };
    let audio = null;
    if (opts.noAudio !== true) {
      audio = {
        enabled: true, ctx: vctx, limiter: inputNode, voiceInput() { return inputNode; },
        duckCalls: [], duck(v) { this.duckCalls.push(v); },
        setCalls: [],
        getVolume(ch) { if (opts.legacyAudio) return undefined; return state[ch]; },
        setVolume(ch, v) {
          this.setCalls.push([ch, v]);
          state[ch] = v;
          const ev = { type: 'claw:volume', detail: { channel: ch, value: v, volumes: Object.assign({}, state) } };
          (winListeners['claw:volume'] || []).forEach((f) => f(ev));
          return v;
        },
      };
      if (opts.noCtx) audio.ctx = null;
      win.ClawAudio = audio;
    }
    win.window = win;
    const ctx = { window: win, Audio: VAudio, setTimeout, clearTimeout, Promise, Date, Math, console, Object, Array, String, Number, isFinite, Error };
    vm.createContext(ctx);
    vm.runInContext(read('js/voice.js'), ctx);
    return { win, voice: win.ClawVoice, audio, vctx, state, winListeners, inputNode };
  }

  /* 2-1) 라우팅 성공 — 0 ~ 2.0 증폭, player.volume = 1.0 고정 */
  const A = loadVoice({ voice: 50 });
  const V = A.voice;
  ['DEBOUNCE_MS', 'play', 'playSrc', 'stop', 'srcFor', 'isValidId', 'available', 'isMuted', 'pending', 'current', 'playing', 'unlocked', 'lastError'].forEach((k) =>
    ok(k in V, '기존 ClawVoice 공개 API 유지: ' + k));
  ok(typeof V.getVolume === 'function' && typeof V.setVolume === 'function', 'ClawVoice getVolume/setVolume 추가');
  eq(V.getVolume(), 50, '성우 기본 볼륨 50');

  A.winListeners['pointerdown'][0]();
  await sleep(5);
  const player = VAudio.created[0];
  ok(!!player, '단일 <audio> 생성');
  eq(player.crossOrigin, 'anonymous', 'player.crossOrigin = anonymous');
  eq(V.unlocked, true, '첫 제스처 unlock');

  eq(V.play('rina_02'), true, 'play(rina_02)');
  await sleep(200);
  eq(A.vctx.sources.length, 1, 'createMediaElementSource 1회 연결');
  eq(A.vctx.gains.length, 1, 'voiceGain 1개 생성');
  const vg = A.vctx.gains[0];
  near(vg.gain.value, 1.0, '볼륨 50 → voiceGain 1.0');
  eq(player.volume, 1.0, '라우팅 시 player.volume = 1.0 고정');
  ok(vg._out === A.inputNode, 'voiceGain → ClawAudio 리미터 입력');
  eq(A.audio.duckCalls[A.audio.duckCalls.length - 1], true, '재생 중 duck(true)');

  V.setVolume(100);
  eq(A.state.voice, 100, 'ClawVoice.setVolume(100) → ClawAudio.setVolume(voice,100) 위임');
  near(vg.gain.value, 2.0, '볼륨 100 → voiceGain 2.0× 부스트');
  eq(player.volume, 1.0, '100 에서도 player.volume = 1.0 유지');
  eq(A.vctx.sources.length, 1, '볼륨 변경 시 재연결 없음 (1회만)');

  V.setVolume(25);
  near(vg.gain.value, 0.5, '볼륨 25 → voiceGain 0.5');
  eq(V.getVolume(), 25, 'getVolume 25');

  /* 2-2) 볼륨 0 — 재생 스킵 · 덕킹 스킵 · 재생 중 0 이면 정지 */
  V.setVolume(0);
  near(vg.gain.value, 0, '볼륨 0 → voiceGain 0');
  eq(V.current, null, '재생 중 0 으로 내리면 현재 대사 정지');
  eq(A.audio.duckCalls[A.audio.duckCalls.length - 1], false, '볼륨 0 → duck(false)');
  const callsBefore = player.playCalls;
  eq(V.play('rina_02'), false, '성우 볼륨 0 이면 play() = false');
  eq(V.pending, null, '성우 볼륨 0 이면 예약 없음');
  await sleep(180);
  eq(player.playCalls, callsBefore, '성우 볼륨 0 이면 재생 요청 없음');
  eq(A.audio.duckCalls[A.audio.duckCalls.length - 1], false, '볼륨 0 재생 시도에도 duck(true) 없음');

  V.setVolume(50);
  eq(V.play('rina_02'), true, '볼륨 복귀 후 재생');
  await sleep(200);
  near(vg.gain.value, 1.0, '복귀 50 → 1.0');
  eq(A.audio.duckCalls[A.audio.duckCalls.length - 1], true, '복귀 후 duck(true)');
  V.stop();

  /* 2-3) 라우팅 실패 → 요소 볼륨 폴백 (조용히) */
  const B = loadVoice({ throwMedia: true, voice: 100 });
  const VB = B.voice;
  VB.play('rina_02');
  await sleep(200);
  const pb = VAudio.created[0];
  eq(VB.current, 'rina_02', '라우팅 실패에도 재생은 진행');
  eq(VB.routed, false, '라우팅 실패 → routed false');
  eq(pb.volume, 1.0, '폴백 100 → player.volume = min(1, 2.0) = 1.0');
  eq(VB.lastError, null, '폴백에도 오류 없음');
  VB.setVolume(25);
  near(pb.volume, 0.5, '폴백 25 → player.volume 0.5');
  VB.setVolume(50);
  near(pb.volume, 1.0, '폴백 50 → player.volume 1.0');
  VB.setVolume(0);
  eq(VB.play('rina_02'), false, '폴백에서도 볼륨 0 이면 재생 스킵');
  VB.stop();

  /* 2-4) 컨텍스트 자체가 없는 환경(구형·파일 프로토콜) — 라우팅 안 하고 폴백 */
  const Cn = loadVoice({ noCtx: true, voice: 100 });
  Cn.voice.play('rina_02');
  await sleep(200);
  eq(Cn.voice.current, 'rina_02', '컨텍스트 없어도 재생');
  eq(Cn.voice.routed, false, '컨텍스트 없음 → routed false');
  eq(VAudio.created[0].volume, 1.0, '컨텍스트 없음 폴백 100 → volume 1.0');
  Cn.voice.setVolume(25);
  near(VAudio.created[0].volume, 0.5, '컨텍스트 없음 폴백 25 → volume 0.5 (25/50)');

  /* 2-5) ClawAudio 가 없는 옛 환경 — 로컬 볼륨으로 동작 */
  const D = loadVoice({ noAudio: true });
  eq(D.voice.getVolume(), 50, 'ClawAudio 없이 기본 50');
  D.voice.setVolume(100);
  eq(D.voice.getVolume(), 100, '로컬 setVolume 100');
  eq(D.voice.routed, false, 'ClawAudio 없음 → routed false');
  D.voice.play('rina_02');
  await sleep(200);
  eq(D.voice.current, 'rina_02', 'ClawAudio 없이도 재생');
  eq(VAudio.created[0].volume, 1.0, '로컬 100 → 요소 volume 1.0 (최대)');
  D.voice.setVolume(25);
  near(VAudio.created[0].volume, 0.5, '로컬 25 → 요소 volume 0.5 (25/50)');
  n++; console.log('  ✓ voice.js 성우 볼륨 라우팅·폴백·0 스킵 검증');
}

/* =========================================================
   3) index.html · game.js · CSS · i18n-en.js
   ========================================================= */
console.log('\n[3] UI · game.js · CSS · EN 번역');
{
  const idx = read('index.html');
  const start = idx.indexOf('<dialog id="settingsSheet"');
  const end = idx.indexOf('</dialog>', start);
  const sheet = idx.slice(start, end);
  eq((sheet.match(/type="range"/g) || []).length, 3, 'settingsSheet 안 range 슬라이더 3개');
  ['volBgm', 'volSfx', 'volVoice'].forEach((id) => {
    ok(new RegExp('id="' + id + '"[^>]*min="0"[^>]*max="100"[^>]*step="5"[^>]*value="50"').test(sheet), '슬라이더 ' + id + ' — 0~100 step 5 기본 50');
    ok(sheet.includes('for="' + id + '"') && sheet.includes('id="' + id + 'Val"'), id + ' 라벨·출력 연결');
  });
  ok(sheet.includes('사운드 조절'), '사운드 조절 제목');
  ok(sheet.includes('배경음악') && sheet.includes('효과음') && sheet.includes('성우 목소리'), '3채널 라벨');
  ok(sheet.includes('0 끄기 · 50 기본 · 100 더 크게'), '눈금 안내 문구');
  ok(sheet.includes('id="svReset"') && sheet.includes('기본값 (50)'), '기본값(50) 초기화 버튼');
  ok(sheet.includes('🔊'), '🔊 아이콘');
  ok(sheet.includes('class="sv-card"'), '크림 카드 박스 sv-card');

  /* 캐시버스터 SoundVol1 (game-shell.css 는 2026-12-25 Seasons1 계절 배경 배포로 갱신) */
  [
    ['css/game-shell.css', 'Seasons1'], ['js/i18n-en.js', 'TicketsArt1'], ['js/audio.js', 'SoundVol1'],
    ['js/voice.js', 'SoundVol1'], ['js/game.js', 'MineP3Live1'],
  ].forEach(([f, v]) => {
    ok(new RegExp(f.replace(/[.]/g, '\\.').replace(/\//g, '\\/') + '\\?v=' + v).test(idx), '캐시버스터 ' + v + ' ' + f);
  });
  ok(/js\/feature-guides\.js\?v=VoiceFix1/.test(idx) && /js\/encounter\.js\?v=MineRebal1/.test(idx), '변경 없는 feature-guides 는 VoiceFix1 유지 · encounter 는 MineRebal1 (리나 대사)');

  /* game.js 배선 */
  const gs = read('js/game.js');
  ok(/function renderVolumeUI\(\)/.test(gs) && /function setSoundVolume\(ch, val, preview\)/.test(gs) && /function resetSoundVolumes\(\)/.test(gs),
    'game.js 볼륨 UI 함수 3개');
  ok(/input\.addEventListener\('input', function\(\)\{ setSoundVolume\(ch, input\.value, false\); \}\)/.test(gs), '슬라이더 input → 즉시 반영');
  ok(/input\.addEventListener\('change', function\(\)\{ setSoundVolume\(ch, input\.value, ch === 'sfx'\); \}\)/.test(gs), '슬라이더 change → sfx 미리듣기');
  ok(/if\(preview && ch === 'sfx' && out > 0 && SND\.enabled\) SND\.play\('tap'\)/.test(gs), '효과음 change 시에만 tap 미리듣기 · 음소거/0 이면 안 냄');
  ok(/if\(ch === 'bgm' && out > 0 && wasBgmOff\)\{[\s\S]*?S\.bgm = true;[\s\S]*?SND\.setBgm\(true\);/.test(gs), 'BGM OFF 상태에서 슬라이더 >0 → 자동 ON');
  ok(window_has(gs, "window.addEventListener('claw:volume', renderVolumeUI)"), 'claw:volume 이벤트로 UI 동기화');
  ok(gs.includes("if(v <= 0) return I18n.t('끄기');") && gs.includes("if(v === 50) return I18n.t('기본 (50)');") && /return String\(v\);/.test(gs),
    '표시 값 — 0 끄기 · 50 기본 (50) · 그 외 숫자');
  ok(gs.includes("if($('svReset')) $('svReset').addEventListener('click', resetSoundVolumes);"), '기본값(50) 버튼 연결');

  /* CSS */
  const css = read('css/game-shell.css');
  ok(css.includes('.sv-card') && css.includes('.sv-range::-webkit-slider-thumb') && css.includes('.sv-range::-moz-range-thumb'), '핑크 트랙·둥근 썸 커스텀 스타일');
  ok(/#settingsSheet\s*\{[^}]*overflow-y:\s*auto/.test(css), 'settingsSheet 세로 스크롤');
  ok(/@media \(max-width: 340px\)[\s\S]*?\.sv-row\s*\{/.test(css), '320px 대응 미디어쿼리');

  /* i18n EN 누락 0 */
  const ictx = { window: {} };
  vm.createContext(ictx);
  vm.runInContext(read('js/i18n-en.js'), ictx);
  const EN = ictx.window.I18N_EN;
  const flat = {};
  (function walk(o) {
    for (const k of Object.keys(o)) {
      if (k === 'meta') continue;
      const v = o[k];
      if (typeof v === 'string') { if (v) flat[k] = v; } else if (v && typeof v === 'object') walk(v);
    }
  })(EN);
  const keys = ['사운드 조절', '배경음악', '배경음악 볼륨', '효과음', '효과음 볼륨', '성우 목소리', '성우 목소리 볼륨',
    '끄기', '기본 (50)', '기본값 (50)', '0 끄기 · 50 기본 · 100 더 크게'];
  const miss = keys.filter((k) => !flat[k] || /[가-힣]/.test(flat[k]));
  eq(miss.length, 0, 'EN 번역 누락 0 (' + (miss.join(' | ') || '없음') + ')');
  ok(EN.meta.total === 4223 && EN.meta.filled === 3904, 'i18n meta 갱신 4223/3904 (TicketsArt1)');
  n++; console.log('  ✓ UI·CSS·EN 번역·캐시버스터 검증');
}

function window_has(src, text) { return src.indexOf(text) >= 0; }

console.log('\n🔊 test-sound-volume: ' + n + ' checks OK');
})().catch((e) => { console.error('\n검증 실패:', e && e.stack || e); process.exitCode = 1; });
