# 🚦 광산 60판 Phase 3 — 출시 · 전환 체크리스트 (초안)

> 대상: `feat/mine-stages-p3` (Phase 3 준비) → 운영 반영 · `MINE_TICKETS_ENFORCED=true` 전환 · DUIRE 비공개 테스트 종료(2027-01-03) 전후.
> **지금 상태**: 코드·SQL 초안·문서만 준비. 운영 DB 적용 · 우편 발송 · `main` 병합 · 광고 ID 입력 · `MINE_TICKETS_ENFORCED=true` 는 **아무것도 하지 않음**.

---

## 0. 한눈에 보는 현재 상태 (2026-12-26)

| 항목 | 상태 |
| --- | --- |
| 브랜치 | `haetsalgalpi/claw-town` → `feat/mine-stages-p3` (기준 `feat/mine-stages-p2` `5ad831e`) · `main` `1fe8ec1` 무변경 |
| 클라 | 노드 숫자 가독성 개선 · PR #7 광고 재안착(`js/ads.js`) · 상점 📺 광고 보상 섹션 · 광산 부활(인게임 광고는 부활만) · '상점에서 입장권 받기 →' 연결 · `MINE_TICKETS_ENFORCED=false` 유지 |
| DB SQL | **초안만** `docs/mine/p3-draft/mine_stages_p3_migration.sql` (+rollback) — 적용 안 함 · 60판 시드 = `js/mine-stages-data.js` 100% 일치 검증 |
| 전환 우편 | **초안만** `docs/mine/p3-draft/transition-mail-draft.md` — 발송 안 함 |
| AdMob ID | 비어 있음 (`js/ads.js` CONFIG `''` · `useTestAds:false`) → 광고 절대 안 나감 · 웹은 안내만 |
| 각성 티켓 광고 슬롯 | `ClawAds.PENDING.awaken = true` 로 잠김 ('준비 중') — `claim_ad_reward` RPC 배포 후 연다 |
| PR #7 (`feat/admob-rewards`) | 열린 채 유지(병합·닫기 안 함). 필요한 파일만 `feat/mine-stages-p3` 로 수동 재통합 |

---

## 1. 일정 (2026-12-26 ~ 2027-01-03 · DUIRE 종료 전)

| 날짜 | 단계 | 할 일 | 통과 기준 |
| --- | --- | --- | --- |
| 12-26 ~ 12-28 | **P3 검수** | 시은 님: 본 브랜치 + SQL 초안 리뷰 · 남은 확정 3~5건 결정 (§6) | 결정 기록 |
| 12-28 ~ 12-30 | **DB 적용(승인 후)** | §4 순서대로 운영 DB 적용 → `tickets_enforced` 는 `false` | 적용 직후 라이브 스모크 · `mine_ticket_config.tickets_enforced=false` |
| 12-29 ~ 12-31 | **광고 준비** | AdMob 앱·보상형 단위 발급 → `js/ads.js` CONFIG 2값 · `AndroidManifest.xml` meta-data → 개인정보처리방침 문구 → Play Console '광고 포함'·데이터 보안 | 테스트 광고 1회 재생 성공(개발 빌드) |
| 12-30 ~ 01-01 | **P4 검수·배포** | 전체 회귀(무한모드·랭킹·업적·첫 25m·칭호) · 실기기 안드로이드 확인 · 백업 태그 `backup/main-before-mine-stages-YYYYMMDD` → `main` 병합 · 새 `.aab`(versionCode+1) 빌드·업로드 | 콘솔 오류 0 · 회귀 PASS · 롤백 태그 존재 |
| 01-01 ~ 01-02 | **전환** | 클라 P3(RPC 연결) 배포 → `update public.mine_ticket_config set tickets_enforced = true` → §5 전환 우편(승인 후) | 입장권 소모·해금 서버 검증 동작 · 우편 수령 1회 |
| 01-02 | **버퍼** | DUIRE 종료(01-03) 전 잔여 수정 | — |

> 실패 시 안전 폴백(설계 §13): ① 광고(`ready=false` 유지)만 먼저 내보내기 ② 스테이지·입장권만 내보내고 광고는 꺼 둔 채 두기 ③ 스테이지 탭 숨기고 기존 무한모드만 유지. 언제든 `tickets_enforced=false` + `MINE_TICKETS_ENFORCED=false` 로 입장권 소모만 끌 수 있다.

---

## 2. 광고 켜기 (AdMob)

- [ ] AdMob 콘솔: 앱 등록(`com.haetsalgalpi.clawtown`) → **앱 ID** · **보상형 광고 단위 ID** 발급
- [ ] `js/ads.js` CONFIG `appId` · `rewardedUnitId` 입력 (**임의의 ID 지어내기 금지** — 발급받은 값만)
- [ ] `android/app/src/main/AndroidManifest.xml` `<application>` 안에 `com.google.android.gms.ads.APPLICATION_ID` meta-data 추가
- [ ] 개발 빌드에서만 `useTestAds:true` + 테스트 앱 ID로 1회 확인 → **업로드 빌드는 `useTestAds:false` + 실제 ID**
- [ ] Play Console → 앱 콘텐츠 → **광고 포함: 예**
- [ ] Play Console → 데이터 보안: **광고 ID 수집·이용** 신고, Google AdMob SDK 사용 표기
- [ ] `privacy.html`(개인정보처리방침): 보상형 광고 시청 · 광고 식별자 이용 안내 문단 추가
- [ ] Play Console `@capacitor-community/admob 8.5.1` 포함 새 **`.aab`** 빌드 → `versionCode` +1 · `versionName` 갱신
- [ ] 실기기: 상점 📺 광고 보상(입장권·코인·일반 재화) 1회씩 · 광산 부활 1회 · 각성 티켓은 `claim_ad_reward` RPC 배포 후 `PENDING.awaken=false`

