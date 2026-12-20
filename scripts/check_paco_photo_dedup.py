#!/usr/bin/env python3
"""🖼️ 공방 사진 대사 — 최근 3건 중복 방지 검증.

  python3 scripts/check_paco_photo_dedup.py                 # 로컬 (저장소 루트 정적 서버 · 외부 요청 차단)
  python3 scripts/check_paco_photo_dedup.py live [URL]      # 라이브 (기본 https://haetsalgalpi.github.io/claw-town/)

검증 항목
  a) index.html 이 js/paco.js?v=PacoPhotoDedup1 로 불러오고, 실제 내려받은 paco.js 에
     최근 3건 중복 방지(claw_paco_recent_photos · pickPhotoIndex · photoWindow)가 들어 있다.
  b) 공방 홈(#bench.ws-home) 사진 영역을 실제 클릭하면 파코가 사진 대사 7종 중 하나를 보여 준다.
  c) 모바일 390×844 에서 36회 연속 클릭 — 직전 3건과 겹치는 인덱스가 0건.
  d) localStorage 'claw_paco_recent_photos' 가 매 클릭 뒤 마지막 3건 인덱스와 정확히 같다.
  e) 대화가 열린 동안(닫혀 있는 동안) 다시 눌러도 최근 기록이 늘거나 바뀌지 않는다.
  f) 새로고침 뒤에도 최근 3건이 이어져, 새로고침 첫 클릭부터 직전 3건을 피한다(경계 포함 12회).
  g) 저장값이 깨져 있어도(JSON 오류) 새로고침 뒤 정상 동작한다.
  h) PC 1280×800 에서도 연속 클릭 중복 없음.
  i) 콘솔 오류·페이지 오류 0건.
외부 Supabase 요청은 로컬에선 스텁, 라이브에선 쓰기 요청을 가로채 막는다(게스트 브라우저 저장만 사용).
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
OUT = os.path.join(ROOT, "screenshots", "paco_photo_dedup", "live" if LIVE else "local")
os.makedirs(OUT, exist_ok=True)

BUSTER = "PacoPhotoDedup1"
KEY = "claw_paco_recent_photos"
WINDOW = 3
CLICKS = 36
MEMORIES = [
    "아, 그 사진? 리나랑 소풍 갔을 때 찍은 거야.",
    "저날 리나가 얼마나 신나 했는지 몰라.",
    "리나는 어릴 때부터 인형을 참 좋아했어. 지금도 그렇지만.",
    "내가 만든 가구의 첫 번째 손님은 언제나 리나였지.",
    "공방 일을 마치고 리나와 함께 보내는 시간이 하루 중 가장 즐거워.",
    "가끔 리나가 공방 일을 도와주겠다고 하는데, 오히려 일이 늘어날 때도 있지. 하하.",
    "저 토끼 인형도 내가 만들어 준 거야. 리나가 참 좋아했지.",
]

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

# 게스트 브라우저 저장만 사용한다 — 계정을 지우고, 공방 이용 가이드·리나 투어는 끝난 상태로 둔다.
SEED = """
(() => {
  try {
    const NS = 'claw_town_orig_v1:';
    if (!localStorage.getItem(NS + 'profile')) {
      const profile = {
        coins: 500, tickets: 2, pity: 0, tries: 0, streak: 0, got: {}, found: {},
        machine: 'a1', theme: 'light', buff: null, foodBuff: null, potatoTotal: 0,
        coinsEarned: 0, coinsSpent: 0, peakCoins: 500, shiftsCompleted: 0, dollsSold: 0,
        residentTour: { owner: 'guest', index: 99, done: true, skipped: true, skipGifts: true, attempts: 0 },
        paco: null,
        sandwichOrders: 0, sandwichShifts: 0, sandwichDay: '', sandwichPlays: 0,
        wishGuest: null, wishFountain: null, wishOwner: null,
        pushMachines: null, hiddenTitles: null, collectionClaims: {}, collectionCompleted: {},
        vouchers: {}, mailbox: { coinCredits: 0, ticketCredits: 0 }, mailTitles: {},
        garden: null, mute: true, bgm: false, lastCoin: Date.now(), version: 1,
        workshopTour: { owner: 'guest', index: 99, skipped: true, granted: true },
        mine: { ore: 40, rainbow: 4, items: [], sets: [null, null, null], next: 1, best: 0, relic: 0, first25: false, lastRun: '' },
        workshop: { revision: 7, stock: { cotton: 150, thread: 120, cloth: 60, button: 10, wood: 5, fabric: 3,
          paint: 3, parts: 2, gem: 10, piece: 6 }, plans: {}, locked: {}, crafted: {}, gift: -1 }
      };
      localStorage.setItem(NS + 'profile', JSON.stringify(profile));
    }
    if (!localStorage.getItem(NS + 'myroom')) {
      localStorage.setItem(NS + 'myroom', JSON.stringify({ v: 1, layout: {}, owned: {}, partner: null,
        granted: true, welcome: true, effectSlots: [null, null, null], unlockedEffectSlots: 3,
        plush: { main_display: [], special_display: [] } }));
    }
    localStorage.removeItem(NS + 'account');
    const d = new Date();
    const day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    localStorage.setItem(NS + 'dailyBannerSeen', JSON.stringify(day));
  } catch (e) {}
})();
"""


def attach(page, tag):
    page.on("console", lambda m: report["console"].append(f"{tag} {m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: report["pageerrors"].append(f"{tag} {e}"))
    page.on("response", lambda r: report["http"].append([r.status, r.url]) if r.status >= 400 else None)
    page.on("dialog", lambda d: d.accept())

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
    if not LIVE:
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
                page.wait_for_timeout(200)
        except Exception:
            pass
    try:
        page.evaluate("""() => {
          try { ClawTown.game.closeDailyBanner && ClawTown.game.closeDailyBanner(); } catch (e) {}
          document.querySelectorAll('dialog[open]').forEach(d => { try { d.close(); } catch (e) {} });
          document.querySelectorAll('.modal[aria-hidden="false"]').forEach(m => { try { m.setAttribute('aria-hidden', 'true'); m.classList.remove('on'); } catch (e) {} });
        }""")
    except Exception:
        pass
    for _ in range(6):
        clicked = page.evaluate("""() => {
          const root = document.getElementById('residentTour');
          const el = root && root.querySelector('.rt-skip');
          if (!el) return false;
          const r = el.getBoundingClientRect();
          if (!(r.width > 0 && r.height > 0)) return false;
          if (!root.classList.contains('rt-guest') && !root.classList.contains('rt-feature')) return false;
          el.click(); return true;
        }""")
        if not clicked:
            break
        page.wait_for_timeout(250)
    page.wait_for_timeout(120)


def boot(b, w, h, mobile, tag):
    ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if mobile else 1,
                        is_mobile=mobile, has_touch=mobile, locale="ko-KR", reduced_motion="reduce")
    ctx.add_init_script(SEED)
    page = ctx.new_page()
    attach(page, tag)
    page.goto(BASE + "/index.html", wait_until="load", timeout=45000)
    page.wait_for_timeout(2600)
    dismiss(page)
    return ctx, page


def open_workshop(page):
    page.evaluate("""() => {
      const g = ClawTown.game;
      g.state.workshopTour = { owner: 'guest', index: 99, skipped: true, granted: true };
      g.state.residentTour = null;
      const cur = document.querySelector('.screen.active');
      if (!cur || cur.id !== 'screen-workshop') g.showScreen('workshop');
      else document.dispatchEvent(new CustomEvent('claw:screen', { detail: { name: 'workshop' } }));
    }""")
    page.wait_for_timeout(700)
    dismiss(page)
    return page.evaluate("""() => {
      const b = document.getElementById('bench');
      return { active: document.getElementById('screen-workshop').classList.contains('active'),
               home: b.classList.contains('ws-home'),
               practice: !!document.querySelector('#bench .practice-skip'),
               title: (b.querySelector('header strong') || {}).textContent || '',
               busy: NpcDialogue.busy };
    }""")


def find_point(page):
    """공방 홈 사진 영역(원화 좌표 552..845 × 245..480) 안에서 e.target === #bench 가 되는 화면 좌표."""
    return page.evaluate("""() => {
      const bench = document.getElementById('bench');
      const r = bench.getBoundingClientRect();
      const scale = Math.max(r.width / 864, r.height / 1536);
      const info = { rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], scale: +scale.toFixed(4) };
      const xs = [700, 640, 760, 600, 800, 580, 820, 560, 840];
      const ys = [360, 300, 420, 270, 450, 255, 470];
      for (const oy of ys) for (const ox of xs) {
        const cx = r.right - (864 - ox) * scale;
        const cy = r.top + oy * scale;
        if (cx < 1 || cy < 1 || cx > innerWidth - 1 || cy > innerHeight - 1) continue;
        const el = document.elementFromPoint(cx, cy);
        if (el === bench) { info.point = { x: +cx.toFixed(2), y: +cy.toFixed(2), ox, oy }; return info; }
      }
      info.point = null;
      const at = document.elementFromPoint(r.right - (864 - 700) * scale, r.top + 360 * scale);
      info.at = at ? (at.id || at.className || at.tagName) : null;
      return info;
    }""")


