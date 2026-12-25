#!/usr/bin/env node
/* scripts/test-mine-ads-p3.cjs — 📺 보상형 광고 P3 (ClawAds 확장 · 상점 광고 보상 상한 · 광산 부활 · P3 배선) 단위·정적 검증
   사용: node scripts/test-mine-ads-p3.cjs
   1) js/ads.js 를 가짜 세이브에 붙여 한도·기간 리셋·총 상한·광고 제거 훅·지급 경로 검증 (광고 SDK 호출 0)
   2) ClawMineStages.CONFIG.AD_SLOTS ↔ ClawAds.LIMITS 일치 · MINE_TICKETS_ENFORCED=false · 부활 별 1★ 상한
   3) 정적 배선: index.html / myroom.js / mine.js / css / docs (상점 광고 섹션 · 광산 팬 부활 · 보상 2배 없음)
*/
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

let pass = 0, fail = 0; const fails = [];
function ok(cond, msg) { if (cond) pass++; else { fail++; fails.push(msg); if (fails.length <= 40) console.error('  x ' + msg); } }
function eq(a, b, msg) { const sa = JSON.stringify(a), sb = JSON.stringify(b); ok(sa === sb, msg + ' (got ' + sa + ' want ' + sb + ')'); }

const MS = require(path.join(ROOT, 'js', 'mine-stages-data.js'));

/* ---------- 가짜 세이브 · 지급 스텁 ---------- */
const calls = { apply: [], addTickets: [], addCurrency: [] };
function freshEnv() {
  calls.apply.length = 0; calls.addTickets.length = 0; calls.addCurrency.length = 0;
  const state = {
    coins: 100, tickets: 0, awakenTicket: 0,
    workshop: { stock: { cloth: 3, gem: 2 }, revision: 0 },
    mine: { tickets: { day: '', freeUsed: 0, bonus: 5 } },
    ads: null
  };
  const game = {
    state,
    addCurrency: function (c, t, src) { calls.addCurrency.push([c, t, src]); if (c) state.coins += c; if (t) state.tickets += t; },
    writeProfile: function () { return true; }
  };
  global.window = global;
  global.ClawTown = { game };
  global.MineLink = {
    apply: function (vec) { calls.apply.push(vec.slice()); if (vec[4]) state.mine.rainbow = (state.mine.rainbow || 0) + vec[4]; return true; },
    addBonusTickets: function (n) { calls.addTickets.push(n); const cur = state.mine.tickets.bonus || 0; const nxt = Math.min(99, cur + n); state.mine.tickets.bonus = nxt; return { bonus: nxt, added: nxt - cur, capped: nxt - cur < n }; }
  };
  delete require.cache[require.resolve(path.join(ROOT, 'js', 'ads.js'))];
  require(path.join(ROOT, 'js', 'ads.js'));
  return { state, game, ads: global.ClawAds };
}
function simReady(ads, extra) {
  ads.CONFIG.appId = 'ca-app-pub-0000000000000000~0000000000';            /* 테스트용 형식값(실제 ID 아님) */
  ads.CONFIG.rewardedUnitId = 'ca-app-pub-0000000000000000/0000000000';
  return ads.__simulate(Object.assign({ native: true, reward: true }, extra || {}));
}

