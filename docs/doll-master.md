# 클로 타운 인형 마스터 데이터

`haetsalgalpi/claw-town` `main`(`9eeecb2`)의 코드에서 그대로 추출한 인형 **172종**·성격 **12종** 마스터 데이터입니다. 같은 내용을 기계가 읽기 좋게 담은 [docs/doll-master.json](doll-master.json)이 함께 있습니다. 이 작업에서 게임 코드(`js/`, `css/`, `index.html`, `www/`)는 한 줄도 수정하지 않았습니다.

성격(단짝 대사 성격)은 게임 화면 어디에도 이름을 적지 않는 숨은 수집 요소라, 이 문서는 **내부 참조용**입니다. 게임 UI에서 이 문서로 연결하지 않습니다.

## 0. 읽는 법

- **인형 ID**는 코드에 있는 값 그대로입니다 (`js/data.js` 및 각 테마 데이터 파일).
- **이미지 경로**는 코드의 `img` 값입니다. 모든 인형이 `assets/dolls/<id>.png`(172개, 실제 파일 확인 완료)를 쓰고, PNG를 아직 못 읽은 순간에는 캔버스 드로잉(`ART[<id>]`)으로 대신 그립니다.
- **재능 ID / 재능 이름 / 역할군 / 반전 재능**은 이번 단계에서 정하지 않아 전 인형 `""`(빈 값)입니다. Markdown 표에서는 `—`로 표시했습니다.
- **성격 ID**는 `js/partner-dialogues.js`의 `ClawPartner.OF`에 고정 배정된 159종과, `OF`에 없는 13종(보송보송 목욕탕)의 `fallbackKey(id)` 계산 결과를 그대로 적었습니다.

## 1. 요약

| 항목 | 값 |
| --- | --- |
| 인형 | **172종** |
| 성격 | **12종** (`p01`~`p12`) |
| 기계 | **10대** (상시 3 · 테마 6 · 시즌 1) + 특수 획득처 소원의 분수 |
| 등급 | 노멀(1성) · 보통(2성) · 레어(3성) · 시크릿(4성, 예외 1종 5성) |
| 성격 고정 배정 | `ClawPartner.OF` 159종 + `fallbackKey` 13종 = 172종 |
| 이미지 | 172종 모두 `assets/dolls/<id>.png` |
| 재능·역할군·반전 재능 | 미정(전 인형 빈 값) |

## 2. 등급 체계

내부 등급 키는 `easy` · `mid` · `hard` · `secret`이고, 별 개수와 화면 라벨·난이도·판매 코인은 아래와 같습니다 (`js/data.js`의 `GRADE` · `DIFF_TEXT` · `COIN_VALUE`).

| 등급 키 | 별 | 화면 라벨 | 난이도 | 코인 가치 | 인형 수 |
| --- | --- | --- | --- | --- | --- |
| `easy` | 1성 | 노멀 | 쉬움 | 3 | 30 |
| `mid` | 2성 | 보통 | 보통 | 5 | 61 |
| `hard` | 3성 | 레어 | 어려움 | 8 | 63 |
| `secret` | 4성 | 시크릿 | 극악 | 15 | 18 |
| **합계** | | | | | **172** |

별 개수 분포는 1성 30 · 2성 61 · 3성 61 · 4성 19 · 5성 1입니다. 5성은 소원의 분수 최종 보상 `wish_star_queen`(별의 여왕, `secret`) 한 종뿐입니다.

## 3. 기계·획득처별 인형 수 (기계 10대 + 소원의 분수)

| 기계 ID | 이름 | 분류 | 획득 방식 | 인형 수 | 노멀 | 보통 | 레어 | 시크릿 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `a1` | 🐾 동물 친구관 | 상시 | 상시 크레인 · 10분마다 새 인형 12~14마리 | 34 | 1 | 15 | 16 | 2 |
| `a2` | 🍙 먹거리·마을관 | 상시 | 상시 크레인 · 10분마다 새 인형 12~14마리 | 31 | 7 | 11 | 9 | 4 |
| `a3` | ✨ 자연·판타지관 | 상시 | 상시 크레인 · 10분마다 새 인형 12~14마리 | 12 | 0 | 3 | 7 | 2 |
| `t1` | 디저트 왕국 | 테마 | 테마 크레인 · 1시간마다 테마 2대 로테이션 | 12 | 2 | 5 | 4 | 1 |
| `t2` | 🌙 꿈나라 친구들 | 테마 | 테마 크레인 · 1시간마다 테마 2대 로테이션 | 13 | 2 | 5 | 4 | 2 |
| `t3` | 🪄 마법학교 | 테마 | 테마 크레인 · 1시간마다 테마 2대 로테이션 | 13 | 2 | 5 | 4 | 2 |
| `paint_world` | 🎨 물감 나라 대소동 | 테마 | 테마 크레인 · 1시간마다 테마 2대 로테이션 | 13 | 4 | 4 | 4 | 1 |
| `bubbly_bathhouse` | 🫧 보송보송 목욕탕 | 테마 | 테마 크레인 · 1시간마다 테마 2대 로테이션 | 13 | 4 | 4 | 4 | 1 |
| `aquarium` | 푸른 바다 친구들 | 테마 | 푸쉬 뽑기(알까기) 전용 · 테마 로테이션 | 13 | 4 | 4 | 4 | 1 |
| `s1` | 🎄 산타의 선물 공방 | 시즌 | 시즌 한정 2026-12-01~2026-12-31 | 12 | 4 | 4 | 3 | 1 |
| `wish_fountain` | ⛲ 소원의 분수 | 특수 획득처 | 누적 소원 마일스톤 보상 (하루 1회 무료 소원) | 6 | 0 | 1 | 4 | 1 |
| **합계** | | | | **172** | **30** | **61** | **63** | **18** |

소원의 분수(`wish_fountain`)는 크레인 기계가 아니라 누적 소원 보상으로만 얻는 특수 획득처이며, 6종 전부 `js/wish-data.js`의 마일스톤 보상입니다.

## 4. 인형 172종 전체 목록

재능 ID·재능 이름·역할군·반전 재능은 이번 단계에서 전부 빈 값(`""`)이라 표에서 `—`로 표시했습니다.

### 4.1 동물 친구관 (`a1`) — 34종

고양이·햄스터부터 숲속 친구까지 34종 · 획득: 상시 크레인 · 10분마다 새 인형 12~14마리

