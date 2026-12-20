"""새싹 광산 · 장신구 공방 · 마이룸 프리셋 — 로컬 검수 (390x844)"""
import os, json, threading, sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

ROOT = '/workspace/repos/claw-town'
OUT = os.path.join(ROOT, 'screenshots/mine_v1/local')
os.makedirs(OUT, exist_ok=True)


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = ThreadingHTTPServer(('127.0.0.1', 0), partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

DOLLS = ['mainecoon', 'ragdoll', 'abyssinian', 'siamese', 'tuxedo', 'cheesetabby',
         'calico_orig', 'redpanda', 'quokka', 'melon_frog', 'star_ghost', 'cloud_sheep']

SEED = """
(function(){
  const dolls = %s;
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
    mine: { ore: 320, rainbow: 18, items: [], sets: [null, null, null], next: 1,
      best: 0, relic: 0, first25: false, lastRun: '' },
    workshop: { revision: 7, stock: { cotton: 1800, thread: 1500, cloth: 1200, button: 40, wood: 10, fabric: 8,
      paint: 6, parts: 5, gem: 24, piece: 12 },
      plans: {}, locked: {}, crafted: {}, gift: -1 }
  };
  localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(profile));
  const myroom = {
    v: 1, layout: {}, owned: {}, partner: null, granted: true, welcome: true,
    effectSlots: [null, null, null], unlockedEffectSlots: 3,
    plush: { main_display: ['mainecoon','ragdoll','abyssinian','siamese','tuxedo','cheesetabby'],
             special_display: ['calico_orig'] }
  };
  localStorage.setItem('claw_town_orig_v1:myroom', JSON.stringify(myroom));
  localStorage.removeItem('claw_town_orig_v1:account');
})();
""" % json.dumps(DOLLS)

errors = []


def log_err(kind, text):
    errors.append('[%s] %s' % (kind, text))


with sync_playwright() as pw:
    b = pw.chromium.launch()
    page = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    page.set_extra_http_headers({'Cache-Control': 'no-cache', 'Pragma': 'no-cache'})
    page.on('console', lambda m: log_err('console', m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: log_err('pageerror', str(e)))
    failed = []
    page.on('response', lambda r: failed.append('%s %s' % (r.status, r.url)) if r.status >= 400 else None)

    page.goto(BASE, wait_until='networkidle')
    page.evaluate(SEED)
    page.reload(wait_until='networkidle')
    page.wait_for_timeout(900)
    page.evaluate("""() => {
      try { ClawTown.game.closeDailyBanner && ClawTown.game.closeDailyBanner(); } catch(e){}
      document.querySelectorAll('.modal.on').forEach(m => { m.classList.remove('on'); m.setAttribute('aria-hidden','true'); });
    }""")
    page.wait_for_timeout(400)
    page.screenshot(path=os.path.join(OUT, '00-boot.png'))

    # ---- 마이룸 ----
    page.evaluate("ClawTown.game.showScreen('myroom')")
    page.wait_for_timeout(900)
    page.screenshot(path=os.path.join(OUT, '01-myroom.png'))
    geo = page.evaluate("""() => {
      const box = el => { if(!el) return null; const r = el.getBoundingClientRect();
        return {x:+r.x.toFixed(1), y:+r.y.toFixed(1), r:+r.right.toFixed(1), b:+r.bottom.toFixed(1), w:+r.width.toFixed(1), h:+r.height.toFixed(1)}; };
      const area = (a,b) => { if(!a||!b) return 0; const w=Math.min(a.r,b.r)-Math.max(a.x,b.x), h=Math.min(a.b,b.b)-Math.max(a.y,b.y); return (w>0&&h>0)? +(w*h).toFixed(1):0; };
      const mine = box(document.querySelector('.mr-mine-entry'));
      const garden = box(document.querySelector('.mr-garden-entry'));
      const quick = box(document.querySelector('#screen-myroom .quick-menu'));
      const name = box(document.querySelector('#screen-myroom .room-name'));
      const dock = box(document.querySelector('.game-dock'));
      const img = document.querySelector('.mr-mine-entry img');
      return { vp:{w:innerWidth,h:innerHeight}, mine, garden, quick, name, dock,
        overlapQuick: area(mine,quick), overlapGarden: area(mine,garden), overlapName: area(mine,name),
        img: img ? {src:img.currentSrc.split('/').slice(-2).join('/'), natural:[img.naturalWidth,img.naturalHeight], complete:img.complete} : null };
    }""")
    print('MYROOM', json.dumps(geo, ensure_ascii=False))

    # ---- 광산 ----
    page.click('.mr-mine-entry')
    page.wait_for_timeout(900)
    page.screenshot(path=os.path.join(OUT, '02-mine-party.png'))
    party = page.evaluate("""() => {
      const p = document.getElementById('mnPanel');
      const slots = [...document.querySelectorAll('#mnSlots .mn-slot')].map(s => s.className + ':' + s.textContent.trim().slice(0,14));
      const cards = [...document.querySelectorAll('#mnPick .mn-card')].slice(0,4).map(c => c.textContent.trim().slice(0,20));
      const chips = [...document.querySelectorAll('#mnChips .mn-chipbtn')].map(c => c.textContent.trim());
      const start = document.getElementById('mnStart');
      return { open:p.open, slots, cards, chipCount:chips.length, startDisabled:start.disabled,
        pickH: document.getElementById('mnPick').clientHeight,
        scrollable: document.getElementById('mnPick').scrollHeight > document.getElementById('mnPick').clientHeight };
    }""")
    print('PARTY', json.dumps(party, ensure_ascii=False))

    page.click('#mnStart')
    page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(OUT, '03-mine-board.png'))
    board = page.evaluate("""() => {
      const b = document.getElementById('mnBoard');
      const r = b.getBoundingClientRect();
      const cells = [...b.querySelectorAll('.mn-cell')];
      const near = cells.filter(c => c.classList.contains('near'));
      const vp = {w:innerWidth,h:innerHeight};
      const foot = document.querySelector('.mn-foot').getBoundingClientRect();
      const team = document.getElementById('mnTeam').getBoundingClientRect();
      return { board:{x:+r.x.toFixed(1),y:+r.y.toFixed(1),w:+r.width.toFixed(1),h:+r.height.toFixed(1)},
        cells:cells.length, near:near.length, docOverflow: document.documentElement.scrollHeight - innerHeight,
        boardBottom:+r.bottom.toFixed(1), teamTop:+team.y.toFixed(1), footBottom:+foot.bottom.toFixed(1), vp};
    }""")
    print('BOARD', json.dumps(board, ensure_ascii=False))

    # 몇 칸 이동
    for _ in range(3):
        near = page.query_selector_all('#mnBoard .mn-cell.near')
        if not near:
            break
        near[0].click()
        page.wait_for_timeout(350)
    page.screenshot(path=os.path.join(OUT, '04-mine-moved.png'))

    # 쉼터(강화) — 게이트를 앞당겨 확인
    page.evaluate("MineScreen.state.gate = MineScreen.state.deep;")
    near = page.query_selector_all('#mnBoard .mn-cell.near')
    if near:
        near[0].click()
        page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(OUT, '05-mine-camp.png'))
    camp = page.evaluate("() => ({open: document.getElementById('mnRest').open, cards: document.querySelectorAll('#mnCards .mn-boost').length, stage: MineScreen.restStage()})")
    print('CAMP', json.dumps(camp, ensure_ascii=False))
    if camp['open']:
        page.wait_for_selector('#mnRestGuard.ready #mnRestGo', timeout=4000)
        page.click('#mnRestGo')
        page.wait_for_selector('#mnRestPick.ready .mn-boost', timeout=4000)
        page.wait_for_timeout(60)
        page.click('#mnCards .mn-boost')
        page.wait_for_timeout(600)
        page.screenshot(path=os.path.join(OUT, '06-mine-after-camp.png'))

    # 안내
    page.click('#mnHelp')
    page.wait_for_timeout(500)
    page.screenshot(path=os.path.join(OUT, '07-mine-guide.png'))
    page.click('#mnGuideClose')
    page.wait_for_timeout(300)

    # ---- 공방 장신구 ----
    page.evaluate("WorkshopMine.open()")
    page.wait_for_timeout(1200)
    for _ in range(4):
        skip = page.query_selector('#residentTour:not([hidden]) .rt-skip')
        if not skip:
            break
        skip.click()
        page.wait_for_timeout(400)
    page.screenshot(path=os.path.join(OUT, '08-workshop-acc-make.png'))
    acc = page.evaluate("""() => {
      const cards = document.querySelectorAll('.acc-card').length;
      const btns = [...document.querySelectorAll('[data-acc-craft]')].map(b => b.disabled);
      const mineBtn = !!document.querySelector('.ws-acc-mine');
      const selects = document.querySelectorAll('#screen-workshop select').length;
      return {cards, enabled:btns.filter(x=>!x).length, mineBtn, selects};
    }""")
    print('ACC', json.dumps(acc, ensure_ascii=False))

    print('STOCK', json.dumps(page.evaluate("() => ({stock: MineLink.stockOf(), mine: ClawTown.game.state.mine, wsStock: ClawTown.game.state.workshop && ClawTown.game.state.workshop.stock})"), ensure_ascii=False)[:600])
    page.click('[data-acc-craft="0"]')
    page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(OUT, '09-workshop-acc-equip.png'))
    equipped = page.evaluate("""() => {
      const rows = document.querySelectorAll('.acc-row').length;
      const dolls = document.querySelectorAll('.acc-doll').length;
      const on = document.querySelector('[data-acc-on]');
      const up = document.querySelector('[data-acc-up]');
      return {rows, dolls, hasOn: !!on, hasUp: !!up, tab: document.querySelector('.acc-tab.on')?.textContent};
    }""")
    print('ACC2', json.dumps(equipped, ensure_ascii=False))
    if page.query_selector('[data-acc-on]'):
        page.click('[data-acc-on]')
        page.wait_for_timeout(600)
        page.screenshot(path=os.path.join(OUT, '10-workshop-acc-worn.png'))
    if page.query_selector('[data-acc-up]'):
        page.click('[data-acc-up]')
        page.wait_for_timeout(500)
        page.screenshot(path=os.path.join(OUT, '11-workshop-acc-upgraded.png'))

    row = page.evaluate("""() => {
      const r = document.querySelector('.acc-row'); const a = document.querySelector('.acc-row-acts');
      if(!r) return null;
      const rs = getComputedStyle(r), cs = getComputedStyle(a);
      return {row: rs.display, cols: rs.gridTemplateColumns, acts: cs.display, gridCol: cs.gridColumn,
        rowH: r.getBoundingClientRect().height, actsH: a.getBoundingClientRect().height};
    }""")
    print('ROW', json.dumps(row, ensure_ascii=False))

    # ---- 마이룸 가구 효과 (프리셋) ----
    page.evaluate("ClawTown.game.showScreen('myroom-fx')")
    page.wait_for_timeout(900)
    page.screenshot(path=os.path.join(OUT, '12-fx-presets.png'))
    fx = page.evaluate("""() => {
      const sets = document.querySelectorAll('.mp-set').length;
      const chips = [...document.querySelectorAll('.mp-chip')].map(c=>c.textContent.trim());
      const worn = [...document.querySelectorAll('.mp-worn li')].map(c=>c.textContent.trim());
      return {sets, chips, worn};
    }""")
    print('FX', json.dumps(fx, ensure_ascii=False))
    page.click('[data-mr="preset-save"][data-i="0"]')
    page.wait_for_timeout(500)
    page.screenshot(path=os.path.join(OUT, '13-fx-preset-saved.png'))
    saved = page.evaluate("() => ({cards: [...document.querySelectorAll('.mp-set')].map(c=>c.textContent.replace(/\\s+/g,' ').trim().slice(0,46))})")
    print('SAVED', json.dumps(saved, ensure_ascii=False))

    # 저장값 확인
    store = page.evaluate("""() => {
      const p = JSON.parse(localStorage.getItem('claw_town_orig_v1:profile'));
      return {coins:p.coins, stock:p.workshop.stock, mine:p.mine};
    }""")
    print('STORE', json.dumps(store, ensure_ascii=False)[:1200])

    print('ERRORS', json.dumps(errors, ensure_ascii=False))
    print('FAILED', json.dumps(failed[:10], ensure_ascii=False))
    b.close()
srv.shutdown()
