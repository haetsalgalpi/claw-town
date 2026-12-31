/* =========================================================
   myroom-data.js — 🏠 마이룸 데이터
   ROOM_SLOTS (고정 12슬롯) · SLOT_ANCHORS (슬롯 고정 자리) · ROOM_ITEMS (가구·소품) · ROOM_THEMES (테마)
   새 테마는 ROOM_THEMES 에 한 줄, 새 아이템은 ROOM_ITEMS 에 한 줄만 추가하면
   상점·미리보기·적용·테마 탭이 그대로 동작한다.
   같은 슬롯 아이템은 모두 SLOT_ANCHORS 의 같은 자리·같은 체감 크기를 쓴다(믹스매치).
   ========================================================= */
(function(){
  'use strict';

  /* 방 무대 가로:세로 = 1.2 : 1 (모든 좌표는 이 무대 기준 %)
     left/width = 무대 가로 %, bottom = 무대 세로 % */
  var STAGE_AR = 1.2;

  /* ---------- 고정 12슬롯 + 13번째 방 효과 ----------
     layer: 그리기 순서 (1 배경 · 2 바닥 · 3 벽면 장식 · 4 후면 가구 · 5 러그 · 6 전면 가구·소품 · 7 진열 인형 · 8 야간 조명) */
  var ROOM_SLOTS = [
    { id:'wall_left',      no:'01', name:'좌측 벽 장식', cat:'wall',      group:'wall',   layer:3 },
    { id:'main_display',   no:'02', name:'대형 진열장',  cat:'storage',   group:'storage',layer:4, plush:6 },
    { id:'rest_area',      no:'03', name:'휴식 공간',    cat:'rest',      group:'rest',   layer:4 },
    { id:'wall_right',     no:'04', name:'우측 벽 장식', cat:'wall',      group:'wall',   layer:3 },
    { id:'decor_left',     no:'05', name:'좌측 소품',    cat:'prop',      group:'prop',   layer:6 },
    { id:'table',          no:'06', name:'테이블',       cat:'table',     group:'table',  layer:6 },
    { id:'decor_center',   no:'07', name:'중앙 소품',    cat:'prop',      group:'prop',   layer:6 },
    { id:'decor_right',    no:'08', name:'우측 소품',    cat:'prop',      group:'prop',   layer:6 },
    { id:'background',     no:'09', name:'배경',         cat:'wallpaper', group:'wall',   layer:1 },
    { id:'floor',          no:'10', name:'바닥',         cat:'flooring',  group:'wall',   layer:2 },
    { id:'rug',            no:'11', name:'러그',         cat:'rug',       group:'prop',   layer:5 },
    { id:'special_display',no:'12', name:'특별 진열대',  cat:'special',   group:'storage',layer:6, plush:1 },
    /* 13번째 슬롯 — 가구가 아니라 '방 효과'. 무대에 그림을 그리지 않고
       .mr-fx 레이어에서 이펙트만 재생한다(kind:'fx'). 기본 자취방 12슬롯과 겹치지 않는다. */
    { id:'room_fx',        no:'13', name:'방 효과',      cat:'effect',    group:'special',layer:9, kind:'fx' }
  ];

  /* ---------- 슬롯 고정 자리 (표준 배치) ----------
     같은 슬롯에 들어가는 모든 테마 아이템이 이 자리 하나를 공유한다.
     그림 비율이 달라도 중심 x·바닥선이 같고 체감 면적이 비슷해, 테마를 섞어도
     서로 겹치거나 붕 뜨지 않는다.
       cx     : 그림 가로 중심 (%)          bottom : 그림 바닥선 (%)
       area   : 목표 그림 면적(가로×세로, %) — 비율이 달라도 크기를 맞춘다
       width  : 목표 그림 가로 폭 (%)        window : .mr-window 고정 틀(aspect 380/290)에 담기는 창
     ※ background·floor 는 자리 대신 화면을 가득 채운다. */
  var SLOT_ANCHORS = {
    wall_left:       { cx:10.0, bottom:74.5, area:132 },      /* 왼쪽 위 벽 — 시계·리스 */
    main_display:    { cx:24.0, bottom:33.0, area:1240 },     /* 왼쪽 중간 진열장 */
    rest_area:       { cx:68.5, bottom:5.0,  width:36 },      /* 오른쪽 뒤 침대·썰매 */
    wall_right:      { cx:71.0, bottom:68.0, area:900, window:true },  /* 오른쪽 벽 창 — 세로로 긴 창그림도 작아 보이지 않게 면적을 키움 */
    decor_left:      { cx:7.6,  bottom:2.0,  area:200 },      /* 왼쪽 아래 구석 */
    table:           { cx:34.0, bottom:6.0,  area:480 },      /* 러그 위 테이블 */
    decor_center:    { cx:60.0, bottom:1.0,  area:145 },      /* 중앙 아래 소품 */
    decor_right:     { cx:92.8, bottom:25.2, area:220 },      /* 오른쪽 위 구석 스탠드·트리 (침대 머리맡 뒤) */
    rug:             { cx:33.0, bottom:1.2,  width:36 },      /* 중앙 아래 러그 */
    special_display: { cx:86.0, bottom:2.0,  area:500 }       /* 오른쪽 아래 진열대 — 침대 이불을 가리지 않게 오른쪽 구석으로 */
  };
  var FLOOR_LINE = 40;                       /* 벽/바닥 경계선 — .mr-wall 높이 60% 이므로 아래에서부터 40% */
  /* 바닥선만 따로 쓰는 물건
     · 종탑: 벽 슬롯이지만 바닥에 서므로 벽/바닥 경계에 맞춘다
     · 골동품·고백 연습실 소파: 침대보다 낮아 앞의 장식대·타자기에 가리므로 뒤쪽으로 올린다 */
  var SLOT_GROUND = { xmas_bell_tower: FLOOR_LINE, antique_rest_area: 16, cfr_rest_area: 16 };

  function round2(n){ return Math.round(n * 100) / 100; }

  /* 투명 여백이 없는 그림(w×h)을 슬롯 표준 자리에 앉히는 place 계산 */
  function placeForItem(slotId, w, h, id){
    var a = SLOT_ANCHORS[slotId];
    if(!a || !w || !h) return null;
    var bottom = (id && SLOT_GROUND[id] != null) ? SLOT_GROUND[id] : a.bottom;
    if(a.window){
      var ch = Math.sqrt(a.area * 1.2 / (w / h));      /* 그림 높이(무대 %) */
      var pw = ch / ((290 / 380) * 1.2);               /* 창 틀 폭 */
      return { left: round2(a.cx - pw / 2), bottom: bottom, w: round2(pw) };
    }
    if(a.width != null) return { left: round2(a.cx - a.width / 2), bottom: bottom, w: a.width };
    var pw2 = Math.sqrt(a.area / (1.2 * h / w));
    return { left: round2(a.cx - pw2 / 2), bottom: bottom, w: round2(pw2) };
  }

  /* ---------- 카테고리 필터 ---------- */
  var ROOM_GROUPS = [
    { id:'all',     name:'전체' },
    { id:'rest',    name:'침대·휴식' },
    { id:'table',   name:'테이블' },
    { id:'storage', name:'수납·진열' },
    { id:'prop',    name:'소품' },
    { id:'wall',    name:'벽·바닥' },
    { id:'special', name:'방 효과' }
  ];

  /* ---------- 테마 ---------- */
  var ROOM_THEMES = [
    { id:'starter_room', name:'나의 첫 자취방', emoji:'📦', sub:'이삿짐을 막 풀기 시작한 방',
      note:'가구 10 · 벽지 · 바닥 · 무료 지급', accent:'#f2a05a',
      cover:'assets/myroom/starter_room_cover.jpg' },
    { id:'strawberry_cottage', name:'딸기우유 코티지', emoji:'🍓', sub:'딸기우유처럼 분홍빛으로 달콤한 방',
      note:'인테리어 컬렉션 01 · 12종 · 총 1,550코인', accent:'#f28cab', total:1550,
      cover:'assets/myroom/strawberry_cottage_cover.jpg' },
    { id:'christmas_village', name:'크리스마스 마을', emoji:'🎄', sub:'눈 내리는 유럽풍 크리스마스 마켓',
      note:'인테리어 컬렉션 02 · 시즌 한정 · 12종 · 총 3,580코인', accent:'#cd4459', total:3580,
      season:{ start:'12-01', end:'12-31', label:'12월 시즌 한정' },
      intro:'하얀 눈이 소복하게 쌓인 작은 마을에 크리스마스가 찾아왔어요. 따뜻한 코코아와 반짝이는 불빛, 소중한 인형들과 함께 잊지 못할 겨울을 만들어 보세요.',
      cover:'assets/myroom/christmas_village_cover.jpg' },
    { id:'acorn_cottage', name:'도토리 오두막', emoji:'🌰',
      sub:'도토리와 버섯, 따뜻한 원목 가구가 가득한 숲속 작은 오두막',
      note:'인테리어 컬렉션 03 · 12종 · 총 1,550코인', accent:'#c78a4c', total:1550,
      cover:'assets/myroom/acorn_cottage_cover.jpg' },
    { id:'pearl_palace', name:'바닷속 진주 궁전', emoji:'🐚',
      sub:'깊고 푸른 바닷속, 진주와 자개로 만들어진 나만의 작은 궁전. 반짝이는 물결과 함께 아름다운 바다의 꿈을 꾸어 보세요.',
      note:'상시 인테리어 컬렉션 · 12종', accent:'#55babb', total:1550,
      cover:'assets/myroom/pearl_palace_cover.jpg' },
    { id:'colorful_atelier', name:'알록달록 아틀리에', emoji:'🎨',
      sub:'알록달록한 물감과 따뜻한 햇살이 가득한 작은 작업실. 저마다 다른 색깔을 모아 세상에 하나뿐인 당신만의 공간을 완성해 보세요.',
      note:'상시 인테리어 컬렉션 · 12종', accent:'#cb7860', total:1550,
      cover:'assets/myroom/colorful_atelier_cover.jpg' },
    { id:'starlit_cottage', name:'별빛 오두막', emoji:'🌠',
      sub:'은하수가 흐르는 밤, 별을 담으러 온 작은 오두막. 초승달 러그와 별사탕 상자, 유성 유리돔이 함께 반짝이는 방.',
      note:'상시 인테리어 컬렉션 · 12종 · 공방 상시 뽑기', accent:'#7f78c9',
      cover:'assets/myroom/starlit_cottage_cover.jpg' },
    { id:'moonlight_observatory', name:'달빛 천문대', emoji:'🌙',
      sub:'별을 관측하고 돌아와 이불을 덮는 작은 방',
      note:'상시 인테리어 컬렉션 · 12종', accent:'#bbaadc', total:1550,
      cover:'assets/myroom/moonlight_cover.jpg' },
    { id:'antique_shop', name:'골동품 가게', emoji:'🕰️',
      sub:'오래된 시간이 머무는 앤티크 숍. 금빛 괘종시계와 색유리 꽃등이 함께하는 방',
      note:'시즌 인테리어 컬렉션 · 12종 · 공방 시즌 뽑기', accent:'#b07a3c',
      season:{ start:'01-01', end:'02-28', label:'1~2월 시즌 한정' },
      cover:'assets/myroom/antique-shop/background.jpg' },
    /* openAt 전에는 시장 계정에만 보인다(themeHidden) */
    { id:'confession_room', name:'고백 연습실', emoji:'💌',
      sub:'하고 싶은 말을 몰래 연습하는 방. 편지를 쓰고, 구기고, 거울 앞에서 한 번 더 말해 봐요.',
      note:'시즌 인테리어 컬렉션 · 12종 · 공방 시즌 뽑기', accent:'#d9736d', openAt:'2027-02-01T00:00:00+09:00',
      season:{ start:'02-01', end:'03-31', label:'2~3월 시즌 한정' },
      cover:'assets/banners/confession_room.webp' },
    { id:'upcoming', name:'새로운 방', emoji:'🔮', sub:'다음 컬렉션 준비 중', soon:true }
  ];

  /* ---------- 아이템 ----------
     place: 무대 기준 위치 (left 가로% · bottom 세로% · w 가로%)
     슬롯별로 여러 아이템을 둘 수 있고, 슬롯 안에서 크기·위치를 각자 가진다.
     night: 나이트 모드에서 바뀌는 그림 (창문 등)
     glow : 나이트 모드 발광 (스탠드) */
  var ROOM_ITEMS = [
    { id:'starter_clock', slot:'wall_left', theme:'starter_room', name:'오래된 벽시계', price:0,
      img:'assets/myroom/starter_clock.png', w:281, h:291,
      place:{ left:4.85, bottom:74.5, w:10.31 },
      desc:'똑딱똑딱, 이사 온 날부터 걸려 있던 시계' },

    { id:'starter_shelf', slot:'main_display', theme:'starter_room', name:'골판지 박스 진열장', price:0,
      img:'assets/myroom/starter_shelf.png', w:407, h:352,
      place:{ left:6.72, bottom:33.0, w:34.57 },
      /* 진열 자리 — 이미지 안 좌표(%): x 중심, y 아래에서부터, w 가로 */
      plushSlots:[ { x:38, y:93, w:24 }, { x:41.5, y:72, w:22 }, { x:91.5, y:42, w:15 } ],
      desc:'이삿짐을 쌓아 만든 진열장 · 인형 3명' },

    { id:'starter_bed', slot:'rest_area', theme:'starter_room', name:'낡은 매트리스', price:0,
      img:'assets/myroom/starter_bed.png', w:371, h:266,
      place:{ left:50.5, bottom:5.0, w:36.0 },
      desc:'누우면 삐걱거리지만 포근한 매트리스' },

    { id:'starter_window', slot:'wall_right', theme:'starter_room', name:'작은 자취방 창문', price:0,
      img:'assets/myroom/starter_window.png', night:'assets/myroom/starter_window_night.png',
      w:380, h:290,
      place:{ left:53.2, bottom:68.0, w:33.6 },
      desc:'낮에는 마을이, 밤에는 별이 보이는 창' },

    { id:'starter_moving_box', slot:'decor_left', theme:'starter_room', name:'정리 못 한 이삿짐', price:0,
      img:'assets/myroom/starter_moving_box.png', w:331, h:271,
      place:{ left:0.47, bottom:2.0, w:14.27 },
      desc:'아직 뜯지 못한 상자 · 언젠가 정리할 거예요' },

    { id:'starter_table', slot:'table', theme:'starter_room', name:'접이식 밥상', price:0,
      img:'assets/myroom/starter_table.png', w:408, h:267,
      place:{ left:21.63, bottom:6.0, w:24.74 },
      desc:'밥도 먹고 인형도 앉히는 낮은 밥상' },

    { id:'starter_slippers', slot:'decor_center', theme:'starter_room', name:'고양이 슬리퍼', price:0,
      img:'assets/myroom/starter_slippers.png', w:346, h:234,
      place:{ left:53.32, bottom:1.0, w:13.37 },
      desc:'발을 넣으면 고양이가 웃는 슬리퍼' },

    { id:'starter_lamp', slot:'decor_right', theme:'starter_room', name:'오래된 스탠드', price:0,
      img:'assets/myroom/starter_lamp.png', w:239, h:330,
      place:{ left:87.04, bottom:25.2, w:11.52 },
      nightGlow:{ x:50, y:16, r:46 },
      desc:'밤이 되면 노랗게 켜지는 스탠드' },

    { id:'starter_background', slot:'background', theme:'starter_room', name:'허름한 벽지', price:0,
      img:'assets/myroom/starter_background.jpg', w:1280, h:853, kind:'bg',
      desc:'곳곳이 벗겨진 분홍 벽지' },

    { id:'starter_floor', slot:'floor', theme:'starter_room', name:'낡은 마루 장판', price:0,
      img:'assets/myroom/starter_floor.jpg', w:1280, h:853, kind:'bg',
      desc:'걸을 때마다 삐걱거리는 장판' },

    { id:'starter_rug', slot:'rug', theme:'starter_room', name:'낡은 발매트', price:0,
      img:'assets/myroom/starter_rug.png', w:462, h:199,
      place:{ left:15.0, bottom:1.2, w:36.0 },
      desc:'보들보들, 발이 편한 러그' },

    { id:'starter_display', slot:'special_display', theme:'starter_room', name:'나만의 보물 상자', price:0,
      img:'assets/myroom/starter_display.png', w:309, h:254,
      place:{ left:77.0, bottom:2.0, w:18.0 },
      plushSlots:[ { x:52, y:49, w:72 } ],
      desc:'제일 아끼는 인형을 올려 두는 상자 · 인형 1명' }
  ];

  /* =========================================================
     인테리어 컬렉션 01 · 🍓 딸기우유 코티지 (12종 · 총 1,550코인)
     ========================================================= */
  ROOM_ITEMS.push(
    { id:'strawberry_clock', slot:'wall_left', theme:'strawberry_cottage', name:'딸기잼 벽시계', price:70,
      img:'assets/myroom/strawberry_clock.png', w:294, h:467,
      place:{ left:5.78, bottom:74.43, w:8.41 },
      desc:'달콤한 딸기잼처럼 행복한 순간들을 차곡차곡 담아주는 벽시계.' },

    { id:'strawberry_shelf', slot:'main_display', theme:'strawberry_cottage', name:'딸기우유 찬장', price:280,
      img:'assets/myroom/strawberry_shelf.png?v=20261212UiTweak1', w:396, h:532,
      place:{ left:9.99, bottom:33.0, w:28.02 },
      /* 공통 2열×3행 — 1·2 위 / 3·4 가운데 / 5·6 아래 */
      plushSlots:[ { x:36, y:56, w:34 }, { x:67.5, y:56, w:34 },
                   { x:36, y:37.3, w:34 }, { x:67.5, y:37.3, w:34 },
                   { x:36, y:20.3, w:34 }, { x:67.5, y:20.3, w:34 } ],
      desc:'소중한 인형들에게 선물하는 달콤하고 포근한 보금자리.' },

    { id:'strawberry_bed', slot:'rest_area', theme:'strawberry_cottage', name:'딸기구름 침대', price:230,
      img:'assets/myroom/strawberry_bed.png?v=20261209F', w:525, h:472,
      place:{ left:50.5, bottom:4.83, w:37.5 },
      desc:'딸기우유빛 구름 위에 누운 듯 포근한 꿈을 선물하는 침대.' },

    { id:'strawberry_window', slot:'wall_right', theme:'strawberry_cottage', name:'딸기밭 너머 창문', price:90,
      img:'assets/myroom/strawberry_window.png?v=20261209F', night:'assets/myroom/strawberry_window_night.png',
      w:473, h:442,
      place:{ left:52.6, bottom:68.0, w:36.8 },
      desc:'창문을 열면 달콤한 딸기 향기가 바람을 타고 들어올 것만 같다.' },

    { id:'strawberry_basket', slot:'decor_left', theme:'strawberry_cottage', name:'갓 따온 딸기 바구니', price:50,
      img:'assets/myroom/strawberry_basket.png?v=20261212Polish1', w:430, h:436,
      place:{ left:1.13, bottom:2.0, w:12.94 },
      desc:'아침 햇살을 머금은 싱그러운 딸기를 한가득 담았다.' },

    { id:'strawberry_table', slot:'table', theme:'strawberry_cottage', name:'딸기 티파티', price:120,
      img:'assets/myroom/strawberry_table.png?v=20261209F', w:553, h:432,
      place:{ left:22.69, bottom:5.9, w:22.63 },
      desc:'향긋한 차와 달콤한 케이크가 함께하는 행복한 오후.' },

    { id:'strawberry_slippers', slot:'decor_center', theme:'strawberry_cottage', name:'폭신폭신 토끼 슬리퍼', price:50,
      img:'assets/myroom/strawberry_slippers.png', w:498, h:320,
      place:{ left:53.09, bottom:0.93, w:13.82 },
      desc:'지친 하루를 마치고 집에 돌아왔을 때 가장 먼저 반겨주는 폭신한 토끼 슬리퍼.' },

    { id:'strawberry_lamp', slot:'decor_right', theme:'strawberry_cottage', name:'딸기꽃 스탠드', price:70,
      img:'assets/myroom/strawberry_lamp.png?v=20261209F', w:321, h:527,
      place:{ left:87.52, bottom:25.2, w:10.63 },
      nightGlow:{ x:32, y:58, r:42 },
      desc:'어두운 밤이면 작은 딸기꽃이 따뜻한 빛을 피워낸다.' },

    { id:'strawberry_background', slot:'background', theme:'strawberry_cottage', name:'딸기빛 벽지', price:230,
      img:'assets/myroom/strawberry_background.jpg', w:1280, h:768, kind:'bg', nightTint:'soft',
      desc:'작은 딸기와 하얀 꽃들이 피어난 사랑스러운 분홍빛 벽지.' },

    { id:'strawberry_floor', slot:'floor', theme:'strawberry_cottage', name:'크림버터 마룻바닥', price:120,
      img:'assets/myroom/strawberry_floor.jpg', w:1600, h:640, kind:'bg', nightTint:'soft',
      desc:'부드러운 버터크림을 닮은 따뜻한 원목 마룻바닥.' },

    { id:'strawberry_rug', slot:'rug', theme:'strawberry_cottage', name:'딸기 한 조각', price:70,
      img:'assets/myroom/strawberry_rug.png', w:549, h:383,
      place:{ left:14.87, bottom:1.04, w:36.26 },
      desc:'커다란 딸기 위에 올라선 듯 폭신하고 달콤한 러그.' },

    { id:'strawberry_display', slot:'special_display', theme:'strawberry_cottage', name:'생크림 케이크 받침대', price:170,
      img:'assets/myroom/strawberry_display.png', w:480, h:623,
      place:{ left:77.0, bottom:2.0, w:18.5 },
      plushSlots:[ { x:54, y:55, w:72 } ],
      desc:'가장 소중한 인형을 세상에서 가장 달콤한 보물로 만들어주는 진열대.' }
  );

  /* =========================================================
     인테리어 컬렉션 02 · 🎄 크리스마스 마을 (12종 · 총 3,580코인)
     · 기존 12개 고정 슬롯 좌표 체계 그대로 사용 (야외 테마용 별도 배치 없음)
     · 배경·바닥은 서로 독립 — 배경을 골라도 바닥은 그대로, 반대도 마찬가지
     ========================================================= */
  ROOM_ITEMS.push(
    { id:'xmas_wreath', slot:'wall_left', theme:'christmas_village', name:'성탄절 리스', price:160,
      img:'assets/myroom/xmas_wreath.png', w:475, h:439,
      place:{ left:4.55, bottom:74.5, w:10.91 },
      desc:'행복과 행운을 기원하는 작은 겨울 장식. 황금빛 방울이 크리스마스의 시작을 알려줘요.' },

    { id:'xmas_shelf', slot:'main_display', theme:'christmas_village', name:'산타의 장난감 가게', price:630,
      img:'assets/myroom/xmas_shelf.png', w:447, h:497,
      place:{ left:8.76, bottom:33.0, w:30.49 },
      /* 공통 2열×3행 — 1·2 위 / 3·4 가운데 / 5·6 아래
         칸 중심 실측: 왼쪽 39.0% · 오른쪽 64.5% / 선반 윗면 49.5 · 32.0 · 15.5% */
      plushSlots:[ { x:39.0, y:49.5, w:28 }, { x:64.5, y:49.5, w:28 },
                   { x:39.0, y:32.0, w:28 }, { x:64.5, y:32.0, w:28 },
                   { x:39.0, y:15.5, w:28 }, { x:64.5, y:15.5, w:28 } ],
      desc:'산타 할아버지가 소중한 선물들을 보관하던 작은 가게. 이제는 여러분의 인형들이 머무는 특별한 공간이에요.' },

    { id:'xmas_sleigh', slot:'rest_area', theme:'christmas_village', name:'루돌프의 썰매', price:530,
      img:'assets/myroom/xmas_sleigh.png', w:472, h:339,
      place:{ left:50.5, bottom:5.0, w:36.0 },
      desc:'선물 배달을 마친 루돌프가 잠시 쉬어가는 썰매. 폭신한 담요 속에서 따뜻한 겨울을 보내세요.' },

    { id:'xmas_bell_tower', slot:'wall_right', theme:'christmas_village', name:'성탄의 종탑', price:210,
      img:'assets/myroom/xmas_bell_tower.png?v=20261209F', w:433, h:486,
      place:{ left:55.22, bottom:40.0, w:31.55 },
      nightGlows:[ { x:50, y:9, r:8 }, { x:50, y:45, r:13 } ],
      nightAura:true,
      desc:'크리스마스가 찾아오는 순간, 온 마을에 아름다운 종소리를 울려 퍼뜨리는 작은 종탑.' },

    { id:'xmas_gifts', slot:'decor_left', theme:'christmas_village', name:'선물 꾸러미', price:130,
      img:'assets/myroom/xmas_gifts.png?v=20261209F', w:518, h:400,
      place:{ left:0.02, bottom:2.0, w:14.92 },
      nightGlows:[ { x:74, y:44, r:14 } ],
      nightAura:true,
      desc:'정성스럽게 묶은 리본마다 누군가를 향한 따뜻한 마음이 담겨 있어요.' },

    { id:'xmas_cocoa_stall', slot:'table', theme:'christmas_village', name:'따뜻한 코코아 노점', price:270,
      img:'assets/myroom/xmas_cocoa_stall.png?v=20261209F', w:465, h:415,
      place:{ left:23.41, bottom:6.0, w:21.22 },
      nightGlows:[ { x:23, y:19, r:7 }, { x:44, y:17, r:7 }, { x:64, y:17, r:7 }, { x:82, y:20, r:7 } ],
      nightAura:true,
      desc:'달콤한 코코아와 마시멜로가 기다리는 작은 가게. 추운 겨울에도 마음만큼은 따뜻해진답니다.' },

    { id:'xmas_snowman', slot:'decor_center', theme:'christmas_village', name:'꼬마 눈사람', price:130,
      img:'assets/myroom/xmas_snowman.png', w:395, h:437,
      place:{ left:54.77, bottom:1.0, w:10.45 },
      desc:'첫눈이 내리던 날 태어난 작은 친구. 봄이 오지 않았으면 좋겠대요.' },

    { id:'xmas_tree', slot:'decor_right', theme:'christmas_village', name:'별빛 크리스마스트리', price:190,
      img:'assets/myroom/xmas_tree.png', w:423, h:466,
      place:{ left:86.35, bottom:25.2, w:12.9 },
      nightGlows:[ { x:46, y:30, r:11 }, { x:62, y:36, r:10 }, { x:40, y:42, r:11 },
                   { x:64, y:52, r:10 }, { x:38, y:60, r:10 }, { x:56, y:66, r:10 } ],
      nightAura:true,
      desc:'반짝이는 별과 작은 소원들로 꾸며진 크리스마스트리. 어두운 겨울밤을 따뜻하게 밝혀줘요.' },

    { id:'xmas_background', slot:'background', theme:'christmas_village', name:'눈 내리는 성탄 마을', price:530,
      img:'assets/myroom/xmas_background_day.png', nightImg:'assets/myroom/xmas_background_night.png',
      w:1671, h:941, kind:'bg', nightTint:'plain',
      /* 배경 하단의 불규칙한 실루엣 아래로 흰 공백이 보이지 않도록 바닥 레이어를 위로 확장 */
      cutout:true, floorTop:52,
      desc:'하얀 눈과 따뜻한 불빛으로 가득한 동화 속 겨울 마을.' },

    { id:'xmas_floor', slot:'floor', theme:'christmas_village', name:'첫눈 내린 광장', price:270,
      img:'assets/myroom/xmas_floor.png', w:1672, h:941, kind:'bg', nightTint:'soft',
      desc:'밤새 내린 눈이 소복하게 내려앉은 작은 돌길. 조용히 겨울의 설렘을 간직하고 있어요.' },

    { id:'xmas_rug', slot:'rug', theme:'christmas_village', name:'성탄절의 온기', price:160,
      img:'assets/myroom/xmas_rug.png', w:785, h:341,
      place:{ left:15.0, bottom:1.2, w:36.0 },
      desc:'따뜻한 마음을 한 땀 한 땀 엮어 만든 눈꽃무늬 러그.' },

    { id:'xmas_snowglobe', slot:'special_display', theme:'christmas_village', name:'크리스마스 스노우볼', price:370,
      img:'assets/myroom/xmas_snowglobe.png', w:456, h:476,
      place:{ left:77.0, bottom:2.0, w:18.0 },
      plushSlots:[ { x:50, y:36, w:94 } ],
      /* 유리구슬 앞면 반사광 — 인형 앞에 얇게 덮어 구슬 속에 들어간 것처럼 */
      glass:{ left:4.4, top:0.6, w:90.1, h:68.5 },
      desc:'가장 소중한 인형과 함께 아름다운 겨울의 순간을 영원히 간직할 수 있는 마법의 유리구슬.' }
  );

  /* 인테리어 컬렉션 03 · 도토리 오두막 */
  [
    { id:'acorn_clock', slot:'wall_left', name:'도토리 벽시계', price:70, w:242, h:382 },
    { id:'acorn_shelf', slot:'main_display', name:'숲속 원목 진열장', price:280, w:381, h:509,
      plushSlots:[ { x:34, y:53, w:22 }, { x:66, y:53, w:22 },
                   { x:34, y:37.5, w:22 }, { x:66, y:37.5, w:22 },
                   { x:34, y:22.5, w:22 }, { x:66, y:22.5, w:22 } ] },
    { id:'acorn_bed', slot:'rest_area', name:'다람쥐의 낮잠 침대', price:230, w:461, h:450 },
    { id:'acorn_window', slot:'wall_right', name:'숲속 오두막 창문', price:90, w:416, h:356,
      night:'assets/myroom/acorn_window_night.png' },
    { id:'acorn_chest', slot:'decor_left', name:'도토리 보물 상자', price:50, w:357, h:263 },
    { id:'acorn_table', slot:'table', name:'나무 그루터기 테이블', price:120, w:445, h:380 },
    { id:'acorn_slippers', slot:'decor_center', name:'다람쥐 슬리퍼', price:50, w:311, h:197 },
    { id:'acorn_lamp', slot:'decor_right', name:'버섯 무드등', price:70, w:213, h:334,
      nightGlows:[ { x:50, y:44, r:30 } ] },
    { id:'acorn_background', slot:'background', name:'오두막의 크림 벽지', price:230, w:1536, h:1024,
      kind:'bg', nightTint:'soft' },
    { id:'acorn_floor', slot:'floor', name:'허니 오크 마루', price:120, w:1536, h:1024,
      kind:'bg', nightTint:'soft' },
    { id:'acorn_rug', slot:'rug', name:'참나무잎 러그', price:70, w:435, h:253 },
    { id:'acorn_display', slot:'special_display', name:'숲속 유리돔 진열대', price:170, w:275, h:356,
      /* 그림 자체에 유리 반사가 있어 앞면 유리 오버레이는 덧대지 않는다(진열대를 키우면 흰 안개처럼 덮인다) */
      plushSlots:[ { x:50, y:44, w:64 } ] }
  ].forEach(function(it){
    it.theme = 'acorn_cottage';
    it.img = 'assets/myroom/' + it.id + (it.kind === 'bg' ? '.jpg' : '.png');
    if(it.kind !== 'bg') it.place = placeForItem(it.slot, it.w, it.h, it.id);
    ROOM_ITEMS.push(it);
  });

  var ITEM_BY = {};
  ROOM_ITEMS.forEach(function(it){ ITEM_BY[it.id] = it; });

  /* 새 테마·아이템을 나중에 붙일 때 쓰는 등록 지점 (data.js 를 고칠 수 없을 때) */
  function registerItem(it){
    if(!it || !it.id || ITEM_BY[it.id]) return ITEM_BY[it.id] || null;
    if(!it.place && SLOT_ANCHORS[it.slot]) it.place = placeForItem(it.slot, it.w, it.h, it.id) || it.place;
    ROOM_ITEMS.push(it);
    ITEM_BY[it.id] = it;
    return it;
  }

  [
    { id:'pearl_clock', slot:'wall_left', name:'진주 물결 벽시계', price:70, w:384, h:462 },
    { id:'pearl_shelf', slot:'main_display', name:'산호빛 궁전 진열장', price:280, w:357, h:512,
      plushSlots:[ {x:33,y:57,w:20}, {x:67,y:57,w:20}, {x:33,y:40,w:20},
                   {x:67,y:40,w:20}, {x:33,y:24,w:20}, {x:67,y:24,w:20} ] },
    { id:'pearl_bed', slot:'rest_area', name:'진주 공주의 조개 침대', price:230, w:488, h:435 },
    { id:'pearl_window', slot:'wall_right', name:'바다 너머의 창', price:90, w:504, h:514,
      img:'assets/myroom/pearl_window_day.png', night:'assets/myroom/pearl_window_night.png' },
    { id:'pearl_box', slot:'decor_left', name:'잠든 바다의 보물함', price:50, w:409, h:361 },
    { id:'pearl_table', slot:'table', name:'자개 티파티 테이블', price:120, w:512, h:211 },
    { id:'pearl_accessory', slot:'decor_center', name:'꼬마 불가사리 슬리퍼', price:50, w:331, h:258 },
    { id:'pearl_lamp', slot:'decor_right', name:'꿈꾸는 해파리 조명', price:70, w:213, h:415,
      nightGlows:[ {x:50,y:20,r:23} ] },
    { id:'pearl_wallpaper', slot:'background', name:'물빛 궁전 벽지', price:230, kind:'bg', nightTint:'soft' },
    { id:'pearl_floor', slot:'floor', name:'달빛 자개 바닥', price:120, kind:'bg', nightTint:'soft' },
    { id:'pearl_rug', slot:'rug', name:'푸른 물결 러그', price:70, w:512, h:251 },
    { id:'pearl_display', slot:'special_display', name:'바다의 보석 왕좌', price:170, w:289, h:445,
      plushSlots:[ {x:50,y:41,w:70} ] }
  ].forEach(function(it){
    it.theme = 'pearl_palace';
    it.img = it.img || 'assets/myroom/' + it.id + (it.kind === 'bg' ? '.jpg' : '.png');
    registerItem(it);
  });

  [
    { id:'atelier_clock', slot:'wall_left', name:'색연필 무지개 시계', price:70, w:407, h:413 },
    { id:'atelier_shelf', slot:'main_display', name:'꼬마 예술가의 갤러리', price:280, w:423, h:500,
      plushSlots:[ {x:31,y:60,w:23}, {x:71,y:60,w:23}, {x:31,y:37,w:23},
                   {x:71,y:37,w:23}, {x:31,y:15,w:23}, {x:71,y:15,w:23} ] },
    { id:'atelier_bed', slot:'rest_area', name:'꿈을 그리는 캔버스 침대', price:230, w:512, h:462 },
    { id:'atelier_window', slot:'wall_right', name:'영감이 찾아오는 창', price:90, w:482, h:437,
      img:'assets/myroom/atelier_window_day.png', night:'assets/myroom/atelier_window_night.png' },
    { id:'atelier_box', slot:'decor_left', name:'비밀의 미술 도구함', price:50, w:437, h:319 },
    { id:'atelier_table', slot:'table', name:'팔레트 티테이블', price:120, w:507, h:471 },
    { id:'atelier_accessory', slot:'decor_center', name:'물감 콕콕 슬리퍼', price:50, w:394, h:323 },
    { id:'atelier_lamp', slot:'decor_right', name:'빛을 그리는 마법 붓', price:70, w:332, h:512,
      nightGlows:[ {x:29,y:36,r:20} ] },
    { id:'atelier_wallpaper', slot:'background', name:'자유로운 낙서 벽지', price:230, kind:'bg', nightTint:'soft' },
    { id:'atelier_floor', slot:'floor', name:'예술가의 작업실 마루', price:120, kind:'bg', nightTint:'soft' },
    { id:'atelier_rug', slot:'rug', name:'물감이 쏟아졌어요!', price:70, w:512, h:272 },
    { id:'atelier_display', slot:'special_display', name:'세상에 하나뿐인 명작', price:170, w:402, h:461,
      plushSlots:[ {x:49,y:40,w:58} ] }
  ].forEach(function(it){
    it.theme = 'colorful_atelier';
    it.img = it.img || 'assets/myroom/' + it.id + (it.kind === 'bg' ? '.jpg' : '.png');
    registerItem(it);
  });

  /* =========================================================
     인테리어 컬렉션 04 · 🌠 별빛 오두막 (12종 + 13번째 방 효과)
     · 공방 '상시 뽑기' 도안으로만 만든다(craftOnly) — 상점 판매·교환권 대상 아님
     · 마루는 남보라 밤하늘 벽지에 맞춰 다크 월넛·라벤더 빛으로 보정한 그림
     ========================================================= */
  [
    { id:'starlit_clock', slot:'wall_left', name:'별빛 시계', w:366, h:512,
      desc:'별가루가 흩날리는 달빛 시계. 밤이 깊어도 소원의 시간은 천천히 흘러요.' },
    { id:'starlit_shelf', slot:'main_display', name:'작은 천문대', w:321, h:512,
      /* 돔 지붕 진열장 — 2열×3층, 칸마다 인형 1명
         실측 칸 중심: 왼쪽 36.6% · 오른쪽 68.1% / 선반 윗면(아래에서) 50.0·51.0 / 35.0·36.3 / 19.5·20.8% */
      plushSlots:[ {x:36.6,y:50.0,w:28}, {x:68.1,y:51.0,w:28},
                   {x:36.6,y:35.0,w:28}, {x:68.1,y:36.3,w:28},
                   {x:36.6,y:19.5,w:28}, {x:68.1,y:20.8,w:28} ],
      desc:'별이 그려진 돔 지붕 아래, 소중한 인형들이 별자리처럼 놓이는 진열장 · 인형 6명' },
    { id:'starlit_bed', slot:'rest_area', name:'구름 침대', w:498, h:512,
      desc:'구름 머리판과 초승달 아치가 감싸 주는 침대. 누우면 별이 내려앉은 꿈을 꿔요.' },
    { id:'starlit_window', slot:'wall_right', name:'은하수 창문', w:400, h:512,
      /* 세로로 긴 창이라 기본 자리(area 900)로는 모바일에서 윗아치가 화면 밖으로 잘림 —
         창 틀(380/290) 높이가 아래 65% + 31% 안에 들어오도록 폭을 36.5%로 맞춘다 */
      place:{ left:52.75, bottom:65.0, w:36.5 },
      desc:'창을 열면 은하수가 흐르고 초승달이 걸린 밤하늘이 펼쳐져요.' },
    { id:'starlit_chest', slot:'decor_left', name:'별사탕 상자', w:512, h:466,
      desc:'별사탕을 가득 담아 둔 보물함. 뚜껑을 열면 달콤한 별빛이 쏟아져요.' },
    { id:'starlit_table', slot:'table', name:'달맞이 테이블', w:512, h:431,
      desc:'달과 별이 수놓인 둥근 티테이블. 포근한 스툴이 나란히 기다려요.' },
    { id:'starlit_slippers', slot:'decor_center', name:'밤하늘 슬리퍼', w:512, h:397,
      desc:'구름처럼 폭신한 밤하늘 슬리퍼. 별 하나가 콕 박혀 있어요.' },
    { id:'starlit_lamp', slot:'decor_right', name:'달빛 등', w:312, h:512,
      nightGlows:[ {x:38,y:35,r:26} ],
      desc:'달덩이 갓에서 은은한 빛이 새어 나오는 스탠드. 밤마다 방을 포근하게 밝혀요.' },
    { id:'starlit_background', slot:'background', name:'새벽 하늘 벽지', w:1536, h:1024,
      kind:'bg', nightTint:'plain',
      desc:'남보라 밤하늘에 별과 초승달, 솜구름이 흐르는 벽지.' },
    { id:'starlit_floor', slot:'floor', name:'별무리 마루', w:1536, h:1024,
      kind:'bg', nightTint:'plain',
      desc:'달빛을 머금어 차분하게 가라앉은 다크 월넛 마룻바닥.' },
    { id:'starlit_rug', slot:'rug', name:'초승달 러그', w:512, h:418,
      desc:'구름 테두리 위로 초승달과 별이 빛나는 폭신한 러그.' },
    { id:'starlit_display', slot:'special_display', name:'유성 유리돔', w:343, h:512,
      /* 유리돔 속 보랏빛 좌대 1개 — 인형 1명 */
      plushSlots:[ {x:50,y:31,w:58} ],
      desc:'유리돔 속 보랏빛 쿠션에 가장 아끼는 인형을 올려 두는 진열대 · 인형 1명' }
  ].forEach(function(it){
    it.theme = 'starlit_cottage';
    it.img = 'assets/myroom/' + it.id + (it.kind === 'bg' ? '.jpg' : '.png');
    it.price = null;              /* 공방 상시 뽑기 도안으로만 제작 */
    it.limited = true;
    it.craftOnly = true;
    it.acquire = '🌠 공방 상시 뽑기';
    if(it.kind !== 'bg') it.place = it.place || placeForItem(it.slot, it.w, it.h, it.id);
    registerItem(it);
  });

  /* 13번째 슬롯 · 방 효과 — 별빛 오두막 SECRET 「소원을 담은 별」
     · 공방 상시 뽑기 rank 4 도안으로만 얻는다(craftOnly)
     · 무대에 그림을 두지 않고 .mr-fx 레이어에서 유성우(effect:'meteor')가 흐른다 */
  registerItem({
    id:'starlit_secret', slot:'room_fx', theme:'starlit_cottage', kind:'fx',
    name:'소원을 담은 별', img:'assets/myroom/starlit_secret.png', w:386, h:512,
    price:null, limited:true, craftOnly:true, secret:true, effect:'meteor',
    acquire:'🌠 공방 상시 SECRET',
    desc:'소원을 담아 매단 별등. 밤이 되면 마이룸 위로 유성우가 사르르 흘러내려요.'
  });

  /* =========================================================
     인테리어 컬렉션 · 🌙 달빛 천문대 (12종 · 총 1,550코인)
     · 남보라 벽과 별자리 원목 바닥, 금빛 관측 도구와 봉제 가구
     · 창문은 낮·밤 그림을 같은 좌표(473×442)에서 교체한다
     ========================================================= */
  [
    { id:'moonlight_clock', slot:'wall_left', name:'졸린 달 괘종시계', price:70, w:294, h:467,
      desc:'달이 졸린 듯 눈을 감고 있는 괘종시계. 추가 천천히 흔들리며 밤 시간을 알려요.' },
    { id:'moonlight_shelf', slot:'main_display', name:'별자리 책장', price:280, w:396, h:532,
      /* 3단 선반 · 두 칸씩 총 6명 — 판자 윗면(아래에서 59 / 40 / 19%)에 인형이 선다 */
      plushSlots:[ {x:36,y:59,w:30}, {x:64,y:59,w:30},
                   {x:36,y:40,w:30}, {x:64,y:40,w:30},
                   {x:36,y:19,w:30}, {x:64,y:19,w:30} ],
      desc:'초승달과 별자리가 새겨진 책장. 세 칸에 소중한 인형을 차곡차곡 놓아요 · 인형 6명' },
    { id:'moonlight_bed', slot:'rest_area', name:'달잠 소파', price:230, w:525, h:472,
      desc:'달을 닮은 등받이와 별무늬 이불이 포근한 소파. 이불을 덮으면 달콤한 꿈을 꿔요.' },
    { id:'moonlight_window', slot:'wall_right', name:'초승달 모빌 창', price:90, w:473, h:442,
      img:'assets/myroom/moonlight_window.png', night:'assets/myroom/moonlight_window_night.png',
      desc:'초승달 모빌이 은은하게 흔들리는 창. 밤이 되면 별이 가득한 밤하늘로 바뀌어요.' },
    { id:'moonlight_basket', slot:'decor_left', name:'별이불 바구니', price:50, w:430, h:436,
      desc:'별이 수놓인 이불을 가지런히 담아 둔 바구니. 살짝 눌러 보면 이불이 들썩여요.' },
    { id:'moonlight_table', slot:'table', name:'공전 궤도 탁자', price:120, w:553, h:432,
      desc:'행성들이 궤도를 따라 도는 탁자. 잠시 앉아 우주를 바라보세요.' },
    { id:'moonlight_slippers', slot:'decor_center', name:'새벽별 실내화', price:50, w:498, h:320,
      desc:'새벽별이 반짝이는 실내화. 한 짝씩 까딱이며 하루를 맞이해요.' },
    { id:'moonlight_lamp', slot:'decor_right', name:'별을 찾는 망원등', price:70, w:321, h:527,
      nightGlows:[ {x:78,y:41,r:20} ],
      desc:'별을 찾아 하늘을 비추는 망원경 스탠드 램프. 밤이 되면 등불이 은은하게 빛나요.' },
    { id:'moonlight_background', slot:'background', name:'은하수 벽지', price:230,
      w:1280, h:768, kind:'bg', nightTint:'soft',
      desc:'은하수와 별자리가 흐르는 라벤더빛 벽지.' },
    { id:'moonlight_floor', slot:'floor', name:'노을빛 마루', price:120,
      w:1600, h:640, kind:'bg', nightTint:'soft',
      desc:'노을빛이 감도는 남보라 마룻바닥.' },
    { id:'moonlight_rug', slot:'rug', name:'한밤의 별자리 러그', price:70, w:549, h:383,
      desc:'한밤의 별자리와 구름을 수놓은 폭신한 러그.' },
    { id:'moonlight_display', slot:'special_display', name:'천구 유리 진열대', price:170, w:480, h:623,
      /* 돔 안 원통 받침 윗면(아래에서 41%) 가운데 — 인형 1명 */
      plushSlots:[ {x:50.5,y:41,w:42} ],
      desc:'유리 돔 안 보랏빛 받침에 가장 아끼는 인형을 전시하는 진열대 · 인형 1명' }
  ].forEach(function(it){
    it.theme = 'moonlight_observatory';
    it.img = it.img || 'assets/myroom/' + it.id + (it.kind === 'bg' ? '.jpg' : '.png');
    registerItem(it);
  });

  /* =========================================================
     ⛏️ 광산 단품 가구 4종 (상점 단품 · 2026-12-21)
     · 인테리어 테마에 얽히지 않는 theme:null 단품 — 컬렉션 완성도·칭호 계산에서 빠진다
     · 지피 원화(assets/myroom/mine-shop/ 512×512)를 내용 bbox로 크롭해 사용한다
     · 그림이 투명 여백 없이 잘려 있어 placeForItem이 슬롯 바닥선에 그대로 붙인다
     · 인형을 올리는 기능이 없어 plushSlots 없음(테이블 1 + 좌·중·우 소품 3)
     ========================================================= */
  [
    { id:'mine_lantern', slot:'decor_left', name:'광부의 별빛 랜턴', price:50, w:229, h:464,
      nightGlow:{ x:50, y:60, r:30 },
      desc:'광부의 발길을 밝혀 주던 황동 랜턴. 유리 안에 작은 별빛이 따뜻하게 잠들어 있어요.' },
    { id:'mine_ore_box', slot:'table', name:'반짝이 원석 표본함', price:120, w:464, h:283,
      desc:'낮고 긴 나무 표본함 안에 알록달록한 광석을 가지런히 담아 두었어요.' },
    { id:'mine_rainbow_terrarium', slot:'decor_center', name:'무지개 수정 테라리움', price:50, w:360, h:464,
      desc:'둥근 유리병 안에서 무지개빛 수정 군락이 영롱하게 빛나요.' },
    { id:'mine_relic_stand', slot:'decor_right', name:'고대 황동 나침반', price:70, w:297, h:464,
      desc:'단차가 있는 목제 받침대 위에 세운 고대 황동 나침반. 오래된 유물이 묵묵히 길을 가리켜요.' }
  ].forEach(function(it){
    it.theme = null;              /* 인테리어 테마 아님 — 테마 완성도·칭호 판정에서 빠진다 */
    it.img = 'assets/myroom/' + it.id + '.png';   /* 내용 bbox 크롭본 */
    registerItem(it);
  });

  window.ClawWishData.furniture.forEach(registerItem);

  /* =========================================================
     💌 우편함 한정 특별 가구 (2종)
     · 우편으로만 받는다 — 상점 구매·가구 교환권 교환 불가 (mailOnly)
     · 테마(ROOM_THEMES)에 넣지 않는다 → 컬렉션 완성 진행도·칭호에 영향 없음
     · 슬롯 고정 자리(SLOT_ANCHORS)와 레이어 순서를 그대로 쓴다 → 어떤 테마와도 섞인다
     ========================================================= */
  [
    { id:'citizen_certificate', slot:'wall_left', name:'클로타운 시민증',
      img:'assets/myroom/citizen_certificate.png', w:480, h:379,
      desc:'클로타운의 소중한 시민이 되신 것을 환영합니다! 당신의 새로운 이야기가 이 작은 마을에서 시작됩니다.' },
    { id:'cozy_first_bed', slot:'rest_area', name:'포근한 첫 번째 침대',
      img:'assets/myroom/cozy_first_bed.png', w:520, h:482,
      desc:'낯선 마을에서 보내는 첫날밤도 외롭지 않도록 준비한 침대. 포근한 이불 속에서 내일의 즐거운 모험을 꿈꿔 보세요.' }
  ].forEach(function(it){
    it.theme = null;              /* 인테리어 테마 아님 — 테마별 완성도·칭호 판정에서 빠진다 */
    it.price = null;              /* 코인 가격 없음 */
    it.mailOnly = true;           /* 우편함 한정 — 구매·교환권 대상 아님 */
    it.limited = true;            /* 슬롯 목록 '한정' 필터에 나온다 */
    it.acquire = it.id === 'citizen_certificate' ? '상점 · 무료' : '💌 우편함 한정';  /* 획득처 표시 */
    registerItem(it);
  });

  /* =========================================================
     ❄ 13번째 슬롯 · 방 효과 — 크리스마스 SECRET 「사르르 눈송이」
     · 공방 christmas 세트의 rank 4 도안으로만 얻는다(craftOnly)
     · 테마 12종 컬렉션 완성도·칭호 계산에서는 빠진다 — 테마는 그대로 12종
       (themeItems · cloud 쪽 집계에서 kind:'fx' 를 제외)
     · 무대에 고정 그림 없이 마이룸 위로 눈송이가 내린다(effect:'snow')
     ========================================================= */
  registerItem({
    id:'xmas_snow_fx', slot:'room_fx', theme:'christmas_village', kind:'fx',
    name:'사르르 눈송이', img:'assets/myroom/xmas_snow_fx.png', w:512, h:512,
    price:null, limited:true, craftOnly:true, secret:true, effect:'snow',
    acquire:'❄ 공방 SECRET',
    desc:'포근한 겨울, 마이룸에 눈송이가 사르르 내리는 특별한 방 효과.'
  });

  /* =========================================================
     인테리어 컬렉션 05 · 🕰️ 골동품 가게 (12종 + 13번째 방 효과)
     · 2027-01-01 ~ 2027-03-01 공방 '시즌 뽑기' 도안으로만 만든다(craftOnly)
     · 원화 지피 PR #34(assets/myroom/antique-shop/ 512×512 원본)의 내용 bbox 크롭본을 쓴다
     · 등급: ★5(floor·wall_left·rug·decor_left·decor_center) · ★★4 · ★★★3 · SECRET(room_fx)1
     · 배치·인형 자리·발광 좌표는 크롭본 기준 실측(2026-12-23 피니)
     ========================================================= */
  [
    { id:'antique_wall_left', slot:'wall_left', name:'금빛 괘종시계', w:231, h:464,
      desc:'금빛 추가 조용히 흔들리는 오래된 괘종시계. 시간이 천천히 흐르는 듯한 착각을 들게 해요.' },
    { id:'antique_main_display', slot:'main_display', name:'유리문 앤티크 약장', w:332, h:464,
      /* 유리문 2열×3단 6칸 — 실측 선반 윗면(아래에서) 63.5 · 39.5 · 14.5% / 유리칸 중심 왼쪽 28.75 · 오른쪽 71.25%
         · 인형 폭 w:36(약장 폭의 36% — 유리칸 폭 35.3%에 꽉 차게, 무대 폭 9.8%) */
      plushSlots:[ {x:28.75,y:63.5,w:36}, {x:71.25,y:63.5,w:36},
                   {x:28.75,y:39.5,w:36}, {x:71.25,y:39.5,w:36},
                   {x:28.75,y:14.5,w:36}, {x:71.25,y:14.5,w:36} ],
      desc:'유리문 너머 두 줄 세 칸에 인형을 하나씩 놓을 수 있는 앤티크 약장. 손잡이의 작은 손모아장갑이 수수께끼를 속삭여요 · 인형 6명' },
    { id:'antique_rest_area', slot:'rest_area', name:'딥그린 벨벳 체스터필드 소파', w:464, h:241,
      desc:'깊은 숲빛 벨벳이 포근하게 감싸는 체스터필드 소파. 기대어 앉으면 오래된 이야기가 들려올 것 같아요.' },
    { id:'antique_wall_right', slot:'wall_right', name:'클로타운 산책지도 액자', w:464, h:338,
      /* 오른쪽 아래 촛대 불꽃 — 창 틀(380/290 contain) 안 실제 그림 기준 좌표 */
      nightGlows:[ {x:88,y:65,r:6} ], nightAura:true,
      desc:'클로타운 구석구석을 수놓은 산책 지도 액자. 모서리의 촛대에 불을 밝히면 밤에도 포근해요.' },
    { id:'antique_decor_left', slot:'decor_left', name:'나팔관 황동 축음기', w:394, h:464,
      desc:'큼직한 나팔관이 달린 황동 축음기. 바늘이 닿는 순간 오래된 음악이 흘러나올 것만 같아요.' },
    { id:'antique_table', slot:'table', name:'황동 다리 원형 앤티크 테이블', w:464, h:417,
      desc:'황동 다리가 받쳐 주는 둥근 원목 테이블. 오래 손댄 흔적이 예쁜 작은 티테이블이에요.' },
    { id:'antique_decor_center', slot:'decor_center', name:'빈티지 타자기', w:464, h:410,
      desc:'한 글자씩 또각또각 두드리고 싶어지는 빈티지 타자기. 오래된 편지가 떠오르는 낮은 소품이에요.' },
    { id:'antique_decor_right', slot:'decor_right', name:'색유리 꽃등', w:392, h:464,
      /* 갓(유리 꽃잎) 가운데 발광 — 야간에 청록·살구빛이 은은하게 번진다 */
      nightGlows:[ {x:36,y:34,r:24} ], nightAura:true,
      desc:'청록과 살구빛 유리를 꽃잎처럼 이어 붙인 스탠드 등. 밤이 되면 유리 안에서 은은한 빛이 번져요.' },
    { id:'antique_background', slot:'background', name:'앤티크 숍 벽지', w:1280, h:853,
      kind:'bg', nightTint:'soft',
      desc:'크림빛 벽 위에 금빛 무늬가 은은하게 감도는 앤티크 숍 벽지. 짙은 목재 웨인스코팅이 방을 따뜻하게 잡아 줘요.' },
    { id:'antique_floor', slot:'floor', name:'헤링본 원목 마룻바닥', w:1280, h:853,
      kind:'bg', nightTint:'soft',
      desc:'헤링본으로 촘촘히 이어 붙인 따뜻한 원목 마룻바닥. 걸음마다 오래된 가게의 온기가 느껴져요.' },
    { id:'antique_rug', slot:'rug', name:'단추와 마름모 무늬 러그', w:464, h:347,
      desc:'단추와 마름모를 조합한 독자적인 무늬의 포근한 러그. 어느 가구와도 자연스럽게 어울려요.' },
    { id:'antique_special_display', slot:'special_display', name:'벨벳 쿠션 황동 장식대', w:464, h:282,
      /* 낮은 딥그린 벨벳 쿠션 가운데 — 인형 1명 */
      plushSlots:[ {x:50,y:52,w:46} ],
      desc:'낮은 딥그린 벨벳 쿠션에 인형 한 명을 앉히는 황동 장식대. 앞턱이 없어 인형의 발끝까지 보여요 · 인형 1명' }
  ].forEach(function(it){
    it.theme = 'antique_shop';
    it.img = 'assets/myroom/' + it.id + (it.kind === 'bg' ? '.jpg' : '.png');
    it.price = null;              /* 공방 시즌 뽑기 도안으로만 제작 */
    it.limited = true;
    it.craftOnly = true;
    it.acquire = '🕰️ 공방 시즌 뽑기';
    if(it.kind !== 'bg') it.place = placeForItem(it.slot, it.w, it.h, it.id);
    registerItem(it);
  });

  /* 13번째 슬롯 · 방 효과 — 골동품 가게 SECRET 「스테인드글라스 빛무리」
     · 공방 antique 세트의 rank 4 도안으로만 얻는다(craftOnly)
     · 무대에 그림을 두지 않고 .mr-fx 레이어에서 창문 빛그림자(effect:'stained')가 벽과 바닥에 비친다 */
  registerItem({
    id:'antique_room_fx', slot:'room_fx', theme:'antique_shop', kind:'fx',
    name:'스테인드글라스 빛무리', img:'assets/myroom/antique_room_fx.png', w:282, h:463,
    price:null, limited:true, craftOnly:true, secret:true, effect:'stained',
    acquire:'🕰️ 공방 시즌 SECRET',
    desc:'아치형 스테인드글라스의 꽃무늬가 벽과 바닥에 색색의 빛으로 비쳐요.'
  });

  /* =========================================================
     인테리어 컬렉션 · 💌 고백 연습실 (12종 + 방 효과)
     · 2027-02-01 ~ 2027-04-01 공방 '시즌 뽑기' 도안으로만 만든다(craftOnly) · 원화 지피 PR #139
     ========================================================= */
  [
    { id:'cfr_wall_left', slot:'wall_left', name:'연습 횟수 달력', w:304, h:364,
      desc:'연습한 날마다 점을 찍는 달력. 생각보다 점이 드문드문해요.' },
    { id:'cfr_main_display', slot:'main_display', name:'못 보낸 편지 책장', w:376, h:472,
      plushSlots:[ {x:29,y:58,w:37}, {x:71,y:58,w:37}, {x:29,y:33,w:37}, {x:71,y:33,w:37}, {x:29,y:7,w:37}, {x:71,y:7,w:37} ],
      desc:'못 보낸 편지를 꽂아 두려던 책장. 지금은 친구들이 앉아 있어요 · 인형 6명' },
    { id:'cfr_rest_area', slot:'rest_area', name:'산호색 벨벳 소파', w:407, h:280,
      desc:'조개껍데기처럼 등을 감싸는 벨벳 소파. 두 사람이 앉으면 조금 가까워요.' },
    { id:'cfr_wall_right', slot:'wall_right', name:'커튼 드리운 창', w:362, h:370,
      desc:'산호색 커튼을 묶어 둔 창. 누가 오는지 여기서 먼저 살펴봐요.' },
    { id:'cfr_decor_left', slot:'decor_left', name:'구겨진 편지 바구니', w:224, h:275,
      desc:'첫 줄에서 멈춘 편지가 가득한 바구니. 버리지는 못했어요.' },
    { id:'cfr_table', slot:'table', name:'편지 쓰는 책상', w:384, h:323,
      desc:'깃펜과 잉크, 봉투까지 준비된 책상. 이제 쓰기만 하면 돼요.' },
    { id:'cfr_decor_center', slot:'decor_center', name:'문 앞에서 멈춘 발자국', w:237, h:312,
      desc:'몇 걸음 다가가다 나란히 멈춘 발자국. 다음 한 걸음이 어려웠나 봐요.' },
    { id:'cfr_decor_right', slot:'decor_right', name:'스탠드 마이크 조명', w:157, h:385,
      nightGlows:[ {x:50,y:12,r:26} ], nightAura:true,
      desc:'마이크를 달아 놓은 스탠드 조명. 소리는 나지 않으니 마음 놓고 연습해요.' },
    { id:'cfr_background', slot:'background', name:'장미빛 연습실 벽', w:1536, h:681, kind:'bg', nightTint:'soft',
      desc:'장미빛 줄무늬 벽지. 얼굴이 빨개져도 티가 덜 나요.' },
    { id:'cfr_floor', slot:'floor', name:'낮은 무대 마루', w:1536, h:340, kind:'bg', nightTint:'soft',
      desc:'한 뼘 높이의 무대 마루. 올라서면 목소리가 조금 떨려요.' },
    { id:'cfr_rug', slot:'rug', name:'무대 앞 반달 매트', w:472, h:157,
      desc:'봉투를 수놓은 반달 매트. 여기 서서 첫마디를 꺼내요.' },
    { id:'cfr_special_display', slot:'special_display', name:'전신 거울', w:263, h:378,
      plushSlots:[ {x:50,y:7,w:66} ],
      desc:'표정을 연습하는 전신 거울. 거울 앞에 친구 한 명이 설 수 있어요 · 인형 1명' }
  ].forEach(function(it){
    it.theme = 'confession_room';
    it.img = 'assets/myroom/' + it.id + (it.kind === 'bg' ? '.jpg' : '.png');
    it.price = null;
    it.limited = true;
    it.craftOnly = true;
    it.acquire = '💌 공방 시즌 뽑기';
    if(it.kind !== 'bg') it.place = placeForItem(it.slot, it.w, it.h, it.id);
    registerItem(it);
  });
  registerItem({
    id:'cfr_room_fx', slot:'room_fx', theme:'confession_room', kind:'fx',
    name:'연습실 스탠드 조명', img:'assets/myroom/cfr_room_fx.png', w:375, h:472,
    price:null, limited:true, craftOnly:true, secret:true, effect:'rehearsal',
    acquire:'💌 공방 시즌 SECRET',
    desc:'크림색 조명이 천천히 켜졌다 잦아들고, 접은 종이 하트가 드문드문 내려와요.'
  });

  /* 아직 열리지 않은 테마 — 시장 계정만 미리 본다. 판정은 시즌 기계와 같다(js/collections.js) */
  function themeHidden(id){
    var th = window.MyRoomData.themeById(id);
    if(!th || !th.openAt || Date.now() >= Date.parse(th.openAt)) return false;
    try { return !window.ClawCloud.isMayor(); } catch(e){ return true; }
  }

  window.MyRoomData = {
    themeHidden: themeHidden,
    STAGE_AR: STAGE_AR,
    ROOM_SLOTS: ROOM_SLOTS,
    SLOT_ANCHORS: SLOT_ANCHORS,
    FLOOR_LINE: FLOOR_LINE,
    placeForItem: placeForItem,
    ROOM_GROUPS: ROOM_GROUPS,
    ROOM_THEMES: ROOM_THEMES,
    ROOM_ITEMS: ROOM_ITEMS,
    itemById: function(id){ return ITEM_BY[id] || null; },
    registerItem: registerItem,
    slotById: function(id){
      for(var i=0;i<ROOM_SLOTS.length;i++) if(ROOM_SLOTS[i].id===id) return ROOM_SLOTS[i];
      return null;
    },
    itemsForSlot: function(slotId){
      return ROOM_ITEMS.filter(function(it){ return it.slot === slotId && !themeHidden(it.theme); });
    },
    specialItems: function(){
      return ROOM_ITEMS.filter(function(it){ return !!it.mailOnly; });
    },
    themeById: function(id){
      for(var i=0;i<ROOM_THEMES.length;i++) if(ROOM_THEMES[i].id===id) return ROOM_THEMES[i];
      return null;
    }
  };
})();
