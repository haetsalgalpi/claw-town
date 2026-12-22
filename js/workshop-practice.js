// Practice holdings are derived from the checkpoint. They never enter WorkshopCore.
(() => {
  const {game, storage} = ClawTown, C = WorkshopData;
  const bed = 'cozy_first_bed';
  const recipe = C.recipes[1], gems = 3;
  const [cotton, wood] = C.trades.find(([cost]) => cost.cotton && !cost.thread);
  const [button, gem] = C.trades.find(([,out]) => out.gem);
  const supplies = {...cotton, thread:3, button:button.button * gems};
  const steps = [
    [1,'hello',[
      ['default','어서 와. 리나에게 이야기는 들었어. 내가 파코야.','paco_01'],
      ['guide','이곳에서는 여러 가지 재료로 가구를 만들 수 있어.'],
      ['guide','말로 설명하는 것보다 직접 만들어 보는 게 좋겠지?']]],
    [2,'intro',[
      ['default','가구를 만들려면 여러 가지 재료가 필요해.'],
      ['guide','네 집에 있는 정원에서 식물을 키우면 필요한 재료를 얻을 수 있을 거야.'],
      ['gentle','정원 가꾸기가 처음이라면 옆집에 사는 에단에게 도움을 받아 봐. 식물에 대해서는 꽤 잘 아는 친구거든.']]],
    [3,'tradeIntro',[
      ['guide','정원에서 얻은 재료들은 가구 제작에 필요한 재료로 교환할 수 있어.'],
      ['guide','몽글솜은 목재로, 실타래는 페인트 같은 재료로 바꿀 수 있지.'],
      ['guide','그리고 별빛 단추는 아주 귀한 재료니까 사용하기 전에 잘 생각해 봐.']]],
    [3,'tradeMenu',0],[3,'wood'],[3,'gem'],
    [4,'drawIntro',[
      ['default','가구를 만들려면 재료뿐만 아니라 도안도 필요해.'],
      ['guide','별빛 보석을 사용하면 시즌 한정 도안을 뽑을 수 있어.'],
      ['guide','도안뿐만 아니라 제작 재료나 코인 같은 보상이 나오기도 하지.'],
      ['guide','이번에는 내가 준비한 보석으로 한번 뽑아 봐.']]],
    [4,'drawMenu',1],[4,'draw'],
    [4,'plan',[['guide','침대 도안이 나왔네. 편안하게 쉴 수 있는 공간부터 만들어 볼까?']]],
    [5,'craftIntro',[
      ['guide','도안을 얻었구나. 이제 필요한 재료를 확인해 봐.'],
      ['guide','도안과 재료가 모두 준비되면 가구를 만들 수 있어.']]],
    [5,'craftMenu',2],[5,'bed'],[5,'craft'],
    [5,'made',[['celebrate','제법 근사한 침대가 완성됐네! 첫 작품치고는 훌륭한데?']]],
    [6,'exchangeMenu',3],[6,'rates'],
    [6,'exchange',[
      ['guide','이미 가지고 있거나 필요 없는 도안은 도안 조각으로 바꿀 수 있어.'],
      ['guide','조각을 꾸준히 모으면 원하는 도안으로 교환할 수도 있지.'],
      ['guide','운이 조금 따라주지 않아도 가구를 완성할 방법은 있으니 걱정하지 마.']]],
    [7,'bye',[
      ['gentle','네 방에 놓아 봐. 직접 만든 가구라서 조금 더 애착이 갈 거야.'],
      ['default','계절마다 새로운 도안이 찾아오니까 가끔 들러 봐. 언제든 환영이야.']]],
  ];
  const owner = () => ClawCloud.account?.id ?? 'guest';
  const record = () => game.state.workshopTour?.owner === owner() ? game.state.workshopTour : null;
  const inside = () => !!document.querySelector('#screen-workshop.active');
  let review = null, ui, host;
  const current = () => review ?? record()?.index ?? 0;
  const active = () => inside() && !!steps[current()];
  function reconcile() {
    const rina = game.state.residentTour;
    if (rina?.done && rina.skipped && rina.skipGifts) MyRoom.absorbOwned(['citizen_certificate']);
    if (record()?.granted) MyRoom.absorbOwned([bed]);
  }
  function enter() {
    review = null;
    reconcile();
    syncSpeakTimer();
  }
  function replay(render) {
    review = 0;
    render();
    syncSpeakTimer();
  }
  function advance(index, skip = false) {
    if (!active() || index !== current()) return false;
    const next = skip ? steps.length : index + 1;
    if (review !== null) review = steps[next] ? next : null;
    else {
      const previous = game.state.workshopTour;
      const saved = storage.get('profile',{})?.workshopTour;
      if (saved?.owner === owner() && saved.index > index) {
        game.toast('다른 창에서 진행했어요. 새로고침해 주세요.');
        return false;
      }
      game.state.workshopTour = {owner:owner(), index:next, skipped:skip,
        granted:skip || !!record()?.granted || steps[index][1] === 'craft'};
      if (!game.writeProfile()) {
        game.state.workshopTour = previous;
        game.toast('진행을 저장하지 못했어요. 다시 시도해 주세요.');
        return false;
      }
      reconcile();
    }
    ui.render();
    syncSpeakTimer();
    return true;
  }
  function skip(index) {
    return confirm(review !== null ? '가이드를 닫을까?' : '공방 안내를 건너뛸까? 침대는 보관함에 지급돼.') && advance(index,true);
  }
  function speak() {
    if (!active() || !ui || NpcDialogue.busy || document.hidden ||
        document.querySelector('.modal[aria-hidden="false"],dialog[open]')) return;
    const index=current(), [number,key,lines]=steps[index];
    if (Array.isArray(lines)) NpcDialogue.show({...Paco.actor,onSkip:()=>skip(index)},
      'practice.'+key,lines,()=>advance(index));
  }
  /* 공방 연습/복습이 진행 중이고 화면이 보일 때만 180ms 폴링 — 다른 화면·숨김 탭에서는 멈춘다 */
  let speakTimer = 0;
  function syncSpeakTimer() {
    const want = active() && !document.hidden;
    if (want && !speakTimer) speakTimer = setInterval(speak, 180);
    else if (!want && speakTimer) { clearInterval(speakTimer); speakTimer = 0; }
  }
  document.addEventListener('claw:screen', syncSpeakTimer);
  document.addEventListener('visibilitychange', function () {
    syncSpeakTimer();
    if (active() && !document.hidden) speak();
  });
  syncSpeakTimer();
  function render(node, helpers) {
    if (!active()) return false;
    host=node;
    ui=helpers;
    syncSpeakTimer();
    const index=current(), [number,key,content]=steps[index];
    const {icons,tabs,img,amounts,grade,reveal}=ui;
    const furniture=MyRoomData.itemById(bed);
    const art='<img class="ws-icon" width="100" height="92" src="'+furniture.img+'" alt="">';
    const action=label=>'<button class="practice-action" data-practice="'+key+'">'+label+'</button>';
    let panel='';
    host.classList.remove('ws-home');
    host.innerHTML='<header><strong>공방 '+(review===null?'연습':'복습')+' · '+number+' / 7</strong><button class="practice-skip">건너뛰기</button></header>';
    host.querySelector('.practice-skip').onclick=()=>skip(index);
    if (Array.isArray(content)) return true;
    if (typeof content==='number') {
      host.insertAdjacentHTML('beforeend','<nav>'+tabs.map((t,i)=>{
        const label=img(icons[i],65)+t;
        return i===content ? action(label) : '<button disabled>'+label+'</button>';
      }).join('')+'</nav>');
    } else {
      switch(key) {
        case 'wood':
          panel='<h3>재료 교환</h3>'+amounts(supplies)+'<p>'+img('cotton')+amounts(cotton)+' → '+img('wood')+amounts(wood)+'</p>'+action('목재로 교환');
          break;
        case 'gem':
          panel='<h3>목재 '+wood.wood+'개 획득!</h3>단추는 보석, 코인, 제작 재료로 바꿀 수 있어.<p>'+img('button')+'단추 '+supplies.button+' → '+img('gem')+'보석 '+(gems*gem.gem)+'</p>'+action('별빛 보석으로 교환');
          break;
        case 'draw':
          panel=img('closed',116)+'<h3>침대 도안 확정</h3>'+action(img('gem')+'연습용 보석 '+gems+'개로 뽑기');
          break;
        case 'bed':
          panel=art+'<h3>'+furniture.name+'</h3>'+action(img('plan1')+'침대 도안 선택');
          break;
        case 'craft':
          panel=art+'<h3>'+furniture.name+'</h3>파코가 부족한 재료를 채워 줬어.<br>보유 / 필요 · 도안 1 / 1'+
          Object.entries(recipe).map(([k,n])=>'<div>'+img(k)+C.names[k]+' '+n+' / '+n+'</div>').join('')+
          action(MyRoom.state.owned[bed]?'제작 체험 · 이미 보유 중':'침대 제작');
          break;
        case 'rates':
          panel=img('piece',68)+'<h3>도안 교환</h3>도안 1장 분해 → 조각 획득<br>조각 교환 → 원하는 시즌 도안'+
          C.exchange.season.slice(1).map((n,i)=>'<p>'+grade(i+1)+' · 분해 +'+C.pieces[i+1]+' / 교환 '+n+'개</p>').join('')+action('교환 비용 확인');
      }
      host.insertAdjacentHTML('beforeend','<div class="ws-panel practice-panel">'+panel+'</div>');
    }
    const target=host.querySelector('.practice-action');
    target.onclick=()=>{
      if (!target.isConnected || !advance(index)) return;
      const gains={draw:{results:[{plan:bed}]},craft:{furniture:bed}}[key];
      if(gains) reveal({action:key,practice:true},gains);
    };
    return true;
  }
  window.WorkshopPractice={active,enter,reconcile,render,replay,bed};
})();
