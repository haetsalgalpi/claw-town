-- =====================================================================
-- 🛡 클로타운 P0 보안 패치 (2026-12-21 KST)
-- 대상: 운영 Supabase kopdlvsgbkmkfvjkabgj
-- 사전 백업: work/p0-security/backup_db.sql · backup_furniture_tables.json
--           · git branch backup/main-before-p0-security-20261221 (0f1288c)
--
-- 1) furniture_daily_mail · furniture_effects · furniture_daily_effects 봉인 (RLS + 권한 회수)
--    + ensure_daily_furniture_mail 일일 코인/재료 상한·슬롯 중복 방지
-- 2) 가입 RPC 초기값 서버 고정 (coins 20 · tickets 0 · state {}) + 구 signup_player EXECUTE 회수
--    (Play Console Alpha 1.1 .aab 는 signup_player_with_privacy 만 호출 — 번들 cloud.js 확인)
-- 3) save_player 최소 검증
--    · 서버 시각(KST) 기준 2027-01-01 00:00 오픈 전 lmd_* 시즌 인형 저장 거부
--      (클로타운 시장 계정은 예외 · 기존 서버 기록은 보존)
--    · 코인 증가 토큰 버킷(초당 15 · 버킷 5,000) · 티켓은 코인 소비(최저 18코인/장)로만 허용
--    · 상태·보유(got/found/myroom.owned/awakening/수집/칭호/히든) 키 화이트리스트
--    · 기존 SyncFix1(save_seq 낙관적 동시성 · 3-way 병합 · revision 가드) 로직은 그대로 유지
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. RLS 꺼진 가구 테이블 3개 봉인
-- ---------------------------------------------------------------------
alter table public.furniture_daily_mail    enable row level security;
alter table public.furniture_effects       enable row level security;
alter table public.furniture_daily_effects enable row level security;

revoke all privileges on table public.furniture_daily_mail    from public, anon, authenticated;
revoke all privileges on table public.furniture_effects       from public, anon, authenticated;
revoke all privileges on table public.furniture_daily_effects from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. P0 화이트리스트 (현재 출시 데이터 기준 — 새 인형·가구·수집 그룹을 추가할 때 함께 갱신)
-- ---------------------------------------------------------------------
-- 인형 id (2026-12-21 data.js 기준 186종 · lmd_* 12종 포함, lmd_* 는 save_player 에서 시즌 게이트)
CREATE OR REPLACE FUNCTION public._p0_doll_ids()
 RETURNS text[]
 LANGUAGE sql IMMUTABLE
