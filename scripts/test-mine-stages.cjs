/* 🗺️ 광산 60판 Phase 1–2 — 데이터 · 규칙 · 저장 정규화 · 입장권 · 별 판정 + mine.js 런타임 스모크 (허브·HUD·로컬 보상 포함)
   실행: node scripts/test-mine-stages.cjs
   · js/mine-stages-data.js (stage_table.json v2-4tier 에서 생성) — 60판 일치 · 보스 6판 무지개 규칙
   · ♻️ 리밸런싱(2026-12-26 · 시은 님 [#47691] · MineRebal1): 60판 전체 우상향 energy·targets 교체 (탐험 12~28 · 심연 14~30 · 전 구간 단조 증가)
   · 해금 체인 · getContinueTarget · starsForScore(부활 1★ 상한) · firstClearDiff(멱등) · 입장권 KST 리셋
   · state.mine.tickets/stages/stageLast/stageClaims/stageXp 정규화 (mine-link.js 연동)
   · mine.js 실제 런타임(vm): 무한모드 회귀 0 · 스테이지 zone 50m 이후 고정 · 쉼터 비활성 · 심연 기믹 강화
   · P2 로컬 보상 지급: claimStageReward · stageClaims 멱등(재클리어 0) · 심연 보스 3★ 무지개 1 · 허브 3탭/HUD 점수·별
   · P2-fix: 구불구불 스테이지 맵 허브(6지역 원화 map_0..5.webp · 노드 30개 · 실측 좌표 · 작은 도전 팝업) · 스테이지 HUD 무한문구 0 · h2_5 3★ 완화
   · 별빛 은하굴 이름 변경 · index.html 로드 순서·허브 마크업 · i18n-en EN 키 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const readSrc = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');

const M = require('../js/mine-stages-data.js');

/* =========================================================
   1) 정적 데이터 — stage_table.json(v2-4tier) 60행 일치 · 승인 규칙
   ========================================================= */
const TABLE_CANDIDATES = [
  process.env.MINE_STAGE_TABLE || '',
  path.join(ROOT, '..', 'mine-stages-plan', 'stage_table.json'),
  '/workspace/work/mine-stages-plan/stage_table.json',
].filter(Boolean);
const TABLE_PATH = TABLE_CANDIDATES.find(p => { try { return fs.existsSync(p); } catch (e) { return false; } });
const table = TABLE_PATH ? JSON.parse(fs.readFileSync(TABLE_PATH, 'utf8')) : null;

eq(M.TABLE_VERSION, 'v2-4tier', 'TABLE_VERSION v2-4tier');
eq(M.STAGES.length, 60, '60판 전체');
eq(M.listByMode('normal').length, 30, '탐험 30판');
eq(M.listByMode('abyss').length, 30, '심연 30판');
eq(M.listByMode('endless'), [], '무한은 스테이지 없음');
eq(M.MODES, ['normal', 'abyss', 'endless'], '3탭 모드');
eq(M.MODE_LABELS, {
  normal: { ko: '탐험', en: 'Explore' }, abyss: { ko: '심연', en: 'Abyss' }, endless: { ko: '무한', en: 'Endless' }
}, '3탭 이름 탐험|심연|무한 (EN Explore|Abyss|Endless)');

/* 60판 id 순서·체인 */
const ids = M.STAGES.map(s => s.id);
const expectIds = [];
for (let z = 1; z <= 6; z++) for (let s = 1; s <= 5; s++) expectIds.push('n' + z + '_' + s);
for (let z = 1; z <= 6; z++) for (let s = 1; s <= 5; s++) expectIds.push('h' + z + '_' + s);
eq(ids, expectIds, 'ID 60개 순서 n1_1…n6_5 · h1_1…h6_5');

const regionNames = ['새싹 광산', '반딧불 동굴', '수정 광산', '잊혀진 유적', '마그마 동굴', '별빛 은하굴'];
M.STAGES.forEach(st => {
  ok(st.zone >= 0 && st.zone <= 5, st.id + ' zone 0..5 (' + st.zone + ')');
  ok(st.region === regionNames[st.zone], st.id + ' 지역명 ' + regionNames[st.zone]);
  ok(Array.isArray(st.targets) && st.targets.length === 3, st.id + ' targets 3개');
  ok(st.targets[0] > 0 && st.targets[0] < st.targets[1] && st.targets[1] < st.targets[2], st.id + ' t1 < t2 < t3 (' + st.targets.join('/') + ')');
  ok(st.isBoss === (st.s === 5), st.id + ' isBoss = 5판째');
  ok(st.energy > 0 && st.energy < 60, st.id + ' energy');
  ok(st.xpBonus.length === 3 && st.xpBonus.every(x => x > 0), st.id + ' xpBonus');
  ok(M.stageId(st.mode, st.zone, st.s) === st.id, st.id + ' stageId()');
  ok(M.getStage(st.id) === st, st.id + ' getStage');
});
eq(M.getStage('n6_5').region, '별빛 은하굴', '지역 6 이름 별빛 은하굴');
eq(M.getStage('h1_1').next, 'h1_2', '심연 h1_1 → h1_2');
eq(M.getStage('n1_5').next, 'n2_1', '탐험 n1_5 → n2_1 (지역 경계 선형)');
eq(M.getStage('n6_5').next, null, '탐험 끝 n6_5 next null');
eq(M.getStage('h6_5').next, null, '심연 끝 h6_5 next null');
for (let i = 0; i < 30; i++) {
  ok(M.nextStage('n' + (Math.floor(i / 5) + 1) + '_' + (i % 5 + 1)) === M.listByMode('normal')[i + 1] || i === 29, 'nextStage 탐험 ' + i);
}
eq(M.nextStage('n6_5'), null, 'nextStage(n6_5) null');

/* ♻️ 2026-12-26 리밸런싱 (시은 님 [#47691] 승인 · MineRebal1)
   탐험·심연 60판 전체 우상향 표 — [energy, 1★, 2★, 3★]. 전 구간 단조 증가 · 심연 = 같은 번호 탐험 +2 · 심연 > 탐험.
   energy·targets 만 교체(보상·xpBonus·next·isBoss·심연 보스 6판 무지개 규칙 불변). */
const REBAL_60 = {
  normal: {
    n1_1: [16, 35, 65, 100], n1_2: [16, 45, 85, 130], n1_3: [17, 55, 105, 160], n1_4: [17, 65, 125, 190], n1_5: [18, 80, 150, 220],   /* Region1Ease: 에너지만 */
    n2_1: [14, 50, 100, 150], n2_2: [15, 60, 120, 175], n2_3: [16, 70, 135, 205], n2_4: [17, 80, 155, 230], n2_5: [18, 95, 175, 260],
    n3_1: [16, 70, 135, 200], n3_2: [17, 80, 155, 225], n3_3: [18, 95, 175, 255], n3_4: [19, 105, 195, 280], n3_5: [20, 120, 215, 310],
    n4_1: [18, 90, 165, 240], n4_2: [19, 105, 185, 270], n4_3: [20, 120, 210, 300], n4_4: [21, 135, 230, 330], n4_5: [22, 150, 255, 360],
    n5_1: [20, 110, 195, 280], n5_2: [21, 125, 220, 315], n5_3: [22, 145, 245, 350], n5_4: [23, 160, 275, 385], n5_5: [24, 180, 300, 420],
    n6_1: [22, 130, 225, 320], n6_2: [23, 150, 255, 360], n6_3: [25, 175, 285, 400], n6_4: [26, 195, 320, 440], n6_5: [28, 220, 350, 480]
  },
  abyss: {
    h1_1: [14, 100, 180, 260], h1_2: [15, 110, 200, 285], h1_3: [16, 125, 215, 310], h1_4: [17, 135, 235, 335], h1_5: [18, 150, 255, 360],
    h2_1: [16, 130, 220, 310], h2_2: [17, 140, 240, 335], h2_3: [18, 155, 260, 365], h2_4: [19, 165, 280, 390], h2_5: [20, 180, 300, 420],
    h3_1: [18, 160, 265, 370], h3_2: [19, 175, 285, 395], h3_3: [20, 190, 305, 425], h3_4: [21, 205, 330, 450], h3_5: [22, 220, 350, 480],
    h4_1: [20, 190, 310, 430], h4_2: [21, 205, 330, 455], h4_3: [22, 225, 355, 485], h4_4: [23, 240, 375, 510], h4_5: [24, 260, 400, 540],
    h5_1: [22, 230, 360, 490], h5_2: [23, 245, 385, 515], h5_3: [24, 265, 405, 545], h5_4: [25, 280, 430, 570], h5_5: [26, 300, 450, 600],
    h6_1: [24, 270, 410, 550], h6_2: [25, 290, 435, 580], h6_3: [27, 310, 465, 615], h6_4: [28, 330, 490, 645], h6_5: [30, 350, 515, 680]
  }
};
Object.keys(REBAL_60.normal).forEach(id => {
  const v = REBAL_60.normal[id], st = M.getStage(id);
  eq([st.energy, st.targets], [v[0], v.slice(1)], '리밸런싱 탐험 ' + id + ' E=' + v[0] + ' · ' + v.slice(1).join('/'));
});
Object.keys(REBAL_60.abyss).forEach(id => {
  const v = REBAL_60.abyss[id], st = M.getStage(id);
  eq([st.energy, st.targets], [v[0], v.slice(1)], '리밸런싱 심연 ' + id + ' E=' + v[0] + ' · ' + v.slice(1).join('/'));
});
/* 에너지 — 심연 = 같은 번호 탐험 +2 · 지역별 배열 (리밸런싱 2026-12-26) */
const ENERGY = { 0: [12, 13, 14, 15, 16], 1: [14, 15, 16, 17, 18], 2: [16, 17, 18, 19, 20], 3: [18, 19, 20, 21, 22], 4: [20, 21, 22, 23, 24], 5: [22, 23, 25, 26, 28] };
for (let z = 0; z < 6; z++) for (let s = 1; s <= 5; s++) {
  const nn = M.getStage('n' + (z + 1) + '_' + s), hh = M.getStage('h' + (z + 1) + '_' + s);
  const want = z === 0 ? [16, 16, 17, 17, 18][s - 1] : ENERGY[z][s - 1];   /* Region1Ease — 탐험 1지역만 상향, 심연은 그대로 */
  ok(nn.energy === want, '탐험 에너지 ' + nn.id + ' ' + want);
  ok(hh.energy === ENERGY[z][s - 1] + 2, '심연 에너지 ' + nn.id + ' = 탐험+2');
}
eq(M.listByMode('normal').slice(0, 10).map(s => s.energy), [16, 16, 17, 17, 18, 14, 15, 16, 17, 18], '탐험 1·2지역 에너지 16~18 · 14~18 (Region1Ease)');
eq(M.listByMode('abyss').slice(0, 10).map(s => s.energy), [14, 15, 16, 17, 18, 16, 17, 18, 19, 20], '리밸런싱 심연 1·2지역 에너지 14~18 · 16~20');
eq(M.listByMode('abyss').slice(10).map(s => s.energy), [18, 19, 20, 21, 22, 20, 21, 22, 23, 24, 22, 23, 24, 25, 26, 24, 25, 27, 28, 30], '리밸런싱 심연 3~6지역 에너지');

/* 핵심 확인값 — n1_1 E12 35/65/100 · n1_2 E13 45/85/130 · n1_3 E14 55/105/160 · n1_5 E16 80/150/220 · n6_5 E28 220/350/480 · h1_1 E14 100/180/260 · h6_5 E30 350/515/680 */
eq([M.getStage('n1_1').energy, ...M.getStage('n1_1').targets], [16, 35, 65, 100], 'n1_1 E16 35/65/100');
eq([M.getStage('n1_2').energy, ...M.getStage('n1_2').targets], [16, 45, 85, 130], 'n1_2 E16 45/85/130');
eq([M.getStage('n1_3').energy, ...M.getStage('n1_3').targets], [17, 55, 105, 160], 'n1_3 E17 55/105/160');
eq([M.getStage('n1_5').energy, ...M.getStage('n1_5').targets], [18, 80, 150, 220], 'n1_5 E18 80/150/220');
eq([M.getStage('n6_5').energy, ...M.getStage('n6_5').targets], [28, 220, 350, 480], '리밸런싱 n6_5 E28 220/350/480');
eq([M.getStage('h1_1').energy, ...M.getStage('h1_1').targets], [14, 100, 180, 260], '리밸런싱 h1_1 E14 100/180/260');
eq([M.getStage('h6_5').energy, ...M.getStage('h6_5').targets], [30, 350, 515, 680], '리밸런싱 h6_5 E30 350/515/680');
/* 시은 님 1-2 기존 최고 132점 → 새 3★ 기준 130 이상 = 3★ */
eq(M.starsForScore(M.getStage('n1_2'), 132, {}), 3, 'n1_2 132점 = 3★ (리밸런싱)');
eq(M.starsForScore(M.getStage('n1_2'), 129, {}), 2, 'n1_2 129점 = 2★');
/* 심연 보스 h2_5 — 180/300/420 · 보스 3★ 무지개 1 유지 */
eq(M.getStage('h2_5').targets, [180, 300, 420], '리밸런싱 h2_5 목표 180/300/420');
eq(M.getStage('h2_5').energy, 20, '리밸런싱 h2_5 에너지 20');
eq(M.getStage('h2_5').reward['3'].rainbow, 1, 'h2_5 보스 3★ 무지개 1 유지');
eq(M.starsForScore(M.getStage('h2_5'), 419, {}), 2, 'h2_5 419점 2★');
eq(M.starsForScore(M.getStage('h2_5'), 420, {}), 3, 'h2_5 420점 3★');
/* 전 구간 단조 증가 — 지역 안 5판은 엄격 증가 · 지역 첫 판도 지역마다 증가 · 심연 > 같은 번호 탐험 */
for (const mode of ['normal', 'abyss']) {
  const list = M.listByMode(mode);
  for (let z = 0; z < 6; z++) {
    for (let s = 1; s < 5; s++) {
      const a = list[z * 5 + s - 1], b = list[z * 5 + s];
      for (let k = 0; k < 3; k++) ok(b.targets[k] > a.targets[k], mode + ' ' + b.id + ' 목표 증가 (' + (k + 1) + '★ ' + a.targets[k] + '→' + b.targets[k] + ')');
      ok(b.energy >= a.energy, mode + ' ' + b.id + ' 에너지 비감소');
    }
    if (z > 0) {
      const p = list[(z - 1) * 5], c = list[z * 5];
      for (let k = 0; k < 3; k++) ok(c.targets[k] > p.targets[k], mode + ' ' + c.id + ' 지역 첫 판 목표 > 앞 지역 첫 판 (' + (k + 1) + '★)');
      /* 탐험 1지역은 입문 완화(Region1Ease)로 16부터라 2지역 첫 판(14)보다 많다 — 이 경계만 예외 */
      if (!(mode === 'normal' && z === 1)) ok(c.energy >= p.energy, mode + ' ' + c.id + ' 지역 첫 판 에너지 비감소');
    }
    ok(list[z * 5 + 4].isBoss === true, mode + ' 지역 ' + (z + 1) + ' 끝 판 = 보스');
  }
}
for (let z = 0; z < 6; z++) for (let s = 1; s <= 5; s++) {
  const nn = M.getStage('n' + (z + 1) + '_' + s), hh = M.getStage('h' + (z + 1) + '_' + s);
  ok(hh.targets[0] > nn.targets[0] && hh.targets[1] > nn.targets[1] && hh.targets[2] > nn.targets[2], '심연 > 탐험 ' + hh.id + ' vs ' + nn.id);
}

/* stage_table.json(원본 표) 대조 — 2026-12-26 리밸런싱 반영.
   pass·pass1_tiers·pass_tiers·target_rule·dist 는 교체 전(12-25) 시뮬 값이라 새 목표 기준 통과율이 아니다. */
if (table) {
  const rb = table.meta.rebalance_20261226;
  ok(!!rb && rb.changed_rows === 60, 'stage_table meta.rebalance_20261226 기록 (60행)');
  ok(!!rb && /47691/.test(rb.approved || ''), 'stage_table 리밸런싱 승인 근거 [#47691]');
  ok(!!rb && /교체 전/.test(rb.note || ''), 'stage_table pass·dist 는 교체 전 시뮬 값이라는 메모');
  ok(!!rb && Object.keys(rb.old_energy_targets || {}).length === 60, 'stage_table 교체 전 60행 원본 기록');
  ok(table.meta.onboarding_relax && table.meta.onboarding_relax.rule === 'normal-z0-z1-3star-t0-pass', 'stage_table meta 온보딩 완화 기록 (교체 전 이력)');
  ok(table.meta.h2_5_relax && table.meta.h2_5_relax.from === 880 && table.meta.h2_5_relax.to === 850 && table.meta.h2_5_relax.T2_3star_pass_after === 0.16, 'stage_table meta.h2_5_relax 기록 (880→850 · 교체 전 이력)');
  eq(table.meta.energy_p2, { 'normal:z0': [10, 11, 12, 13, 14], 'normal:z1': [10, 11, 12, 13, 14], 'abyss:z0': [12, 13, 14, 15, 16], 'abyss:z1': [12, 13, 14, 15, 16] }, 'stage_table meta P2 에너지 기록 (교체 전 이력)');
  ok(table.stages.find(s => s.id === 'h2_5').targets[2] === 420 && table.stages.find(s => s.id === 'n1_1').targets[0] === 35, 'stage_table 새 리밸런싱 값 (옛 h2_5 850 · n1_1 44 아님)');
}

