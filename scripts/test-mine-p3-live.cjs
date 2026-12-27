#!/usr/bin/env node
/* scripts/test-mine-p3-live.cjs — 🚀 광산 60판 P3 라이브 (2026-12-26)
   클라이언트 RPC 연결 · 입장권 소모 ON(MINE_TICKETS_ENFORCED=true) · 우편 mineTickets 수령
   실행: node scripts/test-mine-p3-live.cjs
   · 게스트(비로그인): startStage 가 기기 입장권 1장 차감 · 0장이면 상점 안내 · begin 직접 호출은 차감 0
   · 로그인(mock ClawCloud): 허브 get_mine_tickets 동기화 → start_mine_stage_run 세션 → submit_mine_stage_run
     응답(별·최초 보상·XP·firstClear)을 기기 상태에 미러(로컬 이중 지급 0) · pushSave 는 응답 뒤 1회
   · 무한모드 start_mine_run: 부족('no ticket') 안내 + 상점 이동 · 성공 시 scoreSession 사용
   · 제출 실패: submitFailed · 로컬 보상 0(캔 원석만) · 크래시 0
   · MineLink.setTickets / 우편 reward_mine_tickets 정적 배선
*/
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

const store = {};
const noop = () => {};
const elCache = new Map();
function makeEl() {
  return {
    style: { setProperty: noop, removeProperty: noop }, dataset: {},
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    hidden: false, textContent: '', innerHTML: '', value: '', max: 0, open: false,
    showModal() { this.open = true; }, close() { this.open = false; },
    addEventListener: noop, removeEventListener: noop,
    querySelector: () => null, querySelectorAll: () => [], appendChild: noop, remove: noop,
    setAttribute: noop, getAttribute: () => null, closest: () => null, clientWidth: 0, clientHeight: 0
  };
}
const getEl = id => { if (!elCache.has(id)) elCache.set(id, makeEl()); return elCache.get(id); };

global.window = global;
global.document = {
  readyState: 'complete', addEventListener: noop, removeEventListener: noop, dispatchEvent: noop,
  getElementById: getEl, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => makeEl(), body: makeEl(), documentElement: makeEl(), activeElement: null
};
global.localStorage = {
  getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; }
};
global.CustomEvent = function (type, opts) { this.type = type; this.detail = opts && opts.detail; };
global.addEventListener = noop;
global.matchMedia = () => ({ matches: false });
Object.defineProperty(global, 'navigator', { value: { userAgent: '', vibrate: noop }, configurable: true, writable: true });
global.setInterval = fn => { try { fn(); } catch (e) {} return 0; };
global.clearInterval = noop;

const toasts = [], screens = [];
const gameApi = {
  state: { got: {}, coins: 0, mine: null, workshop: { stock: { cotton: 0, thread: 0, cloth: 0 }, revision: 0 } },
  toast: m => toasts.push(String(m)), sfx: noop, writeProfile: () => true,
  showScreen: name => screens.push(name), dollById: () => null,
  earnCoins(n) { this.state.coins += n; }, spendCoins(n) { this.state.coins -= n; }
};
global.ClawTown = { storage: { get: (k, d) => d, set: () => true, del: noop }, game: gameApi };
global.ClawCloud = null;
global.DollAwaken = null;
global.I18n = undefined;

require('../js/mine-data.js');
require('../js/mine-stages-data.js');
require('../js/mine-link.js');
require('../js/mine-score.js');
const D = global.MineData;
const MS = global.ClawMineStages;
const L = global.MineLink;

const mineSrc = read('js/mine.js');
const anchor = '  window.MineScreen = {';
ok(mineSrc.includes(anchor), 'MineScreen 앵커 존재');
const hooks = '  window.__MineTest = { begin: begin, finish: finish, restore: restore, checkpoint: checkpoint, refreshBag: refreshBag,\n' +
  '    showHub: showHub, showHubFor: showHubFor, renderHub: renderHub, startStage: startStage, startEndless: startEndless, selectHubTab: selectHubTab, switchToEndless: switchToEndless,\n' +
  '    syncTickets: syncTickets, applyServerTickets: applyServerTickets, submitStageRun: submitStageRun, paintHubTickets: paintHubTickets,\n' +
  '    S: S, U: U, D: D };\n' + anchor;
