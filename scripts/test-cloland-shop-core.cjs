/* 기념품점 시험판 규칙 · 실행: node scripts/test-cloland-shop-core.cjs (REPORT=1 이면 수요 시험 표) */
'use strict';
const assert = require('assert'), C = require('../js/cloland-shop-config.js'), K = require('../js/cloland-shop-core.js'), eq = assert.deepStrictEqual;
const count = s => { const t = {}; const add = (k, n) => { t[k] = (t[k] || 0) + n; }; Object.entries(s.stock).forEach(([k, n]) => add(k, n)); K.STANDS.forEach(d => s.stands[d].forEach(a => a && add(a.key, a.n))); if (s.craft) add(s.craft.key, s.craft.n); return Object.values(t).reduce((a, b) => a + b, 0); };
const fillAll = (s, keys) => { K.STANDS.forEach(d => s.stands[d].forEach((a, i) => { const key = a ? a.key : keys[i % keys.length]; const n = Math.min(K.slotCap(s, d) - (a ? a.n : 0), 99); if (n > 0 && K.hasFurn(s, d)) { s.stock[key] = (s.stock[key] || 0) + n; assert(K.fill(s, d, i, key, n).ok); } })); };
const check = s => K.STANDS.forEach(d => s.stands[d].forEach(a => { if (a) { assert(a.n >= 1 && a.held >= 0 && a.held <= a.n && a.n - a.held <= K.slotCap(s, d)); } }));
function play(s, onStep) { const ev = []; let n = 0; while (s.phase !== 'prep') { const e = K.step(s, 50); ev.push(...e); check(s); if (onStep) onStep(s, e); assert(++n < 40000, '영업이 끝나지 않음'); } return ev; }

/* 1. 상품·가격 — 만들면 그냥 파는 것보다 항상 더 벌고(알바를 써도), Lv.1 은 정가로 사서 만들면 손해, 만렙도 정가의 profitCap 배를 넘지 않음 */
eq(C.products.length, 24); eq(C.tastes.length, 18);
for (const p of C.products) {
  const b = K.priceBase(p.id); let last = 0;
  for (let lv = 1; lv <= 50; lv++) { const v = K.priceAt(p.id, lv); assert(v > last, p.id + ' Lv.' + lv + ' 판매가가 오름'); last = v; for (const w of [1, 25, 50]) { const net = v - K.craftCost(p.id, w); assert(net - net * C.staff.wage > b.sell && net <= b.buy * C.profitCap && (lv + w > 2 || net < b.buy), `${p.id} ${lv}/${w} ${net} ${b.sell}~${b.buy}`); } }
  assert(K.priceAt(p.id, 50) > K.priceAt(p.id, 1), p.id + ' 강화하면 비싸짐');
}
eq([K.priceAt('badge', 1) - K.craftCost('badge', 1), Math.round((K.priceAt('badge', 50) - K.craftCost('badge', 50)) * 100) / 100], [40, 53]);
{ const m = K.create('early', 1), at = v => { m.bonus = v; return K.price(m, 'badge'); }; eq([at(undefined), at(0), at(15), at(30), at(99), at(-5)], [52, 52, 58, 64, 64, 52], '귀걸이 보너스는 이익에만, 30%까지'); m.bonus = 30; eq(K.price(m, 'badge', 50) > K.price(m, 'badge'), true); }

/* 빈 구간 없음 — 어떤 가구든 한 레벨 올리면 능력치가 반드시 좋아진다 */
{ const m = K.create('early', 1), at = { door: x => K.visitorMean(x), clock: x => K.hours(x).pop(), shelf: x => K.satOf(x, 'postcard', 'shelf'), round: x => K.lerp(0, C.roundBonusMax, x.furn.round), glass: x => K.satOf(x, 'postcard', 'glass'), bench: x => -K.benchCost(x, 'postcard'), counter: x => -K.staffMs(x), floor: x => K.lerp(C.walk.lv1, C.walk.lv50, x.furn.floor), wall: x => K.satOf(x, 'postcard', 'round') };
  eq(Object.keys(at).sort(), Object.keys(C.furniture).sort());
  for (const id in at) { let was = -Infinity; for (let lv = 1; lv <= 50; lv++) { m.furn[id] = lv; const v = at[id](m); assert(v > was, id + ' Lv.' + lv); was = v; } m.furn[id] = 1; }
  for (const p of C.products) { let was = Infinity; for (let lv = 1; lv <= 50; lv++) { const v = K.craftCost(p.id, lv); assert(v < was, p.id + ' 제작비 Lv.' + lv); was = v; } }
  /* 소수 가격도 새지 않는다 — 여러 번 나눠 만들어도 합이 맞다 */
  m.furn.bench = 7; const c0 = m.coins, unit = K.benchCost(m, 'postcard'); for (let i = 0; i < 40; i++) { K.craft(m, 'postcard', null, 1); K.step(m, 5000); } eq(c0 - m.coins, Math.floor(unit * 40 + 1e-9)); }

