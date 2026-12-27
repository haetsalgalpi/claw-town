(function(){
  'use strict';
  var dolls = [
    ['wish_star_bunny','소원별 토끼','mid',2,'작은 별을 꼭 안고 있는 토끼. 당신의 첫 번째 소원을 기억하고 있어요.'],
    ['wish_lucky_cat','행운의 고양이','hard',3,'네잎클로버를 품은 고양이. 함께 있으면 좋은 일이 생길 것만 같아요.'],
    ['wish_moon_goldfish','달빛 금붕어','hard',3,'고요한 분수 속에서 달빛을 모으는 신비로운 금붕어예요.'],
    ['wish_rainbow_fairy','무지개 물방울 요정','hard',4,'수많은 소원이 모여 태어난 작은 요정. 반짝이는 날개에 행복을 담고 있어요.'],
    ['wish_guardian_angel','소원의 수호천사','hard',4,'당신이 분수에 남긴 소원들을 언제나 지켜 주는 작은 천사예요.'],
    ['wish_star_queen','별의 여왕','secret',5,'오랜 시간 간직한 소원 끝에 모습을 드러낸 별빛의 여왕. 기적을 기다려 온 당신에게 찾아왔어요.']
  ].map(function(row){
    return {id:row[0],name:row[1],grade:row[2],stars:row[3],desc:row[4],source:'wish',
      img:'assets/dolls/'+row[0]+'.png',imgScale:2.1};
  });

  var furniture = [
    {id:'wish_star_lamp',name:'소원석 무드등',slot:'decor_right',w:246,h:301,nightGlows:[{x:50,y:38,r:32}]},
    {id:'wish_moon_musicbox',name:'달빛 오르골',slot:'decor_center',w:277,h:304},
    {id:'wish_star_window',name:'별이 내리는 창문',slot:'wall_right',w:310,h:350,
      img:'assets/myroom/wish_star_window_day.png',night:'assets/myroom/wish_star_window_night.png'},
    {id:'wish_star_dome',name:'별빛 유리돔',slot:'special_display',w:290,h:373,
      plushSlots:[{x:50,y:34,w:94}],glass:{left:13,top:14,w:74,h:53}}
  ];
  furniture.forEach(function(item){
    item.theme = 'wish_fountain';
    item.rewardOnly = true;
    item.limited = true;
    if(!item.img) item.img = 'assets/myroom/'+item.id+'.png';
  });

  var titles = [
    ['wish_first','첫 번째 소원',1],
    ['wish_whisperer','소원을 속삭이는 자',50],
    ['wish_star_child','별에게 사랑받는 아이',100],
    ['wish_miracle_traveler','기적을 만난 여행자',225],
    ['wish_chosen','소원의 분수가 선택한 자',300]
  ].map(function(row){
    return {id:row[0],name:row[1],goal:row[2],unit:'회',category:'wish',rarity:'legendary',
      icon:row[0]+'.png',cond:'누적 소원 '+row[2]+'회 보상 수령'};
  });

  /* ---------- 새 보상 재화 (2026-12-14 리뉴얼) ----------
     · 공방 재료(mat) — profile.workshop.stock 에 쌓인다 (공방 재료 보관함과 같은 칸)
     · 정원 씨앗(seed) — profile.garden.seeds[씨앗 번호] 에 쌓인다 (정원 씨앗 상점과 같은 칸)
     key 는 서버(Supabase `_wish_mat_keys` · `_wish_seed_keys`)와 똑같이 쓴다. */
  var materials = [
    {key:'button', name:'별빛 단추', img:'assets/workshop/button.webp'},
    {key:'gem',    name:'별빛 보석', img:'assets/workshop/gem.webp'},
    {key:'wood',   name:'목재',      img:'assets/workshop/wood.webp'},
    {key:'fabric', name:'패브릭',    img:'assets/workshop/fabric.webp'},
    {key:'paint',  name:'페인트',    img:'assets/workshop/paint.webp'},
    {key:'parts',  name:'장식 부품', img:'assets/workshop/parts.webp'}
  ];
  /* 씨앗 이름은 정원 씨앗 상점(js/garden-data.js)과 같은 이름을 쓴다 */
  var seeds = [
    {key:'green',  id:2, name:'중급 씨앗', img:'assets/garden/seed-green.webp'},
    {key:'violet', id:3, name:'고급 씨앗', img:'assets/garden/seed-violet.webp'},
    {key:'star',   id:4, name:'희귀 씨앗', img:'assets/garden/seed-star.webp'}
  ];
  function materialByKey(key){
    return materials.find(function(m){ return m.key === key; }) || null;
  }
  function seedByKey(key){
    return seeds.find(function(s){ return s.key === key; }) || null;
  }

  /* 매일 1회 무료 소원 — 가중치 합계 100 (서버 `_wish_daily_reward` 와 같은 순서·같은 값) */
  var daily = [
    {type:'coin', amount:30, weight:16},
    {type:'coin', amount:50, weight:13},
    {type:'coin', amount:100, weight:7},
    {type:'coin', amount:300, weight:2},
    {type:'resetTicket', amount:1, weight:11},
    {type:'resetTicket', amount:2, weight:4},
    {type:'mat', key:'button', amount:2, weight:8},
    {type:'mat', key:'button', amount:4, weight:3},
    {type:'mat', key:'gem', amount:2, weight:8},
    {type:'mat', key:'gem', amount:5, weight:2},
    {type:'mat', key:'wood', amount:3, weight:2},
    {type:'mat', key:'fabric', amount:3, weight:2},
    {type:'mat', key:'paint', amount:3, weight:2},
    {type:'mat', key:'parts', amount:3, weight:2},
    {type:'seed', key:'green', amount:3, weight:8},
    {type:'seed', key:'violet', amount:2, weight:7},
    {type:'seed', key:'star', amount:1, weight:3}
  ];

  /* 다이아 1~5개 — 2%씩, 합 10%. 코인 30·50에서 5%씩 옮긴다.
     다이아는 서버만 줄 수 있어서 로그인한 유저만 이 표를 쓴다. 서버 확률을 같이 바꾼 뒤 DIA_OPEN 을 true 로 바꾼다. */
  var DIA_OPEN = true;   /* 2026-12-27 1월 오픈 — 서버 확률표 적용 완료 */
  var dailyDia = daily.map(function(r){
    var cut = r.type==='coin' && (r.amount===30 || r.amount===50) ? 5 : 0;
    return Object.assign({},r,{weight:r.weight-cut});
  }).concat([1,2,3,4,5].map(function(n){ return {type:'dia',amount:n,weight:2}; }));
  function dailyFor(account){ return DIA_OPEN && account ? dailyDia : daily; }

  /* 누적 소원 보상 — 기존 구간은 그대로, 2026-12-14 리뉴얼에서 10구간 추가 */
  var milestones = [
    [1,['title','wish_first']], [3,['coin',50]],
    [5,['mat','gem',2],['seed','green',3]],
    [7,['doll','wish_star_bunny']],
    [10,['resetTicket',3]],
    [12,['mat','button',3],['mat','wood',5],['mat','fabric',5]],
    [15,['coin',200]], [20,['furniture','wish_star_lamp']],
    [25,['mat','gem',5],['seed','violet',3]],
    [30,['doll','wish_lucky_cat']],
    [35,['mat','button',5],['mat','paint',5],['mat','parts',5]],
    [40,['resetTicket',7]],
    [45,['mat','gem',7],['seed','star',2]],
    [50,['title','wish_whisperer']],
    [60,['furniture','wish_moon_musicbox']], [75,['doll','wish_moon_goldfish']],
    [80,['mat','gem',10],['seed','violet',4]],
    [90,['resetTicket',10]], [100,['title','wish_star_child']],
    [110,['mat','gem',15],['seed','star',3]],
    [125,['furniture','wish_star_window']], [150,['doll','wish_rainbow_fairy']],
    [140,['mat','button',8],['mat','gem',12]],
    [175,['resetTicket',15]], [200,['furniture','wish_star_dome']],
    [225,['title','wish_miracle_traveler']], [250,['doll','wish_guardian_angel']],
    [275,['coin',1000],['resetTicket',20]], [300,['doll','wish_star_queen'],['title','wish_chosen']],
    [330,['mat','gem',20],['seed','star',4]],
    [365,['mat','gem',35],['seed','star',6],['coin',1500]]
  ].map(function(row){
    return {id:'wish_'+row[0],count:row[0],rewards:row.slice(1).map(function(r){
      if(r[0] === 'mat' || r[0] === 'seed') return {type:r[0],key:r[1],amount:r[2]};
      return typeof r[1] === 'number' ? {type:r[0],amount:r[1]} : {type:r[0],id:r[1]};
    })};
  }).sort(function(a,b){ return a.count - b.count; });

  var DAY = 86400000, KST = 9*3600000;
  function date(now){ return new Date(now+KST).toISOString().slice(0,10); }
  function midnight(now){ return (Math.floor((now+KST)/DAY)+1)*DAY-KST; }
  function noCredits(){
    var out = {};
    materials.forEach(function(m){ out[m.key] = 0; });
    return out;
  }
  function noSeeds(){
    var out = {};
    seeds.forEach(function(s){ out[s.key] = 0; });
    return out;
  }
  /* 누계 객체 — 모르는 키는 버리고, 정수가 아닌 값은 0 (서버 `_wish_credit` 과 같은 규칙) */
  function creditMap(raw,list){
    var out = {};
    list.forEach(function(item){
      var v = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw[item.key] : 0;
      out[item.key] = Number.isSafeInteger(v) && v >= 0 ? v : 0;
    });
    return out;
  }
  function initial(){
    return {totalWishes:0,lastWishDate:null,claimedMilestones:[],coinCredits:0,ticketCredits:0,
      matCredits:noCredits(),seedCredits:noSeeds()};
  }
  function normalize(raw){
    if(!raw) return initial();
    var fields = ['totalWishes','coinCredits','ticketCredits'];
    if(!fields.every(function(k){ return Number.isSafeInteger(raw[k]) && raw[k]>=0; }) ||
      !Array.isArray(raw.claimedMilestones) ||
      (raw.lastWishDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(raw.lastWishDate))) return null;
    return {totalWishes:raw.totalWishes,lastWishDate:raw.lastWishDate,coinCredits:raw.coinCredits,
      ticketCredits:raw.ticketCredits,
      /* 2026-12-14 이전 세이브에는 없는 값 — 없으면 0부터 시작한다 */
      matCredits:creditMap(raw.matCredits,materials),
      seedCredits:creditMap(raw.seedCredits,seeds),
      claimedMilestones:Array.from(new Set(raw.claimedMilestones.filter(function(id){
        return typeof id === 'string' && /^wish_\d+$/.test(id);
      })))};
  }
  function ready(state){ return milestones.filter(function(m){return state.totalWishes>=m.count && !state.claimedMilestones.includes(m.id);}); }
  function awards(state,type){
    return milestones.filter(function(m){ return state.claimedMilestones.includes(m.id); })
      .flatMap(function(m){ return m.rewards; }).filter(function(r){ return r.type===type; });
  }
  function credit(state,reward){
    if(reward.type==='coin') state.coinCredits += reward.amount;
    else if(reward.type==='resetTicket') state.ticketCredits += reward.amount;
    else if(reward.type==='mat' && state.matCredits && materialByKey(reward.key))
      state.matCredits[reward.key] = (state.matCredits[reward.key]||0) + reward.amount;
    else if(reward.type==='seed' && state.seedCredits && seedByKey(reward.key))
      state.seedCredits[reward.key] = (state.seedCredits[reward.key]||0) + reward.amount;
  }
  function localWish(state,now,random){
    if(state.lastWishDate && state.lastWishDate >= date(now)) return null;
    var roll=random*100;
    var reward=daily.find(function(r){ roll -= r.weight; return roll<0; });
    var next=normalize(state);
    next.totalWishes++;
    next.lastWishDate=date(now);
    credit(next,reward);
    return {state:next,reward:reward};
  }
  function localClaim(state,id){
    var steps=ready(state).filter(function(m){return !id || m.id===id;});
    if(!steps.length) return null;
    var next=normalize(state);
    steps.forEach(function(m){
      next.claimedMilestones.push(m.id);
      m.rewards.forEach(function(r){ credit(next,r); });
    });
    return {state:next};
  }

  window.CLAW_DATA.DOLLS.push.apply(window.CLAW_DATA.DOLLS,dolls);
  window.ClawWishData = {dolls:dolls,furniture:furniture,titles:titles,daily:daily,dailyDia:dailyDia,dailyFor:dailyFor,milestones:milestones,
    materials:materials,seeds:seeds,materialByKey:materialByKey,seedByKey:seedByKey,
    date:date,midnight:midnight,initial:initial,normalize:normalize,ready:ready,awards:awards,
    localWish:localWish,localClaim:localClaim};
})();
