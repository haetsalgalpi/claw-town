/* 🛠️ P1 표기·화이트리스트 수정 + 『용어·효과 사전』 검증 (2026-12-25 P1Glossary1)
   실행: node scripts/test-p1-glossary.cjs
   · DB 마이그레이션: supabase/migrations/2026-12-25_fix_lost_mitten_title_badge.sql
     (lost_mitten_desk_master 추가 76→77 · secret10 🍀 · 클라이언트 TITLES 77종과 일치)
   · cloud.js shift_veteran = shiftsCompleted + sandwichShifts 합산 진행도
   · 가구 효과·음식·장신구 명칭/적용 범위 · 광산 도움말·정산 XP 상태 · 상점/원석 교환 안내
   · 프리셋 '진열대 생활 효과' — 생활 장신구만(탐험 장신구 제외) · docs/glossary-effects.md */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* =========================================================
   0) 런타임 스텁 · 로드 (data → 클라우드)
   ========================================================= */
const mem = {};
global.window = global;
global.window.addEventListener = () => {};
global.window.removeEventListener = () => {};
global.location = { search: '', href: 'http://localhost/', hostname: 'localhost' };
global.document = {
  readyState: 'loading', addEventListener: () => {}, getElementById: () => null,
  querySelector: () => null, querySelectorAll: () => [], dispatchEvent: () => {}
};
['data', 'paint-world', 'bubbly-bathhouse', 'little-tailor', 'confession-room', 'push-machine', 'aquarium-data', 'wish-data',
 'hidden-titles', 'collections', 'myroom-data'].forEach(f => require('../js/' + f + '.js'));
global.window.ClawTown = {
  storage: {
    get: (k, d) => (k in mem) ? mem[k] : d,
    set: (k, v) => { mem[k] = v; return true; },
    del: k => { delete mem[k]; },
    keys: () => Object.keys(mem)
  },
  game: { state: { coins: 0, coinsSpent: 0, got: {}, found: {} } }
};
global.window.CLAW_SUPABASE = {};
require('../js/cloud.js');
require('../js/furniture-effects.js');
require('../js/mine-data.js');
require('../js/mine-link.js');
const C = window.ClawCloud;
const FX = window.FurnitureFX;
const MD = window.MineData;

/* =========================================================
   1) DB 마이그레이션 — 77종 · lost_mitten_desk_master · secret10 🍀
   ========================================================= */
const sqlPath = 'supabase/migrations/2026-12-25_fix_lost_mitten_title_badge.sql';
const sql = read(sqlPath);
{
  const cases = {};
  for (const m of sql.matchAll(/when '([a-z0-9_]+)'\s+then '([^']+)'/g)) cases[m[1]] = m[2];
  const ids = Object.keys(cases);
  ok(ids.length === 77, 'title_badge 라벨 77개 (76 → 77) — ' + ids.length);
  ok(cases['lost_mitten_desk_master'] === '🧤 한 짝을 잇는 수선사', 'lost_mitten_desk_master 라벨 추가');
  ok(cases['secret10'] === '🍀 행운의 지배자', 'secret10 🍀 서버 배지 = 클라이언트 🍀');
  ok(!sql.includes("'👑 행운의 지배자'"), 'secret10 옛 👑 배지 제거');
  ok(/CREATE OR REPLACE FUNCTION public\.title_badge\(p_title_id text\)/.test(sql), '시그니처 유지 (CREATE OR REPLACE)');
  ok(!/update public\.players|delete from public\.players|truncate/i.test(sql), 'players 데이터 무변경 (DML 없음)');
  ok(srcHas('js/cloud.js', "emoji:'🍀'") && !srcHas('js/cloud.js', "id:'secret10', name:'행운의 지배자', icon:'secret10.png', emoji:'👑'"), '클라이언트 secret10 이모지 🍀');
  function srcHas(f, s) { return read(f).includes(s); }
  /* 클라이언트 TITLES 77종 ↔ SQL 77케이스 완전 일치 */
  /* 양복점·고백 연습실 칭호만 서버 등록 전이다 */
  const PENDING = ['little_tailor_master', 'confession_room_master'];
  ok(C.titles.length === 79 && PENDING.every(id => C.titleById(id)), '클라이언트 TITLES 77종 + 등록 전 2종 — ' + C.titles.length);
  const missing = C.titles.filter(t => !PENDING.includes(t.id) && !(t.id in cases)).map(t => t.id);
  const extra = ids.filter(id => !C.titles.some(t => t.id === id));
  ok(missing.length === 0 && extra.length === 0, 'TITLES ↔ SQL id 완전 일치 (missing ' + missing + ' · extra ' + extra + ')');
  const badLbl = C.titles.filter(t => !PENDING.includes(t.id)).filter(t => { const l = cases[t.id]; return !(l === t.name || l.endsWith(' ' + t.name)); }).map(t => t.id);
  ok(badLbl.length === 0, 'SQL 배지 이름이 클라이언트 이름과 모두 일치 — ' + badLbl.join(','));
  const lmd = C.titleById('lost_mitten_desk_master');
  ok(lmd && lmd.name === '한 짝을 잇는 수선사' && lmd.category === 'collection', 'lost_mitten_desk_master 클라이언트 정의');
  ok(C.titleById('secret10').emoji === '🍀', 'secret10 클라이언트 이모지 🍀');
}

