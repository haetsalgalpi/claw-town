/* 첫 로딩 화면(js/boot-loading.js): 최소·최대 시간, 입력 차단 해제, 로그인 복원 1회, 그림 실패·응답 없음, 건너뛰는 주소,
   저장된 '나의 단짝' 우선 표시 · 깨진 저장값/없는 인형 id 폴백 · 게스트 랜덤 풀 6~10종 검증
   · 글자 로고: 한글 4글자·영문 8글자 WebP 가 제자리(원본 위치 %)에 로드되고 차례로 튀어 오르는지(지연 간격), 집게 없음,
     글자 그림 실패 시 원래 글씨 제목 폴백 검증
   실행: node scripts/test-boot-loading.cjs (playwright-core · CHROME_BIN). 외부 요청은 모두 막는다. */
'use strict';
const { chromium } = require('playwright-core'), assert = require('assert'), path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '..'), URL0 = 'http://127.0.0.1:8086/';

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  /* o: query · w/h · en · calm · login(ms: 서버 응답 시간, 'never') · broken(실패할 파일) · hang(응답 없는 파일) · late(5초 뒤에 오는 파일) · busy(ms: 시작 직후 바쁜 시간) · toBoot
        store(미리 넣어 둘 localStorage 원본값) · rand(Math.random 고정값 — 랜덤 풀 선택을 결정적으로) */
  async function open(name, o) {
    const c = await b.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, reducedMotion: o.calm ? 'reduce' : 'no-preference' });
    const p = await c.newPage(), errors = [], calls = [], reqs = [];
    let release, armed = false; const held = new Promise(r => { release = r; });
    p.on('pageerror', e => errors.push(e.message));
    await p.exposeFunction('__rpc', async n => {
      calls.push(n);
      if (n === 'get_player' && o.login) { await (o.login === 'never' ? held : new Promise(r => setTimeout(r, o.login))); return { ok: false }; }
      return { ok: true };
    });
    await p.addInitScript(o => {
      if (o.en) localStorage.setItem('clawtown_lang', 'en');
      if (o.store) Object.keys(o.store).forEach(k => localStorage.setItem(k, o.store[k]));
      if (o.rand !== undefined) Math.random = function () { return o.rand; };
      const q = { from() { return this; }, select() { return this; }, order() { return this; }, limit: () => Promise.resolve({ data: [] }), channel() { return this; }, on() { return this; }, subscribe() { return this; }, unsubscribe() {} };
      window.supabase = { createClient: () => ({ ...q, removeChannel() {}, rpc: n => window.__rpc(n).then(data => ({ data, error: null })) }) };
      window.__bl = { at: 0, done: [], gone: 0, pct: [], guideEarly: false, mid: null, img: null, letters: [], fallback: false };
      /* 로딩 인형 그림의 마지막 상태 — 성공/폴백/숨김을 끝난 뒤에도 볼 수 있게 */
      const grab = im => { window.__bl.img = { id: im.getAttribute('data-doll-id'), source: im.getAttribute('data-doll-source'), src: im.getAttribute('src'), w: im.naturalWidth, hidden: im.style.visibility === 'hidden' }; };
      document.addEventListener('load', e => { if (e.target && e.target.classList && e.target.classList.contains('bl-doll')) grab(e.target); }, true);
      document.addEventListener('error', e => { if (e.target && e.target.classList && e.target.classList.contains('bl-doll')) grab(e.target); }, true);
      /* 게임 스크립트가 바쁠 때도 로딩 화면이 뜬 상태에서 재도록 페이지 안에서 바로 기록한다 */
      /* 글자 로고 — 글자별 파일·애니메이션·지연·로드 여부 */
      const lettersOf = el => [...el.querySelectorAll('.bl-logo .bl-letter')].map(x => ({
        file: (x.getAttribute('src') || '').split('/').pop().split('?')[0], anim: getComputedStyle(x).animationName,
        delay: parseFloat(getComputedStyle(x).animationDelay) || 0, w: x.naturalWidth, h: x.naturalHeight,
        left: x.style.left, top: x.style.top, width: x.style.width, height: x.style.height }));
      const probe = el => ({
        top: document.elementFromPoint(innerWidth / 2, innerHeight - 20) === el, ko: /[가-힣]/.test(el.innerHTML),
        key: document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })),
        doll: getComputedStyle(el.querySelector('.bl-doll')).animationName, claw: !!el.querySelector('.bl-claw, .bl-stage svg'),
        letters: lettersOf(el), aspect: el.querySelector('.bl-logo').style.aspectRatio, logoLang: el.querySelector('.bl-logo').getAttribute('data-logo-lang'),
        letterAnim: [...el.querySelectorAll('.bl-logo .bl-letter')].map(x => getComputedStyle(x).animationName),
        letterOpacity: [...el.querySelectorAll('.bl-logo .bl-letter')].map(x => getComputedStyle(x).opacity),
        dollId: el.querySelector('.bl-doll').getAttribute('data-doll-id'), dollSource: el.querySelector('.bl-doll').getAttribute('data-doll-source'),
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
        if (el) {
          r.pct.push(+el.querySelector('.bl-status b').textContent.replace('%', ''));
          grab(el.querySelector('.bl-doll'));
          r.letters = [...el.querySelectorAll('.bl-logo .bl-letter')].map(x => ({
            file: (x.getAttribute('src') || '').split('/').pop().split('?')[0], anim: getComputedStyle(x).animationName, delay: parseFloat(getComputedStyle(x).animationDelay) || 0,
            w: x.naturalWidth, h: x.naturalHeight, left: x.style.left, top: x.style.top, width: x.style.width, height: x.style.height }));
          const lg = el.querySelector('.bl-logo'); r.fallback = lg.classList.contains('is-fallback');
          if (r.fallback) r.fallbackText = getComputedStyle(el.querySelector('.bl-logo-text')).display;
        }
        if (el && !el.classList.contains('is-leaving') && document.querySelector('dialog[open], #residentTour:not([hidden])')) r.guideEarly = true;
        if (!el && r.at && !r.gone) r.gone = performance.now() - r.at;
      }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'open', 'hidden'] });
      document.addEventListener('claw:loading-done', () => {
        window.__bl.done.push(performance.now() - window.__bl.at);
        const im = document.querySelector('#bootLoading .bl-doll');
        if (im) grab(im);
      });
    }, o);
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p.route(URL0 + '**', r => {
      const f = decodeURIComponent(new URL(r.request().url()).pathname);
      reqs.push(f);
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
    return { name, p, c, errors, calls, reqs, release };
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
  /* 글자 로고 검증 — 개수, 파일 순서, 제자리 %, 로드 완료, 차례로 튀어 오르는 지연, 집게 없음 */
  const checkLetters = (r, name, lang, n, step) => {
    const pre = lang === 'ko' ? 'ko-' : 'en-';
    assert.strictEqual(r.mid.claw, false, name + ': 집게·집게 줄이 없다');
    assert.deepStrictEqual(r.letters.map(x => x.file), Array.from({ length: n }, (_, i) => `${pre}${i + 1}.webp`), name + `: ${lang} 글자 ${n}장이 순서대로`);
    assert.deepStrictEqual(r.letters.map(x => x.anim.split(',')[0].trim()), Array(n).fill('blLetterPop'), name + ': 글자마다 뿅 튀는 애니메이션');
    const delays = r.letters.map(x => Math.round(x.delay * 1000));
    assert.deepStrictEqual(delays, Array.from({ length: n }, (_, i) => i * step), name + `: 지연 간격 ${step}ms 씩 (${delays})`);
    assert.ok(r.letters.every(x => x.w > 0 && x.h > 0), name + ': 글자 그림이 전부 읽힌다');
    assert.ok(r.letters.every(x => x.left.endsWith('%') && x.top.endsWith('%') && x.width.endsWith('%') && x.height.endsWith('%')), name + ': 글자 자리가 % 로 잡혀 있다');
    assert.ok(r.letters.every(x => !x.anim.includes('none')), name + ': 글자 애니메이션 켜짐');
  };
  const cases = {
    async guest() {
      const t = await open('게스트', {}), r = await ended(t);
      assert.ok(r.mid.top && !r.mid.key && !r.mid.over, '로딩 중에는 뒤 화면이 눌리지 않고 잘림이 없다');
      const pool = await t.p.evaluate(() => ClawLoading.pool);
      assert.ok(pool.length >= 6 && pool.length <= 10 && pool.includes('mist_chinchilla'), '게스트 랜덤 풀 6~10종·친칠라 포함');
      assert.ok(pool.includes(r.mid.dollId) && r.mid.dollSource === 'random', `게스트는 풀에서 랜덤 인형 (${r.mid.dollId}/${r.mid.dollSource})`);
      assert.ok(r.img && r.img.w > 0 && !r.img.hidden, '그림이 실제로 읽힌다');
      checkLetters(r, t.name, 'ko', 4, 90);
      assert.strictEqual(r.mid.aspect, '1799 / 584', '한글 로고 비율');
      assert.ok(!t.reqs.some(f => /bl-claw|claw\.svg/i.test(f)), '집게 그림을 요청하지 않는다');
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
    async image() {
      const t = await open('그림 실패', { broken: 'mist_chinchilla.png' }), r = await ended(t);
      assert.ok(r.img && (r.img.hidden || (r.img.w > 0 && !r.img.hidden)), '그림 실패에도 깨진 그림 없이 진행');
      normal(r, t.name, 1300); await clear(t); return t;
    },
    /* 3번 — 저장된 '나의 단짝'(myroom.partner)이 있으면 랜덤보다 먼저 그 인형을 띄운다 */
    async partner() {
      const t = await open('단짝 인형', { store: { 'claw_town_orig_v1:myroom': JSON.stringify({ v: 1, partner: 'capybara_yuzu', plush: {} }) }, rand: 0.99 });
      const r = await ended(t);
      assert.deepStrictEqual([r.mid.dollId, r.mid.dollSource], ['capybara_yuzu', 'partner'], '저장된 나의 단짝을 먼저 띄운다');
      assert.deepStrictEqual([r.img.id, r.img.source, r.img.w > 0, r.img.hidden], ['capybara_yuzu', 'partner', true, false], '단짝 그림이 실제로 읽힌다');
      assert.ok(t.reqs.filter(f => f.includes('/assets/dolls/'))[0].endsWith('/capybara_yuzu.png'), '로딩 화면이 처음 요청한 인형 그림은 단짝');
      normal(r, t.name, 1300); await clear(t); return t;
    },
    async partnerEn() {
      const t = await open('단짝 인형 영어 320', { en: true, w: 320, h: 568, store: { 'claw_town_orig_v1:myroom': JSON.stringify({ partner: 'strawberry_cat' }) }, rand: 0.99 });
      const r = await ended(t);
      assert.deepStrictEqual([r.mid.ko, r.mid.over], [false, false], '영어 문구, 잘림 없음');
      assert.deepStrictEqual([r.mid.dollId, r.mid.dollSource], ['strawberry_cat', 'partner'], '영어에서도 단짝 인형');
      assert.ok(r.img.w > 0 && !r.img.hidden, '단짝 그림이 읽힌다');
      normal(r, t.name, 1300); await clear(t); return t;
    },
    /* 2번 — 게스트·첫 방문은 풀에서 무작위, 풀 자체(종수·중복·파일 유효성)도 검증 */
    async pool() {
      const a = await open('게스트 랜덤 A', { rand: 0.02 }), ra = await ended(a);
      const pool = await a.p.evaluate(() => ClawLoading.pool);
      assert.ok(pool.length >= 6 && pool.length <= 10, `풀은 6~10종 (${pool.length})`);
      assert.strictEqual(new Set(pool).size, pool.length, '풀에 중복이 없다');
      assert.ok(pool.includes('mist_chinchilla'), '풀에 친칠라 포함');
      for (const id of pool) {
        const f = path.join(ROOT, 'assets/dolls', id + '.png'), buf = fs.readFileSync(f);
        assert.ok(buf.length > 2000 && buf.length < 80 * 1024, `${id}: 용량 ${buf.length}`);
        assert.strictEqual(buf.slice(1, 4).toString('ascii'), 'PNG', `${id}: PNG 서명`);
        assert.deepStrictEqual([buf.readUInt32BE(16), buf.readUInt32BE(20)], [320, 320], `${id}: 320×320`);
      }
      assert.deepStrictEqual([ra.mid.dollId, ra.mid.dollSource], [pool[0], 'random'], 'rand 0.02 → 풀 첫 번째');
      assert.ok(ra.img.w > 0 && !ra.img.hidden, '그림이 읽힌다');
      normal(ra, a.name, 1300); await clear(a);
      const b2 = await open('게스트 랜덤 B', { rand: 0.55 }), rb = await ended(b2);
      assert.deepStrictEqual([rb.mid.dollId, rb.mid.dollSource], [pool[5], 'random'], 'rand 0.55 → 풀 여섯 번째');
      assert.notStrictEqual(rb.mid.dollId, ra.mid.dollId, '들어올 때마다 다른 인형이 나올 수 있다');
      normal(rb, b2.name, 1300); await clear(b2); await b2.c.close();
      return a;
    },
    /* 저장값이 깨졌을 때 — 조용히 랜덤 풀로 */
    async brokenJson() {
      const t = await open('저장값 깨짐', { store: { 'claw_town_orig_v1:myroom': '{broken json' }, rand: 0.55 });
      const r = await ended(t), pool = await t.p.evaluate(() => ClawLoading.pool);
      assert.deepStrictEqual([r.mid.dollId, r.mid.dollSource], [pool[5], 'random'], '깨진 JSON → 랜덤 풀');
      assert.ok(r.img.w > 0 && !r.img.hidden, '그림이 읽힌다');
      normal(r, t.name, 1300); await clear(t); return t;
    },
    /* 존재하지 않는/옛 인형 id — 먼저 시도하고, 그림이 없으면 풀 인형으로 폴백 */
    async oldPartner() {
      const t = await open('없는 인형 id', { store: { 'claw_town_orig_v1:myroom': JSON.stringify({ partner: 'retired_doll_v0' }) }, rand: 0.0 });
      const r = await ended(t), pool = await t.p.evaluate(() => ClawLoading.pool);
      assert.deepStrictEqual([r.mid.dollId, r.mid.dollSource], ['retired_doll_v0', 'partner'], '저장값을 먼저 시도');
      assert.deepStrictEqual([r.img.id, r.img.source, r.img.w > 0, r.img.hidden], [pool[0], 'fallback', true, false], '없는 인형이면 풀 인형으로 조용히 폴백');
      normal(r, t.name, 1300); await clear(t); return t;
    },
    async weirdPartner() {
      const t = await open('이상한 저장값', { store: { 'claw_town_orig_v1:myroom': JSON.stringify({ partner: '../evil' }) }, rand: 0.3 });
      const r = await ended(t), pool = await t.p.evaluate(() => ClawLoading.pool);
      assert.deepStrictEqual([r.mid.dollId, r.mid.dollSource], [pool[3], 'random'], '인형 id 모양이 아니면 무시하고 랜덤');
      assert.ok(!t.reqs.some(f => f.includes('evil')), '이상한 경로는 요청하지 않는다');
      normal(r, t.name, 1300); await clear(t); return t;
    },
    /* 풀 인형 그림이 깨졌을 때(onerror) — 다른 풀 인형으로 바꿔 다시 시도 */
    async poolBroken() {
      const t = await open('풀 그림 오류', { broken: 'mist_chinchilla.png', rand: 0.0 });
      const r = await ended(t), pool = await t.p.evaluate(() => ClawLoading.pool);
      assert.deepStrictEqual([r.mid.dollId, r.mid.dollSource], [pool[0], 'random'], '처음엔 풀 첫 번째');
      assert.deepStrictEqual([r.img.id, r.img.source, r.img.w > 0, r.img.hidden], [pool[1], 'fallback', true, false], '그림 오류 시 다른 풀 인형으로 폴백');
      normal(r, t.name, 1300); await clear(t); return t;
    },
    /* 풀 그림이 전부 실패해도 빈 화면·깨진 이미지 없이 정상 종료 */
    async allBroken() {
      const t = await open('전체 그림 실패', { broken: '/assets/dolls/', rand: 0.0 });
      const r = await ended(t), pool = await t.p.evaluate(() => ClawLoading.pool);
      assert.strictEqual(r.img && r.img.hidden, true, '모든 그림이 실패하면 그림만 숨긴다');
      assert.ok(t.reqs.filter(f => f.includes('/assets/dolls/')).length >= pool.length, '풀을 한 바퀴 시도하고 멈춘다');
      normal(r, t.name, 1300); await clear(t); return t;
    },
    async hang() { const t = await open('스크립트 응답 없음', { hang: 'js/mine.js' }); capped(await ended(t), t.name); await clear(t); return t; },
    async css() { const t = await open('글꼴 응답 없음', { hang: '.woff2' }); const r = await ended(t); assert.ok(r.done[0] < 4600); await clear(t); return t; },
    async calm() {
      const t = await open('동작 줄이기', { calm: true }), r = await ended(t);
      assert.strictEqual(r.mid.doll, 'none', '인형 움직임 없음');
      assert.deepStrictEqual(r.mid.letterAnim, ['none', 'none', 'none', 'none'], '글자 움직임 없음');
      assert.deepStrictEqual(r.mid.letterOpacity, ['1', '1', '1', '1'], '글자는 바로 보인다');
      normal(r, t.name, 500); await clear(t); return t;
    },
    /* 글자 그림을 못 읽으면 원래 글씨 제목으로 폴백하고 로딩은 그대로 끝난다 */
    async logoFallback() {
      const t = await open('로고 글자 실패', { broken: 'ko-1.webp' }), r = await ended(t);
      assert.strictEqual(r.fallback, true, '글자 실패 → is-fallback');
      assert.ok(r.fallbackText && r.fallbackText !== 'none', `제목 글씨가 보인다 (${r.fallbackText})`);
      normal(r, t.name, 1300); await clear(t); return t;
    },
    async english() {
      const t = await open('영어 320', { en: true, w: 320, h: 568 }), r = await ended(t);
      assert.deepStrictEqual([r.mid.ko, r.mid.over], [false, false], '영어 문구, 잘림 없음');
      checkLetters(r, t.name, 'en', 8, 60);
      assert.strictEqual(r.mid.aspect, '2108 / 437', '영문 로고 비율');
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
