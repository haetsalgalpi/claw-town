"""🌿 a3 자연·판타지관 + 🕰️ 골동품 가게 · 공방 천장 3분류 · 1월 시즌 겹침 검수 (Playwright)

usage: python3 scripts/check_a3_antique_workshop.py [--live]
  --live : https://haetsalgalpi.github.io/claw-town/ 를 연다 (기본은 로컬 서버)
스크린샷: /workspace/screenshots/deploy_a3_workshop_20261223/{local|live}/

검수 항목 (390×844 · KO)
  A) 데이터 — 천장 3분류(always [0,30,60,150,600] / season·seasonNew [0,25,50,120,500]) · 상시 1보석
     · 골동품 가게 시즌(2027-01-01~2027-03-01, exchangeType seasonNew) · 세트 13종 등급 분포 ★5·★★4·★★★3·SECRET1
     · MyRoomData 골동품 13종(theme antique_shop · craftOnly · limited) · 효과 배정표(PR #34 README 그대로)
     · a3 자연·판타지관 24종(신규 12종 포함)과 이미지 로드
  B) 공방(시각 2027-01-15 고정) — 도안 뽑기 탭 3개(크리스마스 + 골동품 가게 + 상시) 표시·전환
     · 골동품 뽑기 3보석 · 상시 뽑기 1보석 · 크리스마스 3보석
     · 뽑기 실행(골동품 3보석 차감 · 상시 1보석 차감)
     · 도안 교환 목록에 열린 시즌 2개 + 상시 39종 — 시즌 25/50/120/500 vs 상시 30/60/150/600
     · 골동품 1성 도안 교환(조각 25 차감 · 도안 1장)
  C) 마이룸 골동품 가게 세트 — 12슬롯 + 방 효과(스테인드글라스 빛무리 .mr-stained 4겹) · 인형 6+1 자리 · 깨진 이미지 0
     · 낮/밤 렌더 · 밤 발광(색유리 꽃등 · 촛대)
  D) 화면 건강 — 콘솔·페이지 오류 0 · 같은 출처 실패 요청 0 · 깨진 이미지 0
"""
import functools
import json
import os
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = '--live' in sys.argv
OUT = os.path.join('/workspace/screenshots/deploy_a3_workshop_20261223', 'live' if LIVE else 'local')
os.makedirs(OUT, exist_ok=True)

OVERLAP = '2027-01-15T12:00:00+09:00'

ANTIQUE = [
    ('antique_background', 'background', '18', -15, '★★★', '앤티크 숍 벽지'),
    ('antique_floor', 'floor', '24', 5, '★', '헤링본 원목 마루바닥'),
    ('antique_wall_left', 'wall_left', '02', 5, '★', '금빛 괘종시계'),
    ('antique_wall_right', 'wall_right', '14', -8, '★★', '클로타운 산책지도 액자'),
    ('antique_main_display', 'main_display', '16', -15, '★★★', '유리문 앤티크 약장'),
    ('antique_rest_area', 'rest_area', '15', 20, '★★', '딥그린 벨벳 체스터필드 소파'),
    ('antique_table', 'table', '05', 10, '★★', '황동 다리 원형 앤티크 테이블'),
    ('antique_rug', 'rug', '06', 3, '★', '단추와 마름모 무늬 러그'),
    ('antique_decor_left', 'decor_left', '03', 10, '★', '나팔관 황동 축음기'),
    ('antique_decor_center', 'decor_center', '17', 10, '★', '빈티지 타자기'),
    ('antique_decor_right', 'decor_right', '19', 8, '★★★', '색유리 꽃등'),
    ('antique_special_display', 'special_display', '07', 3, '★★', '벨벳 쿠션 황동 장식대'),
    ('antique_room_fx', 'room_fx', '36', -1, 'SECRET', '스테인드글라스 빛무리'),
]
A3_NEW = ['drizzle_tadpole', 'dew_snail', 'maple_koala', 'frost_crane', 'mist_chinchilla',
          'moss_golem', 'dew_axolotl', 'gale_wolf_pup', 'pearl_shell_bunny', 'stardust_bat',
          'aurora_reindeer', 'sunset_haetae']