def wait_dialogue(page):
    page.wait_for_function("""() => {
      const root = document.getElementById('residentTour');
      const line = root && root.querySelector('.rt-line');
      return root && root.classList.contains('rt-guest') && line && line.textContent.length > 0;
    }""", timeout=2500)


def read_dialogue(page):
    return page.evaluate("""() => {
      const root = document.getElementById('residentTour');
      let recent = null;
      try { recent = JSON.parse(localStorage.getItem('claw_paco_recent_photos') || 'null'); } catch (e) { recent = 'ERR'; }
      return { open: !!(root && root.classList.contains('rt-guest')),
               speaker: root ? (root.querySelector('.rt-talk strong') || {}).textContent || '' : '',
               text: root ? (root.querySelector('.rt-line') || {}).textContent || '' : '',
               busy: NpcDialogue.busy, recent };
    }""")


def close_dialogue(page):
    page.evaluate("() => { const b = document.querySelector('#residentTour .rt-skip'); if (b) b.click(); }")
    page.wait_for_function("() => !NpcDialogue.busy", timeout=2500)
    page.wait_for_timeout(70)


def read_recent(page):
    return page.evaluate("() => { try { return JSON.parse(localStorage.getItem('claw_paco_recent_photos') || 'null'); } catch (e) { return 'ERR'; } }")


