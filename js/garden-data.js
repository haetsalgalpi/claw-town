/* =========================================================
   마법의 정원 — 데이터 (V1 확정 기획서 · 2026-12-14)
   · 식물 24종 (★8 · ★★7 · ★★★6 · SECRET 3) — 이름·생산 특성·기본 수확량
   · 씨앗 4종 (15·40·160·500코인 / 1·3·10·30분 / 수확량 ×1·×2·×5·×12)
   · 물뿌리개 Lv.1~10 (배율 ×1.2~×3.0 · 누적 80,000코인 + 별빛 보석 158)
   · 밭 9칸 (1~3 무료 · 4~9 = 300·500·800·1,200·2,000·3,000)
   · 도감 등급 완성 보상 · 한정 칭호 '꽃의 마법사'
   그림은 assets/garden/... 의 완성 그림을 쓰고, 없으면 js/garden.js 의 SVG 로 그린다.
   ========================================================= */
(function (root) {
  'use strict';

  /* 등급 — 별 표기·색 */
  var GRADES = {
    common: { key: 'common', label: '★', stars: 1, name: '일반', color: '#7fae72', tint: '#eaf6e2' },
    uncommon: { key: 'uncommon', label: '★★', stars: 2, name: '중급', color: '#7f6ec4', tint: '#eee9ff' },
    rare: { key: 'rare', label: '★★★', stars: 3, name: '희귀', color: '#d4557e', tint: '#ffe7ee' },
    secret: { key: 'secret', label: 'SECRET', stars: 4, name: '전설', color: '#c8912f', tint: '#fff4d8' },
  };
  var GRADE_ORDER = ['common', 'uncommon', 'rare', 'secret'];

  /* 생산 특성 5종 — 수확 재료 배율·별빛 단추 확률 */
  var TRAITS = {
    cotton: { key: 'cotton', name: '솜 생산형', short: '솜', mul: { cotton: 1.2 }, button: 1, line: '몽글솜 +20%' },
    thread: { key: 'thread', name: '실 생산형', short: '실', mul: { thread: 1.2 }, button: 1, line: '실타래 +20%' },
    cloth: { key: 'cloth', name: '원단 생산형', short: '원단', mul: { cloth: 1.2 }, button: 1, line: '자투리 원단 +20%' },
    balance: { key: 'balance', name: '균형형', short: '균형', mul: { cotton: 1.1, thread: 1.1, cloth: 1.1 }, button: 1, line: '일반 재료 전체 +10%' },
    star: { key: 'star', name: '별빛형', short: '별빛', mul: {}, button: 2, line: '별빛 단추 확률 ×2' },
  };

  /* 완성 식물 그림 경로 — PR #29 로 들어온 24종 그대로 */
  var P = {
    common: {
      cotton: 'assets/garden/plants/1star/05-hydrangea.webp',
      daisy: 'assets/garden/plants/1star/06-daisy.webp',
      bells: 'assets/garden/plants/1star/07-bells.webp',
      bunny: 'assets/garden/plants/1star/08-bunny-tail.webp',
      lily: 'assets/garden/plants/1star/01-lily.webp',
      tulip: 'assets/garden/plants/1star/02-tulip.webp',
      foliage: 'assets/garden/plants/1star/03-foliage.webp',
      sunflower: 'assets/garden/plants/1star/04-sunflower.webp',
    },
    uncommon: {
      bluebells: 'assets/garden/plants/2star/01-blue-bells.webp',
      stars: 'assets/garden/plants/2star/02-star-flowers.webp',
      mushroom: 'assets/garden/plants/2star/03-cloud-mushroom.webp',
      clover: 'assets/garden/plants/2star/04-rainbow-clover.webp',
      flame: 'assets/garden/plants/2star/05-flame-lily.webp',
      orchid: 'assets/garden/plants/2star/06-orchid.webp',
      butterfly: 'assets/garden/plants/2star/07-butterfly.webp',
    },
    rare: {
      rose: 'assets/garden/plants/3star/01-galaxy-rose.webp',
      crystal: 'assets/garden/plants/3star/02-crystal-lily.webp',
      tree: 'assets/garden/plants/3star/03-star-tree.webp',
      lotus: 'assets/garden/plants/3star/04-pearl-lotus.webp',
      twilight: 'assets/garden/plants/3star/05-twilight-bells.webp',
      glass: 'assets/garden/plants/3star/06-glass-flower.webp',
    },
    secret: {
      fairy: 'assets/garden/plants/secret/01-fairy.webp',
      seasons: 'assets/garden/plants/secret/02-seasons.webp',
      galaxy: 'assets/garden/plants/secret/03-galaxy-tree.webp',
    },
  };

  /* 24종 — arch 는 SVG 폴백 그림 모양, trait 은 생산 특성 */
  var PLANTS = [
    /* ---------- ★ 일반 8 ---------- */
    { id: 'cotton_candy_flower', name: '솜사탕꽃', grade: 'common', trait: 'cotton', arch: 'poof',
      img: P.common.cotton, c1: '#ffc4dd', c2: '#fff3f9', c3: '#8fd3a0',
      desc: '구름처럼 폭신한 분홍 꽃송이. 만지면 솜사탕 냄새가 살짝 나요.' },
    { id: 'butter_daisy', name: '버터 데이지', grade: 'common', trait: 'balance', arch: 'daisy',
      img: P.common.daisy, c1: '#ffe6a8', c2: '#f7b955', c3: '#8ccf9a',
      desc: '아침마다 버터 한 조각을 얹은 듯 노랗게 피어나는 데이지.' },
    { id: 'strawberry_bell', name: '딸기방울꽃', grade: 'common', trait: 'cloth', arch: 'bell',
      img: P.common.bells, c1: '#ff8f9e', c2: '#ffe1e6', c3: '#84c98f',
      desc: '딸기 모양 방울이 바람에 조랑조랑. 흔들면 새콤한 향이 퍼져요.' },
    { id: 'rabbit_tail_grass', name: '토끼꼬리풀', grade: 'common', trait: 'cotton', arch: 'grass',
      img: P.common.bunny, c1: '#fff1d8', c2: '#e9cfa6', c3: '#9ccf9f',
      desc: '토끼 꼬리처럼 폭신한 이삭이 달린 풀. 쓰다듬으면 몰랑몰랑해요.' },
    { id: 'milk_drop_flower', name: '우유방울꽃', grade: 'common', trait: 'cotton', arch: 'drop',
      img: P.common.lily, c1: '#ffffff', c2: '#ffeccd', c3: '#9fd6a8',
      desc: '우유빛 방울이 조랑조랑 매달린 꽃. 코를 대면 달콤하고 포근한 냄새가 나요.' },
    { id: 'peach_tulip', name: '복숭아 튤립', grade: 'common', trait: 'cloth', arch: 'tulip',
      img: P.common.tulip, c1: '#ffb08f', c2: '#ff8a6b', c3: '#87c98f',
      desc: '복숭아빛으로 물든 튤립. 꽃잎 끝이 살짝 발그레해요.' },
    { id: 'mint_ribbon_grass', name: '민트 리본풀', grade: 'common', trait: 'thread', arch: 'grass',
      img: P.common.foliage, c1: '#9fe6c9', c2: '#65c9a6', c3: '#4fae8b',
      desc: '민트빛과 크림빛이 번갈아 든 잎풀. 정원사들이 작은 선물을 묶을 때 써요.' },
    { id: 'mini_sunflower', name: '꼬마 해바라기', grade: 'common', trait: 'balance', arch: 'sunflower',
      img: P.common.sunflower, c1: '#ffd166', c2: '#b07a35', c3: '#84c98f',
      desc: '손바닥만 한 해바라기. 해를 닮아서인지 하루 종일 웃고 있어요.' },

    /* ---------- ★★ 중급 7 ---------- */
    { id: 'moon_lily_valley', name: '달빛 은방울꽃', grade: 'uncommon', trait: 'thread', arch: 'bell', glow: true,
      img: P.uncommon.bluebells, c1: '#e8f0ff', c2: '#ffe9a8', c3: '#8fb7d6',
      desc: '달빛을 머금으면 은은하게 빛나는 푸른 방울꽃. 밤에만 향이 진해져요.' },
    { id: 'star_candy_flower', name: '별사탕꽃', grade: 'uncommon', trait: 'star', arch: 'star', glow: true,
      img: P.uncommon.stars, c1: '#ffe07a', c2: '#ff9ec6', c3: '#8ccf9a',
      desc: '별 모양 꽃잎이 사탕처럼 반짝여요. 하나 따서 먹으면 달다고 해요.' },
    { id: 'cloud_mushroom', name: '구름버섯', grade: 'uncommon', trait: 'cotton', arch: 'cluster',
      img: P.uncommon.mushroom, c1: '#c9d8ff', c2: '#a48ff0', c3: '#8ccf9a',
      desc: '구름을 닮은 갓 아래에 잔별이 내려앉은 버섯. 만지면 폭신해요.' },
    { id: 'rainbow_clover', name: '무지개 클로버', grade: 'uncommon', trait: 'balance', arch: 'clover', rainbow: true,
      img: P.uncommon.clover, c1: '#ffb3c7', c2: '#a9d8ff', c3: '#b6e6a8',
      desc: '잎마다 다른 빛을 품은 클로버. 비 온 뒤에 가장 선명해져요.' },
    { id: 'fairy_candle', name: '요정의 촛불', grade: 'uncommon', trait: 'thread', arch: 'candle', glow: true,
      img: P.uncommon.flame, c1: '#fff0c2', c2: '#ffb35c', c3: '#8ccf9a',
      desc: '꽃잎 끝이 작은 촛불처럼 타오르는 백합. 요정들이 길을 잃지 않게 밤새 켜 둬요.' },
    { id: 'pearl_orchid', name: '진주 난초', grade: 'uncommon', trait: 'cloth', arch: 'orchid',
      img: P.uncommon.orchid, c1: '#fff6fb', c2: '#e7d2f0', c3: '#8cc9a8',
      desc: '꽃잎마다 진주 같은 이슬이 맺혀요. 조용한 방에 두면 향이 오래가요.' },
    { id: 'butterfly_flower', name: '나비꽃', grade: 'uncommon', trait: 'cloth', arch: 'butterfly',
      img: P.uncommon.butterfly, c1: '#b6a8ff', c2: '#ffd6ec', c3: '#87c98f',
      desc: '나비가 앉은 줄 알았는데 꽃이었어요. 바람이 불면 같이 팔랑여요.' },

    /* ---------- ★★★ 희귀 6 ---------- */
    { id: 'aurora_rose', name: '오로라 장미', grade: 'rare', trait: 'cloth', arch: 'rose', glow: true,
      img: P.rare.rose, c1: '#ff9ec6', c2: '#8fd8ff', c3: '#7fc59a',
      desc: '꽃잎을 넘길 때마다 초록·보라·분홍빛이 번지는 장미. 오로라를 담았다고 해요.' },
    { id: 'crystal_lily', name: '수정 백합', grade: 'rare', trait: 'thread', arch: 'lily', glow: true,
      img: P.rare.crystal, c1: '#cdeeff', c2: '#ffffff', c3: '#8fd6c4',
      desc: '유리처럼 맑은 꽃잎. 낮에는 햇빛을, 밤에는 별빛을 모아 빛나요.' },
    { id: 'star_candy_tree', name: '별사탕 나무', grade: 'rare', trait: 'star', arch: 'tree', glow: true,
      img: P.rare.tree, c1: '#ffd97a', c2: '#ff9ec6', c3: '#6fbb8c',
      desc: '가지마다 별사탕이 열리는 작은 나무. 흔들면 사르르 소리가 나요.' },
    { id: 'dreaming_lotus', name: '꿈꾸는 연꽃', grade: 'rare', trait: 'cotton', arch: 'lotus', glow: true,
      img: P.rare.lotus, c1: '#ffc7e0', c2: '#fff3c8', c3: '#84c9a8',
      desc: '물 위에 떠서 꿈을 피우는 연꽃. 달빛 아래에서 천천히 열려요.' },
    { id: 'crescent_flower', name: '초승달 꽃', grade: 'rare', trait: 'star', arch: 'bell', glow: true,
      img: P.rare.twilight, c1: '#c9d8ff', c2: '#ffe9a8', c3: '#7f9fc4',
      desc: '황혼 무렵 남색으로 물드는 초승달 모양 꽃. 밤에 피면 달이 가까워진대요.' },
    { id: 'glasshouse_flower', name: '유리온실 꽃', grade: 'rare', trait: 'balance', arch: 'glass', glow: true,
      img: P.rare.glass, c1: '#bfe6ff', c2: '#ffd9ec', c3: '#8ccf9a',
      desc: '유리처럼 투명한 꽃잎이 겹겹이. 온실 밖으로는 향이 새어 나가지 않아요.' },

    /* ---------- SECRET 전설 3 ---------- */
    { id: 'star_world_tree', name: '은하수를 품은 세계수', grade: 'secret', trait: 'star', arch: 'worldtree', glow: true,
      img: P.secret.galaxy, c1: '#ffd97a', c2: '#b6a8ff', c3: '#6fbb8c',
      desc: '수백 개의 별을 가지에 매달고 있는 세계수. 정원에서 가장 오래된 생명이에요.' },
    { id: 'sleeping_flower_fairy', name: '잠자는 꽃의 요정', grade: 'secret', trait: 'balance', arch: 'fairy', glow: true,
      img: P.secret.fairy, c1: '#ffc4dd', c2: '#fff3c8', c3: '#8ccf9a',
      desc: '꽃잎 침대에서 새근새근 잠든 요정. 깨우지 말고 조용히 물만 주세요.' },
    { id: 'flower_of_time', name: '영원의 꽃', grade: 'secret', trait: 'star', arch: 'clock', glow: true,
      img: P.secret.seasons, c1: '#ffe7a8', c2: '#c9b6ff', c3: '#7fc59a',
      desc: '봄·여름·가을·겨울의 빛이 한 송이에 겹친 꽃. 꽃잎을 세면 계절이 바뀌어요.' },
  ];

  /* 씨앗 4종 — 수량으로 사서 인벤토리에 두고, 파종할 때 1개씩 쓴다
     reqCanLv = 이 씨앗을 살 수 있는 물뿌리개 레벨(상점 구매만 제한, 이미 가진 씨앗 심기는 자유) */
  var SEEDS = [
    { id: 1, name: '일반 씨앗', price: 15, seconds: 60, yieldMul: 1, reqCanLv: 1, img: 'assets/garden/seed-cream.webp',
      c1: '#cdebc8', c2: '#8cc98a',
      odds: { common: 75, uncommon: 20, rare: 4.9, secret: 0.1 }, line: '기본 1분 · 수확량 ×1' },
    { id: 2, name: '중급 씨앗', price: 40, seconds: 180, yieldMul: 2, reqCanLv: 3, img: 'assets/garden/seed-green.webp',
      c1: '#d8d0ff', c2: '#8d7be0',
      odds: { common: 40, uncommon: 45, rare: 14.5, secret: 0.5 }, line: '기본 3분 · 수확량 ×2' },
    { id: 3, name: '고급 씨앗', price: 160, seconds: 600, yieldMul: 5, reqCanLv: 5, img: 'assets/garden/seed-violet.webp',
      c1: '#ffd0dc', c2: '#e06a8e',
      odds: { common: 0, uncommon: 60, rare: 38, secret: 2 }, line: '기본 10분 · 수확량 ×5' },
    { id: 4, name: '희귀 씨앗', price: 500, seconds: 1800, yieldMul: 12, reqCanLv: 8, img: 'assets/garden/seed-star.webp',
      c1: '#ffe6ad', c2: '#d19a2e',
      odds: { common: 0, uncommon: 0, rare: 90, secret: 10 }, line: '기본 30분 · 수확량 ×12' },
  ];

  /* 밭 — 1~3 무료, 4~9 순서대로 해금 (누적 7,800코인) */
  var PLOT_UNLOCK_COSTS = [300, 500, 800, 1200, 2000, 3000];
  var FREE_PLOTS = 3;
  var PLOT_COUNT = 9;

  /* 물뿌리개 — 물을 주면 '남은 성장 시간'에 이 배율이 붙는다 */
  var CAN = [
    { lv: 1, mul: 1.2, coins: 0, gems: 0, img: 'assets/garden/can-cream.webp', name: '크림 물뿌리개' },
    { lv: 2, mul: 1.3, coins: 500, gems: 0, img: 'assets/garden/can-cream.webp', name: '크림 물뿌리개' },
    { lv: 3, mul: 1.4, coins: 1000, gems: 0, img: 'assets/garden/can-green.webp', name: '민트 물뿌리개' },
    { lv: 4, mul: 1.5, coins: 2000, gems: 3, img: 'assets/garden/can-green.webp', name: '민트 물뿌리개' },
    { lv: 5, mul: 1.7, coins: 3500, gems: 5, img: 'assets/garden/can-pink.webp', name: '분홍 꽃 물뿌리개' },
    { lv: 6, mul: 1.9, coins: 5000, gems: 10, img: 'assets/garden/can-pink.webp', name: '분홍 꽃 물뿌리개' },
    { lv: 7, mul: 2.1, coins: 8000, gems: 15, img: 'assets/garden/can-blue.webp', name: '은빛 푸른수정 물뿌리개' },
    { lv: 8, mul: 2.3, coins: 12000, gems: 25, img: 'assets/garden/can-blue.webp', name: '은빛 푸른수정 물뿌리개' },
    { lv: 9, mul: 2.5, coins: 18000, gems: 40, img: 'assets/garden/can-purple.webp', name: '황금 별 물뿌리개' },
    { lv: 10, mul: 3.0, coins: 30000, gems: 60, img: 'assets/garden/can-purple.webp', name: '황금 별 물뿌리개' },
  ];

  /* 등급별 기본 수확량 [최소, 최대] */
  var GRADE_YIELD = {
    common: { cotton: [1, 3], thread: [0, 1], cloth: [0, 0] },
    uncommon: { cotton: [2, 4], thread: [0, 2], cloth: [0, 1] },
    rare: { cotton: [3, 6], thread: [1, 3], cloth: [0, 2] },
    secret: { cotton: [5, 10], thread: [2, 5], cloth: [1, 3] },
  };

  /* 별빛 단추 기본 확률(%) — 씨앗 등급 × 식물 등급 */
  var BUTTON_CHANCE = {
    1: { common: 0.1, uncommon: 0.5, rare: 3, secret: 15 },
    2: { common: 0.3, uncommon: 1, rare: 5, secret: 25 },
    3: { uncommon: 3, rare: 10, secret: 40 },
    4: { rare: 20, secret: 70 },
  };

  /* 도감 등급 완성 보상 — 계정당 최초 1회 */
  var DEX_REWARDS = {
    common: { coins: 500, seeds: { 2: 5 }, label: '★ 일반 8종' },
    uncommon: { coins: 1000, seeds: { 3: 5 }, label: '★★ 중급 7종' },
    rare: { coins: 2000, seeds: { 4: 5 }, label: '★★★ 희귀 6종' },
    secret: { gems: 20, label: 'SECRET 3종' },
    all: { coins: 5000, gems: 30, title: 'flower_magician', label: '전체 24종' },
  };

  /* 재료 판매 — 정원에서 수확한 기본 재료 3종을 코인으로 판매한다 (별빛 단추·별빛 보석·유물 제외)
     광산 재료(일반 원석·무지개 원석) 단가는 js/mine-data.js 의 MINE_SELL 에 있다.
     씨앗 값(15·40·160·500) 대비 전체적으로 1.2~1.4배 안팎이 남도록 잡은 단가:
     일반 씨앗 ~1.2배 · 중급 ~1.4배 · 고급 ~1.15배 · 희귀 ~1.37배 (밭·물뿌리개를 더 키우기 전에는 크게 남지 않는다)
     상점 구매 정가(js/workshop-data.js materialShop 7·11·16)와 추천 특가(-25% → 5·8·12)가
     판매가보다 높거나 같아서 사서 되팔아도 코인이 늘지 않는다. */
  var SELL_ORDER = ['cotton', 'thread', 'cloth'];
  var SELL_PRICES = { cotton: 5, thread: 8, cloth: 12 };
  var SELL_MATS = {
    cotton: { key: 'cotton', name: '몽글솜', icon: '☁️', img: 'assets/workshop/cotton.webp', price: 5 },
    thread: { key: 'thread', name: '실타래', icon: '🧵', img: 'assets/workshop/thread.webp', price: 8 },
    cloth: { key: 'cloth', name: '자투리 원단', icon: '🧶', img: 'assets/workshop/cloth.webp', price: 12 },
  };

  /* 성장 단계 — 물을 주지 않아도 기본 속도로 자란다 */
  var STAGES = ['planted', 'sprout1', 'sprout2', 'bud', 'bloomed'];
  var STAGE_LABEL = {
    locked: '잠긴 밭', empty: '빈 밭', planted: '씨앗', sprout1: '새싹',
    sprout2: '잎이 자라는 중', bud: '꽃봉오리', bloomed: '활짝',
  };

  /* 실제 리소스 경로 (PR #29) */
  var ASSETS = {
    bg: 'assets/garden/garden.jpg',
    plot: {
      locked: 'assets/garden/plot-wild.webp',
      empty: 'assets/garden/plot-dry.webp',
      planted: 'assets/garden/plot-dry.webp',
      sprout1: 'assets/garden/plot-wet.webp',
      sprout2: 'assets/garden/plot-wet.webp',
      bud: 'assets/garden/plot-wet.webp',
      bloomed: 'assets/garden/plot-wet.webp',
    },
    grow: {
      planted: 'assets/garden/grow-seed.webp',
      sprout1: 'assets/garden/grow-sprout.webp',
      sprout2: 'assets/garden/grow-leaves.webp',
      bud: 'assets/garden/grow-bud.webp',
    },
    plant: function (id) { return 'assets/garden/plants/' + id + '.webp'; },
    plantManifest: 'assets/garden/plants/manifest.json',
  };

  var BY_ID = {};
  PLANTS.forEach(function (p) { BY_ID[p.id] = p; });

  root.GardenData = {
    GRADES: GRADES, GRADE_ORDER: GRADE_ORDER, TRAITS: TRAITS,
    PLANTS: PLANTS, BY_ID: BY_ID,
    SEEDS: SEEDS, seedById: function (id) { return SEEDS[(id | 0) - 1] || SEEDS[0]; },
    PLOT_COUNT: PLOT_COUNT, FREE_PLOTS: FREE_PLOTS, PLOT_UNLOCK_COSTS: PLOT_UNLOCK_COSTS,
    CAN: CAN, canByLevel: function (lv) { return CAN[Math.max(1, Math.min(10, lv)) - 1]; },
    canLook: function (lv) { return CAN[Math.max(1, Math.min(10, lv)) - 1]; },
    GRADE_YIELD: GRADE_YIELD, BUTTON_CHANCE: BUTTON_CHANCE, DEX_REWARDS: DEX_REWARDS,
    SELL_ORDER: SELL_ORDER, SELL_PRICES: SELL_PRICES, SELL_MATS: SELL_MATS,
    STAGES: STAGES, STAGE_LABEL: STAGE_LABEL,
    ASSETS: ASSETS,
    plantById: function (id) { return BY_ID[id] || null; },
    plantsByGrade: function (g) { return PLANTS.filter(function (p) { return p.grade === g; }); },
    traitOf: function (p) { return TRAITS[p && p.trait] || TRAITS.balance; },
    asset: function (path) { return 'assets/garden/' + path; },
  };
})(window);
