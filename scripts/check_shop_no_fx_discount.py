#!/usr/bin/env python3
"""🛡️ 클로 타운 상점 — 재료 상점·오늘의 추천 특가의 가구 할인(05)·환급(06) 제외 검증.

  python3 scripts/check_shop_no_fx_discount.py                  # 로컬 (저장소 루트 정적 서버 · 외부 요청/클라우드 쓰기 차단)
  python3 scripts/check_shop_no_fx_discount.py live [URL]       # 라이브 (기본 https://haetsalgalpi.github.io/claw-town/)

검증 항목
  a) 05 상점 할인(가구 40% 장착) + 06 구매 환급(1% · Math.random=0 으로 확정 발동) 상태에서
     재료 상점: 타일·상세 가격이 정가 7·11·16 그대로, 할인 배지(shop-off)·환급 토스트 없음.
     실제 구매 시 코인이 정확히 정가만큼만 줄고, 할인 단가로는 Workshop.buyMaterial 이 거절한다.
  b) 오늘의 추천 특가: 표시·상세 가격이 recommendPrice(−25% → 5·8·12) 그대로, 할인 중첩 배지 없음.
     실제 구매 시 코인이 특가만큼만 줄고(환급 없음), 할인 단가로는 Workshop.buyRecommend 이 거절한다.
  c) 아이템 탭: 가구 할인(05)이 여전히 적용(티켓 35 → 21 코인 · ✨-40% 배지 · 상세 표기)되고,
     06 환급도 그대로 발동한다(21 → 10 환급, 순 11 코인).
  d) 가구 탭: 가구 할인 배지(✨-40%)·할인가가 그대로 붙는다.
  e) 390×844 콘솔 오류·페이지 오류 0, 깨진 이미지 0, 가로 Overflow 없음.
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
OUT = os.path.join(ROOT, "screenshots", "shop_no_fx", "live" if LIVE else "local")
os.makedirs(OUT, exist_ok=True)

BUY = {"cotton": 7, "thread": 11, "cloth": 16}
DEAL = {"cotton": 5, "thread": 8, "cloth": 12}
SELL = {"cotton": 5, "thread": 8, "cloth": 12}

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


def boot(b, tag):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                        is_mobile=True, has_touch=True, locale="ko-KR")
    page = ctx.new_page()
    attach(page, tag)
    page.goto(BASE + "/index.html", wait_until="load", timeout=45000)
    page.wait_for_timeout(2600)
    dismiss(page)
    return page


def seed(page):
    """05 40% 할인(xmas_wreath ×4) + 06 1% 환급(strawberry_rug) 가구 장착 · 코인·재료 준비."""
    page.evaluate("""() => {
      const key = 'claw_town_orig_v1:myroom';
      const room = JSON.parse(localStorage.getItem(key) || '{}');
      room.owned = Object.assign({}, room.owned || {}, { xmas_wreath: true, strawberry_rug: true, xmas_gifts: true });
      room.effectSlots = ['xmas_wreath', 'xmas_wreath', 'xmas_wreath', 'xmas_wreath', 'strawberry_rug'];
      room.unlockedEffectSlots = 5;
      room.granted = true;
      localStorage.setItem(key, JSON.stringify(room));
    }""")
    page.reload(wait_until="load")
    page.wait_for_timeout(2400)
    dismiss(page)
    return page.evaluate("""() => {
      const g = ClawTown.game;
      g.state.coins = 5000;
      const prev = g.state.workshop || {};
      g.state.workshop = Object.assign({ revision: (prev.revision||0)+1, plans: {}, locked: {}, crafted: {}, gift: -1 }, prev,
        { revision: (prev.revision||0)+1, stock: { cotton: 0, thread: 0, cloth: 0, wood: 0, fabric: 0, paint: 0, parts: 0, button: 0, gem: 0 } });
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      g.state.encounter = { day: day, cap: 1, roll: 1, shown: 1, seen: [] };
      g.writeProfile(); g.refreshWallet();
      const fx = FurnitureFX.current();
      return { coins: g.state.coins, slots: MyRoom.fx.slots(), cut05: fx.cut('05'), prob06: fx.prob('06'),
               totals: MyRoom.fx.totals().list.map(x => ({ e: x.e, v: x.value, from: x.from })) };
    }""")


def open_shop(page, cat):
    page.evaluate("() => ClawTown.game.showScreen('myroom-interior')")
    page.wait_for_timeout(450)
    dismiss(page)
    page.click('#shopCats [data-mr="shop-cat"][data-v="%s"]' % cat)
    page.wait_for_timeout(400)


def read_state(page):
    return page.evaluate("""() => {
      const s = ClawTown.game.state, st = (s.workshop && s.workshop.stock) || {};
      return { coins: s.coins, cotton: st.cotton||0, thread: st.thread||0, cloth: st.cloth||0,
               wood: st.wood||0, fabric: st.fabric||0, paint: st.paint||0, parts: st.parts||0,
               button: st.button||0, gem: st.gem||0, tickets: s.tickets||0,
               toast: (document.getElementById('toast')||{}).textContent || '' };
    }""")


def stub_random_zero(page):
    page.evaluate("() => { window.__origRandom = Math.random; Math.random = function(){ return 0; }; }")


def restore_random(page):
    page.evaluate("() => { if (window.__origRandom) { Math.random = window.__origRandom; window.__origRandom = null; } }")


def main_flow(b):
    print("[모바일 390x844 · %s]" % ("LIVE" if LIVE else "LOCAL"), flush=True)
    page = boot(b, "M")
    seed_info = seed(page)
    S["seed"] = seed_info
    check("가구 효과 장착 확인: 05 상점 할인 40% · 06 구매 환급 1% (5칸: xmas_wreath×4 + strawberry_rug)",
          seed_info["cut05"] == 40 and seed_info["prob06"] == 1,
          {"cut05": seed_info["cut05"], "prob06": seed_info["prob06"], "slots": seed_info["slots"]})

    # ---------- 1. 오늘의 추천 특가 ----------
    open_shop(page, "general")
    deals = page.evaluate("""() => {
      const now = Date.now();
      const shop = WorkshopData.materialShop;
      return Array.from(document.querySelectorAll('#shopProducts .shop-deal')).map(b => {
        const id = b.dataset.v;
        const priceEl = b.querySelector('.shop-deal-price');
        const bEl = priceEl.querySelector('b');
        const smalls = Array.from(priceEl.querySelectorAll('small')).map(x => x.textContent.trim());
        return { id, name: (b.querySelector('b')||{}).textContent || '',
                 shown: Number(((bEl||{}).textContent || '').replace(/[^0-9]/g, '')),
                 orig: shop[id][0], rec: WorkshopCore.recommendPrice(id), smalls,
                 badge: b.querySelector('.shop-deal-off') ? b.querySelector('.shop-deal-off').textContent.trim() : '',
                 text: b.innerText.replace(/\\s+/g, ' ').trim() };
      });
    }""")
    S["deals"] = deals
    shot(page, "m01_deals")
    check("특가 4종 표시 · 각 가격 = recommendPrice(−25%) 그대로 (할인 중첩 없음)",
          len(deals) == 4 and all(d["shown"] == d["rec"] and d["shown"] < d["orig"] for d in deals), deals)
    check("특가 카드: −25% 특가 배지만 있고 ✨ 할인 중첩 배지 없음",
          all(d["badge"] == "-25%" and not d["smalls"] for d in deals), deals)
    check("특가 4종 중 정원 재료(몽글솜 7 / 실타래 11 / 자투리 원단 16)가 있으면 5/8/12 로 표시",
          all(d["shown"] == DEAL[d["id"]] for d in deals if d["id"] in DEAL) and
          all(d["shown"] == max(1, round(d["orig"] * 0.75)) for d in deals),
          {d["id"]: d["shown"] for d in deals})
    check("특가 카드에 shopPrice 흔적(추가 취소선·% 배지) 없음",
          all(d["text"].count("%") == 1 and "✨" not in d["text"] for d in deals), [d["text"] for d in deals])

    first = deals[0]
    page.click('#shopProducts .shop-deal[data-v="%s"]' % first["id"])
    page.wait_for_timeout(350)
    deal_dlg = page.evaluate("""() => {
      const d = document.querySelector('dialog.deal-detail');
      if (!d) return null;
      const t = d.innerText.replace(/\\s+/g, ' ').trim();
      const m = t.match(/→\\s*([0-9,]+)코인/);
      return { text: t, unit: m ? Number(m[1].replace(/,/g, '')) : null, hasNote: /\\([^)]*-[0-9]+%\\)/.test(t) };
    }""")
    S["deal_detail"] = deal_dlg
    shot(page, "m02_deal_detail")
    check("특가 상세: 가격 = recommendPrice 그대로 · 할인 중첩 메모 없음",
          deal_dlg is not None and deal_dlg["unit"] == first["rec"] and not deal_dlg["hasNote"] and "✨-" not in deal_dlg["text"],
          {"unit": deal_dlg and deal_dlg["unit"], "rec": first["rec"], "note": deal_dlg and deal_dlg["hasNote"]})

    stub_random_zero(page)
    still_deal = page.evaluate("() => FurnitureFX.current().chance('06')")
    before = read_state(page)
    page.click("dialog.deal-detail [data-purchase]")
    page.wait_for_timeout(700)
    restore_random(page)
    after = read_state(page)
    S["deal_buy"] = {"before": before, "after": after, "chance06_would_fire": still_deal}
    check("06 확률 강제 발동 상태(Math.random=0)에서도 특가 구매 = 특가만큼만 차감 · 환급 없음",
          still_deal and after["coins"] == before["coins"] - first["rec"] and
          after[first["id"]] == before[first["id"]] + 1 and "환급" not in after["toast"] and after["toast"] == first["name"] + " 1개 추천 특가로 구매했어요",
          {"paid": before["coins"] - after["coins"], "rec": first["rec"], "toast": after["toast"]})

    # 로컬/서버 처리 경로 검증: 할인가 단가(중첩 시 값)로 buyRecommend 요청 → 거절
    val = page.evaluate("""async (id) => {
      const rec = WorkshopCore.recommendPrice(id);
      const stacked = Math.max(1, Math.round(rec * 0.6));
      const g = ClawTown.game, before = g.state.coins;
      try {
        await Workshop.buyRecommend(id, 1, stacked, WorkshopCore.dayKey(Date.now()));
        return { rejected: false, stacked, rec, coins: g.state.coins - before };
      } catch (e) {
        return { rejected: true, msg: e.message, stacked, rec, coins: g.state.coins - before };
      }
    }""", deals[1]["id"])
    S["deal_guard"] = val
    check("buyRecommend: 할인 중첩 단가(%d코인)로 요청하면 '가격이 바뀌었어요' 로 거절 · 코인 변화 없음" % val["stacked"],
          val["rejected"] and "가격" in val["msg"] and val["coins"] == 0, val)

    # 정상 특가 단가로는 통과 (남은 수량 있을 때)
    okdeal = page.evaluate("""async (id) => {
      const rec = WorkshopCore.recommendPrice(id);
      const g = ClawTown.game, before = g.state.coins, stock0 = g.state.workshop.stock[id] || 0;
      try {
        await Workshop.buyRecommend(id, 1, rec, WorkshopCore.dayKey(Date.now()));
        return { ok: true, rec, paid: before - g.state.coins, got: (g.state.workshop.stock[id] || 0) - stock0 };
      } catch (e) {
        return { ok: false, msg: e.message, rec };
      }
    }""", deals[1]["id"])
    S["deal_guard_ok"] = okdeal
    check("buyRecommend: 특가 그대로의 단가(%d코인)는 통과 · 특가만큼만 차감" % val["rec"],
          okdeal["ok"] and okdeal["paid"] == okdeal["rec"] and okdeal["got"] == 1, okdeal)

    # ---------- 2. 재료 상점 ----------
    open_shop(page, "materials")
    mats = page.evaluate("""() => {
      const shop = WorkshopCore ? WorkshopData.materialShop : {};
      return {
        tiles: Array.from(document.querySelectorAll('#shopProducts .shop-tile')).map(t => ({
          id: t.dataset.v, text: t.innerText.replace(/\\s+/g, ' ').trim(),
          off: Array.from(t.querySelectorAll('.shop-off')).map(x => x.textContent.trim()),
          html: t.innerHTML
        })),
        prices: Object.fromEntries(Object.entries(shop).map(([k, v]) => [k, v[0]])),
        prodHtml: document.getElementById('shopProducts').innerHTML
      };
    }""")
    S["materials"] = {k: mats[k] for k in ("tiles", "prices")}
    shot(page, "m03_materials")
    tmap = {t["id"]: t for t in mats["tiles"]}
    parsed = {k: int(re.search(r" ([0-9,]+) 코인", tmap[k]["text"]).group(1).replace(",", "")) for k in tmap}
    S["materials_parsed"] = parsed
    check("재료 상점 타일 9종 정가 그대로: 몽글솜 7 · 실타래 11 · 자투리 원단 16 코인",
          all(parsed[k] == BUY[k] for k in BUY) and parsed == mats["prices"],
          parsed)
    check("재료 타일에 가구 할인 배지 없음 (.shop-off 0개 · ✨ 없음)",
          all(not t["off"] and "✨" not in t["text"] and "-40%" not in t["text"] for t in mats["tiles"]),
          {t["id"]: t["off"] for t in mats["tiles"] if t["off"]})

    page.click('#shopProducts .shop-tile[data-v="cotton"]')
    page.wait_for_timeout(350)
    mat_dlg = page.evaluate("""() => {
      const d = document.querySelector('dialog.shop-detail:not(.deal-detail)');
      if (!d) return null;
      const t = d.innerText.replace(/\\s+/g, ' ').trim();
      return { text: t, hasNote: /\\([^)]*-[0-9]+%\\)/.test(t), hasFx: t.includes('✨') };
    }""")
    S["mat_detail"] = mat_dlg
    shot(page, "m04_material_detail_cotton")
    check("몽글솜 상세: '개당 7코인' · 할인 메모·✨ 없음",
          mat_dlg is not None and "개당 7코인" in mat_dlg["text"] and not mat_dlg["hasNote"] and not mat_dlg["hasFx"],
          mat_dlg and mat_dlg["text"][:200])

    stub_random_zero(page)
    still_mat = page.evaluate("() => FurnitureFX.current().chance('06')")
    before = read_state(page)
    page.click("dialog.shop-detail:not(.deal-detail) [data-purchase]")
    page.wait_for_timeout(700)
    restore_random(page)
    after = read_state(page)
    S["mat_buy"] = {"before": before, "after": after, "chance06_would_fire": still_mat}
    check("06 확률 강제 발동 상태에서도 몽글솜 1개 = 7코인만 차감 · 환급 없음 · 재고 +1",
          still_mat and after["coins"] == before["coins"] - BUY["cotton"] and after["cotton"] == before["cotton"] + 1 and
          "환급" not in after["toast"] and after["toast"] == "몽글솜 1개 구매했어요",
          {"paid": before["coins"] - after["coins"], "toast": after["toast"]})

    # 로컬/서버 처리 경로 검증: 할인 단가로 buyMaterial → 거절
    mguard = page.evaluate("""async () => {
      const shop = WorkshopData.materialShop;
      const period = WorkshopCore.period(Date.now());
      const g = ClawTown.game, before = g.state.coins;
      const out = {};
      for (const k of ['cotton', 'thread', 'cloth']) {
        const stacked = Math.max(1, Math.round(shop[k][0] * 0.6));
        try {
          await Workshop.buyMaterial(k, 1, stacked, period);
          out[k] = { rejected: false, stacked };
        } catch (e) {
          out[k] = { rejected: true, msg: e.message, stacked, want: shop[k][0] };
        }
      }
      out.coinsDelta = g.state.coins - before;
      return out;
    }""")
    S["mat_guard"] = mguard
    check("buyMaterial: 할인 중첩 단가로 요청하면 3종 모두 '가격이 바뀌었어요' 거절 · 코인 변화 없음",
          all(mguard[k]["rejected"] and "가격" in mguard[k]["msg"] for k in ("cotton", "thread", "cloth")) and mguard["coinsDelta"] == 0,
          mguard)

    mok = page.evaluate("""async () => {
      const shop = WorkshopData.materialShop;
      const period = WorkshopCore.period(Date.now());
      const g = ClawTown.game, before = g.state.coins, s0 = g.state.workshop.stock.thread || 0;
      try {
        await Workshop.buyMaterial('thread', 1, shop.thread[0], period);
        return { ok: true, paid: before - g.state.coins, got: (g.state.workshop.stock.thread || 0) - s0 };
      } catch (e) { return { ok: false, msg: e.message }; }
    }""")
    S["mat_guard_ok"] = mok
    check("buyMaterial: 정가(11코인)는 통과 · 11코인만 차감 · 재고 +1", mok["ok"] and mok["paid"] == 11 and mok["got"] == 1, mok)

    # ---------- 3. 아이템 탭 — 가구 할인 정상 작동 ----------
    open_shop(page, "items")
    items = page.evaluate("""() => {
      return Array.from(document.querySelectorAll('#shopProducts .shop-tile')).map(t => ({
        id: t.dataset.v, text: t.innerText.replace(/\\s+/g, ' ').trim(),
        off: Array.from(t.querySelectorAll('.shop-off')).map(x => x.textContent.trim())
      }));
    }""")
    S["items"] = items
    shot(page, "m05_items")
    ticket = next((t for t in items if t["id"] == "ticket"), None)
    check("아이템 탭: 티켓 35 → 21 코인 할인 + ✨-40% 배지 유지",
          ticket is not None and "21 코인" in ticket["text"] and "✨-40%" in ticket["text"], ticket)

    page.click('#shopProducts .shop-tile[data-v="ticket"]')
    page.wait_for_timeout(350)
    item_dlg = page.evaluate("""() => {
      const d = document.querySelector('dialog.shop-detail:not(.deal-detail)');
      if (!d) return null;
      const t = d.innerText.replace(/\\s+/g, ' ').trim();
      return { text: t, unit: (t.match(/개당\\s*([0-9,]+)코인/) || [])[1] || null, hasNote: /\\(✨-40%\\)/.test(t) };
    }""")
    S["item_detail"] = item_dlg
    shot(page, "m06_item_detail_ticket")
    check("티켓 상세: 개당 21코인 (✨-40%) 표기 유지",
          item_dlg is not None and item_dlg["unit"] == "21" and item_dlg["hasNote"], item_dlg)

    stub_random_zero(page)
    chance_item = page.evaluate("() => FurnitureFX.current().chance('06')")
    before = read_state(page)
    page.click("dialog.shop-detail:not(.deal-detail) [data-purchase]")
    page.wait_for_timeout(800)
    restore_random(page)
    after = read_state(page)
    S["item_buy"] = {"before": before, "after": after}
    check("아이템 구매: 할인가 21코인 차감 + 06 환급 10코인 발동(순 11코인 차감) 유지",
          chance_item and before["coins"] - after["coins"] == 21 - 10 and after["tickets"] == before["tickets"] + 1 and "환급" in after["toast"],
          {"net": before["coins"] - after["coins"], "toast": after["toast"]})

    # ---------- 4. 가구 탭 — 가구 할인 정상 작동 ----------
    open_shop(page, "furniture")
    # 가구 탭은 방 미리보기(종류별)가 기본이라 '상품' 탭으로 가구 상품 목록을 연다
    page.click('#mrIntTabs [data-mr="int-tab"][data-v="catalog"]')
    page.wait_for_timeout(450)
    furn = page.evaluate("""() => {
      return Array.from(document.querySelectorAll('#shopProducts .shop-tile'))
        .filter(t => t.offsetParent !== null)
        .map(t => ({
          id: t.dataset.v, text: t.innerText.replace(/\\s+/g, ' ').trim(),
          off: Array.from(t.querySelectorAll('.shop-off')).map(x => x.textContent.trim())
        }));
    }""")
    S["furniture"] = furn
    shot(page, "m07_furniture")
    disc = [t for t in furn if t["off"]]
    check("가구 탭(상품): 가구 할인(✨-40%) 배지·할인가가 정상 적용됨",
          len(furn) > 0 and len(disc) > 0 and all("-40%" in o for t in disc for o in t["off"]),
          {"total": len(furn), "discounted": len(disc), "sample": disc[:3]})

    # ---------- 5. 오류·레이아웃 ----------
    health = page.evaluate("""() => {
      const broken = Array.from(document.images).filter(im => im.offsetParent && im.complete && im.naturalWidth === 0).map(im => im.getAttribute('src'));
      return { broken, overflowX: document.documentElement.scrollWidth > innerWidth + 1 };
    }""")
    S["health"] = health
    check("깨진 이미지 0 · 가로 Overflow 없음 (390×844)", not health["broken"] and not health["overflowX"], health)
    page.context.close()


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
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
