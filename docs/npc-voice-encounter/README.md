# NPC 음성 · 우연한 만남 (npc-voice-encounter)

NPC 3인(리나 · 파코 · 에단)의 음성을 한 채널로 재생하고, 한국 날짜 기준 하루 2~3회(최소 15분 간격)
NPC가 먼저 말을 거는 "우연한 만남"과 뽑기 성공 반응을 담당한다.

> **2026-12-25 VoiceFix1** — 이 문서 아래의 2026-12-21 표(51종)는 당시 기준 기록이다.
> 현재 `js/encounter.js` 는 일반 대사 **90종**(리나·파코·에단 각 30종, 상점 `myroom-interior` · 도감 `dex` ·
> 이벤트 `events` 추가) + 뽑기 성공 반응 **12종**(리나 8 · 파코 2 · 에단 2)이며, `manifest.js` 79개 음성이
> 전부(79/79) 어딘가에 연결돼 있다.
> - **2026-12-31 VoiceTrim1** — 시은 님 요청으로 감탄사 3종(리나 '오케이' · 리나 '감사합니다' · 파코 '흐흐')을 빼고,
>   그 대사 5곳은 같은 화면에서 겹치지 않는 다른 추임새로 바꿨다(리나 상점 `hihi` · 이벤트 `uwa2` · 뽑기 성공 `hihi2`,
>   파코 식당 `heoheo` · 상점 `haha`). `manifest.js` · `encounter.js` 캐시버스터 `VoiceTrim1`. 음성·대사 확인은 `node scripts/test-voice-coverage.cjs` 가 기준이다.
> - `CHANCE` 0.50 → 0.30 · 하루 상한 2~3회(`MAX_CAP=3`) · `profile.encounter.lastAt` 15분 쿨다운
> - 뽑기 성공 반응(`claw:doll-won`): 확률 25% / 신규·3·4성 40% · 5분 쿨다운 · 30초 겹침 가드 · 하루 4회
> - `js/voice.js`: 단일 재사용 `<audio>` · 첫 제스처 무음 WAV unlock · 제스처 안 즉시 재생 · stop 시 src 유지
> - `js/feature-guides.js`: `events` 첫 줄 `rina_09`, `diner` 첫 줄 `rina_06`(3줄, index 2 = 알바 포커스),
>   `mine` 은 복원·다시 보기에서도 첫 줄 문구와 `paco_10` 유지

| 파일 | 역할 |
| --- | --- |
| `js/voice.js` | 공용 단일 음성 재생기 `window.ClawVoice` |
| `js/voice-data.js` | 장면 대사 큐 → 음성 ID 연결표 `window.ClawVoiceCues` |
| `js/encounter.js` | 우연한 만남 90종 · 뽑기 성공 반응 12종 · 하루 상한 · 15분 쿨다운 `window.ClawEncounter` |
| `css/encounter.css` | 인카운터 패널 색 · 배지 · 감자꽃 글꼴 |
| `assets/voices/manifest.js` | 실제로 있는 음성 파일 목록(빌드가 다시 씀) |
| `scripts/test-encounter.cjs` | Playwright 검증(무음 진행 · 모의 재생 · EN · 상한) |
| `scripts/test-voice-coverage.cjs` | Node 검증(79/79 연결 · 가이드 3곳 · ClawVoice 안정화 · 인카운터 90종/페이싱/번역) |

## 1. 음성 파일 규칙

- 음성 ID: `rina_01`~`rina_10`, `paco_01`~`paco_10`, `ethan_01`~`ethan_10`
- 파일 경로: `assets/voices/{rina|paco|ethan}/{voiceId}.mp3`
  (예: `assets/voices/rina/rina_06.mp3`)
- 납품은 WAV, 게임 탑재는 mp3 변환본. 형식은 44.1kHz · 모노 · -16 LUFS 목표.
- 2026-12-20: 시은 님이 고른 30개 테이크를 다운로드·변환해 `assets/voices/{rina,paco,ethan}/`에 넣었다
  (모노 44.1kHz 128kbps, -16 LUFS, 앞뒤 무음 정리, `rina_02`는 앞부분 '크흠' 컷).
