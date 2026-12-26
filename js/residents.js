(function(){
'use strict';
const cast={
  "ethan_sd": {
    "name": "에단",
    "lines": [
      "아, 마침 잘 만났어요. 저쪽 길에 첫 꽃이 폈거든요.",
      "소매에 흙이요? 아침에 분갈이를 좀 했어요.",
      "옆집에서 난 쿵 소리… 저예요. 수박을 놓쳐서요.",
      "씨앗 봉투엔 꼭 날짜를 써 둬요. 제 기억력보단 낫거든요.",
      "가끔은 꽃보다 새잎이 더 반가워요.",
      "우물에 빌 소원이요? 음… 올해는 오이가 곧게 자랐으면요.",
      "리나가 당근을 심었대요. 토끼 인형 생일 선물로요.",
      "이 길로 가실래요? 나무 그늘이 길게 져요.",
      "텃밭에 팻말을 세웠더니 참새가 횃대로 쓰더라고요.",
      "혹시 민트 좋아하세요? 저희 집에 한… 백 포기쯤 있어요.",
      "어제 파코 씨가 화분 받침을 고쳐 주셨어요. 삐걱 소리 들으셨죠?",
      "꽃 이름을 모를 땐 수첩에 그려 둬요. 제가 봐도 어렵지만요.",
      "손바닥 좀 펴 보세요. 아, 무당벌레가 날아갔네요.",
      "정원에 의자를 두길 잘했어요. 일하다 쉬는 법을 배웠거든요.",
      "해바라기 키를 재다가 제 키도 오랜만에 재 봤어요.",
      "저도 처음엔 잡초에 정성껏 물을 줬답니다.",
      "이상하죠? 집이 코앞인데 조금 더 걷고 싶네요.",
      "빗소리에 잠이 깨면 물뿌리개부터 내려놔요.",
      "꽃잎 한 장이 수첩에 붙어 왔어요. 이대로 책갈피를 하려고요.",
      "다음에 마주치면 제가 먼저 인사할게요. 오늘은 한발 늦었네요."
    ],
    "castle": [
      [
        "물을 주다 고개를 들었는데, 해바라기 옆으로 성이 딱 보이네요.",
        "저 성이 원래 저렇게 컸나요? 나무가 좀 자라면 가려질 줄 알았는데요."
      ],
      [
        "작년 정원 수첩을 봤어요. 해가 성 뒤로 지는 건 한 번도 안 적어 뒀더군요.",
        "저기 보이는 걸 순서대로 말해 봤는데요. 저도 모르게 성을 건너뛰었어요."
      ],
      [
        "정원에서 성까지 걸으면 얼마나 걸릴까요? 오늘은 물도 일찍 다 줬는데.",
        "성 쪽 언덕에 뭐가 자라는지 궁금해요. 수첩 한 장 비워 뒀어요."
      ]
    ]
  },
  "paco_sd": {
    "name": "파코",
    "lines": [
      "손에 묻은 거? 아하, 아침에 칠한 의자랑 같은 색이지?",
      "공방 문소리가 달라졌지? 기름 한 방울이면 되더라고.",
      "단추 하나 주웠는데 주머니에 구멍이 났네. 이런.",
      "나무를 깎기 전에 결부터 봐. 어디로 가고 싶은지 보이거든.",
      "제일 아끼는 연장은 이 자야. 눈금이 거의 다 닳았지.",
      "리나가 토끼 침대를 주문했어. 베개는 두 개라더군.",
      "이 벤치, 내가 처음 만든 거야. 아직도 튼튼하지?",
      "에단네 화분 받침을 고치러 갔다가 오이 세 개를 받아 왔어.",
      "망치가 사라져서 한참 찾았지. 왼손에 있더라니까.",
      "의자 다리 하나를 줄였더니 나머지 셋도 줄여야겠더군.",
      "바느질할 땐 숨을 좀 쉬어. 나도 가끔 까먹어.",
      "공방에선 콧노래가 시계야. 세 곡쯤 부르면 풀이 마르거든.",
      "그 인형 앉힐 자리는 정했어? 볕 좋은 쪽이 좋겠네.",
      "다 만든 줄 알았는데 나사가 하나 남았지 뭐야.",
      "앞치마에 주머니를 또 달까 봐. 양쪽이 벌써 묵직해.",
      "어릴 땐 광산 돌멩이가 전부 보석인 줄 알았지.",
      "서랍 안쪽에 만든 날짜를 새겨 놔. 나중에 열어 보면 재밌어.",
      "오늘은 톱밥을 털고 나왔는데… 머리에도 묻었다고?",
      "누가 벤치 밑에 도토리를 모아 뒀어. 수리할 때 조심해야겠군.",
      "자, 어깨 한번 펴고! 나도 네 덕에 허리 좀 폈다."
    ],
    "castle": [
      [
        "저 성 지붕 각도 좀 봐. 빗물이 아주 시원하게 빠지겠어.",
        "이 자리에서 성이 보였나? 여기 벤치 달던 날엔 몰랐는데."
      ],
      [
        "마을 모형을 만든 적이 있어. 어쩐지 성 들어갈 자리가 휑하더라.",
        "저 성 얘길 누구랑 했더라? 그때 손보던 의자까지 생각나는데 말이야."
      ],
      [
        "성에 가면 문부터 보고 싶어. 저만 한 문엔 경첩이 몇 개나 달렸을까?",
        "성까지 오르는 길에 앉을 데가 있나 한번 보고 와야겠어."
      ]
    ]
  },
  "rina_sd": {
    "name": "리나",
    "lines": [
      "쉿! 토끼가 방금 잠들었어. 한쪽 눈만!",
      "너도 인형 뽑을 때 같이 고개 기울여? 나 맨날 그래!",
      "오늘은 분홍색만 밟고 집에 갈 거야. 저기 꽃잎 보이지?",
      "나 당근 심었어! 토끼 생일이 언젠지는 아직 몰라.",
      "파코 아저씨한테 베개 두 개 부탁했어. 나도 같이 누우려고!",
      "우물에 대고 소원 빌다가 재채기했어. 알아들었겠지?",
      "내 단짝이랑 가위바위보 하면 내가 이겨. 맨날 주먹이거든!",
      "있잖아, 네가 오면 토끼 귀가 쪼끔 올라간다?",
      "뽑기방에서 제일 떨리는 순간은… 집게가 딱 멈출 때야!",
      "구름이 솜사탕이면 비는 끈적끈적할까?",
      "어제 인형들 키 순서대로 앉혔는데 귀는 빼고 다시 쟀어.",
      "돗자리 반은 네 자리야. 과자 부스러기는 내가 치울게!",
      "나 오늘 비밀 하나도 안 말했어. 두 개밖에!",
      "꽃다발 언니가 준 꽃을 토끼 귀에 꽂았더니 자꾸 간지럽대.",
      "에단 오빠가 오이 줬어. 토끼가 싫대서 내가 다 먹었지!",
      "우리 그림자 밟기 할래? 앗, 벌써 나 잡혔다!",
      "장화 신은 애랑 물웅덩이에 이름 붙였어. 여기는 바다야!",
      "나중에 내 방만 한 인형 뽑으면 어디서 자지?",
      "지금 웃어 봐! 응, 그 얼굴로 사진 찍으면 되겠다!",
      "너 또 만났다! 오늘 우리 되게 친한 날인가 봐!"
    ],
    "castle": [
      [
        "여기 서 봐! 토끼 귀 사이에 성이 쏙 들어가. 왕관 같지?",
        "나 저 성 보이는 쪽에 앉을래! 간식은 반씩 나눠 먹자."
      ],
      [
        "나 벌써 간식 다 먹었어? 성 보면서 먹으니까 금방이네!",
        "성 그리다가 나도 모르게 옆에다 내 베개를 그렸어. 헤헤."
      ],
      [
        "나 저 성에 가면 엄청 잘 잘 수 있을 것 같아!",
        "성 보러 갈 때 나도 같이 가자! 토끼는 벌써 내 가방에 탔어."
      ]
    ]
  },
  "villager_01": {
    "name": "노란우비",
    "lines": [
      "저 웅덩이는 바다야. 리나랑 내가 정했어!",
      "비가 안 와도 장화는 신고 싶단 말이야.",
      "모자 쓴 채로 고개 돌리면 모자 안쪽만 보여.",
      "달팽이가 길 건너는 중이야. 잠깐만 기다려 줘!",
      "내 장화 소리 들어 봐. 뽁, 뽁! 왼쪽만 그래.",
      "물 위에 성이 거꾸로 서 있었어!",
      "나뭇잎 배에 개미가 탔어. 어디까지 가려나?",
      "저 구름 안에 물이 몇 컵이나 들었을까?",
      "노란 우비 입으면 병아리들이 따라올 줄 알았는데.",
      "오늘 주머니에 돌멩이 세 개야. 어제보다 가벼워!",
      "비 오는 날엔 지렁이도 산책하러 나와.",
      "우산 둘이 부딪히면 되게 큰 북소리가 나!",
      "장화 안에 물 들어간 건 비밀이야. 내가 부었거든.",
      "해가 나면 내 바다가 자꾸 작아져.",
      "웅덩이 뛰어넘기 기록은 한 발 반이야!",
      "빗방울 경주할래? 창문 맨 위에서 출발하는 거야.",
      "바지 끝이 젖어서 접었더니 무릎까지 왔어.",
      "혹시 무지개 끝에 가 봤어? 난 골목에서 놓쳤어.",
      "개구리 소리 따라 했더니 대답해 줬어!",
      "다음에 비 오면 여기서 만나. 배 두 척 가져올게!"
    ],
    "castle": [
      [
        "저 성 꼭대기엔 벌써 비가 올까? 구름이랑 코가 닿겠어!",
        "장화 신고 여기 서니까 나무 너머로 성이 보여. 맨발로도 보일까?"
      ],
      [
        "아까 물에 비친 성을 그렸는데, 종이엔 구름만 잔뜩 있어.",
        "저 웅덩이에 맨날 배 띄웠거든? 근데 성은 오늘 처음 봤어."
      ],
      [
        "성까지 가는 길에 웅덩이가 몇 갠지 세 볼래. 제일 큰 건 네가 이름 지어!",
        "비 그치면 성 쪽으로 배를 띄울 거야. 물길이 어디까지 가나 따라가 보자!"
      ]
    ]
  },
  "villager_02": {
    "name": "빵심부름",
    "lines": [
      "빵 끝이 조금 짧아졌지? 오는 길이 길었거든.",
      "봉투 꼭 안아 봐. 아직 따끈따끈해!",
      "오늘은 심부름 목록을 손등에 썼어. 근데 손 씻었어.",
      "식빵 귀만 모아서 먹는 사람 여기 또 있어?",
      "하나, 둘… 응! 빵은 둘 다 있어.",
      "빵 냄새 따라왔어? 나도 그러다 여기까지 왔어.",
      "버터가 녹을 때까지 기다리는 게 제일 어려워.",
      "동그란 빵 샀더니 토끼 꼬리 같대. 리나가 그랬어.",
      "딸기잼 바른 쪽이 꼭 바닥으로 떨어지더라.",
      "큰 빵은 썰어 달랬는데 내가 크다는 말을 깜빡했어.",
      "이따 식당 앞에서 만나기로 했는데 어느 쪽이 앞이지?",
      "봉투가 바스락하면 참새들이 쳐다봐.",
      "파코 아저씨 몫은 제일 바삭한 걸로 골랐어.",
      "내가 만든 샌드위치엔 오이가 세 층이나 들어가!",
      "오늘따라 집까지 오르막이 길다아.",
      "빵 두 개 들고 뛰면 팔도 같이 바빠져.",
      "방금 지나간 배달원한테 길 좀 물어볼걸!",
      "아침엔 말랑했는데 지금은 두드리면 똑똑 소리가 나.",
      "반으로 나눌 때는 자른 사람이 나중에 고르는 거야.",
      "다음 심부름은 우유래. 이번엔 한 번에 기억했어!"
    ],
    "castle": [
      [
        "빵 봉투 위로 뾰족한 게 보여서 봤더니 성이야!",
        "어? 우리 집 가는 길에서 성이 이렇게 잘 보였어?"
      ],
      [
        "성 보이면 왼쪽으로 돌랬는데… 누가 그랬지? 나 맨날 혼자 오는데.",
        "집에 가서 성 얘기 하려고 했거든. 근데 빵 꺼내니까 싹 까먹었어."
      ],
      [
        "성까지 가는 길에 배고프면 어쩌지? 빵 하나는 남겨 둬야겠다.",
        "저 성이 제일 크게 보이는 데까지 가서 빵 먹자. 거기선 빵이 요만해 보일걸!"
      ]
    ]
  },
  "villager_03": {
    "name": "비행기",
    "lines": [
      "여기는 클로 항공! 착륙 허가 부탁합니다!",
      "내 비행기 이름은 씽씽이 삼호야. 이호는 나무 위에 있어.",
      "프로펠러에 바람 불어 봐. 진짜 빨라!",
      "오늘 승객은 단추 하나랑 도토리 두 알입니다!",
      "저 성 꼭대기까지 날면 마을이 한눈에 보이겠지?",
      "내가 윙크하는 쪽으로 방향을 트는 거야.",
      "배달 형이랑 달리기 시합했는데 짐 때문에 졌대.",
      "팔 벌리고 돌다가 내 꼬리 날개에 부딪혔어.",
      "비행기 창문으로 구름 한 조각만 떼어 오고 싶다.",
      "바람이 어느 쪽이냐고? 잠깐만, 모자 던져 볼게.",
      "종이비행기에 편지 썼는데 다시 나한테 왔어.",
      "우물 위는 비행 금지야. 한 번 빠지면 끝이거든.",
      "왼쪽 날개에 있는 흠집은 모험의 흔적이야!",
      "참새는 활주로도 없는데 어떻게 저렇게 잘 뜨지?",
      "내일은 인형 태울 자리도 만들 거야.",
      "방금 부우웅 한 거 들었어? 절반은 내 입으로 냈어.",
      "연료가 부족합니다. 간식 시간이 필요합니다!",
      "지도에 없는 섬을 찾으면 네가 이름 지어 줄래?",
      "안전띠 대신 신발 끈 꽉 묶었지?",
      "오늘 마지막 비행은 우리 집까지야. 같이 갈래?"
    ],
    "castle": [
      [
        "저 성 탑이 내 엄지보다 작아! 눈 하나 감고 이렇게 보면 돼.",
        "방금 새가 성 뒤로 쏙 사라졌어. 나도 저렇게 돌고 싶다!"
      ],
      [
        "내 비행 지도에 성이 빠졌어. 저렇게 큰 걸 어떻게 빼먹지?",
        "성 꼭대기 색깔 맞히기 했는데 다 틀렸어. 방금 보고 돌아섰는데도!"
      ],
      [
        "성 앞 언덕에서 종이비행기 날려 볼래? 어디까지 가나 보자!",
        "오늘은 걸어서 정찰할 거야. 목적지는 저 성, 대원은 나랑 너!"
      ]
    ]
  },
  "villager_04": {
    "name": "스케치북",
    "lines": [
      "잠깐만 그 자세! 아, 벌써 그렸어. 신발만.",
      "내 연필 못 봤어? …귀에? 또?",
      "이건 나무 그림이야. 브로콜리라고 한 사람 네가 세 번째야.",
      "파코 아저씨 웃을 때 눈은 두 획이면 돼!",
      "오늘은 초록색을 안 쓰고 정원을 그려 보는 중이야.",
      "벤치에 앉으면 지나가는 사람들 걸음이 다 달라 보여.",
      "네 옆모습 그려도 돼? 머리카락 끝이 재밌게 뻗쳤어.",
      "꽃다발 언니 머리 그리다가 종이 끝까지 가 버렸어.",
      "내 지우개가 연필보다 먼저 작아지는 이유가 뭘까?",
      "빗방울 떨어진 자리에 연못을 그렸더니 딱이야.",
      "첫 장은 비워 뒀어. 표지는 제일 나중에 정하려고!",
      "저 지붕, 딸기우유에 물 한 방울 섞은 색 같지?",
      "나뭇잎을 대고 문지르면 작은 길들이 나와.",
      "왼손으로 그린 고양이가 더 당당해 보여. 볼래?",
      "풍경화에 네가 세 번이나 등장해. 계속 지나갔잖아!",
      "도토리 하나로 갈색을 다섯 가지나 찾았어.",
      "손에 연필 가루 묻은 채로 볼을 긁었더니 수염이 생겼어.",
      "언젠가 이 동네 간판을 전부 그려서 책으로 엮을래.",
      "오늘 제일 잘 그린 건 식당 냅킨에 그린 감자야.",
      "여기 구석에 네가 좋아하는 인형 하나 그려 줄게!"
    ],
    "castle": [
      [
        "저 성 지붕 무슨 색으로 보여? 난 연필을 세 번이나 바꿨어.",
        "성까지 한 장에 그리려면 종이를 세로로 돌려야겠어."
      ],
      [
        "옛날 그림에 저 자리만 비었어. 지운 자국도 없는데?",
        "방금 성을 보고 그렸는데 또 탑 하나를 빼먹었어. 딴 데선 안 이러는데."
      ],
      [
        "성 가까이 가서 그려 볼래. 여기선 연필 끝에 가려지는 데가 너무 많아.",
        "성에서 이쪽을 그리면 내가 맨날 앉는 벤치도 보일까?"
      ]
    ]
  },
  "villager_05": {
    "name": "책가방",
    "lines": [
      "오늘 읽을 책은 한 권인데 왜 이렇게 무거울까요?",
      "안경에 김이 서리면 잠깐 구름 속에 있는 기분이에요.",
      "지름길을 적어 뒀는데 그 종이를 찾느라 늦었어요.",
      "책갈피를 다섯 개나 꽂았더니 어디까지 읽었는지 모르겠어요.",
      "벤치 맨 왼쪽 자리가 책 읽기에 딱 좋아요.",
      "저 나무 이름 아세요? 책에선 잎 뒷면도 보라던데요.",
      "가방 안에 연필은 일곱 자루예요. 깎은 건 없고요.",
      "쉬는 시간에 읽다가 종소리를 놓친 적 있으세요?",
      "친구가 빌려 간 책에 감상문을 끼워서 돌려줬어요.",
      "마을 길 모퉁이가 몇 개인지 세고 있었는데… 몇이더라?",
      "성에 도서관이 있다면 사다리부터 타 보고 싶어요.",
      "단어 하나를 찾으려다 사전을 열 쪽이나 읽었어요.",
      "분수 옆에서 책을 펴면 꼭 중요한 장면에 물이 튀어요.",
      "이야기 끝에 빈 페이지가 있으면 뒷얘기를 상상해요.",
      "가방 끈 한쪽이 자꾸 길어져요. 책도 한쪽으로 쏠리고요.",
      "안경 벗고 보니 저 가로등도 사람 같네요.",
      "오늘 배운 말은 ‘윤슬’이에요. 저 물 위에 반짝이는 거요.",
      "제가 그린 지도엔 길 잃기 좋은 곳도 표시해 뒀어요.",
      "책 냄새 좋아하세요? 새 책이랑 헌책이랑 전혀 달라요.",
      "다음에 재미있는 이야기 하나씩 바꿔 읽을래요?"
    ],
    "castle": [
      [
        "저 성은 이름이 뭐예요? 여태 그냥 ‘저기’라고 불렀네요.",
        "마을 소개 글을 쓰는데요, 첫 줄에 저 성 얘기를 넣어 볼까 봐요."
      ],
      [
        "성 이름을 찾아보려다 어제도 같은 쪽에 책갈피를 꽂아 둔 걸 봤어요.",
        "마을 건물 이름은 줄줄 외우는데 성 차례만 되면 입이 딱 멈춰요."
      ],
      [
        "성 가는 길을 지도에 표시해 볼까요? 일단 여기서 어느 쪽으로 꺾죠?",
        "성까지 걸어 보고 싶어요. 지도에선 딱 한 뼘인데 말이에요."
      ]
    ]
  },
  "villager_06": {
    "name": "헤드폰",
    "lines": [
      "어? 미안, 한쪽만 벗을게. 이제 잘 들려!",
      "이 길에선 발걸음이 자꾸 빨라져. 후렴이 나오거든.",
      "파코 아저씨 망치 소리랑 내 박자가 딱 맞았어.",
      "나 지금 아무것도 안 듣고 있어. 귀가 따뜻해서 쓴 거야.",
      "걷다가 노래 끝나면 집 앞이어도 한 바퀴 더 돌아.",
      "비 오는 날엔 처마 밑이 제일 좋은 공연장이야.",
      "내가 흥얼거렸어? 속으로만 부른 줄 알았는데!",
      "양 갈래 길에서 왼쪽으로 가면 왼쪽 귀만 열어 봐.",
      "리나가 내 헤드폰을 토끼한테 씌웠는데 귀가 위에 있더라.",
      "새벽 새소리 녹음하다가 내 하품도 같이 들어갔어.",
      "저 자갈길 걸어 봤어? 발밑에서 과자 부서지는 소리 나.",
      "마을 소리만 모아서 곡 하나 만들고 싶어.",
      "집게가 인형을 놓는 소리는… 아직 좀 슬퍼.",
      "입 모양 보고 맞혀 볼게. 음… 감자튀김?",
      "한 곡만 더 듣자고 한 게 벌써 다섯 곡째야.",
      "내 동생은 박수 칠 때 꼭 반 박자 먼저 쳐.",
      "무슨 기분이냐고? 오늘은 낮은 피아노 소리 같은 기분.",
      "네 발소리 꽤 독특하다. 다음엔 뒤돌아보지 않고 맞혀 볼게.",
      "가끔 음악을 끄면 바람이 이어서 불러 주더라.",
      "같이 걸을래? 오늘은 네 얘기 듣고 싶어."
    ],
    "castle": [
      [
        "헤드폰 한쪽 고쳐 쓰다 봤어. 저기 성이 되게 가깝네?",
        "노래 끝날 때 딱 고개 들었는데 성이 보여서 영화 같았어."
      ],
      [
        "성 보면서 들은 곡을 찾았어. 제목도 아는데 그때 풍경만 생각이 안 나.",
        "저 성 얘기 하려고 음악까지 껐는데… 내가 무슨 말 하려고 했지?"
      ],
      [
        "성까지 몇 곡 걸릴까? 제일 긴 곡부터 틀고 가 보자.",
        "성 보러 가는 길엔 헤드폰 벗을래. 풀 밟는 소리도 좀 듣게."
      ]
    ]
  },
  "villager_07": {
    "name": "사진가",
    "lines": [
      "하나, 둘… 셋 전에 웃으셨네요. 그게 더 좋아요.",
      "렌즈 뚜껑을 닫고 찍은 밤하늘이 세 장이나 있어요.",
      "같은 골목도 아침이랑 저녁엔 다른 이름을 붙이고 싶어요.",
      "저기 고양이 보이세요? 아까부터 제가 찍히고 있는 것 같아요.",
      "사진 속 리나는 언제나 토끼를 먼저 보여 줘요.",
      "기념사진 한가운데에 참새가 날아들었어요. 초점도 참새에 맞았고요.",
      "이 자리에서 계절마다 한 장씩 찍기로 했어요.",
      "가방에 사진기를 넣으면 꼭 좋은 장면이 나타나더라고요.",
      "구름 그림자가 지나갈 때까지 조금만 기다려 볼까요?",
      "제 사진엔 제가 없어서 가끔 유리창에 비친 저도 찍어요.",
      "꽃을 찍으려다 벌 엉덩이만 잔뜩 찍었네요.",
      "우물 속에 하늘이 들어왔어요. 오늘은 아래를 보고 찍어요.",
      "카메라 끈 자국이 목에 남았어요. 이게 제 여름 목걸이죠.",
      "웃으라고 하면 굳는 분들께는 좋아하는 음식을 물어봐요.",
      "광산에서 나온 돌은 햇빛에 비춰 볼 때마다 색이 달라요.",
      "벚꽃이 떨어지는 순간을 찍으려다 봄이 다 갔네요.",
      "새로 뽑은 인형이랑 첫 사진은 남기셨어요?",
      "저는 살짝 흔들린 사진도 좋아해요. 뛰던 날이 기억나서요.",
      "눈 감은 사진이요? 저도 찍힐 땐 매번 그래요.",
      "오늘 마을 사진에 제목을 붙인다면 뭐가 좋을까요?"
    ],
    "castle": [
      [
        "구도를 조금만 위로 잡으면 성까지 들어오네요. 이걸 이제 알았어요.",
        "오늘은 성에 초점을 맞춰 봤어요. 늘 앞에 핀 꽃만 찍었거든요."
      ],
      [
        "사진마다 저 성이 찍혀 있어요. 전 오늘 처음 찍은 줄 알았는데요.",
        "성 사진을 찾다가 같은 봉투를 두 번 열었어요. 겉에 제 글씨로 ‘여기 봐’라고 써 있네요."
      ],
      [
        "성 가까이서 한 장만 찍고 올까 해요. 이번엔 마을이 배경이에요.",
        "저 성이 사진에 다 안 들어올 때까지 같이 걸어 보실래요?"
      ]
    ]
  },
  "villager_08": {
    "name": "배달원",
    "lines": [
      "잠시만요! 아, 오늘은 빈 가방이구나. 천천히 걸어도 되겠네.",
      "주소가 ‘꽃 많은 집’이라니. 이 동네에선 제일 어려운 주문인데요!",
      "헬멧 벗으면 머리가 만두처럼 눌려요.",
      "상자 안에서 딸랑 소리가 나면 저도 발을 살살 디뎌요.",
      "비행기 꼬마랑 경주요? 제가 졌습니다. 짐은 핑계고요.",
      "문 앞에 놓고 돌아서는데 안에서 환호성이 들렸어요!",
      "이 골목 개는 제 발소리만 듣고도 꼬리를 흔들어요.",
      "파코 씨 앞으로 나무판이 왔는데 가방보다 두 배는 길었어요.",
      "내리막길 다음엔 꼭 오르막길이 기다리더라고요.",
      "제일 가벼운 짐은 편지 한 통. 제일 조심히 옮기는 것도 편지죠.",
      "새 신발 길들이는 데 딱 하루 걸렸어요.",
      "배송 메모에 ‘문 앞 달팽이 조심’이라고 적혀 있었어요.",
      "오늘은 점심을 따뜻할 때 먹는 게 목표예요!",
      "빈 상자 하나 구해 달랬더니 리나가 집을 만들어 놨네요.",
      "제가 뛰어가도 놀라지 마세요. 식당 마감이 가까워서요.",
      "오래된 집은 초인종 소리만 들어도 어딘지 알아요.",
      "한 바퀴 다 돌고 나면 마지막엔 여기서 끈을 다시 묶어요.",
      "지도에 새 길을 그려 넣었어요. 계단이 서른두 칸이나 줄어요!",
      "가끔은 저한테도 소포가 와요. 그날은 집까지 단숨에 가죠.",
      "길 찾으세요? 저한테 물어보세요. 이 동네라면 자신 있어요!"
    ],
    "castle": [
      [
        "저 성이 보이면 가방끈을 고쳐 매요. 여기서부터 오르막이거든요.",
        "오늘따라 성이 커 보여서 골목 하나를 더 온 줄 알았어요."
      ],
      [
        "이 동네 주소는 줄줄 외는데 저 성은 뭐라고 적어야 할지 모르겠네요.",
        "성 쪽 길이 익숙해서 가 봤냐고요? 글쎄요. 돌아오는 길은 잘 아는데."
      ],
      [
        "오늘 배달 끝나면 저 성 쪽으로 한 번 꺾어 볼까 해요.",
        "성 가는 길 찾으세요? 저도 궁금했는데 같이 길을 익혀 둘까요?"
      ]
    ]
  },
  "villager_09": {
    "name": "꽃다발",
    "lines": [
      "한 송이만 골라 보실래요? 제일 먼저 눈이 간 걸로요.",
      "오늘은 꽃보다 잎사귀 고르는 데 시간을 더 썼어요.",
      "리본을 느슨하게 매야 줄기에 자국이 안 남아요.",
      "리나가 토끼 귀엔 꽃을 어느 쪽에 꽂아야 예쁘냐고 묻더군요.",
      "제 머리에 꽃잎이요? 어디까지가 장식인지 저도 헷갈려요.",
      "작은 꽃도 한데 모으면 제법 큰 소리를 내는 것 같아요.",
      "가끔은 제가 저한테 꽃을 사요. 오늘처럼요.",
      "제 머리까지 그리려면 종이가 한 장 더 필요하대요.",
      "비가 내린 뒤엔 꽃향기보다 흙냄새가 먼저 오더라고요.",
      "돗자리에 잠깐 내려놨더니 나비가 먼저 자리를 잡았어요.",
      "꽃병이 없을 땐 빈 잼 병도 근사해요.",
      "저는 활짝 피기 바로 전날의 장미가 좋아요.",
      "받는 분이 웃을 때까지 꽃다발 뒤에 숨어 있는 게 제 버릇이에요.",
      "노란 꽃을 들고 걸으면 낯선 분들도 인사를 건네세요.",
      "꽃말을 잊어서 그냥 ‘보고 싶었어요’라고 적었어요.",
      "오늘은 향이 은은한 꽃만 골랐어요. 코가 예민한 친구를 만나거든요.",
      "말린 꽃 한 송이가 아직도 겨울 코트 주머니에 있네요.",
      "바람이 불면 꽃다발을 꼭 안아요. 제 머리도 같이 날리거든요.",
      "저쪽 벤치에 떨어진 꽃잎은 제가 지나간 흔적이에요.",
      "다음엔 당신이 좋아하는 색을 기억해 뒀다가 골라 볼게요."
    ],
    "castle": [
      [
        "꽃다발 너머로 성이 보이네요. 이쪽으로 조금만 옮겨 서 보실래요?",
        "저 성이 보이는 데선 흰 꽃이 참 예뻐 보여요."
      ],
      [
        "어제도 여기서 성을 봤을 텐데, 어제 생각을 하면 꽃 색만 떠올라요.",
        "성 이름을 물어보신 분이 계셨어요. 대답하려고 하니 꽃 이름만 맴돌더군요."
      ],
      [
        "성 아래에 핀 들꽃을 가까이서 보고 싶어요. 여기선 색만 겨우 보여요.",
        "성에 가신다면 길가에 핀 꽃 하나만 기억해 오실래요? 제가 이름을 맞혀 볼게요."
      ]
    ]
  },
  "villager_10": {
    "name": "장바구니",
    "lines": [
      "아이고, 봉지 하나면 될 줄 알았더니 또 한 바구니네!",
      "오이는 에단 총각이 챙겨 줬지. 참 아삭해.",
      "오늘 저녁은 감자전이야. 가장자리는 벌써 내 몫으로 찜했어.",
      "장 보러 나와서 이웃 셋 만나면 벌써 점심때라니까.",
      "토마토는 맨 위에 얹어야지. 지난번엔 집까지 주스로 갔어.",
      "두부 사러 나왔는데 두부만 빼고 다 샀네!",
      "빵집 앞은 눈 감고 지나가도 소용없어. 냄새가 나잖아.",
      "이 두건은 낡아도 못 버려. 딸애가 처음 수놓은 거라서.",
      "양파 껍질 같은 소문이야. 까 봤더니 손에 남는 게 없어.",
      "맛있는 건 한입 먹자마자 떠오르는 얼굴이 있더라.",
      "식당 앞에서 줄 서다가 옆집 저녁 메뉴까지 정해 줬어.",
      "우리 집 국자는 자꾸 국 속으로 잠수해. 손잡이가 짧거든.",
      "남은 반찬 싸 줬더니 빈 통에 꽃을 담아 왔더라고.",
      "별 모양 당근 하나 넣으면 애들이 국부터 들여다봐.",
      "바구니 손잡이가 반질반질하지? 나보다 오래 장을 봤어.",
      "장날엔 동전보다 수다 떨 시간이 더 필요해.",
      "아침에 무를 하나 썰었더니 도마에서 꽃이 피었지 뭐야.",
      "처음엔 간만 보려던 건데 한 그릇을 다 먹었네.",
      "내일은 꼭 필요한 것만 사야지. 어제도 그랬지만!",
      "밥은 챙겨 먹었어? 대답하기 전에 배가 먼저 말하네."
    ],
    "castle": [
      [
        "어머, 저기 성 좀 봐. 장 보러 다니며 땅만 보고 살았나 봐.",
        "바구니 내려놓고 허리 한번 폈더니 성이 다 보이네!"
      ],
      [
        "오늘 장에서 성 얘기가 나왔는데, 다들 서로 먼저 말해 보라더라니까.",
        "저 성 앞에서 누구랑 약속을 잡았던 것 같은데… 내가 그런 적이 있던가?"
      ],
      [
        "성 구경 갈 거면 빈손으로 가야지. 이 바구니부터 집에 놓고 올게.",
        "성까지 걸으면 출출하겠다. 주먹밥 속에 뭘 넣어 줄까?"
      ]
    ]
  },
  "villager_11": {
    "name": "신문",
    "lines": [
      "오늘 마을 소식 들었나? 벤치 밑 도토리 주인이 밝혀졌다네.",
      "범인은 다람쥐였어. 목격자가 셋이나 되지.",
      "신문을 반으로 접으면 꼭 읽던 기사가 반대편에 있어.",
      "수수께끼 정답은 보지 말게. 나도 아직 푸는 중이야.",
      "이 콧수염으로 바람 방향을 알 수 있다네. 믿었나?",
      "날씨란을 읽다가 비를 맞았지 뭔가.",
      "어제 신문에 내 뒷모습이 나왔다네. 모자만 살짝.",
      "안경이 없어서 한참 찾았더니 신문 위에 올려뒀더군.",
      "나는 좋은 소식부터 오려 놔. 두꺼운 공책이 벌써 두 권이야.",
      "광산에서 반짝이는 돌을 주웠다고? 기사 제목부터 생각해 볼까?",
      "오늘의 낱말은 두 글자야. 힌트는 ‘인형을 집는 두 발’이라네.",
      "작은 글씨를 읽으려면 팔이 조금 더 길었으면 해.",
      "신문 배달 오는 소리에 눈이 떠져. 시계가 필요 없다니까.",
      "자네가 기자라면 오늘 첫 줄에 뭘 쓰겠나?",
      "돋보기를 빌려줬더니 꼬마들이 개미를 취재하더군.",
      "옛날 지도엔 저 모퉁이에 작은 빵집이 그려져 있어.",
      "신문 한 장이면 고깔모자도 배도 만들 수 있지.",
      "식당 신메뉴 기사는 꼭 식사 뒤에 읽어야 해. 배가 고파지거든.",
      "저 시계가 빠른 줄 알았는데 내가 느긋한 거였어.",
      "자네 소식은 직접 듣는 게 제일 즐겁군."
    ],
    "castle": [
      [
        "이 자리에서 신문을 반으로 접어야 저 성이 보이는군.",
        "오늘 신문 사진 모퉁이에 성이 나왔네. 안경 좀 써 봐야겠어."
      ],
      [
        "성에 관한 기사를 오려 뒀다 싶었는데, 공책엔 날짜만 적혀 있군.",
        "저 성이 언제부터 있었냐고? 허허, 그 질문은 내가 하려던 참일세."
      ],
      [
        "오늘은 신문을 일찍 접어야겠어. 성 보러 가는 길이 어디서 시작하나 좀 보게.",
        "자네가 성에 다녀오면 무얼 제일 먼저 봤는지 듣고 싶군."
      ]
    ]
  },
  "villager_12": {
    "name": "화분",
    "lines": [
      "조금 비켜 주실래요? 이 아이가 생각보다 팔이 길어서요.",
      "화분을 돌려 가며 키워요. 한쪽으로만 고개를 내밀거든요.",
      "수국 한 덩이에 꽃이 몇 개인지 세다가 약속에 늦었어요.",
      "앞치마에 묻은 흙은 털었는데 주머니 안에도 있네요.",
      "화분에 금이 가서 붙였더니 산맥 같은 무늬가 생겼어요.",
      "오늘 이 아이는 이사 가는 길이에요. 볕 잘 드는 창가로요.",
      "화분 밑구멍으로 뿌리가 인사를 하네요.",
      "머리에 꽂은 붓을 찾느라 붓을 하나 더 꺼냈지 뭐예요.",
      "꽃잎 색에 맞춰 물감을 섞으면 마를 때 또 달라져요.",
      "작은 싹 하나 때문에 빈 화분을 못 치웠어요.",
      "제 작업실 창가엔 햇빛 한 뼘도 빈 곳이 없답니다.",
      "어제 구운 그릇이 조금 기울었어요. 물 따라 내기엔 딱이죠.",
      "이 무늬는 손가락으로 찍어요. 엄지로 찍은 게 제 서명이에요.",
      "빗물 고인 잎에 제 얼굴이 아주 작게 비쳐요.",
      "흙 만진 손으로 코를 만졌죠, 저? 웃으시는 걸 보니 알겠어요.",
      "가끔은 꽃보다 화분을 먼저 칭찬해 주세요. 제가 만들었거든요.",
      "새 화분 색을 못 정해서 일단 찻잔부터 만들었어요.",
      "걸을 때마다 잎이 볼을 간질여요. 웃으면 더 간지러워요.",
      "제가 쉬려고 놓은 의자에도 어느새 화분이 앉아 있더군요.",
      "다음에 이 꽃을 만나면 얼마나 컸는지 알려 주세요."
    ],
    "castle": [
      [
        "이 화분을 한 칸 옮겼더니 창밖으로 성이 보여요.",
        "저 성 지붕 색을 내려면 유약을 두 가지쯤 섞어야겠어요."
      ],
      [
        "성 지붕 색을 적어 두려다 놀랐어요. 제 앞치마에 그 색 견본이 벌써 있더군요.",
        "성 쪽으로 화분을 옮겨 둔 게 저라는데, 통 생각이 안 나네요."
      ],
      [
        "성 가까이 가서 지붕 색을 다시 볼래요. 이번엔 견본도 챙겼어요.",
        "저 성을 손바닥만 하게 빚고 싶어요. 뒤쪽이 어떻게 생겼나 보고 와야죠."
      ]
    ]
  },
  "villager_13": {
    "name": "뜨개질",
    "lines": [
      "실 한 타래면 인형 목도리가 몇 개나 나올까?",
      "한 코를 빠뜨렸는데 세 줄 뒤에야 눈이 마주쳤지 뭐니.",
      "내 가방에서 실이 풀리고 있으면 얼른 불러 줘.",
      "리나 토끼 귀 길이를 쟀더니 양쪽이 조금 다르더구나.",
      "안경 너머로 바늘귀 찾다가 해가 저물겠어.",
      "무릎에 담요를 올리고 뜨면 완성되기도 전에 따뜻해.",
      "손주가 뱀을 떠 달래서 목도리에 눈을 달아 줬단다.",
      "뜨개질은 하다가 딴생각하기 참 좋아. 숫자만 안 잊으면.",
      "하나, 둘, 셋… 어서 와라. 아이고, 또 처음부터네!",
      "남은 실을 다 이었더니 세상에 하나뿐인 양말이 됐어.",
      "파코가 깎아 준 나무 바늘은 소리가 참 곱단다.",
      "집에 오는 길에 본 하늘색으로 조끼를 뜨고 싶구나.",
      "이 단추는 예전에 즐겨 입던 외투에서 떼어 왔지.",
      "뜨다 만 장갑이 하나 있어. 겨울이 너무 빨리 갔거든.",
      "찬 바람이 불면 귀부터 시리지 않니?",
      "고양이가 실타래를 굴리길래 나도 같이 굴려 봤어.",
      "모자에 방울을 달까 말까? 벌써 세 번째 달았다 떼는 중이야.",
      "벤치에 앉아 뜨다 보면 옆자리랑 금세 친구가 돼.",
      "실이 엉켰을 땐 잡아당기지 말고 손을 살짝 놔 보렴.",
      "네가 고른 색 두 개라면 줄무늬가 참 예쁘겠구나."
    ],
    "castle": [
      [
        "실 끝을 따라 눈을 들었더니 저 멀리 성이 보이네.",
        "저 성 지붕이랑 똑같은 색 실이 내 가방에 있단다."
      ],
      [
        "마을을 수놓은 방석이 있어. 저 성 자리엔 왜 풀만 수놓았을까?",
        "성 얘길 하다 보면 자꾸 몇 코까지 떴는지 잊는구나. 오늘만 두 번째야."
      ],
      [
        "성 보러 가는 길에 쉬어 갈 자리가 있으면 좋겠어. 거기서 한 단만 더 뜨게.",
        "저 성을 가까이서 보면 뜨개 무늬로 옮길 수 있을 것 같구나."
      ]
    ]
  },
  "villager_14": {
    "name": "밀짚모자",
    "lines": [
      "이 지팡이랑 나는 보폭이 딱 맞아.",
      "한 바퀴 돌려다 꽃이 좋아서 반 바퀴만 돌았지.",
      "모자챙에 앉은 잠자리 때문에 한동안 꼼짝 못 했다네.",
      "저 나무가 내 어깨만 할 때도 있었지. 이젠 내가 올려다봐.",
      "바람에 모자가 날아가면 산책길이 바뀐다네.",
      "다리 건널 때 한 번 멈춰 보게. 물소리가 양쪽에서 달라.",
      "나도 어릴 땐 저 언덕을 단숨에 뛰어올랐어. 내려올 때만!",
      "지팡이 끝에 흙이 묻었군. 어디 다녀왔는지 들켰어.",
      "오늘은 그림자가 나보다 앞서가는 날이구먼.",
      "벤치에 먼저 앉은 건 나였는데 비둘기가 자릴 다 차지했지.",
      "주머니 속 사탕이 달그락거리니 걸음에 장단이 붙어.",
      "저 성을 그릴 때마다 손주가 창문을 하나씩 늘려 놓더군.",
      "광산 앞 돌계단은 내려올 때 세면 꼭 한 칸이 더 나와.",
      "수염에 빵가루가 붙었나? 아침 메뉴가 들통났군.",
      "꽃이 피는 순서로 달력을 만들어 본 적이 있다네.",
      "모자 안에 이름을 써 뒀더니 바람이 두 번이나 돌려줬지.",
      "발자국이 나란한 걸 보니 누가 여기서 같이 걸었나 봐.",
      "저기 작은 새가 돌아오는 날이 내겐 봄 첫날이야.",
      "돌아갈 길을 남겨 둬야 내일 또 나오고 싶지.",
      "천천히 가세. 내 얘기가 아직 한참 남았거든."
    ],
    "castle": [
      [
        "모자챙을 조금 올리니 성이 보이는군. 꼭 저만큼을 가리고 다녔네.",
        "저 성이 원래 저렇게 컸나? 오늘따라 내 눈이 밝은 건가."
      ],
      [
        "어릴 땐 여기서 연을 날렸지. 연이 걸린 나무까지 생각나는데 성은 글쎄…",
        "저 성으로 난 길을 손이 먼저 가리키는군. 가 본 기억도 없는데 말이야."
      ],
      [
        "성 쪽 언덕을 천천히 올라 볼까 해. 지팡이랑 나랑 보폭이 딱 맞거든.",
        "성에 다다르기 전에 한 번 뒤돌아보세. 어디쯤에서 우리 집이 보일지 궁금하군."
      ]
    ]
  },
  "villager_15": {
    "name": "베레모",
    "lines": [
      "이 모자 색을 고르는 데만 찻잔이 두 번 식었어요.",
      "목도리는 바람 부는 쪽으로 한 번 더 감아 줘요.",
      "오늘은 편지 한 통을 부치러 가요. 답장은 천천히 와도 좋고요.",
      "가방 속에 엽서가 늘 한 장 있어요. 좋은 풍경을 만나면 쓰려고요.",
      "벤치에 앉으면 지나가는 구두들을 구경해요.",
      "파란 코트에 어울리는 단추를 찾으러 공방에 들렀답니다.",
      "옛 친구를 멀리서도 알아봤어요. 저처럼 모자를 기울여 쓰거든요.",
      "사진 찍을 땐 이쪽이 좋아요. 꽃 장식이 잘 보이잖아요.",
      "어릴 때는 빨간 모자를 쓰면 더 빨리 걷게 되는 줄 알았어요.",
      "찻잔 한 쌍을 꺼냈다가 혼자 두 잔 마셨지 뭐예요.",
      "오늘 산책길은 쪽지에 적어 뒀어요. 친구에게 추천하려고요.",
      "꽃향기가 남은 편지를 받았어요. 봉투부터 책에 끼워 뒀죠.",
      "장갑 한 짝을 잃어버려서 온 길을 거꾸로 걸었어요.",
      "아, 장갑요? 반대쪽 주머니에 얌전히 있더군요.",
      "저쪽 길모퉁이에서 보는 노을은 꼭 살구잼 같아요.",
      "거울 볼 땐 반듯했는데 이 모자가 또 슬쩍 돌아갔네요.",
      "친구랑 같은 책을 읽고 만나면 차 한 잔으론 모자라요.",
      "처음 만난 날 입은 옷까지 기억나는 사람이 있지요.",
      "저랑 잠깐 앉아 쉬실래요? 볕이 좋은 쪽으로 앉으세요.",
      "다음에 만나면 오늘 나눈 이야기를 어디까지 기억할지 궁금하네요."
    ],
    "castle": [
      [
        "모자 색을 봐 달랬더니 다들 제 뒤에 있는 성을 보네요.",
        "저 성을 배경으로 사진 한 장 찍고 싶어요. 오늘 이 모자 쓰길 잘했죠?"
      ],
      [
        "마을 엽서에 저 성이 있었네요. 같은 걸 몇 장이나 부쳤는데 처음 봐요.",
        "친구에게 성 얘길 썼다가 지웠어요. 둘이 같이 봤던 건지 혼자 본 건지 헷갈려서요."
      ],
      [
        "성까지 가게 되면 이 엽서랑 같은 풍경을 찾아보려고요. 나란히 대 보면 재밌겠죠?",
        "성 쪽으로 산책하실래요? 이번엔 제가 앞장서 볼게요."
      ]
    ]
  }
};
const ids=Object.keys(cast), bags=new Map();
function stageOf(level){
  return !Number.isFinite(level)||level<11 ? 0 : level<13 ? 1 : level<15 ? 2 : 3;
}
// [original line index, chapter]. Keep the 360 original strings intact.
const legacyCastle={"villager_01":[5,1],"villager_03":[4,1],"villager_05":[10,3],"villager_14":[11,2]};
const pools=new Map();
for(const id of ids){
  const {lines,castle}=cast[id];
  const [index,chapter]=legacyCastle[id]||[];
  pools.set(id,[
    lines.filter((_,i)=>i!==index),
    ...castle.map((pair,i)=>i+1===chapter?[...pair,lines[index]]:pair)
  ]);
}
function take(bag,lines){
  if(!bag.queue.length){
    const q=lines.map((_,i)=>i);
    for(let i=q.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [q[i],q[j]]=[q[j],q[i]];
    }
    if(q[q.length-1]===bag.last) [q[0],q[q.length-1]]=[q[q.length-1],q[0]];
    bag.queue=q;
  }
  bag.last=bag.queue.pop();
  return lines[bag.last];
}
// Shared cadence across the whole village. Changing speakers must not restart the countdown.
// Story progress belongs to this account on this device, independent of quest eligibility.
const histories=new Map();
function historyForPlayer(){
  const account=globalThis.window?.ClawCloud?.account?.id;
  const key='residentStory:v1:'+(account==null?'guest':'user:'+account);
  if(!histories.has(key)){
    let saved;
    try{saved=globalThis.window?.ClawTown?.storage?.get(key,null)}catch{}
    const valid=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max?value:0;
    const first=valid(saved?.first,3);
    histories.set(key,{key,first,second:first===3?valid(saved?.second,3):0,
      lastStage:valid(saved?.lastStage,3),since:valid(saved?.since,7)});
  }
  return histories.get(key);
}
function persist({key,first,second,lastStage,since}){
  try{globalThis.window?.ClawTown?.storage?.set(key,{first,second,lastStage,since})}catch{}
}
function interval(level){return Math.max(4,19-Math.floor(level))}
function chooseChapter(stage,state,roll){
  if(stage===1||state.first<3)return 1;
  if(stage===2||state.second<3)return roll<.4?1:2;
  return roll<.2?1:roll<.5?2:3;
}
function draw(id,level){
  const stage=stageOf(level),state=historyForPlayer();
  let chapter=0;
  if(stage){
    if(state.lastStage!==stage||++state.since>=interval(level)){
      state.since=0;
      chapter=chooseChapter(stage,state,Math.random());
      if(chapter===1)state.first=Math.min(3,state.first+1);
      if(chapter===2)state.second=Math.min(3,state.second+1);
    }
    state.lastStage=stage;
    persist(state);
  }
  const key=state.key+'|'+id+'-'+chapter;
  if(!bags.has(key))bags.set(key,{queue:[],last:-1});
  return take(bags.get(key),pools.get(id)[chapter]);
}
if(typeof module!=='undefined' && module.exports && typeof document==='undefined'){
  module.exports={cast,draw,chooseChapter}; return;
}
const style=document.createElement('style');
style.textContent=`
#ct-speech{position:absolute;z-index:9;box-sizing:border-box;width:max-content;max-width:min(230px,calc(100% - 16px));margin:0;padding:9px 13px;border:1px solid #e5bbae;border-radius:16px;background:#fffaf1;color:#51343a;box-shadow:0 3px 10px #643e4726;font:inherit;font-size:14px;line-height:1.45;text-align:center;word-break:keep-all;overflow-wrap:anywhere;pointer-events:none;transition:opacity .18s}
#ct-speech[hidden]{display:none}
#ct-speech::after{content:"";position:absolute;width:10px;height:10px;left:var(--tip);bottom:-6px;background:inherit;border:solid #e5bbae;border-width:0 1px 1px 0;transform:translateX(-50%) rotate(45deg)}
#ct-speech.below::after{bottom:auto;top:-6px;transform:translateX(-50%) rotate(225deg)}
@media(prefers-reduced-motion:reduce){#ct-speech{transition:none}}
#screen-map .ct-citizen{position:absolute;z-index:1;width:min(13vw,75.4px);height:min(13vw,75.4px);width:13cqw;height:13cqw;min-width:0;margin:0;padding:0;transform:translate(-50%,-95%);border:0;background:none;box-shadow:none;cursor:pointer;touch-action:pan-y;pointer-events:auto}
.ct-citizen span{display:block;pointer-events:none;width:100%;height:100%;background-size:400% 1800%;background-repeat:no-repeat}
.ct-citizen .ct-label{position:absolute;top:100%;left:50%;transform:translateX(-50%);border-radius:1em;background:#fff9f0f5;color:#673d45;box-shadow:0 1px 3px #754c5340;padding:1px 4px;white-space:nowrap;font-size:10px;font-size:clamp(9px,2.4cqw,11px);line-height:1.2;pointer-events:none}
.ct-citizen:focus-visible{outline:2px solid #9f4162;border-radius:12px}
`;
document.head.append(style);
const sheet=window.ctPreviewSheet||'assets/residents/residents-v2.webp';
const box=document.createElement('div');
box.id='ct-speech';
box.setAttribute('role','status');
box.setAttribute('aria-live','polite');
box.hidden=true;
let people=[],speaker=null,fadeTimer,hideTimer;
function dismiss(){
  clearTimeout(fadeTimer);
  clearTimeout(hideTimer);
  box.hidden=true;
  speaker=null;
}
function position(){
  if(!speaker)return;
  const host=box.parentElement;
  const area=host.getBoundingClientRect(), target=speaker.getBoundingClientRect();
  // Visible band between the event banner and the marquee, both drawn above the map.
  const viewport=host.closest('.village-scroll')?.getBoundingClientRect();
  const top=Math.max(0,viewport?.top||0,document.getElementById('mapTop')?.getBoundingClientRect().bottom||0);
  const bottom=Math.min(viewport?.bottom||innerHeight,document.querySelector('.map-bottom')?.getBoundingClientRect().top||Infinity);
  const center=target.left+target.width/2-area.left;
  const left=Math.max(8,Math.min(center-box.offsetWidth/2,host.clientWidth-box.offsetWidth-8));
  const above=target.top-box.offsetHeight-12-top;
  const under=bottom-target.bottom-(speaker.querySelector(".ct-label")?.offsetHeight||0)-box.offsetHeight-12;
  const below=above<0&&under>above;
  box.classList.toggle('below',below);
  box.style.left=left+'px';
  box.style.top=(below?target.bottom+(speaker.querySelector(".ct-label")?.offsetHeight||0)+9:target.top-9-box.offsetHeight)-area.top+'px';
  box.style.setProperty('--tip',Math.max(14,Math.min(box.offsetWidth-14,center-left))+'px');
}
function open(id,anchor){
  if(!ids.includes(id))return;
  const button=anchor||people.find(p=>p.id===id)?.b;
  if(!button)return;
  dismiss();
  speaker=button;
  const line=draw(id,window.ClawLevelUI?.level?.());
  const host=button.parentElement;
  if(box.parentElement!==host)host.append(box);
  box.hidden=false;
  box.style.opacity='1';
  box.textContent=line;
  position();
  const duration=Math.min(5800,Math.max(3000,1400+line.length*85));
  fadeTimer=setTimeout(()=>{box.style.opacity='0'},duration);
  hideTimer=setTimeout(dismiss,duration+190);
}
window.addEventListener('resize',position);
window.ClawResidentTalk={open,isOpen:()=>!!speaker};
const sheets={side:sheet};
const loading=[];
function prepareWalk(){
  if(loading.length)return;
  for(const key of ['front','back']){
    const image=new Image();
    loading.push(image);
    image.onload=()=>{
      sheets[key]=image.src;
      for(const person of people)place(person,0);
    };
    image.src='assets/residents/residents-'+key+'.webp';
  }
}
function sprite(node,row,frame,view){
  node.style.backgroundImage='url("'+(sheets[view]||sheet)+'")';
  node.style.backgroundPosition=(frame*100/3)+'% '+(row*100/17)+'%';
}
const screen=document.getElementById('screen-map'),atlas=screen?.querySelector('.atlas');
if(!atlas)return;
// Feet in % of the 1:3 village atlas. Reserve the four visiting-doll lanes
// when #50 is mounted: only three lanes stay clear of dolls, building labels and the bottom marquee. Keep resident taps separate even in reduced motion.
const walkways={
  garden:[[45,26.4],[49,27.1],[53,27.6],[56,28]],
  east:[[74,36.6],[80,36.9],[86,37],[91.5,36.6]],
  steps:[[34,19.5],[41,19.8],[48,20.1],[54,19.7]],
  plaza:[[42,50.6],[42,52],[41.4,55],[39,55.7],[35.6,55.2]],
  field:[[54,66.4],[62,67],[70,66.3],[78,66.9],[85,66.5]],
  lower:[[28,77.4],[30.2,78.8],[30.6,80.4],[30.9,82],[30.2,83.6],[28.4,85],[26,86.4],[24,87.8],[23.2,89.4],[24.6,90.7]]
};
function routes(){
  const w=walkways;
  return atlas.querySelector('.dv-doll') ?
    [w.garden,w.east,w.steps] : [w.garden,w.plaza,w.field,w.lower];
}
const labels=new Set(['rina_sd','ethan_sd','paco_sd']);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let deck=[],last=0,raf=0;
function populate(){
  prepareWalk();
  const count=3+Math.floor(Math.random()*2);
  for(const route of routes().slice(0,count)){
    if(!deck.length)deck=ids.filter(id=>!people.some(p=>p.id===id));
    const id=deck.splice(Math.floor(Math.random()*deck.length),1)[0];
    const b=document.createElement('button'),art=document.createElement('span');
    b.type='button';b.className='ct-citizen';b.setAttribute('aria-label',cast[id].name+'에게 말 걸기');
    b.append(art);
    if(labels.has(id)){
      const tag=document.createElement('b');
      tag.className='ct-label';
      tag.textContent=cast[id].name;
      tag.setAttribute('aria-hidden','true');
      b.append(tag);
    }
    atlas.append(b);
    const person={id,b,art,route,facing:1,row:ids.indexOf(id),t:Math.random()*(route.length-1),dir:1,dist:0};
    people.push(person);
    b.onclick=e=>{e.stopPropagation();open(id,b)};
    place(person,0);
  }
}
function place(p,dt){
  const r=p.route, end=r.length-1;
  let k=Math.min(end-1,Math.floor(p.t)),a=r[k],b=r[k+1];
  const length=Math.hypot((b[0]-a[0])*atlas.clientWidth/100,(b[1]-a[1])*atlas.clientHeight/100);
  const step=dt*23;
  p.t+=p.dir*step/Math.max(1,length);p.dist+=step;
  if(step>0&&(p.t>=end||p.t<=0)){p.t=Math.max(0,Math.min(end,p.t));p.dir*=-1}
  k=Math.min(end-1,Math.floor(p.t));a=r[k];b=r[k+1];
  p.b.style.left=a[0]+(b[0]-a[0])*(p.t-k)+'%';
  p.b.style.top=a[1]+(b[1]-a[1])*(p.t-k)+'%';
  // Waypoints use percentages; compare the actual screen-space vector.
  const dx=p.dir*(b[0]-a[0])*atlas.clientWidth;
  const dy=p.dir*(b[1]-a[1])*atlas.clientHeight;
  p.view=Math.abs(dy)>Math.abs(dx)?(dy>0?'front':'back'):'side';
  p.facing=p.view==='side'&&dx<0?-1:1;
  p.art.style.transform='scaleX('+p.facing+')';
  const stride=Math.max(3,atlas.clientWidth*.013);
  sprite(p.art,p.row,Math.floor(p.dist/stride)%4,p.view);
}
function reroute(){
  if(!people.length)return;
  const paths=routes();
  people=people.filter((p,i)=>{
    if(paths[i])return true;
    if(speaker===p.b)dismiss();
    p.b.remove();
    return false;
  });
  people.forEach((p,i)=>{
    if(paths[i]===p.route)return;
    if(speaker===p.b)dismiss();
    p.t=p.t/(p.route.length-1)*(paths[i].length-1);
    p.route=paths[i];
    place(p,0);
  });
}
// Visiting dolls load asynchronously and may be removed via the visitor toggle.
new MutationObserver(reroute).observe(atlas,{subtree:true,childList:true});
function tick(now){
  const dt=last?Math.min(.08,(now-last)/1000):0;last=now;
  for(const p of people)if(p.b!==speaker&&!p.b.matches(":focus-visible"))place(p,dt);
  raf=requestAnimationFrame(tick);
}
function sync(){
  cancelAnimationFrame(raf);last=0;
  if(!screen.classList.contains('active')){
    dismiss();
    people.forEach(p=>p.b.remove());people=[];return;
  }
  if(!people.length)populate();
  if(document.hidden)dismiss();
  if(!document.hidden&&!reduced.matches)raf=requestAnimationFrame(tick);
}
atlas.closest('.village-scroll')?.addEventListener('scroll',position,{passive:true});
document.addEventListener('visibilitychange',sync);
reduced.addEventListener('change',sync);
new MutationObserver(sync).observe(screen,{attributes:true,attributeFilter:['class']});
sync();
})();