/* 2. 제작 → 창고 → 직접 진열 */
let s = K.create('early', 7);
eq(C.products.filter(p => K.hasProduct(s, p.id)).map(p => p.id), ['postcard', 'bouquet', 'badge']);
eq([K.batch(s), K.hours(s), K.visitorRange(s, 120), K.capacity(s)], [1, [120], [25, 30], 27]);
let before = JSON.stringify(s); eq(K.craft(s, 'keyring', 'tuxedo', 1).error, 'locked'); eq(K.craft(s, 'badge', 'x', 1).error, 'doll'); eq(K.craft(s, 'postcard', null, 2).error, 'batch');
s.mats.cotton = 1; before = JSON.stringify(s); eq(K.craft(s, 'postcard', null, 1), { ok: false, error: 'mats', lack: { cotton: 1 } }); eq(JSON.stringify(s), before, '부족하면 그대로'); s.mats.cotton = 120;
const coins = s.coins; assert(K.craft(s, 'postcard', null, 1).ok); eq([s.mats.cotton, s.mats.thread, s.coins], [118, 119, coins - K.craftCost('postcard', 1)]);

eq(K.craft(s, 'postcard', null, 1).error, 'busy'); K.step(s, 4950); assert(s.craft); const done = K.step(s, 50); eq(done, [{ type: 'crafted', key: 'postcard', n: 1 }]); eq(s.stock, { postcard: 1 }); eq(K.shown(s), 0, '자동 진열 없음');
s.stock = { postcard: 12, 'badge:tuxedo': 4, 'badge:redpanda': 2 };
eq(K.fill(s, 'shelf', 0, 'postcard', 4).error, 'amount'); assert(K.fill(s, 'shelf', 0, 'postcard', 3).ok); assert(K.fill(s, 'shelf', 1, 'postcard', 3).ok); eq(K.fill(s, 'shelf', 0, 'badge:tuxedo', 1).error, 'mixed'); eq(K.fill(s, 'round', 0, 'postcard', 1).error, 'locked');
assert(K.fill(s, 'shelf', 2, 'badge:tuxedo', 3).ok); assert(K.fill(s, 'shelf', 3, 'badge:redpanda', 2).ok); eq(s.stock, { postcard: 6, 'badge:tuxedo': 1 }, '디자인별 재고 분리');
s.stands.shelf[0].held = 2; eq(K.takeBack(s, 'shelf', 0).n, 1); eq(s.stands.shelf[0], { key: 'postcard', n: 2, held: 2 }); eq(K.takeBack(s, 'shelf', 0).error, 'held'); s.stands.shelf[0].held = 0;
eq(K.openShop(K.create('early', 1), 120).error, 'empty'); eq(K.openShop(s, 300).error, 'locked');
s.stock = { postcard: 299 }; assert(K.craft(s, 'postcard', null, 1).ok); eq(K.stored(s), 300); K.step(s, 5000); eq(K.craft(s, 'postcard', null, 1).error, 'full');

