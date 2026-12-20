"""새싹 광산 — 행운의 손(재능 2) 원석 +1개 추가 확률 개편 검수

usage: python3 scripts/check_mine_luck_rework.py [--live] [--quick]
  --live  : https://haetsalgalpi.github.io/claw-town/ 를 연다 (기본은 로컬 서버)
  --quick : 한 화면 크기(390×844)에서만 돈다

보는 것 (로컬/라이브 × KO/EN × 390×844 모바일 · 1280x800 PC)
  A) 데이터 — TALENTS[2].desc = '원석 채굴 시 일정 확률로 +1개'
     · AW_PARAM[2] = { extra:[0.15, 0.25, 0.32, 0.40, 0.48, 0.55] } (gem2·third 없음)
     · talentParams(2, 0~5각).extra · statText '+1개 XX%' · statTextEn '+1 ore XX%'
     · 캐시버스터 MineTalentStars1(mine-data·mine)이 실제로 로드된 mine-data.js · mine.js · i18n-en.js URL 에 붙었는지
  B) 0각~5각 실제 collect() 동작 — 원석 블록(t3)을 실제 보드 클릭으로 캔다
     · 원석 +1 판정 실패 → 기본 1개 / 성공 → 2개 + 패시브 컷인(행운의 손 · '+1개 XX%')
     · zone 5 + 다이아몬드 반지 50%: 행운의 손 실패 → 3개 / 반지·깊이·행운의 손 모두 성공 → 4개
     · 재능 2 없는 팀에서는 같은 성공 시드로도 1개(기본)만
  C) 0각~5각 200회 표본 분포 — 발동률이 extra 값과 맞는지 (1개/2개만 나오는지)
  D) 안내판·편성 화면 문구 KO/EN — 새 설명·수치 문구, 옛 '보석 2개' 문구 없음, 최대 4개 안내
  E) 콘솔/페이지 오류 0 · 깨진 이미지 0 · 가로 넘침 0 (문서 · #mnPanel · #mnGuide)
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
OUT = os.path.join(ROOT, 'screenshots/mine_luck_rework', 'live' if LIVE else 'local')
os.makedirs(OUT, exist_ok=True)

EXPECT_EXTRA = [0.15, 0.25, 0.32, 0.40, 0.48, 0.55]
EXPECT_DESC = '원석 채굴 시 일정 확률로 +1개'
EXPECT_DESC_EN = 'Chance of +1 ore when mining ore blocks'
OLD_DESC = '보석을 캐면 2개 · 각성하면 +1개 확률'
TRIALS = 200
ZONE5_EXTRA = 0.30   # 깊이별 추가 원석(ORE_EXTRA[5]) — 4개 중첩 검증용

DOLLS = ['food_avocado', 'mainecoon', 'ragdoll', 'abyssinian', 'baby_seal', 'cloud_sheep',
         'melon_frog', 'bath_capybara', 'acorn_squirrel', 'wish_lucky_cat', 'cheesetabby',
         'redpanda', 'quokka', 'siamese', 'tuxedo']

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
    featureGuides: { mine: true },
    awakening: { food_avocado: 1 },
    mine: { ore: 400, rainbow: 24, items: [], sets: [null, null, null], next: 1,
      best: 0, relic: 6, first25: true, lastRun: '', party: ['food_avocado', 'mainecoon', 'ragdoll'] },
    workshop: { revision: 7, stock: { cotton: 1800, thread: 1500, cloth: 1200, button: 40, wood: 10,
      fabric: 8, paint: 6, parts: 5, gem: 24, piece: 12 },
      plans: {}, locked: {}, crafted: {}, gift: -1 }
  };
  localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(profile));
  const myroom = {
    v: 1, layout: {}, owned: {}, partner: null, granted: true, welcome: true,
    effectSlots: [null, null, null], unlockedEffectSlots: 3,
    plush: { main_display: ['food_avocado', 'mainecoon', 'ragdoll'], special_display: [] }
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
  document.querySelectorAll('.mn-cutin').forEach(e => { if(e.parentNode) e.parentNode.removeChild(e); });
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
# 행운의 손 = 재능 2(아보카도 food_avocado (1성 · 성급 보정 +0)) · 나머지 두 자리는 재능 1(mainecoon)·3(ragdoll)
SETUP = """(o) => {
  const S = MineScreen.state;
  try { ClawTown.game.state.awakening = o.aw > 0 ? { food_avocado: o.aw } : {}; } catch(e){}
  document.querySelectorAll('.mn-cutin').forEach(e => { if(e.parentNode) e.parentNode.removeChild(e); });
  S.seed = o.seed; S.currentRun = 'luck-rework-probe';
  S.active = ['food_avocado','mainecoon','ragdoll']; S.team = [2, 1, 3];
  S.bonus = [0,0,0,0,0,0,0,0,0,0]; S.bonus[7] = {}; S.bonus[8] = o.ring || 0;
  S.practice = false; S.x = 3; S.y = o.j - 1; S.deep = o.j;
  S.energy = 300; S.cap = 300; S.loot = 0; S.rare = 0; S.relic = 0; S.shield = 0;
  S.keys = 0; S.web = false; S.lavaTurn = 0;
  S.charge = new Array(12).fill(99); S.discount = new Set(); S.discCut = new Map();
  S.perks = new Array(9).fill(0); S.pCut = {};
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
  const i = 3, j = o.j, extra = o.extra, ring = o.ring, depthP = o.depth || 0;
  function rollWith(seed, i, j, salt){
    let n = seed ^ Math.imul(i + 11, 73856093) ^ Math.imul(j + 37, 19349663) ^ Math.imul(salt + 17, 83492791);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  const out = { fail:null, hit:null, all4:null, noLuck3:null };
  for(let seed = 1; seed < 900000; seed++){
    const r91 = rollWith(seed, i, j, 91);
    const r90 = rollWith(seed, i, j, 90);
    const r92 = rollWith(seed, i, j, 92);
    const luck = r91 < extra;
    const ringHit = ring > 0 && r90 * 100 < ring;
    const depthHit = depthP > 0 && r92 < depthP;
    if(out.fail == null && !luck) out.fail = seed;
    if(out.hit == null && luck) out.hit = seed;
    if(out.all4 == null && luck && ringHit && depthHit) out.all4 = seed;
    if(out.noLuck3 == null && !luck && ringHit && depthHit) out.noLuck3 = seed;
    if(out.fail != null && out.hit != null &&
       (ring <= 0 || (out.all4 != null && out.noLuck3 != null))) break;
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
  const cut = document.querySelector('.mn-cutin');
  let cutin = null;
  if(cut){
    cutin = { name:(cut.querySelector('.mn-cutin-name b') || {}).textContent || '',
      passive:cut.classList.contains('passive'),
      tag:(cut.querySelector('.mn-cutin-tag') || {}).textContent || '',
      stat:(cut.querySelector('.mn-cutin-fx-base') || {}).textContent || '',
      lv:(cut.querySelector('.mn-cutin-lv') || {}).textContent || '' };
    cut.click();
  }
  return { loot: S.loot - beforeLoot, rare: S.rare - beforeRare, cutin,
           x: S.x, y: S.y, note: (document.getElementById('mnNote') || {}).textContent };
}"""

# 각성 단계별 200회 표본 — 한 번의 evaluate 안에서 시드만 바꿔 반복 클릭한다.
SAMPLE = """(o) => {
  const S = MineScreen.state;
  try { ClawTown.game.state.awakening = o.aw > 0 ? { food_avocado: o.aw } : {}; } catch(e){}
  const out = { one: 0, two: 0, three: 0, four: 0, other: 0, cutins: 0 };
  for(let t = 0; t < o.trials; t++){
    const seed = 1000 + t * 7919;
    document.querySelectorAll('.mn-cutin').forEach(e => { if(e.parentNode) e.parentNode.removeChild(e); });
    S.seed = seed; S.currentRun = 'luck-rework-sample';
    S.active = ['food_avocado','mainecoon','ragdoll']; S.team = [2, 1, 3];
    S.bonus = [0,0,0,0,0,0,0,0,0,0]; S.bonus[7] = {}; S.bonus[8] = 0;
    S.practice = false; S.x = 3; S.y = o.j - 1; S.deep = o.j;
    S.energy = 300; S.cap = 300; S.loot = 0; S.rare = 0; S.relic = 0; S.shield = 0;
    S.keys = 0; S.web = false; S.lavaTurn = 0;
    S.charge = new Array(12).fill(99); S.discount = new Set(); S.discCut = new Map();
    S.perks = new Array(9).fill(0); S.pCut = {};
    S.armed = false; S.grade = 'normal'; S.jumpFree = false; S.colGemFree = false; S.backBonus = 0;
    S.over = false; S.settling = false; S.waiting = false; S.steps = 0; S.trail = {};
    S.gate = 99999; S.limit = 18; S.used = false; S.lives = 0;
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
    if(d === 1) out.one++; else if(d === 2) out.two++; else if(d === 3) out.three++;
    else if(d === 4) out.four++; else out.other++;
    const cu = document.querySelector('.mn-cutin');
    if(cu){ out.cutins++; try{ cu.click(); }catch(e){} }
  }
  return out;
}"""


def trial(page, seed, j, tile, ring, aw, i=3):
    page.evaluate(SETUP, {'seed': seed, 'j': j, 'tile': tile, 'ring': ring, 'aw': aw})
    return page.evaluate(TRIAL, {'i': i, 'j': j})


def stat_ko(lv):
    return '+1개 %d%%' % round(EXPECT_EXTRA[lv] * 100)


def stat_en(lv):
    return '+1 ore %d%%' % round(EXPECT_EXTRA[lv] * 100)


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

    # ---------- A) 데이터 · 수치 문구 · 캐시버스터 ----------
    data = page.evaluate("""() => {
      const D = MineData;
      const stats = [], statsEn = [], extras = [];
      for(let lv = 0; lv <= 5; lv++){
        const p = D.talentParams(2, lv);
        extras.push(p.extra);
        stats.push(D.statText(2, lv));
        statsEn.push(D.statTextEn(2, lv));
      }
      const param = D.AW.PARAM[2] || {};
      return {
        desc: D.TALENTS[2].desc,
        paramKeys: Object.keys(param),
        paramExtra: param.extra,
        extras, stats, statsEn,
        scripts: [...document.scripts].map(s => s.getAttribute('src') || '')
          .filter(s => s.indexOf('mine-data.js') >= 0 || s.indexOf('js/mine.js') >= 0 || s.indexOf('i18n-en.js') >= 0),
        hasOldSource: [...document.scripts].map(s => s.getAttribute('src') || '').length
      };
    }""")
    check(tag, 'A1 TALENTS[2].desc = %r' % EXPECT_DESC, data['desc'] == EXPECT_DESC, data['desc'])
    check(tag, 'A2 AW_PARAM[2] keys = [extra], no gem2/third',
          data['paramKeys'] == ['extra'] and data['paramExtra'] == EXPECT_EXTRA,
          {'keys': data['paramKeys'], 'extra': data['paramExtra']})
    check(tag, 'A3 talentParams(2, 0~5각).extra = [0.15, 0.25, 0.32, 0.40, 0.48, 0.55]',
          data['extras'] == EXPECT_EXTRA, data['extras'])
    exp_stats = [stat_ko(lv) for lv in range(6)]
    exp_en = [stat_en(lv) for lv in range(6)]
    check(tag, 'A4 statText(2, 0~5각) = +1개 XX%% (%s)' % ('KO' if lang == 'ko' else 'EN mode'),
          data['stats'] == (exp_stats if lang == 'ko' else exp_en), data['stats'])
    check(tag, 'A5 statTextEn(2, 0~5각) = +1 ore XX%', data['statsEn'] == exp_en, data['statsEn'])
    check(tag, 'A6 cache buster — mine-data.js · mine.js MineTalentStars1 (i18n-en.js 별개)',
          len(data['scripts']) == 3 and all(('v=MineTalentStars1' in s) if 'i18n-en.js' not in s else ('?v=' in s) for s in data['scripts']),
          data['scripts'])

    # ---------- B) 0각~5각 실제 collect() ----------
    pass_tag = '패시브 발동' if lang == 'ko' else 'Passive activated'
    for lv in range(6):
        extra = EXPECT_EXTRA[lv]
        want_stat = stat_ko(lv) if lang == 'ko' else stat_en(lv)
        seeds0 = page.evaluate(FIND_SEEDS, {'j': 1, 'extra': extra, 'ring': 0, 'depth': 0})
        check(tag, 'B%d seeds (zone 0) found' % lv,
              seeds0.get('fail') is not None and seeds0.get('hit') is not None, seeds0)

        # zone 0 · 반지 없음 — 실패 1개(컷인 없음)
        r = trial(page, seeds0['fail'], 1, 3, 0, lv)
        check(tag, 'B%d ★%d각 zone 0 · luck fail -> 1 ore, no cutin' % (lv, lv),
              r.get('loot') == 1 and r.get('rare') == 0 and r.get('cutin') is None, r)
        # zone 0 · 반지 없음 — 성공 2개 + 패시브 컷인(행운의 손 · 수치 문구)
        r = trial(page, seeds0['hit'], 1, 3, 0, lv)
        c = r.get('cutin') or {}
        check(tag, 'B%d ★%d각 zone 0 · luck hit -> 2 ore + cutin %r' % (lv, lv, want_stat),
              r.get('loot') == 2 and r.get('rare') == 0 and c.get('name') in ('행운의 손', 'Lucky Touch') and
              c.get('passive') is True and c.get('tag') in ('패시브 발동', 'Passive activated') and
              c.get('stat') == want_stat,
              {'trial': r, 'want_stat': want_stat})

        # zone 5(j=251) + 다이아몬드 반지 50% — 행운의 손 실패 3개 / 모두 성공 4개
        seeds5 = page.evaluate(FIND_SEEDS, {'j': 251, 'extra': extra, 'ring': 50, 'depth': ZONE5_EXTRA})
        check(tag, 'B%d seeds (zone 5 · ring 50%% · depth 30%%) found' % lv,
              seeds5.get('noLuck3') is not None and seeds5.get('all4') is not None, seeds5)
        r = trial(page, seeds5['noLuck3'], 251, 3, 50, lv)
        check(tag, 'B%d ★%d각 zone 5 ring+depth hit · luck fail -> 3 ore, no cutin' % (lv, lv),
              r.get('loot') == 3 and r.get('cutin') is None, r)
        r = trial(page, seeds5['all4'], 251, 3, 50, lv)
        c = r.get('cutin') or {}
        check(tag, 'B%d ★%d각 zone 5 ring+depth+luck all hit -> 4 ore + cutin' % (lv, lv),
              r.get('loot') == 4 and c.get('name') in ('행운의 손', 'Lucky Touch') and c.get('stat') == want_stat,
              {'trial': r, 'want_stat': want_stat})

    # 재능 2 없는 팀 — 같은 성공 시드로도 1개만
    page.evaluate(SETUP, {'seed': seeds0['hit'], 'j': 1, 'tile': 3, 'ring': 0, 'aw': 5})
    r = page.evaluate("""(o) => {
      const S = MineScreen.state;
      S.team = [1, 0, 3]; S.active = ['mainecoon', 'baby_seal', 'ragdoll']; S.pCut = {};
      S.loot = 0; S.x = 3; S.y = 0; S.deep = 1; S.energy = 300; S.over = false; S.settling = false;
      S.grid.set(1, [0, 0, 0, 3, 0, 0, 0]);
      MineScreen.draw('');
      const cell = document.querySelector('#mnBoard .mn-cell[data-i="3"][data-j="1"]');
      if(!cell || cell.disabled) return { error:'nocell' };
      cell.click();
      return { loot: S.loot, cutin: !!document.querySelector('.mn-cutin') };
    }""", {})
    check(tag, 'B_noLuck team without talent 2 · hit seed -> 1 ore, no cutin',
          r.get('loot') == 1 and r.get('cutin') is False, r)

    # ---------- C) 각성 단계별 200회 표본 분포 ----------
    for lv in range(6):
        s = page.evaluate(SAMPLE, {'j': 1, 'aw': lv, 'trials': TRIALS})
        rate = s['two'] / TRIALS
        exp = EXPECT_EXTRA[lv]
        ok = s['other'] == 0 and s['three'] == 0 and s['four'] == 0 and abs(rate - exp) <= 0.11
        check(tag, 'C%d ★%d각 sample %d: luck rate %.1f%% (expect %.0f%%) · only 1/2 ore' %
              (lv, lv, TRIALS, rate * 100, exp * 100), ok, s)
        check(tag, 'C%d ★%d각 sample: cutin count == hit count' % (lv, lv),
              s['cutins'] == s['two'], {'cutins': s['cutins'], 'two': s['two']})

    # ---------- D) 안내판 · 편성 문구 ----------
    # 편성 화면을 재능 2(1각) 포함 팀으로 열어 카드·배너 확인
    page.evaluate(SETUP, {'seed': 12345, 'j': 1, 'tile': 3, 'ring': 0, 'aw': 1})
    page.evaluate("""() => {
      MineScreen.state.over = true; MineScreen.state.settling = false;
      try { ClawTown.game.state.awakening = { food_avocado: 1 }; } catch(e){}
      const p = document.getElementById('mnPanel'); if(p && !p.open) p.showModal();
    }""")
    page.wait_for_timeout(400)
    panel = page.evaluate("""() => {
      const p = document.getElementById('mnPanel');
      const t = p ? p.innerText : '';
      return { open: p ? p.open : false, txt: t.replace(/\\s+/g, ' ').trim(),
        cardDesc: [...document.querySelectorAll('#mnPick .mn-card .mn-card-desc')].map(d => d.textContent) };
    }""")
    if lang == 'ko':
        check(tag, 'D1 KO panel has new desc and no old luck wording',
              panel['open'] and EXPECT_DESC in panel['txt'] and '보석을 캐면 2개' not in panel['txt'] and
              '보석 2개' not in panel['txt'], panel['txt'][:500])
        # 재능 2 필터 → 배너 문구
        page.click('#mnChips [data-chip="2"]')
        page.wait_for_timeout(300)
        chip = page.evaluate("() => { const e = document.getElementById('mnChipNote'); return e ? e.innerText.replace(/\\s+/g, ' ').trim() : ''; }")
        check(tag, 'D2 KO chip banner shows 행운의 손 + new desc',
              '행운의 손' in chip and EXPECT_DESC in chip and '보석' not in chip, chip)
        page.click('#mnChips [data-chip="all"]')
        page.wait_for_timeout(200)
    else:
        check(tag, 'D1 EN panel translated with Lucky Touch + new desc, no old wording',
              panel['open'] and 'Lucky Touch' in panel['txt'] and EXPECT_DESC_EN in panel['txt'] and
              '2 gems per dig' not in panel['txt'] and EXPECT_DESC not in panel['txt'], panel['txt'][:600])
        page.click('#mnChips [data-chip="2"]')
        page.wait_for_timeout(300)
        chip = page.evaluate("() => { const e = document.getElementById('mnChipNote'); return e ? e.innerText.replace(/\\s+/g, ' ').trim() : ''; }")
        check(tag, 'D2 EN chip banner shows Lucky Touch + new desc',
              'Lucky Touch' in chip and EXPECT_DESC_EN in chip and '2 gems per dig' not in chip, chip)
        page.click('#mnChips [data-chip="all"]')
        page.wait_for_timeout(200)

    # 안내판 열기
    page.evaluate("() => { const p = document.getElementById('mnPanel'); if(p && p.open) p.close(); }")
    page.wait_for_timeout(200)
    page.click('#mnHelp')
    page.wait_for_timeout(500)
    guide = page.evaluate("""() => {
      const book = document.getElementById('mnBook');
      const dlg = document.getElementById('mnGuide');
      const t = book ? book.innerText : '';
      return { text: t.replace(/\\s+/g, ' ').trim(), raw: t, open: dlg ? dlg.open : false,
        h3: [...book.querySelectorAll('h3')].map(h => h.textContent),
        hangul: [...t].filter(ch => ch >= '\\uac00' && ch <= '\\ud7a3').join(''),
        teamRow: (() => { const li = book.querySelector('.mn-guide-list .mn-guide-talent');
          return li ? li.innerText.replace(/\\s+/g, ' ').trim() : ''; })() };
    }""")
    if lang == 'ko':
        check(tag, 'D3 KO guide has new desc, stat +1개 25%%, no old luck wording',
              guide['open'] and EXPECT_DESC in guide['text'] and stat_ko(1) in guide['text'] and
              '보석을 캐면 2개' not in guide['text'] and '보석 2개 ·' not in guide['text'] and
              '보석 1개' not in guide['text'],
              {'text': guide['text'][:500], 'teamRow': guide['teamRow']})
        check(tag, 'D4 KO guide depth note updated to max 4 (반지·행운의 손)',
              '다이아몬드 반지·행운의 손' in guide['text'] and '최대 4개' in guide['text'], guide['text'][-500:])
    else:
        check(tag, 'D3 EN guide has new desc, stat +1 ore 25%%, no Hangul, no old wording',
              guide['open'] and EXPECT_DESC_EN in guide['text'] and stat_en(1) in guide['text'] and
              '2 gems per dig' not in guide['text'] and not guide['hangul'],
              {'text': guide['text'][:500], 'hangul': guide['hangul'][:40], 'teamRow': guide['teamRow']})
        check(tag, 'D4 EN guide depth note updated to up to 4 ore (Diamond Ring + Lucky Touch)',
              'Diamond Ring and Lucky Touch' in guide['text'] and 'up to 4 ore' in guide['text'],
              guide['text'][-600:])

    # ---------- E) 건강 검사 ----------
    h = page_health(page, '#mnGuide')
    check(tag, 'E1 guide open: images ok', not h['broken'] and h['imgCount'] > 0, h)
    check(tag, 'E2 guide open: no horizontal overflow (doc · guide)',
          h['docOverflow'] == 0 and h['bodyOverflow'] == 0 and h['dlgOverflow'] == 0, h)
    shot(page, tag + '-guide')

    page.click('#mnGuideClose')
    page.wait_for_timeout(250)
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
    combos = [('390x844', {'width': 390, 'height': 844})]
    if not QUICK:
        combos.append(('1280x800', {'width': 1280, 'height': 800}))
    for name, vp in combos:
        for lang in ('ko', 'en'):
            run_combo(pw, '%s-%s-%s' % ('live' if LIVE else 'local', lang, name), vp, lang)

failed = [c for c in checks if not c[2]]
print('\n=== %s %s — %d/%d passed ===' %
      ('LIVE' if LIVE else 'LOCAL', ('QUICK' if QUICK else 'FULL'), len(checks) - len(failed), len(checks)),
      flush=True)
if failed:
    print('FAILED:')
    for tag, name, _, detail in failed:
        print(' - [%s] %s :: %s' % (tag, name, json.dumps(detail, ensure_ascii=False)[:300]))
    sys.exit(1)
