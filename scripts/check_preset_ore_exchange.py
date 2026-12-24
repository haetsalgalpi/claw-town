"""마이룸 프리셋 오류 4건 수정 + 원석 교환 2종 — 로컬/라이브 Playwright 검증.

usage: python3 scripts/check_preset_ore_exchange.py [--live] [--quick]
  --live  : https://haetsalgalpi.github.io/claw-town/ 를 연다 (게스트 스모크)
  --quick : 390×844 KO 만 돈다

로컬 검증 항목
  A) 프리셋 room(가구만) — 단짝 유지 · 칸이 줄어 빠지는 인형 경고 → 취소 시 무변경(저장 안 함) / 확인 시 적용
  B) 프리셋 dolls(진열+장신구) — 칸 초과 경고 → 취소/확인 · 장신구 1인 1개
  C) 보유 검증 — 미보유 가구·없는 인형·중복·미보유 장신구·같은 인형 장신구 2개 차단
  D) 빈/깨진 세트(room=null) — 패널 빈칸 표시 + 정규화 null + 적용 차단
  E) 원석 교환 — 일반 30→무지개 1 · 무지개 10→단추 1 · 부족/음수/연타 차단 · 새로고침 저장
     · WorkshopCore.transact 순수성/거절/성공 경로
  F) KO/EN · 390/320 가로 넘침 0 · 콘솔/페이지 오류 0 · 대표 스크린샷
"""
import json
import os
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
LIVE = '--live' in sys.argv
QUICK = '--quick' in sys.argv
LIVE_URL = 'https://haetsalgalpi.github.io/claw-town/'
OUT = os.path.join(ROOT, 'screenshots', 'deploy_preset_ore_ex_20261224')
os.makedirs(OUT, exist_ok=True)

passed = 0
failed = []


def ok(cond, msg):
    global passed
    if cond:
        passed += 1
    else:
        failed.append(msg)
        print('FAIL:', msg)


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = None
if not LIVE:
    srv = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]
else:
    BASE = LIVE_URL

# ── 공통 시드 ─────────────────────────────────────────────
SEED_JS = """(cfg) => {
  const baseLayout = Object.assign({}, MyRoom.state.layout);
  const baseOwned = {};
  Object.keys(MyRoom.state.owned).forEach(k => { if (MyRoom.state.owned[k]) baseOwned[k] = true; });
  const got = cfg.got || {};
  const found = {};
  Object.keys(got).forEach(k => { found[k] = true; });
  const profile = Object.assign({
    coins: 1000, tickets: 0, pity: 0, tries: 0, streak: 0, got: got, found: found,
    machine: 'a1', theme: 'light', buff: null, foodBuff: null, potatoTotal: 0,
    coinsEarned: 0, coinsSpent: 0, peakCoins: 1000, shiftsCompleted: 0, dollsSold: 0,
    residentTour: { owner: 'guest', index: 99, done: true, skipped: true, skipGifts: true, attempts: 0 },
    paco: null, sandwichOrders: 0, sandwichShifts: 0, sandwichDay: '', sandwichPlays: 0,
    wishGuest: null, wishFountain: null, wishOwner: null, pushMachines: null, hiddenTitles: null,
    collectionClaims: {}, collectionCompleted: {}, vouchers: {},
    mailbox: { coinCredits: 0, ticketCredits: 0 }, mailTitles: {}, garden: null,
    mute: true, bgm: false, lastCoin: Date.now(), version: 1,
    workshopTour: { owner: 'guest', index: 99, skipped: true, granted: true }, awakening: {},
    workshop: Object.assign({
      revision: 5, stock: { cotton: 100, thread: 100, cloth: 100, button: 2, wood: 5, fabric: 5, paint: 5, parts: 5, gem: 1, piece: 3 },
      plans: {}, locked: {}, crafted: {}, gift: -1
    }, cfg.workshop || {}),
    mine: Object.assign({
      ore: 60, rainbow: 10, items: [], sets: [null, null, null], next: 4, best: 10, relic: 0,
      first25: true, lastRun: ''
    }, cfg.mine || {})
  }, cfg.profile || {});
  if (cfg.mine && cfg.mine.sets) {
    profile.mine.sets = cfg.mine.sets.map(set => {
      if (!set || !set.room) return set;
      const r = Object.assign({}, set.room);
      if (r.layoutPatch) {
        r.layout = Object.assign({}, baseLayout, r.layoutPatch);
        delete r.layoutPatch;
      } else if (r.layout) {
        r.layout = Object.assign({}, baseLayout, r.layout);
      }
      return Object.assign({}, set, { room: r });
    });
  }
  if (cfg.mine && cfg.mine.items) profile.mine.items = cfg.mine.items;
  localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(profile));
  const layout = Object.assign({}, baseLayout, cfg.layout || {});
  const owned = Object.assign({}, baseOwned, cfg.owned || {});
  const room = {
    v: 1, layout: layout, owned: owned, partner: cfg.partner || null, granted: true, welcome: true,
    effectSlots: [null, null, null], unlockedEffectSlots: 3, plush: cfg.plush || {}
  };
  localStorage.setItem('claw_town_orig_v1:myroom', JSON.stringify(room));
}"""

