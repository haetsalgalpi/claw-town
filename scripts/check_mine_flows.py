"""새싹 광산 — 정산 · 프리셋 적용 · 화면 이동 · 다크 테마 로컬 검수"""
import os, json, threading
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

SEED = """() => {
  const got = {}; ['mainecoon','ragdoll','abyssinian','siamese','tuxedo','cheesetabby','calico_orig'].forEach(d => got[d]=1);
  localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify({
    coins: 1000, tickets: 0, got, found: Object.assign({}, got), machine:'a1', theme:'light',
    residentTour:{owner:'guest',index:99,done:true,skipped:true,skipGifts:true},
    workshopTour:{owner:'guest',index:99,skipped:true,granted:true},
    workshop:{revision:3,stock:{cotton:500,thread:400,cloth:300,gem:10,piece:5},plans:{},locked:{},crafted:{},gift:-1},
    mine:{ore:60,rainbow:4,items:[{uid:1,t:0,lv:2,owner:'mainecoon'},{uid:2,t:1,lv:0,owner:null}],sets:[null,null,null],next:3,best:12,relic:1,first25:false,lastRun:''},
    mailbox:{coinCredits:0,ticketCredits:0}, mailTitles:{}, vouchers:{}, mute:true, bgm:false, version:1,
    garden: {beds:[], can:null, dex:{}}
  }));
  localStorage.setItem('claw_town_orig_v1:myroom', JSON.stringify({
    v:1, layout:{}, owned:{}, partner:null, granted:true, welcome:true,
    effectSlots:[null,null,null], unlockedEffectSlots:3,
    plush:{ main_display:['mainecoon','ragdoll','abyssinian',null,null,null], special_display:['calico_orig'] }
  }));
}"""

