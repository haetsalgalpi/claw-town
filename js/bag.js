(() => {
  const categories = { all:'전체', money:'재화', use:'소모품', materials:'재료', seeds:'씨앗', plans:'도안', gear:'장비' };
  const art = key => 'assets/bag/'+key+'.webp';
  const workshop = 'workshop';
  const destinations = {workshop:'공방', garden:'정원', lobby:'인형뽑기방', 'myroom-interior':'상점', mine:'광산', myroom:'마이룸'};
  const RESET_TICKET_IMG = 'assets/ui/tickets/reset.png?v=TicketsArt1';
  const AWAKEN_TICKET_IMG = 'assets/ui/tickets/awaken.png?v=TicketsArt1';
  const FURNITURE_TICKET_IMG = 'assets/ui/tickets/furniture.png?v=TicketsArt1';
  const MINE_TICKET_IMG = 'assets/ui/tickets/mine.png?v=TicketsArt1';
  /* 광산 입장권 단일 풀 { day, count } — 저장값을 바꾸지 않고 읽기만 한다 (ClawMineStages.getTickets 는 순수 함수) */
  function mineTicketCount(mine){
    const raw = (mine && mine.tickets) ? mine.tickets : null;
    const MS = window.ClawMineStages;
    if (MS && MS.getTickets) { try { return MS.getTickets(raw).count; } catch (e) {} }
    const n = raw ? Number(raw.count) : 0;
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  }
  function inventory(s) {
    const items = [];
    function add(group,name,count,img,description,source,target) {
      if (Number.isFinite(count) && count > 0)
        items.push({group,name,count,img,description,source,target});
    }
    const stock = s.workshop?.stock || {};
    const mine = s.mine || {};
    add('money','코인',s.coins,'assets/ui/wish_coin.png','인형을 뽑거나 상점에서 물건을 살 수 있어요.','식당 알바 · 소원의 분수','lobby');
    add('money','별빛 보석',stock.gem,'assets/workshop/gem.webp','시즌 도안을 뽑을 때 사용해요.','공방 재료 교환',workshop);
    add('use','초기화 티켓',s.tickets,RESET_TICKET_IMG,'인형뽑기 기계의 인형을 새로 채워요.','소원의 분수','lobby');
    add('use','각성 티켓',s.awakenTicket,AWAKEN_TICKET_IMG,'각성 시 부족한 인형 1마리 대체 (1~4성 공용, 실패 시 소모)','레벨 보상',workshop);
    add('use','광산 입장권',mineTicketCount(mine),MINE_TICKET_IMG,'광산 스테이지에 도전할 때 1장을 써요 · 자정에 5장 미만이면 5장으로 충전','매일 자정 충전 · 광고 보상 · 우편','mine');
    const names = { furniture_voucher:'가구 교환권', doll_voucher:'인형 교환권', title_voucher:'칭호 교환권' };
    for (const [key,v] of Object.entries(s.vouchers || {})) {
      const furniture = key === 'furniture_voucher';
      add('use',v?.name || names[key] || key,v?.amount ?? v,furniture?FURNITURE_TICKET_IMG:art(Object.hasOwn(names,key)?key:'use'),
        furniture?'교환 가능한 가구를 확인해 보세요.':'우편으로 받은 교환권이에요.','우편',furniture?'myroom-interior':null);
    }
    const accs = (window.MineData && Array.isArray(window.MineData.ACC)) ? window.MineData.ACC : [];
    const ownedAcc = {};
    if (Array.isArray(mine.items)) for (const it of mine.items) {
      const t = it && it.t;
      if (Number.isInteger(t) && t >= 0 && t < accs.length) ownedAcc[t] = (ownedAcc[t] || 0) + 1;
    }
    accs.forEach((def, t) => {
      if (!ownedAcc[t]) return;
      add('use',def.name,ownedAcc[t],def.art,'인형에게 착용해 효과를 켜는 장신구예요 · '+def.label,'공방 장신구 제작',workshop);
    });
    for (const [key,name] of Object.entries(WorkshopData.names)) {
      if (['gem','piece'].includes(key)) continue;
      const raw = ['cotton','thread','cloth','button'].includes(key);
      add('materials',name,stock[key],'assets/workshop/'+key+'.webp',raw?'공방에서 제작 재료로 교환해요.':'가구를 만드는 데 사용해요.',raw?'정원 수확':'공방 재료 교환',workshop);
    }
    add('materials','일반 원석',mine.ore,'assets/mine/tiles/t03.webp','장신구 제작·강화와 인형 각성에 사용해요.','새싹 광산 탐험',workshop);
    add('materials','무지개 원석',mine.rainbow,'assets/mine/tiles/t09.webp','희귀한 원석 · 장신구 제작·강화와 인형 각성에 사용해요.','새싹 광산 탐험',workshop);
    add('materials','유물',mine.relic,'assets/mine/acc/relic.webp','인형 각성에 사용하는 귀한 유물이에요.','새싹 광산 탐험',workshop);
    for(const seed of GardenData.SEEDS)
      add('seeds',seed.name,s.garden?.seeds?.[seed.id],seed.img,'빈 밭에 심어 식물을 키워요.','정원 씨앗 상점','garden');
    add('plans','한정 도안 조각',stock.piece,'assets/workshop/piece.webp','모아서 원하는 도안으로 교환해요.','도안 분해 · 뽑기',workshop);
    for (const [id,count] of Object.entries(s.workshop?.plans || {})) {
      const item = MyRoomData.itemById(id);
      const rank = WorkshopCore.plans.get(id)?.rank || 1;
      add('plans',(item?.name || id)+' 도안',count,'assets/workshop/plan'+rank+'.webp','재료를 모아 이 가구를 만들 수 있어요.','공방 도안 뽑기 · 교환',workshop);
    }
    return items;
  }
  const dialog = document.createElement('dialog');
  dialog.id='bagSheet';
  dialog.className='game-sheet';
  dialog.setAttribute('aria-label','내 가방');
  dialog.innerHTML='<button class="bag-close" aria-label="가방 닫기">×</button><nav aria-label="가방 분류"></nav><div class="bag-grid"></div><section hidden></section>';
  document.body.append(dialog);
  const [close,tabs,grid,detail] = dialog.children;
  close.onclick=()=>dialog.close();
  dialog.onclick=e=>{
    const box=dialog.getBoundingClientRect();
    if(e.target===dialog && (e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom)) dialog.close();
  };
  const node=(tag,text)=>{
    const el=document.createElement(tag);
    if(text!=null) el.textContent=text;
    return el;
  };
  function icon(src) {
    const img=node('img');
    img.src=src || RESET_TICKET_IMG;
    img.alt='';
    return img;
  }
  function inspect(item,slot) {
    const back=node('button','목록으로');
    const own=node('b');
    showOwned=()=>{
      const now=inventory(ClawTown.game.state).find(i=>i.group===item.group && i.name===item.name);
      own.textContent='보유 '+(now ? now.count : 0).toLocaleString('ko-KR')+'개';
    };
    showOwned();
    back.onclick=()=>{
      detail.hidden=true;
      grid.hidden=false;
      slot.focus({preventScroll:true});
      refresh();
    };
    const selected=node('div');
    selected.className='bag-selected';
    selected.append(icon(item.img));
    const controls=node('div');
    controls.append(back);
    if(item.target){
      const go=node('button',destinations[item.target]+' 가기');
      go.onclick=()=>{
        dialog.close();
        ClawTown.game.showScreen(item.target);
      };
      controls.append(go);
    }
    grid.hidden=true;
    detail.hidden=false;
    detail.replaceChildren(selected,node('strong',item.name),own,
      node('span',item.description),node('span','획득처 · '+item.source),controls);
    back.focus();
  }
  /* 장비 탭 — 지금 걸린 효과 모아 보기 (js/gear-summary.js) */
  function gearRow(row) {
    const li=node('li');
    li.append(row.img ? icon(row.img) : node('i',row.icon));
    const text=node('div');
    const name=node('b',row.name);
    if(row.level) name.append(' Lv.'+row.level);
    text.append(name,node('small',row.sub));
    li.append(text);
    if(row.value) li.append(node('em',row.value));
    return li;
  }
  function gear() {
    const g=GearSummary.read();
    detail.className='bag-gear';
    detail.replaceChildren();
    detail.hidden=false;
    grid.hidden=true;
    detail.scrollTop=0;
    const block=(title,rows,target,empty)=>{
      const head=node('h3',title), go=node('button',destinations[target]);
      go.onclick=()=>{ dialog.close(); ClawTown.game.showScreen(target); };
      head.append(go);
      const ul=node('ul');
      ul.append(...(rows.length ? rows.map(gearRow) : [node('li',empty)]));
      detail.append(head,ul);
    };
    if(window.ClawTools?.on){
      const box=node('div');
      box.className='bag-tools';
      for(const t of ToolSheet.cards()){
        const btn=node('button');
        btn.innerHTML=t.html;
        btn.append(node('span',t.name),node('small','Lv.'+t.lv));
        if(t.badge) btn.append(node('b',t.badge));
        btn.onclick=()=>ToolSheet.open(t.id,gear);
        box.append(btn);
      }
      detail.append(box);
    }
    else block('내 도구',g.tools.map(t=>({img:t.img,name:t.name,level:t.level,sub:t.next,value:t.effect})),'garden','');
    block('생활 효과',g.life.map(r=>({icon:r.icon,name:r.name,sub:r.from,value:r.value})),'myroom','켜진 효과가 없어요');
    block('광산 효과',g.mine.map(r=>({img:r.img,name:r.name,sub:r.from,value:r.value})),'mine','켜진 효과가 없어요');
  }
  /* 가방을 열어 둔 사이 코인·티켓이 바뀌면(자동 충전·동기화) 보유량을 다시 읽는다 */
  let showOwned=()=>{}, listed='all', drawn='';
  const pick=group=>inventory(ClawTown.game.state).filter(i=>group==='all'||i.group===group);
  const mark=items=>items.map(i=>i.name+i.count).join();
  function refresh() {
    if(!dialog.open) return;
    if(!detail.hidden) return showOwned();
    if(mark(pick(listed))===drawn) return;
    const top=grid.scrollTop, at=[...grid.children].indexOf(document.activeElement);
    list(listed);
    grid.scrollTop=top;
    if(at>=0) grid.children[at]?.focus({preventScroll:true});
  }
  /* 상단 재화(코인·다이아·별빛 보석) + 뽑기방 초기화 티켓 수량이 바뀌면 다시 읽는다 */
  for(const id of ['coinNum','hudDia','hudGem','ticketCount']){
    const el=document.getElementById(id);
    if(el) new MutationObserver(refresh).observe(el,{childList:true});
  }
  function list(group) {
    for(const btn of tabs.children) btn.setAttribute('aria-pressed',btn.dataset.group===group);
    if(group==='gear') return gear();
    detail.className='';
    detail.hidden=true;
    grid.hidden=false;
    grid.replaceChildren();
    grid.scrollTop=0;
    const items=pick(group);
    listed=group;
    drawn=mark(items);
    if(!items.length){
      const empty=node('div');
      empty.className='bag-empty';
      empty.append(icon(art('empty')),node('span','아직 보유한 아이템이 없어요.'));
      grid.append(empty);
      return;
    }
    for(const item of items){
      const slot=node('button');
      slot.title=item.name+' · '+item.count.toLocaleString('ko-KR');
      slot.setAttribute('aria-label',slot.title);
      if (group==="plans" && item.target) slot.classList.add("plan-slot");
      slot.append(icon(item.img),node('b',item.count>9999?'9999+':item.count));
      if (slot.classList.contains("plan-slot")) slot.append(node("small",item.name.replace(/ 도안$/, "")));
      slot.onclick=()=>inspect(item,slot);
      grid.append(slot);
    }
    while(grid.children.length<16) grid.append(node('div'));
  }
  for(const [key,label] of Object.entries(categories)){
    const btn=node('button',label);
    btn.dataset.group=key;
    btn.prepend(icon(key==='gear' ? 'assets/tools/toolbox.webp' : art(key)));
    btn.onclick=()=>list(key);
    tabs.append(btn);
  }
  document.getElementById('bagOpen').onclick=()=>{
    list('all');
    dialog.showModal();
  };
})();
