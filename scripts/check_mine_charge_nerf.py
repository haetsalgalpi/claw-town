"""새싹 광산 — 쉼터 강화 한도 해제 + 능력 충전 너프 검수 (390×844)

usage: python3 scripts/check_mine_charge_nerf.py [--live]
  --live : https://haetsalgalpi.github.io/claw-town/ 를 연다 (기본은 로컬 서버)

보는 것
  A) 탐험 시작 시 스킬 게이지 50% 충전 · 기본 충전 18칸(신출귀몰 22칸)
  B) 2각 + 자수정 팔찌 + 재능의 발견을 겹쳐도
     일반 재능은 6칸, 치유의 천사·수호천사는 12칸 아래로 내려가지 않는다
  C) 쉼터 강화: 1회성 3종(폭발 전문가·황금 손길·행운의 부적)만 1회,
     커다란 배낭·작은 기적·비상식량·재능의 발견 등은 한도 없이 계속 등장
     · 재능의 발견은 고를 때마다 S.limit 이 1칸만 줄고 설명은 '충전 1칸 단축'
  D) 예전 저장 데이터(limit 없음 / 예전 12) 도 이어가기에서 정상 동작
  E) 콘솔·페이지·요청 오류 0
"""
import json
import os
import sys
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = '--live' in sys.argv
OUT = os.path.join(ROOT, 'screenshots/mine_charge_nerf', 'live' if LIVE else 'local')
os.makedirs(OUT, exist_ok=True)
PREFIX = 'live' if LIVE else 'local'

# 재능 0·1·4·5·7·8·10 (액티브 7종)
DOLLS = ['baby_seal', 'bath_capybara', 'alpaca_baby', 'bath_snail',
         'acorn_squirrel', 'food_banana', 'bath_duck']
TALENT = {'baby_seal': 0, 'bath_capybara': 1, 'alpaca_baby': 4, 'bath_snail': 5,
          'acorn_squirrel': 7, 'food_banana': 8, 'bath_duck': 10}
ACTIVE_K = [0, 1, 4, 5, 7, 8, 10]
BASE_NEED = {0: 18, 1: 18, 4: 22, 5: 18, 7: 18, 8: 18, 10: 18}


def floor_of(k):
    return 12 if k in (1, 7) else 6


SEED = """
(function(){
  const dolls = %s;
  const got = {}; dolls.forEach(d => got[d] = 4);
  const profile = {
    coins: 6200, tickets: 3, pity: 0, tries: 0, streak: 0, got, found: Object.assign({}, got),
    machine: 'a1', theme: 'light', buff: null, foodBuff: null, potatoTotal: 0,
    coinsEarned: 1200, coinsSpent: 300, peakCoins: 5000, shiftsCompleted: 4, dollsSold: 0,
    residentTour: { owner: 'guest', index: 99, done: true, skipped: true, skipGifts: true, attempts: 0 },
    paco: null,
    sandwichOrders: 0, sandwichShifts: 0, sandwichDay: '', sandwichPlays: 0,
    wishGuest: null, wishFountain: null, wishOwner: null,
    pushMachines: null, hiddenTitles: null, collectionClaims: {}, collectionCompleted: {},
    vouchers: {}, mailbox: { coinCredits: 0, ticketCredits: 0 }, mailTitles: {},
    garden: null, mute: true, bgm: false, lastCoin: Date.now(), version: 1,
    workshopTour: { owner: 'guest', index: 99, skipped: true, granted: true },
    featureGuides: { mine: true },
    awakening: {},
    mine: { ore: 400, rainbow: 24, items: [], sets: [null, null, null], next: 1,
      best: 0, relic: 6, first25: true, lastRun: '' },
    workshop: { revision: 7, stock: { cotton: 1800, thread: 1500, cloth: 1200, button: 40, wood: 10,
      fabric: 8, paint: 6, parts: 5, gem: 24, piece: 12 },
      plans: {}, locked: {}, crafted: {}, gift: -1 }
  };
  localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(profile));
  const myroom = {
    v: 1, layout: {}, owned: {}, partner: null, granted: true, welcome: true,
    effectSlots: [null, null, null], unlockedEffectSlots: 3,
    plush: { main_display: dolls.slice(0, 6), special_display: [] }
  };
  localStorage.setItem('claw_town_orig_v1:myroom', JSON.stringify(myroom));
  localStorage.removeItem('claw_town_orig_v1:account');
  Object.keys(localStorage).filter(k => k.indexOf('claw.mine.') === 0).forEach(k => localStorage.removeItem(k));
  localStorage.removeItem('clawtown_lang');
})();
""" % json.dumps(DOLLS)