DOLLS = ['baby_seal', 'bath_capybara', 'alpaca_baby', 'acorn_squirrel', 'abyssinian',
         'mainecoon', 'ragdoll', 'siamese']

SEED = """
(args) => {
  const dolls = args.dolls;
  const got = {}; dolls.forEach((d, i) => got[d] = 1 + (i % 3));
  const profile = {
    coins: 1000, tickets: 3, pity: 0, tries: 0, streak: 0, got, found: Object.assign({}, got),
    machine: 'a1', theme: 'light', buff: null, foodBuff: null, potatoTotal: 0,
    coinsEarned: 1200, coinsSpent: 300, peakCoins: 5000, shiftsCompleted: 4, dollsSold: 0,
    residentTour: { owner: 'guest', index: 99, done: true, skipped: true, skipGifts: true, attempts: 0 },
    paco: null, sandwichOrders: 0, sandwichShifts: 0, sandwichDay: '', sandwichPlays: 0,
    wishGuest: null, wishFountain: null, wishOwner: null, pushMachines: null,
    hiddenTitles: null, collectionClaims: {}, collectionCompleted: {}, vouchers: {},
    mailbox: { coinCredits: 0, ticketCredits: 0 }, mailTitles: {}, garden: null,
    mute: true, bgm: false, lastCoin: Date.now(), version: 1,
    workshopTour: { owner: 'guest', index: 99, skipped: true, granted: true }, awakening: {},
    workshop: { revision: 7, stock: { cotton: 100, thread: 100, cloth: 100, button: 10, wood: 10,
      fabric: 8, paint: 6, parts: 5, gem: 24, piece: 500 },
      plans: {}, locked: {}, crafted: {}, gift: -1 }
  };
  localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(profile));
  const ids = args.antique;
  const owned = {}; ids.forEach(id => owned[id] = true);
  const layout = { background: 'antique_background', floor: 'antique_floor', wall_left: 'antique_wall_left',
    wall_right: 'antique_wall_right', main_display: 'antique_main_display', rest_area: 'antique_rest_area',
    table: 'antique_table', rug: 'antique_rug', decor_left: 'antique_decor_left',
    decor_center: 'antique_decor_center', decor_right: 'antique_decor_right',
    special_display: 'antique_special_display', room_fx: 'antique_room_fx' };
  const myroom = { v: 1, layout, owned, partner: null, granted: false, welcome: true,
    effectSlots: [null, null, null], unlockedEffectSlots: 3,
    plush: { main_display: args.dolls.slice(0, 6), special_display: [args.dolls[6]] } };
  localStorage.setItem('claw_town_orig_v1:myroom', JSON.stringify(myroom));
  localStorage.removeItem('claw_town_orig_v1:account');
  localStorage.setItem('clawtown_lang', 'ko');
}
"""

CLEAR = """() => {
  document.querySelectorAll('.rt-skip').forEach(b => { try { b.click(); } catch (e) {} });
  const t = document.getElementById('residentTour');
  if (t) { t.hidden = true; t.style.display = 'none'; }
  document.querySelectorAll('#modal.on, .modal.on').forEach(m => {
    m.classList.remove('on'); m.setAttribute('aria-hidden', 'true');
  });
  try { ClawTown.game.closeDailyBanner && ClawTown.game.closeDailyBanner(); } catch (e) {}
  try { ClawTown.game.state.paco = null; } catch (e) {}
}"""

