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
    var top = Math.ceil(buy) - 1, cost = Math.max(1, Math.round(sell * C.costShare));
    var first = Math.min(top, Math.max(Math.floor(sell) + 1, Math.round(sell + (buy - sell) * C.baseShare)));
    return { sell: sell, buy: buy, cost: cost, first: first, top: top };
  }
  function benchCost(s, id) { return craftCost(id, s.furn.bench); }
  function craftCost(id, benchLv) { var b = priceBase(id); return b.cost - Math.min(b.top - b.first, Math.floor(b.cost * lerp(0, C.discountMax, benchLv))); }
  function priceAt(id, lv) {
    var b = priceBase(id), room = Math.max(0, b.top - b.first - (b.cost - craftCost(id, MAX)));
    return b.cost + b.first + Math.floor(lerp(0, room, lv) + 1e-9);
  }
  function price(s, id) { return priceAt(id, s.prod[id] || 1); }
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
  function hours(s) { return C.hours.filter(function (h) { return s.furn.clock >= h[0]; }).map(function (h) { return h[1]; }); }
  function visitorRange(s, sec) {
    return [0, 1].map(function (i) { return Math.round(Math.round(lerp(C.visitors.lv1[i], C.visitors.lv50[i], s.furn.door)) * sec / C.visitors.perSec); });
  }
  function satOf(s, id, stand) {
    var sum = 0; Object.keys(s.furn).forEach(function (k) { sum += s.furn[k] - 1; });
    return P[id].sat * (1 + sum * C.furnitureSatPerLevel) * (1 + lerp(0, C.wallSatMax, s.furn.wall) + (stand === 'glass' ? lerp(0, C.glassSatMax, s.furn.glass) : 0));
  }
  function staffMs(s) { return lerp(C.staff.slowMs, C.staff.fastMs, s.furn.counter); }
  function upgradeFurniture(s, id) {
    if (!hasFurn(s, id)) return no('locked');
    var lv = s.furn[id]; if (lv >= MAX) return no('max');
    var c = upgradeCost('furniture', lv); if (s.coins < c) return no('coins', { need: c - s.coins });
    s.coins -= c; s.furn[id]++; return YES;
  }
  function upgradeProduct(s, id) {
    if (!hasProduct(s, id)) return no('locked');
    var lv = s.prod[id] || 1; if (lv >= MAX) return no('max');
    var c = upgradeCost('product', lv); if (s.coins < c) return no('coins', { need: c - s.coins });
    s.coins -= c; s.prod[id] = lv + 1; return YES;
  }
  function skins(s, id) { return Math.floor(s.furn[id] / C.skinEvery); }
  function setSkin(s, id, n) { if (n < 0 || n > skins(s, id)) return no('locked'); s.skin[id] = n; return YES; }

  /* ---------- 창고·제작·진열 ---------- */
  function keyOf(id, doll) { return P[id] && P[id].doll ? id + ':' + doll : id; }
  function productOf(key) { return P[String(key).split(':')[0]]; }
  function stored(s) { var n = 0; Object.keys(s.stock).forEach(function (k) { n += s.stock[k]; }); return n + (s.craft ? s.craft.n : 0); }
  function craftMax(s, id) {
    var c = benchCost(s, id), n = Math.min(batch(s), C.warehouse - stored(s), Math.floor(s.coins / c));
    Object.keys(P[id].mats).forEach(function (k) { n = Math.min(n, Math.floor((s.mats[k] || 0) / P[id].mats[k])); });
    return Math.max(0, n);
  }
  function craft(s, id, doll, n) {
    if (!hasProduct(s, id)) return no('locked');
    if (s.craft) return no('busy');
    if (s.phase !== 'prep' && !s.craftOpen) return no('open');
    if (!(n >= 1) || n !== Math.floor(n) || n > batch(s)) return no('batch');
    if (P[id].doll && !C.dolls.some(function (d) { return d[0] === doll; })) return no('doll');
    if (stored(s) + n > C.warehouse) return no('full');
    var lack = {}, c = benchCost(s, id) * n;
    Object.keys(P[id].mats).forEach(function (k) { var d = P[id].mats[k] * n - (s.mats[k] || 0); if (d > 0) lack[k] = d; });
    if (Object.keys(lack).length) return no('mats', { lack: lack });
    if (s.coins < c) return no('coins', { need: c - s.coins });
    Object.keys(P[id].mats).forEach(function (k) { s.mats[k] -= P[id].mats[k] * n; });
    s.coins -= c; s.costToday += c;
    s.craft = { key: keyOf(id, doll), n: n, left: C.craft.sec * 1000 };
    return YES;
  }
  function slotAt(s, stand, i) { return s.stands[stand] && i >= 0 && i < s.stands[stand].length ? s.stands[stand][i] : undefined; }
  function fillMax(s, stand, i, key) {
    var a = slotAt(s, stand, i); if (a === undefined || !hasFurn(s, stand)) return 0;
    if (a && a.key !== key) return 0;
    return Math.min(s.stock[key] || 0, slotCap(s, stand) - (a ? a.n : 0));
  }
  function fill(s, stand, i, key, n) {
    var a = slotAt(s, stand, i);
    if (a === undefined || !hasFurn(s, stand)) return no('locked');
    if (a && a.key !== key) return no('mixed');
    if (!(n >= 1) || n !== Math.floor(n) || n > fillMax(s, stand, i, key)) return no('amount');
    s.stock[key] -= n; if (!s.stock[key]) delete s.stock[key];
    if (a) a.n += n; else s.stands[stand][i] = { key: key, n: n, held: 0 };
    return YES;
  }
  /* 손님이 맡아 둔 몫은 회수하지 못한다 */
  function takeBack(s, stand, i) {
    var a = slotAt(s, stand, i); if (!a) return no('empty');
    var n = a.n - a.held; if (n < 1) return no('held');
    if (stored(s) + n > C.warehouse) return no('full');
    s.stock[a.key] = (s.stock[a.key] || 0) + n; a.n -= n;
    if (!a.n) s.stands[stand][i] = null;
    return { ok: true, n: n };
  }
  function shown(s) { var n = 0; STANDS.forEach(function (d) { s.stands[d].forEach(function (a) { if (a) n += a.n; }); }); return n; }
  function capacity(s) { return STANDS.reduce(function (t, d) { return t + (hasFurn(s, d) ? C.furniture[d].slots * slotCap(s, d) : 0); }, 0); }

  /* ---------- 매장 동선 (배경 1350×440 좌표) ---------- */
  var SPOT = {
    door: [130, 268], hall: [215, 404], back: [520, 404], shelf: [682, 300], turn: [1190, 392], pay: [392, 366], out: [215, 420],
    round: [945, 384], glass: [1108, 384]
  };
  function queueSpot(i) { return [SPOT.pay[0] + i * 44, SPOT.pay[1] + (i ? 6 : 0)]; }

  /* ---------- 영업 ---------- */
  function newDay() { return { visits: 0, buyers: 0, sold: 0, missed: 0, direct: 0, staff: 0, staffCost: 0, sat: 0, maxQueue: 0, maxInside: 0, maxWait: 0, noEntry: 0, byItem: {}, soldOut: {}, fills: 0, overMs: 0 }; }
  function openShop(s, sec) {
    if (s.phase !== 'prep') return no('open');
    if (hours(s).indexOf(sec) < 0) return no('locked');
    if (!shown(s)) return no('empty');
    var r = visitorRange(s, sec), total = rint(s, r[0], r[1]), ms = sec * 1000, plan = [], groups = [];
    for (var left = total; left > 0;) { var g = Math.min(left, rint(s, C.group[0], C.group[1])); groups.push(g); left -= g; }
    groups.forEach(function (g, i) {
      var at = i ? Math.round((i + rnd(s) * 0.7) / groups.length * ms * 0.96) : 600;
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
    var g = { id: ++s.nextGuest, who: who, x: SPOT.door[0], y: SPOT.door[1], want: want, cart: [], mode: 'walk', path: [], hold: 0, face: 'front', dir: 1, look: null };
    /* 관심 매대 1~2곳 — 좋아하는 상품이 있는 곳에 더 자주 간다 */
    var stands = STANDS.filter(function (d) { return hasFurn(s, d); }), stops = [], n = Math.min(stands.length, rint(s, 1, 2));
    while (stops.length < n) {
      var d = pick(s, stands.filter(function (x) { return stops.indexOf(x) < 0; }), function (x) {
        return 1 + s.stands[x].reduce(function (t, a) { return t + (a && a.n > a.held ? liking(g, a) : 0); }, 0);
      });
      stops.push(d);
    }
    var j = rint(s, -26, 26), w = rint(s, -5, 5), path = [SPOT.hall, SPOT.back];
    if (stops.indexOf('shelf') >= 0) path.push([SPOT.shelf[0] + j, SPOT.shelf[1] + w, 'shelf']);
    if (stops.indexOf('round') >= 0) path.push([SPOT.round[0] + j, SPOT.round[1] + w, 'round']);
    if (stops.indexOf('glass') >= 0) path.push([SPOT.glass[0] + j, SPOT.glass[1] + w, 'glass']);
    path.push([SPOT.turn[0] + j, SPOT.turn[1] + w], [SPOT.turn[0] - 30 + j, 424], [660, 426, 'end']);
    g.path = path.map(function (p) { return p.slice(); });
    s.guests.push(g); s.today.visits++;
    s.today.maxInside = Math.max(s.today.maxInside, s.guests.length);
  }
  /* 매대 앞에서 고른다 — 아직 맡아 두지는 않는다 */
  function browse(s, g, stand) {
    var last = !g.path.some(function (p) { return p[2] && p[2] !== 'end'; }), need = g.want - g.cart.length;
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
    g.mode = 'line'; g.path = []; g.waited = 0; s.line.push(g.id);
    s.today.maxQueue = Math.max(s.today.maxQueue, s.line.length);
  }
  function leave(g) { g.mode = 'leave'; g.path = [[SPOT.out[0] + 60, SPOT.out[1]], SPOT.out.slice(), SPOT.door.slice()]; }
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
    sat = Math.round(sat);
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
      if (s.left <= 0) { s.left = 0; s.today.noEntry = s.wait + s.plan.length; s.wait = 0; s.plan = []; s.phase = 'closing'; out.push({ type: 'closing' }); }
      else if (s.wait > 0 && s.gap <= 0 && s.guests.length < C.maxInside) { s.wait--; s.gap = C.enterGapMs; enter(s); }
    } else s.today.overMs += ms;
    var speed = lerp(C.walk.lv1, C.walk.lv50, s.furn.floor) * ms / 1000;
    s.guests.forEach(function (g) {
      if (g.hold > 0) { g.hold -= ms; if (g.hold <= 0) g.look = null; return; }
      if (g.mode === 'line') {
        var i = s.line.indexOf(g.id), q = queueSpot(i); g.waited += ms;
        g.path = [q]; move(g, speed * 1.2);
        if (Math.abs(g.x - q[0]) < 1 && Math.abs(g.y - q[1]) < 1) { g.path = []; g.face = i ? 'side' : 'back'; g.dir = -1; g.atPay = i === 0; }
        return;
      }
      var hit = move(g, speed);
      if (hit === 'end') { if (g.want && g.cart.length) joinLine(s, g); else { s.today.missed += g.want; leave(g); } }
      else if (hit) { g.face = 'back'; g.hold = C.browseMs; browse(s, g, hit); }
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
      v: 1, kind: kind, seed: seed >>> 0, rng: seed | 0, coins: b.coins, sat: satFor(b.fame), mats: {}, furn: {}, skin: {}, prod: {}, stock: {}, stands: {},
      craft: null, craftOpen: C.craft.whileOpen, hired: false, phase: 'prep', day: 0, left: 0, guests: [], line: [], plan: [], wait: 0, till: 0, nextGuest: 0, today: null, costToday: 0, history: []
    };
    Object.keys(C.mats).forEach(function (k) { s.mats[k] = b.mats; });
    Object.keys(C.furniture).forEach(function (k) { s.furn[k] = b.level; s.skin[k] = 0; });
    C.products.forEach(function (p) { s.prod[p.id] = b.level; });
    STANDS.forEach(function (d) { s.stands[d] = Array(C.furniture[d].slots).fill(null); });
    return s;
  }
  function valid(s) { return !!s && s.v === 1 && !!s.stands && !!s.furn && Array.isArray(s.guests) && isFinite(s.coins); }

  return { create: create, valid: valid, clone: clone, step: step, products: P, STANDS: STANDS, SPOT: SPOT, priceBase: priceBase, priceAt: priceAt, price: price, craftCost: craftCost, benchCost: benchCost, upgradeCost: upgradeCost,
    fameOf: fameOf, fame: fame, satFor: satFor, hasFurn: hasFurn, hasProduct: hasProduct, slotCap: slotCap, batch: batch, hours: hours, visitorRange: visitorRange, satOf: satOf, staffMs: staffMs, lerp: lerp,
    upgradeFurniture: upgradeFurniture, upgradeProduct: upgradeProduct, skins: skins, setSkin: setSkin, keyOf: keyOf, productOf: productOf, stored: stored, craftMax: craftMax, craft: craft, fillMax: fillMax, fill: fill, takeBack: takeBack,
    shown: shown, capacity: capacity, openShop: openShop, ready: ready, pay: pay, wage: wage, hire: hire };
});