DOLLS = {
    'mainecoon': 2, 'ragdoll': 2, 'siamese': 1, 'tuxedo': 1, 'abyssinian': 1,
    'calico_orig': 1, 'cheesetabby': 1,
}


def seed(page, **cfg):
    if 'got' not in cfg:
        cfg['got'] = dict(DOLLS)
    page.evaluate(SEED_JS, cfg)
    page.reload(wait_until='networkidle')
    page.wait_for_timeout(900)
    dismiss(page)
    page.wait_for_timeout(400)


def dismiss(page):
    page.evaluate("""() => {
      try { ClawTown.game.closeDailyBanner(); } catch (e) {}
      document.querySelectorAll('.modal.on').forEach(m => { m.classList.remove('on'); m.setAttribute('aria-hidden', 'true'); });
    }""")


def snap(page):
    d = page.evaluate("""() => ({
      layout: Object.assign({}, MyRoom.state.layout),
      partner: MyRoom.state.partner,
      plush: JSON.parse(JSON.stringify(MyRoom.state.plush)),
      items: ClawTown.game.state.mine.items.map(it => Object.assign({}, it)),
      sets: JSON.parse(JSON.stringify(ClawTown.game.state.mine.sets)),
      ore: ClawTown.game.state.mine.ore,
      rainbow: ClawTown.game.state.mine.rainbow,
      button: ClawTown.game.state.workshop.stock.button,
      storedRoom: localStorage.getItem('claw_town_orig_v1:myroom'),
      storedProfile: localStorage.getItem('claw_town_orig_v1:profile')
    })""")
    prof = json.loads(d['storedProfile'] or '{}')
    mine = prof.get('mine') or {}
    d['storedFields'] = json.dumps({
        'sets': mine.get('sets'), 'ore': mine.get('ore'), 'rainbow': mine.get('rainbow'),
        'items': mine.get('items'),
        'button': ((prof.get('workshop') or {}).get('stock') or {}).get('button'),
    }, sort_keys=True, ensure_ascii=False)
    return d


def open_fx(page):
    page.evaluate("ClawTown.game.showScreen('myroom-fx')")
    page.wait_for_timeout(500)
    for _ in range(6):
        sk = page.query_selector('.rt-skip')
        if not sk or not sk.is_visible():
            break
        try:
            sk.click(timeout=3000)
        except Exception:
            break
        page.wait_for_timeout(250)


def open_workshop_trade(page):
    page.evaluate("ClawTown.game.showScreen('workshop')")
    page.wait_for_timeout(600)

    def _accept(d):
        try:
            d.accept()
        except Exception:
            pass

    page.on('dialog', _accept)
    try:
        for _ in range(8):
            skip = page.query_selector('.rt-skip')
            if not skip or not skip.is_visible():
                break
            try:
                skip.click(timeout=3000)
            except Exception:
                break
            page.wait_for_timeout(350)
        if page.locator('.ws-panel').count() == 0 and page.locator('[data-ws=tab][data-id="0"]').count():
            page.locator('[data-ws=tab][data-id="0"]').click()
            page.wait_for_timeout(450)
        for _ in range(4):
            skip = page.query_selector('.rt-skip')
            if not skip or not skip.is_visible():
                break
            try:
                skip.click(timeout=3000)
            except Exception:
                break
            page.wait_for_timeout(200)
    finally:
        try:
            page.remove_listener('dialog', _accept)
        except Exception:
            pass
    if page.locator('.ws-panel').count() == 0 and page.locator('[data-ws=tab][data-id="0"]').count():
        page.locator('[data-ws=tab][data-id="0"]').click()
        page.wait_for_timeout(450)


def click_dialog(page, selector, accept):
    box = {'msg': None}

    def h(d):
        box['msg'] = d.message
        if accept:
            d.accept()
        else:
            d.dismiss()

    page.on('dialog', h)
    try:
        page.click(selector)
        page.wait_for_timeout(450)
    finally:
        try:
            page.remove_listener('dialog', h)
        except Exception:
            pass
    return box['msg']


def toast_text(page):
    return page.evaluate("() => (document.getElementById('toast') || {}).textContent || ''")


