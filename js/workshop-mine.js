/* =========================================================
   workshop-mine.js — 파코의 공방 「💍 장신구」 탭
   · 제작 | 장착·강화  (네이티브 <select> 없이 알약 탭 + 인형 얼굴 고르기)
   · 저장은 MineGear/MineLink (광산 화면과 같은 곳)
   · 장착·강화 탭은 ① 착용 중인 인형 현황 ② 인형 고르기(검색) ③ 장신구 목록
     순으로 한 화면에서 다 보이게 그린다 (2026-12-17 UI 개선)
   ========================================================= */
(function(){
  'use strict';

  var D = window.MineData;
  var $ = function(id){ return document.getElementById(id); };
  function game(){ return window.ClawTown && window.ClawTown.game; }
  function Link(){ return window.MineLink; }
  function Gear(){ return window.MineGear; }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>\"]/g, function(c){
    return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '\"':'&quot;' })[c]; }); }
  function toast(m){ try{ game().toast(m); }catch(e){} }
  function sfx(n){ try{ game().sfx(n); }catch(e){} }
  function fmt(n){ return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function dollName(id){
    var d = game() && game().dollById ? game().dollById(id) : null;
    return d ? d.name : id;
  }

  /* 장신구 원화 슬롯 — 신규 2종(가넷 귀걸이·토파즈 브로치)은 임시 이모지 원화(a10.webp · a11.webp)를 쓴다.
     art 경로에 원화 파일을 올리면 코드 수정 없이 그대로 교체되고, 파일이 없거나 로드에 실패하면 emoji 배지로 대체된다. */
  function accArtHTML(def, cls){
    var em = def.emoji || '💍';
    var has = !!def.art;
    return '<span class="acc-art-wrap' + (cls ? ' ' + cls : '') + (has ? '' : ' broken') + '">' +
      (has ? '<img src="' + esc(def.art) + '" alt="" draggable="false" decoding="async">' : '') +
      '<span class="acc-art-temp" aria-hidden="true">' + em + '</span>' +
    '</span>';
  }
  /* 원화가 아직 없는 장신구는 이미지 로드가 실패하면 임시 배지로 바꾸고 깨진 img 를 남기지 않는다 */
  document.addEventListener('error', function(e){
    var img = e.target;
    if(!img || img.tagName !== 'IMG' || !img.closest) return;
    var wrap = img.closest('.acc-art-wrap');
    if(!wrap) return;
    wrap.classList.add('broken');
    img.remove();
  }, true);

  var U = { tab:'make', doll:'', q:'' };

  function isEn(){ try{ return !!(window.I18n && window.I18n.getLang && window.I18n.getLang() === 'en'); }catch(e){ return false; } }
  function tr(s){ try{ return (window.I18n && window.I18n.t) ? window.I18n.t(s) : s; }catch(e){ return s; } }
  function accName(def){ return isEn() ? (tr(def.name) || def.name) : def.name; }

  /* 장신구별 짧은 범위 안내 — 황수정 귀걸이(fx '03')는 진열대 착용 시 인형·재료 판매,
     나머지는 mine-data.js ACC[].note (적용 범위·제외 대상) 를 그대로 보여 준다. */
  function dollSaleOnly(def){ return !!(def && def.fx === '03'); }
  function accHint(def){
    if(!def) return '';
    if(dollSaleOnly(def)) return '마이룸 진열대 인형 착용 시 적용 · 인형·재료 판매';
    return def.note || '';
  }
  function craftHintHTML(def){
    var h = accHint(def);
    return h ? '<p class="acc-hint">' + esc(h) + '</p>' : '';
  }
  function rowHintHTML(def){
    var h = accHint(def);
    return h ? '<small class="acc-hint">' + esc(h) + '</small>' : '';
  }

  /* ---------- 재료 줄 ---------- */
  function stockHTML(){
    var st = Link() ? Link().stockOf() : [0, 0, 0, 0, 0, 0];
    var icons = ['☁️', '🧵', '🧶', '⛏️', '🌈', '🪙'];
    return '<div class="ws-acc-stock">' + st.map(function(n, i){
      return '<span class="ws-acc-mat" data-i="' + i + '"><i aria-hidden="true">' + icons[i] + '</i>' +
        '<b>' + fmt(n) + '</b><small>' + D.MAT_NAMES[i] + '</small></span>';
    }).join('') + '</div>';
  }

  /* ---------- 제작 탭 ---------- */
  function craftHTML(){
    var gear = Gear();
    var cards = D.ACC.map(function(def, t){
      var v = D.cost(t, -1);
      var can = gear.canPay(v);
      var costText = v.map(function(n, i){ return n ? (isEn() ? tr(D.MAT_NAMES[i]) : D.MAT_NAMES[i]) + ' ' + n : ''; })
        .filter(Boolean).join(' · ');
      var top = def.scales[5];
      return '<article class="acc-card' + (can ? '' : ' poor') + '">' +
        accArtHTML(def, 'acc-art') +
        '<div class="acc-body">' +
          '<b class="acc-name">' + esc(def.name) + '</b>' +
          '<span class="acc-kind ' + (def.kind === 'life' ? 'life' : 'mine') + '">' +
            (def.kind === 'life' ? '생활 효과' : '탐험 효과') + '</span>' +
          '<p class="acc-fx">' + esc(Gear().describe(t, 0)) + ' <em>→</em> ' + esc(Gear().describe(t, 5)) + '</p>' +
          craftHintHTML(def) +
          '<p class="acc-cost">' + esc(costText) + '</p>' +
        '</div>' +
        '<button type="button" class="acc-btn" data-acc-craft="' + t + '"' + (can ? '' : ' disabled') + '>제작</button>' +
        '</article>';
    }).join('');
    return '<div class="acc-grid">' + cards + '</div>' +
      '<p class="acc-note">생활 효과는 <b>마이룸 진열대에 놓인 인형</b>이 끼면 켜져요 · 탐험 효과는 탐험대가 끼면 광산 안에서만 적용돼요</p>';
  }

  /* =========================================================
     장착·강화 탭
     ========================================================= */

  /* 진열대에 놓인 인형 집합 */
  function shelfMap(){
    var m = {};
    try{ Link().shelf().forEach(function(id){ if(id) m[id] = true; }); }catch(e){}
    return m;
  }

  /* 착용 중인 장신구 — 인형 한 명당 한 줄 */
  function wornItems(){
    var seen = {}, out = [];
    Gear().list().forEach(function(it){
      if(!it.owner || seen[it.owner]) return;
      seen[it.owner] = true;
      out.push(it);
    });
    var inRoom = shelfMap();
    out.sort(function(a, b){
      var ra = inRoom[a.owner] ? 0 : 1, rb = inRoom[b.owner] ? 0 : 1;
      if(ra !== rb) return ra - rb;
      return String(dollName(a.owner)).localeCompare(String(dollName(b.owner)), 'ko');
    });
    return out;

  }

  /* ① 착용 중인 인형 현황 — 얼굴 · 방 진열 여부 · 장신구 · 실제 효과 · 해제 */
  function wornHTML(){
    var list = wornItems();
    if(!list.length){
      return '<div class="acc-worners"><div class="acc-wr-head"><b>💍 착용 중인 인형</b></div>' +
        '<p class="acc-wr-none">아직 없어요 · 아래에서 인형을 고르고 장신구를 장착하면 여기에 모여요</p></div>';
    }
    var inRoom = shelfMap();
    var rows = list.map(function(it){
      var def = D.ACC[it.t];
      var room = !!inRoom[it.owner];
      var life = def.kind === 'life';
      return '<div class="acc-wr-row">' +
        '<span class="acc-wr-face"><img src="assets/dolls/' + esc(it.owner) + '.png" alt="" draggable="false" decoding="async"></span>' +
        '<span class="acc-wr-gear">' + accArtHTML(def, 'acc-wr-art') + '<b>+' + it.lv + '</b></span>' +
        '<div class="acc-wr-body">' +
          '<b class="acc-wr-name">' + esc(dollName(it.owner)) +
            '<span class="acc-wr-tag' + (room ? ' in' : '') + '">' + (room ? '진열 중' : '진열 밖') + '</span></b>' +
          '<small class="acc-wr-fx">' + esc(def.name) + ' · ' + esc(Gear().describe(it.t, it.lv)) + '</small>' +
          rowHintHTML(def) +
          (life && !room ? '<small class="acc-wr-warn">진열대에 놓으면 효과가 켜져요</small>' : '') +
        '</div>' +
        '<button type="button" class="acc-btn ghost acc-wr-off" data-acc-off="' + it.uid + '">해제</button>' +
      '</div>';
    }).join('');
    return '<div class="acc-worners">' +
      '<div class="acc-wr-head"><b>💍 착용 중인 인형 ' + list.length + '명</b>' +
        '<small>진열대에 놓인 인형만 생활 효과가 켜져요</small></div>' +
      rows + '</div>';
  }

  /* ② 인형 고르기 — 보유 전체, 착용 중 → 진열 중 → 나머지 순 */
  function pickIds(){
    var shelf = [];
    try{ shelf = Link().shelf(); }catch(e){}
    var inShelf = {}, worn = {}, ids = [];
    shelf.forEach(function(id){ if(id){ inShelf[id] = true; ids.push(id); } });
    try{
      Link().ownedDolls().forEach(function(d){ if(ids.indexOf(d.id) < 0) ids.push(d.id); });
    }catch(e){}
    Gear().list().forEach(function(it){ if(it.owner) worn[it.owner] = true; });
    ids.sort(function(a, b){
      var ra = worn[a] ? 0 : (inShelf[a] ? 1 : 2);
      var rb = worn[b] ? 0 : (inShelf[b] ? 1 : 2);
      if(ra !== rb) return ra - rb;
      return String(dollName(a)).localeCompare(String(dollName(b)), 'ko');
    });
    if(U.doll && ids.indexOf(U.doll) < 0) U.doll = '';
    if(!U.doll && ids.length) U.doll = ids[0];
    return ids;
  }

  function searchInputHTML(){
    return '<div class="acc-doll-head">' +
      '<input type="search" class="acc-doll-q" data-acc-q value="' + esc(U.q) + '"' +
        ' placeholder="인형 이름 검색" aria-label="장신구를 낄 인형 찾기" autocomplete="off">' +
      '<small class="acc-doll-n" id="accDollN">' + chipsCountText() + '</small>' +
      '</div>';
  }
  function chipsCountText(){
    var ids = pickIds();
    var q = (U.q || '').trim().toLowerCase();
    if(!q) return ids.length + '';
    var n = ids.filter(function(id){ return String(dollName(id)).toLowerCase().indexOf(q) >= 0; }).length;
    return n + ' / ' + ids.length;
  }
  function chipsHTML(){
    var ids = pickIds();
    if(!ids.length) return '<p class="acc-note">아직 보유한 인형이 없어요 · 인형을 뽑으면 여기에 보여요</p>';
    var inShelf = shelfMap();
    var q = (U.q || '').trim().toLowerCase();
    var shown = q ? ids.filter(function(id){ return String(dollName(id)).toLowerCase().indexOf(q) >= 0; }) : ids;
    if(!shown.length){
      return '<p class="acc-note">「' + esc(U.q) + '」 이름의 인형이 없어요</p>';
    }
    return '<div class="acc-dolls" role="listbox" aria-label="장신구를 낄 인형">' + shown.map(function(id){
      var on = id === U.doll;
      var wearing = Gear().itemOfDoll(id);
      var def = wearing ? D.ACC[wearing.t] : null;
      var inRoom = !!inShelf[id];
      return '<button type="button" role="option" aria-selected="' + (on ? 'true' : 'false') + '"' +
        ' class="acc-doll' + (on ? ' on' : '') + (inRoom ? ' inroom' : '') + '" data-acc-doll="' + esc(id) + '">' +
        '<img src="assets/dolls/' + esc(id) + '.png" alt="" draggable="false" decoding="async">' +
        '<span>' + esc(dollName(id)) + '</span>' +
        (def ? '<i class="acc-worn" title="' + esc(def.name) + ' +' + wearing.lv + '">' +
          accArtHTML(def, 'acc-worn-art') + '+<b>' + wearing.lv + '</b></i>' : '') +
        (inRoom ? '<i class="acc-inroom" aria-hidden="true">방</i>' : '') +
        '</button>';
    }).join('') + '</div>';
  }
  function refreshChips(){
    var wrap = $('accDollWrap');
    if(wrap) wrap.innerHTML = chipsHTML();
    var n = $('accDollN');
    if(n) n.textContent = chipsCountText();
  }

  /* 강화 성공 확률 — 실패할 수 있는 단계에만 안내를 붙인다 */
  function rateHTML(lv){
    if(lv >= 5) return '';
    var rate = D.upgradeRate(lv);
    return '<p class="acc-rate' + (rate < 100 ? ' risk' : '') + '"><b>성공 확률 ' + rate + '%</b>' +
      (rate < 100 ? '<span>실패하면 재료·코인만 사라져요</span>' : '') + '</p>';
  }

  /* ③ 장신구 목록 — 고른 인형이 낀 것이 맨 위 · 착용/교체/해제가 한눈에 */
  function equipHTML(){
    var hasDolls = pickIds().length > 0;
    var strip = hasDolls
      ? searchInputHTML() + '<div id="accDollWrap">' + chipsHTML() + '</div>'
      : chipsHTML();
    var items = Gear().list();
    var worn = wornHTML();
    if(!items.length){
      return worn + strip +
        '<div class="acc-empty"><b>아직 만든 장신구가 없어요</b><small>제작 탭에서 첫 장신구를 만들어 보세요</small></div>';
    }
    var rank = function(it){ return it.owner === U.doll ? 0 : (it.owner ? 1 : 2); };
    var rows = items.slice().sort(function(a, b){ return rank(a) - rank(b) || b.uid - a.uid; })
      .map(function(it){
        var def = D.ACC[it.t];
        var mine = it.owner === U.doll;
        var other = it.owner && !mine ? it.owner : null;
        var nextCost = it.lv < 5 ? D.cost(it.t, it.lv) : null;
        var canUp = nextCost ? Gear().canPay(nextCost) : false;
        var inShelf = other ? !!shelfMap()[other] : false;
        return '<article class="acc-row' + (mine ? ' on' : '') + '">' +
          accArtHTML(def, 'acc-row-art') +
          '<div class="acc-row-body">' +
            '<b>' + esc(def.name) + ' <em>+' + it.lv + '</em>' +
              '<span class="acc-kind ' + (def.kind === 'life' ? 'life' : 'mine') + '">' +
                (def.kind === 'life' ? '생활' : '탐험') + '</span></b>' +
            '<small>' + (it.lv < 5
              ? esc(tr(Gear().describe(it.t, it.lv))) + ' → ' + esc(tr(Gear().describe(it.t, it.lv + 1)))
              : esc(Gear().describe(it.t, it.lv)) + ' · 최고 단계') + '</small>' +
            rowHintHTML(def) +
            (mine
              ? '<small class="acc-owner on">✔ 지금 ' + esc(dollName(U.doll)) + ' 착용 중</small>'
              : other
                ? '<small class="acc-owner other">' + esc(dollName(other)) + ' 착용 중' +
                  (inShelf ? ' · 진열 중' : '') + ' · 누르면 교체</small>'
                : '<small class="acc-owner free">장착 가능</small>') +
            (nextCost ? '<small class="acc-cost">' + esc(nextCost.map(function(n, i){ return n ? (isEn() ? tr(D.MAT_NAMES[i]) : D.MAT_NAMES[i]) + ' ' + n : ''; }).filter(Boolean).join(' · ')) + '</small>' : '') +
          '</div>' +
          rateHTML(it.lv) +
          '<div class="acc-row-acts">' +
            (it.lv < 5 ? '<button type="button" class="acc-btn" data-acc-up="' + it.uid + '"' + (canUp ? '' : ' disabled') + '>강화</button>' : '') +
            (mine
              ? '<button type="button" class="acc-btn ghost" data-acc-off="' + it.uid + '">해제</button>'
              : '<button type="button" class="acc-btn" data-acc-on="' + it.uid + '"' + (U.doll ? '' : ' disabled') + '>' +
                (other ? '교체' : '장착') + '</button>') +
            '<button type="button" class="acc-btn ghost" data-acc-break="' + it.uid + '">분해</button>' +
          '</div>' +
        '</article>';
      }).join('');
    return worn + strip + '<div class="acc-rows">' + rows + '</div>';
  }

  /* ---------- 생활 효과 요약 ---------- */
  function lifeHTML(){
    var acc = window.MineAccessories ? window.MineAccessories.totals() : { list: [] };
    if(!acc.list.length) return '';
    var dollSale = acc.list.some(function(x){ return x.e === '03'; });
    return '<div class="acc-life"><b>💍 진열대 생활 효과</b>' +
      acc.list.map(function(x){ return '<span>' + esc(x.text) + '</span>'; }).join('') +
      (dollSale ? '<small class="acc-life-note">마이룸 진열대 인형 착용 시 적용 · 인형·재료 판매</small>' : '') + '</div>';
  }

  /* ---------- 탭 본문 ---------- */
  function render(){
    var host = $('accPanel');
    if(!host) return;
    host.innerHTML =
      '<div class="ws-acc-top">' + stockHTML() +
        '<button type="button" class="ws-acc-mine" data-go="mine">⛏️ 새싹 광산</button>' +
      '</div>' +
      '<div class="acc-tabs" role="tablist" aria-label="장신구 작업">' +
        '<button type="button" role="tab" aria-selected="' + (U.tab === 'make') + '"' +
          ' class="acc-tab' + (U.tab === 'make' ? ' on' : '') + '" data-acc-tab="make">제작</button>' +
        '<button type="button" role="tab" aria-selected="' + (U.tab === 'equip') + '"' +
          ' class="acc-tab' + (U.tab === 'equip' ? ' on' : '') + '" data-acc-tab="equip">장착 · 강화</button>' +
      '</div>' +
      lifeHTML() +
      '<div class="acc-pane">' + (U.tab === 'make' ? craftHTML() : equipHTML()) + '</div>';
  }

  /* ---------- 이벤트 ---------- */
  document.addEventListener('click', function(e){
    var t = e.target.closest('[data-acc-tab],[data-acc-craft],[data-acc-up],[data-acc-on],[data-acc-off],[data-acc-break],[data-acc-doll]');
    if(!t) return;
    var d = t.dataset;
    if(d.accTab){ U.tab = d.accTab === 'equip' ? 'equip' : 'make'; render(); return; }
    if(d.accDoll){
      U.doll = d.accDoll;
      render();
      return;
    }
    if(d.accCraft != null){
      var tIndex = Number(d.accCraft);
      var res = Gear().craft(tIndex);
      if(res.error){ toast(res.error); return; }
      sfx('gotCommon');
      toast(res.name + ' 제작 완료! 장착·강화 탭에서 인형에게 끼워 주세요');
      U.tab = 'equip';
      render();
      return;
    }
    if(d.accUp){
      var up = Gear().upgrade(Number(d.accUp));
      if(up.error){ toast(up.error); return; }
      sfx(up.success ? 'gotCommon' : 'awakenFail');
      toast(up.success ? '강화 완료 · +' + up.lv : '강화 실패 · 재료·코인만 사라졌어요 · +' + up.lv + ' 그대로');
      render();
      return;
    }
    if(d.accOn){
      if(!U.doll){ toast('먼저 인형을 골라 주세요'); return; }
      var before = Gear().find(Number(d.accOn));
      var otherOwner = before && before.owner && before.owner !== U.doll ? before.owner : null;
      var on = Gear().equip(Number(d.accOn), U.doll);
      if(on.error){ toast(on.error); return; }
      sfx('ticket');
      toast(dollName(U.doll) + '에게 장신구를 끼웠어요' +
        (otherOwner ? ' · ' + dollName(otherOwner) + '에게서 옮겼어요' : ''));
      render();
      return;
    }
    if(d.accOff){
      var it0 = Gear().find(Number(d.accOff));
      var wasOwner = it0 && it0.owner ? it0.owner : '';
      Gear().unequip(Number(d.accOff));
      toast(wasOwner ? dollName(wasOwner) + '에게서 해제했어요' : '해제했어요');
      render();
      return;
    }
    if(d.accBreak){
      var it = Gear().find(Number(d.accBreak));
      if(!it) return;
      /* 분해 확인 — 실제 refund() 와 같은 규칙(앞 4종만 절반 버림, 무지개·코인 0)과 반환량 미리보기 */
      var refund = Gear().refund(it);
      var backTxt = refund.map(function(n, i){
        return n ? ((isEn() ? tr(D.MAT_NAMES[i]) : D.MAT_NAMES[i]) + ' ' + n) : '';
      }).filter(Boolean).join(' · ');
      var nm = accName(D.ACC[it.t]);
      var confirmMsg = isEn()
        ? nm + ' +' + it.lv + ' — break it down?\nOnly Soft Fluff, Yarn Ball, Cloth Scrap and Regular Ore are refunded at 50% (rounded down). Rainbow Ore and coins are not refunded.\n' + (backTxt ? 'Refund: ' + backTxt : 'Nothing to refund') + '\nThis cannot be undone.'
        : nm + ' +' + it.lv + '을 분해할까요?\n몽글솜·실타래·자투리 원단·일반 원석만 절반(버림) 돌려받고, 무지개 원석·코인은 돌려받지 않아요.\n' + (backTxt ? '돌려받을 재료: ' + backTxt : '돌려받을 재료 없음') + '\n되돌릴 수 없어요';
      if(!window.confirm(confirmMsg)) return;
      var br = Gear().dismantle(it.uid);
      if(br.error){ toast(br.error); return; }
      toast('분해 완료 · ' + br.back);
      render();
      return;
    }
  });

  /* 인형 이름 검색 — 입력 중에는 칩 줄만 다시 그린다(포커스 유지) */
  document.addEventListener('input', function(e){
    var q = e.target.closest && e.target.closest('[data-acc-q]');
    if(!q) return;
    U.q = q.value || '';
    refreshChips();
  });

  window.WorkshopMine = {
    render: render,
    open: function(){
      window.__wsStartTab = 'acc';
      if(game() && game().showScreen) game().showScreen('workshop');
    },
    reset: function(){ U.tab = 'make'; U.doll = ''; U.q = ''; }
  };
})();
