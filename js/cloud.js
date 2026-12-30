/* =========================================================
   cloud.js — 클로 타운 계정 · 칭호 · 쿠폰 · 실시간 전광판
   · 닉네임 + 비밀번호 로그인 (복구코드 4자리로 비밀번호 찾기)
   · 저장(코인·티켓·도감·마이룸)은 로그인 후 서버에 동기화
   · 칭호는 서버가 아는 고정 목록만 장착 (조건은 이 기기 세이브로 판정)
   · ★★★ 이상 뽑기는 live_events 로 전광판에 올라간다
   anon 키만 쓰고, 비밀번호·토큰은 콘솔에 남기지 않는다.
   ========================================================= */
(function(){
  'use strict';

  var Store = window.ClawTown.storage;
  var CFG = window.CLAW_SUPABASE || {};
  var ACC_KEY = 'account';
  /* 이 기기의 profile·myroom 이 **누구의** 세이브인지 적어 두는 표식(계정 id).
     로그아웃을 거치지 않은 예외 경로로 다른 계정의 세이브가 남아 있어도,
     그 세이브가 새로 로그인한 계정으로 병합(Math.max 포함)되지 않게 하는 가드의 근거다. */
  var OWNER_KEY = 'saveOwner';
  /* 계정에 종속된 로컬 저장 키 — 로그아웃하면 함께 비운다 */
  var ACCOUNT_KEYS = ['profile', 'myroom'];
  var ACCOUNT_PREFIXES = ['pit:', 'refill:', 'syncBase:', 'syncDirty:', 'syncAttempt:', 'levelProgress:', 'coinResetEpoch:'];   /* 기계별 진행 중인 판·리필 시각 · 다기기 동기화 기준 · 레벨 XP 캐시 · 서버 강제 코인 리셋 epoch */
  var sb = null;
  try {
    if (window.supabase && CFG.url && CFG.anonKey) {
      sb = window.supabase.createClient(CFG.url, CFG.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      });
    }
  } catch (e) { sb = null; }

  var me = Store.get(ACC_KEY, null);
  if (!(me && me.id && me.token)) me = null;
  if (me && !me.nickname) me.nickname = '';
  /* 🔒 서버 save_seq(낙관적 동시성 제어). 아직 모르면 null → 첫 get_player/login 에서 채운다 */
  if (me && (typeof me.save_seq !== 'number' || !isFinite(me.save_seq))) me.save_seq = null;

  /* ---------- 칭호 목록 (서버 화이트리스트와 같은 id) ----------
     category : collection(수집) | activity(활동) — 뒤에 다른 묶음을 붙이기 쉽게
     icon     : assets/titles/ 아래 일러스트 (없으면 emoji 로 대신)
     metric   : 진행도 집계 대상 (ctx() 의 값)
     rarity   : common | uncommon | rare | legendary */
  var TITLE_ICON_PATH = 'assets/titles/';
  /* 아이콘 파일을 갈아 끼울 때 브라우저 캐시가 옛 그림을 보여 주지 않도록 붙이는 버전 */
  var TITLE_ICON_VER = 'LevelTitles4';
  var RARITY = {
    common:    { label:'일반', cls:'r-common' },
    uncommon:  { label:'고급', cls:'r-uncommon' },
    rare:      { label:'희귀', cls:'r-rare' },
    legendary: { label:'전설', cls:'r-legend' },
    hidden:    { label:'히든', cls:'r-hidden' }
  };
  var TITLES = [
    /* ── 수집 (도감) ── */
    { id:'sprout',       name:'새싹 집게',       icon:'sprout.png',       emoji:'🌱', category:'collection', rarity:'common',    metric:'dollKinds',   goal:1,   unit:'종', cond:'인형 1종 수집' },
    { id:'collector10',  name:'초보 수집가',     icon:'collector10.png',  emoji:'🐾', category:'collection', rarity:'common',    metric:'dollKinds',   goal:10,  unit:'종', cond:'인형 10종 수집' },
    { id:'collector30',  name:'인형 애호가',     icon:'collector30.png',  emoji:'🧸', category:'collection', rarity:'uncommon',  metric:'dollKinds',   goal:30,  unit:'종', cond:'인형 30종 수집' },
    { id:'collector50',  name:'도감 마니아',     icon:'collector50.png',  emoji:'📚', category:'collection', rarity:'uncommon',  metric:'dollKinds',   goal:50,  unit:'종', cond:'인형 50종 수집' },
    { id:'king100',      name:'클로 타운 왕',    icon:'king100.png',      emoji:'👑', category:'collection', rarity:'rare',      metric:'dollKinds',   goal:100, unit:'종', cond:'인형 100종 수집' },
    { id:'collector150', name:'전설의 수집가',   icon:'collector150.png', emoji:'💎', category:'collection', rarity:'legendary', metric:'dollKinds',   goal:150, unit:'종', cond:'인형 150종 수집' },
    { id:'collector200', name:'인형 박물관장',   icon:'collector200.png', emoji:'🏛️', category:'collection', rarity:'legendary', metric:'dollKinds',   goal:200, unit:'종', cond:'인형 200종 수집' },
    { id:'secret',       name:'별빛 헌터',       icon:'secret.png',       emoji:'🌟', category:'collection', rarity:'rare',      metric:'secretKinds', goal:1,   unit:'종', cond:'시크릿 인형 1종 수집' },
    { id:'secret5',      name:'기적을 모으는 자', icon:'secret5.png',      emoji:'✨', category:'collection', rarity:'rare',      metric:'secretKinds', goal:5,   unit:'종', cond:'시크릿 인형 5종 수집' },
    { id:'secret10',     name:'행운의 지배자',   icon:'secret10.png',     emoji:'🍀', category:'collection', rarity:'legendary', metric:'secretKinds', goal:10,  unit:'종', cond:'시크릿 인형 10종 수집' },
    /* ── 활동 ── */
    { id:'potato', name:'감자 장인', icon:'potato.png', emoji:'🥔', category:'activity', rarity:'common', metric:'potatoTotal', goal:10, unit:'개', cond:'감자 누적 10개 깎기' },
    { id:'potato_farmer', name:'감자 농장주', icon:'potato_farmer.png', emoji:'🥔', category:'activity', rarity:'uncommon', metric:'potatoTotal', goal:100, unit:'개', cond:'감자 누적 100개 깎기' },
    { id:'potato_tycoon', name:'감자 재벌', icon:'potato_tycoon.png', emoji:'🥔', category:'activity', rarity:'legendary', metric:'potatoTotal', goal:1000, unit:'개', cond:'감자 누적 1,000개 깎기' },
    { id:'coin_earner', name:'티끌 모아 태산', icon:'coin_earner.png', emoji:'🪙', category:'activity', rarity:'uncommon', metric:'coinsEarned', goal:1000, unit:'코인', cond:'누적 1,000코인 획득' },
    { id:'coin_rich', name:'클로타운 부자', icon:'coin_rich.png', emoji:'💰', category:'activity', rarity:'rare', metric:'peakCoins', goal:5000, unit:'코인', cond:'5,000코인 동시 보유' },
    { id:'coin_spender', name:'마을의 큰손', icon:'coin_spender.png', emoji:'👛', category:'activity', rarity:'legendary', metric:'coinsSpent', goal:10000, unit:'코인', cond:'누적 10,000코인 소비' },
    { id:'claw_addict', name:'집게 중독자', icon:'claw_addict.png', emoji:'🕹️', category:'activity', rarity:'uncommon', metric:'tries', goal:100, unit:'회', cond:'누적 뽑기 100회' },
    { id:'claw_god', name:'집게의 신', icon:'claw_god.png', emoji:'🕹️', category:'activity', rarity:'legendary', metric:'tries', goal:1000, unit:'회', cond:'누적 뽑기 1,000회' },
    { id:'lucky', name:'행운의 손', icon:'lucky.png', emoji:'🎟️', category:'activity', rarity:'common', metric:'couponsUsed', goal:1, unit:'회', cond:'쿠폰 1회 사용' },
    { id:'shift_veteran', name:'성실한 마을 주민', icon:'shift_veteran.png', emoji:'📋', category:'activity', rarity:'rare', metric:'shiftsCompleted', goal:50, unit:'회', cond:'알바 50회 완료' },
    { id:'doll_merchant', name:'인형 상인', icon:'doll_merchant.png', emoji:'🧸', category:'activity', rarity:'rare', metric:'dollsSold', goal:100, unit:'개', cond:'인형 누적 100개 판매' },
    { id:'coin_millionaire', name:'클로타운 백만장자', icon:'coin_millionaire.png', emoji:'💰', category:'activity', rarity:'legendary', metric:'peakCoins', goal:100000, unit:'코인', cond:'100,000코인 동시 보유' },
    { id:'winter',       name:'겨울 요정',       icon:'', emoji:'🎄', category:'activity', rarity:'uncommon', metric:'xmasOwned',   goal:1,  unit:'종', cond:'산타의 선물 공방 인형 1종 획득' },
    /* ── 광산 (새싹 광산 최고 깊이) ──
       metric 'mineBest' : profile.mine.best — 이미 깊게 내려간 세이브도 칭호 화면에서 그대로 소급 해금된다.
       히든 '무지개 원석 사냥꾼'(mine_rainbow_hunter)은 hidden-titles.js 에서 한 판 무지개 원석 10개로 판정. */
    { id:'mine_first_shovel', name:'반짝이는 첫 삽', icon:'mine_first_shovel.png', emoji:'⛏️',
      category:'activity', rarity:'uncommon', metric:'mineBest', goal:50, unit:'m',
      cond:'광산 최고 깊이 50m 달성',
      desc:'반짝이는 첫 삽으로 50m 아래 첫 광맥을 만났어요. 묵묵히 내려간 발끝에서 광석이 빛나기 시작했답니다.' },
    { id:'mine_starlit_vein', name:'별빛 광맥의 주인', icon:'mine_starlit_vein.png', emoji:'✨',
      category:'activity', rarity:'rare', metric:'mineBest', goal:200, unit:'m',
      cond:'광산 최고 깊이 200m 달성',
      desc:'별빛이 흐르는 광맥을 차지한 당신, 보석을 가득 실은 황금 광차가 눈부시게 빛나고 있어요.' },
    { id:'mine_guardian_angel', name:'무사히 돌아오길', icon:'mine_guardian_angel.png', emoji:'👼',
      category:'activity', rarity:'legendary', metric:'mineBest', goal:350, unit:'m',
      cond:'광산 최고 깊이 350m 달성',
      desc:'350m 깊은 곳까지 내려갔다가 등불을 든 수호천사의 손에 이끌려 무사히 돌아왔어요.' },
    /* ── 레벨 마일스톤 전용 칭호 (Lv.10 · 30 · 40 · 50) ──
       레벨 보상(claim_level_rewards)을 받으면 서버가 state.game.mailTitles 에 적어 해금한다.
       아이콘: assets/titles/level_{10,30,40,50}.png (시은 승인 별핀 소녀 성장 원화, PR #46). */
    { id:'level_10', name:'동네 꼬마', emoji:'🐤', icon:'level_10.png', category:'level', rarity:'common', levelGoal:10,
      cond:'Lv.10 달성 · 레벨 보상 받기',
      desc:'마을을 처음 걸어 다니던 발걸음이 이제 제법 익숙해졌어요.' },
    { id:'level_30', name:'마을의 단골손님', emoji:'🏡', icon:'level_30.png', category:'level', rarity:'uncommon', levelGoal:30,
      cond:'Lv.30 달성 · 레벨 보상 받기',
      desc:'이 골목 저 가게, 인사 나눌 얼굴이 하나둘 늘었어요. 마을이 당신을 단골로 기억해요.' },
    { id:'level_40', name:'골목길이 외운 얼굴', emoji:'🏮', icon:'level_40.png', category:'level', rarity:'rare', levelGoal:40,
      cond:'Lv.40 달성 · 레벨 보상 받기',
      desc:'해 질 녘 골목마다 불이 켜지면, 마을 사람들이 먼저 손을 흔들어요.' },
    { id:'level_50', name:'마을이 기억하는 이름', emoji:'🌟', icon:'level_50.png', category:'level', rarity:'legendary', levelGoal:50,
      cond:'Lv.50 달성 · 레벨 보상 받기',
      desc:'만렙에 닿은 당신의 이름은 이제 마을의 이야기 속에 오래오래 남습니다.' },
    /* ── 마이룸 (내 방 꾸미기) ──
       metric 'furniture'     : 기본 자취방(starter_*)을 뺀 보유 가구 수
       themeId               : 그 테마 12종을 모두 보유하면 해금 (배치 여부와 무관)
                               ※ 미출시 테마 3종의 themeId 는 임시 id — 테마를 만들 때
                                 ROOM_THEMES 에 같은 id(moonlight_observatory · magic_dorm · forest_cabin)
                                 로 등록해야 칭호와 연결된다.
       metric 'displayPlaced': 대형 진열장 + 특별 진열대에 실제로 진열된 인형 수
       soon                  : 미출시 테마 — 데이터·아이콘·DB에는 넣고 화면에서는 숨긴다 */
    { id:'myroom',            name:'인테리어 장인',   icon:'myroom.png',            emoji:'🏠', category:'myroom', rarity:'common',    metric:'furniture', goal:3,   unit:'개', cond:'가구 3개 구매 · 기본 가구 제외' },
    { id:'myroom_props10',    name:'소품 수집가',     icon:'myroom_props10.png',    emoji:'🪴', category:'myroom', rarity:'uncommon',  metric:'furniture', goal:10,  unit:'개', cond:'가구 10개 구매 · 기본 가구 제외' },
    { id:'myroom_designer30', name:'공간 디자이너',   icon:'myroom_designer30.png', emoji:'🛋️', category:'myroom', rarity:'rare',      metric:'furniture', goal:30,  unit:'개', cond:'가구 30개 구매 · 기본 가구 제외' },
    { id:'myroom_world50',    name:'나만의 작은 세계', icon:'myroom_world50.png',   emoji:'🌍', category:'myroom', rarity:'legendary', metric:'furniture', goal:50,  unit:'개', cond:'가구 50개 구매 · 기본 가구 제외' },
    { id:'myroom_strawberry', name:'딸기우유 주민',   icon:'myroom_strawberry.png', emoji:'🍓', category:'myroom', rarity:'legendary', themeId:'strawberry_cottage', cond:'딸기우유 코티지 12종 완성' },
    { id:'myroom_christmas',  name:'겨울 마을 주민',  icon:'myroom_christmas.png',  emoji:'🎄', category:'myroom', rarity:'legendary', themeId:'christmas_village',  cond:'크리스마스 마을 12종 완성' },
    { id:'myroom_moonlight',  name:'별빛 아래 우리 집', icon:'myroom_moonlight.png', emoji:'🌙', category:'myroom', rarity:'legendary', themeId:'moonlight_observatory', cond:'달빛 천문대 12종 완성' },
    { id:'myroom_magic_dorm', name:'마법 같은 일상',  icon:'myroom_magic_dorm.png', emoji:'🪄', category:'myroom', rarity:'legendary', themeId:'magic_dorm',         cond:'마법학교 기숙사 12종 완성', soon:true },
    { id:'myroom_forest_cabin', name:'숲속에 살아요', icon:'myroom_forest_cabin.png', emoji:'🌳', category:'myroom', rarity:'legendary', themeId:'forest_cabin',      cond:'숲속의 작은 오두막 12종 완성', soon:true },
    { id:'myroom_exhibition7', name:'작은 전시회',    icon:'myroom_exhibition7.png', emoji:'🖼️', category:'myroom', rarity:'rare',     metric:'displayPlaced', goal:7, unit:'명', cond:'진열장·진열대에 인형 7명 동시 진열' },
    { id:'myroom_dept100',    name:'가구 백화점',     icon:'myroom_dept100.png',    emoji:'🏬', category:'myroom', rarity:'legendary', metric:'furniture', goal:100, unit:'개', cond:'가구 100개 구매 · 기본 가구 제외' },
    { id:'myroom_dream5',     name:'꿈꾸던 집',       icon:'myroom_dream5.png',     emoji:'🏡', category:'myroom', rarity:'legendary', metric:'themeDone', goal:5,   unit:'종', cond:'테마 5종 완성 · 기본 자취방 제외' },
    { id:'colorful_atelier_master', name:'색채의 마에스트로', icon:'title_colorful_atelier_master.png', emoji:'🎨',
      category:'myroom', rarity:'legendary', themeId:'colorful_atelier', cond:'알록달록 아틀리에 가구 12종 모두 보유',
      desc:'당신의 손끝에서 평범한 공간이 세상에 하나뿐인 작품으로 변했어요. 이제 당신의 일상도 하나의 아름다운 예술이랍니다.' },
    { id:'pearl_palace_master', name:'진주 궁전의 주인', icon:'title_pearl_palace_master.png', emoji:'🐚',
      category:'myroom', rarity:'legendary', themeId:'pearl_palace', cond:'바닷속 진주 궁전 가구 12종 모두 보유',
      desc:'깊은 바닷속에 당신만의 아름다운 궁전이 완성되었어요. 진주처럼 빛나는 행복이 이곳에 오래도록 머물기를.' },
    /* 🌸 정원 도감 완성 — garden.js 의 garden.titleEarned 에 영구 소장을 기록한다.
       goal 은 지금 도감 종수(D.PLANTS.length)를 쓰고, 24는 데이터가 없을 때의 값이다. */
    { id:'flower_magician', name:'꽃의 마법사', icon:'flower_magician.png', chipIcon:'flower_magician_chip.png', emoji:'🌸',
      category:'garden', rarity:'legendary', metric:'gardenDex', goal:24, unit:'종',
      cond:'정원의 모든 꽃 수집 완료',
      desc:'작은 씨앗에서 시작된 마법, 마침내 세상의 모든 꽃을 피워냈어요.' },
    { id:'acorn_cottage_master', name:'도토리 오두막의 주인', icon:'acorn_cottage_master.png', emoji:'🌰', category:'myroom', rarity:'legendary', themeId:'acorn_cottage', cond:'도토리 오두막 12종 완성' },
    /* 🌠 별빛 오두막 · 🕰️ 골동품 가게 — 12종 완성 세트 칭호 (2026-12-24 · office_messages id=148)
       · 골동품 가게는 2027-01-01 시즌 오픈 전까지 일반 유저에게 숨긴다(클로타운 시장만 미리보기)
         — 컬렉션 칭호(잃어버린 한 짝 보관소)와 같은 season.start 날짜 기준(titleSeasonHidden) */
    { id:'starlit_cottage_master', name:'별을 담는 오두막지기', icon:'title_starlit_cottage_master.png', emoji:'🌠',
      category:'myroom', rarity:'legendary', themeId:'starlit_cottage', cond:'별빛 오두막 12종 완성',
      desc:'은하수가 흐르는 밤, 별을 담으러 온 작은 오두막이 완성되었어요. 초승달 지붕 아래 모인 별빛이 이제 당신의 밤을 오래도록 비춰 줄 거예요.' },
    { id:'antique_shop_master', name:'시간을 파는 가게 주인', icon:'title_antique_shop_master.png', emoji:'🕰️',
      category:'myroom', rarity:'legendary', themeId:'antique_shop', cond:'골동품 가게 12종 완성',
      season:{ start:'2027-01-01T00:00:00+09:00', end:'2027-03-01T00:00:00+09:00' },
      desc:'오래된 시간이 머무는 골동품 가게가 완성되었어요. 금빛 괘종시계와 색유리 꽃등이 어우러진 이곳에서, 잊고 있던 추억이 하나둘 깨어나요.' }
  ].concat(window.ClawWishData.titles,window.ClawHiddenTitles.titles,window.ClawAquarium.title).concat(window.ClawCollections.machines.map(function(group){
    return {id:group.titleId,name:group.title,category:'collection',rarity:'legendary',
      machineGroup:group,badge:group.badge,icon:group.icon,desc:group.titleDesc,cond:group.name+' 인형 100% 수집'};
  }));
  /* 같은 칭호가 두 번 들어가지 않게 — 푸른 바다 친구들처럼 ClawAquarium.title 과
     기계 목록(ClawCollections.machines) 양쪽에서 오는 칭호는 앞의 정의(아이콘·설명 포함)를 남긴다. */
  TITLES = TITLES.filter(function(t,i){
    for(var k=0;k<i;k++) if(TITLES[k].id === t.id) return false;
    return true;
  });
  /* 옛 id 호환 — 🌸 꽃의 마법사는 flower_wizard 로 임시 정의돼 있었다(서버 화이트리스트에는
     없어서 장착된 적은 없다). 예전 값이 남아 있어도 같은 칭호로 읽히게 이어 둔다. */
  var TITLE_ALIAS = { flower_wizard: 'flower_magician' };
  function titleById(id){
    id = TITLE_ALIAS[id] || id;
    for (var i=0;i<TITLES.length;i++) if (TITLES[i].id === id) return TITLES[i];
    return null;
  }
  function emojiOf(badge, id){
    var t = id ? titleById(id) : null;
    if (t) return t.emoji;
    if (badge && badge.length) return badge.split(' ')[0];
    return '';
  }
  /* 칭호 아이콘 — 일러스트가 있으면 그림, 없으면 기존 이모지 */
  function titleIconHTML(t, cls){
    if(t && t.machineGroup && !t.icon){
      var pos = (t.badge%4)*100/3 + '% ' + Math.floor(t.badge/4)*50 + '%';
      return '<span class="collection-title-badge ' + (cls || 'ti-ico') + '" style="background-position:' + pos + '" aria-hidden="true"></span>';
    }
    /* chipIcon — 30px 칩(tc-ico)처럼 아주 작게 그릴 때만 쓰는 확대 크롭 그림 */
    if (t && t.icon){
      var icoFile = (cls === 'tc-ico' && t.chipIcon) ? t.chipIcon : t.icon;
      return '<img class="' + (cls || 'ti-ico') + '" src="' + TITLE_ICON_PATH + icoFile + '?v=' + TITLE_ICON_VER + '" alt="" loading="lazy" decoding="async">';
    }
    return '<span class="' + (cls || 'ti-emoji') + '" aria-hidden="true">' + esc((t && t.emoji) || '') + '</span>';
  }

  /* ---------- 작은 도구 ---------- */
  function toast(msg){
    try {
      if (window.ClawTown && window.ClawTown.game && window.ClawTown.game.toast) return window.ClawTown.game.toast(msg);
    } catch (e) {}
    console.log('[claw]', msg);
  }
  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c];
    });
  }
  function josa(word, withBatchim, without){
    var s = String(word || '');
    var c = s.charCodeAt(s.length - 1);
    if (c >= 0xAC00 && c <= 0xD7A3) return ((c - 0xAC00) % 28) ? withBatchim : without;
    return without;
  }
  function rpc(name, params){
    if (!sb) return Promise.resolve({ ok:false, error:'지금은 서버에 연결할 수 없어요' });
    return sb.rpc(name, params).then(function(res){
      if (res.error) return { ok:false, error:'서버에 연결하지 못했어요 · 잠시 후 다시 해 주세요' };
      return res.data || { ok:false, error:'응답이 비어 있어요' };
    }).catch(function(){
      return { ok:false, error:'서버에 연결하지 못했어요 · 잠시 후 다시 해 주세요' };
    });
  }
  /* 스칼라·배열을 돌려주는 RPC(claim_retroactive_xp · get_mine_weekly_ranking 등)용 —
     rpc() 는 falsy 한 값(0XP 등)을 '응답 없음'으로 보므로 원본 res.data 를 그대로 전한다. */
  function rpcRaw(name, params){
    if (!sb) return Promise.resolve({ ok:false, error:'지금은 서버에 연결할 수 없어요' });
    return sb.rpc(name, params).then(function(res){
      if (res.error) return { ok:false, error: res.error.message || '서버에 연결하지 못했어요 · 잠시 후 다시 해 주세요' };
      return { ok:true, data: res.data };
    }).catch(function(){
      return { ok:false, error:'서버에 연결하지 못했어요 · 잠시 후 다시 해 주세요' };
    });
  }
  function saveAcc(){ Store.set(ACC_KEY, me); }

  /* ---------- 이 기기 세이브의 주인 ---------- */
  function localOwner(){
    try {
      var v = Store.get(OWNER_KEY, '');
      return typeof v === 'string' ? v : '';
    } catch (e) { return ''; }
  }
  function setLocalOwner(id){
    try { if (id) Store.set(OWNER_KEY, String(id)); else Store.del(OWNER_KEY); } catch (e) {}
  }
  /* 계정에 종속된 로컬 저장을 전부 비운다 (기기 설정 firstVisit 등은 그대로) */
  function dropLocalSave(accountId){
    ACCOUNT_KEYS.forEach(function(k){ Store.del(k); });
    ACCOUNT_PREFIXES.forEach(function(p){
      Store.keys(p).forEach(function(k){ Store.del(p + k); });
    });
    if (accountId) Store.del('referrer:' + accountId);   /* 서버에서 다시 받아 오는 값 */
    setLocalOwner('');
  }
  /* 이 기기를 '한 번도 놀지 않은 새 기기'처럼 되돌린다 — 저장소와 메모리 사본 둘 다.
     로그아웃과, 다른 계정 세이브가 남은 기기로 로그인할 때 쓴다. */
  function resetDeviceSave(accountId){
    dropLocalSave(accountId);
    try {
      var g = window.ClawTown && window.ClawTown.game;
      if (g && g.resetToGuest) g.resetToGuest();
      else reseedModules();
    } catch (e) { reseedModules(); }
    try { if (window.MyRoom && window.MyRoom.reloadFromStore) window.MyRoom.reloadFromStore(); } catch (e) {}
  }

  /* ---------- 저장 스냅숏 / 동기화 ---------- */
  var saveTimer = null;
  /* 마지막으로 서버에 성공적으로 올린 뒤 이 기기에서 바뀐 내용이 있는지.
     탭·앱으로 돌아왔을 때 '이 기기 변경을 먼저 올릴지'를 이 값으로 판단한다. */
  var pendingSave = false;

  /* 저장 게이트 — 로그인·세션 복원에서 서버 상태를 이 기기에 적용하기 전에는
     자동 저장이 클라우드 세이브를 덮어쓰지 못하게 막는다.
     · 새 기기에서 로그인하면 이 기기의 기본 방(빈 방)·초기 세이브가
       서버의 myroom.layout 을 지우던 문제
     · 로그인 전에 걸어 둔 5초 자동 저장 타이머가 로그인 직후에 깨어나
       복원 전 상태를 그대로 밀어 올리던 문제
     · 복원 직후 마이룸·게임이 들고 있던 옛 메모리 사본이 저장되며
       복원한 방 배치를 되돌리던 문제 */
  var syncedFor = null;   /* 서버 상태를 적용한 계정·세션 — null 이면 아직 복원 전 */
  function saveAllowed(){
    return !!(me && me.id && me.token && syncedFor &&
      syncedFor.id === me.id && syncedFor.token === me.token);
  }
  function markSynced(){
    syncedFor = me ? { id: me.id, token: me.token } : null;
  }
  /* ---------- 🔒 낙관적 동시성 제어 (save_seq) ----------
     서버 players.save_seq 는 save_player 성공·서버 지급 RPC 마다 1씩 커진다.
     이 기기는 마지막으로 받은 번호(me.save_seq)를 기억했다가 p_base_seq 로 보내고,
     서버 번호가 다르면(다른 기기가 먼저 저장) 서버가 덮어쓰지 않고 최신 상태를 돌려준다. */
  var pushInFlight = null, pushQueued = false, changeGen = 0;
  function baseSeqOf(account){
    var a = account || me;
    return (a && typeof a.save_seq === 'number' && isFinite(a.save_seq)) ? Math.floor(a.save_seq) : -1;
  }
  function setBaseSeq(seq){
    if (!me || typeof seq !== 'number' || !isFinite(seq)) return;
    me.save_seq = Math.floor(seq);
    saveAcc();
  }
  function syncBaseKey(account){ return 'syncBase:' + (account && account.id); }
  function dirtyKeyOf(account){ return 'syncDirty:' + (account && account.id); }
  function attemptKeyOf(account){ return 'syncAttempt:' + (account && account.id); }
  /* 🛡 서버 강제 코인 리셋(resetEpoch) — 이 기기가 알고 있는 epoch.
     서버 state._coinResetEpoch 가 이 값보다 크면 이 기기는 리셋 전(부풀려진) 코인·최고 코인을 들고 있다는 뜻이라,
     applyCloudState 에서 기준점 델타 코인 합산을 건너뛰고 서버 코인·최고 코인으로 강제로 덮어쓴다.
     두 값이 모두 0인 일반 유저는 어느 분기도 타지 않아 기존 동작과 완전히 같다. */
  function coinEpochKey(account){ return 'coinResetEpoch:' + (account && account.id); }
  function epochNum(v){ v = Number(v); return (isFinite(v) && v > 0) ? Math.floor(v) : 0; }
  function stateEpoch(state){ return epochNum(state && state._coinResetEpoch); }
  function getLocalEpoch(account){
    try {
      var a = account === undefined ? me : account;
      if (!a || !a.id) return 0;
      return epochNum(Store.get(coinEpochKey(a), 0));
    } catch (e) { return 0; }
  }
  function setLocalEpoch(account, n){
    try {
      var a = account === undefined ? me : account;
      if (!a || !a.id) return;
      n = epochNum(n);
      if (n > 0) Store.set(coinEpochKey(a), n); else Store.del(coinEpochKey(a));
    } catch (e) {}
  }
  /* 마지막으로 서버와 맞춘 상태(기준점) — 충돌·복귀 때 '이 기기에서 바뀐 것'만 골라내는 데 쓴다 */
  function saveSyncBase(account, state, seq){
    try {
      if (!account || !account.id) return;
      var st = (state && typeof state === 'object') ? state : {};
      var base = {
        seq: (typeof seq === 'number' && isFinite(seq)) ? Math.floor(seq) : baseSeqOf(account),
        epoch: stateEpoch(st),
        game: (st.game && typeof st.game === 'object') ? st.game : {},
        myroom: (st.myroom && typeof st.myroom === 'object') ? st.myroom : {}
      };
      Store.set(syncBaseKey(account), JSON.parse(JSON.stringify(base)));
    } catch (e) {}
  }
  function loadSyncBase(account){
    try {
      var b = account && account.id ? Store.get(syncBaseKey(account), null) : null;
      return (b && typeof b === 'object') ? b : null;
    } catch (e) { return null; }
  }
  function setDirty(on){
    try {
      if (!me || !me.id) return;
      if (on) Store.set(dirtyKeyOf(me), 1); else Store.del(dirtyKeyOf(me));
    } catch (e) {}
  }
  function isDirty(account){
    try { return !!(account && account.id && Store.get(dirtyKeyOf(account), 0)); } catch (e) { return false; }
  }
  /* 이 기기가 올리려던 세이브의 지문 — 페이지가 닫혀 응답을 못 받은 사이
     그 저장이 서버에 이미 반영됐는지 가늠하는 용도(중복 가산 방지) */
  function stateFingerprint(state){
    try {
      var g = (state && typeof state.game === 'object' && state.game) || {};
      var w = (g.workshop && typeof g.workshop === 'object') ? g.workshop : {};
      var gd = (g.garden && typeof g.garden === 'object') ? g.garden : {};
      var s = JSON.stringify({
        got: g.got || {}, aw: g.awakening || {},
        ws: { r: w.revision || 0, p: w.plans || {}, s: w.stock || {}, c: w.crafted || {} },
        gd: { r: gd.revision || 0, p: gd.plots || [] },
        tries: g.tries || 0, sold: g.dollsSold || 0
      });
      var h = 5381;
      for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
      return s.length + ':' + h;
    } catch (e) { return ''; }
  }
  function saveAttempt(account, seq, state){
    try { if (account && account.id) Store.set(attemptKeyOf(account), { seq: baseSeqOf(account), fp: stateFingerprint(state) }); } catch (e) {}
  }
  function loadAttempt(account){
    try { var a = account && account.id ? Store.get(attemptKeyOf(account), null) : null; return (a && typeof a === 'object') ? a : null; } catch (e) { return null; }
  }
  function clearAttempt(account){
    try { if (account && account.id) Store.del(attemptKeyOf(account)); } catch (e) {}
  }
  /* 🗓️ 매일 가구 효과 생산 우편 — 서버가 오늘 몫을 아직 안 만들었으면 한 통 만든다.
     실패해도 로그인·동기화를 막지 않는다(서버 함수가 없는 옛 DB여도 그대로 둔다). */
  function ensureDailyMail(){
    try {
      var m = window.ClawMail;
      if (!m || !m.ensureDaily) return;
      var p = m.ensureDaily();
      if (p && p.catch) p.catch(function(){});
    } catch (e) {}
  }
  function markUnsynced(){
    syncedFor = null;
    baselineTry = null;
    pendingSave = false;
    pushQueued = false;
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  }
  /* 이 기기에 계정이 남아 있으면(다시 방문) 이 기기 세이브가 곧 그 계정의 세이브다.
     다만 저장을 풀기 전에 서버의 최신 상태를 한 번 받아 맞춘다(bootSync).
     옛 로컬 캐시의 코인·히든 칭호가 서버와 다른 기기를 덮어쓰지 않도록, 복원 전에는 저장을 막는다. */
  /* 이 표식이 없던 시절에 저장된 기기도, 계정이 남아 있으면 그 계정 것으로 본다 */
  if (me) setLocalOwner(me.id);

  /* 이 기기에 게임 세이브가 있는지 */
  function isLocalSave(){
    var p = Store.get('profile', null);
    return !!(p && typeof p === 'object');
  }
  function snapshot(){
    var gameSnapshot = Store.get('profile', null) || {};
    delete gameSnapshot.wishGuest;
    return {
      game: gameSnapshot,
      myroom: Store.get('myroom', null) || {},
      onboarding_completed: !!(me && Store.get('townGuide:' + me.id, false))
    };
  }
  function pushSave(isBaselineRetry){
    if (!me) return Promise.resolve();
    /* 아직 이 계정의 서버 상태를 이 기기에 적용하지 않았다면 올리지 않는다 */
    if (!saveAllowed()) return Promise.resolve({ ok:false, skipped:'waiting-restore' });
    if (pushInFlight) { pushQueued = true; return pushInFlight; }
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    /* 이 기기에 세이브 자체가 없으면(로그아웃 직후 등) 빈 지갑을 올리지 않는다.
       빈 상태로 로그인한 계정처럼 저장소에 아직 세이브가 없을 때는, 게임 메모리 사본을
       한 번 기록해 기준을 만든 뒤 올린다(클라우드 세이브가 조용히 멈추지 않게). */
    if (!isLocalSave()) {
      try {
        var g = window.ClawTown && window.ClawTown.game;
        if (g && g.writeProfile) g.writeProfile();
      } catch (e) {}
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      if (!isLocalSave()) return Promise.resolve({ ok:false, skipped:'no-local-save' });
    }
    /* 이 기기 세이브가 우편 보상 누계(mailbox)를 잃었다면, 서버 누계를 먼저 받아 적는다.
       그 값 없이 올리면 save_player 가 '아직 보상을 못 받은 기기'로 보고 이미 받은
       코인·티켓을 또 더한다(새로고침마다 재화가 복사되던 원인). */
    if (!hasMailboxMarker()) {
      if (!isBaselineRetry) {
        return ensureMailboxBaseline().then(function(){ return pushSave(true); });
      }
      return Promise.resolve({ ok:false, skipped:'waiting-mailbox-baseline' });
    }
    var account = me;
    var st = snapshot();
    /* 🛡 이 기기가 알고 있는 강제 코인 리셋 epoch 를 함께 보낸다 — save_player 가 서버 epoch 와 비교해
       옛 로컬(부풀려진) 코인을 밀어 올리는 저장인지 판별한다. 일반 유저는 항상 0. */
    st._coinResetEpoch = getLocalEpoch(account);
    var coins = (st.game && typeof st.game.coins === 'number') ? st.game.coins : 0;
    var tickets = (st.game && typeof st.game.tickets === 'number') ? st.game.tickets : 0;
    var baseSeq = baseSeqOf(account);
    var gen = changeGen;
    saveAttempt(account, baseSeq, st);
    pushInFlight = rpc('save_player', {
      p_player_id: me.id, p_secret: me.token,
      p_coins: coins, p_tickets: tickets, p_state: st,
      p_base_seq: baseSeq
    }).then(function(r){
      if (me !== account) return r;
      if (r && r.ok) {
        clearAttempt(account);
        /* 응답을 받은 뒤 이 기기에서 또 바뀌었으면 '올릴 것 없음'으로 치지 않는다 */
        if (changeGen === gen) pendingSave = false; else pushQueued = true;
        var forcedReset = false;
        if (r.player) {
          me.nickname = r.player.nickname || me.nickname;
          me.title_id = r.player.title_id;
          me.title_badge = r.player.title_badge;
          if (typeof r.player.save_seq === 'number') me.save_seq = Math.floor(r.player.save_seq);
          saveAcc();
          adoptServerGrants(r.player, coins, tickets);
          saveSyncBase(account, r.player.state || {}, me.save_seq);
          /* 🛡 서버가 이 저장에서 강제 코인 리셋을 적용했다(서버 응답의 epoch 가 이 기기보다 큼) —
             이 기기의 옛 로컬 코인·최고 코인을 서버 값으로 바로 덮어쓴다(다음 자동 저장에서도 바로 반영). */
          var srvEpoch = Math.max(epochNum(r.coin_reset_epoch), stateEpoch(r.player.state));
          forcedReset = srvEpoch > getLocalEpoch(account);
        } else if (typeof r.save_seq === 'number') {
          setBaseSeq(r.save_seq);
        }
        if (changeGen === gen) setDirty(false);
        if (forcedReset && me === account) {
          /* 서버 최신 상태를 받아 applyCloudState 가 강제 덮어쓰기를 수행한다 */
          refreshFromServer();
        }
      } else if (r && r.conflict) {
        clearAttempt(account);
        /* 다른 기기가 먼저 저장했다 — 서버 최신 상태를 받아들이고, 이 기기에서 새로 얻은 것만 얹는다 */
        var rebased = handleConflict(r, account);
        if (rebased && rebased.localGains) pushQueued = true;
      }
      return r;
    }).catch(function(){
      return { ok:false, error:'서버에 연결하지 못했어요 · 잠시 후 다시 시도해 주세요' };
    }).then(function(r){
      pushInFlight = null;
      if (pushQueued && me === account) {
        pushQueued = false;
        if (pendingSave) return pushSave();
      }
      return r;
    });
    return pushInFlight;
  }
  /* 충돌(save_seq 불일치) 응답 처리 — 서버 최신 상태로 이 기기를 맞추고,
     기준점(syncBase) 대비 이 기기에서 바뀜한 것(뽑은 도안·인형·재료·코인 증감)을 3-way 델타로 얹는다.
     얹을 것이 있으면 그 상태를 새 save_seq 위에서 다시 올리도록 localGains:true 를 돌려준다. */
  function handleConflict(r, account){
    if (me !== account) return null;
    var player = r.player || {};
    var state = (player.state && typeof player.state === 'object') ? player.state : {};
    var serverSeq = (typeof r.server_seq === 'number') ? Math.floor(r.server_seq)
      : (typeof player.save_seq === 'number' ? Math.floor(player.save_seq) : 0);
    var serverFp = stateFingerprint(state);
    var attempt = loadAttempt(account);
    var base = loadSyncBase(account);
    /* 응답이 유실된 사이 이 기기의 저장이 이미 서버에 반영됐으면 델타를 다시 더하지 않는다 */
    var alreadyApplied = !!(attempt && attempt.fp && attempt.fp === serverFp &&
      typeof attempt.seq === 'number' && serverSeq > attempt.seq);
    var res = applyCloudState(state, cloudWallet(player, state), {
      rebase: (!alreadyApplied && base) ? { game: base.game || {}, myroom: base.myroom || {} } : null
    });
    if (alreadyApplied) res = { applied: res.applied, walletUp: res.walletUp, localGains: false };
    me.save_seq = serverSeq;
    if (typeof r.coupons_used === 'number') me.coupons_used = r.coupons_used;
    if (player.nickname) me.nickname = player.nickname;
    if ('title_id' in player) me.title_id = player.title_id || null;
    if ('title_badge' in player) me.title_badge = player.title_badge || null;
    saveAcc();
    saveSyncBase(account, state, me.save_seq);
    lastRefreshAt = Date.now();
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    if (res.localGains) {
      pendingSave = true;
      setDirty(true);
    } else {
      pendingSave = false;
      setDirty(false);
    }
    emit();
    ensureDailyMail();
    return res;
  }
  /* 서버가 확정한 우편 보상(코인·티켓·특수 재화)을 이 기기에 적어 둔다.
     저장 응답이 방금 올린 값보다 크다면, 이 기기가 아직 못 받은 우편 보상이 있었다는 뜻이다.
     누계(state.game.mailbox)를 함께 적어 두어 다음 저장에서 같은 보상을 또 더하지 않게 한다.
     메모리 사본만 고치면 새로고침에서 사라지므로 이 기기 저장(profile)에도 적는다.
     origSet 을 쓰는 이유: Store.set 의 자동 저장 되부름(saveSoon)을 다시 걸지 않기 위해서다. */
  function adoptMarkers(markers){
    try {
      var p = Store.get('profile', null);
      if (!p || typeof p !== 'object') p = {};
      var out = Object.assign({}, p);
      if (markers.mailbox && typeof markers.mailbox === 'object' && !Array.isArray(markers.mailbox)) out.mailbox = markers.mailbox;
      if (markers.mailTitles && typeof markers.mailTitles === 'object' && !Array.isArray(markers.mailTitles)) out.mailTitles = markers.mailTitles;
      if (markers.vouchers && typeof markers.vouchers === 'object' && !Array.isArray(markers.vouchers)) out.vouchers = markers.vouchers;
      if (markers.wishFountain && typeof markers.wishFountain === 'object' && !Array.isArray(markers.wishFountain)) {
        var curWish = (out.wishFountain && typeof out.wishFountain === 'object' && !Array.isArray(out.wishFountain)) ? out.wishFountain : {};
        out.wishFountain = Object.assign({}, curWish, markers.wishFountain);
      }
      /* 🎟️ 각성 티켓 — 서버 원장 잔액의 사본 */
      if (typeof markers.awakenTicket === 'number' && isFinite(markers.awakenTicket)) {
        out.awakenTicket = Math.max(0, Math.floor(markers.awakenTicket));
      }
      if (!out.vouchers || typeof out.vouchers !== 'object' || Array.isArray(out.vouchers)) out.vouchers = {};
      if (!out.mailTitles || typeof out.mailTitles !== 'object' || Array.isArray(out.mailTitles)) out.mailTitles = {};
      return origSet('profile', out);
    } catch (e) { return false; }
  }
  function adoptServerGrants(player, sentCoins, sentTickets){
    try {
      var g = window.ClawTown && window.ClawTown.game;
      var st = (player && player.state) || {};
      var srv = st.game && st.game.mailbox;
      if (!g || !g.state || !srv || typeof srv !== 'object') return;
      /* 지급 차액 판단용 — 마커를 덮기 전 이 기기가 알고 있던 서버 지급 누계 */
      var prevMailC = Number(g.state.mailbox && g.state.mailbox.coinCredits) || 0;
      var prevMailT = Number(g.state.mailbox && g.state.mailbox.ticketCredits) || 0;
      var prevWishC = Number(g.state.wishFountain && g.state.wishFountain.coinCredits) || 0;
      var prevWishT = Number(g.state.wishFountain && g.state.wishFountain.ticketCredits) || 0;
      var respMailC = Number(srv.coinCredits) || 0;
      var respMailT = Number(srv.ticketCredits) || 0;
      var respWishC = Number(st.game && st.game.wishFountain && st.game.wishFountain.coinCredits) || 0;
      var respWishT = Number(st.game && st.game.wishFountain && st.game.wishFountain.ticketCredits) || 0;
      var mailbox = {
        coinCredits: Number(srv.coinCredits) || 0,
        ticketCredits: Number(srv.ticketCredits) || 0
      };
      g.state.mailbox = mailbox;
      var markers = { mailbox: mailbox };
      if (st.game && st.game.mailTitles && typeof st.game.mailTitles === 'object' && !Array.isArray(st.game.mailTitles)) {
        g.state.mailTitles = Object.assign({}, st.game.mailTitles);
        markers.mailTitles = g.state.mailTitles;
      }
      if (st.game && st.game.vouchers && typeof st.game.vouchers === 'object' && !Array.isArray(st.game.vouchers)) {
        g.state.vouchers = st.game.vouchers;
        markers.vouchers = g.state.vouchers;
      }
      /* 🎟️ 각성 티켓 — 서버 원장 잔액을 이 기기에도 적는다(클라 증가분은 save_player 가 무시) */
      if (st.game && typeof st.game.awakenTicket === 'number' && isFinite(st.game.awakenTicket)) {
        g.state.awakenTicket = Math.max(0, Math.floor(st.game.awakenTicket));
        markers.awakenTicket = g.state.awakenTicket;
      }
      /* 🔒 소원 지급 누계도 응답값을 마커로 기록한다 — 같은 지급 응답이 두 번 와도 중복 가산하지 않고,
         다음 저장이 이미 받은 소원 지급을 서버에서 또 받지 않게 한다. */
      if (respWishC > prevWishC || respWishT > prevWishT) {
        var wishMark = (g.state.wishFountain && typeof g.state.wishFountain === 'object' && !Array.isArray(g.state.wishFountain)) ? Object.assign({}, g.state.wishFountain) : {};
        wishMark.coinCredits = Math.max(Number(wishMark.coinCredits) || 0, respWishC);
        wishMark.ticketCredits = Math.max(Number(wishMark.ticketCredits) || 0, respWishT);
        g.state.wishFountain = wishMark;
        markers.wishFountain = wishMark;
      }
      /* 메모리(S)와 이 기기 저장(profile)에 함께 적는다 — 새로고침해도 누락되지 않게 */
      adoptMarkers(markers);
      var adopted = false;
      var curCoins = Number(g.state.coins) || 0;
      var curTickets = Number(g.state.tickets) || 0;
      /* 🔒 지연 저장 응답 경합 보정 — 응답의 player.coins 는 '보낸 시점의 잔액 + 서버 지급 차액'이다.
         응답이 늦게 도착한 사이 이 기기에서 코인을 썼다면(뽑기 등) 그 값을 그대로 덮어쓰면 차감이 사라진다.
         그래서 응답 잔액으로 되돌리지 않고, 보낸 잔액과 응답 잔액의 차이(서버가 얹은 지급분)만
         지금 이 기기 잔액에 더한다. (받은 지급이 없으면 아무 것도 하지 않는다) */
      if (typeof player.coins === 'number' && isFinite(player.coins)) {
        if (typeof sentCoins === 'number' && isFinite(sentCoins)) {
          var grantCoins = Math.max(0, Math.floor(player.coins) - Math.floor(sentCoins));
          var newCreditC = (respMailC + respWishC) > (prevMailC + prevWishC);
          if (grantCoins > 0 && newCreditC) { g.state.coins = curCoins + grantCoins; adopted = true; }
        } else if (player.coins > curCoins) {
          g.state.coins = player.coins; adopted = true;
        }
      }
      if (typeof player.tickets === 'number' && isFinite(player.tickets)) {
        if (typeof sentTickets === 'number' && isFinite(sentTickets)) {
          var grantTickets = Math.max(0, Math.floor(player.tickets) - Math.floor(sentTickets));
          var newCreditT = (respMailT + respWishT) > (prevMailT + prevWishT);
          if (grantTickets > 0 && newCreditT) { g.state.tickets = curTickets + grantTickets; adopted = true; }
        } else if (player.tickets > curTickets) {
          g.state.tickets = player.tickets; adopted = true;
        }
      }
      if (adopted && g.refreshWallet) g.refreshWallet();
    } catch (e) {}
  }
  function saveSoon(){
    if (!me || !saveAllowed()) return;
    pendingSave = true;
    changeGen++;
    /* 페이지가 곧 닫혀도 '아직 못 올린 변경' 표시는 남긴다 — 다음에 열 때 서버 상태와 합치기 위해 */
    setDirty(true);
    if (saveTimer) return;
    saveTimer = setTimeout(function(){ saveTimer = null; pushSave(); }, 5000);
  }
  /* 서버 저장이 지금 ‘가만한’ 상태인지 — 레벨 소급(claim_retroactive_xp)처럼
     서버의 최신 기록을 읽어야 하는 RPC 앞에서 쓴다.
     가입·빈 계정 첫 로그인처럼 이 기기 기록을 먼저 올려야 하는 중에 소급이 돌면
     서버 found 가 비어 0XP 로 1회 소급이 소모될 수 있다. */
  function saveIdle(){
    return !!(me && saveAllowed() && !pushInFlight && !pendingSave && !saveTimer && !pushQueued);
  }
  /* ---------- 우편 보상 누계 기준(mailbox) ----------
     이 버그가 있던 버전은 세이브에 mailbox 키를 빼고 저장했다. 그런 기기는 새로고침 뒤
     누계를 잃은 채로 저장해 같은 보상을 반복해서 받는다. 누계가 없는 기기는 저장 전에
     서버(get_player)에서 확정 값을 한 번 받아 적어 기준을 되살린다. */
  function hasMailboxMarker(){
    try {
      var p = Store.get('profile', null);
      return !!(p && typeof p === 'object' && p.mailbox && typeof p.mailbox === 'object');
    } catch (e) { return false; }
  }
  var baselineTry = null;
  function ensureMailboxBaseline(){
    if (!me || !me.id || !me.token) return Promise.resolve(null);
    if (hasMailboxMarker()) return Promise.resolve(null);
    if (baselineTry) return baselineTry;
    var account = me;
    baselineTry = rpc('get_player', { p_player_id: account.id, p_secret: account.token })
      .then(function(r){
        if (me !== account) { baselineTry = null; return null; }
        if (!r || r.ok === false) { baselineTry = null; return null; }
        if (r.player) adoptServerGrants(r.player);
        if (!hasMailboxMarker()) {
          /* 서버에도 우편 지급 기록이 없다 — '확인했다'는 0 기준을 적어 둔다.
             아직 이 기기에 세이브가 없으면 저장소는 건드리지 않고 메모리에만 적는다
             (빈 세이브를 만들어 올리는 일이 없게). */
          if (isLocalSave()) adoptMarkers({ mailbox: { coinCredits: 0, ticketCredits: 0 } });
          try {
            var g = window.ClawTown && window.ClawTown.game;
            if (g && g.state && (!g.state.mailbox || typeof g.state.mailbox !== 'object')) {
              g.state.mailbox = { coinCredits: 0, ticketCredits: 0 };
            }
          } catch (e) {}
        }
        return r;
      })
      .catch(function(){ baselineTry = null; return null; });
    return baselineTry;
  }
  /* 게임·마이룸이 저장할 때마다 조용히 서버로 밀어 올린다 */
  var origSet = Store.set.bind(Store);
  Store.set = function(key, value){
    // A stale tab must not overwrite a later workshop debit during autosave.
    if (key === 'profile' && (Store.get(key,null)?.workshop?.revision || 0) >
        (value?.workshop?.revision || 0)) return false;
    if (key === 'profile' && (Store.get(key,null)?.garden?.revision || 0) >
        (value?.garden?.revision || 0)) return false;
    var ok = origSet(key, value);
    if (key === 'profile' || key === 'myroom') saveSoon();
    return ok;
  };
  window.addEventListener('pagehide', function(){ if (saveAllowed() && (saveTimer || pendingSave)) pushSave(); });
  document.addEventListener('visibilitychange', function(){
    if (document.visibilityState === 'hidden') {
      /* 아직 못 올린 변경이 있으면(저장 실패·대기 중) 앱을 떠나기 전에 다시 시도한다 */
      if (saveAllowed() && (saveTimer || pendingSave)) pushSave();
      return;
    }
    /* 탭·앱으로 돌아오면 다른 기기에서 바뀐 서버 상태(코인·히든 칭호)를 다시 받아 맞춘다.
       뽑기 판이 돌아가는 중에는 판을 건드리지 않도록 건너뛴다. */
    if (document.visibilityState === 'visible' && me && !pullingNow() &&
        Date.now() - lastRefreshAt >= REFRESH_MIN_GAP) {
      refreshFromServer({ visible:true });
    }
  });

  function countDolls(game){
    var got = (game && game.got) || {}, n = 0;
    for (var k in got) if (got[k] > 0) n++;
    return n;
  }
  /* ---------- 코인·티켓 병합 규칙 ----------
     게스트로 논 기기에서 기존 계정에 로그인하면, 이 기기의 초기값(코인 20·티켓 0)이
     계정이 모아 둔 코인·티켓을 덮어쓰던 문제가 있었다.
     지갑(코인·티켓)은 잃지 않는 쪽으로만 합친다 — 계정 값과 기기 값 중 더 큰 값.
     (서버 coins 컬럼이 정본이고 state.game.coins 는 그 사본이라 둘을 함께 본다) */
  function walletNum(v){
    return (typeof v === 'number' && isFinite(v) && v > 0) ? Math.floor(v) : 0;
  }
  function cloudWallet(player, state){
    var g = (state && state.game) || {};
    return {
      coins: Math.max(walletNum(player && player.coins), walletNum(g.coins)),
      tickets: Math.max(walletNum(player && player.tickets), walletNum(g.tickets))
    };
  }
  /* 이 기기 세이브의 코인·티켓을 계정 값과 견줘 더 큰 쪽으로 올린다.
     올렸으면 true — 부른 쪽이 게임 메모리 사본을 다시 읽어 화면 지갑까지 맞춘다. */
  function liftLocalWallet(cloud){
    var local = Store.get('profile', null) || {};
    var coins = Math.max(walletNum(local.coins), walletNum(cloud && cloud.coins));
    var tickets = Math.max(walletNum(local.tickets), walletNum(cloud && cloud.tickets));
    if (coins === walletNum(local.coins) && tickets === walletNum(local.tickets)) return false;
    origSet('profile', Object.assign({}, local, { coins: coins, tickets: tickets }));
    return true;
  }
  /* 아직 아무것도 하지 않은 기기 세이브인지 — 시작 코인·티켓 0 그대로이고 도감 기록이 없다.
     이런 세이브에는 지킬 진행도가 없으므로 지갑을 계정 값과 견주지 않고(병합하지 않고) 계정 값만 쓴다.
     (로그아웃 직후나 새 기기의 '빈 상태'가 다른 계정 지갑에 시작 코인 20개를 얹지 않게) */
  function pristineGuestSave(game){
    if (!game || typeof game !== 'object') return true;
    var start = Number(window.CLAW_DATA && window.CLAW_DATA.START_COINS);
    if (!isFinite(start)) start = 20;
    if (walletNum(game.coins) !== start) return false;
    if (walletNum(game.tickets) !== 0) return false;
    var got = game.got || {}, found = game.found || {}, k;
    for (k in got) if (walletNum(got[k]) > 0) return false;
    for (k in found) if (found[k]) return false;
    return true;
  }
  /* 계정의 마이룸에 '직접 꾸민 흔적'이 있는지 — 기본 자취방(starter_room)·우편 한정 가구만 있으면 없는 것으로 본다.
     도감이 0이어도 방을 꾸며 둔 계정이라면 이 기기의 빈 방으로 덮어쓰지 않기 위한 판정. */
  function roomHasContent(mr){
    if (!mr || typeof mr !== 'object') return false;
    if (window.MyRoom.normalizeIntro(mr.intro)) return true;
    if (mr.partner) return true;              /* 나의 단짝을 맞이해 둔 방도 꾸민 방이다 */
    var D = window.MyRoomData || null;
    function isPlain(id){
      if (!D || !D.itemById) return true;      /* 판단할 수 없으면 기본 방으로 본다 */
      var it = D.itemById(id);
      return !it || it.theme === 'starter_room' || !!it.mailOnly;
    }
    var owned = mr.owned || {}, layout = mr.layout || {}, plush = mr.plush || {}, k, arr, i;
    for (k in owned) if (owned[k] && !isPlain(k)) return true;
    for (k in layout) if (layout[k] && !isPlain(layout[k])) return true;
    for (k in plush){
      arr = plush[k];
      if (!Array.isArray(arr)) continue;
      for (i = 0; i < arr.length; i++) if (arr[i]) return true;
    }
    return false;
  }
  /* 복원한 뒤 각 모듈이 들고 있는 메모리 사본도 저장소에서 다시 읽게 한다.
     마이룸·게임은 시작할 때 저장소를 한 번만 읽고 그 사본으로 저장하므로,
     다시 읽지 않으면 다음 저장이 방금 복원한 방 배치를 옛(새 기기의 빈 방) 배치로 되돌린다. */
  function reseedModules(){
    try { if (window.MyRoom && window.MyRoom.reloadFromStore) window.MyRoom.reloadFromStore(); } catch (e) {}
    try {
      var g = window.ClawTown && window.ClawTown.game;
      if (g && g.reloadFromStore) g.reloadFromStore();
    } catch (e) {}
  }
  /* 계정의 방은 그대로 두고 이 기기에서 산 가구 목록만 합친다.
     (도감은 0이지만 방을 꾸며 둔 계정에, 뽑기만 해 둔 기기가 로그인할 때
      기기의 기본 방이 계정의 방을 지우지 않게) */
  function mergeCloudRoom(localRoom, cloudRoom){
    var out = Object.assign({}, cloudRoom);
    out.owned = Object.assign({}, (localRoom && localRoom.owned) || {}, (cloudRoom && cloudRoom.owned) || {});
    out.plush = (cloudRoom && cloudRoom.plush && Object.keys(cloudRoom.plush).length)
      ? cloudRoom.plush : ((localRoom && localRoom.plush) || {});
    out.v = (cloudRoom && cloudRoom.v) || (localRoom && localRoom.v) || 1;
    out.granted = !!((cloudRoom && cloudRoom.granted) || (localRoom && localRoom.granted));
    out.welcome = !!((cloudRoom && cloudRoom.welcome) || (localRoom && localRoom.welcome));
    /* ✨ 가구 효과 슬롯 — 클라우드(계정) 값을 우선하되, 아직 비어 있는 옛 세이브면
       이 기기의 장착을 살린다. 열린 칸 수는 둘 중 큰 값(해금 기록은 줄지 않는다). */
    var cSlots = (cloudRoom && Array.isArray(cloudRoom.effectSlots)) ? cloudRoom.effectSlots : null;
    var lSlots = (localRoom && Array.isArray(localRoom.effectSlots)) ? localRoom.effectSlots : null;
    var anySlot = function(arr){ return !!(arr && arr.some(function(v){ return !!v; })); };
    out.effectSlots = anySlot(cSlots) ? cSlots.slice()
      : anySlot(lSlots) ? lSlots.slice()
      : (cSlots || lSlots || null);
    var cu = Number(cloudRoom && cloudRoom.unlockedEffectSlots) || 0;
    var lu = Number(localRoom && localRoom.unlockedEffectSlots) || 0;
    out.unlockedEffectSlots = Math.max(3, Math.min(5, Math.max(cu, lu) || 3));
    return out;
  }
  /* 히든 칭호 기록 — 한 번 열린 칭호(unlocked)·야간 접속(nights)은 어느 기기의 세이브로도
     줄어들지 않는다. 서버(save_player)가 같은 규칙으로 합집합을 남기고, 서버 상태를 이 기기에
     적용할 때도 이 기기 기록과 합친다. */
  function boolMap(v){ return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; }
  function mergeHiddenTitles(local, cloud){
    var l = boolMap(local), c = boolMap(cloud);
    if (!Object.keys(l).length) return c;
    if (!Object.keys(c).length) return l;
    var out = Object.assign({}, l, c);       /* 서버가 모르는 기기 필드(연속 기록 등)는 남긴다 */
    ['unlocked','nights'].forEach(function(k){
      var a = boolMap(l[k]), b = boolMap(c[k]), m = {};
      Object.keys(a).forEach(function(key){ if (a[key]) m[key] = true; else if (!(key in m)) m[key] = false; });
      Object.keys(b).forEach(function(key){ if (b[key]) m[key] = true; else if (!(key in m)) m[key] = false; });
      out[k] = m;
    });
    return out;
  }
  /* 누적 통계 — 서버·기기 중 큰 값. 한쪽이 더 크다고 기록을 잃지 않게 한다 */
  var MONO_STATS = ['coinsEarned','coinsSpent','peakCoins','pulls','wins','tries',
    'shiftsCompleted','sandwichShifts','sandwichOrders','sandwichPlays','dollsSold','potatoTotal'];
  function keepMonotonic(game, prev){
    MONO_STATS.forEach(function(k){
      var a = (typeof prev[k] === 'number' && isFinite(prev[k])) ? prev[k] : null;
      var b = (typeof game[k] === 'number' && isFinite(game[k])) ? game[k] : null;
      if (a === null && b === null) return;
      game[k] = Math.max(a === null ? 0 : a, b === null ? 0 : b);
    });
  }
  /* ---------- 3-way 델타 병합 (충돌·탭 복귀용) ----------
     기준점(base = 마지막 동기화 때 서버 상태) 대비 이 기기에서 바뀐 값만 서버 최신 상태에 얹는다.
     · 뽑은 도안·인형(got·workshop.plans), 재료, 코인·티켓의 증감은 그대로 반영
     · 도감·제작 기록·히든 칭호는 합집합
     · 옛 기기의 덮어쓰기(다른 기기 진행 유실) 없이 두 기기의 진행을 모두 살린다 */
  function objOnly(v){ return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; }
  function intN(v, d){ v = Number(v); return isFinite(v) ? Math.floor(v) : (d || 0); }
  function cloneJ(v){ try { return JSON.parse(JSON.stringify(v)); } catch(e){ return (v && typeof v === 'object') ? Object.assign({}, v) : v; } }
  function addDeltaMap(srvMap, localMap, baseMap){
    var out = Object.assign({}, objOnly(srvMap));
    var l = objOnly(localMap), b = objOnly(baseMap), changed = false;
    Object.keys(l).forEach(function(k){
      var lv = Number(l[k]);
      if (!isFinite(lv)) return;
      var bv = Number(b[k]); if (!isFinite(bv)) bv = 0;
      var d = lv - bv;
      if (!d) return;
      var sv = Number(out[k]); if (!isFinite(sv)) sv = 0;
      var nv = Math.max(0, Math.floor(sv + d));
      if (nv !== sv || !(k in out)) { if (nv !== 0 || (k in out)) { out[k] = nv; changed = true; } }
    });
    return { map: out, changed: changed };
  }
  function unionTruthy(srv, local){
    var out = Object.assign({}, objOnly(srv)), changed = false;
    var l = objOnly(local);
    Object.keys(l).forEach(function(k){
      if (l[k] && !out[k]) { out[k] = l[k]; changed = true; }
    });
    return { map: out, changed: changed };
  }
  var DELTA_STATS = ['coinsEarned','coinsSpent','pulls','wins','tries',
    'shiftsCompleted','sandwichShifts','sandwichOrders','sandwichPlays','dollsSold','potatoTotal'];
  function mergeGardenDelta(prev, srv, base){
    var l = objOnly(prev), s = objOnly(srv);
    if (!Object.keys(l).length) return { garden: s, changed: false };
    if (!Object.keys(s).length) return { garden: l, changed: true };
    var newer = intN(l.revision) > intN(s.revision) ? l : s;
    var out = cloneJ(newer);
    /* 도감 — 식물별 수확 횟수 큰 값 */
    var dexOut = Object.assign({}, objOnly(s.dex));
    Object.keys(objOnly(l.dex)).forEach(function(k){ dexOut[k] = Math.max(intN(dexOut[k]), intN(l.dex[k])); });
    out.dex = dexOut;
    /* 물뿌리개·해금한 밭·누적 수확은 줄지 않는다 */
    ['can','unlocked','harvests','planted'].forEach(function(k){ out[k] = Math.max(intN(s[k]), intN(l[k])); });
    /* 발견 시각 — 더 이른 시각 */
    var disc = Object.assign({}, objOnly(s.discoveredAt));
    Object.keys(objOnly(l.discoveredAt)).forEach(function(k){ var lv = intN(l.discoveredAt[k]); if (!disc[k] || (lv && lv < disc[k])) disc[k] = lv; });
    if (Object.keys(disc).length) out.discoveredAt = disc;
    /* 도감 보상·칭호 기록은 합집합 */
    ['dexRewards','titleEarned'].forEach(function(f){
      var u = Object.assign({}, objOnly(s[f]));
      Object.keys(objOnly(l[f])).forEach(function(k){ if (l[f][k] && !u[k]) u[k] = l[f][k]; });
      out[f] = u;
    });
    out.revision = Math.max(intN(s.revision), intN(l.revision));
    out.v = Math.max(intN(s.v), intN(l.v)) || out.v;
    var changed = JSON.stringify(out) !== JSON.stringify(s);
    return { garden: out, changed: changed };
  }
  function mergeMyroomDelta(prev, srv, base){
    var l = objOnly(prev), s = objOnly(srv), b = objOnly(base);
    var out = cloneJ(s);
    /* 소유 가구는 합집합 */
    var owned = Object.assign({}, objOnly(s.owned));
    Object.keys(objOnly(l.owned)).forEach(function(k){ if (l.owned[k] && !owned[k]) owned[k] = l.owned[k]; });
    out.owned = owned;
    /* 배치·진열은 기준에서 이 기기가 바꿨고 서버는 그대로일 때만 이 기기 것을 쓴다 */
    var lChanged = JSON.stringify({ layout:l.layout, plush:l.plush }) !== JSON.stringify({ layout:b.layout, plush:b.plush });
    var sChanged = JSON.stringify({ layout:s.layout, plush:s.plush }) !== JSON.stringify({ layout:b.layout, plush:b.plush });
    if (lChanged && !sChanged) {
      if (l.layout) out.layout = cloneJ(l.layout);
      if (l.plush) out.plush = cloneJ(l.plush);
      if (l.partner) out.partner = l.partner;
    }
    if (Array.isArray(l.effectSlots) && !Array.isArray(s.effectSlots)) out.effectSlots = l.effectSlots.slice();
    out.unlockedEffectSlots = Math.max(3, Math.min(5, Math.max(intN(s.unlockedEffectSlots), intN(l.unlockedEffectSlots)) || 3));
    var changed = JSON.stringify(out) !== JSON.stringify(s);
    return { room: out, changed: changed };
  }
  /* 키 순서가 달라도 같은 값이면 같은 글자가 된다 (서버 상태는 키 순서가 바뀌어 온다) */
  function canon(v){
    if (Array.isArray(v)) return '[' + v.map(canon).join() + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(function(k){ return k + ':' + canon(v[k]); }).join() + '}';
    return JSON.stringify(v == null ? null : v);
  }
  /* 새싹 광산 — 재료는 공방 재료처럼 기준 대비 증감, 별·최고 기록은 큰 값, 장신구는 uid 기준.
     입장권(tickets)은 서버 장부가 정본이라 서버 값을 그대로 둔다. */
  function mergeMineDelta(prev, srv, base){
    var l = objOnly(prev), s = objOnly(srv), b = objOnly(base);
    if (!Object.keys(l).length) return { mine: s, changed: false };
    var out = cloneJ(s);
    function empty(v){ return v == null || v === '' || (Array.isArray(v) && !v.length); }
    function touched(k){ return !(empty(l[k]) && empty(b[k])) && canon(l[k]) !== canon(b[k]); }
    function amounts(o){ return { ore: intN(o.ore), rainbow: intN(o.rainbow), relic: intN(o.relic), stageXp: intN(o.stageXp) }; }
    Object.assign(out, addDeltaMap(amounts(s), amounts(l), amounts(b)).map);
    ['best','bestRunRainbow'].forEach(function(k){ out[k] = Math.max(intN(s[k]), intN(l[k])); });
    out.stages = cloneJ(objOnly(s.stages));
    Object.keys(objOnly(l.stages)).forEach(function(id){
      var a = objOnly(out.stages[id]), c = objOnly(l.stages[id]);
      out.stages[id] = { stars: Math.max(intN(a.stars), intN(c.stars)), best: Math.max(intN(a.best), intN(c.best)) };
    });
    out.stageClaims = Object.assign({}, objOnly(s.stageClaims));
    Object.keys(objOnly(l.stageClaims)).forEach(function(id){ out.stageClaims[id] = Math.max(intN(out.stageClaims[id]), intN(l.stageClaims[id])); });
    out.first25 = !!(s.first25 || l.first25);
    ['party','stageLast','lastRun'].forEach(function(k){ if (touched(k)) out[k] = cloneJ(l[k]); });
    var gear = mergeMineItems(l, s, b);
    out.items = gear.items;
    out.next = gear.next;
    /* 장신구 세트 — 이 기기에서 바꾼 칸만. 번호가 바뀐 장신구는 새 번호로 적는다 */
    function slot(m, i){ return (Array.isArray(m.sets) && m.sets[i]) || null; }
    out.sets = [0, 1, 2].map(function(i){
      if (canon(slot(l, i)) === canon(slot(b, i))) return slot(s, i);
      var set = cloneJ(slot(l, i));
      if (set && Array.isArray(set.gear)) set.gear = set.gear.map(function(g){ return [gear.moved[g[0]] || g[0], g[1]]; });
      return set;
    });
    return { mine: out, changed: canon(out) !== canon(s) };
  }
  function mergeMineItems(l, s, b){
    function list(m){ return Array.isArray(m.items) ? m.items.filter(function(x){ return x && Number.isSafeInteger(x.uid); }) : []; }
    function byUid(a){ var o = {}; a.forEach(function(x){ o[x.uid] = x; }); return o; }
    var li = list(l), si = list(s), L = byUid(li), S = byUid(si), B = byUid(list(b)), worn = {}, moved = {}, items = [];
    var next = si.concat(li).reduce(function(n, x){ return Math.max(n, x.uid + 1); }, Math.max(1, intN(s.next), intN(l.next)));
    si.forEach(function(x){
      var a = L[x.uid], o = B[x.uid], it = cloneJ(x);
      if (o && !a) return;                                 /* 이 기기에서 분해 — 돌려받은 재료는 증감에 들어 있다 */
      if (o && a) {
        it.lv = Math.min(5, intN(x.lv) + Math.max(0, intN(a.lv) - intN(o.lv)));
        if ((a.owner || null) !== (o.owner || null)) { it.owner = a.owner || null; if (it.owner) worn[it.owner] = it; }
      }
      items.push(it);
    });
    li.forEach(function(a){
      if (B[a.uid]) return;                                /* 위에서 합쳤거나 다른 기기에서 분해했다 */
      var it = cloneJ(a);
      if (S[a.uid]) it.uid = moved[a.uid] = next++;        /* 두 기기가 같은 번호로 하나씩 만들었다 */
      if (it.owner) worn[it.owner] = it;
      items.push(it);
    });
    /* 인형 하나에 장신구 하나 — 겹치면 이 기기에서 끼운 것을 남긴다 */
    items.forEach(function(it){
      if (!it.owner) return;
      if (!worn[it.owner]) worn[it.owner] = it;
      else if (worn[it.owner] !== it) it.owner = null;
    });
    return { items: items, next: next, moved: moved };
  }
  function mergeLocalDelta(prev, srv, base, srvCoins, srvTickets, forceCoins){
    if (!prev || !srv || !base) return false;
    var changed = false, r;
    /* 코인·티켓 — 기준 대비 이 기기의 증감(알바·수확 수입 / 구매·소비)을 반영.
       🛡 강제 코인 리셋(forceCoins) 중에는 기준점이 리셋 전이라 증감이 부풀려져 있으므로
       코인 덧셈을 건너뛰고 서버 코인 값만 그대로 쓴다. */
    if (forceCoins) {
      srv.coins = srvCoins;
    } else {
      var dCoins = intN(prev.coins) - intN(base.coins);
      if (dCoins) { var nc = Math.max(0, srvCoins + dCoins); if (nc !== intN(srv.coins)) { srv.coins = nc; changed = true; } }
      else if (intN(srv.coins) !== srvCoins) { srv.coins = srvCoins; }
    }
    var dTickets = intN(prev.tickets) - intN(base.tickets);
    if (dTickets) { var nt = Math.max(0, srvTickets + dTickets); if (nt !== intN(srv.tickets)) { srv.tickets = nt; changed = true; } }
    else if (intN(srv.tickets) !== srvTickets) { srv.tickets = srvTickets; }
    /* 도감·수집·우편 칭호 — 합집합 */
    ['found','collectionCompleted','collectionClaims','mailTitles'].forEach(function(f){
      r = unionTruthy(srv[f], prev[f]); srv[f] = r.map; changed = changed || r.changed;
    });
    /* 인형 보유량 — 기준 대비 증감 (뽑기 +, 도감 교환 -) */
    r = addDeltaMap(srv.got, prev.got, base.got); srv.got = r.map; changed = changed || r.changed;
    /* 인형 각성 */
    r = addDeltaMap(srv.awakening, prev.awakening, base.awakening); srv.awakening = r.map; changed = changed || r.changed;
    /* 누적 통계 */
    DELTA_STATS.forEach(function(k){
      var d = intN(prev[k]) - intN(base[k]);
      if (!d) return;
      var cur = intN(srv[k]);
      var nv = Math.max(0, cur + d);
      if (nv !== cur || typeof srv[k] !== 'number') { srv[k] = nv; changed = true; }
    });
    /* 파코의 공방 — 도안·재료 증감, 제작 기록 합집합 */
    var lw = objOnly(prev.workshop), bw = objOnly(base.workshop), sw = objOnly(srv.workshop);
    if (Object.keys(lw).length) {
      var wsOut = Object.assign({}, sw);
      r = addDeltaMap(sw.plans, lw.plans, bw.plans); wsOut.plans = r.map; changed = changed || r.changed;
      r = addDeltaMap(sw.stock, lw.stock, bw.stock); wsOut.stock = r.map; changed = changed || r.changed;
      r = unionTruthy(sw.crafted, lw.crafted); wsOut.crafted = r.map; changed = changed || r.changed;
      wsOut.revision = Math.max(intN(sw.revision), intN(lw.revision));
      wsOut.gift = Math.max(intN(sw.gift, -1), intN(lw.gift, -1));
      /* 구매 한도(materialPurchases·recommendPurchases)는 서버 기록이 정본 */
      srv.workshop = wsOut;
    }
    if (srv.mine || prev.mine) {
      r = mergeMineDelta(prev.mine, srv.mine, base.mine);
      srv.mine = r.mine; changed = changed || r.changed;
    }
    /* 마법의 정원 */
    if (srv.garden || prev.garden) {
      var gd = mergeGardenDelta(prev.garden, srv.garden, base.garden);
      srv.garden = gd.garden; changed = changed || gd.changed;
    }
    /* 히든 칭호 — 합집합 */
    var ht = mergeHiddenTitles(prev.hiddenTitles, srv.hiddenTitles);
    if (JSON.stringify(ht) !== JSON.stringify(srv.hiddenTitles)) { srv.hiddenTitles = ht; changed = true; }
    return changed;
  }
  /* 계정 상태를 이 기기에 적용한다.
     지갑(코인·티켓)은 **서버 값이 정본**이다. 기기 캐시가 더 크다고 그 값을 되살리면,
     다른 기기에서 코인을 쓴 결과가 이 기기의 옛 코인으로 덮어써지기 때문이다.
     applied    : 적용했는지
     walletUp   : 첫 연동(mergeLocal)에서 이 기기 지갑이 더 커 계정보다 올라간 경우 (바로 서버에 올릴 때)
     localGains : rebase 로 이 기기의 새 진행(도안·인형 등)을 서버 상태에 얹은 경우 (바로 서버에 올릴 때)
     opts.foreignOwner : 이 기기 세이브가 **다른 계정** 것이다 → 지갑 병합·끌어올리기를 전부 건너뛰고
                         계정 값만 쓴다. (남은 이전 계정의 코인·티켓이 새 계정을 덮어쓰는 사고 차단)
     opts.mergeLocal   : 계정에 아직 기록이 없는 첫 연동에서만 — 기기 진행도와 겹쳐 올린다
     opts.rebase       : {game, myroom} 기준점 — 이 기기에서 바뀐 것만 골라 서버 상태에 얹는다
     coinReset  : 🛡 서버 state._coinResetEpoch 가 이 기기의 epoch 보다 커서, 코인·최고 코인을 서버 값으로
                  강제로 덮어썼는지 (기준점 델타 코인 합산·Math.max(prev.peakCoins, …) 를 건너뛴다) */
  function applyCloudState(state, cloud, opts){
    opts = opts || {};
    var applied = false, walletUp = false, localGains = false, coinReset = false;
    var trustLocal = !opts.foreignOwner;
    if (!state || typeof state !== 'object') return { applied:false, walletUp:false, localGains:false, coinReset:false };
    if (state.game && typeof state.game === 'object' && Object.keys(state.game).length) {
      var prev = trustLocal ? (Store.get('profile',null) || {}) : {};
      var guest = prev.wishGuest;
      var game = Object.assign({},state.game,{wishGuest:guest || null});
      /* 🛡 서버 강제 코인 리셋 — 서버 epoch 가 이 기기보다 크면 이 기기의 옛 코인·최고 코인을 버린다 */
      var srvEpoch = stateEpoch(state);
      var localEpoch = (opts.localEpoch === undefined) ? getLocalEpoch(me) : epochNum(opts.localEpoch);
      coinReset = srvEpoch > localEpoch;
      /* 우편 보상 누계·메일 칭호·특수 재화는 서버가 확정한 값이다 —
         서버 상태에 없을 때만 이 기기 사본으로 메꾸고, 0/빈 값으로 덮지 않는다.
         (배열로 오염된 값은 버리고 객체만 받는다 — mailTitles 참고) */
      if (!game.mailbox && prev.mailbox) game.mailbox = prev.mailbox;
      if ((!game.mailTitles || Array.isArray(game.mailTitles)) && prev.mailTitles) game.mailTitles = prev.mailTitles;
      if (!game.mailTitles || typeof game.mailTitles !== 'object' || Array.isArray(game.mailTitles)) game.mailTitles = {};
      if (!game.vouchers && prev.vouchers) game.vouchers = prev.vouchers;
      /* 접시 분류 스와이프(DishSwipe1) 진행도 — save_player 화이트리스트에 없는 기기 전용 키라
         서버 상태에 없으면 이 기기에 남아 있는 값을 그대로 메워 둔다(클라우드 동기화가 지우지 않게). */
      if (trustLocal && prev) {
        ['dishDay','dishPlays','dishBest','dishShifts'].forEach(function(k){
          if (game[k] === undefined && prev[k] !== undefined) game[k] = prev[k];
        });
      }
      var cloudCoins = Math.max(walletNum(state.game.coins), walletNum(cloud && cloud.coins));
      var cloudTickets = Math.max(walletNum(state.game.tickets), walletNum(cloud && cloud.tickets));
      var srvPeak = walletNum(state.game.peakCoins);
      if (!coinReset && opts.mergeLocal && trustLocal && !pristineGuestSave(prev)) {
        game.coins = Math.max(walletNum(prev.coins), cloudCoins);
        game.tickets = Math.max(walletNum(prev.tickets), cloudTickets);
        walletUp = game.coins > cloudCoins || game.tickets > cloudTickets;
      } else {
        game.coins = cloudCoins;
        game.tickets = cloudTickets;
      }
      if (opts.rebase && trustLocal) {
        if (mergeLocalDelta(prev, game, opts.rebase.game || {}, cloudCoins, cloudTickets, coinReset)) localGains = true;
      }
      if (trustLocal) {
        game.hiddenTitles = mergeHiddenTitles(prev.hiddenTitles, game.hiddenTitles);
        keepMonotonic(game, prev);
      }
      if (coinReset) {
        /* 🛡 강제 코인 리셋 — 기준점 델타·keepMonotonic 의 옛 peakCoins 를 모두 이기고 서버 값으로 덮어쓴다.
           그리고 이 기기가 이제 서버 epoch 를 반영했다고 기록한다(다음 저장부터는 정상 합산). */
        game.coins = cloudCoins;
        game.peakCoins = Math.max(srvPeak, cloudCoins);
        setLocalEpoch(me, srvEpoch);
      } else {
        game.peakCoins = Math.max(walletNum(game.peakCoins), walletNum(game.coins));
      }
      if(me && game.wishFountain) game.wishOwner=me.id;
      origSet('profile', game); applied = true;
    }
    if (state.myroom && typeof state.myroom === 'object' && Object.keys(state.myroom).length) {
      var roomOut = state.myroom;
      /* ✨ 가구 효과 슬롯 — 계정 세이브가 아직 이 필드를 모르는 옛 저장이면, 이 기기의
         장착을 지우지 않고 실어 둔다(바로 다음 저장에서 계정에 올라간다). */
      if (!Array.isArray(roomOut.effectSlots)) {
        var localRoom = Store.get('myroom', null);
        if (localRoom && Array.isArray(localRoom.effectSlots)) {
          roomOut = Object.assign({}, roomOut, { effectSlots: localRoom.effectSlots,
            unlockedEffectSlots: localRoom.unlockedEffectSlots || 3 });
        }
      }
      if (opts.rebase && trustLocal) {
        var mr = mergeMyroomDelta(Store.get('myroom', null), roomOut, opts.rebase.myroom || {});
        roomOut = mr.room;
        if (mr.changed) localGains = true;
      }
      origSet('myroom', roomOut); applied = true;
    }
    if (applied) reseedModules();
    return { applied: applied, walletUp: walletUp, localGains: localGains, coinReset: coinReset };
  }

  /* ---------- 서버 최신 상태로 다시 맞추기 ----------
     앱을 새로 열거나 탭·앱으로 돌아오면 서버가 확정한 상태를 받아 이 기기를 맞춘다.
     · 먼저 get_player 로 서버 save_seq 를 확인한다.
     · 이 기기에 아직 못 올린 변경(pendingSave·dirty)이나 기준점 대비 바뀜이 있으면
       서버 최신 상태에 3-way 델타로 합치고, 합칠 것이 있으면 새 save_seq 위에서 다시 올린다.
     · 다른 기기가 저장하지 않았으면(seq 같음) 이 기기 변경이 그대로 올라간다. */
  var refreshInFlight = null;
  var lastRefreshAt = 0;
  var REFRESH_MIN_GAP = 5000;       /* 탭을 오갈 때마다 서버를 부르지 않게 */
  var bootFallback = null;
  /* 뽑기 판이 돌아가는 중인지 — 이때는 판을 다시 읽지 않는다 */
  function pullingNow(){
    try {
      var g = window.ClawTown && window.ClawTown.game;
      var phase = g && g.phase;
      return !!(phase && phase !== 'idle');
    } catch (e) { return false; }
  }
  function refreshFromServer(opts){
    opts = opts || {};
    if (deletePending || !me || !me.id || !me.token) return Promise.resolve(null);
    if (!sb) { markSynced(); return Promise.resolve(null); }
    if (refreshInFlight) return refreshInFlight;
    var account = me;
    var needPush = false;
    refreshInFlight = rpc('get_player', { p_player_id: account.id, p_secret: account.token }).then(function(r){
      if (deletePending || me !== account) return null;
      if (!r || r.ok === false) { markSynced(); return null; }  /* 서버에 못 물었으면 이 기기 세이브로 계속 */
      var player = r.player || {};
      var state = (player.state && typeof player.state === 'object') ? player.state : {};
      var serverSeq = (typeof player.save_seq === 'number') ? Math.floor(player.save_seq) : 0;
      var localSeq = baseSeqOf(account);
      var base = loadSyncBase(account);
      var hadPending = pendingSave;
      var hadChanges = pendingSave || isDirty(account);
      /* 기준점이 없는 첫 동기화인데 다른 기기가 저장하지 않았으면(seq 같음) 이 기기 상태를 그대로 올려도 안전 */
      if (!base && hadChanges && serverSeq === localSeq) {
        markSynced();
        return pushSave().then(function(pushed){
          if (me === account) { lastRefreshAt = Date.now(); emit(); ensureDailyMail(); }
          return pushed || r;
        });
      }
      var attempt = loadAttempt(account);
      var serverFp = stateFingerprint(state);
      var alreadyApplied = !!(attempt && attempt.fp && attempt.fp === serverFp &&
        typeof attempt.seq === 'number' && serverSeq > attempt.seq);
      var res = applyCloudState(state, cloudWallet(player, state), {
        rebase: (!alreadyApplied && base) ? { game: base.game || {}, myroom: base.myroom || {} } : null
      });
      if (alreadyApplied) { res = { applied: res.applied, walletUp: res.walletUp, localGains: false }; clearAttempt(account); }
      me.save_seq = serverSeq;
      if (typeof r.coupons_used === 'number') me.coupons_used = r.coupons_used;
      if (player.nickname) me.nickname = player.nickname;
      if ('title_id' in player) me.title_id = player.title_id || null;
      if ('title_badge' in player) me.title_badge = player.title_badge || null;
      saveAcc();
      saveSyncBase(account, state, serverSeq);
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      markSynced();
      lastRefreshAt = Date.now();
      if (res.localGains) {
        pendingSave = true; setDirty(true); needPush = true;
      } else {
        pendingSave = false; setDirty(false);
      }
      emit();
      ensureDailyMail();
      return r;
    }).catch(function(){ markSynced(); return null; }).then(function(out){
      refreshInFlight = null;
      if (needPush && me === account) { pushSave(); }
      return out;
    });
    return refreshInFlight;
  }
  /* 다시 방문한 기기 — 저장을 풀기 전에 서버 상태를 한 번 받아 맞춘다.
     서버 응답이 늦어도 놀이가 멈추지 않게, 4초 뒤에는 이 기기 세이브로 저장을 허용한다. */
  function bootSync(){
    if (!me || bootFallback) return;
    bootFallback = setTimeout(function(){
      bootFallback = null;
      if (!saveAllowed()) markSynced();
    }, 4000);
    refreshFromServer({ boot:true }).then(function(){
      if (bootFallback) { clearTimeout(bootFallback); bootFallback = null; }
      if (!saveAllowed()) markSynced();
    });
  }

  /* 링크 후보는 탭에만, 서버가 확인한 추천인은 계정별로 보관한다. */
  var referralKey = 'clawTownReferralCandidate';
  var query = new URLSearchParams(location.search);
  var referralCandidate = (query.get('ref') || '').trim() || (query.get('room') || '').trim();
  try {
    if (referralCandidate) sessionStorage.setItem(referralKey, referralCandidate);
    else referralCandidate = sessionStorage.getItem(referralKey) || '';
  } catch (e) {}
  var referralPending = null;

  function restoreReferrer(account, player){
    var key = 'referrer:' + account.id;
    if ('referrer_nickname' in player) Store.set(key, player.referrer_nickname || '');
    account.referrer_nickname = Store.get(key, account.referrer_nickname || '');
  }

  async function claimReferral(nickname){
    var account = me;
    if (!nickname || !account || account.referrer_nickname || referralPending === account) return;
    referralPending = account;
    try {
      var result = await rpc('claim_referral', {
        p_session_token: account.token, p_referrer_nickname: nickname
      });
      if (me !== account) return;
      if (result.ok === true || result.referrer_nickname) {
        restoreReferrer(account, {referrer_nickname:result.referrer_nickname || nickname});
        saveAcc();
      }
      if (result.ok === true) {
        referralCandidate = '';
        try { sessionStorage.removeItem(referralKey); } catch (e) {}
        toast('🎁 추천인 선물 도착! 우편함을 확인해 보세요.');
        if (window.ClawMail) window.ClawMail.refresh();
      } else {
        toast(result.message || result.error || '추천인을 등록하지 못했어요. 내 정보에서 다시 시도해 주세요.');
      }
    } finally {
      if (referralPending === account) referralPending = null;
      if (me === account && body && body.querySelector('#referralGift')) {
        if (account.referrer_nickname) renderProfile('info');
        else body.querySelector('#referralClaim button').disabled = false;
      }
    }
  }

  function referralCard(){
    return '<section id="referralGift" class="referral-gift">' +
      '<h3>🎁 추천인 선물</h3><p>친구가 내 닉네임으로 가입하면 둘 다 우편함으로 보너스 선물을 받아요!</p>' +
      '<p>추천인과 친구 모두 200코인 + 가구 교환권 1개</p>' +
      '<button type="button" class="cloud-ghost" id="copyReferral">추천 초대 링크 복사</button>' +
      (me.referrer_nickname ? '<p>추천인: ' + esc(me.referrer_nickname) + ' (선물 지급 완료)</p>' :
        '<form class="cloud-form" id="referralClaim"><label>추천인 닉네임 입력<input name="referrer" required maxlength="10" autocomplete="off" value="' +
        esc(referralCandidate) + '"></label><button class="cloud-submit" type="submit"' +
        (referralPending === me ? ' disabled' : '') + '>추천인 등록</button></form>') + '</section>';
  }

  async function copyReferral(){
    var url = 'https://haetsalgalpi.github.io/claw-town/?ref=' + encodeURIComponent(me.nickname);
    try {
      await navigator.clipboard.writeText(url);
      toast('추천 초대 링크를 복사했어요!');
    } catch (e) { window.prompt('추천 초대 링크를 복사해 주세요.', url); }
  }

  /* ---------- 계정 ---------- */
  var PRIVACY_VERSION = 'claw-privacy-v1';

  function signup(nick, pw, rc, consent){
    if (consent !== PRIVACY_VERSION) return Promise.resolve({ok:false, error:'개인정보 수집·이용에 동의해 주세요'});
    markUnsynced();          /* 가입 응답 전까지는 자동 저장 금지 */
    var st = snapshot();
    st.game.residentTour = window.ResidentTour.create();
    st.myroom.welcome = true;
    var coins = (st.game && typeof st.game.coins === 'number') ? st.game.coins : 20;
    var tickets = (st.game && typeof st.game.tickets === 'number') ? st.game.tickets : 0;
    return rpc('signup_player_with_privacy', {
      p_nickname: nick, p_password: pw, p_recovery_code: rc,
      p_coins: coins, p_tickets: tickets, p_state: st, p_privacy_version: consent,
      p_user_agent: navigator.userAgent
    }).then(function(r){
      if (!r.ok) return r;
      me = {
        id: r.player_id, token: r.session_token,
        nickname: r.player.nickname, title_id: r.player.title_id,
        title_badge: r.player.title_badge, coupons_used: r.coupons_used || 0,
        save_seq: (typeof r.player.save_seq === 'number') ? Math.floor(r.player.save_seq) : 0
      };
      restoreReferrer(me, r.player);
      saveAcc();
      markSynced();          /* 이 기기 상태를 그대로 올려 만든 계정이다 */
      setLocalOwner(me.id);  /* 이 기기 세이브는 이제 이 계정 것이다 */
      saveSyncBase(me, r.player.state || st, me.save_seq);
      setDirty(false);
      /* P0 이후 서버 가입 상태는 {} — 이 기기의 게임 기록을 먼저 올리고(save_player) 그 뒤에 알린다.
         레벨 소급 claim_retroactive_xp 가 서버의 found 를 보도록 saveIdle() 게이트와 함께 동작한다. */
      var signupPush = pushSave();
      window.ResidentTour.start(st.game.residentTour);
      return signupPush.then(function(){
        emit();
        return { ok:true, player: r.player };
      });
    });
  }

  function login(nick, pw){
    var prev = me;
    var ownerBefore = localOwner();   /* 새 계정으로 바꾸기 전, 이 기기 세이브의 주인 */
    markUnsynced();          /* 복원 전에는 자동 저장 금지 + 대기 중이던 저장 취소 */
    return rpc('login_player', {
      p_nickname: nick, p_password: pw, p_user_agent: navigator.userAgent
    }).then(function(r){
      if (!r.ok) {
        if (me === prev && me) markSynced();
        return r;
      }
      me = {
        id: r.player_id, token: r.session_token,
        nickname: r.player.nickname, title_id: r.player.title_id,
        title_badge: r.player.title_badge, coupons_used: r.coupons_used || 0,
        save_seq: (typeof r.player.save_seq === 'number') ? Math.floor(r.player.save_seq) : 0
      };
      restoreReferrer(me, r.player);
      saveAcc();
      lastRefreshAt = Date.now();   /* 방금 서버 상태를 받았다 — 복귀 직후 또 부르지 않는다 */
      /* 이 기기 세이브가 **다른 계정**의 것인가 — 로그아웃을 거치지 않은 예외 경로까지 막는다.
         그렇다면 이 기기의 코인·티켓·도감·마이룸·기계 판을 전부 버리고 계정 값만 불러온다. */
      var foreign = !!(ownerBefore && ownerBefore !== me.id);
      /* 이 기기가 한 번도 계정에 묶인 적 없는 '게스트 기기'인가 — 이때만 기기 진행도의 지갑을
         계정과 겹쳐 올리는 첫 연동 예외를 준다. 같은 계정의 옛 캐시(ownerBefore === me.id)는
         예외가 아니다: 서버 지갑이 정본이다. */
      var firstLink = !ownerBefore;
      if (foreign) resetDeviceSave();
      setLocalOwner(me.id);
      var state = (r.player && r.player.state) || {};
      /* 마을 안내서를 이미 본 계정인가 — 서버 state 의 top-level 표식으로 복원한다.
         계정 id 별 로컬 키(townGuide:<id>)에 적어 두므로 기기·세션과 무관하게 유지된다. */
      if (state.game?.residentTour && !state.game.residentTour.done && state.onboarding_completed !== true) {
        var deviceProfile = !foreign && ownerBefore === me.id && Store.get('profile', {});
        var savedTour = deviceProfile?.residentTour;
        // Keep the newest checkpoint only within this account and signup.
        if (savedTour && savedTour.run === state.game.residentTour.run &&
            savedTour.revision > state.game.residentTour.revision) {
          state.game.residentTour = savedTour;
          var first = savedTour.first;
          if (first && deviceProfile.got?.[first] && !state.game.got?.[first]) {
            state.game.got = Object.assign({},state.game.got,{[first]:deviceProfile.got[first]});
            state.game.found = Object.assign({},state.game.found,{[first]:true});
          }
          var deviceRoom = Store.get('myroom', null);
          if (deviceRoom) {
            state.myroom = mergeCloudRoom(deviceRoom, state.myroom);
            if (first && deviceRoom.partner === first) state.myroom.partner = first;
            if (deviceRoom.layout?.wall_left === 'citizen_certificate') {
              state.myroom.layout = Object.assign({},state.myroom.layout,{wall_left:'citizen_certificate'});
            }
          }
        }
      }
      if (state.onboarding_completed === true) Store.set('townGuide:' + me.id, true);
      var localGame = foreign ? {} : (Store.get('profile', null) || {});
      var cloudDolls = countDolls(state.game);
      var localDolls = countDolls(localGame);
      var wallet = cloudWallet(r.player, state);   /* 계정이 가진 코인·티켓 */
      /* 계정에 아무 기록도 없는데(도감 0 · 꾸민 방 없음) 이 기기에 기록이 있으면,
         이 기기 기록을 계정에 올린다. 계정에 꾸며 둔 방이 있으면 그 방을 먼저 복원한다.
         (도감이 0이어도 방을 꾸민 계정이면 이 기기의 빈 방으로 덮어쓰지 않는다)
         올리기 전에 지갑을 계정 값과 견줘 더 큰 쪽으로 맞춘다 — 기기의 20코인이 계정의 500코인을 덮지 않게 */
      if (!state.game?.workshop && !state.game?.residentTour && cloudDolls === 0 && !roomHasContent(state.myroom) && localDolls > 0) {
        if (liftLocalWallet(wallet)) reseedModules();
        markSynced();
        saveSyncBase(me, state, me.save_seq);
        return pushSave().then(function(){
          emit();
          ensureDailyMail();
          return { ok:true, pushed:true };
        });
      }
      /* 도감은 0이지만 방을 꾸며 둔 계정 — 계정의 방은 그대로 두고 이 기기의 진행도만 올린다.
         이 기기의 게임 기록(와 함께 지갑도 더 큰 쪽)이 올라간다 */
      if (!state.game?.workshop && !state.game?.residentTour && cloudDolls === 0 && roomHasContent(state.myroom) && localDolls > 0) {
        origSet('myroom', mergeCloudRoom(Store.get('myroom', null), state.myroom));
        liftLocalWallet(wallet);
        reseedModules();
        markSynced();
        saveSyncBase(me, state, me.save_seq);
        ensureDailyMail();
        return pushSave().then(function(){ emit(); return { ok:true, pushed:true, keptRoom:true }; });
      }
      var res = applyCloudState(state, wallet, { foreignOwner: foreign, mergeLocal: firstLink });
      markSynced();          /* 복원 완료 — 이제부터 이 기기의 저장은 정상 반영 */
      saveSyncBase(me, state, me.save_seq);
      setDirty(false);
      emit();
      ensureDailyMail();
      /* 기기 쪽 코인·티켓이 계정보다 많아 합쳐 올렸다면 서버에도 바로 반영한다 */
      if (res.walletUp) pushSave();
      return { ok:true, restored:res.applied }; 
    });
  }

  function resetPassword(nick, rc, newPw){
    return rpc('reset_password', { p_nickname:nick, p_recovery_code:rc, p_new_password:newPw });
  }

  function clearLocalAccount(id){
    markUnsynced();
    me = null;
    Store.del(ACC_KEY);
    resetDeviceSave(id);
    emit();
  }

  function logout(){
    var id = me && me.id, tok = me && me.token;
    clearLocalAccount(id);
    if (id && tok) rpc('logout_player', { p_player_id:id, p_secret:tok });
  }

  function setTitle(id){
    if (!me) return Promise.resolve({ ok:false, error:'로그인이 필요해요' });
    var account = me;
    var title = titleById(id);
    // 진행도가 기기 세이브에 담기는 칭호는 장착 전에 한 번 저장한다.
    var ready = title && (title.machineGroup || title.category === 'hidden' || title.category === 'garden' || title.themeId ||
      ((title.category === 'activity' || title.category === 'myroom') && title.icon))
      ? pushSave() : Promise.resolve({ ok:true });
    return ready.then(function(saved){
      if (!saved || !saved.ok) return saved || { ok:false, error:'진행도를 저장하지 못했어요' };
      if (me !== account) return { ok:false, error:'계정이 바뀌었어요. 다시 시도해 주세요' };
      return rpc('set_player_title', { p_player_id: account.id, p_secret: account.token, p_title_id: id || '' });
    }).then(function(r){
      if (me !== account) return { ok:false, error:'계정이 바뀌었어요' };
      if (!r.ok) return r;
      me.title_id = r.title_id;
      me.title_badge = r.title_badge;
      saveAcc(); emit();
      return r;
    });
  }

  function redeem(code){
    if (!me) return Promise.resolve({ ok:false, error:'로그인이 필요해요' });
    return rpc('redeem_coupon', { p_player_id: me.id, p_secret: me.token, p_code: code }).then(function(r){
      if (!r.ok) return r;
      me.coupons_used = r.coupons_used || 0;
      saveAcc();
      var g = window.ClawTown && window.ClawTown.game;
      if (g && g.addCurrency) g.addCurrency(r.coins || 0, r.tickets || 0, 'coupon');
      applyGrant({ save_seq: r.save_seq }, { coins: r.coins, tickets: r.tickets });
      emit();
      return r;
    });
  }

  function changeNickname(pw, nick){
    return rpc('change_nickname', { p_player_id: me.id, p_secret: me.token, p_password: pw, p_nickname: nick })
      .then(function(r){
        if (!r.ok) return r;
        me.nickname = r.player.nickname; saveAcc(); emit();
        return r;
      });
  }
  function changePassword(oldPw, newPw){
    return rpc('change_password', { p_player_id: me.id, p_secret: me.token, p_old_password: oldPw, p_new_password: newPw });
  }

  function postPull(dollName, stars){
    if (!me || !stars || stars < 3) return;
    rpc('post_live_event', {
      p_player_id: me.id, p_secret: me.token,
      p_event_type: 'pull', p_doll_name: dollName, p_stars: stars
    });
  }

  /* ---------- 칭호 해금 판정 ---------- */
  /* 마이룸 집계 — 기본 자취방(starter_*) 가구는 구매 수량·테마 완성에서 제외.
     wish_* 는 보상 가구지만 실제로 방에 놓는 가구이므로 구매 수량에 포함한다(기존 myroom 판정과 동일).
     낮·밤 이미지는 한 아이템(it.img + it.night)이므로 따로 세지 않는다. */
  function myroomStats(){
    var mr = {};
    try { mr = Store.get('myroom', null) || {}; } catch (e) { mr = {}; }
    var owned = mr.owned || {}, plush = mr.plush || {};
    var items = (window.MyRoomData && window.MyRoomData.ROOM_ITEMS) || [];
    var themeList = (window.MyRoomData && window.MyRoomData.ROOM_THEMES) || [];
    var byId = {}, themes = {}, k;
    items.forEach(function(it){ byId[it.id] = it; });
    /* 테마 완성은 인테리어 컬렉션만 센다.
       · 기본 자취방(starter_room) 제외
       · 소원의 우물 보상 가구(wish_fountain)는 테마가 아니라 가구 보상이므로 제외
       · 아직 아이템이 없는 '새로운 방'(soon) 제외 */
    var themeIds = {};
    themeList.forEach(function(th){
      if (!th.id || th.id === 'starter_room' || th.soon) return;
      themes[th.id] = { own:0, total:0 };
      themeIds[th.id] = true;
    });
    var furniture = 0;
    for (k in owned) {
      var it = byId[k];
      /* 기본 자취방·우편함 한정 특별 가구(mailOnly)는 구매 수량으로 세지 않는다
         — 우편 선물로 칭호 진행도가 움직이지 않게.
         13번째 방 효과(kind:'fx')도 세지 않는다 — 인테리어 테마 12종 기준 유지 */
      if (owned[k] && it && it.theme !== 'starter_room' && !it.mailOnly && it.kind !== 'fx') furniture++;
    }
    /* 실제 진열된 인형 — 대형 진열장 + 특별 진열대 */
    var placed = 0;
    ['main_display', 'special_display'].forEach(function(slot){
      (plush[slot] || []).forEach(function(d){ if (d) placed++; });
    });
    items.forEach(function(it){
      if (!it.theme || !themeIds[it.theme]) return;
      if (it.kind === 'fx') return;          /* 방 효과는 테마 12종 완성도에서 제외 */
      themes[it.theme].total++;
      if (owned[it.id]) themes[it.theme].own++;
    });
    var themeDone = 0;
    for (k in themes) if (themes[k].total && themes[k].own >= themes[k].total) themeDone++;
    return { furniture: furniture, placed: placed, themes: themes, themeDone: themeDone };
  }
  function furnitureCount(){ return myroomStats().furniture; }
  function ctx(){
    var g = (window.ClawTown && window.ClawTown.game) || null;
    var prof = Store.get('profile', null) || {};
    var mr = myroomStats();
    var dolls = (g && g.dolls) || [];
    var machines = (g && g.machines) || [];
    var got = prof.got || {}, found = prof.found || {};
    var xmasIds = {};
    machines.forEach(function(m){
      if (m.id === 's1') (m.dolls || []).forEach(function(id){ xmasIds[id] = true; });
    });
    /* 도감 최초 획득 기록(found) 기준 — 중복 개수는 세지 않는다 */
    var kinds = 0, secret = 0, xmas = 0;
    dolls.forEach(function(d){
      /* ★4 기념 인형(우편 전용)은 도감 수·수집 칭호 진행에서 뺀다 — 기존 172종 조건 유지 */
      if (d.commemorative) return;
      var own = !!found[d.id] || (got[d.id] || 0) > 0;
      if (!own) return;
      kinds++;
      if (d.grade === 'secret') secret++;
      if (xmasIds[d.id]) xmas++;
    });
    return {
      dollKinds: kinds, secretKinds: secret, secretOwned: secret, xmasOwned: xmas,
      potatoTotal: prof.potatoTotal || 0, tries: prof.tries || 0,
      coinsEarned: prof.coinsEarned || 0, coinsSpent: prof.coinsSpent || 0,
      peakCoins: Math.max(prof.peakCoins || 0, prof.coins || 0),
      /* 알바 완료 횟수 — 감자·접시(shiftsCompleted) + 샌드위치(sandwichShifts) 합산.
         서버 settle_parttime_xp 기준선과 같은 합산이며, 샌드위치 완주도 성실한 마을 주민(50회)에 포함된다. */
      shiftsCompleted: (prof.shiftsCompleted || 0) + (prof.sandwichShifts || 0), dollsSold: prof.dollsSold || 0,
      furniture: mr.furniture,
      displayPlaced: mr.placed,
      themeDone: mr.themeDone,
      myroomThemes: mr.themes,
      gardenDex: (function(){
        var gd = prof.garden;
        if (!gd || typeof gd !== 'object' || !gd.dex || typeof gd.dex !== 'object') return 0;
        return Object.keys(gd.dex).length;
      })(),
      /* ⛏️ 광산 최고 깊이 — mine.best (탐험 최고 기록 m) */
      mineBest: (function(){
        var m = prof.mine;
        if (!m || typeof m !== 'object') return 0;
        var b = Number(m.best);
        return (isFinite(b) && b > 0) ? Math.floor(b) : 0;
      })(),
      couponsUsed: (me && me.coupons_used) || 0
    };
  }
  /* 칭호별 진행도 — 미획득 칭호에도 그대로 보여 준다 */
  /* 🌸 꽃의 마법사 — 지금 보유량이 아니라 **최초 수집 이력**(garden.dex)으로 판정한다.
     꽃을 쓰거나 팔아도 도감 기록은 남고, 한 번 조건을 채우면 garden.titleEarned 에
     영구 소장으로 적혀서 나중에 새 꽃이 추가돼도 칭호를 회수하지 않는다. */
  var GARDEN_TITLE_ID = 'flower_magician';
  function gardenTitleInfo(t){
    var D = window.GardenData || null;
    var total = (D && D.PLANTS && D.PLANTS.length) || (t && t.goal) || 24;
    var prof = null;
    try { prof = (window.ClawTown && window.ClawTown.game && window.ClawTown.game.state) || Store.get('profile', null) || {}; }
    catch (e) { prof = {}; }
    var gd = (prof && prof.garden) || {};
    var dex = (gd.dex && typeof gd.dex === 'object' && !Array.isArray(gd.dex)) ? gd.dex : {};
    /* 데이터에 없는(지워진) 식물 id 는 세지 않는다 — garden.js 의 정리 규칙과 같게 */
    var got = Object.keys(dex).filter(function(k){ return !D || !D.plantById || D.plantById(k); }).length;
    var id = (t && t.id) || GARDEN_TITLE_ID;
    var earned = !!((gd.titleEarned && gd.titleEarned[id]) || (gd.dexRewards && gd.dexRewards.all) || got >= total);
    return { got: got, total: total, earned: earned };
  }
  function progressOf(t){
    if (!t) return { cur:0, goal:1, done:false, text:'' };
    if(t.category === 'level'){
      var curLv = 0;
      try { if (window.ClawLevelUI && window.ClawLevelUI.level) curLv = Number(window.ClawLevelUI.level()) || 0; } catch(e){}
      var goalLv = Math.max(1, Number(t.levelGoal) || 1);
      var lvClaimed = !!mailTitles()[t.id];
      return { cur:Math.min(curLv, goalLv), goal:goalLv, done:lvClaimed,
        pct:Math.round(Math.min(1, curLv / goalLv) * 100),
        text:'Lv.' + Math.min(curLv, goalLv) + ' / Lv.' + goalLv };
    }
    if(t.category === 'garden'){
      var gi = gardenTitleInfo(t);
      return {cur:Math.min(gi.got,gi.total),goal:gi.total,done:gi.earned,
        pct:gi.total ? Math.round(Math.min(1, gi.got / gi.total) * 100) : 0,
        text:Math.min(gi.got,gi.total) + ' / ' + gi.total + '종'};
    }
    if(t.category === 'wish'){
      var state = window.ClawFountain.state();
      var cur = Math.min(state.totalWishes,t.goal);
      return {cur:cur,goal:t.goal,done:state.claimedMilestones.includes('wish_'+t.goal),
        pct:Math.round(cur/t.goal*100),text:cur+' / '+t.goal+'회'};
    }
    if(t.category === 'hidden'){
      var profile = Store.get('profile', null) || {};
      var hidden = profile.hiddenTitles && profile.hiddenTitles.unlocked;
      return { done:!!(hidden && hidden[t.id]), cur:0, goal:1, pct:0, text:'' };
    }
    if(t.machineGroup){
      var p = window.ClawCollections.progress(Store.get('profile', null) || {},t.machineGroup,0);
      return {cur:p.count,goal:p.goal,done:t.machineGroup.claimTitle ? p.claimed : !!p.complete,pct:p.goal ? Math.round(p.count/p.goal*100) : 0,
        text:p.count+' / '+p.goal+'종'};
    }
    if(t.themeId){
      var th = ctx().myroomThemes[t.themeId] || { own:0, total:0 };
      var tGoal = th.total || 12;   /* 미출시 테마는 아이템이 아직 없다 */
      return {cur:Math.min(th.own,tGoal),goal:tGoal,done:!!th.total && th.own >= th.total,
        pct:Math.round(Math.min(1, th.own / tGoal) * 100),text:th.own+' / '+tGoal+'종'};
    }
    var c = ctx();
    var cur = Math.max(0, Number(c[t.metric]) || 0);
    var goal = Math.max(1, Number(t.goal) || 1);
    var shown = Math.min(cur, goal);
    return {
      cur: cur, goal: goal, done: cur >= goal,
      pct: Math.round(Math.min(1, cur / goal) * 100),
      text: shown + ' / ' + goal + (t.unit || '')
    };
  }
  /* 오픈 전 시즌 테마 칭호(골동품 가게 등)는 시작 시각 전까지 화면에서 숨긴다.
     기계 컬렉션 칭호(ClawCollections.seasonGateVisible)와 같은 기준 — 클로타운 시장 계정만 미리보기. */
  function titleSeasonHidden(t){
    if (!t || !t.season) return false;
    var start = t.season.start ? Date.parse(t.season.start) : -Infinity;
    if (Date.now() >= start) return false;
    return !isMayor();
  }
  /* 우편으로 받은 칭호 — 조건과 상관없이 열린다 (state.game.mailTitles) */
  function mailTitles(){
    try {
      var p = Store.get('profile', null) || {};
      var m = p.mailTitles;
      return (m && typeof m === 'object') ? m : {};
    } catch (e) { return {}; }
  }
  function unlocked(id){
    if (id && mailTitles()[id]) return true;
    return progressOf(titleById(id)).done;
  }

  /* ---------- 구독자 ---------- */
  var listeners = [];
  function onChange(fn){ listeners.push(fn); }
  function emit(){
    listeners.forEach(function(fn){ try { fn(); } catch (e) {} });
  }

  /* ---------- 상단바 ---------- */
  function renderTopbar(){
    var btn = document.getElementById('btnProfile');
    if (!btn) return;
    var badge = document.getElementById('profileBadge');
    var name = document.getElementById('profileName');
    var visiting = document.querySelector('#screen-myroom-visit.active');
    var person = visiting ? visit : me;
    var title = person && titleById(person.title_id);
    /* 닉네임·소개는 사용자가 쓴 글이라 i18n 이 건드리지 않는다(data-i18n-skip).
       비어 있을 때 보이는 안내만 지금 언어로 바꾼다. */
    var nickname = person ? person.nickname
      : visiting ? (window.I18n ? I18n.t('방을 여는 중…') : '방을 여는 중…')
      : (window.I18n ? I18n.t('로그인') : '로그인');
    var intro = person ? (visiting ? person.intro : window.MyRoom.state.intro) : '';
    var line = document.getElementById('profileIntro');
    badge.innerHTML = title ? titleIconHTML(title, 'portrait-symbol') : '';
    document.getElementById('profileFallback').hidden = !!title;
    name.textContent = nickname;
    line.textContent = intro;
    line.hidden = !intro;
    btn.disabled = !!visiting && !person;
    btn.classList.toggle('on', !!person);
    btn.title = title ? title.name : nickname;
    btn.setAttribute('aria-label', person ? [nickname, title && title.name, intro, '프로필'].filter(Boolean).join(' · ') : nickname);
    renderRoomIntro();
  }

  /* 마이룸 화면 안의 한 줄 소개 — 모바일에서는 상단바 소개줄이 숨겨지므로
     방 이름 알약 아래(내 방)와 방 주인 이름 아래(방문)에 작게 보여 준다. */
  function renderRoomIntro(){
    var own = document.getElementById('mrRoomIntro');
    if (own) {
      var myIntro = (window.MyRoom && window.MyRoom.state)
        ? window.MyRoom.normalizeIntro(window.MyRoom.state.intro) : '';
      own.textContent = myIntro || '';
      own.hidden = !myIntro;
      if (myIntro) own.title = myIntro;
    }
    var guest = document.getElementById('mrVisitIntro');
    if (guest) {
      var visitIntro = visit ? (visit.intro || '') : '';
      guest.textContent = visitIntro;
      guest.hidden = !visitIntro;
      if (visitIntro) guest.title = visitIntro;
    }
  }

  /* ---------- 모달 ---------- */
  var modal = null, body = null, currentTab = 'info';
  /* 첫 진입 환영 로그인 창 — 한 번 닫으면 이번 접속(새로고침 포함) 동안 다시 띄우지 않는다 */
  var WELCOME_KEY = 'clawWelcomeLoginClosed';
  var welcomeMode = false;

  function welcomeClosed(){
    try { return sessionStorage.getItem(WELCOME_KEY) === '1'; } catch (e) { return false; }
  }
  function markWelcomeClosed(){
    try { sessionStorage.setItem(WELCOME_KEY, '1'); } catch (e) {}
  }

  function open(tab, opts){
    modal = document.getElementById('cloudModal');
    body = document.getElementById('cloudBody');
    if (!modal || !body) return;
    welcomeMode = !!(opts && opts.welcome) && !me;
    modal.classList.remove('hidden');
    requestAnimationFrame(function(){ modal.classList.add('on'); });
    modal.setAttribute('aria-hidden', 'false');
    if (tab === 'delete') renderDelete(true);
    else if (!me) renderAuth('login', tab === 'coupon' ? '쿠폰은 로그인하고 받을 수 있어요' : '');
    else renderProfile(tab || currentTab);
  }
  function close(){
    if (!modal || deletePending) return;
    if (welcomeMode) { markWelcomeClosed(); welcomeMode = false; }
    modal.classList.remove('on');
    modal.setAttribute('aria-hidden', 'true');
    setTimeout(function(){
      if (modal && modal.getAttribute('aria-hidden') === 'true') {
        modal.classList.add('hidden');
        document.dispatchEvent(new Event('claw:account-closed'));
      }
    }, 220);
  }

  function authHead(){
    return '<div class="cloud-head">' +
      '<div class="cloud-logo" aria-hidden="true">🎪</div>' +
      '<h2>클로 타운 계정</h2>' +
      '<p class="cloud-sub">닉네임으로 저장하면 다른 기기에서도 이어서 놀 수 있어요</p>' +
      '</div>';
  }

  /* 첫 진입 환영 헤드 — 닉네임만 만들면 뭐가 좋은지 짧게 */
  function welcomeHead(){
    return '<div class="cloud-head cloud-welcome-head">' +
      '<div class="cloud-logo" aria-hidden="true">🎪</div>' +
      '<h2>클로 타운에 온 걸 환영해요!</h2>' +
      '<p class="cloud-sub">닉네임만 만들면 이런 것들을 바로 쓸 수 있어요</p>' +
      '<ul class="cloud-perks">' +
        '<li><span aria-hidden="true">☁️</span><b>클라우드 저장</b><small>기기를 바꿔도 이어서</small></li>' +
        '<li><span aria-hidden="true">🏆</span><b>명예의 광장 랭킹</b><small>친구들과 순위 경쟁</small></li>' +
        '<li><span aria-hidden="true">⛲</span><b>소원의 우물</b><small>소원 빌고 선물 받기</small></li>' +
        '<li><span aria-hidden="true">💗</span><b>마이룸 좋아요</b><small>내 방을 자랑하고 구경</small></li>' +
      '</ul>' +
      '</div>';
  }

  function privacyConsent(){
    return '<details class="cloud-privacy"><summary>개인정보 수집·이용 안내</summary>' +
      '<dl><dt>운영자 및 문의</dt><dd>햇살갈피 (haetsalgalpi@gmail.com)</dd>' +
      '<dt>목적</dt><dd>회원 식별과 로그인, 계정 복구, 기기 간 게임 저장, 랭킹·마이룸·추천 기능 제공</dd>' +
      '<dt>항목</dt><dd>닉네임, 비밀번호와 복구코드, 계정·세션 식별자, 브라우저·앱 정보(사용자 에이전트), 게임 저장 기록과 동의 기록. 추천인 닉네임과 한 줄 소개는 입력한 경우에만 처리해요.</dd>' +
      '<dt>보유 및 이용 기간</dt><dd>회원 탈퇴 시까지. 법령에 따라 보존해야 하는 정보가 있는 경우 해당 기간 동안 보관해요.</dd>' +
      '<dt>동의 거부</dt><dd>동의를 거부할 수 있어요. 동의하지 않으면 계정을 만들 수 없어요. 게스트 플레이는 가능해요.</dd></dl>' +
      '<p>닉네임과 장착 칭호는 랭킹 및 마이룸에 표시될 수 있어요. 등록한 한 줄 소개는 마이룸을 방문한 사람에게 보여요.</p></details>' +
      '<label class="cloud-check"><input type="checkbox" name="privacy" value="' + PRIVACY_VERSION + '" required> 개인정보 수집·이용에 동의해요 (필수)</label>';
  }

  var deletePending = false;

  function renderDelete(web){
    var account = me;
    body.innerHTML = '<div class="cloud-head"><h2>클로타운 회원 탈퇴</h2></div>' +
      '<form class="cloud-form" id="deleteAccountForm">' +
      '<p class="cloud-warn">탈퇴하면 계정과 코인·도감·마이룸 등 저장 기록이 삭제돼요. 삭제한 계정은 복구할 수 없어요.</p>' +
      '<label>닉네임<input name="nick" autocomplete="username" maxlength="10" required' +
      (account ? ' readonly value="' + esc(account.nickname) + '"' : '') + '></label>' +
      '<label>현재 비밀번호<input type="password" name="pw" autocomplete="current-password" maxlength="64" required></label>' +
      '<label class="cloud-check"><input type="checkbox" name="confirm" required> 삭제 내용을 확인했고, 회원 탈퇴를 요청해요.</label>' +
      '<p id="cloudErr" class="cloud-err" role="alert"></p>' +
      '<button type="submit" class="cloud-submit cloud-danger">계정 삭제</button>' +
      '<button type="button" class="cloud-link" data-delete-back>취소</button></form>' +
      (web && !account ? '<button type="button" class="cloud-link" data-delete-reset>비밀번호 찾기</button>' : '');
    var form = document.getElementById('deleteAccountForm');
    body.querySelector('[data-delete-back]').onclick = function(){
      if (deletePending) return;
      if (me) renderProfile('info');
      else close();
    };
    var reset = body.querySelector('[data-delete-reset]');
    if (reset) reset.onclick = function(){ renderAuth('reset'); };
    form.addEventListener('submit', async function(event){
      event.preventDefault();
      if (deletePending || !form.reportValidity()) return;
      var nick = form.elements.nick.value.trim();
      var password = form.elements.pw.value;
      if (!nick || !password) return errEl('닉네임과 비밀번호를 입력해 주세요.');
      deletePending = true;
      var synced = saveAllowed();
      if (account) markUnsynced();
      errEl('');
      busy(true, '계정 삭제 중…');
      var result = await rpc('delete_player_account', {
        p_nickname:nick, p_password:password, p_expected_player_id:account ? account.id : null
      });
      deletePending = false;
      if (!result.ok) {
        if (account && me === account && synced) markSynced();
        busy(false);
        form.elements.pw.value = '';
        form.elements.pw.focus();
        return errEl(result.error || '계정을 삭제하지 못했어요.');
      }
      if (account && me === account) clearLocalAccount(account.id);
      else if (!me && String(result.player_id) === localOwner()) resetDeviceSave(result.player_id);
      markWelcomeClosed();
      if (web) {
        var url = new URL(location.href);
        url.searchParams.delete('account');
        history.replaceState(null, '', url);
      }
      renderAuth('login', '회원 탈퇴가 완료됐어요.');
    });
  }

  /* 회원가입·로그인 창과 내 정보(프로필)에 같이 쓰는 언어 선택 (한국어 / English).
     버튼은 js/i18n.js 가 문서 단위로 받아 I18n.setLang 으로 바로 반영하고,
     고른 언어는 localStorage['clawtown_lang'] 에 남아 다음 접속에도 유지된다. */
  function langPicker(){
    var cur = (window.I18n && window.I18n.getLang && window.I18n.getLang()) || 'ko';
    function btn(code, name){
      var on = cur === code;
      return '<button type="button" data-lang="' + code + '"' +
        (on ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + name + '</button>';
    }
    return '<div class="cloud-lang"><span>언어</span>' +
      '<div class="lang-pick" role="group" aria-label="언어">' + btn('ko', '한국어') + btn('en', 'English') + '</div></div>';
  }

  /* 낮/밤 전환 — 햄버거 메뉴의 '방 꾸미기 → 낮·밤 전환'(`#themeBtn`)과 같은 상태를 쓴다.
     ClawTown.game.setTheme → applyTheme 이 `claw:theme` 를 쏘면 양쪽 표시를 다시 칠해
     어느 쪽에서 바꿔도 두 곳이 항상 같게 보인다. */
  function themePicker(){
    var mode = 'light';
    try { mode = (window.ClawTown && window.ClawTown.game && window.ClawTown.game.theme()) || 'light'; } catch(e){}
    function btn(code, text){
      var on = mode === code;
      return '<button type="button" data-theme="' + code + '"' +
        (on ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + text + '</button>';
    }
    return '<div class="cloud-lang"><span>낮/밤</span>' +
      '<div class="theme-pick" role="group" aria-label="낮/밤">' + btn('light', '☀️ 낮') + btn('dark', '🌙 밤') + '</div></div>';
  }

  function paintThemePickers(){
    var mode = 'light';
    try { mode = (window.ClawTown && window.ClawTown.game && window.ClawTown.game.theme()) || 'light'; } catch(e){}
    var list = document.querySelectorAll('.theme-pick [data-theme]');
    for (var i = 0; i < list.length; i++){
      var on = list[i].getAttribute('data-theme') === mode;
      list[i].classList.toggle('on', on);
      list[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  /* 진동 켜기/끄기 — localStorage `clawtown_vibrate` (기본 켜기).
     실제 진동은 js/game.js 의 window.ClawVibration 이 맡고, 웹(Vibration API)과
     앱(Capacitor Haptics) 모두 그 스위치를 확인한다. */
  function vibeOn(){
    try { return !window.ClawVibration || window.ClawVibration.isOn(); } catch(e){ return true; }
  }
  function vibePicker(){
    var on = vibeOn();
    function btn(code, text){
      var sel = (code === 'on') === on;
      return '<button type="button" data-vibe="' + code + '"' +
        (sel ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + text + '</button>';
    }
    return '<div class="cloud-lang"><span>진동</span>' +
      '<div class="vibe-pick" role="group" aria-label="진동">' + btn('on', '켜기') + btn('off', '끄기') + '</div></div>';
  }
  function paintVibePickers(){
    var on = vibeOn();
    var list = document.querySelectorAll('.vibe-pick [data-vibe]');
    for (var i = 0; i < list.length; i++){
      var sel = (list[i].getAttribute('data-vibe') === 'on') === on;
      list[i].classList.toggle('on', sel);
      list[i].setAttribute('aria-pressed', sel ? 'true' : 'false');
    }
  }

  function renderAuth(mode, note){
    currentTab = mode;
    var html = welcomeMode ? welcomeHead() : authHead();
    html += '<div class="cloud-tabs" role="tablist">' +
      '<button type="button" class="ct-tab' + (mode === 'login' ? ' on' : '') + '" data-auth="login">로그인</button>' +
      '<button type="button" class="ct-tab' + (mode === 'signup' ? ' on' : '') + '" data-auth="signup">회원가입</button>' +
      '</div>';
    if (note) html += '<p class="cloud-note">' + esc(note) + '</p>';
    /* 언어는 상단 바 EN 대신 여기서 고른다 — 가입 전에 영어로 시작하고 싶을 때 바로 선택 */
    html += langPicker();

    if (mode === 'reset') {
      html += '<form id="cloudForm" class="cloud-form" data-mode="reset" novalidate>' +
        '<label>닉네임<input name="nick" type="text" maxlength="10" autocomplete="username" placeholder="가입할 때 쓴 닉네임"></label>' +
        '<label>복구코드 (4자리)<input name="rc" type="text" maxlength="4" autocomplete="off" placeholder="영문·숫자 4자리" class="rc-input"></label>' +
        '<label>새 비밀번호<input name="pw" type="password" maxlength="64" autocomplete="new-password" placeholder="4자 이상"></label>' +
        '<p class="cloud-warn">복구코드가 없으면 비밀번호를 절대 찾을 수 없어요.<br>재설정하면 다른 기기의 로그인은 모두 풀려요.</p>' +
        '<div class="cloud-err" id="cloudErr" role="alert"></div>' +
        '<button class="cloud-submit" type="submit">비밀번호 재설정</button>' +
        '</form>' +
        '<button type="button" class="cloud-link" data-auth="login">← 로그인으로 돌아가기</button>';
    } else if (mode === 'signup') {
      html += '<form id="cloudForm" class="cloud-form" data-mode="signup" novalidate>' +
        '<label>닉네임<input name="nick" type="text" maxlength="10" autocomplete="username" placeholder="2~10자 · 한글/영문/숫자"></label>' +
        '<label>비밀번호<input name="pw" type="password" maxlength="64" autocomplete="new-password" placeholder="4자 이상"></label>' +
        '<label>복구코드 (4자리)<input name="rc" type="text" maxlength="4" autocomplete="off" placeholder="영문·숫자 4자리" class="rc-input"></label>' +
        '<p class="cloud-warn">⚠️ 복구코드를 잊어버리면 비밀번호를 절대 찾을 수 없으니 꼭 기억해 두세요!</p>' +
        '<label>추천인 닉네임 (선택)<input name="referrer" type="text" maxlength="10" autocomplete="off" value="' + esc(referralCandidate) + '"></label>' +
        '<p class="cloud-note">추천인을 등록하면 두 사람 모두 200코인과 가구 교환권 1개를 우편으로 받아요.</p>' +
        '<p class="cloud-note">지금 이 기기의 코인·도감·마이룸이 그대로 계정에 저장돼요.</p>' + privacyConsent() +
        '<div class="cloud-err" id="cloudErr" role="alert"></div>' +
        '<button class="cloud-submit" type="submit">회원가입</button>' +
        '</form>' +
        '<button type="button" class="cloud-link" data-auth="login">이미 계정이 있어요 · 로그인</button>';
    } else {
      html += '<form id="cloudForm" class="cloud-form" data-mode="login" novalidate>' +
        '<label>닉네임<input name="nick" type="text" maxlength="10" autocomplete="username" placeholder="닉네임"></label>' +
        '<label>비밀번호<input name="pw" type="password" maxlength="64" autocomplete="current-password" placeholder="비밀번호"></label>' +
        '<div class="cloud-err" id="cloudErr" role="alert"></div>' +
        '<button class="cloud-submit" type="submit">로그인</button>' +
        '</form>' +
        '<button type="button" class="cloud-link" data-auth="signup">처음이에요 · 회원가입</button>' +
        '<button type="button" class="cloud-link dim" data-auth="reset">비밀번호 찾기</button>' +
        (new URLSearchParams(location.search).get('account') === 'delete' ?
          '<button type="button" class="cloud-link" data-delete-return>회원 탈퇴로 돌아가기</button>' : '');
    }
    if (welcomeMode) {
      html += '<button type="button" class="cloud-skip" data-skip="welcome">로그인 없이 먼저 해볼게요</button>';
    }
    body.innerHTML = html;
    bindAuth();
    var first = body.querySelector('input');
    if (first && window.innerWidth > 700) setTimeout(function(){ try { first.focus(); } catch (e) {} }, 120);
  }

  function errEl(msg){
    var el = document.getElementById('cloudErr');
    if (el) { el.textContent = msg || ''; el.classList.toggle('on', !!msg); }
  }
  function busy(on, label){
    var b = body && body.querySelector('.cloud-submit');
    if (!b) return;
    b.disabled = !!on;
    if (on) { b.dataset.label = b.textContent; b.textContent = label || '처리 중…'; }
    else if (b.dataset.label) { b.textContent = b.dataset.label; }
  }

  function bindAuth(){
    body.querySelectorAll('[data-auth]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var to = btn.getAttribute('data-auth');
        renderAuth(to);
      });
    });
    body.querySelectorAll('[data-skip]').forEach(function(btn){
      btn.addEventListener('click', close);
    });
    var deleteReturn = body.querySelector('[data-delete-return]');
    if (deleteReturn) deleteReturn.onclick = function(){ renderDelete(true); };
    var form = document.getElementById('cloudForm');
    if (!form) return;
    form.addEventListener('submit', function(ev){
      ev.preventDefault();
      var mode = form.getAttribute('data-mode');
      var nick = (form.nick.value || '').trim();
      var pw = form.pw.value || '';
      var rcEl = form.rc;
      var rc = rcEl ? (rcEl.value || '').trim().toUpperCase() : '';

      if (!nick) return errEl('닉네임을 입력해 주세요');
      if (mode === 'signup') {
        if (!form.elements.privacy.checked) return errEl('개인정보 수집·이용에 동의해 주세요');
        if (!/^[가-힣a-zA-Z0-9]{2,10}$/.test(nick)) return errEl('닉네임은 2~10자 한글·영문·숫자만 가능해요');
        if (pw.length < 4) return errEl('비밀번호는 4자 이상으로 정해 주세요');
        if (!/^[A-Z0-9]{4}$/.test(rc)) return errEl('복구코드는 영문·숫자 4자리로 정해 주세요');
      }
      if (mode === 'login' && !pw) return errEl('비밀번호를 입력해 주세요');
      if (mode === 'reset') {
        if (!/^[A-Z0-9]{4}$/.test(rc)) return errEl('복구코드는 영문·숫자 4자리예요');
        if (pw.length < 4) return errEl('새 비밀번호는 4자 이상으로 정해 주세요');
      }

      errEl('');
      busy(true, mode === 'signup' ? '가입 중…' : (mode === 'reset' ? '재설정 중…' : '로그인 중…'));
      var refNick = mode === 'signup' ? form.referrer.value.trim() : '';
      var p;
      if (mode === 'signup') p = signup(nick, pw, rc, form.elements.privacy.value);
      else if (mode === 'reset') p = resetPassword(nick, rc, pw);
      else p = login(nick, pw);

      p.then(function(r){
        busy(false);
        if (!r || !r.ok) return errEl((r && r.error) || '잠시 후 다시 해 주세요');
        if (mode === 'reset') {
          renderAuth('login', r.message || '비밀번호를 새로 정했어요 · 새 비밀번호로 로그인해 주세요');
          return;
        }
        if (mode === 'signup') {
          if (refNick) claimReferral(refNick);
          else toast('🎉 ' + me.nickname + '님, 환영해요! 이 기기 기록이 계정에 저장됐어요');
          renderProfile('info');
          if (document.querySelector('#screen-myroom.active') && window.ClawTownGuide?.pending()) close();
          return;
        }
        if (r.restored) {
          body.innerHTML = '<div class="cloud-done"><div class="cd-emoji">☁️</div>' +
            '<h2>' + esc(me.nickname) + '님, 다시 오셨네요!</h2>' +
            '<p>클라우드에 저장된 코인·도감·마이룸을 불러오는 중이에요…</p></div>';
          setTimeout(function(){ location.reload(); }, 900);
        } else if (r.pushed) {
          toast('☁️ 이 기기의 기록을 ' + me.nickname + ' 계정에 올렸어요');
          renderProfile('info');
        } else {
          toast('👋 ' + me.nickname + '님, 로그인됐어요');
          renderProfile('info');
        }
      });
    });
  }

  /* ---------- 내 특수 재화 (우편으로 받은 가구 교환권 등) ----------
     값은 이 기기의 게임 세이브(game.state.vouchers)가 최신이다.
     우편함에서 받은 직후에도 바로 반영되도록 매번 새로 읽는다. */
  function myVouchers(){
    var src = null;
    try {
      var g = window.ClawTown && window.ClawTown.game;
      var st = (g && g.state) || {};
      if (st.vouchers && typeof st.vouchers === 'object') src = st.vouchers;
      if (!src) {
        var saved = Store.get('profile', null) || {};
        if (saved.vouchers && typeof saved.vouchers === 'object') src = saved.vouchers;
      }
    } catch (e) { src = null; }
    var list = [];
    Object.keys(src || {}).forEach(function(k){
      var v = src[k];
      var amt = typeof v === 'number' ? v : Number((v && v.amount) || 0);
      if (!(amt > 0)) return;
      list.push({
        key: k,
        name: String((v && v.name) || k),
        icon: String((v && v.icon) || '🎁'),
        amount: amt
      });
    });
    return list;
  }
  function vaultArt(){
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M4 8.2h16v9.6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="#fff3dc" stroke="#c9a2d8" stroke-width="1.6"/>' +
      '<path d="M4 8.2 6.4 4.6h11.2L20 8.2" fill="#ffe7f2" stroke="#c9a2d8" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="M10 11.4h4v3h-4z" fill="#ffd7ea" stroke="#d9739a" stroke-width="1.3"/>' +
      '<circle cx="18.4" cy="5.2" r="1.5" fill="#ffe9a8"/></svg>';
  }
  function voucherCard(){
    var list = myVouchers();
    var html = '<section class="cv-vault" aria-label="내 특수 재화">' +
      '<div class="cv-head"><span class="cv-ico" aria-hidden="true">' + vaultArt() + '</span>' +
        '<span class="cv-title"><b>내 특수 재화</b><small>우편으로 받은 선물이에요</small></span></div>';
    if (!list.length) {
      html += '<div class="cv-empty"><span class="cv-empty-ico" aria-hidden="true">🎁</span>' +
        '<span class="cv-empty-txt"><b>아직 받은 특수 재화가 없어요</b>' +
        '<small>우편함에서 선물을 받으면 여기에 모여요</small></span></div>';
    } else {
      html += '<ul class="cv-grid' + (list.length === 1 ? ' solo' : '') + '">' + list.map(function(it){
        return '<li class="cv-item">' +
          '<span class="cv-badge" aria-hidden="true">' + esc(it.icon) + '</span>' +
          '<span class="cv-name">' + esc(it.name) + '</span>' +
          '<b class="cv-amt">×' + it.amount.toLocaleString('ko-KR') + '</b>' +
          '</li>';
      }).join('') + '</ul>';
    }
    return html + '</section>';
  }

  function renderProfile(tab){
    currentTab = tab || 'info';
    var t = me.title_id ? titleById(me.title_id) : null;
    var g = window.ClawTown && window.ClawTown.game;
    var coins = g && g.coins ? g.coins() : 0;
    var tickets = (function(){ try { return (Store.get('profile', null) || {}).tickets || 0; } catch (e) { return 0; } })();

    var html = '<div class="cloud-head">' +
      '<div class="cloud-logo badge' + (t ? ' has-art ' + RARITY[t.rarity].cls : '') + '" aria-hidden="true">' +
        (t ? titleIconHTML(t, 'cloud-logo-img') : '<span>👤</span>') +
      '</div>' +
      '<h2>' + esc(me.nickname) + '</h2>' +
      '<p class="cloud-sub">' + (t
        ? '<span class="cs-title ' + RARITY[t.rarity].cls + '">' + titleIconHTML(t, 'cs-title-ico') + esc(t.name) + '</span>'
        : '칭호 없음') + '</p>' +
      '</div>';

    html += '<div class="cloud-tabs" role="tablist">' +
      '<button type="button" class="ct-tab' + (currentTab === 'info' ? ' on' : '') + '" data-pane="info">내 정보</button>' +
      '<button type="button" class="ct-tab' + (currentTab === 'titles' ? ' on' : '') + '" data-pane="titles">칭호</button>' +
      '<button type="button" class="ct-tab' + (currentTab === 'coupon' ? ' on' : '') + '" data-pane="coupon">쿠폰</button>' +
      '</div>';

    if (currentTab === 'info') {
      html += '<div class="cloud-pane">' +
        ((window.ClawLevelUI && window.ClawLevelUI.cardHTML) ? window.ClawLevelUI.cardHTML() : '') +
        '<div class="cloud-stats">' +
          '<div class="cs-cell"><small>코인</small><b>' + coins + '</b></div>' +
          '<div class="cs-cell"><small>티켓</small><b>' + tickets + '</b></div>' +
        '</div>' +
        langPicker() +
        themePicker() +
        vibePicker() +
        '<form id="roomIntroForm" class="cloud-form"><label>한 줄 소개' +
          '<input name="intro" type="text" autocomplete="off" aria-describedby="introHint" value="' +
          esc(window.MyRoom.state.intro) + '"></label>' +
          '<small id="introHint">30자까지 · 내 방을 방문한 사람에게 보여요.</small>' +
          '<button class="cloud-submit" type="submit">소개 저장</button>' +
          '<span role="status" class="intro-status"></span></form>' +
        voucherCard() + referralCard() +
        '<div class="cloud-rows">' +
          '<button type="button" class="cloud-row" data-sub="nick"><span>닉네임 변경</span><i>' + esc(me.nickname) + ' ›</i></button>' +
          '<button type="button" class="cloud-row" data-sub="pw"><span>비밀번호 변경</span><i>›</i></button>' +
        '</div>' +
        '<button type="button" class="cloud-ghost" data-act="town-guide">📖 마을 안내서</button>' +
        '<p class="cloud-note">코인·도감·마이룸은 이 계정에 자동으로 저장돼요.</p>' +
        '<button type="button" class="cloud-ghost" data-act="logout">로그아웃</button>' +
        '<button type="button" class="cloud-link dim" data-act="delete">회원 탈퇴</button>' +
        '</div>';
    } else if (currentTab === 'titles') {
      var c = ctx();
      html += '<div class="cloud-pane"><p class="cloud-note">조건을 채우면 칭호가 열려요. 하나만 장착할 수 있어요. ' +
        '<span class="dex-line">도감 ' + c.dollKinds + '종 · 시크릿 ' + c.secretKinds + '종</span></p>';
      var normalTitles = TITLES.filter(function(t){
        if(t.category === 'hidden' || t.category === 'myroom') return false;
        /* 오픈 전 시즌 기계의 컬렉션 칭호는 일반 유저에게 숨긴다(시장 계정만 미리보기) */
        if(t.machineGroup && window.ClawCollections && window.ClawCollections.visible && !window.ClawCollections.visible(t.machineGroup)) return false;
        return true;
      });
      var myroomTitles = TITLES.filter(function(t){ return t.category === 'myroom'; });
      var shownMyroom = myroomTitles.filter(function(t){ return !t.soon && !titleSeasonHidden(t); });   /* 미출시 테마·오픈 전 시즌 칭호는 화면에서 숨김 */
      var hiddenTitles = window.ClawHiddenTitles.titles;
      function tally(titles){
        var count = titles.filter(function(t){ return unlocked(t.id); }).length;
        return count + ' / ' + titles.length + ' · ' + Math.round(count * 100 / titles.length) + '%';
      }
      html += '<h3 class="title-section-heading">일반 칭호 <small>' + tally(normalTitles) + '</small></h3>';
      html += '<div class="title-grid">';
      html += '<button type="button" class="title-chip clear' + (!me.title_id ? ' on' : '') + '" data-title="">' +
        '<span class="tc-top"><span class="tc-emoji" aria-hidden="true">🚫</span></span>' +
        '<span class="tc-name">해제</span>' +
        '<span class="tc-cond">칭호 없음</span></button>';
      function titleCard(ti){
        var pr = progressOf(ti);
        var open = unlocked(ti.id);
        if(ti.category === 'hidden' && !open){
          html += '<div class="title-chip r-hidden locked"><span class="tc-top"><span class="tc-emoji" aria-hidden="true">?</span></span><span class="tc-name">???</span></div>';
          return;
        }
        var on = me.title_id === ti.id;
        var rar = RARITY[ti.rarity] || RARITY.common;
        html += '<button type="button" class="title-chip ' + rar.cls + (on ? ' on' : '') + (open ? '' : ' locked') + '" data-title="' + ti.id + '">' +
          '<span class="tc-top">' + titleIconHTML(ti, 'tc-ico') +
            '<span class="tc-rarity">' + (open ? rar.label : '🔒 ' + rar.label) + '</span></span>' +
          '<span class="tc-name">' + esc(ti.name) + '</span>' +
          '<span class="tc-cond">' + esc(ti.cond) + '</span>' +
          (open && ti.desc ? '<span class="tc-desc">' + esc(ti.desc) + '</span>' : '') +
          (open ? '' :
            '<span class="tc-prog"><span class="tc-bar"><i style="width:' + pr.pct + '%"></i></span>' +
            '<span class="tc-prog-text">' + esc(pr.text) + '</span></span>') +
          '</button>';
      }
      normalTitles.forEach(titleCard);
      html += '</div><h3 class="title-section-heading">마이룸 <small>' + tally(shownMyroom) + '</small></h3>';
      html += '<div class="title-grid">';
      shownMyroom.forEach(titleCard);
      html += '</div><h3 class="title-section-heading">히든 <small>' + tally(hiddenTitles) + '</small></h3>';
      html += '<div class="title-grid">';
      hiddenTitles.forEach(titleCard);
      html += '</div></div>';
      /* 화면에 '열림'으로 보이는 정원 칭호는 조건을 채운 순간을 세이브에 남겨 둔다.
         (묶인 채로 남으면 꽃이 늘어났을 때 회수될 수 있어 렌더 뒤 한 번 확정한다) */
      var fm = titleById(GARDEN_TITLE_ID);
      if (fm && gardenTitleInfo(fm).earned) setTimeout(function(){
        try { if (window.ClawGarden && window.ClawGarden.ensureFlowerTitle) window.ClawGarden.ensureFlowerTitle(); } catch (e) {}
      }, 0);
    } else {
      html += '<div class="cloud-pane">' +
        '<p class="cloud-note">쿠폰 코드를 넣으면 코인·티켓이 바로 들어와요.</p>' +
        '<form id="couponForm" class="cloud-form coupon-form" novalidate>' +
          '<input name="code" type="text" maxlength="20" placeholder="쿠폰 코드 (예: CLAWOPEN)" autocomplete="off" class="coupon-input">' +
          '<button class="cloud-submit" type="submit">받기</button>' +
        '</form>' +
        '<div class="cloud-err" id="couponErr" role="alert"></div>' +
        '<div id="couponOk" class="coupon-ok"></div>' +
        '</div>';
    }
    body.innerHTML = html;
    bindProfile();
  }

  function bindProfile(){
    var form = body.querySelector('#roomIntroForm');
    if(form) {
      var account = me;
      form.addEventListener('submit', async function(event){
        event.preventDefault();
        var field = form.elements.intro;
        var status = form.querySelector('.intro-status');
        if (Array.from(field.value.trim()).length > 30) {
          status.textContent = '30자 이내로 입력해 주세요.';
          field.focus();
          return;
        }
        if (me !== account || !saveAllowed()) {
          status.textContent = '계정 복원이 끝나면 다시 저장해 주세요.';
          return;
        }
        if (!window.MyRoom.setIntro(field.value)) {
          status.textContent = '기기에 저장하지 못했어요. 다시 시도해 주세요.';
          return;
        }
        field.value = window.MyRoom.state.intro;
        renderTopbar();
        var submit = form.querySelector('button');
        submit.disabled = true;
        status.textContent = '저장 중…';
        try {
          var result = await pushSave();
          if (me === account) status.textContent = result && result.ok ? '소개를 저장했어요.' : '기기에 저장했어요. 서버에 다시 저장해 주세요.';
        } finally {
          submit.disabled = false;
        }
      });
    }
    var guide = body.querySelector('[data-act="town-guide"]');
    if (guide) guide.addEventListener('click', function(){
      window.ClawTownGuide.open();
    });
    var copy = body.querySelector('#copyReferral');
    if (copy) copy.addEventListener('click', copyReferral);
    var claim = body.querySelector('#referralClaim');
    if (claim) claim.addEventListener('submit', function(ev){
      ev.preventDefault();
      var nickname = claim.referrer.value.trim();
      if (!nickname) { claim.referrer.focus(); return; }
      claim.querySelector('button').disabled = true;
      claimReferral(nickname);
    });
    body.querySelectorAll('[data-pane]').forEach(function(btn){
      btn.addEventListener('click', function(){ renderProfile(btn.getAttribute('data-pane')); });
    });
    /* 낮/밤 — 언어와 함께 내 정보에서도 바로 바괸다 */
    body.querySelectorAll('.theme-pick [data-theme]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var mode = btn.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
        if (window.ClawTown && window.ClawTown.game && window.ClawTown.game.setTheme) {
          window.ClawTown.game.setTheme(mode);
        } else {
          document.documentElement.setAttribute('data-theme', mode);
        }
        paintThemePickers();
      });
    });
    /* 진동 — 켜면 손끝에 짧게 알려 주고(웹 vibrate·앱 Haptics 둘 다), 끄면 아무 소리도 울리지 않는다 */
    body.querySelectorAll('.vibe-pick [data-vibe]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var on = btn.getAttribute('data-vibe') === 'on';
        if (window.ClawVibration && window.ClawVibration.setOn) window.ClawVibration.setOn(on);
        paintVibePickers();
        if (on) document.dispatchEvent(new Event('claw:haptic'));
      });
    });
    body.querySelectorAll('[data-title]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var id = btn.getAttribute('data-title') || '';
        if (id && !unlocked(id)) {
          var ti = titleById(id);
          var pr = progressOf(ti);
          toast('🔒 ' + (ti ? ti.name + ' — ' + pr.text + ' (' + ti.cond + ')' : '아직 열리지 않았어요'));
          return;
        }
        if ((me.title_id || '') === id) { if (id) return; }
        btn.disabled = true;
        setTitle(id).then(function(r){
          btn.disabled = false;
          if (!r.ok) return toast('⚠️ ' + (r.error || '칭호를 바꾸지 못했어요'));
          toast(id ? '🎖️ ' + titleById(id).name + ' 칭호를 달았어요' : '칭호를 해제했어요');
          renderProfile('titles');
        });
      });
    });
    var del = body.querySelector('[data-act="delete"]');
    if (del) del.addEventListener('click', function(){ renderDelete(false); });
    var lo = body.querySelector('[data-act="logout"]');
    if (lo) lo.addEventListener('click', function(){
      logout();
      toast('로그아웃했어요 · 이 기기의 게임 기록은 비웠어요');
      renderAuth('login', '로그아웃했어요. 이 기기의 게임 기록은 지웠고, 다시 로그인하면 계정에 저장된 기록을 불러와요.');
    });
    var nickBtn = body.querySelector('[data-sub="nick"]');
    if (nickBtn) nickBtn.addEventListener('click', function(){ renderNickChange(); });
    var pwBtn = body.querySelector('[data-sub="pw"]');
    if (pwBtn) pwBtn.addEventListener('click', function(){ renderPwChange(); });

    var cf = document.getElementById('couponForm');
    if (cf) {
      var inp = cf.querySelector('.coupon-input');
      inp.addEventListener('input', function(){
        var v = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (v !== inp.value) inp.value = v;
      });
      cf.addEventListener('submit', function(ev){
        ev.preventDefault();
        var code = (inp.value || '').trim().toUpperCase();
        var err = document.getElementById('couponErr');
        var ok = document.getElementById('couponOk');
        err.textContent = ''; err.classList.remove('on');
        ok.innerHTML = '';
        if (!code) { err.textContent = '쿠폰 코드를 입력해 주세요'; err.classList.add('on'); return; }
        var sbmt = cf.querySelector('.cloud-submit');
        sbmt.disabled = true; sbmt.textContent = '확인 중…';
        redeem(code).then(function(r){
          sbmt.disabled = false; sbmt.textContent = '받기';
          if (!r.ok) {
            err.textContent = r.error || '쿠폰을 받지 못했어요';
            err.classList.add('on');
            return;
          }
          ok.innerHTML = '<div class="co-title">🎉 ' + esc(r.title) + '</div>' +
            '<div class="co-reward">' +
              (r.coins ? '<span class="co-coin">+' + r.coins + ' 코인</span>' : '') +
              (r.tickets ? '<span class="co-ticket">+' + r.tickets + ' 티켓</span>' : '') +
            '</div>';
          inp.value = '';
          toast('🎟️ ' + r.title + ' · ' + (r.coins ? '+' + r.coins + ' 코인 ' : '') + (r.tickets ? '+' + r.tickets + ' 티켓' : ''));
          renderTopbar();
        });
      });
    }
  }

  function renderNickChange(){
    body.innerHTML = '<div class="cloud-head"><h2>닉네임 변경</h2>' +
      '<p class="cloud-sub">지금 닉네임: ' + esc(me.nickname) + '</p></div>' +
      '<form id="nickForm" class="cloud-form" novalidate>' +
      '<label>새 닉네임<input name="nick" type="text" maxlength="10" placeholder="2~10자 · 한글/영문/숫자"></label>' +
      '<label>비밀번호<input name="pw" type="password" maxlength="64" placeholder="본인 확인용"></label>' +
      '<div class="cloud-err" id="cloudErr" role="alert"></div>' +
      '<button class="cloud-submit" type="submit">변경</button></form>' +
      '<button type="button" class="cloud-link" data-back="1">← 내 정보</button>';
    body.querySelector('[data-back]').addEventListener('click', function(){ renderProfile('info'); });
    document.getElementById('nickForm').addEventListener('submit', function(ev){
      ev.preventDefault();
      var f = ev.target;
      var nick = (f.nick.value || '').trim(), pw = f.pw.value || '';
      if (!/^[가-힣a-zA-Z0-9]{2,10}$/.test(nick)) return errEl('닉네임은 2~10자 한글·영문·숫자만 가능해요');
      if (!pw) return errEl('비밀번호를 입력해 주세요');
      errEl(''); busy(true, '변경 중…');
      changeNickname(pw, nick).then(function(r){
        busy(false);
        if (!r.ok) return errEl(r.error || '바꾸지 못했어요');
        toast('🏷️ 닉네임을 ' + me.nickname + '(으)로 바꿨어요');
        renderProfile('info');
      });
    });
  }

  function renderPwChange(){
    body.innerHTML = '<div class="cloud-head"><h2>비밀번호 변경</h2></div>' +
      '<form id="pwForm" class="cloud-form" novalidate>' +
      '<label>지금 비밀번호<input name="old" type="password" maxlength="64"></label>' +
      '<label>새 비밀번호<input name="pw" type="password" maxlength="64" placeholder="4자 이상"></label>' +
      '<div class="cloud-err" id="cloudErr" role="alert"></div>' +
      '<button class="cloud-submit" type="submit">변경</button></form>' +
      '<p class="cloud-note">바꾸면 다른 기기의 로그인은 풀려요.</p>' +
      '<button type="button" class="cloud-link" data-back="1">← 내 정보</button>';
    body.querySelector('[data-back]').addEventListener('click', function(){ renderProfile('info'); });
    document.getElementById('pwForm').addEventListener('submit', function(ev){
      ev.preventDefault();
      var f = ev.target;
      var o = f.old.value || '', p = f.pw.value || '';
      if (!o) return errEl('지금 비밀번호를 입력해 주세요');
      if (p.length < 4) return errEl('새 비밀번호는 4자 이상으로 정해 주세요');
      errEl(''); busy(true, '변경 중…');
      changePassword(o, p).then(function(r){
        busy(false);
        if (!r.ok) return errEl(r.error || '바꾸지 못했어요');
        toast('🔑 비밀번호를 바꿨어요');
        renderProfile('info');
      });
    });
  }

  /* ---------- 실시간 전광판 ---------- */
  var events = [], evIndex = 0, evTimer = null, channel = null;

  function liveLine(e){
    if(e.event_type === 'collection' || (e.stars === 0 && e.doll_name === '물감 나라 대소동')) return '🌈 '+e.nickname+'님이 '+e.doll_name+' 컬렉션을 완성했어요!';
    var star = '';
    for (var i = 0; i < (e.stars || 0); i++) star += '★';
    var badge = e.title_badge ? '[' + e.title_badge + '] ' : '';
    return '🎉 ' + badge + (e.nickname || '누군가') + '님이 ' + star + ' ' + (e.doll_name || '인형') +
      josa(e.doll_name, '을', '를') + ' 뽑았어요!';
  }
  /* 마을 소식 전광판(game.js 의 setMarquee)으로 실제 소식만 넘긴다.
     소식이 없으면 null → 게임 팁·공지가 흐른다. (가상 유저 활동은 만들지 않는다) */
  var lastMarquee = null;
  function paintTicker(){
    var ui = window.ClawTown;
    if (!ui || typeof ui.setMarquee !== 'function') return;
    var list = events.length ? events.slice(0, 4).map(liveLine) : null;
    var key = list ? list.join('|') : '';
    if (key === lastMarquee) return;
    lastMarquee = key;
    ui.setMarquee(list);
  }
  function nextEvent(){ if (!events.length) return; evIndex = (evIndex + 1) % events.length; paintTicker(); }
  function addEvent(e){
    if (!e) return;
    events.unshift(e);
    if (events.length > 12) events.length = 12;
    evIndex = 0;
    paintTicker();
  }
  function startTicker(){
    if (!sb) return;
    sb.from('live_events')
      .select('nickname,title_badge,doll_name,stars,created_at')
      .order('created_at', { ascending: false }).limit(10)
      .then(function(res){
        if (res && res.data && res.data.length) {
          events = res.data.slice();
          evIndex = 0;
          paintTicker();
        }
      });
    try {
      channel = sb.channel('claw_live_events')
        .on('postgres_changes', { event:'INSERT', schema:'public', table:'live_events' }, function(payload){
          if (payload && payload.new) addEvent(payload.new);
        })
        .subscribe();
    } catch (e) {}
  }

  /* ---------- 🏆 랭킹 ---------- */
  var rankModal = null, rankBody = null, rankTab = 'mine';
  /* 탭별 데이터 분리 — mine(광산 주간 점수) · level(레벨) · 나머지 3탭(get_rankings)이 서로 덮어쓰지 않게.
     · scoreRankData   : get_mine_weekly_ranking 결과 { ok, mine:[...], me, preseason }
     · levelRankData   : get_level_ranking 결과 { ok, level:[...], me }
     · generalRankData : get_rankings 결과 { ok, dex, coins, likes, alba, ..., me } (3탭 공용)
     · rankLoading     : 탭 묶음별 로딩 여부 */
  /*   · weekRankData    : 주간 경험치(wxp)·알바 실력(job) 결과 { wxp:{ ok, wxp:[...], me }, job:{ ok, job:[...], me } } */
  var scoreRankData = null, generalRankData = null, levelRankData = null, weekRankData = {};
  var rankLoading = { mine:false, general:false, level:false, wxp:false, job:false };

  var visit = null, visitRequest = 0, ownLikesRequest = 0;

  /* 운영자 계정(클로타운 시장) 판별 — 닉네임 정규화 기준 (서버 _is_mayor 와 같은 규칙) */
  function normNick(s){
    return String(s == null ? '' : s).toLowerCase().replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '');
  }
  function isMayor(){ return !!(me && normNick(me.nickname) === '클로타운시장'); }

  /* 서버가 확정한 계정 정보(칭호·코인 등)를 상단바에 바로 반영한다 */
  function applyPlayer(player){
    if (!player || !me) return false;
    if (player.nickname) me.nickname = player.nickname;
    if ('referrer_nickname' in player) restoreReferrer(me, player);
    if ('title_id' in player) me.title_id = player.title_id || null;
    if ('title_badge' in player) me.title_badge = player.title_badge || null;
    /* 🔒 서버 지급 RPC 가 save_seq 를 올렸을 수 있다 — 다음 저장이 충돌하지 않게 바로 받아 둔다 */
    if (typeof player.save_seq === 'number' && isFinite(player.save_seq)) me.save_seq = Math.floor(player.save_seq);
    saveAcc();
    renderTopbar();
    emit();
    return true;
  }
  /* 서버가 지급했고 이 기기에도 이미 같은 양을 더한 보상. 기준점에도 더해 두어야 다음에 합칠 때 또 더해지지 않는다.
     그사이 다른 기기가 저장했으면(번호가 이 지급이 올린 bumps 보다 더 크면) 번호를 받지 않는다 — 다음 저장이 충돌로 잡혀 그 진행까지 합쳐진다.
     bumps: 이 응답이 올린 저장 번호 수(기본 1). 지급이 없었거나 모르면 0 */
  function applyGrant(player, amount, bumps){
    if (!player || !me) return false;
    var base = loadSyncBase(me), n = amount || {};
    if (base) {
      var g = base.game, m = g.mine = objOnly(g.mine), w = g.workshop = objOnly(g.workshop), st = w.stock = objOnly(w.stock);
      g.coins = intN(g.coins) + intN(n.coins);
      g.coinsEarned = intN(g.coinsEarned) + intN(n.coins);
      g.tickets = intN(g.tickets) + intN(n.tickets);
      st.cloth = intN(st.cloth) + intN(n.cloth);
      Object.keys(objOnly(n.stock)).forEach(function(k){ st[k] = intN(st[k]) + intN(n.stock[k]); });
      if (n.got) { g.got = objOnly(g.got); Object.keys(n.got).forEach(function(k){ g.got[k] = intN(g.got[k]) + intN(n.got[k]); }); }
      ['ore','rainbow','relic'].forEach(function(k){ m[k] = intN(m[k]) + intN(n[k]); });
      m.stageXp = Math.max(0, intN(m.stageXp) - intN(n.stageXp));
      saveSyncBase(me, base, base.seq);
    }
    var next = Number(player.save_seq) - baseSeqOf(me) > (bumps === undefined ? 1 : bumps) ? Object.assign({}, player, { save_seq: null }) : player;
    return applyPlayer(next);
  }
  function likeCount(value){ return Math.max(0, Math.floor(Number(value) || 0)); }
  function isOwnRoom(nickname){
    return !!(me && me.nickname.toLowerCase() === nickname.toLowerCase());
  }
  function getPublicMyRoom(nickname){
    return rpc('get_public_myroom', {
      p_nickname:nickname, p_viewer_nickname:me ? me.nickname : null
    });
  }
  function toggleMyRoomLike(nickname, account){
    // The RPC retains its declared parameter name, but authenticates the existing session token.
    return rpc('toggle_myroom_like', {
      p_target_nickname:nickname, p_viewer_nickname:account.nickname, p_password_hash:account.token
    });
  }
  function renderVisitButton(){
    if(!visit) return;
    var btn = document.getElementById('mrVisitLike');
    var mine = isOwnRoom(visit.nickname);
    btn.textContent = (visit.liked ? '❤️ ' : '🤍 ') + visit.likes.toLocaleString('ko-KR');
    btn.setAttribute('aria-label', mine ? '내 방이 받은 좋아요 ' + visit.likes + '개'
      : (visit.liked ? '좋아요 취소' : '좋아요 누르기') + ' · ' + visit.likes + '개');
    btn.setAttribute('aria-pressed',String(visit.liked));
    btn.disabled = mine || visit.pending;
  }
  /* 초대 링크(?room=)로 들어온 뒤에는 주소창에서 초대 값을 지운다 —
     새로고침·돌아가기에서 같은 초대 방으로 다시 끌려가지 않도록 */
  function clearInviteParam(){
    try{
      var u = new URL(location.href);
      if(!u.searchParams.has('room')) return;
      u.searchParams.delete('room');
      history.replaceState(null, '', u.pathname + (u.search ? u.search : '') + u.hash);
    }catch(e){}
  }
  function showRoom(nickname, opts){
    opts = opts || {};
    var request = ++visitRequest;
    var account = me;
    var fromRank = !!opts.fromRank;
    if(opts.invite) clearInviteParam();
    getPublicMyRoom(nickname).then(function(r){
      if(request !== visitRequest || account !== me) return;
      if(fromRank && rankModal && rankModal.getAttribute('aria-hidden') === 'true') return;
      if(r.ok === false || typeof r.nickname !== 'string'){
        if(opts.invite){
          window.ClawTown.game.showScreen('myroom');
          var connectionError = /서버에 연결|서버에 연결하지|응답이 비어/.test(r.error || '');
          toast(connectionError ? r.error : '해당 유저의 마이룸을 찾을 수 없어요');
          return;
        }
        toast('지금은 마이룸을 구경할 수 없어요. 잠시 후 다시 시도해 주세요.');
        return;
      }
      var active = document.querySelector('.screen.active');
      visit = { nickname:r.nickname, title_id:r.title_id,
        intro:window.MyRoom.normalizeIntro(r.myroom && r.myroom.intro),
        likes:likeCount(r.like_count), liked:!!r.liked_by_me,
        returnScreen: opts.returnScreen || (active ? active.id.replace(/^screen-/,'') : 'town'),
        tab: opts.tab || rankTab, fromRank: fromRank, pending:false };
      var title = titleById(r.title_id);
      document.getElementById('mrVisitTitle').textContent =
        '🏠 ' + (title ? '[' + title.name + '] ' : '') + r.nickname + ' 님의 마이룸';
      window.MyRoom.renderPublicRoom(r.myroom);
      renderVisitButton();
      var back = document.getElementById('mrVisitBack');
      if(back) back.textContent = fromRank ? '← 랭킹으로' : '← 내 방으로';
      if(fromRank) closeRankings();
      window.ClawTown.game.showScreen('myroom-visit');
      if(back) back.focus();
    });
  }
  function loadVisit(nickname){ showRoom(nickname, { fromRank:true, tab:rankTab }); }
  function returnFromVisit(){
    if(!visit){
      ++visitRequest;
      window.ClawTown.game.showScreen('myroom');
      return;
    }
    var previous = visit;
    visit = null;
    window.ClawTown.game.showScreen(previous.returnScreen);
    if(previous.fromRank) openRankings(previous.tab);
  }
  function pressVisitLike(){
    if(!visit || visit.pending || isOwnRoom(visit.nickname)) return;
    if(!me){
      toast('로그인한 유저만 하트를 누를 수 있어요!');
      open('info');
      return;
    }
    var room = visit, account = me;
    room.pending = true;
    renderVisitButton();
    toggleMyRoomLike(room.nickname,account).then(function(r){
      room.pending = false;
      if(visit !== room) return;
      if(me === account){
        if(r.ok === false || typeof r.liked_by_me !== 'boolean' || r.like_count == null){
          toast('지금은 하트를 변경할 수 없어요. 잠시 후 다시 시도해 주세요.');
        } else {
          room.likes = likeCount(r.like_count);
          room.liked = r.liked_by_me;
        }
      }
      renderVisitButton();
    });
  }
  var ownLikesReady = Promise.resolve(null);
  function renderOwnLikes(){
    var node = document.getElementById('mrOwnLikes');
    if(!node) return;
    var request = ++ownLikesRequest, account = me;
    node.hidden = true;
    ownLikesReady = Promise.resolve(null);   /* 로그인 전에는 좋아요 수를 모른다 — 카드에 '—' 로 표시 */
    if(!account) return;
    ownLikesReady = getPublicMyRoom(account.nickname).then(function(r){
      if(request !== ownLikesRequest || me !== account || r.ok === false || r.like_count == null) return;
      node.textContent = '❤️ 내 방이 받은 좋아요 ' + likeCount(r.like_count).toLocaleString('ko-KR') + '개';
      node.hidden = false;
      return likeCount(r.like_count);
    });
  }

  function openRankings(tab){
    rankModal = document.getElementById('rankModal');
    rankBody = document.getElementById('rankBody');
    if (!rankModal || !rankBody) return;
    rankTab = rankTabInfo(tab || rankTab).id;
    rankModal.classList.remove('hidden');
    requestAnimationFrame(function(){ rankModal.classList.add('on'); });
    rankModal.setAttribute('aria-hidden', 'false');
    renderRankings();
    loadRankings();
  }
  function closeRankings(){
    if (!rankModal) return;
    rankModal.classList.remove('on');
    rankModal.setAttribute('aria-hidden', 'true');
    visitRequest++;
    setTimeout(function(){
      if (rankModal && rankModal.getAttribute('aria-hidden') === 'true') rankModal.classList.add('hidden');
    }, 220);
  }
  /* 🏆 광산 점수 랭킹(프리시즌) — get_mine_weekly_ranking(rank·nickname·title_badge·best_score)
     기존 깊이(m) 랭킹은 내리고 점수제 랭킹으로 교체한다. 서버가 클로타운시장을 빼고 내려주며
     여기서도 한 번 더 거른다. week_key 는 프리시즌 누적('preseason'). */
  function loadScoreRanking(){
    if (rankLoading.mine) { renderRankings(); return; }
    rankLoading.mine = true;
    renderRankings();
    rpcRaw('get_mine_weekly_ranking', { p_limit: 100 }).then(function(res){
      rankLoading.mine = false;
      if (res && res.ok && Array.isArray(res.data)) {
        var rows = res.data.filter(function(r){ return r && r.nickname && normNick(r.nickname) !== '클로타운시장'; })
          .map(function(r){
            return { rank: Math.max(1, Math.floor(Number(r.rank) || 1)), nickname: r.nickname,
                     title_badge: r.title_badge || '', best_score: Math.max(0, Math.floor(Number(r.best_score) || 0)),
                     week_key: r.week_key || 'preseason' };
          });
        var mineRow = null;
        if (me) { for (var i = 0; i < rows.length; i++) if (normNick(rows[i].nickname) === normNick(me.nickname)) { mineRow = rows[i]; break; } }
        scoreRankData = { ok:true, mine: rows, me: mineRow, preseason: rows.length ? rows[0].week_key === 'preseason' : true };
      } else {
        scoreRankData = { ok:false, error:(res && res.error) || '순위를 불러오지 못했어요' };
      }
      renderRankings();
    });
  }
  /* 레벨 탭 — get_level_ranking(rank·nickname·title_id·title_badge·level·total_xp)
     서버가 레벨 DESC → 누적 XP DESC → 먼저 기록한 순으로 내려주며 클로타운시장·0 XP는 뺀다. */
  function loadLevelRanking(){
    if (rankLoading.level) { renderRankings(); return; }
    rankLoading.level = true;
    renderRankings();
    rpcRaw('get_level_ranking', { p_limit: 100 }).then(function(res){
      rankLoading.level = false;
      if (res && res.ok && Array.isArray(res.data)) {
        var rows = res.data.filter(function(r){ return r && r.nickname && normNick(r.nickname) !== '클로타운시장'; })
          .map(function(r){
            return { rank: Math.max(1, Math.floor(Number(r.rank) || 1)), nickname: r.nickname,
                     title_id: r.title_id || null, title_badge: r.title_badge || '',
                     level: Math.max(1, Math.floor(Number(r.level) || 1)),
                     total_xp: Math.max(0, Math.floor(Number(r.total_xp) || 0)) };
          });
        var mineRow = null;
        if (me) { for (var i = 0; i < rows.length; i++) if (normNick(rows[i].nickname) === normNick(me.nickname)) { mineRow = rows[i]; break; } }
        levelRankData = { ok:true, level: rows, me: mineRow };
      } else {
        levelRankData = { ok:false, error:(res && res.error) || '순위를 불러오지 못했어요' };
      }
      renderRankings();
    });
  }
  /* 주간 경험치·알바 실력 탭 — 월요일 0시(한국)부터의 기록
     get_weekly_xp_ranking(rank·nickname·title_badge·week_xp) · get_weekly_parttime_ranking(… skill·potato·sandwich·dish) */
  var WEEK_RPC = { wxp:['get_weekly_xp_ranking', ['week_xp']], job:['get_weekly_parttime_ranking', ['skill', 'potato', 'sandwich', 'dish']] };
  function loadWeekRanking(kind){
    if (rankLoading[kind]) { renderRankings(); return; }
    rankLoading[kind] = true;
    renderRankings();
    rpcRaw(WEEK_RPC[kind][0], { p_limit: 100 }).then(function(res){
      rankLoading[kind] = false;
      if (res && res.ok && Array.isArray(res.data)) {
        var rows = res.data.filter(function(r){ return r && r.nickname && normNick(r.nickname) !== '클로타운시장'; })
          .map(function(r){
            var row = { rank: Math.max(1, Math.floor(Number(r.rank) || 1)), nickname: r.nickname, title_badge: r.title_badge || '' };
            WEEK_RPC[kind][1].forEach(function(k){ row[k] = Math.max(0, Math.floor(Number(r[k]) || 0)); });
            return row;
          });
        var mineRow = null;
        if (me) { for (var i = 0; i < rows.length; i++) if (normNick(rows[i].nickname) === normNick(me.nickname)) { mineRow = rows[i]; break; } }
        weekRankData[kind] = { ok:true, me: mineRow };
        weekRankData[kind][kind] = rows;
      } else {
        weekRankData[kind] = { ok:false, error:'순위를 불러오지 못했어요' };
      }
      renderRankings();
    });
  }
  /* 상시 도감·좋아요 — get_rankings 한 번이면 두 목록과 내 순위가 모두 온다 */
  function loadGeneralRankings(kind){
    if (rankLoading.general) { renderRankings(); return; }
    rankLoading.general = true;
    renderRankings();
    var params = { p_kind: kind || rankTab };
    if (me) { params.p_player_id = me.id; params.p_secret = me.token; }
    rpc('get_rankings', params).then(function(r){
      rankLoading.general = false;
      generalRankData = (r && typeof r === 'object') ? r : { ok:false, error:'응답이 비어 있어요' };
      if (!generalRankData.ok && !generalRankData.error) generalRankData.error = '순위를 불러오지 못했어요';
      renderRankings();
    });
  }
  function loadRankings(kind){
    kind = kind || rankTab;
    if (!sb) {
      if (kind === 'mine') scoreRankData = { ok:false, error:'지금은 서버에 연결할 수 없어요' };
      else if (kind === 'level') levelRankData = { ok:false, error:'지금은 서버에 연결할 수 없어요' };
      else if (WEEK_RPC[kind]) weekRankData[kind] = { ok:false, error:'지금은 서버에 연결할 수 없어요' };
      else generalRankData = { ok:false, error:'지금은 서버에 연결할 수 없어요' };
      renderRankings();
      return;
    }
    if (kind === 'mine') { loadScoreRanking(); return; }
    if (kind === 'level') { loadLevelRanking(); return; }
    if (WEEK_RPC[kind]) { loadWeekRanking(kind); return; }
    loadGeneralRankings(kind);
  }
  function rankDataFor(kind){ return kind === 'mine' ? scoreRankData : kind === 'level' ? levelRankData : WEEK_RPC[kind] ? weekRankData[kind] : generalRankData; }
  function rankLoadingFor(kind){ return !!rankLoading[kind in rankLoading ? kind : 'general']; }
  /* 명예의 전당 — 주간(광산 · 주간 경험치 · 알바 실력) / 상시(도감 · 레벨 · 좋아요).
     도감·좋아요는 서버 get_rankings, 나머지는 각 RPC 의 목록 키와 단위를 맞춘다 */
  var RANK_GROUPS = [{ id:'week', label:'주간', en:'Weekly' }, { id:'all', label:'상시', en:'All-time' }];
  var RANK_TABS = [
    { id:'mine',   group:'week', icon:'🏆', label:'광산', unit:'점', key:'best_score', rankKey:'rank',       empty:'아직 광산 점수 기록이 없어요 — 새싹 광산에서 첫 탐험을 마치고 점수를 남겨 보세요!' },
    { id:'wxp',    group:'week', icon:'✨', label:'주간 경험치', unit:'XP', key:'week_xp', rankKey:'rank',  empty:'이번 주 경험치 기록이 아직 없어요' },
    { id:'job',    group:'week', icon:'🍳', label:'알바 실력', unit:'점', key:'skill', rankKey:'rank',      empty:'이번 주 알바 기록이 아직 없어요' },
    { id:'dex',    group:'all',  icon:'📖', label:'도감', unit:'종', key:'dex_count',    rankKey:'dex_rank',    empty:'아직 도감을 모은 사람이 없어요 — 첫 번째 수집가가 되어 보세요!' },
    { id:'level',  group:'all',  icon:'🎖️', label:'레벨',      unit:'',   key:'total_xp',     rankKey:'rank',        empty:'아직 레벨 기록이 없어요 — 광산 탐험·알바·도감 수집으로 XP를 쌓아 보세요!' },
    { id:'likes',  group:'all',  icon:'💖', label:'좋아요',    unit:'개',  key:'like_count',   rankKey:'like_rank',   empty:'아직 마이룸 좋아요가 없어요' }
  ];
  /* 다음 월요일 0시(한국 시간)까지 남은 시간 */
  function rankWeekLeft(now){
    var DAY = 86400000, k = (now === undefined ? Date.now() : now) + 9 * 3600000;
    var day = Math.floor(k / DAY), ms = (day + 7 - (day + 3) % 7) * DAY - k, h = Math.floor(ms / 3600000);
    return h >= 24 ? Math.floor(h / 24) + '일 남음' : h >= 1 ? h + '시간 남음' : '곧 끝나요';
  }
  function rankTabInfo(kind){
    for (var i = 0; i < RANK_TABS.length; i++) if (RANK_TABS[i].id === kind) return RANK_TABS[i];
    return RANK_TABS[0];
  }
  function fmtNum(value){
    return Math.max(0, Math.floor(Number(value) || 0)).toLocaleString('ko-KR');
  }
  function rankMedal(n){
    if (n >= 1 && n <= 3 && window.ClawArt) return window.ClawArt.slot('medal' + n, { alt: isEn() ? ('#' + n) : (n + '위') });
    if (n === 1) return '<span class="rk-medal m1" aria-label="1위">🥇</span>';
    if (n === 2) return '<span class="rk-medal m2" aria-label="2위">🥈</span>';
    if (n === 3) return '<span class="rk-medal m3" aria-label="3위">🥉</span>';
    return '<span class="rk-no">' + n + '</span>';
  }
  /* 광산 점수(프리시즌) 행 — rank · nickname · title_badge · best_score */
  function rankScoreRow(r){
    var mine = !!(me && normNick(me.nickname) === normNick(r.nickname));
    var rank = likeCount(r.rank) || 0;
    var medal = (rank >= 1 && rank <= 3 && window.ClawArt)
      ? window.ClawArt.slot('medal' + rank, { alt: isEn() ? ('#' + rank) : (rank + '위') })
      : rankMedal(rank);
    var badge = (r.title_badge ? String(r.title_badge) : '').trim();
    var em = badge ? badge.split(' ')[0] : '';
    var title = badge ? badge.split(' ').slice(1).join(' ') : '';
    var sub = title || (isEn() ? 'No title' : '칭호 없음');
    return '<li class="rk-row rk-score-row rk-' + rank + (mine ? ' me' : '') + '">' +
      '<button type="button" class="rk-visit" data-visit="' + esc(r.nickname) + '" aria-label="' + esc(r.nickname) + ' 님의 마이룸 구경">' +
      '<span class="rk-medal-wrap">' + medal + '</span>' +
      '<span class="rk-badge"><span class="rk-ico rk-ico-emoji" aria-hidden="true">' + esc(em || '🐾') + '</span></span>' +
      '<span class="rk-who"><b class="rk-name">' + esc(r.nickname) + '</b><small class="rk-sub">' + esc(sub) + '</small></span>' +
      '<span class="rk-score"><b>' + fmtNum(r.best_score) + '</b><small>' + (isEn() ? 'pts' : '점') + '</small></span></button></li>';
  }
  function rankBadge(r){
    var t = r && r.title_id ? titleById(r.title_id) : null;
    if (t) return titleIconHTML(t, 'rk-ico');
    var em = (r && r.title_badge) ? String(r.title_badge).split(' ')[0] : '';
    return '<span class="rk-ico rk-ico-emoji" aria-hidden="true">' + esc(em || '🐾') + '</span>';
  }
  function isEn(){
    try { return !!(window.I18n && I18n.getLang && I18n.getLang() === 'en'); } catch (e) { return false; }
  }
  function rankSub(r, kind){
    var en = isEn();
    if (kind === 'likes') return en ? 'Likes received' : '받은 좋아요';
    if (kind === 'mine') return en ? 'With ' + fmtNum(r.doll_count) + ' dolls' : '인형 ' + fmtNum(r.doll_count) + '마리와 함께';
    if (kind === 'job') return (en ? ['Potato ', 'Sandwich ', 'Dish '] : ['감자 ', '샌드 ', '접시 ']).map(function(n, i){
      return n + fmtNum(r[['potato', 'sandwich', 'dish'][i]]);
    }).join(' · ');
    if (kind === 'level' || kind === 'wxp') {
      var tb = (r.title_badge ? String(r.title_badge).trim() : '');
      var tn = tb ? tb.split(' ').slice(1).join(' ') : '';
      return tn || (en ? 'No title' : '칭호 없음');
    }
    if (kind === 'dolls') return (en ? 'Codex ' : '도감 ') + fmtNum(r.dex_count) + (en ? '' : '종');
    if (kind === 'coins') return en
      ? 'Codex ' + fmtNum(r.dex_count) + ' · ' + fmtNum(r.doll_count) + ' dolls'
      : '도감 ' + fmtNum(r.dex_count) + '종 · 인형 ' + fmtNum(r.doll_count) + '마리';
    if (kind === 'alba') return en
      ? 'Potatoes ' + fmtNum(r.potato_shifts) + ' · Sandwiches ' + fmtNum(r.sandwich_shifts)
      : '감자 ' + fmtNum(r.potato_shifts) + '회 · 샌드위치 ' + fmtNum(r.sandwich_shifts) + '회';
    return en ? 'Secrets ' + fmtNum(r.secret_count) : '시크릿 ' + fmtNum(r.secret_count) + '종';
  }
  function rankRow(r, kind){
    var mine = !!(me && normNick(me.nickname) === normNick(r.nickname));
    var info = rankTabInfo(kind);
    var rank = likeCount(r.rank);
    var score = (kind === 'level')
      ? '<b>Lv.' + fmtNum(r.level) + '</b><small>' + fmtNum(r.total_xp) + ' XP</small>'
      : '<b>' + fmtNum(r[info.key]) + '</b><small>' + info.unit + '</small>';
    var sub = rankSub(r, kind);
    return '<li class="rk-row rk-' + rank + (mine ? ' me' : '') + '">' +
      '<button type="button" class="rk-visit" data-visit="' + esc(r.nickname) + '" aria-label="' + esc(r.nickname) + ' 님의 마이룸 구경">' +
      rankMedal(rank) +
      '<span class="rk-badge">' + rankBadge(r) + '</span>' +
      '<span class="rk-who"><b class="rk-name">' + esc(r.nickname) + '</b><small class="rk-sub">' + esc(sub) + '</small></span>' +
      '<span class="rk-score' + (kind === 'level' ? ' rk-score-lv' : '') + '">' + score + '</span></button></li>';
  }
  function renderRankings(){
    if (!rankBody) return;
    var tabInfo = rankTabInfo(rankTab);
    var scoreTab = rankTab === 'mine';
    var curData = rankDataFor(rankTab);
    var curLoading = rankLoadingFor(rankTab);
    var html = '<div class="cloud-head rank-head">' +
      '<div class="cloud-logo rank-logo" aria-hidden="true">🏆</div>' +
      '<h2>명예의 전당</h2>' +
      '<p class="cloud-sub"><span class="rank-note">' + (isEn() ? 'Tap a nickname to visit their room' : '닉네임을 눌러 마이룸을 구경해 보세요') + '</span></p>' +
      '</div>';
    html += '<div class="rank-groups" role="group" aria-label="랭킹 종류">';
    RANK_GROUPS.forEach(function(g){
      html += '<button type="button" class="' + (tabInfo.group === g.id ? 'on' : '') + '" data-rgroup="' + g.id + '" aria-pressed="' + (tabInfo.group === g.id) + '">' + (isEn() ? g.en : g.label) + '</button>';
    });
    html += '</div>';
    var groupTabs = RANK_TABS.filter(function(t){ return t.group === tabInfo.group; });
    html += '<div class="cloud-tabs rank-tabs" role="tablist" style="--n:' + groupTabs.length + '">';
    groupTabs.forEach(function(t){
      var ico = (t.id === 'mine' && window.ClawArt)
        ? window.ClawArt.slot('mineTrophy', { w: 15, h: 15, alt: '', cls: 'rk-tab-trophy' })
        : (t.id === 'wxp' && window.ClawArt)
        ? window.ClawArt.slot('xpIcon', { w: 16, h: 16, alt: '', cls: 'rk-tab-level' })
        : ((t.id === 'level' && window.ClawArt)
          ? window.ClawArt.slot('levelBadge', { w: 16, h: 16, alt: '', cls: 'rk-tab-level' })
          : '<span class="rk-tab-ico" aria-hidden="true">' + t.icon + '</span>');
      html += '<button type="button" class="ct-tab' + (rankTab === t.id ? ' on' : '') + '" data-rtab="' + t.id + '" role="tab" aria-selected="' + (rankTab === t.id) + '">' +
        ico + ' <span>' + t.label + '</span></button>';
    });
    html += '</div>';
    /* 주간 탭 안내 1줄 + 남은 시간. 서버가 아직 프리시즌 점수를 주면 광산 탭은 예전 공식을 보여 준다 */
    var preseason = scoreTab && !!(curData && curData.ok && curData.preseason && curData.mine.length);
    var rule = scoreTab ? (preseason ? '' : '이번 주 스테이지 최고 점수 5개의 합이에요. 부활한 판은 빼요.')
      : rankTab === 'wxp' ? '이번 주에 얻은 경험치 합계예요. 새 인형 도감 경험치도 들어가요.'
      : rankTab === 'job' ? '감자·샌드위치·접시 최고 기록을 1000점 만점으로 바꿔 더해요.' : '';
    if (rule) html += '<p class="rk-week"><span>' + rule + '</span><b>' + rankWeekLeft() + '</b></p>';
    /* 🧮 프리시즌 광산 점수에서만 — 점수 계산 공식 1줄 안내 */
    if (preseason) html += '<p class="rk-score-formula">점수 = 깊이×2 + 원석×2 + 무지개×20 + 유물×30 (+토파즈)</p>';

    if (curLoading && !curData) {
      html += '<p class="rank-state">순위를 불러오는 중이에요…</p>';
    } else if (!curData || !curData.ok) {
      html += '<p class="rank-state">' + esc((curData && curData.error) || '순위를 불러오지 못했어요') +
        '</p><button type="button" class="cloud-ghost rank-retry" data-rank="retry">다시 불러오기</button>';
    } else {
      var source = curData[rankTab];
      var list = Array.isArray(source) ? source : [];
      if (rankTab === 'likes' || rankTab === 'dex') list = list.filter(function(row){ return normNick(row.nickname) !== '클로타운시장'; });
      if (rankTab === 'likes') list = list.slice(0,20);
      if (!list.length) {
        if (scoreTab) {
          html += '<div class="rank-empty-score">' +
            (window.ClawArt ? window.ClawArt.slot('mineTrophy', { w: 52, h: 52, cls: 'rank-empty-trophy', alt: '' }) : '') +
            '<p class="rank-state">' + esc(tabInfo.empty) + '</p></div>';
        } else {
          html += '<p class="rank-state">' + (Array.isArray(source) ? tabInfo.empty : '순위를 아직 불러올 수 없어요') + '</p>';
        }
      } else if (scoreTab) {
        html += '<ol class="rk-list rk-list-score">';
        list.forEach(function(r){ html += rankScoreRow(r); });
        html += '</ol>';
      } else {
        html += '<ol class="rk-list">';
        list.forEach(function(r){ html += rankRow(r, rankTab); });
        html += '</ol>';
      }
      html += '<div class="rk-me-wrap">';
      if (scoreTab) {
        if (curData.me) {
          var sm = curData.me;
          html += '<div class="rk-me"><span class="rk-me-label">내 순위</span>' +
            '<b class="rk-me-rank">' + (isEn() ? '#' + sm.rank : sm.rank + '위') + '</b>' +
            '<span class="rk-me-score"><b>' + fmtNum(sm.best_score) + '</b>' + (isEn() ? 'pts' : '점') + '</span></div>';
        } else if (me) {
          html += '<div class="rk-me quiet"><span class="rk-me-label">내 순위</span><span class="rk-me-score">' +
            (isEn() ? 'No score yet — finish a mine run to join the ranking' : '아직 점수 기록이 없어요 — 광산 탐험을 마치면 순위에 올라요') + '</span></div>';
        } else {
          html += '<button type="button" class="rk-me rk-login" data-rank="login">' +
            '<span class="rk-me-label">내 순위</span><span class="rk-me-score">로그인하면 내 순위도 볼 수 있어요 ›</span></button>';
        }
      } else if (curData.me) {
        var m = curData.me;
        var myRank = m.nickname === '클로타운 시장' ? 0 : likeCount(m[tabInfo.rankKey]);
        var myScore = (rankTab === 'level')
          ? '<b>Lv.' + fmtNum(m.level) + '</b> · ' + fmtNum(m.total_xp) + ' XP'
          : '<b>' + fmtNum(m[tabInfo.key]) + '</b>' + tabInfo.unit +
            (rankTab === 'dex' ? ' · 시크릿 ' + fmtNum(m.secret_count) + '종' : '');
        html += '<div class="rk-me"><span class="rk-me-label">내 순위</span>' +
          '<b class="rk-me-rank">' + (myRank ? myRank + '위' : '순위 없음') + '</b>' +
          '<span class="rk-me-score">' + myScore + '</span></div>';
      } else if (me) {
        html += '<div class="rk-me quiet"><span class="rk-me-label">내 순위</span><span class="rk-me-score">' +
          (rankTab === 'level'
            ? (isEn() ? 'No level record yet — earn XP from mine runs, shifts and the codex!' : '아직 레벨 기록이 없어요 — 광산 탐험·알바·도감 수집으로 XP를 쌓아 보세요!')
            : WEEK_RPC[rankTab] ? '100위 안에 들면 순위가 보여요'
            : '이 계정은 랭킹에 표시되지 않아요') + '</span></div>';
      } else {
        html += '<button type="button" class="rk-me rk-login" data-rank="login">' +
          '<span class="rk-me-label">내 순위</span><span class="rk-me-score">로그인하면 내 순위도 볼 수 있어요 ›</span></button>';
      }
      html += '</div>';
    }

    rankBody.innerHTML = html;
    function goTab(nextTab){
      if (!nextTab || nextTab === rankTab) return;
      rankTab = nextTab;
      /* 해당 탭 데이터가 아직 없으면(또는 이전에 실패했으면) 그 묶음을 자동으로 불러온다 */
      var d = rankDataFor(rankTab);
      if (d && d.ok) renderRankings();
      else loadRankings(rankTab);
    }
    rankBody.querySelectorAll('[data-rtab]').forEach(function(btn){
      btn.addEventListener('click', function(){ goTab(btn.getAttribute('data-rtab')); });
    });
    rankBody.querySelectorAll('[data-rgroup]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var g = btn.getAttribute('data-rgroup');
        if (rankTabInfo(rankTab).group !== g) goTab(RANK_TABS.filter(function(t){ return t.group === g; })[0].id);
      });
    });
    rankBody.querySelectorAll('[data-visit]').forEach(function(btn){
      btn.addEventListener('click',function(){ loadVisit(btn.getAttribute('data-visit')); });
    });
    rankBody.querySelectorAll('[data-rank]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var act = btn.getAttribute('data-rank');
        if (act === 'retry') { loadRankings(); return; }
        if (act === 'login') { closeRankings(); open('info'); }
      });
    });
  }

  /* ---------- 초기화 ---------- */
  function init(){
    renderTopbar();
    if(document.querySelector('#screen-myroom.active')) renderOwnLikes();
    document.getElementById('mrVisitBack').addEventListener('click',returnFromVisit);
    document.getElementById('mrVisitLike').addEventListener('click',pressVisitLike);
    document.addEventListener('claw:screen',function(e){
      if(!e.detail) return;
      if(e.detail.name === 'myroom') renderOwnLikes();
      if(e.detail.name !== 'myroom-visit') visit = null;
      renderTopbar();
    });
    /* 언어를 바꾸면 상단바 안내(로그인 / 방을 여는 중…)도 그 언어로 다시 그린다.
       닉네임·소개는 사용자가 쓴 글이라 그대로 둔다. */
    document.addEventListener('claw:i18n', renderTopbar);
    /* 햄버거 메뉴의 낮/밤 전환(#themeBtn)과 상태를 계속 맞춘다 */
    document.addEventListener('claw:theme', paintThemePickers);
    document.addEventListener('claw:vibration', paintVibePickers);
    onChange(function(){
      if(document.querySelector('#screen-myroom.active')) renderOwnLikes();
      if(!visit) return;
      var room = visit, account = me;
      getPublicMyRoom(room.nickname).then(function(r){
        if(visit !== room || me !== account || room.pending || r.ok === false || r.like_count == null) return;
        room.likes = likeCount(r.like_count);
        room.liked = !!r.liked_by_me;
        room.title_id = r.title_id;
        room.intro = window.MyRoom.normalizeIntro(r.myroom && r.myroom.intro);
        renderTopbar();
        renderVisitButton();
      });
    });
    var pb = document.getElementById('btnProfile');
    if (pb) pb.addEventListener('click', function(event){
      var person = visit || me;
      var title = person && titleById(person.title_id);
      if (title && event.target.closest('.prof-ico')) {
        toast(title.name);
        return;
      }
      if (visit) {
        window.ClawTown.game.openModal('<div class="cloud-head visit-head"><h2>' + esc(visit.nickname) + '</h2>' +
          (title ? '<p class="visit-title">' + titleIconHTML(title, 'cs-title-ico') + '<span>' + esc(title.name) + '</span></p>' : '') +
          (visit.intro ? '<p class="visit-intro">' + esc(visit.intro) + '</p>' : '') + '</div>');
        return;
      }
      if (!me && !welcomeClosed()) open('login', {welcome:true});
      else open('info');
    });
    var cb = document.getElementById('btnCoupon');
    if (cb) cb.addEventListener('click', function(){ open('coupon'); });
    var mc = document.getElementById('cloudClose');
    if (mc) mc.addEventListener('click', close);
    var cm = document.getElementById('cloudModal');
    if (cm) cm.addEventListener('click', function(ev){ if (ev.target === cm) close(); });
    var rb = document.getElementById('btnRank');
    if (rb) rb.addEventListener('click', function(){ openRankings('mine'); });
    var rc = document.getElementById('rankClose');
    if (rc) rc.addEventListener('click', closeRankings);
    var rm = document.getElementById('rankModal');
    if (rm) rm.addEventListener('click', function(ev){ if (ev.target === rm) closeRankings(); });
    document.addEventListener('keydown', function(ev){
      if (ev.key !== 'Escape') return;
      if (modal && modal.classList.contains('on')) close();
      if (rankModal && rankModal.classList.contains('on')) closeRankings();
    });
    if (new URLSearchParams(location.search).get('account') === 'delete') {
      markWelcomeClosed();
      open('delete');
    }
    startTicker();
    /* 다시 방문한 기기 — 서버의 최신 상태(코인·티켓·히든 칭호)를 먼저 받아 이 기기를 맞춘다 */
    if (me) bootSync();
    /* 세이브가 우편 보상 누계를 잃었으면 서버 값으로 조용히 되살린다 */
    if (me) ensureMailboxBaseline();
    var invitedRoom = new URLSearchParams(location.search).get('room');
    if(invitedRoom && invitedRoom.trim()){
      window.ClawTown.cloud.visitMyRoom(invitedRoom.trim(), {invite:true, returnScreen:'myroom'});
      return;
    }

  }
  onChange(renderTopbar);

  function fountainRequest(action,id){
    if(!me) return Promise.resolve({ok:false,error:'로그인이 필요해요'});
    var params = {p_player_id:me.id,p_secret:me.token};
    if(action === 'claim') params.p_milestone_id = id || null;
    return rpc({status:'get_wish_fountain',wish:'make_fountain_wish',claim:'claim_wish_milestones'}[action],params);
  }

  window.ClawTown.cloud = window.ClawCloud = {
    get account(){ return me; },
    ownRoomLikes: function(){ return ownLikesReady; },
    getNickname: function(){ return me ? (me.nickname || '') : ''; },
    fountainRequest: fountainRequest,
    isLoggedIn: function(){ return !!me; },
    /* 로그인·복원이 끝나 이 기기의 자동 저장이 허용된 상태인지 (검증·디버깅용) */
    isSynced: function(){ return saveAllowed(); },
    open: open, close: close,
    openRankings: openRankings, closeRankings: closeRankings,
    /* 우편함 등 어디서든 '그 사람 마이룸 구경'으로 이동 */
    visitMyRoom: function(nickname, opts){ showRoom(nickname, opts); },
    isMayor: isMayor,
    rpc: rpc, rpcRaw: rpcRaw,
    saveIdle: saveIdle,
    applyPlayer: applyPlayer, applyGrant: applyGrant,
    titleById: titleById,
    saveSoon: saveSoon, pushSave: pushSave,
    /* 현재 이 기기가 알고 있는 서버 save_seq (검증·디버깅용) */
    saveSeq: function(){ return baseSeqOf(me); },
    /* 서버 최신 상태로 다시 맞추기 (탭 복귀·테스트·디버깅) */
    refresh: refreshFromServer,
    postCollection: function(name){
      if(me) return rpc('post_live_event',{p_player_id:me.id,p_secret:me.token,p_event_type:'collection',p_doll_name:name,p_stars:0});
    },
    postPull: postPull,
    redeem: redeem, setTitle: setTitle,
    titles: TITLES, unlocked: unlocked, ctx: ctx, progressOf: progressOf, rarity: RARITY,
    titleSeasonHidden: titleSeasonHidden,
    onChange: onChange,
    /* 두 기기·계정 세이브 병합 규칙 (검증·디버깅용) */
    _mergeCloudRoom: mergeCloudRoom,
    _reloadTopbar: renderTopbar
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
