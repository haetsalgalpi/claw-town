/* =========================================================
   mine-data.js — ⛏️ 새싹 광산 · 장신구 공방 데이터
   · 그림: assets/mine/ (지역 배경 6 · 타일 16 · 장신구 11 · 재능 12 · 강화 9)
   · 수치를 조정할 때는 이 파일만 고치면 된다(화면은 여기 값만 읽는다).
   ========================================================= */
(function(root){
  'use strict';

  /* ---------- 재능 12종 (인형마다 하나) ----------
     desc 는 각성 단계와 상관없는 한 줄 요약이고, 실제 수치는 talentParams(k, 각성) 가 돌려준다.
     (0각 = 기본 재능을 낮춰 둔 상태, 1각부터 예전 성능, 3각에서 더 강해진다) */
  var TALENTS = [
    { name:'파괴의 화신',   desc:'선택한 칸 주변을 무료 채굴',              icon:'assets/mine/talents/d00.webp' },
    { name:'치유의 천사',   desc:'에너지를 회복',                          icon:'assets/mine/talents/d01.webp' },
    { name:'행운의 손',     desc:'원석 채굴 시 일정 확률로 +1개',          icon:'assets/mine/talents/d02.webp' },
    { name:'기적의 주인공', desc:'채굴이 막히면 한 번 부활',                icon:'assets/mine/talents/d03.webp' },
    { name:'신출귀몰',      desc:'대각선 포함 멀리까지 이동',               icon:'assets/mine/talents/d04.webp' },
    { name:'시간 여행자',   desc:'이전 층으로 무료 복귀',                   icon:'assets/mine/talents/d05.webp' },
    { name:'불굴의 용사',   desc:'에너지가 적을 때 채굴 비용 1 감소',       icon:'assets/mine/talents/d06.webp' },
    { name:'수호천사',      desc:'다음 유료 채굴을 무료로',                 icon:'assets/mine/talents/d07.webp' },
    { name:'천재 전략가',   desc:'선택한 열의 채굴 비용 감소',              icon:'assets/mine/talents/d08.webp' },
    { name:'보물 사냥꾼',   desc:'숨은 상자 발견 · 일반 돌 일부가 상자로 변해', icon:'assets/mine/talents/d09.webp' },
    { name:'연금술사',      desc:'주변 흙과 돌을 원석으로 변환',            icon:'assets/mine/talents/d10.webp' },
    { name:'별을 읽는 자',  desc:'일반 원석이 무지개로 바뀔 확률 증가',     icon:'assets/mine/talents/d11.webp' }
  ];

  /* ---------- 블록 22종 (0~16 기존 + 17~21 지역 기믹) ---------- */
  /* index 6 은 '빈칸'(그림 없음) — 이미 캔 칸 */
  var TILES = [
    { name:'흙',        cost:1, color:'#c68660', art:'assets/mine/tiles/t00.webp' },
    { name:'돌',        cost:2, color:'#9c9092', art:'assets/mine/tiles/t01.webp' },
    { name:'암석',      cost:4, color:'#726079', art:'assets/mine/tiles/t02.webp' },
    { name:'원석',      cost:3, color:'#457e91', art:'assets/mine/tiles/t03.webp' },
    { name:'버섯',      cost:0, color:'#619881', art:'assets/mine/tiles/t04.webp' },
    { name:'균열',      cost:1, color:'#c86447', art:'assets/mine/tiles/t05.webp' },
    { name:'빈칸',      cost:0, color:'#382837', art:'' },
    { name:'보물상자',  cost:2, color:'#b37937', art:'assets/mine/tiles/t07.webp' },
    { name:'에너지 결정', cost:1, color:'#558960', art:'assets/mine/tiles/t08.webp' },
    { name:'무지개 원석', cost:3, color:'#8868c8', art:'assets/mine/tiles/t09.webp' },
    { name:'땅굴',      cost:1, color:'#867076', art:'assets/mine/tiles/t10.webp' },
    { name:'얼음',      cost:1, color:'#70acbe', art:'assets/mine/tiles/t11.webp' },
    { name:'용암',      cost:6, color:'#c34d34', art:'assets/mine/tiles/t12.webp' },
    { name:'모래시계',  cost:1, color:'#bc8f52', art:'assets/mine/tiles/t13.webp' },
    { name:'수상한 알', cost:2, color:'#a782b5', art:'assets/mine/tiles/t14.webp' },
    { name:'황금 버섯', cost:1, color:'#e8ac32', art:'assets/mine/tiles/t15.webp' },
    { name:'자석',      cost:1, color:'#49739f', art:'assets/mine/tiles/t16.webp' },
    { name:'못 부수는 바위', cost:0, blocked:true, color:'#5a5f7a', art:'assets/mine/tiles/t17.webp' },
    { name:'흐르는 용암', cost:4, color:'#f08a2e', art:'assets/mine/tiles/t18.webp' },
    { name:'열쇠',      cost:1, color:'#e8b43a', art:'assets/mine/tiles/t19.webp' },
    { name:'잠긴 보물상자', cost:2, color:'#9a7bd0', art:'assets/mine/tiles/t20.webp' },
    { name:'끈적 거미줄', cost:1, color:'#b8a8d8', art:'assets/mine/tiles/t21.webp' }
  ];
  var TILE_FX = ['', '', '', '', '에너지 회복', '주변 채굴', '무료 이동', '원석 2~6개', '에너지 +10',
    '일반 원석과 무지개 원석 1개 동시 획득', '3~7층 하강', '진행 방향으로 2칸 활주', '비용 6',
    '재능 완충', '30%로 유물, 그 외 원석 2개', '최대 에너지 +5 · 탐험 1지역은 +3', '반경 2칸 광물 수집',
    '채굴 불가 · 우회 필요', '2턴마다 인접 칸 확산 · 얼음에 굳음', '열쇠 획득',
    '열쇠 필요 · 고급 보상', '다음 채굴 비용 +1'];

  /* ---------- 지역 6 ---------- */
  /* gimmicks = 그 지역에 배치하는 기믹 메타(rock·lava·key·web). 새싹 광산(0)은 기존 지형 그대로 */
  var REGIONS = [
    { name:'새싹 광산',   bg:'assets/mine/bg_0.webp', shade:'#553e34', tint:'#f6ecd6', gimmicks:[] },
    { name:'반딧불 동굴', bg:'assets/mine/bg_1.webp', shade:'#18483e', tint:'#e3f4ee', gimmicks:['web','rock'] },
    { name:'수정 광산',   bg:'assets/mine/bg_2.webp', shade:'#393863', tint:'#eee6fb', gimmicks:['rock','key'] },
    { name:'잊혀진 유적', bg:'assets/mine/bg_3.webp', shade:'#714526', tint:'#f8ecd8', gimmicks:['rock','key'], rockName:'유적 석벽' },
    { name:'마그마 동굴', bg:'assets/mine/bg_4.webp', shade:'#772a29', tint:'#fbe6da', gimmicks:['lava','rock'] },
    { name:'별빛 은하굴', bg:'assets/mine/bg_5.webp', shade:'#251941', tint:'#e6e2fb', gimmicks:['rock','lava','key','web'] }
  ];

  /* ---------- 지역 기믹 4종 (t17~t21) 수치 — 여기만 고치면 된다 ----------
     · rock:   한 줄 최대 2칸 · 3연속 금지 · 지역 첫 줄/0~3m 금지. probByZone 은 칸마다 놓일 확률
     · lava:   비용 4 · 2턴마다 상하좌우 빈칸(6)/흙(0)으로 확산 · 1회 최대 2칸 · 50m 구간당 12칸 상한
                · 한 줄 위험 칸(용암 t12/t18 + 바위 t17) 4칸 이상이 되는 확산 금지 · 얼음(t11) 인접 시 돌(t01)로 굳음
     · keyChest: 열쇠(19) 비용 1 · 잠긴 보물상자(20) 비용 2 · 보석 4~8 + 일반 원석 1~2(S.loot)
                · 25% 확률로 유물 1 또는 무지개 원석 1 · 같은 50m 구간에서 열쇠가 위쪽(작은 j) 줄
     · web:    끈적 거미줄(21) 비용 1 · 다음 유료 채굴 1칸 비용 +1 · 한 줄 최대 1칸 */
  var GIMMICK = {
    rock:     { maxPerRow:2, probByZone:[0, 0.03, 0.055, 0.055, 0.065, 0.075] },
    lava:     { cost:4, spreadEvery:2, maxPerTurn:2, blockCap:12, maxDangerPerRow:3,
                rowChanceByZone:[0, 0, 0, 0, 0.10, 0.14] },
    keyChest: { zones:[2, 3, 5], pairsPerBlock:2, gemMin:4, gemMax:8, oreMin:1, oreMax:2, bonusChance:0.25 },
    web:      { cost:1, rowChanceByZone:[0, 0.12, 0, 0, 0, 0.14] }
  };

  /* ---------- 지역별 원석 확률 — 계단식 (2026-12-20) ----------
     zone(j) 0~5 — 깊어질수록 일반 원석(t3)과 무지개 전환(t9)이 계단처럼 오른다.
     · oreByZone:  row(j) 기본 분포에서 보석(t3)이 차지하는 확률 폭. 줄어든 폭(0.13 − oreP)은 흙(t0)·돌(t1)에
                   기존 비율(38:20)대로 배분한다.
     · rainByZone: 일반 원석을 캘 때 무지개 원석(t9)으로 바뀔 확률.
                   재능 11(별을 읽는 자) 보유 시 Math.max(zoneRainP, TP(11).rainbow) 로 재능 보너스가 손해 보지 않게 한다.
     · zone 5(별빛 은하굴)는 예전 고정값(13% · 12%)과 같아 가장 깊은 지역의 체감은 그대로다. */
  var ORE_CURVE = {
    oreByZone:  [0.04, 0.06, 0.085, 0.105, 0.12, 0.13],
    rainByZone: [0.02, 0.04, 0.07, 0.09, 0.11, 0.12]
  };

  /* ---------- 깊이별 추가 원석 확률 — 안 A (2026-12-20) ----------
     원석 블록(t3·t9)을 캘 때 기본 원석 1개에 더해, 깊이 구역(zone 0~5)마다 독립 판정
     (js/mine.js collect() 의 roll(i, j, 92) < ORE_EXTRA[zone(j)])으로 성공하면 원석 +1개.
     · 다이아몬드 반지 판정(roll(i, j, 90))과 독립이라 같은 블록에서 둘 다 성공하면
       기본 1 + 반지 1 + 깊이 1 = 최대 3개가 된다.
     · 실패해도 기본 1개(와 반지 보상)는 그대로다.
     · zone 0(새싹 광산)은 0% — 예전처럼 추가 원석이 나오지 않는다. */
  var ORE_EXTRA = [0, 0.05, 0.10, 0.15, 0.22, 0.30];

  /* ---------- 쉼터 강화 9종 ---------- */
  var BOOSTS = [
    { name:'튼튼한 곡괭이', desc:'암석 비용 −1',        icon:'assets/mine/boosts/b0.webp' },
    { name:'커다란 배낭',   desc:'최대치와 에너지 +10', icon:'assets/mine/boosts/b1.webp' },
    { name:'버섯 애호가',   desc:'회복량 +3',           icon:'assets/mine/boosts/b2.webp' },
    { name:'폭발 전문가',   desc:'균열 범위 5×5',       icon:'assets/mine/boosts/b3.webp' },
    { name:'작은 기적',     desc:'즉시 15 회복',        icon:'assets/mine/boosts/b4.webp' },
    { name:'재능의 발견',   desc:'충전 1칸 단축',       icon:'assets/mine/boosts/b5.webp' },
    { name:'황금 손길',     desc:'25%로 원석 +1',       icon:'assets/mine/boosts/b6.webp' },
    { name:'행운의 부적',   desc:'미공개 지형 상자 증가', icon:'assets/mine/boosts/b7.webp' },
    { name:'비상식량',      desc:'부활 1회',            icon:'assets/mine/boosts/b8.webp' }
  ];

  /* ---------- 장신구 12종 ----------
     kind 'life' = 진열대에 놓인 인형이 착용하면 생활 효과가 켜진다(6종)
     kind 'mine' = 탐험대가 착용하면 광산 안에서만 효과(6종)
     fx = 가구 효과 코드(01·02·03·12·15) 또는 '35'(유료 뽑기 1코인 환급 · 장신구 전용, 가구 효과 31~34 는 광산 효과가 쓴다)
     · 2026-12-23 신규 2종(10 가넷 귀걸이 · 11 토파즈 브로치)은 임시 이모지 원화(a10.webp 🍷 · a11.webp 💠)로 넣어 두었다.
       원화 파일만 같은 경로에 교체하면 코드 수정 없이 바로 반영되고, 파일이 없으면 emoji 배지로 대체된다. */
  var ACC = [
    { name:'루비 반지',        kind:'life', label:'알바 수익',      unit:'%',  fx:'01', scales:[1,1.4,1.8,2.4,3,4],    mat:0, art:'assets/mine/acc/a0.webp', note:'접시 정리 콤보 보너스 제외' },
    { name:'에메랄드 브로치',  kind:'life', label:'정원 수확량',    unit:'%',  fx:'12', scales:[1,1.4,1.8,2.4,3,4],    mat:1, art:'assets/mine/acc/a1.webp', note:'별빛 단추 제외' },
    { name:'황수정 귀걸이',    kind:'life', label:'판매가',         unit:'%',  fx:'03', scales:[1,1.4,1.8,2.2,2.6,3],  mat:2, art:'assets/mine/acc/a2.webp' },
    { name:'진주 목걸이',      kind:'life', label:'알바 2배',       unit:'%p', fx:'02', scales:[0.5,0.8,1.1,1.5,2,2.5],   mat:0, art:'assets/mine/acc/a3.webp', note:'접시 정리 콤보 보너스 제외' },
    { name:'오팔 팔찌',        kind:'life', label:'일반 재료 교환 추가', unit:'%',  fx:'15', scales:[1.5,2.3,3,3.8,4.5,6], mat:1, art:'assets/mine/acc/a4.webp', note:'일반 재료 교환 전용 (원석·도안·인형 제외) · 거래당 확률로 1개 추가' },
    { name:'분홍수정 머리핀',  kind:'life', label:'집게 뽑기 1코인 환급', unit:'%', fx:'35', scales:[1,1.4,1.8,2.4,3,4],  mat:2, art:'assets/mine/acc/a5.webp', note:'유료 집게 뽑기 성공 시만 (실패·무료·푸쉬·도안 뽑기 제외)' },
    { name:'사파이어 목걸이',  kind:'mine', label:'시작 에너지',    unit:'',   fx:null, scales:[4,7,10,14,18,24],         mat:0, art:'assets/mine/acc/a6.webp' },
    { name:'자수정 팔찌',      kind:'mine', label:'본인 충전 −',    unit:'칸', fx:null, scales:[1,2,2,3,3,4],            mat:1, art:'assets/mine/acc/a7.webp', note:'액티브 재능만 (패시브 재능 제외) · 충전 하한 6칸(치유·수호천사 12칸)' },
    { name:'다이아몬드 반지',  kind:'mine', label:'일반 원석 추가', unit:'%',  fx:null, scales:[5,8,12,16,20,25],         mat:2, art:'assets/mine/acc/a8.webp', note:'일반 원석 +1개 (상자·알·유물·무지개 제외)' },
    { name:'월장석 펜던트',    kind:'mine', label:'일반 버섯 회복', unit:'',   fx:null, scales:[2,3,4,5,6,8],            mat:0, art:'assets/mine/acc/a9.webp', note:'일반 버섯 전용 (황금 버섯 제외)' },
    { name:'가넷 귀걸이',      kind:'mine', label:'광산 경험치',    unit:'%',  fx:null, scales:[2,4,6,8,10,12],         mat:1, art:'assets/mine/acc/a10.webp', emoji:'🍷' },
    { name:'토파즈 브로치',    kind:'mine', label:'광산 점수',      unit:'%',  fx:null, scales:[2,4,6,8,10,12],         mat:2, art:'assets/mine/acc/a11.webp', emoji:'💠' }
  ];
  var RELIC = 'assets/mine/acc/relic.webp';

  /* ---------- 제작·강화 재료 [몽글솜, 실타래, 자투리 원단, 일반 원석, 무지개 원석, 코인] ---------- */
  var MAT_NAMES = ['몽글솜','실타래','자투리 원단','일반 원석','무지개 원석','코인'];
  /* ---------- 광산 재료 판매 단가 (상점 판매 탭) ----------
     광산에서 캔 일반 원석·무지개 원석만 코인으로 판다.
     · 유물(relic)은 각성 전용 핵심 재화라 팔지 않는다(별빛 단추·별빛 보석·도안 조각과 같은 취급).
     · 일반 원석 4코인 — 한 판에 5~12개 남짓(보석 칸 1개 = 에너지 3, 시작 30)이라 1판 ≈ 20~50코인.
       식당 알바 한 판(감자 45초·샌드위치 60초, 40~60코인)보다 조금 적게 잡아 광산이 코인 벌이의
       주 수단이 되지 않게 했다. 정원 기본 재료(몽글솜 5)보다도 살짝 낮은 단가다.
     · 무지개 원석 30코인 — 제작·각성 레시피가 원석 1개를 7~20개 값으로 쓴다
       (첫 제작 2개 ↔ 30~50원석, 4강 3개 ↔ 60원석, 각성 3개 ↔ 40원석).
       레시피 가치보다 낮게 잡아 장신구·각성에 쓸 재료를 팔아 손해 보지 않게 했다. */
  var MINE_SELL_ORDER = ['ore', 'rainbow'];
  var MINE_SELL_PRICES = { ore: 4, rainbow: 30 };
  var MINE_SELL_MATS = {
    ore: { key:'ore', name:'일반 원석', icon:'💎', img:'assets/mine/tiles/t03.webp', price:4 },
    rainbow: { key:'rainbow', name:'무지개 원석', icon:'🌈', img:'assets/mine/tiles/t09.webp', price:30 },
  };
  /* [솜·실·원단 중 한 가지, 일반 원석, 무지개 원석, 코인] — 1~5강 */
  var RECIPES = [[25,12,0,40],[50,25,1,90],[100,50,2,180],[190,95,5,350],[340,170,9,650]];
  /* UP_RATE[현재 단계] = 다음 단계 강화 성공 확률 % · 실패하면 재료·코인만 쓰고 단계는 그대로 */
  var UP_RATE = [100, 85, 70, 50, 35];
  function upgradeRate(lv){ return UP_RATE[lv] || 0; }
  function cost(t, lv){
    var def = ACC[t];
    var m, o, r, c;
    if(lv < 0){
      /* 첫 제작(항상 성공) — 진주·오팔·분홍수정·다이아몬드·월장석·가넷·토파즈는 조금 더 든다 */
      var heavy = t === 3 || t === 4 || t === 5 || t === 8 || t === 9 || t === 10 || t === 11;
      m = heavy ? 60 : 45; o = heavy ? 35 : 25; r = heavy ? 2 : 1; c = heavy ? 80 : 50;
    } else {
      var rec = RECIPES[lv];
      m = rec[0]; o = rec[1]; r = rec[2]; c = rec[3];
    }
    var v = [0, 0, 0, o, r, c];
    v[def.mat] = m;
    return v;
  }

  /* =========================================================
     ✨ 인형 각성 — 0~3각(해금) · 표는 5각까지 열어 둔다
     · 성공 확률: 0→1각 100% · 1→2각 90% · 2→3각 75% · 3→4각 55% · 4→5각 40%
     · 실패해도 재료(중복 인형·원석·무지개·유적)는 소모된다.
     · 중복 인형은 도감·보유에 최소 1마리를 남기고 쓴다.
     · 패시브 확률형 재능은 어느 단계에서도 100%가 되지 않는다(3각 65~75%, 5각 상한 88%).
     ========================================================= */
  var AW_ACTIVE_MAX = 3;      /* 지금 해금된 최대 각성 */
  var AW_HARD_MAX = 5;        /* 표·설계상 상한(추후 4·5각) */
  /* RATE[현재단계] = 다음 단계 성공 확률 % */
  var AW_RATE = [100, 90, 75, 55, 40];
  /* COST[현재단계] = { dup: 중복 인형, ore: 일반 원석, rainbow: 무지개 원석, relic: 유물 } */
  var AW_COST = [
    { dup:3,  ore:40,  rainbow:3,  relic:0 },
    { dup:5,  ore:100, rainbow:8,  relic:1 },
    { dup:10, ore:220, rainbow:18, relic:4 },
    { dup:15, ore:360, rainbow:30, relic:7 },
    { dup:20, ore:520, rainbow:45, relic:10 }
  ];
  /* 인형 하나가 받는 공통 보너스 */
  /*  2각부터 재능 충전 2칸 단축 · 3각부터 반짝 테두리(표시용) */
  var AW_CHARGE_CUT = [0, 0, 2, 2, 3, 3];
  /* 재능별 수치 — [0각, 1각, 2각, 3각, 4각, 5각]
     여기에 인형 성급 보정(STAR_BONUS)이 stars(1~4)에 따라 더해진다. */
  var AW_PARAM = {
    /* 파괴의 화신 — 2027-01-02 0~5각 폭파 범위 개편.
       기본: 십자 +(5칸) → 3×3 → 5×3 → 5×5 → 7×5 → 7×7
       대성공(great): 3×3 → 5×3 → 5×5 → 7×5 → 7×7 → 7×8
       · shape 'cross' = 중심 + 상하좌우 1칸(5칸) · 'rect' = w(가로)×h(세로)
       · w 7은 보드 가로 전체(0~6열) · h 8(7×8)은 중심 줄에서 위 3줄·아래 4줄(깊은 층 쪽으로 한 줄 더)
       · 각성 단계마다 폭파 모양이 커지므로 각성 gem 보정은 없음(성급 보정 STAR_BONUS[0].gem 은 유지) */
    0:  { shape:['cross', 'rect', 'rect', 'rect', 'rect', 'rect'],
          w:[1, 3, 5, 5, 7, 7], h:[1, 3, 3, 5, 5, 7],
          greatShape:['rect', 'rect', 'rect', 'rect', 'rect', 'rect'],
          greatW:[3, 5, 5, 7, 7, 7], greatH:[3, 3, 5, 5, 7, 8],
          gem:[0, 0, 0, 0, 0, 0] },
    1:  { heal:[4, 6, 7, 9, 11, 13] },                                      /* 치유의 천사 */
    2:  { extra:[0.15, 0.25, 0.32, 0.40, 0.48, 0.55] },                     /* 행운의 손 — 원석 +1개 확률 */
    3:  { revive:[6, 10, 12, 14, 16, 18] },                                 /* 기적의 주인공 */
    4:  { jump:[3, 4, 4, 5, 6, 7] },                                        /* 신출귀몰 */
    5:  { back:[2, 3, 3, 4, 5, 6] },                                        /* 시간 여행자 */
    6:  { brave:[0.18, 0.25, 0.30, 0.35, 0.40, 0.45] },                     /* 불굴의 용사 */
    7:  { shield:[2, 3, 3, 4, 5, 6] },                                      /* 수호천사 */
    8:  { layers:[4, 5, 5, 6, 7, 8], cut:[1, 1, 2, 2, 3, 3] },              /* 천재 전략가 */
    9:  { chest:[0.08, 0.24, 0.30, 0.35, 0.40, 0.44] },                     /* 보물 사냥꾼 */
    10: { convert:[2, 4, 5, 6, 7, 8] },                                     /* 연금술사 */
    11: { rainbow:[0.14, 0.23, 0.27, 0.30, 0.35, 0.40] }                    /* 별을 읽는 자 */
  };
  /* ---------- 1·2·3·4성(시크릿) 등급별 재능 보정 (2026-12-21) ----------
     인형 성급(stars)에 따라 광산 재능 수치를 차등한다. 1성은 기본(+0)이고
     2성 → 3성 → 4성(시크릿) 순으로 보너스가 커진다. stars 생략(또는 범위 밖) 시 1성 기준이라
     기존 호출(talentParams(k, lvl) 등)과 그대로 호환된다.
     · 정수형 키(gem·heal·revive·jump·back·shield·layers·convert)는 AW_PARAM 값에 그대로 더한다.
     · 확률형 키(extra·brave·chest·rainbow)는 0~1 값에 더하고, 최종값은 PASSIVE_CAP(0.88)을 넘지 않는다.
     · chargeCut 은 4성 천재 전략가(8)만 얻는 재능 충전 1칸 단축 보너스다. */
  var STAR_MAX = 4;
  var PASSIVE_CAP = 0.88;
  var STAR_PCT = { extra:1, brave:1, chest:1, rainbow:1 };
  var STAR_BONUS = {
    0:  { gem:[0, 0, 1, 2] },                        /* 파괴의 화신 — 3성 +1 · 4성 +2 */
    1:  { heal:[0, 1, 2, 3] },                       /* 치유의 천사 */
    2:  { extra:[0, 0.03, 0.06, 0.10] },             /* 행운의 손 — +1개 확률 */
    3:  { revive:[0, 1, 2, 4] },                     /* 기적의 주인공 */
    4:  { jump:[0, 0, 1, 2] },                       /* 신출귀몰 — 3성 +1칸 · 4성 +2칸 */
    5:  { back:[0, 0, 1, 2] },                       /* 시간 여행자 */
    6:  { brave:[0, 0.03, 0.06, 0.10] },             /* 불굴의 용사 */
    7:  { shield:[0, 0, 1, 2] },                     /* 수호천사 */
    8:  { layers:[0, 0, 1, 2], chargeCut:[0, 0, 0, 1] },  /* 천재 전략가 — 4성 +2층 · 충전 −1 */
    9:  { chest:[0, 0.03, 0.06, 0.10] },             /* 보물 사냥꾼 */
    10: { convert:[0, 0, 1, 2] },                    /* 연금술사 */
    11: { rainbow:[0, 0.03, 0.06, 0.10] }            /* 별을 읽는 자 */
  };
  function starLevel(v){
    var n = Math.floor(Number(v));
    if(!Number.isFinite(n) || n < 1) return 1;
    return Math.min(STAR_MAX, n);
  }
  /* 재능별 연출 색·파티클 — 풀스크린 컷인(css/mine.css)이 읽는다.
     g = 위→아래 그라데이션 3색, spark = 파티클 종류(fire·leaf·coin·heart·speed·clock·ember·shield·grid·shard·gem·star)
     frame = 컷인 전체를 감싸는 고퀄 이펙트 프레임(assets/mine/cutin/*.webp, 가운데가 투명한 액자 그림).
       불꽃=화력 계열(0 파괴의 화신 · 6 불굴의 용사 · 9 보물 사냥꾼), 은하=이동·별 계열(4 · 5 · 8 · 11),
       보석=행운·연금(2 · 10), 꽃·빛=치유·수호·기적(1 · 3 · 7) */
  var AW_THEME = [
    { key:'blast',    g:['#ff6a3d', '#ff9f43', '#4a0d14'], spark:'fire',   ice:'#ffe3a8', frame:'fx_flame.webp' },
    { key:'heal',     g:['#3dda97', '#a8f5d2', '#073b31'], spark:'leaf',   ice:'#e8fff4', frame:'fx_bloom.webp' },
    { key:'luck',     g:['#f7c948', '#ffeaa0', '#4a3105'], spark:'coin',   ice:'#fff7d6', frame:'fx_gem.webp' },
    { key:'miracle',  g:['#ff77a9', '#ffd9e7', '#430f26'], spark:'heart',  ice:'#ffe9f2', frame:'fx_bloom.webp' },
    { key:'blink',    g:['#33d6e6', '#c2f8ff', '#042c38'], spark:'speed',  ice:'#e6fdff', frame:'fx_galaxy.webp' },
    { key:'time',     g:['#8f7cf5', '#ded6ff', '#1a0f40'], spark:'clock',  ice:'#efe9ff', frame:'fx_galaxy.webp' },
    { key:'brave',    g:['#f0913a', '#ffd9a8', '#401c05'], spark:'ember',  ice:'#ffeacd', frame:'fx_flame.webp' },
    { key:'guard',    g:['#5aa9f7', '#d6ebff', '#082440'], spark:'shield', ice:'#e8f4ff', frame:'fx_bloom.webp' },
    { key:'tactic',   g:['#6b8bff', '#d3dbff', '#0b1440'], spark:'grid',   ice:'#e9edff', frame:'fx_galaxy.webp' },
    { key:'treasure', g:['#ffb03a', '#ffe9b8', '#3d2304'], spark:'shard',  ice:'#fff3d4', frame:'fx_flame.webp' },
    { key:'alchemy',  g:['#2fc9a6', '#c0f7e8', '#03302a'], spark:'gem',    ice:'#e4fff8', frame:'fx_gem.webp' },
    { key:'star',     g:['#b98cff', '#ece3ff', '#1b0a3d'], spark:'star',   ice:'#f3ecff', frame:'fx_galaxy.webp' }
  ];
  function awLevel(v){
    var n = Math.floor(Number(v));
    if(!Number.isFinite(n) || n < 0) return 0;
    return Math.min(AW_HARD_MAX, n);
  }
  /* 재능 k · 각성 단계 lvl · 인형 성급 stars(1~4, 생략 시 1성)의 실제 수치 */
  function talentParams(k, lvl, stars){
    var L = Math.min(AW_HARD_MAX, awLevel(lvl));
    var S = starLevel(stars);
    var p = AW_PARAM[k] || {};
    var b = STAR_BONUS[k] || {};
    var out = {};
    for(var key in p){
      if(!Object.prototype.hasOwnProperty.call(p, key)) continue;
      var v = Array.isArray(p[key]) ? p[key][L] : p[key];
      if(typeof v === 'number' && isFinite(v) && b[key]){
        v += b[key][S - 1] || 0;
        if(STAR_PCT[key]) v = Math.min(PASSIVE_CAP, v);
      }
      out[key] = v;
    }
    out.lvl = L;
    out.stars = S;
    out.chargeCut = AW_CHARGE_CUT[L] + ((b.chargeCut && b.chargeCut[S - 1]) || 0);
    return out;
  }
  /* 파괴의 화신 폭파 모양 문구 — 기본/대성공 모양을 한·영 모두 정확히 표기한다 */
  function blastLabel(v, great, en){
    var shape = great ? v.greatShape : v.shape;
    if(shape === 'cross') return en ? 'Cross (5)' : '십자 + (5칸)';
    return (great ? v.greatW : v.w) + '×' + (great ? v.greatH : v.h);
  }
  /* 영어 모드용 수치 문구 — 화면 문구가 조합형이라 사전 패턴으로는 못 바꾼다 */
  function statTextEn(k, lvl, stars){
    var v = talentParams(k, lvl, stars);
    switch(k){
      case 0:  return blastLabel(v, false, true) + ' free dig' + (v.gem ? ' · ore +' + v.gem : '');
      case 1:  return 'Energy +' + v.heal;
      case 2:  return '+1 ore ' + Math.round((v.extra || 0) * 100) + '%';
      case 3:  return 'Revive at ' + v.revive + ' energy';
      case 4:  return 'Up to ' + v.jump + ' tiles';
      case 5:  return 'Back ' + v.back + ' floors';
      case 6:  return 'Cost −1 at ' + Math.round(v.brave * 100) + '%';
      case 7:  return v.shield + ' free digs';
      case 8:  return v.layers + ' floors −' + v.cut;
      case 9:  return 'Chest ' + Math.round(v.chest * 100) + '%';
      case 10: return 'Convert ' + v.convert + ' tiles';
      case 11: return 'Rainbow ' + Math.round(v.rainbow * 100) + '%';
    }
    return '';
  }
  function isEn(){
    try{ return !!(root.I18n && root.I18n.getLang && root.I18n.getLang() === 'en'); }catch(e){ return false; }
  }
  /* 재능 k · 단계 lvl · 성급 stars 의 한 줄 수치 문구 — 배지·미리보기용 (영어 모드면 영어) */
  function statText(k, lvl, stars){
    if(isEn()) return statTextEn(k, lvl, stars);
    var v = talentParams(k, lvl, stars);
    switch(k){
      case 0:  return blastLabel(v, false, false) + ' 무료 채굴' + (v.gem ? ' · 원석 +' + v.gem : '');
      case 1:  return '에너지 +' + v.heal;
      case 2:  return '+1개 ' + Math.round((v.extra || 0) * 100) + '%';
      case 3:  return '부활 시 에너지 ' + v.revive;
      case 4:  return '최대 ' + v.jump + '칸 이동';
      case 5:  return v.back + '층까지 복귀';
      case 6:  return '에너지 ' + Math.round(v.brave * 100) + '% 이하 −1';
      case 7:  return '무료 채굴 ' + v.shield + '회';
      case 8:  return v.layers + '층 −' + v.cut + ' · 아래 ' + v.layers + '칸';
      case 9:  return '상자 전환 ' + Math.round(v.chest * 100) + '%';
      case 10: return '원석 ' + v.convert + '칸 변환';
      case 11: return '무지개 ' + Math.round(v.rainbow * 100) + '%';
    }
    return '';
  }
  /* 타이밍 판정(성공·대성공)으로 더 붙는 효과 — 컷인 효과 표시와 보드 한 줄에 쓴다.
     수치는 mine.js 가 실제로 적용하는 식과 같아야 하므로 여기 한 곳에서 맞춘다.
     돌려주는 값: { grade, badge, main, add, tag, delta } · 일반 판정이면 null
       badge = 컷인에 붙는 배지(성공 보너스 / 대성공 보너스)
       main  = 판정 뒤 실제 효과 · add = 기본 대비 더 붙은 부분(강조) · tag·delta = 보드 한 줄용 */
  function gradeFx(k, lvl, grade, stars){
    if(grade !== 'good' && grade !== 'great') return null;
    var v = talentParams(k, lvl, stars);
    var en = isEn();
    var good = grade === 'good';
    var o = {
      grade: grade,
      badge: en ? (good ? 'Success bonus' : 'Perfect bonus') : (good ? '성공 보너스' : '대성공 보너스'),
      tag: en ? (good ? 'Success' : 'Perfect') : (good ? '성공' : '대성공')
    };
    var heal, digs, cnv;
    switch(k){
      case 0:
        o.main = blastLabel(v, !good, en) + (en ? (good ? ' free dig' : ' big blast') : (good ? ' 무료 채굴' : ' 대폭파')) +
                 (v.gem ? (en ? ' · ore +' + v.gem : ' · 원석 +' + v.gem) : '');
        if(good){
          o.add = en ? 'Energy +2' : '에너지 +2';
          o.delta = en ? 'Energy +2' : '⚡ +2';
        } else {
          o.add = en ? 'wider range' : '범위 확장';
          o.delta = blastLabel(v, true, en) + (en ? ' blast' : ' 폭파');
        }
        break;
      case 1:                                   /* 치유의 천사 — 성공 +2 · 대성공 ×1.5+2(최대 14)+보호막 1 */
        heal = v.heal || 6;
        heal = good ? heal + 2 : Math.min(14, Math.round(heal * 1.5) + 2);
        o.main = (en ? 'Energy +' : '에너지 +') + heal;
        o.add = good ? (en ? '+2' : '+2') : (en ? '×1.5 · Shield +1' : '×1.5 · 🛡️ +1');
        o.delta = good ? '+2' : (en ? 'Shield +1' : '🛡️ +1');
        break;
      case 4:                                   /* 신출귀몰 — 성공 +2 · 대성공 이동 비용 0 */
        o.main = en ? 'Up to ' + (v.jump || 5) + ' tiles' : '최대 ' + (v.jump || 5) + '칸 이동';
        o.add = good ? (en ? 'Energy +2' : '에너지 +2') : (en ? 'Move cost 0' : '이동 비용 0');
        o.delta = good ? (en ? 'Energy +2' : '⚡ +2') : (en ? 'Cost 0' : '이동비 0');
        break;
      case 5:                                   /* 시간 여행자 — 성공 +2 · 대성공 +4 */
        o.main = en ? 'Back ' + (v.back || 3) + ' floors' : (v.back || 3) + '층까지 복귀';
        o.add = good ? (en ? 'Energy +2' : '에너지 +2') : (en ? 'Energy +4' : '에너지 +4');
        o.delta = good ? '⚡ +2' : '⚡ +4';
        break;
      case 7:                                   /* 수호천사 — 성공 +1회 · 대성공 +2회 */
        digs = (v.shield || 3) + (good ? 1 : 2);
        o.main = en ? digs + ' free digs' : '무료 채굴 ' + digs + '회';
        o.add = good ? '+1' : '+2';
        o.delta = good ? (en ? '+1 dig' : '+1회') : (en ? '+2 digs' : '+2회');
        break;
      case 8:                                   /* 천재 전략가 — 성공 +2 · 대성공 열 첫 보석 무료 */
        o.main = en ? (v.layers || 5) + ' floors −' + (v.cut || 2)
                    : (v.layers || 5) + '층 비용 −' + (v.cut || 2);
        o.add = good ? (en ? 'Energy +2' : '에너지 +2') : (en ? 'First ore free' : '첫 원석 무료');
        o.delta = good ? (en ? 'Energy +2' : '⚡ +2') : (en ? 'First ore free' : '첫 원석 무료');
        break;
      case 10:                                  /* 연금술사 — 성공 +1칸 · 대성공 +2칸·무지개 승격 */
        cnv = (v.convert || 4) + (good ? 1 : 2);
        o.main = en ? 'Convert ' + cnv + ' tiles' : '원석 ' + cnv + '칸 변환';
        o.add = good ? (en ? '+1 tile' : '+1칸') : (en ? 'Rainbow upgrade' : '🌈 무지개 승격');
        o.delta = good ? (en ? '+1 tile' : '+1칸') : (en ? 'Rainbow' : '🌈 승격');
        break;
      default:
        return null;                            /* 패시브 재능은 판정이 없다 */
    }
    return o;
  }

  /* 각성 비용·확률 */
  function awakenCost(lvl){
    var c = AW_COST[Math.max(0, Math.min(AW_COST.length - 1, awLevel(lvl)))];
    return { dup:c.dup, ore:c.ore, rainbow:c.rainbow, relic:c.relic };
  }
  function awakenRate(lvl){
    var L = awLevel(lvl);
    return L >= AW_RATE.length ? 0 : AW_RATE[L];
  }

  /* ---------- 인형 196종 → 재능 ---------- */
  var TALENT_OF = {
    abyssinian:9, acorn_squirrel:7, alpaca_baby:4, ancient_crystal_dragon:7, apprentice_wizard_cat:9, apron_dog:3,
    aqua_beluga_prince:5, aqua_clownfish:9, aqua_jellyfish:2, aqua_manta_ray:9, aqua_octopus:4, aqua_otter:6,
    aqua_pearl:11, aqua_pufferfish:3, aqua_seahorse:5, aqua_shark:6, aqua_starfish:9, aqua_turtle:3,
    aqua_whale_shark:9, aurora_fox:11, aurora_reindeer:9, baby_mandragora:6, baby_seal:0, bath_bathtub:2, bath_bubbles:9,
    bath_capybara:1, bath_chick:11, bath_duck:10, bath_eggs:7, bath_little_princess:5, bath_loofah:1,
    bath_scrub_towel:1, bath_secret_prince:11, bath_shampoo:1, bath_snail:5, bath_soap:9, bichon:5,
    billboard_robot:11, blanket_hamster:3, blueberry_macaron_cat:6, broomstick_hamster:9, cactus_bear:6, cake_bear:6,
    calico_orig:4, capybara_yuzu:2, cauldron_octopus:10, cheesetabby:3, cherry_deer:11, choco_cake_bear:1,
    choco_cornet_hedgehog:5, choux_fish:10, claw_raccoon_boss:7, cloud_sheep:11, clover_rabbit:9, coin_fairy:3,
    cotton_candy_sheep:1, creamsoda_seal:2, crescent_cat:11, crescent_fox:11, crystal_ball_rabbit:8, custard_pudding_duck:0,
    dew_axolotl:2, dew_snail:1, donut_panda:10, dream_butterfly_cat:11, dream_cloud_sheep:11, dream_eater_tapir:2, dreamcatcher_owl:4, dwarf_djungarian:4,
    drizzle_tadpole:4, dwarf_pudding:1, eggroll_puppy:7, fennec:9, flame_baby_dragon:6, fluffy_fox:2, fluffy_squirrel:3,
    food_avocado:2, food_banana:8, food_bubbletea_bear:10, food_cherry_twins:4, food_croissant_fox:2, food_egg_sushi_chick:5,
    food_fried_egg:4, food_grapes:2, food_honey_bear:10, food_hotteok_squirrel:10, food_milk_cat:6, food_pancake_cat:0,
    food_pretzel:2, food_royal_tea_rabbit:0, food_star_churros:8, food_tangerine_duck:4, frost_crane:5, gale_wolf_pup:3, golden_black_dominant:7, golden_potato_fairy:8,
    golden_sepia_banded:10, guardian_phoenix:7, honeybee_corgi:5, kimbap_chick:5, king_potato:0,
    lmd_beetle:0, lmd_coatrack:3, lmd_earmuffs:1, lmd_ferret:8, lmd_mirror:11, lmd_mitten:7,
    lmd_moa:5, lmd_mole:6, lmd_purse:9, lmd_scarf:1, lmd_sparrow:2, lmd_top:4,
    lullaby_musicbox_cat:3,
    magic_candle_ghost:8, magic_key_ferret:9, mainecoon:1, maple_koala:8, melon_frog:6, melonpan_turtle:3, milkyway_dream_fairy:10,
    mist_chinchilla:7, mochi_bear:1, moon_rabbit:8, moss_frog:8, moss_golem:0, mushroom_hedgehog:5, otter_baby:10, paint_blob:8,
    paint_brush:3, paint_cat:8, paint_crayon:4, paint_creator:0, paint_dragon:8, paint_eraser:5,
    paint_ink_ghost:2, paint_origami:5, paint_portrait:0, paint_red_tube:6, paint_scribble:4, paint_turtle:7,
    pajama_otter:3, peach_tart_fox:2, pearl_shell_bunny:10, pillow_rabbit:3, pinecone_owl:7, potion_slime:4, quokka:1,
    ragdoll:1, rainbow_alpaca:8, rainbow_jelly:8, redbean_fish:10, redpanda:3, ribbon_cat:0,
    roborovski:7, rose_witch_bear:0, siamese:0, sleeping_baby_dragon:3, sleepy_penguin:3, snow_bunny:5,
    spellbook_owl:7, star_candy_bear:8, star_ghost:1, stardust_bat:11, starlight_unicorn:0, strawberry_cat:6, strawberry_crepe_otter:9,
    strawberry_mochi_rabbit:1, strawberry_parfait_princess:2, striped_squirrel:4, sun_lion:7, sunset_haetae:6, tabby_bell_cat:7, takoyaki_octo:4,
    thunder_dragon:5, tteokbokki:10, tulip_duck:1, tuxedo:10, wish_guardian_angel:9, wish_lucky_cat:2,
    wish_moon_goldfish:11, wish_rainbow_fairy:6, wish_star_bunny:2, wish_star_queen:0, xmas_angel:11, xmas_ballerina:0,
    xmas_cocoa_otter:6, xmas_fairy:1, xmas_gift_hamster:8, xmas_gingerbread:10, xmas_nutcracker:6, xmas_penguin:4,
    xmas_rudolph:11, xmas_santa_bear:7, xmas_snow_bunny:0, xmas_tree_cat:0,
  };
  function talentOf(id){
    var k = TALENT_OF[id];
    if(typeof k === 'number') return k;
    /* 표에 없는 새 인형은 id 글자로 고정 배정 — 저장할 때마다 바뀌지 않게 */
    var h = 0, s = String(id || '');
    for(var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003;
    return h % 12;
  }

  root.MineData = {
    TALENTS: TALENTS, TILES: TILES, TILE_FX: TILE_FX, REGIONS: REGIONS, GIMMICK: GIMMICK,
    BOOSTS: BOOSTS, ACC: ACC, RELIC: RELIC, ORE_CURVE: ORE_CURVE, ORE_EXTRA: ORE_EXTRA,
    MAT_NAMES: MAT_NAMES, RECIPES: RECIPES, cost: cost, UP_RATE: UP_RATE, upgradeRate: upgradeRate,
    costOf: function(t, lv){ return cost(t, lv); },
    MINE_SELL: { order: MINE_SELL_ORDER, prices: MINE_SELL_PRICES, mats: MINE_SELL_MATS },
    talentOf: talentOf, TALENT_OF: TALENT_OF,
    /* ✨ 각성 */
    AW: {
      ACTIVE_MAX: AW_ACTIVE_MAX, HARD_MAX: AW_HARD_MAX,
      RATE: AW_RATE, COST: AW_COST, PARAM: AW_PARAM, THEME: AW_THEME,
      CHARGE_CUT: AW_CHARGE_CUT,
      STAR_MAX: STAR_MAX, STAR_BONUS: STAR_BONUS, PASSIVE_CAP: PASSIVE_CAP
    },
    starLevel: starLevel,
    awLevel: awLevel, awakenCost: awakenCost, awakenRate: awakenRate,
    talentParams: talentParams, statText: statText, statTextEn: statTextEn, gradeFx: gradeFx
  };
})(typeof window !== 'undefined' ? window : globalThis);
