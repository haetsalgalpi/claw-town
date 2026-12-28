/* js/mine-stages-data.js — 🗺️ 새싹 광산 스테이지 60판 · 입장권 · 별 판정 순수 모듈 (Phase 1)
   ★ 이 파일은 work/mine-stages-plan/gen_mine_stages_data.py 가 stage_table.json(v2-4tier, 2026-12-25)
     에서 자동 생성했다. 손으로 수치를 고치지 말고 stage_table.json 을 고친 뒤 다시 생성할 것.
   · 60판: 탐험 n1_1…n6_5(30) · 심연 h1_1…h6_5(30) — 화면 번호는 두 탭 모두 1-1…6-5
   · 승인 규칙(모모안 · 시은 님 [#46818]): 심연 3★ 무지개 원석은 지역 보스(isBoss = 각 지역 5판째) 6판에만 1개.
     stage_table.json 원본은 심연 30판 전부에 rainbow 1 을 두었으므로 비보스 24판의 reward.3.rainbow·
     rewardTotal.rainbow 를 0 으로 조정했다(조정 내역은 ADJUSTED_FROM_TABLE).
   · 심연 3★ 무지개 외의 목표·보상·에너지는 stage_table.json 과 100% 동일.
   · P2(시은 님 [#46882]·[#46904]): 탐험 1·2지역 에너지 10~14 · 심연 1·2지역 12~16 재시뮬.
     탐험 1·2지역 3★ 목표는 T0 맨몸 통과율 55~70%(1-1~1-3)·40~55%(1-4~1-5)·35~50%(2-1~2-5) 로 온보딩 완화.
     3~6지역 40판 · 심연 1·2지역은 기존 기준 그대로.
   · P2-fix(검수): 심연 보스 h2_5 3★ 목표 880 → 850 — out_tier_T2_abyss_z1(e16) raw 재계산으로
     T2 고급 3★ 통과율 5% → 16% (인접 심연 보스 13~14% 수준 · 재시뮬 없음 · 다른 59행 무변경).
   · ♻️ 리밸런싱(2026-12-26 · 시은 님 [#47691] 승인 · MineRebal1): 60판 전체 우상향 리밸런싱 — energy·targets 만
     work/mine-rebalance-human/stages_60.json 표대로 교체(탐험 1-1 E=12 · 35/65/100 … 심연 6-5 E=30 · 350/515/680 ·
     h2_5 E=20 · 180/300/420). 보상·xpBonus·next·isBoss·심연 보스 6판 무지개 규칙은 그대로이고,
     stage_table.json(rebalance_20261226)·SQL 시드(mine_stages_p3_migration.sql)·운영 DB mine_stage_defs 60행도 같은 값이다.
   · 🌱 2026-12-27(시은 님 확정 · Region1Ease): 탐험 1지역 에너지만 12·13·14·15·16 → 16·16·17·17·18. 목표 점수·보상은 그대로.
     심연 1지역(14~18)은 바꾸지 않아 1-1~1-3 은 탐험 에너지가 더 많다.
   · 수정 시 scripts/test-mine-stages.cjs 를 반드시 실행할 것. */