CLEAR = """() => {
  document.querySelectorAll('.rt-skip').forEach(b => { try { b.click(); } catch(e){} });
  const t = document.getElementById('residentTour');
  if(t){ t.hidden = true; t.style.display = 'none'; }
  document.querySelectorAll('#modal.on, .modal.on').forEach(m => {
    m.classList.remove('on'); m.setAttribute('aria-hidden', 'true');
  });
  try { ClawTown.game.closeDailyBanner && ClawTown.game.closeDailyBanner(); } catch(e){}
  try { ClawTown.game.state.paco = null; } catch(e){}
}"""

errors = []
checks = []


def check(name, ok, detail=None):
    checks.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name +
          ('' if ok else ' :: ' + json.dumps(detail, ensure_ascii=False)[:700]))


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = None
if LIVE:
    BASE = 'https://haetsalgalpi.github.io/claw-town/'
else:
    srv = ThreadingHTTPServer(('127.0.0.1', 0), partial(Q, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

console_errs = []
page_errs = []
failed_req = []


def shot(page, name):
    page.screenshot(path=os.path.join(OUT, PREFIX + '-' + name + '.png'))


def open_guard(page):
    """쉼터 보호 단계(1번 터치)를 통과해 강화 카드를 연다 (2026-12-21 오터치 방지)."""
    page.wait_for_selector('#mnRestGuard.ready #mnRestGo', timeout=4000)
    page.click('#mnRestGo')
    page.wait_for_selector('#mnRestPick.ready .mn-boost', timeout=4000)
    page.wait_for_timeout(60)


def open_mine(page, reload=False):
    if reload:
        page.reload(wait_until='load')
        page.wait_for_timeout(800)
    page.evaluate(CLEAR)
    page.evaluate("() => { ClawTown.game.showScreen('mine'); }")
    page.wait_for_timeout(650)
    page.evaluate(CLEAR)


def pick_party(page, ids):
    """편성 창에서 슬롯을 비우고 인형 카드를 눌러 3마리를 고른다."""
    for _ in range(5):
        btn = page.query_selector('#mnSlots .mn-slot-x')
        if not btn:
            break
        btn.click()
        page.wait_for_timeout(110)
    for did in ids:
        card = page.query_selector('#mnPick [data-pick="%s"]' % did)
        if card:
            card.click()
            page.wait_for_timeout(130)


MEMBER_JS = r"""() => [...document.querySelectorAll('#mnTeam .mn-member')].map(el => {
  const k = +el.getAttribute('data-k');
  const sm = el.querySelector('small');
  const txt = sm ? sm.textContent.trim() : '';
  const m = txt.match(/^(\d+)\/(\d+)$/);
  return { k, text: txt, charge: m ? +m[1] : null, need: m ? +m[2] : null,
    fill: el.style.getPropertyValue('--fill'), ready: el.classList.contains('ready') };
})"""

STATE_JS = r"""() => {
  const S = MineScreen.state;
  return { limit: S.limit, team: S.team.slice(), active: S.active.slice(), charge: S.charge.slice(),
    perks: S.perks.slice(), gate: S.gate, over: S.over, waiting: S.waiting, run: S.currentRun,
    bonus7: Object.assign({}, S.bonus[7] || {}) };
}"""


def read_members(page):
    return page.evaluate(MEMBER_JS)


def needs_after_zero(page):
    """충전을 0으로 두고 다시 그려서 팀 버튼의 '현재/필요' 글자에서 need(k)를 읽는다."""
    page.evaluate("() => { const S = MineScreen.state; S.charge = S.charge.map(() => 0); MineScreen.draw(''); }")
    page.wait_for_timeout(80)
    return read_members(page)


with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    page = ctx.new_page()
    page.on('console', lambda m: console_errs.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: page_errs.append(str(e)))
    page.on('requestfailed', lambda r: failed_req.append(r.url))
    page.set_extra_http_headers({'Cache-Control': 'no-cache', 'Pragma': 'no-cache'})

    # =========================================================
    # 0) 시드 · 광산 입장 · 재능 id 확인
    # =========================================================
    page.goto(BASE, wait_until='load')
    page.wait_for_timeout(600)
    page.evaluate(SEED)
    page.reload(wait_until='load')
    page.wait_for_timeout(800)
    open_mine(page)
    ids = page.evaluate(r"""() => { const out = {}; %s.forEach(id => out[id] = MineData.talentOf(id)); return out; }""" %
                        json.dumps(DOLLS))
    print('TALENTS', json.dumps(ids))
    check('doll_talent_map', ids == TALENT, ids)

    # =========================================================
    # A) 탐험 시작 — 50% 충전 · 기본 need 18칸(신출귀몰 22칸)
    # =========================================================
    pick_party(page, ['baby_seal', 'bath_capybara', 'alpaca_baby'])
    st0 = page.evaluate("() => ({ disabled: document.getElementById('mnStart').disabled, party: MineScreen.ui.party.slice() })")
    check('party_picked_3', st0['party'] == ['baby_seal', 'bath_capybara', 'alpaca_baby'] and not st0['disabled'], st0)
    page.click('#mnStart')
    page.wait_for_timeout(700)
    page.evaluate(CLEAR)
    st = page.evaluate(STATE_JS)
    mem = read_members(page)
    print('START', json.dumps({'state': st, 'mem': mem}, ensure_ascii=False)[:900])
    check('begin_limit_18', st['limit'] == 18, st['limit'])
    check('begin_team_0_1_4', st['team'] == [0, 1, 4], st['team'])
    check('begin_charge_half_0', st['charge'][0] == 9 and st['charge'][1] == 9 and st['charge'][4] == 11, st['charge'])
    byk = {m['k']: m for m in mem}
    check('start_dom_0_is_9_of_18', byk.get(0, {}).get('text') == '9/18', byk.get(0))
    check('start_dom_1_is_9_of_18', byk.get(1, {}).get('text') == '9/18', byk.get(1))
    check('start_dom_4_is_11_of_22', byk.get(4, {}).get('text') == '11/22', byk.get(4))
    check('start_fill_50pct', all(m['fill'] == '50%' for m in mem if m['k'] in (0, 1, 4)), mem)
    check('start_not_ready', all(not m['ready'] for m in mem), mem)
    shot(page, '01-start-50pct')
    mem0 = needs_after_zero(page)
    need0 = {m['k']: m['need'] for m in mem0}
    check('base_need_0_1_4', need0 == {0: 18, 1: 18, 4: 22}, need0)

    # 나머지 액티브 재능의 기본 need(k) = 18 (신출귀몰만 22)
    base_need = {0: 18, 1: 18, 4: 22}
    for party in (['bath_snail', 'acorn_squirrel', 'food_banana'], ['bath_duck', 'baby_seal', 'bath_capybara']):
        page.evaluate("(ids) => { MineScreen.ui.party = ids.slice(); MineScreen.begin(true); }", party)
        page.wait_for_timeout(300)
        ms = needs_after_zero(page)
        print('BASEPARTY', party, json.dumps(ms, ensure_ascii=False)[:500])
        for m in ms:
            base_need[m['k']] = m['need']
        # 50% 시작: charge == floor(need/2)
        page.evaluate("() => { MineScreen.ui.party = MineScreen.state.active.slice(); MineScreen.begin(true); }")
        page.wait_for_timeout(250)
        stx = page.evaluate(STATE_JS)
        for m in read_members(page):
            k = m['k']
            want = BASE_NEED[k]
            check('base_charge_half_%d' % k, stx['charge'][k] == want // 2 and m['text'] == '%d/%d' % (want // 2, want),
                  {'k': k, 'charge': stx['charge'][k], 'text': m['text'], 'want': want})
    print('BASE_NEEDS', json.dumps(base_need))
    check('base_need_all_active_18_except_jump_22', base_need == BASE_NEED, base_need)

    # =========================================================
    # B) 2각 + 자수정 팔찌(최대 강화 lv5 = 4칸) + 재능의 발견 겹침 — 하한
    # =========================================================
    page.evaluate(r"""(dolls) => {
      const p = JSON.parse(localStorage.getItem('claw_town_orig_v1:profile'));
      p.awakening = {};
      p.mine.items = [];
      dolls.forEach((id, i) => {
        p.awakening[id] = 2;                                   /* ★2각 — 충전 2칸 단축 */
        p.mine.items.push({ uid: i + 1, t: 7, lv: 5, owner: id });   /* 자수정 팔찌 lv5 — 본인 충전 −4칸 */
      });
      p.mine.next = 100; p.mine.party = []; p.mine.lastRun = '';
      localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(p));
    }""", DOLLS)
    page.reload(wait_until='load')
    page.wait_for_timeout(800)
    open_mine(page)
    page.evaluate("() => { MineScreen.ui.party = ['baby_seal', 'bath_capybara', 'alpaca_baby']; MineScreen.begin(true); }")
    page.wait_for_timeout(350)
    st2 = page.evaluate(STATE_JS)
    print('STACK_START', json.dumps(st2, ensure_ascii=False)[:600])
    check('stack_bonus7_amethyst_4', st2['bonus7'] == {'0': 4, '1': 4, '4': 4}, st2['bonus7'])
    check('stack_limit_18', st2['limit'] == 18, st2['limit'])
    stk0 = needs_after_zero(page)
    print('STACK0', json.dumps(stk0, ensure_ascii=False)[:500])
    # 18 - 4(팔찌) - 2(2각) = 12 / 12 / 신출귀몰 base 18 - 4 - 2 = 16
    check('stack_no_discovery_need_12_12_16',
          {m['k']: m['need'] for m in stk0} == {0: 12, 1: 12, 4: 16}, stk0)
    check('stack_start_charge_6_6_8', st2['charge'][0] == 6 and st2['charge'][1] == 6 and st2['charge'][4] == 8,
          st2['charge'])

    # 재능의 발견 3회(limit 15): 일반 9 · 치유/수호천사 12(하한) · 신출귀몰 13
    page.evaluate("() => { const S = MineScreen.state; S.perks[5] = 3; S.limit = 15; }")
    d3 = needs_after_zero(page)
    print('STACK_D3', json.dumps(d3, ensure_ascii=False)[:500])
    check('discovery3_need_9_12_13', {m['k']: m['need'] for m in d3} == {0: 9, 1: 12, 4: 13}, d3)

    # 재능의 발견 8회(limit 10): 일반 6(하한) · 치유/수호천사 12(하한) · 신출귀몰 8
    page.evaluate("() => { const S = MineScreen.state; S.perks[5] = 8; S.limit = 10; }")
    d8 = needs_after_zero(page)
    print('STACK_D8', json.dumps(d8, ensure_ascii=False)[:500])
    check('discovery8_need_6_12_8', {m['k']: m['need'] for m in d8} == {0: 6, 1: 12, 4: 8}, d8)
    shot(page, '02-stacked-floor-6-12')

    # 전체 훑기 — limit 18 → -6 까지 내려가도 하한(일반 6 · 치유/수호천사 12)이 지켜지는지,
    # 그리고 값이 공식(floor) 과 정확히 같은지 팀 3조합 × 7재능 전부 확인
    sweep = page.evaluate(r"""() => {
      const S = MineScreen.state;
      const teams = [
        { team: [0, 1, 4], active: ['baby_seal', 'bath_capybara', 'alpaca_baby'] },
        { team: [5, 7, 8], active: ['bath_snail', 'acorn_squirrel', 'food_banana'] },
        { team: [10, 1, 7], active: ['bath_duck', 'bath_capybara', 'acorn_squirrel'] }
      ];
      S.bonus[7] = { 0: 4, 1: 4, 4: 4, 5: 4, 7: 4, 8: 4, 10: 4 };
      const out = [];
      for (let limit = 18; limit >= -6; limit--) {
        teams.forEach(t => {
          S.team = t.team.slice(); S.active = t.active.slice();
          S.limit = limit; S.perks[5] = Math.max(0, 18 - limit);
          S.charge = S.charge.map(() => 0);
          MineScreen.draw('');
          [...document.querySelectorAll('#mnTeam .mn-member')].forEach(el => {
            const k = +el.getAttribute('data-k');
            const mm = (el.querySelector('small').textContent.trim() || '').match(/^(\d+)\/(\d+)$/);
            out.push({ limit, k, need: mm ? +mm[2] : null });
          });
        });
      }
      return out;
    }""")
    print('SWEEP rows', len(sweep))
    bad_floor = []
    bad_formula = []
    for row in sweep:
        k = row['k']
        fl = floor_of(k)
        exp = max(fl, max(fl, row['limit'] + (4 if k == 4 else 0) - 4) - 2)
        if row['need'] is None or row['need'] < fl:
            bad_floor.append(row)
        elif row['need'] != exp:
            bad_formula.append({'row': row, 'expected': exp})
    check('sweep_never_below_floor', not bad_floor, bad_floor[:8])
    check('sweep_matches_floor_formula', not bad_formula, bad_formula[:8])
    sample = {(r['limit'], r['k']): r['need'] for r in sweep if r['limit'] in (18, 15, 10, 0, -6)}
    print('SWEEP_SAMPLE', json.dumps({'%d/%d' % k: v for k, v in sample.items()}))
    check('sweep_sample_limits',
          sample[(18, 0)] == 12 and sample[(18, 1)] == 12 and sample[(18, 4)] == 16 and
          sample[(15, 0)] == 9 and sample[(15, 1)] == 12 and sample[(15, 4)] == 13 and
          sample[(10, 0)] == 6 and sample[(10, 1)] == 12 and sample[(10, 4)] == 8 and
          sample[(10, 7)] == 12 and sample[(10, 5)] == 6 and sample[(10, 8)] == 6 and sample[(10, 10)] == 6 and
          all(sample[(0, k)] == floor_of(k) for k in ACTIVE_K) and
          all(sample[(-6, k)] == floor_of(k) for k in ACTIVE_K),
          {str(k): v for k, v in sample.items()})

    # 하한 화면을 한 장 더 (limit 10 팀 0·1·4)
    page.evaluate("""() => {
      const S = MineScreen.state;
      S.team = [0, 1, 4]; S.active = ['baby_seal', 'bath_capybara', 'alpaca_baby'];
      S.limit = 10; S.perks[5] = 8; S.charge = S.charge.map(() => 0); MineScreen.draw('');
    }""")
    page.wait_for_timeout(200)
    shot(page, '03-floor-team-6-12')

    # 스킬 설명 동기화
    desc = page.evaluate("() => MineData.BOOSTS[5].desc")
    check('boost5_desc_is_1_tile', desc == '충전 1칸 단축', desc)
    en = page.evaluate(r"""() => {
      const prev = I18n.getLang();
      I18n.setLang('en');
      const out = { k: I18n.t('충전 1칸 단축'), old: I18n.t('충전 2칸 단축'),
        base: I18n.t('대각선 포함 최대 5칸 이동 · 기본 충전 22칸') };
      I18n.setLang(prev);
      return out;
    }""")
    print('I18N', json.dumps(en, ensure_ascii=False))
    check('i18n_boost5_en_1_tile', en['k'] == 'Recharge 1 tile sooner' and en['old'] == '충전 2칸 단축', en)
    check('i18n_jump_base_22_en', '22' in en['base'] and 'Base recharge 22 tiles' in en['base'], en)

    # =========================================================
    # C) 쉼터 — 강화 한도 없음 · 재능의 발견 −1칸 · 1회성만 1회
    # =========================================================
    page.evaluate("() => { MineScreen.ui.party = ['baby_seal', 'bath_capybara', 'alpaca_baby']; MineScreen.begin(true); }")
    page.wait_for_timeout(300)
    stc = page.evaluate(STATE_JS)
    check('camp_run_fresh_limit_18', stc['limit'] == 18 and stc['gate'] == 50, stc)

    OLD_CAP = {1: 2, 4: 3, 8: 1, 5: 3, 0: 3, 2: 3}
    ONETIME = (3, 6, 7)
    GOALS = {5: 4, 1: 4, 4: 5, 8: 3, 3: 1}

    def camp_step(g):
        page.evaluate(r"""(g) => {
          const S = MineScreen.state;
          S.y = g - 1; S.x = 3; S.deep = g - 1; S.trail = {};
          S.cap = 300; S.energy = 300;
          S.gate = g; S.over = false; S.settling = false; S.waiting = false; S.armed = false;
          S.grid = new Map();
          for (let j = g - 1; j <= g + 6; j++) S.grid.set(j, [0, 0, 0, 0, 0, 0, 0]);
          MineScreen.draw('');
        }""", g)
        page.click('#mnBoard .mn-cell[data-i="3"][data-j="%d"]' % g)
        page.wait_for_timeout(220)
        return page.evaluate(r"""() => {
          const S = MineScreen.state;
          return { open: document.getElementById('mnRest').open, waiting: S.waiting, gate: S.gate,
            limit: S.limit, perks: S.perks.slice(), title: document.getElementById('mnCamp').textContent,
            cards: [...document.querySelectorAll('#mnCards .mn-boost')].map(c => ({
              boost: +c.getAttribute('data-boost'),
              text: c.textContent.replace(/\s+/g, ' ').trim()
            })) };
        }""")

    counts = {k: 0 for k in range(9)}
    offer_counts = {k: [] for k in range(9)}        # 카드가 나온 순간의 이미 고른 횟수
    limit_trace = [(18, None)]
    reoffered_one_time = []
    bad_cards = []
    camp_shot = False
    camps = 0
    gate = stc['gate']
    while camps < 70 and any(counts[k] < GOALS[k] for k in GOALS):
        info = camp_step(gate)
        cards = info['cards']
        ids_on = [c['boost'] for c in cards]
        if not info['open'] or not info['waiting']:
            bad_cards.append({'camp': camps, 'why': 'camp_did_not_open', 'info': info})
            break
        if len(ids_on) != 3 or len(set(ids_on)) != 3 or any(k < 0 for k in ids_on):
            bad_cards.append({'camp': camps, 'why': 'card_set', 'ids': ids_on})
        for k in ids_on:
            offer_counts[k].append(counts[k])
            if k in ONETIME and counts[k] >= 1:
                reoffered_one_time.append({'camp': camps, 'k': k, 'count': counts[k]})
        if 5 in ids_on and counts[5] < GOALS[5]:
            txt5 = [c['text'] for c in cards if c['boost'] == 5][0]
            if '충전 1칸 단축' not in txt5:
                bad_cards.append({'camp': camps, 'why': 'boost5_text', 'txt': txt5})
        choose = None
        for k in (5, 1, 4, 8, 3):
            if k in ids_on and counts[k] < GOALS[k]:
                choose = k
                break
        if choose is None:
            avail = [k for k in ids_on if not (k in ONETIME and counts[k] >= 1)]
            choose = avail[0] if avail else ids_on[0]
        if not camp_shot and (5 in ids_on or 1 in ids_on):
            shot(page, '04-camp-cards')
            camp_shot = True
        before_limit = info['limit']
        open_guard(page)
        page.click('#mnCards .mn-boost[data-boost="%d"]' % choose)
        page.wait_for_timeout(220)
        post = page.evaluate(STATE_JS)
        counts[choose] += 1
        if choose == 5:
            limit_trace.append((before_limit, post['limit']))
        if post['waiting'] or post['over'] or post['gate'] != gate + 50:
            bad_cards.append({'camp': camps, 'why': 'after_pick', 'choose': choose, 'post': post})
            break
        gate = post['gate']
        camps += 1

    print('CAMPS', camps, 'counts', json.dumps(counts))
    print('OFFERS', json.dumps({str(k): v for k, v in offer_counts.items() if v}))
    print('LIMIT_TRACE', limit_trace)
    check('camp_loop_completed', camps < 70 and all(counts[k] >= GOALS[k] for k in GOALS), {'camps': camps, 'counts': counts})
    check('camp_cards_always_three_real', not bad_cards, bad_cards[:5])

    # 재능의 발견: 고를 때마다 1칸씩만 감소 (18→17→16→15→14)
    steps = [(a, b) for a, b in limit_trace[1:]]
    check('discovery_reduces_limit_by_1_each',
          steps == [(18, 17), (17, 16), (16, 15), (15, 14)], limit_trace)
    check('discovery_picked_4_times', counts[5] == 4, counts[5])

    # 예전 상한에 닿은 뒤에도 계속 등장 (커다란 배낭 1 · 작은 기적 4 · 비상식량 8 · 재능의 발견 5)
    offered_at_or_past_old = {k: max(offer_counts[k]) if offer_counts[k] else -1 for k in OLD_CAP}
    print('OFFERED_AT_OR_PAST_OLD_CAP', json.dumps(offered_at_or_past_old))
    check('backpack_offered_past_old_cap_2', offered_at_or_past_old[1] >= 2 and counts[1] >= 4,
          {'offered_at': offer_counts[1], 'picked': counts[1]})
    check('small_miracle_offered_past_old_cap_3', offered_at_or_past_old[4] >= 3 and counts[4] >= 5,
          {'offered_at': offer_counts[4], 'picked': counts[4]})
    check('emergency_ration_offered_past_old_cap_1', offered_at_or_past_old[8] >= 1 and counts[8] >= 3,
          {'offered_at': offer_counts[8], 'picked': counts[8]})
    check('discovery_offered_past_old_cap_3', offered_at_or_past_old[5] >= 3,
          {'offered_at': offer_counts[5], 'picked': counts[5]})
    # 1회성 3종은 한 번 고른 뒤 다시 나오지 않는다
    check('one_time_boost_3_offered_and_then_never', counts[3] == 1 and not reoffered_one_time,
          {'picked': counts[3], 'reoffered': reoffered_one_time[:5]})
    check('one_time_boosts_never_reoffered', not any(r['k'] in ONETIME for r in reoffered_one_time),
          reoffered_one_time[:5])
    # perks 가 예전 상한을 넘어선 값이 실제로 있다
    final_perks = page.evaluate("() => MineScreen.state.perks.slice()")
    print('FINAL_PERKS', json.dumps(final_perks))
    check('perks_past_old_caps',
          final_perks[1] >= 3 and final_perks[4] >= 4 and final_perks[8] >= 2, final_perks)

    # =========================================================
    # D) 예전 저장 데이터와의 호환 — limit 없음(→18) / limit 12(그대로 동작)
    # =========================================================
    page.evaluate("() => { MineScreen.ui.party = ['baby_seal', 'bath_capybara', 'alpaca_baby']; MineScreen.begin(true); }")
    page.wait_for_timeout(300)
    saved = page.evaluate(r"""() => {
      const k = Object.keys(localStorage).find(k => k.indexOf('claw.mine.run') === 0);
      return k ? { key: k, data: JSON.parse(localStorage.getItem(k)) } : null;
    }""")
    check('run_checkpoint_exists', bool(saved and saved['data'].get('currentRun')), saved and saved['key'])

    # D1) limit 필드가 없는 예전 저장 → 18 로 기본값
    page.evaluate(r"""(key) => {
      const d = JSON.parse(localStorage.getItem(key));
      delete d.limit;
      localStorage.setItem(key, JSON.stringify(d));
    }""", saved['key'])
    open_mine(page, reload=True)
    page.wait_for_timeout(300)
    r1 = page.evaluate("() => { const S = MineScreen.state; return { limit: S.limit, run: S.currentRun, over: S.over, active: S.active.slice(), team: S.team.slice() }; }")
    print('RESTORE_NO_LIMIT', json.dumps(r1, ensure_ascii=False))
    check('restore_missing_limit_defaults_18', r1['limit'] == 18 and r1['run'] == saved['data']['currentRun'], r1)

    # D2) 예전 세이브에 limit: 12 가 들어 있어도 이어가기가 정상 동작
    page.evaluate("() => MineScreen.draw('')")
    page.wait_for_timeout(120)
    page.evaluate(r"""(key) => {
      const d = JSON.parse(localStorage.getItem(key));
      d.limit = 12;
      localStorage.setItem(key, JSON.stringify(d));
    }""", saved['key'])
    open_mine(page, reload=True)
    page.wait_for_timeout(300)
    r2 = page.evaluate("() => { const S = MineScreen.state; return { limit: S.limit, run: S.currentRun, over: S.over, active: S.active.slice(), team: S.team.slice() }; }")
    print('RESTORE_OLD_LIMIT_12', json.dumps(r2, ensure_ascii=False))
    check('restore_old_limit_12_kept_and_runs', r2['limit'] == 12 and r2['run'] == saved['data']['currentRun'] and r2['team'] == [0, 1, 4], r2)
    ms12 = needs_after_zero(page)
    print('OLD12_NEEDS', json.dumps(ms12, ensure_ascii=False)[:500])
    check('old_limit_12_needs_respect_floor',
          {m['k']: m['need'] for m in ms12} == {0: 6, 1: 12, 4: 10}, ms12)
    # 정리 — 이어가기 세이브 제거
    page.evaluate("() => Object.keys(localStorage).filter(k => k.indexOf('claw.mine.run') === 0).forEach(k => localStorage.removeItem(k))")

    # =========================================================
    # E) 오류 0
    # =========================================================
    bad_req = [u for u in failed_req if '/index.html' not in u and 'supabase.co' not in u]
    check('no_console_errors', not console_errs, console_errs[:5])
    check('no_page_errors', not page_errs, page_errs[:5])
    check('no_failed_requests', not bad_req, bad_req[:5])
    b.close()

if srv:
    srv.shutdown()

fails = [c for c in checks if not c[1]]
print('\n==== SUMMARY %d/%d ====' % (len(checks) - len(fails), len(checks)))
for name, ok, detail in fails:
    print('FAIL', name, json.dumps(detail, ensure_ascii=False)[:400] if detail else '')
sys.exit(1 if fails else 0)
