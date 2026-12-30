/* 기념품점 시험판 화면 · 성 5번 누르기 → 암호 → 제작·진열·영업·계산·마감
   실행: node scripts/test-cloland-shop.cjs (playwright-core · CHROME_BIN, SHOT=폴더 이면 화면 저장) */
'use strict';
const { chromium } = require('playwright-core'), assert = require('assert'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), URL0 = 'http://127.0.0.1:8097/', eq = assert.deepStrictEqual, CODE = process.env.CLOLAND_CODE || String(9 * 1111);
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  try {
    await Promise.all([[390, 844, 'ko', 'light'], [320, 568, 'ko', 'dark'], [320, 568, 'en', 'light'], [390, 844, 'en', 'dark']].map(async ([w, h, lang, theme]) => {
      const tag = `${w}-${lang}-${theme}`, c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true });
      await c.addInitScript(l => localStorage.setItem('clawtown_lang', l), lang);
      const p = await c.newPage(), errors = [], bad = [];
      p.setDefaultTimeout(20000); p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept());
      await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => { if (p.url().includes('cloland')) bad.push(r.request().url()); return r.abort(); });
      await p.route(URL0 + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname); return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => { bad.push(f); return r.abort(); }); });
      const shot = n => process.env.SHOT && p.screenshot({ path: path.join(process.env.SHOT, `${n}-${tag}.png`) });
      /* 영업 단추(준비·영업·마감)는 계산대를 가리지 않고 품절 알림·계산 단추·알림말과 겹치지 않는다 */
      const clear = async n => eq(await p.evaluate(() => { const v = document.getElementById('view'), old = v.scrollLeft, r = e => e.getBoundingClientRect(), hit = (a, b) => a.width && b.width && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1, o = document.getElementById('openNow'), bad = [];
        for (let x = 0; x <= v.scrollWidth - v.clientWidth; x += 20) { v.scrollLeft = x; if (hit(r(o), r(document.querySelector('[data-a="piece:counter"]')))) { bad.push('counter'); break; } } v.scrollLeft = old;
        ['alert', 'payNow', 'toast'].forEach(i => { if (hit(r(o), r(document.getElementById(i)))) bad.push(i); }); return bad; }), [], '영업 단추 겹침 ' + n + ' ' + tag);
      const act = a => p.locator(`[data-a="${a}"]`).first().click(), state = () => p.evaluate(() => JSON.parse(JSON.stringify(ClolandShopTest.state())));
      const fits = async n => { const r = await p.evaluate(() => { const W = innerWidth, H = innerHeight, out = []; document.querySelectorAll('.top *, .tabs button, .chip:not([hidden]), .panel .go, .panel .seg button, .panel .cells button, .panel .step').forEach(e => { const q = e.getBoundingClientRect(), box = e.closest('.card'); if (q.width && (q.left < -1 || q.right > W + 1 || (!box && q.bottom > H + 1))) out.push([e.className, e.textContent, Math.round(q.left), Math.round(q.right), Math.round(q.bottom)]); }); return { out, wide: document.documentElement.scrollWidth, card: [...document.querySelectorAll('.card')].map(e => [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth]) }; }); eq(r.out, [], n); assert(r.wide <= w, n + ' 가로 넘침'); if (process.env.SHOT) console.log(tag, n, JSON.stringify(r.card)); const bent = await p.evaluate(() => [...document.querySelectorAll('.panel .go')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.clientHeight > 60).map(e => e.textContent)); eq(bent, [], n + ' 버튼 글자'); r.card.forEach(x => assert(x[1] <= 1, n + ' 카드 가로 넘침')); };

      /* 1. 암호 없이 주소로 바로 들어오면 마을로 돌려보낸다 */
      await p.goto(URL0 + 'cloland-shop.html', { waitUntil: 'domcontentloaded' }); await p.waitForURL(URL0);
      await p.waitForFunction(() => window.ClawTown && ClawTown.game && window.ClolandGate);
      await p.addStyleTag({ content: '#dailyBannerModal { display: none !important; }' });
      await p.evaluate(th => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); const s = ClawTown.game.state; s.residentTour = { index: 99, done: true, skipped: true }; s.featureGuides = { mine: true, dex: true, events: true, workshop: true, garden: true }; document.documentElement.dataset.theme = th; ClawTown.game.showScreen('map'); document.querySelector('.village-scroll').scrollTop = 0; }, theme);
      await p.waitForTimeout(300);
      const spot = await p.evaluate(() => { const r = document.getElementById('castleTap').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * .85]; });
      for (let i = 0; i < 4; i++) await p.mouse.click(...spot);
      eq([await p.locator('.cloland-gate').count(), await p.locator('.castle-puff').count()], [0, 1], '4번까지는 연기만');
      await p.waitForTimeout(1700); await p.mouse.click(...spot); eq(await p.locator('.cloland-gate').count(), 0, '쉬었다 누르면 처음부터 센다');
      for (let i = 0; i < 4; i++) await p.mouse.click(...spot);
      eq(await p.locator('.cloland-gate[open]').count(), 1); await shot('0-code');
      await p.fill('.cloland-gate input', '1234'); await p.click('.cloland-gate [type=submit]'); eq(await p.locator('.cloland-gate form p').innerText(), lang === 'en' ? 'Wrong code' : '암호가 달라요');
      eq(await p.evaluate(() => location.pathname), '/');
      const game = await p.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => !/cloland/.test(k)).map(([k]) => k).sort()));
      await p.evaluate(() => { MyRoom.partnerState = () => ({ id: 'tuxedo' }); const g = Object.assign({}, ClawTown.game.state, { found: {}, got: { tuxedo: 1, redpanda: 2, aurora_fox: 1 } }); window.ClawTown = Object.assign({}, ClawTown, { game: { state: g } }); MineAccessories.citrinePct = () => 12.5; });   /* 단짝을 고른 유저 흉내 — 저장은 건드리지 않는다 */
      await p.fill('.cloland-gate input', CODE); await p.keyboard.press('Enter'); await p.waitForURL(/cloland-shop/); await p.waitForFunction(() => window.ClolandShopTest);
      eq(await p.evaluate(() => document.documentElement.dataset.theme), theme);
      eq(await p.evaluate(() => ClolandShopTest.state().bonus), 12.5, '귀걸이 보너스를 읽어 온다');
      const real = () => p.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k !== 'clawtown_cloland_shop_test')));
      const real0 = await real();
      await p.evaluate(() => { const n = ClolandShopCore.create('early', 7); ClolandShopTest.set(n); });

      /* 2. 제작 — 5초 기다리면 창고에만 들어간다 */
      await act('tab:craft'); await act('product:badge'); 
      /* 인형 고르기 — 마을에서 모은 인형만, 이름·즐겨찾기로 찾고 상품마다 마지막 인형을 기억한다 */
      const ids = () => p.$$eval('#dollGrid button:not(:disabled)', b => b.map(x => x.dataset.a.slice(5))), now = () => p.$eval('.doll-now', b => b.innerText);
      await act('dolls'); eq((await ids()).sort(), ['aurora_fox', 'redpanda', 'tuxedo']); assert(await p.locator('#dollGrid button:disabled').count() > 100, '못 모은 인형은 그림자');
      assert((await p.$$eval('#dollGrid button:disabled', b => b.map(x => x.textContent))).every(x => x === '???'), '못 모은 인형 이름은 가린다');
      await p.waitForTimeout(400); await shot('1-dolls');
      eq(await p.evaluate(() => { const B = document.getElementById('box').getBoundingClientRect(), out = []; document.querySelectorAll('#box header *, #box .find > *, #box #dollFind, #box footer > *, #dollGrid button:not(:disabled) span').forEach(e => { const q = e.getBoundingClientRect(), P = e.parentElement.getBoundingClientRect(); if (q.left < B.left || q.right > B.right || q.bottom > B.bottom || (e.tagName === 'SPAN' && q.bottom > P.bottom) || (!e.matches('.item') && e.scrollWidth > e.clientWidth + 1) || (e.matches('button,select,input') && q.height < 43.5)) out.push(e.outerHTML.slice(0, 80)); }); return out.concat(document.getElementById('dollGrid').clientHeight < 180 ? 'grid' : []); }), [], '인형 창 넘침 ' + tag);
      await p.fill('#dollFind', lang === 'en' ? 'red PANDA' : '레서 판다'); eq(await ids(), ['redpanda']);
      /* 고른 인형이 목록 밖이면 확정·별이 없고, 찾는 말을 지우면 돌아온다 */
      const foot = () => p.evaluate(() => [document.querySelectorAll('#dollFoot button').length, /목록에서|from the list/.test(document.getElementById('dollFoot').textContent)]);
      eq(await foot(), [0, true]); await shot('1-dolls-none'); await p.fill('#dollFind', 'zzz'); eq(await foot(), [0, true]); await p.fill('#dollFind', ''); eq(await foot(), [2, false]);
      await act('peek:redpanda'); await act('fav'); await act('group:fav'); eq(await ids(), ['redpanda']); await act('fav'); eq([await ids(), await foot()], [[], [0, true]], '마지막 별을 떼면 확정할 것이 없다');
      await act('group:all'); await act('peek:redpanda'); await act('fav'); await act('group:fav'); eq(await ids(), ['redpanda']); await p.selectOption('#dollGroup', '0'); assert((await ids()).length >= 1); await shot('1-dolls-theme');
      await act('close'); assert(!/레서|Red panda/.test(await now()), '닫으면 바뀌지 않는다');
      await act('dolls'); await act('peek:redpanda'); await p.click('#dollFoot .go'); assert(/레서|Red panda/i.test(await now())); eq(await p.locator('.picks.last button').count(), 1);
      eq(await p.evaluate(() => { const s = ClolandShopTest.state(); return [s.lastDoll, s.favs, ClolandShopCore.craft(ClolandShopCore.clone(s), 'badge', 'cactus_bear', 1).ok]; }), [{ badge: 'redpanda' }, ['redpanda'], false], '못 모은 인형은 제작도 막힌다');
      await fits('제작'); await shot('1-craft');
      await act('craft:1'); assert((await state()).craft); await p.waitForTimeout(400); const l0 = (await state()).craft.left; for (let i = 0; i < 3; i++) await act('hurry'); await p.waitForTimeout(300); await act('piece:bench'); const l1 = (await state()).craft.left; assert(l0 - l1 >= 1600, '두드리면 빨라짐 ' + (l0 - l1)); await fits('제작 중'); await shot('2-crafting');
      await p.waitForFunction(() => !ClolandShopTest.state().craft, null, { timeout: 7000 });
      let s = await state(); eq([s.stock, s.stands.shelf.filter(Boolean).length], [{ 'badge:redpanda': 1 }, 0]);

      /* 3. 진열 — 상품을 누르면 놓이고 다음 빈칸으로, 칸을 누르면 채워지고, 모두 채우기 */
      await p.click('#openNow'); await act('start'); eq((await state()).phase, 'prep', '빈 매장은 못 연다');
      await p.evaluate(() => { const n = ClolandShopTest.state(); n.stock.postcard = 20; n.stock.bouquet = 20; ClolandShopTest.set(n); });
      await act('tab:show'); await act('slot:0'); await act('key:postcard'); eq((await state()).stands.shelf[0], { key: 'postcard', n: 3, held: 0 });
      await act('key:badge:redpanda');
      for (let i = 2; i < 9; i++) await act('key:' + (i % 2 ? 'bouquet' : 'postcard'));
      s = await state(); eq(s.stands.shelf.map(a => a.n), [3, 1, 3, 3, 3, 3, 3, 3, 3]); await fits('진열'); await clear('준비'); await p.waitForTimeout(500); await shot('3-display');
      await act('take'); eq((await state()).stands.shelf[8], null); await act('key:postcard'); eq((await state()).stands.shelf[8].n, 3);
      const rig = f => p.evaluate(f => { const n = ClolandShopTest.state(); Function('n', f)(n); ClolandShopTest.set(n); }, f);
      await rig('n.stands.shelf[0].n = 1; n.stands.shelf[2] = null; n.stands.shelf[3].n = 1'); await act('slot:0'); eq((await state()).stands.shelf[0].n, 3, '칸을 누르면 채워진다');
      await act('fillAll'); s = await state(); eq([s.stands.shelf[2], s.stands.shelf[3].n], [{ key: 'postcard', n: 3, held: 0 }, 3], '다 팔린 칸도 있던 상품으로');
      await act('slot:8'); await act('key:bouquet'); eq((await state()).stands.shelf[8].key, 'bouquet', '다른 상품으로 바꾸기'); await act('key:postcard');

      /* 4. 나머지 탭 */
      for (const [k, n] of [['store', '4-store'], ['order', '5-order'], ['book', '6-book0']]) { await act('tab:' + k); await fits(n); await shot(n); }
      await act('tab:store'); for (const f of ['bench', 'round', 'counter', 'door']) { await act('furn:' + f); await fits('가구 ' + f); if (f === 'counter') { await p.waitForTimeout(500); await shot('4-counter'); } }
      const c0 = (await state()).coins; await act('up'); s = await state(); eq([s.furn.door, s.coins < c0], [2, true]);

      /* 5. 영업 — 계산은 어느 탭에서든, 두 번 눌러도 한 번 */
      await p.click('#openNow'); await shot('7-hours'); await act('start'); eq((await state()).phase, 'open');
      const had = (await state()).stock.bouquet; await act('tab:craft'); await act('product:bouquet'); await act('craft:1'); await fits('영업 중 제작'); await shot('7-craft-open'); await p.waitForFunction(() => !ClolandShopTest.state().craft, null, { timeout: 15000 }); s = await state(); eq([s.phase, s.stock.bouquet], ['open', had + 1], '영업 중 제작'); await act('tab:show');
      await p.evaluate(() => { ClolandShopTest.ui.speed = 4; }); await p.waitForFunction(() => ClolandShopTest.state().line.length >= 1 && ClolandShopCore.ready(ClolandShopTest.state()), null, { timeout: 20000 });
      await p.evaluate(() => { ClolandShopTest.ui.speed = 0; }); await p.waitForTimeout(250); await fits('영업'); await clear('영업'); await shot('8-open');
      s = await state(); await p.evaluate(() => { const e = document.getElementById('payNow'); e.click(); e.click(); }); let s2 = await state(); eq([s2.today.buyers, s2.today.direct], [1, s2.coins - s.coins]); assert(s2.today.direct > 0);
      /* 다시 열어도 이어지고, 가려진 동안에는 시간이 흐르지 않는다 */
      s = await state(); await p.reload(); await p.waitForFunction(() => window.ClolandShopTest); s2 = await state(); assert(s2.phase === 'open' && s.left - s2.left < 1500 && s2.today.buyers === 1 && s2.day === s.day);
      const hid = await p.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)); let hidden = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
        document.dispatchEvent(new Event('visibilitychange')); await wait(80); const snap = () => JSON.stringify(ClolandShopTest.state()), a = snap(); await wait(1500); const same = a === snap();
        const left = ClolandShopTest.state().left; hidden = false; document.dispatchEvent(new Event('visibilitychange')); await wait(400); return [same, left - ClolandShopTest.state().left];
      }); eq(hid[0], true, '가려지면 그대로'); assert(hid[1] >= 250 && hid[1] <= 450, '돌아오면 원래 속도 ' + hid[1]);
      /* 저장 실패는 보여 주고, 다시 저장된다 */
      await p.evaluate(() => { window.__set = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('full'); }; }); await act('tab:book'); eq(await p.locator('#saveWarn').isVisible(), true); await fits('저장 실패'); await p.evaluate(() => { Storage.prototype.setItem = window.__set; }); await p.click('#saveWarn button'); eq(await p.locator('#saveWarn').isVisible(), false);
      await shot('9-book');
      /* 마감까지 */
      await p.evaluate(() => { ClolandShopTest.ui.speed = 60; window.__pay = setInterval(() => { const e = document.getElementById('payNow'); if (!e.hidden && !e.disabled) e.click(); }, 20); });
      await p.waitForFunction(() => ClolandShopTest.state().phase === 'prep' && document.getElementById('box').open, null, { timeout: 40000 }); await p.evaluate(() => clearInterval(window.__pay)); await shot('10-closed');
      s = await state(); eq([s.history.length, s.history[0].net, s.guests.length], [1, s.history[0].direct, 0]); await act('close'); await act('tab:book'); await fits('장부'); 
      /* 만렙 가득 찬 매장 */
      await p.evaluate(() => { const K = ClolandShopCore, n = K.create('late', 5); ClolandShopTest.ui.speed = 0; const ks = ['snowglobe', 'badge:tuxedo', 'keyring:redpanda', 'mini:cactus_bear', 'pouch:tulip_duck', 'mug', 'ring', 'castle', 'bouquet']; K.STANDS.forEach(d => n.stands[d].forEach((a, i) => { n.stock[ks[i]] = 10; K.fill(n, d, i, ks[i], 10); })); Object.keys(n.skin).forEach((k, i) => { n.skin[k] = (i % 5) + 1; }); K.hire(n, true); K.openShop(n, 300); for (let i = 0; i < 900; i++) K.step(n, 50); ClolandShopTest.set(n); });
      await act('tab:show'); await act('stand:round'); await p.waitForTimeout(600); await fits('만렙'); await shot('11-late'); await act('piece:clock'); await fits('벽시계');
      await p.click('#menu'); await shot('12-menu'); await fits('메뉴'); eq(await p.evaluate(() => { const b = document.getElementById('box'); return b.scrollWidth - b.clientWidth; }), 0, '메뉴 가로 넘침');
      { const v = () => p.evaluate(() => [ClolandShopTest.state().bonus || 0, ClolandShopCore.price(ClolandShopTest.state(), 'badge')]), a = await v(); await act('bonus'); const b = await v(); await act('bonus'); const c = await v(); await act('bonus'); eq([a[0], b[0], c[0], (await v())[0]], [0, 15, 30, 0]); assert(a[1] < b[1] && b[1] < c[1], '귀걸이 보너스'); } await act('close');
      /* 단짝 계산원 — 고용해야 보이고, 알바가 계산할 때만 한 번 뛰고, 터치를 막지 않는다. 그림이 없으면 파코 */
      const staff = () => p.evaluate(() => { const m = document.querySelector('.mate'), c = [...document.querySelectorAll('.world > .guest')].find(e => !e.dataset.a); return [!!m && !m.hidden, !c.hidden, !!m && m.classList.contains('hop')]; });
      /* 상품 24종 그림 — 인형 상품 8종은 인형이 그려진 부분이 정해진 자리를 벗어나지 않는다 */
      eq(await p.evaluate(async () => {
        const A = ClolandShopArt, bad = [], box = document.createElement('div'), P = ClolandShopConfig.products; box.style.cssText = 'position:fixed;left:0;top:0;--s:256px'; document.body.appendChild(box);
        const hole = { badge: [48, 48, 160, 160], keyring: [70, 116, 116, 102], pouch: [43, 70, 170, 122], mini: [35, 15, 186, 172], mug: [44, 67, 106, 119], sticker: [50, 49, 146, 144], notebook: [68, 47, 144, 162], plate: [65, 65, 126, 126] };
        if (P.filter(x => x.doll).map(x => x.id).sort().join() !== Object.keys(hole).sort().join()) bad.push('doll list');
        for (const x of P) for (const d of x.doll ? ['redpanda', 'cloud_sheep', 'tulip_duck'] : ['']) {
          box.innerHTML = A.goods(x.id, d && `assets/dolls/${d}.png`, 1); const im = [...box.querySelectorAll('img')];
          for (let i = 0; i < 100 && !im.every(q => q.complete && !q.dataset.fit); i++) await new Promise(r => setTimeout(r, 20));
          if (im.length !== (d ? 2 : 1) || !im.every(q => q.naturalWidth && !q.dataset.fit)) { bad.push(x.id + d); continue; }
          const g = box.querySelector('.goods').getBoundingClientRect(), k = 256 / g.width, draw = (q, w, h) => { const r = q.getBoundingClientRect(), c = document.createElement('canvas'); c.width = c.height = 256; const t = c.getContext('2d'); t.drawImage(q, (r.left - g.left) * k, (r.top - g.top) * k, r.width * k, r.height * k); return t.getImageData(0, 0, 256, 256).data; };
          if (Math.abs(g.width - g.height) > 1) bad.push(x.id + ' ratio');
          if (d) { const h = hole[x.id], px = draw(im[1]); let out = 0, on = 0; for (let i = 0; i < 65536; i++) if (px[i * 4 + 3] > 40) { on++; const X = i % 256, Y = i >> 8; if (X < h[0] - 3 || X > h[0] + h[2] + 3 || Y < h[1] - 3 || Y > h[1] + h[3] + 3) out++; } if (!on || out) bad.push(`${x.id}:${d} ${out}/${on}`); }
        }
        box.remove(); document.querySelectorAll('.world .art').forEach(q => { if (!q.naturalWidth) bad.push(q.src); });
        return bad;
      }), [], '상품 그림 ' + tag);
      const crew = on => p.evaluate(on => { const K = ClolandShopCore, n = K.create('late', 5); K.STANDS.forEach(d => n.stands[d].forEach((a, i) => { n.stock.postcard = 10; K.fill(n, d, i, 'postcard', 10); })); K.hire(n, on); K.openShop(n, 300); while (!K.ready(n)) K.step(n, 100); ClolandShopTest.ui.speed = 0; ClolandShopTest.set(n); }, on);
      await crew(false); eq(await staff(), [false, false, false], '쉬는 중');
      await crew(true); eq(await staff(), [true, false, false], '단짝이 선다'); await p.evaluate(() => { document.getElementById('view').scrollLeft = 60; }); await p.waitForFunction(() => !document.getElementById('toast').classList.contains('on')); await p.waitForTimeout(300); await shot('13-mate');
      await p.evaluate(() => document.getElementById('payNow').click()); await p.waitForTimeout(100); eq((await staff())[2], false, '직접 계산에는 안 뛴다');
      eq(await p.evaluate(() => { const r = document.querySelector('.mate').getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).className; }) === 'mate', false, '터치 통과');
      await crew(true); await p.evaluate(() => { ClolandShopTest.ui.speed = 4; }); await p.waitForFunction(() => document.querySelector('.mate').classList.contains('hop')); await p.evaluate(() => { ClolandShopTest.ui.speed = 0; }); assert((await state()).today.staff > 0);
      await p.emulateMedia({ reducedMotion: 'reduce' }); eq(await p.evaluate(() => getComputedStyle(document.querySelector('.mate')).animationName), 'none'); await p.emulateMedia({ reducedMotion: 'no-preference' });
      for (const id of ['', 'no_such_doll']) { await p.evaluate(id => sessionStorage.setItem('clawtown_cloland_test_mate', id), id); await p.reload(); await p.waitForFunction(() => window.ClolandShopTest); await p.waitForTimeout(400); await crew(true); eq((await staff()).slice(0, 2), [false, true], '파코가 대신'); }
      if (bad.length === 1 && /no_such_doll/.test(bad[0])) bad.pop();
      eq(await real(), real0, '게임 저장은 그대로'); void game;
      await p.click('#back'); await p.waitForURL(URL0);
      eq(errors, []); eq(bad, []); await c.close(); console.log('ok', tag);
    }));
    console.log('PASS test-cloland-shop');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