- **2026-12-21: 추가 효과음(감탄사) 52개 추가 — `{rina|paco|ethan}_sfx_*`**
  - Drive의 `리나 추가 효과음.wav` · `파코 추가 효과음.wav` · `에단 추가 효과음.wav` 를 무음 구간으로 잘라(Whisper 전사로 대조)
    깔끔한 테이크를 골랐다(리나 16 · 파코 9 · 에단 11). 여기에 기존 본편 더빙 30개의 **앞부분에 따로 떨어진 감탄사**를
    잘라 넣었다(리나 4 · 파코 7 · 에단 5 — `어?`, `짜잔!`, `헤헤`, `다녀왔어?`, `어서 와`, `어때?`, `하하하하`, `안녕하세요!`,
    `잠깐만요…` 등). **본편 30개 파일은 그대로 두고 새 파일명으로만 저장했다.**
  - 규칙: `assets/voices/{rina|paco|ethan}/{npc}_sfx_{slug}.mp3`, 모노 44.1kHz 128kbps, 앞뒤 무음 정리 + 8/25ms 페이드,
    평균 음량 -16.5 dB 기준 정규화(피크 리미터 0.80). `js/voice.js` 의 ID 정규식도 두 꼴을 모두 받는다
    (`rina_01` / `rina_sfx_annyeong`). 변환 리포트: `scripts_tmp/convert_sfx_extra_report.json`.
  - `npm run build:www` 가 `assets/voices/**/*.mp3` 를 스캔해 `assets/voices/manifest.js` 를 다시 쓴다(현재 79개 = 본편 30 + 효과음 49).
  **목록에 없는 음성은 요청조차 하지 않으므로** 녹음 전에도 404·지연 없이 대사가 그대로 진행된다.

## 2. 재생 규칙 (`js/voice.js`)

```
ClawVoice.play('rina_06')            // 음성 ID
ClawVoice.playSrc('assets/…/x.mp3')  // 경로를 아는 예전 장면
ClawVoice.stop()                     // 재생 + 예약 취소
ClawVoice.playing / pending / current / isMuted / available(id)
```

- **단일 채널 · 단일 요소(VoiceFix1)**: 모듈 안에 `<audio>` 하나(`player`, `playsinline`, `preload='auto'`)를
  한 번 만들고 재사용한다. 새 재생 요청이 오면 재생 중인 오디오를 `pause`+`currentTime=0` 으로 멈추고
  대기 중인 타이머도 지운다(잠금 해제 상태를 잃지 않도록 `src` 는 지우지 않는다).
- **첫 제스처 잠금 해제**: `pointerdown`·`touchstart`·`click`·`keydown`(capture·passive)에서 1샘플 무음 WAV로
  한 번 unlock한다. 재생 중인 음성은 건드리지 않고, 실패하면 다음 제스처에서 조용히 다시 시도한다.
- **150ms 디바운스**: 유저 제스처 밖에서는 연타가 끝난 뒤 150ms 후 마지막 줄만 재생한다.
  `navigator.userActivation.isActive` 인 제스처 안에서는 기다리지 않고 같은 제스처 안에서 바로 재생한다.
- **오류 기록**: `NotAllowedError` 등 재생 거부는 콘솔·토스트 없이 `ClawVoice.lastError` 에만 남긴다.
- **토큰 무시**: 요청마다 시퀀스 번호를 붙여, 늦게 로드된 이전 줄의 `play()` 는 즉시 멈춘다.
- **취소 지점**: 대사 전환(`present`), 패널 닫기(`closeGuest`), 튜토리얼 화면 정리(`clear`),
  게임 음소거(`S.mute`)에서 모두 `stop()` 한다.
- **음소거**: `ClawTown.game.state.mute === true` 이거나 WebAudio 마스터가 꺼져 있으면 재생하지 않는다.
- **노크 효과음**: 마이룸 인카운터(`knock: true`)는 대사가 뜨기 직전 `ClawAudio.sfx('knock')` 로 `똑똑` 두 번을 합성 재생한다
  (`js/audio.js`, 음소거·`enabled` 설정을 그대로 따름).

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

