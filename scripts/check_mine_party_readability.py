"""새싹 광산 · 새 탐험 준비(편성) 모달 가독성 검수 — 390×844(모바일) · 1280×800(PC)

usage: python3 scripts/check_mine_party_readability.py [--live]
  --live : https://haetsalgalpi.github.io/claw-town/ 를 연다 (기본은 로컬 서버)

보는 것 (2026-12-18 개선)
  1) 인형 카드: 이름 / 재능·별 / 지금 내 수치 / 재능 설명이 각각 한 줄로 읽히고,
     다음 각성 미리보기(→)가 카드에서 빠졌다(공방 '인형 각성' 탭에만 남는다).
  2) 카드 글씨 대비가 WCAG AA(4.5:1) 이상 — 연한 노랑·연보라 글씨가 사라졌다.
  3) '내 탐험대 재능' 중복 박스가 없어 인형 목록 스크롤 영역이 넓어졌다(한 화면 2.5줄 이상).
  4) 우상단 × 닫기·슬롯 × 가 모달 둥근 모서리에 잘리지 않는다(기하 여유 + hit test).
  5) 콘솔·페이지 오류 없음.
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
OUT = os.path.join(ROOT, 'screenshots/mine_party_readability')
os.makedirs(OUT, exist_ok=True)
PREFIX = 'live' if LIVE else 'local'

DOLLS = ['baby_seal', 'bath_capybara', 'alpaca_baby', 'acorn_squirrel', 'abyssinian', 'mainecoon',
         'ragdoll', 'siamese', 'tuxedo', 'cheesetabby', 'redpanda', 'quokka', 'fluffy_fox', 'melon_frog']

checks = []


def check(name, ok, detail=None):
    checks.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name +
          ('' if ok else ' :: ' + json.dumps(detail, ensure_ascii=False)[:500]))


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

SEED = """
(function(){
  const dolls = __DOLLS__;
  const got = {}; dolls.forEach((d, i) => { got[d] = 1 + (i % 4); });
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
    awakening: { fluffy_fox: 1, melon_frog: 2, abyssinian: 3, baby_seal: 1 },
    mine: { ore: 400, rainbow: 24, next: 5,
      items: [
        { uid: 1, t: 6, lv: 2, owner: 'fluffy_fox' },
        { uid: 2, t: 8, lv: 1, owner: 'abyssinian' },
        { uid: 3, t: 0, lv: 2, owner: 'melon_frog' },
        { uid: 4, t: 7, lv: 2, owner: 'baby_seal' }
      ],
      sets: [null, null, null], best: 200, relic: 6, first25: true, lastRun: '' },
    workshop: { revision: 7, stock: { cotton: 1800, thread: 1500, cloth: 1200, button: 40, wood: 10,
      fabric: 8, paint: 6, parts: 5, gem: 24, piece: 12 },
      plans: {}, locked: {}, crafted: {}, gift: -1 }
  };
  localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(profile));
  const myroom = { v: 1, layout: {}, owned: {}, partner: null, granted: true, welcome: true,
    effectSlots: [null, null, null], unlockedEffectSlots: 3,
    plush: { main_display: ['baby_seal', 'bath_capybara', 'alpaca_baby'], special_display: [] } };
  localStorage.setItem('claw_town_orig_v1:myroom', JSON.stringify(myroom));
  localStorage.removeItem('claw_town_orig_v1:account');
})();
""".replace('__DOLLS__', json.dumps(DOLLS))

CLEAR = """() => {
  document.querySelectorAll('.rt-skip').forEach(b => { try { b.click(); } catch(e){} });
  const t = document.getElementById('residentTour');
  if(t){ t.hidden = true; t.style.display = 'none'; }
  document.querySelectorAll('#modal.on, .modal.on').forEach(m => {
    m.classList.remove('on'); m.setAttribute('aria-hidden', 'true');
  });
  try { ClawTown.game.state.paco = null; } catch(e){}
  try { document.activeElement && document.activeElement.blur(); } catch(e){}
}"""

SETUP = """() => {
  const S = MineScreen.state, U = MineScreen.ui;
  U.party = ['fluffy_fox', 'melon_frog', 'abyssinian'];
  U.filter = 'all';
  S.seed = 987654; S.over = true; S.deep = 161; S.loot = 57; S.rare = 6; S.relic = 0;
  S.active = U.party.slice(); S.team = [2, 6, 9];
  document.getElementById('mnPartyBtn').click();
  return true;
}"""

MEASURE = r"""() => {
  const r = el => { const b = el.getBoundingClientRect();
    return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1),
             right: +b.right.toFixed(1), bottom: +b.bottom.toFixed(1) }; };
  const dlg = document.getElementById('mnPanel');
  const pick = document.getElementById('mnPick');
  const cards = [...document.querySelectorAll('#mnPick .mn-card')];
  const cs = el => getComputedStyle(el);
  const rgb = s => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const lum = c => { const v = c.map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); });
    return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const contrast = (a, b) => { const l1 = lum(a), l2 = lum(b);
    return +(((Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05))).toFixed(2); };
  const bgOf = el => {   /* 가장 가까운 불투명 배경 */
    let n = el;
    while(n && n !== document.documentElement){
      const c = cs(n).backgroundColor, a = (c.match(/[\d.]+/g) || [])[3];
      if(c && c !== 'rgba(0, 0, 0, 0)' && (a === undefined || Number(a) > .5)) return rgb(c);
      n = n.parentElement;
    }
    return [255, 255, 255];
  };
  const look = (el, fallback) => {
    const t = el || fallback;
    if(!t) return null;
    const st = cs(t), lh = parseFloat(st.lineHeight) || parseFloat(st.fontSize);
    const h = t.getBoundingClientRect().height;
    return { txt: (t.textContent || '').slice(0, 46), color: st.color, size: st.fontSize,
             lines: Math.round(h / lh), h: +h.toFixed(1),
             contrast: contrast(rgb(st.color), bgOf(t)),
             clippedX: t.scrollWidth > t.clientWidth + 1 };
  };
  /* 둥근 버튼 안쪽 점 5개가 그 버튼에 닿는지 */
  const hit = el => {
    const b = el.getBoundingClientRect();
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2, rad = Math.min(b.width, b.height) / 2;
    return [[cx, cy], [cx - rad * .7, cy], [cx + rad * .7, cy], [cx, cy - rad * .7], [cx, cy + rad * .7]]
      .map(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && (el.contains(e) || e === el); });
  };
  /* 모달 둥근 모서리 안쪽 여유 — 음수면 잘림 */
  const radius = parseFloat(cs(dlg).borderTopLeftRadius) || 0;
  const clearance = el => {
    const b = el.getBoundingClientRect(), d = dlg.getBoundingClientRect();
    const corners = [[b.x, b.y], [b.right, b.y], [b.x, b.bottom], [b.right, b.bottom]];
    return Math.min.apply(null, corners.map(([x, y]) => {
      const ccx = x < d.x + d.width / 2 ? d.x + radius : d.right - radius;
      const ccy = y < d.y + d.height / 2 ? d.y + radius : d.bottom - radius;
      if(x > d.x + radius && x < d.right - radius) return 999;
      if(y > d.y + radius && y < d.bottom - radius) return 999;
      return +(radius - Math.hypot(x - ccx, y - ccy)).toFixed(1);
    }));
  };
  const first = cards[0];
  const x = document.getElementById('mnPanelClose');
  const xb = x.getBoundingClientRect(), db = dlg.getBoundingClientRect();
  /* 카드마다 지금 단계 수치만 있는지 — statText(k, 현재 각성) 와 글자 그대로 비교 */
  const statMismatch = cards.map(c => {
    const id = c.getAttribute('data-pick');
    const k = MineData.talentOf(id);
    const lv = window.DollAwaken ? DollAwaken.levelOf(id) : 0;
    const def = window.ClawTown && ClawTown.game && ClawTown.game.dollById ? ClawTown.game.dollById(id) : null;
    const want = MineData.statText(k, lv, (def && def.stars) || 1);
    const got = (c.querySelector('.mn-card-stat') || {}).textContent || '';
    return got === want ? null : { id: id, want: want, got: got };
  }).filter(Boolean);
  return {
    vp: { w: innerWidth, h: innerHeight },
    dlg: r(dlg), pick: r(pick), cards: cards.length,
    cardH: first ? +first.getBoundingClientRect().height.toFixed(1) : null,
    rowsVisible: first ? +(pick.clientHeight / (first.getBoundingClientRect().height + 6)).toFixed(2) : null,
    cardText: first ? first.innerText.replace(/\n/g, ' | ') : null,
    looks: { name: look(first && first.querySelector('.mn-card-txt > b')),
             talent: look(first && first.querySelector('.mn-card-txt > small')),
             desc: look(first && first.querySelector('.mn-card-desc')),
             stat: look(first && first.querySelector('.mn-card-stat')),
             star: look(first && first.querySelector('.mn-card-star')) },
    statHasArrow: [...document.querySelectorAll('#mnPick .mn-card-stat')].some(s => s.textContent.indexOf('→') >= 0),
    statMismatch: statMismatch,
    statClipped: [...document.querySelectorAll('#mnPick .mn-card-stat')].filter(s => s.scrollWidth > s.clientWidth + 1).length,
    descTwoLines: [...document.querySelectorAll('#mnPick .mn-card-desc')].filter(d => {
      const lh = parseFloat(cs(d).lineHeight);
      return d.getBoundingClientRect().height > lh * 1.4;
    }).length,
    overflowCards: cards.filter(c => c.scrollHeight > c.clientHeight + 1).length,
    teamBox: !!document.querySelector('#mnPanel .mn-chip-note.team'),
    chipNoteHidden: document.getElementById('mnChipNote').hidden,
    close: { rect: r(x), hit: hit(x), clearance: clearance(x),
             topGap: +(xb.y - db.y).toFixed(1), rightGap: +(db.right - xb.right).toFixed(1) },
    slotX: [...document.querySelectorAll('.mn-slot-x')].map(el => ({ hit: hit(el), clearance: clearance(el) })),
    stars: [...document.querySelectorAll('#mnPick .mn-card-star')].length,
    head: r(document.querySelector('.mn-dlg-head')), slots: r(document.getElementById('mnSlots'))
  };
}"""

console, page_errors, failed = [], [], []

with sync_playwright() as pw:
    b = pw.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])
    for tag, vp, mob in [('mobile', {'width': 390, 'height': 844}, True),
                         ('pc', {'width': 1280, 'height': 800}, False)]:
        print('\n---- %s %dx%d (%s)' % (tag, vp['width'], vp['height'], BASE))
        ctx = b.new_context(viewport=vp, device_scale_factor=2, is_mobile=mob, has_touch=mob)
        page = ctx.new_page()
        page.on('console', lambda m: console.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: page_errors.append(str(e)))
        page.on('response', lambda r: failed.append('%s %s' % (r.status, r.url)) if r.status >= 400 else None)
        page.goto(BASE, wait_until='load')
        page.evaluate(SEED)
        page.reload(wait_until='load')
        page.wait_for_timeout(900)
        page.evaluate(CLEAR)
        page.evaluate("() => ClawTown.game.showScreen('mine')")
        page.wait_for_timeout(700)
        page.evaluate(CLEAR)
        page.evaluate(SETUP)
        page.wait_for_timeout(500)
        page.evaluate(CLEAR)   # 자동 포커스 링이 화면에 남지 않게
        page.wait_for_timeout(150)
        m = page.evaluate(MEASURE)
        print('MEASURE', json.dumps(m, ensure_ascii=False)[:1600])
        page.screenshot(path=os.path.join(OUT, '%s_%s.png' % (PREFIX, tag)))
        page.query_selector('#mnPanel').screenshot(path=os.path.join(OUT, '%s_%s_dlg.png' % (PREFIX, tag)))

        # ---- 1) 카드 글씨 ----
        check('[%s] card_stat_is_current_only' % tag, not m['statHasArrow'], {'first': m['cardText']})
        check('[%s] card_stat_matches_level' % tag, not m['statMismatch'], m['statMismatch'][:2])
        check('[%s] card_stat_one_line' % tag, m['statClipped'] == 0, m['statClipped'])
        check('[%s] card_desc_one_line' % tag, m['descTwoLines'] == 0, m['descTwoLines'])
        looks = m['looks']
        worst = min(v['contrast'] for v in looks.values() if v)
        check('[%s] card_text_contrast_aa' % tag, worst >= 4.5,
              {k: (v and v['contrast']) for k, v in looks.items()})
        check('[%s] card_rows_four' % tag,
              looks['name']['lines'] == 1 and looks['talent']['lines'] == 1
              and looks['stat']['lines'] == 1 and looks['desc']['lines'] == 1,
              {k: (v and v['lines']) for k, v in looks.items()})
        check('[%s] card_no_overflow' % tag, m['overflowCards'] == 0, m['overflowCards'])
        check('[%s] card_stars_shown' % tag, m['stars'] > 0, m['stars'])

        # ---- 2) 목록이 넓어졌는지 ----
        check('[%s] team_box_removed' % tag, (not m['teamBox']) and m['chipNoteHidden'], m['teamBox'])
        check('[%s] list_is_roomy' % tag, m['rowsVisible'] >= 2.5,
              {'rows': m['rowsVisible'], 'pickH': m['pick']['h'], 'cardH': m['cardH']})
        check('[%s] card_height_compact' % tag, m['cardH'] <= 100, m['cardH'])

        # ---- 3) × 잘림 ----
        c = m['close']
        check('[%s] close_inside_corner' % tag, c['clearance'] >= 4 and all(c['hit']),
              {'clearance': c['clearance'], 'hit': c['hit'], 'topGap': c['topGap'], 'rightGap': c['rightGap']})
        check('[%s] close_safe_inset' % tag, c['topGap'] >= 10 and c['rightGap'] >= 12, c)
        check('[%s] slot_x_not_clipped' % tag, all(all(s['hit']) for s in m['slotX']) and len(m['slotX']) == 3,
              m['slotX'])

        # ---- 4) 재능 필터를 고르면 그 재능 설명 배너 ----
        page.click('#mnChips [data-chip="2"]')
        page.wait_for_timeout(350)
        page.evaluate(CLEAR)
        banner = page.evaluate("""() => { const n = document.getElementById('mnChipNote');
          return { hidden: n.hidden, txt: n.innerText.replace(/\\n/g, ' | ') }; }""")
        check('[%s] filter_banner_shown' % tag, (not banner['hidden']) and '행운의 손' in banner['txt'], banner)
        page.screenshot(path=os.path.join(OUT, '%s_%s_filter.png' % (PREFIX, tag)))
        page.click('#mnChips [data-chip="all"]')
        page.wait_for_timeout(300)
        after = page.evaluate("""() => ({ hidden: document.getElementById('mnChipNote').hidden,
          pickH: +document.getElementById('mnPick').getBoundingClientRect().height.toFixed(1) })""")
        check('[%s] banner_gone_back_on_all' % tag, after['hidden'], after)

        # ---- 5) 영어 모드에서도 카드가 번역된다 ----
        if tag == 'mobile':
            page.evaluate("() => I18n.setLang('en')")
            page.wait_for_timeout(600)
            en = page.evaluate("""() => {
              const t = document.getElementById('mnPanel').innerText;
              const hangul = Array.prototype.filter.call(t, ch => ch >= String.fromCharCode(0xAC00) && ch <= String.fromCharCode(0xD7A3)).join('');
              return { hangul: hangul, txt: t.split(String.fromCharCode(10)).map(x => x.trim()).filter(Boolean).join(' | ') };
            }""")
            check('[mobile] en_card_translated', not en['hangul'],
                  {'hangul': en['hangul'][:20], 'txt': en['txt'][:700]})
            page.screenshot(path=os.path.join(OUT, '%s_en.png' % PREFIX))
            page.evaluate("() => I18n.setLang('ko')")
            page.wait_for_timeout(300)
        ctx.close()
    b.close()

if srv:
    srv.shutdown()

bad_req = [u for u in failed if '/index.html' not in u and 'supabase.co' not in u]
check('no_console_errors', not console, console[:4])
check('no_page_errors', not page_errors, page_errors[:4])
check('no_failed_requests', not bad_req, bad_req[:4])

fails = [c for c in checks if not c[1]]
print('\n==== SUMMARY %d/%d ====' % (len(checks) - len(fails), len(checks)))
for name, ok, detail in fails:
    print('FAIL', name, json.dumps(detail, ensure_ascii=False)[:300] if detail is not None else '')
print('shots:', OUT)
sys.exit(1 if fails else 0)
