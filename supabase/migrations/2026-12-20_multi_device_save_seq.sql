-- 🛡️ 다기기 동기화 데이터 유실 패치 — save_seq 낙관적 동시성 제어 (2026-12-20)

-- 운영 Supabase kopdlvsgbkmkfvjkabgj 적용용

alter table public.players add column if not exists save_seq bigint not null default 0;

comment on column public.players.save_seq is '낙관적 동시성 제어용 단조 증가 세이브 번호 (save_player 성공·서버 지급 RPC 마다 +1)';

CREATE OR REPLACE FUNCTION public._player_json(p players)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select jsonb_build_object(
    'id', p.id,
    'nickname', p.nickname,
    'title_id', p.title_id,
    'title_badge', public.title_badge(p.title_id),
    'coins', p.coins,
    'tickets', p.tickets,
    'state', p.state,
    'referrer_nickname', (select r.nickname from public.players r where r.id = p.referred_by),
    'created_at', p.created_at,
    'updated_at', p.updated_at,
    'save_seq', p.save_seq
  )
$function$;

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
$function$;

CREATE OR REPLACE FUNCTION public.use_furniture_voucher(p_player_id uuid, p_secret text, p_item_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_row    public.players;
  v_state  jsonb;
  v_game   jsonb;
  v_vouch  jsonb;
  v_amt    int;
  v_myroom jsonb;
  v_owned  jsonb;
  v_item   text := lower(btrim(coalesce(p_item_id, '')));
begin
  perform public._auth(p_player_id, p_secret);

  if v_item = '' or not (v_item = any (public._furniture_exchange_ids())) then
    return jsonb_build_object('ok', false, 'error', '교환할 수 없는 가구예요');
  end if;

  select * into v_row from public.players where id = p_player_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', '로그인이 필요해요');
  end if;

  v_state := coalesce(v_row.state, '{}'::jsonb);
  v_vouch := public._mail_vouchers(v_state);

  /* 보관함 모양 두 가지 모두 지원 — {furniture_voucher:{amount,n}} 와 숫자형 */
  if jsonb_typeof(v_vouch->'furniture_voucher') = 'number' then
    v_amt := (v_vouch->>'furniture_voucher')::int;
  else
    v_amt := public._mail_int(v_vouch#>>'{furniture_voucher,amount}')::int;
  end if;

  v_myroom := case when jsonb_typeof(v_state->'myroom') = 'object'
                   then v_state->'myroom' else '{}'::jsonb end;
  v_owned  := coalesce(v_myroom->'owned', '{}'::jsonb);

  if coalesce((v_owned->>v_item)::boolean, false) then
    return jsonb_build_object('ok', false, 'error', '이미 가지고 있는 가구예요',
                              'item', v_item,
                              'vouchers', coalesce(v_vouch, '{}'::jsonb), 'player', public._player_json(v_row));
  end if;
  if v_amt < 1 then
    return jsonb_build_object('ok', false, 'error', '가구 교환권이 없어요',
                              'vouchers', coalesce(v_vouch, '{}'::jsonb), 'player', public._player_json(v_row));
  end if;

  /* 교환권 1장 차감 — 이름·아이콘은 남기고 수량만 줄인다 (0이면 key 제거) */
  v_amt := v_amt - 1;
  if jsonb_typeof(v_vouch->'furniture_voucher') = 'number' then
    if v_amt > 0 then
      v_vouch := jsonb_set(v_vouch, '{furniture_voucher}', to_jsonb(v_amt), true);
    else
      v_vouch := v_vouch - 'furniture_voucher';
    end if;
  elsif v_amt > 0 then
    v_vouch := jsonb_set(v_vouch, '{furniture_voucher,amount}', to_jsonb(v_amt), true);
  else
    v_vouch := v_vouch - 'furniture_voucher';
  end if;

  v_game := coalesce(nullif(v_state->'game', 'null'::jsonb), '{}'::jsonb);
  v_game := jsonb_set(v_game, '{vouchers}', coalesce(v_vouch, '{}'::jsonb), true);
  v_state := jsonb_set(v_state, '{game}', v_game, true);

  v_owned := jsonb_set(v_owned, array[v_item], 'true'::jsonb, true);
  v_myroom := jsonb_set(v_myroom, '{owned}', v_owned, true);
  v_state := jsonb_set(v_state, '{myroom}', v_myroom, true);

  update public.players
     set state    = v_state,
         save_seq = save_seq + 1
   where id = p_player_id
   returning * into v_row;

  return jsonb_build_object(
    'ok', true,
    'item', v_item,
    'vouchers', public._mail_vouchers(v_row.state),
    'owned', v_owned,
    'player', public._player_json(v_row),
    'save_seq', v_row.save_seq,
    'serverNow', (extract(epoch from clock_timestamp()) * 1000)::bigint
  );
exception
  when others then
    return jsonb_build_object('ok', false, 'error', '교환하지 못했어요 · 잠시 후 다시 시도해 주세요');
end
$function$;

CREATE OR REPLACE FUNCTION public.redeem_coupon(p_player_id uuid, p_secret text, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
declare
  v_player public.players;
  v_c public.coupons;
  v_code text := upper(btrim(coalesce(p_code,'')));
begin
  v_player := public._auth(p_player_id, p_secret);
  if v_code = '' then
    return jsonb_build_object('ok', false, 'error', '쿠폰 코드를 입력해 주세요');
  end if;

  select * into v_c from public.coupons where code = v_code for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', '없는 쿠폰 코드예요');
  end if;
  if not v_c.active then
    return jsonb_build_object('ok', false, 'error', '지금은 사용할 수 없는 쿠폰이에요');
  end if;
  if v_c.expires_at is not null and v_c.expires_at < now() then
    return jsonb_build_object('ok', false, 'error', '기간이 지난 쿠폰이에요');
  end if;
  if v_c.max_uses is not null and v_c.used_count >= v_c.max_uses then
    return jsonb_build_object('ok', false, 'error', '쿠폰이 모두 소진됐어요');
  end if;

  begin
    insert into public.coupon_redemptions (coupon_code, player_id) values (v_code, p_player_id);
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', '이미 사용한 쿠폰이에요');
  end;

  update public.coupons set used_count = used_count + 1 where code = v_code;
  update public.players
     set coins = coins + v_c.coins, tickets = tickets + v_c.tickets, save_seq = save_seq + 1
   where id = p_player_id
   returning * into v_player;

  return jsonb_build_object(
    'ok', true,
    'code', v_c.code,
    'title', v_c.title,
    'coins', v_c.coins,
    'tickets', v_c.tickets,
    'player', public._player_json(v_player),
    'save_seq', v_player.save_seq,
    'coupons_used', (select count(*) from public.coupon_redemptions r where r.player_id = p_player_id)
  );
exception
  when others then
    return jsonb_build_object('ok', false, 'error', '로그인이 필요해요');
end
$function$;

CREATE OR REPLACE FUNCTION public.claim_wish_milestones(p_player_id uuid, p_secret text, p_milestone_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
declare
  v_row public.players;
  v_state jsonb;
  v_claimed jsonb;
  v_new_claimed jsonb;
  v_step jsonb;
  v_reward jsonb;
  v_target text := nullif(btrim(coalesce(p_milestone_id, '')), '');
  v_add_coins int := 0;
  v_add_tickets int := 0;
  v_dolls text[] := '{}';
  v_doll text;
  v_mat jsonb := '{}'::jsonb;
  v_seed jsonb := '{}'::jsonb;
  v_key text;
  v_amount int;
  v_got jsonb;
  v_found jsonb;
  v_game jsonb;
  v_coins int;
  v_tickets int;
  v_seq bigint;
begin
  perform public._auth(p_player_id, p_secret);
  select * into v_row from public.players where id = p_player_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', '로그인이 필요해요'); end if;

  v_state := public._wish_state(v_row.state);
  v_claimed := v_state->'claimedMilestones';
  v_new_claimed := v_claimed;

  for v_step in
    select s from jsonb_array_elements(public._wish_milestones()) s
  loop
    continue when v_target is not null and v_step->>'id' <> v_target;
    continue when public._wish_int(v_step->>'count') > public._wish_int(v_state->>'totalWishes');
    continue when v_claimed @> jsonb_build_array(v_step->>'id');

    v_new_claimed := v_new_claimed || jsonb_build_array(v_step->>'id');
    for v_reward in select r from jsonb_array_elements(v_step->'rewards') r loop
      v_amount := public._wish_int(v_reward->>'amount')::int;
      if v_reward->>'type' = 'coin' then
        v_add_coins := v_add_coins + v_amount;
      elsif v_reward->>'type' = 'resetTicket' then
        v_add_tickets := v_add_tickets + v_amount;
      elsif v_reward->>'type' = 'doll' then
        v_dolls := array_append(v_dolls, v_reward->>'id');
      elsif v_reward->>'type' = 'mat' then
        v_key := v_reward->>'key';
        if v_key = any(public._wish_mat_keys()) then
          v_mat := jsonb_set(v_mat, array[v_key],
            to_jsonb(public._wish_int(v_mat->>v_key) + v_amount), true);
        end if;
      elsif v_reward->>'type' = 'seed' then
        v_key := v_reward->>'key';
        if v_key = any(public._wish_seed_keys()) then
          v_seed := jsonb_set(v_seed, array[v_key],
            to_jsonb(public._wish_int(v_seed->>v_key) + v_amount), true);
        end if;
      end if;
    end loop;
  end loop;

  if v_new_claimed = v_claimed then
    /* 받을 것이 없다 — 현재 상태만 돌려준다(중복 수령 방지) */
    return jsonb_build_object('ok', true, 'state', v_state, 'save_seq', v_row.save_seq, 'serverNow', public._wish_server_now());
  end if;

  v_state := v_state
    || jsonb_build_object(
         'claimedMilestones', v_new_claimed,
         'coinCredits', public._wish_int(v_state->>'coinCredits') + v_add_coins,
         'ticketCredits', public._wish_int(v_state->>'ticketCredits') + v_add_tickets);

  /* 공방 재료·정원 씨앗 누계 더하기 */
  foreach v_key in array public._wish_mat_keys() loop
    if v_mat ? v_key then
      v_state := jsonb_set(v_state, array['matCredits', v_key],
        to_jsonb(public._wish_int(v_state#>>array['matCredits', v_key]) + public._wish_int(v_mat->>v_key)), true);
    end if;
  end loop;
  foreach v_key in array public._wish_seed_keys() loop
    if v_seed ? v_key then
      v_state := jsonb_set(v_state, array['seedCredits', v_key],
        to_jsonb(public._wish_int(v_state#>>array['seedCredits', v_key]) + public._wish_int(v_seed->>v_key)), true);
    end if;
  end loop;

  v_got := coalesce(v_row.state->'game'->'got', '{}'::jsonb);
  v_found := coalesce(v_row.state->'game'->'found', '{}'::jsonb);
  foreach v_doll in array v_dolls loop
    v_got := jsonb_set(v_got, array[v_doll],
      to_jsonb(greatest(public._wish_int(v_got->>v_doll), 1)), true);
    v_found := jsonb_set(v_found, array[v_doll], 'true'::jsonb, true);
  end loop;

  v_coins := v_row.coins + v_add_coins;
  v_tickets := v_row.tickets + v_add_tickets;
  v_game := coalesce(v_row.state->'game', '{}'::jsonb)
    || jsonb_build_object(
         'wishFountain', v_state,
         'wishOwner', p_player_id::text,
         'got', v_got,
         'found', v_found,
         'coins', v_coins,
         'tickets', v_tickets,
         'coinsEarned', public._wish_int(v_row.state#>>'{game,coinsEarned}') + v_add_coins,
         'peakCoins', greatest(public._wish_int(v_row.state#>>'{game,peakCoins}'), v_coins));

  update public.players
     set coins = v_coins,
         tickets = v_tickets,
         state = jsonb_set(coalesce(v_row.state, '{}'::jsonb), '{game}', v_game, true),
         save_seq = save_seq + 1
   where id = p_player_id
   returning save_seq into v_seq;

  return jsonb_build_object(
    'ok', true,
    'state', v_state,
    'claimed', v_new_claimed,
    'save_seq', v_seq,
    'serverNow', public._wish_server_now()
  );
exception when others then
  return jsonb_build_object('ok', false, 'error', '보상을 확인하지 못했어요 · 잠시 후 다시 시도해 주세요');
end
$function$;

CREATE OR REPLACE FUNCTION public.make_fountain_wish(p_player_id uuid, p_secret text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
declare
  v_row public.players;
  v_state jsonb;
  v_next  jsonb;
  v_reward jsonb;
  v_today text;
  v_coins int;
  v_tickets int;
  v_add_coins int := 0;
  v_add_tickets int := 0;
  v_key text;
  v_amount int;
  v_game jsonb;
  v_seq bigint;
begin
  perform public._auth(p_player_id, p_secret);
  /* 같은 계정의 동시 요청을 한 줄씩 직렬화한다 */
  select * into v_row from public.players where id = p_player_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', '로그인이 필요해요'); end if;

  v_state := public._wish_state(v_row.state);
  v_today := public._wish_today();

  /* 오늘 이미 빌었다 — 지급 없이 현재 서버 상태만 돌려준다(재시도 중복 방지) */
  if v_state->>'lastWishDate' is not null and (v_state->>'lastWishDate') >= v_today then
    return jsonb_build_object('ok', true, 'state', v_state, 'save_seq', v_row.save_seq, 'serverNow', public._wish_server_now());
  end if;

  v_reward := public._wish_daily_reward();
  v_next := v_state
    || jsonb_build_object(
         'totalWishes', public._wish_int(v_state->>'totalWishes') + 1,
         'lastWishDate', v_today);

  if v_reward->>'type' = 'coin' then
    v_add_coins := (v_reward->>'amount')::int;
    v_next := v_next || jsonb_build_object('coinCredits', public._wish_int(v_next->>'coinCredits') + v_add_coins);
  elsif v_reward->>'type' = 'resetTicket' then
    v_add_tickets := (v_reward->>'amount')::int;
    v_next := v_next || jsonb_build_object('ticketCredits', public._wish_int(v_next->>'ticketCredits') + v_add_tickets);
  else
    /* 공방 재료(mat) · 정원 씨앗(seed) — 누계에만 더하고, 기기가 차액을 인벤토리에 반영한다 */
    v_key := v_reward->>'key';
    v_amount := (v_reward->>'amount')::int;
    if v_reward->>'type' = 'mat' then
      v_next := jsonb_set(v_next, array['matCredits', v_key],
        to_jsonb(public._wish_int(v_next#>>array['matCredits', v_key]) + v_amount), true);
    else
      v_next := jsonb_set(v_next, array['seedCredits', v_key],
        to_jsonb(public._wish_int(v_next#>>array['seedCredits', v_key]) + v_amount), true);
    end if;
  end if;

  v_coins := v_row.coins + v_add_coins;
  v_tickets := v_row.tickets + v_add_tickets;
  v_game := coalesce(v_row.state->'game', '{}'::jsonb)
    || jsonb_build_object(
         'wishFountain', v_next,
         'wishOwner', p_player_id::text,
         'coins', v_coins,
         'tickets', v_tickets,
         'coinsEarned', public._wish_int(v_row.state#>>'{game,coinsEarned}') + v_add_coins,
         'peakCoins', greatest(public._wish_int(v_row.state#>>'{game,peakCoins}'), v_coins));

  update public.players
     set coins = v_coins,
         tickets = v_tickets,
         state = jsonb_set(coalesce(v_row.state, '{}'::jsonb), '{game}', v_game, true),
         save_seq = save_seq + 1
   where id = p_player_id
   returning save_seq into v_seq;

  return jsonb_build_object(
    'ok', true,
    'state', v_next,
    'reward', v_reward,
    'save_seq', v_seq,
    'serverNow', public._wish_server_now()
  );
exception when others then
  return jsonb_build_object('ok', false, 'error', '소원을 기록하지 못했어요 · 잠시 후 다시 시도해 주세요');
end
$function$;

CREATE OR REPLACE FUNCTION public.get_wish_fountain(p_player_id uuid, p_secret text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
declare v_row public.players;
begin
  v_row := public._auth(p_player_id, p_secret);
  select * into v_row from public.players where id = p_player_id;
  return jsonb_build_object(
    'ok', true,
    'state', public._wish_state(v_row.state),
    'save_seq', v_row.save_seq,
    'serverNow', public._wish_server_now()
  );
exception when others then
  return jsonb_build_object('ok', false, 'error', '로그인이 필요해요');
end
$function$;

drop function if exists public.save_player(uuid, text, integer, integer, jsonb);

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
  v_wish_dolls text[] := public._wish_doll_ids() || public._keepsake_doll_ids();
begin
  perform public._auth(p_player_id, p_secret);
  select * into v_row from public.players where id = p_player_id for update;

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
      'player', public._player_json(v_row),
      'coupons_used', (select count(*) from public.coupon_redemptions r where r.player_id = p_player_id)
    );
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

  v_coins   := case when p_coins   is null then v_row.coins
                    else greatest(0, least(p_coins,   1000000000)) end;
  v_tickets := case when p_tickets is null then v_row.tickets
                    else greatest(0, least(p_tickets, 1000000)) end;
  /* 서버가 확정한 소원·우편 지급을 아직 반영하지 않은 기기의 세이브라면 그 차액을 더한다 */
  if p_coins is not null then
    v_coins := v_coins + greatest(0, public._wish_int(v_srv_wish->>'coinCredits') - public._wish_int(v_in_wish->>'coinCredits'));
    v_coins := v_coins + greatest(0, public._mail_int(v_srv_mail->>'coinCredits')   - public._mail_int(v_in_mail->>'coinCredits'));
  end if;
  if p_tickets is not null then
    v_tickets := v_tickets + greatest(0, public._wish_int(v_srv_wish->>'ticketCredits') - public._wish_int(v_in_wish->>'ticketCredits'));
    v_tickets := v_tickets + greatest(0, public._mail_int(v_srv_mail->>'ticketCredits') - public._mail_int(v_in_mail->>'ticketCredits'));
  end if;
  v_coins := least(v_coins, 1000000000);
  v_tickets := least(v_tickets, 1000000);

  v_state := case when p_state is null then v_row.state
                  when jsonb_typeof(p_state) = 'object' then p_state
                  else v_row.state end;

  /* 들어온 게임 상태가 없거나 비었으면 서버 상태를 지킨다(빈 세이브로 덮어쓰기 방지) */
  if jsonb_typeof(v_state->'game') = 'object' and v_state->'game' <> '{}'::jsonb then
    v_game := v_state->'game';
  else
    v_game := coalesce(nullif(v_row.state->'game', 'null'::jsonb), '{}'::jsonb);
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
    /* 최고 보유 코인은 지금 잔액보다 작을 수 없다 */
    if v_game ? 'peakCoins' then
      v_game := jsonb_set(v_game, '{peakCoins}', to_jsonb(greatest(
        public._mail_int(v_game->>'peakCoins'), v_coins)), true);
    end if;
    /* 우편 보상 누계·특수 재화는 서버가 확정한 값만 (기기는 이 값을 그대로 받아 적는다) */
    v_game := jsonb_set(v_game, '{mailbox}', v_srv_mail, true);
    v_game := jsonb_set(v_game, '{vouchers}', public._mail_vouchers(v_row.state), true);

    v_state := jsonb_set(v_state, '{game}', v_game, true);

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

  update public.players
     set coins    = v_coins::int,
         tickets  = v_tickets::int,
         state    = v_state,
         save_seq = v_row.save_seq + 1
   where id = p_player_id
   returning * into v_row;

  return jsonb_build_object('ok', true, 'save_seq', v_row.save_seq, 'player', public._player_json(v_row));
exception
  when others then
    return jsonb_build_object('ok', false, 'error', '로그인이 필요해요');
end
$function$;

grant execute on function public.save_player(uuid, text, integer, integer, jsonb, bigint) to public, anon, authenticated;

notify pgrst, 'reload schema';
