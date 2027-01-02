(function () {
'use strict';
if (!window.ClolandGate.isOpen()) { location.replace('./'); return; }
const colors={blue:null,rose:[188,102,138],lilac:[146,112,199],jade:[49,134,129],wine:[153,52,76],ink:[43,48,72],pearl:[215,205,202]};
const parts={
banners:['왕실 깃발'],
rug:['중앙 카펫'],
curtains:['왕실 커튼'],
canopyL:['기념품점 차양'],
canopyR:['식음료점 차양'],
valance:['샹들리에 뒤 장막'],
plumes:['갑옷 깃털·천']
};
function state(fame){
 if(!Number.isInteger(fame)||fame<1)throw Error('Invalid fame');
 return {stage:fame>=50?50:fame>=30?30:fame>=20?20:fame>=10?10:1,custom:fame>30}
}
const fabric={
 banners:'M163 322H207V434L186 410L163 434Z M462 322H505V435L484 411L462 435Z',
 rug:'M283 826Q333 831 383 826L432 1085H235Z M313 505H355L378 683H290Z',
 curtains:`M68 213C74 172 110 143 176 141Q150 223 69 213Z M181 141C238 144 278 172 290 214Q208 222 181 141Z
 M67 213L98 216Q94 246 80 266L86 337L68 340Z M289 212L259 215Q261 245 278 267L271 317H289Z
 M376 214C389 172 433 144 488 141Q457 221 380 214Z M494 141C557 142 592 172 598 214Q517 221 494 141Z
 M378 211L407 216Q403 243 389 264L396 317H377Z M600 213L570 216Q574 243 588 265L584 338L601 340Z
 M432 188L455 174V245L433 254Z M526 175L553 197V250L540 245H526Z
 M263 442Q269 396 326 388Q308 439 263 443Z M264 441L281 441L279 555L265 564Z
 M342 388Q396 398 405 441Q361 437 342 388Z M390 441H405V563L390 555Z`,
 canopyL:'M78 538L87 500Q118 462 163 467Q209 468 227 505L245 516V531L139 559L105 531L102 538H92Q103 493 138 475Q108 487 91 538Z',
 canopyR:'M592 538L583 504Q550 466 505 467Q459 468 441 506L428 518V532L557 558L569 549L567 533L570 539H577Q566 490 529 476Q564 486 581 539Z',
 valance:'M263 119V96Q275 40 331 32Q309 109 264 118Z M335 32Q397 37 404 96V119Q358 109 335 34Z',
 plumes:'M53 613Q55 583 77 587Q89 590 86 606L76 605L68 602L60 616Z M582 606Q586 574 613 597L614 615L605 612L597 603Z M58 669H76V713H54Z M87 670H97V711H89Z M569 670H578V711H568Z M590 669H609V714H591Z'
};
function dye(ctx,choices,fame){
 const source=ctx.getImageData(0,0,665,1182),p=source.data;
 const mask=document.createElement('canvas');mask.width=665;mask.height=1182;
 const m=mask.getContext('2d',{willReadFrequently:true});
 for(const [id,key] of Object.entries(choices)){
 const c=colors[key];if(!c||!fabric[id]||(id==='banners'&&fame<50))continue;
 m.clearRect(0,0,665,1182);
 for(let d of fabric[id].split('M').slice(1)){
 let shape=new Path2D('M'+d);m.fill(shape);m.lineWidth=id==='banners'?0.6:2;m.stroke(shape)
 }
 const a=m.getImageData(0,0,665,1182).data;
 for(let i=0;i<a.length;i+=4){
 if(!a[i+3])continue;
 const r=p[i],g=p[i+1],b=p[i+2],sat=b-Math.max(r,g);
 const strength=Math.min(1,Math.max(0,(sat-3)/17),Math.max(0,(b-r-7)/20));
 if(!strength)continue;
 const y=.25*r+.6*g+.15*b,w=strength*a[i+3]/255;
 for(let j=0;j<3;j++){const t=y<100?c[j]*y/100:c[j]+(255-c[j])*(y-100)/155;p[i+j]+=w*(t-p[i+j])}
 }}
 ctx.putImageData(source,0,0)
}

const q = selector => document.querySelector(selector);
const core = window.ClolandShopCore;
const saveKey = window.ClolandShopConfig.saveKey;
const dyeKey = saveKey + '_hall_dyes_v1';
function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
const en = read('clawtown_lang') === 'en';
const t = (ko, english) => en ? english : ko;
document.documentElement.lang = en ? 'en' : 'ko';
q('h1').textContent = document.title = t('클로랜드','Cloland');
const ctx = q('canvas').getContext('2d',{willReadFrequently:true});
const sheet = q('#sheet'), opts = q('select');
const names = ['Royal banners','Runner','Curtains','Gift awning','Café awning','Valance','Armor fabric'];
const shades = en ? ['Blue','Rose','Lilac','Jade','Wine','Ink','Pearl'] :
  ['블루','로즈','라일락','비취','와인','미드나잇','펄'];
let fame, saved, draft, art;
function draw(choices) {
  if (!art) return;
  ctx.drawImage(art,0,0);
  if (fame > 30) dye(ctx,choices,fame);
}
function show(title, text, edit=false) {
  q('h2').textContent = title;
  orders.hidden=true;
  q('p').hidden=false;
  q('p').textContent = text;
  q('#editor').hidden = !edit;
  q('#close').textContent = edit ? t('취소','Cancel') : t('닫기','Close');
  if(!sheet.open) sheet.showModal();
}
sheet.onclose = () => draw(saved);
q('#close').onclick = () => sheet.close();
q('#back').setAttribute('aria-label',t('마을로','Town'));
q('#back').onclick = () => {
  if (document.referrer && new URL(document.referrer).origin===location.origin && history.length>1) history.back();
  else location.replace('./');
};
q('#pins').textContent = t('핀','Pins');
q('#pins').onclick = e => {
  const off = q('#stage').classList.toggle('clean');
  e.currentTarget.setAttribute('aria-pressed',String(!off));
};
// Provisional test economy. Use the shop's own inventory and one atomic save.
const payouts={cotton:1,thread:1,cloth:2,wood:2,paint:3};
const supplies = [
  ['cotton',5,'쿠션 속 채우기','Stuff cushions'],
  ['thread',3,'깃발 수선','Mend flags'],
  ['cloth',2,'식탁보 교체','Replace table linen'],
  ['wood',2,'벤치 보수','Repair benches'],
  ['paint',1,'난간 도색','Paint railings']
];
const orders=q('#orders');
const today=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
function supplyState(){
  const raw=localStorage.getItem(saveKey);
  const s=raw===null?core.create('early',Date.now()%100000):core.upgrade(JSON.parse(raw));
  if(!core.valid(s)||!Number.isFinite(s.sat)||!s.mats) throw Error();
  const day=today();
  if(!s.supply) s.supply={day,done:[],receipts:0};
  const b=s.supply;
  if(!Number.isSafeInteger(b.receipts)||b.receipts<0||!Array.isArray(b.done)||b.day>day) throw Error();
  if(!b.tiered){
    // Credit the difference for the last retained board once.
    b.receipts+=supplies.reduce((sum,[id])=>sum+(b.done.includes(id)?payouts[id]-1:0),0);
    if(supplies.every(([id])=>b.done.includes(id))) b.receipts++;
    b.tiered=true;
  }
  if(b.day!==day){ b.day=day; b.done=[]; }
  return s;
}
function deliveryXP(s){
  return Math.min(50,10*(1+Math.floor(core.fame(s)/10)));
}
function deliver(id,day){
  let xp,paid,bonus;
  try {
    const s=supplyState(), b=s.supply;
    const [,n]=supplies.find(row=>row[0]===id);
    if(b.day!==day||b.done.includes(id)||!Number.isSafeInteger(s.mats[id])||s.mats[id]<n)
      return board(t('목록을 갱신했어요.','List refreshed.'));
    s.mats[id]-=n;
    b.done.push(id);
    bonus=b.done.length===supplies.length?1:0;
    paid=payouts[id]+bonus;
    b.receipts+=paid;
    xp=deliveryXP(s);
    s.sat+=xp;
    localStorage.setItem(saveKey,JSON.stringify(s));
  } catch {
    q('p').hidden=false;
    q('p').textContent=t('납품을 저장하지 못했어요.','Could not save delivery.');
    return;
  }
  refresh();
  board(t('확인증 +'+paid+' · 명성 경험치 +'+xp,'Receipts +'+paid+' · Fame XP +'+xp)
    +(bonus?t(' (완료 보너스 1장 포함)',' (includes 1 daily bonus)'):''));
}
function board(message){
  orders.replaceChildren();
  let s;
  try { s=supplyState(); } catch {
    return show(t('의뢰 게시판','Requests'),t('시험 저장을 읽을 수 없어요.','Could not read test save.'));
  }
  const b=s.supply;
  const xp=deliveryXP(s);
  show(t('의뢰 게시판','Requests'),message||t('건당 명성 경험치 '+xp+' · 5건 완료 시 확인증 1장 추가','Fame XP +'+xp+' each · 1 bonus receipt for all five'));
  const reward=document.createElement('div');
  reward.textContent=message?t('건당 명성 경험치 '+xp,'Fame XP +'+xp+' each'):'';
  orders.hidden=false;
  const balance=document.createElement('div'), icon=new Image();
  icon.src='assets/cloland/supply/ledger_leaf.webp';
  icon.alt='';
  balance.append(icon,t('납품 확인증 ','Receipts ')+b.receipts+'  ·  '+b.done.length+'/5');
  orders.append(balance,reward);
  for(const [id,n,ko,eng] of supplies){
    const mat=window.ClolandShopConfig.mats[id], count=s.mats[id], done=b.done.includes(id);
    const row=document.createElement('article'), info=document.createElement('div');
    const amount=document.createElement('small'), btn=document.createElement('button');
    amount.textContent=t(mat.ko,mat.en)+'  '+count+' / '+n;
    const tier=payouts[id];
    const label=['',t('쉬움','Easy'),t('보통','Normal'),t('어려움','Hard')][tier];
    const pay=document.createElement('small');
    pay.textContent=label+t(' · 확인증 '+tier+'장',' · Receipts +'+tier);
    info.append(t(ko,eng),amount,pay);
    btn.disabled=done||!Number.isSafeInteger(count)||count<n;
    btn.textContent=done?t('완료','Done'):btn.disabled?t('부족','Short'):t('납품','Deliver');
    btn.setAttribute('aria-label',t(ko,eng)+' '+btn.textContent);
    btn.onclick=()=>deliver(id,b.day);
    row.classList.toggle('done',done);
    row.append(info,btn);
    orders.append(row);
  }
  orders.append(t('시험판 재료 사용 · 매일 자정 갱신 (한국 시간)','Test supplies · Resets at midnight KST'));
}
const officeCost=10;
function office(message){
  let s;
  const title=t('관리인 사무실','Office');
  try { s=supplyState(); } catch {
    return show(title,t('저장을 읽을 수 없어요.','Cannot read save.'));
  }
  show(title,message||t('기념품점 시설 한 단계 강화 · 코인 차감 없음','Upgrade a gift shop facility by one level. No coins required.'));
  orders.replaceChildren();
  orders.hidden=false;
  orders.append(t('납품 확인증 ','Receipts ')+s.supply.receipts+t('장 · 강화당 ',' · Cost ')+officeCost+t('장',''));
  for(const [id,item] of Object.entries(window.ClolandShopConfig.furniture)){
    const lv=s.furn[id], name=t(item.ko,item.en);
    const row=document.createElement('article'), btn=document.createElement('button');
    const locked=!core.hasFurn(s,id);
    btn.disabled=locked||lv>=50||s.phase!=='prep'||s.supply.receipts<officeCost;
    btn.textContent=locked?t('명성 ','Fame ')+item.fame:lv>=50?'MAX':s.phase!=='prep'?t('영업 종료 후','After closing'):t('강화','Upgrade');
    btn.onclick=()=>{
      if(!confirm(name+' Lv.'+lv+' → '+(lv+1)+'\n'+t('확인증 '+officeCost+'장을 사용할까요?', 'Spend '+officeCost+' receipts?'))) return;
      try{
        const next=supplyState();
        if(next.phase!=='prep'||next.furn[id]!==lv||lv>=50||!core.hasFurn(next,id)||next.supply.receipts<officeCost)
          return office(t('시설 정보를 갱신했어요.','Facilities refreshed.'));
        next.supply.receipts-=officeCost;
        next.furn[id]++;
        localStorage.setItem(saveKey,JSON.stringify(next));
      }catch{ return office(t('강화를 저장하지 못했어요.','Upgrade could not be saved.')); }
      office(name+' Lv.'+(lv+1)+t(' 강화 완료',' upgraded'));
    };
    row.append(name+' Lv.'+lv,btn);
    orders.append(row);
  }
}
const facilities = [
  ['전시실','Gallery',24,11,15],['연회장','Banquet',76,11,15],
  ['왕실 정원','Garden',50,27,15],['기념품점','Gift shop',23,32,24],
  ['식음료점','Café',77,32,24],['의뢰 게시판','Requests',16,59,25],
  ['관리인 사무실','Office',83,59,25]
];
for (const [i,[ko,english,x,y,h]] of facilities.entries()) {
  const b = document.createElement('button'), title = t(ko,english);
  b.className = i<2 ? 'place upper' : 'place';
  b.style.cssText = 'left:'+x+'%;top:'+y+'%;height:'+h+'%';
  if (i===2) b.style.width='24%';
  b.appendChild(document.createElement('span')).textContent = title;
  b.onclick = () => {
    if (i===3) location.href = 'cloland-shop.html';
    else if (i===5) board();
    else if(i===6) office();
    else show(title,t('준비 중인 시설이에요.','Coming soon.'));
  };
  q('#stage').appendChild(b);
}
function preview() {
  for (const btn of q('#swatches').children)
    btn.setAttribute('aria-pressed',String(btn.value===(draft[opts.value] || 'blue')));
  draw(draft);
}
opts.setAttribute('aria-label',t('염색 부위','Fabric'));
opts.onchange = preview;
Object.keys(colors).forEach((color,i)=>{
  const b = document.createElement('button');
  b.value = color;
  b.style.setProperty('--tone',colors[color]?'rgb('+colors[color].join(',')+')':'#535798');
  b.append(document.createElement('i'),shades[i]);
  b.onclick = () => { draft[opts.value] = color; preview(); };
  q('#swatches').appendChild(b);
});
q('#custom').onclick = () => {
  if (fame<=30) return show(t('왕실 염색','Royal dyes'),t('명성 31부터 부위별 색상을 바꿀 수 있어요.','Customize fabrics from Fame 31.'));
  draft = {...saved};
  opts.replaceChildren();
  Object.keys(parts).forEach((id,i)=>{
    if(id!=='banners'||fame>=50) opts.add(new Option(t(parts[id][0],names[i]),id));
  });
  opts.value='rug';
  preview();
  show(t('왕실 염색','Royal dyes'),t('시험판 전용 · 다이아 차감 없이 이 기기에 저장돼요.','Test only · Saved locally. No diamonds spent.'),true);
};
q('#reset').textContent = t('전체 기본색','Reset all');
q('#reset').onclick = () => { draft={}; preview(); };
q('#apply').textContent = t('적용','Apply');
q('#apply').onclick = () => {
  if(fame<=30) return;
  try { localStorage.setItem(dyeKey,JSON.stringify(draft)); }
  catch { q('p').textContent=t('저장할 수 없어요.','Could not save.'); return; }
  saved = {...draft};
  sheet.close();
};
// Read the shop's test save without starting, settling or persisting a shop session.
function refresh() {
  if(!window.ClolandGate.isOpen()){location.replace('./');return;}
  let shop, raw;
  try {shop=core.upgrade(JSON.parse(read(saveKey)));} catch {}
  if(!core.valid(shop)||!Number.isFinite(shop.sat)) shop=core.create('early',1);
  const f=core.fameOf(shop.sat);
  fame=f.level;
  saved={};
  try {raw=JSON.parse(read(dyeKey));} catch {}
  for(const id of Object.keys(parts)) {
    if (typeof raw?.[id]==='string' && Object.hasOwn(colors,raw[id])) saved[id]=raw[id];
  }
  q('#level').textContent=t('명성 ','Fame ')+fame;
  q('#coins').textContent='★ '+Math.round(shop.coins).toLocaleString();
  q('progress').value=f.need?100*f.into/f.need:100;
  q('progress').setAttribute('aria-label',t('명성','Fame'));
  q('#custom').textContent=t('왕실 염색','Royal dyes')+(fame<=30?t(' · 명성 31',' · Fame 31'):'');
  q('main').hidden=false;
  const img=new Image();
  img.onload=()=>{art=img;draw(saved);};
  img.onerror=()=>location.replace('cloland-shop.html');
  img.src='assets/cloland-hall/'+state(fame).stage+'.webp';
}
window.addEventListener('pageshow',refresh);
})();
