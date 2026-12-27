/* =========================================================
   ads.js — 📺 보상형 광고 (Google AdMob · Android 앱 전용) — Phase 3 확장
   ---------------------------------------------------------
   · PR #7(feat/admob-rewards) 의 js/ads.js 를 광산 60판 P3 구조 위에 재통합.
   · 실제 광고는 Capacitor 안드로이드 앱에서만 부른다.
     웹 브라우저에서는 광고를 부르지 않고 '앱에서 이용할 수 있어요' 안내만 보여 준다.
   · AdMob App ID / 보상형 광고 단위 ID 가 CONFIG 에 아직 비어 있으면
     SDK 를 초기화하지도, 광고를 요청하지도 않는다(정책 위반·오작동 방지).
     ※ 실제 AdMob ID 는 발급 후에만 넣는다 — 기본값은 빈 문자열(플레이스홀더 금지).
   · 하루 횟수는 KST(한국 시간) 날짜, 주간 횟수(각성 티켓)는 KST 월요일 00:00 기준.
     세이브의 ads 필드에 남겨 클라우드 세이브로 기기를 옮겨도 같은 날 횟수가 이어진다.
       ads = { day:'YYYY-MM-DD', week:'YYYY-MM-DD'(월요일), counts:{coin,item,revive,ticket,rainbow,starlight},
               weekCounts:{awaken}, total: 하루 총 시청 수(통계용 · 차단에는 쓰지 않음) }
   · 하루 총 시청 상한은 없다 — 슬롯별 한도(AD_SLOTS)만 본다 (시은 님 [#47409] "광고 걍 슬롯별 상한만").
   ---------------------------------------------------------
   시은 님 확정 정책 (office_messages id=186 · #46722 · #46733)
     · 유료 BM 전 — 전 재화를 광고로 선오픈. 나중에 '광고 제거' 상품으로 전환.
       → 희귀 재화(무지개 원석·별빛 보석·각성 티켓)도 소량 상한으로 광고 슬롯에 오른다.
     · 광산 인게임 광고는 '부활' 하나뿐 — '광산 보상 2배' 광고는 없다.
     · 광산 입장권은 상점 광고 섹션에서만 받는다(광산 안 팝업 없음 · 상점으로 이동 버튼만).
     · '광고 제거(Ad-Free)' 패스 훅: ClawAds.setAdFree(true) → 모든 광고 슬롯 숨김/차단.
   ---------------------------------------------------------
   쓰는 곳
     ClawAds.can(kind)        광고를 지금 볼 수 있는가
     ClawAds.remaining(kind)  오늘 남은 횟수 (0 ~ limit)
     ClawAds.limit(kind)      하루(또는 주간) 최대 횟수
     ClawAds.totalUsed()      오늘 시청한 전체 횟수 (통계용 — 총 상한이 없어 차단에는 쓰지 않는다)
     ClawAds.show(kind)       광고 재생 → 끝까지 보면 { ok:true, kind, … }
     kind: 'coin'(상점 코인 300) · 'item'(상점 일반 재화) · 'ticket'(상점 광산 입장권)
           · 'rainbow'(무지개 원석) · 'starlight'(별빛 보석) · 'awaken'(각성 티켓 · 주 1회)
           · 'revive'(광산 부활 ⚡+20 · 광산 인게임 전용)
   ========================================================= */
