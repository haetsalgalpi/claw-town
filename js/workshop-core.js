// 입력 세이브를 수정하지 않는다. 검증과 추첨이 모두 끝난 사본만 호출자가 저장한다.
(function (root) {
  const C = root.WorkshopData;
  const plans = new Map();
  for (const group of Object.values(C.sets))
    for (const item of group) {
      if (plans.has(item.id)) throw Error('중복 도안 ' + item.id);
      plans.set(item.id, { ...item, limited: true });
    }
  const requireOk = (ok, msg) => {
    if (!ok) throw Error(msg);
  };
  const positive = (n) => Number.isSafeInteger(n) && n > 0;
  /* 시즌 뽑기 — 기간이 열린 시즌 전체(상시 뽑기는 제외).
     기간이 겹치면(예: 2027-01 크리스마스 + 골동품 가게) 둘 다 열린다. */
  const actives = (now) =>
    C.seasons.filter((s) => s.kind !== 'always' && Date.parse(s.start) <= now && now < Date.parse(s.end));
  /* 호환용 — 열린 시즌 중 첫 번째. 열린 시즌이 없으면 undefined */
  const active = (now) => actives(now)[0];
  /* 상시 뽑기 — 기간 없이 늘 열려 있는 도안 세트 */
  const always = () => C.seasons.find((s) => s.kind === 'always') || null;
  const byId = (id) => C.seasons.find((s) => s.id === id) || null;
  /* 천장(도안 조각 교환) 단가 — 뽑기 종류 3분류: always / season / seasonNew */
  const exchangeOf = (s) => {
    if (!s) return C.exchange.always;
    if (s.kind === 'always') return C.exchange.always;
    return C.exchange[s.exchangeType] || C.exchange.season;
  };
  const period = (now) => Math.floor((now / 3600000 + C.gift.offset) / C.gift.hours);
  /* 저장본이 옛 버전의 불완전한 모양({stock, revision} 만 있는 등)이어도
     읽는 쪽(공방 탭·파코 대사·마이룸 재고)이 빠진 항목 때문에 멈추지 않게 기본값을 채운다. */
  const blankInventory = () => ({ revision: 0, stock: {}, plans: {}, locked: {}, crafted: {}, gift: -1 });
  const inventory = (state) => {
    const w = state && state.workshop;
    if (!w || typeof w !== 'object' || Array.isArray(w)) return blankInventory();
    const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    return {
      ...blankInventory(),
      ...w,
      revision: Number.isSafeInteger(w.revision) ? w.revision : 0,
      stock: obj(w.stock),
      plans: obj(w.plans),
      locked: obj(w.locked),
      crafted: obj(w.crafted),
      gift: Number.isSafeInteger(w.gift) ? w.gift : -1,
    };
  };
  const recipe = (p) => C.overrides[p.id] ?? p.cost ?? C.recipes[p.rank];
  const entries = (s) => [
    ...Object.entries(s.weights.materials),
    ...Object.entries(s.weights.coins).map(([n, w]) => ['coins', w, +n]),
    ...Object.entries(s.weights.pieces).map(([n, w]) => ['piece', w, +n]),
    ...Object.entries(s.weights.limited).map(([n, w]) => ['limited', w, +n]),
  ];
  function pick(rows, total, rng) {
    requireOk(
      rows.every((r) => positive(r[1])) && rows.reduce((a, r) => a + r[1], 0) === total,
      '확률 설정 오류',
    );
    let roll = Math.floor(rng() * total);
    const row = rows.find((r) => (roll -= r[1]) < 0);
    requireOk(row, '추첨 오류');
    return row;
  }
  const choose = (list, rng) => list[Math.floor(rng() * list.length)];
  const amount = ([lo, hi], rng) => lo + Math.floor(rng() * (hi - lo + 1));
  function draw(s, rng) {
    const [kind, , n] = pick(entries(s), 1000, rng);
    requireOk(
      s.amountWeights.every(positive) && s.amountWeights.reduce((a, b) => a + b, 0) === 100,
      '수량 확률 오류',
    );
    for (const key of Object.keys(s.weights.materials)) {
      const amounts = s.materials[key];
      requireOk(
        ['wood', 'fabric', 'paint', 'parts'].includes(key) &&
          amounts.length === s.amountWeights.length &&
          amounts.every(positive),
        '재료 설정 오류',
      );
    }
    if (kind === 'piece' || kind === 'coins') return { [kind]: n };
    if (kind === 'limited') {
      const p = choose(
        C.sets[s.set].filter((x) => x.rank === n),
        rng,
      );
      requireOk(p && plans.has(p.id), '도안 설정 오류');
      return { plan: p.id };
    }
    const rows = s.amountWeights.map((weight, i) => [s.materials[kind][i], weight]);
    return { [kind]: pick(rows, 100, rng)[0] };
  }
  function displayed(room, id) {
    return Object.values(room.plush || {})
      .flat()
      .filter((x) => x === id).length;
  }
  function protection(id, w, room, doll) {
    if (!doll || doll.source === 'wish') return '보상 인형';
    if (room.partner === id) return '단짝';
    if (w.locked[id]) return '잠금';
    return '';
  }
  /* 분해 재료 ↔ 가구 효과 번호 (08 몽글솜 · 09 실타래 · 10 자투리 원단 · 11 별빛 단추) */
  const RECYCLE_FX = { cotton: '08', thread: '09', cloth: '10', button: '11' };
  function materialRemaining(state, key, now) {
    const row = C.materialShop[key];
    if (!row) return 0;
    const purchases = inventory(state).materialPurchases;
    const used = purchases?.period === period(now) ? purchases.counts[key] || 0 : 0;
    return Math.max(0, row[1] - used);
  }

  /* ---------- 상점 추천 특가 ----------
     · 한국 시간 00:00 에 날짜가 바뀐다. 그 날짜 문자열을 시드로 뽑으므로 같은 날에는
       모든 기기·계정에서 똑같은 재료가 뜨고, 다음 날 00:00 KST 에 새로 바뀐다.
     · 가격은 원가의 75%(최소 1코인), 구매 한도는 일반 재료 상점(12시간)의 절반을 24시간 동안. */
  const KST = 9 * 3600000;
  const RECOMMEND = C.recommend || { picks: 4, discountPct: 25 };
  const dayKey = (now) => new Date(now + KST).toISOString().slice(0, 10);
  const seedOf = (text) => {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  };
  const rngOf = (seed) => {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  /* 오늘의 추천 4종 — 정의 순서가 고정된 materialShop 키를 날짜 시드로 섞는다 */
  function recommendIds(now) {
    const keys = Object.keys(C.materialShop);
    const rng = rngOf(seedOf('claw-shop-deal:' + dayKey(now)));
    for (let i = keys.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = keys[i];
      keys[i] = keys[j];
      keys[j] = t;
    }
    return keys.slice(0, Math.min(RECOMMEND.picks, keys.length));
  }
  function recommendPrice(id) {
    const row = C.materialShop[id];
    return row ? Math.max(1, Math.round((row[0] * (100 - RECOMMEND.discountPct)) / 100)) : 0;
  }
  function recommendLimit(id) {
    const row = C.materialShop[id];
    return row ? Math.max(1, Math.floor(row[1] / 2)) : 0;
  }
  function recommendRemaining(state, id, now) {
    if (!C.materialShop[id]) return 0;
    const purchases = inventory(state).recommendPurchases;
    const used = purchases?.day === dayKey(now) ? purchases.counts?.[id] || 0 : 0;
    return Math.max(0, recommendLimit(id) - used);
  }

  function transact(state, room, cmd, env) {
    const { now, rng = Math.random, doll, item } = env;
    /* ✨ 가구 효과 — 호출자가 env.fx 로 넘긴 ctx 만 본다(fx 가 없으면 기존과 100% 같다) */
    const fx = env.fx || null;
    const fxUp = (e) => (fx ? fx.up(e) : 0);
    const fxChance = (e) => (fx ? fx.chance(e, rng) : false);
    const fxNotes = [];
    /* 발동 내역마다 출처를 붙인다 — '가구: ' · '음식: ' · '가구·음식: ' (식당 15분 효과 포함) */
    const fxSrc = (code) => {
      if (!fx || !fx.sourceOf) return '';
      const s = fx.sourceOf(code);
      return s.fx && s.food ? '가구·음식: ' : s.food ? '음식: ' : '가구: ';
    };
    const w = structuredClone(inventory(state));
    requireOk(cmd.revision === w.revision, '보유량이 바뀌었어요. 다시 확인해 주세요.');
    const next = { ...state, workshop: w };
    const { action, id } = cmd,
      open = actives(now),
      p = plans.get(id);
    const gains = {};
    function add(key, n) {
      requireOk(positive(n) && (C.names[key] || key === 'coins'), '수량 오류');
      if (key === 'coins') {
        next.coins += n;
        next.coinsEarned = (next.coinsEarned || 0) + n;
        next.peakCoins = Math.max(next.peakCoins || 0, next.coins);
        requireOk(positive(next.coins), '코인 범위 오류');
      } else {
        w.stock[key] = (w.stock[key] || 0) + n;
        requireOk(positive(w.stock[key]), '재료 범위 오류');
      }
      gains[key] = (gains[key] || 0) + n;
    }
    function spend(bag, key, n) {
      requireOk(positive(n) && positive(bag[key]) && bag[key] >= n, '보유 수량이 부족해요.');
      bag[key] -= n;
    }
    function receive(plan) {
      requireOk(plans.has(plan) && item(plan), '없는 도안이에요.');
      w.plans[plan] = (w.plans[plan] || 0) + 1;
      requireOk(positive(w.plans[plan]), '도안 수량 오류');
      gains.plan = plan;
    }
    if (action === 'material-buy') {
      const row = C.materialShop[id];
      requireOk(row && positive(cmd.count), '구매 수량 오류');
      requireOk(cmd.period === period(now), '재입고 시간이 바뀌었어요. 다시 확인해 주세요.');
      requireOk(cmd.count <= materialRemaining(state, id, now), '구매 한도를 초과했어요.');
      /* 재료 상점은 05 상점 할인 제외 — 가구 효과가 있어도 정가(row[0]) 그대로다 */
      const unit = row[0];
      requireOk(cmd.unit === unit, '가격이 바뀌었어요. 다시 확인해 주세요.');
      const cost = unit * cmd.count;
      requireOk(state.coins >= cost, '코인이 모자라요.');
      if (w.materialPurchases?.period !== period(now)) {
        w.materialPurchases = { period: period(now), counts: {} };
      }
      w.materialPurchases.counts[id] = (w.materialPurchases.counts[id] || 0) + cmd.count;
      next.coins -= cost;
      next.coinsSpent = (next.coinsSpent || 0) + cost;
      next.peakCoins = Math.max(next.peakCoins || 0, state.coins);
      add(id, cmd.count);
    } else if (action === 'recommend-buy') {
      /* 오늘의 추천 특가 — 오늘 뽑힌 4종만, 날짜가 바뀌었으면 거절한다 */
      requireOk(C.materialShop[id], '구매 수량 오류');
      requireOk(positive(cmd.count), '구매 수량 오류');
      requireOk(cmd.day === dayKey(now) && recommendIds(now).includes(id), '오늘의 추천 상품이 바뀌었어요. 다시 확인해 주세요.');
      requireOk(cmd.count <= recommendRemaining(state, id, now), '구매 한도를 초과했어요.');
      /* 추천 특가는 −25% 특가 그대로 — 05 할인을 겹치지 않는다 */
      const unit = recommendPrice(id);
      requireOk(cmd.unit === unit, '가격이 바뀌었어요. 다시 확인해 주세요.');
      const cost = unit * cmd.count;
      requireOk(state.coins >= cost, '코인이 모자라요.');
      if (w.recommendPurchases?.day !== dayKey(now)) {
        w.recommendPurchases = { day: dayKey(now), counts: {} };
      }
      w.recommendPurchases.counts[id] = (w.recommendPurchases.counts[id] || 0) + cmd.count;
      next.coins -= cost;
      next.coinsSpent = (next.coinsSpent || 0) + cost;
      next.peakCoins = Math.max(next.peakCoins || 0, state.coins);
      add(id, cmd.count);
    } else if (action === 'gift') {
      const slot = period(now);
      requireOk(w.gift < slot, '이번 선물은 이미 받았어요.');
      w.gift = slot;
      add('button', C.gift.amount);
    } else if (action === 'lock') {
      requireOk(doll(id) && state.got[id] > 0, '보유하지 않은 인형이에요.');
      w.locked[id] = !w.locked[id];
    } else if (action === 'recycle') {
      /* 인형 분해는 V1 에서 없어졌다 — 재료는 마법의 정원 수확으로 얻는다 */
      requireOk(false, '인형 분해는 정원 수확으로 옮겨졌어요.');
    } else if (action === 'cash') {
      spend(w.stock, 'piece', cmd.count);
      add('coins', cmd.count * C.pieceCoins);
    } else if (action === 'trade') {
      const [cost, reward] = C.trades[id];
      requireOk(positive(cmd.count), '교환 수량 오류');
      /* 14 재료 교환 비용 감소 — 횟수만큼 늘린 비용에 한 번에 적용 */
      const need = Object.fromEntries(Object.entries(cost).map(([k, n]) => [k, n * cmd.count]));
      const pay = fx ? fx.reduced(need, '14') : null;
      for (const [k, n] of Object.entries(pay ? pay.cost : need)) spend(w.stock, k, n);
      for (const [k, n] of Object.entries(reward)) add(k, n * cmd.count);
      if (pay && pay.pct) fxNotes.push(fxSrc('14') + '교환 비용 -' + pay.pct + '%');
      /* 15 교환 재료 1개 추가 획득 */
      const keys = Object.keys(reward);
      if (keys.length && fxChance('15')) {
        const k = keys[Math.floor(rng() * keys.length)];
        add(k, 1);
        fxNotes.push(fxSrc('15') + C.names[k] + ' 1개 추가');
      }
    } else if (action === 'ore-trade') {
      /* ⛏️ 원석 교환 — 광산 원석(ore·rainbow) ↔ 무지개 원석·별빛 단추.
         · 가구 효과 14·15는 기존 재료 교환 전용이라 여기에는 적용하지 않는다(비율 고정)
         · 입력 state 는 건드리지 않고 next.mine 사본만 고친다 */
      const pair = Array.isArray(C.oreTrades) ? C.oreTrades[id] : null;
      requireOk(Array.isArray(pair) && pair.length === 2, '없는 교환');
      const [cost, reward] = pair;
      requireOk(positive(cmd.count), '교환 수량 오류');
      const mineNum = (v) => {
        const x = Number(v);
        return Number.isSafeInteger(x) && x > 0 ? x : 0;
      };
      const srcMine = state.mine && typeof state.mine === 'object' && !Array.isArray(state.mine) ? state.mine : {};
      const mk = { ...srcMine };
      for (const [k, n] of Object.entries(cost)) {
        requireOk((k === 'ore' || k === 'rainbow') && positive(n), '교환 재료 오류');
        const need = n * cmd.count;
        requireOk(positive(need), '교환 수량 오류');
        const have = mineNum(mk[k]);
        requireOk(have >= need, '보유 수량이 부족해요.');
        mk[k] = have - need;
      }
      for (const [k, n] of Object.entries(reward)) {
        const amt = n * cmd.count;
        requireOk(positive(n) && positive(amt), '교환 수량 오류');
        if (k === 'ore' || k === 'rainbow') {
          const have = mineNum(mk[k]);
          requireOk(have + amt <= 1000000, '수량 범위 오류');
          mk[k] = have + amt;
          gains[k] = (gains[k] || 0) + amt;
        } else {
          add(k, amt);
        }
      }
      next.mine = mk;
    } else if (action === 'draw' || action === 'exchange') {
      /* 지금 화면이 보고 있는 뽑기(열린 시즌 전체 또는 상시)만 허용한다 */
      const pick = byId(cmd.season);
      requireOk(
        pick && (pick.kind === 'always' || open.includes(pick)),
        '뽑기 종류가 바뀌었어요. 다시 확인해 주세요.',
      );
      const rate = exchangeOf(pick);
      if (action === 'draw') {
        const count = cmd.count ?? 1;
        requireOk(count === 1 || count === 10, '뽑기 횟수 오류');
        spend(w.stock, 'gem', pick.cost * count);
        gains.results = [];
        for (let i = 0; i < count; i++) {
          const result = draw(pick, rng);
          gains.results.push(result);
          if (result.plan) receive(result.plan);
          else for (const [k, n] of Object.entries(result)) add(k, n);
          /* 19 별빛 보석 1개 반환 — 뽑기 한 번마다 판정 */
          if (fxChance('19')) {
            add('gem', 1);
            fxNotes.push(fxSrc('19') + '별빛 보석 1개 반환');
          }
        }
      } else {
        requireOk(
          C.sets[pick.set].some((x) => x.id === id),
          '이번 뽑기의 도안이 아니에요.',
        );
        /* 18 도안 교환 비용(조각) 감소 — 단가는 pick 종류(always/season/seasonNew)의 배열에서 읽는다 */
        const ex = fx ? fx.reduced({ piece: rate[p.rank] }, '18') : null;
        spend(w.stock, 'piece', ex ? ex.cost.piece : rate[p.rank]);
        if (ex && ex.pct) fxNotes.push(fxSrc('18') + '도안 교환 비용 -' + ex.pct + '%');
        receive(id);
      }
    } else {
      requireOk(p && item(id), '없는 도안이에요.');
      spend(w.plans, id, 1);
      if (action === 'break') {
        /* 17 도안 분해 보상(도안 조각) 증가 — 1성은 원래 0개라 그대로 둔다 */
        const base = C.pieces[p.rank];
        add('piece', base > 0 && fxUp('17') ? Math.max(1, Math.round(base * (1 + fxUp('17') / 100))) : base);
        if (base > 0 && fxUp('17')) fxNotes.push(fxSrc('17') + '도안 분해 보상 +' + fxUp('17') + '%');
      } else if (action === 'craft') {
        requireOk(!room.owned[id] && !w.crafted[id], '이미 보유한 가구예요.');
        /* 16 가구 제작 비용 감소 — 재료별 최소 1개 */
        const cost = fx ? fx.reduced(recipe(p), '16') : null;
        for (const [k, n] of Object.entries(cost ? cost.cost : recipe(p))) spend(w.stock, k, n);
        if (cost && cost.pct) fxNotes.push(fxSrc('16') + '제작 비용 -' + cost.pct + '%');
        w.crafted[id] = true;
        gains.furniture = id;
      } else throw Error('잘못된 작업');
    }
    w.revision++;
    /* ✨ 가구 효과 발동 내역 — Object.entries·JSON 에는 보이지 않게(결과 카드 그림 보호) */
    if (fxNotes.length) Object.defineProperty(gains, 'fx', { value: fxNotes, enumerable: false });
    return { next, gains };
  }
  root.WorkshopCore = {
    transact,
    materialRemaining,
    dayKey,
    recommendIds,
    recommendPrice,
    recommendLimit,
    recommendRemaining,
    active,
    actives,
    always,
    byId,
    exchangeOf,
    period,
    inventory,
    recipe,
    entries,
    plans,
    protection,
    displayed,
    draw,
  };
})(globalThis);
