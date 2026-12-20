"""새싹 광산 — 쉼터 50m 간격 + 쉼터 선택 오터치 방지 검수 (390×844 터치)

usage: python3 scripts/check_mine_shelter_guard.py [--live]
  --live : https://haetsalgalpi.github.io/claw-town/ 를 연다 (기본은 로컬 서버)

보는 것
  A) 쉼터 간격 50m
     - 새 탐험: 게이트 50m · 상단 '쉼터 50m' · 안내판 '50m마다 쉼터가 나와요'
     - 49m에서는 쉼터가 열리지 않고, 50m에서 열린다 (다음 게이트 100m)
     - 100m·150m 쉼터도 열리고 게이트가 50m씩 늘어난다
  B) 선택 오터치 방지 (터치 1번 보호)
     - 쉼터가 뜨면 강화 카드가 바로 열리지 않고 보호 단계(#mnRestGuard)가 먼저 뜬다
     - 보호 단계 문구: '🏕️ 쉼터에 도착했어요!' + '특수능력 고르기' 버튼만 있고, 안내 한 줄(.mn-rest-tip)은 없다
     - 쉼터가 뜬 직후(잠금 중) 보호 버튼 클릭·카드 클릭은 먹지 않는다
     - 보호 버튼 1번 터치 후에도 카드가 잠깐 잠겨, 연타로 카드가 골라지지 않는다
     - 꾹 누르기(pointerdown 유지) 중 쉼터가 뜨면 손을 떼도 보호 단계가 열리지 않는다
     - 잠금이 풀리면 카드 선택이 정상 적용된다
  C) 예전 간격 세이브 보정
     - 35m 간격(gateStep=35) 세이브 → 다음 게이트가 50m 배수로 보정
     - 25m 간격(gateStep=25) 쉼터에서 멈춘 세이브 → 그 자리(25m)에서 강화를 고르고 다음은 50m
  D) 영어 문구 (보호 단계·50m 안내)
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
OUT = os.path.join(ROOT, 'screenshots/mine_shelter_guard', 'live' if LIVE else 'local')
os.makedirs(OUT, exist_ok=True)
PREFIX = 'live' if LIVE else 'local'

DOLLS = ['baby_seal', 'bath_capybara', 'alpaca_baby', 'acorn_squirrel', 'abyssinian',
         'mainecoon', 'ragdoll', 'siamese', 'tuxedo', 'cheesetabby', 'redpanda',
         'quokka', 'fluffy_fox', 'melon_frog']
PARTY = ['baby_seal', 'bath_capybara', 'alpaca_baby']

SEED = """
(function(){
  const dolls = %s, party = %s;
  const got = {}; dolls.forEach(d => got[d] = 4);
  const profile = {
    coins: 6200, tickets: 3, pity: 0, tries: 0, streak: 0, got, found: Object.assign({}, got),
    machine: 'a1', theme: 'light', buff: null, foodBuff: null, potatoTotal: 0,
    coinsEarned: 1200, coinsSpent: 300, peakCoins: 5000, shiftsCompleted: 4, dollsSold: 0,
    residentTour: { owner: 'guest', index: 99, done: true, skipped: true, skipGifts: true, attempts: 0 },
    paco: null, featureGuides: { mine: true },
    sandwichOrders: 0, sandwichShifts: 0, sandwichDay: '', sandwichPlays: 0,
    wishGuest: null, wishFountain: null, wishOwner: null,
    pushMachines: null, hiddenTitles: null, collectionClaims: {}, collectionCompleted: {},
    vouchers: {}, mailbox: { coinCredits: 0, ticketCredits: 0 }, mailTitles: {},
    garden: null, mute: true, bgm: false, lastCoin: Date.now(), version: 1,
    workshopTour: { owner: 'guest', index: 99, skipped: true, granted: true },
    awakening: {},
    mine: { ore: 400, rainbow: 24, items: [], sets: [null, null, null], next: 1,
      best: 0, relic: 6, first25: true, lastRun: '', party: party.slice() },
    workshop: { revision: 7, stock: { cotton: 1800, thread: 1500, cloth: 1200, button: 40, wood: 10,
      fabric: 8, paint: 6, parts: 5, gem: 24, piece: 12 },
      plans: {}, locked: {}, crafted: {}, gift: -1 }
  };
  localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(profile));
  const myroom = {
    v: 1, layout: {}, owned: {}, partner: null, granted: true, welcome: true,
    effectSlots: [null, null, null], unlockedEffectSlots: 3,
    plush: { main_display: party.slice(), special_display: [] }
  };
  localStorage.setItem('claw_town_orig_v1:myroom', JSON.stringify(myroom));
  localStorage.removeItem('claw_town_orig_v1:account');
  localStorage.setItem('claw.mine.party.v1:guest', JSON.stringify(party));
  Object.keys(localStorage).filter(k => k.indexOf('claw.mine.run') === 0).forEach(k => localStorage.removeItem(k));
  localStorage.removeItem('clawtown_lang');
})();
""" % (json.dumps(DOLLS), json.dumps(PARTY))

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

SETUP_CAMP = """(arg) => {
  const S = MineScreen.state;
  S.seed = 20261221;
  S.y = (arg.y !== undefined ? arg.y : arg.g - 1); S.x = 3;
  S.deep = (arg.deep !== undefined ? arg.deep : arg.g - 1); S.trail = {};
  S.energy = arg.energy; S.cap = arg.cap;
  S.gate = arg.g; S.over = false; S.settling = false; S.waiting = false; S.armed = false;
  S.perks = arg.perks || new Array(9).fill(0); S.lives = 0; S.shield = 0; S.used = false;
  S.historyList = []; S.grid = new Map();
  for(let j = S.y - 2; j <= arg.g + 6; j++) S.grid.set(j, [0,0,0,0,0,0,0]);
  MineScreen.draw('');
  return { gate: S.gate, y: S.y, deep: S.deep };
}"""

SNAP = """() => {
  const S = MineScreen.state;
  const dlg = document.getElementById('mnRest');
  const guard = document.getElementById('mnRestGuard');
  const pick = document.getElementById('mnRestPick');
  const go = document.getElementById('mnRestGo');
  const card = document.querySelector('#mnCards .mn-boost');
  const gcs = go ? getComputedStyle(go) : null;
  const ccs = card ? getComputedStyle(card) : null;
  return {
    open: dlg.open, waiting: S.waiting, gate: S.gate, y: S.y, deep: S.deep,
    perks: S.perks.slice(), history: S.historyList.slice(),
    stage: MineScreen.restStage(),
    title: document.getElementById('mnCamp').textContent,
    guardHidden: guard.hidden, guardReady: guard.classList.contains('ready'),
    pickHidden: pick.hidden, pickReady: pick.classList.contains('ready'),
    guardText: guard.textContent.replace(/\\s+/g, ' ').trim(),
    pickText: pick.textContent.replace(/\\s+/g, ' ').trim(),
    cardCount: document.querySelectorAll('#mnCards .mn-boost').length,
    firstBoost: card ? card.getAttribute('data-boost') : null,
    goPointer: gcs ? gcs.pointerEvents : null,
    cardPointer: ccs ? ccs.pointerEvents : null,
    note: document.getElementById('mnNote').textContent
  };
}"""

errors = []
checks = []


def check(name, ok, detail=None):
    checks.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name +
          ('' if ok else ' :: ' + json.dumps(detail, ensure_ascii=False)[:800]))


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


def open_mine(page, reload=False):
    if reload:
        page.reload(wait_until='load')
        page.wait_for_timeout(800)
    page.evaluate(CLEAR)
    page.evaluate("() => { ClawTown.game.showScreen('mine'); }")
    page.wait_for_timeout(650)
    page.evaluate(CLEAR)


def snap(page):
    return page.evaluate(SNAP)


def wait_guard_ready(page):
    page.wait_for_selector('#mnRestGuard.ready #mnRestGo', timeout=4000)


def wait_pick_ready(page):
    page.wait_for_selector('#mnRestPick.ready .mn-boost', timeout=4000)


def tap_center(page, selector):
    box = page.query_selector(selector).bounding_box()
    assert box, selector
    cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    page.touchscreen.tap(cx, cy)
    return cx, cy


with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                        has_touch=True, is_mobile=True)
    page = ctx.new_page()
    page.on('console', lambda m: console_errs.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: page_errs.append(str(e)))
    page.on('requestfailed', lambda r: failed_req.append(r.url))
    page.set_extra_http_headers({'Cache-Control': 'no-cache', 'Pragma': 'no-cache'})

    # =========================================================
    # 0) 시드 · 광산 입장 · 새 탐험
    # =========================================================
    page.goto(BASE, wait_until='load')
    page.wait_for_timeout(500)
    page.evaluate(SEED)
    page.reload(wait_until='load')
    page.wait_for_timeout(800)
    open_mine(page)
    page.click('#mnStart')
    page.wait_for_timeout(700)
    page.evaluate(CLEAR)
    st = page.evaluate("""() => {
      const S = MineScreen.state;
      return { gate: S.gate, over: S.over, waiting: S.waiting, stage: MineScreen.restStage(),
        next: document.getElementById('mnNext').textContent,
        title: document.getElementById('mnCamp').textContent };
    }""")
    print('START', json.dumps(st, ensure_ascii=False))
    check('fresh_gate_50', st['gate'] == 50, st)
    check('next_text_50m', '쉼터 50m' in st['next'], st['next'])
    check('static_title_50m', '50 m 쉼터' in st['title'], st['title'])
    check('rest_closed_at_start', st['stage'] == 'closed' and not st['waiting'], st)

    # 안내판 문구
    page.click('#mnHelp')
    page.wait_for_timeout(350)
    guide = page.evaluate("""() => document.getElementById('mnBook').textContent.replace(/\\s+/g, ' ')""")
    check('guide_mentions_50m_shelter', '50m마다 쉼터가 나와요' in guide and '35m' not in guide, guide[:260])
    page.click('#mnGuideClose')
    page.wait_for_timeout(200)

    # =========================================================
    # A) 49m 무쉼터 → 50m 쉼터 + 보호 단계
    # =========================================================
    page.evaluate(SETUP_CAMP, {'g': 50, 'y': 48, 'deep': 49, 'energy': 30, 'cap': 30})
    page.click('#mnBoard .mn-cell[data-i="3"][data-j="49"]')
    page.wait_for_timeout(250)
    at49 = snap(page)
    print('AT49', json.dumps(at49, ensure_ascii=False)[:400])
    check('no_camp_at_49m', (not at49['open']) and (not at49['waiting']) and at49['y'] == 49 and at49['gate'] == 50, at49)

    # 50m 도착 — 페이지 클릭 직후(연타하던 손가락) 상태
    page.click('#mnBoard .mn-cell[data-i="3"][data-j="50"]')
    early = page.evaluate("""() => {
      const S = MineScreen.state;
      const guard = document.getElementById('mnRestGuard');
      const pick = document.getElementById('mnRestPick');
      const go = document.getElementById('mnRestGo');
      const card = document.querySelector('#mnCards .mn-boost');
      const out = {
        open: document.getElementById('mnRest').open, waiting: S.waiting, gate: S.gate,
        title: document.getElementById('mnCamp').textContent, stage: MineScreen.restStage(),
        guardHidden: guard.hidden, pickHidden: pick.hidden,
        goPointer: getComputedStyle(go).pointerEvents,
        cardPointer: getComputedStyle(card).pointerEvents,
        goText: go.textContent.trim(), guardText: guard.textContent.replace(/\\s+/g, ' ').trim(),
        tipCount: guard.querySelectorAll('.mn-rest-tip').length,
        cardCount: document.querySelectorAll('#mnCards .mn-boost').length,
        perksBefore: S.perks.slice()
      };
      /* 연타로 바로 눌린 것처럼 보호 버튼·카드에 클릭을 보낸다 (쉼터가 뜨기 전에 누른 포인터 = downAt < shownAt) */
      go.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      card.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      const S2 = MineScreen.state;
      out.afterGuardClick = { stage: MineScreen.restStage(), pickHidden: pick.hidden, waiting: S2.waiting, perks: S2.perks.slice() };
      return out;
    }""")
    print('EARLY50', json.dumps(early, ensure_ascii=False)[:700])
    check('camp_opens_at_50m', early['open'] and early['waiting'], early)
    check('camp_title_50m', '50 m 쉼터' in early['title'], early['title'])
    check('camp_next_gate_100', early['gate'] == 100, early['gate'])
    check('guard_stage_first', early['stage'] == 'guard' and (not early['guardHidden']) and early['pickHidden'], early)
    check('guard_button_texts', '쉼터에 도착했어요!' in early['guardText'] and early['goText'] == '특수능력 고르기'
          and '연타로 실수하지 않게' not in early['guardText'] and early['tipCount'] == 0, early['guardText'])
    check('guard_locked_immediately', early['goPointer'] == 'none' and early['cardPointer'] == 'none', early)
    check('early_click_blocked', early['afterGuardClick']['stage'] == 'guard' and early['afterGuardClick']['pickHidden']
          and early['afterGuardClick']['waiting'] and sum(early['afterGuardClick']['perks']) == 0, early['afterGuardClick'])
    check('cards_ready_but_hidden', early['cardCount'] == 3, early['cardCount'])
    shot(page, '01-camp-50m-guard')

    # 보호 버튼이 풀린 뒤 1번 터치 → 선택지 열림, 하지만 카드는 아직 잠김
    wait_guard_ready(page)
    guard_before = snap(page)
    check('guard_ready_after_delay', guard_before['guardReady'] and guard_before['goPointer'] != 'none'
          and guard_before['stage'] == 'guard', guard_before)
    shot(page, '02-guard-ready')
    tap_center(page, '#mnRestGo')
    page.wait_for_timeout(30)
    after_tap = page.evaluate("""() => {
      const S = MineScreen.state;
      const pick = document.getElementById('mnRestPick');
      const card = document.querySelector('#mnCards .mn-boost');
      const out = {
        stage: MineScreen.restStage(), pickHidden: pick.hidden, pickReady: pick.classList.contains('ready'),
        cardPointer: getComputedStyle(card).pointerEvents, waiting: S.waiting, gate: S.gate,
        perks: S.perks.slice(), history: S.historyList.slice()
      };
      /* 선택지가 열린 직후 연타로 카드가 눌린 것처럼 클릭 (직전 탭 포인터 = downAt < pickAt) */
      card.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      const S2 = MineScreen.state;
      out.afterClick = { waiting: S2.waiting, gate: S2.gate, perks: S2.perks.slice(),
        history: S2.historyList.slice(), open: document.getElementById('mnRest').open, stage: MineScreen.restStage() };
      return out;
    }""")
    print('AFTER_TAP', json.dumps(after_tap, ensure_ascii=False)[:700])
    check('one_tap_opens_pick', after_tap['stage'] == 'pick' and (not after_tap['pickHidden'])
          and after_tap['waiting'] and (not after_tap['pickReady']) and after_tap['cardPointer'] == 'none', after_tap)
    check('rapid_card_click_blocked', after_tap['afterClick']['waiting'] and sum(after_tap['afterClick']['perks']) == 0
          and not after_tap['afterClick']['history'] and after_tap['afterClick']['open'], after_tap['afterClick'])
    shot(page, '03-pick-locked')

    # 잠금이 풀리면 카드 선택 정상 적용
    wait_pick_ready(page)
    pick_ready = snap(page)
    check('pick_ready_after_delay', pick_ready['pickReady'] and pick_ready['cardPointer'] != 'none'
          and pick_ready['stage'] == 'pick', pick_ready)
    shot(page, '04-pick-ready')
    choose = int(pick_ready['firstBoost'])
    tap_center(page, '#mnCards .mn-boost')
    page.wait_for_timeout(280)
    after_pick = snap(page)
    print('AFTER_PICK', json.dumps(after_pick, ensure_ascii=False)[:500])
    check('card_choice_applies', (not after_pick['open']) and (not after_pick['waiting'])
          and after_pick['gate'] == 100 and after_pick['perks'][choose] == 1
          and after_pick['history'] == [choose] and after_pick['stage'] == 'closed', after_pick)
    check('choice_message_shown', '적용!' in after_pick['note'], after_pick['note'])
    shot(page, '05-after-pick')

    # =========================================================
    # B) 100m 쉼터 — 보호 버튼 연타(2연타)로는 카드가 골라지지 않는다
    # =========================================================
    page.evaluate(SETUP_CAMP, {'g': 100, 'energy': 30, 'cap': 30})
    page.click('#mnBoard .mn-cell[data-i="3"][data-j="100"]')
    page.wait_for_timeout(40)
    camp100 = snap(page)
    check('camp_at_100m', camp100['open'] and '100 m 쉼터' in camp100['title'] and camp100['gate'] == 150
          and camp100['stage'] == 'guard', camp100)
    # 쉼터 선택 중에 화면을 나갔다 돌아와도 보호 단계부터 다시 열린다
    page.evaluate("() => { ClawTown.game.showScreen('myroom'); }")
    page.wait_for_timeout(300)
    page.evaluate("() => { ClawTown.game.showScreen('mine'); }")
    page.wait_for_timeout(500)
    page.evaluate(CLEAR)
    back = snap(page)
    check('reenter_mine_reopens_guard', back['open'] and back['waiting'] and back['stage'] == 'guard'
          and '100 m 쉼터' in back['title'] and back['gate'] == 150 and sum(back['perks']) == 0, back)
    wait_guard_ready(page)
    gbox = page.query_selector('#mnRestGo').bounding_box()
    gx, gy = gbox['x'] + gbox['width'] / 2, gbox['y'] + gbox['height'] / 2
    # 쉼터 오면 1번째 탭(보호 버튼) → 2번째 탭(잠깐 열린 카드 자리)을 연달아
    page.touchscreen.tap(gx, gy)
    page.wait_for_timeout(50)
    page.touchscreen.tap(gx, gy)
    page.wait_for_timeout(90)
    burst = page.evaluate("""() => {
      const S = MineScreen.state;
      const pick = document.getElementById('mnRestPick');
      return { open: document.getElementById('mnRest').open, waiting: S.waiting, gate: S.gate,
        stage: MineScreen.restStage(), pickReady: pick.classList.contains('ready'),
        pickHidden: pick.hidden, perks: S.perks.slice(), history: S.historyList.slice() };
    }""")
    print('BURST100', json.dumps(burst, ensure_ascii=False)[:500])
    check('double_tap_does_not_pick', burst['open'] and burst['waiting'] and burst['stage'] == 'pick'
          and sum(burst['perks']) == 0 and not burst['history'], burst)
    wait_pick_ready(page)
    choose2 = int(snap(page)['firstBoost'])
    tap_center(page, '#mnCards .mn-boost')
    page.wait_for_timeout(260)
    after100 = snap(page)
    check('camp_100m_choice_applies', (not after100['open']) and after100['gate'] == 150
          and after100['perks'][choose2] == 1, after100)

    # =========================================================
    # C) 150m 쉼터 — 꾹 누르기(pointerdown 유지) 중 쉼터가 떠도 손을 떼면 열리지 않는다
    # =========================================================
    page.evaluate(SETUP_CAMP, {'g': 150, 'energy': 30, 'cap': 30})
    cbox = page.query_selector('#mnBoard .mn-cell[data-i="3"][data-j="150"]').bounding_box()
    cx, cy = cbox['x'] + cbox['width'] / 2, cbox['y'] + cbox['height'] / 2
    page.mouse.move(cx, cy)
    page.mouse.down()                              # 꾹 누르기 시작 (pointerdown → rest.downAt, pointers[1])
    page.evaluate("""() => { document.querySelector('#mnBoard .mn-cell[data-i="3"][data-j="150"]').click(); }""")
    page.wait_for_timeout(60)
    held = snap(page)
    print('HELD', json.dumps(held, ensure_ascii=False)[:500])
    check('camp_at_150m_while_held', held['open'] and held['waiting'] and '150 m 쉼터' in held['title']
          and held['gate'] == 200 and held['stage'] == 'guard', held)
    shot(page, '06-camp-150m-while-held')
    page.wait_for_timeout(500)                     # 보호 버튼이 풀릴 만큼 기다린 뒤 손을 뗀다
    page.mouse.up()
    page.wait_for_timeout(120)
    released = snap(page)
    print('RELEASED', json.dumps(released, ensure_ascii=False)[:500])
    check('release_after_hold_does_not_open', released['open'] and released['waiting']
          and released['stage'] == 'guard' and released['pickHidden']
          and sum(released['perks']) == 0, released)
    # 이제 명시적으로 1번 터치 → 선택지
    wait_guard_ready(page)
    tap_center(page, '#mnRestGo')
    wait_pick_ready(page)
    choose3 = int(snap(page)['firstBoost'])
    tap_center(page, '#mnCards .mn-boost')
    page.wait_for_timeout(260)
    after150 = snap(page)
    check('camp_150m_choice_applies', (not after150['open']) and after150['gate'] == 200
          and after150['perks'][choose3] == 1, after150)

    # =========================================================
    # D) 예전 간격 세이브 보정
    # =========================================================
    legacy_run = """(arg) => {
      const run = {
        currentRun: arg.run, active: %s, team: [0,1,4], bonus: [0,0,0,0,0,0,0,0,0,0],
        practice: false, seed: 1234567, x: 3, y: arg.y, energy: 25, cap: 30, deep: arg.y,
        loot: 2, steps: 10, grid: [], trail: {}, rare: 0, relic: 0, shield: 0,
        discount: [], discCut: [], perks: new Array(9).fill(0), gate: arg.gate, gateStep: arg.step,
        limit: 18, lives: 0, used: false, historyList: [], keys: 0, web: false, lavaTurn: 0,
        waiting: !!arg.waiting, settling: false, pCut: {}
      };
      for (let j = arg.y - 2; j <= arg.y + 7; j++) run.grid.push([j, [0,0,0,0,0,0,0]]);
      localStorage.setItem('claw.mine.run.v7:guest', JSON.stringify(run));
      const p = JSON.parse(localStorage.getItem('claw_town_orig_v1:profile'));
      p.mine.lastRun = '';
      localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(p));
    }""" % json.dumps(PARTY)
    page.evaluate(legacy_run, {'run': 'legacy35', 'y': 40, 'gate': 70, 'step': 35, 'waiting': False})
    open_mine(page, reload=True)
    page.wait_for_timeout(350)
    leg35 = page.evaluate("""() => {
      const S = MineScreen.state;
      return { gate: S.gate, y: S.y, deep: S.deep, waiting: S.waiting, stage: MineScreen.restStage(),
        open: document.getElementById('mnRest').open, note: document.getElementById('mnNote').textContent };
    }""")
    print('LEGACY35', json.dumps(leg35, ensure_ascii=False)[:400])
    check('legacy35_gate_aligned_to_50', leg35['gate'] == 50 and leg35['y'] == 40 and not leg35['waiting']
          and not leg35['open'] and '저장한 탐험' in leg35['note'], leg35)

    # 25m 간격 쉼터에서 멈춘 저장 — 그 자리(25m)에서 강화를 고르고 다음 게이트는 50m
    page.evaluate(legacy_run, {'run': 'legacy25', 'y': 25, 'gate': 50, 'step': 25, 'waiting': True})
    open_mine(page, reload=True)
    page.wait_for_timeout(400)
    leg25 = snap(page)
    print('LEGACY25', json.dumps(leg25, ensure_ascii=False)[:500])
    check('legacy25_camp_resumes_at_25m', leg25['open'] and leg25['waiting'] and leg25['stage'] == 'guard'
          and '25 m 쉼터' in leg25['title'], leg25)
    check('legacy25_next_gate_50', leg25['gate'] == 50, leg25['gate'])
    # 보호 단계에서 새로고침해도 같은 25m 쉼터·같은 다음 게이트로 이어진다
    open_mine(page, reload=True)
    page.wait_for_timeout(350)
    leg25b = snap(page)
    check('legacy25_guard_reload_keeps_25m', leg25b['open'] and leg25b['waiting'] and leg25b['stage'] == 'guard'
          and '25 m 쉼터' in leg25b['title'] and leg25b['gate'] == 50, leg25b)
    wait_guard_ready(page)
    tap_center(page, '#mnRestGo')
    wait_pick_ready(page)
    choose4 = int(snap(page)['firstBoost'])
    tap_center(page, '#mnCards .mn-boost')
    page.wait_for_timeout(260)
    after25 = snap(page)
    check('legacy25_choice_then_gate_50', (not after25['open']) and (not after25['waiting'])
          and after25['gate'] == 50 and after25['perks'][choose4] == 1, after25)

    # =========================================================
    # E) 영어 문구
    # =========================================================
    page.evaluate("() => { I18n.setLang('en'); }")
    page.wait_for_timeout(250)
    page.evaluate(SETUP_CAMP, {'g': 200, 'energy': 30, 'cap': 30})
    page.wait_for_timeout(120)
    page.click('#mnBoard .mn-cell[data-i="3"][data-j="200"]')
    page.wait_for_timeout(260)
    en = snap(page)
    print('EN', json.dumps({'title': en['title'], 'guard': en['guardText']}, ensure_ascii=False)[:400])
    check('en_title_200m', 'Camp at 200 m' in en['title'], en['title'])
    check('en_guard_texts', "You've reached a rest stop!" in en['guardText'] and 'Choose a perk' in en['guardText']
          and 'Tap to choose' not in en['guardText'] and 'rapid taps' not in en['guardText'], en['guardText'])
    shot(page, '07-en-guard-200m')
    page.evaluate("() => { I18n.setLang('ko'); }")
    page.wait_for_timeout(200)

    # =========================================================
    # F) 오류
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
