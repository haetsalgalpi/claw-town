-- =====================================================================
-- ⛏️ 새싹 광산 60판 — Phase 3 DB 마이그레이션
-- =====================================================================
-- 📌 2026-12-26 운영 Supabase(kopdlvsgbkmkfvjkabgj) 적용 완료 —
--    백업(work/db-backups/before-mine-stages-p3-20261226/) → 트랜잭션 드라이런 통과 →
--    **`tickets_enforced = false` (비활성) 상태로만 적용**. 시은 님 승인 [#47409].
--    이 파일은 자동 적용 폴더(supabase/migrations/) 밖 docs/mine/p3-draft/ 에 둔다 — 운영에 다시 실행해도 멱등.
--
-- 기준: work/mine-stages-plan/DESIGN_MINE_STAGES_V1.md §11
--   · 60판 정의 시드(mine_stage_defs)는 js/mine-stages-data.js 에서 자동 생성
--     (scripts/gen-mine-stage-defs-seed.cjs · 일치 검증 scripts/verify-mine-stage-seed.cjs)
--   · 원칙: 추가만 한다(additive). 기존 mine_runs · mine_ranking_config · 프리시즌 랭킹·기록 무변경.
--   · mine_sessions 에 stage_id · revived 컬럼 2개만 additive.
--   · _p0_game_keys() 에 'ads'(보상형 광고 횟수 기록) 1개 추가.
--   · submit_mine_run 에 [스테이지 세션 차단] 가드 1줄 추가(무한 랭킹 오염 방지).
--   · 모든 새 테이블은 RLS enable + anon/authenticated 권한 회수(SECURITY DEFINER RPC 만 접근).
--   · 함수 패턴: public._auth(p_player_id, p_token) · security definer · set search_path = public, extensions ·
--     revoke all … from public → grant execute … to anon, authenticated.
--   · 멱등: create table if not exists · create or replace function · insert … on conflict.
--
-- ⚙️ 스위치 — mine_ticket_config.tickets_enforced (기본 false)
--   · false 인 동안: start_mine_stage_run · start_mine_run 은 정의 확인만/기존과 동일하게 입장권·해금 검증 없이 세션만 발급
--     (= 클라이언트 MINE_TICKETS_ENFORCED=false 와 같은 상태 · 기존 유저 회귀 0).
--   · 운영 DB 적용 + 클라 P3 배포 + 전환 보너스 우편 확정 뒤에만 true 로 바꾼다.
--
-- 🎫 입장권 단일 풀 (시은 님 [#47285] · 2026-12-26)
--   · mine_tickets.count 하나만 둔다 (상한 없음). 옛 free_used + bonus 분리 구조 제거.
--   · KST 자정: if count < refill_target(5) then count := 5 · 5 이상이면 그대로 (무료 충전 없음).
--   · 우편·광고로 받은 입장권은 count 에 그대로 누적 (예: 5 + 우편 30 = 35 → 다음 자정에도 35).
--
-- 📺 광고 보상 (시은 님 [#47409] `"광고 걍 슬롯별 상한만 / 마니 봐주면 좋지 뭐"`)
--   · 하루 총 상한(12회) 없음 — claim_ad_reward 는 슬롯별 일/주 상한만 검사한다.
--   · 무한모드 start_mine_run 입장권 차감 포함 — tickets_enforced=true 일 때만
--     단일 풀 count 자정 count<5→5 후 1장 차감 + mine_ticket_ledger(source='run', ref=세션 해시, delta=-1).
--     false 면 운영 적용 전 정의와 완전히 동일하게 차감 없이 세션을 만든다.
--
-- 적용 순서(승인 후):
--   1) 이 파일을 Supabase SQL editor / Management API 로 1회 실행
--   2) select tickets_enforced from public.mine_ticket_config where id = 1;  → false 확인
--   3) 클라이언트 P3(RPC 연결 · stageClaims 로컬 지급 제거) 배포
--   4) update public.mine_ticket_config set tickets_enforced = true, updated_at = now() where id = 1;
-- 롤백: docs/mine/p3-draft/mine_stages_p3_rollback.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0) 서버 스위치 · 광고 보상 한도표
-- ---------------------------------------------------------------------
create table if not exists public.mine_ticket_config (
  id               int primary key check (id = 1),
  tickets_enforced boolean not null default false,   -- MINE_TICKETS_ENFORCED 서버 플래그
  refill_target    int not null default 5 check (refill_target between 0 and 20),   -- KST 자정 count < 5 → 5로 채우는 기준선 (상한 아님)
  updated_at       timestamptz not null default now()
);
insert into public.mine_ticket_config(id, tickets_enforced) values (1, false)
on conflict (id) do nothing;
alter table public.mine_ticket_config enable row level security;
revoke all on table public.mine_ticket_config from public, anon, authenticated;