인카운터(`js/encounter.js`)는 `ENTRIES` 의 `voice` 필드로 본편 더빙 4종(`rina_food_01`→rina_06,
`paco_shop_01`→paco_02, `paco_shop_04`→paco_09, `ethan_garden_01`→ethan_05)과 추가 효과음 52개 중 39종을 연결해
**51종 전부에 음성이 붙어 있다**(2026-12-21).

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

- 진입 화면: 마을 지도 · 뽑기방 · 식당 · 정원 · 공방 · **내 마이룸(`myroom`)** (화면에 들어선 뒤 700ms, 50% 확률)
  - 남의 방 구경(`#screen-myroom-visit.active`)은 여전히 `visit` 로 건너뛴다. 내 마이룸(`#screen-myroom.active`)에서만 뜬다.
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
- 하루 상한(VoiceFix1): 한국 날짜(`Asia/Seoul`)마다 **한 번만** 2 또는 3을 뽑아 `profile.encounter` 에 저장
  - `{ day, cap, roll, shown, seen: [], lastAt, lastAnyAt, wonDay, wonShown, wonSeen: [], wonLastAt }`
  - 실제로 패널이 떴을 때만 `shown` 을 올리고 `seen` 에 대사 id 를 넣는다. 저장에 실패하면 되돌린다.
  - `lastAt` 으로 직전 일반 인카운터부터 **15분** 이 지나지 않으면 띄우지 않는다(날짜가 바뀌어도 유지).
  - `claw:doll-won` 뽑기 성공 반응은 별도 풀·별도 상한(하루 4회) · 5분 쿨다운 · `lastAnyAt` 30초 겹침 가드.
- 같은 날 같은 대사는 다시 나오지 않는다. 날짜가 바뀌면 상한·본 대사를 새로 뽑는다.
- 건너뛰는 상황 요약: 마을 안내(`ResidentTour.active()`/미완료), 기능 안내·NPC 대화(`NpcDialogue.busy`),
  에단 정원 안내, 공방 연습, 다른 창(`.modal`, `dialog[open]`, 오버레이), 마을 안내서 미확인,
  신규 게스트 온보딩, 뽑기 진행 중, 방 구경 화면, 탭 숨김.
- 대사 90종 = 리나 30 · 파코 30 · 에단 30 (2026-12-25 VoiceFix1에 51종에서 +39종). 상점·도감·이벤트에도 등장한다.
  아래 51종 표는 2026-12-21 기준이며, 현재 목록은 `js/encounter.js` `ENTRIES`·`WON_ENTRIES` 가 기준이다.
  - 화면별: 식당 11 · 뽑기방 8 · 마을 지도 7 · 공방 11 · 정원 11 · 마이룸 3
  - 배우별 화면: 리나(식당 6·뽑기방 4·지도 3·공방 2·정원 1·마이룸 1) ·
    파코(공방 7·식당 3·뽑기방 2·지도 2·정원 2·마이룸 1) · 에단(정원 8·식당 2·뽑기방 2·지도 2·공방 2·마이룸 1)

### 대사 51종

