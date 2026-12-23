-- =========================================================
-- 2026-12-23 — 신규 광산 장신구 2종 (ACC[10] 가넷 귀걸이 · ACC[11] 토파즈 브로치)
--   · ACC[10] 가넷 귀걸이  = 광산 경험치 +2~12%  → start_mine_run.xp_bonus    (_mine_acc_bonus(state, 10))
--   · ACC[11] 토파즈 브로치 = 광산 점수   +2~12%  → start_mine_run.score_bonus (_mine_acc_bonus(state, 11))
--   · 2026-12-23_level_mine_score_draft.sql 초안은 10=점수 · 11=경험치로 잡혀 있었다.
--     시은 님 승인 최종 스펙(가넷 귀걸이=경험치=10 · 토파즈 브로치=점수=11)에 맞춰
--     start_mine_run 의 매핑만 11=점수 · 10=경험치로 바꾼다.
--   · _mine_acc_bonus(p_state, p_type) 는 인덱스를 인자로 받으므로 본문 변경 없음.
--     (출전 party 3마리 × t=10/11 장착분, 2/4/6/8/10/12%, 감쇠 100/60/40%, 최대 24)
--     mine_runs.score_bonus check (0~24) 도 그대로 만족한다.
--   · save_player 는 game.mine 키를 통째로 허용(_p0_game_keys)하고 items.t 화이트리스트가 없어
--     t=10/11 아이템 저장은 이미 허용된다(변경 없음).
--   · 기존 players 데이터는 건드리지 않는다(함수 정의 교체만).
-- =========================================================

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
          public._mine_acc_bonus(v_state, 11),   -- 점수 보너스: t=11 토파즈 브로치
          public._mine_acc_bonus(v_state, 10),   -- 경험치 보너스: t=10 가넷 귀걸이
          case when (v_state->'game'->'mine'->>'best') ~ '^[0-9]{1,9}$'
               then (v_state->'game'->'mine'->>'best')::int else 0 end);
  return v_raw;
end $$;

revoke all on function public.start_mine_run(uuid,text) from public;
grant execute on function public.start_mine_run(uuid,text) to anon, authenticated;
