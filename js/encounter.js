/* =========================================================
   js/encounter.js — KST 하루 2~3회 우연한 만남(랜덤 인카운터) + 뽑기 성공 반응
   ---------------------------------------------------------
   · 마을 지도 · 뽑기방 · 식당 · 정원 · 공방 · 마이룸 · 상점(myroom-interior) ·
     도감(dex) · 이벤트(events)에 들어설 때 일정 확률로
     리나 · 파코 · 에단이 다가와 말을 건다.
     (광산·미니게임은 집중을 방해하지 않도록 넣지 않는다)
   · 2026-12-25 VoiceFix1 (#46056 · #46065):
     - 대사 51종 → 90종(리나·파코·에단 각 30종)으로 확장. 상점·도감·이벤트 추가.
       미연결 추임새 17종 모두 연결(82/82)하고 같은 소리가 같은 화면에서 겹치지 않게 분산.
     - 너무 잦고 접속 초반에 몰리던 문제 해결:
       CHANCE 0.50 → 0.30, 하루 상한 2~3회(roll 50%로 2회/3회, MAX_CAP=3),
       직전 일반 인카운터로부터 최소 15분(COOLDOWN_MS) 지나야 다시 뜬다.
       lastAt/lastAnyAt 을 프로필(encounter)에 저장해 앱을 껐다 켜도 유지한다.
     - 뽑기 성공 반응(claw:doll-won): 일반 화면 인카운터와 분리된 전용 풀(12종).
       확률 25% / 신규·3·4성 40%, 최소 5분 간격, 하루 최대 4회,
       직전 인카운터·성공 반응과 30초 겹침 방지(lastAnyAt).
   · 같은 날 같은 대사를 다시 보여 주지 않는다.
   · 튜토리얼·기능 안내·다른 창이 떠 있으면 조용히 건너뛴다.
   · 우선순위: 로그인 추천(환영 로그인)·튜토리얼·안내 창이 먼저다.
     열린 창이 있거나, 계정의 ResidentTour 가 아직 끝나지 않았거나,
     아직 아무것도 해 보지 않은 비로그인 신규 방문자면 띄우지 않는다.
     앱 첫 로드 직후에도 공지·안내가 뜰 시간을 두고, 초기 화면 전환은
     예약하지 않는다.
   ========================================================= */
