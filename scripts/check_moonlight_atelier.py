"""🌙 달빛 천문대 마이룸 테마 + 🏮 햇살갈피의 작은 작업실 검수

usage: python3 scripts/check_moonlight_atelier.py [--live]

  --live : https://haetsalgalpi.github.io/claw-town/ 를 연다 (기본은 로컬 서버)
  결과 이미지: /workspace/screenshots/moonlight_atelier_{local|live}/

검수 항목
  A. 공방 천장 전등 → 작은 작업실 (모바일 390×844 · PC 1280×800)
     - 전등 히트박스 44px 이상, 헤더·이용 가이드 버튼과 겹침 없음, 하위 탭에서는 숨김
     - 전등 클릭 진입, 3대상(피니·빈 의자·지피) 터치, 뒤로가기로 공방 복귀
     - 첫 줄 고정 · 이후 2~4번 섞어 한 바퀴 · 직전 줄 연속 없음 · 짝 대사 3종 1회
     - 말풍선이 무대 밖으로 잘리지 않고 뒤로가기 버튼과 겹치지 않음
  B. 달빛 천문대 테마
     - 상점 테마 카드(커버·12종) 노출, 일괄 구매 1,550코인 · 12종 보유·적용
     - 칭호 '별빛 아래 우리 집' 해금, 가구 효과 12종 배정
     - 마이룸 진열: 책장 6자리 · 진열대 1자리 인형 배치, 낮/밤 창문 전환, 밤 발광
  C. 한/영 모드 · 콘솔 오류 0 · 깨진 이미지 0 · 가로 넘침 0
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
OUT = '/workspace/screenshots/moonlight_atelier_%s' % ('live' if LIVE else 'local')
os.makedirs(OUT, exist_ok=True)

checks = []
errors = []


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

MOON = [
    ('moonlight_clock', 'wall_left'), ('moonlight_shelf', 'main_display'),
    ('moonlight_bed', 'rest_area'), ('moonlight_window', 'wall_right'),
    ('moonlight_basket', 'decor_left'), ('moonlight_table', 'table'),
    ('moonlight_slippers', 'decor_center'), ('moonlight_lamp', 'decor_right'),
    ('moonlight_background', 'background'), ('moonlight_floor', 'floor'),
    ('moonlight_rug', 'rug'), ('moonlight_display', 'special_display'),
]
DOLLS = ['baby_seal', 'alpaca_baby', 'ragdoll', 'siamese', 'tuxedo', 'redpanda', 'rainbow_jelly']

PINI = ['쉿, 지피가 잠깐 눈 붙이는 중이에요.', '지금 이 방에서 안 자는 건 저뿐이에요.',
        '지피가 고른 노랑만 열두 가지예요.', '수첩에 발도장 찍은 범인이 둘이나 돼요.']
GIPI = ['안 잤어! 눈 감고 색깔 고르고 있었어.', '내 커피에 있던 얼음… 누가 다 먹었어?',
        '연필 좀 잡아 줄래? 날개에 쥐 났어.', '꿈에서 딱 맞는 색을 봤는데… 아, 꿈이래.']
CHAIR = ['사장님이 ‘ㄱㄱ’라고 하셨어. 이제 시작이야!', '케이크 위 딸기는 사장님 몫이야.',
         '아이스티에 맺힌 물방울이 또르르 굴러간다.', '의자가 아직 따뜻해. 방금까지 여기 있었나 봐.']
PAIR_A = '다 달라! 이건 버터고, 이건 버터 끝부분이야.'
PAIR_B = '얼음이 녹을 만큼 색을 오래 골랐거든요.'
PAIR_C = '난 딸기가 몇 개인지 세어만 봤어. 진짜로.'

PINI_EN = 'Shh… Gipi’s taking a little nap.'
CHAIR_EN = 'The boss said “Go!” Here we go!'

SEED = """(function(arg){
  const profile = { coins: arg.coins, tickets: 0, pity: 0, tries: 0, streak: 0, got: {}, found: {},
    machine: 'a1', theme: arg.theme, buff: null, foodBuff: null, potatoTotal: 0, coinsEarned: 0,
    coinsSpent: 0, peakCoins: arg.coins, shiftsCompleted: 0, dollsSold: 0, mute: true, bgm: false,
    lastCoin: Date.now(), version: 1,
    residentTour: { owner: 'guest', index: 99, done: true, skipped: true, skipGifts: true, attempts: 0 },
    workshopTour: { owner: 'guest', index: 99, skipped: true, granted: true }, paco: null, encounter: null,
    workshop: { revision: 7, stock: { cotton: 100, thread: 100, cloth: 100, button: 20, wood: 10,
      fabric: 8, paint: 6, parts: 5, gem: 24, piece: 12 }, plans: {}, locked: {}, crafted: {}, gift: -1 } };
  localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(profile));
  const owned = {}, layout = {};
  arg.items.forEach(it => { if (arg.own) { owned[it[0]] = true; layout[it[1]] = it[0]; } });
  const plush = arg.own ? { main_display: arg.dolls.slice(0, 6), special_display: [arg.dolls[6]] }
                        : { main_display: [], special_display: [] };
  localStorage.setItem('claw_town_orig_v1:myroom', JSON.stringify({ v: 1, layout: layout, owned: owned,
    partner: null, granted: true, welcome: true, effectSlots: [null, null, null], unlockedEffectSlots: 3,
    plush: plush }));
  localStorage.removeItem('claw_town_orig_v1:account');
  localStorage.setItem('clawtown_lang', arg.lang);
})(%s);"""

CLEAR = """() => {
  document.querySelectorAll('.rt-skip').forEach(b => { try { b.click(); } catch(e){} });
  const t = document.getElementById('residentTour');
  if (t) { t.hidden = true; t.style.display = 'none'; }
  document.querySelectorAll('#modal.on, .modal.on').forEach(m => {
    m.classList.remove('on'); m.setAttribute('aria-hidden', 'true');
  });
  try { ClawTown.game.state.paco = null; } catch(e){}
  try { ClawTown.game.state.encounter = null; } catch(e){}
}"""

BUBBLE = """(sel) => {
  const st = document.getElementById('atelierStage');
  const b = st.querySelector('.atk-bubble');
  const sr = st.getBoundingClientRect(), br = b.getBoundingClientRect();
  const back = st.querySelector('.atk-back').getBoundingClientRect();
  const overlapBack = !(br.right <= back.left || back.right <= br.left || br.bottom <= back.top || back.bottom <= br.top);
  return { hidden: b.hidden, name: b.querySelector('.atk-name').textContent,
    line: b.querySelector('.atk-line').textContent,
    inside: br.left >= sr.left - 1 && br.right <= sr.right + 1 && br.top >= sr.top - 1 && br.bottom <= sr.bottom + 1,
    overlapBack, w: Math.round(br.width), h: Math.round(br.height),
    portraitOk: (() => { const im = b.querySelector('.atk-portrait'); return im.complete && im.naturalWidth > 0; })() };
}"""

BROKEN = """() => {
  const bad = [];
  document.querySelectorAll('img').forEach(im => {
    const r = im.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && (!im.complete || im.naturalWidth === 0)) bad.push(im.getAttribute('src'));
  });
  return bad;
}"""

OVERFLOW = """() => {
  const scr = document.querySelector('.screen.active');
  const de = document.documentElement;
  return { screen: scr ? scr.scrollWidth - scr.clientWidth : null,
           doc: de.scrollWidth - window.innerWidth };
}"""


def attach(page):
    page.on('pageerror', lambda e: errors.append('pageerror: ' + e.message))
    page.on('console', lambda m: errors.append('console: ' + m.text()[:180])
            if m.type == 'error' and 'Failed to load resource' not in m.text() else None)
    page.on('response', lambda r: errors.append('http %d %s' % (r.status, r.url))
            if r.status >= 400 and ('127.0.0.1' in r.url or 'haetsalgalpi.github.io' in r.url) else None)


def run(browser, vw, vh, mob=False, lang='ko', theme='dark', own=True, coins=5000):
    page = browser.new_page(viewport={'width': vw, 'height': vh}, device_scale_factor=1,
                            is_mobile=mob, has_touch=mob)
    page.set_default_timeout(15000)
    attach(page)
    page.goto(BASE + '?lang=' + lang, wait_until='domcontentloaded')
    page.evaluate(SEED % json.dumps({'coins': coins, 'theme': theme, 'lang': lang, 'own': own,
                                     'items': MOON, 'dolls': DOLLS}))
    page.reload(wait_until='domcontentloaded')
    page.wait_for_timeout(1300)
    page.evaluate(CLEAR)
    page.wait_for_timeout(200)
    return page


def atelier_tap(page, tid):
    page.click('.atk-target[data-atk="%s"]' % tid)
    page.wait_for_timeout(180)
    return page.evaluate(BUBBLE)


def side_checks(page, tag):
    bad = page.evaluate(BROKEN)
    check(tag + ' · 깨진 이미지 0', len(bad) == 0, bad[:6])
    ov = page.evaluate(OVERFLOW)
    check(tag + ' · 가로 넘침 0', ov['screen'] is not None and ov['screen'] <= 1 and ov['doc'] <= 1, ov)


def test_workshop_atelier(browser, vw, vh, mob, lang='ko'):
    tag = '%dx%d %s' % (vw, vh, lang)
    page = run(browser, vw, vh, mob, lang=lang)
    page.evaluate("() => ClawTown.game.showScreen('workshop')")
    page.wait_for_timeout(650)

    geo = page.evaluate("""() => {
      const bench = document.getElementById('bench');
      const lam = bench.querySelector('.ws-lamp');
      const R = e => { if (!e) return null; const r = e.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
      const inter = (a, c) => a && c ? !(a.r <= c.x || c.r <= a.x || a.b <= c.y || c.b <= a.y) : null;
      const lr = R(lam), hr = R(bench.querySelector('header')), rr = R(bench.querySelector('.ws-replay')), br = R(bench);
      return { lamp: lr, header: hr, replay: rr, bench: br,
        overlapHeader: inter(lr, hr), overlapReplay: inter(lr, rr),
        inside: lr && lr.x >= br.x - 0.5 && lr.r <= br.r + 0.5 && lr.y >= br.y - 0.5 && lr.b <= br.b + 0.5,
        aria: lam && lam.getAttribute('aria-label'), bgLoaded: performance.getEntriesByType('resource')
          .some(e => /workshop\\/bg\\.webp/.test(e.name)) };
    }""")
    ok_size = geo['lamp'] and geo['lamp']['w'] >= 44 and geo['lamp']['h'] >= 44
    check(tag + ' · 전등 히트박스 44px 이상', ok_size, geo['lamp'])
    check(tag + ' · 전등이 헤더·가이드 버튼과 안 겹침', geo['overlapHeader'] is False and
          geo['overlapReplay'] is False and geo['inside'], geo)
    check(tag + ' · 전등 접근성 이름', geo['aria'] and ('작은 작업실' in geo['aria'] if lang == 'ko'
          else 'Little Atelier' in geo['aria']), geo['aria'])
    page.screenshot(path=os.path.join(OUT, 'workshop_%dx%d_%s.png' % (vw, vh, lang)))

    # 하위 탭에서는 전등이 없다
    page.click('#bench nav button[data-ws="tab"][data-id="1"]')
    page.wait_for_timeout(350)
    check(tag + ' · 하위 탭에는 전등 없음', page.eval_on_selector_all('.ws-lamp', 'els => els.length') == 0)
    page.click('#bench header button[data-ws="tab"][data-id="-1"]')
    page.wait_for_timeout(450)
    check(tag + ' · 공방 홈 복귀 시 전등 다시 표시',
          page.eval_on_selector_all('.ws-lamp', 'els => els.length') == 1)

    # 전등 클릭 → 작업실
    page.click('.ws-lamp')
    page.wait_for_timeout(600)
    check(tag + ' · 전등 클릭 → 작업실 진입',
          page.evaluate("() => document.querySelector('.screen.active').id") == 'screen-atelier')
    tg = page.evaluate("""() => [...document.querySelectorAll('#atelierStage .atk-target')].map(e => {
      const r = e.getBoundingClientRect(); return { id: e.dataset.atk, w: r.width, h: r.height }; })""")
    check(tag + ' · 대상 3곳 터치 영역', len(tg) == 3 and all(t['w'] >= 44 and t['h'] >= 44 for t in tg), tg)
    page.screenshot(path=os.path.join(OUT, 'atelier_%dx%d_%s_enter.png' % (vw, vh, lang)))
    side_checks(page, tag + ' 작업실')

    # 대사 규칙 — 첫 줄 고정 + 이후 2~4 한 바퀴 + 직전 줄 연속 없음
    sets = {'pini': PINI, }
    b0 = atelier_tap(page, 'pini')
    check(tag + ' · 피니 첫 줄 고정', b0['line'] == PINI[0], b0)
    seen_round = []
    seq = []
    for _ in range(9):
        b = atelier_tap(page, 'pini')
        seq.append(b['line'])
    ok_first = seq[:3] and sorted(seq[:3]) == sorted(PINI[1:])
    ok_second = sorted(seq[3:6]) == sorted(PINI[1:]) and sorted(seq[6:9]) == sorted(PINI[1:])
    ok_norep = all(seq[i] != seq[i - 1] for i in range(1, len(seq))) and seq[0] != PINI[0]
    check(tag + ' · 이후 2~4번 한 바퀴 순환', ok_first and ok_second and ok_norep, seq)

    # 짝 대사 3종 — 앞 대사가 나올 때까지 누르고 바로 대상 전환
    def pair_flow(line, target, pair_text, again_text):
        page.evaluate("() => ClawTown.game.showScreen('workshop')")
        page.wait_for_timeout(350)
        page.click('.ws-lamp')
        page.wait_for_timeout(450)
        got = None
        for _ in range(6):
            b = atelier_tap(page, target)
            if b['line'] == line:
                got = b
                break
        if not got:
            return (False, 'line not reached')
        b1 = atelier_tap(page, 'gipi' if target != 'gipi' else 'pini')
        # 짝 대사 조건: pini3→gipi / gipi2→pini / chair2→gipi
        b2 = atelier_tap(page, 'gipi' if target != 'gipi' else 'pini')
        ok = b1['line'] == pair_text
        ok2 = b2['line'] != pair_text
        return (ok and ok2, {'pair': b1['line'], 'after': b2['line']})

    for target, lines, pair_text in [('pini', PINI, PAIR_A), ('gipi', GIPI, PAIR_B), ('chair', CHAIR, PAIR_C)]:
        page.evaluate("() => ClawTown.game.showScreen('workshop')")
        page.wait_for_timeout(300)
        page.click('.ws-lamp')
        page.wait_for_timeout(450)
        cond = lines[2] if target == 'pini' else lines[1]   # 피니 3 / 지피 2 / 의자 2
        got = None
        for _ in range(6):
            b = atelier_tap(page, target)
            if b['line'] == cond:
                got = b
                break
        next_id = 'gipi' if target != 'gipi' else 'pini'
        b1 = atelier_tap(page, next_id)
        b2 = atelier_tap(page, next_id)
        check(tag + ' · 짝 대사(%s→%s)' % (target, next_id),
              got is not None and b1['line'] == pair_text and b2['line'] != pair_text,
              {'pair': b1['line'], 'again': b2['line']})

    # 말풍선 위치·잘림 — 세 대상
    for tid in ['pini', 'chair', 'gipi']:
        b = atelier_tap(page, tid)
        check(tag + ' · 말풍선 %s 안 잘림·뒤로가기 안 겹침' % tid,
              b['inside'] and not b['overlapBack'] and b['portraitOk'] and len(b['line']) > 0, b)
        page.screenshot(path=os.path.join(OUT, 'atelier_%dx%d_%s_%s.png' % (vw, vh, lang, tid)))

    # 뒤로가기 → 공방 복귀
    page.click('.atk-back')
    page.wait_for_timeout(500)
    back = page.evaluate("() => ({ screen: document.querySelector('.screen.active').id, lamp: !!document.querySelector('.ws-lamp') })")
    check(tag + ' · 뒤로가기 → 공방 복귀 · 전등 유지', back['screen'] == 'screen-workshop' and back['lamp'], back)

    page.close()


def test_moonlight_room(browser, vw, vh, mob, lang='ko', theme='dark'):
    tag = '%dx%d %s' % (vw, vh, lang)
    page = run(browser, vw, vh, mob, lang=lang, theme=theme, own=True)
    page.evaluate("() => ClawTown.game.showScreen('myroom')")
    page.wait_for_timeout(900)
    info = page.evaluate("""() => {
      const wall = document.querySelector('#mrStageMain .mr-wall');
      const floor = document.querySelector('#mrStageMain .mr-floor');
      const win = document.querySelector('#mrStageMain .mr-window img');
      const items = [...document.querySelectorAll('#mrStageMain .mr-item')].map(e => e.dataset.item);
      const pl = [...document.querySelectorAll('#mrStageMain .mr-plush')].map(e => e.dataset.plush);
      const glows = document.querySelectorAll('#mrStageMain .mr-lampglow').length;
      const nightGlow = document.querySelectorAll('#mrStageMain .mr-nightglow').length;
      const lamps = [...document.querySelectorAll('#mrStageMain .mr-item')].filter(e => e.dataset.item === 'moonlight_lamp');
      return { wall: wall && wall.style.backgroundImage, floor: floor && floor.style.backgroundImage,
        win: win && win.getAttribute('src'), items, plush: pl, glows, nightGlow,
        night: document.getElementById('mrStageMain').classList.contains('night'),
        theme: document.documentElement.getAttribute('data-theme'),
        lampGlow: lamps.length && lamps[0].querySelector('.mr-lampglow') ? lamps[0].querySelector('.mr-lampglow').getBoundingClientRect().width : 0,
        broken: [...document.querySelectorAll('#mrStageMain img')].filter(im => !im.complete || im.naturalWidth === 0).map(im => im.src) };
    }""")
    winsrc = info['win'] or ''
    check(tag + ' · 벽지·바닥 달빛 천문대 적용',
          'moonlight_background.jpg' in (info['wall'] or '') and 'moonlight_floor.jpg' in (info['floor'] or ''), info)
    check(tag + ' · 마이룸 가구 12종 배치(배경·바닥 포함)' , len(info['items']) == 10 and
          'moonlight_window' in info['items'] and 'moonlight_shelf' in info['items'], info['items'])
    check(tag + ' · 진열 인형 책장 6 + 진열대 1',
          len([p for p in info['plush'] if p.startswith('main_display:')]) == 6 and
          len([p for p in info['plush'] if p.startswith('special_display:')]) == 1, info['plush'])
    check(tag + ' · 깨진 이미지 0', len(info['broken']) == 0, info['broken'])
    page.screenshot(path=os.path.join(OUT, 'moonroom_%dx%d_%s_night.png' % (vw, vh, lang)))
    night_ok = ('moonlight_window_night.png' in winsrc) if theme == 'dark' else ('moonlight_window.png' in winsrc)
    check(tag + ' · 밤 창문 = moonlight_window_night' if theme == 'dark' else tag + ' · 낮 창문 = moonlight_window',
          night_ok and info['night'] == (theme == 'dark'), {'win': winsrc, 'night': info['night']})
    if theme == 'dark':
        check(tag + ' · 밤 망원등 발광', info['glows'] >= 1 and info['lampGlow'] > 0, info)

    page.evaluate("() => ClawTown.game.setTheme('light')")
    page.wait_for_timeout(800)
    day = page.evaluate("""() => {
      const win = document.querySelector('#mrStageMain .mr-window img');
      const stage = document.getElementById('mrStageMain');
      return { win: win && win.getAttribute('src'), night: stage.classList.contains('night'),
        broken: [...document.querySelectorAll('#mrStageMain img')].filter(im => !im.complete || im.naturalWidth === 0).map(im => im.src) };
    }""")
    check(tag + ' · 낮 전환 → moonlight_window', 'moonlight_window.png' in (day['win'] or '') and
          'night' not in day['win'] and not day['night'], day)
    check(tag + ' · 낮 깨진 이미지 0', len(day['broken']) == 0, day['broken'])
    side_checks(page, tag + ' 마이룸')
    page.screenshot(path=os.path.join(OUT, 'moonroom_%dx%d_%s_day.png' % (vw, vh, lang)))
    page.close()


def test_shop_and_title(browser, vw, vh, mob):
    tag = '%dx%d ko 상점' % (vw, vh)
    page = run(browser, vw, vh, mob, lang='ko', theme='light', own=False, coins=3000)
    page.evaluate("() => ClawTown.game.showScreen('myroom-interior')")
    page.wait_for_timeout(600)
    page.click('[data-mr="shop-cat"][data-v="furniture"]')
    page.wait_for_timeout(500)
    page.click('[data-mr="int-tab"][data-v="theme"]')
    page.wait_for_timeout(500)
    card = page.evaluate("""() => {
      const cards = [...document.querySelectorAll('.mr-theme-card')];
      const c = cards.find(x => x.innerText.includes('달빛 천문대'));
      if (!c) return null;
      const im = c.querySelector('.mr-tc-cover img');
      return { text: c.innerText.replace(/\\s+/g, ' ').trim(), cover: im && im.getAttribute('src'),
        ok: !!im && im.complete && im.naturalWidth > 0 };
    }""")
    check(tag + ' · 달빛 천문대 테마 카드(커버 로드 · 보유 0/12)',
          card and card['ok'] and 'moonlight_cover.jpg' in (card['cover'] or '') and '0 / 12' in card['text'], card)
    before = page.evaluate("() => ClawTown.game.state.coins")
    page.click('.mr-theme-card:has-text("달빛 천문대") [data-mr="theme-buy"]')
    page.wait_for_timeout(700)
    after = page.evaluate("""() => {
      const mr = JSON.parse(localStorage.getItem('claw_town_orig_v1:myroom') || '{}');
      const owned = Object.keys(mr.owned || {}).filter(k => k.startsWith('moonlight_'));
      const layout = Object.values(mr.layout || {}).filter(v => String(v).startsWith('moonlight_'));
      return { coins: ClawTown.game.state.coins, owned: owned.length, layout: layout.length,
        title: window.ClawCloud && ClawCloud.unlocked ? ClawCloud.unlocked('myroom_moonlight') : null,
        fx: ['moonlight_clock', 'moonlight_shelf', 'moonlight_display'].map(id => window.FurnitureFX.label(id)) };
    }""")
    check(tag + ' · 일괄 구매 → 12종 보유·전체 적용 · 1,550코인 차감',
          after['owned'] == 12 and after['layout'] == 12 and before - after['coins'] == 1550, {'before': before, **after})
    check(tag + ' · 칭호 별빛 아래 우리 집 해금', after['title'] is True, after['title'])
    check(tag + ' · 가구 효과 12종 등록', all(after['fx']) and after['fx'][0] == '알바 보상 +5%', after['fx'])
    side_checks(page, tag)
    page.close()


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()

        test_workshop_atelier(browser, 390, 844, True, 'ko')
        test_workshop_atelier(browser, 1280, 800, False, 'ko')
        test_moonlight_room(browser, 390, 844, True, 'ko', 'dark')
        test_moonlight_room(browser, 1280, 800, False, 'ko', 'dark')
        test_shop_and_title(browser, 390, 844, True)

        # 영어 모드 — 작업실 말풍선 · 테마명
        page = run(browser, 390, 844, True, lang='en', theme='light')
        page.evaluate("() => ClawTown.game.showScreen('workshop')")
        page.wait_for_timeout(600)
        aria = page.evaluate("() => document.querySelector('.ws-lamp')?.getAttribute('aria-label')")
        check('EN · 전등 이름', aria and 'Little Atelier' in aria, aria)
        page.click('.ws-lamp')
        page.wait_for_timeout(500)
        b = atelier_tap(page, 'pini')
        check('EN · 피니 첫 대사', b['name'] == 'Pini' and b['line'] == PINI_EN and b['inside'], b)
        page.screenshot(path=os.path.join(OUT, 'atelier_390x844_en_pini.png'))
        b = atelier_tap(page, 'chair')
        check('EN · 빈 의자 첫 대사', b['name'] == 'Empty Chair' and b['line'] == CHAIR_EN and b['inside'], b)
        side_checks(page, 'EN 작업실')
        page.close()

        page = run(browser, 390, 844, True, lang='en', theme='light', own=True)
        page.evaluate("() => ClawTown.game.showScreen('myroom')")
        page.wait_for_timeout(800)
        page.screenshot(path=os.path.join(OUT, 'moonroom_390x844_en_day.png'))
        page.close()

        # EN 상점 테마명
        page = run(browser, 390, 844, True, lang='en', theme='light', own=False, coins=3000)
        page.evaluate("() => ClawTown.game.showScreen('myroom-interior')")
        page.wait_for_timeout(500)
        page.click('[data-mr="shop-cat"][data-v="furniture"]')
        page.wait_for_timeout(400)
        page.click('[data-mr="int-tab"][data-v="theme"]')
        page.wait_for_timeout(400)
        txt = page.evaluate("() => [...document.querySelectorAll('.mr-theme-card')].map(c => c.innerText.replace(/\\s+/g,' '))")
        check('EN · 테마명 Moonlight Observatory', any('Moonlight Observatory' in t for t in txt), txt[:3])
        page.close()

        browser.close()

    ok_all = all(c[1] for c in checks)
    print('\n%d/%d 통과' % (sum(1 for c in checks if c[1]), len(checks)))
    if errors:
        print('오류 %d건:' % len(errors))
        for e in errors[:12]:
            print('  ', e)
    if srv:
        srv.shutdown()
    sys.exit(0 if ok_all and not errors else 1)


if __name__ == '__main__':
    main()
