const { chromium } = require('playwright-core'),
  assert = require('assert');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  let w = +process.argv[2] || 390;
  const p = await b.newPage({
    viewport: { width: w, height: w === 390 ? 844 : 800 },
    reducedMotion: w === 390 ? 'no-preference' : 'reduce',
  });
  const errors = [];
  p.setDefaultTimeout(10000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (e) => {
    if (e.type() === 'warning') console.log(e.text().slice(0, 100));
  });
  await p.route('http://127.0.0.1:8086/**', (r) =>
    r
      .fulfill({
        path:
          require('node:path').resolve(__dirname, '..') +
          (new URL(r.request().url()).pathname === '/'
            ? '/index.html'
            : decodeURIComponent(new URL(r.request().url()).pathname)),
      })
      .catch(() => r.abort()),
  );
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  // 공방 동선만 검증한다. 새 문서마다 무작위 주민 인사를 끄고 파코 안내는 그대로 둔다.
  await p.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      window.ClawEncounter.chance = 0;
    }, { once: true });
  });
  const sleep = (ms) => p.waitForTimeout(ms),
    click = async (s) => {
      await p.locator(s).first().click();
      await sleep(165);
    };
  const snap = async (s) =>
    process.env.TOUR_SCREENSHOTS &&
    p.screenshot({ path: require('node:path').join(process.env.TOUR_SCREENSHOTS, s + w + '.png') });
  try {
    await p.goto('http://127.0.0.1:8086/', { timeout: 20000 });
    await click('#dailyBannerDismiss');
    p.on('dialog', (d) => d.accept());
    await p.evaluate(() => {
      const clock = Date.parse('2026-12-12T12:30:00+09:00');
      Date.now = () => clock;
      const g = ClawTown.game;
      g.state.got.ragdoll = 3;
      g.state.got.siamese = 2;
      g.state.found.ragdoll = g.state.found.siamese = true;
      g.writeProfile();
    });
    const drain = async () => {
      // 파코는 모달이 닫힌 뒤 500ms 간격으로 대화를 꺼낸다. 다음 대화도 기다린다.
      await sleep(320);
      for (let i = 0; ; i++) {
        const skip = '.rt-guest .rt-skip';
        const pending = await p.evaluate(() =>
          Object.values(ClawTown.game.state.paco?.events || {}).includes('queued'));
        if (!pending && !await p.isVisible('.rt-guest')) return;
        assert(i < 6, '공방 대화가 6회 후에도 남아 있음');
        await click(skip);
        await sleep(210);
      }
    };
    const act = async (s) => {
      await sleep(470);
      await click(s);
      if (await p.isVisible('#wsSkip')) await click('#wsSkip');
      if (await p.isVisible('#modal.on #wsDone')) {
        assert(!(await p.isVisible('.rt-guest')));
        await click('#wsDone');
      }
      await drain();
    };
    const stock = () => p.evaluate(() => ClawTown.game.state.workshop);
    const ws = (a) => '[data-ws="' + a + '"]';
    const tab = async (i) => {
      if (await p.isVisible('.ws-panel')) await click('[data-ws=tab]');
      await click('[data-ws=tab][data-id="' + i + '"]');
    };
    await click('.game-dock [data-go=map]');
    await click('.map-pin[data-go=myroom-interior]');
    await p.evaluate(() => {
      window.writer = ClawTown.storage.set;
      ClawTown.storage.set = () => false;
    });
    await act(ws('gift'));
    assert.equal(await stock(), null);
    await p.evaluate(() => {
      ClawTown.storage.set = window.writer;
    });
    await act(ws('gift'));
    assert.equal((await stock()).stock.button, 3);
    assert(await p.isDisabled(ws('gift')));
    await click('.game-dock [data-go=map]');
    await click('.map-pin[data-go=workshop]');
    await p.waitForSelector('.rt-guest .rt-talk');
    await sleep(1050);
    assert.equal(await p.textContent('.rt-guest strong'), '파코');
    assert((await p.textContent('.rt-line')).includes('내가 파코야'));
    await snap('paco');
    const holdings = () => p.evaluate(() => {
      const {coins,tickets,got,found,workshop} = ClawTown.game.state;
      return {coins,tickets,got,found,workshop};
    });
    const original = await holdings();
    const enter = async () => {
      await click('.game-dock [data-go=map]');
      await click('.map-pin[data-go=workshop]');
    };
    // 320은 항상 전체 연습, 390은 FULL_PRACTICE=1로 전체 연습을 실행한다.
    if (w === 390 && !process.env.FULL_PRACTICE) {
      await click('.rt-guest .rt-skip');
      assert(await p.evaluate(() => ClawTown.game.state.workshopTour.skipped && MyRoom.state.owned.cozy_first_bed));
    } else {
      for (const step of ['tradeMenu','wood','gem','drawMenu','draw','craftMenu','bed','craft','exchangeMenu','rates','end']) {
        // 타이핑 중 첫 클릭은 문장 완성, 다음 클릭은 진행. 최대 12줄을 허용한다.
        const maxClicks = 12 * 2;
        for (let i=0; ;i++) {
          await sleep(240);
          if (!await p.isVisible('.rt-guest')) break;
          assert(i < maxClicks, `${w}px ${step}: ${maxClicks}회 클릭 후에도 대사가 남아 있음`);
          await click('.rt-guest .rt-talk');
        }
        if(step==='end') break;
        const selector='[data-practice='+step+']';
        if(step==='gem'){
          await p.reload();
          await sleep(500);
          await p.evaluate(()=>{ WorkshopData.seasons[0].end='2026-12-02'; });
          await enter();
        }
        if(step==="craft") {
          await sleep(400);
          const bounds = await p.locator("#bench").boundingBox();
          assert(bounds.x >= -1 && bounds.x + bounds.width <= w + 1, JSON.stringify(bounds));
          await snap("practice");
        }
        await click(selector);
        if(await p.isVisible('#wsSkip')) await click('#wsSkip');
        if(await p.isVisible('#modal.on #wsDone')) await click('#wsDone');
        assert.deepEqual(await holdings(),original);
      }
    }
    assert(await p.evaluate(() => MyRoom.state.owned.cozy_first_bed));
    await click('.ws-replay');
    await click('.rt-guest .rt-skip');
    assert.deepEqual(await holdings(),original);
    await p.evaluate(()=>{ WorkshopData.seasons[0].end='2027-02-01'; Date.now=()=>Date.parse('2026-12-12T12:30:00+09:00'); });
    await enter();
    await drain();
    assert.equal(await p.evaluate(() => ClawTown.game.state.paco.events.visit), 'done');
    const rect = await p.locator('#bench').boundingBox();
    const scale = Math.max(rect.width / 864, rect.height / 1536);
    const balance = await stock();
    await p.mouse.click(rect.x + rect.width - 165 * scale, rect.y + 350 * scale);
    await p.waitForSelector('.rt-guest');
    await drain();
    assert.deepEqual(await stock(), balance);
    await snap('home');
    assert.equal(await p.locator('#bench nav button').count(), 7);
    assert(
      await p.evaluate(() =>
        WorkshopData.sets.christmas.every((x) => MyRoomData.itemById(x.id).craftOnly),
      ),
    );

    await tab(0);
    await p.locator('#bench .max').nth(4).click();
    assert.equal(
      await p.locator('#bench input').nth(4).inputValue(),
      String((await stock()).stock.button),
    );
    await p.locator('#bench input').nth(4).fill('3');
    await act('[data-ws=trade][data-id="4"]');
    assert.equal((await stock()).stock.gem, 3);
    await tab(1);
    await snap('workshop');
    await act(ws('draw'));
    assert.equal((await stock()).stock.gem, 0);
    await p.evaluate(() => {
      const g = ClawTown.game;
      g.state.workshop.stock.gem = 30;
      g.writeProfile();
    });
    await tab(4);
    await snap('stock');
    await click('[data-ws=info][data-id=button]');
    await click('#wsDone');
    await tab(1);
    await sleep(500);
    await click('[data-ws=draw][data-id="10"]');
    assert.equal(await p.locator('.ws-results>div').count(), 10);
    await p.waitForSelector('#wsDone', { state: 'visible' });
    await sleep(520);
    await snap('results');
    await click('#wsDone');
    await drain();
    assert.equal((await stock()).stock.gem, 0);
    await p.evaluate(() => {
      const g = ClawTown.game;
      Object.assign(g.state.workshop.stock, { piece: 30, wood: 10, paint: 5, fabric: 5, parts: 2 });   /* 시즌 천장 25 → 5 남김 */
      g.writeProfile();
    });
    await tab(3);
    await act('[data-ws=exchange][data-id=xmas_wreath]');
    await tab(2);
    await act('[data-ws=craft][data-id=xmas_wreath]');
    assert((await stock()).crafted.xmas_wreath);
    await tab(0);
    await p.fill('#wsCount', '6');
    assert(await p.isDisabled(ws('cash')));
    await p.fill('#wsCount', '2');
    assert((await p.textContent('#wsPreview')).includes('10코인'));
    await click('#wsMax');
    assert((await p.textContent('#wsPreview')).includes('25코인'));
    await act(ws('cash'));
    assert.equal((await stock()).stock.piece, 0);
    await p.reload();
    await sleep(500);
    assert(await p.evaluate(() => MyRoom.state.owned.xmas_wreath));
    const events = await p.evaluate(() => ClawTown.game.state.paco.events);
    for (const key of ['visit', 'season:winter_preview', 'plan', 'craft'])
      assert.equal(events[key], 'done');
    await click('.game-dock [data-go=map]');
    await click('.map-pin[data-go=myroom-interior]');
    for (const [a, v] of [
      ['shop-cat', 'furniture'],
      ['slot', 'wall_left'],
      ['pick', 'xmas_wreath'],
      ['apply'],
    ]) {
      await click('[data-mr=' + a + ']' + (v ? '[data-v=' + v + ']' : ''));
    }
    assert(await p.evaluate(() => MyRoom.state.layout.wall_left === 'xmas_wreath'));
    assert.deepEqual(
      await p.evaluate(() => {
        const g = ClawTown.game;
        return ['always', 'theme', 'season'].map((cat) => {
          g.state.machine = g.machines.find((m) => m.cat === cat).id;
          return g.pullPrice();
        });
      }),
      [1, 3, 5],
    );
    assert.deepEqual(errors, []);
    console.log('PASS', w);
  } finally {
    await b.close();
  }
})();
