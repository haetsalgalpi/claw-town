const assert = require('node:assert/strict');
require('../js/workshop-data.js');
require('../js/workshop-core.js');
const C = WorkshopData,
  K = WorkshopCore,
  s = C.seasons[0];
const start = Date.parse(s.start),
  end = Date.parse(s.end);
const room = { owned: {}, partner: 'buddy' };
const env = {
  now: start,
  rng: () => 0.99999,
  doll: (id) => ({ stars: +id || 2, source: id === 'wish' ? 'wish' : '' }),
  item: () => ({ slot: 'wall_left' }),
};
let state = {
  coins: 20,
  coinsEarned: 0,
  peakCoins: 20,
  got: { 1: 3, 2: 3, 3: 3, 4: 3, buddy: 2, wish: 1 },
  found: {},
};
const w = () => K.inventory(state);
const cmd = (action, extra = {}) => ({ action, revision: w().revision, season: s.id, ...extra });
function apply(c) {
  const before = JSON.stringify(state);
  const result = K.transact(state, room, c, env);
  assert.equal(JSON.stringify(state), before);
  state = result.next;
  return result.gains;
}
function reject(c) {
  const before = JSON.stringify(state);
  assert.throws(() => apply(c));
  assert.equal(JSON.stringify(state), before);
}
/* 기간 경계 — 시즌은 시작 포함·종료 미포함. 2/1부터는 골동품 가게만, 3/1부터는 열린 시즌 없음 */
const antique = K.byId('antique_shop');
const overlap = Date.parse('2027-01-15T12:00:00+09:00');
assert.deepEqual(K.actives(start - 1), []);
assert.deepEqual(K.actives(start), [s]);
assert.equal(K.active(start), s);
assert.deepEqual(K.actives(overlap), [s, antique]);   /* 1월 겹침 — 둘 다 열린다 */
assert.deepEqual(K.actives(end), [antique, K.byId('confession_room')]);
const confession = K.byId('confession_room');   /* 2월은 골동품 가게와 겹치고 3월은 혼자 열린다 */
assert.deepEqual(K.actives(Date.parse(confession.start) - 1), [s, antique]);
assert.deepEqual(K.actives(Date.parse(confession.start)), [antique, confession]);
assert.deepEqual(K.actives(Date.parse(antique.end)), [confession]);
assert.deepEqual(K.actives(Date.parse(confession.end)), []);
assert.deepEqual(C.sets.confession.map((x) => x.rank), C.sets.antique.map((x) => x.rank));
assert.deepEqual(confession.weights, antique.weights);
assert.equal(s.exchangeType, 'season');
assert.equal(antique.exchangeType, 'seasonNew');
const gift = cmd('gift');
apply(gift);
reject(gift);
reject(cmd('gift'));
env.now = start + 43200000;
apply(cmd('gift'));
assert.equal(w().stock.button, 6);
env.now += 86400000 * 3;
apply(cmd('gift'));
assert.equal(w().stock.button, 9);
/* 인형 분해는 V1 에서 없어졌다 — 어떤 요청도 거부되고 재료가 늘지 않는다 */
reject(cmd('recycle', { selection: { 1: 2, buddy: 1 } }));
reject(cmd('recycle', { selection: { 1: 3, 2: 1, 3: 1, 4: 1 }, last: ['1'] }));
assert.equal(state.got[1], 3);
assert.equal(w().stock.button, 9);
/* 정원 수확으로 들어오는 별빛 단추를 흉내 낸다 */
w().stock.button = 12;
reject(cmd('trade', { id: 4, count: -1 }));
reject(cmd('trade', { id: 4, count: 13 }));
apply(cmd('trade', { id: 4, count: 3 }));
apply(cmd('draw'));
reject(cmd('draw'));
const secret = 'xmas_snow_fx';
assert.equal(w().plans[secret], 1);
apply(cmd('break', { id: secret }));
assert.equal(w().stock.piece, 100);
const id = 'xmas_wreath';
apply(cmd('exchange', { id }));
apply(cmd('exchange', { id }));
reject(cmd('craft', { id }));
/* 정원 수확으로 들어오는 몽글솜·실타래도 흉내 낸다 */
w().stock.cotton = 10;
w().stock.thread = 6;
apply(cmd('trade', { id: 0, count: 2 }));
apply(cmd('trade', { id: 2, count: 1 }));
apply(cmd('trade', { id: 5, count: 1 }));
assert.equal(state.coins, 70);
env.now = end;
reject(cmd('exchange', { id }));
reject(cmd('draw'));
Object.assign(w().stock, { wood: 10, fabric: 5, paint: 5, parts: 1 });
reject(cmd('craft', { id }));
w().stock.parts++;
apply(cmd('craft', { id }));
for (const k of Object.keys(C.recipes[1])) assert.equal(w().stock[k], 0);
C.overrides[id] = { fabric: 4 };
assert.deepEqual(K.recipe(K.plans.get(id)), { fabric: 4 });
delete C.overrides[id];
reject(cmd('craft', { id }));
assert(w().crafted[id]);
assert.equal(w().plans[id], 1);