vm.runInThisContext(mineSrc.replace(anchor, hooks), { filename: 'js/mine.js' });
const T = global.__MineTest;
ok(!!T && typeof T.startStage === 'function', 'mine.js 로드 + 훅 노출');
const S = T.S, U = T.U;

const party = [], usedT = {};
Object.keys(D.TALENT_OF).forEach(id => {
  const k = D.TALENT_OF[id];
  if (party.length < 3 && !usedT[k]) { usedT[k] = true; party.push(id); }
});
eq(party.length, 3, '테스트 탐험대 3마리');
U.party = party.slice();

/* ---------- mock ClawCloud ---------- */
const calls = [];
let pushes = 0, appliedPlayers = [];
const handlers = {};
const cloudMock = {
  account: { id: 'acc-1', token: 'tok-abcdefghijklmnop' },
  rpcRaw(name, params) {
    calls.push({ name, params: Object.assign({}, params) });
    const h = handlers[name];
    const out = h ? h(params) : { ok: false, error: 'no handler: ' + name };
    return Promise.resolve(out);
  },
  pushSave() { pushes++; return Promise.resolve({ ok: true }); },
  applyPlayer(p) { appliedPlayers.push(p); if (p && typeof p.save_seq === 'number') cloudMock.account.save_seq = p.save_seq; return true; },
  applyGrant(p) { return cloudMock.applyPlayer(p); },
  saveSoon() {},
  isLoggedIn() { return true; }
};
const tick = () => new Promise(r => setTimeout(r, 30));
const calledNames = () => calls.map(c => c.name);
const lastCall = name => [...calls].reverse().find(c => c.name === name);

function resetWorld() {
  gameApi.state.mine = null;
  gameApi.state.workshop = { stock: { cotton: 0, thread: 0, cloth: 0 }, revision: 0 };
  gameApi.state.coins = 0;
  Object.keys(store).forEach(k => delete store[k]);
  getEl('mnRest').open = false;
  calls.length = 0; toasts.length = 0; screens.length = 0; pushes = 0; appliedPlayers = [];
  Object.keys(handlers).forEach(k => delete handlers[k]);
  global.ClawCloud = null;
  T.refreshBag();
  S.stageSession = ''; S.stageStartedAt = 0; S.scoreSession = ''; S.stageDef = null; S.stageId = null;
  S.mode = 'endless'; S.over = true; S.settling = false; S.summary = null; S.historyList = [];
  U.view = null; U.hubTab = null; U.hubZones = null; U.continueTarget = null; U.popStage = null;
  U.stagePending = false; U.endlessPending = false;
}

