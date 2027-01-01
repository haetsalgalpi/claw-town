"""컷인 성공·대성공 — 추가 효과 표시 검수 (390×844)

usage: python3 scripts/check_mine_cutin_bonus.py [--live] [--keep]
  --live  : https://haetsalgalpi.github.io/claw-town/ 를 연다
  --keep  : 끝나고 서버를 닫지 않는다

액티브 재능 7종(0·1·4·5·7·8·10)에서 성공/대성공을 각각 띄워
  1) 컷인 안 효과 표시가 판정 결과(배지 + 실제 효과 + 더 붙은 값)로 바뀌는지
  2) 그 수치가 mine.js 가 실제로 적용하는 값과 같은지
  3) 보드 한 줄(mnNote)에도 판정 보너스가 남는지
  4) 390×844 에서 넘침·잘림이 없는지 (KO/EN)
를 본다.
"""
import json
import math
import os
import sys
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = '--live' in sys.argv
OUT = os.path.join(ROOT, 'screenshots/mine_cutin_bonus', 'live' if LIVE else 'local')
os.makedirs(OUT, exist_ok=True)
errors = []
failed = []
checks = []


def log_err(kind, text):
    errors.append('[%s] %s' % (kind, text))


def check(name, ok, detail=None):
    checks.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else ' :: ' + json.dumps(detail, ensure_ascii=False)[:700]))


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

# 재능 k → 그 재능을 가진 인형 (mine-data TALENT_OF 기준)
DOLL_OF = {0: 'baby_seal', 1: 'bath_capybara', 4: 'alpaca_baby', 5: 'aqua_beluga_prince',
           7: 'acorn_squirrel', 8: 'crystal_ball_rabbit', 10: 'bath_duck'}
# 검수에서 쓸 각성 단계 (AW_PARAM 열)
LVL_OF = {0: 3, 1: 2, 4: 1, 5: 3, 7: 0, 8: 2, 10: 1}
# 인형 성급(1~4성 등급별 재능 차등) — DOLL_OF 인형들의 data.js 성급
STARS_OF = {0: 2, 1: 3, 4: 2, 5: 4, 7: 2, 8: 3, 10: 1}
STAR_BONUS = {
    0:  {'gem': [0, 0, 1, 2]},
    1:  {'heal': [0, 1, 2, 3]},
    4:  {'jump': [0, 0, 1, 2]},
    5:  {'back': [0, 0, 1, 2]},
    7:  {'shield': [0, 0, 1, 2]},
    8:  {'layers': [0, 0, 1, 2]},
    10: {'convert': [0, 0, 1, 2]},
}
# mine-data.js AW_PARAM 사본 — 기대 문구를 파이썬에서 독립적으로 계산한다
PARAM = {
    0: {'shape': ['cross', 'rect', 'rect', 'rect', 'rect', 'rect'],
        'w': [1, 3, 5, 5, 7, 7], 'h': [1, 3, 3, 5, 5, 7],
        'greatShape': ['rect', 'rect', 'rect', 'rect', 'rect', 'rect'],
        'greatW': [3, 5, 5, 7, 7, 7], 'greatH': [3, 3, 5, 5, 7, 8],
        'gem': [0, 0, 0, 0, 0, 0]},
    1: {'heal': [4, 6, 7, 9, 11, 13]},
    4: {'jump': [3, 4, 4, 5, 6, 7]},
    5: {'back': [2, 3, 3, 4, 5, 6]},
    7: {'shield': [2, 3, 3, 4, 5, 6]},
    8: {'layers': [4, 5, 5, 6, 7, 8], 'cut': [1, 1, 2, 2, 3, 3]},
    10: {'convert': [2, 4, 5, 6, 7, 8]},
}
ALL_DOLLS = list(DOLL_OF.values()) + ['acorn_squirrel', 'abyssinian', 'wish_lucky_cat']