reject(cmd('sell', { id }));
const normal = 'strawberry_clock';
w().plans[normal] = 1;
reject(cmd('break', { id: normal }));
room.owned[normal] = true;
reject(cmd('craft', { id: normal }));
const revival = { ...s, id: 'revival', start: s.end, end: '2027-04-01T00:00:00+09:00' };
C.seasons.push(revival);
reject(cmd('exchange', { id }));
apply(cmd('exchange', { id, season: revival.id }));
assert.equal(w().stock.piece, 25);   /* 시즌 천장 25개(30 → 25) */
w().stock.piece = 10;               /* 아래 코인 교환 경계 검사용 */
for (const count of [-1, 0, 1.2, 11, NaN, Infinity, '2']) reject(cmd('cash', { count }));
const cash = cmd('cash', { count: 5 });
apply(cash);
reject(cash);
apply(cmd('cash', { count: 5 }));
assert.equal(state.coins, 120);
assert.equal(w().stock.piece, 0);
assert.equal(w().plans[normal], 1);
let direct = 0,
  salvage = 0,
  coins = 0;
const hits = {},
  ranks = [0, 0, 0, 0, 0];
for (let i = 0; i < 1000; i++) {
  const x = K.draw(s, () => (i + 0.5) / 1000);
  const k = Object.keys(x)[0];
  hits[k] = (hits[k] || 0) + 1;
  direct += x.piece || 0;
  coins += x.coins || 0;
  if (x.plan) {
    const p = K.plans.get(x.plan);
    ranks[p.rank]++;
    salvage += C.pieces[p.rank];
  }
}
assert.deepEqual(hits, {
  wood: 210,
  fabric: 150,
  paint: 130,
  parts: 60,
  coins: 100,
  piece: 150,
  plan: 200,
});
assert.deepEqual(ranks, [0, 120, 50, 27, 3]);
assert.equal(direct, 730);
assert.equal(coins, 7000);
assert.equal(salvage, 2075);
let offset = 0;
for (const [k, weight, n] of K.entries(s)) {
  const counts = {};
  for (let i = 0; i < 100; i++) {
    const rolls = [(offset + 0.5) / 1000, (i + 0.5) / 100];
    const x = K.draw(s, () => rolls.shift());
    const value = Object.values(x)[0];
    counts[value] = (counts[value] || 0) + 1;
  }
  if (!n)
    assert.deepEqual(
      s.materials[k].map((q) => counts[q]),
      [50, 30, 15, 5],
    );
  else if (k === 'limited') {
    const list = C.sets[s.set].filter((p) => p.rank === n);
    for (const p of list) assert(Math.abs(counts[p.id] - 100 / list.length) < 1);
  } else assert.equal(counts[n], 100);
  offset += weight;
}
assert.equal(offset, 1000);
for (const [rank, r] of Object.entries(C.recycle)) {
  const expected = r.button.reduce((a, n, i) => a + i * n, 0) / 100;
  assert.equal(expected, [0, 0, 0, 0.03, 0.5][rank]);
  console.log(
    rank,
    'mean drops',
    Object.values(r)
      .slice(0, -1)
      .map(([a, b]) => (a + b) / 2),
    expected,
  );
}
const daily = (C.gift.amount * 24) / C.gift.hours;
const pulls = (60 * daily) / s.cost;
console.log('60d', {
  pulls,
  secretChance: 1 - 0.997 ** pulls,
  pieces: (pulls * (direct + salvage)) / 1000,
  coins: daily * 60 * C.trades[5][1].coins,
});
console.log('PASS workshop');
// Additional fixtures: no changing the inventory of a displayed plush,
// and no deduction if a season contains broken probability data.
room.plush = { shelf: ['2', '2'] };
reject(cmd('recycle', { selection: { 2: 1 } }));   /* 분해 기능 자체가 없다 */
env.now = start;
w().stock.gem = 3;
s.weights.materials.wood--;
reject(cmd('draw'));
s.weights.materials.wood++;
s.amountWeights[0]--;
reject(cmd('draw'));
s.amountWeights[0]++;
env.rng = () => 0.55;
apply(cmd('draw'));
assert.equal(state.coins, 150);
assert.equal(w().stock.gem, 0);

const salvageCoins = C.trades[5][1].coins;
for (const [i, price] of [3, 5, 8, 15].entries()) {
  const buttonReturn = [0, 0, 0.03, 0.5][i] * salvageCoins;
  const best = Math.max(price, buttonReturn);
  console.log(
    'break-even wins per attempt, rank',
    i + 1,
    Object.values(C.prices).map((cost) => +(cost / best).toFixed(3)),
  );
}
console.log('PASS protection and economy');
w().stock.gem = 29;
reject(cmd('draw', { count: 10 }));
w().stock.gem = 30;
reject(cmd('draw', { count: 2 }));
const batch = cmd('draw', { count: 10 });
env.rng = () => 0.9999;
const prev = w().plans[secret] || 0;
assert.equal(apply(batch).results.length, 10);
assert.equal(w().plans[secret], prev + 10);
assert.equal(w().stock.gem, 0);
reject(batch);
console.log('PASS batch');

