/* 꼬마 재단사 양복점 · 상시 테마 크레인 (인형 14종)
   OPEN_AT 에 날짜('2027-01-15T00:00:00+09:00' 형식)를 넣으면 그때 열린다.
   날짜가 아닌 값이면 시장 계정에만 보인다 — 기계·배너·도감·칭호 모두(js/game.js seasonVisible). */
(function(){
  'use strict';
  var OPEN_AT = '미정';
  var data = window.CLAW_DATA;
  /* 이름표 · 이름 · 별 · 충돌 반지름(가로, 세로) · 도감 문구 */
  var rows = [
    ['button_chick','단추 병아리',1,null,'데굴데굴, 단추가 자꾸 먼저 가요.'],
    ['skein_lamb','실타래 아기양',1,[1.03,0.67],'잠깐 졸았는데 등이 다 풀렸어요.'],
    ['chalk','삼각 재단 초크',1,[1.03,0.89],'한쪽이 닳은 만큼 옷을 많이 그렸어요.'],
    ['shoes','꼬마 구두',1,[1.03,0.91],'새 신발이에요. 아직 한 걸음도 안 걸었어요.'],
    ['bowtie','체크 나비넥타이',1,[1.03,0.65],'반듯한가요? 살짝 삐뚤어야 멋인데요.'],
    ['pattern_dachshund','옷본 닥스훈트',2,[1.03,0.9],'제가 누르고 있을게요. 끝까지 닿거든요.'],
    ['pincushion_cat','핀쿠션 고양이',2,[0.88,1.03],'꾹꾹 눌러야 폭신해져요.'],
    ['sewing_hamster','재봉틀 햄스터',2,null,'조금만 돌렸는데 벌써 소매가 됐어요!'],
    ['beret_bear','체크 베레모 곰',2,[0.81,1.03],'어울려요? 아직 보지 마세요.'],
    ['apron_rabbit','레이스 앞치마 토끼',3,[0.86,1.03],'한 바퀴 돌아 봐야 길이를 알 수 있어요.'],
    ['count_fox','펠트 백작 여우',3,[0.79,1.03],'꼬리가 돋보이도록 뒷자락은 짧게 부탁하오.'],
    ['scissor_raccoon','가위 장인 너구리',3,[0.86,1.03],'자르기 전에 세 번 재요. 천은 한 장뿐이니까요.'],
    ['starcloak_swan','별빛 망토 백조',4,[1.03,0.95],'별은 안감에 숨겼어요. 돌아볼 때만 보이게요.'],
    ['little_tailor','꼬마 재단사',4,[0.85,1.03],'첫 손님 옷이에요. 별은 아직 다 못 달았어요.']
  ];
  var grades = ['easy','mid','hard','secret'], species = {pincushion_cat:'cat',sewing_hamster:'hamster'};
  var members = rows.map(function(row){
    var id = 'lt_'+row[0], grade = grades[row[2]-1];
    var model = data.DOLLS.find(function(d){return d.grade === grade;});
    var doll = {id:id,name:row[1],stars:row[2],grade:grade,desc:row[4],species:species[row[0]],
      weight:model.weight,grip:model.grip,size:model.size,cog:model.cog,c:model.c,
      img:'assets/dolls/'+id+'.png',imgScale:2.06};
    if(row[3]) doll.collisionAxes = row[3];
    data.DOLLS.push(doll);
    return id;
  });
  data.MACHINES.push({id:'little_tailor',cat:'theme',openAt:OPEN_AT,emoji:'🧵',name:'꼬마 재단사 양복점',short:'양복점',
    tint:'#B96854',roof:'#8A4A3B',blurb:'옷을 짓는 꼬마 재단사와 친구들 14종',dolls:members,imgBoost:1.10,
    skin:{id:'little-tailor',palette:{main:'#B96854',sub:'#747F58',cream:'#FFF4E2',point:'#B96854',butter:'#E8BE72',inner:'#FFF8EC',
        innerTop:'#F0DCC4',innerBot:'#F0DCC4',text:'#573C31'},
      decor:{starLights:true},
      scene:{
        dark:{
          sky:['#5B4138','#4A352E','#3A2A25'],glow1:'rgba(232,190,114,.32)',glow2:'rgba(200,160,214,.16)',
          star:'#E8BE72',floor1:'#5A4035',floor2:'#432F28',floorLine:'rgba(232,190,114,.18)',
          chute1:'#B96854',chute2:'#7A4336',chuteGloss:'rgba(255,248,236,.18)',
          glass:'rgba(255,244,226,.09)',glassEdge:'rgba(232,190,114,.42)',glassTop:'rgba(255,250,240,.55)',
          rail1:'#F3DDBF',rail2:'#A87850',railShine:'rgba(255,255,255,.45)',
          cord:'rgba(245,226,200,.42)',claw1:'#FFF1D8',claw2:'#E8BE72',claw3:'#A87436',
          text:'rgba(255,244,230,.84)',sub:'rgba(238,216,196,.62)',vignette:'rgba(28,16,12,.42)',drop:'rgba(232,190,114,.85)'
        },
        light:{
          sky:['#FFF8EC','#FBE9D8','#F5DCCB'],glow1:'rgba(255,236,200,.60)',glow2:'rgba(214,180,226,.20)',
          star:'#B96854',floor1:'#DDB48A',floor2:'#C99A6E',floorLine:'rgba(138,74,59,.20)',
          chute1:'#C97C67',chute2:'#9A5443',chuteGloss:'rgba(255,250,240,.45)',
          glass:'rgba(255,255,255,.44)',glassEdge:'rgba(185,104,84,.52)',glassTop:'rgba(255,253,248,.95)',
          rail1:'#FFF6E6',rail2:'#C99A6E',rail3:'#96683F',railShine:'rgba(255,255,255,.90)',
          cord:'rgba(110,76,58,.45)',claw1:'#FFF6E0',claw2:'#E8BE72',claw3:'#A87436',
          text:'rgba(87,60,49,.90)',sub:'rgba(110,84,72,.64)',vignette:'rgba(185,104,84,.08)',drop:'rgba(185,104,84,.80)'
        }
      }},
    collection:{titleId:'little_tailor_master',title:'첫 옷을 지은 손',icon:'title_little_tailor_master.png',
      titleDesc:'단추 하나, 실 한 가닥을 모아 첫 옷을 완성했어요.',
      intro:'작은 양복점에서 옷을 짓는 꼬마 재단사와 친구들을 만나 보세요.',
      claimTitle:true,coins:0}
  });
  data.EVENT_BANNERS.unshift({id:'little-tailor',kicker:'새 테마 뽑기',title:'꼬마 재단사 양복점',
    desc:'옷을 짓는 친구들 14종',image:'assets/ui/banner-little-tailor.jpg',centerCopy:'wide',
    openAt:OPEN_AT,action:{machine:'little_tailor'}});
})();
