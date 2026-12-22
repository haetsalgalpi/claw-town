"""새싹 광산 — 장신구 합산 효과 접힘 카드 검수 (2026-12-22)

usage: python3 scripts/check_mine_acc_collapse.py [--live] [--quick]
  --live  : https://haetsalgalpi.github.io/claw-town/ 를 연다 (기본은 로컬 서버)
  --quick : 390×844 한국어 한 조합만 돈다

보는 것
  A) 탐험대 편성 모달을 열면 #mnBonus 가 기본 접힘 — 한 줄 머리(💍 장신구 합산 효과 + 요약 칩 + ▸)만 보이고
     #mnBonusBody(배지·안내 문구)는 hidden. 요약 칩은 효과가 없으면 '장신구 효과 없음'.
  B) 접힌 상태에서 인형 목록(#mnPick)이 실제로 더 넓게 보인다 — 펼침 대비 #mnPick 높이와 다 보이는 카드 수 확인.
  C) 누르면 펼침 — aria-expanded true · ▾ · 기존 상세(배지 + '100% · 60% · 40%' 안내) 그대로. 다시 누르면 접힘.
  D) 효과가 있을 때 요약 칩 — '시작 에너지 +14' · 여러 종류/자수정 요약 · EN 번역(한글 0).
  E) 펼친 채 인형을 골라 다시 그려도 펼침 유지, 모달을 닫았다 다시 열면 기본 접힘으로 돌아온다.
  F) 콘솔/페이지 오류 0 · 가로 넘침 0.
스크린샷: screenshots/mine_acc_collapse/{local|live}/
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
OUT = os.path.join(ROOT, 'screenshots/mine_acc_collapse', 'live' if LIVE else 'local')
os.makedirs(OUT, exist_ok=True)

DOLLS = ['baby_seal', 'bath_capybara', 'alpaca_baby', 'acorn_squirrel', 'abyssinian',
         'mainecoon', 'ragdoll', 'siamese', 'tuxedo', 'cheesetabby', 'redpanda',
         'quokka', 'fluffy_fox', 'melon_frog']
PARTY = ['baby_seal', 'bath_capybara', 'alpaca_baby']   # 재능 0 · 1 · 4
NOTE = '100% · 60% · 40%'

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


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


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


def bonus_info(page):
    return page.evaluate("""() => {
      const host = document.getElementById('mnBonus');
      const btn = document.getElementById('mnBonusToggle');
      const body = document.getElementById('mnBonusBody');
      const panel = document.getElementById('mnPanel');
      const pick = document.getElementById('mnPick');
      const pr = pick ? pick.getBoundingClientRect() : null;
      const cards = pick ? [...pick.querySelectorAll('.mn-card')] : [];
      const vis = pr ? cards.filter(c => {
        const r = c.getBoundingClientRect();
        return r.top >= pr.top - 0.5 && r.bottom <= pr.bottom + 0.5 && r.bottom <= window.innerHeight + 0.5;
      }) : [];
      const txt = (el) => el ? el.innerText.replace(/\\s+/g, ' ').trim() : '';
      return {
        hostH: host ? Math.round(host.getBoundingClientRect().height) : null,
        btnTag: btn ? btn.tagName : null,
        btnType: btn ? btn.getAttribute('type') : null,
        expanded: btn ? btn.getAttribute('aria-expanded') : null,
        controls: btn ? btn.getAttribute('aria-controls') : null,
        ariaLabel: btn ? btn.getAttribute('aria-label') : null,
        head: btn ? txt(btn.querySelector('.mn-bonus-head')) : null,
        headTitle: btn ? (btn.querySelector('.mn-bonus-head span') || {}).textContent : null,
        summary: btn ? txt(btn.querySelector('.mn-bonus-sum')) : null,
        summaryClass: btn && btn.querySelector('.mn-bonus-sum .mn-bonus-chip') ? btn.querySelector('.mn-bonus-sum .mn-bonus-chip').className : null,
        summaryOverflow: btn && btn.querySelector('.mn-bonus-chip.sum')
          ? Math.max(0, btn.querySelector('.mn-bonus-chip.sum').scrollWidth - btn.querySelector('.mn-bonus-chip.sum').clientWidth) : 0,
        caret: btn ? (btn.querySelector('.mn-bonus-caret') || {}).textContent : null,
        bodyHidden: body ? body.hidden : null,
        bodyRects: body ? body.getClientRects().length : 0,
        hostOverflow: host ? Math.max(0, host.scrollWidth - host.clientWidth) : 0,
        bodyH: body ? Math.round(body.getBoundingClientRect().height) : null,
        bodyText: body ? txt(body) : null,
        chips: body ? [...body.querySelectorAll('.mn-bonus-chip')].map(x => txt(x)) : [],
        notes: body ? [...body.querySelectorAll('.mn-bonus-note')].map(x => txt(x)) : [],
        hostText: txt(host),
        hostHasHangul: /[\\uac00-\\ud7a3]/.test(txt(host)),
        panelOpen: panel ? panel.open : false,
        panelOverflow: panel ? Math.max(0, panel.scrollWidth - panel.clientWidth) : 0,
        pickH: pr ? Math.round(pr.height) : null,
        pickScrollH: pick ? pick.scrollHeight : null,
        pickCards: cards.length,
        pickVisible: vis.length,
        vw: window.innerWidth, vh: window.innerHeight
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

    try:
        page.goto(BASE, wait_until='load')
        page.wait_for_timeout(600)
        page.evaluate(SEED)
        page.evaluate("(l) => localStorage.setItem('clawtown_lang', l)", lang)
        page.reload(wait_until='load')
        page.wait_for_timeout(900)
        open_mine(page)
        page.evaluate(CLEAR)

        # ---------- A) 기본 접힘 (장신구 없음) ----------
        set_gear(page, [])
        open_mine(page, reload=True)
        pick_party(page, PARTY)
        info = bonus_info(page)
        check(tag, 'A1 panel open', info['panelOpen'], info['panelOpen'])
        check(tag, 'A2 default collapsed: aria-expanded=false',
              info['expanded'] == 'false' and info['bodyHidden'] is True, info)
        check(tag, 'A3 toggle is a real button with aria-controls',
              info['btnTag'] == 'BUTTON' and info['btnType'] == 'button' and info['controls'] == 'mnBonusBody',
              {'tag': info['btnTag'], 'type': info['btnType'], 'controls': info['controls']})
        if lang == 'en':
            check(tag, 'A4 EN head + summary + aria-label translated',
                  info['headTitle'] == 'Combined accessory effects' and info['summary'] == 'No accessory effects'
                  and info['ariaLabel'] == 'Expand combined accessory effects', info)
        else:
            check(tag, 'A4 KO head + summary + aria-label',
                  info['headTitle'] == '장신구 합산 효과' and info['summary'] == '장신구 효과 없음'
                  and info['ariaLabel'] == '장신구 합산 효과 펼치기', info)
        check(tag, 'A5 collapsed caret ▸ and summary chip dashed-none',
              info['caret'] == '▸' and info['summaryClass'] and 'none' in info['summaryClass'],
              {'caret': info['caret'], 'cls': info['summaryClass']})
        check(tag, 'A6 collapsed body not rendered', info['bodyH'] == 0 and info['bodyRects'] == 0, info)
        check(tag, 'A7 collapsed box is slim (<= 44px)', info['hostH'] is not None and info['hostH'] <= 44, info['hostH'])
        col = info
        shot(page, tag + '-A-collapsed')

        # ---------- C) 펼침 ----------
        page.click('#mnBonusToggle')
        page.wait_for_timeout(180)
        info = bonus_info(page)
        check(tag, 'C1 click expands: aria-expanded=true · body shown',
              info['expanded'] == 'true' and info['bodyHidden'] is False and info['caret'] == '▾', info)
        check(tag, 'C2 expanded keeps existing detail chips + decay note',
              info['chips'] == (['No accessory effects'] if lang == 'en' else ['장신구 효과 없음']) and
              any(NOTE in n for n in info['notes']), info)
        if lang == 'en':
            check(tag, 'C3 EN expanded aria-label + no Hangul in #mnBonus',
                  info['ariaLabel'] == 'Collapse combined accessory effects' and not info['hostHasHangul'], info)
        else:
            check(tag, 'C3 KO expanded aria-label', info['ariaLabel'] == '장신구 합산 효과 접기', info)

        # ---------- B) 인형 목록이 실제로 더 넓게 보인다 ----------
        check(tag, 'B1 collapsed #mnPick taller than expanded (>= 24px)',
              col['pickH'] - info['pickH'] >= 24, {'collapsed': col['pickH'], 'expanded': info['pickH']})
        check(tag, 'B2 collapsed shows more visible doll cards',
              col['pickVisible'] > info['pickVisible'],
              {'collapsed': col['pickVisible'], 'expanded': info['pickVisible'], 'cards': col['pickCards']})
        print('METRICS %s bonusH collapsed=%d expanded=%d · pickH collapsed=%d expanded=%d · visible cards collapsed=%d expanded=%d'
              % (tag, col['hostH'], info['hostH'], col['pickH'], info['pickH'], col['pickVisible'], info['pickVisible']), flush=True)
        shot(page, tag + '-C-expanded')

        # ---------- D) 효과가 있을 때 요약 칩 ----------
        set_gear(page, [('baby_seal', 6, 3)])       # 사파이어 목걸이 3강 → 시작 에너지 +14
        open_mine(page, reload=True)
        pick_party(page, PARTY)
        info = bonus_info(page)
        want = 'Start energy +14' if lang == 'en' else '시작 에너지 +14'
        check(tag, 'D1 reopening panel resets to collapsed', info['expanded'] == 'false' and info['bodyHidden'] is True, info)
        check(tag, 'D2 collapsed summary shows the actual effect chip text',
              info['summary'] == want and 'sum' in (info['summaryClass'] or ''), {'want': want, 'info': info['summary'], 'cls': info['summaryClass']})
        if lang == 'en':
            check(tag, 'D3 EN collapsed no Hangul', not info['hostHasHangul'], info['hostText'])
        shot(page, tag + '-D-collapsed-effect1')
        page.click('#mnBonusToggle')
        page.wait_for_timeout(160)
        info = bonus_info(page)
        check(tag, 'D4 expanded detail chip matches summary',
              want in info['chips'] and any(NOTE in n for n in info['notes']), {'chips': info['chips'], 'notes': info['notes']})
        shot(page, tag + '-D-expanded-effect1')

        # 여러 종류 + 자수정
        set_gear(page, [('baby_seal', 6, 2), ('bath_capybara', 8, 2), ('alpaca_baby', 7, 5)])
        open_mine(page, reload=True)
        pick_party(page, PARTY)
        info = bonus_info(page)
        if lang == 'en':
            want = 'Start energy +10 · Extra ore +12% · Amethyst Bracelet ×1'
            check(tag, 'D5 EN multi summary translated (piecewise)', info['summary'] == want and not info['hostHasHangul'],
                  {'want': want, 'got': info['summary']})
        else:
            want = '시작 에너지 +10 · 원석 추가 +12% · 자수정 팔찌 1명'
            check(tag, 'D5 KO multi summary joins effects', info['summary'] == want, {'want': want, 'got': info['summary']})
        check(tag, 'D6 collapse box/panel no horizontal overflow (summary ellipsis inside)',
              info['hostOverflow'] == 0 and info['panelOverflow'] == 0,
              {'hostOverflow': info['hostOverflow'], 'panelOverflow': info['panelOverflow'], 'sumScroll': info['summaryOverflow']})

        shot(page, tag + '-D-collapsed-multi')
        page.click('#mnBonusToggle')
        page.wait_for_timeout(160)
        info = bonus_info(page)
        check(tag, 'D7 expanded shows 3 detail chips + amethyst note',
              len(info['chips']) == 3 and any('자수정' in n or 'Amethyst' in n for n in info['notes']), info)
        if lang == 'en':
            check(tag, 'D8 EN expanded no Hangul', not info['hostHasHangul'], info['hostText'])
        shot(page, tag + '-D-expanded-multi')

        # ---------- E) 펼침 상태 유지 / 다시 열면 접힘 ----------
        card = page.query_selector('#mnPick [data-pick="acorn_squirrel"]')
        if card:
            card.scroll_into_view_if_needed()
            card.click()
            page.wait_for_timeout(160)
        info = bonus_info(page)
        check(tag, 'E1 picking a doll keeps expanded state',
              info['expanded'] == 'true' and info['bodyHidden'] is False, info)
        page.click('#mnBonusToggle')
        page.wait_for_timeout(140)
        info = bonus_info(page)
        check(tag, 'E2 clicking again collapses', info['expanded'] == 'false' and info['bodyHidden'] is True and info['caret'] == '▸', info)
        # 모달 닫고 다시 열기 → 기본 접힘
        page.click('#mnPanelClose')
        page.wait_for_timeout(250)
        page.evaluate("() => { ClawTown.game.showScreen('mine'); }")
        page.wait_for_timeout(500)
        page.evaluate(CLEAR)
        info = bonus_info(page)
        check(tag, 'E3 reopening modal defaults to collapsed', info['panelOpen'] and info['expanded'] == 'false' and info['bodyHidden'] is True, info)

        check(tag, 'F console/page errors 0', not console_errs and not page_errs,
              {'console': console_errs[:5], 'page': page_errs[:5]})
    finally:
        ctx.close()
        b.close()


with sync_playwright() as pw:
    combos = [('ko', {'width': 390, 'height': 844})]
    if not QUICK:
        combos = [
            ('ko', {'width': 390, 'height': 844}),
            ('en', {'width': 390, 'height': 844}),
            ('ko', {'width': 1280, 'height': 800}),
        ]
    for lang, vp in combos:
        tag = '%s-%s-%dx%d' % ('live' if LIVE else 'local', lang, vp['width'], vp['height'])
        print('=== COMBO', tag, '===', flush=True)
        run_combo(pw, tag, vp, lang)

fails = [c for c in checks if not c[2]]
print('\nSUMMARY %d/%d PASS · FAIL %d' % (len(checks) - len(fails), len(checks), len(fails)))
for tag, name, ok, detail in fails:
    print('  FAIL [%s] %s :: %s' % (tag, name, json.dumps(detail, ensure_ascii=False)[:400]))
sys.exit(0 if not fails else 1)
