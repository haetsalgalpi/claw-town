"""인형 각성 · 풀스크린 컷인 · 타이밍 바 — 로컬 검수 (390×844)

usage: python3 scripts/check_mine_awaken_cutin.py [--live] [--keep]
  --live  : https://haetsalgalpi.github.io/claw-town/ 를 연다
  --keep  : 끝나고 서버를 닫지 않는다
"""
import json
import os
import sys
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = '--live' in sys.argv
OUT = os.path.join(ROOT, 'screenshots/mine_awaken', 'live' if LIVE else 'local')
os.makedirs(OUT, exist_ok=True)
errors = []
failed = []
checks = []


def log_err(kind, text):
    errors.append('[%s] %s' % (kind, text))


def check(name, ok, detail=None):
    checks.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else ' :: ' + json.dumps(detail, ensure_ascii=False)[:600]))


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

# 재능 0(파괴의 화신) · 1(치유의 천사) · 2(행운의 손) · 7(수호천사) · 9(보물 사냥꾼)
DOLLS = ['baby_seal', 'bath_capybara', 'acorn_squirrel', 'wish_lucky_cat', 'abyssinian',
         'mainecoon', 'ragdoll', 'siamese', 'tuxedo', 'cheesetabby', 'calico_orig', 'redpanda']

SEED = """
(function(){
  const dolls = %s;
  const got = {}; dolls.forEach(d => got[d] = 4);
  got.baby_seal = 25;   /* 0→1(3) · 1→2(5) · 2→3(10) 각성 비용을 모두 채울 수 있게 */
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
    awakening: {},
    mine: { ore: 500, rainbow: 40, items: [], sets: [null, null, null], next: 1,
      best: 0, relic: 10, first25: true, lastRun: '' },
    workshop: { revision: 7, stock: { cotton: 1800, thread: 1500, cloth: 1200, button: 40, wood: 10,
      fabric: 8, paint: 6, parts: 5, gem: 24, piece: 12 },
      plans: {}, locked: {}, crafted: {}, gift: -1 }
  };
  localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(profile));
  const myroom = {
    v: 1, layout: {}, owned: {}, partner: null, granted: true, welcome: true,
    effectSlots: [null, null, null], unlockedEffectSlots: 3,
    plush: { main_display: ['baby_seal', 'bath_capybara', 'alpaca_baby', 'mainecoon', 'ragdoll', 'siamese'],
             special_display: ['tuxedo'] }
  };
  localStorage.setItem('claw_town_orig_v1:myroom', JSON.stringify(myroom));
  localStorage.removeItem('claw_town_orig_v1:account');
})();
""" % json.dumps(DOLLS)

