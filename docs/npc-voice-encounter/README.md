# NPC 음성 · 우연한 만남 (npc-voice-encounter)

NPC 3인(리나 · 파코 · 에단)의 음성을 한 채널로 재생하고, 한국 날짜 기준 하루 1~2회
NPC가 먼저 말을 거는 "우연한 만남"을 담당한다.

| 파일 | 역할 |
| --- | --- |
| `js/voice.js` | 공용 단일 음성 재생기 `window.ClawVoice` |
| `js/voice-data.js` | 장면 대사 큐 → 음성 ID 연결표 `window.ClawVoiceCues` |
| `js/encounter.js` | 우연한 만남 21종 · 하루 상한 · 중복 방지 `window.ClawEncounter` |
| `css/encounter.css` | 인카운터 패널 색 · 배지 · 감자꽃 글꼴 |
| `assets/voices/manifest.js` | 실제로 있는 음성 파일 목록(빌드가 다시 씀) |
| `scripts/test-encounter.cjs` | Playwright 검증(무음 진행 · 모의 재생 · EN · 상한) |

## 1. 음성 파일 규칙

- 음성 ID: `rina_01`~`rina_10`, `paco_01`~`paco_10`, `ethan_01`~`ethan_10`
- 파일 경로: `assets/voices/{rina|paco|ethan}/{voiceId}.mp3`
  (예: `assets/voices/rina/rina_06.mp3`)
- 납품은 WAV, 게임 탑재는 mp3 변환본. 형식은 44.1kHz · 모노 · -16 LUFS 목표.
- 2026-12-20: 시은 님이 고른 30개 테이크를 다운로드·변환해 `assets/voices/{rina,paco,ethan}/`에 넣었다
  (모노 44.1kHz 128kbps, -16 LUFS, 앞뒤 무음 정리, `rina_02`는 앞부분 '크흠' 컷).
- `npm run build:www` 가 `assets/voices/**/*.mp3` 를 스캔해 `assets/voices/manifest.js` 를 다시 쓴다.
  **목록에 없는 음성은 요청조차 하지 않으므로** 녹음 전에도 404·지연 없이 대사가 그대로 진행된다.

## 2. 재생 규칙 (`js/voice.js`)

```
ClawVoice.play('rina_06')            // 음성 ID
ClawVoice.playSrc('assets/…/x.mp3')  // 경로를 아는 예전 장면
ClawVoice.stop()                     // 재생 + 예약 취소
ClawVoice.playing / pending / current / isMuted / available(id)
```

- **단일 채널**: 새 재생 요청이 오면 재생 중인 오디오를 즉시 멈추고(`pause` + `src` 해제),
  대기 중인 타이머도 지운다. 리나 · 파코 · 에단이 재생기를 하나만 쓰므로 서로 겹치지 않는다.
- **150ms 디바운스**: 연타가 끝난 뒤 150ms 후 마지막 줄만 재생한다.
- **토큰 무시**: 요청마다 시퀀스 번호를 붙여, 늦게 로드된 이전 줄의 `play()` 는 즉시 멈춘다.
- **취소 지점**: 대사 전환(`present`), 패널 닫기(`closeGuest`), 튜토리얼 화면 정리(`clear`),
  게임 음소거(`S.mute`)에서 모두 `stop()` 한다.
- **음소거**: `ClawTown.game.state.mute === true` 이거나 WebAudio 마스터가 꺼져 있으면 재생하지 않는다.

## 3. 장면 대사 ↔ 음성 연결 (`js/voice-data.js` · 줄 배열 세 번째 값)

키는 `actor.id + '.' + step(key) + '.' + index` 이고 값은 음성 ID다.
2026-12-20 에 나머지 13개(`rina_01·04·09·10`, `paco_04·06·10`, `ethan_01·02·03·06·09·10`)까지
모두 연결해 **30개 전부가 게임에서 재생된다**. 여러 줄로 나뉘어 있던 대본은 한 줄로 합쳐
(대사·영어 번역 함께 수정) 음성이 끊기지 않게 했고, `paco.dex200` 은 시은 님이 확정한
"너와 리나만큼 인형을 아끼는 사람도 드물거야. 그치?" 로 대사를 바꿨다. `paco_10` 은 글자가
조금 다르지만 광산 첫 입장 안내 첫 줄에 그대로 연결한다.