def click_photo(page, pt):
    page.mouse.click(pt["x"], pt["y"])
    wait_dialogue(page)
    d = read_dialogue(page)
    close_dialogue(page)
    return d


def dedupe_violations(seq, start=0):
    bad = []
    for k in range(max(WINDOW, start), len(seq)):
        recent = seq[max(0, k - WINDOW):k]
        if seq[k] in recent:
            bad.append({"step": k + 1, "index": seq[k], "recent": recent})
    return bad


def run_clicks(page, pt, n, seq, tag):
    """n회 클릭 → 인덱스 배열 반환. 매 클릭 저장 배열이 마지막 3건과 같은지도 확인한다."""
    storage_bad = []
    speaker_bad = []
    text_bad = []
    for _ in range(n):
        d = click_photo(page, pt)
        if d["speaker"] != "파코":
            speaker_bad.append(d["speaker"])
        if d["text"] not in MEMORIES:
            text_bad.append(d["text"])
            continue
        seq.append(MEMORIES.index(d["text"]))
        want = seq[-WINDOW:]
        if d["recent"] != want:
            storage_bad.append({"step": len(seq), "got": d["recent"], "want": want})
    return {"speaker_bad": speaker_bad, "text_bad": text_bad, "storage_bad": storage_bad}


def mobile_flow(b):
    print("[모바일 390x844]", flush=True)
    ctx, page = boot(b, 390, 844, True, "M")

    # a) 캐시버스터·스크립트 내용
    src = page.evaluate("""() => { const s = document.querySelector('script[src*="js/paco.js"]'); return s ? s.getAttribute('src') : null; }""")
    S["script_src"] = src
    check("index.html 이 js/paco.js?v=%s 로 불러옴" % BUSTER, src == "js/paco.js?v=%s" % BUSTER, src)
    body = page.evaluate("""async (src) => { const r = await fetch(src, { cache: 'no-store' }); return { status: r.status, text: await r.text() }; }""", src)
    S["paco_js"] = {"status": body["status"], "len": len(body["text"])}
    t = body["text"]
    check("내려받은 paco.js 에 최근 3건 중복 방지 코드 존재 (claw_paco_recent_photos · photoWindow · pickPhotoIndex)",
          body["status"] == 200 and KEY in t and "photoWindow" in t and "pickPhotoIndex" in t and "rememberPhotoIndex" in t,
          {"status": body["status"], "len": len(t), "key": KEY in t, "window": "photoWindow" in t, "pick": "pickPhotoIndex" in t})

    # b) 공방 홈
    st = open_workshop(page)
    S["m_open"] = st
    check("공방 화면 열림 · 홈(#bench.ws-home) · 파코의 공방", st["active"] and st["home"] and "파코의 공방" in st["title"], st)
    geo = find_point(page)
    S["m_geo"] = geo
    check("공방 사진 영역에 #bench 가 그대로 잡히는 클릭 지점 발견", bool(geo.get("point")), geo)
    shot(page, "m01_workshop_home")
    if not geo.get("point"):
        ctx.close()
        return
    pt = geo["point"]

    # 대화가 열린 모습 스크린샷 (첫 클릭을 다시 보여 준다)
    page.mouse.click(pt["x"], pt["y"])
    wait_dialogue(page)
    shot(page, "m02_photo_dialogue")
    S["m_first_dialogue"] = read_dialogue(page)
    close_dialogue(page)
    S["m_after_preview"] = read_recent(page)

    # 깨끗한 상태에서 36회 측정: 최근 기록을 지우고 새로 클릭
    page.evaluate("() => localStorage.removeItem('claw_paco_recent_photos')")
    page.reload(wait_until="load")
    page.wait_for_timeout(2200)
    dismiss(page)
    st = open_workshop(page)
    geo = find_point(page)
    pt = geo.get("point") or pt
    seq = []
    res = run_clicks(page, pt, CLICKS, seq, "m36")
    S["m_seq"] = seq
    S["m_dist"] = {str(i): seq.count(i) for i in range(len(MEMORIES))}
    check("30회 이상(36회) 연속 클릭 — 매 클릭 파코 대사 7종 중 하나", not res["text_bad"] and not res["speaker_bad"] and len(seq) == CLICKS,
          {"clicks": len(seq), "text_bad": res["text_bad"][:3], "speaker_bad": res["speaker_bad"][:3]})
    bad = dedupe_violations(seq)
    check("직전 3건과 겹치는 인덱스 0건", not bad, {"violations": bad[:5], "seq": seq})
    check("localStorage '%s' 가 매 클릭 뒤 마지막 3건 인덱스와 일치" % KEY, not res["storage_bad"], res["storage_bad"][:5])
    cur = read_recent(page)
    check("36회 뒤 저장 배열 = 마지막 3건 · 길이 3 · 정수 0~6", isinstance(cur, list) and cur == seq[-3:], cur)

    # e) 대화가 열린 동안 다시 눌러도 기록이 바뀌지 않는다
    page.mouse.click(pt["x"], pt["y"])
    wait_dialogue(page)
    open1 = read_dialogue(page)
    before = read_recent(page)
    page.mouse.click(pt["x"], pt["y"])
    page.wait_for_timeout(350)
    open2 = read_dialogue(page)
    after = read_recent(page)
    S["m_busy"] = {"before": before, "after": after, "text1": open1["text"], "text2": open2["text"]}
    check("대화가 열린 동안 다시 눌러도 최근 기록·대사가 그대로 (중복 기록 없음)",
          before == after and open1["text"] == open2["text"] and open2["open"], S["m_busy"])
    close_dialogue(page)
    if open1["text"] in MEMORIES:
        seq.append(MEMORIES.index(open1["text"]))

    # f) 새로고침 경계 — 직전 3건이 이어짐
    pre = read_recent(page)
    seq_before = seq[-3:]
    page.reload(wait_until="load")
    page.wait_for_timeout(2300)
    dismiss(page)
    restored = read_recent(page)
    st = open_workshop(page)
    geo = find_point(page)
    pt = geo.get("point") or pt
    check("새로고침 뒤 localStorage 에서 최근 3건 복원", restored == pre == seq_before, {"before": seq_before, "after_reload": restored})
    seq2 = list(seq)
    res2 = run_clicks(page, pt, 12, seq2, "m12")
    S["m_reload_seq"] = seq2[-12:]
    bad2 = dedupe_violations(seq2, start=len(seq))
    check("새로고침 뒤 12회 연속 클릭 — 이전 최근 3건과의 경계 포함 직전 3건 겹침 0건",
          not bad2 and not res2["text_bad"] and len(seq2) == len(seq) + 12, {"violations": bad2[:5], "new": seq2[-12:], "pre": seq_before})
    check("새로고침 뒤에도 매 클릭 저장 배열 = 마지막 3건", not res2["storage_bad"], res2["storage_bad"][:5])

    # g) 저장값이 깨져 있어도 정상
    page.evaluate("() => localStorage.setItem('claw_paco_recent_photos', '{broken json')")
    page.reload(wait_until="load")
    page.wait_for_timeout(2300)
    dismiss(page)
    st = open_workshop(page)
    geo = find_point(page)
    pt = geo.get("point") or pt
    seq3 = []
    res3 = run_clicks(page, pt, 10, seq3, "m10")
    bad3 = dedupe_violations(seq3)
    check("저장값이 깨진 JSON 이어도 새로고침 뒤 10회 연속 클릭 중복 0건",
          not bad3 and not res3["storage_bad"] and len(seq3) == 10, {"violations": bad3[:3], "seq": seq3})

    check("모바일 콘솔 오류 0 · 페이지 오류 0", not [c for c in report["console"] if c.startswith("M ")] and not [e for e in report["pageerrors"] if e.startswith("M ")], {"console": report["console"][:5], "pageerrors": report["pageerrors"][:5]})
    ctx.close()


