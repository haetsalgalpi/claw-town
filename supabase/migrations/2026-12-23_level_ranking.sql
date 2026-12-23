-- =========================================================
-- 🏆 명예의 전당 「레벨」 랭킹 (2026-12-23)
--   · 기존 `인형 각성` 탭을 `레벨` 탭으로 교체 (시은 님 결정 #42853 · #42858)
--   · 정렬: 레벨 DESC → 누적 XP DESC → updated_at ASC (동률 시 먼저 기록한 쪽 우선)
--   · 레벨 곡선: js/level-data.js CUMULATIVE 와 같은 값 (만렙 50 · 48,000XP)
--   · 기존 get_rankings / get_mine_weekly_ranking / XP 데이터는 바꾸지 않는다.
--   · 제외 규칙은 기존 랭킹과 같다: 운영자(클로타운 시장) 제외 · 0 XP 제외
-- 적용: api.supabase.com /v1/projects/{ref}/database/query (SUPABASE_ACCESS_TOKEN)
-- =========================================================

-- 누적 XP → 레벨 (js/level-data.js levelOf 와 동일 · CUMULATIVE[1..50])
create or replace function public._level_from_xp(p_xp numeric)
returns int
language sql
immutable
as $function$
  select coalesce(max(t.i), 1)::int
    from unnest(array[
      0, 22, 44, 67, 89, 111, 133, 156, 178, 200,
      302, 404, 506, 608, 710, 812, 914, 1016, 1118, 1220,
      1519, 1818, 2117, 2416, 2715, 3014, 3313, 3612, 3911, 4210,
      4766, 5322, 5878, 6434, 6990, 7705, 8420, 9613, 10807, 12000,
      14240, 16480, 18720, 20960, 23200, 28160, 33120, 38080, 43040, 48000
    ]) with ordinality as t(v, i)
   where coalesce(p_xp, 0) >= t.v
$function$;

revoke all on function public._level_from_xp(numeric) from public, anon, authenticated;

-- 명예의 전당 레벨 랭킹: 공개 필드만 반환(순위 · 닉네임 · 칭호 · 레벨 · 누적 XP)
create or replace function public.get_level_ranking(p_limit int default 20)
returns table(rank bigint, nickname text, title_id text, title_badge text, level int, total_xp numeric)
language sql
stable
security definer
set search_path = 'public', 'pg_temp'
as $function$
  with base as (
    select p.nickname,
           p.title_id,
           public.title_badge(p.title_id)    as title_badge,
           coalesce(pp.xp, 0)::numeric       as total_xp,
           pp.updated_at
      from public.players p
      join public.player_progress pp on pp.player_id = p.id
     where p.nickname_norm <> '클로타운시장'
       and coalesce(pp.xp, 0) > 0
  ), scored as (
    select b.*, public._level_from_xp(b.total_xp) as level
      from base b
  )
  select rank() over (order by s.level desc, s.total_xp desc, s.updated_at asc),
         s.nickname,
         s.title_id,
         s.title_badge,
         s.level,
         s.total_xp
    from scored s
   order by s.level desc, s.total_xp desc, s.updated_at asc
   limit greatest(1, least(coalesce(p_limit, 20), 200));
$function$;

revoke all on function public.get_level_ranking(int) from public;
grant execute on function public.get_level_ranking(int) to anon, authenticated;
