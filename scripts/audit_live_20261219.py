"""🔍 클로타운 종합 점검 (2026-12-19) — 라이브/로컬 화면 순회

usage: python3 scripts/audit_live_20261219.py [--local]

모바일 390×844 · 데스크톱 1280×900, 한국어·영어 모드로 주요 화면을 순회하며
  1) 콘솔 오류 · pageerror · 실패한 요청
  2) 깨진 <img> (complete && naturalWidth === 0)
  3) 가로 넘침 (활성 화면 scrollWidth > clientWidth + 1)
  4) 영어 모드에 남은 한국어 텍스트
를 기록하고 스크린샷을 screenshots/audit_20261219/ 에 남긴다.
"""
import json
import os
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = '--local' not in sys.argv
OUT = os.path.join(ROOT, 'screenshots/audit_20261219')
os.makedirs(OUT, exist_ok=True)
if LIVE:
    BASE = 'https://haetsalgalpi.github.io/claw-town/index.html'
else:
    class Q(SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = ThreadingHTTPServer(('127.0.0.1', 0), partial(Q, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

SCREENS = [
    ('myroom', "ClawTown.game.showScreen('myroom')"),
    ('dex', "ClawTown.game.showScreen('dex')"),
    ('map', "ClawTown.game.showScreen('map')"),
    ('town', "ClawTown.game.showScreen('town')"),
    ('lobby', "ClawTown.game.showScreen('lobby')"),
    ('room', "ClawTown.game.showScreen('room')"),
    ('push', "ClawTown.game.showScreen('push')"),
    ('diner', "ClawTown.game.showScreen('diner')"),
    ('menu', "ClawTown.game.showScreen('menu')"),
    ('work', "ClawTown.game.showScreen('work')"),
    ('potato', "ClawTown.game.showScreen('potato')"),
    ('sandwich', "ClawTown.game.showScreen('sandwich')"),
    ('events', "ClawTown.game.showScreen('events')"),
    ('workshop', "ClawTown.game.showScreen('workshop')"),
    ('myroom-interior', "ClawTown.game.showScreen('myroom-interior')"),
    ('myroom-plush', "ClawTown.game.showScreen('myroom-plush')"),
    ('myroom-fx', "ClawTown.game.showScreen('myroom-fx')"),
    ('garden', "ClawTown.game.showScreen('garden')"),
    ('mine', "ClawTown.game.showScreen('mine')"),
]

SEED = r"""
(function(){
  const owned = ['mainecoon','ragdoll','abyssinian','siamese','tuxedo','cheesetabby','roborovski','golden_sepia_banded',
    'golden_black_dominant','dwarf_djungarian','dwarf_pudding','calico_orig','tabby_bell_cat','ribbon_cat',
    'capybara_yuzu','otter_baby','bichon','redpanda','blanket_hamster','pillow_rabbit','sleepy_penguin','star_candy_bear',
    'milkyway_dream_fairy','dreamcatcher_owl','pini_pink','gipi_butter','baby_seal','bath_capybara','alpaca_baby',
    'acorn_squirrel','crescent_fox','aurora_fox'];
  const got = {}, found = {};
  owned.forEach((d, i) => { got[d] = (i % 4) + 1; found[d] = true; });
  const profile = {
    coins: 18420, tickets: 7, pity: 3, tries: 42, streak: 0, got, found,
    machine: 'a1', theme: 'light', buff: null, foodBuff: null, potatoTotal: 12,
    coinsEarned: 24000, coinsSpent: 6000, peakCoins: 18420, shiftsCompleted: 6, dollsSold: 3,
    residentTour: { owner: 'guest', index: 99, done: true, skipped: true, skipGifts: true, attempts: 0 },
    paco: null,
    sandwichOrders: 2, sandwichShifts: 1, sandwichDay: '', sandwichPlays: 4,
    wishGuest: null, wishFountain: null, wishOwner: null,
    pushMachines: null, hiddenTitles: null, collectionClaims: {}, collectionCompleted: {},
    vouchers: {}, mailbox: { coinCredits: 0, ticketCredits: 0 }, mailTitles: {},
    garden: null, mute: true, bgm: false, lastCoin: Date.now(), version: 1,
    workshopTour: { owner: 'guest', index: 99, skipped: true, granted: true },
    awakening: { baby_seal: 3, bath_capybara: 1, mainecoon: 2 },
    mine: { ore: 480, rainbow: 26, items: [], sets: [null, null, null], next: 1,
      best: 120, relic: 8, first25: true, lastRun: '' },
    workshop: { revision: 7, stock: { cotton: 140, thread: 90, cloth: 60, button: 12, wood: 8,
      fabric: 6, paint: 4, parts: 3, gem: 26, piece: 18 },
      plans: {}, locked: {}, crafted: {}, gift: -1 },
    titles: ['flower_magician','collector10'],
    title: 'flower_magician'
  };
  localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(profile));
  const myroom = {
    v: 1, layout: {}, owned: { starter_bed: 1, starter_clock: 1, starter_shelf: 1, strawberry_bed: 1 },
    partner: null, granted: true, welcome: true,
    effectSlots: [null, null, null], unlockedEffectSlots: 3,
    plush: { main_display: ['mainecoon','ragdoll','pini_pink'], special_display: ['milkyway_dream_fairy'] }
  };
  localStorage.setItem('claw_town_orig_v1:myroom', JSON.stringify(myroom));
  localStorage.removeItem('claw_town_orig_v1:account');
})();
"""

CLEAR = r"""() => {
  document.querySelectorAll('.rt-skip').forEach(b => { try { b.click(); } catch(e){} });
  const t = document.getElementById('residentTour');
  if(t){ t.hidden = true; t.style.display = 'none'; }
  document.querySelectorAll('#modal.on, .modal.on, dialog[open]').forEach(m => {
    if(m.tagName === 'DIALOG'){ try{ m.close(); }catch(e){} }
    m.classList.remove('on'); m.setAttribute('aria-hidden', 'true');
  });
  try { ClawTown.game.state.paco = null; } catch(e){}
  try { ClawTown.game.state.encounter = null; } catch(e){}
  try { const d = document.getElementById('dailyBannerModal'); if(d){ d.classList.remove('on'); d.setAttribute('aria-hidden','true'); } } catch(e){}
}"""

PROBE = r"""() => {
  const active = document.querySelector('.screen.active') || document.body;
  const id = active.id || '';
  const broken = [];
  document.querySelectorAll('img').forEach(im => {
    const cs = getComputedStyle(im);
    if(cs.display === 'none' || cs.visibility === 'hidden') return;
    const r = im.getBoundingClientRect();
    if(r.width < 1 || r.height < 1) return;
    if(im.complete && im.naturalWidth === 0) broken.push((im.getAttribute('src')||'').slice(0,120));
  });
  const over = [];
  let sw = 0, cw = 0;
  const root = document.documentElement;
  sw = Math.max(root.scrollWidth, document.body.scrollWidth);
  cw = root.clientWidth;
  if(sw > cw + 1){
    // find offenders
    document.querySelectorAll('body *').forEach(el => {
      const r = el.getBoundingClientRect();
      if(r.width < 1 || r.height < 1) return;
      const cs = getComputedStyle(el);
      if(cs.position === 'fixed' || cs.visibility === 'hidden') return;
      if(r.right > cw + 1.5 || r.left < -1.5){
        const tag = el.tagName.toLowerCase() + (el.id ? '#'+el.id : '') + (el.className && typeof el.className === 'string' ? '.'+el.className.split(/\s+/).slice(0,2).join('.') : '');
        over.push(tag + ' [' + Math.round(r.left) + ',' + Math.round(r.right) + ']');
      }
    });
  }
  // Korean leftover (EN mode)
  const hangul = /[\uac00-\ud7a3]/;
  const skip = el => el.closest('[data-i18n-skip], [data-i18n-noskip], .nick, input, textarea, select, script, style, canvas, .tw-ev-text');
  const seen = {};
  const walker = document.createTreeWalker(active, NodeFilter.SHOW_TEXT, null);
  let n;
  while((n = walker.nextNode())){
    const t = (n.nodeValue || '').replace(/\s+/g,' ').trim();
    if(!t || !hangul.test(t)) continue;
    const el = n.parentElement;
    if(!el) continue;
    if(skip(el)) continue;
    const cs = getComputedStyle(el);
    if(cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
    const r = el.getBoundingClientRect();
    if(r.width < 1 || r.height < 1) continue;
    seen[t.slice(0,80)] = (seen[t.slice(0,80)] || 0) + 1;
  }
  const ph = [];
  active.querySelectorAll('input[placeholder], textarea[placeholder]').forEach(i => {
    const p = i.getAttribute('placeholder') || '';
    if(hangul.test(p)) ph.push(p);
  });
  return { screen: id, broken: [...new Set(broken)].slice(0,10), overflow: sw > cw + 1,
           overflowBy: sw - cw, offenders: over.slice(0,8), hangul: seen, placeholders: ph.slice(0,8) };
}"""


def run(browser, device, lang):
    if device == 'mobile':
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                  is_mobile=True, has_touch=True)
    else:
        ctx = browser.new_context(viewport={'width': 1280, 'height': 900}, device_scale_factor=1)
    page = ctx.new_page()
    page.set_default_timeout(20000)
    log = {'console': [], 'pageerror': [], 'failed': [], 'http4xx': []}
    page.on('console', lambda m: log['console'].append(m.text[:200]) if m.type == 'error' else None)
    page.on('pageerror', lambda e: log['pageerror'].append(str(e)[:300]))
    page.on('requestfailed', lambda r: log['failed'].append((r.url[-90:], r.failure)))
    page.on('response', lambda r: log['http4xx'].append((r.status, r.url[-90:])) if r.status >= 400 else None)
    page.goto(BASE + '?lang=' + lang, wait_until='domcontentloaded')
    page.evaluate(SEED)
    page.reload(wait_until='domcontentloaded')
    page.wait_for_timeout(1600)
    page.evaluate(CLEAR)
    page.wait_for_timeout(300)
    if lang == 'en':
        page.evaluate("() => { try { I18n.setLang('en'); } catch(e){} }")
        page.wait_for_timeout(500)
        page.evaluate(CLEAR)
        page.wait_for_timeout(200)

    results = []
    for name, js in SCREENS:
        before = (len(log['console']), len(log['pageerror']), len(log['failed']), len(log['http4xx']))
        try:
            page.evaluate("() => { " + js + "; }")
        except Exception as e:
            results.append({'screen': name, 'error': str(e)[:200]})
            continue
        page.wait_for_timeout(1100)
        page.evaluate(CLEAR)
        page.wait_for_timeout(250)
        try:
            probe = page.evaluate(PROBE)
        except Exception as e:
            probe = {'error': str(e)[:200]}
        after = (len(log['console']), len(log['pageerror']), len(log['failed']), len(log['http4xx']))
        probe['new'] = {'console': log['console'][before[0]:after[0]],
                        'pageerror': log['pageerror'][before[1]:after[1]],
                        'failed': log['failed'][before[2]:after[2]],
                        'http4xx': log['http4xx'][before[3]:after[3]]}
        probe['screen'] = name
        results.append(probe)
        try:
            page.screenshot(path=os.path.join(OUT, '%s_%s_%s.png' % (device, lang, name)))
        except Exception:
            pass
    ctx.close()
    return results, log


def main():
    allout = {}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for device in ('mobile', 'desktop'):
            for lang in ('ko', 'en'):
                res, log = run(browser, device, lang)
                allout[device + '_' + lang] = {'screens': res, 'log': log}
                print('==', device, lang, 'console', len(log['console']), 'pageerror', len(log['pageerror']),
                      'failed', len(log['failed']), '4xx', len(log['http4xx']))
                for r in res:
                    flags = []
                    if r.get('error'):
                        flags.append('ERROR ' + r['error'])
                    if r.get('broken'):
                        flags.append('broken=' + ','.join(r['broken']))
                    if r.get('overflow'):
                        flags.append('overflow=%s' % r.get('overflowBy'))
                    nw = r.get('new') or {}
                    if nw.get('console') or nw.get('pageerror') or nw.get('failed') or nw.get('http4xx'):
                        flags.append('errs=%s' % json.dumps(nw, ensure_ascii=False)[:250])
                    if lang == 'en' and r.get('hangul'):
                        flags.append('hangul=%d' % len(r['hangul']))
                    if flags:
                        print('  ', r['screen'], '|', ' | '.join(flags))
        browser.close()
    with open(os.path.join(OUT, 'report.json'), 'w', encoding='utf-8') as f:
        json.dump(allout, f, ensure_ascii=False, indent=1)
    print('saved', os.path.join(OUT, 'report.json'))


if __name__ == '__main__':
    main()
