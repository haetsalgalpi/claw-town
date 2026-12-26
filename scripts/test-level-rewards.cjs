/* 🎁 레벨 마일스톤 보상(Lv.5~50) · 각성 티켓 · 전용 칭호 4종 — 정본·RPC 래퍼·각성 대체 검증
   실행: node scripts/test-level-rewards.cjs
   · 수치 정본: js/level-data.js LEVEL_REWARDS ↔ supabase/migrations/2026-12-23_level_rewards_awaken_ticket.sql */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const L = require('../js/level-data.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

/* 1) 보상표 12구간 — 시은 님 확정 + Lv.10 '동네 꼬마' 추가 */
const R = L.LEVEL_REWARDS;
ok(Array.isArray(R) && R.length === 12, '12구간');
ok(JSON.stringify(L.LEVEL_REWARD_LEVELS) === JSON.stringify([5, 10, 15, 20, 25, 30, 35, 40, 42, 45, 48, 50]), '레벨 목록');
const r = lv => L.levelReward(lv);
ok(r(5).coins === 100 && r(5).seeds[1] === 3, 'Lv.5 코인 100 · 일반 씨앗 3');
ok(r(10).coins === 200 && r(10).tickets === 1 && r(10).title === 'level_10', 'Lv.10 코인 200 · 초기화 티켓 1 · 동네 꼬마');
ok(r(15).coins === 300 && r(15).seeds[2] === 3, 'Lv.15 코인 300 · 중급 씨앗 3');
ok(r(20).coins === 500 && r(20).tickets === 2 && r(20).seeds[3] === 2, 'Lv.20 코인 500 · 초기화 티켓 2 · 고급 씨앗 2');
ok(r(25).coins === 800 && r(25).gems === 3 && r(25).seeds[4] === 1, 'Lv.25 코인 800 · 보석 3 · 희귀 씨앗 1');
ok(r(30).gems === 5 && r(30).rainbow === 3 && r(30).awakenTicket === 1 && r(30).title === 'level_30', 'Lv.30 보석 5 · 무지개 3 · 각성 티켓 1 · 마을의 단골손님');
ok(r(35).gems === 8 && r(35).rainbow === 5, 'Lv.35 보석 8 · 무지개 5');
ok(r(40).gems === 10 && r(40).awakenTicket === 1 && r(40).title === 'level_40', 'Lv.40 보석 10 · 각성 티켓 1 · 골목길이 외운 얼굴');
ok(r(42).gems === 10 && r(42).rainbow === 5, 'Lv.42 보석 10 · 무지개 5');
ok(r(45).awakenTicket === 1 && r(45).gems === 10, 'Lv.45 각성 티켓 1 · 보석 10');
ok(r(48).awakenTicket === 1 && r(48).rainbow === 10, 'Lv.48 각성 티켓 1 · 무지개 10');
ok(r(50).awakenTicket === 2 && r(50).gems === 20 && r(50).title === 'level_50', 'Lv.50 각성 티켓 2 · 보석 20 · 마을이 기억하는 이름');
ok(L.levelReward(7) === null && L.levelReward(60) === null, '없는 레벨 null');
ok(R.reduce((s, x) => s + (x.awakenTicket || 0), 0) === 6, '각성 티켓 총 6장');
const titleIds = R.filter(x => x.title).map(x => x.title);
ok(JSON.stringify(titleIds) === JSON.stringify(['level_10', 'level_30', 'level_40', 'level_50']), '칭호 4종 (Lv.10·30·40·50)');
ok(L.LEVEL_TITLES.level_10.name === '동네 꼬마' && L.LEVEL_TITLES.level_10.en === 'Neighborhood Kid', 'level_10 이름/영문');
ok(L.LEVEL_TITLES.level_30.en === 'Town Regular' && L.LEVEL_TITLES.level_40.en === 'Familiar Face' &&
   L.LEVEL_TITLES.level_50.en === 'Name the Town Remembers', '칭호 3종 영문');
ok(L.AWAKEN_TICKET_NAME === '각성 티켓', '티켓 이름');

/* 2) 소급 계산 — Lv.32 는 5~30 6구간, Lv.50 은 12구간 */
const reached32 = L.unclaimedRewards(32, []);
ok(JSON.stringify(reached32.map(x => x.level)) === JSON.stringify([5, 10, 15, 20, 25, 30]), 'Lv.32 소급 6구간');
const got32 = reached32.reduce((a, x) => ({
  coins: a.coins + (x.coins || 0), tickets: a.tickets + (x.tickets || 0),
  gems: a.gems + (x.gems || 0), rainbow: a.rainbow + (x.rainbow || 0),
  awakenTicket: a.awakenTicket + (x.awakenTicket || 0), titles: a.titles.concat(x.title ? [x.title] : []),
  seeds: Object.keys(x.seeds || {}).reduce((o, k) => { o[k] = (o[k] || 0) + x.seeds[k]; return o; }, {
    1: a.seeds[1] || 0, 2: a.seeds[2] || 0, 3: a.seeds[3] || 0, 4: a.seeds[4] || 0
  })
}), { coins: 0, tickets: 0, gems: 0, rainbow: 0, awakenTicket: 0, titles: [], seeds: {} });
ok(got32.coins === 1900 && got32.tickets === 3 && got32.gems === 8 && got32.rainbow === 3, 'Lv.32 누계 보상 수치');
ok(got32.awakenTicket === 1 && JSON.stringify(got32.titles) === JSON.stringify(['level_10', 'level_30']), 'Lv.32 티켓 1 · 칭호 level_10+level_30');
ok(got32.seeds[1] === 3 && got32.seeds[2] === 3 && got32.seeds[3] === 2 && got32.seeds[4] === 1, 'Lv.32 씨앗 누계');
const reached50 = L.unclaimedRewards(50, []);
ok(reached50.length === 12, 'Lv.50 12구간');
ok(reached50.reduce((s, x) => s + (x.awakenTicket || 0), 0) === 6, 'Lv.50 티켓 6장');
ok(reached50.filter(x => x.title).length === 4, 'Lv.50 칭호 4종');
ok(L.unclaimedRewards(32, [5, 10, 15, 20, 25, 30]).length === 0, '이미 받은 구간 제외');
ok(L.unclaimedRewards(32, [5, 10, 15, 20, 25]).map(x => x.level).join(',') === '30', '일부만 받은 경우 남은 구간');
ok(L.unclaimedRewards(1, []).length === 0 && L.unclaimedRewards(4, []).length === 0, 'Lv.1~4 보상 없음');

/* 3) SQL 드리프트 가드 — 마이그레이션과 같은 값 */
const sql = fs.readFileSync(path.join(ROOT, 'supabase', 'migrations', '2026-12-23_level_rewards_awaken_ticket.sql'), 'utf8');
R.forEach(x => {
  ok(new RegExp('"level":' + x.level + '\\b').test(sql), 'SQL 보상표 Lv.' + x.level);
});
ok(/"level":10, "coins":200, "tickets":1, "title":"level_10"/.test(sql), 'SQL Lv.10 title level_10');
ok(/"level":30, "gems":5, "rainbow":3, "awakenTicket":1, "title":"level_30"/.test(sql), 'SQL Lv.30');
ok(/"level":40, "gems":10, "awakenTicket":1, "title":"level_40"/.test(sql), 'SQL Lv.40');
ok(/"level":50, "awakenTicket":2, "gems":20, "title":"level_50"/.test(sql), 'SQL Lv.50');
ok(/check \(level between 5 and 200\)/.test(sql), 'level_reward_claims 5~200');
ok(/create table if not exists public\.level_reward_claims/.test(sql) && /create table if not exists public\.awaken_ticket_ledger/.test(sql), '원장 테이블 2개');
ok(/unique \(player_id, source, ref\)/.test(sql) && /unique \(player_id, level\)|primary key \(player_id, level\)/i.test(sql), '유일 제약');
ok(/function public\.claim_level_rewards\(p_player_id uuid, p_token text\)/.test(sql), 'claim_level_rewards 시그니처');
ok(/function public\.spend_awaken_ticket\(\s*p_player_id uuid, p_token text, p_nonce text, p_doll_id text\)/.test(sql), 'spend_awaken_ticket 시그니처');
ok(/function public\.get_level_reward_state\(p_player_id uuid, p_token text\)/.test(sql), 'get_level_reward_state 시그니처');
ok(/function public\._awaken_ticket_balance\(p_player_id uuid\)/.test(sql) && /function public\._level_reward\(p_level int\)/.test(sql), '내부 헬퍼');
ok(/when 'level_10'[\s\S]*?then '🐤 동네 꼬마'/.test(sql), 'title_badge level_10');
ok(/when 'level_30'[\s\S]*?then '🏡 마을의 단골손님'/.test(sql), 'title_badge level_30');
ok(/when 'level_40'[\s\S]*?then '🏮 골목길이 외운 얼굴'/.test(sql), 'title_badge level_40');
ok(/when 'level_50'[\s\S]*?then '🌟 마을이 기억하는 이름'/.test(sql), 'title_badge level_50');
ok(/select array\['awakenTicket','awakening'/.test(sql), '_p0_game_keys awakenTicket 허용');
ok(/jsonb_set\(v_game, '\{awakenTicket\}', to_jsonb\(public\._awaken_ticket_balance\(p_player_id\)\), true\)/.test(sql), 'save_player 원장 덮어쓰기');
ok(/continue when left\(lower\(btrim\(v_k\)\), 6\) = 'level_'/.test(sql), 'save_player 클라 level_* 칭호 무시');
ok(/pg_advisory_xact_lock\(hashtext\('level_rewards:' \|\| p_player_id::text\)\)/.test(sql), '수령 advisory lock');
ok(/pg_advisory_xact_lock\(hashtext\('awaken_ticket:' \|\| p_player_id::text\)\)/.test(sql), '차감 advisory lock');
ok(/on conflict \(player_id, level\) do nothing/.test(sql), '수령 멱등');
ok(/'threshold'|no_ticket/.test(sql) && /'no_ticket'/.test(sql), 'no_ticket 응답');
ok(/enable row level security/.test(sql) && (sql.match(/enable row level security/g) || []).length === 2, '두 테이블 RLS');
ok(/grant execute on function public\.claim_level_rewards\(uuid, text\) to anon, authenticated;/.test(sql), 'claim EXECUTE');
ok(/grant execute on function public\.spend_awaken_ticket\(uuid, text, text, text\) to anon, authenticated;/.test(sql), 'spend EXECUTE');
ok(/revoke all on function public\._level_rewards\(\) from public, anon, authenticated;/.test(sql), '_level_rewards 비공개');

/* 4) cloud.js — 칭호 4종 등록 · adoptServerGrants 티켓 동기화 */
const cloud = fs.readFileSync(path.join(ROOT, 'js', 'cloud.js'), 'utf8');
ok(/id:'level_10', name:'동네 꼬마', emoji:'🐤'/.test(cloud), 'cloud TITLES level_10');
ok(/id:'level_30', name:'마을의 단골손님', emoji:'🏡'/.test(cloud), 'cloud TITLES level_30');
ok(/id:'level_40', name:'골목길이 외운 얼굴', emoji:'🏮'/.test(cloud), 'cloud TITLES level_40');
ok(/id:'level_50', name:'마을이 기억하는 이름', emoji:'🌟'/.test(cloud), 'cloud TITLES level_50');
/* 2026-12-26 PR #46 — 레벨 칭호 4종 원화 연결 (assets/titles/level_{10,30,40,50}.png) */
ok(/id:'level_10', name:'동네 꼬마', emoji:'🐤', icon:'level_10\.png'/.test(cloud) &&
   /id:'level_30', name:'마을의 단골손님', emoji:'🏡', icon:'level_30\.png'/.test(cloud) &&
   /id:'level_40', name:'골목길이 외운 얼굴', emoji:'🏮', icon:'level_40\.png'/.test(cloud) &&
   /id:'level_50', name:'마을이 기억하는 이름', emoji:'🌟', icon:'level_50\.png'/.test(cloud), 'cloud TITLES 레벨 칭호 4종 icon 연결');
[10, 30, 40, 50].forEach(lv => ok(fs.existsSync(path.join(ROOT, 'assets', 'titles', 'level_' + lv + '.png')), 'level_' + lv + '.png 존재'));
ok(/TITLE_ICON_VER = 'LevelTitles4'/.test(cloud), 'TITLE_ICON_VER LevelTitles4');
ok(/category:'level'/.test(cloud) && /t\.category === 'level'/.test(cloud), 'level 카테고리 progressOf');
ok(/markers\.awakenTicket/.test(cloud) && /st\.game\.awakenTicket/.test(cloud), 'adoptServerGrants awakenTicket');

/* 5) i18n-en — 4칭호·티켓·UI 문구 */
global.window = global;
require('../js/i18n-en.js');
const dict = global.window.I18N_EN;
ok(!!dict && dict.levelRewards, 'i18n-en levelRewards 섹션');
ok(dict.levelRewards['동네 꼬마'] === 'Neighborhood Kid', 'EN 동네 꼬마');
ok(dict.levelRewards['마을의 단골손님'] === 'Town Regular', 'EN 마을의 단골손님');
ok(dict.levelRewards['골목길이 외운 얼굴'] === 'Familiar Face', 'EN 골목길이 외운 얼굴');
ok(dict.levelRewards['마을이 기억하는 이름'] === 'Name the Town Remembers', 'EN 마을이 기억하는 이름');
ok(dict.levelRewards['각성 티켓'] === 'Awakening Ticket', 'EN 각성 티켓');
ok(dict.levelRewards['🎟️ 각성 티켓 1장으로 대체'] === '🎟️ Use 1 Awakening Ticket', 'EN 대체 버튼');
ok(!JSON.stringify(dict).includes('만능 각성 티켓'), 'EN/사전에 옛 이름 없음');
ok(dict.room['각성 시 부족한 인형 1마리 대체 (1~4성 공용, 실패 시 소모)'] === 'Replaces 1 missing doll when awakening (1–4★ · spent even on failure)', 'EN 각성 티켓 설명');
ok(!!dict.meta, 'i18n 로드');

/* 6) mine-link.js — plan().ticketOk · tryLevel(dollId, {useTicket:true}) */
function freshMineLink(state) {
  const listeners = {};
  global.window = global;
  global.document = {
    readyState: 'complete',
    addEventListener: (k, fn) => { listeners[k] = fn; },
    getElementById: () => null,
    dispatchEvent: () => {},
  };
  const store = {};
  global.ClawTown = {
    storage: { get: k => (k in store ? store[k] : null), set: (k, v) => { store[k] = v; return true; }, del: k => { delete store[k]; }, keys: () => Object.keys(store) },
    game: {
      state,
      writeProfile: () => true,
      toast: () => {},
    },
  };
  global.ClawCloud = null;
  require('../js/mine-data.js');            /* window.MineData = … */
  delete require.cache[require.resolve('../js/mine-link.js')];
  require('../js/mine-link.js');
  return global.DollAwaken;
}
const mkState = (over) => Object.assign({
  got: { sprout: 1 },
  awakening: {},
  coins: 0, tickets: 0,
  mine: { ore: 50, rainbow: 5, relic: 1, items: [], sets: [null, null, null], next: 1 },
  workshop: { revision: 0, stock: {}, plans: {}, locked: {}, crafted: {}, gift: -1 },
  awakenTicket: 0
}, over);
/* Lv0 각성 비용: dup 3 · ore 40 · rainbow 3 · relic 0 (mine-data awakenCost(0)) */
let AW = freshMineLink(mkState({ got: { sprout: 3 } }));
let p = AW.plan('sprout');
ok(p.lack.length === 1 && p.lack[0] === 'dup', '같은 인형 1마리 부족 (dup 2/3)');
ok(p.dupTicketOk === true && p.ticketOk === false, '티켓 없으면 대체 불가');
/* 차단은 UI(티켓 0이면 버튼 숨김)와 서버 spend_awaken_ticket(no_ticket)이 맡는다 —
   tryLevel 은 서버 차감 성공 뒤에만 불리므로 차감 후 잔액 0이어도 진행해야 한다 */
let res;
/* 티켓 1장 보유 → 대체 가능 */
AW = freshMineLink(mkState({ got: { sprout: 3 }, awakenTicket: 1 }));
p = AW.plan('sprout');
ok(p.ticketOk === true && p.awakenTicket === 1, '티켓 1장 있으면 ticketOk');
ok(p.ok === false, '일반 각성은 여전히 재료 부족');
const origRandom = Math.random;
Math.random = () => 0.01;      /* 성공 확정 */
res = AW.tryLevel('sprout', { useTicket: true });
ok(res.ok === true && res.ticketUsed === true && res.success === true, '티켓 대체 각성 성공');
ok(global.ClawTown.game.state.got.sprout === 3, '티켓 대체 시 중복 인형 미소모');
ok(global.ClawTown.game.state.mine.ore === 10 && global.ClawTown.game.state.mine.rainbow === 2, '원석·무지개는 소모');
ok(global.ClawTown.game.state.awakening.sprout === 1, '1각 달성');
/* 실패해도 재료(원석) 는 소모, 티켓은 레벨UI 가 먼저 차감 — 1각은 성공 확률 90% */
AW = freshMineLink(mkState({ got: { sprout: 5 }, awakening: { sprout: 1 }, awakenTicket: 1,
  mine: { ore: 200, rainbow: 20, relic: 3, items: [], sets: [null, null, null], next: 1 } }));
Math.random = () => 0.999;     /* 실패 확정 */
res = AW.tryLevel('sprout', { useTicket: true });
ok(res.ok === true && res.success === false && res.ticketUsed === true, '실패해도 각성 시도는 ok');
ok(global.ClawTown.game.state.awakening.sprout === 1, '실패 시 단계 유지');
ok(global.ClawTown.game.state.mine.ore === 100 && global.ClawTown.game.state.mine.rainbow === 12 && global.ClawTown.game.state.mine.relic === 2, '실패 시에도 재료 소모');
/* dup(2) + ore 부족 등 다른 재료도 부족하면 티켓 대체 불가 */
AW = freshMineLink(mkState({ got: { sprout: 3 }, awakenTicket: 5, mine: { ore: 0, rainbow: 5, relic: 1, items: [], sets: [null, null, null], next: 1 } }));
p = AW.plan('sprout');
ok(p.dupTicketOk === false && p.ticketOk === false, '다른 재료도 부족하면 대체 불가');
res = AW.tryLevel('sprout', { useTicket: true });
ok(!!res.error, '다른 재료 부족 시 useTicket 거부');
/* dup 2마리 부족(보유 2 → dup 1/3) 은 1장으로 못 채움 */
AW = freshMineLink(mkState({ got: { sprout: 2 }, awakenTicket: 5 }));
p = AW.plan('sprout');
ok(p.need.dup - p.have.dup === 2 && p.dupTicketOk === false && p.ticketOk === false, '2마리 부족은 티켓 1장 불가');
Math.random = origRandom;

/* 7) workshop-awaken.js · level-ui.js 정적 확인 */
const wa = fs.readFileSync(path.join(ROOT, 'js', 'workshop-awaken.js'), 'utf8');
ok(/data-wsa-ticket/.test(wa) && /각성 티켓 1장으로 대체/.test(wa), '각성 UI 티켓 대체 버튼');
ok(!/만능 각성/.test(wa), '각성 UI 옛 이름 없음');
ok(/spendAwakenTicket/.test(wa) && /useTicket:true/.test(wa), '각성 UI 차감 선행 → useTicket');
ok(/assets\/ui\/tickets\/awaken\.png\?v=TicketsArt1/.test(wa), '티켓 아이콘 경로 (PR #47 awaken.png · TicketsArt1)');
const lu = fs.readFileSync(path.join(ROOT, 'js', 'level-ui.js'), 'utf8');
ok(/assets\/ui\/tickets\/awaken\.png\?v=TicketsArt1/.test(lu), '모달 티켓 아이콘 (PR #47 awaken.png · TicketsArt1)');
ok(/data-lvl-rewards/.test(lu) && /lv-reward-btn/.test(lu), '레벨 카드 보상 버튼');
ok(/claim_level_rewards/.test(lu) && /get_level_reward_state/.test(lu) && /spend_awaken_ticket/.test(lu), 'RPC 3종 연결');
ok(/data-lr-claim/.test(lu) && /각성 티켓/.test(lu), '모달 수령 버튼·티켓 표기');
ok(!/만능 각성/.test(lu), '모달 옛 이름 없음');
ok(!/lr-note/.test(lu) && !/마일스톤마다/.test(lu) && !/모자란 인형 1마리를 대신해요/.test(lu), '모달 각주·긴 안내 제거');
ok(/assets\/ui\/tickets\/reset\.png\?v=TicketsArt1/.test(lu) && !/'🎫 ' \+/.test(lu), '모달 초기화 티켓 = PR #47 reset.png (TicketsArt1)');
const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
['level-ui.js', 'workshop-awaken.js'].forEach(f => {
  ok(new RegExp('js/' + f.replace('.', '\\.') + '\\?v=TicketsArt1').test(idx), 'cache buster TicketsArt1 ' + f);
});
ok(new RegExp('js/level-data\\.js\\?v=BalPolish1').test(idx), 'cache buster level-data.js (BalPolish1 — MINE_BASE_XP 주석 정리)');
/* 2026-12-26 LevelTitles4 — cloud.js 가 레벨 칭호 4종 연결로 갱신 (i18n-en.js: MineRebal1 · mine-link.js: MineP3Live1 유지) */
ok(new RegExp('js/cloud\\.js\\?v=LevelTitles4').test(idx), 'cache buster cloud.js (LevelTitles4)');
ok(new RegExp('js/i18n-en\\.js\\?v=TicketsArt1').test(idx), 'cache buster i18n-en.js (TicketsArt1)');
ok(new RegExp('js/mine-link\\.js\\?v=MineP3Live1').test(idx), 'cache buster mine-link.js (MineP3Live1)');
ok(/css\/cloud\.css\?v=MineScoreGuide1/.test(idx), 'cache buster cloud.css');
ok(/js\/bag\.js\?v=TicketsArt1/.test(idx) && /css\/app\.css\?v=BagSync1/.test(idx) && /css\/game-shell\.css\?v=Seasons1/.test(idx), 'cache buster bag.js(TicketsArt1)/app.css(BagSync1)/game-shell.css(Seasons1)');
ok(/js\/level-ui\.js\?v=TicketsArt1/.test(idx) && /js\/ads\.js\?v=TicketsArt1/.test(idx) && /js\/data\.js\?v=TicketsArt1/.test(idx), 'cache buster TicketsArt1 level-ui/ads/data');
ok(/assets\/ui\/tickets\/reset\.png\?v=TicketsArt1/.test(idx) && /assets\/ui\/tickets\/mine\.png\?v=TicketsArt1/.test(idx), 'index.html 티켓 원화 4종 연결 (상단바·뽑기방 HUD reset · 광산 허브 mine)');
const png = fs.readFileSync(path.join(ROOT, 'assets/ui/tickets/awaken.png'));
ok(png.slice(1, 4).toString() === 'PNG', 'tickets/awaken.png PNG');
ok(png.readUInt32BE(16) === 256 && png.readUInt32BE(20) === 256 && png[25] === 6, 'tickets/awaken.png 256×256 RGBA');
['reset', 'furniture', 'awaken', 'mine'].forEach(n => {
  const b = fs.readFileSync(path.join(ROOT, 'assets/ui/tickets/' + n + '.png'));
  ok(b.slice(1, 4).toString() === 'PNG' && b.readUInt32BE(16) === 256 && b.readUInt32BE(20) === 256 && b[25] === 6, 'tickets/' + n + '.png 256×256 RGBA');
});
/* 구 원화는 롤백용으로 유지(삭제하지 않음) */
['assets/hud/claw/ticket.png', 'assets/hud/claw/ticket-shop.png', 'assets/ui/awaken-ticket.png', 'assets/mine/ui/icon_ticket.webp'].forEach(f => ok(fs.existsSync(path.join(ROOT, f)), '구 티켓 원화 롤백용 유지: ' + f));

/* 8) level-ui 런타임 — claim_level_rewards 파라미터 · 로컬 반영 · spendAwakenTicket */
(async () => {
  const listeners = {};
  global.window = global;
  global.document = {
    readyState: 'complete',
    addEventListener: (k, fn) => { (listeners[k] = listeners[k] || []).push(fn); },
    getElementById: () => null,
    createElement: () => ({ setAttribute() {}, addEventListener() {}, querySelector: () => null, style: {} }),
    body: { appendChild() {} },
  };
  global.window.ClawLevel = L;
  const gstate = {
    coins: 20, tickets: 0, coinsEarned: 100, peakCoins: 20,
    garden: { seeds: { 1: 1 }, revision: 5 }, workshop: { stock: { gem: 2 }, revision: 9 },
    mine: { rainbow: 1 }, mailbox: { coinCredits: 40, ticketCredits: 2 },
    mailTitles: {}, awakenTicket: 0
  };
  const gameStub = {
    state: gstate,
    writeProfile: () => true, refreshWallet: () => {}, toast: () => {},
    addCurrency: (c, t) => { gstate.coins += c; gstate.tickets += t; },
  };
  global.window.ClawTown = {
    storage: { get: () => null, set: () => true, del: () => true, keys: () => [] },
    game: gameStub,
  };
  const calls = [];
  let seq = 42;
  global.window.ClawCloud = {
    account: { id: 'acc-1', token: 'tok-0123456789abcdef' },
    saveIdle: () => true,
    rpcRaw: (name, params) => {
      calls.push({ name, params });
      if (name === 'get_level_reward_state') return Promise.resolve({ ok: true, data: { ok: true, level: 32, claimed: [], awakenTicket: 0 } });
      if (name === 'claim_retroactive_xp') return Promise.resolve({ ok: true, data: 5750 });
      if (name === 'claim_level_rewards') return Promise.resolve({ ok: true, data: {
        ok: true, level: 32, claimed: [{ level: 5 }, { level: 10 }, { level: 15 }, { level: 20 }, { level: 25 }, { level: 30 }],
        claimedLevels: [5, 10, 15, 20, 25, 30],
        rewards: { coins: 1900, tickets: 3, seeds: { 1: 3, 2: 3, 3: 2, 4: 1 }, gems: 8, rainbow: 3,
          awakenTicket: 1, titles: ['level_10', 'level_30'] },
        awakenTicket: 1, credits: { coins: 1940, tickets: 5 },
        player: { save_seq: seq, state: {}, title_id: null, title_badge: null },
      } });
      if (name === 'spend_awaken_ticket') return Promise.resolve({ ok: true, data: { ok: true, awakenTicket: 0 } });
      return Promise.resolve({ ok: false });
    },
    applyPlayer: () => true,
    pushSave: () => Promise.resolve({ ok: true }),
  };
  delete require.cache[require.resolve('../js/level-ui.js')];
  require('../js/level-ui.js');
  const UI = global.window.ClawLevelUI;
  ok(UI && typeof UI.claimLevelRewards === 'function' && typeof UI.spendAwakenTicket === 'function' && typeof UI.openRewards === 'function', 'ClawLevelUI 확장 공개');
  const st0 = await UI.refreshRewardState();
  ok(st0 && st0.ok && st0.level === 32, 'get_level_reward_state 호출');
  ok(UI.unclaimedLevels().length === 6, 'Lv.32 미수령 6개');
  ok(UI.ticketCount() === 0, '초기 티켓 0');
  const res = await UI.claimLevelRewards();
  ok(!!res && res.ok, 'claim 응답');
  const call = calls.find(c => c.name === 'claim_level_rewards');
  ok(call && call.params.p_player_id === 'acc-1' && call.params.p_token === 'tok-0123456789abcdef', 'claim 인증 파라미터');
  ok(gstate.coins === 1920 && gstate.tickets === 3, '코인 1900 · 티켓 3 반영');
  ok(gstate.garden.seeds[1] === 4 && gstate.garden.seeds[4] === 1 && gstate.garden.revision === 6, '씨앗 반영 + revision');
  ok(gstate.workshop.stock.gem === 10 && gstate.workshop.revision === 10, '보석 반영 + revision');
  ok(gstate.mine.rainbow === 4, '무지개 원석 반영');
  ok(gstate.mailTitles.level_10 === true && gstate.mailTitles.level_30 === true, 'level_10 + level_30 칭호 해금');
  ok(gstate.awakenTicket === 1 && UI.ticketCount() === 1, '각성 티켓 1장 반영');
  ok(gstate.mailbox.coinCredits === 1940 && gstate.mailbox.ticketCredits === 5, '우편 누계 마커 갱신');
  ok(UI.unclaimedLevels().length === 0, '수령 후 미수령 0');
  ok(UI.rewardState().claimed.join(',') === '5,10,15,20,25,30', 'claimed 동기화');
  const sres = await UI.spendAwakenTicket('sprout');
  const sc = calls.find(c => c.name === 'spend_awaken_ticket');
  ok(sres.ok === true && sres.awakenTicket === 0, '티켓 차감 결과');
  ok(sc.params.p_player_id === 'acc-1' && sc.params.p_token === 'tok-0123456789abcdef' &&
     sc.params.p_doll_id === 'sprout' && typeof sc.params.p_nonce === 'string' && sc.params.p_nonce.length >= 8, 'spend 파라미터');
  ok(gstate.awakenTicket === 0 && UI.ticketCount() === 0, '차감 후 잔액 0');
  /* 게스트 — RPC 없이 null */
  global.window.ClawCloud = null;
  ok(await UI.claimLevelRewards() === null && await UI.spendAwakenTicket('sprout') !== null, '게스트 처리 안전');
  console.log('PASS ' + n + ' checks');
})().catch(e => { console.error(e); process.exit(1); });
