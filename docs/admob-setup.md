# 📺 보상형 광고(AdMob) 붙이는 순서 — Phase 3 확장

`feat/mine-stages-p3` 에 들어 있는 보상형 광고(PR #7 `feat/admob-rewards` 재통합 + 광산 60판 P3 확장)를 실제로 켜는 방법입니다.
**AdMob App ID와 광고 단위 ID가 비어 있는 동안에는 광고가 절대 나가지 않습니다**
(`js/ads.js` 의 `ClawAds.status().ready === false` → 화면에는 안내 문구만 표시).

---

## 0. 지금 상태 (ID 발급 전)

| 슬롯 | 어디서 | 보상 | 한도 | 비고 |
| --- | --- | --- | ---: | --- |
| `ticket` | 상점 → 추천 탭 **📺 광고 보상** | 광산 입장권 **+1장** (단일 풀 `state.mine.tickets.count` · 상한 없음) | 하루 3회 | 확정 `#46722` — 광산 안 팝업 없음, 상점 섹션으로 이동 버튼만 |
| `coin` | 같은 섹션 | 코인 **250** | 하루 5회 | 2026-12-28 300 → 250 |
| `item` | 같은 섹션 | **재료 선택 상자** — 10종 중 택1(몽글솜 30 · 실타래 20 · 자투리 원단 15 · 일반 원석 30 · 목재 10 · 패브릭 8 · 페인트 6 · 장식 부품 5 · 기계 초기화 티켓 6장 · 고급 씨앗 1개) · `ClawAds.claim('item', { choice })` | 하루 5회 | 카드 탭 → 10종 목록 팝업 → 받기. 지급은 클라 `ITEM_REWARDS`(서버 `claim_ad_reward` 는 `item` 한도만 기록하고 `granted:'client'`) |
| `rainbow` | 같은 섹션 | 무지개 원석 +1 | 하루 1회 | `id=186` 전환(초안 수량) |
| `starlight` | 같은 섹션 | 별빛 보석 +1 | 하루 1회 | `id=186` 전환(초안 수량) |
| `awaken` | 같은 섹션 | 각성 티켓 1장 | 주 1회 (월 00:00 KST) | **서버 원장 지급** — `claim_ad_reward` RPC 배포 전까지 `PENDING.awaken=true` 로 잠김 |
| `revive` | 광산 판 도중 (인게임 광고는 **부활만** · 확정 `#46733`) | ⚡ +20 · 한 판 1번 | 하루 5회 | 부활한 판도 점수대로 별 0~3개 |

- **하루 총 시청 상한은 없다** — 슬롯별 한도(`ClawMineStages.CONFIG.AD_SLOTS`)만 본다(시은 님 [#47409] `"광고 걍 슬롯별 상한만 / 마니 봐주면 좋지 뭐"`).
- **'광산 보상 2배' 광고는 없다** (`#46733`).
- 켜지는 조건: `ClawAds.status().ready === true` — 안드로이드 앱(Capacitor) + `js/ads.js` CONFIG 두 ID 입력 + `AndroidManifest.xml` meta-data.
- 세이브 `state.game.ads` 모양:
  `{ day:'YYYY-MM-DD', week:'YYYY-MM-DD'(월요일), counts:{coin,item,revive,ticket,rainbow,starlight}, weekCounts:{awaken}, total }`
  — 클라우드 세이브로 기기를 옮겨도 같은 날 횟수가 이어집니다. **적용할 DB 마이그레이션 초안에 `_p0_game_keys()` 화이트리스트에 `'ads'` 추가가 포함**되어 있습니다(`docs/mine/p3-draft/`).
- **'광고 제거(Ad-Free)' 패스 훅**: `ClawAds.setAdFree(true)` 또는 세이브 `state.game.ads.adFree = true` → 모든 광고 슬롯이 숨김/차단되고 상점 섹션에 안내만 남습니다. 유료 BM 도입 시 이 플래그만 켜면 됩니다.

---

## 1. AdMob 콘솔에서 ID 두 개 받기

1. <https://admob.google.com> → **앱 → 앱 추가** → Android → Play 스토어에 올린 앱(`com.haetsalgalpi.clawtown`) 선택
2. **앱 ID** 확인 — `ca-app-pub-################~##########` (물결 `~`)
3. **광고 단위 → 광고 단위 추가 → 보상형** → 단위 이름(예: `clawtown_rewarded`) → **광고 단위 ID** — `ca-app-pub-################/##########` (슬래시 `/`)
4. 새 앱·새 단위는 심사 전까지 광고가 잘 안 채워질 수 있습니다(보통 몇 시간 ~ 하루).

## 2. 저장소에 ID 넣기 (2곳)

**① `js/ads.js` 맨 위 CONFIG**

```js
var CONFIG = {
  appId: 'ca-app-pub-################~##########',        // 앱 ID
  rewardedUnitId: 'ca-app-pub-################/##########', // 보상형 광고 단위 ID
  useTestAds: false,
  ...
};
```

**② `android/app/src/main/AndroidManifest.xml` — `<application>` 안에 한 줄 추가**

```xml
<meta-data
    android:name="com.google.android.gms.ads.APPLICATION_ID"
    android:value="ca-app-pub-################~##########" />
```

이 앱 ID 는 vc6(1.4)부터 들어 있습니다. `js/ads.js` 의 ID 를 채우기 전까지 광고는 나오지 않습니다.

> 이 meta-data 를 지우면 AdMob 플러그인이 든 앱은 켜지자마자 종료됩니다(`Missing application ID`). vc5(1.3)가 이 상태였습니다.
> `node scripts/test-android-admob-startup.cjs` 가 원본 manifest 를 확인하고, 뒤에 빌드 결과 manifest(텍스트 XML) 경로를 붙이면 그것도 확인합니다.
> 테스트 ID 를 넣은 빌드는 Play Console 에 올리지 않습니다.

## 3. 테스트 광고로 먼저 확인하기 (Play Console 에 올리지 않는 빌드에서만)

- `js/ads.js` 의 `useTestAds: true` → 구글 공식 테스트 단위(`ca-app-pub-3940256099942544/5224354917`)로 재생
- 같은 빌드의 manifest 에는 테스트 앱 ID `ca-app-pub-3940256099942544~3347511713` 를 넣습니다
- **확인 후에는 반드시 `useTestAds: false` + 실제 ID 로 되돌립니다.**

## 4. 빌드

```bash
npm run build:www
npx cap sync android
cd android && ./gradlew bundleRelease
```

`npx cap sync android` 가 `android/capacitor.settings.gradle` · `android/app/capacitor.build.gradle` 에
`@capacitor-community/admob` 플러그인을 자동으로 넣습니다(이미 커밋되어 있음).

## 5. Play Console 에서 함께 손볼 것

- **광고 포함** 신고: 앱 콘텐츠 → 광고 → "예, 앱에 광고가 있습니다"
- **데이터 보안**: 광고 ID(AD_ID) 수집·이용 신고, 광고 SDK(Google AdMob) 사용
- **개인정보처리방침**: 보상형 광고를 본다는 내용과 광고 식별자 이용 안내 추가
- 만 13세 미만 대상으로 설정하지 않았다면 `tagForChildDirectedTreatment` 는 건드리지 않습니다(기본값).

---

## 6. 코드 구조 (손볼 때 참고)

| 파일 | 하는 일 |
| --- | --- |
| `js/ads.js` | 광고 래퍼. `ClawAds.can(kind)` · `remaining(kind)` · `totalUsed()` · `show(kind)` · `status()` · `adFree()`. 지급·횟수 계산·세이브 저장을 모두 여기서. 한도는 `ClawMineStages.CONFIG.AD_SLOTS` 를 따른다 |
| `js/myroom.js` | 상점 추천 탭 **📺 광고 보상** 섹션 (`#shopAdGift` · `renderAdGift`, `openAdGift`) |
| `js/mine.js` | 행동력 소진 창의 부활 버튼 (`S.rescue` · `S.revived` · `reviveByAd`) · 입장권 0장 시 '상점에서 입장권 받기 →' (`openShopAdRewards`) |
| `js/mine-stages-data.js` | `CONFIG.AD_SLOTS` · `CONFIG.MINE_TICKETS_ENFORCED` (`DAILY_AD_TOTAL_CAP: null` = 총 상한 없음) |
| `js/mine-link.js` | `MineLink.addBonusTickets(n)` — `state.mine.tickets.count` 단일 풀에 상한 없이 적립 (허브 배지 `🎫 N/5` · 자정 `count < 5` → 5) |
| `js/game.js` | 세이브 기본값 `ads: null` (이 키가 없으면 새로고침 때 횟수가 초기화됨) |

보상 종류를 바꾸려면:

- 슬롯 한도·기간·보상량 → `js/mine-stages-data.js` 의 `CONFIG.AD_SLOTS` (ads.js 가 그 값을 읽음 · 기본값 일치 테스트 있음)
- 하루 총 상한 → 없음 (`CONFIG.DAILY_AD_TOTAL_CAP: null` 고정 · 슬롯별 한도만 · `ads.total` 은 통계용으로만 남김)
- 코인 액수 → `js/ads.js` 의 `COIN_REWARD`
- 기타 재화 목록 → `js/ads.js` 의 `ITEM_REWARDS`
- 부활 에너지 → `js/mine.js` 의 `reviveRun()` (`+20`)
- 각성 티켓 열기 → 서버 `claim_ad_reward` RPC 배포 후 `js/ads.js` 의 `PENDING.awaken = false`

## 7. 웹에서 흐름만 확인하기 (광고 없이)

`js/ads.js` 의 개발용 스위치로, 광고 SDK 를 부르지 않고 지급·횟수 계산만 실행합니다.

```js
ClawAds.CONFIG.appId = 'ca-app-pub-1234567890123456~1234567890';       // 테스트용 형식값(실제 ID 아님)
ClawAds.CONFIG.rewardedUnitId = 'ca-app-pub-1234567890123456/1234567890';
ClawAds.__simulate({ native: true, reward: true });   // 끄기: ClawAds.__simulate(false)
```

화면에는 노출되지 않고, 실제 광고 지급 경로와 같은 함수를 탑니다(검수: `scripts/test-mine-ads-p3.cjs` · Playwright 스크린샷 `screenshots/mine_stages_p3_prep/`).
