/* =========================================================
   dish.js — 🍽️ 마을 식당 알바 '접시 정리'
   · 30초 · 목숨 3개(♥♥♥) 동안 접시가 한 장씩 나온다. (감자 알바 45초와 별개)
   · 단일 수채화 주방 씬(kitchen_scene.webp 756×1344) 위에
     타원 린넨 매트(50%, 49.5%)·투명 히트존 4곳이 씬 비율 그대로 겹친다.
   · 접시를 방향에 맞게 보내면 입구 안으로 '쏘옥' 들어가며 정답 —
        더러운 접시 → ← 설거지통   (싱크대 거품 물 표면 0.135, 0.515 — 물방울 퐁당)
        깨끗한 접시 → → 건조대     (나무 건조대 칸 0.86, 0.47 — 반짝 별)
        금 간 접시  → ↓ 쓰레기통   (열린 어두운 입구 0.50, 0.805 — 조용한 와장창)
        황금 접시   → ↑ VIP 찬장   (붉은 벨벳 쿠션 0.50, 0.228 — 금빛 반짝 · +5코인)
   · 접시 1장 = 1코인(황금 5코인), 콤보 5/10/20 연속 정답 = +1/+1/+3코인(실수 시 초기화).
     기본 접시 보상은 판당 150코인 상한, 콤보 보너스·남은 하트 보너스는 상한 밖 · 가구 효과(01·02) 배수 제외.
   · 황금 접시는 PRD(점진 확률 + 천장): 새 판 시작·황금 직후 첫 접시 1% → 일반 접시가
     한 장 나올 때마다 +1%p → 황금 이후 25번째 접시(goldenMiss 24)에 100% 확정.
     정상 상태 기대 확률 ≈ 8.26%(평균 12.1장에 1장), 30장 안에 0장은 불가능.
   · 경제·XP 규칙은 감자·샌드위치 알바와 같다 — 정답 때마다 코인이 바로 들어오고 저장하며,
     서버 XP 세션(start_parttime_session → settle_parttime_xp)을 재사용한다.
     완료 횟수는 기존 화이트리스트 키 shiftsCompleted 로 올려 DB 마이그레이션 없이 정산된다.
   · 조작: 스와이프(터치·마우스) · 화면의 4개 통 버튼 · 키보드 방향키/WASD
   ========================================================= */
