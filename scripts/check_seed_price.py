#!/usr/bin/env python3
"""🌱 마법의 정원 — 씨앗 상점 가격(일반 15 · 중급 40 · 고급 160 · 희귀 500코인) 검증.

  python3 scripts/check_seed_price.py                  # 로컬 (저장소 루트 정적 서버 · 외부 요청/클라우드 쓰기 차단)
  python3 scripts/check_seed_price.py live [URL]       # 라이브 (기본 https://haetsalgalpi.github.io/claw-town/)

검증 항목 (모바일 390×844)
  a) 정원 씨앗 상점(#gdSeedSheet)이 화면 안에 깨짐 없이 열린다.
  b) GardenData.SEEDS 가격 = 15 / 40 / 160 / 500.
  c) 상점 카드 4종에 15🪙 · 40🪙 · 160🪙 · 500🪙 표시(고급 160 · 희귀 500).
  d) 실구매: 고급 1개 → −160코인 · 보유+1, 희귀 1개 → −500코인 · 보유+1, 희귀 2개 → −1,000코인.
  e) 코인이 모자라면 구매 거부(잔고·보유 불변, 안내 문구).
  f) 새로고침 뒤에도 잔고·보유 씨앗 유지. 콘솔 오류·페이지 오류 0건.
"""
import json
import mimetypes
import os
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
LIVE = len(sys.argv) > 1 and sys.argv[1] == "live"
BASE = (sys.argv[2] if LIVE and len(sys.argv) > 2 else "https://haetsalgalpi.github.io/claw-town/").rstrip("/")
OUT = os.path.join(ROOT, "screenshots", "seed_price", "live" if LIVE else "local")
os.makedirs(OUT, exist_ok=True)

EXPECT = [15, 40, 160, 500]
NAMES = ["일반 씨앗", "중급 씨앗", "고급 씨앗", "희귀 씨앗"]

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
    print(("  PASS " if ok else "  FAIL ") + name + ("" if detail is None else " :: " + json.dumps(detail, ensure_ascii=False)[:400]), flush=True)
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


