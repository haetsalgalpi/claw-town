#!/usr/bin/env python3
"""🛒 클로 타운 상점 — 판매 탭(정원 재료 + 광산 재료 · 수량 직접 입력) 검증.

  python3 scripts/check_shop_sell.py                  # 로컬 (저장소 루트 정적 서버 · 외부 요청/클라우드 쓰기 차단)
  python3 scripts/check_shop_sell.py live [URL]       # 라이브 (기본 https://haetsalgalpi.github.io/claw-town/)

검증 항목
  a) 상점 카테고리 탭에 '💰 판매'가 생기고, 판매 탭이 모바일(390×844)·PC(1280×800)에서 깨짐·가로 넘침 없이 열린다.
  b) 판매 탭에 정원 재료 3종(몽글솜 5·실타래 8·자투리 원단 12)과 광산 재료 2종(일반 원석 4·무지개 원석 30)이
     아이콘·보유 수량·개당 판매가와 − / 숫자 입력칸 / + / 최대 + 판매(+N🪙) 버튼으로 보인다.
  c) 수량 직접 입력: 숫자를 넣으면 미리 보기(+N🪙)가 바로 바뀌고, 보유 수량을 넘으면 자동 클램핑,
     0·음수·빈 값은 판매 버튼을 잠그며 포커스를 벗어나면 1로 맞춘다. +/−/최대 버튼이 1~보유 수량 안에서 움직인다.
  d) 실제 판매: 입력한 수량만큼 재료가 정확히 줄고 코인이 정확히 늘어난다(정원 재료는 workshop.stock, 광산 재료는 mine.ore/rainbow).
     보유 0개면 입력칸·버튼이 모두 비활성. 초과·0·음수·별빛 단추·별빛 보석·유물·도안 조각 요청은 거부, 연타에도 한 번만 팔린다.
  e) 구매 정가 7·11·16(추천 특가 −25% → 5·8·12)이 판매가 5·8·12와 같거나 높아 사서 되팔아도 차익이 없다.
  f) 새로고침 뒤에도 저장 유지. 정원 판매 시트(#gdSellBtn · 1개/10개/전부)와 같은 데이터로 연동된다.
  g) 영어(i18n) 전환 시 탭·섹션·카드·수량 버튼·최대·판매·토스트가 모두 영어로 나오고 한글이 남지 않는다.
  h) 콘솔 오류·페이지 오류 0건, 깨진 이미지 0건, 가로 Overflow 없음.
"""
import json
import mimetypes
import os
import re
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
LIVE = len(sys.argv) > 1 and sys.argv[1] == "live"
BASE = (sys.argv[2] if LIVE and len(sys.argv) > 2 else "https://haetsalgalpi.github.io/claw-town/").rstrip("/")
OUT = os.path.join(ROOT, "screenshots", "shop_sell", "live" if LIVE else "local")
os.makedirs(OUT, exist_ok=True)

# 판매 단가 — js/garden-data.js SELL_PRICES · js/mine-data.js MINE_SELL
PRICES = {"cotton": 5, "thread": 8, "cloth": 12, "ore": 4, "rainbow": 30}
# 상점 구매 정가 — js/workshop-data.js materialShop [단가, 한도]
BUY = {"cotton": 7, "thread": 11, "cloth": 16}
NAMES = {"cotton": "몽글솜", "thread": "실타래", "cloth": "자투리 원단", "ore": "일반 원석", "rainbow": "무지개 원석"}
EN_NAMES = {"cotton": "Soft Fluff", "thread": "Yarn Ball", "cloth": "Cloth Scrap", "ore": "Regular Ore", "rainbow": "Rainbow Ore"}
ALL_KEYS = ["cotton", "thread", "cloth", "ore", "rainbow"]
HANGUL = re.compile(r"[\uac00-\ud7a3]")

report = {"mode": "live" if LIVE else "local", "base": BASE, "console": [], "pageerrors": [], "http": [],
          "blocked": [], "steps": {}, "checks": [], "shots": [], "pass": False}
S = report["steps"]


class _Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


if not LIVE:
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(_Quiet, directory=ROOT))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    BASE = "http://127.0.0.1:%d" % server.server_address[1]


def check(name, ok, detail=None):
    report["checks"].append({"name": name, "ok": bool(ok), "detail": detail})
    print(("  PASS " if ok else "  FAIL ") + name + ("" if detail is None else " :: " + json.dumps(detail, ensure_ascii=False)[:420]), flush=True)
    return bool(ok)


STUB = """
window.supabase = { createClient: function(){
  function chain(){ var o = { from:function(){return o;}, select:function(){return o;}, insert:function(){return o;},
    update:function(){return o;}, delete:function(){return o;}, upsert:function(){return o;}, order:function(){return o;},
    limit:function(){return o;}, eq:function(){return o;}, in:function(){return o;}, maybeSingle:function(){return Promise.resolve({data:null,error:null});},
    single:function(){return Promise.resolve({data:null,error:null});}, rpc:function(){return Promise.resolve({data:null,error:null});},
    then:function(cb){return Promise.resolve(cb({data:[],error:null}));} };
    return o; }
  var c = chain();
  c.auth = { getSession:function(){return Promise.resolve({data:{session:null}});},
             onAuthStateChange:function(){return {data:{subscription:{unsubscribe:function(){}}}};},
             signOut:function(){return Promise.resolve({});} };
  c.channel = function(){ return { on:function(){return this;}, subscribe:function(){return this;} }; };
  return c;
} };
"""


