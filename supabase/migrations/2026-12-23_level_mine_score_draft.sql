-- =====================================================================
-- 🍑 모모 초안 (2026-12-23) — 유저 레벨 B안 · 광산 점수제/주간 랭킹
-- ⚠️ 초안 파일: 실행은 피니 팀장. 기존 RPC 정의 일부가 repo에 없어
--    _auth(p_player_id, p_secret) 시그니처는 기존 마이그레이션 사용례를 따랐다.
-- 확정 수치:
--   · 레벨 만렙 50 · 누적 48,000XP (곡선 정본은 js/level-data.js)
--   · 소급 = 도감 확정 수집 XP 100%만, 계정당 1회 (과거 중복·알바·광산 제외)
--   · 알바 성과 XP: 중도포기/30% 미만 0 · 완료 2 · 잘함 3 · 완벽 4 (세션당 1회, 상한 없음)
--   · 광산 점수 = 깊이×2 + 일반 원석×2 + 무지개×20 + 유물×30, 주간 최고 1회
--     월요일 00:00 KST 리셋 · 게스트 공식 랭킹 제외
--   · 장신구 XP/점수 보너스 분리 각 5강 +12% · 출전 인형만 · 중복 감쇠 100/60/40
--     (보너스 % 계산은 클라이언트 js/mine-score.js, 서버는 제출값 범위만 검증)
-- =====================================================================

-- ---------- 1) 레벨 진행 ----------
create table if not exists public.player_progress (
  player_id        uuid primary key,
  xp               bigint not null default 0 check (xp >= 0),
  retroactive_done boolean not null default false,
  updated_at       timestamptz not null default now()
);
alter table public.player_progress enable row level security;
revoke all on public.player_progress from anon, authenticated;

-- XP 지급은 SECURITY DEFINER RPC 로만 (클라이언트 직접 UPDATE 금지)
create or replace function public.grant_xp(p_player_id uuid, p_secret text, p_amount bigint, p_source text)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare v_xp bigint;
begin
  perform public._auth(p_player_id, p_secret);
  if p_amount is null or p_amount <= 0 or p_amount > 10000 then
    raise exception 'invalid xp amount';
  end if;
  insert into public.player_progress(player_id, xp) values (p_player_id, p_amount)
  on conflict (player_id) do update
    set xp = public.player_progress.xp + excluded.xp, updated_at = now()
  returning xp into v_xp;
  return v_xp;
end $$;

-- 소급 1회: 클라이언트가 계산한 확정 수집 XP를 서버가 상한 검증 후 1회만 반영.
-- TODO(피니): 도감 확정 목록을 서버 세이브(state.game.found/got)에서 직접 세는 방식으로
--             바꾸면 클라이언트 제출값 신뢰를 없앨 수 있다. 상한 48,000 은 임시 방어선.
create or replace function public.claim_retroactive_xp(p_player_id uuid, p_secret text, p_amount bigint)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare v_xp bigint;
begin
  perform public._auth(p_player_id, p_secret);
  if p_amount is null or p_amount < 0 or p_amount > 48000 then
    raise exception 'invalid retroactive xp';
  end if;
  insert into public.player_progress(player_id, xp, retroactive_done)
  values (p_player_id, p_amount, true)
  on conflict (player_id) do update
    set xp = public.player_progress.xp + excluded.xp,
        retroactive_done = true, updated_at = now()
    where not public.player_progress.retroactive_done
  returning xp into v_xp;
  if v_xp is null then
    select xp into v_xp from public.player_progress where player_id = p_player_id;
  end if;
  return v_xp;
end $$;

-- 알바 정산 XP: 세션 토큰당 1회 (시작→종료 반복 파밍 방지)
create table if not exists public.parttime_settlements (
  session_token text primary key,
  player_id     uuid not null,
  xp            int not null check (xp in (0,2,3,4)),
  created_at    timestamptz not null default now()
);
alter table public.parttime_settlements enable row level security;
revoke all on public.parttime_settlements from anon, authenticated;

create or replace function public.settle_parttime_xp(
  p_player_id uuid, p_secret text, p_session_token text, p_ratio numeric, p_quit boolean)