/* ---------- 천장 3분류 · 2027-01-15 겹침 시즌 · 상시 도안 뽑기 1보석 ---------- */
assert.deepEqual(C.exchange.always, [0, 30, 60, 150, 600]);
assert.deepEqual(C.exchange.season, [0, 25, 50, 120, 500]);
assert.deepEqual(C.exchange.seasonNew, [0, 25, 50, 120, 500]);
assert.equal(K.exchangeOf(K.always()), C.exchange.always);
assert.equal(K.exchangeOf(s), C.exchange.season);
assert.equal(K.exchangeOf(antique), C.exchange.seasonNew);
assert.equal(K.always().cost, 1);   /* 상시 도안 뽑기 1보석 유지 */
assert.equal(s.cost, 3);
assert.equal(antique.cost, 3);
assert.equal(C.sets.antique.length, 13);
assert.deepEqual(
  C.sets.antique.map((x) => x.rank),
  [1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 4],
);
let ovState = {
  coins: 20, coinsEarned: 0, peakCoins: 20, got: {}, found: {},
  workshop: { revision: 0, stock: { gem: 100, piece: 5000 }, plans: {}, locked: {}, crafted: {}, gift: -1 },
};
const ovRoom = { owned: {}, partner: 'buddy' };
const ovEnv = { now: overlap, rng: () => 0.99999, doll: () => ({ stars: 2 }), item: () => ({ slot: 'wall_left' }) };
const ovCmd = (action, extra = {}) => ({ action, revision: ovState.workshop.revision, ...extra });
function ovApply(c) {
  const before = JSON.stringify(ovState);
  const result = K.transact(ovState, ovRoom, c, ovEnv);
  assert.equal(JSON.stringify(ovState), before);
  ovState = result.next;
  return result.gains;
}
function ovReject(c) {
  const before = JSON.stringify(ovState);
  assert.throws(() => ovApply(c));
  assert.equal(JSON.stringify(ovState), before);
}
const ovStock = () => ovState.workshop.stock;
/* 겹침 시점: 크리스마스(3보석) · 골동품(3보석) · 상시(1보석) 모두 뽑기 가능 */
ovApply(ovCmd('draw', { season: s.id, count: 1 }));
assert.equal(ovStock().gem, 97);
ovApply(ovCmd('draw', { season: antique.id, count: 1 }));
assert.equal(ovStock().gem, 94);
ovApply(ovCmd('draw', { season: 'always_starlit', count: 1 }));
assert.equal(ovStock().gem, 93);   /* 상시는 1보석 */
assert.equal(ovState.workshop.plans[C.sets.antique.find((x) => x.rank === 4).id], 1);
/* 천장(조각 교환): 시즌 25 · 신규 시즌 25 · 상시 30 */
ovApply(ovCmd('exchange', { id: 'xmas_wreath', season: s.id }));
assert.equal(ovStock().piece, 4975);
ovApply(ovCmd('exchange', { id: 'antique_floor', season: antique.id }));
assert.equal(ovStock().piece, 4950);
ovApply(ovCmd('exchange', { id: 'starlit_clock', season: 'always_starlit' }));
assert.equal(ovStock().piece, 4920);
/* 4성 SECRET 천장: 시즌 500 · 신규 시즌 500 · 상시 600 */
ovApply(ovCmd('exchange', { id: 'xmas_snow_fx', season: s.id }));
ovApply(ovCmd('exchange', { id: 'antique_room_fx', season: antique.id }));
ovApply(ovCmd('exchange', { id: 'starlit_secret', season: 'always_starlit' }));
assert.equal(ovStock().piece, 4920 - 500 - 500 - 600);
/* 크리스마스가 끝난 2/15 — 골동품은 계속 열리고 크리스마스 뽑기·교환만 막힌다 */
ovEnv.now = Date.parse('2027-02-15T12:00:00+09:00');
ovReject(ovCmd('draw', { season: s.id, count: 1 }));
ovReject(ovCmd('exchange', { id: 'xmas_wreath', season: s.id }));
ovApply(ovCmd('draw', { season: antique.id, count: 1 }));
assert.equal(ovStock().gem, 90);
/* 골동품도 끝난 3/1 — 상시 뽑기는 늘 열려 있다 */
ovEnv.now = Date.parse('2027-03-01T00:00:00+09:00');
ovReject(ovCmd('draw', { season: antique.id, count: 1 }));
ovReject(ovCmd('exchange', { id: 'antique_floor', season: antique.id }));
ovApply(ovCmd('draw', { season: 'always_starlit', count: 1 }));
assert.equal(ovStock().gem, 89);
console.log('PASS ceiling 3-tier & overlap season');
