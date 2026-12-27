-- =========================================================
-- 2026-12-27 — 서버 강제 코인 리셋(resetEpoch) · cloud.js?v=CoinReset1
--   · players.state._coinResetEpoch (서버 전용 최상위 키) 가 클라가 보낸 p_state._coinResetEpoch 보다 크면
--       그 기기는 리셋 전(부풀려진) 로컬 코인·최고 코인을 들고 있다고 보고, 이 저장에서
--       coins · state.game.coins · state.game.peakCoins · state._sec 를 클라 값으로 덮지 않고 서버 값 그대로 유지한다.
--   · 서버 _coinResetEpoch 는 항상 서버 값만 남긴다(클라 값으로 낮추거나 올리지 않는다). 0인 일반 유저는 키 자체가 없다.
--   · 강제 리셋 저장에서는 코인·티켓 증가를 받지 않는다(티켓은 클라가 쓴 만큼만 감소). 통계 coinsEarned·coinsSpent 등 기존 규칙 유지.
--   · 응답에 coin_reset_epoch(서버 epoch) · coin_reset(이번 저장에 강제 리셋을 적용했는지)를 추가한다(기존 키는 그대로).
--   · 라이브 public.save_player 전체 정의(2026-12-27 도감 해금 XP 자동 지급 포함)를 그대로 보존하고 resetEpoch 블록만 넣는다.
--   · 시그니처 · SECURITY DEFINER · search_path · ACL 유지 (CREATE OR REPLACE). DML 없음(랭크·플레이어 데이터 무변경).
-- =========================================================

