/* Render the current stage at print resolution using its actual layout and loaded art. */
(function(){
  'use strict';
  var game = window.ClawTown.game;
  var cloud = window.ClawCloud;
  var cardButton = document.getElementById('mrSaveCard');

  document.getElementById('mrInvite').addEventListener('click', async function(){
    var nickname = cloud.getNickname();
    if(!nickname){
      game.toast('닉네임으로 로그인하면 내 방 초대 링크를 만들 수 있어요!');
      cloud.open('login');
      return;
    }
    var url = 'https://haetsalgalpi.github.io/claw-town/?room=' + encodeURIComponent(nickname);
    var message = '귀여움이라는 게 숨긴다고 숨겨지는 것도 아니고.\n\n🧸 ' + nickname + '의 마이룸 구경하기\n' + url;
    try {
      await navigator.clipboard.writeText(message);
      game.toast('초대 링크를 복사했어요!');
    } catch(e){
      window.prompt('아래 초대 문구를 복사해 주세요.', message);
    }
  });

  function loadImage(url){
    var img = new Image();
    img.src = url;
    return img.decode().then(function(){ return img; });
  }

  /* 13번째 방 효과(room_fx)가 장착돼 있으면 저장 카드에도 같은 효과를 한 장에 담는다.
     화면의 CSS 애니메이션은 캔버스로 따라오지 않으므로, 같은 결의 입자를 그려 넣는다. */
  function roomFx(){
    var it = MyRoomData.itemById(MyRoom.state.layout && MyRoom.state.layout.room_fx);
    return it && it.kind === 'fx' ? it : null;
  }
  function seedRnd(seed){
    return function(){ seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  }
  function drawSnow(ctx, w, h){
    var rnd = seedRnd(20261213);           /* 매번 같은 자리 — 카드를 다시 만들어도 결과가 같다 */
    for(var i = 0; i < 80; i++){
      var x = rnd() * w, y = rnd() * h;
      var r = w * (0.0035 + rnd() * 0.009);
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,255,255,' + (0.30 + rnd() * 0.55).toFixed(2) + ')';
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  /* 유성우 — 오른쪽 위에서 왼쪽 아래로 흐르는 금빛·연보라 별똥별 + 잔별 */
  function drawMeteors(ctx, w, h){
    var rnd = seedRnd(20261213);
    var i, x, y, len, tailX, tailY, grad, pale;
    for(i = 0; i < 4; i++){
      x = w * (0.50 + rnd() * 0.46);
      y = h * (0.04 + rnd() * 0.34);
      len = w * (0.15 + rnd() * 0.11);
      pale = i % 3 === 2;
      tailX = x + len * Math.cos(0.62);
      tailY = y - len * Math.sin(0.62);
      grad = ctx.createLinearGradient(tailX, tailY, x, y);
      grad.addColorStop(0, pale ? 'rgba(210,200,255,0)' : 'rgba(255,226,150,0)');
      grad.addColorStop(0.55, pale ? 'rgba(218,210,255,0.45)' : 'rgba(255,232,170,0.45)');
      grad.addColorStop(1, pale ? 'rgba(250,247,255,0.95)' : 'rgba(255,250,232,0.95)');
      ctx.save();
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(1.4, w * 0.0035);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tailX, tailY); ctx.lineTo(x, y); ctx.stroke();
      var g2 = ctx.createRadialGradient(x, y, 0, x, y, w * 0.018);
      g2.addColorStop(0, pale ? 'rgba(255,255,255,0.95)' : 'rgba(255,250,225,0.95)');
      g2.addColorStop(1, 'rgba(255,230,160,0)');
      ctx.fillStyle = g2;
      ctx.beginPath(); ctx.arc(x, y, w * 0.018, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    for(i = 0; i < 34; i++){
      x = rnd() * w; y = rnd() * h;
      var r = w * (0.0018 + rnd() * 0.004);
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,244,205,' + (0.35 + rnd() * 0.55).toFixed(2) + ')';
      ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  /* 연습실 스탠드 조명 — 양쪽 가장자리의 크림빛 + 종이 하트(정지 상태) */
  function drawRehearsal(ctx, w, h, night, heart){
    var rnd = seedRnd(20270201);
    [0, 1].forEach(function(side){
      ctx.save();
      ctx.translate(side * w, h * .22); ctx.scale(w * .46, h * .78);
      var g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, 'rgba(255,240,205,' + (night ? .4 : .5) + ')'); g.addColorStop(1, 'rgba(255,236,196,0)');
      ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    });
    for(var i = 0; i < 6; i++){
      var s = w * (.034 + rnd() * .02);
      ctx.save();
      ctx.translate(w * (i + .2 + rnd() * .6) / 6, h * (.08 + rnd() * .8)); ctx.rotate(rnd() * .8 - .4);
      ctx.drawImage(heart, -s / 2, -s / 2, s, s * heart.height / heart.width);
      ctx.restore();
    }
  }

  /* 스테인드글라스 빛무리 — 방에 비치는 네 겹 가운데 한 겹을 같은 세기로 그린다(정지 상태) */
  function drawStained(ctx, w, h, img, layer){
    var glow = layer.matches('.glow') ? 1 : 0, floor = layer.matches('.floor') ? 1 : 0;
    var iw = img.width / 2, ih = img.height / 2;
    ctx.save();
    ctx.globalCompositeOperation = glow ? 'screen' : 'multiply';
    ctx.globalAlpha = Number(getComputedStyle(layer).getPropertyValue('--o')) || 0;
    ctx.drawImage(img, floor * iw, glow * ih, iw, ih, 0, 0, w, h);
    ctx.restore();
  }

  async function drawStage(ctx, stage){
    var layers = Array.from(stage.children).sort(function(a,b){
      return Number(getComputedStyle(a).zIndex) - Number(getComputedStyle(b).zIndex);
    });
    var photos = new Map();
    var jobs = [];
    layers.forEach(function(layer){
      var url = getComputedStyle(layer).backgroundImage.match(/^url\("(.*)"\)$/);
      if(url) jobs.push(loadImage(url[1]).then(function(img){ photos.set(layer,img); }));
    });
    stage.querySelectorAll('img').forEach(function(img){ jobs.push(img.decode()); });
    /* 진열 인형 — 화면의 132px 썸네일 대신 원본 그림으로 다시 그려 카드에서도 또렷하게 */
    var plushDoll = new Map();
    stage.querySelectorAll('[data-plush]').forEach(function(node){
      var slot = node.dataset.plush.split(':');
      var id = (MyRoom.state.plush[slot[0]] || [])[slot[1]];
      var doll = game.dollById(id);
      var cv = node.querySelector('canvas');
      if(!doll) return;
      if(cv) plushDoll.set(cv, doll.id);
      if(doll.img) jobs.push(loadImage(doll.img));
    });
    await Promise.all(jobs);
    if(!stage.offsetWidth || layers.some(function(layer){ return layer.parentNode !== stage; }))
      throw new Error('Room changed during export');
    // Keep the original furniture composition in the printable card on every viewport.
    var frame = stage.querySelector('.mr-layer').getBoundingClientRect();
    var originX = frame.left, originY = frame.top;
    var night = stage.classList.contains('night');
    ctx.save();
    ctx.scale(832/frame.width,832/frame.width);
    ctx.beginPath(); ctx.rect(0,0,frame.width,frame.height); ctx.clip();
    function rect(node){
      var r = node.getBoundingClientRect();
      return {x:r.left-originX,y:r.top-originY,w:r.width,h:r.height};
    }
    function glow(node,glass){
      var r = rect(node);
      ctx.save();
      ctx.translate(r.x,r.y); ctx.scale(r.w,r.h);
      ctx.beginPath(); ctx.ellipse(.5,.5,.5,.5,0,0,2*Math.PI); ctx.clip();
      var x = glass ? .28 : .5, y = glass ? .18 : .5;
      var g = ctx.createRadialGradient(x,y,0,x,y,.53);
      g.addColorStop(0,glass ? 'rgba(255,255,255,.45)' : 'rgba(255,233,170,.8)');
      g.addColorStop(1,'transparent');
      ctx.fillStyle=g; ctx.fillRect(0,0,1,1); ctx.restore();
    }
    layers.forEach(function(layer){
      var r = rect(layer), css = getComputedStyle(layer);
      if(layer.matches('.mr-wall,.mr-floor')){
        ctx.save();
        ctx.beginPath(); ctx.rect(r.x,r.y,r.w,r.h); ctx.clip();
        ctx.fillStyle=css.backgroundColor; ctx.fillRect(r.x,r.y,r.w,r.h);
        var img = photos.get(layer);
        if(img){
          var scale=Math.max(r.w/img.width,r.h/img.height);
          if(css.backgroundBlendMode==='multiply') ctx.globalCompositeOperation='multiply';
          ctx.filter=css.filter;
          ctx.drawImage(img,r.x+(r.w-img.width*scale)/2,r.y,img.width*scale,img.height*scale);
        }
        ctx.restore();
      } else if(layer.matches('.mr-stained')){
        if(photos.get(layer)) drawStained(ctx, frame.width, frame.height, photos.get(layer), layer);
      } else if(layer.matches('.mr-shade') && r.h){
        var grad=ctx.createLinearGradient(0,r.y,0,r.y+r.h);
        grad.addColorStop(0,night?'rgba(25,12,45,.4)':'rgba(120,72,54,.28)');
        grad.addColorStop(1,'transparent'); ctx.fillStyle=grad; ctx.fillRect(r.x,r.y,r.w,r.h);
      } else if(layer.matches('.mr-glass,.mr-nightglow')){
        glow(layer,layer.matches('.mr-glass'));
      } else {
        layer.querySelectorAll('img,canvas,.mr-lampglow').forEach(function(node){
          if(node.matches('.mr-lampglow')){ glow(node,false); return; }
          var box=rect(node);
          if(plushDoll.has(node)){
            var sharp=game.makeThumb(plushDoll.get(node),512);
            ctx.drawImage(sharp,box.x,box.y,box.w,box.h);
            return;
          }
          if(node.closest('.mr-window')){
            var fit=Math.min(box.w/node.naturalWidth,box.h/node.naturalHeight);
            var w=node.naturalWidth*fit,h=node.naturalHeight*fit;
            box.x+=(box.w-w)/2; box.y+=box.h-h; box.w=w; box.h=h;
          }
          ctx.save(); ctx.filter=getComputedStyle(node).filter;
          ctx.drawImage(node,box.x,box.y,box.w,box.h); ctx.restore();
        });
      }
    });
    if(roomFx()){
      var fx = roomFx();
      if(fx.effect === 'snow') drawSnow(ctx, frame.width, frame.height);
      else if(fx.effect === 'meteor') drawMeteors(ctx, frame.width, frame.height);
      else if(fx.effect === 'rehearsal') drawRehearsal(ctx, frame.width, frame.height, night, await loadImage('assets/myroom/cfr_room_fx_heart.webp'));
    }
    ctx.restore();
  }

  function themeLabel(){
    var themes = new Set();
    Object.values(MyRoom.state.layout).forEach(function(id){
      var item = MyRoomData.itemById(id);
      /* 방 효과(kind:'fx')는 인테리어 테마가 아니다 — 테마 이름에 섞이지 않게 */
      if(item && item.kind !== 'fx') themes.add(item.theme);
    });
    var theme = themes.size===1 && MyRoomData.themeById(Array.from(themes)[0]);
    return theme ? theme.name : '믹스 인테리어';
  }

  cardButton.addEventListener('click',async function(){
    if(cardButton.disabled) return;
    cardButton.disabled=true;
    try {
      var canvas=document.createElement('canvas');
      canvas.width=900; canvas.height=1125;
      var ctx=canvas.getContext('2d'), nickname=cloud.getNickname();
      var likesReady=cloud.ownRoomLikes(), theme=themeLabel();
      var paper=ctx.createLinearGradient(0,0,900,1125);
      paper.addColorStop(0,'#fff6e9'); paper.addColorStop(.58,'#fce4ed'); paper.addColorStop(1,'#e5ddf6');
      ctx.fillStyle=paper; ctx.fillRect(0,0,900,1125);
      ctx.fillStyle='#563e53'; ctx.textAlign='center'; ctx.font='bold 49px sans-serif';
      ctx.fillText(nickname?'🏠 '+nickname+'님의 마이룸':'🏠 나만의 마이룸',450,118,820);
      ctx.save(); ctx.translate(34,240);
      await drawStage(ctx,document.getElementById('mrStageMain')); ctx.restore();
      var likes=await likesReady;
      ctx.font='30px sans-serif'; ctx.fillText(theme+'   ·   ❤️ '+(likes==null?'—':likes.toLocaleString('ko-KR')),450,183,820);
      ctx.font='25px sans-serif'; ctx.fillText('클로 타운 · haetsalgalpi.github.io/claw-town',450,1048);
      var blob=await new Promise(function(resolve){canvas.toBlob(resolve,'image/png');});
      if(!blob) throw new Error('PNG export failed');
      var link=document.createElement('a'); link.href=URL.createObjectURL(blob); link.download='claw-town-myroom.png';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(function(){ URL.revokeObjectURL(link.href); },60000);
      game.toast('마이룸 자랑 카드를 저장했어요!');
    } catch(e){ game.toast('카드를 저장하지 못했어요. 마이룸에서 다시 시도해 주세요.'); }
    finally { cardButton.disabled=false; }
  });
})();