/* stage_table.json 대조 — 보스 6판 외 심연 3★ 무지개 제거 규칙만 예외 */
const bossRainbow = [], changedIds = [];
if (table) {
  eq(table.meta.version, 'v2-4tier', '원본 표 버전 v2-4tier');
  eq(table.stages.length, 60, '원본 표 60행');
  let mismatchRainbow = 0;
  table.stages.forEach(tr => {
    const st = M.getStage(tr.id);
    ok(!!st, '표 행 존재 ' + tr.id);
    eq(st.mode, tr.mode, tr.id + ' mode');
    eq(st.zone, tr.zone, tr.id + ' zone');
    eq(st.region, tr.region, tr.id + ' region');
    eq(st.no, tr.stage_no, tr.id + ' no');
    eq(st.energy, tr.mode === 'normal' && tr.zone === 0 ? [16, 16, 17, 17, 18][Number(tr.stage_no.split('-')[1]) - 1] : tr.energy, tr.id + ' energy (탐험 1지역은 Region1Ease)');
    eq(st.anchor, tr.anchor, tr.id + ' anchor');
    eq(st.targets, tr.targets, tr.id + ' targets');
    eq(st.xpBonus, tr.mode === 'abyss' ? [10, 16, 24] : [6, 10, 15], tr.id + ' xpBonus');
    for (const k of ['1', '2', '3']) {
      const exp = Object.assign({}, tr.reward[k]);
      if (tr.mode === 'abyss' && k === '3' && Number(tr.stage_no.split('-')[1]) !== 5) exp.rainbow = 0;
      eq(st.reward[k], exp, tr.id + ' reward ' + k + '★');
    }
    const expTotal = Object.assign({}, tr.reward_total);
    const nonBossAbyss = tr.mode === 'abyss' && Number(tr.stage_no.split('-')[1]) !== 5;
    if (nonBossAbyss) expTotal.rainbow = 0;
    eq(st.rewardTotal, expTotal, tr.id + ' rewardTotal');
    if (nonBossAbyss) {
      ok(tr.reward['3'].rainbow === 1 && tr.reward_total.rainbow === 1, tr.id + ' 원본 표는 3★ rainbow 1');
      ok(st.reward['3'].rainbow === 0 && st.rewardTotal.rainbow === 0, tr.id + ' 비보스 심연 3★ 무지개 0 (승인 규칙)');
      changedIds.push(tr.id); mismatchRainbow++;
    }
    if (tr.mode === 'abyss' && Number(tr.stage_no.split('-')[1]) === 5) {
      ok(st.reward['3'].rainbow === 1 && st.rewardTotal.rainbow === 1, tr.id + ' 심연 보스 3★ 무지개 1');
      bossRainbow.push(tr.id);
    }
    if (tr.mode === 'normal') ok(st.reward['3'].rainbow === 0, tr.id + ' 탐험 3★ 무지개 없음');
  });
  eq(mismatchRainbow, 24, 'stage_table.json 대비 변경 행 = 24 (심연 비보스)');
  eq(changedIds, M.ADJUSTED_FROM_TABLE.changedStageIds, 'ADJUSTED_FROM_TABLE.changedStageIds 24행');
  eq(M.ADJUSTED_FROM_TABLE.changedRows, 24, 'changedRows 24');
  eq(bossRainbow.length, 6, '심연 보스(5판째) 6판');
  eq(M.ADJUSTED_FROM_TABLE.bossRainbowStageIds, bossRainbow, '보스 6판 id 목록');
  eq(bossRainbow, ['h1_5', 'h2_5', 'h3_5', 'h4_5', 'h5_5', 'h6_5'], '보스 = 5판째 6판');
  /* 보스 6판 + 비보스 24판 = 심연 30판 */
  ok(M.listByMode('abyss').filter(s => s.reward['3'].rainbow === 1).length === 6, '무지개 1 개수 = 6');
  ok(M.listByMode('abyss').filter(s => s.reward['3'].rainbow === 0).length === 24, '무지개 0 개수 = 24');
  console.log('  stage_table.json 대조: 60행 일치 · 보스 6판 무지개 유지 · 비보스 24행 조정');
} else {
  console.log('  (stage_table.json 없음 — 원본 표 대조 생략)');
}
eq(M.ADJUSTED_FROM_TABLE.rule, 'abyss-3star-rainbow-boss-only', '조정 규칙 기록');
eq(M.isBossCount === undefined, true, '내부 카운터 없음');

/* 상수 (승인 V2 초안) */
eq(M.CONFIG.DAILY_REFILL_TARGET, 5, '입장권 자정 충전 기준선 5 (단일 풀 · 상한 아님)');
eq(M.CONFIG.DAILY_FREE_TICKETS, 5, '옛 이름 DAILY_FREE_TICKETS = 5 별칭 유지');
eq(M.CONFIG.BONUS_TICKET_CAP, null, '입장권 상한 없음 (BONUS_TICKET_CAP null)');
ok(!('REVIVE_MAX_STARS' in M.CONFIG), '부활 별 상한 없음');
/* 별 조건(StarGate1) — 기본 꺼짐 · 켜면 앞 판 별 개수로 연다 */
eq(M.CONFIG.STAR_GATE, false, '별 조건 기본 꺼짐');
eq([M.starNeed('n1_1'), M.starNeed('n1_2'), M.starNeed('n2_2'), M.starNeed('h1_1')], [0, 1, 1, 0], '꺼짐: 지금처럼 1★');
{
  const p = {}, put = (z, n, s) => { for (let i = 1; i <= n; i++) p['n' + z + '_' + i] = { stars: s, best: 1 }; };
  put(1, 5, 1); p.n2_1 = { stars: 1, best: 1 };
  ok(M.isUnlocked('n2_2', p), '꺼짐: 1★ 이면 다음 판');
  M.CONFIG.STAR_GATE = true;
  try {
    eq([M.starNeed('n1_2'), M.starNeed('n2_1'), M.starNeed('n2_2'), M.starNeed('n4_1'), M.starNeed('n4_2'), M.starNeed('h2_1')], [1, 1, 2, 2, 1, 1], '지역별 필요 별');
    ok(!M.isUnlocked('n2_2', p), '켜짐: 1★ 로는 안 열림');
    const t = M.getContinueTarget(p, null); eq([t.stageId, t.reason], ['n2_1', 'stars'], '이어하기는 앞 판');
    p.n2_1.stars = 2; ok(M.isUnlocked('n2_2', p), '2★ 이면 열림'); eq(M.getContinueTarget(p, null).stageId, 'n2_2');
    p.n2_1.stars = 1; p.n2_2 = { stars: 1, best: 1 }; ok(M.isUnlocked('n2_2', p), '이미 별이 있는 판은 유지');
  } finally { M.CONFIG.STAR_GATE = false; }
}
eq(M.CONFIG.HARD_DEPTH_CAP, null, '50m 제한 없음');
eq(M.CONFIG.DAILY_AD_TOTAL_CAP, null, '하루 총 광고 상한 없음 — 슬롯별 상한만 (시은 님 [#47409])');
eq(M.CONFIG.MINE_TICKETS_ENFORCED, true, 'P3 라이브 — 입장권 강제 ON (서버 tickets_enforced=true 와 같은 시점)');
eq(M.CONFIG.AD_SLOTS.ticket, { amount: 1, limit: 3, period: 'day' }, '입장권 광고 +1 ×3/일');
eq(M.CONFIG.AD_SLOTS.rainbow, { amount: 1, limit: 1, period: 'day' }, '무지개 광고 1/1/일');
eq(M.CONFIG.AD_SLOTS.starlight, { amount: 1, limit: 1, period: 'day' }, '별빛 보석 광고 1/1/일');
eq(M.CONFIG.AD_SLOTS.awaken, { amount: 1, limit: 1, period: 'week' }, '각성 티켓 광고 1/1/주');
eq(M.CONFIG.AD_SLOTS.revive, { amount: 20, limit: 5, period: 'day' }, '부활 광고 ⚡+20 ×5/일');
eq(M.ABYSS_GIMMICK.rockByZone, [0.03, 0.05, 0.085, 0.085, 0.10, 0.11], '심연 rock 표 §4.5');
eq(M.ABYSS_GIMMICK.webByZone, [0.10, 0.18, 0, 0, 0, 0.21], '심연 web 표 §4.5');
eq(M.ABYSS_GIMMICK.lavaByZone, [0, 0, 0, 0, 0.15, 0.20], '심연 lava 표 §4.5');

/* =========================================================
   2) 해금 체인
   ========================================================= */
const progOf = (idList, stars = 2) => {
  const p = {}; idList.forEach(id => { p[id] = { stars, best: 100 }; }); return p;
};
{
  const empty = {};
  ok(M.isUnlocked('n1_1', empty), '초기: n1_1 만 열림');
  ok(!M.isUnlocked('n1_2', empty), '초기: n1_2 잠김');
  ok(!M.isUnlocked('n2_1', empty), '초기: n2_1 잠김');
  ok(!M.isUnlocked('h1_1', empty), '초기: 심연 잠김');
  ok(!M.isUnlocked('endless', empty), '초기: 무한 잠김');
  ok(!M.isAbyssAndEndlessUnlocked(empty), '초기: 심연·무한 해금 전');
  ok(M.isUnlocked('n1_1', null), 'progress null 방어 — n1_1 열림');
  ok(!M.isUnlocked('n1_2', null), 'progress null 방어 — n1_2 잠김');

  ok(M.isUnlocked('n1_2', progOf(['n1_1'], 1)), 'n1_1 클리어(1★) → n1_2 열림');
  ok(!M.isUnlocked('n1_3', progOf(['n1_1'], 1)), 'n1_3 은 아직 잠김');
  ok(!M.isUnlocked('n1_2', { n1_1: { stars: 0, best: 0 } }), '별 0 은 클리어 아님');

  const norm29 = M.listByMode('normal').slice(0, 29).map(s => s.id);   /* n1_1 … n6_4 */
  const p29 = progOf(norm29, 1);
  ok(M.isUnlocked('n6_5', p29), '29/30: n6_5 열림');
  ok(!M.isAbyssAndEndlessUnlocked(p29), '29/30: 심연·무한 잠금');
  ok(!M.isUnlocked('h1_1', p29), '29/30: h1_1 잠김');
  ok(!M.isUnlocked('endless', p29), '29/30: 무한 잠김');

  const norm30 = M.listByMode('normal').map(s => s.id);
  const p30 = progOf(norm30, 1);
  ok(M.isAbyssAndEndlessUnlocked(p30), '30/30: 심연·무한 동시 해금');
  ok(M.isUnlocked('h1_1', p30), '30/30: h1_1 열림');
  ok(!M.isUnlocked('h1_2', p30), '30/30: h1_2 는 심연 선형이라 잠김');
  ok(M.isUnlocked('endless', p30) && M.isUnlocked('abyss', p30), '30/30: 무한·심연 탭 열림');

  const pA = Object.assign({}, p30, progOf(['h1_1', 'h1_2'], 1));
  ok(M.isUnlocked('h1_3', pA), '심연 선형: h1_1·h1_2 클리어 → h1_3');
  ok(!M.isUnlocked('h2_1', pA), '심연 선형: h2_1 은 잠김');
  const pA2 = Object.assign({}, p30, progOf(['h1_1', 'h1_2', 'h1_3', 'h1_4', 'h1_5'], 1));
  ok(M.isUnlocked('h2_1', pA2), '심연 선형: h1_5 → h2_1');
  /* 심연 30판 전부 클리어 */
  const pAll = Object.assign({}, p30, progOf(M.listByMode('abyss').map(s => s.id), 1));
  ok(M.isUnlocked('h6_5', pAll) && M.isAbyssAndEndlessUnlocked(pAll), '심연 30판 클리어 완료');
  ok(!M.isUnlocked('nope', pAll) && !M.isUnlocked(null, pAll), '없는 id 잠김');
}

/* =========================================================
   3) regionsSummary
   ========================================================= */
{
  const p = { n1_1: { stars: 3, best: 600 }, n1_2: { stars: 1, best: 400 } };
  const rs = M.regionsSummary('normal', p);
  eq(rs.length, 6, 'regionsSummary 6지역');
  eq(rs[5].region, '별빛 은하굴', 'regionsSummary 마지막 지역 별빛 은하굴');
  eq(rs[0].stars, 4, '지역1 별 합계 3+1=4');
  eq(rs[0].maxStars, 15, '지역 별 최대 15');
  eq(rs[0].cleared, 2, '지역1 클리어 2판');
  eq(rs[0].total, 5, '지역 당 5판');
  eq(rs[0].list[2].unlocked, true, 'n1_3 열림 (n1_2 클리어)');
  eq(rs[0].list[3].unlocked, false, 'n1_4 잠김');
  eq(rs[0].complete, false, '지역1 미완료');
  eq(rs[1].unlocked, false, '지역2 잠김');
  eq(M.regionsSummary('abyss', {}).every(r => !r.unlocked), true, '심연 전부 잠김');
  const rsA = M.regionsSummary('abyss', Object.assign({}, progOf(M.listByMode('normal').map(s => s.id), 1), { h1_1: { stars: 2, best: 800 } }));
  eq(rsA[0].stars, 2, '심연 지역1 별 2');
  eq(rsA[0].list[0].isBoss, false, 'h1_1 비보스');
  eq(rsA[0].list[4].isBoss, true, 'h1_5 보스');
  eq(rsA[0].list[1].unlocked, true, 'h1_2 열림');
}

/* =========================================================
   4) getContinueTarget
   ========================================================= */
{
  const N = M.listByMode('normal').map(s => s.id);
  const A = M.listByMode('abyss').map(s => s.id);
  const t0 = M.getContinueTarget({}, null);
  eq([t0.mode, t0.stageId], ['normal', 'n1_1'], '초기 → n1_1');
  const t00 = M.getContinueTarget(null, null);
  eq(t00.stageId, 'n1_1', 'progress null 초기 → n1_1');

  /* 중간: n1_1~n1_3 클리어 · 마지막 n1_3 클리어 → 다음 n1_4 */
  const p1 = progOf(['n1_1', 'n1_2', 'n1_3'], 2);
  eq(M.getContinueTarget(p1, { mode: 'normal', id: 'n1_3' }).stageId, 'n1_4', '중간: n1_3 클리어 → 다음 n1_4');
  /* 중간: 마지막 n1_4 도전 중(미클리어) → n1_4 */
  eq(M.getContinueTarget(p1, { mode: 'normal', id: 'n1_4' }).stageId, 'n1_4', '중간: 마지막 판 미클리어 → 그 판 그대로');
  /* stageLast 설계형 { mode, no } 도 지원 */
  eq(M.getContinueTarget(p1, { mode: 'normal', no: '1-4' }).stageId, 'n1_4', 'stageLast { mode, no } → n1_4');
  /* stageLast 없고 진행만 있으면 첫 미클리어 */
  eq(M.getContinueTarget(p1, null).stageId, 'n1_4', 'stageLast 없음 → 탐험 첫 미클리어 n1_4');
  /* 중간 건너뛴 클리어가 있으면 그 다음 미클리어 */
  eq(M.getContinueTarget(progOf(['n1_1', 'n1_2', 'n1_4'], 1), { mode: 'normal', id: 'n1_2' }).stageId, 'n1_3', 'n1_3 미클리어 → n1_3');

  /* 탐험 완료 (30/30): 마지막 n6_5 → 심연 해금 안내 대상 h1_1 */
  const pN = progOf(N, 1);
  const tA = M.getContinueTarget(pN, { mode: 'normal', id: 'n6_5' });
  eq([tA.mode, tA.stageId, tA.reason], ['abyss', 'h1_1', 'abyss-start'], '탐험 완료 → 심연 h1_1');
  eq(M.getContinueTarget(pN, { mode: 'normal', id: 'n6_5' }).stageId, 'h1_1', '탐험 완료 + last n6_5 → h1_1');
  eq(M.getContinueTarget(pN, null).stageId, 'h1_1', '탐험 완료 + last 없음 → h1_1');

  /* 심연 진행 중: h1_1~h2_2 클리어 · 마지막 h2_2 → h2_3 */
  const pM = Object.assign({}, pN, progOf(['h1_1', 'h1_2', 'h1_3', 'h1_4', 'h1_5', 'h2_1', 'h2_2'], 1));
  eq(M.getContinueTarget(pM, { mode: 'abyss', id: 'h2_2' }).stageId, 'h2_3', '심연 진행 중: h2_2 → h2_3');
  eq(M.getContinueTarget(pM, { mode: 'abyss', id: 'h2_3' }).stageId, 'h2_3', '심연 진행 중: 미클리어 h2_3 → h2_3');
  eq(M.getContinueTarget(pM, null).stageId, 'h2_3', '심연 진행 중 + last 없음 → h2_3');

  /* 마지막이 무한 탭이고 해금됐으면 무한 */
  eq([M.getContinueTarget(pN, { mode: 'endless' }).mode, M.getContinueTarget(pN, { mode: 'endless' }).stageId], ['endless', null], '해금 후 마지막 무한 → 무한');
  eq(M.getContinueTarget(pM, { mode: 'endless' }).reason, 'endless', '심연 진행 중이어도 last 무한 → 무한');
  /* 아직 잠긴 무한이 마지막이면 탐험부터 */
  eq(M.getContinueTarget(progOf(['n1_1'], 1), { mode: 'endless' }).stageId, 'n1_2', '잠긴 무한 last → 탐험 이어하기');

  /* 전부 클리어 → 무한 탭 */
  const pAll = Object.assign({}, pN, progOf(A, 2));
  const tEnd = M.getContinueTarget(pAll, { mode: 'abyss', id: 'h6_5' });
  eq([tEnd.mode, tEnd.stageId, tEnd.reason], ['endless', null, 'all-clear'], '전부 클리어 → 무한 탭');
  eq(M.getContinueTarget(pAll, null).mode, 'endless', '전부 클리어 + last 없음 → 무한');
}

