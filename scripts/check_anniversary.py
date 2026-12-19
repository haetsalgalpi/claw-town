"""🩷 기념 인형(연분홍 피니 · 버터노랑 지피) + 각성 배지 2종 검수 (390×844)

usage: python3 scripts/check_anniversary.py [--live]
  --live : https://haetsalgalpi.github.io/claw-town/ 를 연다 (기본은 로컬 서버)

보는 것
  1) 도감 — '🩷 기념' 필터, 배열 맨 끝 기념 구역, 기존 172종 수·완성률이 그대로인지
  2) 기념 인형 상세 — 등급 '기념', 대사·도감 문구·획득처(기념 우편), 각성 칸 없음, 그림 로드
  3) 판매(인형 교환) 대상에서 빠지는지 — 목록에 없고 '모두'를 눌러도 보유 수가 줄지 않는다
  4) 우편함 — reward_dolls 미리보기/상세 썸네일, 수령하면 보유+도감에 들어오는지 (서버 응답 모의)
  5) 공방 '인형 각성' — 새 배지(별 크리스탈 · ★3 초승달 별)와 성공 연출, 기념 인형은 목록에 없음
  6) 390×844 에서 콘솔·페이지 오류 0건

주의: 우편 수령은 서버 응답을 모의한다(실제 우편 발송·수령 없음). 실제 서버 지급은
      운영 DB 트랜잭션 안에서 따로 검증했다(work/claw-anniversary/).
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
OUT = os.path.join(ROOT, 'screenshots/anniversary_badges', 'check_live' if LIVE else 'check')
os.makedirs(OUT, exist_ok=True)

checks = []
errors = []


def check(name, ok, detail=None):
    checks.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name +
          ('' if ok else ' :: ' + json.dumps(detail, ensure_ascii=False)[:600]))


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

DOLLS = ['baby_seal', 'bath_capybara', 'alpaca_baby', 'acorn_squirrel', 'abyssinian']
KEEPSAKE = ['pini_pink', 'gipi_butter']

SEED = """
(function(arg){
  const dolls = arg.dolls, keep = arg.keep, owned = arg.owned;
  /* 12/18 각성 재료 상향(중복 3·5·10마리) 뒤에도 bath_capybara(1각→2각, 중복 5마리 필요)의
     '각성하기' 버튼이 열리도록 중복을 넉넉히 둔다. */
  const got = {}; dolls.forEach(d => got[d] = 8);
  const found = Object.assign({}, got);
  if (owned) keep.forEach(d => { got[d] = 1; found[d] = true; });
  const profile = {
    coins: 6200, tickets: 3, pity: 0, tries: 0, streak: 0, got, found,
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
    awakening: { baby_seal: 3, bath_capybara: 1 },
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
})(%s);
"""

CLEAR = """() => {
  document.querySelectorAll('.rt-skip').forEach(b => { try { b.click(); } catch(e){} });
  const t = document.getElementById('residentTour');
  if(t){ t.hidden = true; t.style.display = 'none'; }
  document.querySelectorAll('#modal.on, .modal.on').forEach(m => {
    m.classList.remove('on'); m.setAttribute('aria-hidden', 'true');
  });
  try { ClawTown.game.state.paco = null; } catch(e){}
  try { ClawTown.game.state.encounter = null; } catch(e){}
}"""

OPEN_DEX = """() => {
  const tab = document.querySelector('.dex-tab[data-dex="all"]');
  if(tab) tab.click();
  ClawTown.game.showScreen('dex');
  return true;
}"""


def text_of(page, sel):
    el = page.query_selector(sel)
    return el.inner_text().strip() if el else None


def run(browser, owned, reduced='reduce'):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                            is_mobile=True, has_touch=True, reduced_motion=reduced)
    page.set_default_timeout(15000)
    page.on('pageerror', lambda e: errors.append(e.message))
    page.on('console', lambda m: errors.append('console: ' + m.text()[:160])
            if m.type == 'error' and 'Failed to load resource' not in m.text() else None)
    page.goto(BASE + '?lang=ko', wait_until='domcontentloaded')
    page.evaluate(SEED % json.dumps({'dolls': DOLLS, 'keep': KEEPSAKE, 'owned': owned}))
    page.reload(wait_until='domcontentloaded')
    page.wait_for_timeout(1200)
    page.evaluate(CLEAR)
    page.wait_for_timeout(300)
    return page


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()

        # ─────────── A. 도감 (미보유 상태) ───────────
        page = run(browser, owned=False)
        page.evaluate(OPEN_DEX)
        page.wait_for_timeout(500)

        summary = text_of(page, '#dexSummary')
        check('도감 상단 수가 기존 172종 그대로', summary and '/ 172' in summary, summary)

        filters = page.eval_on_selector_all('#dexFilters .dfilter', 'els => els.map(e => e.textContent.trim())')
        check("도감 필터에 '🩷 기념'이 있다", any('기념' in t for t in filters), filters)

        head = page.query_selector('#dexGrid .dex-section-head.memorial')
        check('전체 보기 맨 끝에 기념 구역 머리', head is not None)
        if head:
            check('기념 구역 머리 문구', '기념 인형' in head.inner_text() and '도감 완성률' in head.inner_text(),
                  head.inner_text())
            check('기념 구역 카운터 0 / 2', '0 / 2' in head.inner_text(), head.inner_text())

        cards = page.eval_on_selector_all('#dexGrid .dex-card.memorial',
                                         'els => els.map(e => e.querySelector(".dc-name").textContent + "|" + e.querySelector(".dc-grade").textContent)')
        check('기념 카드 2장(미보유 ??? · 등급 기념)', len(cards) == 2 and all(c.startswith('???') for c in cards)
              and all('기념' in c for c in cards), cards)

        normal_cards = page.eval_on_selector_all('#dexGrid .dex-card:not(.memorial)', 'els => els.length')
        check('기존 도감 카드 수 172 그대로', normal_cards == 172, normal_cards)

        page.screenshot(path=os.path.join(OUT, 'dex_all.png'), full_page=False)

        # 기념 필터
        page.click('#dexFilters .dfilter:has-text("기념")')
        page.wait_for_timeout(400)
        gift_only = page.eval_on_selector_all('#dexGrid .dex-card', 'els => els.length')
        mach_only = page.eval_on_selector_all('#dexGrid .dex-card.memorial', 'els => els.length')
        check("'기념' 필터는 기념 인형 2장만", gift_only == 2 and mach_only == 2, [gift_only, mach_only])
        page.screenshot(path=os.path.join(OUT, 'dex_gift_filter.png'))

        # 미보유 상세 — 획득처 안내
        page.click('#dexGrid .dex-card.memorial')
        page.wait_for_timeout(500)
        detail = text_of(page, '#modalBody .dex-detail')
        check('미보유 상세에 기념 우편 안내', detail and '기념 우편으로 만날 수 있어요' in detail, detail)
        check('미보유 상세에는 각성 칸이 없다', page.query_selector('#ddAwake') is None)
        page.screenshot(path=os.path.join(OUT, 'dex_detail_locked.png'))
        page.keyboard.press('Escape')
        page.wait_for_timeout(300)
        page.close()

        # ─────────── B. 도감 (보유 상태) ───────────
        page = run(browser, owned=True)
        page.evaluate(OPEN_DEX)
        page.wait_for_timeout(500)

        summary = text_of(page, '#dexSummary')
        check('기념 인형을 가져도 상단 수는 / 172', summary and '/ 172' in summary, summary)
        head = page.query_selector('#dexGrid .dex-section-head.memorial')
        check('기념 구역 카운터 2 / 2', head and '2 / 2' in head.inner_text(), head.inner_text() if head else None)

        names = page.eval_on_selector_all('#dexGrid .dex-card.memorial .dc-name', 'els => els.map(e => e.textContent.trim())')
        check('기념 카드 이름', sorted(names) == sorted(['연분홍 피니', '버터노랑 지피']), names)

        imgs_ok = page.eval_on_selector_all('#dexGrid .dex-card.memorial canvas',
                                            'els => els.every(c => c.width > 0 && c.height > 0)')
        check('기념 카드 그림이 그려졌다', imgs_ok)

        # 상세
        page.click('#dexGrid .dex-card.memorial')
        page.wait_for_timeout(500)
        body = text_of(page, '#modalBody .dex-detail')
        check('상세 등급이 기념', body and '기념' in body, body)
        check('상세에 한 줄 대사', body and ('맡겨만 주세요' in body or '좋은 생각 났어' in body), body)
        check('상세에 도감 문구', body and '피니가 수첩을 펼치면 지피의 연필이 바빠져요' in body, body)
        check('상세 획득처가 기념 우편', body and '획득처 · 기념 우편' in body, body)
        check('상세에 각성 칸 없음', page.query_selector('#ddAwake') is None)
        detail_img_ok = page.evaluate("""() => {
          const cv = document.querySelector('#ddArt canvas');
          return !!cv && cv.width > 0;
        }""")
        check('상세 그림 로드', detail_img_ok)
        page.screenshot(path=os.path.join(OUT, 'dex_detail_owned.png'))
        page.keyboard.press('Escape')
        page.wait_for_timeout(350)

        # 영어 모드 — 새 문구가 영어로 나오는지 (빈칸·한국어 잔존 없이)
        page.evaluate("() => { try { I18n.setLang('en'); } catch(e) {} }")
        page.wait_for_timeout(600)
        en_head = page.eval_on_selector('#dexGrid .dex-section-head.memorial',
                                        'el => el ? el.innerText.replace(/\\s+/g," ").trim() : null')
        check('EN 기념 구역 문구', en_head and 'Keepsake' in en_head and '완성률' not in en_head, en_head)
        page.click('#dexGrid .dex-card.memorial')
        page.wait_for_timeout(500)
        en_body = text_of(page, '#modalBody .dex-detail')
        check('EN 상세 등급·획득처', en_body and 'Keepsake' in en_body and 'Source · Keepsake mail' in en_body,
              en_body)
        check('EN 인형 이름·대사·도감 문구', en_body and 'Soft Pink Pini' in en_body
              and 'Leave it to me!' in en_body and 'Gipi' in en_body, en_body)
        page.screenshot(path=os.path.join(OUT, 'dex_detail_owned_en.png'))
        page.keyboard.press('Escape')
        page.wait_for_timeout(350)
        page.evaluate("() => { try { I18n.setLang('ko'); } catch(e) {} }")
        page.wait_for_timeout(500)

        # ─────────── C. 판매(교환) 제외 ───────────
        page.click('.dex-tab[data-dex="swap"]')
        page.wait_for_timeout(400)
        swap_names = page.eval_on_selector_all('#swapList .swap-row .sw-info b', 'els => els.map(e => e.textContent.trim())')
        check('인형 교환 목록에 기념 인형이 없다',
              not any(n in ('연분홍 피니', '버터노랑 지피') for n in swap_names), swap_names)
        before = page.evaluate("() => ClawTown.game.state.got['pini_pink']")
        page.evaluate("""() => { const b = document.getElementById('btnSwapAll'); if(b) b.click(); }""")
        page.wait_for_timeout(600)
        after = page.evaluate("() => ClawTown.game.state.got['pini_pink']")
        check("'모두 교환'을 눌러도 기념 인형은 그대로", before == 1 and after == 1, [before, after])
        page.screenshot(path=os.path.join(OUT, 'dex_swap.png'))
        page.close()

        # ─────────── D. 우편함 (서버 응답 모의) ───────────
        page = run(browser, owned=False)
        page.evaluate("""() => {
          const fakeAcc = { id: 'test-0000-0000-0000-000000000000', token: 'x'.repeat(32), nickname: '검수' };
          Object.defineProperty(window.ClawCloud, 'account', { get: () => fakeAcc, configurable: true });
          const mail = {
            id: 9001, title: '🩷 비서 인형 콤비가 도착했어요', body: '피니와 지피를 소개할게요!',
            reward_coins: 0, reward_tickets: 0, reward_furniture: [],
            reward_title: null, reward_title_badge: null, reward_items: [],
            reward_dolls: ['pini_pink', 'gipi_butter'], has_reward: true,
            created_at: new Date().toISOString(), expires_at: null,
            read_at: null, claimed_at: null, claimed: false
          };
          const base = { mail: [mail], vouchers: {}, unread: 1, pending: 1, badge: 1,
                         admin: null, serverNow: Date.now() };
          window.__claimed = 0;
          window.ClawCloud.rpc = (name, params) => {
            if (name === 'get_my_mailbox') return Promise.resolve(Object.assign({ ok: true }, base));
            if (name === 'ensure_daily_furniture_mail') return Promise.resolve({ ok: true, created: false });
            if (name === 'claim_mail_reward') {
              window.__claimed += 1;
              const done = Object.assign({}, mail, { claimed: true, claimed_at: new Date().toISOString(), read_at: new Date().toISOString() });
              return Promise.resolve({
                ok: true, claimed: [9001], mail: [done], unread: 0, pending: 0, badge: 0,
                vouchers: {}, credits: { coins: 0, tickets: 0 },
                rewards: { coins: 0, tickets: 0, furniture: [], title: null, items: {}, seeds: {},
                           dolls: ['pini_pink', 'gipi_butter'] },
                player: {}, serverNow: Date.now()
              });
            }
            return Promise.resolve({ ok: false, error: 'unexpected ' + name });
          };
          document.getElementById('btnMail').click();
        }""")
        page.wait_for_timeout(1200)

        list_chips = page.eval_on_selector_all('#mailModal .mi-rw.doll', 'els => els.map(e => e.textContent.trim())')
        check('우편 목록 미리보기에 인형 2종', len(list_chips) == 2 and any('피니' in c for c in list_chips), list_chips)

        page.evaluate("""() => {
          const row = document.querySelector('#mailModal .mail-item');
          if(row) row.click();
        }""")
        page.wait_for_timeout(700)
        chips = page.eval_on_selector_all('#mailModal .mc-doll', 'els => els.map(e => e.textContent.trim())')
        check('우편 상세에 인형 보상 칩 2개', len(chips) == 2, chips)
        thumbs = page.eval_on_selector_all('#mailModal .mc-doll img.mc-thumb', 'els => els.map(e => e.getAttribute("src"))')
        check('우편 상세 인형 썸네일 경로', any('pini_pink.png' in (t or '') for t in thumbs)
              and any('gipi_butter.png' in (t or '') for t in thumbs), thumbs)
        thumb_ok = page.eval_on_selector_all('#mailModal .mc-doll img.mc-thumb',
                                             'els => els.every(e => e.complete && e.naturalWidth > 0)')
        check('우편 인형 썸네일이 실제로 로드', thumb_ok)
        page.screenshot(path=os.path.join(OUT, 'mail_detail.png'))

        page.evaluate("""() => {
          const b = document.querySelector('#mailModal [data-claim]');
          if(b) b.click();
        }""")
        page.wait_for_timeout(1200)
        state = page.evaluate("""() => {
          const s = ClawTown.game.state;
          return { claimed: window.__claimed, pini: s.got['pini_pink'], gipi: s.got['gipi_butter'],
                   f1: s.found['pini_pink'], f2: s.found['gipi_butter'],
                   toast: (document.querySelector('.toast.on') || {}).textContent || '' };
        }""")
        check('수령 후 보유 수 +1 (피니·지피)', state['pini'] == 1 and state['gipi'] == 1, state)
        check('수령 후 도감 기록(found)', state['f1'] is True and state['f2'] is True, state)
        check('수령 토스트에 인형 이름', '피니' in state['toast'] and '지피' in state['toast'], state['toast'])
        page.screenshot(path=os.path.join(OUT, 'mail_claimed.png'))
        page.close()

        # ─────────── E. 공방 인형 각성 배지 ───────────
        page = run(browser, owned=True)
        page.evaluate("""() => { window.WorkshopAwaken.open('baby_seal'); }""")
        page.wait_for_timeout(1200)
        page.evaluate(CLEAR)
        page.wait_for_timeout(300)

        head_img = page.evaluate("""() => {
          const im = document.querySelector('#awakenPanel .wsa-title-badge');
          return im ? { src: im.getAttribute('src'), ok: im.complete && im.naturalWidth > 0 } : null;
        }""")
        check('각성 탭 머리에 배지 그림', head_img and head_img['ok'] and 'badge_awaken_1' in head_img['src'], head_img)

        badges = page.eval_on_selector_all('#awakenPanel .aw-badge',
                                          'els => els.map(e => ({ cls: e.className, src: (e.querySelector("img.aw-ico")||{}).getAttribute ? e.querySelector("img.aw-ico").getAttribute("src") : null }))')
        has_star = any(b['src'] and 'badge_awaken_1' in b['src'] for b in badges)
        has_master = any(b['src'] and 'badge_awaken_3' in b['src'] and 'master' in b['cls'] for b in badges)
        check('0~2각 배지는 별 크리스탈', has_star, badges[:4])
        check('★3 마스터는 초승달 별 배지', has_master, [b for b in badges if b['src']])
        badge_loaded = page.eval_on_selector_all('#awakenPanel .aw-badge img.aw-ico',
                                                 'els => els.every(e => e.complete && e.naturalWidth > 0)')
        check('각성 배지 그림이 실제로 로드', badge_loaded)

        rail_names = page.eval_on_selector_all('#awakenPanel .wsa-doll span', 'els => els.map(e => e.textContent.trim())')
        check('기념 인형은 각성 목록에 없다',
              not any(n in ('연분홍 피니', '버터노랑 지피') for n in rail_names), rail_names)

        page.click('#awakenPanel .wsa-doll[data-wsa-doll="baby_seal"]')
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(OUT, 'awaken_tab.png'))

        # 성공 연출 — tryLevel 을 성공으로 바꿔 한 번만 확인(확률·재료는 이 검수 범위 밖)
        page.evaluate("""() => {
          const el = document.querySelector('#awakenPanel .wsa-doll[data-wsa-doll="bath_capybara"]');
          if(el) el.click();
        }""")
        page.wait_for_timeout(300)
        page.evaluate("""() => {
          const A = window.DollAwaken;
          const orig = A.tryLevel;
          A.tryLevel = () => ({ ok: true, id: 'bath_capybara', success: true, level: 3, to: 3, rate: 75, roll: 1, need: { dup: 1, ore: 10, rainbow: 0, relic: 0 } });
          window.__origTry = orig;
          window.confirm = () => true;
        }""")
        page.evaluate("""() => {
          const btn = document.querySelector('#awakenPanel .wsa-btn[data-wsa-go]');
          if(btn) btn.click();
        }""")
        page.wait_for_timeout(400)
        flash = page.evaluate("""() => {
          const f = document.querySelector('.wsa-flash');
          if(!f) return null;
          const im = f.querySelector('.wsa-flash-badge');
          return { cls: f.className, src: im && im.getAttribute('src'),
                   ok: !!im && im.complete && im.naturalWidth > 0, text: f.innerText.replace(/\\s+/g,' ').trim() };
        }""")
        check('★3 각성 성공 연출에 초승달 배지', flash and flash['src'] and 'badge_awaken_3' in flash['src']
              and 'master' in flash['cls'] and flash['ok'], flash)
        page.close()

        # 연출 화면 자체를 남긴다 — 축소 모션을 끄고 한 번 더 (연출은 1.45초 유지)
        page = run(browser, owned=True, reduced='no-preference')
        page.evaluate("""() => { window.WorkshopAwaken.open('bath_capybara'); }""")
        page.wait_for_timeout(1100)
        page.evaluate(CLEAR)
        page.wait_for_timeout(250)
        page.evaluate("""() => {
          window.confirm = () => true;
          window.DollAwaken.tryLevel = () => ({ ok: true, id: 'bath_capybara', success: true, level: 3, to: 3, rate: 75, roll: 1, need: { dup: 1, ore: 10, rainbow: 0, relic: 0 } });
        }""")
        page.evaluate("""() => {
          const btn = document.querySelector('#awakenPanel .wsa-btn[data-wsa-go]');
          if(btn) btn.click();
        }""")
        page.wait_for_timeout(320)
        vis = page.evaluate("""() => {
          const f = document.querySelector('.wsa-flash');
          if(!f) return { found:false };
          const cs = getComputedStyle(f);
          const im = f.querySelector('.wsa-flash-badge');
          return { found:true, opacity: cs.opacity, z: cs.zIndex, src: im && im.getAttribute('src'),
                   w: im ? im.getBoundingClientRect().width : 0 };
        }""")
        check('성공 연출이 화면에 보인다(불투명·최상단)', vis.get('found') and float(vis.get('opacity', 0)) > 0.5
              and vis.get('w', 0) > 40, vis)
        page.screenshot(path=os.path.join(OUT, 'awaken_flash_master.png'))
        page.wait_for_timeout(1400)
        page.close()

        browser.close()

    ok_all = all(c[1] for c in checks)
    print('\n%d/%d 통과' % (sum(1 for c in checks if c[1]), len(checks)))
    if errors:
        print('오류 %d건:' % len(errors))
        for e in errors[:10]:
            print('  ', e)
    if srv:
        srv.shutdown()
    sys.exit(0 if ok_all and not errors else 1)


if __name__ == '__main__':
    main()
