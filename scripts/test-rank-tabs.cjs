/* 명예의 전당 주간/상시 탭 — 가짜 서버 응답으로 실제 화면을 확인한다. 실행: node scripts/test-rank-tabs.cjs (캡처: SHOT=폴더) */
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core'), assert = require('node:assert/strict'), path = require('path');
const ROOT = path.join(__dirname, '..'), eq = assert.deepEqual;
/* supabase 라이브러리 자리에 넣는 가짜 서버: 주간 경험치는 처음 한 번 실패한다 */
const FAKE = `(function(){ var xpTry = 0, names = ['별사탕','구름빵','모찌<b>','초코칩','클로타운시장','클로타운 시장'];
  var rows = f => names.map((n, i) => Object.assign({ rank: i + 1, nickname: n, title_badge: i ? '' : '🌱 새싹 탐험가' }, f(i)));
  var R = { get_mine_weekly_ranking: () => rows(i => ({ best_score: 5200 - i * 311, week_key: window.__PRE ? 'preseason' : '2026-12-28' })),
    get_weekly_xp_ranking: () => xpTry++ ? rows(i => ({ week_xp: String(12840.5 - i * 977), week_key: '2026-12-28' })) : null,
    get_weekly_parttime_ranking: () => rows(i => ({ skill: 2710 - i * 200, potato: 1000 - i * 50, sandwich: 910 - i * 100, dish: 800 - i * 50, week_key: '2026-12-28' })),
    get_level_ranking: () => rows(i => ({ level: 30 - i, total_xp: 90000 - i })),
    get_rankings: () => ({ ok: true, me: null, dex: rows(i => ({ dex_count: 180 - i, secret_count: 9 })), likes: rows(i => ({ like_count: 40 - i })) }) };
  window.__calls = [];
  var chain = () => new Proxy(function(){}, { get: (t, k) => k === 'then' ? f => Promise.resolve({ data: null, error: { message: 'x' } }).then(f) : chain(), apply: () => chain() });
  window.supabase = { createClient: () => ({ channel: () => chain(), removeChannel(){}, from: () => chain(),
    rpc: n => { window.__calls.push(n); var d = R[n] ? R[n]() : null; return Promise.resolve(d ? { data: d, error: null } : { data: null, error: { message: 'no function' } }); } }) }; })();`;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/opt/pw-browsers/chromium' });
  try {
    await Promise.all([[390, 844, 'ko', 0, 8181], [320, 568, 'ko', 1, 8182], [320, 568, 'en', 0, 8183]].map(async ([w, h, lang, pre, port]) => {
      const U = `http://127.0.0.1:${port}/`, tag = `${w}-${lang}`, errors = [];
      const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }), p = await c.newPage();
      p.setDefaultTimeout(10000); p.on('pageerror', e => errors.push(e.message));
      await c.addInitScript(([l, pre]) => { localStorage.setItem('clawtown_lang', l); window.__PRE = pre; }, [lang, pre]);
      const fake = r => r.fulfill({ contentType: 'text/javascript', body: FAKE });
      await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => /supabase/.test(r.request().url()) && r.request().resourceType() === 'script' ? fake(r) : r.abort());
      await p.route(U + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname);
        return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort()); });
      await p.goto(U, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.ClawTown && ClawTown.game && window.ClawCloud);
      await p.addStyleTag({ content: '#dailyBannerModal,#residentTour{display:none!important}' });
      const body = p.locator('#rankBody'), txt = () => body.innerText(), tab = id => p.locator(`#rankBody [data-rtab="${id}"]`), grp = id => p.locator(`#rankBody [data-rgroup="${id}"]`);
      const shot = async n => process.env.SHOT && (await p.waitForTimeout(400), p.screenshot({ path: path.join(process.env.SHOT, `rank-${n}-${tag}.png`) }));
      const fits = async n => {
        eq(await p.evaluate(() => [...document.querySelectorAll('#rankBody .rank-tabs .ct-tab, #rankBody .rank-groups button, #rankBody .rk-week')].filter(e => { const b = e.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(e); const t = g.getBoundingClientRect(); return e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 || t.left < b.left || t.right > b.right + .5 || t.top < b.top || t.bottom > b.bottom + .5 || (e.matches('.ct-tab') && e.offsetHeight < 44); }).map(e => e.textContent)), [], n + ' 글자 넘침 ' + tag);
        if (lang === 'en') await p.waitForTimeout(300), assert(!/[가-힣]/.test((await txt()).replace(/별사탕|구름빵|모찌<b>|초코칩|새싹 탐험가/g, '')), n + ' 영문 누락: ' + await txt());
      };
      const ids = () => p.evaluate(() => [...document.querySelectorAll('#rankBody [data-rtab]')].map(e => e.dataset.rtab));
      await p.evaluate(() => ClawCloud.openRankings('coins')); await body.locator('.rk-row').first().waitFor();
      eq(await ids(), ['mine', 'wxp', 'job']); eq(await tab('mine').getAttribute('aria-selected'), 'true', '없는 탭이면 광산');
      eq(await body.locator('.rk-row').count(), 4, '시장 제외'); eq(await body.locator('.rk-score-formula').count(), pre ? 1 : 0); eq(await body.locator('.rk-week').count(), pre ? 0 : 1);
      await fits('광산'); await shot('mine');
      await tab('wxp').click(); await body.locator('[data-rank="retry"]').click(); await body.locator('.rk-row').first().waitFor();
      assert((await txt()).includes('12,840') && (await txt()).includes('모찌<b>')); eq(await body.locator('.rk-week').count(), 1); await fits('경험치'); await shot('wxp');
      await tab('job').click(); await body.locator('.rk-row').first().waitFor(); assert((await txt()).includes('2,710')); eq(await body.locator('.rk-week').count(), 1); await fits('알바'); await shot('job');
      await grp('all').click(); await body.locator('.rk-row').first().waitFor(); eq(await ids(), ['dex', 'level', 'likes']); eq(await body.locator('.rk-week').count(), 0); eq(/클로타운 ?시장/.test(await txt()), false, '도감에서 시장 제외'); await fits('도감'); await shot('all');
      await tab('level').click(); await body.locator('.rk-score-lv').first().waitFor(); eq(/클로타운 ?시장/.test(await txt()), false, '레벨에서 시장 제외'); await fits('레벨');
      await tab('likes').click(); await p.waitForTimeout(100); assert((await txt()).includes('40')); eq(/클로타운 ?시장/.test(await txt()), false, '좋아요에서 시장 제외'); await fits('좋아요');
      eq(await p.evaluate(() => __calls.filter(n => n === 'get_rankings').length), 1, '도감·좋아요는 한 번만 조회');
      await grp('week').click(); eq(await tab('mine').getAttribute('aria-selected'), 'true');
      eq(errors, []); await c.close();
    }));
    console.log('PASS 명예의 전당: 주간 3탭 · 상시 3탭 · 실패 뒤 다시 불러오기 · 한영 글자 넘침 없음');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