/* =========================================================
   5) starsForScore · firstClearDiff
   ========================================================= */
{
  const st = M.getStage('n1_1');   /* 리밸런싱 [35, 65, 100] */
  eq(st.targets, [35, 65, 100], 'n1_1 목표 35/65/100 (리밸런싱)');
  eq(M.starsForScore(st, 34), 0, 't1-1 = 0★');
  eq(M.starsForScore(st, 35), 1, 't1 = 1★');
  eq(M.starsForScore(st, 64), 1, 't2-1 = 1★');
  eq(M.starsForScore(st, 65), 2, 't2 = 2★');
  eq(M.starsForScore(st, 99), 2, 't3-1 = 2★');
  eq(M.starsForScore(st, 100), 3, 't3 = 3★');
  eq(M.starsForScore(st, 99999), 3, '초과 점수 3★ 상한');
  eq(M.starsForScore('n1_1', 65), 2, 'id 문자열 허용');
  eq(M.starsForScore(st, NaN), 0, 'NaN = 0★');
  eq(M.starsForScore(st, -5), 0, '음수 = 0★');
  eq(M.starsForScore(st, 100, { revived: false }), 3, '부활 아님 = 3★ 유지');
  eq(M.starsForScore(st, 65, { revived: true }), 2, '부활: 2★ 그대로');
  eq(M.starsForScore(st, 100, { revived: true }), 3, '부활: 3★ 그대로');
  eq(M.starsForScore(st, 35, { revived: true }), 1, '부활: 1★ 그대로');
  eq(M.starsForScore(st, 34, { revived: true }), 0, '부활: 0★ 그대로');
  eq(M.starsForScore(M.getStage('h1_1'), M.getStage('h1_1').targets[2], { revived: true }), 3, '심연 부활도 3★');

  const zero = { coins: 0, ore: 0, cloth: 0, relic: 0, rainbow: 0 };
  const d23 = M.firstClearDiff(st, 0, 3);
  eq(d23.gainedStars, [1, 2, 3], '0→3★ gained [1,2,3]');
  eq(d23.reward, st.rewardTotal, '0→3★ 보상 = rewardTotal');
  eq(d23.xpBonus, 6 + 10 + 15, '0→3★ 탐험 XP 31');
  eq(M.firstClearDiff(st, 0, 3).isZero, false, '0→3★ isZero false');
  /* 1→3★: 2·3★ 차액만 */
  const d13 = M.firstClearDiff(st, 1, 3);
  eq(d13.gainedStars, [2, 3], '1→3★ gained [2,3]');
  eq(d13.reward, {
    coins: st.reward['2'].coins + st.reward['3'].coins,
    ore: st.reward['2'].ore + st.reward['3'].ore,
    cloth: st.reward['2'].cloth + st.reward['3'].cloth,
    relic: st.reward['2'].relic + st.reward['3'].relic,
    rainbow: 0
  }, '1→3★ = 2★+3★ 차액');
  eq(d13.xpBonus, 10 + 15, '1→3★ XP 25');
  /* 재클리어 0 (멱등) */
  const same = M.firstClearDiff(st, 3, 3);
  eq(same.isZero, true, '3→3 재클리어 0');
  eq(same.reward, zero, '3→3 보상 0');
  eq(same.xpBonus, 0, '3→3 XP 0');
  const down = M.firstClearDiff(st, 3, 2);
  eq(down.isZero, true, '3→2★ 하락 0');
  eq(down.reward, zero, '3→2★ 보상 0');
  eq(down.xpBonus, 0, '3→2★ XP 0');
  eq(down.gainedStars, [], '3→2★ gained 없음');
  /* 차액 누적 멱등: 0→1 → 1→3 → 3→3 합 = 0→3 */
  const c1 = M.firstClearDiff(st, 0, 1), c2 = M.firstClearDiff(st, 1, 3), c3 = M.firstClearDiff(st, 3, 3);
  eq(c1.reward.coins + c2.reward.coins + c3.reward.coins, st.rewardTotal.coins, '분할 지급 합 = 총 보상 (코인)');
  eq(c1.xpBonus + c2.xpBonus + c3.xpBonus, 31, '분할 지급 합 = 총 XP');
  /* 1★만 */
  eq(M.firstClearDiff(st, 0, 1).reward, st.reward['1'], '0→1★ = 1★ 보상');
  eq(M.firstClearDiff(st, 0, 0).isZero, true, '0→0 0');
  /* 심연 보스 / 비보스 */
  const hBoss = M.getStage('h1_5'), hNon = M.getStage('h1_1');
  eq(M.firstClearDiff(hBoss, 0, 3).reward.rainbow, 1, '심연 보스 3★ 무지개 1');
  eq(M.firstClearDiff(hNon, 0, 3).reward.rainbow, 0, '심연 비보스 3★ 무지개 0');
  eq(M.firstClearDiff(hBoss, 0, 3).xpBonus, 10 + 16 + 24, '심연 XP 50');
  eq(M.firstClearDiff(hNon, 0, 3).xpBonus, 50, '심연 비보스 XP 50');
  eq(M.firstClearDiff(hNon, 0, 3).reward, hNon.rewardTotal, '심연 비보스 0→3★ = rewardTotal(rainbow 0)');
  eq(M.firstClearDiff('h1_5', 0, 3).reward, hBoss.rewardTotal, '문자열 stage 지원');
}

/* =========================================================
   6) KST 날짜 · 입장권
   ========================================================= */
{
  /* KST = UTC+9 · 00:00 KST = 전날 15:00 UTC */
  eq(M.kstDay(Date.UTC(2026, 11, 25, 14, 59, 59)), '2026-12-25', '23:59:59 KST = 12-25');
  eq(M.kstDay(Date.UTC(2026, 11, 25, 15, 0, 0)), '2026-12-26', '00:00:00 KST = 12-26');
  eq(M.kstDay(Date.UTC(2026, 11, 24, 15, 0, 0)), '2026-12-25', '00:00:00 KST = 12-25');
  eq(M.kstDay(Date.UTC(2026, 0, 1, 0, 0, 0)), '2026-01-01', 'UTC 자정도 KST 09:00 = 같은 날');

  const nowBefore = Date.UTC(2026, 11, 25, 14, 59, 0);   /* 12-25 23:59 KST */
  const nowAfter = Date.UTC(2026, 11, 25, 15, 0, 0);    /* 12-26 00:00 KST */
  /* 🎫 입장권 단일 풀 { day, count } — 상한 없음 · KST 자정 count < 5 → 5 (시은 님 [#47285]) */
  const old = { day: '2026-12-25', freeUsed: 5, bonus: 7 };   /* 옛 모양: 무료 5장 소진 + 보너스 7 */
  eq(M.normalizeTickets(old, nowBefore), { day: '2026-12-25', count: 7 }, '옛 모양 병합 (5-used)+bonus = 7 · 같은 날 유지');
  eq(M.normalizeTickets(old, nowAfter), { day: '2026-12-26', count: 7 }, 'KST 00:00 · 7 >= 5 → 그대로 7 (무료 충전 없음)');
  eq(M.normalizeTickets({ day: '2026-12-25', freeUsed: 2, bonus: 3 }, nowBefore), { day: '2026-12-25', count: 6 }, '옛 {day, used:2, bonus:3} → count 6');
  eq(M.normalizeTickets({ day: '2026-12-25', freeUsed: 2, bonus: 3 }, nowAfter), { day: '2026-12-26', count: 6 }, '병합 6 → 자정에도 6 (>=5)');
  eq(M.getTickets(old, nowBefore), { day: '2026-12-25', count: 7, total: 7, refillTarget: 5, cap: null }, 'getTickets 같은 날');
  eq(M.getTickets(old, nowAfter), { day: '2026-12-26', count: 7, total: 7, refillTarget: 5, cap: null }, 'getTickets 자정 7 유지');

  /* 자정 경계 — count < 5 → 5 · count >= 5 → 그대로 */
  eq(M.normalizeTickets({ day: '2026-12-25', count: 0 }, nowAfter), { day: '2026-12-26', count: 5 }, 'count 0 → 자정 5');
  eq(M.normalizeTickets({ day: '2026-12-25', count: 2 }, nowAfter), { day: '2026-12-26', count: 5 }, 'count 2 → 자정 5');
  eq(M.normalizeTickets({ day: '2026-12-25', count: 4 }, nowAfter), { day: '2026-12-26', count: 5 }, 'count 4 → 자정 5');
  eq(M.normalizeTickets({ day: '2026-12-25', count: 5 }, nowAfter), { day: '2026-12-26', count: 5 }, 'count 5 → 자정 5');
  eq(M.normalizeTickets({ day: '2026-12-25', count: 23 }, nowAfter), { day: '2026-12-26', count: 23 }, 'count 23 → 자정 23 (무료 충전 없음)');
  eq(M.normalizeTickets({ day: '2026-12-25', count: 172 }, nowAfter), { day: '2026-12-26', count: 172 }, 'count 172 → 자정 172');
  eq(M.normalizeTickets({ day: '2026-12-26', count: 2 }, nowAfter), { day: '2026-12-26', count: 2 }, '같은 날 2장은 채우지 않음');

  /* 단일 풀 차감 · 0장 거부 */
  let t = { day: '2026-12-26', count: 2 };
  t = M.spendTicket(t, nowAfter); eq(t, { day: '2026-12-26', count: 1 }, 'count 2 → 1');
  t = M.spendTicket(t, nowAfter); eq(t, { day: '2026-12-26', count: 0 }, 'count 1 → 0');
  eq(M.spendTicket(t, nowAfter), null, '0장 → null 거부');
  eq(t, { day: '2026-12-26', count: 0 }, 'spendTicket 입력 불변');
  /* 다음 날 자정 — 0장은 5장으로 충전 */
  eq(M.getTickets(t, Date.UTC(2026, 11, 26, 15, 0, 0)).count, 5, '다음 날 자정 0 → 5 충전');
  const s2 = M.spendTicket(t, Date.UTC(2026, 11, 26, 15, 0, 0));
  eq(s2, { day: '2026-12-27', count: 4 }, '자정 5 충전 후 1장 소모 → 4');

  /* 입장권 추가 — 상한 없음 (우편·광고) · 음수/이상 무시 */
  eq(M.grantBonusTickets({ day: '2026-12-26', count: 5 }, 100, nowAfter), { day: '2026-12-26', count: 105 }, 'add 100 → 105 (상한 없음)');
  eq(M.grantBonusTickets({ day: '2026-12-26', count: 23 }, 100, nowAfter), { day: '2026-12-26', count: 123 }, 'add 100 → 123 (상한 없음)');
  eq(M.grantBonusTickets({ day: '2026-12-26', count: 3 }, -5, nowAfter).count, 3, '음수 지급 무시');
  eq(M.grantBonusTickets({ day: '2026-12-26', count: 3 }, 'abc', nowAfter).count, 3, '문자 지급 무시');
  eq(M.grantBonusTickets({ day: '2026-12-25', count: 4 }, 20, nowAfter), { day: '2026-12-26', count: 25 }, '자정 4→5 충전 뒤 +20 = 25');
  eq(M.grantBonusTickets(null, 20, nowAfter), { day: '2026-12-26', count: 25 }, 'grant null → 새 티켓 5 + 20 = 25');
  eq(M.grantTickets, M.grantBonusTickets, 'grantTickets 별칭 = grantBonusTickets');
}

/* =========================================================
   7) 상태 정규화 (누락 · null · 음수 · 문자열 · 999 손상 방어)
   ========================================================= */
{
  const today = M.kstDay(Date.now());
  eq(M.normalizeTickets(null), { day: today, count: 5 }, 'tickets null → 새 입장권 5');
  eq(M.normalizeTickets(undefined), { day: today, count: 5 }, 'tickets undefined → 5');
  eq(M.normalizeTickets('broken'), { day: today, count: 5 }, 'tickets 문자열 → 5');
  eq(M.normalizeTickets([1, 2]), { day: today, count: 5 }, 'tickets 배열 → 5');
  eq(M.normalizeTickets({}), { day: today, count: 5 }, 'tickets 빈 객체 → 5');
  eq(M.normalizeTickets({ day: today, freeUsed: -3, bonus: -7 }), { day: today, count: 5 }, '옛 음수 → 0 으로 다듬고 5');
  eq(M.normalizeTickets({ day: today, freeUsed: 999, bonus: 999 }), { day: today, count: 999 }, '옛 999 → 상한 없음 (0 + bonus 999)');
  eq(M.normalizeTickets({ day: today, freeUsed: '3', bonus: '12' }), { day: today, count: 14 }, '옛 숫자 문자열 허용 (2+12=14)');
  eq(M.normalizeTickets({ day: today, freeUsed: 'abc', bonus: 'xyz' }), { day: today, count: 5 }, '옛 비숫자 문자열 → 5');
  eq(M.normalizeTickets({ day: today, freeUsed: 2.9, bonus: 3.7 }), { day: today, count: 6 }, '옛 소수 → 내림 (3+3=6)');
  eq(M.normalizeTickets({ day: 'not-a-date', freeUsed: 4, bonus: 6 }), { day: today, count: 7 }, '손상 날짜 → 오늘 · 병합 7 유지');
  eq(M.normalizeTickets({ day: today, freeUsed: null, bonus: null }), { day: today, count: 5 }, '옛 null 값 → 5');
  eq(M.normalizeTickets({ day: today, count: 2 }), { day: today, count: 2 }, 'count 2 같은 날 유지');
  eq(M.normalizeTickets({ day: today, count: '12' }), { day: today, count: 12 }, 'count 숫자 문자열 허용');
  eq(M.normalizeTickets({ day: today, count: 'abc' }), { day: today, count: 5 }, 'count 비숫자 → 5');
  eq(M.normalizeTickets({ day: today, count: -4 }), { day: today, count: 0 }, 'count 음수 → 0');
  eq(M.normalizeTickets({ day: today, count: 2.9 }), { day: today, count: 2 }, 'count 소수 → 내림');
  eq(M.normalizeTickets({ day: '2000-01-01', count: 2 }), { day: today, count: 5 }, '오래된 날짜 · 2 → 자정 5');
  eq(M.normalizeTickets({ day: '2000-01-01', count: 23 }), { day: today, count: 23 }, '오래된 날짜 · 23 → 23 유지');

  eq(M.normalizeStagesState(null), {}, 'stages null');
  eq(M.normalizeStagesState('x'), {}, 'stages 문자열');
  eq(M.normalizeStagesState([1, 2]), {}, 'stages 배열');
  eq(M.normalizeStagesState({ 'nope': { stars: 3, best: 100 }, 'n9_9': { stars: 2, best: 5 } }), {}, 'stages 없는 id 제거');
  eq(M.normalizeStagesState({
    n1_1: { stars: 9, best: -5 },
    n1_2: { stars: '2', best: '1000' },
    n1_3: { stars: -1, best: 'abc' },
    n1_4: { stars: 0, best: 0 },
    n1_5: 'bad',
    n2_1: 3,
    n2_2: null,
    n2_3: { stars: 2.8, best: 3.9 },
    n2_4: { stars: 'x', best: 1e12 }
  }), {
    n1_1: { stars: 3, best: 0 },
    n1_2: { stars: 2, best: 1000 },
    n2_3: { stars: 2, best: 3 },
    n2_4: { stars: 0, best: 999999999 }
  }, 'stages 손상 값 정규화 (9→3★ · 음수→0 · 문자열 · 미지 id 제거)');
  /* n1_3 은 stars 0 best 0 → 빈 기록은 제외되어야 한다 */
  ok(!('n1_3' in M.normalizeStagesState({ n1_3: { stars: -1, best: 'abc' } })), 'stars 0·best 0 빈 기록 제거');

  eq(M.normalizeStageLast(null), null, 'stageLast null');
  eq(M.normalizeStageLast(undefined), null, 'stageLast undefined');
  eq(M.normalizeStageLast('garbage'), null, 'stageLast 문자열 garbage');
  eq(M.normalizeStageLast({ mode: 'normal', id: 'n2_3' }), { mode: 'normal', id: 'n2_3' }, 'stageLast {mode,id}');
  eq(M.normalizeStageLast({ mode: 'normal', no: '2-3' }), { mode: 'normal', id: 'n2_3' }, 'stageLast {mode,no} → id');
  eq(M.normalizeStageLast({ mode: 'abyss', no: '6-5' }), { mode: 'abyss', id: 'h6_5' }, 'stageLast 심연 {mode,no}');
  eq(M.normalizeStageLast({ mode: 'abyss', id: 'n1_1' }), null, 'stageLast 모드 불일치 거부');
  eq(M.normalizeStageLast({ mode: 'normal', id: 'nope' }), null, 'stageLast 없는 id');
  eq(M.normalizeStageLast({ mode: 'endless' }), { mode: 'endless', id: null }, 'stageLast endless');
  eq(M.normalizeStageLast('h2_2'), { mode: 'abyss', id: 'h2_2' }, 'stageLast id 문자열');
  eq(M.normalizeStageLast({ mode: 'normal', no: '9-9' }), null, 'stageLast 없는 no');
}

