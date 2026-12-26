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

> **결정 필요(시은 님)**: 실제 유효 후보가 1~2마리만 나오는 경우 현행은 **1~2마리여도 그대로 보여 준다**(“3~5마리”와 다른 경우). 3마리 미만이면 숨길지 시은 님 확인이 필요하다(모모 의견은 보여 주는 쪽).

---

## 2. 파일과 구조

| 파일 | 내용 |
| --- | --- |
| `js/doll-visit.js` (신규) | 레이어 · 공개 데이터 읽기 · 샘플링 · 산책 루프 · 카드 · 토글 · `.dv-obscured` 토글 · 타임아웃. 전역 `window.ClawDollVisit` 노출 |
| `css/doll-visit.css` (신규) | 레이어 · 인형 · 닉네임 태그 · 카드 · 토글 표시 · `prefers-reduced-motion` · `.dv-obscured` · `@supports not (width:1cqw)` 폴백 |
| `index.html` | ① `css/doll-visit.css?v=DollVisit2` 링크 ② 설정 시트(`#settingsSheet .sheet-grid`)에 `#dvToggle` 버튼 ③ `js/doll-visit.js?v=DollVisit2` 스크립트(맨 끝, `village-effects.js` 뒤) |
| `js/i18n-en.js` | 맨 끝에 `"dollVisit1"` 구역(영어 문구 10줄) 추가 |
| `scripts/check_doll_visit_v1.py` (신규) | 로컬 Playwright 검증(모의 Supabase 응답 · 17개 시나리오) |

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
- **튜토리얼/모달/대화상자 차단** — CSS 두 겹 + JS 한 겹:

  ```css
  body:has(.modal.on) .dv-layer,
  body:has(dialog[open]) .dv-layer,
  body:has(#residentTour:not([hidden])) .dv-layer{ visibility:hidden; pointer-events:none; }
  #dollVisitLayer.dv-obscured{ visibility:hidden; pointer-events:none; }   /* :has() 미지원 폴백 */
  ```

  - **JS `.dv-obscured` 토글**: `MutationObserver`(`class`·`open`·`hidden`·`style` 속성 + 자식 변화)가 `.modal.on` · `dialog[open]` · `#residentTour` 를 `overlayOpen()` 으로 확인해 `#dollVisitLayer` 에 `.dv-obscured` 클래스를 붙였다 뗀다. 가려지면 열린 카드를 닫고 산책(rAF)을 멈춘다. `ClawDollVisit.isObscured()` 로 상태 확인 가능.
  - 이 클래스는 `:has()` 를 지원하는 브라우저에서도 함께 붙으므로, **`:has()` 가 없는 구형 WebView 에서도** 모달 뒤 인형이 보이거나 탭을 받지 않는다.
  - JS 가드: `openPop()` 이 `overlayOpen()` / `.dv-obscured` 이면 카드를 열지 않는다.
- **`cqw` 미지원 폴백** — `css/doll-visit.css` 끝 `@supports not (width: 1cqw)` 블록. `.atlas` 가로 1% = `min(1vw, 5.8px)` (`atlas{width:min(100%,580px)}`) 로 `--dv-u` 를 정의하고 인형 높이(13)·태그·카드 폭(`min(62*u, 250px)`)·여백·둥근모서리·글자 clamp 를 모두 `calc(var(--dv-u) * N)` 로 다시 선언한다. 390px 기준 `1cqw == 1vw` 라 지원/미지원 환경의 계산 크기가 같다(검증 시나리오 `cqw_fallback`: img 50.69px · 카드 241.8px · 반지름 17.94px 양쪽 일치).

### 산책 구역 (`LANES` in `js/doll-visit.js`)

무대(aspect 1:3)의 % 좌표. 세로 1% = 가로 3% 로 거리 계산. 길이는 "무대 가로폭 %" 기준.