| # | 인형 ID | 이름 | 등급(성) | 성격 ID | 이미지 경로 | 렌더 | 성격 특징 | 재능 ID | 재능 이름 | 역할군 | 반전 재능 | 비고 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `mainecoon` | 맹이 | 시크릿(4성) | `p01` | `assets/dolls/mainecoon.png` | PNG + 캔버스 js/art-cats.js · ART.mainecoon | 애교·다정 응원형 | — | — | — | — | 상시 크레인 · 시크릿 등급 · species: cat · 집게 팁: 갈기가 풍성해 집게가 털에 묻혀 잘 미끄러져요 |
| 2 | `ragdoll` | 랙돌 | 레어(3성) | `p01` | `assets/dolls/ragdoll.png` | PNG + 캔버스 js/art-cats.js · ART.ragdoll | 애교·다정 응원형 | — | — | — | — | 상시 크레인 · species: cat · 집게 팁: 길게 늘어져 누워 있어 무게가 앞발 쪽으로 쏠려요 |
| 3 | `abyssinian` | 아비시니안 | 레어(3성) | `p09` | `assets/dolls/abyssinian.png` | PNG + 캔버스 js/art-cats.js · ART.abyssinian | 도도한 왕족 | — | — | — | — | 상시 크레인 · species: cat · 집게 팁: 동그란 몸이라 집게가 털을 못 물고 잘 미끄러져요 |
| 4 | `siamese` | 샴 | 보통(2성) | `p09` | `assets/dolls/siamese.png` | PNG + 캔버스 js/art-cats.js · ART.siamese | 도도한 왕족 | — | — | — | — | 상시 크레인 · species: cat · 집게 팁: 몸이 가늘고 앞발을 모아 앉아 무게가 가운데로 모여요 |
| 5 | `tuxedo` | 턱시도고양이 | 보통(2성) | `p02` | `assets/dolls/tuxedo.png` | PNG + 캔버스 js/art-cats.js · ART.tuxedo | 츤데레 | — | — | — | — | 상시 크레인 · species: cat · 집게 팁: 앞발을 든 자세라 중심이 한쪽으로 기울어요 |
| 6 | `cheesetabby` | 치즈고양이 | 보통(2성) | `p03` | `assets/dolls/cheesetabby.png` | PNG + 캔버스 js/art-cats.js · ART.cheesetabby | 느긋한 잠꾸러기 | — | — | — | — | 상시 크레인 · species: cat · 집게 팁: 식빵처럼 납작하게 퍼져 있어 집게가 털을 못 물어요 |
| 7 | `roborovski` | 로보로보스키 | 보통(2성) | `p05` | `assets/dolls/roborovski.png` | PNG + 캔버스 js/art-cats.js · ART.roborovski | 소심·예의바름 | — | — | — | — | 상시 크레인 · species: hamster · 집게 팁: 몸집이 아주 작고 가벼워 집게가 살짝 스치면 놓쳐요 |
| 8 | `golden_sepia_banded` | 세피아 밴디드 | 레어(3성) | `p06` | `assets/dolls/golden_sepia_banded.png` | PNG + 캔버스 js/art-cats.js · ART.golden_sepia_banded | 먹보 | — | — | — | — | 상시 크레인 · species: hamster · 집게 팁: 크고 묵직한 골든 체형 — 들면 자꾸 미끄러져요 |
| 9 | `golden_black_dominant` | 블랙 도미넌트 | 레어(3성) | `p08` | `assets/dolls/golden_black_dominant.png` | PNG + 캔버스 js/art-cats.js · ART.golden_black_dominant | 다정한 보호자 | — | — | — | — | 상시 크레인 · species: hamster · 집게 팁: 납작하게 엎드려 있어 집게가 털을 못 물고 미끄러져요 |
| 10 | `dwarf_djungarian` | 정글리안 | 보통(2성) | `p04` | `assets/dolls/dwarf_djungarian.png` | PNG + 캔버스 js/art-cats.js · ART.dwarf_djungarian | 장난꾸러기 | — | — | — | — | 상시 크레인 · species: hamster · 집게 팁: 몸이 가볍고 동글동글해 잘 굴러가요 |
| 11 | `dwarf_pudding` | 푸딩 | 노멀(1성) | `p01` | `assets/dolls/dwarf_pudding.png` | PNG + 캔버스 js/art-cats.js · ART.dwarf_pudding | 애교·다정 응원형 | — | — | — | — | 상시 크레인 · species: hamster · 집게 팁: 볼이 통통해 앞쪽으로 무게가 쏠려요 |
| 12 | `calico_orig` | 모냥 | 보통(2성) | `p04` | `assets/dolls/calico_orig.png` | PNG + 캔버스 js/art-m6.js · ART.calico_orig | 장난꾸러기 | — | — | — | — | 상시 크레인 · species: cat · 집게 팁: 몸이 동글고 털이 고와 집게가 살짝 미끄러져요 |
| 13 | `tabby_bell_cat` | 고등어 방울냥 | 보통(2성) | `p08` | `assets/dolls/tabby_bell_cat.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 다정한 보호자 | — | — | — | — | 상시 크레인 · species: cat · 집게 팁: 방울이 또르르 굴러 집게 중심이 자꾸 흔들려요 |
| 14 | `ribbon_cat` | 리본 냥이 | 레어(3성) | `p09` | `assets/dolls/ribbon_cat.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 도도한 왕족 | — | — | — | — | 상시 크레인 · species: cat · 집게 팁: 귀에 얹은 리본이 커서 집게가 리본만 집어요 |
| 15 | `capybara_yuzu` | 유자 카피바라 | 보통(2성) | `p12` | `assets/dolls/capybara_yuzu.png` | PNG + 캔버스 js/art-m2.js · ART.capybara_yuzu | 과묵한 담백 | — | — | — | — | 상시 크레인 · 집게 팁: 통통한 엉덩이 쪽이 무거워 뒤로 자꾸 눕는대요 |
| 16 | `otter_baby` | 아기 수달 | 레어(3성) | `p01` | `assets/dolls/otter_baby.png` | PNG + 캔버스 js/art-m2.js · ART.otter_baby | 애교·다정 응원형 | — | — | — | — | 상시 크레인 · 집게 팁: 납작하게 누워 있어 집게가 배를 못 물고 흘러내려요 |
| 17 | `bichon` | 리본 생쥐 | 레어(3성) | `p05` | `assets/dolls/bichon.png` | PNG + 캔버스 js/art-m2.js · ART.bichon | 소심·예의바름 | — | — | — | — | 상시 크레인 · 집게 팁: 곱슬털이 공기처럼 가벼워 집게에 털만 잡혀요 |
| 18 | `redpanda` | 레서판다 | 레어(3성) | `p03` | `assets/dolls/redpanda.png` | PNG + 캔버스 js/art-m2.js · ART.redpanda | 느긋한 잠꾸러기 | — | — | — | — | 상시 크레인 · 집게 팁: 꼬리가 무거워 뒤쪽으로 자꾸 기울어요 |
| 19 | `alpaca_baby` | 아기 알파카 | 보통(2성) | `p04` | `assets/dolls/alpaca_baby.png` | PNG + 캔버스 js/art-m2.js · ART.alpaca_baby | 장난꾸러기 | — | — | — | — | 상시 크레인 · 집게 팁: 목이 길어 위쪽이 무거워 집게가 자꾸 미끄러져요 |
| 20 | `quokka` | 쿼카 | 레어(3성) | `p01` | `assets/dolls/quokka.png` | PNG + 캔버스 js/art-m2.js · ART.quokka | 애교·다정 응원형 | — | — | — | — | 상시 크레인 · 집게 팁: 볼이 통통해 앞으로 자꾸 고개를 숙여요 |
| 21 | `fennec` | 사막여우 | 레어(3성) | `p11` | `assets/dolls/fennec.png` | PNG + 캔버스 js/art-m2.js · ART.fennec | 모험가 | — | — | — | — | 상시 크레인 · 집게 팁: 귀가 커서 위쪽이 가볍고 몸이 뒤로 잘 굴러요 |
| 22 | `baby_seal` | 아기 물범 | 보통(2성) | `p09` | `assets/dolls/baby_seal.png` | PNG + 캔버스 js/art-m2.js · ART.baby_seal | 도도한 왕족 | — | — | — | — | 상시 크레인 · 집게 팁: 미끈한 솜털이라 집게가 물어도 자꾸 빠져요 |
| 23 | `fluffy_fox` | 솜털 아기여우 | 레어(3성) | `p12` | `assets/dolls/fluffy_fox.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 과묵한 담백 | — | — | — | — | 상시 크레인 · 집게 팁: 꼬리 솜이 하늘거려 무게가 잘 안 잡혀요 |
| 24 | `mushroom_hedgehog` | 버섯 모자 다람쥐 | 레어(3성) | `p05` | `assets/dolls/mushroom_hedgehog.png` | PNG + 캔버스 js/art-m5.js · ART.mushroom_hedgehog | 소심·예의바름 | — | — | — | — | 상시 크레인 · 집게 팁: 모자가 크고 둥글어 집게가 모자만 집어요 |
| 25 | `clover_rabbit` | 네잎클로버 토끼 | 레어(3성) | `p11` | `assets/dolls/clover_rabbit.png` | PNG + 캔버스 js/art-m5.js · ART.clover_rabbit | 모험가 | — | — | — | — | 상시 크레인 · 집게 팁: 클로버를 안은 앞발 쪽으로 무게가 쏠려요 |
| 26 | `tulip_duck` | 튤립 오리 | 보통(2성) | `p01` | `assets/dolls/tulip_duck.png` | PNG + 캔버스 js/art-m5.js · ART.tulip_duck | 애교·다정 응원형 | — | — | — | — | 상시 크레인 · 집게 팁: 튤립 꽃잎이 위로 솟아 머리가 무거워요 |
| 27 | `acorn_squirrel` | 도토리 다람쥐 | 보통(2성) | `p08` | `assets/dolls/acorn_squirrel.png` | PNG + 캔버스 js/art-m5.js · ART.acorn_squirrel | 다정한 보호자 | — | — | — | — | 상시 크레인 · 집게 팁: 도토리를 안아 앞쪽이 무거워요 |
| 28 | `striped_squirrel` | 줄무늬 다람쥐 | 보통(2성) | `p04` | `assets/dolls/striped_squirrel.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 장난꾸러기 | — | — | — | — | 상시 크레인 · 집게 팁: 부푼 꼬리가 옆으로 넓어 집게가 꼬리부터 문답니다 |
| 29 | `fluffy_squirrel` | 솜털 다람쥐 | 보통(2성) | `p03` | `assets/dolls/fluffy_squirrel.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 느긋한 잠꾸러기 | — | — | — | — | 상시 크레인 · 집게 팁: 솜털이 부풀어 집게가 겉털만 잡아요 |
| 30 | `pinecone_owl` | 솔방울 부엉이 | 레어(3성) | `p08` | `assets/dolls/pinecone_owl.png` | PNG + 캔버스 js/art-m5.js · ART.pinecone_owl | 다정한 보호자 | — | — | — | — | 상시 크레인 · 집게 팁: 비늘 모양 몸이 각져 집게가 잘 못 물어요 |
| 31 | `moss_frog` | 개구리 탈 곰돌이 | 보통(2성) | `p10` | `assets/dolls/moss_frog.png` | PNG + 캔버스 js/art-m5.js · ART.moss_frog | 4차원 엉뚱이 | — | — | — | — | 상시 크레인 · 집게 팁: 개구리 후드가 푹신해 집게가 자꾸 헛물켜요 |
| 32 | `cherry_deer` | 벚꽃 사슴 | 시크릿(4성) | `p07` | `assets/dolls/cherry_deer.png` | PNG + 캔버스 js/art-m5.js · ART.cherry_deer | 감성·낭만 | — | — | — | — | 상시 크레인 · 시크릿 등급 · 집게 팁: 꽃뿔이 위로 뻗어 머리가 가볍고 잘 흔들려요 |
| 33 | `apron_dog` | 식빵 둥지 햄찌 | 레어(3성) | `p03` | `assets/dolls/apron_dog.png` | PNG + 캔버스 js/art-m6.js · ART.apron_dog | 느긋한 잠꾸러기 | — | — | — | — | 상시 크레인 · species: hamster · 집게 팁: 빵 테두리가 둥글어 집게가 빵만 집어요 |
| 34 | `honeybee_corgi` | 방울 아기 호랑이 | 레어(3성) | `p05` | `assets/dolls/honeybee_corgi.png` | PNG + 캔버스 js/art-m6.js · ART.honeybee_corgi | 소심·예의바름 | — | — | — | — | 상시 크레인 · 집게 팁: 목에 단 금방울이 또르르 굴러 중심이 흔들려요 |

### 4.2 먹거리·마을관 (`a2`) — 31종

분식·디저트와 마을 친구 31종 · 획득: 상시 크레인 · 10분마다 새 인형 12~14마리

| # | 인형 ID | 이름 | 등급(성) | 성격 ID | 이미지 경로 | 렌더 | 성격 특징 | 재능 ID | 재능 이름 | 역할군 | 반전 재능 | 비고 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 35 | `choux_fish` | 슈크림 붕어빵 | 노멀(1성) | `p06` | `assets/dolls/choux_fish.png` | PNG + 캔버스 js/art-m3.js · ART.choux_fish | 먹보 | — | — | — | — | 상시 크레인 · 집게 팁: 배가 통통해 집게가 옆으로 밀려요 |
| 36 | `redbean_fish` | 팥 붕어빵 | 노멀(1성) | `p06` | `assets/dolls/redbean_fish.png` | PNG + 캔버스 js/art-m3.js · ART.redbean_fish | 먹보 | — | — | — | — | 상시 크레인 · 집게 팁: 팥 앙금이 무거워 아래로 처져요 |
| 37 | `kimbap_chick` | 삼각김밥 병아리 | 보통(2성) | `p05` | `assets/dolls/kimbap_chick.png` | PNG + 캔버스 js/art-m3.js · ART.kimbap_chick | 소심·예의바름 | — | — | — | — | 상시 크레인 · 집게 팁: 삼각형이라 집게가 각을 잡기 어려워요 |
| 38 | `cake_bear` | 딸기생크림 케이크 곰 | 레어(3성) | `p02` | `assets/dolls/cake_bear.png` | PNG + 캔버스 js/art-m3.js · ART.cake_bear | 츤데레 | — | — | — | — | 상시 크레인 · 집게 팁: 딸기가 윗쪽에 얹혀 머리가 무거워요 |
| 39 | `tteokbokki` | 떡꼬치 | 보통(2성) | `p06` | `assets/dolls/tteokbokki.png` | PNG + 캔버스 js/art-m3.js · ART.tteokbokki | 먹보 | — | — | — | — | 상시 크레인 · 집게 팁: 세로로 길쭉해 집게가 꼬치를 놓치기 쉬워요 |
| 40 | `melon_frog` | 메론소다 개구리 | 보통(2성) | `p04` | `assets/dolls/melon_frog.png` | PNG + 캔버스 js/art-m3.js · ART.melon_frog | 장난꾸러기 | — | — | — | — | 상시 크레인 · 집게 팁: 잔이 앞쪽에 달려 무게가 앞으로 쏠려요 |
| 41 | `eggroll_puppy` | 계란말이 강아지 | 보통(2성) | `p08` | `assets/dolls/eggroll_puppy.png` | PNG + 캔버스 js/art-m3.js · ART.eggroll_puppy | 다정한 보호자 | — | — | — | — | 상시 크레인 · 집게 팁: 말린 계란 층이 미끌미끌해 잘 빠져요 |
| 42 | `takoyaki_octo` | 타코야끼 문어 | 레어(3성) | `p06` | `assets/dolls/takoyaki_octo.png` | PNG + 캔버스 js/art-m3.js · ART.takoyaki_octo | 먹보 | — | — | — | — | 상시 크레인 · 집게 팁: 둥근 공이라 집게가 자꾸 옆으로 미끄러져요 |
| 43 | `golden_potato_fairy` | 황금감자 요정 | 시크릿(4성) | `p10` | `assets/dolls/golden_potato_fairy.png` | PNG + 캔버스 js/art-m6.js · ART.golden_potato_fairy | 4차원 엉뚱이 | — | — | — | — | 상시 크레인 · 시크릿 등급 · 집게 팁: 반짝이는 몸이 미끄러워 집게가 금빛을 놓쳐요 |
| 44 | `claw_raccoon_boss` | 집게 너구리 사장님 | 시크릿(4성) | `p08` | `assets/dolls/claw_raccoon_boss.png` | PNG + 캔버스 js/art-m6.js · ART.claw_raccoon_boss | 다정한 보호자 | — | — | — | — | 상시 크레인 · 시크릿 등급 · 집게 팁: 조끼와 동전 때문에 배가 묵직해요 |
| 45 | `king_potato` | 왕감자 인형 | 레어(3성) | `p09` | `assets/dolls/king_potato.png` | PNG + 캔버스 js/art-m6.js · ART.king_potato | 도도한 왕족 | — | — | — | — | 상시 크레인 · 집게 팁: 왕관과 망토가 무거워 위에서부터 기울어요 |
| 46 | `billboard_robot` | 전광판 꼬마로봇 | 레어(3성) | `p07` | `assets/dolls/billboard_robot.png` | PNG + 캔버스 js/art-m6.js · ART.billboard_robot | 감성·낭만 | — | — | — | — | 상시 크레인 · 집게 팁: 네모난 머리라 집게가 각에 걸려요 |
| 47 | `coin_fairy` | 꿀벌 곰돌이 | 시크릿(4성) | `p01` | `assets/dolls/coin_fairy.png` | PNG + 캔버스 js/art-m6.js · ART.coin_fairy | 애교·다정 응원형 | — | — | — | — | 상시 크레인 · 시크릿 등급 · 집게 팁: 반짝이 날개 때문에 무게중심이 자꾸 흔들려요 |
| 48 | `mochi_bear` | 복실 아기 강아지 | 노멀(1성) | `p01` | `assets/dolls/mochi_bear.png` | PNG + 캔버스 js/art-m6.js · ART.mochi_bear | 애교·다정 응원형 | — | — | — | — | 상시 크레인 · 집게 팁: 납작하고 동글동글해 집게가 자꾸 흘려요 |
| 49 | `strawberry_cat` | 딸기우유 고양이 | 보통(2성) | `p02` | `assets/dolls/strawberry_cat.png` | PNG + 캔버스 js/art-m6.js · ART.strawberry_cat | 츤데레 | — | — | — | — | 상시 크레인 · species: cat · 집게 팁: 우유 팩이 앞에 있어 무게가 앞으로 쏠려요 |
| 50 | `food_banana` | 바나나 | 노멀(1성) | `p10` | `assets/dolls/food_banana.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 4차원 엉뚱이 | — | — | — | — | 상시 크레인 · 집게 팁: 껍질이 활짝 벗겨져 집게가 껍질만 물고 놓쳐요 |
| 51 | `food_avocado` | 아보카도 | 노멀(1성) | `p12` | `assets/dolls/food_avocado.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 과묵한 담백 | — | — | — | — | 상시 크레인 · 집게 팁: 동그란 씨앗이 무거워 앞쪽으로 기울어요 |
| 52 | `food_fried_egg` | 계란후라이 | 노멀(1성) | `p04` | `assets/dolls/food_fried_egg.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 장난꾸러기 | — | — | — | — | 상시 크레인 · 집게 팁: 납작해서 집게가 흰자 가장자리만 스쳐요 |
| 53 | `food_pretzel` | 프레첼 | 노멀(1성) | `p12` | `assets/dolls/food_pretzel.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 과묵한 담백 | — | — | — | — | 상시 크레인 · 집게 팁: 가운데 뚫린 구멍으로 집게가 쏙 빠져요 |
| 54 | `food_croissant_fox` | 크로와상 여우 | 보통(2성) | `p12` | `assets/dolls/food_croissant_fox.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 과묵한 담백 | — | — | — | — | 상시 크레인 · 집게 팁: 풍성한 크로와상 꼬리가 무거워 뒤로 쏠려요 |
| 55 | `food_bubbletea_bear` | 버블티 곰돌이 | 보통(2성) | `p06` | `assets/dolls/food_bubbletea_bear.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 먹보 | — | — | — | — | 상시 크레인 · 집게 팁: 컵 아래로 펄이 가라앉아 무게가 아래로 쏠려요 |
| 56 | `food_hotteok_squirrel` | 호떡 다람쥐 | 보통(2성) | `p06` | `assets/dolls/food_hotteok_squirrel.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 먹보 | — | — | — | — | 상시 크레인 · 집게 팁: 호떡 시럽이 끈적해 집게가 붙잡기 어려워요 |
| 57 | `food_grapes` | 포도송이 | 보통(2성) | `p12` | `assets/dolls/food_grapes.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 과묵한 담백 | — | — | — | — | 상시 크레인 · 집게 팁: 알알이 볼록해 집게가 송이 사이로 미끄러져요 |
| 58 | `food_pancake_cat` | 팬케이크 고양이 | 보통(2성) | `p06` | `assets/dolls/food_pancake_cat.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 먹보 | — | — | — | — | 상시 크레인 · species: cat · 집게 팁: 시럽이 접시까지 흘러 아래로 미끄러워요 |
| 59 | `food_egg_sushi_chick` | 계란초밥 병아리 | 보통(2성) | `p05` | `assets/dolls/food_egg_sushi_chick.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 소심·예의바름 | — | — | — | — | 상시 크레인 · 집게 팁: 매끈한 김띠가 미끄러워 옆으로 잘 흘러요 |
| 60 | `food_milk_cat` | 딸기우유팩 고양이 | 레어(3성) | `p02` | `assets/dolls/food_milk_cat.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 츤데레 | — | — | — | — | 상시 크레인 · species: cat · 집게 팁: 팩 모서리가 각져 집게가 각을 잡기 어려워요 |
| 61 | `food_cherry_twins` | 체리 쌍둥이 | 레어(3성) | `p04` | `assets/dolls/food_cherry_twins.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 장난꾸러기 | — | — | — | — | 상시 크레인 · 집게 팁: 두 송이가 한 몸이라 무게가 한쪽으로 쏠려요 · 코드상 캐시 버스팅 쿼리 ?v=20261212Polish1 |
| 62 | `food_star_churros` | 별빛 츄러스 | 레어(3성) | `p10` | `assets/dolls/food_star_churros.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 4차원 엉뚱이 | — | — | — | — | 상시 크레인 · 집게 팁: 별 모양 뾰족한 끝에 집게가 걸리기만 해요 |
| 63 | `food_honey_bear` | 꿀단지 아기곰 | 레어(3성) | `p06` | `assets/dolls/food_honey_bear.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 먹보 | — | — | — | — | 상시 크레인 · 집게 팁: 꿀이 뚝뚝 흘러 단지가 미끌미끌해요 |
| 64 | `food_tangerine_duck` | 귤껍질 오리 | 레어(3성) | `p04` | `assets/dolls/food_tangerine_duck.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 장난꾸러기 | — | — | — | — | 상시 크레인 · 집게 팁: 귤껍질 옷이 두툼해 무게가 아래로 쏠려요 |
| 65 | `food_royal_tea_rabbit` | 로열 밀크티 토끼 | 시크릿(4성) | `p09` | `assets/dolls/food_royal_tea_rabbit.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 도도한 왕족 | — | — | — | — | 상시 크레인 · 시크릿 등급 · 집게 팁: 주전자 손잡이에만 집게가 걸려 자꾸 놓쳐요 |

### 4.3 자연·판타지관 (`a3`) — 12종

날씨·밤하늘과 판타지 친구 12종 · 획득: 상시 크레인 · 10분마다 새 인형 12~14마리

| # | 인형 ID | 이름 | 등급(성) | 성격 ID | 이미지 경로 | 렌더 | 성격 특징 | 재능 ID | 재능 이름 | 역할군 | 반전 재능 | 비고 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 66 | `cloud_sheep` | 하얀 아기 고래 | 보통(2성) | `p07` | `assets/dolls/cloud_sheep.png` | PNG + 캔버스 js/art-m4.js · ART.cloud_sheep | 감성·낭만 | — | — | — | — | 상시 크레인 · 집게 팁: 매끈한 몸이 미끄러워 집게가 자꾸 흘려요 |
| 67 | `star_ghost` | 별사탕 유령 | 레어(3성) | `p01` | `assets/dolls/star_ghost.png` | PNG + 캔버스 js/art-m4.js · ART.star_ghost | 애교·다정 응원형 | — | — | — | — | 상시 크레인 · 집게 팁: 하늘거리는 아랫자락이 집게를 자꾸 빠져나가요 |
| 68 | `crescent_cat` | 반달 고양이 | 레어(3성) | `p07` | `assets/dolls/crescent_cat.png` | PNG + 캔버스 js/art-m4.js · ART.crescent_cat | 감성·낭만 | — | — | — | — | 상시 크레인 · species: cat · 집게 팁: 목의 반달이 묵직해 고개가 자꾸 기울어요 |
| 69 | `thunder_dragon` | 번개 아기용 | 레어(3성) | `p05` | `assets/dolls/thunder_dragon.png` | PNG + 캔버스 js/art-m4.js · ART.thunder_dragon | 소심·예의바름 | — | — | — | — | 상시 크레인 · 집게 팁: 등의 번개 돌기가 걸려 집게가 자주 미끄러져요 |
| 70 | `rainbow_jelly` | 무지개 해파리 | 레어(3성) | `p10` | `assets/dolls/rainbow_jelly.png` | PNG + 캔버스 js/art-m4.js · ART.rainbow_jelly | 4차원 엉뚱이 | — | — | — | — | 상시 크레인 · 집게 팁: 촉수가 길게 늘어져 집게에 엉켜요 |
| 71 | `aurora_fox` | 오로라 여우 | 시크릿(4성) | `p07` | `assets/dolls/aurora_fox.png` | PNG + 캔버스 js/art-m4.js · ART.aurora_fox | 감성·낭만 | — | — | — | — | 상시 크레인 · 시크릿 등급 · 집게 팁: 꼬리가 하늘하늘해 무게중심을 잡기 어려워요 |
| 72 | `snow_bunny` | 눈사람 토끼 | 보통(2성) | `p05` | `assets/dolls/snow_bunny.png` | PNG + 캔버스 js/art-m4.js · ART.snow_bunny | 소심·예의바름 | — | — | — | — | 상시 크레인 · 집게 팁: 둥근 눈덩이가 미끄러워 집게가 자꾸 굴려요 |
| 73 | `sun_lion` | 태양 사자 | 레어(3성) | `p08` | `assets/dolls/sun_lion.png` | PNG + 캔버스 js/art-m4.js · ART.sun_lion | 다정한 보호자 | — | — | — | — | 상시 크레인 · 집게 팁: 뻗친 햇살 갈기가 서로 걸려 집게가 놓쳐요 |
| 74 | `cactus_bear` | 선인장 곰돌이 | 보통(2성) | `p02` | `assets/dolls/cactus_bear.png` | PNG + 캔버스 js/art-m5.js · ART.cactus_bear | 츤데레 | — | — | — | — | 상시 크레인 · 집게 팁: 화분이 아래쪽에 붙어 무게가 바닥으로 쏠려요 |
| 75 | `starlight_unicorn` | 별빛 유니콘 | 레어(3성) | `p09` | `assets/dolls/starlight_unicorn.png` | PNG + 캔버스 js/art-m6.js · ART.starlight_unicorn | 도도한 왕족 | — | — | — | — | 상시 크레인 · 집게 팁: 갈기가 길어 집게에 휘감겨요 |
| 76 | `moon_rabbit` | 달빛 토끼 | 레어(3성) | `p10` | `assets/dolls/moon_rabbit.png` | PNG + 캔버스 js/art-m6.js · ART.moon_rabbit | 4차원 엉뚱이 | — | — | — | — | 상시 크레인 · 집게 팁: 등의 달이 무거워 뒤로 눕기 쉬워요 |
| 77 | `rainbow_alpaca` | 무지개 알파카 | 시크릿(4성) | `p04` | `assets/dolls/rainbow_alpaca.png` | PNG + 캔버스 js/art-m6.js · ART.rainbow_alpaca | 장난꾸러기 | — | — | — | — | 상시 크레인 · 시크릿 등급 · 집게 팁: 무지개 털이 층층이라 집게가 자꾸 미끄러져요 |

### 4.4 디저트 왕국 (`t1`) — 12종

딸기 디저트 친구 12종 · 획득: 테마 크레인 · 1시간마다 테마 2대 로테이션

| # | 인형 ID | 이름 | 등급(성) | 성격 ID | 이미지 경로 | 렌더 | 성격 특징 | 재능 ID | 재능 이름 | 역할군 | 반전 재능 | 비고 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 78 | `strawberry_mochi_rabbit` | 딸기모찌 토끼 | 노멀(1성) | `p01` | `assets/dolls/strawberry_mochi_rabbit.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 애교·다정 응원형 | — | — | — | — | 테마 크레인 · 집게 팁: 귀가 길게 늘어져 있어 집게가 귀만 집어요 |
| 79 | `custard_pudding_duck` | 커스터드 푸딩 오리 | 노멀(1성) | `p06` | `assets/dolls/custard_pudding_duck.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 먹보 | — | — | — | — | 테마 크레인 · 집게 팁: 푸딩처럼 출렁여서 집게가 자꾸 흘려요 |
| 80 | `choco_cornet_hedgehog` | 초코 소라빵 고슴도치 | 보통(2성) | `p05` | `assets/dolls/choco_cornet_hedgehog.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 소심·예의바름 | — | — | — | — | 테마 크레인 · 집게 팁: 등의 빵이 넓고 무거워 뒤로 자꾸 기울어요 |
| 81 | `blueberry_macaron_cat` | 블루베리 마카롱 고양이 | 보통(2성) | `p02` | `assets/dolls/blueberry_macaron_cat.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 츤데레 | — | — | — | — | 테마 크레인 · species: cat · 집게 팁: 마카롱 껍질이 두꺼워 집게가 껍질만 물어요 |
| 82 | `melonpan_turtle` | 메론빵 거북이 | 보통(2성) | `p03` | `assets/dolls/melonpan_turtle.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 느긋한 잠꾸러기 | — | — | — | — | 테마 크레인 · 집게 팁: 둥근 껍질이 미끌미끌해 잘 굴러가요 |
| 83 | `cotton_candy_sheep` | 솜사탕 양 | 보통(2성) | `p01` | `assets/dolls/cotton_candy_sheep.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 애교·다정 응원형 | — | — | — | — | 테마 크레인 · 집게 팁: 솜털이 공기처럼 가벼워 집게가 겉털만 잡아요 |
| 84 | `donut_panda` | 도넛 판다 | 보통(2성) | `p06` | `assets/dolls/donut_panda.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 먹보 | — | — | — | — | 테마 크레인 · 집게 팁: 도넛 구멍에 집게가 걸려 잘 미끄러져요 |
| 85 | `peach_tart_fox` | 복숭아 타르트 여우 | 레어(3성) | `p12` | `assets/dolls/peach_tart_fox.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 과묵한 담백 | — | — | — | — | 테마 크레인 · 집게 팁: 잠든 채 꼬리를 감고 있어 무게가 한쪽으로 쏠려요 |
| 86 | `strawberry_crepe_otter` | 딸기 크레페 수달 | 레어(3성) | `p11` | `assets/dolls/strawberry_crepe_otter.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 모험가 | — | — | — | — | 테마 크레인 · 집게 팁: 크레페 자락이 하늘거려 집게가 종이만 집어요 |
| 87 | `creamsoda_seal` | 크림소다 물범 | 레어(3성) | `p12` | `assets/dolls/creamsoda_seal.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 과묵한 담백 | — | — | — | — | 테마 크레인 · 집게 팁: 투명한 잔이 미끈해 집게가 유리만 미끄러져요 |
| 88 | `choco_cake_bear` | 초코케이크 곰 | 레어(3성) | `p01` | `assets/dolls/choco_cake_bear.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 애교·다정 응원형 | — | — | — | — | 테마 크레인 · 집게 팁: 층층이 쌓인 몸통이 묵직해 들면 자꾸 처져요 |
| 89 | `strawberry_parfait_princess` | 딸기 파르페 공주 | 시크릿(4성) | `p09` | `assets/dolls/strawberry_parfait_princess.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 도도한 왕족 | — | — | — | — | 테마 크레인 · 시크릿 등급 · 집게 팁: 왕관이 반짝일 때를 노려 왕관 아래를 정확히 물어야 해요 |

### 4.5 꿈나라 친구들 (`t2`) — 13종

달빛 아래 잠든 친구 13종 · 획득: 테마 크레인 · 1시간마다 테마 2대 로테이션

| # | 인형 ID | 이름 | 등급(성) | 성격 ID | 이미지 경로 | 렌더 | 성격 특징 | 재능 ID | 재능 이름 | 역할군 | 반전 재능 | 비고 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 90 | `blanket_hamster` | 이불 햄스터 | 노멀(1성) | `p03` | `assets/dolls/blanket_hamster.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 느긋한 잠꾸러기 | — | — | — | — | 테마 크레인 · species: hamster · 집게 팁: 이불이 넓게 퍼져 있어 집게가 이불자락만 물어요 |
| 91 | `pillow_rabbit` | 베개 토끼 | 노멀(1성) | `p03` | `assets/dolls/pillow_rabbit.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 느긋한 잠꾸러기 | — | — | — | — | 테마 크레인 · 집게 팁: 귀가 길어 집게가 귀 끝만 집고 자꾸 놓쳐요 |
| 92 | `sleepy_penguin` | 꾸벅꾸벅 펭귄 | 보통(2성) | `p03` | `assets/dolls/sleepy_penguin.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 느긋한 잠꾸러기 | — | — | — | — | 테마 크레인 · 집게 팁: 모자가 푹신해서 집게가 모자만 잡아요 |
| 93 | `star_candy_bear` | 별사탕 아기곰 | 보통(2성) | `p10` | `assets/dolls/star_candy_bear.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 4차원 엉뚱이 | — | — | — | — | 테마 크레인 · 집게 팁: 별이 몸 앞으로 튀어나와 무게가 앞쪽으로 쏠려요 |
| 94 | `pajama_otter` | 잠옷 수달 | 보통(2성) | `p03` | `assets/dolls/pajama_otter.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 느긋한 잠꾸러기 | — | — | — | — | 테마 크레인 · 집게 팁: 옆으로 누워 있어 집게 중심이 한쪽으로 밀려요 |
| 95 | `dream_cloud_sheep` | 구름 양 | 보통(2성) | `p07` | `assets/dolls/dream_cloud_sheep.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 감성·낭만 | — | — | — | — | 테마 크레인 · 집게 팁: 구름 털이 공기처럼 가벼워 집게가 겉털만 잡아요 |
| 96 | `dream_eater_tapir` | 꿈먹는 맥 | 보통(2성) | `p12` | `assets/dolls/dream_eater_tapir.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 과묵한 담백 | — | — | — | — | 테마 크레인 · 집게 팁: 납작하게 엎드려 있어 집게가 등을 못 물어요 |
| 97 | `crescent_fox` | 초승달 여우 | 레어(3성) | `p07` | `assets/dolls/crescent_fox.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 감성·낭만 | — | — | — | — | 테마 크레인 · 집게 팁: 초승달이 넓게 뻗어 있어 무게가 달 쪽으로 쏠려요 |
| 98 | `lullaby_musicbox_cat` | 자장가 오르골 고양이 | 레어(3성) | `p03` | `assets/dolls/lullaby_musicbox_cat.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 느긋한 잠꾸러기 | — | — | — | — | 테마 크레인 · species: cat · 집게 팁: 오르골이 묵직해 집게가 고양이 대신 상자만 물어요 |
| 99 | `dream_butterfly_cat` | 꿈나비 고양이 | 레어(3성) | `p07` | `assets/dolls/dream_butterfly_cat.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 감성·낭만 | — | — | — | — | 테마 크레인 · species: cat · 집게 팁: 날개가 넓게 펼쳐져 집게가 날개만 스쳐요 |
| 100 | `sleeping_baby_dragon` | 잠든 아기 용 | 레어(3성) | `p03` | `assets/dolls/sleeping_baby_dragon.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 느긋한 잠꾸러기 | — | — | — | — | 테마 크레인 · 집게 팁: 구름째로 무거워 들면 자꾸 미끄러져요 |
| 101 | `milkyway_dream_fairy` | 은하수 꿈의 요정 | 시크릿(4성) | `p07` | `assets/dolls/milkyway_dream_fairy.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 감성·낭만 | — | — | — | — | 테마 크레인 · 시크릿 등급 · 집게 팁: 갈기가 사방으로 흘러내려 집게가 털에 묻혀요 |
| 102 | `dreamcatcher_owl` | 드림캐쳐 부엉이 | 시크릿(4성) | `p08` | `assets/dolls/dreamcatcher_owl.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 다정한 보호자 | — | — | — | — | 테마 크레인 · 시크릿 등급 · 집게 팁: 고리가 크게 비어 있어 집게가 실만 건드려요 |