/* =========================================================
   2) shift_veteran — shiftsCompleted + sandwichShifts 합산
   ========================================================= */
{
  const root = new Set(['furniture']);
  ok(typeof C.ctx === 'function' && typeof C.progressOf === 'function', 'cloud.js ctx/progressOf 노출');
  const ts = C.titleById('shift_veteran');
  ok(ts && ts.goal === 50 && ts.metric === 'shiftsCompleted', 'shift_veteran 정의 (goal 50)');
  mem.profile = { shiftsCompleted: 10, sandwichShifts: 5, got: {}, found: {} };
  let pr = C.progressOf(ts);
  ok(C.ctx().shiftsCompleted === 15, 'ctx shiftsCompleted = 10 + 5 = 15');
  ok(pr.cur === 15 && pr.goal === 50 && pr.text === '15 / 50회' && pr.pct === 30 && pr.done === false, '진행도 15 / 50회 (30%)');
  mem.profile = { shiftsCompleted: 0, sandwichShifts: 7, got: {}, found: {} };
  ok(C.progressOf(ts).cur === 7, '샌드위치만 7회 → 진행도 7');
  mem.profile = { shiftsCompleted: 30, sandwichShifts: 20, got: {}, found: {} };
  pr = C.progressOf(ts);
  ok(pr.cur === 50 && pr.done === true && pr.pct === 100 && pr.text === '50 / 50회', '합산 50회 → 달성 100%');
  mem.profile = { shiftsCompleted: 60, got: {}, found: {} };
  ok(C.progressOf(ts).cur === 60, '기존 shiftsCompleted 단독 세이브도 그대로 셈');
  delete mem.profile;
}

/* =========================================================
   3) 가구 효과 정의 — 이름 · 적용 범위 · 단위
   ========================================================= */
{
  const E = FX.EFFECTS;
  ok(E['04'].name === '소원 코인 보상' && /일일 코인 보상/.test(E['04'].full), '04 소원 = 일일 코인 보상만');
  ok(E['05'].name === '가구 상점 할인' && /마이룸 가구 상점/.test(E['05'].full) && /재료 상점·추천 특가·씨앗·음식·뽑기 제외/.test(E['05'].full), '05 = 마이룸 가구 상점 전용');
  ok(E['06'].name === '가구 구매 환급' && /마이룸 가구 상점/.test(E['06'].full) && /50%/.test(E['06'].full) && /재료 상점·추천 특가·씨앗·음식·뽑기 제외/.test(E['06'].full), '06 = 마이룸 가구 상점 구매 환급 (50%)');
  ok(E['12'].name === '정원 수확량' && /별빛 단추 제외/.test(E['12'].full), '12 = 정원 수확량 (별빛 단추 제외)');
  ok(E['14'].name === '일반 재료 교환 비용' && /원석·도안·인형 교환 제외/.test(E['14'].full), '14 = 일반 재료 교환 전용');
  ok(E['15'].name === '일반 재료 교환 추가' && /거래당 1회/.test(E['15'].full) && /원석·도안·인형 교환 제외/.test(E['15'].full), '15 = 일반 재료 교환 1개 추가 (거래당 1회)');
  ok(E['16'].name === '가구 도안 제작 비용' && /장신구 제외/.test(E['16'].full), '16 = 가구 도안 제작 전용 (장신구 제외)');
  ok(E['33'].name === '무지개 전환' && E['33'].unit === '%p' && /일반 원석 → 무지개 원석/.test(E['33'].full), '33 = 무지개 전환 +%p');
  ok(E['34'].name === '수상한 알 유물' && E['34'].unit === '%p' && /기본 30%에 가산/.test(E['34'].full), '34 = 수상한 알 유물 +%p');
  ok(E['03'].name === '인형 판매가' && E['03'].full === '인형 판매가 증가', '03 인형 판매가 기존 통일 유지 (f1ebd9b)');
  /* 상한 불변 */
  ok(E['05'].cap === 50 && E['14'].cap === 50 && E['16'].cap === 50 && E['18'].cap === 50 && E['31'].cap === 15 && E['33'].cap === 100 && E['34'].cap === 100, '효과 상한 불변');
  /* 라벨 표기 (효과 수치·공식은 무변경) */
  ok(FX.label('acorn_table') === '일반 재료 교환 비용 -3%', '라벨 14');
  ok(FX.label('mine_rainbow_terrarium') === '무지개 전환 +4%p', '라벨 33');
  ok(FX.label('mine_relic_stand') === '수상한 알 유물 +5%p', '라벨 34');
}