# =========================================================
#  A) room 모드 — 단짝 유지 · 칸 감소 경고 → 취소/확인
# =========================================================
def scenario_room(page, shots=False):
    layout = {'main_display': 'acorn_shelf'}   # 6칸 (보유 acorn_shelf)
    owned = {'acorn_shelf': True}
    plush = {
        'main_display': ['mainecoon', 'ragdoll', 'siamese', 'tuxedo', None, None],
        'special_display': ['calico_orig'],
    }
    preset = {
        'room': {
            'layoutPatch': {'main_display': 'starter_shelf'},   # 3칸 진열장으로 교체
            'plush': {'main_display': ['mainecoon', 'ragdoll', 'siamese', None, None, None], 'special_display': ['calico_orig']},
            'partner': 'mainecoon',
        },
        'gear': [],
    }
    seed(page, layout=layout, owned=owned, plush=plush, partner='cheesetabby',
         mine={'ore': 60, 'rainbow': 10, 'items': [], 'sets': [preset, None, None], 'next': 1})
    open_fx(page)
    if shots:
        page.screenshot(path=os.path.join(OUT, '01_preset_panel_390_KO.png'))
    before = snap(page)
    ok(before['layout']['main_display'] == 'acorn_shelf', 'A 시작 배치 acorn_shelf')
    ok(before['partner'] == 'cheesetabby', 'A 시작 단짝 cheesetabby')

    # 취소 — 경고 문구 + 무변경 + 저장 안 함
    msg = click_dialog(page, '[data-mr=preset-apply][data-i="0"][data-part="room"]', False)
    ok(msg is not None, 'A room 칸 감소 경고(confirm) 표시')
    msg = msg or ''
    if shots:
        with open(os.path.join(OUT, '12_preset_cut_warning_dialog_KO.txt'), 'w', encoding='utf-8') as f:
            f.write(msg + '\n')
    ok('1마리' in msg and '빠지는 인형' in msg and '진열에서 빠져요' in msg, 'A 경고에 빠지는 인형 개수·내용: ' + repr(msg))
    ok('턱시도' in msg, 'A 빠지는 인형 이름 포함: ' + repr(msg))
    after_cancel = snap(page)
    ok(after_cancel['layout'] == before['layout'], 'A 취소 시 가구 배치 무변경')
    ok(after_cancel['plush'] == before['plush'], 'A 취소 시 진열 인형 무변경')
    ok(after_cancel['partner'] == before['partner'], 'A 취소 시 단짝 무변경')
    ok(after_cancel['storedRoom'] == before['storedRoom'], 'A 취소 시 myroom 저장 안 함')
    ok(after_cancel['storedFields'] == before['storedFields'], 'A 취소 시 프리셋·원석 저장 안 함')

    # 확인 — 가구 적용·단짝 유지·빠지는 인형만 제거
    msg = click_dialog(page, '[data-mr=preset-apply][data-i="0"][data-part="room"]', True)
    ok(msg is not None and '1마리' in (msg or ''), 'A 확인도 경고 후 적용: ' + repr(msg))
    after = snap(page)
    ok(after['layout']['main_display'] == 'starter_shelf', 'A 확인 시 프리셋 가구 적용')
    ok(after['partner'] == 'cheesetabby', 'A room 모드 단짝 유지 (프리셋 단짝 mainecoon 으로 안 바뀜)')
    ok(after['plush']['main_display'] == ['mainecoon', 'ragdoll', 'siamese'], 'A 칸 감소분 1마리만 빠짐: ' + json.dumps(after['plush'].get('main_display')))
    ok(after['plush']['special_display'] == ['calico_orig'], 'A 다른 진열대 유지')
    t = toast_text(page)
    ok('가구만' in t and '적용 완료' in t, 'A 적용 완료 토스트: ' + repr(t))
    stored = json.loads(after['storedRoom'])
    ok(stored['layout']['main_display'] == 'starter_shelf' and stored['partner'] == 'cheesetabby', 'A 저장에도 반영·단짝 유지')
    if shots:
        page.screenshot(path=os.path.join(OUT, '02_preset_room_applied_partner_kept_390.png'))

    # 단짝이 바뀌지 않았는지 myroom-plush 화면 상태로도 확인
    p_state = page.evaluate("() => MyRoom.partnerState().id")
    ok(p_state == 'cheesetabby', 'A MyRoom.partnerState 유지')

    # EN 경고 문구
    page.evaluate("() => { if(window.I18n) I18n.setLang('en'); }")
    page.wait_for_timeout(300)
    # 레이아웃을 다시 6칸으로 되돌리고 4마리 진열한 뒤 room 경고를 EN 으로 확인
    page.evaluate("""() => {
      MyRoom.state.layout.main_display = 'acorn_shelf';
      MyRoom.state.plush.main_display = ['mainecoon','ragdoll','siamese','tuxedo',null,null];
    }""")
    msg_en = click_dialog(page, '[data-mr=preset-apply][data-i="0"][data-part="room"]', False)
    ok(msg_en is not None and 'plushie' in (msg_en or '').lower() and 'removed' in (msg_en or '').lower(),
       'A EN 경고 번역: ' + repr(msg_en))
    if shots and msg_en:
        with open(os.path.join(OUT, '13_preset_cut_warning_dialog_EN.txt'), 'w', encoding='utf-8') as f:
            f.write(msg_en + '\n')
    page.evaluate("() => { if(window.I18n) I18n.setLang('ko'); }")
    page.wait_for_timeout(200)


