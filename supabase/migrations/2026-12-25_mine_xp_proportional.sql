-- =========================================================
-- 2026-12-25 — 광산 XP 비례식 (BalPolish1)
--   · 광산 XP = 기본 점수(v_base) ÷ 50 × (1 + 가넷 귀걸이 xp_bonus%)
--       - v_base = 깊이×2 + 일반 원석×2 + 무지개×20 + 유물×30 (토파즈 브로치 적용 전)
--       - 토파즈 브로치(score_bonus)는 점수에만 적용 — XP 이중 증폭 없음
--       - 0점(v_base = 0)은 0 XP · _grant_xp 는 0 이하 금액을 거부하므로 호출하지 않음
--       - 소수 둘째 자리 반올림: 96 → 1.92 · 1114 → 22.28 · 2528 → 50.56 · 가넷 +12% 1114 → 24.95
--   · 라이브 public.submit_mine_run 전체 정의를 그대로 보존하고 XP 지급 블록만 교체한다.
--   · 시그니처 · SECURITY DEFINER · search_path · ACL 유지 (CREATE OR REPLACE + revoke/grant)
--   · 기존 players · mine_runs 데이터는 건드리지 않는다 (DML 없음).
-- =========================================================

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
  -- 광산 XP: 기본 점수(v_base ÷ 50) × (1 + 가넷 귀걸이 경험치 보너스%), 소수 둘째 자리 반올림, 세션당 1회
  --   · v_base = 깊이×2 + 일반 원석×2 + 무지개×20 + 유물×30 (토파즈 브로치 적용 전)
  --   · 토파즈 브로치(score_bonus)는 점수에만, 가넷 귀걸이(xp_bonus)는 경험치에만 적용 — 이중 증폭 없음
  --   · 0점(v_base = 0)은 0 XP — _grant_xp 는 0 이하 금액을 거부하므로 호출하지 않는다
  if not v_flag and v_base > 0 then
    perform public._grant_xp(p_player_id,
      round((v_base / 50.0) * (1 + v_sess.xp_bonus / 100.0), 2), 'mine', v_sess.token_hash);
  end if;
  return v_score;
end $function$;

revoke all on function public.submit_mine_run(uuid,text,text,integer,integer,integer,integer) from public;
grant execute on function public.submit_mine_run(uuid,text,text,integer,integer,integer,integer) to anon, authenticated;
