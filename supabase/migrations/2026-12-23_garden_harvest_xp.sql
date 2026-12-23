-- =====================================================================
-- 🌱 정원 수확 XP (2026-12-23) — 시은 님 확정 (#42872 · #42924 · #42940)
--   · 일반 씨앗(id=1, 60초)   : 0.10 XP
--   · 중급 씨앗(id=2, 180초)  : 0.33 XP
--   · 고급 씨앗(id=3, 600초)  : 1.25 XP
--   · 희귀 씨앗(id=4, 1800초) : 4.00 XP
--   js/level-data.js GARDEN_HARVEST_XP 와 같은 값.
--
-- 원칙: 클라이언트 제출값을 그대로 믿지 않는다.
--   1) _auth(p_player_id, p_token) — 기존 settle_parttime_xp · submit_mine_run 과 같은 세션 토큰 인증
--   2) 서버 세이브(state.game.garden.plots)의 같은 밭 칸에 '그 씨앗 · 그 심은 시각(plantedAt)'이
--      실제로 남아 있어야 지급한다. 클라이언트(garden.js)는 수확 결과를 pushSave 하기 전에 청구한다.
--   3) 씨앗별 최소 성장 시간 하한 floor(기본초 / 4)초
--      (물뿌리개 최대 ×3.0 × 음식 성장 +20% = ×3.6 을 여유 있게 덮는 하한)
--   4) 유일 ref `garden:<plot>:<planted_at>` — xp_ledger(player_id, source, ref) 유일 제약으로 중복 0
--   5) 한 번에 최대 9칸, KST 하루 정원 XP 상한 1,500 (비정상 반복 호출 피해 제한)
--   지급은 내부 전용 _grant_xp + xp_ledger (source = 'garden') 재사용.
--
-- 반환: 이번 호출로 새로 지급된 XP 합계 (numeric, 없으면 0)
-- 적용: api.supabase.com /v1/projects/{ref}/database/query (SUPABASE_ACCESS_TOKEN)
-- =====================================================================

-- 씨앗별 수확 XP (내부 전용 · js/level-data.js GARDEN_HARVEST_XP 와 동일)
create or replace function public._garden_harvest_xp(p_seed int)
returns numeric
language sql
immutable
as $$
  select case p_seed
           when 1 then 0.10::numeric
           when 2 then 0.33::numeric
           when 3 then 1.25::numeric
           when 4 then 4.00::numeric
           else null
         end
$$;
revoke all on function public._garden_harvest_xp(int) from public, anon, authenticated;

create or replace function public.claim_garden_harvest_xp(
  p_player_id uuid,
  p_token text,
  p_harvests jsonb
)
returns numeric
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $$
declare
  v_player    public.players;
  v_plots     jsonb;
  v_item      jsonb;
  v_server    jsonb;
  v_plot      int;
  v_seed      int;
  v_planted   bigint;
  v_now_ms    bigint;
  v_min_ms    bigint;
  v_amount    numeric;
  v_ref       text;
  v_gained    numeric := 0;
  v_today     numeric := 0;
  v_daily_cap constant numeric := 1500;
begin
  v_player := public._auth(p_player_id, p_token);

  if p_harvests is null or jsonb_typeof(p_harvests) <> 'array' then
    raise exception 'invalid harvests';
  end if;
  if jsonb_array_length(p_harvests) < 1 or jsonb_array_length(p_harvests) > 9 then
    raise exception 'invalid harvest count';
  end if;

  v_now_ms := floor(extract(epoch from now()) * 1000)::bigint;
  v_plots  := v_player.state -> 'game' -> 'garden' -> 'plots';

  -- KST 오늘 이미 지급한 정원 XP
  select coalesce(sum(amount), 0)
    into v_today
    from public.xp_ledger
   where player_id = p_player_id
     and source = 'garden'
     and created_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul');

  for v_item in select value from jsonb_array_elements(p_harvests) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'invalid harvest entry';
    end if;
    if coalesce(v_item ->> 'plot', '') !~ '^[0-8]$' then
      raise exception 'invalid plot';
    end if;
    if coalesce(v_item ->> 'seed', '') !~ '^[1-4]$' then
      raise exception 'invalid seed';
    end if;
    if coalesce(v_item ->> 'planted_at', '') !~ '^[0-9]{10,16}$' then
      raise exception 'invalid planted_at';
    end if;

    v_plot    := (v_item ->> 'plot')::int;
    v_seed    := (v_item ->> 'seed')::int;
    v_planted := (v_item ->> 'planted_at')::bigint;
    v_amount  := public._garden_harvest_xp(v_seed);
    if v_amount is null then
      raise exception 'invalid seed';
    end if;

    -- 최소 성장 시간 하한 floor(기본초 / 4)초
    v_min_ms := case v_seed when 1 then 15000 when 2 then 45000 when 3 then 150000 else 450000 end;
    if v_planted > v_now_ms then
      continue;                               -- 미래 시각 — 거부
    end if;
    if v_now_ms - v_planted < v_min_ms then
      continue;                               -- 아직 자랄 시간이 안 됨 — 거부
    end if;

    -- 서버 세이브의 밭 상태와 대조: 같은 칸에 같은 씨앗이 같은 시각에 심겨 있어야 한다
    if v_plots is null or jsonb_typeof(v_plots) <> 'array'
       or jsonb_array_length(v_plots) <= v_plot then
      continue;
    end if;
    v_server := v_plots -> v_plot;
    if v_server is null or jsonb_typeof(v_server) <> 'object' then
      continue;
    end if;
    if (v_server ->> 'seed') is distinct from v_seed::text then
      continue;
    end if;
    if (v_server ->> 'plantedAt') is distinct from v_planted::text then
      continue;
    end if;

    v_ref := 'garden:' || v_plot || ':' || v_planted;
    if exists (select 1 from public.xp_ledger
                where player_id = p_player_id and source = 'garden' and ref = v_ref) then
      continue;                               -- 이미 지급 — 중복 0
    end if;
    if v_today + v_amount > v_daily_cap then
      continue;                               -- 하루 상한 초과분 미지급
    end if;

    perform public._grant_xp(p_player_id, v_amount, 'garden', v_ref);
    v_gained := v_gained + v_amount;
    v_today  := v_today + v_amount;
  end loop;

  return round(v_gained, 2);
end
$$;

revoke all on function public.claim_garden_harvest_xp(uuid, text, jsonb) from public;
grant execute on function public.claim_garden_harvest_xp(uuid, text, jsonb) to anon, authenticated;
