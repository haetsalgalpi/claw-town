/* 기기 두 대(A·B) 동기화 시뮬레이션
   · A에서 코인 사용 + 히든 칭호 해금 → 서버에 저장
   · B(옛 로컬 캐시 보유)를 새로 열면 서버의 최신 코인·히든 칭호로 맞춰진다
   · B가 저장해도 A의 히든 칭호·코인을 덮어쓰지 않는다
   서버(save_player)는 검사에 필요한 병합 규칙만 이 파일 안에서 흉내 낸다.
   외부 요청은 전부 차단한다. */
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const MONO = ['coinsEarned', 'coinsSpent', 'peakCoins', 'pulls', 'wins', 'tries',
  'shiftsCompleted', 'sandwichShifts', 'sandwichOrders', 'sandwichPlays', 'dollsSold', 'potatoTotal'];

/* ---------- 가짜 서버 (save_player 일부 모의) ---------- */
const db = { players: new Map(), tok: new Map(), seq: 0 };
function num(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function boolUnion(a, b) {
  const out = {};
  for (const k of Object.keys(a)) if (a[k]) out[k] = true;
  for (const k of Object.keys(b)) if (b[k]) out[k] = true;
  return out;
}
function mergeHidden(s, i) {
  s = obj(s); i = obj(i);
  if (!Object.keys(i).length) return s;
  const out = { ...s, ...i };
  out.unlocked = boolUnion(obj(s.unlocked), obj(i.unlocked));
  out.nights = boolUnion(obj(s.nights), obj(i.nights));
  return out;
}
function playerJson(p) {
  return { id: p.id, nickname: p.nickname, title_id: p.title || null, title_badge: null,
    save_seq: p.save_seq, coins: p.coins, tickets: p.tickets, state: p.state };
}
function createPlayer(nick, st, coins, tickets) {
  const id = 'p' + ++db.seq;
  const p = { id, save_seq: 0, nickname: nick, coins: coins ?? 20, tickets: tickets ?? 0, title: null, state: st || {} };
  db.players.set(id, p);
  return p;
}
function issue(p) {
  const tok = 'tok-' + p.id + '-' + Date.now() + '-0123456789';
  db.tok.set(tok, p.id);
  return tok;
}
function auth(id, tok) { return db.tok.get(tok) === id ? db.players.get(id) : null; }

function handle(name, a) {
  if (name === 'signup_player') throw new Error('이전 가입 RPC 사용');
  if (name === 'signup_player_with_privacy') {
    if (a.p_privacy_version !== 'claw-privacy-v1') return { ok: false, error: '동의 버전 확인 필요' };
    const p = createPlayer(a.p_nickname, a.p_state, a.p_coins, a.p_tickets);
    return { ok: true, player_id: p.id, session_token: issue(p), player: playerJson(p), coupons_used: 0 };
  }
  if (name === 'login_player') {
    for (const p of db.players.values()) {
      if (p.nickname === a.p_nickname) {
        return { ok: true, player_id: p.id, session_token: issue(p), player: playerJson(p), coupons_used: 0 };
      }
    }
    return { ok: false, error: '없는 계정' };
  }
  if (name === 'get_player') {
    const p = auth(a.p_player_id, a.p_secret);
    return p ? { ok: true, player: playerJson(p), coupons_used: 0 } : { ok: false, error: '로그인이 필요해요' };
  }
  if (name === 'save_player') {
    const p = auth(a.p_player_id, a.p_secret);
    if (!p) return { ok: false, error: '로그인이 필요해요' };
    if (a.p_base_seq !== p.save_seq) return { ok: false, conflict: true, player: playerJson(p) };
    const st = p.state || {}, sg = obj(st.game), inState = obj(a.p_state), ig = obj(inState.game);
    const g = { ...ig };
    for (const k of ['found', 'collectionClaims', 'collectionCompleted', 'mailTitles']) {
      g[k] = { ...obj(sg[k]), ...obj(ig[k]) };
    }
    g.hiddenTitles = mergeHidden(sg.hiddenTitles, ig.hiddenTitles);
    for (const k of MONO) if (k in g || k in sg) g[k] = Math.max(num(g[k]), num(sg[k]));
    g.coins = a.p_coins; g.tickets = a.p_tickets;
    if ('peakCoins' in g) g.peakCoins = Math.max(num(g.peakCoins), a.p_coins);
    g.mailbox = sg.mailbox || { coinCredits: 0, ticketCredits: 0 };
    const myroom = { ...obj(inState.myroom || st.myroom) };
    myroom.owned = { ...obj(obj(st.myroom).owned), ...obj(obj(myroom).owned) };
    p.save_seq++;
    p.coins = a.p_coins; p.tickets = a.p_tickets;
    p.state = { ...inState, game: g, myroom };
    return { ok: true, player: playerJson(p) };
  }
  if (name === 'set_player_title') {
    const p = auth(a.p_player_id, a.p_secret);
    if (!p) return { ok: false, error: '로그인이 필요해요' };
    p.title = a.p_title_id || null;
    return { ok: true, title_id: p.title, title_badge: null };
  }
  return { ok: true };
}

/* ---------- 브라우저 ---------- */
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  const errors = [];
  async function device(label) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror', (e) => errors.push(label + ': ' + e.message));
    /* 외부 요청 차단으로 생기는 리소스 로드 실패는 제외 — 스크립트 에러만 센다 */
    p.on('console', (m) => {
      if (m.type() !== 'error' || /Failed to load resource/.test(m.text())) return;
      errors.push(label + ' console: ' + m.text().slice(0, 200));
    });
    await p.exposeFunction('__syncRpc', (n, a) => handle(n, a));
    await p.addInitScript(() => {
      window.supabase = {
        createClient: () => ({
          rpc: (n, a) => (n === 'get_wish_fountain'
            ? Promise.resolve({ data: { ok: true, state: window.ClawWishData.initial() }, error: null })
            : window.__syncRpc(n, a || {}).then((data) => ({ data, error: null }))),
          from() { return this; },
          select() { return this; },
          order() { return this; },
          limit() { return Promise.resolve({ data: [] }); },
          channel() { return this; },
          on() { return this; },
          subscribe() { return this; },
        }),
      };
    });
    await p.route('http://127.0.0.1:8086/**', (r) =>
      r.fulfill({
        path: ROOT + (new URL(r.request().url()).pathname === '/'
          ? '/index.html' : decodeURIComponent(new URL(r.request().url()).pathname)),
      }).catch(() => r.abort()));
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    return p;
  }
  const sleep = (p, ms) => p.waitForTimeout(ms);
  const click = async (p, s) => { await p.locator(s).first().click(); await sleep(p, 180); };
  const coins = (p) => p.evaluate(() => ClawTown.game.state.coins);
  const hidden = (p) => p.evaluate(() => {
    const h = ClawTown.game.state.hiddenTitles || {};
    return { unlocked: h.unlocked || {}, nights: h.nights || {} };
  });
  const serverOf = (nick) => [...db.players.values()].find((x) => x.nickname === nick);

  const NICK = 'SYNCTEST';
  try {
    /* ----- A: 가입 → 코인 10 사용 + 히든 칭호 해금 ----- */
    const A = await device('A');
    await A.goto('http://127.0.0.1:8086/', { timeout: 20000 });
    await click(A, '#dailyBannerDismiss');
    await click(A, '#btnProfile');
    await click(A, '.ct-tab[data-auth=signup]');
    for (const [n, v] of Object.entries({ nick: NICK, pw: 'test1234', rc: '4444' })) {
      await A.fill('#cloudForm [name=' + n + ']', v);
    }
    await A.check('#cloudForm [name=privacy]');
    await click(A, '.cloud-submit');
    await sleep(A, 800);
    assert.equal(await A.evaluate(() => ClawTown.cloud.isLoggedIn()), true, 'A 로그인');
    assert.equal(await coins(A), 20, 'A 시작 코인');
    assert.equal(serverOf(NICK).coins, 20, '서버 시작 코인');

    assert.equal(await A.evaluate(() => ClawTown.game.spendCoins(10)), true);
    await A.evaluate(() => {
      const s = ClawTown.game.state;
      s.hiddenTitles = s.hiddenTitles || { unlocked: {}, nights: {}, resultStreak: 0, jobStreak: 0 };
      s.hiddenTitles.unlocked.hidden_retry = true;
      s.hiddenTitles.nights[20000] = true;
      ClawTown.game.writeProfile();
    });
    await A.evaluate(() => ClawTown.cloud.pushSave());
    await sleep(A, 400);
    assert.equal(await coins(A), 10, 'A 코인 10');
    assert.equal(serverOf(NICK).coins, 10, '서버 코인 10');
    assert.equal(serverOf(NICK).state.game.hiddenTitles.unlocked.hidden_retry, true, '서버 히든 해금');

    /* ----- B: 같은 계정으로 로그인(예전 세션) ----- */
    const B = await device('B');
    await B.goto('http://127.0.0.1:8086/', { timeout: 20000 });
    await click(B, '#dailyBannerDismiss');
    await click(B, '#btnProfile');
    for (const [n, v] of Object.entries({ nick: NICK, pw: 'test1234' })) {
      await B.fill('#cloudForm [name=' + n + ']', v);
    }
    await click(B, '.cloud-submit');
    await sleep(B, 1600);   /* 복원 안내 후 새로고침 */
    await B.waitForFunction(() => window.ClawTown && ClawTown.cloud.isLoggedIn(), null, { timeout: 12000 });
    assert.equal(await coins(B), 10, 'B 로그인 직후 서버 코인 10');
    assert.equal((await hidden(B)).unlocked.hidden_retry, true, 'B 로그인 직후 히든 해금');

    /* ----- B의 옛 로컬 캐시(코인 999·히든 없음)로 되돌린 뒤 새로 열기 ----- */
    assert.equal(await B.evaluate(() => {
      const key = 'claw_town_orig_v1:profile';
      return JSON.parse(localStorage.getItem(key)).coins;
    }), 10, 'B 로컬 캐시 코인 10');
    await B.evaluate((id) => {
      const key = 'claw_town_orig_v1:profile';
      const p = JSON.parse(localStorage.getItem(key));
      p.coins = 999;
      p.peakCoins = 9999;
      p.hiddenTitles = { unlocked: {}, nights: {}, resultStreak: 0, jobStreak: 0 };
      p.mailbox = { coinCredits: 0, ticketCredits: 0 };
      // 옛 잔액이 새로 번 코인으로 합산되지 않도록 같은 시점의 기준값도 복원한다.
      const baseKey = 'claw_town_orig_v1:syncBase:' + id;
      const base = JSON.parse(localStorage.getItem(baseKey));
      if (!base?.game) throw new Error('B 동기화 기준값 누락');
      base.game.coins = p.coins;
      base.game.peakCoins = p.peakCoins;
      localStorage.setItem(baseKey, JSON.stringify(base));
      localStorage.setItem(key, JSON.stringify(p));
    }, serverOf(NICK).id);
    assert.equal(await B.evaluate(() => {
      const key = 'claw_town_orig_v1:profile';
      return JSON.parse(localStorage.getItem(key)).coins;
    }), 999, '옛 캐시를 999코인으로 되돌림');
    await B.reload({ timeout: 20000 });
    await B.waitForFunction(() => ClawTown.game.state.coins === 10, null, { timeout: 12000 });
    assert.equal((await hidden(B)).unlocked.hidden_retry, true, 'B 새로 열 때 히든 칭호 복원');
    assert.equal((await hidden(B)).nights['20000'], true, 'B 새로 열 때 야간 기록 복원');

    /* B가 저장해도 A의 코인·히든 칭호를 덮어쓰지 않는다 */
    await B.evaluate(() => ClawTown.game.writeProfile());
    await B.evaluate(() => ClawTown.cloud.pushSave());
    await sleep(B, 400);
    const srv = serverOf(NICK);
    assert.equal(srv.coins, 10, 'B 저장 후 서버 코인 10');
    assert.equal(srv.state.game.hiddenTitles.unlocked.hidden_retry, true, 'B 저장 후 히든 유지');
    assert.equal(srv.state.game.hiddenTitles.nights['20000'], true, 'B 저장 후 야간 유지');

    /* A를 다시 열어도 최신 상태 그대로 */
    await A.reload({ timeout: 20000 });
    await A.waitForFunction(() => window.ClawTown && ClawTown.game.state.coins === 10, null, { timeout: 12000 });
    assert.equal((await hidden(A)).unlocked.hidden_retry, true, 'A 재방문 히든 유지');

    /* 탭 복귀 — 다른 기기(B)가 코인을 쓴 뒤 A로 돌아오면 서버 값을 받아 맞춘다 */
    const acct = serverOf(NICK);
    const tokA = await A.evaluate(() => JSON.parse(localStorage.getItem('claw_town_orig_v1:account')).token);
    const stB = JSON.parse(JSON.stringify(acct.state));
    stB.game.coins = 5;
    acct.save_seq++;
    acct.coins = 5; acct.state = stB;            /* B가 5코인만 남기고 저장한 상황 */
    await sleep(A, 5600);                        /* 탭 복귀 재조회 간격(5초) 뒤에 돌아온 상황 */
    await A.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await A.waitForFunction(() => ClawTown.game.state.coins === 5, null, { timeout: 12000 });
    assert.equal(serverOf(NICK).coins, 5, '탭 복귀 후 서버 코인 유지');
    assert.equal((await hidden(A)).unlocked.hidden_retry, true, '탭 복귀 후 히든 칭호 유지');
    assert.ok(tokA.length > 16);

    /* ----- C: 한 번도 계정에 묶인 적 없는 게스트 기기 — 첫 연동 예외(지갑 합치기) ----- */
    const C = await device('C');
    await C.goto('http://127.0.0.1:8086/', { timeout: 20000 });
    await click(C, '#dailyBannerDismiss');
    await C.evaluate(() => { ClawTown.game.earnCoins(480); });
    assert.equal(await C.evaluate(() => ClawTown.game.state.coins), 500, 'C 게스트 500코인');
    await click(C, '#btnProfile');
    for (const [n, v] of Object.entries({ nick: NICK, pw: 'test1234' })) {
      await C.fill('#cloudForm [name=' + n + ']', v);
    }
    await click(C, '.cloud-submit');
    await sleep(C, 1800);
    await C.waitForFunction(() => window.ClawTown && ClawTown.cloud.isLoggedIn(), null, { timeout: 12000 });
    assert.equal(await coins(C), 500, 'C 첫 연동 — 게스트 지갑 유지');
    assert.equal(serverOf(NICK).coins, 500, 'C 첫 연동 — 서버에 합쳐 올림');
    assert.equal(serverOf(NICK).state.game.hiddenTitles.unlocked.hidden_retry, true, 'C 첫 연동 후 히든 유지');

    if (errors.length) { console.log('PAGE ERRORS:', errors); }
    assert.equal(errors.length, 0, '콘솔 에러 0');
    console.log('SYNC2DEVICE PASS', JSON.stringify({
      coins: serverOf(NICK).coins,
      hidden: Object.keys(serverOf(NICK).state.game.hiddenTitles.unlocked),
      nights: Object.keys(serverOf(NICK).state.game.hiddenTitles.nights),
    }));
    await b.close();
  } catch (e) {
    if (errors.length) console.log('PAGE ERRORS:', errors);
    console.error('SYNC2DEVICE FAIL', e.message);
    await b.close();
    process.exit(1);
  }
})();
