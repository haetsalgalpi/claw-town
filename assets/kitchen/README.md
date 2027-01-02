# 내 텃밭 · 식당 요리 작물 그림

원본: `ClawTown-Crops-21.zip` (`crops.json`, 21종) + `ClawTown-Dairy.zip` (`crops-dairy.json`, 2종)
→ `assets/kitchen/crops/*.webp` (23종 × 4역할 = 92참조, 공유 포함 고유 WebP 86개, 전부 RGBA 투명 WebP)

| 역할 | 파일 | 쓰는 곳 |
|---|---|---|
| `seed` | `{작물}-seed.webp` | 종자 선택(씨앗 자루) |
| `young` | `{작물}-young.webp` | 밭(성장 중 새싹) |
| `mature` | `{작물}-mature.webp` | 밭(다 자란 작물) |
| `harvest` | `{작물}-harvest.webp` | 재고·조리 화면(수확물) |

- 작물 ID와 파일명은 `js/kitchen-data.js` `CROPS` 표로만 연결한다. 파일명으로 작물 ID를 추론하지 않는다.
- 공유 새싹 3개:
  - `cucumber-young.webp` ← `cucumber`, `kabocha`, `watermelon`, `milk-squash`
  - `fluffy-wheat-young.webp` ← `fluffy-wheat`, `nest-grass`, `rice`
  - `lemon-young.webp` ← `lemon`, `apple`
- `scripts/build-www.mjs` 가 `assets/` 를 통째로 `www/` 에 복사하므로 Android(Capacitor) 빌드에도 같은 경로로 포함된다.
  (별도 CI 워크플로 수정 없음)
- 기존 `assets/garden/` (마법의 정원) 파일은 덮어쓰지 않았다.

## 조리 도구 그림 (2027-01-03 2차 시안 재시공)

`assets/kitchen/tools/*.webp` — 투명 알파 WebP 10종(각 22~78KB). 위 `crops/` 는 건드리지 않았다.

| 파일 | 쓰는 곳 |
|---|---|
| `pitcher-milk.webp` | 붓기 — 우유·생크림·반죽 (젖소무늬 주전자) |
| `pitcher-water.webp` | 붓기 — 시럽·물·초콜릿 (연두빛 주전자) |
| `measuring-cup.webp` | 붓기 — 측정컵 (몸통 투명, 눈금은 그림에 굽지 않고 SVG 로 그림) |
| `mixing-bowl.webp` | 섞기 — 투명 유리 볼 |
| `wooden-spoon.webp` | 섞기 — 나무 숟가락 |
| `cutting-board.webp` | 썰기 — 도마 |
| `kitchen-knife.webp` | 썰기 — 세이지 손잡이 과도 |
| `skillet-pan.webp` | 굽기 — 크림·구리 프라이팬 |
| `burner-base.webp` | 굽기 — 탁상용 버너 |
| `serving-board.webp` | 토핑 — 서빙 보드 |

- 만든 방법: `images` 로 흰 배경 수채화 원본을 만든 뒤, 바깥 흰 배경은 경계 플러드필로 지우고
  유리 2종(`mixing-bowl`·`measuring-cup`)은 흰색을 거리 기반으로 반투명하게 키잉해 RGBA WebP 로 저장했다.
  흰 배경 원본 PNG 는 `downloads/cooking/tools-raw/` 에 있다.
- 손잡이 안쪽 구멍 투명화(2027-01-03, Kitchen4): 바깥 플러드필만으로는 남아 있던 내부 흰색 구멍 4개
  (`pitcher-milk`·`pitcher-water` 손잡이, `cutting-board`·`serving-board` 손잡이 구멍)를 alpha=0으로 뚫고
  경계 1~2px를 안티앨리어싱 처리했다. `measuring-cup` 손잡이 구멍은 처음부터 투명했다.
- 미리보기(밝은 배경·어두운 배경 합성): `downloads/cooking/v2-screenshots/14-tools-sheet.png`
- `scripts/build-www.mjs` 가 `assets/` 를 통째로 복사하므로 Android(Capacitor) 번들에도 같은 경로로 포함된다.
