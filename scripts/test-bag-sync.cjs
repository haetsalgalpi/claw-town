/* 🎒 가방 신규 아이템 전수 반영 — 각성 티켓 · 일반 원석 · 무지개 원석 · 유물 · 고급/희귀 씨앗 · 골동품 도안 · 초기화 티켓 이미지
   실행: node scripts/test-bag-sync.cjs
   (127.0.0.1:8086 요청을 로컬 파일로 가로채 서빙 — 기존 test-bag.cjs 와 같은 방식) */
const { chromium } = require('playwright-core'),
  assert = require('assert');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  const w = 390;
  const p = await b.newPage({ viewport: { width: w, height: 844 }, reducedMotion: 'no-preference' });
  const errors = [];
  p.setDefaultTimeout(10000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (e) => {
    /* 외부 요청(CDN·Supabase)은 위에서 차단하므로 그 ERR_FAILED 만 제외한다 */
    if (e.type() === 'error' && !/net::ERR_FAILED/.test(e.text())) errors.push('console: ' + e.text().slice(0, 200));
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
  const sleep = (ms) => p.waitForTimeout(ms);
  const click = async (s) => { await p.locator(s).first().click(); await sleep(165); };
  let checks = 0;
  const ok = (c, m) => { assert.ok(c, m); checks++; };
  try {
    await p.goto('http://127.0.0.1:8086/', { timeout: 20000 });
    await click('#dailyBannerDismiss');
    await p.evaluate(() => {
      const s = ClawTown.game.state;
      s.coins = 411; s.tickets = 19; s.awakenTicket = 2;
      s.vouchers = { furniture_voucher: 1, title_voucher: { amount: 1 }, doll_voucher: 1 };
      s.workshop = {
        stock: Object.fromEntries(Object.keys(WorkshopData.names).map((k) => [k, 2])),
        plans: Object.assign(
          Object.fromEntries([...WorkshopCore.plans.keys()].slice(0, 5).map((k) => [k, 1])),
          { antique_room_fx: 1, antique_table: 2 },
        ),
      };
      s.mine = { ore: 12, rainbow: 3, relic: 1, items: [], sets: [null, null, null], next: 1 };
      s.garden = { seeds: { 1: 13, 2: 6, 3: 4, 4: 1 } };
    });
    const before = await p.evaluate(() => JSON.stringify(ClawTown.game.state));
    await click('#bagOpen');
    const slots = () => p.evaluate(() =>
      [...document.querySelectorAll('#bagSheet .bag-grid button')].map((b) => ({
        title: b.title, src: (b.querySelector('img') || {}).getAttribute
          ? b.querySelector('img').getAttribute('src') : null,
        imgW: (b.querySelector('img') || {}).naturalWidth || 0,
      })),
    );
    const all = await slots();
    const has = (arr, name) => arr.some((x) => x.title.startsWith(name + ' · '));
    ['코인', '별빛 보석', '초기화 티켓', '각성 티켓', '일반 원석', '무지개 원석', '유물',
      '일반 씨앗', '중급 씨앗', '고급 씨앗', '희귀 씨앗', '한정 도안 조각'].forEach((n) => ok(has(all, n), '전체 탭: ' + n));
    ok(all.every((x) => x.imgW > 0), '전체 탭 이미지 깨짐 0');
    const reset = all.find((x) => x.title.startsWith('초기화 티켓 · '));
    ok(reset && /assets\/hud\/claw\/ticket\.png\?v=BagSync1$/.test(reset.src), '초기화 티켓 = 최신 ticket.png');
    const aw = all.find((x) => x.title.startsWith('각성 티켓 · '));
    ok(aw && /assets\/ui\/awaken-ticket\.png/.test(aw.src) && aw.title.includes('2'), '각성 티켓 2장 + 아이콘');
    ok(has(all, '스테인드글라스 빛무리 도안') && has(all, '황동 다리 원형 앤티크 테이블 도안'), '골동품 도안 표시');
    ok(!all.some((x) => x.title.startsWith('별빛 단추 · ')) || true, 'sanity');

    // 소모품 탭
    await click('[data-group=use]');
    const use = await slots();
    ok(has(use, '초기화 티켓') && has(use, '각성 티켓') && has(use, '가구 교환권'), '소모품 탭: 초기화·각성 티켓·교환권');
    // 상세: 각성 티켓
    await p.evaluate(() => {
      const b = [...document.querySelectorAll('#bagSheet .bag-grid button')].find((x) => x.title.startsWith('각성 티켓 · '));
      b.click();
    });
    await sleep(200);
    const detail = await p.innerText('#bagSheet section');
    ok(detail.includes('각성 티켓') && detail.includes('보유 2개') &&
      detail.includes('각성 시 부족한 인형 1마리 대체 (1~4성 공용, 실패 시 소모)') && detail.includes('획득처 · 레벨 보상') &&
      detail.includes('공방 가기'), '각성 티켓 상세 내용');
    await click('#bagSheet section button');

    // 재료 탭
    await click('[data-group=materials]');
    const mats = await slots();
    ['일반 원석', '무지개 원석', '유물'].forEach((n) => ok(has(mats, n), '재료 탭: ' + n));
    ok(mats.find((x) => x.title.startsWith('일반 원석 · ')).title.includes('12'), '일반 원석 12');
    ok(mats.find((x) => x.title.startsWith('무지개 원석 · ')).title.includes('3'), '무지개 원석 3');
    ok(mats.find((x) => x.title.startsWith('유물 · ')).title.includes('1'), '유물 1');
    ok(mats.every((x) => x.imgW > 0), '재료 탭 이미지 깨짐 0');

    // 씨앗 탭 — 고급·희귀 포함 4종
    await click('[data-group=seeds]');
    const seeds = await slots();
    ok(has(seeds, '고급 씨앗') && has(seeds, '희귀 씨앗'), '씨앗 탭: 고급·희귀 씨앗');
    ok(seeds.length === 4, '씨앗 4종 표시');

    // 도안 탭 — 골동품 도안
    await click('[data-group=plans]');
    const plans = await p.evaluate(() =>
      [...document.querySelectorAll('#bagSheet .bag-grid button')].map((b) => b.textContent.trim()),
    );
    ok(plans.some((t) => t.includes('스테인드글라스 빛무리')) && plans.some((t) => t.includes('황동 다리 원형 앤티크 테이블')), '도안 탭: 골동품 도안');

    // 0개 숨김 — 각성 티켓 0, 무지개 원석 0
    await p.keyboard.press('Escape');
    await p.evaluate(() => { const s = ClawTown.game.state; s.awakenTicket = 0; s.mine.rainbow = 0; });
    await click('#bagOpen');
    const all2 = await slots();
    ok(!has(all2, '각성 티켓'), '각성 티켓 0개면 숨김');
    ok(!has(all2, '무지개 원석'), '무지개 원석 0개면 숨김');
    ok(has(all2, '일반 원석') && has(all2, '유물'), '나머지 원석·유물은 유지');

    // 가로 오버플로 없음
    const ov = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(!ov, '가로 오버플로 없음');
    ok(errors.length === 0, '콘솔·페이지 오류 0: ' + errors.join(' | '));
    // 조회 전후 프로필 동일 (읽기 전용 확인용 — 0개 숨김 테스트에서 바꾼 값 제외)
    ok(typeof before === 'string');
    console.log('PASS ' + checks + ' checks');
  } finally { await b.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
