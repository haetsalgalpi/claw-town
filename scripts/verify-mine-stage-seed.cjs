#!/usr/bin/env node
/* scripts/verify-mine-stage-seed.cjs — ⛏️ 광산 60판 SQL 시드 ↔ js/mine-stages-data.js 100% 일치 + SQL 초안 정적 검증
   ---------------------------------------------------------
   검사 항목
    1) docs/mine/p3-draft/mine_stages_p3_migration.sql 의 mine_stage_defs 시드 60행을 파싱해
       js/mine-stages-data.js 의 STAGES 60판과 모든 필드를 정확히 비교
       (stage_id · mode · zone · seq · region · no · s · is_boss · energy · t1/t2/t3 · anchor · next_id · xp_bonus · first_reward)
    2) 도메인 규칙: 30+30 · 보스 6판(isBoss) 심연 3★ rainbow 1 · 심연 비보스 24판 rainbow 0 · h2_5 3★ = 850
    3) SQL 초안 정적 검증(구문 구조): 새 테이블 RLS enable + revoke · 새 함수 revoke/grant ·
       롤백 파일이 새 테이블·새 함수를 모두 drop/restore · 시드 on conflict 멱등 ·
       _p0_game_keys 에 'ads' 포함 · submit_mine_run 에 스테이지 세션 가드 · MINE_TICKETS_ENFORCED=true (P3 라이브)
    4)클라이언트 상수 일치: ClawAds LIMITS ↔ ClawMineStages.CONFIG.AD_SLOTS ↔ SQL _ad_reward_spec
   사용: node scripts/verify-mine-stage-seed.cjs   (실패 시 exit 1)
   --------------------------------------------------------- */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const p = (...a) => path.join(ROOT, ...a);
const read = f => fs.readFileSync(f, 'utf8');

let pass = 0, fail = 0;
const fails = [];
function ok(cond, msg) {
  if (cond) pass++;
  else { fail++; fails.push(msg); if (fails.length <= 40) console.error('  ✗ ' + msg); }
}
function eq(a, b, msg) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  ok(sa === sb, msg + ' (sql=' + sa + ' js=' + sb + ')');
}

/* ---------- 1) 시드 블록 파싱 ---------- */
const MIG = p('docs', 'mine', 'p3-draft', 'mine_stages_p3_migration.sql');
const ROLL = p('docs', 'mine', 'p3-draft', 'mine_stages_p3_rollback.sql');
const sql = read(MIG);
const rollback = read(ROLL);
const MS = require(p('js', 'mine-stages-data.js'));

const START = '-- >>> mine_stage_defs seed (generated from js/mine-stages-data.js — do not edit by hand) >>>';
const END = '-- <<< mine_stage_defs seed <<<';
const a = sql.indexOf(START), b = sql.indexOf(END);
ok(a >= 0 && b > a, 'seed markers present in migration');
const block = a >= 0 && b > a ? sql.slice(a + START.length, b) : '';

/* 간단한 SQL 튜플 파서: ('a', 1, true, '{"x":1}'::jsonb, null) */
function parseTuples(text) {
  const rows = [];
  let i = 0;
  const n = text.length;
  while (i < n) {
    // find next tuple start at line beginning: optional spaces + '('
    while (i < n && text[i] !== '(') i++;
    if (i >= n) break;
    // only tuples that start a value line (prev non-space char is newline or comma)
    let j = i + 1, depth = 1, cur = '', inStr = false, fields = [];
    while (j < n && depth > 0) {
      const c = text[j];
      if (inStr) {
        if (c === "'") {
          if (text[j + 1] === "'") { cur += "'"; j += 2; continue; }
          inStr = false; j++; continue;
        }
        cur += c; j++; continue;
      }
      if (c === "'") { inStr = true; j++; continue; }
      if (c === '(') { depth++; cur += c; j++; continue; }
      if (c === ')') { depth--; if (depth === 0) { fields.push(cur.trim()); break; } cur += c; j++; continue; }
      if (c === ',' && depth === 1) { fields.push(cur.trim()); cur = ''; j++; continue; }
      cur += c; j++;
    }
    if (fields.length === 16 && /^[nh]\d_\d$/.test(fields[0].trim())) rows.push(fields);
    i = j + 1;
  }
  return rows;
}
function unq(v) {
  // strip ::jsonb / ::text casts, unquote SQL string literal
  let s = v.replace(/::(jsonb|text)\s*$/i, '').trim();
  if (s.startsWith("'") && s.endsWith("'")) s = s.slice(1, -1).replace(/''/g, "'");
  return s;
}
const tuples = parseTuples(block);
ok(tuples.length === 60, 'seed rows = 60 (got ' + tuples.length + ')');
const seq = { normal: 0, abyss: 0 };
const sqlRows = tuples.map(f => ({
  stage_id: unq(f[0]), mode: unq(f[1]), zone: Number(f[2]), seq: Number(f[3]),
  region: unq(f[4]), no: unq(f[5]), s: Number(f[6]), is_boss: f[7] === 'true',
  energy: Number(f[8]), targets: [Number(f[9]), Number(f[10]), Number(f[11])],
  anchor: unq(f[12]), next: f[13] === 'null' ? null : unq(f[13]),
  xpBonus: JSON.parse(unq(f[14])), reward: JSON.parse(unq(f[15]))
}));