| id | 구역 | 좌표 범위 | 길이 | 쓰는 손님 |
| --- | --- | --- | ---: | --- |
| `plaza` | 상점 이름표 아래 ~ 뽑기방 오른편 → 분수 위쪽 길을 돌아오는 고리 | x 35.6~42.6 · y 50.6~55.8 | ≈ 38.5 | 1번째 |
| `road` | 광장 → 왼쪽 길 → 분수(명예의 전당) 왼편을 따라 → 다리 앞 | x 7.4~42.5 · y 50.6~79.2 | ≈ 117.2 | 2번째 · 5번째 |
| `field` | 분수 오른편 울타리 아래 눈밭 | x 54~85 · y 66.3~67 | ≈ 31.8 | 3번째 |
| `lower` | 다리 아래 → 광산 왼편 바위 옆을 따라 내려가는 길 | x 23.2~30.9 · y 77.4~93.2 | ≈ 51.2 | 4번째 |

- **건물 핀 · 이름표 겹침 0** — 인형 버튼(높이 13cqw = y 4.33%, 폭 13cqw = x ±6.5%)이 `.map-pin` 버튼 박스(건물 그림 영역 전체)와 `.map-pin span`(이름표, KO/EN·320/390 중 가장 넓은 것 기준)에 닿지 않도록 레인을 잡았다. 레이어가 핀보다 뒤 DOM(같은 z-index 2)이라 겹치면 인형이 **건물 탭을 가로챌 수 있어서**다. 390/320 · KO/EN · 봄/여름/가을 전부 실측 **핀 박스 0px² · 이름표 0px²**(`pin_box_overlap_max`, `pin_label_overlap_max`). 계산상 최소 여유 0.48%(390 기준 약 1.9px).
  - 레인을 바꾸면 `scripts/check_doll_visit_v1.py` 의 핀 겹침 검사를 반드시 다시 돌린다(스크립트 안 주석에 주의 문구 있음).
  - 가로로 넓은 인형(예: `aqua_turtle.png` 510×311, 1.64:1)은 높이는 같아도 폭이 13cqw 보다 넓어 인접 핀 가장자리에 살짝 걸칠 수 있다. 다만 레이어는 핀 아래가 아니라 같은 z-index 의 뒤 DOM 이라 그 경우에도 탭을 나눠 받는 범위가 좁아질 뿐이며, 이번에 확인한 일반 정사각 인형(320×320 등)은 전부 0px²다. (V2: 넓은 인형은 폭 기준으로 크기를 한 번 더 조정하면 좋다)
- 속도 1.5~2.4 (무대 가로폭 %/초) — 390px 기준 초당 6~9px 로 천천히. 끝에 닿으면 1.4~4초 **머물렀다** 돌아서고, 가다가도 가끔(≈1.2%/프레임) 0.9~2.5초 멈춘다.
- 좌우로 갈 때는 그림만 좌우 반전(`.is-left img{scaleX(-1)}`), 발밑에 옅은 접지 그림자.
- `prefers-reduced-motion: reduce` → rAF 루프를 돌리지 않고 **자리에 서 있기만** 한다(걷기·둥실 애니메이션 없음). 탭·카드는 그대로 동작.
- 탭한 인형은 카드가 열려 있는 동안 **멈춰서** 말을 건다(다른 인형은 계속 산책). 같은 인형을 다시 누르거나 바깥을 누르면 닫힌다.
- 봄·여름·가을 배경에서도 계절 장식이 레인을 가리지 않는지 스크린샷을 눈으로 확인했다(`11_*`, `111_*`, `112_*`).

### 카드(`.dv-pop`)

```
[인형 썸네일]  인형 이름
              {닉네임}님 마을에서 놀러 왔어요!
┌──────────────────────────────────────────┐
│ 한 줄 소개 (있을 때만, 60자 제한 · 2줄) │
└──────────────────────────────────────────┘
[ 마이룸 구경하기 ]  [ 🚩 신고 ]        (×)
```

