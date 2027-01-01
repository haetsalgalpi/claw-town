/* 🎙️ VoiceFix1 — 성우 더빙 79/79 전원 연결 · 누락 가이드 · 모바일 재생 안정화 · 인카운터 확장/페이싱 검증
 *   2026-12-31 VoiceTrim1 — 감탄사 3종 제거(79/79 · 대체 추임새로 연결)
 *
 * 실행: node scripts/test-voice-coverage.cjs
 *
 * 검증 구분
 *   1) 79개 mp3 == manifest 79개 == JS 참조 고유 ID 79개 (미사용 0 · 깨진 참조 0)
 *   2) feature-guides.js — events=rina_09, diner=rina_06, mine=paco_10 (복원·다시 보기 포함)
 *   3) ClawVoice — 공개 API 유지 · 단일 <audio> 재사용 · 첫 제스처 무음 unlock · 연타 취소 ·
 *      토큰 무시 · 음소거 · duck · stop 후 src 유지 · 오류 조용히 기록(lastError)
 *   4) encounter.js — 상점(myroom-interior)·도감(dex)·이벤트(events) 화면 · 90종 확장(각 30종) +
 *      뽑기 성공 반응 12종 · KO/EN 번역 누락 0 · 15분 쿨다운 · 하루 상한 2~3 ·
 *      claw:doll-won 5분 쿨다운 · 30초 겹침 가드 · 하루 상한 4회 · ResidentTour/대화/모달 차단
 *   5) index.html 캐시버스터 VoiceFix1 · VoiceTrim1
 *
 * 실제 기기 스피커 재생·자동재생 정책 체감은 검증하지 않는다(모의 Audio 로 동작만 확인).
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0;
(async () => {
const ok = (c, m) => { assert.ok(c, m); n++; console.log('  ✓ ' + m); };
const eq = (a, b, m) => { assert.strictEqual(a, b, m + ' (got ' + a + ', want ' + b + ')'); n++; console.log('  ✓ ' + m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* =========================================================
   1) 79/79 완전 연결 감사
   ========================================================= */
console.log('\n[1] 성우 음성 79/79 완전 연결');
{
  const mp3s = [];
  for (const npc of ['rina', 'paco', 'ethan']) {
    for (const f of fs.readdirSync(path.join(ROOT, 'assets/voices', npc))) {
      if (f.endsWith('.mp3')) mp3s.push(f.replace(/\.mp3$/, ''));
    }
  }
  const manifestSrc = read('assets/voices/manifest.js');
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(manifestSrc, ctx);
  const ids = ctx.window.ClawVoiceManifest.ids;
  eq(mp3s.length, 79, 'assets/voices mp3 79개');
  eq(ids.length, 79, 'manifest.js 79개');
  assert.strictEqual(mp3s.slice().sort().join(','), Array.from(ids).slice().sort().join(','), 'mp3 목록 == manifest 목록');
  const js = fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js'))
    .map((f) => read('js/' + f)).join('\n');
  const refs = new Set([...js.matchAll(/(?:rina|paco|ethan)_(?:\d{2}|sfx_[a-z0-9]+)/g)].map((m) => m[0]));
  const unused = ids.filter((id) => !refs.has(id));
  const broken = [...refs].filter((id) => !ids.includes(id));
  eq(unused.length, 0, '미사용 음성 0개 (' + (unused.join(',') || '없음') + ')');
  eq(broken.length, 0, '깨진 참조 0개 (' + (broken.join(',') || '없음') + ')');
  const used = ids.filter((id) => refs.has(id));
  eq(used.length, 79, 'JS 에서 참조하는 고유 ID 79개 == manifest 79개');
}

/* =========================================================
   2) feature-guides.js — events / diner / mine 누락 더빙 + 포커스
   ========================================================= */