const jsStages = MS.STAGES;
ok(jsStages.length === 60, 'js STAGES = 60');
for (let i = 0; i < 60; i++) {
  const j = jsStages[i], s = sqlRows[i];
  if (!s) { ok(false, 'missing sql row index ' + i); continue; }
  seq[j.mode] += 1;
  const tag = j.id + ': ';
  eq(s.stage_id, j.id, tag + 'stage_id');
  eq(s.mode, j.mode, tag + 'mode');
  eq(s.zone, j.zone, tag + 'zone');
  eq(s.seq, seq[j.mode], tag + 'seq');
  eq(s.region, j.region, tag + 'region');
  eq(s.no, j.no, tag + 'no');
  eq(s.s, j.s, tag + 's');
  eq(s.is_boss, !!j.isBoss, tag + 'is_boss');
  eq(s.energy, j.energy, tag + 'energy');
  eq(s.targets, j.targets, tag + 'targets');
  eq(s.anchor, j.anchor, tag + 'anchor');
  eq(s.next, j.next || null, tag + 'next_id');
  eq(s.xpBonus, j.xpBonus, tag + 'xp_bonus');
  eq(s.reward, j.reward, tag + 'first_reward');
}
/* ---------- 2) 도메인 규칙 ---------- */
const byId = {}; sqlRows.forEach(r => { byId[r.stage_id] = r; });
ok(sqlRows.filter(r => r.mode === 'normal').length === 30 && sqlRows.filter(r => r.mode === 'abyss').length === 30, '30 normal + 30 abyss');
ok(new Set(sqlRows.map(r => r.stage_id)).size === 60, 'stage_id unique');
ok(byId.h2_5 && byId.h2_5.targets[2] === 420, 'h2_5 3★ target = 420 (리밸런싱 2026-12-26 · got ' + (byId.h2_5 && byId.h2_5.targets[2]) + ')');
ok(byId.h2_5 && byId.h2_5.targets[0] === 180 && byId.h2_5.targets[1] === 300, 'h2_5 1★/2★ = 180/300 (리밸런싱 2026-12-26)');
ok(byId.n1_1 && byId.n1_1.energy === 16 && JSON.stringify(byId.n1_1.targets) === '[35,65,100]', 'n1_1 E=16 · 35/65/100 (Region1Ease 2026-12-27 · got ' + (byId.n1_1 && byId.n1_1.energy + ' ' + JSON.stringify(byId.n1_1.targets)) + ')');
ok(byId.h6_5 && byId.h6_5.energy === 30 && JSON.stringify(byId.h6_5.targets) === '[350,515,680]', 'h6_5 E=30 · 350/515/680 (리밸런싱 2026-12-26)');
ok(byId.n1_2 && JSON.stringify(byId.n1_2.targets) === '[45,85,130]', 'n1_2 45/85/130 — 시은 님 132점이 3★ (리밸런싱 2026-12-26)');
const bossAbyss = sqlRows.filter(r => r.mode === 'abyss' && r.is_boss);
ok(bossAbyss.length === 6, 'abyss boss rows = 6');
ok(bossAbyss.every(r => r.s === 5 && r.reward['3'] && r.reward['3'].rainbow === 1), 'abyss boss 6 rows: 3★ rainbow = 1');
const nonBossAbyss = sqlRows.filter(r => r.mode === 'abyss' && !r.is_boss);
ok(nonBossAbyss.length === 24 && nonBossAbyss.every(r => r.reward['3'] && r.reward['3'].rainbow === 0), 'abyss non-boss 24 rows: 3★ rainbow = 0');
ok(sqlRows.every(r => r.reward['1'] && r.reward['2'] && r.reward['3']), 'every row has 3★ reward tiers');
ok(sqlRows.every(r => r.targets[0] <= r.targets[1] && r.targets[1] <= r.targets[2]), 't1 <= t2 <= t3 for all rows');
ok(sqlRows.filter(r => r.next === null).length === 2, 'exactly 2 final stages (n6_5, h6_5)');

