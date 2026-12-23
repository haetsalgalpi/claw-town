"""새싹 광산 — 장신구 중복 착용 감쇠 (100% / 60% / 40%) 검수

usage: python3 scripts/check_mine_acc_diminish.py [--live] [--quick]
  --live  : https://haetsalgalpi.github.io/claw-town/ 를 연다 (기본은 로컬 서버)
  --quick : 한 화면 크기(390×844)에서만 돈다

보는 것 (로컬/라이브 × KO/EN × 390×844 모바일 · 1280×800 PC)
  A) 0~3개 착용
     · 0개: 합산 효과 없음 · 시작 에너지 30 · 감쇠 안내 표시
     · 1개: 사파이어 목걸이 3강 +14 → 시작 에너지 44
     · 2개: 4강(18) + 1강(7)×60% = 22.2 → 반올림 22 → 시작 에너지 52
     · 3개 혼합 강화 단계: 2강(10)·5강(24)·3강(14) → 24 + 14×60% + 10×40% = 36.4 → 36
       편성 순서를 바꿔도(높은 순 정렬) 같은 36 · 시작 에너지 66
  B) 종류별 독립 감쇠
     · 다이아몬드 반지 3개(25·20·16) → 25 + 12 + 6.4 = 43.4 (소수 유지 · 반올림 안 함)
     · 월장석 펜던트 3개(2·3·4) → 4 + 1.8 + 0.8 = 6.6 → 반올림 7
     · 서로 다른 종류 1개씩(사파이어·다이아·월장석) → 각각 100% (10 · 12 · 4)
     · 같은 종류 2개 + 다른 종류 1개 → 종류마다 따로 감쇠
  C) 자수정 팔찌 3명 각각 적용 (감쇠 없음)
     · 착용자 재능별 S.bonus[7][talent] = 각자 강화값(4·2·2) · need(k) 충전 감소 반영
  D) 생활 장신구는 감쇠 없음 (루비 반지 2명 +4% +4% = +8%, 상향 반영)
  E) 새로고침/이어하기
     · begin 체크포인트의 S.bonus 그대로 복원
     · 예전 형식(감쇠 전 합산 25)으로 저장된 진행 중 탐험은 저장된 보너스 25를 유지
     · 새 탐험 시작(begin)부터 감쇠 22 적용
     · 장비·강화 기록(profile.mine.items) 그대로 보존
  F) 준비 화면 #mnBonus — 실제 합산 효과 칩 + 100% · 60% · 40% 안내 (KO/EN)
  G) 콘솔/페이지 오류 0 · 깨진 이미지 0 · 가로 넘침 0 (문서 · #mnPanel)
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
QUICK = '--quick' in sys.argv
OUT = os.path.join(ROOT, 'screenshots/mine_acc_diminish', 'live' if LIVE else 'local')
os.makedirs(OUT, exist_ok=True)
PREFIX = 'live' if LIVE else 'local'

DOLLS = ['baby_seal', 'bath_capybara', 'alpaca_baby', 'acorn_squirrel', 'abyssinian',
         'mainecoon', 'ragdoll', 'siamese', 'tuxedo', 'cheesetabby', 'redpanda',
         'quokka', 'fluffy_fox', 'melon_frog']
PARTY = ['baby_seal', 'bath_capybara', 'alpaca_baby']   # 재능 0 · 1 · 4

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

ACC = ['루비 반지', '에메랄드 브로치', '황수정 귀걸이', '진주 목걸이', '오팔 팔찌', '분홍수정 머리핀',
       '사파이어 목걸이', '자수정 팔찌', '다이아몬드 반지', '월장석 펜던트']
NOTE_KO = '100% · 60% · 40%'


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

checks = []
console_errs = []
page_errs = []


def check(tag, name, ok, detail=None):
    checks.append((tag, name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + '[%s] %s' % (tag, name) +
          ('' if ok else ' :: ' + json.dumps(detail, ensure_ascii=False)[:700]), flush=True)


def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name + '.png'))


def open_mine(page, reload=False, wait=650):
    if reload:
        page.reload(wait_until='load')
        page.wait_for_timeout(900)
    page.evaluate(CLEAR)
    page.evaluate("() => { ClawTown.game.showScreen('mine'); }")
    page.wait_for_timeout(wait)
    page.evaluate(CLEAR)


def set_gear(page, items):
    """items: [(owner, accType, lv), ...]"""
    page.evaluate("""(items) => {
      const raw = JSON.parse(localStorage.getItem('claw_town_orig_v1:profile') || '{}');
      raw.mine = raw.mine || {};
      raw.mine.items = items.map((it, i) => ({ uid: i + 1, t: it[1], lv: it[2], owner: it[0] }));
      raw.mine.next = items.length + 1;
      raw.mine.sets = [null, null, null];
      raw.mine.best = 0; raw.mine.relic = 6; raw.mine.first25 = true; raw.mine.lastRun = '';
      localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(raw));
      Object.keys(localStorage).filter(k => k.indexOf('claw.mine.run') === 0).forEach(k => localStorage.removeItem(k));
    }""", items)


def pick_party(page, party):
    for _ in range(5):
        btn = page.query_selector('#mnSlots .mn-slot-x')
        if not btn:
            break
        btn.click()
        page.wait_for_timeout(90)
    for did in party:
        card = page.query_selector('#mnPick [data-pick="%s"]' % did)
        if not card:
            check('pick', 'card visible ' + did, False, did)
            continue
        card.scroll_into_view_if_needed()
        card.click()
        page.wait_for_timeout(140)


def panel_info(page):
    return page.evaluate("""() => {
      const host = document.getElementById('mnBonus');
      /* 2026-12-22 접힘 카드: 상세 배지·안내는 #mnBonusBody 안에 있고, 머리 요약 칩(.mn-bonus-sum)과 구분한다 */
      const body = host ? host.querySelector('#mnBonusBody') : null;
      const panel = document.getElementById('mnPanel');
      return {
        party: MineScreen.ui.party.slice(),
        bonusText: host ? host.innerText.replace(/\\s+/g, ' ').trim() : null,
        chips: body ? [...body.querySelectorAll('.mn-bonus-chip')].map(x => ({
          text: x.innerText.replace(/\\s+/g, ' ').trim(), none: x.classList.contains('none'),
          amethyst: x.classList.contains('amethyst') })) : [],
        notes: body ? [...body.querySelectorAll('.mn-bonus-note')].map(x => x.innerText.replace(/\\s+/g, ' ').trim()) : [],
        head: host ? (host.querySelector('.mn-bonus-head span') || {}).textContent : null,
        panelOpen: panel ? panel.open : false,
        panelOverflow: panel ? Math.max(0, panel.scrollWidth - panel.clientWidth) : 0,
      };
    }""")


def page_health(page):
    return page.evaluate("""async () => {
      const waitImg = (i) => i.complete ? 0 : new Promise(r => {
        const t = setTimeout(r, 2500);
        const done = () => { clearTimeout(t); r(); };
        i.addEventListener('load', done, { once:true });
        i.addEventListener('error', done, { once:true });
      });
      await Promise.all([...document.images].map(waitImg));
      const imgs = [...document.images].filter(i => {
        const r = i.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      const broken = imgs.filter(i => !i.complete || !i.naturalWidth)
        .map(i => (i.currentSrc || i.src || '').split('/').slice(-2).join('/'));
      const de = document.documentElement;
      return {
        broken,
        imgCount: imgs.length,
        docOverflow: Math.max(0, de.scrollWidth - window.innerWidth),
        bodyOverflow: Math.max(0, document.body.scrollWidth - window.innerWidth),
        vw: window.innerWidth
      };
    }""")


def begin_state(page):
    return page.evaluate("""() => {
      const S = MineScreen.state;
      return {
        over: S.over, practice: S.practice, active: S.active.slice(), team: S.team.slice(),
        bonus: Array.from(S.bonus || []).map(x => (x && typeof x === 'object') ? Object.assign({}, x) : (x || 0)),
        energy: S.energy, cap: S.cap, limit: S.limit,
        needs: S.team.map(k => {
          const floor = (k === 1 || k === 7) ? 12 : 6;
          return Math.max(floor, S.limit + (k === 4 ? 4 : 0) - ((S.bonus[7] && S.bonus[7][k]) || 0));
        }),
        items: (JSON.parse(localStorage.getItem('claw_town_orig_v1:profile') || '{}').mine || {}).items || [],
        runSaved: !!localStorage.getItem('claw.mine.run.v7:guest'),
      };
    }""")


def run_combo(pw, tag, viewport, lang):
    global console_errs, page_errs
    console_errs, page_errs = [], []
    b = pw.chromium.launch()
    ctx = b.new_context(viewport=viewport, locale='ko-KR' if lang == 'ko' else 'en-US',
                        timezone_id='Asia/Seoul')
    page = ctx.new_page()
    page.set_default_timeout(30000)
    page.on('console', lambda m: console_errs.append(m.text + ' @ ' + str((m.location or {}).get('url', ''))) if m.type == 'error' else None)
    page.on('pageerror', lambda e: page_errs.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    page.set_extra_http_headers({'Cache-Control': 'no-cache', 'Pragma': 'no-cache'})

    page.goto(BASE, wait_until='load')
    page.wait_for_timeout(600)
    page.evaluate(SEED)
    page.evaluate("(l) => localStorage.setItem('clawtown_lang', l)", lang)
    page.reload(wait_until='load')
    page.wait_for_timeout(900)
    open_mine(page)
    page.evaluate(CLEAR)

    combos = []

    # ---------- A) 0~3개 착용 ----------
    set_gear(page, [])
    open_mine(page, reload=True)
    pick_party(page, PARTY)
    info = panel_info(page)
    b0 = page.evaluate("() => { const b = MineScreen.bonusOf(); return Array.from(b).map(x => x || 0); }")
    check(tag, 'A0 panel open + party picked', info['panelOpen'] and info['party'] == PARTY, info)
    check(tag, 'A0 no accessory chips (none)',
          len(info['chips']) == 1 and info['chips'][0]['none'], info['chips'])
    check(tag, 'A0 bonus zeros', b0[6] == 0 and b0[8] == 0 and b0[9] == 0, b0)
    check(tag, 'A0 decay notice shown', any(NOTE_KO in n for n in info['notes']), info['notes'])
    if lang == 'en':
        check(tag, 'A0 EN head/chips translated',
              info['head'] == 'Combined accessory effects' and info['chips'][0]['text'] == 'No accessory effects', info)
        check(tag, 'A0 EN notice translated',
              any('only 100% · 60% · 40%' in n for n in info['notes']), info['notes'])
        check(tag, 'A0 EN no Hangul in #mnBonus', not any('\uac00' <= c <= '\ud7a3' for c in (info['bonusText'] or '')), info['bonusText'])
    else:
        check(tag, 'A0 KO head/chip text',
              info['head'] == '장신구 합산 효과' and info['chips'][0]['text'] == '장신구 효과 없음', info)
    h = page_health(page)
    check(tag, 'health A0 images', not h['broken'] and h['imgCount'] > 0, h)
    check(tag, 'health A0 no horizontal overflow', h['docOverflow'] == 0 and h['bodyOverflow'] == 0 and info['panelOverflow'] == 0,
          {'health': h, 'panelOverflow': info['panelOverflow']})
    shot(page, tag + '-A0-none')
    page.click('#mnStart')
    page.wait_for_timeout(650)
    st = begin_state(page)
    check(tag, 'A0 start -> energy 30 cap 30',
          not st['over'] and st['energy'] == 30 and st['cap'] == 30 and st['bonus'][6] == 0, st)
    check(tag, 'A0 checkpoint saved', st['runSaved'], st['runSaved'])

    # 1개
    set_gear(page, [('baby_seal', 6, 3)])   # 사파이어 14
    open_mine(page, reload=True)
    pick_party(page, PARTY)
    info = panel_info(page)
    check(tag, 'A1 panel chip 시작 에너지 +14',
          any(c['text'] == ('Start energy +14' if lang == 'en' else '시작 에너지 +14') for c in info['chips']), info['chips'])
    page.click('#mnStart')
    page.wait_for_timeout(650)
    st = begin_state(page)
    check(tag, 'A1 bonus 14 -> energy 44',
          st['bonus'][6] == 14 and st['energy'] == 44 and st['cap'] == 44, st)

    # 2개: 18 + 7*0.6 = 22.2 -> 22
    set_gear(page, [('baby_seal', 6, 4), ('bath_capybara', 6, 1)])
    open_mine(page, reload=True)
    pick_party(page, PARTY[:2])
    # 3마리 안 채우면 시작 버튼이 잠기므로 패널 표시만 확인 후 3번째 추가
    check(tag, 'A2 two-wearer panel chip +22',
          any(c['text'] == ('Start energy +22' if lang == 'en' else '시작 에너지 +22') for c in panel_info(page)['chips']),
          panel_info(page)['chips'])
    pick_party(page, PARTY)
    page.click('#mnStart')
    page.wait_for_timeout(650)
    st = begin_state(page)
    check(tag, 'A2 decay 18 + 7*0.6=22.2 -> 22 (energy 52)',
          st['bonus'][6] == 22 and st['energy'] == 52, st)

    # 3개 혼합 강화 단계: 10·24·14 → 24 + 8.4 + 4 = 36.4 → 36
    gear3 = [('baby_seal', 6, 2), ('bath_capybara', 6, 5), ('alpaca_baby', 6, 3)]
    set_gear(page, gear3)
    open_mine(page, reload=True)
    pick_party(page, PARTY)
    info = panel_info(page)
    check(tag, 'A3 three mixed-level chip +36',
          any(c['text'] == ('Start energy +36' if lang == 'en' else '시작 에너지 +36') for c in info['chips']), info['chips'])
    # 편성 순서 변경 — 높은 순 정렬이라 슬롯 순서와 무관하게 같은 36
    # UI 로 순서 바꿔 확인: alpaca_baby(3강) → baby_seal(2강) → bath_capybara(5강)
    pick_party(page, ['alpaca_baby', 'baby_seal', 'bath_capybara'])
    info2 = panel_info(page)
    ok_chips = any(c['text'] == ('Start energy +36' if lang == 'en' else '시작 에너지 +36') for c in info2['chips'])
    shot(page, tag + '-A3-dup3')
    page.click('#mnStart')
    page.wait_for_timeout(650)
    st = begin_state(page)
    check(tag, 'A3 reorder keeps 36 (sorted by strength, not slot order)',
          ok_chips and st['bonus'][6] == 36 and st['energy'] == 66 and st['active'] == ['alpaca_baby', 'baby_seal', 'bath_capybara'], st)
    # 반대 순서로 다시 시작해도 36
    perm = page.evaluate("""() => {
      const orders = [
        ['baby_seal', 'bath_capybara', 'alpaca_baby'],
        ['bath_capybara', 'alpaca_baby', 'baby_seal'],
        ['alpaca_baby', 'bath_capybara', 'baby_seal']
      ];
      return orders.map(o => MineScreen.bonusOf(o)[6]);
    }""")
    check(tag, 'A3 all party permutations -> 36', perm == [36, 36, 36], perm)

    # ---------- B) 종류별 독립 감쇠 ----------
    # 다이아몬드 3개 25·20·16 → 43.4 (소수 유지)
    set_gear(page, [('baby_seal', 8, 5), ('bath_capybara', 8, 4), ('alpaca_baby', 8, 3)])
    open_mine(page, reload=True)
    pick_party(page, PARTY)
    info = panel_info(page)
    chip_ok = any(c['text'] == ('Extra ore +43.4%' if lang == 'en' else '원석 추가 +43.4%') for c in info['chips'])
    page.click('#mnStart')
    page.wait_for_timeout(650)
    st = begin_state(page)
    check(tag, 'B1 diamond 25 + 20*0.6 + 16*0.4 = 43.4 (decimal kept)',
          st['bonus'][8] == 43.4 and st['energy'] == 30 and chip_ok, {'bonus8': st['bonus'][8], 'chips': info['chips']})

    # 월장석 3개 2·3·4 → 4 + 1.8 + 0.8 = 6.6 → 7
    set_gear(page, [('baby_seal', 9, 0), ('bath_capybara', 9, 1), ('alpaca_baby', 9, 2)])
    open_mine(page, reload=True)
    pick_party(page, PARTY)
    info = panel_info(page)
    chip_ok = any(c['text'] == ('Mushroom heal +7' if lang == 'en' else '버섯 회복 +7') for c in info['chips'])
    page.click('#mnStart')
    page.wait_for_timeout(650)
    st = begin_state(page)
    check(tag, 'B2 moonstone 4 + 3*0.6 + 2*0.4 = 6.6 -> 7', st['bonus'][9] == 7 and chip_ok, {'bonus9': st['bonus'][9], 'chips': info['chips']})

    # 서로 다른 종류 각각 100% — 사파이어 2강(10) · 다이아 2강(12) · 월장석 2강(4)
    set_gear(page, [('baby_seal', 6, 2), ('bath_capybara', 8, 2), ('alpaca_baby', 9, 2)])
    open_mine(page, reload=True)
    pick_party(page, PARTY)
    info = panel_info(page)
    shot(page, tag + '-B3-mixed')
    page.click('#mnStart')
    page.wait_for_timeout(650)
    st = begin_state(page)
    check(tag, 'B3 different types each 100% (10 · 12 · 4)',
          st['bonus'][6] == 10 and st['bonus'][8] == 12 and st['bonus'][9] == 4 and st['energy'] == 40, st)
    check(tag, 'B3 panel shows three chips', len(info['chips']) == 3, info['chips'])

    # 같은 종류 2개 + 다른 종류 1개 — 종류마다 따로 감쇠: 사파이어 5강(24)+3강(14)*0.6=32.4→32, 다이아 2강=12
    set_gear(page, [('baby_seal', 6, 5), ('bath_capybara', 6, 3), ('alpaca_baby', 8, 2)])
    open_mine(page, reload=True)
    pick_party(page, PARTY)
    page.click('#mnStart')
    page.wait_for_timeout(650)
    st = begin_state(page)
    check(tag, 'B4 dup type 2 + other type 1 -> 32 and 12 independently',
          st['bonus'][6] == 32 and st['bonus'][8] == 12 and st['energy'] == 62, st)

    # ---------- C) 자수정 팔찌 3명 각각 적용 (감쇠 없음) ----------
    # baby_seal(재능0) 5강=4칸 · bath_capybara(재능1) 1강=2칸 · alpaca_baby(재능4) 2강=2칸
    set_gear(page, [('baby_seal', 7, 5), ('bath_capybara', 7, 1), ('alpaca_baby', 7, 2)])
    open_mine(page, reload=True)
    pick_party(page, PARTY)
    info = panel_info(page)
    shot(page, tag + '-C1-amethyst3')
    page.click('#mnStart')
    page.wait_for_timeout(650)
    st = begin_state(page)
    b7 = st['bonus'][7]
    check(tag, 'C1 amethyst applies to all 3 wearers by talent (4 · 2 · 2)',
          isinstance(b7, dict) and b7.get('0') == 4 and b7.get('1') == 2 and b7.get('4') == 2 and len(b7) == 3, b7)
    check(tag, 'C1 amethyst charge need reduced individually (14 · 16 · 20)',
          st['needs'] == [14, 16, 20], st['needs'])
    check(tag, 'C1 panel lists 3 amethyst chips',
          sum(1 for c in info['chips'] if c['amethyst']) == 3, info['chips'])
    if lang == 'en':
        check(tag, 'C1 EN amethyst chips translated',
              any('Own recharge' in c['text'] and 'Demolition Ace' in c['text'] for c in info['chips'] if c['amethyst']), info['chips'])
        check(tag, 'C1 EN amethyst note',
              any('Amethyst Bracelet applies separately' in n for n in info['notes']), info['notes'])
        check(tag, 'C1 EN no Hangul in #mnBonus', not any('\uac00' <= ch <= '\ud7a3' for ch in (info['bonusText'] or '')), info['bonusText'])
    else:
        check(tag, 'C1 KO amethyst chip text',
              any('본인 충전 −4칸 · 파괴의 화신' == c['text'] for c in info['chips']), info['chips'])
        check(tag, 'C1 KO amethyst note',
              any('자수정 팔찌는 착용한 인형마다 따로 적용돼요' == n for n in info['notes']), info['notes'])

    # ---------- D) 생활 장신구 감쇠 없음 (루비 반지 2명 = +8%) ----------
    set_gear(page, [('baby_seal', 0, 5), ('bath_capybara', 0, 5)])
    open_mine(page, reload=True)
    pick_party(page, PARTY)
    bvals = page.evaluate("() => Array.from(MineScreen.bonusOf()).map(x => x || 0)")
    info = panel_info(page)
    check(tag, 'D1 life accessory not decayed (ruby 4% + 4% = 8%)', bvals[0] == 8, bvals)
    check(tag, 'D1 life accessory not in mine summary chips',
          len(info['chips']) == 1 and info['chips'][0]['none'], info['chips'])
    page.click('#mnStart')
    page.wait_for_timeout(650)
    st = begin_state(page)
    check(tag, 'D1 mine bonuses unaffected by life accessory', st['energy'] == 30 and st['bonus'][6] == 0 and st['bonus'][0] == 4, st)

    # ---------- E) 새로고침 / 이어하기 ----------
    gearE = [('baby_seal', 6, 4), ('bath_capybara', 6, 1)]   # 18 + 4.2 = 22.2 -> 22
    set_gear(page, gearE)
    open_mine(page, reload=True)
    pick_party(page, PARTY)
    items_before = page.evaluate("() => JSON.parse(JSON.stringify(JSON.parse(localStorage.getItem('claw_town_orig_v1:profile')).mine.items))")
    page.click('#mnStart')
    page.wait_for_timeout(650)
    st0 = begin_state(page)
    saved = page.evaluate("""() => {
      const raw = localStorage.getItem('claw.mine.run.v7:guest');
      if(!raw) return null;
      const d = JSON.parse(raw);
      return { currentRun: d.currentRun, bonus: d.bonus, energy: d.energy, cap: d.cap, active: d.active };
    }""")
    check(tag, 'E1 new run bonus saved 22 in checkpoint',
          saved and saved['bonus'][6] == 22 and st0['bonus'][6] == 22 and st0['energy'] == 52,
          {'state': st0['bonus'], 'saved': saved})

    # 새로고침 → 이어하기: 저장된 보너스 그대로
    open_mine(page, reload=True)
    page.wait_for_timeout(400)
    st1 = begin_state(page)
    note = page.evaluate("() => document.getElementById('mnNote').textContent")
    check(tag, 'E2 reload/resume keeps saved bonus 22 and energy',
          not st1['over'] and st1['bonus'][6] == 22 and st1['energy'] == st0['energy'] and st1['cap'] == st0['cap'], st1)
    check(tag, 'E2 resume note shown', ('이어가요' in note) or ('Resuming' in note), note)

    # 예전 형식 저장(감쇠 전 합산 25 · 에너지 55) — 이어하기는 저장된 25를 유지
    page.evaluate("""() => {
      const k = 'claw.mine.run.v7:guest';
      const d = JSON.parse(localStorage.getItem(k));
      d.bonus[6] = 25; d.energy = 55; d.cap = 55;
      localStorage.setItem(k, JSON.stringify(d));
    }""")
    open_mine(page, reload=True)
    page.wait_for_timeout(400)
    st2 = begin_state(page)
    check(tag, 'E3 legacy saved bonus 25 preserved on resume',
          not st2['over'] and st2['bonus'][6] == 25 and st2['energy'] == 55 and st2['cap'] == 55, st2)

    # 새 탐험 시작부터 감쇠 22 적용
    page.evaluate("() => { MineScreen.ui.party = %s; MineScreen.begin(true); }" % json.dumps(PARTY))
    page.wait_for_timeout(500)
    st3 = begin_state(page)
    check(tag, 'E4 new expedition start applies decay 22 (from legacy 25)',
          st3['bonus'][6] == 22 and st3['energy'] == 52 and st3['cap'] == 52, st3)

    # 장비·강화 기록 그대로
    items_after = page.evaluate("() => JSON.parse(JSON.stringify(JSON.parse(localStorage.getItem('claw_town_orig_v1:profile')).mine.items))")
    check(tag, 'E5 equipment/enhancement records preserved',
          items_after == items_before and [[i['owner'], i['t'], i['lv']] for i in items_after] == [['baby_seal', 6, 4], ['bath_capybara', 6, 1]],
          {'before': items_before, 'after': items_after})

    # ---------- G) 마지막 화면 건강 검사 (3 prevention) ----------
    open_mine(page, reload=True)
    page.wait_for_timeout(400)
    h = page_health(page)
    check(tag, 'health final images ok', not h['broken'], h)
    check(tag, 'health final no horizontal overflow', h['docOverflow'] == 0 and h['bodyOverflow'] == 0, h)
    shot(page, tag + '-final')
    check(tag, 'console/page errors 0', not console_errs and not page_errs,
          {'console': console_errs[:5], 'page': page_errs[:5]})
    ctx.close()
    b.close()


with sync_playwright() as pw:
    combos = [('ko', {'width': 390, 'height': 844})]
    if not QUICK:
        combos = [
            ('ko', {'width': 390, 'height': 844}),
            ('en', {'width': 390, 'height': 844}),
            ('ko', {'width': 1280, 'height': 800}),
            ('en', {'width': 1280, 'height': 800}),
        ]
    only = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--only=')), '')
    if only:
        combos = [c for c in combos if ('%s-%dx%d' % (c[0], c[1]['width'], c[1]['height'])) == only]
    for lang, vp in combos:
        tag = '%s-%s-%dx%d' % ('live' if LIVE else 'local', lang, vp['width'], vp['height'])
        print('=== COMBO', tag, '===', flush=True)
        run_combo(pw, tag, vp, lang)

fails = [c for c in checks if not c[2]]
print('\nSUMMARY %d/%d PASS · FAIL %d' % (len(checks) - len(fails), len(checks), len(fails)))
for tag, name, ok, detail in fails:
    print('  FAIL [%s] %s :: %s' % (tag, name, json.dumps(detail, ensure_ascii=False)[:400]))
sys.exit(0 if not fails else 1)