# =========================================================
#  B) dolls 모드 — 칸 초과 경고 → 취소/확인 · 장신구 1인 1개
# =========================================================
def scenario_dolls(page, shots=False):
    layout = {'main_display': 'starter_shelf'}   # 3칸
    items = [
        {'uid': 1, 't': 0, 'lv': 1, 'owner': None},
        {'uid': 2, 't': 1, 'lv': 0, 'owner': None},
        {'uid': 3, 't': 2, 'lv': 0, 'owner': None},
    ]
    plush = {'main_display': ['mainecoon', None, None], 'special_display': [None]}
    preset = {
        'room': {
            'layoutPatch': dict(layout),
            'plush': {
                'main_display': ['mainecoon', 'ragdoll', 'siamese', 'tuxedo', 'abyssinian', 'calico_orig'],
                'special_display': ['cheesetabby'],
            },
            'partner': 'ragdoll',
        },
        'gear': [[1, 'mainecoon'], [2, 'ragdoll'], [3, 'siamese']],
    }
    seed(page, layout=layout, plush=plush, partner='cheesetabby',
         mine={'ore': 60, 'rainbow': 10, 'items': items, 'sets': [None, preset, None], 'next': 4})
    open_fx(page)
    before = snap(page)
    # 취소
    msg = click_dialog(page, '[data-mr=preset-apply][data-i="1"][data-part="dolls"]', False)
    ok(msg is not None and '3마리' in (msg or ''), 'B dolls 초과 경고 3마리: ' + repr(msg))
    after_cancel = snap(page)
    ok(after_cancel['plush'] == before['plush'], 'B 취소 시 진열 무변경')
    ok(after_cancel['partner'] == before['partner'], 'B 취소 시 단짝 무변경')
    ok([it['owner'] for it in after_cancel['items']] == [None, None, None], 'B 취소 시 장신구 무변경')
    ok(after_cancel['storedRoom'] == before['storedRoom'] and after_cancel['storedFields'] == before['storedFields'],
       'B 취소 시 저장 안 함')
    # 확인
    msg = click_dialog(page, '[data-mr=preset-apply][data-i="1"][data-part="dolls"]', True)
    ok(msg is not None and '3마리' in (msg or ''), 'B 확인도 경고 후 적용')
    after = snap(page)
    ok(after['plush']['main_display'] == ['mainecoon', 'ragdoll', 'siamese'], 'B 3칸까지만 진열: ' + json.dumps(after['plush'].get('main_display')))
    ok(after['plush']['special_display'] == ['cheesetabby'], 'B 특별 진열대 1마리')
    ok(after['partner'] == 'cheesetabby', 'B dolls 모드 단짝 유지')
    owners = {it['uid']: it['owner'] for it in after['items']}
    ok(owners == {1: 'mainecoon', 2: 'ragdoll', 3: 'siamese'}, 'B 장신구 owner 적용: ' + json.dumps(owners))
    ok(after['layout']['main_display'] == 'starter_shelf', 'B dolls 모드 가구 무변경')
    ok(after['storedFields'] != before['storedFields'], 'B 확인 시 profile 저장')
    if shots:
        page.screenshot(path=os.path.join(OUT, '03_preset_dolls_applied_390.png'))