SEED = """
(function(){
  const dolls = %s;
  const got = {}; dolls.forEach(d => got[d] = 4);
  const awakening = %s;
  const profile = {
    coins: 6200, tickets: 3, pity: 0, tries: 0, streak: 0, got, found: Object.assign({}, got),
    machine: 'a1', theme: 'light', buff: null, foodBuff: null, potatoTotal: 0,
    coinsEarned: 1200, coinsSpent: 300, peakCoins: 5000, shiftsCompleted: 4, dollsSold: 0,
    residentTour: { owner: 'guest', index: 99, done: true, skipped: true, skipGifts: true, attempts: 0 },
    paco: null,
    sandwichOrders: 0, sandwichShifts: 0, sandwichDay: '', sandwichPlays: 0,
    wishGuest: null, wishFountain: null, wishOwner: null,
    pushMachines: null, hiddenTitles: null, collectionClaims: {}, collectionCompleted: {},
    vouchers: {}, mailbox: {coinCredits: 0, ticketCredits: 0}, mailTitles: {},
    garden: null, mute: true, bgm: false, lastCoin: Date.now(), version: 1,
    workshopTour: { owner: 'guest', index: 99, skipped: true, granted: true },
    awakening,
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
})();
""" % (json.dumps(ALL_DOLLS), json.dumps({d: LVL_OF[k] for k, d in DOLL_OF.items()}))


EN = {
    'badge': {'good': 'Success bonus', 'great': 'Perfect bonus'},
    'tag': {'good': 'Success', 'great': 'Perfect'},
}


def expected(k, grade, lang='ko'):
    """mine-data gradeFx 와 같은 식 — 기대 (badge, main, add, tag, delta)"""
    lvl = LVL_OF[k]
    p = {key: v[lvl] for key, v in PARAM[k].items()}
    for key, bonus in STAR_BONUS.get(k, {}).items():
        p[key] = p[key] + bonus[STARS_OF[k] - 1] if key in p else bonus[STARS_OF[k] - 1]
    good = grade == 'good'
    if lang == 'en':
        badge = EN['badge'][grade]
        tag = EN['tag'][grade]
    else:
        badge = '성공 보너스' if good else '대성공 보너스'
        tag = '성공' if good else '대성공'
    ko = lang != 'en'
    if k == 0:
        gem = p['gem']
        suf = (' · 원석 +%d' % gem if ko else ' · ore +%d' % gem) if gem else ''
        def lbl(great):
            sh = p['greatShape'] if great else p['shape']
            if sh == 'cross':
                return '십자 + (5칸)' if ko else 'Cross (5)'
            return ('%d×%d' % (p['greatW'], p['greatH'])) if great else ('%d×%d' % (p['w'], p['h']))
        if good:
            return badge, lbl(False) + (' 무료 채굴' if ko else ' free dig') + suf, ('에너지 +2' if ko else 'Energy +2'), tag, ('⚡ +2' if ko else 'Energy +2')
        return badge, lbl(True) + (' 대폭파' if ko else ' big blast') + suf, ('범위 확장' if ko else 'wider range'), tag, lbl(True) + (' 폭파' if ko else ' blast')
    if k == 1:
        heal = p['heal']
        if good:
            return badge, ('에너지 +%d' % (heal + 2) if ko else 'Energy +%d' % (heal + 2)), '+2', tag, '+2'
        great = min(14, int(math.floor(heal * 1.5 + 0.5)) + 2)
        return badge, ('에너지 +%d' % great if ko else 'Energy +%d' % great), ('×1.5 · 🛡️ +1' if ko else '×1.5 · Shield +1'), tag, ('🛡️ +1' if ko else 'Shield +1')
    if k == 4:
        main = ('최대 %d칸 이동' % p['jump']) if ko else ('Up to %d tiles' % p['jump'])
        if good:
            return badge, main, ('에너지 +2' if ko else 'Energy +2'), tag, ('⚡ +2' if ko else 'Energy +2')
        return badge, main, ('이동 비용 0' if ko else 'Move cost 0'), tag, ('이동비 0' if ko else 'Cost 0')
    if k == 5:
        main = ('%d층까지 복귀' % p['back']) if ko else ('Back %d floors' % p['back'])
        if good:
            return badge, main, ('에너지 +2' if ko else 'Energy +2'), tag, '⚡ +2'
        return badge, main, ('에너지 +4' if ko else 'Energy +4'), tag, '⚡ +4'
    if k == 7:
        digs = p['shield'] + (1 if good else 2)
        main = ('무료 채굴 %d회' % digs) if ko else ('%d free digs' % digs)
        if good:
            return badge, main, '+1', tag, ('+1회' if ko else '+1 dig')
        return badge, main, '+2', tag, ('+2회' if ko else '+2 digs')
    if k == 8:
        main = ('%d층 비용 −%d' % (p['layers'], p['cut'])) if ko else ('%d floors −%d' % (p['layers'], p['cut']))
        if good:
            return badge, main, ('에너지 +2' if ko else 'Energy +2'), tag, ('⚡ +2' if ko else 'Energy +2')
        return badge, main, ('첫 보석 무료' if ko else 'First gem free'), tag, ('첫 💎 무료' if ko else 'First gem free')
    if k == 10:
        cnv = p['convert'] + (1 if good else 2)
        main = ('원석 %d칸 변환' % cnv) if ko else ('Convert %d tiles' % cnv)
        if good:
            return badge, main, ('+1칸' if ko else '+1 tile'), tag, ('+1칸' if ko else '+1 tile')
        return badge, main, ('🌈 무지개 승격' if ko else 'Rainbow upgrade'), tag, ('🌈 승격' if ko else 'Rainbow')
    raise AssertionError(k)


