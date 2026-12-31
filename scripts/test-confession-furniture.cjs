/* 고백 연습실 가구 13종 — 오픈 전 숨김, 방 배치, 인형 자리, 조명 효과, 동작 줄이기, 공유 카드, 공방 시즌.
   실행: node scripts/test-confession-furniture.cjs   (캡처: SHOT=폴더) */
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), eq = assert.deepEqual, OPEN = "openAt:'2027-02-01", SECRET = /고백 연습실|못 보낸 편지|산호색 벨벳|Confession Rehearsal|Unsent-Letters/;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/opt/pw-browsers/chromium' });
  try {
    await Promise.all([['user', 390, 'ko', 'light'], ['open', 390, 'ko', 'light'], ['open', 390, 'en', 'dark'], ['open', 320, 'en', 'light'], ['open', 320, 'ko', 'dark', true]].map(async ([who, width, lang, theme, still], i) => {
      const U = `http://127.0.0.1:${8291 + i}/`, tag = `${who}-${width}-${lang}-${theme}`, errors = [];
      const c = await b.newContext({ viewport: { width, height: width === 320 ? 568 : 844 }, deviceScaleFactor: 2, reducedMotion: still ? 'reduce' : 'no-preference' }), p = await c.newPage();
      p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message));
      await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
      await p.route(U + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname), read = () => fs.readFileSync(ROOT + f, 'utf8');
        if (f === '/js/myroom-data.js') return r.fulfill({ contentType: 'text/javascript', body: read().replace(OPEN, who === 'open' ? "openAt:'2020-01-01" : "openAt:'2099-01-01") });
        if (f === '/js/workshop-data.js' && who === 'open') return r.fulfill({ contentType: 'text/javascript', body: read().replace("start: '2027-02-01", "start: '2020-02-01").replace("end: '2027-04-01", "end: '2099-04-01") });
        return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort()); });
      await p.addInitScript(l => { try { localStorage.setItem('clawtown_lang', l); } catch (e) {} }, lang);
      await p.goto(U + (lang === 'en' ? '?lang=en' : ''), { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.ClawTown && ClawTown.game && window.MyRoom);
      await p.addStyleTag({ content: '#dailyBannerModal,#residentTour{display:none!important}' });
      const show = n => p.evaluate(n => ClawTown.game.showScreen(n), n).then(() => p.waitForTimeout(700));
      const shot = async n => process.env.SHOT && p.screenshot({ path: path.join(process.env.SHOT, `cff-${n}-${tag}.png`) });
      await p.evaluate(([who, theme]) => {
        const s = ClawTown.game.state, R = MyRoom.state; s.residentTour = { index: 99, done: true, skipped: true }; s.featureGuides = { mine: true, dex: true, events: true, workshop: true, garden: true };
        if (who === 'open') { MyRoomData.ROOM_ITEMS.filter(x => x.theme === 'confession_room').forEach(x => { R.owned[x.id] = true; R.layout[x.slot] = x.id; });
          const d = CLAW_DATA.DOLLS.filter(x => x.img).slice(0, 7).map(x => x.id); d.forEach(x => { s.got[x] = s.found[x] = 1; }); R.plush.main_display = d.slice(0, 6); R.plush.special_display = [d[6]]; }
        ClawTown.game.setTheme(theme);
      }, [who, theme]);
      await show('myroom');
      const listed = () => p.evaluate(() => [MyRoomData.themeHidden('confession_room'), MyRoomData.ROOM_SLOTS.reduce((n, s) => n + MyRoomData.itemsForSlot(s.id).filter(x => /^cfr_/.test(x.id)).length, 0)]);
      const themes = async () => { await p.evaluate(() => { MyRoom.ui.shopCat = 'furniture'; MyRoom.ui.interiorTab = 'theme'; ClawTown.game.showScreen('myroom-interior'); }); await p.waitForTimeout(700); return p.locator('.mr-theme-card').count(); };
      if (who === 'user') {
        eq(await listed(), [true, 0], '오픈 전 숨김');
        const n = await themes(); assert(n > 5, '테마 목록 ' + n); for (const f of ['screen-myroom', 'screen-events', 'screen-workshop']) if (await p.locator('#' + f).count()) await show(f.slice(7));
        const text = await p.evaluate(() => document.body.textContent); assert(!SECRET.test(text), '오픈 전 글자 ' + text.match(SECRET));
      } else {
        eq(await listed(), [false, 13], '오픈 뒤 13종');
        await p.waitForSelector('#mrStageMain .mr-rehearsal', { state: 'attached' }); await p.waitForTimeout(1200);
        const r = await p.evaluate(() => { const st = document.getElementById('mrStageMain'), h = st.querySelector('.mr-heart');
          return [[...st.querySelectorAll('img')].filter(x => /cfr_/.test(x.src) && x.naturalWidth).length, st.querySelectorAll('[data-plush] canvas,[data-plush] img').length, st.querySelectorAll('.mr-heart').length, getComputedStyle(h).display, getComputedStyle(st.querySelector('.mr-rehearsal'), '::before').animationName, document.documentElement.scrollWidth <= innerWidth]; });
        console.log(tag, JSON.stringify(r)); eq(r.slice(2), [6, still ? 'none' : 'block', still ? 'none' : 'mrRehearsalLight', true]); assert(r[0] >= 10 && r[1] >= 7, JSON.stringify(r)); await shot('room');
        if (width === 390) { const url = await p.evaluate(async () => { const old = HTMLCanvasElement.prototype.toBlob; let got; const done = new Promise(r => { got = r; });
          HTMLCanvasElement.prototype.toBlob = function (cb, t) { got(this.toDataURL(t)); cb(new Blob(['x'])); }; document.getElementById('mrSaveCard').disabled = false; document.getElementById('mrSaveCard').click(); const r = await done; HTMLCanvasElement.prototype.toBlob = old; return r; });
          assert(url.length > 1e5); if (process.env.SHOT) fs.writeFileSync(path.join(process.env.SHOT, `cff-card-${tag}.png`), Buffer.from(url.split(',')[1], 'base64')); }
        eq(await p.evaluate(() => WorkshopCore.actives(Date.now()).some(s => s.id === 'confession_room')), true, '공방 시즌');
        await themes(); const card = p.locator('.mr-theme-card').filter({ hasText: SECRET }); eq(await card.count(), 1, '테마 카드'); await card.scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
        assert(/12 \/ 12/.test(await card.textContent()), '12종 완성'); if (lang === 'en') { const t = await card.textContent(); assert(!/[가-힣]/.test(t), '영문 ' + t); } await shot('theme');
        await p.evaluate(() => { ClawTown.game.state.workshopTour = { owner: ClawTown.storage.get('saveOwner', null) || 'guest', index: 99, skipped: true }; document.querySelectorAll('dialog[open]').forEach(d => d.close()); }); await show('workshop');
        await p.evaluate(() => document.querySelector('[data-ws="tab"][data-id="1"]').click()); await p.waitForTimeout(300);
        await p.evaluate(() => document.querySelector('[data-ws="drawtab"][data-id="confession_room"]').click()); await p.waitForTimeout(400); eq(await p.evaluate(() => document.getElementById('bench').dataset.season), 'confession_room'); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '공방 넘침'); await shot('draw');
        await show('events'); assert(SECRET.test(await p.evaluate(() => document.body.textContent)), '공방 안내'); await shot('events');
      }
      eq(errors, [], tag); await c.close();
    }));
    console.log('PASS 고백 연습실 가구: 오픈 전 숨김 · 배치 · 인형 7자리 · 조명 효과 · 공유 카드 · 공방 시즌');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