/* 3. 한 판 — 재고·코인·급여가 정확히 맞고 같은 씨앗이면 같은 결과 */
function round(kind, seed, sec, mode) {
  const g = K.create(kind, seed); fillAll(g, ['postcard', 'bouquet', 'badge:tuxedo', 'badge:redpanda']); if (mode !== 'direct') assert(K.hire(g, true).ok);
  const c0 = g.coins, n0 = count(g), opened = K.openShop(g, sec); assert(opened.ok);
  let paid = 0, items = 0; const ids = new Set();
  const ev = play(g, (st, e) => {
    eq(new Set(st.guests.map(x => x.who)).size, st.guests.length, '같은 주민이 동시에 둘 없음');
    e.filter(x => x.type === 'paid').forEach(x => { assert(!ids.has(x.id)); ids.add(x.id); paid += x.coins; items += x.items; });
    const r = K.ready(st); if (mode !== 'staff' && r && (mode === 'direct' || st.till > 500)) { const a = K.pay(st, 'direct', r.id); assert(a.ok && !ids.has(a.id)); ids.add(a.id); paid += a.coins; items += a.items; eq(K.pay(st, 'staff', a.id).ok, false, '같은 손님 두 번 결제 안 됨'); }
  });
  const row = g.history[0];
  eq([row.sales, row.sold, row.buyers], [paid, items, ids.size]); eq(n0 - count(g), items); eq(row.wage, Math.floor((row.staff - row.staffCost) * .1 + 1e-9)); eq(g.coins, c0 + paid - row.wage); eq(ev.filter(x => x.type === 'settled').length, 1);
  eq(row.visits + row.noEntry, opened.planned); assert(row.maxInside <= C.maxInside); assert(g.guests.length === 0 && g.phase === 'prep');
  K.STANDS.forEach(d => g.stands[d].forEach(a => a && eq(a.held, 0)));
  return row;
}
/* 동선 — 손님끼리 거의 같은 자리에 겹치지 않는다. 겹침 = 좌우 26·앞뒤 9 안쪽 */
let late = {}, pairs = 0, crowd = {}, ticks = {}, frames = 0, longest = 0, stuck = 0;
for (const [kind, sec] of [['early', 120], ['late', 120], ['late', 300]]) for (let seed = 1; seed <= 12; seed++) for (const staff of [false, true]) {
  const g = K.create(kind, seed); fillAll(g, ['postcard', 'bouquet', 'badge:tuxedo']); if (staff && kind === 'late') K.hire(g, true); K.openShop(g, sec); const run = {};
  play(g, st => { if (st.phase === 'open') { if (st.left <= C.lastEntryMs) { assert(late.day !== st || late.n === st.today.visits, '마감 15초 전에는 새 손님이 없다'); late = { day: st, n: st.today.visits }; } crowd[kind + sec] = (crowd[kind + sec] || 0) + st.guests.length; ticks[kind + sec] = (ticks[kind + sec] || 0) + 1; } const r = K.ready(st); if (r && !st.hired && r.waited > 4000) K.pay(st, 'direct', r.id); stuck = Math.max(stuck, ...st.guests.map(x => x.stuck || 0));
    for (let i = 0; i < st.guests.length; i++) for (let j = 0; j < i; j++) { const a = st.guests[i], b = st.guests[j], k = b.id + '-' + a.id, hit = Math.abs(a.x - b.x) < 26 && Math.abs(a.y - b.y) < 9; frames++; if (hit) { pairs++; run[k] = (run[k] || 0) + 50; longest = Math.max(longest, run[k]); if (process.env.WHERE) console.log(kind, seed, k, a.mode, Math.round(a.x), Math.round(a.y), b.mode, Math.round(b.x), Math.round(b.y)); } else run[k] = 0; } });
}
if (process.env.REPORT) console.log('겹침', pairs, '/', frames, '최장', longest + 'ms', '가장 오래 멈춤', stuck + 'ms', '평균 매장 안 인원', Object.keys(crowd).map(k => k + ' ' + (crowd[k] / ticks[k]).toFixed(1)).join(' · '));
assert(longest <= 100, '손님 겹침 최장 ' + longest + 'ms'); assert(stuck < C.apart.patienceMs, '길 막힘 ' + stuck);
const A = round('early', 7, 120, 'direct'); eq(A, round('early', 7, 120, 'direct')); eq(A.staff, 0); assert(A.visits >= 9);
round('late', 3, 300, 'mix');
/* 두드리면 그만큼 빨라지고, 완성은 한 번만 */
s = K.create('early', 9); K.craft(s, 'postcard', null, 1); for (let i = 0; i < 20; i++) assert(K.hurry(s).ok); eq(s.stock, {}); K.step(s, 50); eq(s.stock, { postcard: 1 }); eq(K.hurry(s).ok, false); K.step(s, 6000); eq(s.stock, { postcard: 1 });
/* 예전 저장(v1)은 재고·코인을 지킨 채 이어진다 */
s = K.create('early', 9); s.stock = { postcard: 5 }; K.fill(s, 'shelf', 0, 'postcard', 3); K.openShop(s, 120); K.step(s, 30000); s.v = 1; { const n = count(s), m = s.coins, u = K.upgrade(JSON.parse(JSON.stringify(s))); assert(K.valid(u)); eq([count(u), u.coins, u.phase, u.guests.length], [n, m, 'prep', 0]); }
/* 영업 중 제작 — 창고에만 들어가고, 직접 채워야 진열된다 */
s = K.create('early', 9); s.stock = { postcard: 3 }; K.fill(s, 'shelf', 0, 'postcard', 3); K.openShop(s, 120); K.step(s, 1000);
assert(K.craft(s, 'bouquet', null, 1).ok); eq(K.craft(s, 'bouquet', null, 1).error, 'busy'); K.step(s, 5000); eq([s.phase, s.stock, K.shown(s) <= 3], ['open', { bouquet: 1 }, true]); assert(K.fill(s, 'shelf', 1, 'bouquet', 1).ok);
assert(K.craft(s, 'postcard', null, 1).ok); s.left = 50; K.step(s, 50); assert(s.phase !== 'open' && s.craft, '마감해도 만들던 것은 이어진다'); K.step(s, 5000); eq(s.stock.postcard, 1);
/* 직접 600 · 알바 400(제작비 100) → 급여 30 */
s = K.create('late', 1); s.today = { staff: 400, staffCost: 100, direct: 600 }; eq(K.wage(s), 30); s.today = { staff: 25, staffCost: 5, direct: 0 }; eq(K.wage(s), 2);

