/* =========================================================
   test-furniture-fx-ui.cjs — ✨ 가구 효과 V1.1 (2차·3차) 화면 검증
   실행: node scripts/test-furniture-fx-ui.cjs [폭]
   · 상점 할인(05) 가격 표기 · 공방 제작 비용(16) · 일일 생산 우편(3차) 수령
   · 장착 0칸일 때 가격이 예전 그대로인지도 함께 확인
   · SCREENSHOTS=<폴더> 를 주면 화면을 저장한다
   ========================================================= */
const { chromium } = require('playwright-core'),
  assert = require('assert'),
  path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SHOTS = process.env.SCREENSHOTS || '';
const W = +process.argv[2] || 390;

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  const p = await b.newPage({
    viewport: { width: W, height: W === 390 ? 844 : 900 },
    reducedMotion: 'reduce',
  });
  const errors = [];
  p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => errors.push(e.message));
  /* 외부 요청(Supabase CDN·폰트)은 테스트에서 막으므로 그 실패는 세지 않는다 */
  p.on('console', (e) => {
    if (e.type() !== 'error') return;
    const t = e.text();
    if (/Failed to load resource/.test(t)) return;
    errors.push('console: ' + t);
  });
  p.on('dialog', (d) => d.accept());
  await p.route('http://127.0.0.1:8086/**', (r) =>
    r.fulfill({
      path: ROOT + (new URL(r.request().url()).pathname === '/'
        ? '/index.html'
        : decodeURIComponent(new URL(r.request().url()).pathname)),
    }).catch(() => r.abort()));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());

  const sleep = (ms) => p.waitForTimeout(ms);
  const click = async (s) => { await p.locator(s).first().click(); await sleep(180); };
  const shot = async (name) => {
    if (!SHOTS) return;
    await p.screenshot({ path: path.join(SHOTS, name + '-' + W + '.png') });
  };
  async function drainTour() {
    for (let i = 0; i < 16; i++) {
      await sleep(220);
      if (await p.isVisible('#residentTour')) {
        await p.locator('#residentTour .rt-skip').first().click({ force: true }).catch(() => {});
        continue;
      }
      if (await p.isVisible('.practice-skip')) {
        await p.locator('.practice-skip').first().click({ force: true }).catch(() => {});
        continue;
      }
      break;
    }
  }
  /* 게스트 세이브에 가구·슬롯을 심고 새로고침 — 실제 저장 경로(myroom 키)를 그대로 쓴다 */
  async function seed(slots, owned) {
    await p.evaluate(([slots, owned]) => {
      const key = 'claw_town_orig_v1:myroom';
      const room = JSON.parse(localStorage.getItem(key) || '{}');
      room.owned = Object.assign({}, room.owned || {}, owned);
      room.effectSlots = slots;
      room.unlockedEffectSlots = Math.max(3, slots.length);
      if (!room.granted) { room.granted = true; }
      localStorage.setItem(key, JSON.stringify(room));
    }, [slots, owned]);
    await p.reload({ waitUntil: 'load' });
    await sleep(500);
    if (await p.isVisible('#dailyBannerDismiss')) await click('#dailyBannerDismiss');
    await drainTour();
  }
  const coins = () => p.evaluate(() => ClawTown.game.state.coins);

  try {
    await p.goto('http://127.0.0.1:8086/', { timeout: 20000 });
    await p.waitForFunction(() => window.ClawTown && ClawTown.game && window.MyRoom, null, { timeout: 12000 });
    if (await p.isVisible('#dailyBannerDismiss')) await click('#dailyBannerDismiss');
    await drainTour();

    /* ---------- 0. 장착 0칸 — 가격이 원가 그대로 ---------- */
    await seed([null, null, null], {});
    await p.evaluate(() => { ClawTown.game.state.coins = 5000; ClawTown.game.writeProfile(); ClawTown.game.refreshWallet(); });
    await click('.game-dock [data-go=map]');
    await click('.map-pin[data-go=myroom-interior]');
    await sleep(400);
    const ticket = '[data-mr="shop-detail"][data-v="ticket"]';
    const openItems = () => click('[data-mr="shop-cat"][data-v="items"]');
    await openItems();
    const plainPrice = await p.textContent(ticket + ' > span:last-child');
    assert.equal(plainPrice.trim(), '35 코인');
    assert.equal(await p.locator(ticket + ' .shop-off').count(), 0);

    /* ---------- 1. 05 상점 할인 ---------- */
    await seed(['xmas_wreath', null, null], { xmas_wreath: true });
    await p.evaluate(() => { ClawTown.game.state.coins = 5000; ClawTown.game.writeProfile(); ClawTown.game.refreshWallet(); });
    await click('.game-dock [data-go=map]');
    await click('.map-pin[data-go=myroom-interior]');
    await sleep(400);
    await openItems();
    const fxPrice = await p.textContent(ticket + ' > span:last-child');
    assert(/^32 코인 /.test(fxPrice.trim()), '05 할인가 32: ' + fxPrice);
    assert.match(await p.textContent(ticket + ' .shop-off'), /-10%$/);
    await shot('shop_discount');
    /* 실제 구매 금액도 할인가 */
    const before = await coins();
    const tickets = () => p.evaluate(() => Number(ClawTown.game.state.tickets) || 0);
    const initial = await tickets();
    await click(ticket);
    assert.match(await p.textContent('.shop-detail'), /개당 32코인/);
    await click('.shop-detail [data-purchase]');
    assert.equal(await tickets(), initial + 1);
    await sleep(400);
    const spent = before - (await coins());
    assert(spent === 32 || spent === 16, '할인가로 결제(환급 06 발동 시 16): ' + spent);

    /* ---------- 2. 알바 보상 01·02 — 감자 알바 마감 화면 ---------- */
    await seed(['starlit_clock', 'xmas_bell_tower', null], { starlit_clock: true, xmas_bell_tower: true });
    await p.evaluate(() => { ClawTown.game.state.coins = 500; ClawTown.game.writeProfile(); ClawTown.game.refreshWallet(); });
    const coinsBeforeJob = await coins();
    await p.evaluate(() => {
      ClawTown.game.showScreen('potato');
    });
    await sleep(400);
    await click('#btnPotato');                       /* 알바 시작 */
    await p.evaluate(() => { ClawTown.game.potato.earned = 20; });   /* 이번 수입 20코인으로 두고 */
    await click('#btnPotato');                       /* 바로 마감 */
    await sleep(600);
    const msg = await p.textContent('#potatoMsg');
    assert(/가구 효과/.test(msg), '알바 결과에 효과 안내: ' + msg);
    const coinsAfterJob = await coins();
    assert(coinsAfterJob - coinsBeforeJob >= 2, '01 증가분 2코인 이상: ' + (coinsAfterJob - coinsBeforeJob));
    await shot('potato_job_effect');

    /* ---------- 3. 16 가구 제작 비용 ---------- */
    await seed(['xmas_shelf', null, null], { xmas_shelf: true });
    /* 공방 연습(투어)은 이미 끝난 상태로 두고 화면만 본다 */
    await p.evaluate(() => {
      ClawTown.game.state.workshopTour = { owner:'guest', index:7, granted:true, done:true };
      /* 도안 1장 + 넉넉한 재료 — 16(-15%) 이면 목재 필요량이 10 → 9 로 보여야 한다 */
      ClawTown.game.state.workshop = { revision:5,
        stock:{ cotton:50, thread:50, cloth:50, button:50, wood:200, fabric:200,
                paint:200, parts:100, gem:20, piece:100 },
        plans:{ starlit_bed:1 }, locked:{}, crafted:{}, gift:-1 };
      ClawTown.game.writeProfile();
    });
    await click('.game-dock [data-go=map]');
    await click('.map-pin[data-go=workshop]');
    await sleep(700);
    await drainTour();
    /* 공방 홈이 아니면 '‹ 공방' 으로 돌아간다 */
    if (!(await p.isVisible('.ws-home')) && await p.isVisible('[data-ws="tab"]')) await click('[data-ws="tab"]');
    await sleep(300);
    await click('[data-ws="tab"][data-id="3"]');   /* 가구 제작 */
    await sleep(400);
    const craftText = await p.textContent('.ws-panel');
    assert(craftText.includes('목재'), '제작 목록 재료 표시');
    assert(/목재\s*200\s*\/\s*34/.test(craftText), '16 적용 목재 40 → 34: ' + craftText.slice(0, 220));
    await shot('workshop_craft_cost');

    /* ---------- 3. 일일 생산 우편(3차) ---------- */
    await seed(['starlit_bed', 'starlit_lamp', 'starlit_secret'],
      { starlit_bed: true, starlit_lamp: true, starlit_secret: true });
    await sleep(600);
    const beforeMail = await coins();
    await click('#btnMail');    await sleep(700);
    const body = await p.textContent('#mailBody');
    assert(body.includes('가구 효과 생산품'), '우편 제목: ' + body.slice(0, 200));
    assert(body.includes('실타래') && body.includes('별빛 보석'), '재료 표시');
    await shot('mailbox_daily');
    /* 편지 열고 보상 받기 */
    await click('.mail-item');
    await sleep(350);
    await shot('mailbox_daily_detail');
    const stockBefore = await p.evaluate(() => (ClawTown.game.state.workshop || {}).stock || {});
    await click('[data-claim]');
    await sleep(800);
    const afterMail = await coins();
    assert(afterMail - beforeMail === 40, '일일 코인 40 지급: ' + (afterMail - beforeMail));
    const stock = await p.evaluate(() => (ClawTown.game.state.workshop || {}).stock || {});
    assert.equal((stock.thread || 0) - (stockBefore.thread || 0), 4, '실타래 +4');
    assert.equal((stock.gem || 0) - (stockBefore.gem || 0), 1, '별빛 보석 +1');
    await shot('mailbox_claimed');
    /* 다시 열어도 오늘 것은 새로 생기지 않는다(1일 1회) */
    await click('#mailClose').catch(() => {});
    await sleep(300);
    await click('#btnMail');
    await sleep(600);
    const again = await p.locator('.mail-item').count();
    assert.equal(again, 1, '오늘 우편은 한 통만: ' + again);
    await click('#mailClose').catch(() => {});

    /* ---------- 4. 마이룸 효과 화면 문구 ---------- */
    await click('.game-dock [data-go=map]');
    await click('.map-pin[data-go=myroom-interior]');
    await sleep(300);
    await p.evaluate(() => ClawTown.game.showScreen('myroom-fx'));
    await sleep(500);
    const fxBody = await p.textContent('#fxBody');
    assert(fxBody.includes('매일 0시 우편함 지급 (보관 7일)'), '효과 화면 문구');
    assert(fxBody.includes('코인 40개'), '일일 생산 합계');
    await shot('myroom_fx_daily');

    assert.deepEqual(errors, [], '콘솔/페이지 에러 없음: ' + errors.join(' | '));
    console.log('PASS — 가구 효과 V1.1 2차·3차 화면 검증 (' + W + 'px)');
  } finally {
    await b.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
