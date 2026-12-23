-- =========================================================
-- 🎁 레벨 마일스톤 보상 (Lv.5~50) · 만능 각성 티켓 · 전용 칭호 4종 (2026-12-23)
--   · 시은 님 확정 · 모모 초안(office_messages id=113·116~119) + 추가 요청 level_10 '동네 꼬마'
--   · 보상 정본(서버): public._level_rewards() jsonb 배열 — Lv.60~100 확장은 배열에 항목만 추가
--       Lv.5  코인 100 · 일반 씨앗 3
--       Lv.10 코인 200 · 초기화 티켓 1 · 칭호 level_10 '🐤 동네 꼬마'
--       Lv.15 코인 300 · 중급 씨앗 3
--       Lv.20 코인 500 · 초기화 티켓 2 · 고급 씨앗 2
--       Lv.25 코인 800 · 별빛 보석 3 · 희귀 씨앗 1
--       Lv.30 별빛 보석 5 · 무지개 원석 3 · 만능 각성 티켓 1 · 칭호 level_30 '🏡 마을의 단골손님'
--       Lv.35 별빛 보석 8 · 무지개 원석 5
--       Lv.40 별빛 보석 10 · 만능 각성 티켓 1 · 칭호 level_40 '🏮 골목길이 외운 얼굴'
--       Lv.42 별빛 보석 10 · 무지개 원석 5
--       Lv.45 만능 각성 티켓 1 · 별빛 보석 10
--       Lv.48 만능 각성 티켓 1 · 무지개 원석 10
--       Lv.50 만능 각성 티켓 2 · 별빛 보석 20 · 칭호 level_50 '🌟 마을이 기억하는 이름'
--     → 만능 각성 티켓 총 6장(Lv.30·40·45·48·50×2). 1장 = 각성 시 모자란 인형 1마리 대체(전 등급).
--   · 원칙
--       1) 레벨 정본은 player_progress.xp → public._level_from_xp (클라 입력 아님)
--       2) level_reward_claims PK(player_id, level) 로 1회 수령 멱등 · Lv.5~200 확장 여지
--       3) 만능 각성 티켓 정본은 awaken_ticket_ledger(+/-) · save_player 는 원장 잔액으로 덮어쓴다
--       4) 코인·초기화 티켓은 claim_mail_reward 와 같은 방식으로 players.coins/tickets + mailbox 누계에 적는다
--       5) 씨앗·보석·무지개 원석·칭호도 서버가 players.state 에 직접 반영(클라 증가 조작과 무관하게 정본 유지)
--   · 기존 플레이어 데이터(칭호·XP·도감·mine·coins) 는 바꾸지 않는다. 표·RPC·함수 교체만.
--   · 되돌리기: work/level-rewards-deploy/rollback_before_level_rewards.sql 참고(원 함수 정의 백업)
-- 적용: api.supabase.com /v1/projects/{ref}/database/query (SUPABASE_ACCESS_TOKEN)
-- =========================================================

-- ---------- 1) 원장 테이블 ----------
create table if not exists public.level_reward_claims (
  player_id  uuid not null references public.players(id) on delete cascade,
  level      int  not null check (level between 5 and 200),
  claimed_at timestamptz not null default now(),
  primary key (player_id, level)
);
alter table public.level_reward_claims enable row level security;
revoke all on table public.level_reward_claims from public, anon, authenticated;

create table if not exists public.awaken_ticket_ledger (
  id         bigint generated always as identity primary key,
  player_id  uuid not null references public.players(id) on delete cascade,
  delta      int  not null check (delta <> 0),
  source     text not null,          -- 'level_reward' | 'awaken_spend' | 'admin'
  ref        text not null,          -- 'lv30' 등 마일스톤 | 사용 nonce
  created_at timestamptz not null default now(),
  unique (player_id, source, ref)
);
alter table public.awaken_ticket_ledger enable row level security;
revoke all on table public.awaken_ticket_ledger from public, anon, authenticated;

