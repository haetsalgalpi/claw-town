/* =========================================================
   sandwich.js — 🥪 마을 식당 알바 '샌드위치 만들기'
   · 주문서의 순서대로 재료를 쌓아 60초 안에 5접시를 완성한다.
   · 경제 규칙은 감자 깎기 알바와 같다 — 한 접시 완성할 때마다 알바비가
     바로 들어오고(코인), 그때마다 이 기기·클라우드에 저장한다.
     그래서 새로고침으로 같은 판을 두 번 받을 수 없다(진행 중인 판만 사라진다).
   · 설정은 아래 CFG 하나로 모은다(보상 단가·제한 시간·일일 횟수).
   ========================================================= */
(function(){
  'use strict';

  var SRC = 'assets/minigame/sandwich/';

  /* ---------- 설정 객체 ---------- */
  var CFG = {
    id: 'sandwich_making',
    name: '샌드위치 만들기',
    timeLimit: 60,        /* 제한 시간(초) */
    orderGoal: 5,         /* 목표 접시 수 */
    /* 접시 순서별 알바비(코인) — 뒤로 갈수록 주문이 길어지므로 보상도 커진다.
       1~5접시 합계 23코인은 그대로 두고, 5접시를 모두 완주하면 남은 시간에 따라
       아래 timeBonusBands 의 완주 보너스를 더 받는다(총 40~60코인). */
    orderRewards: [2, 3, 5, 5, 8],
    /* 5접시 완주 보너스 — 남은 시간(초) 구간별. 접시 보상 23코인에 더해진다.
       left<=10 → +17(총 40) · <=20 → +22(총 45) · <=30 → +27(총 50)
       · <=40 → +32(총 55) · <=50 → +37(총 60). 51초 이상 남겨도 +37 이다. */
    timeBonusBands: [
      { maxLeft: 10, bonus: 17 },
      { maxLeft: 20, bonus: 22 },
      { maxLeft: 30, bonus: 27 },
      { maxLeft: 40, bonus: 32 },
      { maxLeft: 50, bonus: 37 }
    ],
    timeBonusMax: 37,     /* 가장 높은 완주 보너스(50초 이상 남김 / 51초 이상) */
    dailyLimit: 0,        /* 하루 플레이 제한 — 0 = 제한 없음(감자 알바와 동일) */
    firstOrderMiddle: 1,  /* 1번째 주문의 속재료 수 (접시마다 1씩 늘어 최대 5) */
    middlePool: ['lettuce', 'tomato', 'cucumber', 'ham', 'cheese', 'egg']
  };

  /* ---------- 재료 ----------
     w     : 접시 위에서의 가로 크기(무대 너비 대비)
     thick : 위에 쌓이는 두께(무대 너비 대비) — 빵/채소/햄 두께 차이를 여기서 낸다
     dx/dy : 접시 중심에서의 미세 보정, rot: 손맛 나는 살짝 기울기 */
  var ING = {
    /* bread_bottom.thick 은 '아래쪽 식빵 위에 다음 재료가 앉는 높이'다.
       0.160 이면 첫 속재료가 식빵 흰 면 한가운데 위에 떠 보였고, 0.085 로 내리면
       식빵이 납작해져 샌드위치 전체가 꺼져 보였다. 그 사이라 첫 재료가 식빵 흰 면을
       적당히 덮고 갈색 테두리는 예쁘게 남는 0.110 으로 맞춘다. */
    bread_bottom: { name:'아래쪽 식빵', img:SRC+'bread_bottom.png', w:0.42, thick:0.110, dx:0,      dy:0,      rot:-1 },
    /* dy 는 '아래 재료의 윗면에 앉는 높이' 보정값이다.
       위쪽 식빵은 -0.020 만큼 눌러 앉혀 햄/치즈 위에 빈틈없이 포개지게 한다. */
    bread_top:    { name:'위쪽 식빵',   img:SRC+'bread_top.png',    w:0.40, thick:0.195, dx:0,      dy:-0.020, rot:1.5 },
    /* 속재료는 첫 재료만 내렸을 때 위쪽 재료들이 붕 뜨던 문제를 없애려고
       두께(쌓임 간격) 자체를 조밀하게 잡았다 — 층마다 제 높이의 60~70%만큼
       아래 재료와 겹쳐 '포개진' 샌드위치로 보이게 하는 값이다. */
    lettuce:      { name:'양상추',      img:SRC+'lettuce.png',      w:0.46, thick:0.120, dx:-0.004, dy:0,      rot:-2 },
    tomato:       { name:'토마토',      img:SRC+'tomato.png',       w:0.44, thick:0.115, dx:0.008,  dy:0,      rot:1.5 },
    cucumber:     { name:'오이',        img:SRC+'cucumber.png',     w:0.45, thick:0.100, dx:0.004,  dy:0,      rot:-1.5 },
    ham:          { name:'햄',          img:SRC+'ham.png',          w:0.46, thick:0.105, dx:-0.006, dy:0,      rot:2 },
    cheese:       { name:'치즈',        img:SRC+'cheese.png',       w:0.45, thick:0.095, dx:0.006,  dy:0,      rot:-1 },
    egg:          { name:'계란',        img:SRC+'egg.png',          w:0.44, thick:0.120, dx:0,      dy:0,      rot:0 }
  };
  var TRAY = ['bread_bottom','bread_top','lettuce','tomato','cucumber','ham','cheese','egg'];

  function $(id){ return document.getElementById(id); }
  function game(){ return window.ClawTown && window.ClawTown.game; }

  /* ---------- 진행 상태 ---------- */
  var G = {
    phase: 'idle',   /* idle · ready · playing · result */
    order: [],       /* 지금 주문 (재료 id 배열) */
    stack: [],       /* 접시에 올린 재료 id */
    done: 0,
    left: CFG.timeLimit,
    earned: 0,
    orderIndex: 0,
    timerId: null,
    seq: 0,          /* 늦게 도착한 애니메이션이 새 판을 덮지 않게 하는 번호 */
    busy: false,
    session: '',     /* 알바 성과 XP 서버 세션 토큰 (start_parttime_session) */
    sid: 0           /* 세션 토큰 늦은 응답 가드 */
  };

  /* ---------- 🎖️ 알바 성과 XP (서버 세션) ----------
     시작: start_parttime_session 토큰 발급 · 완료 정산: save_player 선저장 뒤 settle_parttime_xp.
     · 5접시 완주(perfect) = 완벽(ratio 1) → 서버가 4XP 지급
     · 미완주·중도 포기 = 완료 횟수(sandwichShifts) 증가가 없으므로 0XP
     실패해도 알바 본 흐름은 막지 않는다. */
  function startXpSession(){
    G.session = '';
    var sid = ++G.sid;
    if(!window.ClawLevelUI || !window.ClawLevelUI.startPartTime) return;
    window.ClawLevelUI.startPartTime('sandwich').then(function(tok){
      if(tok && G.sid === sid && G.phase === 'playing') G.session = tok;
    });
  }
  function settleXp(perfect, leaving){
    var tok = G.session || '';
    G.session = '';
    if(!tok || !window.ClawLevelUI || !window.ClawLevelUI.settlePartTime) return;
    var quit = !perfect;
    var ratio = perfect ? 1 : Math.max(0, Math.min(1, (Number(G.done) || 0) / CFG.orderGoal));
    function xpLine(v){
      var en = false; try { en = !!(window.I18n && window.I18n.getLang && window.I18n.getLang() === 'en'); } catch(e){}
      return (en ? '✨ Shift XP +' : '✨ 알바 경험치 +') + v + ' XP';
    }
    if(perfect) window.ClawLevelUI.submitJobScore?.(tok, 'sandwich', window.ClawLevelUI.jobScore('sandwich', timeLimit() - G.left, 0, CFG.timeLimit));
    window.ClawLevelUI.settlePartTime(tok, ratio, quit, G.earned).then(function(xp){
      if(!(xp > 0)) return;
      var brk = $('swResBreak');
      if(!leaving && G.phase === 'result' && brk) brk.innerHTML += '<br>' + xpLine(xp);
      else toast(xpLine(xp));
    });
  }

  /* ---------- 저장(코인 외 진행도) ---------- */
  function state(){ var g = game(); return g ? g.state : null; }
  function todayKey(){
    var d = new Date();
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mm + '-' + dd;
  }
  function playsToday(){
    var S = state();
    if(!S) return 0;
    if(S.sandwichDay !== todayKey()) return 0;
    return Math.max(0, Math.floor(Number(S.sandwichPlays) || 0));
  }
  function save(){
    var g = game();
    if(g && g.writeProfile) g.writeProfile();
  }

  /* ---------- 주문 만들기 ---------- */
  /* doneIndex(0부터)번째 접시의 알바비 */
  function rewardForOrder(doneIndex){
    var arr = CFG.orderRewards || [];
    if(!arr.length) return 0;
    var i = Math.max(0, Math.min(arr.length - 1, Math.floor(Number(doneIndex) || 0)));
    return arr[i];
  }

  /* 접시 보상 합계(완주 시 23코인) */
  function plateTotalReward(){
    var arr = CFG.orderRewards || [];
    var sum = 0;
    for(var i = 0; i < arr.length; i++) sum += Math.max(0, Math.floor(Number(arr[i]) || 0));
    return sum;
  }

  /* 5접시 완주 보너스 — 남은 시간(leftSec, 초)이 많을수록 커진다.
     left<=10 → 17, <=20 → 22, <=30 → 27, <=40 → 32, 41초 이상 → 37 */
  function timeBonusFor(leftSec){
    var left = Math.max(0, Math.floor(Number(leftSec) || 0));
    var bands = CFG.timeBonusBands || [];
    for(var i = 0; i < bands.length; i++){
      if(left <= bands[i].maxLeft) return Math.max(0, Math.floor(Number(bands[i].bonus) || 0));
    }
    return Math.max(0, Math.floor(Number(CFG.timeBonusMax) || 0));
  }

  function makeOrder(index){
    var n = Math.min(CFG.orderGoal, CFG.firstOrderMiddle + index);   /* 1~5 */
    var mid = [];
    for(var i = 0; i < n; i++){
      mid.push(CFG.middlePool[Math.floor(Math.random() * CFG.middlePool.length)]);
    }
    return ['bread_bottom'].concat(mid, ['bread_top']);
  }

  /* ---------- 그리기 : 상단 ---------- */
  function fmtTime(sec){
    sec = Math.max(0, Math.round(sec));
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }
  function renderHud(){
    var t = $('swTime');
    if(t){
      t.textContent = fmtTime(G.left);
      t.classList.toggle('urgent', G.phase === 'playing' && G.left <= 10);
    }
    var d = $('swDone');
    if(d) d.textContent = G.done + ' / ' + CFG.orderGoal;
  }

  /* ---------- 그리기 : 주문서 ---------- */
  function renderOrder(){
    var host = $('swOrder');
    if(!host) return;
    host.innerHTML = '';
    var n = Math.max(1, G.order.length);
    host.style.setProperty('--n', n);
    /* 재료 수에 맞춰 칩 크기를 줄인다 (7개까지 주문서 안에 들어오게) */
    var boxW = host.clientWidth || (host.parentNode ? host.parentNode.clientWidth * 0.84 : 300);
    var boxH = host.clientHeight || 60;
    var chip = Math.floor(Math.min(boxH, (boxW - (n - 1) * 3) / n));
    host.style.setProperty('--chip', Math.max(22, chip) + 'px');
    G.order.forEach(function(id, i){
      var conf = ING[id];
      var placed = i < G.stack.length;
      var now = i === G.stack.length && G.phase === 'playing';
      var node = document.createElement('div');
      node.className = 'sw-req' + (placed ? ' ok' : '') + (now ? ' now' : '');
      node.innerHTML =
        '<img src="' + conf.img + '" alt="' + conf.name + '" draggable="false">' +
        (placed ? '<i class="sw-req-check" aria-hidden="true">✓</i>' : '');
      host.appendChild(node);
    });
  }

  /* ---------- 그리기 : 접시 위 재료 ---------- */
  function metrics(){
    var stage = $('swStage');
    var w = stage ? stage.clientWidth : 360;
    var h = stage ? stage.clientHeight : 320;
    var u = Math.min(w, 420, h * 1.15);
    var plateW = Math.min(u * 0.70, w * 0.80, h * 0.92);
    var plateH = plateW * 391 / 560;
    var plateBottom = h * 0.05;
    var base = plateBottom + plateH * 0.46;
    /* 지금 주문이 위쪽 식빵 끝까지 무대 안에 들어오게 두께를 압축한다.
       (접시마다 재료 수가 달라지므로 주문 단위로 계산 — 재료가 적으면 두껍게 쌓인다) */
    var topH = ING.bread_top.w * u * (249 / 340);
    var ord = (G.order && G.order.length) ? G.order : ['bread_bottom', 'tomato', 'bread_top'];
    var belowTop = 0;
    for(var i = 0; i < ord.length - 1; i++) belowTop += (ING[ord[i]] || {}).thick || 0;
    var k = (h - base - topH - 8) / Math.max(1, belowTop * u);
    k = Math.max(0.3, Math.min(1, k));
    return { w:w, h:h, u:u, k:k, plateW:plateW, plateH:plateH, plateBottom:plateBottom, base:base };
  }
  function renderStack(){
    var host = $('swStack');
    var plate = $('swPlate');
    if(!host || !plate) return;
    var m = metrics();
    plate.style.width = m.plateW + 'px';
    plate.style.bottom = m.plateBottom + 'px';

    host.innerHTML = '';
    var off = 0;
    G.stack.forEach(function(id, i){
      var conf = ING[id];
      var img = document.createElement('img');
      img.src = conf.img;
      img.alt = conf.name;
      img.className = 'sw-layer' + (i === G.stack.length - 1 ? ' top' : '');
      img.draggable = false;
      img.style.width = (conf.w * m.u) + 'px';
      img.style.bottom = (m.base + (off + (conf.dy || 0)) * m.k * m.u) + 'px';
      img.style.marginLeft = ((conf.dx || 0) * m.u) + 'px';
      img.style.setProperty('--rot', (conf.rot || 0) + 'deg');
      img.style.zIndex = String(10 + i);
      host.appendChild(img);
      off += conf.thick;
    });
  }

  /* ---------- 그리기 : 재료 버튼 ---------- */
  function renderTray(){
    var host = $('swTray');
    if(!host || host.childElementCount) return;
    host.innerHTML = TRAY.map(function(id){
      var conf = ING[id];
      return '<button class="sw-ing" type="button" data-ing="' + id + '" aria-label="' + conf.name + ' 넣기">' +
          '<img src="' + conf.img + '" alt="" draggable="false">' +
          '<span>' + conf.name + '</span>' +
        '</button>';
    }).join('');
  }

  function renderNote(text){
    var n = $('swNote');
    if(n) n.textContent = text || '';
  }

  /* ---------- 연출 ---------- */
  function sparkle(){
    var box = $('swSpark');
    if(!box) return;
    box.innerHTML = '';
    for(var i = 0; i < 8; i++){
      var s = document.createElement('i');
      s.style.left = (18 + Math.random() * 64) + '%';
      s.style.bottom = (30 + Math.random() * 45) + '%';
      s.style.animationDelay = (Math.random() * 0.18) + 's';
      s.style.setProperty('--r', (Math.random() * 40 - 20) + 'deg');
      box.appendChild(s);
    }
    box.classList.remove('on');
    void box.offsetWidth;
    box.classList.add('on');
    setTimeout(function(){ if(box) box.classList.remove('on'); }, 900);
  }
  function showStamp(){
    var s = $('swStamp');
    if(!s) return;
    s.hidden = false;
    s.classList.remove('on');
    void s.offsetWidth;
    s.classList.add('on');
  }
  function hideStamp(){
    var s = $('swStamp');
    if(!s) return;
    s.classList.remove('on');
    s.hidden = true;
  }
  function shake(){
    var box = $('swCounter');
    if(!box) return;
    box.classList.remove('shake');
    void box.offsetWidth;
    box.classList.add('shake');
    setTimeout(function(){ if(box) box.classList.remove('shake'); }, 420);
  }
  function sfx(name){ var g = game(); if(g && g.sfx) g.sfx(name); }
  function toast(msg){ var g = game(); if(g && g.toast) g.toast(msg); }
  /* ✨ 가구 효과 — 이번 알바비 전체(접시 보상 + 완주 시간 보너스)에 01·02 를 적용한다.
     알바비는 접시마다 이미 들어갔으니 차액만 한 번 더 넣고, 화면에는 기본/추가를 나눠 적는다. */
  function settleFx(){
    var out = { extra:0, line:'', mark:'✨' };
    if(!(G.earned > 0)) return out;
    var c = window.FurnitureFX && window.FurnitureFX.current ? window.FurnitureFX.current() : null;
    if(!c || !c.any()) return out;
    var r = c.jobPay(G.earned);
    if(r.extra <= 0) return out;
    var g = game();
    if(g && g.earnCoins) g.earnCoins(r.extra); else save();
    out.extra = r.extra;
    out.mark = r.mark || '✨';
    out.line = (r.label || '✨ 가구 효과') + ' +' + r.extra + ' 코인' + (r.doubled ? ' · 2배 발동!' : '');
    return out;
  }
  /* 지난 판이 접시를 밀어낸(out) 채로 끝났을 수 있으니 접시·연출 상태를 되돌린다 */
  function resetCounter(){
    var box = $('swCounter');
    if(!box) return;
    box.classList.remove('out', 'in', 'fail', 'shake');
    if(box.style) box.style.transform = '';
  }

  /* ---------- 게임 진행 ---------- */
  /* 조리도구 제한 시간 스탯을 더한 시간(초) */
  function timeLimit(){ return CFG.timeLimit + (window.ClawTools?.jobTime() || 0); }
  function enter(){
    G.phase = 'ready';
    G.order = [];
    G.stack = [];
    G.done = 0;
    G.left = timeLimit();
    G.earned = 0;
    G.orderIndex = 0;
    G.busy = false;
    G.session = ''; G.sid += 1;
    clearTimer();
    resetCounter();
    renderTray();
    hideStamp();
    var res = $('swResult'); if(res) res.hidden = true;
    var ready = $('swReady'); if(ready) ready.hidden = false;
    var btn = ready ? ready.querySelector('[data-sw="start"]') : null;
    if(btn){
      var limit = CFG.dailyLimit > 0 ? CFG.dailyLimit : 0;
      var left = limit ? Math.max(0, limit - playsToday()) : -1;
      btn.disabled = limit > 0 && left <= 0;
      btn.textContent = (limit > 0 && left <= 0) ? '오늘은 여기까지!' : '알바 시작';
    }
    renderHud();
    G.order = makeOrder(0);
    renderOrder();
    G.stack = [];
    renderStack();
    renderNote('아래쪽 식빵부터 차례로 쌓아 주세요');
    document.querySelectorAll('.sw-ing').forEach(function(b){ b.disabled = true; });
    setBtn(false);
  }

  function start(){
    var limit = CFG.dailyLimit > 0 ? CFG.dailyLimit : 0;
    if(limit && playsToday() >= limit){
      toast('오늘 샌드위치 알바는 여기까지예요');
      return;
    }
    var S = state();
    if(S){
      if(S.sandwichDay !== todayKey()){ S.sandwichDay = todayKey(); S.sandwichPlays = 0; }
    }
    G.phase = 'playing';
    G.done = 0;
    G.earned = 0;
    G.left = timeLimit();
    G.orderIndex = 0;
    G.stack = [];
    G.order = makeOrder(0);
    G.busy = false;
    resetCounter();
    var ready = $('swReady'); if(ready) ready.hidden = true;
    renderTray();
    renderHud();
    renderOrder();
    renderStack();
    hideStamp();
    renderNote('주문서와 같은 순서로 쌓아 주세요');
    document.querySelectorAll('.sw-ing').forEach(function(b){ b.disabled = false; });
    setBtn(true);
    clearTimer();
    startXpSession();
    G.timerId = setInterval(function(){
      if(G.phase !== 'playing') return;
      G.left -= 1;
      renderHud();
      if(G.left <= 0){ finish(); }
    }, 1000);
    sfx('tap');
  }

  function setBtn(on){
    document.querySelectorAll('.sw-actions .sw-btn').forEach(function(b){ b.disabled = !on; });
  }

  function addIngredient(id){
    if(G.phase !== 'playing' || G.busy) return;
    if(!ING[id]) return;
    if(G.stack.length >= G.order.length) return;
    G.stack.push(id);
    renderStack();
    renderOrder();
    sfx(id === 'bread_bottom' || id === 'bread_top' ? 'drop' : 'tap');
    var next = G.order[G.stack.length];
    renderNote(next ? ('다음은 ' + ING[next].name) : '다 쌓았어요 · 제출하기!');
  }

  function undo(){
    if(G.phase !== 'playing' || G.busy || !G.stack.length) return;
    G.stack.pop();
    renderStack();
    renderOrder();
    sfx('clawMiss');
    var next = G.order[G.stack.length];
    renderNote(next ? ('다음은 ' + ING[next].name) : '다 쌓았어요 · 제출하기!');
  }

  function submit(){
    if(G.phase !== 'playing' || G.busy) return;
    if(!G.stack.length){ renderNote('재료를 먼저 쌓아 주세요'); return; }
    var ok = G.stack.length === G.order.length &&
      G.stack.every(function(id, i){ return id === G.order[i]; });
    if(!ok){
      G.busy = true;
      sfx('slip');
      shake();
      renderNote('주문과 달라요 · 접시를 비우고 다시 쌓아요');
      var box = $('swCounter');
      if(box) box.classList.add('fail');
      setTimeout(function(){
        G.stack = [];
        G.busy = false;
        renderStack();
        renderOrder();
        if(box) box.classList.remove('fail');
        var next = G.order[0];
        renderNote(next ? ('다시 · 첫 재료는 ' + ING[next].name) : '');
      }, 460);
      return;
    }
    /* 성공 — 접시 하나 완성 */
    var reward = rewardForOrder(G.done);
    G.busy = true;
    G.done += 1;
    G.earned += reward;
    sfx('win');
    showStamp();
    sparkle();
    renderHud();
    renderNote('주문 완성! +' + reward + ' 코인');
    var S = state();
    if(S) S.sandwichOrders = Math.max(0, Math.floor(Number(S.sandwichOrders) || 0)) + 1;
    var g = game();
    if(g && g.earnCoins) g.earnCoins(reward);
    else save();

    var seq = ++G.seq;
    setTimeout(function(){
      if(seq !== G.seq) return;
      hideStamp();
      var counter = $('swCounter');
      if(counter) counter.classList.add('out');
      setTimeout(function(){
        if(seq !== G.seq || G.phase !== 'playing') return;
        G.stack = [];
        G.orderIndex += 1;
        G.busy = false;
        if(G.done >= CFG.orderGoal){ finish(); return; }
        G.order = makeOrder(G.orderIndex);
        renderStack();
        renderOrder();
        if(counter){
          counter.classList.remove('out');
          counter.classList.add('in');
          setTimeout(function(){ if(counter) counter.classList.remove('in'); }, 320);
        }
        renderNote('새 주문 · ' + ING[G.order[0]].name + '부터');
      }, 300);
    }, 620);
  }

  function finish(){
    if(G.phase !== 'playing') return;
    G.phase = 'result';
    clearTimer();
    setBtn(false);
    document.querySelectorAll('.sw-ing').forEach(function(b){ b.disabled = true; });
    var perfect = G.done >= CFG.orderGoal;
    /* 완주 보너스 — 남은 시간이 많을수록 크다(접시 보상 23코인은 이미 들어가 있음) */
    var timeBonus = perfect ? timeBonusFor(G.left) : 0;
    if(timeBonus > 0){
      G.earned += timeBonus;
      var g = game();
      /* earnCoins 가 코인 반영 + saveProfile(기기·클라우드 저장)까지 한다 */
      if(g && g.earnCoins) g.earnCoins(timeBonus);
    }
    var S = state();
    if(S){
      if(S.sandwichDay !== todayKey()){ S.sandwichDay = todayKey(); S.sandwichPlays = 0; }
      S.sandwichPlays = Math.max(0, Math.floor(Number(S.sandwichPlays) || 0)) + 1;
      window.ResidentTour?.worked();
      if(perfect) S.sandwichShifts = Math.max(0, Math.floor(Number(S.sandwichShifts) || 0)) + 1;
    }
    save();
    var fxPay = settleFx();
    settleXp(perfect, false);
    window.ClawMastery?.job('sandwich', G.earned, perfect);
    sfx(perfect ? 'gotRare' : 'gotCommon');
    if($('swResDone')) $('swResDone').textContent = G.done + ' / ' + CFG.orderGoal;
    if($('swResTime')) $('swResTime').textContent = fmtTime(Math.max(0, G.left));
    if($('swResCoin')) $('swResCoin').textContent = '+' + (G.earned + fxPay.extra);
    var brk = $('swResBreak');
    if(brk){
      var plateTotal = plateTotalReward();
      var baseLine = perfect
        ? '접시 보상 +' + plateTotal + ' · 남은 시간 보너스 +' + timeBonus
        : '접시 보상 +' + G.earned + ' · 5접시를 모두 채우면 남은 시간 보너스 +'
            + timeBonusFor(0) + '~+' + timeBonusFor(50);
      brk.innerHTML = baseLine + (fxPay.line ? '<br>' + fxPay.line : '');
    }
    var res = $('swResult');
    if(res) res.hidden = false;
    var card = res ? res.querySelector('h3') : null;
    if(card) card.textContent = perfect ? '완벽한 알바!' : '알바 끝!';
    toast('샌드위치 알바비 +' + G.earned + ' 코인!' + (fxPay.extra > 0 ? ' · ' + (fxPay.mark || '✨') + ' 효과 +' + fxPay.extra : ''));
  }

  function clearTimer(){
    if(G.timerId){ clearInterval(G.timerId); G.timerId = null; }
  }

  function exit(){
    if(G.phase === 'playing'){
      clearTimer();
      G.phase = 'result';
      var S = state();
      if(S){
        if(S.sandwichDay !== todayKey()){ S.sandwichDay = todayKey(); S.sandwichPlays = 0; }
        S.sandwichPlays = Math.max(0, Math.floor(Number(S.sandwichPlays) || 0)) + 1;
      }
      save();
      settleXp(false, true);
      var fxPay = settleFx();
      toast('알바를 그만뒀어요 · 여기까지 ' + G.earned + ' 코인' + (fxPay.extra > 0 ? ' · ' + (fxPay.mark || '✨') + ' 효과 +' + fxPay.extra : ''));
    }
    clearTimer();
    G.phase = 'idle';
    G.busy = false;
    var g = game();
    if(g && g.showScreen) g.showScreen('work');
  }

  function leave(){
    if(G.phase === 'playing') settleXp(false, true);
    clearTimer();
    G.phase = 'idle';
    G.busy = false;
    G.seq++;
    hideStamp();
  }

  /* ---------- 이벤트 ---------- */
  function bind(){
    document.addEventListener('click', function(e){
      var ing = e.target.closest && e.target.closest('[data-ing]');
      if(ing && document.getElementById('screen-sandwich').classList.contains('active')){
        addIngredient(ing.getAttribute('data-ing'));
        return;
      }
      var t = e.target.closest && e.target.closest('[data-sw]');
      if(!t) return;
      var act = t.getAttribute('data-sw');
      if(act === 'start') start();
      else if(act === 'undo') undo();
      else if(act === 'submit') submit();
      else if(act === 'retry') enter();
      else if(act === 'exit') exit();
    });
    /* 키보드 — PC 에서도 같은 조작 */
    document.addEventListener('keydown', function(e){
      var active = document.getElementById('screen-sandwich');
      if(!active || !active.classList.contains('active')) return;
      if(e.key === 'Backspace' || e.key === 'z' || e.key === 'Z'){ e.preventDefault(); undo(); }
      else if(e.key === 'Enter'){ e.preventDefault(); if(G.phase === 'ready') start(); else submit(); }
    });
    window.addEventListener('resize', function(){
      var active = document.getElementById('screen-sandwich');
      if(active && active.classList.contains('active')){ renderStack(); renderOrder(); }
    });
    document.addEventListener('claw:screen', function(e){
      if(!e.detail) return;
      if(e.detail.name === 'sandwich') enter();
      else if(e.detail.previous === 'sandwich') leave();
    });
  }

  window.ClawSandwich = {
    cfg: CFG,
    items: ING,
    state: G,
    enter: enter,
    leave: leave,
    start: start,
    submit: submit,
    undo: undo,
    addIngredient: addIngredient,
    rewardForOrder: rewardForOrder,
    plateTotalReward: plateTotalReward,
    timeBonusFor: timeBonusFor,
    order: function(){ return G.order.slice(); }
  };

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }
})();
