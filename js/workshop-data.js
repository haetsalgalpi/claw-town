// 운영 전 조정할 수치와 임시 리소스. 기간은 한국 시각, 종료 시각 미포함.
// 복각은 같은 set을 참조하는 기간을 추가한다. 기존 set과 ID는 삭제하지 않는다.
(function (root) {
  /* 별빛 오두막(상시 뽑기) 13종 — 그림·정의는 MyRoomData 에 있고,
     공방은 '도안'으로만 참조한다(existing). 임시 도토리 그림(base:'acorn_*') 참조는 없앴다. */
  const starlit = [
    ['clock', 1],
    ['lamp', 1],
    ['slippers', 1],
    ['chest', 1],
    ['rug', 1],
    ['window', 2],
    ['table', 2],
    ['floor', 2],
    ['shelf', 2],
    ['display', 3],
    ['bed', 3],
    ['background', 3],
    // 13번째 SECRET — 무대에 놓는 가구가 아니라 마이룸 '방 효과'(room_fx) 슬롯 아이템
    ['secret', 4],
  ].map(([base, rank]) => ({ id: 'starlit_' + base, rank, existing: true }));
  const config = {
    prices: { always: 1, theme: 3, season: 5 },
    names: {
      cotton: '몽글솜',
      thread: '실타래',
      cloth: '자투리 원단',
      button: '별빛 단추',
      wood: '목재',
      fabric: '패브릭',
      paint: '페인트',
      parts: '장식 부품',
      gem: '별빛 보석',
      piece: '한정 도안 조각',
    },
    /* [단가, 구매 한도] — 정원 재료 판매 단가(js/garden-data.js SELL_PRICES 5·8·12)보다
       정가와 추천 특가(-25%: 5·8·12)가 높거나 같게 잡아 사서 되팔아도 차익이 남지 않게 한다. */
    materialShop: {
      cotton: [7, 100], thread: [11, 60], cloth: [16, 30],
      wood: [20, 20], fabric: [25, 20], paint: [25, 20], parts: [40, 10],
      button: [200, 3], gem: [200, 5],
    },
    /* 상점 추천 탭 — 매일 00:00 KST 에 재료 9종 중 4종이 25% 할인된다.
       구매 한도는 일반 재료 상점(12시간)의 절반을 24시간 동안 쓴다. */
    recommend: { picks: 4, discountPct: 25, hours: 24 },
    gift: { amount: 3, hours: 12, offset: 9 },
    // 일반 재료는 범위 내 정수 균등 가안, 단추는 수량 0부터의 가중치
    recycle: {
      1: { cotton: [1, 3], thread: [0, 1], button: [100] },
      2: { cotton: [2, 4], thread: [0, 2], cloth: [0, 1], button: [100] },
      3: { cotton: [3, 6], thread: [1, 3], cloth: [0, 2], button: [97, 3] },
      4: { cotton: [5, 10], thread: [2, 5], cloth: [1, 3], button: [55, 40, 5] },
    },
    trades: [
      [{ cotton: 5 }, { wood: 1 }],
      [{ cotton: 2, thread: 2 }, { fabric: 1 }],
      [{ thread: 3 }, { paint: 1 }],
      [{ cloth: 2 }, { parts: 1 }],
      [{ button: 1 }, { gem: 1 }],
      [{ button: 1 }, { coins: 50 }],
      [{ button: 1 }, { wood: 5 }],
      [{ button: 1 }, { fabric: 4 }],
      [{ button: 1 }, { paint: 4 }],
      [{ button: 1 }, { parts: 3 }],
    ],
    /* ⛏️ 원석 교환 — 광산 원석(game.mine.ore·rainbow)을 더 높은 재화로 바꾼다.
       · 일반 원석 30 → 무지개 원석 1 (30:1)
       · 무지개 원석 10 → 별빛 단추 1 (10:1 · 시은 님 확정 2026-12-23)
       cost·reward 키 ore·rainbow 는 mine 의 원석, 그 외 키(button 등)는 workshop.stock 재료다. */
    oreTrades: [
      [{ ore: 30 }, { rainbow: 1 }],
      [{ rainbow: 10 }, { button: 1 }],
    ],
    pieces: [0, 5, 10, 25, 100],
    /* 천장(도안 조각 교환) 단가 — 뽑기 종류 3분류
       · always    : 상시 뽑기(별빛 오두막)
       · season    : 기존 시즌(포근한 크리스마스) — 시즌 엔트리의 exchangeType
       · seasonNew : 새 시즌(골동품 가게) — 시즌 엔트리의 exchangeType
       시즌 엔트리에 exchangeType 을 적으면 그 배열에서 등급별 조각 수를 읽는다. */
    exchange: {
      always: [0, 30, 60, 150, 600],
      season: [0, 25, 50, 120, 500],
      seasonNew: [0, 25, 50, 120, 500],
    },
    pieceCoins: 5,
    // 가구 ID별로 전체 레시피를 대체한다. 사용하지 않는 재료는 생략한다.
    overrides: {},
    recipes: [
      null,
      { wood: 10, fabric: 5, paint: 5, parts: 2 },
      { wood: 20, fabric: 10, paint: 10, parts: 5 },
      { wood: 40, fabric: 20, paint: 20, parts: 10, gem: 3 },
      { wood: 80, fabric: 40, paint: 40, parts: 25, gem: 10 },
    ],
    sets: {
      starlit: starlit,
      christmas: [
        ...[
          'wreath',
          'gifts',
          'snowman',
          'rug',
          'floor',
          'bell_tower',
          'cocoa_stall',
          'sleigh',
          'snowglobe',
          'shelf',
          'background',
          'tree',
        ].map((key, i) => ({ id: 'xmas_' + key, rank: i < 5 ? 1 : i < 9 ? 2 : 3, existing: true })),
        // 13번째 SECRET — 무대에 놓는 가구가 아니라 마이룸 '방 효과'(room_fx) 슬롯 아이템
        { id: 'xmas_snow_fx', rank: 4, existing: true },
      ],
      /* 🕰️ 골동품 가게 13종 (1~2월 시즌) — ★5 · ★★4 · ★★★3 · SECRET(room_fx)1
         그림·정의는 MyRoomData(antique_*) 에 있고, 공방은 '도안'으로만 참조한다(existing). */
      antique: [
        { id: 'antique_floor', rank: 1, existing: true },
        { id: 'antique_wall_left', rank: 1, existing: true },
        { id: 'antique_rug', rank: 1, existing: true },
        { id: 'antique_decor_left', rank: 1, existing: true },
        { id: 'antique_decor_center', rank: 1, existing: true },
        { id: 'antique_wall_right', rank: 2, existing: true },
        { id: 'antique_rest_area', rank: 2, existing: true },
        { id: 'antique_table', rank: 2, existing: true },
        { id: 'antique_special_display', rank: 2, existing: true },
        { id: 'antique_background', rank: 3, existing: true },
        { id: 'antique_main_display', rank: 3, existing: true },
        { id: 'antique_decor_right', rank: 3, existing: true },
        { id: 'antique_room_fx', rank: 4, existing: true },
      ],
      /* 💌 고백 연습실 13종 (2~3월 시즌) — ★5 · ★★4 · ★★★3 · SECRET(room_fx)1 */
      confession: [
        { id: 'cfr_floor', rank: 1, existing: true },
        { id: 'cfr_wall_left', rank: 1, existing: true },
        { id: 'cfr_rug', rank: 1, existing: true },
        { id: 'cfr_decor_left', rank: 1, existing: true },
        { id: 'cfr_decor_center', rank: 1, existing: true },
        { id: 'cfr_wall_right', rank: 2, existing: true },
        { id: 'cfr_rest_area', rank: 2, existing: true },
        { id: 'cfr_table', rank: 2, existing: true },
        { id: 'cfr_special_display', rank: 2, existing: true },
        { id: 'cfr_background', rank: 3, existing: true },
        { id: 'cfr_main_display', rank: 3, existing: true },
        { id: 'cfr_decor_right', rank: 3, existing: true },
        { id: 'cfr_room_fx', rank: 4, existing: true },
      ],
    },
    /* 상시 뽑기 — 기간이 없어 늘 열려 있는 도안 세트 */
    always: 'always_starlit',
    seasons: [
      {
        id: 'winter_preview',
        exchangeType: 'season',
        set: 'christmas',
        name: '포근한 크리스마스',
        start: '2026-12-01T00:00:00+09:00',
        end: '2027-02-01T00:00:00+09:00',
        cost: 3,
        // 전체 가중치 합 1000. 재료 수량은 당첨 후 따로 추첨한다.
        weights: {
          materials: { wood: 210, fabric: 150, paint: 130, parts: 60 },
          coins: { 30: 10, 40: 30, 50: 30, 100: 20, 200: 10 },
          pieces: { 1: 30, 2: 50, 5: 40, 10: 15, 15: 10, 20: 5 },
          limited: { 1: 120, 2: 50, 3: 27, 4: 3 },
        },
        amountWeights: [50, 30, 15, 5],
        materials: {
          wood: [3, 7, 12, 20],
          fabric: [2, 5, 10, 18],
          paint: [2, 5, 10, 18],
          parts: [1, 3, 6, 12],
        },
      },
      /* 🕰️ 골동품 가게 — 1~2월 시즌. 크리스마스(12~1월)와 1월에 겹쳐 열린다(둘 다 고를 수 있다).
         가중치는 따로 확정된 수치가 없어 크리스마스 시즌과 같은 값을 기본값으로 둔다. */
      {
        id: 'antique_shop',
        exchangeType: 'seasonNew',
        set: 'antique',
        name: '골동품 가게',
        start: '2027-01-01T00:00:00+09:00',
        end: '2027-03-01T00:00:00+09:00',
        cost: 3,
        weights: {
          materials: { wood: 210, fabric: 150, paint: 130, parts: 60 },
          coins: { 30: 10, 40: 30, 50: 30, 100: 20, 200: 10 },
          pieces: { 1: 30, 2: 50, 5: 40, 10: 15, 15: 10, 20: 5 },
          limited: { 1: 120, 2: 50, 3: 27, 4: 3 },
        },
        amountWeights: [50, 30, 15, 5],
        materials: {
          wood: [3, 7, 12, 20],
          fabric: [2, 5, 10, 18],
          paint: [2, 5, 10, 18],
          parts: [1, 3, 6, 12],
        },
      },
      /* 💌 고백 연습실 — 2~3월 시즌. 2월에는 골동품 가게와 겹쳐 열린다. 확률·비용은 골동품 가게와 같다. */
      {
        id: 'confession_room',
        exchangeType: 'seasonNew',
        set: 'confession',
        name: '고백 연습실',
        start: '2027-02-01T00:00:00+09:00',
        end: '2027-04-01T00:00:00+09:00',
        cost: 3,
        weights: {
          materials: { wood: 210, fabric: 150, paint: 130, parts: 60 },
          coins: { 30: 10, 40: 30, 50: 30, 100: 20, 200: 10 },
          pieces: { 1: 30, 2: 50, 5: 40, 10: 15, 15: 10, 20: 5 },
          limited: { 1: 120, 2: 50, 3: 27, 4: 3 },
        },
        amountWeights: [50, 30, 15, 5],
        materials: {
          wood: [3, 7, 12, 20],
          fabric: [2, 5, 10, 18],
          paint: [2, 5, 10, 18],
          parts: [1, 3, 6, 12],
        },
      },
      /* 기간이 없는 상시 뽑기 — 배열 마지막에 둔다(시즌 뽑기는 기간으로 찾는다) */
      {
        id: 'always_starlit',
        kind: 'always',
        set: 'starlit',
        name: '별빛 오두막',
        cost: 1,
        // 전체 가중치 합 1000. 재료 수량은 당첨 후 따로 추첨한다.
        weights: {
          materials: { wood: 210, fabric: 140, paint: 120, parts: 60 },
          coins: { 30: 20, 40: 35, 50: 30, 100: 15, 200: 5 },
          pieces: { 1: 30, 2: 50, 5: 40, 10: 20, 15: 10, 20: 5 },
          limited: { 1: 125, 2: 55, 3: 27, 4: 3 },
        },
        amountWeights: [50, 30, 15, 5],
        materials: {
          wood: [3, 7, 12, 20],
          fabric: [2, 5, 10, 18],
          paint: [2, 5, 10, 18],
          parts: [1, 3, 6, 12],
        },
      },
    ],
  };
  root.WorkshopData = config;
})(globalThis);