-- ---------- 2) 보상표 정본 (배열/설정 기반 — 확장은 이 배열에 항목 추가) ----------
create or replace function public._level_rewards()
returns jsonb
language sql
immutable
as $$
  select '[
    {"level":5,  "coins":100, "seeds":{"1":3}},
    {"level":10, "coins":200, "tickets":1, "title":"level_10"},
    {"level":15, "coins":300, "seeds":{"2":3}},
    {"level":20, "coins":500, "tickets":2, "seeds":{"3":2}},
    {"level":25, "coins":800, "gems":3, "seeds":{"4":1}},
    {"level":30, "gems":5, "rainbow":3, "awakenTicket":1, "title":"level_30"},
    {"level":35, "gems":8, "rainbow":5},
    {"level":40, "gems":10, "awakenTicket":1, "title":"level_40"},
    {"level":42, "gems":10, "rainbow":5},
    {"level":45, "awakenTicket":1, "gems":10},
    {"level":48, "awakenTicket":1, "rainbow":10},
    {"level":50, "awakenTicket":2, "gems":20, "title":"level_50"}
  ]'::jsonb
$$;
revoke all on function public._level_rewards() from public, anon, authenticated;

create or replace function public._level_reward(p_level int)
returns jsonb
language sql
immutable
as $$
  select e from jsonb_array_elements(public._level_rewards()) e
   where (e->>'level')::int = p_level
   limit 1
$$;
revoke all on function public._level_reward(int) from public, anon, authenticated;

create or replace function public._level_reward_levels()
returns int[]
language sql
immutable
as $$
  select coalesce(array_agg((e->>'level')::int order by (e->>'level')::int), '{}'::int[])
    from jsonb_array_elements(public._level_rewards()) e
$$;
revoke all on function public._level_reward_levels() from public, anon, authenticated;

-- ---------- 3) 만능 각성 티켓 잔액 ----------
create or replace function public._awaken_ticket_balance(p_player_id uuid)
returns int
language sql
stable
security definer
set search_path = 'public', 'pg_temp'
as $$
  select coalesce(sum(delta), 0)::int from public.awaken_ticket_ledger
   where player_id = p_player_id
$$;
revoke all on function public._awaken_ticket_balance(uuid) from public, anon, authenticated;