AS $function$
  select array['abyssinian','acorn_squirrel','alpaca_baby','ancient_crystal_dragon','apprentice_wizard_cat','apron_dog','aqua_beluga_prince','aqua_clownfish','aqua_jellyfish','aqua_manta_ray','aqua_octopus','aqua_otter','aqua_pearl','aqua_pufferfish','aqua_seahorse','aqua_shark','aqua_starfish','aqua_turtle','aqua_whale_shark','aurora_fox','baby_mandragora','baby_seal','bath_bathtub','bath_bubbles','bath_capybara','bath_chick','bath_duck','bath_eggs','bath_little_princess','bath_loofah','bath_scrub_towel','bath_secret_prince','bath_shampoo','bath_snail','bath_soap','bichon','billboard_robot','blanket_hamster','blueberry_macaron_cat','broomstick_hamster','cactus_bear','cake_bear','calico_orig','capybara_yuzu','cauldron_octopus','cheesetabby','cherry_deer','choco_cake_bear','choco_cornet_hedgehog','choux_fish','claw_raccoon_boss','cloud_sheep','clover_rabbit','coin_fairy','cotton_candy_sheep','creamsoda_seal','crescent_cat','crescent_fox','crystal_ball_rabbit','custard_pudding_duck','donut_panda','dream_butterfly_cat','dream_cloud_sheep','dream_eater_tapir','dreamcatcher_owl','dwarf_djungarian','dwarf_pudding','eggroll_puppy','fennec','flame_baby_dragon','fluffy_fox','fluffy_squirrel','food_avocado','food_banana','food_bubbletea_bear','food_cherry_twins','food_croissant_fox','food_egg_sushi_chick','food_fried_egg','food_grapes','food_honey_bear','food_hotteok_squirrel','food_milk_cat','food_pancake_cat','food_pretzel','food_royal_tea_rabbit','food_star_churros','food_tangerine_duck','gipi_butter','golden_black_dominant','golden_potato_fairy','golden_sepia_banded','guardian_phoenix','honeybee_corgi','kimbap_chick','king_potato','lmd_beetle','lmd_coatrack','lmd_earmuffs','lmd_ferret','lmd_mirror','lmd_mitten','lmd_moa','lmd_mole','lmd_purse','lmd_scarf','lmd_sparrow','lmd_top','lullaby_musicbox_cat','magic_candle_ghost','magic_key_ferret','mainecoon','melon_frog','melonpan_turtle','milkyway_dream_fairy','mochi_bear','moon_rabbit','moss_frog','mushroom_hedgehog','otter_baby','paint_blob','paint_brush','paint_cat','paint_crayon','paint_creator','paint_dragon','paint_eraser','paint_ink_ghost','paint_origami','paint_portrait','paint_red_tube','paint_scribble','paint_turtle','pajama_otter','peach_tart_fox','pillow_rabbit','pinecone_owl','pini_pink','potion_slime','quokka','ragdoll','rainbow_alpaca','rainbow_jelly','redbean_fish','redpanda','ribbon_cat','roborovski','rose_witch_bear','siamese','sleeping_baby_dragon','sleepy_penguin','snow_bunny','spellbook_owl','star_candy_bear','star_ghost','starlight_unicorn','strawberry_cat','strawberry_crepe_otter','strawberry_mochi_rabbit','strawberry_parfait_princess','striped_squirrel','sun_lion','tabby_bell_cat','takoyaki_octo','thunder_dragon','tteokbokki','tulip_duck','tuxedo','wish_guardian_angel','wish_lucky_cat','wish_moon_goldfish','wish_rainbow_fairy','wish_star_bunny','wish_star_queen','xmas_angel','xmas_ballerina','xmas_cocoa_otter','xmas_fairy','xmas_gift_hamster','xmas_gingerbread','xmas_nutcracker','xmas_penguin','xmas_rudolph','xmas_santa_bear','xmas_snow_bunny','xmas_tree_cat']::text[]
$function$;

-- 마이룸 가구 id (myroom-data.js ROOM_ITEMS · furniture_effects 배정 기준 104종)
CREATE OR REPLACE FUNCTION public._p0_furniture_ids()
 RETURNS text[]
 LANGUAGE sql IMMUTABLE
AS $function$
  select array['acorn_background','acorn_bed','acorn_chest','acorn_clock','acorn_display','acorn_floor','acorn_lamp','acorn_rug','acorn_shelf','acorn_slippers','acorn_table','acorn_window','atelier_accessory','atelier_bed','atelier_box','atelier_clock','atelier_display','atelier_floor','atelier_lamp','atelier_rug','atelier_shelf','atelier_table','atelier_wallpaper','atelier_window','citizen_certificate','cozy_first_bed','moonlight_background','moonlight_basket','moonlight_bed','moonlight_clock','moonlight_display','moonlight_floor','moonlight_lamp','moonlight_rug','moonlight_shelf','moonlight_slippers','moonlight_table','moonlight_window','pearl_accessory','pearl_bed','pearl_box','pearl_clock','pearl_display','pearl_floor','pearl_lamp','pearl_rug','pearl_shelf','pearl_table','pearl_wallpaper','pearl_window','starlit_background','starlit_bed','starlit_chest','starlit_clock','starlit_display','starlit_floor','starlit_lamp','starlit_rug','starlit_secret','starlit_shelf','starlit_slippers','starlit_table','starlit_window','starter_background','starter_bed','starter_clock','starter_display','starter_floor','starter_lamp','starter_moving_box','starter_rug','starter_shelf','starter_slippers','starter_table','starter_window','strawberry_background','strawberry_basket','strawberry_bed','strawberry_clock','strawberry_display','strawberry_floor','strawberry_lamp','strawberry_rug','strawberry_shelf','strawberry_slippers','strawberry_table','strawberry_window','wish_moon_musicbox','wish_star_dome','wish_star_lamp','wish_star_window','xmas_background','xmas_bell_tower','xmas_cocoa_stall','xmas_floor','xmas_gifts','xmas_rug','xmas_shelf','xmas_sleigh','xmas_snow_fx','xmas_snowglobe','xmas_snowman','xmas_tree','xmas_wreath']::text[]
$function$;

