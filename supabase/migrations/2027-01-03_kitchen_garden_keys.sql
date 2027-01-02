-- 🌱 내 텃밭 · 마을 식당 요리 — 클라우드 저장 키 'kitchen' 허용
-- 상태: 미적용 (Draft PR 동반 파일 — 운영 Supabase 에 실행하지 않았다)
--
-- 배경
-- · 클라이언트는 profile.kitchen = { v, revision, plots[], stock{}, harvests, planted } 를
--   js/kitchen-core.js 로 만들고 game().commitProfile → Store.set('profile', next) 로 저장한다.
-- · 운영 save_player 는 public._p0_game_keys() 화이트리스트에 있는 game 키만 남기므로,
--   이 함수에 'kitchen' 이 없으면 서버 상태에서 kitchen 이 사라진다.
-- · 적용 전에도 클라이언트 js/cloud.js 가 "서버 상태에 kitchen 이 없으면 이 기기 값을 메운다"로
--   기기 저장을 지키고, kitchen.revision 이 낮아지는 저장을 막는다. 다만 다른 기기와의 kitchen
--   동기화는 이 마이그레이션을 적용한 뒤에야 된다.
--
-- 주의
-- · 실행 전 운영 DB 의 최신 public._p0_game_keys() 정의를 다시 확인해 이 목록과 대조한다
--   (마지막 확인: supabase/migrations/2026-12-23_level_rewards_awaken_ticket.sql).
-- · 되돌리기: 아래 배열에서 'kitchen' 만 빼고 다시 실행.
CREATE OR REPLACE FUNCTION public._p0_game_keys()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select array['awakenTicket','awakening','bgm','buff','coins','coinsEarned','coinsSpent','collectionClaims','collectionCompleted','dollsSold','encounter','featureGuides','foodBuff','found','garden','got','hiddenTitles','kitchen','lastCoin','machine','mailTitles','mailbox','mine','mute','paco','peakCoins','pity','potatoTotal','pulls','pushMachines','residentTour','sandwichDay','sandwichOrders','sandwichPlays','sandwichShifts','shiftsCompleted','streak','theme','tickets','tries','version','vouchers','wins','wishFountain','wishGuest','wishOwner','workshop','workshopTour','workshopWelcome']::text[]
$function$;
