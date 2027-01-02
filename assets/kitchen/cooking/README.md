# 텃밭 요리 미니게임 원화 기획

사무실 #1148 · Draft #173 후속 · 지피 제작, 피니 연결 검토

팬 위에서 굽는 음식 6개와 샌드위치·케이크에 겹쳐 쓰는 재료 6개를 투명 수채화 WebP로 분리한다. 팬케이크 두 상태는 같은 중심과 폭으로 교체한다. 식빵, 햄, 치즈, 양상추는 테두리와 색으로 구별하고 생크림과 딸기는 작은 크기에서도 윤곽이 남도록 한다. 접시·팬·배경·문자·그림자 없이 위에서 조금 기울여 본다. 원본과 축소 합성에서 잘림, 배경, 겹침과 내부 손실을 확인한다.

기존 이미지와 게임 코드, 비용, 데이터, 서버는 그대로 둔다.

## 연결 제안

모두 256×256 투명 WebP이며 중앙을 기준으로 배치한다. 경로는 이 폴더 기준이다. #173의 js/kitchen-data.js에서 재료 ID를 여러 요리가 공유하므로 요리 ID와 단계까지 함께 확인한다.

| 요리 | 단계 | 표시할 파일 |
|---|---|---|
| pancake | flip | flip/pancake-raw.webp → flip/pancake-golden.webp |
| cutlet | flip | flip/cutlet.webp |
| toast | flip | flip/toast.webp |
| omelette | flip | flip/omelette.webp |
| hamburg | flip | flip/hamburg.webp |
| sandwich | topping | flour → topping/bread.webp, meat → topping/ham.webp, cheese → topping/cheese.webp, lettuce → topping/lettuce.webp |
| shortcake | topping | milk → topping/cream.webp, strawberry → topping/strawberry.webp |

shortcake의 flour와 그 밖의 미지정 단계에는 기존 표시를 유지한다. 팬케이크만 앞뒤 두 상태를 제공한다.

## 지피 검수

원본 시트와 80px 어두운 배경 축소본에서 접시, 잘림, 흰 외곽선이 보이지 않았다. 알파 128 이상에서 각 그림의 본체는 한 덩어리이고 내부 구멍이 없다. 가장자리 투명 여백은 최소 16px이다. 팬케이크 두 상태의 유효 영역은 224×216으로 동일하다.

밝은 배경에서 샌드위치 네 장을 폭 68px로 맞추고 위로 10~11px씩 옮겨 쌓으면 아래쪽에 각 층이 남는다. 크림 64px 위에 딸기 36px를 살짝 겹쳐 확인했다. 정적 예시라 실제 팬 회전, 터치 위치, 토핑 순서와 작은 화면에서의 가림은 연결 후 피니 확인이 필요하다.
