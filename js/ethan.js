// 에단(21) · 식물 관찰 일지를 쓰는 옆집 청년
(() => {
  const actor = {id:'ethan', name:'에단', portrait:pose=>'assets/ethan/ethan_'+pose+'.png?v=Ethan2'};
  const lines = (pose,...texts) => texts.map(text=>[pose,text]);
  const steps = [
    null,
    [['default','안녕하세요! 얼마 전에 이사 오신 분이죠? 저는 옆집에 사는 에단이라고 해요.','ethan_01']],
    lines('shy','정원을 가꾸려고 하시나 봐요.','괜찮으시다면 제가 조금 도와드릴까요?'),
    [['gift','마침 남는 씨앗이 있어서 가져왔어요. 부담 갖지 말고 받아 주세요.','ethan_02']],
    lines('default','먼저 씨앗을 골라서 빈 밭에 심어 보세요.','어떤 꽃이 피어날지 저도 궁금하네요.'),
    lines('default','물도 한번 줘 볼까요?','이곳의 식물은 물을 주면 훨씬 빠르게 자라거든요.','물을 주지 않아도 자라지만, 한 번만 물을 주면 꽃이 필 때까지 성장 속도가 빨라져요.'),
    [['happy','어라? 벌써 꽃이 피었네요! 첫 재배부터 성공이라니, 소질 있으신데요?','ethan_03']],
    lines('default','다 자란 식물을 수확하면 신비로운 재료를 얻을 수 있어요.','파코 씨가 아주 좋아하는 재료들이죠.','공방에 가져가면 멋진 가구를 만드는 데 사용할 수 있답니다.'),
    lines('default','어떤 식물을 키웠는지 도감에서 확인할 수 있어요.','저도 작은 수첩에 하나씩 기록하고 있답니다.','아직 만나 보지 못한 식물이 많아서, 정원을 가꾸는 일이 더 즐거워요.'),
    [['thinking','정원을 더 풍성하게 가꾸고 싶다면 밭을 넓혀 보세요.'],
      ...lines('default','물뿌리개를 강화하면 식물도 더 빠르게 자랄 거예요.'),
      ['default','물론 서두르지 않으셔도 괜찮아요. 천천히 가꾸는 것도 정원의 즐거움이니까요.','ethan_04']],
    [['shy','그럼 저는 이만 가 볼게요.'],
      ['shy','궁금한 게 생기면 언제든 편하게 물어보세요.','ethan_05'],
      ['shy','이웃이잖아요, 우리.']]
  ];
  const events = {
    first_secret_plant:[['surprised','잠깐만요… 이 꽃, 정말 직접 키우신 거예요? 저도 실제로 보는 건 처음이에요!','ethan_06'],['happy','오늘은 제 수첩에도 특별한 기록을 남겨야겠네요.']],
    all_plots_unlocked:[['happy','처음엔 작은 정원이었는데, 어느새 이렇게 넓어졌네요.','ethan_07'],['happy','이제 어떤 꽃으로 가득 채워질지 정말 기대돼요.']],
    watering_can_max:[['happy','이제 정원 가꾸기는 저보다 더 잘하시는 것 같은데요?','ethan_08'],['shy','다음에는 제가 배우러 와야겠어요.']],
    plant_dex_50:[['shy','벌써 이렇게 많은 식물을 만나셨네요. 혹시 나중에 저랑 식물 관찰 기록을 비교해 보실래요?','ethan_09']],
    plant_dex_100:[['default','처음 씨앗을 건네 드렸던 날이 생각나네요.'],...lines('happy','그동안 정말 정성스럽게 가꾸셨군요.'),['happy','이렇게 멋진 정원을 만드실 줄은 몰랐어요. 옆에서 함께 지켜볼 수 있어서 저도 참 기뻐요.','ethan_10']]
  };
  const $ = s=>document.querySelector(s);
  const screen = $('#screen-garden');
  const panel = document.createElement('aside');
  panel.id='ethanGuide';
  panel.hidden=true;
  panel.innerHTML='<span></span><button id="egAction"></button><button id="egSkip">건너뛰기</button>';
  screen.append(panel);
  const game=ClawTown.game;
  const inside=()=>screen.classList.contains('active');
  const state=()=>ClawGarden.garden();
  const active=()=>inside() && !state().tour?.completed;
  function advance(t,step) {
    t.step=t.currentStep=step;
    t.action=false;
    t.line=0;
    if(step>10) t.done=t.completed=true;
  }
  function grant(g,t) {
    if(t.seedGiftClaimed) return;
    g.seeds[1]=(g.seeds[1]||0)+3;
    t.granted=t.seedGiftClaimed=true;
  }
  function commit(g,fn) {
    if(g!==state()) return false;
    const old=structuredClone(g);
    fn(g.tour);
    if(!ClawGarden.save()){
      game.state.garden=old;
      game.toast('저장할 수 없어요. 다른 창의 진행 상태를 확인해 주세요.');
      return false;
    }
    if(!old.tour?.seedGiftClaimed && g.tour.seedGiftClaimed) window.ClawCloud?.pushSave?.();
    return true;
  }
  function skip(){
    const g=state();
    if(!active() || !commit(g,t=>{
      grant(g,t);
      t.skipped=true;
      advance(t,11);
    })) return false;
    clean();
    ClawGarden.render();
    return true;
  }
  $('#egSkip').onclick=skip;
  function clean(){
    panel.hidden=true;
    document.querySelectorAll('.eg-focus').forEach(el=>el.classList.remove('eg-focus'));
    screen.querySelectorAll('[data-eg-block]').forEach(el=>{el.inert=false;delete el.dataset.egBlock});
  }
  function highlight(selector){
    screen.querySelectorAll(selector).forEach(el=>el.classList.add('eg-focus'));
  }
  function action(t){
    let hint='', target='', button='', run;
    const g=state(), i=t.tutorialPlotId;
    const plot=n=>'[data-plot="'+n+'"]';
    switch(t.currentStep){
      case 3:
        button='일반 씨앗 3개 받기';
        run=()=>commit(g,t=>{grant(g,t);advance(t,4)});
        break;
      case 4:{
        const free=g.plots.slice(0,g.unlocked).findIndex(p=>!p);
        if(free<0){
          hint='빈 밭이 생기면 이어갈게요. 다 핀 꽃을 수확해 주세요.';
          target='.gd-bloomed,.gd-planted';
        }else if(!t.selected){
          button='일반 씨앗 선택 · '+g.seeds[1]+'개';
          run=()=>commit(g,t=>t.selected=true);
        }else{
          hint='빈 밭을 눌러 심어 주세요';
          target=plot(free);
        }
        break;
      }
      case 5: hint='심은 밭에 물을 주세요';target=plot(i);break;
      case 7: hint='꽃을 눌러 수확해 주세요';target=plot(i);break;
      case 8: hint='정원 도감을 열어 보세요';target='#gdDexBtn';break;
      case 9:
        hint='밭 확장 · 물뿌리개 강화 · 씨앗 상점';
        target='[data-locked="1"],#gdCanUp,#gdShopBtn';
        button='확인';
        run=()=>commit(g,t=>advance(t,10));
    }
    if(target) highlight(target);
    screen.querySelectorAll('button:not(#ethanGuide button):not(.gd-back)').forEach(el=>{
      if(!el.matches('.eg-focus') || t.currentStep===9) {
        el.inert=true;el.dataset.egBlock='';
      }
    });
    panel.hidden=false;
    panel.querySelector('span').textContent=t.currentStep+' / 10 · '+hint;
    const btn=$('#egAction');
    btn.hidden=!button;
    btn.textContent=button;
    btn.onclick=run && (()=>{btn.onclick=null;run();pump()});
  }
  function special(g) {
    const found=GardenData.PLANTS.filter(p=>g.dex[p.id]);
    const reached={
      first_secret_plant:found.some(p=>p.grade==='secret'),
      all_plots_unlocked:g.unlocked>=9,
      watering_can_max:g.can>=10,
      plant_dex_50:found.length>=12,
      plant_dex_100:found.length>=24
    };
    const key=Object.keys(events).find(k=>reached[k]&&!g.tour.events[k]);
    if(key) NpcDialogue.show(actor,key,events[key],()=>commit(g,t=>t.events[key]=true));
  }
  function pump(){
    if(!inside() || document.hidden || NpcDialogue.busy || $('dialog[open],.modal[aria-hidden="false"]')) return;
    const g=state();
    if(!g.tour?.started && !commit(g,old=>{
      const done=!!old?.done;
      const step=done?11:old?.granted?4:1;
      g.tour={started:true,currentStep:step,step,done,completed:done,skipped:!!old?.skipped,
        granted:!!old?.granted,seedGiftClaimed:!!old?.granted,events:{}};
    })) return;
    const t=g.tour;
    t.events ||= {};
    if(t.completed){
      if(!panel.hidden) clean();
      return special(g);
    }
    clean();
    const p=g.plots[t.tutorialPlotId], step=t.currentStep;
    if(step>=5 && step<=7 && (!p || !p.mentored)){
      commit(g,t=>advance(t,8));return;
    }
    if(step===5 && (p.registered || p.wateredAt)){
      if(p.registered) commit(g,t=>{t.firstBloomCompleted=true;advance(t,6)});
      else {
        panel.hidden=false;
        panel.querySelector('span').textContent='5 / 10 · 이미 물을 줬어요. 개화를 기다려 주세요.';
        $('#egAction').hidden=true;
      }
      return;
    }
    if(step===4 && t.firstPlantCompleted){
      commit(g,t=>advance(t,p?.mentored?5:8));return;
    }
    if(step===4 && !g.seeds[1]){commit(g,t=>advance(t,8));return}
    if(t.action) return action(t);
    const offset=t.line||0;
    NpcDialogue.show({...actor,onSkip:skip,
      onLine:index=>{
        const line=offset+index;
        if(line!==t.line && index) commit(g,t=>t.line=line);
        if(step===9) {
          clean();
          highlight(['[data-locked="1"]','#gdCanUp','#gdShopBtn'][line]);
        }
      },
      nextLabel:step===10?'마치기 ♥':'다음 ▶'
    },'garden'+step,steps[step].slice(offset),()=>commit(g,t=>{
      if([3,4,5,7,8,9].includes(step)) t.action=true;
      else advance(t,step+1);
    }));
  }
  $('#gdDexSheet').addEventListener('close',()=>{
    if(active() && state().tour?.currentStep===8) commit(state(),t=>{t.plantDexViewed=true;advance(t,9)});
  });
  document.addEventListener('claw:screen',()=>{clean();if(inside())queueMicrotask(pump);else NpcDialogue.cancel("ethan");syncEthanPoll()});
  document.addEventListener('click',e=>{
    if(!inside() || !screen.contains(e.target) || !active())return;
    const t=state().tour, btn=e.target.closest('button');
    if(btn?.closest('#ethanGuide') || btn?.matches('.gd-back'))return;
    if(!t?.action || !btn?.matches('.eg-focus') || t.currentStep===9){e.stopImmediatePropagation();return}
    if(t.currentStep===4 && t.selected && !state().plots[+btn.dataset.plot]){
      e.stopImmediatePropagation();
      ClawGarden.plant(1,+btn.dataset.plot);
      clean();
    }
  },true);
  /* 에단 정원 안내 다시 보기 — 완료한 유저도 안내서에서 1~10단계 대사와 음성을
     처음부터 다시 본다. 정원 상태(tour)와 씨앗 지급은 건드리지 않는다. */
  let reviewStep = 0;
  function reviewSkip() { reviewStep = 0; return true; }
  /* 정원 안내를 마친 유저는 정원 화면을 배경으로 다시 본다. 아직 안내를 마치지 않은
     유저를 정원 화면으로 옮기면 실제 안내가 시작돼 진행 상태가 바뀌므로, 그때는
     화면을 옮기지 않고 대사만 다시 보여 준다. */
  function tourDone() {
    const t = state().tour;
    return !!(t && (t.completed || t.done));
  }
  function reviewScreen() {
    try {
      game.closeModal?.();
      game.closeDailyBanner?.();
      window.ClawCloud?.closeRankings?.();
      window.ClawMail?.close?.();
      window.ClawCloud?.close?.();
      if (tourDone() && document.querySelector('.screen.active')?.id !== 'screen-garden') game.showScreen('garden');
    } catch (e) {}
  }
  function reviewPlay(step) {
    if (step > 10) { reviewStep = 0; return; }
    reviewStep = step;
    const opened = NpcDialogue.show(
      {...actor, onSkip: reviewSkip, nextLabel: step === 10 ? '마치기 ♥' : '다음 ▶'},
      'garden' + step,
      steps[step],
      () => { if (reviewStep === step) reviewPlay(step + 1); },
    );
    if (!opened) reviewStep = 0;
    else if (step === 1) reviewScreen();
  }
  function replay() {
    if (active() || NpcDialogue.busy || reviewStep) return false;
    reviewPlay(1);
    return reviewStep === 1;
  }
  window.Ethan={active,advance,replay};
  /* 정원 화면이 보일 때만 200ms 폴링 — 다른 화면·숨김 탭에서는 타이머를 멈춘다 */
  let ethanTimer = 0;
  function syncEthanPoll() {
    const want = inside() && !document.hidden;
    if (want && !ethanTimer) ethanTimer = setInterval(pump, 200);
    else if (!want && ethanTimer) { clearInterval(ethanTimer); ethanTimer = 0; }
  }
  document.addEventListener('visibilitychange', function () {
    syncEthanPoll();
    if (inside() && !document.hidden) queueMicrotask(pump);
  });
  syncEthanPoll();
})();
