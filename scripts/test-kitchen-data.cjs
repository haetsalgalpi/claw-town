/* 🌱🍳 내 텃밭 · 마을 식당 요리 — 데이터 · 그림 · 5엔진 단계 연결 자동 검사
   실행: node scripts/test-kitchen-data.cjs
   · 작물 23종 × 4역할 = 92참조, 고유 WebP 86개 존재/참조 확인
   · 작물 ID ↔ 식재료 ID 분리(1:1), 레시피 14종 ↔ FOOD_MENU 14종 연결(누락·오타 0)
   · 조리 5엔진(pour·chop·stir·flip·topping) 14메뉴 단계 순서(기본 2단계 · 크림스튜만 3단계)
   · 도구 그림 10종(투명 알파 WebP · 용량 상한) · 액체→주전자 연결
   · 중앙 밸런스 설정(BALANCE) 개발값/운영값 분리 · 밭 9칸(예전 4칸 승계 상수)
   · index.html 캐시버스팅 · 화면 구조(부제 없음) · i18n 영어 키 커버리지 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const D = require('../js/kitchen-data.js');
const gameSrc = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
const indexSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const cloudSrc = fs.readFileSync(path.join(ROOT, 'js/cloud.js'), 'utf8');
const kitchenSrc = fs.readFileSync(path.join(ROOT, 'js/kitchen.js'), 'utf8');
const kitchenCss = fs.readFileSync(path.join(ROOT, 'css/kitchen.css'), 'utf8');
const coreSrc = fs.readFileSync(path.join(ROOT, 'js/kitchen-core.js'), 'utf8');

/* ---------- 1) FOOD_MENU (game.js) 파싱 ---------- */
const foodBlock = gameSrc.match(/var FOOD_MENU = \[([\s\S]*?)\]\.map\(/);
ok(foodBlock, 'game.js FOOD_MENU 블록');
const foods = [];
const re = /\['([^']+)',\s*'([^']+)',\s*(\d+),\s*'([^']+)',\s*(-?\d+),\s*'([^']+)'\]/g;
let m;
while ((m = re.exec(foodBlock[1]))) {
  foods.push({ id: m[1], name: m[2], price: +m[3], effect: m[4], value: +m[5], desc: m[6] });
}
ok(foods.length === 14, 'FOOD_MENU 14종 (실제 ' + foods.length + ')');
ok(new Set(foods.map(f => f.id)).size === 14, 'FOOD_MENU ID 고유');
ok(D.recipeOrder.length === 14 && D.recipeOrder.every((id, i) => id === foods[i].id), '레시피 순서/ID = FOOD_MENU ID 그대로');

/* ---------- 2) 작물 23종 · 식재료 ID 분리 ---------- */
ok(D.crops.length === 23, '작물 23종');
ok(new Set(D.cropOrder).size === 23, '작물 ID 고유');
ok(D.ingredientOrder.length === 23 && new Set(D.ingredientOrder).size === 23, '식재료 ID 23종 고유');
const expectMap = {
  'milk-squash': 'milk', 'fluffy-wheat': 'flour', 'nest-grass': 'egg', 'steak-mushroom': 'meat',
  'chocolate-bean': 'chocolate', 'sugar-cane': 'sugar', 'rice': 'rice', 'cheese-tulip': 'cheese',
  'butter-cube': 'butter', 'lemon': 'lemon', 'apple': 'apple'
};
let selfCount = 0;
D.crops.forEach(c => {
  ok(typeof c.id === 'string' && /^[a-z0-9-]+$/.test(c.id), '작물 ID 슬러그 ' + c.id);
  ok(typeof c.ingredient === 'string' && /^[a-z0-9-]+$/.test(c.ingredient), '식재료 ID 슬러그 ' + c.ingredient);
  ok(!/[가-힣]/.test(c.ingredient), '식재료 키에 한글 표시명 금지 ' + c.ingredient);
  if (expectMap[c.id]) ok(c.ingredient === expectMap[c.id], c.id + ' → ' + c.ingredient);
  else { ok(c.ingredient === c.id, c.id + ' 자체 수확'); selfCount++; }
  const ing = D.ingredientById(c.ingredient);
  ok(ing && ing.crop === c.id, '식재료 → 작물 역참조 ' + c.ingredient);
});
ok(selfCount === 12, '나머지 12종 자체 수확 (실제 ' + selfCount + ')');
ok(Object.keys(expectMap).length === 11, '매핑 11종');

/* ---------- 3) 작물 그림 92참조 · 고유 WebP 86개 ---------- */
const spriteDir = path.join(ROOT, 'assets/kitchen/crops');
const disk = fs.readdirSync(spriteDir).filter(f => f.endsWith('.webp')).sort();
let refs = 0; const used = new Set();
const roles = ['seed', 'young', 'mature', 'harvest'];
D.crops.forEach(c => {
  roles.forEach(role => {
    const rel = D.sprite(c.id, role);
    refs++;
    ok(rel === 'assets/kitchen/crops/' + c[role], 'sprite 경로 ' + c.id + '/' + role);
    ok(c[role].endsWith('.webp'), 'webp 파일 ' + c[role]);
    used.add(c[role]);
    const fp = path.join(ROOT, rel);
    ok(fs.existsSync(fp) && fs.statSync(fp).size > 500, '파일 존재 ' + rel);
    const buf = fs.readFileSync(fp).subarray(0, 12);
    ok(buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP', 'WebP 헤더 ' + rel);
  });
});
ok(refs === 92, '참조 92개 (실제 ' + refs + ')');
ok(used.size === 86, '고유 WebP 86개 (실제 ' + used.size + ')');
ok(disk.length === 86, '디스크 WebP 86개 (실제 ' + disk.length + ')');
ok(disk.every(f => used.has(f)), '디스크 파일 전부 참조됨');
ok(D.sprite('kabocha', 'young') === D.sprite('milk-squash', 'young') &&
   D.sprite('watermelon', 'young') === D.sprite('cucumber', 'young') &&
   D.sprite('nest-grass', 'young') === D.sprite('fluffy-wheat', 'young') &&
   D.sprite('rice', 'young') === D.sprite('fluffy-wheat', 'young') &&
   D.sprite('apple', 'young') === D.sprite('lemon', 'young'), '공유 새싹 3그룹');
ok(D.sprite('kabocha', 'mature') !== D.sprite('cucumber', 'mature'), '성숙 그림은 작물별로 따로');
ok(D.sprite('nope', 'seed') === '' && D.sprite('potato', 'bad') === '', '잘못된 참조는 빈 문자열');

/* ---------- 4) 도구 그림 10종 — 투명 WebP · 용량 ---------- */
const EXPECT_TOOLS = ['pitcher-milk', 'pitcher-water', 'mixing-bowl', 'wooden-spoon', 'cutting-board',
  'kitchen-knife', 'skillet-pan', 'serving-board', 'burner-base', 'measuring-cup'];
ok(D.TOOLS.length === 10 && EXPECT_TOOLS.every(t => D.TOOLS.includes(t)), '조리 도구 10종 상수');
const toolDir = path.join(ROOT, 'assets/kitchen/tools');
const toolDisk = fs.readdirSync(toolDir).filter(f => f.endsWith('.webp')).sort();
ok(toolDisk.length === 10, '도구 WebP 정확히 10개 (실제 ' + toolDisk.length + ')');
EXPECT_TOOLS.forEach(name => {
  const rel = D.tool(name);
  ok(rel === 'assets/kitchen/tools/' + name + '.webp', 'tool 경로 ' + name);
  const fp = path.join(ROOT, rel);
  ok(fs.existsSync(fp), '도구 파일 존재 ' + rel);
  const size = fs.statSync(fp).size;
  ok(size > 8 * 1024 && size <= 120 * 1024, name + ' 용량 적정(' + Math.round(size / 1024) + 'KB)');
  const b = fs.readFileSync(fp);
  ok(b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP', name + ' WebP 헤더');
  const x = b.indexOf('VP8X');
  ok(x >= 0 && (b[x + 8] & 0x10) !== 0, name + ' 알파 채널 플래그(투명 WebP)');
});
ok(D.tool('nope') === '' && D.tool('') === '' && D.tool('../../x') === '', '알 수 없는 도구 이름은 빈 문자열');
/* 액체 6종 → 주전자 그림 연결 */
['milk', 'cream', 'batter', 'syrup', 'water', 'chocolate'].forEach(l => {
  const liq = D.liquidById(l);
  ok(liq && typeof liq.ko === 'string' && typeof liq.en === 'string' && liq.ko !== liq.en, '액체 ' + l + ' 표시명');
  ok(fs.existsSync(path.join(ROOT, 'assets/kitchen/tools', liq.pitcher)), '액체 주전자 파일 ' + l + ' → ' + liq.pitcher);
});
['milk', 'cream', 'batter'].forEach(l => ok(D.liquidById(l).pitcher === 'pitcher-milk.webp', l + ' = 젖소 주전자'));
['syrup', 'water', 'chocolate'].forEach(l => ok(D.liquidById(l).pitcher === 'pitcher-water.webp', l + ' = 연두 주전자'));
ok(D.liquidById('nope') === null, '모르는 액체');
/* 실제로 생성된 모든 도구가 UI/CSS/LIQUIDS 어딘가에서 쓰인다 */
EXPECT_TOOLS.forEach(name => {
  const usedByLiq = Object.keys(D.liquids).some(l => D.liquids[l].pitcher === name + '.webp');
  const inJs = new RegExp("toolUri\\('" + name + "'\\)").test(kitchenSrc);
  ok(usedByLiq || inJs, '도구 사용처 존재 ' + name);
});

/* ---------- 5) 추천 파종 · 미사용 6종 ---------- */
ok(D.unusedCrops.length === 6 && D.recommendedCrops.length === 17, '추천 17 · 제외 6');
['cucumber', 'corn', 'eggplant', 'kabocha', 'sweet-potato', 'watermelon'].forEach(id => {
  ok(D.unusedCrops.includes(id) && !D.recommendedCrops.includes(id) && D.isRecommended(id) === false, '미사용 추천 제외 ' + id);
  ok(D.cropById(id), '미사용 작물 데이터 유지 ' + id);
});
D.recommendedCrops.forEach(id => ok(D.isRecommended(id) === true, '추천 포함 ' + id));

/* ---------- 6) 레시피 14종 — 재료 + 5엔진 단계 순서 ---------- */
const validGestures = Object.keys(D.gestures);
ok(validGestures.length === 5 && ['pour', 'chop', 'stir', 'flip', 'topping'].every(g => D.gestures[g]), '조리 5엔진(pour·chop·stir·flip·topping)');
ok(D.gestures.pour.ko === '붓기' && D.gestures.chop.ko === '썰기' && D.gestures.stir.ko === '섞기' && D.gestures.flip.ko === '굽기' && D.gestures.topping.ko === '토핑', '엔진 한글 이름');
ok(['Pour', 'Chop', 'Stir', 'Flip', 'Top'].every((v, i) => Object.values(D.gestures)[i].en === v), '엔진 영어 이름');

const expectRecipes = {
  'strawberry-milk': ['strawberry', 'milk'],
  'lemonade': ['lemon', 'sugar'],
  'hot-chocolate': ['chocolate', 'milk'],
  'toast': ['flour', 'butter'],
  'sandwich': ['flour', 'meat', 'cheese', 'lettuce'],
  'omelette': ['rice', 'egg', 'tomato'],
  'stew': ['milk', 'potato', 'carrot'],
  'cutlet': ['meat', 'flour', 'egg'],
  'hamburg': ['meat', 'onion', 'egg'],
  'pancake': ['flour', 'milk', 'egg'],
  'pudding': ['milk', 'egg', 'sugar'],
  'shortcake': ['strawberry', 'flour', 'milk'],
  'apple-pie': ['apple', 'flour', 'butter'],
  'parfait': ['strawberry', 'milk', 'chocolate']
};
/* [엔진, (붓기 액체)] — 앞 단계부터 순서대로 */
const expectSteps = {
  'strawberry-milk': [['pour', 'milk'], ['stir']],
  'lemonade': [['pour', 'syrup'], ['stir']],
  'hot-chocolate': [['pour', 'milk'], ['stir']],
  'toast': [['topping'], ['flip']],
  'sandwich': [['chop'], ['topping']],
  'omelette': [['chop'], ['flip']],
  'stew': [['chop'], ['pour', 'cream'], ['stir']],
  'cutlet': [['topping'], ['flip']],
  'hamburg': [['chop'], ['flip']],
  'pancake': [['pour', 'batter'], ['flip']],
  'pudding': [['pour', 'milk'], ['stir']],
  'shortcake': [['chop'], ['topping']],
  'apple-pie': [['chop'], ['topping']],
  'parfait': [['pour', 'chocolate'], ['topping']]
};
const expectStepIngs = {
  'strawberry-milk': [['milk'], ['strawberry', 'milk']],
  'lemonade': [['sugar'], ['lemon', 'sugar']],
  'hot-chocolate': [['milk'], ['chocolate', 'milk']],
  'toast': [['flour', 'butter'], ['flour', 'butter']],
  'sandwich': [['lettuce'], ['flour', 'meat', 'cheese', 'lettuce']],
  'omelette': [['tomato'], ['rice', 'egg', 'tomato']],
  'stew': [['potato', 'carrot'], ['milk'], ['milk', 'potato', 'carrot']],
  'cutlet': [['meat', 'flour', 'egg'], ['meat', 'flour', 'egg']],
  'hamburg': [['onion'], ['meat', 'onion', 'egg']],
  'pancake': [['flour', 'milk', 'egg'], ['flour', 'milk', 'egg']],
  'pudding': [['milk'], ['egg', 'sugar']],
  'shortcake': [['strawberry'], ['flour', 'milk', 'strawberry']],
  'apple-pie': [['apple'], ['flour', 'butter']],
  'parfait': [['milk', 'chocolate'], ['strawberry', 'chocolate']]
};
let badKeys = 0, missingIngredients = 0, totalSteps = 0;
D.recipeOrder.forEach(id => {
  const r = D.recipes[id];
  ok(!!r, '레시피 존재 ' + id);
  ok(JSON.stringify(r.ingredients) === JSON.stringify(expectRecipes[id]), '재료 초안 ' + id + ' = ' + r.ingredients.join(','));
  ok(new Set(r.ingredients).size === r.ingredients.length, '재료 중복 없음 ' + id);
  const need = D.dishIngredients(id);
  ok(need.length === r.ingredients.length, 'dishIngredients 길이 ' + id);
  need.forEach(x => {
    if (!D.ingredientById(x.id)) { badKeys++; return; }
    if (!D.cropOfIngredient(x.id)) missingIngredients++;
    ok(x.qty === 1, '개발 재료 수량 1 ' + id + '/' + x.id);
    ok(x.crop === D.cropIdOfIngredient(x.id), '재료 → 작물 ' + x.id);
  });
  ok(D.dishCost(id) === foods.find(f => f.id === id).price, '개발 조리비 = 기존 가격 ' + id);
  ok(D.recipesUsingIngredient(r.ingredients[0]).includes(id), '재료 → 메뉴 역참조 ' + id);

  /* 단계 순서 */
  const steps = D.stepsOf(id);
  ok(Array.isArray(steps) && steps.length === expectSteps[id].length, id + ' 단계 수 ' + steps.length);
  ok(D.stepCount(id) === expectSteps[id].length, id + ' stepCount');
  ok(steps.length === (id === 'stew' ? 3 : 2), id + ' — 기본 2단계 · 크림스튜만 3단계');
  steps.forEach((s, i) => {
    const exp = expectSteps[id][i];
    ok(s.type === exp[0], id + ' ' + (i + 1) + '단계 = ' + s.type);
    ok(validGestures.includes(s.type), id + ' 엔진 유효 ' + s.type);
    if (s.type === 'pour') {
      ok(s.liquid === exp[1], id + ' 붓기 액체 = ' + s.liquid);
      ok(!!D.liquidById(s.liquid), id + ' 액체 ID 유효 ' + s.liquid);
    } else {
      ok(s.liquid === undefined, id + ' 붓기 외 단계에는 liquid 없음');
    }
    ok(Array.isArray(s.ings) && s.ings.length > 0, id + ' ' + (i + 1) + '단계 재료 있음');
    ok(JSON.stringify(s.ings) === JSON.stringify(expectStepIngs[id][i]), id + ' ' + (i + 1) + '단계 재료 ' + s.ings.join(','));
    s.ings.forEach(ing => {
      ok(!!D.ingredientById(ing), id + ' 단계 재료 ID 유효 ' + ing);
      ok(r.ingredients.includes(ing), id + ' 단계 재료는 레시피 재료 안 ' + ing);
    });
    /* 토핑은 순서대로 쌓는 재료 = 트레이 재료 */
    if (s.type === 'topping') ok(new Set(s.ings).size === s.ings.length, id + ' 토핑 재료 중복 없음');
    totalSteps++;
  });
  /* 단계마다 레시피 재료가 빠짐없이 최소 한 번은 등장(조리 흐름에서 실제 사용) */
  const touched = {};
  steps.forEach(s => s.ings.forEach(ing => { touched[ing] = true; }));
  r.ingredients.forEach(ing => ok(touched[ing] === true, id + ' 재료 ' + ing + ' 가 조리 단계에 등장'));
  /* 카드 한 줄 효과 요약 */
  const sk = D.shortEffect(id, 'ko'), se = D.shortEffect(id, 'en');
  ok(typeof sk === 'string' && sk.length > 0 && sk.length <= 16, id + ' 한글 요약 길이');
  ok(typeof se === 'string' && se.length > 0 && se.length <= 18 && !/[가-힣]/.test(se), id + ' 영문 요약(한글 없음) ' + se);
});
ok(badKeys === 0, '잘못된 재료 키 0건');
ok(missingIngredients === 0, '작물 없는 재료 0건');
ok(totalSteps === 29, '전체 조리 단계 29개 (14×2 + 크림스튜 1) 실제 ' + totalSteps);
['pour', 'chop', 'stir', 'flip', 'topping'].forEach(g => {
  ok(D.recipeOrder.some(id => D.stepsOf(id).some(s => s.type === g)), '5엔진 모두 최소 한 메뉴에서 사용 ' + g);
});
/* 추천 17종의 식재료가 모두 최소 1개 메뉴에 쓰인다 */
D.recommendedCrops.forEach(cid => {
  const ing = D.cropById(cid).ingredient;
  ok(D.recipesUsingIngredient(ing).length > 0, '추천 작물은 쓰는 메뉴가 있다 ' + cid);
});
/* 미사용 6종은 어떤 메뉴에도 쓰지 않는다 */
D.unusedCrops.forEach(cid => {
  const ing = D.cropById(cid).ingredient;
  const usedBy = D.recipeOrder.filter(id => D.recipes[id].ingredients.includes(ing));
  ok(usedBy.length === 0, '미사용 작물 메뉴 없음 ' + cid);
});
ok(Object.keys(D.recipes).length === 14, '레시피 14종만');

/* ---------- 7) 중앙 밸런스 설정 ---------- */
const B = D.BALANCE;
ok(B.status === 'PROVISIONAL_DEV', '상태 = 개발값');
ok(B.LIVE === null && D.liveReady() === false, '운영값 미확정(null)');
ok(B.DEV && B.DEV.crop && B.DEV.dish && B.DEV.cook, 'DEV 구역(작물·음식·조리엔진)');
ok(typeof B.DEV.crop.growMs === 'number' && B.DEV.crop.growMs > 0, '개발 재배 시간');
ok(B.DEV.crop.yieldPerHarvest === 1 && B.DEV.crop.seedCost === 2 && B.DEV.crop.unlock === null, '개발 수확량/씨앗값/해금');
ok(B.DEV.dish.ingredientQty === 1, '개발 재료 수량 1');
ok(B.DEV.mastery === null && B.DEV.autoRepeat === false, '숙련도·자동반복 비활성');
ok(D.growMs('strawberry') === 30000 && D.seedCost('strawberry') === 2 && D.yieldOf('strawberry') === 1, '설정 조회');
ok(D.activeBalance() === B.DEV, '활성 설정 = DEV');
ok(D.buffMs() === 900000, '버프 15분 = 900000ms');
ok(D.FIELD_PLOTS === 9 && D.LEGACY_FIELD_PLOTS === 4, '내 텃밭 3×3 = 9칸 · 예전 4칸 승계 상수');
/* 조리엔진 개발값 */
const pour = D.cookCfg('pour'), stir = D.cookCfg('stir'), chop = D.cookCfg('chop'), flip = D.cookCfg('flip');
ok(pour.maxMl === 300 && pour.targetMin === 180 && pour.targetMax === 220 && pour.rateMlPerSec > 0 && pour.tickMl === 50, '붓기 목표 구간 180~220ml · 눈금 50ml');
ok(pour.maxMl % pour.tickMl === 0 && pour.targetMin < pour.targetMax && pour.targetMax <= pour.maxMl, '붓기 눈금·목표 구간 정합');
ok(stir.turns === 4, '섞기 한 바퀴 4칸');
ok(chop.cuts === 3, '썰기 3번');
ok(flip.sweepMs >= 1500 && flip.sweepMs <= 4000 && flip.zoneMin > 0 && flip.zoneMax < 1 && flip.zoneMin < flip.zoneMax, '굽기 타이밍 구간');
ok(D.cookCfg('nope') === null, '모르는 엔진 설정 null');
/* 수치가 kitchen-data.js 밖에 하드코딩되지 않았는지(간단 점검) */
ok(!/growMs\s*[:=]\s*\d/.test(coreSrc) && !/900000/.test(coreSrc), 'core 에 수치 하드코딩 없음');
ok(!/(?:targetMin|targetMax|rateMlPerSec|maxMl|sweepMs|zoneMin|zoneMax)\s*[:=]\s*\d+(?:\.\d+)?\s*(?:[,}]|$)/m.test(kitchenSrc) && !/turns:\s*[1-9]/.test(kitchenSrc) && !/cuts:\s*[1-9]/.test(kitchenSrc), 'kitchen.js 에 엔진 수치 하드코딩 없음');

/* ---------- 8) 화면 연결 · 캐시버스팅 · 구조(부제 없음) ---------- */
['js/kitchen-data.js?v=Kitchen2', 'js/kitchen-core.js?v=Kitchen2', 'js/kitchen.js?v=Kitchen2', 'css/kitchen.css?v=Kitchen2', 'js/i18n-en.js?v=Kitchen2'].forEach(s => {
  ok(indexSrc.includes(s), 'index.html 로드 ' + s);
});
ok(indexSrc.indexOf('js/kitchen-data.js') < indexSrc.indexOf('js/game.js'), '데이터가 game.js 보다 먼저');
ok(indexSrc.indexOf('js/game.js') < indexSrc.indexOf('js/kitchen.js'), 'game.js 다음 kitchen.js');
ok(/js\/game\.js\?v=Cooking1/.test(indexSrc) && /js\/cloud\.js\?v=Cooking1/.test(indexSrc), 'game.js·cloud.js 캐시버스팅 유지');
ok(indexSrc.includes('data-go="field"') && indexSrc.includes('id="screen-field"') && indexSrc.includes('data-go="menu"'), '식당 입구 요리하기/내 텃밭');
['id="screen-field"', 'id="screen-menu"', 'id="screen-cook"', 'id="ktPlots"', 'id="ktBack"', 'id="ktCoins"',
 'id="ktSeedBtn"', 'id="ktBasketBtn"', 'id="ktGardenBtn"', 'id="ktBasketSheet"', 'id="ktBasketList"',
 'id="ktPickSheet"', 'id="ktPickList"', 'id="ktPickMore"', 'id="ktBuffPill"', 'id="menuGrid"', 'id="ktCookRoot"'
].forEach(sig => ok(indexSrc.includes(sig), 'index.html 요소 ' + sig));
ok(indexSrc.includes('assets/garden/garden.jpg') && /kt-field-screen[\s\S]*?garden\.jpg/.test(indexSrc), '텃밭 풀밭 배경 garden.jpg');
ok(/kt-menu-screen[\s\S]*?diner-bg\.jpg/.test(indexSrc) && /kt-cook-screen[\s\S]*?diner-bg\.jpg/.test(indexSrc), '요리·조리 배경 diner-bg.jpg');
ok(!indexSrc.includes('id="ktStock"') && !indexSrc.includes('id="menuBuff"'), '예전 텃밭 재고 줄·메뉴 버프 id 제거(새 UI)');
/* 머리 아래 부제 없음 — .kt-top 안에 small/p 없음, 제목은 한 줄 */
const ktTops = indexSrc.match(/<header class="kt-top">[\s\S]*?<\/header>/g) || [];
ok(ktTops.length === 2, '텃밭·요리하기 머리 2개');
ktTops.forEach((h, i) => ok(!/<small|<p[\s>]/.test(h), '머리 ' + (i + 1) + ' 부제 없음'));
ok(/<h2 class="kt-top-title">요리하기<\/h2>/.test(indexSrc), '요리하기 제목만(부제 없음)');
ok(/<header class="kt-top">\s*<button[^>]*id="ktBack"[\s\S]*?<h2 class="kt-top-title">[\s\S]*?내 텃밭[\s\S]*?<\/h2>/.test(indexSrc), '텃밭 제목만(부제 없음)');
ok(!indexSrc.includes('buyTimedFood'), 'index.html 에 즉시 구매 버튼 없음');
ok(!/id="buyTimedFood"/.test(gameSrc) && !/코인으로 구매/.test(gameSrc), 'game.js 에 즉시 구매 버튼 없음');
ok(/function buyMenu\(food\)\{\s*return false;\s*\}/.test(gameSrc), 'buyMenu 즉시 구매 차단');
ok(gameSrc.includes('commitProfile') && gameSrc.includes('kitchen: null'), 'game.js kitchen 필드·commitProfile');
ok(cloudSrc.includes('prev.kitchen') && /kitchen\?\.revision/.test(cloudSrc), 'cloud.js kitchen 보존·revision 가드');
const sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/2027-01-03_kitchen_garden_keys.sql'), 'utf8');
ok(/select array\[[^\]]*'kitchen'/.test(sql) && /미적용/.test(sql), 'SQL 마이그레이션(미적용)에 kitchen 키');
const build = fs.readFileSync(path.join(ROOT, 'scripts/build-www.mjs'), 'utf8');
ok(/'assets'/.test(build), 'build-www 가 assets 통째로 복사(Android 번들 경로)');
ok(fs.existsSync(path.join(ROOT, 'docs/kitchen-garden-balance-review.md')), '모모 검토표 문서 존재');
const docSrc = fs.readFileSync(path.join(ROOT, 'docs/kitchen-garden-balance-review.md'), 'utf8');
ok(/FIELD_PLOTS\s*=\s*9|9칸/.test(docSrc), '검토표에 9칸 반영');
ok(/5엔진|붓기/.test(docSrc) && /크림스튜[\s\S]{0,40}3단계|3단계[\s\S]{0,20}크림스튜/.test(docSrc), '검토표에 5엔진·크림스튜 3단계 반영');

/* ---------- 9) kitchen.js · kitchen.css 구조 ---------- */
['pour', 'chop', 'stir', 'flip', 'topping'].forEach(g => {
  const cap = g.charAt(0).toUpperCase() + g.slice(1);
  ok(kitchenSrc.includes('function ' + g + 'Html(step)') && kitchenSrc.includes('function setup' + cap + '(step)'), 'kitchen.js 엔진 구현 ' + g);
  ok(kitchenCss.includes('.kt-' + g), 'kitchen.css 엔진 스타일 ' + g);
});
ok(/D\.stepsOf\(/.test(kitchenSrc) && /engineStepComplete/.test(kitchenSrc), 'kitchen.js 5엔진 단계 진행');
ok(/kt-pan-food-clip/.test(kitchenSrc) && /ktFoodFlight/.test(kitchenCss), '굽기 — 팬 위로 튕겨 음식 공중제비');
ok(/kt-plus/.test(kitchenCss) && /kt-soil/.test(kitchenCss), '텃밭 흙·＋ 스타일');
ok(/plot-dry\.webp/.test(kitchenCss), '텃밭 흙 그림 재사용');
ok(/kt-grow-ring/.test(kitchenSrc) && /kt-pct/.test(kitchenSrc) && /kt-time/.test(kitchenSrc), '성장 링 % + 남은 시간');
ok(/kt-ready-pill/.test(kitchenSrc), '수확 pill');
ok(/kt-basket-grid/.test(kitchenSrc) && /kt-basket-/.test(kitchenCss), '재료 바구니 그리드');
ok(/garden\.jpg/.test(indexSrc) && !/screen-garden[\s\S]{0,200}kt-field/.test(indexSrc), '기존 마법 정원 화면 보존(별개 섹션)');
ok(/ClawGarden\.open|showScreen\('garden'\)/.test(kitchenSrc), '왕실 정원 → 기존 정원 화면 연결');
ok(!/garden\s*=|garden\.revision|garden\.plots/.test(kitchenSrc), 'kitchen.js 가 마법 정원 데이터를 건드리지 않는다');
ok(/\.toast\s*\{[^}]*word-break:\s*keep-all/.test(kitchenCss), '토스트 한글 keep-all');
ok(/body\[data-screen="field"\]\s*\.toast/.test(kitchenCss) && /body\[data-screen="cook"\]\s*\.toast/.test(kitchenCss) && /body\[data-screen="potato"\]\s*\.toast/.test(kitchenCss), '화면별 토스트 위치(하단 바/독 위)');
ok(/body\[data-screen="field"\]\s*\.game-dock[\s\S]{0,80}display:\s*none/.test(kitchenCss) || /body\[data-screen="field"\][^}]*\.game-dock[^{]*\{[^}]*display:\s*none/.test(kitchenCss), '텃밭·요리·조리 전체 화면(하단 독 숨김)');
ok(/\.kt-tray-4\s*\{\s*grid-template-columns:\s*repeat\(2/.test(kitchenCss), '토핑 트레이 2×2 (3+1 고아 없음)');
ok(/\.kt-tray-3\s*\{\s*grid-template-columns:\s*repeat\(3/.test(kitchenCss) && /\.kt-tray-2\s*\{\s*grid-template-columns:\s*repeat\(2/.test(kitchenCss), '토핑 트레이 2·3개 균형 배치');
ok(!/kt-mark|kt-chip\b/.test(kitchenSrc), '예전 4동작 UI 잔재 없음');

/* ---------- 10) 영어 번역 커버리지 ---------- */
const w = {}; new Function('window', fs.readFileSync(path.join(ROOT, 'js/i18n-en.js'), 'utf8'))(w);
const flat = {};
(function walk(o) { for (const k in o) { if (typeof o[k] === 'string') flat[k] = o[k]; else if (o[k] && typeof o[k] === 'object') walk(o[k]); } })(w.I18N_EN);
const keys = new Set();
const tre = /(?<![A-Za-z0-9_$.])t\('((?:[^'\\]|\\.)*)'/g;
let tm;
while ((tm = tre.exec(kitchenSrc))) keys.add(tm[1].replace(/\\'/g, "'"));
['씨앗 심기', '재료 바구니', '왕실 정원 →', '내 텃밭', '요리하기', '← 식당 입구', '심을 작물 고르기', '그 외 작물 보기',
 '재료 바구니', '수확', '단계', '보유 코인', '빈 밭', '내 텃밭 밭 3×3', '내 텃밭 메뉴', '요리 중'].forEach(k => keys.add(k));
const missing = [...keys].filter(k => !(k in flat));
ok(missing.length === 0, 'i18n-en 에 없는 키 0개 (누락: ' + JSON.stringify(missing.slice(0, 5)) + ')');
ok(Object.keys(flat).every(k => typeof flat[k] === 'string' && flat[k].length > 0), '빈 번역 0개');

console.log('kitchen data OK — ' + n + ' checks');