# =========================================================
#  C) 보유 검증 — 미보유 가구·없는 인형·중복·미보유 장신구·1인 1개
# =========================================================
def scenario_validate(page, shots=False):
    layout = {'main_display': 'starter_shelf'}
    owned = {'acorn_shelf': True}     # xmas_wreath 는 미보유
    got = {'mainecoon': 1, 'ragdoll': 1, 'siamese': 1, 'tuxedo': 1, 'cheesetabby': 1}
    items = [
        {'uid': 1, 't': 0, 'lv': 1, 'owner': None},
        {'uid': 2, 't': 1, 'lv': 0, 'owner': None},
        {'uid': 3, 't': 2, 'lv': 0, 'owner': None},
    ]
    preset = {
        'room': {
            'layoutPatch': {'main_display': 'acorn_shelf', 'wall_left': 'xmas_wreath', 'table': 'no_such_item'},
            'plush': {
                'main_display': ['mainecoon', 'mainecoon', 'ghost_doll', 'ragdoll', 'siamese'],
                'special_display': ['tuxedo', 'tuxedo'],
            },
            'partner': 'ghost_doll',
        },
        'gear': [[1, 'mainecoon'], [2, 'mainecoon'], [3, 'ghost_doll'], [99, 'ragdoll']],
    }
    seed(page, layout=layout, owned=owned, got=got, partner='cheesetabby', plush={'main_display': ['tuxedo'], 'special_display': []},
         mine={'ore': 60, 'rainbow': 10, 'items': items, 'sets': [None, None, preset], 'next': 4})
    open_fx(page)
    msg = click_dialog(page, '[data-mr=preset-apply][data-i="2"][data-part="all"]', True)
    ok(msg is None, 'C 보유 검증(칸 초과 없음)이라 경고창 없음: ' + repr(msg))
    after = snap(page)
    ok(after['layout']['main_display'] == 'acorn_shelf', 'C 보유한 가구는 배치')
    ok('xmas_wreath' not in after['layout'].values(), 'C 미보유 가구 xmas_wreath 제외')
    ok('no_such_item' not in after['layout'].values(), 'C 없는 가구 id 제외')
    ok(after['layout'].get('wall_left') != 'xmas_wreath', 'C 미보유 가구 슬롯 비움')
    ok([x for x in after['plush']['main_display'] if x] == ['mainecoon', 'ragdoll', 'siamese'],
       'C 중복·없는 인형 제거(보유 1마리): ' + json.dumps(after['plush'].get('main_display')))
    ok(after['plush']['special_display'] == ['tuxedo'], 'C 특별 진열대 중복 제거 + 1칸 유지: ' + json.dumps(after['plush'].get('special_display')))
    ok(after['partner'] is None, 'C 없는 단짝(ghost_doll)은 null 처리')
    owners = {it['uid']: it['owner'] for it in after['items']}
    ok(owners[1] == 'mainecoon', 'C 장신구 uid1 → mainecoon')
    ok(owners[2] is None, 'C 같은 인형 두 번째 장신구 uid2 차단(null)')
    ok(owners[3] is None, 'C 없는 인형 owner(ghost_doll) 차단(null)')
    t = toast_text(page)
    ok('1개 제외' in t and '3개 제외' in t, 'C 제외 안내 토스트: ' + repr(t))
    if shots:
        page.screenshot(path=os.path.join(OUT, '04_preset_validated_390.png'))


# =========================================================
#  D) 빈/깨진 프리셋 — 빈칸 표시 · 정규화 null · 적용 차단
# =========================================================
def scenario_empty(page, shots=False):
    sets = [
        {'room': None, 'gear': []},
        {'room': None, 'gear': [[1, 'mainecoon']]},
        None,
    ]
    seed(page, layout={'main_display': 'starter_shelf'}, plush={'main_display': [None, None, None], 'special_display': [None]},
         mine={'ore': 60, 'rainbow': 10, 'items': [], 'sets': sets, 'next': 1})
    norm = page.evaluate("() => JSON.stringify(MineLink.mine().sets)")
    ok(json.loads(norm) == [None, None, None], 'D 정규화: 깨진 세트 모두 null: ' + norm)
    open_fx(page)
    off = page.locator('.mp-set .off').count()
    empty_cards = page.locator('.mp-set.empty').count()
    saved_marks = page.locator('.mp-set header small:not(.off)').count()
    ok(off == 3 and empty_cards == 3, 'D 빈 세트 3칸 모두 빈칸 표시 (off=%d empty=%d)' % (off, empty_cards))
    ok(saved_marks == 0, 'D 저장됨 표시 0')
    txt = page.locator('.mp-panel').inner_text()
    ok('저장됨' not in txt and txt.count('빈칸') == 3 and txt.count('비어 있어요') == 3, 'D 패널 문구')
    res = page.evaluate("() => MyRoom.presetApply(0, 'all')")
    ok(res and res.get('ok') is False and res.get('reason') == 'empty', 'D 빈 세트 적용 차단: ' + json.dumps(res))
    ok(page.locator('[data-mr=preset-apply]').count() == 0, 'D 빈 카드에는 적용 버튼 없음')
    if shots:
        page.screenshot(path=os.path.join(OUT, '05_preset_empty_cards_390.png'))