- 위치 — 인형 바로 **위**(`.dv-pop`), 위가 좁으면(앱 배너·화면 위쪽) **아래**로 뒤집고, 둘 다 좁으면 안전 구역 안으로 클램프한다. 상단 배너·하단 전광판과의 겹침 0(390/320 실측, `.dv-pop` 기준). 인형이 하단 전광판(z-index 3) 아래를 지날 때는 인형 버튼이 전광판 밑으로 들어간다(탭은 전광판이 우선 — 원래 설계).
- 말꼬리(`::after`)는 인형 쪽을 가리킨다(`--tail`).
- `닉네임`·`한 줄 소개` 는 **`textContent` 로만** 넣고 `data-i18n-skip` 을 붙여 번역기가 건드리지 않게 했다(사용자가 쓴 글).
- `한 줄 소개` 는 제어문자(`U+0000~001F`·`U+007F`)와 **방향 제어문자**(`U+061C`, `U+200E`, `U+200F`, `U+202A~202E`, `U+2066~2069` — RLO 등으로 글을 위장하는 것 방지)를 걷어내고, 공백을 접은 뒤 **코드포인트 기준 60자**(`Array.from(t).slice(0, 60).join('')`)로 잘라 `…` 를 붙인다 → 이모지(서로게이트 쌍)가 반으로 끊겨 깨지지 않는다.
- 닫기: `×` · 바깥 탭 · `Esc` · 화면 전환 · 토글 OFF.

---

## 3. 데이터 출처 (모두 기존 공개 읽기 RPC)

```
① get_level_ranking({ p_limit: 100 })                     ← 공개 랭킹 (닉네임 목록)
   └ 실패/빈 목록, 또는 행은 있지만 ② 필터 뒤 유효 후보가 0명이면 get_rankings({ p_kind: 'dex' }) 폴백
     (dex·coins·likes·dolls·alba·potato·mine·awaken 목록의 nickname)
② 후보 정리 — 본인(normNick 비교) · '클로타운 시장' 제외 · 중복 제거 · 24자 초과 닉네임 제외 · Fisher–Yates 랜덤
③ 최대 24명(12명씩 두 묶음) → get_public_myroom({ p_nickname, p_viewer_nickname }) 병렬 조회 (한 명당 4.5초 타임아웃)
④ 유저별 단짝 인형 — myroom.partner  →  없으면 myroom.plush 의 진열된 인형 중 첫 유효 id
⑤ 유효성 — ClawTown.game.dollById(id) 존재 · def.img 가 assets/dolls/*.png · 오픈 전 시즌 인형 아님(기존 dollHidden 규칙과 동일) · new Image() 로 실제 로드 확인(병렬, 한 장당 4.5초 타임아웃)
⑥ 앞에서부터 최대 5명 채택 (없으면 조용히 숨김)
```

- 인형 이미지가 정말 있는지는 id 존재만이 아니라 **`new Image()` 로 실제 로딩**까지 확인한다(`verifyImage`, 후보 전부 병렬 확인).
- **타임아웃 4.5초** — `loadRoom`(`get_public_myroom`)과 `verifyImage` 둘 다. 요청이나 이미지가 매달려도 `refresh()` 가 영영 기다리지 않고, `loading` 이 풀려 다음 재진입이 정상으로 다시 뽑는다(시나리오 `timeout` 에서 룸 응답 매달림 · 이미지 로드 이벤트 매달림 각 4.5초 만에 종료 + 다음 `refresh()` 정상 동작 확인).
- 10분이 지나 다시 마을에 들어올 때 · 본인 닉네임이 바뀌었을 때 다시 뽑는다(`STALE_MS = 10분`, 캐시는 메모리만).
- **실제 공개 데이터 스키마의 한계**: `get_level_ranking`·`get_rankings` 응답에는 유저의 **대표/단짝 인형 id 나 한 줄 소개가 없다**. 그래서 후보 닉네임마다 `get_public_myroom` 을 따로 불러 `myroom.partner`·`myroom.intro` 를 읽는다(현재 실데이터 7명 기준 후보 6명 → 호출 6회). 유저 수가 많아지면 이 N회 호출을 줄일 서버 RPC(예: 랭킹 행에 `partner_doll`·`intro` 포함)가 V2 후보.
- 페이지를 떠나거나 `document.hidden` 이면 rAF 루프를 멈춘다. 데이터 요청은 **마을(`map`) 화면을 처음 열 때 1회**만 한다.