def attach(page, tag):
    page.on("console", lambda m: report["console"].append(f"{tag} {m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: report["pageerrors"].append(f"{tag} {e}"))
    page.on("response", lambda r: report["http"].append([r.status, r.url]) if r.status >= 400 else None)

    def route_handler(route):
        url = route.request.url
        if not LIVE:
            if url.startswith("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"):
                return route.fulfill(status=200, content_type="application/javascript", body="/* supabase stub for local check */\n")
            if not url.startswith(BASE):
                report["blocked"].append(url)
                return route.abort()
            path = url[len(BASE):].split("?")[0].split("#")[0] or "/index.html"
            f = os.path.join(ROOT, path.lstrip("/"))
            if not os.path.isfile(f):
                report["blocked"].append(path)
                return route.fulfill(status=404, body="nf")
            return route.fulfill(status=200, path=f, content_type=mimetypes.guess_type(f)[0] or "application/octet-stream")
        # live: 게스트 검증 — 클라우드 쓰기 요청은 절대 보내지 않는다
        if "supabase.co" in url and route.request.method not in ("GET", "HEAD", "OPTIONS"):
            report["blocked"].append(f"{route.request.method} {url}")
            return route.abort()
        return route.continue_()

    page.route("**/*", route_handler)
    page.add_init_script(STUB)
    page.set_default_timeout(15000)


def shot(page, name):
    path = os.path.join(OUT, name + ".png")
    page.screenshot(path=path)
    report["shots"].append(path)
    return path


def dismiss(page):
    """데일리 배너·열린 대화상자·주민 투어를 닫는다."""
    for sel in ("#dailyBannerDismiss", "#dailyBannerClose"):
        try:
            if page.is_visible(sel):
                page.click(sel)
                page.wait_for_timeout(250)
        except Exception:
            pass
    for _ in range(8):
        page.evaluate("""() => {
          try { document.querySelectorAll('dialog[open]').forEach(d => { try { d.close(); } catch (e) {} }); } catch (e) {}
        }""")
        clicked = page.evaluate("""() => {
          const el = document.querySelector('#residentTour .rt-skip');
          if (!el) return false;
          const r = el.getBoundingClientRect();
          if (!(r.width > 0 && r.height > 0)) return false;
          el.click(); return true;
        }""")
        if not clicked:
            break
        page.wait_for_timeout(300)
    page.wait_for_timeout(150)


def boot(b, w, h, mobile, tag):
    ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if mobile else 1,
                        is_mobile=mobile, has_touch=mobile, locale="ko-KR")
    page = ctx.new_page()
    attach(page, tag)
    page.goto(BASE + "/index.html", wait_until="load", timeout=45000)
    page.wait_for_timeout(2600)
    dismiss(page)
    return page


def seed_state(page):
    """검증용 재료·코인 준비 (로컬·라이브 모두 게스트 기기 저장만 바꾼다)."""
    return page.evaluate("""() => {
      const g = ClawTown.game;
      g.state.coins = 100;
      const prev = g.state.workshop || {};
      g.state.workshop = Object.assign({ revision: (prev.revision||0)+1, plans: {}, locked: {}, crafted: {}, gift: -1 }, prev,
        { revision: (prev.revision||0)+1, stock: { cotton: 25, thread: 13, cloth: 7, button: 5, gem: 2 } });
      if (!g.state.mine || typeof g.state.mine !== 'object') g.state.mine = {};
      g.state.mine.ore = 34; g.state.mine.rainbow = 6; g.state.mine.relic = 2;
      const gd = ClawGarden.garden();
      gd.tour = { started: true, done: true, completed: true, skipped: true, granted: true, seedGiftClaimed: true,
                  step: 11, currentStep: 11, events: {} };
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      g.state.encounter = { day: day, cap: 1, roll: 1, shown: 1, seen: [] };
      g.writeProfile(); g.refreshWallet();
      return { coins: g.state.coins, stock: g.state.workshop.stock, ore: g.state.mine.ore, rainbow: g.state.mine.rainbow, relic: g.state.mine.relic };
    }""")


def read_state(page):
    return page.evaluate("""() => {
      const s = ClawTown.game.state, w = s.workshop || { stock: {} }, st = w.stock || {}, m = s.mine || {};
      return { coins: s.coins, cotton: st.cotton||0, thread: st.thread||0, cloth: st.cloth||0,
               button: st.button||0, gem: st.gem||0, ore: m.ore||0, rainbow: m.rainbow||0, relic: m.relic||0,
               hudCoin: (document.getElementById('hudCoin')||{}).textContent,
               shopCoins: (document.getElementById('shopSellCoins')||{}).textContent,
               gdCoins: (document.getElementById('gdCoins')||{}).textContent };
    }""")


def open_shop(page):
    page.evaluate("() => ClawTown.game.showScreen('myroom-interior')")
    page.wait_for_timeout(500)
    dismiss(page)
    return page.evaluate("() => document.getElementById('screen-myroom-interior').classList.contains('active')")


def click_tab(page, cat):
    page.click('#shopCats [data-mr="shop-cat"][data-v="%s"]' % cat)
    page.wait_for_timeout(350)


def tab_snapshot(page):
    return page.evaluate("""() => {
      const host = document.getElementById('shopProducts');
      host.scrollIntoView({ block: 'start' });
      const size = el => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
      const btn = b => b ? { text: b.innerText.replace(/\\s+/g, ' ').trim(), disabled: b.disabled,
                              aria: b.getAttribute('aria-label') || '', size: size(b) } : null;
      const cards = Array.from(host.querySelectorAll('.shop-sell-card')).map(c => {
        const im = c.querySelector('.shop-sell-art img');
        const inp = c.querySelector('.shop-qty-input');
        return {
          mat: c.dataset.sellMat,
          price: Number(c.dataset.price),
          haveAttr: Number(c.dataset.have),
          empty: c.classList.contains('is-empty'),
          text: c.innerText.replace(/\\s+/g, ' ').trim(),
          have: (c.querySelector('.shop-sell-have')||{}).textContent || '',
          art: !!im, artOk: im ? (im.complete && im.naturalWidth > 0) : false,
          input: inp ? { value: inp.value, min: inp.getAttribute('min'), max: inp.getAttribute('max'),
                         type: inp.type, disabled: inp.disabled, aria: inp.getAttribute('aria-label') || '', size: size(inp) } : null,
          minus: btn(c.querySelector('[data-mr="sell-step"][data-step="-1"]')),
          plus: btn(c.querySelector('[data-mr="sell-step"][data-step="1"]')),
          max: btn(c.querySelector('[data-mr="sell-max"]')),
          go: btn(c.querySelector('.shop-sell-go')),
          gain: (c.querySelector('.shop-sell-gain')||{}).textContent || '',
          legacyBtns: c.querySelectorAll('[data-mr="sell-mat"][data-qty]').length,
        };
      });
      const tabs = Array.from(document.querySelectorAll('#shopCats .shop-cat')).map(b => ({
        v: b.dataset.v, text: b.innerText.replace(/\\s+/g, ' ').trim(), on: b.classList.contains('on')
      }));
      const broken = Array.from(document.images).filter(im => im.offsetParent && im.complete && im.naturalWidth === 0).map(im => im.getAttribute('src'));
      const r = host.getBoundingClientRect();
      return {
        tabs, cards, broken,
        secs: Array.from(host.querySelectorAll('.shop-sell-sec h3')).map(h => h.innerText.replace(/\\s+/g, ' ').trim()),
        wallet: (document.getElementById('shopSellCoins')||{}).textContent || '',
        sub: (host.querySelector('.shop-sell-sub')||{}).innerText || '',
        note: (host.querySelector('.shop-sell-note')||{}).innerText || '',
        hostText: host.innerText,
        overflowX: document.documentElement.scrollWidth > innerWidth + 1,
        hostOverflowX: host.scrollWidth > host.clientWidth + 1,
        box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
        vw: innerWidth, vh: innerHeight,
        docH: document.documentElement.scrollHeight
      };
    }""")


def card_by_mat(snap, mat):
    for c in snap["cards"]:
        if c["mat"] == mat:
            return c
    return None


def income(price, qty):
    return "(+%s🪙)" % format(price * qty, ",")


def input_sel(mat):
    return '#shopProducts .shop-sell-card[data-sell-mat="%s"] .shop-qty-input' % mat


def card_sel(mat):
    return '#shopProducts .shop-sell-card[data-sell-mat="%s"]' % mat


def set_qty(page, mat, value):
    """숫자 입력칸에 직접 입력 (input 이벤트 발생 · 판매는 누르지 않음)."""
    loc = page.locator(input_sel(mat))
    loc.fill(str(value))
    page.wait_for_timeout(140)


def blur_qty(page, mat):
    page.evaluate("(sel) => { const el = document.querySelector(sel); if (el) el.blur(); }", input_sel(mat))
    page.wait_for_timeout(140)


def click_step(page, mat, step):
    page.click('%s [data-mr="sell-step"][data-step="%s"]' % (card_sel(mat), step))
    page.wait_for_timeout(140)


def click_max(page, mat):
    page.click('%s [data-mr="sell-max"]' % card_sel(mat))
    page.wait_for_timeout(140)


def click_go(page, mat):
    page.click('%s .shop-sell-go' % card_sel(mat))
    page.wait_for_timeout(280)


def expect_sale(page, mat, qty_label, amount, before):
    after = read_state(page)
    price = PRICES[mat]
    ok = after[mat] == before[mat] - amount and after["coins"] == before["coins"] + amount * price
    return check("판매 %s %s: %d→%d, 코인 %d→%d (+%d)" % (NAMES[mat], qty_label, before[mat], after[mat],
                 before["coins"], after["coins"], amount * price), ok, {"after": after}), after


def mobile_flow(b):
    print("[모바일 390x844]", flush=True)
    page = boot(b, 390, 844, True, "M")
    S["m_seed"] = seed_state(page)
    S["m_open_shop"] = open_shop(page)
    check("상점 화면 열림", S["m_open_shop"])

    tabs0 = page.evaluate("""() => Array.from(document.querySelectorAll('#shopCats .shop-cat')).map(b => ({
        v: b.dataset.v, text: b.innerText.replace(/\\s+/g, ' ').trim() }))""")
    S["m_tabs"] = tabs0
    check("상점 카테고리 탭에 판매 추가 (추천·아이템·재료·가구·판매)",
          [t["v"] for t in tabs0] == ["general", "items", "materials", "furniture", "sell"], tabs0)
    check("판매 탭 라벨 '💰 판매'", any(t["v"] == "sell" and "💰" in t["text"] and "판매" in t["text"] for t in tabs0), tabs0)
    shot(page, "m01_shop_tabs")

    click_tab(page, "sell")
    snap = tab_snapshot(page)
    S["m_sell_initial"] = snap
    shot(page, "m02_sell_tab_initial")
    page.evaluate("() => { const sc = document.getElementById('screen-myroom-interior'); if (sc) sc.scrollTop = 0; }")
    page.wait_for_timeout(200)
    shot(page, "m02b_sell_tab_top")
    check("판매 탭 활성 표시", any(t["v"] == "sell" and t["on"] for t in snap["tabs"]), snap["tabs"])
    check("섹션 구분: 🌿 정원 재료 · ⛏️ 광산 재료", len(snap["secs"]) == 2 and "정원 재료" in snap["secs"][0] and "광산 재료" in snap["secs"][1], snap["secs"])
    check("카드 5종(정원 3 + 광산 2)", [c["mat"] for c in snap["cards"]] == ALL_KEYS, [c["mat"] for c in snap["cards"]])
    check("카드마다 아이콘·이름·보유·개당 판매가 표시",
          all(c["art"] and c["artOk"] for c in snap["cards"]) and
          all(x in snap["cards"][i]["text"] for i, k in enumerate(ALL_KEYS) for x in [NAMES[k], "보유 %d개" % ([25, 13, 7, 34, 6][i]), "개당 %d🪙" % PRICES[k]]),
          [c["text"] for c in snap["cards"]])
    check("단가는 js/garden-data.js SELL_PRICES·mine-data.js MINE_SELL 과 일치",
          [c["price"] for c in snap["cards"]] == [PRICES[k] for k in ALL_KEYS], [c["price"] for c in snap["cards"]])
    # 판매가 < 구매 정가·추천 특가(−25%) — 사서 되팔아도 차익 없음
    econ = page.evaluate("""() => {
      const sell = GardenData.SELL_PRICES, shop = WorkshopData.materialShop, out = {};
      for (const k of ['cotton', 'thread', 'cloth']) {
        out[k] = { sell: sell[k], buy: shop[k][0], limit: shop[k][1], deal: WorkshopCore.recommendPrice(k) };
      }
      out.mine = { ore: MineData.MINE_SELL.prices.ore, rainbow: MineData.MINE_SELL.prices.rainbow };
      return out;
    }""")
    S["m_econ"] = econ
    check("구매 정가 = workshop-data materialShop (%s)" % " / ".join("%s %d" % (k, BUY[k]) for k in ("cotton", "thread", "cloth")),
          all(econ[k]["buy"] == BUY[k] for k in BUY), econ)
    check("판매가 ≤ 구매 정가·추천 특가(25%% 할인) → 차익 없음 (판매 %d/%d/%d ≤ 특가 %d/%d/%d < 정가 %d/%d/%d)" % tuple(
        [PRICES[k] for k in ("cotton", "thread", "cloth")] + [econ[k]["deal"] for k in ("cotton", "thread", "cloth")] +
        [econ[k]["buy"] for k in ("cotton", "thread", "cloth")]),
          all(0 < econ[k]["sell"] <= econ[k]["deal"] < econ[k]["buy"] for k in ("cotton", "thread", "cloth")) and
          econ["mine"] == {"ore": 4, "rainbow": 30}, econ)

    # 수량 직접 입력 UI 구조
    check("카드마다 − · 숫자 입력칸 · + · 최대 · 판매 버튼 존재 (옛 1개/10개/전부 버튼 없음)",
          all(c["input"] and c["minus"] and c["plus"] and c["max"] and c["go"] and c["legacyBtns"] == 0 for c in snap["cards"]),
          [{"mat": c["mat"], "input": bool(c["input"]), "legacy": c["legacyBtns"]} for c in snap["cards"]])
    check("입력칸: type=number · min=1 · max=보유 수량 · 기본값 1 · aria-label '판매 수량'",
          all(c["input"]["type"] == "number" and c["input"]["min"] == "1" and c["input"]["max"] == str([25, 13, 7, 34, 6][i]) and
              c["input"]["value"] == "1" and c["input"]["aria"] == "판매 수량" for i, c in enumerate(snap["cards"])),
          [c["input"] for c in snap["cards"]])
    check("버튼 문구: − / + / 최대 / 판매 (+N🪙) · 기본 미리 보기 = 단가",
          all(c["minus"]["text"] == "−" and c["plus"]["text"] == "+" and c["max"]["text"] == "최대" and
              c["go"]["text"] == "판매 " + income(PRICES[c["mat"]], 1) and c["gain"] == income(PRICES[c["mat"]], 1)
              for c in snap["cards"]),
          [[c["minus"]["text"], c["plus"]["text"], c["max"]["text"], c["go"]["text"], c["gain"]] for c in snap["cards"]])
    check("초기 상태: 기본값 1이라 − 비활성 · +·최대·판매 활성",
          all(c["minus"]["disabled"] and not c["plus"]["disabled"] and not c["max"]["disabled"] and not c["go"]["disabled"] for c in snap["cards"]),
          [[c["minus"]["disabled"], c["plus"]["disabled"], c["max"]["disabled"], c["go"]["disabled"]] for c in snap["cards"]])
    check("버튼 터치 크기(높이 ≥ 40 · −/+ 너비 ≥ 30 · 최대 너비 ≥ 34 · 판매 너비 ≥ 70)",
          all(c["minus"]["size"][1] >= 40 and c["plus"]["size"][1] >= 40 and c["max"]["size"][1] >= 40 and c["go"]["size"][1] >= 40 and
              c["minus"]["size"][0] >= 30 and c["plus"]["size"][0] >= 30 and c["max"]["size"][0] >= 34 and c["go"]["size"][0] >= 70
              for c in snap["cards"]),
          [[c["mat"], c["minus"]["size"], c["plus"]["size"], c["max"]["size"], c["go"]["size"]] for c in snap["cards"]])
    check("모바일 가로 넘침 없음 · 깨진 이미지 0", not snap["overflowX"] and not snap["hostOverflowX"] and not snap["broken"],
          {"overflowX": snap["overflowX"], "hostOverflowX": snap["hostOverflowX"], "broken": snap["broken"]})
    check("지갑 표시 = 보유 코인 100", snap["wallet"].replace(",", "") == "100" and "보유 코인" in snap["sub"] + " 보유 코인", {"wallet": snap["wallet"], "sub": snap["sub"]})

    # ── 수량 직접 입력 동작 — 판매 전 미리 보기·클램핑·가드
    set_qty(page, "cotton", 7)
    c = card_by_mat(tab_snapshot(page), "cotton")
    check("직접 입력 7 → 판매 전 미리 보기 (+%d🪙) 실시간 갱신" % (7 * PRICES["cotton"]),
          c["input"]["value"] == "7" and c["gain"] == income(PRICES["cotton"], 7) and c["go"]["text"] == "판매 " + income(PRICES["cotton"], 7) and not c["go"]["disabled"],
          {"input": c["input"]["value"], "gain": c["gain"], "go": c["go"]})
    shot(page, "m02c_qty_typed")

    set_qty(page, "cotton", 999)
    c = card_by_mat(tab_snapshot(page), "cotton")
    check("보유 초과 999 입력 → 최대 보유 25로 자동 클램핑 · 미리 보기 (+%d🪙) · +·최대 비활성" % (25 * PRICES["cotton"]),
          c["input"]["value"] == "25" and c["gain"] == income(PRICES["cotton"], 25) and c["plus"]["disabled"] and c["max"]["disabled"] and not c["minus"]["disabled"] and not c["go"]["disabled"],
          {"input": c["input"]["value"], "gain": c["gain"], "plus": c["plus"]["disabled"], "max": c["max"]["disabled"]})

    set_qty(page, "cotton", 0)
    c = card_by_mat(tab_snapshot(page), "cotton")
    check("0 입력 → 미리 보기 (+0🪙) · 판매 비활성", c["gain"] == "(+0🪙)" and c["go"]["disabled"], {"input": c["input"]["value"], "gain": c["gain"], "go": c["go"]["disabled"]})
    blur_qty(page, "cotton")
    c = card_by_mat(tab_snapshot(page), "cotton")
    check("0 입력 후 포커스 아웃 → 1로 보정 · 판매 활성", c["input"]["value"] == "1" and c["gain"] == income(PRICES["cotton"], 1) and not c["go"]["disabled"],
          {"input": c["input"]["value"], "gain": c["gain"], "go": c["go"]["disabled"]})

    set_qty(page, "cotton", -3)
    c = card_by_mat(tab_snapshot(page), "cotton")
    check("음수(-3) 입력 → 판매 비활성 · 미리 보기 (+0🪙)", c["go"]["disabled"] and c["gain"] == "(+0🪙)", {"input": c["input"]["value"], "gain": c["gain"], "go": c["go"]["disabled"]})
    blur_qty(page, "cotton")
    c = card_by_mat(tab_snapshot(page), "cotton")
    check("음수 입력 후 포커스 아웃 → 1로 보정", c["input"]["value"] == "1" and not c["go"]["disabled"], {"input": c["input"]["value"], "go": c["go"]["disabled"]})

    set_qty(page, "cotton", "")
    c = card_by_mat(tab_snapshot(page), "cotton")
    check("빈 값 → 판매 비활성 · 미리 보기 (+0🪙)", c["go"]["disabled"] and c["gain"] == "(+0🪙)", {"input": c["input"]["value"], "gain": c["gain"], "go": c["go"]["disabled"]})
    blur_qty(page, "cotton")
    c = card_by_mat(tab_snapshot(page), "cotton")
    check("빈 값 후 포커스 아웃 → 1로 보정", c["input"]["value"] == "1" and not c["go"]["disabled"], {"input": c["input"]["value"], "go": c["go"]["disabled"]})

    # − / + / 최대 버튼
    click_step(page, "cotton", 1)
    c = card_by_mat(tab_snapshot(page), "cotton")
    check("+ 버튼: 1 → 2 · 미리 보기 (+%d🪙)" % (2 * PRICES["cotton"]), c["input"]["value"] == "2" and c["gain"] == income(PRICES["cotton"], 2),
          {"input": c["input"]["value"], "gain": c["gain"]})
    click_step(page, "cotton", 1)
    click_step(page, "cotton", -1)
    c = card_by_mat(tab_snapshot(page), "cotton")
    check("+ 두 번 · − 한 번: 2로 돌아옴", c["input"]["value"] == "2" and c["gain"] == income(PRICES["cotton"], 2),
          {"input": c["input"]["value"], "gain": c["gain"]})
    click_max(page, "cotton")
    c = card_by_mat(tab_snapshot(page), "cotton")
    check("최대 버튼: 보유 25를 입력칸에 채움 · 미리 보기 (+%d🪙) · +·최대 비활성" % (25 * PRICES["cotton"]),
          c["input"]["value"] == "25" and c["gain"] == income(PRICES["cotton"], 25) and c["plus"]["disabled"] and c["max"]["disabled"] and not c["minus"]["disabled"],
          {"input": c["input"]["value"], "gain": c["gain"]})
    click_step(page, "cotton", -1)
    c = card_by_mat(tab_snapshot(page), "cotton")
    check("− 버튼: 25 → 24", c["input"]["value"] == "24" and c["gain"] == income(PRICES["cotton"], 24),
          {"input": c["input"]["value"], "gain": c["gain"]})

    # ── 실제 판매 — 정원 재료
    before = read_state(page)
    set_qty(page, "cotton", 7)
    click_go(page, "cotton")
    expect_sale(page, "cotton", "직접 입력 7개", 7, before)
    snap_after = tab_snapshot(page)
    c = card_by_mat(snap_after, "cotton")
    check("판매 직후 카드 보유 수량·지갑 갱신 · 입력칸 기본값 1로 초기화",
          "보유 18개" in c["text"] and c["input"]["value"] == "1" and c["gain"] == income(PRICES["cotton"], 1) and
          read_state(page)["shopCoins"].replace(",", "") == str(read_state(page)["coins"]),
          {"card": c["text"], "input": c["input"]["value"], "shopCoins": read_state(page)["shopCoins"]})

    before = read_state(page)
    set_qty(page, "thread", 10)
    click_go(page, "thread")
    expect_sale(page, "thread", "직접 입력 10개", 10, before)

    before = read_state(page)
    click_max(page, "cloth")
    c = card_by_mat(tab_snapshot(page), "cloth")
    check("자투리 원단 최대 → 7 · 미리 보기 (+%d🪙)" % (7 * PRICES["cloth"]), c["input"]["value"] == "7" and c["gain"] == income(PRICES["cloth"], 7),
          {"input": c["input"]["value"], "gain": c["gain"]})
    click_go(page, "cloth")
    expect_sale(page, "cloth", "최대 7개", 7, before)

    # ── 실제 판매 — 광산 재료
    before = read_state(page)
    set_qty(page, "ore", 3)
    click_go(page, "ore")
    expect_sale(page, "ore", "직접 입력 3개", 3, before)

    before = read_state(page)
    click_max(page, "rainbow")
    click_go(page, "rainbow")
    expect_sale(page, "rainbow", "최대 6개", 6, before)

    snap = tab_snapshot(page)
    S["m_after_sales"] = snap
    shot(page, "m03_sell_tab_after_sales")
    c = card_by_mat(snap, "cloth")
    check("자투리 원단 0개 → 입력칸 0·비활성, −·+·최대·판매 모두 비활성",
          c["input"]["value"] == "0" and c["input"]["disabled"] and c["minus"]["disabled"] and c["plus"]["disabled"] and c["max"]["disabled"] and c["go"]["disabled"] and "보유 0개" in c["text"],
          {"input": c["input"], "go": c["go"]})
    c = card_by_mat(snap, "rainbow")
    check("무지개 원석 0개 → 입력칸 0·비활성, −·+·최대·판매 모두 비활성",
          c["input"]["value"] == "0" and c["input"]["disabled"] and c["minus"]["disabled"] and c["plus"]["disabled"] and c["max"]["disabled"] and c["go"]["disabled"] and "보유 0개" in c["text"],
          {"input": c["input"], "go": c["go"]})
    c = card_by_mat(snap, "ore")
    check("일반 원석 31개 남음 → 입력칸 1·전부 활성", c["input"]["value"] == "1" and not c["input"]["disabled"] and not c["go"]["disabled"],
          c["input"])
    check("헤더 코인·판매 탭 지갑 표시 일치", snap["wallet"].replace(",", "") == str(read_state(page)["coins"]),
          {"wallet": snap["wallet"], "coins": read_state(page)["coins"]})

    # ── 새로고침 저장 유지
    coins_before_reload = read_state(page)["coins"]
    page.reload(wait_until="load")
    page.wait_for_timeout(2400)
    dismiss(page)
    st_reload = read_state(page)
    S["m_after_reload"] = st_reload
    check("새로고침 뒤 코인·재료·광산 원석 저장 유지",
          st_reload["coins"] == coins_before_reload and st_reload["cotton"] == 18 and st_reload["thread"] == 3 and
          st_reload["cloth"] == 0 and st_reload["ore"] == 31 and st_reload["rainbow"] == 0 and
          st_reload["button"] == 5 and st_reload["gem"] == 2 and st_reload["relic"] == 2, st_reload)
    open_shop(page)
    click_tab(page, "sell")
    snap_reload = tab_snapshot(page)
    S["m_sell_after_reload"] = snap_reload
    c_cot = card_by_mat(snap_reload, "cotton")
    c_ore = card_by_mat(snap_reload, "ore")
    check("새로고침 뒤 판매 탭 표시(몽글솜 18 · 일반 원석 31 · 원단 0 비활성 · 지갑 일치)",
          "보유 18개" in c_cot["text"] and "보유 31개" in c_ore["text"] and
          c_cot["input"]["max"] == "18" and c_ore["input"]["max"] == "31" and
          card_by_mat(snap_reload, "cloth")["input"]["value"] == "0" and card_by_mat(snap_reload, "cloth")["input"]["disabled"] and
          snap_reload["wallet"].replace(",", "") == str(coins_before_reload), snap_reload["wallet"])

    # ── 가드: 초과·0·음수·별빛 단추·보석·유물·없는 재료
    guard = page.evaluate("""() => {
      const out = {};
      const g = ClawTown.game;
      out.before = { coins: g.state.coins, stock: Object.assign({}, g.state.workshop.stock),
                     mine: { ore: g.state.mine.ore, rainbow: g.state.mine.rainbow, relic: g.state.mine.relic } };
      out.over = ClawGarden.sell('ore', 999);
      out.zero = ClawGarden.sell('ore', 0);
      out.neg = ClawGarden.sell('ore', -3);
      out.cloth = ClawGarden.sell('cloth', 1);
      out.rainbow = ClawGarden.sell('rainbow', 1);
      out.button = ClawGarden.sell('button', 1);
      out.gem = ClawGarden.sell('gem', 1);
      out.relic = ClawGarden.sell('relic', 1);
      out.piece = ClawGarden.sell('piece', 1);
      out.unknown = ClawGarden.sell('unknown', 1);
      out.after = { coins: g.state.coins, stock: Object.assign({}, g.state.workshop.stock),
                    mine: { ore: g.state.mine.ore, rainbow: g.state.mine.rainbow, relic: g.state.mine.relic } };
      return out;
    }""")
    S["m_guards"] = guard
    check("가드: 초과·0·음수·빈 재료·별빛 단추·보석·유물·도안 조각·없는 재료 거부",
          all(guard[k] == 0 for k in ("over", "zero", "neg", "cloth", "rainbow", "button", "gem", "relic", "piece", "unknown")) and
          guard["before"] == guard["after"], guard)

    # ── 연타: 판매 버튼 3연속 클릭 → 한 번만 판매
    before = read_state(page)
    click_max(page, "thread")   # 실타래 3개
    page.evaluate("""() => {
      const b = document.querySelector('#shopProducts .shop-sell-card[data-sell-mat="thread"] .shop-sell-go');
      b.click(); b.click(); b.click();
    }""")
    page.wait_for_timeout(320)
    after = read_state(page)
    S["m_double"] = {"before": before, "after": after}
    check("연타(판매 버튼 3연속 클릭) → 한 번만 판매 (실타래 3→0, +%d)" % (3 * PRICES["thread"]),
          before["thread"] == 3 and after["thread"] == 0 and after["coins"] == before["coins"] + 3 * PRICES["thread"], S["m_double"])

    # ClawGarden.sell 숫자 인자·'all' 호환
    compat = page.evaluate("""() => {
      const g = ClawTown.game;
      g.state.workshop.stock.thread = 2; g.writeProfile(); ClawGarden.render();
      const c0 = g.state.coins;
      const one = ClawGarden.sell('thread', 1);
      const mid = g.state.coins, left1 = g.state.workshop.stock.thread;
      const all = ClawGarden.sell('thread', 'all');
      return { one, mid, left1, all, left2: g.state.workshop.stock.thread, coins: g.state.coins, c0 };
    }""")
    S["m_compat"] = compat
    check("ClawGarden.sell 숫자 인자·'all' 모두 호환 (+%d / +%d)" % (PRICES["thread"], PRICES["thread"]),
          compat["one"] == PRICES["thread"] and compat["left1"] == 1 and compat["all"] == PRICES["thread"] and compat["left2"] == 0 and
          compat["coins"] == compat["c0"] + 2 * PRICES["thread"], compat)

    # ── 정원 판매 시트와 100% 연동
    page.evaluate("""() => {
      const g = ClawTown.game;
      g.state.workshop.stock.cotton = 12; g.state.workshop.stock.thread = 9;
      g.state.mine.ore = 15; g.writeProfile();
      ClawGarden.render();
    }""")
    open_shop(page)
    click_tab(page, "sell")
    before = read_state(page)
    click_go(page, "ore")   # 상점에서 일반 원석 1개 판매 (기본값 1)
    expect_sale(page, "ore", "기본값 1개", 1, before)
    page.evaluate("() => ClawGarden.open()")
    page.wait_for_timeout(600)
    dismiss(page)
    page.click("#gdSellBtn")
    page.wait_for_timeout(450)
    gd_snap = page.evaluate("""() => {
      const d = document.getElementById('gdSellSheet');
      const card = d.querySelector('.gd-sell-card[data-sell-mat="cotton"]');
      return { open: d.open, cotton: card ? card.innerText.replace(/\\s+/g, ' ').trim() : '',
               wallet: (document.getElementById('gdSellCoins')||{}).textContent || '',
               mats: Array.from(d.querySelectorAll('.gd-sell-card')).map(c => c.dataset.sellMat),
               btns: Array.from(d.querySelectorAll('.gd-sell-card[data-sell-mat="cotton"] [data-sell]')).map(b => ({ qty: b.dataset.qty, text: b.innerText.replace(/\\s+/g, ' ').trim(), disabled: b.disabled })) };
    }""")
    S["m_garden_sheet"] = gd_snap
    check("정원 판매 시트(#gdSellBtn) 그대로: 정원 3종 · 1개/10개/전부 버튼 · 새 단가 · 상점 판매와 같은 코인 잔고",
          gd_snap["open"] and gd_snap["mats"] == ["cotton", "thread", "cloth"] and
          [b["qty"] for b in gd_snap["btns"]] == ["1", "10", "all"] and
          "보유 12개" in gd_snap["cotton"] and ("개당 %d🪙" % PRICES["cotton"]) in gd_snap["cotton"] and
          gd_snap["btns"][0]["text"] == "1개 +%d🪙" % PRICES["cotton"] and
          gd_snap["btns"][1]["text"] == "10개 +%d🪙" % (10 * PRICES["cotton"]) and
          gd_snap["btns"][2]["text"] == "전부 +%d🪙" % (12 * PRICES["cotton"]) and
          gd_snap["wallet"].replace(",", "") == str(read_state(page)["coins"]), gd_snap)
    page.click('#gdSellList [data-sell="cotton"][data-qty="1"]')
    page.wait_for_timeout(280)
    st_mid = read_state(page)
    check("정원 시트에서 몽글솜 1개 판매 → 코인 +%d" % PRICES["cotton"],
          st_mid["cotton"] == 11 and st_mid["coins"] == before["coins"] + PRICES["ore"] + PRICES["cotton"], st_mid)
    page.click('#gdSellList [data-sell="cotton"][data-qty="all"]')
    page.wait_for_timeout(280)
    st_all = read_state(page)
    check("정원 시트에서 몽글솜 전부(11개) 판매 → 코인 +%d" % (11 * PRICES["cotton"]),
          st_all["cotton"] == 0 and st_all["coins"] == st_mid["coins"] + 11 * PRICES["cotton"], st_all)
    page.evaluate("() => { const d = document.getElementById('gdSellSheet'); if (d.open) d.close(); }")
    page.wait_for_timeout(200)
    open_shop(page)
    click_tab(page, "sell")
    snap_sync = tab_snapshot(page)
    S["m_sync_shop"] = snap_sync
    c_cot = card_by_mat(snap_sync, "cotton")
    check("상점 판매 탭에 정원 시트 판매 결과 반영(몽글솜 0개 비활성 · 일반 원석 14개)",
          c_cot["input"]["value"] == "0" and c_cot["input"]["disabled"] and c_cot["go"]["disabled"] and
          "보유 14개" in card_by_mat(snap_sync, "ore")["text"],
          [c_cot["text"], card_by_mat(snap_sync, "ore")["text"]])

    # ── 영어 모드
    page.evaluate("() => I18n.setLang('en')")
    page.wait_for_timeout(550)
    click_tab(page, "sell")
    page.wait_for_timeout(350)
    snap_en = tab_snapshot(page)
    S["m_sell_en"] = snap_en
    shot(page, "m04_sell_tab_en")
    tab_text = " ".join(t["text"] for t in snap_en["tabs"])
    texts = [c["text"] for c in snap_en["cards"]]
    check("영어: 탭 Sell · 섹션 Garden materials / Mine materials · 한글 없음",
          "Sell" in tab_text and "판매" not in tab_text and
          any("Garden materials" in s for s in snap_en["secs"]) and any("Mine materials" in s for s in snap_en["secs"]) and
          not HANGUL.search(snap_en["hostText"]) and not HANGUL.search(snap_en["wallet"]) and not HANGUL.search(snap_en["sub"]) and not HANGUL.search(snap_en["note"]),
          {"tabs": tab_text, "secs": snap_en["secs"], "text": snap_en["hostText"][:600]})
    check("영어: 카드 이름 Soft Fluff / Yarn Ball / Cloth Scrap / Regular Ore / Rainbow Ore · 단가 each",
          all(EN_NAMES[k] in texts[i] for i, k in enumerate(ALL_KEYS)) and
          all(("%d🪙 each" % PRICES[k]) in texts[i] for i, k in enumerate(ALL_KEYS)),
          texts)
    check("영어: 수량 버튼 Sell (+N🪙) · Max · aria-label 영어",
          all(("Sell " + (income(0, 1) if c["input"]["disabled"] else income(PRICES[c["mat"]], 1))) in texts[i] and " Max " in (" " + texts[i])
              for i, c in enumerate(snap_en["cards"])) and
          all(c["input"]["aria"] == "Quantity to sell" and c["max"]["text"] == "Max" and c["plus"]["aria"] == "Increase quantity" and c["minus"]["aria"] == "Decrease quantity"
              for c in snap_en["cards"]),
          [{"text": c["text"], "inputAria": c["input"]["aria"], "max": c["max"]["text"], "plusAria": c["plus"]["aria"], "minusAria": c["minus"]["aria"], "disabled": c["input"]["disabled"]} for c in snap_en["cards"]])

    # 영어 상태에서 직접 입력 → 판매 → 토스트 영어
    page.evaluate("""() => { const g = ClawTown.game; g.state.workshop.stock.cotton = 4; g.writeProfile(); ClawGarden.render(); }""")
    click_tab(page, "sell")
    page.wait_for_timeout(300)
    set_qty(page, "cotton", 4)
    c = card_by_mat(tab_snapshot(page), "cotton")
    check("영어: 직접 입력 4 → 미리 보기 (+%d🪙)" % (4 * PRICES["cotton"]), c["input"]["value"] == "4" and c["gain"] == income(PRICES["cotton"], 4),
          {"input": c["input"]["value"], "gain": c["gain"]})
    before = read_state(page)
    click_go(page, "cotton")
    page.wait_for_timeout(300)
    toast = page.evaluate("() => document.getElementById('toast').textContent")
    after = read_state(page)
    S["m_en_sale"] = {"toast": toast, "before": before, "after": after}
    shot(page, "m05_sell_tab_en_after")
    check("영어: 판매 후 토스트 영어 + 코인 +%d" % (4 * PRICES["cotton"]),
          after["coins"] == before["coins"] + 4 * PRICES["cotton"] and after["cotton"] == 0 and
          "Sold" in toast and not HANGUL.search(toast), {"toast": toast, "coins": [before["coins"], after["coins"]]})
    check("영어: 0개 카드 입력칸·버튼 비활성 유지",
          all(c["input"]["disabled"] and c["go"]["disabled"] for c in tab_snapshot(page)["cards"] if c["mat"] in ("cotton", "cloth", "rainbow")),
          [(c["mat"], c["input"]["disabled"], c["go"]["disabled"]) for c in tab_snapshot(page)["cards"]])
    page.evaluate("() => I18n.setLang('ko')")
    page.wait_for_timeout(400)
    shot(page, "m06_sell_tab_ko_again")
    page.context.close()


def pc_flow(b):
    print("[PC 1280x800]", flush=True)
    page = boot(b, 1280, 800, False, "PC")
    S["pc_seed"] = seed_state(page)
    S["pc_open_shop"] = open_shop(page)
    check("PC: 상점 화면 열림", S["pc_open_shop"])
    click_tab(page, "sell")
    snap = tab_snapshot(page)
    S["pc_sell"] = snap
    shot(page, "pc01_sell_tab")
    check("PC: 카드 5종 · −/입력/+ /최대/판매 버튼 정상 · 화면 안에 들어옴",
          [c["mat"] for c in snap["cards"]] == ALL_KEYS and
          all(c["input"] and c["minus"] and c["plus"] and c["max"] and c["go"] for c in snap["cards"]) and
          not snap["overflowX"] and not snap["hostOverflowX"] and snap["box"][2] <= snap["vw"],
          {"box": snap["box"], "vw": snap["vw"], "docH": snap["docH"]})
    check("PC: 깨진 이미지 0", not snap["broken"], snap["broken"])
    check("PC: 버튼 크기 정상(−/+ ≥ 30 · 최대 ≥ 34 · 판매 ≥ 70, 높이 ≥ 40)",
          all(c["minus"]["size"][0] >= 30 and c["plus"]["size"][0] >= 30 and c["max"]["size"][0] >= 34 and c["go"]["size"][0] >= 70 and
              c["go"]["size"][1] >= 40 for c in snap["cards"]),
          [c["go"]["size"] for c in snap["cards"]])
    before = read_state(page)
    set_qty(page, "cotton", 3)
    click_go(page, "cotton")
    expect_sale(page, "cotton", "직접 입력 3개", 3, before)
    before = read_state(page)
    set_qty(page, "ore", 10)
    click_go(page, "ore")
    expect_sale(page, "ore", "직접 입력 10개", 10, before)
    before = read_state(page)
    click_max(page, "rainbow")
    click_go(page, "rainbow")
    expect_sale(page, "rainbow", "최대 6개", 6, before)
    before = read_state(page)
    click_max(page, "cloth")
    click_go(page, "cloth")
    expect_sale(page, "cloth", "최대 7개", 7, before)
    shot(page, "pc02_sell_tab_after")
    page.context.close()


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        mobile_flow(b)
        pc_flow(b)
        b.close()
    report["console_errors"] = len(report["console"])
    report["page_errors"] = len(report["pageerrors"])
    report["failed_checks"] = [c["name"] for c in report["checks"] if not c["ok"]]
    report["pass"] = len(report["failed_checks"]) == 0 and not report["console"] and not report["pageerrors"]
    out_json = os.path.join(OUT, "report.json")
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
    print("\nconsole errors:", len(report["console"]), report["console"][:6])
    print("page errors:", len(report["pageerrors"]), report["pageerrors"][:6])
    print("http >=400:", report["http"][:6])
    print("failed checks:", report["failed_checks"])
    print("shots:", report["shots"])
    print("report:", out_json)
    print("RESULT:", "PASS" if report["pass"] else "FAIL")
    sys.exit(0 if report["pass"] else 1)


if __name__ == "__main__":
    main()
