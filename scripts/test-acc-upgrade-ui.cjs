/* 💍 장신구 강화 화면 — 성공 확률 · 실패 안내 · 성공/실패 결과 (320/390 · 한/영 · 밝은/어두운 화면)
   실행: node scripts/test-acc-upgrade-ui.cjs (playwright-core · CHROME_BIN, SHOT=폴더 이면 화면 저장) */
'use strict';
const { chromium } = require('playwright-core'), assert = require('assert'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), URL0 = 'http://127.0.0.1:8097/', eq = assert.deepStrictEqual;
const RATE = [100, 85, 70, 50, 35];

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  const run = async ([w, h, lang, theme]) => {
    const tag = `${w}-${lang}-${theme}`, en = lang === 'en';
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await c.addInitScript(l => localStorage.setItem('clawtown_lang', l), lang);
    const p = await c.newPage(), errors = [];
    p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept());
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p.route(URL0 + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname); return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort()); });
    const shot = n => process.env.SHOT && p.screenshot({ path: path.join(process.env.SHOT, `${n}-${tag}.png`) });
    await p.goto(URL0, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.ClawTown && ClawTown.game && window.WorkshopMine && window.MineLink);
    await p.addStyleTag({ content: '#dailyBannerModal, #residentTour { display: none !important; }' });
    await p.evaluate(theme => {
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      document.documentElement.dataset.theme = theme;
      const s = ClawTown.game.state;
      s.residentTour = { index: 99, done: true, skipped: true }; s.featureGuides = { mine: true, dex: true, events: true, workshop: true, garden: true };
      s.workshopTour = { owner: 'guest', index: 99 }; Paco.visit = () => {};   /* 공방 연습 · 첫 방문 대화는 건너뛴다 */
      s.coins = 50000; s.got = { baby_seal: 2 };
      MineLink.mine(); MineLink.apply([5000, 5000, 5000, 3000, 200, 0]);
      s.mine.items = [0, 1, 2, 3, 4, 5].map(lv => ({ uid: lv + 1, t: lv === 4 ? 4 : lv, lv, owner: lv === 1 ? 'baby_seal' : null }));
      s.mine.next = 7; WorkshopMine.open();
    }, theme);
    await p.waitForSelector('#accPanel [data-acc-tab]');

    /* 제작 — 새 첫 제작비 */
    const card = i => p.locator('#accPanel .acc-card').nth(i).locator('.acc-cost');
    eq((await card(0).innerText()).match(/\d+/g), ['45', '25', '1', '50'], tag + ' 루비 제작비');
    eq((await card(3).innerText()).match(/\d+/g), ['60', '35', '2', '80'], tag + ' 진주 제작비');

    await p.locator('#accPanel [data-acc-tab="equip"]').click();
    await p.waitForTimeout(300);
    const row = uid => p.locator('#accPanel .acc-row', { has: p.locator(`[data-acc-break="${uid}"]`) });
    for (let lv = 0; lv < 5; lv++) {
      const r = row(lv + 1).locator('.acc-rate');
      eq(await r.locator('b').innerText(), (en ? 'Success rate ' : '성공 확률 ') + RATE[lv] + '%', tag);
      eq(await r.locator('span').allInnerTexts(), lv ? [en ? 'On failure, only materials and coins are lost' : '실패하면 재료·코인만 사라져요'] : [], tag + ' 실패 안내 ' + lv);
    }
    eq(await row(6).locator('.acc-rate').count(), 0, '5강은 확률 없음');
    /* 지금 → 다음 단계 효과 — 영어 화면에 한글이 남지 않는다. 재료 글자는 배경과 충분히 구분된다 */
    const fx = await p.locator('#accPanel .acc-row .acc-row-body > small:first-of-type').allInnerTexts();
    assert(fx.length === 6 && (!en || !/[가-힣]/.test(fx.join())), tag + ' 효과 문구 ' + fx);
    const contrast = await p.evaluate(() => { const rgb = s => s.match(/[\d.]+/g).slice(0, 3).map(n => { n /= 255; return n <= .03928 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; });
      const L = s => { const [r, g, b] = rgb(s); return .2126 * r + .7152 * g + .0722 * b; }, row = document.querySelector('#accPanel .acc-row:not(.on) .acc-cost').closest('.acc-row');
      const a = L(getComputedStyle(row.querySelector('.acc-cost')).color), z = L(getComputedStyle(row).backgroundColor); return (Math.max(a, z) + .05) / (Math.min(a, z) + .05); });
    assert(contrast >= 4, tag + ' 재료 글자 대비 ' + contrast);
    /* 잘림 · 가로 넘침 없음, 확률은 강화 버튼 바로 위 */
    const bad = await p.evaluate(() => [...document.querySelectorAll('#accPanel .acc-rate')].filter(e => {
      const r = e.getBoundingClientRect(), a = e.nextElementSibling.getBoundingClientRect(), row = e.parentNode.getBoundingClientRect();
      return e.scrollWidth > e.clientWidth || r.right > row.right || a.top - r.bottom > 12 || a.top < r.bottom || !e.nextElementSibling.querySelector('[data-acc-up]'); }).length);
    eq(bad, 0, tag + ' 확률 줄 배치');
    assert(await p.evaluate(() => { const e = document.getElementById('accPanel'); return e.scrollWidth <= e.clientWidth; }), tag + ' 가로 넘침');

    /* 실패 → 성공. 난수만 고정하고 실제 버튼을 누른다 */
    const press = async (uid, v) => {
      await row(uid).locator('[data-acc-up]').scrollIntoViewIfNeeded();
      const before = await p.evaluate(() => MineLink.stockOf());
      await p.evaluate(v => { window.__r = Math.random; Math.random = () => v; }, v);
      await row(uid).locator('[data-acc-up]').click();
      await p.evaluate(() => { Math.random = window.__r; });
      await p.waitForTimeout(150);
      return p.evaluate(([uid, before]) => ({ it: MineGear.find(uid), used: MineLink.stockOf().map((n, i) => before[i] - n), toast: document.getElementById('toast').innerText.trim() }), [uid, before]);
    };
    let r = await press(5, 0.35);
    eq([r.it.lv, r.used, r.toast], [4, [0, 340, 0, 170, 9, 650], en ? 'Upgrade failed · materials and coins lost · still +4' : '강화 실패 · 재료·코인만 사라졌어요 · +4 그대로'], tag + ' 실패');
    await shot('fail');
    r = await press(5, 0.34);
    eq([r.it.lv, r.used, r.toast], [5, [0, 340, 0, 170, 9, 650], en ? 'Upgraded · +5' : '강화 완료 · +5'], tag + ' 성공');
    await shot('win');
    /* 안내가 끝나고 끝까지 내리면 마지막 장신구의 버튼이 하단 탭 · 안내에 가리지 않는다 */
    await p.waitForFunction(() => +getComputedStyle(document.getElementById('toast')).opacity < .05);
    await p.locator('#accPanel .acc-row').last().locator('.acc-row-acts').evaluate(e => e.scrollIntoView({ block: 'end' }));
    await p.waitForTimeout(200);
    eq(await p.evaluate(() => [...document.querySelectorAll('#accPanel .acc-row:last-child .acc-row-acts button')].filter(e => { const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return h !== e; }).length), 0, tag + ' 마지막 버튼이 눌리는 자리');
    await shot('end');
    r = await press(2, 0.9);
    eq([r.it.lv, r.it.owner], [1, 'baby_seal'], tag + ' 실패해도 착용 유지');
    eq(await p.evaluate(() => { const e = document.getElementById('toast').getBoundingClientRect(); return e.left >= 0 && e.right <= innerWidth; }), true, tag + ' 안내가 화면 안');
    eq(errors, [], tag);
    await c.close();
  };
  try {
    await Promise.all([[320, 568, 'ko', 'dark'], [320, 568, 'en', 'light'], [390, 844, 'ko', 'light'], [390, 844, 'en', 'dark']].map(run));
    console.log('acc upgrade ui OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