DATA_CHECK = """(args) => {
  const C = WorkshopData, K = WorkshopCore, D = MyRoomData, FX = FurnitureFX;
  const out = {};
  out.exchange = JSON.parse(JSON.stringify(C.exchange));
  out.alwaysCost = K.always().cost;
  out.seasons = C.seasons.map(s => ({ id: s.id, start: s.start || null, end: s.end || null,
    cost: s.cost, exchangeType: s.exchangeType || null, kind: s.kind || null, set: s.set }));
  out.antiqueSet = C.sets.antique.map(p => [p.id, p.rank]);
  out.theme = D.themeById('antique_shop') && { name: D.themeById('antique_shop').name,
    season: D.themeById('antique_shop').season };
  out.items = args.antique.map(([id, slot, fxNo, fxVal, grade]) => {
    const it = D.itemById(id), f = FX.of(id);
    return { id, slot, ok: !!it, itemSlot: it && it.slot, theme: it && it.theme,
      craftOnly: it && it.craftOnly, limited: it && it.limited, price: it && it.price,
      kind: it && it.kind, effect: it && it.effect, img: it && it.img, w: it && it.w, h: it && it.h,
      plush: it && it.plushSlots ? it.plushSlots.length : 0,
      fxNo: f && f.e, fxVal: f && f.v, fxGrade: f && f.grade, fxAcquire: f && f.acquire,
      wantFxNo: fxNo, wantFxVal: fxVal, wantGrade: grade,
      label: FX.label(id) };
  });
  out.plans = [...K.plans.values()].filter(p => C.sets.antique.some(x => x.id === p.id)).length;
  const a3 = CLAW_DATA.MACHINES.find(m => m.id === 'a3');
  out.a3 = { count: a3 ? a3.dolls.length : 0,
    newIds: args.a3.filter(id => a3 && a3.dolls.indexOf(id) >= 0),
    newImgs: args.a3.map(id => (CLAW_DATA.DOLLS.find(d => d.id === id) || {}).img || null) };
  out.roomItems = D.ROOM_ITEMS.length;
  out.themeCount = D.ROOM_ITEMS.filter(i => i.theme === 'antique_shop' && i.kind !== 'fx').length;
  out.roomFx = D.ROOM_ITEMS.filter(i => i.theme === 'antique_shop' && i.kind === 'fx').map(i => [i.id, i.effect]);
  out.en = { theme: I18N_EN.room['골동품 가게'], fx: I18N_EN.room['스테인드글라스 빛무리'],
    item: I18N_EN.room['금빛 괘종시계'], draw: I18N_EN.room['🕰️ 공방 시즌 뽑기'] };
  return out;
}"""