**키로 연결 (`js/voice-data.js` `ClawVoiceCues`)**

| 키 | 음성 | 장면 |
| --- | --- | --- |
| `rina.arrival.1` | rina_01 | 마을에 처음 온 이웃에게 (두 줄을 한 줄로 합침) |
| `rina.lobby.1` | rina_02 | 마을 안내 · 뽑기방 소개 |
| `rina.miss1.1` | rina_03 | 뽑기 실패 위로 |
| `rina.prize.1` | rina_04 | 첫 뽑기 성공 (두 줄을 한 줄로 합침) |
| `rina.friends.1` | rina_05 | 단짝 인사 |
| `rina.payday.1` | rina_07 | 알바 마치고 돌아옴 |
| `rina.furnished.1` | rina_08 | 방 꾸미기 칭찬 |
| `rina.bye.1` | rina_09 | 소원을 빈 뒤 첫 마디 |
| `rina.bye.5` | rina_10 | 첫 만남의 마무리 |
| `paco.visit.0` | paco_01 | 공방 첫 방문 인사 (공방 이용 가이드 첫 대사도 같은 문장) |
| `paco.visit.4` | paco_02 | 공방 마무리 인사 |
| `paco.craft.0` | paco_03 | 첫 가구 제작 |

**줄 배열의 세 번째 값으로 연결** (시즌 id 가 붙는 큐·사진, 정원 안내·달성 보상, 공방 연습, 기능 안내)

| 파일 · 장면 | 줄 | 음성 |
| --- | --- | --- |
| `js/paco.js` `doll` | 첫 시크릿 인형을 뽑았을 때 (두 줄을 합침) | paco_04 |
| `js/paco.js` `secretCraft` | 비밀 도안으로 가구 완성 | paco_05 |
| `js/paco.js` `complete` | 시즌 가구 모두 제작 (두 줄을 합침) | paco_06 |
| `js/paco.js` `dex100` | 도감 100종 | paco_07 |
| `js/paco.js` `dex200` | 도감 200종 (확정 대사) | paco_08 |
| `js/paco.js` `memories[2]` | 사진 memories[2] (리나 이야기) | paco_09 |
| `js/workshop-practice.js` `hello` | 공방 이용 가이드 첫 대사 (연습·다시 보기) | paco_01 |
| `js/feature-guides.js` `mine` | 광산 첫 입장 안내 첫 줄 | paco_10 |
| `js/ethan.js` `garden1` | 첫 인사 (두 줄을 합침) | ethan_01 |
| `js/ethan.js` `garden3` | 남는 씨앗 선물 (두 줄을 합침) | ethan_02 |
| `js/ethan.js` `garden6` | 첫 꽃 발견 (두 줄을 합침) | ethan_03 |
| `js/ethan.js` `garden9` | 정원 안내 마지막 줄 | ethan_04 |
| `js/ethan.js` `garden10` | 정원 안내 "궁금한 게 생기면…" | ethan_05 |
| `js/ethan.js` `first_secret_plant` | 첫 희귀 꽃 (두 줄을 합침) | ethan_06 |
| `js/ethan.js` `all_plots_unlocked` | 밭 전체 개방 | ethan_07 |
| `js/ethan.js` `watering_can_max` | 물뿌리개 최대 | ethan_08 |
| `js/ethan.js` `plant_dex_50` | 식물 12종 발견 (두 줄을 합침) | ethan_09 |
| `js/ethan.js` `plant_dex_100` | 식물 24종 발견 ("기뻐요" 대사로 정리) | ethan_10 |

인카운터(`js/encounter.js`)는 `ENTRIES` 의 `voice` 필드로 `rina_food_01`→rina_06,
`paco_shop_01`→paco_02, `paco_shop_04`→paco_09, `ethan_garden_01`→ethan_05 4종만 연결돼 있다.

### 튜토리얼 다시 보기