### 4.6 마법학교 (`t3`) — 13종

수정과 마법이 가득한 교실 13종 · 획득: 테마 크레인 · 1시간마다 테마 2대 로테이션

| # | 인형 ID | 이름 | 등급(성) | 성격 ID | 이미지 경로 | 렌더 | 성격 특징 | 재능 ID | 재능 이름 | 역할군 | 반전 재능 | 비고 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 103 | `apprentice_wizard_cat` | 견습 마법사 고양이 | 노멀(1성) | `p11` | `assets/dolls/apprentice_wizard_cat.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 모험가 | — | — | — | — | 테마 크레인 · species: cat · 집게 팁: 모자와 지팡이가 옆으로 벌어져 무게가 한쪽으로 쏠려요 |
| 104 | `magic_candle_ghost` | 마법 양초 유령 | 노멀(1성) | `p10` | `assets/dolls/magic_candle_ghost.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 4차원 엉뚱이 | — | — | — | — | 테마 크레인 · 집게 팁: 왁스가 말랑해서 집게가 자꾸 흘려요 |
| 105 | `potion_slime` | 마법약 슬라임 | 보통(2성) | `p04` | `assets/dolls/potion_slime.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 장난꾸러기 | — | — | — | — | 테마 크레인 · 집게 팁: 유리가 매끈해 집게가 병만 미끄러져요 |
| 106 | `broomstick_hamster` | 빗자루 햄스터 | 보통(2성) | `p11` | `assets/dolls/broomstick_hamster.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 모험가 | — | — | — | — | 테마 크레인 · species: hamster · 집게 팁: 가로로 길어 집게 중심을 빗자루 자루에 맞춰야 해요 |
| 107 | `spellbook_owl` | 마법책 부엉이 | 보통(2성) | `p08` | `assets/dolls/spellbook_owl.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 다정한 보호자 | — | — | — | — | 테마 크레인 · 집게 팁: 펼친 책이 넓고 무거워 집게가 책장만 물어요 |
| 108 | `baby_mandragora` | 아기 만드라고라 | 보통(2성) | `p02` | `assets/dolls/baby_mandragora.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 츤데레 | — | — | — | — | 테마 크레인 · 집게 팁: 화분이 아래로 묵직해 들면 자꾸 기울어요 |
| 109 | `flame_baby_dragon` | 불꽃 아기 드래곤 | 보통(2성) | `p02` | `assets/dolls/flame_baby_dragon.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 츤데레 | — | — | — | — | 테마 크레인 · 집게 팁: 꼬리 불꽃이 톡 튀어나와 집게가 자꾸 헛물어요 |
| 110 | `crystal_ball_rabbit` | 수정구슬 토끼 | 레어(3성) | `p10` | `assets/dolls/crystal_ball_rabbit.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 4차원 엉뚱이 | — | — | — | — | 테마 크레인 · 집게 팁: 수정구슬이 둥글고 매끈해 집게가 미끄러져요 |
| 111 | `magic_key_ferret` | 마법 열쇠 페럿 | 레어(3성) | `p11` | `assets/dolls/magic_key_ferret.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 모험가 | — | — | — | — | 테마 크레인 · 집게 팁: 열쇠가 가로로 길어 무게가 열쇠 쪽으로 쏠려요 |
| 112 | `rose_witch_bear` | 장미 마녀 곰 | 레어(3성) | `p09` | `assets/dolls/rose_witch_bear.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 도도한 왕족 | — | — | — | — | 테마 크레인 · 집게 팁: 망토 자락이 넓게 퍼져 집게가 옷감만 잡아요 |
| 113 | `cauldron_octopus` | 마법 가마솥 문어 | 레어(3성) | `p06` | `assets/dolls/cauldron_octopus.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 먹보 | — | — | — | — | 테마 크레인 · 집게 팁: 가마솥이 무겁고 둥글어 들면 자꾸 돌아가요 |
| 114 | `ancient_crystal_dragon` | 고대의 크리스탈 드래곤 | 시크릿(4성) | `p08` | `assets/dolls/ancient_crystal_dragon.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 다정한 보호자 | — | — | — | — | 테마 크레인 · 시크릿 등급 · 집게 팁: 수정 결정이 여기저기 튀어나와 집게가 결정만 물어요 |
| 115 | `guardian_phoenix` | 마법학교의 수호 피닉스 | 시크릿(4성) | `p08` | `assets/dolls/guardian_phoenix.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 다정한 보호자 | — | — | — | — | 테마 크레인 · 시크릿 등급 · 집게 팁: 날개와 꼬리가 아주 넓어 집게가 깃털 끝만 잡아요 |