def pc_flow(b):
    print("[PC 1280x800]", flush=True)
    ctx, page = boot(b, 1280, 800, False, "PC")
    st = open_workshop(page)
    geo = find_point(page)
    S["pc_geo"] = geo
    check("PC: 공방 홈 · 사진 클릭 지점 발견", st["active"] and st["home"] and bool(geo.get("point")), {"st": st, "geo": geo})
    if not geo.get("point"):
        ctx.close()
        return
    pt = geo["point"]
    page.mouse.click(pt["x"], pt["y"])
    wait_dialogue(page)
    S["pc_dialogue"] = read_dialogue(page)
    shot(page, "pc01_photo_dialogue")
    close_dialogue(page)
    page.evaluate("() => localStorage.removeItem('claw_paco_recent_photos')")
    page.reload(wait_until="load")
    page.wait_for_timeout(2300)
    dismiss(page)
    st = open_workshop(page)
    geo = find_point(page)
    pt = geo.get("point") or pt
    seq = []
    res = run_clicks(page, pt, 15, seq, "pc15")
    S["pc_seq"] = seq
    bad = dedupe_violations(seq)
    check("PC: 15회 연속 클릭 — 직전 3건 겹침 0건 · 저장 배열 일치", not bad and not res["storage_bad"] and not res["text_bad"] and len(seq) == 15,
          {"violations": bad[:3], "storage_bad": res["storage_bad"][:3], "seq": seq})
    shot(page, "pc02_workshop_home")
    check("PC 콘솔 오류 0 · 페이지 오류 0", not [c for c in report["console"] if c.startswith("PC ")] and not [e for e in report["pageerrors"] if e.startswith("PC ")], {"console": report["console"][:5], "pageerrors": report["pageerrors"][:5]})
    ctx.close()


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