/* =========================================================
   4) 음식 문구 (game.js FOOD_MENU) — 적용/제외
   ========================================================= */
{
  const g = read('js/game.js');
  ok(g.includes("'인형 판매가 +15% (재료 판매 제외)'"), '핫초코 = 인형 판매가 +15% (재료 판매 제외)');
  ok(g.includes("'마이룸 가구 상점 구매 -5% (재료 상점·추천 특가·씨앗·음식·뽑기 제외)'"), '버터 토스트 05 = 마이룸 가구 상점 전용');
  ok(g.includes("'가구 도안 제작 비용 -10% (장신구 제외)'"), '오므라이스 16 = 가구 도안 제작 전용');
  ok(g.includes("'일반 재료 교환 비용 -10% (원석·도안·인형 제외)'"), '크림스튜 14 = 일반 재료 교환');
  ok(g.includes("'일반 재료 교환 1개 추가 확률 +20%p (거래당 1회 · 원석·도안·인형 제외)'"), '함박스테이크 15 = 거래당 1회');
  ok(g.includes("'정원 수확량 +20% (별빛 단추 제외)'"), '팬케이크 12 = 별빛 단추 제외');
  ok(g.includes("desc:'30초 동안 접시를 알맞은 곳에 정리해요'"), '접시 정리 카드 — 한 줄 설명');
  ok(read('index.html').includes('콤보 보너스는 가구 효과 배수 제외<br>하트를 다 쓰면'), '접시 정리 준비 화면 안내 (BalPolish1 줄바꿈)');
  ok(read('index.html').includes('30초 동안 접시가 한 장씩 나와요'), '접시 정리 준비 화면 30초');
  ok(read('index.html').includes('하트를 다 쓰면 알바 횟수·XP 없이 알바비만 받아요'), '접시 정리 — 하트 소진 시 XP 없음 안내');
}

/* =========================================================
   5) 장신구 ACC — 라벨 · 적용 범위 note
   ========================================================= */
{
  const A = MD.ACC;
  ok(A.length === 12 && A.filter(a => a.kind === 'life').length === 6 && A.filter(a => a.kind === 'mine').length === 6, '장신구 12종 (생활 6 · 탐험 6)');
  ok(A[0].label === '알바 수익' && A[0].note === '접시 정리 콤보 보너스 제외', '루비 반지 — 접시 콤보 제외');
  ok(A[1].label === '정원 수확량' && A[1].note === '별빛 단추 제외', '에메랄드 브로치 — 별빛 단추 제외');
  ok(A[2].label === '판매가' && !A[2].note, '황수정 귀걸이 — 판매가 유지 (안내는 기존 문구)');
  ok(A[3].note === '접시 정리 콤보 보너스 제외', '진주 목걸이 — 접시 콤보 제외');
  ok(A[4].label === '일반 재료 교환 추가' && /일반 재료 교환 전용 \(원석·도안·인형 제외\)/.test(A[4].note) && /거래당 확률로 1개 추가/.test(A[4].note), '오팔 팔찌 — 일반 재료 교환 전용 · 거래당 1개 추가');
  ok(A[5].label === '집게 뽑기 1코인 환급' && /유료 집게 뽑기 성공 시만/.test(A[5].note) && /실패·무료·푸쉬·도안 뽑기 제외/.test(A[5].note), '분홍수정 머리핀 — 유료 집게 성공 시만');
  ok(A[7].label === '본인 충전 −' && /패시브 재능 제외/.test(A[7].note) && /충전 하한 6칸\(치유·수호천사 12칸\)/.test(A[7].note), '자수정 팔찌 — 패시브 제외 · 하한 6/12칸');
  ok(A[8].label === '일반 원석 추가' && A[8].note === '일반 원석 +1개 (상자·알·유물·무지개 제외)', '다이아몬드 반지 — 일반 원석 +1');
  ok(A[9].label === '일반 버섯 회복' && A[9].note === '일반 버섯 전용 (황금 버섯 제외)', '월장석 — 일반 버섯 전용');
  /* 실제 수치·종류 불변 */
  ok(A[4].scales.join(',') === '1.5,2.3,3,3.8,4.5,6' && A[8].scales.join(',') === '5,8,12,16,20,25' && A[9].scales.join(',') === '2,3,4,5,6,8', '장신구 수치 불변');
  /* UI 반영: 공방 카드·착용 줄 hint + 분해 확인문 */
  const wm = read('js/workshop-mine.js');
  ok(/function accHint\(def\)/.test(wm) && wm.includes('return def.note ||') && wm.includes('craftHintHTML') && wm.includes('rowHintHTML'), 'workshop-mine.js — note hint 표시');
  ok(wm.includes('몽글솜·실타래·자투리 원단·일반 원석만 절반(버림) 돌려받고, 무지개 원석·코인은 돌려받지 않아요.'), '분해 확인문 — 앞 4종만 절반 · 무지개·코인 미환급');
  ok(wm.includes('돌려받을 재료: ' + "' + backTxt") || wm.includes("(backTxt ? '돌려받을 재료: ' + backTxt : '돌려받을 재료 없음')"), '분해 확인문 — 실제 반환량 미리보기');
  ok(wm.includes('Only Soft Fluff, Yarn Ball, Cloth Scrap and Regular Ore are refunded at 50%') && wm.includes('Rainbow Ore and coins are not refunded'), '분해 확인문 EN');
  ok(wm.includes('Gear().refund(it)') || /Gear\(\)\.refund\(it\)/.test(wm), '분해 미리보기는 실제 refund() 사용');
  /* refund() 규칙 불변 — 앞 4종만 Math.floor(n/2), 무지개·코인 0 */
  const link = read('js/mine-link.js');
  ok(link.includes('return v.map(function(n, i){ return i < 4 ? Math.floor(n / 2) : 0; });'), 'refund() 규칙 불변 (i<4 절반 · 무지개·코인 0)');
}