IMG_CHECK = """async (urls) => {
  const bad = [];
  await Promise.all(urls.filter(Boolean).map(u => new Promise(res => {
    const im = new Image();
    im.onload = () => { if (!im.naturalWidth) bad.push(u); res(); };
    im.onerror = () => { bad.push(u); res(); };
    im.src = u;
  })));
  return { total: urls.filter(Boolean).length, bad };
}"""


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Srv(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


srv = None
if LIVE:
    BASE = 'https://haetsalgalpi.github.io/claw-town/index.html'
else:
    srv = Srv(('127.0.0.1', 0), functools.partial(Q, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]
ORIGIN = BASE.split('/index.html')[0]

checks = []
console_errs, page_errs, req_fails = [], [], []


def check(tag, name, ok, detail=None):
    checks.append((tag, name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + '[%s] %s' % (tag, name) +
          ('' if ok else ' :: ' + json.dumps(detail, ensure_ascii=False)[:700]), flush=True)


def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name + '.png'))


def clean(page):
    page.evaluate(CLEAR)


def enter_workshop(page):
    page.evaluate("() => ClawTown.game.showScreen('workshop')")
    page.wait_for_timeout(700)
    clean(page)


def workshop_tab(page, idx):
    if page.locator('#bench .ws-panel').count():
        page.click('[data-ws=tab][data-id="-1"]')
        page.wait_for_timeout(250)
    page.click('[data-ws=tab][data-id="%d"]' % idx)
    page.wait_for_timeout(350)


def main():
    global console_errs, page_errs, req_fails
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
                            device_scale_factor=2, locale='ko-KR', timezone_id='Asia/Seoul')
        page = ctx.new_page()
        page.set_default_timeout(20000)
        page.on('console', lambda m: console_errs.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: page_errs.append(str(e)))
        page.on('dialog', lambda d: d.accept())
        page.on('requestfailed', lambda r: req_fails.append(r.url + ' :: ' + str(r.failure))
                if ORIGIN in r.url and 'ERR_ABORTED' not in str(r.failure) else None)
        page.on('response', lambda r: req_fails.append('%d %s' % (r.status, r.url))
                if ORIGIN in r.url and r.status >= 400 else None)

        page.goto(BASE, wait_until='load')
        page.wait_for_function("() => window.ClawTown && ClawTown.game && window.WorkshopData")
        page.evaluate(SEED, {'dolls': DOLLS, 'antique': [a[0] for a in ANTIQUE], 'a3': A3_NEW})
        page.reload(wait_until='load')
        page.wait_for_function("() => window.ClawTown && ClawTown.game && window.WorkshopData")
        clean(page)

        # ---------- A) 데이터 ----------
        d = page.evaluate(DATA_CHECK, {'antique': ANTIQUE, 'a3': A3_NEW})
        check('A', '천장 3분류 값 (always 30/60/150/600 · season·seasonNew 25/50/120/500)',
              d['exchange'] == {'always': [0, 30, 60, 150, 600], 'season': [0, 25, 50, 120, 500],
                                'seasonNew': [0, 25, 50, 120, 500]}, d['exchange'])
        check('A', '상시 도안 뽑기 1보석 유지', d['alwaysCost'] == 1, d['alwaysCost'])
        seas = {s['id']: s for s in d['seasons']}
        w, an, al = seas.get('winter_preview'), seas.get('antique_shop'), seas.get('always_starlit')
        check('A', '크리스마스 시즌 = season / 2026-12-01~2027-02-01',
              w and w['exchangeType'] == 'season' and w['start'].startswith('2026-12-01')
              and w['end'].startswith('2027-02-01'), w)
        check('A', '골동품 가게 시즌 = seasonNew / 2027-01-01~2027-03-01 / 3보석',
              an and an['exchangeType'] == 'seasonNew' and an['start'].startswith('2027-01-01')
              and an['end'].startswith('2027-03-01') and an['cost'] == 3 and an['set'] == 'antique', an)
        check('A', '상시 뽑기 = always / 1보석', al and al['kind'] == 'always' and al['cost'] == 1, al)
        ranks = [r for _, r in d['antiqueSet']]
        check('A', '골동품 세트 13종(★5·★★4·★★★3·SECRET1)',
              len(d['antiqueSet']) == 13 and
              [ranks.count(1), ranks.count(2), ranks.count(3), ranks.count(4)] == [5, 4, 3, 1], ranks)
        bad = [it for it in d['items'] if not (it['ok'] and it['itemSlot'] == it['slot']
               and it['theme'] == 'antique_shop' and it['craftOnly'] and it['limited']
               and it['price'] is None and it['fxNo'] == it['wantFxNo']
               and it['fxVal'] == it['wantFxVal'] and it['fxGrade'] == it['wantGrade'])]
        check('A', '골동품 13종 슬롯·theme·craftOnly·효과 배정표 일치', not bad, bad[:3])
        check('A', '골동품 테마 등록(antique_shop) · 12종 + 방 효과 1', d['theme']
              and d['theme']['name'] == '골동품 가게' and d['themeCount'] == 12
              and d['roomFx'] == [['antique_room_fx', 'stained']], d['theme'])
        check('A', '골동품 도안 13종 모두 공방 plans에 등록', d['plans'] == 13, d['plans'])
        check('A', 'a3 자연·판타지관 24종 · 신규 12종 포함',
              d['a3']['count'] == 24 and len(d['a3']['newIds']) == 12, d['a3'])
        imgs = [it['img'] for it in d['items']] + d['a3']['newImgs']
        imgres = page.evaluate(IMG_CHECK, imgs)
        check('A', '골동품 13종 + a3 신규 12종 이미지 %d장 로드' % imgres['total'],
              imgres['total'] == 25 and not imgres['bad'], imgres)
        check('A', '영어 번역 — 골동품 테마·가구·빛무리·획득처',
              all(d['en'].values()) and d['en']['theme'] == 'Antique Shop', d['en'])

        # ---------- B) 공방 · 2027-01-15 겹침 ----------
        page.evaluate("(t) => { Date.now = () => Date.parse(t); }", OVERLAP)
        enter_workshop(page)
        workshop_tab(page, 1)
        tabs = page.evaluate("""() => [...document.querySelectorAll('#bench .ws-dtab')].map(b => ({
            id: b.getAttribute('data-id'), sel: b.getAttribute('aria-selected'),
            text: b.innerText.replace(/\\s+/g, ' ').trim() }))""")
        check('B', '도안 뽑기 탭 3개 동시 표시(크리스마스·골동품·상시)',
              [t['id'] for t in tabs] == ['winter_preview', 'antique_shop', 'always'],
              tabs)
        check('B', '탭 이름 — 포근한 크리스마스 · 골동품 가게 · 별빛 오두막',
              '포근한 크리스마스' in tabs[0]['text'] and '골동품 가게' in tabs[1]['text']
              and '별빛 오두막' in tabs[2]['text'], tabs)
        check('B', '기본 선택 = 포근한 크리스마스', tabs[0]['sel'] == 'true' and tabs[1]['sel'] == 'false', tabs)

        # 골동품 가게 탭으로 전환
        page.click('#bench .ws-dtab[data-id="antique_shop"]')
        page.wait_for_timeout(400)
        a = page.evaluate("""() => ({
            season: document.getElementById('bench').dataset.season,
            card: document.querySelector('#bench .ws-season').innerText.replace(/\\s+/g, ' ').trim(),
            btns: [...document.querySelectorAll('#bench [data-ws=draw]')].map(b => b.innerText.trim()),
            on: [...document.querySelectorAll('#bench .ws-dtab')].map(b => [b.getAttribute('data-id'), b.getAttribute('aria-selected')]) })""")
        check('B', '골동품 가게 탭 전환 — dataset.season=antique_shop · 기간 표기',
              a['season'] == 'antique_shop' and '골동품 가게' in a['card'] and
              '2027-01-01 ~ 2027-03-01 0시 전까지' in a['card'], a)
        check('B', '골동품 뽑기 버튼 — 1회 3보석 · 10회 30보석',
              a['btns'] == ['1회 뽑기 · 보석 3', '10회 뽑기 · 보석 30'], a['btns'])
        shot(page, '01_workshop_draw_antique_tabs_ko_390')

        # 골동품 뽑기 1회 → 3보석 차감
        page.click('#bench [data-ws=draw][data-id="1"]')
        page.wait_for_timeout(800)
        if page.is_visible('#wsSkip'):
            page.click('#wsSkip')
        page.wait_for_selector('#wsDone', state='visible')
        page.wait_for_timeout(300)
        res_txt = page.inner_text('#wsShow')
        shot(page, '02_workshop_draw_antique_result_ko_390')
        page.click('#wsDone')
        page.wait_for_timeout(450)
        clean(page)
        gem = page.evaluate("() => ClawTown.game.state.workshop.stock.gem")
        plans = page.evaluate("() => Object.keys(ClawTown.game.state.workshop.plans).filter(k => WorkshopData.sets.antique.some(p => p.id === k))")
        check('B', '골동품 뽑기 1회 — 3보석 차감(24→21) · 결과 모달 표시',
              gem == 21 and ('도안 뽑기 결과' in res_txt or '재료 획득' in res_txt),
              {'gem': gem, 'plans': plans, 'res': res_txt[:120]})

        # 상시 탭 — 1보석
        if not page.locator('#bench .ws-panel').count():
            workshop_tab(page, 1)
        page.click('#bench .ws-dtab[data-id="always"]')
        page.wait_for_timeout(400)
        al_tab = page.evaluate("""() => ({
            season: document.getElementById('bench').dataset.season,
            card: document.querySelector('#bench .ws-season').innerText.replace(/\\s+/g, ' ').trim(),
            btns: [...document.querySelectorAll('#bench [data-ws=draw]')].map(b => b.innerText.trim()) })""")
        check('B', '상시 뽑기 탭 — 별빛 오두막 · 1회 1보석 · 10회 10보석',
              al_tab['season'] == 'always_starlit' and '별빛 오두막' in al_tab['card']
              and '상시' in al_tab['card'] and al_tab['btns'] == ['1회 뽑기 · 보석 1', '10회 뽑기 · 보석 10'], al_tab)
        shot(page, '03_workshop_draw_always_ko_390')
        page.click('#bench [data-ws=draw][data-id="1"]')
        page.wait_for_timeout(800)
        if page.is_visible('#wsSkip'):
            page.click('#wsSkip')
        page.wait_for_selector('#wsDone', state='visible')
        page.wait_for_timeout(300)
        page.click('#wsDone')
        page.wait_for_timeout(450)
        clean(page)
        gem2 = page.evaluate("() => ClawTown.game.state.workshop.stock.gem")
        check('B', '상시 뽑기 1회 — 1보석 차감(21→20)', gem2 == 20, gem2)

        # 크리스마스 탭도 여전히 선택 가능
        if not page.locator('#bench .ws-panel').count():
            workshop_tab(page, 1)
        page.click('#bench .ws-dtab[data-id="winter_preview"]')
        page.wait_for_timeout(400)
        w_tab = page.evaluate("""() => ({
            season: document.getElementById('bench').dataset.season,
            btns: [...document.querySelectorAll('#bench [data-ws=draw]')].map(b => b.innerText.trim()) })""")
        check('B', '크리스마스 탭 전환 — 그대로 3보석',
              w_tab['season'] == 'winter_preview' and w_tab['btns'] == ['1회 뽑기 · 보석 3', '10회 뽑기 · 보석 30'], w_tab)

        # 도안 교환 탭 — 열린 시즌 2개 + 상시 39종 · 천장 3분류
        workshop_tab(page, 3)
        ex = page.evaluate("""() => {
          const rows = [...document.querySelectorAll('#bench article')].map(a => {
            const btn = a.querySelector('[data-ws=exchange]');
            return btn ? { id: btn.getAttribute('data-id'), text: a.innerText.replace(/\\s+/g, ' ') } : null;
          }).filter(Boolean);
          const out = {};
          for (const id of ['antique_floor','antique_rest_area','antique_background','antique_room_fx',
                            'xmas_wreath','xmas_sleigh','xmas_shelf','xmas_snow_fx',
                            'starlit_clock','starlit_table','starlit_display','starlit_secret']) {
            const row = rows.find(r => r.id === id);
            const m = row && row.text.match(/한정 조각 (\\d+)개/);
            out[id] = m ? +m[1] : null;
          }
          return { count: rows.length, costs: out,
            enabled: rows.filter(r => { const b = document.querySelector('#bench [data-ws=exchange][data-id="' + r.id + '"]'); return b && !b.disabled; }).length };
        }""")
        want = {'antique_floor': 25, 'antique_rest_area': 50, 'antique_background': 120, 'antique_room_fx': 500,
                'xmas_wreath': 25, 'xmas_sleigh': 50, 'xmas_shelf': 120, 'xmas_snow_fx': 500,
                'starlit_clock': 30, 'starlit_table': 60, 'starlit_display': 150, 'starlit_secret': 600}
        check('B', '도안 교환 목록 39종(크리스마스 13 + 골동품 13 + 상시 13)', ex['count'] == 39, ex['count'])
        check('B', '천장 표기 — 시즌·신규 시즌 25/50/120/500 · 상시 30/60/150/600',
              ex['costs'] == want, ex['costs'])
        shot(page, '04_workshop_exchange_ceiling_ko_390')

        # 골동품 1성 도안 교환 → 조각 25 차감 (앞선 뽑기 결과로 조각이 늘 수 있어 차감액으로 확인)
        before_ex = page.evaluate("() => ClawTown.game.state.workshop.stock.piece")
        page.click('#bench [data-ws=exchange][data-id="antique_floor"]')
        page.wait_for_timeout(650)
        clean(page)
        after = page.evaluate("""() => ({ piece: ClawTown.game.state.workshop.stock.piece,
            plan: ClawTown.game.state.workshop.plans.antique_floor || 0 })""")
        check('B', '골동품 1성 도안 교환 — 조각 25 차감 · 도안 1장',
              before_ex - after['piece'] == 25 and after['plan'] == 1,
              {'before': before_ex, 'after': after})

        # ---------- C) 마이룸 골동품 가게 ----------
        page.evaluate("() => ClawTown.game.setTheme('light')")
        page.evaluate("() => ClawTown.game.showScreen('myroom')")
        page.wait_for_timeout(900)
        clean(page)
        page.wait_for_timeout(900)
        clean(page)   # 오늘의 마을 소식 배너가 닫히는 동안의 반투명 프레임을 피한다
        page.wait_for_timeout(500)
        room = page.evaluate("""() => {
          const items = [...document.querySelectorAll('#mrStageMain .mr-item')].map(el => {
            const img = el.querySelector('img');
            return { id: el.getAttribute('data-item'), slot: el.getAttribute('data-slot'),
              nw: img ? img.naturalWidth : 0, glow: el.querySelectorAll('.mr-lampglow').length };
          });
          const broken = [...document.querySelectorAll('#mrStageMain img')]
            .filter(i => i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src'));
          const wall = document.querySelector('#mrStageMain .mr-wall');
          const floor = document.querySelector('#mrStageMain .mr-floor');
          return { items, broken, plush: document.querySelectorAll('#mrStageMain .mr-plush').length,
            wallBg: wall ? wall.style.backgroundImage : '', floorBg: floor ? floor.style.backgroundImage : '',
            fx: !!document.querySelector('#mrStageMain .mr-fx.mr-fx-stained'),
            stains: document.querySelectorAll('#mrStageMain .mr-stained').length,
            overflow: document.documentElement.scrollWidth - innerWidth };
        }""")
        room_items = [r for r in room['items'] if r['id'].startswith('antique_')]
        check('C', '골동품 12슬롯 렌더(가구 10 + 벽지·바닥) · 12종 이미지 정상 · 깨진 이미지 0',
              len(room_items) == 10 and all(r['nw'] > 0 for r in room_items) and not room['broken']
              and 'antique_background.jpg' in room['wallBg'] and 'antique_floor.jpg' in room['floorBg'],
              {'n': len(room_items), 'wallBg': room['wallBg'], 'floorBg': room['floorBg'], 'broken': room['broken']})
        check('C', '진열 인형 7명(약장 6 + 장식대 1)', room['plush'] == 7, room['plush'])
        check('C', '방 효과 스테인드글라스 빛무리 — .mr-fx-stained · .mr-stained 4겹',
              room['fx'] and room['stains'] == 4, {'fx': room['fx'], 'stains': room['stains']})
        check('C', '가로 넘침 0', room['overflow'] <= 0, room['overflow'])
        shot(page, '05_myroom_antique_day_ko_390')

        page.evaluate("() => ClawTown.game.setTheme('dark')")
        page.wait_for_timeout(1000)
        night = page.evaluate("""() => {
          const glows = {};
          for (const id of ['antique_decor_right', 'antique_wall_right']) {
            const el = document.querySelector('#mrStageMain .mr-item[data-item="' + id + '"]');
            glows[id] = el ? el.querySelectorAll('.mr-lampglow').length : 0;
          }
          return { glows, night: document.getElementById('mrStageMain').classList.contains('night') };
        }""")
        check('C', '밤 모드 — 색유리 꽃등·촛대 발광', night['night'] and night['glows']['antique_decor_right'] >= 1
              and night['glows']['antique_wall_right'] >= 1, night)
        shot(page, '06_myroom_antique_night_ko_390')
        page.evaluate("() => ClawTown.game.setTheme('light')")

        # ---------- D) a3 도감 화면 (자연·판타지관 24종) ----------
        page.evaluate("() => ClawTown.game.showScreen('dex')")
        page.wait_for_timeout(900)
        clean(page)
        dex = page.evaluate("""() => {
          const btns = [...document.querySelectorAll('#dexFilters button, .dex-filter')].map(b => b.innerText.trim());
          return { filters: btns.slice(0, 20) };
        }""")
        # 도감 필터는 a3 전용 검수 스크립트(check_a3_expansion_save.py)가 깊게 확인한다 — 여기서는 화면 건강만.
        shot(page, '07_dex_ko_390')

        # ---------- E) 화면 건강 ----------
        broken_all = page.evaluate("() => [...document.images].filter(i => i.getAttribute('src') && i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src'))")
        check('D', '깨진 이미지 0 (모든 화면)', not broken_all, broken_all[:5])
        check('D', '콘솔 오류 0', not console_errs, console_errs[:5])
        check('D', '페이지 오류 0', not page_errs, page_errs[:5])
        check('D', '같은 출처 실패 요청 0', not req_fails, req_fails[:5])

        b.close()

    ok = sum(1 for c in checks if c[2])
    print('\n총 %d항목 · 통과 %d · 실패 %d' % (len(checks), ok, len(checks) - ok))
    print('스크린샷:', OUT)
    if ok != len(checks):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
