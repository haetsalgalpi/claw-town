/* =========================================================
   kitchen-data.js — 🌱 내 텃밭 · 마을 식당 요리 데이터 + 중앙 밸런스 설정
   ---------------------------------------------------------
   · 작물 23종(ClawTown-Crops-21.zip + ClawTown-Dairy.zip)과
     작물 ID → 식재료 ID 연결(1:1, 표시명·번역문을 저장 키로 쓰지 않는다).
   · 마을 식당 FOOD_MENU 14종의 레시피 초안(재료 종류 + 조작 한 종류).
   · 그림: assets/kitchen/crops/*.webp (23종 × 4역할 = 92참조, 공유 포함 86개 파일)
     · seed(씨앗 자루) → 종자 선택
     · young(새싹) / mature(성숙) → 밭
     · harvest(수확물) → 재고·조리 화면
     · 공유 새싹: cucumber-young(오이·단호박·수박·젖소호박),
                   fluffy-wheat-young(포근밀·둥지풀·벼),
                   lemon-young(레몬나무·사과나무)
       파일명으로 작물 ID를 추론하지 않고 이 표의 참조만 쓴다.

   ★★★ 중앙 밸런스 설정 ★★★
   수치(재배 시간·수확량·씨앗값·해금 조건·재료 수량·조리비·숙련도)는
   아래 BALANCE 한 곳에만 둔다. 이 파일 밖에 수치를 하드코딩하지 않는다.
   - BALANCE.DEV  : 시험용 개발값 (지금 이 브랜치가 쓰는 값)
   - BALANCE.LIVE : 운영값 — 모모 검토 + 시은 승인 전까지 null (미확정)
   운영값이 확정되면 BALANCE.LIVE 를 채우고 BALANCE.status = 'LIVE' 로 바꾼다.
   ========================================================= */
