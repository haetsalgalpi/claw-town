(function(){
  'use strict';

  /* =========================================================
     push-screen.js — 푸쉬 뽑기(알까기) 화면
     · 화면(#screen-push) 하나를 여러 기계가 함께 쓴다.
       어느 기계인지는 화면/로비 버튼의 data-push-machine 으로 정해진다.
     · 무대는 <canvas> 하나에 그린다 — 인형·퍽·턱·출구가 모두 같은 좌표(BOARD)라
       물리와 그림이 어긋나지 않는다.
     · 판정·이동은 js/push-machine.js 가 미리 계산해 두고(shoot),
       이 파일은 그 프레임을 재생하며 소리·연출만 얹는다.
     ========================================================= */

  var Model = window.ClawPushModel, B = Model.board;
  var screen, titleEl, stage, canvas, ctx, handle, progress, status, dollLabel;
  var drag = null, busy = false, aim = {angle:0, power:0}, machineId = null, visit = 0, timer = null;
  var board = null, anim = null, falls = [], raf = 0;
  var view = {s:1, oy:0, w:0, h:0}, dpr = 1;
  var lastShownLabel = '';

  function registry(){ return window.ClawPushMachines; }
  function engine(){ return Model.engine(machineId); }
  function game(){ return window.ClawTown.game; }
  function active(){ return !!screen && screen.classList.contains('active'); }
  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];
    });
  }
  function reduceMotion(){
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* ---------- 좌표 ---------- */
  function resize(){
    if(!canvas || !stage) return;
    var rect = stage.getBoundingClientRect();
    if(!rect.width || !rect.height) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width*dpr);
    canvas.height = Math.round(rect.height*dpr);
    view.w = rect.width; view.h = rect.height;
    view.s = rect.width / B.w;
    view.oy = (rect.height - B.h*view.s)/2;
    draw();
  }
  function toBoard(clientX, clientY){
    var rect = stage.getBoundingClientRect();
    return {x:(clientX-rect.left)/view.s, y:(clientY-rect.top-view.oy)/view.s};
  }

  /* ---------- 그리기 ---------- */
  function roundRect(c,x,y,w,h,r){
    r = Math.min(r, w/2, h/2);
    c.beginPath();
    c.moveTo(x+r,y);
    c.lineTo(x+w-r,y); c.quadraticCurveTo(x+w,y,x+w,y+r);
    c.lineTo(x+w,y+h-r); c.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
    c.lineTo(x+r,y+h); c.quadraticCurveTo(x,y+h,x,y+h-r);
    c.lineTo(x,y+r); c.quadraticCurveTo(x,y,x+r,y);
    c.closePath();
  }
  function mouthCorner(){
    return Math.max(0, Math.min(B.corner || 0, Math.min(B.gapL - B.left, B.right - B.gapR)));
  }
  /* 출구 턱 한쪽 — 구멍 밖 위 가장자리를 막는 벽 블록 + 테두리와 같은 고무 범퍼 */
  function drawLip(c, side, cr){
    c.save();
    /* 1) 벽 뒤쪽 판 — 기계 안쪽(어두운 벽체) */
    c.beginPath();
    if(side < 0){
      c.moveTo(0, 0); c.lineTo(B.gapL, 0); c.lineTo(B.gapL, B.top); c.lineTo(B.left+cr, B.top);
      if(cr > 0) c.arc(B.left+cr, B.top+cr, cr, Math.PI*1.5, Math.PI, true);
      c.lineTo(0, B.top+cr);
    } else {
      c.moveTo(B.w, 0); c.lineTo(B.gapR, 0); c.lineTo(B.gapR, B.top); c.lineTo(B.right-cr, B.top);
      if(cr > 0) c.arc(B.right-cr, B.top+cr, cr, Math.PI*1.5, Math.PI*2, false);
      c.lineTo(B.w, B.top+cr);
    }
    c.closePath();
    var lg = c.createLinearGradient(0, 0, 0, B.top+cr);
    lg.addColorStop(0, '#0a1526');
    lg.addColorStop(.55, '#0e2338');
    lg.addColorStop(1, '#123149');
    c.fillStyle = lg;
    c.fill();
    /* 2) 벽 — 옆·아래 테두리와 같은 고무 범퍼 (그 안쪽에 살짝 그늘) */
    c.beginPath();
    if(side < 0){
      c.moveTo(B.gapL, 0); c.lineTo(B.gapL, B.top); c.lineTo(B.left+cr, B.top);
      if(cr > 0) c.arc(B.left+cr, B.top+cr, cr, Math.PI*1.5, Math.PI, true);
    } else {
      c.moveTo(B.gapR, 0); c.lineTo(B.gapR, B.top); c.lineTo(B.right-cr, B.top);
      if(cr > 0) c.arc(B.right-cr, B.top+cr, cr, Math.PI*1.5, Math.PI*2, false);
    }
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = 'rgba(2,8,18,.45)';
    c.lineWidth = 11;
    c.stroke();
    c.strokeStyle = 'rgba(247,220,232,.95)';
    c.lineWidth = 7;
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.55)';
    c.lineWidth = 2.2;
    c.stroke();
    c.strokeStyle = 'rgba(120,74,110,.32)';
    c.lineWidth = 1.2;
    c.stroke();
    c.restore();
  }
  function drawField(){
    var c = ctx;
    c.save();
    /* 판 바닥 */
    var g = c.createLinearGradient(0, B.top, 0, B.bottom);
    g.addColorStop(0, 'rgba(219,251,255,.34)');
    g.addColorStop(.55, 'rgba(255,255,255,.09)');
    g.addColorStop(1, 'rgba(6,36,64,.22)');
    roundRect(c, B.left, B.top, B.right-B.left, B.bottom-B.top, 12);
    c.fillStyle = g; c.fill();
    /* 가운데 빛 — 유리 반사 */
    var rg = c.createRadialGradient(B.w*0.42, B.top+80, 6, B.w*0.5, B.top+130, 220);
    rg.addColorStop(0, 'rgba(255,255,255,.22)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = rg;
    roundRect(c, B.left, B.top, B.right-B.left, B.bottom-B.top, 12);
    c.fill();
    /* 발사대 둘레 옅은 눈금 */
    c.strokeStyle = 'rgba(255,255,255,.10)';
    c.lineWidth = 1.2;
    [74, 150].forEach(function(rr){
      c.beginPath(); c.arc(B.launch.x, B.launch.y, rr, Math.PI*1.06, Math.PI*1.94); c.stroke();
    });
    /* 안쪽 그림자 — 판이 오목하게 보이게 */
    c.strokeStyle = 'rgba(6,32,60,.13)';
    c.lineWidth = 9;
    roundRect(c, B.left+3, B.top+3, B.right-B.left-6, B.bottom-B.top-6, 10);
    c.stroke();

    /* ---------- 출구 통 — 위쪽 가운데 구멍(gapL~gapR)만 뚫려 있다 ---------- */
    var cr = mouthCorner();
    /* 통로 뒤쪽 판 — 구멍 안쪽이 어두운 유리 통으로 보이게 */
    var cg = c.createLinearGradient(0, 0, 0, B.top+6);
    cg.addColorStop(0, '#050f1e');
    cg.addColorStop(.55, '#0d2b4a');
    cg.addColorStop(1, '#2f86b0');
    c.fillStyle = cg;
    c.fillRect(0, 0, B.w, B.top+2);
    var sg = c.createLinearGradient(0, 8, 0, B.top);
    sg.addColorStop(0, 'rgba(0,0,0,.45)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sg;
    c.fillRect(0, 0, B.w, B.top);
    /* 구멍 입구 — 판의 빛이 통로로 스며들 듯 위로 부드럽게 사라진다 */
    var eg = c.createLinearGradient(0, B.top-34, 0, B.top);
    eg.addColorStop(0, 'rgba(150,236,255,0)');
    eg.addColorStop(1, 'rgba(150,236,255,.30)');
    c.fillStyle = eg;
    c.fillRect(B.gapL, B.top-34, B.gapR-B.gapL, 34);
    /* 출구 표시 */
    c.fillStyle = 'rgba(226,247,255,.66)';
    c.font = '700 12px system-ui,sans-serif';
    c.textAlign = 'center';
    c.fillText(window.I18n && window.I18n.t ? window.I18n.t('출 구') : '출 구', B.w/2, 26);
    c.fillRect(B.w/2-46, 34, 92, 1.5);
    var pulse = 0.35 + 0.25*Math.sin(Date.now()/520);
    c.fillStyle = 'rgba(160,235,255,' + pulse.toFixed(2) + ')';
    c.beginPath();
    c.moveTo(B.w/2, 8); c.lineTo(B.w/2-5, 16); c.lineTo(B.w/2+5, 16);
    c.closePath(); c.fill();

    /* 출구 양옆 턱 — 위 가장자리를 막는 단단한 벽(둥근 모서리 + 평평) */
    drawLip(c, -1, cr);
    drawLip(c, 1, cr);

    /* 테두리 벽 — 고무 범퍼 (위쪽은 출구 턱이 맡는다) */
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(247,220,232,.95)';
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(B.left, B.top+cr); c.lineTo(B.left, B.bottom);
    c.lineTo(B.right, B.bottom); c.lineTo(B.right, B.top+cr);
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.55)';
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(B.left-1.4, B.top+cr+1); c.lineTo(B.left-1.4, B.bottom-1.4);
    c.lineTo(B.right-1.4, B.bottom-1.4); c.lineTo(B.right-1.4, B.top+cr+1);
    c.stroke();
    c.strokeStyle = 'rgba(120,74,110,.32)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(B.left+3.8, B.top+cr); c.lineTo(B.left+3.8, B.bottom);
    c.lineTo(B.right-3.8, B.bottom); c.lineTo(B.right-3.8, B.top+cr);
    c.stroke();

    /* 범퍼 기둥 */
    var pegs = engine() ? engine().pegs() : [];
    pegs.forEach(function(p){
      c.fillStyle = 'rgba(20,40,70,.18)';
      c.beginPath(); c.ellipse(p.x+2, p.y+p.r*0.55, p.r*0.95, p.r*0.42, 0, 0, 6.2832); c.fill();
      var pg = c.createRadialGradient(p.x-p.r*.4, p.y-p.r*.45, p.r*.15, p.x, p.y, p.r*1.05);
      pg.addColorStop(0, '#fff8fd');
      pg.addColorStop(.5, '#eabfd8');
      pg.addColorStop(1, '#a2628f');
      c.fillStyle = pg;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.2832); c.fill();
      c.strokeStyle = 'rgba(94,52,86,.45)'; c.lineWidth = 1.4; c.stroke();
      c.fillStyle = 'rgba(255,255,255,.8)';
      c.beginPath(); c.arc(p.x-p.r*.32, p.y-p.r*.38, p.r*.26, 0, 6.2832); c.fill();
    });
    c.restore();
  }
  function puckPos(){
    var pull = 5 + 27*aim.power;
    var r = aim.angle*Math.PI/180;
    return {x:B.launch.x - Math.sin(r)*pull, y:B.launch.y + Math.cos(r)*pull};
  }
  function drawPuck(x,y,alpha){
    var c = ctx;
    c.save();
    if(alpha != null) c.globalAlpha = alpha;
    var g = c.createRadialGradient(x-5, y-6, 2, x, y, B.puckR+2);
    g.addColorStop(0, '#fff3fa');
    g.addColorStop(.45, '#f6b6d1');
    g.addColorStop(1, '#c2749f');
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, B.puckR, 0, 6.2832); c.fill();
    c.strokeStyle = 'rgba(120,60,100,.5)'; c.lineWidth = 1.6; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.85)';
    c.beginPath(); c.arc(x-4, y-4.5, 4.2, 0, 6.2832); c.fill();
    c.restore();
  }
  function drawLauncher(){
    var c = ctx, p = puckPos(), r = aim.angle*Math.PI/180;
    var fx = B.launch.x, fy = B.launch.y - 8;
    c.save();
    c.strokeStyle = 'rgba(255,126,164,.9)';
    c.lineWidth = 4.4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(fx-34, fy); c.quadraticCurveTo((fx-34+p.x)/2, (fy+p.y)/2+5, p.x, p.y); c.stroke();
    c.beginPath(); c.moveTo(fx+34, fy); c.quadraticCurveTo((fx+34+p.x)/2, (fy+p.y)/2+5, p.x, p.y); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(fx-34, fy); c.quadraticCurveTo((fx-34+p.x)/2, (fy+p.y)/2+5, p.x, p.y); c.stroke();
    c.beginPath(); c.moveTo(fx+34, fy); c.quadraticCurveTo((fx+34+p.x)/2, (fy+p.y)/2+5, p.x, p.y); c.stroke();
    c.fillStyle = '#eecbe0';
    roundRect(c, fx-42, fy-4, 13, 20, 5); c.fill();
    roundRect(c, fx+29, fy-4, 13, 20, 5); c.fill();
    c.strokeStyle = 'rgba(120,74,110,.45)'; c.lineWidth = 1.2;
    roundRect(c, fx-42, fy-4, 13, 20, 5); c.stroke();
    roundRect(c, fx+29, fy-4, 13, 20, 5); c.stroke();
    if(drag || aim.power > 0.02){
      var len = 46 + 150*aim.power;
      c.setLineDash([6,7]);
      c.strokeStyle = 'rgba(255,255,255,.78)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(p.x + Math.sin(r)*20, p.y - Math.cos(r)*20);
      c.lineTo(p.x + Math.sin(r)*len, p.y - Math.cos(r)*len);
      c.stroke();
      c.setLineDash([]);
      var ax = p.x + Math.sin(r)*len, ay = p.y - Math.cos(r)*len;
      c.fillStyle = 'rgba(255,255,255,.9)';
      c.beginPath();
      c.moveTo(ax + Math.sin(r)*9, ay - Math.cos(r)*9);
      c.lineTo(ax + Math.sin(r+2.5)*7, ay - Math.cos(r+2.5)*7);
      c.lineTo(ax + Math.sin(r-2.5)*7, ay - Math.cos(r-2.5)*7);
      c.closePath(); c.fill();
    }
    c.restore();
    drawPuck(p.x, p.y);
  }
  function drawDollList(list){
    var c = ctx;
    list.forEach(function(d){
      if(!d.ok || !d.def) return;
      game().drawDollAt(c, d.def, d.x, d.y, (d.r || 24)*1.02, d.a, {shadow:true});
    });
  }
  function drawTuck(){
    /* 출구 통으로 빨려 들어가는 인형 — 위로 살짝 떠오르며 작아져 사라진다 */
    falls.forEach(function(f){
      var k = Math.min(1, ((anim ? anim.vt : 0) - f.t)/0.45);
      if(k >= 1) return;
      var c = ctx;
      c.save();
      c.globalAlpha = Math.max(0, 1 - k*1.4);
      game().drawDollAt(c, f.def, f.x, f.y - 30*k, (f.r||24)*1.02*(1-0.55*k), f.a, {shadow:false});
      c.restore();
    });
  }
  function draw(){
    if(!ctx || !canvas) return;
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.setTransform(dpr*view.s, 0, 0, dpr*view.s, 0, dpr*view.oy);
    drawField();
    if(anim){
      drawDollList(anim.dolls);
      drawTuck();
      drawPuck(anim.puck.x, anim.puck.y);
    } else if(board){
      drawDollList(board.dolls.map(function(d){
        return {x:d.x, y:d.y, a:d.a, r:d.r, ok:true, def:game().dollById(d.id)};
      }));
      drawLauncher();
    }
    placeHandle();
    falls = falls.filter(function(f){ return ((anim ? anim.vt : 0) - f.t) < 0.5; });
  }
  function placeHandle(){
    if(!handle) return;
    var p = anim ? {x:B.launch.x, y:B.launch.y} : puckPos();
    handle.style.left = (p.x*view.s) + 'px';
    handle.style.top = (view.oy + p.y*view.s) + 'px';
  }

  /* ---------- 소리 ---------- */
  function sfx(name,delay,g){
    var gm = game(); if(!gm || !gm.sfx) return;
    var run = function(){ gm.sfx(name, g == null ? undefined : {g:g}); };
    if(delay) setTimeout(run,delay); else run();
  }
  function playEvent(e){
    if(e.k === 'hit') sfx(e.g > 0.32 ? 'tok' : 'tap');
    else if(e.k === 'bump') sfx('bump', 0, e.g);
    else if(e.k === 'peg') sfx('tuk');
    else if(e.k === 'wall'){ if(e.g > 0.16) sfx('tuk'); }
    else if(e.k === 'fall') sfx('pong');
  }

  /* ---------- 상태 ---------- */
  function updateLabel(){
    if(!dollLabel) return;
    var list = (board && board.dolls) || [];
    var names = list.map(function(d){ var def = game().dollById(d.id); return def ? def.name : d.id; });
    var text = names.length ? names.join(' · ') : '다음 인형을 기다리는 중';
    if(text !== lastShownLabel){
      lastShownLabel = text;
      dollLabel.textContent = text;
    }
  }
  function syncBoard(){
    var st = game().pushState(machineId);
    if(!st) return;
    board = {index:st.index, revision:st.revision, refillAt:st.refillAt,
      dolls:(st.dolls||[]).map(function(d){
        return {id:d.id, x:d.x, y:d.y, a:(d.a||0)*Math.PI/180, r:engine().radiusOf({id:d.id})};
      })};
    updateLabel();
    draw();
  }
  function clock(){
    var state = game().pushState(machineId);
    if(!state) return;
    var el = document.getElementById('pushRefill');
    if(!el) return;
    var remaining = Math.max(0, engine().refillMs - (Date.now()-state.refillAt));
    var secs = Math.ceil(remaining/1000);
    el.textContent = state.refillAt
      ? '새 인형까지 '+Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0')
      : '판 준비 중';
  }
  async function refill(force, silent){
    if(busy || drag || anim || !active()) return;
    busy = true;
    var epoch = visit;
    try{
      var update = function(){ return active() && epoch === visit && game().refreshPush(machineId, force); };
      var result = navigator.locks ? await navigator.locks.request('claw-town-push-shot', update) : update();
      if(!result || !active() || epoch !== visit) return;
      if(result.error){ if(force || !game().pushState(machineId).refillAt) status.textContent = result.error; return; }
      if(result.changed){
        falls = [];
        syncBoard();
        if(!silent) status.textContent = force ? '초기화 티켓으로 새 판을 폈어요.' : '새 인형이 채워졌어요!';
      }
      clock();
    } finally { busy = false; }
  }

  /* ---------- 발사 ---------- */
  function setAim(next){
    aim = next;
    if(progress) progress.value = next.power;
    var gm = game();
    if(gm && gm.tension) gm.tension(drag && !busy ? next.power : 0);
    draw();
  }
  function clearAim(){
    drag = null;
    setAim({angle:0,power:0});
  }
  function fire(input){
    if(busy || anim || !active() || input.power < 0.12) return;
    busy = true;
    if(handle) handle.disabled = true;
    if(game().tension) game().tension(0);
    var epoch = visit;
    var settled = false;
    function done(shot){
      if(settled) return;
      settled = true;
      busy = false;
      if(handle) handle.disabled = false;
      if(!shot || !active() || epoch !== visit) return;
      if(shot.error){ status.textContent = shot.error; return; }
      startShot(shot);
    }
    function fail(){
      if(settled) return;
      settled = true;
      busy = false;
      if(handle) handle.disabled = false;
      if(active() && epoch === visit) status.textContent = '뽑기를 처리하지 못했어요. 다시 시도해 주세요.';
    }
    var run = function(){ return active() && epoch === visit ? game().playPush(machineId, input) : null; };
    try{
      if(navigator.locks) navigator.locks.request('claw-town-push-shot', run).then(done).catch(fail);
      else done(run());
    } catch(e){ fail(); }
  }
  function startShot(shot){
    var gm = game();
    sfx('sling');
    falls = [];
    var ids = (board && board.dolls ? board.dolls : []).map(function(d){ return d.id; });
    var radii = (board && board.dolls ? board.dolls : []).map(function(d){ return d.r; });
    var first = shot.frames[0];
    if(handle) handle.dataset.shotRunning="1";
    anim = {t0:performance.now(), vt:0, i:0, frames:shot.frames, events:shot.events || [], ei:0,
      ids:ids, radii:radii, shot:shot, lastSound:-9,
      puck:{x:shot.start.x, y:shot.start.y},
      dolls:first.d.map(function(d,i){
        return {x:d.x, y:d.y, a:d.a, r:radii[i]||24, ok:d.ok, def:gm.dollById(ids[i]||'')};
      }),
      prevOk:first.d.map(function(d){ return d.ok; })};
    anim.rate = reduceMotion() ? 4 : 1.32;
    status.textContent = '';
    aim = {angle:0, power:0};
    if(progress) progress.value = 0;
    if(!raf) raf = requestAnimationFrame(tickAnim);
  }
  function tickAnim(now){
    raf = 0;
    var a = anim;
    if(!a) return;
    var frames = a.frames;
    if(!frames || !frames.length){ endShot(); return; }
    a.vt = (now - a.t0)/1000 * a.rate;
    var last = frames[frames.length-1].t;
    var vt = Math.min(a.vt, last);
    while(a.i < frames.length-2 && frames[a.i+1].t <= vt) a.i++;
    var f0 = frames[a.i], f1 = frames[Math.min(frames.length-1, a.i+1)];
    var k = f1.t > f0.t ? Math.max(0, Math.min(1, (vt-f0.t)/(f1.t-f0.t))) : 1;
    a.dolls = f0.d.map(function(d, idx){
      var e = f1.d[idx] || d;
      var wasOk = a.prevOk[idx];
      if(wasOk && !d.ok){
        falls.push({t:vt, x:d.x, y:d.y, a:d.a, r:a.radii[idx]||24, def:a.dolls[idx] && a.dolls[idx].def});
        a.prevOk[idx] = false;
      }
      return {x:d.x + (e.x-d.x)*k, y:d.y + (e.y-d.y)*k, a:d.a + (e.a-d.a)*k,
        r:a.radii[idx]||24, ok:d.ok, def:a.dolls[idx] && a.dolls[idx].def};
    });
    a.puck = {x:f0.p[0] + (f1.p[0]-f0.p[0])*k, y:f0.p[1] + (f1.p[1]-f0.p[1])*k};
    var evs = a.events;
    while(a.ei < evs.length && evs[a.ei].t <= vt){
      var e = evs[a.ei++];
      if(e.t - a.lastSound > 0.035){ playEvent(e); a.lastSound = e.t; }
    }
    draw();
    if(a.vt >= last + 0.18){ endShot(); return; }
    raf = requestAnimationFrame(tickAnim);
  }
  function endShot(){
    var a = anim;
    if(!a) return;
    var shot = a.shot;
    if(handle) delete handle.dataset.shotRunning;
    anim = null;
    falls = [];
    syncBoard();
    clock();
    var wins = shot.wins || [];
    if(wins.length === 1){
      status.textContent = wins[0].name + ' 획득!';
      sfx(game().winSfx ? game().winSfx(wins[0].def) : 'gotCommon', 120);
    } else if(wins.length > 1){
      status.textContent = wins.map(function(w){ return w.name; }).join(', ') + ' — 한 번에 '+wins.length+'마리 획득!';
      wins.forEach(function(w,i){
        sfx(game().winSfx ? game().winSfx(w.def) : 'gotCommon', 140 + i*170);
      });
    } else {
      var anyHit = (shot.events||[]).some(function(e){ return e.k === 'hit'; });
      status.textContent = anyHit ? '인형이 밀려 움직였어요. 위치는 그대로 남아 있어요.'
        : '퍽이 인형에 닿지 않았어요. 각도와 힘을 바꿔 보세요.';
    }
    if(game().pushReward) game().pushReward(shot);
    draw();
  }

  /* ---------- 입력 ---------- */
  function aimFromPointer(e){
    if(!drag) return aim;
    var p = toBoard(e.clientX, e.clientY);
    return Model.aimFromDrag(p.x - drag.bx, p.y - drag.by);
  }
  function beginDrag(e){
    if(busy || anim || e.button > 0) return;
    e.preventDefault();
    var p = toBoard(e.clientX, e.clientY);
    drag = {id:e.pointerId, bx:p.x, by:p.y};
    try { stage.setPointerCapture(e.pointerId); } catch(err){}
    setAim({angle:0,power:0});
  }
  function moveDrag(e){
    if(!drag || drag.id !== e.pointerId) return;
    setAim(aimFromPointer(e));
  }
  function endDrag(e){
    if(!drag || drag.id !== e.pointerId) return;
    var selected = aimFromPointer(e);
    drag = null;
    if(selected.power < 0.12){
      setAim({angle:0,power:0});
      status.textContent = '손잡이를 아래로 더 당겨 보세요.';
      return;
    }
    fire(selected);
  }

  /* ---------- 기계 고르기 ---------- */
  function useMachine(id){
    var def = registry() && registry().get(id);
    if(!def) return;
    if(def.id !== machineId){ machineId = def.id; lastShownLabel = ''; }
    if(screen) screen.setAttribute('data-push-machine', machineId);
    if(titleEl) titleEl.textContent = def.name;
  }
  function renderEntries(){
    var host = document.getElementById('pushEntries');
    if(!host || !registry()) return;
    host.innerHTML = '';
    registry().ids().forEach(function(id){
      var def = registry().get(id);
      if(!def) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'panel push-entry';
      b.setAttribute('data-go','push');
      b.setAttribute('data-push-machine',def.id);
      b.innerHTML = '<span><b>'+esc(def.name)+'</b><small>'+esc(def.note || '푸쉬 뽑기 · 테마')+'</small></span>'+
        '<span aria-hidden="true">→</span>';
      host.appendChild(b);
    });
  }

  function init(){
    screen = document.getElementById('screen-push');
    if(!screen) return;
    titleEl = document.getElementById('pushTitle');
    stage = document.getElementById('pushStage');
    canvas = document.getElementById('pushBoard');
    handle = document.getElementById('pushHandle');
    progress = document.getElementById('pushPower');
    status = document.getElementById('pushStatus');
    dollLabel = document.getElementById('pushDoll');
    if(canvas) ctx = canvas.getContext('2d');

    renderEntries();
    var initial = screen.getAttribute('data-push-machine');
    var list = registry() ? registry().ids() : [];
    useMachine(initial || list[0]);
    if(!machineId) machineId = 'aquarium';

    document.addEventListener('click', function(e){
      var t = e.target && e.target.closest ? e.target.closest('[data-push-machine]') : null;
      if(!t) return;
      var go = t.getAttribute('data-go');
      if(go && go !== 'push') return;
      useMachine(t.getAttribute('data-push-machine'));
    }, true);

    if(stage){
      stage.addEventListener('pointerdown', beginDrag);
      stage.addEventListener('pointermove', moveDrag);
      stage.addEventListener('pointerup', endDrag);
      ['pointercancel','lostpointercapture'].forEach(function(type){
        stage.addEventListener(type, function(){ if(drag) clearAim(); });
      });
    }
    if(handle){
      handle.addEventListener('keydown', function(e){
        if(busy || anim || drag) return;
        var angles = {ArrowLeft:-4, ArrowRight:4}, strength = {ArrowUp:.1, ArrowDown:-.1};
        if(e.key in angles || e.key in strength){
          e.preventDefault();
          setAim({angle:Math.max(-52,Math.min(52,aim.angle+(angles[e.key]||0))),
            power:Math.max(0,Math.min(1,aim.power+(strength[e.key]||0)))});
        } else if(e.key === 'Enter' || e.key === ' '){
          e.preventDefault();
          if(e.repeat) return;
          if(aim.power < 0.12){ status.textContent = '↑ 키로 힘을 올린 다음 Enter를 눌러 보세요.'; return; }
          fire({angle:aim.angle, power:aim.power, keyboard:true});
        } else if(e.key === 'Escape') clearAim();
      });
    }
    var ticket = document.getElementById('pushTicket');
    if(ticket) ticket.addEventListener('click', function(){ refill(true); });

    window.addEventListener('resize', resize);
    if(window.ResizeObserver) new ResizeObserver(function(){ resize(); }).observe(stage);

    document.addEventListener('claw:screen', function(e){
      visit++;
      clearAim();
      clearInterval(timer);
      if(handle) delete handle.dataset.shotRunning;
      anim = null; falls = [];
      if(raf){ cancelAnimationFrame(raf); raf = 0; }
      if(e.detail.name !== 'push' && game() && game().tension) game().tension(0);
      if(e.detail.name === 'push'){
        status.textContent = '';
        resize();
        syncBoard();
        clock();
        refill(false, true);
        timer = setInterval(function(){
          clock();
          var state = game().pushState(machineId);
          if(!anim && state.refillAt && Date.now()-state.refillAt >= engine().refillMs) refill(false);
        }, 1000);
      }
    });
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