-- 수집 그룹 id (milestones + machines + special · collections.js 기준 44개)
CREATE OR REPLACE FUNCTION public._p0_collection_ids()
 RETURNS text[]
 LANGUAGE sql IMMUTABLE
AS $function$
  select array['dex:10','dex:100','dex:125','dex:150','dex:20','dex:30','dex:5','dex:50','dex:75','machine:a1','machine:a2','machine:a3','machine:aquarium','machine:bubbly_bathhouse','machine:lost_mitten_desk','machine:paint_world','machine:s1','machine:t1','machine:t2','machine:t3','special:bakery','special:breakfast','special:cafe','special:cat-keeper','special:fish-bread','special:fluffy-farm','special:forest-friends','special:fruit-basket','special:good-luck','special:green-friends','special:hamster-school','special:honey','special:lavender','special:little-garden','special:rabbit-friends','special:rainbow','special:royalty','special:snack-day','special:strange-friends','special:strawberry-milk','special:sun-and-moon','special:tea-time','special:underwater','special:yellow-birds']::text[]
$function$;

-- 히든 칭호 id 12종
CREATE OR REPLACE FUNCTION public._p0_hidden_title_ids()
 RETURNS text[]
 LANGUAGE sql IMMUTABLE
AS $function$
  select array['hidden_broke','hidden_cats','hidden_duplicates','hidden_first_secret','hidden_hamsters','hidden_hoarder','hidden_lucky_day','hidden_one_more','hidden_owl','hidden_potatoes','hidden_retry','hidden_starter_room']::text[]
$function$;

-- state.game 키 화이트리스트 (js/game.js DEFAULT_PROFILE + 라이브 DB 실측)
CREATE OR REPLACE FUNCTION public._p0_game_keys()
 RETURNS text[]
 LANGUAGE sql IMMUTABLE
AS $function$
  select array['awakening','bgm','buff','coins','coinsEarned','coinsSpent','collectionClaims','collectionCompleted','dollsSold','encounter','featureGuides','foodBuff','found','garden','got','hiddenTitles','lastCoin','machine','mailTitles','mailbox','mine','mute','paco','peakCoins','pity','potatoTotal','pushMachines','residentTour','sandwichDay','sandwichOrders','sandwichPlays','sandwichShifts','shiftsCompleted','streak','theme','tickets','tries','version','vouchers','wishFountain','wishGuest','wishOwner','workshop','workshopTour','workshopWelcome']::text[]
$function$;

-- state.myroom 키 화이트리스트
CREATE OR REPLACE FUNCTION public._p0_myroom_keys()
 RETURNS text[]
 LANGUAGE sql IMMUTABLE
AS $function$
  select array['effectSlots','granted','intro','layout','owned','partner','plush','unlockedEffectSlots','v','welcome']::text[]
$function$;

-- hiddenTitles 하위 키 화이트리스트
CREATE OR REPLACE FUNCTION public._p0_hidden_state_keys()
 RETURNS text[]
 LANGUAGE sql IMMUTABLE
AS $function$
  select array['dailyPulls','firstSecret','jobActive','jobStreak','lastDoll','nights','pullDay','repeatDolls','resultStreak','unlocked']::text[]
$function$;