# =========================================================
#  E) 원석 교환 — UI · 저장 · 새로고침 · 연타 · 서버코어
# =========================================================
def scenario_ore(page, shots=False):
    seed(page, mine={'ore': 60, 'rainbow': 10, 'items': [], 'sets': [None, None, None], 'next': 1},
         workshop={'revision': 5, 'stock': {'cotton': 100, 'thread': 100, 'cloth': 100, 'button': 2, 'wood': 5, 'fabric': 5,
                                            'paint': 5, 'parts': 5, 'gem': 1, 'piece': 3}})
    open_workshop_trade(page)
    ok(page.locator('[data-ws="ore-trade"]').count() == 2, 'E 원석 교환 줄 2개')
    h3s = page.locator('.ws-panel h3').all_inner_texts()
    ok(any('원석 교환' in h for h in h3s), 'E 원석 교환 섹션 제목: ' + json.dumps(h3s, ensure_ascii=False))
    rows = page.evaluate("""() => Array.from(document.querySelectorAll('[data-ws="ore-trade"]')).map(b => {
      const a = b.closest('article');
      return { out: a.querySelector('output').textContent, max: a.querySelector('input').max, disabled: b.disabled,
               title: a.querySelector('b').textContent, imgs: Array.from(a.querySelectorAll('img.ws-icon')).map(im => im.getAttribute('src')) };
    })""")
    ok(len(rows) == 2 and '일반 원석 60 / 30' in rows[0]['out'] and '무지개 원석 1' in rows[0]['out'], 'E 줄0 미리보기: ' + json.dumps(rows[0], ensure_ascii=False))
    ok(rows[0]['max'] == '2' and rows[0]['imgs'] == ['assets/mine/tiles/t03.webp', 'assets/mine/tiles/t09.webp'], 'E 줄0 최대 2회·원석 아이콘 t03→t09')
    ok('무지개 원석 10 / 10' in rows[1]['out'] and rows[1]['max'] == '1' and rows[1]['imgs'] == ['assets/mine/tiles/t09.webp', 'assets/workshop/button.webp'],
       'E 줄1 미리보기: ' + json.dumps(rows[1], ensure_ascii=False))
    if shots:
        page.locator('[data-ws="ore-trade"]').nth(0).scroll_into_view_if_needed()
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(OUT, '06_ore_exchange_390_KO.png'))

    # ① 일반 원석 30 → 무지개 1
    page.locator('[data-ws="ore-trade"]').nth(0).locator('xpath=ancestor::article').locator('input').fill('1')
    page.wait_for_timeout(150)
    page.locator('[data-ws="ore-trade"][data-id="0"]').click()
    page.wait_for_timeout(600)
    st = snap(page)
    ok(st['ore'] == 30 and st['rainbow'] == 11 and st['button'] == 2, 'E 교환1 결과 ore 30 · rainbow 11 · button 2: ' + json.dumps({k: st[k] for k in ('ore', 'rainbow', 'button')}))
    stored = json.loads(st['storedProfile'])
    ok(stored['mine']['ore'] == 30 and stored['mine']['rainbow'] == 11, 'E 저장 profile 반영')

    # ② 무지개 원석 10 → 별빛 단추 1
    page.locator('[data-ws="ore-trade"][data-id="1"]').click()
    page.wait_for_timeout(600)
    st = snap(page)
    ok(st['ore'] == 30 and st['rainbow'] == 1 and st['button'] == 3, 'E 교환2 결과 ore 30 · rainbow 1 · button 3: ' + json.dumps({k: st[k] for k in ('ore', 'rainbow', 'button')}))
    if shots:
        page.locator('[data-ws="ore-trade"]').nth(0).scroll_into_view_if_needed()
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(OUT, '07_ore_exchange_done_390_KO.png'))

    # ③ 부족 — 입력 최대 초과 시 버튼 비활성
    row0 = page.locator('[data-ws="ore-trade"][data-id="0"]').locator('xpath=ancestor::article')
    ok(row0.locator('input').get_attribute('max') == '1', 'E 교환 후 줄0 최대 1회 갱신')
    row0.locator('input').fill('2')
    page.wait_for_timeout(200)
    ok(row0.locator('[data-ws="ore-trade"]').is_disabled(), 'E 보유 초과 입력 시 버튼 비활성')
    # 최대 버튼 → 1
    row0.locator('.max').click()
    page.wait_for_timeout(150)
    ok(row0.locator('input').input_value() == '1', 'E 최대 버튼 = 1')

    # ④ 연타 방지 — 같은 순간 두 번 눌러도 1회만 차감 (ore 30 → 0)
    page.evaluate("""() => { const b = document.querySelector('[data-ws="ore-trade"][data-id="0"]'); b.click(); b.click(); }""")
    page.wait_for_timeout(800)
    st = snap(page)
    ok(st['ore'] == 0 and st['rainbow'] == 2, 'E 연타에도 1회만: ' + json.dumps({k: st[k] for k in ('ore', 'rainbow', 'button')}))

    # ⑤ 새로고침 후 유지 (게스트 로컬 저장)
    page.reload(wait_until='networkidle')
    page.wait_for_timeout(600)
    dismiss(page)
    st = snap(page)
    ok(st['ore'] == 0 and st['rainbow'] == 2 and st['button'] == 3, 'E 새로고침 후 유지: ' + json.dumps({k: st[k] for k in ('ore', 'rainbow', 'button')}))

    # ⑥ WorkshopCore.transact 순수성·거절·성공
    core = page.evaluate("""() => {
      const K = WorkshopCore, C = WorkshopData;
      const out = {};
      const mk = () => ({ coins: 5, workshop: { revision: 2, stock: { button: 0 } }, mine: { ore: 30, rainbow: 5, items: [], sets: [null,null,null] } });
      const env = { now: Date.now(), rng: () => 0.5, doll: () => null, item: () => null };
      const run = (st, cmd) => { try { return { ok: true, r: K.transact(st, {owned:{}}, cmd, env) }; } catch (e) { return { ok: false, err: e.message }; } };
      // 정상 30→1
      let st = mk(); let before = JSON.stringify(st);
      let r = run(st, { action: 'ore-trade', id: 0, count: 1, revision: 2 });
      out.pure = JSON.stringify(st) === before;
      out.ok0 = r.ok && r.r.next.mine.ore === 0 && r.r.next.mine.rainbow === 6 && r.r.gains.rainbow === 1 && r.r.next.workshop.revision === 3;
      // 정상 10→단추
      st = mk(); st.mine.rainbow = 10;
      r = run(st, { action: 'ore-trade', id: 1, count: 1, revision: 2 });
      out.ok1 = r.ok && r.r.next.mine.rainbow === 0 && r.r.next.workshop.stock.button === 1 && r.r.gains.button === 1;
      // 다중 교환 2회
      st = mk(); st.mine.ore = 60;
      r = run(st, { action: 'ore-trade', id: 0, count: 2, revision: 2 });
      out.multi = r.ok && r.r.next.mine.ore === 0 && r.r.next.mine.rainbow === 7 && r.r.gains.rainbow === 2;
      // 부족
      st = mk(); out.lack0 = run(st, { action: 'ore-trade', id: 0, count: 2, revision: 2 });
      out.lack0 = out.lack0.ok === false && out.lack0.err === '보유 수량이 부족해요.';
      st = mk(); out.lack1 = run(st, { action: 'ore-trade', id: 1, count: 1, revision: 2 });
      out.lack1 = out.lack1.ok === false && out.lack1.err === '보유 수량이 부족해요.';
      // 잘못된 수량
      st = mk();
      out.bad = [-1, 0, 1.5, NaN, Infinity].every(c => { const x = run(st, { action: 'ore-trade', id: 0, count: c, revision: 2 }); return x.ok === false && x.err === '교환 수량 오류'; });
      out.badId = (() => { const x = run(st, { action: 'ore-trade', id: 7, count: 1, revision: 2 }); return x.ok === false && x.err === '없는 교환'; })();
      // 없는 mine 도 기본값으로 안전
      st = { coins: 0, workshop: { revision: 1, stock: {} } };
      out.noMine = (() => { const x = run(st, { action: 'ore-trade', id: 0, count: 1, revision: 1 }); return x.ok === false && x.err === '보유 수량이 부족해요.'; })();
      // revision 불일치 거절
      st = mk(); out.rev = (() => { const x = run(st, { action: 'ore-trade', id: 0, count: 1, revision: 1 }); return x.ok === false && x.err === '보유량이 바뀌었어요. 다시 확인해 주세요.'; })();
      // 데이터 정의
      out.def = JSON.stringify(C.oreTrades) === JSON.stringify([[{ore:30},{rainbow:1}],[{rainbow:10},{button:1}]]);
      return out;
    }""")
    ok(core['pure'], 'E transact 입력 state 불변')
    for k in ['ok0', 'ok1', 'multi', 'lack0', 'lack1', 'bad', 'badId', 'noMine', 'rev', 'def']:
        ok(core[k], 'E core.' + k)
    return st