### 폴백

| 상황 | 결과 |
| --- | --- |
| 후보 0명 / 모두 제외됨 | `#dollVisitLayer[hidden]` · 콘솔 오류 0 · 토스트 없음 |
| `get_level_ranking` 오류 | `get_rankings` 폴백 → 그것도 실패하면 조용히 숨김 |
| `get_level_ranking` 행은 있으나 본인·운영자·24자 초과 필터 뒤 유효 후보 0명 | `get_rankings` 폴백 (시나리오 `fallback_valid0`) |
| `get_public_myroom` 오류 · 오류 응답 | 그 후보만 건너뜀 (0명이면 숨김) |
| `get_public_myroom` 4.5초 무응답 | 타임아웃 → 그 후보 없음으로 처리 → `refresh()` 종료 (`loading` 해제) |
| 인형 이미지 로드 실패 · 4.5초 무응답 | 타임아웃 → 그 후보만 건너뜀 (0명이면 숨김) |
| 오프라인(`supabase` 없음) | `rpc*` 가 `{ok:false}` 반환 → 조용히 숨김 |

---

## 4. 카드 버튼

### 마이룸 구경하기

기존 함수를 그대로 쓴다 — `ClawCloud.visitMyRoom(nickname, { returnScreen: 'map' })` (`js/cloud.js` 의 `showRoom`).
- 돌아오기(`#mrVisitBack`) 라벨은 기존 `cloud.js` 가 `← 내 방으로` 로 덮어쓰는데, 마을에서 들어온 경우에 한해 `claw:screen` 리스너에서 **`← 마을로`** 로 바꿔 준다(EN `← Back to town`). `cloud.js` 는 수정하지 않았다.
- 돌아오면 `screen-map` 이 다시 활성화되고 레이어·산책이 이어서 돈다.

### 🚩 신고 — PR #38 연동 지점

지금은 **접수(쓰기) 0건**: 클릭하면 안내 토스트만 띄운다.

```
🚩 신고 기능은 준비 중이에요 · 지금은 운영자 메일(haetsalgalpi@gmail.com)로 알려 주세요
```

PR #38(`feat/privacy-age-gate-draft`, head `aa598c3`)의 초안과 **같은 문구·같은 번역**을 쓰며, 라이브 DB 에는 `report_player` RPC 가 아직 없다(RPC 호출 0건 · 실측).

> **연동 지점** — `js/doll-visit.js` `onReport()` 주석 / PR #38 초안 `supabase/migrations/2026-12-22_player_reports_draft.sql`
> ```
> report_player(p_player_id uuid, p_secret text, p_target_nickname text, p_reason text, p_detail text default null, p_context text default 'other')
> ```
> 인자 이름·순서는 이 초안과 맞다. 다만 **지금 초안 그대로는 `p_context: 'town_visit'` 이 확정값이 아니다**:
> - 초안의 `p_context` 허용값과 `player_reports.context` CHECK 제약은 `('myroom','ranking','other')` 뿐이다.
> - 그 밖의 값을 보내면 오류가 아니라 `if v_context not in (...) then v_context := 'other'` 로 **조용히 `'other'` 로 바뀌어 저장**된다 → 마을에서 들어온 신고라는 구분이 사라진다.
> - → **PR #38 을 병합할 때 허용값 목록과 CHECK 제약에 `'town_visit'` 을 함께 추가하는 것을 추천**한다(PR #38 브랜치는 이번 작업에서 건드리지 않았다). 추가하지 않으면 `'other'` 로 저장됨을 감수해야 한다.
>
> 그리고 연동은 아래 한 줄 치환이 아니라 **한 세트**다:
> 1. **p_reason 5종** — `'nickname' | 'profile' | 'harassment' | 'spam' | 'other'` 중 하나만 통과(밖은 `신고 사유를 선택해 주세요.`) → **사유 선택 UI** 필요
> 2. **게스트** — `_auth` 가 빈 행을 돌려줘 `로그인이 필요해요.` 가 온다 → **비로그인 차단 안내** 필요
> 3. **응답 오류 문구** — 이미 신고한 닉네임(24시간 중복: `이미 신고한 닉네임이에요. 운영자가 확인한 뒤 조치할게요.`) · 하루 10건 초과(`하루에 신고할 수 있는 횟수를 넘었어요. 내일 다시 시도해 주세요.`) · 300자 초과 · `없는 닉네임이에요.` 등 `error` 를 그대로 안내
> 4. **계정 필드** — `ClawCloud.account`(내부 `me`) 는 `{ id: r.player_id, token: r.session_token, nickname, title_id }` (`js/cloud.js` signup/login 의 `me = {...}`) → 주석의 `me.id` / `me.token` 은 실제 필드와 일치한다(또는 `ClawCloud.account.id` / `.token`).
>
> 그때까지 `onReport()` 는 토스트만 띄우고 **RPC 를 한 번도 부르지 않는다**.