/* 4. 만렙 — 150칸, 125명까지, 강화해도 재고 그대로 */
s = K.create('late', 5); eq([K.capacity(s), K.batch(s), K.visitorRange(s, 300), K.visitorRange(s, 120), K.hours(s).length, K.staffMs(s)], [150, 10, [175, 200], [70, 80], 6, C.staff.fastMs]);
s = K.create('early', 5); s.coins = 1e6; s.stock = { postcard: 5 }; K.fill(s, 'shelf', 0, 'postcard', 3);
{ const g = K.create('early', 6), all = () => count(g); g.stock = { postcard: 10, bouquet: 2 }; assert(K.put(g, 'shelf', 0, 'postcard').ok && K.put(g, 'shelf', 1, 'bouquet').ok); const n = all();
  eq(K.put(g, 'shelf', 0, 'postcard').error, 'filled'); eq(K.put(g, 'shelf', 0, 'mug').error, 'none'); g.stands.shelf[0].held = 2; eq(K.refill(g, 'shelf', 0), 2, '손님이 든 만큼 더 놓을 수 있다'); g.stock.bouquet = 1; eq(K.put(g, 'shelf', 0, 'bouquet').error, 'held');
  g.stands.shelf[0].held = 0; g.stands.shelf[0].n = 3; assert(K.put(g, 'shelf', 0, 'bouquet').ok); eq([g.stands.shelf[0], g.stock], [{ key: 'bouquet', n: 1, held: 0 }, { postcard: 8 }]);
  g.stands.shelf[0] = null; g.stock.bouquet = 9; eq([K.refillAll(g), g.stands.shelf[0].n, g.stands.shelf[2]], [4, 3, null], '비워 둔 칸은 그대로'); assert(K.takeBack(g, 'shelf', 0).ok); eq([K.lastKey(g, 'shelf', 0), K.refillAll(g)], [null, 0], '일부러 뺀 칸은 다시 채우지 않는다'); }
{ const g = K.create('late', 6); g.furn.shelf = 1; g.stock = { postcard: 1 }; g.stands.shelf[0] = { key: 'postcard', n: 1, held: 0 }; g.stands.glass[0] = { key: 'postcard', n: 2, held: 0 }; eq([K.refillAll(g), g.stands.shelf[0].n, g.stands.glass[0].n], [1, 1, 3], '많이 빈 칸부터');
  g.phase = 'prep'; assert(K.openShop(g, 120).ok); g.plan = []; g.wait = 1; g.gap = 0; g.left = C.lastEntryMs + 50; K.step(g, 50); eq([g.left, g.today.visits, g.today.noEntry], [C.lastEntryMs, 0, 1], '정확히 15초 남았을 때도 받지 않는다'); }
