/* =========================================================
   mine-link.js — ⛏️ 새싹 광산 ↔ 클로 타운 실데이터 연결
   · MineLink      : 광산 재료 ↔ 공방 재료·코인·프로필 저장
   · MineGear      : 장신구 소유·제작·강화·장착·분해 (광산·공방 공용)
   · MineAccessories: 진열대 인형이 낀 생활 효과를 가구 효과 계산에 합친다
   저장 위치
     · profile.game.mine = { ore, rainbow, items[], next, sets[3], best, relic, first25, lastRun }
     · 몽글솜·실타래·자투리 원단 → profile.game.workshop.stock
     · 코인 → profile.game.coins
   ========================================================= */
(function(root){
  'use strict';

  function game(){ return root.ClawTown && root.ClawTown.game; }
  function cloud(){ return root.ClawCloud; }
  function D(){ return root.MineData; }
  function storage(){ return root.ClawTown && root.ClawTown.storage; }

  /* 공방 재고 객체를 반드시 붙어 있는 객체로 만든다 */
  function ws(){
    var g = game();
    if(!g) return null;
    if(!g.state.workshop || typeof g.state.workshop !== 'object') g.state.workshop = {};
    var w = g.state.workshop;
    if(!w.stock || typeof w.stock !== 'object') w.stock = {};
    if(!Number.isSafeInteger(w.revision)) w.revision = 0;
    /* 공방 화면(workshop.js)이 그대로 읽는 칸 — 광산만 다녀온 세이브에도 빠지지 않게 채워 둔다 */
    ['plans', 'locked', 'crafted'].forEach(function(k){
      if(!w[k] || typeof w[k] !== 'object') w[k] = {};
    });
    if(!Number.isSafeInteger(w.gift)) w.gift = -1;
    return w;
  }

  /* ---------- 저장 상태 ---------- */
  function mine(){
    var g = game();
    if(!g) return null;
    if(!g.state.mine || typeof g.state.mine !== 'object') g.state.mine = {};
    var m = g.state.mine;
    /* 배열·항목 '객체'의 정체를 유지한 채 값만 다듬는다 —
       (새 배열로 갈아 끼우면 강화·장착·프리셋이 들고 있던 참조가 끊긴다) */
    if(!Array.isArray(m.items)) m.items = [];
    for(var ii = m.items.length - 1; ii >= 0; ii--){
      var it0 = m.items[ii];
      if(!it0 || typeof it0 !== 'object' || !Number.isSafeInteger(it0.uid) ||
         !Number.isSafeInteger(it0.t) || it0.t < 0 || it0.t >= 10){ m.items.splice(ii, 1); }
    }
    m.items.forEach(function(it){
      it.lv = Math.min(5, Math.max(0, Math.floor(Number(it.lv) || 0)));
      it.owner = (typeof it.owner === 'string' && it.owner) ? it.owner : null;
    });
    if(!Array.isArray(m.sets)) m.sets = [null, null, null];
    while(m.sets.length < 3) m.sets.push(null);
    if(m.sets.length > 3) m.sets.length = 3;
    for(var si = 0; si < 3; si++){
      var set = m.sets[si];
      if(!set || typeof set !== 'object'){ m.sets[si] = null; continue; }
      if(!set.room || typeof set.room !== 'object') set.room = null;
      if(!Array.isArray(set.gear)) set.gear = [];
      else set.gear = set.gear.filter(function(x){
        return Array.isArray(x) && Number.isSafeInteger(x[0]) && typeof x[1] === 'string';
      }).map(function(x){ return [x[0], x[1]]; });
    }
    if(!Number.isSafeInteger(m.next) || m.next < 1){
      m.next = 1 + m.items.reduce(function(a, it){ return Math.max(a, it.uid); }, 0);
    }
    ['ore', 'rainbow', 'best', 'relic'].forEach(function(k){
      if(!Number.isSafeInteger(m[k]) || m[k] < 0) m[k] = 0;
    });
    m.first25 = !!m.first25;
    if(typeof m.lastRun !== 'string') m.lastRun = '';
    return m;
  }

  function saveMine(){
    var g = game();
    if(!g) return false;
    try{
      if(g.writeProfile) g.writeProfile();
      if(cloud() && cloud().saveSoon) cloud().saveSoon();
    }catch(e){ return false; }
    try{ document.dispatchEvent(new CustomEvent('mine:change')); }catch(e){}
    return true;
  }

  /* ---------- 진열대 · 보유 인형 ---------- */
  function shelf(){
    var out = [], seen = {};
    try{
      var plush = root.MyRoom && root.MyRoom.state && root.MyRoom.state.plush;
      if(plush && typeof plush === 'object'){
        Object.keys(plush).forEach(function(slot){
          (plush[slot] || []).forEach(function(id){
            if(id && !seen[id]){ seen[id] = true; out.push(id); }
          });
        });
      }
    }catch(e){}
    return out;
  }
  function ownedDolls(){
    var g = game();
    if(!g) return [];
    var got = g.state.got || {};
    return Object.keys(got).filter(function(id){ return got[id] > 0; })
      .map(function(id){
        var d = g.dollById ? g.dollById(id) : null;
        return d ? { id:id, name:d.name, stars:d.stars || 0, count:got[id] } : null;
      }).filter(Boolean);
  }

  /* ---------- 재료 ---------- */
  function stockOf(){
    var g = game(), m = mine(), w = ws();
    if(!g || !m || !w) return [0, 0, 0, 0, 0, 0];
    return [w.stock.cotton || 0, w.stock.thread || 0, w.stock.cloth || 0, m.ore || 0, m.rainbow || 0, g.state.coins || 0];
  }
  function read(){
    var m = mine() || {};
    return {
      stock: stockOf(),
      items: (m.items || []).map(function(it){ return Object.assign({}, it); }),
      shelf: shelf(),
      sets: (m.sets || []).map(function(s){ return s ? { room:s.room, gear:(s.gear || []).map(function(x){ return x.slice(); }) } : null; }),
      best: m.best || 0,
      relic: m.relic || 0,
      first25: !!m.first25,
      lastRun: m.lastRun || '',
      next: m.next || 1
    };
  }

  /* 재료를 실제로 더하고 뺀다 — vec = [솜,실,원단,원석,무지개,코인] (음수 = 소모) */
  function apply(vec){
    var g = game(), m = mine(), w = ws();
    if(!g || !m || !w) return false;
    var now = stockOf();
    for(var i = 0; i < 6; i++){
      if(!Number.isSafeInteger(vec[i]) || now[i] + vec[i] < 0) return false;
    }
    w.stock.cotton = Math.max(0, (w.stock.cotton || 0) + vec[0]);
    w.stock.thread = Math.max(0, (w.stock.thread || 0) + vec[1]);
    w.stock.cloth = Math.max(0, (w.stock.cloth || 0) + vec[2]);
    m.ore = Math.max(0, (m.ore || 0) + vec[3]);
    m.rainbow = Math.max(0, (m.rainbow || 0) + vec[4]);
    if(vec[0] || vec[1] || vec[2]) w.revision++;
    var coins = vec[5];
    if(coins > 0) g.earnCoins(coins);
    else if(coins < 0) g.spendCoins(-coins);
    return true;
  }

  /* 광산이 들고 있던 재료 스냅샷(bag.stock)과 달라진 만큼만 반영한다.
     광산 안에서 번 코인·원석은 여기서 한 번에 정산된다. */
  function write(bag, baseline){
    var m = mine();
    if(!m || !bag || !Array.isArray(bag.stock) || !Array.isArray(baseline)) return false;
    var vec = bag.stock.map(function(n, i){ return (Number(n) || 0) - (Number(baseline[i]) || 0); });
    if(vec.some(function(n){ return !Number.isSafeInteger(n); })) return false;
    if(!apply(vec)) return false;
    if(Array.isArray(bag.items)) m.items = bag.items.map(function(it){
      return { uid:it.uid, t:it.t, lv:it.lv, owner:it.owner || null };
    });
    if(Array.isArray(bag.sets)) m.sets = bag.sets;
    if(Number.isSafeInteger(bag.best)) m.best = Math.max(0, bag.best);
    if(Number.isSafeInteger(bag.relic)) m.relic = Math.max(0, bag.relic);
    if(bag.first25 !== undefined) m.first25 = !!bag.first25;
    if(typeof bag.lastRun === 'string') m.lastRun = bag.lastRun;
    if(Number.isSafeInteger(bag.next)) m.next = Math.max(1, bag.next);
    mine();   /* 다시 정리(방어) */
    return saveMine();
  }

  /* =========================================================
     MineGear — 장신구 소유·제작·강화·장착
     ========================================================= */
  function show(v){
    return v.map(function(n, i){ return n ? D().MAT_NAMES[i] + ' ' + n : ''; }).filter(Boolean).join(' · ');
  }
  function describe(t, lv){
    var def = D().ACC[t];
    var v = def.scales[Math.max(0, Math.min(5, lv))];
    var unit = def.unit || '';
    if(def.kind === 'life' && unit === '%p') return def.label + ' +' + v + '%p';
    if(def.kind === 'life') return def.label + ' +' + v + '%';
    return def.label + ' +' + v + unit;
  }
  function find(uid){
    var m = mine();
    if(!m) return null;
    for(var i = 0; i < m.items.length; i++) if(m.items[i].uid === uid) return m.items[i];
    return null;
  }
  function itemOfDoll(dollId){
    var m = mine();
    if(!m || !dollId) return null;
    for(var i = 0; i < m.items.length; i++) if(m.items[i].owner === dollId) return m.items[i];
    return null;
  }
  function craft(t){
    var m = mine();
    if(!m) return { error:'저장 공간을 찾지 못했어요.' };
    var v = D().cost(t, -1);
    var now = stockOf();
    if(v.some(function(n, i){ return n > now[i]; })) return { error:'재료가 부족해요 · ' + show(v) };
    if(!apply(D().cost(t, -1).map(function(n){ return -n; }))) return { error:'재료를 쓰지 못했어요.' };
    var item = { uid: m.next++, t:t, lv:0, owner:null };
    m.items.push(item);
    saveMine();
    return { ok:true, uid:item.uid, name:D().ACC[t].name };
  }
  function upgrade(uid){
    var m = mine(), it = find(uid);
    if(!m || !it) return { error:'장신구를 찾지 못했어요.' };
    if(it.lv >= 5) return { error:'이미 최고 단계예요.' };
    var v = D().cost(it.t, it.lv);
    var now = stockOf();
    if(v.some(function(n, i){ return n > now[i]; })) return { error:'재료가 부족해요 · ' + show(v) };
    apply(v.map(function(n){ return -n; }));
    it.lv++;
    saveMine();
    return { ok:true, lv:it.lv };
  }
  function equip(uid, dollId){
    var m = mine(), it = find(uid);
    if(!m || !it) return { error:'장신구를 찾지 못했어요.' };
    if(!dollId) return { error:'인형을 골라 주세요.' };
    var other = itemOfDoll(dollId);
    if(other) other.owner = null;
    it.owner = dollId;
    saveMine();
    return { ok:true };
  }
  function unequip(uid){
    var it = find(uid);
    if(!it) return { error:'장신구를 찾지 못했어요.' };
    it.owner = null;
    saveMine();
    return { ok:true };
  }
  function refund(it){
    var v = D().cost(it.t, -1);
    for(var lv = 0; lv < it.lv; lv++){
      v = v.map(function(n, i){ return n + D().cost(it.t, lv)[i]; });
    }
    return v.map(function(n, i){ return i < 4 ? Math.floor(n / 2) : 0; });
  }
  function dismantle(uid){
    var m = mine(), it = find(uid);
    if(!m || !it) return { error:'장신구를 찾지 못했어요.' };
    var back = refund(it);
    apply(back);
    m.items = m.items.filter(function(x){ return x.uid !== uid; });
    m.sets.forEach(function(s){ if(s) s.gear = s.gear.filter(function(g){ return g[0] !== uid; }); });
    saveMine();
    return { ok:true, back:show(back) };
  }

  /* ---------- 생활 효과 합산 (진열대에 놓인 인형만) ---------- */
  function lifeTotals(dollIds){
    var ids = dollIds || shelf();
    var m = mine();
    var out = { list: [], daily: {}, dailyList: [] };
    if(!m) return out;
    var seen = {};
    m.items.forEach(function(it){
      var def = D().ACC[it.t];
      if(!def || def.kind !== 'life' || !def.fx) return;
      if(!it.owner || ids.indexOf(it.owner) < 0) return;
      if(seen[it.uid]) return;
      seen[it.uid] = true;
      var value = def.scales[it.lv];
      var hit = out.list.filter(function(x){ return x.e === def.fx; })[0];
      if(hit){
        hit.value = Math.round((hit.value + value) * 100) / 100;
        hit.items.push(def.name);
        hit.text = hit.name + ' +' + hit.value + (def.unit || '');
      } else {
        out.list.push({
          e: def.fx, name: def.label, full: def.label, icon: '💍',
          type: def.unit === '%p' ? 'prob' : 'pct', value: value, unit: def.unit || '',
          text: def.label + ' +' + value + (def.unit || ''),
          cap: null, capped: false, items: [def.name], from: 'acc'
        });
      }
    });
    return out;
  }

  /* 가구 효과 합산(totals)에 장신구 생활 효과를 얹는다 */
  function merge(totals){
    var base = totals && Array.isArray(totals.list) ? totals : { list: [], daily: {}, dailyList: [] };
    var acc = lifeTotals();
    if(!acc.list.length) return base;
    var EFFECTS = (root.FurnitureFX && root.FurnitureFX.EFFECTS) || {};
    var out = {
      list: base.list.map(function(x){ return Object.assign({}, x, { items: (x.items || []).slice() }); }),
      daily: base.daily || {},
      dailyList: base.dailyList || []
    };
    acc.list.forEach(function(x){
      var def = EFFECTS[x.e] || {};
      var hit = out.list.filter(function(l){ return l.e === x.e; })[0];
      if(hit){
        hit.value = Math.round((hit.value + x.value) * 100) / 100;
        hit.items = (hit.items || []).concat(x.items);
        hit.from = 'mixed';
        hit.text = (hit.name || x.name) + ' +' + hit.value + (hit.unit || x.unit || '');
      } else {
        out.list.push(Object.assign({}, x, { items: x.items.slice() }));
      }
      var cap = def.cap;
      if(cap != null){
        out.list.forEach(function(l){
          if(l.e === x.e && Math.abs(l.value) > cap){
            l.value = l.value < 0 ? -cap : cap;
            l.capped = true;
          }
        });
      }
    });
    return out;
  }

  root.MineLink = {
    valid: function(){ return !!(game() && storage()); },
    read: read, write: write, apply: apply,
    mine: mine, shelf: shelf, ownedDolls: ownedDolls, stockOf: stockOf,
    save: saveMine, show: show, describe: describe
  };
  root.MineGear = {
    list: function(){ return (mine() || { items: [] }).items.slice(); },
    find: find, itemOfDoll: itemOfDoll,
    craft: craft, upgrade: upgrade, equip: equip, unequip: unequip, dismantle: dismantle,
    refund: refund, describe: describe, show: show,
    cost: function(t, lv){ return D().cost(t, lv); },
    canPay: function(v){ var now = stockOf(); return !v.some(function(n, i){ return n > now[i]; }); }
  };
  root.MineAccessories = {
    activeDolls: function(){ return shelf(); },
    totals: lifeTotals,
    merge: merge
  };
})(typeof window !== 'undefined' ? window : globalThis);
