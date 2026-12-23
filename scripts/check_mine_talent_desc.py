"""새싹 광산 · 재능 설명 표시 + 패시브 첫 발동 컷인 + 대화상자 닫기 + 웹 진동 — 검수
   390x844 모바일, KO/EN, 콘솔·페이지 에러 0 확인

usage: python3 scripts/check_mine_talent_desc.py [--live]
       (--live 면 https://haetsalgalpi.github.io/claw-town/ 를 연다)
"""
import json
import os
import sys
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, HTTPServer

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = '--live' in sys.argv
OUT = os.path.join(ROOT, 'screenshots/mine_talent', 'live' if LIVE else 'local')
os.makedirs(OUT, exist_ok=True)


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = None
if LIVE:
    BASE = 'https://haetsalgalpi.github.io/claw-town/'
else:
    # 스레드를 하나만 쓰는 서버 — 이 컨테이너는 프로세스당 스레드 여유가 적다
    srv = HTTPServer(('127.0.0.1', 0), partial(Q, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

# 재능 2(fluffy_fox) · 6(melon_frog) · 9(abyssinian) · 11(cloud_sheep) · 0(baby_seal) · 1(mainecoon)
DOLLS = ['fluffy_fox', 'melon_frog', 'abyssinian', 'cloud_sheep', 'baby_seal', 'mainecoon',
         'ragdoll', 'siamese', 'tuxedo', 'cheesetabby', 'redpanda', 'quokka']

SEED = """
(function(){
  const dolls = __DOLLS__;
  const got = {}; dolls.forEach(d => got[d] = 1);
  const profile = {
    coins: 4200, tickets: 3, pity: 0, tries: 0, streak: 0, got, found: Object.assign({}, got),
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
    featureGuides: { mine: true },
    awakening: { fluffy_fox: 1 },   /* 행운의 손 1각(25%) — 패시브 컷인 검수 때 시드를 골라 확정 발동시킨다 */
    mine: { ore: 320, rainbow: 18, next: 5,
      items: [
        { uid: 1, t: 6, lv: 2, owner: 'fluffy_fox' },      /* 사파이어 목걸이(탐험) +2 · 시작 에너지 +4 */
        { uid: 2, t: 8, lv: 1, owner: 'abyssinian' },      /* 다이아몬드 반지(탐험) +1 · 원석 추가 +3% */
        { uid: 3, t: 0, lv: 2, owner: 'melon_frog' },      /* 루비 반지(생활) +2 · 알바 수익 +0.9% */
        { uid: 4, t: 7, lv: 2, owner: 'cloud_sheep' }      /* 자수정 팔찌(탐험) +2 · 본인 충전 −2칸 */
      ],
      sets: [null, null, null],
      best: 0, relic: 0, first25: false, lastRun: '' },
    workshop: { revision: 7, stock: { cotton: 1800, thread: 1500, cloth: 1200, button: 40, wood: 10,
      fabric: 8, paint: 6, parts: 5, gem: 24, piece: 12 },
      plans: {}, locked: {}, crafted: {}, gift: -1 }
  };
  localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(profile));
  const myroom = {
    v: 1, layout: {}, owned: {}, partner: null, granted: true, welcome: true,
    effectSlots: [null, null, null], unlockedEffectSlots: 3,
    plush: { main_display: ['fluffy_fox', 'melon_frog', 'abyssinian', 'cloud_sheep', 'baby_seal', 'mainecoon'],
             special_display: ['ragdoll'] }
  };
  localStorage.setItem('claw_town_orig_v1:myroom', JSON.stringify(myroom));
  localStorage.removeItem('claw_town_orig_v1:account');
})();
""".replace('__DOLLS__', json.dumps(DOLLS))

STATE = """() => {
  const S = MineScreen.state, U = MineScreen.ui;
  const q = s => document.querySelector(s);
  const panel = q('#mnPanel');
  const clean = s => (s || '').replace(/\\s*\\n\\s*/g, ' | ').trim();
  return {
    screen: q('.screen.active') ? q('.screen.active').id : null,
    panelOpen: !!panel && panel.open,
    summaryOpen: !!q('#mnSummary') && q('#mnSummary').open,
    guideOpen: !!q('#mnGuide') && q('#mnGuide').open,
    team: S.team.slice(), active: S.active.slice(), deep: S.deep, energy: S.energy, cap: S.cap,
    x: S.x, y: S.y, pCut: Object.assign({}, S.pCut),
    slots: [...document.querySelectorAll('#mnSlots .mn-slot')].map(s => clean(s.innerText)),
    chipNote: q('#mnChipNote') ? { hidden: q('#mnChipNote').hidden, cls: q('#mnChipNote').className,
      txt: clean(q('#mnChipNote').innerText) } : null,
    card: (() => {
      const c = q('#mnPick .mn-card'); if (!c) return null;
      const d = c.querySelector('.mn-card-desc');
      return { txt: clean(c.innerText), h: +c.getBoundingClientRect().height.toFixed(1),
        desc: d ? d.textContent : null, descH: d ? +d.getBoundingClientRect().height.toFixed(1) : null };
    })(),
    info: q('#mnInfo') ? q('#mnInfo').textContent : null,
    accExpect: (() => { const A = window.MineData.ACC; return {
      sapphire: String(A[6].scales[2]), ruby: String(A[0].scales[2]),
      diamond: String(A[8].scales[1]), amethyst: String(A[7].scales[2]) }; })(),
    acc: (() => {
      const pick = q('#mnPick [data-pick="fluffy_fox"]');
      const pickLife = q('#mnPick [data-pick="melon_frog"]');
      const slotAcc = q('#mnSlots .mn-slot-acc');
      const badge = q('#mnTeam .mn-member[data-k="2"] .mn-acc-badge');      /* 행운의 손 = 솜털 아기여우 · 사파이어 */
      const badgeLife = q('#mnTeam .mn-member[data-k="6"] .mn-acc-badge');  /* 불굴의 용사 = 메론소다 개구리 · 루비 */
      const guideAcc = q('#mnBook .mn-guide-list .mn-acc');
      const one = el => el ? { txt: clean(el.innerText), cls: el.className } : null;
      return { card: one(pick ? pick.querySelector('.mn-acc') : null),
        cardLife: one(pickLife ? pickLife.querySelector('.mn-acc') : null),
        slot: one(slotAcc), badge: one(badge), badgeLife: one(badgeLife), guide: one(guideAcc) };
    })(),
    note: q('#mnNote') ? q('#mnNote').textContent : null,
    toast: (() => { const t = q('#toast'); return t && t.classList.contains('on') ? t.textContent : ''; })(),
    cutin: (() => {
      const el = q('.mn-cutin'); if (!el) return null;
      return { cls: el.className, tag: el.querySelector('.mn-cutin-tag').textContent,
        name: el.querySelector('.mn-cutin-name b').textContent,
        desc: el.querySelector('.mn-cutin-txt em').textContent };
    })(),
    guide: (() => {
      const g = q('#mnBook'); if (!g) return null;
      return { h3: [...g.querySelectorAll('h3')].map(h => h.textContent),
        team: g.querySelectorAll('.mn-guide-list .mn-guide-talent').length,
        all: g.querySelectorAll('.mn-guide-all .mn-guide-talent').length,
        firstAll: g.querySelector('.mn-guide-all .mn-guide-talent') ?
          clean(g.querySelector('.mn-guide-all .mn-guide-talent').innerText) : null,
        mineMarked: g.querySelectorAll('.mn-guide-all .mn-guide-talent.mine').length,
        txt: clean(g.innerText) };
    })(),
    layout: (() => {
      const cards = [...document.querySelectorAll('#mnPick .mn-card')];
      const bad = cards.filter(c => {
        const r = c.getBoundingClientRect();
        if (c.scrollHeight > c.clientHeight + 1) return true;
        return [...c.querySelectorAll('.mn-acc, .mn-card-desc, .mn-card-txt, .mn-card-txt > small, .mn-card-txt > b')].some(el => {
          const b = el.getBoundingClientRect();
          return b.right > r.right + 1 || b.bottom > r.bottom + 1;
        });
      }).length;
      const slots = [...document.querySelectorAll('#mnSlots .mn-slot')].map(sl => {
        const r = sl.getBoundingClientRect();
        return { w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
      });
      const accs = [...document.querySelectorAll('#mnPick .mn-card .mn-acc')].map(a => {
        const r = a.getBoundingClientRect();
        return { w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
      });
      const boxes = cards.slice(0, 4).map(c => {
        const r = c.getBoundingClientRect();
        const t = c.querySelector('.mn-card-txt').getBoundingClientRect();
        return { id: c.getAttribute('data-pick'), h: +r.height.toFixed(1), scroll: c.scrollHeight,
                 txt: +t.height.toFixed(1), bottom: +r.bottom.toFixed(1), txtBottom: +t.bottom.toFixed(1) };
      });
      return { cards: cards.length, overflowCards: bad, slots: slots, accs: accs.slice(0, 4), boxes: boxes };
    })(),
    guideTop: (() => {
      const d = document.getElementById('mnGuide');
      return d ? { top: d.scrollTop, first: d.querySelector('.mn-guide h3') ? d.querySelector('.mn-guide h3').textContent : null } : null;
    })(),
    closeBtn: (() => {
      const b = q('#mnPanelClose'); if (!b) return null;
      const r = b.getBoundingClientRect(), p = panel.getBoundingClientRect();
      return { w: +r.width.toFixed(1), h: +r.height.toFixed(1),
        rightGap: +(p.right - r.right).toFixed(1), topGap: +(r.top - p.top).toFixed(1),
        label: b.getAttribute('aria-label') };
    })(),
    sumClose: (() => { const b = q('#mnSumClose'); return b ? b.getAttribute('aria-label') : null; })(),
    vib: (window.__vib || []).slice()
  };
}"""

SET_TILE = """([dx, dy, t]) => {
  const S = MineScreen.state;
  const i = S.x + dx, j = S.y + dy;
  if (i < 0 || i > 6) return null;
  const r = S.grid.get(j);
  if (!r) return null;
  const n = r.slice(); n[i] = t; S.grid.set(j, n);
  MineScreen.draw('');
  return { i: i, j: j };
}"""

report = {'base': BASE, 'live': LIVE, 'cases': {}, 'errors': [], 'shots': [], 'problems': []}
problems = report['problems']


def check(name, ok, detail=None):
    report['cases'][name] = {'ok': bool(ok), 'detail': detail}
    print(('PASS ' if ok else 'FAIL ') + name + ('' if detail is None else ' :: ' + json.dumps(detail, ensure_ascii=False)[:400]))
    if not ok:
        problems.append(name)


def open_page(pw):
    """컨테이너에서 렌더러가 죽는 경우가 있어 --single-process 로 한 번 더 시도한다."""
    vp = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
              is_mobile=True, has_touch=True)
    last = None
    for args in (['--no-sandbox', '--disable-dev-shm-usage', '--single-process'], []):
        b = None
        try:
            b = pw.chromium.launch(args=args)
            ctx = b.new_context(**vp)
            page = ctx.new_page()
            page.goto('about:blank')
            print('browser args:', args or 'default')
            return b, ctx, page
        except Exception as e:                      # noqa: BLE001
            last = e
            print('launch failed, retry:', str(e).splitlines()[0][:120])
            try:
                if b:
                    b.close()
            except Exception:
                pass
    raise SystemExit('browser unavailable: %s' % last)


with sync_playwright() as pw:
    b, ctx, page = open_page(pw)
    page.set_extra_http_headers({'Cache-Control': 'no-cache', 'Pragma': 'no-cache'})
    console = []
    pageerror = []
    failed = []
    page.on('console', lambda m: console.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: pageerror.append(str(e)))
    page.on('response', lambda r: failed.append('%s %s' % (r.status, r.url)) if r.status >= 400 else None)
    page.on('dialog', lambda d: d.accept())

    def shot(tag):
        path = os.path.join(OUT, tag + '.png')
        page.screenshot(path=path)
        report['shots'].append(path)
        return path

    def st():
        return page.evaluate(STATE)

    def wait(ms):
        page.wait_for_timeout(ms)

    page.goto(BASE, wait_until='networkidle')
    page.evaluate(SEED)
    page.reload(wait_until='networkidle')
    wait(1000)
    for _ in range(20):
        if page.evaluate("() => !!(window.ClawTown && window.ClawTown.game && window.MineScreen)"):
            break
        wait(500)
    else:
        page.reload(wait_until='networkidle')
        wait(1500)
    page.evaluate("""() => {
      try { ClawTown.game.closeDailyBanner && ClawTown.game.closeDailyBanner(); } catch(e){}
      document.querySelectorAll('.modal.on').forEach(m => { m.classList.remove('on'); m.setAttribute('aria-hidden','true'); });
      /* 진동 계측 — 클릭·발동 순간에 어떤 값이 울렸는지 본다 */
      window.__vib = [];
      try {
        Object.defineProperty(navigator, 'vibrate', { configurable: true, writable: true,
          value: p => { window.__vib.push(p); return true; } });
      } catch(e) { window.__vibErr = String(e); }
    }""")
    wait(300)

    # ================= 1) 광산 진입 — 편성 창 =================
    page.evaluate("ClawTown.game.showScreen('mine')")
    wait(900)
    for _ in range(6):
        if page.evaluate("() => !!document.querySelector('.rt-skip') && !document.querySelector('#residentTour')?.hidden"):
            page.locator('.rt-skip').click()
            wait(300)
            continue
        break
    if not page.evaluate("() => document.getElementById('mnPanel').open"):
        page.click('#mnPartyBtn')
        wait(400)

    s0 = st()
    check('panel_opens_on_enter', s0['panelOpen'], {'info': s0['info']})
    check('close_button_present', bool(s0['closeBtn']) and s0['closeBtn']['topGap'] < 30 and s0['closeBtn']['rightGap'] < 30,
          s0['closeBtn'])
    check('slot_tags_shown', all('|' in t and t.count('|') >= 2 for t in s0['slots']) and len(s0['slots']) == 3,
          s0['slots'])
    check('card_shows_talent_desc',
          bool(s0['card'] and s0['card']['desc'] and len(s0['card']['desc']) > 4 and s0['card']['descH'] <= 30),
          s0['card'])
    # '전체'일 때는 재능 요약 박스를 띄우지 않는다 — 바로 위 3칸이 이미 재능을 적고 있어 중복이고,
    # 그 박스가 인형 목록을 좁히던 원인이었다(2026-12-18 가독성 개선). 필터를 고르면 그 재능 설명 배너가 뜬다.
    check('chip_note_only_for_filter',
          bool(s0['chipNote'] and s0['chipNote']['hidden'])
          and len(s0['slots']) == 3 and all(t.count('|') >= 2 for t in s0['slots']),
          {'chipNote': s0['chipNote'], 'slots': s0['slots']})
    check('party_box_not_duplicated',
          page.evaluate("() => !document.querySelector('#mnPanel .mn-chip-note.team')"), None)
    acc0 = s0['acc']
    exp = s0['accExpect']
    check('slot_shows_accessory',
          bool(acc0['slot'] and '사파이어' in acc0['slot']['txt'] and '+2' in acc0['slot']['txt']
               and '시작' in acc0['slot']['txt'] and exp['sapphire'] in acc0['slot']['txt']
               and 'mine' in acc0['slot']['cls'].split()),
          {'txt': acc0['slot'] and acc0['slot']['txt'], 'expect': exp['sapphire']})
    check('card_shows_accessory',
          bool(acc0['card'] and '사파이어' in acc0['card']['txt'] and '+2' in acc0['card']['txt']
               and '시작' in acc0['card']['txt'] and exp['sapphire'] in acc0['card']['txt']),
          {'txt': acc0['card'] and acc0['card']['txt'], 'expect': exp['sapphire']})
    check('card_life_accessory_style',
          bool(acc0['cardLife'] and '루비' in acc0['cardLife']['txt']
               and '알바' in acc0['cardLife']['txt'] and (exp['ruby'] + '%') in acc0['cardLife']['txt']
               and 'life' in acc0['cardLife']['cls'].split()),
          {'txt': acc0['cardLife'] and acc0['cardLife']['txt'], 'expect': exp['ruby']})
    lay = s0['layout']
    check('panel_layout_no_overflow', lay['overflowCards'] == 0 and lay['cards'] > 6, lay)
    check('slots_equal_width', len(lay['slots']) == 3 and
          max(x['w'] for x in lay['slots']) - min(x['w'] for x in lay['slots']) < 2, lay['slots'])
    shot('01-panel-ko-all')

    # 재능 칩 → 강조 배너
    page.click('#mnChips [data-chip="2"]')
    wait(320)
    s1 = st()
    check('chip_banner_talent', bool(s1['chipNote'] and 'on' in s1['chipNote']['cls'].split()
                                     and '행운의 손' in s1['chipNote']['txt']
                                     and '원석 채굴 시 일정 확률로 +1개' in s1['chipNote']['txt']), s1['chipNote'])
    check('chip_banner_filters_list', page.evaluate(
        "() => [...document.querySelectorAll('#mnPick .mn-card .mn-card-desc')].every(d => d.textContent === '원석 채굴 시 일정 확률로 +1개')"), None)
    shot('02-panel-ko-chip')

    # × — 진입 직후(새 탐험 준비)에는 마이룸으로 나간다
    page.click('#mnPanelClose')
    wait(600)
    s2 = st()
    check('close_at_start_goes_myroom', s2['screen'] == 'screen-myroom' and not s2['panelOpen'],
          {'screen': s2['screen'], 'panelOpen': s2['panelOpen']})

    # 다시 들어와 탐험 시작 (재능 2·6·9)
    page.evaluate("ClawTown.game.showScreen('mine')")
    wait(800)
    if not page.evaluate("() => document.getElementById('mnPanel').open"):
        page.click('#mnPartyBtn')
        wait(350)
    page.evaluate("() => { MineScreen.ui.party = ['fluffy_fox','melon_frog','abyssinian']; }")
    page.click('#mnChips [data-chip="all"]')
    wait(300)
    s3 = st()
    check('slots_tag_after_pick', all('|' in t for t in s3['slots']) and len(s3['slots']) == 3, s3['slots'])
    shot('03-panel-ko-picked')
    page.click('#mnStart')
    wait(700)
    s4 = st()
    check('run_started_passives', sorted(s4['team']) == [2, 6, 9], s4['team'])
    check('pCut_empty_at_start', s4['pCut'] == {}, s4['pCut'])
    acc1 = s4['acc']
    check('team_badge_mine', bool(acc1['badge'] and '시작' in acc1['badge']['txt']
                                  and acc1['badge']['txt'].rstrip().endswith(exp['sapphire'])
                                  and 'mine' in acc1['badge']['cls'].split()), acc1['badge'])
    check('team_badge_life', bool(acc1['badgeLife'] and '알바' in acc1['badgeLife']['txt']
                                  and 'life' in acc1['badgeLife']['cls'].split()), acc1['badgeLife'])
    shot('04-board-run-a')

    # ================= 2) 탐험 중 편성 × → 보드로 복귀 =================
    page.click('#mnPartyBtn')
    wait(350)
    s5 = st()
    check('panel_opens_mid_run', s5['panelOpen'], None)
    shot('05-panel-mid-run')
    page.click('#mnPanelClose')
    wait(350)
    s6 = st()
    check('close_mid_run_back_to_board',
          (not s6['panelOpen']) and s6['screen'] == 'screen-mine' and s6['note'] == '계속 탐험해요',
          {'panelOpen': s6['panelOpen'], 'screen': s6['screen'], 'note': s6['note']})
    shot('06-board-after-close')

    # ================= 3) 패시브 탭 → 재능 설명 토스트 =================
    # aria-disabled 는 안내용(탭하면 설명) — Playwright 의 기본 enabled 검사를 힘으로 통과시킨다
    page.click('#mnTeam .mn-member[data-k="9"]', force=True)
    wait(200)
    s7 = st()
    check('passive_tap_toast', ('보물 사냥꾼' in s7['toast'] and '숨은 상자 발견' in s7['toast']), s7['toast'])
    shot('07-toast-passive')

    # ================= 4) 패시브 첫 발동 컷인 — 재능별 1회 =================
    def dig_tile(dx, dy, t):
        pos = page.evaluate(SET_TILE, [dx, dy, t])
        if not pos:
            return None
        page.click('.mn-cell.near[data-i="%d"][data-j="%d"]' % (pos['i'], pos['j']))
        return pos

    def cutin_now():
        return page.evaluate("() => { const el = document.querySelector('.mn-cutin');"
                             " if(!el) return null; return { cls: el.className,"
                             " tag: el.querySelector('.mn-cutin-tag').textContent,"
                             " name: el.querySelector('.mn-cutin-name b').textContent }; }")

    # 2) 행운의 손 — 원석을 캐 +1개가 붙는 순간 (1각 25% 확률이라 시드를 골라 확정 발동)
    luck_seed = page.evaluate("""() => {
      const S = MineScreen.state;
      function rollWith(seed, i, j, salt){
        let n = seed ^ Math.imul(i + 11, 73856093) ^ Math.imul(j + 37, 19349663) ^ Math.imul(salt + 17, 83492791);
        n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
        n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
        return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
      }
      const lv = DollAwaken.levelOf('fluffy_fox');
      const extra = MineData.talentParams(2, lv).extra;
      const i = S.x, j = S.y + 1;
      for(let seed = 1; seed < 500000; seed++){
        if(rollWith(seed, i, j, 91) < extra){ S.seed = seed; return { seed, extra, i, j }; }
      }
      return null;
    }""")
    dig_tile(0, 1, 3)
    wait(160)
    c1 = cutin_now()
    check('passive_luck_first_cutin', bool(c1 and c1['name'] == '행운의 손' and 'passive' in c1['cls']
                                           and c1['tag'] == '패시브 발동'), c1)
    shot('08-cutin-passive-luck')
    page.wait_for_selector('.mn-cutin', state='detached', timeout=4000)
    wait(150)
    dig_tile(0, 1, 3)
    wait(650)
    c1b = cutin_now()
    check('passive_luck_second_no_cutin', c1b is None, c1b)
    # 1각 행운의 손은 확률 25% — 시드로 확정 발동시킨 첫 캐굴에서 +1개가 빠진다(2026-12-20 개편)
    check('passive_luck_extra_gem', luck_seed is not None and page.evaluate("() => MineScreen.state.loot") >= 2,
          {'seed': luck_seed, 'loot': page.evaluate("() => MineScreen.state.loot")})

    # 6) 불굴의 용사 — 에너지 25% 이하에서 할인 적용
    page.evaluate("() => { MineScreen.state.energy = Math.max(2, Math.floor(MineScreen.state.cap * 0.14)); MineScreen.draw(''); }")
    wait(200)
    dig_tile(0, 1, 1)
    wait(160)
    c2 = cutin_now()
    check('passive_brave_first_cutin', bool(c2 and c2['name'] == '불굴의 용사' and 'passive' in c2['cls']), c2)
    shot('09-cutin-passive-brave')
    page.wait_for_selector('.mn-cutin', state='detached', timeout=4000)
    wait(150)
    page.evaluate("() => { MineScreen.state.energy = Math.max(2, Math.floor(MineScreen.state.cap * 0.14)); MineScreen.draw(''); }")
    wait(150)
    dig_tile(0, 1, 1)
    wait(650)
    c2b = cutin_now()
    check('passive_brave_second_no_cutin', c2b is None, c2b)

    # 9) 보물 사냥꾼 — 상자를 캘 때
    dig_tile(0, 1, 7)
    wait(160)
    c3 = cutin_now()
    check('passive_chest_first_cutin', bool(c3 and c3['name'] == '보물 사냥꾼' and 'passive' in c3['cls']), c3)
    shot('10-cutin-passive-chest')
    page.wait_for_selector('.mn-cutin', state='detached', timeout=4000)
    wait(150)
    dig_tile(0, 1, 7)
    wait(650)
    c3b = cutin_now()
    check('passive_chest_second_no_cutin', c3b is None, c3b)

    s8 = st()
    check('pCut_marks_three', sorted(int(k) for k in s8['pCut']) == [2, 6, 9], s8['pCut'])
    saved = page.evaluate("() => { try { const k = Object.keys(localStorage).find(k => k.indexOf('claw.mine.run.v7') === 0);"
                          " return k ? JSON.parse(localStorage.getItem(k)).pCut : null; } catch(e){ return null; } }")
    check('pCut_in_checkpoint', bool(saved) and sorted(int(k) for k in saved) == [2, 6, 9], saved)

    # ================= 5) 인게임 [재능 · 블록 보기] 모달 =================
    check('foot_button_label', page.evaluate("() => document.getElementById('mnHelp').textContent") == '재능 · 블록 보기',
          page.evaluate("() => document.getElementById('mnHelp').textContent"))
    page.click('#mnHelp')
    wait(450)
    g1 = st()['guide']
    check('guide_has_sections',
          bool(g1 and g1['h3'][:2] == ['내 탐험대 재능', '전체 재능 12종'] and g1['team'] == 3 and g1['all'] == 12),
          {'h3': g1['h3'] if g1 else None, 'team': g1['team'] if g1 else None, 'all': g1['all'] if g1 else None})
    check('guide_marks_my_team', bool(g1 and g1['mineMarked'] == 3), g1['mineMarked'] if g1 else None)
    acc2 = st()['acc']
    check('guide_team_accessory', bool(acc2['guide'] and '사파이어 목걸이' in acc2['guide']['txt']
                                       and '시작 에너지' in acc2['guide']['txt']), acc2['guide'])
    check('guide_starts_at_top', bool(g1 and st()['guideTop'] and st()['guideTop']['top'] == 0
                                      and st()['guideTop']['first'] == '내 탐험대 재능'), st()['guideTop'])
    shot('11-guide-ko')
    page.evaluate("() => { const g = document.getElementById('mnBook'); g.parentNode.scrollTop = 260; }")
    wait(250)
    shot('12-guide-ko-scrolled')
    page.click('#mnGuideClose')
    wait(250)

    # ================= 6) 정산 팝업 × =================
    page.click('#mnPartyBtn')
    wait(300)
    page.click('#mnSettle')
    wait(800)
    s9 = st()
    check('summary_opens', s9['summaryOpen'], {'screen': s9['screen']})
    check('summary_close_button', s9['sumClose'] == '닫기', s9['sumClose'])
    shot('13-summary-ko')
    page.click('#mnSumClose')
    wait(400)
    s10 = st()
    check('summary_close_opens_panel', (not s10['summaryOpen']) and s10['panelOpen'],
          {'summaryOpen': s10['summaryOpen'], 'panelOpen': s10['panelOpen']})

    # ================= 7) 두 번째 판 — 11(별을 읽는 자) + 충전 중 재능 탭 =================
    page.evaluate("() => { MineScreen.ui.party = ['cloud_sheep','baby_seal','mainecoon']; }")
    page.click('#mnChips [data-chip="all"]')
    wait(250)
    page.click('#mnStart')
    wait(700)
    s11 = st()
    check('run_b_team', sorted(s11['team']) == [0, 1, 11], s11['team'])
    # 충전 중(액티브) 재능 탭 → 진행도 + 설명
    page.evaluate("() => { MineScreen.state.charge = MineScreen.state.charge.map(() => 0); MineScreen.draw(''); }")
    wait(200)
    page.click('#mnTeam .mn-member[data-k="0"]', force=True)
    wait(200)
    s12 = st()
    check('active_charge_tap_toast', ('파괴의 화신' in s12['toast'] and '0/18' in s12['toast']
                                      and '무료 채굴' in s12['toast']), s12['toast'])
    shot('14-toast-active-charge')

    dig_tile(0, 1, 9)
    wait(160)
    c4 = cutin_now()
    check('passive_stargazer_first_cutin', bool(c4 and c4['name'] == '별을 읽는 자' and 'passive' in c4['cls']), c4)
    shot('15-cutin-passive-stargazer')
    page.wait_for_selector('.mn-cutin', state='detached', timeout=4000)
    wait(150)
    dig_tile(0, 1, 9)
    wait(650)
    c4b = cutin_now()
    check('passive_stargazer_second_no_cutin', c4b is None, c4b)

    # 액티브는 지금처럼 매번 컷인
    page.evaluate("() => { MineScreen.state.charge = MineScreen.state.charge.map(() => 99); MineScreen.draw(''); }")
    wait(200)
    page.click('#mnTeam .mn-member[data-k="1"]')
    wait(150)
    a1 = cutin_now()
    check('active_cutin_always', bool(a1 and a1['name'] == '치유의 천사' and 'passive' not in a1['cls']), a1)
    page.wait_for_selector('.mn-cutin', state='detached', timeout=4000)

    # ================= 8) 웹 진동 (claw:haptic → navigator.vibrate) =================
    page.evaluate("() => { window.__vib = []; }")
    page.evaluate("() => document.dispatchEvent(new Event('claw:haptic'))")
    wait(120)
    vib = page.evaluate("() => window.__vib")
    check('web_haptic_vibrate', vib == [18], vib)
    check('clawHaptic_helper', page.evaluate("() => typeof window.ClawHaptic") == 'function',
          page.evaluate("() => typeof window.ClawHaptic"))

    # ================= 9) 영어 모드 =================
    page.evaluate("() => I18n.setLang('en')")
    wait(600)
    page.click('#mnPartyBtn')
    wait(400)
    page.evaluate("() => { MineScreen.ui.party = ['fluffy_fox','melon_frog','abyssinian']; }")
    page.click('#mnChips [data-chip="all"]')
    wait(350)
    en_panel = page.evaluate("""() => {
      const t = document.getElementById('mnPanel').innerText;
      return { txt: t.split(String.fromCharCode(10)).map(x => x.trim()).filter(Boolean).join(' | '),
        hangul: Array.prototype.filter.call(t, ch => ch >= String.fromCharCode(0xAC00) && ch <= String.fromCharCode(0xD7A3)).join('') };
    }""")
    check('en_panel_translated',
          ('Party setup' in en_panel['txt']) and ('Lucky Touch' in en_panel['txt'])
          and ('내 탐험대 재능' not in en_panel['txt']) and ('보석을 캐면 2개' not in en_panel['txt'])
          and ('원석 채굴 시 일정 확률로 +1개' not in en_panel['txt']),
          {'txt': en_panel['txt'][:600], 'hangul': en_panel['hangul'][:12]})
    check('en_slot_tag', '|' in en_panel['txt'], None)
    shot('16-panel-en')
    page.click('#mnChips [data-chip="2"]')
    wait(350)
    en_chip = page.evaluate("() => document.getElementById('mnChipNote').innerText")
    check('en_chip_banner', 'Lucky Touch' in en_chip and 'Chance of +1 ore when mining ore blocks' in en_chip, en_chip)
    shot('17-panel-en-chip')
    page.click('#mnChips [data-chip="all"]')
    wait(250)
    page.click('#mnStart')
    wait(700)
    page.click('#mnHelp')
    wait(500)
    EN_GUIDE_JS = """() => {
      const g = document.getElementById('mnBook');
      const t = g.innerText;
      const lines = t.split(String.fromCharCode(10)).map(x => x.trim()).filter(Boolean).join(' | ');
      const hangul = Array.prototype.filter.call(t, ch => ch >= String.fromCharCode(0xAC00) && ch <= String.fromCharCode(0xD7A3)).join('');
      return { h3: Array.prototype.map.call(g.querySelectorAll('h3'), h => h.textContent),
        n: g.querySelectorAll('.mn-guide-all .mn-guide-talent').length,
        hangul: hangul, txt: lines };
    }"""
    en_guide = page.evaluate(EN_GUIDE_JS)
    check('en_guide', en_guide['h3'] == ["My team's talents", 'All 12 talents', 'This expedition', 'Bonus Ore by Depth', 'Area Gimmicks', 'Score', 'Blocks']
          and en_guide['n'] == 12, {'h3': en_guide['h3'], 'n': en_guide['n']})
    check('en_guide_no_hangul', not en_guide['hangul'], {'hangul': en_guide['hangul'][:20], 'txt': en_guide['txt'][:900]})
    shot('18-guide-en')
    page.click('#mnGuideClose')
    wait(200)
    page.evaluate("() => I18n.setLang('ko')")
    wait(400)

    # 콘솔·에러
    check('no_console_errors', not console, console[:5])
    check('no_page_errors', not pageerror, pageerror[:5])
    check('no_failed_requests', not failed, failed[:5])

    ctx.close()
    b.close()

report['console_errors'] = console
report['page_errors'] = pageerror
report['failed_requests'] = failed
report['ok'] = not problems
with open(os.path.join(OUT, 'report.json'), 'w', encoding='utf-8') as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
print('\n==== RESULT ====')
print('problems:', problems)
print('shots:', len(report['shots']), OUT)
print('console:', console[:3], 'pageerror:', pageerror[:3], 'failed:', failed[:3])
sys.exit(0 if not problems else 1)