| id | 배우 | 화면 | 표정 | 음성 |
| --- | --- | --- | --- | --- |
| rina_food_01 | 리나 | 식당 | cheer | **rina_06** |
| rina_food_02 | 리나 | 식당 | praise | **rina_sfx_hihi2 (히히! (2))** |
| rina_food_03 | 리나 | 식당 | hug | **rina_sfx_a (아!)** |
| rina_food_04 | 리나 | 식당 | wave | **rina_sfx_mwohae (뭐해?)** |
| rina_lobby_01 | 리나 | 뽑기방 | point | **rina_sfx_uwa (우와!)** |
| rina_lobby_02 | 리나 | 뽑기방 | surprise | **rina_sfx_hihi (히히!)** |
| rina_map_01 | 리나 | 마을 지도 | cheer | **rina_sfx_eo (어? (rina_01 앞))** |
| rina_lobby_03 | 리나 | 뽑기방 | cheer | **rina_sfx_uwa (우와!)** |
| rina_lobby_04 | 리나 | 뽑기방 | praise | **rina_sfx_hihi (히히!)** |
| rina_diner_05 | 리나 | 식당 | wave | **rina_sfx_annyeong (안녕!)** |
| rina_diner_06 | 리나 | 식당 | hug | **rina_sfx_hehe (헤헤 (rina_05 앞))** |
| rina_map_02 | 리나 | 마을 지도 | point | **rina_sfx_ei (에이~)** |
| rina_map_03 | 리나 | 마을 지도 | surprise | **rina_sfx_eo (어? (rina_01 앞))** |
| rina_workshop_01 | 리나 | 공방 | excited | **rina_sfx_jjajan (짜잔! (rina_02 앞))** |
| rina_workshop_02 | 리나 | 공방 | cheer | **rina_sfx_a (아!)** |
| rina_garden_01 | 리나 | 정원 | surprise | **rina_sfx_uwa2 (우와! (2))** |
| rina_myroom_01 | 리나 | 마이룸 + 노크 | wave | **rina_sfx_mwohae (뭐해?)** |
| paco_shop_01 | 파코 | 공방 | gentle | **paco_02** |
| paco_shop_02 | 파코 | 공방 | default | **paco_sfx_eoseowa (어서 와 (paco_01 앞))** |
| paco_shop_03 | 파코 | 공방 | sewing | **paco_sfx_ja (자! (paco_10 앞))** |
| paco_shop_04 | 파코 | 공방 | plush | **paco_09** |
| paco_shop_05 | 파코 | 공방 | thinking | **paco_sfx_eum (음…)** |
| paco_shop_06 | 파코 | 공방 | gentle | **paco_sfx_heoheo (허허.)** |
| paco_shop_07 | 파코 | 공방 | default | **paco_sfx_haha (하하하하 (paco_05 앞))** |
| paco_diner_01 | 파코 | 식당 | gentle | **paco_sfx_o (오!)** |
| paco_diner_02 | 파코 | 식당 | thinking | **paco_sfx_eum2 (음… (2))** |
| paco_diner_03 | 파코 | 식당 | default | **paco_sfx_heoheo (허허.)** |
| paco_lobby_01 | 파코 | 뽑기방 | surprised | **paco_sfx_eora (어라?)** |
| paco_lobby_02 | 파코 | 뽑기방 | default | **paco_sfx_eottae (어때? (paco_03 앞))** |
| paco_map_01 | 파코 | 마을 지도 | default | **paco_sfx_annyeong (안녕?)** |
| paco_map_02 | 파코 | 마을 지도 | gentle | **paco_sfx_eo (어? (paco_01 앞))** |
| paco_garden_01 | 파코 | 정원 | thinking | **paco_sfx_eum (음…)** |
| paco_garden_02 | 파코 | 정원 | gentle | **paco_sfx_heoheo (허허.)** |
| paco_myroom_01 | 파코 | 마이룸 + 노크 | gentle | **paco_sfx_annyeong2 (안녕? (2))** |
| ethan_garden_01 | 에단 | 정원 | default | **ethan_05** |
| ethan_garden_02 | 에단 | 정원 | thinking | **ethan_sfx_eum2 (음… (2))** |
| ethan_garden_03 | 에단 | 정원 | default | **ethan_sfx_eum (음…)** |
| ethan_garden_04 | 에단 | 정원 | happy | **ethan_sfx_hehe (ㅎㅎ (ethan_08 앞))** |
| ethan_garden_05 | 에단 | 정원 | shy | **ethan_sfx_eoseo2 (어서오세요. (2))** |
| ethan_garden_06 | 에단 | 정원 | thinking | **ethan_sfx_eum3 (음… (3))** |
| ethan_garden_07 | 에단 | 정원 | worried | **ethan_sfx_eoseo (어서오세요.)** |
| ethan_diner_01 | 에단 | 식당 | default | **ethan_sfx_eoseo (어서오세요.)** |
| ethan_diner_02 | 에단 | 식당 | shy | **ethan_sfx_a (아!)** |
| ethan_lobby_01 | 에단 | 뽑기방 | surprised | **ethan_sfx_wa (와~)** |
| ethan_lobby_02 | 에단 | 뽑기방 | thinking | **ethan_sfx_eum (음…)** |
| ethan_map_01 | 에단 | 마을 지도 | happy | **ethan_sfx_wa3 (와… (ethan_09 앞))** |
| ethan_map_02 | 에단 | 마을 지도 | default | **ethan_sfx_eora (어라?)** |
| ethan_workshop_01 | 에단 | 공방 | surprised | **ethan_sfx_eora2 (어라? (2))** |
| ethan_workshop_02 | 에단 | 공방 | thinking | **ethan_sfx_jamkkan (잠깐만요… (ethan_06 앞))** |
| ethan_garden_08 | 에단 | 정원 | happy | **ethan_sfx_hehe (ㅎㅎ (ethan_08 앞))** |
| ethan_myroom_01 | 에단 | 마이룸 + 노크 | shy | **ethan_sfx_eum3 (음… (3))** |

