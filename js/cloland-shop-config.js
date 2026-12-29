/* 클로랜드 기념품점 시험판 — 조정용 숫자는 전부 이 파일에 있다.
   가격·재료·제작 시간·손님·강화 비용은 여기만 고치면 화면과 계산에 함께 반영된다. 출시 수치가 아니다. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ClolandShopConfig = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return {
    saveKey: 'clawtown_cloland_shop_test',
    maxLevel: 50,

    /* 재료 — sell: 게임에서 그냥 팔 때, buy: 상점 정가. null 이면 팔거나 살 수 없는 재료 */
    mats: {
      cotton:  { ko: '몽글솜', en: 'Fluffy cotton', img: 'assets/workshop/cotton.webp', sell: 5, buy: 7 },
      thread:  { ko: '실타래', en: 'Thread', img: 'assets/workshop/thread.webp', sell: 8, buy: 11 },
      cloth:   { ko: '자투리 원단', en: 'Cloth scrap', img: 'assets/workshop/cloth.webp', sell: 12, buy: 16 },
      ore:     { ko: '일반 원석', en: 'Ore', icon: '🪨', sell: 4, buy: null },
      rainbow: { ko: '무지개 원석', en: 'Rainbow ore', icon: '💎', sell: 30, buy: null },
      wood:    { ko: '목재', en: 'Wood', img: 'assets/workshop/wood.webp', sell: null, buy: 20 },
      paint:   { ko: '물감', en: 'Paint', img: 'assets/workshop/paint.webp', sell: null, buy: 25 }
    },
    /* 한쪽 값이 없는 재료의 비교용 값: 판매가 = 정가 × 0.75, 정가 = 판매가 × 1.35 */
    noSellRate: 0.75, noBuyRate: 1.35,

    /* 이익(판매가 − 제작비)은 항상 '재료를 그냥 판 값'보다 크다. Lv.1 에서는 '재료 정가'보다 작아 사서 만들면 손해고,
       만렙에서는 정가 × profitCap 까지 오른다(사서 만들어도 조금 남지만 재료 상점 한도가 막는다).
       baseShare: 상품 Lv.1 이익이 판 값과 정가 사이 어디쯤인지 (0~1) · discountMax: 제작대 만렙 제작비 할인
       costShare: 제작비 ÷ 재료 판매가 · bonusCap: 황수정 귀걸이로 이익이 더 붙는 최대 % */
    baseShare: 0.7, profitCap: 1.25, costShare: 0.38, discountMax: 0.2, bonusCap: 30,

    /* 상품 24종 — cat: 취향 상품군, fame: 열리는 명성, mats: 1개 재료, sat: 기본 만족도 */
    products: [
      { id: 'postcard', ko: '엽서', en: 'Postcard', icon: '💌', cat: 'paper', fame: 1, mats: { cotton: 2, thread: 1 }, sat: 10 },
      { id: 'bouquet', ko: '꽃다발', en: 'Bouquet', icon: '💐', cat: 'flower', fame: 1, mats: { cotton: 1, cloth: 1 }, sat: 10 },
      { id: 'badge', ko: '인형 배지', en: 'Doll badge', doll: 'badge', cat: 'doll', fame: 1, mats: { cloth: 2, thread: 1 }, sat: 12 },
      { id: 'bookmark', ko: '압화 책갈피', en: 'Flower bookmark', icon: '🔖', cat: 'flower', fame: 3, mats: { cotton: 2, thread: 2 }, sat: 12 },
      { id: 'sticker', ko: '스티커', en: 'Stickers', icon: '✨', cat: 'paper', fame: 3, mats: { cotton: 3, thread: 1 }, sat: 11 },
      { id: 'keyring', ko: '인형 키링', en: 'Doll key ring', doll: 'keyring', cat: 'doll', fame: 5, mats: { cloth: 2, ore: 3 }, sat: 14 },
      { id: 'mug', ko: '머그컵', en: 'Mug', icon: '☕', cat: 'life', fame: 5, mats: { ore: 5, cloth: 1 }, sat: 13 },
      { id: 'candle', ko: '향초', en: 'Scented candle', icon: '🕯️', cat: 'life', fame: 7, mats: { cotton: 4, thread: 2 }, sat: 14 },
      { id: 'notebook', ko: '수첩', en: 'Notebook', icon: '📒', cat: 'paper', fame: 7, mats: { cloth: 2, thread: 2 }, sat: 14 },
      { id: 'mirror', ko: '손거울', en: 'Hand mirror', icon: '🪞', cat: 'life', fame: 10, mats: { ore: 8, cloth: 1 }, sat: 16 },
      { id: 'medal', ko: '기념 메달', en: 'Souvenir medal', icon: '🏅', cat: 'land', fame: 10, mats: { ore: 10, thread: 1 }, sat: 16 },
      { id: 'tape', ko: '마스킹테이프', en: 'Washi tape', icon: '🎀', cat: 'paper', fame: 13, mats: { cotton: 4, cloth: 2 }, sat: 16 },
      { id: 'wreath', ko: '꽃 리스', en: 'Flower wreath', icon: '🌿', cat: 'flower', fame: 13, mats: { cloth: 3, thread: 2 }, sat: 17 },
      { id: 'pouch', ko: '인형 파우치', en: 'Doll pouch', doll: 'pouch', cat: 'doll', fame: 16, mats: { cloth: 3, thread: 3 }, sat: 18 },
      { id: 'brooch', ko: '브로치', en: 'Brooch', icon: '🔶', cat: 'gem', fame: 16, mats: { ore: 8, rainbow: 1 }, sat: 18 },
      { id: 'perfume', ko: '꽃향수', en: 'Floral perfume', icon: '🧴', cat: 'flower', fame: 20, mats: { cotton: 6, rainbow: 1 }, sat: 20 },
      { id: 'plate', ko: '기념 접시', en: 'Souvenir plate', icon: '🍽️', cat: 'land', fame: 20, mats: { ore: 12, paint: 1 }, sat: 20 },
      { id: 'ring', ko: '보석 반지', en: 'Gem ring', icon: '💍', cat: 'gem', fame: 25, mats: { ore: 6, rainbow: 2 }, sat: 23 },
      { id: 'crystal', ko: '수정 장식', en: 'Crystal ornament', icon: '🔮', cat: 'gem', fame: 25, mats: { ore: 14, rainbow: 1 }, sat: 23 },
      { id: 'mini', ko: '미니어처', en: 'Miniature', doll: 'mini', cat: 'doll', fame: 30, mats: { cloth: 4, wood: 2 }, sat: 26 },
      { id: 'necklace', ko: '목걸이', en: 'Necklace', icon: '📿', cat: 'gem', fame: 35, mats: { ore: 8, rainbow: 2 }, sat: 28 },
      { id: 'castle', ko: '성 모형', en: 'Castle model', icon: '🏰', cat: 'land', fame: 40, mats: { wood: 4, paint: 1 }, sat: 31 },
      { id: 'musicbox', ko: '오르골', en: 'Music box', icon: '🎶', cat: 'life', fame: 45, mats: { wood: 3, rainbow: 2 }, sat: 34 },
      { id: 'snowglobe', ko: '스노우볼', en: 'Snow globe', icon: '❄️', cat: 'land', fame: 50, mats: { ore: 10, rainbow: 3 }, sat: 38 }
    ],
    cats: { doll: ['인형 굿즈', 'Doll goods'], flower: ['꽃 상품', 'Flowers'], gem: ['광물 상품', 'Gems'], life: ['생활 소품', 'Home goods'], paper: ['문구', 'Stationery'], land: ['클로랜드 굿즈', 'Cloland goods'] },
    /* 시험용 도감 — 인형 굿즈 디자인 */
    dolls: [['tuxedo', '턱시도 고양이', 'Tuxedo cat'], ['redpanda', '레서판다', 'Red panda'], ['snow_bunny', '눈사람 토끼', 'Snow bunny'], ['cactus_bear', '선인장 곰돌이', 'Cactus bear'],
      ['cloud_sheep', '하얀 아기 고래', 'Baby white whale'], ['tulip_duck', '튤립 오리', 'Tulip duck'], ['moss_frog', '개구리 탈 곰돌이', 'Frog-hood bear'], ['aurora_fox', '오로라 여우', 'Aurora fox']],

    /* 제작 — 한 번에 sec 초를 기다리고 batch 개를 만든다 (제작대 레벨 → 개수). whileOpen: 영업 중에도 제작,
       tapMs: 제작대를 한 번 누를 때마다 줄어드는 시간 */
    craft: { sec: 5, tapMs: 400, batch: [[1, 1], [5, 2], [10, 3], [15, 4], [20, 5], [26, 6], [32, 7], [38, 8], [44, 9], [50, 10]], whileOpen: true },
    warehouse: 300,

    /* 가구 — fame: 열리는 명성. 강화 비용 = base + rate × 레벨^1.5 */
    furniture: {
      door:    { ko: '출입문', en: 'Door', fame: 1 },
      clock:   { ko: '벽시계', en: 'Wall clock', fame: 1 },
      shelf:   { ko: '일반 진열대', en: 'Display shelf', fame: 1, slots: 9 },
      round:   { ko: '원형 중앙 매대', en: 'Round stand', fame: 4, slots: 3 },
      glass:   { ko: '유리 쇼케이스', en: 'Glass showcase', fame: 8, slots: 3 },
      bench:   { ko: '제작대', en: 'Workbench', fame: 1 },
      counter: { ko: '계산대', en: 'Counter', fame: 1 },
      floor:   { ko: '바닥', en: 'Floor', fame: 1 },
      wall:    { ko: '벽지', en: 'Wallpaper', fame: 1 }
    },
    upgradeCost: { furniture: { base: 80, rate: 4.5 }, product: { base: 60, rate: 2 } },
    skinEvery: 10,
    slotCap: [[1, 3], [8, 4], [15, 5], [22, 6], [29, 7], [36, 8], [43, 9], [50, 10]],

    /* 영업 — 벽시계 레벨 → 고를 수 있는 초 */
    clockMax: 300,
    hours: [[1, 120], [10, 150], [20, 180], [30, 210], [40, 240], [50, 300]],
    visitors: { lv1: [25, 30], lv50: [70, 80], perSec: 120 },
    group: [3, 5], maxInside: 18, enterGapMs: 350,
    lastEntryMs: 15000,       /* 영업 끝나기 이만큼 전부터 새 손님을 받지 않는다. 손님 수는 그대로 두고 그 전에 나눠 온다 */
    walk: { lv1: 105, lv50: 137 }, browseMs: 2400, lookAgain: 0.5, windowLook: 0.6,
    /* lookAgain: 같은 매대에서 자리를 옮겨 한 번 더 구경할 확률, windowLook: 들어오며 창밖을 볼 확률 */
    /* 손님끼리 띄우는 간격(좌우·앞뒤)과, 길이 막혔을 때 기다리는 최대 시간 */
    apart: { x: 40, y: 14, patienceMs: 4000 },
    /* 0·1·2·3개를 사고 싶어 하는 비율 */
    want: [0.2, 0.4, 0.28, 0.12],
    taste: { main: 6, sub: 3, other: 1 },
    roundBonusMax: 0.3,       /* 중앙 매대 만렙: 하나 더 고를 확률 */
    shelfSatMax: 0.15,        /* 일반 진열대 만렙: 그 진열대 상품의 추가 만족도 */
    glassSatMax: 0.3,         /* 쇼케이스 만렙: 그 칸 상품의 추가 만족도 */
    wallSatMax: 0.2,          /* 벽지 만렙: 모든 구매의 추가 만족도 */
    furnitureSatPerLevel: 0.001, /* 가구 레벨 1마다 기본 만족도 */

    /* 알바 — wageBase: 'sales' 매출 기준, 'profit' 이익 기준 */
    staff: { fame: 5, slowMs: 4000, fastMs: 1000, wage: 0.1, wageBase: 'profit' },
    /* 다음 명성에 필요한 만족도 = base + step × 지금 명성 */
    fameNeed: { base: 50, step: 45 },

    /* 손님 취향 [주, 보조] — 주민 그림 순서 18종 */
    tastes: [['paper', 'land'], ['life', 'doll'], ['doll', 'flower'], ['gem', 'life'], ['flower', 'paper'], ['land', 'gem'], ['doll', 'paper'], ['flower', 'life'], ['paper', 'gem'],
      ['life', 'flower'], ['gem', 'land'], ['land', 'doll'], ['doll', 'life'], ['paper', 'flower'], ['flower', 'gem'], ['life', 'land'], ['gem', 'doll'], ['land', 'paper']],

    /* 시험 시작 상태 */
    starts: {
      early: { coins: 1000, fame: 1, level: 1, mats: 120 },
      late: { coins: 200000, fame: 50, level: 50, mats: 3000 }
    }
  };
});
