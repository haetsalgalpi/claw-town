# 리나의 이사 안내

신규 가입 요청의 p_state.game.residentTour에서 시작한다. 기존 계정은 기존 townGuide 완료 표식을 따르고, 안내서 다시 보기는 무료 뽑기를 시작하지 않는다. 진행 중에도 profile과 myroom, 우물의 기존 저장 경로를 사용한다.

## 더빙과 포즈

js/resident-tour.js의 scenes에서 장면별로 첫 항목은 다음 행동, 이후 항목은 포즈와 대사다. 대사 ID는 rina.장면명.번호(1부터)다. 녹음 후에는 기존 번호를 유지한다. 대사 표시 시 document의 claw:dialogue 이벤트로 id, pose, text가 전달된다. 음성은 선택 사항이며 첫 대화 전에 다음처럼 등록한다.

```js
window.RinaVoices = {
  'rina.arrival.1': 'assets/voice/ko/rina-arrival-01.ogg',
  'rina.bye.6': 'assets/voice/ko/rina-bye-06.ogg'
};
```

무음 설정이면 재생하지 않는다. 다음 대사와 건너뛰기에서 재생을 중지한다. 첫 자동 재생은 브라우저 정책에 따라 생략될 수 있다.

## 다시 보기

게임 메뉴 → 안내서(#townGuide) 안쪽 아래의 `리나 마을 안내 다시 보기` 버튼이 `ResidentTour.replay()` 를 부른다(js/town-guide.js). 장면 대사 43줄을 처음부터 차례로 대화창으로 보여 주며, 음성 연결표(rina.arrival.1 등)를 실제 안내와 똑같이 사용한다. `residentTour` 진행 상태·보상·저장은 바꾸지 않고, 장면 사이의 이동·행동 안내 없이 대화만 보여 준다. 안내가 진행 중이거나 다른 NPC 대화 중이면 열지 않는다. 대사를 한 줄로 합친 장면(첫 인사·첫 뽑기 성공)은 저장된 line 이 장면 끝을 넘어도 마지막 줄을 보여 준다.

다시 보기는 장면마다 어울리는 화면으로 옮겨 준다(js/resident-tour.js `REPLAY_SCREENS`). 시작할 때 내 정보·우편·랭킹처럼 화면을 덮고 있던 창을 닫고, `arrival`→`map`, `lobby`·`miss1`·`miss2`·`prize`→`lobby`, `house`→`myroom`, `friends`→`dex`, `diner`·`payday`→`diner`, `shop`·`citizen`→`myroom-interior`(상점), `decor`·`furnished`→`myroom`, `well`→`events`, `bye`→`map` 로 바꾼다. 마지막 장면(`bye`)이 아니면 마지막 줄 버튼이 `다음 ▶`, 마지막 장면만 `마치기 ♥` 다.

assets/rina/guide.webp는 투명 3×3 시트다. 왼쪽 위부터 가로 순서로 0~8을 사용한다. poses에서 상황별 칸을 교체할 수 있다. 기대와 성공은 현재 두 주먹을 든 응원 포즈를 함께 사용한다.

## 배포 전 Supabase 확인

이 저장소에는 서버 함수와 메일 템플릿 정의가 없다. 다음 변경은 서버에서 별도로 필요하다.

- signup_player 및 가입 축하 메일 발송 경로에서 citizen_certificate만 지급 목록에서 제외한다. 기존 침대, 재화, 추천 보상은 유지한다.
- get_my_mailbox와 claim_mail_reward의 단건 및 일괄 수령에서 미수령 시민증을 제외한다. 단독 지급 우편은 보상 대기 수와 뱃지에서도 제외한다. 이미 수령한 이력과 myroom.owned 및 layout은 보존한다.
- save_player가 game.residentTour, onboarding_completed, myroom.owned.citizen_certificate를 보존하는지 확인한다. 기존 소유 여부를 서버에서도 유지하고 계정별 중복 지급을 막는다. 브라우저 저장만으로 여러 기기의 동시 요청까지 원자적으로 제한할 수 없다.

## 재현

playwright-core가 모듈 경로에 설치된 환경에서 CHROME_BIN을 Chromium 실행 파일 경로로 지정한다. 테스트는 외부 요청을 차단하고 로컬 파일과 모의 RPC를 사용한다. 게임 시간을 단축하며 PC 시나리오는 집게 접촉이 없는 경우를 주입한다.

```sh
node scripts/test-resident-tour.cjs 390
node scripts/test-resident-tour.cjs 1280
node scripts/test-resident-tour.cjs recovery
```
