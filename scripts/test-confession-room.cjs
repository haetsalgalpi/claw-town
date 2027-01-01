/* 고백 연습실 — 데이터·그림·영문과, 실제 화면에서 오픈 전 숨김 · 시장 미리보기 · 운영 중 뽑기 12종 · 종료를 확인한다.
   실행: node scripts/test-confession-room.cjs   (캡처: SHOT=폴더) */
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('node:vm');
const ROOT = path.join(__dirname, '..'), eq = assert.deepEqual, SECRET = /고백 연습실|백한 번째 고백|Confession|Hundred-and-First/;
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
/* 1) 데이터 */
const load = files => { const w = {}, c = vm.createContext({ window: w, console }); files.forEach(f => vm.runInContext(read('js/' + f + '.js'), c)); return w; };
const before = ['data', 'paint-world', 'bubbly-bathhouse', 'little-tailor', 'push-machine', 'aquarium-data', 'wish-data'];
const old = load(before).CLAW_DATA, w = load(before.concat('confession-room', 'collections', 'i18n-en')), D = w.CLAW_DATA, EN = w.I18N_EN.confessionRoom;
const M = D.MACHINES.find(m => m.id === 'confession_room'), dolls = M.dolls.map(id => D.DOLLS.find(d => d.id === id));
eq([M.cat, M.season.start, M.season.end], ['season', '2027-02-01T00:00:00+09:00', '2027-03-01T00:00:00+09:00']);
eq([1, 2, 3, 4].map(s => dolls.filter(d => d.stars === s).length), [4, 4, 3, 1], '등급 구성'); eq(D.DOLLS.length - old.DOLLS.length, 12);
for (const d of dolls) {
  assert(!old.DOLLS.some(x => x.id === d.id || x.name === d.name), '중복 ' + d.id);
  const b = fs.readFileSync(path.join(ROOT, d.img)), k = b.indexOf('tRNS');
  eq([b.readUInt32BE(16), b.readUInt32BE(20)], [320, 320], d.id); assert(b.length < 60000 && k > 0 && b.subarray(k + 4, k + 4 + b.readUInt32BE(k - 4)).includes(0), d.id + ' 그림');
}
for (const t of dolls.flatMap(d => [d.name, d.desc]).concat(M.name, M.short, M.blurb, M.season.label, M.collection.title, M.collection.titleDesc, M.collection.intro, M.name + ' 인형 100% 수집')) assert(EN[t] && !/[가-힣]/.test(EN[t]), '영문 없음: ' + t);
if (Date.now() < Date.parse(M.season.start)) assert(!w.ClawCollections.groups('all').some(g => g.machine === M.id), '컬렉션이 미리 보임');
/* 2) 화면 */
const DATES = { user: ['2999', '2999'], mayor: ['2999', '2999'], open: ['2020', '2999'], ended: ['2020', '2021'] };
const RUNS = [['user', 390, 844, 'ko'], ['mayor', 390, 844, 'ko'], ['mayor', 320, 568, 'en'], ['open', 390, 844, 'ko', [0, 3]], ['open', 320, 568, 'ko', [3, 6]], ['open', 390, 844, 'en', [6, 9]], ['open', 320, 568, 'en', [9, 12]], ['ended', 320, 568, 'ko']];
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/opt/pw-browsers/chromium' });
  try {
    await Promise.all(RUNS.map(async ([who, width, height, lang, range], i) => {
      const U = `http://127.0.0.1:${8181 + i}/`, tag = `${who}-${width}-${lang}`, seen = [], errors = [];
      const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2 }), p = await c.newPage();
      p.setDefaultTimeout(20000); p.on('pageerror', e => errors.push(e.message)); p.on('request', r => seen.push(r.url()));
      await c.addInitScript(l => localStorage.setItem('clawtown_lang', l), lang);
      if (who === 'mayor') await c.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { ClawCloud.isMayor = () => true; }));
      await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
      await p.route(U + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname);
        if (f === '/js/confession-room.js') return r.fulfill({ contentType: 'text/javascript', body: read(f).replace(/start:'\d+/, "start:'" + DATES[who][0]).replace(/end:'\d+/, "end:'" + DATES[who][1]) });
        return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort()); });
      const shot = n => process.env.SHOT && p.screenshot({ path: path.join(process.env.SHOT, `${n}-${tag}.png`) });
      await p.goto(U, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.ClawTown && ClawTown.game && window.ClawCloud);
      await p.addStyleTag({ content: '#dailyBannerModal,#residentTour{display:none!important}' });
      const go = n => p.evaluate(n => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); ClawTown.game.showScreen(n); }, n).then(() => p.waitForTimeout(500));
      await p.evaluate(() => { const s = ClawTown.game.state; s.residentTour = { index: 99, done: true, skipped: true }; s.featureGuides = { mine: true, dex: true, events: true, workshop: true, garden: true }; s.coins = 9999; });
      const text = () => p.evaluate(() => document.body.textContent.replace(/\s+/g, ' ') + [...document.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label')).join(' '));
      const enter = () => p.evaluate(() => { ClawTown.game.state.machine = 'confession_room'; ClawTown.game.showScreen('lobby'); ClawTown.game.showScreen('room'); }).then(() => p.waitForTimeout(1200));
      if (who === 'user') {
        await p.evaluate(() => { ClawTown.game.state.machine = 'confession_room'; });
        for (const n of ['lobby', 'dex', 'town', 'home', 'events', 'myroom', 'room', 'profile']) { await go(n).catch(() => {}); const t = await text(); assert(!SECRET.test(t), `${n} 화면에 미리 보임: ` + t.match(SECRET)); }
        eq(await p.evaluate(() => ClawTown.game.state.machine), 'a1', '저장에 있어도 기본 기계로');
        await p.evaluate(() => { [...document.querySelectorAll('.dex-tab')].forEach(t => t.click()); }); await p.waitForTimeout(300); assert(!SECRET.test(await text()), '수집 탭');
        eq(seen.filter(u => /cfr_|confession_room_master/.test(u)), [], '그림을 미리 받지 않음');
      } else if (who === 'mayor') {
        await go('lobby'); assert(SECRET.test(await p.evaluate(() => document.getElementById('screen-lobby').textContent)), '로비에 보임'); await shot('lobby');
        await enter(); eq(await p.evaluate(() => ClawTown.game.state.machine), 'confession_room');
        const pit = await p.evaluate(() => { const W = ClawTown.game.world, g = W.geo; return { n: W.pit.length, out: W.pit.filter(b => !isFinite(b.x + b.y) || b.y > g.floorY + 5 || b.x > g.pitR + 5).length, own: W.pit.every(b => /^cfr_/.test(b.def.id)) }; });
        assert(pit.n > 5 && !pit.out && pit.own, JSON.stringify(pit));
        for (const th of ['light', 'dark']) { await p.evaluate(t => { document.documentElement.dataset.theme = t; }, th); await p.waitForTimeout(300); await shot('room-' + th); }
        await go('dex'); assert(SECRET.test(await text()), '도감에 보임'); await shot('dex');
        await go('map'); const ev = p.locator('.tw-ev-slide:visible').filter({ hasText: SECRET }).first(); await ev.evaluate(e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(700);
        const fit = await ev.evaluate(e => { const a = e.getBoundingClientRect(), t = e.querySelector('.tw-ev-body').getBoundingClientRect(), im = e.querySelector('img'); const ar = [...document.querySelectorAll('.tw-ev-arrow')].map(x => x.getBoundingClientRect()).filter(q => q.width); return [t.top >= a.top && ar.length > 1 && ar.every(q => t.bottom <= q.top + 1), im.naturalWidth, +((t.left - a.left) / a.width).toFixed(2), +((t.right - a.left) / a.width).toFixed(2), Math.round(a.width), Math.round(a.height)]; });
        console.log(tag, 'banner', JSON.stringify(fit)); assert(fit[0] && fit[1] === 2048 && fit[2] >= .01 && fit[3] <= .26, '배너 글자 ' + JSON.stringify(fit)); await p.evaluate(() => [...document.querySelectorAll('[data-ev-dot]')].find(d => d.getBoundingClientRect().width).click()); await p.waitForTimeout(600); await ev.screenshot({ path: (process.env.SHOT || require('os').tmpdir()) + `/cfr-banner-${tag}.png` });
        if (/en/.test(tag)) assert(!/[가-힣]/.test(await ev.textContent()), '배너 영문');
        if (lang === 'en') { const left = await p.evaluate(ko => { const t = document.body.innerText; return ko.filter(x => t.includes(x)); }, dolls.flatMap(d => [d.name, d.desc]).concat(M.name)); eq(left, [], '영문에 한글 남음'); }
      } else if (who === 'open') {
        await enter(); eq(await p.evaluate(() => ClawTown.game.state.machine), 'confession_room');
        /* 인형마다 하나만 남기고 확정 뽑기로 끝까지 — 집고, 옮기고, 받는다 */
        for (const d of dolls.slice(...range)) {
          await p.evaluate(id => { const g = ClawTown.game, W = g.world; W.makePit(() => CLAW_DATA.DOLLS.find(d => d.id === id), 6); W.pit.splice(1); g.state.pity = CLAW_DATA.PITY_MAX; }, d.id);
          await p.waitForTimeout(700); await p.evaluate(() => ClawTown.game.startDrop());
          await p.waitForFunction(() => ClawTown.game.claw.hold, null, { polling: 30 }); await p.waitForTimeout(500); await shot('grab-' + d.id);
          await p.waitForFunction(id => ClawTown.game.state.got[id] === 1 && document.getElementById('winArt') && ClawTown.game.phase === 'idle', d.id);
          await p.waitForTimeout(400); if (d === dolls[range[0]]) await shot('win');
          if (lang === 'en') assert(!/[가-힣]/.test(await p.evaluate(() => document.querySelector('.win-card h2').textContent + document.querySelector('.win-card > p').textContent)), d.id + ' 영문');
          await p.evaluate(() => ClawTown.game.closeModal());
        }
      } else {
        await enter(); await shot('lobby');
        eq(await p.evaluate(() => { const g = ClawTown.game, n = g.state.tries, c = g.state.coins; g.startDrop(); return [g.state.tries - n, g.state.coins - c, g.phase]; }), [0, 0, 'idle'], '끝난 뒤에는 뽑히지 않음');
      }
      eq(errors, [], tag); await c.close();
    }));
    console.log('PASS 고백 연습실: 데이터 · 오픈 전 숨김 · 시장 미리보기 · 운영 중 뽑기 12종 · 종료');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