/* =========================================================
   6) 프리셋 '진열대 생활 효과' — 생활 장신구만 (탐험 장신구 제외)
   ========================================================= */
{
  global.MyRoom = { state: { plush: { main_display: ['p1', 'p2'], special_display: [] } } };
  global.ClawTown.game.state = {
    coins: 0, got: {},
    workshop: { stock: { cotton: 0, thread: 0, cloth: 0 }, revision: 0 },
    mine: { items: [
      { uid: 1, t: 0, lv: 5, owner: 'p1' },   /* 루비 반지 (생활 01) */
      { uid: 2, t: 4, lv: 5, owner: 'p2' },   /* 오팔 팔찌 (생활 15) */
      { uid: 3, t: 8, lv: 5, owner: 'p1' },   /* 다이아몬드 반지 (탐험) */
      { uid: 4, t: 9, lv: 5, owner: 'p2' },   /* 월장석 (탐험) */
      { uid: 5, t: 6, lv: 5, owner: 'p1' }    /* 사파이어 목걸이 (탐험) */
    ], sets: [null, null, null], next: 6, ore: 0, rainbow: 0, best: 0, bestRunRainbow: 0, relic: 0, party: [] }
  };
  global.ClawTown.game.writeProfile = () => {};
  global.ClawTown.game.earnCoins = () => {};
  global.ClawTown.game.spendCoins = () => {};
  global.ClawTown.game.toast = () => {};
  const life = window.MineAccessories.totals();
  const codes = life.list.map(x => x.e).sort();
  ok(JSON.stringify(codes) === JSON.stringify(['01', '15']), '프리셋 생활 효과 = 생활 장신구(01·15)만 — ' + codes);
  ok(life.list.every(x => x.from === 'acc'), '생활 효과 출처 acc');
  const merged = window.MineAccessories.merge(FX.totals(['starlit_window']));
  const ms = merged.list.map(x => x.e).sort();
  ok(JSON.stringify(ms) === JSON.stringify(['01', '04', '15']), '가구 효과(04)와 합쳐도 탐험 장신구 코드 없음 — ' + ms);
  /* 생활 장신구는 중복 착용 감쇠 없음 (7개 합산) + citrinePct 상한 30 */
  global.ClawTown.game.state.mine.items = Array.from({ length: 7 }, (_, i) => ({ uid: 10 + i, t: 2, lv: 5, owner: 'p1' }));
  ok(window.MineAccessories.citrineRawPct() === 21 && window.MineAccessories.citrinePct() === 21, '황수정 5강 7개 = +21% (감쇠 없음)');
  global.ClawTown.game.state.mine.items.push({ uid: 30, t: 2, lv: 5, owner: 'p1' }, { uid: 31, t: 2, lv: 5, owner: 'p1' }, { uid: 32, t: 2, lv: 5, owner: 'p1' });
  ok(window.MineAccessories.citrinePct() === 30, '황수정 재료 판매 상한 30% 유지');
}