FX_SNAP = """() => {
  const el = document.querySelector('.mn-cutin');
  if(!el) return {open:false};
  const fx = el.querySelector('.mn-cutin-fx');
  const badge = el.querySelector('.mn-cutin-fx-badge');
  const main = el.querySelector('.mn-cutin-fx-main');
  const add = el.querySelector('.mn-cutin-fx-add');
  const r = fx ? fx.getBoundingClientRect() : null;
  const bar = el.querySelector('.mn-cutin-bar');
  const br = bar ? bar.getBoundingClientRect() : null;
  const stage = el.querySelector('.mn-cutin-stage').getBoundingClientRect();
  const cs = fx ? getComputedStyle(fx) : null;
  return {
    open:true, cls:el.className, k:+el.getAttribute('data-k'),
    verdict:(el.querySelector('.mn-cutin-verdict')||{}).textContent,
    fxCls: fx ? fx.className : null, display: cs ? cs.display : null,
    badge: badge ? badge.textContent : null, badgeBg: badge ? getComputedStyle(badge).backgroundImage.slice(0,90) : null,
    main: main ? main.textContent : null,
    add: add ? add.textContent : null, addColor: add ? getComputedStyle(add).color : null,
    text: fx ? fx.innerText.replace(/\\n/g,' | ') : null,
    rect: r ? {x:+r.x.toFixed(1), y:+r.y.toFixed(1), w:+r.width.toFixed(1), h:+r.height.toFixed(1)} : null,
    vp:{w:innerWidth, h:innerHeight},
    overflowX: fx ? fx.scrollWidth - fx.clientWidth : null,
    barTop: br ? +br.top.toFixed(1) : null,
    stageBottom: +stage.bottom.toFixed(1),
    lvBottom: +(el.querySelector('.mn-cutin-lv').getBoundingClientRect().bottom).toFixed(1)
  };
}"""

CLEAR = """() => {
  document.querySelectorAll('.rt-skip').forEach(b => { try { b.click(); } catch(e){} });
  ['residentTour'].forEach(id => {
    const el = document.getElementById(id);
    if(el){ el.hidden = true; el.style.display = 'none'; }
  });
  document.querySelectorAll('#modal.on, .modal.on').forEach(m => {
    m.classList.remove('on'); m.setAttribute('aria-hidden', 'true');
  });
  try { ClawTown.game.state.paco = null; } catch(e){}
}"""


def wait(ms):
    page.wait_for_timeout(ms)


def clear_overlays(ms=250):
    page.evaluate(CLEAR)
    wait(ms)