def boot(b, w, h, mobile, tag):
    ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if mobile else 1,
                        is_mobile=mobile, has_touch=mobile, locale="ko-KR")
    page = ctx.new_page()
    attach(page, tag)
    page.goto(BASE + "/index.html", wait_until="load", timeout=45000)
    page.wait_for_timeout(2600)
    for sel in ("#dailyBannerDismiss", "#dailyBannerClose"):
        try:
            if page.is_visible(sel):
                page.click(sel)
                page.wait_for_timeout(300)
        except Exception:
            pass
    for _ in range(8):
        page.evaluate("""() => {
          try { document.querySelectorAll('dialog[open]').forEach(d => { if (d.id !== 'gdSeedSheet') d.close(); }); } catch (e) {}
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
        page.wait_for_timeout(350)
    page.wait_for_timeout(200)
    return page


def seed_state(page, coins=2000, can=8):
    """검증용 잔고·물뿌리개 레벨 준비 (로컬·라이브 모두 게스트 기기 저장만 바꾼다)."""
    return page.evaluate("""([coins, can]) => {
      const g = ClawTown.game;
      g.state.coins = coins;
      const gd = ClawGarden.garden();
      gd.can = can;
      gd.seeds = {};
      gd.tour = { started: true, done: true, completed: true, skipped: true, granted: true, seedGiftClaimed: true,
                  step: 11, currentStep: 11, events: {} };
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      g.state.encounter = { day: day, cap: 1, roll: 1, shown: 1, seen: [] };
      g.writeProfile(); g.refreshWallet(); ClawGarden.save(); ClawGarden.render();
      return { coins: g.state.coins, can: gd.can, seeds: gd.seeds };
    }""", [coins, can])


def read_state(page):
    return page.evaluate("""() => {
      const s = ClawTown.game.state, gd = ClawGarden.garden();
      return { coins: s.coins, seeds: Object.assign({}, gd.seeds),
               gdCoins: (document.getElementById('gdCoins')||{}).textContent,
               hudCoin: (document.getElementById('hudCoin')||{}).textContent,
               toast: (document.getElementById('toast')||{}).textContent };
    }""")


def open_garden(page):
    page.evaluate("() => ClawGarden.open()")
    page.wait_for_timeout(700)
    return page.evaluate("() => document.getElementById('screen-garden').classList.contains('active')")


def shop_snapshot(page):
    return page.evaluate("""() => {
      const d = document.getElementById('gdSeedSheet');
      const r = d.getBoundingClientRect();
      const cards = Array.from(d.querySelectorAll('.gd-seed')).map(c => ({
        id: c.dataset.seed,
        text: c.innerText.replace(/\\s+/g, ' ').trim(),
        own: (c.querySelector('.gd-own')||{}).textContent,
        locked: c.classList.contains('is-locked'),
        buy: c.querySelector('.gd-seed-buy') ? c.querySelector('.gd-seed-buy').innerText.replace(/\\s+/g, ' ').trim() : null,
        art: !!c.querySelector('.gd-seed-art img, .gd-seed-art svg'),
        box: (() => { const q = c.getBoundingClientRect(); return [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)]; })()
      }));
      return { open: d.open, title: (d.querySelector('h2')||{}).textContent,
               sub: (document.getElementById('gdSeedSub')||{}).textContent,
               cards, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
               vw: innerWidth, vh: innerHeight, overflowX: d.scrollWidth > d.clientWidth + 1,
               dataPrices: GardenData.SEEDS.map(s => ({ id: s.id, name: s.name, price: s.price })) };
    }""")


def click_buy(page, seed_id, qty=None):
    if qty is not None:
        page.evaluate("""([id, q]) => {
          const inp = document.querySelector('#gdSeedList .gd-seed[data-seed="' + id + '"] input');
          inp.value = q; inp.dispatchEvent(new Event('input', { bubbles: true }));
        }""", [seed_id, qty])
    page.click('#gdSeedList .gd-seed[data-seed="%s"] [data-buy="%s"]' % (seed_id, seed_id))
    page.wait_for_timeout(320)


def mobile_flow(b):
    print("[모바일 390x844]", flush=True)
    page = boot(b, 390, 844, True, "M")
    S["m_seed"] = seed_state(page)
    S["m_open_garden"] = open_garden(page)
    check("마법의 정원 화면 열림", S["m_open_garden"])
    shot(page, "m01_garden")

    page.click("#gdShopBtn")
    page.wait_for_timeout(500)
    snap = shop_snapshot(page)
    S["m_shop_initial"] = snap
    shot(page, "m02_seed_shop")
    check("씨앗 상점 시트 열림", snap["open"] is True and "씨앗" in (snap["title"] or ""), snap["title"])
    check("GardenData.SEEDS 가격 = 15 / 40 / 160 / 500",
          [x["price"] for x in snap["dataPrices"]] == EXPECT, snap["dataPrices"])
    check("상점 카드 4종(일반·중급·고급·희귀) 노출", [c["id"] for c in snap["cards"]] == ["1", "2", "3", "4"],
          [c["id"] for c in snap["cards"]])
    check("고급 씨앗 카드에 160🪙 · 희귀 씨앗 카드에 500🪙 표시",
          "고급 씨앗" in snap["cards"][2]["text"] and snap["cards"][2]["buy"] and "160🪙" in snap["cards"][2]["buy"] and
          "희귀 씨앗" in snap["cards"][3]["text"] and snap["cards"][3]["buy"] and "500🪙" in snap["cards"][3]["buy"],
          [c["buy"] for c in snap["cards"]])
    check("일반 15🪙 · 중급 40🪙 유지",
          "15🪙" in (snap["cards"][0]["buy"] or "") and "40🪙" in (snap["cards"][1]["buy"] or ""),
          [c["buy"] for c in snap["cards"]])
    check("4종 모두 해금 상태(Lv.8)로 구매 버튼 표시", all((not c["locked"]) and c["buy"] for c in snap["cards"]), [c["locked"] for c in snap["cards"]])
    check("모바일 시트가 화면 안에 들어옴(가로 넘침 없음)",
          snap["box"][0] >= 0 and snap["box"][1] >= 0 and snap["box"][0] + snap["box"][2] <= snap["vw"] + 1 and
          snap["box"][1] + snap["box"][3] <= snap["vh"] + 1 and not snap["overflowX"],
          {"box": snap["box"], "vw": snap["vw"], "vh": snap["vh"], "overflowX": snap["overflowX"]})

    # d) 실구매 차감
    before = read_state(page)
    click_buy(page, 3, 1)
    after = read_state(page)
    S["m_buy_tier3"] = {"before": before, "after": after}
    shot(page, "m03_bought_tier3")
    check("고급 씨앗 1개 구매: 코인 −160 · 보유 1",
          after["coins"] == before["coins"] - 160 and after["seeds"].get("3") == 1 and
          "고급 씨앗 1개를 샀어요" in after["toast"],
          {"coins": [before["coins"], after["coins"]], "seeds": after["seeds"], "toast": after["toast"]})

    before = after
    click_buy(page, 4, 1)
    after = read_state(page)
    S["m_buy_tier4"] = {"before": before, "after": after}
    shot(page, "m04_bought_tier4")
    check("희귀 씨앗 1개 구매: 코인 −500 · 보유 1",
          after["coins"] == before["coins"] - 500 and after["seeds"].get("4") == 1 and
          "희귀 씨앗 1개를 샀어요" in after["toast"],
          {"coins": [before["coins"], after["coins"]], "seeds": after["seeds"], "toast": after["toast"]})

    before = after
    click_buy(page, 4, 2)
    after = read_state(page)
    S["m_buy_tier4_x2"] = {"before": before, "after": after}
    snap2 = shop_snapshot(page)
    shot(page, "m05_bought_tier4_x2")
    check("희귀 씨앗 2개 구매: 코인 −1,000 · 보유 3 · 카드 '보유 3' 갱신",
          after["coins"] == before["coins"] - 1000 and after["seeds"].get("4") == 3 and "보유 3" in (snap2["cards"][3]["own"] or ""),
          {"coins": [before["coins"], after["coins"]], "seeds": after["seeds"], "own": snap2["cards"][3]["own"]})

    # e) 코인 부족 가드
    page.evaluate("""() => { const g = ClawTown.game; g.state.coins = 100; g.writeProfile(); g.refreshWallet(); ClawGarden.save(); ClawGarden.openSeedSheet(); }""")
    page.wait_for_timeout(400)
    before = read_state(page)
    click_buy(page, 3, 1)
    after = read_state(page)
    S["m_poor_guard"] = {"before": before, "after": after}
    shot(page, "m06_insufficient")
    check("코인 100으로 고급(160) 구매 시도 거부: 잔고·보유 불변 + '코인이 모자라요' 안내",
          after["coins"] == 100 and after["seeds"].get("3") == 1 and "코인이 모자라요" in after["toast"],
          {"coins": after["coins"], "seeds": after["seeds"], "toast": after["toast"]})

    # f) 새로고침 뒤 저장 유지
    coins_before_reload = read_state(page)["coins"]
    page.reload(wait_until="load")
    page.wait_for_timeout(2600)
    for sel in ("#dailyBannerDismiss", "#dailyBannerClose"):
        try:
            if page.is_visible(sel):
                page.click(sel)
                page.wait_for_timeout(250)
        except Exception:
            pass
    page.evaluate("() => { document.querySelectorAll('dialog[open]').forEach(d => { try { d.close(); } catch(e){} }); }")
    st_reload = read_state(page)
    S["m_after_reload"] = st_reload
    check("새로고침 뒤 코인·보유 씨앗 저장 유지(코인 100 · 고급 1 · 희귀 3)",
          st_reload["coins"] == coins_before_reload and st_reload["seeds"].get("3") == 1 and st_reload["seeds"].get("4") == 3,
          st_reload)
    open_garden(page)
    page.wait_for_timeout(500)
    page.click("#gdShopBtn")
    page.wait_for_timeout(450)
    snap_r = shop_snapshot(page)
    S["m_shop_after_reload"] = snap_r
    shot(page, "m07_after_reload")
    check("새로고침 뒤 상점 카드 보유 수량(고급 1 · 희귀 3)과 가격(160🪙 · 500🪙) 유지",
          "보유 1" in (snap_r["cards"][2]["own"] or "") and "보유 3" in (snap_r["cards"][3]["own"] or "") and
          "160🪙" in (snap_r["cards"][2]["buy"] or "") and "500🪙" in (snap_r["cards"][3]["buy"] or ""),
          {"own": [c["own"] for c in snap_r["cards"]], "buy": [c["buy"] for c in snap_r["cards"]]})
    page.context.close()


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        mobile_flow(b)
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
    print("blocked:", report["blocked"][:6])
    print("failed checks:", report["failed_checks"])
    print("shots:", report["shots"])
    print("report:", out_json)
    print("RESULT:", "PASS" if report["pass"] else "FAIL")
    sys.exit(0 if report["pass"] else 1)


if __name__ == "__main__":
    main()