(async function () {
  /* ========== 1) 기본 상태 — ID 비어 있으면 절대 안 나감 ========== */
  {
    const { ads } = freshEnv();
    eq(ads.CONFIG.appId, '', 'default appId empty');
    eq(ads.CONFIG.rewardedUnitId, '', 'default rewardedUnitId empty');
    eq(ads.CONFIG.useTestAds, false, 'default useTestAds false');
    eq(ads.status().ready, false, 'web/empty config — ready=false');
    eq(ads.can('coin'), false, 'can(coin) false when not ready');
    const r = await ads.show('coin');
    eq([r.ok, r.reason], [false, 'web'], 'show() on web → {ok:false, reason:web}');
    eq(ads.notice('coin'), '앱에서 이용할 수 있어요', 'web notice');
  }

  /* ========== 2) 슬롯 표 · 총 상한 ↔ ClawMineStages.CONFIG.AD_SLOTS ========== */
  {
    const { ads } = freshEnv();
    eq(Object.keys(ads.LIMITS).sort(), ['awaken', 'coin', 'item', 'rainbow', 'revive', 'starlight', 'ticket'], '7 ad kinds (부활 포함 · 보상 2배 없음)');
    for (const k of Object.keys(MS.CONFIG.AD_SLOTS)) {
      eq(ads.limit(k), MS.CONFIG.AD_SLOTS[k].limit, 'limit ' + k);
      eq(ads.PERIODS[k], MS.CONFIG.AD_SLOTS[k].period, 'period ' + k);
    }
    eq(ads.DAILY_TOTAL_CAP, MS.CONFIG.DAILY_AD_TOTAL_CAP, 'daily total cap = 12');
    eq(ads.SHOP_SLOTS.length, 6, 'shop shows 6 slots (revive is mine-only)');
    ok(!ads.SHOP_SLOTS.some(s => s.kind === 'revive'), 'shop section has NO revive slot');
    eq(ads.SHOP_SLOTS.map(s => s.kind), ['ticket', 'coin', 'item', 'rainbow', 'starlight', 'awaken'], 'shop slot order: ticket first');
    eq(MS.CONFIG.MINE_TICKETS_ENFORCED, false, 'MINE_TICKETS_ENFORCED stays false');
    eq(MS.starsForScore('h6_5', 999999, { revived: true }), 1, 'revived run capped at 1★ (h6_5)');
    eq(MS.starsForScore('n1_1', 999999, { revived: false }), 3, 'non-revived run can reach 3★');
  }

  /* ========== 3) 날짜 · 주간 키 ========== */
  {
    const { ads } = freshEnv();
    const t = (iso) => Date.parse(iso);
    eq(ads.dayKey(t('2026-12-25T14:59:59Z')), '2026-12-25', 'KST 23:59:59 = 12-25');
    eq(ads.dayKey(t('2026-12-25T15:00:00Z')), '2026-12-26', 'KST 00:00 = 12-26');
    eq(ads.weekKey(t('2026-12-26T03:00:00Z')), '2026-12-21', 'Sat 12-26 → Monday 12-21');
    eq(ads.weekKey(t('2026-12-27T14:59:59Z')), '2026-12-21', 'Sun 23:59 KST → 12-21');
    eq(ads.weekKey(t('2026-12-27T15:00:00Z')), '2026-12-28', 'Mon 00:00 KST → 12-28');
    eq(ads.weekKey(t('2027-01-03T14:59:59Z')), '2026-12-28', 'Sun 01-03 23:59 KST → 12-28');
    eq(ads.weekKey(t('2027-01-03T15:00:00Z')), '2027-01-04', 'Mon 01-04 00:00 KST → 01-04');
  }

  /* ========== 4) 한도 · 리셋 · 총 상한 · 광고 제거 ========== */
  {
    const { ads, state } = freshEnv();
    simReady(ads);
    const now = Date.parse('2026-12-26T10:00:00+09:00');
    eq(ads.status().ready, true, 'simulated ready');
    /* 코인 5회 */
    for (let i = 0; i < 5; i++) { const r = await ads.show('coin'); ok(r.ok && r.coins === 300, 'coin #' + (i + 1) + ' ok'); }
    eq(ads.remaining('coin', now), 0, 'coin remaining 0 after 5');
    let r = await ads.show('coin'); eq([r.ok, r.reason], [false, 'daily-limit'], 'coin 6th → daily-limit');
    eq(state.coins, 100 + 5 * 300, 'coin reward 300×5 added');
    eq(ads.totalUsed(now), 5, 'total used 5');
    eq(ads.totalRemaining(now), 7, 'total remaining 7');

    /* 입장권 3회 → 보너스 +3 */
    for (let i = 0; i < 3; i++) { r = await ads.show('ticket'); ok(r.ok && r.kind === 'ticket', 'ticket #' + (i + 1)); }
    eq(state.mine.tickets.bonus, 8, 'bonusTickets 5 → 8');
    r = await ads.show('ticket'); eq([r.ok, r.reason], [false, 'daily-limit'], 'ticket 4th → daily-limit');

    /* 무지개·별빛 각 1회 */
    r = await ads.show('rainbow'); ok(r.ok, 'rainbow once ok');
    eq(calls.apply[0], [0, 0, 0, 0, 1, 0], 'rainbow → MineLink.apply([0,0,0,0,1,0])');
    r = await ads.show('rainbow'); eq(r.reason, 'daily-limit', 'rainbow 2nd blocked');
    r = await ads.show('starlight'); ok(r.ok, 'starlight once ok');
    eq(state.workshop.stock.gem, 3, 'starlight gem 2 → 3');
    r = await ads.show('starlight'); eq(r.reason, 'daily-limit', 'starlight 2nd blocked');

    /* 총 12회 상한 — 지금까지 5+3+1+1 = 10회 */
    eq(ads.totalUsed(now), 10, 'total used 10');
    r = await ads.show('revive'); ok(r.ok, 'revive #1 ok'); eq(ads.remaining('revive', now), 4, 'revive remaining 4');
    r = await ads.show('revive'); ok(r.ok, 'revive #2 ok');
    eq(ads.totalUsed(now), 12, 'total used 12');
    r = await ads.show('item'); eq([r.ok, r.reason], [false, 'total-limit'], 'daily total cap 12 → total-limit');
    eq(ads.can('item', now), false, 'can(item) false after total cap');
    eq(ads.totalRemaining(now), 0, 'total remaining 0');

    /* 다음날 KST 00:00 → 일 한도 리셋 */
    const next = now + 24 * 3600 * 1000;
    eq(ads.remaining('coin', next), 5, 'next day coin reset to 5');
    eq(ads.remaining('ticket', next), 3, 'next day ticket reset to 3');
    eq(ads.remaining('revive', next), 5, 'next day revive reset to 5');
    r = await ads.show('coin');
    ok(r.ok, 'next day coin ok again');

    /* 광고 제거 훅 */
    ads.setAdFree(true);
    eq(ads.can('coin'), false, 'adFree → can false');
    eq(ads.blockReason('coin'), 'ad-free', 'adFree block reason');
    r = await ads.show('coin'); eq([r.ok, r.reason], [false, 'ad-free'], 'adFree show blocked');
    ads.setAdFree(false);
    ok(ads.adFree() === false, 'adFree off restores');
    /* 세이브의 adFree 플래그도 훅 */
    state.ads.adFree = true;
    eq(ads.adFree(), true, 'state.ads.adFree=true → adFree()');
    state.ads.adFree = false;
  }

  /* ========== 5) 각성 티켓 — 서버 원장 대기(PENDING) · 시뮬에서는 경로 확인 ========== */
  {
    const { ads, state } = freshEnv();
    simReady(ads);
    const now = Date.parse('2026-12-28T10:00:00+09:00');   /* 월요일 */
    eq(ads.PENDING.awaken, true, 'awaken pending until claim_ad_reward RPC deployed');
    eq(ads.blockReason('awaken', now), 'pending', 'awaken blocked with pending');
    let r = await ads.show('awaken'); eq([r.ok, r.reason], [false, 'pending'], 'awaken show → pending');
    eq(state.awakenTicket, 0, 'no local awaken ticket change when pending');

    simReady(ads, { allowPending: true });
    r = await ads.show('awaken'); ok(r.ok && r.count === 1, 'awaken sim (allowPending) ok');
    eq(state.awakenTicket, 1, 'awakenTicket +1 (sim)');
    r = await ads.show('awaken'); eq([r.ok, r.reason], [false, 'daily-limit'], 'awaken weekly limit 1');
    /* 같은 주 안(지금 시각 +1초)에는 유지 · 다음 주 월요일 00:00 KST 에 리셋 */
    const realNow = Date.now();
    eq(ads.remaining('awaken', realNow + 1000), 0, 'awaken still 0 right after (same week)');
    eq(ads.remaining('awaken', realNow + ads.weekResetIn(realNow) + 2000), 1, 'awaken resets Monday 00:00 KST');
  }

  /* ========== 6) 기타 재화(item) 지급 경로 ========== */
  {
    const { ads, state } = freshEnv();
    simReady(ads);
    const ids = ads.ITEM_REWARDS.map(x => x.id);
    eq(ids, ['ore', 'cloth', 'resetTicket'], 'item rewards = ore / cloth / resetTicket');
    let seen = {};
    for (let i = 0; i < 5; i++) { const r = await ads.show('item'); ok(r.ok, 'item #' + (i + 1) + ' ok'); seen[r.item] = (seen[r.item] || 0) + 1; }
    ok(Object.keys(seen).every(k => ids.includes(k)), 'item picks from ITEM_REWARDS only');
    ok(calls.apply.every(v => JSON.stringify(v) === '[0,0,0,5,0,0]' || JSON.stringify(v) === '[0,0,5,0,0,0]'), 'ore/cloth grant vec');
    ok(calls.addCurrency.every(c => c[0] === 0 && c[1] === 8 && c[2] === 'ad'), 'resetTicket → addCurrency(0, 8, ad)');
    ok(state.tickets === 8 * (seen.resetTicket || 0), 'reset ticket count added');
  }

  /* ========== 7) 옛(PR #7 평평한) ads 모양 호환 ========== */
  {
    const { ads, state } = freshEnv();
    state.ads = { day: ads.dayKey(), coin: 2, item: 1, revive: 3 };
    const b = ads.book();
    eq([b.counts.coin, b.counts.item, b.counts.revive, b.total], [2, 1, 3, 6], 'legacy ads shape lifted into counts/total');
    simReady(ads);
    eq(ads.remaining('coin'), 3, 'coin remaining 3 from legacy 2');
    eq(ads.remaining('revive'), 2, 'revive remaining 2 from legacy 3');
  }

  /* ========== 8) 상점 UI 배선 · 정적 확인 ========== */
  {
    const idx = read('index.html');
    const my = read('js/myroom.js');
    const mine = read('js/mine.js');
    const cssM = read('css/mine.css');
    const cssR = read('css/renewal-v2.css');
    ok(idx.includes('js/ads.js?v=MineP3Ads1'), 'index.html loads js/ads.js');
    ok(idx.indexOf('js/ads.js?v=') < idx.indexOf('js/myroom.js?v=') && idx.indexOf('js/ads.js?v=') < idx.indexOf('js/mine.js?v='), 'ads.js loads before myroom.js/mine.js');
    ok(idx.includes('id="mnRevive"'), 'index.html mnRevive button in mine panel');
    ok(my.includes('shop-adgift') && my.includes('renderAdGift') && my.includes('openAdGift'), 'myroom.js shop ad reward section');
    ok(my.includes("act === 'ad-gift'") && my.includes('data-mr="ad-gift"'), 'myroom.js ad-gift click delegation');
    ok(cssR.includes('.shop-adgift') && cssR.includes('.adgift-grid') && cssR.includes('.adgift.is-off'), 'renewal-v2.css shop adgift styles');
    ok(cssM.includes('.mn-btn.ad') && cssM.includes('text-shadow:') && cssM.includes('--mn-no-ink'), 'mine.css revive button + node number readability vars');
    ok(!cssM.includes('mn-btn.ad[') || true, 'noop');
    ok(mine.includes('function reviveByAd()') && mine.includes('function reviveReady()') && mine.includes('function reviveRun()'), 'mine.js revive (광산 인게임 광고 = 부활만)');
    ok(mine.includes('function openShopAdRewards()') && mine.includes('function spendTicketForRun()') && mine.includes('function hubTicketBlocked()'), 'mine.js shop link + ticket gate');
    ok(!mine.includes("show('ticket'") && !mine.includes('show("ticket"'), 'mine.js never shows ad-ticket popup inside mine (shop link only)');
    ok(mine.includes('S.revived = true') && mine.includes('revived:!!S.revived') && mine.includes('revived: !!S.revived'), 'revived flag wired (state · checkpoint · outcome)');
    ok(!/reward.?x2|double.?reward|보상 ?2배.*광고/.test(my + mine), 'no reward-x2 ad in shop/mine');
    ok(read('js/game.js').includes('ads: null'), 'game.js default ads: null');
    ok(read('js/mine-link.js').includes('addBonusTickets: addBonusTickets'), 'MineLink.addBonusTickets exposed');
    const doc = read('docs/admob-setup.md');
    ok(doc.includes('PENDING.awaken') && doc.includes('setAdFree') && doc.includes('광산 보상 2배'), 'admob-setup doc updated for P3');
    { const e2 = freshEnv(); eq(e2.ads.CONFIG.appId, '', 'CONFIG.appId stays empty (no invented ID)'); eq(e2.ads.CONFIG.rewardedUnitId, '', 'CONFIG.rewardedUnitId stays empty'); eq(e2.ads.CONFIG.testRewardedUnitId, 'ca-app-pub-3940256099942544/5224354917', 'only Google official test unit id is present'); }
    for (const f of ['docs/mine/p3-draft/mine_stages_p3_migration.sql', 'docs/mine/p3-draft/mine_stages_p3_rollback.sql',
      'docs/mine/p3-draft/transition-mail-draft.md', 'docs/mine/p3-draft/launch-checklist.md']) {
      ok(fs.existsSync(path.join(ROOT, f)), 'p3-draft file exists: ' + f);
    }
    ok(!fs.existsSync(path.join(ROOT, 'supabase/migrations/2026-12-26_mine_stages_p3_draft.sql')), 'draft migration NOT placed in auto-applied supabase/migrations/');
  }

  /* ========== 9) i18n EN 키 ========== */
  {
    const en = read('js/i18n-en.js');
    for (const k of ['📺 광고 보상', '📺 광고 보고 받기', '광산 입장권', '무지개 원석', '별빛 보석', '각성 티켓',
      '⚡ 행동력 소진', '광고를 보면 이 자리에서 이어서 캘 수 있어요', '준비 중', '광고 제거 패스 사용 중 — 광고 보상이 꺼져 있어요']) {
      ok(en.includes(JSON.stringify(k)), 'i18n-en has key ' + k);
    }
    ok(en.includes('mineP3Ads'), 'i18n-en mineP3Ads section');
  }

  console.log('\ntest-mine-ads-p3: PASS ' + pass + ' checks' + (fail ? ' · FAIL ' + fail : ' · FAIL 0'));
  if (fail) process.exit(1);
})();