def open_talent(k):
    """그 재능을 팀에 넣고 버튼을 눌러 실제 컷인을 띄운다 (효과도 그대로 적용되는 경로)"""
    page.evaluate("""(arg) => {
      const S = MineScreen.state;
      S.team = [arg.k, 2, 9];
      S.active = [arg.doll, 'acorn_squirrel', 'abyssinian'];
      S.charge = S.charge.map(()=>99);
      S.energy = Math.max(20, Math.min(S.cap - 8, 40));
      S.y = Math.max(S.y, 2); S.deep = Math.max(S.deep, S.y);
      S.armed = false; S.grade = 'normal'; S.jumpFree = false; S.backBonus = 0; S.colGemFree = false;
      if(arg.k === 10){
        for(let j = S.y; j <= S.y + 2 && j < 400; j++){ S.grid.set(j, [0,0,0,0,0,0,0]); }
      }
      MineScreen.draw('');
    }""", {'k': k, 'doll': DOLL_OF[k]})
    wait(160)
    page.click('#mnTeam .mn-member[data-k="%d"]' % k)
    page.wait_for_selector('.mn-cutin', timeout=3000)


def judge(grade):
    """마커 위치로 판정을 강제한다 — 대성공은 가운데, 성공은 ±0.14~0.20 구간"""
    if grade == 'great':
        lo, hi = 0.48, 0.52
    else:
        lo, hi = 0.30, 0.36
    got = page.evaluate("""(arg) => new Promise(res => {
      const t0 = performance.now();
      if(!document.querySelector('.mn-cutin-bar')){ res(null); return; }
      const tick = () => {
        const el = document.querySelector('.mn-cutin');
        const host = el && el.querySelector('.mn-cutin-bar');
        if(!host){ res('closed'); return; }
        const p = parseFloat(host.style.getPropertyValue('--p')) || 0;
        if(p >= arg.lo && p <= arg.hi){ el.click(); res(+p.toFixed(3)); return; }
        if(performance.now() - t0 > 4000){ res(null); return; }
        requestAnimationFrame(tick);
      };
      tick();
    })""", {'lo': lo, 'hi': hi})
    wait(300)
    return got