-- ---------- 4) 칭호 화이트리스트 (level_10 · 30 · 40 · 50) ----------
CREATE OR REPLACE FUNCTION public.title_badge(p_title_id text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case lower(btrim(coalesce(p_title_id,'')))
    -- 수집 (도감)
    when 'sprout'       then '🌱 새싹 집게'
    when 'collector10'  then '🐾 초보 수집가'
    when 'collector30'  then '🧸 인형 애호가'
    when 'collector50'  then '📚 도감 마니아'
    when 'king100'      then '👑 클로 타운 왕'
    when 'collector150' then '💎 전설의 수집가'
    when 'collector200' then '🏛️ 인형 박물관장'
    when 'secret'       then '🌟 별빛 헌터'
    when 'secret5'      then '✨ 기적을 모으는 자'
    when 'secret10'     then '👑 행운의 지배자'
    -- 활동
    when 'potato'           then '🥔 감자 장인'
    when 'potato_farmer'    then '🥔 감자 농장주'
    when 'potato_tycoon'    then '🥔 감자 재벌'
    when 'coin_earner'      then '🪙 티끌 모아 태산'
    when 'coin_rich'        then '💰 클로타운 부자'
    when 'coin_spender'     then '👛 마을의 큰손'
    when 'claw_addict'      then '🕹️ 집게 중독자'
    when 'claw_god'         then '🕹️ 집게의 신'
    when 'lucky'            then '🎟️ 행운의 손'
    when 'shift_veteran'    then '📋 성실한 마을 주민'
    when 'doll_merchant'    then '🧸 인형 상인'
    when 'coin_millionaire' then '💰 클로타운 백만장자'
    when 'winter'       then '🎄 겨울 요정'
    -- 마이룸 (내 방 꾸미기)
    when 'myroom'               then '🏠 인테리어 장인'
    when 'myroom_props10'       then '🪴 소품 수집가'
    when 'myroom_designer30'    then '🛋️ 공간 디자이너'
    when 'myroom_world50'       then '🌍 나만의 작은 세계'
    when 'myroom_strawberry'    then '🍓 딸기우유 주민'
    when 'myroom_christmas'     then '🎄 겨울 마을 주민'
    when 'myroom_moonlight'     then '🌙 별빛 아래 우리 집'
    when 'myroom_magic_dorm'    then '🪄 마법 같은 일상'
    when 'myroom_forest_cabin'  then '🌳 숲속에 살아요'
    when 'myroom_exhibition7'   then '🖼️ 작은 전시회'
    when 'myroom_dept100'       then '🏬 가구 백화점'
    when 'myroom_dream5'        then '🏡 꿈꾸던 집'
    when 'acorn_cottage_master' then '🌰 도토리 오두막의 주인'
    when 'pearl_palace_master' then '🐚 진주 궁전의 주인'
    when 'colorful_atelier_master' then '🎨 색채의 마에스트로'
    when 'flower_magician' then '🌸 꽃의 마법사'
    -- 광산 (새싹 광산 최고 깊이 · 히든 1종)
    when 'mine_first_shovel'    then '⛏️ 반짝이는 첫 삽'
    when 'mine_rainbow_hunter'  then '🌈 무지개 원석 사냥꾼'
    when 'mine_starlit_vein'    then '✨ 별빛 광맥의 주인'
    when 'mine_guardian_angel'  then '👼 무사히 돌아오길'
    -- 히든
    when 'hidden_retry'         then '🔁 다음엔 되겠지'
    when 'hidden_lucky_day'     then '🍀 오늘은 내 날'
    when 'hidden_hamsters'      then '🐹 햄스터 집착광공'
    when 'hidden_owl'           then '🦉 올빼미 주민'
    when 'hidden_hoarder'       then '📦 절대 안 팔아'
    when 'hidden_potatoes'      then '🥔 감자에 진심인 편'
    when 'hidden_broke'         then '🪙 빈털터리'
    when 'hidden_cats'          then '🐈 고양이에게 점령당함'
    when 'hidden_one_more'      then '🎰 하나만 더…'
    when 'hidden_duplicates'    then '🧸 중복의 저주'
    when 'hidden_first_secret'  then '❓ 이게 왜 나와?'
    when 'hidden_starter_room'  then '🏚️ 추억의 자취방'
    -- 컬렉션 완성 (기계별 도감 100%)
    when 'collection_a1' then '🐾 동물들의 친구'
    when 'collection_a2' then '🍙 먹거리 탐험가'
    when 'collection_a3' then '🌿 숲속의 수집가'
    when 'collection_t1' then '🍰 달콤한 왕국의 주인'
    when 'collection_t2' then '🌙 꿈을 모으는 자'
    when 'collection_t3' then '🪄 대마법사'
    when 'collection_s1' then '🎅 산타의 특별한 친구'
    when 'paint_world_master' then '🎨 세상을 물들이는 자'
    when 'bubbly_bathhouse_master' then '🫧 행복은 거품을 타고'
    -- 소원의 분수 (누적 보상 수령)
    when 'wish_first'             then '🌠 첫 번째 소원'
    when 'wish_whisperer'         then '💫 소원을 속삭이는 자'
    when 'wish_star_child'        then '⭐ 별에게 사랑받는 아이'
    when 'wish_miracle_traveler'  then '🪄 기적을 만난 여행자'
    when 'wish_chosen'            then '👑 소원의 분수가 선택한 자'
    -- 푸쉬 뽑기 (테마 도감 완성)
    when 'aquarium_master'        then '🌊 바다가 품은 아이'
    -- 레벨 마일스톤 전용 칭호 (Lv.10 · 30 · 40 · 50)
    when 'level_10'               then '🐤 동네 꼬마'
    when 'level_30'               then '🏡 마을의 단골손님'
    when 'level_40'               then '🏮 골목길이 외운 얼굴'
    when 'level_50'               then '🌟 마을이 기억하는 이름'
    else null
  end
$function$
;

CREATE OR REPLACE FUNCTION public._p0_game_keys()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select array['awakenTicket','awakening','bgm','buff','coins','coinsEarned','coinsSpent','collectionClaims','collectionCompleted','dollsSold','encounter','featureGuides','foodBuff','found','garden','got','hiddenTitles','lastCoin','machine','mailTitles','mailbox','mine','mute','paco','peakCoins','pity','potatoTotal','pulls','pushMachines','residentTour','sandwichDay','sandwichOrders','sandwichPlays','sandwichShifts','shiftsCompleted','streak','theme','tickets','tries','version','vouchers','wins','wishFountain','wishGuest','wishOwner','workshop','workshopTour','workshopWelcome']::text[]
$function$
;


-- ---------- 5) save_player 호환 — awakenTicket 허용 + 서버 원장 덮어쓰기, level_* 칭호는 서버만 ----------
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
    /* 🎟️ 만능 각성 티켓 — 표시 캐시는 서버 원장 잔액으로 항상 덮어쓴다(클라 증가 조작 차단) */
    v_game := jsonb_set(v_game, '{awakenTicket}', to_jsonb(public._awaken_ticket_balance(p_player_id)), true);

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
$function$
;