for (let i = 1; i < 50; i++) { assert(K.upgradeFurniture(s, 'shelf').ok); if (i === 6) eq(K.slotCap(s, 'shelf'), 3); if (i === 7) eq(K.slotCap(s, 'shelf'), 4); } eq(K.upgradeFurniture(s, 'shelf').error, 'max'); eq(s.stands.shelf[0], { key: 'postcard', n: 3, held: 0 }); eq(K.slotCap(s, 'shelf'), 10); eq(K.skins(s, 'shelf'), 5); assert(K.setSkin(s, 'shelf', 5).ok); eq(K.setSkin(s, 'door', 1).error, 'locked');
s.coins = 0; eq(K.upgradeFurniture(s, 'door').error, 'coins'); eq(s.furn.door, 1); eq(K.upgradeFurniture(s, 'round').error, 'locked');
/* 명성 — 여러 단계를 한 번에 넘어도 빠짐없이 */
eq(K.fameOf(K.satFor(17)).level, 17); eq(K.fameOf(K.satFor(17) - 1).level, 16); eq(K.fameOf(1e9).level, 50);
/* 쇼케이스 보너스는 그 칸에서만 */
s = K.create('late', 5); assert(K.satOf(s, 'postcard', 'glass') > K.satOf(s, 'postcard', 'shelf')); assert(K.satOf(s, 'postcard', 'shelf') > K.satOf(s, 'postcard', 'round'));

/* 5. 영업 중 저장했다가 이어 해도, 시간을 크게 잘라 넘겨도 결과가 같다 */
const run = (chunk, reload) => { let g = K.create('late', 11); fillAll(g, ['postcard', 'mug']); K.hire(g, true); K.openShop(g, 180); let n = 0; while (g.phase !== 'prep') { K.step(g, chunk); if (reload && ++n % 40 === 0) g = JSON.parse(JSON.stringify(g)); } return [g.history, g.coins, g.sat, count(g)]; };
eq(run(50), run(250)); eq(run(50), run(50, true)); eq(run(50)[0][0], run(16)[0][0], '화면 주사율과 무관');

if (process.env.REPORT) {
  const rows = []; for (const [kind, sec, mode] of [['early', 120, 'direct'], ['late', 120, 'staff'], ['late', 300, 'direct'], ['late', 300, 'staff']]) for (let seed = 1; seed <= 20; seed++) rows.push({ k: `${kind} ${sec}s ${mode}`, ...round(kind, seed, sec, mode) });
  const by = {}; rows.forEach(r => (by[r.k] = by[r.k] || []).push(r)); const avg = (l, f) => +(l.reduce((a, r) => a + f(r), 0) / l.length).toFixed(1);
  console.table(Object.fromEntries(Object.entries(by).map(([k, l]) => [k, { 방문: avg(l, r => r.visits), 못들어옴: avg(l, r => r.noEntry), 구매: avg(l, r => r.buyers), 판매: avg(l, r => r.sold), 놓침: avg(l, r => r.missed), 최장줄: Math.max(...l.map(r => r.maxQueue)), 최대입장: Math.max(...l.map(r => r.maxInside)), 마감지연초: avg(l, r => r.overMs / 1000), 최대지연초: Math.max(...l.map(r => r.overMs / 1000)), 최장대기초: Math.max(...l.map(r => r.maxWait / 1000)), 매출: avg(l, r => r.sales), 급여: avg(l, r => r.wage), 만족도: avg(l, r => r.sat) }])));
  console.table(Object.fromEntries(C.products.map(p => { const b = K.priceBase(p.id); return [p.id, { 그냥판매: b.sell, 정가: +b.buy.toFixed(1), 제작비: b.cost, 판매가1: K.priceAt(p.id, 1), 판매가50: K.priceAt(p.id, 50), 이익1: K.priceAt(p.id, 1) - K.craftCost(p.id, 1), 이익50: K.priceAt(p.id, 50) - K.craftCost(p.id, 50) }]; })));
  console.log('강화 총비용', ['furniture', 'product'].map(k => { let t = 0; for (let l = 1; l < 50; l++) t += K.upgradeCost(k, l); return k + ' ' + t; }).join(' · '));
}
console.log('PASS test-cloland-shop-core');