/* =========================================================
   7) 광산 도움말 · 정산 XP 상태
   ========================================================= */
{
  const mine = read('js/mine.js');
  ok(/function rainGuideHTML\(team\)/.test(mine), 'mine.js rainGuideHTML 헬퍼');
  ok(mine.includes('<span>지역 전환율</span> <b>2~12%</b>'), '별을 읽는 자 미보유 — 지역 전환율 2~12% 안내');
  ok(mine.includes('<span>현재 지역 전환율</span> <b>') && mine.includes('별을 읽는 자·가구 33 반영'), '보유 시 — 실제 rainP(지역·재능·가구 33) 표시');
  ok(mine.includes('Math.min(1, Math.max(zoneP, talP) + furnP / 100)'), '표시 산식 = 실제 rainP 와 동일');
  ok(!mine.includes('TP(11).rainbow || 0.14'), '14% 고정 표기 제거');
  ok(mine.includes('일반 원석 추가 +') && mine.includes('일반 버섯 회복 +'), '광산 합산 칩 — 일반 원석·일반 버섯');
  ok(mine.includes('무지개 전환 +') && mine.includes('수상한 알 유물 +') && mine.includes("'%p</span>'"), '광산 가구 칩 — 무지개 전환/수상한 알 유물 +%p');
  ok(mine.includes('패시브 재능 제외 · 충전 하한 6칸(치유·수호천사 12칸)'), '자수정 팔찌 안내 (패시브 제외 · 하한)');
  /* 정산 XP 상태 */
  ok(mine.includes("xtxt = '적립 완료'") && mine.includes("xtxt = '로그인 시 지급'") && mine.includes("xtxt = '제출 실패 (미지급)'") && mine.includes("xtxt = '지급 확인 중…'"), '정산 XP 상태 4종 표기');
  ok(mine.includes("xcell.classList.toggle('not-yet', !d.submitted && xv !== 0)"), '미제출 시 XP 숫자 흐림 처리 (0 XP 제외)');
  ok(mine.includes("if(xv === 0){ xtxt = 'XP 없음'; xcls = 'off'; }"), '0점(0 XP) 상태 표시');
  const idx = read('index.html');
  ok(idx.includes('id="mnSumXpState"') && idx.includes('id="mnSumXpCell"'), 'index.html 정산 XP 상태 요소');
  /* 실제 XP 지급 조건/로직은 그대로 */
  ok(mine.includes("c.rpcRaw('submit_mine_run'") && mine.includes('d.submitted = true') && mine.includes('d.offline = true') && mine.includes('d.submitFailed = true'), '기존 XP 지급 조건·RPC 흐름 유지');
}

/* =========================================================
   8) 상점 안내 · 원석 교환 손실 경고 (수치 = 실제 데이터)
   ========================================================= */
{
  const my = read('js/myroom.js');
  ok(my.includes('재료는 가구 효과(상점 할인·구매 환급) 대상이 아니에요') && my.includes('추천 특가는 가구 효과(상점 할인·구매 환급) 대상이 아니에요'), '재료 상점·추천 특가 제외 안내 1줄');
  /* 05·06 은 일반 상품(가구·초기화 티켓)에만 적용, 재료 상점은 정가 그대로 — 기존 코드 규칙 유지 */
  ok(my.includes('if(plain) return it.price') || my.includes("var unitPay = row ? { base:row[0], price:row[0], pct:0, saved:0 } : shopPrice(good.price);"), '재료 상점 정가(05 제외) 규칙 유지');

  const ws = read('js/workshop.js');
  const oreSell = MD.MINE_SELL.prices.ore, rainSell = MD.MINE_SELL.prices.rainbow;
  const oreCost = 30, rainOut = 1, rainCost = 10, btnOut = 1;
  require('../js/workshop-data.js');
  const WD = window.WorkshopData;
  const btnCoins = (() => {
    const pair = (WD.trades || []).find(([c, r]) => c.button === 1 && r.coins);
    return pair ? pair[1].coins : 0;
  })();
  const loss1 = Math.round((1 - (rainOut * rainSell) / (oreCost * oreSell)) * 100);
  const loss2 = Math.round((1 - (btnOut * btnCoins) / (rainCost * rainSell)) * 100);
  ok(oreSell === 4 && rainSell === 30 && oreCost * oreSell === 120 && rainOut * rainSell === 30 && loss1 === 75, '원석 30 → 무지개 1: 판매 120 → 30 (-75%) 실제 단가와 일치');
  ok(rainCost * rainSell === 300 && btnCoins === 50 && loss2 === 83, '무지개 10 → 단추 1: 판매 300 → 교환 50 (-83%) 실제 단가와 일치');
  ok(ws.includes('⚠️ 판매 단가 기준으로는 손해예요 — 일반 원석 30개(판매 120코인) → 무지개 원석 1개(판매 30코인 · -75%)'), '원석 교환 1종 손실 경고 문구');
  ok(ws.includes('무지개 원석 10개(판매 300코인) → 별빛 단추 1개(교환 50코인 · -83%)'), '원석 교환 2종 손실 경고 문구');
  /* 비율 무변경 */
  ok(JSON.stringify(WD.oreTrades) === JSON.stringify([[{ ore: 30 }, { rainbow: 1 }], [{ rainbow: 10 }, { button: 1 }]]), '원석 교환 비율 불변 (30:1 · 10:1)');
  const wc = read('js/workshop-core.js');
  ok(wc.includes("if (action === 'ore-trade')") && wc.includes('가구 효과 14·15는 기존 재료 교환 전용이라 여기에는 적용하지 않는다'), '원석 교환 14·15 미적용 규칙 유지');
  const wcss = read('css/workshop.css');
  ok(wcss.includes('.ws-fx-note.ws-ore-warn'), '원석 교환 경고 CSS');
  const rcss = read('css/renewal-v2.css');
  ok(rcss.includes('.shop-fx-note'), '상점 제외 안내 CSS');
}

