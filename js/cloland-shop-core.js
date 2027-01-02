/* 클로랜드 기념품점 시험판 — 규칙과 계산만 있다. 화면·저장·실제 게임 재화와 닿지 않는다.
   상태는 통째로 JSON 저장이 되고, 시간은 step(state, ms) 로 넘겨준 만큼만 흐른다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cloland-shop-config.js'));
  else root.ClolandShopCore = factory(root.ClolandShopConfig);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  var MAX = C.maxLevel, STANDS = ['shelf', 'round', 'glass'], P = {};
  C.products.forEach(function (p) { P[p.id] = p; });
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function table(rows, lv) { var v = rows[0][1]; rows.forEach(function (r) { if (lv >= r[0]) v = r[1]; }); return v; }
  function lerp(a, b, lv) { return a + (b - a) * (lv - 1) / (MAX - 1); }
  function no(error, extra) { return Object.assign({ ok: false, error: error }, extra); }
  var YES = { ok: true };

  /* 상태에 든 씨앗으로만 뽑아 같은 씨앗이면 같은 손님이 온다 */
  function rnd(s) {
    s.rng = (s.rng + 0x6D2B79F5) | 0;
    var t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function rint(s, a, b) { return a + Math.floor(rnd(s) * (b - a + 1)); }
  function pick(s, list, weight) {
    var sum = 0; list.forEach(function (x) { sum += weight(x); });
    var r = rnd(s) * sum;
    for (var i = 0; i < list.length; i++) { r -= weight(list[i]); if (r < 0) return list[i]; }
    return list[list.length - 1];
  }

  /* ---------- 가격 ---------- */
  function matValue(id) {
    var m = C.mats[id];
    return { sell: m.sell == null ? m.buy * C.noSellRate : m.sell, buy: m.buy == null ? m.sell * C.noBuyRate : m.buy };
  }
  function priceBase(id) {
    var sell = 0, buy = 0;
    Object.keys(P[id].mats).forEach(function (k) { var v = matValue(k); sell += v.sell * P[id].mats[k]; buy += v.buy * P[id].mats[k]; });
    var shop = Math.ceil(buy) - 1, top = Math.floor(buy * C.profitCap), cost = Math.max(1, Math.round(sell * C.costShare));
    var first = Math.min(shop, Math.max(Math.floor(sell) + 1, Math.round(sell + (buy - sell) * C.baseShare)));
    return { sell: sell, buy: buy, cost: cost, first: first, top: top };
  }
  function benchCost(s, id) { return craftCost(id, s.furn.bench); }
  /* 레벨마다 조금씩이라도 오르도록 가격은 소수 둘째 자리까지 쓰고, 주고받을 때 남는 소수는 carry 로 모은다 */
  function cent(v) { return Math.round(v * 100) / 100; }
  function craftCost(id, benchLv) { var b = priceBase(id); return cent(b.cost - Math.min(b.top - b.first, b.cost * lerp(0, C.discountMax, benchLv))); }
  function whole(s, key, v) { var f = s.frac || (s.frac = {}), t = cent((f[key] || 0) + v), n = Math.floor(t + 1e-9); f[key] = cent(t - n); return n; }
  function priceAt(id, lv) {
    var b = priceBase(id), room = Math.max(0, b.top - b.first - (b.cost - craftCost(id, MAX)));
    return cent(b.cost + b.first + lerp(0, room, lv));
  }
  /* 황수정 귀걸이 — 재료를 팔 때와 같은 % 만큼 이익 쪽에만 더 붙는다. lv 를 넘기면 그 레벨의 값 */
  function price(s, id, lv) { var v = priceAt(id, lv || s.prod[id] || 1); return cent(v + (v - priceBase(id).cost) * Math.max(0, Math.min(C.bonusCap, +s.bonus || 0)) / 100); }
  function upgradeCost(kind, lv) { var u = C.upgradeCost[kind]; return Math.round(u.base + u.rate * Math.pow(lv, 1.5)); }

  /* ---------- 성장 ---------- */
  function fameNeed(f) { return C.fameNeed.base + C.fameNeed.step * f; }
  function fameOf(sat) { var f = 1; while (f < MAX && sat >= fameNeed(f)) { sat -= fameNeed(f); f++; } return { level: f, into: sat, need: f < MAX ? fameNeed(f) : 0 }; }
  function satFor(f) { var t = 0; for (var i = 1; i < f; i++) t += fameNeed(i); return t; }
  function fame(s) { return fameOf(s.sat).level; }
  function hasFurn(s, id) { return fame(s) >= C.furniture[id].fame; }
  function hasProduct(s, id) { return !!P[id] && fame(s) >= P[id].fame; }
  function slotCap(s, stand) { return table(C.slotCap, s.furn[stand]); }
  function batch(s) { return table(C.craft.batch, s.furn.bench); }
  function hours(s) {
    var list = C.hours.filter(function (h) { return s.furn.clock >= h[0]; }).map(function (h) { return h[1]; }), most = Math.round(lerp(C.hours[0][1], C.clockMax, s.furn.clock));
    if (most > list[list.length - 1]) list.push(most);
    return list;
  }
  function visitorMean(s) { return (lerp(C.visitors.lv1[0], C.visitors.lv50[0], s.furn.door) + lerp(C.visitors.lv1[1], C.visitors.lv50[1], s.furn.door)) / 2; }
  function visitorRange(s, sec) {
    return [0, 1].map(function (i) { return Math.round(Math.round(lerp(C.visitors.lv1[i], C.visitors.lv50[i], s.furn.door)) * sec / C.visitors.perSec); });
  }
  function satOf(s, id, stand) {
    var sum = 0; Object.keys(s.furn).forEach(function (k) { sum += s.furn[k] - 1; });
    return P[id].sat * (1 + sum * C.furnitureSatPerLevel) * (1 + lerp(0, C.wallSatMax, s.furn.wall) + (stand === 'glass' ? lerp(0, C.glassSatMax, s.furn.glass) : stand === 'shelf' ? lerp(0, C.shelfSatMax, s.furn.shelf) : 0));
  }
  function staffMs(s) { return lerp(C.staff.slowMs, C.staff.fastMs, s.furn.counter); }
  // Test economy: current levels 1–9, 10–19, 20–29, 30–39, 40–49.
  var parts = {
    door: { wood: 3, ore: 2 }, clock: { ore: 3, wood: 1 },
    shelf: { wood: 3, paint: 1 }, round: { wood: 2, cloth: 2 },
    glass: { ore: 4, paint: 1 }, bench: { wood: 3, ore: 3 },
    counter: { wood: 2, ore: 2 }, floor: { ore: 4, wood: 2 },
    wall: { cloth: 3, paint: 2 }
  };
  // Keyed by destination level. Preserve the cumulative cost at each ten-level milestone.
  var facilityFees = {10:12,15:12,20:13,25:22,30:23,35:35,40:35,45:54,50:54};
  var productFees = {10:4,20:6,30:10,40:15,50:20};
  function receiptQuote(s, fees, lv) {
    var held = s.supply && s.supply.receipts;
    return {have:Number.isSafeInteger(held) && held >= 0 ? held : 0, receipts:fees[lv+1] || 0};
  }
  function productReceipts(s,id) { return receiptQuote(s,productFees,s.prod[id] || 1); }
  function furnitureQuote(s, id) {
    var lv = s.furn[id], tier = 1 + Math.floor(lv / 10);
    var coins = upgradeCost('furniture', lv);
    var fee = receiptQuote(s,facilityFees,lv), have = fee.have;
    var mats = {}, lack = {};
    Object.keys(parts[id]).forEach(function (key) {
      var need = parts[id][key] * tier, count = s.mats[key];
      mats[key] = need;
      if (!Number.isSafeInteger(count) || count < need) lack[key] = need - (Number.isSafeInteger(count) ? count : 0);
    });
    var check = !hasFurn(s,id) ? no('locked') : lv >= MAX ? no('max') :
      s.coins < coins ? no('coins',{need:coins-s.coins}) :
      have < fee.receipts ? no('receipts',{need:fee.receipts-have}) :
      Object.keys(lack).length ? no('mats',{lack:lack}) : YES;
    return {coins:coins, receipts:fee.receipts, have:have, mats:mats, check:check};
  }
  function upgradeFurniture(s, id) {
    var bill = furnitureQuote(s,id);
    if (!bill.check.ok) return bill.check;
    s.coins -= bill.coins;
    if (bill.receipts) s.supply.receipts -= bill.receipts;
    Object.keys(bill.mats).forEach(function (key) { s.mats[key] -= bill.mats[key]; });
    s.furn[id]++;
    return YES;
  }
  function upgradeProduct(s, id) {
    if (!hasProduct(s, id)) return no('locked');
    var lv = s.prod[id] || 1; if (lv >= MAX) return no('max');
    var c = upgradeCost('product', lv); if (s.coins < c) return no('coins', { need: c - s.coins });
    var fee = productReceipts(s,id);
    if (fee.have < fee.receipts) return no('receipts',{need:fee.receipts-fee.have});
    if (fee.receipts) s.supply.receipts -= fee.receipts;
    s.coins -= c; s.prod[id] = lv + 1; return YES;
  }
  function skins(s, id) { return Math.floor(s.furn[id] / C.skinEvery); }
  function setSkin(s, id, n) { if (n < 0 || n > skins(s, id)) return no('locked'); s.skin[id] = n; return YES; }

  /* ---------- 창고·제작·진열 ---------- */
  function keyOf(id, doll) { return P[id] && P[id].doll ? id + ':' + doll : id; }
  function productOf(key) { return P[String(key).split(':')[0]]; }
  function stored(s) { var n = 0; Object.keys(s.stock).forEach(function (k) { n += s.stock[k]; }); return n + (s.craft ? s.craft.n : 0); }
  function craftMax(s, id) {
    var c = benchCost(s, id), n = Math.min(batch(s), C.warehouse - stored(s), Math.floor((s.coins + 1e-9) / c));
    Object.keys(P[id].mats).forEach(function (k) { n = Math.min(n, Math.floor((s.mats[k] || 0) / P[id].mats[k])); });
    return Math.max(0, n);
  }
  function craft(s, id, doll, n) {
    if (!hasProduct(s, id)) return no('locked');
    if (s.craft) return no('busy');
    if (s.phase !== 'prep' && !C.craft.whileOpen) return no('open');
    if (!(n >= 1) || n !== Math.floor(n) || n > batch(s)) return no('batch');
    if (P[id].doll && !C.dolls.some(function (d) { return d[0] === doll; })) return no('doll');
    if (stored(s) + n > C.warehouse) return no('full');
    var lack = {}, c = benchCost(s, id) * n;
    Object.keys(P[id].mats).forEach(function (k) { var d = P[id].mats[k] * n - (s.mats[k] || 0); if (d > 0) lack[k] = d; });
    if (Object.keys(lack).length) return no('mats', { lack: lack });
    if (s.coins < c) return no('coins', { need: Math.ceil(c - s.coins) });
    Object.keys(P[id].mats).forEach(function (k) { s.mats[k] -= P[id].mats[k] * n; });
    c = whole(s, 'cost', c);
    s.coins -= c; s.costToday += c;
    s.craft = { key: keyOf(id, doll), n: n, left: C.craft.sec * 1000 };
    return YES;
  }
  /* 제작대를 누를 때마다 남은 시간이 줄어든다 */
  function hurry(s) { if (!s.craft) return no('none'); s.craft.left = Math.max(0, s.craft.left - C.craft.tapMs); return YES; }
  function slotAt(s, stand, i) { return s.stands[stand] && i >= 0 && i < s.stands[stand].length ? s.stands[stand][i] : undefined; }
  function fillMax(s, stand, i, key) {
    var a = slotAt(s, stand, i); if (a === undefined || !hasFurn(s, stand)) return 0;
    if (a && a.key !== key) return 0;
    return Math.max(0, Math.min(s.stock[key] || 0, slotCap(s, stand) - (a ? a.n - a.held : 0)));  /* 손님이 들고 있는 몫은 자리를 차지하지 않는다 */
  }
  function fill(s, stand, i, key, n) {
    var a = slotAt(s, stand, i);
    if (a === undefined || !hasFurn(s, stand)) return no('locked');
    if (a && a.key !== key) return no('mixed');
    if (!(n >= 1) || n !== Math.floor(n) || n > fillMax(s, stand, i, key)) return no('amount');
    s.stock[key] -= n; if (!s.stock[key]) delete s.stock[key];
    if (a) a.n += n; else s.stands[stand][i] = { key: key, n: n, held: 0 };
    (s.last || (s.last = {}))[stand + i] = key;
    return YES;
  }
  /* 이 칸에 있던(마지막으로 놓은) 상품 */
  function lastKey(s, stand, i) { var a = slotAt(s, stand, i); return a ? a.key : s.last && s.last[stand + i] || null; }
  /* 있던 상품으로 가득 채운다. 채운 수를 돌려준다 */
  function refill(s, stand, i) { var k = lastKey(s, stand, i), n = k ? fillMax(s, stand, i, k) : 0; return n && fill(s, stand, i, k, n).ok ? n : 0; }
  /* 열린 진열대 전부 — 가장 많이 빈 칸부터 채운다 */
  function refillAll(s) {
    var list = [], sum = 0;
    STANDS.forEach(function (d) { if (hasFurn(s, d)) s.stands[d].forEach(function (a, i) { list.push([slotCap(s, d) - (a ? a.n - a.held : 0), d, i]); }); });
    list.sort(function (a, b) { return b[0] - a[0]; }).forEach(function (x) { sum += refill(s, x[1], x[2]); });
    return sum;
  }
  /* 상품을 칸에 놓는다. 다른 상품이 있으면 창고로 빼고 바꾼다 */
  function put(s, stand, i, key) {
    var a = slotAt(s, stand, i);
    if (a === undefined || !hasFurn(s, stand)) return no('locked');
    if (!s.stock[key]) return no('none');
    if (a && a.key !== key) {
      if (a.held) return no('held');
      if (stored(s) + a.n - Math.min(s.stock[key], slotCap(s, stand)) > C.warehouse) return no('full');
      s.stock[a.key] = (s.stock[a.key] || 0) + a.n; s.stands[stand][i] = null;
    }
    var n = fillMax(s, stand, i, key); return n ? fill(s, stand, i, key, n) : no('filled');
  }
  /* 손님이 맡아 둔 몫은 회수하지 못한다 */
  function takeBack(s, stand, i) {
    var a = slotAt(s, stand, i); if (!a) return no('empty');
    var n = a.n - a.held; if (n < 1) return no('held');
    if (stored(s) + n > C.warehouse) return no('full');
    s.stock[a.key] = (s.stock[a.key] || 0) + n; a.n -= n;
    if (!a.n) s.stands[stand][i] = null;
    if (s.last) delete s.last[stand + i];
    return { ok: true, n: n };
  }
  function shown(s) { var n = 0; STANDS.forEach(function (d) { s.stands[d].forEach(function (a) { if (a) n += a.n; }); }); return n; }
  function capacity(s) { return STANDS.reduce(function (t, d) { return t + (hasFurn(s, d) ? C.furniture[d].slots * slotCap(s, d) : 0); }, 0); }

  /* ---------- 매장 동선 (배경 1350×440 좌표) ----------
     한 방향으로만 돈다: 문 → 안쪽 길(오른쪽) → 매대 앞 → 오른쪽 끝 → 줄 또는 앞쪽 나가는 길(왼쪽) → 문.
     길마다 앞뒤로 25 넘게 떨어져 있고, 매대 앞에는 한 자리에 한 명만 선다. */
  var SPOT = {
    enter: [155, 276], exit: [105, 276], lane: 320, front: 386, line: 412, out: 437, pay: 505, turn: 1205,
    stands: { window: { xs: [440, 488, 536], y: 286, lane: 320, at: 392 }, shelf: { xs: [586, 634, 682, 730, 778], y: 286, lane: 320, at: 545 }, round: { xs: [897, 945, 993], y: 352, lane: 386, at: 845 }, glass: { xs: [1060, 1108, 1156], y: 352, lane: 386, at: 1026 } }
  };
  function queueSpot(i) { return [SPOT.pay + i * 41, SPOT.line]; }

  /* ---------- 영업 ---------- */
  function newDay() { return { visits: 0, buyers: 0, sold: 0, missed: 0, direct: 0, staff: 0, staffCost: 0, sat: 0, maxQueue: 0, maxInside: 0, maxWait: 0, noEntry: 0, byItem: {}, soldOut: {}, fills: 0, overMs: 0 }; }
  function openShop(s, sec) {
    if (s.phase !== 'prep') return no('open');
    if (hours(s).indexOf(sec) < 0) return no('locked');
    if (!shown(s)) return no('empty');
    var r = visitorRange(s, sec), mean = visitorMean(s) * sec / C.visitors.perSec, total = Math.max(r[0], Math.min(r[1], Math.floor(mean + (rnd(s) - 0.5) * (r[1] - r[0]) + rnd(s)))), ms = sec * 1000, span = ms - C.lastEntryMs, plan = [], groups = [];
    for (var left = total; left > 0;) { var g = Math.min(left, rint(s, C.group[0], C.group[1])); groups.push(g); left -= g; }
    groups.forEach(function (g, i) {
      var at = i ? Math.round((i + rnd(s) * 0.7) / groups.length * span * 0.96) : 600;
      for (var j = 0; j < g; j++) plan.push(at);
    });
    s.phase = 'open'; s.left = ms; s.sec = sec; s.at = 0; s.plan = plan; s.wait = 0; s.gap = 0; s.guests = []; s.line = []; s.till = 0;
    s.day++; s.today = newDay(); s.today.planned = total;
    return { ok: true, planned: total };
  }
  function openSlots(s, stand) {
    var out = [];
    (stand ? [stand] : STANDS).forEach(function (d) { if (hasFurn(s, d)) s.stands[d].forEach(function (a, i) { if (a && a.n > a.held) out.push({ stand: d, i: i, a: a }); }); });
    return out;
  }
  function liking(g, a) { var t = C.tastes[g.who], c = productOf(a.key).cat; return c === t[0] ? C.taste.main : c === t[1] ? C.taste.sub : C.taste.other; }
  function enter(s) {
    /* 매장 안에 이미 있는 주민은 빼고 고른다 */
    var free = C.tastes.map(function (x, i) { return i; }).filter(function (i) { return !s.guests.some(function (g) { return g.who === i; }); });
    var who = free.length ? free[rint(s, 0, free.length - 1)] : rint(s, 0, C.tastes.length - 1), r = rnd(s), want = 0;
    for (var acc = C.want[0]; want < 3 && r >= acc;) acc += C.want[++want];
    var g = { id: ++s.nextGuest, who: who, x: SPOT.enter[0], y: SPOT.enter[1], want: want, cart: [], mode: 'walk', path: [], hold: 0, face: 'front', dir: 1, look: null };
    /* 관심 매대 1~2곳 — 좋아하는 상품이 있는 곳에 더 자주 간다 */
    var stands = STANDS.filter(function (d) { return hasFurn(s, d); }), stops = [], n = Math.min(stands.length, rint(s, 1, 2));
    while (stops.length < n) {
      var d = pick(s, stands.filter(function (x) { return stops.indexOf(x) < 0; }), function (x) {
        return 1 + s.stands[x].reduce(function (t, a) { return t + (a && a.n > a.held ? liking(g, a) : 0); }, 0);
      });
      stops.push(d);
    }
    var path = [[178, SPOT.lane]];
    if (rnd(s) < C.windowLook) path.push([SPOT.stands.window.at, SPOT.lane, 'window']);
    if (stops.indexOf('shelf') >= 0) path.push([SPOT.stands.shelf.at, SPOT.lane, 'shelf']);
    path.push([800, SPOT.lane], [830, SPOT.front]);
    ['round', 'glass'].forEach(function (d) { if (stops.indexOf(d) >= 0) path.push([SPOT.stands[d].at, SPOT.front, d]); });
    path.push([SPOT.turn, SPOT.front, 'end']);
    g.path = path;
    s.guests.push(g); s.today.visits++;
    s.today.maxInside = Math.max(s.today.maxInside, s.guests.length);
  }
  /* 매대에 다다르면 빈자리로 간다. 자리가 다 차 있으면 지나가며 고른다 */
  function approach(s, g, stand) {
    var d = SPOT.stands[stand], free = d.xs.map(function (x, i) { return i; }).filter(function (i) { return !s.guests.some(function (h) { return h.spot === stand + i; }); });
    if (!free.length) return stand === 'window' ? undefined : browse(s, g, stand);
    var i = free[rint(s, 0, free.length - 1)];
    g.spot = stand + i;
    var more = free.filter(function (k) { return k > i; }), steps = [[d.xs[i], d.lane], [d.xs[i], d.y, stand === 'window' ? 'gaze' : 'look:' + stand], [d.xs[i], d.lane, 'free']];
    if (more.length && rnd(s) < C.lookAgain) { var m = more[rint(s, 0, more.length - 1)]; steps.push([d.xs[m] - 1, d.lane, 'again:' + stand + ':' + m]); }
    g.path = steps.concat(g.path);
  }
  function again(s, g, a) {
    var d = SPOT.stands[a[1]], x = d.xs[+a[2]], spot = a[1] + a[2];
    if (s.guests.some(function (h) { return h.spot === spot; })) return;
    g.spot = spot; g.path.unshift([x, d.lane], [x, d.y, 'gaze'], [x, d.lane, 'free']);
  }
  /* 매대 앞에서 고른다 — 아직 맡아 두지는 않는다 */
  function browse(s, g, stand) {
    var last = !g.path.some(function (p) { return STANDS.indexOf(p[2]) >= 0; }), need = g.want - g.cart.length;
    if (stand === 'round' && g.want > 0 && g.want < 3 && rnd(s) < lerp(0, C.roundBonusMax, s.furn.round)) { g.want++; need++; }
    var n = last ? need : Math.ceil(need / 2);
    for (var k = 0; k < n; k++) {
      var list = openSlots(s, stand).filter(function (o) { return o.a.n - o.a.held > g.cart.filter(function (c) { return c.stand === stand && c.i === o.i; }).length; });
      if (!list.length) break;
      var o = pick(s, list, function (x) { return liking(g, x.a); });
      g.cart.push({ stand: stand, i: o.i, key: o.a.key }); g.look = o.a.key;
    }
  }
  /* 줄을 서는 순간 남아 있는 만큼만 맡아 둔다 */
  function joinLine(s, g) {
    g.cart = g.cart.filter(function (c) {
      var a = slotAt(s, c.stand, c.i);
      if (!a || a.key !== c.key || a.n <= a.held) return false;
      a.held++; return true;
    });
    s.today.missed += g.want - g.cart.length; g.look = null;
    if (!g.cart.length) return leave(g);
    g.mode = 'line'; g.path = [[SPOT.turn, SPOT.line]]; g.waited = 0; s.line.push(g.id);
    s.today.maxQueue = Math.max(s.today.maxQueue, s.line.length);
  }
  function leave(g) { g.mode = 'leave'; g.path = [[g.x, SPOT.out], [165, SPOT.out], [SPOT.exit[0], 330], SPOT.exit.slice()]; }
  function guest(s, id) { return s.guests.filter(function (g) { return g.id === id; })[0]; }
  function ready(s) { var g = s.line.length && guest(s, s.line[0]); return g && g.atPay ? g : null; }

  /* 계산 — 차감·코인·만족도·기록이 한 번에 끝난다. 이미 끝난 손님 번호로 다시 불러도 아무 일도 없다 */
  function pay(s, by, id) {
    var g = ready(s); if (!g || (id != null && g.id !== id)) return no('none');
    var sum = 0, cost = 0, sat = 0;
    g.cart.forEach(function (c) {
      var a = slotAt(s, c.stand, c.i), pid = productOf(c.key).id;
      a.n--; a.held--; if (!a.n) { s.stands[c.stand][c.i] = null; s.today.soldOut[c.key] = (s.today.soldOut[c.key] || 0) + 1; }
      sum += price(s, pid); cost += benchCost(s, pid); sat += satOf(s, pid, c.stand);
      s.today.byItem[c.key] = (s.today.byItem[c.key] || 0) + 1;
    });
    sat = whole(s, 'sat', sat); sum = whole(s, 'coins', sum);
    var before = fame(s);
    s.coins += sum; s.sat += sat; s.today.sat += sat; s.today[by] += sum; if (by === 'staff') s.today.staffCost += cost;
    s.today.sold += g.cart.length; s.today.buyers++; s.today.maxWait = Math.max(s.today.maxWait, Math.round(g.waited));
    s.line.shift(); s.till = 0; g.bag = true; g.atPay = false; leave(g);
    return { ok: true, id: g.id, coins: sum, sat: sat, items: g.cart.length, fame: fame(s) > before ? fame(s) : 0 };
  }
  function wage(s) { var t = s.today; return Math.max(0, Math.floor((C.staff.wageBase === 'profit' ? t.staff - t.staffCost : t.staff) * C.staff.wage + 1e-9)); }
  function hire(s, on) { if (on && fame(s) < C.staff.fame) return no('locked'); s.hired = !!on; s.till = 0; return YES; }

  function settle(s) {
    var t = s.today, w = wage(s);
    s.coins -= w;
    var row = Object.assign(t, { day: s.day, sec: s.sec, wage: w, sales: t.direct + t.staff, net: t.direct + t.staff - w, cost: s.costToday });
    s.history.unshift(row); s.history.length = Math.min(s.history.length, 20);
    s.phase = 'prep'; s.today = null; s.costToday = 0; s.guests = []; s.line = []; s.plan = []; s.wait = 0; s.left = 0;
    return row;
  }
  /* 가려는 쪽에 다른 손님이 있으면 선다. 엇갈릴 때는 먼저 온 손님이 먼저 간다 */
  function blocked(s, g, dist) {
    var p = g.path[0]; if (!p) return false;
    var dx = p[0] - g.x, dy = p[1] - g.y, d = Math.sqrt(dx * dx + dy * dy); if (d < 0.01) return false;
    g.ux = dx / d; g.uy = dy / d;
    return s.guests.some(function (h) {
      if (h === g) return false;
      var rx = h.x - g.x, ry = h.y - g.y; if (rx * g.ux + ry * g.uy <= 0) return false;
      if (Math.abs(rx - g.ux * dist) >= C.apart.x || Math.abs(ry - g.uy * dist) >= C.apart.y) return false;
      return !(h.id > g.id && !h.hold && h.path.length && h.ux != null && h.ux * g.ux + h.uy * g.uy < 0.5);
    });
  }
  /* 매대 앞이나 계산대에서 길로 나설 때는 다가오는 손님이 지나간 뒤에 나간다 */
  function merging(s, g) {
    var p = g.path[0]; if (!p || Math.abs(p[0] - g.x) > 1 || p[1] - g.y < 20) return false;
    var way = p[1] === SPOT.out ? -1 : 1, far = C.apart.x + (p[1] - g.y);
    return s.guests.some(function (h) { var back = (g.x - h.x) * way; return h !== g && !h.hold && Math.abs(h.y - p[1]) < C.apart.y && back > -30 && back < far; });
  }
  function walk(s, g, dist, ms) {
    if ((merging(s, g) || blocked(s, g, dist)) && (g.stuck = (g.stuck || 0) + ms) < C.apart.patienceMs) { g.still = true; return null; }
    g.stuck = 0; g.still = false; return move(g, dist);
  }
  function move(g, dist) {
    while (dist > 0 && g.path.length) {
      var p = g.path[0], dx = p[0] - g.x, dy = p[1] - g.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > 0.5) { g.face = Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? 'front' : 'back') : 'side'; g.dir = dx < 0 ? -1 : 1; }
      if (d > dist) { g.x += dx / d * dist; g.y += dy / d * dist; g.gone = (g.gone || 0) + dist; return null; }
      g.x = p[0]; g.y = p[1]; g.gone = (g.gone || 0) + d; dist -= d; g.path.shift();
      if (p[2]) return p[2];
    }
    return null;
  }
  function tick(s, ms, out) {
    if (s.craft) {
      s.craft.left -= ms;
      if (s.craft.left <= 0) { var c = s.craft; s.craft = null; s.stock[c.key] = (s.stock[c.key] || 0) + c.n; out.push({ type: 'crafted', key: c.key, n: c.n }); }
    }
    if (s.phase === 'prep') return;
    s.at += ms;
    if (s.phase === 'open') {
      s.left -= ms;
      while (s.plan.length && s.plan[0] <= s.at) { s.plan.shift(); s.wait++; }
      s.gap -= ms;
      if (s.left <= C.lastEntryMs && s.wait + s.plan.length) { s.today.noEntry += s.wait + s.plan.length; s.wait = 0; s.plan = []; }
      if (s.left <= 0) { s.left = 0; s.phase = 'closing'; out.push({ type: 'closing' }); }
      else if (s.wait > 0 && s.gap <= 0 && s.guests.length < C.maxInside && !s.guests.some(function (g) { return g.mode === 'walk' && Math.abs(g.x - SPOT.enter[0]) < C.apart.x && g.y < SPOT.lane + C.apart.y; })) { s.wait--; s.gap = C.enterGapMs; enter(s); }
    } else s.today.overMs += ms;
    var speed = lerp(C.walk.lv1, C.walk.lv50, s.furn.floor) * ms / 1000;
    s.guests.forEach(function (g) {
      if (g.hold > 0) { g.hold -= ms; if (g.hold <= 0) g.look = null; return; }
      if (g.mode === 'line') {
        var i = s.line.indexOf(g.id), q = queueSpot(i); g.waited += ms;
        if (g.y !== SPOT.line) { walk(s, g, speed, ms); return; }
        g.path = [q]; walk(s, g, speed, ms);
        if (Math.abs(g.x - q[0]) < 1 && Math.abs(g.y - q[1]) < 1) { g.path = []; g.face = 'side'; g.dir = -1; g.atPay = i === 0; }
        return;
      }
      var hit = walk(s, g, speed, ms);
      if (hit === 'end') { if (g.want && g.cart.length) joinLine(s, g); else { s.today.missed += g.want; leave(g); } }
      else if (hit === 'free') g.spot = null;
      else if (hit && hit.indexOf('look:') === 0) { g.face = 'back'; g.hold = C.browseMs; browse(s, g, hit.slice(5)); }
      else if (hit && hit.indexOf('again:') === 0) again(s, g, hit.split(':'));
      else if (hit === 'gaze') { g.face = 'back'; g.hold = C.browseMs; g.look = g.cart.length ? g.cart[g.cart.length - 1].key : null; }
      else if (hit) approach(s, g, hit);
      else if (g.mode === 'leave' && !g.path.length) g.done = true;
    });
    s.guests = s.guests.filter(function (g) { return !g.done; });
    if (s.hired && ready(s)) {
      s.till += ms;
      if (s.till >= staffMs(s)) out.push(Object.assign({ type: 'paid', by: 'staff' }, pay(s, 'staff')));
    }
    if (s.phase === 'closing' && !s.guests.length) out.push({ type: 'settled', row: settle(s) });
  }
  /* 큰 시간을 넘겨도 50ms 씩 나눠 같은 결과가 나온다 */
  function step(s, ms) {
    var out = []; s.carry = (s.carry || 0) + ms;
    while (s.carry >= 50) { s.carry -= 50; tick(s, 50, out); }
    return out;
  }

  function create(kind, seed) {
    var b = C.starts[kind] || C.starts.early, s = {
      v: 2, kind: kind, seed: seed >>> 0, rng: seed | 0, coins: b.coins, sat: satFor(b.fame), mats: {}, furn: {}, skin: {}, prod: {}, stock: {}, stands: {},
      craft: null, hired: false, phase: 'prep', day: 0, left: 0, guests: [], line: [], plan: [], wait: 0, till: 0, nextGuest: 0, today: null, costToday: 0, history: []
    };
    Object.keys(C.mats).forEach(function (k) { s.mats[k] = b.mats; });
    Object.keys(C.furniture).forEach(function (k) { s.furn[k] = b.level; s.skin[k] = 0; });
    C.products.forEach(function (p) { s.prod[p.id] = b.level; });
    STANDS.forEach(function (d) { s.stands[d] = Array(C.furniture[d].slots).fill(null); });
    return s;
  }
  /* 동선을 바꾸기 전(v1) 저장 — 매장 안 손님만 내보내고 그날을 정산한다. 재고·코인·성장은 그대로 */
  function upgrade(s) {
    if (!s || s.v !== 1) return s;
    STANDS.forEach(function (d) { s.stands[d].forEach(function (a) { if (a) a.held = 0; }); });
    if (s.phase !== 'prep' && s.today) settle(s);
    delete s.craftOpen; s.v = 2; return s;
  }
  function valid(s) { return !!s && s.v === 2 && !!s.stands && !!s.furn && Array.isArray(s.guests) && isFinite(s.coins); }

  return { create: create, valid: valid, upgrade: upgrade, hurry: hurry, clone: clone, step: step, products: P, STANDS: STANDS, SPOT: SPOT, priceBase: priceBase, priceAt: priceAt, price: price, craftCost: craftCost, benchCost: benchCost, upgradeCost: upgradeCost,
    fameOf: fameOf, fame: fame, satFor: satFor, hasFurn: hasFurn, hasProduct: hasProduct, slotCap: slotCap, batch: batch, hours: hours, visitorRange: visitorRange, visitorMean: visitorMean, satOf: satOf, staffMs: staffMs, lerp: lerp,
    productReceipts: productReceipts, furnitureQuote: furnitureQuote, upgradeFurniture: upgradeFurniture, upgradeProduct: upgradeProduct, skins: skins, setSkin: setSkin, keyOf: keyOf, productOf: productOf, stored: stored, craftMax: craftMax, craft: craft, fillMax: fillMax, fill: fill, lastKey: lastKey, refill: refill, refillAll: refillAll, put: put, takeBack: takeBack,
    shown: shown, capacity: capacity, openShop: openShop, ready: ready, pay: pay, wage: wage, hire: hire };
});
