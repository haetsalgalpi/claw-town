#!/usr/bin/env python3
"""🛍️ 클로 타운 상점 — 아이템(goods) 탭 상품 여러 개 구매 검증.

  python3 scripts/check_shop_goods_multibuy.py                  # 로컬 (저장소 루트 정적 서버 · 외부 요청/클라우드 쓰기 차단)
  python3 scripts/check_shop_goods_multibuy.py live [URL]       # 라이브 (기본 https://haetsalgalpi.github.io/claw-town/)

검증 항목 (모바일 390×844 · KO / EN)
  a) 아이템 탭 티켓(35코인) 상세 모달에 − / 숫자 입력칸 / + / 최대 수량 UI가 생기고,
     최대 = 지금 코인으로 살 수 있는 개수(1~99)로 잡힌다.
  b) − / + 버튼과 숫자 직접 입력이 1~최대 안에서 움직인다.
     최대 초과 입력은 즉시 최대로 클램핑, 0·빈 값은 구매 버튼을 잠그고 포커스 아웃 시 1로 보정된다.
  c) 3개 구매: 코인 105 차감 · 티켓 +3 · 토스트 '기계 초기화 티켓 3개 구매했어요 · 뽑기방에서 사용'.
  d) 최대 구매: 코인 100이면 최대 2개(70코인), 코인 5000이면 99개 상한(3,465코인)으로 결제·지급.
  e) 새로고침 뒤에도 코인·티켓 보유량 유지.
  f) 가구 할인(05 40% → 개당 21코인) + 환급(06 1% · Math.random=0) 상태에서 3개 구매:
     총 63코인 결제 · 21코인 기준이 아닌 총 결제액 기준 50% 환급 31코인 1회 · 티켓 +3.
  g) 재료 상점 상세 모달(output 수량) 기존 동작 회귀 없음.
  h) 영어(EN) 전환 시 수량 UI·합계·구매·토스트가 모두 영어로 나오고 한글이 남지 않는다.
  i) PC 1280×800 모달 수량 줄이 모달 안에 들어오고 가로 Overflow 없음.
  j) 콘솔 오류·페이지 오류 0건, 깨진 이미지 0건, 가로 Overflow 없음.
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
OUT = os.path.join(ROOT, "screenshots", "shop_goods_multibuy", "live" if LIVE else "local")
os.makedirs(OUT, exist_ok=True)

HANGUL = re.compile(r"[\uac00-\ud7a3]")
UNIT = 35            # 기계 초기화 티켓 정가
UNIT_DEAL = 21       # 05 40% 할인가 (35 * 0.6 = 21)
NAME = "기계 초기화 티켓"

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
    print(("  PASS " if ok else "  FAIL ") + name + ("" if detail is None else " :: " + json.dumps(detail, ensure_ascii=False)[:460]), flush=True)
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


def boot(b, tag, lang="ko", width=390, height=844):
    ctx = b.new_context(viewport={"width": width, "height": height}, device_scale_factor=2,
                        is_mobile=(width < 700), has_touch=(width < 700),
                        locale="ko-KR" if lang == "ko" else "en-US")
    page = ctx.new_page()
    attach(page, tag)
    page.goto(BASE + "/index.html", wait_until="load", timeout=45000)
    page.wait_for_timeout(2600)
    if lang == "en":
        page.evaluate("() => { try { localStorage.setItem('clawtown_lang', 'en'); } catch (e) {} }")
        page.reload(wait_until="load")
        page.wait_for_timeout(2400)
    dismiss(page)
    return ctx, page


def seed_coins(page, coins, tickets=0):
    page.evaluate("""([coins, tickets]) => {
      try { document.querySelectorAll('dialog[open]').forEach(d => { try { d.close(); } catch (e) {} }); } catch (e) {}
      const g = ClawTown.game;
      g.state.coins = coins;
      g.state.tickets = tickets;
      g.writeProfile(); g.refreshWallet();
    }""", [coins, tickets])
    page.wait_for_timeout(120)


def open_shop(page, cat):
    page.evaluate("() => ClawTown.game.showScreen('myroom-interior')")
    page.wait_for_timeout(450)
    dismiss(page)
    page.click('#shopCats [data-mr="shop-cat"][data-v="%s"]' % cat)
    page.wait_for_timeout(400)


def read_state(page):
    return page.evaluate("""() => {
      const s = ClawTown.game.state;
      return { coins: s.coins, tickets: s.tickets || 0,
               toast: (document.getElementById('toast') || {}).textContent || '' };
    }""")


def read_dialog(page):
    return page.evaluate("""() => {
      const d = document.querySelector('dialog.shop-detail:not(.deal-detail)');
      if (!d) return null;
      const r = d.getBoundingClientRect();
      const inp = d.querySelector('[data-qty-input]');
      const info = s => { const b = d.querySelector(s); return b ? { disabled: !!b.disabled, text: b.textContent.trim(), aria: b.getAttribute('aria-label') } : null; };
      const buy = d.querySelector('[data-purchase]');
      const q = d.querySelector('.shop-buy-qty');
      const qr = q ? q.getBoundingClientRect() : null;
      const out = d.querySelector('output');
      return {
        text: d.innerText.replace(/\\s+/g, ' ').trim(),
        h2: (d.querySelector('h2') || {}).textContent || '',
        total: (d.querySelector('[data-total]') || {}).textContent || '',
        input: inp ? { value: inp.value, min: inp.min, max: inp.max, aria: inp.getAttribute('aria-label'),
                       w: Math.round(inp.getBoundingClientRect().width), h: Math.round(inp.getBoundingClientRect().height) } : null,
        output: out ? out.textContent.trim() : null,
        plus: info('[data-step="1"]'), minus: info('[data-step="-1"]'), max: info('[data-step="max"]'),
        buy: buy ? { disabled: !!buy.disabled, text: buy.textContent.trim() } : null,
        qty: q ? { w: Math.round(qr.width), h: Math.round(qr.height), fits: qr.left >= r.left - 1 && qr.right <= r.right + 1 } : null,
        dialogW: Math.round(r.width),
        overflowX: document.documentElement.scrollWidth > innerWidth + 1
      };
    }""")


def open_detail(page, id_):
    page.click('#shopProducts .shop-tile[data-v="%s"]' % id_)
    page.wait_for_timeout(400)


def set_qty(page, value):
    page.evaluate("""(v) => {
      const i = document.querySelector('dialog.shop-detail [data-qty-input]');
      i.value = v;
      i.dispatchEvent(new Event('input', { bubbles: true }));
    }""", value)
    page.wait_for_timeout(120)


def blur_qty(page):
    page.evaluate("""() => {
      const i = document.querySelector('dialog.shop-detail [data-qty-input]');
      i.dispatchEvent(new Event('change', { bubbles: true }));
      i.blur();
    }""")
    page.wait_for_timeout(120)


def main_flow(b):
    print("[모바일 390x844 KO · %s]" % ("LIVE" if LIVE else "LOCAL"), flush=True)
    ctx, page = boot(b, "M")
    seed_coins(page, 200, 0)
    open_shop(page, "items")
    tiles = page.evaluate("""() => Array.from(document.querySelectorAll('#shopProducts .shop-tile')).map(t => ({
      id: t.dataset.v, text: t.innerText.replace(/\\s+/g, ' ').trim() }))""")
    check("아이템 탭에 티켓(35 코인) 상품이 보인다", any(t["id"] == "ticket" and "35" in t["text"] for t in tiles), tiles)
    open_detail(page, "ticket")
    d = read_dialog(page)
    S["detail_open"] = d
    shot(page, "m01_ticket_detail")
    check("상세 모달: − / 숫자 입력칸 / + / 최대 수량 UI 표시 (입력칸·버튼 4개)",
          d is not None and d["input"] is not None and d["qty"] is not None and d["qty"]["fits"] and
          d["input"]["max"] == "5" and d["input"]["value"] == "1" and d["input"]["aria"] == "구매 수량" and
          d["minus"]["aria"] == "수량 줄이기" and d["plus"]["aria"] == "수량 늘리기" and
          d["minus"]["disabled"] and not d["plus"]["disabled"] and not d["max"]["disabled"] and
          d["max"]["text"] == "최대",
          {"input": d and d["input"], "qty": d and d["qty"], "buy": d and d["buy"]})
    check("코인 200 · 개당 35코인 → 최대 5개 · 첫 합계 '총 35코인'",
          d["input"]["max"] == "5" and d["total"] == "총 35코인" and "보유 0개 · 개당 35코인" in d["text"],
          {"total": d["total"], "text": d["text"][:160]})

    # ---------- − / + 버튼 ----------
    page.click("dialog.shop-detail [data-step='1']")
    page.wait_for_timeout(100)
    page.click("dialog.shop-detail [data-step='1']")
    page.wait_for_timeout(100)
    d2 = read_dialog(page)
    check("+ 두 번 → 3개 · 합계 '총 105코인' · − 활성",
          d2["input"]["value"] == "3" and d2["total"] == "총 105코인" and not d2["minus"]["disabled"],
          {"value": d2["input"]["value"], "total": d2["total"]})
    page.click("dialog.shop-detail [data-step='-1']")
    page.wait_for_timeout(100)
    d3 = read_dialog(page)
    check("− 한 번 → 2개 · 합계 '총 70코인'", d3["input"]["value"] == "2" and d3["total"] == "총 70코인",
          {"value": d3["input"]["value"], "total": d3["total"]})

    # ---------- 숫자 직접 입력 ----------
    set_qty(page, "4")
    d4 = read_dialog(page)
    check("숫자 직접 입력 4 → 합계 '총 140코인' · 구매 활성", d4["input"]["value"] == "4" and d4["total"] == "총 140코인" and not d4["buy"]["disabled"],
          {"value": d4["input"]["value"], "total": d4["total"], "buy": d4["buy"]})
    set_qty(page, "99")
    d5 = read_dialog(page)
    check("최대 초과 입력 99 → 즉시 5로 클램핑 · 합계 '총 175코인'",
          d5["input"]["value"] == "5" and d5["total"] == "총 175코인" and d5["plus"]["disabled"] and d5["max"]["disabled"],
          {"value": d5["input"]["value"], "total": d5["total"]})
    set_qty(page, "0")
    d6 = read_dialog(page)
    check("0 입력 → 구매 잠금 · 합계 '총 0코인'",
          d6["input"]["value"] == "0" and d6["buy"]["disabled"] and d6["total"] == "총 0코인",
          {"value": d6["input"]["value"], "buy": d6["buy"], "total": d6["total"]})
    set_qty(page, "")
    d7 = read_dialog(page)
    blur_qty(page)
    d7b = read_dialog(page)
    check("빈 값 → 구매 잠금, 확정(포커스 아웃) 시 1로 보정",
          d7["buy"]["disabled"] and d7b["input"]["value"] == "1" and not d7b["buy"]["disabled"] and d7b["total"] == "총 35코인",
          {"empty": d7["buy"], "after": d7b["input"]["value"], "total": d7b["total"]})

    # ---------- 3개 구매 ----------
    set_qty(page, "3")
    before = read_state(page)
    page.click("dialog.shop-detail [data-purchase]")
    page.wait_for_timeout(700)
    after = read_state(page)
    S["buy3"] = {"before": before, "after": after}
    shot(page, "m02_after_buy3")
    check("3개 구매: 코인 200 → 95 (−105) · 티켓 0 → 3",
          after["coins"] == before["coins"] - 3 * UNIT and after["tickets"] == before["tickets"] + 3,
          {"paid": before["coins"] - after["coins"], "tickets": after["tickets"]})
    check("토스트: '기계 초기화 티켓 3개 구매했어요 · 뽑기방에서 사용'",
          after["toast"] == "기계 초기화 티켓 3개 구매했어요 · 뽑기방에서 사용", after["toast"])
    check("구매 뒤 상세 모달이 닫히고 목록으로 돌아간다", read_dialog(page) is None)

    # 상세 다시 열면 보유 3개
    open_detail(page, "ticket")
    d8 = read_dialog(page)
    shot(page, "m03_detail_owned3")
    check("다시 연 상세: '보유 3개' · 최대 = floor(95/35) = 2개",
          "보유 3개 · 개당 35코인" in d8["text"] and d8["input"]["max"] == "2",
          {"text": d8["text"][:120], "max": d8["input"]["max"]})
    page.click("dialog.shop-detail [data-close]")
    page.wait_for_timeout(200)

    # ---------- 새로고침 유지 ----------
    page.reload(wait_until="load")
    page.wait_for_timeout(2400)
    dismiss(page)
    rl = read_state(page)
    S["after_reload"] = rl
    check("새로고침 뒤에도 코인 95 · 티켓 3 유지", rl["coins"] == 95 and rl["tickets"] == 3, rl)

    # ---------- 최대 구매: 코인 100 → 2개 ----------
    seed_coins(page, 100, 3)
    open_shop(page, "items")
    open_detail(page, "ticket")
    d9 = read_dialog(page)
    page.click("dialog.shop-detail [data-step='max']")
    page.wait_for_timeout(120)
    d9b = read_dialog(page)
    shot(page, "m04_max_2")
    check("코인 100 → 최대 2개 · '최대' 누르면 2개 · 합계 '총 70코인'",
          d9["input"]["max"] == "2" and d9b["input"]["value"] == "2" and d9b["total"] == "총 70코인",
          {"max": d9["input"]["max"], "value": d9b["input"]["value"], "total": d9b["total"]})
    before = read_state(page)
    page.click("dialog.shop-detail [data-purchase]")
    page.wait_for_timeout(700)
    after = read_state(page)
    S["buy_max2"] = {"before": before, "after": after}
    check("최대 구매 2개: 코인 100 → 30 (−70) · 티켓 3 → 5 · 토스트 '기계 초기화 티켓 2개 구매했어요 · 뽑기방에서 사용'",
          after["coins"] == 30 and after["tickets"] == 5 and after["toast"] == "기계 초기화 티켓 2개 구매했어요 · 뽑기방에서 사용",
          {"after": after, "paid": before["coins"] - after["coins"]})

    # ---------- 최대 구매: 코인 5000 → 99개 상한 ----------
    seed_coins(page, 5000, 5)
    open_detail(page, "ticket")
    d10 = read_dialog(page)
    check("코인 5000 → 최대가 99개 상한으로 잡힌다", d10["input"]["max"] == "99", d10["input"])
    page.click("dialog.shop-detail [data-step='max']")
    page.wait_for_timeout(120)
    d10b = read_dialog(page)
    shot(page, "m05_max_99")
    check("'최대' 누르면 99개 · 합계 '총 3,465코인'",
          d10b["input"]["value"] == "99" and d10b["total"] == "총 3,465코인", {"value": d10b["input"]["value"], "total": d10b["total"]})
    before = read_state(page)
    page.click("dialog.shop-detail [data-purchase]")
    page.wait_for_timeout(800)
    after = read_state(page)
    S["buy_max99"] = {"before": before, "after": after}
    check("99개 구매: 코인 5000 → 1,535 (−3,465) · 티켓 5 → 104",
          after["coins"] == 5000 - 99 * UNIT and after["tickets"] == 5 + 99,
          {"paid": before["coins"] - after["coins"], "tickets": after["tickets"]})
    page.reload(wait_until="load")
    page.wait_for_timeout(2400)
    dismiss(page)
    rl2 = read_state(page)
    check("새로고침 뒤에도 코인 1,535 · 티켓 104 유지", rl2["coins"] == 1535 and rl2["tickets"] == 104, rl2)

    # ---------- 재료 상점 상세(output 수량) 회귀 ----------
    seed_coins(page, 500, 104)
    open_shop(page, "materials")
    open_detail(page, "cotton")
    m1 = read_dialog(page)
    page.click("dialog.shop-detail [data-step='1']")
    page.wait_for_timeout(120)
    m2 = read_dialog(page)
    shot(page, "m06_material_detail")
    check("재료 상점 상세: 기존 output 수량 UI 그대로 + 한 번 → 2개 · 합계 '총 14코인'",
          m1["input"] is None and m1["output"] == "1" and m2["output"] == "2" and m2["total"] == "총 14코인",
          {"out1": m1["output"], "out2": m2["output"], "total": m2["total"]})
    page.click("dialog.shop-detail [data-close]")
    page.wait_for_timeout(200)

    # ---------- 오류·레이아웃 ----------
    health = page.evaluate("""() => {
      const broken = Array.from(document.images).filter(im => im.offsetParent && im.complete && im.naturalWidth === 0).map(im => im.getAttribute('src'));
      return { broken, overflowX: document.documentElement.scrollWidth > innerWidth + 1 };
    }""")
    S["health_m"] = health
    check("모바일 390×844: 깨진 이미지 0 · 가로 Overflow 없음", not health["broken"] and not health["overflowX"], health)
    ctx.close()

    # ---------- 05 할인 + 06 환급: 총 결제액 기준 1회 ----------
    print("[가구 효과 05 할인 40% + 06 환급 1% · 3개 구매]", flush=True)
    ctx2 = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                         is_mobile=True, has_touch=True, locale="ko-KR")
    page2 = ctx2.new_page()
    attach(page2, "FX")
    page2.goto(BASE + "/index.html", wait_until="load", timeout=45000)
    page2.wait_for_timeout(2600)
    dismiss(page2)
    page2.evaluate("""() => {
      const key = 'claw_town_orig_v1:myroom';
      const room = JSON.parse(localStorage.getItem(key) || '{}');
      room.owned = Object.assign({}, room.owned || {}, { xmas_wreath: true, strawberry_rug: true, xmas_gifts: true });
      room.effectSlots = ['xmas_wreath', 'xmas_wreath', 'xmas_wreath', 'xmas_wreath', 'strawberry_rug'];
      room.unlockedEffectSlots = 5;
      room.granted = true;
      localStorage.setItem(key, JSON.stringify(room));
    }""")
    page2.reload(wait_until="load")
    page2.wait_for_timeout(2400)
    dismiss(page2)
    seed_coins(page2, 500, 0)
    fx = page2.evaluate("""() => {
      const fx = FurnitureFX.current();
      return { slots: MyRoom.fx.slots(), cut05: fx.cut('05'), prob06: fx.prob('06') };
    }""")
    S["fx_seed"] = fx
    check("가구 효과 장착: 05 상점 할인 40% · 06 구매 환급 1%", fx["cut05"] == 40 and fx["prob06"] == 1, fx)
    open_shop(page2, "items")
    open_detail(page2, "ticket")
    f1 = read_dialog(page2)
    shot(page2, "m07_fx_discount_detail")
    check("할인 상세: 개당 21코인 (✨-40%) · 최대 floor(500/21)=23개",
          "개당 21코인 (✨-40%)" in f1["text"] and f1["input"]["max"] == "23",
          {"text": f1["text"][:140], "max": f1["input"]["max"]})
    set_qty(page2, "3")
    f2 = read_dialog(page2)
    check("3개 선택: 합계 = 3 × 21 = '총 63코인' (할인 단가 반영)", f2["total"] == "총 63코인", f2["total"])
    page2.evaluate("() => { window.__origRandom = Math.random; Math.random = function(){ return 0; }; }")
    chance = page2.evaluate("() => FurnitureFX.current().chance('06')")
    before = read_state(page2)
    page2.click("dialog.shop-detail [data-purchase]")
    page2.wait_for_timeout(800)
    page2.evaluate("() => { if (window.__origRandom) { Math.random = window.__origRandom; window.__origRandom = null; } }")
    after = read_state(page2)
    S["fx_buy3"] = {"before": before, "after": after, "chance06": chance}
    shot(page2, "m08_fx_after_buy3")
    refund = max(1, (3 * UNIT_DEAL) // 2)   # 총 63의 50% → 31 (개당 21 기준 10이 아님)
    check("05+06: 총 63코인 결제 · 총액 기준 50% 환급 31코인 1회(순 32코인 차감) · 티켓 +3",
          chance and before["coins"] - after["coins"] == 63 - refund and after["tickets"] == before["tickets"] + 3,
          {"net": before["coins"] - after["coins"], "refund": refund, "tickets": after["tickets"]})
    check("환급 토스트: '✨ 가구 효과 발동! 50% 환급 +31 코인'",
          after["toast"] == "✨ 가구 효과 발동! 50% 환급 +31 코인", after["toast"])
    # 할인 없는 상태에서 3개 구매 시 할인 메모가 토스트에 붙는지 — 같은 FX 컨텍스트에서 06 미발동(랜덤 0.9)으로 확인
    page2.evaluate("() => { window.__origRandom2 = Math.random; Math.random = function(){ return 0.9; }; }")
    open_detail(page2, "ticket")
    set_qty(page2, "1")
    before = read_state(page2)
    page2.click("dialog.shop-detail [data-purchase]")
    page2.wait_for_timeout(800)
    page2.evaluate("() => { if (window.__origRandom2) { Math.random = window.__origRandom2; window.__origRandom2 = null; } }")
    after = read_state(page2)
    S["fx_buy1_norefund"] = {"before": before, "after": after}
    check("06 미발동(랜덤 0.9) 1개 구매: 21코인 차감 · 토스트에 '✨ 할인 -40%' 표시",
          before["coins"] - after["coins"] == 21 and "✨ 할인 -40%" in after["toast"] and "1개 구매했어요" in after["toast"],
          {"paid": before["coins"] - after["coins"], "toast": after["toast"]})
    ctx2.close()

    # ---------- EN ----------
    print("[모바일 390x844 EN]", flush=True)
    ctx3, page3 = boot(b, "EN", lang="en")
    show_lang = page3.evaluate("() => ({ lang: I18n.getLang(), htmlLang: document.documentElement.lang })")
    S["en_lang"] = show_lang
    seed_coins(page3, 200, 0)
    open_shop(page3, "items")
    tiles_en = page3.evaluate("""() => Array.from(document.querySelectorAll('#shopProducts .shop-tile')).map(t => ({
      id: t.dataset.v, text: t.innerText.replace(/\\s+/g, ' ').trim() }))""")
    S["en_tiles"] = tiles_en
    open_detail(page3, "ticket")
    e1 = read_dialog(page3)
    S["en_detail"] = e1
    shot(page3, "m09_en_detail")
    check("EN 전환 확인", show_lang["lang"] == "en", show_lang)
    check("EN 상세: 수량 UI aria-label 'Purchase quantity' · 버튼 Max · Buy",
          e1 is not None and e1["input"]["aria"] == "Purchase quantity" and e1["max"]["text"] == "Max" and e1["buy"]["text"] == "Buy",
          {"input": e1 and e1["input"], "max": e1 and e1["max"], "buy": e1 and e1["buy"]})
    check("EN 상세 문구에 한글 없음 · 'Machine Reset Ticket' · 'Total 35 coins'",
          not HANGUL.search(e1["text"]) and "Machine Reset Ticket" in e1["text"] and "Total 35 coins" in e1["text"],
          e1["text"])
    set_qty(page3, "3")
    e2 = read_dialog(page3)
    shot(page3, "m10_en_qty3")
    check("EN 3개 입력: 합계 'Total 105 coins' · 한글 없음", e2["total"] == "Total 105 coins" and not HANGUL.search(e2["text"]),
          {"total": e2["total"], "text": e2["text"]})
    before = read_state(page3)
    page3.click("dialog.shop-detail [data-purchase]")
    page3.wait_for_timeout(700)
    after = read_state(page3)
    S["en_buy3"] = {"before": before, "after": after}
    check("EN 3개 구매: 코인 200 → 95 · 티켓 3 · 영어 토스트 (한글 없음)",
          after["coins"] == 95 and after["tickets"] == 3 and after["toast"] == "Machine Reset Ticket ×3 purchased · Use it at the arcade" and
          not HANGUL.search(after["toast"]),
          {"toast": after["toast"], "tickets": after["tickets"]})
    en_phrases = page3.evaluate("""() => [
      '기계 초기화 티켓 3개 구매했어요 · 뽑기방에서 사용 · ✨ 할인 -40%',
      '개당 21코인 (✨-40%)', '보유 3개 · 개당 35코인', '총 3,465코인'
    ].map(s => I18n.t(s))""")
    S["en_phrases"] = en_phrases
    check("EN 문구 조합: 할인 붙은 토스트·개당 할인가·보유 문구·큰 합계까지 한글 없음",
          all(not HANGUL.search(x) for x in en_phrases) and
          en_phrases[0] == "Machine Reset Ticket ×3 purchased · Use it at the arcade · ✨ off -40%" and
          en_phrases[1] == "21 coins each (✨-40%)" and en_phrases[2] == "Owned 3 units · 35 coins each" and
          en_phrases[3] == "Total 3,465 coins",
          en_phrases)
    ehealth = page3.evaluate("""() => ({ overflowX: document.documentElement.scrollWidth > innerWidth + 1 })""")
    check("EN 모바일 390×844: 가로 Overflow 없음", not ehealth["overflowX"], ehealth)
    ctx3.close()

    # ---------- PC 1280×800 ----------
    print("[PC 1280x800 KO]", flush=True)
    ctx4, page4 = boot(b, "PC", lang="ko", width=1280, height=800)
    seed_coins(page4, 200, 0)
    open_shop(page4, "items")
    open_detail(page4, "ticket")
    p1 = read_dialog(page4)
    shot(page4, "pc01_detail")
    check("PC 1280×800: 수량 줄이 모달 안에 들어오고 입력칸·버튼 정상 · Overflow 없음",
          p1 is not None and p1["qty"]["fits"] and p1["input"]["w"] >= 50 and p1["input"]["h"] >= 38 and not p1["overflowX"],
          {"qty": p1 and p1["qty"], "input": p1 and p1["input"], "overflowX": p1 and p1["overflowX"]})
    ctx4.close()


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--disable-dev-shm-usage"])
        main_flow(b)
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