console.log('\n[2] feature-guides.js — 누락 본편 더빙 3곳');
{
  const fg = read('js/feature-guides.js');
  ok(/'events':\s*\[\s*\['secret', '쉿, 소원은 비밀이야! 네 소원, 꼭 이루어질 거야!', 'rina_09'\]/.test(fg), 'events 첫 줄 = rina_09 문장 1:1');
  ok(fg.includes("['point', '여기서 하루 한 번 공짜로 빌 수 있어. 한국 시간으로 밤 12시가 되면 또 빌 수 있대!']"), 'events 둘째 줄 분리');
  ok(/'diner':\s*\[\s*\['hug', '킁킁, 맛있는 냄새! 난 놀러 가기 전에 여기서 밥부터 먹어\.', 'rina_06'\]/.test(fg), 'diner 첫 줄 = rina_06 문장 1:1');
  ok(fg.includes("['hug', '음식마다 다른 효과가 15분 동안 이어지거든!']"), 'diner 둘째 줄 분리');
  ok(fg.includes("case 'diner': return $(index >= 2 ? '#screen-diner .choice.work' : '#screen-diner .choice.guest');"),
    'diner 포커스: index 0·1 손님 / index 2 알바');
  ok(!fg.includes('lines[0][2] = null') && !fg.includes('lines[0][1] = I18n.t('), 'mine 첫 줄 더빙(paco_10)을 떼지 않는다');
  ok(fg.includes("['guide', '자, 세 친구가 기다리는구나. 블록 파괴, 회복, 원석 추가, 층 복귀까지 재능은 열두 가지란다. 함께 갈 인형을 골라 볼까?', 'paco_10']"),
    'mine 첫 줄 문구 + paco_10 유지');

  /* 실제 VM 실행 — events / diner / mine(복원·다시 보기)에서 NpcDialogue 로 넘어가는 줄 확인 */
  const handlers = {};
  const els = {};
  const node = (id) => els[id] || (els[id] = { id, open: false, onclick: null });
  const captured = [];
  const win = {
    ClawTown: { game: { state: { featureGuides: {} }, writeProfile: () => true, toast() {} } },
    NpcDialogue: { busy: false, show(actor, key, lines, done) { captured.push({ actor, key, lines, done }); return true; } },
    I18n: { t: (s) => s },
    Paco: { actor: { id: 'paco', name: '파코' } },
    MineScreen: { ui: { party: [] }, state: { over: false } },
    ClawCloud: { account: { id: 'tester' } },
  };
  const document = {
    querySelector(sel) {
      if (sel === '#mnPanel') return node('mnPanel');
      if (sel === '#mnPanelTutorial') return node('mnPanelTutorial');
      if (sel === '#mnTutorial') return node('mnTutorial');
      if (sel === '#mnGuide') return node('mnGuide');
      return null;
    },
    addEventListener(t, f) { (handlers[t] = handlers[t] || []).push(f); },
  };
  const ctx = { window: win, document, ClawTown: win.ClawTown, NpcDialogue: win.NpcDialogue,
    I18n: win.I18n, Paco: win.Paco, MineScreen: win.MineScreen, ClawCloud: win.ClawCloud, Object, Array, Number, String, Math, console };
  ctx.window = win;
  vm.createContext(ctx);
  vm.runInContext(fg, ctx);

  const fireScreen = (name) => handlers['claw:screen'].forEach((f) => f({ detail: { name } }));
  fireScreen('events');
  fireScreen('diner');
  assert.strictEqual(captured.length, 2, 'events·diner 가이드 표시');
  eq(captured[0].key, 'guide-events', 'events 가이드 키');
  eq(captured[0].lines[0][2], 'rina_09', 'events 첫 줄 음성 rina_09');
  eq(captured[0].lines.length, 2, 'events 2줄');
  eq(captured[1].key, 'guide-diner', 'diner 가이드 키');
  eq(captured[1].lines[0][2], 'rina_06', 'diner 첫 줄 음성 rina_06');
  eq(captured[1].lines.length, 3, 'diner 3줄');
  captured.length = 0;

  win.FeatureGuides.mine();                 /* 탐험 복원/첫 안내 (!practice) — mine.js 가 부르는 경로 */
  assert.strictEqual(captured.length, 1, 'mine 첫 안내 표시');
  eq(captured[0].key, 'guide-mine', 'mine 가이드 키');
  eq(captured[0].lines[0][2], 'paco_10', 'mine 첫 줄 음성 paco_10 유지 (복원 상태)');
  ok(captured[0].lines[0][1].indexOf('자, 세 친구가 기다리는구나') === 0, 'mine 첫 줄 원문 유지 (복원 상태)');
  captured.length = 0;

  /* 안내 다시 보기 (replay=true) */
  win.ClawTown.game.state.featureGuides = {};
  node('mnPanelTutorial').onclick();
  assert.strictEqual(captured.length, 1, 'mine 안내 다시 보기 표시');
  eq(captured[0].lines[0][2], 'paco_10', 'mine 안내 다시 보기(replay)에서도 paco_10');
  ok(captured[0].lines[0][1].indexOf('자, 세 친구가 기다리는구나') === 0, 'mine 다시 보기 첫 줄 원문 + paco_10 유지');
  n++; console.log('  ✓ feature-guides VM 실행 — events·diner·mine(복원/다시 보기) 더빙 확인');
}

/* =========================================================
   3) js/voice.js — 모바일 재생 안정화 (모의 Audio)
   ========================================================= */
console.log('\n[3] ClawVoice — 단일 <audio>·언락·연타 취소·음소거·duck');
{
  function loadVoice() {
    const listeners = {};
    const created = [];
    class FakeAudio {
      constructor() {
        created.push(this);
        this.src = ''; this.preload = ''; this.paused = true; this.muted = false; this.currentTime = 0;
        this.evt = {}; this.playCalls = 0; this.pauseCalls = 0; this._playImpl = null; this.attrs = {};
      }
      addEventListener(t, f) { (this.evt[t] = this.evt[t] || []).push(f); }
      removeEventListener(t, f) { this.evt[t] = (this.evt[t] || []).filter((x) => x !== f); }
      setAttribute(k, v) { this.attrs[k] = v; }
      removeAttribute(k) { delete this.attrs[k]; }
      play() {
        this.playCalls++; this.paused = false; this.lastMuted = this.muted;
        if (this._playImpl) return this._playImpl(this);
        return Promise.resolve();
      }
      pause() { this.paused = true; this.pauseCalls++; }
      emit(t) { (this.evt[t] || []).slice().forEach((f) => f()); }
    }
    const win = {
      addEventListener(t, f, o) { (listeners[t] = listeners[t] || []).push({ f, o }); },
      removeEventListener(t, f) { listeners[t] = (listeners[t] || []).filter((x) => x.f !== f); },
      Audio: FakeAudio,
      ClawVoiceManifest: { ids: ['rina_02', 'rina_03', 'paco_01', 'ethan_04', 'rina_06'] },
      navigator: { userActivation: { isActive: false } },
      ClawTown: { game: { state: { mute: false } } },
      ClawAudio: { enabled: true, duckCalls: [], duck(v) { this.duckCalls.push(v); } },
    };
    win.window = win;
    const ctx = { window: win, Audio: FakeAudio, setTimeout, clearTimeout, Promise, Date, Math, console, Object, Array, String, Number };
    vm.createContext(ctx);
    vm.runInContext(read('js/voice.js'), ctx);
    return { win, created, listeners, voice: win.ClawVoice };
  }

  const A = loadVoice();
  const V = A.voice;
  ['DEBOUNCE_MS', 'play', 'playSrc', 'stop', 'srcFor', 'isValidId', 'available', 'isMuted'].forEach((k) =>
    ok(k in V, '공개 API 유지: ' + k));
  eq(V.DEBOUNCE_MS, 150, 'DEBOUNCE_MS = 150');
  eq(V.pending, null, '초기 pending 없음');
  eq(V.srcFor('rina_02'), 'assets/voices/rina/rina_02.mp3', 'srcFor 경로 규칙 유지');

  /* 3-1) 첫 사용자 제스처 → 무음 WAV 로 1회 unlock (아직 오류 없음) */
  const gesture = A.listeners['pointerdown'][0];
  ok(gesture && gesture.o && gesture.o.capture === true && gesture.o.passive === true && gesture.o.once === false,
    '제스처 리스너 옵션 { once:false, passive:true, capture:true }');
  gesture.f();
  eq(A.created.length, 1, 'unlock 시 <audio> 1개만 생성');
  const player = A.created[0];
  ok(/^data:audio\/wav;base64,/.test(player.src), 'unlock 소스 = data:audio/wav (무음 1샘플)');
  eq(player.lastMuted, true, 'unlock 재생은 muted');
  await sleep(5);
  eq(V.unlocked, true, '제스처 후 unlocked = true');
  eq(A.listeners['pointerdown'].length, 0, 'unlock 성공 시 제스처 리스너 해제');

  /* 3-2) 150ms 디바운스 + 단일 <audio> 재사용 */
  eq(V.play('rina_02'), true, 'play(rina_02) 요청');
  eq(V.pending, 'rina_02', 'pending = rina_02');
  await sleep(60);
  ok(!/rina_02\.mp3$/.test(player.src), '60ms 시점엔 아직 재생 전');
  await sleep(160);
  eq(V.pending, null, '150ms 뒤 pending 해제');
  ok(/rina_02\.mp3$/.test(player.src), '같은 <audio> 로 rina_02 재생');
  eq(A.created.length, 1, '새 Audio 를 만들지 않고 재사용 (총 1개)');
  eq(V.current, 'rina_02', 'current = rina_02');
  eq(V.playing, true, 'playing = true');
  eq(A.win.ClawAudio.duckCalls[A.win.ClawAudio.duckCalls.length - 1], true, '재생 중 duck(true)');

  /* 3-3) 연타 — 마지막 줄만 재생 */
  V.play('rina_02'); V.play('rine_99x'); V.play('ethan_04');
  eq(V.pending, 'ethan_04', '연타 뒤 pending = 마지막 줄');
  await sleep(220);
  ok(/ethan_04\.mp3$/.test(player.src), '연타 뒤 마지막 줄만 재생');
  eq(A.created.length, 1, '여전히 단일 <audio>');

  /* 3-4) 늦게 끝난 이전 play() 가 새 줄을 건드리지 않는다(토큰) */
  let resolveOld;
  player._playImpl = () => new Promise((res) => { resolveOld = res; });
  V.play('rina_02');
  await sleep(200);
  eq(V.current, 'rina_02', '이전 줄 시작');
  player._playImpl = null;
  V.play('paco_01');
  await sleep(200);
  eq(V.current, 'paco_01', '새 줄이 이어받음');
  resolveOld();
  await sleep(10);
  eq(player.paused, false, '늦게 끝난 이전 play() 가 새 줄을 pause 하지 않는다');
  eq(V.current, 'paco_01', '새 줄 current 유지');

  /* 3-5) ended → current 해제 + duck(false) */
  player.emit('ended');
  eq(V.current, null, 'ended 뒤 current 없음');
  eq(V.playing, false, 'ended 뒤 playing false');
  eq(A.win.ClawAudio.duckCalls[A.win.ClawAudio.duckCalls.length - 1], false, 'ended 뒤 duck(false)');

  /* 3-6) stop() 은 src 를 지우지 않는다 (잠금 해제 유지) */
  V.play('rina_02');
  await sleep(200);
  const srcBefore = player.src;
  V.stop();
  eq(player.paused, true, 'stop() pause');
  eq(player.currentTime, 0, 'stop() currentTime 0');
  eq(player.src, srcBefore, 'stop() 후에도 src 유지 (removeAttribute 없음)');
  eq(V.current, null, 'stop() 뒤 current 없음');
  eq(V.pending, null, 'stop() 뒤 pending 없음');
  eq(A.win.ClawAudio.duckCalls[A.win.ClawAudio.duckCalls.length - 1], false, 'stop() 뒤 duck(false)');

  /* 3-7) 음소거 */
  A.win.ClawTown.game.state.mute = true;
  eq(V.play('rina_02'), false, '음소거 시 play()=false');
  eq(V.pending, null, '음소거 시 예약 없음');
  await sleep(180);
  eq(player.src, srcBefore, '음소거 시 재생 요청 없음');
  A.win.ClawTown.game.state.mute = false;

  /* 3-8) 거부 오류는 조용히 lastError 로만 기록 */
  player._playImpl = () => Promise.reject({ name: 'NotAllowedError' });
  V.play('rina_06');
  await sleep(200);
  eq(V.lastError, 'NotAllowedError', '재생 거부 → lastError = NotAllowedError');
  eq(V.current, null, '거부된 줄은 current 해제');
  player._playImpl = null;

  /* 3-9) 유저 제스처 안(userActivation.isActive)에서는 150ms 기다리지 않고 즉시 재생 */
  A.win.navigator.userActivation.isActive = true;
  V.play('rina_02');
  eq(V.pending, null, '제스처 안에서는 debounce 예약 없이 즉시');
  ok(/rina_02\.mp3$/.test(player.src), '제스처 안에서 곧바로 같은 <audio> 재생');
  A.win.navigator.userActivation.isActive = false;
  V.stop();

  /* 3-10) unlock 실패 시 리스너를 남기고 다음 제스처에서 재시도 */
  const B = loadVoice();
  B.win.Audio.prototype._origPlay = B.win.Audio.prototype.play;
  const failOnce = { fail: true };
  B.win.Audio.prototype.play = function () {
    if (failOnce.fail) { failOnce.fail = false; return Promise.reject({ name: 'NotAllowedError' }); }
    return Promise.resolve();
  };
  B.listeners['touchstart'][0].f();
  await sleep(5);
  eq(B.voice.unlocked, false, 'unlock 실패 시 unlocked 유지 false');
  ok(B.listeners['touchstart'].length > 0, 'unlock 실패 시 다음 제스처를 위해 리스너 유지');
  B.listeners['touchstart'][0].f();
  await sleep(5);
  eq(B.voice.unlocked, true, '다음 제스처에서 unlock 재시도 성공');
  eq(B.created.length, 1, '재시도도 같은 <audio> 1개');
  n++; console.log('  ✓ voice.js 모의 Audio 검증 (단일 요소·언락·디바운스·토큰·mute·duck·lastError)');
}

/* =========================================================
   4) encounter.js — 확장 화면·대사·KO/EN·페이싱·뽑기 성공 반응
   ========================================================= */
console.log('\n[4] encounter.js — 90종 확장 · 9개 화면 · 페이싱 · claw:doll-won');
{
  const handlers = {};
  const npc = {
    busy: false,
    shown: [],
    show(actor, key, lines, done) {
      if (this.busy) return false;
      this.busy = true;
      this.shown.push({ actor, key, lines, done });
      return true;
    },
    dismiss() { this.busy = false; },
  };
  const state = {};
  let activeScreen = 'myroom-interior';
  let modalOpen = false;
  let tourActive = false;
  let saves = 0;
  const document = {
    hidden: false,
    addEventListener(t, f) { (handlers[t] = handlers[t] || []).push(f); },
    getElementById(id) {
      const name = id.startsWith('screen-') ? id.slice(7) : null;
      if (name === activeScreen) return { classList: { contains: (c) => c === 'active' } };
      return null;
    },
    querySelector(sel) {
      if (sel === '.modal:not(.hidden):not([aria-hidden="true"])') return modalOpen ? {} : null;
      if (sel === '#townGuide[open], dialog[open]') return null;
      if (sel === '#screen-myroom-visit.active') return null;
      if (sel === '#screen-room.active') return activeScreen === 'room' ? {} : null;
      if (sel === '#wishHero.wishing') return null;
      if (sel === '.screen.active [data-shot-running]') return null;
      return null;
    },
    querySelectorAll() { return []; },
  };
  const win = {
    ClawTown: { game: { state, phase: 'idle', writeProfile() { saves++; return true; } } },
    NpcDialogue: npc,
    ResidentTour: { active: () => tourActive },
    ClawCloud: { account: null },
    sessionStorage: { getItem: () => '1' },
    ClawTownGuide: { pending: () => false },
    I18n: { t: (s) => s },
  };
  win.window = win;
  const ctx = { window: win, document, sessionStorage: win.sessionStorage, setTimeout, clearTimeout, Date, Math, Intl, Promise, console, Object, Array, Number, String };
  vm.createContext(ctx);
  vm.runInContext(read('js/encounter.js'), ctx);
  const E = win.ClawEncounter;

  /* 4-1) 화면·대사 풀 */
  ['map', 'lobby', 'diner', 'garden', 'workshop', 'myroom', 'myroom-interior', 'dex', 'events'].forEach((s) =>
    ok(E.screens.includes(s), '대상 화면 포함: ' + s));
  ['mine', 'potato', 'sandwich', 'dish'].forEach((s) =>
    ok(!E.screens.includes(s), '집중 방해 화면 제외: ' + s));
  eq(E.entries.length, 90, '일반 인카운터 대사 90종');
  const perNpc = { rina: 0, paco: 0, ethan: 0 };
  E.entries.forEach((x) => perNpc[x.npc]++);
  eq(perNpc.rina, 30, '리나 30종'); eq(perNpc.paco, 30, '파코 30종'); eq(perNpc.ethan, 30, '에단 30종');
  eq(E.wonEntries.length, 12, '뽑기 성공 반응 12종 (리나 8 · 파코 2 · 에단 2)');
  ['myroom-interior', 'dex', 'events'].forEach((s) => {
    const pool = E.entries.filter((x) => x.screen === s);
    ok(pool.length >= 8, '새 화면 ' + s + ' 대사 ' + pool.length + '종');
  });
  const ids = E.entries.concat(E.wonEntries).map((x) => x.id);
  eq(new Set(ids).size, ids.length, '대사 ID 중복 없음');
  /* 같은 화면 안에서 같은 음성이 두 번 나오지 않는다 */
  const byScreen = {};
  E.entries.forEach((x) => { (byScreen[x.screen] = byScreen[x.screen] || []).push(x.voice); });
  const dupInScreen = [];
  Object.keys(byScreen).forEach((s) => {
    const seen = {};
    byScreen[s].forEach((v) => { if (v && seen[v]) dupInScreen.push(s + ':' + v); seen[v] = 1; });
  });
  eq(dupInScreen.length, 0, '같은 화면 안 음성 겹침 0 (' + (dupInScreen.join(',') || '없음') + ')');

  /* 4-2) KO/EN 번역 누락 0 */
  const ictx = { window: {} };
  vm.createContext(ictx);
  vm.runInContext(read('js/i18n-en.js'), ictx);
  const EN = ictx.window.I18N_EN;
  const flat = {};
  (function walk(o) {
    for (const k of Object.keys(o)) {
      if (k === 'meta') continue;
      const v = o[k];
      if (typeof v === 'string') { if (v) flat[k] = v; }
      else if (v && typeof v === 'object') walk(v);
    }
  })(EN);
  const missing = [];
  E.entries.concat(E.wonEntries).forEach((x) => { if (!flat[x.text] || /[가-힣]/.test(flat[x.text])) missing.push(x.text); });
  if (!flat['뽑기 성공!'] || /[가-힣]/.test(flat['뽑기 성공!'])) missing.push('뽑기 성공!');
  eq(missing.length, 0, '인카운터 대사 KO/EN 번역 누락 0 (' + (missing.slice(0, 3).join(' | ') || '없음') + ')');
  ['음식마다 다른 효과가 15분 동안 이어지거든!', '여기서 하루 한 번 공짜로 빌 수 있어. 한국 시간으로 밤 12시가 되면 또 빌 수 있대!'].forEach((k) =>
    ok(flat[k] && !/[가-힣]/.test(flat[k]), '가이드 새 문장 EN 번역: ' + k.slice(0, 18) + '…'));

  /* 4-3) 일반 인카운터 — 15분 쿨다운 · 하루 상한 2~3 · 새 화면 표시 */
  activeScreen = 'myroom-interior';
  const e1 = E.attempt('myroom-interior', { force: true });
  assert(e1, '상점 첫 인카운터 표시');
  eq(e1.screen, 'myroom-interior', '상점 인카운터 선택');
  const t1 = E.today();
  eq(t1.shown, 1, '첫 표시 shown=1');
  ok(t1.cap === 2 || t1.cap === 3, '하루 상한은 2 또는 3 (' + t1.cap + ')');
  ok(t1.lastAt > 0 && Math.abs(t1.lastAt - Date.now()) < 2000, 'lastAt(epoch ms) 저장');
  npc.dismiss();
  eq(E.attempt('myroom-interior', { force: true }), null, '15분 쿨다운 미만이면 표시하지 않음');
  eq(state.encounter.shown, 1, '쿨다운 차단 시 횟수 소모 없음');
  /* 15분 경과 → 허용 */
  state.encounter.lastAt = Date.now() - 15 * 60 * 1000 - 50;
  state.encounter.cap = 3; state.encounter.shown = 1;
  activeScreen = 'dex';
  const e2 = E.attempt('dex', { force: true });
  assert(e2, '15분 경과 후 새 화면에서 허용');
  eq(e2.screen, 'dex', '도감 인카운터 선택');
  npc.dismiss();
  /* 이벤트 화면 */
  state.encounter.lastAt = 0;
  activeScreen = 'events';
  const e3 = E.attempt('events', { force: true });
  assert(e3 && e3.screen === 'events', '이벤트 화면 인카운터 표시');
  npc.dismiss();
  /* 하루 상한(3) */
  state.encounter.lastAt = 0; state.encounter.shown = 3;
  eq(E.attempt('events', { force: true }), null, '하루 상한 도달 시 표시 안 함');
  /* 날짜 변경: 횟수·seen 초기화, lastAt 쿨다운은 유지 */
  state.encounter.day = '2000-01-01';
  state.encounter.lastAt = Date.now() - 1000;
  const t2 = E.today();
  eq(t2.shown, 0, '날짜가 바뀌면 shown 초기화');
  ok(t2.cap === 2 || t2.cap === 3, '날짜가 바뀌면 상한 다시 뽑음 (' + t2.cap + ')');
  ok(Math.abs(t2.lastAt - (Date.now() - 1000)) < 2000, '날짜가 바뀌어도 lastAt 유지');
  npc.dismiss();
  eq(E.attempt('events', { force: true }), null, '날짜가 바뀌어도 15분 쿨다운은 이어진다');

  /* 4-4) 뽑기 성공 반응 — 5분 쿨다운 · 30초 가드 · 하루 4회 · 차단 조건 */
  delete state.encounter;
  state.got = {};
  activeScreen = 'room';
  npc.dismiss();
  const w1 = E.attemptDollWon({ force: true, isNew: false, stars: 1, name: '테스트' });
  assert(w1, '뽑기 성공 반응 표시');
  ok(E.wonEntries.includes(w1), 'WON 풀에서 선택');
  eq(npc.shown[npc.shown.length - 1].actor.badge, '뽑기 성공!', '배지 = 뽑기 성공!');
  const w0 = E.today();
  eq(w0.wonShown, 1, '성공 반응 wonShown=1 (일반 shown 과 분리)');
  eq(w0.shown, 0, '일반 인카운터 shown 은 소모되지 않음');
  ok(w0.wonLastAt > 0, 'wonLastAt 저장');
  npc.dismiss();
  eq(E.attemptDollWon({ force: true, isNew: true, stars: 4 }), null, '성공 반응 5분 쿨다운 미만 차단');
  /* 일반 인카운터 직후 30초 겹침 가드 */
  state.encounter.wonLastAt = 0; state.encounter.wonShown = 0;
  state.encounter.lastAnyAt = Date.now() - 5 * 1000;
  npc.dismiss();
  eq(E.attemptDollWon({ force: true, isNew: false, stars: 1 }), null, '일반 인카운터 직후 30초 안 겹침 차단');
  state.encounter.lastAnyAt = Date.now() - 31 * 1000;
  const w2 = E.attemptDollWon({ force: true, isNew: false, stars: 1 });
  assert(w2, '30초 지나면 성공 반응 허용');
  npc.dismiss();
  /* 5분 경과 후 허용 */
  state.encounter.wonLastAt = Date.now() - 5 * 60 * 1000 - 50;
  state.encounter.lastAnyAt = Date.now() - 31 * 1000;
  const w3 = E.attemptDollWon({ force: true, isNew: true, stars: 4 });
  assert(w3, '5분 경과 후 성공 반응 허용');
  npc.dismiss();
  /* 하루 상한 4회 */
  state.encounter.wonShown = 4; state.encounter.wonLastAt = 0; state.encounter.lastAnyAt = 0;
  eq(E.attemptDollWon({ force: true, isNew: false, stars: 1 }), null, '성공 반응 하루 상한 4회 차단');
  state.encounter.wonShown = 0; state.encounter.wonLastAt = 0; state.encounter.lastAnyAt = 0;
  npc.busy = true;
  eq(E.attemptDollWon({ force: true, isNew: true, stars: 3 }), null, '다른 대화 중이면 성공 반응 건너뜀');
  npc.busy = false;
  tourActive = true;
  eq(E.attemptDollWon({ force: true, isNew: true, stars: 3 }), null, 'ResidentTour 진행 중이면 성공 반응 건너뜀');
  tourActive = false;
  modalOpen = true;
  eq(E.attemptDollWon({ force: true, isNew: true, stars: 3 }), null, '열린 모달이 있으면 성공 반응 건너뜀');
  modalOpen = false;
  activeScreen = 'lobby';
  eq(E.attemptDollWon({ force: true, isNew: true, stars: 3 }), null, '뽑기방(room) 밖에서는 성공 반응 없음');
  activeScreen = 'room';

  /* 4-5) claw:doll-won 이벤트 → 짧은 딜레이 뒤 반응 */
  state.encounter.wonShown = 0; state.encounter.wonLastAt = 0; state.encounter.lastAnyAt = 0;
  state.encounter.show = 0; // no-op
  npc.busy = false;
  handlers['claw:doll-won'].forEach((f) => f({ detail: { force: true, isNew: true, stars: 4 } }));
  await sleep(80);
  ok(!npc.busy, '이벤트 직후에는 곧바로 띄우지 않는다(딜레이)');
  await sleep(520);
  ok(npc.busy, 'claw:doll-won 이벤트 → 잠시 뒤 성공 반응 표시');
  npc.dismiss();

  /* 4-6) 우선순위 보호 — 튜토리얼·온보딩 */
  tourActive = true;
  eq(E.blockReason(), 'tour', 'ResidentTour active → tour 차단');
  tourActive = false;
  win.sessionStorage.getItem = () => null;
  state.tries = 0; state.got = {}; state.shiftsCompleted = 0; state.potatoTotal = 0; state.sandwichShifts = 0; state.dollsSold = 0;
  eq(E.guestOnboarding(), true, '신규 게스트 온보딩 유지');
  eq(E.blockReason(), 'onboarding', '신규 게스트 차단 유지');
  win.sessionStorage.getItem = () => '1';
  eq(E.blockReason(), null, '환영 로그인 닫은 게스트는 통과');
  n++; console.log('  ✓ encounter.js 페이싱·뽑기 성공 반응·차단 조건 검증');
}

/* =========================================================
   4-7) js/game.js — 뽑기 성공 훅(claw:doll-won)
   ========================================================= */
console.log('\n[4-7] game.js — claw:doll-won 훅');
{
  const gs = read('js/game.js');
  ok(/function emitDollWon\(detail\)/.test(gs) && /new CustomEvent\('claw:doll-won'/.test(gs), 'emitDollWon — claw:doll-won 커스텀 이벤트 발행');
  ok(/var winReaction = null, winModalOpen = false;/.test(gs), 'winReaction · winModalOpen 상태');
  ok(/winReaction = reaction;\s*\n\s*openWinModal\(def, source, dup\);/.test(gs), '첫 획득은 결과 모달을 띄우고 반응을 예약');
  ok(/if\(winModalOpen && winReaction\)\{[\s\S]*?setTimeout\(function\(\)\{ emitDollWon\(reaction\); \}, 260\)/.test(gs), '결과 모달이 닫힌 뒤 260ms 뒤 알림');
  ok(/setTimeout\(function\(\)\{ emitDollWon\(reaction\); \}, 600\)/.test(gs), '중복 획득은 토스트 뒤 600ms 뒤 알림');
  ok(/var reaction = \{ id: def\.id, name: def\.name, stars: def\.stars, grade: def\.grade, isNew: had === 0, dup: !!dup, source: source \};/.test(gs),
    '반응 payload — isNew(had===0) · stars · grade');
  n++; console.log('  ✓ game.js 뽑기 성공 훅 정적 검증');
}

/* =========================================================
   5) index.html 캐시버스터 VoiceFix1 · VoiceTrim1
   ========================================================= */
console.log('\n[5] index.html 캐시버스터 VoiceFix1 · VoiceTrim1');
{
  const idx = read('index.html');
  ['js/voice.js'].forEach((f) => {
    ok(new RegExp(f.replace('.', '\\.') + '\\?v=SoundVol1').test(idx), '캐시버스터 SoundVol1: ' + f);
  });
  ok(/js\/game\.js\?v=ConfessDex1/.test(idx), '캐시버스터 ConfessDex1: js/game.js');
  ok(/js\/i18n-en\.js\?v=ConfessDex1/.test(idx), '캐시버스터 ConfessDex1: js/i18n-en.js');
  ok(/js\/encounter\.js\?v=VoiceTrim1/.test(idx), '캐시버스터 VoiceTrim1: js/encounter.js (감탄사 3종 제거·대체 추임새)');
  ok(/assets\/voices\/manifest\.js\?v=VoiceTrim1/.test(idx), '캐시버스터 VoiceTrim1: assets/voices/manifest.js');
  ['js/feature-guides.js'].forEach((f) => {
    ok(new RegExp(f.replace('.', '\\.') + '\\?v=VoiceFix1').test(idx), '캐시버스터 VoiceFix1 유지: ' + f);
  });
}

console.log('\n🎙️ test-voice-coverage: ' + n + ' checks OK');
})().catch((e) => { console.error('\n검증 실패:', e && e.stack || e); process.exitCode = 1; });