(async function () {
  eq(MS.CONFIG.MINE_TICKETS_ENFORCED, true, 'MINE_TICKETS_ENFORCED=true (P3 라이브)');

  /* ========== 1) 게스트 — startStage 가 기기 입장권 1장 차감 · 0장이면 상점 안내 ========== */
  {
    resetWorld();
    T.showHub();
    eq(gameApi.state.mine.tickets.count, 5, '게스트 기본 입장권 5장');
    eq(getEl('mnHubTicketN').textContent, '5/5', '허브 배지 5/5');
    eq(T.startStage('n1_1'), true, '게스트 startStage(n1_1)');
    eq([S.mode, S.stageId], ['normal', 'n1_1'], '게스트 n1_1 시작');
    eq(S.stageSession, '', '게스트는 서버 세션 없음');
    eq(gameApi.state.mine.tickets.count, 4, '게스트 입장권 5 → 4 (로컬 차감)');

    /* 0장 → 시작 거부 + 상점 안내 (광산 안 광고 팝업 없음) */
    gameApi.state.mine.tickets = { day: MS.kstDay(), count: 0 };
    T.refreshBag();
    S.over = true;
    T.showHub();
    eq(getEl('mnHubTicketN').textContent, '0/5', '0장 배지 0/5');
    ok(getEl('mnHubContinue').classList && true, '허브 이어하기 버튼 존재');
    eq(T.startStage('n1_1'), false, '게스트 0장 startStage 거부');
    ok(toasts.some(t => t.includes('입장권')), '0장 토스트 안내');
    ok(screens.includes('myroom-interior'), '상점(광고 보상 섹션) 이동 안내');
  }

  /* ========== 2) 로그인 — get_mine_tickets 동기화 · start_mine_stage_run · submit_mine_stage_run ========== */
  {
    resetWorld();
    global.ClawCloud = cloudMock;
    let tkCount = 35;
    handlers['get_mine_tickets'] = () => ({ ok: true, data: { day: MS.kstDay(), count: tkCount, refillTarget: 5, cap: null, enforced: true } });
    handlers['start_mine_stage_run'] = (p) => {
      eq(p.p_stage_id, 'n1_1', 'start_mine_stage_run p_stage_id n1_1');
      eq(p.p_player_id, 'acc-1', 'start_mine_stage_run p_player_id');
      tkCount = 34;                                  /* 서버가 1장 차감 */
      return { ok: true, data: 'sess-' + 'a'.repeat(43) };
    };
    const N11 = MS.getStage('n1_1');
    handlers['submit_mine_stage_run'] = (p) => ({
      ok: true,
      data: {
        ok: true, stageId: 'n1_1', mode: 'normal', score: 620, stars: 3, prevStars: 0, newStars: 3, best: 620,
        firstClear: [1, 2, 3],
        rewards: { coins: N11.rewardTotal.coins, ore: N11.rewardTotal.ore, cloth: N11.rewardTotal.cloth, relic: N11.rewardTotal.relic, rainbow: N11.rewardTotal.rainbow },
        xp: 12.4, xpFirst: 31, revived: false, flagged: false,
        player: { nickname: '햇빛', save_seq: 42 }, save_seq: 42, serverNow: Date.now()
      }
    });

    T.showHub();
    await tick();
    ok(calledNames().includes('get_mine_tickets'), '허브 진입 → get_mine_tickets');
    eq(gameApi.state.mine.tickets.count, 35, '서버 단일 풀 35/5 로 동기화 (우편 30장 포함)');
    eq(getEl('mnHubTicketN').textContent, '35/5', '허브 배지 35/5');

    eq(T.startStage('n1_1'), true, '로그인 startStage(n1_1) 요청');
    await tick();
    const sc = lastCall('start_mine_stage_run');
    ok(!!sc, 'start_mine_stage_run 호출');
    eq([S.mode, S.stageId, S.energy], ['normal', 'n1_1', 16], '서버 세션 발급 뒤 n1_1 시작 (에너지 16 · Region1Ease)');
    eq(S.stageSession, 'sess-' + 'a'.repeat(43), 'S.stageSession = 서버 세션 토큰');
    eq(gameApi.state.mine.tickets.count, 34, '차감 뒤 get_mine_tickets 재동기화 → 34');
    ok(S.stageStartedAt > 0, 'stageStartedAt 기록 (20초 제출 가드용)');

    /* 판 진행 → 정산 (제출 가드 우회: 시작 시각을 30초 전으로) */
    gameApi.state.mine.stageXp = 50;
    S.deep = 200; S.loot = 100; S.rare = 0; S.relic = 0;
    S.stageStartedAt = Date.now() - 30000;
    S.over = true;
    const sum = T.finish('live');
    eq(sum.xpPending, true, '정산 직후 XP 지급 확인 중');
    ok(sum.firstClearDiff && sum.firstClearDiff.gainedStars.length === 3, '정산 직후 최초 클리어 차액 계산');
    eq(gameApi.state.mine.stageClaims && gameApi.state.mine.stageClaims.n1_1, undefined, '서버 제출 판은 로컬 최초 보상 미지급(이중 지급 0)');
    await tick();
    const sub = lastCall('submit_mine_stage_run');
    ok(!!sub, 'submit_mine_stage_run 호출');
    eq([sub.params.p_stage_id, sub.params.p_session_token, sub.params.p_depth, sub.params.p_ore, sub.params.p_rainbow, sub.params.p_relic, sub.params.p_revived],
      [undefined, 'sess-' + 'a'.repeat(43), 200, 100, 0, 0, false], 'submit 파라미터 (세션·깊이·원석·무지개·유물·부활)');
    eq(sum.submitted, true, '제출 성공 표시');
    eq(sum.xpPending, false, '제출 뒤 xpPending 해제');
    eq([sum.stars, sum.score, sum.revived], [3, 620, false], '서버 확정 별·점수');
    eq(sum.xpFirst, 31, '서버 확정 보너스 XP 31');
    eq(sum.firstClearDiff.gainedStars, [1, 2, 3], '서버 firstClear [1,2,3]');
    eq(sum.firstClearDiff.reward.coins, N11.rewardTotal.coins, '서버 지급 최초 보상 코인');
    /* 기기 상태 미러 — 서버 지급분 1회만 */
    eq(gameApi.state.coins, N11.rewardTotal.coins, '코인 = 서버 지급 최초 보상 (이중 0)');
    eq(gameApi.state.mine.ore, 100 + N11.rewardTotal.ore, '원석 = 캔 100 + 서버 지급 보상');
    eq(gameApi.state.workshop.stock.cloth, N11.rewardTotal.cloth, '원단 = 서버 지급 보상');
    eq(gameApi.state.mine.relic, N11.rewardTotal.relic, '유물 = 서버 지급 보상');
    eq(gameApi.state.mine.stageClaims.n1_1, 3, 'stageClaims n1_1=3 (서버 확정)');
    eq(gameApi.state.mine.stages.n1_1, { stars: 3, best: 620 }, 'stages.n1_1 서버 확정');
    eq(gameApi.state.mine.stageLast, { mode: 'normal', id: 'n1_1' }, 'stageLast n1_1');
    eq(gameApi.state.mine.stageXp, 19, 'stageXp 50 − floor(31) = 19');
    ok(pushes >= 1, '제출 응답 뒤 pushSave 1회 이상');
    ok(appliedPlayers.some(p => p && p.save_seq === 42), 'applyPlayer 로 save_seq 42 반영');
  }

  /* ========== 3) 시작 오류 — no ticket 안내 · 오프라인 폴백 · 무한모드 start_mine_run ========== */
  {
    resetWorld();
    global.ClawCloud = cloudMock;
    handlers['get_mine_tickets'] = () => ({ ok: true, data: { day: MS.kstDay(), count: 0, refillTarget: 5, cap: null, enforced: true } });
    handlers['start_mine_stage_run'] = () => ({ ok: false, error: 'no ticket' });
    T.showHub();
    await T.syncTickets(true);
    await tick();
    eq(gameApi.state.mine.tickets.count, 0, '서버 0장 동기화');
    T.startStage('n1_1');
    await tick();
    eq(S.stageId, null, 'no ticket 이면 시작 안 함');
    ok(toasts.some(t => t.includes('입장권')), 'no ticket 토스트');
    ok(screens.includes('myroom-interior'), 'no ticket → 상점 광고 보상 섹션');

    /* 오프라인(연결 오류) → 로컬 폴백: 기기 입장권으로 진행 */
    resetWorld();
    global.ClawCloud = cloudMock;
    handlers['get_mine_tickets'] = () => ({ ok: true, data: { day: MS.kstDay(), count: 3, refillTarget: 5, cap: null, enforced: true } });
    handlers['start_mine_stage_run'] = () => ({ ok: false, error: '서버에 연결하지 못했어요' });
    T.showHub();
    await T.syncTickets(true);
    await tick();
    eq(T.startStage('n1_1'), true, '오프라인 startStage 요청');
    await tick();
    eq([S.mode, S.stageId, S.stageSession], ['normal', 'n1_1', ''], '오프라인 → 로컬 폴백(세션 없음)');
    eq(gameApi.state.mine.tickets.count, 2, '로컬 폴백은 기기 입장권 1장 차감 (3 → 2)');

    /* 무한모드 start_mine_run — 부족 안내 / 성공 시 세션 사용 */
    resetWorld();
    global.ClawCloud = cloudMock;
    handlers['start_mine_run'] = () => ({ ok: false, error: 'no ticket' });
    gameApi.state.mine = { tickets: { day: MS.kstDay(), count: 0 }, stages: (() => { const o = {}; MS.listByMode('normal').forEach(s => { o[s.id] = { stars: 1, best: 100 }; }); return o; })() };
    T.refreshBag();
    S.over = true;
    eq(T.startEndless(), true, 'startEndless 요청');
    await tick();
    eq(S.over, true, 'no ticket 이면 무한 새 탐험 시작 안 함');
    ok(toasts.some(t => t.includes('입장권')), '무한 no ticket 토스트');

    resetWorld();
    global.ClawCloud = cloudMock;
    handlers['start_mine_run'] = () => ({ ok: true, data: 'end-' + 'b'.repeat(43) });
    handlers['get_mine_tickets'] = () => ({ ok: true, data: { day: MS.kstDay(), count: 4, refillTarget: 5, cap: null, enforced: true } });
    gameApi.state.mine = { tickets: { day: MS.kstDay(), count: 5 }, stages: (() => { const o = {}; MS.listByMode('normal').forEach(s => { o[s.id] = { stars: 1, best: 100 }; }); return o; })() };
    T.refreshBag();
    S.over = true; U.party = party.slice();
    T.startEndless();
    await tick();
    eq([S.mode, S.stageDef, S.scoreSession], ['endless', null, 'end-' + 'b'.repeat(43)], '무한 성공 → scoreSession 사용 · endless 시작');
    eq(gameApi.state.mine.tickets.count, 4, '무한 시작 뒤 입장권 4 로 동기화');
  }

  /* ========== 4) 제출 실패 — submitFailed · 로컬 최초 보상 0 · 크래시 0 ========== */
  {
    resetWorld();
    global.ClawCloud = cloudMock;
    handlers['get_mine_tickets'] = () => ({ ok: true, data: { day: MS.kstDay(), count: 5, refillTarget: 5, cap: null, enforced: true } });
    handlers['start_mine_stage_run'] = () => ({ ok: true, data: 'sess-' + 'f'.repeat(43) });
    handlers['submit_mine_stage_run'] = () => ({ ok: false, error: '서버에 연결하지 못했어요 · 잠시 후 다시 해 주세요' });
    T.showHub();
    await T.syncTickets(true);
    await tick();
    T.startStage('n1_1');
    await tick();
    eq(S.stageId, 'n1_1', 'n1_1 시작(세션)');
    S.deep = 200; S.loot = 100; S.rare = 0; S.relic = 0;
    S.stageStartedAt = Date.now() - 30000;
    S.over = true;
    const sum = T.finish('fail');
    await tick();
    eq(sum.submitFailed, true, '제출 실패 표시');
    eq(sum.xpPending, false, '실패 시 xpPending 해제');
    eq(gameApi.state.mine.ore, 100, '실패 판은 캔 원석 100 만 (최초 보상 미지급)');
    eq(gameApi.state.coins, 0, '실패 판 코인 0');
    eq(gameApi.state.mine.stages.n1_1, { stars: 3, best: 600 }, '진행 기록은 남김(별·최고점 600)');
    ok(pushes >= 1, '실패 시에도 보류한 저장을 풀고 pushSave');
  }

  /* ========== 5) MineLink.setTickets · 우편 reward_mine_tickets 정적 배선 ========== */
  {
    resetWorld();
    const t1 = L.setTickets({ day: MS.kstDay(), count: 35 });
    eq(t1, { day: MS.kstDay(), count: 35 }, 'setTickets 35');
    eq(gameApi.state.mine.tickets, { day: MS.kstDay(), count: 35 }, 'state.mine.tickets 35');
    const t2 = L.setTickets({ day: MS.kstDay(), count: 0 });
    eq(t2.count, 0, '서버 확정 0장은 자정 충전으로 5가 되지 않는다');
    const t3 = L.addBonusTickets(30);
    eq(t3.count, 30, 'addBonusTickets(30) 상한 없음 → 30');
    const t4 = L.addBonusTickets(30);
    eq(t4.count, 60, 'addBonusTickets 다시 30 → 60 (상한 없음)');

    const mb = read('js/mailbox.js');
    ok(mb.includes('reward_mine_tickets'), 'mailbox.js reward_mine_tickets 표시');
    ok(mb.includes('rewards.mineTickets'), 'mailbox.js claimToast mineTickets');
    ok(mb.includes('ML.setTickets(sv)') && mb.includes('addBonusTickets(mt)'), 'mailbox.js grantLocal — 서버 tickets 정본 · 로컬 합산 폴백');
    ok(mb.includes('chipMineTicket'), 'mailbox.js 광산 입장권 칩');
    ok(mineSrc.includes("rpcRaw('get_mine_tickets'") && mineSrc.includes("rpcRaw('start_mine_stage_run'") && mineSrc.includes("rpcRaw('submit_mine_stage_run'") && mineSrc.includes("rpcRaw('start_mine_run'"),
      'mine.js — get_mine_tickets · start_mine_stage_run · submit_mine_stage_run · start_mine_run RPC 연결');
    ok(read('js/ads.js').includes('claim_ad_reward') && read('js/ads.js').includes('ticketAdServer'), 'ads.js — 입장권 광고 보상 서버 단일 풀 동기화(claim_ad_reward)');
  }

  console.log('\ntest-mine-p3-live: PASS ' + n + ' checks');
})().catch(function (e) { console.error('\nFAIL test-mine-p3-live:', e && e.stack || e); process.exit(1); });