### 4.7 물감 나라 대소동 (`paint_world`) — 13종

잠든 작업실에서 깨어난 물감 친구 13종 · 획득: 테마 크레인 · 1시간마다 테마 2대 로테이션

| # | 인형 ID | 이름 | 등급(성) | 성격 ID | 이미지 경로 | 렌더 | 성격 특징 | 재능 ID | 재능 이름 | 역할군 | 반전 재능 | 비고 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 116 | `paint_red_tube` | 빨강이 물감 | 노멀(1성) | `p02` | `assets/dolls/paint_red_tube.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 츤데레 | — | — | — | — | 테마 크레인 |
| 117 | `paint_crayon` | 삐뚤빼뚤 크레용 | 노멀(1성) | `p04` | `assets/dolls/paint_crayon.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 장난꾸러기 | — | — | — | — | 테마 크레인 |
| 118 | `paint_eraser` | 말랑 지우개 | 노멀(1성) | `p05` | `assets/dolls/paint_eraser.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 소심·예의바름 | — | — | — | — | 테마 크레인 |
| 119 | `paint_blob` | 데굴데굴 물감방울 | 노멀(1성) | `p10` | `assets/dolls/paint_blob.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 4차원 엉뚱이 | — | — | — | — | 테마 크레인 |
| 120 | `paint_brush` | 부스스 붓돌이 | 보통(2성) | `p03` | `assets/dolls/paint_brush.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 느긋한 잠꾸러기 | — | — | — | — | 테마 크레인 |
| 121 | `paint_scribble` | 낙서 괴물 | 보통(2성) | `p04` | `assets/dolls/paint_scribble.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 장난꾸러기 | — | — | — | — | 테마 크레인 |
| 122 | `paint_cat` | 물감 먹은 고양이 | 보통(2성) | `p10` | `assets/dolls/paint_cat.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 4차원 엉뚱이 | — | — | — | — | 테마 크레인 |
| 123 | `paint_turtle` | 팔레트 거북이 | 보통(2성) | `p08` | `assets/dolls/paint_turtle.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 다정한 보호자 | — | — | — | — | 테마 크레인 |
| 124 | `paint_origami` | 종이접기 새 | 레어(3성) | `p09` | `assets/dolls/paint_origami.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 도도한 왕족 | — | — | — | — | 테마 크레인 |
| 125 | `paint_ink_ghost` | 잉크 유령 | 레어(3성) | `p12` | `assets/dolls/paint_ink_ghost.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 과묵한 담백 | — | — | — | — | 테마 크레인 |
| 126 | `paint_dragon` | 무지개 물감 용 | 레어(3성) | `p10` | `assets/dolls/paint_dragon.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 4차원 엉뚱이 | — | — | — | — | 테마 크레인 |
| 127 | `paint_portrait` | 미완성 자화상 | 레어(3성) | `p11` | `assets/dolls/paint_portrait.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 모험가 | — | — | — | — | 테마 크레인 |
| 128 | `paint_creator` | 세상을 그리는 아이 | 시크릿(4성) | `p07` | `assets/dolls/paint_creator.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 감성·낭만 | — | — | — | — | 테마 크레인 · 시크릿 등급 |