**추가 효과음·감탄사 목록** (2026-12-21, `assets/voices/{npc}/{npc}_sfx_*.mp3`)

| NPC | 음성 ID | 내용 | 출처 |
| --- | --- | --- | --- |
| 파코 | paco_sfx_eoseowa | 어서 와 (paco_01 앞) | paco_01.mp3 1.89–2.42s |
| 리나 | rina_sfx_annyeong | 안녕! | rina_sfx_raw.wav 2.76–3.40s |
| 리나 | rina_sfx_annyeong2 | 안녕! (2) | rina_sfx_raw.wav 5.11–5.60s |
| 리나 | rina_sfx_hihi | 히히! | rina_sfx_raw.wav 14.36–15.12s |
| 리나 | rina_sfx_hihi2 | 히히! (2) | rina_sfx_raw.wav 16.72–17.25s |
| 리나 | rina_sfx_hihihi | 히히히! | rina_sfx_raw.wav 18.79–20.04s |
| 리나 | rina_sfx_uwa | 우와! | rina_sfx_raw.wav 24.97–25.94s |
| 리나 | rina_sfx_uwa2 | 우와! (2) | rina_sfx_raw.wav 29.80–30.34s |
| 리나 | rina_sfx_eum | 음… | rina_sfx_raw.wav 38.30–39.37s |
| 리나 | rina_sfx_eum2 | 음… (2) | rina_sfx_raw.wav 61.97–62.94s |
| 리나 | rina_sfx_ei | 에이~ | rina_sfx_raw.wav 67.51–68.28s |
| 리나 | rina_sfx_a | 아! | rina_sfx_raw.wav 77.05–77.51s |
| 리나 | rina_sfx_eua | 으아! | rina_sfx_raw.wav 79.63–80.20s |
| 리나 | rina_sfx_eua2 | 으아! (2) | rina_sfx_raw.wav 81.71–82.34s |
| 리나 | rina_sfx_mwohae | 뭐해? | rina_sfx_raw.wav 102.56–103.24s |
| 리나 | rina_sfx_eo | 어? (rina_01 앞) | rina_01.mp3 0.06–0.40s |
| 리나 | rina_sfx_jjajan | 짜잔! (rina_02 앞) | rina_02.mp3 0.02–0.86s |
| 리나 | rina_sfx_hehe | 헤헤 (rina_05 앞) | rina_05.mp3 0.08–0.94s |
| 리나 | rina_sfx_danyeowasseo | 다녀왔어? (rina_07 앞) | rina_07.mp3 0.08–0.92s |
| 파코 | paco_sfx_o | 오! | paco_sfx_raw.wav 4.73–5.42s |
| 파코 | paco_sfx_o2 | 오! (2) | paco_sfx_raw.wav 9.17–9.38s |
| 파코 | paco_sfx_eum | 음… | paco_sfx_raw.wav 11.64–12.26s |
| 파코 | paco_sfx_eum2 | 음… (2) | paco_sfx_raw.wav 15.42–16.37s |
| 파코 | paco_sfx_heoheo | 허허. | paco_sfx_raw.wav 23.70–24.65s |
| 파코 | paco_sfx_eora | 어라? | paco_sfx_raw.wav 28.74–29.06s |
| 파코 | paco_sfx_eora2 | 어라? (2) | paco_sfx_raw.wav 32.40–33.10s |
| 파코 | paco_sfx_annyeong | 안녕? | paco_sfx_raw.wav 37.18–37.68s |
| 파코 | paco_sfx_annyeong2 | 안녕? (2) | paco_sfx_raw.wav 40.11–40.52s |
| 파코 | paco_sfx_eo | 어? (paco_01 앞) | paco_01.mp3 0.08–0.65s |
| 파코 | paco_sfx_eottae | 어때? (paco_03 앞) | paco_03.mp3 0.09–0.62s |
| 파코 | paco_sfx_haha | 하하하하 (paco_05 앞) | paco_05.mp3 0.09–1.27s |
| 파코 | paco_sfx_daedan | 대단한데? (paco_07 앞) | paco_07.mp3 0.09–0.92s |
| 파코 | paco_sfx_ja | 자! (paco_10 앞) | paco_10.mp3 0.08–0.62s |
| 에단 | ethan_sfx_a | 아! | ethan_sfx_raw.wav 7.46–7.74s |
| 에단 | ethan_sfx_a2 | 아! (2) | ethan_sfx_raw.wav 10.62–10.89s |
| 에단 | ethan_sfx_eum | 음… | ethan_sfx_raw.wav 13.58–14.74s |
| 에단 | ethan_sfx_eum2 | 음… (2) | ethan_sfx_raw.wav 17.12–17.63s |
| 에단 | ethan_sfx_wa | 와~ | ethan_sfx_raw.wav 22.06–22.96s |
| 에단 | ethan_sfx_wa2 | 와~ (2) | ethan_sfx_raw.wav 26.93–27.60s |
| 에단 | ethan_sfx_eora | 어라? | ethan_sfx_raw.wav 30.93–31.46s |
| 에단 | ethan_sfx_eum3 | 음… (3) | ethan_sfx_raw.wav 34.32–34.99s |
| 에단 | ethan_sfx_eora2 | 어라? (2) | ethan_sfx_raw.wav 35.13–35.70s |
| 에단 | ethan_sfx_eoseo | 어서오세요. | ethan_sfx_raw.wav 40.87–41.73s |
| 에단 | ethan_sfx_eoseo2 | 어서오세요. (2) | ethan_sfx_raw.wav 44.17–44.85s |
| 에단 | ethan_sfx_annyeong | 안녕하세요! (ethan_01 앞) | ethan_01.mp3 0.09–0.90s |
| 에단 | ethan_sfx_eora3 | 어라? (ethan_03 앞) | ethan_03.mp3 0.08–0.58s |
| 에단 | ethan_sfx_jamkkan | 잠깐만요… (ethan_06 앞) | ethan_06.mp3 1.09–2.20s |
| 에단 | ethan_sfx_hehe | ㅎㅎ (ethan_08 앞) | ethan_08.mp3 0.07–1.04s |
| 에단 | ethan_sfx_wa3 | 와… (ethan_09 앞) | ethan_09.mp3 0.08–1.20s |

대사 원문은 `js/encounter.js` 의 `ENTRIES`, 영어 번역은 `js/i18n-en.js` 의 `encounter` 구역에 있다.
더빙을 늘리려면 ① 대사 원문을 녹음 대본과 똑같이 맞추고 ② `ENTRIES` 의 해당 줄에
`voice: 'rina_08'` 처럼 음성 ID를 넣고 ③ mp3 를 규칙 경로에 두고 `npm run build:www` 를 돌린다.

## 5. 검증

```
node scripts/test-voice-coverage.cjs      # 79/79 · 가이드 3곳 · ClawVoice · 인카운터 페이싱 (Node)
CHROME_BIN=<chrome-headless-shell> node scripts/test-encounter.cjs   # 로컬 Playwright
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
