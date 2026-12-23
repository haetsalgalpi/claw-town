-- =====================================================================
-- 🍑 모모 초안 (2026-12-23, 피니 검수 id 91 반영) — 레벨 B안 · 광산 점수제
-- ⚠️ 초안 파일: 실행은 피니 팀장. supabase CLI 자동 적용 대상 폴더이므로
--    실행 전 반드시 내용을 확인할 것.
-- 원칙: 클라이언트 제출값을 신뢰하지 않는다.
--   · XP 지급은 내부 전용 _grant_xp + 원장(xp_ledger, source+ref 유일)만
--   · 소급은 서버 세이브(state.game.found/got)에서 서버가 직접 계산
--   · 알바·광산은 서버 발급 세션 토큰(해시 저장) + 상태 교차검증
--   · 광산 보너스는 시작 시점 출전 장착(state.game.mine.party/items)에서 서버 계산·고정
-- 확정 수치: 만렙 50 · 48,000XP · 해금 XP 15/30/60/120 (도감 완성 7,155 = Lv35)
--   알바 0/2/3/4 · 광산 점수 깊이×2+원석×2+무지개×20+유물×30 · 주간 최고 1회
--   장신구 XP/점수 분리 각 5강 +12% · 출전만 · 감쇠 100/60/40 · 소수점 XP 누적
-- _auth(p_player_id uuid, p_token text) — p_token은 세션 토큰 (피니 실측 확인)
-- =====================================================================

-- ---------- 1) 레벨 진행 · XP 원장 ----------
create table if not exists public.player_progress (
  player_id        uuid primary key references public.players(id) on delete cascade,
  xp               numeric(12,2) not null default 0 check (xp >= 0),
  retroactive_done boolean not null default false,
  updated_at       timestamptz not null default now()
);
alter table public.player_progress enable row level security;
revoke all on public.player_progress from anon, authenticated;