/* =========================================================
   8) mine-link.js 연동 — 기존 state.mine 필드 보존 + 하위 키 정규화
   ========================================================= */
{
  global.window = global;
  global.document = { addEventListener() {}, dispatchEvent() {} };
  global.ClawTown = {
    storage: { get: () => null },
    game: { state: { got: {}, coins: 0, mine: null, workshop: { stock: { cotton: 12, thread: 34, cloth: 56 }, revision: 0 } } }
  };
  require('../js/mine-data.js');
  require('../js/mine-stages-data.js');
  require('../js/mine-link.js');
  const L = global.MineLink;
  const g = global.ClawTown.game;
  g.state.mine = {
    ore: 5, rainbow: 2, relic: 1, best: 180, bestRunRainbow: 3, next: 9,
    items: [{ uid: 1, t: 6, lv: 2, owner: 'd1' }], sets: [null, null, null], first25: true, lastRun: '',
    party: ['d1', 'x', 'd1', 'd2', 4],
    tickets: { day: '2000-01-01', freeUsed: 99, bonus: 999 },
    stages: { n1_1: { stars: 9, best: -5 }, n1_2: 'broken', h1_1: { stars: '2', best: '350' }, unknown: { stars: 3, best: 1 } },
    stageLast: { mode: 'normal', no: '2-3' }
  };
  const m = L.mine();
  eq(m.tickets, { day: M.kstDay(Date.now()), count: 999 }, 'mine-link tickets 정규화 (옛 모양 병합 · 날짜 지나도 999 유지 · 상한 없음)');
  eq(m.stages, { n1_1: { stars: 3, best: 0 }, h1_1: { stars: 2, best: 350 } }, 'mine-link stages 정규화');
  eq(m.stageLast, { mode: 'normal', id: 'n2_3' }, 'mine-link stageLast 정규화');
  eq([m.ore, m.rainbow, m.relic, m.best, m.bestRunRainbow, m.first25], [5, 2, 1, 180, 3, true], '기존 state.mine 필드 무변경 보존');
  eq(m.party, ['d1', 'x', 'd2'], '기존 party 정규화 그대로 (중복·비문자 제거 · 최대 3)');
  /* 다시 불러도(멱등) 같은 결과 · 무효 */
  eq(L.mine().tickets, m.tickets, 'mine() 멱등 tickets');
  eq(L.mine().stages, m.stages, 'mine() 멱등 stages');
  g.state.mine.tickets = null; g.state.mine.stages = 'oops'; g.state.mine.stageLast = 42;
  const m2 = L.mine();
  eq(m2.tickets, { day: M.kstDay(Date.now()), count: 5 }, 'null tickets → 기본값 5');
  eq(m2.stages, {}, '문자열 stages → {}');
  eq(m2.stageLast, null, '숫자 stageLast → null');
  g.state.mine = null;
  const m3 = L.mine();
  ok(m3.tickets && m3.tickets.count === 5 && typeof m3.stages === 'object' && m3.stageLast === null, 'mine null → 기본 하위 키 생성 (count 5)');
  /* 🎫 단일 풀 추가 — 상한 없이 count 에 누적 (우편 20 → 25 · 100 더 → 130) */
  g.state.mine.tickets = { day: M.kstDay(Date.now()), count: 5 };
  const a1 = L.addBonusTickets(20);
  eq([a1.count, a1.added, a1.capped], [25, 20, false], 'addBonusTickets(20): 5 → 25 · 상한 없음');
  eq(g.state.mine.tickets, { day: M.kstDay(Date.now()), count: 25 }, 'state.mine.tickets.count 25 저장');
  eq(L.addBonusTickets(5).count, 30, 'add 5 → 30');
  eq(L.addTickets(100).count, 130, 'addTickets 100 → 130 (상한 없음)');
  eq(L.addBonusTickets(0).count, 130, 'add 0 → 그대로');
  /* 옛 모양 { day, used:2, bonus:3 } → count 6 병합 */
  g.state.mine.tickets = { day: '2000-01-01', freeUsed: 2, bonus: 3 };
  eq(L.mine().tickets, { day: M.kstDay(Date.now()), count: 6 }, '옛 {day, used:2, bonus:3} → count 6 손실 없이 병합');
  eq(L.addBonusTickets(20).count, 26, '병합 6 + 우편 20 = 26');
}

/* =========================================================
   9) 정적 소스 확인 — index.html 로드 · 이름 정리 · i18n
   ========================================================= */
{
  const idx = read('index.html');
  const posStages = idx.indexOf('js/mine-stages-data.js?v=P59Dec28f');
  const posData = idx.indexOf('js/mine-data.js?v=');
  const posLink = idx.indexOf('js/mine-link.js?v=');
  const posMine = idx.indexOf('js/mine.js?v=');
  ok(posStages > 0, 'index.html 에 mine-stages-data.js?v=P59Dec28f 포함');
  ok(posData < posStages && posStages < posLink && posStages < posMine, 'mine-stages-data.js 는 mine-data 뒤 · mine-link/mine.js 앞');
  ok(idx.includes('js/mine-stages-data.js?v=P59Dec28f"></script>'), 'script 태그 형식');
  /* 🎫 입장권 단일 풀 — 허브 배지 N/5 단일 숫자 (별도 +N 배지 제거) */
  ok(!idx.includes('mnHubTicketBonus'), 'index.html 에 옛 +N 입장권 배지(mnHubTicketBonus) 없음');
  ok(idx.includes('id="mnHubTicketN">5/5</b>'), 'index.html 입장권 배지 기본값 5/5');
  ok(read('js/mine.js').includes("tk.count + '/' + tk.refillTarget"), 'mine.js 허브 배지 = count/refillTarget (예: 3/5 · 5/5 · 172/5)');
  ok(!read('js/mine.js').includes('mnHubTicketBonus'), 'mine.js +N 배지 코드 제거');
  ok(idx.includes('css/mine.css?v=P73Dec28'), 'mine.css 캐시버스터 EnergyBar1');
  ok(idx.includes('js/mine.js?v=P66Dec28e') && idx.includes('js/mine-link.js?v=SettleRetry1') && idx.includes('js/i18n-en.js?v=P67Dec28h'), 'MineHubKit1 mine.js · mine-link.js MineP3Live1 · i18n-en.js TicketsArt1');
  ok(idx.includes('js/encounter.js?v=MineRebal1'), 'encounter.js 캐시버스터 MineRebal1 (리나 대사)');
  /* P2-fix 구불구불 스테이지 맵 허브 · HUD · 정산 마크업 */
  ['mnHub', 'mnHubBody', 'mnHubContinue', 'mnHubContinueRegion', 'mnHubContinueNo', 'mnHubContinueMeta', 'mnHubContinueGo',
    'mnHubTabs', 'data-mntab="normal"', 'data-mntab="abyss"', 'data-mntab="endless"', 'mnHubTicketN',
    'mnHubLockTxt', 'mnHubLockedBox', 'mnHubShop', 'mnHubTitle', 'mnHubSub', 'mnStagePop',
    'mnStageHud', 'mnStageScore', 'mnStageStars', 'mnStageNext', 'mnStageTrack', 'mnStageCele', 'mnHudKeep', 'mnHudSettle',
    'mnSumStage', 'mnSumStageNo', 'mnSumStarBig', 'mnSumStarsBig', 'mnSumRevive', 'mnSumFirst', 'mnSumRetry', 'mnSumMine', 'id="mnFrame"'].forEach(id => {
    ok(idx.includes(id.replace('mnSumStarBig', 'mnSumStarsBig')), 'index.html P2-fix 마크업 ' + id);
  });
  ok(!idx.includes('mn-reg') && !idx.includes('mn-stg'), 'index.html 카드 리스트형 허브 마크업 제거');
  /* 지역 원화 6장 (720×1280 WebP) */
  for (let z = 0; z < 6; z++) {
    const mp = path.join(ROOT, 'assets', 'mine', 'map_' + z + '.webp');
    ok(fs.existsSync(mp) && fs.statSync(mp).size > 50000, 'assets/mine/map_' + z + '.webp 존재 (>50KB)');
  }
  const css = read('css/mine.css');
  for (let z = 0; z < 6; z++) ok(css.includes('#screen-mine[data-mode="abyss"][data-zone="' + z + '"]'), '심연 CSS 변주 zone ' + z);
  for (let z = 0; z < 6; z++) ok(css.includes('.mn-hub[data-mode="abyss"] .mn-zone-map[data-mnzone="' + z + '"] .mn-zone-img'), '심연 맵 필터 zone ' + z);
  ok(css.includes('#screen-mine[data-mode="abyss"] .mn-bg') && css.includes('.mn-stage-hud') && css.includes('.mn-hub-continue') && css.includes('.mn-sum-stage'), 'P2 CSS 허브·HUD·정산·심연 변주');
  ok(css.includes('.mn-map-view') && css.includes('.mn-zone-map') && css.includes('aspect-ratio:9 / 16'), '세로 스크롤 맵 CSS');
  ok(css.includes('.mn-node') && css.includes('.mn-node.done') && css.includes('.mn-node.cleared') && css.includes('.mn-node.open') && css.includes('.mn-node.locked') && css.includes('.mn-node.boss'), '노드 상태 CSS (완료·클리어·도전가능·잠김·보스)');
  ok(css.includes('.mn-node.cur::before') && css.includes('.mn-node-stars') && css.includes('.mn-node-crown') && css.includes('.mn-node-ptr'), '노드 펄스 링 · 별 아치 · 왕관 · ▼ 포인터 CSS');
  ok(css.includes('.mn-zone-ribbon') && css.includes('.mn-ribbon-stars'), '지역 리본 CSS');
  /* 🎨 MineHubKit1 — 동화풍 투명 UI 에셋 키트 17종 (assets/mine/ui/*.webp) */
  const KIT17 = ['header_sign', 'btn_back', 'btn_shop', 'icon_ticket', 'tab_explore_active', 'tab_abyss', 'tab_endless', 'ribbon_zone',
    'node_mint', 'node_pink', 'node_locked', 'node_gold', 'icon_star_on', 'icon_star_off', 'icon_crown', 'icon_lock', 'icon_arrow'];
  let kitBytes = 0;
  KIT17.forEach(n => {
    const f = path.join(ROOT, 'assets', 'mine', 'ui', n + '.webp');
    const ex = fs.existsSync(f);
    ok(ex && fs.statSync(f).size > 4000, 'assets/mine/ui/' + n + '.webp 존재');
    if (ex) kitBytes += fs.statSync(f).size;
  });
  ok(KIT17.length === 17 && Math.abs(kitBytes - 289740) <= 2000, 'UI 에셋 키트 17종 총 용량 ≈ 282.9KB (' + kitBytes + ' bytes)');
  ok(idx.includes('assets/mine/ui/header_sign.webp') && idx.includes('assets/mine/ui/btn_back.webp') && idx.includes('assets/mine/ui/btn_shop.webp') &&
    idx.includes('assets/ui/tickets/mine.png?v=TicketsArt1') && idx.includes('assets/mine/ui/tab_explore_active.webp') && idx.includes('assets/mine/ui/tab_abyss.webp') &&
    idx.includes('assets/mine/ui/tab_endless.webp') && idx.includes('assets/mine/ui/icon_lock.webp'), 'index.html 허브 헤더·버튼·탭 에셋');
  ok(idx.includes('class="mn-tab-rail"') && idx.includes('class="mn-hub-topbg"'), 'index.html 나무 레일 · 상단 그라데이션 레이어');
  ok(css.includes('assets/mine/ui/node_mint.webp') && css.includes('assets/mine/ui/node_pink.webp') &&
    css.includes('assets/mine/ui/node_locked.webp') && css.includes('assets/mine/ui/node_gold.webp'), 'CSS 발판 4종 (민트·핑크·잠김·골드)');
  ok(css.includes('assets/mine/ui/ribbon_zone.webp') && css.includes('assets/mine/ui/icon_star_on.webp') && css.includes('assets/mine/ui/icon_star_off.webp'), 'CSS 두루마리 리본 · 별 아이콘');
  ok(css.includes('assets/mine/ui/icon_crown.webp') && css.includes('assets/mine/ui/icon_lock.webp') && css.includes('assets/mine/ui/icon_arrow.webp'), 'CSS 왕관 · 자물쇠 · 화살표 아이콘');
  ok(!css.includes('.mn-zone-bleed') && !read('js/mine.js').includes('mn-zone-bleed'), '상단 블리드 얼룩 제거 (mn-zone-bleed 없음)');
  ok(read('js/mine.js').includes('mn-ribbon-star') && read('js/mine.js').includes('mn-ribbon-vh') && read('js/mine.js').includes('data-top="1"'), '지역 리본 별 아이콘 마크업 · 맨 위 노드(data-top) 화살표 분기');
  ok(css.includes('.mn-spop-sheet') && css.includes('.mn-spop-rewards') && css.includes('.mn-spop-go') && css.includes('.mn-spop-lock'), '도전 팝업 CSS');
  ok(css.includes('.mn-hub[data-mode="abyss"] .mn-hub-tabs') && css.includes('.mn-hub[data-mode="abyss"] .mn-zone-ribbon') && css.includes('.mn-hub[data-mode="abyss"] .mn-node.done'), '심연 다크 플럼 유리 UI · 보라/마젠타 노드 CSS');
  ok(css.includes('@media (prefers-reduced-motion: reduce)'), 'P2 prefers-reduced-motion 가드');
  ok(!css.includes('.mn-stg{') && !css.includes('.mn-reg{'), '카드 리스트형 허브 CSS 제거');
  ok(read('js/mine.js').includes('function claimStageReward') && read('js/mine.js').includes('stageClaims'), 'mine.js claimStageReward 단일 창구 · stageClaims 원장');
  ok(read('js/mine.js').includes('paintStageHud') && read('js/mine.js').includes('renderHub'), 'mine.js HUD · 허브 렌더');
  ok(read('js/mine.js').includes('MAP_NODE_POS') && read('js/mine.js').includes('map_5.webp') && read('js/mine.js').includes('function openStagePop'), 'mine.js 스테이지 맵 좌표 · 원화 · 팝업');
  ok(!read('js/mine.js').includes('hubStageCardHTML') && !read('js/mine.js').includes('mn-reg-head'), 'mine.js 카드 리스트형 허브 제거');

  const mineSrc = read('js/mine.js');
  /* P3 라이브(2026-12-26): 입장권 소모 ON — 로그인은 서버 RPC, 게스트는 로컬 차감 */
  ok(M.CONFIG.MINE_TICKETS_ENFORCED === true, '입장권 강제 ON 플래그 (MINE_TICKETS_ENFORCED=true)');
  ok(mineSrc.includes('function ticketsEnforced()') && mineSrc.includes('MINE_TICKETS_ENFORCED === true') && mineSrc.includes('if(!ticketsEnforced()) return true'), 'mine.js 입장권 차감은 MINE_TICKETS_ENFORCED=true 일 때만 (P3 게이트)');
  ok(mineSrc.includes('function isStageRun()') && mineSrc.includes('stageZone'), '스테이지 모드 분기 존재');
  ok(mineSrc.includes('revived:S.revived') === false && mineSrc.includes('revived: !!S.revived'), 'revived 결과 포함');
  ok(mineSrc.includes('firstClearDiff') && mineSrc.includes('starsForScore'), '별 판정 헬퍼 호출');
  ok(mineSrc.includes('S.stageOutcome = judgeStageRun()'), 'settle 전 별 판정');
  ok(mineSrc.includes('mode: st ? st.mode : \'endless\'') && mineSrc.includes('stageId: st ? st.id : null'), '결과 객체 스테이지 정보');
  ok(mineSrc.includes('if(isStageRun()){ if(zone(S.y) < 4) return false; }'), 'spreadLava 스테이지 고정 지역 게이트');
  ok(mineSrc.includes('var plan = keyChestPlan(b, z);'), 'keyChestPlan 지역 판정 = zone(j) 고정');
  ok(mineSrc.includes('if(!isStageRun() && S.deep >= S.gate)'), '스테이지 쉼터 비활성');
  ok(mineSrc.includes('if(isStageRun()) return;               /* 스테이지 판은 쉼터 없음 */'), 'camp 스테이지 가드');
  ok(mineSrc.includes('stageClaims') && mineSrc.includes('claimStageReward(S.stageDef'), 'settled 안에서 claimStageReward 호출');
  ok(mineSrc.includes('function openShopAdRewards()') && mineSrc.includes("e.target.closest('#mnHubShop')") && mineSrc.includes('openShopAdRewards(); return;'), 'P3 입장권 상점 링크 — 상점 광고 보상 섹션으로 이동');
  ok(mineSrc.includes('function spendTicketForRun()') && mineSrc.includes('function reviveByAd()') && mineSrc.includes('function reviveReady()'), 'P3 입장권 차감 게이트 · 광고 부활');

  const dataSrc = read('js/mine-data.js');
  ok(dataSrc.includes("{ name:'별빛 은하굴', bg:'assets/mine/bg_5.webp'"), 'mine-data REGIONS[5] 별빛 은하굴');
  ok(!dataSrc.includes('별빛 심연'), 'mine-data 레거시 이름 없음');
  ok(!mineSrc.includes('별빛 심연'), 'mine.js 레거시 이름 없음');
  ok(read('docs/mine/README.md').includes('별빛 은하굴'), 'docs/mine/README 별빛 은하굴');
  ok(!read('docs/mine/README.md').includes('별빛 심연'), 'docs/mine/README 레거시 이름 없음');

  /* i18n-en */
  delete global.window;
  global.window = global;
  delete global.I18N_EN;
  require('../js/i18n-en.js');
  const flat = {};
  (function walk(o) {
    Object.keys(o || {}).forEach(k => {
      if (k === 'meta') return;
      const v = o[k];
      if (typeof v === 'string') flat[k] = v; else if (v && typeof v === 'object') walk(v);
    });
  })(global.I18N_EN);
  eq(flat['별빛 은하굴'], 'Starlit Galaxy Cave', 'i18n-en 별빛 은하굴 = Starlit Galaxy Cave');
  ok(!('별빛 심연' in flat), 'i18n-en 레거시 키 없음');
  /* P2 신규 문구 KO→EN */
  const P2_EN = {
    '바로 이어하기': 'Continue', '바로 도전': 'Play now', '도전': 'Challenge', '잠김': 'Locked',
    '보스': 'Boss', '최초 보상': 'First reward', '최초 클리어 보상': 'First clear reward', '보너스 XP': 'Bonus XP',
    '계속 캐기': 'Keep mining', '클리어 정산': 'Clear & settle', '1★ 달성 · 정산': '1★ reached · Settle',
    '3★ 달성! 🎉': '3★ reached! 🎉', '다음 별까지 {0}점': 'Next star in {0}', '스테이지 정산': 'Stage payout',
    '다음 스테이지': 'Next stage', '다시 도전': 'Retry stage', '광산으로': 'Back to mine',
    '부활 사용': 'Revived', '이미 받은 별 보상': 'Star rewards already claimed', '지급 완료': 'Granted',
    '탐험 30판을 모두 클리어하면 열려요 · {0}': 'Clear all 30 Explore stages to unlock · {0}',
    '상점에서 입장권 받기 →': 'Get tickets at the shop →', '상점 광고 입장권은 곧 열려요': 'Shop ad tickets are coming soon',
    '무한 탐험': 'Endless Expedition', '내 최고 {0}점': 'Best {0}', '아직 도전 전': 'Not played yet',
    '서버 지급 예정': 'Credited by server later', '서버 반영 대기': 'Syncs to server later',
    '앞 스테이지를 먼저 클리어해 주세요': 'Clear the previous stage first', '탐험 30판을 모두 클리어하면 열려요': 'Clear all 30 Explore stages to unlock', '1★ 이상을 달성하면 별 보상을 받아요': 'Reach 1★ or higher to earn the star reward'
  };
  Object.keys(P2_EN).forEach(k => eq(flat[k], P2_EN[k], 'i18n-en P2 키 ' + k));
  /* 탭 이름은 MODE_LABELS(탐험 Explore · 심연 Abyss · 무한 Endless)로 코드가 직접 그린다 */
  eq([M.MODE_LABELS.normal.en, M.MODE_LABELS.abyss.en, M.MODE_LABELS.endless.en], ['Explore', 'Abyss', 'Endless'], 'P2 3탭 EN 이름');
  eq([M.MODE_LABELS.normal.ko, M.MODE_LABELS.abyss.ko, M.MODE_LABELS.endless.ko], ['탐험', '심연', '무한'], 'P2 3탭 KO 이름');
  eq(global.I18N_EN.meta.total, 4291, 'i18n meta total 4291 (TicketsArt1 · 티켓 원화 · 재료 선택)');
  eq(global.I18N_EN.meta.filled, 3972, 'i18n meta filled 3972');
  const guide = Object.keys(flat).find(k => k.indexOf('원석 블록을 캘 때 깊이에 따라') === 0);
  ok(!!guide && guide.includes('별빛 은하굴 30%') && flat[guide].includes('Starlit Galaxy Cave 30%'), 'i18n-en 안내 문구 교체 일치');
  /* P2-fix 신규 문구 KO→EN */
  const MAP_EN = {
    '상점에서 입장권 받기': 'Get tickets at the shop', '탐험 30판 클리어 시 해금 · {0}': 'Unlocks after clearing all 30 Explore · {0}',
    '목표 {0}점': 'Goal {0}', '최고 {0}점': 'Best {0}', '쉼터 없음': 'No shelter', '3★ 목표 {0}점': '3★ goal {0}',
    '심연': 'Abyss', '무한': 'Endless'
  };
  Object.keys(MAP_EN).forEach(k => eq(flat[k], MAP_EN[k], 'i18n-en mineMapV1 키 ' + k));
}

