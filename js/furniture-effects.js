/* =========================================================
   furniture-effects.js — ✨ 가구 효과 데이터 · 슬롯 · 합산
   · 이 파일 하나에 "효과 35종 정의 + 108종 가구 고정 효과 + 슬롯 합산 규칙"이 모인다.
   · 수치를 조정할 때는 EFFECTS(정의) 또는 ITEM_ROWS(가구별 배정)만 고치면 된다.
   · 화면(myroom.js)·공방(workshop.js)은 여기 함수만 부르고 수치를 직접 다루지 않는다.
   ========================================================= */
(function(root){
  'use strict';

  /* ---------- 슬롯 ---------- */
  var SLOT_BASE = 3;    /* 처음부터 열려 있는 칸 */
  var SLOT_MAX  = 5;    /* 최대 확장 칸 (추후 해금) */

  /* ---------- 효과 정의 35종 (01~34 · 36, 35 는 장신구 전용) ----------
     type : 'pct'   증가/감소 %   (v 는 부호 있는 값, 할인은 음수로 적는다)
            'prob'  확률 %        (합산 상한 100)
            'int'   정수 (개·에너지처럼 %가 아닌 값 — 단위는 unit)
            'daily' 하루 생산 개수 (정수)
     cap  : 합산 상한 (절댓값 기준). 없으면 상한 없음.
     cat  : 화면 필터 분류 — economy(경제) · pull(뽑기) · garden(정원 수확) · craft(공방) · mine(광산) · daily(일일 생산)
     name : 배지·목록에 쓰는 짧은 이름   full : 합산 요약에 쓰는 정식 이름 */
  var EFFECTS = {
    '01': { no:'01', name:'알바 보상',        full:'알바 보상 증가',              unit:'%', type:'pct',   cat:'economy', icon:'💼', cap:90 },
    '02': { no:'02', name:'알바 2배 확률',    full:'알바 보상 2배 획득 확률',      unit:'%', type:'prob',  cat:'economy', icon:'⚡', cap:50 },
    '03': { no:'03', name:'인형 판매가',      full:'인형 판매가 증가',            unit:'%', type:'pct',   cat:'economy', icon:'🧸' },
    '04': { no:'04', name:'소원 코인 보상',   full:'소원의 분수 일일 코인 보상 증가', unit:'%', type:'pct',  cat:'economy', icon:'⛲' },
    '05': { no:'05', name:'가구 상점 할인',   full:'마이룸 가구 상점 할인 (재료 상점·추천 특가·씨앗·음식·뽑기 제외)', unit:'%', type:'pct', cat:'economy', icon:'🏷️', cap:50 },
    '06': { no:'06', name:'가구 구매 환급',   full:'마이룸 가구 상점 구매 환급 확률 · 실결제의 50% (재료 상점·추천 특가·씨앗·음식·뽑기 제외)', unit:'%', type:'prob', cat:'economy', icon:'💸', cap:100 },
    '07': { no:'07', name:'동일 인형 추가',   full:'동일 인형 추가 획득 확률',     unit:'%', type:'prob',  cat:'pull',    icon:'🎰', cap:100 },
    '08': { no:'08', name:'몽글솜 추가',      full:'수확 시 몽글솜 1개 추가 획득 확률',    unit:'%', type:'prob',  cat:'garden', icon:'☁️', cap:100 },
    '09': { no:'09', name:'실타래 추가',      full:'수확 시 실타래 1개 추가 획득 확률',    unit:'%', type:'prob',  cat:'garden', icon:'🧵', cap:100 },
    '10': { no:'10', name:'자투리 원단 추가', full:'수확 시 자투리 원단 1개 추가 획득 확률', unit:'%', type:'prob', cat:'garden', icon:'🧶', cap:100 },
    '11': { no:'11', name:'별빛 단추 추가',   full:'수확 시 별빛 단추 1개 추가 획득 확률', unit:'%', type:'prob',  cat:'garden', icon:'🔘', cap:100 },
    '12': { no:'12', name:'정원 수확량',      full:'정원 수확량 증가 (별빛 단추 제외)', unit:'%', type:'pct', cat:'garden', icon:'🌿' },
    '13': { no:'13', name:'수확 대성공',      full:'수확 결과 2배(대성공) 획득 확률',unit:'%',type:'prob', cat:'garden', icon:'✨', cap:100 },
    '14': { no:'14', name:'일반 재료 교환 비용', full:'일반 재료 교환 비용 감소 (원석·도안·인형 교환 제외)', unit:'%', type:'pct', cat:'craft', icon:'🔄', cap:50 },
    '15': { no:'15', name:'일반 재료 교환 추가', full:'일반 재료 교환 1개 추가 획득 확률 (거래당 1회 · 원석·도안·인형 교환 제외)', unit:'%', type:'prob', cat:'craft', icon:'🎁', cap:100 },
    '16': { no:'16', name:'가구 도안 제작 비용', full:'가구 도안 제작 비용 감소 (장신구 제외)', unit:'%', type:'pct', cat:'craft', icon:'🔨', cap:50 },
    '17': { no:'17', name:'도안 분해 보상',   full:'도안 분해 보상 증가',          unit:'%', type:'pct',   cat:'craft',   icon:'📜' },
    '18': { no:'18', name:'도안 교환 비용',   full:'도안 교환 비용 감소',          unit:'%', type:'pct',   cat:'craft',   icon:'🗂️', cap:50 },
    '19': { no:'19', name:'별빛 보석 반환',   full:'별빛 보석 1개 반환 확률',      unit:'%', type:'prob',  cat:'craft',   icon:'💎', cap:100 },
    '20': { no:'20', name:'코인',             full:'일일 코인 생산',               unit:'개',type:'daily', cat:'daily', icon:'🪙' },
    '21': { no:'21', name:'몽글솜',           full:'일일 몽글솜 생산',             unit:'개',type:'daily', cat:'daily', icon:'☁️' },
    '22': { no:'22', name:'실타래',           full:'일일 실타래 생산',             unit:'개',type:'daily', cat:'daily', icon:'🧵' },
    '23': { no:'23', name:'자투리 원단',      full:'일일 자투리 원단 생산',        unit:'개',type:'daily', cat:'daily', icon:'🧶' },
    '24': { no:'24', name:'목재',             full:'일일 목재 생산',               unit:'개',type:'daily', cat:'daily', icon:'🪵' },
    '25': { no:'25', name:'패브릭',           full:'일일 패브릭 생산',             unit:'개',type:'daily', cat:'daily', icon:'🧷' },
    '26': { no:'26', name:'페인트',           full:'일일 페인트 생산',             unit:'개',type:'daily', cat:'daily', icon:'🎨' },
    '27': { no:'27', name:'장식 부품',        full:'일일 장식 부품 생산',          unit:'개',type:'daily', cat:'daily', icon:'⚙️' },
    '28': { no:'28', name:'도안 조각',        full:'일일 도안 조각 생산',          unit:'개',type:'daily', cat:'daily', icon:'📜' },
    '29': { no:'29', name:'별빛 단추',        full:'일일 별빛 단추 생산',          unit:'개',type:'daily', cat:'daily', icon:'🔘' },
    '30': { no:'30', name:'별빛 보석',        full:'일일 별빛 보석 생산',          unit:'개',type:'daily', cat:'daily', icon:'💎' },
    /* ⛏️ 광산(2026-12-21) — 새싹 광산 탐험에 실제로 적용된다(js/mine.js) */
    '31': { no:'31', name:'광산 시작 에너지', full:'광산 탐험 시작 에너지 증가',   unit:'',  type:'int',  cat:'mine', icon:'⛏️', cap:15 },
    '32': { no:'32', name:'광산 원석 추가',   full:'광산 원석 1개 추가 획득 확률', unit:'%', type:'prob', cat:'mine', icon:'💎', cap:100 },
    '33': { no:'33', name:'무지개 전환',      full:'무지개 전환 확률 +%p (일반 원석 → 무지개 원석)', unit:'%p', type:'prob', cat:'mine', icon:'🌈', cap:100 },
    '34': { no:'34', name:'수상한 알 유물',   full:'수상한 알 유물 확률 +%p (기본 30%에 가산)', unit:'%p', type:'prob', cat:'mine', icon:'🏺', cap:100 },
    /* 🎯 확정 천장(2026-12-30) — 인형 뽑기 연속 실패 확정 횟수를 줄인다(js/game.js pityMax) */
    '36': { no:'36', name:'확정 천장',        full:'인형 뽑기 연속 실패 확정 천장 -1회 (15 → 14회)', unit:'회', type:'int', cat:'pull', icon:'🎯', cap:1 }
  };

  /* 화면 필터 — 획득 분류(상시·시즌) + 효과 분류 */
  var FILTERS = [
    { id:'all',     name:'전체',      kind:'all' },
    { id:'always',  name:'상시',      kind:'acquire' },
    { id:'season',  name:'시즌',      kind:'acquire' },
    { id:'economy', name:'경제',      kind:'effect' },
    { id:'pull',    name:'뽑기',      kind:'effect' },
    { id:'garden', name:'정원 수확', kind:'effect' },
    { id:'craft',   name:'공방',      kind:'effect' },
    { id:'mine',    name:'광산',      kind:'effect' },
    { id:'daily',   name:'일일 생산', kind:'effect' }
  ];

  /* ---------- 가구 108종 고정 효과 ----------
     [가구 id, 효과 번호, 수치, 등급, 획득 분류]
     · 효과 번호 null = 효과 없음(기본 자취방 12종)
     · 등급 : B(테마 컬렉션) · ★/★★/★★★/SECRET(별빛·크리스마스) · 한정(소원·기념)
     · 획득 : shop(상점 구매) · craft(공방 상시 도안) · season(시즌 한정) · wish(소원의 분수) · gift(우편·기념) · base(기본)
     효과가 실제로 붙은 84종은 모두 슬롯에 장착할 수 있다. */
  var ITEM_ROWS = [
    /* 기본 자취방 12종 — 효과 없음 */
    ['starter_clock',      null, 0, '기본', 'base'],
    ['starter_shelf',      null, 0, '기본', 'base'],
    ['starter_bed',        null, 0, '기본', 'base'],
    ['starter_window',     null, 0, '기본', 'base'],
    ['starter_moving_box', null, 0, '기본', 'base'],
    ['starter_table',      null, 0, '기본', 'base'],
    ['starter_slippers',   null, 0, '기본', 'base'],
    ['starter_lamp',       null, 0, '기본', 'base'],
    ['starter_background', null, 0, '기본', 'base'],
    ['starter_floor',      null, 0, '기본', 'base'],
    ['starter_rug',        null, 0, '기본', 'base'],
    ['starter_display',    null, 0, '기본', 'base'],

    /* 🍓 딸기우유 코티지 12종 (등급 B) */
    ['strawberry_clock',      '01',  5, 'B', 'shop'],
    ['strawberry_shelf',      '25',  1, 'B', 'shop'],
    ['strawberry_bed',        '20',  5, 'B', 'shop'],
    ['strawberry_window',     '04',  5, 'B', 'shop'],
    ['strawberry_basket',     '20',  5, 'B', 'shop'],
    ['strawberry_table',      '01',  5, 'B', 'shop'],
    ['strawberry_slippers',   '08',  5, 'B', 'shop'],
    ['strawberry_lamp',       '26',  1, 'B', 'shop'],
    ['strawberry_background', '05',  3, 'B', 'shop'],
    ['strawberry_floor',      '24',  1, 'B', 'shop'],
    ['strawberry_rug',        '06',  1, 'B', 'shop'],
    ['strawberry_display',    '03',  5, 'B', 'shop'],

    /* 🌰 도토리 오두막 12종 (등급 B) */
    ['acorn_clock',      '01',  5, 'B', 'shop'],
    ['acorn_shelf',      '24',  1, 'B', 'shop'],
    ['acorn_bed',        '21',  3, 'B', 'shop'],
    ['acorn_window',     '04',  5, 'B', 'shop'],
    ['acorn_chest',      '12',  3, 'B', 'shop'],
    ['acorn_table',      '14', -3, 'B', 'shop'],
    ['acorn_slippers',   '08',  5, 'B', 'shop'],
    ['acorn_lamp',       '22',  1, 'B', 'shop'],
    ['acorn_background', '23',  1, 'B', 'shop'],
    ['acorn_floor',      '24',  1, 'B', 'shop'],
    ['acorn_rug',        '10',  1, 'B', 'shop'],
    ['acorn_display',    '15',  3, 'B', 'shop'],

    /* 🐚 바닷속 진주 궁전 12종 (등급 B) */
    ['pearl_clock',     '01',  5, 'B', 'shop'],
    ['pearl_shelf',     '03',  5, 'B', 'shop'],
    ['pearl_bed',       '20',  5, 'B', 'shop'],
    ['pearl_window',    '04',  5, 'B', 'shop'],
    ['pearl_box',       '20',  5, 'B', 'shop'],
    ['pearl_table',     '05',  3, 'B', 'shop'],
    ['pearl_accessory', '09',  3, 'B', 'shop'],
    ['pearl_lamp',      '27',  1, 'B', 'shop'],
    ['pearl_wallpaper', '26',  1, 'B', 'shop'],
    ['pearl_floor',     '27',  1, 'B', 'shop'],
    ['pearl_rug',       '06',  1, 'B', 'shop'],
    ['pearl_display',   '03',  5, 'B', 'shop'],

    /* 🎨 알록달록 아틀리에 12종 (등급 B) */
    ['atelier_clock',     '01',  5, 'B', 'shop'],
    ['atelier_shelf',     '17',  5, 'B', 'shop'],
    ['atelier_bed',       '25',  1, 'B', 'shop'],
    ['atelier_window',    '04',  5, 'B', 'shop'],
    ['atelier_box',       '15',  3, 'B', 'shop'],
    ['atelier_table',     '14', -3, 'B', 'shop'],
    ['atelier_accessory', '10',  1, 'B', 'shop'],
    ['atelier_lamp',      '26',  1, 'B', 'shop'],
    ['atelier_wallpaper', '23',  1, 'B', 'shop'],
    ['atelier_floor',     '24',  1, 'B', 'shop'],
    ['atelier_rug',       '26',  1, 'B', 'shop'],
    ['atelier_display',   '17',  5, 'B', 'shop'],

    /* 🌙 달빛 천문대 12종 (등급 B) */
    ['moonlight_clock',     '01',  5, 'B', 'shop'],
    ['moonlight_shelf',     '28',  1, 'B', 'shop'],
    ['moonlight_bed',       '20',  5, 'B', 'shop'],
    ['moonlight_window',    '04',  5, 'B', 'shop'],
    ['moonlight_basket',    '21',  3, 'B', 'shop'],
    ['moonlight_table',     '14', -3, 'B', 'shop'],
    ['moonlight_slippers',  '09',  3, 'B', 'shop'],
    ['moonlight_lamp',      '29',  1, 'B', 'shop'],
    ['moonlight_background','05',  3, 'B', 'shop'],
    ['moonlight_floor',     '24',  1, 'B', 'shop'],
    ['moonlight_rug',       '10',  1, 'B', 'shop'],
    ['moonlight_display',   '03',  5, 'B', 'shop'],

    /* ⛲ 소원의 분수 한정 4종 */
    ['wish_star_lamp',     '20', 10, '한정', 'wish'],
    ['wish_moon_musicbox', '03', 10, '한정', 'wish'],
    ['wish_star_window',   '04', 10, '한정', 'wish'],
    ['wish_star_dome',     '07',  2, '한정', 'wish'],

    /* 🎁 튜토리얼·기념 한정 2종 */
    ['citizen_certificate', '01', 5, '한정', 'gift'],
    ['cozy_first_bed',      '20', 5, '한정', 'gift'],

    /* 🌠 별빛 오두막 13종 (공방 상시 도안) */
    ['starlit_clock',      '01',   8, '★',      'craft'],
    ['starlit_lamp',       '22',   4, '★',      'craft'],
    ['starlit_slippers',   '08',  16, '★',      'craft'],
    ['starlit_chest',      '11', 0.8, '★',      'craft'],
    ['starlit_rug',        '23',   2, '★',      'craft'],
    ['starlit_window',     '04',  16, '★★',     'craft'],
    ['starlit_table',      '14',  -8, '★★',     'craft'],
    ['starlit_floor',      '28',   2, '★★',     'craft'],
    ['starlit_shelf',      '17',  16, '★★',     'craft'],
    ['starlit_display',    '07',   8, '★★★',    'craft'],
    ['starlit_bed',        '20',  40, '★★★',    'craft'],
    ['starlit_background', '19',   8, '★★★',    'craft'],
    ['starlit_secret',     '30',   1, 'SECRET', 'craft'],

    /* 🎄 포근한 크리스마스 13종 (시즌 한정) */
    ['xmas_wreath',       '05', 10, '★',      'season'],
    ['xmas_gifts',        '06',  3, '★',      'season'],
    ['xmas_snowman',      '21', 10, '★',      'season'],
    ['xmas_rug',          '01', 10, '★',      'season'],
    ['xmas_floor',        '20', 15, '★',      'season'],
    ['xmas_bell_tower',   '02',  5, '★★',     'season'],
    ['xmas_cocoa_stall',  '01', 20, '★★',     'season'],
    ['xmas_sleigh',       '15', 20, '★★',     'season'],
    ['xmas_snowglobe',    '13',  5, '★★',     'season'],
    ['xmas_shelf',        '16', -15,'★★★',    'season'],
    ['xmas_background',   '18', -15,'★★★',    'season'],
    ['xmas_tree',         '29',  1, '★★★',    'season'],
    ['xmas_snow_fx',      '29',  2, 'SECRET', 'season'],

    /* 🕰️ 골동품 가게 13종 (2027-01~02 시즌 한정 · 공방 시즌 뽑기) — README(PR #34) 효과 배정표 그대로 */
    ['antique_background',      '18', -15, '★★★',    'season'],
    ['antique_floor',           '24',   5, '★',      'season'],
    ['antique_wall_left',       '02',   5, '★',      'season'],
    ['antique_wall_right',      '14',  -8, '★★',     'season'],
    ['antique_main_display',    '16', -15, '★★★',    'season'],
    ['antique_rest_area',       '15',  20, '★★',     'season'],
    ['antique_table',           '05',  10, '★★',     'season'],
    ['antique_rug',             '06',   3, '★',      'season'],
    ['antique_decor_left',      '03',  10, '★',      'season'],
    ['antique_decor_center',    '17',  10, '★',      'season'],
    ['antique_decor_right',     '19',   8, '★★★',    'season'],
    ['antique_special_display', '07',   3, '★★',     'season'],
    ['antique_room_fx',         '36',  -1, 'SECRET', 'season'],

    /* 💌 고백 연습실 13종 (2027-02~03 시즌 한정) — 등급별 수치는 크리스마스·골동품 가게와 같은 값만 쓴 초안 */
    ['cfr_background',      '18', -15, '★★★',    'season'],
    ['cfr_main_display',    '16', -15, '★★★',    'season'],
    ['cfr_decor_right',     '29',   1, '★★★',    'season'],
    ['cfr_wall_right',      '13',   5, '★★',     'season'],
    ['cfr_rest_area',       '01',  20, '★★',     'season'],
    ['cfr_table',           '15',  20, '★★',     'season'],
    ['cfr_special_display', '07',   3, '★★',     'season'],
    ['cfr_floor',           '20',  15, '★',      'season'],
    ['cfr_wall_left',       '01',  10, '★',      'season'],
    ['cfr_rug',             '21',  10, '★',      'season'],
    ['cfr_decor_left',      '17',  10, '★',      'season'],
    ['cfr_decor_center',    '06',   3, '★',      'season'],
    ['cfr_room_fx',         '29',   2, 'SECRET', 'season'],

    /* ⛏️ 광산 단품 가구 4종 (상점 단품 · 2026-12-21) — 성격에 맞춰 광산 효과 31~34 하나씩 */
    ['mine_lantern',           '31', 2, 'B', 'shop'],   /* 별빛 랜턴 → 시작 에너지 +2 */
    ['mine_ore_box',           '32', 8, 'B', 'shop'],   /* 원석 표본함 → 원석 추가 +8% */
    ['mine_rainbow_terrarium', '33', 4, 'B', 'shop'],   /* 무지개 수정 → 무지개 원석 확률 +4% */
    ['mine_relic_stand',       '34', 5, 'B', 'shop']    /* 고대 유물 나침반 → 유물 확률 +5% */
  ];

  var ITEM_FX = {};
  ITEM_ROWS.forEach(function(r){
    ITEM_FX[r[0]] = { id:r[0], e:r[1] || null, v:r[2] || 0, grade:r[3] || '', acquire:r[4] || '' };
  });

  /* ---------- 숫자 표기 ---------- */
  function round2(n){ return Math.round(n * 100) / 100; }
  function num(n){
    var v = round2(n);
    return String(v);
  }
  function signed(n){
    var v = round2(n);
    return (v > 0 ? '+' : '') + num(v);
  }

  /* ---------- 조회 ---------- */
  function of(id){ return ITEM_FX[id] || null; }
  function effect(id){
    var f = ITEM_FX[id];
    return f && f.e ? EFFECTS[f.e] : null;
  }
  function hasEffect(id){ return !!(ITEM_FX[id] && ITEM_FX[id].e); }
  function grade(id){ var f = ITEM_FX[id]; return f ? f.grade : ''; }
  function acquireOf(id){ var f = ITEM_FX[id]; return f ? f.acquire : ''; }

  /* 배지 한 줄 — "알바 보상 +5%" · "매일 코인 5개" */
  function label(id){
    var f = ITEM_FX[id];
    if(!f || !f.e) return '';
    var e = EFFECTS[f.e];
    if(e.type === 'daily') return '매일 ' + e.name + ' ' + num(f.v) + e.unit;
    return e.name + ' ' + signed(f.v) + e.unit;
  }

  /* ---------- 슬롯 ---------- */
  function clampSlots(n){
    n = Math.floor(Number(n));
    if(!isFinite(n)) return SLOT_BASE;
    return Math.max(SLOT_BASE, Math.min(SLOT_MAX, n));
  }
  /* 저장값 → 항상 같은 모양의 배열 (길이 = 열린 칸 수, 최소 3 · 최대 5) */
  function ensure(raw, unlocked){
    var len = clampSlots(unlocked || (Array.isArray(raw) ? raw.length : SLOT_BASE));
    var out = [];
    for(var i = 0; i < len; i++){
      var v = Array.isArray(raw) ? raw[i] : null;
      out.push(typeof v === 'string' && v ? v : null);
    }
    return out;
  }
  /* 보유한 효과 가구만 · 같은 가구 두 번 장착 금지 · 효과 없는 가구 제외 */
  function sanitize(slots, owns){
    var seen = {}, out = ensure(slots);
    for(var i = 0; i < out.length; i++){
      var id = out[i];
      if(!id || seen[id] || !hasEffect(id) || (owns && !owns(id))){ out[i] = null; continue; }
      seen[id] = true;
    }
    return out;
  }
  function indexOf(slots, id){
    for(var i = 0; i < (slots || []).length; i++) if(slots[i] === id) return i;
    return -1;
  }
  function firstEmpty(slots){
    for(var i = 0; i < (slots || []).length; i++) if(!slots[i]) return i;
    return -1;
  }
  /* 장착 — 같은 가구가 이미 다른 칸에 있으면 그 칸을 비운 뒤 옮긴다.
     효과 없는 가구·모르는 id·범위 밖 칸이면 null (저장하지 않는다). */
  function equip(slots, index, id, owns){
    var out = ensure(slots);
    if(!(index >= 0 && index < out.length)) return null;
    if(!id || !hasEffect(id)) return null;
    if(owns && !owns(id)) return null;
    var prev = indexOf(out, id);
    if(prev >= 0 && prev !== index) out[prev] = null;
    out[index] = id;
    return out;
  }
  function unequip(slots, index){
    var out = ensure(slots);
    if(!(index >= 0 && index < out.length)) return null;
    out[index] = null;
    return out;
  }

  /* ---------- 합산 ----------
     · 서로 다른 가구의 같은 효과는 더한다 (0.8% 같은 소수점도 그대로)
     · 할인 계열(05·14·16·18)은 절댓값 50% 상한, 확률 계열과 광산 시작 에너지(31)는 각자의 cap 상한
     · 일일 생산은 개수 합, 정수형(31)은 +N(단위 unit)으로 표기 */
  function totals(slots){
    var sums = {}, order = [];
    (slots || []).forEach(function(id){
      var f = ITEM_FX[id];
      if(!f || !f.e) return;
      if(!sums[f.e]){ sums[f.e] = { e:f.e, def:EFFECTS[f.e], raw:0, items:[] }; order.push(f.e); }
      sums[f.e].raw += Number(f.v) || 0;
      sums[f.e].items.push(id);
    });
    var list = [], daily = {}, dailyList = [];
    order.sort().forEach(function(eid){
      var s = sums[eid], def = s.def;
      var value = round2(s.raw), capped = false;
      if(def.type === 'daily'){
        value = Math.round(value);
        var d = { e:eid, name:def.name, icon:def.icon, amount:value,
          text:def.name + ' ' + value + def.unit, items:s.items.slice() };
        daily[def.name] = value;
        dailyList.push(d);
        list.push({ e:eid, name:def.name, full:def.full, icon:def.icon, type:'daily',
          value:value, unit:def.unit, text:d.text, cap:null, capped:false, items:s.items.slice() });
        return;
      }
      if(def.cap != null && Math.abs(value) > def.cap){ value = value < 0 ? -def.cap : def.cap; capped = true; }
      list.push({ e:eid, name:def.name, full:def.full, icon:def.icon, type:def.type,
        value:value, unit:def.unit, text:def.name + ' ' + signed(value) + def.unit,
        cap:def.cap == null ? null : def.cap, capped:capped, items:s.items.slice() });
    });
    return { list:list, daily:daily, dailyList:dailyList };
  }

  /* 일일 생산 한 줄 요약 — "코인 10개 · 목재 2개" */
  function dailyText(slots){
    var t = totals(slots);
    if(!t.dailyList.length) return '';
    return t.dailyList.map(function(d){ return d.name + ' ' + d.amount + '개'; }).join(' · ');
  }

  /* =========================================================
     2차 — 효과 실연동 도우미
     · 게임·공방·상점은 직접 수치를 만지지 않고 ctx() 하나만 쓴다.
     · 장착이 0개면 모든 값이 0/변화 없음이라 기존 동작과 100% 같다.
     ========================================================= */

  /* 일일 생산 효과 번호 → 저장 키 (공방 재료 키와 같다) */
  var DAILY_KEY = {
    '20':'coins', '21':'cotton', '22':'thread', '23':'cloth', '24':'wood',
    '25':'fabric', '26':'paint', '27':'parts', '28':'piece', '29':'button', '30':'gem'
  };
  var DAILY_META = {
    coins:  ['코인','🪙'],        cotton: ['몽글솜','☁️'],   thread: ['실타래','🧵'],
    cloth:  ['자투리 원단','🧶'], button: ['별빛 단추','🔘'], wood:   ['목재','🪵'],
    fabric: ['패브릭','🧷'],      paint:  ['페인트','🎨'],   parts:  ['장식 부품','⚙️'],
    gem:    ['별빛 보석','💎'],   piece:  ['도안 조각','📜']
  };
  /* 화면에 그릴 효과 아이콘 — 별빛 보석은 다이아와 헷갈리지 않게 그림으로 */
  function iconHtml(id){
    return id === '19' || id === '30' ? '<img class="lr-inline-ico" src="assets/workshop/gem.webp" alt="" width="16" height="16">' : (EFFECTS[id] ? EFFECTS[id].icon : '✨');
  }
  /* 하루치 우편 내용 — 로컬(게스트) 우편함과 서버 SQL 이 같은 값을 내도록 규칙은 여기 하나 */
  function dailyMail(day, c){
    c = c || current();
    var gains = c.dailyGains ? c.dailyGains() : {};
    var coins = Math.max(0, Math.round(Number(gains.coins) || 0));
    var items = Object.keys(gains)
      .filter(function(k){ return k !== 'coins' && gains[k] > 0; })
      .map(function(k){
        var m = DAILY_META[k] || [k, '🎁'];
        return { key:k, name:m[0], icon:m[1], amount:gains[k] };
      });
    if(!coins && !items.length) return null;
    return { day:day, coins:coins, items:items,
      title:'🗓️ 가구 효과 생산품 · ' + String(day).slice(5).replace('-', '/') };
  }
  /* 보관 7일 — 오늘 포함 7일치만 남긴다(문자열 YYYY-MM-DD 비교) */
  function pruneDailyMails(mails, today, keepDays){
    var keep = keepDays || 7;
    var start = new Date(today + 'T00:00:00Z');
    start.setUTCDate(start.getUTCDate() - (keep - 1));
    var from = start.toISOString().slice(0, 10);
    return (mails || []).filter(function(m){
      return m && typeof m.day === 'string' && m.day >= from && m.day <= today;
    });
  }
  /* 로컬 우편함 — 하루 1통 · 7일 보관. 반환 { mails, created } */
  function ensureDailyBox(box, today, c, keepDays){
    var mails = pruneDailyMails(box && box.mails, today, keepDays || 7);
    var created = false;
    if(!mails.some(function(m){ return m.day === today; })){
      var daily = dailyMail(today, c || current());
      if(daily){
        mails.unshift({ id:'local-' + today, day:today, title:daily.title,
          body:'매일 0시(한국 시간), 장착한 가구 효과가 오늘의 생산품을 만들어 우편함에 넣어 두었어요.\n' +
               '받은 재화는 공방 재료 보관함에 차곡차곡 쌓여요 · 이 편지는 7일 뒤 사라져요.',
          reward_coins:daily.coins, reward_tickets:0, reward_furniture:[], reward_title:null,
          reward_items:daily.items, has_reward:true, claimed:false,
          claimed_at:null, read_at:null, created_at:new Date().toISOString() });
        created = true;
      }
    }
    return { mails:mails, created:created };
  }
  /* 수령 — id 가 없으면 받을 것 모두. 반환 { mails, coins, items, claimed } */
  function claimDailyBox(box, id, nowIso){
    var mails = (box && box.mails) || [];
    var targets = (id == null)
      ? mails.filter(function(m){ return m && m.has_reward && !m.claimed; })
      : mails.filter(function(m){ return m && String(m.id) === String(id) && !m.claimed; });
    var coins = 0, items = {}, ids = [];
    targets.forEach(function(m){
      coins += Number(m.reward_coins) || 0;
      (m.reward_items || []).forEach(function(it){
        if(!it || !it.key || it.key === 'coins') return;
        items[it.key] = (items[it.key] || 0) + (Number(it.amount) || 0);
      });
      m.claimed = true;
      m.claimed_at = nowIso || new Date().toISOString();
      m.read_at = m.read_at || m.claimed_at;
      ids.push(m.id);
    });
    return { mails:mails, coins:coins, items:items, claimed:ids };
  }

  /* 장착 슬롯(배열) 또는 totals() 결과 → 계산 도우미 */
  function ctx(slots, food){
    var t = (slots && slots.list) ? slots : totals(slots);
    var m = {}, mfx = {}, macc = {};
    t.list.forEach(function(x){
      m[x.e] = x.value;
      /* 💍 장신구만 얹은 수치는 '가구 효과'로 세지 않는다 — 출처 표기를 나누기 위해 */
      if(x.from !== 'acc') mfx[x.e] = x.value;
      else if(typeof mfx[x.e] !== 'number') mfx[x.e] = 0;
      if(x.from === 'acc' || x.from === 'mixed') macc[x.e] = true;
    });
    var foodOn = !!(food && EFFECTS[food.effect]);
    if(foodOn){
      var e = food.effect;
      var base = m[e] || 0;
      var sum = food.value < 0 ? -(Math.abs(base) + Math.abs(food.value)) : base + food.value;
      var cap = EFFECTS[e].cap;
      m[e] = cap ? Math.max(-cap, Math.min(cap, sum)) : sum;
    }
    /* 출처 — 이 수치에 가구(장착 슬롯)와 음식(식당 15분 효과) 중 무엇이 기여했는지.
       음식이 같은 번호를 올리거나 내리면 합쳐진 값만 보이므로, 표시에서 둘을 나눠 쓴다. */
    function sourceOf(code){
      var fx = typeof mfx[code] === 'number' && mfx[code] !== 0;
      var fd = !!(foodOn && food.effect === code && food.value);
      return { fx: !!fx, food: fd, acc: !!macc[code] };
    }
    function srcName(s){
      if(s.acc && s.fx && s.food) return '가구·장신구·음식 효과';
      if(s.acc && s.fx) return '가구·장신구 효과';
      if(s.acc && s.food) return '장신구·음식 효과';
      if(s.acc) return '장신구 효과';
      return s.fx && s.food ? '가구·음식 효과' : s.food ? '음식 효과' : '가구 효과';
    }
    function srcMark(s){
      var head = s.fx ? '✨' : '';
      if(s.acc) head += '💍';
      if(s.food) head += '🍲';
      return head || '✨';
    }
    /* '✨ 가구 효과' · '🍲 음식 효과' · '✨🍲 가구·음식 효과' */
    function fxLabel(code){ var s = sourceOf(code); return srcMark(s) + ' ' + srcName(s); }
    function val(e){ var v = m[e]; return typeof v === 'number' ? v : 0; }
    function up(e){ return Math.max(0, val(e)); }              /* 증가 % */
    /* 감소 % — 1차 표는 05 만 +값, 14·16·18 은 -값으로 적혀 있다. 부호와 무관하게 크기로 본다. */
    function cut(e){ return Math.min(50, Math.abs(val(e))); }
    function prob(e){ return Math.max(0, Math.min(100, val(e))); }
    function chance(e, rng){
      var p = prob(e);
      if(!(p > 0)) return false;
      return (rng ? rng() : Math.random()) * 100 < p;
    }
    /* 증가 배율 적용 — 소수점은 반올림 */
    function scaled(n, e){
      var p = up(e);
      if(!p || !(n > 0)) return n;
      return Math.round(n * (1 + p / 100));
    }
    /* 비용 할인 — 재료별 최소 1개, 값이 0인 항목(무료)은 그대로 */
    function reduced(cost, e){
      var p = cut(e), out = {}, saved = {};
      Object.keys(cost || {}).forEach(function(k){
        var n = Number(cost[k]) || 0;
        if(!(n > 0)){ out[k] = n; return; }
        var next = p ? Math.max(1, Math.round(n * (1 - p / 100))) : n;
        out[k] = next;
        if(n - next > 0) saved[k] = n - next;
      });
      return { cost: out, saved: saved, pct: p, src: sourceOf(e) };
    }
    /* 알바 보상 — 01 증가 후 02 확률이면 2배 */
    function jobPay(base){
      base = Math.max(0, Math.round(Number(base) || 0));
      var tool = root.ClawTools ? root.ClawTools.jobPct() : 0;   /* 조리도구 — 가구·장신구·음식과 더한다 */
      var p = up('01') + tool, cap = EFFECTS['01'].cap;
      if(cap) p = Math.min(cap, p);                              /* 상한이 있으면 조리도구까지 더한 뒤 한 번 더 건다 */
      var add = (p && base) ? Math.round(base * p / 100) : 0;
      var doubled = chance('02');
      var total = (base + add) * (doubled ? 2 : 1);
      var s1 = sourceOf('01');
      var s2 = doubled ? sourceOf('02') : { fx:false, food:false };
      var src = { fx: !!(s1.fx || s2.fx), food: !!(s1.food || s2.food), acc: !!(s1.acc || s2.acc) };
      return { base: base, pct: p, add: add, doubled: doubled, total: total, extra: total - base,
        src: src, mark: srcMark(src),
        label: !tool ? srcMark(src) + ' ' + srcName(src)
          : src.fx || src.food || src.acc ? srcMark(src) + ' ' + srcName(src).replace(' 효과', '·조리도구 효과') : '🍳 조리도구 효과' };
    }
    /* 상점 가격 — 05 할인(상한 50%, 0원 제외 최소 1코인) */
    function price(base){
      base = Math.max(0, Math.floor(Number(base) || 0));
      var p = cut('05');
      var src = sourceOf('05');
      if(!base || !p) return { base:base, price:base, pct:0, saved:0, src:src };
      var next = Math.max(1, Math.round(base * (1 - p / 100)));
      return { base:base, price:next, pct:p, saved:base - next, src:src };
    }
    /* 일일 생산 재화 — {key: amount} (0개는 뺀다) */
    function dailyGains(){
      var out = {};
      t.dailyList.forEach(function(d){
        var key = DAILY_KEY[d.e];
        if(key && d.amount > 0) out[key] = (out[key] || 0) + d.amount;
      });
      return out;
    }
    return { totals: t, list: t.list, daily: t.daily || {}, dailyList: t.dailyList || [],
        any: function(){ return t.list.length > 0 || !!(food && EFFECTS[food.effect]) || !!(root.ClawTools && root.ClawTools.jobPct()); },
        sourceOf: sourceOf, fxLabel: fxLabel, srcMark: srcMark, srcName: srcName,
        food: food && EFFECTS[food.effect] ? food : null,
        value: val, up: up, cut: cut, prob: prob, chance: chance,
        scaled: scaled, reduced: reduced, price: price, jobPay: jobPay, dailyGains: dailyGains };
  }

  /* 지금 이 기기에서 장착 중인 효과 — 실패해도 게임을 막지 않는다 */
  function current(){
    var food = root.ClawTown?.game?.activeFood?.(Date.now());
    try{
      var mr = root.MyRoom;
      if(mr && mr.fx && mr.fx.totals){
        var t = mr.fx.totals();
        /* 💍 진열대 인형이 낀 생활 효과(장신구)를 가구 효과에 합쳐서 돌려준다 */
        if(root.MineAccessories && root.MineAccessories.merge) t = root.MineAccessories.merge(t);
        return ctx(t, food);
      }
    }catch(e){}
    return ctx([], food);
  }

  root.FurnitureFX = {
    SLOT_BASE: SLOT_BASE,
    SLOT_MAX: SLOT_MAX,
    EFFECTS: EFFECTS,
    FILTERS: FILTERS,
    ITEM_ROWS: ITEM_ROWS,
    of: of,
    effect: effect,
    iconHtml: iconHtml,
    hasEffect: hasEffect,
    grade: grade,
    acquireOf: acquireOf,
    label: label,
    ensure: ensure,
    sanitize: sanitize,
    indexOf: indexOf,
    firstEmpty: firstEmpty,
    equip: equip,
    unequip: unequip,
    totals: totals,
    dailyText: dailyText,
    ctx: ctx,
    current: current,
    DAILY_KEY: DAILY_KEY,
    DAILY_META: DAILY_META,
    dailyMail: dailyMail,
    pruneDailyMails: pruneDailyMails,
    ensureDailyBox: ensureDailyBox,
    claimDailyBox: claimDailyBox,
    round2: round2
  };
})(typeof window !== 'undefined' ? window : globalThis);