-- ---------------------------------------------------------------------
-- 3. ensure_daily_furniture_mail — 일일 코인 합계 상한 · 효과 슬롯 중복/개수 제한
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ensure_daily_furniture_mail(p_player_id uuid, p_secret text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
declare
  v_row     public.players;
  v_day     date := (now() at time zone 'Asia/Seoul')::date;
  v_slots   jsonb;
  v_rows    jsonb := '{}'::jsonb;
  v_items   jsonb := '[]'::jsonb;
  v_coins   int := 0;
  v_mail_id bigint;
  v_title   text;
  v_body    text;
  v_inserted int := 0;
begin
  perform public._auth(p_player_id, p_secret);
  select * into v_row from public.players where id = p_player_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', '로그인이 필요해요'); end if;

  /* 하루 1회 — 오늘 몫이 이미 있으면 아무 것도 만들지 않는다 */
  if exists (select 1 from public.furniture_daily_mail d
              where d.player_id = p_player_id and d.day = v_day) then
    return jsonb_build_object('ok', true, 'created', false, 'day', v_day);
  end if;

  v_slots := case when jsonb_typeof(v_row.state->'myroom'->'effectSlots') = 'array'
                  then v_row.state->'myroom'->'effectSlots' else '[]'::jsonb end;

  /* 🛡 P0 — 효과 슬롯은 최대 5칸(js/furniture-effects.js SLOT_MAX)·아이템 중복 없음.
     장착된 효과 가구 → 일일 생산 재화 합계(20~30) */
  select coalesce(jsonb_object_agg(x.material_key, least(x.amount, 1000)), '{}'::jsonb)
    into v_rows
    from (
      select d.material_key, sum(f.value)::int as amount
        from (
          select distinct s.item
            from jsonb_array_elements_text(v_slots) s(item)
           where s.item is not null
           limit 5
        ) si
        join public.furniture_effects f on f.item_id = si.item
        join public.furniture_daily_effects d on d.effect_no = f.effect_no
       group by d.material_key
    ) x
   where x.amount > 0;

  /* 🛡 P0 — 일일 코인 합계 상한. 실제 최대치(효과 20 배정 가구 5칸 합계 ≤ 90)를 크게 넘는 값은 자른다 */
  v_coins := greatest(0, least(coalesce((v_rows->>'coins')::int, 0), 500));

  select coalesce(jsonb_agg(jsonb_build_object(
           'key', d.material_key,
           'name', d.item_name,
           'icon', d.item_icon,
           'amount', least((v_rows->>d.material_key)::int, 1000)) order by d.effect_no), '[]'::jsonb)
    into v_items
    from public.furniture_daily_effects d
   where d.material_key <> 'coins'
     and v_rows ? d.material_key;

  /* 일일 생산 효과가 하나도 없으면 우편을 만들지 않는다 */
  if v_coins = 0 and jsonb_array_length(v_items) = 0 then
    return jsonb_build_object('ok', true, 'created', false, 'day', v_day, 'reason', 'no_daily_effects');
  end if;

  v_title := '🗓️ 가구 효과 생산품 · ' || to_char(v_day, 'MM/DD');
  v_body  := '매일 0시(한국 시간), 장착한 가구 효과가 오늘의 생산품을 만들어 우편함에 넣어 두었어요.'
          || E'\n' || '받은 재화는 공방 재료 보관함에 차곡차곡 쌓여요 · 이 편지는 7일 뒤 사라져요.';

  insert into public.mailbox_messages
    (title, body, target_type, target_nicknames,
     reward_coins, reward_tickets, reward_furniture, reward_title, reward_items, sent_by, expires_at)
  values
    (v_title, v_body, 'nicknames', array[v_row.nickname],
     v_coins, 0, '{}'::text[], null, v_items, p_player_id, now() + interval '7 days')
  returning id into v_mail_id;

  insert into public.furniture_daily_mail(player_id, day, mail_id)
  values (p_player_id, v_day, v_mail_id)
  on conflict (player_id, day) do nothing;
  get diagnostics v_inserted = row_count;

  /* 동시 호출에서 진 쪽은 방금 만든 우편을 지우고 기존 기록을 따른다 */
  if v_inserted = 0 then
    delete from public.mailbox_messages where id = v_mail_id;
    return jsonb_build_object('ok', true, 'created', false, 'day', v_day);
  end if;

  return jsonb_build_object('ok', true, 'created', true, 'day', v_day,
                            'mail_id', v_mail_id, 'coins', v_coins, 'items', v_items);
exception when others then
  return jsonb_build_object('ok', false, 'error', '오늘의 생산품을 준비하지 못했어요');
end
$function$;

-- ---------------------------------------------------------------------
-- 4. 가입 RPC — 신규 계정 초기값 서버 고정 (coins 20 · tickets 0 · state {})
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.signup_player(p_nickname text, p_password text, p_recovery_code text, p_coins integer DEFAULT 20, p_tickets integer DEFAULT 0, p_state jsonb DEFAULT '{}'::jsonb, p_user_agent text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
declare
  v_err  text;
  v_nick text := btrim(coalesce(p_nickname,''));
  v_norm text;
  v_row  public.players;
  v_token text;
begin
  v_err := public.nickname_error(v_nick);
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  if p_password is null or char_length(p_password) < 4 then
    return jsonb_build_object('ok', false, 'error', '비밀번호는 4자 이상으로 정해 주세요');
  end if;
  if char_length(p_password) > 64 then
    return jsonb_build_object('ok', false, 'error', '비밀번호는 64자까지 가능해요');
  end if;
  if p_recovery_code is null or upper(btrim(p_recovery_code)) !~ '^[A-Z0-9]{4}$' then
    return jsonb_build_object('ok', false, 'error', '복구코드는 영문·숫자 4자리로 정해 주세요');
  end if;

  v_norm := public.nickname_norm_of(v_nick);
  if exists (select 1 from public.players where nickname_norm = v_norm) then
    return jsonb_build_object('ok', false, 'error', '이미 사용 중인 닉네임이에요');
  end if;

  /* 🛡 P0 — 클라이언트가 보낸 p_coins · p_tickets · p_state 는 무시하고 서버 고정값으로 만든다.
     (구 가입 RPC 직접 호출로 처음부터 부자 계정을 만들던 경로 차단) */
  begin
    insert into public.players (nickname, nickname_norm, password_hash, recovery_hash, coins, tickets, state)
    values (v_nick, v_norm,
            extensions.crypt(p_password, extensions.gen_salt('bf', 10)),
            extensions.crypt(upper(btrim(p_recovery_code)), extensions.gen_salt('bf', 10)),
            20, 0, '{}'::jsonb)
    returning * into v_row;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', '이미 사용 중인 닉네임이에요');
  end;

  v_token := public._issue_session(v_row.id, p_user_agent);
  return jsonb_build_object(
    'ok', true,
    'player_id', v_row.id,
    'session_token', v_token,
    'player', public._player_json(v_row),
    'coupons_used', 0
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.signup_player_with_privacy(p_nickname text, p_password text, p_recovery_code text, p_coins integer, p_tickets integer, p_state jsonb, p_user_agent text, p_privacy_version text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  result jsonb;
begin
  if p_privacy_version is distinct from 'claw-privacy-v1' then
    return jsonb_build_object('ok', false, 'error', '개인정보 수집·이용 안내를 읽고 동의해 주세요.');
  end if;

  /* 🛡 P0 — 신규 계정 초기값은 서버가 고정한다 (클라 인자 무시: coins 20 · tickets 0 · state {}) */
  result := public.signup_player(
    p_nickname => p_nickname, p_password => p_password,
    p_recovery_code => p_recovery_code, p_coins => 20,
    p_tickets => 0, p_state => '{}'::jsonb, p_user_agent => p_user_agent
  );
  if result -> 'ok' = 'true'::jsonb then
    insert into public.player_privacy_consents (player_id, notice_version, accepted_at)
    select id, p_privacy_version, now()
    from public.players where id::text = result ->> 'player_id';
    if not found then raise exception 'Signup did not return a valid player'; end if;
  end if;
  return result;
end;
$function$;

-- 구 가입 RPC 는 웹·1.1 앱(signup_player_with_privacy 내부 호출, 소유자 postgres 권한)만 쓴다.
-- 1.1 .aab 번들 cloud.js 가 signup_player_with_privacy 만 호출함을 확인 후 외부 EXECUTE 를 회수한다.
revoke execute on function public.signup_player(text,text,text,integer,integer,jsonb,text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. save_player — 최소 검증 + SyncFix1(save_seq·3-way·revision) 유지
-- ---------------------------------------------------------------------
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

  /* 🛡 P0 — 토큰 버킷 상태를 서버 전용 키(state._sec)로 남긴다. 클라 snapshot 은 최상위 키를
     game·myroom·onboarding_completed 만 보내므로 이 값을 되돌려 보내지 못한다. */
  v_state := jsonb_set(coalesce(nullif(v_state, 'null'::jsonb), '{}'::jsonb), '{_sec}',
    jsonb_build_object('coins', round(v_bucket, 3), 'ts', round(v_now, 3)), true);

  update public.players
     set coins    = v_coins::int,
         tickets  = v_tickets::int,
         state    = v_state,
         save_seq = v_row.save_seq + 1
   where id = p_player_id
   returning * into v_row;

  return jsonb_build_object('ok', true, 'save_seq', v_row.save_seq,
                            'capped', (v_coin_clamped or v_ticket_clamped),
                            'player', public._player_json(v_row));
exception
  when others then
    return jsonb_build_object('ok', false, 'error', '로그인이 필요해요');
end
$function$;

-- ---------------------------------------------------------------------
-- 6. 적용 후 확인용 (참고)
-- ---------------------------------------------------------------------
-- select relname, relrowsecurity from pg_class where relname in ('furniture_daily_mail','furniture_effects','furniture_daily_effects');
-- select proname, proacl from pg_proc where proname in ('signup_player','signup_player_with_privacy','save_player');
