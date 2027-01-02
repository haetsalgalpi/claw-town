/* =========================================================
   kitchen.js — 🌱 내 텃밭 · 🍳 요리하기 · 쿠킹마마식 5엔진 직접 요리
   ---------------------------------------------------------
   · 내 텃밭(#screen-field): 풀밭 배경 위 3×3 밭 9칸
       - 빈 밭 터치 또는 아래 「씨앗 심기」 → 작물 선택 → 파종
       - 자라는 밭: 원형 진행 링(%) + 남은 시간 · 다 자라면 「수확」 → 재고
       - 「재료 바구니」: 수확한 재료와 개수 · 「왕실 정원 →」: 기존 마법의 정원 화면
   · 요리하기(#screen-menu): 2열 카드 보드 + 요리 상세 모달
       - 카드: 요리 그림 · 이름 · 한 줄 효과 · 재료 스프라이트(✓ 또는 0/1) · 코인
       - 현재 버프 요약 pill · 적용 중 요리 강조 리본
   · 직접 요리(#screen-cook): 전체 화면 조리대에서 5엔진(붓기·썰기·섞기·굽기·토핑)
       - 붓기: 꾹 눌러 붓고 초록 구간에서 손 떼기 (ml 눈금·노란 점선 목표 구간)
       - 썰기: 도마 위 재료를 위에서 아래로 그어 썰기 (3번) · 빛나는 선
       - 섞기: 볼 주위를 원으로 젓기 (4칸) · 방향 전환은 살짝 흔들림만
       - 굽기: 노란 구간에서 팬을 위로 튕겨 뒤집기 (음식이 공중제비)
       - 토핑: 2×2 트레이에서 순서대로 재료를 눌러 쌓기
       - 모든 단계 실패 벌점 없음(같은 단계 재시도) · 터치 대체 버튼
   · 완성 확인(갱신/교체 안내) → 완성해서 먹기(한 번만 결제) → 완성 카드(15:00 카운트다운)
   · 수치 정본: js/kitchen-data.js BALANCE / 상태 계산: js/kitchen-core.js
   ========================================================= */
