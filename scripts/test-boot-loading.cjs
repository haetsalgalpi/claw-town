/* 첫 로딩 화면(js/boot-loading.js): 최소·최대 시간, 입력 차단 해제, 로그인 복원 1회, 그림 실패·응답 없음, 건너뛰는 주소
   실행: node scripts/test-boot-loading.cjs (playwright-core · CHROME_BIN). 외부 요청은 모두 막는다. */
'use strict';
const { chromium } = require('playwright-core'), assert = require('assert'), path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '..'), URL0 = 'http://127.0.0.1:8086/';

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  /* o: query · w/h · en · calm · login(ms: 서버 응답 시간, 'never') · broken(실패할 파일) · hang(응답 없는 파일) · late(5초 뒤에 오는 파일) · busy(ms: 시작 직후 바쁜 시간) · toBoot */
  async function open(name, o) {
    const c = await b.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, reducedMotion: o.calm ? 'reduce' : 'no-preference' });
    const p = await c.newPage(), errors = [], calls = [];
    let release, armed = false; const held = new Promise(r => { release = r; });
    p.on('pageerror', e => errors.push(e.message));
    await p.exposeFunction('__rpc', async n => {
      calls.push(n);
      if (n === 'get_player' && o.login) { await (o.login === 'never' ? held : new Promise(r => setTimeout(r, o.login))); return { ok: false }; }
      return { ok: true };
    });
    await p.addInitScript(o => {
      if (o.en) localStorage.setItem('clawtown_lang', 'en');
      const q = { from() { return this; }, select() { return this; }, order() { return this; }, limit: () => Promise.resolve({ data: [] }), channel() { return this; }, on() { return this; }, subscribe() { return this; }, unsubscribe() {} };
      window.supabase = { createClient: () => ({ ...q, removeChannel() {}, rpc: n => window.__rpc(n).then(data => ({ data, error: null })) }) };
      window.__bl = { at: 0, done: [], gone: 0, pct: [], guideEarly: false, mid: null };
      /* 게임 스크립트가 바쁠 때도 로딩 화면이 뜬 상태에서 재도록 페이지 안에서 바로 기록한다 */
      const probe = el => ({
        top: document.elementFromPoint(innerWidth / 2, innerHeight - 20) === el, ko: /[가-힣]/.test(el.innerHTML),
        key: document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })),
        doll: getComputedStyle(el.querySelector('.bl-doll')).animationName, claw: getComputedStyle(el.querySelector('.bl-claw')).display,
        over: el.scrollWidth > innerWidth || el.scrollHeight > innerHeight || [...el.querySelectorAll('.bl-logo,.bl-tip,.bl-meter,.bl-stage')].some(x => { const q = x.getBoundingClientRect(); return q.left < 0 || q.right > innerWidth || q.top < 0 || q.bottom > innerHeight; }) });
      /* 밖에서 refresh() 를 부른 횟수. 게임 자신은 안쪽 함수를 바로 쓰므로 세지 않는다 */
      window.__refresh = 0;
      document.addEventListener('DOMContentLoaded', () => {
        const f = ClawCloud.refresh; ClawCloud.refresh = function () { window.__refresh++; return f.apply(this, arguments); };
        /* 맨 마지막 순서로 화면을 붙잡아, 그 사이에 서버 응답이 먼저 도착하게 한다 */
        if (o.busy) window.addEventListener('DOMContentLoaded', () => { const end = performance.now() + o.busy; while (performance.now() < end); });
      });
      new MutationObserver(() => {
        const el = document.getElementById('bootLoading'), r = window.__bl;
        if (el && !r.at) { r.at = performance.now(); r.mid = probe(el); }
        if (el) r.pct.push(+el.querySelector('.bl-status b').textContent.replace('%', ''));
        if (el && !el.classList.contains('is-leaving') && document.querySelector('dialog[open], #residentTour:not([hidden])')) r.guideEarly = true;
        if (!el && r.at && !r.gone) r.gone = performance.now() - r.at;
      }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'open', 'hidden'] });
      document.addEventListener('claw:loading-done', () => window.__bl.done.push(performance.now() - window.__bl.at));
    }, o);
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p.route(URL0 + '**', r => {
      const f = decodeURIComponent(new URL(r.request().url()).pathname);
      if (o.broken && f.includes(o.broken)) return r.fulfill({ status: 404, body: '' });
      if (o.hang && f.includes(o.hang)) return;   /* 끝까지 답하지 않는다 */
      if (armed && o.late && f.includes(o.late)) return setTimeout(() => r.fulfill({ path: ROOT + f }).catch(() => {}), 5000);
      if (o.toBoot && f === '/') return r.fulfill({ contentType: 'text/html', body: fs.readFileSync(ROOT + '/index.html', 'utf8').replace('<body>', '<body class="to-boot">') });
      return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort());
    });
    if (o.login) {
      await p.goto(URL0 + '?loading=off', { waitUntil: 'domcontentloaded' });
      await p.evaluate(() => { localStorage.clear(); ClawTown.storage.set('account', { id: 'p1', token: 'tok', nickname: 'TEST', save_seq: 3 }); });
      calls.length = 0;
    }
    armed = true;
    await p.goto(URL0 + (o.query || ''), { waitUntil: 'commit' });
    return { name, p, c, errors, calls, release };
  }
  const ended = async t => { await t.p.waitForFunction(() => window.__bl && __bl.gone, null, { timeout: 9000 }); return t.p.evaluate(() => __bl); };
  const clear = async t => {
    assert.strictEqual(await t.p.evaluate(() => !!document.getElementById('bootLoading') || ClawLoading.active()), false, t.name + ': 가림막이 남지 않는다');
    assert.strictEqual(await t.p.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))), true, t.name + ': 키 입력이 풀린다');
    assert.deepStrictEqual(t.errors, [], t.name + ': 오류 없음');
  };
  const normal = (r, name, min) => {
    assert.ok(r.done.length === 1 && r.done[0] >= min - 20 && r.done[0] < 4200, `${name}: ${min}~4200ms 안에 끝난다 (${r.done})`);
    assert.ok(r.gone <= 4300, name + ': 전환까지 상한 안');
    assert.ok(r.pct.every((v, i) => !i || v >= r.pct[i - 1]) && r.pct[r.pct.length - 1] === 100, name + ': 진행률이 줄지 않고 100으로 끝난다');
  };
  const capped = (r, name) => {
    assert.ok(r.done.length === 1 && r.done[0] >= 4050 && r.done[0] < 4600, `${name}: 상한에서 끝난다 (${r.done})`);
    assert.ok(r.gone - r.done[0] < 40, `${name}: 상한에서는 전환 지연이 없다 (${r.gone - r.done[0]})`);
  };
  const cases = {
    async guest() {
      const t = await open('게스트', {}), r = await ended(t);
      assert.ok(r.mid.top && !r.mid.key && !r.mid.over, '로딩 중에는 뒤 화면이 눌리지 않고 잘림이 없다');
      normal(r, t.name, 1300); await clear(t);
      assert.ok(!t.calls.includes('get_player'), '게스트는 복원 요청이 없다');
      return t;
    },
    async login() {
      const t = await open('로그인', { login: 1800 }); const r = await ended(t);
      normal(r, t.name, 1800); await clear(t);
      const off = await open('로딩 끔', { login: 1800, query: '?loading=off' }), count = x => x.calls.filter(n => n === 'get_player').length;
      await off.p.waitForTimeout(3000);
      assert.ok(count(t) > 0 && count(t) === count(off), `로딩 화면이 복원 요청을 늘리지 않는다 (${count(t)}/${count(off)})`); await off.c.close();
      assert.strictEqual(r.guideEarly, false, '마을 안내서·리나 안내가 로딩 중에 시작하지 않는다');
      await t.p.waitForSelector('#residentTour:not([hidden])', { timeout: 3000 });
      return t;
    },
    async never() {
      const t = await open('복원 응답 없음', { login: 'never' }); capped(await ended(t), t.name); await clear(t);
      t.release(); await t.p.waitForTimeout(400);
      assert.strictEqual((await t.p.evaluate(() => __bl.done.length)), 1, '늦게 끝나도 다시 전환하지 않는다');
      assert.strictEqual(await t.p.locator('#bootLoading').count(), 0);
      return t;
    },
    /* 응답이 바로 오거나 화면이 걷힌 뒤에 게임이 시작돼도, 복원 요청 수는 로딩 화면이 없을 때와 같다 */
    async count() {
      const run = async (name, o, ms) => {
        const t = await open(name, o); await t.p.waitForTimeout(ms);
        const n = [t.calls.filter(x => x === 'get_player').length, await t.p.evaluate(() => __refresh)];
        if (!o.query) await clear(t); await t.c.close(); return n;
      };
      /* 마지막 값: 로딩 화면이 refresh() 를 부르는 횟수. 걷힌 뒤에 시작하면 0 */
      for (const [name, o, ms, own] of [['바로 응답', { login: 1, busy: 600 }, 4000, 1], ['늦은 시작', { login: 300, late: 'js/mine.js' }, 8000, 0]]) {
        const [on, off] = await Promise.all([run(name, o, ms), run(name + ' 끔', { ...o, query: '?loading=off' }, ms)]);
        assert.ok(off[0] > 0, name + ': 복원 요청이 있다');
        assert.deepStrictEqual([on[0], on[1] - off[1]], [off[0], own], `${name}: 요청 수가 같고 refresh() 는 ${own}번 (${on}/${off})`);
      }
    },
    async image() { const t = await open('그림 실패', { broken: 'mist_chinchilla.png' }); normal(await ended(t), t.name, 1300); await clear(t); return t; },
    async hang() { const t = await open('스크립트 응답 없음', { hang: 'js/mine.js' }); capped(await ended(t), t.name); await clear(t); return t; },
    async css() { const t = await open('글꼴 응답 없음', { hang: '.woff2' }); const r = await ended(t); assert.ok(r.done[0] < 4600); await clear(t); return t; },
    async calm() {
      const t = await open('동작 줄이기', { calm: true }), r = await ended(t);
      assert.deepStrictEqual([r.mid.doll, r.mid.claw], ['none', 'none'], '움직임 없음');
      normal(r, t.name, 500); await clear(t); return t;
    },
    async english() {
      const t = await open('영어 320', { en: true, w: 320, h: 568 }), r = await ended(t);
      assert.deepStrictEqual([r.mid.ko, r.mid.over], [false, false], '영어 문구, 잘림 없음');
      normal(r, t.name, 1300); await clear(t); return t;
    },
    async skips() {
      for (const o of [{ query: '?loading=off' }, { query: '?room=TEST' }, { query: '?account=delete' }, { toBoot: true }]) {
        const t = await open('건너뛰기 ' + JSON.stringify(o), o); await t.p.waitForFunction(() => document.readyState !== 'loading' && window.ClawLoading);
        assert.deepStrictEqual(await t.p.evaluate(() => [__bl.at, ClawLoading.active()]), [0, false], t.name); await t.c.close();
      }
    }
  };
  let bad = 0;
  const names = Object.keys(cases);
  /* 시간을 재는 검사라 두 개씩만 함께 돌린다 */
  for (let i = 0; i < names.length; i += 2) await Promise.all(names.slice(i, i + 2).map(n => cases[n]().then(async t => { if (t) { console.log('PASS', t.name, Math.round((await t.p.evaluate(() => __bl.done[0]))) + 'ms'); await t.c.close(); } else console.log('PASS', n); }, e => { bad++; console.log('FAIL', n, e.message.split('\n').slice(0, 6).join(' ')); })));
  await b.close();
  console.log(bad ? `boot-loading FAIL ${bad}` : 'boot-loading OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
