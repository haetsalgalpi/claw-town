const { chromium } = require('playwright-core'),
  assert = require('assert');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  let w = +process.argv[2] || 390;
  const p = await b.newPage({
    viewport: { width: w, height: w === 390 ? 844 : 800 },
    reducedMotion: 'reduce',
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
  await p.addInitScript(() => {
    window.supabase = {
      createClient: () => ({
        from() {
          return this;
        },
        select() {
          return this;
        },
        order() {
          return this;
        },
        limit() {
          return Promise.resolve({ data: [] });
        },
        rpc: async (n, a) => {
          let data = { ok: true };
          if (n === 'signup_player' || n === 'signup_player_with_privacy')
            data = { ok: true, player_id: 'abcd', session_token: 'fake', player: { nickname: '리나테스트' } };
          if (n === 'get_wish_fountain')
            data.state = JSON.parse(localStorage.getItem('mock')) || ClawWishData.initial();
          if (n === 'make_fountain_wish') {
            data = ClawWishData.localWish(ClawWishData.initial(), Date.now(), 0.3);
            localStorage.setItem('mock', JSON.stringify(data.state));
          }
          return { data };
        },
      }),
    };
  });
  const sleep = (ms) => p.waitForTimeout(ms),
    click = async (s) => {
      await p.locator(s).first().click();
      await sleep(165);
    },
    state = () =>
      p.evaluate(() => [
        document.body.dataset.screen,
        ClawTown.game.state.residentTour?.step,
        document.querySelector('.rt-hint')?.textContent,
        ClawTown.game.phase,
      ]),
    say = async () => {
      await sleep(200);
      for (let i = 0; i < 10 && (await p.locator('.rt-talk').isVisible()); i++) await click('.rt-talk');
      console.log(await state());
    };
  const snap = async (s) =>
    process.env.TOUR_SCREENSHOTS &&
    p.screenshot({ path: require('node:path').join(process.env.TOUR_SCREENSHOTS, s + w + '.png') });
  try {
    await p.goto('http://127.0.0.1:8086/', { timeout: 20000 });
    await click('#dailyBannerDismiss');
    await click('#btnProfile');
    await click('.ct-tab[data-auth=signup]');
    for (const [n, v] of Object.entries({ nick: '리나테스트', pw: 'test1234', rc: '3333' }))
      await p.fill('#cloudForm [name=' + n + ']', v);
    if (await p.locator('#cloudForm [name=privacy]').count()) await p.check('#cloudForm [name=privacy]');
    await click('.cloud-submit');
    await sleep(600);
    await snap('intro');
    await say();
    await click('.game-dock [data-go=map]');
    await click('.map-pin[data-go=lobby]');
    await say();
    await click('.machine-card:not(.is-push)');
    if (process.argv[2] === 'recovery') {
      await click('#btnGrab');
      await p.reload({ timeout: 20000 });
      await sleep(500);
      const info = () => p.evaluate(() => ({ ...ClawTown.game.state.residentTour }));
      assert.equal((await info()).attempts, 1);
      assert.equal((await info()).step, 'miss1');
      await say();
      await click('.game-dock [data-go=map]');
      await click('.map-pin[data-go=lobby]');
      await click('.machine-card:not(.is-push)');
      await p.evaluate(() => {
        ClawTown.game.state.pity = 999;
      });
      await click('#btnGrab');
      await p.waitForFunction(() => ClawTown.game.phase === 'idle', null, { timeout: 18000 });
      await sleep(300);
      assert.equal((await info()).attempts, 2);
      assert.ok((await info()).first);
      let id = (await info()).first;
      await p.reload({ timeout: 20000 });
      await sleep(500);
      assert.equal((await info()).first, id);
      assert.equal((await info()).step, 'prize');
      p.once('dialog', (d) => d.dismiss());
      await click('.rt-skip');
      assert.equal((await info()).done, false);
      p.once('dialog', (d) => d.accept());
      await click('.rt-skip');
      assert.equal((await info()).skipped, true);
      assert(
        await p.evaluate(
          (id) =>
            !ResidentTour.free() &&
            ClawTown.game.state.got[id] === 1 &&
            !MyRoom.state.owned.cozy_first_bed && MyRoom.state.owned.citizen_certificate,
          id,
        ),
      );
      await click('.game-dock [data-go=map]');
      await click('[data-go=myroom-interior].map-pin');
      const cash = await p.evaluate(() => ClawTown.game.state.coins);
      assert.equal(await p.locator('[data-mr=certificate]').count(), 0);   /* 보유 중이면 상점 목록에서 카드 자체를 숨긴다 */
      assert.equal(await p.evaluate(() => ClawTown.game.state.coins), cash);
      await p.reload({ timeout: 20000 });
      await sleep(400);
      assert(await p.evaluate(() => MyRoom.state.owned.citizen_certificate && !ResidentTour.active()));
      await p.evaluate(() => {
        ClawTown.game.state.residentTour = null;
        ClawTown.game.writeProfile();
        MyRoom.state.layout.wall_left = 'citizen_certificate';
        ClawTown.storage.set('myroom', MyRoom.state);
      });
      await p.reload({ timeout: 20000 });
      await sleep(400);
      assert(
        await p.evaluate(
          () =>
            ResidentTour.active() && ClawTown.game.state.residentTour.returning &&
            !document.querySelector('#townGuide').open &&
            MyRoom.state.layout.wall_left === 'citizen_certificate',
        ),
      );
      p.once('dialog', d => d.accept());
      await click('.rt-skip');
      assert(await p.evaluate(() => !MyRoom.state.owned.cozy_first_bed && !ResidentTour.active()));
      await click('.game-dock [data-go=map]');
      await click('.map-pin[data-go=workshop]');
      await p.waitForSelector('.rt-guest');
      assert.equal(await p.textContent('.rt-guest strong'), '파코');
      p.once('dialog', d => d.accept());
      await click('.rt-guest .rt-skip');
      assert(await p.evaluate(() => MyRoom.state.owned.cozy_first_bed && !WorkshopPractice.active()));
      await p.reload();
      await sleep(500);
      assert(await p.evaluate(() => !ResidentTour.active() && ClawTown.game.state.workshopTour.skipped));
      console.log('PASS recovery, returning account, independent skips and rewards');
      return;
    }
    for (let n = 0; n < 3; n++) {
      if (w === 1280)
        await p.evaluate(() => {
          ClawTown.game.world.findContact = () => null;
        });
      await click('#btnGrab');
      await p.waitForFunction(() => ClawTown.game.phase === 'idle', null, { timeout: 14000 });
      await sleep(250);
      console.log(await state());
      if (await p.isVisible('#winAgain')) await click('#winAgain');
      await say();
      if ((await state())[1] === 'toHome') break;
    }
    assert.equal(await p.evaluate(() => ClawTown.game.state.coinsSpent), 0);
    await click('#screen-room .back');
    await click('.game-dock [data-go=myroom]');
    await say();
    await click('[data-sheet=decorSheet]');
    await snap('sheet');
    await click('#mrPartnerEntry');
    await click('[data-mr=partner-pick]');
    await click('[data-mr=partner-set]');
    await click('#screen-myroom-plush .back');
    await say();
    await click('.game-dock [data-go=map]');
    await click('[data-go=diner].map-pin');
    await say();
    await click('[data-go=work].choice');
    if (w === 1280) {
      await click('[data-alba=sandwich]');
      await click('[data-sw=start]');
      await p.evaluate(() => (ClawSandwich.state.left = 1));
      await sleep(1250);
      await click('#swResult [data-go=work]');
      await say();
    } else {
      await click('[data-alba=potato]');
      await click('#btnPotato');
      await click('#btnPotato');
      assert.equal((await state())[1], 'work');
      await click('#btnPotato');
      await p.evaluate(() => (ClawTown.game.potato.left = 1));
      await sleep(1150);
      await say();
    }
    for (let i = 0; i < (w === 1280 ? 2 : 3); i++) await click('.screen.active .back');
    await click('.map-pin[data-go=myroom-interior]');
    await say();
    await click('[data-mr=certificate]');
    await say();
    await click('.game-dock [data-go=myroom]');
    await say();
    await click('[data-sheet=decorSheet]');
    await click('#decorSheet [data-go=myroom-interior]');
    for (const a of [
      'shop-cat:furniture',
      'slot:wall_left',
      'pick-filter:owned',
      'pick:citizen_certificate',
      'apply',
    ]) {
      let [k, v] = a.split(':');
      await click('[data-mr=' + k + ']' + (v ? '[data-v=' + v + ']' : ''));
      console.log(await state());
    }
    await click('.game-dock [data-go=myroom]');
    await say();
    await click('.game-dock [data-go=events]');
    await say();
    assert(await p.isVisible('#fountainPanel'));
    assert(await p.isVisible('.game-dock [data-go=events] #fountainRewardBadge'));
    await click('#wishMake');
    await click('.wish-popup button');
    await say();
    await click('#seasonTab');
    assert(await p.isVisible('#seasonPanel') && !(await p.isVisible('#wishMake')));
    await click('#fountainTab');
    assert(await p.isDisabled('#wishMake'));
    await click('#seasonTab');
    await click('.game-dock [data-go=map]');
    assert(await p.isVisible('#screen-map.active'));
    await click('.game-dock [data-go=events]');
    assert(await p.isVisible('#wishMake'));
    const progress = await p.evaluate(() => ClawTown.game.state.residentTour);
    assert(
      progress.partner &&
        progress.worked &&
        progress.bought &&
        progress.placed &&
        progress.attended &&
        !progress.skipped,
    );
    if (w === 1280) assert.equal(progress.attempts, 3);
    assert(
      await p.evaluate(
        () =>
          MyRoom.state.partner === ClawTown.game.state.residentTour.first &&
          MyRoom.state.layout.wall_left === 'citizen_certificate' &&
          ClawFountain.state().totalWishes === 1,
      ),
    );
    await p.reload();
    await sleep(500);
    assert(await p.evaluate(() => ClawTown.game.state.residentTour.done && !ResidentTour.active()));

    /* 회귀: 하단 독이 숨는 '주방 알바' 화면에서도 튜토리얼이 갇히지 않는다.
       알바를 마친 뒤 시민증을 이미 보유한 계정은 'returnHome' 단계에서 주방 알바 화면에
       남는데, 그 화면에는 마이룸 버튼(하단 독)이 없어 안내가 끊겼다.
       이제는 지금 화면의 뒤로가기를 안내하고, 식당으로 나가면 마이룸 안내가 이어진다. */
    await p.evaluate(() => {
      const g = ClawTown.game;
      g.state.residentTour = {
        started: true, workshopWelcome: false, run: Date.now(), revision: 0,
        step: 'returnHome', line: 1, attempts: 0, first: 'ragdoll', partner: false,
        shifts: g.state.shiftsCompleted, worked: true, bought: true, placed: true,
        attended: true, done: false, skipped: false, returning: true,
      };
      g.writeProfile();
      g.showScreen('work');
    });
    await sleep(500);
    assert.equal(
      await p.evaluate(() => document.querySelector('.screen.active')?.id),
      'screen-work',
    );
    assert(await p.isVisible('#residentTour .rt-ring'));
    assert.equal(await p.textContent('#residentTour .rt-hint'), '화살표를 눌러 돌아가자!');
    await click('.screen.active .back');
    assert.equal(
      await p.evaluate(() => document.querySelector('.screen.active')?.id),
      'screen-diner',
    );
    assert.equal(await p.textContent('#residentTour .rt-hint'), '마이룸으로 돌아가자!');
    console.log('PASS');
  } catch (e) {
    console.log(e.message.slice(0, 400));
    console.log(await state());
    await snap('error');
    process.exitCode = 1;
  } finally {
    await b.close();
    assert.deepEqual(errors, []);
  }
})();