---

## 5. ON/OFF · 간섭 방지

- **설정 시트(☰ 게임 메뉴) → `🐾 마을 손님` 버튼** 하나만 추가했다(`#dvToggle`, `aria-pressed`).
  - `localStorage['clawtown_doll_visit_v1']` = `'on'`(기본) | `'off'` — 기기 설정(로그아웃해도 유지, 계정 동기화 없음).
  - 끄면 레이어를 비우고 rAF 루프를 멈추며 다음부터는 데이터 요청도 하지 않는다. 다시 켜면 마을 화면이면 바로 다시 뽑는다.
  - 켜짐/꺼짐은 `aria-pressed` + 흐림/취소선으로만 표시(기존 버튼 스타일 그대로).
- `aria-label` 이 바뀌지 않는 고정 문구(`마을 손님`)라 i18n 속성 캐시와 충돌하지 않는다(`#btnBgm` 과 같은 방식).
- 배너·탭바·건물 버튼 가림 — 레인을 **바닥·길 위로만** 잡았고 건물 핀 박스 · 이름표 겹침 실측 **0px²** (390/320 · KO/EN). 인형은 배너·전광판 **아래로** 지나간다.
- 모달 · `dialog` · `#residentTour` 가 열리면 `:has()` CSS 와 JS `MutationObserver`(`.dv-obscured`)가 함께 레이어를 숨긴다(둘 중 하나만으로도 막힘 — `no_has` 시나리오에서 `:has()` 규칙을 지운 상태로 확인).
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
최종 실행 결과 **17/17 시나리오 PASS** (`DOLL_VISIT_OUT=/workspace/screenshots/doll_visit_v2`, 스크린샷 40장 + `report.json`).

