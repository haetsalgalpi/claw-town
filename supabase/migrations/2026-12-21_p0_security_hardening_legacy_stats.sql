-- 보완: 구 세이브의 누적 통계 키(pulls·wins)도 화이트리스트에 포함해 보존 (2026-12-21)
CREATE OR REPLACE FUNCTION public._p0_game_keys()
 RETURNS text[]
 LANGUAGE sql IMMUTABLE
AS $function$
  select array['awakening','bgm','buff','coins','coinsEarned','coinsSpent','collectionClaims','collectionCompleted','dollsSold','encounter','featureGuides','foodBuff','found','garden','got','hiddenTitles','lastCoin','machine','mailTitles','mailbox','mine','mute','paco','peakCoins','pity','potatoTotal','pulls','pushMachines','residentTour','sandwichDay','sandwichOrders','sandwichPlays','sandwichShifts','shiftsCompleted','streak','theme','tickets','tries','version','vouchers','wins','wishFountain','wishGuest','wishOwner','workshop','workshopTour','workshopWelcome']::text[]
$function$;