(function () {
  'use strict';

  const CHANCE = 0.30;        /* 화면에 들어설 때 한 번 시도할 확률 */
  const CAP_SECOND = 0.5;     /* 하루 상한을 2회로 뽑을 확률(나머지 50%는 3회) */
  const MAX_CAP = 3;          /* 하루 일반 인카운터 최대 상한 */
  const MIN_CAP = 2;          /* 하루 일반 인카운터 최소 상한 */
  const COOLDOWN_MS = 15 * 60 * 1000;   /* 직전 일반 인카운터로부터 최소 15분 */
  const DELAY_MS = 700;       /* 화면이 그려진 뒤 살짝 기다렸다가 인사 */
  const BOOT_GRACE_MS = 1800; /* 앱 첫 로드 직후 — 공지·로그인 추천·튜토리얼이 먼저 뜰 유예 */
  const WON_CHANCE = 0.25;            /* 뽑기 성공 반응 확률(일반) */
  const WON_CHANCE_HIGH = 0.40;       /* 신규(isNew)·3·4성은 조금 더 */
  const WON_COOLDOWN_MS = 5 * 60 * 1000; /* 직전 뽑기 성공 반응으로부터 최소 5분 */
  const WON_DAILY_CAP = 4;            /* 하루 뽑기 성공 반응 최대 횟수 */
  const WON_ANY_GUARD_MS = 30 * 1000; /* 직전 인카운터·성공 반응과 30초 겹침 방지 */
  const WON_DELAY_MS = 500;           /* 결과 모달이 닫힌 뒤 살짝 기다렸다가 반응 */
  const WELCOME_KEY = 'clawWelcomeLoginClosed';   /* js/cloud.js 첫 진입 환영 로그인 창 닫힘 표식 */
  const SCREENS = ['map', 'lobby', 'diner', 'garden', 'workshop', 'myroom',
    'myroom-interior', 'dex', 'events'];
  const bootAt = Date.now();
  let screenEvents = 0;       /* claw:screen 횟수 — 1번째는 앱 초기 화면 전환 */

  /* ---------- 인카운터 대사 90종 ----------
     voice: 연결된 음성 ID(없으면 텍스트·표정만). 본편 더빙(rina_06 등) 또는
            추가 효과음·감탄사(rina_sfx_* 등). knock: 마이룸 문 두드리는 소리 */
  const ENTRIES = [
    /* 🎀 리나 30종 — 식당·뽑기방·마을 지도·공방·정원·마이룸·상점·도감·이벤트 */
    { id: 'rina_food_01', npc: 'rina', screen: 'diner', pose: 'cheer', voice: 'rina_06',
      text: '킁킁, 맛있는 냄새! 난 놀러 가기 전에 여기서 밥부터 먹어.' },
    { id: 'rina_food_02', npc: 'rina', screen: 'diner', pose: 'praise', voice: 'rina_sfx_hihi2',
      text: '난 감자가 제일 좋아! 넌 뭐가 좋아?' },
    { id: 'rina_food_03', npc: 'rina', screen: 'diner', pose: 'hug', voice: 'rina_sfx_annyeong2',
      text: '안녕! 내 옆자리 비었어. 앉을래?' },
    { id: 'rina_food_04', npc: 'rina', screen: 'diner', pose: 'wave', voice: 'rina_sfx_eum2',
      text: '음… 오늘은 뭐 먹을까?' },
    { id: 'rina_diner_05', npc: 'rina', screen: 'diner', pose: 'wave', voice: 'rina_sfx_annyeong',
      text: '안녕! 나도 밥 먹으러 왔어! 같이 앉을래?' },
    { id: 'rina_diner_06', npc: 'rina', screen: 'diner', pose: 'hug', voice: 'rina_sfx_hehe',
      text: '헤헤, 역시 여기 감자가 최고야! 너도 한 입 먹을래?' },
    { id: 'rina_lobby_01', npc: 'rina', screen: 'lobby', pose: 'point', voice: 'rina_sfx_uwa',
      text: '우와, 불 켜졌다! 저기 봐, 반짝반짝해!' },
    { id: 'rina_lobby_02', npc: 'rina', screen: 'lobby', pose: 'surprise', voice: 'rina_sfx_eum',
      text: '음… 넌 어떤 인형이 좋아? 난 귀가 쫑긋한 애!' },
    { id: 'rina_lobby_03', npc: 'rina', screen: 'lobby', pose: 'cheer', voice: 'rina_sfx_eua',
      text: '으아! 저기 새 인형이 반짝반짝해! 얼른 뽑아 보자!' },
    { id: 'rina_lobby_04', npc: 'rina', screen: 'lobby', pose: 'praise', voice: 'rina_sfx_hihi',
      text: '히히! 오늘은 어떤 친구가 나올까? 두근두근!' },
    { id: 'rina_map_01', npc: 'rina', screen: 'map', pose: 'cheer', voice: 'rina_sfx_hihihi',
      text: '히히히! 마을 한 바퀴 도는 중이야? 나도 같이 걸을까?' },
    { id: 'rina_map_02', npc: 'rina', screen: 'map', pose: 'point', voice: 'rina_sfx_ei',
      text: '에이~ 그냥 나랑 같이 마을 한 바퀴 걷자!' },
    { id: 'rina_map_03', npc: 'rina', screen: 'map', pose: 'surprise', voice: 'rina_sfx_a',
      text: '아! 저기 뽑기방 불이 반짝인다! 가 보자!' },
    { id: 'rina_map_04', npc: 'rina', screen: 'map', pose: 'wave', voice: 'rina_sfx_annyeong2',
      text: '안녕! 그럼 같이 가 보자!' },
    { id: 'rina_workshop_01', npc: 'rina', screen: 'workshop', pose: 'excited', voice: 'rina_sfx_jjajan',
      text: '짜잔! 아빠 공방 구경하러 왔어! 여기서 가구가 뚝딱 만들어져!' },
    { id: 'rina_workshop_02', npc: 'rina', screen: 'workshop', pose: 'cheer', voice: 'rina_sfx_a',
      text: '아! 나도 예쁜 가구 만들어 보고 싶다!' },
    { id: 'rina_garden_01', npc: 'rina', screen: 'garden', pose: 'surprise', voice: 'rina_sfx_uwa2',
      text: '우와! 여기 꽃 향기 진짜 좋다! 너도 맡아 봐!' },
    { id: 'rina_garden_02', npc: 'rina', screen: 'garden', pose: 'praise', voice: 'rina_sfx_hihihi',
      text: '히히히! 여기 꽃 향기 진짜 좋다! 같이 좀 앉아 있을래?' },
    { id: 'rina_myroom_01', npc: 'rina', screen: 'myroom', pose: 'wave', voice: 'rina_sfx_mwohae', knock: true,
      text: '똑똑! 뭐 해? 나도 방 구경시켜 줘!' },
    { id: 'rina_myroom_02', npc: 'rina', screen: 'myroom', pose: 'wave', voice: 'rina_sfx_annyeong', knock: true,
      text: '똑똑! 안녕! 오늘은 방에 뭐 놓았는지 보러 왔어!' },
    { id: 'rina_shop_01', npc: 'rina', screen: 'myroom-interior', pose: 'excited', voice: 'rina_sfx_eo',
      text: '어! 여기서 보니까 더 반갑네! 나도 예쁜 가구 구경 중이야.' },
    { id: 'rina_shop_02', npc: 'rina', screen: 'myroom-interior', pose: 'thinking', voice: 'rina_sfx_eum',
      text: '음… 너도 뭐 사러 왔어? 나 마음에 드는 거 찾는 중이야!' },
    { id: 'rina_shop_03', npc: 'rina', screen: 'myroom-interior', pose: 'wave', voice: 'rina_sfx_danyeowasseo',
      text: '다녀왔어? 알바 끝나고 바로 쇼핑 가는 거야?' },
    { id: 'rina_shop_04', npc: 'rina', screen: 'myroom-interior', pose: 'point', voice: 'rina_sfx_ok',
      text: '오케이! 이 가구 꽤 귀엽다. 너는 뭐가 마음에 들어?' },
    { id: 'rina_dex_01', npc: 'rina', screen: 'dex', pose: 'surprise', voice: 'rina_sfx_eua2',
      text: '으아! 이거 진짜 귀엽다! 넌 어떤 친구가 제일 좋아?' },
    { id: 'rina_dex_02', npc: 'rina', screen: 'dex', pose: 'praise', voice: 'rina_sfx_uwa2',
      text: '와! 여기 모은 인형들 다 너 거야? 대단하다!' },
    { id: 'rina_dex_03', npc: 'rina', screen: 'dex', pose: 'cheer', voice: 'rina_sfx_hihi2',
      text: '히히, 한 테마가 다 모이면 칭호도 받을 수 있대! 조금만 더 힘내!' },
    { id: 'rina_events_01', npc: 'rina', screen: 'events', pose: 'hug', voice: 'rina_sfx_gamsa',
      text: '와, 소원 빌어 줘서 감사합니다! 나도 빌어 줄게!' },
    { id: 'rina_events_02', npc: 'rina', screen: 'events', pose: 'secret', voice: 'rina_sfx_eum2',
      text: '음… 오늘은 어떤 소원을 빌 거야? 나한테는 비밀이야!' },
    { id: 'rina_events_03', npc: 'rina', screen: 'events', pose: 'excited', voice: 'rina_sfx_eua',
      text: '으아! 오늘 좋은 일 생길 것 같아! 나 느낌이 와!' },

    /* 🛠️ 파코 30종 — 공방·식당·뽑기방·마을 지도·정원·마이룸·상점·도감·이벤트 */
    { id: 'paco_shop_01', npc: 'paco', screen: 'workshop', pose: 'gentle', voice: 'paco_02',
      text: '궁금한 게 있으면 언제든 찾아와.' },
    { id: 'paco_shop_02', npc: 'paco', screen: 'workshop', pose: 'default', voice: 'paco_sfx_eoseowa',
      text: '어서 와. 오늘은 어떤 걸 만들어 볼까?' },
    { id: 'paco_shop_03', npc: 'paco', screen: 'workshop', pose: 'sewing', voice: 'paco_sfx_ja',
      text: '자, 재료를 모으는 것도 작업의 절반이야. 정원에서 온 꽃은 특히 예쁘게 살아나지.' },
    { id: 'paco_shop_04', npc: 'paco', screen: 'workshop', pose: 'plush', voice: 'paco_09',
      text: '리나는 어릴 때부터 인형을 참 좋아했어. 지금도 그렇지만.' },
    { id: 'paco_shop_05', npc: 'paco', screen: 'workshop', pose: 'thinking', voice: 'paco_sfx_eum',
      text: '가구는 방의 표정을 바꿔. 네 방은 요즘 어떤 표정을 하고 있나 궁금하네.' },
    { id: 'paco_shop_06', npc: 'paco', screen: 'workshop', pose: 'gentle', voice: 'paco_sfx_eum2',
      text: '음… 일이 잘 안 풀릴 땐 손을 잠시 쉬게 해. 나는 그럴 때 따뜻한 차를 마셔.' },
    { id: 'paco_shop_07', npc: 'paco', screen: 'workshop', pose: 'default', voice: 'paco_sfx_haha',
      text: '리나가 네 방 이야기를 하면 눈이 반짝반짝해. 나도 한번 구경 가고 싶을 정도야.' },
    { id: 'paco_shop_08', npc: 'paco', screen: 'workshop', pose: 'gentle', voice: 'paco_sfx_annyeong',
      text: '안녕? 공방에 들렀구나. 오늘은 뭘 만들어 볼까?' },
    { id: 'paco_diner_01', npc: 'paco', screen: 'diner', pose: 'gentle', voice: 'paco_sfx_o',
      text: '오! 여기 식당 차가 꽤 향긋하군.' },
    { id: 'paco_diner_02', npc: 'paco', screen: 'diner', pose: 'thinking', voice: 'paco_sfx_eum2',
      text: '음… 오늘은 따뜻한 차 한 잔 마시러 왔어. 너도 한잔할래?' },
    { id: 'paco_diner_03', npc: 'paco', screen: 'diner', pose: 'default', voice: 'paco_sfx_hehe',
      text: '흐흐, 감자 요리 냄새가 솔솔 나는구나.' },
    { id: 'paco_lobby_01', npc: 'paco', screen: 'lobby', pose: 'surprised', voice: 'paco_sfx_eora',
      text: '어라? 리나가 여기 있다고 해서 왔는데… 인형들이 참 많군.' },
    { id: 'paco_lobby_02', npc: 'paco', screen: 'lobby', pose: 'default', voice: 'paco_sfx_eottae',
      text: '어때, 오늘은 어떤 인형이 눈에 들어와?' },
    { id: 'paco_map_01', npc: 'paco', screen: 'map', pose: 'default', voice: 'paco_sfx_annyeong',
      text: '안녕? 마을 산책하던 길에 인사하려고 왔어.' },
    { id: 'paco_map_02', npc: 'paco', screen: 'map', pose: 'gentle', voice: 'paco_sfx_eo',
      text: '어? 여기서 만날 줄 몰랐네. 날씨가 좋아서 잠깐 걸어 나왔지.' },
    { id: 'paco_map_03', npc: 'paco', screen: 'map', pose: 'default', voice: 'paco_sfx_eora2',
      text: '어라? 마을 한 바퀴 도는 중인가? 날씨가 좋아 기분이 좋군.' },
    { id: 'paco_garden_01', npc: 'paco', screen: 'garden', pose: 'thinking', voice: 'paco_sfx_eora',
      text: '어라? 이 꽃들은 가구를 만들기에 참 좋은 재료가 되지.' },
    { id: 'paco_garden_02', npc: 'paco', screen: 'garden', pose: 'gentle', voice: 'paco_sfx_heoheo',
      text: '허허, 정원은 볼 때마다 마음이 편안해지는구나.' },
    { id: 'paco_garden_03', npc: 'paco', screen: 'garden', pose: 'gentle', voice: 'paco_sfx_annyeong2',
      text: '안녕? 정원에 새 꽃이 폈군. 좋은 재료가 되겠어.' },
    { id: 'paco_myroom_01', npc: 'paco', screen: 'myroom', pose: 'gentle', voice: 'paco_sfx_annyeong2', knock: true,
      text: '똑똑. 안녕? 네 방 분위기가 궁금해서 잠깐 들렀어.' },
    { id: 'paco_shop_09', npc: 'paco', screen: 'myroom-interior', pose: 'default', voice: 'paco_sfx_eora2',
      text: '어라? 손님이네. 필요한 재료 있으면 천천히 둘러봐.' },
    { id: 'paco_shop_10', npc: 'paco', screen: 'myroom-interior', pose: 'gentle', voice: 'paco_sfx_ja',
      text: '자, 천천히 구경하게. 마음에 드는 가구가 있으면 말하고.' },
    { id: 'paco_shop_11', npc: 'paco', screen: 'myroom-interior', pose: 'thinking', voice: 'paco_sfx_eottae',
      text: '어때, 이번에 새로 들어온 가구들도 꽤 괜찮지?' },
    { id: 'paco_shop_12', npc: 'paco', screen: 'myroom-interior', pose: 'default', voice: 'paco_sfx_hehe',
      text: '흐흐, 고르는 얼굴부터 즐거워 보이는군. 천천히 보게.' },
    { id: 'paco_dex_01', npc: 'paco', screen: 'dex', pose: 'thinking', voice: 'paco_sfx_eum',
      text: '음… 도감을 펼쳐 보는구나. 꽤 많이 모았네.' },
    { id: 'paco_dex_02', npc: 'paco', screen: 'dex', pose: 'gentle', voice: 'paco_sfx_heoheo',
      text: '허허, 도감 한 칸 채우는 재미가 쏠쏠하지.' },
    { id: 'paco_dex_03', npc: 'paco', screen: 'dex', pose: 'default', voice: 'paco_sfx_o',
      text: '오, 이 친구는 내 공방 재료로도 쓸 수 있겠는데.' },
    { id: 'paco_events_01', npc: 'paco', screen: 'events', pose: 'default', voice: 'paco_sfx_haha',
      text: '하하, 소원의 분수라… 나도 젊을 때 한 번 빌어 봤지.' },
    { id: 'paco_events_02', npc: 'paco', screen: 'events', pose: 'gentle', voice: 'paco_sfx_eoseowa',
      text: '어서 와, 분수 앞에 서는 걸 보니 소원 빌러 왔나?' },
    { id: 'paco_events_03', npc: 'paco', screen: 'events', pose: 'thinking', voice: 'paco_sfx_o2',
      text: '오? 오늘은 소원을 빌러 왔구나. 어떤 소원일지 궁금하군.' },

    /* 🌿 에단 30종 — 정원·식당·뽑기방·마을 지도·공방·마이룸·상점·도감·이벤트 */
    { id: 'ethan_garden_01', npc: 'ethan', screen: 'garden', pose: 'default', voice: 'ethan_05',
      text: '궁금한 게 생기면 언제든 편하게 물어보세요. 이웃이잖아요, 우리.' },
    { id: 'ethan_garden_02', npc: 'ethan', screen: 'garden', pose: 'thinking', voice: 'ethan_sfx_eum2',
      text: '천천히 하셔도 돼요. 전 매일 새싹이 얼마나 컸나 보는 게 참 좋더라고요.' },
    { id: 'ethan_garden_03', npc: 'ethan', screen: 'garden', pose: 'default', voice: 'ethan_sfx_a2',
      text: '아! 오늘은 어떤 씨앗을 심어 볼까요? 저는 아직 못 본 꽃이 있으면 좋겠네요.' },
    { id: 'ethan_garden_04', npc: 'ethan', screen: 'garden', pose: 'happy', voice: 'ethan_sfx_hehe',
      text: '후후, 물을 주고 나면 잎이 조금 더 반짝이는 것 같지 않나요? 기분 탓일지도 모르지만요.' },
    { id: 'ethan_garden_05', npc: 'ethan', screen: 'garden', pose: 'shy', voice: 'ethan_sfx_eum',
      text: '음… 정원에 앉아 있으면 마음이 느긋해져요. 오늘은 조금 천천히 걸어 보세요.' },
    { id: 'ethan_garden_06', npc: 'ethan', screen: 'garden', pose: 'thinking', voice: 'ethan_sfx_eum3',
      text: '꽃마다 피는 시간이 다 달라서, 기다리는 동안에도 볼 게 참 많답니다.' },
    { id: 'ethan_garden_07', npc: 'ethan', screen: 'garden', pose: 'worried', voice: 'ethan_sfx_eoseo2',
      text: '어서오세요… 혹시 오늘 마음이 조금 무거웠다면, 여기서 잠깐 쉬어 가세요. 제가 옆에 있을게요.' },
    { id: 'ethan_garden_08', npc: 'ethan', screen: 'garden', pose: 'happy', voice: 'ethan_sfx_eora3',
      text: '어라? 오늘 새싹이 또 쑥 자랐네요. 보러 와 주셔서 기뻐요.' },
    { id: 'ethan_garden_09', npc: 'ethan', screen: 'garden', pose: 'default', voice: 'ethan_sfx_annyeong',
      text: '안녕하세요! 오늘도 새싹 보러 오셨군요.' },
    { id: 'ethan_diner_01', npc: 'ethan', screen: 'diner', pose: 'default', voice: 'ethan_sfx_eoseo',
      text: '어서오세요. 여기 식당 차도 참 따뜻하네요.' },
    { id: 'ethan_diner_02', npc: 'ethan', screen: 'diner', pose: 'shy', voice: 'ethan_sfx_a',
      text: '아, 마침 따뜻한 차를 마시러 왔어요. 옆자리 비어 있어요.' },
    { id: 'ethan_lobby_01', npc: 'ethan', screen: 'lobby', pose: 'surprised', voice: 'ethan_sfx_wa',
      text: '와~ 인형이 이렇게 많네요! 리나 씨가 좋아할 만한 친구들이에요.' },
    { id: 'ethan_lobby_02', npc: 'ethan', screen: 'lobby', pose: 'thinking', voice: 'ethan_sfx_eum2',
      text: '음… 어떤 인형이 마음에 드세요? 저는 귀가 쫑긋한 친구가 좋더라고요.' },
    { id: 'ethan_map_01', npc: 'ethan', screen: 'map', pose: 'happy', voice: 'ethan_sfx_wa3',
      text: '와… 마을 길에 꽃이 이렇게 많이 폈어요. 걸어 다니기 좋네요.' },
    { id: 'ethan_map_02', npc: 'ethan', screen: 'map', pose: 'default', voice: 'ethan_sfx_eora',
      text: '어라? 여기서 만나다니 반가워요. 마을 산책 중이셨어요?' },
    { id: 'ethan_map_03', npc: 'ethan', screen: 'map', pose: 'happy', voice: 'ethan_sfx_eoseo',
      text: '어서오세요. 마을을 걷다 보면 기분이 참 좋아져요.' },
    { id: 'ethan_workshop_01', npc: 'ethan', screen: 'workshop', pose: 'surprised', voice: 'ethan_sfx_eora2',
      text: '어라? 여기가 가구를 만드는 공방이군요. 나무 냄새가 좋네요.' },
    { id: 'ethan_workshop_02', npc: 'ethan', screen: 'workshop', pose: 'thinking', voice: 'ethan_sfx_jamkkan',
      text: '잠깐만요… 이 나무결, 정말 예쁘네요. 파코 씨 솜씨는 대단하세요.' },
    { id: 'ethan_workshop_03', npc: 'ethan', screen: 'workshop', pose: 'happy', voice: 'ethan_sfx_wa3',
      text: '와… 이 가구, 정말 정성이 느껴지네요.' },
    { id: 'ethan_myroom_01', npc: 'ethan', screen: 'myroom', pose: 'shy', voice: 'ethan_sfx_eum3', knock: true,
      text: '똑똑, 실례할게요. 음… 혹시 방에 꽃 놓을 자리도 있나요?' },
    { id: 'ethan_myroom_02', npc: 'ethan', screen: 'myroom', pose: 'happy', voice: 'ethan_sfx_hehe', knock: true,
      text: '후후, 똑똑. 방 안이 참 아늑하네요. 꽃을 놓을 자리도 있나요?' },
    { id: 'ethan_shop_01', npc: 'ethan', screen: 'myroom-interior', pose: 'default', voice: 'ethan_sfx_annyeong',
      text: '안녕하세요! 여기서 뵙다니 반가워요. 씨앗 사러 오셨어요?' },
    { id: 'ethan_shop_02', npc: 'ethan', screen: 'myroom-interior', pose: 'happy', voice: 'ethan_sfx_wa',
      text: '와~ 여기 가구들이 정말 예쁘네요. 어떤 걸 사 볼까요?' },
    { id: 'ethan_shop_03', npc: 'ethan', screen: 'myroom-interior', pose: 'shy', voice: 'ethan_sfx_a',
      text: '아, 마음에 드는 가구를 찾으셨나요? 저도 하나 골라 보고 있어요.' },
    { id: 'ethan_dex_01', npc: 'ethan', screen: 'dex', pose: 'happy', voice: 'ethan_sfx_wa2',
      text: '와~ 여기 모은 인형들, 정말 귀엽네요!' },
    { id: 'ethan_dex_02', npc: 'ethan', screen: 'dex', pose: 'default', voice: 'ethan_sfx_eora',
      text: '어라? 이 친구는 처음 보는 것 같아요. 도감에 잘 기록해 두세요.' },
    { id: 'ethan_dex_03', npc: 'ethan', screen: 'dex', pose: 'thinking', voice: 'ethan_sfx_eora2',
      text: '어라? 한 테마가 거의 다 모였네요. 조금만 더 힘내요!' },
    { id: 'ethan_events_01', npc: 'ethan', screen: 'events', pose: 'happy', voice: 'ethan_sfx_a2',
      text: '아! 오늘은 어떤 소원을 빌러 오셨어요?' },
    { id: 'ethan_events_02', npc: 'ethan', screen: 'events', pose: 'thinking', voice: 'ethan_sfx_eum',
      text: '음… 소원의 분수는 참 신기하죠. 저도 매일 들러요.' },
    { id: 'ethan_events_03', npc: 'ethan', screen: 'events', pose: 'default', voice: 'ethan_sfx_eoseo2',
      text: '어서오세요… 오늘 운세가 꽤 좋게 나왔어요. 좋은 일이 있을 거예요.' },
  ];

  /* ---------- 뽑기 성공 반응 12종 (일반 인카운터와 분리) ----------
     rare: true — 새 인형(isNew)이나 3·4성 이상일 때만 나온다. */
  const WON_ENTRIES = [
    { id: 'won_rina_01', npc: 'rina', pose: 'excited', voice: 'rina_sfx_eo',
      text: '어? 뭐 뽑았어? 나도 보여 줘!' },
    { id: 'won_rina_02', npc: 'rina', pose: 'surprise', voice: 'rina_sfx_uwa',
      text: '우와! 성공했다! 새 친구야?' },
    { id: 'won_rina_03', npc: 'rina', pose: 'praise', voice: 'rina_sfx_hihi',
      text: '히히, 역시 넌 뽑기 잘한다!' },
    { id: 'won_rina_04', npc: 'rina', pose: 'cheer', voice: 'rina_sfx_ok',
      text: '오케이! 오늘 운 진짜 좋은걸?' },
    { id: 'won_rina_05', npc: 'rina', pose: 'cheer', voice: 'rina_sfx_jjajan',
      text: '짜잔~ 귀엽지? 얼른 방에 데려가자!' },
    { id: 'won_rina_06', npc: 'rina', pose: 'excited', voice: 'rina_sfx_eua2', rare: true,
      text: '으아아! 엄청 귀한 친구잖아!!' },
    { id: 'won_rina_07', npc: 'rina', pose: 'hug', voice: 'rina_sfx_hehe',
      text: '헤헤, 방에 예쁘게 모셔 놓자!' },
    { id: 'won_rina_08', npc: 'rina', pose: 'praise', voice: 'rina_sfx_ei',
      text: '에이~ 운 좋은 날은 뽑기도 잘 되는구나!' },
    { id: 'won_paco_01', npc: 'paco', pose: 'gentle', voice: 'paco_sfx_daedan',
      text: '대단한데? 꽤 귀여운 녀석을 뽑았구나.' },
    { id: 'won_paco_02', npc: 'paco', pose: 'default', voice: 'paco_sfx_o2',
      text: '오, 솜씨가 제법인데?' },
    { id: 'won_ethan_01', npc: 'ethan', pose: 'happy', voice: 'ethan_sfx_wa2',
      text: '와~ 방금 뽑으신 거… 저도 잠깐 봐도 될까요?' },
    { id: 'won_ethan_02', npc: 'ethan', pose: 'surprised', voice: 'ethan_sfx_eora3',
      text: '어라, 정말 귀여운 친구네요!' },
  ];

  const NPC = {
    rina: { id: 'rina', name: '리나' },   /* 초상화는 리나 스프라이트(js/resident-tour.js poses) */
    paco: { id: 'paco', name: '파코', portrait: (pose) => 'assets/paco/' + pose + '.webp' },
    ethan: { id: 'ethan', name: '에단', portrait: (pose) => 'assets/ethan/ethan_' + pose + '.png?v=Ethan2' },
  };

  let chance = CHANCE;
  let pendingTimer = null;    /* 화면 진입 1회 시도 예약 — 동시에 하나만 */
  let pendingScreen = null;
  let wonTimer = null;        /* 뽑기 성공 반응 예약 — 마지막 성공 하나만 */

  const $ = (s) => document.querySelector(s);
  const game = () => (window.ClawTown && window.ClawTown.game) || null;
  const t = (text) => (window.I18n && window.I18n.t ? window.I18n.t(text) : text);
  const screenActive = (name) => {
    const el = document.getElementById('screen-' + name);
    return !!(el && el.classList.contains('active'));
  };
  const account = () => (window.ClawCloud && window.ClawCloud.account) || null;
  /* 첫 진입 환영 로그인 추천을 이번 접속에서 이미 닫았는가 (js/cloud.js 와 같은 키) */
  function welcomeClosed() {
    try { return sessionStorage.getItem(WELCOME_KEY) === '1'; } catch (e) { return false; }
  }
  /* ResidentTour 가 아직 진행 중이거나, 계정은 있는데 안내를 아직 마치지 않은 상태 */
  function tourPending() {
    if (window.ResidentTour && window.ResidentTour.active && window.ResidentTour.active()) return true;
    const g = game();
    const tour = g && g.state && g.state.residentTour;
    if (tour && tour.started && !tour.done) return true;
    /* 로그인 계정인데 안내 완료 기록이 없으면(생성 직후 포함) 아직 신규 진입 상태다 */
    if (account() && !(tour && tour.done)) return true;
    return false;
  }
  /* 아직 아무것도 해 보지 않은 비로그인 신규 방문자 — 로그인 추천(또는 가입 뒤 튜토리얼)이 먼저다.
     환영 로그인 창을 닫았거나(로그인 없이 플레이 선택), 뽑기·알바 등 첫 플레이를 하면 통과한다. */
  function guestOnboarding() {
    if (account()) return false;
    if (welcomeClosed()) return false;
    const g = game();
    const s = g && g.state;
    if (!s) return true;
    if ((s.tries || 0) > 0 || (s.shiftsCompleted || 0) > 0 || (s.potatoTotal || 0) > 0 ||
        (s.sandwichShifts || 0) > 0 || (s.dollsSold || 0) > 0) return false;
    const got = s.got || {};
    for (const k in got) {
      if (Object.prototype.hasOwnProperty.call(got, k) && got[k] > 0) return false;
    }
    return true;
  }

  /* 한국 날짜(YYYY-MM-DD) — 기기 시간대와 상관없이 KST 자정에 바뀐다. */
  function kstDay(now) {
    const d = new Date(now == null ? Date.now() : now);
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
      }).format(d);
    } catch (e) {
      const shifted = new Date(d.getTime() + 9 * 60 * 60 * 1000);
      return shifted.toISOString().slice(0, 10);
    }
  }

  /* 오늘의 상한을 아직 뽑지 않았으면 한 번 뽑아 프로필에 적는다.
     날짜가 바뀌어도 lastAt·lastAnyAt·wonLastAt(쿨다운)은 이어 간다. */
  function ensureDay(state, now) {
    const day = kstDay(now);
    let entry = state.encounter;
    if (!entry || typeof entry !== 'object' || entry.day !== day) {
      const roll = Math.random();
      const prev = (entry && typeof entry === 'object') ? entry : {};
      entry = {
        day,
        cap: roll < CAP_SECOND ? 2 : 3,
        roll: Math.round(roll * 1000) / 1000,
        shown: 0,
        seen: [],
        lastAt: Math.max(0, Number(prev.lastAt) || 0),
        lastAnyAt: Math.max(0, Number(prev.lastAnyAt) || 0),
        wonDay: day,
        wonShown: 0,
        wonSeen: [],
        wonLastAt: Math.max(0, Number(prev.wonLastAt) || 0),
      };
      state.encounter = entry;
      return { entry, fresh: true };
    }
    if (!Array.isArray(entry.seen)) entry.seen = [];
    if (!(entry.cap >= 1)) entry.cap = MIN_CAP;
    entry.cap = Math.min(MAX_CAP, Math.max(MIN_CAP, Math.floor(entry.cap)));
    entry.shown = Math.max(0, Math.floor(entry.shown || 0));
    entry.lastAt = Math.max(0, Number(entry.lastAt) || 0);
    entry.lastAnyAt = Math.max(0, Number(entry.lastAnyAt) || 0);
    entry.wonLastAt = Math.max(0, Number(entry.wonLastAt) || 0);
    if (entry.wonDay !== day) {
      entry.wonDay = day;
      entry.wonShown = 0;
      entry.wonSeen = [];
    }
    if (!Array.isArray(entry.wonSeen)) entry.wonSeen = [];
    entry.wonShown = Math.max(0, Math.floor(entry.wonShown || 0));
    return { entry, fresh: false };
  }

  /* 대화를 가로막는 상황 — 튜토리얼·로그인/가입 추천·기능 안내·다른 창·진행 중인 뽑기 */
  function blockReason() {
    if (document.hidden) return 'hidden';
    // 임명장 대기부터 닫힘 애니메이션이 끝날 때까지 대화와 일일 횟수를 보류한다.
    if (window.ClawOpening?.pending?.() || $('#openingOverlay:not([hidden])')) return 'opening';
    if (tourPending()) return 'tour';
    if (window.NpcDialogue && window.NpcDialogue.busy) return 'dialogue';
    if (window.Ethan && window.Ethan.active && window.Ethan.active()) return 'ethan';
    if (window.WorkshopPractice && window.WorkshopPractice.active && window.WorkshopPractice.active()) return 'practice';
    if ($('#screen-myroom-visit.active')) return 'visit';
    /* 로그인·가입 추천(#cloudModal), 공지(#dailyBannerModal), 일반 창(모두 .modal) */
    if ($('.modal:not(.hidden):not([aria-hidden="true"])')) return 'modal';
    if ($('#townGuide[open], dialog[open]')) return 'dialog';   /* 마을 안내서·게임 시트 포함 */
    /* 계정의 마을 안내서를 아직 보지 않았으면 안내가 먼저다 */
    if (window.ClawTownGuide && window.ClawTownGuide.pending && window.ClawTownGuide.pending()) return 'town-guide';
    /* 샌드위치 결과·소원 빌기·사진 촬영처럼 화면을 덮는 연출 */
    const swOverlay = Array.prototype.some.call(
      document.querySelectorAll('.sw-overlay'), (el) => el.getClientRects().length > 0);
    if (swOverlay || $('#wishHero.wishing') || $('.screen.active [data-shot-running]')) return 'overlay';
    if (guestOnboarding()) return 'onboarding';
    const room = $('#screen-room.active');
    const g = game();
    if (room && g && g.phase !== 'idle') return 'pulling';
    return null;
  }

  function blocked() {
    return !!blockReason();
  }

  function poolFor(screen, entry) {
    return ENTRIES.filter((x) => x.screen === screen && entry.seen.indexOf(x.id) < 0);
  }

  function actorFor(item, badge) {
    const base = NPC[item.npc];
    return {
      id: base.id,
      name: base.name,
      ...(base.portrait ? { portrait: base.portrait } : {}),
      encounter: true,
      badge: badge || t('오늘의 우연한 만남'),
      nextLabel: t('또 보자 ♥'),
    };
  }

  /* 마이룸 인카운터 — 문을 두드리는 소리(똑똑 2번). 음소거·설정은 ClawAudio 가 존중한다. */
  function knockFor(item) {
    if (!item || !item.knock) return;
    try {
      if (window.ClawAudio && typeof window.ClawAudio.sfx === 'function') window.ClawAudio.sfx('knock');
    } catch (e) {}
  }

  function display(item, entry) {
    if (!window.NpcDialogue || !window.NpcDialogue.show) return null;
    const g = game();
    if (!g) return null;
    knockFor(item);
    const line = [item.pose, t(item.text), item.voice || ''];
    const opened = window.NpcDialogue.show(actorFor(item), 'enc-' + item.id, [line], () => {});
    if (!opened) return null;

    /* 실제로 화면에 떴을 때만 하루 횟수를 차감하고 같은 날 중복을 막는다.
       lastAt·lastAnyAt 도 함께 적어 15분 쿨다운·30초 겹침 방지를 유지한다. */
    const now = Date.now();
    const before = { shown: entry.shown, seen: entry.seen.slice(), lastAt: entry.lastAt, lastAnyAt: entry.lastAnyAt };
    entry.shown += 1;
    if (entry.seen.indexOf(item.id) < 0) entry.seen.push(item.id);
    entry.lastAt = now;
    entry.lastAnyAt = now;
    if (!g.writeProfile()) {
      entry.shown = before.shown;
      entry.seen = before.seen;
      entry.lastAt = before.lastAt;
      entry.lastAnyAt = before.lastAnyAt;
    }
    return item;
  }

  /* 화면 진입 1회 시도. 확인·검수용으로 force/id 를 받을 수 있다.
     force 는 확률만 건너뛴다 — 하루 상한·15분 쿨다운은 그대로 지킨다. */
  function attempt(screen, opts) {
    opts = opts || {};
    const g = game();
    if (!g || !g.state) return null;
    if (!SCREENS.includes(screen)) return null;
    if (!screenActive(screen)) return null;
    if (blocked()) return null;

    const now = Date.now();
    const { entry, fresh } = ensureDay(g.state, now);
    if (fresh) g.writeProfile();
    if (entry.shown >= entry.cap) return null;
    if (now - entry.lastAt < COOLDOWN_MS) return null;   /* 최소 15분 간격 */

    let pool = poolFor(screen, entry);
    if (!pool.length) return null;
    if (opts.id) {
      pool = pool.filter((x) => x.id === opts.id);
      if (!pool.length) return null;
    } else if (!opts.force && Math.random() >= chance) {
      return null;   /* 이번 진입엔 그냥 지나간다 — 다음 진입에 다시 시도 */
    }
    const item = pool[Math.floor(Math.random() * pool.length)];
    return display(item, entry);
  }

  /* 뽑기 성공 반응(claw:doll-won). 일반 화면 인카운터의 하루 상한과 따로 센다. */
  function attemptDollWon(detail) {
    detail = detail || {};
    const g = game();
    if (!g || !g.state) return null;
    if (!screenActive('room')) return null;      /* 뽑기방 화면에서만 자연스럽다 */
    if (blocked()) return null;                   /* 튜토리얼·모달·다른 대화·기능 안내 중엔 건너뜀 */
    if (tourPending()) return null;

    const now = Date.now();
    const { entry, fresh } = ensureDay(g.state, now);
    if (fresh) g.writeProfile();
    if (entry.wonShown >= WON_DAILY_CAP) return null;          /* 하루 최대 4회 */
    if (now - entry.wonLastAt < WON_COOLDOWN_MS) return null;  /* 최소 5분 간격 */
    if (now - entry.lastAnyAt < WON_ANY_GUARD_MS) return null; /* 직전 인카운터와 30초 겹침 방지 */

    const high = detail.isNew === true || (Number(detail.stars) || 0) >= 3;
    const rate = high ? WON_CHANCE_HIGH : WON_CHANCE;
    if (!detail.force && Math.random() >= rate) return null;

    let pool = WON_ENTRIES.filter((x) => (high || !x.rare) && entry.wonSeen.indexOf(x.id) < 0);
    if (!pool.length) pool = WON_ENTRIES.filter((x) => high || !x.rare);
    if (!pool.length) return null;
    const item = pool[Math.floor(Math.random() * pool.length)];

    if (!window.NpcDialogue || !window.NpcDialogue.show) return null;
    const line = [item.pose, t(item.text), item.voice || ''];
    const opened = window.NpcDialogue.show(actorFor(item, t('뽑기 성공!')), 'enc-won-' + item.id, [line], () => {});
    if (!opened) return null;

    const before = { wonShown: entry.wonShown, wonSeen: entry.wonSeen.slice(), wonLastAt: entry.wonLastAt, lastAnyAt: entry.lastAnyAt };
    entry.wonShown += 1;
    if (entry.wonSeen.indexOf(item.id) < 0) entry.wonSeen.push(item.id);
    entry.wonLastAt = now;
    entry.lastAnyAt = now;
    if (!g.writeProfile()) {
      entry.wonShown = before.wonShown;
      entry.wonSeen = before.wonSeen;
      entry.wonLastAt = before.wonLastAt;
      entry.lastAnyAt = before.lastAnyAt;
    }
    return item;
  }

  /* claw:doll-won 이벤트 — 결과 모달이 닫힌 뒤 js/game.js 가 보낸다. */
  document.addEventListener('claw:doll-won', (e) => {
    const detail = { ...((e && e.detail) || {}) };
    if (wonTimer !== null) clearTimeout(wonTimer);
    wonTimer = setTimeout(() => {
      wonTimer = null;
      attemptDollWon(detail);
    }, WON_DELAY_MS);
  });

  /* 예약은 하나만 유지한다. 화면을 나갔다가 700ms 안에 다시 들어오면
     이전 화면의 타이머가 살아남아 두 번 시도(중복 예약)되던 문제를 막는다. */
  function cancelPending() {
    if (pendingTimer !== null) clearTimeout(pendingTimer);
    pendingTimer = null;
    pendingScreen = null;
  }

  function schedule(name) {
    cancelPending();
    if (!SCREENS.includes(name)) return;
    /* 앱 첫 로드 직후에는 공지·로그인 추천·튜토리얼이 먼저 뜰 수 있게 유예를 둔다 */
    const grace = Math.max(0, BOOT_GRACE_MS - (Date.now() - bootAt));
    pendingScreen = name;
    pendingTimer = setTimeout(() => {
      const target = name;
      pendingTimer = null;
      pendingScreen = null;
      attempt(target);
    }, DELAY_MS + grace);
  }

  /* 검수용 — 화면·상한과 상관없이 한 대사만 띄워 본다(저장하지 않음). */
  function preview(entryId) {
    const item = ENTRIES.concat(WON_ENTRIES).find((x) => x.id === entryId);
    if (!item || !window.NpcDialogue) return null;
    knockFor(item);
    const line = [item.pose, t(item.text), item.voice || ''];
    const badge = WON_ENTRIES.indexOf(item) >= 0 ? t('뽑기 성공!') : undefined;
    const opened = window.NpcDialogue.show(actorFor(item, badge), 'enc-preview-' + item.id, [line], () => {});
    return opened ? item : null;
  }

  document.addEventListener('claw:screen', (e) => {
    screenEvents++;
    const detail = (e && e.detail) || {};
    const name = detail.name;
    if (!name) return;
    /* 앱 첫 로드의 초기 화면 전환(myroom 등)은 예약하지 않는다 —
       공지·로그인 추천·튜토리얼이 먼저 뜰 시간을 준다. */
    if (screenEvents === 1) { cancelPending(); return; }
    schedule(name);
  });

  window.ClawEncounter = {
    entries: ENTRIES,
    wonEntries: WON_ENTRIES,
    screens: SCREENS.slice(),
    kstDay,
    attempt,
    attemptDollWon,
    blockReason,
    tourPending,
    guestOnboarding,
    preview,
    cancelPending,
    get pendingScreen() { return pendingScreen; },
    get chance() { return chance; },
    set chance(v) { chance = Number(v); if (!(chance >= 0 && chance <= 1)) chance = CHANCE; },
    today() {
      const g = game();
      if (!g || !g.state) return null;
      const { entry } = ensureDay(g.state, Date.now());
      return {
        day: entry.day, cap: entry.cap, shown: entry.shown, seen: entry.seen.slice(),
        lastAt: entry.lastAt, lastAnyAt: entry.lastAnyAt,
        wonShown: entry.wonShown, wonLastAt: entry.wonLastAt, wonSeen: entry.wonSeen.slice(),
      };
    },
    remaining() {
      const g = game();
      if (!g || !g.state) return 0;
      const { entry } = ensureDay(g.state, Date.now());
      return Math.max(0, entry.cap - entry.shown);
    },
  };
})();
