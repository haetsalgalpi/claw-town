/* =========================================================
   kitchen-core.js — 🌱 내 텃밭 · 요리 상태 계산 (화면·저장 없음)
   ---------------------------------------------------------
   · profile.kitchen 하나에 내 텃밭 밭·식재료 재고를 따로 담는다.
       { v:1, revision, plots:[null|{crop,plantedAt,readyAt}], stock:{식재료ID:개수}, harvests, planted }
   · 모든 변경은 "새 프로필 객체"를 돌려준다 — 원본 profile 이나 하위 객체를 먼저 바꾸지 않는다.
     저장 성공 여부는 부르는 쪽(js/kitchen.js → game.js commitProfile)이 정한다.
   · 작물 ID 와 식재료 ID 는 다르다 (예: milk-squash → milk). 저장 키는 항상 ID.
   · 음식 효과·가격의 정본은 game.js FOOD_MENU 이고, 수치는 kitchen-data.js BALANCE 하나만 본다.
   ========================================================= */
(function (root) {
  'use strict';

  var D = root.KitchenData || (typeof require === 'function' ? require('./kitchen-data.js') : null);

  var K_VERSION = 1;

  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function isNonNegInt(v) { return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0; }
  function isPosNum(v) { return typeof v === 'number' && isFinite(v) && v > 0; }
  function isNonNegNum(v) { return typeof v === 'number' && isFinite(v) && v >= 0; }

  function emptyPlots() {
    var a = [], i;
    for (i = 0; i < D.FIELD_PLOTS; i++) a.push(null);
    return a;
  }
  function freshKitchen() {
    return { v: K_VERSION, revision: 0, plots: emptyPlots(), stock: {}, harvests: 0, planted: 0 };
  }

  /* ---------- 정규화 (기존 저장은 누락 필드만 보완) ---------- */
  function normalizeKitchen(raw) {
    var out = isObj(raw) ? Object.assign({}, raw) : {};
    out.v = K_VERSION;
    out.revision = isNonNegInt(out.revision) ? out.revision : 0;
    var plots = Array.isArray(out.plots) ? out.plots : [];
    var fixed = [];
    var i;
    for (i = 0; i < D.FIELD_PLOTS; i++) {
      var p = plots[i];
      if (isObj(p) && D.cropById(p.crop) && isPosNum(p.plantedAt) && isPosNum(p.readyAt) && p.readyAt >= p.plantedAt) {
        fixed.push({ crop: p.crop, plantedAt: p.plantedAt, readyAt: p.readyAt });
      } else {
        fixed.push(null);
      }
    }
    out.plots = fixed;
    var stock = {};
    if (isObj(out.stock)) {
      Object.keys(out.stock).forEach(function (k) {
        if (!D.ingredientById(k)) return;         /* 알 수 없는 키는 버린다 */
        var v = out.stock[k];
        stock[k] = isNonNegInt(v) ? v : 0;         /* 비정상 값은 0 으로 복구 */
      });
    }
    out.stock = stock;
    out.harvests = isNonNegInt(out.harvests) ? out.harvests : 0;
    out.planted = isNonNegInt(out.planted) ? out.planted : 0;
    return out;
  }

  /* 기존 프로필에 kitchen 이 없으면 빈 밭을 만들어 넣는다. 다른 필드는 건드리지 않는다. */
  function ensureProfile(profile) {
    if (!isObj(profile)) return null;
    if (!isObj(profile.kitchen)) {
      profile.kitchen = freshKitchen();
      return profile.kitchen;
    }
    var norm = normalizeKitchen(profile.kitchen);
    if (JSON.stringify(norm) !== JSON.stringify(profile.kitchen)) profile.kitchen = norm;
    return profile.kitchen;
  }

  function kitchenOf(profile) {
    if (!isObj(profile)) return freshKitchen();
    if (!isObj(profile.kitchen)) return freshKitchen();
    return normalizeKitchen(profile.kitchen);
  }
  function stockOf(profile, ingId) {
    var k = kitchenOf(profile);
    return isNonNegInt(k.stock[ingId]) ? k.stock[ingId] : 0;
  }
  /* 저장된 kitchen 원본이 비정상(음수·NaN·문자·배열)인지 검사 — 거래 직전 차단용 */
  function kitchenHealthy(raw) {
    if (!isObj(raw)) return false;
    /* 예전 4칸 저장(LEGACY_FIELD_PLOTS)은 정규화에서 9칸으로 안전하게 늘린다 — 기존 작물은 그대로 */
    if (!Array.isArray(raw.plots) ||
        (raw.plots.length !== D.FIELD_PLOTS && raw.plots.length !== D.LEGACY_FIELD_PLOTS)) return false;
    if (!isObj(raw.stock)) return false;
    if (!isNonNegInt(raw.revision)) return false;
    var ok = true;
    Object.keys(raw.stock).forEach(function (k) {
      if (!D.ingredientById(k) || !isNonNegInt(raw.stock[k])) ok = false;
    });
    raw.plots.forEach(function (p) {
      if (p === null) return;
      if (!isObj(p) || !D.cropById(p.crop) || !isPosNum(p.plantedAt) || !isPosNum(p.readyAt)) ok = false;
    });
    return ok;
  }
  function profileCoinsHealthy(profile) {
    return isObj(profile) && isNonNegInt(profile.coins) &&
      (profile.coinsSpent === undefined || isNonNegInt(profile.coinsSpent)) &&
      (profile.peakCoins === undefined || isNonNegInt(profile.peakCoins));
  }

  function stageOf(plot, now) {
    if (!plot) return 'empty';
    return now >= plot.readyAt ? 'mature' : 'young';
  }
  function remainMs(plot, now) {
    return plot ? Math.max(0, plot.readyAt - now) : 0;
  }

  /* ---------- 파종 ---------- */
  function plant(profile, plotIndex, cropId, now) {
    if (!isObj(profile)) return { ok: false, code: 'invalid_state' };
    if (!isPosNum(now)) return { ok: false, code: 'invalid_state' };
    var crop = D.cropById(cropId);
    if (!crop) return { ok: false, code: 'unknown_crop' };
    var idx = Math.floor(Number(plotIndex));
    if (!(idx >= 0 && idx < D.FIELD_PLOTS)) return { ok: false, code: 'bad_plot' };
    if (!isObj(profile.kitchen) || !kitchenHealthy(profile.kitchen) || !profileCoinsHealthy(profile)) {
      return { ok: false, code: 'invalid_state' };
    }
    var k = kitchenOf(profile);
    if (k.plots[idx]) return { ok: false, code: 'occupied' };
    var cfg = D.cropCfg(cropId);
    if (cfg.unlock != null) {
      /* 해금 조건이 생기면 여기서 판정 — 개발값은 unlock:null 이라 막지 않는다 */
      return { ok: false, code: 'locked' };
    }
    if (!isNonNegInt(cfg.seedCost)) return { ok: false, code: 'invalid_state' };
    if (profile.coins < cfg.seedCost) return { ok: false, code: 'insufficient_coins' };
    var nextK = clone(k);
    nextK.plots[idx] = { crop: cropId, plantedAt: now, readyAt: now + cfg.growMs };
    nextK.planted = k.planted + 1;
    nextK.revision = k.revision + 1;
    var spent = profile.coinsSpent === undefined ? 0 : profile.coinsSpent;
    var peak = profile.peakCoins === undefined ? 0 : profile.peakCoins;
    var next = Object.assign({}, profile, {
      coins: profile.coins - cfg.seedCost,
      coinsSpent: spent + cfg.seedCost,
      peakCoins: Math.max(peak, profile.coins),
      kitchen: nextK
    });
    return { ok: true, code: 'ok', next: next, cost: cfg.seedCost, crop: cropId, plotIndex: idx, cropName: crop.ko, ingredient: crop.ingredient };
  }

  /* ---------- 수확 (밭 비우기 + 재고 증가를 한 번에) ---------- */
  function harvest(profile, plotIndex, now) {
    if (!isObj(profile)) return { ok: false, code: 'invalid_state' };
    if (!isPosNum(now)) return { ok: false, code: 'invalid_state' };
    var idx = Math.floor(Number(plotIndex));
    if (!(idx >= 0 && idx < D.FIELD_PLOTS)) return { ok: false, code: 'bad_plot' };
    if (!isObj(profile.kitchen) || !kitchenHealthy(profile.kitchen)) return { ok: false, code: 'invalid_state' };
    var k = kitchenOf(profile);
    var p = k.plots[idx];
    if (!p) return { ok: false, code: 'empty' };
    if (now < p.readyAt) return { ok: false, code: 'not_ready', remainMs: p.readyAt - now };
    var crop = D.cropById(p.crop);
    if (!crop) return { ok: false, code: 'unknown_crop' };
    var ing = crop.ingredient;
    var have = k.stock[ing] === undefined ? 0 : k.stock[ing];
    if (!isNonNegInt(have)) return { ok: false, code: 'invalid_state' };
    var qty = D.yieldOf(p.crop);
    if (!isNonNegInt(qty) || qty < 1) return { ok: false, code: 'invalid_state' };
    var nextK = clone(k);
    nextK.plots[idx] = null;
    nextK.stock[ing] = have + qty;
    nextK.harvests = k.harvests + 1;
    nextK.revision = k.revision + 1;
    var next = Object.assign({}, profile, { kitchen: nextK });
    return { ok: true, code: 'ok', next: next, crop: p.crop, cropName: crop.ko, ingredient: ing, qty: qty, plotIndex: idx };
  }

  /* ---------- 진행 중인 음식 버프 ---------- */
  function buffState(profile, now) {
    var b = profile && profile.foodBuff;
    if (!isObj(b)) return null;
    if (typeof b.startedAt !== 'number' || typeof b.expiresAt !== 'number') return null;
    if (!(b.startedAt <= now && b.expiresAt > now)) return null;
    return { id: b.id, effect: b.effect, value: b.value, startedAt: b.startedAt, expiresAt: b.expiresAt, remainMs: b.expiresAt - now };
  }
  function buffNotice(currentId, newId) {
    if (!currentId) return 'none';
    return currentId === newId ? 'refresh' : 'replace';
  }

  /* ---------- 요리 가능 여부 ---------- */
  function cookStatus(profile, dishId, now) {
    var recipe = D.recipeById(dishId);
    if (!recipe) return { ok: false, code: 'unknown_dish' };
    var needs = D.dishIngredients(dishId);
    var k = kitchenOf(profile);
    var invalid = !isObj(profile) || !isObj(profile.kitchen) || !kitchenHealthy(profile.kitchen) || !profileCoinsHealthy(profile);
    var ingredients = needs.map(function (n) {
      var have = isNonNegInt(k.stock[n.id]) ? k.stock[n.id] : 0;
      return { id: n.id, qty: n.qty, have: have, short: Math.max(0, n.qty - have), ok: have >= n.qty, crop: n.crop };
    });
    var missing = ingredients.filter(function (x) { return !x.ok; });
    var cost = D.dishCost(dishId);
    var coinsOk = cost != null && isNonNegInt(profile && profile.coins) && profile.coins >= cost;
    var buff = buffState(profile, now);
    var relation = buffNotice(buff && buff.id, dishId);
    return {
      ok: true, dishId: dishId, recipe: recipe, ingredients: ingredients, missing: missing,
      cost: cost, coinsOk: coinsOk, invalid: invalid,
      canCook: !invalid && cost != null && coinsOk && missing.length === 0,
      buff: buff, relation: relation, buffMs: D.buffMs()
    };
  }

  /* ---------- 조리 세션 (한 세션 = 한 번만 소비) ---------- */
  function beginCook(profile, dish, now, token) {
    if (!isObj(dish) || !dish.id || !D.recipeById(dish.id)) return { ok: false, code: 'unknown_dish' };
    if (!isPosNum(now)) return { ok: false, code: 'invalid_state' };
    if (!isObj(profile) || !isObj(profile.kitchen) || !kitchenHealthy(profile.kitchen)) return { ok: false, code: 'invalid_state' };
    if (!profileCoinsHealthy(profile)) return { ok: false, code: 'invalid_state' };
    if (typeof dish.effect !== 'string' || !dish.effect) return { ok: false, code: 'invalid_state' };
    if (typeof dish.value !== 'number' || !isFinite(dish.value)) return { ok: false, code: 'invalid_state' };
    var st = cookStatus(profile, dish.id, now);
    if (!st.ok) return { ok: false, code: st.code };
    if (st.missing.length) return { ok: false, code: 'missing_ingredient', missing: st.missing };
    if (st.cost == null) return { ok: false, code: 'invalid_state' };
    if (!st.coinsOk) return { ok: false, code: 'insufficient_coins' };
    var k = kitchenOf(profile);
    var needed = {};
    st.ingredients.forEach(function (x) { needed[x.id] = x.have; });
    var session = {
      token: token || ('kc-' + Math.floor(now) + '-' + Math.floor(Math.random() * 1e9)),
      dishId: dish.id, effect: dish.effect, value: dish.value,
      status: 'cooking', startedAt: now,
      base: {
        coins: profile.coins,
        coinsSpent: profile.coinsSpent === undefined ? 0 : profile.coinsSpent,
        kitchenRevision: k.revision,
        foodBuffStartedAt: (profile.foodBuff && profile.foodBuff.startedAt) || 0,
        stock: needed
      }
    };
    return { ok: true, code: 'ok', session: session };
  }

  function cancelCook(session) {
    if (!session) return false;
    if (session.status !== 'cooking') return false;
    session.status = 'cancelled';
    return true;
  }

  /* 완성 확정 — 재료·코인·버프를 최신 프로필에서 다시 검증하고 새 프로필을 만든다.
     session 은 성공하는 순간 'done' 으로 바뀌어 같은 세션으로 두 번 결제할 수 없다. */
  function finishCook(session, profile, now, opt) {
    opt = opt || {};
    if (!session) return { ok: false, code: 'no_session' };
    if (session.status !== 'cooking') {
      return { ok: false, code: session.status === 'done' ? 'session_used' : 'session_cancelled' };
    }
    if (!isPosNum(now)) return { ok: false, code: 'invalid_state' };
    var dishId = session.dishId;
    if (!D.recipeById(dishId)) return { ok: false, code: 'unknown_dish' };
    if (!isObj(profile) || !isObj(profile.kitchen) || !kitchenHealthy(profile.kitchen)) return { ok: false, code: 'invalid_state' };
    if (!profileCoinsHealthy(profile)) return { ok: false, code: 'invalid_state' };
    var k = kitchenOf(profile);
    var needs = D.dishIngredients(dishId);
    var short = [];
    for (var i = 0; i < needs.length; i++) {
      var n = needs[i], have = k.stock[n.id] === undefined ? 0 : k.stock[n.id];
      if (!isNonNegInt(have)) return { ok: false, code: 'invalid_state' };
      if (have < n.qty) short.push({ id: n.id, qty: n.qty, have: have });
    }
    if (short.length) return { ok: false, code: 'missing_ingredient', missing: short };
    var cost = D.dishCost(dishId);
    if (!isNonNegInt(cost)) return { ok: false, code: 'invalid_state' };
    if (profile.coins < cost) return { ok: false, code: 'insufficient_coins' };

    var prevBuff = buffState(profile, now);
    var relation = buffNotice(prevBuff && prevBuff.id, dishId);
    var buffMs = D.buffMs();
    var nextK = clone(k);
    needs.forEach(function (n) { nextK.stock[n.id] = nextK.stock[n.id] - n.qty; });
    nextK.revision = k.revision + 1;
    var spent = profile.coinsSpent === undefined ? 0 : profile.coinsSpent;
    var peak = profile.peakCoins === undefined ? 0 : profile.peakCoins;
    var next = Object.assign({}, profile, {
      coins: profile.coins - cost,
      coinsSpent: spent + cost,
      peakCoins: Math.max(peak, profile.coins),
      buff: null,
      foodBuff: {
        id: dishId,
        effect: session.effect,
        value: session.value,
        startedAt: now,
        expiresAt: now + buffMs
      },
      kitchen: nextK
    });
    /* 마법의 정원 성장 효과 연동 — garden.js 가 next.garden 을 깊은 복사해 반영한다 */
    if (typeof opt.foodGrowth === 'function') {
      try { opt.foodGrowth(next, now); } catch (e) { return { ok: false, code: 'invalid_state' }; }
    }
    /* 여기서 소비 확정 — 저장 실패·충돌이어도 같은 세션을 다시 쓸 수 없다 */
    session.status = 'done';
    session.finishedAt = now;
    return {
      ok: true, code: 'ok', next: next,
      result: {
        dishId: dishId, cost: cost, buffMs: buffMs,
        startedAt: now, expiresAt: now + buffMs, relation: relation, prevBuffId: prevBuff ? prevBuff.id : null,
        ingredientsUsed: needs.map(function (n) { return { id: n.id, qty: n.qty }; })
      }
    };
  }

  /* 저장소(다른 탭·기기)와 지금 메모리 상태가 어긋났는지 — 덮어쓰기 전에 확인한다 */
  function isStale(live, saved, session) {
    if (!isObj(live)) return true;
    if (isObj(saved)) {
      if (saved.coins !== live.coins) return true;
      var sk = (saved.kitchen && isNonNegInt(saved.kitchen.revision)) ? saved.kitchen.revision : 0;
      var lk = (live.kitchen && isNonNegInt(live.kitchen.revision)) ? live.kitchen.revision : 0;
      if (sk !== lk) return true;
      var sf = (saved.foodBuff && saved.foodBuff.startedAt) || 0;
      var lf = (live.foodBuff && live.foodBuff.startedAt) || 0;
      if (sf !== lf) return true;
    }
    if (session && session.base) {
      var liveRev = (live.kitchen && isNonNegInt(live.kitchen.revision)) ? live.kitchen.revision : -1;
      if (live.coins !== session.base.coins) return true;
      if (liveRev !== session.base.kitchenRevision) return true;
      if (((live.foodBuff && live.foodBuff.startedAt) || 0) !== session.base.foodBuffStartedAt) return true;
    }
    return false;
  }

  var KitchenCore = {
    VERSION: K_VERSION,
    freshKitchen: freshKitchen, emptyPlots: emptyPlots,
    normalizeKitchen: normalizeKitchen, ensureProfile: ensureProfile, kitchenOf: kitchenOf,
    stockOf: stockOf, kitchenHealthy: kitchenHealthy, profileCoinsHealthy: profileCoinsHealthy,
    isNonNegInt: isNonNegInt,
    stageOf: stageOf, remainMs: remainMs,
    plant: plant, harvest: harvest,
    buffState: buffState, buffNotice: buffNotice, cookStatus: cookStatus,
    beginCook: beginCook, cancelCook: cancelCook, finishCook: finishCook,
    isStale: isStale
  };

  root.KitchenCore = KitchenCore;
  root.ClawKitchenCore = KitchenCore;
  if (typeof module !== 'undefined' && module.exports) module.exports = KitchenCore;
})(typeof window !== 'undefined' ? window : globalThis);
