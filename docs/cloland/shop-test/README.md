# 기념품점 시험판

실제 코인·재료·계정·서버와 연결되지 않은 시험 화면이다. 저장 키는 `clawtown_cloland_shop_test` 하나만 쓴다.

- **들어가기** — 마을의 성을 이어서 5번 누르고 암호를 넣는다. 4번까지는 원래 연기가 나온다. 공개 페이지라 진짜 잠금은 아니다. 끄려면 `js/cloland-gate.js` 의 `ON` 을 `false` 로 바꾼다.
- **숫자 조정** — 가격·재료·제작 시간·손님·강화 비용·급여는 모두 `js/cloland-shop-config.js` 에 있다. 이익(판매가 − 제작비)은 재료를 그냥 판 값과 상점 정가 사이에 오도록 자동으로 맞춘다.
- **시험 메뉴(☰)** — 재료 받기, 빠르기, 낮·밤, 같은 손님 다시 부르기, 처음부터·만렙 시작.
- **검사** — `node scripts/test-cloland-shop-core.cjs` (`REPORT=1` 이면 수요·가격 표), `node scripts/test-cloland-shop.cjs` (브라우저).
- **그림** — 배경은 기존 낮 시안을 고친 것이고 가구는 `js/cloland-shop-art.js` 의 임시 그림이다. 밤은 색만 어둡게 했다.
