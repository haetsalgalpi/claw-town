/* =========================================================
   js/encounter.js — KST 하루 1~2회 우연한 만남(랜덤 인카운터)
   ---------------------------------------------------------
   · 마을 지도 · 뽑기방 · 식당 · 정원 · 공방에 들어설 때 일정 확률로
     리나 · 파코 · 에단이 다가와 말을 건다.
   · 하루 상한(1 또는 2)은 한국 날짜(Asia/Seoul)마다 딱 한 번 뽑아
     프로필(encounter)에 저장하고, 실제로 화면에 떴을 때만 차감한다.
   · 같은 날 같은 대사를 다시 보여 주지 않는다.
   · 튜토리얼·기능 안내·다른 창이 떠 있으면 조용히 건너뛴다.
   · 우선순위: 로그인 추천(환영 로그인)·튜토리얼·안내 창이 먼저다.
     열린 창이 있거나, 계정의 ResidentTour 가 아직 끝나지 않았거나,
     아직 아무것도 해 보지 않은 비로그인 신규 방문자면 띄우지 않는다.
     앱 첫 로드 직후에도 공지·안내가 뜰 시간을 두고, 초기 화면 전환은
     예약하지 않는다.
   · 2026-12-21: 대사 21종 → 51종(리나·파코·에단 각 17종)으로 늘리고,
     Drive 추가 효과음과 본편 더빙 앞부분에서 뽑은 감탄사(rina_sfx_* 등)를
     거의 모든 대사에 연결했다. 마이룸(myroom)에서도 놀러 오며(노크 소리 포함),
     파코·에단도 마을 지도·뽑기방·식당·정원·공방 곳곳에서 마주친다.
     음성 파일이 없어도 말풍선과 표정만으로 그대로 진행된다.
   ========================================================= */