(function (root, doc) {
  'use strict';

  var D = root.KitchenData;
  var C = root.KitchenCore;
  var TOWN = root.ClawTown || (root.ClawTown = {});
  var DINER_ART = 'assets/renewal-v2/';

  function game() { return TOWN.game; }
  function profile() { return game().state; }
  function $(id) { return doc.getElementById(id); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function t(s, vars) {
    try { if (root.I18n && root.I18n.t) return root.I18n.t(s, vars); } catch (e) {}
    if (!vars) return s;
    return String(s).replace(/\{(\d+)\}/g, function (m, i) { return vars[+i] == null ? '' : String(vars[+i]); });
  }
  function lang() {
    try { return (root.I18n && root.I18n.getLang) ? root.I18n.getLang() : 'ko'; } catch (e) { return 'ko'; }
  }
  function cropName(id) { return D.nameOfCrop(id, lang()); }
  function ingName(id) { return D.nameOfIngredient(id, lang()); }
  /* 한국어 조사 — 받침 있으면 a, 없으면 b (예: 젖소호박+을 / 우유+를). 영어는 그대로 */
  function josa(word, a, b) {
    var str = String(word || '');
    if (!str) return b;
    var code = str.charCodeAt(str.length - 1);
    if (code < 0xAC00 || code > 0xD7A3) return b;
    return ((code - 0xAC00) % 28) ? a : b;
  }
  function withJosa(word, a, b) { return lang() === 'ko' ? word + josa(word, a, b) : word; }
  function foodName(food) { return t(food.name); }
  function foodDesc(food) { return t(food.desc); }
  function toast(msg) { try { game().toast(msg); } catch (e) {} }
  function sound(name) { try { if (root.ClawAudio) root.ClawAudio.sfx(name); } catch (e) {} }
  function haptic() { try { doc.dispatchEvent(new Event('claw:haptic')); } catch (e) {} }
  function fmtClock(ms) {
    ms = Math.max(0, ms || 0);
    var s = Math.ceil(ms / 1000);
    var m = Math.floor(s / 60); s = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function storage() { return TOWN.storage; }
  function storedProfile() { try { return storage().get('profile', null); } catch (e) { return null; } }
  function closeModal() { try { game().closeModal(); } catch (e) {} }
  function setModal(html) { try { game().openModal(html); } catch (e) {} }
  function toolUri(name) { return D.tool(name); }
  function harvestOf(ingId) {
    var cropId = D.cropIdOfIngredient(ingId);
    return cropId ? D.sprite(cropId, 'harvest') : '';
  }
  function coinSvg() {
    return '<svg class="kt-coin-svg" viewBox="0 0 20 20" aria-hidden="true">' +
      '<circle cx="10" cy="10" r="8.4" fill="#ffcf5c" stroke="#e0a52b" stroke-width="1.4"/>' +
      '<circle cx="10" cy="10" r="5.4" fill="#ffe9a8"/>' +
      '<path d="M10 6.4l1.1 2.3 2.5.3-1.8 1.8.5 2.5-2.3-1.3-2.3 1.3.5-2.5L6.4 9l2.5-.3z" fill="#e0a52b"/></svg>';
  }
  function backArrowSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.6 5.4L8 12l6.6 6.6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  /* 색 섞기 — 섞기 볼의 최종 색 (요리별) */
  var STIR_MIX = {
    'strawberry-milk': '#f481a8',
    'lemonade': '#ffd12e',
    'hot-chocolate': '#8a4d2b',
    'pudding': '#ffcb62',
    'stew': '#e7c48c'
  };

  /* ---------- 화면 상태 ---------- */
  var screenName = '';
  var fieldActive = false;
  var fieldTimer = null;
  var fieldSig = '';
  var busy = false;
  var pickerPlot = -1;
  var pickerShowAll = false;
  var returnDish = null;         // 부족 재료 → 텃밭 갔다가 돌아올 메뉴
  var cook = null;               // 조리 세션 + 단계 + 엔진 상태
  var detail = null;             // { dishId }
  var menuTimer = null;
  var doneTimer = null;
  var buffPillTimeEl = null;

  /* =========================================================
     내 텃밭 화면
     ========================================================= */
  function updateBackLabel() {
    var b = $('ktBack');
    if (!b) return;
    b.textContent = returnDish ? t('← 요리로 돌아가기') : t('← 식당 입구');
  }

  function stockList(k) {
    var out = [];
    D.ingredientOrder.forEach(function (id) {
      var n = k.stock[id];
      if (n > 0) out.push({ id: id, n: n });
    });
    return out;
  }

  function basketHtml(k) {
    var list = stockList(k);
    if (!list.length) return '<p class="kt-basket-empty">' + esc(t('아직 수확한 재료가 없어요')) + '</p>';
    return '<div class="kt-basket-grid">' + list.map(function (x) {
      return '<div class="kt-basket-item" data-ing="' + esc(x.id) + '">' +
        '<span class="kt-basket-ico"><img src="' + esc(harvestOf(x.id)) + '" alt="" draggable="false"></span>' +
        '<b>' + esc(ingName(x.id)) + '</b><span class="kt-basket-n">×' + x.n + '</span></div>';
    }).join('') + '</div>';
  }
  function renderBasket() {
    var host = $('ktBasketList');
    if (!host) return;
    host.innerHTML = basketHtml(C.kitchenOf(profile()));
  }
  function openBasket() {
    renderBasket();
    var dlg = $('ktBasketSheet');
    if (dlg && !dlg.open) {
      try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); }
    }
  }
  function closeBasket() {
    var dlg = $('ktBasketSheet');
    if (dlg && dlg.open) { try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); } }
  }

  function plotSig(k, now) {
    return k.revision + '|' + k.plots.map(function (p) {
      return p ? (p.crop + ':' + C.stageOf(p, now)) : '-';
    }).join(',');
  }

  function ringCircumference() { return 2 * Math.PI * 16; }

  function plotInnerHtml(plot, stage, idx) {
    var html = '<span class="kt-soil" aria-hidden="true"></span>';
    if (stage === 'empty') {
      html += '<span class="kt-plus" aria-hidden="true">＋</span>';
      return html;
    }
    var crop = D.cropById(plot.crop);
    var cname = crop ? cropName(plot.crop) : '';
    if (stage === 'young') {
      html += '<img class="kt-art" src="' + esc(D.sprite(plot.crop, 'young')) + '" alt="" draggable="false">' +
        '<span class="kt-grow-ring" aria-hidden="true">' +
        '<svg viewBox="0 0 40 40"><circle class="kt-ring-bg" cx="20" cy="20" r="16"/>' +
        '<circle class="kt-ring-fg" cx="20" cy="20" r="16" stroke-dasharray="' + ringCircumference().toFixed(2) + '" stroke-dashoffset="' + ringCircumference().toFixed(2) + '"/></svg>' +
        '<b class="kt-pct">0%</b></span>' +
        '<span class="kt-plot-label"><b>' + esc(cname) + '</b><small class="kt-time" data-ready="' + plot.readyAt + '">' + fmtClock(plot.readyAt - Date.now()) + '</small></span>';
    } else {
      html += '<img class="kt-art is-bob" src="' + esc(D.sprite(plot.crop, 'mature')) + '" alt="" draggable="false">' +
        '<span class="kt-ready-pill"><span aria-hidden="true">🧺</span> ' + esc(t('수확')) + '</span>';
    }
    return html;
  }

  function renderPlots(k, now) {
    var host = $('ktPlots');
    if (!host) return;
    var sig = plotSig(k, now);
    if (sig !== fieldSig || host.children.length !== D.FIELD_PLOTS) {
      fieldSig = sig;
      var parts = '';
      for (var i = 0; i < D.FIELD_PLOTS; i++) {
        var plot = k.plots[i];
        var stage = C.stageOf(plot, now);
        var label = stage === 'empty' ? t('빈 밭')
          : stage === 'young' ? t('{0} 자라는 중', [cropName(plot.crop)])
          : t('{0} 다 자람', [cropName(plot.crop)]);
        parts += '<button type="button" class="kt-plot is-' + stage + '" data-plot="' + i + '" data-stage="' + stage + '"' +
          (plot ? ' data-crop="' + esc(plot.crop) + '"' : '') +
          (plot ? ' data-ready="' + plot.readyAt + '"' : '') +
          ' role="gridcell" aria-label="' + esc(label) + '">' + plotInnerHtml(plot, stage, i) + '</button>';
      }
      host.innerHTML = parts;
    }
    /* 같은 단계면 진행 링·남은 시간만 갱신 */
    var young = host.querySelectorAll('.kt-plot.is-young');
    for (var j = 0; j < young.length; j++) {
      var el = young[j];
      var p = k.plots[Number(el.getAttribute('data-plot'))];
      if (!p) continue;
      var ready = Number(el.getAttribute('data-ready')) || p.readyAt;
      var crop = D.cropById(p.crop);
      var total = crop ? D.growMs(p.crop) : 1;
      var frac = Math.max(0, Math.min(1, 1 - (ready - now) / total));
      var pct = el.querySelector('.kt-pct');
      if (pct) { var ptxt = Math.floor(frac * 100) + '%'; if (pct.textContent !== ptxt) pct.textContent = ptxt; }
      var fg = el.querySelector('.kt-ring-fg');
      if (fg) fg.setAttribute('stroke-dashoffset', (ringCircumference() * (1 - frac)).toFixed(2));
      var tm = el.querySelector('.kt-time');
      if (tm) { var ttxt = fmtClock(ready - now); if (tm.textContent !== ttxt) tm.textContent = ttxt; }
    }
  }

  function renderField() {
    var p = profile();
    var k = C.kitchenOf(p);
    var now = Date.now();
    if ($('ktCoins')) $('ktCoins').textContent = C.isNonNegInt(p.coins) ? String(p.coins) : '0';
    renderPlots(k, now);
    updateBackLabel();
    var dlg = $('ktBasketSheet');
    if (dlg && dlg.open) renderBasket();
  }

  function startFieldTick() {
    stopFieldTick();
    fieldTimer = setInterval(function () {
      if (!fieldActive) return;
      try { renderField(); } catch (e) {}
    }, 500);
  }
  function stopFieldTick() {
    if (fieldTimer) { clearInterval(fieldTimer); fieldTimer = null; }
  }

  function reloadToast() { toast(t('저장 기록이 바뀌었어요. 새로고침해 주세요.')); }

  function plantErrorText(code) {
    switch (code) {
      case 'insufficient_coins': return t('코인이 부족해요.');
      case 'occupied': return t('이미 작물이 자라고 있어요.');
      case 'locked': return t('아직 심을 수 없는 작물이에요.');
      case 'unknown_crop': return t('알 수 없는 작물이에요.');
      case 'invalid_state': return t('저장 상태를 확인할 수 없어요. 새로고침해 주세요.');
      default: return t('심지 못했어요.');
    }
  }
  function harvestErrorText(code) {
    switch (code) {
      case 'empty': return t('빈 밭이에요.');
      case 'not_ready': return t('아직 자라는 중이에요.');
      case 'invalid_state': return t('저장 상태를 확인할 수 없어요. 새로고침해 주세요.');
      default: return t('수확하지 못했어요.');
    }
  }

  function plantCrop(plotIndex, cropId) {
    if (busy) return false;
    var p = profile();
    if (C.isStale(p, storedProfile(), null)) { reloadToast(); closePicker(); renderField(); return false; }
    var res = C.plant(p, plotIndex, cropId, Date.now());
    if (!res.ok) {
      toast(plantErrorText(res.code));
      return false;
    }
    busy = true;
    var ok = false;
    try { ok = game().commitProfile(res.next); } catch (e) { ok = false; }
    busy = false;
    if (!ok) { toast(t('심기를 저장하지 못했어요.')); return false; }
    sound('tap'); haptic();
    closePicker();
    fieldSig = '';
    renderField();
    toast(t('{0} 심었어요 · {1} 뒤에 자라요', [withJosa(cropName(cropId), '을', '를'), fmtClock(D.growMs(cropId))]));
    return true;
  }

  function harvestPlot(plotIndex) {
    if (busy) return false;
    var p = profile();
    if (C.isStale(p, storedProfile(), null)) { reloadToast(); renderField(); return false; }
    var res = C.harvest(p, plotIndex, Date.now());
    if (!res.ok) {
      if (res.code === 'not_ready') toast(t('아직 자라는 중이에요 · {0}', [fmtClock(res.remainMs || 0)]));
      else toast(harvestErrorText(res.code));
      return false;
    }
    busy = true;
    var ok = false;
    try { ok = game().commitProfile(res.next); } catch (e) { ok = false; }
    busy = false;
    if (!ok) { toast(t('수확을 저장하지 못했어요.')); renderField(); return false; }
    sound('tap'); haptic();
    fieldSig = '';
    renderField();
    toast(t('{0} ×{1} 수확!', [ingName(res.ingredient), res.qty]));
    return true;
  }

  function firstEmptyPlot() {
    var k = C.kitchenOf(profile());
    for (var i = 0; i < D.FIELD_PLOTS; i++) if (!k.plots[i]) return i;
    return -1;
  }

  function shortageIngredients() {
    /* 지금 요리 14종 중 하나라도 부족한 재료 — 종자 선택에서 먼저 보여 준다 */
    var p = profile();
    var short = {};
    D.recipeOrder.forEach(function (id) {
      var st = C.cookStatus(p, id, Date.now());
      if (!st.ok) return;
      st.ingredients.forEach(function (x) { if (!x.ok) short[x.id] = true; });
    });
    return short;
  }

  function pickerHtml() {
    var p = profile();
    var list = pickerShowAll ? D.cropOrder.slice() : D.recommendedCrops.slice();
    var short = shortageIngredients();
    if (!pickerShowAll) {
      list.sort(function (a, b) {
        var sa = short[D.cropById(a).ingredient] ? 0 : 1;
        var sb = short[D.cropById(b).ingredient] ? 0 : 1;
        if (sa !== sb) return sa - sb;
        return D.cropOrder.indexOf(a) - D.cropOrder.indexOf(b);
      });
    }
    var coins = C.isNonNegInt(p.coins) ? p.coins : 0;
    var k = C.kitchenOf(p);
    return list.map(function (id) {
      var c = D.cropById(id);
      var have = C.isNonNegInt(k.stock[c.ingredient]) ? k.stock[c.ingredient] : 0;
      var cost = D.seedCost(id);
      var need = !!short[c.ingredient];
      var can = coins >= cost && D.unlockOf(id) == null;
      var diff = c.ingredient !== c.id
        ? '<span class="kt-pick-conv">→ ' + esc(ingName(c.ingredient)) + '</span>' : '';
      return '<button type="button" class="kt-pick-row' + (need ? ' is-short' : '') + (D.isRecommended(id) ? '' : ' is-extra') + '"' +
        ' data-crop="' + esc(id) + '"' + (can ? '' : ' disabled') + '>' +
        '<img class="kt-pick-seed" src="' + esc(D.sprite(id, 'seed')) + '" alt="" draggable="false">' +
        '<span class="kt-pick-main"><b>' + esc(cropName(id)) + '</b>' + diff +
        '<small>' + esc(t('보유 {0} · {1} · {2} 코인', [have, fmtClock(D.growMs(id)), cost])) + '</small></span>' +
        (need ? '<span class="kt-pick-flag">' + esc(t('부족')) + '</span>' : '') +
        '</button>';
    }).join('');
  }

  function renderPicker() {
    var host = $('ktPickList');
    if (!host) return;
    var k = C.kitchenOf(profile());
    var plot = k.plots[pickerPlot];
    host.innerHTML = plot ? '<p class="kt-pick-full">' + esc(t('이미 작물이 자라고 있어요.')) + '</p>' : pickerHtml();
    var more = $('ktPickMore');
    if (more) {
      more.hidden = false;
      more.textContent = pickerShowAll ? t('추천 작물만 보기') : t('그 외 작물 보기');
    }
  }

  function openPicker(plotIndex) {
    var k = C.kitchenOf(profile());
    if (k.plots[plotIndex]) return;
    pickerPlot = plotIndex;
    pickerShowAll = false;
    renderPicker();
    var dlg = $('ktPickSheet');
    if (dlg && !dlg.open) {
      try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); }
    }
  }
  function closePicker() {
    var dlg = $('ktPickSheet');
    if (dlg && dlg.open) { try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); } }
  }
  function openGarden() {
    /* 기존 마법의 정원(#screen-garden) 화면을 그대로 연다 — 정원 데이터는 건드리지 않는다 */
    try {
      toast(t('마법의 정원으로 이동해요'));
      if (root.ClawGarden && typeof root.ClawGarden.open === 'function') root.ClawGarden.open();
      else game().showScreen('garden');
    } catch (e) {}
  }

  /* =========================================================
     요리하기 — 2열 카드 보드
     ========================================================= */
  function renderBuffPill(now) {
    var host = $('ktBuffPill');
    if (!host) return;
    var buff = C.buffState(profile(), now || Date.now());
    if (!buff) {
      if (!host.hidden) host.hidden = true;
      host.innerHTML = '';
      buffPillTimeEl = null;
      return;
    }
    var food = game().foodById(buff.id);
    if (!food) { host.hidden = true; return; }
    if (host.hidden || !host.firstChild || host.getAttribute('data-buff') !== buff.id) {
      host.hidden = false;
      host.setAttribute('data-buff', buff.id);
      host.innerHTML = '<img class="kt-buff-ico" src="' + DINER_ART + esc(food.id) + '.png" alt="" draggable="false">' +
        '<span class="kt-buff-txt">' + esc(foodDesc(food)) + '</span><i class="kt-buff-sep" aria-hidden="true">·</i>' +
        '<b class="kt-buff-time">' + fmtClock(buff.remainMs) + '</b>';
      buffPillTimeEl = host.querySelector('.kt-buff-time');
    } else if (buffPillTimeEl) {
      var txt = fmtClock(buff.remainMs);
      if (buffPillTimeEl.textContent !== txt) buffPillTimeEl.textContent = txt;
    }
  }

  function cardHtml(food, st, active) {
    var ings = st.ingredients.map(function (x) {
      var badge = x.ok ? '✓' : (x.have + '/' + x.qty);
      var aria = x.ok ? t('{0} 충분', [ingName(x.id)]) : t('{0} 부족 {1}/{2}', [ingName(x.id), x.have, x.qty]);
      return '<span class="kt-ing-pip' + (x.ok ? ' is-ok' : ' is-short') + '" data-ing="' + esc(x.id) + '" aria-label="' + esc(aria) + '">' +
        '<img src="' + esc(harvestOf(x.id)) + '" alt="" draggable="false">' +
        '<i class="kt-pip-badge">' + esc(badge) + '</i></span>';
    }).join('');
    return '<button type="button" class="kt-dish-card' + (active ? ' is-active' : '') + '" data-dish="' + esc(food.id) + '">' +
      (active ? '<span class="kt-ribbon">' + esc(t('적용 중')) + '</span>' : '') +
      '<img class="kt-dish-img" src="' + DINER_ART + esc(food.id) + '.png" alt="" draggable="false">' +
      '<b class="kt-dish-name">' + esc(foodName(food)) + '</b>' +
      '<span class="kt-dish-short">' + esc(D.shortEffect(food.id, lang())) + '</span>' +
      '<span class="kt-dish-ings">' + ings + '</span>' +
      '<span class="kt-dish-cost">' + coinSvg() + '<b>' + (st.cost == null ? '-' : st.cost) + '</b></span>' +
      '</button>';
  }

  function renderMenu() {
    var grid = $('menuGrid');
    if (!grid) return;
    var p = profile();
    var now = Date.now();
    var foods = (game() && game().foodMenu) ? game().foodMenu() : [];
    var buff = C.buffState(p, now);
    if ($('ktMenuCoins')) $('ktMenuCoins').textContent = C.isNonNegInt(p.coins) ? String(p.coins) : '0';
    renderBuffPill(now);
    grid.innerHTML = foods.map(function (food) {
      var st = C.cookStatus(p, food.id, now);
      return cardHtml(food, st, !!(buff && buff.id === food.id));
    }).join('');
    try { game().updateFoodStatus(); } catch (e) {}
  }

  function startMenuTick() {
    stopMenuTick();
    menuTimer = setInterval(function () {
      if (screenName !== 'menu') return;
      if (doc.hidden) return;
      var now = Date.now();
      var buff = C.buffState(profile(), now);
      var prevId = $('ktBuffPill') ? $('ktBuffPill').getAttribute('data-buff') : null;
      if (!buff && prevId) { try { renderMenu(); } catch (e) {} return; }
      if (buff && prevId !== buff.id) { try { renderMenu(); } catch (e) {} return; }
      renderBuffPill(now);
    }, 1000);
  }
  function stopMenuTick() {
    if (menuTimer) { clearInterval(menuTimer); menuTimer = null; }
  }

  /* =========================================================
     요리 상세 모달
     ========================================================= */
  function relationNotice(relation, food, buff) {
    if (relation === 'refresh') return t('같은 요리를 적용 중이에요 · 남은 시간은 누적되지 않고 15분으로 다시 채워져요');
    if (relation === 'replace') {
      var prev = buff && game().foodById(buff.id);
      return t('{0} 효과가 끝나고 {1} 효과로 바뀌어요 · 15분', [prev ? foodName(prev) : t('이전'), foodName(food)]);
    }
    return t('요리를 완성하면 15분 동안 효과가 적용돼요');
  }

  function shortageLine(x) {
    if (x.crop === x.id) return t('{0} 내 텃밭에서 수확해요', [withJosa(ingName(x.id), '은', '는')]);
    return t('{0}에서 {1} 수확해요', [cropName(x.crop), withJosa(ingName(x.id), '을', '를')]);
  }

  function detailHtml(dishId) {
    var food = game().foodById(dishId);
    if (!food) return '';
    var p = profile();
    var st = C.cookStatus(p, dishId, Date.now());
    var ingRows = st.ingredients.map(function (x) {
      return '<li class="kt-ing-row' + (x.ok ? '' : ' is-short') + '" data-ing="' + esc(x.id) + '">' +
        '<span class="kt-ing-ico"><img src="' + esc(harvestOf(x.id)) + '" alt="" draggable="false"></span>' +
        '<span class="kt-ing-name">' + esc(ingName(x.id)) + '</span>' +
        '<span class="kt-ing-num">' + esc(t('보유 {0} / 필요 {1}', [x.have, x.qty])) + '</span>' +
        '<span class="kt-ing-state' + (x.ok ? ' is-ok' : '') + '">' + esc(x.ok ? '✓' : t('부족')) + '</span></li>';
    }).join('');
    var shortBox = '';
    if (st.missing.length) {
      shortBox = '<div class="kt-short-box" id="ktShortBox">' +
        '<div class="kt-short-lines">' + st.missing.map(function (x) {
          return '<p class="kt-short-line" data-ing="' + esc(x.id) + '"><span aria-hidden="true">→</span> ' + esc(shortageLine(x)) + '</p>';
        }).join('') + '</div>' +
        '<button type="button" class="kt-garden-go" id="ktGardenGo">' + esc(t('내 텃밭 가기')) + '</button></div>';
    }
    var coins = C.isNonNegInt(p.coins) ? p.coins : 0;
    var notice = relationNotice(st.relation, food, st.buff);
    var reason = '';
    if (!st.canCook) {
      if (st.missing.length) reason = t('재료가 부족해요');
      else if (!st.coinsOk) reason = t('코인이 부족해요');
      else reason = t('지금은 조리할 수 없어요');
    }
    return '<div class="food-detail kt-detail" data-dish="' + esc(dishId) + '">' +
      '<div class="kt-detail-top">' +
      '<img class="kt-detail-art" src="' + DINER_ART + esc(dishId) + '.png" alt="" draggable="false">' +
      '<div class="kt-detail-head"><h2>' + esc(foodName(food)) + '</h2>' +
      '<p class="kt-detail-buff">' + esc(foodDesc(food)) + '</p>' +
      '<span class="kt-detail-time">⏱ ' + esc(t('15분')) + '</span></div></div>' +
      '<b class="kt-sec-label">' + esc(t('필요한 재료')) + '</b>' +
      '<ul class="kt-ings">' + ingRows + '</ul>' + shortBox +
      '<div class="kt-cost-line"><span>' + esc(t('코인')) + '</span><b class="' + (st.coinsOk ? '' : 'is-short') + '">' + coinSvg() + ' ' + (st.cost == null ? '-' : st.cost) + '</b>' +
      '<small>' + esc(t('보유 {0}', [coins])) + '</small></div>' +
      '<p class="kt-notice' + (st.relation === 'none' ? '' : ' is-' + st.relation) + '" id="ktDetailNotice">' + esc(notice) + '</p>' +
      (reason ? '<p class="kt-reason">' + esc(reason) + '</p>' : '') +
      '<button type="button" class="kt-start" id="ktStartBtn"' + (st.canCook ? '' : ' disabled') + '>' + esc(t('조리 시작')) + '</button>' +
      '<button type="button" class="kt-ghost kt-detail-close" id="ktDetailClose">' + esc(t('닫기')) + '</button>' +
      '</div>';
  }

  function bindDetail() {
    var body = $('modalBody');
    if (!body) return;
    var go = $('ktGardenGo');
    if (go) go.addEventListener('click', function () {
      if (detail) gotoFieldFor(detail.dishId);
    });
    var start = $('ktStartBtn');
    if (start) start.addEventListener('click', function () {
      if (detail) startCooking(detail.dishId);
    });
    var close = $('ktDetailClose');
    if (close) close.addEventListener('click', function () { onModalClosed(); closeModal(); });
  }

  function renderDetail() {
    if (!detail) return;
    setModal(detailHtml(detail.dishId));
    bindDetail();
  }

  function openDish(dishId) {
    var food = game().foodById(dishId);
    if (!food) return;
    detail = { dishId: dishId };
    renderDetail();
  }

  function gotoFieldFor(dishId) {
    detail = null;
    returnDish = dishId;
    closeModal();
    game().showScreen('field');
  }

  function onModalClosed() {
    detail = null;
  }

  /* =========================================================
     직접 요리 — 전체 화면 · 5엔진
     ========================================================= */
  function currentStep() {
    if (!cook) return null;
    var steps = D.stepsOf(cook.dish.id);
    return steps[cook.stepIndex] || null;
  }
  function cookSteps() { return cook ? D.stepsOf(cook.dish.id) : []; }

  function cookTopHtml() {
    var step = currentStep();
    var steps = cookSteps();
    var dots = steps.map(function (s, i) {
      var cls = i < cook.stepIndex ? 'is-on' : (i === cook.stepIndex ? 'is-cur' : '');
      return '<i class="' + cls + '"></i>';
    }).join('');
    return '<div class="kt-cook-top">' +
      '<button type="button" class="kt-cook-back" id="ktCookBack" aria-label="' + esc(t('그만두기')) + '">' + backArrowSvg() + '</button>' +
      '<div class="kt-cook-pill"><span class="kt-cook-dishname">' + esc(foodName(cook.dish)) + '</span>' +
      '<span class="kt-cook-sep" aria-hidden="true">·</span>' +
      '<span class="kt-cook-stepname">' + esc(step ? D.gestureName(step.type, lang()) : '') + '</span></div>' +
      '<div class="kt-cook-dots" id="ktCookDots" aria-label="' + esc(t('단계')) + '">' + dots + '</div>' +
      '</div>';
  }

  function sparklesHtml() {
    var s = '';
    for (var i = 0; i < 6; i++) s += '<i></i>';
    return '<div class="kt-sparkles" aria-hidden="true">' + s + '</div>';
  }

  function startCooking(dishId) {
    if (cook) return false;
    var food = game().foodById(dishId);
    if (!food) return false;
    var p = profile();
    if (C.isStale(p, storedProfile(), null)) { reloadToast(); if (detail) renderDetail(); return false; }
    var b = C.beginCook(p, food, Date.now(), 'kc-' + Date.now() + '-' + Math.floor(Math.random() * 1e9));
    if (!b.ok) {
      if (b.code === 'missing_ingredient') toast(t('재료가 부족해요'));
      else if (b.code === 'insufficient_coins') toast(t('코인이 부족해요'));
      else toast(t('지금은 조리할 수 없어요'));
      detail = { dishId: dishId };
      renderDetail();
      return false;
    }
    detail = null;
    closeModal();
    cook = {
      session: b.session, dish: food, stepIndex: 0, phase: 'step',
      engine: null, transition: null, result: null, startedAt: b.session.startedAt, busy: false
    };
    sound('tap');
    game().showScreen('cook');
    if (screenName !== 'cook') { renderCook(); }
    return true;
  }

  function cleanupEngine() {
    if (cook && cook.engine && typeof cook.engine.cleanup === 'function') {
      try { cook.engine.cleanup(); } catch (e) {}
      cook.engine.cleanup = null;
    }
  }
  function clearCookTimers() {
    if (cook && cook.transition) { clearTimeout(cook.transition); cook.transition = null; }
    stopDoneTimer();
  }
  function stopDoneTimer() {
    if (doneTimer) { clearInterval(doneTimer); doneTimer = null; }
  }

  function renderCook() {
    var host = $('ktCookRoot');
    if (!host || !cook) return;
    if (cook.phase === 'step') renderEngine(host);
    else if (cook.phase === 'final') renderFinal(host);
    else if (cook.phase === 'done') renderDone(host, cook.result);
    else if (cook.phase === 'failed') renderCookError(host, cook.errorCode || 'invalid_state');
    else if (cook.phase === 'conflict') renderConflict(host);
    else if (cook.phase === 'save_failed') renderCookError(host, 'save_failed');
  }

  function bindCookBack() {
    var back = $('ktCookBack');
    if (back) back.addEventListener('click', function () { cancelCooking(); });
  }

  function engineStepComplete(st) {
    if (!cook || cook.engine !== st || st.completed || cook.phase !== 'step') return;
    st.completed = true;
    st.done = true;
    if (typeof st.cleanup === 'function') { try { st.cleanup(); } catch (e) {} st.cleanup = null; }
    var steps = cookSteps();
    var nextIndex = cook.stepIndex + 1;
    sound('tap'); haptic();
    if (nextIndex < steps.length) {
      cook.transition = setTimeout(function () {
        if (!cook || cook.phase !== 'step') return;
        cook.stepIndex = nextIndex;
        cook.engine = null;
        renderCook();
      }, 460);
    } else {
      cook.phase = 'final';
      cook.transition = setTimeout(function () {
        if (!cook || cook.phase !== 'final') return;
        renderFinal($('ktCookRoot'));
      }, 560);
    }
  }

  function renderEngine(host) {
    cleanupEngine();
    var step = currentStep();
    if (!step) { cook.phase = 'final'; renderFinal(host); return; }
    var html = cookTopHtml();
    if (step.type === 'pour') html += pourHtml(step);
    else if (step.type === 'chop') html += chopHtml(step);
    else if (step.type === 'stir') html += stirHtml(step);
    else if (step.type === 'flip') html += flipHtml(step);
    else html += toppingHtml(step);
    host.innerHTML = html;
    bindCookBack();
    if (step.type === 'pour') setupPour(step);
    else if (step.type === 'chop') setupChop(step);
    else if (step.type === 'stir') setupStir(step);
    else if (step.type === 'flip') setupFlip(step);
    else setupTopping(step);
  }

  /* ---------- 엔진 1: 붓기 (pour) ---------- */
  /* 측정컵 그림(460×389) 기준 좌표 — 눈금 0ml = yBot, 300ml = yTop. */
  var CUP_GEOM = {
    w: 460, h: 389,
    x0: 69, x1: 285, yTop: 78.3, yBot: 354.5,
    impactX: 192,
    /* 속 빈 유리 실루엣 [y, 중심x, 반폭] — 컵 그림에서 잰 값(위는 넓고 바닥은 둥글게) */
    inner: [
      [66, 201, 149], [90, 201, 147], [150, 201, 138], [200, 202, 131],
      [250, 202.5, 123.5], [290, 203, 115], [310, 203.5, 101.5],
      [328, 204, 76], [338, 204.6, 48], [345, 205, 20], [348, 205, 7], [349.5, 205, 0]
    ]
  };
  /* 주전자 그림별 주둥이 끝 좌표(그림 비율)와 붓는 기울기.
     주둥이 끝을 회전 중심으로 삼아 반시계(-deg)로 기울이면 주둥이 끝이
     제자리에 남은 채 몸통이 오른쪽 위로 들린다. */
  var PITCHER_GEOM = {
    'pitcher-milk.webp':  { fx: 0.009, fy: 0.246, tilt: -50 },
    'pitcher-water.webp': { fx: 0.009, fy: 0.410, tilt: -44 }
  };
  /* 주둥이 끝(물줄기 시작점)을 컵 기준 어디에 둘지 — 컵 위쪽·오른쪽으로 살짝 들어
     ml 눈금과 300 숫자를 가리지 않고, 물줄기가 포물선을 그리며 떨어지게. */
  var POUR_ANCHOR = { fx: 0.58, fy: -0.05 };

  function cupInnerAt(y) {
    var t = CUP_GEOM.inner, i, a, b, k;
    if (y <= t[0][0]) return { cx: t[0][1], rx: t[0][2] };
    for (i = 1; i < t.length; i++) {
      if (y <= t[i][0]) {
        a = t[i - 1]; b = t[i]; k = (y - a[0]) / (b[0] - a[0]);
        return { cx: a[1] + (b[1] - a[1]) * k, rx: a[2] + (b[2] - a[2]) * k };
      }
    }
    var l = t[t.length - 1];
    return { cx: l[1], rx: l[2] };
  }
  /* 유리 속 실루엣 그대로 클립 패스로 — 바닥이 둥글고 위가 넓은 컵 모양 */
  var CUP_CLIP_D = (function () {
    var pts = [], y, g;
    for (y = 66; y <= 349.4; y += 2.2) { g = cupInnerAt(y); pts.push((g.cx - g.rx).toFixed(1) + ' ' + y.toFixed(1)); }
    pts.push('205 350');
    for (y = 349.4; y >= 66; y -= 2.2) { g = cupInnerAt(y); pts.push((g.cx + g.rx).toFixed(1) + ' ' + y.toFixed(1)); }
    return 'M ' + pts.join(' L ') + ' Z';
  })();

  function cupY(ml, maxMl) {
    var f = Math.max(0, Math.min(1, ml / maxMl));
    return CUP_GEOM.yBot - f * (CUP_GEOM.yBot - CUP_GEOM.yTop);
  }

  function pourTicksSvg(step, cfg) {
    var maxMl = cfg.maxMl, stepMl = cfg.tickMl || 50;
    var G = CUP_GEOM;
    var yTopBand = cupY(cfg.targetMax, maxMl);
    var yBotBand = cupY(cfg.targetMin, maxMl);
    var cyBand = (yTopBand + yBotBand) / 2;
    var ticks = '';
    for (var v = 0; v <= maxMl; v += stepMl) {
      var y = cupY(v, maxMl);
      var major = (v % 100 === 0);
      var len = major ? 22 : 14;
      ticks += '<line class="kt-tick' + (major ? ' is-major' : '') + '" x1="' + (G.x1 - len) + '" y1="' + y.toFixed(1) + '" x2="' + G.x1 + '" y2="' + y.toFixed(1) + '"/>';
      if (v > 0) ticks += '<text class="kt-tick-txt" x="' + (G.x1 + 8) + '" y="' + (y + 7).toFixed(1) + '">' + v + '</text>';
    }
    ticks += '<text class="kt-tick-unit" x="' + (G.x1 + 8) + '" y="' + (G.yTop - 12) + '">ml</text>';
    ticks += '<line class="kt-tick-axis" x1="' + G.x1 + '" y1="' + G.yTop + '" x2="' + G.x1 + '" y2="' + G.yBot + '"/>';

    /* 목표 구간(180~220ml) — 판정·테스트용 투명 사각형 + 컵 허리를 감는 금색 점선 타원 띠 */
    var band = '<rect class="kt-target-band" id="ktTargetBand" x="' + (G.x0 - 4) + '" y="' + yTopBand.toFixed(1) + '" width="' + (G.x1 - G.x0 + 8) + '" height="' + Math.max(8, (yBotBand - yTopBand)).toFixed(1) + '" rx="12"/>';
    var rcx = 201, rrx = 150, rry = 33;
    var ringD = 'M ' + (rcx - rrx) + ' ' + cyBand.toFixed(1) + ' A ' + rrx + ' ' + rry + ' 0 0 0 ' + (rcx + rrx) + ' ' + cyBand.toFixed(1);
    var curlL = 'M ' + (rcx - rrx) + ' ' + cyBand.toFixed(1) + ' A ' + rrx + ' ' + rry + ' 0 0 1 ' + (rcx - 112) + ' ' + (cyBand - 23).toFixed(1);
    var curlR = 'M ' + (rcx + rrx) + ' ' + cyBand.toFixed(1) + ' A ' + rrx + ' ' + rry + ' 0 0 0 ' + (rcx + 112) + ' ' + (cyBand - 23).toFixed(1);
    function star(x, y, s) {
      return '<path class="kt-ring-star" transform="translate(' + x + ' ' + y.toFixed(1) + ') scale(' + s + ')" d="M 0 -10 L 2.4 -2.4 L 10 0 L 2.4 2.4 L 0 10 L -2.4 2.4 L -10 0 L -2.4 -2.4 Z"/>';
    }
    var sparks = star(34, cyBand - 18, 1.15) + star(368, cyBand - 20, 1.3) +
      star(17, cyBand + 3, 0.55) + star(387, cyBand + 2, 0.6) +
      '<circle class="kt-ring-dot" cx="70" cy="' + (cyBand - 26).toFixed(1) + '" r="2.6"/>' +
      '<circle class="kt-ring-dot" cx="334" cy="' + (cyBand - 26).toFixed(1) + '" r="2.6"/>' +
      '<circle class="kt-ring-dot" cx="128" cy="' + (cyBand + 31).toFixed(1) + '" r="2.3"/>' +
      '<circle class="kt-ring-dot" cx="286" cy="' + (cyBand + 31).toFixed(1) + '" r="2.3"/>';

    return '<svg class="kt-cup-ticks" viewBox="0 0 460 389" aria-hidden="true">' +
      band +
      '<g class="kt-target-ring">' +
        '<path class="kt-ring-glow" d="' + ringD + '"/>' +
        '<path class="kt-ring-under" d="' + ringD + '"/>' +
        '<path class="kt-ring-curl" d="' + curlL + '"/><path class="kt-ring-curl" d="' + curlR + '"/>' +
        '<path class="kt-ring-dash" d="' + ringD + '"/>' +
        '<g class="kt-ring-sparks">' + sparks + '</g>' +
      '</g>' +
      ticks + '</svg>';
  }

  function pourHtml(step) {
    var cfg = D.cookCfg('pour');
    var liquid = D.liquidById(step.liquid) || D.liquidById('milk');
    var img = toolUri(liquid.pitcher);
    var pg = PITCHER_GEOM[liquid.pitcher] || PITCHER_GEOM['pitcher-milk.webp'];
    var liq = esc(step.liquid);
    var cupArt = esc(toolUri('measuring-cup'));
    return '<div class="kt-engine kt-pour" id="ktEngine" data-engine="pour" data-liquid="' + liq + '" data-ml="0" data-target-min="' + cfg.targetMin + '" data-target-max="' + cfg.targetMax + '" style="--kt-tilt:' + pg.tilt + 'deg">' +
      '<div class="kt-pour-stage" id="ktPourStage">' +
      '<div class="kt-pour-pitcher" id="ktPitcher"><img src="' + esc(img) + '" alt="" draggable="false"></div>' +
      '<svg class="kt-pour-stream liq-' + liq + '" id="ktStream" aria-hidden="true">' +
        '<defs><linearGradient id="ktStreamGrad" x1="0" y1="0" x2="0" y2="1">' +
          '<stop class="kt-sg-0" offset="0"/><stop class="kt-sg-1" offset=".55"/><stop class="kt-sg-2" offset="1"/>' +
        '</linearGradient></defs>' +
        '<path class="kt-stream-edge" id="ktStreamEdge" d=""/>' +
        '<path class="kt-stream-ribbon" id="ktStreamRibbon" d="" fill="url(#ktStreamGrad)"/>' +
        '<path class="kt-stream-hi kt-sh-a" id="ktStreamHi" d=""/>' +
        '<path class="kt-stream-hi kt-sh-b" id="ktStreamHi2" d=""/>' +
        '<g class="kt-splash" id="ktSplash">' +
          '<ellipse class="kt-splash-ring" cx="0" cy="1" rx="15" ry="4.6"/>' +
          '<path class="kt-splash-crown" d="M -13 1 Q -11 -7 -7 -2 Q -5 -12 -1.5 -2.5 Q 0 -15 2 -2.5 Q 5 -12 8 -2 Q 11 -7 13 1 Z"/>' +
          '<g class="kt-splash-drops">' +
            '<circle class="kt-drop d1" cx="-17" cy="-8" r="1.9"/>' +
            '<circle class="kt-drop d2" cx="-9.5" cy="-14" r="2.3"/>' +
            '<circle class="kt-drop d3" cx="2.5" cy="-17.5" r="2.1"/>' +
            '<circle class="kt-drop d4" cx="11" cy="-12.5" r="2.5"/>' +
            '<circle class="kt-drop d5" cx="17.5" cy="-6.5" r="1.8"/>' +
          '</g>' +
        '</g>' +
      '</svg>' +
      '<div class="kt-cup" id="ktCup">' +
        '<div class="kt-cup-liquid liq-' + liq + '" id="ktCupLiquid">' +
          '<svg class="kt-cup-liquid-svg" viewBox="0 0 460 389" aria-hidden="true">' +
            '<defs>' +
              '<clipPath id="ktCupClip"><path d="' + CUP_CLIP_D + '"/></clipPath>' +
              '<linearGradient id="ktLiqGrad" x1="0" y1="0" x2="0" y2="1">' +
                '<stop class="kt-lg-0" offset="0"/><stop class="kt-lg-1" offset=".45"/><stop class="kt-lg-2" offset="1"/>' +
              '</linearGradient>' +
              '<linearGradient id="ktLiqSide" x1="0" y1="0" x2="1" y2="0">' +
                '<stop offset="0" stop-color="#3a2415" stop-opacity=".18"/>' +
                '<stop offset=".14" stop-color="#fff" stop-opacity="0"/>' +
                '<stop offset=".40" stop-color="#fff" stop-opacity=".30"/>' +
                '<stop offset=".60" stop-color="#fff" stop-opacity="0"/>' +
                '<stop offset="1" stop-color="#3a2415" stop-opacity=".16"/>' +
              '</linearGradient>' +
            '</defs>' +
            '<g clip-path="url(#ktCupClip)">' +
              '<rect class="kt-liq-body" id="ktLiqBody" x="0" y="349" width="460" height="44" fill="url(#ktLiqGrad)"/>' +
              '<rect class="kt-liq-side" id="ktLiqSide" x="0" y="349" width="460" height="44" fill="url(#ktLiqSide)"/>' +
              '<ellipse class="kt-liq-base-glow" cx="203" cy="318" rx="96" ry="24"/>' +
              '<ellipse class="kt-liq-base-line" cx="203" cy="331" rx="88" ry="16"/>' +
              '<path class="kt-liq-glass-hi kt-gh1" d="M 104 150 C 96 210 102 282 130 328"/>' +
              '<path class="kt-liq-glass-hi kt-gh2" d="M 306 138 C 312 200 310 260 290 314"/>' +
              '<g class="kt-liq-surface-group" id="ktLiqSurfaceGroup">' +
                '<ellipse class="kt-liq-surface" id="ktLiqSurface" cx="201" cy="349" rx="120" ry="9"/>' +
                '<ellipse class="kt-liq-surface-hi" id="ktLiqSurfaceHi" cx="180" cy="347" rx="62" ry="4"/>' +
                '<g id="ktRipples">' +
                  '<ellipse class="kt-ripple r1" cx="192" cy="349" rx="18" ry="5.4"/>' +
                  '<ellipse class="kt-ripple r2" cx="192" cy="349" rx="30" ry="8.6"/>' +
                  '<ellipse class="kt-ripple r3" cx="192" cy="349" rx="42" ry="11.8"/>' +
                '</g>' +
              '</g>' +
            '</g>' +
          '</svg>' +
        '</div>' +
        '<img class="kt-cup-art" src="' + cupArt + '" alt="" draggable="false">' +
        pourTicksSvg(step, cfg) +
        '<div class="kt-cup-readout"><b id="ktMlNow">0</b><span>ml</span></div>' +
      '</div>' + sparklesHtml() + '</div>' +
      '<p class="kt-hint" id="ktHint">' + esc(t('꾹 눌러 붓고 초록 구간에서 손을 떼요')) + '</p>' +
      '<button type="button" class="kt-alt-btn is-hold" id="ktAlt"><span class="kt-alt-ico" aria-hidden="true">💧</span><span id="ktAltLabel">' + esc(t('꾹 눌러 붓기')) + '</span></button>' +
      '</div>';
  }

  function setupPour(step) {
    var cfg = D.cookCfg('pour');
    var rootEl = $('ktEngine'), stage = $('ktPourStage'), alt = $('ktAlt');
    var cupEl = $('ktCup'), band = $('ktTargetBand'), mlEl = $('ktMlNow'), hint = $('ktHint');
    var ripplesEl = $('ktRipples');
    var pitcherEl = $('ktPitcher');
    var liqBody = $('ktLiqBody'), liqSide = $('ktLiqSide'), liqSurf = $('ktLiqSurface'), liqSurfHi = $('ktLiqSurfaceHi');
    var ribbon = $('ktStreamRibbon'), edge = $('ktStreamEdge'), hi = $('ktStreamHi'), hi2 = $('ktStreamHi2');
    var splashEl = $('ktSplash');
    var liquid = D.liquidById(step.liquid) || D.liquidById('milk');
    var pg = PITCHER_GEOM[liquid.pitcher] || PITCHER_GEOM['pitcher-milk.webp'];
    var st = { type: 'pour', ml: 0, pouring: false, locked: false, done: false, cfg: cfg, timer: null, lastTs: 0, cleanup: null };
    var G = CUP_GEOM;

    function pt(x, y) { return x.toFixed(1) + ' ' + y.toFixed(1); }
    function pathOf(arr) {
      var s = '', j;
      for (j = 0; j < arr.length; j++) s += (j ? ' L ' : 'M ') + pt(arr[j][0], arr[j][1]);
      return s;
    }
    function setEllipse(el, cx, cy, rx, ry) {
      if (!el) return;
      el.setAttribute('cx', cx.toFixed(1)); el.setAttribute('cy', cy.toFixed(1));
      el.setAttribute('rx', Math.max(0, rx).toFixed(1)); el.setAttribute('ry', Math.max(0, ry).toFixed(1));
    }

    /* 주둥이 끝에서 액체 표면까지 포물선으로 휘어지는 물줄기 리본을 그린다 */
    function drawStream(sx, sy, ix, iy, k) {
      if (!ribbon) return;
      var dx = ix - sx, dy = Math.max(16, iy - sy);
      var dist = Math.max(20, Math.sqrt(dx * dx + dy * dy));
      /* 출발 접선: 주둥이 기울기를 따라 왼쪽 아래로, 도착 접선: 거의 수직 */
      var u0x = dx, u0y = dy * 0.36, u0l = Math.sqrt(u0x * u0x + u0y * u0y) || 1;
      u0x /= u0l; u0y /= u0l;
      var p0x = sx, p0y = sy;
      var c1x = sx + u0x * dist * 0.36, c1y = sy + u0y * dist * 0.36;
      var c2x = ix + 0.06 * dist, c2y = iy - dist * 0.46;
      var p1x = ix, p1y = iy;
      var N = 26, L = [], R = [], mid = [], i, t, mt, a, b, c, d, px, py, tx, ty, tl, nx, ny, w;
      for (i = 0; i <= N; i++) {
        t = i / N; mt = 1 - t;
        a = mt * mt * mt; b = 3 * mt * mt * t; c = 3 * mt * t * t; d = t * t * t;
        px = a * p0x + b * c1x + c * c2x + d * p1x;
        py = a * p0y + b * c1y + c * c2y + d * p1y;
        tx = 3 * mt * mt * (c1x - p0x) + 6 * mt * t * (c2x - c1x) + 3 * t * t * (p1x - c2x);
        ty = 3 * mt * mt * (c1y - p0y) + 6 * mt * t * (c2y - c1y) + 3 * t * t * (p1y - c2y);
        tl = Math.sqrt(tx * tx + ty * ty) || 1;
        nx = -ty / tl; ny = tx / tl;
        /* 주둥이에서 살짝 가늘게 시작해 중간에 넓어졌다가 표면에서 다시 오므라드는 폭 */
        w = k * (7.6 + 4.6 * Math.sin(Math.min(1, t * 2.3) * Math.PI * 0.5) - 4.2 * t * t * t);
        w *= 1 + 0.05 * Math.sin(t * 11 + 0.6);
        L.push([px + nx * w * 0.5, py + ny * w * 0.5]);
        R.push([px - nx * w * 0.5, py - ny * w * 0.5]);
        mid.push([px, py, w, nx, ny]);
      }
      var dR = pathOf(L) + ' L ' + pathOf(R.slice().reverse()).slice(2) + ' Z';
      ribbon.setAttribute('d', dR);
      if (edge) edge.setAttribute('d', dR);
      var h1 = [], h2 = [];
      for (i = 2; i <= N - 3; i++) {
        var m = mid[i];
        h1.push([m[0] + m[3] * m[2] * 0.16, m[1] + m[4] * m[2] * 0.16]);
        if (i >= 5 && i <= N - 6) h2.push([m[0] - m[3] * m[2] * 0.22, m[1] - m[4] * m[2] * 0.22]);
      }
      if (hi) hi.setAttribute('d', pathOf(h1));
      if (hi2) hi2.setAttribute('d', pathOf(h2));
      if (splashEl) splashEl.setAttribute('transform', 'translate(' + pt(ix, iy) + ')');
    }

    /* 주둥이 끝을 고정하고, 물줄기는 주둥이 끝에서 지금 액체 표면까지 닿게 매 프레임 다시 맞춘다. */
    function layout(f) {
      if (!stage || !cupEl || !pitcherEl) return;
      var sr = stage.getBoundingClientRect();
      var cr = cupEl.getBoundingClientRect();
      if (!sr.width || !cr.width) return;
      var pw = pitcherEl.offsetWidth, ph = pitcherEl.offsetHeight;
      var cupLeft = cr.left - sr.left, cupTop = cr.top - sr.top;
      var anchorX = cupLeft + cr.width * POUR_ANCHOR.fx;
      var anchorY = cupTop + cr.height * POUR_ANCHOR.fy;
      pitcherEl.style.left = (anchorX - pg.fx * pw).toFixed(1) + 'px';
      pitcherEl.style.top = (anchorY - pg.fy * ph).toFixed(1) + 'px';
      pitcherEl.style.transformOrigin = (pg.fx * 100).toFixed(2) + '% ' + (pg.fy * 100).toFixed(2) + '%';
      stage.style.setProperty('--kt-pour-x', anchorX.toFixed(1) + 'px');
      stage.style.setProperty('--kt-pour-y', anchorY.toFixed(1) + 'px');

      var k = Math.min(1.2, Math.max(0.72, cr.width / 222));
      var ySurf = cupY(st.ml, cfg.maxMl);
      var yS = Math.min(347.2, Math.max(66, ySurf));
      var inner = cupInnerAt(yS);
      var surfRx = Math.max(0, inner.rx - 0.6);
      var surfRy = Math.max(2, 9.2 * Math.min(1.12, Math.max(0.42, surfRx / 120)));
      if (liqBody) { liqBody.setAttribute('y', yS.toFixed(1)); liqBody.setAttribute('height', (G.h - yS + 6).toFixed(1)); }
      if (liqSide) { liqSide.setAttribute('y', yS.toFixed(1)); liqSide.setAttribute('height', (G.h - yS + 6).toFixed(1)); }
      setEllipse(liqSurf, inner.cx, yS, surfRx, surfRy);
      setEllipse(liqSurfHi, inner.cx - surfRx * 0.2, yS - surfRy * 0.26, surfRx * 0.5, surfRy * 0.4);
      if (ripplesEl) {
        var rip = ripplesEl.children;
        for (var i = 0; i < rip.length; i++) {
          rip[i].setAttribute('cx', G.impactX.toFixed(1));
          rip[i].setAttribute('cy', (yS + surfRy * 0.18).toFixed(1));
        }
      }
      var sx = anchorX + 4 * k, sy = anchorY + 1 * k;
      var ix = cupLeft + cr.width * (G.impactX / G.w);
      var iy = cupTop + cr.height * (yS / G.h) + 1;
      drawStream(sx, sy, ix, iy, k);
    }

    function paint() {
      var f = Math.max(0, Math.min(1, st.ml / cfg.maxMl));
      rootEl.dataset.ml = String(Math.round(st.ml));
      if (mlEl) mlEl.textContent = String(Math.round(st.ml));
      rootEl.classList.toggle('has-liquid', st.ml > 0.8);
      if (cupEl) cupEl.style.setProperty('--kt-fill', f.toFixed(4));
      layout(f);
      var inZone = st.ml >= cfg.targetMin && st.ml <= cfg.targetMax;
      if (band) band.classList.toggle('is-hit', inZone);
      rootEl.classList.toggle('is-in-zone', inZone);
      if (hint) {
        if (inZone) hint.textContent = t('지금 손을 떼요!');
        else if (st.ml > cfg.targetMax) hint.textContent = t('너무 많이 부었어요');
        else if (st.ml > 0) hint.textContent = t('조금 더 부어요');
        else hint.textContent = t('꾹 눌러 붓고 초록 구간에서 손을 떼요');
      }
    }
    function tick() {
      if (!st.pouring) return;
      var now = Date.now();
      var dt = Math.max(0, Math.min(0.12, (now - st.lastTs) / 1000));
      st.lastTs = now;
      if (st.ml < cfg.maxMl) {
        st.ml = Math.min(cfg.maxMl, st.ml + cfg.rateMlPerSec * dt);
        paint();
      }
    }
    function startPour(ev) {
      if (ev && ev.cancelable) ev.preventDefault();
      if (st.done || st.locked || st.pouring) return;
      st.pouring = true;
      st.lastTs = Date.now();
      rootEl.classList.add('is-pouring');
      if (alt) alt.classList.add('is-down');
      if (hint) hint.textContent = t('계속 부어요');
      if (st.timer) clearInterval(st.timer);
      st.timer = setInterval(tick, 33);
    }
    function stopPour() {
      if (!st.pouring) return;
      st.pouring = false;
      if (st.timer) { clearInterval(st.timer); st.timer = null; }
      rootEl.classList.remove('is-pouring');
      if (alt) alt.classList.remove('is-down');
      if (st.done || st.locked) return;
      var ml = st.ml;
      if (ml <= 0.5) { paint(); return; }
      if (ml >= cfg.targetMin && ml <= cfg.targetMax) {
        /* 목표 구간에서 손을 뗐다 → 성공 */
        st.locked = true;
        rootEl.classList.add('is-perfect');
        if (hint) hint.textContent = t('딱 맞았어요!');
        sound('tap'); haptic();
        setTimeout(function () { engineStepComplete(st); }, 420);
        st.cleanup && (st.completing = true);
        return;
      }
      if (ml > cfg.targetMax) {
        /* 살짝 넘침 — 조용히 닦고 같은 단계 다시 (벌점 없음) */
        st.locked = true;
        rootEl.classList.add('is-over');
        if (hint) hint.textContent = t('조금 넘쳤어요 · 다시 부어요');
        sound('miss');
        setTimeout(function () {
          st.ml = 0;
          st.locked = false;
          rootEl.classList.remove('is-over');
          paint();
        }, 620);
        return;
      }
      /* 아직 덜 부음 — 그대로 이어서 더 붓기 */
      paint();
    }

    function onDocUp() { stopPour(); }
    function onKeyDown(e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); startPour(e); } }
    function onKeyUp(e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); stopPour(); } }
    function onStageDown(ev) { startPour(ev); }
    function onAltDown(ev) { ev.stopPropagation(); startPour(ev); }

    stage.addEventListener('pointerdown', onStageDown);
    alt.addEventListener('pointerdown', onAltDown);
    alt.addEventListener('keydown', onKeyDown);
    alt.addEventListener('keyup', onKeyUp);
    doc.addEventListener('pointerup', onDocUp);
    doc.addEventListener('pointercancel', onDocUp);

    function onResize() { paint(); }
    function onImgLoad() { paint(); }
    root.addEventListener('resize', onResize);
    var pitcherImg = pitcherEl ? pitcherEl.querySelector('img') : null;
    if (pitcherImg && !pitcherImg.complete) pitcherImg.addEventListener('load', onImgLoad);
    paint();
    st.cleanup = function () {
      if (st.timer) { clearInterval(st.timer); st.timer = null; }
      st.pouring = false;
      root.removeEventListener('resize', onResize);
      if (pitcherImg) pitcherImg.removeEventListener('load', onImgLoad);
      stage.removeEventListener('pointerdown', onStageDown);
      alt.removeEventListener('pointerdown', onAltDown);
      alt.removeEventListener('keydown', onKeyDown);
      alt.removeEventListener('keyup', onKeyUp);
      doc.removeEventListener('pointerup', onDocUp);
      doc.removeEventListener('pointercancel', onDocUp);
    };
    cook.engine = st;
  }

  /* ---------- 엔진 2: 썰기 (chop) ---------- */
  function chopHtml(step) {
    var cfg = D.cookCfg('chop');
    var first = step.ings[0];
    var sprite = harvestOf(first);
    return '<div class="kt-engine kt-chop" id="ktEngine" data-engine="chop" data-cuts="0" data-need="' + cfg.cuts + '">' +
      '<div class="kt-chop-stage" id="ktChopStage">' +
      '<img class="kt-board-art" src="' + esc(toolUri('cutting-board')) + '" alt="" draggable="false">' +
      '<div class="kt-chop-line" id="ktChopLine" aria-hidden="true"></div>' +
      '<div class="kt-chop-item" id="ktChopItem" data-ing="' + esc(first) + '">' +
      '<span class="kt-half kt-half-l" style="background-image:url(' + esc(sprite) + ')"></span>' +
      '<span class="kt-half kt-half-r" style="background-image:url(' + esc(sprite) + ')"></span>' +
      '</div>' +
      '<div class="kt-chop-pile" id="ktChopPile" aria-hidden="true"></div>' +
      '<img class="kt-knife-art" id="ktKnife" src="' + esc(toolUri('kitchen-knife')) + '" alt="" draggable="false">' +
      sparklesHtml() +
      '</div>' +
      '<p class="kt-hint" id="ktHint">' + esc(t('빛나는 선을 따라 위에서 아래로 쓸어요')) + '</p>' +
      '<button type="button" class="kt-alt-btn" id="ktAlt"><span class="kt-alt-ico" aria-hidden="true">🔪</span><span id="ktAltLabel">' + esc(t('썰기 ({0}/{1})', [0, cfg.cuts])) + '</span></button>' +
      '</div>';
  }

  function setupChop(step) {
    var cfg = D.cookCfg('chop');
    var rootEl = $('ktEngine'), stage = $('ktChopStage'), alt = $('ktAlt'), altLabel = $('ktAltLabel');
    var item = $('ktChopItem'), pile = $('ktChopPile'), hint = $('ktHint'), line = $('ktChopLine');
    var st = { type: 'chop', cuts: 0, need: cfg.cuts, busy: false, done: false, cleanup: null, timers: [] };
    function later(fn, ms) { var id = setTimeout(fn, ms); st.timers.push(id); return id; }

    function setItem(ing) {
      var sprite = harvestOf(ing);
      item.setAttribute('data-ing', ing);
      item.classList.remove('is-cut');
      var halves = item.querySelectorAll('.kt-half');
      for (var i = 0; i < halves.length; i++) halves[i].style.backgroundImage = 'url(' + sprite + ')';
    }

    function triggerCut() {
      if (st.busy || st.done || !cook || cook.phase !== 'step') return;
      st.busy = true;
      var ing = step.ings[st.cuts % step.ings.length];
      setItem(ing);
      rootEl.classList.remove('is-chopping');
      void rootEl.offsetWidth;
      rootEl.classList.add('is-chopping');
      item.classList.add('is-cut');
      if (line) line.classList.add('is-flash');
      sound('tap');
      later(function () {
        /* 잘린 조각을 옆에 차곡차곡 쌓는다 */
        var token = doc.createElement('span');
        token.className = 'kt-slice';
        token.style.backgroundImage = 'url(' + harvestOf(ing) + ')';
        token.style.setProperty('--rot', ((st.cuts % 2 ? -1 : 1) * (7 + st.cuts * 4)) + 'deg');
        pile.appendChild(token);
        st.cuts++;
        rootEl.dataset.cuts = String(st.cuts);
        rootEl.classList.remove('is-chopping');
        if (line) line.classList.remove('is-flash');
        item.classList.remove('is-cut');
        if (st.cuts >= st.need) {
          st.done = true;
          st.busy = false;
          rootEl.classList.add('is-perfect');
          if (hint) hint.textContent = t('잘 썰었어요!');
          later(function () { engineStepComplete(st); }, 460);
          return;
        }
        setItem(step.ings[st.cuts % step.ings.length]);
        if (altLabel) altLabel.textContent = t('썰기 ({0}/{1})', [st.cuts, st.need]);
        if (hint) hint.textContent = t('한 번 더! 빛나는 선을 쓸어요');
        st.busy = false;
      }, 320);
    }

    /* 도마 위를 위→아래로 그으면 썰린다 */
    var drag = null;
    function onDown(ev) {
      if (st.busy || st.done) return;
      if (ev.cancelable) ev.preventDefault();
      drag = { y: ev.clientY, x: ev.clientX, pid: ev.pointerId };
      stage.setPointerCapture && (function () { try { stage.setPointerCapture(ev.pointerId); } catch (e) {} })();
    }
    function onMove(ev) {
      if (!drag || st.busy || st.done) return;
      var dy = ev.clientY - drag.y;
      var dx = Math.abs(ev.clientX - drag.x);
      if (dy > 42 && dx < 160) {
        drag = null;
        triggerCut();
      }
    }
    function onUp() { drag = null; }
    function onAlt() { triggerCut(); }

    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    alt.addEventListener('click', onAlt);
    line.classList.remove('is-flash');

    st.cleanup = function () {
      st.timers.forEach(clearTimeout); st.timers = [];
      drag = null;
      stage.removeEventListener('pointerdown', onDown);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerup', onUp);
      stage.removeEventListener('pointercancel', onUp);
      alt.removeEventListener('click', onAlt);
    };
    cook.engine = st;
  }

  /* ---------- 엔진 3: 섞기 (stir) ---------- */
  /* 볼 위에서 본 타원 표면을 따라 도는 소용돌이 팔(3갈래) — 정지 상태에서도 옅게 보인다 */
  function bowlSwirlPath(offset, turns) {
    var pts = [], n = 46, i, th, fr, x, y;
    for (i = 0; i <= n; i++) {
      th = offset + (i / n) * turns * Math.PI * 2;
      fr = 0.07 + 0.89 * (i / n);
      x = 230 + Math.cos(th) * 176 * fr;
      y = 120 + Math.sin(th) * 34 * fr;
      pts.push((i ? 'L ' : 'M ') + x.toFixed(1) + ' ' + y.toFixed(1));
    }
    return pts.join(' ');
  }
  function stirHtml(step) {
    var cfg = D.cookCfg('stir');
    var mix = STIR_MIX[cook.dish.id] || '#f6a3bc';
    var ings = step.ings.map(function (id, i) {
      return '<img class="kt-bowl-ing" src="' + esc(harvestOf(id)) + '" alt="" draggable="false" data-i="' + i + '">';
    }).join('');
    var swirls = '';
    var offs = [0, Math.PI * 2 / 3, Math.PI * 4 / 3];
    for (var s = 0; s < offs.length; s++) swirls += '<path class="kt-swirl-arm a' + s + '" d="' + bowlSwirlPath(offs[s], 1.22) + '"/>';
    var bubbles = '';
    var bub = [[146, 196, 7], [242, 214, 9], [306, 250, 6], [118, 216, 5], [204, 262, 8], [286, 198, 5]];
    for (var b = 0; b < bub.length; b++) bubbles += '<circle class="kt-bowl-bubble" cx="' + bub[b][0] + '" cy="' + bub[b][1] + '" r="' + bub[b][2] + '"/>';
    return '<div class="kt-engine kt-stir" id="ktEngine" data-engine="stir" data-turns="0" data-need="' + cfg.turns + '">' +
      '<div class="kt-stir-stage" id="ktStirStage">' +
      '<svg class="kt-stir-track" viewBox="0 0 300 300" aria-hidden="true">' +
      '<circle class="kt-track-ring" cx="150" cy="150" r="128"/>' +
      '<path class="kt-track-arrow" d="M272 136 l14 14 l-18 8" />' +
      '<path class="kt-track-arrow" d="M28 164 l-14 -14 l18 -8" />' +
      '<circle class="kt-track-dash" cx="150" cy="150" r="128"/>' +
      '<circle class="kt-knob" id="ktKnob" cx="150" cy="22" r="12"/>' +
      '</svg>' +
      '<div class="kt-bowl-wrap" id="ktBowlWrap">' +
      '<div class="kt-bowl-liquid" id="ktBowlLiquid" style="--kt-mix:0;--kt-mix-color:' + mix + '">' +
      '<svg class="kt-bowl-liq-svg" viewBox="0 0 460 328" aria-hidden="true">' +
        '<defs>' +
          '<clipPath id="ktBowlClip"><path d="M 42 94 C 72 46 146 26 230 26 C 314 26 388 46 418 94 C 420 146 402 194 374 226 C 344 262 296 296 230 296 C 164 296 116 262 86 226 C 58 194 40 146 42 94 Z"/></clipPath>' +
          '<clipPath id="ktBowlSurfClip"><ellipse cx="230" cy="120" rx="184" ry="37"/></clipPath>' +
          '<radialGradient id="ktBowlMix" cx=".5" cy=".42" r=".68">' +
            '<stop offset="0" class="kt-bm-0"/><stop offset=".55" class="kt-bm-1"/><stop offset="1" class="kt-bm-2"/>' +
          '</radialGradient>' +
          '<linearGradient id="ktBowlCream" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0" stop-color="#fffaf0"/><stop offset=".5" stop-color="#fcefd9"/><stop offset="1" stop-color="#eeddc0"/>' +
          '</linearGradient>' +
          '<radialGradient id="ktBowlShade" cx=".5" cy=".42" r=".62">' +
            '<stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset=".62" stop-color="#fff" stop-opacity="0"/>' +
            '<stop offset="1" stop-color="#8a5a3a" stop-opacity=".24"/>' +
          '</radialGradient>' +
        '</defs>' +
        '<g clip-path="url(#ktBowlClip)">' +
          '<rect class="kt-bowl-cream" x="10" y="120" width="440" height="200" fill="url(#ktBowlCream)"/>' +
          '<rect class="kt-bowl-mix" x="10" y="120" width="440" height="200" fill="url(#ktBowlMix)"/>' +
          '<rect class="kt-bowl-shade" x="10" y="120" width="440" height="200" fill="url(#ktBowlShade)"/>' +
          '<ellipse class="kt-bowl-baseglow" cx="230" cy="268" rx="120" ry="22"/>' +
          '<path class="kt-bowl-curl c1" d="M 86 180 C 140 214 214 228 300 214"/>' +
          '<path class="kt-bowl-curl c2" d="M 130 234 C 180 258 244 262 314 244"/>' +
          '<ellipse class="kt-bowl-surface" cx="230" cy="120" rx="184" ry="37"/>' +
          '<ellipse class="kt-bowl-surface-rim" cx="230" cy="120" rx="184" ry="37"/>' +
          '<g clip-path="url(#ktBowlSurfClip)">' +
            '<g class="kt-bowl-swirls kt-liquid-swirl">' + swirls + '</g>' +
            '<ellipse class="kt-bowl-sheen" cx="194" cy="108" rx="126" ry="17"/>' +
          '</g>' +
          bubbles +
          '<path class="kt-bowl-gh g1" d="M 74 122 C 78 168 94 210 122 238"/>' +
          '<path class="kt-bowl-gh g2" d="M 388 120 C 382 166 366 206 338 234"/>' +
          '<ellipse class="kt-bowl-baseline" cx="230" cy="262" rx="112" ry="25"/>' +
          '<path class="kt-bowl-rimhi" d="M 56 132 C 122 164 338 164 404 132"/>' +
        '</g>' +
      '</svg>' +
      '</div>' +
      '<img class="kt-bowl-art" src="' + esc(toolUri('mixing-bowl')) + '" alt="" draggable="false">' +
      '<div class="kt-bowl-ings" id="ktBowlIngs">' + ings + '</div>' +
      '<div class="kt-spoon-pivot" id="ktSpoonPivot"><img class="kt-spoon-art" src="' + esc(toolUri('wooden-spoon')) + '" alt="" draggable="false"></div>' +
      '</div>' +
      sparklesHtml() + '</div>' +
      '<p class="kt-hint" id="ktHint">' + esc(t('볼 주위를 둥글게 저어요')) + '</p>' +
      '<button type="button" class="kt-alt-btn" id="ktAlt"><span class="kt-alt-ico" aria-hidden="true">🥄</span><span id="ktAltLabel">' + esc(t('젓기 ({0}/{1})', [0, cfg.turns])) + '</span></button>' +
      '</div>';
  }

  function setupStir(step) {
    var cfg = D.cookCfg('stir');
    var rootEl = $('ktEngine'), stage = $('ktStirStage'), alt = $('ktAlt'), altLabel = $('ktAltLabel');
    var liquid = $('ktBowlLiquid'), pivot = $('ktSpoonPivot'), knob = $('ktKnob'), hint = $('ktHint');
    var st = { type: 'stir', turns: 0, need: cfg.turns, busy: false, done: false, cleanup: null, acc: 0, timers: [] };
    function later(fn, ms) { var id = setTimeout(fn, ms); st.timers.push(id); return id; }

    function angleDeg() { return -90 + st.acc; }
    function paint() {
      rootEl.dataset.turns = String(st.turns);
      var mix = Math.min(1, 0.3 + 0.7 * st.acc / (st.need * 90));
      if (liquid) liquid.style.setProperty('--kt-mix', mix.toFixed(3));
      if (pivot) pivot.style.setProperty('--spoon-rot', angleDeg().toFixed(1) + 'deg');
      if (knob) {
        var rad = (angleDeg() - 90) * Math.PI / 180;   /* -90° = 꼭대기 */
        knob.setAttribute('cx', (150 + 128 * Math.cos(rad)).toFixed(1));
        knob.setAttribute('cy', (150 + 128 * Math.sin(rad)).toFixed(1));
      }
      if (altLabel) altLabel.textContent = t('젓기 ({0}/{1})', [st.turns, st.need]);
    }
    function complete() {
      st.done = true;
      rootEl.classList.add('is-perfect');
      if (pivot) pivot.style.setProperty('--spoon-rot', (angleDeg() + 120).toFixed(1) + 'deg');
      if (hint) hint.textContent = t('잘 섞였어요!');
      sound('tap'); haptic();
      later(function () { engineStepComplete(st); }, 420);
    }
    function advance(deg) {
      st.acc += deg;
      var nt = Math.min(st.need, Math.floor(st.acc / 90));
      if (nt !== st.turns) {
        st.turns = nt;
        if (!st.done && st.turns >= st.need) { paint(); complete(); return; }
      }
      paint();
    }

    /* 원 그리기 — 끌고 다니는 각도만큼 진행, 방향을 바꾸면 살짝 흔들림만(벌점 없음) */
    var dragging = false, lastAng = null, lastSign = 0;
    function angleAt(ev) {
      var r = stage.getBoundingClientRect();
      return Math.atan2(ev.clientY - (r.top + r.height / 2), ev.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
    }
    function norm(d) { while (d > 180) d -= 360; while (d < -180) d += 360; return d; }
    function onDown(ev) {
      if (st.done || st.busy) return;
      if (ev.cancelable) ev.preventDefault();
      dragging = true; lastAng = angleAt(ev); lastSign = 0;
      rootEl.classList.add('is-stirring');
      try { stage.setPointerCapture(ev.pointerId); } catch (e) {}
    }
    function onMove(ev) {
      if (!dragging || st.done || st.busy) return;
      var a = angleAt(ev);
      var d = norm(a - lastAng);
      lastAng = a;
      if (Math.abs(d) < 1.2) return;
      var sign = d > 0 ? 1 : -1;
      if (lastSign && sign !== lastSign && Math.abs(d) > 3) {
        rootEl.classList.remove('is-wobble'); void rootEl.offsetWidth; rootEl.classList.add('is-wobble');
        if (hint) hint.textContent = t('방향은 상관없어요 · 둥글게 저어요');
        later(function () { if (hint && !st.done) hint.textContent = t('볼 주위를 둥글게 저어요'); }, 900);
      }
      lastSign = sign;
      advance(Math.abs(d));
      if (st.done) { dragging = false; rootEl.classList.remove('is-stirring'); }
    }
    function onUp() { dragging = false; rootEl.classList.remove('is-stirring'); }
    function onAlt() {
      if (st.done || st.busy) return;
      rootEl.classList.add('is-stirring');
      advance(90);
      later(function () { rootEl.classList.remove('is-stirring'); }, 260);
    }

    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    alt.addEventListener('click', onAlt);
    paint();

    st.cleanup = function () {
      st.timers.forEach(clearTimeout); st.timers = [];
      dragging = false;
      stage.removeEventListener('pointerdown', onDown);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerup', onUp);
      stage.removeEventListener('pointercancel', onUp);
      alt.removeEventListener('click', onAlt);
    };
    cook.engine = st;
  }

  /* ---------- 엔진 4: 굽기 (flip) — 팬을 위로 튕기기 ---------- */
  var GAUGE = { p0: [16, 84], p1: [160, -22], p2: [304, 84] };
  function gaugePoint(t) {
    var u = 1 - t;
    return [
      u * u * GAUGE.p0[0] + 2 * u * t * GAUGE.p1[0] + t * t * GAUGE.p2[0],
      u * u * GAUGE.p0[1] + 2 * u * t * GAUGE.p1[1] + t * t * GAUGE.p2[1]
    ];
  }
  function gaugePath(t0, t1, n) {
    var s = '';
    for (var i = 0; i <= n; i++) {
      var t = t0 + (t1 - t0) * i / n;
      var pt = gaugePoint(t);
      s += (i === 0 ? 'M' : 'L') + pt[0].toFixed(1) + ' ' + pt[1].toFixed(1) + ' ';
    }
    return s.trim();
  }

  function flipHtml(step) {
    var cfg = D.cookCfg('flip');
    return '<div class="kt-engine kt-flip" id="ktEngine" data-engine="flip" data-in-zone="0" data-state="aim">' +
      '<svg class="kt-gauge" id="ktGauge" viewBox="0 0 320 100" aria-hidden="true">' +
      '<path class="kt-gauge-track" d="' + gaugePath(0, 1, 24) + '"/>' +
      '<path class="kt-gauge-zone" id="ktGaugeZone" d="' + gaugePath(cfg.zoneMin, cfg.zoneMax, 8) + '"/>' +
      '<g class="kt-gauge-marker" id="ktGaugeMarker" transform="translate(160,40)">' +
      '<g transform="rotate(24)">' +
      '<rect class="kt-spat-handle" x="-4.6" y="-27" width="9.2" height="21" rx="4"/>' +
      '<rect class="kt-spat-neck" x="-3" y="-8" width="6" height="7" rx="2"/>' +
      '<rect class="kt-spat-head" x="-9.5" y="-3" width="19" height="20" rx="5"/>' +
      '<rect class="kt-spat-slot" x="-5.2" y="1.5" width="2.4" height="11" rx="1.1"/>' +
      '<rect class="kt-spat-slot" x="0" y="1.5" width="2.4" height="11" rx="1.1"/>' +
      '<rect class="kt-spat-slot" x="5.2" y="1.5" width="2.4" height="11" rx="1.1"/>' +
      '</g></g></svg>' +
      '<div class="kt-flip-stage" id="ktFlipStage">' +
      '<div class="kt-pan-wrap" id="ktPanWrap">' +
      '<div class="kt-burner-glow" aria-hidden="true"></div>' +
      '<img class="kt-burner-art" src="' + esc(toolUri('burner-base')) + '" alt="" draggable="false">' +
      '<img class="kt-pan-art" src="' + esc(toolUri('skillet-pan')) + '" alt="" draggable="false">' +
      '<div class="kt-pan-food-clip" id="ktPanFoodClip"><img class="kt-pan-food" id="ktPanFood" src="' + DINER_ART + esc(cook.dish.id) + '.png" alt="" draggable="false"></div>' +
      '<div class="kt-steam" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '</div>' +
      sparklesHtml() + '</div>' +
      '<p class="kt-hint" id="ktHint">' + esc(t('노란 구간에서 팬을 위로 튕겨요')) + '</p>' +
      '<button type="button" class="kt-alt-btn is-gold" id="ktAlt"><span class="kt-alt-ico" aria-hidden="true">🍳</span><span id="ktAltLabel">' + esc(t('뒤집기!')) + '</span></button>' +
      '</div>';
  }

  function setupFlip(step) {
    var cfg = D.cookCfg('flip');
    var rootEl = $('ktEngine'), stage = $('ktFlipStage'), alt = $('ktAlt'), hint = $('ktHint');
    var marker = $('ktGaugeMarker'), zoneEl = $('ktGaugeZone'), panWrap = $('ktPanWrap'), foodClip = $('ktPanFoodClip');
    var st = { type: 'flip', t: 0, inZone: false, zoneMin: cfg.zoneMin, zoneMax: cfg.zoneMax, flying: false, done: false, busy: false, timer: null, cleanup: null, timers: [], t0: Date.now() };

    function later(fn, ms) { var id = setTimeout(fn, ms); st.timers.push(id); return id; }
    function paintMarker() {
      var pt = gaugePoint(st.t);
      marker.setAttribute('transform', 'translate(' + pt[0].toFixed(1) + ',' + (pt[1] - 2).toFixed(1) + ')');
      var inZone = st.t >= st.zoneMin && st.t <= st.zoneMax;
      st.inZone = inZone;
      rootEl.dataset.inZone = inZone ? '1' : '0';
      marker.classList.toggle('in-zone', inZone);
      if (zoneEl) zoneEl.classList.toggle('is-hot', inZone);
    }
    function tick() {
      if (st.done || st.flying) return;
      var el = (Date.now() - st.t0) % (cfg.sweepMs * 2);
      st.t = el < cfg.sweepMs ? el / cfg.sweepMs : 2 - el / cfg.sweepMs;
      paintMarker();
    }
    paintMarker();
    st.timer = setInterval(tick, 16);

    function launchFlight() {
      stopTick();
      st.flying = true;
      rootEl.dataset.state = 'flying';
      rootEl.classList.add('is-flipping');
      panWrap.classList.remove('is-shake'); void panWrap.offsetWidth;
      panWrap.classList.add('is-tossing');
      foodClip.classList.add('is-flying');
      sound('tap'); haptic();
      later(function () {
        st.flying = false;
        st.done = true;
        rootEl.dataset.state = 'done';
        rootEl.classList.add('is-perfect');
        foodClip.classList.remove('is-flying');
        foodClip.classList.add('is-cooked');
        if (hint) hint.textContent = t('뒤집기 성공!');
        later(function () { engineStepComplete(st); }, 440);
      }, 900);
    }
    function tryFlip() {
      if (st.done || st.flying || st.busy || !cook || cook.phase !== 'step') return;
      if (st.inZone) { launchFlight(); return; }
      panWrap.classList.remove('is-shake'); void panWrap.offsetWidth;
      panWrap.classList.add('is-shake');
      if (hint) hint.textContent = t('타이밍을 다시 맞춰요');
      sound('miss'); haptic();
      later(function () { panWrap.classList.remove('is-shake'); }, 380);
    }
    function stopTick() { if (st.timer) { clearInterval(st.timer); st.timer = null; } }

    /* 팬을 위로 쓱 튕기기 */
    var flick = null;
    function onDown(ev) {
      if (st.done || st.flying) return;
      if (ev.cancelable) ev.preventDefault();
      flick = { y: ev.clientY, x: ev.clientX, fired: false };
      try { stage.setPointerCapture(ev.pointerId); } catch (e) {}
    }
    function onMove(ev) {
      if (!flick || flick.fired || st.done || st.flying) return;
      if ((flick.y - ev.clientY) > 26 && Math.abs(ev.clientX - flick.x) < 140) {
        flick.fired = true;
        tryFlip();
      }
    }
    function onUp() { flick = null; }
    function onAlt() { tryFlip(); }

    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    alt.addEventListener('click', onAlt);

    st.cleanup = function () {
      stopTick();
      st.timers.forEach(clearTimeout); st.timers = [];
      flick = null;
      stage.removeEventListener('pointerdown', onDown);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerup', onUp);
      stage.removeEventListener('pointercancel', onUp);
      alt.removeEventListener('click', onAlt);
    };
    cook.engine = st;
  }

  /* ---------- 엔진 5: 토핑 (topping) ---------- */
  function toppingHtml(step) {
    var order = step.ings.slice();
    var n = order.length;
    var trayCls = n === 4 ? 'kt-tray-4' : (n === 3 ? 'kt-tray-3' : 'kt-tray-2');
    var btns = order.map(function (id) {
      return '<button type="button" class="kt-tray-btn" data-ing="' + esc(id) + '">' +
        '<span class="kt-tray-ico"><img src="' + esc(harvestOf(id)) + '" alt="" draggable="false"></span>' +
        '<b>' + esc(ingName(id)) + '</b><i class="kt-tray-check" aria-hidden="true">✓</i></button>';
    }).join('');
    return '<div class="kt-engine kt-topping" id="ktEngine" data-engine="topping" data-placed="0" data-need="' + n + '" data-next="' + esc(order[0]) + '">' +
      '<div class="kt-topping-stage" id="ktToppingStage">' +
      '<img class="kt-serving-board" src="' + esc(toolUri('serving-board')) + '" alt="" draggable="false">' +
      '<div class="kt-tstack-area">' +
      '<div class="kt-tslot" id="ktSlot"><img class="kt-tslot-ghost" id="ktSlotGhost" src="' + esc(harvestOf(order[0])) + '" alt="" draggable="false"><span class="kt-tslot-arrow" aria-hidden="true">↓</span></div>' +
      '<div class="kt-tstack" id="ktStack"><span class="kt-tstack-base" aria-hidden="true"></span></div>' +
      '</div>' + sparklesHtml() + '</div>' +
      '<div class="kt-tray ' + trayCls + '" id="ktTray">' + btns + '</div>' +
      '<p class="kt-hint" id="ktHint">' + esc(t('빛나는 재료를 순서대로 올려요')) + '</p>' +
      '</div>';
  }

  function setupTopping(step) {
    var order = step.ings.slice();
    var rootEl = $('ktEngine'), stage = $('ktToppingStage'), tray = $('ktTray'), hint = $('ktHint');
    var stack = $('ktStack'), slot = $('ktSlot'), ghost = $('ktSlotGhost');
    var st = { type: 'topping', placed: [], next: order[0], need: order.length, busy: false, done: false, cleanup: null, timers: [] };
    function later(fn, ms) { var id = setTimeout(fn, ms); st.timers.push(id); return id; }

    function paintSlot() {
      var nx = st.next;
      rootEl.dataset.next = nx || '';
      if (!nx) { slot.classList.add('is-hidden'); return; }
      slot.classList.remove('is-hidden');
      ghost.src = harvestOf(nx);
    }

    function onTrayClick(ev) {
      var btn = ev.target.closest ? ev.target.closest('.kt-tray-btn') : null;
      if (!btn || st.busy || st.done || !cook || cook.phase !== 'step') return;
      var ing = btn.getAttribute('data-ing');
      if (ing === st.next) {
        st.busy = true;
        var idx = st.placed.length;
        st.placed.push(ing);
        st.next = order[st.placed.length] || null;
        rootEl.dataset.placed = String(st.placed.length);
        btn.classList.add('is-done');
        var layer = doc.createElement('img');
        layer.className = 'kt-tlayer';
        layer.src = harvestOf(ing);
        layer.alt = '';
        layer.draggable = false;
        layer.style.setProperty('--layer-i', String(idx));
        layer.style.setProperty('--layer-y', (idx * 15 + 8) + 'px');
        layer.style.setProperty('--layer-rot', ((idx % 2 ? -1 : 1) * (idx === 0 ? 0 : 5 + idx)) + 'deg');
        layer.style.setProperty('--layer-z', String(idx + 1));
        stack.appendChild(layer);
        sound('tap'); haptic();
        paintSlot();
        later(function () {
          st.busy = false;
          if (st.placed.length >= st.need) {
            st.done = true;
            rootEl.classList.add('is-perfect');
            if (hint) hint.textContent = t('다 올렸어요!');
            later(function () { engineStepComplete(st); }, 440);
          } else if (hint) {
            hint.textContent = t('콕 눌러 다음 재료를 올려요');
          }
        }, 260);
        return;
      }
      /* 틀린 재료 — 살짝 흔들리고 다시 */
      btn.classList.remove('is-wrong'); void btn.offsetWidth; btn.classList.add('is-wrong');
      if (hint) hint.textContent = t('다른 재료예요 · 다시 골라요');
      sound('miss'); haptic();
      later(function () { btn.classList.remove('is-wrong'); }, 380);
    }

    paintSlot();
    tray.addEventListener('click', onTrayClick);
    st.cleanup = function () {
      st.timers.forEach(clearTimeout); st.timers = [];
      tray.removeEventListener('click', onTrayClick);
    };
    cook.engine = st;
  }

  /* ---------- 완성 확인 · 완성 · 오류 ---------- */
  function finishTopHtml() {
    return '<div class="kt-cook-top">' +
      '<button type="button" class="kt-cook-back" id="ktCookBack" aria-label="' + esc(t('그만두기')) + '">' + backArrowSvg() + '</button>' +
      '<div class="kt-cook-pill"><span class="kt-cook-dishname">' + esc(foodName(cook.dish)) + '</span>' +
      '<span class="kt-cook-sep" aria-hidden="true">·</span>' +
      '<span class="kt-cook-stepname">' + esc(t('완성')) + '</span></div>' +
      '<span class="kt-cook-top-gap" aria-hidden="true"></span></div>';
  }

  function renderFinal(host) {
    host = host || $('ktCookRoot');
    if (!host || !cook) return;
    cleanupEngine();
    var food = cook.dish;
    var p = profile();
    var st = C.cookStatus(p, food.id, Date.now());
    var coins = C.isNonNegInt(p.coins) ? p.coins : 0;
    var notice = relationNotice(st.relation, food, st.buff);
    host.innerHTML = finishTopHtml() +
      '<div class="kt-cook-middle"><div class="kt-final-card" id="ktFinalCard">' +
      '<img class="kt-final-art" src="' + DINER_ART + esc(food.id) + '.png" alt="" draggable="false">' +
      '<h2>' + esc(foodName(food)) + '</h2>' +
      '<p class="kt-final-word">' + esc(t('완성!')) + '</p>' +
      '<p class="kt-final-notice' + (st.relation === 'none' ? '' : ' is-' + st.relation) + '" id="ktFinalNotice">' + esc(notice) + '</p>' +
      '<div class="kt-cost-line"><span>' + esc(t('코인')) + '</span><b class="' + (st.coinsOk ? '' : 'is-short') + '">' + coinSvg() + ' ' + (st.cost == null ? '-' : st.cost) + '</b>' +
      '<small>' + esc(t('보유 {0}', [coins])) + '</small></div>' +
      '<button type="button" class="kt-eat-btn" id="ktEatBtn">' + esc(t('완성해서 먹기')) + '</button>' +
      '<button type="button" class="kt-ghost-btn" id="ktCancel">' + esc(t('그만두기')) + '</button>' +
      '</div></div>';
    bindCookBack();
    var eat = $('ktEatBtn');
    if (eat) eat.addEventListener('click', function () { finalizeCook(); });
    var cancel = $('ktCancel');
    if (cancel) cancel.addEventListener('click', function () { cancelCooking(); });
  }

  function recipeErrorText(code) {
    switch (code) {
      case 'missing_ingredient': return t('재료가 부족해요. 텃밭에서 다시 수확해 주세요.');
      case 'insufficient_coins': return t('코인이 부족해요.');
      case 'invalid_state': return t('저장 상태를 확인할 수 없어요. 새로고침해 주세요.');
      default: return t('완성하지 못했어요.');
    }
  }
  function renderCookError(host, code) {
    host = host || $('ktCookRoot');
    if (!host || !cook) return;
    var msg = code === 'save_failed'
      ? t('저장하지 못했어요. 비용은 빠져나가지 않았어요.')
      : recipeErrorText(code);
    host.innerHTML = finishTopHtml() +
      '<div class="kt-cook-middle"><div class="kt-final-card kt-error-card" data-phase="error" data-code="' + esc(code) + '">' +
      '<p class="kt-err-msg" id="ktErrMsg">' + esc(msg) + '</p>' +
      '<button type="button" class="kt-ghost-btn" id="ktErrClose">' + esc(t('닫기')) + '</button></div></div>';
    var b = $('ktErrClose');
    if (b) b.addEventListener('click', function () { closeCookToMenu(); });
  }
  function renderConflict() {
    var host = $('ktCookRoot');
    if (!host || !cook) return;
    var msg = t('저장 기록이 바뀌어요. 새로고침해 주세요.');
    host.innerHTML = finishTopHtml() +
      '<div class="kt-cook-middle"><div class="kt-final-card kt-error-card" data-phase="conflict" data-code="stale">' +
      '<p class="kt-err-msg" id="ktErrMsg">' + esc(msg) + '</p>' +
      '<button type="button" class="kt-eat-btn" id="ktReloadBtn">' + esc(t('새로고침')) + '</button>' +
      '<button type="button" class="kt-ghost-btn" id="ktErrClose">' + esc(t('닫기')) + '</button></div></div>';
    var r = $('ktReloadBtn');
    if (r) r.addEventListener('click', function () { try { root.location.reload(); } catch (e) {} });
    var b = $('ktErrClose');
    if (b) b.addEventListener('click', function () { closeCookToMenu(); });
  }

  function renderDone(host, result) {
    host = host || $('ktCookRoot');
    if (!host || !cook) return;
    cleanupEngine();
    var food = cook.dish;
    var p = profile();
    var cost = result && result.cost != null ? result.cost : D.dishCost(food.id);
    var coins = C.isNonNegInt(p.coins) ? p.coins : 0;
    host.innerHTML = '<div class="kt-cook-middle kt-done-wrap" data-phase="done">' +
      '<div class="kt-done-card" id="ktDoneCard">' +
      '<img class="kt-done-art" src="' + DINER_ART + esc(food.id) + '.png" alt="" draggable="false">' +
      '<h2 class="kt-done-name">' + esc(foodName(food)) + '</h2>' +
      '<p class="kt-done-buff">' + esc(foodDesc(food)) + '</p>' +
      '<div class="kt-done-time"><span aria-hidden="true">⏱</span><b id="ktDoneTime">' + doneTimeText() + '</b></div>' +
      '<div class="kt-done-coins"><span>' + esc(t('-{0} 코인', [cost])) + '</span><i aria-hidden="true">·</i><span>' + esc(t('남은 코인 {0}', [coins])) + '</span></div>' +
      '<button type="button" class="kt-eat-btn" id="ktDoneOk">' + esc(t('확인')) + '</button>' +
      '</div></div>';
    var ok = $('ktDoneOk');
    if (ok) ok.addEventListener('click', function () { closeCookToMenu(); });
    stopDoneTimer();
    doneTimer = setInterval(function () {
      var el = $('ktDoneTime');
      if (!el) { stopDoneTimer(); return; }
      var txt = doneTimeText();
      if (el.textContent !== txt) el.textContent = txt;
    }, 500);
  }
  function doneTimeText() {
    var buff = C.buffState(profile(), Date.now());
    return buff ? fmtClock(buff.remainMs) : '00:00';
  }

  function closeCookToMenu() {
    stopDoneTimer(); clearCookTimers(); cleanupEngine();
    cook = null;
    try { if (screenName === 'cook') game().showScreen('menu'); else renderMenu(); } catch (e) {}
  }

  function finalizeCook() {
    if (!cook || cook.phase !== 'final') return false;
    if (cook.busy) return false;
    var session = cook.session;
    if (!session || session.status !== 'cooking') return false;
    cook.busy = true;
    var p = profile();
    var now = Date.now();
    if (C.isStale(p, storedProfile(), session)) {
      C.cancelCook(session);
      cook.busy = false;
      cook.phase = 'conflict';
      renderConflict();
      toast(t('저장 기록이 바뀌어요. 새로고침해 주세요.'));
      return false;
    }
    var f = C.finishCook(session, p, now, {
      foodGrowth: (root.ClawGarden && root.ClawGarden.foodGrowth) ? root.ClawGarden.foodGrowth : null
    });
    if (!f.ok) {
      cook.busy = false;
      cook.phase = 'failed';
      cook.errorCode = f.code === 'session_used' ? 'invalid_state' : f.code;
      renderCookError($('ktCookRoot'), cook.errorCode);
      return false;
    }
    var ok = false;
    try { ok = game().commitProfile(f.next); } catch (e) { ok = false; }
    cook.busy = false;
    if (!ok) {
      cook.phase = 'save_failed';
      cook.errorCode = 'save_failed';
      renderCookError($('ktCookRoot'), 'save_failed');
      toast(t('저장하지 못했어요. 비용은 빠져나가지 않았어요.'));
      return false;
    }
    cook.phase = 'done';
    cook.result = f.result;
    sound('tap'); haptic();
    renderDone($('ktCookRoot'), f.result);
    toast(t('{0} 효과가 15분 동안 적용돼요.', [foodName(cook.dish)]));
    return true;
  }

  function cancelCooking() {
    if (!cook) { closeModal(); return; }
    var wasCooking = cook.session && cook.session.status === 'cooking';
    abortCook(true);
    try { if (screenName === 'cook') game().showScreen('menu'); } catch (e) {}
    if (wasCooking) toast(t('조리를 그만뒀어요.'));
  }

  function abortCook(silent) {
    stopDoneTimer(); clearCookTimers(); cleanupEngine();
    if (cook && cook.session && cook.session.status === 'cooking') C.cancelCook(cook.session);
    cook = null;
  }

  /* =========================================================
     화면 전환 · 이벤트
     ========================================================= */
  function backFromField() {
    if (returnDish) {
      var d = returnDish;
      returnDish = null;
      updateBackLabel();
      game().showScreen('menu');
      openDish(d);
    } else {
      game().showScreen('diner');
    }
  }

  function bind() {
    var back = $('ktBack');
    if (back) back.addEventListener('click', backFromField);

    var plots = $('ktPlots');
    if (plots) plots.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.kt-plot') : null;
      if (!b) return;
      var idx = Number(b.getAttribute('data-plot'));
      var stage = b.getAttribute('data-stage');
      if (stage === 'empty') openPicker(idx);
      else if (stage === 'young') {
        var k = C.kitchenOf(profile());
        var plot = k.plots[idx];
        if (plot) toast(t('아직 자라는 중이에요 · {0}', [fmtClock(plot.readyAt - Date.now())]));
      } else if (stage === 'mature') harvestPlot(idx);
    });

    var seedBtn = $('ktSeedBtn');
    if (seedBtn) seedBtn.addEventListener('click', function () {
      var idx = firstEmptyPlot();
      if (idx < 0) { toast(t('빈 밭이 없어요')); return; }
      openPicker(idx);
    });
    var basketBtn = $('ktBasketBtn');
    if (basketBtn) basketBtn.addEventListener('click', openBasket);
    var gardenBtn = $('ktGardenBtn');
    if (gardenBtn) gardenBtn.addEventListener('click', openGarden);

    var pickList = $('ktPickList');
    if (pickList) pickList.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-crop]') : null;
      if (!b || b.disabled) return;
      plantCrop(pickerPlot, b.getAttribute('data-crop'));
    });
    var more = $('ktPickMore');
    if (more) more.addEventListener('click', function () { pickerShowAll = !pickerShowAll; renderPicker(); });
    var dlg = $('ktPickSheet');
    if (dlg) dlg.addEventListener('click', function (e) { if (e.target === dlg) closePicker(); });
    var bdlg = $('ktBasketSheet');
    if (bdlg) bdlg.addEventListener('click', function (e) { if (e.target === bdlg) closeBasket(); });

    var grid = $('menuGrid');
    if (grid) grid.addEventListener('click', function (e) {
      var card = e.target.closest ? e.target.closest('.kt-dish-card') : null;
      if (!card) return;
      openDish(card.getAttribute('data-dish'));
    });

    var mc = $('modalClose');
    if (mc) mc.addEventListener('click', onModalClosed);
    var modal = $('modal');
    if (modal) modal.addEventListener('click', function (e) { if (e.target === modal) onModalClosed(); });

    doc.addEventListener('claw:screen', function (e) {
      var d = e.detail || {};
      var name = d.name || '';
      var prev = screenName;
      screenName = name;
      if (name === 'field') {
        fieldActive = true;
        if (!(prev === 'menu' && returnDish)) returnDish = null;
        fieldSig = '';
        renderField();
        startFieldTick();
      } else {
        fieldActive = false;
        stopFieldTick();
        closePicker();
        closeBasket();
      }
      if (name === 'menu') { renderMenu(); startMenuTick(); }
      else stopMenuTick();
      if (name === 'cook') {
        if (cook) renderCook();
      } else if (prev === 'cook' && cook) {
        /* 다른 경로로 화면을 빠져나가면 조리 세션을 정리한다 */
        abortCook(true);
      }
      if (name !== 'menu') detail = null;
      if (name === 'diner') { try { game().updateFoodStatus(); } catch (e) {} }
    });

    doc.addEventListener('claw:i18n', function () {
      if (fieldActive) { fieldSig = ''; renderField(); }
      if (screenName === 'menu') renderMenu();
      var d = $('ktPickSheet'); if (d && d.open) renderPicker();
      var b = $('ktBasketSheet'); if (b && b.open) renderBasket();
      if (detail) renderDetail();
    });

    doc.addEventListener('visibilitychange', function () {
      if (!doc.hidden && fieldActive) { fieldSig = ''; renderField(); }
    });
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', bind);
  else bind();

  function engineSnapshot(st) {
    if (!st) return null;
    if (st.type === 'pour') return { ml: Math.round(st.ml), pouring: st.pouring, locked: st.locked, done: st.done, targetMin: st.cfg.targetMin, targetMax: st.cfg.targetMax };
    if (st.type === 'chop') return { cuts: st.cuts, need: st.need, busy: st.busy, done: st.done };
    if (st.type === 'stir') return { turns: st.turns, need: st.need, done: st.done, acc: Number(st.acc.toFixed(1)) };
    if (st.type === 'flip') return { t: Number(st.t.toFixed(3)), inZone: st.inZone, zoneMin: st.zoneMin, zoneMax: st.zoneMax, flying: st.flying, done: st.done };
    if (st.type === 'topping') return { placed: st.placed.slice(), need: st.need, next: st.next, done: st.done };
    return null;
  }

  /* ---------- 공개 API ---------- */
  root.ClawKitchen = {
    open: function () { try { game().showScreen('field'); } catch (e) {} },
    renderMenu: renderMenu,
    renderField: renderField,
    renderBasket: renderBasket,
    openBasket: openBasket,
    closeBasket: closeBasket,
    openGarden: openGarden,
    openDish: openDish,
    gotoFieldFor: gotoFieldFor,
    plant: plantCrop,
    harvest: harvestPlot,
    startCooking: startCooking,
    finalize: finalizeCook,
    cancel: cancelCooking,
    pickerOpen: function () { var d = $('ktPickSheet'); return !!(d && d.open); },
    basketOpen: function () { var d = $('ktBasketSheet'); return !!(d && d.open); },
    state: function () {
      return {
        screen: screenName, fieldActive: fieldActive,
        detail: detail ? { dishId: detail.dishId } : null,
        returnDish: returnDish,
        pickerOpen: !!(function () { var d = $('ktPickSheet'); return d && d.open; })(),
        basketOpen: !!(function () { var d = $('ktBasketSheet'); return d && d.open; })(),
        cook: cook ? {
          dishId: cook.dish.id, phase: cook.phase,
          stepIndex: cook.stepIndex, stepCount: D.stepCount(cook.dish.id),
          step: currentStep() ? currentStep().type : null,
          sessionStatus: cook.session && cook.session.status,
          engine: engineSnapshot(cook.engine),
          result: cook.result || null
        } : null
      };
    }
  };
})(window, document);