CREATE OR REPLACE FUNCTION public.save_player(p_player_id uuid, p_secret text, p_coins integer DEFAULT NULL::integer, p_tickets integer DEFAULT NULL::integer, p_state jsonb DEFAULT NULL::jsonb, p_base_seq bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
declare
  v_row public.players;
  v_in_wish jsonb;
  v_srv_wish jsonb;
  v_coins bigint;
  v_tickets bigint;
  v_game jsonb;
  v_state jsonb;
  v_myroom jsonb;
  v_got jsonb;
  v_srv_got jsonb;
  v_myroom_owned jsonb;
  v_srv_owned jsonb;
  v_srv_mail jsonb;
  v_garden jsonb;
  v_srv_garden jsonb;
  v_srv_ws jsonb;
  v_ws jsonb;
  v_in_mail jsonb;
  v_doll text;
  v_stat text;
  v_unlock_doll text;
  v_unlock_xp integer;
  v_unlock_granted boolean := false;
  v_wish_dolls text[] := public._wish_doll_ids() || public._keepsake_doll_ids();
  /* ── P0 보안 변수 ── */
  v_is_mayor boolean;
  v_r4_open boolean;
  v_k text;
  v_val jsonb;
  v_obj jsonb;
  v_game_keys text[] := public._p0_game_keys();
  v_myroom_keys text[] := public._p0_myroom_keys();
  v_hidden_keys text[] := public._p0_hidden_state_keys();
  v_hidden_ids text[] := public._p0_hidden_title_ids();
  v_col_ids text[] := public._p0_collection_ids();
  v_doll_ids text[] := public._p0_doll_ids();
  v_wish_coin_delta bigint;
  v_mail_coin_delta bigint;
  v_wish_ticket_delta bigint;
  v_mail_ticket_delta bigint;
  v_client_coin_raw bigint := 0;
  v_client_ticket_inc bigint := 0;
  v_coin_cap constant numeric := 5000;   /* 버킷 상한 — 도감 수집 보상 전부(≈1,970) + 실제 플레이 8~9분분 */
  v_coin_rate constant numeric := 15;    /* 초당 보충 코인 — 정상 최대(≈9코인/초)보다 넉넉, 시간당 54,000 */
  v_ticket_min_price constant numeric := 18;  /* 35코인 티켓의 최대 50% 할인가 */
  v_sec jsonb;
  v_bucket numeric := 5000;
  v_sec_ts numeric;
  v_now numeric := extract(epoch from now());
  v_allow_coins numeric;
  v_allow_tickets numeric;
  v_coin_clamped boolean := false;
  v_ticket_clamped boolean := false;
  /* ── 🛡 서버 강제 코인 리셋(resetEpoch, 2026-12-27) ── */
  v_srv_epoch integer := 0;
  v_cli_epoch integer := 0;
  v_force_coin boolean := false;
begin
  perform public._auth(p_player_id, p_secret);
  select * into v_row from public.players where id = p_player_id for update;

  /* 🛡 서버 강제 코인 리셋(resetEpoch) — 서버 state._coinResetEpoch 가 이 기기가 알려 온 값(p_state._coinResetEpoch)보다
     크면, 그 기기는 리셋 전(부풀려진) 로컬 코인·최고 코인을 들고 있다는 뜻이다.
     · 그런 저장에서는 coins · state.game.coins · state.game.peakCoins · state._sec 를 클라 값으로 덮지 않고 서버 값 그대로 유지한다.
     · 서버 _coinResetEpoch 는 항상 서버 값만 남긴다(클라 값으로 낮추거나 올리지 않는다).
     · 두 값이 모두 0인 일반 유저는 아래 어느 분기도 타지 않아 기존 동작과 완전히 같다. */
  if jsonb_typeof(v_row.state) = 'object' and (v_row.state->>'_coinResetEpoch') ~ '^[0-9]{1,9}$' then
    v_srv_epoch := (v_row.state->>'_coinResetEpoch')::int;
  end if;
  if p_state is not null and jsonb_typeof(p_state) = 'object' then
    v_cli_epoch := greatest(
      case when (p_state->>'_coinResetEpoch') ~ '^[0-9]{1,9}$' then (p_state->>'_coinResetEpoch')::int else 0 end,
      case when (p_state->'game'->>'_coinResetEpoch') ~ '^[0-9]{1,9}$' then (p_state->'game'->>'_coinResetEpoch')::int else 0 end);
  end if;
  v_force_coin := v_srv_epoch > 0 and v_srv_epoch > v_cli_epoch;

  /* 🔒 낙관적 동시성 제어 — 클라가 마지막으로 받은 save_seq(p_base_seq)가
     지금 서버의 save_seq와 다르면 다른 기기가 그사이 저장했다는 뜻이다.
     절대 덮어쓰지 않고 최신 상태와 conflict 를 돌려준다.
     (p_base_seq 가 null 인 옛 앱 클라이언트만 아래의 revision 가드로 보호한다) */
  if p_base_seq is not null and p_base_seq <> v_row.save_seq then
    return jsonb_build_object(
      'ok', false,
      'conflict', true,
      'server_seq', v_row.save_seq,
      'save_seq', v_row.save_seq,
      'coin_reset_epoch', v_srv_epoch,
      'player', public._player_json(v_row),
      'coupons_used', (select count(*) from public.coupon_redemptions r where r.player_id = p_player_id)
    );
  end if;

  v_is_mayor := public._is_mayor(v_row.nickname_norm);
  v_r4_open := now() >= timestamptz '2027-01-01 00:00:00+09';

  /* 🛡 P0 — 오픈 전 시즌 인형(lmd_*) 획득 기록 증가 거부.
     · 서버 시각(KST) 기준 2027-01-01 00:00 전에는 일반 계정의 lmd_* got/found/각성/수집 증가를 거부한다.
     · 클로타운 시장 계정은 선공개 검수 예외 — 기존 R4 보유 기록은 그대로 보존한다.
     · 서버에 이미 있던 값보다 늘어날 때만 거부하므로 보유 기록 자체는 지워지지 않는다. */
  if not v_is_mayor and not v_r4_open
     and p_state is not null and jsonb_typeof(p_state) = 'object'
     and jsonb_typeof(p_state->'game') = 'object' then
    if exists (
      select 1 from jsonb_each(public._obj_only(p_state->'game'->'got')) e(k, v)
       where left(e.k, 4) = 'lmd_'
         and public._mail_int(e.v #>> '{}') > public._mail_int(v_row.state->'game'->'got'->>e.k)
    ) or exists (
      select 1 from jsonb_each(public._obj_only(p_state->'game'->'found')) e(k, v)
       where left(e.k, 4) = 'lmd_'
         and lower(coalesce(e.v #>> '{}', '')) in ('true','t','1')
         and lower(coalesce(v_row.state->'game'->'found'->>e.k, '')) not in ('true','t','1')
    ) or exists (
      select 1 from jsonb_each(public._obj_only(p_state->'game'->'awakening')) e(k, v)
       where left(e.k, 4) = 'lmd_'
         and public._mail_int(e.v #>> '{}') > public._mail_int(v_row.state->'game'->'awakening'->>e.k)
    ) or exists (
      select 1 from jsonb_each(public._obj_only(p_state->'game'->'collectionClaims')) e(k, v)
       where e.k = 'machine:lost_mitten_desk'
         and (not (public._obj_only(v_row.state->'game'->'collectionClaims') ? e.k)
              or public._mail_int(e.v #>> '{}') <> public._mail_int(v_row.state->'game'->'collectionClaims'->>e.k))
    ) or exists (
      select 1 from jsonb_each(public._obj_only(p_state->'game'->'collectionCompleted')) e(k, v)
       where e.k = 'machine:lost_mitten_desk'
         and lower(coalesce(e.v #>> '{}', '')) in ('true','t','1')
         and lower(coalesce(v_row.state->'game'->'collectionCompleted'->>e.k, '')) not in ('true','t','1')
    ) then
      return jsonb_build_object('ok', false, 'season_locked', true,
        'error', '아직 열리지 않은 시즌 인형이에요');
    end if;
  end if;

  v_srv_wish := public._wish_state(v_row.state);

  /* 이 계정의 세이브에 담긴 소원 스냅숏 — 다른 계정(게스트) 기록은 세지 않는다 */
  if p_state is not null and jsonb_typeof(p_state) = 'object' and p_state ? 'game'
     and (p_state#>>'{game,wishOwner}') = p_player_id::text then
    v_in_wish := public._wish_state(p_state);
  else
    v_in_wish := public._wish_state('{}'::jsonb);
  end if;

  /* 우편 보상 누계 — 기기가 아직 반영하지 않은 차액만 더한다.
     (기기는 claim 응답을 받을 때 state.game.mailbox 에 누계를 적어 두므로,
      그 값과 서버 누계의 차이가 곧 '이 기기가 아직 못 받은 몫'이다.
      소원(wishOwner)과 달리 계정 표시가 없어도 되는 이유: save_player 는 항상
      로그인한 계정의 세이브로만 호출되고, 로그인 직후에는 클라우드 상태로 덮어쓴다.) */
  v_srv_mail := jsonb_build_object(
    'coinCredits',   public._mail_int(v_row.state#>>'{game,mailbox,coinCredits}'),
    'ticketCredits', public._mail_int(v_row.state#>>'{game,mailbox,ticketCredits}'));
  if p_state is not null and jsonb_typeof(p_state) = 'object' then
    v_in_mail := jsonb_build_object(
      'coinCredits',   least(public._mail_int(p_state#>>'{game,mailbox,coinCredits}'),   public._mail_int(v_srv_mail->>'coinCredits')),
      'ticketCredits', least(public._mail_int(p_state#>>'{game,mailbox,ticketCredits}'), public._mail_int(v_srv_mail->>'ticketCredits')));
  else
    v_in_mail := jsonb_build_object('coinCredits', 0, 'ticketCredits', 0);
  end if;

  v_wish_coin_delta   := greatest(0, public._wish_int(v_srv_wish->>'coinCredits')   - public._wish_int(v_in_wish->>'coinCredits'));
  v_mail_coin_delta   := greatest(0, public._mail_int(v_srv_mail->>'coinCredits')   - public._mail_int(v_in_mail->>'coinCredits'));
  v_wish_ticket_delta := greatest(0, public._wish_int(v_srv_wish->>'ticketCredits') - public._wish_int(v_in_wish->>'ticketCredits'));
  v_mail_ticket_delta := greatest(0, public._mail_int(v_srv_mail->>'ticketCredits') - public._mail_int(v_in_mail->>'ticketCredits'));

  if v_force_coin then
    /* 🛡 강제 코인 리셋 — 리셋 전 로컬 지갑은 받지 않는다. 서버 코인은 그대로 두고,
       티켓은 클라가 쓴 만큼만 줄어들고 늘어난 값은 버린다(코인 증가가 없으니 버킷 차감도 없다). */
    v_coins := v_row.coins;
    v_tickets := case when p_tickets is null then v_row.tickets
                      else greatest(0, least(least(p_tickets, 1000000), v_row.tickets)) end;
  else
    v_coins   := case when p_coins   is null then v_row.coins
                      else greatest(0, least(p_coins,   1000000000)) end;
    v_tickets := case when p_tickets is null then v_row.tickets
                      else greatest(0, least(p_tickets, 1000000)) end;
    /* 서버가 확정한 소원·우편 지급을 아직 반영하지 않은 기기의 세이브라면 그 차액을 더한다 */
    if p_coins is not null then
      v_client_coin_raw := v_coins::bigint - v_row.coins::bigint;
      v_coins := v_coins + v_wish_coin_delta + v_mail_coin_delta;
    end if;
    if p_tickets is not null then
      v_client_ticket_inc := v_tickets::bigint - v_row.tickets::bigint;
      v_tickets := v_tickets + v_wish_ticket_delta + v_mail_ticket_delta;
    end if;
  end if;

  /* 🛡 P0 — 코인 증가 속도 제한(서버 저장 토큰 버킷 state._sec). 서버 지급 차액은 위에서 따로 더했고,
     여기서는 클라이언트가 보고한 증가분만 자른다. 버킷은 차감 전 상태를 서버에만 남긴다. */
  v_sec := case when jsonb_typeof(v_row.state->'_sec') = 'object' then v_row.state->'_sec' else '{}'::jsonb end;
  v_bucket := case when (v_sec->>'coins') ~ '^[0-9]+(\.[0-9]+)?$' then (v_sec->>'coins')::numeric else v_coin_cap end;
  v_sec_ts := case when (v_sec->>'ts') ~ '^[0-9]+(\.[0-9]+)?$' then (v_sec->>'ts')::numeric else v_now end;
  if v_now > v_sec_ts then
    v_bucket := least(v_coin_cap, v_bucket + (v_now - v_sec_ts) * v_coin_rate);
  end if;
  v_bucket := greatest(0, least(v_coin_cap, v_bucket));

  if p_coins is not null and v_client_coin_raw > 0 then
    v_allow_coins := floor(v_bucket);
    if v_client_coin_raw > v_allow_coins then
      v_coin_clamped := true;
      v_coins := v_coins - (v_client_coin_raw - v_allow_coins);
    end if;
    v_bucket := greatest(0, v_bucket - least(v_client_coin_raw, v_allow_coins));
  end if;

  if p_tickets is not null and v_client_ticket_inc > 0 then
    /* 클라이언트에서 늘어난 티켓은 상점 구매로만 가능 — 코인 소비액 / 최저 단가(18코인)까지만 허용 */
    v_allow_tickets := floor(greatest(0, -v_client_coin_raw) / v_ticket_min_price);
    if v_client_ticket_inc > v_allow_tickets then
      v_ticket_clamped := true;
      v_tickets := v_tickets - (v_client_ticket_inc - v_allow_tickets);
    end if;
  end if;

  v_coins := least(greatest(0, v_coins), 1000000000);
  v_tickets := least(greatest(0, v_tickets), 1000000);

  /* 🛡 P0 — 상태 키 화이트리스트: 알려진 최상위 키만 받는다 */
  if p_state is not null and jsonb_typeof(p_state) = 'object' then
    v_state := (select coalesce(jsonb_object_agg(e.k, e.v), '{}'::jsonb)
                  from jsonb_each(p_state) e(k, v)
                 where e.k in ('game', 'myroom', 'onboarding_completed'));
  else
    v_state := coalesce(v_row.state, '{}'::jsonb);
  end if;

  /* 들어온 게임 상태가 없거나 비었으면 서버 상태를 지킨다(빈 세이브로 덮어쓰기 방지) */
  if jsonb_typeof(v_state->'game') = 'object' and v_state->'game' <> '{}'::jsonb then
    v_game := (select coalesce(jsonb_object_agg(e.k, e.v), '{}'::jsonb)
                 from jsonb_each(v_state->'game') e(k, v)
                where e.k = any(v_game_keys));
    if v_game = '{}'::jsonb then
      v_game := coalesce(nullif(v_row.state->'game', 'null'::jsonb), '{}'::jsonb);
    end if;
  else
    v_game := coalesce(nullif(v_row.state->'game', 'null'::jsonb), '{}'::jsonb);
  end if;

  /* 🛡 P0 — 보유 키 화이트리스트: 인형(got/found/awakening)·수집·우편 칭호·히든 칭호·가구(owned) */
  v_obj := '{}'::jsonb;
  for v_k, v_val in select e.k, e.v from jsonb_each(public._obj_only(v_game->'got')) e(k, v) loop
    continue when not (v_k = any(v_doll_ids));
    continue when left(v_k, 4) = 'lmd_' and not (v_is_mayor or v_r4_open);
    v_obj := jsonb_set(v_obj, array[v_k],
      to_jsonb(greatest(0, least(public._mail_int(v_val #>> '{}'), 1000000))), true);
  end loop;
  for v_k, v_val in select e.k, e.v from jsonb_each(public._obj_only(v_row.state->'game'->'got')) e(k, v) loop
    if left(v_k, 4) = 'lmd_' and not (v_obj ? v_k) then
      v_obj := jsonb_set(v_obj, array[v_k], to_jsonb(public._mail_int(v_val #>> '{}')), true);
    end if;
  end loop;
  v_game := jsonb_set(v_game, '{got}', v_obj, true);

  v_obj := '{}'::jsonb;
  for v_k, v_val in select e.k, e.v from jsonb_each(public._obj_only(v_game->'found')) e(k, v) loop
    continue when not (v_k = any(v_doll_ids));
    continue when left(v_k, 4) = 'lmd_' and not (v_is_mayor or v_r4_open)
                 and not (public._obj_only(v_row.state->'game'->'found') ? v_k);
    if lower(coalesce(v_val #>> '{}', '')) in ('true','t','1') then
      v_obj := jsonb_set(v_obj, array[v_k], 'true'::jsonb, true);
    end if;
  end loop;
  v_game := jsonb_set(v_game, '{found}', v_obj, true);

  if jsonb_typeof(v_game->'awakening') = 'object' then
    v_obj := '{}'::jsonb;
    for v_k, v_val in select e.k, e.v from jsonb_each(v_game->'awakening') e(k, v) loop
      continue when not (v_k = any(v_doll_ids));
      continue when left(v_k, 4) = 'lmd_' and not (v_is_mayor or v_r4_open);
      v_obj := jsonb_set(v_obj, array[v_k],
        to_jsonb(greatest(0, least(public._mail_int(v_val #>> '{}'), 99))), true);
    end loop;
    v_game := jsonb_set(v_game, '{awakening}', v_obj, true);
  elsif v_game ? 'awakening' and jsonb_typeof(v_game->'awakening') <> 'null' then
    v_game := jsonb_set(v_game, '{awakening}', 'null'::jsonb, true);
  end if;

  if jsonb_typeof(v_game->'collectionClaims') = 'object' then
    v_obj := '{}'::jsonb;
    for v_k, v_val in select e.k, e.v from jsonb_each(v_game->'collectionClaims') e(k, v) loop
      continue when not (v_k = any(v_col_ids));
      continue when v_k = 'machine:lost_mitten_desk' and not (v_is_mayor or v_r4_open);
      v_obj := jsonb_set(v_obj, array[v_k],
        to_jsonb(greatest(0, least(public._mail_int(v_val #>> '{}'), 1000))), true);
    end loop;
    v_game := jsonb_set(v_game, '{collectionClaims}', v_obj, true);
  end if;

  if jsonb_typeof(v_game->'collectionCompleted') = 'object' then
    v_obj := '{}'::jsonb;
    for v_k, v_val in select e.k, e.v from jsonb_each(v_game->'collectionCompleted') e(k, v) loop
      continue when not (v_k = any(v_col_ids));
      continue when v_k = 'machine:lost_mitten_desk' and not (v_is_mayor or v_r4_open);
      if lower(coalesce(v_val #>> '{}', '')) in ('true','t','1') then
        v_obj := jsonb_set(v_obj, array[v_k], 'true'::jsonb, true);
      end if;
    end loop;
    v_game := jsonb_set(v_game, '{collectionCompleted}', v_obj, true);
  end if;

  if jsonb_typeof(v_game->'mailTitles') = 'object' then
    v_obj := '{}'::jsonb;
    for v_k, v_val in select e.k, e.v from jsonb_each(v_game->'mailTitles') e(k, v) loop
      /* 레벨 마일스톤 칭호(level_*)는 서버 claim_level_rewards 만 적는다 — 클라 입력은 버리고 서버 값 합집합으로 남긴다 */
      continue when left(lower(btrim(v_k)), 6) = 'level_';
      if public.title_badge(v_k) is not null
         and lower(coalesce(v_val #>> '{}', '')) in ('true','t','1') then
        v_obj := jsonb_set(v_obj, array[lower(btrim(v_k))], 'true'::jsonb, true);
      end if;
    end loop;
    v_game := jsonb_set(v_game, '{mailTitles}', v_obj, true);
  end if;

  if jsonb_typeof(v_game->'hiddenTitles') = 'object' then
    v_obj := '{}'::jsonb;
    for v_k, v_val in select e.k, e.v from jsonb_each(v_game->'hiddenTitles') e(k, v) loop
      continue when not (v_k = any(v_hidden_keys));
      if v_k = 'unlocked' then
        v_obj := jsonb_set(v_obj, '{unlocked}', (
          select coalesce(jsonb_object_agg(u.k, 'true'::jsonb), '{}'::jsonb)
            from jsonb_each(public._obj_only(v_val)) u(k, v)
           where u.k = any(v_hidden_ids)
             and lower(coalesce(u.v #>> '{}', '')) in ('true','t','1')), true);
      elsif v_k = 'nights' then
        v_obj := jsonb_set(v_obj, '{nights}', (
          select coalesce(jsonb_object_agg(n.k, 'true'::jsonb), '{}'::jsonb)
            from jsonb_each(public._obj_only(v_val)) n(k, v)
           where n.k ~ '^[0-9]{1,6}$'
             and lower(coalesce(n.v #>> '{}', '')) in ('true','t','1')), true);
      else
        v_obj := jsonb_set(v_obj, array[v_k], v_val, true);
      end if;
    end loop;
    v_game := jsonb_set(v_game, '{hiddenTitles}', v_obj, true);
  end if;

  if jsonb_typeof(v_state->'myroom') = 'object' then
    v_obj := (select coalesce(jsonb_object_agg(e.k, e.v), '{}'::jsonb)
                from jsonb_each(v_state->'myroom') e(k, v)
               where e.k = any(v_myroom_keys));
    if jsonb_typeof(v_obj->'owned') = 'object' then
      v_obj := jsonb_set(v_obj, '{owned}', (
        select coalesce(jsonb_object_agg(o.k, 'true'::jsonb), '{}'::jsonb)
          from jsonb_each(v_obj->'owned') o(k, v)
         where o.k = any(public._p0_furniture_ids())
           and lower(coalesce(o.v #>> '{}', '')) in ('true','t','1')), true);
    end if;
    v_state := jsonb_set(v_state, '{myroom}', v_obj, true);
  end if;

    /* 도감 최초 획득(found): 줄어들지 않는 기록 — 서버와 합집합 (객체끼리만) */
    v_game := jsonb_set(v_game, '{found}',
      public._obj_only(v_row.state->'game'->'found') || public._obj_only(v_game->'found'), true);
    /* 수집 보상 수령/완성 기록도 합집합 */
    v_game := jsonb_set(v_game, '{collectionClaims}',
      public._obj_only(v_row.state->'game'->'collectionClaims') || public._obj_only(v_game->'collectionClaims'), true);
    v_game := jsonb_set(v_game, '{collectionCompleted}',
      public._obj_only(v_row.state->'game'->'collectionCompleted') || public._obj_only(v_game->'collectionCompleted'), true);
    /* 우편으로 받은 칭호도 합집합 (기기가 지워도 남는다) */
    v_game := jsonb_set(v_game, '{mailTitles}',
      public._obj_only(v_row.state->'game'->'mailTitles') || public._obj_only(v_game->'mailTitles'), true);

    /* 히든 칭호 — 다른 기기에서 해금한 칭호(unlocked)·야간 접속 기록(nights)은
       어느 기기의 세이브로도 지워지지 않게 서버 값과 합집합 */
    v_game := jsonb_set(v_game, '{hiddenTitles}',
      public._hidden_titles_merge(v_row.state->'game'->'hiddenTitles', v_game->'hiddenTitles'), true);

    /* 🌿 마법의 정원 — 도감·물뿌리개·해금한 밭·누적 수확은 기기 간에 합집합(최댓값),
       밭(plots)은 마지막에 플레이한 기기 값을 쓴다. 새 클라이언트가 garden 을 안 보내면
       서버 값을 지키고, 서버에 아직 없으면 들어온 값을 그대로 쓴다. */
    v_srv_garden := public._obj_only(v_row.state->'game'->'garden');
    if jsonb_typeof(v_game->'garden') = 'object' then
      if v_srv_garden <> '{}'::jsonb
         and public._mail_int(v_srv_garden->>'revision') > public._mail_int(v_game->'garden'->>'revision') then
        /* 서버 정원이 더 최신(옛 기기의 지연 저장) — 서버 정원을 지킨다 */
        v_garden := v_srv_garden;
      else
        v_garden := public._garden_merge(v_srv_garden, v_game->'garden');
      end if;
    else
      v_garden := v_srv_garden;
    end if;
    if v_garden <> '{}'::jsonb then
      v_game := jsonb_set(v_game, '{garden}', v_garden, true);
    end if;

    /* 🛠 파코의 공방 — 도안(plans)·재료(stock)·제작(crafted)은 옛 기기의 지연 저장으로
       덮이지 않게 revision 을 비교한다. 서버 공방 revision 이 더 크면 서버 값을 지키고,
       같거나 더 크면 들어온 값을 쓰되 제작 기록(crafted)은 합집합으로 남긴다. */
    v_srv_ws := public._obj_only(v_row.state->'game'->'workshop');
    if jsonb_typeof(v_game->'workshop') = 'object' and v_game->'workshop' <> '{}'::jsonb then
      if v_srv_ws <> '{}'::jsonb
         and public._mail_int(v_srv_ws->>'revision') > public._mail_int(v_game->'workshop'->>'revision') then
        v_game := jsonb_set(v_game, '{workshop}', v_srv_ws, true);
      else
        v_ws := jsonb_set(v_game->'workshop', '{crafted}',
          public._obj_only(v_srv_ws->'crafted') || public._obj_only(v_game->'workshop'->'crafted'), true);
        v_game := jsonb_set(v_game, '{workshop}', v_ws, true);
      end if;
    elsif v_srv_ws <> '{}'::jsonb then
      v_game := jsonb_set(v_game, '{workshop}', v_srv_ws, true);
    end if;

    /* 누적 통계 — 이미 쌓인 기록은 줄어들지 않는다: GREATEST(서버값, 입력값) */
    foreach v_stat in array array['coinsEarned','coinsSpent','peakCoins','pulls','wins','tries',
                                  'shiftsCompleted','sandwichShifts','sandwichOrders','sandwichPlays',
                                  'dollsSold','potatoTotal'] loop
      /* 🛡 강제 코인 리셋 — 부풀려진 클라 peakCoins 는 통계 합집합에서 빼고 아래에서 서버 값으로 덮는다 */
      continue when v_force_coin and v_stat = 'peakCoins';
      if (v_game ? v_stat) or (v_row.state->'game' ? v_stat) then
        v_game := jsonb_set(v_game, array[v_stat], to_jsonb(greatest(
          public._mail_int(v_game->>v_stat),
          public._mail_int(v_row.state->'game'->>v_stat))), true);
      end if;
    end loop;

    /* 소원 인형 보유 수는 줄지 않는다(교환 대상 제외) — 서버 기록과 큰 값 유지 */
    v_got := public._obj_only(v_game->'got');
    v_srv_got := public._obj_only(v_row.state->'game'->'got');
    foreach v_doll in array v_wish_dolls loop
      v_got := jsonb_set(v_got, array[v_doll],
        to_jsonb(greatest(public._wish_int(v_got->>v_doll), public._wish_int(v_srv_got->>v_doll))), true);
    end loop;
    v_game := jsonb_set(v_game, '{got}', v_got, true);

    /* 소원 기록은 서버가 확정한 값만 남긴다(오래된 기기가 덮어쓰지 못하게) */
    v_game := jsonb_set(v_game, '{wishFountain}', v_srv_wish, true);
    v_game := jsonb_set(v_game, '{wishOwner}', to_jsonb(p_player_id::text), true);
    v_game := jsonb_set(v_game, '{coins}', to_jsonb(v_coins), true);
    v_game := jsonb_set(v_game, '{tickets}', to_jsonb(v_tickets), true);
    /* 최고 보유 코인은 지금 잔액보다 작을 수 없다.
       🛡 강제 코인 리셋 저장에서는 클라 peakCoins(부풀린 최고치)를 버리고 서버 최고치만 유지한다. */
    if v_force_coin then
      if (v_game ? 'peakCoins') or (v_row.state->'game' ? 'peakCoins') then
        v_game := jsonb_set(v_game, '{peakCoins}', to_jsonb(greatest(
          public._mail_int(v_row.state->'game'->>'peakCoins'), v_coins)), true);
      end if;
    elsif v_game ? 'peakCoins' then
      v_game := jsonb_set(v_game, '{peakCoins}', to_jsonb(greatest(
        public._mail_int(v_game->>'peakCoins'), v_coins)), true);
    end if;
    /* 우편 보상 누계·특수 재화는 서버가 확정한 값만 (기기는 이 값을 그대로 받아 적는다) */
    v_game := jsonb_set(v_game, '{mailbox}', v_srv_mail, true);
    v_game := jsonb_set(v_game, '{vouchers}', public._mail_vouchers(v_row.state), true);
    /* 🎟️ 만능 각성 티켓 — 표시 캐시는 서버 원장 잔액으로 항상 덮어쓴다(클라 증가 조작 차단) */
    v_game := jsonb_set(v_game, '{awakenTicket}', to_jsonb(public._awaken_ticket_balance(p_player_id)), true);

    v_state := jsonb_set(v_state, '{game}', v_game, true);

  /* 🛡 서버 강제 코인 리셋 epoch — 서버 값만 남긴다(클라가 보낸 값으로는 바꾸지 않는다).
     서버 값이 0인 일반 유저는 키 자체가 없어 상태가 예전과 같다. */
  if v_srv_epoch > 0 then
    v_state := jsonb_set(coalesce(nullif(v_state, 'null'::jsonb), '{}'::jsonb), '{_coinResetEpoch}', to_jsonb(v_srv_epoch), true);
  end if;

  /* 마이룸: 들어온 값이 비었으면 서버 것을 지키고, 소유 목록은 합집합 */
  v_myroom := case when jsonb_typeof(v_state->'myroom') = 'object' then v_state->'myroom' else null end;
  if v_myroom is null or v_myroom = '{}'::jsonb then
    v_myroom := v_row.state->'myroom';
  else
    v_srv_owned := public._obj_only(v_row.state->'myroom'->'owned');
    v_myroom_owned := public._obj_only(v_myroom->'owned');
    v_myroom := jsonb_set(v_myroom, '{owned}', v_srv_owned || v_myroom_owned, true);
  end if;
  if v_myroom is not null then
    v_state := jsonb_set(v_state, '{myroom}', v_myroom, true);
  end if;

  /* 🛡 P0 — 토큰 버킷 상태를 서버 전용 키(state._sec)로 남긴다. 클라 snapshot 은 최상위 키를
     game·myroom·onboarding_completed 만 보내므로 이 값을 되돌려 보내지 못한다.
     🛡 강제 코인 리셋 저장에서는 버킷을 다시 계산하지 않고 서버에 있던 _sec 를 그대로 지킨다. */
  v_state := jsonb_set(coalesce(nullif(v_state, 'null'::jsonb), '{}'::jsonb), '{_sec}',
    case when v_force_coin and jsonb_typeof(v_row.state->'_sec') = 'object' then v_row.state->'_sec'
         else jsonb_build_object('coins', round(v_bucket, 3), 'ts', round(v_now, 3)) end, true);

  /* ⭐ 도감 해금 XP 자동 지급 (2026-12-27) — 이번 저장에서 새로 해금된 인형만 인형당 1회 지급.
     · 대상: 최종 서버 상태(found=true 또는 got>0)에 있고 _doll_unlock_xp() 에 있는 인형 중
       저장 전 서버 상태(v_row.state)에는 없던 인형 + xp_ledger(source='doll_unlock', ref='doll:'||id) 미지급 인형.
     · 기존 found 인형(소급 지급·백필분)은 다시 지급하지 않는다. 시장 계정 제외.
     · 지급했으면 retroactive_done=true 로 표시해 claim_retroactive_xp 와 겹치지 않게 한다. */
  if not v_is_mayor then
    for v_unlock_doll, v_unlock_xp in
      select m.doll_id, m.xp
        from public._doll_unlock_xp() m
       where (lower(coalesce(v_state->'game'->'found'->>m.doll_id, '')) in ('true','t','1')
              or public._mail_int(v_state->'game'->'got'->>m.doll_id) > 0)
         and not (lower(coalesce(v_row.state->'game'->'found'->>m.doll_id, '')) in ('true','t','1')
                  or public._mail_int(v_row.state->'game'->'got'->>m.doll_id) > 0)
         and not exists (
               select 1 from public.xp_ledger x
                where x.player_id = p_player_id
                  and x.source = 'doll_unlock'
                  and x.ref = 'doll:' || m.doll_id)
       order by m.doll_id
    loop
      perform public._grant_xp(p_player_id, v_unlock_xp, 'doll_unlock', 'doll:' || v_unlock_doll);
      v_unlock_granted := true;
    end loop;
    if v_unlock_granted then
      insert into public.player_progress(player_id, xp, retroactive_done)
      values (p_player_id, 0, true)
      on conflict (player_id) do update
        set retroactive_done = true, updated_at = now()
        where not public.player_progress.retroactive_done;
    end if;
  end if;

  update public.players
     set coins    = v_coins::int,
         tickets  = v_tickets::int,
         state    = v_state,
         save_seq = v_row.save_seq + 1
   where id = p_player_id
   returning * into v_row;

  return jsonb_build_object('ok', true, 'save_seq', v_row.save_seq,
                            'capped', (v_coin_clamped or v_ticket_clamped),
                            'coin_reset_epoch', v_srv_epoch,
                            'coin_reset', v_force_coin,
                            'player', public._player_json(v_row));
exception
  when others then
    return jsonb_build_object('ok', false, 'error', '로그인이 필요해요');
end
$function$;