| 시나리오 | 확인 내용 |
| --- | --- |
| `390_ko` / `320_ko` / `390_en` (목 유저 8명 중 유효 5명 + 본인 + 운영자 + 없는 인형) | 5마리 표시(3~5) · 본인/운영자/유효하지 않은 유저 제외 · 이미지 로드 · 2.2초 뒤 이동 · 닉네임 태그·카드 문구(이미지·이름·`{닉}님 마을에서 놀러 왔어요!`·소개) · 카드 열림 동안 해당 인형 정지 · `🚩 신고` 토스트 + **RPC 호출 0건** · `마이룸 구경하기` → `screen-myroom-visit` + 제목에 닉네임 + 뒤로 `← 마을로` → `screen-map` 복귀 · 핀(뽑기방) 탭 정상 · 모달 열면 레이어 `visibility:hidden` + `.dv-obscured`(+ 닫으면 복구) · 설정 토글 OFF/ON · 가로 넘침 0 · 레이어 z-index < 배너/전광판 · **인형↔건물 핀 박스 8개 · 이름표 겹침 0px²**(전 레인 경로, 화면 밖 인형 포함) · 배너·HUD·탭바 겹침 0px² · 첫 화면 보이는 인형 4마리 |
| `390_ko_reduced` | reduced-motion: 인형 5마리 표시 · 2.2초 뒤 **이동 0** · 핀 겹침 0 |
| `xss` | 닉네임 `별<b>x</b>` · 소개 `<img onerror>` / `<b>` / `<script>` → 태그 요소 0개 · 원문 그대로 `textContent` · `window.__xss` 0 · 60자 절단 · `partner` 없는 유저는 진열 인형(`wish_star_queen`) 폴백 · **이모지 60코드포인트 경계**(😀×60+가나다 → 61코드포인트·끝 `…`·서로게이트 쌍 안 깨짐 · 검열 0) · **방향 제어문자**(`\u202E`,`\u2066`,`\u2069`,`\u200F`,`\u202A`,`\u202C`) 제거 |
| `zero` (랭킹 0명) / `error` (랭킹·룸 RPC 오류) | 레이어 숨김 · 인형 0 · 토스트 없음 · 콘솔 오류 0 · 페이지 예외 0 · 로컬 4xx 0 |
| `fallback_rankings` | `get_level_ranking` 오류 → `get_rankings` 폴백으로 5마리 표시 |
| `fallback_valid0` | `get_level_ranking` 이 행 3개(본인·운영자·25자 닉네임)만 줘 필터 뒤 유효 후보 0명 → `get_rankings` 폴백으로 5마리 표시 |
| `guest` (비로그인) | 계정 없이도 5마리 표시 · 오류 0 |
| `timeout` | ① `get_public_myroom` 응답 매달림 → **4.5초** 만에 `refresh()` 종료(인형 0 · 숨김 · 토스트 없음) → 정상 응답 후 다음 `refresh()` 5마리(loading 풀림) ② `new Image()` 로드 이벤트 매달림(5장) → **4.5초** 만에 종료(0마리 · 숨김) → Image 복구 후 다음 `refresh()` 5마리 |
| `no_has` | 스타일시트에서 `body:has(...) .dv-layer` 차단 규칙 1개를 지운 상태(:has 미지원 WebView 와 같음) → `.modal.on` · `dialog[open]` · `#residentTour` 각각에서 `.dv-obscured` 켜지고 `visibility:hidden`/`pointer-events:none` · 가려진 동안 인형 클릭해도 카드 안 열림 · 닫으면 즉시 복구 |
| `cqw_fallback` | `@supports not (width:1cqw)` 블록을 강제로 켜서 비교: 인형 높이 50.69px · 카드 폭 241.8px · 반지름 17.94px · `--dv-u: min(1vw, 5.8px)` — cqw 지원 시와 동일 · 카드 버튼 화면 안 · 넘침 0 |
| `season_spring` / `season_summer` / `season_autumn` / `season_spring_320` | `?season=spring|summer|autumn` 검증 훅으로 각 계절 배경(`day-<season>.webp`) 적용 확인 · 인형 5마리 · **핀 박스/이름표 겹침 0px²** · 넘침 0 · 계절 장식은 스크린샷 육안 확인(`11_*`, `111_*`, `112_*`) |

- 모든 시나리오에서 **console error 0 · pageerror 0 · 로컬 4xx 0 · 실패 요청 0**.
- 스크린샷·리포트: 환경변수 `DOLL_VISIT_OUT` (기본 `/tmp/doll_visit_v1_shots`) — 이번 실행본은 `/workspace/screenshots/doll_visit_v2/` (390 KO 지도/카드 · EN 카드 · 320 지도/카드 · 설정 토글 · reduced · XSS/이모지 카드 · 0명/오류 화면 · 스크롤 중/하단 · 봄/여름/가을 지도/중단/하단 · cqw 폴백 카드 · no_has 복구 화면)
- 디버깅용: 환경변수 `DOLL_VISIT_ONLY=timeout,no_has` 처럼 시나리오 이름 목록을 주면 그 시나리오만 돌린다(전체 실행 약 2.5분).