def run_case(k, grade, shot=None, lang='ko'):
    tag = 'k%d-%s' % (k, grade)
    before = page.evaluate("() => ({shield: MineScreen.state.shield, energy: MineScreen.state.energy})")
    open_talent(k)
    p = judge(grade)
    snap = page.evaluate(FX_SNAP)
    if p is None:
        print('!! 판정 실패', tag, lang, json.dumps(snap, ensure_ascii=False)[:400])
    if shot:
        page.screenshot(path=os.path.join(OUT, shot))
    badge, main, add, gtag, delta = expected(k, grade, lang)
    ok_text = (snap.get('badge') == badge and snap.get('main') == main and (snap.get('add') or '') == add)
    check('%s_fx_text[%s]' % (tag, lang), ok_text,
          {'got': [snap.get('badge'), snap.get('main'), snap.get('add')], 'want': [badge, main, add], 'marker': p})
    check('%s_fx_styled[%s]' % (tag, lang),
          snap.get('fxCls') == 'mn-cutin-fx on ' + grade and snap.get('display') == 'flex'
          and bool(snap.get('badgeBg')) and bool(snap.get('addColor')), snap.get('fxCls'))
    check('%s_fx_fits[%s]' % (tag, lang),
          snap.get('overflowX') == 0 and (snap.get('rect') or {}).get('x', -1) >= 0
          and snap['rect']['x'] + snap['rect']['w'] <= snap['vp']['w'] + 0.5
          and snap['rect']['y'] >= 0 and snap['rect']['y'] + snap['rect']['h'] <= snap['vp']['h'],
          {'rect': snap.get('rect'), 'vp': snap.get('vp'), 'overflowX': snap.get('overflowX')})
    if grade == 'great':
        check('%s_fx_above_bar[%s]' % (tag, lang),
              snap.get('barTop') is None or snap['rect']['y'] + snap['rect']['h'] < snap['barTop'],
              {'fxBottom': (snap['rect']['y'] + snap['rect']['h']) if snap.get('rect') else None, 'barTop': snap.get('barTop')})
    page.wait_for_selector('.mn-cutin', state='detached', timeout=4000)
    wait(320)
    state = page.evaluate("""() => ({
      note: document.getElementById('mnNote').textContent,
      noteClip: (()=>{ const n=document.getElementById('mnNote'); return n.scrollWidth - n.clientWidth; })(),
      grade: MineScreen.state.grade, jumpFree: MineScreen.state.jumpFree,
      backBonus: MineScreen.state.backBonus, colGemFree: MineScreen.state.colGemFree,
      energy: MineScreen.state.energy, shield: MineScreen.state.shield, cap: MineScreen.state.cap
    })""")
    want_note = gtag + ' ' + delta
    check('%s_note[%s]' % (tag, lang), want_note in (state.get('note') or ''),
          {'note': state.get('note'), 'want': want_note})
    check('%s_note_not_clipped[%s]' % (tag, lang), (state.get('noteClip') or 0) <= 0,
          {'note': state.get('note'), 'clipPx': state.get('noteClip')})
    # 판정이 실제 효과에 반영됐는지 — 상태 플래그/수치
    if k == 0:
        check('%s_effect[%s]' % (tag, lang), state['grade'] == grade, {'grade': state['grade']})
    if k == 4:
        check('%s_effect[%s]' % (tag, lang), state['jumpFree'] == (grade == 'great'),
              {'jumpFree': state['jumpFree'], 'grade': state['grade']})
    if k == 5:
        check('%s_effect[%s]' % (tag, lang), state['backBonus'] == (4 if grade == 'great' else 0),
              {'backBonus': state['backBonus']})
    if k == 8:
        check('%s_effect[%s]' % (tag, lang), state['colGemFree'] == (grade == 'great'),
              {'colGemFree': state['colGemFree']})
    if k == 7:
        add_shield = PARAM[7]['shield'][LVL_OF[7]] + (1 if grade == 'good' else 2)
        # 보드 한 줄은 누적 총량을 보여 준다 → 꼬리(성공 +1회)와 증가량으로 확인
        check('%s_effect[%s]' % (tag, lang),
              state['shield'] == before['shield'] + add_shield
              and ('%d' % state['shield']) in (state.get('note') or '')
              and delta in (state.get('note') or ''),
              {'before': before['shield'], 'after': state['shield'], 'want_add': add_shield, 'note': state.get('note')})
    if k == 10:
        n = PARAM[10]['convert'][LVL_OF[10]] + (1 if grade == 'good' else 2)
        check('%s_effect[%s]' % (tag, lang), ((' %d' % n) in (state.get('note') or '')
              or (' +%d' % n) in (state.get('note') or '')) and delta in (state.get('note') or ''),
              {'note': state.get('note'), 'want': n})
    return state