create table if not exists public.xp_ledger (
  id         bigint generated always as identity primary key,
  player_id  uuid not null references public.players(id) on delete cascade,
  source     text not null,
  ref        text not null,
  amount     numeric(12,2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  unique (player_id, source, ref)
);
alter table public.xp_ledger enable row level security;
revoke all on public.xp_ledger from anon, authenticated;

-- 내부 전용 지급: anon/authenticated 실행권한 없음. 다른 SECURITY DEFINER RPC만 호출.
create or replace function public._grant_xp(p_player_id uuid, p_amount numeric, p_source text, p_ref text)
returns numeric
language plpgsql security definer set search_path = public
as $$
declare v_xp numeric;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 10000 then
    raise exception 'invalid xp amount';
  end if;
  insert into public.xp_ledger(player_id, source, ref, amount)
  values (p_player_id, p_source, p_ref, round(p_amount, 2))
  on conflict (player_id, source, ref) do nothing;
  if not found then  -- 이미 지급된 건
    select xp into v_xp from public.player_progress where player_id = p_player_id;
    return coalesce(v_xp, 0);
  end if;
  insert into public.player_progress(player_id, xp) values (p_player_id, round(p_amount, 2))
  on conflict (player_id) do update
    set xp = public.player_progress.xp + excluded.xp, updated_at = now()
  returning xp into v_xp;
  return v_xp;
end $$;
revoke all on function public._grant_xp(uuid,numeric,text,text) from public, anon, authenticated;

-- 인형 해금 XP 매핑 (js/data.js DOLLS 기념 2종 제외 151종, 등급 15/30/60/120)
create or replace function public._doll_unlock_xp()
returns table(doll_id text, xp int)
language sql immutable
as $$ select * from (values ('mainecoon',120),('ragdoll',60),('abyssinian',60),('siamese',15),('tuxedo',30),('cheesetabby',30),('roborovski',15),('golden_sepia_banded',60),('golden_black_dominant',60),('dwarf_djungarian',15),('dwarf_pudding',15),('calico_orig',30),('tabby_bell_cat',15),('ribbon_cat',60),('capybara_yuzu',30),('otter_baby',60),('bichon',60),('redpanda',60),('alpaca_baby',30),('quokka',60),('fennec',60),('baby_seal',30),('fluffy_fox',60),('choux_fish',15),('redbean_fish',15),('kimbap_chick',30),('cake_bear',60),('tteokbokki',30),('melon_frog',30),('eggroll_puppy',30),('takoyaki_octo',60),('cloud_sheep',15),('star_ghost',60),('crescent_cat',60),('thunder_dragon',60),('rainbow_jelly',60),('aurora_fox',120),('snow_bunny',15),('sun_lion',60),('cactus_bear',30),('mushroom_hedgehog',60),('clover_rabbit',60),('tulip_duck',30),('acorn_squirrel',15),('striped_squirrel',30),('fluffy_squirrel',15),('pinecone_owl',60),('moss_frog',30),('cherry_deer',120),('golden_potato_fairy',120),('claw_raccoon_boss',120),('king_potato',60),('billboard_robot',60),('apron_dog',60),('coin_fairy',120),('starlight_unicorn',60),('moon_rabbit',60),('mochi_bear',15),('strawberry_cat',30),('honeybee_corgi',60),('rainbow_alpaca',120),('strawberry_mochi_rabbit',15),('custard_pudding_duck',15),('choco_cornet_hedgehog',30),('blueberry_macaron_cat',30),('melonpan_turtle',30),('cotton_candy_sheep',30),('donut_panda',30),('peach_tart_fox',60),('strawberry_crepe_otter',60),('creamsoda_seal',60),('choco_cake_bear',60),('strawberry_parfait_princess',120),('blanket_hamster',15),('pillow_rabbit',15),('sleepy_penguin',30),('star_candy_bear',30),('pajama_otter',30),('dream_cloud_sheep',30),('dream_eater_tapir',30),('crescent_fox',60),('lullaby_musicbox_cat',60),('dream_butterfly_cat',60),('sleeping_baby_dragon',60),('milkyway_dream_fairy',120),('dreamcatcher_owl',120),('apprentice_wizard_cat',15),('magic_candle_ghost',15),('potion_slime',30),('broomstick_hamster',30),('spellbook_owl',30),('baby_mandragora',30),('flame_baby_dragon',30),('crystal_ball_rabbit',60),('magic_key_ferret',60),('rose_witch_bear',60),('cauldron_octopus',60),('ancient_crystal_dragon',120),('guardian_phoenix',120),('xmas_santa_bear',15),('xmas_rudolph',15),('xmas_snow_bunny',15),('xmas_penguin',15),('xmas_gingerbread',30),('xmas_tree_cat',30),('xmas_gift_hamster',30),('xmas_cocoa_otter',30),('xmas_nutcracker',60),('xmas_ballerina',60),('xmas_fairy',60),('xmas_angel',120),('lmd_mitten',15),('lmd_moa',120),('lmd_earmuffs',15),('lmd_scarf',15),('lmd_top',15),('lmd_beetle',60),('lmd_sparrow',30),('lmd_purse',30),('lmd_ferret',30),('lmd_mirror',30),('lmd_mole',60),('lmd_coatrack',60),('drizzle_tadpole',15),('dew_snail',15),('maple_koala',30),('frost_crane',30),('mist_chinchilla',30),('moss_golem',30),('dew_axolotl',15),('gale_wolf_pup',60),('pearl_shell_bunny',60),('stardust_bat',60),('aurora_reindeer',120),('sunset_haetae',120),('food_banana',15),('food_avocado',15),('food_fried_egg',15),('food_pretzel',15),('food_croissant_fox',30),('food_bubbletea_bear',30),('food_hotteok_squirrel',30),('food_grapes',30),('food_pancake_cat',30),('food_egg_sushi_chick',30),('food_milk_cat',60),('food_cherry_twins',60),('food_star_churros',60),('food_honey_bear',60),('food_tangerine_duck',60),('food_royal_tea_rabbit',120)) as t(doll_id, xp) $$;
revoke all on function public._doll_unlock_xp() from public, anon, authenticated;

-- 소급 1회: 금액을 받지 않는다. 서버 세이브의 found/got에서 직접 계산.
create or replace function public.claim_retroactive_xp(p_player_id uuid, p_token text)
returns numeric
language plpgsql security definer set search_path = public
as $$
declare v_state jsonb; v_amount numeric; v_xp numeric; v_done boolean;
begin
  perform public._auth(p_player_id, p_token);
  select state into v_state from public.players where id = p_player_id;
  select coalesce(sum(m.xp), 0) into v_amount
  from public._doll_unlock_xp() m
  where lower(coalesce(v_state->'game'->'found'->>m.doll_id, '')) in ('true','t','1')
     or case when (v_state->'game'->'got'->>m.doll_id) ~ '^[0-9]+(\.[0-9]+)?$'
            then (v_state->'game'->'got'->>m.doll_id)::numeric else 0 end > 0;
  insert into public.player_progress(player_id, xp, retroactive_done)
  values (p_player_id, 0, false)
  on conflict (player_id) do nothing;
  select retroactive_done into v_done from public.player_progress
   where player_id = p_player_id for update;
  if v_done then
    select xp into v_xp from public.player_progress where player_id = p_player_id;
    return v_xp;
  end if;
  update public.player_progress set retroactive_done = true, updated_at = now()
   where player_id = p_player_id;
  if v_amount > 0 then
    v_xp := public._grant_xp(p_player_id, v_amount, 'retroactive', 'dex-v1');
  else
    select xp into v_xp from public.player_progress where player_id = p_player_id;
  end if;
  return coalesce(v_xp, 0);
end $$;

-- ---------- 2) 알바 성과 XP (서버 세션) ----------
create table if not exists public.parttime_sessions (
  token_hash     text primary key,
  player_id      uuid not null references public.players(id) on delete cascade,
  baseline_shifts int not null default 0,
  started_at     timestamptz not null default now(),
  settled_at     timestamptz
);
alter table public.parttime_sessions enable row level security;
revoke all on public.parttime_sessions from anon, authenticated;