(function(){
  'use strict';

  var ART = 'assets/minigame/dish/';

  /* ---------- 설정 ---------- */
  var CFG = {
    id: 'dish_swipe',
    name: '접시 정리',
    timeLimit: 30,          /* 제한 시간(초) — 접시 정리 30초 (감자 알바 45초와 별개) */
    lives: 3,               /* 목숨 ♥♥♥ */
    heartCoin: 5,           /* 끝까지 하면 남은 하트 하나당 +5코인 (최대 +15) */
    normalCoin: 1,          /* 일반 접시 정답 */
    goldenCoin: 5,          /* 황금 접시 정답 */
    goldenBase: 0.01,       /* 황금 PRD 기본 확률 — 새 판 시작·황금 직후 첫 접시 1% */
    goldenStep: 0.01,       /* 일반 접시가 연속으로 나올 때마다 +1%p */
    goldenPity: 25,         /* 천장 — 황금 이후 25번째 접시(goldenMiss 24)는 100% 확정 */
    baseCap: 150,           /* 판당 기본 접시 보상 상한(가구 효과 전) — 빠른 사람 81~98 · 이론 상한 ~270 */
    comboMilestones: { 5: 1, 10: 1, 20: 3 },  /* 연속 정답 5/10/20 → +1/+1/+3코인 */
    comboMax: 20,
    xpTarget: 20,           /* XP 진행률 기준 접시 수 — 목표 20장 */
    maxSameStreak: 3,       /* 같은 접시 3장 연속까지만 */
    dailyLimit: 0,          /* 하루 제한 없음 */
    swipe: { minDist: 30, edge: 24, lockMs: 150 },
    /* 0~10초 / 10~20초 / 20~30초 — 날아가는 속도만 살짝 빨라진다(자동 실패 없음) */
    flyBands: [
      { until: 10000, ms: 220 },
      { until: 20000, ms: 200 },
      { until: 30000, ms: 180 }
    ]
  };

  var DIR_OF = { clean: 'right', dirty: 'left', cracked: 'down', golden: 'up' };
  var BIN_OF = { right: 'rack', left: 'sink', down: 'trash', up: 'vip' };
  var PLATE = {
    clean: ART + 'plate_clean.png',
    dirty: ART + 'plate_dirty.png',
    cracked: ART + 'plate_cracked.png',
    golden: ART + 'plate_golden.png'
  };
  var TYPE_LABEL = { clean: '깨끗한 접시', dirty: '더러운 접시', cracked: '금 간 접시', golden: '황금 접시' };
  /* 씬 이미지(kitchen_scene.webp 756×1344) 위 입구 좌표 — 0~1 비율.
     CSS 히트존의 --mx/--my 와 같은 물체를 가리킨다. */
  var MOUTH = {
    up:    { x: 0.500, y: 0.228 },   /* VIP 붉은 벨벳 쿠션 가운데 */
    left:  { x: 0.135, y: 0.515 },   /* 싱크대 거품 물 표면 */
    right: { x: 0.860, y: 0.470 },   /* 나무 건조대 칸 안쪽 */
    down:  { x: 0.500, y: 0.805 }    /* 쓰레기통 뚜껑 열린 어두운 입구 */
  };
  var SCENE_AR = 756 / 1344;          /* kitchen_scene.webp 가로:세로 (9:16) */
  var SAFE_TOP = 0.185, SAFE_BOTTOM = 0.955;  /* 쿠션 위 ~ 쓰레기통 바닥 — 항상 보여야 하는 세로 범위 */

  function $(id){ return document.getElementById(id); }
  function game(){ return window.ClawTown && window.ClawTown.game; }
  function state(){ var g = game(); return g ? g.state : null; }
  function now(){ return Date.now(); }
  function todayKey(){
    var d = new Date();
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mm + '-' + dd;
  }
  function save(){
    var g = game();
    if(g && g.writeProfile) g.writeProfile();
  }
  function toast(msg){ var g = game(); if(g && g.toast) g.toast(msg); }
  function sfx(name, opt){ var g = game(); if(g && g.sfx) g.sfx(name, opt); }

  /* =========================================================
     순수 규칙 함수 — 테스트(scripts/test-dish-swipe.cjs)에서 그대로 검증
     ========================================================= */
  function coinFor(type){ return type === 'golden' ? CFG.goldenCoin : CFG.normalCoin; }
  function comboBonusFor(combo){
    var n = Math.floor(Number(combo) || 0);
    return Object.prototype.hasOwnProperty.call(CFG.comboMilestones, n) ? CFG.comboMilestones[n] : 0;
  }
  /* 남은 하트 보너스 — 제한 시간까지 했을 때만. 150 상한 밖이고 가구 효과로 늘지 않는다 */
  function heartBonusFor(reason, lives){
    return reason === 'time' ? Math.min(CFG.lives, Math.max(0, Math.floor(Number(lives) || 0))) * CFG.heartCoin : 0;
  }
  function capBase(raw){
    var v = Math.max(0, Math.floor(Number(raw) || 0));
    return Math.min(CFG.baseCap, v);
  }
  /* XP 비율 — 정확도(정답/(정답+실수)) 또는 목표 20장 대비 진행률 중 큰 값, 0~1 */
  function xpRatio(correct, miss){
    var c = Math.max(0, Math.floor(Number(correct) || 0));
    var m = Math.max(0, Math.floor(Number(miss) || 0));
    var acc = c / Math.max(1, c + m);
    var prog = Math.min(1, c / CFG.xpTarget);
    return Math.max(0, Math.min(1, Math.max(acc, prog)));
  }
  /* 스와이프 판정 — 30px 이상 + 가장 큰 축(45° 이내) 방향. 미만이면 null(제자리 복귀 · 실수 아님) */
  function swipeDirection(dx, dy){
    dx = Number(dx) || 0; dy = Number(dy) || 0;
    var ax = Math.abs(dx), ay = Math.abs(dy);
    if(Math.max(ax, ay) < CFG.swipe.minDist) return null;
    if(ax >= ay) return dx > 0 ? 'right' : 'left';
    return dy > 0 ? 'down' : 'up';
  }
  /* 화면 좌우 가장자리 24px 에서 시작한 터치는 OS 뒤로가기 제스처 보호를 위해 무효 */
  function isEdgeStart(clientX, viewportW){
    return clientX < CFG.swipe.edge || clientX > (Number(viewportW) || 0) - CFG.swipe.edge;
  }
  function isCorrect(type, dir){ return DIR_OF[type] === dir; }
  /* 황금 접시 확률(PRD) — missCount = 마지막 황금 이후 일반 접시가 연속으로 나온 수.
     0 → 1%, 1 → 2%, … 23 → 24%, 24(천장) → 100% */
  function goldenChanceFor(missCount){
    var m = Math.max(0, Math.floor(Number(missCount) || 0));
    if(m >= CFG.goldenPity - 1) return 1;
    return Math.min(1, CFG.goldenBase + CFG.goldenStep * m);
  }
  /* 접시 종류 뽑기 — 황금은 PRD(점진 확률 + 25장 천장), 나머지는 깨끗/더러움/금 간을 고르게,
     같은 접시 3장 연속이면 다른 것.
     state 를 넘기면 state.goldenMiss 를 갱신한다 — 황금 등장 시 0, 일반 접시 등장 시 +1. */
  function pickType(rng, recent, state){
    rng = rng || Math.random;
    var miss = state ? Math.max(0, Math.floor(Number(state.goldenMiss) || 0)) : 0;
    var chance = goldenChanceFor(miss);
    if(chance >= 1 || rng() < chance){
      if(state) state.goldenMiss = 0;
      return 'golden';
    }
    if(state) state.goldenMiss = miss + 1;
    var pool = ['clean', 'dirty', 'cracked'];
    recent = recent || [];
    var last = recent.slice(-CFG.maxSameStreak);
    if(last.length === CFG.maxSameStreak && last[0] === last[1] && last[1] === last[2]){
      pool = pool.filter(function(t){ return t !== last[2]; });
    }
    var i = Math.floor(rng() * pool.length);
    if(i < 0) i = 0;
    if(i >= pool.length) i = pool.length - 1;
    return pool[i];
  }
  function newRun(at){
    return {
      left: CFG.timeLimit, lives: CFG.lives,
      combo: 0, maxCombo: 0,
      correct: 0, golden: 0, miss: 0, goldenMiss: 0,
      rawBase: 0, base: 0, comboBonus: 0, earned: 0,
      comboHits: [], recent: [],
      startedAt: at || 0, endReason: '', total: 0, fxPay: null
    };
  }
  /* 정답 1장 반영 — 지급액(pay: 접시 보상 상한 적용분) · bonus: 콤보 보너스 */
  function applyCorrect(run, type){
    var before = run.base;
    run.rawBase += coinFor(type);
    run.base = capBase(run.rawBase);
    var pay = run.base - before;
    run.correct += 1;
    if(type === 'golden') run.golden += 1;
    run.combo += 1;
    if(run.combo > run.maxCombo) run.maxCombo = run.combo;
    var bonus = comboBonusFor(run.combo);
    if(bonus > 0){ run.comboBonus += bonus; run.comboHits.push(run.combo); }
    run.earned = run.base + run.comboBonus;
    return { pay: pay, bonus: bonus };
  }
  /* 실수 — 목숨 -1 · 콤보 초기화 */
  function applyWrong(run){
    run.miss += 1;
    run.combo = 0;
    run.lives = Math.max(0, run.lives - 1);
    return run.lives;
  }
  /* 0~30초 구간별 날아가는 시간(ms) */
  function flyDuration(elapsedMs){
    var e = Math.max(0, Number(elapsedMs) || 0);
    for(var i = 0; i < CFG.flyBands.length; i++){
      if(e < CFG.flyBands[i].until) return CFG.flyBands[i].ms;
    }
    return CFG.flyBands[CFG.flyBands.length - 1].ms;
  }
  /* 모션 줄이기 설정 — 있으면 궤적·튐을 차분하게 줄인다 */
  function reducedMotion(){
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch(e){ return false; }
  }

  /* =========================================================
     진행 상태
     ========================================================= */
  var G = newRun(0);
  G.phase = 'idle';      /* idle · ready · playing · result */
  G.current = null;      /* 지금 나와 있는 접시 종류 */
  G.busy = false;        /* 날아가는 중 · 실수 연출 중 입력 잠금 */
  G.seq = 0;             /* 늦게 끝나는 애니메이션이 새 접시를 덮지 않게 하는 번호 */
  G.timerId = null;
  G.deadline = 0;
  G.session = '';
  G.sid = 0;
  G.lockUntil = 0;
  G.pointerId = null;
  G.dragStart = null;
  G.fxDone = false;
  G._shownLives = CFG.lives;

  function resetRun(){
    var fresh = newRun(now());
    Object.keys(fresh).forEach(function(k){ G[k] = fresh[k]; });
    G.fxDone = false;
  }

  /* ---------- 🎖️ 알바 성과 XP (서버 세션 — 샌드위치·감자와 같은 RPC 재사용) ---------- */
  function startXpSession(){
    G.session = '';
    var sid = ++G.sid;
    if(!window.ClawLevelUI || !window.ClawLevelUI.startPartTime) return;
    window.ClawLevelUI.startPartTime('dish').then(function(tok){
      if(tok && G.sid === sid && G.phase === 'playing') G.session = tok;
    });
  }
  function xpLine(v){
    var en = false;
    try { en = !!(window.I18n && window.I18n.getLang && window.I18n.getLang() === 'en'); } catch(e){}
    return (en ? '✨ Shift XP +' : '✨ 알바 경험치 +') + v + ' XP';
  }
  function settleXp(quit, leaving, ratio){
    var tok = G.session || '';
    G.session = '';
    if(!tok || !window.ClawLevelUI || !window.ClawLevelUI.settlePartTime) return;
    if(!quit) window.ClawLevelUI.submitJobScore?.(tok, 'dish', window.ClawLevelUI.jobScore('dish', G.correct, G.limit, CFG.timeLimit));
    window.ClawLevelUI.settlePartTime(tok, Math.max(0, Math.min(1, Number(ratio) || 0)), !!quit, G.base).then(function(xp){
      if(!(xp > 0)) return;
      var brk = $('dsResBreak');
      if(!leaving && G.phase === 'result' && brk){
        brk.innerHTML += '<br><span class="ds-xp">' + xpLine(xp) + '</span>';
      } else {
        toast(xpLine(xp));
      }
    });
  }

  /* ---------- 진행도 저장 ---------- */
  function recordRun(completed){
    var S = state();
    if(!S) return;
    var today = todayKey();
    if(S.dishDay !== today){ S.dishDay = today; S.dishPlays = 0; }
    S.dishPlays = Math.max(0, Math.floor(Number(S.dishPlays) || 0)) + 1;
    var score = G.base + G.comboBonus;
    S.dishBest = Math.max(Math.max(0, Math.floor(Number(S.dishBest) || 0)), score);
    if(completed){
      S.dishShifts = Math.max(0, Math.floor(Number(S.dishShifts) || 0)) + 1;
      /* 서버 settle_parttime_xp 가 확인하는 완료 횟수(화이트리스트 키) — DB 변경 없이 XP 정산 */
      S.shiftsCompleted = Math.max(0, Math.floor(Number(S.shiftsCompleted) || 0)) + 1;
      if(window.ResidentTour && window.ResidentTour.worked) window.ResidentTour.worked();
    }
    save();
  }

  /* ---------- ✨ 가구 효과 (01 알바 보상 · 02 2배 확률) ----------
     기본 접시 보상(G.base)에만 적용하고 콤보 보너스는 배수하지 않는다. 한 판에 한 번만. */
  function settleFx(){
    if(G.fxDone) return G.fxPay || { extra: 0, line: '', mark: '✨' };
    G.fxDone = true;
    var out = { extra: 0, line: '', mark: '✨' };
    if(!(G.base > 0)){ G.fxPay = out; return out; }
    var c = window.FurnitureFX && window.FurnitureFX.current ? window.FurnitureFX.current() : null;
    if(!c || !c.any()){ G.fxPay = out; return out; }
    var r = c.jobPay(G.base);
    if(!r || !(r.extra > 0)){ G.fxPay = out; return out; }
    var g = game();
    if(g && g.earnCoins) g.earnCoins(r.extra); else save();
    out.extra = r.extra;
    out.mark = r.mark || '✨';
    out.line = (r.label || '✨ 가구 효과') + ' +' + r.extra + ' 코인' + (r.doubled ? ' · 2배 발동!' : '');
    G.fxPay = out;
    return out;
  }

  /* ---------- 씬 박스 맞춤 ----------
     가로는 절대 자르지 않는다(싱크대 왼끝 · 건조대 오른끝 100% 유지).
     세로가 모자라면 위쪽 빈 벽(햇살 드는 벽)부터 자르고, 아래쪽 바닥은 최소만 자른다.
     HUD(34px + 여백)는 씬 위쪽 빈 벽에 떠 있고, 쿠션 top 이 HUD 아래로 들어오게 한다. */
  function layoutScene(){
    var stage = $('dsStage');
    var scene = $('dsScene');
    if(!stage || !scene) return null;
    var W = stage.clientWidth, H = stage.clientHeight;
    if(!(W > 0) || !(H > 0)) return null;
    var hud = document.querySelector('.ds-hud');
    var hudH = hud ? hud.offsetHeight : 34;
    var topSafe = 8 + hudH + 4;               /* HUD 아래 안전선(px) */
    var maxH = (H - topSafe) / (SAFE_BOTTOM - SAFE_TOP);
    var w = W, h = w / SCENE_AR;
    if(h > maxH){ h = maxH; w = h * SCENE_AR; }   /* 세로에 맞춰 조금 축소(가로 비율 유지) */
    var top = (H - h) / 2;
    var minTop = topSafe - SAFE_TOP * h;      /* 쿠션 top 을 HUD 아래로 */
    var maxTop = H - SAFE_BOTTOM * h;         /* 쓰레기통 바닥을 무대 안으로 */
    if(minTop <= maxTop){
      if(top < minTop) top = minTop;
      if(top > maxTop) top = maxTop;
    } else if(top > maxTop) top = maxTop;
    var left = (W - w) / 2;
    scene.style.width = Math.round(w) + 'px';
    scene.style.height = Math.round(h) + 'px';
    scene.style.left = Math.round(left) + 'px';
    scene.style.top = Math.round(top) + 'px';
    scene.style.setProperty('--sw', Math.round(w) + 'px');
    scene.style.setProperty('--sh', Math.round(h) + 'px');
    scene.style.setProperty('--u', (w / 390).toFixed(3) + 'px');
    return { w: w, h: h, left: left, top: top, W: W, H: H };
  }

  /* =========================================================
     HUD · 준비/결과 화면
     ========================================================= */
  function fmtTime(sec){
    sec = Math.max(0, Math.round(sec));
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }
  function renderHud(){
    var t = $('dsTime');
    if(t){
      t.textContent = fmtTime(G.left);
      t.classList.toggle('urgent', G.phase === 'playing' && G.left <= 10);
    }
    var lives = $('dsLives');
    if(lives){
      lives.setAttribute('aria-label', '목숨 ' + Math.max(0, G.lives));
      var lost = G.lives < G._shownLives;
      var hearts = lives.querySelectorAll('.ds-heart');
      for(var i = 0; i < hearts.length; i++){
        var on = i < G.lives;
        hearts[i].classList.toggle('on', on);
        hearts[i].classList.toggle('off', !on);
        hearts[i].textContent = on ? '♥' : '♡';
        if(lost && i >= G.lives && i < G._shownLives){
          (function(h){ h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop'); setTimeout(function(){ if(h) h.classList.remove('pop'); }, 460); })(hearts[i]);
        }
      }
      G._shownLives = G.lives;
    }
    var combo = $('dsCombo');
    if(combo){
      var show = G.phase === 'playing' && G.combo >= 2;
      combo.hidden = !show;
      var cn = $('dsComboNum');
      if(cn) cn.textContent = String(G.combo);
    }
    var sc = $('dsScore');
    if(sc) sc.textContent = String(G.earned);
  }
  function popCombo(){
    var combo = $('dsCombo');
    if(!combo) return;
    combo.classList.remove('pop');
    void combo.offsetWidth;
    combo.classList.add('pop');
    setTimeout(function(){ if(combo) combo.classList.remove('pop'); }, 480);
  }
  function setBinsEnabled(on){
    var stage = $('dsStage');
    if(!stage) return;
    stage.querySelectorAll('.ds-bin').forEach(function(b){
      if(on) b.removeAttribute('disabled'); else b.setAttribute('disabled', '');
    });
  }
  function setNote(text){
    var n = $('dsNote');
    if(n) n.textContent = text || '';
  }
  function resetPlateVisual(){
    var plate = $('dsPlate');
    var wrap = $('dsPlateWrap');
    if(plate){
      try { plate.getAnimations().forEach(function(a){ a.cancel(); }); } catch(e){}
      plate.style.transition = '';
      plate.style.transform = '';
      plate.style.opacity = '';
      plate.style.filter = '';
    }
    if(wrap){
      wrap.classList.remove('wrong', 'pop', 'fly', 'goldspawn', 'sink');
      wrap.style.transform = '';
      wrap.style.transition = '';
      wrap.style.opacity = '';
    }
    clearAim();
    var stage = $('dsStage');
    if(stage) stage.querySelectorAll('.ds-bin').forEach(function(b){ b.classList.remove('hit', 'aim'); });
    var fx = $('dsFx');
    if(fx) fx.innerHTML = '';
    var combo = $('dsCombo');
    if(combo) combo.classList.remove('pop');
  }

  function enter(){
    layoutScene();
    G.phase = 'ready';
    resetRun();
    G.current = null;
    G.busy = false;
    G.seq += 1;
    G.pointerId = null;
    G.dragStart = null;
    G.lockUntil = 0;
    G.session = '';
    G.sid += 1;
    clearTimer();
    resetPlateVisual();
    if($('dsPlate')) $('dsPlate').src = PLATE.clean;
    setBinsEnabled(false);
    var ready = $('dsReady'); if(ready) ready.hidden = false;
    var res = $('dsResult'); if(res) res.hidden = true;
    renderHud();
    setNote('접시를 방향으로 밀어 보내세요');
  }

  function start(){
    if(G.phase === 'playing') return;
    resetRun();
    G.phase = 'playing';
    G.current = null;
    G.busy = false;
    G.seq += 1;
    G.pointerId = null;
    G.dragStart = null;
    G.lockUntil = 0;
    var ready = $('dsReady'); if(ready) ready.hidden = true;
    var res = $('dsResult'); if(res) res.hidden = true;
    resetPlateVisual();
    setBinsEnabled(true);
    renderHud();
    startXpSession();
    startTimer();
    spawnNext();
    setNote('접시를 방향으로 밀어 보내세요');
    sfx('tap');
  }

  function startTimer(){
    clearTimer();
    var limit = CFG.timeLimit + (window.ClawTools?.jobTime() || 0);   /* 조리도구 제한 시간 스탯 */
    G.deadline = now() + limit * 1000;
    G.left = limit;
    G.limit = limit;
    renderHud();
    G.timerId = setInterval(tick, 200);
  }
  function tick(){
    if(G.phase !== 'playing') return;
    var leftMs = G.deadline - now();
    var sec = Math.max(0, Math.ceil(leftMs / 1000));
    if(sec !== G.left){ G.left = sec; renderHud(); }
    if(leftMs <= 0) finish('time');
  }
  function clearTimer(){
    if(G.timerId){ clearInterval(G.timerId); G.timerId = null; }
  }

  /* =========================================================
     접시 등장 · 판정
     ========================================================= */
  /* 드래그 중인 접시를 손끝 쪽으로 부드럽게 따라오게 한다 */
  function setDragOffset(dx, dy, withRotate){
    var wrap = $('dsPlateWrap');
    if(!wrap) return;
    var tx = Math.max(-38, Math.min(38, dx * 0.34));
    var ty = Math.max(-38, Math.min(38, dy * 0.34));
    var rot = withRotate ? Math.max(-10, Math.min(10, dx * 0.08)) : 0;
    wrap.style.transition = 'none';
    wrap.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) rotate(' + rot.toFixed(1) + 'deg)';
  }
  /* 놓았을 때 — 40px 미만·애매한 방향이면 튕기듯 제자리로 (실수 아님) */
  function snapWrapHome(bouncy){
    var wrap = $('dsPlateWrap');
    if(!wrap) return;
    if(bouncy && reducedMotion()){
      wrap.style.transition = 'transform .14s ease-out';
    } else if(bouncy){
      wrap.style.transition = 'transform 260ms cubic-bezier(.22, 1.5, .36, 1)';
    } else {
      wrap.style.transition = 'none';
    }
    wrap.style.transform = '';
    if(bouncy) setTimeout(function(){ if(wrap && !G.dragStart) wrap.style.transition = ''; }, 290);
  }
  function clearAim(){
    var stage = $('dsStage');
    if(!stage) return;
    stage.querySelectorAll('.ds-bin.aim').forEach(function(b){ b.classList.remove('aim'); });
  }
  /* 가리키는 방향의 통을 살짝 키워 보여 준다 */
  function aimAt(dir){
    var stage = $('dsStage');
    if(!stage) return;
    stage.querySelectorAll('.ds-bin').forEach(function(b){
      b.classList.toggle('aim', !!dir && b.getAttribute('data-dir') === dir);
    });
  }
  function aimDirection(dx, dy){
    var ax = Math.abs(dx), ay = Math.abs(dy);
    if(Math.max(ax, ay) < 14) return null;
    if(ax >= ay) return dx > 0 ? 'right' : 'left';
    return dy > 0 ? 'down' : 'up';
  }

  function spawnNext(){
    if(G.phase !== 'playing') return;
    var type = pickType(Math.random, G.recent, G);
    G.recent.push(type);
    if(G.recent.length > 8) G.recent.shift();
    G.current = type;
    G.busy = false;
    G.dragStart = null;
    clearAim();
    var plate = $('dsPlate');
    var wrap = $('dsPlateWrap');
    if(!plate) return;
    try { plate.getAnimations().forEach(function(a){ a.cancel(); }); } catch(e){}
    plate.src = PLATE[type];
    plate.alt = TYPE_LABEL[type] || '';
    plate.setAttribute('data-type', type);
    plate.style.transition = '';
    plate.style.transform = '';
    plate.style.opacity = '';
    if(wrap){
      wrap.style.transition = 'none';
      wrap.style.transform = '';
      wrap.setAttribute('data-type', type);
      wrap.classList.remove('wrong', 'fly', 'pop', 'goldspawn', 'sink');
      void wrap.offsetWidth;
      wrap.classList.add('pop');
      if(type === 'golden'){
        wrap.classList.add('goldspawn');
        setTimeout(function(){ if(wrap) wrap.classList.remove('goldspawn'); }, 560);
      }
    }
  }

  function judge(dir){
    if(G.phase !== 'playing' || G.busy || !G.current) return false;
    var t = now();
    if(t < G.lockUntil) return false;
    G.lockUntil = t + CFG.swipe.lockMs;
    var type = G.current;
    var ok = isCorrect(type, dir);
    if(ok) correctFx(type, dir);
    else wrongFx(type);
    return ok;
  }

  function correctFx(type, dir){
    G.busy = true;
    snapWrapHome(false);
    clearAim();
    var r = applyCorrect(G, type);
    var award = r.pay + r.bonus;
    if(award > 0){
      var g = game();
      if(g && g.earnCoins) g.earnCoins(award); else save();
    }
    renderHud();
    if(r.bonus > 0) popCombo();
    sfxFor(dir);
    var dur = flyDuration(now() - G.startedAt);
    flyPlate(dir, dur, function(){ spawnNext(); });
    /* 물방울·조각·별·금빛은 접시가 입구에 닿는 순간 입구에서 터진다 */
    var seq = G.seq;
    var hitAt = Math.max(0, Math.round(dur * 0.82));
    setTimeout(function(){
      if(seq !== G.seq || G.phase !== 'playing') return;
      burst(dir);
      punchBin(dir);
      var gained = r.pay;
      floatText(dir, '+' + gained, type === 'golden' ? 'gold' : 'coin');
      if(r.bonus > 0){
        floatText(dir, '콤보 ' + G.combo + ' · +' + r.bonus, 'combo');
        setNote('콤보 ' + G.combo + '! 보너스 +' + r.bonus + ' 코인');
      } else {
        setNote(type === 'golden' ? '황금 접시! +' + gained + ' 코인' : '정답!');
      }
    }, hitAt);
  }

  function wrongFx(type){
    G.busy = true;
    snapWrapHome(false);
    clearAim();
    applyWrong(G);
    renderHud();
    sfx('dishMiss');
    var wrap = $('dsPlateWrap');
    if(wrap){
      wrap.classList.remove('wrong');
      void wrap.offsetWidth;
      wrap.classList.add('wrong');
    }
    var msg = G.lives > 0 ? '앗, 방향이 달라요!' : '하트를 다 썼어요';
    setNote(msg);
    floatCenter(msg, 'bad');
    var seq = G.seq;
    setTimeout(function(){
      if(seq !== G.seq || G.phase !== 'playing') return;
      if(wrap) wrap.classList.remove('wrong');
      if(G.lives <= 0){ finish('lives'); return; }
      spawnNext();
    }, 420);
  }

  function sfxFor(dir){
    if(dir === 'left') sfx('dishWash');
    else if(dir === 'right') sfx('dishRack');
    else if(dir === 'down') sfx('dishTrash');
    else if(dir === 'up') sfx('dishVip');
  }

  /* 방향별 '쏘옥' 궤적 — dx,dy 는 접시 중심에서 각 통의 '입구'까지의 거리(px).
     모든 방향: 끝 12~30% 구간에서 작아지며 빠르게 사라져 입구 안으로 쏙 들어간다. */
  function flightFrames(dir, dx, dy){
    function K(tx, ty, sc, rot){
      return 'translate(-50%,-50%) translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + sc + ') rotate(' + rot.toFixed(1) + 'deg)';
    }
    var rot = dir === 'left' ? -34 : (dir === 'right' ? 34 : (dir === 'down' ? 10 : -8));
    if(reducedMotion()){
      return [
        { transform: K(0, 0, 1, 0), opacity: 1, offset: 0 },
        { transform: K(dx, dy, .18, rot), opacity: 0, offset: 1, easing: 'ease-in' }
      ];
    }
    if(dir === 'left'){                    /* 설거지통 — 싱크대 위 높은 아치 → 거품 물 표면으로 쏘옥 */
      var apexY = Math.min(dy * 0.4, 0) - Math.min(92, 36 + Math.abs(dx) * 0.40);
      return [
        { transform: K(0, 0, 1, 0), opacity: 1, offset: 0, easing: 'cubic-bezier(.2,.65,.35,1)' },
        { transform: K(dx * 0.54, apexY, .70, rot * 0.45), opacity: 1, offset: 0.42, easing: 'cubic-bezier(.5,.05,.78,.55)' },
        { transform: K(dx * 0.86, dy - 24, .52, rot * 0.8), opacity: 1, offset: 0.72, easing: 'cubic-bezier(.45,0,.75,.6)' },
        { transform: K(dx * 0.97, dy - 6, .34, rot * 0.94), opacity: .9, offset: 0.88, easing: 'cubic-bezier(.5,0,.8,.7)' },
        { transform: K(dx, dy + 10, .12, rot), opacity: 0, offset: 1 }
      ];
    }
    if(dir === 'right'){                   /* 건조대 — 가벼운 깡충 호프 → 옆으로 세워져 칸 사이로 쏘옥 */
      var hopY = Math.min(dy * 0.4, 0) - Math.min(46, 18 + Math.abs(dx) * 0.28);
      return [
        { transform: K(0, 0, 1, 0), opacity: 1, offset: 0, easing: 'cubic-bezier(.2,.7,.4,1)' },
        { transform: K(dx * 0.50, hopY, .74, rot * 0.5), opacity: 1, offset: 0.40, easing: 'cubic-bezier(.4,.05,.75,.55)' },
        { transform: K(dx * 0.84, dy - 14, .56, rot * 1.1), opacity: 1, offset: 0.70, easing: 'cubic-bezier(.4,0,.75,.6)' },
        { transform: K(dx * 0.96, dy - 2, .42, rot * 1.5), opacity: .92, offset: 0.88, easing: 'cubic-bezier(.5,0,.8,.7)' },
        { transform: K(dx, dy + 6, .16, rot * 1.7), opacity: 0, offset: 1 }
      ];
    }
    if(dir === 'down'){                    /* 쓰레기통 — 살짝 들렸다가 어두운 입구로 수직 낙하 */
      return [
        { transform: K(0, 0, 1, 0), opacity: 1, offset: 0, easing: 'cubic-bezier(.2,.8,.4,1)' },
        { transform: K(dx * 0.05, -20, .94, rot * 0.2), opacity: 1, offset: 0.20, easing: 'cubic-bezier(.5,0,.85,.5)' },
        { transform: K(dx * 0.55, dy * 0.72, .70, rot * 0.6), opacity: 1, offset: 0.66, easing: 'cubic-bezier(.45,0,.8,.55)' },
        { transform: K(dx * 0.92, dy - 12, .50, rot * 0.9), opacity: 1, offset: 0.86, easing: 'cubic-bezier(.5,0,.8,.6)' },
        { transform: K(dx, dy + 16, .14, rot * 1.2), opacity: 0, offset: 1 }
      ];
    }
    /* VIP 찬장 — 살짝 움츠렸다가 붉은 벨벳 쿠션 위로 둥실 */
    return [
      { transform: K(0, 0, 1, 0), opacity: 1, offset: 0, easing: 'cubic-bezier(.3,.1,.4,1)' },
      { transform: K(dx * 0.05, 6, .90, 0), opacity: 1, offset: 0.14, easing: 'cubic-bezier(.2,.9,.4,1)' },
      { transform: K(dx * 0.42, dy * 0.62, .74, rot * 0.6), opacity: 1, offset: 0.54, easing: 'cubic-bezier(.3,0,.6,.6)' },
      { transform: K(dx * 0.94, dy - 4, .54, 0), opacity: 1, offset: 0.80, easing: 'cubic-bezier(.2,1.3,.4,1)' },
      { transform: K(dx, dy + 1, .48, 0), opacity: 1, offset: 0.92, easing: 'cubic-bezier(.4,0,.7,.6)' },
      { transform: K(dx, dy - 2, .40, 0), opacity: 0, offset: 1 }
    ];
  }

  /* 접시가 해당 통의 '입구'로 날아간다(Web Animations — transform/opacity 만).
     목표점 = 씬 박스의 MOUTH 비율 좌표. 다 들어가면 다음 접시가 바로 나온다. */
  function flyPlate(dir, dur, done){
    var plate = $('dsPlate');
    var scene = $('dsScene');
    var seq = G.seq;
    if(!plate || !scene){
      setTimeout(function(){ if(seq === G.seq && G.phase === 'playing') done(); }, dur);
      return;
    }
    var pr = plate.getBoundingClientRect();
    var sr = scene.getBoundingClientRect();
    var m = MOUTH[dir] || { x: .5, y: .5 };
    var dx = (sr.left + sr.width * m.x) - (pr.left + pr.width / 2);
    var dy = (sr.top + sr.height * m.y) - (pr.top + pr.height / 2);
    var wrap = $('dsPlateWrap');
    if(wrap) wrap.classList.add('fly');
    try { plate.getAnimations().forEach(function(a){ a.cancel(); }); } catch(e){}
    var frames = flightFrames(dir, dx, dy);
    var anim = null;
    try { if(plate.animate) anim = plate.animate(frames, { duration: dur, fill: 'both' }); } catch(e){ anim = null; }
    if(!anim){
      /* 아주 오래된 브라우저 — 단순 직선 이동으로 대신 */
      plate.style.transition = 'transform ' + dur + 'ms ease-in, opacity ' + dur + 'ms ease-in';
      void plate.offsetWidth;
      plate.style.transform = frames[frames.length - 1].transform;
      plate.style.opacity = '0';
    }
    setTimeout(function(){
      if(seq !== G.seq || G.phase !== 'playing') return;
      if(anim){ try { anim.cancel(); } catch(e){} }
      done();
    }, dur);
  }

  function punchBin(dir){
    var stage = $('dsStage');
    if(!stage) return;
    var bin = stage.querySelector('.ds-bin[data-dir="' + dir + '"]');
    if(!bin) return;
    if(bin.__dsHitT){ clearTimeout(bin.__dsHitT); bin.__dsHitT = null; }
    bin.classList.remove('hit');
    void bin.offsetWidth;
    bin.classList.add('hit');
    bin.__dsHitT = setTimeout(function(){ if(bin){ bin.classList.remove('hit'); bin.__dsHitT = null; } }, 540);
  }

  /* ---------- 파티클 — 입구(물 표면 · 뚜껑 입구 · 건조대 칸 · 벨벳 쿠션)에서 터진다 ---------- */
  function mouthPoint(dir){
    var scene = $('dsScene'), fx = $('dsFx');
    if(!scene || !fx) return null;
    var sr = scene.getBoundingClientRect(), fr = fx.getBoundingClientRect();
    var m = MOUTH[dir] || { x: .5, y: .5 };
    return { x: sr.left + sr.width * m.x - fr.left, y: sr.top + sr.height * m.y - fr.top };
  }

  var fxSeq = 0;
  function burst(dir){
    var fx = $('dsFx');
    if(!fx) return;
    var pt = mouthPoint(dir);
    if(!pt) return;
    var cx = pt.x, cy = pt.y;
    var conf = {
      left:  { n: 10, kind: 'drop',  cols: ['#8fd3ff', '#c4e9ff', '#ffffff', '#6fc3f5', '#a9e2ff'] },
      right: { n: 9,  kind: 'star',  cols: ['#ffd86b', '#ffb7d5', '#b9e6c4', '#c9b6ff', '#fff2a8'] },
      down:  { n: 7,  kind: 'shard', cols: ['#d9d2c7', '#bfb5a6', '#efe9df', '#a9a093'] },
      up:    { n: 12, kind: 'gold',  cols: ['#ffd95e', '#fff0a8', '#f5b93a', '#ffffff'] }
    }[dir];
    if(!conf) return;
    function addP(kind, tx, ty, dur, bg, rot){
      var q = document.createElement('i');
      q.className = 'ds-p ds-p-' + kind;
      q.style.left = cx + 'px';
      q.style.top = cy + 'px';
      q.style.setProperty('--tx', tx.toFixed(1) + 'px');
      q.style.setProperty('--ty', ty.toFixed(1) + 'px');
      q.style.setProperty('--rot', (rot == null ? (Math.random() * 220 - 110) : rot).toFixed(0) + 'deg');
      q.style.setProperty('--dur', dur.toFixed(0) + 'ms');
      if(bg) q.style.background = bg;
      fx.appendChild(q);
    }
    for(var i = 0; i < conf.n; i++){
      var ang = (Math.PI * 2 * i / conf.n) + (Math.random() * 0.5 - 0.25);
      var dist = (dir === 'down' ? 20 : 26) + Math.random() * 24;
      var tx = Math.cos(ang) * dist;
      var ty = Math.sin(ang) * dist;
      if(dir === 'left'){ ty = ty * 0.75 - 8; }                 /* 물방울은 위로 튀어 오른다 */
      else if(dir === 'down'){ ty = -6 - Math.abs(Math.sin(ang)) * dist - Math.random() * 10; tx *= .9; }  /* 조각은 입구 위로 퍼프 */
      else if(dir === 'up'){ ty = ty * 0.7 - 8; }
      else if(dir === 'right'){ ty = ty * 0.8 - 8; }
      addP(conf.kind, tx, ty, 380 + Math.random() * 200, conf.cols[i % conf.cols.length]);
    }
    /* 설거지통 — 물 표면에서 퐁당 뒤 보글보글 올라오는 물방울 */
    if(dir === 'left'){
      for(var b = 0; b < 5; b++){
        addP('bubble', (Math.random() * 30 - 15), -(16 + Math.random() * 24), 560 + Math.random() * 220, null, 0);
      }
    }
    /* 쓰레기통 — 어두운 입구에서 도자기 조각과 함께 작게 피어오르는 먼지 */
    if(dir === 'down'){
      for(var u = 0; u < 5; u++){
        addP('dust', (Math.random() * 36 - 18), -(8 + Math.random() * 16), 420 + Math.random() * 180, (u % 2 ? '#cdbfa7' : '#e6dccb'), 0);
      }
    }
    var my = ++fxSeq;
    if(fx) fx.__dsBurst = my;
    setTimeout(function(){ if(fx && fx.__dsBurst === my) fx.innerHTML = ''; }, 860);
  }

  function floatText(dir, text, cls){
    var fx = $('dsFx');
    if(!fx) return;
    var pt = mouthPoint(dir);
    if(!pt) return;
    var s = document.createElement('span');
    s.className = 'ds-float' + (cls ? ' ' + cls : '');
    s.textContent = text;
    s.style.left = pt.x + 'px';
    s.style.top = (pt.y - 6) + 'px';
    fx.appendChild(s);
    setTimeout(function(){ if(s && s.parentNode) s.parentNode.removeChild(s); }, 820);
  }
  /* 오답 문구 — 매트 위 접시 바로 위에 살짝 떠오르는 빨간 안내 */
  function floatCenter(text, cls){
    var fx = $('dsFx');
    if(!fx) return;
    var s = document.createElement('span');
    s.className = 'ds-float' + (cls ? ' ' + cls : '');
    s.textContent = text;
    s.style.left = '50%';
    s.style.top = '44%';
    fx.appendChild(s);
    setTimeout(function(){ if(s && s.parentNode) s.parentNode.removeChild(s); }, 900);
  }

  /* =========================================================
     끝 · 결과 · 나가기
     ========================================================= */
  function finish(reason){
    if(G.phase !== 'playing') return;
    G.phase = 'result';
    G.busy = true;
    G.seq += 1;
    G.pointerId = null; G.dragStart = null;
    clearTimer();
    clearAim();
    setBinsEnabled(false);
    var plate = $('dsPlate');
    if(plate){
      try { plate.getAnimations().forEach(function(a){ a.cancel(); }); } catch(e){}
      plate.style.transition = 'opacity .16s'; plate.style.opacity = '0';
    }
    var ratio = xpRatio(G.correct, G.miss);
    /* 정상 완주(제한 시간까지)만 알바 완료 1회 + XP. 목숨 소진 실패는 알바비만 정산하고
       완료 횟수(dishShifts·shiftsCompleted)·알바 XP 는 쌓지 않는다(quit=true). */
    var complete = reason === 'time';
    recordRun(complete);
    window.ClawMastery?.job('dish', G.base, complete);
    var fx = settleFx();
    var hearts = heartBonusFor(reason, G.lives);
    if(hearts > 0){ var g = game(); if(g && g.earnCoins) g.earnCoins(hearts); }
    var total = G.base + G.comboBonus + hearts + fx.extra;
    G.total = total;
    G.endReason = reason || 'time';
    var perfect = G.miss === 0 && G.correct >= 10;
    sfx(perfect ? 'gotRare' : 'gotCommon');
    var res = $('dsResult');
    if(res){
      if($('dsResTitle')) $('dsResTitle').textContent = perfect ? '완벽한 알바!' : (reason === 'lives' ? '하트를 다 썼어요!' : '알바 끝!');
      if($('dsResArt')) $('dsResArt').src = perfect ? PLATE.golden : PLATE.clean;
      if($('dsResCorrect')) $('dsResCorrect').textContent = String(G.correct);
      if($('dsResCombo')) $('dsResCombo').textContent = String(G.maxCombo);
      if($('dsResLives')) $('dsResLives').textContent = String(Math.max(0, G.lives));
      if($('dsResCoin')) $('dsResCoin').textContent = '+' + total;
      var brk = $('dsResBreak');
      if(brk){
        var html = '<span>접시 보상 <b>+' + G.base + '</b></span>';
        if(G.golden > 0) html += ' <span class="ds-sub">황금 ' + G.golden + '장</span>';
        html += '<br><span>콤보 보너스 <b>+' + G.comboBonus + '</b></span>';
        if(hearts > 0) html += '<br><span>남은 하트 보너스 <b>+' + hearts + '</b></span>';
        if(fx.line) html += '<br><span>' + fx.line + '</span>';
        if(!complete) html += '<br><span class="ds-sub ds-no-xp">하트를 다 써서 알바 횟수·XP는 쌓이지 않았어요</span>';
        brk.innerHTML = html;
      }
      res.hidden = false;
    }
    settleXp(!complete, false, ratio);
    toast('접시 정리 알바비 +' + total + ' 코인!' + (fx.extra > 0 ? ' · ' + (fx.mark || '✨') + ' 효과 +' + fx.extra : ''));
    setNote('');
  }

  function exit(){
    if(G.phase === 'playing'){
      clearTimer();
      G.phase = 'result';
      G.busy = true;
      G.seq += 1;
      G.pointerId = null; G.dragStart = null;
      var ratio = xpRatio(G.correct, G.miss);
      recordRun(false);
      var fx = settleFx();
      var total = G.base + G.comboBonus + fx.extra;
      settleXp(true, true, ratio);
      toast('알바를 그만뒀어요 · 여기까지 ' + total + ' 코인' + (fx.extra > 0 ? ' · ' + (fx.mark || '✨') + ' 효과 +' + fx.extra : ''));
    }
    clearTimer();
    G.phase = 'idle';
    G.busy = false;
    G.current = null;
    G.seq += 1;
    G.pointerId = null; G.dragStart = null;
    setBinsEnabled(false);
    var g = game();
    if(g && g.showScreen) g.showScreen('work');
  }

  function leave(){
    if(G.phase === 'playing'){
      var ratio = xpRatio(G.correct, G.miss);
      recordRun(false);
      settleFx();
      settleXp(true, true, ratio);
    }
    clearTimer();
    G.phase = 'idle';
    G.busy = false;
    G.current = null;
    G.seq += 1;
    G.pointerId = null; G.dragStart = null;
    setBinsEnabled(false);
  }

  /* =========================================================
     입력 — 스와이프 · 통 버튼 · 키보드
     ========================================================= */
  function screenActive(){
    var sec = $('screen-dish');
    return !!(sec && sec.classList.contains('active'));
  }

  function onPointerDown(e){
    if(!screenActive() || G.phase !== 'playing') return;
    if(G.pointerId !== null) return;                                          /* 멀티터치: 첫 터치만 */
    if(e.isPrimary === false) return;
    var vw = window.innerWidth || 0;
    if(isEdgeStart(e.clientX, vw)) return;                                    /* 좌우 24px 가장자리 무효 */
    /* 쓰레기통·싱크·건조대·VIP 히트존 위에서도 드래그를 시작할 수 있다.
       히트존은 손가락 닿는 넓은 영역이라 여기서 막으면 스와이프가 통째로 먹힌다.
       짧게 톡 누르면(binDir·안 움직임) 그 통으로, 30px 이상 밀면 스와이프 방향이 이긴다. */
    var bin = e.target && e.target.closest ? e.target.closest('.ds-bin') : null;
    var binDir = (bin && !bin.disabled) ? bin.getAttribute('data-dir') : null;
    G.pointerId = e.pointerId;
    G.dragStart = { x: e.clientX, y: e.clientY, t: now(), binDir: binDir, moved: false };
    try { if(e.pointerId != null && e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId); } catch(err){}
  }
  function onPointerMove(e){
    if(G.pointerId === null || e.pointerId !== G.pointerId) return;
    if(!G.dragStart) return;
    if(G.phase !== 'playing' || G.busy) return;
    var dx = e.clientX - G.dragStart.x, dy = e.clientY - G.dragStart.y;
    if(Math.hypot(dx, dy) >= 16) G.dragStart.moved = true;
    /* 접시가 손끝을 부드럽게 따라오고(기울기 dx*0.08deg) 가리키는 통을 살짝 키운다 */
    setDragOffset(dx, dy, true);
    aimAt(aimDirection(dx, dy));
  }
  function onPointerUp(e){
    if(G.pointerId === null || e.pointerId !== G.pointerId) return;
    var start = G.dragStart;
    G.pointerId = null; G.dragStart = null;
    clearAim();
    if(!start) return;
    var dx = e.clientX - start.x, dy = e.clientY - start.y;
    if(Math.hypot(dx, dy) >= 16) start.moved = true;
    var dir = swipeDirection(dx, dy);
    if(dir){
      /* 방향 스와이프가 항상 우선 — 쓰레기통 영역에서 시작했어도 왼쪽으로 밀면 왼쪽 판정 */
      judge(dir);
    } else if(start.binDir && !start.moved){
      /* 움직임 없는 짧은 탭만 그 통으로 */
      judge(start.binDir);
    } else {
      /* 30px 미만·애매한 방향 — 통통 튀며 제자리 복귀(실수 아님) */
      snapWrapHome(true);
    }
  }
  function onPointerCancel(e){
    if(G.pointerId === null || e.pointerId !== G.pointerId) return;
    G.pointerId = null; G.dragStart = null;
    clearAim();
    snapWrapHome(true);
  }

  var KEY_DIR = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'down', ArrowUp: 'up',
    a: 'left', d: 'right', s: 'down', w: 'up', A: 'left', D: 'right', S: 'down', W: 'up'
  };
  function onKeyDown(e){
    if(!screenActive() || G.phase !== 'playing') return;
    if(e.ctrlKey || e.metaKey || e.altKey) return;
    var dir = KEY_DIR[e.key];
    if(!dir) return;
    e.preventDefault();
    judge(dir);
  }

  function bind(){
    var stage = $('dsStage');
    if(stage){
      stage.addEventListener('pointerdown', onPointerDown);
      stage.addEventListener('pointermove', onPointerMove);
      stage.addEventListener('pointerup', onPointerUp);
      stage.addEventListener('pointercancel', onPointerCancel);
      /* 스크롤·뒤로가기 제스처 방지 (게임 영역) */
      stage.addEventListener('touchmove', function(e){ if(screenActive()) e.preventDefault(); }, { passive: false });
    }
    document.addEventListener('click', function(e){
      if(!screenActive()) return;
      var bin = e.target.closest && e.target.closest('.ds-bin');
      if(bin){
        /* 포인터 탭은 pointerup 에서 이미 판정했다 — 여기서는 키보드 Enter/Space(detail 0)만 */
        if(!e.detail) judge(bin.getAttribute('data-dir'));
        return;
      }
      var t = e.target.closest && e.target.closest('[data-ds]');
      if(!t) return;
      var act = t.getAttribute('data-ds');
      if(act === 'start') start();
      else if(act === 'retry') enter();
      else if(act === 'exit') exit();
    });
    document.addEventListener('keydown', onKeyDown);
    if(typeof window.addEventListener === 'function'){
      window.addEventListener('resize', layoutScene);
      window.addEventListener('orientationchange', function(){ setTimeout(layoutScene, 120); });
    }
    document.addEventListener('claw:screen', function(e){
      if(!e.detail) return;
      if(e.detail.name === 'dish') enter();
      else if(e.detail.previous === 'dish') leave();
    });
  }

  window.ClawDish = {
    cfg: CFG,
    art: PLATE,
    mouth: MOUTH,
    dirOf: DIR_OF,
    binOf: BIN_OF,
    layoutScene: layoutScene,
    mouthPoint: mouthPoint,
    state: G,
    enter: enter,
    leave: leave,
    start: start,
    exit: exit,
    judge: judge,
    finish: finish,
    coinFor: coinFor,
    comboBonusFor: comboBonusFor,
    capBase: capBase,
    heartBonusFor: heartBonusFor,
    xpRatio: xpRatio,
    swipeDirection: swipeDirection,
    isEdgeStart: isEdgeStart,
    isCorrect: isCorrect,
    goldenChanceFor: goldenChanceFor,
    pickType: pickType,
    flyDuration: flyDuration,
    flightFrames: flightFrames,
    aimDirection: aimDirection,
    reducedMotion: reducedMotion,
    newRun: newRun,
    applyCorrect: applyCorrect,
    applyWrong: applyWrong
  };

  if(typeof document !== 'undefined'){
    if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
    else bind();
  }
  if(typeof module !== 'undefined' && module.exports) module.exports = window.ClawDish;
})();