with sync_playwright() as pw:
    b = pw.chromium.launch()
    page = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    page.set_extra_http_headers({'Cache-Control': 'no-cache', 'Pragma': 'no-cache'})
    page.on('console', lambda m: log_err('console', m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: log_err('pageerror', str(e)))
    page.on('response', lambda r: failed.append('%s %s' % (r.status, r.url)) if r.status >= 400 else None)

    page.goto(BASE, wait_until='networkidle')
    page.evaluate(SEED)
    page.reload(wait_until='networkidle')
    wait(1200)
    page.evaluate("""() => {
      try { ClawTown.game.closeDailyBanner && ClawTown.game.closeDailyBanner(); } catch(e){}
      document.querySelectorAll('.modal.on').forEach(m => { m.classList.remove('on'); m.setAttribute('aria-hidden','true'); });
    }""")
    wait(300)
    check('no_boot_errors', not errors, errors[:4])

    # 광산 입장
    page.evaluate("ClawTown.game.showScreen('mine')")
    wait(900)
    clear_overlays(300)
    if not page.evaluate("() => document.getElementById('mnPanel').open"):
        page.click('#mnPartyBtn')
        wait(400)
    page.evaluate("""() => {
      MineScreen.ui.party = ['baby_seal','bath_capybara','acorn_squirrel'];
      document.getElementById('mnStart').disabled = false;
    }""")
    page.click('#mnStart')
    wait(900)
    page.evaluate("() => { MineScreen.state.charge = MineScreen.state.charge.map(()=>99); MineScreen.state.energy = 40; MineScreen.draw(''); }")
    wait(200)
    page.screenshot(path=os.path.join(OUT, '00-board.png'))

    # 각성 단계가 의도대로 걸렸는지
    lv = page.evaluate("() => Object.fromEntries(Object.entries(%s).map(([d,l]) => [d, DollAwaken.levelOf(d)]))"
                       % json.dumps({d: LVL_OF[k] for k, d in DOLL_OF.items()}))
    print('LEVELS', json.dumps(lv, ensure_ascii=False))
    check('awaken_levels_seeded', all(lv.get(d) == LVL_OF[k] for k, d in DOLL_OF.items()), lv)

    # ---- 재능 7종 × 성공/대성공 ----
    for k in [0, 1, 4, 5, 7, 8, 10]:
        for grade in ['good', 'great']:
            run_case(k, grade, shot='%02d-k%d-%s.png' % (1 + k, k, grade), lang='ko')

    # ---- 컷인 정면 스크린샷 (대성공, 파괴의 화신·연금술사) ----
    open_talent(0)
    judge('great')
    wait(300)
    page.screenshot(path=os.path.join(OUT, '20-cutin-great-blast-full.png'))
    page.wait_for_selector('.mn-cutin', state='detached', timeout=4000)
    wait(300)

    # ---- 영어 모드 ----
    page.evaluate("() => I18n.setLang('en')")
    wait(600)
    en_cases = []
    for k in [0, 1, 4, 5, 7, 8, 10]:
        for grade in ['good', 'great']:
            st = run_case(k, grade, shot=None, lang='en')
            en_cases.append((k, grade, st.get('note')))
    wait(200)
    en_snap = page.evaluate(FX_SNAP) if page.query_selector('.mn-cutin') else None
    print('EN_NOTES', json.dumps(en_cases, ensure_ascii=False))
    hg = [n for (_, _, n) in en_cases if n and any('\uac00' <= ch <= '\ud7a3' for ch in n)]
    check('en_notes_no_hangul', not hg, hg)
    # 영어 컷인 스크린샷 (같은 케이스를 한 번 더 — 화면 전체 확인용)
    run_case(0, 'great', shot='30-cutin-great-en.png', lang='en')
    page.evaluate("() => I18n.setLang('ko')")
    wait(400)

    # ---- 일반 판정은 기존 기본 수치 그대로 ----
    open_talent(1)
    page.evaluate("""() => new Promise(res => {
      const host = document.querySelector('.mn-cutin-bar');
      const tick = () => {
        const p = parseFloat(host.style.getPropertyValue('--p')) || 0;
        if(p < 0.08){ document.querySelector('.mn-cutin').click(); res(p); return; }
        requestAnimationFrame(tick);
      };
      tick();
    })""")
    wait(120)
    normal = page.evaluate(FX_SNAP)
    print('NORMAL', json.dumps(normal, ensure_ascii=False))
    check('normal_keeps_base', normal.get('verdict') == '일반' and normal.get('main') is None
          and (normal.get('text') or '').startswith('에너지 +'), normal)
    page.screenshot(path=os.path.join(OUT, '40-cutin-normal.png'))
    page.wait_for_selector('.mn-cutin', state='detached', timeout=4000)

    print('ERRORS', json.dumps(errors, ensure_ascii=False))
    print('FAILED', json.dumps(failed[:12], ensure_ascii=False))
    check('no_console_errors', not errors, errors[:5])
    check('no_network_errors', not failed, failed[:5])
    b.close()
if srv and '--keep' not in sys.argv:
    srv.shutdown()

bad = [c for c in checks if not c[1]]
print('SUMMARY %d/%d' % (len(checks) - len(bad), len(checks)))
for c in bad:
    print(' - FAILED:', c[0], json.dumps(c[2], ensure_ascii=False)[:400])
sys.exit(1 if bad else 0)
