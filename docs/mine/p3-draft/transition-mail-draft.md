# 💌 기존 유저 전환 보너스 우편 — 초안 (발송 금지)

> **상태: 초안만. 우편 발송 SQL·스크립트를 만들지 않았고, 운영 DB·mailbox_messages 에 아무것도 넣지 않았다.**
> 발송은 시은 님 확인을 받은 뒤에만 진행한다. (DESIGN_MINE_STAGES_V1 §9.4 · 확정: 시은 님 [#47412] `"원단 빼고 30장 주자"`)

---

## 1. 대상

| 항목 | 초안 |
| --- | --- |
| 기준 | **2026-12-26 00:00 KST 이전 가입**한 기존 유저 — `players.created_at < '2026-12-26 00:00:00+09'` |
| 제외 | 운영/시장 계정 `nickname_norm = '클로타운시장'` |
| 예상 규모 | 설계서 §9.4: `players` 17명 · 실제 활성 ~3명 (2026-12-25 기준 — **발송 직전 실측 필요**) |
| 신규 가입자 | 제외 — 신규는 첫 화면부터 스테이지 흐름이라 입장권 보너스를 따로 주지 않는다 |

### 대상자 수 확인 SQL (읽기 전용 · 발송 전 필수)

```sql
-- 발송 직전 실측: 전체 / 제외 / 대상
select
  count(*)                                                          as total_players,
  count(*) filter (where nickname_norm = '클로타운시장')           as excluded_market,
  count(*) filter (where created_at < '2026-12-26 00:00:00+09'
                     and coalesce(nickname_norm, '') <> '클로타운시장') as mail_targets
from public.players;

-- 대상 명단(닉네임 · 가입일 · 마지막 상태 요약) — 개인정보 최소 열람
select id, nickname, created_at,
       (state #>> '{game,mine,best}') as mine_best_depth
from public.players
where created_at < '2026-12-26 00:00:00+09'
  and coalesce(nickname_norm, '') <> '클로타운시장'
order by created_at;
```

> 위 결과가 0명이면 발송하지 않는다. 대상 수가 예상(17명)과 다르면 그 차이를 먼저 기록하고 시은 님께 다시 확인한다.

---

## 2. 보상 (확정 — 시은 님 [#47412] `"원단 빼고 30장 주자"`)

| 키 | 값 | 비고 |
| --- | ---: | --- |
| `mineTickets` (입장권) | **+30장** | 단일 입장권 풀 `state.mine.tickets.count` 에 상한 없이 합산 · 신규 메일 리워드 키 `mineTickets` 가 필요하다 |

- **자투리 원단(`cloth`)은 없다** — 초안의 `cloth +10` 은 [#47412] 로 완전히 뺐다(제목·본문·보상·ledger 예시 모두 `mineTickets` 30장 단독).
- **입장권 단일 풀** (시은 님 [#47285]): 무료·보너스 분리 없이 `count` 하나다. **우편 +30 → 기존 5장 보유 시 35장(허브 배지 `🎫 35/5`)으로 합산, 상한 없음. 5장 이상이므로 다음 자정 무료 충전은 없고, 5 미만으로 내려갈 때부터 매일 00:00 KST 에 5장으로 충전된다.**
- `mine_ticket_ledger(player_id, source='mail', ref='mail:<mail_id>', delta=30)` unique 로 **1회만** 적립한다.
  - 클라이언트 쪽 수령(`claim_mail_reward` · `grantLocal`)에 `mineTickets` 필드를 더해 `state.mine.tickets.count += n` (ClawMineStages.grantBonusTickets · 상한 없음).
  - 서버 쪽 `claim_mail_reward` 에서 같은 적립을 하고, 응답에 `mineTickets` 를 실어 클라 사본과 맞춘다.
  - **이 두 클라·서버 변경은 아직 구현하지 않았다** (발송 승인 후 함께 작업).

---

## 3. 우편 제목 · 본문 (KO / EN)

### KO
- **제목**: `⛏️ 새싹 광산에 「스테이지」가 열렸어요 — 입장권 30장`
- **본문**:

> 안녕하세요, 클로 타운이에요! ⛏️
> 새싹 광산이 **탐험 · 심연 · 무한** 세 가지 모드로 새로워졌어요.
> · **탐험**: 6지역 × 5스테이지(30판) — 점수를 목표로 별 1~3개에 도전!
> · **심연**: 탐험 30판을 모두 클리어하면 열려요(어둡고 기믹이 더 강해요).
> · **무한**: 지금까지의 깊이 탐험과 점수 랭킹은 그대로 무한 탭에 있어요.
> 하루 입장권 5장이 매일 00:00에 채워지고(이미 5장 이상 있으면 그대로), 그동안 광산을 아껴 주신 분들께 **입장권 30장**을 드려요. 오늘부터 바로 도전해 보세요!

### EN
- **제목**: `⛏️ Stages have arrived at Sprout Mine — 30 Mine Tickets`
- **본문**:

> Hi, it's Claw Town! ⛏️
> Sprout Mine now has three modes: **Explore · Abyss · Endless**.
> · **Explore**: 6 regions × 5 stages (30 stages) — score goals for 1–3 stars!
> · **Abyss**: opens once you clear all 30 Explore stages (darker, stronger gimmicks).
> · **Endless**: your depth runs and score ranking stay in the Endless tab.
> We've added **30 Mine Tickets** to your tickets (35 if you already hold 5 — no cap). If your tickets fall below 5, they refill to 5 every day at 00:00 KST. Jump in today!

---

## 4. 발송 절차 (승인 후 — 지금은 실행 금지)

1. 시은 님께 **보상 수량(입장권 30장 단독) · 문구(KO/EN) · 대상 조건 · 만료** 확정을 받는다. (수량·원단 제외는 [#47412] 확정)
2. 위 읽기 전용 SQL 로 대상자 수를 다시 확인하고 이 문서에 실측값을 적는다.
3. 클라이언트 `claim_mail_reward`/`grantLocal` 에 `mineTickets` 지원을 넣고 테스트한다.
4. `mailbox_messages` 에 1행 추가(`target_type='all'` + `created_at` 기준 대상은 `claim_mail_reward` 의 `_mail_targets` 가 아니라 **가입일 조건을 따로 거는 별도 발송 방법**이 필요 — 대안: 대상 17명 id 배열을 `target_nicknames` 로 넣는다).
   - `reward_coins = 0`, `reward_tickets = 0`, `reward_items = '[]'::jsonb` (원단 없음), 그리고 신규 필드 `mineTickets: 30` (열 추가 또는 reward_items 항목 `{"id":"mineTickets","amount":30}` 로 설계 확정 필요).
   - `expires_at`: 만료 없음 또는 30일 — **시은 님 확정 필요**.
5. 발송 직후 1명(테스트 계정)으로 수령 → `mine_ticket_ledger` 1행(`delta=30`) · `count` +30 (5장 보유 시 35, 다음 자정에도 35) · 2회 수령 0 확인.
6. 전체 발송 로그와 수령 수를 사무실에 보고.

### 발송 전 체크리스트 (전부 ✓ 전에는 발송 금지)

- [x] 시은 님이 보상 수량 확정 — **입장권 30장 단독 · 자투리 원단 없음** ([#47412])
- [ ] 시은 님이 문구 · 대상 · 만료 확정
- [ ] 대상자 수 SQL 실측 · 기록 (예상 17명과 대조)
- [ ] `mine_stages_p3_migration.sql` 적용 승인 · `mine_ticket_ledger` 테이블 존재
- [ ] `mineTickets` 수령 경로 구현 + 테스트 PASS
- [ ] `MINE_TICKETS_ENFORCED` 전환 시점과 우편 수령 시점 정합 확인 (전환 전에 받아도 단일 풀 `count` 로 쌓임 · 상한 없음)
- [ ] 발송 전 DB 백업(또는 mailbox_messages 행 id 기록)
- [ ] 발송 후 테스트 계정 1명 수령 확인
