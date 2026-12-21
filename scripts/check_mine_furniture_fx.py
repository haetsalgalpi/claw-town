"""새싹 광산 — ⛏️ 광산 가구 효과(31~34) 검수

usage: python3 scripts/check_mine_furniture_fx.py [--live] [--quick]
  --live  : https://haetsalgalpi.github.io/claw-town/ 를 연다 (기본은 로컬 서버)
  --quick : 390x844 한국어 한 조합만 돈다

시은 님 방향(2026-12-21): 기존 가구 104종의 ITEM_ROWS 효과는 건드리지 않고,
광산 효과 4종(31~34) 정의·'광산' 필터·정수형 표시/합산·광산 실제 연동을 확인한다.
이후 광산 단품 가구 4종(mine_lantern·mine_ore_box·mine_rainbow_terrarium·mine_relic_stand)이
ITEM_ROWS 108행으로 연결되어 31~34를 하나씩 배정받았다(상점 단품 연결 2026-12-21).

보는 것 (로컬/라이브 × KO/EN × 390×844 모바일 · 1280×800 PC)
  A) 데이터 — FurnitureFX.EFFECTS 31~34(광산) · FILTERS 'mine' · ITEM_ROWS 108종(기존 104 + 광산 단품 4종 31~34)
     · 효과 01~30 모두 가구에 남아 있음 · 분홍수정 머리핀(뽑기 1코인 환급) 장신구 전용 코드 35 (31 충돌 없음)
     · 캐시버스터 MineFurniFx1
  B) 가구 효과 모달 — '광산' 필터 탭(지금은 배정 가구 없음 → 빈 안내), 정수형 label()/totals()/cap/ctx 유닛 검사
     (실제 furniture-effects.js 원문에 시험용 가구 행을 심어 new Function 으로 실행)
  C) 광산 연동 — MyRoom.fx.totals 모의 합산 → FurnitureFX.current() → 준비 화면 '✨ 가구 효과 (광산)' 칩
     → begin() 시작 에너지(30+4=34) · S.furn 스냅샷 · 체크포인트 저장/이어하기 · 상한(15·100) 클램프
  D) 실제 광산 동작(시드 고정 · 보드 클릭, S.furn 직접 주입)
     · 32 원석 추가: 반지 0 · 가구 30% → 가구 성공(2개) / 반지20+가구30 합산 50% / 상한 100
     · 33 무지개 원석 확률: 줄 생성 시 타일 3 → 9 전환에 가산(재능 11 위에 더해짐) · 상한 100%
     · 34 유물 확률: 유물 칸(t14) 판정 0.3 + 가구/100 · 상한 100%
  E) 영어 모드 — '광산' 필터·효과 이름·칩 번역(한글 0자)
  F) 콘솔/페이지 오류 0 · 실패 요청 0 · 깨진 이미지 0 · 가로 넘침 0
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
OUT = os.path.join(ROOT, 'screenshots/mine_furniture_fx', 'live' if LIVE else 'local')
os.makedirs(OUT, exist_ok=True)

DOLLS = ['baby_seal', 'bath_capybara', 'alpaca_baby', 'acorn_squirrel', 'abyssinian',
         'mainecoon', 'ragdoll', 'siamese', 'tuxedo', 'cheesetabby', 'redpanda',
         'quokka', 'fluffy_fox', 'melon_frog']
PARTY = ['baby_seal', 'bath_capybara', 'alpaca_baby']   # 재능 0 · 1 · 4

EXPECT_EFFECTS = {
    '31': {'name': '광산 시작 에너지', 'type': 'int', 'cat': 'mine', 'cap': 15, 'unit': ''},
    '32': {'name': '광산 원석 추가', 'type': 'prob', 'cat': 'mine', 'cap': 100, 'unit': '%'},
    '33': {'name': '무지개 원석 확률', 'type': 'prob', 'cat': 'mine', 'cap': 100, 'unit': '%'},
    '34': {'name': '광산 유물 확률', 'type': 'prob', 'cat': 'mine', 'cap': 100, 'unit': '%'},
}
# 기존 가구 104종이 그대로인지 — 앞서 지웅이가 바꾸려 했던 8종 포함 대표 행
UNCHANGED = {
    'acorn_slippers': ('08', 5), 'pearl_display': ('03', 5), 'atelier_clock': ('01', 5),
    'atelier_box': ('15', 3), 'atelier_shelf': ('17', 5), 'starlit_slippers': ('08', 16),
    'starlit_window': ('04', 16), 'starlit_shelf': ('17', 16), 'acorn_chest': ('12', 3),
    'starlit_display': ('07', 8), 'wish_star_lamp': ('20', 10),
}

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
  document.querySelectorAll('.rt-skip').forEach(b => { try{ b.click(); }catch(e){} });
  const t = document.getElementById('residentTour');
  if(t){ t.hidden = true; t.style.display = 'none'; }
  document.querySelectorAll('#modal.on, .modal.on').forEach(m => {
    m.classList.remove('on'); m.setAttribute('aria-hidden', 'true');
  });
  try{ ClawTown.game.closeDailyBanner && ClawTown.game.closeDailyBanner(); }catch(e){}
  try{ ClawTown.game.state.paco = null; }catch(e){}
}"""