/* =========================================================
   10) mine.js 실제 런타임 스모크 (vm)
       · 무한 회귀 0 · 스테이지 zone 50m 고정 · 쉼터 비활성 · 심연 기믹 강화 · 별 판정·저장
   ========================================================= */
{
  const store = {};
  const noop = () => {};
  const elCache = new Map();
  function makeEl() {
    const el = {
      style: { setProperty: noop, removeProperty: noop },
      dataset: {},
      classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
      hidden: false, textContent: '', innerHTML: '', value: '', max: 0, open: false,
      showModal() { this.open = true; }, close() { this.open = false; },
      addEventListener: noop, removeEventListener: noop,
      querySelector: () => null, querySelectorAll: () => [],
      appendChild: noop, remove: noop, setAttribute: noop, getAttribute: () => null, closest: () => null,
      clientWidth: 0, clientHeight: 0
    };
    return el;
  }
  const getEl = id => { if (!elCache.has(id)) elCache.set(id, makeEl()); return elCache.get(id); };

  global.window = global;
  global.document = {
    readyState: 'complete', addEventListener: noop, removeEventListener: noop, dispatchEvent: noop,
    getElementById: getEl, querySelector: () => null, querySelectorAll: () => [],
    createElement: () => makeEl(), body: makeEl(), documentElement: makeEl(), activeElement: null
  };
  global.localStorage = {
    getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  };
  global.CustomEvent = function (type, opts) { this.type = type; this.detail = opts && opts.detail; };
  global.addEventListener = noop;
  global.matchMedia = () => ({ matches: false });
  Object.defineProperty(global, 'navigator', { value: { userAgent: '', vibrate: noop }, configurable: true, writable: true });
  global.setInterval = fn => { try { fn(); } catch (e) {} return 0; };
  global.clearInterval = noop;
  const gameApi = {
    state: { got: {}, coins: 0, mine: null, workshop: { stock: { cotton: 0, thread: 0, cloth: 0 }, revision: 0 } },
    toast: noop, sfx: noop, writeProfile: () => true, showScreen: noop,
    dollById: () => null,
    earnCoins(n) { this.state.coins += n; }, spendCoins(n) { this.state.coins -= n; }
  };
  global.ClawTown = { storage: { get: (k, d) => d, set: () => true, del: noop }, game: gameApi };
  global.ClawCloud = null;
  global.DollAwaken = null;
  global.I18n = undefined;

  require('../js/mine-data.js');
  require('../js/mine-stages-data.js');
  require('../js/mine-link.js');
  require('../js/mine-score.js');
  const D = global.MineData;
  const MS = global.ClawMineStages;

  const mineSrc = read('js/mine.js');
  const anchor = '  window.MineScreen = {';
  ok(mineSrc.includes(anchor), 'MineScreen 앵커 존재');
  const hooks = '  window.__MineTest = { begin: begin, finish: finish, move: move, row: row, zone: zone, keyChestPlan: keyChestPlan, spreadLava: spreadLava, judgeStageRun: judgeStageRun, restore: restore, checkpoint: checkpoint, refreshBag: refreshBag,\n' +
    '    showHub: showHub, showHubFor: showHubFor, renderHub: renderHub, startStage: startStage, selectHubTab: selectHubTab, continueNow: continueNow, switchToEndless: switchToEndless,\n' +
    '    openStagePop: openStagePop, closeStagePop: closeStagePop, stagePopHTML: stagePopHTML, hubMapHTML: hubMapHTML, MAP_NODE_POS: MAP_NODE_POS, paintChrome: paintChrome,\n' +
    '    claimStageReward: claimStageReward, stageHudInfo: stageHudInfo, stageSettleEmphasis: stageSettleEmphasis, claimedStarsOf: claimedStarsOf, stagesProg: stagesProg,\n' +
    '    S: S, U: U, D: D };\n' + anchor;
  vm.runInThisContext(mineSrc.replace(anchor, hooks), { filename: 'js/mine.js' });
  const T = global.__MineTest;
  ok(!!T && typeof T.begin === 'function' && typeof T.row === 'function', 'mine.js 로드 + 훅 노출');
  const S = T.S, U = T.U;

  /* 탐험대 3마리(서로 다른 재능) — 장신구 없음 */
  const party = [], usedT = {};
  Object.keys(D.TALENT_OF).forEach(id => {
    const k = D.TALENT_OF[id];
    if (party.length < 3 && !usedT[k]) { usedT[k] = true; party.push(id); }
  });
  eq(party.length, 3, '테스트 탐험대 3마리');
  U.party = party.slice();

  function resetWorld() {
    gameApi.state.mine = null;
    gameApi.state.workshop = { stock: { cotton: 0, thread: 0, cloth: 0 }, revision: 0 };
    gameApi.state.coins = 0;
    Object.keys(store).forEach(k => delete store[k]);
    getEl('mnRest').open = false;
    T.refreshBag();
  }
  function freshRun(opts, seed) {
    resetWorld();
    T.begin(true, opts);
    if (seed) { S.seed = seed; S.grid = new Map(); }
  }
  const countTiles = (getRow, fromJ, toJ) => {
    const c = { 17: 0, 18: 0, 19: 0, 20: 0, 21: 0 };
    for (let j = fromJ; j <= toJ; j++) {
      const r = getRow(j);
      for (let i = 0; i < 7; i++) if (c[r[i]] !== undefined) c[r[i]]++;
    }
    return c;
  };

  /* ── 10-1) 무한모드 회귀 0: 인자 없는 begin = endless · 시작 에너지 30 · 기존 zone ── */
  {
    freshRun(null);
    eq(S.mode, 'endless', '인자 없이 begin → endless');
    eq(S.stageDef, null, 'endless stageDef null');
    eq(S.stageId, null, 'endless stageId null');
    eq(S.stageZone, null, 'endless stageZone null');
    eq([S.energy, S.cap], [30, 30], 'endless 시작 에너지 30 (장신구·가구 없음)');
    ok(!S.practice && S.currentRun, 'endless 실제 런');
    [0, 24, 49, 50, 99, 149, 250, 349].forEach(j => {
      ok(T.zone(j) === Math.min(5, Math.floor(j / 50)), 'endless zone(' + j + ') = ' + Math.min(5, Math.floor(j / 50)));
    });
    /* 기존 지형과 같은지: 같은 시드에서 50m 경계를 넘으면 zone 1 기믹(반딧불 동굴)이 얹힌다 */
    S.seed = 424242; S.grid = new Map(); S.team = []; S.perks = new Array(9).fill(0);
    S.furn = { start: 0, ore: 0, rainbow: 0, relic: 0 }; S.deep = 120;
    for (let j = 0; j <= 120; j++) T.row(j);
    const cEnd0 = countTiles(T.row, 4, 49), cEnd1 = countTiles(T.row, 51, 99);
    eq([cEnd0[17], cEnd0[21], cEnd0[18], cEnd0[19], cEnd0[20]], [0, 0, 0, 0, 0], 'endless 0~49m 새싹 광산 기믹 없음');
    ok(cEnd1[17] + cEnd1[21] > 0, 'endless 50~99m 반딧불 동굴 기믹(바위·거미줄) 등장');
  }

  /* ── 10-2) 스테이지 시작 옵션 · 시작 에너지(스테이지 고정 + 사파이어/가구 없음) ── */
  {
    freshRun({ mode: 'normal', stageId: 'n1_1' });
    eq([S.mode, S.stageId, S.stageZone], ['normal', 'n1_1', 0], 'n1_1 시작 → mode/stageId/stageZone');
    eq(S.stageDef, MS.getStage('n1_1'), 'stageDef = n1_1');
    eq([S.energy, S.cap], [16, 16], 'n1_1 시작 에너지 16 (Region1Ease)');
    eq(S.revived, false, 'revived 기본 false');

    freshRun({ mode: 'normal', stageId: 'n6_5' });
    eq([S.energy, S.cap, S.stageZone], [28, 28, 5], 'n6_5 시작 에너지 28 · zone 5');
    freshRun({ mode: 'abyss', stageId: 'h1_1' });
    eq([S.mode, S.stageId, S.stageZone, S.energy, S.cap], ['abyss', 'h1_1', 0, 14, 14], 'h1_1 심연 에너지 14 (리밸런싱)');
    freshRun({ mode: 'abyss', stageId: 'h6_5' });
    eq([S.energy, S.cap], [30, 30], 'h6_5 심연 에너지 30');
    /* mode 없이 stageId 만 → id 로 모드 유추 */
    freshRun({ stageId: 'h3_2' });
    eq([S.mode, S.stageId, S.stageZone], ['abyss', 'h3_2', 2], 'stageId 만으로 모드·지역 추론');
    /* mode 만 → 그 모드 첫 판 */
    freshRun({ mode: 'abyss' });
    eq([S.mode, S.stageId], ['abyss', 'h1_1'], 'mode 만 → 첫 판');
    /* 무효 옵션은 무한모드로 안전 폴백 */
    freshRun({ mode: 'normal', stageId: 'zzz' });
    eq([S.mode, S.stageId, S.energy], ['endless', null, 30], '무효 stageId → endless 폴백');
    freshRun({ mode: 'endless' });
    eq([S.mode, S.stageId], ['endless', null], "mode:'endless' 명시 → endless");
  }

  /* ── 10-3) 스테이지 zone 50m 이후 고정 ── */
  {
    /* n1_1(zone0) — 50m 넘어가도 zone0 파라미터: 기믹 전무(새싹 광산) */
    freshRun({ mode: 'normal', stageId: 'n1_1' });
    S.seed = 424242; S.grid = new Map(); S.team = []; S.perks = new Array(9).fill(0);
    S.furn = { start: 0, ore: 0, rainbow: 0, relic: 0 }; S.deep = 140;
    for (let j = 0; j <= 140; j++) T.row(j);
    const cN0 = countTiles(T.row, 4, 140);
    eq([cN0[17], cN0[18], cN0[19], cN0[20], cN0[21]], [0, 0, 0, 0, 0], 'n1_1 50m 이후도 zone0 — 기믹 없음 (고정 확인)');
    ok(T.zone(50) === 0 && T.zone(120) === 0, 'n1_1 zone(60/120) = 0 고정');

    /* n6_1(zone5) — 2번째 50m 구간(50~99m)에도 열쇠·잠긴 상자(keyChestPlan z=5)가 나온다 */
    let keyed = 0, chested = 0, rockBlocks = 0, gimmickBlocks = 0;
    for (let s = 0; s < 6; s++) {
      freshRun({ mode: 'normal', stageId: 'n6_1' });
      S.seed = 7000 + s * 104729; S.grid = new Map(); S.team = []; S.perks = new Array(9).fill(0);
      S.furn = { start: 0, ore: 0, rainbow: 0, relic: 0 }; S.deep = 110;
      for (let j = 0; j <= 110; j++) T.row(j);
      const c = countTiles(T.row, 50, 99);
      if (c[19] > 0) keyed++;
      if (c[20] > 0) chested++;
      if (c[17] > 0) rockBlocks++;
      if (c[17] + c[18] + c[19] + c[20] + c[21] > 0) gimmickBlocks++;
    }
    ok(keyed >= 5 && chested >= 5, 'n6_1 50~99m(b=1) 열쇠·잠긴 상자 — 지역 판정 zone5 고정 (' + keyed + '/' + chested + ' seals)');
    ok(rockBlocks >= 5 && gimmickBlocks === 6, 'n6_1 50~99m zone5 기믹 유지 (' + rockBlocks + '/6)');
    /* 같은 시드 · 같은 구간을 endless 로 보면 zone1(반딧불 동굴) — 열쇠/상자 없음 */
    freshRun(null);
    S.seed = 7000; S.grid = new Map(); S.team = []; S.perks = new Array(9).fill(0);
    S.furn = { start: 0, ore: 0, rainbow: 0, relic: 0 }; S.deep = 110;
    for (let j = 0; j <= 110; j++) T.row(j);
    const cE1 = countTiles(T.row, 50, 99);
    eq([cE1[19], cE1[20]], [0, 0], 'endless 50~99m(zone1) 에는 열쇠·잠긴 상자 없음');
    ok(T.zone(75) === 1, 'endless zone(75) = 1');
  }

  /* ── 10-4) 쉼터 비활성: 스테이지 50m 도달 시 camp 안 뜸 · 무한은 기존대로 쉼터 ── */
  {
    function walkTo50(stageOpts) {
      freshRun(stageOpts);
      S.over = false; S.settling = false; S.waiting = false; S.armed = false; S.shield = 0;
      S.x = 3; S.y = 49; S.deep = 49; S.gate = 50; S.energy = 30; S.cap = 30;
      S.limit = 18; S.charge = new Array(12).fill(0); S.team = []; S.active = party.slice(); S.bonus = [];
      S.perks = new Array(9).fill(0); S.furn = { start: 0, ore: 0, rainbow: 0, relic: 0 };
      S.grid = new Map();
      [49, 50].forEach(j => S.grid.set(j, [6, 6, 6, 6, 6, 6, 6]));
      getEl('mnRest').open = false;
      T.move(3, 50);
      return { y: S.y, waiting: S.waiting, restOpen: getEl('mnRest').open, over: S.over };
    }
    const stg = walkTo50({ mode: 'normal', stageId: 'n1_1' });
    eq(stg.y, 50, '스테이지: 50m 도달 (50m 제한 없음 — 계속 진행)');
    eq([stg.waiting, stg.restOpen, stg.over], [false, false, false], '스테이지: 50m 에서 쉼터 안 뜸 · 판 유지');
    ok(T.zone(S.y) === 0, '스테이지: 50m 에서도 zone 0 고정');
    const end = walkTo50(null);
    eq([end.y, end.waiting, end.restOpen], [50, true, true], '무한: 50m 에서 기존대로 쉼터 열림');
  }

  /* ── 10-4a) 황금 버섯 회복량 — 탐험 1지역만 +3 (Region1Ease) ── */
  [['normal', 'n1_1', 3], ['normal', 'n2_1', 5], ['abyss', 'h1_1', 5], ['endless', null, 5]].forEach(([mode, stageId, up]) => {
    freshRun(stageId ? { mode, stageId } : { mode });
    S.team = []; S.furn = { start: 0, ore: 0, rainbow: 0, relic: 0 }; S.energy = 10; S.cap = 20; S.shield = 0; S.web = false; S.armed = false;
    const line = T.row(1).slice(); line[S.x] = 15; S.grid.set(1, line);
    T.move(S.x, 1);
    eq([S.cap, S.energy], [20 + up, 10 - 1 + up], (stageId || mode) + ' 황금 버섯 +' + up);
  });
  /* ── 10-4b) 스테이지 2~6지역 황금 버섯 (GoldMush3) ── */
  {
    const mush = (opts, fromJ, toJ) => {
      let gold = 0, plain = 0, cells = 0;
      for (let s = 0; s < 150; s++) {
        freshRun(opts);
        S.seed = 5000 + s * 7919; S.grid = new Map(); S.team = []; S.perks = new Array(9).fill(0);
        S.furn = { start: 0, ore: 0, rainbow: 0, relic: 0 }; S.deep = toJ;
        for (let j = 0; j <= toJ; j++) T.row(j);
        for (let j = fromJ; j <= toJ; j++) T.row(j).forEach(t => { cells++; if (t === 15) gold++; if (t === 4) plain++; });
      }
      return { gold: gold / cells * 100, plain: plain / cells * 100 };
    };
    const line = [], WANT = [0.93, 0.75, 0.60, 0.45, 0.30, 0.15];
    for (const m of ['n', 'h']) for (let z = 1; z <= 6; z++) {
      const r = mush({ mode: m === 'n' ? 'normal' : 'abyss', stageId: m + z + '_1' }, 4, 49);
      ok(Math.abs(r.gold - WANT[z - 1]) < 0.12, m + z + ' 황금 버섯 ' + r.gold.toFixed(2) + '% (목표 ' + WANT[z - 1] + ')');
      ok(r.plain > 1.5, m + z + ' 일반 버섯 ' + r.plain.toFixed(2) + '%');
      line.push(m + z + ' ' + r.gold.toFixed(2) + '/' + r.plain.toFixed(2));
    }
    [[4, 49, 0.93], [50, 99, 0.40], [100, 149, 0.20]].forEach(([a, b, want]) => {
      const g = mush({ mode: 'endless' }, a, b).gold;
      ok(Math.abs(g - want) < 0.12, '무한 ' + a + '~' + b + 'm 황금 버섯 ' + g.toFixed(2) + '% (목표 ' + want + ')');
      line.push('무한' + a + 'm ' + g.toFixed(2));
    });
    eq(mush({ mode: 'endless' }, 150, 320).gold, 0, '무한 150m부터 황금 버섯 없음');
    console.log('  버섯 황금/일반(%): ' + line.join(' · '));
  }

  /* ── 10-5) 심연 기믹 강화 (§4.5 · ×1.5 + 새싹 광산 rock/web) ── */
  {
    function gimmickCounts(mode, zone, seeds, fromJ, toJ) {
      const tot = { 17: 0, 18: 0, 19: 0, 20: 0, 21: 0 };
      for (let s = 0; s < seeds; s++) {
        const sid = (mode === 'abyss' ? 'h' : 'n') + (zone + 1) + '_1';
        freshRun({ mode, stageId: sid });
        S.seed = 2000 + s * 7919; S.grid = new Map(); S.team = []; S.perks = new Array(9).fill(0);
        S.furn = { start: 0, ore: 0, rainbow: 0, relic: 0 }; S.deep = toJ;
        for (let j = 0; j <= toJ; j++) T.row(j);
        const c = countTiles(T.row, fromJ, toJ);
        Object.keys(tot).forEach(t => { tot[t] += c[t]; });
      }
      return tot;
    }
    const SEEDS = 20, FROM = 4, TO = 49;
    const nc = [], ac = [];
    for (let z = 0; z < 6; z++) {
      nc[z] = gimmickCounts('normal', z, SEEDS, FROM, TO);
      ac[z] = gimmickCounts('abyss', z, SEEDS, FROM, TO);
    }
    /* 새싹 광산(zone 0): 탐험 0 → 심연 바위·거미줄 등장 */
    eq([nc[0][17], nc[0][21], nc[0][18]], [0, 0, 0], '탐험 zone0 기믹 0');
    ok(ac[0][17] > 0, '심연 zone0 바위(3%) 등장 — 실제 ' + ac[0][17]);
    ok(ac[0][21] > 0, '심연 zone0 거미줄(10%) 등장 — 실제 ' + ac[0][21]);
    eq([ac[0][18], ac[0][19], ac[0][20]], [0, 0, 0], '심연 zone0 용암·열쇠·상자 없음');
    /* zone 1~5 강화 — 모두 탐험보다 많아야 한다 */
    for (const z of [1, 2, 3, 4, 5]) {
      ok(ac[z][17] > nc[z][17], '심연 zone' + z + ' 바위 증가 (' + nc[z][17] + '→' + ac[z][17] + ')');
    }
    for (const z of [1, 5]) ok(ac[z][21] > nc[z][21], '심연 zone' + z + ' 거미줄 증가 (' + nc[z][21] + '→' + ac[z][21] + ')');
    for (const z of [4, 5]) ok(ac[z][18] > nc[z][18], '심연 zone' + z + ' 흐르는 용암 증가 (' + nc[z][18] + '→' + ac[z][18] + ')');
    for (const z of [0, 1, 4]) eq([ac[z][19], ac[z][20]], [0, 0], '심연 zone' + z + ' 열쇠·상자 없음');
    for (const z of [2, 3, 5]) {
      ok(nc[z][19] > 0 && nc[z][20] > 0, '탐험 zone' + z + ' 열쇠·상자 유지');
      ok(ac[z][19] > 0 && ac[z][20] > 0, '심연 zone' + z + ' 열쇠·상자 유지');
    }
    console.log('  심연 기믹 실측(20시드×46줄): zone0 rock ' + nc[0][17] + '→' + ac[0][17] + ' · web ' + nc[0][21] + '→' + ac[0][21]
      + ' / zone1 rock ' + nc[1][17] + '→' + ac[1][17] + ' · web ' + nc[1][21] + '→' + ac[1][21]
      + ' / zone4 lava ' + nc[4][18] + '→' + ac[4][18] + ' / zone5 rock ' + nc[5][17] + '→' + ac[5][17] + ' · web ' + nc[5][21] + '→' + ac[5][21] + ' · lava ' + nc[5][18] + '→' + ac[5][18]);
  }

  /* ── 10-6) spreadLava: 스테이지 고정 지역(마그마·별빛 은하굴)에서 50m 넘어도 확산 ── */
  {
    function lavaSetup(stageOpts, y) {
      freshRun(stageOpts);
      S.seed = 123456; S.grid = new Map(); S.x = 3; S.y = y; S.deep = y; S.team = []; S.perks = new Array(9).fill(0);
      S.furn = { start: 0, ore: 0, rainbow: 0, relic: 0 }; S.lavaTurn = 1;
      const base = Math.floor(y / 50) * 50;
      for (let j = base; j <= base + 49; j++) S.grid.set(j, new Array(7).fill(0));
      S.grid.get(y)[2] = 18;       /* 같은 줄 옆 칸의 흐르는 용암 (플레이어는 3열) */
      S.grid.get(y)[3] = 6;
    }
    lavaSetup({ mode: 'abyss', stageId: 'h6_1' }, 60);
    ok(T.spreadLava() === true, '심연 h6_1(zone5) 60m 에서 용암 확산 (50m 이후도 zone 고정)');
    lavaSetup({ mode: 'normal', stageId: 'n1_1' }, 60);
    ok(T.spreadLava() === false, '탐험 n1_1(zone0) 60m 에서 용암 확산 없음');
    lavaSetup(null, 60);
    ok(T.spreadLava() === false, 'endless 60m(b=1) 용암 확산 없음 (기존)');
  }

  /* ── 10-7) 별 판정 · 저장 · firstClearDiff 결과 객체 (스테이지 판) ── */
  {
    freshRun({ mode: 'normal', stageId: 'n1_1' });
    S.deep = 200; S.loot = 100; S.rare = 1; S.relic = 0;   /* 400+200+20 = 620 ≥ 140 → 3★ */
    S.over = true;
    const sum = T.finish('test');
    ok(!!sum && S.summary === sum, 'finish 가 정산 결과 객체 반환');
    eq(sum.mode, 'normal', '결과 mode normal');
    eq(sum.stageId, 'n1_1', '결과 stageId n1_1');
    eq(sum.stageNo, '1-1', '결과 stageNo 1-1');
    eq(sum.score, 620, '결과 score 620 (200×2+100×2+1×20)');
    eq(sum.stars, 3, '결과 stars 3');
    eq(sum.revived, false, '결과 revived false');
    eq(sum.prevStars, 0, '결과 prevStars 0');
    eq(sum.firstClearDiff.gainedStars, [1, 2, 3], 'firstClearDiff gained [1,2,3]');
    eq(sum.firstClearDiff.reward, MS.getStage('n1_1').rewardTotal, 'firstClearDiff 보상 = n1_1 rewardTotal');
    eq(sum.firstClearDiff.xpBonus, 31, 'firstClearDiff XP 31');
    ok(sum.stageLocal === true && sum.xpPending === false, '스테이지 판은 서버 무한 랭킹 제출 없음(로컬)');
    ok(sum.xp > 0, '판 XP 계산됨 (620/50=12.4)');
    ok(Math.abs(sum.xp - 12.4) < 0.001, '판 XP 12.4');
    /* 저장: stages · stageLast */
    const m1 = global.ClawTown.game.state.mine;
    eq(m1.stages.n1_1, { stars: 3, best: 620 }, 'state.mine.stages.n1_1 저장');
    eq(m1.stageLast, { mode: 'normal', id: 'n1_1' }, 'state.mine.stageLast 저장');
    eq(m1.tickets.day, MS.kstDay(Date.now()), 'tickets day 오늘로 정규화');
    eq(m1.tickets.count, 5, 'begin 직접 호출(게스트·RPC 없음)은 입장권을 소모하지 않음 — 소모는 startStage·startEndless 에서 (count 5 유지)');
    /* 🎁 P2 로컬 보상 지급 — 같은 settle 틱에 정확히 1회 */
    const n11 = MS.getStage('n1_1');
    eq(m1.stageClaims.n1_1, 3, 'P2 stageClaims.n1_1 = 3 (지급 원장)');
    eq(m1.stageXp, 31, 'P2 stageXp 대기 누계 = 31');
    eq(m1.ore, 100 + n11.rewardTotal.ore, 'P2 원석 = 캔 원석 100 + 최초 보상 ' + n11.rewardTotal.ore);
    eq(global.ClawTown.game.state.coins, n11.rewardTotal.coins, 'P2 코인 최초 보상 ' + n11.rewardTotal.coins);
    eq(global.ClawTown.game.state.workshop.stock.cloth, n11.rewardTotal.cloth, 'P2 원단 최초 보상 ' + n11.rewardTotal.cloth);
    eq(m1.rainbow, 1 + 1 + n11.rewardTotal.rainbow, 'P2 무지개 = 캔 1 + 첫 25m 보너스 1 (+보상 무지개)');
    eq(m1.relic, n11.rewardTotal.relic, 'P2 유물 = 최초 보상');
  }

  /* 같은 월드에서 이어서 재클리어 멱등 · 별 승급 차액 검증 (P2 목표 n1_2 65/130/200) */
  {
    resetWorld();
    T.begin(true, { mode: 'normal', stageId: 'n1_2' });
    S.deep = 40; S.loot = 0; S.rare = 0; S.relic = 0;   /* 80 → 1★ (65~129) */
    S.over = true;
    const a = T.finish('first');
    eq(a.score, 80, 'n1_2 1차 score 80');
    eq(a.stars, 1, 'n1_2 1차: 80점 = 1★');
    eq(a.prevStars, 0, '1차 prevStars 0');
    eq(a.firstClearDiff.gainedStars, [1], '1차 gained [1]');
    eq(a.firstClearDiff.reward, MS.getStage('n1_2').reward['1'], '1차 = 1★ 보상');
    eq(a.firstClearDiff.xpBonus, 6, '1차 XP 6');
    eq(global.ClawTown.game.state.mine.stages.n1_2, { stars: 1, best: 80 }, '1차 저장 stars 1 best 80');

    /* 2차: 3★ (240점 = 120×2) */
    T.refreshBag();
    T.begin(true, { mode: 'normal', stageId: 'n1_2' });
    S.deep = 120; S.loot = 0; S.rare = 0; S.relic = 0;   /* 240 ≥ 200 → 3★ */
    S.over = true;
    const b = T.finish('upgrade');
    eq(b.score, 240, 'n1_2 2차 score 240');
    eq(b.prevStars, 1, '2차 prevStars 1');
    eq(b.stars, 3, '2차 stars 3');
    eq(b.firstClearDiff.gainedStars, [2, 3], '1→3★ gained [2,3] — 1★ 재지급 없음');
    eq(b.firstClearDiff.reward, {
      coins: MS.getStage('n1_2').reward['2'].coins + MS.getStage('n1_2').reward['3'].coins,
      ore: MS.getStage('n1_2').reward['2'].ore + MS.getStage('n1_2').reward['3'].ore,
      cloth: MS.getStage('n1_2').reward['2'].cloth + MS.getStage('n1_2').reward['3'].cloth,
      relic: 0, rainbow: 0
    }, '1→3★ 는 2·3★ 차액만');
    eq(b.firstClearDiff.xpBonus, 25, '1→3★ XP 25');
    eq(global.ClawTown.game.state.mine.stages.n1_2, { stars: 3, best: 240 }, '2차 저장 stars 3 best 240');
    /* 지급 누계: 1★ + 2★ + 3★ = rewardTotal · XP 6+10+15 = 31 (차액 합 = 전체, 중복 0) */
    eq(global.ClawTown.game.state.mine.stageClaims.n1_2, 3, 'P2 stageClaims 3');
    eq(global.ClawTown.game.state.mine.stageXp, 31, 'P2 stageXp 6+25 = 31 (분할 지급 합)');
    eq(global.ClawTown.game.state.coins, MS.getStage('n1_2').rewardTotal.coins, 'P2 코인 누계 = rewardTotal');
    eq(global.ClawTown.game.state.mine.ore, MS.getStage('n1_2').rewardTotal.ore, 'P2 원석 누계 = rewardTotal.ore');
    eq(global.ClawTown.game.state.workshop.stock.cloth, MS.getStage('n1_2').rewardTotal.cloth, 'P2 원단 누계 = rewardTotal.cloth');

    /* 3차: 같은 3★ 재클리어 → 0 지급 (멱등) */
    const coinsBefore3 = global.ClawTown.game.state.coins, oreBefore3 = global.ClawTown.game.state.mine.ore;
    const clothBefore3 = global.ClawTown.game.state.workshop.stock.cloth, xpBefore3 = global.ClawTown.game.state.mine.stageXp;
    T.refreshBag();
    T.begin(true, { mode: 'normal', stageId: 'n1_2' });
    S.deep = 120; S.loot = 0; S.rare = 0; S.relic = 0;
    S.over = true;
    const c = T.finish('again');
    eq(c.prevStars, 3, '3차 prevStars 3');
    eq(c.stars, 3, '3차 stars 3');
    eq(c.firstClearDiff.isZero, true, '재클리어 차액 0 (멱등)');
    eq(c.firstClearDiff.reward, { coins: 0, ore: 0, cloth: 0, relic: 0, rainbow: 0 }, '재클리어 보상 0');
    eq(c.firstClearDiff.xpBonus, 0, '재클리어 XP 0');
    eq([global.ClawTown.game.state.coins, global.ClawTown.game.state.mine.ore, global.ClawTown.game.state.workshop.stock.cloth, global.ClawTown.game.state.mine.stageXp],
      [coinsBefore3, oreBefore3, clothBefore3, xpBefore3], '재클리어 지급 0 (코인·원석·원단·XP 변동 없음)');

    /* 4차: 낮은 점수(2★)로 재도전 → 기록은 3★ 유지 · 차액 0 */
    T.refreshBag();
    T.begin(true, { mode: 'normal', stageId: 'n1_2' });
    S.deep = 60; S.loot = 0; S.rare = 0; S.relic = 0;   /* 120 → 2★ (85~129 · 리밸런싱 n1_2 45/85/130) */
    S.over = true;
    const d = T.finish('lower');
    eq(d.stars, 2, '4차 이번 판 별은 2★');
    eq(d.firstClearDiff.isZero, true, '3★ 보유 중 2★ → 차액 0');
    eq(global.ClawTown.game.state.mine.stages.n1_2.stars, 3, '저장 별은 최고 3★ 유지');
    eq(global.ClawTown.game.state.mine.stages.n1_2.best, 240, '저장 best 240 유지');
    eq(global.ClawTown.game.state.mine.stageClaims.n1_2, 3, 'stageClaims 3 유지');
  }

  /* 부활 판: 점수대로 3★ · 이미 받은 별은 빼고 차액만 */
  {
    resetWorld();
    T.begin(true, { mode: 'abyss', stageId: 'h1_1' });
    S.revived = true;
    S.deep = 500; S.loot = 100; S.rare = 0; S.relic = 0;  /* 1200점 ≥ h1_1 3★ 920 */
    S.over = true;
    const r = T.finish('revived');
    eq(r.revived, true, 'revived 결과 true');
    eq(r.score, 1200, '부활 판 점수는 그대로 1200 (500×2+100×2)');
    eq(r.stars, 3, '부활 판도 3★');
    eq(r.firstClearDiff.gainedStars, [1, 2, 3], '부활 판 차액 = 1~3★');
    eq(r.firstClearDiff.reward.rainbow, 0, '부활 h1_1 차액 rainbow 0 (비보스)');
    eq(r.firstClearDiff.xpBonus, 50, '부활 심연 3★ XP 50');
    eq(global.ClawTown.game.state.mine.stages.h1_1, { stars: 3, best: 1200 }, '부활 기록 저장');
    eq(global.ClawTown.game.state.mine.stageLast, { mode: 'abyss', id: 'h1_1' }, 'stageLast 심연 저장');
  }

  /* 심연 보스 h1_5 3★ → 무지개 1 (엔드투엔드) · P2 로컬 지급 */
  {
    resetWorld();
    T.begin(true, { mode: 'abyss', stageId: 'h1_5' });
    S.deep = 500; S.loot = 100; S.rare = 10; S.relic = 0;   /* 1000+200+200=1400 ≥ 960 */
    S.over = true;
    const r = T.finish('boss');
    eq(r.stars, 3, 'h1_5 3★');
    eq(r.firstClearDiff.reward.rainbow, 1, '심연 보스 3★ 차액 무지개 1');
    eq(r.firstClearDiff.xpBonus, 50, '심연 3★ XP 50');
    const h15 = MS.getStage('h1_5');
    const mm = global.ClawTown.game.state.mine;
    eq(mm.stageClaims.h1_5, 3, 'P2 심연 보스 stageClaims 3');
    eq(mm.stageXp, 50, 'P2 심연 보스 stageXp 50');
    eq(mm.rainbow, 10 + 1 + 1, 'P2 무지개 = 캔 10 + 첫 25m 보너스 1 + 보스 3★ 보상 1');
    eq(mm.ore, 100 + h15.rewardTotal.ore, 'P2 심연 보스 원석 = 캔 100 + 보상');
    eq(mm.relic, h15.rewardTotal.relic, 'P2 심연 보스 유물 = 보상 ' + h15.rewardTotal.relic);
    eq(global.ClawTown.game.state.coins, h15.rewardTotal.coins, 'P2 심연 보스 코인 = 보상');
    eq(global.ClawTown.game.state.workshop.stock.cloth, h15.rewardTotal.cloth, 'P2 심연 보스 원단 = 보상');
  }

  /* 심연 비보스 h1_1 3★ → 무지개 보상 0 (승인 규칙 · 로컬 지급에서도 0) */
  {
    resetWorld();
    T.begin(true, { mode: 'abyss', stageId: 'h1_1' });
    S.deep = 500; S.loot = 100; S.rare = 0; S.relic = 0;   /* 1200 ≥ 920 → 3★ */
    S.over = true;
    const r = T.finish('nonboss');
    eq(r.stars, 3, 'h1_1 3★');
    eq(r.firstClearDiff.reward.rainbow, 0, '심연 비보스 3★ 무지개 0');
    eq(global.ClawTown.game.state.mine.rainbow, 1, '비보스 h1_1 무지개 = 첫 25m 보너스 1뿐');
    eq(global.ClawTown.game.state.mine.stageXp, 50, '심연 비보스 3★ XP 50');
  }

  /* ── 10-9) P2: claimStageReward 단위 — 차액 계산·지급 멱등 · 무지개 보스 규칙 ── */
  {
    const z = () => ({ stock: [0, 0, 0, 0, 0, 0], relic: 0 });
    let bag1 = z();
    const d01 = T.claimStageReward(MS.getStage('n1_1'), 0, 1, bag1);
    eq(d01.gainedStars, [1], 'claim n1_1 0→1 gained [1]');
    eq([bag1.stock[2], bag1.stock[3], bag1.stock[4], bag1.stock[5], bag1.relic], [1, 2, 0, 54, 0], 'claim n1_1 0→1 원단1 원석2 무지개0 코인54 유물0');
    eq(bag1.stock[0] + bag1.stock[1], 0, 'claim 은 솜·실은 건드리지 않는다');
    let bag2 = z();
    T.claimStageReward(MS.getStage('n1_1'), 1, 3, bag2);
    eq([bag2.stock[2], bag2.stock[3], bag2.stock[5]], [1, 3, 90], 'claim n1_1 1→3 = 2·3★ 차액 (원단1 원석3 코인90)');
    let bag3 = z();
    const z0 = T.claimStageReward(MS.getStage('n1_1'), 3, 3, bag3);
    eq(z0.isZero, true, 'claim 3→3 차액 0');
    eq([bag3.stock[2], bag3.stock[3], bag3.stock[5], bag3.relic], [0, 0, 0, 0], 'claim 3→3 지급 0');
    let bag4 = z();
    T.claimStageReward(MS.getStage('h1_5'), 0, 3, bag4);
    eq(bag4.stock[4], 1, 'claim h1_5 3★ 무지개 1 (보스)');
    eq(bag4.relic, MS.getStage('h1_5').rewardTotal.relic, 'claim h1_5 3★ 유물 = rewardTotal.relic');
    let bag5 = z();
    T.claimStageReward(MS.getStage('h1_1'), 0, 3, bag5);
    eq(bag5.stock[4], 0, 'claim h1_1 3★ 무지개 0 (비보스)');
    let bag6 = z();
    T.claimStageReward(MS.getStage('h6_5'), 0, 3, bag6);
    eq([bag6.stock[4], bag6.stock[5], bag6.stock[3], bag6.stock[2], bag6.relic],
      [1, MS.getStage('h6_5').rewardTotal.coins, MS.getStage('h6_5').rewardTotal.ore, MS.getStage('h6_5').rewardTotal.cloth, MS.getStage('h6_5').rewardTotal.relic],
      'claim h6_5 0→3 = rewardTotal 전체 (무지개 1 포함)');
  }

  /* ── 10-10) P2: HUD 점수·별·다음 별까지 · 정산 버튼 강조 (1★ / 3★) ── */
  {
    freshRun({ mode: 'normal', stageId: 'n1_1' });   /* 리밸런싱 [35, 65, 100] */
    S.deep = 10; S.loot = 0; S.rare = 0; S.relic = 0;
    let info = T.stageHudInfo();
    eq([info.score, info.stars, info.next, info.need], [20, 0, 35, 15], 'HUD 0★: 점수 20 · 다음 별 35까지 15');
    eq(T.stageSettleEmphasis(), null, '0★ — 정산 버튼 강조 없음');
    S.deep = 30;   /* 60 → 1★ */
    info = T.stageHudInfo();
    eq([info.score, info.stars, info.next, info.need], [60, 1, 65, 5], 'HUD 1★: 점수 60 · 다음 별 65까지 5');
    eq(T.stageSettleEmphasis(), { text: '1★ 달성 · 정산', cls: 'star1' }, '1★ — 은은한 강조 라벨');
    S.deep = 45;   /* 90 → 2★ */
    info = T.stageHudInfo();
    eq([info.stars, info.next, info.need], [2, 100, 10], 'HUD 2★: 다음 별 100까지 10');
    eq(T.stageSettleEmphasis(), { text: '1★ 달성 · 정산', cls: 'star1' }, '2★ 도 1★ 강조 유지');
    S.deep = 70;   /* 140 → 3★ */
    info = T.stageHudInfo();
    eq([info.score, info.stars, info.next, info.need], [140, 3, null, 0], 'HUD 3★: 다음 별 없음');
    eq(T.stageSettleEmphasis(), { text: '클리어 정산', cls: 'star3' }, '3★ — 뚜렷한 강조 라벨');
    /* 부활 판 — HUD·라벨도 점수대로 */
    S.revived = true; S.deep = 200;
    eq(T.stageHudInfo().stars, 3, '부활 판 HUD 별 3★');
    eq(T.stageSettleEmphasis().cls, 'star3', '부활 판도 3★ 강조');
    /* 무한 모드는 HUD 없음 */
    freshRun(null);
    eq(T.stageHudInfo(), null, '무한 모드 stageHudInfo null');
    eq(T.stageSettleEmphasis(), null, '무한 모드 정산 강조 없음');
  }

  /* ── 10-11) P2-fix: 구불구불 스테이지 맵 허브 — 6지역 원화 · 노드 30개 · 실측 좌표 · 잠금 · 도전 팝업 · 시작 ── */
  {
    resetWorld();
    T.refreshBag();
    T.U.hubTab = null; T.U.hubZones = null; T.U.view = null;
    T.showHub();
    eq(T.U.view, 'hub', '허브 진입 view=hub');
    eq(T.U.hubTab, 'normal', '초기 탭 = 탐험');
    eq(T.U.continueTarget.stageId, 'n1_1', '초기 바로 이어하기 = n1_1');
    eq(getEl('mnHub').dataset.mode, 'normal', '허브 data-mode=normal');
    let body = getEl('mnHubBody').innerHTML;
    ok(body.includes('assets/mine/map_0.webp') && body.includes('assets/mine/map_5.webp'), '지역 원화 map_0..5.webp 6장');
    eq((body.match(/class="mn-zone-map"/g) || []).length, 6, '지역 맵 6개 섹션');
    eq((body.match(/data-mnstage="/g) || []).length, 30, '탐험 탭 스테이지 노드 30개');
    ok(body.includes('data-mnstage="n1_1"') && body.includes('data-mnstage="n6_5"'), '탐험 노드 n1_1 ~ n6_5');
    ok(body.includes('loading="eager"') && body.includes('loading="lazy"'), '첫 화면 지역 eager · 나머지 lazy');
    ok(body.includes('decoding="async"'), '이미지 decoding=async');
    ok(/class="mn-node open cur"[^>]*data-mnstage="n1_1"/.test(body), 'n1_1 = 현재 도전 노드(cur · open)');
    ok(/class="mn-node locked[^"]*"[^>]*data-mnstage="n1_2"[^>]*aria-disabled="true"/.test(body), 'n1_2 잠김 노드(aria-disabled)');
    ok(/class="mn-node locked boss"[^>]*data-mnstage="n1_5"/.test(body), 'n1_5 보스 노드 (잠김)');
    eq((body.match(/mn-node-crown/g) || []).length, 6, '보스 왕관 6개 (지역마다 1)');
    eq((body.match(/mn-node-ptr/g) || []).length, 1, '현재 노드 ▼ 포인터 1개');
    ok(body.includes('style="left:47%;top:10%"'), 'n1_1 실측 좌표 (47%,10%)');
    ok(body.includes('style="left:50%;top:86%"'), 'h2_5/6-5 계열 실측 좌표 존재(6-5 = 50%,86%)');
    ok(body.includes('★ 0/15'), '지역 리본에 별 합계 ★ N/15');
    ok(body.includes('data-mnzone="0"') && body.includes('data-mnzone="5"'), '지역 섹션 data-mnzone 0..5');
    ok(!body.includes('data-mnstage="h1_1"'), '탐험 탭엔 심연 노드 없음');
    /* 좌표 실측 표 — 6지역 × 5판 = 30개 · 모두 맵 안(가장자리 제외) */
    eq(T.MAP_NODE_POS.length, 6, 'MAP_NODE_POS 6지역');
    ok(T.MAP_NODE_POS.every(z => z.length === 5), '지역마다 노드 5개');
    ok(T.MAP_NODE_POS.every(z => z.every(p => p[0] >= 10 && p[0] <= 90 && p[1] >= 10 && p[1] <= 90)), '좌표가 맵 안(10~90%)');
    ok(T.MAP_NODE_POS.every(z => z.every((p, i) => i === 0 || p[1] > z[i - 1][1])), '노드는 위→아래 순서 (y 증가)');
    eq(T.MAP_NODE_POS[0][0], [47, 10], '1-1 좌표 (47,10)');
    eq(T.MAP_NODE_POS[5][4], [50, 86], '6-5 좌표 (50,86)');

    /* 노드 탭 → 작은 스테이지 도전 팝업 (#mnStagePop) */
    ok(T.openStagePop('n1_1') === true, 'openStagePop(n1_1)');
    eq(getEl('mnStagePop').hidden, false, '팝업 열림');
    let pop = getEl('mnStagePop').innerHTML;
    ok(pop.includes('mn-spop-sheet') && pop.includes('mn-spop-veil') && pop.includes('data-spop-close'), '팝업 시트·바깥 터치 닫기');
    ok(pop.includes('mn-spop-x') && pop.includes('mn-spop-no'), '팝업 X · 스테이지 번호');
    ok(pop.includes('1-1') && pop.includes('새싹 광산'), '팝업에 번호 1-1 · 지역 새싹 광산');
    ok(pop.includes('⚡ 16'), '팝업 시작 에너지 ⚡16 (Region1Ease)');
    ok(pop.includes('<b>1★</b>35') && pop.includes('<b>2★</b>65') && pop.includes('<b>3★</b>100'), '팝업 목표 1★ 35 / 2★ 65 / 3★ 100 (리밸런싱)');
    ok(pop.includes('아직 도전 전'), '팝업 내 최고 미기록');
    ok(pop.includes('최초 클리어 보상'), '팝업 최초 클리어 보상 미리보기');
    ok(pop.includes('data-spop-go="n1_1"') && !/data-spop-go="n1_1"[^>]*disabled/.test(pop), '해금 스테이지 도전 버튼 활성');
    ok(!pop.includes('이전 스테이지를 먼저 클리어해 주세요'), '해금 스테이지엔 잠금 안내 없음');
    T.closeStagePop();
    eq(getEl('mnStagePop').hidden, true, '팝업 닫힘');
    ok(getEl('mnStagePop').innerHTML === '', '팝업 닫으면 비움');

    /* 잠긴 노드 팝업 — 안내 + 비활성 도전 버튼 */
    T.openStagePop('n1_2');
    pop = getEl('mnStagePop').innerHTML;
    ok(pop.includes('이전 스테이지를 먼저 클리어해 주세요'), '잠긴 팝업 안내 문구');
    ok(/data-spop-go="n1_2"[^>]*disabled/.test(pop), '잠긴 팝업 도전 버튼 disabled');
    ok(pop.includes('<b>3★</b>130'), '잠긴 팝업도 목표 점수 표시 (n1_2 3★ 130)');
    T.closeStagePop();

    /* 클리어 기록이 있으면 팝업에 별·최고 점수·수령한 보상 표시 */
    resetWorld();
    gameApi.state.mine = { stages: { n1_1: { stars: 2, best: 220 } }, stageClaims: { n1_1: 2 } };
    T.refreshBag();
    T.openStagePop('n1_1');
    pop = getEl('mnStagePop').innerHTML;
    ok(pop.includes('내 최고 220점'), '팝업 내 최고 220점');
    eq((pop.match(/mn-spop-stars/i) && pop.match(/class="on">★<\/i>/g) || []).length, 2, '팝업 별 2개 채움');
    eq((pop.match(/class="claimed"/g) || []).length, 2, '이미 받은 별 보상 2개 흐리게(claimed)');
    T.closeStagePop();
    resetWorld();

    /* 첫 판 도전 → 스테이지 시작(자동 편성 원탭) */
    T.showHub();
    eq(T.startStage('n1_1'), true, 'startStage(n1_1) 성공');
    eq([T.U.view, S.mode, S.stageId, S.energy, S.over], ['board', 'normal', 'n1_1', 16, false], 'startStage → 보드·스테이지 시작 (에너지 16 · Region1Ease)');
    eq(T.U.party.length, 3, '자동 편성 3마리');
    eq(getEl('mnHub').hidden, true, '보드 전환 시 허브 숨김');
    /* 잠긴 스테이지는 시작 불가 */
    T.showHub();
    eq(T.startStage('n1_2'), false, '잠긴 n1_2 startStage 거부');
    eq(T.U.view, 'hub', '거부 시 허브 유지');

    /* 심연·무한 탭 잠금 (탐험 30/30 전) */
    eq(MS.isAbyssAndEndlessUnlocked({}), false, '초기 심연·무한 잠김');
    T.selectHubTab('abyss');
    eq(T.U.hubTab, 'abyss', '잠긴 심연 탭 선택 가능(잠금 안내 표시)');
    eq(getEl('mnHubLock').hidden, false, '잠금 안내 칩 표시');
    eq(getEl('mnHubLockTxt').textContent, '탐험 30판 클리어 시 해금 · 0/30', '잠금 안내 문구 0/30');
    eq(getEl('mnTabAbyssLock').hidden, false, '심연 탭 자물쇠 표시');
    eq(getEl('mnTabEndlessLock').hidden, false, '무한 탭 자물쇠 표시');
    eq(getEl('mnHubLockedBox').hidden, false, '잠긴 심연 중앙 안내 박스');
    ok(getEl('mnHubLockedBox').innerHTML.includes('심연') && getEl('mnHubLockedBox').innerHTML.includes('0/30'), '잠긴 심연 안내 박스 내용');
    eq(getEl('mnHub').dataset.mode, 'abyss', '심연 탭 허브 data-mode=abyss (다크 플럼 필터)');
    body = getEl('mnHubBody').innerHTML;
    eq((body.match(/data-mnstage="/g) || []).length, 30, '심연 탭 노드 30개');
    ok((body.match(/class="mn-node locked/g) || []).length === 30, '잠긴 심연 탭 = 노드 30개 전부 잠김');
    ok(body.includes('data-mnstage="h1_1"') && !body.includes('data-mnstage="n1_1"'), '심연 탭엔 심연 노드만');
    T.selectHubTab('endless');
    eq(T.U.hubTab, 'endless', '잠긴 무한 탭은 허브 안 잠금 화면');
    eq(T.U.view, 'hub', '잠긴 무한 탭은 보드로 넘어가지 않음');
    ok(getEl('mnHubLockedBox').innerHTML.includes('무한 탐험'), '잠긴 무한 안내 박스');
    ok(getEl('mnHubBody').innerHTML === '', '잠긴 무한 탭은 맵을 그리지 않음');
    eq(getEl('mnHub').dataset.mode, 'endless', '무한 탭 허브 data-mode=endless');

    /* 진행 데이터: 탐험 10판 클리어 → 3-1까지 잠금 해제, 남은 N/30 */
    resetWorld();
    const prog10 = {};
    for (let i = 1; i <= 5; i++) prog10['n1_' + i] = { stars: 2, best: 300 };
    for (let i = 1; i <= 5; i++) prog10['n2_' + i] = { stars: 1, best: 100 };
    gameApi.state.mine = { stages: prog10, stageLast: { mode: 'normal', id: 'n2_5' } };
    T.refreshBag();
    T.U.hubTab = null; T.U.hubZones = null;
    T.showHub();
    eq(T.U.continueTarget.stageId, 'n3_1', '2-5 클리어 후 바로 이어하기 = 다음 미클리어 n3_1');
    eq(T.U.hubTab, 'normal', '진행 중 탭 normal');
    body = getEl('mnHubBody').innerHTML;
    ok(/class="mn-node open cur"[^>]*data-mnstage="n3_1"/.test(body), 'n3_1 = 현재 도전 노드(해금)');
    ok(/class="mn-node locked[^"]*"[^>]*data-mnstage="n3_2"/.test(body), 'n3_2 = 잠김 노드');
    ok(/class="mn-node cleared"[^>]*data-mnstage="n1_1"/.test(body), 'n1_1 = 클리어(2★) 노드');
    ok(/class="mn-node cleared[^"]*"[^>]*data-mnstage="n2_1"/.test(body), 'n2_1 = 클리어(1★) 노드');
    ok(body.includes('★ 10/15') && body.includes('★ 5/15') && body.includes('★ 0/15'), '지역 리본 별 합계 10/15 · 5/15 · 0/15');
    ok((body.match(/<i class="on">★<\/i>/g) || []).length === 5 * 2 + 5, '채워진 별 = 클리어 별 합계 15');
    T.selectHubTab('abyss');
    eq(getEl('mnHubLockTxt').textContent, '탐험 30판 클리어 시 해금 · 10/30', '잠금 안내 10/30');
    T.selectHubTab('normal');
    eq(T.U.hubTab, 'normal', '탐험 탭으로 돌아오기');
    eq(getEl('mnHubLock').hidden, true, '탐험 탭에서는 잠금 안내 숨김');
    eq(getEl('mnHubLockedBox').hidden, true, '탐험 탭에서는 잠금 박스 숨김');
    eq(T.startStage('n3_1'), true, '해금된 n3_1 도전 성공');
    eq([S.stageId, S.energy, S.stageZone], ['n3_1', 16, 2], 'n3_1 시작 에너지 16 · zone 2');

    /* 탐험 30/30 → 심연·무한 해금 + 탭 자물쇠 사라짐 + 바로 이어하기 = 심연 h1_1 */
    resetWorld();
    const allN = {};
    MS.listByMode('normal').forEach(s => { allN[s.id] = { stars: 1, best: 100 }; });
    gameApi.state.mine = { stages: allN, stageLast: { mode: 'normal', id: 'n6_5' } };
    T.refreshBag();
    T.U.hubTab = null; T.U.hubZones = null;
    T.showHub();
    eq([T.U.hubTab, T.U.continueTarget.mode, T.U.continueTarget.stageId], ['abyss', 'abyss', 'h1_1'], '30/30 → 기본 탭 심연 · 이어하기 h1_1');
    eq(getEl('mnTabAbyssLock').hidden, true, '해금 후 심연 자물쇠 숨김');
    eq(getEl('mnTabEndlessLock').hidden, true, '해금 후 무한 자물쇠 숨김');
    eq(getEl('mnHubLock').hidden, true, '해금 후 잠금 안내 숨김');
    eq(getEl('mnHubLockedBox').hidden, true, '해금 후 잠금 박스 숨김');
    eq(getEl('screen-mine').dataset.mode, 'abyss', '심연 탭 data-mode=abyss');
    eq(getEl('mnHub').dataset.mode, 'abyss', '심연 탭 허브 data-mode=abyss');
    body = getEl('mnHubBody').innerHTML;
    ok(/class="mn-node open cur"[^>]*data-mnstage="h1_1"/.test(body) && /class="mn-node locked[^"]*"[^>]*data-mnstage="h6_5"/.test(body), '심연 탭 노드 (h1_1 해금 · h6_5 잠김)');
    eq((body.match(/data-mnstage="/g) || []).length, 30, '심연 탭 노드 30개');
    ok(body.includes('data-mnstage="h2_5"') && body.includes('data-mnstage="h6_5"'), '심연 2-5 ~ 6-5 노드');
    T.openStagePop('h2_5');
    pop = getEl('mnStagePop').innerHTML;
    ok(pop.includes('반딧불 동굴') && pop.includes('<b>3★</b>420'), '심연 2-5 팝업 — 리밸런싱 목표 3★ 420');
    ok(pop.includes('🌈 1'), '심연 보스 3★ 무지개 1 미리보기');
    T.closeStagePop();
    /* 심연 보스 3★ 목표(리밸런싱 420)가 별 판정에도 반영 */
    eq(MS.starsForScore(MS.getStage('h2_5'), 419, {}), 2, 'h2_5 419점 = 2★');
    eq(MS.starsForScore(MS.getStage('h2_5'), 420, {}), 3, 'h2_5 420점 = 3★ (리밸런싱 반영)');
    eq(T.startStage('h1_1'), true, '심연 h1_1 도전 성공');
    eq([S.mode, S.stageId, S.energy, S.stageZone], ['abyss', 'h1_1', 14, 0], '심연 h1_1 시작 에너지 14 (리밸런싱)');

    /* 무한 탭(해금 후) → 기존 무한 진입 화면(편성 패널) 그대로 */
    T.showHub();
    T.selectHubTab('endless');
    eq([T.U.view, S.mode, S.stageDef], ['board', 'endless', null], '무한 탭 → 보드·endless');
    eq(getEl('mnPanel').open, true, '무한 탭 → 기존 탐험대 편성 패널');
    eq([S.over, S.energy], [true, 30], '무한 준비 화면: over true · 에너지 30');
    eq(getEl('mnHub').hidden, true, '무한 탭에서 허브 숨김');
    eq(getEl('mnFrame').hidden, false, '무한 탭에서 기존 프레임 표시');
    /* 이어하기가 무한인 경우(전부 클리어 + last endless) */
    resetWorld();
    const allN2 = {};
    MS.listByMode('normal').forEach(s => { allN2[s.id] = { stars: 3, best: 300 }; });
    const allA = {};
    MS.listByMode('abyss').forEach(s => { allA[s.id] = { stars: 2, best: 900 }; });
    gameApi.state.mine = { stages: Object.assign({}, allN2, allA), stageLast: { mode: 'endless' } };
    T.refreshBag();
    T.U.hubTab = null; T.U.hubZones = null;
    T.showHub();
    eq([T.U.continueTarget.mode, T.U.continueTarget.reason], ['endless', 'endless'], '전부 클리어 + last endless → 이어하기 무한');
    eq(getEl('mnHubContinueRegion').textContent, '무한 탐험', '이어하기 무한 라벨');
    /* 30/30 클리어 + 심연 1-1 해금 상태에서 바로 이어하기 CTA 메타 문구 */
    resetWorld();
    gameApi.state.mine = { stages: allN, stageLast: { mode: 'normal', id: 'n6_5' } };
    T.refreshBag();
    T.U.hubTab = null; T.U.hubZones = null;
    T.showHub();
    eq(getEl('mnHubContinueRegion').textContent, '새싹 광산', '이어하기 지역 = 새싹 광산 (심연 h1_1)');
    eq(getEl('mnHubContinueNo').textContent, '1-1', '이어하기 번호 = 1-1');
    ok(getEl('mnHubContinueMeta').textContent.indexOf('목표 100점') >= 0, '이어하기 메타 = ★ N/3 · 목표 100점 (리밸런싱 h1_1 1★)');
  }

  /* ── 10-12) P2-fix: 인게임 스테이지 HUD — 무한모드 문구(쉼터·지하 N지역·최고 N m) 잔여 0 ── */
  {
    freshRun({ mode: 'normal', stageId: 'n1_1' });   /* 리밸런싱 [35, 65, 100] · energy 12 */
    eq(getEl('mnZoneSub').textContent, '탐험 1-1', '스테이지 HUD 상단 왼쪽 = 탐험 1-1');
    eq(getEl('mnBest').textContent, '목표 35점', '스테이지 HUD 기록 없음 → 목표 35점 (리밸런싱)');
    eq(getEl('mnNext').textContent, '1-1 · 쉼터 없음 · 3★ 목표 100점', '스테이지 HUD 하단 = 1-1 · 쉼터 없음 · 3★ 목표 100점 (리밸런싱)');
    ok(!getEl('mnNext').textContent.includes('쉼터 50m') && !getEl('mnZoneSub').textContent.includes('지하'), '스테이지 판에 무한모드 문구 없음');
    eq(getEl('mnZone').textContent, '새싹 광산', '지역 이름 유지');
    /* 최고 기록이 있으면 최고 N점 */
    resetWorld();
    gameApi.state.mine = { stages: { n1_1: { stars: 2, best: 220 } } };
    T.refreshBag();
    T.begin(true, { mode: 'normal', stageId: 'n1_1' });
    eq(getEl('mnBest').textContent, '최고 220점', '스테이지 HUD 최고 기록 = 최고 220점');
    /* 심연 판 */
    freshRun({ mode: 'abyss', stageId: 'h2_5' });   /* 리밸런싱 [180, 300, 420] · energy 20 */
    eq(getEl('mnZoneSub').textContent, '심연 2-5', '심연 HUD 상단 왼쪽 = 심연 2-5');
    eq(getEl('mnBest').textContent, '목표 180점', '심연 HUD 목표 180점 (리밸런싱)');
    eq(getEl('mnNext').textContent, '2-5 · 쉼터 없음 · 3★ 목표 420점', '심연 HUD 하단 3★ 목표 420점 (리밸런싱)');
    /* 무한 모드 HUD 는 기존 그대로 */
    freshRun(null);
    eq(getEl('mnZoneSub').textContent, '지하 1지역 · 0~49m', '무한 모드 HUD 지하 1지역 문구 유지');
    eq(getEl('mnNext').textContent, '쉼터 50m · 다음 지역 50m', '무한 모드 HUD 쉼터 문구 유지');
    S.record = 0; T.paintChrome();
    eq(getEl('mnBest').textContent, '최고 0 m', '무한 모드 HUD 최고 0 m 유지');
    S.record = 137; T.paintChrome();
    eq(getEl('mnBest').textContent, '최고 137 m', '무한 모드 HUD 최고 N m 유지');
    S.record = 0; T.paintChrome();
  }

  /* 무한모드 finish 결과 객체에도 mode/endless 기본값 (기존 UI 호환) */
  {
    resetWorld();
    T.begin(true);
    S.deep = 120; S.loot = 20; S.rare = 1; S.relic = 0;
    S.record = Math.max(S.record || 0, S.deep);   /* 실제 move 가 하는 깊이 기록 갱신을 흉내 */
    S.over = true;
    const r = T.finish('endless');
    eq([r.mode, r.stageId, r.stars, r.revived, r.firstClearDiff], ['endless', null, 0, false, null], 'endless 결과: mode endless · 스테이지 정보 null/0');
    ok(r.score === 120 * 2 + 20 * 2 + 1 * 20 && r.score === 300, 'endless 점수 공식 유지 300');
    eq(global.ClawTown.game.state.mine.stages, {}, 'endless 판은 stages 에 기록하지 않음');
    eq(global.ClawTown.game.state.mine.best, 120, 'endless 기존 best 기록 유지');
  }

  /* ── 10-8) 체크포인트 저장/복원 — 스테이지 모드 유지 (예전 세이브는 endless 폴백) ── */
  {
    resetWorld();
    T.begin(true, { mode: 'abyss', stageId: 'h3_2' });
    const runId = S.currentRun, energy = S.energy;
    eq([S.mode, S.stageId, S.stageZone, energy], ['abyss', 'h3_2', 2, 19], 'h3_2 시작 (에너지 19 · 리밸런싱)');
    /* 저장된 체크포인트를 읽어 복원 */
    S.mode = 'endless'; S.stageId = null; S.stageZone = null; S.stageDef = null; S.currentRun = '';
    T.refreshBag();
    ok(T.restore() === true, '체크포인트 restore 성공');
    eq([S.currentRun, S.mode, S.stageId, S.stageZone, S.energy], [runId, 'abyss', 'h3_2', 2, energy], 'restore 후 스테이지 모드·지역·에너지 복원');
    eq(S.stageDef, MS.getStage('h3_2'), 'restore 후 stageDef 복원');
    /* 예전 세이브(mode/stageId 없음) → endless 폴백 */
    const sk = Object.keys(store).find(k => k.indexOf('claw.mine.run.') === 0);
    ok(!!sk, 'run 체크포인트 키 존재');
    const saved = JSON.parse(store[sk]);
    delete saved.mode; delete saved.stageId; delete saved.revived;
    store[sk] = JSON.stringify(saved);
    S.currentRun = ''; S.stageDef = null; S.mode = 'endless'; S.stageId = null; S.stageZone = null;
    T.refreshBag();
    ok(T.restore() === true, '예전 체크포인트 restore 성공');
    eq([S.mode, S.stageId, S.stageZone], ['endless', null, null], '예전 세이브 → endless 폴백');
  }
}

console.log('PASS test-mine-stages · ' + n + ' checks');
