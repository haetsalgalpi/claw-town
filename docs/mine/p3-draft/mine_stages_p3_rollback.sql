-- =====================================================================
-- ⛏️ 새싹 광산 60판 Phase 3 DB 마이그레이션 — 롤백 【초안 · DRAFT】
-- =====================================================================
-- docs/mine/p3-draft/mine_stages_p3_migration.sql 을 적용한 뒤 원복할 때 1회 실행한다.
--   · 새로 만든 함수·테이블 제거 · mine_sessions 추가 컬럼 2개 제거
--   · 입장권 테이블(mine_tickets · 단일 풀 count · 상한 없음)도 통째로 drop → 적용 전 상태로 완전 원복
--   · 바꿔 끼운 세 함수(submit_mine_run · start_mine_run · _p0_game_keys)를 적용 전 정의로 되돌림
--   · 기존 데이터(mine_runs · mine_ranking_config · players.state 의 기존 키)는 건드리지 않는다.
--   · ⚠️ 새 테이블의 값(스테이지 진행 서버 사본 · 광고 원장)은 사라진다 —
--     클라이언트 세이브(state.game.mine.stages / state.game.ads)에는 남아 있다.
-- =====================================================================

-- 1) P3 에서 새로 만든 함수 제거
drop function if exists public.claim_ad_reward(uuid, text, text, text);
drop function if exists public.submit_mine_stage_run(uuid, text, text, int, int, int, int, boolean);
drop function if exists public.start_mine_stage_run(uuid, text, text);
drop function if exists public.get_mine_tickets(uuid, text);
drop function if exists public._ad_reward_spec(text);

-- 1b) start_mine_run — 적용 전 운영 정의(무한모드 · 입장권 차감 없음)로 원복
CREATE OR REPLACE FUNCTION public.start_mine_run(p_player_id uuid, p_token text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_raw text; v_state jsonb;
begin
  perform public._auth(p_player_id, p_token);
  select state into v_state from public.players where id = p_player_id;
  v_raw := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.mine_sessions(token_hash, player_id, score_bonus, xp_bonus, best_before)
  values (encode(extensions.digest(v_raw, 'sha256'), 'hex'), p_player_id,
          public._mine_acc_bonus(v_state, 11),   -- 점수 보너스: t=11 토파즈 브로치
          public._mine_acc_bonus(v_state, 10),   -- 경험치 보너스: t=10 가넷 귀걸이
          case when (v_state->'game'->'mine'->>'best') ~ '^[0-9]{1,9}$'
               then (v_state->'game'->'mine'->>'best')::int else 0 end);
  return v_raw;
end $function$;
revoke all on function public.start_mine_run(uuid,text) from public;
grant execute on function public.start_mine_run(uuid,text) to anon, authenticated;

-- 2) submit_mine_run — 적용 전 정의(2026-12-25_mine_xp_proportional.sql)로 원복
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
  if not v_flag and v_base > 0 then
    perform public._grant_xp(p_player_id,
      round((v_base / 50.0) * (1 + v_sess.xp_bonus / 100.0), 2), 'mine', v_sess.token_hash);
  end if;
  return v_score;
end $function$;

revoke all on function public.submit_mine_run(uuid,text,text,integer,integer,integer,integer) from public;
grant execute on function public.submit_mine_run(uuid,text,text,integer,integer,integer,integer) to anon, authenticated;

-- 3) _p0_game_keys — 'ads' 뺀 적용 전 정의(2026-12-23_level_rewards_awaken_ticket.sql)로 원복
CREATE OR REPLACE FUNCTION public._p0_game_keys()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select array['awakenTicket','awakening','bgm','buff','coins','coinsEarned','coinsSpent','collectionClaims','collectionCompleted','dollsSold','encounter','featureGuides','foodBuff','found','garden','got','hiddenTitles','lastCoin','machine','mailTitles','mailbox','mine','mute','paco','peakCoins','pity','potatoTotal','pulls','pushMachines','residentTour','sandwichDay','sandwichOrders','sandwichPlays','sandwichShifts','shiftsCompleted','streak','theme','tickets','tries','version','vouchers','wins','wishFountain','wishGuest','wishOwner','workshop','workshopTour','workshopWelcome']::text[]
$function$;

-- 4) P3 새 테이블 제거 (자식 → 부모 순)
drop table if exists public.ad_reward_ledger;
drop table if exists public.mine_stage_runs;
drop table if exists public.mine_stage_claims;
drop table if exists public.mine_stage_progress;
drop table if exists public.mine_stage_defs;
drop table if exists public.mine_ticket_ledger;
drop table if exists public.mine_tickets;
drop table if exists public.mine_ticket_config;

-- 5) mine_sessions 추가 컬럼 2개 제거
alter table public.mine_sessions drop column if exists revived;
alter table public.mine_sessions drop column if exists stage_id;
