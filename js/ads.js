/* =========================================================
   ads.js — 📺 보상형 광고 (Google AdMob · Android 앱 전용)
   ---------------------------------------------------------
   · 실제 광고는 Capacitor 안드로이드 앱에서만 부른다.
     웹 브라우저에서는 광고를 부르지 않고 '앱에서 이용할 수 있어요' 안내만 보여 준다.
   · AdMob App ID / 보상형 광고 단위 ID 가 CONFIG 에 아직 비어 있으면
     SDK 를 초기화하지도, 광고를 요청하지도 않는다(정책 위반·오작동 방지).
   · 하루 횟수는 KST(한국 시간) 날짜로 센다. 세이브의 ads 필드에 남겨
     클라우드 세이브로 기기를 옮겨도 같은 날 횟수가 이어진다.
       ads = { day:'YYYY-MM-DD', coin:0, item:0, revive:0 }
   ---------------------------------------------------------
   쓰는 곳
     ClawAds.can(kind)        광고를 지금 볼 수 있는가
     ClawAds.remaining(kind)  오늘 남은 횟수 (0 ~ limit)
     ClawAds.limit(kind)      하루 최대 횟수
     ClawAds.show(kind)       광고 재생 → 끝까지 보면 { ok:true }
     kind: 'coin'(상점 코인 300) · 'item'(상점 기타 재화) · 'revive'(광산 부활)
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

  var LIMITS = { coin: 5, item: 5, revive: 5 };   /* 하루 최대 횟수 */
  var COIN_REWARD = 300;
  var KST = 9 * 3600000;

  /* 기타 재화 — 한 번에 300코인 안팎의 '일반' 재화만.
     무지개 원석·별빛 보석 같은 희귀 재화는 넣지 않는다. */
  var ITEM_REWARDS = [
    { id: 'ticket', name: '기계 초기화 티켓 8장', icon: '🎟️',
      give: function () { game().addCurrency(0, 8, 'ad'); } },
    { id: 'seed', name: '고급 씨앗 1개', icon: '🌱',
      give: function () { return giveSeed(3, 1); } },
    { id: 'material', name: '공방 재료 세트 (나무 5 · 천 4 · 물감 4)', icon: '🧵',
      give: function () { return giveMaterials({ wood: 5, fabric: 4, paint: 4 }); } }
  ];

  function game() { return root.ClawTown && root.ClawTown.game; }
  function state() { var g = game(); return (g && g.state) || null; }
  function engine() { return (root.Capacitor && root.Capacitor.Plugins && root.Capacitor.Plugins.AdMob) || null; }

  /* ---------- 날짜 · 횟수 ---------- */
  function dayKey(now) { return new Date((now || Date.now()) + KST).toISOString().slice(0, 10); }
  /* 다음 자정(KST)까지 남은 ms */
  function resetIn(now) {
    now = now || Date.now();
    var next = (Math.floor((now + KST) / 86400000) + 1) * 86400000 - KST;
    return Math.max(0, next - now);
  }
  /* 오늘의 광고 기록 — 날짜가 바뀌었으면 0으로 새로 시작한다 */
  function book(now) {
    var S = state();
    if (!S) return { day: dayKey(now), coin: 0, item: 0, revive: 0 };
    var day = dayKey(now), a = S.ads;
    if (!a || typeof a !== 'object' || Array.isArray(a) || a.day !== day) {
      a = { day: day, coin: 0, item: 0, revive: 0 };
      S.ads = a;
    }
    ['coin', 'item', 'revive'].forEach(function (k) {
      a[k] = Math.max(0, Math.floor(Number(a[k]) || 0));
    });
    return a;
  }
  function limit(kind) { return LIMITS[kind] || 0; }
  function usedCount(kind, now) { return book(now)[kind] || 0; }
  function remaining(kind, now) {
    if (!LIMITS[kind]) return 0;
    return Math.max(0, LIMITS[kind] - usedCount(kind, now));
  }
  function save() {
    var g = game();
    if (g && g.writeProfile) { try { g.writeProfile(); } catch (e) {} }
  }
  function mark(kind) {
    var a = book();
    a[kind] = (a[kind] || 0) + 1;
    save();
    return a[kind];
  }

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

  function status() {
    if (SIM) {
      var readySim = !!SIM.native && configured();
      return { native: !!SIM.native, plugin: true, configured: configured(), ready: readySim,
        reason: !SIM.native ? 'web' : !configured() ? 'no-config' : 'ready', simulated: true };
    }
    var native = isNative(), plugin = !!engine();
    var ready = native && plugin && configured() && !initFailed;
    var reason = !native ? 'web'
      : !plugin ? 'no-plugin'
      : !configured() ? 'no-config'
      : initFailed ? 'init-failed'
      : 'ready';
    return { native: native, plugin: plugin, configured: configured(), ready: ready, reason: reason };
  }
  function can(kind, now) {
    if (!LIMITS[kind]) return false;
    if (!status().ready) return false;
    return remaining(kind, now) > 0;
  }
  /* 버튼에 적을 안내 — 앱이 아니거나 설정이 없으면 그 이유를 보여 준다 */
  function notice(now) {
    var st = status();
    if (st.reason === 'web') return '앱에서 이용할 수 있어요';
    if (st.reason === 'no-plugin') return '이 기기에서는 광고를 쓸 수 없어요';
    if (st.reason === 'no-config') return '광고 준비 중이에요';
    if (st.reason === 'init-failed') return '광고를 불러오지 못했어요 · 잠시 뒤 다시 시도해 주세요';
    var left = Math.max(remaining('coin', now), remaining('item', now));
    return left > 0 ? '광고를 끝까지 보면 바로 받아요' : '오늘 몫은 다 받았어요 · 내일 00:00 KST';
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

  function grant(kind) {
    var out = { ok: true, kind: kind };
    if (kind === 'coin') {
      game().addCurrency(COIN_REWARD, 0, 'ad');
      out.coins = COIN_REWARD;
    } else if (kind === 'item') {
      var pick = ITEM_REWARDS[Math.floor(Math.random() * ITEM_REWARDS.length)];
      try { pick.give(); } catch (e) {}
      save();
      out.item = pick.id;
      out.itemName = pick.name;
      out.icon = pick.icon;
    }
    /* kind === 'revive' — 효과는 부르는 쪽(광산 화면)이 직접 준다 */
    mark(kind);
    return out;
  }

  function show(kind) {
    if (!LIMITS[kind]) return Promise.resolve({ ok: false, kind: kind, reason: 'unknown-kind' });
    if (busy) return Promise.resolve({ ok: false, kind: kind, reason: 'busy' });
    if (!remaining(kind)) return Promise.resolve({ ok: false, kind: kind, reason: 'daily-limit' });
    var st = status();
    if (!st.ready) return Promise.resolve({ ok: false, kind: kind, reason: st.reason });
    if (SIM) {
      if (SIM.reward === false) return Promise.resolve({ ok: false, kind: kind, reason: 'not-earned' });
      var sim = grant(kind);
      sim.simulated = true;
      return Promise.resolve(sim);
    }
    busy = true;
    return init()
      .then(function (AdMob) { return playAd(AdMob); })
      .then(function (earned) {
        busy = false;
        if (!earned) return { ok: false, kind: kind, reason: 'not-earned' };
        return grant(kind);
      })
      .catch(function (e) {
        busy = false;
        return { ok: false, kind: kind, reason: (e && e.message) || 'error' };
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

  root.ClawAds = {
    CONFIG: CONFIG,
    LIMITS: LIMITS,
    COIN_REWARD: COIN_REWARD,
    ITEM_REWARDS: ITEM_REWARDS,
    dayKey: dayKey,
    resetIn: resetIn,
    limit: limit,
    usedCount: usedCount,
    remaining: remaining,
    status: status,
    can: can,
    notice: notice,
    configured: configured,
    show: show,
    /* 세이브에 남은 오늘의 광고 기록(읽기용 사본) */
    book: function (now) { return Object.assign({}, book(now)); },
    /* 개발용 흉내 스위치 — ClawAds.__simulate(false) 로 끈다 */
    __simulate: function (opts) {
      SIM = opts === false ? null : Object.assign({ native: true, reward: true }, opts || {});
      return status();
    },
    __isSimulating: function () { return !!SIM; }
  };
})(window);