(function () {
  'use strict';

  const CHANCE = 0.5;        /* 화면에 들어설 때 한 번 시도할 확률 */
  const CAP_SECOND = 0.45;   /* 하루 상한을 2로 뽑을 확률 */
  const DELAY_MS = 700;      /* 화면이 그려진 뒤 살짝 기다렸다가 인사 */
  const BOOT_GRACE_MS = 1800;/* 앱 첫 로드 직후 — 공지·로그인 추천·튜토리얼이 먼저 뜰 유예 */
  const WELCOME_KEY = 'clawWelcomeLoginClosed';   /* js/cloud.js 첫 진입 환영 로그인 창 닫힘 표식 */
  const SCREENS = ['map', 'lobby', 'diner', 'garden', 'workshop', 'myroom'];
  const bootAt = Date.now();
  let screenEvents = 0;      /* claw:screen 횟수 — 1번째는 앱 초기 화면 전환 */

  /* ---------- 인카운터 대사 51종 ----------
     voice: 연결된 음성 ID(없으면 텍스트·표정만). 본편 더빙(rina_06 등) 또는
            추가 효과음·감탄사(rina_sfx_* 등). knock: 마이룸 문 두드리는 소리 */
  const ENTRIES = [
    /* 🎀 리나 17종 — 식당·뽑기방·마을 지도·공방·정원·마이룸 */
    { id: 'rina_food_01', npc: 'rina', screen: 'diner', pose: 'cheer', voice: 'rina_06',
      text: '킁킁, 맛있는 냄새! 난 놀러 가기 전에 여기서 밥부터 먹어.' },
    { id: 'rina_food_02', npc: 'rina', screen: 'diner', pose: 'praise', voice: 'rina_sfx_hihi2',
      text: '난 감자가 제일 좋아! 넌 뭐가 좋아?' },
    { id: 'rina_food_03', npc: 'rina', screen: 'diner', pose: 'hug', voice: 'rina_sfx_a',
      text: '앗, 여기야! 내 옆에 앉을래?' },
    { id: 'rina_food_04', npc: 'rina', screen: 'diner', pose: 'wave', voice: 'rina_sfx_mwohae',
      text: '오늘은 뭐 먹을 거야?' },
    { id: 'rina_lobby_01', npc: 'rina', screen: 'lobby', pose: 'point', voice: 'rina_sfx_uwa',
      text: '우와, 불 켜졌다! 저기 봐, 반짝반짝해!' },
    { id: 'rina_lobby_02', npc: 'rina', screen: 'lobby', pose: 'surprise', voice: 'rina_sfx_hihi',
      text: '넌 어떤 인형이 좋아? 난 귀가 쫑긋한 애!' },
    { id: 'rina_map_01', npc: 'rina', screen: 'map', pose: 'cheer', voice: 'rina_sfx_eo',
      text: '어! 마을 한 바퀴 도는 중이야? 나도 같이 걸을까?' },

    { id: 'rina_lobby_03', npc: 'rina', screen: 'lobby', pose: 'cheer', voice: 'rina_sfx_uwa',
      text: '우와! 저기 새 인형이 반짝반짝해! 얼른 뽑아 보자!' },
    { id: 'rina_lobby_04', npc: 'rina', screen: 'lobby', pose: 'praise', voice: 'rina_sfx_hihi',
      text: '히히! 오늘은 어떤 친구가 나올까? 두근두근!' },
    { id: 'rina_diner_05', npc: 'rina', screen: 'diner', pose: 'wave', voice: 'rina_sfx_annyeong',
      text: '안녕! 나도 밥 먹으러 왔어! 같이 앉을래?' },
    { id: 'rina_diner_06', npc: 'rina', screen: 'diner', pose: 'hug', voice: 'rina_sfx_hehe',
      text: '헤헤, 역시 여기 감자가 최고야! 너도 한 입 먹을래?' },
    { id: 'rina_map_02', npc: 'rina', screen: 'map', pose: 'point', voice: 'rina_sfx_ei',
      text: '에이~ 그냥 나랑 같이 마을 한 바퀴 걷자!' },
    { id: 'rina_map_03', npc: 'rina', screen: 'map', pose: 'surprise', voice: 'rina_sfx_eo',
      text: '어? 저기 뽑기방 불이 반짝인다! 가 보자!' },
    { id: 'rina_workshop_01', npc: 'rina', screen: 'workshop', pose: 'excited', voice: 'rina_sfx_jjajan',
      text: '짜잔! 아빠 공방 구경하러 왔어! 여기서 가구가 뚝딱 만들어져!' },
    { id: 'rina_workshop_02', npc: 'rina', screen: 'workshop', pose: 'cheer', voice: 'rina_sfx_a',
      text: '아! 나도 예쁜 가구 만들어 보고 싶다!' },
    { id: 'rina_garden_01', npc: 'rina', screen: 'garden', pose: 'surprise', voice: 'rina_sfx_uwa2',
      text: '우와! 여기 꽃 향기 진짜 좋다! 너도 맡아 봐!' },
    { id: 'rina_myroom_01', npc: 'rina', screen: 'myroom', pose: 'wave', voice: 'rina_sfx_mwohae', knock: true,
      text: '똑똑! 뭐 해? 나도 방 구경시켜 줘!' },

    /* 🛠️ 파코 17종 — 공방·식당·뽑기방·마을 지도·정원·마이룸 */
    { id: 'paco_shop_01', npc: 'paco', screen: 'workshop', pose: 'gentle', voice: 'paco_02',
      text: '궁금한 게 있으면 언제든 찾아와.' },
    { id: 'paco_shop_02', npc: 'paco', screen: 'workshop', pose: 'default', voice: 'paco_sfx_eoseowa',
      text: '어서 와. 오늘은 어떤 걸 만들어 볼까?' },
    { id: 'paco_shop_03', npc: 'paco', screen: 'workshop', pose: 'sewing', voice: 'paco_sfx_hehe',
      text: '재료를 모으는 것도 작업의 절반이야. 정원에서 온 꽃은 특히 예쁘게 살아나지.' },
    { id: 'paco_shop_04', npc: 'paco', screen: 'workshop', pose: 'plush', voice: 'paco_09',
      text: '리나는 어릴 때부터 인형을 참 좋아했어. 지금도 그렇지만.' },
    { id: 'paco_shop_05', npc: 'paco', screen: 'workshop', pose: 'thinking', voice: 'paco_sfx_eum',
      text: '가구는 방의 표정을 바꿔. 네 방은 요즘 어떤 표정을 하고 있나 궁금하네.' },
    { id: 'paco_shop_06', npc: 'paco', screen: 'workshop', pose: 'gentle', voice: 'paco_sfx_heoheo',
      text: '일이 잘 안 풀릴 땐 손을 잠시 쉬게 해. 나는 그럴 때 따뜻한 차를 마셔.' },
    { id: 'paco_shop_07', npc: 'paco', screen: 'workshop', pose: 'default', voice: 'paco_sfx_haha',
      text: '리나가 네 방 이야기를 하면 눈이 반짝반짝해. 나도 한번 구경 가고 싶을 정도야.' },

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
    { id: 'paco_garden_01', npc: 'paco', screen: 'garden', pose: 'thinking', voice: 'paco_sfx_eum',
      text: '음…. 이 꽃들은 가구를 만들기에 참 좋은 재료가 되지.' },
    { id: 'paco_garden_02', npc: 'paco', screen: 'garden', pose: 'gentle', voice: 'paco_sfx_heoheo',
      text: '허허, 정원은 볼 때마다 마음이 편안해지는구나.' },
    { id: 'paco_myroom_01', npc: 'paco', screen: 'myroom', pose: 'gentle', voice: 'paco_sfx_annyeong2', knock: true,
      text: '똑똑. 안녕? 네 방 분위기가 궁금해서 잠깐 들렀어.' },

    /* 🌿 에단 17종 — 정원·식당·뽑기방·마을 지도·공방·마이룸 */
    { id: 'ethan_garden_01', npc: 'ethan', screen: 'garden', pose: 'default', voice: 'ethan_05',
      text: '궁금한 게 생기면 언제든 편하게 물어보세요. 이웃이잖아요, 우리.' },
    { id: 'ethan_garden_02', npc: 'ethan', screen: 'garden', pose: 'thinking', voice: 'ethan_sfx_eum2',
      text: '천천히 하셔도 돼요. 전 매일 새싹이 얼마나 컸나 보는 게 참 좋더라고요.' },
    { id: 'ethan_garden_03', npc: 'ethan', screen: 'garden', pose: 'default', voice: 'ethan_sfx_eum',
      text: '오늘은 어떤 씨앗을 심어 볼까요? 저는 아직 못 본 꽃이 있으면 좋겠네요.' },
    { id: 'ethan_garden_04', npc: 'ethan', screen: 'garden', pose: 'happy', voice: 'ethan_sfx_hehe',
      text: '물을 주고 나면 잎이 조금 더 반짝이는 것 같지 않나요? 기분 탓일지도 모르지만요.' },
    { id: 'ethan_garden_05', npc: 'ethan', screen: 'garden', pose: 'shy', voice: 'ethan_sfx_eoseo2',
      text: '정원에 앉아 있으면 마음이 느긋해져요. 오늘은 조금 천천히 걸어 보세요.' },
    { id: 'ethan_garden_06', npc: 'ethan', screen: 'garden', pose: 'thinking', voice: 'ethan_sfx_eum3',
      text: '꽃마다 피는 시간이 다 달라서, 기다리는 동안에도 볼 게 참 많답니다.' },
    { id: 'ethan_garden_07', npc: 'ethan', screen: 'garden', pose: 'worried', voice: 'ethan_sfx_eoseo',
      text: '혹시 오늘 마음이 조금 무거웠다면, 여기서 잠깐 쉬어 가세요. 제가 옆에 있을게요.' },

    { id: 'ethan_diner_01', npc: 'ethan', screen: 'diner', pose: 'default', voice: 'ethan_sfx_eoseo',
      text: '어서오세요. 여기 식당 차도 참 따뜻하네요.' },
    { id: 'ethan_diner_02', npc: 'ethan', screen: 'diner', pose: 'shy', voice: 'ethan_sfx_a',
      text: '아, 마침 따뜻한 차를 마시러 왔어요. 옆자리 비어 있어요.' },
    { id: 'ethan_lobby_01', npc: 'ethan', screen: 'lobby', pose: 'surprised', voice: 'ethan_sfx_wa',
      text: '와~ 인형이 이렇게 많네요! 리나 씨가 좋아할 만한 친구들이에요.' },
    { id: 'ethan_lobby_02', npc: 'ethan', screen: 'lobby', pose: 'thinking', voice: 'ethan_sfx_eum',
      text: '음… 어떤 인형이 마음에 드세요? 저는 귀가 쫑긋한 친구가 좋더라고요.' },
    { id: 'ethan_map_01', npc: 'ethan', screen: 'map', pose: 'happy', voice: 'ethan_sfx_wa3',
      text: '와… 마을 길에 꽃이 이렇게 많이 폈어요. 걸어 다니기 좋네요.' },
    { id: 'ethan_map_02', npc: 'ethan', screen: 'map', pose: 'default', voice: 'ethan_sfx_eora',
      text: '어라? 여기서 만나다니 반가워요. 마을 산책 중이셨어요?' },
    { id: 'ethan_workshop_01', npc: 'ethan', screen: 'workshop', pose: 'surprised', voice: 'ethan_sfx_eora2',
      text: '어라? 여기가 가구를 만드는 공방이군요. 나무 냄새가 좋네요.' },
    { id: 'ethan_workshop_02', npc: 'ethan', screen: 'workshop', pose: 'thinking', voice: 'ethan_sfx_jamkkan',
      text: '잠깐만요… 이 나무결, 정말 예쁘네요. 파코 씨 솜씨는 대단하세요.' },
    { id: 'ethan_garden_08', npc: 'ethan', screen: 'garden', pose: 'happy', voice: 'ethan_sfx_hehe',
      text: '후후, 오늘 새싹이 또 쑥 자랐네요. 보러 와 주셔서 기뻐요.' },
    { id: 'ethan_myroom_01', npc: 'ethan', screen: 'myroom', pose: 'shy', voice: 'ethan_sfx_eum3', knock: true,
      text: '똑똑, 실례할게요. 음… 혹시 방에 꽃 놓을 자리도 있나요?' },
  ];

  const NPC = {
    rina: { id: 'rina', name: '리나' },   /* 초상화는 리나 스프라이트(js/resident-tour.js poses) */
    paco: { id: 'paco', name: '파코', portrait: (pose) => 'assets/paco/' + pose + '.webp' },
    ethan: { id: 'ethan', name: '에단', portrait: (pose) => 'assets/ethan/ethan_' + pose + '.png?v=Ethan2' },
  };

  let chance = CHANCE;
  let pendingTimer = null;    /* 화면 진입 1회 시도 예약 — 동시에 하나만 */
  let pendingScreen = null;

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

  /* 오늘의 상한을 아직 뽑지 않았으면 한 번 뽑아 프로필에 적는다. */
  function ensureDay(state, now) {
    const day = kstDay(now);
    let entry = state.encounter;
    if (!entry || typeof entry !== 'object' || entry.day !== day) {
      const roll = Math.random();
      entry = {
        day,
        cap: roll < CAP_SECOND ? 2 : 1,
        roll: Math.round(roll * 1000) / 1000,
        shown: 0,
        seen: [],
      };
      state.encounter = entry;
      return { entry, fresh: true };
    }
    if (!Array.isArray(entry.seen)) entry.seen = [];
    if (!(entry.cap >= 1)) entry.cap = 1;
    entry.cap = Math.min(2, Math.floor(entry.cap));
    entry.shown = Math.max(0, Math.floor(entry.shown || 0));
    return { entry, fresh: false };
  }

  /* 대화를 가로막는 상황 — 튜토리얼·로그인/가입 추천·기능 안내·다른 창·진행 중인 뽑기 */
  function blockReason() {
    if (document.hidden) return 'hidden';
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

  function actorFor(item) {
    const base = NPC[item.npc];
    return {
      id: base.id,
      name: base.name,
      ...(base.portrait ? { portrait: base.portrait } : {}),
      encounter: true,
      badge: t('오늘의 우연한 만남'),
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

    /* 실제로 화면에 떴을 때만 하루 횟수를 차감하고 같은 날 중복을 막는다. */
    const before = { shown: entry.shown, seen: entry.seen.slice() };
    entry.shown += 1;
    if (entry.seen.indexOf(item.id) < 0) entry.seen.push(item.id);
    if (!g.writeProfile()) {
      entry.shown = before.shown;
      entry.seen = before.seen;
    }
    return item;
  }

  /* 화면 진입 1회 시도. 확인·검수용으로 force/id 를 받을 수 있다. */
  function attempt(screen, opts) {
    opts = opts || {};
    const g = game();
    if (!g || !g.state) return null;
    if (!SCREENS.includes(screen)) return null;
    if (!screenActive(screen)) return null;
    if (blocked()) return null;

    const { entry, fresh } = ensureDay(g.state, Date.now());
    if (fresh) g.writeProfile();
    if (entry.shown >= entry.cap) return null;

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
    const item = ENTRIES.find((x) => x.id === entryId);
    if (!item || !window.NpcDialogue) return null;
    knockFor(item);
    const line = [item.pose, t(item.text), item.voice || ''];
    const opened = window.NpcDialogue.show(actorFor(item), 'enc-preview-' + item.id, [line], () => {});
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
    screens: SCREENS.slice(),
    kstDay,
    attempt,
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
      return { day: entry.day, cap: entry.cap, shown: entry.shown, seen: entry.seen.slice() };
    },
    remaining() {
      const g = game();
      if (!g || !g.state) return 0;
      const { entry } = ensureDay(g.state, Date.now());
      return Math.max(0, entry.cap - entry.shown);
    },
  };
})();