-- ---------- 6) 레벨 보상 수령 (미수령 마일스톤 일괄 소급 · 멱등) ----------
create or replace function public.claim_level_rewards(p_player_id uuid, p_token text)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'extensions', 'pg_temp'
as $$
declare
  v_row public.players;
  v_state jsonb;
  v_game jsonb;
  v_xp numeric;
  v_level int;
  v_e jsonb;
  v_lv int;
  v_claimed_out jsonb := '[]'::jsonb;
  v_new_count int := 0;
  v_add_c bigint := 0;
  v_add_t bigint := 0;
  v_seeds jsonb := '{}'::jsonb;
  v_gems int := 0;
  v_rainbow int := 0;
  v_titles jsonb := '{}'::jsonb;
  v_title_ids jsonb := '[]'::jsonb;
  v_tid text;
  v_amt int;
  v_coins int;
  v_tickets int;
  v_srv_c bigint;
  v_srv_t bigint;
  v_gdn jsonb;
  v_gtmp jsonb;
  v_ws jsonb;
  v_mine jsonb;
  v_gkey text;
  v_claimed_levels jsonb;
  v_bal int;
begin
  perform public._auth(p_player_id, p_token);
  perform pg_advisory_xact_lock(hashtext('level_rewards:' || p_player_id::text));
  select * into v_row from public.players where id = p_player_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', '로그인이 필요해요');
  end if;

  select coalesce(xp, 0) into v_xp from public.player_progress where player_id = p_player_id;
  v_level := public._level_from_xp(coalesce(v_xp, 0));

  /* 레벨 순으로 아직 안 받은 마일스톤만 수령 처리한다 */
  for v_e in
    select e from jsonb_array_elements(public._level_rewards()) e
     where (e->>'level')::int <= v_level
     order by (e->>'level')::int
  loop
    v_lv := (v_e->>'level')::int;
    insert into public.level_reward_claims(player_id, level)
    values (p_player_id, v_lv)
    on conflict (player_id, level) do nothing;
    continue when not found;                      -- 이미 받음

    v_new_count := v_new_count + 1;
    v_claimed_out := v_claimed_out || jsonb_build_array(
      jsonb_build_object('level', v_lv, 'reward', v_e - 'level'));

    v_add_c := v_add_c + greatest(0, public._mail_int(v_e->>'coins'));
    v_add_t := v_add_t + greatest(0, public._mail_int(v_e->>'tickets'));
    v_gems := v_gems + greatest(0, public._mail_int(v_e->>'gems'))::int;
    v_rainbow := v_rainbow + greatest(0, public._mail_int(v_e->>'rainbow'))::int;

    if jsonb_typeof(v_e->'seeds') = 'object' then
      for v_gkey in select jsonb_object_keys(v_e->'seeds') loop
        v_amt := greatest(0, public._mail_int(v_e->'seeds'->>v_gkey))::int;
        if v_amt > 0 and v_gkey in ('1','2','3','4') then
          v_seeds := jsonb_set(v_seeds, array[v_gkey],
            to_jsonb(public._mail_int(v_seeds->>v_gkey) + v_amt), true);
        end if;
      end loop;
    end if;

    if public._mail_int(v_e->>'awakenTicket') > 0 then
      insert into public.awaken_ticket_ledger(player_id, delta, source, ref)
      values (p_player_id, public._mail_int(v_e->>'awakenTicket')::int, 'level_reward', 'lv' || v_lv)
      on conflict (player_id, source, ref) do nothing;
    end if;

    v_tid := nullif(lower(btrim(coalesce(v_e->>'title', ''))), '');
    if v_tid is not null and public.title_badge(v_tid) is not null then
      v_titles := jsonb_set(v_titles, array[v_tid], 'true'::jsonb, true);
      v_title_ids := v_title_ids || jsonb_build_array(v_tid);
    end if;
  end loop;

  if v_new_count = 0 then
    select coalesce(jsonb_agg(level order by level), '[]'::jsonb) into v_claimed_levels
      from public.level_reward_claims where player_id = p_player_id;
    return jsonb_build_object(
      'ok', true, 'nothing', true, 'level', v_level,
      'claimed', '[]'::jsonb, 'claimedLevels', v_claimed_levels,
      'awakenTicket', public._awaken_ticket_balance(p_player_id),
      'credits', jsonb_build_object(
        'coins',   public._mail_int(v_row.state#>>'{game,mailbox,coinCredits}'),
        'tickets', public._mail_int(v_row.state#>>'{game,mailbox,ticketCredits}')),
      'player', public._player_json(v_row),
      'save_seq', v_row.save_seq,
      'serverNow', (extract(epoch from clock_timestamp()) * 1000)::bigint);
  end if;

  v_coins   := least(greatest(0, v_row.coins   + v_add_c::int), 1000000000);
  v_tickets := least(greatest(0, v_row.tickets + v_add_t::int), 1000000);
  v_srv_c   := public._mail_int(v_row.state#>>'{game,mailbox,coinCredits}')   + v_add_c;
  v_srv_t   := public._mail_int(v_row.state#>>'{game,mailbox,ticketCredits}') + v_add_t;
  v_bal     := public._awaken_ticket_balance(p_player_id);

  v_state := coalesce(v_row.state, '{}'::jsonb);
  v_game  := coalesce(v_state->'game', '{}'::jsonb) || jsonb_build_object(
    'coins',       v_coins,
    'tickets',     v_tickets,
    'coinsEarned', public._mail_int(v_state#>>'{game,coinsEarned}') + v_add_c,
    'peakCoins',   greatest(public._mail_int(v_state#>>'{game,peakCoins}'), v_coins),
    'mailbox',     jsonb_build_object('coinCredits', v_srv_c, 'ticketCredits', v_srv_t),
    'awakenTicket', v_bal);

  if v_titles <> '{}'::jsonb then
    v_game := jsonb_set(v_game, '{mailTitles}',
      coalesce(case when jsonb_typeof(v_game->'mailTitles') = 'object' then v_game->'mailTitles' else '{}'::jsonb end, '{}'::jsonb) || v_titles, true);
  end if;

  /* 정원 씨앗 — garden.seeds[1..4] 에 더하고 revision 을 올린다 */
  if v_seeds <> '{}'::jsonb then
    v_gdn := case when jsonb_typeof(v_game->'garden') = 'object' then v_game->'garden' else '{}'::jsonb end;
    v_gtmp := case when jsonb_typeof(v_gdn->'seeds') = 'object' then v_gdn->'seeds' else '{}'::jsonb end;
    for v_gkey in select jsonb_object_keys(v_seeds) loop
      v_gtmp := jsonb_set(v_gtmp, array[v_gkey],
        to_jsonb(public._mail_int(v_gtmp->>v_gkey) + public._mail_int(v_seeds->>v_gkey)), true);
    end loop;
    v_gdn := v_gdn || jsonb_build_object('seeds', v_gtmp,
      'revision', public._mail_int(v_gdn->>'revision') + 1);
    v_game := jsonb_set(v_game, '{garden}', v_gdn, true);
  end if;

  /* 별빛 보석 — workshop.stock.gem 에 더하고 revision 을 올린다 */
  if v_gems > 0 then
    v_ws := case when jsonb_typeof(v_game->'workshop') = 'object' then v_game->'workshop' else '{}'::jsonb end;
    v_gtmp := case when jsonb_typeof(v_ws->'stock') = 'object' then v_ws->'stock' else '{}'::jsonb end;
    v_gtmp := jsonb_set(v_gtmp, '{gem}', to_jsonb(public._mail_int(v_gtmp->>'gem') + v_gems), true);
    v_ws := v_ws || jsonb_build_object('stock', v_gtmp,
      'revision', public._mail_int(v_ws->>'revision') + 1);
    if not (v_ws ? 'plans')   then v_ws := jsonb_set(v_ws, '{plans}',   '{}'::jsonb); end if;
    if not (v_ws ? 'locked')  then v_ws := jsonb_set(v_ws, '{locked}',  '{}'::jsonb); end if;
    if not (v_ws ? 'crafted') then v_ws := jsonb_set(v_ws, '{crafted}', '{}'::jsonb); end if;
    if not (v_ws ? 'stock')   then v_ws := jsonb_set(v_ws, '{stock}',   '{}'::jsonb); end if;
    if not (v_ws ? 'gift')    then v_ws := jsonb_set(v_ws, '{gift}',    '-1'::jsonb); end if;
    v_game := jsonb_set(v_game, '{workshop}', v_ws, true);
  end if;

  /* 무지개 원석 — mine.rainbow 에 더한다 */
  if v_rainbow > 0 then
    v_mine := case when jsonb_typeof(v_game->'mine') = 'object' then v_game->'mine' else '{}'::jsonb end;
    v_mine := jsonb_set(v_mine, '{rainbow}',
      to_jsonb(public._mail_int(v_mine->>'rainbow') + v_rainbow), true);
    v_game := jsonb_set(v_game, '{mine}', v_mine, true);
  end if;

  v_state := jsonb_set(v_state, '{game}', v_game, true);

  update public.players
     set coins    = v_coins,
         tickets  = v_tickets,
         state    = v_state,
         save_seq = save_seq + 1
   where id = p_player_id
   returning * into v_row;

  select coalesce(jsonb_agg(level order by level), '[]'::jsonb) into v_claimed_levels
    from public.level_reward_claims where player_id = p_player_id;

  return jsonb_build_object(
    'ok', true,
    'level', v_level,
    'claimed', v_claimed_out,
    'claimedLevels', v_claimed_levels,
    'rewards', jsonb_build_object(
      'coins', v_add_c,
      'tickets', v_add_t,
      'seeds', v_seeds,
      'gems', v_gems,
      'rainbow', v_rainbow,
      'awakenTicket', (select coalesce(sum(delta), 0)::int from public.awaken_ticket_ledger
                        where player_id = p_player_id and source = 'level_reward'),
      'titles', v_title_ids),
    'awakenTicket', v_bal,
    'credits', jsonb_build_object('coins', v_srv_c, 'tickets', v_srv_t),
    'player', public._player_json(v_row),
    'save_seq', v_row.save_seq,
    'serverNow', (extract(epoch from clock_timestamp()) * 1000)::bigint);
end
$$;
revoke all on function public.claim_level_rewards(uuid, text) from public;
grant execute on function public.claim_level_rewards(uuid, text) to anon, authenticated;

-- ---------- 7) 레벨 보상 현황(읽기 전용) — 모달 표시용 ----------
create or replace function public.get_level_reward_state(p_player_id uuid, p_token text)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'extensions', 'pg_temp'
as $$
declare
  v_xp numeric;
  v_level int;
  v_claimed jsonb;
begin
  perform public._auth(p_player_id, p_token);
  select coalesce(xp, 0) into v_xp from public.player_progress where player_id = p_player_id;
  v_level := public._level_from_xp(coalesce(v_xp, 0));
  select coalesce(jsonb_agg(level order by level), '[]'::jsonb) into v_claimed
    from public.level_reward_claims where player_id = p_player_id;
  return jsonb_build_object(
    'ok', true,
    'level', v_level,
    'claimed', v_claimed,
    'awakenTicket', public._awaken_ticket_balance(p_player_id),
    'serverNow', (extract(epoch from clock_timestamp()) * 1000)::bigint);
end
$$;
revoke all on function public.get_level_reward_state(uuid, text) from public;
grant execute on function public.get_level_reward_state(uuid, text) to anon, authenticated;

-- ---------- 8) 만능 각성 티켓 1장 차감 (nonce 멱등) ----------
create or replace function public.spend_awaken_ticket(
  p_player_id uuid, p_token text, p_nonce text, p_doll_id text)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'extensions', 'pg_temp'
as $$
declare
  v_bal int;
  v_new int;
begin
  perform public._auth(p_player_id, p_token);
  if p_nonce is null or p_nonce !~ '^[A-Za-z0-9_-]{8,64}$' then
    raise exception 'invalid nonce';
  end if;
  if p_doll_id is null or length(btrim(p_doll_id)) < 1 or length(p_doll_id) > 64 then
    raise exception 'invalid doll';
  end if;
  perform pg_advisory_xact_lock(hashtext('awaken_ticket:' || p_player_id::text));
  /* 같은 nonce 재호출 = 이미 차감됨 (멱등 성공 · 중복 차감 없음) */
  if exists (select 1 from public.awaken_ticket_ledger
              where player_id = p_player_id and source = 'awaken_spend' and ref = p_nonce) then
    return jsonb_build_object('ok', true, 'duplicate', true,
      'awakenTicket', public._awaken_ticket_balance(p_player_id));
  end if;
  v_bal := public._awaken_ticket_balance(p_player_id);
  if v_bal < 1 then
    return jsonb_build_object('ok', false, 'error', 'no_ticket', 'awakenTicket', v_bal);
  end if;
  insert into public.awaken_ticket_ledger(player_id, delta, source, ref)
  values (p_player_id, -1, 'awaken_spend', p_nonce);
  v_new := public._awaken_ticket_balance(p_player_id);
  /* 표시 캐시(state.game.awakenTicket)도 즉시 원장 잔액으로 맞춘다(save_seq 는 올리지 않는다) */
  update public.players
     set state = jsonb_set(coalesce(state, '{}'::jsonb), '{game,awakenTicket}', to_jsonb(v_new), true)
   where id = p_player_id;
  return jsonb_build_object('ok', true, 'awakenTicket', v_new);
end
$$;
revoke all on function public.spend_awaken_ticket(uuid, text, text, text) from public;
grant execute on function public.spend_awaken_ticket(uuid, text, text, text) to anon, authenticated;
