# 📺 보상형 광고(AdMob) 붙이는 순서

`feat/admob-rewards` 브랜치에 들어 있는 보상형 광고 기능을 실제로 켜는 방법입니다.
**AdMob App ID와 광고 단위 ID가 비어 있는 동안에는 광고가 절대 나가지 않습니다**
(`js/ads.js` 의 `ClawAds.status().ready === false` → 화면에는 안내 문구만 표시).

---

## 0. 지금 상태 (ID 발급 전)

| 항목 | 값 | 켜졌을 때 |
| --- | --- | --- |
| 상점 → 추천 탭 `무료 광고 선물` | 코인 300개 (0/5) · 기타 재화 (0/5) — 버튼이 '앱에서만'으로 비활성 | 광고를 끝까지 보면 지급 |
| 새싹 광산 행동력 소진 창 | 부활 버튼이 아예 뜨지 않고 바로 정산 | `📺 광고 보고 부활 · ⚡ +20 (오늘 n/5)` |
| 웹 브라우저(클라우드타운 사이트) | 광고를 부르지 않음 · '앱에서 이용할 수 있어요' | — (앱 전용) |

하루 한도는 **코인 5회 · 기타 재화 5회 · 광산 부활 5회**이고, 셋 다 **KST 00:00** 에 새로 시작합니다.
세이브의 `ads` 필드(`{ day:'YYYY-MM-DD', coin, item, revive }`)에 남아 클라우드 세이브로 기기를 옮겨도 이어집니다.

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

> 이 meta-data 가 없으면 AdMob SDK 가 앱을 켤 때 초기화되지 않습니다. 그래서 ID 발급 전인 지금은
> 일부러 넣지 않았습니다(테스트 ID를 넣은 빌드를 Play Console 에 올리면 정책 위반).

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
| `js/ads.js` | 광고 래퍼. `ClawAds.can(kind)` · `remaining(kind)` · `show(kind)` · `status()`. 지급·횟수 계산·세이브 저장을 모두 여기서 |
| `js/myroom.js` | 상점 추천 탭 `무료 광고 선물` 섹션 (`renderAdGift`, `openAdGift`) |
| `js/mine.js` | 행동력 소진 창의 부활 버튼 (`S.rescue` · `S.revived` · `reviveByAd`) |
| `js/game.js` | 세이브 기본값 `ads: null` (이 키가 없으면 새로고침 때 횟수가 초기화됨) |

보상 종류를 바꾸려면:

- 코인 액수 → `js/ads.js` 의 `COIN_REWARD`
- 기타 재화 목록 → `js/ads.js` 의 `ITEM_REWARDS` (희귀 재화인 무지개 원석·별빛 보석은 넣지 않습니다)
- 하루 한도 → `js/ads.js` 의 `LIMITS`
- 부활 에너지 → `js/mine.js` 의 `reviveRun()` (`+20`)

## 7. 웹에서 흐름만 확인하기 (광고 없이)

`js/ads.js` 의 개발용 스위치로, 광고 SDK 를 부르지 않고 지급·횟수 계산만 실행합니다.

```js
ClawAds.CONFIG.appId = 'ca-app-pub-1234567890123456~1234567890';
ClawAds.CONFIG.rewardedUnitId = 'ca-app-pub-1234567890123456/1234567890';
ClawAds.__simulate({ native: true, reward: true });   // 끄기: ClawAds.__simulate(false)
```

화면에는 노출되지 않고, 실제 광고 지급 경로와 같은 함수를 탑니다(검수 스크립트 `work/ads-check/check_ads.py`).