---

## 8. 미검증 · 유의

- **실기기(Android WebView)** — 320/390 크롬 헤드리스만. `:has()` · `cqw` 미지원 구형 WebView 는 이 환경에서 재현할 수 없어 **시뮬레이션**으로 확인했다: ① `:has()` 규칙을 지우고 `.dv-obscured` 만으로 차단되는지(`no_has`) ② `@supports not (width:1cqw)` 블록을 강제로 켜서 cqw 와 같은 크기가 나오는지(`cqw_fallback`). 실기기 · 실제 구형 WebView · Capacitor WebView 하한 버전은 실측 안 했다.
- **실서버 랭킹 응답** — 모의 응답으로만 검증(읽기 전용으로 `get_level_ranking` 7명·`get_public_myroom` 스키마만 눈으로 확인). 실유저가 7명뿐이라 실제로는 "최대 5명 중 4~5명"이 표시됨(본인 제외·인형 없는 유저 제외).
- **PR #38 연동** — `report_player` 미적용 상태라 토스트까지만. `p_context 'town_visit'` 허용값 추가(PR #38 병합 때, 추천) · 사유 선택 UI · 게스트 안내 · 오류 문구 · 접수 결과 안내는 그 병합 때 한 세트로.
- 큰 글씨(OS 글자 확대) · 가로 화면 · 태블릿(>560px) — 미실측. (계절 배경 봄·여름·가을은 이번에 실측 — 390 3계절 + 320 봄, 겹침 0.)
- **넓은 가로비 인형** — `aqua_turtle`(1.64:1) 처럼 폭이 13cqw 보다 넓은 인형은 인접 핀 가장자리에 살짝 걸칠 수 있다(검증 목 인형은 전부 정사각·세로형이라 0px²).
- 카드가 여러 인형이 붙어 있을 때 서로 가릴 수 있음(같은 순간 한 장만 열림). 인형 두 마리가 같은 레인(road 2·5번째, plaza 와 road 첫 구간)을 함께 쓸 때 잠시 겹쳐 보일 수 있음.
- 인형 좌우 반전은 그림 전체 `scaleX(-1)` — 글자·소품이 있는 인형은 좌우가 뒤집혀 보일 수 있음(원화 그대로).
- **결정 필요(시은 님)** — 실제 공개 유저가 적어 유효 후보가 1~2마리만 나오는 경우가 있는데, 현행은 **1~2마리여도 그대로 표시**한다(3마리 미만이면 숨길지 시은 님 확인 필요, 모모 의견은 표시함).

---

## 9. V2 확장 메모

- **외출 타이머** — 내 단짝이 일정 시간(예: 2~6시간) 다른 마을로 나가고, 돌아오면 `우편함` 으로 **엽서**(다른 마을 풍경 + 짧은 인사, 서버 템플릿) 가 도착. 그동안 방의 '나의 단짝' 자리는 비어 있음.
- **엽서** — `mailbox` 기존 우편 구조를 재사용(지급은 서버 RPC 1개 — 마이그레이션 필요).
- **선물** — 돌아온 단짝이 다른 마을 인형의 소원/재료 1개를 갖고 옴(서버 저장).
- **마을 손님 확장** — 하루 손님 고정(같은 날 같은 얼굴) + `한 줄 소개` 외 `칭호` 표시 토글 · 손님 더 보기(3→5명) · 랭킹 상위 외 랜덤 유저 풀 확대(서버 랭킹 RPC 에 `partner_doll`·`intro` 추가 시 N회 `get_public_myroom` 호출 제거).
- **주민 SD 캐릭터** — 살아 움직이는 상점 NPC 등 (새 원화 필요, 시은 님 승인 후).
- **접근성** — 인형 목록을 스크린리더용으로 모아 읽기(`aria-live`) · 큰 글씨 모드에서 태그 최소 글자 크기 상향.