## 3. 클라 스위치

- [ ] `MINE_TICKETS_ENFORCED` 는 DB 적용 + 우편 확정까지 **false 유지** (`js/mine-stages-data.js`)
- [ ] 전환일: `MINE_TICKETS_ENFORCED=true` + 서버 `mine_ticket_config.tickets_enforced=true` **둘을 같은 시점에**
- [ ] 무한모드 `start_mine_run` 입장권 소모(확정 `#46705`) — **별도 작업 필요**: 현재 초안 RPC 범위는 스테이지 시작·제출·광고만이고, 무한모드 `start_mine_run` 입장권 차감은 아직 SQL 초안에 없다 (§6 결정 5)
- [ ] '광고 제거(Ad-Free)' 패스 훅: 유료 BM 도입 시 `ClawAds.setAdFree(true)` / 세이브 `state.game.ads.adFree`
- [ ] 광산 안 광고 팝업은 **부활 하나뿐** — '보상 2배' 광고 0 확인

## 4. DB 적용 순서 (승인 후)

1. 운영 DB **백업**(또는 시점 기록) · `main` 백업 태그
2. `docs/mine/p3-draft/mine_stages_p3_migration.sql` 1회 실행 (멱등)
3. 확인 쿼리:
   ```sql
   select count(*) from public.mine_stage_defs;                      -- 60
   select targets_ok from (select (t3 = 850) as targets_ok from public.mine_stage_defs where stage_id = 'h2_5') x;  -- true
   select count(*) from public.mine_stage_defs where mode='abyss' and is_boss and (first_reward->'3'->>'rainbow')::int = 1;  -- 6
   select tickets_enforced from public.mine_ticket_config where id = 1;        -- false
   select 'ads' = any(public._p0_game_keys());                                -- true
   ```
4. 라이브 스모크: 앱 로그인 → 세이브 1회(ads 키 저장 확인) → 무한모드 1판 정상(입장권 미소모) → 스테이지 1-1 시작·정산
5. 클라 P3 RPC 전환 배포(로컬 `claimStageReward` → `submit_mine_stage_run` 응답) **← 아직 미구현 · 별도 승인**
6. `update public.mine_ticket_config set tickets_enforced = true, updated_at = now() where id = 1;` + 클라 `MINE_TICKETS_ENFORCED=true` 배포

## 5. 전환 보너스 우편

- [ ] `docs/mine/p3-draft/transition-mail-draft.md` 체크리스트 전부 ✓
- [ ] **시은 님 확인 필수**: 수량(입장권 20 + 자투리 원단 10) · 문구 · 대상 · 만료

## 6. 롤백 절차

| 대상 | 롤백 방법 |
| --- | --- |
| 코드 | `main` 병합 전 태그 `backup/main-before-mine-stages-YYYYMMDD` 로 되돌림 (시은 님 규칙: 업데이트 전 롤백 백업) |
| 스위치(입장권) | 서버 `update public.mine_ticket_config set tickets_enforced=false` + 클라 `MINE_TICKETS_ENFORCED=false` 배포 — 소모 즉시 중단 |
| 광고 | `js/ads.js` CONFIG ID 비우기(또는 `feature flag` `ClawAds.__disable()` 미구현 → CONFIG 비우기로 `ready=false`) → 버튼 '앱에서만' 비활성 |
| DB | `docs/mine/p3-draft/mine_stages_p3_rollback.sql` 1회 — 새 테이블·새 함수 제거, `submit_mine_run`·`_p0_game_keys` 원복, `mine_sessions` 컬럼 2개 제거 (새 테이블 데이터는 사라지지만 클라 세이브에 남음) |
| PR #7 | 열린 채 유지 — `main` 병합 시 `feat/admob-rewards` 는 정리(닫기) 여부를 시은 님이 결정 |

---

## 7. 출시 전 시은 님 확인이 꼭 필요한 결정 (짧게)

1. **희귀 재화 광고 수량·횟수**: 무지개 원석 +1×1/일 · 별빛 보석 +1×1/일 · 각성 티켓 1장×1/주 (초안 그대로?) — 하루 총 광고 12회
2. **광산 입장권 광고**: +1장 × 하루 3회 (초안) — **입장권 단일 풀** `count` · 상한 없음 · KST 자정 `count < 5` → 5만 충전 (시은 님 [#47285] 확정)
3. **전환 우편**: 입장권 20장 + 자투리 원단 10 · 대상 = 12-26 이전 가입 · 만료 설정 (5장 보유 시 25장 합산)
4. **DB 적용 시점**: 지금 초안대로 승인 → 12-28~30 적용 / 아니면 보류
5. **무한모드 입장권 소모**: `start_mine_run` 서버 차감도 이번에 넣을지(초안 SQL 미포함) 또는 스테이지 전환 후로 미룰지
