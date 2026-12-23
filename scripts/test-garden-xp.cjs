/* 🌱 정원 수확 XP — 계산 · 표시 · 서버 청구 래퍼 검증
   실행: node scripts/test-garden-xp.cjs
   · 수치 정본: js/level-data.js GARDEN_HARVEST_XP / supabase/migrations/2026-12-23_garden_harvest_xp.sql */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const L = require('../js/level-data.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

/* 1) 확정 수치: 일반 0.1 · 중급 0.33 · 고급 1.25 · 희귀 4 */
ok(L.GARDEN_HARVEST_XP[1] === 0.1, '일반 0.1');
ok(L.GARDEN_HARVEST_XP[2] === 0.33, '중급 0.33');
ok(L.GARDEN_HARVEST_XP[3] === 1.25, '고급 1.25');
ok(L.GARDEN_HARVEST_XP[4] === 4, '희귀 4');
ok(L.gardenHarvestXp(1) === 0.1 && L.gardenHarvestXp(2) === 0.33 &&
   L.gardenHarvestXp(3) === 1.25 && L.gardenHarvestXp(4) === 4, 'seedId 별 조회');
ok(L.gardenHarvestXp(0) === 0 && L.gardenHarvestXp(5) === 0 && L.gardenHarvestXp('x') === 0, '잘못된 seed 0');
/* 시간당 기대치 (9칸 · 기본 성장 시간 기준) */
const perHour = { 1: 0.1 * 9 * 60, 2: 0.33 * 9 * 20, 3: 1.25 * 9 * 6, 4: 4 * 9 * 2 };
ok(Math.round(perHour[1] * 10) / 10 === 54, '일반 9칸 54.0 XP/h');
ok(Math.round(perHour[2] * 10) / 10 === 59.4, '중급 9칸 59.4 XP/h');
ok(Math.round(perHour[3] * 10) / 10 === 67.5, '고급 9칸 67.5 XP/h');
ok(Math.round(perHour[4] * 10) / 10 === 72, '희귀 9칸 72.0 XP/h');

/* 2) 표시 포맷 — 끝자리 0 제거 */
ok(L.fmtXp(0.1) === '0.1', '+0.1 XP');
ok(L.fmtXp(0.33) === '0.33', '+0.33 XP');
ok(L.fmtXp(1.25) === '1.25', '+1.25 XP');
ok(L.fmtXp(4) === '4', '+4 XP');
ok(L.fmtXp(4.00) === '4', '4.00 → 4');
ok(L.fmtXp(0.1 + 0.33 + 1.25 + 4) === '5.68', '합산 5.68 (부동소수 정리)');
ok(L.fmtXp(0.30000000000000004) === '0.3', '부동소수 오차 정리');
ok(L.fmtXp(0) === '0', '0');

/* 3) 일괄 합산: 0.1 + 0.33 + 1.25 + 4 = 5.68 */
const batch = [{ plot: 0, seed: 1 }, { plot: 1, seed: 2 }, { plot: 2, seed: 3 }, { plot: 3, seed: 4 }];
ok(L.sumGardenHarvestXp(batch) === 5.68, '4종 합산 5.68');
ok(L.sumGardenHarvestXp([1, 1, 2]) === 0.53, '숫자 목록도 합산 (0.1+0.1+0.33)');
ok(L.sumGardenHarvestXp(Array(9).fill({ seed: 4 })) === 36, '희귀 9칸 = 36');
ok(L.sumGardenHarvestXp([]) === 0, '빈 목록 0');

/* 4) 소수점 XP 가 레벨 곡선에 그대로 누적된다 */
ok(L.levelOf(5750).level === 32, '5,750 = Lv32');
const after = L.levelOf(5750 + 5.68);
ok(Math.abs(after.xp - 5755.68) < 1e-9 && after.level === 32, '5,750 + 5.68 = 5,755.68 (Lv32 유지)');
ok(L.levelOf(5755.68).intoLevel === L.levelOf(5755.68).xp - L.CUMULATIVE[32], '구간 내 진행 = 누적 - 레벨 시작');

/* 5) 서버 마이그레이션과 같은 값인지 (js ↔ sql 드리프트 가드) */
const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '2026-12-23_garden_harvest_xp.sql'), 'utf8');
ok(/when 1 then 0\.10/.test(sql), 'SQL 일반 0.10');
ok(/when 2 then 0\.33/.test(sql), 'SQL 중급 0.33');
ok(/when 3 then 1\.25/.test(sql), 'SQL 고급 1.25');
ok(/when 4 then 4\.00/.test(sql), 'SQL 희귀 4.00');
ok(/function public\.claim_garden_harvest_xp/.test(sql) && /security definer/.test(sql) &&
   /search_path = 'public', 'pg_temp'/.test(sql), 'SQL RPC · SECURITY DEFINER · search_path');
