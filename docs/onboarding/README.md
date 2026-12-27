# 타이틀 · 로딩 · 임명장 온보딩 뼈대 (feat/title-onboarding-v1)

> 기준 `main`: `d98c39074e5a27343b6353e73ec2713bb15ef42a` (TicketsArt1, PR #47 병합·배포 완료)
> 브랜치: `feat/title-onboarding-v1` — **main 병합·운영 DB 변경·실제 우편 발송 없음**
> 기획: `work/claw-town-onboarding/SPEC_V1.md` · 예약어 목록: `work/claw-town-onboarding/RESERVED_NICKNAMES_FINAL.md`
> 지피 제안: AI 사무실 `office_messages id=221` (안개 친칠라 로딩 1.2초 · 타이틀 구도 · 임명장 봉투→종이→도장)

## 1. 새 루트 흐름

```
로딩(#screen-loading)  ── 실측 진행률 + 친칠라·집게 1.3초 연출 + 최소 1.3초 / 최대 4.2초 안전장치
   │  (로그인 유지면 여기서 세션 복원 ClawCloud.refresh 대기 — 최대 2.6초)
   ▼
타이틀(#screen-title)
   ├─ 비로그인 : Google로 시작하기(플래그 OFF → 준비 중 안내) · 게스트로 시작하기 · 기존 계정 로그인(작은 링크)
   ├─ 최초 동의 : 만 14세 이상 출생연도 드롭다운 + 개인정보처리방침 · 이용약관 체크 (PR #38 호환 슬롯)
   └─ 로그인 유지 : 닉네임 인사 배지 + 시작 + 계정 전환 / 로그아웃
   ▼  시작 / 게스트 시작
마이룸(#screen-myroom)
   ▼  (신규 유저만 — 게스트 포함, 기존 튜토리얼 완료 계정 제외)
성 관리인 임명장 봉투 → 탭 → 종이 올라옴(380ms) + 시장 도장 '톡'(430ms) → 알겠어요!
   ▼  마이룸 밖(마을 지도·뽑기방 등)으로 나가면
리나 첫 인사 "어? 처음 보는 얼굴이네? 이사 왔어?" (NpcDialogue, EN 대응)
   ├─ 로그인 계정 : 기존 리나 튜토리얼(ResidentTour) 연결 — arrival 1번째 줄은 방금 인사로 대신하고
   │               line=2("아직 마을에 대해 잘 모르지? 내가 구경시켜 줄게!")부터 이어서 진행
   └─ 게스트       : 인사까지 체험 → 뽑기방으로 가는 안내 토스트. 가입하면 그때 기존 튜토리얼이 이어짐
```

### 동작 메모
- **기존 유저(튜토리얼 완료·복귀 투어·플레이 기록 있음)** 는 임명장·첫 인사를 다시 보지 않는다.
  `ClawOpening.hasPlayedBefore()` 가 실제 진행 값(뽑기 횟수·도감·알바·정원·광산 등)으로 판정한다.
  (`garden`·`mine`·`hiddenTitles` 는 새 게스트에게도 모듈이 기본값을 깔기 때문에 객체 존재로 판정하지 않는다.)
- **첫 방문 `오늘의 클로 타운` 배너** 와 **마을 안내서** 는 임명장·첫 인사가 끝나기 전에는 뜨지 않는다
  (`ClawOpening.pending()` → `game.js tryShowDailyBanner` · `town-guide.js maybeOpen`).
  첫 인사가 끝나면 `claw:opening-done` 이벤트로 배너를 다시 예약한다.
- **봉투 `나중에 볼게요` / Esc** (PR #49 모모 선택 개선): 봉투를 열지 않고 닫으면 `ClawOpening.pending()`·`holdTour()` 가
  그 세션 동안 `false` 로 풀려 첫 방문 배너·마을 안내서가 막히지 않는다(`claw:opening-deferred` → `game.js scheduleDailyBanner` · `town-guide.js maybeOpen`).
  마이룸에 다시 들어오면 봉투를 다시 권하고(재진입 때 `deferred` 해제), 다시 '나중에'를 누르면 다시 풀린다.
  리나 첫 인사는 여전히 **봉투를 실제로 열어 임명장을 받은 뒤(`letterOpened`)** 에만 연결된다.
  `NpcDialogue.show` 가 없거나 실패하면 조용히 완료 처리하되 `console.warn('[title-onboarding] NpcDialogue.show failed', e)` 로 흔적을 남긴다.
- **기존 계정 로그인** 링크는 기존 `ClawCloud.open('login')` 모달(로그인·회원가입·비밀번호 찾기 100% 호환)을 연다.
- **초대 링크 `?room=닉네임` · 계정 삭제 `?account=delete` · 디버그 스위치 `?to=off`** 에서는 기존 직행 흐름을 유지한다.
- **Google 버튼**: `GOOGLE_AUTH_ENABLED = false` (js/title-onboarding.js 상단).
  `startGoogle()` 은 플래그보다 **먼저** 동의·연령 게이트를 탄다 — ① 만 14세 미만 **올해** 기록(`isAgeBlocked()` = `ageOk === false && checkedYear === 올해`)이면
  OAuth 를 부르지 않고 게스트 계속 안내 토스트를 띄우며 ② 지난해 `ageOk:false` 기록(`needsAgeRecheck()`)이면 틀린 '만 14세 미만' 대신
  올해 재확인 안내 토스트 + `openAgeRecheck()` 로 동의·연령 확인 시트를 다시 연다 ③ 동의 기록이 없으면 동의 시트를 먼저 띄우고
  ④ 게이트를 통과하고 플래그가 켜져 있을 때만 `ClawCloud.signInWithGoogle()` 을 호출한다.
  플래그가 꺼져 있고 게이트를 통과한 상태(동의 기록 있음)에서는 기존처럼 준비 중 안내만 띄운다.
  OAuth 클라이언트 ID 발급(2026-12-30 예정) 후 `ClawCloud.signInWithGoogle()` 을 만들어 `startGoogle()` 에서 호출하면 된다.
- **동의 기록**: `ClawTown.storage` 의 `onboardingConsentV1` (기기 기록). v2 스키마 —
  `{ v:2, privacy:'claw-privacy-v1', terms:'terms-draft-v1', ageOk:boolean, checkedAt:ISO, checkedYear:정수 }`.
  **출생연도는 만 14세 판정에만 쓰고 저장하지 않는다**(서버로도 보내지 않는다). 구버전(v1) 기록에 남은 `birthYear`·`at` 은 읽는 즉시 지워 저장을 정리한다.
  `checkedYear` 는 출생연도가 아니라 **확인한 해** — `ageOk:false` 판정은 그 해까지만 유효해 해가 바뀌면 다시 묻는다.
  `hasConsentRecord()` 는 `v`·`privacy`·`terms` 버전을 모두 비교하고 `ageOk` 가 boolean · `checkedAt` · `checkedYear` 가 있어야 참 — 문서 버전이 바뀌면 재동의 시트가 뜨고,
  `ageOk === false` 인 같은 해 기록은 게스트 재진입 무한 루프를 막기 위해 기록을 유지한다.
  `ClawTitleOnboarding.hasConsentRecord()` / `isAgeOk()` / `isAgeBlocked()` / `needsAgeRecheck()` / `openAgeRecheck()` / `consentRecord()` 공개.
- **만 14세 미만 가입 차단 (모모 필수 1 · 의견 2)**: `isAgeBlocked()` 는 **`ageOk === false && checkedYear === 올해`** 일 때만 `true`.
  `js/cloud.js` 의 `signup()` 과 회원가입 폼 제출이 `isAgeBlocked()` 면 즉시 차단하고 `만 14세 미만은 계정을 만들 수 없어요. 게스트로 플레이해 주세요.`(EN 대응) 를 보여 준다. **RPC 미호출 · 계정 미생성**.
  지난해 `ageOk:false` 기록(`needsAgeRecheck() === true`)은 `ageRecheckError()` 가 `올해 연령 확인이 다시 필요해요. 생년월일 확인 화면을 열어 드릴게요.`(EN 대응) 를 안내하고
  `openAgeRecheck()` 가 열려 있는 가입 모달을 먼저 닫은 뒤 타이틀 동의·연령 확인 시트를 다시 연다. **RPC·OAuth 미호출**. 재확인 뒤 올해 만 14세 이상이면 `ageOk:true`(올해)로 갱신된다.
  동의 기록이 아예 없는 기존 흐름(`?to=off` 등)은 `isAgeBlocked()` 가 `false` 라 막지 않는다. **`login()`·닉네임 변경·저장 경로는 이 검사를 거치지 않는다.**
  만 14세 미만은 계정 가입만 제한하고 게스트 플레이는 그대로 허용(PR #38 초안과 같은 규칙).
- **이용약관 문서는 아직 없다** → 링크는 슬롯(버튼 "보기" → 준비 중 안내), 문구를 임의로 만들지 않았다.
  기록의 `terms` 는 준비 중 슬롯 `terms-draft-v1` 이다. **병합 전 시은 님 약관 확정 + 버전 상향 필요** (확정 문서가 오면 `TERMS_VERSION` 을 새 값으로 올리면 버전 비교로 전원 재동의가 뜬다).
- **오프닝 기록**: `ClawTown.storage` 의 `openingV1:<accountId|guest>` —
  서버 `state.game` 화이트리스트에 새 키를 넣지 않기 위한 기기 기록(운영 DB 무변경).
  게스트로 인사까지 마친 뒤 가입하면 계정 쪽으로 기록을 옮겨 같은 오프닝을 반복하지 않는다.
  (다른 기기에서 같은 신규 계정으로 로그인하면 그 기기에서는 임명장을 한 번 더 볼 수 있다 — V1.1 에서 서버 state 키로 옮길 후보.)

## 2. 변경 파일

| 파일 | 내용 |
|---|---|
| `index.html` | `#screen-loading` · `#screen-title` · `#openingOverlay` 마크업 추가, `body.to-boot`, 마이룸 정적 `active` 제거, `css/title-onboarding.css` · `js/reserved-nicknames.js` · `js/title-onboarding.js` 연결 — **`.to-title-art`/`.to-arcade` 자리표시 img 제거** (town.webp 와 뽑기방 이중 노출 방지). 동의 안내 문구를 "출생연도는 만 14세 확인에만 쓰고 저장하지 않아요"로 정정. 캐시버스터 **`TitleOnboardV5`** — 이번에 바뀐 `css/title-onboarding.css` 와 `js/title-onboarding.js` 참조만 V5 로 올렸고 `i18n-en.js`·`cloud.js` 는 `TitleOnboardV4` · `game.js`·`town-guide.js` 는 `TitleOnboardV3` 유지 |
| `css/title-onboarding.css` **(신규)** | 로딩·타이틀·동의 시트·임명장 봉투/종이/도장 CSS, 작은 화면(320×568)·`prefers-reduced-motion` 대응. `.to-title-bg` = `assets/ui/title-town.webp` `50% 50% / cover` + 화이트 워시(상단 .88/.46/0@37%, 하단 0@57%/.34@76%/.74@100%), `.to-title-bottom { margin-top:auto }`. **임명장 편지지(TitleOnboardV5)** `.to-letter-paper` = `aspect-ratio:4/5` + `url(../assets/ui/opening-letter.webp) center/100% 100%` (padding `15% 9.5% 9%`, CSS 종이 배경·점선 테두리 제거), `.to-letter` `container-type:inline-size` 로 도장·글자가 종이 폭에 비례해 축소, `.to-stamp` `left:83.5%; top:85.8%; width:17%; aspect-ratio:1; transform:translate(-50%,-50%) rotate(-9deg)` (MAYOR 는 2.85cqw · 안쪽 원 80%) |
| `js/title-onboarding.js` **(신규)** | 로딩 진행률(실측) · 타이틀 상태 전환 · 최초 동의(출생연도 미저장 · `ageOk`·`checkedAt`·`checkedYear`·문서 버전) · `hasConsentRecord()` 버전 비교 · `isAgeOk()`/`isAgeBlocked()`(올해만 차단) · `needsAgeRecheck()`/`openAgeRecheck()`(지난해 ageOk:false → 재확인 안내 + 시트 재오픈) · Google 동의·연령 게이트 · 임명장 오프닝(나중에/Esc 세션 해제 · 재진입 재권유) · 리나 첫 인사(실패 시 `console.warn`) · `window.ClawTitleOnboarding` / `window.ClawOpening` 공개. `LOAD_IMAGES` = `title-town.webp` · **`opening-letter.webp`(TitleOnboardV5 미리 받기)** · `mist_chinchilla.png` · `guide.webp`. 임명장 도장: 종이 380ms 뒤 430ms 에 `tok` 소리·진동과 함께 찍히고(prefers-reduced-motion 이면 430ms 를 기다리지 않고 바로 표시) |
| `assets/ui/title-town.webp` **(신규)** | PR #48 `89ef2a33` `docs/opening-art/town.webp` 그대로 (720×1280, 137,788B, git blob `4c1d42cdd48a1b59b1d980887457a3621a38c2df`) |
| `assets/ui/opening-letter.webp` **(신규 · TitleOnboardV5)** | PR #48 `715f63f` `docs/opening-art/letter.webp` 그대로 — **꽃 인장 제거본** (720×900 RGBA, 117,548B, git blob `ef673e297bf6d22735e75b678dcd9fca779c6b43`, sha256 `811b2fb9…7544578`). 안쪽 이중 선 x 34~44 / 674~684 (안쪽 선 674→93.6%), y 84~93 / 854~864, 꼭대기 성 그림 y≈19~98, 모서리 장식·붉은 잉크는 인장 자리(540~670×710~838)와 안쪽 프레임에 0 |
| `js/reserved-nicknames.js` **(신규)** | 예약어·레어닉 102개 목록(필수 52 + 레어 50), `isReserved()` 완전 일치(대소문자 무시) — 브라우저·Node 공용 |
| `js/game.js` | `init()` 에서 온보딩이 부팅을 맡으면 `showScreen('myroom')` 대신 `ClawTitleOnboarding.boot()`; 첫 방문 배너 차단 + `claw:opening-done` · `claw:opening-deferred` 재예약 |
| `js/cloud.js` | `signup()`·가입 폼·`changeNickname()`·닉네임 변경 폼에 예약어 차단 + **만 14세 미만 가입 차단(`ageBlockedError()` → `isAgeBlocked()`)**(PR #49 모모 필수 1) + **지난해 ageOk:false 재확인(`ageRecheckError()` → `needsAgeRecheck()`, 가입 모달 닫고 `openAgeRecheck()` 시트 재오픈)**(모모 의견 2), `logout`·`isReservedNickname`·`changeNickname` 공개. **`login()`·저장 경로는 그대로** |
| `js/resident-tour.js` | `active()` 에 오프닝 대기 중이면 비켜 두는 `ClawOpening.holdTour()` 추가, 로딩/타이틀 화면 제외, `kick()` 공개. 말풍선 높이를 `--rt-talk-h` 로 알려 주는 `ResizeObserver` 추가 |
| `css/resident-tour.css` | 대화 말풍선이 떠 있을 때(`#residentTour:has(.rt-talk:not([hidden])):not(.rt-feature) .rt-skip`) `대화 종료`/`건너뛰기` 버튼을 말풍선 오른쪽 위 모서리 위 12px 로 — 상단 HUD 재화 칩과 겹침 0. 조작 안내(`focus` 링) 때는 기존 자리 그대로 |
| `js/town-guide.js` | `maybeOpen()` 에 오프닝 대기 중 차단 + `claw:opening-deferred` 때 다시 시도 |
| `js/i18n-en.js` | `titleOnboarding` 구역 — 로딩 팁·타이틀·동의(새 출생연도 미저장 문구)·만 14세 미만 가입 차단 문구·올해 연령 재확인 안내 문구·임명장·리나 첫 인사·예약어 오류 KO/EN 쌍 |
| `docs/onboarding/reserved_nicknames_rpc_draft.sql` **(신규)** | 서버 우회 방지 SQL **초안** (목록 표 102 + `is_reserved_nickname` + `players` 트리거). **운영 DB 미실행** |
| `scripts/test-reserved-nicknames.cjs` **(신규)** | Node 단위 검증 (이 컨테이너엔 node 없음 — 아래 Python 검증으로 대체 재현) |
| `scripts/shoot_title_onboarding.py` **(신규/확장)** | Playwright 로컬 스크린샷 + 자동 검증. `skip_overlap()` 로 `대화 종료` 버튼 겹침 측정, 320 KO/EN 리나 인사 시나리오 G, **PR #49 분기 H~N**(만 14세 미만 가입 차단 · 경계 연도 · 문서 버전 불일치 · 예약어 닉네임 변경 · 봉투 나중에 · EN 만 14세 차단 · 지난해 ageOk:false 재확인), **TitleOnboardV5 분기 O~P**(임명장 원화 `letter_art_check()` — `letter.webp` 720×900 로드 · 꽃 인장 잔재 0 · 도장 좌표/여유 · 본문 여백 · 320×568 EN · 동작 줄이기 즉시 표시) + 예약어 102개 Python+브라우저 검증 + 모든 캡처 가로 넘침 0 측정. 기본 출력 `title_onboarding_v5` |

## 3. 지피 원화 교체 슬롯 (타이틀 배경 `town.webp` · 임명장 편지지 `letter.webp` 적용 완료 · 나머지는 기존 에셋 자리표시)

| 자리 | 지금 상태 | 원화 오면 갈아 끼울 곳 |
|---|---|---|
| 타이틀 배경(720×1280 세로 풀블리드, 상단 25% 로고 여백·하단 30% 버튼 여백, 중앙 분홍 뽑기방·멀리 성) | ✅ **적용 완료** — `assets/ui/title-town.webp`(PR #48 `town.webp` 원본, 137,788B) `.to-title-bg` `50% 50% / cover` (390은 좌우 각 8.9% 크롭, 320은 무크롭). 자리표시 `town-bg-day.jpg`·`arcade.webp`·`.to-title-art` 제거 | 새 원화가 오면 `css/title-onboarding.css` `.to-title-bg` 의 url/position/cover 만 교체 |
| 타이틀 로고 | 텍스트 `.to-logo-main`("클로 타운") | `.to-logo-main` 을 이미지 배경으로 바꾸거나 `<img>` 로 교체 (KO/EN 겸용이면 텍스트 유지 권장) |
| 임명장 카드 프레임(공문 + 시장 도장) | ✅ **적용 완료(TitleOnboardV5)** — `assets/ui/opening-letter.webp` = PR #48 `715f63f` `docs/opening-art/letter.webp` 꽃 인장 제거본(720×900, 117,548B, blob `ef673e29…`). `.to-letter-paper` `aspect-ratio:4/5` + `center/100% 100%`, 글자는 안쪽 프레임(안쪽 선 x 44~674 · y 93~854, ✦ 꼭대기 성 그림 y≈98 아래) 안에만. **시장/MAYOR 도장 = CSS `.to-stamp`** (시은 님 확정: 빨간 `시장` 인장) — 지피 권장(PR #48 `id=239`): 중심 `(83.5%, 85.8%)` · 폭 `17%` · `translate(-50%,-50%) rotate(-9deg)` · 종이 380ms 뒤 **430ms** 찍힘(동작 줄이기면 즉시). 원 지름 75~92% → 오른쪽 안쪽 선(674→93.6%, 지피 표기 94%)과 원 여유 5.3~5.8px(340·282 폭), 회전 바운딩박스도 1.1~1.3px 안쪽 | 도장 문구·위치는 `css/title-onboarding.css` `.to-stamp` / `index.html` `.to-stamp span`, 문구는 HTML 그대로(KO `시장` / EN `MAYOR`) |
| 봉투 | CSS 봉투(`.to-envelope`) | `.to-envelope` background-image 로 교체 가능 (탭 영역·크기 유지) |
| 로딩 친칠라·집게 | `assets/dolls/mist_chinchilla.png` + 인라인 SVG 집게 | `index.html` 의 `.to-load-doll` src / `.to-claw` SVG |

## 4. 검증 방법

```bash
# 1) 예약어 102개 검증 — 이 컨테이너엔 node 가 없어 Python 재현으로 대체
#    shoot_title_onboarding.py 안 verify_reserved() 가 js/reserved-nicknames.js ↔ RESERVED_NICKNAMES_FINAL.md 대조(102·중복 0·문서 일치)와
#    브라우저 isReserved 전수(102개 · 대소문자/공백 변형 · 꼴초시은 허용) + cloud.js 가드 위치 정적 확인을 같이 한다
#    (node 가 있는 환경에서는 node scripts/test-reserved-nicknames.cjs 도 그대로 사용 가능)

# 2) 로컬 스크린샷 + 시나리오 검증 (Playwright, python)
LD_LIBRARY_PATH=/workspace/browserlibs/usr/lib/x86_64-linux-gnu python3 scripts/shoot_title_onboarding.py /workspace/screenshots/title_onboarding_v5
```

`shoot_title_onboarding.py` 가 확인하는 것 (2026-12-26 실측: 캡처 40장 · 오류 0 · 가로 넘침 0 · 겹침 전부 0 · 예약어 102 통과 · 임명장 원화 점검 5/5 통과):
- **390×844 KO**: 로딩 → 타이틀(비로그인) → Google 버튼 → 동의 기록이 없으면 동의 시트 먼저(`02b`) → 기존 계정 로그인 모달 → 회원가입 예약어 차단('시은' 차단·'꼴초시은' 통과)
  → 최초 동의(체크 누락·경계 연도 질문, 저장 기록에 `birthYear` 키 없음·`ageOk:true`) → 마이룸 → 임명장 봉투 → 개봉(도장 opacity 1) → 마을 지도 → 리나 첫 인사 → 인사 완료 → 재입장 시 반복 없음
  → 새로고침 후: Google 버튼 준비 중 안내(`02e`) → 게스트 한 번에 마이룸 직행
- **320×568 KO**: 타이틀 · 임명장 봉투/개봉 — 버튼·편지가 화면 안(잘림 0), 가로 넘침 0
- **390×844 EN**: 타이틀 · 동의(새 출생연도 미저장 문구 영어) · 봉투 · 임명장(영어 문구, 한글 잔존 0) · 리나 첫 인사(영어)
- **`대화 종료` 버튼 겹침 0** (`skip_overlap()`): 390 KO 첫 인사·390 EN 첫 인사·390 KO 튜토리얼 연결 후·320 KO 첫 인사·320 EN 첫 인사 — `.rt-skip` 이 HUD(`.game-hud`·프로필·코인·티켓·교환권·소리·메뉴)·말풍선·리나 그림과 겹치는 면적 0px², 화면 안
- **320×568 KO/EN 리나 첫 인사** (시나리오 G): 말풍선·버튼 배치와 겹침 0 (`18_320_ko_rina_greeting.png` · `19_320_en_rina_greeting.png`)
- **로그인 유지(기존 계정 `꼴초시은`, 튜토리얼 완료)**: 인사 배지 → 시작 → 마이룸, 임명장 없음, 닉네임·코인 유지, 첫 방문 배너 정상, 계정 전환/로그아웃 → 비로그인 타이틀
- **로그인 유지(신규 계정)**: 임명장 → 리나 첫 인사 → 기존 튜토리얼 `arrival` line 2 연결("아직 마을에 대해 잘 모르지? 내가 구경시켜 줄게!")
- **기존 게스트 세이브(놀이 기록 있음)**: 최초 동의 후 마이룸 → 임명장 없음, 코인 유지
- **H. 만 14세 미만(올해-10)**: 동의 시트에 "만 14세 미만은 계정을 만들 수 없어요" 안내 · 버튼 "게스트로 계속하기"(`20a`)
  → 저장 기록 `{v:2, privacy, terms, ageOk:false, checkedAt, checkedYear}` · **`birthYear` 키 없음** · `isAgeBlocked()` true · `isAgeOk()` false · `hasConsentRecord()` true
  → 게스트로 임명장·리나 인사까지 그대로 → 같은 해 재접속 시 동의 시트 없이 마이룸 직행(무한 루프 0)
  → 인게임 회원가입 모달 제출: `만 14세 미만은 계정을 만들 수 없어요. 게스트로 플레이해 주세요.` 표시(`20`) · `signup_player_with_privacy` RPC 0회 · 계정 미생성 · 폼 유지
- **I. 경계 연도(올해-14)**: 생일 전(`21a`) → `ageOk:false`(게스트만) / 생일 후(`21b`) → `ageOk:true` 통과 · 둘 다 `birthYear` 없음 · `checkedYear` = 올해
- **J. 문서 버전 불일치·구버전 기록**: `terms:'old-v0'` · `privacy:'old-v0'` · v1 기록(`birthYear` 포함) · 작년 `ageOk:false` 기록 → 모두 `hasConsentRecord()` false → 게스트 눌러도 동의 시트 재노출(`21c`) · v1 기록의 `birthYear`·`at` 은 읽는 즉시 저장에서 제거
- **K. 예약어 닉네임 변경**: 로그인 계정 `꼴초시은` 에서 `changeNickname('pw','시은')` → 차단(오류 메시지 · RPC 0회) · `changeNickname('pw','ADMIN')` → 대소문자 무시 차단 · `changeNickname('pw','꼴초시은')` → 예약어 오류 없이 `change_nickname` RPC 호출
- **L. 봉투 '나중에 볼게요'** (`23`~`25`): 닫으면 `deferred` true · `pending()`/`holdTour()` false · 첫 방문 배너 표시(`23`)
  → 봉투를 열기 전에는 마을로 나가도 리나 인사 없음 → 마이룸 재진입 시 봉투 재권유(`24`, `deferred` 해제) → 다시 '나중에' → 재진입 → 봉투 열기 → 마을로 나가면 리나 첫 인사(`25`) → `done` true
- **M. EN 만 14세 미만** (`22`·`22b`): Google 클릭 → OAuth 미호출(`__googleCalls` 0) · 영어 차단 토스트 · 동의 시트 아님 / 가입 폼 제출 → `Under 14 can't create an account. Please play as a guest.` · RPC 0회
- **N. 지난해 ageOk:false 재확인(연도 경계 · 모모 의견 2)** (`26`~`28`): `checkedYear=YEAR-1·ageOk:false` → `isAgeBlocked()` false · `needsAgeRecheck()` true · `isAgeOk()` false · `hasConsentRecord()` false
  → Google 버튼: OAuth 0회 · 올해 재확인 안내 토스트 · 틀린 '만 14세 미만' 미노출 · 동의 시트 재오픈(`26`) → 취소 후 게스트도 시트 재노출 → 2002년생 동의 → 마이룸 · 올해 `ageOk:true`
  → 인게임 회원가입 모달(작년 기록 유지): `signup_player_with_privacy` RPC 0회 · 가입 모달 닫힘 · 재확인 안내 토스트·폼 오류 · 타이틀 동의 시트 재오픈(`27`) → 동의 후 마이룸 복귀
  → EN: 재확인 안내 토스트·폼 오류 영어(`28`) / 올해 `ageOk:false`: 기존과 동일하게 `만 14세 미만` 차단 토스트 · OAuth 0회 · `needsAgeRecheck()` false
- **예약어 102개**: 필수 52 + 레어 50 = 102 · 중복 0 · `RESERVED_NICKNAMES_FINAL.md` 와 102개 전부 일치 · 브라우저 `isReserved` 로 102개 전수 차단(대문자·앞뒤 공백 변형 포함) · `꼴초시은`·`햇빛`·`미미`·`레몬`·`시온` 등 허용 · `ClawCloud.isReservedNickname` 대조
- **정적 확인**: `signup()` 첫 줄 `ageBlockedError()` · 가입 폼 `ageBlockedError()` · `ageRecheckError()` 가 `signup()`·가입 폼에 연결 · `isAgeBlocked()` 가 `checkedYear === currentYear()` 확인 · `needsAgeRecheck()` 존재 · `login()` 안에는 연령·예약어 검사 없음 · `changeNickname()`·닉네임 변경 폼 예약어 검사 · `birthYear` 저장 없음 · `startGoogle()` 가드가 플래그보다 먼저 · `NpcDialogue.show failed` warn · `claw:opening-deferred`
- **O. 임명장 원화 `letter.webp` (TitleOnboardV5 — 390 KO `04` · 390 EN `10` · 320 KO `08` · 320 EN `29` · 동작 줄이기 `30`)**: `letter_art_check()` 가 화면마다 확인 — ① 배경 `assets/ui/opening-letter.webp` 로드 성공(`naturalWidth 720` · `naturalHeight 900` · 4xx 0) ② 꽃 인장 잔재 0 — 원화를 캔버스에 그려 인장 자리(554~670 × 710~838, 오른쪽 안쪽 선·모서리 장식 제외)와 안쪽 프레임(70~670 × 115~838)의 붉은 잉크 픽셀 0 ③ 도장 위치 — 회전 전 레이아웃 박스 중심 `(83.5%, 85.8%)`(측정 83.45~83.53 / 85.80~85.88) · 폭 `17%`(17.05~17.06%) ④ 오른쪽 안쪽 선과 겹침 0 — 원 오른쪽 여유 5.28px@390 · 4.6px@320(안쪽 선 `674/720 = 93.6%`, 지피 표기 `94%` 기준으로도 여유), 회전 사각 바운딩박스도 1.32px@390 · 1.1px@320 안쪽, 스크린샷에서 잡힌 빨간 도장 잉크의 오른쪽 끝은 선보다 5.78px@390 · 5.3px@320 왼쪽(선을 넘는 픽셀 0) ⑤ 본문(h2·두 문단·서명) 실제 글자 범위가 안쪽 프레임 안(왼쪽·오른쪽·위·아래 여유 전부 양수) · h2 가 꼭대기 성 그림(y≈98) 아래 · 도장과 서명/본문 겹침 0 · 종이 넘침 0 · 인장 글자가 안쪽 원을 넘지 않음(시장 31.78px < 38px@390 · 25.18px < 30px@320 · MAYOR 33.32px < 41px@390 · 29.98px < 33px@320)
- **P. 동작 줄이기 (`30_390_ko_letter_reduced_motion.png`)**: `prefers-reduced-motion: reduce` 에서 봉투를 누르고 80ms 만에 `is-stamped` · 도장 opacity 1 (430ms 대기 없음) · 도장·종이 `animationName: none` · 종이 opacity 1
- **정적 확인 (V5 추가)**: `css/title-onboarding.css?v=TitleOnboardV5` · `js/title-onboarding.js?v=TitleOnboardV5` (V3/V4 옛 참조 없음, `cloud.js`·`i18n-en.js` V4 유지) · `assets/ui/opening-letter.webp` 존재 · CSS `url(../assets/ui/opening-letter.webp)` · `aspect-ratio: 4 / 5` · `left: 83.5%; top: 85.8%` · `width: 17%; aspect-ratio: 1 / 1` · `container-type: inline-size` · `LOAD_IMAGES` 에 `opening-letter.webp` · JS `matchMedia('(prefers-reduced-motion: reduce)')` 즉시 표시
- 모든 캡처에서 `scrollWidth <= innerWidth` (넘침 0) · 콘솔 error · pageerror · 로컬 4xx = 0 (외부 supabase CDN 은 테스트에서 빈 스크립트로 대체)

## 5. 시은 님 복귀 후 확인·승인 필요

1. **⚠️ 병합 전 이용약관 확정·버전 상향 필요**: 이용약관 문서가 아직 없는데 동의 체크가 필수이고 기록의 `terms` 에는 `terms-draft-v1` 이 남는다(모모 검토 필수 2).
   이번 수정은 코드의 **버전 비교**(`hasConsentRecord()` 가 `v`·`privacy`·`terms` 모두 비교)만 넣었고, 약관 문구는 만들지 않았다.
   시은 님이 약관을 확정하면 `js/title-onboarding.js` 의 `TERMS_VERSION` 을 새 버전 문자열로 올리고(그러면 전원 재동의), "보기" 링크 슬롯을 실제 문서로 연결해야 병합할 수 있다.
2. **Google OAuth**: Google Cloud OAuth 클라이언트 ID 발급(2026-12-30 예정) → Supabase Auth Google provider 설정 → `GOOGLE_AUTH_ENABLED = true`, `ClawCloud.signInWithGoogle()` 연결.
   `startGoogle()` 의 동의·연령 게이트(동의 시트 먼저 → `isAgeOk()` 통과 → OAuth)는 이미 박혀 있고, 플래그 ON 실연결 후 실기기 확인이 필요하다.
3. **PR #38 개인정보처리방침 미확정 6곳**: 초안 문구를 확정하지 않았다. 동의 시트의 개인정보처리방침 링크는 `privacy.html`, 이용약관 "보기"는 준비 중 슬롯.
4. **예약어 SQL 적용**: `docs/onboarding/reserved_nicknames_rpc_draft.sql` 검토 → 운영 DB 적용 여부·관리자/시은 님 우회 화이트리스트 여부 결정 (미적용 상태에서도 클라이언트 차단은 동작).
5. **`main` 병합**: 이 브랜치는 `main` 무변경. 검수 후 병합 승인.
6. **지피 원화(PR #48 `gipi/opening-art-v1`)**: `town.webp` 는 `assets/ui/title-town.webp` 로 적용 완료. `letter.webp` 는 꽃 인장 제거본(`715f63f`, AI 사무실 `id=239`)을 `assets/ui/opening-letter.webp` 로 가져와 적용 완료(TitleOnboardV5 — 빨간 `시장`/`MAYOR` CSS 도장을 지피 권장 좌표·타이밍으로 연결). PR #48 은 건드리지 않았고 병합·배포 보류(draft).
7. **모모가 시은 님께 물은 추가 결정** (이번 코드 변경에서 임의로 정하지 않음): ① 로그인 유지 기존 계정도 최초 1회 동의 시트를 거칠지(현재는 게스트 첫 시작 기준) ② 게스트 동의 후 가입 모달에서 개인정보 동의를 또 받는 이중 동의 정리.
8. **범위 밖(다음 단계 후보)**: 게스트도 리나 투어 전체를 보게 하는 것(현재 `ResidentTour.active()` 는 계정 필요), 가입 폼에서 비번·복구코드 분리, '오늘의 할 일 3', 파코·에단 투어 날짜 분산.