returns int
language plpgsql security definer set search_path = public
as $$
declare v_xp int;
begin
  perform public._auth(p_player_id, p_secret);
  v_xp := case
    when p_quit or p_ratio is null or p_ratio < 0.3 then 0
    when p_ratio >= 0.95 then 4
    when p_ratio >= 0.7  then 3
    else 2 end;
  insert into public.parttime_settlements(session_token, player_id, xp)
  values (p_session_token, p_player_id, v_xp)
  on conflict (session_token) do nothing;
  if not found then return 0; end if;  -- 이미 정산된 세션
  if v_xp > 0 then perform public.grant_xp(p_player_id, p_secret, v_xp, 'parttime'); end if;
  return v_xp;
end $$;

-- ---------- 2) 광산 점수 · 주간 랭킹 ----------
create table if not exists public.mine_runs (
  id          bigint generated always as identity primary key,
  player_id   uuid not null,
  week_key    date not null,               -- 해당 주 월요일(KST)
  depth       int not null check (depth >= 0),
  ore         int not null check (ore >= 0),
  rainbow     int not null check (rainbow >= 0),
  relic       int not null check (relic >= 0),
  score_bonus numeric not null default 0 check (score_bonus >= 0 and score_bonus <= 24),
  score       bigint not null,
  flagged     boolean not null default false,  -- 개연성 상한 초과 시 표시(랭킹 제외)
  created_at  timestamptz not null default now()
);
create index if not exists mine_runs_week_score_idx
  on public.mine_runs(week_key, score desc);
alter table public.mine_runs enable row level security;
revoke all on public.mine_runs from anon, authenticated;

-- 점수는 서버가 공식으로 다시 계산한다 (클라이언트 제출 점수 신뢰 안 함).
-- TODO(피니): 시작 토큰(mine start RPC) 연동 — 토큰 없는 제출 차단.
create or replace function public.submit_mine_run(
  p_player_id uuid, p_secret text,
  p_depth int, p_ore int, p_rainbow int, p_relic int, p_score_bonus numeric)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_base bigint; v_score bigint; v_week date;
begin
  perform public._auth(p_player_id, p_secret);
  if least(p_depth, p_ore, p_rainbow, p_relic) < 0 then
    raise exception 'invalid mine run';
  end if;
  v_base := p_depth::bigint * 2 + p_ore::bigint * 2
          + p_rainbow::bigint * 20 + p_relic::bigint * 30;
  v_score := floor(v_base * (1 + coalesce(p_score_bonus,0) / 100.0));
  v_week := (date_trunc('week', (now() at time zone 'Asia/Seoul')))::date;
  insert into public.mine_runs(player_id, week_key, depth, ore, rainbow, relic,
                               score_bonus, score, flagged)
  values (p_player_id, v_week, p_depth, p_ore, p_rainbow, p_relic,
          coalesce(p_score_bonus,0), v_score,
          -- 개연성 상한(초안): 깊이 대비 원석·유물이 비정상적으로 많으면 표시만 하고 랭킹 제외
          p_ore > p_depth * 2 + 50 or p_relic > 10);
  return v_score;
end $$;

-- 주간 랭킹: 플레이어별 최고 1회만
create or replace function public.get_mine_weekly_ranking(p_limit int default 50)
returns table(player_id uuid, best_score bigint, week_key date)
language sql security definer set search_path = public
as $$
  select player_id, max(score) as best_score,
         (date_trunc('week', (now() at time zone 'Asia/Seoul')))::date as week_key
  from public.mine_runs
  where week_key = (date_trunc('week', (now() at time zone 'Asia/Seoul')))::date
    and not flagged
  group by player_id
  order by best_score desc
  limit greatest(1, least(coalesce(p_limit,50), 200));
$$;

revoke all on function public.grant_xp(uuid,text,bigint,text) from public;
revoke all on function public.claim_retroactive_xp(uuid,text,bigint) from public;
revoke all on function public.settle_parttime_xp(uuid,text,text,numeric,boolean) from public;
revoke all on function public.submit_mine_run(uuid,text,int,int,int,int,numeric) from public;
grant execute on function public.grant_xp(uuid,text,bigint,text) to anon, authenticated;
grant execute on function public.claim_retroactive_xp(uuid,text,bigint) to anon, authenticated;
grant execute on function public.settle_parttime_xp(uuid,text,text,numeric,boolean) to anon, authenticated;
grant execute on function public.submit_mine_run(uuid,text,int,int,int,int,numeric) to anon, authenticated;
grant execute on function public.get_mine_weekly_ranking(int) to anon, authenticated;
