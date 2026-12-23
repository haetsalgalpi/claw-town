-- =========================================================
-- ⛏️ 광산 칭호 4종 — 서버 화이트리스트 등록 (2026-12-23)
--   · 시은 님 확정 · 모모 기획(office_messages id=110) 광산 칭호 4종
--     1) mine_first_shovel   '⛏️ 반짝이는 첫 삽'        — 광산 최고 깊이 50m  (일반 · 고급)
--     2) mine_rainbow_hunter '🌈 무지개 원석 사냥꾼'    — 히든 · 한 판 무지개 원석 10개 (hiddenTitles.unlocked)
--     3) mine_starlit_vein   '✨ 별빛 광맥의 주인'      — 광산 최고 깊이 200m (일반 · 희귀)
--     4) mine_guardian_angel '👼 무사히 돌아오길'       — 광산 최고 깊이 350m (일반 · 전설)
--   · set_player_title 은 title_badge(id) 가 null 이 아니면 장착을 허용하고,
--     save_player 는 hiddenTitles.unlocked 를 _p0_hidden_title_ids() 로 거른다.
--     → 두 함수만 교체하면 장착·표시·히든 해금 저장이 함께 열린다.
--   · 기존 플레이어 데이터(칭호·XP·도감·mine) 수정 없음. CREATE OR REPLACE 라 기존 ACL 도 유지된다.
--   · 되돌리기: work/mine-titles-deploy/backup_before_title_badge.sql ·
--              backup_before__p0_hidden_title_ids.sql 을 그대로 실행.
-- 적용: api.supabase.com /v1/projects/{ref}/database/query (SUPABASE_ACCESS_TOKEN)
-- =========================================================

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
    else null
  end
$function$
;

CREATE OR REPLACE FUNCTION public._p0_hidden_title_ids()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select array['hidden_broke','hidden_cats','hidden_duplicates','hidden_first_secret','hidden_hamsters','hidden_hoarder','hidden_lucky_day','hidden_one_more','hidden_owl','hidden_potatoes','hidden_retry','hidden_starter_room','mine_rainbow_hunter']::text[]
$function$
;
