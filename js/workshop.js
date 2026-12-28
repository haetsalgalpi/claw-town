(function () {
  'use strict';
  const C = WorkshopData,
    K = WorkshopCore,
    D = MyRoomData,
    { game, storage } = ClawTown;
  const $ = (id) => document.getElementById(id);
  const bag = () => K.inventory(game.state);
  const item = D.itemById;
  /* ✨ 가구 효과 — 공방 화면과 거래가 같은 값을 보도록 한 곳에서 읽는다 */
  const fx = () => {
    try {
      return window.FurnitureFX && window.FurnitureFX.current ? window.FurnitureFX.current() : null;
    } catch (e) {
      return null;
    }
  };
  /* 제작 비용(16) · 도안 교환 비용(18) — 장착이 없으면 원가 그대로 */
  const craftCost = (p) => {
    const c = fx();
    const base = K.recipe(p);
    return c && c.any() ? c.reduced(base, '16').cost : base;
  };
  /* 천장(도안 조각 교환) 단가 — pick 종류(always/season/seasonNew)별 배열에서 읽는다 */
  const piecesCost = (rank, pick) => {
    const c = fx();
    const base = K.exchangeOf(pick)[rank];
    if (!c || !c.any()) return base;
    return c.reduced({ piece: base }, '18').cost.piece;
  };
  for (const p of K.plans.values()) {
    if (p.existing) {
      item(p.id).craftOnly = true;
      continue;
    }
    const base = item(p.base);
    D.registerItem({
      ...base,
      ...p,
      theme: null,
      price: null,
      limited: true,
      craftOnly: true,
      desc: '공방에서 만든 시즌 가구 · ' + p.name,
    });
  }
  $('pushPrice').textContent = C.prices.theme + '코인';

  // The profile holds both consumed resources and permanent craft receipts.
  // Replay missing room grants after interruption, without charging again.
  function reconcile() {
    WorkshopPractice.reconcile();
    const ids = Object.keys(bag().crafted || {});
    if (ids.length) MyRoom.absorbOwned(ids);
  }
  function commit(cmd) {
    const account = ClawCloud.account;
    const saved = storage.get('profile', null);
    const room = storage.get('myroom', MyRoom.state);
    if (
      cmd.owner !== account?.id ||
      (storage.get('account', null)?.id || null) !== (account?.id || null) ||
      (account && String(account.id) !== storage.get('saveOwner', null)) ||
      (saved &&
        (K.inventory(saved).revision !== bag().revision ||
          saved.coins !== game.state.coins ||
          JSON.stringify(saved.got) !== JSON.stringify(game.state.got)))
    ) {
      throw Error('저장 기록이 바뀌었어요. 새로고침해 주세요.');
    }
    const { next, gains } = K.transact(game.state, room, cmd, {
      now: Date.now(),
      item,
      doll: game.dollById,
      fx: fx(),
    });
    window.Paco?.transaction(next, cmd, gains);
    if (!storage.set('profile', next)) throw Error('저장 실패 · 저장 공간을 확인해 주세요.');
    Object.assign(game.state, next);
    if (gains.furniture) reconcile();
    game.refreshWallet();
    /* 🛡️ 도안 뽑기·교환·제작 결과는 5초 디바운스를 기다리지 않고 바로 서버에 올린다.
       기기를 바로 바꾸거나 앱을 닫아도 방금 얻은 도안·가구가 사라지지 않게. */
    try { if (window.ClawCloud && window.ClawCloud.pushSave) window.ClawCloud.pushSave(); } catch (e) {}
    return gains;
  }
  const labels = { ...C.names, coins: '코인', ore: '일반 원석', rainbow: '무지개 원석' };
  const amounts = (obj) =>
    Object.entries(obj)
      .map(([key, n]) => labels[key] + ' ' + n)
      .join(' · ');
  /* 인형 분해는 V1 에서 정원 수확으로 옮겼다 — 탭에서 뺀다 */
  const tabs = ['재료 교환', '도안 뽑기', '가구 제작', '도안 교환', '재료 보관함', '장신구', '인형 각성'];
  let tab = -1,
    lastAction = -Infinity,
    period,
    current;
  const button = (action, id, label, disabled = false) =>
    '<button type="button" data-ws="' +
    action +
    '" data-id="' +
    id +
    '" ' +
    (disabled ? 'disabled' : '') +
    '>' +
    label +
    '</button>';
  const row = (title, sub, actions, art = '') =>
    '<article>' +
    art +
    '<div><b>' +
    title +
    '</b><small>' +
    sub +
    '</small></div><footer>' +
    actions +
    '</footer></article>';
  const canPay = (cost) => Object.entries(cost).every(([k, n]) => bag().stock[k] >= n);
  const grade = (n) => (n === 4 ? 'SECRET' : '★'.repeat(n));
  const icons = ['exchange', 'gacha', 'craft', 'blueprint_exchange', 'inventory', 'accessory', 'awaken'];
  const img = (key, size = 32) =>
    '<img class="ws-icon" src="' +
    (key === 'coins'
      ? 'assets/ui/wish_coin.png'
      : key === 'ore'
        ? 'assets/mine/tiles/t03.webp'
        : key === 'rainbow'
          ? 'assets/mine/tiles/t09.webp'
          : 'assets/workshop/' + key + '.webp') +
    '" width="' +
    size +
    '" height="' +
    size +
    '" alt="">';
  const qty = (k) => bag().stock[k] || 0;
  /* 원석은 공방 재고가 아니라 광산 세이브(game.state.mine)에 있다 */
  const oreQty = (k) => {
    const m = game && game.state && game.state.mine;
    const v = m ? Number(m[k]) : 0;
    return Number.isSafeInteger(v) && v > 0 ? v : 0;
  };
  const haveOf = (k) => (k === 'ore' || k === 'rainbow' ? oreQty(k) : qty(k));
  const groups = [
    ['정원 재료', 'cotton', 'thread', 'cloth', 'button'],
    ['가구 제작 재료', 'wood', 'fabric', 'paint', 'parts', 'gem'],
    ['기타 재화', 'piece'],
  ];
  const info = {
    cotton: '포근한 솜뭉치 · 정원 수확 → 목재, 패브릭 교환',
    thread: '촘촘히 감은 실 · 정원 수확 → 패브릭, 페인트 교환',
    cloth: '작은 천 조각 · 정원 수확 → 장식 부품 교환',
    button: '별을 새긴 단추 · 상점 무료 선물 또는 정원 수확 → 보석, 재료, 코인 교환',
    wood: '가구의 뼈대',
    fabric: '부드러운 덮개',
    paint: '색을 입히는 마감재',
    parts: '반짝이는 손잡이와 경첩',
    gem: '별빛을 담은 보석 · 별빛 단추 교환 → 도안 뽑기, 고급 가구 제작',
    piece: '시즌이 지나도 남는 조각 · 도안 뽑기 또는 분해 → 한정 도안, 코인 교환',
  };
  function inventory() {
    return (
      (Object.keys(info).some(qty)
        ? ''
        : '<center>' + img('empty', 88) + '<p>아직 모은 재료가 없어요.</p></center>') +
      groups
        .map(
          ([title, ...keys]) =>
            '<h3>' +
            title +
            '</h3><div class="ws-grid">' +
            keys
              .map((k) => button('info', k, img(k, 56) + labels[k] + '<b>' + qty(k) + '</b>'))
              .join('') +
            '</div>',
        )
        .join('')
    );
  }
  function gift() {
    const host = $('buttonGift');
    if (!host) return;
    const hours = Array.from({ length: 24 / C.gift.hours }, (_, i) => i * C.gift.hours + '시').join(
      ' · ',
    );
    const taken = bag().gift >= K.period(Date.now());
    host.innerHTML =
      '<article class="shop-good featured"><span class="shop-good-art">' +
      img('button', 42) +
      '</span><div class="shop-good-body"><b class="shop-good-name">무료 별빛 단추 ×' +
      C.gift.amount +
      '</b><span class="shop-good-desc">매일 ' +
      hours +
      ' 갱신 (한국 시간)</span>' +
      (taken ? '<small>다음 수령 ' + (new Date(Date.now() + 9 * 3600000).getUTCHours() < 12 ? '12:00' : '00:00') + ' KST</small>' : '') + '</div>' +
      '<button class="shop-good-buy' +
      (taken ? ' poor' : '') +
      '" data-ws="gift"' +
      (taken ? ' disabled' : '') +
      '>' +
      (taken ? '수령 완료' : '무료 받기') +
      '</button></article>';
  }
  function seasonCard(s) {
    if (!s) return '<h3>다음 시즌 준비 중</h3><p>보유한 도안은 공방에서 계속 제작할 수 있어요.</p>';
    const group = C.sets[s.set];
    const total = group.filter((x) => MyRoom.state.owned[x.id]).length;
    const always = s.kind === 'always';
    return (
      img('seal', 42) +
      '<h3>' +
      s.name +
      (always ? ' · 상시' : ' · ' + Math.ceil((Date.parse(s.end) - Date.now()) / 86400000) + '일 남음') +
      '</h3><p>' +
      (always
        ? '기간 없이 언제나 뽑을 수 있어요 · 한국 시간'
        : s.start.slice(0, 10) + ' ~ ' + s.end.slice(0, 10) + ' 0시 전까지 · 한국 시간') +
      '</p><b>한정 가구 ' +
      total +
      ' / ' +
      group.length +
      '</b>'
    );
  }
  /* 시즌 이벤트 패널 — 열린 시즌 전부를 카드로 보여 준다(1월 겹침 대응) */
  function season() {
    const list = K.actives(Date.now());
    const host = $('seasonPanel').querySelector('.season-notice');
    host.innerHTML =
      (list.length ? list.map(seasonCard).join('') : seasonCard(null)) +
      '<p><button class="btn primary" data-go="workshop">공방으로 가기</button></p>';
  }
  function updateCash() {
    const input = $('wsCount'),
      n = input.valueAsNumber;
    const valid = Number.isSafeInteger(n) && n > 0 && n <= bag().stock.piece;
    $('wsPreview').textContent = valid
      ? '조각 ' + n + '개 소모 → ' + n * C.pieceCoins + '코인 획득'
      : '보유 수량 안에서 입력해 주세요.';
    $('bench').querySelector('[data-ws=cash]').disabled = !valid;
    return valid;
  }
  function trades() {
    return (
      C.trades
        .map(
          ([cost, out], i) =>
            (i === 0 ? '<h3>정원 재료 → 제작 재료</h3>' : i === 4 ? '<h3>별빛 단추 특별 교환</h3>' : '') +
            row(
              amounts(out),
              '<output></output>',
              '<input type="number" min="1" value="1" aria-label="교환 횟수"><button class="max">최대</button>' +
                button('trade', i, '교환'),
              img(Object.keys(out)[0], 48),
            ),
        )
        .join('') + oreTrades() + cash()
    );
  }
  /* ⛏️ 원석 교환 — 일반 원석 30 → 무지개 원석 1 · 무지개 원석 10 → 별빛 단추 1 */
  function oreTrades() {
    return (
      '<h3>⛏️ 원석 교환</h3>' +
      '<p class="ws-fx-note ws-ore-warn">⚠️ 판매 단가 기준으로는 손해예요 — 일반 원석 30개(판매 120코인) → 무지개 원석 1개(판매 30코인 · -75%)</p>' +
      '<p class="ws-fx-note ws-ore-warn">무지개 원석 10개(판매 300코인) → 별빛 단추 1개(교환 50코인 · -83%)</p>' +
      C.oreTrades
        .map(([cost, out], i) =>
          row(
            amounts(out),
            '<output></output>',
            '<input type="number" min="1" value="1" aria-label="교환 횟수"><button class="max">최대</button>' +
              button('ore-trade', i, '교환'),
            '<span class="ws-pair">' + img(Object.keys(cost)[0], 32) + '<i>→</i>' + img(Object.keys(out)[0], 32) + '</span>',
          ),
        )
        .join('')
    );
  }
  /* 교환 줄 — 수량 입력·최대 버튼·부족 시 비활성 (재료 교환·원석 교환 공통) */
  function bindTradeRow(b, list) {
    const pair = list && list[b.dataset.id];
    if (!pair) return;
    const [cost, reward] = pair,
      a = b.closest('article'),
      input = a.querySelector('input');
    const max = Math.min(...Object.entries(cost).map(([k, n]) => Math.floor(haveOf(k) / n)));
    input.max = Math.max(0, max);
    input.oninput = () => {
      const count = input.valueAsNumber;
      b.disabled = !input.checkValidity() || !Number.isSafeInteger(count) || count < 1;
      a.querySelector('output').textContent =
        Object.entries(cost)
          .map(([k, n]) => labels[k] + ' ' + haveOf(k) + ' / ' + n * (count || 0))
          .join(' · ') +
        ' → ' +
        Object.entries(reward)
          .map(([k, n]) => labels[k] + ' ' + n * (count || 0))
          .join('');
    };
    a.querySelector('.max').onclick = () => {
      input.value = max;
      input.oninput();
    };
    input.oninput();
  }
  function cash() {
    const max = qty('piece');
    return row(
      '조각 1개당 ' + C.pieceCoins + '코인',
      '<output id="wsPreview" aria-live="polite"></output>',
      '<input id="wsCount" type="number" aria-label="교환할 도안 조각" min="1" max="' +
        max +
        '" value="' +
        Math.min(1, max) +
        '"><button type="button" id="wsMax">최대</button>' +
        button('cash', '', '코인 교환', true),
    );
  }
  /* 도안 뽑기 — 열린 시즌 N개 + 상시 뽑기
     · 시즌 뽑기: 지금 기간이 열린 시즌마다 탭 하나(1월엔 크리스마스 + 골동품 가게 둘 다)
     · 상시 뽑기: 별빛 오두막 세트 — 기간 없이 언제나, 13번째 SECRET 「소원을 담은 별」 포함
     · drawTab 에는 시즌 id 또는 'always' 를 적는다. null 이면 열린 첫 시즌(없으면 상시)을 자동으로 고른다. */
  let drawTab = null;
  /* 지금 그릴 뽑기 — 열린 시즌 중 고른 것, 없으면 늘 열린 상시 */
  function drawPick(actives) {
    const always = K.always();
    if (drawTab === 'always') return always || actives[0] || null;
    const picked = actives.find((x) => x.id === drawTab);
    return picked || actives[0] || always || null;
  }
  function drawTabHeader(actives, always, picked) {
    function chip(id, label, sub, on) {
      return (
        '<button type="button" role="tab" aria-selected="' +
        (on ? 'true' : 'false') +
        '" class="ws-dtab' +
        (on ? ' on' : '') +
        '" data-ws="drawtab" data-id="' +
        id +
        '"><b>' +
        label +
        '</b><small>' +
        sub +
        '</small></button>'
      );
    }
    return (
      '<div class="ws-dtabs" role="tablist" aria-label="도안 뽑기 종류">' +
      actives.map((x) => chip(x.id, '시즌 뽑기', x.name, picked === x)).join('') +
      (always ? chip('always', '상시 뽑기', always.name, picked === always) : '') +
      '</div>'
    );
  }
  function draw(actives) {
    const always = K.always();
    const t = drawPick(actives);
    const showAlways = !!t && t.kind === 'always';
    const head = drawTabHeader(actives, always, t);
    const host = $('bench');
    /* 뽑기 명령이 어느 세트인지 알 수 있게 지금 보고 있는 뽑기를 심어 둔다 */
    if (t && host) host.dataset.season = t.id;
    if (!t) return head + seasonCard(null);
    const rates = K.entries(t).map(([kind, weight, n]) => {
      const rate = weight / 10;
      if (kind === 'limited') {
        const list = C.sets[t.set].filter((x) => x.rank === n);
        return (
          '<p><b>' +
          grade(n) +
          ' 도안 · ' +
          rate +
          '%</b><br>각 ' +
          Number((rate / list.length).toFixed(4)) +
          '% · ' +
          list.map((x) => item(x.id).name).join(', ') +
          '</p>'
        );
      }
      if (n) return '<p>' + labels[kind] + ' ' + n + ' · ' + rate + '%</p>';
      return (
        '<p><b>' +
        labels[kind] +
        ' · ' +
        rate +
        '%</b><br>당첨 후 수량 확률 · ' +
        t.materials[kind].map((qty, i) => qty + '개 ' + t.amountWeights[i] + '%').join(' / ') +
        '</p>'
      );
    });
    return (
      head +
      '<div class="ws-season">' +
      seasonCard(t) +
      '<div>' +
      img('closed', 116) +
      '</div>' +
      '<p>별빛 보석 ' +
      qty('gem') +
      '개 보유</p>' +
      [1, 10]
        .map((n) => button('draw', n, n + '회 뽑기 · 보석 ' + t.cost * n, !canPay({ gem: t.cost * n })))
        .join(' ') +
      '</div><details><summary>' +
      (showAlways ? '상시' : '시즌 한정') +
      ' 가구 ' +
      C.sets[t.set].length +
      '종</summary><div class="ws-grid">' +
      C.sets[t.set]
        .map(
          (p) =>
            '<div><img width="60" height="60" src="' +
            item(p.id).img +
            '" alt=""><br>' +
            grade(p.rank) +
            '<br>' +
            item(p.id).name +
            '</div>',
        )
        .join('') +
      '</div></details><details><summary>전체 당첨 확률</summary>' +
      rates.join('') +
      '</details>'
    );
  }
  function catalog(actives, exchange) {
    const always = K.always();
    /* 도안 교환 — 열린 시즌 전부(겹치면 둘 다) + 상시(별빛 오두막) 세트를 함께 보여 준다 */
    const exSets = exchange
      ? [
          ...actives.flatMap((x) => C.sets[x.set]),
          ...(always ? C.sets[always.set] : []),
        ]
      : [];
    const w = bag();
    const ids = exchange
      ? exSets.map((p) => p.id)
      : Object.keys(w.plans).filter((id) => w.plans[id] > 0 && K.plans.has(id));
    return (
      ids
        .map((id) => {
          const p = K.plans.get(id),
            it = item(id),
            cost = craftCost(p),
            owned = MyRoom.state.owned[id] || w.crafted[id];
          /* 이 도안이 속한 뽑기(열린 시즌/상시)로 천장 단가를 고른다 */
          const owner = C.seasons.find((x) => C.sets[x.set].some((y) => y.id === id));
          const pieces = piecesCost(p.rank, owner);
          /* ✨ 가구 효과 — 도안·제작 목록에서도 효과와 등급을 바로 보이게 */
          const fx = window.FurnitureFX && window.FurnitureFX.hasEffect(id) ? window.FurnitureFX : null;
          const fxLine = fx
            ? '<br><span class="ws-fx"><b>' + (fx.grade(id) || '') + '</b> ' +
              fx.iconHtml(fx.effect(id)?.no) + ' ' + fx.label(id) + '</span>'
            : '';
          const title =
            img('plan' + p.rank, 36) +
            (C.seasons.find((s) => C.sets[s.set].some((x) => x.id === id))?.name || '별빛 오두막') +
            '<br>' +
            grade(p.rank) +
            ' ' +
            it.name +
            fxLine;
          const sub =
            '도안 ' +
            (w.plans[id] || 0) +
            '장' +
            (owned ? ' · 가구 보유' : '') +
            '<br>' +
            (exchange
              ? '한정 조각 ' + pieces + '개'
              : '보유 / 필요<br>' +
                Object.entries(cost)
                  .map(
                    ([k, n]) =>
                      '<span style="color:' +
                      (qty(k) >= n ? '#377067' : '#ad4338') +
                      '">' +
                      img(k, 23) +
                      labels[k] +
                      ' ' +
                      qty(k) +
                      ' / ' +
                      n +
                      '</span>',
                  )
                  .join(' · '));
          const actions = exchange
            ? button('exchange', id, '도안 교환', !canPay({ piece: pieces })) +
              (w.plans[id] ? button('break', id, '조각 ' + C.pieces[p.rank] + '개로 분해') : '')
            : button(
                'craft',
                id,
                owned ? '보유 중' : canPay(cost) ? '제작' : '재료 부족',
                !!owned || !canPay(cost),
              ) + button('break', id, '조각 ' + C.pieces[p.rank] + '개로 분해');
          return row(title, sub, actions, '<img src="' + it.img + '" alt="">');
        })
        .join('') ||
      img('emptyplan', 100) +
        '<p>보유한 도안이 없어요. 도안 뽑기에서 별빛 보석을 모아 도안을 뽑아 보세요.</p>'
    );
  }
  /* 🏮 천장 전등 히트박스 — 작은 작업실(atelier) 진입
     · 공방 배경은 864×1536 원화를 `right top / cover` 로 깐다
     · 전등 차양의 오른쪽 아래(그림 x 430~560 · y 145~245)가 헤더·이용 가이드 버튼과 겹치지 않는 자리
     · 화면에 맞춘 배율·잘림을 적용하고 최소 44px 를 보장한다 */
  const LAMP_IMG = { x0: 430, y0: 145, x1: 560, y1: 245 };
  const LAMP_BG = { w: 864, h: 1536 };
  function placeLamp(host) {
    host = host || $('bench');
    const el = host && host.querySelector('.ws-lamp');
    if (!el) return;
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    const s = Math.max(w / LAMP_BG.w, h / LAMP_BG.h);
    const dw = LAMP_BG.w * s, dh = LAMP_BG.h * s;
    const ox = w - dw, oy = 0; /* background-position: right top */
    let left = ox + LAMP_IMG.x0 * s, top = oy + LAMP_IMG.y0 * s;
    let right = ox + LAMP_IMG.x1 * s, bottom = oy + LAMP_IMG.y1 * s;
    if (right - left < 44) { const cx = (left + right) / 2; left = cx - 22; right = cx + 22; }
    if (bottom - top < 44) { const cy = (top + bottom) / 2; top = cy - 22; bottom = cy + 22; }
    el.style.left = left + 'px';
    el.style.top = top + 'px';
    el.style.width = (right - left) + 'px';
    el.style.height = (bottom - top) + 'px';
  }
  /* 💍 장신구 — workshop-mine.js 가 그린다 */
  function accessory() {
    setTimeout(function () { if (window.WorkshopMine) window.WorkshopMine.render(); }, 0);
    return '<div id="accPanel" class="ws-acc"></div>';
  }
  /* ✨ 인형 각성 — workshop-awaken.js 가 그린다 */
  function awaken() {
    setTimeout(function () { if (window.WorkshopAwaken) window.WorkshopAwaken.render(); }, 0);
    return '<div id="awakenPanel" class="ws-awaken"></div>';
  }
  function render() {
    const actives = K.actives(Date.now()),
      w = bag(),
      host = $('bench');
    if (WorkshopPractice.render(host, { tabs, icons, img, amounts, grade, reveal, render })) return;
    host.dataset.season = '';
    host.dataset.revision = w.revision;
    const home = tab < 0;
    host.classList.toggle('ws-home', home);
    host.innerHTML =
      '<header>' +
      (home ? '<button data-go="map">‹ 마을</button>' : button('tab', -1, '‹ 공방')) +
      '<strong>' +
      (home ? '파코의 공방' : tabs[tab]) +
      '</strong><span>' +
      img('button', 26) +
      qty('button') +
      ' ' +
      img('gem', 26) +
      qty('gem') +
      '</span></header>' +
      (home
        ? '<button class="ws-replay">공방 이용 가이드 다시 보기</button><nav>' + tabs.map((name, i) => button('tab', i, img(icons[i], 65) + name)).join('') + '</nav>'
        : '<div class="ws-panel">' +
          [
            trades,
            draw,
            catalog,
            (list) =>
              '<b>' + img('piece') + '도안 조각 ' + qty('piece') + '개</b>' + cash() + catalog(list, true),
            inventory,
            accessory,
            awaken,
          ][tab](actives) +
          '</div>');
    if (home) {
      host.querySelector('.ws-replay').onclick = () => WorkshopPractice.replay(render);
      host.insertAdjacentHTML('beforeend', '<button type="button" class="ws-lamp" data-go="atelier" aria-label="천장 전등 · 작은 작업실"></button>');
      placeLamp(host);
    }
    host.querySelectorAll('[data-ws=trade]').forEach((b) => bindTradeRow(b, C.trades));
    host.querySelectorAll('[data-ws="ore-trade"]').forEach((b) => bindTradeRow(b, C.oreTrades));
    if ($('wsCount')) {
      $('wsCount').oninput = updateCash;
      $('wsMax').onclick = () => {
        $('wsCount').value = bag().stock.piece || 0;
        updateCash();
      };
      updateCash();
    }
    host.querySelectorAll('[data-doll]').forEach((el) => el.append(game.makeThumb(el.dataset.doll, 80)));
  }
  function command(btn) {
    const { ws: action, id } = btn.dataset;
    const cmd = {
      action,
      id,
      owner: ClawCloud.account?.id,
      revision: action === 'gift' ? bag().revision : +$('bench').dataset.revision,
      season: $('bench').dataset.season,
    };
    if (action === 'draw') cmd.count = +id;
    /* 도안 교환은 그 도안이 속한 뽑기(시즌/상시)로 보낸다 — 상시 도안을 시즌 탭에서 바꿔도 된다 */
    if (action === 'exchange') {
      const owner = C.seasons.find((x) => C.sets[x.set].some((y) => y.id === id));
      if (owner) cmd.season = owner.id;
    }
    if (action === 'cash') {
      if (!updateCash() || !confirm($('wsPreview').textContent + ' · 교환할까요?')) return;
      cmd.count = $('wsCount').valueAsNumber;
    }
    if (action === 'trade') cmd.count = btn.parentNode.querySelector('input').valueAsNumber;
    if (action === 'ore-trade') cmd.count = btn.parentNode.querySelector('input').valueAsNumber;
    if (
      ['break', 'exchange', 'craft'].includes(action) &&
      !confirm(item(id).name + ' 도안 · ' + btn.textContent + ' 진행할까요?')
    )
      return;
    return cmd;
  }
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-ws]');
    if (!btn || btn.disabled || !btn.isConnected) return;
    if (btn.dataset.ws === 'info') {
      const k = btn.dataset.id;
      game.openModal(
        img(k, 100) +
          '<h2>' +
          labels[k] +
          '</h2><p>' +
          info[k] +
          (['paint', 'wood', 'parts', 'fabric'].includes(k)
            ? ' · 재료 교환 또는 도안 뽑기 → 가구 제작'
            : '') +
          '</p><button class="btn" id="wsDone">확인</button>',
      );
      $('wsDone').onclick = game.closeModal;
      return;
    }
    if (btn.dataset.ws === 'tab') {
      tab = +btn.dataset.id;
      render();
      return;
    }
    if (btn.dataset.ws === 'drawtab') {
      drawTab = btn.dataset.id === 'always' ? 'always' : btn.dataset.id;
      render();
      return;
    }
    if (performance.now() - lastAction < 400) return;
    try {
      const cmd = command(btn);
      if (!cmd) return;
      lastAction = performance.now();
      btn.disabled = true;
      const run = () => commit(cmd);
      const gains = navigator.locks ? await navigator.locks.request('claw-workshop', run) : run();
      if (['draw', 'craft'].includes(cmd.action)) reveal(cmd, gains);
      else if (['cash', 'trade', 'ore-trade', 'break'].includes(cmd.action))
        notice(img(gains.plan ? 'plan1' : Object.keys(gains)[0]) + amounts(gains) + fxLine(gains));
      else
        game.toast(
          gains.plan ? item(gains.plan).name + ' 도안 획득!' : amounts(gains) || '잠금을 변경했어요.',
        );
      if (cmd.action === 'gift') gift();
      else render();
      season();
    } catch (err) {
      btn.disabled = false;
      game.toast(err.message);
    }
  });
  document.addEventListener('claw:screen', (e) => {
    if (e.detail.name === 'workshop') {
      if (window.__wsStartTab === 'acc') {
        tab = tabs.indexOf('장신구');
        window.__wsStartTab = null;
      } else if (window.__wsStartTab === 'awaken') {
        tab = tabs.indexOf('인형 각성');
        window.__wsStartTab = null;
      } else tab = -1;
      WorkshopPractice.enter();
      window.Paco?.visit(null, true);
      if (!WorkshopPractice.active())
        for (const open of K.actives(Date.now())) window.Paco?.visit(open, true);
      render();
    }
    if (e.detail.name === 'events') season();
  });
  /* 열린 시즌 목록이 바뀌면(열림/닫힘) 시즌 패널과 공방을 다시 그린다 — 겹침 시에도 둘 다 유지 */
  function tick() {
    const now = Date.now(),
      open = K.actives(now),
      key = open.map((x) => x.id).join(',');
    if (period !== K.period(now)) {
      period = K.period(now);
      gift();
    }
    if (current !== key) {
      current = key;
      season();
      if ($('screen-workshop').classList.contains('active')) {
        render();
      }
    }
  }
  function buyMaterial(id, count, unit, period) {
    const run = () => commit({ action:'material-buy', id, count, unit, period,
      owner:ClawCloud.account?.id, revision:bag().revision });
    return navigator.locks ? navigator.locks.request('claw-workshop', run) : Promise.resolve().then(run);
  }
  /* 상점 추천 특가 구매 — 일반 재료 한도(materialPurchases)와 섞이지 않는 별도 한도 */
  function buyRecommend(id, count, unit, day) {
    const run = () => commit({ action:'recommend-buy', id, count, unit, day,
      owner:ClawCloud.account?.id, revision:bag().revision });
    return navigator.locks ? navigator.locks.request('claw-workshop', run) : Promise.resolve().then(run);
  }
  window.Workshop = { gift, buyMaterial, buyRecommend };
  function notice(html) {
    const n = document.createElement('div');
    n.className = 'ws-notice';
    n.innerHTML = html;
    n.role = 'status';
    document.body.append(n);
    setTimeout(() => n.remove(), 2300);
  }
  /* ✨ 가구 효과 발동 내역 한 줄 */
  function fxLine(gains) {
    const notes = gains && gains.fx;
    return notes && notes.length ? '<br><b class="ws-fx-on">✨ 효과</b> ' + notes.join(' · ') : '';
  }
  function reveal(cmd, g) {
    const draw = cmd.action === 'draw',
      craft = cmd.action === 'craft';
    const rewards = g.results || Object.entries(g).map(([k, v]) => ({ [k]: v }));
    const rank = Math.max(1, ...rewards.map((x) => K.plans.get(x.plan || x.furniture)?.rank || 0));
    const cards = rewards
      .map((x) => {
        const [k, n] = Object.entries(x)[0];
        const plan = cmd.practice && n === WorkshopPractice.bed ? {rank:1} : K.plans.get(n);
        return (
          '<div>' +
          (plan
            ? (x.plan ? img('plan' + plan.rank, 38) : '') +
              '<img width="64" height="64" src="' +
              item(n).img +
              '" alt=""><br>' +
              grade(plan.rank) +
              ' ' +
              item(n).name +
              (x.plan ? ' 도안' : '')
            : img(k, 54) + '<br>' + labels[k] + ' ×' + n) +
          '</div>'
        );
      })
      .join('');
    const duration = draw ? 2100 : craft ? 1650 : 1000;
    const art = draw
      ? img('closed', 155) + img('open', 155)
      : craft
        ? img('plan' + rank, 120) + img('hammer', 98)
        : '';
    if (draw && rank === 4) game.sfx('gotSecret');
    game.openModal(
      '<div id="wsShow" class="rank' +
        rank +
        ' ' +
        cmd.action +
        '"><div class="ws-stage">' +
        art +
        '<i>✦　✧　✦　✧</i></div><button class="btn" id="wsSkip">연출 건너뛰기</button><section hidden><h2>' +
        (craft ? '가구 제작 완료' : draw ? '도안 뽑기 결과' : '재료 획득') +
        '</h2><div class="ws-results">' +
        cards +
        '</div>' +
        (g.fx && g.fx.length ? '<p class="ws-fx-note">✨ 효과 · ' + g.fx.join(' · ') + '</p>' : '') +
        '<button class="btn primary" id="wsDone">확인</button></section></div>',
    );
    const show = $('wsShow');
    if (cmd.selection)
      show.querySelector('.ws-stage').prepend(game.makeThumb(Object.keys(cmd.selection)[0], 130));
    function finish() {
      if (!show.isConnected || show.classList.contains('done')) return;
      show.classList.add('done');
      show.querySelector('section').hidden = false;
    }
    $('wsSkip').onclick = finish;
    $('wsDone').onclick = game.closeModal;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
    else setTimeout(finish, duration);
  }
  ClawCloud.onChange(() => {
    reconcile();
    gift();
    season();
    if ($('screen-workshop').classList.contains('active')) render();
  });
  document.addEventListener('DOMContentLoaded', () => {
    reconcile();
    tick();
    setInterval(tick, 10000);
    window.addEventListener('resize', () => placeLamp());
    if (window.ResizeObserver) {
      try { new ResizeObserver(() => placeLamp()).observe($('bench')); } catch (e) {}
    }
  });
})();
