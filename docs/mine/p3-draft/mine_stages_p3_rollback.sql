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

-- =====================================================================
-- 🚀 라이브 전환 추가분(2026-12-26) 원복 — 수동 (자동 롤백 아님)
--   docs/mine/p3-draft/mine_stages_p3_live_20261226.sql 로 바뀐 정의를 적용 전으로 되돌린다.
--   (백업: /workspace/work/db-backups/before-mine-stages-live-20261226/functions_before_live_20261226.sql)
--   1) mailbox_messages.reward_mine_tickets 컬럼 제거
--   2) claim_mail_reward · _mailbox_list · submit_mine_stage_run → 적용 전 정의(아래) 로 원복
-- =====================================================================
alter table public.mailbox_messages drop column if exists reward_mine_tickets;

-- (적용 전) claim_mail_reward(uuid,text,bigint) | secdef=True | config=['search_path=public, extensions, pg_temp'] | acl={=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres} | md5=2d36a1a5eb294d1cbc127b71ccbda65d
CREATE OR REPLACE FUNCTION public.claim_mail_reward(p_player_id uuid, p_secret text, p_mail_id bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
declare
  v_row      public.players;
  v_rank     int;
  v_m        record;
  v_claimed  bigint[] := '{}';
  v_add_c    bigint := 0;
  v_add_t    bigint := 0;
  v_furn     text[] := '{}';
  v_titles   jsonb := '{}'::jsonb;
  v_new_tid  text := null;
  v_items    int := 0;
  v_coins    int;
  v_tickets  int;
  v_game     jsonb;
  v_state    jsonb;
  v_myroom   jsonb;
  v_owned    jsonb;
  v_vouch    jsonb;
  v_stock    jsonb := '{}'::jsonb;
  v_got_mat  jsonb := '{}'::jsonb;
  v_seeds    jsonb := '{}'::jsonb;
  v_got_seed jsonb := '{}'::jsonb;
  v_gdn      jsonb;
  v_gtmp     jsonb;
  v_gkey     text;
  v_ws       jsonb;
  v_mail     jsonb;
  v_unread   int;
  v_pending  int;
  v_badge    int;
  v_srv_c    bigint;
  v_srv_t    bigint;
  v_tid      text;
  v_it       jsonb;
  v_key      text;
  v_amt      int;
  v_seed     int;
  v_prev     jsonb;
  v_dolls    text[] := '{}';
  v_did      text;
  v_got      jsonb := '{}'::jsonb;
  v_fnd      jsonb := '{}'::jsonb;
begin
  perform public._auth(p_player_id, p_secret);
  select * into v_row from public.players where id = p_player_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', '로그인이 필요해요'); end if;
  v_rank := public._mail_signup_rank(p_player_id);

  for v_m in
    select m.*
      from public.mailbox_messages m
      left join public.mailbox_claims c on c.mail_id = m.id and c.player_id = p_player_id
     where (p_mail_id is null or m.id = p_mail_id)
       and public._mail_targets(m.target_type, m.target_limit, m.target_nicknames, v_row.nickname_norm, v_rank)
       and (m.expires_at is null or m.expires_at > now())
       and (public._mail_has_reward(m.reward_coins, m.reward_tickets, public._mail_furniture_clean(m.reward_furniture), m.reward_title, m.reward_items) or coalesce(array_length(public._mail_dolls_clean(m.reward_dolls),1),0) > 0)
       and (c.claimed_at is null)
     order by m.created_at, m.id
     for update of m
  loop
    insert into public.mailbox_claims (mail_id, player_id, read_at, claimed_at)
    values (v_m.id, p_player_id, now(), now())
    on conflict (mail_id, player_id)
      do update set claimed_at = now(), read_at = coalesce(public.mailbox_claims.read_at, now())
        where public.mailbox_claims.claimed_at is null;
    get diagnostics v_items = row_count;
    continue when v_items = 0;

    v_claimed := array_append(v_claimed, v_m.id);
    v_add_c := v_add_c + greatest(0, coalesce(v_m.reward_coins, 0));
    v_add_t := v_add_t + greatest(0, coalesce(v_m.reward_tickets, 0));

    if coalesce(array_length(public._mail_furniture_clean(v_m.reward_furniture),1),0) > 0 then
      v_furn := v_furn || public._mail_furniture_clean(v_m.reward_furniture);
    end if;
    /* 🧸 인형 보상 — 이 통의 인형 id 를 모아 두었다가 아래에서 도감·보유에 넣는다 */
    foreach v_did in array public._mail_dolls_clean(v_m.reward_dolls) loop
      v_dolls := v_dolls || v_did;
    end loop;

    v_tid := nullif(lower(btrim(coalesce(v_m.reward_title,''))), '');
    if v_tid is not null and public.title_badge(v_tid) is not null then
      v_titles := jsonb_set(v_titles, array[v_tid], 'true'::jsonb, true);
      if v_new_tid is null and v_row.title_id is null then v_new_tid := v_tid; end if;
    end if;

    /* 재화 — 공방 재료는 workshop.stock, 정원 씨앗은 garden.seeds,
       coins 는 코인으로, 나머지 key 는 지금처럼 game.vouchers 로 */
    for v_it in select e from jsonb_array_elements(public._mail_items_clean(v_m.reward_items)) e loop
      v_key := v_it->>'key';
      v_amt := greatest(1, public._mail_int(v_it->>'amount'))::int;
      v_seed := public._mail_seed_id(v_key);
      if v_key = 'coins' then
        v_add_c := v_add_c + v_amt;
      elsif v_key in ('cotton','thread','cloth','button','wood','fabric','paint','parts','gem','piece') then
        v_stock := jsonb_set(v_stock, array[v_key],
          to_jsonb(public._mail_int(v_stock->>v_key) + v_amt), true);
        v_got_mat := jsonb_set(v_got_mat, array[v_key],
          to_jsonb(public._mail_int(v_got_mat->>v_key) + v_amt), true);
      elsif v_seed is not null then
        v_seeds := jsonb_set(v_seeds, array[v_seed::text],
          to_jsonb(public._mail_int(v_seeds->>v_seed::text) + v_amt), true);
        v_got_seed := jsonb_set(v_got_seed, array[v_seed::text],
          to_jsonb(public._mail_int(v_got_seed->>v_seed::text) + v_amt), true);
      else
        v_prev := coalesce(v_vouch->v_key, '{}'::jsonb);
        v_vouch := jsonb_set(coalesce(v_vouch, '{}'::jsonb), array[v_key], jsonb_build_object(
          'amount', public._mail_int(v_prev->>'amount') + v_amt,
          'name', coalesce(nullif(v_prev->>'name',''), v_it->>'name'),
          'icon', coalesce(nullif(v_prev->>'icon',''), v_it->>'icon')
        ), true);
      end if;
    end loop;
  end loop;

  if coalesce(array_length(v_claimed,1),0) = 0 then
    v_mail := public._mailbox_list(p_player_id, v_row.nickname_norm, v_rank);
    select count(*) filter (where (e->>'read_at') is null),
           count(*) filter (where coalesce((e->>'has_reward')::boolean, false)
                              and not coalesce((e->>'claimed')::boolean, false)),
           count(*) filter (where (e->>'read_at') is null
                              or (coalesce((e->>'has_reward')::boolean, false)
                                  and not coalesce((e->>'claimed')::boolean, false)))
      into v_unread, v_pending, v_badge
      from jsonb_array_elements(v_mail) e;
    return jsonb_build_object(
      'ok', true, 'nothing', true, 'claimed', '[]'::jsonb,
      'mail', v_mail, 'vouchers', public._mail_vouchers(v_row.state),
      'unread', coalesce(v_unread,0), 'pending', coalesce(v_pending,0),
      'badge', coalesce(v_badge,0),
      'player', public._player_json(v_row),
      'credits', jsonb_build_object(
        'coins',  public._mail_int(v_row.state#>>'{game,mailbox,coinCredits}'),
        'tickets',public._mail_int(v_row.state#>>'{game,mailbox,ticketCredits}')),
      'serverNow', (extract(epoch from clock_timestamp()) * 1000)::bigint
    );
  end if;

  v_coins   := v_row.coins   + v_add_c::int;
  v_tickets := v_row.tickets + v_add_t::int;
  v_srv_c   := public._mail_int(v_row.state#>>'{game,mailbox,coinCredits}')   + v_add_c;
  v_srv_t   := public._mail_int(v_row.state#>>'{game,mailbox,ticketCredits}') + v_add_t;

  v_state := coalesce(v_row.state, '{}'::jsonb);

  v_game := coalesce(v_state->'game', '{}'::jsonb) || jsonb_build_object(
              'coins', v_coins,
              'tickets', v_tickets,
              'coinsEarned', public._mail_int(v_state#>>'{game,coinsEarned}') + v_add_c,
              'peakCoins', greatest(public._mail_int(v_state#>>'{game,peakCoins}'), v_coins),
              'mailbox', jsonb_build_object('coinCredits', v_srv_c, 'ticketCredits', v_srv_t));
  if v_titles <> '{}'::jsonb then
    v_game := jsonb_set(v_game, '{mailTitles}',
      coalesce(v_game->'mailTitles', '{}'::jsonb) || v_titles, true);
  end if;
  if v_vouch is not null and v_vouch <> '{}'::jsonb then
    v_game := jsonb_set(v_game, '{vouchers}', v_vouch, true);
  end if;
  /* 🧸 우편 인형 — 보유(got) +1, 도감(found) = true */
  if coalesce(array_length(v_dolls,1),0) > 0 then
    v_got := public._obj_only(v_game->'got');
    v_fnd := public._obj_only(v_game->'found');
    foreach v_did in array v_dolls loop
      v_got := jsonb_set(v_got, array[v_did], to_jsonb(public._mail_int(v_got->>v_did) + 1), true);
      v_fnd := jsonb_set(v_fnd, array[v_did], 'true'::jsonb, true);
    end loop;
    v_game := jsonb_set(v_game, '{got}', v_got, true);
    v_game := jsonb_set(v_game, '{found}', v_fnd, true);
  end if;

  /* 공방 재료 — workshop.stock 에 '더하고' revision 을 올린다
     (기기의 '보유량이 바뀌었어요' 검사 통과 · 이미 있던 수량에 합산) */
  if v_stock <> '{}'::jsonb then
    v_ws := case when jsonb_typeof(v_game->'workshop') = 'object'
                 then v_game->'workshop' else '{}'::jsonb end;
    v_gtmp := case when jsonb_typeof(v_ws->'stock') = 'object'
                   then v_ws->'stock' else '{}'::jsonb end;
    for v_gkey in select jsonb_object_keys(v_stock) loop
      v_gtmp := jsonb_set(v_gtmp, array[v_gkey],
        to_jsonb(public._mail_int(v_gtmp->>v_gkey) + public._mail_int(v_stock->>v_gkey)), true);
    end loop;
    v_ws := v_ws || jsonb_build_object(
      'stock', v_gtmp,
      'revision', public._mail_int(v_ws->>'revision') + 1);
    if not (v_ws ? 'plans')   then v_ws := jsonb_set(v_ws, '{plans}',   '{}'::jsonb); end if;
    if not (v_ws ? 'locked')  then v_ws := jsonb_set(v_ws, '{locked}',  '{}'::jsonb); end if;
    if not (v_ws ? 'crafted') then v_ws := jsonb_set(v_ws, '{crafted}', '{}'::jsonb); end if;
    if not (v_ws ? 'stock')   then v_ws := jsonb_set(v_ws, '{stock}',   '{}'::jsonb); end if;
    if not (v_ws ? 'gift')    then v_ws := jsonb_set(v_ws, '{gift}',    '-1'::jsonb); end if;
    v_game := jsonb_set(v_game, '{workshop}', v_ws, true);
  end if;

  /* 정원 씨앗 — garden.seeds[1..4] 에 더하고 revision 을 올린다 */
  if v_seeds <> '{}'::jsonb then
    v_gdn := case when jsonb_typeof(v_game->'garden') = 'object'
                  then v_game->'garden' else '{}'::jsonb end;
    v_gtmp := case when jsonb_typeof(v_gdn->'seeds') = 'object'
                   then v_gdn->'seeds' else '{}'::jsonb end;
    for v_gkey in select jsonb_object_keys(v_seeds) loop
      v_gtmp := jsonb_set(v_gtmp, array[v_gkey],
        to_jsonb(public._mail_int(v_gtmp->>v_gkey) + public._mail_int(v_seeds->>v_gkey)), true);
    end loop;
    v_gdn := v_gdn || jsonb_build_object(
      'seeds', v_gtmp,
      'revision', public._mail_int(v_gdn->>'revision') + 1);
    v_game := jsonb_set(v_game, '{garden}', v_gdn, true);
  end if;

  v_state := jsonb_set(v_state, '{game}', v_game, true);

  if coalesce(array_length(v_furn,1),0) > 0 then
    v_myroom := case when jsonb_typeof(v_state->'myroom') = 'object'
                     then v_state->'myroom' else '{}'::jsonb end;
    v_owned  := coalesce(v_myroom->'owned', '{}'::jsonb);
    foreach v_tid in array v_furn loop
      if v_tid ~ '^[a-z0-9_]{1,40}$' then
        v_owned := jsonb_set(v_owned, array[v_tid], 'true'::jsonb, true);
      end if;
    end loop;
    v_myroom := jsonb_set(v_myroom, '{owned}', v_owned, true);
    v_state  := jsonb_set(v_state, '{myroom}', v_myroom, true);
  end if;

  update public.players
     set coins    = greatest(0, least(v_coins,   1000000000)),
         tickets  = greatest(0, least(v_tickets, 1000000)),
         title_id = coalesce(v_new_tid, title_id),
         state    = v_state,
         save_seq = save_seq + 1
   where id = p_player_id
   returning * into v_row;

  v_mail := public._mailbox_list(p_player_id, v_row.nickname_norm, v_rank);
  select count(*) filter (where (e->>'read_at') is null),
         count(*) filter (where coalesce((e->>'has_reward')::boolean, false)
                            and not coalesce((e->>'claimed')::boolean, false)),
         count(*) filter (where (e->>'read_at') is null
                            or (coalesce((e->>'has_reward')::boolean, false)
                                and not coalesce((e->>'claimed')::boolean, false)))
    into v_unread, v_pending, v_badge
    from jsonb_array_elements(v_mail) e;

  return jsonb_build_object(
    'ok', true,
    'claimed', to_jsonb(v_claimed),
    'rewards', jsonb_build_object(
      'coins', v_add_c, 'tickets', v_add_t,
      'furniture', to_jsonb(v_furn), 'title', v_new_tid,
      'items', v_got_mat, 'seeds', v_got_seed, 'dolls', to_jsonb(v_dolls)),
    'credits', jsonb_build_object('coins', v_srv_c, 'tickets', v_srv_t),
    'vouchers', public._mail_vouchers(v_row.state),
    'mail', v_mail,
    'unread', coalesce(v_unread,0),
    'pending', coalesce(v_pending,0),
    'badge', coalesce(v_badge,0),
    'player', public._player_json(v_row),
    'save_seq', v_row.save_seq,
    'serverNow', (extract(epoch from clock_timestamp()) * 1000)::bigint
  );
exception when others then
  return jsonb_build_object('ok', false, 'error', '보상을 받지 못했어요 · 잠시 후 다시 시도해 주세요');
end
$function$

-- (적용 전) _mailbox_list(uuid,text,integer) | secdef=True | config=['search_path=public, pg_temp'] | acl={postgres=X/postgres,service_role=X/postgres} | md5=83f2ce3e59103b7a198df8a0f5cd76ca
CREATE OR REPLACE FUNCTION public._mailbox_list(p_player_id uuid, p_norm text, p_rank integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', m.id,
           'title', m.title,
           'body', m.body,
           'reward_coins', m.reward_coins,
           'reward_tickets', m.reward_tickets,
           'reward_furniture', to_jsonb(public._mail_furniture_clean(m.reward_furniture)),
           'reward_title', m.reward_title,
           'reward_title_badge', public.title_badge(m.reward_title),
           'reward_items', m.reward_items,
           'reward_dolls', to_jsonb(public._mail_dolls_clean(m.reward_dolls)),
           'has_reward', (public._mail_has_reward(m.reward_coins, m.reward_tickets, public._mail_furniture_clean(m.reward_furniture), m.reward_title, m.reward_items) or coalesce(array_length(public._mail_dolls_clean(m.reward_dolls),1),0) > 0),
           'created_at', m.created_at,
           'expires_at', m.expires_at,
           'read_at', c.read_at,
           'claimed_at', c.claimed_at,
           'claimed', (c.claimed_at is not null)
         ) order by m.created_at desc, m.id desc), '[]'::jsonb)
    from public.mailbox_messages m
    left join public.mailbox_claims c
      on c.mail_id = m.id and c.player_id = p_player_id
   where public._mail_targets(m.target_type, m.target_limit, m.target_nicknames, p_norm, p_rank)
     and (m.expires_at is null or m.expires_at > now())
     and not (
       (c.claimed_at is not null and c.claimed_at < now() - interval '7 days')
       or (not (public._mail_has_reward(m.reward_coins, m.reward_tickets, public._mail_furniture_clean(m.reward_furniture), m.reward_title, m.reward_items) or coalesce(array_length(public._mail_dolls_clean(m.reward_dolls),1),0) > 0)
           and c.read_at is not null and c.read_at < now() - interval '7 days')
     )
$function$

-- (적용 전) submit_mine_stage_run(uuid,text,text,integer,integer,integer,integer,boolean) | secdef=True | config=['search_path=public, extensions'] | acl={postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres} | md5=90acfb88d78ac4e7887e79f133814a83
CREATE OR REPLACE FUNCTION public.submit_mine_stage_run(p_player_id uuid, p_token text, p_session_token text, p_depth integer, p_ore integer, p_rainbow integer, p_relic integer, p_revived boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
end $function$