def check_layout(page, tag, allow_overflow_sel=None):
    m = page.evaluate("""() => ({
      sw: document.documentElement.scrollWidth, iw: window.innerWidth,
      bodySw: document.body.scrollWidth
    })""")
    ok(m['sw'] <= m['iw'] + 2 and m['bodySw'] <= m['iw'] + 2, tag + ' 가로 넘침 0: ' + json.dumps(m))


def en_ore_ui(page, shots=False):
    seed(page, mine={'ore': 60, 'rainbow': 10, 'items': [], 'sets': [None, None, None], 'next': 1},
         workshop={'revision': 5, 'stock': {'cotton': 100, 'thread': 100, 'cloth': 100, 'button': 2, 'wood': 5, 'fabric': 5,
                                            'paint': 5, 'parts': 5, 'gem': 1, 'piece': 3}})
    page.evaluate("() => { if(window.I18n) I18n.setLang('en'); }")
    page.wait_for_timeout(300)
    open_workshop_trade(page)
    ok(page.locator('[data-ws="ore-trade"]').count() == 2, 'EN 원석 교환 줄 2개')
    head = page.locator('.ws-panel').inner_text()
    ok('Ore Exchange' in head, 'EN 원석 교환 제목 번역: ' + repr(head[:200]))
    ok('Regular Ore' in head or '일반 원석' in head, 'EN 라벨(일반 원석)')
    # readable text on ore rows
    row_txt = page.locator('[data-ws="ore-trade"]').nth(0).locator('xpath=ancestor::article').inner_text()
    ok('Rainbow Ore' in row_txt, 'EN 줄0 제목: ' + repr(row_txt))
    page.locator('[data-ws="ore-trade"]').nth(0).locator('xpath=ancestor::article').locator('input').fill('1')
    page.wait_for_timeout(250)
    out_txt = page.locator('[data-ws="ore-trade"]').nth(0).locator('xpath=ancestor::article').inner_text()
    ok('Regular Ore' in out_txt and 'Rainbow Ore' in out_txt, 'EN 줄0 교환 문구: ' + repr(out_txt))
    if shots:
        page.locator('[data-ws="ore-trade"]').nth(0).scroll_into_view_if_needed()
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(OUT, '09_ore_exchange_390_EN.png'))
    check_layout(page, 'EN 390 ore')
    page.evaluate("() => { if(window.I18n) I18n.setLang('ko'); }")
    page.wait_for_timeout(200)