### 4.8 보송보송 목욕탕 (`bubbly_bathhouse`) — 13종

따뜻한 목욕탕에서 보내는 보송보송하고 행복한 하루 · 획득: 테마 크레인 · 1시간마다 테마 2대 로테이션

| # | 인형 ID | 이름 | 등급(성) | 성격 ID | 이미지 경로 | 렌더 | 성격 특징 | 재능 ID | 재능 이름 | 역할군 | 반전 재능 | 비고 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 129 | `bath_duck` | 꽥꽥 고무 오리 | 노멀(1성) | `p06` | `assets/dolls/bath_duck.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 먹보 | — | — | — | — | 테마 크레인 |
| 130 | `bath_soap` | 우유 한 조각 | 노멀(1성) | `p01` | `assets/dolls/bath_soap.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 애교·다정 응원형 | — | — | — | — | 테마 크레인 |
| 131 | `bath_bubbles` | 몽글 비누거품 | 노멀(1성) | `p11` | `assets/dolls/bath_bubbles.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 모험가 | — | — | — | — | 테마 크레인 |
| 132 | `bath_scrub_towel` | 초록 때수건 | 노멀(1성) | `p11` | `assets/dolls/bath_scrub_towel.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 모험가 | — | — | — | — | 테마 크레인 |
| 133 | `bath_chick` | 샤워캡 병아리 | 보통(2성) | `p07` | `assets/dolls/bath_chick.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 감성·낭만 | — | — | — | — | 테마 크레인 |
| 134 | `bath_snail` | 돌돌 수건 달팽이 | 보통(2성) | `p05` | `assets/dolls/bath_snail.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 소심·예의바름 | — | — | — | — | 테마 크레인 |
| 135 | `bath_shampoo` | 복숭아 샴푸 | 보통(2성) | `p06` | `assets/dolls/bath_shampoo.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 먹보 | — | — | — | — | 테마 크레인 |
| 136 | `bath_loofah` | 무지개 목욕볼 | 보통(2성) | `p01` | `assets/dolls/bath_loofah.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 애교·다정 응원형 | — | — | — | — | 테마 크레인 |
| 137 | `bath_capybara` | 노곤노곤 카피바라 | 레어(3성) | `p01` | `assets/dolls/bath_capybara.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 애교·다정 응원형 | — | — | — | — | 테마 크레인 |
| 138 | `bath_little_princess` | 목욕탕 꼬마 공주 | 레어(3성) | `p05` | `assets/dolls/bath_little_princess.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 소심·예의바름 | — | — | — | — | 테마 크레인 |
| 139 | `bath_eggs` | 따끈따끈 찜질방 계란 | 레어(3성) | `p11` | `assets/dolls/bath_eggs.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 모험가 | — | — | — | — | 테마 크레인 |
| 140 | `bath_bathtub` | 꿈꾸는 버블 욕조 | 레어(3성) | `p12` | `assets/dolls/bath_bathtub.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 과묵한 담백 | — | — | — | — | 테마 크레인 |
| 141 | `bath_secret_prince` | 비밀의 온천 도련님 | 시크릿(4성) | `p07` | `assets/dolls/bath_secret_prince.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 감성·낭만 | — | — | — | — | 테마 크레인 · 시크릿 등급 |

