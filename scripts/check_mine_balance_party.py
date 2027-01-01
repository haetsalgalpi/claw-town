"""새싹 광산 — 심층 밸런스 패치 + 마지막 탐험대 유지 검수 (390×844)

usage: python3 scripts/check_mine_balance_party.py [--live]
  --live : https://haetsalgalpi.github.io/claw-town/ 를 연다 (기본은 로컬 서버)

보는 것
  A) 심층 밸런스
     - 쉼터 간격 50m (처음 50m → 다음 100m), 49m에서는 쉼터가 열리지 않는다
     - 강화 상한: 1회성 3종(폭발 전문가·황금 손길·행운의 부적)만 1회, 나머지 6종은 무제한
       (커다란 배낭·작은 기적·비상식량 포함 — 예전 상한 수치를 넘겨도 계속 나오고 골라진다)
     - depthCost: 600m +5, 650m +6 (상한 +4 해제)
     - 250m+ 지형에 용암이 있고, 350m·500m로 갈수록 암석+용암 밀도가 오른다
     - 250m+ 별빛 은하굴에 황금 버섯·땅굴이 없다
     - 파괴의 화신 폭파: 중심 칸은 회복 전체, 함께 캐인 8칸은 회복 절반
  B) 마지막 탐험대 유지
     - 3마리를 고르면 프로필(game.mine.party)과 localStorage(claw.mine.party.v1:*)에 저장
     - 새로고침 후에도 같은 3마리가 상위 슬롯에 그대로 남는다
     - 편성 창을 닫았다 다시 열어도 유지, 다른 인형을 고르면 새 편성으로 저장
     - 탐험 시작·탐험 중 새로고침·이어가기에서도 같은 탐험대가 유지된다
     - 없는 인형·미보유 인형·같은 재능 중복은 복원할 때 걸러진다
  C) 콘솔·페이지 오류 0
"""
import json
import os
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = '--live' in sys.argv
OUT = os.path.join(ROOT, 'screenshots/mine_balance2', 'live' if LIVE else 'local')
os.makedirs(OUT, exist_ok=True)
PREFIX = 'live' if LIVE else 'local'

DOLLS = ['baby_seal', 'bath_capybara', 'alpaca_baby', 'acorn_squirrel', 'abyssinian',
         'mainecoon', 'ragdoll', 'siamese', 'tuxedo', 'cheesetabby', 'redpanda',
         'quokka', 'fluffy_fox', 'melon_frog']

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
    plush: { main_display: ['baby_seal', 'bath_capybara', 'alpaca_baby'], special_display: [] }
  };
  localStorage.setItem('claw_town_orig_v1:myroom', JSON.stringify(myroom));
  localStorage.removeItem('claw_town_orig_v1:account');
  Object.keys(localStorage).filter(k => k.indexOf('claw.mine.') === 0).forEach(k => localStorage.removeItem(k));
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


def pass_guard(page):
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


def party_state(page):
    return page.evaluate("""() => {
      const U = MineScreen.ui;
      return {
        party: U.party.slice(),
        slots: [...document.querySelectorAll('#mnSlots .mn-slot.filled')].map(s => {
          const img = s.querySelector('img');
          return img ? (img.getAttribute('src') || '').split('/').pop().replace('.png', '') : '';
        }),
        emptySlots: document.querySelectorAll('#mnSlots .mn-slot:not(.filled)').length,
        startDisabled: document.getElementById('mnStart').disabled,
        panelOpen: document.getElementById('mnPanel').open,
        profileParty: (JSON.parse(localStorage.getItem('claw_town_orig_v1:profile') || '{}').mine || {}).party || null,
        lsKeys: Object.keys(localStorage).filter(k => k.indexOf('claw.mine.party') === 0)
          .map(k => ({ key: k, value: JSON.parse(localStorage.getItem(k)) }))
      };
    }""")


