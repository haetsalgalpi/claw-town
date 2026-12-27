/* 💎 신규 광산 장신구 2종 — 가넷 귀걸이(t=10 · 광산 경험치) · 토파즈 브로치(t=11 · 광산 점수) 검증
   실행: node scripts/test-mine-acc-10-11.cjs
   · 정의/제작·강화·장착·분해: js/mine-data.js · js/mine-link.js
   · 점수/경험치 보너스: js/mine-score.js · js/mine.js (accBonusPct(11)=점수 · accBonusPct(10)=경험치)
   · EN 번역: js/i18n-en.js · 캐시버스터: index.html · 서버 매핑: supabase/migrations/2026-12-23_mine_acc_10_11.sql
   · 임시 아이콘 슬롯: js/workshop-mine.js · css/mine.css (a10.webp / a11.webp 를 올리면 자동 교체) */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* ── 1) 정의 ── */
global.window = global;
require('../js/mine-data.js');
const D = global.MineData;
ok(Array.isArray(D.ACC) && D.ACC.length === 12, 'ACC 12종');
const GARNET = D.ACC[10], TOPAZ = D.ACC[11];
ok(GARNET.name === '가넷 귀걸이' && GARNET.kind === 'mine' && GARNET.label === '광산 경험치' && GARNET.unit === '%' &&
   JSON.stringify(GARNET.scales) === JSON.stringify([2, 4, 6, 8, 10, 12]) && GARNET.mat === 1,
   'ACC[10] 가넷 귀걸이 · 광산 경험치 2~12% · mat 1');
ok(TOPAZ.name === '토파즈 브로치' && TOPAZ.kind === 'mine' && TOPAZ.label === '광산 점수' && TOPAZ.unit === '%' &&
   JSON.stringify(TOPAZ.scales) === JSON.stringify([2, 4, 6, 8, 10, 12]) && TOPAZ.mat === 2,
   'ACC[11] 토파즈 브로치 · 광산 점수 2~12% · mat 2');
ok(GARNET.art === 'assets/mine/acc/a10.webp' && TOPAZ.art === 'assets/mine/acc/a11.webp',
   '원화 교체 슬롯 a10.webp / a11.webp');
