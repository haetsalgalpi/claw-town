# 🐾 단짝 인형 마실 V1

다른 마을에 사는 유저의 **'나의 단짝' 인형 3~5마리**가 마을 지도(`#screen-map`)에 **놀러 와 천천히 산책**하는 비동기 연출입니다.
인형을 누르면 작은 카드가 열리고 **마이룸 구경하기**(기존 방문 함수) · **🚩 신고**(PR #38 연동 지점) 를 씁니다.

- **신규 원화 0장** — 기존 `assets/dolls/*.png` 만 재사용
- **DB 마이그레이션 · RPC 추가 · 쓰기 0건** — 기존 공개 읽기 RPC 만 호출
- **브랜치** `feat/doll-visit-v1` (base `main` `d98c3907…`) · Draft PR

---

## 1. V1 범위

| 한다 | 하지 않는다 (V2+) |
| --- | --- |
| 공개 랭킹에서 다른 유저 최대 5명 랜덤 샘플링 → 각자의 단짝 인형이 마을 길을 천천히 산책 | 외출 타이머 · 돌아오기 이벤트 |
| 인형 아래 아주 작은 닉네임 태그 | 내 단짝이 다른 마을로 나가는 연출 · 엽서 |
| 인형 탭 → 작은 카드(인형 이미지 · 인형 이름 · `{닉네임}님 마을에서 놀러 왔어요!` · 한 줄 소개 · 버튼 2개) | 선물 · 실시간 만남 · 채팅 · 거래 |
| `마이룸 구경하기` → `ClawCloud.visitMyRoom(nick, {returnScreen:'map'})` | 인간형 SD 아바타(새 원화) |
| `🚩 신고` → 준비 중 안내 토스트만(RPC 0건) | 실제 접수(`report_player`) — PR #38 이 라이브 DB에 적용된 뒤 |
| 설정 시트의 `🐾 마을 손님` ON/OFF (기기 저장) | 서버 동기화 설정 |

0명 · API 오류 · 오프라인일 때는 **아무 오류 없이 조용히 숨김**(가짜 닉네임을 운영 데이터처럼 꾸며 넣지 않음).

---

## 2. 파일과 구조

| 파일 | 내용 |
| --- | --- |
| `js/doll-visit.js` (신규) | 레이어 · 공개 데이터 읽기 · 샘플링 · 산책 루프 · 카드 · 토글. 전역 `window.ClawDollVisit` 노출 |
| `css/doll-visit.css` (신규) | 레이어 · 인형 · 닉네임 태그 · 카드 · 토글 표시 · `prefers-reduced-motion` |
| `index.html` | ① `css/doll-visit.css?v=DollVisit1` 링크 ② 설정 시트(`#settingsSheet .sheet-grid`)에 `#dvToggle` 버튼 ③ `js/doll-visit.js?v=DollVisit1` 스크립트(맨 끝, `village-effects.js` 뒤) |
| `js/i18n-en.js` | 맨 끝에 `"dollVisit1"` 구역(영어 문구 10줄) 추가 |
| `scripts/check_doll_visit_v1.py` (신규) | 로컬 Playwright 검증(모의 Supabase 응답) |

### DOM · 레이어

```
#screen-map .atlas (aspect 1:3 · container-type:inline-size → 1cqw = atlas 가로 1%)
├─ .village-art            배경(계절) + 건물 이미지          (auto)
├─ button.map-pin × 8      건물 버튼 + 이름표 span           z-index 2
├─ canvas[data-fx]         꽃잎·눈·물결 연출                 z-index 1
└─ #dollVisitLayer.dv-layer (js/doll-visit.js 가 append)
   ├─ button.dv-doll × N   인형 이미지(13cqw) + 닉네임 태그   pointer-events:auto
   └─ .dv-pop              인형을 누르면 열리는 작은 카드      pointer-events:auto
```

- `.dv-layer` 는 `position:absolute; inset:0; pointer-events:none; z-index:2` — **건물 버튼(z-index 2)보다 뒤 DOM 이라 인형만 탭을 받고, 나머지 영역은 그대로 통과**.
- 상단 배너(`#screen-map .map-top`) · 하단 전광판(`#screen-map .map-bottom`)은 `z-index:3` 이라 인형은 그 **아래로 지나간다**(가리지 않음).
- 다른 화면(뽑기방 · 광산 · 식당 알바 · 샌드위치 · 접시 · 정원 등)은 `.screen{display:none}` 이라 레이어도 함께 숨는다.
- **튜토리얼/모달 차단** — CSS:

  ```css
  body:has(.modal.on) .dv-layer,
  body:has(dialog[open]) .dv-layer,
  body:has(#residentTour:not([hidden])) .dv-layer{ visibility:hidden; pointer-events:none; }
  ```

  + JS 가드: `overlayOpen()` 이면 카드를 열지 않는다.

### 산책 구역 (`LANES` in `js/doll-visit.js`)

무대(aspect 1:3)의 % 좌표. 세로 1% = 가로 3% 로 거리 계산. 길이는 "무대 가로폭 %" 기준.

| id | 구역 | 좌표 범위 | 길이 | 쓰는 손님 |
| --- | --- | --- | ---: | --- |
| `plaza` | 상점 앞 벽돌 광장 (상점 간판 **아래**) | x 40.9~49.8 · y 49.9~50.2 | ≈ 9 | 1번째 |
| `road` | 광장 → 공방 왼편 → 분수(명예의 전당) 옆 → 다리 | x 16~56 · y 51.4~77.3 | ≈ 62 | 2번째 · 5번째 |
| `field` | 분수 오른편 울타리 아래 눈밭 | x 54~85 · y 66.3~67 | ≈ 31 | 3번째 |
| `lower` | 다리 밑 오솔길 → 광산 왼편 → 아래쪽 | x 23~39.5 · y 77.4~93 | ≈ 49 | 4번째 |

- 속도 1.5~2.4 (무대 가로폭 %/초) — 390px 기준 초당 6~9px 로 천천히. 끝에 닿으면 1.4~4초 **머물렀다** 돌아서고, 가다가도 가끔(≈1.2%/프레임) 0.9~2.5초 멈춘다.
- 좌우로 갈 때는 그림만 좌우 반전(`.is-left img{scaleX(-1)}`), 발밑에 옅은 접지 그림자.
- **겹침 0 검증** — 인형(폭 약 13cqw × 높이 13cqw + 태그)이 `.map-pin span`(건물 이름표) · `.game-hud` · `.game-dock` · 상단 배너와 겹치지 않도록 레인을 잡았고, 390/320·KO/EN 에서 실측 최대 겹침 **0px²**.
- `prefers-reduced-motion: reduce` → rAF 루프를 돌리지 않고 **자리에 서 있기만** 한다(걷기·둥실 애니메이션 없음). 탭·카드는 그대로 동작.
- 탭한 인형은 카드가 열려 있는 동안 **멈춰서** 말을 건다(다른 인형은 계속 산책). 같은 인형을 다시 누르거나 바깥을 누르면 닫힌다.

### 카드(`.dv-pop`)

```
[인형 썸네일]  인형 이름
              {닉네임}님 마을에서 놀러 왔어요!
┌──────────────────────────────────────────┐
│ 한 줄 소개 (있을 때만, 60자 제한 · 2줄) │
└──────────────────────────────────────────┘
[ 마이룸 구경하기 ]  [ 🚩 신고 ]        (×)
```

- 위치 — 인형 바로 **위**(`.dv-pop`), 위가 좁으면(앱 배너·화면 위쪽) **아래**로 뒤집고, 둘 다 좁으면 안전 구역 안으로 클램프한다. 상단 배너·하단 전광판과의 겹침 0(390/320 실측).
- 말꼬리(`::after`)는 인형 쪽을 가리킨다(`--tail`).
- `닉네임`·`한 줄 소개` 는 **`textContent` 로만** 넣고 `data-i18n-skip` 을 붙여 번역기가 건드리지 않게 했다(사용자가 쓴 글).
- `한 줄 소개` 는 제어문자 제거 · 공백 접기 · 60자 절단(`…`) 후 표시한다.
- 닫기: `×` · 바깥 탭 · `Esc` · 화면 전환 · 토글 OFF.

---

## 3. 데이터 출처 (모두 기존 공개 읽기 RPC)

```
① get_level_ranking({ p_limit: 100 })                     ← 공개 랭킹 (닉네임 목록)
   └ 실패/빈 목록이면 get_rankings({ p_kind: 'dex' }) 폴백 (dex·coins·likes·dolls·alba·potato·mine·awaken 목록의 nickname)
② 후보 정리 — 본인(normNick 비교) · '클로타운 시장' 제외 · 중복 제거 · 24자 초과 닉네임 제외 · Fisher–Yates 랜덤
③ 최대 24명(12명씩 두 묶음) → get_public_myroom({ p_nickname, p_viewer_nickname }) 병렬 조회
④ 유저별 단짝 인형 — myroom.partner  →  없으면 myroom.plush 의 진열된 인형 중 첫 유효 id
⑤ 유효성 — ClawTown.game.dollById(id) 존재 · def.img 가 assets/dolls/*.png · 오픈 전 시즌 인형 아님(기존 dollHidden 규칙과 동일) · new Image() 로 실제 로드 확인
⑥ 앞에서부터 최대 5명 채택 (없으면 조용히 숨김)
```

- 인형 이미지가 정말 있는지는 id 존재만이 아니라 **`new Image()` 로 실제 로딩**까지 확인한다(`verifyImage`).
- 10분이 지나 다시 마을에 들어올 때 · 본인 닉네임이 바뀌었을 때 다시 뽑는다(`STALE_MS = 10분`, 캐시는 메모리만).
- **실제 공개 데이터 스키마의 한계**: `get_level_ranking`·`get_rankings` 응답에는 유저의 **대표/단짝 인형 id 나 한 줄 소개가 없다**. 그래서 후보 닉네임마다 `get_public_myroom` 을 따로 불러 `myroom.partner`·`myroom.intro` 를 읽는다(현재 실데이터 7명 기준 후보 6명 → 호출 6회). 유저 수가 많아지면 이 N회 호출을 줄일 서버 RPC(예: 랭킹 행에 `partner_doll`·`intro` 포함)가 V2 후보.
- 페이지를 떠나거나 `document.hidden` 이면 rAF 루프를 멈춘다. 데이터 요청은 **마을(`map`) 화면을 처음 열 때 1회**만 한다.

### 폴백

| 상황 | 결과 |
| --- | --- |
| 후보 0명 / 모두 제외됨 | `#dollVisitLayer[hidden]` · 콘솔 오류 0 · 토스트 없음 |
| `get_level_ranking` 오류 | `get_rankings` 폴백 → 그것도 실패하면 조용히 숨김 |
| `get_public_myroom` 오류 · 이미지 로드 실패 | 그 후보만 건너뜀 (0명이면 숨김) |
| 오프라인(`supabase` 없음) | `rpc*` 가 `{ok:false}` 반환 → 조용히 숨김 |

---

## 4. 카드 버튼

### 마이룸 구경하기

기존 함수를 그대로 쓴다 — `ClawCloud.visitMyRoom(nickname, { returnScreen: 'map' })` (`js/cloud.js` 의 `showRoom`).
- 돌아오기(`#mrVisitBack`) 라벨은 기존 `cloud.js` 가 `← 내 방으로` 로 덮어쓰는데, 마을에서 들어온 경우에 한해 `claw:screen` 리스너에서 **`← 마을로`** 로 바꿔 준다(EN `← Back to town`). `cloud.js` 는 수정하지 않았다.
- 돌아오면 `screen-map` 이 다시 활성화되고 레이어·산책이 이어서 돈다.

### 🚩 신고 — PR #38 연동 지점

지금은 **접수 0건**: 클릭하면 안내 토스트만 띄운다.

```
🚩 신고 기능은 준비 중이에요 · 지금은 운영자 메일(haetsalgalpi@gmail.com)로 알려 주세요
```

PR #38(`feat/privacy-age-gate-draft`, head `aa598c3`)의 초안과 **같은 문구·같은 번역**을 쓰며, 라이브 DB 에는 `report_player` RPC 가 아직 없다(RPC 호출 0건 · 실측).

> **연동 지점** — `js/doll-visit.js` `onReport()` 주석
> ```
> supabase/migrations/2026-12-22_player_reports_draft.sql  (PR #38 초안)
>   report_player(p_player_id, p_secret, p_target_nickname, p_reason, p_detail, p_context)
> ```
> PR #38 이 라이브에 적용되면 `onReport()` 에서 토스트 대신
> `ClawCloud.rpc('report_player', { p_player_id: me.id, p_secret: me.token, p_target_nickname: v.nickname, p_reason: '…', p_detail: null, p_context: 'town_visit' })`
> 를 부르면 된다(사유 선택 UI·응답 처리·`p_context` 값 `'town_visit'` 은 PR #38 병합 때 함께 확정).

---

## 5. ON/OFF · 간섭 방지

- **설정 시트(☰ 게임 메뉴) → `🐾 마을 손님` 버튼** 하나만 추가했다(`#dvToggle`, `aria-pressed`).
  - `localStorage['clawtown_doll_visit_v1']` = `'on'`(기본) | `'off'` — 기기 설정(로그아웃해도 유지, 계정 동기화 없음).
  - 끄면 레이어를 비우고 rAF 루프를 멈추며 다음부터는 데이터 요청도 하지 않는다. 다시 켜면 마을 화면이면 바로 다시 뽑는다.
  - 켜짐/꺼짐은 `aria-pressed` + 흐림/취소선으로만 표시(기존 버튼 스타일 그대로).
- `aria-label` 이 바뀌지 않는 고정 문구(`마을 손님`)라 i18n 속성 캐시와 충돌하지 않는다(`#btnBgm` 과 같은 방식).
- 배너·탭바·건물 버튼 가림 — 레인을 **바닥·길 위로만** 잡았고 실측 겹침 0. 인형은 배너·전광판 **아래로** 지나간다.
- 큰 글씨(OS 글자 확대)·가로 화면·태블릿은 이번 검증 범위 밖(아래 미검증 항목).

---

## 6. i18n (`js/i18n-en.js` → `"dollVisit1"`)

| 한국어 원문 | English |
| --- | --- |
| `{0}님 마을에서 놀러 왔어요!` | `Visiting from {0}'s town!` |
| `{0}님 마을에서 놀러 온 단짝 인형 — 눌러서 인사하기` | `A buddy visiting from {0}'s town — tap to say hi` |
| `다른 마을에서 놀러 온 단짝 인형` | `Buddy dolls visiting from other towns` |
| `놀러 온 친구에게 인사` | `Say hi to a visiting friend` |
| `마이룸 구경하기` | `Visit their room` |
| `🚩 신고` | `🚩 Report` |
| `이 친구 신고` | `Report this friend` |
| `🚩 신고 기능은 준비 중이에요 · 지금은 운영자 메일(haetsalgalpi@gmail.com)로 알려 주세요` | `🚩 Reporting is coming soon · For now, please let us know at haetsalgalpi@gmail.com` |
| `마을 손님` | `Town visitors` |
| `← 마을로` | `← Back to town` |

- 인형 이름은 기존 사전(인형 이름 번역)을 그대로 탄다(`소원별 토끼` → `Wish Star Bunny`).
- 닉네임·한 줄 소개는 `data-i18n-skip` 으로 번역 제외.

---

## 7. 검증 (로컬 Playwright · 모의 Supabase · 운영 DB 미호출)

`scripts/check_doll_visit_v1.py` — `window.supabase` 를 모의 객체로 바꿔 끼우고 외부 요청(CDN)은 빈 응답으로 막는다.
최종 실행 결과 **9/9 시나리오 PASS**.

| 시나리오 | 확인 내용 |
| --- | --- |
| `390_ko` / `320_ko` / `390_en` (목 유저 8명 중 유효 5명 + 본인 + 운영자 + 없는 인형) | 5마리 표시(3~5) · 본인/운영자/유효하지 않은 유저 제외 · 이미지 로드 · 2.2초 뒤 이동 · 닉네임 태그·카드 문구(이미지·이름·`{닉}님 마을에서 놀러 왔어요!`·소개) · 카드 열림 동안 해당 인형 정지 · `🚩 신고` 토스트 + **RPC 호출 0건** · `마이룸 구경하기` → `screen-myroom-visit` + 제목에 닉네임 + 뒤로 `← 마을로` → `screen-map` 복귀 · 핀(뽑기방) 탭 정상 · 모달 열면 레이어 `visibility:hidden` · 설정 토글 OFF/ON · 가로 넘침 0(`scrollWidth == innerWidth`) · 레이어 z-index < 배너/전광판 · 인형↔이름표 겹침 0px² · 배너 겹침 0px² · HUD/탭바 겹침 0px² · 첫 화면 보이는 인형 ≥ 3 |
| `390_ko` reduced-motion | 인형 5마리 표시 · 2.2초 뒤 **이동 0** |
| `xss` | 닉네임 `별<b>x</b>` · 소개 `<img onerror>` / `<b>` / `<script>` → 태그 요소 0개 · 원문 그대로 `textContent` · `window.__xss` 0 · 60자 절단 · `partner` 없는 유저는 진열 인형(`wish_star_queen`) 폴백 |
| `zero` (랭킹 0명) / `error` (랭킹·룸 RPC 오류) | 레이어 숨김 · 인형 0 · 토스트 없음 · 콘솔 오류 0 · 페이지 예외 0 · 로컬 4xx 0 |
| `fallback_rankings` | `get_level_ranking` 오류 → `get_rankings` 폴백으로 5마리 표시 |
| `guest` (비로그인) | 계정 없이도 5마리 표시 · 오류 0 |

- 모든 시나리오에서 **console error 0 · pageerror 0 · 로컬 4xx 0 · 실패 요청 0**.
- 스크린샷·리포트: 환경변수 `DOLL_VISIT_OUT` (기본 `/tmp/doll_visit_v1_shots`) — 390 KO 카드 전/후 · EN 카드 · 320 카드 · 설정 토글 · reduced · XSS 카드 · 0명/오류 화면 · 스크롤 중/하단

---

## 8. 미검증 · 유의

- **실기기(Android WebView)** — 320/390 크롬 헤드리스만. `:has()` · `cqw` 는 최신 WebView(Chrome 105+)에서 동작하지만, Capacitor WebView 버전 실측은 안 했다.
- **실서버 랭킹 응답** — 모의 응답으로만 검증(읽기 전용으로 `get_level_ranking` 7명·`get_public_myroom` 스키마만 눈으로 확인). 실유저가 7명뿐이라 실제로는 "최대 5명 중 4~5명"이 표시됨(본인 제외·인형 없는 유저 제외).
- **PR #38 연동** — `report_player` 미적용 상태라 토스트까지만. 사유 선택 UI · `p_context` 확정 · 접수 결과 안내는 PR #38 병합 때.
- 큰 글씨(OS 글자 확대) · 가로 화면 · 태블릿(>560px) · 낮/밤 외 계절 테마(레인 좌표는 지형 기준이라 계절 배경도 같은 좌표 — 겨울 배경은 실측, 봄·여름·가을은 미실측).
- 카드가 여러 인형이 붙어 있을 때 서로 가릴 수 있음(같은 순간 한 장만 열림).
- 인형 좌우 반전은 그림 전체 `scaleX(-1)` — 글자·소품이 있는 인형은 좌우가 뒤집혀 보일 수 있음(원화 그대로).

---

## 9. V2 확장 메모

- **외출 타이머** — 내 단짝이 일정 시간(예: 2~6시간) 다른 마을로 나가고, 돌아오면 `우편함` 으로 **엽서**(다른 마을 풍경 + 짧은 인사, 서버 템플릿) 가 도착. 그동안 방의 '나의 단짝' 자리는 비어 있음.
- **엽서** — `mailbox` 기존 우편 구조를 재사용(지급은 서버 RPC 1개 — 마이그레이션 필요).
- **선물** — 돌아온 단짝이 다른 마을 인형의 소원/재료 1개를 갖고 옴(서버 저장).
- **마을 손님 확장** — 하루 손님 고정(같은 날 같은 얼굴) + `한 줄 소개` 외 `칭호` 표시 토글 · 손님 더 보기(3→5명) · 랭킹 상위 외 랜덤 유저 풀 확대(서버 랭킹 RPC 에 `partner_doll`·`intro` 추가 시 N회 `get_public_myroom` 호출 제거).
- **주민 SD 캐릭터** — 살아 움직이는 상점 NPC 등 (새 원화 필요, 시은 님 승인 후).
- **접근성** — 인형 목록을 스크린리더용으로 모아 읽기(`aria-live`) · 큰 글씨 모드에서 태그 최소 글자 크기 상향.
