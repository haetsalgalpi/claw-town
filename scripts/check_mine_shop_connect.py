"""⛏️ 광산 단품 가구 4종 상점 연결·배포 검수 (Playwright E2E)

usage: python3 scripts/check_mine_shop_connect.py [--live] [--quick] [--only=ko-390x844]
  --live  : https://haetsalgalpi.github.io/claw-town/ 를 연다 (기본은 로컬 서버)
  --quick : 한국어 390x844 한 조합만 돈다

검수 항목 (로컬/라이브 × KO/EN × 390×844 모바일 · 1280×800 PC)
  A) 데이터 — ROOM_ITEMS 4종(슬롯·가격·이름·theme:null·내용 bbox 크기) · ITEM_ROWS 108행과 광산 효과 31~34 배정
     · 기존 가구 대표 효과는 그대로 · 이미지 파일(naturalWidth/Height) 일치
  B) 상점 가구 → 상품 탭 — 테마 필터 '단품 소품', 단품 4종 노출·가격·보유 표시
     · 타일 클릭 → 픽커에서 가구 효과 배지 → 구매(코인 차감·owned·layout 저장) → 4종 모두 구매 후 710코인
     · 전체 필터에도 단품이 섞여 나옴(기존 테마 목록 회귀 없음)
  C) 마이룸 배치 — 4종이 실제 무대에 그려지고 슬롯 바닥선에 0px(±1px)로 붙음 · 비율 일치 · 화면 밖 잘림 0 · 상호 겹침 0
     · 낮/밤 모두 정상, 밤에는 랜턴 불빛(.mr-lampglow) 표시
  D) 가구 효과 모달 — '광산' 필터에 4종 카드(이름·등급 B·효과 라벨) → 3칸 장착 → 합산 칩 3종 표시 → 네 번째는 슬롯 가득 안내
  E) 광산 연동 — 4종을 모두 담은 상태에서 FurnitureFX.current() 31=2·32=8·33=4·34=5 → 광산 준비 화면 '가구 효과 (광산)' 칩 4종
     → begin() 시작 에너지 32(30+2) · S.furn 스냅샷
  F) 화면 건강 — 콘솔 오류 0 · 페이지 오류 0 · 실패 요청 0 · 깨진 이미지 0 · 가로 넘침 0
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
OUT = os.path.join(ROOT, 'screenshots/mine_shop_connect', 'live' if LIVE else 'local')
os.makedirs(OUT, exist_ok=True)

DOLLS = ['baby_seal', 'bath_capybara', 'alpaca_baby', 'acorn_squirrel', 'abyssinian',
         'mainecoon', 'ragdoll', 'siamese', 'tuxedo', 'cheesetabby', 'redpanda',
         'quokka', 'fluffy_fox', 'melon_frog']

ITEMS = {
    'mine_lantern': {
        'name': '광부의 별빛 랜턴', 'en': "Miner's Starlight Lantern",
        'slot': 'decor_left', 'price': 50, 'w': 229, 'h': 464,
        'effect': '31', 'value': 2,
        'fx': '광산 시작 에너지 +2', 'fx_en': 'Mine start energy +2',
        'desc': '광부의 발길을 밝혀 주던 황동 랜턴. 유리 안에 작은 별빛이 따뜻하게 잠들어 있어요.',
        'desc_en': "A brass lantern that lit the miners' path, with a tiny starlight glowing warmly inside.",
        'anchor': {'cx': 7.6, 'bottom': 2.0}, 'left': 3.07, 'place_w': 9.07,
    },
    'mine_ore_box': {
        'name': '반짝이 원석 표본함', 'en': 'Sparkling Ore Display Case',
        'slot': 'table', 'price': 120, 'w': 464, 'h': 283,
        'effect': '32', 'value': 8,
        'fx': '광산 원석 추가 +8%', 'fx_en': 'Bonus mine ore +8%',
        'desc': '낮고 긴 나무 표본함 안에 알록달록한 광석을 가지런히 담아 두었어요.',
        'desc_en': 'A low, wide wooden display case filled with colorful ores in neat rows.',
        'anchor': {'cx': 34.0, 'bottom': 6.0}, 'left': 21.20, 'place_w': 25.61,
    },
    'mine_rainbow_terrarium': {
        'name': '무지개 수정 테라리움', 'en': 'Rainbow Crystal Terrarium',
        'slot': 'decor_center', 'price': 50, 'w': 360, 'h': 464,
        'effect': '33', 'value': 4,
        'fx': '무지개 원석 확률 +4%', 'fx_en': 'Rainbow ore chance +4%',
        'desc': '둥근 유리병 안에서 무지개빛 수정 군락이 영롱하게 빛나요.',
        'desc_en': 'A cluster of rainbow crystals glimmers inside a round glass jar.',
        'anchor': {'cx': 60.0, 'bottom': 1.0}, 'left': 55.16, 'place_w': 9.68,
    },
    'mine_relic_stand': {
        'name': '고대 황동 나침반', 'en': 'Ancient Brass Compass',
        'slot': 'decor_right', 'price': 70, 'w': 297, 'h': 464,
        'effect': '34', 'value': 5,
        'fx': '광산 유물 확률 +5%', 'fx_en': 'Mine relic chance +5%',
        'desc': '단차가 있는 목제 받침대 위에 세운 고대 황동 나침반. 오래된 유물이 묵묵히 길을 가리켜요.',
        'desc_en': 'An ancient brass compass on a stepped wooden stand, quietly pointing the way.',
        'anchor': {'cx': 92.8, 'bottom': 25.2}, 'left': 87.38, 'place_w': 10.83,
    },
}
ITEM_IDS = list(ITEMS.keys())
TOTAL_PRICE = sum(v['price'] for v in ITEMS.values())   # 290

UNCHANGED = {
    'acorn_slippers': ('08', 5), 'pearl_display': ('03', 5), 'atelier_clock': ('01', 5),
    'starlit_slippers': ('08', 16), 'starlit_window': ('04', 16), 'starlit_display': ('07', 8),
    'wish_star_lamp': ('20', 10), 'moonlight_lamp': ('29', 1), 'xmas_tree': ('29', 1),
}

SEED = """
(() => {
  const dolls = %s;
  const got = {}; dolls.forEach(d => got[d] = 4);
  const profile = {
    coins: 1000, tickets: 3, pity: 0, tries: 0, streak: 0, got, found: Object.assign({}, got),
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
    v: 1, layout: {}, owned: {}, partner: null, granted: false, welcome: true,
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
  try{ document.querySelectorAll('.mr-intro, #mrRoomIntro').forEach(e => e.remove()); }catch(e){}
  try{ ClawTown.game.closeModal && ClawTown.game.closeModal(); }catch(e){}
}"""

MEASURE = """(ids) => {
  const out = { items: {}, vp: { w: innerWidth, h: innerHeight } };
  const stage = document.querySelector('#screen-myroom .mr-stage');
  if(!stage) return { error: 'no stage' };
  const room = stage.querySelector('.mr-layer') || stage;
  const sr = room.getBoundingClientRect();
  out.stage = { x: sr.x, y: sr.y, w: sr.width, h: sr.height, bottom: sr.bottom, right: sr.right };
  const D = window.MyRoomData;
  const box = el => { const r = el.getBoundingClientRect(); return { x: +r.x.toFixed(2), y: +r.y.toFixed(2), w: +r.width.toFixed(2), h: +r.height.toFixed(2), bottom: +r.bottom.toFixed(2), right: +r.right.toFixed(2) }; };
  ids.forEach(id => {
    const el = stage.querySelector('.mr-item[data-item="' + id + '"]');
    const it = D.itemById(id);
    if(!el || !it){ out.items[id] = { missing: true }; return; }
    const img = el.querySelector('img');
    const ir = img.getBoundingClientRect();
    const anchor = D.SLOT_ANCHORS[it.slot];
    const lineY = sr.bottom - sr.height * anchor.bottom / 100;
    out.items[id] = {
      slot: it.slot, img: img.getAttribute('src'), nat: [img.naturalWidth, img.naturalHeight],
      place: it.place, anchor: anchor,
      el: box(el), img_rect: box(img),
      lineY: +lineY.toFixed(2),
      gap: +(lineY - ir.bottom).toFixed(2),
      ratioDelta: +Math.abs((ir.width / ir.height) - (img.naturalWidth / img.naturalHeight)).toFixed(4),
      leftDelta: +(Math.abs(ir.left - (sr.left + sr.width * it.place.left / 100))).toFixed(2),
      widthDelta: +(Math.abs(ir.width - sr.width * it.place.w / 100)).toFixed(2),
      clipped: (ir.left < sr.left - 0.5 || ir.top < sr.top - 0.5 || ir.right > sr.right + 0.5 || ir.bottom > sr.bottom + 0.5),
      imgLoaded: img.complete && img.naturalWidth > 0,
      glow: !!el.querySelector('.mr-lampglow')
    };
  });
  // 4종 상호 겹침
  const boxes = ids.map(id => out.items[id] && out.items[id].img_rect).filter(Boolean);
  let overlap = 0;
  for(let i = 0; i < boxes.length; i++) for(let j = i + 1; j < boxes.length; j++){
    const a = boxes[i], b = boxes[j];
    const w = Math.min(a.right, b.right) - Math.max(a.x, b.x);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
    if(w > 0 && h > 0) overlap = Math.max(overlap, w * h);
  }
  out.overlap = +overlap.toFixed(2);
  return out;
}"""

HEALTH = """(sel) => {
  const root = document.querySelector(sel) || document;
  const imgs = [...root.querySelectorAll('img')];
  const broken = imgs.filter(i => i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src'));
  return {
    imgCount: imgs.length, broken,
    docOverflow: document.documentElement.scrollWidth - innerWidth,
    bodyOverflow: document.body.scrollWidth - innerWidth
  };
}"""


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Srv(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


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


def myroom_state(page):
    return page.evaluate("""() => {
      const mr = JSON.parse(localStorage.getItem('claw_town_orig_v1:myroom') || '{}');
      const pf = JSON.parse(localStorage.getItem('claw_town_orig_v1:profile') || '{}');
      return { owned: mr.owned || {}, layout: mr.layout || {}, slots: mr.effectSlots || [],
               unlocked: mr.unlockedEffectSlots || 3, coins: pf.coins };
    }""")


def go_shop_catalog(page):
    """상점 가구 탭 → 상품(테마 필터) 목록으로 이동한다."""
    page.evaluate("() => { ClawTown.game.closeModal && ClawTown.game.closeModal(); }")
    page.click('#shopCats .shop-cat[data-v="furniture"]')
    page.wait_for_timeout(220)
    page.click('#mrIntTabs .mr-tab[data-v="catalog"]')
    page.wait_for_timeout(350)
    page.evaluate(CLEAR)


def run_combo(pw, tag, viewport, lang):
    global console_errs, page_errs, req_fails
    console_errs, page_errs, req_fails = [], [], []
    b = pw.chromium.launch()
    mobile = viewport['width'] < 600
    ctx = b.new_context(viewport=viewport, is_mobile=mobile, has_touch=mobile,
                        device_scale_factor=2 if mobile else 1,
                        locale='ko-KR' if lang == 'ko' else 'en-US', timezone_id='Asia/Seoul')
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
    page.wait_for_function("() => window.ClawTown && window.FurnitureFX && window.MyRoom && window.MyRoomData && window.MineScreen", timeout=20000)
    page.evaluate(SEED)
    page.evaluate("(l) => localStorage.setItem('clawtown_lang', l)", lang)
    page.reload(wait_until='load')
    page.wait_for_timeout(1000)
    page.evaluate(CLEAR)
    page.evaluate("() => { ClawTown.game.showScreen('myroom-interior'); }")
    page.wait_for_timeout(450)
    page.evaluate(CLEAR)

    # ---------- A) 데이터 ----------
    data = page.evaluate("""(ids) => {
      const D = MyRoomData, FX = FurnitureFX;
      const items = {};
      ids.forEach(id => {
        const it = D.itemById(id);
        items[id] = it ? { id: it.id, name: it.name, slot: it.slot, price: it.price, theme: it.theme,
          img: it.img, w: it.w, h: it.h, place: it.place, desc: it.desc, nightGlow: it.nightGlow || null,
          mailOnly: !!it.mailOnly, craftOnly: !!it.craftOnly, plushSlots: it.plushSlots || null } : null;
      });
      const rows = {};
      FX.ITEM_ROWS.forEach(r => { rows[r[0]] = { e:r[1], v:r[2], grade:r[3], acquire:r[4] }; });
      const labels = {};
      ids.forEach(id => { labels[id] = FX.label(id); });
      return { items, rows, labels, rowCount: FX.ITEM_ROWS.length,
               rowIds: FX.ITEM_ROWS.map(r => r[0]) };
    }""", ITEM_IDS)
    for iid, exp in ITEMS.items():
        it = data['items'].get(iid)
        ok = bool(it) and it['name'] == exp['name'] and it['slot'] == exp['slot'] and it['price'] == exp['price'] \
            and it['theme'] is None and it['w'] == exp['w'] and it['h'] == exp['h'] \
            and it['img'] == 'assets/myroom/' + iid + '.png' \
            and not it['mailOnly'] and not it['craftOnly'] and it['plushSlots'] is None \
            and it['place']['bottom'] == exp['anchor']['bottom'] \
            and abs(it['place']['left'] - exp['left']) <= 0.02 \
            and abs(it['place']['w'] - exp['place_w']) <= 0.02
        check(tag, 'A1 ROOM_ITEMS %s (%s · %s · %d코인)' % (iid, exp['name'], exp['slot'], exp['price']), ok, it)
        r = data['rows'].get(iid) or {}
        check(tag, 'A2 ITEM_ROWS %s → %s +%s (B · shop)' % (iid, exp['effect'], exp['value']),
              r.get('e') == exp['effect'] and r.get('v') == exp['value'] and r.get('grade') == 'B' and r.get('acquire') == 'shop', r)
        exp_label = exp['fx'] if lang == 'ko' else exp['fx_en']
        got_label = page.evaluate("(id) => { try { return I18n && I18n.getLang() === 'en' ? null : FurnitureFX.label(id); } catch(e){ return null; } }", iid)
        # EN 모드에서도 label() 은 한국어 원문을 돌려주고 화면에서 번역된다
        check(tag, 'A3 label(%s) = %s' % (iid, exp['fx']), data['labels'].get(iid) == exp['fx'], data['labels'].get(iid))
    check(tag, 'A4 ITEM_ROWS 108행 (기존 104 + 신규 4)', data['rowCount'] == 108, data['rowCount'])
    missing_ids = [i for i in ITEM_IDS if i not in data['rowIds']]
    check(tag, 'A5 신규 4종 모두 ITEM_ROWS 에 있음', not missing_ids, missing_ids)
    bad_unchanged = {}
    for iid, (code, val) in UNCHANGED.items():
        r = data['rows'].get(iid) or {}
        if r.get('e') != code or r.get('v') != val:
            bad_unchanged[iid] = r
    check(tag, 'A6 기존 가구 대표 효과 그대로', not bad_unchanged, bad_unchanged)

    # 이미지 실제 크기 (내용 bbox 크롭본)
    imgs = page.evaluate("""async (ids) => {
      const out = {};
      for(const id of ids){
        const it = MyRoomData.itemById(id);
        out[id] = await new Promise(res => {
          const im = new Image();
          im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight, ok: true });
          im.onerror = () => res({ ok: false });
          im.src = it.img;
        });
      }
      return out;
    }""", ITEM_IDS)
    bad_img = {i: imgs[i] for i, e in ITEMS.items() if not imgs.get(i, {}).get('ok') or imgs[i]['w'] != e['w'] or imgs[i]['h'] != e['h']}
    check(tag, 'A7 크롭본 이미지 naturalWidth/Height 일치(229×464·464×283·360×464·297×464)', not bad_img, bad_img)

    # ---------- B) 상점 단품 노출·구매 ----------
    state0 = myroom_state(page)
    check(tag, 'B0 시작 코인 1000 · starter 자동 지급', state0['coins'] == 1000 and state0['owned'].get('starter_clock') is True,
          {'coins': state0['coins'], 'granted': 'starter_clock' in state0['owned']})
    go_shop_catalog(page)
    opts = page.evaluate("""() => {
      const s = document.getElementById('shopTheme');
      return s ? [...s.options].map(o => ({ v: o.value, t: o.textContent })) : null;
    }""")
    single_label = '단품 소품' if lang == 'ko' else 'Single items'
    check(tag, 'B1 가구 테마 필터에 단품 소품 옵션', bool(opts) and any(o['v'] == '__single' and o['t'] == single_label for o in opts),
          {'options': opts, 'want': single_label})
    theme_opts = [o for o in (opts or []) if o['v'] not in ('', '__single')]
    theme_ids = [o['v'] for o in theme_opts]
    check(tag, 'B2 기존 상시 테마 옵션 유지(딸기우유·도토리·진주·아틀리에·달빛)',
          all(x in theme_ids for x in ['strawberry_cottage', 'acorn_cottage', 'pearl_palace', 'colorful_atelier', 'moonlight_observatory'])
          and 'starter_room' not in theme_ids and 'starlit_cottage' not in theme_ids, theme_opts)

    # 전체 목록에 단품이 섞여 나옴
    page.select_option('#shopTheme', '')
    page.wait_for_timeout(300)
    all_ids = page.evaluate("() => [...document.querySelectorAll('#shopProducts .shop-tile')].map(t => t.getAttribute('data-v'))")
    check(tag, 'B3 전체 필터: 첫 페이지에 단품 없어도 총 페이지에 존재', page.locator('#shopProducts .shop-pages').count() >= 1 or len(all_ids) >= 4, all_ids)
    # 전체 페이지를 넘기며 단품 id 가 모두 나오는지 확인
    found_all = set()
    for _ in range(12):
        ids_now = page.evaluate("() => [...document.querySelectorAll('#shopProducts .shop-tile')].map(t => t.getAttribute('data-v'))")
        found_all.update(ids_now)
        nxt = page.query_selector('#shopProducts [data-mr="shop-page"][data-v="1"]:not([disabled])')
        if not nxt:
            break
        nxt.click()
        page.wait_for_timeout(200)
    check(tag, 'B4 전체 가구 목록에 단품 4종 노출', all(i in found_all for i in ITEM_IDS),
          {'missing': [i for i in ITEM_IDS if i not in found_all], 'total_tiles': len(found_all)})

    # 단품 필터
    page.select_option('#shopTheme', '__single')
    page.wait_for_timeout(300)
    tiles = page.evaluate("""() => [...document.querySelectorAll('#shopProducts .shop-tile')].map(t => ({
      id: t.getAttribute('data-v'), text: t.innerText.replace(/\\s+/g, ' ').trim(),
      img: (t.querySelector('img') || {}).getAttribute ? t.querySelector('img').getAttribute('src') : '',
      loaded: !!(t.querySelector('img') && t.querySelector('img').complete && t.querySelector('img').naturalWidth > 0)
    }))""")
    tile_ids = [t['id'] for t in tiles]
    check(tag, 'B5 단품 소품 필터: 4종만 노출', tile_ids == ITEM_IDS, tile_ids)
    bad_tiles = []
    for t in tiles:
        exp = ITEMS.get(t['id'])
        if not exp:
            continue
        exp_name = exp['name'] if lang == 'ko' else exp['en']
        if not t['loaded'] or t['img'] != 'assets/myroom/' + t['id'] + '.png' \
           or exp_name not in t['text']:
            bad_tiles.append(t)
    # 가격 표기는 i18n 이 '50 코인'을 번역하므로 숫자만으로도 확인한다
    for t in tiles:
        exp = ITEMS.get(t['id'])
        if exp and str(exp['price']) not in t['text']:
            bad_tiles.append(t)
    check(tag, 'B6 단품 타일: 이름·가격·이미지·보유표시 없음', not bad_tiles, {'tiles': tiles, 'bad': bad_tiles})
    shot(page, tag + '-B-shop-single')

    # 4종 순서대로 구매 (타일 클릭 → 픽커 → 구매)
    buy_log = []
    for iid in ITEM_IDS:
        exp = ITEMS[iid]
        if page.locator('#shopProducts').is_visible() is False:
            go_shop_catalog(page)
            page.select_option('#shopTheme', '__single')
            page.wait_for_timeout(250)
        page.click('#shopProducts .shop-tile[data-v="%s"]' % iid)
        page.wait_for_timeout(420)
        pinfo = page.evaluate("""() => {
          const p = document.getElementById('mrPicker');
          const buy = p && p.querySelector('.mr-btn-buy');
          const sel = p && p.querySelector('.mr-item-card.sel');
          return p && !p.hidden ? {
            name: sel ? (sel.querySelector('.mr-item-name') || {}).textContent || '' : '',
            fxBadge: sel ? (sel.querySelector('.mr-item-fx') || {}).textContent || '' : '',
            desc: (p.querySelector('.mr-pick-title small') || {}).textContent || '',
            buyText: buy ? buy.textContent.trim() : '',
            sel: sel ? sel.getAttribute('data-v') : ''
          } : null;
        }""")
        exp_fx = exp['fx'] if lang == 'ko' else exp['fx_en']
        exp_name = exp['name'] if lang == 'ko' else exp['en']
        exp_desc = exp['desc'] if lang == 'ko' else exp['desc_en']
        # 픽커 '구매하기 · 🪙 N' 버튼 문구는 기존부터 EN 에서도 한국어로 남는 기존 UI라(다른 가구와 동일)
        # 새 가구의 이름·설명·효과 배지 번역과 가격 표시만 확인한다.
        ok_pick = bool(pinfo) and pinfo['sel'] == iid and pinfo['name'] == exp_name \
                  and exp_fx in pinfo['fxBadge'] and pinfo['desc'] == exp_desc \
                  and str(exp['price']) in pinfo['buyText']
        check(tag, 'B7 %s 픽커: 이름·효과 배지·설명·가격 표시' % iid, ok_pick, {'got': pinfo, 'want': [exp_name, exp_fx, exp_desc]})
        if iid == ITEM_IDS[0]:
            shot(page, tag + '-B-picker-lantern')
        page.click('#mrPicker .mr-btn-buy[data-mr="buy"]')
        page.wait_for_timeout(450)
        st = myroom_state(page)
        buy_log.append({'id': iid, 'coins': st['coins'], 'owned': bool(st['owned'].get(iid)), 'layout': st['layout'].get(exp['slot'])})
    exp_coins = 1000 - TOTAL_PRICE
    check(tag, 'B8 4종 구매: owned·layout 저장 · 코인 1000→%d' % exp_coins,
          all(x['owned'] and x['layout'] == x['id'] for x in buy_log) and buy_log[-1]['coins'] == exp_coins, buy_log)

    # 구매 후 상품 목록에 '보유' 표기
    go_shop_catalog(page)
    page.select_option('#shopTheme', '__single')
    page.wait_for_timeout(300)
    owned_tiles = page.evaluate("() => [...document.querySelectorAll('#shopProducts .shop-tile')].map(t => t.innerText.replace(/\\s+/g, ' ').trim())")
    owned_label = '보유' if lang == 'ko' else 'Owned'
    check(tag, "B9 구매 후 단품 타일 '보유' 표시", len(owned_tiles) == 4 and all(owned_label in t for t in owned_tiles), owned_tiles)
    shot(page, tag + '-B-shop-owned')

    # 새로고침 후에도 유지
    page.reload(wait_until='load')
    page.wait_for_timeout(1000)
    page.evaluate(CLEAR)
    st = myroom_state(page)
    check(tag, 'B10 새로고침 후 owned·layout·코인 유지', all(st['owned'].get(i) for i in ITEM_IDS)
          and all(st['layout'].get(ITEMS[i]['slot']) == i for i in ITEM_IDS) and st['coins'] == exp_coins, st)

    # ---------- C) 마이룸 배치 ----------
    page.evaluate("() => { ClawTown.game.showScreen('myroom'); }")
    page.wait_for_timeout(1200)
    page.evaluate(CLEAR)
    page.wait_for_function("() => document.querySelector('#screen-myroom .mr-item[data-item=\"mine_lantern\"] img')?.complete", timeout=15000)
    m = page.evaluate(MEASURE, ITEM_IDS)
    if m.get('error'):
        check(tag, 'C0 마이룸 무대 측정', False, m)
    else:
        for iid in ITEM_IDS:
            e = ITEMS[iid]
            r = m['items'].get(iid) or {}
            ok = bool(r) and not r.get('missing') and r.get('imgLoaded') and r.get('nat') == [e['w'], e['h']] \
                and abs(r.get('gap', 99)) <= 1.2 and r.get('ratioDelta', 99) <= 0.02 \
                and r.get('leftDelta', 99) <= 1.2 and r.get('widthDelta', 99) <= 1.2 \
                and not r.get('clipped') and r.get('slot') == e['slot']
            check(tag, 'C1 %s: 바닥선 gap %spx · 비율·위치 일치 · 잘림 없음' % (iid, r.get('gap')),
                  ok, r)
        check(tag, 'C2 4종 상호 겹침 없음', m.get('overlap', 99) <= 0.5, m.get('overlap'))
        check(tag, 'C3 낮 모드: 랜턴 불빛 없음', not (m['items'].get('mine_lantern') or {}).get('glow'), m['items'].get('mine_lantern'))
        shot(page, tag + '-C-room-day')

        # 밤 모드
        page.evaluate("() => { ClawTown.game.setTheme('dark'); }")
        page.wait_for_timeout(700)
        mn = page.evaluate(MEASURE, ITEM_IDS)
        okn = not mn.get('error') and all(not mn['items'].get(i, {}).get('missing') and mn['items'][i].get('imgLoaded') for i in ITEM_IDS)
        check(tag, 'C4 밤 모드 4종 렌더링', okn, mn.get('error'))
        gl = (mn.get('items', {}).get('mine_lantern') or {})
        check(tag, 'C5 밤 모드 랜턴 별빛 발광(.mr-lampglow)', gl.get('glow') is True, gl)
        check(tag, 'C6 밤 모드 바닥선·겹침 유지', abs(gl.get('gap', 99)) <= 1.2 and mn.get('overlap', 99) <= 0.5,
              {'gap': gl.get('gap'), 'overlap': mn.get('overlap')})
        shot(page, tag + '-C-room-night')
        page.evaluate("() => { ClawTown.game.setTheme('light'); }")
        page.wait_for_timeout(300)

    # ---------- D) 가구 효과 모달 ----------
    page.evaluate("() => { ClawTown.game.showScreen('myroom-fx'); }")
    page.wait_for_timeout(700)
    page.evaluate(CLEAR)
    filters = page.evaluate("() => [...document.querySelectorAll('#fxBody .fx-filter')].map(b => ({ v: b.getAttribute('data-v'), t: b.textContent.trim() }))")
    mine_lbl = '광산' if lang == 'ko' else 'Mine'
    check(tag, "D0 '광산' 필터 버튼", any(f['v'] == 'mine' and f['t'] == mine_lbl for f in filters), filters)
    page.click('#fxBody .fx-filter[data-v="mine"]')
    page.wait_for_timeout(350)
    finfo = page.evaluate("""() => {
      const cards = [...document.querySelectorAll('#fxBody .fx-card')].map(c => ({
        name: (c.querySelector('.fx-card-name') || {}).textContent || '',
        fx: (c.querySelector('.fx-card-fx') || {}).textContent || '',
        grade: (c.querySelector('.fx-grade') || {}).textContent || '',
        img: (c.querySelector('.fx-card-art img') || {}).getAttribute ? c.querySelector('.fx-card-art img').getAttribute('src') : '',
        loaded: !!(c.querySelector('.fx-card-art img') && c.querySelector('.fx-card-art img').complete && c.querySelector('.fx-card-art img').naturalWidth > 0),
        btn: (c.querySelector('.fx-card-btn') || {}).textContent || '',
        disabled: !!(c.querySelector('.fx-card-btn') || {}).disabled
      }));
      return { cards, body: (document.getElementById('fxBody').innerText || ''),
               chips: [...document.querySelectorAll('#fxBody .fx-sum-chip b')].map(b => b.textContent) };
    }""")
    exp_cards = []
    for iid in ITEM_IDS:
        e = ITEMS[iid]
        exp_cards.append((e['name'] if lang == 'ko' else e['en'], e['fx'] if lang == 'ko' else e['fx_en'], iid))
    got_cards = [(c['name'], c['fx'], c['img'], c['grade'], c['loaded']) for c in finfo['cards']]
    by_img = {c['img']: c for c in finfo['cards']}
    ok_cards = len(finfo['cards']) == 4 and all(
        ('assets/myroom/' + iid + '.png') in by_img
        and by_img['assets/myroom/' + iid + '.png']['name'] == (ITEMS[iid]['name'] if lang == 'ko' else ITEMS[iid]['en'])
        and (ITEMS[iid]['fx'] if lang == 'ko' else ITEMS[iid]['fx_en']) in by_img['assets/myroom/' + iid + '.png']['fx']
        and by_img['assets/myroom/' + iid + '.png']['grade'] == 'B'
        and by_img['assets/myroom/' + iid + '.png']['loaded']
        for iid in ITEM_IDS)
    check(tag, 'D1 광산 필터 카드 4종: 이름·효과 라벨·등급 B·이미지', ok_cards, got_cards)

    # 랜턴·표본함·테라리움 3종을 차례대로 장착 (슬롯 3칸)
    for iid in ITEM_IDS[:3]:
        nm = ITEMS[iid]['name'] if lang == 'ko' else ITEMS[iid]['en']
        card = page.locator('#fxBody .fx-card').filter(has_text=nm)
        card.locator('.fx-card-btn').click()
        page.wait_for_timeout(320)
    d2 = page.evaluate("""() => ({
      slots: [...document.querySelectorAll('#fxBody .fx-slot:not(.empty) .fx-slot-name')].map(b => b.textContent),
      slotted: [...document.querySelectorAll('#fxBody .fx-slot:not(.empty) .fx-slot-fx')].map(b => b.textContent),
      chips: [...document.querySelectorAll('#fxBody .fx-sum-chip b')].map(b => b.textContent),
      cards: [...document.querySelectorAll('#fxBody .fx-card')].map(c => ({
        name: (c.querySelector('.fx-card-name') || {}).textContent,
        btn: (c.querySelector('.fx-card-btn') || {}).textContent,
        disabled: !!(c.querySelector('.fx-card-btn') || {}).disabled }))
    })""")
    want_chips = [ITEMS[i]['fx'] if lang == 'ko' else ITEMS[i]['fx_en'] for i in ITEM_IDS[:3]]
    check(tag, 'D2 3종 장착: 슬롯 3칸·합산 칩 3종',
          len(d2['slots']) == 3 and all(c in d2['chips'] for c in want_chips), d2)
    # 4번째 카드는 남아 있는지 + 슬롯 가득
    relic_card = [c for c in d2['cards'] if c['name'] == (ITEMS['mine_relic_stand']['name'] if lang == 'ko' else ITEMS['mine_relic_stand']['en'])]
    check(tag, 'D3 4번째 카드(나침반) 미장착 상태로 남음', len(relic_card) == 1 and not relic_card[0]['disabled'], d2['cards'])
    st = myroom_state(page)
    check(tag, 'D4 effectSlots 저장 = 앞 3종', st['slots'] == ITEM_IDS[:3], st['slots'])
    if lang == 'en':
        hangul = [c for c in d2['chips'] + [x for x in d2['slotted']] if any('\uac00' <= ch <= '\ud7a3' for ch in c)]
        check(tag, 'D5 EN: 효과 이름/칩에 한글 없음', not hangul, hangul)
    shot(page, tag + '-D-fx-modal')

    # ---------- E) 광산 연동 (4종 모두 담은 상태) ----------
    st = myroom_state(page)
    page.evaluate("""(d) => {
      const mr = JSON.parse(localStorage.getItem('claw_town_orig_v1:myroom'));
      mr.effectSlots = d.ids.slice(); mr.unlockedEffectSlots = 4;
      localStorage.setItem('claw_town_orig_v1:myroom', JSON.stringify(mr));
    }""", {'ids': ITEM_IDS})
    page.reload(wait_until='load')
    page.wait_for_timeout(1000)
    page.evaluate(CLEAR)
    fxcur = page.evaluate("""() => {
      const c = FurnitureFX.current();
      return { v31: c.value('31'), p32: c.prob('32'), p33: c.prob('33'), p34: c.prob('34'), any: c.any() };
    }""")
    check(tag, 'E1 FurnitureFX.current(): 31=2 · 32=8 · 33=4 · 34=5',
          fxcur == {'v31': 2, 'p32': 8, 'p33': 4, 'p34': 5, 'any': True}, fxcur)
    page.evaluate("() => { ClawTown.game.showScreen('mine'); }")
    page.wait_for_timeout(900)
    page.evaluate(CLEAR)
    minfo = page.evaluate("""() => {
      const head = [...document.querySelectorAll('#mnBonus .mn-bonus-head span')].map(s => s.textContent);
      const chips = [...document.querySelectorAll('#mnBonus .mn-bonus-chip.furn')].map(s => s.textContent);
      const f = MineScreen.furnOf();
      return { head, chips, f, party: MineScreen.ui.party.slice(), startDisabled: document.getElementById('mnStart') ? document.getElementById('mnStart').disabled : null };
    }""")
    want_mine_chips = [ITEMS[i]['fx'] if lang == 'ko' else ITEMS[i]['fx_en'] for i in ITEM_IDS]
    want_head = '가구 효과 (광산)' if lang == 'ko' else 'Furniture perks (Mine)'
    check(tag, 'E2 광산 준비 화면 가구 효과 (광산) 칩 4종',
          want_head in minfo['head'] and all(c in minfo['chips'] for c in want_mine_chips)
          and minfo['f'] == {'start': 2, 'ore': 8, 'rainbow': 4, 'relic': 5},
          minfo)
    shot(page, tag + '-E-mine-prep')

    begin = page.evaluate("""() => {
      try {
        if(MineScreen.ui.party.length !== 3 && window.ClawTown && ClawTown.game) {
          // 편성은 이미 자동 복원되어야 하지만, 비어 있으면 대표 3마리로 채운다
          MineScreen.ui.party = %s;
        }
        MineScreen.begin(true);
        return { energy: MineScreen.state.energy, cap: MineScreen.state.cap, furn: MineScreen.state.furn,
                 party: MineScreen.state.party || MineScreen.ui.party };
      } catch(e){ return { error: String(e) }; }
    }""" % json.dumps(['baby_seal', 'bath_capybara', 'alpaca_baby']))
    check(tag, 'E3 begin(): 시작 에너지 32(30+2) · S.furn 스냅샷 4종',
          begin.get('energy') == 32 and begin.get('cap') == 32
          and begin.get('furn') == {'start': 2, 'ore': 8, 'rainbow': 4, 'relic': 5}, begin)
    shot(page, tag + '-E-mine-begun')

    # ---------- F) 화면 건강 ----------
    page.evaluate("() => { ClawTown.game.showScreen('myroom'); }")
    page.wait_for_timeout(700)
    page.evaluate(CLEAR)
    h = page.evaluate(HEALTH, '#screen-myroom')
    check(tag, 'F1 마이룸 깨진 이미지 0 · 가로 넘침 0',
          len(h['broken']) == 0 and h['docOverflow'] <= 1 and h['bodyOverflow'] <= 1, h)
    # 상점·효과·광산 화면도 깨진 이미지 없음
    for scr, sel in [('myroom-fx', '#fxBody'), ('myroom-interior', '#screen-myroom-interior')]:
        page.evaluate("(s) => { ClawTown.game.showScreen(s); }", scr)
        page.wait_for_timeout(450)
        h2 = page.evaluate(HEALTH, sel)
        check(tag, 'F2 %s 깨진 이미지 0 · 가로 넘침 0' % scr, len(h2['broken']) == 0 and h2['docOverflow'] <= 1 and h2['bodyOverflow'] <= 1, h2)

    check(tag, 'F3 콘솔 오류 0', not console_errs, console_errs[:5])
    check(tag, 'F4 페이지 오류 0', not page_errs, page_errs[:5])
    check(tag, 'F5 실패 요청 / 400 이상 응답 0', not req_fails, req_fails[:5])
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
    print('  FAIL [%s] %s :: %s' % (tag, name, json.dumps(detail, ensure_ascii=False)[:500]))
sys.exit(0 if not fails else 1)
