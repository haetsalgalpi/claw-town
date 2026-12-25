"""새싹 광산 — 깊이별 추가 원석 확률 안 A 검수

usage: python3 scripts/check_mine_depth_extra.py [--live] [--quick]
  --live  : https://haetsalgalpi.github.io/claw-town/ 를 연다 (기본은 로컬 서버)
  --quick : 한 화면 크기(390×844)에서만 돈다

보는 것 (로컬/라이브 × KO/EN × 390×844 모바일 · 1280×800 PC)
  A) 데이터 — MineData.ORE_EXTRA = [0, 0.05, 0.10, 0.15, 0.22, 0.30]
     · ORE_CURVE(원석 출현·무지개 전환)는 그대로인지
     · 캐시버스터가 실제로 로드된 mine-data.js · mine.js · i18n-en.js URL 에 붙었는지 (등급별 재능 차등 뒤 mine-data·mine = MineTalentStars1)
  B) 구역(zone) 0~5별 실제 collect() 동작 — 원석 블록(t3)을 실제 보드 클릭으로 캔다
     · 반지 없음: 깊이 판정 실패 → 기본 1개 / 깊이 보너스만 성공 → 2개
     · 다이아몬드 반지 50%: 반지·깊이 둘 다 실패 1개 / 반지만 성공 2개 / 깊이만 성공 2개 / 둘 다 성공 3개
     · zone 0(새싹 광산)은 깊이 보너스 0% — 반지 없음은 항상 1개, 반지만 성공 시 2개
     · 무지개 전환 블록(t9)에서도 반지+깊이 동시 성공 3개 · 무지개 원석 +1 동반
  C) 구역별 200회 표본 분포 — 깊이 보너스 성공률이 ORE_EXTRA 값과 맞는지
  D) 안내판(`재능 · 블록 보기` → 깊이별 추가 원석) KO/EN 문구
  E) 콘솔/페이지 오류 0 · 깨진 이미지 0 · 가로 넘침 0 (문서 · #mnGuide)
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
OUT = os.path.join(ROOT, 'screenshots/mine_depth_extra', 'live' if LIVE else 'local')
os.makedirs(OUT, exist_ok=True)

EXPECT_EXTRA = [0, 0.05, 0.10, 0.15, 0.22, 0.30]
EXPECT_CURVE = {'oreByZone': [0.04, 0.06, 0.085, 0.105, 0.12, 0.13],
                'rainByZone': [0.02, 0.04, 0.07, 0.09, 0.11, 0.12]}
TRIALS = 200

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


def page_health(page, dialog_sel=None):
    return page.evaluate("""(sel) => {
      const waitImg = (i) => i.complete ? 0 : new Promise(r => {
        const t = setTimeout(r, 2500);
        const done = () => { clearTimeout(t); r(); };
        i.addEventListener('load', done, { once:true });
        i.addEventListener('error', done, { once:true });
      });
      return Promise.all([...document.images].map(waitImg)).then(() => {
        const imgs = [...document.images].filter(i => {
          const r = i.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        });
        const broken = imgs.filter(i => !i.complete || !i.naturalWidth)
          .map(i => (i.currentSrc || i.src || '').split('/').slice(-2).join('/'));
        const de = document.documentElement;
        const dlg = sel ? document.querySelector(sel) : null;
        return {
          broken, imgCount: imgs.length,
          docOverflow: Math.max(0, de.scrollWidth - window.innerWidth),
          bodyOverflow: Math.max(0, document.body.scrollWidth - window.innerWidth),
          dlgOverflow: dlg ? Math.max(0, dlg.scrollWidth - dlg.clientWidth) : 0,
          vw: window.innerWidth
        };
      });
    }""", dialog_sel)


# 보드를 실제 클릭하기 전에 S 를 시드 하나짜리 시험 상태로 맞춘다.
SETUP = """(o) => {
  const S = MineScreen.state;
  S.seed = o.seed; S.currentRun = 'depth-extra-probe';
  S.active = ['mainecoon','ragdoll','abyssinian']; S.team = [3, 0, 1];   /* 재능 2(행운의 손) 없음 */
  S.bonus = [0,0,0,0,0,0,0,0,0,0]; S.bonus[7] = {}; S.bonus[8] = o.ring || 0;
  S.practice = false; S.x = 3; S.y = o.j - 1; S.deep = o.j;
  S.energy = 300; S.cap = 300; S.loot = 0; S.rare = 0; S.relic = 0; S.shield = 0;
  S.keys = 0; S.web = false; S.lavaTurn = 0;
  S.charge = new Array(12).fill(99); S.discount = new Set(); S.discCut = new Map();
  S.perks = new Array(9).fill(0);
  S.armed = false; S.grade = 'normal'; S.jumpFree = false; S.colGemFree = false; S.backBonus = 0;
  S.over = false; S.settling = false; S.waiting = false; S.steps = 0; S.trail = {};
  S.gate = 99999; S.limit = 18; S.pCut = {}; S.used = false; S.lives = 0;
  S.record = 0; S.summary = null; S.milestonePaid = false;
  S.grid = new Map();
  const row = [0, 0, 0, o.tile, 0, 0, 0];
  S.grid.set(o.j - 1, [0, 0, 0, 0, 0, 0, 0]);
  S.grid.set(o.j, row.slice());
  S.grid.set(o.j + 1, [0, 0, 0, 0, 0, 0, 0]);
  S.grid.set(o.j + 2, [0, 0, 0, 0, 0, 0, 0]);
  MineScreen.draw('');
  return true;
}"""

# 페이지 안에서 실패/성공 조합에 맞는 시드를 찾는다 — roll(i,j,salt) 와 같은 계산.
FIND_SEEDS = """(o) => {
  const i = 3, j = o.j, extra = o.extra, ring = o.ring;
  function rollWith(seed, i, j, salt){
    let n = seed ^ Math.imul(i + 11, 73856093) ^ Math.imul(j + 37, 19349663) ^ Math.imul(salt + 17, 83492791);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  const out = { fail:null, depth:null, ringFailDepthFail:null, ringOnly:null, depthOnlyRing:null, both:null };
  for(let seed = 1; seed < 800000; seed++){
    const r90 = rollWith(seed, i, j, 90), r92 = rollWith(seed, i, j, 92);
    const depth = extra > 0 && r92 < extra;
    const ringHit = ring > 0 && r90 * 100 < ring;
    if(out.fail == null && !depth) out.fail = seed;
    if(out.depth == null && depth) out.depth = seed;
    if(out.ringFailDepthFail == null && !ringHit && !depth) out.ringFailDepthFail = seed;
    if(out.ringOnly == null && ringHit && !depth) out.ringOnly = seed;
    if(out.depthOnlyRing == null && !ringHit && depth) out.depthOnlyRing = seed;
    if(out.both == null && ringHit && depth) out.both = seed;
    if(out.fail != null && out.depthOnlyRing != null && out.both != null &&
       out.ringFailDepthFail != null && out.ringOnly != null &&
       (extra === 0 || out.depth != null)) break;
  }
  return out;
}"""

TRIAL = """(o) => {
  const S = MineScreen.state;
  const beforeLoot = S.loot, beforeRare = S.rare;
  const cell = document.querySelector('#mnBoard .mn-cell[data-i="' + o.i + '"][data-j="' + o.j + '"]');
  if(!cell) return { error:'nocell' };
  if(cell.disabled) return { error:'disabled' };
  cell.click();
  return { loot: S.loot - beforeLoot, rare: S.rare - beforeRare,
           x: S.x, y: S.y, energy: S.energy, note: document.getElementById('mnNote').textContent };
}"""

# 구역별 120회 표본 — 한 번의 evaluate 안에서 시드만 바꿔 반복 클릭한다.
SAMPLE = """(o) => {
  const S = MineScreen.state;
  const out = { one: 0, two: 0, three: 0, other: 0 };
  for(let t = 0; t < o.trials; t++){
    const seed = 1000 + t * 7919;
    S.seed = seed; S.currentRun = 'depth-extra-sample';
    S.active = ['mainecoon','ragdoll','abyssinian']; S.team = [3, 0, 1];
    S.bonus = [0,0,0,0,0,0,0,0,0,0]; S.bonus[7] = {}; S.bonus[8] = o.ring || 0;
    S.practice = false; S.x = 3; S.y = o.j - 1; S.deep = o.j;
    S.energy = 300; S.cap = 300; S.loot = 0; S.rare = 0; S.relic = 0; S.shield = 0;
    S.keys = 0; S.web = false; S.lavaTurn = 0;
    S.charge = new Array(12).fill(99); S.discount = new Set(); S.discCut = new Map();
    S.perks = new Array(9).fill(0);
    S.armed = false; S.grade = 'normal'; S.jumpFree = false; S.colGemFree = false; S.backBonus = 0;
    S.over = false; S.settling = false; S.waiting = false; S.steps = 0; S.trail = {};
    S.gate = 99999; S.limit = 18; S.pCut = {}; S.used = false; S.lives = 0;
    S.record = 0; S.summary = null; S.milestonePaid = false;
    S.grid = new Map();
    S.grid.set(o.j - 1, [0, 0, 0, 0, 0, 0, 0]);
    S.grid.set(o.j, [0, 0, 0, 3, 0, 0, 0]);
    S.grid.set(o.j + 1, [0, 0, 0, 0, 0, 0, 0]);
    S.grid.set(o.j + 2, [0, 0, 0, 0, 0, 0, 0]);
    MineScreen.draw('');
    const cell = document.querySelector('#mnBoard .mn-cell[data-i="3"][data-j="' + o.j + '"]');
    if(!cell || cell.disabled){ out.other++; continue; }
    cell.click();
    const d = S.loot;
    if(d === 1) out.one++; else if(d === 2) out.two++; else if(d === 3) out.three++; else out.other++;
  }
  return out;
}"""


def trial(page, seed, j, tile, ring):
    page.evaluate(SETUP, {'seed': seed, 'j': j, 'tile': tile, 'ring': ring})
    res = page.evaluate(TRIAL, {'i': 3, 'j': j})
    return res


def zone_j(z):
    return 1 if z == 0 else z * 50 + 1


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
    page.wait_for_timeout(700)
    page.evaluate(SEED)
    page.evaluate("(l) => localStorage.setItem('clawtown_lang', l)", lang)
    page.reload(wait_until='load')
    page.wait_for_timeout(1000)
    page.evaluate(CLEAR)
    page.evaluate("() => { ClawTown.game.showScreen('mine'); }")
    page.wait_for_timeout(800)
    page.evaluate(CLEAR)
    page.evaluate("() => { const p = document.getElementById('mnPanel'); if(p && p.open) p.close(); }")
    page.wait_for_timeout(200)

    # ---------- A) 데이터 · 캐시버스터 ----------
    data = page.evaluate("""() => {
      const D = MineData;
      return {
        extra: D.ORE_EXTRA,
        curve: D.ORE_CURVE,
        scripts: [...document.scripts].map(s => s.getAttribute('src') || '')
          .filter(s => s.indexOf('mine-data.js') >= 0 || s.indexOf('js/mine.js') >= 0 || s.indexOf('i18n-en.js') >= 0)
      };
    }""")
    check(tag, 'A1 MineData.ORE_EXTRA = [0, 0.05, 0.10, 0.15, 0.22, 0.30]',
          data['extra'] == EXPECT_EXTRA, data['extra'])
    check(tag, 'A2 ORE_CURVE unchanged',
          data['curve'] == EXPECT_CURVE, data['curve'])
    check(tag, 'A3 cache buster — mine-data.js · mine.js MineTalentStars1 (i18n-en.js 별개)',
          len(data['scripts']) == 3 and all(('v=MineTalentStars1' in s) if 'i18n-en.js' not in s else ('?v=' in s) for s in data['scripts']),
          data['scripts'])

    # ---------- B) 구역 0~5별 실제 collect() ----------
    for z in range(6):
        j = zone_j(z)
        extra = EXPECT_EXTRA[z]
        seeds = page.evaluate(FIND_SEEDS, {'j': j, 'extra': extra, 'ring': 50})
        check(tag, 'B%d seeds found' % z,
              seeds.get('fail') is not None and seeds.get('ringFailDepthFail') is not None and
              seeds.get('ringOnly') is not None and (extra == 0 or (seeds.get('depth') is not None and seeds.get('both') is not None)),
              seeds)

        # 반지 없음 — 실패 시 기본 1개
        r = trial(page, seeds['fail'], j, 3, 0)
        check(tag, 'B%d zone %d no ring · depth fail -> 1 ore' % (z, z),
              r.get('loot') == 1 and r.get('rare') == 0, r)
        if extra > 0:
            r = trial(page, seeds['depth'], j, 3, 0)
            check(tag, 'B%d zone %d no ring · depth bonus only -> 2 ore' % (z, z),
                  r.get('loot') == 2 and r.get('rare') == 0, r)

        # 다이아몬드 반지 50%
        r = trial(page, seeds['ringFailDepthFail'], j, 3, 50)
        check(tag, 'B%d zone %d ring 50%% · both fail -> 1 ore' % (z, z),
              r.get('loot') == 1, r)
        r = trial(page, seeds['ringOnly'], j, 3, 50)
        check(tag, 'B%d zone %d ring 50%% · ring only -> 2 ore' % (z, z),
              r.get('loot') == 2, r)
        if extra > 0:
            r = trial(page, seeds['depthOnlyRing'], j, 3, 50)
            check(tag, 'B%d zone %d ring 50%% · depth only -> 2 ore' % (z, z),
                  r.get('loot') == 2, r)
            r = trial(page, seeds['both'], j, 3, 50)
            check(tag, 'B%d zone %d ring 50%% + depth both -> 3 ore' % (z, z),
                  r.get('loot') == 3, r)
        else:
            check(tag, 'B0 zone 0 has no depth bonus seed (0%% per ORE_EXTRA)', seeds.get('depth') is None and seeds.get('both') is None,
                  seeds)

    # 무지개 전환 블록(t9) — zone 5, 반지+깊이 동시 성공 3개 + 무지개 +1
    j5 = zone_j(5)
    s5 = page.evaluate(FIND_SEEDS, {'j': j5, 'extra': EXPECT_EXTRA[5], 'ring': 50})
    r = trial(page, s5['both'], j5, 9, 50)
    check(tag, 'B_t9 zone 5 rainbow tile · ring+depth both -> 3 ore + 1 rainbow',
          r.get('loot') == 3 and r.get('rare') == 1, r)
    r = trial(page, s5['fail'], j5, 9, 0)
    check(tag, 'B_t9 zone 5 rainbow tile · depth fail -> 1 ore + 1 rainbow',
          r.get('loot') == 1 and r.get('rare') == 1, r)

    # ---------- C) 구역별 표본 분포 ----------
    for z in range(6):
        j = zone_j(z)
        s = page.evaluate(SAMPLE, {'j': j, 'ring': 0, 'trials': TRIALS})
        n = TRIALS
        bad = s['other'] != 0 or s['three'] != 0
        rate = s['two'] / n
        exp = EXPECT_EXTRA[z]
        if z == 0:
            ok = bad is False and s['two'] == 0 and s['one'] == n
        else:
            # n=200 · 표준오차 최대 0.032 (p=.3) → 여유 있게 ±0.11
            ok = bad is False and abs(rate - exp) <= 0.11
        check(tag, 'C%d zone %d sample %d: depth rate %.1f%% (expect %.0f%%)' % (z, z, n, rate * 100, exp * 100),
              ok, s)

    # zone 0 에서 반지만 — 50% 성공 시 2개, 실패 시 1개 · 깊이 보너스는 없음
    s0 = page.evaluate(SAMPLE, {'j': zone_j(0), 'ring': 50, 'trials': TRIALS})
    rate0 = s0['two'] / TRIALS
    check(tag, 'C_ring zone 0 ring 50%% sample: only 1s/2s, ring rate %.1f%% (~50%%) · no 3s' % (rate0 * 100),
          s0['three'] == 0 and s0['other'] == 0 and abs(rate0 - 0.5) <= 0.15, s0)

    # ---------- D) 안내판 문구 ----------
    page.evaluate("() => { const p = document.getElementById('mnPanel'); if(p && p.open) p.close(); }")
    page.click('#mnHelp')
    page.wait_for_timeout(500)
    guide = page.evaluate("""() => {
      const book = document.getElementById('mnBook');
      const dlg = document.getElementById('mnGuide');
      return { text: book ? book.innerText.replace(/\\s+/g, ' ').trim() : '',
               open: dlg ? dlg.open : false, html: book ? book.innerHTML : '' };
    }""")
    if lang == 'ko':
        check(tag, 'D1 KO guide has depth extra heading + table + 3-stack note',
              guide['open'] and '깊이별 추가 원석' in guide['text'] and
              all(x in guide['text'] for x in ['새싹 광산 0%', '반딧불 동굴 5%', '수정 광산 10%', '잊혀진 유적 15%', '마그마 동굴 22%', '별빛 은하굴 30%']) and
              '최대 4개' in guide['text'], guide['text'][-500:])
    else:
        check(tag, 'D1 EN guide translated (no Hangul in depth extra paragraph)',
              guide['open'] and 'Bonus Ore by Depth' in guide['text'] and
              all(x in guide['text'] for x in ['Sprout Mine 0%', 'Firefly Cave 5%', 'Crystal Mine 10%', 'Lost Ruins 15%', 'Magma Cavern 22%', 'Starlit Galaxy Cave 30%']) and
              'up to 4 ore' in guide['text'], guide['text'][-600:])
        # 깊이별 추가 원석 절만 따로 검사
        seg = page.evaluate("""() => {
          const h = [...document.querySelectorAll('#mnBook h3')].find(x => x.textContent.indexOf('Bonus Ore by Depth') >= 0);
          return h && h.nextElementSibling ? h.nextElementSibling.textContent.trim() : '';
        }""")
        check(tag, 'D2 EN depth extra paragraph has no Hangul',
              seg != '' and not any('\\uac00' <= c <= '\\ud7a3' for c in seg), seg)

    # 건강 검사 (안내판이 열린 상태)
    h = page_health(page, '#mnGuide')
    check(tag, 'E1 guide open: images ok', not h['broken'] and h['imgCount'] > 0, h)
    check(tag, 'E2 guide open: no horizontal overflow (doc · guide)',
          h['docOverflow'] == 0 and h['bodyOverflow'] == 0 and h['dlgOverflow'] == 0, h)
    shot(page, tag + '-guide')

    # 가이드 닫고 광산 화면 건강 검사
    page.click('#mnGuideClose')
    page.wait_for_timeout(250)
    # 시험용 상태가 아니라 실제 보드를 한 장 찍기 위해 새 탐험 준비 화면을 연다
    page.evaluate("() => { MineScreen.state.settling = false; MineScreen.state.over = true; }")
    page.evaluate("() => { const p = document.getElementById('mnPanel'); if(p && !p.open) p.showModal(); }")
    page.wait_for_timeout(300)
    h2 = page_health(page, '#mnPanel')
    check(tag, 'E3 mine panel: images ok', not h2['broken'] and h2['imgCount'] > 0, h2)
    check(tag, 'E4 mine panel: no horizontal overflow (doc · panel)',
          h2['docOverflow'] == 0 and h2['bodyOverflow'] == 0 and h2['dlgOverflow'] == 0, h2)
    shot(page, tag + '-panel')
    check(tag, 'E5 console/page errors 0', not console_errs and not page_errs,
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