(function (root) {
  'use strict';

  /* =========================================================
     ⚙️ 설정 — 실제 AdMob ID 를 여기에 넣으면 광고가 켜진다
     ---------------------------------------------------------
     발급 순서는 docs/admob-setup.md 참고.
     1) AdMob 콘솔에서 앱 등록 → 앱 ID (ca-app-pub-…~…)
     2) 보상형 광고 단위 만들기 → 광고 단위 ID (ca-app-pub-…/…)
     3) 아래 두 값을 채우고, android/app/src/main/AndroidManifest.xml 에
        <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID"
                   android:value="앱 ID"/> 를 넣는다.
     두 값이 비어 있는 동안에는 광고가 절대 나가지 않는다.
     ========================================================= */
  var CONFIG = {
    appId: '',            /* 예) 'ca-app-pub-1234567890123456~1234567890' */
    rewardedUnitId: '',   /* 예) 'ca-app-pub-1234567890123456/1234567890' */
    /* 개발 빌드에서만 true — 구글 공식 테스트 광고 단위로 재생한다.
       Play Console 에 올리는 빌드에서는 반드시 false (테스트 ID 업로드는 정책 위반) */
    useTestAds: false,
    testRewardedUnitId: 'ca-app-pub-3940256099942544/5224354917'
  };

  /* 🧾 '광고 제거(Ad-Free)' 패스 훅 — 유료 BM 도입 시 이 플래그만 켜면 된다.
     같은 값이 세이브(state.ads.adFree)에 있으면 함께 본다. */
  var FLAGS = { adFree: false };

  /* ---------- 슬롯 표 (ClawMineStages.CONFIG.AD_SLOTS 와 같은 값 · 테스트로 일치 확인) ----------
     period 'day' = KST 00:00 리셋 · 'week' = KST 월요일 00:00 리셋 */
  var LIMITS = { coin: 5, item: 5, ticket: 3, revive: 5, rainbow: 1, starlight: 1, awaken: 1, dia: 5 };
  var PERIODS = { coin: 'day', item: 'day', ticket: 'day', revive: 'day', rainbow: 'day', starlight: 'day', awaken: 'week', dia: 'day' };
  var DAILY_TOTAL_CAP = null;        /* 하루 총 상한 없음 — 슬롯별 한도만 (시은 님 [#47409]) */
  var COIN_REWARD = 300;
  var KST = 9 * 3600000;
  var DEFAULTS = {
    coin: 300, item: 1, ticket: 1, revive: 20, rainbow: 1, starlight: 1, awaken: 1, dia: 0
  };
  /* 아직 서버 RPC(claim_ad_reward)가 배포되지 않은 슬롯 — DB 적용 전까지 잠가 둔다.
     claim_ad_reward 가 운영 적용되면 false 로 바꾸면 된다 (각성 티켓 = 서버 원장 지급). */
  var PENDING = { awaken: true, dia: true };   /* dia: 다이아 서버 원장이 적용되면 연다. 그 전에는 상점 카드도 보이지 않는다 */

  /* 상점 → 광고 보상 라인업 (표시 순서 · 아이콘 · 짧은 이름 — 부제 없음!)
     · img 가 있으면 실제 게임 아트(WebP/PNG)로 그리고, 없으면 icon 이모지를 쓴다
     · 이름은 카드 안에 한 줄로 들어가는 짧은 이름만 (시은 님 [#47255] "글씨가 너무 많아 상점에") */
  var SHOP_SLOTS = [
    { kind: 'ticket',    icon: '🎫', img: 'assets/ui/tickets/mine.png?v=TicketsArt1',    name: '광산 입장권 +1' },
    { kind: 'coin',      icon: '🪙', img: 'assets/ui/wish_coin.png',     name: '코인 ' + COIN_REWARD },
    { kind: 'item',      icon: '🎁', img: 'assets/workshop/cloth.webp',  name: '재료 선택' },
    { kind: 'rainbow',   icon: '🌈', img: 'assets/mine/tiles/t09.webp',  name: '무지개 원석 +1' },
    { kind: 'starlight', icon: '✨', img: 'assets/workshop/gem.webp',    name: '별빛 보석 +1' },
    { kind: 'awaken',    icon: '💠', img: 'assets/ui/tickets/awaken.png?v=TicketsArt1', name: '각성 티켓 +1' },
    { kind: 'dia',       icon: '💗', img: 'assets/ui/currency/diamond.png', name: '다이아 8~20' }   /* 8~20 균등 — 서버가 뽑는다 */
  ];
  function shopSlots() { return SHOP_SLOTS.filter(function (s) { return s.kind !== 'dia' || !pendingOf('dia'); }); }

  /* 🎁 재료 선택 상자 — 상점 광고 보상 kind 'item' (10종 중 택1 · 시은 님 [#48622]).
     지급은 기존 헬퍼만 쓴다 — 공방 재료·원석(MineLink().apply), 공방 재료함(giveMaterials),
     기계 초기화 티켓(addCurrency), 정원 씨앗(giveSeed). 서버·세이브 스키마 변경 없음. */
  var ITEM_REWARDS = [
    { id: 'cotton',      name: '몽글솜 30개',        icon: '☁️', img: 'assets/workshop/cotton.webp', give: function () { return !!(MineLink() && MineLink().apply([30, 0, 0, 0, 0, 0])); } },
    { id: 'thread',      name: '실타래 20개',        icon: '🧵', img: 'assets/workshop/thread.webp', give: function () { return !!(MineLink() && MineLink().apply([0, 20, 0, 0, 0, 0])); } },
    { id: 'cloth',       name: '자투리 원단 15개',    icon: '🧶', img: 'assets/workshop/cloth.webp',  give: function () { return !!(MineLink() && MineLink().apply([0, 0, 15, 0, 0, 0])); } },
    { id: 'ore',         name: '일반 원석 30개',      icon: '💎', img: 'assets/mine/tiles/t03.webp',  give: function () { return !!(MineLink() && MineLink().apply([0, 0, 0, 30, 0, 0])); } },
    { id: 'wood',        name: '목재 15개',          icon: '🪵', img: 'assets/workshop/wood.webp',   give: function () { return giveMaterials({ wood: 15 }); } },
    { id: 'fabric',      name: '패브릭 10개',         icon: '🧻', img: 'assets/workshop/fabric.webp', give: function () { return giveMaterials({ fabric: 10 }); } },
    { id: 'paint',       name: '페인트 6개',          icon: '🎨', img: 'assets/workshop/paint.webp',  give: function () { return giveMaterials({ paint: 6 }); } },
    { id: 'parts',       name: '장식 부품 5개',        icon: '⚙️', img: 'assets/workshop/parts.webp',  give: function () { return giveMaterials({ parts: 5 }); } },
    { id: 'resetTicket', name: '기계 초기화 티켓 6장', icon: '🎟️', img: 'assets/ui/tickets/reset.png?v=TicketsArt1', give: function () { game().addCurrency(0, 6, 'ad'); return true; } },
    { id: 'seed3',       name: '고급 씨앗 1개',       icon: '🌱', img: 'assets/garden/seed-violet.webp', give: function () { return giveSeed(3, 1); } }
  ];
  function itemReward(id) {
    for (var i = 0; i < ITEM_REWARDS.length; i++) if (ITEM_REWARDS[i].id === id) return ITEM_REWARDS[i];
    return null;
  }

  function game() { return root.ClawTown && root.ClawTown.game; }
  function state() { var g = game(); return (g && g.state) || null; }
  function MineLink() { return root.MineLink || null; }
  function Stages() { return root.ClawMineStages || null; }
  function engine() { return (root.Capacitor && root.Capacitor.Plugins && root.Capacitor.Plugins.AdMob) || null; }

  /* ClawMineStages.CONFIG.AD_SLOTS / DAILY_AD_TOTAL_CAP 이 있으면 그 값을 따른다(단일 진실)
     · DAILY_AD_TOTAL_CAP 이 null/0 이면 하루 총 상한이 없다는 뜻 (지금 기본값 = 없음) */
  function slotSpec(kind) {
    var MS = Stages(), c = MS && MS.CONFIG;
    var s = c && c.AD_SLOTS && c.AD_SLOTS[kind];
    if (s) return { amount: s.amount != null ? s.amount : DEFAULTS[kind], limit: s.limit, period: s.period || PERIODS[kind] || 'day' };
    if (!LIMITS[kind]) return null;
    return { amount: DEFAULTS[kind], limit: LIMITS[kind], period: PERIODS[kind] || 'day' };
  }
  function dailyCap() {
    var MS = Stages(), c = MS && MS.CONFIG;
    var n = (c && c.DAILY_AD_TOTAL_CAP != null) ? Number(c.DAILY_AD_TOTAL_CAP) : Number(DAILY_TOTAL_CAP);
    return (isFinite(n) && n > 0) ? Math.floor(n) : null;   /* null = 총 상한 없음 */
  }
  function periods() {
    var out = {};
    Object.keys(LIMITS).forEach(function (k) { out[k] = (slotSpec(k) || {}).period || 'day'; });
    return out;
  }

  /* ---------- 날짜 · 횟수 ---------- */
  function dayKey(now) { return new Date((now || Date.now()) + KST).toISOString().slice(0, 10); }
  /* KST 기준 그 주 월요일 날짜 YYYY-MM-DD (주간 리셋 경계) */
  function weekKey(now) {
    var d = new Date((now || Date.now()) + KST);
    var dow = (d.getUTCDay() + 6) % 7;            /* 월=0 … 일=6 */
    var mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow));
    return mon.toISOString().slice(0, 10);
  }
  /* 다음 자정(KST)까지 남은 ms */
  function resetIn(now) {
    now = now || Date.now();
    var next = (Math.floor((now + KST) / 86400000) + 1) * 86400000 - KST;
    return Math.max(0, next - now);
  }
  /* 다음 월요일 00:00(KST)까지 남은 ms */
  function weekResetIn(now) {
    now = now || Date.now();
    var d = new Date(now + KST);
    var dow = (d.getUTCDay() + 6) % 7;
    var days = 7 - dow;
    var next = (Math.floor((now + KST) / 86400000) + days) * 86400000 - KST;
    return Math.max(0, next - now);
  }
  function nonNeg(v) { return Math.max(0, Math.floor(Number(v) || 0)); }
  function blank(now) {
    return { day: dayKey(now), week: weekKey(now), counts: {}, weekCounts: {}, total: 0 };
  }
  /* 오늘의 광고 기록 — 날짜(주 포함)가 바뀌었으면 0으로 새로 시작한다.
     PR #7 의 평평한 모양({day, coin, item, revive})도 읽을 수 있게 옮겨 담는다. */
  function book(now) {
    var S = state();
    if (!S) return blank(now);
    var day = dayKey(now), wk = weekKey(now);
    var a = S.ads;
    if (!a || typeof a !== 'object' || Array.isArray(a)) { a = blank(now); S.ads = a; }
    /* 옛 모양(PR #7 초안) → counts 로 승격 */
    if (!a.counts || typeof a.counts !== 'object' || Array.isArray(a.counts)) {
      var c0 = {};
      ['coin', 'item', 'revive', 'ticket', 'rainbow', 'starlight'].forEach(function (k) { c0[k] = nonNeg(a[k]); });
      a.counts = c0;
      var t0 = nonNeg(a.coin) + nonNeg(a.item) + nonNeg(a.revive);
      if (!a.weekCounts || typeof a.weekCounts !== 'object' || Array.isArray(a.weekCounts)) a.weekCounts = { awaken: nonNeg(a.awaken) };
      if (a.total == null) a.total = t0;
    }
    if (!a.weekCounts || typeof a.weekCounts !== 'object' || Array.isArray(a.weekCounts)) a.weekCounts = { awaken: 0 };
    if (a.day !== day) {
      a.day = day;
      a.counts = {};
      a.total = 0;
    }
    if (a.week !== wk) {
      a.week = wk;
      a.weekCounts = {};
    }
    a.total = nonNeg(a.total);
    a.counts = a.counts && typeof a.counts === 'object' ? a.counts : {};
    a.weekCounts = a.weekCounts && typeof a.weekCounts === 'object' ? a.weekCounts : {};
    ['coin', 'item', 'revive', 'ticket', 'rainbow', 'starlight', 'dia'].forEach(function (k) { a.counts[k] = nonNeg(a.counts[k]); });
    a.weekCounts.awaken = nonNeg(a.weekCounts.awaken);
    return a;
  }
  function limit(kind) { var s = slotSpec(kind); return s ? s.limit : 0; }
  function period(kind) { var s = slotSpec(kind); return s ? s.period : 'day'; }
  function usedCount(kind, now) {
    if (!LIMITS[kind]) return 0;
    var a = book(now);
    return (period(kind) === 'week' ? a.weekCounts[kind] : a.counts[kind]) || 0;
  }
  function totalUsed(now) { return book(now).total; }
  function totalLimit() { return dailyCap(); }
  /* 총 상한이 없으면 null — 차단 로직(can · blockReason · notice)은 슬롯별 한도만 본다 */
  function totalRemaining(now) { var cap = dailyCap(); return cap == null ? null : Math.max(0, cap - book(now).total); }
  function remaining(kind, now) {
    if (!LIMITS[kind]) return 0;
    return Math.max(0, limit(kind) - usedCount(kind, now));
  }
  function save() {
    var g = game();
    if (g && g.writeProfile) { try { g.writeProfile(); } catch (e) {} }
    try { root.ClawCloud && root.ClawCloud.saveSoon && root.ClawCloud.saveSoon(); } catch (e) {}
  }
  function mark(kind) {
    var a = book();
    if (period(kind) === 'week') a.weekCounts[kind] = (a.weekCounts[kind] || 0) + 1;
    else a.counts[kind] = (a.counts[kind] || 0) + 1;
    a.total = (a.total || 0) + 1;
    save();
    return usedCount(kind);
  }
  /* 하루 총 상한을 넘었으면 방금 올린 기록을 되돌린다 (부활 등 부르는 쪽이 실패를 알 수 있게) */
  function unmark(kind) {
    var a = book();
    if (period(kind) === 'week') a.weekCounts[kind] = Math.max(0, (a.weekCounts[kind] || 0) - 1);
    else a.counts[kind] = Math.max(0, (a.counts[kind] || 0) - 1);
    a.total = Math.max(0, (a.total || 0) - 1);
    save();
  }

  /* ---------- 광고 제거(Ad-Free) 훅 ---------- */
  function adFree() {
    if (FLAGS.adFree === true) return true;
    var S = state();
    return !!(S && S.ads && S.ads.adFree === true);
  }
  function setAdFree(v) { FLAGS.adFree = !!v; return adFree(); }

  /* ---------- 플랫폼 · 설정 ---------- */
  function isNative() {
    var C = root.Capacitor;
    if (!C || typeof C.isNativePlatform !== 'function') return false;
    try { return C.isNativePlatform() && C.getPlatform() === 'android'; } catch (e) { return false; }
  }
  function validAppId(v) { return typeof v === 'string' && /^ca-app-pub-\d{16}~\d{10}$/.test(v.trim()); }
  function validUnitId(v) { return typeof v === 'string' && /^ca-app-pub-\d{16}\/\d{10}$/.test(v.trim()); }
  function configured() { return validAppId(CONFIG.appId) && validUnitId(CONFIG.rewardedUnitId); }
  function unitId() { return CONFIG.useTestAds ? CONFIG.testRewardedUnitId : CONFIG.rewardedUnitId; }

  /* 테스트 흉내 — Playwright 검증용. 화면 어디에도 노출되지 않는 개발용 스위치로,
     광고 SDK 를 부르지 않고 '끝까지 봤다'고 흉내 내어 지급·횟수 계산만 실행한다. */
  var SIM = null;
  var initFailed = false;
  /* 테스트 흉내에서도 PENDING 슬롯(각성 티켓)을 열어 볼지 — 기본은 실제와 같게 잠김 */
  function pendingOf(kind) { return !!(PENDING[kind] && !(SIM && SIM.allowPending)); }

  function status() {
    if (SIM) {
      var readySim = !!SIM.native && configured();
      return { native: !!SIM.native, plugin: true, configured: configured(), ready: readySim,
        reason: !SIM.native ? 'web' : !configured() ? 'no-config' : 'ready', simulated: true, adFree: adFree() };
    }
    var native = isNative(), plugin = !!engine();
    var ready = native && plugin && configured() && !initFailed;
    var reason = !native ? 'web'
      : !plugin ? 'no-plugin'
      : !configured() ? 'no-config'
      : initFailed ? 'init-failed'
      : 'ready';
    return { native: native, plugin: plugin, configured: configured(), ready: ready, reason: reason, adFree: adFree() };
  }
  function can(kind, now) {
    if (!LIMITS[kind]) return false;
    if (pendingOf(kind)) return false;
    if (adFree()) return false;
    if (!status().ready) return false;
    return remaining(kind, now) > 0;   /* 슬롯별 일/주 한도만 — 하루 총 상한 없음 */
  }
  /* 왜 지금 못 받는지 — 버튼 라벨·안내에 쓴다 */
  function blockReason(kind, now) {
    if (!LIMITS[kind]) return 'unknown-kind';
    if (pendingOf(kind)) return 'pending';
    if (adFree()) return 'ad-free';
    var st = status();
    if (!st.ready) return st.reason;
    if (remaining(kind, now) <= 0) return 'daily-limit';
    return null;
  }
  /* 버튼에 적을 안내 — 앱이 아니거나 설정이 없으면 그 이유를 보여 준다 */
  function notice(kind, now) {
    if (typeof kind !== 'string') { kind = 'coin'; }
    var st = status();
    if (adFree()) return '광고 제거 패스 사용 중 — 광고 보상이 꺼져 있어요';
    if (st.reason === 'web') return '앱에서 이용할 수 있어요';
    if (st.reason === 'no-plugin') return '이 기기에서는 광고를 쓸 수 없어요';
    if (st.reason === 'no-config') return '광고 준비 중이에요';
    if (st.reason === 'init-failed') return '광고를 불러오지 못했어요 · 잠시 뒤 다시 시도해 주세요';
    if (pendingOf(kind)) return '서버 준비 중이에요';
    if (remaining(kind, now) <= 0) {
      return period(kind) === 'week' ? '이번 주 몫은 다 받았어요 · 월요일 00:00 KST' : '오늘 몫은 다 받았어요 · 내일 00:00 KST';
    }
    return '광고를 끝까지 보면 바로 받아요';
  }

  /* ---------- SDK 준비 ---------- */
  var initPromise = null;
  function init() {
    if (initPromise) return initPromise;
    initPromise = new Promise(function (resolve, reject) {
      var AdMob = engine();
      if (!AdMob) { reject(new Error('no-plugin')); return; }
      Promise.resolve(AdMob.initialize({ initializeForTesting: !!CONFIG.useTestAds }))
        .then(function () { resolve(AdMob); })
        .catch(function (e) { initFailed = true; reject(e); });
    });
    return initPromise;
  }

  /* ---------- 광고 재생 ---------- */
  var busy = false;
  function playAd(AdMob) {
    return new Promise(function (resolve) {
      var earned = false, settled = false, handles = [], timer = null;
      function finish(ok) {
        if (settled) return;
        settled = true;
        earned = !!ok;
        resolve(earned);
        setTimeout(cleanup, 500);
      }
      function cleanup() {
        if (timer) { clearTimeout(timer); timer = null; }
        handles.forEach(function (h) { try { h && h.remove && h.remove(); } catch (e) {} });
        handles = [];
      }
      function listen(name, fn) {
        try {
          var p = AdMob.addListener(name, fn);
          if (p && p.then) p.then(function (h) { if (settled) { try { h && h.remove && h.remove(); } catch (e) {} } else handles.push(h); });
        } catch (e) {}
      }
      listen('onRewardedVideoAdReward', function () { finish(true); });
      /* 닫힘 이벤트는 보상과 함께 오기도 해서 조금 기다렸다가 판단한다 */
      listen('onRewardedVideoAdDismissed', function () { setTimeout(function () { finish(earned); }, 300); });
      listen('onRewardedVideoAdFailedToShow', function () { finish(false); });
      timer = setTimeout(function () { finish(earned); }, 300000);   /* 5분 무응답은 실패로 */
      Promise.resolve(AdMob.prepareRewardVideoAd({ adId: unitId() }))
        .then(function () { return AdMob.showRewardVideoAd(); })
        .then(function (item) { finish(!!item || earned); })
        .catch(function () { finish(earned); });
    });
  }

  /* ---------- 보상 지급 도우미 ---------- */
  function giveSeed(seedId, n) {
    var Garden = root.ClawGarden;
    if (!Garden || !Garden.garden || !Garden.save) return false;
    var g = Garden.garden();
    if (!g.seeds || typeof g.seeds !== 'object') g.seeds = {};
    g.seeds[seedId] = Math.max(0, Math.floor(Number(g.seeds[seedId]) || 0)) + n;
    Garden.save();
    return true;
  }
  function giveMaterials(bundle) {
    var g = game();
    if (!g || !g.state) return false;
    var S = g.state;
    if (!S.workshop || typeof S.workshop !== 'object') {
      S.workshop = { revision: 0, stock: {}, plans: {}, locked: {}, crafted: {}, gift: -1 };
    }
    var w = S.workshop;
    if (!w.stock || typeof w.stock !== 'object') w.stock = {};
    Object.keys(bundle).forEach(function (k) { w.stock[k] = (w.stock[k] || 0) + bundle[k]; });
    w.revision = (w.revision || 0) + 1;
    return g.writeProfile();
  }
  /* 각성 티켓 — 서버 원장(awaken_ticket_ledger)이 진본이라 클라 단독 증가는 save_player 가 덮어쓴다.
     · 테스트 흉내(SIM)에서는 로컬 사본만 올려 지급 경로를 확인한다.
     · 실제 런타임은 claim_ad_reward RPC(서버 원장 적립) 배포 뒤 PENDING.awaken=false 로 연다. */
  function grantAwaken() {
    var g = game();
    if (!g || !g.state) return false;
    if (!SIM) return false;
    g.state.awakenTicket = nonNeg(g.state.awakenTicket) + 1;
    save();
    return true;
  }

  function grant(kind, opts) {
    opts = opts || {};
    var out = { ok: true, kind: kind };
    var spec = slotSpec(kind) || {};
    if (kind === 'coin') {
      game().addCurrency(spec.amount || COIN_REWARD, 0, 'ad');
      out.coins = spec.amount || COIN_REWARD;
    } else if (kind === 'item') {
      /* 🎁 재료 선택 상자 — opts.choice 로 고른 재료 하나만 지급한다(무작위 없음) */
      var pick = itemReward(opts.choice);
      if (!pick) return { ok: false, kind: kind, reason: 'choice-required' };
      var gave = false;
      try { gave = pick.give(); } catch (e) { gave = false; }
      if (gave === false) return { ok: false, kind: kind, reason: 'unavailable' };
      save();
      out.count = 1;
      out.item = pick.id;
      out.itemName = pick.name;
      out.icon = pick.icon;
    } else if (kind === 'ticket') {
      var ML = MineLink();
      if (!ML || !ML.addBonusTickets) return { ok: false, kind: kind, reason: 'unavailable' };
      var res = ML.addBonusTickets(spec.amount || 1);
      out.count = (res && res.added) || 0;
      out.tickets = res ? res.count : 0;
      out.capped = false;
    } else if (kind === 'rainbow') {
      var ML2 = MineLink();
      if (!ML2 || !ML2.apply) return { ok: false, kind: kind, reason: 'unavailable' };
      ML2.apply([0, 0, 0, 0, spec.amount || 1, 0]);
      out.count = spec.amount || 1;
    } else if (kind === 'starlight') {
      if (!giveMaterials({ gem: spec.amount || 1 })) return { ok: false, kind: kind, reason: 'unavailable' };
      out.count = spec.amount || 1;
    } else if (kind === 'awaken') {
      if (!grantAwaken()) return { ok: false, kind: kind, reason: 'pending' };
      out.count = spec.amount || 1;
    } else if (kind === 'dia') {
      return { ok: false, kind: kind, reason: 'server' };   /* 기기에서는 절대 주지 않는다 */
    }
    /* kind === 'revive' — 효과(⚡+20)는 부르는 쪽(광산 화면)이 직접 준다 */
    mark(kind);
    return out;
  }

  /* 🎫 P3 — 입장권 광고 보상은 서버 단일 풀(mine_tickets)이 진본이다(2026-12-26 라이브).
     로그인 상태면 claim_ad_reward(kind='ticket')로 서버에 먼저 적립하고, 응답의 mineTickets 잔액을 기기 사본에 맞춘다
     (허브의 get_mine_tickets 동기화가 기기 적립만 남은 입장권을 덮어쓰지 않게).
     서버 한도(하루 3회)는 ClawAds.LIMITS.ticket 과 같은 값 · 서버에 못 닿으면 예전처럼 기기 적립으로 내려간다. */
  function canServerTicket() {
    var C = root.ClawCloud, acc = C && C.account;
    return !SIM && !!(C && C.rpcRaw && acc && acc.id && acc.token);
  }
  function ticketAdServer() {
    var C = root.ClawCloud, acc = C.account;
    var cid = 'adtk_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
    return C.rpcRaw('claim_ad_reward', { p_player_id: acc.id, p_token: acc.token, p_claim_id: cid, p_kind: 'ticket' })
      .then(function (r) {
        var d = r && r.ok ? r.data : null;
        if (d && d.ok === true) {
          if (d.duplicate !== true) mark('ticket');
          var bal = Number(d.mineTickets);
          var ML = MineLink();
          if (isFinite(bal) && ML && ML.setTickets) {
            var t = ML.setTickets({ day: (Stages() && Stages().kstDay) ? Stages().kstDay() : undefined, count: bal });
            return { ok: true, kind: 'ticket', count: d.duplicate === true ? 0 : (d.amount || 1), tickets: t ? t.count : bal };
          }
          return { ok: true, kind: 'ticket', count: d.duplicate === true ? 0 : (d.amount || 1), tickets: bal };
        }
        if (d && d.ok === false && d.error === 'limit') return { ok: false, kind: 'ticket', reason: 'daily-limit' };
        return grant('ticket');       /* 서버에 못 닿음 — 기기 적립 폴백 */
      })
      .catch(function () { return grant('ticket'); });
  }

  /* 💗 다이아 — 서버만 개수를 뽑고 적립한다. 답을 못 받으면 같은 번호로 다시 보내서 두 번 받지 않는다 */
  function hasAccount() {
    var C = root.ClawCloud, acc = C && C.account;
    return !!(C && C.rpcRaw && acc && acc.id && acc.token);
  }
  var diaClaim = '', diaOwner = '';   /* 아직 답을 못 받은 번호. 앱을 끄면 사라진다 */
  function diaAdServer(tries) {
    var C = root.ClawCloud, acc = C.account;
    if (diaOwner !== acc.id) { diaClaim = ''; diaOwner = acc.id; }
    diaClaim = diaClaim || 'addia_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
    return C.rpcRaw('claim_ad_reward', { p_player_id: acc.id, p_token: acc.token, p_claim_id: diaClaim, p_kind: 'dia' })
      .catch(function () { return null; })
      .then(function (r) {
        var d = r && r.ok ? r.data : null;
        if (!d) {
          if (tries > 1) return new Promise(function (go) { setTimeout(go, 1500); }).then(function () { return diaAdServer(tries - 1); });
          return { ok: false, kind: 'dia', reason: 'server' };
        }
        diaClaim = '';
        if (d.ok !== true) return { ok: false, kind: 'dia', reason: d.error === 'limit' ? 'daily-limit' : 'server' };
        mark('dia');
        if (root.ClawTools && isFinite(d.dia)) root.ClawTools.dia = Number(d.dia);
        return { ok: true, kind: 'dia', count: d.amount };
      });
  }

  /* 광고를 본 뒤 선택값과 함께 보상을 받는 단일 출구.
     예: claim('item', { choice: 'ore' }) — 나중에 AdMob ID 만 채우면 show() 가 이 함수로 바로 내려온다.
     한도(blockReason)를 다시 확인하고, kind 'item' 은 opts.choice 가 ITEM_REWARDS 에 있어야만 지급한다. */
  function claim(kind, opts) {
    opts = opts || {};
    if (!LIMITS[kind]) return { ok: false, kind: kind, reason: 'unknown-kind' };
    var why = blockReason(kind);
    if (why) return { ok: false, kind: kind, reason: why };
    return grant(kind, opts);
  }

  function show(kind, opts) {
    opts = opts || {};
    if (!LIMITS[kind]) return Promise.resolve({ ok: false, kind: kind, reason: 'unknown-kind' });
    if (kind === 'item' && !itemReward(opts.choice)) return Promise.resolve({ ok: false, kind: kind, reason: 'choice-required' });
    if (busy) return Promise.resolve({ ok: false, kind: kind, reason: 'busy' });
    if (kind === 'dia' && !pendingOf('dia')) {
      if (!hasAccount()) return Promise.resolve({ ok: false, kind: kind, reason: 'login' });   /* 못 받을 광고는 보여 주지 않는다 */
      if (diaClaim && diaOwner === root.ClawCloud.account.id) return diaAdServer(3);   /* 지난번에 본 광고 몫을 먼저 받는다 */
    }
    var why = blockReason(kind);
    if (why) return Promise.resolve({ ok: false, kind: kind, reason: why });
    var st = status();
    if (!st.ready) return Promise.resolve({ ok: false, kind: kind, reason: st.reason });
    if (SIM) {
      if (SIM.reward === false) return Promise.resolve({ ok: false, kind: kind, reason: 'not-earned' });
      var sim = claim(kind, opts);
      if (sim && sim.ok) sim.simulated = true;
      return Promise.resolve(sim);
    }
    busy = true;
    return init()
      .then(function (AdMob) { return playAd(AdMob); })
      .then(function (earned) {
        busy = false;
        if (!earned) return { ok: false, kind: kind, reason: 'not-earned' };
        if (kind === 'ticket' && canServerTicket()) return ticketAdServer();
        if (kind === 'dia') return diaAdServer(3);
        return claim(kind, opts);
      })
      .catch(function (e) {
        busy = false;
        return { ok: false, kind: kind, reason: (e && e.message) || 'error' };
      });
  }

  root.ClawAds = {
    CONFIG: CONFIG,
    FLAGS: FLAGS,
    LIMITS: LIMITS,
    PERIODS: periods(),
    PENDING: PENDING,
    get SHOP_SLOTS() { return shopSlots(); },
    ITEM_REWARDS: ITEM_REWARDS,
    itemReward: itemReward,
    claim: claim,
    COIN_REWARD: COIN_REWARD,
    DAILY_TOTAL_CAP: DAILY_TOTAL_CAP,
    dayKey: dayKey,
    weekKey: weekKey,
    resetIn: resetIn,
    weekResetIn: weekResetIn,
    limit: limit,
    usedCount: usedCount,
    remaining: remaining,
    totalUsed: totalUsed,
    totalLimit: totalLimit,
    totalRemaining: totalRemaining,
    status: status,
    can: can,
    blockReason: blockReason,
    notice: notice,
    configured: configured,
    adFree: adFree,
    setAdFree: setAdFree,
    show: show,
    /* 세이브에 남은 오늘의 광고 기록(읽기용 사본) */
    book: function (now) { return JSON.parse(JSON.stringify(book(now))); },
    /* 개발용 흉내 스위치 — ClawAds.__simulate(false) 로 끈다 */
    __simulate: function (opts) {
      SIM = opts === false ? null : Object.assign({ native: true, reward: true }, opts || {});
      return status();
    },
    __isSimulating: function () { return !!SIM; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