(function (root) {
  'use strict';

  var ASSET_BASE = 'assets/kitchen/crops/';
  var TOOL_BASE = 'assets/kitchen/tools/';

  /* =========================================================
     ★ 중앙 밸런스 설정 (여기 한 곳만 고치면 게임 전체에 반영)
     ========================================================= */
  var BALANCE = {
    status: 'PROVISIONAL_DEV',   // 'PROVISIONAL_DEV' | 'LIVE' — 운영 배포 전에는 DEV 금지
    BUFF_MS: 900000,              // 음식 버프 지속 15분 (사양 확정값)
    /* ---------- 시험용 개발값 (모모 검토 전 · 운영 배포 금지) ---------- */
    DEV: {
      crop: {
        growMs: 30000,            // 파종 → 성숙까지 30초 (시험값)
        yieldPerHarvest: 1,       // 수확 1회당 식재료 1개 (시험값)
        seedCost: 2,              // 파종 비용 2코인 (시험값 — 새 계정 시작 20코인으로 딸기우유 1회 가능: 2+2+15=19)
        unlock: null,             // 해금 조건 없음 — 전 작물 처음부터 가능 (시험값)
        overrides: {}             // { 작물ID: { growMs, yieldPerHarvest, seedCost, unlock } } 작물별 예외
      },
      dish: {
        ingredientQty: 1,         // 모든 재료 1개씩 소모 (시험값)
        qtyOverrides: {},         // { 메뉴ID: { 식재료ID: 수량 } } 메뉴별 예외
        /* 기존 FOOD_MENU 코인 가격을 그대로 사용 (시험값) */
        cost: {
          'strawberry-milk': 15, 'lemonade': 15, 'hot-chocolate': 10,
          'toast': 20, 'sandwich': 20, 'omelette': 35, 'stew': 25,
          'cutlet': 40, 'hamburg': 30, 'pancake': 25, 'pudding': 15,
          'shortcake': 40, 'apple-pie': 20, 'parfait': 40
        }
      },
      /* 조리 5엔진 시험값 — 단계 성공에 실패 벌점 없음(같은 단계 재시도) */
      cook: {
        pour: { maxMl: 300, targetMin: 180, targetMax: 220, rateMlPerSec: 60, tickMl: 50 },
        stir: { turns: 4 },
        chop: { cuts: 3 },
        flip: { sweepMs: 2600, zoneMin: 0.40, zoneMax: 0.60 }
      },
      /* 숙련도 — 기준 확정 전까지 미적용. 자동 반복 조리도 비활성. */
      mastery: null,
      autoRepeat: false
    },
    /* ---------- 운영값 (미확정 — 모모 검토 후 기입) ---------- */
    LIVE: null
  };

  function liveReady() { return BALANCE.status === 'LIVE' && !!BALANCE.LIVE; }
  function active() { return liveReady() ? BALANCE.LIVE : BALANCE.DEV; }

  /* ---------- 작물 23종 ---------- */
  /* 순서 = crops.json(21종) + crops-dairy.json(2종) 그대로 */
  var CROPS = [
    { id: 'potato',         ko: '감자',     en: 'Potato',            ingredient: 'potato',     ingredientKo: '감자',   ingredientEn: 'Potato',    seed: 'potato-seed.webp',         young: 'potato-young.webp',        mature: 'potato-mature.webp',         harvest: 'potato-harvest.webp' },
    { id: 'carrot',         ko: '당근',     en: 'Carrot',            ingredient: 'carrot',     ingredientKo: '당근',   ingredientEn: 'Carrot',    seed: 'carrot-seed.webp',         young: 'carrot-young.webp',        mature: 'carrot-mature.webp',         harvest: 'carrot-harvest.webp' },
    { id: 'corn',           ko: '옥수수',   en: 'Corn',              ingredient: 'corn',       ingredientKo: '옥수수', ingredientEn: 'Corn',      seed: 'corn-seed.webp',           young: 'corn-young.webp',          mature: 'corn-mature.webp',           harvest: 'corn-harvest.webp' },
    { id: 'onion',          ko: '양파',     en: 'Onion',             ingredient: 'onion',      ingredientKo: '양파',   ingredientEn: 'Onion',     seed: 'onion-seed.webp',          young: 'onion-young.webp',         mature: 'onion-mature.webp',          harvest: 'onion-harvest.webp' },
    { id: 'eggplant',       ko: '가지',     en: 'Eggplant',          ingredient: 'eggplant',   ingredientKo: '가지',   ingredientEn: 'Eggplant',  seed: 'eggplant-seed.webp',       young: 'eggplant-young.webp',      mature: 'eggplant-mature.webp',       harvest: 'eggplant-harvest.webp' },
    { id: 'kabocha',        ko: '단호박',   en: 'Kabocha Squash',    ingredient: 'kabocha',    ingredientKo: '단호박', ingredientEn: 'Kabocha Squash', seed: 'kabocha-seed.webp',   young: 'cucumber-young.webp',      mature: 'kabocha-mature.webp',        harvest: 'kabocha-harvest.webp' },
    { id: 'sweet-potato',   ko: '고구마',   en: 'Sweet Potato',      ingredient: 'sweet-potato', ingredientKo: '고구마', ingredientEn: 'Sweet Potato', seed: 'sweet-potato-seed.webp', young: 'sweet-potato-young.webp', mature: 'sweet-potato-mature.webp',  harvest: 'sweet-potato-harvest.webp' },
    { id: 'watermelon',     ko: '수박',     en: 'Watermelon',        ingredient: 'watermelon', ingredientKo: '수박',   ingredientEn: 'Watermelon', seed: 'watermelon-seed.webp',    young: 'cucumber-young.webp',      mature: 'watermelon-mature.webp',     harvest: 'watermelon-harvest.webp' },
    { id: 'lettuce',        ko: '양상추',   en: 'Lettuce',           ingredient: 'lettuce',    ingredientKo: '양상추', ingredientEn: 'Lettuce',   seed: 'lettuce-seed.webp',        young: 'lettuce-young.webp',       mature: 'lettuce-mature.webp',        harvest: 'lettuce-harvest.webp' },
    { id: 'cucumber',       ko: '오이',     en: 'Cucumber',          ingredient: 'cucumber',   ingredientKo: '오이',   ingredientEn: 'Cucumber',  seed: 'cucumber-seed.webp',       young: 'cucumber-young.webp',      mature: 'cucumber-mature.webp',       harvest: 'cucumber-harvest.webp' },
    { id: 'tomato',         ko: '토마토',   en: 'Tomato',            ingredient: 'tomato',     ingredientKo: '토마토', ingredientEn: 'Tomato',    seed: 'tomato-seed.webp',         young: 'tomato-young.webp',        mature: 'tomato-mature.webp',         harvest: 'tomato-harvest.webp' },
    { id: 'strawberry',     ko: '딸기',     en: 'Strawberry',        ingredient: 'strawberry', ingredientKo: '딸기',   ingredientEn: 'Strawberry', seed: 'strawberry-seed.webp',    young: 'strawberry-young.webp',    mature: 'strawberry-mature.webp',     harvest: 'strawberry-harvest.webp' },
    { id: 'milk-squash',    ko: '젖소호박', en: 'Milk Squash',       ingredient: 'milk',       ingredientKo: '우유',   ingredientEn: 'Milk',      seed: 'milk-squash-seed.webp',    young: 'cucumber-young.webp',      mature: 'milk-squash-mature.webp',    harvest: 'milk-squash-harvest.webp' },
    { id: 'fluffy-wheat',   ko: '포근밀',   en: 'Fluffy Wheat',      ingredient: 'flour',      ingredientKo: '밀가루', ingredientEn: 'Flour',     seed: 'fluffy-wheat-seed.webp',   young: 'fluffy-wheat-young.webp',  mature: 'fluffy-wheat-mature.webp',   harvest: 'fluffy-wheat-harvest.webp' },
    { id: 'nest-grass',     ko: '둥지풀',   en: 'Nest Grass',        ingredient: 'egg',        ingredientKo: '달걀',   ingredientEn: 'Egg',       seed: 'nest-grass-seed.webp',     young: 'fluffy-wheat-young.webp',  mature: 'nest-grass-mature.webp',     harvest: 'nest-grass-harvest.webp' },
    { id: 'steak-mushroom', ko: '고기버섯', en: 'Steak Mushroom',    ingredient: 'meat',       ingredientKo: '고기',   ingredientEn: 'Meat',      seed: 'steak-mushroom-seed.webp', young: 'steak-mushroom-young.webp', mature: 'steak-mushroom-mature.webp', harvest: 'steak-mushroom-harvest.webp' },
    { id: 'chocolate-bean', ko: '초코칩콩', en: 'Chocolate Bean',    ingredient: 'chocolate',  ingredientKo: '초콜릿', ingredientEn: 'Chocolate', seed: 'chocolate-bean-seed.webp', young: 'chocolate-bean-young.webp', mature: 'chocolate-bean-mature.webp', harvest: 'chocolate-bean-harvest.webp' },
    { id: 'sugar-cane',     ko: '각설탕수수', en: 'Sugar Cane',      ingredient: 'sugar',      ingredientKo: '설탕',   ingredientEn: 'Sugar',     seed: 'sugar-cane-seed.webp',     young: 'sugar-cane-young.webp',    mature: 'sugar-cane-mature.webp',     harvest: 'sugar-cane-harvest.webp' },
    { id: 'lemon',          ko: '레몬나무', en: 'Lemon Tree',        ingredient: 'lemon',      ingredientKo: '레몬',   ingredientEn: 'Lemon',     seed: 'lemon-seed.webp',          young: 'lemon-young.webp',         mature: 'lemon-mature.webp',          harvest: 'lemon-harvest.webp' },
    { id: 'apple',          ko: '사과나무', en: 'Apple Tree',        ingredient: 'apple',      ingredientKo: '사과',   ingredientEn: 'Apple',     seed: 'apple-seed.webp',          young: 'lemon-young.webp',         mature: 'apple-mature.webp',          harvest: 'apple-harvest.webp' },
    { id: 'rice',           ko: '벼',       en: 'Rice Plant',        ingredient: 'rice',       ingredientKo: '쌀',     ingredientEn: 'Rice',      seed: 'rice-seed.webp',           young: 'fluffy-wheat-young.webp',  mature: 'rice-mature.webp',           harvest: 'rice-harvest.webp' },
    { id: 'cheese-tulip',   ko: '치즈튤립', en: 'Cheese Tulip',      ingredient: 'cheese',     ingredientKo: '치즈',   ingredientEn: 'Cheese',    seed: 'cheese-tulip-seed.webp',   young: 'cheese-tulip-young.webp',  mature: 'cheese-tulip-mature.webp',   harvest: 'cheese-tulip-harvest.webp' },
    { id: 'butter-cube',    ko: '버터큐브풀', en: 'Butter Cube Grass', ingredient: 'butter',    ingredientKo: '버터',   ingredientEn: 'Butter',    seed: 'butter-cube-seed.webp',    young: 'butter-cube-young.webp',   mature: 'butter-cube-mature.webp',    harvest: 'butter-cube-harvest.webp' }
  ];

  /* 조리 메뉴 14종에 쓰이지 않는 6종 — 데이터·그림은 두되 기본 추천 파종 목록에서 뺀다 */
  var UNUSED_CROPS = ['cucumber', 'corn', 'eggplant', 'kabocha', 'sweet-potato', 'watermelon'];

  /* ---------- 레시피 초안 14종 (FOOD_MENU ID 그대로) ---------- */
  var RECIPE_ORDER = [
    'strawberry-milk', 'lemonade', 'hot-chocolate', 'toast', 'sandwich',
    'omelette', 'stew', 'cutlet', 'hamburg', 'pancake', 'pudding',
    'shortcake', 'apple-pie', 'parfait'
  ];
  var RECIPE_BY = Object.create(null);
  /* ★ 조리 5엔진 단계 순서 (14메뉴) — 기본 2단계, 크림스튜만 3단계 ★
     · pour(붓기): liquid = LIQUIDS 키
     · chop(썰기): ings = 도마에 오르는 재료(3번 썰기)
     · stir(섞기): ings = 볼 속에 들어가는 재료(한 바퀴 4칸)
     · flip(굽기): ings = 팬에 굽는 재료(노란 구간에서 위로 튕기기)
     · topping(토핑): ings = 순서대로 쌓는 재료(2×2 트레이)
     short = 메뉴 카드용 한 줄 효과 요약 (전체 문구는 game.js FOOD_MENU) */
  var RECIPES = {
    'strawberry-milk': { ingredients: ['strawberry', 'milk'], short: { ko: '알바 +15%', en: 'Job +15%' }, steps: [
      { type: 'pour', liquid: 'milk', ings: ['milk'] },
      { type: 'stir', ings: ['strawberry', 'milk'] }
    ] },
    'lemonade': { ingredients: ['lemon', 'sugar'], short: { ko: '성장 +20%', en: 'Growth +20%' }, steps: [
      { type: 'pour', liquid: 'syrup', ings: ['sugar'] },
      { type: 'stir', ings: ['lemon', 'sugar'] }
    ] },
    'hot-chocolate': { ingredients: ['chocolate', 'milk'], short: { ko: '판매 +15%', en: 'Sale +15%' }, steps: [
      { type: 'pour', liquid: 'milk', ings: ['milk'] },
      { type: 'stir', ings: ['chocolate', 'milk'] }
    ] },
    'toast': { ingredients: ['flour', 'butter'], short: { ko: '가구 -5%', en: 'Furniture -5%' }, steps: [
      { type: 'topping', ings: ['flour', 'butter'] },
      { type: 'flip', ings: ['flour', 'butter'] }
    ] },
    'sandwich': { ingredients: ['flour', 'meat', 'cheese', 'lettuce'], short: { ko: '씨앗 유지 +10%p', en: 'Seed save +10%p' }, steps: [
      { type: 'chop', ings: ['lettuce'] },
      { type: 'topping', ings: ['flour', 'meat', 'cheese', 'lettuce'] }
    ] },
    'omelette': { ingredients: ['rice', 'egg', 'tomato'], short: { ko: '도안 -10%', en: 'Design -10%' }, steps: [
      { type: 'chop', ings: ['tomato'] },
      { type: 'flip', ings: ['rice', 'egg', 'tomato'] }
    ] },
    'stew': { ingredients: ['milk', 'potato', 'carrot'], short: { ko: '교환 -10%', en: 'Trade -10%' }, steps: [
      { type: 'chop', ings: ['potato', 'carrot'] },
      { type: 'pour', liquid: 'cream', ings: ['milk'] },
      { type: 'stir', ings: ['milk', 'potato', 'carrot'] }
    ] },
    'cutlet': { ingredients: ['meat', 'flour', 'egg'], short: { ko: '추가 획득 +10%p', en: 'Bonus +10%p' }, steps: [
      { type: 'topping', ings: ['meat', 'flour', 'egg'] },
      { type: 'flip', ings: ['meat', 'flour', 'egg'] }
    ] },
    'hamburg': { ingredients: ['meat', 'onion', 'egg'], short: { ko: '교환 추가 +20%p', en: 'Trade +20%p' }, steps: [
      { type: 'chop', ings: ['onion'] },
      { type: 'flip', ings: ['meat', 'onion', 'egg'] }
    ] },
    'pancake': { ingredients: ['flour', 'milk', 'egg'], short: { ko: '수확량 +20%', en: 'Harvest +20%' }, steps: [
      { type: 'pour', liquid: 'batter', ings: ['flour', 'milk', 'egg'] },
      { type: 'flip', ings: ['flour', 'milk', 'egg'] }
    ] },
    'pudding': { ingredients: ['milk', 'egg', 'sugar'], short: { ko: '알바 2배 +10%p', en: '2x job +10%p' }, steps: [
      { type: 'pour', liquid: 'milk', ings: ['milk'] },
      { type: 'stir', ings: ['egg', 'sugar'] }
    ] },
    'shortcake': { ingredients: ['strawberry', 'flour', 'milk'], short: { ko: '별빛 단추 +2%p', en: 'Star +2%p' }, steps: [
      { type: 'chop', ings: ['strawberry'] },
      { type: 'topping', ings: ['flour', 'milk', 'strawberry'] }
    ] },
    'apple-pie': { ingredients: ['apple', 'flour', 'butter'], short: { ko: '도안 분해 +20%', en: 'Dismantle +20%' }, steps: [
      { type: 'chop', ings: ['apple'] },
      { type: 'topping', ings: ['flour', 'butter'] }
    ] },
    'parfait': { ingredients: ['strawberry', 'milk', 'chocolate'], short: { ko: '보석 환급 +10%p', en: 'Refund +10%p' }, steps: [
      { type: 'pour', liquid: 'chocolate', ings: ['milk', 'chocolate'] },
      { type: 'topping', ings: ['strawberry', 'chocolate'] }
    ] }
  };
  RECIPE_ORDER.forEach(function (id) { RECIPE_BY[id] = RECIPES[id]; });

  var GESTURES = {
    pour:    { ko: '붓기', en: 'Pour' },
    chop:    { ko: '썰기', en: 'Chop' },
    stir:    { ko: '섞기', en: 'Stir' },
    flip:    { ko: '굽기', en: 'Flip' },
    topping: { ko: '토핑', en: 'Top' }
  };

  /* 붓기 액체 — 어떤 주전자 그림을 쓸지 (우유·크림·반죽 = 젖소 주전자 / 물·시럽·초콜릿 = 연두 주전자) */
  var LIQUIDS = {
    milk:      { ko: '우유',   en: 'Milk',      pitcher: 'pitcher-milk.webp' },
    cream:     { ko: '생크림', en: 'Cream',     pitcher: 'pitcher-milk.webp' },
    batter:    { ko: '반죽',   en: 'Batter',    pitcher: 'pitcher-milk.webp' },
    syrup:     { ko: '시럽',   en: 'Syrup',     pitcher: 'pitcher-water.webp' },
    water:     { ko: '물',     en: 'Water',     pitcher: 'pitcher-water.webp' },
    chocolate: { ko: '초콜릿', en: 'Chocolate', pitcher: 'pitcher-water.webp' }
  };

  /* 조리 도구 그림 10종 (투명 WebP) */
  var TOOLS = ['pitcher-milk', 'pitcher-water', 'mixing-bowl', 'wooden-spoon', 'cutting-board',
    'kitchen-knife', 'skillet-pan', 'serving-board', 'burner-base', 'measuring-cup'];

  /* ---------- 인덱스 ---------- */
  var CROP_BY = Object.create(null), ING_BY = Object.create(null), CROP_OF_ING = Object.create(null), INGREDIENT_ORDER = [], INGREDIENTS = Object.create(null);
  CROPS.forEach(function (c) {
    CROP_BY[c.id] = c;
    INGREDIENT_ORDER.push(c.ingredient);
    CROP_OF_ING[c.ingredient] = c.id;
    INGREDIENTS[c.ingredient] = {
      id: c.ingredient, ko: c.ingredientKo, en: c.ingredientEn, crop: c.id
    };
    ING_BY[c.ingredient] = INGREDIENTS[c.ingredient];
  });
  var UNUSED_SET = Object.create(null);
  UNUSED_CROPS.forEach(function (id) { UNUSED_SET[id] = true; });
  var RECOMMENDED_CROPS = CROPS.filter(function (c) { return !UNUSED_SET[c.id]; }).map(function (c) { return c.id; });

  /* ---------- 설정 조회 도우미 (활성 = DEV 또는 LIVE) ---------- */
  function cropCfg(cropId) {
    var b = active(), base = b.crop, ov = (base.overrides && base.overrides[cropId]) || {};
    return {
      growMs: (ov.growMs != null ? ov.growMs : base.growMs),
      yieldPerHarvest: (ov.yieldPerHarvest != null ? ov.yieldPerHarvest : base.yieldPerHarvest),
      seedCost: (ov.seedCost != null ? ov.seedCost : base.seedCost),
      unlock: (ov.unlock !== undefined ? ov.unlock : base.unlock)
    };
  }
  function growMs(cropId) { return cropCfg(cropId).growMs; }
  function yieldOf(cropId) { return cropCfg(cropId).yieldPerHarvest; }
  function seedCost(cropId) { return cropCfg(cropId).seedCost; }
  function unlockOf(cropId) { return cropCfg(cropId).unlock; }
  function dishCost(dishId) {
    var b = active();
    var v = b.dish.cost[dishId];
    return (typeof v === 'number' && isFinite(v)) ? v : null;
  }
  function ingredientQty(dishId, ingId) {
    var b = active(), ov = (b.dish.qtyOverrides && b.dish.qtyOverrides[dishId]) || {};
    var v = (ov[ingId] != null ? ov[ingId] : b.dish.ingredientQty);
    return (typeof v === 'number' && isFinite(v)) ? v : 1;
  }
  /* 메뉴의 필요 재료 목록: [{ id, qty, crop }] — 레시피 초안 순서 */
  function recipeById(dishId) {
    return (typeof dishId === 'string' && RECIPE_BY[dishId]) ? RECIPE_BY[dishId] : null;
  }
  function dishIngredients(dishId) {
    var r = recipeById(dishId);
    if (!r) return [];
    return r.ingredients.map(function (ing) {
      return { id: ing, qty: ingredientQty(dishId, ing), crop: CROP_OF_ING[ing] };
    });
  }
  function recipesUsingIngredient(ingId) {
    var out = [];
    RECIPE_ORDER.forEach(function (id) {
      if (RECIPES[id].ingredients.indexOf(ingId) >= 0) out.push(id);
    });
    return out;
  }

  /* ---------- 조리 단계 조회 ---------- */
  function stepsOf(dishId) {
    var r = recipeById(dishId);
    return r && Array.isArray(r.steps) ? r.steps : [];
  }
  function stepCount(dishId) { return stepsOf(dishId).length; }
  function shortEffect(dishId, lang) {
    var r = recipeById(dishId);
    if (!r || !r.short) return '';
    return (lang || langOf()) === 'en' ? r.short.en : r.short.ko;
  }
  function cookCfg(type) {
    var b = active();
    var c = b.cook && b.cook[type];
    return c || (BALANCE.DEV.cook && BALANCE.DEV.cook[type]) || null;
  }
  function liquidById(id) { return (typeof id === 'string' && LIQUIDS[id]) ? LIQUIDS[id] : null; }

  /* ---------- 그림 경로 ---------- */
  function asset(file) { return ASSET_BASE + file; }
  function tool(file) {
    var name = String(file || '').replace(/\.webp$/, '');
    return TOOLS.indexOf(name) >= 0 ? TOOL_BASE + name + '.webp' : '';
  }
  function sprite(cropId, role) {
    var c = CROP_BY[cropId];
    if (!c) return '';
    if (role !== 'seed' && role !== 'young' && role !== 'mature' && role !== 'harvest') return '';
    return ASSET_BASE + c[role];
  }
  function cropOfIngredient(ingId) { return ING_BY[ingId] ? CROP_BY[ING_BY[ingId].crop] : null; }

  /* 표시명 — 언어별 */
  function langOf() {
    try { return (root.I18n && root.I18n.getLang) ? root.I18n.getLang() : 'ko'; } catch (e) { return 'ko'; }
  }
  function nameOfCrop(cropId, lang) {
    var c = CROP_BY[cropId]; if (!c) return '';
    return (lang || langOf()) === 'en' ? c.en : c.ko;
  }
  function nameOfIngredient(ingId, lang) {
    var i = ING_BY[ingId]; if (!i) return '';
    return (lang || langOf()) === 'en' ? i.en : i.ko;
  }
  function gestureName(g, lang) {
    var x = GESTURES[g]; if (!x) return '';
    return (lang || langOf()) === 'en' ? x.en : x.ko;
  }

  var KitchenData = {
    ASSET_BASE: ASSET_BASE,
    BALANCE: BALANCE,
    buffMs: function () { return active().BUFF_MS || BALANCE.BUFF_MS || 900000; },
    FIELD_PLOTS: 9,
    LEGACY_FIELD_PLOTS: 4,
    cropCfg: cropCfg, growMs: growMs, yieldOf: yieldOf, seedCost: seedCost, unlockOf: unlockOf,
    dishCost: dishCost, ingredientQty: ingredientQty, dishIngredients: dishIngredients,
    recipesUsingIngredient: recipesUsingIngredient,
    crops: CROPS, cropById: function (id) { return CROP_BY[id] || null; },
    cropOrder: CROPS.map(function (c) { return c.id; }),
    ingredients: INGREDIENTS, ingredientOrder: INGREDIENT_ORDER,
    ingredientById: function (id) { return ING_BY[id] || null; },
    cropOfIngredient: cropOfIngredient, cropIdOfIngredient: function (ing) { return CROP_OF_ING[ing] || null; },
    recipes: RECIPES, recipeById: recipeById, recipeOrder: RECIPE_ORDER,
    stepsOf: stepsOf, stepCount: stepCount, shortEffect: shortEffect,
    cookCfg: cookCfg, liquidById: liquidById, liquids: LIQUIDS,
    gestures: GESTURES, gestureName: gestureName,
    unusedCrops: UNUSED_CROPS.slice(), recommendedCrops: RECOMMENDED_CROPS.slice(),
    isRecommended: function (cropId) { return !!CROP_BY[cropId] && !UNUSED_SET[cropId]; },
    ASSET_TOOLS: TOOL_BASE, TOOLS: TOOLS, tool: tool,
    asset: asset, sprite: sprite,
    nameOfCrop: nameOfCrop, nameOfIngredient: nameOfIngredient,
    activeBalance: active, liveReady: liveReady
  };

  root.KitchenData = KitchenData;
  if (typeof module !== 'undefined' && module.exports) module.exports = KitchenData;
})(typeof window !== 'undefined' ? window : globalThis);