-- 광고 보상 슬롯별 한도 (ClawAds.LIMITS · ClawMineStages.CONFIG.AD_SLOTS 와 같은 값)
--   · period 'day'  = KST 00:00 리셋 · 'week' = KST 월요일 00:00 리셋
--   · coin/item/ticket/revive/rainbow/starlight = id=186 전 재화 광고 선오픈(초안 수량)
--   · 하루 총 상한 없음 — 슬롯별 상한만 (시은 님 [#47409])
create or replace function public._ad_reward_spec(p_kind text)
returns table (max_count int, period_kind text, amount int)
language sql
immutable
as $$
  select t.max_count, t.period_kind, t.amount
    from (values
      ('coin',      5, 'day',  300),
      ('item',      5, 'day',  1),
      ('ticket',    3, 'day',  1),
      ('revive',    5, 'day',  20),
      ('rainbow',   1, 'day',  1),
      ('starlight', 1, 'day',  1),
      ('awaken',    1, 'week', 1)
    ) as t(kind, max_count, period_kind, amount)
   where t.kind = p_kind
$$;
revoke all on function public._ad_reward_spec(text) from public, anon, authenticated;

-- 하루 총 광고 시청 상한 없음 (초안 12회 → 삭제 · 시은 님 [#47409]) — 총 상한 함수는 두지 않는다.

-- ---------------------------------------------------------------------
-- 1) 입장권 장부 (진본 · 단일 풀 count · 상한 없음) · 입장권 원장
-- ---------------------------------------------------------------------
create table if not exists public.mine_tickets (
  player_id  uuid primary key references public.players(id) on delete cascade,
  day        date not null,                                   -- KST 날짜
  count      int not null default 5 check (count >= 0),       -- 단일 입장권 풀 · 상한 없음 (우편·광고로 그대로 누적)
  updated_at timestamptz not null default now()
);
alter table public.mine_tickets enable row level security;
revoke all on table public.mine_tickets from public, anon, authenticated;

create table if not exists public.mine_ticket_ledger (
  player_id  uuid not null references public.players(id) on delete cascade,
  source     text not null check (source in ('mail', 'ad', 'event', 'admin', 'run')),
  ref        text not null,                                   -- 'mail:<id>' | 'ad:<claim_id>' | 'run:<session token_hash>' | …
  delta      int  not null check (delta <> 0),               -- 적립 + · 차감(입장권 소모 -1) --
  created_at timestamptz not null default now(),
  primary key (player_id, source, ref)
);
alter table public.mine_ticket_ledger enable row level security;
revoke all on table public.mine_ticket_ledger from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2) 스테이지 정의(서버 미러 · 60판 시드) · 진행 · 클레임 원장 · 판 원장
-- ---------------------------------------------------------------------
create table if not exists public.mine_stage_defs (
  stage_id     text primary key,                              -- 'n1_1' … 'n6_5' · 'h1_1' … 'h6_5'
  mode         text not null check (mode in ('normal', 'abyss')),
  zone         int  not null check (zone between 0 and 99),
  seq          int  not null check (seq between 1 and 99),    -- 모드 안 순서 1..30 (이전 스테이지 = seq-1)
  region       text not null,
  no           text not null,                                -- 화면 번호 '1-1' … '6-5'
  s            smallint not null check (s between 1 and 9),   -- 지역 안 순번 1..5
  is_boss      boolean not null default false,
  energy       int not null check (energy between 1 and 99),
  t1           int not null check (t1 > 0),
  t2           int not null check (t2 >= t1),
  t3           int not null check (t3 >= t2),
  anchor       text not null,                                -- 시뮬 기준 티어 'T0' … 'T3'
  next_id      text,                                         -- 다음 스테이지 id (마지막은 null) — FK 생략(시드 순서 무관)
  xp_bonus     jsonb not null default '[0,0,0]'::jsonb,      -- 별 1·2·3 최초 클리어 XP 보너스
  first_reward jsonb not null default '{}'::jsonb,           -- {"1":{coins,ore,cloth,relic,rainbow},"2":{…},"3":{…}}
  updated_at   timestamptz not null default now(),
  check (jsonb_array_length(xp_bonus) = 3)
);
alter table public.mine_stage_defs enable row level security;
revoke all on table public.mine_stage_defs from public, anon, authenticated;

-- >>> mine_stage_defs seed (generated from js/mine-stages-data.js — do not edit by hand) >>>
-- 60행: 탐험 n1_1…n6_5 (30) · 심연 h1_1…h6_5 (30) — js/mine-stages-data.js 와 100% 같아야 한다
-- 검증: node scripts/verify-mine-stage-seed.cjs · 재생성: node scripts/gen-mine-stage-defs-seed.cjs
insert into public.mine_stage_defs
  (stage_id, mode, zone, seq, region, no, s, is_boss, energy, t1, t2, t3, anchor, next_id, xp_bonus, first_reward)
values
  ('n1_1', 'normal', 0, 1, '새싹 광산', '1-1', 1, false, 10, 44, 90, 140, 'T0', 'n1_2', '[6,10,15]'::jsonb, '{"1":{"coins":54,"ore":2,"cloth":1,"relic":0,"rainbow":0},"2":{"coins":36,"ore":1,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":54,"ore":2,"cloth":1,"relic":0,"rainbow":0}}'::jsonb),
  ('n1_2', 'normal', 0, 2, '새싹 광산', '1-2', 2, false, 11, 65, 130, 200, 'T0', 'n1_3', '[6,10,15]'::jsonb, '{"1":{"coins":60,"ore":2,"cloth":1,"relic":0,"rainbow":0},"2":{"coins":40,"ore":1,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":60,"ore":2,"cloth":1,"relic":0,"rainbow":0}}'::jsonb),
  ('n1_3', 'normal', 0, 3, '새싹 광산', '1-3', 3, false, 12, 95, 210, 320, 'T0', 'n1_4', '[6,10,15]'::jsonb, '{"1":{"coins":66,"ore":2,"cloth":1,"relic":0,"rainbow":0},"2":{"coins":44,"ore":1,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":66,"ore":2,"cloth":1,"relic":0,"rainbow":0}}'::jsonb),
  ('n1_4', 'normal', 0, 4, '새싹 광산', '1-4', 4, false, 13, 100, 240, 390, 'T0', 'n1_5', '[6,10,15]'::jsonb, '{"1":{"coins":72,"ore":2,"cloth":1,"relic":0,"rainbow":0},"2":{"coins":48,"ore":1,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":72,"ore":2,"cloth":1,"relic":0,"rainbow":0}}'::jsonb),
  ('n1_5', 'normal', 0, 5, '새싹 광산', '1-5', 5, true, 14, 115, 270, 420, 'T0', 'n2_1', '[6,10,15]'::jsonb, '{"1":{"coins":78,"ore":3,"cloth":1,"relic":0,"rainbow":0},"2":{"coins":52,"ore":1,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":78,"ore":3,"cloth":1,"relic":0,"rainbow":0}}'::jsonb),
  ('n2_1', 'normal', 1, 6, '반딧불 동굴', '2-1', 1, false, 10, 44, 105, 170, 'T0', 'n2_2', '[6,10,15]'::jsonb, '{"1":{"coins":108,"ore":4,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":72,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":108,"ore":4,"cloth":2,"relic":0,"rainbow":0}}'::jsonb),
  ('n2_2', 'normal', 1, 7, '반딧불 동굴', '2-2', 2, false, 11, 65, 120, 180, 'T0', 'n2_3', '[6,10,15]'::jsonb, '{"1":{"coins":120,"ore":4,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":80,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":120,"ore":4,"cloth":2,"relic":0,"rainbow":0}}'::jsonb),
  ('n2_3', 'normal', 1, 8, '반딧불 동굴', '2-3', 3, false, 12, 85, 160, 230, 'T0', 'n2_4', '[6,10,15]'::jsonb, '{"1":{"coins":132,"ore":4,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":88,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":132,"ore":4,"cloth":2,"relic":0,"rainbow":0}}'::jsonb),
  ('n2_4', 'normal', 1, 9, '반딧불 동굴', '2-4', 4, false, 13, 105, 170, 240, 'T0', 'n2_5', '[6,10,15]'::jsonb, '{"1":{"coins":144,"ore":5,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":96,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":144,"ore":5,"cloth":2,"relic":0,"rainbow":0}}'::jsonb),
  ('n2_5', 'normal', 1, 10, '반딧불 동굴', '2-5', 5, true, 14, 110, 250, 400, 'T0', 'n3_1', '[6,10,15]'::jsonb, '{"1":{"coins":156,"ore":5,"cloth":3,"relic":0,"rainbow":0},"2":{"coins":104,"ore":3,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":156,"ore":5,"cloth":3,"relic":0,"rainbow":0}}'::jsonb),
  ('n3_1', 'normal', 2, 11, '수정 광산', '3-1', 1, false, 16, 160, 360, 730, 'T1', 'n3_2', '[6,10,15]'::jsonb, '{"1":{"coins":162,"ore":5,"cloth":3,"relic":0,"rainbow":0},"2":{"coins":108,"ore":3,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":162,"ore":5,"cloth":3,"relic":1,"rainbow":0}}'::jsonb),
  ('n3_2', 'normal', 2, 12, '수정 광산', '3-2', 2, false, 18, 220, 430, 740, 'T1', 'n3_3', '[6,10,15]'::jsonb, '{"1":{"coins":180,"ore":6,"cloth":3,"relic":0,"rainbow":0},"2":{"coins":120,"ore":3,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":180,"ore":6,"cloth":3,"relic":1,"rainbow":0}}'::jsonb),
  ('n3_3', 'normal', 2, 13, '수정 광산', '3-3', 3, false, 20, 230, 550, 830, 'T1', 'n3_4', '[6,10,15]'::jsonb, '{"1":{"coins":198,"ore":7,"cloth":3,"relic":0,"rainbow":0},"2":{"coins":132,"ore":3,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":198,"ore":7,"cloth":3,"relic":1,"rainbow":0}}'::jsonb),
  ('n3_4', 'normal', 2, 14, '수정 광산', '3-4', 4, false, 22, 290, 570, 840, 'T1', 'n3_5', '[6,10,15]'::jsonb, '{"1":{"coins":216,"ore":7,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":144,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":216,"ore":7,"cloth":4,"relic":1,"rainbow":0}}'::jsonb),
  ('n3_5', 'normal', 2, 15, '수정 광산', '3-5', 5, true, 24, 300, 580, 870, 'T1', 'n4_1', '[6,10,15]'::jsonb, '{"1":{"coins":234,"ore":8,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":156,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":234,"ore":8,"cloth":4,"relic":1,"rainbow":0}}'::jsonb),
  ('n4_1', 'normal', 3, 16, '잊혀진 유적', '4-1', 1, false, 18, 170, 230, 330, 'T1', 'n4_2', '[6,10,15]'::jsonb, '{"1":{"coins":216,"ore":7,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":144,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":216,"ore":7,"cloth":4,"relic":1,"rainbow":0}}'::jsonb),
  ('n4_2', 'normal', 3, 17, '잊혀진 유적', '4-2', 2, false, 20, 180, 240, 350, 'T1', 'n4_3', '[6,10,15]'::jsonb, '{"1":{"coins":240,"ore":8,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":160,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":240,"ore":8,"cloth":4,"relic":1,"rainbow":0}}'::jsonb),
  ('n4_3', 'normal', 3, 18, '잊혀진 유적', '4-3', 3, false, 22, 190, 290, 460, 'T1', 'n4_4', '[6,10,15]'::jsonb, '{"1":{"coins":264,"ore":9,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":176,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":264,"ore":9,"cloth":4,"relic":1,"rainbow":0}}'::jsonb),
  ('n4_4', 'normal', 3, 19, '잊혀진 유적', '4-4', 4, false, 24, 230, 330, 510, 'T1', 'n4_5', '[6,10,15]'::jsonb, '{"1":{"coins":288,"ore":10,"cloth":5,"relic":0,"rainbow":0},"2":{"coins":192,"ore":5,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":288,"ore":10,"cloth":5,"relic":1,"rainbow":0}}'::jsonb),
  ('n4_5', 'normal', 3, 20, '잊혀진 유적', '4-5', 5, true, 26, 240, 340, 590, 'T1', 'n5_1', '[6,10,15]'::jsonb, '{"1":{"coins":312,"ore":10,"cloth":5,"relic":0,"rainbow":0},"2":{"coins":208,"ore":5,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":312,"ore":10,"cloth":5,"relic":1,"rainbow":0}}'::jsonb),
  ('n5_1', 'normal', 4, 21, '마그마 동굴', '5-1', 1, false, 20, 230, 280, 570, 'T2', 'n5_2', '[6,10,15]'::jsonb, '{"1":{"coins":270,"ore":9,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":180,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":270,"ore":9,"cloth":4,"relic":1,"rainbow":0}}'::jsonb),
  ('n5_2', 'normal', 4, 22, '마그마 동굴', '5-2', 2, false, 22, 240, 300, 580, 'T2', 'n5_3', '[6,10,15]'::jsonb, '{"1":{"coins":300,"ore":10,"cloth":5,"relic":0,"rainbow":0},"2":{"coins":200,"ore":5,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":300,"ore":10,"cloth":5,"relic":1,"rainbow":0}}'::jsonb),
  ('n5_3', 'normal', 4, 23, '마그마 동굴', '5-3', 3, false, 24, 250, 350, 590, 'T2', 'n5_4', '[6,10,15]'::jsonb, '{"1":{"coins":330,"ore":11,"cloth":6,"relic":0,"rainbow":0},"2":{"coins":220,"ore":6,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":330,"ore":11,"cloth":6,"relic":1,"rainbow":0}}'::jsonb),
  ('n5_4', 'normal', 4, 24, '마그마 동굴', '5-4', 4, false, 26, 260, 380, 630, 'T2', 'n5_5', '[6,10,15]'::jsonb, '{"1":{"coins":360,"ore":12,"cloth":6,"relic":0,"rainbow":0},"2":{"coins":240,"ore":6,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":360,"ore":12,"cloth":6,"relic":1,"rainbow":0}}'::jsonb),
  ('n5_5', 'normal', 4, 25, '마그마 동굴', '5-5', 5, true, 28, 280, 400, 660, 'T2', 'n6_1', '[6,10,15]'::jsonb, '{"1":{"coins":390,"ore":13,"cloth":6,"relic":0,"rainbow":0},"2":{"coins":260,"ore":6,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":390,"ore":13,"cloth":6,"relic":1,"rainbow":0}}'::jsonb),
  ('n6_1', 'normal', 5, 26, '별빛 은하굴', '6-1', 1, false, 22, 230, 250, 320, 'T2', 'n6_2', '[6,10,15]'::jsonb, '{"1":{"coins":324,"ore":11,"cloth":5,"relic":0,"rainbow":0},"2":{"coins":216,"ore":5,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":324,"ore":11,"cloth":5,"relic":1,"rainbow":0}}'::jsonb),
  ('n6_2', 'normal', 5, 27, '별빛 은하굴', '6-2', 2, false, 24, 270, 300, 440, 'T2', 'n6_3', '[6,10,15]'::jsonb, '{"1":{"coins":360,"ore":12,"cloth":6,"relic":0,"rainbow":0},"2":{"coins":240,"ore":6,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":360,"ore":12,"cloth":6,"relic":1,"rainbow":0}}'::jsonb),
  ('n6_3', 'normal', 5, 28, '별빛 은하굴', '6-3', 3, false, 26, 280, 320, 450, 'T2', 'n6_4', '[6,10,15]'::jsonb, '{"1":{"coins":396,"ore":13,"cloth":7,"relic":0,"rainbow":0},"2":{"coins":264,"ore":7,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":396,"ore":13,"cloth":7,"relic":1,"rainbow":0}}'::jsonb),
  ('n6_4', 'normal', 5, 29, '별빛 은하굴', '6-4', 4, false, 28, 290, 380, 500, 'T2', 'n6_5', '[6,10,15]'::jsonb, '{"1":{"coins":432,"ore":14,"cloth":7,"relic":0,"rainbow":0},"2":{"coins":288,"ore":7,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":432,"ore":14,"cloth":7,"relic":1,"rainbow":0}}'::jsonb),
  ('n6_5', 'normal', 5, 30, '별빛 은하굴', '6-5', 5, true, 30, 300, 390, 560, 'T2', null, '[6,10,15]'::jsonb, '{"1":{"coins":468,"ore":16,"cloth":8,"relic":0,"rainbow":0},"2":{"coins":312,"ore":8,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":468,"ore":16,"cloth":8,"relic":1,"rainbow":0}}'::jsonb),
  ('h1_1', 'abyss', 0, 1, '새싹 광산', '1-1', 1, false, 12, 410, 810, 920, 'T2', 'h1_2', '[10,16,24]'::jsonb, '{"1":{"coins":97,"ore":3,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":65,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":97,"ore":3,"cloth":2,"relic":1,"rainbow":0}}'::jsonb),
  ('h1_2', 'abyss', 0, 2, '새싹 광산', '1-2', 2, false, 13, 420, 820, 930, 'T2', 'h1_3', '[10,16,24]'::jsonb, '{"1":{"coins":108,"ore":4,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":72,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":108,"ore":4,"cloth":2,"relic":1,"rainbow":0}}'::jsonb),
  ('h1_3', 'abyss', 0, 3, '새싹 광산', '1-3', 3, false, 14, 430, 830, 940, 'T2', 'h1_4', '[10,16,24]'::jsonb, '{"1":{"coins":119,"ore":4,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":79,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":119,"ore":4,"cloth":2,"relic":1,"rainbow":0}}'::jsonb),
  ('h1_4', 'abyss', 0, 4, '새싹 광산', '1-4', 4, false, 15, 440, 870, 950, 'T2', 'h1_5', '[10,16,24]'::jsonb, '{"1":{"coins":130,"ore":4,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":86,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":130,"ore":4,"cloth":2,"relic":1,"rainbow":0}}'::jsonb),
  ('h1_5', 'abyss', 0, 5, '새싹 광산', '1-5', 5, true, 16, 460, 880, 960, 'T2', 'h2_1', '[10,16,24]'::jsonb, '{"1":{"coins":140,"ore":5,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":94,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":140,"ore":5,"cloth":2,"relic":1,"rainbow":1}}'::jsonb),
  ('h2_1', 'abyss', 1, 6, '반딧불 동굴', '2-1', 1, false, 12, 270, 720, 830, 'T2', 'h2_2', '[10,16,24]'::jsonb, '{"1":{"coins":194,"ore":6,"cloth":3,"relic":0,"rainbow":0},"2":{"coins":130,"ore":3,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":194,"ore":6,"cloth":3,"relic":1,"rainbow":0}}'::jsonb),
  ('h2_2', 'abyss', 1, 7, '반딧불 동굴', '2-2', 2, false, 13, 300, 730, 840, 'T2', 'h2_3', '[10,16,24]'::jsonb, '{"1":{"coins":216,"ore":7,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":144,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":216,"ore":7,"cloth":4,"relic":1,"rainbow":0}}'::jsonb),
  ('h2_3', 'abyss', 1, 8, '반딧불 동굴', '2-3', 3, false, 14, 320, 780, 850, 'T2', 'h2_4', '[10,16,24]'::jsonb, '{"1":{"coins":238,"ore":8,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":158,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":238,"ore":8,"cloth":4,"relic":1,"rainbow":0}}'::jsonb),
  ('h2_4', 'abyss', 1, 9, '반딧불 동굴', '2-4', 4, false, 15, 470, 790, 870, 'T2', 'h2_5', '[10,16,24]'::jsonb, '{"1":{"coins":259,"ore":9,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":173,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":259,"ore":9,"cloth":4,"relic":1,"rainbow":0}}'::jsonb),
  ('h2_5', 'abyss', 1, 10, '반딧불 동굴', '2-5', 5, true, 16, 500, 800, 850, 'T2', 'h3_1', '[10,16,24]'::jsonb, '{"1":{"coins":281,"ore":9,"cloth":5,"relic":0,"rainbow":0},"2":{"coins":187,"ore":5,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":281,"ore":9,"cloth":5,"relic":1,"rainbow":1}}'::jsonb),
  ('h3_1', 'abyss', 2, 11, '수정 광산', '3-1', 1, false, 18, 470, 710, 1000, 'T2', 'h3_2', '[10,16,24]'::jsonb, '{"1":{"coins":292,"ore":10,"cloth":5,"relic":0,"rainbow":0},"2":{"coins":194,"ore":5,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":292,"ore":10,"cloth":5,"relic":2,"rainbow":0}}'::jsonb),
  ('h3_2', 'abyss', 2, 12, '수정 광산', '3-2', 2, false, 20, 510, 760, 1010, 'T2', 'h3_3', '[10,16,24]'::jsonb, '{"1":{"coins":324,"ore":11,"cloth":5,"relic":0,"rainbow":0},"2":{"coins":216,"ore":5,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":324,"ore":11,"cloth":5,"relic":2,"rainbow":0}}'::jsonb),
  ('h3_3', 'abyss', 2, 13, '수정 광산', '3-3', 3, false, 22, 520, 870, 1040, 'T2', 'h3_4', '[10,16,24]'::jsonb, '{"1":{"coins":356,"ore":12,"cloth":6,"relic":0,"rainbow":0},"2":{"coins":238,"ore":6,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":356,"ore":12,"cloth":6,"relic":2,"rainbow":0}}'::jsonb),
  ('h3_4', 'abyss', 2, 14, '수정 광산', '3-4', 4, false, 24, 530, 900, 1130, 'T2', 'h3_5', '[10,16,24]'::jsonb, '{"1":{"coins":389,"ore":13,"cloth":6,"relic":0,"rainbow":0},"2":{"coins":259,"ore":6,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":389,"ore":13,"cloth":6,"relic":2,"rainbow":0}}'::jsonb),
  ('h3_5', 'abyss', 2, 15, '수정 광산', '3-5', 5, true, 26, 650, 960, 1160, 'T2', 'h4_1', '[10,16,24]'::jsonb, '{"1":{"coins":421,"ore":14,"cloth":7,"relic":0,"rainbow":0},"2":{"coins":281,"ore":7,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":421,"ore":14,"cloth":7,"relic":2,"rainbow":1}}'::jsonb),
  ('h4_1', 'abyss', 3, 16, '잊혀진 유적', '4-1', 1, false, 20, 260, 330, 530, 'T2', 'h4_2', '[10,16,24]'::jsonb, '{"1":{"coins":389,"ore":13,"cloth":6,"relic":0,"rainbow":0},"2":{"coins":259,"ore":6,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":389,"ore":13,"cloth":6,"relic":2,"rainbow":0}}'::jsonb),
  ('h4_2', 'abyss', 3, 17, '잊혀진 유적', '4-2', 2, false, 22, 280, 350, 540, 'T2', 'h4_3', '[10,16,24]'::jsonb, '{"1":{"coins":432,"ore":14,"cloth":7,"relic":0,"rainbow":0},"2":{"coins":288,"ore":7,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":432,"ore":14,"cloth":7,"relic":2,"rainbow":0}}'::jsonb),
  ('h4_3', 'abyss', 3, 18, '잊혀진 유적', '4-3', 3, false, 24, 300, 420, 640, 'T2', 'h4_4', '[10,16,24]'::jsonb, '{"1":{"coins":475,"ore":16,"cloth":8,"relic":0,"rainbow":0},"2":{"coins":317,"ore":8,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":475,"ore":16,"cloth":8,"relic":2,"rainbow":0}}'::jsonb),
  ('h4_4', 'abyss', 3, 19, '잊혀진 유적', '4-4', 4, false, 26, 310, 430, 740, 'T2', 'h4_5', '[10,16,24]'::jsonb, '{"1":{"coins":518,"ore":17,"cloth":9,"relic":0,"rainbow":0},"2":{"coins":346,"ore":9,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":518,"ore":17,"cloth":9,"relic":2,"rainbow":0}}'::jsonb),
  ('h4_5', 'abyss', 3, 20, '잊혀진 유적', '4-5', 5, true, 28, 320, 470, 780, 'T2', 'h5_1', '[10,16,24]'::jsonb, '{"1":{"coins":562,"ore":19,"cloth":9,"relic":0,"rainbow":0},"2":{"coins":374,"ore":9,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":562,"ore":19,"cloth":9,"relic":2,"rainbow":1}}'::jsonb),
  ('h5_1', 'abyss', 4, 21, '마그마 동굴', '5-1', 1, false, 22, 340, 760, 1160, 'T3', 'h5_2', '[10,16,24]'::jsonb, '{"1":{"coins":486,"ore":16,"cloth":8,"relic":0,"rainbow":0},"2":{"coins":324,"ore":8,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":486,"ore":16,"cloth":8,"relic":2,"rainbow":0}}'::jsonb),
  ('h5_2', 'abyss', 4, 22, '마그마 동굴', '5-2', 2, false, 24, 420, 790, 1210, 'T3', 'h5_3', '[10,16,24]'::jsonb, '{"1":{"coins":540,"ore":18,"cloth":9,"relic":0,"rainbow":0},"2":{"coins":360,"ore":9,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":540,"ore":18,"cloth":9,"relic":2,"rainbow":0}}'::jsonb),
  ('h5_3', 'abyss', 4, 23, '마그마 동굴', '5-3', 3, false, 26, 430, 850, 1220, 'T3', 'h5_4', '[10,16,24]'::jsonb, '{"1":{"coins":594,"ore":20,"cloth":10,"relic":0,"rainbow":0},"2":{"coins":396,"ore":10,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":594,"ore":20,"cloth":10,"relic":2,"rainbow":0}}'::jsonb),
  ('h5_4', 'abyss', 4, 24, '마그마 동굴', '5-4', 4, false, 28, 440, 860, 1270, 'T3', 'h5_5', '[10,16,24]'::jsonb, '{"1":{"coins":648,"ore":22,"cloth":11,"relic":0,"rainbow":0},"2":{"coins":432,"ore":11,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":648,"ore":22,"cloth":11,"relic":2,"rainbow":0}}'::jsonb),
  ('h5_5', 'abyss', 4, 25, '마그마 동굴', '5-5', 5, true, 30, 450, 1140, 1330, 'T3', 'h6_1', '[10,16,24]'::jsonb, '{"1":{"coins":702,"ore":23,"cloth":12,"relic":0,"rainbow":0},"2":{"coins":468,"ore":12,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":702,"ore":23,"cloth":12,"relic":2,"rainbow":1}}'::jsonb),
  ('h6_1', 'abyss', 5, 26, '별빛 은하굴', '6-1', 1, false, 24, 340, 510, 1020, 'T3', 'h6_2', '[10,16,24]'::jsonb, '{"1":{"coins":583,"ore":19,"cloth":10,"relic":0,"rainbow":0},"2":{"coins":389,"ore":10,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":583,"ore":19,"cloth":10,"relic":2,"rainbow":0}}'::jsonb),
  ('h6_2', 'abyss', 5, 27, '별빛 은하굴', '6-2', 2, false, 26, 370, 560, 1030, 'T3', 'h6_3', '[10,16,24]'::jsonb, '{"1":{"coins":648,"ore":22,"cloth":11,"relic":0,"rainbow":0},"2":{"coins":432,"ore":11,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":648,"ore":22,"cloth":11,"relic":2,"rainbow":0}}'::jsonb),
  ('h6_3', 'abyss', 5, 28, '별빛 은하굴', '6-3', 3, false, 28, 380, 670, 1130, 'T3', 'h6_4', '[10,16,24]'::jsonb, '{"1":{"coins":713,"ore":24,"cloth":12,"relic":0,"rainbow":0},"2":{"coins":475,"ore":12,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":713,"ore":24,"cloth":12,"relic":2,"rainbow":0}}'::jsonb),
  ('h6_4', 'abyss', 5, 29, '별빛 은하굴', '6-4', 4, false, 30, 390, 680, 1150, 'T3', 'h6_5', '[10,16,24]'::jsonb, '{"1":{"coins":778,"ore":26,"cloth":13,"relic":0,"rainbow":0},"2":{"coins":518,"ore":13,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":778,"ore":26,"cloth":13,"relic":2,"rainbow":0}}'::jsonb),
  ('h6_5', 'abyss', 5, 30, '별빛 은하굴', '6-5', 5, true, 32, 400, 850, 1240, 'T3', null, '[10,16,24]'::jsonb, '{"1":{"coins":842,"ore":28,"cloth":14,"relic":0,"rainbow":0},"2":{"coins":562,"ore":14,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":842,"ore":28,"cloth":14,"relic":2,"rainbow":1}}'::jsonb)
on conflict (stage_id) do update set
  mode = excluded.mode, zone = excluded.zone, seq = excluded.seq, region = excluded.region, no = excluded.no,
  s = excluded.s, is_boss = excluded.is_boss, energy = excluded.energy,
  t1 = excluded.t1, t2 = excluded.t2, t3 = excluded.t3, anchor = excluded.anchor, next_id = excluded.next_id,
  xp_bonus = excluded.xp_bonus, first_reward = excluded.first_reward, updated_at = now();
-- <<< mine_stage_defs seed <<<

create table if not exists public.mine_stage_progress (
  player_id  uuid not null references public.players(id) on delete cascade,
  stage_id   text not null references public.mine_stage_defs(stage_id),
  mode       text not null check (mode in ('normal', 'abyss')),
  stars      smallint not null default 0 check (stars between 0 and 3),
  best_score int not null default 0 check (best_score >= 0),
  cleared_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (player_id, stage_id)
);
alter table public.mine_stage_progress enable row level security;
revoke all on table public.mine_stage_progress from public, anon, authenticated;

-- 보상·XP 중복 지급 방지 원장 — (player, stage, star) 당 정확히 1행
create table if not exists public.mine_stage_claims (
  player_id  uuid not null references public.players(id) on delete cascade,
  stage_id   text not null references public.mine_stage_defs(stage_id),
  star       smallint not null check (star between 1 and 3),
  coins      int not null default 0 check (coins >= 0),
  ore        int not null default 0 check (ore >= 0),
  cloth      int not null default 0 check (cloth >= 0),
  relic      int not null default 0 check (relic >= 0),
  rainbow    int not null default 0 check (rainbow >= 0),
  xp         numeric(12,2) not null default 0 check (xp >= 0),
  claimed_at timestamptz not null default now(),
  primary key (player_id, stage_id, star)
);
alter table public.mine_stage_claims enable row level security;
revoke all on table public.mine_stage_claims from public, anon, authenticated;

-- 스테이지 판 원장(랭킹 제외 · 검증/감사)
create table if not exists public.mine_stage_runs (
  id           bigint generated always as identity primary key,
  player_id    uuid not null references public.players(id) on delete cascade,
  stage_id     text not null references public.mine_stage_defs(stage_id),
  mode         text not null,
  energy       int not null,
  depth        int not null check (depth >= 0),
  ore          int not null check (ore >= 0),
  rainbow      int not null check (rainbow >= 0),
  relic        int not null check (relic >= 0),
  score_bonus  numeric not null default 0,
  score        bigint not null,
  stars        smallint not null default 0 check (stars between 0 and 3),
  revived      boolean not null default false,
  flagged      boolean not null default false,
  created_at   timestamptz not null default now()
);
alter table public.mine_stage_runs enable row level security;
revoke all on table public.mine_stage_runs from public, anon, authenticated;
create index if not exists mine_stage_runs_player_idx
  on public.mine_stage_runs(player_id, created_at desc);

-- ---------------------------------------------------------------------
-- 3) 광고 보상 원장 (슬롯별 일/주간 상한 서버 검증 · claim_id 로 재시도 멱등)
--    · 하루 총 상한 없음 (시은 님 [#47409]) — day 는 슬롯별 일 한도 집계용
-- ---------------------------------------------------------------------
create table if not exists public.ad_reward_ledger (
  id         bigint generated always as identity primary key,
  player_id  uuid not null references public.players(id) on delete cascade,
  claim_id   text not null,                                  -- 클라이언트 1회용 nonce (재시도 같은 값)
  kind       text not null check (kind in ('coin', 'item', 'ticket', 'revive', 'rainbow', 'starlight', 'awaken')),
  day        date not null,                                  -- KST 날짜 (슬롯별 일 한도)
  week_start date not null,                                  -- KST 월요일 (각성 티켓 주 한도)
  amount     int  not null check (amount >= 0),
  created_at timestamptz not null default now(),
  unique (player_id, claim_id)
);
alter table public.ad_reward_ledger enable row level security;
revoke all on table public.ad_reward_ledger from public, anon, authenticated;
create index if not exists ad_reward_ledger_player_day_idx
  on public.ad_reward_ledger(player_id, day);
create index if not exists ad_reward_ledger_player_kind_idx
  on public.ad_reward_ledger(player_id, kind, week_start);

-- ---------------------------------------------------------------------
-- 4) mine_sessions 확장 (additive 컬럼 2개 — 기존 무한모드 세션은 stage_id null)
-- ---------------------------------------------------------------------
alter table public.mine_sessions add column if not exists stage_id text;
alter table public.mine_sessions add column if not exists revived boolean not null default false;

-- ---------------------------------------------------------------------
-- 5) 입장권 상태 조회 (헤더 🎫 표시용)
-- ---------------------------------------------------------------------
create or replace function public.get_mine_tickets(p_player_id uuid, p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_day date := (now() at time zone 'Asia/Seoul')::date;
        v_row public.mine_tickets%rowtype;
        v_target int := coalesce((select refill_target from public.mine_ticket_config where id = 1), 5);
        v_enforced boolean := coalesce((select tickets_enforced from public.mine_ticket_config where id = 1), false);
begin
  perform public._auth(p_player_id, p_token);
  insert into public.mine_tickets(player_id, day, count) values (p_player_id, v_day, v_target)
    on conflict (player_id) do nothing;
  select * into v_row from public.mine_tickets where player_id = p_player_id for update;
  if v_row.day <> v_day then
    /* KST 자정 — count < 5 이면 5로만 채우고, 5 이상이면 그대로 둔다 (무료 충전 없음) */
    update public.mine_tickets set day = v_day, count = greatest(count, v_target), updated_at = now() where player_id = p_player_id;
    v_row.day := v_day; v_row.count := greatest(v_row.count, v_target);
  end if;
  return jsonb_build_object('day', v_row.day, 'count', v_row.count,
                            'refillTarget', v_target, 'cap', null, 'enforced', v_enforced);
end $$;
revoke all on function public.get_mine_tickets(uuid, text) from public;
grant execute on function public.get_mine_tickets(uuid, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 6) 스테이지 시작 — 해금·입장권 검증(tickets_enforced=true 일 때) → 세션 토큰 발급
--    · tickets_enforced=false 동안: 정의 확인만 → 세션 발급 (입장권·해금 미검증 · 클라 P2 흐름과 동일)
--    · true: 탐험 = 이전 스테이지(seq-1) 클리어 필요 · 심연 = 탐험 30판 클리어 필요 · 입장권 1장 소모(단일 풀 count−1)
--    · KST 자정: count < 5 이면 5로 채우고 5 이상은 그대로 (무료 충전 없음 · 상한 없음)
-- ---------------------------------------------------------------------
create or replace function public.start_mine_stage_run(p_player_id uuid, p_token text, p_stage_id text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_def public.mine_stage_defs%rowtype;
  v_raw text; v_state jsonb; v_hash text;
  v_day date := (now() at time zone 'Asia/Seoul')::date;
  v_t public.mine_tickets%rowtype;
  v_enforced boolean := coalesce((select tickets_enforced from public.mine_ticket_config where id = 1), false);
  v_target int := coalesce((select refill_target from public.mine_ticket_config where id = 1), 5);
  v_clear int; v_prev int;
begin
  perform public._auth(p_player_id, p_token);
  select * into v_def from public.mine_stage_defs where stage_id = p_stage_id;
  if not found then raise exception 'unknown stage'; end if;

  v_raw := encode(extensions.gen_random_bytes(24), 'hex');
  v_hash := encode(extensions.digest(v_raw, 'sha256'), 'hex');

  if v_enforced then
    if v_def.mode = 'abyss' then
      select count(*) into v_clear from public.mine_stage_progress
       where player_id = p_player_id and mode = 'normal' and stars >= 1;
      if v_clear < 30 then raise exception 'abyss locked'; end if;
    end if;
    if v_def.seq > 1 then
      select coalesce(stars, 0) into v_prev
        from public.mine_stage_progress p
        join public.mine_stage_defs d on d.stage_id = p.stage_id
       where p.player_id = p_player_id and d.mode = v_def.mode and d.seq = v_def.seq - 1;
      if coalesce(v_prev, 0) < 1 then raise exception 'stage locked'; end if;
    end if;

    insert into public.mine_tickets(player_id, day, count) values (p_player_id, v_day, v_target)
      on conflict (player_id) do nothing;
    select * into v_t from public.mine_tickets where player_id = p_player_id for update;
    if v_t.day <> v_day then
      update public.mine_tickets set day = v_day, count = greatest(count, v_target), updated_at = now() where player_id = p_player_id;
      v_t.day := v_day; v_t.count := greatest(v_t.count, v_target);
    end if;
    if v_t.count <= 0 then raise exception 'no ticket'; end if;
    update public.mine_tickets set count = count - 1, updated_at = now() where player_id = p_player_id;
    insert into public.mine_ticket_ledger(player_id, source, ref, delta)
    values (p_player_id, 'run', v_hash, -1)
    on conflict (player_id, source, ref) do nothing;
  end if;

  select state into v_state from public.players where id = p_player_id;
  insert into public.mine_sessions(token_hash, player_id, score_bonus, xp_bonus, best_before, started_at, stage_id)
  values (v_hash, p_player_id,
          public._mine_acc_bonus(v_state, 11),   -- 점수 보너스: t=11 토파즈 브로치
          public._mine_acc_bonus(v_state, 10),   -- 경험치 보너스: t=10 가넷 귀걸이
          0, now(), v_def.stage_id);
  return v_raw;
end $$;
revoke all on function public.start_mine_stage_run(uuid, text, text) from public;
grant execute on function public.start_mine_stage_run(uuid, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 6b) 무한모드 시작 — 운영 start_mine_run(uuid, text) 정의 그대로 +
--     tickets_enforced=true 일 때만 단일 입장권 풀 count 자정 count<5→5 후 1장 차감
--     + mine_ticket_ledger(source='run', ref=세션 token_hash, delta=-1)
--     · false 면 적용 전 정의와 완전히 동일 (차감 0 · 검증 0 · 세션만 발급)
--     · 시은 님 [#47409] `"3"` — 무한모드 입장권 서버 차감을 이번 SQL 에 포함
-- ---------------------------------------------------------------------
create or replace function public.start_mine_run(p_player_id uuid, p_token text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_raw text; v_state jsonb; v_hash text;
        v_day date := (now() at time zone 'Asia/Seoul')::date;
        v_t public.mine_tickets%rowtype;
        v_enforced boolean := coalesce((select tickets_enforced from public.mine_ticket_config where id = 1), false);
        v_target int := coalesce((select refill_target from public.mine_ticket_config where id = 1), 5);
begin
  perform public._auth(p_player_id, p_token);
  select state into v_state from public.players where id = p_player_id;
  v_raw := encode(extensions.gen_random_bytes(24), 'hex');
  v_hash := encode(extensions.digest(v_raw, 'sha256'), 'hex');

  if v_enforced then
    insert into public.mine_tickets(player_id, day, count) values (p_player_id, v_day, v_target)
      on conflict (player_id) do nothing;
    select * into v_t from public.mine_tickets where player_id = p_player_id for update;
    if v_t.day <> v_day then
      update public.mine_tickets set day = v_day, count = greatest(count, v_target), updated_at = now() where player_id = p_player_id;
      v_t.day := v_day; v_t.count := greatest(v_t.count, v_target);
    end if;
    if v_t.count <= 0 then raise exception 'no ticket'; end if;
    update public.mine_tickets set count = count - 1, updated_at = now() where player_id = p_player_id;
    insert into public.mine_ticket_ledger(player_id, source, ref, delta)
    values (p_player_id, 'run', v_hash, -1)
    on conflict (player_id, source, ref) do nothing;
  end if;

  insert into public.mine_sessions(token_hash, player_id, score_bonus, xp_bonus, best_before)
  values (v_hash, p_player_id,
          public._mine_acc_bonus(v_state, 11),   -- 점수 보너스: t=11 토파즈 브로치
          public._mine_acc_bonus(v_state, 10),   -- 경험치 보너스: t=10 가넷 귀걸이
          case when (v_state->'game'->'mine'->>'best') ~ '^[0-9]{1,9}$'
               then (v_state->'game'->'mine'->>'best')::int else 0 end);
  return v_raw;
end $$;
revoke all on function public.start_mine_run(uuid, text) from public;
grant execute on function public.start_mine_run(uuid, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 7) 스테이지 제출 — 서버가 점수·별·최초 클리어 보상·XP 를 1회만 지급
--    · 부활은 이 세션 시작 뒤 'revive' 광고 기록(ad_reward_ledger)이 있을 때만 인정 → 별 최대 1★
--    · 보상 지급: coins(players.coins + state.game.coins) · ore/rainbow/relic(state.game.mine.*)
--      · cloth(state.game.workshop.stock.cloth) · XP(_grant_xp, source='mine_stage' / 'mine_stage_first')
--    · 멱등: 세션 1회(submitted_at) + mine_stage_claims PK(player, stage, star) + xp_ledger unique
--    · 클라이언트 전환 메모: P3 에서 클라 claimStageReward 로컬 지급을 끄고 이 응답을 반영한다
--      (P2 로컬 지급과 동시에 호출하면 이중 지급 — 전환 스위치와 함께 배포할 것).
-- ---------------------------------------------------------------------
create or replace function public.submit_mine_stage_run(
  p_player_id uuid, p_token text, p_session_token text,
  p_depth int, p_ore int, p_rainbow int, p_relic int,
  p_revived boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess public.mine_sessions%rowtype;
  v_def public.mine_stage_defs%rowtype;
  v_row public.players%rowtype;
  v_base bigint; v_score bigint; v_stars smallint; v_flag boolean;
  v_revived boolean := false;
  v_prev smallint; v_prev_best int := 0; v_new_stars smallint;
  v_claims_out jsonb := '[]'::jsonb;
  v_coins int := 0; v_ore int := 0; v_cloth int := 0; v_relic int := 0; v_rainbow int := 0;
  v_r jsonb;
  v_star int; v_xp_star numeric; v_xp numeric := 0; v_xp_first numeric := 0;
  v_state jsonb; v_game jsonb; v_mine jsonb; v_ws jsonb; v_stock jsonb; v_claims jsonb; v_stages jsonb;
  v_pcoins int; v_claim_prev int;
begin
  perform public._auth(p_player_id, p_token);
  if p_depth is null or p_ore is null or p_rainbow is null or p_relic is null
     or least(p_depth, p_ore, p_rainbow, p_relic) < 0
     or p_depth > 5000 or p_ore > 10000 or p_rainbow > 3000 or p_relic > 100 then
    raise exception 'invalid mine stage run';
  end if;
  if p_session_token is null or length(p_session_token) < 16 then
    raise exception 'invalid session';
  end if;
  select * into v_sess from public.mine_sessions
   where token_hash = encode(extensions.digest(p_session_token, 'sha256'), 'hex')
     and player_id = p_player_id
   for update;
  if not found or v_sess.submitted_at is not null then
    raise exception 'invalid or used session';
  end if;
  if v_sess.stage_id is null then
    raise exception 'not a stage session';
  end if;
  if now() - v_sess.started_at < interval '20 seconds' then
    raise exception 'run too short';
  end if;
  select * into v_def from public.mine_stage_defs where stage_id = v_sess.stage_id;
  if not found then raise exception 'unknown stage'; end if;

  -- 부활: 클라이언트 주장(p_revived) + 이 세션 시작 뒤 revive 광고 원장 존재를 둘 다 확인
  select exists(select 1 from public.ad_reward_ledger
                 where player_id = p_player_id and kind = 'revive'
                   and created_at >= v_sess.started_at - interval '5 seconds') into v_revived;
  v_revived := coalesce(p_revived, false) and coalesce(v_revived, false);

  v_flag := p_depth > 2000
         or p_ore > p_depth * 2 + 50
         or p_rainbow > p_depth * 0.6 + 30
         or p_relic > 10;
  v_base := p_depth::bigint * 2 + p_ore::bigint * 2 + p_rainbow::bigint * 20 + p_relic::bigint * 30;
  v_score := floor(v_base * (1 + v_sess.score_bonus / 100.0));
  v_stars := case when v_score >= v_def.t3 then 3 when v_score >= v_def.t2 then 2
                  when v_score >= v_def.t1 then 1 else 0 end;
  if v_flag then v_stars := 0; end if;
  if v_revived and v_stars > 1 then v_stars := 1; end if;   -- 부활 클리어 = 최대 1★ (REVIVE_MAX_STARS)

  update public.mine_sessions set submitted_at = now(), revived = v_revived
   where token_hash = v_sess.token_hash;
  insert into public.mine_stage_runs(player_id, stage_id, mode, energy, depth, ore, rainbow, relic,
                                     score_bonus, score, stars, revived, flagged)
  values (p_player_id, v_def.stage_id, v_def.mode, v_def.energy, p_depth, p_ore, p_rainbow, p_relic,
          v_sess.score_bonus, v_score, v_stars, v_revived, v_flag);

  -- 진행 갱신 (별·최고점은 줄지 않는다)
  select coalesce(stars, 0), coalesce(best_score, 0) into v_prev, v_prev_best
    from public.mine_stage_progress
   where player_id = p_player_id and stage_id = v_def.stage_id
   for update;
  v_prev := coalesce(v_prev, 0);
  v_prev_best := coalesce(v_prev_best, 0);
  insert into public.mine_stage_progress(player_id, stage_id, mode, stars, best_score, cleared_at)
  values (p_player_id, v_def.stage_id, v_def.mode, v_stars, greatest(0, v_score)::int,
          case when v_stars >= 1 then now() end)
  on conflict (player_id, stage_id) do update
    set stars = greatest(public.mine_stage_progress.stars, excluded.stars),
        best_score = greatest(public.mine_stage_progress.best_score, excluded.best_score),
        cleared_at = coalesce(public.mine_stage_progress.cleared_at, excluded.cleared_at),
        updated_at = now();
  v_new_stars := greatest(v_prev, v_stars);

  -- 별 최초 클리어 보상·XP — (player, stage, star) 원장으로 정확히 1회
  if v_stars >= 1 then
    for v_star in 1 .. v_stars loop
      v_r := coalesce(v_def.first_reward -> v_star::text, '{}'::jsonb);
      v_xp_star := greatest(0, public._mail_int(v_def.xp_bonus ->> (v_star - 1)))::numeric;
      insert into public.mine_stage_claims(player_id, stage_id, star, coins, ore, cloth, relic, rainbow, xp)
      values (p_player_id, v_def.stage_id, v_star,
              greatest(0, public._mail_int(v_r ->> 'coins')),
              greatest(0, public._mail_int(v_r ->> 'ore')),
              greatest(0, public._mail_int(v_r ->> 'cloth')),
              greatest(0, public._mail_int(v_r ->> 'relic')),
              greatest(0, public._mail_int(v_r ->> 'rainbow')),
              v_xp_star)
      on conflict (player_id, stage_id, star) do nothing;
      if not found then continue; end if;        -- 이미 받은 별 — 재지급 0
      v_claims_out := v_claims_out || to_jsonb(v_star);
      v_coins   := v_coins   + greatest(0, public._mail_int(v_r ->> 'coins'))::int;
      v_ore     := v_ore     + greatest(0, public._mail_int(v_r ->> 'ore'))::int;
      v_cloth   := v_cloth   + greatest(0, public._mail_int(v_r ->> 'cloth'))::int;
      v_relic   := v_relic   + greatest(0, public._mail_int(v_r ->> 'relic'))::int;
      v_rainbow := v_rainbow + greatest(0, public._mail_int(v_r ->> 'rainbow'))::int;
      v_xp_first := v_xp_first + v_xp_star;
      if v_xp_star > 0 then
        perform public._grant_xp(p_player_id, v_xp_star, 'mine_stage_first', v_def.stage_id || ':s' || v_star);
      end if;
    end loop;
  end if;

  -- state(jsonb) 반영 — players 행 잠금
  select * into v_row from public.players where id = p_player_id for update;
  if not found then raise exception 'player missing'; end if;
  v_state := coalesce(v_row.state, '{}'::jsonb);
  v_game := coalesce(v_state -> 'game', '{}'::jsonb);
  v_pcoins := greatest(0, v_row.coins) + v_coins;

  v_game := v_game || jsonb_build_object(
    'coins', v_pcoins,
    'coinsEarned', public._mail_int(v_game ->> 'coinsEarned') + v_coins,
    'peakCoins', greatest(public._mail_int(v_game ->> 'peakCoins'), v_pcoins));

  -- 광산 재료 · 진행 · stageClaims · stageXp(로컬 대기 누계 차감)
  v_mine := case when jsonb_typeof(v_game -> 'mine') = 'object' then v_game -> 'mine' else '{}'::jsonb end;
  if v_ore + v_rainbow + v_relic > 0 or v_stars >= 1 then
    v_mine := jsonb_set(v_mine, '{ore}', to_jsonb(public._mail_int(v_mine ->> 'ore') + v_ore), true);
    v_mine := jsonb_set(v_mine, '{rainbow}', to_jsonb(public._mail_int(v_mine ->> 'rainbow') + v_rainbow), true);
    v_mine := jsonb_set(v_mine, '{relic}', to_jsonb(public._mail_int(v_mine ->> 'relic') + v_relic), true);
  end if;
  v_stages := case when jsonb_typeof(v_mine -> 'stages') = 'object' then v_mine -> 'stages' else '{}'::jsonb end;
  v_stages := jsonb_set(v_stages, array[v_def.stage_id],
    jsonb_build_object('stars', v_new_stars, 'best', greatest(v_prev_best, greatest(0, v_score)::int)), true);
  v_mine := jsonb_set(v_mine, '{stages}', v_stages, true);
  v_mine := jsonb_set(v_mine, '{stageLast}', jsonb_build_object('mode', v_def.mode, 'id', v_def.stage_id), true);
  v_claims := case when jsonb_typeof(v_mine -> 'stageClaims') = 'object' then v_mine -> 'stageClaims' else '{}'::jsonb end;
  v_claim_prev := greatest(0, public._mail_int(v_claims ->> v_def.stage_id))::int;
  v_claims := jsonb_set(v_claims, array[v_def.stage_id], to_jsonb(greatest(v_claim_prev, v_new_stars)), true);
  v_mine := jsonb_set(v_mine, '{stageClaims}', v_claims, true);
  v_mine := jsonb_set(v_mine, '{stageXp}',
    to_jsonb(greatest(0, public._mail_int(v_mine ->> 'stageXp') - floor(v_xp_first)::int)), true);
  v_game := jsonb_set(v_game, '{mine}', v_mine, true);

  -- 자투리 원단 — workshop.stock.cloth (+ revision)
  if v_cloth > 0 then
    v_ws := case when jsonb_typeof(v_game -> 'workshop') = 'object' then v_game -> 'workshop' else '{}'::jsonb end;
    v_stock := case when jsonb_typeof(v_ws -> 'stock') = 'object' then v_ws -> 'stock' else '{}'::jsonb end;
    v_stock := jsonb_set(v_stock, '{cloth}', to_jsonb(public._mail_int(v_stock ->> 'cloth') + v_cloth), true);
    v_ws := v_ws || jsonb_build_object('stock', v_stock, 'revision', public._mail_int(v_ws ->> 'revision') + 1);
    if not (v_ws ? 'plans')   then v_ws := jsonb_set(v_ws, '{plans}',   '{}'::jsonb); end if;
    if not (v_ws ? 'locked')  then v_ws := jsonb_set(v_ws, '{locked}',  '{}'::jsonb); end if;
    if not (v_ws ? 'crafted') then v_ws := jsonb_set(v_ws, '{crafted}', '{}'::jsonb); end if;
    if not (v_ws ? 'gift')    then v_ws := jsonb_set(v_ws, '{gift}',    '-1'::jsonb); end if;
    v_game := jsonb_set(v_game, '{workshop}', v_ws, true);
  end if;

  v_state := jsonb_set(v_state, '{game}', v_game, true);
  update public.players
     set coins = v_pcoins, state = v_state, save_seq = save_seq + 1
   where id = p_player_id;
  v_row.coins := v_pcoins;
  v_row.state := v_state;
  v_row.save_seq := coalesce(v_row.save_seq, 0) + 1;

  -- 판 XP: 기본 점수(v_base) ÷ 50 × (1 + 가넷 귀걸이%), 소수 둘째 자리 — 세션당 1회
  if not v_flag and v_base > 0 then
    v_xp := round((v_base / 50.0) * (1 + v_sess.xp_bonus / 100.0), 2);
    perform public._grant_xp(p_player_id, v_xp, 'mine_stage', v_sess.token_hash);
  end if;

  return jsonb_build_object(
    'ok', true, 'stageId', v_def.stage_id, 'mode', v_def.mode,
    'score', v_score, 'stars', v_stars,
    'prevStars', v_prev, 'newStars', v_new_stars,
    'best', greatest(v_prev_best, greatest(0, v_score)::int),
    'firstClear', v_claims_out,
    'rewards', jsonb_build_object('coins', v_coins, 'ore', v_ore, 'cloth', v_cloth, 'relic', v_relic, 'rainbow', v_rainbow),
    'xp', v_xp, 'xpFirst', v_xp_first, 'revived', v_revived, 'flagged', v_flag,
    'player', public._player_json(v_row),
    'save_seq', v_row.save_seq,
    'serverNow', (extract(epoch from clock_timestamp()) * 1000)::bigint);
end $$;
revoke all on function public.submit_mine_stage_run(uuid, text, text, int, int, int, int, boolean) from public;
grant execute on function public.submit_mine_stage_run(uuid, text, text, int, int, int, int, boolean) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 8) 광고 보상 수령 — 슬롯별 일/주간 상한만 서버가 검증하고 원장에 1행 기록
--    · 하루 총 상한(12회) 없음 — 시은 님 [#47409] `"광고 걍 슬롯별 상한만"`
--    · 지급: 각성 티켓(kind='awaken')만 서버 원장(awaken_ticket_ledger)에 적립한다
--      (save_player 가 state.game.awakenTicket 을 원장 잔액으로 덮어쓰므로 클라 단독 증가는 사라진다).
--      그 밖의 슬롯은 한도 원장만 서버가 보증하고 지급은 클라이언트가 세이브에 적는다
--      — 한도·지급을 한 곳(ClawAds.claim)으로 모으는 '광고 제거' 전환 훅은 클라 쪽 설계(§10.1).
--    · 재시도 멱등: (player_id, claim_id) unique — 같은 claim_id 로 다시 부르면 duplicate=true 로 같은 결과.
-- ---------------------------------------------------------------------
create or replace function public.claim_ad_reward(p_player_id uuid, p_token text, p_claim_id text, p_kind text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_spec record;
  v_day date := (now() at time zone 'Asia/Seoul')::date;
  v_week date := date_trunc('week', (now() at time zone 'Asia/Seoul'))::date;
  v_used int;
  v_row public.ad_reward_ledger%rowtype;
  v_rowp public.players%rowtype;
  v_rowt public.mine_tickets%rowtype;
  v_state jsonb; v_game jsonb;
  v_bal int;
  v_target int := coalesce((select refill_target from public.mine_ticket_config where id = 1), 5);
begin
  perform public._auth(p_player_id, p_token);
  select * into v_spec from public._ad_reward_spec(p_kind);
  if not found then
    return jsonb_build_object('ok', false, 'error', 'unknown-kind');
  end if;
  if p_claim_id is null or p_claim_id !~ '^[A-Za-z0-9_-]{8,64}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid-claim-id');
  end if;
  perform pg_advisory_xact_lock(hashtext('ad_reward:' || p_player_id::text));
  select * into v_row from public.ad_reward_ledger
   where player_id = p_player_id and claim_id = p_claim_id;
  if found then
    return jsonb_build_object('ok', true, 'duplicate', true, 'kind', v_row.kind, 'amount', v_row.amount,
                              'day', v_row.day, 'weekStart', v_row.week_start);
  end if;

  if v_spec.period_kind = 'week' then
    select count(*) into v_used from public.ad_reward_ledger
     where player_id = p_player_id and kind = p_kind and week_start = v_week;
  else
    select count(*) into v_used from public.ad_reward_ledger
     where player_id = p_player_id and kind = p_kind and day = v_day;
  end if;
  if v_used >= v_spec.max_count then
    return jsonb_build_object('ok', false, 'error', 'limit', 'kind', p_kind, 'used', v_used, 'max', v_spec.max_count,
                              'period', v_spec.period_kind);
  end if;

  insert into public.ad_reward_ledger(player_id, claim_id, kind, day, week_start, amount)
  values (p_player_id, p_claim_id, p_kind, v_day, v_week, v_spec.amount)
  on conflict (player_id, claim_id) do nothing;
  if not found then
    select * into v_row from public.ad_reward_ledger
     where player_id = p_player_id and claim_id = p_claim_id;
    return jsonb_build_object('ok', true, 'duplicate', true, 'kind', v_row.kind, 'amount', v_row.amount);
  end if;

  if p_kind = 'awaken' then
    insert into public.awaken_ticket_ledger(player_id, delta, source, ref)
    values (p_player_id, v_spec.amount, 'ad_reward', p_claim_id)
    on conflict (player_id, source, ref) do nothing;
    v_bal := public._awaken_ticket_balance(p_player_id);
    select * into v_rowp from public.players where id = p_player_id for update;
    if found then
      v_state := coalesce(v_rowp.state, '{}'::jsonb);
      v_game := coalesce(v_state -> 'game', '{}'::jsonb);
      v_game := jsonb_set(v_game, '{awakenTicket}', to_jsonb(v_bal), true);
      v_state := jsonb_set(v_state, '{game}', v_game, true);
      update public.players set state = v_state, save_seq = save_seq + 1 where id = p_player_id;
    end if;
    return jsonb_build_object('ok', true, 'duplicate', false, 'kind', p_kind, 'amount', v_spec.amount,
                              'granted', 'server', 'awakenTicket', v_bal, 'day', v_day, 'weekStart', v_week,
                              'used', v_used + 1, 'max', v_spec.max_count);
  end if;

  /* 🎫 광고 입장권 — 단일 입장권 풀 count 에 상한 없이 적립 (KST 자정 count < 5 → 5 먼저 적용) */
  if p_kind = 'ticket' then
    insert into public.mine_tickets(player_id, day, count) values (p_player_id, v_day, v_target)
      on conflict (player_id) do nothing;
    select * into v_rowt from public.mine_tickets where player_id = p_player_id for update;
    if v_rowt.day <> v_day then
      update public.mine_tickets set day = v_day, count = greatest(count, v_target), updated_at = now()
       where player_id = p_player_id;
      v_rowt.count := greatest(v_rowt.count, v_target);
    end if;
    update public.mine_tickets set count = count + v_spec.amount, updated_at = now()
     where player_id = p_player_id;
    insert into public.mine_ticket_ledger(player_id, source, ref, delta)
    values (p_player_id, 'ad', p_claim_id, v_spec.amount)
    on conflict (player_id, source, ref) do nothing;
    v_bal := v_rowt.count + v_spec.amount;
    return jsonb_build_object('ok', true, 'duplicate', false, 'kind', p_kind, 'amount', v_spec.amount,
                              'granted', 'server', 'mineTickets', v_bal, 'day', v_day, 'weekStart', v_week,
                              'used', v_used + 1, 'max', v_spec.max_count);
  end if;

  return jsonb_build_object('ok', true, 'duplicate', false, 'kind', p_kind, 'amount', v_spec.amount,
                            'granted', 'client', 'day', v_day, 'weekStart', v_week,
                            'used', v_used + 1, 'max', v_spec.max_count);
end $$;
revoke all on function public.claim_ad_reward(uuid, text, text, text) from public;
grant execute on function public.claim_ad_reward(uuid, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 9) save_player 호환 — _p0_game_keys() 에 'ads'(광고 횟수 기록) 1개 추가
--    (2026-12-23_level_rewards_awaken_ticket.sql 의 최신 정의 + 'ads' · 나머지 그대로)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._p0_game_keys()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select array['ads','awakenTicket','awakening','bgm','buff','coins','coinsEarned','coinsSpent','collectionClaims','collectionCompleted','dollsSold','encounter','featureGuides','foodBuff','found','garden','got','hiddenTitles','lastCoin','machine','mailTitles','mailbox','mine','mute','paco','peakCoins','pity','potatoTotal','pulls','pushMachines','residentTour','sandwichDay','sandwichOrders','sandwichPlays','sandwichShifts','shiftsCompleted','streak','theme','tickets','tries','version','vouchers','wins','wishFountain','wishGuest','wishOwner','workshop','workshopTour','workshopWelcome']::text[]
$function$;
revoke all on function public._p0_game_keys() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 10) submit_mine_run 가드 — 스테이지 세션(stage_id not null)은 무한 랭킹(mine_runs)에 제출 불가
--     (2026-12-25_mine_xp_proportional.sql 정의 그대로 + 가드 1줄)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_mine_run(p_player_id uuid, p_token text, p_session_token text, p_depth integer, p_ore integer, p_rainbow integer, p_relic integer)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_sess public.mine_sessions%rowtype;
  v_base bigint; v_score bigint; v_week text; v_flag boolean; v_today int;
begin
  perform public._auth(p_player_id, p_token);
  if p_depth is null or p_ore is null or p_rainbow is null or p_relic is null
     or least(p_depth, p_ore, p_rainbow, p_relic) < 0
     or p_depth > 5000 or p_ore > 10000 or p_rainbow > 3000 or p_relic > 100 then
    raise exception 'invalid mine run';
  end if;
  if p_session_token is null or length(p_session_token) < 16 then
    raise exception 'invalid session';
  end if;
  select * into v_sess from public.mine_sessions
   where token_hash = encode(extensions.digest(p_session_token, 'sha256'), 'hex')
     and player_id = p_player_id
   for update;
  if not found or v_sess.submitted_at is not null then
    raise exception 'invalid or used session';
  end if;
  if v_sess.stage_id is not null then
    raise exception 'not a rank session';   -- 🗺️ P3 가드: 스테이지 판은 submit_mine_stage_run 으로만
  end if;
  if now() - v_sess.started_at < interval '30 seconds' then
    raise exception 'run too short';
  end if;
  select count(*) into v_today from public.mine_runs
   where player_id = p_player_id and created_at > now() - interval '24 hours';
  if v_today >= 60 then raise exception 'daily run limit'; end if;

  v_flag := p_depth > 2000
         or p_ore > p_depth * 2 + 50
         or p_rainbow > p_depth * 0.6 + 30
         or p_relic > 10
         or p_depth > greatest(v_sess.best_before, 100) * 3 + 100;
  v_base := p_depth::bigint * 2 + p_ore::bigint * 2
          + p_rainbow::bigint * 20 + p_relic::bigint * 30;
  v_score := floor(v_base * (1 + v_sess.score_bonus / 100.0));
  v_week := public._mine_week_key();
  update public.mine_sessions set submitted_at = now()
   where token_hash = v_sess.token_hash;
  insert into public.mine_runs(player_id, week_key, depth, ore, rainbow, relic,
                               score_bonus, score, flagged)
  values (p_player_id, v_week, p_depth, p_ore, p_rainbow, p_relic,
          v_sess.score_bonus, v_score, v_flag);
  if not v_flag and v_base > 0 then
    perform public._grant_xp(p_player_id,
      round((v_base / 50.0) * (1 + v_sess.xp_bonus / 100.0), 2), 'mine', v_sess.token_hash);
  end if;
  return v_score;
end $function$;

revoke all on function public.submit_mine_run(uuid,text,text,integer,integer,integer,integer) from public;
grant execute on function public.submit_mine_run(uuid,text,text,integer,integer,integer,integer) to anon, authenticated;

-- =====================================================================
-- 🚀 2026-12-26 라이브 전환 추가분 — 우편 mineTickets 수령 · 부활 1★ 상한
-- =====================================================================
-- 위 마이그레이션 적용 뒤 라이브 전환(시은 님 [#47500] `"1 ㄱㄱ"`)에서 운영 DB 에 추가로 적용한 SQL 은
-- 같은 폴더의 docs/mine/p3-draft/mine_stages_p3_live_20261226.sql 에 그대로 들어 있다.
--   · mailbox_messages.reward_mine_tickets (신규 컬럼 · 기본 0)
--   · claim_mail_reward — rewards.mineTickets(+n) 수령: 단일 풀 count 상한 없이 +n · ledger(source='mail') · 응답 mineTickets/tickets
--   · _mailbox_list — reward_mine_tickets 반환 · has_reward 포함
--   · submit_mine_stage_run — 부활 1★ 상한: p_revived OR 광고 원장 (아래 정의를 이어 실행하면 이것으로 교체된다)
-- =====================================================================