### 4.9 푸른 바다 친구들 (`aquarium`) — 13종

푸쉬 뽑기 · 알까기 · 바다 친구 13종 · 획득: 푸쉬 뽑기(알까기) 전용 · 테마 로테이션

| # | 인형 ID | 이름 | 등급(성) | 성격 ID | 이미지 경로 | 렌더 | 성격 특징 | 재능 ID | 재능 이름 | 역할군 | 반전 재능 | 비고 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 142 | `aqua_octopus` | 말랑 문어 | 노멀(1성) | `p04` | `assets/dolls/aqua_octopus.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 장난꾸러기 | — | — | — | — | 푸쉬 뽑기(알까기) |
| 143 | `aqua_starfish` | 복숭아 불가사리 | 노멀(1성) | `p11` | `assets/dolls/aqua_starfish.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 모험가 | — | — | — | — | 푸쉬 뽑기(알까기) |
| 144 | `aqua_pufferfish` | 방울 복어 | 노멀(1성) | `p05` | `assets/dolls/aqua_pufferfish.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 소심·예의바름 | — | — | — | — | 푸쉬 뽑기(알까기) |
| 145 | `aqua_clownfish` | 꼬마 흰동가리 | 노멀(1성) | `p11` | `assets/dolls/aqua_clownfish.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 모험가 | — | — | — | — | 푸쉬 뽑기(알까기) |
| 146 | `aqua_turtle` | 꾸벅 바다거북 | 보통(2성) | `p03` | `assets/dolls/aqua_turtle.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 느긋한 잠꾸러기 | — | — | — | — | 푸쉬 뽑기(알까기) |
| 147 | `aqua_jellyfish` | 솜사탕 해파리 | 보통(2성) | `p12` | `assets/dolls/aqua_jellyfish.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 과묵한 담백 | — | — | — | — | 푸쉬 뽑기(알까기) |
| 148 | `aqua_otter` | 조개 품은 수달 | 보통(2성) | `p02` | `assets/dolls/aqua_otter.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 츤데레 | — | — | — | — | 푸쉬 뽑기(알까기) |
| 149 | `aqua_whale_shark` | 아기 고래상어 | 보통(2성) | `p11` | `assets/dolls/aqua_whale_shark.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 모험가 | — | — | — | — | 푸쉬 뽑기(알까기) |
| 150 | `aqua_seahorse` | 리본 해마 | 레어(3성) | `p05` | `assets/dolls/aqua_seahorse.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 소심·예의바름 | — | — | — | — | 푸쉬 뽑기(알까기) |
| 151 | `aqua_pearl` | 진주 조개 요정 | 레어(3성) | `p07` | `assets/dolls/aqua_pearl.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 감성·낭만 | — | — | — | — | 푸쉬 뽑기(알까기) |
| 152 | `aqua_manta_ray` | 구름 만타가오리 | 레어(3성) | `p11` | `assets/dolls/aqua_manta_ray.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 모험가 | — | — | — | — | 푸쉬 뽑기(알까기) |
| 153 | `aqua_shark` | 장난꾸러기 아기 상어 | 레어(3성) | `p02` | `assets/dolls/aqua_shark.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 츤데레 | — | — | — | — | 푸쉬 뽑기(알까기) |
| 154 | `aqua_beluga_prince` | 바다의 작은 왕자 | 시크릿(4성) | `p02` | `assets/dolls/aqua_beluga_prince.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 츤데레 | — | — | — | — | 푸쉬 뽑기(알까기) · 시크릿 등급 |

### 4.10 산타의 선물 공방 (`s1`) — 12종

눈이 소복하게 쌓인 마을의 작은 선물 공방 · 12종 · 획득: 시즌 한정 2026-12-01~2026-12-31