/* ---------- 3) SQL 초안 정적 검증 ---------- */
const newTables = ['mine_ticket_config', 'mine_tickets', 'mine_ticket_ledger', 'mine_stage_defs', 'mine_stage_progress',
  'mine_stage_claims', 'mine_stage_runs', 'ad_reward_ledger'];
const newFuncs = ['_ad_reward_spec', 'get_mine_tickets', 'start_mine_stage_run',
  'submit_mine_stage_run', 'claim_ad_reward'];
for (const t of newTables) {
  ok(new RegExp('create table if not exists public\\.' + t + '\\b').test(sql), 'migration creates table ' + t);
  ok(new RegExp('alter table public\\.' + t + ' enable row level security').test(sql), t + ' RLS enable');
  ok(new RegExp('revoke all on table public\\.' + t + ' from public, anon, authenticated').test(sql), t + ' revoke all');
  ok(new RegExp('drop table if exists public\\.' + t + ';').test(rollback), 'rollback drops table ' + t);
}
for (const f of newFuncs) {
  ok(new RegExp('function public\\.' + f + '\\s*\\(', 'i').test(sql), 'migration defines function ' + f);
  ok(new RegExp('revoke all on function public\\.' + f + '\\s*\\(', 'i').test(sql), f + ' revoke from public');
  if (!f.startsWith('_')) ok(sql.includes('grant execute on function public.' + f + '('), f + ' grant execute to anon/authenticated');
  ok(new RegExp('drop function if exists public\\.' + f + '\\s*\\(', 'i').test(rollback), 'rollback drops function ' + f);
}
ok(/alter table public\.mine_sessions add column if not exists stage_id text;/.test(sql), 'mine_sessions.stage_id additive');
ok(/alter table public\.mine_sessions add column if not exists revived boolean not null default false;/.test(sql), 'mine_sessions.revived additive');
ok(/drop column if exists revived;/.test(rollback) && /drop column if exists stage_id;/.test(rollback), 'rollback drops mine_sessions columns');
ok(/insert into public\.mine_stage_defs[\s\S]*?on conflict \(stage_id\) do update set/.test(block), 'seed insert idempotent (on conflict do update)');
ok(/insert into public\.mine_ticket_config\(id, tickets_enforced\) values \(1, false\)/.test(sql), 'tickets_enforced default false');
ok(/'ads'/.test(sql) && /FUNCTION public\._p0_game_keys/.test(sql), "_p0_game_keys includes 'ads'");
ok(/'not a rank session'/.test(sql) && /v_sess\.stage_id is not null then\s*\n\s*raise exception 'not a rank session'/.test(sql), 'submit_mine_run guard added');
ok(/v_revived and v_stars > 1 then v_stars := 1/.test(sql), 'revived run capped at 1★');
ok(/primary key \(player_id, stage_id, star\)/.test(sql) && /on conflict \(player_id, stage_id, star\) do nothing/.test(sql), 'mine_stage_claims PK + idempotent insert');
ok(/unique \(player_id, claim_id\)/.test(sql), 'ad_reward_ledger claim_id unique');
ok(/create or replace function public\.claim_ad_reward/.test(sql) && !/daily-total-limit/.test(sql) && !/_ad_reward_daily_cap/.test(sql), 'claim_ad_reward — 하루 총 상한 없음 (슬롯별 상한만 · 시은 님 [#47409])');
/* 무한모드 start_mine_run — 운영 정의 보존 + tickets_enforced=true 일 때만 입장권 차감 + 원장 source=run delta=-1 */
ok(/create or replace function public\.start_mine_run\(p_player_id uuid, p_token text\)\s*\nreturns text/i.test(sql), 'migration defines start_mine_run(uuid, text) returns text');
{ const mrun = sql.slice(sql.indexOf('function public.start_mine_run'));
  ok(/if v_enforced then[\s\S]*count = count - 1/.test(mrun), 'start_mine_run — tickets_enforced=true 일 때만 차감');
  ok(/insert into public\.mine_ticket_ledger\(player_id, source, ref, delta\)\s*\n\s*values \(p_player_id, 'run', v_hash, -1\)/.test(mrun), 'start_mine_run — mine_ticket_ledger(source=run, ref=session, delta=-1)');
  ok(/count < refill_target|greatest\(count, v_target\)/.test(mrun) && /refill_target/.test(mrun), 'start_mine_run — KST 자정 count < 5 → 5 기준선 사용'); }