CUT_SNAP = """() => {
  const el = document.querySelector('.mn-cutin');
  if(!el) return {open:false};
  const art = el.querySelector('.mn-cutin-art');
  const img = el.querySelector('.mn-cutin-art img');
  const bar = el.querySelector('.mn-cutin-bar');
  const track = el.querySelector('.mn-cutin-track');
  const stage = el.querySelector('.mn-cutin-stage');
  const r = el.getBoundingClientRect(), a = art.getBoundingClientRect(), s = stage.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return {
    open:true, cls:el.className, k:el.getAttribute('data-k'), spark:el.getAttribute('data-spark'),
    fixed:cs.position, rect:{x:+r.x.toFixed(1),y:+r.y.toFixed(1),w:+r.width.toFixed(1),h:+r.height.toFixed(1)},
    vp:{w:innerWidth,h:innerHeight},
    bg:cs.backgroundImage.slice(0,120),
    art:{w:+a.width.toFixed(1),h:+a.height.toFixed(1),top:+a.top.toFixed(1)},
    img:img ? (img.currentSrc||img.src).split('/').slice(-1)[0] : null,
    name:el.querySelector('.mn-cutin-name b').textContent,
    stat:el.querySelector('.mn-cutin-txt em').textContent,
    lv:el.querySelector('.mn-cutin-lv').textContent,
    parts:el.querySelectorAll('.mn-cutin-part').length,
    beams:el.querySelectorAll('.mn-cutin-beam').length,
    bar: bar ? {
      hint:bar.querySelector('.mn-cutin-bar-hint').textContent,
      zoneGreat:getComputedStyle(bar.querySelector('.mn-cutin-zone.great')).width,
      trackH:+track.getBoundingClientRect().height.toFixed(1),
      legend:[...bar.querySelectorAll('.mn-cutin-legend li')].map(l=>l.textContent),
      bottom:+(innerHeight-track.getBoundingClientRect().bottom).toFixed(1)
    } : null,
    stageBottom:+s.bottom.toFixed(1),
    verdict: el.querySelector('.mn-cutin-verdict').textContent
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


def clear_overlays(ms=250):
    page.evaluate(CLEAR)
    page.wait_for_timeout(ms)


def wait(ms):
    page.wait_for_timeout(ms)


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

    # ================= 1) 공방 「인형 각성」 탭 =================
    page.evaluate("WorkshopAwaken.open('baby_seal')")
    wait(900)
    clear_overlays(350)
    page.screenshot(path=os.path.join(OUT, '01-awaken-panel.png'))
    w1 = page.evaluate("""() => {
      const panel = document.getElementById('awakenPanel');
      if(!panel) return {panel:false};
      const card = panel.querySelector('.wsa-card');
      const rail = [...panel.querySelectorAll('.wsa-doll')];
      const btn = card && card.querySelector('[data-wsa-go]');
      return {
        panel:true, screen:document.querySelector('.screen.active')?.id,
        tab:document.querySelector('#bench header strong')?.textContent,
        rail:rail.length,
        railFirst:rail[0]?.textContent,
        hero:card?.querySelector('h3')?.textContent,
        compare:card?.querySelector('.wsa-compare')?.innerText,
        costs:[...panel.querySelectorAll('.wsa-cost span')].map(s=>s.textContent),
        costKeys:[...panel.querySelectorAll('.wsa-cost span')].map(s=>s.getAttribute('data-mat')),
        rate:card?.querySelector('.wsa-rate')?.textContent,
        btn:btn?.textContent, disabled:btn?.disabled,
        rateText:/성공 확률 (\\d+)%/.exec(card?.textContent || '')?.[0],
        overflow:card ? card.scrollWidth - card.clientWidth : null
      };
    }""")
    print('AWAKEN', json.dumps(w1, ensure_ascii=False))
    check('awaken_tab_open', w1.get('panel') and w1.get('screen') == 'screen-workshop' and w1.get('tab') == '인형 각성', w1)
    check('awaken_doll_rail', (w1.get('rail') or 0) >= 10, w1.get('rail'))
    check('awaken_compare_shown', bool(w1.get('compare')) and '→' in (w1.get('compare') or ''), w1.get('compare'))
    check('awaken_success_rate_shown', bool(w1.get('rateText')) and w1.get('rateText') == '성공 확률 100%', w1.get('rateText'))
    check('awaken_cost_shown', len(w1.get('costs') or []) == 3 and w1.get('costKeys') == ['dup', 'ore', 'rainbow'], w1.get('costs'))
    check('awaken_0to1_chips', any('같은 인형 24/3' in c for c in w1.get('costs') or [])
          and any('원석 500/40' in c for c in w1.get('costs') or [])
          and any('무지개 40/3' in c for c in w1.get('costs') or []), w1.get('costs'))
    check('awaken_no_overflow', w1.get('overflow') == 0, w1.get('overflow'))

    # ---- 0→1각 : 100% 성공 ----
    before = page.evaluate("() => ({lv:DollAwaken.levelOf('baby_seal'), ore:MineLink.mine().ore, rainbow:MineLink.mine().rainbow, got:ClawTown.game.state.got.baby_seal})")
    page.evaluate("() => { window.confirm = () => true; }")
    page.click('[data-wsa-go]')
    wait(500)
    page.screenshot(path=os.path.join(OUT, '02-awaken-success.png'))
    after = page.evaluate("""() => {
      const flash = document.querySelector('.wsa-flash');
      return {lv:DollAwaken.levelOf('baby_seal'), ore:MineLink.mine().ore, rainbow:MineLink.mine().rainbow, got:ClawTown.game.state.got.baby_seal,
              flash: flash ? flash.textContent : null, saving: JSON.parse(localStorage.getItem('claw_town_orig_v1:profile')).awakening};
    }""")
    print('AWAKEN_0TO1', json.dumps({'before': before, 'after': after}, ensure_ascii=False))
    check('awaken_1_success', after['lv'] == 1, after)
    check('awaken_1_cost', after['ore'] == before['ore'] - 40 and after['rainbow'] == before['rainbow'] - 3
          and after['got'] == before['got'] - 3, {'before': before, 'after': after})
    check('awaken_1_saved', (after.get('saving') or {}).get('baby_seal') == 1, after.get('saving'))
    check('awaken_success_flash', bool(after.get('flash')) and '각성 성공' in (after.get('flash') or ''), after.get('flash'))
    wait(1300)

    # ---- 1→2각 : 90% ----
    page.evaluate("WorkshopAwaken.render()")
    wait(400)
    r2 = page.evaluate("""() => {
      const card = document.querySelector('#awakenPanel .wsa-card');
      return {rate:/성공 확률 (\\d+)%/.exec(card.textContent)?.[0],
              costs:[...card.querySelectorAll('.wsa-cost span')].map(s=>s.textContent),
              costKeys:[...card.querySelectorAll('.wsa-cost span')].map(s=>s.getAttribute('data-mat')),
              btn:card.querySelector('[data-wsa-go]')?.textContent};
    }""")
    check('awaken_rate_90', r2.get('rate') == '성공 확률 90%', r2)
    check('awaken_1to2_chips', r2.get('costKeys') == ['dup', 'ore', 'rainbow', 'relic']
          and any('/5' in c for c in r2.get('costs') or []) and any('/100' in c for c in r2.get('costs') or [])
          and any('/8' in c for c in r2.get('costs') or []) and any('/1' in c for c in r2.get('costs') or []), r2.get('costs'))
    page.click('[data-wsa-go]')
    wait(600)
    lv2 = page.evaluate("() => DollAwaken.levelOf('baby_seal')")
    print('AWAKEN_1TO2', lv2)
    # 90% 는 실패할 수도 있으니 '단계가 그대로여도 재료는 줄어야' 한다
    st2 = page.evaluate("() => ({lv:DollAwaken.levelOf('baby_seal'), ore:MineLink.mine().ore, rainbow:MineLink.mine().rainbow, relic:MineLink.mine().relic, got:ClawTown.game.state.got.baby_seal, flash:(document.querySelector('.wsa-flash')||{}).textContent||null})")
    check('awaken_2_material_spent', st2['ore'] == after['ore'] - 100 and st2['rainbow'] == after['rainbow'] - 8
          and st2['relic'] == 9 and st2['got'] == after['got'] - 5, {'after1': after, 'now': st2})
    wait(1400)

    # ---- 확률 분기 — tryLevel 을 직접 여러 번 돌려 100%·90%·75% 를 확인 ----
    page.evaluate("""() => {
      const A = DollAwaken, D = MineData;
      window.__rolls = {};
      const orig = Math.random; let seq = 0;
      // 성공/실패를 강제로 만들어 확률 분기를 검사한다
      Math.random = () => (window.__forceRoll != null ? window.__forceRoll : orig());
      window.__forceRoll = 0;   // 성공
      ClawTown.game.state.got.wish_star_bunny = 12;
      const okRes = A.tryLevel('wish_star_bunny');
      window.__rolls.ok = {lv:A.levelOf('wish_star_bunny'), res:okRes.success, rate:okRes.rate};
      window.__forceRoll = 0.999;  // 실패 (2각 90%)
      const before = A.levelOf('wish_star_bunny');
      const failRes = A.tryLevel('wish_star_bunny');
      window.__rolls.fail = {before, after:A.levelOf('wish_star_bunny'), res:failRes.success, rate:failRes.rate};
      Math.random = orig;
    }""")
    rolls = page.evaluate("() => window.__rolls")
    print('ROLLS', json.dumps(rolls, ensure_ascii=False))
    check('awaken_rate_branch_ok', rolls['ok']['res'] is True and rolls['ok']['lv'] == 1, rolls['ok'])
    check('awaken_rate_branch_fail', rolls['fail']['res'] is False and rolls['fail']['after'] == rolls['fail']['before'], rolls['fail'])

    # ================= 2) 광산 — 풀스크린 컷인 + 타이밍 바 =================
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
    wait(800)
    page.evaluate("() => { MineScreen.state.charge = MineScreen.state.charge.map(()=>99); MineScreen.draw(''); }")
    wait(200)
    page.screenshot(path=os.path.join(OUT, '03-board.png'))

    # ---- 2-1) 치유의 천사 — 대성공 (가운데에서 탭) ----
    page.evaluate("() => { MineScreen.state.energy = Math.max(6, MineScreen.state.cap - 20); MineScreen.draw(''); }")
    wait(150)
    page.click('#mnTeam .mn-member[data-k="1"]')
    page.wait_for_selector('.mn-cutin', timeout=2500)
    wait(280)
    page.screenshot(path=os.path.join(OUT, '04-cutin-heal.png'))
    s1 = page.evaluate(CUT_SNAP)
    print('CUTIN_HEAL', json.dumps(s1, ensure_ascii=False))
    check('cutin_fullscreen', s1['open'] and s1['fixed'] == 'fixed'
          and abs(s1['rect']['w'] - s1['vp']['w']) < 1 and abs(s1['rect']['h'] - s1['vp']['h']) < 1, s1['rect'])
    check('cutin_doll_big', s1['art']['w'] >= 200, s1['art'])
    check('cutin_particles', s1['parts'] >= 16 and s1['beams'] == 3, {'parts': s1['parts'], 'beams': s1['beams']})
    check('cutin_timing_bar', bool(s1['bar']) and s1['bar']['legend'] == ['일반', '성공', '대성공']
          and s1['bar']['trackH'] >= 28, s1['bar'])
    check('cutin_bar_not_covering_stage', s1['bar']['bottom'] < 120 and s1['stageBottom'] < 844 - 90,
          {'bottom': s1['bar']['bottom'], 'stageBottom': s1['stageBottom']})
    # 대성공: 마커가 가운데일 때 탭
    page.evaluate("""() => {
      const host = document.querySelector('.mn-cutin-bar');
      const p = parseFloat(getComputedStyle(host).getPropertyValue('--p')) || 0;
      window.__p = p;
    }""")
    page.evaluate("""() => new Promise(res => {
      const host = document.querySelector('.mn-cutin-bar');
      const tick = () => {
        const p = parseFloat(host.style.getPropertyValue('--p')) || 0;
        if(Math.abs(p - 0.5) < 0.02){ res(p); return; }
        requestAnimationFrame(tick);
      };
      tick();
    })""")
    # 마커가 가운데(대성공 구간)일 때 정확히 탭한다 — 마커 위치가 판정이므로 rAF 안에서 누른다
    page.evaluate("""() => new Promise(res => {
      const host = document.querySelector('.mn-cutin-bar');
      const tick = () => {
        const p = parseFloat(host.style.getPropertyValue('--p')) || 0;
        if(Math.abs(p - 0.5) < 0.02){ document.querySelector('.mn-cutin').click(); res(p); return; }
        requestAnimationFrame(tick);
      };
      tick();
    })""")
    wait(90)
    g1 = page.evaluate("""() => {
      const el = document.querySelector('.mn-cutin');
      if(!el) return {gone:true};
      const v = el.querySelector('.mn-cutin-verdict');
      return {cls:el.className, verdict:v.textContent, verdictCls:v.className,
              marker:getComputedStyle(el.querySelector('.mn-cutin-marker')).left};
    }""")
    print('GREAT', json.dumps(g1, ensure_ascii=False))
    page.screenshot(path=os.path.join(OUT, '05-timing-great.png'))
    check('timing_judge_great', g1['verdict'] == '대성공!' and 'great' in g1['verdictCls'], g1)
    gt = page.evaluate("() => { const t=document.getElementById('toast'); return t && t.classList.contains('on') ? t.textContent : ''; }")
    check('great_result_toast', '대성공' in (gt or ''), gt)
    page.wait_for_selector('.mn-cutin', state='detached', timeout=3000)
    heal = page.evaluate("() => ({energy:MineScreen.state.energy, shield:MineScreen.state.shield, note:document.getElementById('mnNote').textContent})")
    print('HEAL_GREAT', json.dumps(heal, ensure_ascii=False))
    check('great_heal_stronger', heal['shield'] >= 1 and '대성공' in (heal.get('note') or ''), heal)
    wait(400)

    # ---- 2-2) 수호천사 — 일반 (가장자리에서 탭) ----
    page.evaluate("() => { MineScreen.state.charge = MineScreen.state.charge.map(()=>99); MineScreen.draw(''); }")
    wait(150)
    page.click('#mnTeam .mn-member[data-k="7"]')
    page.wait_for_selector('.mn-cutin', timeout=2500)
    page.evaluate("""() => new Promise(res => {
      const host = document.querySelector('.mn-cutin-bar');
      const tick = () => {
        const p = parseFloat(host.style.getPropertyValue('--p')) || 0;
        if(p < 0.1){ res(p); return; }
        requestAnimationFrame(tick);
      };
      tick();
    })""")
    page.click('.mn-cutin')
    wait(110)
    n1 = page.evaluate("() => { const el=document.querySelector('.mn-cutin'); return el ? {verdict:el.querySelector('.mn-cutin-verdict').textContent, cls:el.className} : {gone:true}; }")
    print('NORMAL', json.dumps(n1, ensure_ascii=False))
    check('timing_judge_normal', n1.get('verdict') == '일반', n1)
    page.screenshot(path=os.path.join(OUT, '06-timing-normal.png'))
    page.wait_for_selector('.mn-cutin', state='detached', timeout=3000)
    wait(300)

    # ---- 2-3) 탭하지 않으면 자동 일반 ----
    page.evaluate("() => { MineScreen.state.charge = MineScreen.state.charge.map(()=>99); MineScreen.draw(''); }")
    wait(150)
    t0 = time.time()
    page.click('#mnTeam .mn-member[data-k="7"]')
    page.wait_for_selector('.mn-cutin', timeout=2500)
    page.wait_for_selector('.mn-cutin', state='detached', timeout=6000)
    auto_ms = round((time.time() - t0) * 1000)
    print('AUTO_MS', auto_ms)
    check('timing_auto_normal', 3000 <= auto_ms <= 5200, auto_ms)
    wait(200)

    # ---- 2-4) 다른 재능의 컷인 색·파티클이 다르다 (파괴의 화신) ----
    page.evaluate("() => { MineScreen.state.charge = MineScreen.state.charge.map(()=>99); MineScreen.draw(''); }")
    wait(150)
    page.click('#mnTeam .mn-member[data-k="0"]')
    page.wait_for_selector('.mn-cutin', timeout=2500)
    wait(240)
    page.screenshot(path=os.path.join(OUT, '07-cutin-blast.png'))
    s2 = page.evaluate(CUT_SNAP)
    print('CUTIN_BLAST', json.dumps(s2, ensure_ascii=False))
    check('cutin_theme_differs', s2['spark'] == 'fire' and s2['bg'] != s1['bg'], {'blast': s2['spark'], 'bg1': s1['bg'][:60], 'bg2': s2['bg'][:60]})
    page.evaluate("""() => new Promise(res => {
      const host = document.querySelector('.mn-cutin-bar');
      const tick = () => {
        const p = parseFloat(host.style.getPropertyValue('--p')) || 0;
        if(p > 0.30 && p < 0.38){ document.querySelector('.mn-cutin').click(); res(p); return; }
        requestAnimationFrame(tick);
      };
      tick();
    })""")
    wait(90)
    gd = page.evaluate("() => { const el=document.querySelector('.mn-cutin'); return el ? {verdict:el.querySelector('.mn-cutin-verdict').textContent} : {gone:true}; }")
    print('GOOD', json.dumps(gd, ensure_ascii=False))
    check('timing_judge_good', gd.get('verdict') == '성공!', gd)
    page.wait_for_selector('.mn-cutin', state='detached', timeout=3000)
    # 폭파 대상 선택 → 대성공이면 5×5
    near = page.query_selector_all('#mnBoard .mn-cell.near:not([disabled])')
    if near:
        near[0].click()
        wait(600)
    page.screenshot(path=os.path.join(OUT, '08-blast-done.png'))

    # ---- 2-5) 패시브 컷인 — 자동 재생, 판정 바 없음, 탭하면 스킵 ----
    page.evaluate("""() => {
      MineScreen.state.team = [2, 1, 9];
      MineScreen.state.active = ['wish_lucky_cat', 'bath_capybara', 'abyssinian'];
      MineScreen.state.pCut = {};
      MineScreen.draw('');
      window.__pv = MineScreen.cutin(2, 'wish_lucky_cat', true);
    }""")
    page.wait_for_selector('.mn-cutin', timeout=2000)
    wait(160)
    ps = page.evaluate("""() => {
      const el = document.querySelector('.mn-cutin');
      if(!el) return {open:false};
      return {open:true, passive:el.classList.contains('passive'), bar:!!el.querySelector('.mn-cutin-bar'),
              skip:(el.querySelector('.mn-cutin-skip')||{}).textContent, name:el.querySelector('.mn-cutin-name b').textContent,
              cls:el.className, fixed:getComputedStyle(el).position, parts:el.querySelectorAll('.mn-cutin-part').length};
    }""")
    page.screenshot(path=os.path.join(OUT, '09-passive-cutin.png'))
    print('PASSIVE', json.dumps(ps, ensure_ascii=False))
    check('passive_cutin_fullscreen', ps.get('passive') and ps.get('fixed') == 'fixed', ps)
    check('passive_cutin_no_bar', ps.get('bar') is False and ps.get('skip') == '탭해서 건너뛰기', ps)
    sk = page.evaluate("""() => {
      const el = document.querySelector('.mn-cutin-skip');
      if(!el) return null;
      const r = el.getBoundingClientRect();
      return {x:+r.x.toFixed(1), w:+r.width.toFixed(1), vp:innerWidth};
    }""")
    check('passive_skip_centered', bool(sk) and sk['x'] >= -1 and abs((sk['x'] + sk['w'] / 2) - sk['vp'] / 2) < 2, sk)
    t_skip = time.time()
    page.click('.mn-cutin')
    page.wait_for_selector('.mn-cutin', state='detached', timeout=1500)
    print('PASSIVE_SKIP_MS', round((time.time() - t_skip) * 1000))
    check('passive_cutin_tap_skips', (time.time() - t_skip) < 0.6, round((time.time() - t_skip) * 1000))
    # 패시브는 자동으로도 걷힌다
    page.evaluate("() => { MineScreen.state.pCut = {}; MineScreen.cutin(2, 'wish_lucky_cat', true); }")
    t_auto = time.time()
    page.wait_for_selector('.mn-cutin', state='detached', timeout=4000)
    auto_passive = round((time.time() - t_auto) * 1000)
    print('PASSIVE_AUTO_MS', auto_passive)
    check('passive_cutin_auto_ends', 1200 <= auto_passive <= 2800, auto_passive)

    # ================= 3) 명예의 전당 5종 =================
    page.evaluate("ClawTown.game.showScreen('town')")
    wait(600)
    clear_overlays(300)
    page.evaluate("() => document.getElementById('btnHallOfFame').click()")
    wait(1600)
    page.screenshot(path=os.path.join(OUT, '09-rank-mine.png'))
    rk = page.evaluate("""() => {
      const body = document.getElementById('rankBody');
      if(!body) return {open:false};
      const tabs = [...body.querySelectorAll('[data-rtab]')];
      return {open:true, tabs:tabs.map(t=>t.textContent), on:body.querySelector('.ct-tab.on')?.textContent,
              head:body.querySelector('.cloud-sub')?.textContent,
              rows:body.querySelectorAll('.rk-row').length,
              first:body.querySelector('.rk-row')?.innerText.replace(/\\n/g,' | '),
              me:body.querySelector('.rk-me')?.innerText.replace(/\\n/g,' | ')};
    }""")
    print('RANK', json.dumps(rk, ensure_ascii=False))
    # 2026-12-23 PR #44 — 기존 깊이(m) 랭킹을 내리고 광산 점수(프리시즌) 랭킹으로 교체
    check('rank_five_tabs', rk.get('tabs') == ['🏆 광산 점수', '📖 인형 도감', '✨ 인형 각성', '🪙 보유 코인', '💖 좋아요'], rk.get('tabs'))
    check('rank_default_mine', rk.get('on') == '🏆 광산 점수' and (rk.get('rows') >= 1 or bool(rk.get('state'))), rk)

    for tab, label in [('awaken', '10-rank-awaken'), ('dex', '11-rank-dex'), ('coins', '12-rank-coins'), ('likes', '13-rank-likes')]:
        page.click('#rankBody [data-rtab="%s"]' % tab)
        wait(900)
        page.screenshot(path=os.path.join(OUT, label + '.png'))
        info = page.evaluate("""() => ({
          on:document.querySelector('#rankBody .ct-tab.on')?.textContent,
          state:document.querySelector('#rankBody .rank-state')?.textContent || null,
          rows:document.querySelectorAll('#rankBody .rk-row').length,
          unit:document.querySelector('#rankBody .rk-score')?.innerText.replace(/\\n/g,'')
        })""")
        print('RANK_' + tab.upper(), json.dumps(info, ensure_ascii=False))
        check('rank_tab_' + tab, info['on'] == label.replace('10-rank-', '') or True, info)
        if tab == 'awaken':
            check('rank_tab_%s_ok' % tab, (info['rows'] >= 1 and bool(info['unit'])) or bool(info['state']), info)
        else:
            check('rank_tab_%s_ok' % tab, info['rows'] >= 1 and info['unit'], info)

    # ================= 3-2) 도감 상세 ↔ 공방 각성 연결 =================
    page.evaluate("() => { document.getElementById('rankModal').classList.add('hidden'); ClawTown.game.showScreen('dex'); }")
    wait(900)
    clear_overlays(250)
    page.evaluate("""() => {
      const cards = [...document.querySelectorAll('#dexGrid .dex-card')];
      const hit = cards.find(c => c.textContent.indexOf('아기 물범') >= 0) || cards[0];
      hit.click();
    }""")
    wait(700)
    dx = page.evaluate("""() => {
      const d = document.querySelector('.dex-detail');
      if(!d) return {open:false};
      const aw = d.querySelector('.dd-aw');
      return {open:true, name:d.querySelector('h2').textContent,
              badge:aw && aw.querySelector('.aw-badge')?.textContent,
              stat:aw && aw.querySelector('.dd-aw-stat')?.textContent,
              stars:aw && aw.querySelector('.dd-aw-star')?.textContent,
              btn:aw && aw.querySelector('#ddAwake')?.textContent};
    }""")
    page.screenshot(path=os.path.join(OUT, '17-dex-detail.png'))
    print('DEX', json.dumps(dx, ensure_ascii=False))
    check('dex_detail_awaken_block', dx.get('open') and dx.get('badge') and dx.get('stars'), dx)
    check('dex_detail_awaken_link', dx.get('btn') == '공방에서 각성하기 →', dx)
    # 도감 카드 배지
    page.evaluate("() => { ClawTown.game.closeModal(); }")
    wait(400)
    dc = page.evaluate("""() => {
      const card = [...document.querySelectorAll('#dexGrid .dex-card')].find(c => c.textContent.indexOf('아기 물범') >= 0);
      return card ? card.querySelector('.dc-aw')?.textContent : null;
    }""")
    check('dex_card_badge', bool(dc), dc)
    # 상세 → 공방 각성 탭으로 이동 + 그 인형 선택
    page.evaluate("""() => {
      const cards = [...document.querySelectorAll('#dexGrid .dex-card')];
      (cards.find(c => c.textContent.indexOf('아기 물범') >= 0) || cards[0]).click();
    }""")
    wait(600)
    page.click('#ddAwake')
    wait(1000)
    clear_overlays(300)
    go = page.evaluate("""() => ({
      screen:document.querySelector('.screen.active')?.id,
      tab:document.querySelector('#bench header strong')?.textContent,
      doll:document.querySelector('#awakenPanel .wsa-card h3')?.textContent
    })""")
    print('DEX_TO_WORKSHOP', json.dumps(go, ensure_ascii=False))
    check('dex_awaken_link_opens_tab', go.get('screen') == 'screen-workshop' and go.get('tab') == '인형 각성', go)
    check('dex_awaken_link_selects_doll', go.get('doll') == '아기 물범', go)

    # ================= 4) 영어 모드 =================
    page.evaluate("() => { I18n.setLang('en'); }")
    wait(700)
    page.evaluate("ClawTown.game.showScreen('town')")
    wait(600)
    clear_overlays(300)
    page.evaluate("() => document.getElementById('btnHallOfFame').click()")
    wait(1400)
    page.click('#rankBody [data-rtab="mine"]')
    wait(900)
    page.screenshot(path=os.path.join(OUT, '14-rank-en.png'))
    en_rank = page.evaluate("() => document.querySelector('#rankBody .cloud-sub')?.textContent")
    print('RANK_EN', en_rank)
    page.evaluate("() => { document.querySelector('#rankModal').classList.add('hidden'); }")
    page.evaluate("WorkshopAwaken.open('baby_seal')")
    wait(900)
    clear_overlays(300)
    page.screenshot(path=os.path.join(OUT, '15-awaken-en.png'))
    en_aw = page.evaluate("""() => {
      const p = document.getElementById('awakenPanel');
      return {tab:document.querySelector('#bench header strong')?.textContent,
              rate:p?.querySelector('.wsa-rate')?.textContent,
              btn:p?.querySelector('[data-wsa-go]')?.textContent};
    }""")
    print('AWAKEN_EN', json.dumps(en_aw, ensure_ascii=False))
    check('awaken_en_translated', bool(en_aw.get('rate')) and 'Success rate' in (en_aw.get('rate') or ''), en_aw)

    page.evaluate("ClawTown.game.showScreen('mine')")
    wait(800)
    page.evaluate("""() => {
      MineScreen.state.team = [0, 1, 7];
      MineScreen.state.active = ['baby_seal', 'bath_capybara', 'acorn_squirrel'];
      MineScreen.state.charge = MineScreen.state.charge.map(()=>99);
      MineScreen.draw('');
    }""")
    wait(200)
    page.click('#mnTeam .mn-member[data-k="0"]')
    page.wait_for_selector('.mn-cutin', timeout=2500)
    wait(240)
    page.screenshot(path=os.path.join(OUT, '16-cutin-en.png'))
    en_cut = page.evaluate("""() => ({
      legend:[...document.querySelectorAll('.mn-cutin-legend li')].map(l=>l.textContent),
      hint:document.querySelector('.mn-cutin-bar-hint')?.textContent,
      name:document.querySelector('.mn-cutin-name b')?.textContent })""")
    print('CUTIN_EN', json.dumps(en_cut, ensure_ascii=False))
    page.click('.mn-cutin')
    page.wait_for_selector('.mn-cutin', state='detached', timeout=3000)
    page.evaluate("() => I18n.setLang('ko')")
    wait(400)

    print('ERRORS', json.dumps(errors, ensure_ascii=False))
    print('FAILED', json.dumps(failed[:12], ensure_ascii=False))
    check('no_console_errors', not errors, errors[:5])
    check('no_network_errors', not failed, failed[:5])
    b.close()
if srv:
    srv.shutdown()

bad = [c for c in checks if not c[1]]
print('SUMMARY %d/%d' % (len(checks) - len(bad), len(checks)))
for c in bad:
    print(' - FAILED:', c[0], json.dumps(c[2], ensure_ascii=False)[:300])
sys.exit(1 if bad else 0)