| # | 인형 ID | 이름 | 등급(성) | 성격 ID | 이미지 경로 | 렌더 | 성격 특징 | 재능 ID | 재능 이름 | 역할군 | 반전 재능 | 비고 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 155 | `xmas_santa_bear` | 산타 곰돌이 | 노멀(1성) | `p08` | `assets/dolls/xmas_santa_bear.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 다정한 보호자 | — | — | — | — | 시즌 한정 12.01~12.31 · 시즌 종료 후에도 도감·보관 유지 · 집게 팁: 모자 끝의 흰 방울이 무거워 고개가 자꾸 한쪽으로 기울어요 |
| 156 | `xmas_rudolph` | 꼬마 루돌프 | 노멀(1성) | `p11` | `assets/dolls/xmas_rudolph.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 모험가 | — | — | — | — | 시즌 한정 12.01~12.31 · 시즌 종료 후에도 도감·보관 유지 · 집게 팁: 뿔이 위로 길게 뻗어 있어 집게가 뿔만 집어요 |
| 157 | `xmas_snow_bunny` | 눈송이 토끼 | 노멀(1성) | `p05` | `assets/dolls/xmas_snow_bunny.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 소심·예의바름 | — | — | — | — | 시즌 한정 12.01~12.31 · 시즌 종료 후에도 도감·보관 유지 · 집게 팁: 복슬복슬한 귀마개에 집게가 털만 잡혀요 |
| 158 | `xmas_penguin` | 목도리 펭귄 | 노멀(1성) | `p04` | `assets/dolls/xmas_penguin.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 장난꾸러기 | — | — | — | — | 시즌 한정 12.01~12.31 · 시즌 종료 후에도 도감·보관 유지 · 집게 팁: 목도리 끝자락이 길게 늘어져 집게가 자꾸 흘려요 |
| 159 | `xmas_gingerbread` | 진저브레드 쿠키 | 보통(2성) | `p06` | `assets/dolls/xmas_gingerbread.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 먹보 | — | — | — | — | 시즌 한정 12.01~12.31 · 시즌 종료 후에도 도감·보관 유지 · 집게 팁: 납작한 쿠키라 집게 끝이 자꾸 미끄러져요 |
| 160 | `xmas_tree_cat` | 크리스마스 트리냥 | 보통(2성) | `p09` | `assets/dolls/xmas_tree_cat.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 도도한 왕족 | — | — | — | — | 시즌 한정 12.01~12.31 · 시즌 종료 후에도 도감·보관 유지 · species: cat · 집게 팁: 별 장식이 꼭대기에 얹혀 머리가 자꾸 쏠려요 |
| 161 | `xmas_gift_hamster` | 선물상자 햄스터 | 보통(2성) | `p10` | `assets/dolls/xmas_gift_hamster.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 4차원 엉뚱이 | — | — | — | — | 시즌 한정 12.01~12.31 · 시즌 종료 후에도 도감·보관 유지 · species: hamster · 집게 팁: 상자가 넓고 각져서 집게가 모서리만 물어요 |
| 162 | `xmas_cocoa_otter` | 핫초코 수달 | 보통(2성) | `p06` | `assets/dolls/xmas_cocoa_otter.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 먹보 | — | — | — | — | 시즌 한정 12.01~12.31 · 시즌 종료 후에도 도감·보관 유지 · 집게 팁: 컵 손잡이가 옆으로 튀어나와 집게가 자꾸 걸려요 |
| 163 | `xmas_nutcracker` | 호두까기 병정 | 레어(3성) | `p02` | `assets/dolls/xmas_nutcracker.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 츤데레 | — | — | — | — | 시즌 한정 12.01~12.31 · 시즌 종료 후에도 도감·보관 유지 · 집게 팁: 모자와 제복이 단단해 집게가 옷자락만 잡아요 |
| 164 | `xmas_ballerina` | 눈꽃 발레리나 | 레어(3성) | `p09` | `assets/dolls/xmas_ballerina.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 도도한 왕족 | — | — | — | — | 시즌 한정 12.01~12.31 · 시즌 종료 후에도 도감·보관 유지 · 집게 팁: 튀튀 스커트가 부풀어 무게가 아래로 퍼져요 |
| 165 | `xmas_fairy` | 크리스마스 요정 | 레어(3성) | `p01` | `assets/dolls/xmas_fairy.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 애교·다정 응원형 | — | — | — | — | 시즌 한정 12.01~12.31 · 시즌 종료 후에도 도감·보관 유지 · 집게 팁: 날개가 얇고 넓어 집게가 날개 끝만 물고 놓쳐요 |
| 166 | `xmas_angel` | 성야의 천사 | 시크릿(4성) | `p07` | `assets/dolls/xmas_angel.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 감성·낭만 | — | — | — | — | 시즌 한정 12.01~12.31 · 시즌 종료 후에도 도감·보관 유지 · 시크릿 등급 · 집게 팁: 후광이 머리 위에 떠 있어 집게가 후광만 집어요 |

### 4.11 소원의 분수 (`wish_fountain`) — 6종

매일 소원을 빌어 쌓은 누적 소원 수로만 만나는 6종 · 획득: 누적 소원 마일스톤 보상 (하루 1회 무료 소원)

| # | 인형 ID | 이름 | 등급(성) | 성격 ID | 이미지 경로 | 렌더 | 성격 특징 | 재능 ID | 재능 이름 | 역할군 | 반전 재능 | 비고 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 167 | `wish_star_bunny` | 소원별 토끼 | 보통(2성) | `p12` | `assets/dolls/wish_star_bunny.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 과묵한 담백 | — | — | — | — | 소원의 분수 누적 소원 7회 보상 |
| 168 | `wish_lucky_cat` | 행운의 고양이 | 레어(3성) | `p12` | `assets/dolls/wish_lucky_cat.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 과묵한 담백 | — | — | — | — | 소원의 분수 누적 소원 30회 보상 |
| 169 | `wish_moon_goldfish` | 달빛 금붕어 | 레어(3성) | `p07` | `assets/dolls/wish_moon_goldfish.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 감성·낭만 | — | — | — | — | 소원의 분수 누적 소원 75회 보상 |
| 170 | `wish_rainbow_fairy` | 무지개 물방울 요정 | 레어(4성) | `p01` | `assets/dolls/wish_rainbow_fairy.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 애교·다정 응원형 | — | — | — | — | 소원의 분수 누적 소원 150회 보상 |
| 171 | `wish_guardian_angel` | 소원의 수호천사 | 레어(4성) | `p11` | `assets/dolls/wish_guardian_angel.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 모험가 | — | — | — | — | 소원의 분수 누적 소원 250회 보상 |
| 172 | `wish_star_queen` | 별의 여왕 | 시크릿(5성) | `p09` | `assets/dolls/wish_star_queen.png` | PNG (캔버스 폴백 없음 → 공용 ART.mochi_bear) | 도도한 왕족 | — | — | — | — | 소원의 분수 누적 소원 300회 보상 · 시크릿 등급 |

## 5. 성격 12종 분류표

각 성격의 대표 대사 3개는 `js/partner-dialogues.js`의 `LINES` 원문 그대로입니다(성격당 20개 중 3개).

| 성격 ID | 특징 한 줄 | 인형 수 | 노멀 | 보통 | 레어 | 시크릿 |
| --- | --- | --- | --- | --- | --- | --- |
| `p01` | 애교·다정 응원형 | 17 | 4 | 3 | 8 | 2 |
| `p02` | 츤데레 | 13 | 1 | 7 | 4 | 1 |
| `p03` | 느긋한 잠꾸러기 | 13 | 2 | 7 | 4 | 0 |
| `p04` | 장난꾸러기 | 14 | 4 | 7 | 2 | 1 |
| `p05` | 소심·예의바름 | 15 | 3 | 6 | 6 | 0 |
| `p06` | 먹보 | 16 | 4 | 8 | 4 | 0 |
| `p07` | 감성·낭만 | 15 | 0 | 3 | 6 | 6 |
| `p08` | 다정한 보호자 | 13 | 1 | 5 | 3 | 4 |
| `p09` | 도도한 왕족 | 13 | 0 | 3 | 7 | 3 |
| `p10` | 4차원 엉뚱이 | 13 | 3 | 4 | 5 | 1 |
| `p11` | 모험가 | 16 | 6 | 2 | 8 | 0 |
| `p12` | 과묵한 담백 | 14 | 2 | 6 | 6 | 0 |
| **합계** | | **172** | **30** | **61** | **63** | **18** |

### `p01` · 애교·다정 응원형 — 17종

- **특징**: 먼저 다가와 안아 달라 조르고, 함께 있는 것만으로 행복을 나누는 타입. 느낌표가 많은 밝은 반말로 끝없이 애정을 표현한다.
- **말투**: "단짝아!", "헤헤", "좋아해! 그냥 말하고 싶었어." — 들뜬 반말과 애교 섞인 감탄
- **대표 대사** (원문)
  - "단짝아! 오늘도 만나서 반가워!"
  - "나 꼬옥 안아 주면 안 돼?"
  - "오늘의 행복은 바로 너야!"
- **인형 수**: 17종 · 등급 분포: 노멀 4 · 보통 3 · 레어 8 · 시크릿 2
- **기계 분포**: a1 6 · a2 2 · a3 1 · t1 3 · bubbly_bathhouse 3 · s1 1 · wish_fountain 1

### `p02` · 츤데레 — 13종

- **특징**: 관심을 부정하며 퉁명스럽게 굴다가 마지막 한마디에서 속마음을 흘리는 타입. "딱히", "흥"으로 시작해 다정함으로 끝난다.
- **말투**: "딱히 기다린 건 아니거든.", "…좋아한다고. 두 번은 안 말해!" — 짧게 끊는 반말, 끝에 한 번 다정
- **대표 대사** (원문)
  - "딱히 기다린 건 아니거든."
  - "피곤하면 좀 쉬어. 바보야."
  - "…좋아한다고. 두 번은 안 말해!"
- **인형 수**: 13종 · 등급 분포: 노멀 1 · 보통 7 · 레어 4 · 시크릿 1
- **기계 분포**: a1 1 · a2 3 · a3 1 · t1 1 · t3 2 · paint_world 1 · aquarium 3 · s1 1

### `p03` · 느긋한 잠꾸러기 — 13종

- **특징**: 낮잠·이불·꿈 이야기로 가득한 타입. 아무것도 안 하고 쉬자는 제안을 가장 좋아하고 말끝이 흐려진다.
- **말투**: "으응…", "하아암…" — 늘어지고 잦아드는 느린 반말
- **대표 대사** (원문)
  - "으응… 친구야, 5분만 더…"
  - "우리 아무것도 안 하고 쉬자."
  - "잘 자… 아니, 좋은 하루 보내…"
- **인형 수**: 13종 · 등급 분포: 노멀 2 · 보통 7 · 레어 4 · 시크릿 0
- **기계 분포**: a1 4 · t1 1 · t2 6 · paint_world 1 · aquarium 1

### `p04` · 장난꾸러기 — 14종

- **특징**: 까꿍·숨바꼭질·농담으로 하루를 채우는 타입. 작전명을 붙이고 상대를 웃기려는 장난이 먼저 나온다.
- **말투**: "까꿍!", "나 잡아 봐라~!", "히히!" — 감탄과 웃음이 섞인 들뜬 반말
- **대표 대사** (원문)
  - "짝꿍! 깜짝 놀랐지?"
  - "나 잡아 봐라~!"
  - "다음 장난은 비밀이야. 히히!"
- **인형 수**: 14종 · 등급 분포: 노멀 4 · 보통 7 · 레어 2 · 시크릿 1
- **기계 분포**: a1 4 · a2 4 · a3 1 · t3 1 · paint_world 2 · aquarium 1 · s1 1

### `p05` · 소심·예의바름 — 15종

- **특징**: 조심스럽게 말을 걸고 칭찬 한마디에 얼굴이 붉어지는 타입. 먼저 인사해 보는 작은 용기를 매일 쌓아 간다.
- **말투**: "저… 괜찮을까요?", "친구님" — 낮고 조심스러운 존댓말
- **대표 대사** (원문)
  - "아… 안녕하세요, 친구님."
  - "이렇게 가까이 있어도 괜찮을까요?"
  - "저를 골라 주셔서 감사해요."
- **인형 수**: 15종 · 등급 분포: 노멀 3 · 보통 6 · 레어 6 · 시크릿 0
- **기계 분포**: a1 4 · a2 2 · a3 2 · t1 1 · paint_world 1 · bubbly_bathhouse 2 · aquarium 2 · s1 1

### `p06` · 먹보 — 16종

- **특징**: 간식 생각이 머리에서 떠나지 않는 타입. 붕어빵은 머리부터, 초콜릿 분수, 꿈속 뷔페까지 먹는 상상이 끝이 없다.
- **말투**: "오늘 뭐 먹었어?", "배는 안 고픈데 입이 심심해!" — 신난 반말과 냠냠 리듬
- **대표 대사** (원문)
  - "간식 친구야! 오늘 뭐 먹었어?"
  - "붕어빵은 머리부터 먹는 거야!"
  - "우리 꿈속에서 뷔페에 가자!"
- **인형 수**: 16종 · 등급 분포: 노멀 4 · 보통 8 · 레어 4 · 시크릿 0
- **기계 분포**: a1 1 · a2 8 · t1 2 · t3 1 · bubbly_bathhouse 2 · s1 2

### `p07` · 감성·낭만 — 15종

