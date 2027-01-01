# 성 게시판과 양복점 사격 연출 검토안

시은 요청과 사무실 #1073·1084 기준. 독립 HTML 시안만 제공한다. 실제 게임 데이터와 통신하지 않는다.

- 게시판은 나무틀에 붙인 공지 다섯 장. 한 명의 관리자가 부족분을 보고 보충한다. 각 공지에 보유량/필요량을 보이고 보충한 자리는 완료 표시로 남긴다. #159 증서는 잔액 옆에만 사용한다. 수량과 재료는 화면 예시이며 비용과 지급량은 미정이다.
- 사격은 #160 노점 위 #127 인형 세 개를 놓고 구두에 32px 조준점을 맞춘다. 밝은 윤곽을 켜고 끄며 비교한다. 한 번 누르면 반동과 코르크 이동, 짧은 연기가 이어진다. 판정과 보상은 제외한다.
- 320·390 폭과 동작 줄이기, 재입력, 부족 상태, 이미지 경로를 확인한다. 게임 연결과 실기 검수는 별도다.

## 독립 실행

이 폴더의 preview.html은 저장소 루트 기준 assets 경로를 사용한다. 검토용 폴더에서만 다음 명령으로 의존 원화를 준비한다. 각 PR의 원화는 원래 브랜치에서 관리한다.

```sh
mkdir -p review/assets/{dolls,cloland/supply,shoot/tailor} review/docs/board-aim
cp docs/board-aim/preview.html review/docs/board-aim/
git fetch origin refs/pull/127/head && git archive FETCH_HEAD assets/dolls/lt_little_tailor.png assets/dolls/lt_shoes.png assets/dolls/lt_starcloak_swan.png | tar -x -C review
git fetch origin refs/pull/157/head && git archive FETCH_HEAD assets/cloland/supply/amethyst_shard.webp assets/cloland/supply/ancient_gold.webp assets/cloland/supply/firefly_crystal.webp assets/cloland/supply/magma_obsidian.webp assets/cloland/supply/moss_copper.webp | tar -x -C review
git fetch origin refs/pull/159/head && git archive FETCH_HEAD assets/cloland/supply/ledger_leaf.webp | tar -x -C review
git fetch origin refs/pull/160/head && git archive FETCH_HEAD assets/shoot/tailor/aim.webp assets/shoot/tailor/booth.webp assets/shoot/tailor/cork.webp assets/shoot/tailor/popper.webp assets/shoot/tailor/puff.webp assets/shoot/tailor/shelf.webp | tar -x -C review
```

Bash에서 준비한 뒤 review/docs/board-aim/preview.html을 연다. 일반 모드 반동 260ms, 탄 이동 170ms, 연기 260ms. 동작 줄이기는 연기만 표시한다. 보충 시 +1은 화면 반응용 임시값이다. 지피 Node 모의에서 부족·중복·초기화와 연속 발사 차단, 모션 분기 확인. 320·390 실제 브라우저와 Android 기기에서 줄바꿈, 구두 위 윤곽, 인형 접지 및 터치 확인 대기.