# 시험용 가구 행을 심은 furniture-effects.js 사본을 실행해 label()/totals()/ctx() 정수형·상한을 확인한다
UNIT_FX = """async () => {
  const orig = window.FurnitureFX;
  const src = await (await fetch('js/furniture-effects.js?v=' + Date.now(), { cache:'no-store' })).text();
  const marker = '  var ITEM_FX = {};';
  if(src.indexOf(marker) < 0) return { error:'marker' };
  const rows = [
    "    ['__t31a', '31',  2, 'B', 'shop'],",
    "    ['__t31b', '31',  3, 'B', 'shop'],",
    "    ['__t31c', '31', 11, 'B', 'shop'],",
    "    ['__t32a', '32', 40, 'B', 'shop'],",
    "    ['__t32b', '32', 70, 'B', 'shop'],",
    "    ['__t33a', '33',  6, 'B', 'shop'],",
    "    ['__t34a', '34',  5, 'B', 'shop'],",
  ].join('\\n');
  const src2 = src.replace(marker, '  ITEM_ROWS.push(\\n' + rows + '\\n  );\\n' + marker);
  try {
    new Function(src2)();
    const FX = window.FurnitureFX;
    const t31ab = FX.totals(['__t31a', '__t31b']);
    const t31cap = FX.totals(['__t31a', '__t31b', '__t31c']);
    const t32 = FX.totals(['__t32a', '__t32b']);
    const t33 = FX.totals(['__t33a']);
    const t34 = FX.totals(['__t34a']);
    const all = FX.totals(['__t31a', '__t31b', '__t32a', '__t33a', '__t34a']);
    const c = FX.ctx(all);
    const out = {
      label31: FX.label('__t31a'), label32: FX.label('__t32a'), label33: FX.label('__t33a'), label34: FX.label('__t34a'),
      sum31: t31ab.list[0], cap31: t31cap.list[0], cap32: t32.list[0], t33: t33.list[0], t34: t34.list[0],
      order: all.list.map(x => x.e),
      ctx31: c.value('31'), ctx32: c.prob('32'), ctx33: c.prob('33'), ctx34: c.prob('34'),
      ctxTx31: all.list[0].text,
      realRows: orig.ITEM_ROWS.length,
      injectedRows: FX.ITEM_ROWS.length
    };
    return out;
  } finally {
    window.FurnitureFX = orig;
  }
}"""

# MyRoom.fx.totals 를 모의 합산으로 바꿔 광산 연동을 확인한다 (실제 FurnitureFX.current() → mine.js)
STUB_TOTALS = """(o) => {
  window.__origMrTotals = window.__origMrTotals || MyRoom.fx.totals;
  MyRoom.fx.totals = () => ({ list: (o.items || []).map(x => Object.assign({
    full: '', icon: '✨', capped: false, items: ['mock']
  }, x)), daily: {}, dailyList: [] });
  return true;
}"""

UNSTUB_TOTALS = """() => { if(window.__origMrTotals) MyRoom.fx.totals = window.__origMrTotals; return true; }"""

class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

