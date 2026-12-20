/* =========================================================
   r4-lost-mitten.js — 🧤 잃어버린 한 짝 보관소 (2027-01 시즌) 시즌 번들
   · 기본 번들에는 이 콘텐츠가 들어 있지 않다.
   · 2027-01-01 00:00 KST 오픈 후 또는 클로타운 시장 계정에서만
     js/season-loader.js 가 이 파일과 css/r4-lost-mitten.css 를 싣는다.
   · 구성: 인형 12종(lmd_*) · 시즌 기계 1대 · 마을 배너 · 영문 번역 · 광산 재능
   ========================================================= */
(function(){
  'use strict';
  var S = window.ClawSeason;
  if(!S || S.has('lost_mitten_desk')) return;

  var DOLLS = [
    { id:'lmd_mitten', name:'손모아장갑', grade:'easy', stars:1, weight:1.10, size:1.06, grip:0.80,
          cog:{x:0.02,y:0.10},
          img:'assets/dolls/lmd_mitten.png', imgScale:2.06,
          c:{body:'#f7eddd',top:'#fff8ee',dark:'#e0cfb4',belly:'#fff8ee',accent:'#f4a65c',accent2:'#7d9bb0',eye:'#584135',blush:'#f4b58a'},
          desc:'손등에 청회색 눈길 자수가 한 굽이만 놓인 채 실 끝이 끊겨 있어요. 귤색 골지 손목 밴드를 두른 몰랑한 기모 장갑 한 짝. 나머지 한 굽이는 어느 수선사의 앞치마 위에서 기다린대요.',
          tip:'한 짝뿐이라 엄지가 옆으로 튀어나와 집게가 자꾸 기울어요' },
    { id:'lmd_moa', name:'짝찾기 수선사 모아', grade:'secret', stars:4, weight:1.00, size:1.06, grip:0.50,
          cog:{x:0.00,y:0.04},
          img:'assets/dolls/lmd_moa.png', imgScale:2.06,
          c:{body:'#f4a65c',top:'#ffd9a8',dark:'#c97c3a',belly:'#fff8ee',accent:'#7d9bb0',accent2:'#f6d38c',eye:'#584135',blush:'#f4a07a'},
          desc:'보관소 문패를 매일 닦는 꼬마 수선사. 귤색 실뭉치처럼 올린 머리에 눈꽃 단추핀을 꽂고 겨울 털망토를 두른 모습이에요. 한 손에 든 귤색 실뭉치와 앞치마에 놓인 끊긴 눈길 자수가 만나면, 잃어버린 짝의 이야기가 다시 이어지기 시작한답니다.',
          tip:'치렁치렁한 털망토와 실뭉치가 넓게 퍼져 집게가 실 끝만 물어요' },
    { id:'lmd_earmuffs', name:'보송 귀마개', grade:'easy', stars:1, weight:1.02, size:1.04, grip:0.76,
          cog:{x:0.00,y:-0.02},
          img:'assets/dolls/lmd_earmuffs.png', imgScale:2.06,
          c:{body:'#f7eddd',top:'#fff8ee',dark:'#dcc9ae',belly:'#fff8ee',accent:'#7d9bb0',accent2:'#f4a65c',eye:'#584135',blush:'#f4a98a'},
          desc:'머리띠 위 보송한 두 퍼프 중 오른쪽 퍼프에만 입김 구름 자수의 반쪽이 놓여 있어요. 따뜻한 숨을 후— 불면 나머지 반쪽 구름이 어디선가 나타날 것 같아요.',
          tip:'복슬복슬한 퍼프 두 개가 위로 솟아 집게가 털만 잡혀요' },
    { id:'lmd_scarf', name:'도톰 목도리', grade:'easy', stars:1, weight:1.00, size:1.04, grip:0.78,
          cog:{x:0.00,y:0.04},
          img:'assets/dolls/lmd_scarf.png', imgScale:2.06,
          c:{body:'#f7eddd',top:'#fff8ee',dark:'#dcc9ae',belly:'#fff8ee',accent:'#f4a65c',accent2:'#7d9bb0',eye:'#584135',blush:'#f4a98a'},
          desc:'목도리 끝자락에 따뜻한 입김 구름의 오른쪽 절반이 수놓여 있어요. 술 가닥을 따라가면 반쪽 구름을 머리에 이고 있는 친구가 떠올라요.',
          tip:'목도리 술 가닥이 길게 늘어져 집게가 자꾸 흘려요' },
    { id:'lmd_top', name:'비틀비틀 팽이', grade:'easy', stars:1, weight:1.06, size:1.02, grip:0.76,
          cog:{x:0.00,y:0.10},
          img:'assets/dolls/lmd_top.png', imgScale:2.06,
          c:{body:'#f7eddd',top:'#fff8ee',dark:'#c99b62',belly:'#fff8ee',accent:'#f4a65c',accent2:'#d2604a',eye:'#584135',blush:'#f4a98a'},
          desc:'한참 돌다가 이제 막 멈추려는 팽이. 몸통에 눈사람의 아래쪽 눈덩이가 그려져 있어요. 위쪽 반은 어느 하얀 친구가 이고 있대요.',
          tip:'비틀비틀 기운 몸통 때문에 집게가 꼭지에서 미끄러져요' },
    { id:'lmd_beetle', name:'칸칸 서랍 장수풍뎅이', grade:'hard', stars:3, weight:1.16, size:1.04, grip:0.60,
          cog:{x:0.00,y:0.02},
          img:'assets/dolls/lmd_beetle.png', imgScale:2.06,
          c:{body:'#3f5868',top:'#5f7c90',dark:'#2a3e4c',belly:'#f7eddd',accent:'#f4a65c',accent2:'#7d9bb0',eye:'#2a2a33',blush:'#d2604a'},
          desc:'분실물 서랍 세 칸을 등에 진 장수풍뎅이. 맨 위 서랍 앞면에 눈사람의 위쪽 반쪽과 작은 모자가 그려져 있어요. 서랍 틈으로 귤색 실 한 가닥이 삐져나와 있답니다.',
          tip:'각진 서랍장과 뿔이 위로 솟아 집게가 모서리만 물어요' },
    { id:'lmd_sparrow', name:'겨울 참새', grade:'mid', stars:2, weight:0.88, size:1.00, grip:0.70,
          cog:{x:0.00,y:0.04},
          img:'assets/dolls/lmd_sparrow.png', imgScale:2.06,
          c:{body:'#8a5e3b',top:'#b08055',dark:'#63422a',belly:'#f7eddd',accent:'#f4a65c',accent2:'#fff8ee',eye:'#2e2018',blush:'#f4a98a'},
          desc:'추위에 몸을 동그랗게 부풀린 겨울 참새. 날개 안쪽에 감 잎과 꼭지 자수가 반만 놓여 있어요. 어느 지갑 속에서 빨간 감 반쪽이 기다린대요.',
          tip:'부푼 깃털이 동글동글해서 집게가 털 끝만 스쳐요' },
    { id:'lmd_purse', name:'동글 지갑', grade:'mid', stars:2, weight:1.12, size:1.06, grip:0.66,
          cog:{x:0.04,y:0.08},
          img:'assets/dolls/lmd_purse.png', imgScale:2.06,
          c:{body:'#f7eddd',top:'#fff8ee',dark:'#d4be9e',belly:'#fff8ee',accent:'#f4a65c',accent2:'#f6d38c',eye:'#584135',blush:'#d2604a'},
          desc:'배가 빵빵한 동글 동전 지갑. 앞면엔 감 열매의 오른쪽 반쪽이 수놓여 있고, 클래스프 옆 틈으로 별무늬 동전 하나가 슬쩍 얼굴을 내밀어요. 잃어버린 감의 다른 반쪽은 어느 참새의 날개 속에 있다고 해요.',
          tip:'동그란 금속 클래스프가 무거워 앞쪽으로 자꾸 쏠려요' },
    { id:'lmd_ferret', name:'도르르 줄자 족제비', grade:'mid', stars:2, weight:1.00, size:1.02, grip:0.70,
          cog:{x:0.00,y:0.08},
          img:'assets/dolls/lmd_ferret.png', imgScale:2.06,
          c:{body:'#f7eddd',top:'#fff8ee',dark:'#c8b08e',belly:'#fff8ee',accent:'#f4a65c',accent2:'#7d9bb0',eye:'#4a3322',blush:'#f4a98a'},
          desc:'두 앞발로 옷감 줄자를 꼭 붙잡고 도르르 몸을 감아 앉은 족제비. 줄자 눈금 사이로 금실 별 세 개가 이어진 삼각형 별자리가 수놓여 있어요. 꼬리 소용돌이를 따라가면 반짝이는 다른 반쪽 별이 나타난대요.',
          tip:'줄자 끝이 꼬리에서 동그랗게 말려 집게가 자꾸 걸려요' },
    { id:'lmd_mirror', name:'반짝 손거울', grade:'mid', stars:2, weight:1.06, size:1.04, grip:0.68,
          cog:{x:0.00,y:0.06},
          img:'assets/dolls/lmd_mirror.png', imgScale:2.06,
          c:{body:'#f4a65c',top:'#ffd08a',dark:'#c27a3a',belly:'#3f5868',accent:'#f6d38c',accent2:'#7d9bb0',eye:'#584135',blush:'#f4a98a'},
          desc:'겨울 밤하늘만 비추는 반짝 손거울. 유리면에 별 세 개가 이어진 삼각형 별자리가 금실로 수놓여 있어요. 줄자 눈금을 따라온 별들은 거울 속에서 반짝이며 기다린대요.',
          tip:'둥근 거울 테두리가 매끈해 집게가 자꾸 미끄러져요' },
    { id:'lmd_mole', name:'쏙쏙 두더지', grade:'hard', stars:3, weight:0.98, size:1.04, grip:0.62,
          cog:{x:0.00,y:0.02},
          img:'assets/dolls/lmd_mole.png', imgScale:2.06,
          c:{body:'#56616e',top:'#7d8a99',dark:'#3a4450',belly:'#f7eddd',accent:'#f7d9c7',accent2:'#f4a65c',eye:'#241e1a',blush:'#f4a98a'},
          desc:'땅속에서 잃어버린 물건을 찾아 쏙 올라오는 두더지. 이마에 겨울나무의 뿌리 반쪽이 오트밀 실로 수놓여 있어요. 땅 위의 반쪽 나무는 어느 옷걸이가 기억하고 있답니다.',
          tip:'커다란 삽발이를 앞으로 내밀어 무게가 앞쪽으로 쏠려요' },
    { id:'lmd_coatrack', name:'겨울나무 옷걸이', grade:'hard', stars:3, weight:0.96, size:1.04, grip:0.58,
          cog:{x:0.00,y:0.04},
          img:'assets/dolls/lmd_coatrack.png', imgScale:2.06,
          c:{body:'#f7eddd',top:'#fff8ee',dark:'#c9a273',belly:'#fff8ee',accent:'#7d9bb0',accent2:'#fffdf8',eye:'#584135',blush:'#f4a98a'},
          desc:'겨울 보관소 문 앞에 서 있는 나무 옷걸이. 몸통에 겨울나무의 앙상한 윗가지가 수놓여 있고, 땅속 뿌리 반쪽을 잊고 있어요. 어느 두더지의 이마가 그 반쪽을 기억한대요.',
          tip:'키가 크고 가지가 뻗어 있어 집게가 가지 끝만 잡아요' }
  ];

  var MACHINE =     { id:'lost_mitten_desk', cat:'season', emoji:'🧤', name:'잃어버린 한 짝 보관소', short:'한 짝 보관소',
      key:'lost_mitten_desk',
      tint:'#F4A65C', roof:'#D2604A',
      imgBoost:1.10,
      season:{ start:'2027-01-01T00:00:00+09:00', end:'2027-02-01T00:00:00+09:00',
               label:'1월 한정 · 01.01 ~ 01.31' },
      dolls:['lmd_mitten','lmd_earmuffs','lmd_scarf','lmd_top',
             'lmd_sparrow','lmd_purse','lmd_ferret','lmd_mirror',
             'lmd_beetle','lmd_mole','lmd_coatrack','lmd_moa'],
      blurb:'겨울이 끝나기 전, 짝을 찾아 주는 분실물 보관소 · 12종',
      intro:'겨울이 끝나기 전, 마을 골목 끝에 작은 분실물 보관소가 문을 열었어요! 한 짝만 남은 장갑과 목도리, 잃어버린 지갑과 손거울. 끊긴 자수 한 가닥을 따라가면 잃어버린 짝이 서로를 찾아 준답니다.',
      skin:{
        id:'lost-mitten-desk', name:'잃어버린 한 짝 보관소',
        /* 귤 껍질 · 서리 청회 · 오트밀 — 따뜻한 실내와 차가운 서리가 만나는 1월 보관소 */
        palette:{ main:'#F4A65C', sub:'#7D9BB0', cream:'#F7EDDD', point:'#D2604A',
                  butter:'#F6D38C', inner:'#FFF8EE', innerTop:'#E7D5BD',
                  innerBot:'#E7D5BD', text:'#584135' },
        decor:{ starLights:true, noDollShadow:false },
        fx:{ win:'snow' },
        scene:{
          /* 밤 — 서리 청회 배경에 작은 스탠드의 따뜻한 귤빛 */
          dark:{
            sky:['#4A6577','#3F5868','#334A59'], glow1:'rgba(244,166,92,.34)', glow2:'rgba(125,155,176,.18)',
            star:'#F6D38C', floor1:'#3F5868', floor2:'#2E4350', floorLine:'rgba(246,211,140,.18)',
            chute1:'#7D9BB0', chute2:'#3F5868', chuteGloss:'rgba(255,250,240,.16)',
            glass:'rgba(230,240,246,.10)', glassEdge:'rgba(246,211,140,.42)', glassTop:'rgba(255,252,245,.55)',
            rail1:'#F6E6CC', rail2:'#B88A5A', railShine:'rgba(255,255,255,.45)',
            cord:'rgba(240,225,200,.42)', claw1:'#FFF3DC', claw2:'#F4C28A', claw3:'#B98048',
            text:'rgba(255,244,230,.82)', sub:'rgba(210,225,235,.60)', vignette:'rgba(10,20,28,.42)',
            drop:'rgba(246,211,140,.85)'
          },
          /* 낮 — 오트밀 수납장 벽과 귤색 서랍 손잡이, 창으로 드는 겨울 햇살 */
          light:{
            sky:['#FFF8EE','#F7EDDD','#EFE0CB'], glow1:'rgba(244,166,92,.40)', glow2:'rgba(125,155,176,.14)',
            star:'#D2604A', floor1:'#EBDCC6', floor2:'#DECAB0', floorLine:'rgba(125,155,176,.26)',
            chute1:'#F4A65C', chute2:'#C27A3A', chuteGloss:'rgba(255,250,240,.50)',
            glass:'rgba(255,255,255,.46)', glassEdge:'rgba(125,155,176,.62)', glassTop:'rgba(255,253,248,.95)',
            rail1:'#FFFDF8', rail2:'#F4A65C', rail3:'#C27A3A', railShine:'rgba(255,255,255,.90)',
            cord:'rgba(120,90,70,.42)', claw1:'#FFF8EE', claw2:'#F4C28A', claw3:'#B98048',
            text:'rgba(88,65,53,.90)', sub:'rgba(110,88,76,.62)', vignette:'rgba(125,155,176,.10)',
            drop:'rgba(125,155,176,.85)'
          }
        }
      },
      banners:[
        { tag:'NEW', emoji:'🧤', title:'잃어버린 한 짝 보관소 오픈!',
          body:'한 짝만 남은 장갑과 목도리, 잃어버린 지갑과 손거울까지 — 1월 한정 인형 12종.', tint:'#F4A65C' },
        { tag:'SECRET', emoji:'🧵', title:'짝찾기 수선사 모아',
          body:'끊긴 첫 눈길 자수를 이어 주는 시크릿이 찾아와요', tint:'#7D9BB0' }
      ],
      collection:{
        titleId:'lost_mitten_desk_master', title:'한 짝을 잇는 수선사',
        icon:'title_lost_mitten_desk_master.png',
        titleDesc:'겨울이 끝나기 전, 흩어져 있던 반쪽들이 하나씩 짝을 찾았어요. 끊긴 자수 끝에 실 한 가닥을 이어 준 당신의 손끝이 이 겨울 가장 따뜻한 봄이었답니다.',
        intro:'겨울이 끝나기 전, 마을 골목 끝의 작은 분실물 보관소 · 12종',
        claimTitle:true, coins:0
      }
    };

  var BANNER =     { id:'lost-mitten-desk', kicker:'1월 시즌', title:'잃어버린 한 짝 보관소',
      desc:'겨울이 끝나기 전, 짝을 찾아 주는 분실물 보관소 · 인형 12종',
      image:'assets/ui/banner-lost-mitten-desk.jpg', centerCopy:true,
      season:{ start:'2027-01-01T00:00:00+09:00', end:'2027-02-01T00:00:00+09:00' },
      action:{ machine:'lost_mitten_desk' } };

  /* 광산 재능 매핑 — js/mine-data.js 가 ClawSeason.talents 를 읽어 TALENT_OF 에 합친다 */
  var TALENTS = {
    lmd_beetle:0, lmd_coatrack:3, lmd_earmuffs:1, lmd_ferret:8, lmd_mirror:11, lmd_mitten:7,
    lmd_moa:5, lmd_mole:6, lmd_purse:9, lmd_scarf:1, lmd_sparrow:2, lmd_top:4
  };

  /* 영문 번역 — js/i18n-en.js 에서 옮긴 2027-01 시즌 문구 */
  var I18N_EN_R4 = {
    "손모아장갑": "Hand-in-Hand Mitten",
    "짝찾기 수선사 모아": "Moa, the Match-Finding Mender",
    "보송 귀마개": "Fluffy Earmuffs",
    "도톰 목도리": "Cozy Scarf",
    "비틀비틀 팽이": "Wobbly Top",
    "칸칸 서랍 장수풍뎅이": "Drawer-Chest Rhino Beetle",
    "겨울 참새": "Winter Sparrow",
    "동글 지갑": "Round Coin Purse",
    "도르르 줄자 족제비": "Tape Measure Ferret",
    "반짝 손거울": "Twinkle Hand Mirror",
    "쏙쏙 두더지": "Peekaboo Mole",
    "겨울나무 옷걸이": "Winter-Tree Coat Rack",
    "손등에 청회색 눈길 자수가 한 굽이만 놓인 채 실 끝이 끊겨 있어요. 귤색 골지 손목 밴드를 두른 몰랑한 기모 장갑 한 짝. 나머지 한 굽이는 어느 수선사의 앞치마 위에서 기다린대요.": "A plush mitten with a single curve of blue-grey snow-path embroidery on its back, the thread end left trailing. It wears a warm tangerine ribbed cuff — the other curve is said to be waiting on a mender's apron.",
    "보관소 문패를 매일 닦는 꼬마 수선사. 귤색 실뭉치처럼 올린 머리에 눈꽃 단추핀을 꽂고 겨울 털망토를 두른 모습이에요. 한 손에 든 귤색 실뭉치와 앞치마에 놓인 끊긴 눈길 자수가 만나면, 잃어버린 짝의 이야기가 다시 이어지기 시작한답니다.": "The little mender who polishes the lost-and-found sign every day. Her hair is piled up like a tangerine yarn ball, pinned with a snowflake button, and she wears a fluffy winter cape. When the yarn ball in her hand meets the broken snow-path on her apron, a lost pair's story starts to mend again.",
    "머리띠 위 보송한 두 퍼프 중 오른쪽 퍼프에만 입김 구름 자수의 반쪽이 놓여 있어요. 따뜻한 숨을 후— 불면 나머지 반쪽 구름이 어디선가 나타날 것 같아요.": "Only the right puff of its two fluffy cushions carries half of a warm-breath cloud embroidery. Breathe out warm air, and the other half of the cloud seems almost to appear.",
    "목도리 끝자락에 따뜻한 입김 구름의 오른쪽 절반이 수놓여 있어요. 술 가닥을 따라가면 반쪽 구름을 머리에 이고 있는 친구가 떠올라요.": "The right half of a warm-breath cloud is embroidered on its tasseled end. Follow the tassels, and a friend wearing the other half of the cloud on its head comes to mind.",
    "한참 돌다가 이제 막 멈추려는 팽이. 몸통에 눈사람의 아래쪽 눈덩이가 그려져 있어요. 위쪽 반은 어느 하얀 친구가 이고 있대요.": "A spinning top just about to stop after a long spin. Half of a snowman's lower body is painted on its side. The upper half is said to sit on someone snowy.",
    "분실물 서랍 세 칸을 등에 진 장수풍뎅이. 맨 위 서랍 앞면에 눈사람의 위쪽 반쪽과 작은 모자가 그려져 있어요. 서랍 틈으로 귤색 실 한 가닥이 삐져나와 있답니다.": "A rhino beetle carrying three lost-and-found drawers on its back. Painted on the top drawer is the upper half of a snowman with its little hat. A tangerine thread peeks out from a drawer seam.",
    "추위에 몸을 동그랗게 부풀린 겨울 참새. 날개 안쪽에 감 잎과 꼭지 자수가 반만 놓여 있어요. 어느 지갑 속에서 빨간 감 반쪽이 기다린대요.": "A winter sparrow puffed up into a round ball against the cold. Half of a persimmon's leaf and stem is embroidered inside its wing. The other orange half is said to wait inside a little purse.",
    "배가 빵빵한 동글 동전 지갑. 앞면엔 감 열매의 오른쪽 반쪽이 수놓여 있고, 클래스프 옆 틈으로 별무늬 동전 하나가 슬쩍 얼굴을 내밀어요. 잃어버린 감의 다른 반쪽은 어느 참새의 날개 속에 있다고 해요.": "A plump little coin purse. The right half of a persimmon is embroidered on its front, and a star-patterned coin peeks out beside the clasp. The other half of the persimmon is said to hide inside a sparrow's wing.",
    "두 앞발로 옷감 줄자를 꼭 붙잡고 도르르 몸을 감아 앉은 족제비. 줄자 눈금 사이로 금실 별 세 개가 이어진 삼각형 별자리가 수놓여 있어요. 꼬리 소용돌이를 따라가면 반짝이는 다른 반쪽 별이 나타난대요.": "A ferret curled up hugging a cloth tape measure with both front paws. Between the numberless marks runs a gold-thread triangle of three connected stars. Follow the curl of its tail to find the other twinkling half.",
    "겨울 밤하늘만 비추는 반짝 손거울. 유리면에 별 세 개가 이어진 삼각형 별자리가 금실로 수놓여 있어요. 줄자 눈금을 따라온 별들은 거울 속에서 반짝이며 기다린대요.": "A hand mirror that reflects only the winter night sky. On its glass, three stars are stitched in gold thread into a connected triangle. The stars that followed the tape marks wait sparkling in the mirror.",
    "땅속에서 잃어버린 물건을 찾아 쏙 올라오는 두더지. 이마에 겨울나무의 뿌리 반쪽이 오트밀 실로 수놓여 있어요. 땅 위의 반쪽 나무는 어느 옷걸이가 기억하고 있답니다.": "A mole that pops up from underground after lost things. The root half of a winter tree is embroidered on its brow in oatmeal thread. The tree's other half above ground is remembered by a certain coat rack.",
    "겨울 보관소 문 앞에 서 있는 나무 옷걸이. 몸통에 겨울나무의 앙상한 윗가지가 수놓여 있고, 땅속 뿌리 반쪽을 잊고 있어요. 어느 두더지의 이마가 그 반쪽을 기억한대요.": "A tree-shaped coat rack standing by the door of the winter lost-and-found. The bare upper branches of a winter tree are embroidered on its trunk, while it has forgotten the half that lies underground. A certain mole's brow remembers it.",
    "한 짝뿐이라 엄지가 옆으로 튀어나와 집게가 자꾸 기울어요": "It's only one mitten, so its thumb sticks out to the side and the claw keeps tilting.",
    "치렁치렁한 털망토와 실뭉치가 넓게 퍼져 집게가 실 끝만 물어요": "Her trailing cape and yarn ball spread wide, so the claw only catches the thread end.",
    "복슬복슬한 퍼프 두 개가 위로 솟아 집게가 털만 잡혀요": "Two fluffy puffs stick up on top, so the claw grabs only fluff.",
    "목도리 술 가닥이 길게 늘어져 집게가 자꾸 흘려요": "Its long tassels trail down, so the claw keeps letting go.",
    "비틀비틀 기운 몸통 때문에 집게가 꼭지에서 미끄러져요": "Its wobbling body makes the claw slip right off the handle.",
    "각진 서랍장과 뿔이 위로 솟아 집게가 모서리만 물어요": "The boxy drawers and tall horn leave the claw grabbing only corners.",
    "부푼 깃털이 동글동글해서 집게가 털 끝만 스쳐요": "Its puffed-up feathers are so round that the claw just brushes the tips.",
    "동그란 금속 클래스프가 무거워 앞쪽으로 자꾸 쏠려요": "The round metal clasp is heavy and pulls it forward.",
    "줄자 끝이 꼬리에서 동그랗게 말려 집게가 자꾸 걸려요": "The tape end curls up at its tail, so the claw keeps snagging.",
    "둥근 거울 테두리가 매끈해 집게가 자꾸 미끄러져요": "Its round mirror rim is so smooth that the claw keeps slipping.",
    "커다란 삽발이를 앞으로 내밀어 무게가 앞쪽으로 쏠려요": "Its big scoop paws stretch forward, tipping its weight to the front.",
    "키가 크고 가지가 뻗어 있어 집게가 가지 끝만 잡아요": "It's tall and branchy, so the claw only catches the branch tips.",
    "잃어버린 한 짝 보관소": "The Lost Mitten Desk",
    "한 짝 보관소": "Lost Mitten Desk",
    "1월 한정 · 01.01 ~ 01.31": "January only · 01.01 – 01.31",
    "겨울이 끝나기 전, 짝을 찾아 주는 분실물 보관소 · 12종": "A lost-and-found that reunites missing pairs before winter ends · 12 pals",
    "겨울이 끝나기 전, 마을 골목 끝에 작은 분실물 보관소가 문을 열었어요! 한 짝만 남은 장갑과 목도리, 잃어버린 지갑과 손거울. 끊긴 자수 한 가닥을 따라가면 잃어버린 짝이 서로를 찾아 준답니다.": "Before winter ends, a tiny lost-and-found opens at the end of the alley! A mitten without its mate, a scarf, a lost purse and hand mirror. Follow the trailing embroidery thread and lost pairs will find each other.",
    "🧤 잃어버린 한 짝 보관소 오픈!": "🧤 The Lost Mitten Desk is open!",
    "잃어버린 한 짝 보관소 오픈!": "The Lost Mitten Desk is open!",
    "한 짝만 남은 장갑과 목도리, 잃어버린 지갑과 손거울까지 — 1월 한정 인형 12종.": "From a lone mitten and scarf to a lost purse and hand mirror — 12 January-only plushies.",
    "끊긴 첫 눈길 자수를 이어 주는 시크릿이 찾아와요": "A secret friend who mends the broken first-snow-path embroidery is on her way.",
    "한 짝을 잇는 수선사": "The Mender of Lost Pairs",
    "겨울이 끝나기 전, 흩어져 있던 반쪽들이 하나씩 짝을 찾았어요. 끊긴 자수 끝에 실 한 가닥을 이어 준 당신의 손끝이 이 겨울 가장 따뜻한 봄이었답니다.": "Before winter ended, every scattered half found its match one by one. Your fingertips, tying a loose thread to the broken stitch, were the warmest spring of this winter.",
    "겨울이 끝나기 전, 마을 골목 끝의 작은 분실물 보관소 · 12종": "A tiny lost-and-found at the end of the alley before winter ends · 12 pals",
    "잃어버린 한 짝 보관소 인형 100% 수집": "Collect 100% of The Lost Mitten Desk plushies",
    "1월 시즌": "January Season",
    "겨울이 끝나기 전, 짝을 찾아 주는 분실물 보관소 · 인형 12종": "A lost-and-found that reunites missing pairs before winter ends · 12 pals",
    "상시 3 · 테마 6 · 시즌 2 · 마을 친구 184명": "3 always-on · 6 themed · 2 seasonal · 184 town pals",
    "184종": "184 pals",
    "시즌 전체 보기": "All seasons",
    "시즌 뽑기": "Seasonal arcade",
    "🧤 시즌 전체 보기": "🧤 All seasons",
    "🧤 시즌 뽑기": "🧤 Seasonal arcade"
  };

  S.add({ id:'lost_mitten_desk', dolls:DOLLS, machine:MACHINE, banner:BANNER,
           talents:TALENTS, i18nEn:I18N_EN_R4 });
  window.ClawR4Mitten = { id:'lost_mitten_desk', loaded:true };
})();
