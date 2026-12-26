# 클로타운 내 가방 개발 지시서

## 목적
마이룸에서 계정의 현재 보유량과 사용처를 확인한다. 인형과 가구 본체는 각각 도감과 방 꾸미기에서 관리한다. 도안과 교환권은 가방에 표시한다.

## 화면과 조작
- 마이룸 빠른 메뉴에서 닫힌 가방을 누르면 중앙에 3:4 팝업이 열린다. 뒤쪽 마이룸은 어둡게 처리한다.
- 네 번째 원화의 퀼팅과 중앙 나무 단추를 유지한다. 단추는 장식이다. 우측 상단 코랄색 ×, 바깥 터치, Esc 및 Android 뒤로가기로 닫는다.
- 전체, 재화, 소모품, 재료, 씨앗, 도안을 순서대로 표시한다. 카테고리 변경 시 목록을 처음부터 보여 준다.
- 4열 4행을 기본으로 17번째부터 내부를 세로로 스크롤한다. 수량은 우측 하단에 표시한다. 용량 제한은 없다.
- 보유량이 0인 항목은 숨긴다. 비어 있는 카테고리는 열린 가방 그림과 안내 문구를 표시한다.
- 선택한 슬롯은 금색으로 강조한다. 상세 화면에서 이름, 정확한 수량, 설명, 획득처, 사용처를 확인하고 목록으로 돌아가거나 해당 화면으로 이동한다.

## 데이터 연결
| 분류 | 기존 데이터 | 표시 기준 |
| --- | --- | --- |
| 재화 | coins, workshop.stock.gem | 코인과 별빛 보석 |
| 소모품 | tickets, awakenTicket, mine.tickets, vouchers, mine.items | 초기화 티켓(`assets/ui/tickets/reset.png`, 상단바·뽑기방 HUD·상점·레벨 보상 모달과 같은 원화), 각성 티켓(`assets/ui/tickets/awaken.png`), 광산 입장권(`assets/ui/tickets/mine.png` · 단일 풀 `count` / 상한 없음), 우편 교환권(가구 교환권은 `assets/ui/tickets/furniture.png`, 인형·칭호 교환권은 `assets/bag/*.webp`), 보유 장신구(`assets/mine/acc/a*.webp`, 종류별 보유 개수). 숫자 및 amount 형식을 지원한다 |
| 재료 | workshop.stock, mine.ore, mine.rainbow, mine.relic | 정원 수확물과 제작 재료, 광산의 일반 원석·무지개 원석·유물 |
| 씨앗 | garden.seeds | GardenData의 씨앗별 보유량 |
| 도안 | workshop.plans, workshop.stock.piece | 가구별 도안(골동품 가게 등 신규 도안 포함)과 한정 도안 조각 |

가방을 열 때마다 현재 프로필을 읽는다. 가방 전용 저장값, 보상 지급, 차감 로직은 추가하지 않는다. 사용처로 이동해도 아이템을 자동 소비하지 않는다. 사용 기능이 없는 교환권은 정보만 표시한다.

- 광산 입장권은 `ClawMineStages.getTickets(state.mine.tickets).count` 를 읽기만 한다(정규화·충전·차감 없음). 상세의 `광산 가기` 는 광산 허브 화면으로 이동만 한다.
- 보유 장신구는 `state.mine.items` 를 종류(`MineData.ACC[t]`)별로 세어 표시한다. 상세의 `공방 가기` 는 공방 화면으로 이동만 한다. 보유 0종이면 표시하지 않는다.
- 인형·가구 본체·칭호는 각각 도감·방 꾸미기·프로필에서 관리하므로 가방에 넣지 않는다. 구 티켓 원화(`assets/hud/claw/ticket*.png`, `assets/ui/awaken-ticket.png`, `assets/mine/ui/icon_ticket.webp`)는 롤백용으로 파일만 남겨 둔다.

## 검수
모바일과 PC에서 전체 탭과 빈 탭, 16칸 초과, 큰 수량, 상세 복귀, 닫기, 사용처 이동을 확인한다. 다시 열 때 변경된 수량을 반영하고 조회 전후 프로필이 동일해야 한다.
