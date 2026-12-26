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
- **기존 계정 로그인** 링크는 기존 `ClawCloud.open('login')` 모달(로그인·회원가입·비밀번호 찾기 100% 호환)을 연다.
- **초대 링크 `?room=닉네임` · 계정 삭제 `?account=delete` · 디버그 스위치 `?to=off`** 에서는 기존 직행 흐름을 유지한다.
- **Google 버튼**: `GOOGLE_AUTH_ENABLED = false` (js/title-onboarding.js 상단). 클릭 시 준비 중 안내만 띄운다.
  OAuth 클라이언트 ID 발급(2026-12-30 예정) 후 `ClawCloud.signInWithGoogle()` 을 만들어 `startGoogle()` 에서 호출하면 된다.
- **동의 기록**: `ClawTown.storage` 의 `onboardingConsentV1` (기기 기록).
  `{ v, birthYear, ageOk, privacy:'claw-privacy-v1', terms:'terms-draft-v1', at }` — 출생연도는 서버로 보내지 않는다.
  만 14세 미만은 계정 가입만 제한하고 게스트 플레이는 그대로 허용(PR #38 초안과 같은 규칙).
  **이용약관 문서는 아직 없다** → 링크는 슬롯(버튼 "보기" → 준비 중 안내), 문구를 임의로 만들지 않았다.
- **오프닝 기록**: `ClawTown.storage` 의 `openingV1:<accountId|guest>` —
  서버 `state.game` 화이트리스트에 새 키를 넣지 않기 위한 기기 기록(운영 DB 무변경).
  게스트로 인사까지 마친 뒤 가입하면 계정 쪽으로 기록을 옮겨 같은 오프닝을 반복하지 않는다.
  (다른 기기에서 같은 신규 계정으로 로그인하면 그 기기에서는 임명장을 한 번 더 볼 수 있다 — V1.1 에서 서버 state 키로 옮길 후보.)

## 2. 변경 파일

| 파일 | 내용 |
|---|---|
| `index.html` | `#screen-loading` · `#screen-title` · `#openingOverlay` 마크업 추가, `body.to-boot`, 마이룸 정적 `active` 제거, `css/title-onboarding.css` · `js/reserved-nicknames.js` · `js/title-onboarding.js` 연결, 캐시버스터 `TitleOnboardV2`(타이틀·리나 CSS/JS) — **`.to-title-art`/`.to-arcade` 자리표시 img 제거** (town.webp 와 뽑기방 이중 노출 방지) |
| `css/title-onboarding.css` **(신규)** | 로딩·타이틀·동의 시트·임명장 봉투/종이/도장 CSS, 작은 화면(320×568)·`prefers-reduced-motion` 대응. `.to-title-bg` = `assets/ui/title-town.webp` `50% 50% / cover` + 화이트 워시(상단 .88/.46/0@37%, 하단 0@57%/.34@76%/.74@100%), `.to-title-bottom { margin-top:auto }` |
| `js/title-onboarding.js` **(신규)** | 로딩 진행률(실측) · 타이틀 상태 전환 · 최초 동의 · 임명장 오프닝 · 리나 첫 인사 · `window.ClawTitleOnboarding` / `window.ClawOpening` 공개. `LOAD_IMAGES` 를 `title-town.webp` 로 교체 |
| `assets/ui/title-town.webp` **(신규)** | PR #48 `89ef2a33` `docs/opening-art/town.webp` 그대로 (720×1280, 137,788B, git blob `4c1d42cdd48a1b59b1d980887457a3621a38c2df`) |
| `js/reserved-nicknames.js` **(신규)** | 예약어·레어닉 102개 목록(필수 52 + 레어 50), `isReserved()` 완전 일치(대소문자 무시) — 브라우저·Node 공용 |
| `js/game.js` | `init()` 에서 온보딩이 부팅을 맡으면 `showScreen('myroom')` 대신 `ClawTitleOnboarding.boot()`; 첫 방문 배너 차단 + `claw:opening-done` 재예약 |
| `js/cloud.js` | `signup()`·가입 폼·`changeNickname()`·닉네임 변경 폼에 예약어 차단, `logout`·`isReservedNickname` 공개. **`login()`·저장 경로는 그대로** |
| `js/resident-tour.js` | `active()` 에 오프닝 대기 중이면 비켜 두는 `ClawOpening.holdTour()` 추가, 로딩/타이틀 화면 제외, `kick()` 공개. 말풍선 높이를 `--rt-talk-h` 로 알려 주는 `ResizeObserver` 추가 |
| `css/resident-tour.css` | 대화 말풍선이 떠 있을 때(`#residentTour:has(.rt-talk:not([hidden])):not(.rt-feature) .rt-skip`) `대화 종료`/`건너뛰기` 버튼을 말풍선 오른쪽 위 모서리 위 12px 로 — 상단 HUD 재화 칩과 겹침 0. 조작 안내(`focus` 링) 때는 기존 자리 그대로 |
| `js/town-guide.js` | `maybeOpen()` 에 오프닝 대기 중 차단 |
| `js/i18n-en.js` | `titleOnboarding` 구역 — 로딩 팁·타이틀·동의·임명장·리나 첫 인사·예약어 오류 KO/EN 쌍 |
| `docs/onboarding/reserved_nicknames_rpc_draft.sql` **(신규)** | 서버 우회 방지 SQL **초안** (목록 표 102 + `is_reserved_nickname` + `players` 트리거). **운영 DB 미실행** |
| `scripts/test-reserved-nicknames.cjs` **(신규)** | Node 단위 검증 |
| `scripts/shoot_title_onboarding.py` **(신규)** | Playwright 로컬 스크린샷 + 자동 검증. `skip_overlap()` 로 `대화 종료` 버튼 겹침(390/320 KO/EN, 튜토리얼 연결 후) 측정, 320 KO/EN 리나 인사 시나리오 G 추가, 기본 출력 `title_onboarding_v2` |

## 3. 지피 원화 교체 슬롯 (타이틀 배경 `town.webp` 적용 완료 · 나머지는 기존 에셋 자리표시)

| 자리 | 지금 상태 | 원화 오면 갈아 끼울 곳 |
|---|---|---|
| 타이틀 배경(720×1280 세로 풀블리드, 상단 25% 로고 여백·하단 30% 버튼 여백, 중앙 분홍 뽑기방·멀리 성) | ✅ **적용 완료** — `assets/ui/title-town.webp`(PR #48 `town.webp` 원본, 137,788B) `.to-title-bg` `50% 50% / cover` (390은 좌우 각 8.9% 크롭, 320은 무크롭). 자리표시 `town-bg-day.jpg`·`arcade.webp`·`.to-title-art` 제거 | 새 원화가 오면 `css/title-onboarding.css` `.to-title-bg` 의 url/position/cover 만 교체 |
| 타이틀 로고 | 텍스트 `.to-logo-main`("클로 타운") | `.to-logo-main` 을 이미지 배경으로 바꾸거나 `<img>` 로 교체 (KO/EN 겸용이면 텍스트 유지 권장) |
| 임명장 카드 프레임(공문 + 시장 도장) | ⏳ **CSS 종이(`.to-letter-paper`) + CSS 도장(`.to-stamp` "시장") 유지** — 시은 님이 빨간 `시장` 인장 확정. PR #48 `letter.webp` 는 우하단 꽃 인장이 있어 CSS 도장과 이중으로 겹치므로 보류, 지피에게 **꽃 인장(554,723–683,843) 뺀 `letter.webp`** 를 AI 사무실 `id=228` 로 요청함 | 인장 제거본이 오면 `.to-letter-paper` 를 `aspect-ratio:4/5; padding:0; background:url(...) center/100% 100%` 로 바꾸고 `.to-stamp` 를 꽃 인장 자리(중심 85.9%/87.0%, 61px@340·50px@282)로 옮기거나 CSS 도장을 제거. 문구는 HTML 그대로(KO/EN 분리) |
| 봉투 | CSS 봉투(`.to-envelope`) | `.to-envelope` background-image 로 교체 가능 (탭 영역·크기 유지) |
| 로딩 친칠라·집게 | `assets/dolls/mist_chinchilla.png` + 인라인 SVG 집게 | `index.html` 의 `.to-load-doll` src / `.to-claw` SVG |

## 4. 검증 방법

```bash
# 1) 예약어 102개 Node 검증 (개수·중복 0·문서 대조·꼴초시은 허용·시온/라라/admin/ADMIN 차단·cloud.js 가드 위치)
node scripts/test-reserved-nicknames.cjs

# 2) 로컬 스크린샷 + 시나리오 검증 (Playwright, python)
python3 scripts/shoot_title_onboarding.py /workspace/screenshots/title_onboarding_v2
# (이 컨테이너에 libnspr4 등이 없으면: LD_LIBRARY_PATH=/workspace/browserlibs/usr/lib/x86_64-linux-gnu python3 … · node 가 없으면 브라우저로 같은 항목을 확인)
```

`shoot_title_onboarding.py` 가 확인하는 것:
- **390×844 KO**: 로딩 → 타이틀(비로그인) → Google 준비 중 안내 → 기존 계정 로그인 모달 → 회원가입 예약어 차단('시은' 차단·'꼴초시은' 통과)
  → 최초 동의(체크 누락·경계 연도 질문) → 마이룸 → 임명장 봉투 → 개봉(도장 opacity 1) → 마을 지도 → 리나 첫 인사 → 인사 완료 → 재입장 시 반복 없음 → 새로고침 후 게스트 한 번에 마이룸 직행
- **320×568 KO**: 타이틀 · 임명장 봉투/개봉 — 버튼·편지가 화면 안(잘림 0), 가로 넘침 0
- **390×844 EN**: 타이틀 · 동의 · 봉투 · 임명장(영어 문구, 한글 잔존 0) · 리나 첫 인사(영어)
- **`대화 종료` 버튼 겹침 0** (`skip_overlap()`): 390 KO 첫 인사·390 EN 첫 인사·390 KO 튜토리얼 연결 후·320 KO 첫 인사·320 EN 첫 인사 — `.rt-skip` 이 HUD(`.game-hud`·프로필·코인·티켓·교환권·소리·메뉴)·말풍선·리나 그림과 겹치는 면적 0px², 화면 안
- **320×568 KO/EN 리나 첫 인사** (시나리오 G): 말풍선·버튼 배치와 겹침 0 (`18_320_ko_rina_greeting.png` · `19_320_en_rina_greeting.png`)
- **로그인 유지(기존 계정 `꼴초시은`, 튜토리얼 완료)**: 인사 배지 → 시작 → 마이룸, 임명장 없음, 닉네임·코인 유지, 첫 방문 배너 정상, 계정 전환/로그아웃 → 비로그인 타이틀
- **로그인 유지(신규 계정)**: 임명장 → 리나 첫 인사 → 기존 튜토리얼 `arrival` line 2 연결("아직 마을에 대해 잘 모르지? 내가 구경시켜 줄게!")
- **기존 게스트 세이브(놀이 기록 있음)**: 최초 동의 후 마이룸 → 임명장 없음, 코인 유지
- 콘솔 error · pageerror · 로컬 4xx = 0 (외부 supabase CDN 은 테스트에서 빈 스크립트로 대체)

## 5. 시은 님 복귀 후 확인·승인 필요

1. **Google OAuth**: Google Cloud OAuth 클라이언트 ID 발급(2026-12-30 예정) → Supabase Auth Google provider 설정 → `GOOGLE_AUTH_ENABLED = true`, `ClawCloud.signInWithGoogle()` 연결.
2. **PR #38 개인정보처리방침 미확정 6곳** + **이용약관 문서**: 초안 문구를 확정하지 않았다. 동의 시트의 개인정보처리방침 링크는 `privacy.html`, 이용약관 "보기"는 준비 중 슬롯.
3. **예약어 SQL 적용**: `docs/onboarding/reserved_nicknames_rpc_draft.sql` 검토 → 운영 DB 적용 여부·관리자/시은 님 우회 화이트리스트 여부 결정 (미적용 상태에서도 클라이언트 차단은 동작).
4. **`main` 병합**: 이 브랜치는 `main` 무변경. 검수 후 병합 승인.
5. **지피 원화(PR #48 `gipi/opening-art-v1`)**: `town.webp` 는 `assets/ui/title-town.webp` 로 적용 완료. `letter.webp` 는 우하단 꽃 인장과 CSS `시장` 도장의 이중 겹침 때문에 **꽃 인장 제거본 대기**(AI 사무실 `id=228` 요청). PR #48 은 건드리지 않았다.
6. **범위 밖(다음 단계 후보)**: 게스트도 리나 투어 전체를 보게 하는 것(현재 `ResidentTour.active()` 는 계정 필요), 가입 폼에서 비번·복구코드 분리, '오늘의 할 일 3', 파코·에단 투어 날짜 분산.