메인 HUD 자리를 차지하지 않게, 게임 메뉴 → **안내서**(`#townGuide`) 안쪽 아래에 작은
`리나 마을 안내 다시 보기` · `에단 정원 안내 다시 보기` 버튼을 둔다(`js/town-guide.js`).
- 리나: `ResidentTour.replay()` — 장면 대사 43줄을 처음부터 차례로 보여 준다. 진행 상태(`residentTour`)·
  보상·저장은 건드리지 않는다. `NpcDialogue.show(actor, key, lines, done, base)` 의 `base=1` 로
  장면 배열 번호(1부터)와 음성 연결표를 그대로 쓴다.
- 에단: `Ethan.replay()` — 정원 안내 1~10단계 대사 22줄을 처음부터 차례로 보여 준다. `garden.tour`
  상태·씨앗 지급은 건드리지 않는다.
- 진행 중인 튜토리얼(`active()`)이나 다른 NPC 대화 중에는 다시 보기를 열지 않는다.

> 2026-12-20 에 원문이 달라 비워 두었던 `rina_01·04·09·10`, `paco_04·06·10`,
> `ethan_01·02·03·06·09·10` 을 모두 연결했다. `paco dex200` 은 확정 대사로 교체했고
> 인카운터에서 `ethan_garden_02` 에 붙어 있던 ethan_04 는 정원 안내(`ethan.garden9`)에만 쓴다.

## 4. 우연한 만남 (`js/encounter.js`)

- 진입 화면: 마을 지도 · 뽑기방 · 식당 · 정원 · 공방 (화면에 들어선 뒤 700ms, 50% 확률)
  - 앱 첫 로드 직후에는 1800ms 유예를 더 두고, 첫 `claw:screen`(초기 화면 전환)은 예약하지 않는다.
- 우선순위: **로그인 추천(환영 로그인) · 튜토리얼 · 안내 창 → (모두 없거나 끝난 뒤) → 랜덤 인카운터**
  - 열린 창: `.modal:not(.hidden):not([aria-hidden="true"])`(로그인·가입 `#cloudModal`, 공지 `#dailyBannerModal` 등),
    `dialog[open]`(마을 안내서 `#townGuide`, 게임 시트), 화면에 보이는 `.sw-overlay`, `#wishHero.wishing`,
    `.screen.active [data-shot-running]`
  - 마을 안내서: `ClawTownGuide.pending()` 이면 아직 안내 전이므로 건너뛴다.
  - 튜토리얼: `ResidentTour.active()` 이거나 `state.residentTour` 가 `started && !done`, 또는 로그인 계정인데
    안내 완료(`done`) 기록이 없으면 건너뛴다.
  - 비로그인 신규 방문자: 환영 로그인 창을 아직 닫지 않았고(`sessionStorage.clawWelcomeLoginClosed`)
    뽑기·알바 등 첫 플레이 기록도 없으면(`onboarding`) 건너뛴다. 로그인하지 않고 먼저 해 보기를 고르거나
    첫 플레이를 시작하면 통과한다.
- 하루 상한: 한국 날짜(`Asia/Seoul`)마다 **한 번만** 1 또는 2를 뽑아 `profile.encounter` 에 저장
  - `{ day, cap, roll, shown, seen: [] }`
  - 실제로 패널이 떴을 때만 `shown` 을 올리고 `seen` 에 대사 id 를 넣는다.
  - 저장에 실패하면 두 값을 되돌린다.
- 같은 날 같은 대사는 다시 나오지 않는다. 날짜가 바뀌면 상한·본 대사를 새로 뽑는다.
- 건너뛰는 상황 요약: 마을 안내(`ResidentTour.active()`/미완료), 기능 안내·NPC 대화(`NpcDialogue.busy`),
  에단 정원 안내, 공방 연습, 다른 창(`.modal`, `dialog[open]`, 오버레이), 마을 안내서 미확인,
  신규 게스트 온보딩, 뽑기 진행 중, 방 구경 화면, 탭 숨김.
- 대사 21종 = 리나 7 · 파코 7 · 에단 7. 이 중 원문이 같은 4종만 더빙이 연결돼 있다.