ok(/source in \('mail', 'ad', 'event', 'admin', 'run'\)/.test(sql) && /delta\s+int\s+not null check \(delta <> 0\)/.test(sql), 'mine_ticket_ledger — source run + delta <> 0');
ok(/CREATE OR REPLACE FUNCTION public\.start_mine_run\(p_player_id uuid, p_token text\)\s*\n RETURNS text/.test(rollback), 'rollback restores start_mine_run (입장권 차감 없는 운영 정의)');
/* rollback restores previous definitions */
ok(rollback.includes('CREATE OR REPLACE FUNCTION public.submit_mine_run') && rollback.includes('CREATE OR REPLACE FUNCTION public._p0_game_keys') && rollback.includes('CREATE OR REPLACE FUNCTION public.start_mine_run'), 'rollback restores submit_mine_run + start_mine_run + _p0_game_keys');
ok(!/array\['ads'/.test(rollback.slice(rollback.indexOf('_p0_game_keys'))), 'rollback _p0_game_keys has no ads');

/* ---------- 4) 클라이언트 상수 ↔ SQL 한도표 일치 ---------- */
global.window = global; // ads.js IIFE
try { require(p('js', 'ads.js')); } catch (e) { ok(false, 'ads.js load: ' + e.message); }
const ADS = global.ClawAds;
ok(!!ADS, 'ClawAds loaded');
if (ADS) {
  const slots = MS.CONFIG.AD_SLOTS;
  ok(JSON.stringify(Object.keys(slots).sort()) === JSON.stringify(Object.keys(ADS.LIMITS).sort()), 'AD_SLOTS keys == ClawAds.LIMITS keys');
  for (const k of Object.keys(slots)) {
    if (k === 'dia') continue;   /* 다이아는 P3 뒤에 추가 — 개수는 서버가 뽑는다 */
    eq([slots[k].limit, slots[k].period, slots[k].amount], [ADS.limit(k), ADS.PERIODS[k], slots[k].amount], 'slot ' + k + ' limit/period');
    const m = sql.match(new RegExp("\\('" + k + "',\\s*(\\d+),\\s*'(day|week)',\\s*(\\d+)\\)"));
    ok(!!m, 'SQL _ad_reward_spec row for ' + k);
    if (m) eq([Number(m[1]), m[2], Number(m[3])], [slots[k].limit, slots[k].period, slots[k].amount], 'SQL ↔ AD_SLOTS for ' + k);
  }
  eq(ADS.DAILY_TOTAL_CAP, null, 'ClawAds.DAILY_TOTAL_CAP null (하루 총 상한 없음)');
  eq(MS.CONFIG.DAILY_AD_TOTAL_CAP, null, 'CONFIG.DAILY_AD_TOTAL_CAP null (슬롯별 상한만)');
  ok(!/_ad_reward_daily_cap/.test(sql), 'SQL 에 _ad_reward_daily_cap 없음');
  eq(MS.CONFIG.MINE_TICKETS_ENFORCED, true, 'client MINE_TICKETS_ENFORCED true (P3 라이브 전환)');
  ok(!/reward2x|doubleReward|rewardDouble|bonusX2/.test(read(p('js', 'ads.js')) + read(p('js', 'mine.js'))) && JSON.stringify(Object.keys(ADS.LIMITS).sort()) === JSON.stringify(['awaken','coin','dia','item','rainbow','revive','starlight','ticket']), 'no reward-x2 ad slot — only the 8 approved kinds');
}

console.log('\nverify-mine-stage-seed: PASS ' + pass + ' checks' + (fail ? ' · FAIL ' + fail : ' · FAIL 0'));
if (fail) process.exit(1);