/* =========================================================
   9) 기타 문구 — feature-guides · 도감 수 · i18n EN · 캐시버스터
   ========================================================= */
{
  const fg = read('js/feature-guides.js');
  ok(!fg.includes('보석 두 배'), 'feature-guides.js — 없는 "보석 두 배" 제거');
  ok(fg.includes('블록 파괴, 회복, 원석 추가, 층 복귀'), 'feature-guides.js — 실제 재능 표현');
  const i18n = read('js/i18n-en.js');
  ok(!i18n.includes('보석 두 배') && !i18n.includes('doubling gems'), 'EN feature-guides 키 갱신');
  ok(!i18n.includes('4m부터 일반 원석 후보의 12%'), 'EN 죽은 12% 키 제거');
  /* 172종 → 184종 */
  ok(!read('js/data.js').includes('172종') && !/\d+[종명]/.test(read('js/data.js').match(/id:'theme', tag:'NEW'.*/)[0]), 'data.js 전광판에 고정 수 없음');
  ok(!/'[^'\n]*상시 \d+대[^'\n]*'/.test(read('js/data.js')), 'data.js 배너·전광판에 고정 기계 수 없음');
  const idx = read('index.html');
  ok(!idx.includes('172종') && !idx.includes('172명'), 'index.html 172종/172명 제거');
  /* 인형·기계 수는 오픈일마다 바뀌므로 초기 문구와 검색 설명에 고정하지 않는다 */
  ok(!/184[종명]|기계 \d+대|테마 \d/.test(idx), 'index.html 고정 수 없음');
  ok(idx.includes('id="lobbySub">상시 · 테마 · 시즌 기계와 마을 친구들<'), 'index.html 로비 초기 문구');
  /* 도감 수 실제 = 기간 가려진 인형 제외 (2026-12-25 기준 184) */
  const base = window.CLAW_DATA.DOLLS.filter(d => !d.commemorative);
  ok(base.length === 222, '기념 2종 제외 기본 도감 222종 (양복점 14종·고백 연습실 12종은 오픈 전 숨김)');
  /* EN 번역 — 새 이름/문구 */
  const need = [
    ['"소원 코인 보상": "Wish coin reward"', 'EN 04 이름'],
    ['"가구 상점 할인": "Furniture shop discount"', 'EN 05 이름'],
    ['"가구 구매 환급": "Furniture refund chance"', 'EN 06 이름'],
    ['"정원 수확량": "Garden yield"', 'EN 12 이름'],
    ['"일반 재료 교환 추가": "Extra regular material trade"', 'EN 15 이름'],
    ['"무지개 전환": "Rainbow conversion"', 'EN 33 이름'],
    ['"수상한 알 유물": "Mystery egg relic"', 'EN 34 이름'],
    ['"무지개 전환 +{0}%p": "Rainbow conversion +{0}%p"', 'EN 33 패턴'],
    ['"수상한 알 유물 +{0}%p": "Mystery egg relic +{0}%p"', 'EN 34 패턴'],
    ['"적립 완료": "Credited"', 'EN 적립 완료'],
    ['"로그인 시 지급": "Credited after login"', 'EN 로그인 시 지급'],
    ['"제출 실패 (미지급)": "Submit failed (not credited)"', 'EN 제출 실패'],
    ['"지역 전환율": "Zone conversion rate"', 'EN 지역 전환율'],
    ['"집게 뽑기 1코인 환급": "Claw pull 1-coin refund"', 'EN 분홍수정'],
    ['"일반 버섯 회복": "Regular mushroom heal"', 'EN 월장석'],
    ['"⚠️ 판매 단가 기준으로는 손해예요 — 일반 원석 30개(판매 120코인) → 무지개 원석 1개(판매 30코인 · -75%)": "⚠️ A loss at sell prices — 30 regular ore (sell 120 coins) → 1 rainbow ore (sell 30 coins · -75%)"', 'EN 원석 경고 1'],
    ['"재료는 가구 효과(상점 할인·구매 환급) 대상이 아니에요": "Materials are not eligible for furniture effects (shop discount / purchase refund)"', 'EN 재료 상점 안내'],
    ['"유료 집게 뽑기 성공 시만 (실패·무료·푸쉬·도안 뽑기 제외)": "Paid claw pulls only, on success (misses, free pulls, push machine, blueprint draws excluded)"', 'EN 분홍수정 note'],
    ['"일반 원석 +1개 (상자·알·유물·무지개 제외)": "+1 regular ore (chests, eggs, relics, rainbow excluded)"', 'EN 다이아 note'],
    ['"액티브 재능만 (패시브 재능 제외) · 충전 하한 6칸(치유·수호천사 12칸)": "Active talents only (passive excluded) · charge floor 6 (Healing Angel / Guardian Angel 12)"', 'EN 자수정 note'],
    ['"하트를 다 써서 알바 횟수·XP는 쌓이지 않았어요": "Out of hearts — no shift count or XP this time"', 'EN 접시 실패 안내'],
  ];
  need.forEach(([s, m]) => ok(i18n.includes(s), m));
  /* 캐시버스터 — 2026-12-25 SoundVol1 로 갱신된 파일 + VoiceFix1(변경 없음) · BalPolish1 · P1Glossary1 유지 파일 */
  const soundVol = ['js/voice.js'];
  ok(/js\/audio\.js\?v=TabPop1/.test(idx), '캐시버스터 TabPop1 js/audio.js');
  ok(/js\/game\.js\?v=ConfessJan1/.test(idx), '캐시버스터 Mastery2 js/game.js');
  ok(/js\/i18n-en\.js\?v=CfrRoomJan1/.test(idx), '캐시버스터 Mastery2 js/i18n-en.js');
  soundVol.forEach(f => {
    ok(new RegExp(f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\?v=SoundVol1').test(idx), '캐시버스터 SoundVol1 ' + f);
  });
  /* 2026-12-25 Seasons1 — game-shell.css 는 계절 배경 배포로 갱신 */
  ok(/css\/game-shell\.css\?v=P70Dec28h/.test(idx), '캐시버스터 Seasons1 css/game-shell.css');
  const voiceFix = ['js/feature-guides.js'];
  voiceFix.forEach(f => {
    ok(new RegExp(f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\?v=VoiceFix1').test(idx), '캐시버스터 VoiceFix1 ' + f);
  });
  ok(/js\/encounter\.js\?v=MineRebal1/.test(idx) && /js\/mine-stages-data\.js\?v=B8Dec28/.test(idx), '캐시버스터 MineRebal1 js/encounter.js · js/mine-stages-data.js (리밸런싱 · 리나 대사)');
  const balPolish = ['css/dish.css',
    'js/level-data.js', 'js/mine-score.js'];
  ok(/css\/renewal-v2\.css\?v=TicketsArt1/.test(idx), '캐시버스터 TicketsArt1 css/renewal-v2.css');
  ok(/js\/mine\.js\?v=B8Dec28/.test(idx), '캐시버스터 MineConflict1 js/mine.js');
  balPolish.forEach(f => {
    ok(new RegExp(f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\?v=BalPolish1').test(idx), '캐시버스터 BalPolish1 ' + f);
  });
  ok(/css\/mine\.css\?v=AccRate1/.test(idx), '캐시버스터 EnergyBar1 css/mine.css');
  const keepP1 = ['css/workshop.css'];
  ok(/js\/workshop-mine\.js\?v=AccRate1/.test(idx), '캐시버스터 AccRate1 js/workshop-mine.js (강화 확률)');
  ok(idx.includes('js/workshop.js?v=CastlePuff1'), '캐시버스터 CastlePuff1 js/workshop.js');
  ok(idx.includes('js/dish.js?v=B8Dec28') && idx.includes('js/garden.js?v=B8Dec28'), '캐시버스터 dish.js HeartPay1 · garden.js CastlePuff1');
  /* 2026-12-26 LevelTitles4 — cloud.js 는 레벨 칭호 4종 원화 연결로 갱신 */
  ok(/js\/cloud\.js\?v=JanBan1/.test(idx), '캐시버스터 CoinReset1 js/cloud.js');
  ok(/js\/myroom\.js\?v=CfrRoom1/.test(idx), '캐시버스터 TicketsArt1 js/myroom.js');
  ok(/js\/data\.js\?v=TailorJan1/.test(idx), '캐시버스터 TicketsArt1 js/data.js (상점 초기화 티켓 원화)');
  ok(idx.includes('js/furniture-effects.js?v=CfrRoom1'), '캐시버스터 JobCap1 js/furniture-effects.js');
  ok(/js\/mine-data\.js\?v=Confess1/.test(idx), '캐시버스터 Region1Ease js/mine-data.js');
  keepP1.forEach(f => {
    ok(new RegExp(f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\?v=P1Glossary1').test(idx), '캐시버스터 P1Glossary1 유지 ' + f);
  });
  ok(/js\/mine-link\.js\?v=AccRate1/.test(idx) && /js\/workshop-core\.js\?v=PresetOreEx1/.test(idx), 'mine-link MineP3Live1 · 무변경 workshop-core PresetOreEx1 유지');
  ok(!/css\/mine\.css\?v=CitrineMat1/.test(idx) && !/js\/dish\.js\?v=DishPrd1/.test(idx) && !/js\/cloud\.js\?v=MoonlightFix1/.test(idx), '옛 캐시버스터 잔존 없음');
}

/* =========================================================
   10) 『용어·효과 사전』 문서
   ========================================================= */
{
  const doc = read('docs/glossary-effects.md');
  ok(doc.includes('단일 기준') || doc.includes('정식 기준'), '문서 상단 — 단일 기준 안내');
  ['01', '34', '35'].forEach(c => ok(doc.includes('`' + c + '`'), '가구 효과 코드 ' + c));
  ok(doc.includes('lost_mitten_desk_master') === false, '사전은 칭호 화이트리스트 문서가 아님 (참고 메모만)');
  ok(doc.includes('정원 수확량') && doc.includes('가구 상점 할인') && doc.includes('무지개 전환') && doc.includes('수상한 알 유물'), '가구 효과 정식 이름');
  ['루비 반지', '에메랄드 브로치', '황수정 귀걸이', '진주 목걸이', '오팔 팔찌', '분홍수정 머리핀',
   '사파이어 목걸이', '자수정 팔찌', '다이아몬드 반지', '월장석 펜던트', '가넷 귀걸이', '토파즈 브로치'].forEach(x => ok(doc.includes(x), '장신구 12종: ' + x));
  ok(doc.includes('파괴의 화신') && doc.includes('별을 읽는 자') && doc.includes('치유의 천사'), '광산 재능 12종');
  ok(doc.includes('3×3') && doc.includes('5×5') && doc.includes('floor = 0') && doc.includes('진짜 3×3(9칸)') && doc.includes('20칸') && doc.includes('15칸'), '3×3/5×5 — 파괴의 화신 진짜 정사각형 · 균열 기존 동작 유지');
  ok(doc.includes('기본 점수 ÷ 50 (가넷 귀걸이 +% 적용 · 토파즈 브로치 제외 · 0점=0 XP)'), '사전 광산 XP 비례식');
  ok(doc.includes('| 접시 정리 | 30초 · 목숨 ♥3 |') && doc.includes('정답/20'), '사전 접시 정리 30초 · XP 목표 20장');
  ok(doc.includes('collector200') && doc.includes('196'), 'collector200 최대 196종 (미결정 주의)');
  ok(doc.includes('150') && doc.includes('콤보') && doc.includes('shiftsCompleted') && doc.includes('sandwichShifts'), '알바 3종 정산·XP·가구 효과');
  ok(doc.includes('접시 정리') && doc.includes('샌드위치') && doc.includes('감자 깎기'), '알바 3종 이름');
  ok(doc.includes('절반(버림)') && doc.includes('무지개 원석') && doc.includes('-75%') && doc.includes('-83%'), '분해·원석 교환 손실');
  ok(doc.includes('15번') || doc.includes('15회'), '공방 교환 15번 상한 (경제 P1 메모)');
}

console.log('🛠️ test-p1-glossary: ' + n + ' checks OK');