- **특징**: 별·달빛·계절·바람을 시처럼 옮기는 타입. 상대를 "나의 별"이라 부르고 평범한 하루에서도 이야기를 찾아낸다.
- **말투**: "나의 별", "우리만의 작은 우주" — 나직하고 시적인 반말
- **대표 대사** (원문)
  - "나의 별, 오늘 하루는 어땠어?"
  - "바람이 계절의 편지를 가져왔어."
  - "네 꿈에 작은 별 하나를 보내 줄게."
- **인형 수**: 15종 · 등급 분포: 노멀 0 · 보통 3 · 레어 6 · 시크릿 6
- **기계 분포**: a1 1 · a2 1 · a3 3 · t2 4 · paint_world 1 · bubbly_bathhouse 2 · aquarium 1 · s1 1 · wish_fountain 1

### `p08` · 다정한 보호자 — 13종

- **특징**: 먼저 안부를 묻고 쉬어 가라고 챙겨 주는 어른 같은 타입. 서두르지 않아도 된다고, 잘 살아냈다고 말해 준다.
- **말투**: "수고했어", "서두르지 않아도 괜찮아" — 포근하게 토닥이는 반말
- **대표 대사** (원문)
  - "작은 친구야, 오늘도 수고했어."
  - "힘들면 내 옆에서 쉬어 가."
  - "네 속도대로 천천히 걸어가자."
- **인형 수**: 13종 · 등급 분포: 노멀 1 · 보통 5 · 레어 3 · 시크릿 4
- **기계 분포**: a1 4 · a2 2 · a3 1 · t2 1 · t3 3 · paint_world 1 · s1 1

### `p09` · 도도한 왕족 — 13종

- **특징**: 상대를 "집사"라 부르며 우아함과 칭찬을 당당히 요구하는 타입. 거만해 보이지만 곁을 내주는 애정이 묻어난다.
- **말투**: "집사", "허락하겠어", "~하군" — 하오체 섞인 도도한 말투
- **대표 대사** (원문)
  - "집사, 오늘도 내가 예쁘지?"
  - "쓰다듬는 것을 허락하겠어."
  - "후후, 우리 제법 잘 어울리는 한 쌍이야."
- **인형 수**: 13종 · 등급 분포: 노멀 0 · 보통 3 · 레어 7 · 시크릿 3
- **기계 분포**: a1 4 · a2 2 · a3 1 · t1 1 · t3 1 · paint_world 1 · s1 2 · wish_fountain 1

### `p10` · 4차원 엉뚱이 — 13종

- **특징**: 감자·우주·양말 한 짝 같은 엉뚱한 질문을 던지는 타입. 지구인을 관찰하는 연구자 콘셉트로 혼잣말이 많다.
- **말투**: "지구인!", "삐빅!", "~군" — 발랄한 혼잣말체 반말
- **대표 대사** (원문)
  - "지구인! 오늘의 지구 생활은 어땠나?"
  - "감자도 꿈을 꿀까?"
  - "삐빅! 귀여운 지구인 발견!"
- **인형 수**: 13종 · 등급 분포: 노멀 3 · 보통 4 · 레어 5 · 시크릿 1
- **기계 분포**: a1 1 · a2 3 · a3 2 · t2 1 · t3 2 · paint_world 3 · s1 1

### `p11` · 모험가 — 16종

- **특징**: 탐험·보물·지도에 없는 길을 이야기하는 타입. 상대를 "동료"라 부르고 오늘의 목적지를 늘 찾는다.
- **말투**: "동료여!", "떠나자!" — 힘찬 반말과 모험 선언
- **대표 대사** (원문)
  - "동료여! 새로운 모험을 떠나자!"
  - "오늘의 목적지는 어디지?"
  - "작은 발견도 위대한 모험의 시작이야."
- **인형 수**: 16종 · 등급 분포: 노멀 6 · 보통 2 · 레어 8 · 시크릿 0
- **기계 분포**: a1 2 · t1 1 · t3 3 · paint_world 1 · bubbly_bathhouse 3 · aquarium 4 · s1 1 · wish_fountain 1

### `p12` · 과묵한 담백 — 14종

- **특징**: 두세 마디면 충분하다고 여기는 타입. 묻고 곁에 앉아 주는 것만으로 다정함을 전한다.
- **말투**: "왔어?", "여기 앉아.", "응." — 짧고 나직한 반말
- **대표 대사** (원문)
  - "왔어?"
  - "여기 앉아."
  - "조금 더 있어도 돼."
- **인형 수**: 14종 · 등급 분포: 노멀 2 · 보통 6 · 레어 6 · 시크릿 0
- **기계 분포**: a1 2 · a2 4 · t1 2 · t2 1 · paint_world 1 · bubbly_bathhouse 1 · aquarium 1 · wish_fountain 2

## 6. 전체 통계

### 6.1 기계별 인형 수

| 기계 | 인형 수 |
| --- | --- |
| `a1` 동물 친구관 | 34 |
| `a2` 먹거리·마을관 | 31 |
| `a3` 자연·판타지관 | 12 |
| `t1` 디저트 왕국 | 12 |
| `t2` 꿈나라 친구들 | 13 |
| `t3` 마법학교 | 13 |
| `paint_world` 물감 나라 대소동 | 13 |
| `bubbly_bathhouse` 보송보송 목욕탕 | 13 |
| `aquarium` 푸른 바다 친구들 | 13 |
| `s1` 산타의 선물 공방 | 12 |
| `wish_fountain` 소원의 분수 | 6 |
| **합계** | **172** |

### 6.2 등급별 인형 수

| 등급 | 인형 수 |
| --- | --- |
| 노멀 (`easy`) | 30 |
| 보통 (`mid`) | 61 |
| 레어 (`hard`) | 63 |
| 시크릿 (`secret`) | 18 |
| **합계** | **172** |

### 6.3 성격별 인형 수

| 성격 ID | 특징 한 줄 | 인형 수 |
| --- | --- | --- |
| `p01` | 애교·다정 응원형 | 17 |
| `p02` | 츤데레 | 13 |
| `p03` | 느긋한 잠꾸러기 | 13 |
| `p04` | 장난꾸러기 | 14 |
| `p05` | 소심·예의바름 | 15 |
| `p06` | 먹보 | 16 |
| `p07` | 감성·낭만 | 15 |
| `p08` | 다정한 보호자 | 13 |
| `p09` | 도도한 왕족 | 13 |
| `p10` | 4차원 엉뚱이 | 13 |
| `p11` | 모험가 | 16 |
| `p12` | 과묵한 담백 | 14 |
| **합계** | | **172** |

### 6.4 기계 × 성격 교차 분포

| 성격 | `a1` | `a2` | `a3` | `t1` | `t2` | `t3` | `paint_world` | `bubbly_bathhouse` | `aquarium` | `s1` | 특수 | 합계 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `p01` | 6 | 2 | 1 | 3 | 0 | 0 | 0 | 3 | 0 | 1 | 1 | 17 |
| `p02` | 1 | 3 | 1 | 1 | 0 | 2 | 1 | 0 | 3 | 1 | 0 | 13 |
| `p03` | 4 | 0 | 0 | 1 | 6 | 0 | 1 | 0 | 1 | 0 | 0 | 13 |
| `p04` | 4 | 4 | 1 | 0 | 0 | 1 | 2 | 0 | 1 | 1 | 0 | 14 |
| `p05` | 4 | 2 | 2 | 1 | 0 | 0 | 1 | 2 | 2 | 1 | 0 | 15 |
| `p06` | 1 | 8 | 0 | 2 | 0 | 1 | 0 | 2 | 0 | 2 | 0 | 16 |
| `p07` | 1 | 1 | 3 | 0 | 4 | 0 | 1 | 2 | 1 | 1 | 1 | 15 |
| `p08` | 4 | 2 | 1 | 0 | 1 | 3 | 1 | 0 | 0 | 1 | 0 | 13 |
| `p09` | 4 | 2 | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 2 | 1 | 13 |
| `p10` | 1 | 3 | 2 | 0 | 1 | 2 | 3 | 0 | 0 | 1 | 0 | 13 |
| `p11` | 2 | 0 | 0 | 1 | 0 | 3 | 1 | 3 | 4 | 1 | 1 | 16 |
| `p12` | 2 | 4 | 0 | 2 | 1 | 0 | 1 | 1 | 1 | 0 | 2 | 14 |
| **합계** | **34** | **31** | **12** | **12** | **13** | **13** | **13** | **13** | **13** | **12** | **6** | **172** |

### 6.5 성격 × 등급 교차 분포

| 성격 | 노멀 | 보통 | 레어 | 시크릿 | 합계 |
| --- | --- | --- | --- | --- | --- |
| `p01` | 4 | 3 | 8 | 2 | 17 |
| `p02` | 1 | 7 | 4 | 1 | 13 |
| `p03` | 2 | 7 | 4 | 0 | 13 |
| `p04` | 4 | 7 | 2 | 1 | 14 |
| `p05` | 3 | 6 | 6 | 0 | 15 |
| `p06` | 4 | 8 | 4 | 0 | 16 |
| `p07` | 0 | 3 | 6 | 6 | 15 |
| `p08` | 1 | 5 | 3 | 4 | 13 |
| `p09` | 0 | 3 | 7 | 3 | 13 |
| `p10` | 3 | 4 | 5 | 1 | 13 |
| `p11` | 6 | 2 | 8 | 0 | 16 |
| `p12` | 2 | 6 | 6 | 0 | 14 |
| **합계** | **30** | **61** | **63** | **18** | **172** |

## 7. 검증

파이썬 검증 스크립트로 `docs/doll-master.md`와 `docs/doll-master.json`을 서로 대조하고 모든 합계를 다시 더해 아래를 확인했습니다.

| 검증 항목 | 결과 |
| --- | --- |
| 인형 총 수 = 172 | 통과 |
| 성격 총 수 = 12 (`p01`~`p12` 모두 존재) | 통과 |
| MD 인형 행 수 = JSON 인형 수 = 172 | 통과 |
| 기계별 합계 = 172 | 통과 |
| 등급별 합계 = 172 | 통과 |
| 성격별 합계 = 172 | 통과 |
| 기계×성격 교차 합계 = 172 | 통과 |
| 성격×등급 교차 합계 = 172 | 통과 |
| MD·JSON의 인형 ID·이름·등급·성격 ID·기계·이미지 경로 일치 | 통과 |
| 성격 고정 배정(OF) 159종 + `fallbackKey` 13종 = 172 | 통과 |