-- 완료 회차당 1회만 정산 (멀티세션 중복 차단)
create table if not exists public.parttime_settlements (
  player_id uuid not null references public.players(id) on delete cascade,
  shift_seq int not null,
  settled_at timestamptz not null default now(),
  primary key (player_id, shift_seq)
);
alter table public.parttime_settlements enable row level security;
revoke all on public.parttime_settlements from anon, authenticated;

create or replace function public._state_int_safe(p_state jsonb, p_key text)
returns int language sql immutable as $$
  select case when (p_state->'game'->>p_key) ~ '^[0-9]{1,9}$'
              then (p_state->'game'->>p_key)::int else 0 end
$$;
revoke all on function public._state_int_safe(jsonb,text) from public, anon, authenticated;

-- 알바 시작 시 호출: 서버가 토큰 발급 + 현재 완료 횟수 기준선 저장
create or replace function public.start_parttime_session(p_player_id uuid, p_token text)
returns text
language plpgsql security definer set search_path = public, extensions
as $$
declare v_raw text; v_state jsonb;
begin
  perform public._auth(p_player_id, p_token);
  select state into v_state from public.players where id = p_player_id;
  v_raw := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.parttime_sessions(token_hash, player_id, baseline_shifts)
  values (encode(extensions.digest(v_raw, 'sha256'), 'hex'), p_player_id,
          public._state_int_safe(v_state, 'shiftsCompleted')
          + public._state_int_safe(v_state, 'sandwichShifts'));
  return v_raw;
end $$;

-- 정산: 토큰 실존·본인·미정산·최소 시간·완료 횟수 증가를 서버가 검증.
-- ratio는 클라이언트 값이지만 지급은 세션당 최대 4XP, 실제 완료 증가 없이는 0.
-- 클라이언트는 정산 전에 세이브(shiftsCompleted 증가)를 먼저 저장해야 한다.
create or replace function public.settle_parttime_xp(
  p_player_id uuid, p_token text, p_session_token text, p_ratio numeric, p_quit boolean)