def main():
    errors = []
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        sizes = [390] if QUICK else [390, 320]
        for w in sizes:
            page = b.new_page(viewport={'width': w, 'height': 844 if w == 390 else 640})
            page.set_extra_http_headers({'Cache-Control': 'no-cache', 'Pragma': 'no-cache'})
            page.on('pageerror', lambda e, w=w: errors.append('w%d pageerror: %s' % (w, e)))
            page.on('console', lambda m, w=w: errors.append('w%d console: %s' % (w, m.text)) if m.type == 'error' else None)
            failed_req = []
            page.on('response', lambda r, w=w: failed_req.append('w%d %s %s' % (w, r.status, r.url)) if r.status >= 400 else None)
            page.goto(BASE, wait_until='networkidle')
            page.wait_for_timeout(500)
            shots = (w == 390) and not LIVE
            if not LIVE:
                scenario_room(page, shots=shots)
                scenario_dolls(page)
                scenario_validate(page, shots=shots)
                scenario_empty(page, shots=shots)
                scenario_ore(page, shots=shots)
            else:
                # 라이브 스모크 — 게스트 상태에서 프리셋 패널·공방 재료 교환 탭(원석 교환 포함)이 뜨는지
                open_fx(page)
                ok(page.locator('.mp-panel').count() == 1, 'LIVE 프리셋 패널')
                open_workshop_trade(page)
                ok(page.locator('[data-ws=trade]').count() >= 10, 'LIVE 재료 교환 줄')
                ok(page.locator('[data-ws="ore-trade"]').count() == 2, 'LIVE 원석 교환 줄 2개')
                ok('원석 교환' in page.locator('.ws-panel').inner_text(), 'LIVE 원석 교환 제목 KO')
                page.evaluate("() => { if(window.I18n) I18n.setLang('en'); }")
                page.wait_for_timeout(400)
                ok('Ore Exchange' in page.locator('.ws-panel').inner_text(), 'LIVE 원석 교환 제목 EN')
            check_layout(page, 'w%d' % w)
            if not LIVE:
                en_ore_ui(page, shots=shots)
            if w == 320 and not LIVE:
                # 320px 원석 교환 UI + EN 스크린샷
                seed(page, mine={'ore': 60, 'rainbow': 10, 'items': [], 'sets': [None, None, None], 'next': 1})
                open_workshop_trade(page)
                if page.locator('[data-ws="ore-trade"]').count() == 2:
                    page.locator('[data-ws="ore-trade"]').nth(0).scroll_into_view_if_needed()
                    page.screenshot(path=os.path.join(OUT, '10_ore_exchange_320_KO.png'))
                    check_layout(page, 'KO 320 ore')
                    bb = page.locator('[data-ws="ore-trade"]').nth(0).locator('xpath=ancestor::article').bounding_box()
                    ok(bb is not None and bb['x'] >= -1 and bb['x'] + bb['width'] <= 322, '320 ore 줄 넘침 0: ' + json.dumps(bb))
                open_fx(page)
                page.screenshot(path=os.path.join(OUT, '11_preset_panel_320_KO.png'))
                check_layout(page, 'KO 320 preset')
            ok(len(errors) == 0, 'w%d 콘솔/페이지 오류 0: %s' % (w, json.dumps(errors[:6], ensure_ascii=False)))
            ok(len(failed_req) == 0, 'w%d HTTP 실패 0: %s' % (w, json.dumps(failed_req[:6], ensure_ascii=False)))
            page.close()
        b.close()
    if srv:
        srv.shutdown()
    print('PASS %d checks' % passed)
    if failed:
        print('FAILED %d:' % len(failed))
        for f in failed[:20]:
            print(' -', f)
        sys.exit(1)


if __name__ == '__main__':
    main()
