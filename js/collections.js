(function(){
  'use strict';
  var DATA = window.CLAW_DATA;
  var dolls = new Map(DATA.DOLLS.map(function(d){ return [d.id,d]; }));
  var pools = new Map(DATA.MACHINES.filter(function(m){ return !m.locked; }).map(function(m){
    return [m.id,Array.from(new Set(m.dolls.filter(function(id){ return dolls.has(id); })))];
  }));
  var pushSources = {};
  if(window.ClawPushMachines) window.ClawPushMachines.ids().forEach(function(id){
    var def = window.ClawPushMachines.get(id);
    pushSources[(def && def.source) || id] = true;
  });
  /* ★4 기념 인형 — 어떤 기계 풀에도 넣지 않고, 누적 도감 수·완성 판정·시크릿 확률에서 뺀다. */
  var gifts = DATA.DOLLS.filter(function(d){ return !!d.commemorative; });
  var giftSet = new Set(gifts.map(function(d){ return d.id; }));
  var released = Array.from(new Set(Array.from(pools.values()).flat().concat(
    DATA.DOLLS.filter(function(d){return d.source === 'wish' || !!pushSources[d.source];}).map(function(d){return d.id;})
  ))).filter(function(id){ return !giftSet.has(id); });
  var releasedSet = new Set(released);
  /* 아직 열지 않은 기계(openAt · season.start)의 인형은 단계 보상 목표 수에서 뺀다 */
  var waiting = new Set(DATA.MACHINES.filter(function(m){ var at = m.openAt || (m.season && m.season.start); return at && !(Date.now() >= Date.parse(at)); })
    .map(function(m){ return pools.get(m.id) || []; }).flat());
  var openCount = released.filter(function(id){ return !waiting.has(id); }).length;
  var milestones = [
    [5,10],[10,20],[20,30],[30,50],[50,80],[75,100],[100,150],[125,200],
    [150,250],[200,400],[250,500],[300,600],[400,800],[500,1000]
  ].filter(function(row){ return row[0] <= openCount; }).map(function(row){
    return {id:'dex:'+row[0],name:row[0]+'종 수집',goal:row[0],coins:row[1]};
  });
  var machines = [
    ['a1',170,'동물들의 친구'],['a2',170,'먹거리 탐험가'],['a3',170,'숲속의 수집가'],
    ['t1',120,'달콤한 왕국의 주인'],['t2',120,'꿈을 모으는 자'],['t3',120,'대마법사'],
    ['s1',140,'산타의 특별한 친구']
  ].map(function(row,index){
    var m = DATA.MACHINES.find(function(machine){ return machine.id === row[0]; });
    return {id:'machine:'+row[0],machine:row[0],name:m.name,coins:row[1],
      titleId:'collection_'+row[0],title:row[2],badge:index,members:pools.get(row[0]) || []};
  });
  /* 푸쉬 뽑기 테마 기계도 '기계별 컬렉션' 보상에 들어간다 (예: 푸른 바다 친구들) */
  if(window.ClawPushMachines) window.ClawPushMachines.ids().forEach(function(id){
    var def = window.ClawPushMachines.get(id);
    if(!def || !def.title || !def.title.id) return;
    if(machines.some(function(g){ return g.titleId === def.title.id; })) return;
    var members = (def.title.machineGroup && def.title.machineGroup.members) || def.dolls || [];
    if(!members.length) return;
    machines.push({
      id:'machine:'+def.id, machine:def.id, name:def.name, coins:120,
      titleId:def.title.id, title:def.title.name, icon:def.title.icon || '',
      members:members
    });
  });
  DATA.MACHINES.forEach(function(m){
    if(m.collection) machines.push(Object.assign({id:'machine:'+m.id,machine:m.id,name:m.name,members:pools.get(m.id) || [],season:m.season || (m.openAt ? {start:m.openAt} : null)},m.collection));
  });
  /* 시즌 기계 컬렉션·칭호는 오픈 전에는 일반 유저에게 보이지 않는다(시장 계정만 미리보기).
     기계 데이터의 season.start 와 ClawCloud.isMayor() 를 그대로 따른다. */
  function mayorPreview(){
    try { return !!(window.ClawCloud && window.ClawCloud.isMayor && window.ClawCloud.isMayor()); } catch(e){ return false; }
  }
  function seasonGateVisible(season){
    if(!season) return true;
    var s = season.start ? Date.parse(season.start) : -Infinity;
    if(Date.now() >= s) return true;
    return mayorPreview();
  }
  function isGroupSeasonHidden(group){
    return !!(group && group.season && !seasonGateVisible(group.season));
  }
  var categories = { animal:'동물', food:'먹거리', color:'색상', story:'이야기' };
  // Unresolved designs stay unpublished until the corresponding released IDs are confirmed.
  var special = [
    ['hamster-school','animal','햄찌 유치원',40,'roborovski golden_sepia_banded golden_black_dominant dwarf_djungarian dwarf_pudding'],
    ['cat-keeper','animal','고양이 집사',50,'mainecoon ragdoll abyssinian siamese tuxedo cheesetabby'],
    ['forest-friends','animal','숲속의 작은 친구들',30,'redpanda fennec quokka acorn_squirrel'],
    ['rabbit-friends','animal','토끼는 못 참지',40,'clover_rabbit snow_bunny moon_rabbit'],
    ['fluffy-farm','animal','복슬복슬 목장',60,'alpaca_baby mochi_bear rainbow_alpaca'],
    ['fish-bread','food','붕어빵 논쟁',15,'redbean_fish choux_fish'],
    ['snack-day','food','오늘은 분식데이',30,'tteokbokki kimbap_chick takoyaki_octo eggroll_puppy'],
    ['bakery','food','갓 구운 빵 냄새',35,'food_pretzel food_croissant_fox apron_dog food_hotteok_squirrel'],
    ['breakfast','food','아침 먹고 가세요',25,'food_banana food_avocado food_fried_egg food_pancake_cat'],
    ['cafe','food','카페에서 만나요',60,'melon_frog food_bubbletea_bear food_milk_cat food_royal_tea_rabbit'],
    ['fruit-basket','food','과일 바구니',30,'food_banana food_avocado food_grapes food_cherry_twins'],
    ['strawberry-milk','color','딸기우유빛 세상',50,'cake_bear food_milk_cat','봄하얀 고양이'],
    ['lavender','color','라벤더 향기',40,'starlight_unicorn food_grapes','라벤 고양이'],
    ['yellow-birds','color','노랑노랑 병아리',25,'kimbap_chick tulip_duck food_egg_sushi_chick'],
    ['green-friends','color','초록이 좋아',35,'cactus_bear moss_frog clover_rabbit melon_frog'],
    ['rainbow','color','무지개 너머',70,'aurora_fox rainbow_jelly rainbow_alpaca','무지개 흰새'],
    ['little-garden','story','작은 정원',40,'cactus_bear mushroom_hedgehog tulip_duck cherry_deer'],
    ['sun-and-moon','story','해님과 달님',30,'sun_lion moon_rabbit'],
    ['good-luck','story','행운이 찾아왔어요',30,'clover_rabbit calico_orig quokka'],
    ['honey','story','꿀을 찾아서',25,'coin_fairy food_honey_bear'],
    ['royalty','story','마을의 왕족',70,'rainbow_alpaca','왕관밤 햄찌, 황금 호랑이'],
    ['underwater','story','바닷속 작은 세상',35,'cloud_sheep baby_seal rainbow_jelly otter_baby'],
    ['strange-friends','story','이상한 동물 친구들',60,'starlight_unicorn aurora_fox','댕청 용가리'],
    ['tea-time','story','달콤한 티타임',60,'food_royal_tea_rabbit food_star_churros food_pancake_cat cake_bear']
  ].map(function(row){
    return {id:'special:'+row[0],category:row[1],name:row[2],coins:row[3],
      members:row[4].split(' '),pending:row[5]};
  });

  /* 2026-12-22 🌿 자연·판타지관 12 → 24종 확장 메모
     · 신규 기준은 members 가 a3 풀에서 자동으로 24종이 된다(따로 적지 않는다).
     · 확장 전에 12종을 다 모은 저장은 완성 스냅샷(collectionCompleted['machine:a3'])으로
       계속 완성이다 — 뽑기·저장마다 remember() 가 기록해 둔 값이라 손대지 않고 그대로 쓴다.
       (스냅샷이 없는 신규 저장은 24종을 모두 모아야 완성 — 확장 전 12종만 모은 것으로는
        완성되지 않는다) */
  function found(profile,id){ return !!((profile.found || {})[id] || (profile.got || {})[id] > 0); }
  function isVisible(group){
    if(group.pending || !group.members.length || !group.members.every(function(id){ return releasedSet.has(id); })) return false;
    if(isGroupSeasonHidden(group)) return false;
    return true;
  }
  function progress(profile,group,total){
    var count = group.members ? group.members.filter(function(id){ return found(profile,id); }).length : total;
    var goal = group.members ? group.members.length : group.goal;
    var claimed = Object.prototype.hasOwnProperty.call(profile.collectionClaims || {},group.id);
    var qualified = goal > 0 && (count >= goal || (group.machine && !!(profile.collectionCompleted || {})[group.id]));
    return {count:count,goal:goal,complete:claimed || qualified,claimed:claimed,ready:qualified && !claimed};
  }
  function total(profile){ return released.filter(function(id){ return found(profile,id); }).length; }
  function groups(tab){
    var machineGroups = machines.filter(isVisible);
    var specialGroups = special.filter(isVisible);
    if(tab === 'special') return specialGroups;
    return milestones.concat(machineGroups, tab === 'all' ? specialGroups : []);
  }
  function remember(profile){
    machines.filter(isVisible).forEach(function(group){
      if(progress(profile,group,0).ready) profile.collectionCompleted[group.id] = true;
    });
  }
  function claim(profile,tab,id){
    var count = total(profile), claims = {}, coins = 0;
    groups(tab).forEach(function(group){
      if((id && id !== group.id) || !progress(profile,group,count).ready) return;
      claims[group.id] = group.coins;
      coins += group.coins;
    });
    return {claims:claims,coins:coins};
  }
  function machineIds(id){
    return Array.from(pools.keys()).filter(function(mid){ return pools.get(mid).includes(id); });
  }
  window.ClawCollections = {categories:categories,machines:machines,milestones:milestones,special:special,
    gifts:gifts, isGift:function(id){ return giftSet.has(id); },
    groups:groups,progress:progress,total:total,remember:remember,claim:claim,machineIds:machineIds,
    visible:isVisible, isGroupSeasonHidden:isGroupSeasonHidden};
})();
