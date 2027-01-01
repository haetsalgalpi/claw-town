/* 고백 연습실 · 2월 시즌 크레인 (인형 12종)
   2027-02-01 0시(한국 시간)에 저절로 열리고 02-28 이 지나면 닫힌다.
   그 전에는 시장 계정에만 보인다 — 기계·도감·칭호 모두(js/game.js seasonVisible). */
(function(){
  'use strict';
  var SEASON = {start:'2027-02-01T00:00:00+09:00',end:'2027-03-01T00:00:00+09:00',label:'2월 한정 · 02.01 ~ 02.28'};
  var data = window.CLAW_DATA;
  /* 이름표 · 이름 · 별 · 충돌 반지름(가로, 세로) · 도감 문구 */
  var rows = [
    ['letter','아홉 번 고친 편지',1,null,'이번엔 이름까지 썼어요. 받는 사람 이름은 아직이고요.'],
    ['paper','구겨진 첫 문장',1,null,'휴지통까지 갔다가 다시 나왔어요. 첫 문장이 꽤 괜찮았거든요.'],
    ['daisy','마지막 꽃잎 데이지',1,null,'한 장 남았어요. 답은 직접 물어보려고요.'],
    ['mic','떨리는 마이크',1,[0.67,1.03],'아직 안 켰어요. 켜진 줄 알고 다 말했지만요.'],
    ['parrot','카드 숨긴 앵무',2,[0.96,1.03],'뒤에 뭐 없어요. 정말이에요. 보지 마세요.'],
    ['crab','뒷걸음 꽃게',2,[1.03,0.8],'꽃은 제대로 가고 있죠? 저는 신경 쓰지 마세요.'],
    ['sloth','녹은 초코 나무늘보',2,[1.03,0.73],'거의 다 왔는데, 초콜릿이 먼저 녹았네요.'],
    ['flamingo','한 발만 내민 홍학',2,[0.64,1.03],'한 발은 갔어요. 나머지 한 발을 설득하는 중이에요.'],
    ['giraffe','목이 먼저 간 기린',3,[0.93,1.03],'인사만 하고 갈게요. 몸은 밖에 있어요.'],
    ['kangaroo','주머니 꽉 찬 캥거루',3,[0.82,1.03],'하나만 고르려고 했는데, 다 어울려서요.'],
    ['stove','볼 빨개진 꼬마 난로',3,[0.82,1.03],'불은 안 땠어요. 이름을 들었을 뿐이에요.'],
    ['bear','백 번째 곰',4,[0.91,1.03],'백 번 다 들었어요. 전부 좋은 말이었어요.']
  ];
  var grades = ['easy','mid','hard','secret'];
  var members = rows.map(function(row){
    var id = 'cfr_'+row[0], grade = grades[row[2]-1];
    var model = data.DOLLS.find(function(d){return d.grade === grade;});
    var doll = {id:id,name:row[1],stars:row[2],grade:grade,desc:row[4],
      weight:model.weight,grip:model.grip,size:model.size,cog:model.cog,c:model.c,
      img:'assets/dolls/'+id+'.png',imgScale:2.06};
    if(row[3]) doll.collisionAxes = row[3];
    data.DOLLS.push(doll);
    return id;
  });
  data.MACHINES.push({id:'confession_room',cat:'season',season:SEASON,emoji:'💌',name:'고백 연습실',short:'고백 연습실',
    tint:'#E98B84',roof:'#9A5B57',blurb:'하고 싶은 말을 몰래 연습하는 친구들 12종',dolls:members,imgBoost:1.10,
    skin:{id:'confession-room',palette:{main:'#E98B84',sub:'#9A5B57',cream:'#FFF4E6',point:'#C75F5C',butter:'#F3D08A',inner:'#FFF8EF',
        innerTop:'#F6DDD3',innerBot:'#F6DDD3',text:'#5E3A3A'},
      decor:{starLights:true},
      scene:{
        dark:{
          sky:['#6A434A','#53343C','#3F282F'],glow1:'rgba(243,208,138,.30)',glow2:'rgba(233,139,132,.20)',
          star:'#F3D08A',floor1:'#65444A',floor2:'#4A3036',floorLine:'rgba(243,208,138,.18)',
          chute1:'#C9736E',chute2:'#7E4848',chuteGloss:'rgba(255,248,236,.18)',
          glass:'rgba(255,238,230,.09)',glassEdge:'rgba(243,208,138,.42)',glassTop:'rgba(255,250,240,.55)',
          rail1:'#F8E2D2',rail2:'#B87E70',railShine:'rgba(255,255,255,.45)',
          cord:'rgba(248,226,210,.42)',claw1:'#FFF1E0',claw2:'#F3D08A',claw3:'#B07E45',
          text:'rgba(255,242,234,.84)',sub:'rgba(242,214,206,.62)',vignette:'rgba(32,14,18,.42)',drop:'rgba(243,208,138,.85)'
        },
        light:{
          sky:['#FFF8EF','#FDE9E0','#F8DAD2'],glow1:'rgba(255,236,200,.60)',glow2:'rgba(233,139,132,.18)',
          star:'#C75F5C',floor1:'#E3BBA2',floor2:'#CFA088',floorLine:'rgba(154,91,87,.20)',
          chute1:'#E98B84',chute2:'#A85F5B',chuteGloss:'rgba(255,250,240,.45)',
          glass:'rgba(255,255,255,.44)',glassEdge:'rgba(199,95,92,.50)',glassTop:'rgba(255,253,248,.95)',
          rail1:'#FFF6EC',rail2:'#D79E8C',rail3:'#A06A5C',railShine:'rgba(255,255,255,.90)',
          cord:'rgba(120,76,70,.45)',claw1:'#FFF6E6',claw2:'#F3D08A',claw3:'#B07E45',
          text:'rgba(94,58,58,.90)',sub:'rgba(118,82,78,.66)',vignette:'rgba(199,95,92,.08)',drop:'rgba(199,95,92,.80)'
        }
      }},
    collection:{titleId:'confession_room_master',title:'백한 번째 고백',icon:'title_confession_room_master.png',
      titleDesc:'백 번의 연습 끝에 하고 싶던 말을 꺼냈어요.',
      intro:'하고 싶은 말을 몰래 연습하는 친구들을 만나 보세요.',
      claimTitle:true,coins:0}
  });
  data.EVENT_BANNERS.unshift({id:'confession-room',kicker:'2월 시즌',title:'고백 연습실',
    desc:'하고 싶던 말을 연습하는 친구들 12종',image:'assets/banners/confession_room.webp',centerCopy:'left',
    season:SEASON,action:{machine:'confession_room'}});
})();