### 대사 21종

| id | 배우 | 화면 | 표정 | 음성 |
| --- | --- | --- | --- | --- |
| rina_food_01 | 리나 | 식당 | cheer | **rina_06** |
| rina_food_02 | 리나 | 식당 | praise | — |
| rina_food_03 | 리나 | 식당 | hug | — |
| rina_food_04 | 리나 | 식당 | wave | — |
| rina_lobby_01 | 리나 | 뽑기방 | point | — |
| rina_lobby_02 | 리나 | 뽑기방 | surprise | — |
| rina_map_01 | 리나 | 마을 지도 | cheer | — |
| paco_shop_01 | 파코 | 공방 | gentle | **paco_02** |
| paco_shop_02 | 파코 | 공방 | default | — |
| paco_shop_03 | 파코 | 공방 | sewing | — |
| paco_shop_04 | 파코 | 공방 | plush | **paco_09** |
| paco_shop_05 | 파코 | 공방 | thinking | — |
| paco_shop_06 | 파코 | 공방 | gentle | — |
| paco_shop_07 | 파코 | 공방 | default | — |
| ethan_garden_01 | 에단 | 정원 | default | **ethan_05** |
| ethan_garden_02 | 에단 | 정원 | thinking | — |
| ethan_garden_03 | 에단 | 정원 | default | — |
| ethan_garden_04 | 에단 | 정원 | happy | — |
| ethan_garden_05 | 에단 | 정원 | shy | — |
| ethan_garden_06 | 에단 | 정원 | thinking | — |
| ethan_garden_07 | 에단 | 정원 | worried | — |

대사 원문은 `js/encounter.js` 의 `ENTRIES`, 영어 번역은 `js/i18n-en.js` 의 `encounter` 구역에 있다.
더빙을 늘리려면 ① 대사 원문을 녹음 대본과 똑같이 맞추고 ② `ENTRIES` 의 해당 줄에
`voice: 'rina_08'` 처럼 음성 ID를 넣고 ③ mp3 를 규칙 경로에 두고 `npm run build:www` 를 돌린다.

## 5. 검증

```
CHROME_BIN=<chrome-headless-shell> node scripts/test-encounter.cjs
```

확인하는 것

1. 음성 파일이 하나도 없을 때: 튜토리얼·인카운터 대사가 오류·지연·404 없이 진행되고,
   `ClawVoice.play()` 가 재생 요청을 만들지 않는다.
2. 모의 `Audio`: 150ms 디바운스(연타 뒤 마지막 줄 1개), 새 줄 요청 시 이전 오디오 즉시 정지,
   늦게 로드된 이전 줄 무시, 패널 닫기·음소거 시 재생·예약 취소.
3. 하루 상한(1 또는 2)·같은 날 중복 금지·KST 날짜 경계·날짜 변경 시 초기화.
4. 한국어·영어 패널과 감자꽃 글꼴, 파코·에단 초상화.

**검증하지 않은 것**: 실제 성우 녹음 파일 재생, 실제 Android 기기 재생, 자동재생 정책이
강한 모바일 브라우저에서의 첫 제스처 이후 재생.

### 더미 mp3 로 재생 경로 확인하기

녹음 파일이 오기 전에도 "목록에 넣으면 실제로 재생되는지"를 확인할 수 있다.

```sh
mkdir -p assets/voices/rina
ffmpeg -f lavfi -i "sine=frequency=520:duration=1.2" -codec:a libmp3lame \
  -b:a 96k -ac 1 -ar 44100 assets/voices/rina/rina_02.mp3
npm run build:www          # manifest.js 에 rina_02 가 들어간다
```

Chromium 에서 `ClawVoice.play('rina_02')` 후 `audio.duration`(1.2초)·`currentTime` 진행·
`mp3` 응답 200 을 확인한다. 확인 뒤 더미 파일을 지우고 `npm run build:www` 를 다시 돌리면
목록에서 빠진다. (2026-12-17 1차 PR 검증에서 이 방식으로 1.2초 더미 mp3 를 실제 디코드·재생했다.)