class Srv(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 128

srv = None
if LIVE:
    BASE = 'https://haetsalgalpi.github.io/claw-town/'
else:
    srv = Srv(('127.0.0.1', 0), partial(Q, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

checks = []
console_errs = []
page_errs = []
req_fails = []


def check(tag, name, ok, detail=None):
    checks.append((tag, name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + '[%s] %s' % (tag, name) +
          ('' if ok else ' :: ' + json.dumps(detail, ensure_ascii=False)[:700]), flush=True)


def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name + '.png'))


def clear_run(page):
    page.evaluate("() => { Object.keys(localStorage).filter(k => k.indexOf('claw.mine.run') === 0).forEach(k => localStorage.removeItem(k)); }")


def open_mine(page, reload=False, wait=750):
    if reload:
        page.reload(wait_until='load')
        page.wait_for_timeout(950)
    page.evaluate(CLEAR)
    page.evaluate("() => { ClawTown.game.showScreen('mine'); }")
    page.wait_for_timeout(wait)
    page.evaluate(CLEAR)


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
            continue
        card.scroll_into_view_if_needed()
        card.click()
        page.wait_for_timeout(140)


def panel_info(page):
    return page.evaluate("""() => {
      const host = document.getElementById('mnBonus');
      const panel = document.getElementById('mnPanel');
      const heads = host ? [...host.querySelectorAll('.mn-bonus-head span')].map(x => x.textContent.trim()) : [];
      const chips = host ? [...host.querySelectorAll('.mn-bonus-chip')].map(x => ({
        text: x.innerText.replace(/\\s+/g, ' ').trim(), none: x.classList.contains('none'),
        furn: x.classList.contains('furn') })) : [];
      return {
        party: MineScreen.ui.party.slice(),
        bonusText: host ? host.innerText.replace(/\\s+/g, ' ').trim() : null,
        heads, chips,
        panelOpen: panel ? panel.open : false,
        panelOverflow: panel ? Math.max(0, panel.scrollWidth - panel.clientWidth) : 0,
      };
    }""")


def modal_info(page):
    return page.evaluate("""() => {
      const body = document.getElementById('fxBody');
      return {
        screen: (document.querySelector('.screen.active') || {}).id || '',
        filters: body ? [...body.querySelectorAll('.fx-filter')].map(x => ({ v: x.getAttribute('data-v'), t: x.textContent.trim(), on: x.classList.contains('on') })) : [],
        slots: body ? [...body.querySelectorAll('.fx-slot')].map(x => ({
          empty: x.classList.contains('empty'),
          name: (x.querySelector('.fx-slot-name') || {}).textContent || '',
          fx: (x.querySelector('.fx-slot-fx') || {}).textContent || '' })) : [],
        cards: body ? [...body.querySelectorAll('.fx-card')].map(x => ({
          name: (x.querySelector('.fx-card-name') || {}).textContent || '',
          fx: (x.querySelector('.fx-card-fx') || {}).innerText.trim(),
          btn: (x.querySelector('.fx-card-btn') || {}).textContent.trim(),
          on: x.classList.contains('on') })) : [],
        sums: body ? [...body.querySelectorAll('.fx-sum-chip')].map(x => x.innerText.replace(/\\s+/g, ' ').trim()) : [],
        empty: body ? [...body.querySelectorAll('.fx-none, .fx-empty')].map(x => x.innerText.replace(/\\s+/g, ' ').trim()) : [],
        bodyText: body ? body.innerText.replace(/\\s+/g, ' ').trim() : '',
        overflow: body ? Math.max(0, body.scrollWidth - body.clientWidth) : 0,
        slotsArr: MyRoom.fx.slots(),
      };
    }""")


def begin_state(page):
    return page.evaluate("""() => {
      const S = MineScreen.state;
      const saved = JSON.parse(localStorage.getItem('claw.mine.run.v7:guest') || 'null');
      return {
        over: S.over, practice: S.practice, active: S.active.slice(),
        energy: S.energy, cap: S.cap, furn: Object.assign({}, S.furn),
        bonus6: (S.bonus && S.bonus[6]) || 0,
        savedFurn: saved ? saved.furn : null,
        savedEnergy: saved ? saved.energy : null,
        runSaved: !!saved
      };
    }""")


def page_health(page, dialog_sel=None):
    return page.evaluate("""async (sel) => {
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
      const dlg = sel ? document.querySelector(sel) : null;
      return {
        broken, imgCount: imgs.length,
        docOverflow: Math.max(0, de.scrollWidth - window.innerWidth),
        bodyOverflow: Math.max(0, document.body.scrollWidth - window.innerWidth),
        dlgOverflow: dlg ? Math.max(0, dlg.scrollWidth - dlg.clientWidth) : 0,
        vw: window.innerWidth
      };
    }""", dialog_sel)

# 보드 클릭 전 — 시드 고정 시험 상태
SETUP = """(o) => {
  const S = MineScreen.state;
  S.seed = o.seed; S.currentRun = 'mine-fx-probe';
  S.active = ['mainecoon','ragdoll','abyssinian']; S.team = [3, 0, 1];
  S.bonus = [0,0,0,0,0,0,0,0,0,0]; S.bonus[7] = {}; S.bonus[8] = o.ring || 0;
  S.furn = Object.assign({ start:0, ore:0, rainbow:0, relic:0 }, o.furn || {});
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
  S.grid.set(o.j, [0, 0, 0, o.tile, 0, 0, 0]);
  S.grid.set(o.j + 1, [0, 0, 0, 0, 0, 0, 0]);
  S.grid.set(o.j + 2, [0, 0, 0, 0, 0, 0, 0]);
  MineScreen.draw('');
  return true;
}"""

FIND_SEEDS = """(o) => {
  const i = 3, j = o.j;
  function rollWith(seed, i, j, salt){
    let n = seed ^ Math.imul(i + 11, 73856093) ^ Math.imul(j + 37, 19349663) ^ Math.imul(salt + 17, 83492791);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  const out = {};
  for(let seed = 1; seed < 200000; seed++){
    const r90 = rollWith(seed, i, j, 90), r9 = rollWith(seed, i, j, 9);
    if(out.s40 == null && r90 > 0.30 && r90 < 0.48) out.s40 = seed;       /* 반지20 실패 · 가구30 실패 · 합산50 성공 */
    if(out.s25 == null && r90 > 0.22 && r90 < 0.29) out.s25 = seed;       /* 반지20 실패 · 가구30 성공 */
    if(out.s12 == null && r90 > 0.05 && r90 < 0.18) out.s12 = seed;       /* 반지20 성공 */
    if(out.s70 == null && r90 > 0.55 && r90 < 0.85) out.s70 = seed;       /* 둘 다 실패 */
    if(out.s95 == null && r90 > 0.93) out.s95 = seed;                     /* 상한 100% 확인용 */
    if(out.r45 == null && r9 > 0.30 && r9 < 0.60) out.r45 = seed;         /* 유물 기본30 실패 · 가구40 성공 */
    if(out.r10 == null && r9 > 0.05 && r9 < 0.25) out.r10 = seed;         /* 기본 유물 성공 */
    if(out.r98 == null && r9 > 0.95) out.r98 = seed;                      /* 상한 유물 성공 */
    if(['s40','s25','s12','s70','s95','r45','r10','r98'].every(k => out[k] != null)) break;
  }
  return out;
}"""

TRIAL = """(o) => {
  const S = MineScreen.state;
  const beforeLoot = S.loot, beforeRare = S.rare, beforeRelic = S.relic;
  const cell = document.querySelector('#mnBoard .mn-cell[data-i="' + o.i + '"][data-j="' + o.j + '"]');
  if(!cell) return { error:'nocell' };
  if(cell.disabled) return { error:'disabled' };
  cell.click();
  return { loot: S.loot - beforeLoot, rare: S.rare - beforeRare, relic: S.relic - beforeRelic,
           x: S.x, y: S.y };
}"""

# 줄 생성(무지개 전환) — 후보 시드를 JS 로 찾고, 실제 draw() 로 생성된 보드에서 확인
FIND_RAINBOW = """(o) => {
  const j = o.j;
  function rollWith(seed, i, j, salt){
    let n = seed ^ Math.imul(i + 11, 73856093) ^ Math.imul(j + 37, 19349663) ^ Math.imul(salt + 17, 83492791);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  /* zone 0(새싹 광산) 기준 행 기본 타일 — mine.js row(j) 와 같은 LCG · 경계 */
  function baseRow(seed, j){
    let n = seed ^ Math.imul(j + 1, 2654435761);
    const r = () => { n = (Math.imul(1664525, n) + 1013904223) >>> 0; return n / 4294967296; };
    const a = [];
    for(let c = 0; c < 7; c++){
      const q = r();
      a.push(q < 0.4389655 ? 0 : q < 0.67 ? 1 : q < 0.80 ? 2 : q < 0.84 ? 3 : q < 0.87 ? 4 : q < 0.90 ? 5 : 6);
    }
    return a;
  }
  const out = {};
  for(let seed = 1; seed < 100000; seed++){
    const a = baseRow(seed, j);
    for(let i = 0; i < 7; i++){
      if(a[i] !== 3) continue;
      if(rollWith(seed, i, j, 1) < 0.065) continue;        /* pool 대체 칸 제외 */
      const r4 = rollWith(seed, i, j, 4);
      if(out.mid == null && r4 > 0.25 && r4 < 0.42) out.mid = { seed, i, j, r4 };
      if(out.hi == null && r4 > 0.75 && r4 < 0.9) out.hi = { seed, i, j, r4 };
      if(out.low == null && r4 < 0.015) out.low = { seed, i, j, r4 };
    }
    if(out.mid && out.hi && out.low) break;
  }
  return out;
}"""

RAIN_CHECK = """(o) => {
  const S = MineScreen.state;
  S.seed = o.seed; S.currentRun = 'mine-fx-rain';
  S.active = o.talent11 ? ['mainecoon'] : ['ragdoll'];
  S.team = o.talent11 ? [11] : [3];
  S.bonus = [0,0,0,0,0,0,0,0,0,0]; S.bonus[7] = {};
  S.furn = Object.assign({ start:0, ore:0, rainbow:0, relic:0 }, o.furn || {});
  S.practice = false; S.x = 3; S.y = o.j - 2; S.deep = o.j;
  S.energy = 300; S.cap = 300; S.loot = 0; S.rare = 0; S.relic = 0; S.shield = 0;
  S.keys = 0; S.web = false; S.lavaTurn = 0;
  S.charge = new Array(12).fill(99); S.discount = new Set(); S.discCut = new Map();
  S.perks = new Array(9).fill(0);
  S.armed = false; S.grade = 'normal'; S.jumpFree = false; S.colGemFree = false; S.backBonus = 0;
  S.over = false; S.settling = false; S.waiting = false; S.steps = 0; S.trail = {};
  S.gate = 99999; S.limit = 18; S.pCut = {}; S.used = false; S.lives = 0;
  S.record = 0; S.summary = null; S.milestonePaid = false;
  S.grid = new Map();
  MineScreen.draw('');
  const a = S.grid.get(o.j);
  return { tile: a ? a[o.i] : null, row: a ? a.slice() : null };
}"""


def run_combo(pw, tag, viewport, lang):
    global console_errs, page_errs, req_fails
    console_errs, page_errs, req_fails = [], [], []
    b = pw.chromium.launch()
    ctx = b.new_context(viewport=viewport, locale='ko-KR' if lang == 'ko' else 'en-US',
                        timezone_id='Asia/Seoul')
    page = ctx.new_page()
    page.set_default_timeout(30000)
    page.on('console', lambda m: console_errs.append(m.text + ' @ ' + str((m.location or {}).get('url', ''))) if m.type == 'error' else None)
    page.on('pageerror', lambda e: page_errs.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    page.on('requestfailed', lambda r: req_fails.append(r.url + ' :: ' + str(r.failure)) if 'ERR_ABORTED' not in str(r.failure) else None)
    page.on('response', lambda r: req_fails.append('%d %s' % (r.status, r.url)) if r.status >= 400 else None)
    page.set_extra_http_headers({'Cache-Control': 'no-cache', 'Pragma': 'no-cache'})

    page.goto(BASE, wait_until='load')
    page.wait_for_timeout(700)
    page.wait_for_function("() => window.ClawTown && window.FurnitureFX && window.MyRoom && window.MineScreen", timeout=20000)
    page.evaluate(SEED)
    page.evaluate("(l) => localStorage.setItem('clawtown_lang', l)", lang)
    page.reload(wait_until='load')
    page.wait_for_timeout(1000)
    page.evaluate(CLEAR)
    page.evaluate("() => { ClawTown.game.showScreen('myroom-fx'); }")
    page.wait_for_timeout(700)
    page.evaluate(CLEAR)

    # ---------- A) 데이터 ----------
    data = page.evaluate("""() => {
      const FX = FurnitureFX, E = FX.EFFECTS, D = MineData;
      const eff = {};
      ['31','32','33','34'].forEach(k => { const e = E[k]; eff[k] = e ? { name:e.name, full:e.full, type:e.type, cat:e.cat, cap:e.cap == null ? null : e.cap, unit:e.unit } : null; });
      const rows = {};
      FX.ITEM_ROWS.forEach(r => { rows[r[0]] = { e:r[1], v:r[2], grade:r[3], acquire:r[4] }; });
      const has = {};
      FX.ITEM_ROWS.forEach(r => { if(r[1]) has[r[1]] = (has[r[1]] || 0) + 1; });
      const missing = [];
      for(let n = 1; n <= 30; n++){ const k = ('0' + n).slice(-2); if(!has[k]) missing.push(k); }
      const mineAssigned = Object.keys(rows).filter(id => ['31','32','33','34'].indexOf(rows[id].e) >= 0);
      const starters = ['starter_clock','starter_shelf','starter_bed','starter_window','starter_moving_box','starter_table',
        'starter_slippers','starter_lamp','starter_background','starter_floor','starter_rug','starter_display'];
      return {
        eff, filters: FX.FILTERS.map(f => ({ id:f.id, name:f.name, kind:f.kind })),
        rows, has, missing, mineAssigned,
        rowCount: FX.ITEM_ROWS.length,
        starterChanged: starters.filter(id => !rows[id] || rows[id].e),
        acc5: D.ACC[5].fx, accFx: D.ACC.map(a => a.fx),
        scripts: [...document.scripts].map(s => s.getAttribute('src') || '')
          .filter(s => /js\\/(furniture-effects|mine|mine-data|myroom|game|i18n-en)\\.js/.test(s)),
        css: [...document.querySelectorAll('link[rel=stylesheet]')].map(l => l.getAttribute('href') || '')
          .filter(h => /css\\/(mine|myroom)\\.css/.test(h)),
      };
    }""")
    for k, exp in EXPECT_EFFECTS.items():
        e = data['eff'].get(k) or {}
        ok = all(e.get(f) == exp[f] for f in ('name', 'type', 'cat', 'cap', 'unit'))
        check(tag, 'A effect %s = %s' % (k, exp['name']), ok, e)
    minef = [f for f in data['filters'] if f['id'] == 'mine' and f['kind'] == 'effect']
    check(tag, "A FILTERS has {id:'mine', name:'광산', kind:'effect'}",
          len(minef) == 1 and minef[0]['name'] == '광산', data['filters'])
    check(tag, 'A ITEM_ROWS: 108 rows, mine 31~34 assigned to the 4 mine shop items',
          data['rowCount'] == 108 and sorted(data['mineAssigned']) ==
          ['mine_lantern', 'mine_ore_box', 'mine_rainbow_terrarium', 'mine_relic_stand'],
          {'count': data['rowCount'], 'assigned': data['mineAssigned']})
    bad_rows = {}
    for iid, (code, val) in UNCHANGED.items():
        r = data['rows'].get(iid) or {}
        if r.get('e') != code or r.get('v') != val:
            bad_rows[iid] = r
    check(tag, 'A existing furniture effects unchanged (8 reverted + samples)', not bad_rows, bad_rows)
    check(tag, 'A effects 01~30 all still on furniture', data['missing'] == [], data['missing'])
    check(tag, 'A starter_* 12 untouched (no effect)', data['starterChanged'] == [], data['starterChanged'])
    check(tag, "A accessory refund moved 31 -> 35 (no clash with mine 31)",
          data['acc5'] == '35' and '31' not in data['accFx'], {'acc5': data['acc5'], 'accFx': data['accFx']})
    want_buster = {
        'js/furniture-effects.js': 'MineShop1', 'js/myroom.js': 'MineShop1', 'js/i18n-en.js': 'MineShop1',
        'js/mine.js': 'MineFurniFx1', 'js/mine-data.js': 'MineFurniFx1', 'js/game.js': 'MineFurniFx1',
    }
    bad_scripts = []
    for sc in data['scripts']:
        base = sc.split('?')[0]
        if ('v=' + want_buster.get(base, 'MineFurniFx1')) not in sc:
            bad_scripts.append(sc)
    bad_css = [s for s in data['css'] if 'v=MineFurniFx1' not in s]
    check(tag, 'A cache busters on furniture-effects/mine/mine-data/myroom/game/i18n-en + mine/myroom css',
          len(data['scripts']) == 6 and not bad_scripts and len(data['css']) == 2 and not bad_css,
          {'scripts': data['scripts'], 'css': data['css']})

    # ---------- B) 가구 효과 모달: 광산 필터 + 정수형 유닛 ----------
    finfo = modal_info(page)
    check(tag, 'B0 myroom-fx screen open', finfo['screen'] == 'screen-myroom-fx', finfo['screen'])
    check(tag, "B1 filter '광산' exists (mine)",
          any(f['v'] == 'mine' and f['t'] == ('광산' if lang == 'ko' else 'Mine') for f in finfo['filters']),
          finfo['filters'])
    check(tag, 'B1 3 empty slots shown (default)', len(finfo['slots']) == 3 and all(s['empty'] for s in finfo['slots']), finfo['slots'])
    page.click('#fxBody .fx-filter[data-v="mine"]')
    page.wait_for_timeout(280)
    finfo = modal_info(page)
    check(tag, 'B2 광산 filter: 0 cards (no furniture assigned yet) + empty notice',
          len(finfo['cards']) == 0 and any(('이 분류에 담을 가구가 없어요' if lang == 'ko' else 'No furniture in this category.') in e for e in finfo['empty']),
          {'cards': finfo['cards'], 'empty': finfo['empty']})
    if lang == 'en':
        check(tag, 'B2 EN no Hangul in fxBody (mine filter empty)', not any('\uac00' <= ch <= '\ud7a3' for ch in finfo['bodyText']), finfo['bodyText'][:300])
    shot(page, tag + '-B2-modal-mine-filter')

    # 정수형 label/totals/ctx 유닛 검사 (시험용 가구 행을 심은 사본)
    u = page.evaluate(UNIT_FX)
    check(tag, 'B3 unit: label() int 31 = "광산 시작 에너지 +2"', u.get('label31') == '광산 시작 에너지 +2', u.get('label31'))
    check(tag, 'B3 unit: labels 32/33/34 end with %',
          u.get('label32') == '광산 원석 추가 +40%' and u.get('label33') == '무지개 원석 확률 +6%' and u.get('label34') == '광산 유물 확률 +5%',
          {k: u.get(k) for k in ('label32', 'label33', 'label34')})
    s31 = u.get('sum31') or {}
    check(tag, 'B3 unit: totals 31 sums 2+3=5 (int, no %) with text +5',
          s31.get('value') == 5 and s31.get('text') == '광산 시작 에너지 +5' and s31.get('unit') == '' and s31.get('type') == 'int' and s31.get('capped') is False, s31)
    c31 = u.get('cap31') or {}
    check(tag, 'B3 unit: totals 31 cap 15 (2+3+11 -> 15, capped)', c31.get('value') == 15 and c31.get('capped') is True and c31.get('text') == '광산 시작 에너지 +15' and c31.get('cap') == 15, c31)
    c32 = u.get('cap32') or {}
    check(tag, 'B3 unit: totals 32 cap 100 (40+70 -> 100, capped)', c32.get('value') == 100 and c32.get('capped') is True and c32.get('text') == '광산 원석 추가 +100%', c32)
    check(tag, 'B3 unit: ctx value/prob for 31~34 (31 sums 2+3=5)', u.get('ctx31') == 5 and u.get('ctx32') == 40 and u.get('ctx33') == 6 and u.get('ctx34') == 5,
          {k: u.get(k) for k in ('ctx31', 'ctx32', 'ctx33', 'ctx34')})
    check(tag, 'B3 unit: orig FurnitureFX restored after unit test',
          page.evaluate("() => FurnitureFX.ITEM_ROWS.length") == 108, page.evaluate("() => FurnitureFX.ITEM_ROWS.length"))

    # ---------- C) 광산 연동 (모의 합산 → FurnitureFX.current → 준비 화면 → begin) ----------
    MOCK = [
        {'e': '31', 'name': '광산 시작 에너지', 'full': '광산 탐험 시작 에너지 증가', 'icon': '⛏️', 'type': 'int', 'value': 4, 'unit': '', 'text': '광산 시작 에너지 +4', 'cap': 15},
        {'e': '32', 'name': '광산 원석 추가', 'full': '광산 원석 1개 추가 획득 확률', 'icon': '💎', 'type': 'prob', 'value': 8, 'unit': '%', 'text': '광산 원석 추가 +8%', 'cap': 100},
        {'e': '33', 'name': '무지개 원석 확률', 'full': '무지개 원석 등장 확률 증가', 'icon': '🌈', 'type': 'prob', 'value': 10, 'unit': '%', 'text': '무지개 원석 확률 +10%', 'cap': 100},
        {'e': '34', 'name': '광산 유물 확률', 'full': '광산 유물 등장 확률 증가', 'icon': '🏺', 'type': 'prob', 'value': 5, 'unit': '%', 'text': '광산 유물 확률 +5%', 'cap': 100},
    ]
    page.evaluate(STUB_TOTALS, {'items': MOCK})
    cur = page.evaluate("""() => { const c = FurnitureFX.current(); return { s31: c.value('31'), s32: c.prob('32'), s33: c.prob('33'), s34: c.prob('34'), fx31: MineScreen.furnOf().start, fx32: MineScreen.furnOf().ore, fx33: MineScreen.furnOf().rainbow, fx34: MineScreen.furnOf().relic }; }""")
    check(tag, 'C0 mock totals -> FurnitureFX.current() 31/32/33/34 = 4/8/10/5',
          cur == {'s31': 4, 's32': 8, 's33': 10, 's34': 5, 'fx31': 4, 'fx32': 8, 'fx33': 10, 'fx34': 5}, cur)
    # 상한 클램프: 31=20→15, 32=140→100, 33=200→100, 34=250→100
    BIG = [
        {'e': '31', 'name': '광산 시작 에너지', 'icon': '⛏️', 'type': 'int', 'value': 20, 'unit': '', 'text': '', 'cap': 15},
        {'e': '32', 'name': '광산 원석 추가', 'icon': '💎', 'type': 'prob', 'value': 140, 'unit': '%', 'text': '', 'cap': 100},
        {'e': '33', 'name': '무지개 원석 확률', 'icon': '🌈', 'type': 'prob', 'value': 200, 'unit': '%', 'text': '', 'cap': 100},
        {'e': '34', 'name': '광산 유물 확률', 'icon': '🏺', 'type': 'prob', 'value': 250, 'unit': '%', 'text': '', 'cap': 100},
    ]
    page.evaluate(STUB_TOTALS, {'items': BIG})
    clamped = page.evaluate("() => MineScreen.furnOf()")
    check(tag, 'C0 caps clamped: 31 20->15, 32/33/34 ->100', clamped == {'start': 15, 'ore': 100, 'rainbow': 100, 'relic': 100}, clamped)
    # 다시 MOCK 으로
    page.evaluate(STUB_TOTALS, {'items': MOCK})

    open_mine(page)
    pick_party(page, PARTY)
    info = panel_info(page)
    exp_chips = (['광산 시작 에너지 +4', '광산 원석 추가 +8%', '무지개 원석 확률 +10%', '광산 유물 확률 +5%'] if lang == 'ko'
                 else ['Mine start energy +4', 'Bonus mine ore +8%', 'Rainbow ore chance +10%', 'Mine relic chance +5%'])
    furn_chips = [c['text'] for c in info['chips'] if c['furn']]
    check(tag, 'C1 panel shows ✨ 가구 효과 (광산) header',
          any(hd == ('가구 효과 (광산)' if lang == 'ko' else 'Furniture perks (Mine)') for hd in info['heads']), info['heads'])
    check(tag, 'C1 furniture chips (4 effects from mock totals)', furn_chips == exp_chips, info['chips'])
    if lang == 'en':
        check(tag, 'C1 EN no Hangul in #mnBonus', not any('\uac00' <= ch <= '\ud7a3' for ch in (info['bonusText'] or '')), info['bonusText'])
    check(tag, 'C1 party picked (3)', info['party'] == PARTY, info['party'])
    shot(page, tag + '-C1-panel')
    page.click('#mnStart')
    page.wait_for_timeout(700)
    st = begin_state(page)
    check(tag, 'C2 begin: energy = cap = 30 + 4 = 34', st['energy'] == 34 and st['cap'] == 34 and not st['over'], st)
    check(tag, 'C2 S.furn snapshot {4,8,10,5}', st['furn'] == {'start': 4, 'ore': 8, 'rainbow': 10, 'relic': 5}, st['furn'])
    check(tag, 'C2 checkpoint stores furn + energy 34', st['runSaved'] and st['savedFurn'] == st['furn'] and st['savedEnergy'] == 34, st)
    shot(page, tag + '-C2-mine-start')

    # 이어하기 — 새로고침(모의 합산 사라짐) 후에도 저장된 S.furn · 에너지 복원
    page.reload(wait_until='load')
    page.wait_for_timeout(950)
    page.evaluate(CLEAR)
    page.evaluate("() => { ClawTown.game.showScreen('mine'); }")
    page.wait_for_timeout(800)
    page.evaluate(CLEAR)
    st2 = page.evaluate("""() => { const S = MineScreen.state; return {
      energy: S.energy, cap: S.cap, furn: Object.assign({}, S.furn), over: S.over,
      savedFurn: (JSON.parse(localStorage.getItem('claw.mine.run.v7:guest') || 'null') || {}).furn }; }""")
    check(tag, 'C3 restore keeps furn snapshot {4,8,10,5} + energy 34',
          st2['furn'] == {'start': 4, 'ore': 8, 'rainbow': 10, 'relic': 5} and st2['energy'] == 34 and st2['cap'] == 34, st2)
    # 예전 세이브(furn 없음) 이어하기 → 0으로
    legacy = page.evaluate("""() => {
      const k = 'claw.mine.run.v7:guest';
      const d = JSON.parse(localStorage.getItem(k)); delete d.furn;
      localStorage.setItem(k, JSON.stringify(d));
      return true;
    }""")
    page.reload(wait_until='load')
    page.wait_for_timeout(950)
    page.evaluate(CLEAR)
    page.evaluate("() => { ClawTown.game.showScreen('mine'); }")
    page.wait_for_timeout(800)
    old = page.evaluate("() => Object.assign({}, MineScreen.state.furn)")
    check(tag, 'C3 legacy save without furn -> S.furn zeros', old == {'start': 0, 'ore': 0, 'rainbow': 0, 'relic': 0}, old)
    # 광산 가구가 없을 때(모의 합산 해제) — 칩 없음 · 시작 에너지 30
    page.evaluate(UNSTUB_TOTALS)
    clear_run(page)
    open_mine(page, reload=True)
    pick_party(page, PARTY)
    info0 = panel_info(page)
    check(tag, 'C4 no furniture effects -> no 가구 효과 (광산) header/chips',
          not any(c['furn'] for c in info0['chips']) and not any('가구 효과 (광산)' in hd or 'Furniture perks (Mine)' in hd for hd in info0['heads']), {'heads': info0['heads'], 'chips': info0['chips']})
    page.click('#mnStart')
    page.wait_for_timeout(700)
    st0 = begin_state(page)
    check(tag, 'C4 begin without furniture effects: energy 30, furn zeros',
          st0['energy'] == 30 and st0['cap'] == 30 and st0['furn'] == {'start': 0, 'ore': 0, 'rainbow': 0, 'relic': 0}, st0)
    clear_run(page)

    # ---------- D) 실제 광산 동작 (시드 고정) ----------
    j = 5
    seeds = page.evaluate(FIND_SEEDS, {'j': j})
    check(tag, 'D0 seeds found', all(seeds.get(k) is not None for k in ['s40', 's25', 's12', 's70', 's95', 'r45', 'r10', 'r98']), seeds)

    # --- 32 원석 추가 (원석 블록 t3) ---
    def ore(seed, ring, f_ore):
        page.evaluate(SETUP, {'seed': seed, 'j': j, 'tile': 3, 'ring': ring, 'furn': {'ore': f_ore}})
        return page.evaluate(TRIAL, {'i': 3, 'j': j})

    r = ore(seeds['s70'], 0, 0); check(tag, 'D1 ore: no ring/no furn · r90~0.7 -> 1 ore', r.get('loot') == 1, r)
    r = ore(seeds['s25'], 0, 0); check(tag, 'D1 ore: no furn · r90~0.25 -> 1 ore', r.get('loot') == 1, r)
    r = ore(seeds['s25'], 0, 30); check(tag, 'D1 ore: furn 30% · r90~0.25 -> 2 ore', r.get('loot') == 2, r)
    r = ore(seeds['s40'], 0, 30); check(tag, 'D1 ore: furn 30% only · r90~0.4 -> 1 ore (fail)', r.get('loot') == 1, r)
    r = ore(seeds['s40'], 20, 0); check(tag, 'D1 ore: ring 20% only · r90~0.4 -> 1 ore (fail)', r.get('loot') == 1, r)
    r = ore(seeds['s40'], 20, 30); check(tag, 'D1 ore: ring 20 + furn 30 = 50% · r90~0.4 -> 2 ore (summed)', r.get('loot') == 2, r)
    r = ore(seeds['s12'], 20, 0); check(tag, 'D1 ore: ring 20% · r90~0.12 -> 2 ore', r.get('loot') == 2, r)
    r = ore(seeds['s95'], 90, 0); check(tag, 'D1 ore: ring 90% alone · r90~0.95 -> 1 ore', r.get('loot') == 1, r)
    r = ore(seeds['s95'], 90, 30); check(tag, 'D1 ore: ring 90 + furn 30 capped 100% · r90~0.95 -> 2 ore', r.get('loot') == 2, r)
    r = ore(seeds['s25'], 0, 100); check(tag, 'D1 ore: furn 100% · r90~0.25 -> 2 ore', r.get('loot') == 2, r)
    # 무지개 원석 타일(t9)에서도 같은 판정
    page.evaluate(SETUP, {'seed': seeds['s40'], 'j': j, 'tile': 9, 'ring': 20, 'furn': {'ore': 30}})
    r = page.evaluate(TRIAL, {'i': 3, 'j': j})
    check(tag, 'D1 ore t9: ring 20 + furn 30 -> 2 ore + 1 rainbow', r.get('loot') == 2 and r.get('rare') == 1, r)

    # --- 34 유물 확률 (유물 칸 t14) ---
    def relic(seed, f_relic):
        page.evaluate(SETUP, {'seed': seed, 'j': j, 'tile': 14, 'ring': 0, 'furn': {'relic': f_relic}})
        return page.evaluate(TRIAL, {'i': 3, 'j': j})

    r = relic(seeds['r10'], 0); check(tag, 'D2 relic: base 30% · r9~0.1 -> relic +1, loot 0', r.get('relic') == 1 and r.get('loot') == 0, r)
    r = relic(seeds['r45'], 0); check(tag, 'D2 relic: base 30% · r9~0.45 -> no relic, loot 2', r.get('relic') == 0 and r.get('loot') == 2, r)
    r = relic(seeds['r45'], 40); check(tag, 'D2 relic: furn 40% (30+40=70) · r9~0.45 -> relic +1', r.get('relic') == 1 and r.get('loot') == 0, r)
    r = relic(seeds['r98'], 40); check(tag, 'D2 relic: furn 40% · r9~0.98 -> no relic, loot 2', r.get('relic') == 0 and r.get('loot') == 2, r)
    r = relic(seeds['r98'], 100); check(tag, 'D2 relic: furn 100% capped 1 · r9~0.98 -> relic +1', r.get('relic') == 1, r)

    # --- 33 무지개 원석 확률 (줄 생성 전환) ---
    jr = 5
    rb = page.evaluate(FIND_RAINBOW, {'j': jr})
    check(tag, 'D3 rainbow seeds found (low·mid·hi)', all(rb.get(k) for k in ['low', 'mid', 'hi']), rb)
    if all(rb.get(k) for k in ['low', 'mid', 'hi']):
        mid, hi, low = rb['mid'], rb['hi'], rb['low']
        a = page.evaluate(RAIN_CHECK, {'seed': mid['seed'], 'j': jr, 'i': mid['i'], 'furn': {'rainbow': 0}})
        check(tag, 'D3 rainbow: base · r4~%.2f (> base 2%%) -> stays ore tile (3)' % mid['r4'], a['tile'] == 3, {'tile': a['tile'], 'row': a['row']})
        a = page.evaluate(RAIN_CHECK, {'seed': mid['seed'], 'j': jr, 'i': mid['i'], 'furn': {'rainbow': 50}})
        check(tag, 'D3 rainbow: furn 50%% · r4~%.2f -> rainbow tile (9)' % mid['r4'], a['tile'] == 9, {'tile': a['tile'], 'row': a['row']})
        a = page.evaluate(RAIN_CHECK, {'seed': low['seed'], 'j': jr, 'i': low['i'], 'furn': {'rainbow': 0}})
        check(tag, 'D3 rainbow: base · r4~%.3f (< 2%%) -> rainbow tile (9) even without furniture' % low['r4'], a['tile'] == 9, {'tile': a['tile'], 'row': a['row']})
        a = page.evaluate(RAIN_CHECK, {'seed': mid['seed'], 'j': jr, 'i': mid['i'], 'furn': {'rainbow': 100}})
        check(tag, 'D3 rainbow: furn 100% -> rainbow tile (9)', a['tile'] == 9, {'tile': a['tile']})
        a = page.evaluate(RAIN_CHECK, {'seed': mid['seed'], 'j': jr, 'i': mid['i'], 'talent11': True, 'furn': {'rainbow': 0}})
        check(tag, 'D3 rainbow: talent 11 only (14%%) · r4~%.2f -> stays ore tile (3)' % mid['r4'], a['tile'] == 3, {'tile': a['tile']})
        a = page.evaluate(RAIN_CHECK, {'seed': mid['seed'], 'j': jr, 'i': mid['i'], 'talent11': True, 'furn': {'rainbow': 50}})
        check(tag, 'D3 rainbow: talent 11 + furn 50%% (14+50=64%%) · r4~%.2f -> rainbow tile (9)' % mid['r4'], a['tile'] == 9, {'tile': a['tile']})
        a = page.evaluate(RAIN_CHECK, {'seed': hi['seed'], 'j': jr, 'i': hi['i'], 'furn': {'rainbow': 0}})
        check(tag, 'D3 rainbow: base · r4~%.2f -> stays ore tile (3)' % hi['r4'], a['tile'] == 3, {'tile': a['tile']})
        a = page.evaluate(RAIN_CHECK, {'seed': hi['seed'], 'j': jr, 'i': hi['i'], 'furn': {'rainbow': 80}})
        check(tag, 'D3 rainbow: furn 80%% (2+80=82%%) · r4~%.2f -> rainbow tile (9)' % hi['r4'], a['tile'] == 9, {'tile': a['tile']})

    # ---------- E) 영어 사전 ----------
    if lang == 'en':
        tr = page.evaluate("""() => {
          const keys = ['광산 시작 에너지', '광산 탐험 시작 에너지 증가', '광산 원석 추가', '광산 원석 1개 추가 획득 확률',
            '무지개 원석 확률', '무지개 원석 등장 확률 증가', '광산 유물 확률', '광산 유물 등장 확률 증가',
            '광산 시작 에너지 +3', '광산 원석 추가 +8%', '무지개 원석 확률 +6%', '광산 유물 확률 +5%',
            '가구 효과 (광산)', '광산'];
          const out = {}; keys.forEach(k => out[k] = I18n.t(k)); return out;
        }""")
        exp = {
            '광산 시작 에너지': 'Mine start energy', '광산 탐험 시작 에너지 증가': 'Increases mine expedition start energy',
            '광산 원석 추가': 'Bonus mine ore', '광산 원석 1개 추가 획득 확률': 'Chance of 1 extra ore in the mine',
            '무지개 원석 확률': 'Rainbow ore chance', '무지개 원석 등장 확률 증가': 'Increases rainbow ore appearance chance',
            '광산 유물 확률': 'Mine relic chance', '광산 유물 등장 확률 증가': 'Increases relic appearance chance in the mine',
            '광산 시작 에너지 +3': 'Mine start energy +3', '광산 원석 추가 +8%': 'Bonus mine ore +8%',
            '무지개 원석 확률 +6%': 'Rainbow ore chance +6%', '광산 유물 확률 +5%': 'Mine relic chance +5%',
            '가구 효과 (광산)': 'Furniture perks (Mine)', '광산': 'Mine',
        }
        bad = {k: tr.get(k) for k, v in exp.items() if tr.get(k) != v}
        check(tag, 'E1 EN dictionary: mine effect names·full·patterns·filter', not bad, bad)

    # ---------- F) 화면 건강 = 실제 광산 화면으로 복귀 ----------
    clear_run(page)
    open_mine(page, reload=True)
    h = page_health(page, '#mnPanel')
    check(tag, 'F1 mine panel images ok', not h['broken'] and h['imgCount'] > 0, h)
    check(tag, 'F2 mine panel no horizontal overflow', h['docOverflow'] == 0 and h['bodyOverflow'] == 0 and h['dlgOverflow'] == 0, h)
    shot(page, tag + '-F-panel')
    check(tag, 'F3 console errors 0', not console_errs, console_errs[:5])
    check(tag, 'F4 page errors 0', not page_errs, page_errs[:5])
    check(tag, 'F5 failed requests / >=400 responses 0', not req_fails, req_fails[:5])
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
report = {'mode': 'live' if LIVE else 'local', 'total': len(checks), 'pass': len(checks) - len(fails),
          'fail': len(fails), 'checks': [{'tag': t, 'name': n, 'ok': ok, 'detail': d} for t, n, ok, d in checks]}
with open(os.path.join(OUT, 'report.json'), 'w') as f:
    json.dump(report, f, ensure_ascii=False, indent=1)
print('\nSUMMARY %d/%d PASS · FAIL %d' % (len(checks) - len(fails), len(checks), len(fails)))
for tag, name, ok, detail in fails:
    print('  FAIL [%s] %s :: %s' % (tag, name, json.dumps(detail, ensure_ascii=False)[:400]))
sys.exit(0 if not fails else 1)