returns int
language plpgsql security definer set search_path = public, extensions
as $$
declare v_sess public.parttime_sessions%rowtype; v_state jsonb; v_shifts int; v_xp int;
begin
  perform public._auth(p_player_id, p_token);
  if p_session_token is null or length(p_session_token) < 16 then
    raise exception 'invalid session';
  end if;
  select * into v_sess from public.parttime_sessions
   where token_hash = encode(extensions.digest(p_session_token, 'sha256'), 'hex')
     and player_id = p_player_id
   for update;
  if not found or v_sess.settled_at is not null then return 0; end if;
  if now() - v_sess.started_at < interval '15 seconds' then
    raise exception 'session too short';
  end if;
  select state into v_state from public.players where id = p_player_id;
  v_shifts := public._state_int_safe(v_state, 'shiftsCompleted')
            + public._state_int_safe(v_state, 'sandwichShifts');
  v_xp := case
    when p_quit or p_ratio is null or p_ratio < 0.3 then 0
    when p_ratio >= 0.95 then 4
    when p_ratio >= 0.7  then 3
    else 2 end;
  if v_xp > 0 and v_shifts <= v_sess.baseline_shifts then
    raise exception 'no completed shift since session start';
  end if;
  if v_xp > 0 then
    insert into public.parttime_settlements(player_id, shift_seq)
    values (p_player_id, v_shifts)
    on conflict (player_id, shift_seq) do nothing;
    if not found then
      update public.parttime_sessions set settled_at = now()
       where player_id = p_player_id and settled_at is null;
      return 0;
    end if;
  end if;
  update public.parttime_sessions set settled_at = now()
   where player_id = p_player_id and settled_at is null;
  if v_xp > 0 then
    perform public._grant_xp(p_player_id, v_xp, 'parttime', 'shift:' || v_shifts);
  end if;
  return v_xp;
end $$;

-- ---------- 3) 광산 점수 · 주간 랭킹 (서버 세션) ----------
create table if not exists public.mine_sessions (
  token_hash  text primary key,
  player_id   uuid not null references public.players(id) on delete cascade,
  score_bonus numeric not null default 0,
  xp_bonus    numeric not null default 0,
  best_before int not null default 0,
  started_at  timestamptz not null default now(),
  submitted_at timestamptz
);
alter table public.mine_sessions enable row level security;
revoke all on public.mine_sessions from anon, authenticated;

create table if not exists public.mine_runs (
  id          bigint generated always as identity primary key,
  player_id   uuid not null references public.players(id) on delete cascade,
  week_key    text not null,
  depth       int not null check (depth >= 0),
  ore         int not null check (ore >= 0),
  rainbow     int not null check (rainbow >= 0),
  relic       int not null check (relic >= 0),
  score_bonus numeric not null default 0 check (score_bonus >= 0 and score_bonus <= 24),
  score       bigint not null,
  flagged     boolean not null default false,
  created_at  timestamptz not null default now()
);
-- 정규 오픈 전 프리시즌: 주간 리셋 OFF(누적 최고점). 스위치만 켜면 주간 리셋.
create table if not exists public.mine_ranking_config (
  id int primary key check (id = 1),
  weekly_reset_enabled boolean not null default false
);
insert into public.mine_ranking_config(id, weekly_reset_enabled) values (1, false)
on conflict (id) do nothing;
alter table public.mine_ranking_config enable row level security;
revoke all on public.mine_ranking_config from anon, authenticated;

create or replace function public._mine_week_key()
returns text language sql stable security definer set search_path = public as $$
  select case when coalesce((select weekly_reset_enabled from public.mine_ranking_config where id = 1), false)
              then (date_trunc('week', (now() at time zone 'Asia/Seoul')))::date::text
              else 'preseason' end
$$;
revoke all on function public._mine_week_key() from public, anon, authenticated;

create index if not exists mine_runs_week_score_idx
  on public.mine_runs(week_key, score desc);
alter table public.mine_runs enable row level security;
revoke all on public.mine_runs from anon, authenticated;

-- 출전 장착 보너스 서버 계산: state.game.mine.party(출전 3) × items(owner,t,lv)
-- 신규 장신구 t=10 점수 / t=11 경험치 (scales 2/4/6/8/10/12), 감쇠 100/60/40
create or replace function public._mine_acc_bonus(p_state jsonb, p_type int)
returns numeric
language sql immutable
as $$
  with party as (
    select value as doll_id from jsonb_array_elements_text(
      coalesce(p_state->'game'->'mine'->'party', '[]'::jsonb))
  ), vals as (
    select (array[2,4,6,8,10,12])[least(5, greatest(0,
             case when (it->>'lv') ~ '^[0-9]{1,2}$' then (it->>'lv')::int else 0 end)) + 1] as v
    from jsonb_array_elements(coalesce(p_state->'game'->'mine'->'items', '[]'::jsonb)) it
    join party on party.doll_id = it->>'owner'
    where (it->>'t') ~ '^[0-9]{1,2}$' and (it->>'t')::int = p_type
  ), ranked as (
    select v, row_number() over (order by v desc) as rn from vals
  )
  select coalesce(round(sum(v * (array[1,0.6,0.4])[rn])::numeric, 2), 0)
  from ranked where rn <= 3
