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
  /* 가방에 보이는 보유 수량만 뽑는다 — 조회 전후 비교용 */
  const amounts = (json) => {
    const s = JSON.parse(json), out = { 코인: s.coins, '초기화 티켓': s.tickets, '각성 티켓': s.awakenTicket,
      '광산 입장권': s.mine.tickets.count, '일반 원석': s.mine.ore, '무지개 원석': s.mine.rainbow, 유물: s.mine.relic };
    const put = (head, o) => { for (const [k, v] of Object.entries(o)) out[head + k] = v && typeof v === 'object' ? v.amount : v; };
    put('교환권:', s.vouchers); put('재료:', s.workshop.stock); put('도안:', s.workshop.plans); put('씨앗:', s.garden.seeds);
    for (const it of s.mine.items) out['장신구:' + it.t] = (out['장신구:' + it.t] || 0) + 1;
    return out;
  };
  const changed = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]);
  const ok = (c, m) => { assert.ok(c, m); checks++; };
  try {
    await p.goto('http://127.0.0.1:8086/', { timeout: 20000 });
    await click('#dailyBannerDismiss');
    await p.evaluate(() => {
      const s = ClawTown.game.state;
      /* 입장권은 날짜가 지나면 5장으로 다시 채워지므로 오늘(KST) 날짜로 넣는다 */
      const day = ClawMineStages.kstDay(Date.now());
      s.coins = 411; s.tickets = 19; s.awakenTicket = 2;
      s.vouchers = { furniture_voucher: 1, title_voucher: { amount: 1 }, doll_voucher: 1 };
      s.workshop = {
        stock: Object.fromEntries(Object.keys(WorkshopData.names).map((k) => [k, 2])),
        plans: Object.assign(
          Object.fromEntries([...WorkshopCore.plans.keys()].slice(0, 5).map((k) => [k, 1])),
          { antique_room_fx: 1, antique_table: 2 },
        ),
      };
      s.mine = { ore: 12, rainbow: 3, relic: 1, tickets: { day, count: 29 }, items: [{ uid: 1, t: 10, lv: 2, owner: 'siamese' }, { uid: 2, t: 11, lv: 0, owner: null }, { uid: 3, t: 10, lv: 0, owner: null }], sets: [null, null, null], next: 4 };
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
    ['코인', '별빛 보석', '초기화 티켓', '각성 티켓', '광산 입장권', '가구 교환권', '인형 교환권', '칭호 교환권',
      '가넷 귀걸이', '토파즈 브로치', '일반 원석', '무지개 원석', '유물',
      '일반 씨앗', '중급 씨앗', '고급 씨앗', '희귀 씨앗', '한정 도안 조각'].forEach((n) => ok(has(all, n), '전체 탭: ' + n));
    ok(all.every((x) => x.imgW > 0), '전체 탭 이미지 깨짐 0');
    const reset = all.find((x) => x.title.startsWith('초기화 티켓 · '));
    ok(reset && /assets\/ui\/tickets\/reset\.png\?v=TicketsArt1$/.test(reset.src), '초기화 티켓 = PR #47 reset.png (TicketsArt1)');
    const aw = all.find((x) => x.title.startsWith('각성 티켓 · '));
    ok(aw && /assets\/ui\/tickets\/awaken\.png\?v=TicketsArt1$/.test(aw.src) && aw.title.includes('2'), '각성 티켓 2장 + awaken.png (TicketsArt1)');
    const fv = all.find((x) => x.title.startsWith('가구 교환권 · '));
    ok(fv && /assets\/ui\/tickets\/furniture\.png\?v=TicketsArt1$/.test(fv.src), '가구 교환권 = PR #47 furniture.png (TicketsArt1)');
    const mt = all.find((x) => x.title.startsWith('광산 입장권 · '));
    ok(mt && /assets\/ui\/tickets\/mine\.png\?v=TicketsArt1$/.test(mt.src) && /· 29$/.test(mt.title), '광산 입장권 29장(mine.tickets.count) + mine.png (TicketsArt1)');
    const ge = all.find((x) => x.title.startsWith('가넷 귀걸이 · '));
    ok(ge && /assets\/mine\/acc\/a10\.webp$/.test(ge.src) && /· 2$/.test(ge.title), '보유 장신구 가넷 귀걸이 2개 + a10.webp');
    const tb = all.find((x) => x.title.startsWith('토파즈 브로치 · '));
    ok(tb && /assets\/mine\/acc\/a11\.webp$/.test(tb.src) && /· 1$/.test(tb.title), '보유 장신구 토파즈 브로치 1개 + a11.webp');
    ok(has(all, '스테인드글라스 빛무리 도안') && has(all, '황동 다리 원형 앤티크 테이블 도안'), '골동품 도안 표시');
    ok(all.some((x) => x.title === '별빛 단추 · 2'), '별빛 단추 2개 표시');

    // 소모품 탭
    await click('[data-group=use]');
    const use = await slots();
    ok(has(use, '초기화 티켓') && has(use, '각성 티켓') && has(use, '가구 교환권'), '소모품 탭: 초기화·각성 티켓·교환권');
    ok(has(use, '광산 입장권'), '소모품 탭: 광산 입장권');
    ok(has(use, '가넷 귀걸이') && has(use, '토파즈 브로치'), '소모품 탭: 보유 장신구');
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
    // 상세: 광산 입장권 (단일 풀 count · 획득처 · 광산 가기)
    await p.evaluate(() => {
      const b = [...document.querySelectorAll('#bagSheet .bag-grid button')].find((x) => x.title.startsWith('광산 입장권 · '));
      b.click();
    });
    await sleep(200);
    const detailMt = await p.innerText('#bagSheet section');
    ok(detailMt.includes('광산 입장권') && detailMt.includes('보유 29개') &&
      detailMt.includes('광산 스테이지에 도전할 때 1장을 써요 · 자정에 5장 미만이면 5장으로 충전') &&
      detailMt.includes('획득처 · 매일 자정 충전 · 광고 보상 · 우편') && detailMt.includes('광산 가기'), '광산 입장권 상세 내용');
    await click('#bagSheet section button');
    // 상세: 가넷 귀걸이 (보유 장신구 · 획득처 · 공방 가기)
    await p.evaluate(() => {
      const b = [...document.querySelectorAll('#bagSheet .bag-grid button')].find((x) => x.title.startsWith('가넷 귀걸이 · '));
      b.click();
    });
    await sleep(200);
    const detailAcc = await p.innerText('#bagSheet section');
    ok(detailAcc.includes('가넷 귀걸이') && detailAcc.includes('보유 2개') &&
      detailAcc.includes('인형에게 착용해 효과를 켜는 장신구예요 · 광산 경험치') &&
      detailAcc.includes('획득처 · 공방 장신구 제작') && detailAcc.includes('공방 가기'), '가넷 귀걸이 상세 내용');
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

    // 가방을 보기만 했을 때 보유 수량이 그대로인지
    const was = amounts(before);
    const now = amounts(await p.evaluate(() => JSON.stringify(ClawTown.game.state)));
    ok(Object.values(was).every(Number.isFinite), '조회 전 수량이 모두 숫자');
    assert.deepStrictEqual(changed(was, now), [], '가방 조회 뒤 수량이 바뀜'); checks++;
    // 비교 자체 점검 — 저장값에서 수량 하나를 바꾸면 그 항목만 잡아낸다
    for (const [name, edit] of [
      ['코인', (s) => { s.coins += 1; }], ['초기화 티켓', (s) => { s.tickets -= 1; }],
      ['광산 입장권', (s) => { s.mine.tickets.count -= 1; }], ['장신구:10', (s) => { s.mine.items.pop(); }],
      ['도안:antique_table', (s) => { s.workshop.plans.antique_table += 1; }], ['재료:button', (s) => { s.workshop.stock.button = 0; }],
      ['씨앗:4', (s) => { delete s.garden.seeds[4]; }], ['교환권:title_voucher', (s) => { s.vouchers.title_voucher.amount = 0; }],
    ]) {
      const s = JSON.parse(before); edit(s);
      assert.deepStrictEqual(changed(was, amounts(JSON.stringify(s))), [name], '수량 변경을 잡지 못함: ' + name); checks++;
    }

    // 0개 숨김 — 각성 티켓·무지개 원석·입장권·장신구·별빛 단추
    await p.keyboard.press('Escape');
    await p.evaluate(() => { const s = ClawTown.game.state; s.awakenTicket = 0; s.mine.rainbow = 0; s.mine.tickets = { day: ClawMineStages.kstDay(Date.now()), count: 0 }; s.workshop.stock.button = 0; s.mine.items = []; });
    await click('#bagOpen');
    const all2 = await slots();
    ok(!has(all2, '각성 티켓'), '각성 티켓 0개면 숨김');
    ok(!has(all2, '무지개 원석'), '무지개 원석 0개면 숨김');
    ok(!has(all2, '별빛 단추'), '별빛 단추 0개면 숨김');
    ok(!has(all2, '광산 입장권'), '광산 입장권 0장이면 숨김');
    ok(!has(all2, '가넷 귀걸이') && !has(all2, '토파즈 브로치'), '보유 장신구 0종이면 숨김');
    ok(has(all2, '일반 원석') && has(all2, '유물'), '나머지 원석·유물은 유지');

    // 가로 오버플로 없음
    const ov = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(!ov, '가로 오버플로 없음');
    ok(errors.length === 0, '콘솔·페이지 오류 0: ' + errors.join(' | '));
    // 입장권 날짜가 지났으면 0장이어도 5장으로 보인다
    await p.keyboard.press('Escape');
    await p.evaluate(() => { ClawTown.game.state.mine.tickets = { day: '2026-12-26', count: 0 }; });
    await click('#bagOpen');
    ok((await slots()).some((x) => x.title === '광산 입장권 · 5'), '날짜가 지난 입장권은 5장으로 표시');
    console.log('PASS ' + checks + ' checks');
  } finally { await b.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