errors = []
with sync_playwright() as pw:
    b = pw.chromium.launch()
    page = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    page.set_extra_http_headers({'Cache-Control': 'no-cache', 'Pragma': 'no-cache'})
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
    failed = []
    page.on('response', lambda r: failed.append('%s %s' % (r.status, r.url)) if r.status >= 400 else None)

    page.goto(BASE, wait_until='networkidle')
    page.evaluate(SEED)
    page.reload(wait_until='networkidle')
    page.wait_for_timeout(800)
    page.evaluate("() => { try{ClawTown.game.closeDailyBanner()}catch(e){} document.querySelectorAll('.modal.on').forEach(m=>{m.classList.remove('on');m.setAttribute('aria-hidden','true');}); }")

    # 1) 광산 → 편성 → 탐험 → 정산
    page.evaluate("ClawTown.game.showScreen('mine')")
    page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(OUT, '20-mine-open.png'))
    page.click('#mnStart')
    page.wait_for_timeout(600)
    for _ in range(8):
        y = page.evaluate("() => MineScreen.state.y")
        down = page.query_selector('#mnBoard .mn-cell.near[data-j="%d"]' % (y + 1))
        near = page.query_selector_all('#mnBoard .mn-cell.near')
        cell = down or (near[0] if near else None)
        if not cell:
            break
        cell.click()
        page.wait_for_timeout(320)
        if page.query_selector('#mnRest[open]'):
            page.wait_for_selector('#mnRestGuard.ready #mnRestGo', timeout=4000)
            page.click('#mnRestGo')
            page.wait_for_selector('#mnRestPick.ready .mn-boost', timeout=4000)
            page.wait_for_timeout(60)
            if page.query_selector('#mnRest .mn-boost'):
                page.click('#mnRest .mn-boost')
                page.wait_for_timeout(420)
    page.screenshot(path=os.path.join(OUT, '21-mine-run.png'))
    before = page.evaluate("() => ({ore: ClawTown.game.state.mine.ore, rainbow: ClawTown.game.state.mine.rainbow, coins: ClawTown.game.state.coins, loot: MineScreen.state.loot, rare: MineScreen.state.rare, deep: MineScreen.state.deep, y: MineScreen.state.y})")
    # 정산
    page.click('#mnPartyBtn')
    page.wait_for_timeout(400)
    page.once('dialog', lambda d: d.accept())
    page.click('#mnSettle')
    page.wait_for_timeout(900)
    page.screenshot(path=os.path.join(OUT, '22-mine-settled.png'))
    after = page.evaluate("() => ({ore: ClawTown.game.state.mine.ore, rainbow: ClawTown.game.state.mine.rainbow, coins: ClawTown.game.state.coins, best: ClawTown.game.state.mine.best, lastRun: ClawTown.game.state.mine.lastRun})")
    print('SETTLE', json.dumps({'before': before, 'after': after}, ensure_ascii=False))

    # 2) 마이룸 프리셋 — 저장 후 값 바꾸고 '전체' 적용
    page.evaluate("ClawTown.game.showScreen('myroom-fx')")
    page.wait_for_timeout(600)
    page.click('[data-mr="preset-save"][data-i="1"]')
    page.wait_for_timeout(400)
    saved_plush = page.evaluate("() => JSON.stringify(ClawTown.game.state.mine.sets[1].room.plush)")
    # 방을 비운 뒤 되돌리기
    page.evaluate("() => { MyRoom.state.plush = {}; MyRoom.render('myroom'); }")
    page.wait_for_timeout(400)
    page.evaluate("ClawTown.game.showScreen('myroom-fx')")
    page.wait_for_timeout(400)
    page.click('[data-mr="preset-apply"][data-i="1"][data-part="all"]')
    page.wait_for_timeout(700)
    restored = page.evaluate("() => JSON.stringify(MyRoom.state.plush)")
    print('PRESET', json.dumps({'saved': saved_plush, 'restored': restored, 'same': json.loads(saved_plush) == json.loads(restored)}, ensure_ascii=False))
    page.screenshot(path=os.path.join(OUT, '23-preset-applied.png'))

    # 3) 광산 → 공방·장신구 이동
    page.evaluate("ClawTown.game.showScreen('mine')")
    page.wait_for_timeout(600)
    if not page.evaluate("() => document.getElementById('mnPanel').open"):
        page.click('#mnPartyBtn')
        page.wait_for_timeout(300)
    page.click('#mnForge')
    page.wait_for_timeout(1200)
    for _ in range(4):
        skip = page.query_selector('#residentTour:not([hidden]) .rt-skip')
        if not skip:
            break
        skip.click()
        page.wait_for_timeout(400)
    nav = page.evaluate("() => ({screen: document.querySelector('.screen.active')?.id, title: document.querySelector('#bench header strong')?.textContent, acc: !!document.querySelector('.acc-card, .acc-row')})")
    print('NAV', json.dumps(nav, ensure_ascii=False))
    page.screenshot(path=os.path.join(OUT, '24-forge-from-mine.png'))

    # 4) 공방 → 새싹 광산
    page.click('.ws-acc-mine')
    page.wait_for_timeout(800)
    print('BACK', json.dumps(page.evaluate("() => document.querySelector('.screen.active')?.id"), ensure_ascii=False))

    # 5) 다크 테마
    page.evaluate("() => ClawTown.game.setTheme('dark')")
    page.evaluate("ClawTown.game.showScreen('mine')")
    page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(OUT, '25-mine-dark.png'))
    page.evaluate("ClawTown.game.showScreen('myroom-fx')")
    page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(OUT, '26-fx-dark.png'))

    # 6) 생활 효과 실연동 — 진열대 인형이 낀 장신구만 켜지는지
    page.evaluate("() => ClawTown.game.setTheme('light')")
    effect = page.evaluate("""() => {
      const FX = FurnitureFX;
      const mine = ClawTown.game.state.mine;
      const out = {};
      // 루비 반지(01) + 에메랄드 브로치(12) + 진주 목걸이(02) + 오팔(15) + 분홍수정(31) + 황수정(03)
      mine.items = [
        {uid:11,t:0,lv:5,owner:'mainecoon'},   // 알바 수익
        {uid:12,t:1,lv:5,owner:'ragdoll'},     // 정원 수확
        {uid:13,t:2,lv:5,owner:'abyssinian'},  // 판매가
        {uid:14,t:3,lv:5,owner:'siamese'},     // 알바 2배
        {uid:15,t:4,lv:5,owner:'tuxedo'},      // 공방 교환 추가
        {uid:16,t:5,lv:5,owner:'cheesetabby'}  // 1코인 환급
      ];
      MyRoom.state.plush = {main_display:['mainecoon','ragdoll','abyssinian',null,null,null], special_display:['calico_orig']};
      let c = FX.current();
      out.onDisplay = {p01:c.up('01'), p12:c.up('12'), p03:c.up('03'), p02:c.prob('02'), p15:c.prob('15'), p31:c.prob('31')};
      out.jobPay = c.jobPay(100);
      out.labelOn = c.fxLabel('01');
      // 진열대에서 인형을 빼면 꺼진다
      MyRoom.state.plush = {main_display:[null,null,null,null,null,null], special_display:[null]};
      c = FX.current();
      out.offDisplay = {p01:c.up('01'), p12:c.up('12'), p03:c.up('03'), p02:c.prob('02'), p15:c.prob('15'), p31:c.prob('31')};
      out.labelOff = c.fxLabel('01');
      return out;
    }""")
    print('EFFECT', json.dumps(effect, ensure_ascii=False))

    print('ERRORS', json.dumps(errors, ensure_ascii=False))
    print('FAILED', json.dumps(failed[:8], ensure_ascii=False))
    b.close()
srv.shutdown()