ok(GARNET.emoji === '🍷' && TOPAZ.emoji === '💠', '임시 이모지 아이콘');
/* 임시 이모지 원화 파일이 슬롯 경로에 220×220 RGBA webp 로 들어 있다 — 원화가 오면 같은 파일만 교체 */
['a10.webp', 'a11.webp'].forEach(f => {
  const p = path.join(ROOT, 'assets/mine/acc', f);
  ok(fs.existsSync(p), '임시 아이콘 파일 존재 ' + f);
  const buf = fs.readFileSync(p);
  ok(buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP', f + ' WEBP 시그니처');
  ok(buf.length > 2000 && buf.length < 40000, f + ' 크기 적정 (' + buf.length + 'B)');
});
/* 기존 10종 원화는 그대로 남아 있다 */
for (let i = 0; i <= 9; i++) ok(fs.existsSync(path.join(ROOT, 'assets/mine/acc/a' + i + '.webp')), '기존 원화 a' + i + '.webp 유지');
/* 기존 10종 정의는 그대로 */
const OLD = [
  ['루비 반지', 'life', '알바 수익', 0], ['에메랄드 브로치', 'life', '정원 수확량', 1],
  ['황수정 귀걸이', 'life', '판매가', 2], ['진주 목걸이', 'life', '알바 2배', 0],
  ['오팔 팔찌', 'life', '일반 재료 교환 추가', 1], ['분홍수정 머리핀', 'life', '집게 뽑기 1코인 환급', 2],
  ['사파이어 목걸이', 'mine', '시작 에너지', 0], ['자수정 팔찌', 'mine', '본인 충전 −', 1],
  ['다이아몬드 반지', 'mine', '일반 원석 추가', 2], ['월장석 펜던트', 'mine', '일반 버섯 회복', 0]
];
OLD.forEach((o, i) => ok(D.ACC[i].name === o[0] && D.ACC[i].kind === o[1] && D.ACC[i].label === o[2] && D.ACC[i].mat === o[3],
  '기존 ACC[' + i + '] 유지 ' + o[0]));

/* ── 2) 제작 비용 ── */
const c10 = D.cost(10, -1), c11 = D.cost(11, -1);
/* [몽글솜, 실타래, 자투리 원단, 일반 원석, 무지개 원석, 코인] — 탐험용 무거운 첫 제작 */
ok(c10[0] === 0 && c10[1] === 50 && c10[2] === 0 && c10[3] === 30 && c10[4] === 2 && c10[5] === 0, '가넷 첫 제작 = 실타래 50 · 원석 30 · 무지개 2');
ok(c11[0] === 0 && c11[1] === 0 && c11[2] === 50 && c11[3] === 30 && c11[4] === 2 && c11[5] === 0, '토파즈 첫 제작 = 자투리 원단 50 · 원석 30 · 무지개 2');
ok(JSON.stringify(D.cost(10, 0)) === JSON.stringify([0, 20, 0, 10, 0, 30]), '강화 0→1 비용 공통 RECIPES[0] (실타래 20·원석 10·코인 30)');
ok(JSON.stringify(D.cost(11, 4)) === JSON.stringify([0, 0, 200, 100, 5, 350]), '강화 4→5 비용 공통 RECIPES[4] (자투리 원단 200·원석 100·무지개 5·코인 350)');

/* ── 3) MineLink · MineGear 런타임 (제작·강화·장착·분해·저장 정리) ── */
function freshEnv(state) {
  global.window = global;
  global.document = { readyState: 'complete', addEventListener: () => {}, getElementById: () => null, dispatchEvent: () => {} };
  global.ClawTown = {
    storage: { get: () => null, set: () => true, del: () => {} },
    game: {
      state,
      writeProfile: () => true,
      earnCoins: (x) => { state.coins += x; },
      spendCoins: (x) => { state.coins -= x; }
    }
  };
  global.ClawCloud = null;
  require('../js/mine-data.js');
  delete require.cache[require.resolve('../js/mine-link.js')];
  require('../js/mine-link.js');
  return { Link: global.MineLink, Gear: global.MineGear };
}
const mkState = (over) => Object.assign({
  coins: 500, tickets: 0, got: { baby_seal: 3 },
  mine: { ore: 100, rainbow: 10, relic: 0, items: [], sets: [null, null, null], next: 1, best: 0, first25: false, lastRun: '' },
  workshop: { revision: 0, stock: { cotton: 1000, thread: 1000, cloth: 1000 }, plans: {}, locked: {}, crafted: {}, gift: -1 }
}, over);

let st = mkState({});
let env = freshEnv(st);
let L = env.Link, G = env.Gear;
ok(L.describe(10, 0) === '광산 경험치 +2%' && L.describe(10, 5) === '광산 경험치 +12%', '가넷 describe');
ok(L.describe(11, 0) === '광산 점수 +2%' && L.describe(11, 5) === '광산 점수 +12%', '토파즈 describe');

/* 가넷 귀걸이 제작 */
let r = G.craft(10);
ok(r.ok && r.name === '가넷 귀걸이' && r.uid === 1, '가넷 귀걸이 제작');
ok(st.workshop.stock.thread === 950 && st.mine.ore === 70 && st.mine.rainbow === 8 && st.coins === 500, '제작 재료 차감(실타래 50·원석 30·무지개 2)');
ok(st.mine.items.length === 1 && st.mine.items[0].t === 10 && st.mine.items[0].lv === 0 && st.mine.items[0].owner === null, '제작 아이템 t=10 lv0');
/* 강화 */
r = G.upgrade(1);
ok(r.ok && r.lv === 1 && st.mine.items[0].lv === 1, '가넷 0→1강');
ok(st.workshop.stock.thread === 930 && st.mine.ore === 60 && st.coins === 470, '강화 재료 차감(실타래 20·원석 10·코인 30)');
/* 장착·해제 */
r = G.equip(1, 'baby_seal');
ok(r.ok && G.itemOfDoll('baby_seal').uid === 1 && G.find(1).owner === 'baby_seal', '가넷 장착');
r = G.unequip(1);
ok(r.ok && G.find(1).owner === null, '가넷 해제');
/* 분해 — 재료 절반 반환 */
r = G.dismantle(1);
ok(r.ok && st.mine.items.length === 0, '가넷 분해');
ok(st.workshop.stock.cotton === 1000 && st.workshop.stock.thread === 965 && st.mine.ore === 80 && st.mine.rainbow === 8 && st.coins === 470,
   '분해 반환 = (첫 제작 + 강화)의 절반 · 무지개/코인 제외');

/* 토파즈 브로치 제작 · 강화 · 장착 */
st = mkState({});
env = freshEnv(st); L = env.Link; G = env.Gear;
r = G.craft(11);
ok(r.ok && r.name === '토파즈 브로치', '토파즈 브로치 제작');
ok(st.workshop.stock.cloth === 950 && st.workshop.stock.thread === 1000 && st.mine.ore === 70 && st.mine.rainbow === 8, '토파즈 제작 재료 차감(자투리 원단 50)');
r = G.upgrade(1);
ok(r.ok && st.workshop.stock.cloth === 930 && st.mine.ore === 60 && st.coins === 470, '토파즈 0→1강 (자투리 원단 20)');
r = G.equip(1, 'baby_seal');
ok(r.ok && G.itemOfDoll('baby_seal').t === 11 && G.itemOfDoll('baby_seal').lv === 1, '토파즈 장착');

/* 저장 정리 — t=10/11 허용, t=12·음수 제거, lv 0~5 clamp */
st.mine.items = [
  { uid: 1, t: 10, lv: 5, owner: 'baby_seal' },
  { uid: 2, t: 11, lv: 9, owner: 'bath_capybara' },
  { uid: 3, t: 11, lv: -3, owner: null },
  { uid: 4, t: 12, lv: 0, owner: null },
  { uid: 5, t: -1, lv: 0, owner: null }
];
global.ClawTown.game.state.got.bath_capybara = 3;
const m = L.mine();
ok(m.items.length === 3 && m.items.map(x => x.t).join(',') === '10,11,11', 'mine() — t=10/11 유지 · t=12/음수 제거');
ok(m.items[1].lv === 5 && m.items[2].lv === 0, 'lv 0~5 clamp');
const readBack = L.read();
ok(readBack.items.length === 3 && readBack.items[0].t === 10 && readBack.items[1].t === 11, 'MineLink.read() t=10/11 보존');

/* ── 4) mine-score.js — 점수(t=11)·경험치(t=10) 보너스 ── */
const M = require('../js/mine-score.js');
ok(M.SCORE_ACC.t === 11 && M.SCORE_ACC.name === '토파즈 브로치' && M.SCORE_ACC.label === '광산 점수', 'SCORE_ACC = 토파즈 브로치 (t=11)');
ok(M.XP_ACC.t === 10 && M.XP_ACC.name === '가넷 귀걸이' && M.XP_ACC.label === '광산 경험치', 'XP_ACC = 가넷 귀걸이 (t=10)');
ok(JSON.stringify(M.SCORE_ACC.scales) === JSON.stringify([2, 4, 6, 8, 10, 12]) &&
   JSON.stringify(M.XP_ACC.scales) === JSON.stringify([2, 4, 6, 8, 10, 12]), 'scales 2~12%');
ok(M.decayedBonusPct([12]) === 12 && M.decayedBonusPct([12, 12]) === 19.2 && M.decayedBonusPct([12, 12, 12]) === 24 &&
   M.decayedBonusPct([12, 12, 12, 12]) === 24, '감쇠 100/60/40 · 3마리 5강 최대 +24%');
const baseRun = { depth: 100, ore: 10, rainbow: 2, relic: 1 };   /* 290점 */
ok(M.finalScore(baseRun, 0) === 290 && M.finalScore(baseRun, 12) === 324 && M.finalScore(baseRun, 24) === 359,
   'finalScore — +12% floor(324.8)=324 · +24% floor(359.6)=359');
ok(M.mineXp(1114, 0) === 22.28 && M.mineXp(1114, 12) === 24.95 && M.mineXp(1114, 24) === 27.63 && M.mineXp(0, 12) === 0,
   'mineXp = 기본 점수 ÷ 50 × (1+보너스) 소수 둘째 자리 · 0점=0 XP');

/* ── 5) mine.js — 보너스 매핑·감쇠·표시 ── */
const srcMine = read('js/mine.js');
ok(srcMine.includes('var ACC_SHARED = [6, 8, 9, 10, 11];'), 'mine.js ACC_SHARED 에 10·11 추가');
ok(srcMine.includes('var totals = new Array(12).fill(0)'), 'mine.js sum() 합계 배열 12칸');
ok(/totals\[t\] = \(t === 8 \|\| t === 10 \|\| t === 11\) \? Math\.round\(s \* 100\) \/ 100/.test(srcMine), '10·11 감쇠 소수 2자리 유지');
ok(srcMine.includes("'경험치', '점수'") && srcMine.includes("'가넷', '토파즈'"), 'ACC_BADGE·ACC_SHORT 확장');
ok(srcMine.includes('M.finalScore(base, accBonusPct(11))') && srcMine.includes('M.mineXp(basePts, accBonusPct(10))'), '점수=t11(토파즈) · 경험치=t10(가넷 · 기본 점수 기준) 매핑');
ok(/function accBonusPct\(type\)\{[\s\S]*?S\.bonus\[type\][\s\S]*?D\.ACC\[type\]/.test(srcMine), 'accBonusPct — 시작 시 고정 S.bonus 우선 · 없으면 장착 목록');
ok(srcMine.includes("if(eff[10]) parts.push('광산 경험치 +' + fmtBonus(eff[10]) + '%')") &&
   srcMine.includes("if(eff[11]) parts.push('광산 점수 +' + fmtBonus(eff[11]) + '%')"), 'bonusSummary 경험치·점수');
ok(srcMine.includes('mnSumAcc') && srcMine.includes("'장신구 보너스'"), '정산 팝업 장신구 보너스 줄');
const idx = read('index.html');
ok(idx.includes('id="mnSumAcc"'), 'index.html #mnSumAcc');
ok(/id="mnAccSum"/.test(idx) === false, '불필요 id 없음');
CACHE_BUSTER_CHECK: {
  /* 2026-12-25 VoiceFix1 — i18n-en.js 갱신 · BalPolish1 — mine.js · mine-score.js · mine.css/mine-data/workshop-mine 은 P1Glossary1 유지 */
  /* 2026-12-26 MineHubKit1 — mine.js · mine.css 갱신(광산 맵 검정 띠 제거 · 진행 중 탭 바 숨김 · 보드 확대) · MineRebal1 — i18n-en 갱신(리나 대사) · mine-link MineP3Live1 · mine-score BalPolish1 유지 */
  ok(/js\/mine\.js\?v=Region1Ease/.test(idx), '캐시버스터 MineHubKit1 js/mine.js');
  ok(/js\/mine-score\.js\?v=BalPolish1/.test(idx), '캐시버스터 BalPolish1 js/mine-score.js');
  ok(/js\/i18n-en\.js\?v=Region1Ease/.test(idx), '캐시버스터 TicketsArt1 js/i18n-en.js');
  ok(/css\/mine\.css\?v=MineHubKit1/.test(idx), '캐시버스터 MineHubKit1 css/mine.css');
  ok(/js\/mine-data\.js\?v=Region1Ease/.test(idx), '캐시버스터 Region1Ease js/mine-data.js');
  ['js/workshop-mine.js'].forEach(f =>
    ok(new RegExp(f.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '\\?v=P1Glossary1').test(idx), '캐시버스터 P1Glossary1 유지 ' + f));
  ok(/js\/mine-link\.js\?v=MineP3Live1/.test(idx), '캐시버스터 mine-link.js MineP3Live1');
}

/* ── 6) workshop-mine.js · css/mine.css — 원화 슬롯 + 임시 이모지 fallback ── */
const wm = read('js/workshop-mine.js');
ok(wm.includes('function accArtHTML(def, cls)') && wm.includes('def.emoji ||'), 'accArtHTML 헬퍼');
ok(wm.includes("accArtHTML(def, 'acc-art')") && wm.includes("accArtHTML(def, 'acc-row-art')") &&
   wm.includes("accArtHTML(def, 'acc-wr-art')") && wm.includes("accArtHTML(def, 'acc-worn-art')"), '장신구 4곳 모두 임시 아이콘 슬롯 사용');
ok(wm.includes("addEventListener('error'") && wm.includes("img.closest('.acc-art-wrap')") && wm.includes('img.remove()'),
   '이미지 실패 → 임시 배지로 교체하고 깨진 img 제거');
const css = read('css/mine.css');
ok(css.includes('#accPanel .acc-art-wrap.broken .acc-art-temp') && css.includes('#accPanel .acc-art-temp'), '임시 아이콘 CSS');
ok(css.includes('.mn-sum-acc') && css.includes('.mn-sum-acc[hidden]'), '정산 보너스 줄 CSS');

/* ── 7) i18n-en ── */
delete global.window.I18N_EN;
require('../js/i18n-en.js');
const EN = global.window.I18N_EN;
ok(EN.mineAcc12['가넷 귀걸이'] === 'Garnet Earrings' && EN.mineAcc12['토파즈 브로치'] === 'Topaz Brooch', 'EN 이름');
ok(EN.mineAcc12['가넷'] === 'Garnet' && EN.mineAcc12['토파즈'] === 'Topaz', 'EN 짧은 이름');
ok(EN.mineAcc12['광산 경험치'] === 'Mine XP' && EN.mineAcc12['광산 경험치 +{0}%'] === 'Mine XP +{0}%', 'EN 경험치 라벨');
ok(EN.mineAcc12['광산 점수 +{0}%'] === 'Mine score +{0}%', 'EN 점수 라벨');
ok(EN.mineAcc12['경험치 +{0}%'] === 'XP +{0}%' && EN.mineAcc12['점수 +{0}%'] === 'Score +{0}%' && EN.mineAcc12['장신구 보너스'] === 'Accessory bonus', 'EN 정산 보너스');
ok(EN.pr44level['광산 점수'] === 'Mine score', '기존 광산 점수 EN 유지');
/* 황수정 귀걸이 — 라벨 '판매가' 유지 + 진열대 인형 착용 시 인형·재료 판매 (2026-12-24 CitrineMat1) */
ok(D.ACC[2].label === '판매가' && D.ACC[2].scales.join(',') === '1,1.4,1.8,2.2,2.6,3', 'ACC[2] 라벨 판매가 유지 · 효과 수치 유지');
ok(srcMine.includes("'판매가', '2배'") && !srcMine.includes("'인형판매'"), 'ACC_BADGE[2] 판매가 유지');
ok(L.describe(2, 5) === '판매가 +3%', '황수정 귀걸이 describe — 판매가 +3%');
const flatEN = Object.assign({}, ...Object.keys(EN).filter(k => k !== 'meta' && EN[k] && typeof EN[k] === 'object').map(k => EN[k]));
ok(flatEN['판매가'] === 'Sale price' && flatEN['판매가 +{0}%'] === 'Sale price +{0}%', 'EN 판매가 = Sale price');
ok(flatEN['인형 판매가'] === 'Plushie price' && flatEN['인형 판매가 증가'] === 'Increases plushie price' && flatEN['인형 판매가 +15% (재료 판매 제외)'] === 'Plushie price +15% (material sales excluded)', 'EN 03 인형 판매가 통일 (+ 재료 판매 제외)');
ok(wm.includes('마이룸 진열대 인형 착용 시 적용 · 인형·재료 판매') && wm.includes("def.fx === '03'"), '공방 장신구 — 황수정 귀걸이 안내');

/* ── 8) 서버 마이그레이션 ── */
const sql = read('supabase/migrations/2026-12-23_mine_acc_10_11.sql');
ok(/function public\.start_mine_run\(p_player_id uuid, p_token text\)/.test(sql), '마이그레이션 start_mine_run');
const p11 = sql.indexOf('public._mine_acc_bonus(v_state, 11)'), p10 = sql.indexOf('public._mine_acc_bonus(v_state, 10)');
ok(p11 > 0 && p10 > p11, 'SQL 매핑 11=점수(score_bonus) → 10=경험치(xp_bonus) 순서');
ok(/score_bonus[\s\S]*?11\)[\s\S]*?xp_bonus[\s\S]*?10\)/.test(sql), 'score_bonus←11 · xp_bonus←10');
ok(/revoke all on function public\.start_mine_run\(uuid,text\) from public;/.test(sql) &&
   /grant execute on function public\.start_mine_run\(uuid,text\) to anon, authenticated;/.test(sql), '권한 유지');
ok(!/update public\.players|delete from public\.players|truncate/i.test(sql), '기존 players 데이터 무변경 (DML 없음)');

/* ── 9) 문서 ── */
const doc = read('docs/mine/README.md');
ok(doc.includes('장신구 12종') && doc.includes('t=장신구 종류(0~11)') && doc.includes('가넷 귀걸이 (10)') && doc.includes('토파즈 브로치 (11)'), 'mine README 갱신');

console.log('PASS ' + n + ' checks');