(function(root){
  'use strict';

  var TABLE_VERSION = 'v2-4tier';
  var MODES = ['normal', 'abyss', 'endless'];   /* 3탭: 탐험 | 심연 | 무한 */
  var STAGE_MODES = ['normal', 'abyss'];
  var MODE_LABELS = {
    normal:  { ko: '탐험', en: 'Explore' },
    abyss:   { ko: '심연', en: 'Abyss' },
    endless: { ko: '무한', en: 'Endless' }
  };

  /* ---------- 설계 상수 (DESIGN_MINE_STAGES_V1 V2 · 시은 님 [#46818] 승인) ---------- */
  var CONFIG = {
    DAILY_REFILL_TARGET: 5,       /* 입장권 단일 풀 — KST 00:00 에 count < 5 이면 5로만 채운다 (5 이상이면 그대로 · 상한 없음) — 시은 님 [#47285] */
    DAILY_FREE_TICKETS: 5,        /* 옛 이름 별칭 = DAILY_REFILL_TARGET (기존 코드 호환) */
    BONUS_TICKET_CAP: null,       /* 상한 없음 — 우편·광고로 받은 입장권을 그대로 쌓는다 (옛 99 상한 제거) */
    /* 다음 판을 열 때 앞 판에서 필요한 별. 서버 규칙과 같은 때에만 켠다.
       꺼져 있으면 지금처럼 앞 판 1★. 뒤 지역은 1★ 자체가 어려워 1 로 둔다 */
    STAR_GATE: false,
    STAR_NEED: { normal: [1, 2, 2, 1, 1, 1], abyss: [1, 1, 1, 1, 1, 1] },   /* 앞 판이 속한 지역(1~6) 기준 */
    HARD_DEPTH_CAP: null,         /* 한 판 종료 조건: 50m 제한 없음 (에너지<6·막힘 or 수동 정산) */
    DAILY_AD_TOTAL_CAP: null,     /* 하루 총 상한 없음 — 슬롯별 한도(AD_SLOTS)만 적용 (시은 님 [#47409] "광고 걍 슬롯별 상한만") */
    MINE_TICKETS_ENFORCED: true,  /* P3 라이브(2026-12-26): 입장권 소모 ON — 서버 mine_ticket_config.tickets_enforced=true 와 같은 시점 전환.
                                     로그인 유저는 서버(start_mine_stage_run/start_mine_run)가, 게스트는 이 기기가 1장 차감한다. */
    /* 상점 광고 보상 라인업 + 광산 인게임 부활 (KST 00:00 · period day / week)
       · ticket    : 광산 입장권 +1장 × 하루 3회 (상점 라인업 · 단일 입장권 풀 count 에 상한 없이 적립) — 확정 [#46722]
       · rainbow   : 무지개 원석 +1 × 1회/일 (초안 — id=186 전 재화 광고 선오픈)
       · starlight : 별빛 보석 +1 × 1회/일 (초안 1~2 중 기본 1 · 확정 대기)
       · awaken    : 각성 티켓 1장 × 1회/주 (초안 · 확정 대기)
       · revive    : 광산 부활 ⚡+20 × 하루 5회 (한 판 1회 · 광산 인게임 광고는 부활만) — 확정 [#46733]
       · coin/item : 상점 무료 선물 (PR #7 구조 유지 · coin 250 ×5 · item ×5) */
    AD_SLOTS: {
      coin:      { amount: 250, limit: 5, period: 'day' },
      item:      { amount: 1,   limit: 5, period: 'day' },
      ticket:    { amount: 1,   limit: 3, period: 'day' },
      revive:    { amount: 20,  limit: 5, period: 'day' },
      rainbow:   { amount: 1,   limit: 1, period: 'day' },
      starlight: { amount: 1,   limit: 1, period: 'day' },
      awaken:    { amount: 1,   limit: 1, period: 'week' },
      dia:       { amount: 0,   limit: 5, period: 'day' }   /* 개수는 서버가 8~20 사이로 뽑는다 */
    }
  };

  /* ---------- 심연 기믹 확률표 (§4.5) — 탐험은 js/mine-data.js GIMMICK 그대로 ---------- */
  /* 같은 지역에서 심연은 기믹 확률이 약 ×1.5 로 강해지고, 새싹 광산(zone 0)에도 바위 3%·거미줄 10%가 생긴다. */
  var ABYSS_GIMMICK = {
    rockByZone: [0.03, 0.05, 0.085, 0.085, 0.10, 0.11],
    webByZone:  [0.10, 0.18, 0,     0,     0,    0.21],
    lavaByZone: [0,    0,    0,     0,     0.15, 0.20],
    keyChestZones: [2, 3, 5]   /* 열쇠·잠긴 보물상자 2쌍 유지 */
  };

  /* ---------- stage_table.json 대비 조정 내역 ---------- */
  var ADJUSTED_FROM_TABLE = {
    rule: 'abyss-3star-rainbow-boss-only',
    changedRows: 24,
    changedStageIds: ["h1_1","h1_2","h1_3","h1_4","h2_1","h2_2","h2_3","h2_4","h3_1","h3_2","h3_3","h3_4","h4_1","h4_2","h4_3","h4_4","h5_1","h5_2","h5_3","h5_4","h6_1","h6_2","h6_3","h6_4"],
    bossRainbowStageIds: ["h1_5","h2_5","h3_5","h4_5","h5_5","h6_5"],
    note: 'stage_table.json(v2-4tier)의 심연 30판 3★ rainbow 1 → 지역 보스(isBoss, 각 지역 5판째) 6판만 유지, 비보스 24판은 reward.3.rainbow 와 rewardTotal.rainbow 를 0 으로 조정'
  };

  /* ---------- 60판 정의 (생성 결과) ---------- */
  var STAGES = [
    {"id":"n1_1","mode":"normal","zone":0,"region":"새싹 광산","no":"1-1","s":1,"isBoss":false,"energy":16,"anchor":"T0","targets":[35,65,100],"reward":{"1":{"coins":54,"ore":2,"cloth":1,"relic":0,"rainbow":0},"2":{"coins":36,"ore":1,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":54,"ore":2,"cloth":1,"relic":0,"rainbow":0}},"rewardTotal":{"coins":144,"ore":5,"cloth":2,"relic":0,"rainbow":0},"xpBonus":[6,10,15],"next":"n1_2"},
    {"id":"n1_2","mode":"normal","zone":0,"region":"새싹 광산","no":"1-2","s":2,"isBoss":false,"energy":16,"anchor":"T0","targets":[45,85,130],"reward":{"1":{"coins":60,"ore":2,"cloth":1,"relic":0,"rainbow":0},"2":{"coins":40,"ore":1,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":60,"ore":2,"cloth":1,"relic":0,"rainbow":0}},"rewardTotal":{"coins":160,"ore":5,"cloth":2,"relic":0,"rainbow":0},"xpBonus":[6,10,15],"next":"n1_3"},
    {"id":"n1_3","mode":"normal","zone":0,"region":"새싹 광산","no":"1-3","s":3,"isBoss":false,"energy":17,"anchor":"T0","targets":[55,105,160],"reward":{"1":{"coins":66,"ore":2,"cloth":1,"relic":0,"rainbow":0},"2":{"coins":44,"ore":1,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":66,"ore":2,"cloth":1,"relic":0,"rainbow":0}},"rewardTotal":{"coins":176,"ore":5,"cloth":2,"relic":0,"rainbow":0},"xpBonus":[6,10,15],"next":"n1_4"},
    {"id":"n1_4","mode":"normal","zone":0,"region":"새싹 광산","no":"1-4","s":4,"isBoss":false,"energy":17,"anchor":"T0","targets":[65,125,190],"reward":{"1":{"coins":72,"ore":2,"cloth":1,"relic":0,"rainbow":0},"2":{"coins":48,"ore":1,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":72,"ore":2,"cloth":1,"relic":0,"rainbow":0}},"rewardTotal":{"coins":192,"ore":5,"cloth":2,"relic":0,"rainbow":0},"xpBonus":[6,10,15],"next":"n1_5"},
    {"id":"n1_5","mode":"normal","zone":0,"region":"새싹 광산","no":"1-5","s":5,"isBoss":true,"energy":18,"anchor":"T0","targets":[80,150,220],"reward":{"1":{"coins":78,"ore":3,"cloth":1,"relic":0,"rainbow":0},"2":{"coins":52,"ore":1,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":78,"ore":3,"cloth":1,"relic":0,"rainbow":0}},"rewardTotal":{"coins":208,"ore":7,"cloth":2,"relic":0,"rainbow":0},"xpBonus":[6,10,15],"next":"n2_1"},
    {"id":"n2_1","mode":"normal","zone":1,"region":"반딧불 동굴","no":"2-1","s":1,"isBoss":false,"energy":14,"anchor":"T0","targets":[50,100,150],"reward":{"1":{"coins":108,"ore":4,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":72,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":108,"ore":4,"cloth":2,"relic":0,"rainbow":0}},"rewardTotal":{"coins":288,"ore":10,"cloth":4,"relic":0,"rainbow":0},"xpBonus":[6,10,15],"next":"n2_2"},
    {"id":"n2_2","mode":"normal","zone":1,"region":"반딧불 동굴","no":"2-2","s":2,"isBoss":false,"energy":15,"anchor":"T0","targets":[60,120,175],"reward":{"1":{"coins":120,"ore":4,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":80,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":120,"ore":4,"cloth":2,"relic":0,"rainbow":0}},"rewardTotal":{"coins":320,"ore":10,"cloth":4,"relic":0,"rainbow":0},"xpBonus":[6,10,15],"next":"n2_3"},
    {"id":"n2_3","mode":"normal","zone":1,"region":"반딧불 동굴","no":"2-3","s":3,"isBoss":false,"energy":16,"anchor":"T0","targets":[70,135,205],"reward":{"1":{"coins":132,"ore":4,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":88,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":132,"ore":4,"cloth":2,"relic":0,"rainbow":0}},"rewardTotal":{"coins":352,"ore":10,"cloth":4,"relic":0,"rainbow":0},"xpBonus":[6,10,15],"next":"n2_4"},
    {"id":"n2_4","mode":"normal","zone":1,"region":"반딧불 동굴","no":"2-4","s":4,"isBoss":false,"energy":17,"anchor":"T0","targets":[80,155,230],"reward":{"1":{"coins":144,"ore":5,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":96,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":144,"ore":5,"cloth":2,"relic":0,"rainbow":0}},"rewardTotal":{"coins":384,"ore":12,"cloth":4,"relic":0,"rainbow":0},"xpBonus":[6,10,15],"next":"n2_5"},
    {"id":"n2_5","mode":"normal","zone":1,"region":"반딧불 동굴","no":"2-5","s":5,"isBoss":true,"energy":18,"anchor":"T0","targets":[95,175,260],"reward":{"1":{"coins":156,"ore":5,"cloth":3,"relic":0,"rainbow":0},"2":{"coins":104,"ore":3,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":156,"ore":5,"cloth":3,"relic":0,"rainbow":0}},"rewardTotal":{"coins":416,"ore":13,"cloth":6,"relic":0,"rainbow":0},"xpBonus":[6,10,15],"next":"n3_1"},
    {"id":"n3_1","mode":"normal","zone":2,"region":"수정 광산","no":"3-1","s":1,"isBoss":false,"energy":16,"anchor":"T1","targets":[70,135,200],"reward":{"1":{"coins":162,"ore":5,"cloth":3,"relic":0,"rainbow":0},"2":{"coins":108,"ore":3,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":162,"ore":5,"cloth":3,"relic":1,"rainbow":0}},"rewardTotal":{"coins":432,"ore":13,"cloth":6,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n3_2"},
    {"id":"n3_2","mode":"normal","zone":2,"region":"수정 광산","no":"3-2","s":2,"isBoss":false,"energy":17,"anchor":"T1","targets":[80,155,225],"reward":{"1":{"coins":180,"ore":6,"cloth":3,"relic":0,"rainbow":0},"2":{"coins":120,"ore":3,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":180,"ore":6,"cloth":3,"relic":1,"rainbow":0}},"rewardTotal":{"coins":480,"ore":15,"cloth":6,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n3_3"},
    {"id":"n3_3","mode":"normal","zone":2,"region":"수정 광산","no":"3-3","s":3,"isBoss":false,"energy":18,"anchor":"T1","targets":[95,175,255],"reward":{"1":{"coins":198,"ore":7,"cloth":3,"relic":0,"rainbow":0},"2":{"coins":132,"ore":3,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":198,"ore":7,"cloth":3,"relic":1,"rainbow":0}},"rewardTotal":{"coins":528,"ore":17,"cloth":6,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n3_4"},
    {"id":"n3_4","mode":"normal","zone":2,"region":"수정 광산","no":"3-4","s":4,"isBoss":false,"energy":19,"anchor":"T1","targets":[105,195,280],"reward":{"1":{"coins":216,"ore":7,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":144,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":216,"ore":7,"cloth":4,"relic":1,"rainbow":0}},"rewardTotal":{"coins":576,"ore":18,"cloth":8,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n3_5"},
    {"id":"n3_5","mode":"normal","zone":2,"region":"수정 광산","no":"3-5","s":5,"isBoss":true,"energy":20,"anchor":"T1","targets":[120,215,310],"reward":{"1":{"coins":234,"ore":8,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":156,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":234,"ore":8,"cloth":4,"relic":1,"rainbow":0}},"rewardTotal":{"coins":624,"ore":20,"cloth":8,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n4_1"},
    {"id":"n4_1","mode":"normal","zone":3,"region":"잊혀진 유적","no":"4-1","s":1,"isBoss":false,"energy":18,"anchor":"T1","targets":[90,165,240],"reward":{"1":{"coins":216,"ore":7,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":144,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":216,"ore":7,"cloth":4,"relic":1,"rainbow":0}},"rewardTotal":{"coins":576,"ore":18,"cloth":8,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n4_2"},
    {"id":"n4_2","mode":"normal","zone":3,"region":"잊혀진 유적","no":"4-2","s":2,"isBoss":false,"energy":19,"anchor":"T1","targets":[105,185,270],"reward":{"1":{"coins":240,"ore":8,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":160,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":240,"ore":8,"cloth":4,"relic":1,"rainbow":0}},"rewardTotal":{"coins":640,"ore":20,"cloth":8,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n4_3"},
    {"id":"n4_3","mode":"normal","zone":3,"region":"잊혀진 유적","no":"4-3","s":3,"isBoss":false,"energy":20,"anchor":"T1","targets":[120,210,300],"reward":{"1":{"coins":264,"ore":9,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":176,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":264,"ore":9,"cloth":4,"relic":1,"rainbow":0}},"rewardTotal":{"coins":704,"ore":22,"cloth":8,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n4_4"},
    {"id":"n4_4","mode":"normal","zone":3,"region":"잊혀진 유적","no":"4-4","s":4,"isBoss":false,"energy":21,"anchor":"T1","targets":[135,230,330],"reward":{"1":{"coins":288,"ore":10,"cloth":5,"relic":0,"rainbow":0},"2":{"coins":192,"ore":5,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":288,"ore":10,"cloth":5,"relic":1,"rainbow":0}},"rewardTotal":{"coins":768,"ore":25,"cloth":10,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n4_5"},
    {"id":"n4_5","mode":"normal","zone":3,"region":"잊혀진 유적","no":"4-5","s":5,"isBoss":true,"energy":22,"anchor":"T1","targets":[150,255,360],"reward":{"1":{"coins":312,"ore":10,"cloth":5,"relic":0,"rainbow":0},"2":{"coins":208,"ore":5,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":312,"ore":10,"cloth":5,"relic":1,"rainbow":0}},"rewardTotal":{"coins":832,"ore":25,"cloth":10,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n5_1"},
    {"id":"n5_1","mode":"normal","zone":4,"region":"마그마 동굴","no":"5-1","s":1,"isBoss":false,"energy":20,"anchor":"T2","targets":[110,195,280],"reward":{"1":{"coins":270,"ore":9,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":180,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":270,"ore":9,"cloth":4,"relic":1,"rainbow":0}},"rewardTotal":{"coins":720,"ore":22,"cloth":8,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n5_2"},
    {"id":"n5_2","mode":"normal","zone":4,"region":"마그마 동굴","no":"5-2","s":2,"isBoss":false,"energy":21,"anchor":"T2","targets":[125,220,315],"reward":{"1":{"coins":300,"ore":10,"cloth":5,"relic":0,"rainbow":0},"2":{"coins":200,"ore":5,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":300,"ore":10,"cloth":5,"relic":1,"rainbow":0}},"rewardTotal":{"coins":800,"ore":25,"cloth":10,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n5_3"},
    {"id":"n5_3","mode":"normal","zone":4,"region":"마그마 동굴","no":"5-3","s":3,"isBoss":false,"energy":22,"anchor":"T2","targets":[145,245,350],"reward":{"1":{"coins":330,"ore":11,"cloth":6,"relic":0,"rainbow":0},"2":{"coins":220,"ore":6,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":330,"ore":11,"cloth":6,"relic":1,"rainbow":0}},"rewardTotal":{"coins":880,"ore":28,"cloth":12,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n5_4"},
    {"id":"n5_4","mode":"normal","zone":4,"region":"마그마 동굴","no":"5-4","s":4,"isBoss":false,"energy":23,"anchor":"T2","targets":[160,275,385],"reward":{"1":{"coins":360,"ore":12,"cloth":6,"relic":0,"rainbow":0},"2":{"coins":240,"ore":6,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":360,"ore":12,"cloth":6,"relic":1,"rainbow":0}},"rewardTotal":{"coins":960,"ore":30,"cloth":12,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n5_5"},
    {"id":"n5_5","mode":"normal","zone":4,"region":"마그마 동굴","no":"5-5","s":5,"isBoss":true,"energy":24,"anchor":"T2","targets":[180,300,420],"reward":{"1":{"coins":390,"ore":13,"cloth":6,"relic":0,"rainbow":0},"2":{"coins":260,"ore":6,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":390,"ore":13,"cloth":6,"relic":1,"rainbow":0}},"rewardTotal":{"coins":1040,"ore":32,"cloth":12,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n6_1"},
    {"id":"n6_1","mode":"normal","zone":5,"region":"별빛 은하굴","no":"6-1","s":1,"isBoss":false,"energy":22,"anchor":"T2","targets":[130,225,320],"reward":{"1":{"coins":324,"ore":11,"cloth":5,"relic":0,"rainbow":0},"2":{"coins":216,"ore":5,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":324,"ore":11,"cloth":5,"relic":1,"rainbow":0}},"rewardTotal":{"coins":864,"ore":27,"cloth":10,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n6_2"},
    {"id":"n6_2","mode":"normal","zone":5,"region":"별빛 은하굴","no":"6-2","s":2,"isBoss":false,"energy":23,"anchor":"T2","targets":[150,255,360],"reward":{"1":{"coins":360,"ore":12,"cloth":6,"relic":0,"rainbow":0},"2":{"coins":240,"ore":6,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":360,"ore":12,"cloth":6,"relic":1,"rainbow":0}},"rewardTotal":{"coins":960,"ore":30,"cloth":12,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n6_3"},
    {"id":"n6_3","mode":"normal","zone":5,"region":"별빛 은하굴","no":"6-3","s":3,"isBoss":false,"energy":25,"anchor":"T2","targets":[175,285,400],"reward":{"1":{"coins":396,"ore":13,"cloth":7,"relic":0,"rainbow":0},"2":{"coins":264,"ore":7,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":396,"ore":13,"cloth":7,"relic":1,"rainbow":0}},"rewardTotal":{"coins":1056,"ore":33,"cloth":14,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n6_4"},
    {"id":"n6_4","mode":"normal","zone":5,"region":"별빛 은하굴","no":"6-4","s":4,"isBoss":false,"energy":26,"anchor":"T2","targets":[195,320,440],"reward":{"1":{"coins":432,"ore":14,"cloth":7,"relic":0,"rainbow":0},"2":{"coins":288,"ore":7,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":432,"ore":14,"cloth":7,"relic":1,"rainbow":0}},"rewardTotal":{"coins":1152,"ore":35,"cloth":14,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":"n6_5"},
    {"id":"n6_5","mode":"normal","zone":5,"region":"별빛 은하굴","no":"6-5","s":5,"isBoss":true,"energy":28,"anchor":"T2","targets":[220,350,480],"reward":{"1":{"coins":468,"ore":16,"cloth":8,"relic":0,"rainbow":0},"2":{"coins":312,"ore":8,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":468,"ore":16,"cloth":8,"relic":1,"rainbow":0}},"rewardTotal":{"coins":1248,"ore":40,"cloth":16,"relic":1,"rainbow":0},"xpBonus":[6,10,15],"next":null},
    {"id":"h1_1","mode":"abyss","zone":0,"region":"새싹 광산","no":"1-1","s":1,"isBoss":false,"energy":14,"anchor":"T2","targets":[100,180,260],"reward":{"1":{"coins":97,"ore":3,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":65,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":97,"ore":3,"cloth":2,"relic":1,"rainbow":0}},"rewardTotal":{"coins":259,"ore":8,"cloth":4,"relic":1,"rainbow":0},"xpBonus":[10,16,24],"next":"h1_2"},
    {"id":"h1_2","mode":"abyss","zone":0,"region":"새싹 광산","no":"1-2","s":2,"isBoss":false,"energy":15,"anchor":"T2","targets":[110,200,285],"reward":{"1":{"coins":108,"ore":4,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":72,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":108,"ore":4,"cloth":2,"relic":1,"rainbow":0}},"rewardTotal":{"coins":288,"ore":10,"cloth":4,"relic":1,"rainbow":0},"xpBonus":[10,16,24],"next":"h1_3"},
    {"id":"h1_3","mode":"abyss","zone":0,"region":"새싹 광산","no":"1-3","s":3,"isBoss":false,"energy":16,"anchor":"T2","targets":[125,215,310],"reward":{"1":{"coins":119,"ore":4,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":79,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":119,"ore":4,"cloth":2,"relic":1,"rainbow":0}},"rewardTotal":{"coins":317,"ore":10,"cloth":4,"relic":1,"rainbow":0},"xpBonus":[10,16,24],"next":"h1_4"},
    {"id":"h1_4","mode":"abyss","zone":0,"region":"새싹 광산","no":"1-4","s":4,"isBoss":false,"energy":17,"anchor":"T2","targets":[135,235,335],"reward":{"1":{"coins":130,"ore":4,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":86,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":130,"ore":4,"cloth":2,"relic":1,"rainbow":0}},"rewardTotal":{"coins":346,"ore":10,"cloth":4,"relic":1,"rainbow":0},"xpBonus":[10,16,24],"next":"h1_5"},
    {"id":"h1_5","mode":"abyss","zone":0,"region":"새싹 광산","no":"1-5","s":5,"isBoss":true,"energy":18,"anchor":"T2","targets":[150,255,360],"reward":{"1":{"coins":140,"ore":5,"cloth":2,"relic":0,"rainbow":0},"2":{"coins":94,"ore":2,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":140,"ore":5,"cloth":2,"relic":1,"rainbow":1}},"rewardTotal":{"coins":374,"ore":12,"cloth":4,"relic":1,"rainbow":1},"xpBonus":[10,16,24],"next":"h2_1"},
    {"id":"h2_1","mode":"abyss","zone":1,"region":"반딧불 동굴","no":"2-1","s":1,"isBoss":false,"energy":16,"anchor":"T2","targets":[130,220,310],"reward":{"1":{"coins":194,"ore":6,"cloth":3,"relic":0,"rainbow":0},"2":{"coins":130,"ore":3,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":194,"ore":6,"cloth":3,"relic":1,"rainbow":0}},"rewardTotal":{"coins":518,"ore":15,"cloth":6,"relic":1,"rainbow":0},"xpBonus":[10,16,24],"next":"h2_2"},
    {"id":"h2_2","mode":"abyss","zone":1,"region":"반딧불 동굴","no":"2-2","s":2,"isBoss":false,"energy":17,"anchor":"T2","targets":[140,240,335],"reward":{"1":{"coins":216,"ore":7,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":144,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":216,"ore":7,"cloth":4,"relic":1,"rainbow":0}},"rewardTotal":{"coins":576,"ore":18,"cloth":8,"relic":1,"rainbow":0},"xpBonus":[10,16,24],"next":"h2_3"},
    {"id":"h2_3","mode":"abyss","zone":1,"region":"반딧불 동굴","no":"2-3","s":3,"isBoss":false,"energy":18,"anchor":"T2","targets":[155,260,365],"reward":{"1":{"coins":238,"ore":8,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":158,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":238,"ore":8,"cloth":4,"relic":1,"rainbow":0}},"rewardTotal":{"coins":634,"ore":20,"cloth":8,"relic":1,"rainbow":0},"xpBonus":[10,16,24],"next":"h2_4"},
    {"id":"h2_4","mode":"abyss","zone":1,"region":"반딧불 동굴","no":"2-4","s":4,"isBoss":false,"energy":19,"anchor":"T2","targets":[165,280,390],"reward":{"1":{"coins":259,"ore":9,"cloth":4,"relic":0,"rainbow":0},"2":{"coins":173,"ore":4,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":259,"ore":9,"cloth":4,"relic":1,"rainbow":0}},"rewardTotal":{"coins":691,"ore":22,"cloth":8,"relic":1,"rainbow":0},"xpBonus":[10,16,24],"next":"h2_5"},
    {"id":"h2_5","mode":"abyss","zone":1,"region":"반딧불 동굴","no":"2-5","s":5,"isBoss":true,"energy":20,"anchor":"T2","targets":[180,300,420],"reward":{"1":{"coins":281,"ore":9,"cloth":5,"relic":0,"rainbow":0},"2":{"coins":187,"ore":5,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":281,"ore":9,"cloth":5,"relic":1,"rainbow":1}},"rewardTotal":{"coins":749,"ore":23,"cloth":10,"relic":1,"rainbow":1},"xpBonus":[10,16,24],"next":"h3_1"},
    {"id":"h3_1","mode":"abyss","zone":2,"region":"수정 광산","no":"3-1","s":1,"isBoss":false,"energy":18,"anchor":"T2","targets":[160,265,370],"reward":{"1":{"coins":292,"ore":10,"cloth":5,"relic":0,"rainbow":0},"2":{"coins":194,"ore":5,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":292,"ore":10,"cloth":5,"relic":2,"rainbow":0}},"rewardTotal":{"coins":778,"ore":25,"cloth":10,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h3_2"},
    {"id":"h3_2","mode":"abyss","zone":2,"region":"수정 광산","no":"3-2","s":2,"isBoss":false,"energy":19,"anchor":"T2","targets":[175,285,395],"reward":{"1":{"coins":324,"ore":11,"cloth":5,"relic":0,"rainbow":0},"2":{"coins":216,"ore":5,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":324,"ore":11,"cloth":5,"relic":2,"rainbow":0}},"rewardTotal":{"coins":864,"ore":27,"cloth":10,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h3_3"},
    {"id":"h3_3","mode":"abyss","zone":2,"region":"수정 광산","no":"3-3","s":3,"isBoss":false,"energy":20,"anchor":"T2","targets":[190,305,425],"reward":{"1":{"coins":356,"ore":12,"cloth":6,"relic":0,"rainbow":0},"2":{"coins":238,"ore":6,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":356,"ore":12,"cloth":6,"relic":2,"rainbow":0}},"rewardTotal":{"coins":950,"ore":30,"cloth":12,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h3_4"},
    {"id":"h3_4","mode":"abyss","zone":2,"region":"수정 광산","no":"3-4","s":4,"isBoss":false,"energy":21,"anchor":"T2","targets":[205,330,450],"reward":{"1":{"coins":389,"ore":13,"cloth":6,"relic":0,"rainbow":0},"2":{"coins":259,"ore":6,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":389,"ore":13,"cloth":6,"relic":2,"rainbow":0}},"rewardTotal":{"coins":1037,"ore":32,"cloth":12,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h3_5"},
    {"id":"h3_5","mode":"abyss","zone":2,"region":"수정 광산","no":"3-5","s":5,"isBoss":true,"energy":22,"anchor":"T2","targets":[220,350,480],"reward":{"1":{"coins":421,"ore":14,"cloth":7,"relic":0,"rainbow":0},"2":{"coins":281,"ore":7,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":421,"ore":14,"cloth":7,"relic":2,"rainbow":1}},"rewardTotal":{"coins":1123,"ore":35,"cloth":14,"relic":2,"rainbow":1},"xpBonus":[10,16,24],"next":"h4_1"},
    {"id":"h4_1","mode":"abyss","zone":3,"region":"잊혀진 유적","no":"4-1","s":1,"isBoss":false,"energy":20,"anchor":"T2","targets":[190,310,430],"reward":{"1":{"coins":389,"ore":13,"cloth":6,"relic":0,"rainbow":0},"2":{"coins":259,"ore":6,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":389,"ore":13,"cloth":6,"relic":2,"rainbow":0}},"rewardTotal":{"coins":1037,"ore":32,"cloth":12,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h4_2"},
    {"id":"h4_2","mode":"abyss","zone":3,"region":"잊혀진 유적","no":"4-2","s":2,"isBoss":false,"energy":21,"anchor":"T2","targets":[205,330,455],"reward":{"1":{"coins":432,"ore":14,"cloth":7,"relic":0,"rainbow":0},"2":{"coins":288,"ore":7,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":432,"ore":14,"cloth":7,"relic":2,"rainbow":0}},"rewardTotal":{"coins":1152,"ore":35,"cloth":14,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h4_3"},
    {"id":"h4_3","mode":"abyss","zone":3,"region":"잊혀진 유적","no":"4-3","s":3,"isBoss":false,"energy":22,"anchor":"T2","targets":[225,355,485],"reward":{"1":{"coins":475,"ore":16,"cloth":8,"relic":0,"rainbow":0},"2":{"coins":317,"ore":8,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":475,"ore":16,"cloth":8,"relic":2,"rainbow":0}},"rewardTotal":{"coins":1267,"ore":40,"cloth":16,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h4_4"},
    {"id":"h4_4","mode":"abyss","zone":3,"region":"잊혀진 유적","no":"4-4","s":4,"isBoss":false,"energy":23,"anchor":"T2","targets":[240,375,510],"reward":{"1":{"coins":518,"ore":17,"cloth":9,"relic":0,"rainbow":0},"2":{"coins":346,"ore":9,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":518,"ore":17,"cloth":9,"relic":2,"rainbow":0}},"rewardTotal":{"coins":1382,"ore":43,"cloth":18,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h4_5"},
    {"id":"h4_5","mode":"abyss","zone":3,"region":"잊혀진 유적","no":"4-5","s":5,"isBoss":true,"energy":24,"anchor":"T2","targets":[260,400,540],"reward":{"1":{"coins":562,"ore":19,"cloth":9,"relic":0,"rainbow":0},"2":{"coins":374,"ore":9,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":562,"ore":19,"cloth":9,"relic":2,"rainbow":1}},"rewardTotal":{"coins":1498,"ore":47,"cloth":18,"relic":2,"rainbow":1},"xpBonus":[10,16,24],"next":"h5_1"},
    {"id":"h5_1","mode":"abyss","zone":4,"region":"마그마 동굴","no":"5-1","s":1,"isBoss":false,"energy":22,"anchor":"T3","targets":[230,360,490],"reward":{"1":{"coins":486,"ore":16,"cloth":8,"relic":0,"rainbow":0},"2":{"coins":324,"ore":8,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":486,"ore":16,"cloth":8,"relic":2,"rainbow":0}},"rewardTotal":{"coins":1296,"ore":40,"cloth":16,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h5_2"},
    {"id":"h5_2","mode":"abyss","zone":4,"region":"마그마 동굴","no":"5-2","s":2,"isBoss":false,"energy":23,"anchor":"T3","targets":[245,385,515],"reward":{"1":{"coins":540,"ore":18,"cloth":9,"relic":0,"rainbow":0},"2":{"coins":360,"ore":9,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":540,"ore":18,"cloth":9,"relic":2,"rainbow":0}},"rewardTotal":{"coins":1440,"ore":45,"cloth":18,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h5_3"},
    {"id":"h5_3","mode":"abyss","zone":4,"region":"마그마 동굴","no":"5-3","s":3,"isBoss":false,"energy":24,"anchor":"T3","targets":[265,405,545],"reward":{"1":{"coins":594,"ore":20,"cloth":10,"relic":0,"rainbow":0},"2":{"coins":396,"ore":10,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":594,"ore":20,"cloth":10,"relic":2,"rainbow":0}},"rewardTotal":{"coins":1584,"ore":50,"cloth":20,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h5_4"},
    {"id":"h5_4","mode":"abyss","zone":4,"region":"마그마 동굴","no":"5-4","s":4,"isBoss":false,"energy":25,"anchor":"T3","targets":[280,430,570],"reward":{"1":{"coins":648,"ore":22,"cloth":11,"relic":0,"rainbow":0},"2":{"coins":432,"ore":11,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":648,"ore":22,"cloth":11,"relic":2,"rainbow":0}},"rewardTotal":{"coins":1728,"ore":55,"cloth":22,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h5_5"},
    {"id":"h5_5","mode":"abyss","zone":4,"region":"마그마 동굴","no":"5-5","s":5,"isBoss":true,"energy":26,"anchor":"T3","targets":[300,450,600],"reward":{"1":{"coins":702,"ore":23,"cloth":12,"relic":0,"rainbow":0},"2":{"coins":468,"ore":12,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":702,"ore":23,"cloth":12,"relic":2,"rainbow":1}},"rewardTotal":{"coins":1872,"ore":58,"cloth":24,"relic":2,"rainbow":1},"xpBonus":[10,16,24],"next":"h6_1"},
    {"id":"h6_1","mode":"abyss","zone":5,"region":"별빛 은하굴","no":"6-1","s":1,"isBoss":false,"energy":24,"anchor":"T3","targets":[270,410,550],"reward":{"1":{"coins":583,"ore":19,"cloth":10,"relic":0,"rainbow":0},"2":{"coins":389,"ore":10,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":583,"ore":19,"cloth":10,"relic":2,"rainbow":0}},"rewardTotal":{"coins":1555,"ore":48,"cloth":20,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h6_2"},
    {"id":"h6_2","mode":"abyss","zone":5,"region":"별빛 은하굴","no":"6-2","s":2,"isBoss":false,"energy":25,"anchor":"T3","targets":[290,435,580],"reward":{"1":{"coins":648,"ore":22,"cloth":11,"relic":0,"rainbow":0},"2":{"coins":432,"ore":11,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":648,"ore":22,"cloth":11,"relic":2,"rainbow":0}},"rewardTotal":{"coins":1728,"ore":55,"cloth":22,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h6_3"},
    {"id":"h6_3","mode":"abyss","zone":5,"region":"별빛 은하굴","no":"6-3","s":3,"isBoss":false,"energy":27,"anchor":"T3","targets":[310,465,615],"reward":{"1":{"coins":713,"ore":24,"cloth":12,"relic":0,"rainbow":0},"2":{"coins":475,"ore":12,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":713,"ore":24,"cloth":12,"relic":2,"rainbow":0}},"rewardTotal":{"coins":1901,"ore":60,"cloth":24,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h6_4"},
    {"id":"h6_4","mode":"abyss","zone":5,"region":"별빛 은하굴","no":"6-4","s":4,"isBoss":false,"energy":28,"anchor":"T3","targets":[330,490,645],"reward":{"1":{"coins":778,"ore":26,"cloth":13,"relic":0,"rainbow":0},"2":{"coins":518,"ore":13,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":778,"ore":26,"cloth":13,"relic":2,"rainbow":0}},"rewardTotal":{"coins":2074,"ore":65,"cloth":26,"relic":2,"rainbow":0},"xpBonus":[10,16,24],"next":"h6_5"},
    {"id":"h6_5","mode":"abyss","zone":5,"region":"별빛 은하굴","no":"6-5","s":5,"isBoss":true,"energy":30,"anchor":"T3","targets":[350,515,680],"reward":{"1":{"coins":842,"ore":28,"cloth":14,"relic":0,"rainbow":0},"2":{"coins":562,"ore":14,"cloth":0,"relic":0,"rainbow":0},"3":{"coins":842,"ore":28,"cloth":14,"relic":2,"rainbow":1}},"rewardTotal":{"coins":2246,"ore":70,"cloth":28,"relic":2,"rainbow":1},"xpBonus":[10,16,24],"next":null}
  ];

  var BY_ID = {}, BY_MODE = { normal: [], abyss: [] };
  for(var i = 0; i < STAGES.length; i++){ BY_ID[STAGES[i].id] = STAGES[i]; BY_MODE[STAGES[i].mode].push(STAGES[i]); }

  /* =====================================================================
     순수 헬퍼 — 입력을 바꾸지 않고 새 값을 돌려준다.
     progress = state.mine.stages  ({ n1_1:{stars:3,best:530}, … })
     ===================================================================== */
  function toInt(v, dflt){
    var n = (typeof v === 'number') ? v : (typeof v === 'string' && v.replace(/\s/g, '') !== '' ? Number(v) : NaN);
    if(!isFinite(n)) return dflt || 0;
    return Math.floor(n);
  }
  function clampStars(v){ v = toInt(v, 0); return v < 0 ? 0 : v > 3 ? 3 : v; }
  function starsOf(progress, id){
    if(!progress || typeof progress !== 'object' || Array.isArray(progress)) return 0;
    var r = progress[id];
    if(r == null) return 0;
    if(typeof r === 'object' && !Array.isArray(r)) return clampStars(r.stars);
    return clampStars(r);   /* 예전/축약형: 별 숫자만 */
  }
  function bestOf(progress, id){
    if(!progress || typeof progress !== 'object' || Array.isArray(progress)) return 0;
    var r = progress[id];
    if(r == null || typeof r !== 'object' || Array.isArray(r)) return 0;
    var b = toInt(r.best, 0); return b < 0 ? 0 : b;
  }
  function stageId(mode, zone, s){ return (mode === 'abyss' ? 'h' : 'n') + (zone + 1) + '_' + s; }
  function getStage(id){
    if(typeof id !== 'string') return null;
    return BY_ID[id] || null;
  }
  function listByMode(mode){
    if(mode !== 'normal' && mode !== 'abyss') return [];
    return BY_MODE[mode].slice();
  }
  function nextStage(id){
    var st = getStage(id);
    return st && st.next ? getStage(st.next) : null;
  }
  function prevStage(id){
    var st = getStage(id);
    if(!st) return null;
    var list = BY_MODE[st.mode], at = list.indexOf(st);
    return at > 0 ? list[at - 1] : null;
  }
  /* 탐험 30판 모두 클리어(별 1개 이상) → 심연·무한 동시 해금 */
  function isAbyssAndEndlessUnlocked(progress){
    var list = BY_MODE.normal;
    for(var i = 0; i < list.length; i++) if(starsOf(progress, list[i].id) < 1) return false;
    return true;
  }
  /* 이 판을 열려면 앞 판에서 별이 몇 개 필요한가 (첫 판은 0) */
  function starNeed(id){
    var pv = prevStage(id);
    if(!pv) return 0;
    return CONFIG.STAR_GATE ? CONFIG.STAR_NEED[pv.mode][pv.zone] : 1;
  }
  /* 별이 있는 판은 조건이 바뀌어도 닫지 않는다 */
  function chainOpen(st, progress){
    var pv = prevStage(st.id);
    if(!pv) return true;
    return starsOf(progress, pv.id) >= starNeed(st.id) || (CONFIG.STAR_GATE && starsOf(progress, st.id) >= 1);
  }
  function isUnlocked(id, progress){
    if(id === 'abyss' || id === 'endless' || id === '무한' || id === '심연') return isAbyssAndEndlessUnlocked(progress);
    var st = getStage(id);
    if(!st) return false;
    if(st.mode === 'normal') return chainOpen(st, progress);
    /* abyss: 탐험 30/30 전에는 전부 잠김 · 해금 후에는 자체 선형 */
    if(!isAbyssAndEndlessUnlocked(progress)) return false;
    return chainOpen(st, progress);
  }
  /* 점수 → 별 (별 판정). 부활한 판도 같은 기준 */
  function starsForScore(stage, score){
    var st = (typeof stage === 'string') ? getStage(stage) : stage;
    if(!st || !st.targets) return 0;
    var sc = Number(score); if(!isFinite(sc)) sc = 0;
    var t = st.targets, stars = 0;
    if(sc >= t[0]) stars = 1;
    if(sc >= t[1]) stars = 2;
    if(sc >= t[2]) stars = 3;
    return stars;
  }
  function zeroReward(){ return { coins:0, ore:0, cloth:0, relic:0, rainbow:0 }; }
  /* 최초/별 승급 시 지급할 보상·XP 차액만 반환 — 같은 별 재지급 0 (멱등) */
  function firstClearDiff(stage, prevStars, newStars){
    var st = (typeof stage === 'string') ? getStage(stage) : stage;
    var from = clampStars(prevStars), to = clampStars(newStars);
    var reward = zeroReward(), xpBonus = 0, gained = [];
    if(st && to > from){
      for(var k = from + 1; k <= to; k++){
        gained.push(k);
        var r = (st.reward && st.reward[k]) || {};
        reward.coins += toInt(r.coins, 0); reward.ore += toInt(r.ore, 0);
        reward.cloth += toInt(r.cloth, 0); reward.relic += toInt(r.relic, 0);
        reward.rainbow += toInt(r.rainbow, 0);
        xpBonus += toInt((st.xpBonus && st.xpBonus[k - 1]) || 0, 0);
      }
    }
    return { from: from, to: to, gainedStars: gained, reward: reward, xpBonus: xpBonus, isZero: gained.length === 0 };
  }
  /* 지역별 요약 — 지역 카드(별 합계 N/15 · 클리어 수 · 해금 여부 · 스테이지별 상태) */
  function regionsSummary(mode, progress){
    mode = (mode === 'abyss') ? 'abyss' : 'normal';
    var list = BY_MODE[mode], out = [];
    for(var z = 0; z < 6; z++){
      var rows = list.filter(function(st){ return st.zone === z; });
      if(!rows.length) continue;
      var stars = 0, cleared = 0, unlockedN = 0, cells = [];
      for(var i = 0; i < rows.length; i++){
        var st = rows[i], s = starsOf(progress, st.id), b = bestOf(progress, st.id), u = isUnlocked(st.id, progress);
        stars += s; if(s >= 1) cleared++; if(u) unlockedN++;
        cells.push({ id: st.id, no: st.no, stars: s, best: b, isBoss: st.isBoss, unlocked: u });
      }
      out.push({ mode: mode, zone: z, region: rows[0].region, no: z + 1, stars: stars, maxStars: rows.length * 3,
        cleared: cleared, total: rows.length, unlocked: unlockedN > 0, complete: cleared === rows.length, list: cells });
    }
    return out;
  }
  function indexOfId(list, id){ for(var i = 0; i < list.length; i++) if(list[i].id === id) return i; return -1; }
  function firstUncleared(list, progress){
    for(var i = 0; i < list.length; i++) if(starsOf(progress, list[i].id) < 1) return list[i];
    return null;
  }
  function nextUnclearedFrom(list, progress, start){
    for(var i = start; i < list.length; i++) if(starsOf(progress, list[i].id) < 1) return list[i];
    return null;
  }
  function targetObj(mode, st, reason){
    return { mode: mode, stageId: st ? st.id : null, stage: st || null, reason: reason };
  }
  /* 바로 이어하기 원탭 대상 — 3탭 중 마지막/다음 미클리어 한 곳.
     · stageLast 의 그 판이 아직 클리어 전이면 그 판, 클리어했으면 다음 미클리어 판(같은 체인 선형).
     · 탐험을 다 깼으면 심연 첫 미클리어 판 → 60판 모두 깼으면 무한 탭({ mode:"endless" }).
     · stageLast 가 없거나 무효면 탐험 첫 미클리어(신규는 n1_1). */
  function getContinueTarget(progress, stageLast){
    var t = pickTarget(progress, stageLast);
    /* 앞 판 별이 모자라 잠긴 판이면 앞 판을 다시 권한다 */
    if(CONFIG.STAR_GATE && t.stage && !chainOpen(t.stage, progress)) return targetObj(t.mode, prevStage(t.stageId), 'stars');
    return t;
  }
  function pickTarget(progress, stageLast){
    var last = normalizeStageLast(stageLast);
    var N = BY_MODE.normal, A = BY_MODE.abyss;
    var normalDone = isAbyssAndEndlessUnlocked(progress);
    if(last && last.mode === 'endless'){
      if(normalDone) return { mode:'endless', stageId:null, stage:null, reason:'endless' };
      last = null;                     /* 아직 잠긴 탭이면 탐험부터 */
    }
    if(last && last.mode === 'abyss' && normalDone){
      var ia = indexOfId(A, last.id);
      if(ia >= 0){
        if(starsOf(progress, A[ia].id) < 1) return targetObj('abyss', A[ia], 'last');
        var na = nextUnclearedFrom(A, progress, ia + 1);
        if(na) return targetObj('abyss', na, 'next');
        return { mode:'endless', stageId:null, stage:null, reason:'all-clear' };
      }
    }
    if(last && last.mode === 'normal'){
      var inx = indexOfId(N, last.id);
      if(inx >= 0){
        if(starsOf(progress, N[inx].id) < 1) return targetObj('normal', N[inx], 'last');
        var nn = nextUnclearedFrom(N, progress, inx + 1);
        if(nn) return targetObj('normal', nn, 'next');
        if(normalDone){
          var ab = firstUncleared(A, progress);
          if(ab) return targetObj('abyss', ab, 'abyss-start');
          return { mode:'endless', stageId:null, stage:null, reason:'all-clear' };
        }
      }
    }
    var f = firstUncleared(N, progress);
    if(f) return targetObj('normal', f, 'first-uncleared');
    if(normalDone){
      var a2 = firstUncleared(A, progress);
      if(a2) return targetObj('abyss', a2, 'abyss-start');
      return { mode:'endless', stageId:null, stage:null, reason:'all-clear' };
    }
    return null;
  }

  /* ---------- KST 날짜 · 입장권 ---------- */
  var KST_OFFSET_MS = 9 * 3600 * 1000;
  function pad2(n){ return (n < 10 ? '0' : '') + n; }
  function kstDay(nowMs){
    var t = (nowMs == null) ? Date.now() : Number(nowMs);
    if(!isFinite(t)) t = Date.now();
    var d = new Date(t + KST_OFFSET_MS);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }
  /* 입장권 정규화 — 단일 풀 { day, count } (상한 없음 · 시은 님 [#47285])
     · 옛 모양 { day, freeUsed, bonus } 는 count = max(0, 5 - freeUsed) + bonus 로 손실 없이 병합 마이그레이션
     · KST 날짜가 바뀌면: count < 5 이면 5로 충전 · count >= 5 이면 그대로 유지 (무료 충전 없음) */
  function normalizeTickets(raw, nowMs){
    var today = kstDay(nowMs);
    var target = CONFIG.DAILY_REFILL_TARGET;
    var r = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    var count;
    if(r.count != null || (r.freeUsed == null && r.bonus == null)){
      count = toInt(r.count, target);
    } else {
      var used = toInt(r.freeUsed, 0);
      if(used < 0) used = 0;
      if(used > target) used = target;
      var bonus = toInt(r.bonus, 0);
      if(bonus < 0) bonus = 0;
      count = Math.max(0, target - used) + bonus;
    }
    if(count < 0) count = 0;
    var day = (typeof r.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.day)) ? r.day : '';
    if(day !== today){
      day = today;
      if(count < target) count = target;   /* 5 미만일 때만 5로 충전 · 5 이상은 그대로 */
    }
    return { day: day, count: count };
  }
  function getTickets(raw, nowMs){
    var t = normalizeTickets(raw, nowMs);
    return { day: t.day, count: t.count, total: t.count,
      refillTarget: CONFIG.DAILY_REFILL_TARGET, cap: null };
  }
  /* 입장권 1장 소모 — 단일 풀 count−1. 0장이면 null 로 거부. */
  function spendTicket(raw, nowMs){
    var t = normalizeTickets(raw, nowMs);
    if(t.count <= 0) return null;
    t.count -= 1;
    return t;
  }
  /* 입장권 n장 추가 — 상한 없음 (우편 20장 → 5 + 20 = 25 · 광고 +1 → 26 그대로 적립) */
  function grantBonusTickets(raw, amount, nowMs){
    var t = normalizeTickets(raw, nowMs);
    var n = toInt(amount, 0);
    if(n > 0) t.count += n;
    return t;
  }

  /* ---------- 저장 정규화 (state.mine.stages · state.mine.stageLast) ---------- */
  function normalizeStagesState(raw){
    var out = {};
    if(!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for(var i = 0; i < STAGES.length; i++){
      var id = STAGES[i].id, r = raw[id];
      if(r == null) continue;
      if(typeof r !== 'object' || Array.isArray(r)) continue;   /* 문자열·숫자 등 손상 값은 버린다 */
      var stars = clampStars(r.stars);
      var best = toInt(r.best, 0); if(best < 0) best = 0; if(best > 999999999) best = 999999999;
      if(stars === 0 && best === 0) continue;
      out[id] = { stars: stars, best: best };
    }
    return out;
  }
  /* 마지막으로 도전한 곳 — 저장형 { mode, id } · 예전/설계형 { mode, no } · 스테이지 id 문자열도 받는다 */
  function normalizeStageLast(raw){
    if(!raw) return null;
    if(typeof raw === 'string'){
      var s0 = getStage(raw);
      return s0 ? { mode: s0.mode, id: s0.id } : null;
    }
    if(typeof raw !== 'object' || Array.isArray(raw)) return null;
    if(raw.mode === 'endless') return { mode: 'endless', id: null };
    var st = null;
    if(typeof raw.id === 'string') st = getStage(raw.id);
    else if(typeof raw.stageId === 'string') st = getStage(raw.stageId);
    if(!st && typeof raw.no === 'string' && (raw.mode === 'normal' || raw.mode === 'abyss')){
      var list = BY_MODE[raw.mode];
      for(var i = 0; i < list.length; i++) if(list[i].no === raw.no){ st = list[i]; break; }
    }
    if(!st) return null;
    if((raw.mode === 'normal' || raw.mode === 'abyss') && st.mode !== raw.mode) return null;
    return { mode: st.mode, id: st.id };
  }

  var api = {
    TABLE_VERSION: TABLE_VERSION, MODES: MODES, STAGE_MODES: STAGE_MODES, MODE_LABELS: MODE_LABELS,
    CONFIG: CONFIG, ABYSS_GIMMICK: ABYSS_GIMMICK, ADJUSTED_FROM_TABLE: ADJUSTED_FROM_TABLE,
    STAGES: STAGES, stageId: stageId, getStage: getStage, listByMode: listByMode,
    nextStage: nextStage, prevStage: prevStage,
    starsForScore: starsForScore, firstClearDiff: firstClearDiff,
    isUnlocked: isUnlocked, starNeed: starNeed, isAbyssAndEndlessUnlocked: isAbyssAndEndlessUnlocked,
    regionsSummary: regionsSummary, getContinueTarget: getContinueTarget,
    kstDay: kstDay, normalizeTickets: normalizeTickets, getTickets: getTickets,
    spendTicket: spendTicket, grantBonusTickets: grantBonusTickets, grantTickets: grantBonusTickets,
    normalizeStagesState: normalizeStagesState, normalizeStageLast: normalizeStageLast
  };
  if(typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ClawMineStages = api;
})(typeof window !== 'undefined' ? window : globalThis);
