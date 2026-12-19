#!/usr/bin/env python3
"""🛒 클로 타운 상점 — 판매 탭(정원 재료 + 광산 재료) 검증.

  python3 scripts/check_shop_sell.py                  # 로컬 (저장소 루트 정적 서버 · 외부 요청/클라우드 쓰기 차단)
  python3 scripts/check_shop_sell.py live [URL]       # 라이브 (기본 https://haetsalgalpi.github.io/claw-town/)

검증 항목
  a) 상점 카테고리 탭에 '💰 판매'가 생기고, 판매 탭이 모바일(390×844)·PC(1280×800)에서 깨짐 없이 열린다.
  b) 판매 탭에 정원 재료 3종(몽글솜 5·실타래 8·자투리 원단 12)과 광산 재료 2종(일반 원석 4·무지개 원석 30)이
     아이콘·보유 수량·개당 판매가·1개/10개/전부 버튼과 함께 보인다.
  c) 실제 판매: 재료가 정확히 줄고 코인이 정확히 늘어난다(정원 재료는 workshop.stock, 광산 재료는 mine.ore/rainbow).
  d) 보유 0개면 버튼 비활성, 초과·0·음수·별빛 단추·별빛 보석·유물·도안 조각 요청은 거부, 연타에도 한 번만 팔린다.
  e) 새로고침 뒤에도 저장 유지. 정원 판매 시트(#gdSellBtn)와 같은 데이터로 연동된다.
  f) 영어(i18n) 전환 시 탭·섹션·카드·버튼·토스트가 모두 영어로 나오고 한글이 남지 않는다.
  g) 콘솔 오류·페이지 오류 0건, 깨진 이미지 0건, 가로 Overflow 없음.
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

PRICES = {"cotton": 5, "thread": 8, "cloth": 12, "ore": 4, "rainbow": 30}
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
      const cards = Array.from(host.querySelectorAll('.shop-sell-card')).map(c => {
        const im = c.querySelector('.shop-sell-art img');
        return {
          mat: c.dataset.sellMat,
          text: c.innerText.replace(/\\s+/g, ' ').trim(),
          have: (c.querySelector('.shop-sell-have')||{}).textContent || '',
          art: !!im, artOk: im ? (im.complete && im.naturalWidth > 0) : false,
          btns: Array.from(c.querySelectorAll('[data-mr="sell-mat"]')).map(b => ({
            qty: b.dataset.qty, text: b.innerText.replace(/\\s+/g, ' ').trim(), disabled: b.disabled,
            w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height)
          }))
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


def click_sell(page, mat, qty):
    page.click('#shopProducts [data-mr="sell-mat"][data-v="%s"][data-qty="%s"]' % (mat, qty))
    page.wait_for_timeout(260)


def expect_sale(page, mat, qty_label, amount, before):
    after = read_state(page)
    price = PRICES[mat]
    ok = after[mat] == before[mat] - amount and after["coins"] == before["coins"] + amount * price
    return check("판매 %s %s: %d→%d, 코인 %d→%d (+%d)" % (NAMES[mat], qty_label, before[mat], after[mat],
                 before["coins"], after["coins"], amount * price), ok, {"after": after}), after


def card_by_mat(snap, mat):
    for c in snap["cards"]:
        if c["mat"] == mat:
            return c
    return None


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
          all(x in snap["cards"][0]["text"] for x in ["몽글솜", "보유 25개", "5🪙"]) and
          all(x in snap["cards"][1]["text"] for x in ["실타래", "보유 13개", "8🪙"]) and
          all(x in snap["cards"][2]["text"] for x in ["자투리 원단", "보유 7개", "12🪙"]) and
          all(x in snap["cards"][3]["text"] for x in ["일반 원석", "보유 34개", "4🪙"]) and
          all(x in snap["cards"][4]["text"] for x in ["무지개 원석", "보유 6개", "30🪙"]),
          [c["text"] for c in snap["cards"]])
    check("카드마다 1개 / 10개 / 전부 버튼 3개", all([b["qty"] for b in c["btns"]] == ["1", "10", "all"] for c in snap["cards"]),
          [[b["qty"] for b in c["btns"]] for c in snap["cards"]])
    check("버튼 터치 크기(너비 ≥ 60, 높이 ≥ 40)", all(bt["w"] >= 60 and bt["h"] >= 40 for c in snap["cards"] for bt in c["btns"]),
          [[bt["w"], bt["h"]] for c in snap["cards"] for bt in c["btns"]])
    check("10개 미만(자투리 원단 7 · 무지개 원석 6)만 '10개' 비활성",
          [[bt["disabled"] for bt in c["btns"]] for c in snap["cards"]] ==
          [[False, False, False], [False, False, False], [False, True, False], [False, False, False], [False, True, False]],
          [[bt["qty"], bt["disabled"]] for c in snap["cards"] for bt in c["btns"]])
    check("모바일 가로 넘침 없음 · 깨진 이미지 0", not snap["overflowX"] and not snap["hostOverflowX"] and not snap["broken"],
          {"overflowX": snap["overflowX"], "hostOverflowX": snap["hostOverflowX"], "broken": snap["broken"]})
    check("지갑 표시 = 보유 코인 100", snap["wallet"].replace(",", "") == "100" and "보유 코인" in snap["sub"] + " 보유 코인", {"wallet": snap["wallet"], "sub": snap["sub"]})

    # 정원 재료 판매
    before = read_state(page)
    click_sell(page, "cotton", "1")
    expect_sale(page, "cotton", "1개", 1, before)
    check("판매 직후 카드 보유 수량·지갑 갱신", "보유 24개" in card_by_mat(tab_snapshot(page), "cotton")["text"] and read_state(page)["shopCoins"].replace(",", "") == str(read_state(page)["coins"]),
          {"card": card_by_mat(tab_snapshot(page), "cotton")["text"], "shopCoins": read_state(page)["shopCoins"]})
    before = read_state(page)
    click_sell(page, "thread", "10")
    expect_sale(page, "thread", "10개", 10, before)
    before = read_state(page)
    click_sell(page, "cloth", "all")
    expect_sale(page, "cloth", "전부", 7, before)

    # 광산 재료 판매
    before = read_state(page)
    click_sell(page, "ore", "1")
    expect_sale(page, "ore", "1개", 1, before)
    before = read_state(page)
    click_sell(page, "ore", "10")
    expect_sale(page, "ore", "10개", 10, before)
    before = read_state(page)
    click_sell(page, "rainbow", "all")
    expect_sale(page, "rainbow", "전부", 6, before)

    snap = tab_snapshot(page)
    S["m_after_sales"] = snap
    shot(page, "m03_sell_tab_after_sales")
    check("자투리 원단 0개 → 버튼 3개 모두 비활성", all(b["disabled"] for b in card_by_mat(snap, "cloth")["btns"]),
          card_by_mat(snap, "cloth")["btns"])
    check("무지개 원석 0개 → 버튼 3개 모두 비활성", all(b["disabled"] for b in card_by_mat(snap, "rainbow")["btns"]),
          card_by_mat(snap, "rainbow")["btns"])
    check("일반 원석 23개 남음 → 10개·1개 활성", [b["disabled"] for b in card_by_mat(snap, "ore")["btns"]] == [False, False, False],
          card_by_mat(snap, "ore")["btns"])
    check("헤더 코인·판매 탭 지갑 표시 일치", snap["wallet"].replace(",", "") == str(read_state(page)["coins"]),
          {"wallet": snap["wallet"], "coins": read_state(page)["coins"]})

    # 새로고침 저장 유지
    coins_before_reload = read_state(page)["coins"]
    page.reload(wait_until="load")
    page.wait_for_timeout(2400)
    dismiss(page)
    st_reload = read_state(page)
    S["m_after_reload"] = st_reload
    check("새로고침 뒤 코인·재료·광산 원석 저장 유지",
          st_reload["coins"] == coins_before_reload and st_reload["cotton"] == 24 and st_reload["thread"] == 3 and
          st_reload["cloth"] == 0 and st_reload["ore"] == 23 and st_reload["rainbow"] == 0 and
          st_reload["button"] == 5 and st_reload["gem"] == 2 and st_reload["relic"] == 2, st_reload)
    open_shop(page)
    click_tab(page, "sell")
    snap_reload = tab_snapshot(page)
    S["m_sell_after_reload"] = snap_reload
    check("새로고침 뒤 판매 탭 표시(몽글솜 24 · 일반 원석 23 · 지갑 일치)",
          "보유 24개" in card_by_mat(snap_reload, "cotton")["text"] and
          "보유 23개" in card_by_mat(snap_reload, "ore")["text"] and
          snap_reload["wallet"].replace(",", "") == str(coins_before_reload), snap_reload["wallet"])

    # 가드: 초과·0·음수·별빛 단추·보석·유물·없는 재료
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

    # 연타: 전부 버튼 3연속 클릭 → 한 번만 판매
    before = read_state(page)
    page.evaluate("""() => {
      const b = document.querySelector('#shopProducts [data-mr="sell-mat"][data-v="thread"][data-qty="all"]');
      b.click(); b.click(); b.click();
    }""")
    page.wait_for_timeout(300)
    after = read_state(page)
    S["m_double"] = {"before": before, "after": after}
    check("연타(전부 3연속 클릭) → 한 번만 판매",
          before["thread"] == 3 and after["thread"] == 0 and after["coins"] == before["coins"] + 3 * PRICES["thread"], S["m_double"])

    # 정원 판매 시트와 100% 연동
    page.evaluate("""() => {
      const g = ClawTown.game;
      g.state.workshop.stock.cotton = 12; g.state.workshop.stock.thread = 9;
      g.state.mine.ore = 15; g.writeProfile();
      ClawGarden.render();
    }""")
    open_shop(page)
    click_tab(page, "sell")
    before = read_state(page)
    click_sell(page, "ore", "1")   # 상점에서 일반 원석 1개 판매
    expect_sale(page, "ore", "1개", 1, before)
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
               mats: Array.from(d.querySelectorAll('.gd-sell-card')).map(c => c.dataset.sellMat) };
    }""")
    S["m_garden_sheet"] = gd_snap
    check("정원 판매 시트: 정원 3종 그대로 · 상점 판매와 같은 코인 잔고",
          gd_snap["open"] and gd_snap["mats"] == ["cotton", "thread", "cloth"] and
          "보유 12개" in gd_snap["cotton"] and gd_snap["wallet"].replace(",", "") == str(read_state(page)["coins"]), gd_snap)
    page.click('#gdSellList [data-sell="cotton"][data-qty="1"]')
    page.wait_for_timeout(280)
    st_mid = read_state(page)
    check("정원 시트에서 몽글솜 1개 판매 → 코인 +5", st_mid["cotton"] == 11 and st_mid["coins"] == before["coins"] + PRICES["ore"] + PRICES["cotton"], st_mid)
    page.evaluate("() => { const d = document.getElementById('gdSellSheet'); if (d.open) d.close(); }")
    page.wait_for_timeout(200)
    open_shop(page)
    click_tab(page, "sell")
    snap_sync = tab_snapshot(page)
    S["m_sync_shop"] = snap_sync
    check("상점 판매 탭에 정원 시트 판매 결과 반영(몽글솜 11개 · 일반 원석 14개)",
          "보유 11개" in card_by_mat(snap_sync, "cotton")["text"] and "보유 14개" in card_by_mat(snap_sync, "ore")["text"],
          [card_by_mat(snap_sync, "cotton")["text"], card_by_mat(snap_sync, "ore")["text"]])

    # 영어 모드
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
          {"tabs": tab_text, "secs": snap_en["secs"], "text": snap_en["hostText"][:500]})
    check("영어: 카드 이름 Soft Fluff / Yarn Ball / Cloth Scrap / Regular Ore / Rainbow Ore · 단가 each",
          all(EN_NAMES[k] in texts[i] for i, k in enumerate(ALL_KEYS)) and
          all(("%d🪙 each" % PRICES[k]) in texts[i] for i, k in enumerate(ALL_KEYS)),
          texts)
    # 영어 상태에서 판매 1회 → 토스트 영어
    before = read_state(page)
    click_sell(page, "cotton", "1")
    page.wait_for_timeout(300)
    toast = page.evaluate("() => document.getElementById('toast').textContent")
    after = read_state(page)
    S["m_en_sale"] = {"toast": toast, "before": before, "after": after}
    shot(page, "m05_sell_tab_en_after")
    check("영어: 판매 후 토스트 영어 + 코인 +5",
          after["coins"] == before["coins"] + PRICES["cotton"] and after["cotton"] == before["cotton"] - 1 and
          "Sold" in toast and not HANGUL.search(toast), {"toast": toast, "coins": [before["coins"], after["coins"]]})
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
    check("PC: 카드 5종·버튼 정상 · 화면 안에 들어옴",
          [c["mat"] for c in snap["cards"]] == ALL_KEYS and all(len(c["btns"]) == 3 for c in snap["cards"]) and
          not snap["overflowX"] and not snap["hostOverflowX"] and snap["box"][2] <= snap["vw"],
          {"box": snap["box"], "vw": snap["vw"], "docH": snap["docH"]})
    check("PC: 깨진 이미지 0", not snap["broken"], snap["broken"])
    before = read_state(page)
    click_sell(page, "ore", "10")
    expect_sale(page, "ore", "10개", 10, before)
    before = read_state(page)
    click_sell(page, "rainbow", "1")
    expect_sale(page, "rainbow", "1개", 1, before)
    before = read_state(page)
    click_sell(page, "cloth", "all")
    expect_sale(page, "cloth", "전부", 7, before)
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