with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    page = ctx.new_page()
    page.on('console', lambda m: console_errs.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: page_errs.append(str(e)))
    page.on('requestfailed', lambda r: failed_req.append(r.url))
    page.set_extra_http_headers({'Cache-Control': 'no-cache', 'Pragma': 'no-cache'})

    # =========================================================
    # 0) 시드 · 광산 입장
    # =========================================================
    page.goto(BASE, wait_until='load')
    page.wait_for_timeout(500)
    page.evaluate(SEED)
    page.reload(wait_until='load')
    page.wait_for_timeout(800)
    open_mine(page)

    st = party_state(page)
    print('BOOT', json.dumps(st, ensure_ascii=False)[:500])
    check('panel_opens_on_enter', st['panelOpen'], st)

    # =========================================================
    # 1) 탐험대 선택 → 저장 → 새로고침 → 그대로 복원
    # =========================================================
    # 슬롯 비우기
    for _ in range(5):
        btn = page.query_selector('#mnSlots .mn-slot-x')
        if not btn:
            break
        btn.click()
        page.wait_for_timeout(120)
    st = party_state(page)
    check('party_cleared', st['party'] == [] and st['startDisabled'], st)

    for did in ('baby_seal', 'bath_capybara', 'alpaca_baby'):
        card = page.query_selector('#mnPick [data-pick="%s"]' % did)
        check('card_visible_' + did, bool(card), did)
        if card:
            card.click()
            page.wait_for_timeout(150)

    want = ['baby_seal', 'bath_capybara', 'alpaca_baby']
    st = party_state(page)
    print('PICKED', json.dumps(st, ensure_ascii=False)[:700])
    check('picked_three_in_order', st['party'] == want, st['party'])
    check('slots_show_picked', st['slots'] == want, st['slots'])
    check('start_enabled_with_three', not st['startDisabled'], st['startDisabled'])
    check('saved_to_profile_party', st['profileParty'] == want, st['profileParty'])
    check('saved_to_localstorage_fallback',
          any(x['value'] == want for x in st['lsKeys']), st['lsKeys'])
    shot(page, '01-party-selected')

    # 새로고침 → 같은 3마리
    open_mine(page, reload=True)
    page.wait_for_timeout(400)
    st = party_state(page)
    print('RELOADED', json.dumps(st, ensure_ascii=False)[:700])
    check('reload_restores_party', st['party'] == want, st['party'])
    check('reload_restores_slots', st['slots'] == want, st['slots'])
    check('reload_panel_open', st['panelOpen'], st['panelOpen'])
    check('reload_start_enabled', not st['startDisabled'], st['startDisabled'])
    shot(page, '02-party-restored-after-reload')

    # 편성 창 닫았다 다시 열기
    page.click('#mnPanelClose')
    page.wait_for_timeout(300)
    open_mine(page)
    st = party_state(page)
    check('reopen_keeps_party', st['party'] == want and st['slots'] == want, st)

    # 다른 인형으로 바꾸면 그것도 저장/복원
    card = page.query_selector('#mnPick [data-pick="tuxedo"]')
    if card:
        card.click()
        page.wait_for_timeout(200)
    want2 = ['bath_capybara', 'alpaca_baby', 'tuxedo']
    st = party_state(page)
    check('change_party_updates', st['party'] == want2 and st['profileParty'] == want2, st)
    open_mine(page, reload=True)
    page.wait_for_timeout(400)
    st = party_state(page)
    check('reload_restores_changed_party', st['party'] == want2 and st['slots'] == want2, st)
    shot(page, '03-party-changed-restored')

    # 탐험 시작 → 시작 시 저장 확인, 50m 쉼터 간격
    page.click('#mnStart')
    page.wait_for_timeout(700)
    info = page.evaluate("""() => {
      const S = MineScreen.state;
      return { gate: S.gate, over: S.over, waiting: S.waiting, active: S.active.slice(),
        next: document.getElementById('mnNext').textContent,
        party: MineScreen.ui.party.slice(),
        profileParty: (JSON.parse(localStorage.getItem('claw_town_orig_v1:profile')).mine || {}).party };
    }""")
    print('START', json.dumps(info, ensure_ascii=False)[:600])
    check('begin_gate_50', info['gate'] == 50, info['gate'])
    check('begin_next_text_50m', '쉼터 50m' in info['next'], info['next'])
    check('begin_active_matches_party', info['active'] == want2, info['active'])
    check('begin_saves_party', info['profileParty'] == want2, info['profileParty'])

    # 탐험 중 새로고침 → 이어가기에서도 같은 탐험대
    open_mine(page, reload=True)
    page.wait_for_timeout(400)
    info2 = page.evaluate("""() => {
      const S = MineScreen.state;
      return { currentRun: S.currentRun, active: S.active.slice(), party: MineScreen.ui.party.slice(),
        gate: S.gate, over: S.over, note: document.getElementById('mnNote').textContent };
    }""")
    print('RESUME', json.dumps(info2, ensure_ascii=False)[:500])
    check('resume_run_keeps_team', info2['active'] == want2 and info2['party'] == want2, info2)
    check('resume_run_gate_50', info2['gate'] == 50, info2['gate'])
    shot(page, '04-resumed-run')

    # =========================================================
    # 2) 잘못된 저장값 거르기 (없는 인형 · 중복 재능 · 미보유)
    # =========================================================
    def try_restore(raw_party):
        page.evaluate("""(ids) => {
          const p = JSON.parse(localStorage.getItem('claw_town_orig_v1:profile'));
          p.mine.party = ids;
          p.mine.lastRun = '';
          localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(p));
          localStorage.setItem('claw.mine.party.v1:guest', JSON.stringify(ids));
          Object.keys(localStorage).filter(k => k.indexOf('claw.mine.run') === 0).forEach(k => localStorage.removeItem(k));
        }""", raw_party)
        open_mine(page, reload=True)
        page.wait_for_timeout(300)
        return party_state(page)

    s1 = try_restore(['nonexistent_doll', 'siamese', 'bath_capybara'])
    check('filter_unknown_id', s1['party'] == ['siamese', 'bath_capybara'], s1['party'])
    check('filter_unknown_updates_profile', s1['profileParty'] == ['siamese', 'bath_capybara'], s1['profileParty'])
    s2 = try_restore(['baby_seal', 'siamese', 'bath_capybara'])
    check('filter_duplicate_talent', s2['party'] == ['baby_seal', 'bath_capybara'], s2['party'])
    s3 = try_restore(['paint_creator', 'bath_capybara', 'alpaca_baby'])
    check('filter_unowned_doll', s3['party'] == ['bath_capybara', 'alpaca_baby'], s3['party'])

    # =========================================================
    # 3) 심층 밸런스 — 쉼터 50m · 강화 상한 · 보양식 폴백
    # =========================================================
    page.evaluate("""() => {
      MineScreen.ui.party = ['baby_seal', 'bath_capybara', 'alpaca_baby'];
      MineScreen.begin(true);
    }""")
    page.wait_for_timeout(400)
    page.evaluate(CLEAR)
    base = page.evaluate("""() => {
      const S = MineScreen.state;
      return { gate: S.gate, next: document.getElementById('mnNext').textContent,
        perks: S.perks.slice(), team: S.team.slice(), active: S.active.slice() };
    }""")
    print('BASE', json.dumps(base, ensure_ascii=False)[:400])
    check('fresh_begin_gate_50', base['gate'] == 50, base)

    # 48 → 49 (쉼터 아님) → 50 (쉼터)
    page.evaluate("""() => {
      const S = MineScreen.state;
      S.seed = 20261218;
      S.y = 48; S.x = 3; S.deep = 49; S.trail = {}; S.energy = 30; S.cap = 30;
      S.gate = 50; S.over = false; S.settling = false; S.waiting = false; S.armed = false;
      S.perks = new Array(9).fill(0); S.lives = 0; S.used = false; S.pHistory = null;
      S.historyList = []; S.grid = new Map();
      for(let j = 48; j <= 55; j++) S.grid.set(j, [0,0,0,0,0,0,0]);
      MineScreen.draw('');
    }""")
    page.click('#mnBoard .mn-cell[data-i="3"][data-j="49"]')
    page.wait_for_timeout(300)
    at49 = page.evaluate("""() => {
      const S = MineScreen.state;
      return { open: document.getElementById('mnRest').open, waiting: S.waiting,
        y: S.y, deep: S.deep, gate: S.gate };
    }""")
    check('no_camp_at_49m', not at49['open'] and not at49['waiting'] and at49['y'] == 49 and at49['gate'] == 50, at49)

    page.click('#mnBoard .mn-cell[data-i="3"][data-j="50"]')
    page.wait_for_timeout(350)
    camp50 = page.evaluate("""() => {
      const S = MineScreen.state;
      return { open: document.getElementById('mnRest').open, waiting: S.waiting,
        title: document.getElementById('mnCamp').textContent, gate: S.gate,
        guardHidden: document.getElementById('mnRestGuard').hidden,
        pickHidden: document.getElementById('mnRestPick').hidden,
        stage: MineScreen.restStage(),
        cards: [...document.querySelectorAll('#mnCards .mn-boost')].map(c => ({
          boost: c.getAttribute('data-boost'), text: c.textContent.replace(/\\s+/g, ' ').trim(),
          hasImg: !!c.querySelector('img')
        })) };
    }""")
    print('CAMP50', json.dumps(camp50, ensure_ascii=False)[:700])
    check('camp_opens_at_50m', camp50['open'] and camp50['waiting'], camp50)
    check('camp_title_50m', '50 m 쉼터' in camp50['title'], camp50['title'])
    check('camp_next_gate_100', camp50['gate'] == 100, camp50['gate'])
    check('camp_guard_first', (not camp50['guardHidden']) and camp50['pickHidden'] and camp50['stage'] == 'guard', camp50)
    check('camp_three_real_cards',
          len(camp50['cards']) == 3 and all(int(c['boost']) >= 0 and c['hasImg'] for c in camp50['cards']), camp50['cards'])
    shot(page, '05-camp-50m-guard')
    pass_guard(page)
    shot(page, '05b-camp-50m-cards')
    page.click('#mnCards .mn-boost')
    page.wait_for_timeout(300)
    after50 = page.evaluate("""() => {
      const S = MineScreen.state;
      return { open: document.getElementById('mnRest').open, waiting: S.waiting,
        gate: S.gate, perks: S.perks.slice(), history: S.historyList.slice(), over: S.over };
    }""")
    check('camp_choice_closes_and_keeps_gate_100',
          not after50['open'] and not after50['waiting'] and after50['gate'] == 100 and sum(after50['perks']) == 1, after50)

    # 다음 쉼터는 100m
    page.evaluate("""() => {
      const S = MineScreen.state;
      S.y = 99; S.x = 3; S.deep = 99; S.trail = {}; S.energy = 30; S.cap = 30;
      S.over = false; S.settling = false; S.waiting = false; S.armed = false;
      S.grid = new Map();
      for(let j = 99; j <= 105; j++) S.grid.set(j, [0,0,0,0,0,0,0]);
      MineScreen.draw('');
    }""")
    page.click('#mnBoard .mn-cell[data-i="3"][data-j="100"]')
    page.wait_for_timeout(350)
    camp100 = page.evaluate("""() => {
      const S = MineScreen.state;
      return { open: document.getElementById('mnRest').open, title: document.getElementById('mnCamp').textContent,
        gate: S.gate, stage: MineScreen.restStage(),
        cards: [...document.querySelectorAll('#mnCards .mn-boost')].map(c => c.getAttribute('data-boost')) };
    }""")
    check('camp_at_100m', camp100['open'] and '100 m 쉼터' in camp100['title'] and camp100['gate'] == 150 and camp100['stage'] == 'guard', camp100)
    pass_guard(page)
    page.click('#mnCards .mn-boost')
    page.wait_for_timeout(250)

    # --- 예전 상한 수치에 닿은 상태: 무제한 강화 3종이 계속 나오고, 골라도 횟수가 더 올라간다 ---
    page.evaluate("""() => {
      const S = MineScreen.state;
      S.perks = [3, 2, 3, 1, 3, 3, 1, 1, 1];
      S.lives = 0; S.historyList = [];
      S.y = 149; S.x = 3; S.deep = 149; S.trail = {}; S.energy = 8; S.cap = 30;
      S.gate = 150; S.over = false; S.settling = false; S.waiting = false; S.armed = false;
      S.grid = new Map();
      for(let j = 149; j <= 155; j++) S.grid.set(j, [0,0,0,0,0,0,0]);
      MineScreen.draw('');
    }""")
    page.click('#mnBoard .mn-cell[data-i="3"][data-j="150"]')
    page.wait_for_timeout(350)
    uncapped = page.evaluate("""() => {
      const S = MineScreen.state;
      const cards = [...document.querySelectorAll('#mnCards .mn-boost')].map(c => ({
        boost: +c.getAttribute('data-boost'), text: c.textContent.replace(/\\s+/g, ' ').trim(),
        hasImg: !!c.querySelector('img')
      }));
      return { open: document.getElementById('mnRest').open, waiting: S.waiting, gate: S.gate,
        energy: S.energy, perks: S.perks.slice(), cards };
    }""")
    print('UNCAPPED', json.dumps(uncapped, ensure_ascii=False)[:600])
    shots = [c['boost'] for c in uncapped['cards']]
    check('old_caps_still_offer_three_real_cards',
          uncapped['open'] and len(shots) == 3 and all(s in (0, 1, 2, 4, 5, 8) for s in shots) and
          all(c['hasImg'] for c in uncapped['cards']), shots)
    check('no_fallback_when_unlimited_remain', '-1' not in shots, shots)
    shot(page, '06-camp-unlimited-cards-guard')
    pass_guard(page)
    shot(page, '06b-camp-unlimited-cards')
    pick = shots[0]
    before_pick = uncapped['perks'][pick]
    page.click('#mnCards .mn-boost[data-boost="%d"]' % pick)
    page.wait_for_timeout(350)
    after_un = page.evaluate("""() => {
      const S = MineScreen.state;
      return { open: document.getElementById('mnRest').open, waiting: S.waiting, gate: S.gate,
        perks: S.perks.slice(), over: S.over };
    }""")
    check('unlimited_boost_picked_past_old_cap',
          not after_un['open'] and not after_un['waiting'] and after_un['gate'] == 200
          and after_un['perks'][pick] == before_pick + 1,
          {'pick': pick, 'before': before_pick, 'after': after_un})

    # --- 1회성 강화 하나만 남은 상태(황금 손길 k=6 = 0): 3장 모두 진짜 강화 카드 ---
    page.evaluate("""() => {
      const S = MineScreen.state;
      S.perks = [3, 2, 3, 1, 3, 3, 0, 1, 1];
      S.y = 199; S.x = 3; S.deep = 199; S.trail = {}; S.energy = 20; S.cap = 30;
      S.gate = 200; S.over = false; S.settling = false; S.waiting = false; S.armed = false;
      S.grid = new Map();
      for(let j = 199; j <= 205; j++) S.grid.set(j, [0,0,0,0,0,0,0]);
      MineScreen.draw('');
    }""")
    page.click('#mnBoard .mn-cell[data-i="3"][data-j="200"]')
    page.wait_for_timeout(350)
    partial = page.evaluate("""() => {
      const S = MineScreen.state;
      return { open: document.getElementById('mnRest').open, gate: S.gate,
        cards: [...document.querySelectorAll('#mnCards .mn-boost')].map(c => c.getAttribute('data-boost')) };
    }""")
    print('PARTIAL', json.dumps(partial, ensure_ascii=False)[:400])
    check('partial_cards_all_real',
          partial['open'] and len(partial['cards']) == 3 and all(int(c) >= 0 for c in partial['cards']), partial['cards'])
    pass_guard(page)
    pick2 = int(partial['cards'][0])
    page.click('#mnCards .mn-boost[data-boost="%d"]' % pick2)
    page.wait_for_timeout(300)
    after_partial = page.evaluate("""() => {
      const S = MineScreen.state;
      return { open: document.getElementById('mnRest').open, waiting: S.waiting, gate: S.gate,
        perks: S.perks.slice(), over: S.over };
    }""")
    check('partial_choice_closes_camp_250',
          not after_partial['open'] and after_partial['gate'] == 250, after_partial)

    # =========================================================
    # 4) depthCost 상한 해제
    # =========================================================
    def next_at(y):
        return page.evaluate("""(y) => {
          const S = MineScreen.state;
          S.y = y; S.deep = y; S.x = 3; S.trail = {};
          S.over = false; S.settling = false; S.waiting = false; S.armed = false;
          S.grid = new Map();
          MineScreen.draw('');
          return { next: document.getElementById('mnNext').textContent,
            depth: document.getElementById('mnDepth').textContent,
            zone: document.getElementById('mnZone').textContent };
        }""", y)

    d600 = next_at(600)
    d650 = next_at(650)
    d150 = next_at(150)
    d250 = next_at(250)
    print('DEPTHCOST', json.dumps({'150': d150['next'], '250': d250['next'], '600': d600['next'], '650': d650['next']}, ensure_ascii=False))
    check('depthcost_600_is_5', '비용 +5' in d600['next'], d600)
    check('depthcost_650_is_6_uncapped', '비용 +6' in d650['next'], d650)
    check('depthcost_150_is_1', '비용 +1' in d150['next'], d150)
    check('depthcost_250_is_2', '비용 +2' in d250['next'], d250)
    check('deep_zone_title', d600['zone'] == '별빛 은하굴' and d600['depth'] == '600 m', d600)
    shot(page, '07-deep-600m')

    # =========================================================
    # 5) 심층 지형 밀도 (고정 시드)
    # =========================================================
    density = page.evaluate("""() => {
      const S = MineScreen.state;
      S.seed = 20261218;
      S.perks = new Array(9).fill(0); S.lives = 0; S.shield = 0; S.used = true;
      S.over = false; S.settling = false; S.waiting = false; S.armed = false;
      const out = {};
      [100, 150, 250, 350, 500].forEach(y => {
        S.y = y; S.deep = y; S.x = 3; S.trail = {}; S.grid = new Map();
        MineScreen.draw('');
        const cells = [...document.querySelectorAll('#mnBoard .mn-cell[data-j]')].filter(c => {
          const j = +c.getAttribute('data-j'); return j >= y && j <= y + 5;
        });
        const counts = {}; let cost = 0;
        cells.forEach(c => {
          const t = +c.getAttribute('data-t'); counts[t] = (counts[t] || 0) + 1;
          cost += (MineData.TILES[t].cost || 0);
        });
        out[y] = { n: cells.length, counts, avgBaseCost: +(cost / cells.length).toFixed(2),
          lava: counts[12] || 0, rock: counts[2] || 0,
          golden: counts[15] || 0, tunnel: counts[10] || 0 };
      });
      return out;
    }""")
    print('DENSITY', json.dumps(density, ensure_ascii=False))
    check('zone250_has_lava', density['250']['lava'] > 0, density['250'])
    check('zone250_has_more_rock', density['250']['rock'] > density['100']['rock'], {'100': density['100'], '250': density['250']})
    check('zone250_harder_avg_cost', density['250']['avgBaseCost'] > density['100']['avgBaseCost'],
          {'100': density['100']['avgBaseCost'], '250': density['250']['avgBaseCost']})
    check('zone350_harder_than_150',
          (density['350']['lava'] + density['350']['rock']) > (density['150']['lava'] + density['150']['rock']),
          {'150': density['150'], '350': density['350']})
    check('zone500_harder_than_250',
          (density['500']['lava'] + density['500']['rock']) > (density['250']['lava'] + density['250']['rock']),
          {'250': density['250'], '500': density['500']})
    check('deep_no_golden_mushroom',
          density['250']['golden'] == 0 and density['350']['golden'] == 0 and density['500']['golden'] == 0,
          {k: density[k]['golden'] for k in density})
    check('deep_no_tunnel',
          density['250']['tunnel'] == 0 and density['350']['tunnel'] == 0 and density['500']['tunnel'] == 0,
          {k: density[k]['tunnel'] for k in density})
    # 250m (별빛 은하굴) 화면을 실제로 담아 둔다
    page.evaluate("""() => {
      const S = MineScreen.state;
      S.y = 250; S.deep = 250; S.x = 3; S.trail = {}; S.grid = new Map();
      S.energy = 24; S.cap = 40; MineScreen.draw('');
    }""")
    page.wait_for_timeout(300)
    shot(page, '08-zone5-250m')

    # =========================================================
    # 6) 파괴의 화신 — 함께 캐인 칸은 회복 절반
    # =========================================================
    page.evaluate("""() => {
      const S = MineScreen.state;
      S.seed = 987654321;
      S.perks = new Array(9).fill(0); S.lives = 0; S.shield = 0; S.used = true;
      S.x = 3; S.y = 0; S.deep = 1; S.trail = {}; S.energy = 10; S.cap = 100;
      S.gate = 50; S.over = false; S.settling = false; S.waiting = false;
      S.armed = true; S.grade = 'normal'; S.loot = 0; S.rare = 0; S.relic = 0;
      S.grid = new Map();
      for(let j = 0; j <= 4; j++) S.grid.set(j, [4,4,4,4,4,4,4]);
      MineScreen.draw('');
    }""")
    page.click('#mnBoard .mn-cell[data-i="3"][data-j="1"]')
    page.wait_for_timeout(400)
    blast = page.evaluate("""() => {
      const S = MineScreen.state;
      return { energy: S.energy, cap: S.cap, y: S.y, x: S.x, armed: S.armed, over: S.over,
        bonus9: S.bonus[9] || 0, perks2: S.perks[2] || 0 };
    }""")
    print('BLAST', json.dumps(blast, ensure_ascii=False))
    full_heal = 6 + blast['bonus9'] + 3 * blast['perks2']
    # 0각 파괴의 화신은 십자(중심 + 상하좌우 4칸) — 간접 4칸은 회복 절반
    expect_blast = 10 + full_heal + 4 * (full_heal // 2)
    check('blast_indirect_energy_halved', blast['energy'] == expect_blast,
          {'energy': blast['energy'], 'expect': expect_blast, 'old_full': 10 + full_heal + 4 * full_heal})
    check('blast_old_full_would_overfill', blast['energy'] < 10 + 9 * full_heal, blast)

    # 직접 밟은 버섯은 절반이 아니다
    page.evaluate("""() => {
      const S = MineScreen.state;
      S.x = 3; S.y = 0; S.deep = 1; S.trail = {}; S.energy = 10; S.cap = 100;
      S.armed = false; S.grade = 'normal'; S.over = false; S.settling = false; S.waiting = false;
      S.gate = 50; S.grid = new Map();
      S.grid.set(0, [0,0,0,0,0,0,0]);
      S.grid.set(1, [0,0,0,4,0,0,0]);
      MineScreen.draw('');
    }""")
    page.click('#mnBoard .mn-cell[data-i="3"][data-j="1"]')
    page.wait_for_timeout(350)
    direct = page.evaluate("""() => { const S = MineScreen.state; return { energy: S.energy, y: S.y }; }""")
    check('direct_mushroom_full_heal', direct['energy'] == 10 + full_heal, direct)

    # =========================================================
    # 7) 안내 문구 · 최종 화면 · 오류
    # =========================================================
    page.click('#mnHelp')
    page.wait_for_timeout(400)
    guide = page.evaluate("""() => document.getElementById('mnBook').textContent.replace(/\\s+/g, ' ')""")
    check('guide_mentions_uncapped_depth_cost',
          '150m부터 100m마다 유료 채굴 비용이 +1씩 계속 늘어나고' in guide and '50m마다 쉼터' in guide,
          guide[:300])
    page.click('#mnGuideClose')
    page.wait_for_timeout(200)

    # 깊은 층 + 편성 화면 스크린샷 (라이브 보고용)
    page.evaluate("""() => {
      const S = MineScreen.state;
      S.y = 162; S.deep = 162; S.x = 3; S.trail = {}; S.energy = 18; S.cap = 34;
      S.grid = new Map(); MineScreen.draw('');
    }""")
    page.wait_for_timeout(300)
    shot(page, '09-mine-162m')

    open_mine(page, reload=True)
    page.wait_for_timeout(400)
    shot(page, '10-party-modal-final')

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
