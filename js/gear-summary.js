/* =========================================================
   gear-summary.js — 지금 걸린 도구·장신구·가구·음식 효과를 한곳에 모은다 (읽기 전용)
   · 계산은 하지 않는다. 각 모듈이 이미 합산한 값을 읽어 출처별로 나눠 보여 줄 뿐이다.
   · 도구를 늘릴 때는 TOOLS 에 한 줄을 추가한다. read() 가 null 이면 칸이 나오지 않는다.
   ========================================================= */
(function (root) {
  'use strict';
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function tr(s) { return root.I18n && root.I18n.t ? root.I18n.t(s) : s; }
  function signed(n, unit) { n = r2(n); return (n < 0 ? '−' : '+') + Math.abs(n) + (unit || ''); }

  var TOOLS = [
    { id: 'can', go: 'garden', read: function (state) {
      var D = root.GardenData;
      if (!D) return null;
      var lv = Math.max(1, Math.min(10, Math.floor(Number(state.garden && state.garden.can) || 1)));
      var cur = D.canByLevel(lv), next = lv < 10 ? D.canByLevel(lv + 1) : null;
      var need = next && root.ClawMastery && root.ClawMastery.need ? root.ClawMastery.need('can', lv) : 0;
      return { name: cur.name, level: lv, img: cur.img, effect: '성장 속도 ×' + cur.mul,
               next: !next ? '최고 레벨' : need ? '다음 ×' + next.mul + ' · 농사 Lv.' + need : '다음 ×' + next.mul };
    } }
  ];
  function tools(state) {
    return TOOLS.map(function (t) {
      var v = t.read(state || {});
      return v && Object.assign({ id: t.id, go: t.go }, v);
    }).filter(Boolean);
  }

  /* 생활 효과 — 합산값 + 출처별 값. parts: { fx: 가구 list, acc: 장신구 list, food } · total(e): 최종 적용값 */
  function lifeRows(parts, total, effects) {
    var rows = {}, order = [];
    function put(x, src, value) {
      if (!rows[x.e]) {
        var def = (effects || {})[x.e] || {};
        rows[x.e] = { e: x.e, icon: x.icon || def.icon || '✨', name: x.name || def.name || '', unit: x.unit != null ? x.unit : def.unit || '', from: [] };
        rows[x.e].daily = (x.type || def.type) === 'daily';
        order.push(x.e);
      }
      rows[x.e].from.push({ src: src, value: value });
    }
    (parts.fx || []).forEach(function (x) { put(x, '가구', x.value); });
    (parts.acc || []).forEach(function (x) { put(x, '장신구', x.value); });
    if (parts.food && parts.food.value) put({ e: parts.food.effect }, '음식', parts.food.value);
    return order.map(function (e) {
      var r = rows[e], v = r.daily ? r.from[0].value : total(e);
      var sum = r.from.reduce(function (a, f) { return a + Math.abs(f.value); }, 0);
      return { icon: r.icon, name: r.name, value: signed(v, r.unit),
               from: r.from.map(function (f) { return tr(f.src) + (r.from.length > 1 ? ' ' + signed(f.value, r.unit) : ''); }).join(' · ') +
                 (Math.abs(v) + 0.005 < sum ? ' · ' + tr('상한') : '') + (r.daily ? ' · ' + tr('매일') : '') };
    });
  }

  /* 광산 효과 — 지금 편성한 탐험대가 낀 광산 장신구 (겹치는 장신구는 mine.js 가 이미 줄여서 합산) */
  function mineRows(bonus, acc) {
    return (acc || []).map(function (def, t) {
      var v = Number(bonus && bonus[t]) || 0;
      if (def.kind !== 'mine' || !v) return null;
      var minus = /[−-]\s*$/.test(def.label);
      return { img: def.art, name: def.label.replace(/\s*[−-]\s*$/, ''), value: signed(minus ? -v : v, def.unit), from: def.name };
    }).filter(Boolean);
  }

  function read() {
    var game = root.ClawTown && root.ClawTown.game, state = (game && game.state) || {};
    var FX = root.FurnitureFX, room = root.MyRoom, acc = root.MineAccessories, mine = root.MineScreen;
    var now = FX && FX.current ? FX.current() : null;
    var party = mine && mine.ui && mine.ui.party ? mine.ui.party : [];
    if (!party.length && state.mine && Array.isArray(state.mine.party)) party = state.mine.party;
    return {
      tools: tools(state),
      life: now ? lifeRows({ fx: room && room.fx ? room.fx.totals().list : [], acc: acc ? acc.totals().list : [], food: now.food },
        now.value, FX.EFFECTS) : [],
      mine: mine && mine.bonusOf && party.length ? mineRows(mine.bonusOf(party), root.MineData && root.MineData.ACC) : []
    };
  }

  var api = { TOOLS: TOOLS, tools: tools, lifeRows: lifeRows, mineRows: mineRows, read: read };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.GearSummary = api;
})(typeof window !== 'undefined' ? window : globalThis);