ok(/perform public\._grant_xp\(p_player_id, v_amount, 'garden', v_ref\)/.test(sql), '_grant_xp 재사용 (source=garden)');
ok(!/grant execute[\s\S]*to anon, authenticated;[\s\S]*grant execute/i.test(sql) ||
   /revoke all on function public\.claim_garden_harvest_xp\(uuid, text, jsonb\) from public;\ngrant execute on function public\.claim_garden_harvest_xp\(uuid, text, jsonb\) to anon, authenticated;/.test(sql),
   '공개 실행권한은 claim RPC 에만 부여');

/* 6) level-ui.claimGardenHarvest — RPC 파라미터 · 낙관 반영 · 실패 시 0 */
(async () => {
  const listeners = {};
  global.window = global;
  global.document = {
    readyState: 'complete',
    addEventListener: (k, fn) => { listeners[k] = fn; },
    getElementById: () => null,
  };
  global.window.ClawLevel = L;
  global.window.ClawTown = { storage: { get: () => null, set: () => true, del: () => true, keys: () => [] } };
  global.window.ClawI18n = null;
  require('../js/level-ui.js');
  const UI = global.window.ClawLevelUI;
  ok(UI && typeof UI.claimGardenHarvest === 'function', 'ClawLevelUI.claimGardenHarvest 공개');

  /* 게스트(계정 없음) → RPC 없이 0 */
  global.window.ClawCloud = null;
  ok(await UI.claimGardenHarvest(batch) === 0, '게스트는 0 (오류 없음)');

  /* 로그인 계정: 서버가 0.33 을 돌려주면 파라미터·반환·즉시 반영 확인 */
  const calls = [];
  let xpServer = 5750;
  global.window.ClawCloud = {
    account: { id: 'acc-1', token: 'tok-0123456789abcdef' },
    saveIdle: () => true,
    rpcRaw: (name, params) => {
      calls.push({ name, params });
      if (name === 'claim_garden_harvest_xp') { xpServer = Math.round((xpServer + 0.33) * 100) / 100; return Promise.resolve({ ok: true, data: 0.33 }); }
      if (name === 'claim_retroactive_xp') return Promise.resolve({ ok: true, data: xpServer });
      return Promise.resolve({ ok: false });
    },
  };
  const got = await UI.claimGardenHarvest([{ plot: 1, seed: 2, planted_at: 1798008855081 }]);
  ok(got === 0.33, '서버 지급 0.33 그대로 반환');
  const call = calls.find(c => c.name === 'claim_garden_harvest_xp');
  ok(!!call, 'claim_garden_harvest_xp 호출');
  ok(call.params.p_player_id === 'acc-1' && call.params.p_token === 'tok-0123456789abcdef', '인증 파라미터');
  ok(JSON.stringify(call.params.p_harvests) === JSON.stringify([{ plot: 1, seed: 2, planted_at: 1798008855081 }]), 'p_harvests 형태');
  await new Promise(r => setTimeout(r, 10));
  ok(UI.xp() === 5750.33, '누적 XP 반영 (' + UI.xp() + ')');

  /* 잘못된 항목은 거르고, 서버 실패 → 0 */
  calls.length = 0;
  const bad = await UI.claimGardenHarvest([{ plot: 12, seed: 2, planted_at: 1 }, { plot: 0, seed: 9, planted_at: 1 }]);
  ok(bad === 0 && calls.length === 0, '범위 밖 항목은 호출 전에 거름');
  global.window.ClawCloud.rpcRaw = () => Promise.resolve({ ok: false, error: 'server down' });
  ok(await UI.claimGardenHarvest([{ plot: 0, seed: 1, planted_at: 1798008855081 }]) === 0, '서버 실패 시 0 (흐름 안 막음)');

  console.log('PASS ' + n + ' checks');
})().catch(e => { console.error(e); process.exit(1); });