$$;
revoke all on function public._mine_acc_bonus(jsonb,int) from public, anon, authenticated;

-- 광산 시작(연습 제외) 시 호출: 토큰 발급 + 보너스 고정
create or replace function public.start_mine_run(p_player_id uuid, p_token text)
returns text
language plpgsql security definer set search_path = public, extensions
as $$
declare v_raw text; v_state jsonb;
begin
  perform public._auth(p_player_id, p_token);
  select state into v_state from public.players where id = p_player_id;
  v_raw := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.mine_sessions(token_hash, player_id, score_bonus, xp_bonus, best_before)
  values (encode(extensions.digest(v_raw, 'sha256'), 'hex'), p_player_id,
          public._mine_acc_bonus(v_state, 10),
          public._mine_acc_bonus(v_state, 11),
          case when (v_state->'game'->'mine'->>'best') ~ '^[0-9]{1,9}$'
               then (v_state->'game'->'mine'->>'best')::int else 0 end);
  return v_raw;
end $$;

-- 제출: 토큰 필수(연습 런은 토큰을 발급받지 않으므로 제출 불가), 보너스는 세션 고정값,
-- 점수·XP는 서버 계산. 개연성 상한 초과는 flagged로 랭킹 제외.
create or replace function public.submit_mine_run(
  p_player_id uuid, p_token text, p_session_token text,
  p_depth int, p_ore int, p_rainbow int, p_relic int)
returns bigint
language plpgsql security definer set search_path = public, extensions
as $$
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
  if now() - v_sess.started_at < interval '30 seconds' then
    raise exception 'run too short';
  end if;
  select count(*) into v_today from public.mine_runs
   where player_id = p_player_id and created_at > now() - interval '24 hours';
  if v_today >= 60 then raise exception 'daily run limit'; end if;

  -- 무지개: 재능 11 4성 3각 40%(향후 5각 50%) 정상 런 오탐 방지 — 넉넉한 상한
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
  -- 광산 XP: 기본 20 × (1 + 경험치 보너스), 소수점 누적, 세션당 1회
  if not v_flag then
    perform public._grant_xp(p_player_id,
      round(20 * (1 + v_sess.xp_bonus / 100.0), 2), 'mine', v_sess.token_hash);
  end if;
  return v_score;
end $$;

-- 주간 랭킹: 닉네임·칭호 반환, 시장 제외, 동점은 먼저 달성한 쪽 우선
create or replace function public.get_mine_weekly_ranking(p_limit int default 50)
returns table(rank bigint, nickname text, title_badge text, best_score bigint, week_key text)
language sql security definer set search_path = public
as $$
  with wk as (
    select public._mine_week_key() as k
  ), best as (
    select distinct on (r.player_id)
           r.player_id, r.score as best_score, r.created_at
    from public.mine_runs r, wk
    where r.week_key = wk.k and not r.flagged
    order by r.player_id, r.score desc, r.created_at asc
  )
  select rank() over (order by b.best_score desc, b.created_at asc),
         p.nickname, public.title_badge(p.title_id), b.best_score, (select k from wk)
  from best b
  join public.players p on p.id = b.player_id
  where p.nickname_norm <> '클로타운시장'
  order by b.best_score desc, b.created_at asc
  limit greatest(1, least(coalesce(p_limit,50), 200));
$$;

revoke all on function public.claim_retroactive_xp(uuid,text) from public;
revoke all on function public.start_parttime_session(uuid,text) from public;
revoke all on function public.settle_parttime_xp(uuid,text,text,numeric,boolean) from public;
revoke all on function public.start_mine_run(uuid,text) from public;
revoke all on function public.submit_mine_run(uuid,text,text,int,int,int,int) from public;
revoke all on function public.get_mine_weekly_ranking(int) from public;
grant execute on function public.claim_retroactive_xp(uuid,text) to anon, authenticated;
grant execute on function public.start_parttime_session(uuid,text) to anon, authenticated;
grant execute on function public.settle_parttime_xp(uuid,text,text,numeric,boolean) to anon, authenticated;
grant execute on function public.start_mine_run(uuid,text) to anon, authenticated;
grant execute on function public.submit_mine_run(uuid,text,text,int,int,int,int) to anon, authenticated;
grant execute on function public.get_mine_weekly_ranking(int) to anon, authenticated;
