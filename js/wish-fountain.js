(function(){
  'use strict';
  var Data = window.ClawWishData;
  var busy = '', timer = null, clockOffset = 0, opening = 0;
  function $(id){ return document.getElementById(id); }
  function game(){ return window.ClawTown.game; }
  function owner(){ var account = window.ClawCloud.account; return account ? account.id : null; }
  function state(){ return game().wishState(owner()); }
  function active(){ return $('screen-events').classList.contains('active') && !$('fountainPanel').hidden; }
  function now(){ return Date.now() + clockOffset; }
  function element(tag,className,label){
    var node = document.createElement(tag);
    if(className) node.className = className;
    if(label) node.textContent = label;
    return node;
  }
  function image(src,className){
    var img=element('img',className);
    img.src=src;
    img.alt='';
    img.decoding='async';
    return img;
  }
  function rewardInfo(r,conceal){
    if(r.type === 'coin') return {name:r.amount.toLocaleString('ko-KR')+'코인',img:'assets/ui/wish_coin.png'};
    if(r.type === 'dia') return {name:'다이아 '+(r.label||r.amount)+'개',img:'assets/ui/currency/diamond.png'};
    if(r.type === 'resetTicket') return {name:'초기화 티켓 '+r.amount+'장'};
    /* 공방 재료 · 정원 씨앗 — 공방 재료 보관함과 정원 씨앗 상점에 그대로 들어간다 */
    if(r.type === 'mat'){
      var mat=Data.materialByKey(r.key);
      return mat ? {name:mat.name+' '+r.amount+'개',img:mat.img} : {name:'공방 재료 '+r.amount+'개'};
    }
    if(r.type === 'seed'){
      var seed=Data.seedByKey(r.key);
      return seed ? {name:seed.name+' '+r.amount+'개',img:seed.img} : {name:'정원 씨앗 '+r.amount+'개'};
    }
    var item={doll:Data.dolls,furniture:Data.furniture,title:Data.titles}[r.type].find(function(entry){return entry.id===r.id;});
    if(conceal && item.grade==='secret') return {name:'시크릿 인형'};
    return {name:item.name,img:r.type==='title' ? 'assets/titles/'+item.icon : item.img};
  }
  function rewardLine(rewards,conceal){
    var row=element('span','wish-rewards');
    rewards.forEach(function(reward){
      var info=rewardInfo(reward,conceal);
      var item=element('span','wish-reward');
      item.appendChild(info.img ? image(info.img,'wish-thumb') : element('span','wish-ticket',reward.type==='resetTicket' ? '🎟️' : '✦'));
      item.appendChild(element('span','',info.name));
      row.appendChild(item);
    });
    return row;
  }
  function updateBadge(){
    var current = state();
    var available = !current.lastWishDate || current.lastWishDate < Data.date(now());
    $('fountainRewardBadge').hidden = !available && !Data.ready(current).length && !(window.ClawAttend && window.ClawAttend.ready());
  }
  function updateClock(){
    var t=now(), current=state(), done=!!(current.lastWishDate && current.lastWishDate>=Data.date(t));
    var btn=$('wishMake');
    btn.disabled=!!busy || done;
    $('wishMakeLabel').textContent=busy==='wish' ? '소원을 전하는 중…' : done ? '오늘의 소원 완료' : '소원 빌기 · 무료';
    $('wishPrompt').textContent=done ? '오늘의 소원이 별빛에 닿았어요.' : '오늘은 어떤 소원을 빌까?';
    var remaining=Math.max(0,Math.ceil((Data.midnight(t)-t)/1000));
    var hh=String(Math.floor(remaining/3600)).padStart(2,'0');
    var mm=String(Math.floor(remaining%3600/60)).padStart(2,'0');
    var ss=String(remaining%60).padStart(2,'0');
    $('wishReset').textContent=done ? '다음 소원까지 '+hh+':'+mm+':'+ss+' · 한국 시간 기준' : '하루에 한 번, 한국 시간 자정에 다시 열려요.';
  }
  function render(reveal){
    updateBadge();
    if(!active()) return;
    updateClock();
    var current=state(), count=current.totalWishes, steps=Data.milestones;
    var index=steps.findIndex(function(m){return m.count>count;});
    $('wishTotal').textContent=count.toLocaleString('ko-KR')+'회';
    $('wishNext').replaceChildren();
    if(index<0){
      $('wishNext').appendChild(element('p','','모든 누적 소원 보상을 달성했어요!'));
    } else {
      var target=steps[index], from=index ? steps[index-1].count : 0;
      $('wishNext').appendChild(element('p','','다음 보상까지 '+(target.count-count)+'회 남았어요!'));
      var progress=element('progress','wish-progress');
      progress.max=target.count-from;progress.value=count-from;
      progress.setAttribute('aria-label',count+'/'+target.count+'회');
      $('wishNext').appendChild(progress);
      $('wishNext').appendChild(element('small','',count+' / '+target.count+'회'));
      $('wishNext').appendChild(rewardLine(target.rewards,true));
    }
    var pending=Data.ready(current);
    var batch=$('wishClaimAll');
    batch.hidden=!pending.length;
    batch.disabled=!!busy;
    var list=$('wishMilestones'), position=list.scrollTop, focus=null;
    list.replaceChildren();
    steps.forEach(function(m){
      var claimed=current.claimedMilestones.includes(m.id), eligible=count>=m.count && !claimed;
      var row=element('li','wish-step'+(eligible ? ' ready' : ''));
      row.appendChild(element('b','wish-count',m.count+'회'));
      row.appendChild(rewardLine(m.rewards,!claimed && !eligible));
      if(eligible){
        var btn=element('button','mini','받기');
        btn.type='button';btn.disabled=!!busy;
        btn.setAttribute('aria-label',m.count+'회 보상 받기');
        btn.addEventListener('click',function(){ request('claim',m.id); });
        row.appendChild(btn);
      } else row.appendChild(element('small','wish-step-state',claimed ? '✓ 수령 완료' : count+'/'+m.count));
      if(!focus && (eligible || (!pending.length && index>=0 && m===steps[index]))) focus=row;
      list.appendChild(row);
    });
    list.scrollTop=reveal && focus ? focus.offsetTop : position;
  }
  function popup(reward,total,bonus){
    game().openModal('<div class="wish-popup"></div>');
    var body=$('modalBody').querySelector('.wish-popup');
    body.appendChild(element('h2','','소원이 이루어졌어요!'));
    body.appendChild(rewardLine([reward],false));
    if(bonus > 0) body.appendChild(element('p','wish-fx','✨ 가구 효과 · 코인 +' + bonus + ' 더 받았어요'));
    body.appendChild(element('p','','오늘도 행운이 함께하기를!'));
    if(Data.milestones.some(function(m){return m.count===total;})){
      body.appendChild(element('p','','누적 '+total+'회 달성! 새로운 보상을 받을 수 있어요.'));
    }
    var ok=element('button','btn primary','확인');
    ok.type='button';ok.addEventListener('click',game().closeModal);
    body.appendChild(ok);
    ok.focus();
  }
  function validReward(reward){
    return !!reward && Data.dailyFor(owner()).some(function(r){
      return r.type===reward.type && r.amount===reward.amount && (r.key||null)===(reward.key||null);
    });
  }
  /* 오늘의 소원 확률표 — 표(Data.dailyFor)에서 그대로 그리므로 서버 확률과 어긋날 수 없다 */
  function renderOdds(){
    var box=$('wishOdds');
    if(!box) return;
    var table=Data.dailyFor(owner()), rows=element('div','wish-odds-list');
    function total(type){ return table.reduce(function(a,r){ return a+(r.type===type ? r.weight : 0); },0); }
    var dia=total('dia'), hint=document.querySelector('.wish-odds-hint');
    if(hint && Data.dailyFor(true)!==Data.daily) hint.textContent='코인 '+total('coin')+'% · 티켓 '+total('resetTicket')+'% · 공방 재료 '+total('mat')+'% · 정원 씨앗 '+total('seed')+'%'+(dia ? ' · 다이아 '+dia+'%' : '');
    /* 다이아는 한 줄로 묶는다 — 1~5개가 모두 같은 확률 */
    if(dia) table=table.filter(function(r){ return r.type!=='dia'; }).concat([{type:'dia',label:'1~5',weight:dia}]);
    table.slice().sort(function(a,b){ return b.weight-a.weight; }).forEach(function(r){
      var info=rewardInfo(r,false);
      var item=element('span','wish-odds-row');
      item.appendChild(info.img ? image(info.img,'wish-thumb') : element('span','wish-ticket',r.type==='resetTicket' ? '🎟️' : '✦'));
      item.appendChild(element('span','',info.name));
      item.appendChild(element('b','wish-odds-pct',r.weight+'%'));
      rows.appendChild(item);
    });
    box.replaceChildren(rows);
  }
  /* ✨ 가구 효과 04 — 소원의 분수 코인 보상 증가(%)
     서버가 코인을 넣어 주는 로그인 유저도, 기기에만 기록하는 게스트도 같은 규칙이 되도록
     보너스만 이 기기에서 한 번 더 얹고 바로 저장한다(장착 0개면 아무 것도 하지 않는다). */
  function coinBonus(reward){
    if(!reward || reward.type !== 'coin') return 0;
    var c = window.FurnitureFX && window.FurnitureFX.current ? window.FurnitureFX.current() : null;
    if(!c || !c.any()) return 0;
    var p = c.up('04');
    var add = p ? Math.round((Number(reward.amount) || 0) * p / 100) : 0;
    if(add > 0 && game().earnCoins) game().earnCoins(add);
    return add > 0 ? add : 0;
  }
  function wallet(){
    var s=game().state;
    return {coins:s.coins,tickets:s.tickets,got:Object.assign({},s.got),stock:Object.assign({},s.workshop && s.workshop.stock)};
  }
  function gain(a,b){
    var out={};
    Object.keys(b).forEach(function(k){ var d=(Number(b[k]) || 0)-(Number(a[k]) || 0); if(d) out[k]=d; });
    return out;
  }
  function storeResponse(r,account){
    if(!r || !r.state || typeof r.state!=='object') return null;
    var updated=Data.normalize(r.state), old=game().wishState(account), before=wallet();
    if(!updated || !game().applyWishState(updated,account)) return null;
    /* 🔒 서버가 소원 지급과 함께 올린 save_seq 를 받아 둔다. 다른 기기가 먼저 저장했으면 받지 않고 다음 저장에서 합친다 */
    if(account && typeof r.save_seq === 'number' && window.ClawCloud && window.ClawCloud.applyGrant){
      var after=wallet(), granted=updated.totalWishes>old.totalWishes || updated.claimedMilestones.length>old.claimedMilestones.length;
      window.ClawCloud.applyGrant({save_seq:r.save_seq},{coins:after.coins-before.coins,tickets:after.tickets-before.tickets,
        stock:gain(before.stock,after.stock),got:gain(before.got,after.got)},granted ? 1 : 0);
    }
    if(account && typeof r.dia === 'number' && window.ClawTools) window.ClawTools.dia=r.dia;
    if(account && Number.isFinite(r.serverNow)) clockOffset=r.serverNow-Date.now();
    return updated;
  }
  function localMutation(action,id){
    function mutate(){
      game().reconcileGuestWish();
      var current=game().wishState(null);
      var result=action==='wish' ? Data.localWish(current,Date.now(),Math.random()) : Data.localClaim(current,id);
      if(!result) return {ok:false,error:action==='wish'?'오늘의 소원을 이미 빌었어요.':'받을 수 있는 보상이 없어요.'};
      return result;
    }
    function commit(){
      var r=mutate();
      if(r.ok===false) return r;
      return storeResponse(r,null) ? Object.assign({committed:true},r) : {ok:false,error:'기기에 보상을 저장하지 못했어요.'};
    }
    return navigator.locks ? navigator.locks.request('claw-town-guest-wish',commit) : Promise.resolve().then(commit);
  }
  async function request(action,id){
    if(busy) return;
    var account=owner(), epoch=opening;
    busy=action;
    render(false);
    try {
      var r=account ? await window.ClawCloud.fountainRequest(action,id) : await localMutation(action,id);
      if(owner()!==account) return;
      var updated=r.committed ? r.state : storeResponse(r,account);
      if(r.ok===false || !updated){
        if(active()) game().toast(r.error || '보상을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.');
        return;
      }
      if(action==='wish' && validReward(r.reward) && active() && epoch===opening){
        var bonus = coinBonus(r.reward);
        var reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if(!reduced){
          $('wishHero').classList.add('wishing');
          await new Promise(function(resolve){setTimeout(resolve,1650);});
        }
        if(active() && epoch===opening) popup(r.reward,updated.totalWishes,bonus);
      } else if(action==='claim' && active()) {
        game().toast('누적 소원 보상을 받았어요!');
      }
    } catch(e){
      if(active()) game().toast('연결을 확인한 뒤 다시 시도해 주세요.');
    } finally {
      $('wishHero').classList.remove('wishing');
      busy='';
      render(false);
    }
  }
  async function load(){
    var account=owner(), epoch=opening;
    if(!account){ game().reconcileGuestWish(); render(true);return; }
    if(busy){render(true);return;}
    busy='status';
    render(true);
    try{
      var r=await window.ClawCloud.fountainRequest('status');
      if(owner()!==account) return;
      if((r.ok===false || !storeResponse(r,account)) && active() && opening===epoch) game().toast('소원 기록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      busy='';
      render(true);
    }
  }
  function selectPanel(button){
    const fountain = button === $('fountainTab');
    $('fountainPanel').hidden = !fountain;
    $('seasonPanel').hidden = fountain;
    $('fountainTab').setAttribute('aria-pressed',String(fountain));
    $('seasonTab').setAttribute('aria-pressed',String(!fountain));
    $('screen-events').scrollTop = 0;
    opening++;
    clearInterval(timer);
    if(active()){
      load();
      timer=setInterval(updateClock,1000);
    }
  }
  function init(){
    renderOdds();
    document.querySelectorAll('.event-tabs button').forEach(function(button){
      button.addEventListener('click',function(){
        if(button.getAttribute('aria-pressed') !== 'true') selectPanel(button);
      });
    });
    $('wishMake').addEventListener('click',function(){request('wish');});
    $('wishClaimAll').addEventListener('click',function(){request('claim');});
    document.addEventListener('claw:screen',function(e){
      if(e.detail.name==='events') selectPanel($('fountainTab'));
      else { opening++; clearInterval(timer); updateBadge(); }
    });
    window.ClawCloud.onChange(function(){ clockOffset=0; renderOdds(); if(active()) load();else updateBadge(); });
    document.addEventListener('visibilitychange', updateBadge);
    setInterval(updateBadge, 60000);
    updateBadge();
  }

  window.ClawFountain={state:state,hasWishedToday:function(){return !busy && state().lastWishDate>=Data.date(now());},updateBadge:updateBadge,ownsFurniture:function(id){
    return Data.awards(state(),'furniture').some(function(r){return r.id===id;});
  }};
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init);
  else init();
})();
