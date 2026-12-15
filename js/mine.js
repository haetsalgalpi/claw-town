/* =========================================================
   mine.js — ⛏️ 새싹 광산 화면 (지하 6지역 · 7×8 블록 보드)
   · 재화: 몽글솜·실타래·자투리 원단·일반 원석·무지개 원석·코인 (MineLink)
   · 장신구: MineGear (공방 장신구 탭과 같은 저장소)
   · 진행 중 탐험은 이 기기(localStorage)에만 체크포인트한다.
   ========================================================= */
(function(){
  'use strict';

  var D = window.MineData;
  var $ = function(id){ return document.getElementById(id); };
  function game(){ return window.ClawTown && window.ClawTown.game; }
  function Link(){ return window.MineLink; }
  function Gear(){ return window.MineGear; }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){
    return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]; }); }
  function sfx(n){ try{ if(game() && game().sfx) game().sfx(n); }catch(e){} }
  function toast(m){ try{ if(game() && game().toast) game().toast(m); }catch(e){} }
  function fmt(n){ return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  /* ---------------- 상태 ---------------- */
  var S = {
    seed:0, x:3, y:0, energy:40, cap:40, deep:0, loot:0, steps:0,
    grid:new Map(), trail:{}, discount:new Set(), perks:new Array(9).fill(0), gate:25, limit:12,
    charge:new Array(12).fill(0), rare:0, relic:0, shield:0, lives:0, used:false, armed:false,
    over:true, settling:false, waiting:false, practice:false,
    rescue:false, revived:false,
    active:[], team:[], bonus:[], historyList:[], currentRun:'', record:0,
    milestonePaid:false, fresh:true
  };
  var U = { party:[], filter:'all', search:'', ready:false };
  var BAG = null;
  function bag(){ if(!BAG) BAG = Link().read(); return BAG; }
  function refreshBag(){ BAG = null; }

  function runKey(){
    var acc = window.ClawCloud && window.ClawCloud.account;
    return 'claw.mine.run.v7:' + (acc ? acc.id : 'guest');
  }

  /* ---------------- 인형 · 재능 ---------------- */
  function talentOf(id){ return D.talentOf(id); }
  function dollName(id){
    var d = game() && game().dollById ? game().dollById(id) : null;
    return d ? d.name : id;
  }
  function dollStars(id){
    var d = game() && game().dollById ? game().dollById(id) : null;
    return d ? (d.stars || 0) : 0;
  }
  function ownedMap(){
    var got = (game() && game().state && game().state.got) || {};
    return got;
  }
  /* 고를 수 있는 인형 — 보유 인형 먼저, 재능 3종이 안 되면 체험 인형으로 채운다 */
  function available(){
    var got = ownedMap();
    var list = [], seen = {};
    Object.keys(got).forEach(function(id){
      if(got[id] > 0 && !seen[id]){
        seen[id] = true;
        list.push({ id:id, name:dollName(id), stars:dollStars(id), talent:talentOf(id), owned:true });
      }
    });
    list.sort(function(a, b){ return (b.stars - a.stars) || a.name.localeCompare(b.name, 'ko'); });
    var talents = {};
    list.forEach(function(d){ talents[d.talent] = true; });
    if(Object.keys(talents).length < 3){
      var ids = Object.keys(D.TALENT_OF);
      ids.forEach(function(id){
        if(Object.keys(talents).length >= 3 || seen[id]) return;
        var t = talentOf(id);
        if(talents[t]) return;
        talents[t] = true;
        seen[id] = true;
        list.push({ id:id, name:dollName(id), stars:dollStars(id), talent:t, owned:false });
      });
    }
    return list;
  }
  function autoParty(){
    var list = available(), picked = [], used = {};
    var got = ownedMap();
    for(var i = 0; i < list.length && picked.length < 3; i++){
      var d = list[i];
      if(used[d.talent]) continue;
      /* 체험 인형보다 실제 보유 인형을 먼저 */
      if(!d.owned && picked.length + (list.length - i) > 3 && !got[d.id]) {
        /* 뒤에 보유 인형이 남아 있으면 건너뛴다 */
        var later = list.slice(i + 1).some(function(x){ return x.owned && !used[x.talent]; });
        if(later) continue;
      }
      used[d.talent] = true;
      picked.push(d.id);
    }
    /* 재능이 모자라면 남은 인형으로 채운다 */
    for(var j = 0; j < list.length && picked.length < 3; j++){
      if(picked.indexOf(list[j].id) < 0) picked.push(list[j].id);
    }
    return picked;
  }
  function equipped(dollId){
    var items = bag().items || [];
    for(var i = 0; i < items.length; i++) if(items[i].owner === dollId) return items[i];
    return null;
  }
  function sum(ids){
    var totals = new Array(10).fill(0), seen = {};
    ids.forEach(function(id){
      if(seen[id]) return;
      seen[id] = true;
      var a = equipped(id);
      if(a && D.ACC[a.t]) totals[a.t] += D.ACC[a.t].scales[a.lv] || 0;
    });
    return totals;
  }
  function talentIcon(k){ return D.TALENTS[k] ? D.TALENTS[k].icon : ''; }
  function portrait(id, cls){
    return '<img class="' + (cls || 'mn-face') + '" src="assets/dolls/' + esc(id) + '.png" alt="" draggable="false" decoding="async">';
  }

  /* ---------------- 지형 생성 (시드 고정) ---------------- */
  function zone(j){ return Math.min(5, Math.floor(j / 50)); }
  function roll(i, j, salt){
    salt = salt || 0;
    var n = S.seed ^ Math.imul(i + 11, 73856093) ^ Math.imul(j + 37, 19349663) ^ Math.imul(salt + 17, 83492791);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function depthCost(j){ return Math.min(4, Math.max(0, Math.floor((j - 50) / 100))); }
  var POOLS = [
    [8, 7, 10, 13, 14, 15, 16],
    [4, 8, 8, 10, 13, 16],
    [11, 11, 3, 9, 8, 13],
    [7, 7, 14, 14, 16, 10],
    [12, 12, 12, 9, 13, 16],
    [9, 9, 15, 14, 16, 10]
  ];
  function row(j){
    if(!S.grid.has(j)){
      var n = S.seed ^ Math.imul(j + 1, 2654435761);
      var r = function(){ n = (Math.imul(1664525, n) + 1013904223) >>> 0; return n / 4294967296; };
      var a = [];
      for(var c = 0; c < 7; c++){
        var q = r();
        a.push(q < 0.38 ? 0 : q < 0.58 ? 1 : q < 0.71 ? 2 : q < 0.84 ? 3 : q < 0.87 ? 4 : q < 0.90 ? 5 : 6);
      }
      if(j === 0) a = [6, 6, 6, 6, 6, 6, 6];
      if(j === 1) a = [0, 1, 3, 0, 1, 4, 2];
      if(j === 3) a[3] = 5;
      if(j >= 4){
        a = a.map(function(t, i){
          var z = zone(j), q2 = roll(i, j, 1), pool = POOLS[z];
          if(q2 < 0.065) return pool[Math.floor(roll(i, j, 2) * pool.length)];
          if(z >= 2 && q2 < 0.09) return 2;
          if((t === 1 && S.team.indexOf(9) >= 0 && roll(i, j, 3) < 0.24) || (S.perks[7] && q2 > 0.97)) return 7;
          if(t === 3 && roll(i, j, 4) < (S.team.indexOf(11) >= 0 ? 0.23 : 0.12)) return 9;
          return t;
        });
      }
      S.grid.set(j, a);
    }
    return S.grid.get(j);
  }
  function price(i, j, from){
    if(from === undefined) from = S.y;
    if((S.armed !== 4 || i === S.x) && j === from + 1 && j <= S.deep && S.team.indexOf(5) >= 0) return 0;
    var t = row(j)[i], c = D.TILES[t].cost;
    if(!c || S.shield) return 0;
    if(S.discount.has(j * 7 + i)) c = Math.max(0, c - 2);
    if(!c) return 0;
    var minus = (t === 2 ? S.perks[0] : 0) + ((S.team.indexOf(6) >= 0 && S.energy <= S.cap / 4) ? 1 : 0);
    var depth = (t === 3 && S.discount.has(j * 7 + i)) ? 0 : depthCost(j);
    return Math.max(1, c - minus) + depth;
  }
  function need(k){
    return Math.max(k === 1 || k === 7 ? 8 : 3,
      S.limit + (k === 4 ? 4 : 0) - ((S.bonus[7] && S.bonus[7][k]) || 0));
  }

  /* ---------------- 화면 그리기 ---------------- */
  function paintChrome(){
    var z = zone(S.y), reg = D.REGIONS[z];
    /* css/mine.css 안에서 var() 를 쓰므로 경로는 그 파일 기준(../assets)으로 건넨다 */
    var photo = 'url("../' + reg.bg + '")';
    $('screen-mine').style.setProperty('--mn-photo', photo);
    $('screen-mine').style.setProperty('--mn-board', reg.shade);
    $('mnZone').textContent = reg.name;
    $('mnZoneSub').textContent = z === 5 ? '지하 최심부'
      : '지하 ' + (z + 1) + '지역 · ' + z * 50 + '~' + (z * 50 + 49) + 'm';
    $('mnDepth').textContent = S.y + ' m';
    $('mnPower').textContent = S.energy + ' / ' + S.cap;
    $('mnLoot').textContent = S.loot;
    $('mnRare').textContent = S.rare;
    $('mnBest').textContent = '최고 ' + S.record + ' m';
    var bar = $('mnBar');
    bar.max = S.cap; bar.value = Math.max(0, S.energy);
    $('mnNext').textContent = '쉼터 ' + S.gate + 'm · ' +
      (z < 5 ? '다음 지역 ' + ((z + 1) * 50 - S.y) + 'm' : '최심부') +
      (depthCost(S.y) ? ' · 비용 +' + depthCost(S.y) : '') +
      (S.shield ? ' · 🛡️' + S.shield : '');
  }

  function paintBoard(){
    var board = $('mnBoard');
    if(!board) return;
    var top = Math.max(0, S.y - (S.armed === 5 ? 3 : 2));
    var html = '';
    for(var j = top; j < top + 8; j++){
      for(var i = 0; i < 7; i++){
        var t = row(j)[i], def = D.TILES[t];
        var d = Math.abs(i - S.x) + Math.abs(j - S.y);
        var c = price(i, j);
        if(S.armed === true || S.armed === 5) c = 0;
        var ok = target(i, j);
        var sealed = j < S.y && S.armed !== 5;
        var cls = sealed ? 'sealed' : !d ? 'here' : ok ? 'near' : (t === 6 ? 'open' : 'far');
        var inner;
        if(ok && S.armed === 5) inner = '<span class="mn-face" aria-hidden="true">⏪</span>';
        else if(!d) inner = S.active[0] ? portrait(S.active[0], 'mn-face') : '';
        else if(t === 6) inner = '';
        else inner = '<img class="mn-tile" src="' + def.art + '" alt="" draggable="false" decoding="async">' +
          (c ? '<i>' + c + '</i>' : '');
        var label = sealed ? '지나온 층' : (i + 1) + '열 · ' + def.name + (c ? ' · 에너지 ' + c : '');
        html += '<button type="button" class="mn-cell ' + cls + '" data-i="' + i + '" data-j="' + j + '"' +
          (ok ? '' : ' disabled') + ' aria-label="' + label + '">' + inner + '</button>';
      }
    }
    board.innerHTML = html;
  }

  function partyAction(k){
    return ['폭파', '회복 +8', '', '', '순간이동', '되돌리기', '', '보호막', '열 선택', '', '변환', '별 읽기'][k] || '';
  }
  function paintTeam(){
    var host = $('mnTeam');
    if(!host) return;
    host.innerHTML = S.team.map(function(k, idx){
      var dollId = S.active[idx];
      var passive = [2, 3, 6, 9, 11].indexOf(k) >= 0;
      var selected = k === 0 ? S.armed === true : S.armed === k;
      var disabled = passive || S.charge[k] < need(k) ||
        (k === 1 && S.energy === S.cap) || (k === 5 && !S.y) || (k === 4 && !canJump());
      var sub = passive ? (k === 3 && S.used ? '사용 완료' : '자동')
        : S.charge[k] < need(k) ? S.charge[k] + '/' + need(k)
          : selected ? '취소' : partyAction(k);
      return '<button type="button" class="mn-member' + (selected ? ' armed' : (!disabled ? ' ready' : '')) + '"' +
        ' data-k="' + k + '" data-idx="' + idx + '"' + (disabled ? ' disabled' : '') +
        ' style="--fill:' + (passive ? 0 : Math.round(100 * Math.min(1, S.charge[k] / need(k)))) + '%">' +
        '<img src="assets/dolls/' + esc(dollId) + '.png" alt="" draggable="false" decoding="async">' +
        '<b>' + esc(D.TALENTS[k].name) + '</b><small>' + esc(sub) + '</small></button>';
    }).join('');
  }

  /* 보드는 남은 높이에 맞춰 7:8 비율을 유지한 채 줄인다 (짧은 화면에서 팀 줄을 덮지 않게) */
  function fitBoard(){
    var wrap = document.querySelector('#screen-mine .mn-board-wrap');
    var board = $('mnBoard');
    if(!wrap || !board) return;
    var w = wrap.clientWidth, h = wrap.clientHeight;
    if(!w || !h) return;
    var bw = Math.min(w, Math.floor(h * 7 / 8));
    board.style.width = bw + 'px';
    board.style.height = Math.round(bw * 8 / 7) + 'px';
  }

  function draw(msg){
    paintChrome();
    paintBoard();
    paintTeam();
    fitBoard();   /* 팀 줄까지 그린 뒤 남은 높이로 보드를 맞춘다 */
    var note = $('mnNote');
    if(S.y < S.deep && S.team.indexOf(5) >= 0){
      note.textContent = '↓ ' + S.deep + 'm까지 아래로 무료 · 옆길은 비용 발생';
    } else note.textContent = msg || '';
    checkpoint();
  }

  /* ---------------- 이동 ---------------- */
  function landing(j){ return S.trail[j] === undefined ? S.x : S.trail[j]; }
  function target(i, j, mode){
    if(mode === undefined) mode = S.armed;
    var dx = Math.abs(i - S.x), dy = j - S.y;
    if(i < 0 || i > 6 || j < 0) return false;
    if(mode === 8) return j === S.y + 1;
    if(mode === 5) return dy < 0 && dy >= -3 && i === landing(j);
    if(dy < 0 || dx + dy === 0) return false;
    if(mode === 4) return Math.max(dx, dy) <= 5 && price(i, j) <= S.energy;
    return dx + dy === 1;
  }
  function canJump(){
    for(var j = S.y; j <= S.y + 5; j++){
      for(var i = 0; i < 7; i++) if(target(i, j, 4)) return true;
    }
    return false;
  }
  function stuck(){
    if([7, 8].some(function(k){ return S.team.indexOf(k) >= 0 && S.charge[k] >= need(k); })) return false;
    if((S.team.indexOf(0) >= 0 && S.charge[0] >= need(0)) || (S.team.indexOf(1) >= 0 && S.charge[1] >= need(1))) return false;
    if((S.team.indexOf(5) >= 0 && S.charge[5] >= need(5) && S.y > 0) ||
       (S.team.indexOf(4) >= 0 && S.charge[4] >= need(4) && canJump())) return false;
    var q = [[S.x, S.y]], seen = {};
    for(var qi = 0; qi < q.length; qi++){
      var a = q[qi][0], b = q[qi][1], key = b * 7 + a;
      if(seen[key]) continue;
      seen[key] = true;
      var nb = [[a + 1, b], [a - 1, b], [a, b + 1]];
      for(var ni = 0; ni < nb.length; ni++){
        var i2 = nb[ni][0], j2 = nb[ni][1];
        if(i2 < 0 || i2 > 6 || j2 < 0) continue;
        var t = row(j2)[i2];
        if(t === 6) q.push([i2, j2]);
        else if(price(i2, j2, b) <= S.energy) return false;
      }
    }
    return true;
  }

  function collect(i, j, out){
    var v = row(j)[i];
    var r = row(j).slice();
    r[i] = 6;
    S.grid.set(j, r);
    if(v === 3 || v === 9) S.loot += (roll(i, j, 90) * 100 < S.bonus[8] ? 1 : 0) + 1 +
      (S.team.indexOf(2) >= 0 ? 1 : 0) + (S.perks[6] && roll(i, j, 7) < 0.25 ? 1 : 0);
    if(v === 4) S.energy += 6 + (S.bonus[9] || 0) + 3 * S.perks[2];
    if(v === 7) S.loot += 2 + Math.floor(roll(i, j, 8) * 5);
    if(v === 8) S.energy += 10;
    if(v === 9) S.rare++;
    if(v === 13) S.charge = S.charge.map(function(_, k){ return need(k); });
    if(v === 14){
      if(roll(i, j, 9) < 0.3){ S.relic++; out.relic = true; }
      else S.loot += 2;
    }
    if(v === 15){ S.cap += 5; S.energy += 5; }
    S.energy = Math.min(S.cap, S.energy);
  }

  function move(a, b){
    if(S.over || S.settling || !target(a, b)) return;
    if(S.armed === 8){
      for(var j2 = S.y + 1; j2 <= S.y + 5; j2++) S.discount.add(j2 * 7 + a);
      S.charge[8] = 0; S.armed = false;
      return finish((a + 1) + '열 5칸 비용 −2');
    }
    var mode = S.armed, t = row(b)[a];
    var free = mode === true || mode === 5 ||
      ((mode === false || mode === 4) && a === S.x && b === S.y + 1 && b <= S.deep && S.team.indexOf(5) >= 0);
    var cost = free ? 0 : price(a, b);
    if(cost > S.energy) return draw('에너지가 부족해. 다른 길이나 재능을 써 봐!');
    if(!free && S.shield && D.TILES[t].cost) S.shield--;
    var dx = Math.sign(a - S.x), dy = Math.sign(b - S.y);
    var floor = (mode === 4 || mode === 5) ? b : S.y;
    var before = S.loot, old = S.energy, beforeRare = S.rare, extra = '';
    S.energy -= cost; S.steps++; S.trail[S.y] = S.x; S.x = a; S.y = b;
    if(t !== 6 && !mode && !free && !(cost === 0 && D.TILES[t].cost)){
      S.charge = S.charge.map(function(n, k){ return Math.min(need(k), n + 1); });
    }
    if(mode) S.charge[mode === true ? 0 : mode] = 0;
    S.armed = false;
    var out = {};
    var radius = t === 5 ? 1 + S.perks[3] : (mode === true ? 1 : 0);
    for(var jj = Math.max(floor, S.y - radius); jj <= S.y + radius; jj++){
      for(var ii = Math.max(0, S.x - radius); ii <= Math.min(6, S.x + radius); ii++) collect(ii, jj, out);
    }
    if(t === 16){
      for(var j3 = S.y; j3 <= S.y + 2; j3++){
        for(var i3 = Math.max(0, S.x - 2); i3 <= Math.min(6, S.x + 2); i3++){
          if([3, 9].indexOf(row(j3)[i3]) >= 0) collect(i3, j3, out);
        }
      }
    }
    if(t === 10 || (t === 11 && dy >= 0)){
      S.trail[S.y] = S.x;
      if(t === 10) S.y += 3 + Math.floor(roll(S.x, S.y, 11) * 5);
      else { S.x = Math.max(0, Math.min(6, S.x + 2 * dx)); S.y += 2 * dy; }
      collect(S.x, S.y, out);
    }
    S.deep = Math.max(S.deep, S.y);
    if(!S.practice && S.deep > S.record) S.record = S.deep;
    if(out.relic) extra += ' 🏺+1';
    if(S.rare > beforeRare) extra += ' 🌈+' + (S.rare - beforeRare);
    var head = mode === 5 ? '⏪ 복귀' : mode === true ? '💥 폭파' : D.TILES[t].name;
    var msg = head + '　⚡ ' + (S.energy > old ? '+' : '') + (S.energy - old) +
      (S.loot > before ? '　💎 +' + (S.loot - before) : '') + extra;
    if(D.TILES[t].cost) sfx(S.loot > before ? 'gotCommon' : 'tap');
    if(S.deep >= S.gate){ draw(msg); camp(); return; }
    finish(msg);
  }

  function finish(msg, manual){
    if(!S.over && S.energy < 6 && stuck()){
      if(S.team.indexOf(3) >= 0 && !S.used){
        S.energy = 10; S.used = true; msg = '🐱 기적의 주인공! 에너지 +10';
      } else if(S.lives){
        S.lives--; S.energy = 10; msg = '🥪 비상식량! 에너지 +10';
      } else {
        S.over = true;
      }
    }
    if(S.over){
      /* 행동력이 다 떨어져 끝났고, 이번 판 부활을 아직 안 썼으면 광고 부활을 먼저 제안한다.
         ('정산하고 귀환'처럼 직접 끝낸 판에는 제안하지 않는다) */
      if(!manual && !S.revived && reviveReady()){
        S.over = true; S.settling = false; S.rescue = true;
        U.party = S.active.slice();
        paintPanel();
        openPanel();
        return;
      }
      S.rescue = false;
      settleAndOpen();
    } else {
      draw(msg);
    }
  }

  /* 정산하고 탐험대 편성 창을 연다 */
  function settleAndOpen(){
    S.over = false; S.settling = true; checkpoint();
    if(settled()){
      S.over = true; S.settling = false;
      sfx(S.relic ? 'gotSecret' : 'gotRare');
    }
    U.party = S.active.slice();
    paintPanel();
    openPanel();
  }

  /* ---------------- 📺 광고 부활 (보상형 광고) ----------------
     · 한 판에 1번만, 하루 5번까지 (js/ads.js 의 revive 기록)
     · 웹 브라우저·광고 ID 미설정 빌드에서는 제안하지 않는다 */
  function reviveReady(){
    var ads = window.ClawAds;
    if(!ads) return false;
    if(S.revived) return false;
    try{ return ads.can('revive'); }catch(e){ return false; }
  }
  function reviveRun(){
    S.revived = true;
    S.rescue = false;
    S.over = false; S.settling = false;
    S.energy = Math.min(S.cap, Math.max(0, S.energy) + 20);
    checkpoint();
    closeDlg($('mnPanel'));
    sfx('gotRare');
    draw('📺 광고 보고 부활했어요 · ⚡ +20');
  }
  function reviveByAd(){
    var ads = window.ClawAds;
    if(!S.rescue || !reviveReady()) return;
    var btn = $('mnRevive');
    if(btn && btn.disabled) return;
    if(btn){ btn.disabled = true; btn.textContent = '광고를 불러오는 중…'; }
    ads.show('revive').then(function(r){
      if(!r.ok){
        toast(r.reason === 'daily-limit' ? '오늘 부활은 다 썼어요 · 내일 00:00 KST'
          : r.reason === 'not-earned' ? '광고를 끝까지 봐야 부활할 수 있어요'
          : '광고를 불러오지 못했어요 · 잠시 뒤 다시 시도해 주세요');
        paintPanel();
        return;
      }
      reviveRun();
    }).catch(function(){
      toast('광고를 불러오지 못했어요 · 잠시 뒤 다시 시도해 주세요');
      paintPanel();
    });
  }

  /* ---------------- 저장 · 정산 ---------------- */
  function checkpoint(){
    if(!S.currentRun || S.over || S.settling) return;
    try{
      localStorage.setItem(runKey(), JSON.stringify({
        currentRun:S.currentRun, active:S.active, team:S.team, bonus:S.bonus, practice:S.practice,
        seed:S.seed, x:S.x, y:S.y, energy:S.energy, cap:S.cap, deep:S.deep, loot:S.loot,
        steps:S.steps, grid:Array.from(S.grid), trail:S.trail, rare:S.rare, relic:S.relic,
        shield:S.shield, discount:Array.from(S.discount), perks:S.perks, gate:S.gate,
        limit:S.limit, lives:S.lives, used:S.used, historyList:S.historyList,
        waiting:S.waiting, settling:S.settling, revived:S.revived
      }));
    }catch(e){}
  }
  function restore(){
    var data;
    try{ data = JSON.parse(localStorage.getItem(runKey())); }catch(e){ return false; }
    if(!data || !data.currentRun || bag().lastRun === data.currentRun) return false;
    if(!Array.isArray(data.active) || data.active.length !== 3) return false;
    if(!Array.isArray(data.grid) || !Array.isArray(data.discount) || !Number.isSafeInteger(data.seed)) return false;
    if(![data.loot, data.rare, data.relic, data.deep].every(function(n){ return Number.isSafeInteger(n) && n >= 0; })) return false;
    var rows = new Map(data.grid);
    if(!rows.has(data.y)) return false;
    var bad = false;
    rows.forEach(function(a){ if(!Array.isArray(a) || a.length !== 7 || a.some(function(t){ return !D.TILES[t]; })) bad = true; });
    if(bad) return false;
    S.currentRun = data.currentRun; S.active = data.active; S.team = data.team; S.bonus = data.bonus || [];
    S.practice = !!data.practice; S.seed = data.seed; S.x = data.x; S.y = data.y;
    S.energy = data.energy; S.cap = data.cap || 40; S.deep = data.deep; S.loot = data.loot;
    S.steps = data.steps || 0; S.grid = rows; S.trail = data.trail || {};
    S.rare = data.rare; S.relic = data.relic; S.shield = data.shield || 0;
    S.discount = new Set(data.discount); S.perks = data.perks || new Array(9).fill(0);
    S.gate = data.gate || 25; S.limit = data.limit || 12; S.lives = data.lives || 0;
    S.used = !!data.used; S.historyList = data.historyList || [];
    S.waiting = !!data.waiting; S.settling = false; S.armed = false; S.over = false;
    S.revived = !!data.revived; S.rescue = false;
    U.party = S.active.slice();
    return true;
  }
  function milestoneDue(){ return !S.practice && S.deep >= 25 && !bag().first25; }
  function settled(){
    if(bag().lastRun === S.currentRun) return true;
    var b = Link().read();
    var baseline = b.stock.slice();
    if(!S.practice){
      S.milestonePaid = milestoneDue();
      if(S.milestonePaid) b.first25 = true;
      b.best = Math.max(S.record, b.best || 0);
      b.stock[3] += S.loot;
      b.stock[4] += S.rare + (S.milestonePaid ? 1 : 0);
      b.relic = (b.relic || 0) + S.relic;
    }
    b.lastRun = S.currentRun;
    var ok = Link().write(b, baseline);
    refreshBag();
    if(!ok){ S.settling = true; return false; }
    try{ localStorage.removeItem(runKey()); }catch(e){}
    return true;
  }

  /* ---------------- 시작 · 쉼터 ---------------- */
  function begin(fresh){
    if(S.settling) return;
    S.currentRun = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    S.waiting = false; S.milestonePaid = false;
    if(fresh) S.seed = 1 + Math.floor(Math.random() * 2147483646);
    S.active = U.party.slice();
    S.practice = !fresh;
    S.bonus = sum(S.active);
    S.bonus[7] = {};
    S.active.forEach(function(id){
      var a = equipped(id);
      if(a && a.t === 7) S.bonus[7][talentOf(id)] = D.ACC[7].scales[a.lv];
    });
    S.team = S.active.map(talentOf);
    S.grid = new Map(); S.x = 3; S.y = 0; S.deep = 0; S.loot = 0; S.steps = 0;
    S.energy = S.cap = 40 + (S.bonus[6] || 0);
    S.used = false; S.armed = false; S.over = false; S.settling = false;
    S.rescue = false; S.revived = false;
    S.trail = {}; S.limit = 12;
    S.charge = []; for(var k = 0; k < 12; k++) S.charge.push(need(k));
    S.rare = 0; S.relic = 0; S.shield = 0; S.lives = 0;
    S.discount = new Set(); S.gate = 25; S.perks = new Array(9).fill(0); S.historyList = [];
    closeDlg($('mnPanel'));
    sfx('ticket');
    draw('← ↓ → 노란 칸으로 이동해. 위로는 못 돌아가!');
  }

  function camp(resuming){
    var dlg = $('mnRest');
    var stops = resuming ? S.gate - 25 : S.gate;
    if(!resuming) S.gate += 25;
    S.waiting = true;
    checkpoint();
    $('mnCamp').textContent = '🏕️ ' + stops + ' m 쉼터' +
      (stops === 25 && milestoneDue() ? ' · 귀환 시 🌈 +1' : '');
    var ids = D.BOOSTS.map(function(_, k){ return k; })
      .filter(function(k){ return S.perks[k] < [3, Infinity, 3, 1, Infinity, 3, 1, 1, Infinity][k]; });
    ids.sort(function(a, b){ return roll(a, stops, 17) - roll(b, stops, 17); });
    $('mnCards').innerHTML = ids.slice(0, 3).map(function(k){
      return '<button type="button" class="mn-boost" data-boost="' + k + '">' +
        '<img src="' + D.BOOSTS[k].icon + '" alt="" draggable="false" decoding="async">' +
        '<span><b>' + esc(D.BOOSTS[k].name) + '</b><small>' + esc(D.BOOSTS[k].desc) + '</small></span></button>';
    }).join('');
    if(!dlg.open) dlg.showModal();
  }
  function chooseBoost(k){
    if(!S.waiting) return;
    S.waiting = false;
    S.perks[k]++;
    S.historyList.push(k);
    if(k === 1){ S.cap += 10; S.energy += 10; }
    if(k === 4) S.energy = Math.min(S.cap, S.energy + 15);
    if(k === 5){ S.limit -= 2; S.charge = S.charge.map(function(n, kk){ return Math.min(need(kk), n); }); }
    if(k === 8) S.lives++;
    closeDlg($('mnRest'));
    sfx('drop');
    finish(D.BOOSTS[k].name + ' 적용!');
  }

  /* ---------------- 편성 대화상자 ---------------- */
  function closeDlg(dlg){ if(dlg && dlg.open) dlg.close(); }

  function paintPanel(){
    var slots = [0, 1, 2].map(function(i){
      var id = U.party[i];
      if(!id){
        return '<div class="mn-slot"><span>＋</span><span>인형을 골라 주세요</span></div>';
      }
      var k = talentOf(id);
      return '<div class="mn-slot filled">' +
        '<button type="button" class="mn-slot-x" data-remove="' + i + '" aria-label="' + esc(dollName(id)) + ' 빼기">×</button>' +
        '<img src="assets/dolls/' + esc(id) + '.png" alt="" draggable="false">' +
        '<b>' + esc(dollName(id)) + '</b>' +
        '<span class="mn-talent-mini"><img src="' + talentIcon(k) + '" alt="">' + esc(D.TALENTS[k].name) + '</span>' +
        '</div>';
    }).join('');
    $('mnSlots').innerHTML = slots;

    var chips = [{ id:'all', name:'전체', icon:'' }].concat(D.TALENTS.map(function(t, k){
      return { id:String(k), name:t.name, icon:t.icon };
    })).map(function(c){
      return '<button type="button" class="mn-chipbtn' + (U.filter === c.id ? ' on' : '') + '" data-chip="' + c.id + '">' +
        (c.icon ? '<img src="' + c.icon + '" alt="">' : '') + esc(c.name) + '</button>';
    }).join('');
    $('mnChips').innerHTML = chips;

    var q = U.search.trim();
    var list = available().filter(function(d){
      if(U.filter !== 'all' && String(d.talent) !== U.filter) return false;
      if(q && (d.name + ' ' + D.TALENTS[d.talent].name).indexOf(q) < 0) return false;
      return true;
    });
    /* 고른 인형을 맨 위로 */
    list.sort(function(a, b){
      return (U.party.indexOf(b.id) >= 0 ? 1 : 0) - (U.party.indexOf(a.id) >= 0 ? 1 : 0);
    });
    $('mnPick').innerHTML = list.length ? list.slice(0, 200).map(function(d){
      var k = d.talent, on = U.party.indexOf(d.id) >= 0;
      var acc = equipped(d.id);
      return '<button type="button" class="mn-card' + (on ? ' on' : '') + '" data-pick="' + esc(d.id) + '">' +
        '<img class="mn-card-face" src="assets/dolls/' + esc(d.id) + '.png" alt="" draggable="false" decoding="async">' +
        '<span class="mn-card-txt"><b>' + esc(d.name) + '</b>' +
        '<small><img src="' + talentIcon(k) + '" alt="">' + esc(D.TALENTS[k].name) + '</small>' +
        '<small>' + '★'.repeat(Math.min(4, d.stars || 0)) +
          (d.owned ? '' : ' · 체험') + (acc ? ' · 💍' : '') + '</small></span></button>';
    }).join('') : '<p class="mn-empty">조건에 맞는 인형이 없어요</p>';

    $('mnStart').disabled = U.party.length !== 3;
    $('mnSame').disabled = U.party.length !== 3 || !S.seed;
    /* 부활을 제안하는 창에서는 같은 지형 시작을 숨긴다 — 아직 정산하지 않은 원석을 잃지 않게 */
    $('mnSame').hidden = !S.seed || S.settling || !!(S.rescue && !S.settling);
    $('mnInfo').textContent = U.party.length
      ? U.party.map(function(id){ return dollName(id); }).join(' · ') + ' (' + U.party.length + '/3) · 같은 재능은 교체'
      : '재능 3종을 골고루 넣으면 탐험에 유리해요';

    var result = [];
    if(S.seed) result.push(S.deep + ' m · 🌈 ' + S.rare + ' · 🏺 ' + S.relic +
      ' · 보석 ' + S.loot + '개 · 이동 ' + S.steps + '회 · 최고 ' + S.record + ' m');
    if(S.over && S.milestonePaid) result.push('첫 25m 보너스 🌈 +1 지급');
    if(!S.over && milestoneDue()) result.push('귀환 시 첫 25m 보너스 🌈 +1');
    if(!S.seed && !bag().first25) result.push('첫 25m 도달 후 정산하면 무지개 원석 1개를 더 받아요!');
    if(S.settling) result.push('정산을 저장하지 못했어요. 다시 시도하거나 광산을 다시 열어 주세요.');
    if(S.seed && S.practice) result.push('연습 지형 (보상 없음)');
    if(S.rescue) result.push('광고를 보면 이 자리에서 이어서 캘 수 있어요');
    $('mnResult').textContent = result.join(' · ');
    /* 행동력 소진 — 광고 부활을 제안하는 창 */
    var rescue = !!(S.rescue && !S.settling);
    $('mnPanelTitle').textContent = rescue ? '⚡ 행동력 소진'
      : (S.over && S.seed) ? '탐험 완료' : '탐험대 편성';
    $('mnStart').textContent = S.seed ? (S.over ? '새 지형' : '새로 시작') : '탐험 시작';

    $('mnSettle').hidden = S.over && !rescue;
    $('mnSettle').textContent = S.settling ? '정산 다시 시도' : '정산하고 귀환';
    $('mnResume').hidden = S.over || S.settling;
    $('mnStart').hidden = S.settling || rescue;
    $('mnForge').hidden = S.settling;
    var rv = $('mnRevive');
    if(rv){
      var ads = window.ClawAds;
      var left = ads ? ads.remaining('revive') : 0;
      var cap = ads ? ads.limit('revive') : 5;
      rv.hidden = !rescue;
      rv.disabled = !(ads && ads.can('revive'));
      rv.textContent = '📺 광고 보고 부활 · ⚡ +20 (오늘 ' + left + '/' + cap + ')';
      rv.title = '한 판에 1번, 하루 ' + cap + '번까지 부활할 수 있어요';
    }
  }

  function openPanel(){
    paintPanel();
    var dlg = $('mnPanel');
    if(!dlg.open) dlg.showModal();
  }

  /* ---------------- 상태 저장/반영 ---------------- */
  function commitGear(fn){
    var r = fn();
    if(r && r.error){ toast(r.error); return false; }
    refreshBag();
    paintPanel();
    draw($('mnNote').textContent);
    return true;
  }

  /* ---------------- 이벤트 ---------------- */
  function bind(){
    var screen = $('screen-mine');
    if(!screen || screen.dataset.bound) return;
    screen.dataset.bound = '1';

    screen.addEventListener('click', function(e){
      var cell = e.target.closest('.mn-cell');
      if(cell && !cell.disabled){
        move(Number(cell.getAttribute('data-i')), Number(cell.getAttribute('data-j')));
        return;
      }
      var mem = e.target.closest('.mn-member');
      if(mem && !mem.disabled){
        var k = Number(mem.getAttribute('data-k'));
        var selected = k === 0 ? S.armed === true : S.armed === k;
        if(k === 7){
          S.shield += 3; S.charge[k] = 0; S.armed = false;
          return draw('🛡️ 무료 채굴 ' + S.shield + '회');
        }
        if(k === 10){
          var count = 0;
          for(var j = S.y; j <= S.y + 2; j++){
            for(var i = Math.max(0, S.x - 2); i <= Math.min(6, S.x + 2); i++){
              if(row(j)[i] <= 1){
                var r2 = row(j).slice(); r2[i] = 3; S.grid.set(j, r2);
                S.discount.add(j * 7 + i); count++;
              }
            }
          }
          S.armed = false;
          if(count) S.charge[k] = 0;
          return finish(count ? '💎 ' + count + '칸 변환' : '주변에 흙이나 돌이 없어');
        }
        if(k === 1){
          S.armed = false; S.energy = Math.min(S.cap, S.energy + 8); S.charge[1] = 0;
          sfc();
          return draw('🐰 에너지 회복!');
        }
        S.armed = selected ? false : (k === 0 ? true : k);
        draw(!S.armed ? '선택 취소'
          : k === 8 ? '아래 노란 칸에서 열을 골라 줘'
            : k === 5 ? '⏪ 돌아갈 층 선택 · 무료 복귀'
              : k === 4 ? '노란 칸으로 이동 · 도착 칸 비용만 소모'
                : '폭파할 노란 칸을 선택해!');
        return;
      }
      var chip = e.target.closest('[data-chip]');
      if(chip){ U.filter = chip.getAttribute('data-chip'); paintPanel(); return; }
      var card = e.target.closest('[data-pick]');
      if(card){
        var id = card.getAttribute('data-pick');
        pickDoll(id);
        return;
      }
      var rm = e.target.closest('[data-remove]');
      if(rm){ U.party.splice(Number(rm.getAttribute('data-remove')), 1); paintPanel(); return; }
      var boost = e.target.closest('[data-boost]');
      if(boost){ chooseBoost(Number(boost.getAttribute('data-boost'))); return; }
    });
    function sfc(){ sfx('gotCommon'); }

    $('mnSearch').addEventListener('input', function(){ U.search = this.value; paintPanel(); });
    $('mnPartyBtn').onclick = function(){ if(!U.party.length) U.party = autoParty(); openPanel(); };
    $('mnStart').onclick = function(){
      if(U.party.length !== 3) return;
      if(S.rescue && !S.settling) return;   /* 부활 제안 중에는 새 지형을 시작하지 않는다 */
      if(!S.over && !window.confirm('지금 탐험을 보상 없이 끝내고 새로 시작할까요?')) return;
      begin(true);
    };
    $('mnSame').onclick = function(){
      if(U.party.length !== 3) return;
      if(S.rescue && !S.settling) return;   /* 부활 제안 중에는 새 지형을 시작하지 않는다 */
      if(!S.over && !window.confirm('지금 탐험을 보상 없이 끝내고 같은 지형으로 다시 시작할까요?')) return;
      begin(false);
    };
    $('mnResume').onclick = function(){ closeDlg($('mnPanel')); };
    $('mnSettle').onclick = function(){
      if((S.over && !S.rescue) || S.settling) return;
      if(!window.confirm('지금까지 캔 원석을 정산하고 귀환할까요?')) return;
      closeDlg($('mnPanel'));
      S.rescue = false;
      S.over = true;
      finish('탐험 완료', true);
    };
    if($('mnRevive')) $('mnRevive').onclick = reviveByAd;
    $('mnExit').onclick = function(){ closeDlg($('mnPanel')); game().showScreen('myroom'); };
    $('mnForge').onclick = function(){
      closeDlg($('mnPanel'));
      if(window.WorkshopMine && window.WorkshopMine.open) window.WorkshopMine.open();
      else game().showScreen('workshop');
    };
    $('mnHelp').onclick = function(){
      $('mnBook').innerHTML = guideHTML();
      $('mnGuide').showModal();
    };
    $('mnGuideClose').onclick = function(){ closeDlg($('mnGuide')); };
    $('mnRest').addEventListener('cancel', function(e){ e.preventDefault(); });
    $('mnPanel').addEventListener('cancel', function(e){ if(S.over || S.settling) e.preventDefault(); });

    var fitTimer = null;
    window.addEventListener('resize', function(){
      clearTimeout(fitTimer);
      fitTimer = setTimeout(function(){ if($('screen-mine').classList.contains('active')) fitBoard(); }, 120);
    });
    document.addEventListener('claw:screen', function(e){
      if(e.detail.name === 'mine'){ open(); return; }
      /* 다른 화면으로 나가면 광산 대화상자를 모두 닫는다(모달이 남아 화면을 가리지 않게) */
      closeDlg($('mnPanel')); closeDlg($('mnRest')); closeDlg($('mnGuide'));
    });
    document.addEventListener('mine:change', function(){ refreshBag(); });
  }

  function pickDoll(id){
    var at = U.party.indexOf(id);
    if(at >= 0){ U.party.splice(at, 1); sfx('tap'); return paintPanel(); }
    var k = talentOf(id);
    var same = U.party.findIndex(function(x){ return talentOf(x) === k; });
    if(same >= 0) U.party[same] = id;
    else {
      if(U.party.length >= 3) U.party.shift();
      U.party.push(id);
    }
    sfx('tap');
    paintPanel();
  }

  function guideHTML(){
    var tiles = D.TILES.map(function(t, k){
      if(k === 6) return '';
      return '<li><img src="' + t.art + '" alt="">' + esc(t.name) + '<em>' +
        (t.cost ? '⚡' + t.cost : '무료') + (D.TILE_FX[k] ? ' · ' + esc(D.TILE_FX[k]) : '') + '</em></li>';
    }).join('');
    var boosts = S.historyList.length
      ? '<h3>이번 탐험 강화</h3><ul>' + S.historyList.map(function(k){
        return '<li><img src="' + D.BOOSTS[k].icon + '" alt="">' + esc(D.BOOSTS[k].name) + '<em>' + esc(D.BOOSTS[k].desc) + '</em></li>';
      }).join('') + '</ul>'
      : '';
    return '<h3>이번 탐험</h3><p>150m부터 100m마다 유료 채굴 비용이 +1 (최대 +4) 늘어요. ' +
      '4m부터 일반 원석 후보의 12%가 무지개 원석으로 바뀌고, ' +
      (S.team.indexOf(11) >= 0 ? '별을 읽는 자와 함께라서 23%!' : '「별을 읽는 자」와 함께라면 23%!') + '</p>' +
      '<p>🌈 ' + S.rare + '　🏺 ' + S.relic + '　🛡️ ' + S.shield + '　🥪 ' + S.lives + '</p>' +
      boosts +
      '<h3>블록</h3><ul>' + tiles + '</ul>' +
      '<p>칸 아래 숫자는 그 칸을 캘 때 드는 에너지예요. 노란 테두리는 지금 갈 수 있는 칸!</p>';
  }

  /* ---------------- 화면 열기 ---------------- */
  function open(){
    bind();
    refreshBag();
    var b = bag();
    S.record = b.best || 0;
    if(!U.ready){
      U.ready = true;
      var restored = restore();
      if(restored){
        if(S.waiting) camp(true);
        else draw('저장한 탐험을 이어가요');
        return;
      }
    }
    if(S.currentRun && !S.over){
      draw($('mnNote').textContent);
      return;
    }
    if(!U.party.length) U.party = autoParty();
    S.over = true;
    paintChrome();
    paintBoard();
    paintTeam();
    fitBoard();
    $('mnNote').textContent = '탐험대를 정하고 광산에 들어가 보자!';
    openPanel();
  }

  /* 모듈을 읽자마자 화면 전환을 지켜본다 — 첫 진입 이벤트를 놓치지 않게 */
  function init(){
    bind();
    var screen = $('screen-mine');
    if(screen && screen.classList.contains('active')) open();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.MineScreen = {
    open: open,
    state: S,
    ui: U,
    begin: begin,
    draw: draw
  };
})();
