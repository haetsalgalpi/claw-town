#!/usr/bin/env node
/* scripts/gen-mine-stage-defs-seed.cjs — ⛏️ 광산 60판 SQL 시드 생성기
   ---------------------------------------------------------
   js/mine-stages-data.js (ClawMineStages.STAGES, 60판 단일 진실)를 읽어
   docs/mine/p3-draft/mine_stages_p3_migration.sql 안의
     -- >>> mine_stage_defs seed (generated …) >>>
     -- <<< mine_stage_defs seed <<<
   블록을 다시 쓴다. 손으로 수치를 고치지 말고 js/mine-stages-data.js 를 고친 뒤 이 스크립트를 돌린다.
   사용: node scripts/gen-mine-stage-defs-seed.cjs [--check]
     --check : 파일을 쓰지 않고, 현재 블록이 생성 결과와 같은지만 확인(다르면 exit 1)
   --------------------------------------------------------- */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'js', 'mine-stages-data.js');
const SQL = path.join(ROOT, 'docs', 'mine', 'p3-draft', 'mine_stages_p3_migration.sql');
const START = '-- >>> mine_stage_defs seed (generated from js/mine-stages-data.js — do not edit by hand) >>>';
const END = '-- <<< mine_stage_defs seed <<<';

function sqlStr(s) { return "'" + String(s).replace(/'/g, "''") + "'"; }
function sqlJson(v) { return sqlStr(JSON.stringify(v)) + '::jsonb'; }

function buildSeedBlock(stages) {
  const seq = { normal: 0, abyss: 0 };
  const rows = stages.map(function (st) {
    seq[st.mode] += 1;
    const xp = st.xpBonus || [0, 0, 0];
    const reward = st.reward || {};
    const cols = [
      sqlStr(st.id), sqlStr(st.mode), String(st.zone), String(seq[st.mode]),
      sqlStr(st.region), sqlStr(st.no), String(st.s), st.isBoss ? 'true' : 'false',
      String(st.energy), String(st.targets[0]), String(st.targets[1]), String(st.targets[2]),
      sqlStr(st.anchor), st.next ? sqlStr(st.next) : 'null',
      sqlJson(xp), sqlJson(reward)
    ];
    return '  (' + cols.join(', ') + ')';
  });
  return [
    START,
    '-- 60행: 탐험 n1_1…n6_5 (30) · 심연 h1_1…h6_5 (30) — js/mine-stages-data.js 와 100% 같아야 한다',
    '-- 검증: node scripts/verify-mine-stage-seed.cjs · 재생성: node scripts/gen-mine-stage-defs-seed.cjs',
    'insert into public.mine_stage_defs',
    '  (stage_id, mode, zone, seq, region, no, s, is_boss, energy, t1, t2, t3, anchor, next_id, xp_bonus, first_reward)',
    'values',
    rows.join(',\n'),
    'on conflict (stage_id) do update set',
    '  mode = excluded.mode, zone = excluded.zone, seq = excluded.seq, region = excluded.region, no = excluded.no,',
    '  s = excluded.s, is_boss = excluded.is_boss, energy = excluded.energy,',
    '  t1 = excluded.t1, t2 = excluded.t2, t3 = excluded.t3, anchor = excluded.anchor, next_id = excluded.next_id,',
    '  xp_bonus = excluded.xp_bonus, first_reward = excluded.first_reward, updated_at = now();',
    END
  ].join('\n');
}

function main() {
  const MS = require(DATA);
  const stages = MS.STAGES;
  if (!Array.isArray(stages) || stages.length !== 60) {
    console.error('expected 60 stages, got', stages && stages.length);
    process.exit(1);
  }
  const block = buildSeedBlock(stages);
  const cur = fs.readFileSync(SQL, 'utf8');
  const a = cur.indexOf(START), b = cur.indexOf(END);
  if (a < 0 || b < 0 || b < a) {
    console.error('seed markers not found in', SQL);
    process.exit(1);
  }
  const next = cur.slice(0, a) + block + cur.slice(b + END.length);
  if (process.argv.includes('--check')) {
    if (next !== cur) { console.error('SEED OUT OF DATE — run node scripts/gen-mine-stage-defs-seed.cjs'); process.exit(1); }
    console.log('seed block up to date ·', stages.length, 'rows');
    return;
  }
  fs.writeFileSync(SQL, next, 'utf8');
  console.log('wrote 60-row seed block →', path.relative(ROOT, SQL), '(' + block.length + ' chars)');
}
main();
