#!/usr/bin/env python3
"""⛏️ 새싹 광산 지역 기믹 4종(t17~t21) 검증.

  python3 scripts/check_mine_gimmicks.py                 # 로컬 (정적 서버 · 외부 요청/클라우드 쓰기 차단)
  python3 scripts/check_mine_gimmicks.py live [URL]      # 라이브 (기본 https://haetsalgalpi.github.io/claw-town/)

검증 항목
  a) 데이터: TILES 17~21 · TILE_FX · REGIONS.gimmicks · GIMMICK 수치.
  b) 생성(시드 고정): 새싹 광산(0~49m) 기믹 0 · 지역별 배치 · 바위 한 줄 2칸/3연속 금지 ·
     열쇠가 같은 50m 구간의 잠긴 상자보다 위쪽 · 줄별 통과 구간 보장 · 같은 시드 = 같은 지형.
  c) 못 부수는 바위(t17): 선택 불가 · 비용 표시 없음 · 폭발/균열/얼음 활주/땅굴 착지에서 안 깨짐 ·
     신출귀몰로 건너뛰기 가능 · 잊혀진 유적에서 '유적 석벽' 표시.
  d) 잠긴 보물상자(t20): 열쇠 없으면 에너지·턴 소모 없이 안내만 · 열쇠 있으면 소모 + 고급 보상(보석 4~8 + 원석 1~2 = S.loot 5~10, 25% 유물 또는 무지개).
  e) 끈적 거미줄(t21): 밟으면 S.web · 다음 유료 채굴 +1 표시·소모 · 무료 이동/버섯/보호막/재능/무료 하강 미적용·미소모.
  f) 흐르는 용암(t18): 2턴마다 확산 · 1회 최대 2칸 · 50m 구간당 12칸 상한 · 위험 칸 4칸 되는 줄 금지 ·
     플레이어/지나온 줄/열쇠·상자·바위 제외 · 얼음 인접 시 돌로 굳음 · 결정적(같은 상황 = 같은 결과) · 3지역 미확산.
  g) 세이브 호환: claw.mine.run.v7 에 keys/web/lavaTurn 저장 · 새로고침 복원 · 예전 세이브 기본값.
  h) 화면(390×844 KO/EN): 새 타일 그림 · 상태 표시 · 안내판 21블록 · 영문 번역 · 콘솔/페이지/HTTP 오류 0 · 깨진 이미지 0 · 가로 넘침 0.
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
OUT = os.path.join(ROOT, "screenshots", "mine_gimmicks", "live" if LIVE else "local")
os.makedirs(OUT, exist_ok=True)
HANGUL = re.compile(r"[\uac00-\ud7a3]")

report = {"mode": "live" if LIVE else "local", "base": BASE, "console": [], "pageerrors": [], "http": [],
          "blocked": [], "checks": [], "shots": [], "stats": {}, "pass": False}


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
            if "cdn.jsdelivr.net/npm/@supabase/supabase-js" in url:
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


DOLLS = ['mainecoon', 'ragdoll', 'abyssinian', 'siamese', 'tuxedo', 'cheesetabby',
         'calico_orig', 'redpanda', 'quokka', 'melon_frog', 'star_ghost', 'cloud_sheep',
         # 성급 보정 +0인 1·2성 인형 — 수동 team 배열과 active 인형을 맞춰 기존 기대값 유지
         'custard_pudding_duck', 'dwarf_pudding', 'blanket_hamster', 'xmas_penguin', 'kimbap_chick']
SEED = """(function(){
  const dolls = %s; const got = {}; dolls.forEach(d => got[d] = 1);
  const profile = { coins: 4200, tickets: 3, pity: 0, tries: 0, streak: 0, got, found: Object.assign({}, got),
    machine:'a1', theme:'light', buff:null, foodBuff:null, potatoTotal:0, coinsEarned:1200, coinsSpent:300, peakCoins:5000,
    shiftsCompleted:4, dollsSold:0,
    residentTour:{owner:'guest',index:99,done:true,skipped:true,skipGifts:true,attempts:0},
    workshopTour:{owner:'guest',index:99,skipped:true,granted:true},
    featureGuides:{mine:true, 'myroom-fx':true, diner:true, events:true, dex:true},
    paco:null, sandwichOrders:0, sandwichShifts:0, sandwichDay:'', sandwichPlays:0, wishGuest:null, wishFountain:null, wishOwner:null,
    pushMachines:null, hiddenTitles:null, collectionClaims:{}, collectionCompleted:{}, vouchers:{},
    mailbox:{coinCredits:0,ticketCredits:0}, mailTitles:{}, garden:null, mute:true, bgm:false, lastCoin:Date.now(), version:1, encounter:null,
    mine:{ ore:320, rainbow:18, items:[], sets:[null,null,null], next:1, best:0, relic:0, first25:false, lastRun:'' },
    workshop:{ revision:7, stock:{cotton:1800,thread:1500,cloth:1200,button:40,wood:10,fabric:8,paint:6,parts:5,gem:24,piece:12}, plans:{}, locked:{}, crafted:{}, gift:-1 }
  };
  localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(profile));
  localStorage.setItem('claw_town_orig_v1:myroom', JSON.stringify({v:1,layout:{},owned:{},partner:null,granted:true,welcome:true,effectSlots:[null,null,null],unlockedEffectSlots:3,plush:{main_display:dolls.slice(0,6),special_display:[dolls[6]]}}));
  localStorage.removeItem('claw_town_orig_v1:account');
  localStorage.setItem('clawtown_lang', 'ko');
})();""" % json.dumps(DOLLS)


def dismiss(page):
    for _ in range(6):
        clicked = page.evaluate("""() => {
          const el = document.querySelector('#residentTour .rt-skip, .rt-skip');
          if (!el) return false;
          const r = el.getBoundingClientRect();
          if (!(r.width > 0 && r.height > 0)) return false;
          el.click(); return true;
        }""")
        if not clicked:
            break
        page.wait_for_timeout(220)
    page.evaluate("""() => {
      const t = document.getElementById('residentTour'); if (t) { t.hidden = true; t.style.display = 'none'; }
      try { ClawTown.game.closeDailyBanner && ClawTown.game.closeDailyBanner(); } catch(e){}
      document.querySelectorAll('.modal.on').forEach(m => { m.classList.remove('on'); m.setAttribute('aria-hidden','true'); });
    }""")
    page.wait_for_timeout(150)


def boot(b, w, h, mobile, tag):
    ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if mobile else 1,
                        is_mobile=mobile, has_touch=mobile, locale="ko-KR")
    page = ctx.new_page()
    attach(page, tag)
    page.goto(BASE + "/index.html?v=minegimmicks1", wait_until="load", timeout=45000)
    page.wait_for_timeout(900)
    page.evaluate(SEED)
    page.reload(wait_until="load", timeout=45000)
    page.wait_for_timeout(1400)
    dismiss(page)
    page.evaluate("() => ClawTown.game.showScreen('mine')")
    page.wait_for_timeout(700)
    dismiss(page)
    page.evaluate("""() => { const p = document.getElementById('mnPanel'); if (p && p.open) p.close(); }""")
    page.wait_for_timeout(150)
    return page


SETUP = """(o) => {
  const S = MineScreen.state;
  S.seed = o.seed || 12345; S.currentRun = o.currentRun || 'probe'; S.team = o.team || [3, 0, 1];
  /* team 재능 순서에 맞는 성급 보정 +0 인형(1~2성)을 active 에 둔다 — 4성 맹이(치유 +3)가 재능 0에 섞이지 않게 */
  const TDOLL = { 0:'custard_pudding_duck', 1:'dwarf_pudding', 3:'blanket_hamster', 4:'xmas_penguin', 5:'kimbap_chick' };
  S.active = [TDOLL[S.team[0]] || 'dwarf_pudding', TDOLL[S.team[1]] || 'custard_pudding_duck', TDOLL[S.team[2]] || 'dwarf_pudding'];
  S.bonus = [0,0,0,0,0,0,0,0,0,0]; S.bonus[7] = {};
  S.practice = false; S.x = o.x; S.y = o.y; S.deep = o.deep === undefined ? o.y : o.deep;
  S.energy = o.energy === undefined ? 50 : o.energy; S.cap = o.cap || Math.max(50, S.energy); S.loot = o.loot || 0; S.rare = o.rare || 0; S.relic = o.relic || 0; S.shield = o.shield || 0;
  S.keys = o.keys || 0; S.web = !!o.web; S.lavaTurn = o.lavaTurn || 0;
  S.charge = new Array(12).fill(99); S.discount = new Set(); S.discCut = new Map(); S.perks = o.perks || new Array(9).fill(0);
  S.armed = o.armed === undefined ? false : o.armed; S.grade = o.grade || 'normal'; S.jumpFree = !!o.jumpFree; S.colGemFree = !!o.colGemFree; S.backBonus = 0;
  S.over = false; S.settling = false; S.waiting = false; S.steps = 0; S.trail = {}; S.gate = 99999; S.limit = 18; S.pCut = {}; S.used = false; S.lives = 0;
  S.record = 0; S.summary = null; S.milestonePaid = false;
  S.grid = new Map();
  if (o.rows) Object.keys(o.rows).forEach(j => S.grid.set(+j, o.rows[j].slice()));
  MineScreen.draw(o.note || '');
  return true;
}"""


def setup(page, **opts):
    page.evaluate(SETUP, opts)
    page.wait_for_timeout(120)


def click_cell(page, i, j, wait=180):
    r = page.evaluate("""(arg) => {
      const c = document.querySelector(`#mnBoard .mn-cell[data-i="${arg.i}"][data-j="${arg.j}"]`);
      if (!c) return 'nocell'; if (c.disabled) return 'disabled'; c.click(); return 'ok';
    }""", {'i': i, 'j': j})
    page.wait_for_timeout(wait)
    return r


def cell_info(page, i, j):
    return page.evaluate("""(arg) => {
      const c = document.querySelector(`#mnBoard .mn-cell[data-i="${arg.i}"][data-j="${arg.j}"]`);
      if (!c) return null;
      return { t: c.dataset.t, disabled: c.disabled, cls: c.className, cost: (c.querySelector('i') || {}).textContent || '',
               label: c.getAttribute('aria-label') || '' };
    }""", {'i': i, 'j': j})


def state_snapshot(page):
    return page.evaluate("""() => {
      const S = MineScreen.state;
      const web = document.getElementById('mnWeb'), keys = document.getElementById('mnKeys');
      return { x: S.x, y: S.y, deep: S.deep, energy: S.energy, loot: S.loot, rare: S.rare, relic: S.relic, shield: S.shield,
               keys: S.keys, web: S.web, lavaTurn: S.lavaTurn, steps: S.steps, armed: S.armed,
               note: document.getElementById('mnNote').textContent,
               webHidden: web ? web.hidden : null, webText: web ? web.textContent : '',
               keysHidden: keys ? keys.hidden : null, keysText: keys ? keys.textContent : '',
               grid: Array.from(S.grid.entries()).sort((a, b) => a[0] - b[0]).map(([j, a]) => [j, a.slice()]) };
    }""")


def grid_row(st, j):
    for jj, a in st['grid']:
        if jj == j:
            return a
    return None


def count_t18(st, start=0, end=10 ** 9):
    return sum(1 for j, a in st['grid'] if start <= j <= end for t in a if t == 18)


def block_rows(start, end, val=0):
    return {str(j): [val] * 7 for j in range(start, end + 1)}


# ---------------------------------------------------------------------------
# A. 데이터 · 생성
# ---------------------------------------------------------------------------
def data_checks(page):
    print("[데이터]", flush=True)
    d = page.evaluate("""() => {
      const D = MineData;
      const t = D.TILES, fx = D.TILE_FX;
      return {
        len: t.length,
        tiles: [17,18,19,20,21].map(k => ({ k, name: t[k].name, cost: t[k].cost, blocked: !!t[k].blocked, art: t[k].art })),
        fx: fx.slice(17),
        gimmicks: D.REGIONS.map(r => r.gimmicks || null),
        rockName: D.REGIONS[3].rockName || '',
        gi: D.GIMMICK
      };
    }""")
    report["stats"]["data"] = d
    names = [x["name"] for x in d["tiles"]]
    costs = [x["cost"] for x in d["tiles"]]
    check("TILES 22종 · t17~t21 이름/비용/blocked/그림",
          d["len"] == 22 and names == ["못 부수는 바위", "흐르는 용암", "열쇠", "잠긴 보물상자", "끈적 거미줄"] and
          costs == [0, 4, 1, 2, 1] and [x["blocked"] for x in d["tiles"]] == [True, False, False, False, False] and
          all(x["art"] == f"assets/mine/tiles/t{x['k']}.webp" for x in d["tiles"]), d["tiles"])
    check("TILE_FX 17~21 문구 일치",
          d["fx"] == ["채굴 불가 · 우회 필요", "2턴마다 인접 칸 확산 · 얼음에 굳음", "열쇠 획득",
                      "열쇠 필요 · 고급 보상", "다음 채굴 비용 +1"], d["fx"])
    check("REGIONS.gimmicks 지역별 메타 · 잊혀진 유적 rockName",
          d["gimmicks"] == [[], ["web", "rock"], ["rock", "key"], ["rock", "key"], ["lava", "rock"], ["rock", "lava", "key", "web"]] and
          d["rockName"] == "유적 석벽", d["gimmicks"])
    gi = d["gi"]
    check("GIMMICK 확정 수치(확산 2턴 · 1회 2칸 · 상한 12 · 위험 3 · 보상 4~8/1~2/25% · 바위 2칸)",
          gi["lava"]["spreadEvery"] == 2 and gi["lava"]["maxPerTurn"] == 2 and gi["lava"]["blockCap"] == 12 and
          gi["lava"]["maxDangerPerRow"] == 3 and gi["rock"]["maxPerRow"] == 2 and
          gi["keyChest"]["gemMin"] == 4 and gi["keyChest"]["gemMax"] == 8 and gi["keyChest"]["oreMin"] == 1 and
          gi["keyChest"]["oreMax"] == 2 and abs(gi["keyChest"]["bonusChance"] - 0.25) < 1e-9 and
          gi["keyChest"]["zones"] == [2, 3, 5] and gi["web"]["cost"] == 1 and gi["lava"]["cost"] == 4, gi)
    # 파일 존재 · 규격 (로컬에서는 실제 파일 크기, 라이브에서는 로드된 그림 naturalWidth)
    sizes = {}
    for k in range(17, 22):
        p = os.path.join(ROOT, f"assets/mine/tiles/t{k}.webp")
        sizes[k] = os.path.getsize(p) if os.path.isfile(p) else None
    report["stats"]["tile_bytes"] = sizes


GEN_EVAL = """() => {
  const S = MineScreen.state;
  const out = { fails: { zone0: [], row0_3: [], firstRow: [], rock: [], web: [], lava: [], keychest: [], passage: [], danger: [] }, stats: {} };
  const seeds = [1, 42, 20261220, 777, 123456];
  const isWall = t => t === 17 || t === 20;
  for(const seed of seeds){
    S.seed = seed; S.team = [0,1,2]; S.active = ['mainecoon','ragdoll','abyssinian']; S.perks = new Array(9).fill(0);
    S.grid = new Map(); S.x = 3; S.y = 2; S.deep = 2; S.trail = {}; S.over = false; S.settling = false; S.waiting = false; S.armed = false;
    S.energy = 99; S.cap = 99; S.web = false; S.keys = 0; S.lavaTurn = 0; S.currentRun = 'gen'; S.gate = 999999;
    for(let y = 2; y <= 400; y += 6){ S.y = y; S.deep = y; MineScreen.draw(''); }
    const byRow = {};
    Array.from(S.grid.entries()).forEach(([j, a]) => { byRow[j] = a; });
    const maxJ = Math.max(...Object.keys(byRow).map(Number));
    const cnt = {};
    const blocks = {};
    for(let j = 0; j <= maxJ; j++){
      const a = byRow[j];
      if(!a) continue;
      const z = Math.min(5, Math.floor(j / 50));
      a.forEach(t => { cnt[t] = (cnt[t] || 0) + 1; });
      if(z === 0) a.forEach((t, i) => { if(t >= 17) out.fails.zone0.push(`seed${seed} j${j} i${i} t${t}`); });
      if(j < 4) a.forEach((t, i) => { if(t >= 17) out.fails.row0_3.push(`seed${seed} j${j} i${i} t${t}`); });
      if(j % 50 === 0) a.forEach((t, i) => { if(t >= 17) out.fails.firstRow.push(`seed${seed} j${j} i${i} t${t}`); });
      const rocks = []; a.forEach((t, i) => { if(t === 17) rocks.push(i); });
      if(rocks.length > 2) out.fails.rock.push(`seed${seed} j${j} >2 ${rocks}`);
      for(let i = 0; i < 5; i++) if(a[i] === 17 && a[i+1] === 17 && a[i+2] === 17) out.fails.rock.push(`seed${seed} j${j} 3consec@${i}`);
      if(j % 50 === 0 && rocks.length) out.fails.rock.push(`seed${seed} j${j} rock on first row`);
      // rock 과 열쇠/상자는 한 칸에 겹칠 수 없다(한 타일) — 같은 칸 아님 확인은 타일 값으로 자동
      const webs = []; a.forEach((t, i) => { if(t === 21) webs.push(i); });
      if(webs.length > 1) out.fails.web.push(`seed${seed} j${j} >1 ${webs}`);
      if(webs.length && !(z === 1 || z === 5)) out.fails.web.push(`seed${seed} j${j} web zone${z}`);
      a.forEach((t, i) => {
        if(t === 18 && !(z === 4 || z === 5)) out.fails.lava.push(`seed${seed} j${j} i${i} lava18 zone${z}`);
        if((t === 19 || t === 20) && !(z === 2 || z === 3 || z === 5)) out.fails.keychest.push(`seed${seed} j${j} i${i} t${t} zone${z}`);
      });
      let danger = 0; a.forEach(t => { if(t === 12 || t === 17 || t === 18) danger++; });
      if(danger >= 4 && (a.includes(17) || a.includes(18))) out.fails.danger.push(`seed${seed} j${j} danger${danger} a=${a}`);
      if(a.includes(19) || a.includes(20)){
        const b = Math.floor(j / 50); blocks[b] = blocks[b] || { keys: [], chests: [] };
        if(a.includes(19)) blocks[b].keys.push(j);
        if(a.includes(20)) blocks[b].chests.push(j);
      }
    }
    // 윗줄의 모든 통과 구간에 아래줄로 내려갈 칸이 있는가
    for(let j = 1; j <= maxJ; j++){
      const prev = byRow[j-1], cur = byRow[j];
      if(!prev || !cur) continue;
      let x = 0;
      while(x < 7){
        if(isWall(prev[x])){ x++; continue; }
        const s = x; while(x < 7 && !isWall(prev[x])) x++;
        let ok = false; for(let c = s; c < x; c++) if(!isWall(cur[c])) { ok = true; break; }
        if(!ok) out.fails.passage.push(`seed${seed} j${j} seg${s}-${x-1}`);
      }
    }
    const blocksSeen = Object.keys(blocks).map(Number).sort((a,b)=>a-b);
    for(const b of blocksSeen){
      const info = blocks[b], z = Math.min(5, b);
      if(z === 2 || z === 3 || z === 5){
        if(info.keys.length !== 2 || info.chests.length !== 2) out.fails.keychest.push(`seed${seed} block${b} counts ${JSON.stringify(info)}`);
        const k = info.keys.slice().sort((a,b)=>a-b), c = info.chests.slice().sort((a,b)=>a-b);
        if(!(k[0] < c[0] && k[1] < c[1])) out.fails.keychest.push(`seed${seed} block${b} key not above chest k=${k} c=${c}`);
      }
    }
    for(const b of [2,3,5,6,7]){
      if(!blocks[b]) out.fails.keychest.push(`seed${seed} block${b} missing key/chest`);
    }
    out.stats[seed] = { rows: Object.keys(byRow).length, maxJ, newTiles: Object.fromEntries(Object.entries(cnt).filter(([k]) => +k >= 17)) };
  }
  // 같은 시드 = 같은 지형 (두 번 그려 비교)
  const once = (seed) => {
    S.seed = seed; S.grid = new Map(); S.x = 3; S.y = 2; S.deep = 2; S.trail = {}; S.over = false; S.settling = false; S.waiting = false; S.armed = false;
    S.energy = 99; S.cap = 99; S.team = [0,1,2]; S.perks = new Array(9).fill(0); S.currentRun = 'gen';
    for(let y = 2; y <= 120; y += 6){ S.y = y; S.deep = y; MineScreen.draw(''); }
    return Array.from(S.grid.entries()).sort((a,b)=>a[0]-b[0]).map(([j,a])=>[j,a.slice()]);
  };
  out.sameSeed = JSON.stringify(once(20261220)) === JSON.stringify(once(20261220));
  out.diffSeed = JSON.stringify(once(20261220)) !== JSON.stringify(once(777));
  return out;
}"""


def generation_checks(page):
    print("[생성 안전장치]", flush=True)
    res = page.evaluate(GEN_EVAL)
    report["stats"]["generation"] = res["stats"]
    f = res["fails"]
    check("새싹 광산(0~49m) 새 기믹 0칸", not f["zone0"], f["zone0"][:5])
    check("0~3m 새 기믹 0칸", not f["row0_3"], f["row0_3"][:5])
    check("지역 첫 줄(50m 경계) 기믹 0칸", not f["firstRow"], f["firstRow"][:5])
    check("바위 t17: 한 줄 최대 2 · 3연속 금지 · 첫 줄 금지", not f["rock"], f["rock"][:6])
    check("거미줄 t21: 반딧불(1)·별빛(5)만 · 한 줄 최대 1칸", not f["web"], f["web"][:6])
    check("흐르는 용암 t18: 마그마(4)·별빛(5+)만", not f["lava"], f["lava"][:6])
    check("열쇠/잠긴 상자: 수정(2)·유적(3)·별빛(5+)만 · 50m 구간마다 2쌍 · 열쇠가 상자보다 위쪽",
          not f["keychest"], f["keychest"][:6])
    check("한 줄 위험 칸(용암+바위) 4칸 이상 없음", not f["danger"], f["danger"][:6])
    check("모든 줄 통과 구간에 아래줄 내려갈 칸 보장(갇힘 방지)", not f["passage"], f["passage"][:6])
    check("시드 고정: 같은 시드 = 같은 지형 · 다른 시드 = 다른 지형", res["sameSeed"] and res["diffSeed"],
          {"same": res["sameSeed"], "diff": res["diffSeed"]})


# ---------------------------------------------------------------------------
# B. 못 부수는 바위 · 수집/착지 안전
# ---------------------------------------------------------------------------
def rock_checks(page):
    print("[t17 못 부수는 바위]", flush=True)
    rows = {"0": [6, 6, 6, 6, 6, 6, 6], "1": [0, 0, 17, 17, 0, 0, 0], "2": [0, 0, 0, 0, 0, 0, 0]}
    setup(page, x=2, y=0, rows=rows, team=[4, 0, 1], energy=50)
    c = cell_info(page, 2, 1)
    check("t17: 선택 불가(disabled) · blocked 클래스 · 비용 표시 없음 · 안내 '못 부수는 바위 · 채굴 불가'",
          c and c["disabled"] and "blocked" in c["cls"] and c["cost"] == "" and
          "못 부수는 바위" in c["label"] and "채굴 불가" in c["label"], c)
    setup(page, x=2, y=0, rows=rows, team=[4, 0, 1], energy=50, armed=True)
    c2 = cell_info(page, 2, 1)
    check("파괴의 화신 armed 상태에서도 t17 선택 불가", c2 and c2["disabled"], c2)
    setup(page, x=2, y=0, rows=rows, team=[4, 0, 1], energy=50, armed=4)
    cb = cell_info(page, 2, 1)
    cj = cell_info(page, 2, 2)
    check("신출귀몰(4): t17 착지 불가이지만 거리 안(2,2)로 건너뛰기 가능",
          cb and cb["disabled"] and cj and not cj["disabled"] and "near" in cj["cls"], {"blocked": cb, "jump": cj})

    # 잊혀진 유적 표시 이름
    rows3 = block_rows(148, 160)
    rows3["148"] = [0] * 7
    rows3["149"] = [0] * 7
    rows3["150"] = [0, 0, 0, 0, 0, 0, 0]
    rows3["151"] = [0, 0, 0, 17, 0, 19, 0]
    setup(page, x=3, y=150, rows=rows3, team=[3, 0, 1], energy=50)
    c3 = cell_info(page, 3, 151)
    check("잊혀진 유적(3)에서 t17 은 '유적 석벽'으로 표시",
          c3 and "유적 석벽" in c3["label"] and "채굴 불가" in c3["label"], c3)

    # 폭발 3x3
    rows = {"0": [6, 6, 6, 6, 6, 6, 6], "1": [0, 0, 0, 0, 0, 0, 0], "2": [0, 0, 17, 3, 17, 0, 0]}
    setup(page, x=3, y=0, rows=rows, team=[0, 3, 1], energy=50, armed=True)
    click_cell(page, 3, 1)
    st = state_snapshot(page)
    r2 = grid_row(st, 2)
    check("파괴의 화신 0각 십자: t17 은 안 깨지고 주변 보석은 수집",
          r2 == [0, 0, 17, 6, 17, 0, 0] and st["loot"] == 1, {"row2": r2, "loot": st["loot"], "y": st["y"]})

    # 균열 t5
    rows = {"0": [6, 6, 6, 6, 6, 6, 6], "1": [0, 0, 0, 5, 0, 0, 0], "2": [0, 0, 17, 0, 3, 0, 0]}
    setup(page, x=3, y=0, rows=rows, team=[3, 0, 1], energy=50)
    click_cell(page, 3, 1)
    st = state_snapshot(page)
    r2 = grid_row(st, 2)
    check("균열(t5) 범위 수집: t17 유지 · 보석 수집",
          r2 == [0, 0, 17, 6, 6, 0, 0] and st["loot"] == 1, {"row2": r2, "loot": st["loot"]})

    # 얼음 활주
    rows = {"0": [6, 6, 6, 6, 6, 6, 6], "1": [0, 0, 0, 11, 0, 0, 0], "2": [0, 0, 0, 1, 0, 0, 0], "3": [0, 0, 0, 17, 0, 0, 0]}
    setup(page, x=3, y=0, rows=rows, team=[3, 0, 1], energy=50)
    click_cell(page, 3, 1)
    st = state_snapshot(page)
    check("얼음(t11) 활주: 착지 칸이 t17 이면 깨지 않고 앞 칸(2,2)에서 멈춤",
          st["y"] == 2 and st["x"] == 3 and grid_row(st, 2)[3] == 6 and grid_row(st, 3)[3] == 17,
          {"x": st["x"], "y": st["y"], "row2": grid_row(st, 2), "row3": grid_row(st, 3), "energy": st["energy"]})

    # 땅굴
    rows = {str(j): [1] * 7 for j in range(0, 16)}
    rows["0"] = [6, 6, 6, 6, 6, 6, 6]
    rows["1"] = [1, 1, 1, 10, 1, 1, 1]
    setup(page, x=3, y=0, rows=rows, team=[3, 0, 1], energy=50)
    click_cell(page, 3, 1)
    ty0 = state_snapshot(page)["y"]
    rows2 = {str(j): [1] * 7 for j in range(0, 16)}
    rows2["0"] = [6, 6, 6, 6, 6, 6, 6]
    rows2["1"] = [1, 1, 1, 10, 1, 1, 1]
    rows2[str(ty0)] = [1, 1, 1, 17, 1, 1, 1]
    setup(page, x=3, y=0, rows=rows2, team=[3, 0, 1], energy=50)
    click_cell(page, 3, 1)
    st = state_snapshot(page)
    check("땅굴(t10) 착지가 t17 이면 깨지 않고 앞 칸에서 멈춤",
          ty0 >= 4 and st["y"] == ty0 - 1 and grid_row(st, ty0)[3] == 17,
          {"natural_landing": ty0, "landed": st["y"], "blocked_row": grid_row(st, ty0)})


# ---------------------------------------------------------------------------
# C. 열쇠 & 잠긴 보물상자
# ---------------------------------------------------------------------------
def key_chest_checks(page):
    print("[t19 열쇠 · t20 잠긴 보물상자]", flush=True)
    rows = {"0": [6, 6, 6, 6, 6, 6, 6], "1": [0, 0, 0, 20, 0, 0, 0], "2": [0, 0, 0, 0, 0, 0, 0]}
    setup(page, x=3, y=0, rows=rows, team=[3, 0, 1], energy=20, keys=0)
    click_cell(page, 3, 1)
    st = state_snapshot(page)
    check("열쇠 없는 잠긴 상자: 제자리 유지 · 에너지/턴 소모 없음 · '🔒 열쇠가 필요해'",
          st["y"] == 0 and st["x"] == 3 and st["energy"] == 20 and st["steps"] == 0 and
          st["keys"] == 0 and grid_row(st, 1)[3] == 20 and "🔒 열쇠가 필요해" in st["note"],
          {"x": st["x"], "y": st["y"], "energy": st["energy"], "steps": st["steps"], "note": st["note"], "row1": grid_row(st, 1)})

    # 열쇠 획득
    rows = {"0": [6, 6, 6, 6, 6, 6, 6], "1": [0, 0, 0, 19, 0, 0, 0], "2": [0, 0, 0, 0, 0, 0, 0]}
    setup(page, x=3, y=0, rows=rows, team=[3, 0, 1], energy=20, keys=0)
    click_cell(page, 3, 1)
    st = state_snapshot(page)
    check("열쇠(t19) 캐면 S.keys +1 · 메시지 '🔑 열쇠 +1' · 상태 줄 🔑 표시",
          st["keys"] == 1 and st["energy"] == 19 and grid_row(st, 1)[3] == 6 and "🔑 열쇠 +1" in st["note"] and
          st["keysHidden"] is False and "1" in st["keysText"], {"keys": st["keys"], "note": st["note"], "keysText": st["keysText"]})

    # 열쇠 있는 상자 1회
    rows = {"0": [6, 6, 6, 6, 6, 6, 6], "1": [0, 0, 0, 20, 0, 0, 0], "2": [0, 0, 0, 0, 0, 0, 0]}
    setup(page, x=3, y=0, rows=rows, team=[3, 0, 1], energy=20, keys=1)
    click_cell(page, 3, 1)
    st = state_snapshot(page)
    check("열쇠 있는 잠긴 상자: 열쇠 1개 소모 · 비용 2 · 상자 열림 · 보석 4~8 + 원석 1~2(S.loot 5~10)",
          st["x"] == 3 and st["y"] == 1 and st["energy"] == 18 and st["keys"] == 0 and grid_row(st, 1)[3] == 6 and
          5 <= st["loot"] <= 10 and st["rare"] + st["relic"] <= 1,
          {"x": st["x"], "y": st["y"], "energy": st["energy"], "keys": st["keys"], "loot": st["loot"], "rare": st["rare"], "relic": st["relic"], "note": st["note"]})

    # 보상 분포 — 여러 시드로 범위·보너스 종류 확인
    trials = []
    for sd in [11, 22, 33, 44, 55, 66, 77, 88, 99, 110, 121, 132, 143, 154, 165, 176]:
        setup(page, x=3, y=0, rows=rows, team=[3, 0, 1], energy=20, keys=1, seed=sd)
        click_cell(page, 3, 1, wait=60)
        st = state_snapshot(page)
        trials.append({"seed": sd, "loot": st["loot"], "rare": st["rare"], "relic": st["relic"]})
    ok_range = all(5 <= x["loot"] <= 10 for x in trials)
    ok_bonus = all((x["rare"] == 0 and x["relic"] == 0) or (x["rare"] == 1 and x["relic"] == 0) or (x["rare"] == 0 and x["relic"] == 1) for x in trials)
    report["stats"]["chest_trials"] = trials
    check("상자 보상 16회: 모두 S.loot 5~10 · 보너스는 유물 1 또는 무지개 1(둘 다 아님)",
          ok_range and ok_bonus and len(set(x["loot"] for x in trials)) >= 3, {"loot_values": sorted(set(x["loot"] for x in trials)),
          "relic_trials": sum(1 for x in trials if x["relic"]), "rare_trials": sum(1 for x in trials if x["rare"])})

    # 폭발로 상자를 열 때도 열쇠 필요
    rows = {"0": [6, 6, 6, 6, 6, 6, 6], "1": [0, 0, 0, 0, 0, 0, 0], "2": [0, 0, 0, 20, 0, 0, 0]}
    setup(page, x=3, y=0, rows=rows, team=[0, 3, 1], energy=50, keys=0, armed=True)
    click_cell(page, 3, 1)
    st = state_snapshot(page)
    check("열쇠 없는 잠긴 상자는 폭발 범위에서도 안 열림", grid_row(st, 2)[3] == 20 and st["loot"] == 0, {"row2": grid_row(st, 2)})
    setup(page, x=3, y=0, rows=rows, team=[0, 3, 1], energy=50, keys=1, armed=True)
    click_cell(page, 3, 1)
    st = state_snapshot(page)
    check("열쇠 있는 잠긴 상자는 폭발 범위에서도 열림(열쇠 소모 · 보상)",
          grid_row(st, 2)[3] == 6 and st["keys"] == 0 and 5 <= st["loot"] <= 10, {"row2": grid_row(st, 2), "keys": st["keys"], "loot": st["loot"]})


# ---------------------------------------------------------------------------
# D. 끈적 거미줄
# ---------------------------------------------------------------------------
def web_checks(page):
    print("[t21 끈적 거미줄]", flush=True)
    rows = {"0": [6, 6, 6, 6, 6, 6, 6], "1": [0, 0, 1, 21, 1, 0, 0], "2": [0, 0, 0, 0, 0, 0, 0]}
    setup(page, x=3, y=0, rows=rows, team=[3, 0, 1], energy=20)
    click_cell(page, 3, 1)
    st = state_snapshot(page)
    check("거미줄(t21) 밟으면 S.web · 비용 1 · '🕸️ 다음 채굴 +1' 표시",
          st["web"] is True and st["energy"] == 19 and st["webHidden"] is False and "🕸️ 다음 채굴 +1" in st["webText"] and
          grid_row(st, 1)[3] == 6, {"energy": st["energy"], "web": st["web"], "webText": st["webText"], "note": st["note"]})
    c = cell_info(page, 2, 1)   # 돌(비용 2) → 거미줄 +1 로 3
    click_cell(page, 2, 1)
    st2 = state_snapshot(page)
    check("다음 유료 채굴(돌)은 표시 비용 3(2+1) · 결제 후 거미줄 해제",
          c and c["cost"] == "3" and st2["energy"] == 16 and st2["web"] is False and st2["webHidden"] is True,
          {"display_cost": c["cost"] if c else None, "energy": st2["energy"], "web": st2["web"], "note": st2["note"]})

    # 무료 이동(빈칸·버섯) — 미적용·미소모
    rows = {"0": [6, 6, 6, 6, 6, 6, 6], "1": [0, 0, 4, 6, 0, 0, 0], "2": [0] * 7}
    setup(page, x=3, y=0, rows=rows, team=[3, 0, 1], energy=20, web=True)
    c6 = cell_info(page, 3, 1)
    click_cell(page, 3, 1)
    st = state_snapshot(page)
    check("빈칸(무료 이동)은 거미줄 미적용 · 미소모",
          c6 and c6["cost"] == "" and st["energy"] == 20 and st["web"] is True and st["y"] == 1,
          {"display": c6["cost"] if c6 else None, "energy": st["energy"], "web": st["web"], "y": st["y"]})
    cb = cell_info(page, 2, 1)
    click_cell(page, 2, 1)
    st = state_snapshot(page)
    check("버섯(무료·회복)은 거미줄 미적용 · 미소모",
          cb and cb["cost"] == "" and st["web"] is True and st["webHidden"] is False and st["x"] == 2 and st["energy"] > 20,
          {"display": cb["cost"] if cb else None, "web": st["web"], "x": st["x"], "energy": st["energy"]})

    # 보호막(수호천사) — 미적용·미소모
    rows = {"0": [6, 6, 6, 6, 6, 6, 6], "1": [0, 0, 0, 1, 0, 0, 0]}
    setup(page, x=3, y=0, rows=rows, team=[3, 0, 1], energy=20, web=True, shield=1)
    c = cell_info(page, 3, 1)
    click_cell(page, 3, 1)
    st = state_snapshot(page)
    check("보호막(무료 채굴)은 거미줄 미적용 · 미소모",
          c and c["cost"] == "" and st["energy"] == 20 and st["shield"] == 0 and st["web"] is True,
          {"display": c["cost"] if c else None, "energy": st["energy"], "shield": st["shield"], "web": st["web"]})
    # 재능(파괴의 화신) — 미적용·미소모
    rows = {"0": [6] * 7, "1": [1] * 7, "2": [1] * 7}
    setup(page, x=3, y=0, rows=rows, team=[0, 3, 1], energy=20, web=True, armed=True)
    c = cell_info(page, 3, 1)
    click_cell(page, 3, 1)
    st = state_snapshot(page)
    check("재능(파괴의 화신) 무료 채굴은 거미줄 미적용 · 미소모",
          c and c["cost"] == "" and st["energy"] == 20 and st["web"] is True,
          {"display": c["cost"] if c else None, "energy": st["energy"], "web": st["web"]})
    # 시간 여행자 무료 하강
    rows = {"0": [6] * 7, "1": [1] * 7}
    setup(page, x=3, y=0, deep=1, rows=rows, team=[5, 3, 1], energy=20, web=True)
    c = cell_info(page, 3, 1)
    click_cell(page, 3, 1)
    st = state_snapshot(page)
    check("시간 여행자 무료 하강은 거미줄 미적용 · 미소모",
          c and c["cost"] == "" and st["energy"] == 20 and st["web"] is True and st["y"] == 1,
          {"display": c["cost"] if c else None, "energy": st["energy"], "web": st["web"], "y": st["y"]})


# ---------------------------------------------------------------------------
# E. 흐르는 용암
# ---------------------------------------------------------------------------
def lava_checks(page):
    print("[t18 흐르는 용암]", flush=True)
    # 2턴마다 · 1회 최대 2칸
    rows = block_rows(200, 249)
    rows["202"] = [0, 0, 0, 18, 0, 0, 0]   # source at (3,202), 4 dirt 후보
    setup(page, x=3, y=200, rows=rows, team=[3, 0, 1], energy=100, lavaTurn=0)
    click_cell(page, 4, 200)   # 1턴: 오른쪽 흙(빈칸 아님? row200 x4 dirt)
    st1 = state_snapshot(page)
    click_cell(page, 3, 200)   # 2턴: empty? row200 x3 시작 칸(6) → 무료 이동
    st2 = state_snapshot(page)
    new_cells = [(j, i) for j, a in st2["grid"] if 200 <= j <= 249 for i, t in enumerate(a) if t == 18 and not (j == 202 and i == 3)]
    check("흐르는 용암: 1턴째엔 확산 없음 · 2턴째에 1회 최대 2칸 확산(플레이어/위쪽 줄 제외)",
          st1["lavaTurn"] == 1 and count_t18(st1, 200) == 1 and st2["lavaTurn"] == 2 and 1 <= len(new_cells) <= 2 and
          count_t18(st2, 200) == 1 + len(new_cells) and all(j >= st2["y"] and (i, j) != (st2["x"], st2["y"]) for j, i in new_cells) and
          "🌋 용암 확산" in st2["note"],
          {"turn1": st1["lavaTurn"], "turn1_t18": count_t18(st1, 200), "turn2": st2["lavaTurn"], "new": new_cells, "note": st2["note"], "y": st2["y"]})
    # 3턴째엔 다시 확산 없음
    click_cell(page, 4, 200)
    st3 = state_snapshot(page)
    check("3턴째엔 확산 없음(매 2턴마다)", st3["lavaTurn"] == 3 and count_t18(st3, 200) == count_t18(st2, 200),
          {"turn": st3["lavaTurn"], "t18": count_t18(st3, 200)})
    # deterministic
    setup(page, x=3, y=200, rows=rows, team=[3, 0, 1], energy=100, lavaTurn=0)
    click_cell(page, 4, 200); click_cell(page, 3, 200)
    std = state_snapshot(page)
    check("같은 시드·같은 수 = 같은 확산 결과(결정적)",
          std["grid"] == st2["grid"] and std["lavaTurn"] == st2["lavaTurn"], {"same": std["grid"] == st2["grid"]})

    # 상한 12
    spots = [(0, 205), (2, 206), (4, 207), (6, 208), (1, 209), (3, 210), (5, 211), (0, 213), (2, 214), (4, 215), (6, 216), (1, 217)]
    rows12 = block_rows(200, 249)
    for i, j in spots: rows12[str(j)][i] = 18
    setup(page, x=3, y=200, rows=rows12, team=[3, 0, 1], energy=100, lavaTurn=1)
    click_cell(page, 3, 201)
    st = state_snapshot(page)
    check("50m 구간 활성 용암 상한 12칸: 이미 12칸이면 확산 0", count_t18(st, 200) == 12,
          {"before": 12, "after": count_t18(st, 200), "turn": st["lavaTurn"]})
    rows11 = block_rows(200, 249)
    for i, j in spots[:11]: rows11[str(j)][i] = 18
    setup(page, x=3, y=200, rows=rows11, team=[3, 0, 1], energy=100, lavaTurn=1)
    click_cell(page, 3, 201)
    st = state_snapshot(page)
    check("50m 구간 상한 12칸: 11칸이면 최대 1칸만 확산", count_t18(st, 200) == 12,
          {"before": 11, "after": count_t18(st, 200)})

    # 위험 칸 4칸 규칙
    rows = block_rows(200, 249)
    rows["218"] = [0] * 7
    rows["219"] = [0, 0, 17, 18, 17, 0, 0]     # source (3,219), danger 3 (17+18+17)
    rows["220"] = [12, 12, 12, 0, 0, 0, 0]     # danger 3 → +1 하면 4 → 금지
    setup(page, x=0, y=218, rows=rows, team=[3, 0, 1], energy=100, lavaTurn=1)
    click_cell(page, 0, 219)
    st = state_snapshot(page)
    check("한 줄 위험 칸(용암+바위)이 4칸이 되는 확산은 금지",
          grid_row(st, 220) == [12, 12, 12, 0, 0, 0, 0] and count_t18(st, 200) == 1,
          {"row220": grid_row(st, 220), "t18": count_t18(st, 200)})
    rows = block_rows(200, 249)
    rows["219"] = [0, 0, 17, 18, 17, 0, 0]
    rows["220"] = [12, 12, 0, 0, 0, 0, 0]      # danger 2 → +1 = 3 허용
    setup(page, x=0, y=218, rows=rows, team=[3, 0, 1], energy=100, lavaTurn=1)
    click_cell(page, 0, 219)
    st = state_snapshot(page)
    check("위험 칸이 3칸이 되는 확산은 허용", grid_row(st, 220)[3] == 18, {"row220": grid_row(st, 220)})

    # 지나온 줄 · 플레이어 칸 · 열쇠/상자/바위 제외
    rows = block_rows(200, 249)
    rows["209"] = [0, 0, 0, 0, 18, 0, 0]       # source above player
    setup(page, x=0, y=210, rows=rows, team=[3, 0, 1], energy=100, lavaTurn=1)
    click_cell(page, 0, 211)
    st = state_snapshot(page)
    check("지나온 위쪽 줄(j < S.y)은 확산 대상 제외", count_t18(st, 200) == 1, {"t18": count_t18(st, 200), "y": st["y"]})
    rows = block_rows(200, 249)
    rows["211"] = [0, 0, 17, 0, 0, 0, 0]
    rows["212"] = [0, 0, 18, 17, 0, 0, 0]
    rows["213"] = [0, 0, 17, 0, 0, 0, 0]
    setup(page, x=1, y=211, rows=rows, team=[3, 0, 1], energy=100, lavaTurn=1)
    click_cell(page, 1, 212)
    st = state_snapshot(page)
    check("플레이어가 서 있는 칸(S.x, S.y)은 확산 제외",
          grid_row(st, 212)[1] == 6 and count_t18(st, 200) == 1, {"row212": grid_row(st, 212), "t18": count_t18(st, 200)})
    rows = block_rows(200, 249)
    rows["211"] = [0] * 7
    rows["212"] = [0, 0, 19, 18, 20, 17, 0]    # (2,212)열쇠 (4,212)상자 (5,212)바위 (3,212)용암, (3,213) 흙
    rows["213"] = [0] * 7
    setup(page, x=0, y=210, rows=rows, team=[3, 0, 1], energy=100, lavaTurn=1)
    click_cell(page, 0, 211); click_cell(page, 0, 212)
    st = state_snapshot(page)
    check("열쇠(t19)·잠긴 상자(t20)·바위(t17)는 확산 대상에서 제외",
          grid_row(st, 212)[2:] == [19, 18, 20, 17, 0] and grid_row(st, 213)[3] == 18,
          {"row212": grid_row(st, 212), "row213": grid_row(st, 213)})

    # 얼음 상호작용
    rows = block_rows(200, 249)
    rows["215"] = [0, 0, 18, 0, 0, 0, 0]
    rows["216"] = [0, 0, 11, 0, 0, 0, 0]
    setup(page, x=3, y=210, rows=rows, team=[3, 0, 1], energy=100, lavaTurn=1)
    click_cell(page, 3, 211)
    st = state_snapshot(page)
    check("상하좌우에 얼음(t11)이 인접한 t18 은 번지지 않고 돌(t01)로 굳음",
          grid_row(st, 215)[2] == 1 and grid_row(st, 216)[2] == 11 and count_t18(st, 200) == 0,
          {"row215": grid_row(st, 215), "row216": grid_row(st, 216), "t18": count_t18(st, 200)})

    # 잊혀진 유적(block 3) 미확산
    rows3 = block_rows(150, 199)
    rows3["155"] = [0, 0, 18, 0, 0, 0, 0]
    setup(page, x=3, y=150, rows=rows3, team=[3, 0, 1], energy=100, lavaTurn=1)
    click_cell(page, 3, 151)
    st = state_snapshot(page)
    check("잊혀진 유적(150~199m)에서는 흐르는 용암이 확산하지 않음", count_t18(st, 150) == 1,
          {"t18": count_t18(st, 150)})


# ---------------------------------------------------------------------------
# F. 세이브 호환
# ---------------------------------------------------------------------------
def save_checks(page):
    print("[세이브 호환]", flush=True)
    page.evaluate("""() => {
      const S = MineScreen.state;
      S.seed = 424242; S.currentRun = 'runA'; S.active = ['mainecoon','ragdoll','abyssinian']; S.team = [3, 0, 1]; S.bonus = [0,0,0,0,0,0,0,0,0,0]; S.bonus[7] = {};
      S.practice = false; S.x = 3; S.y = 1; S.deep = 2; S.energy = 25; S.cap = 30; S.loot = 3; S.rare = 1; S.relic = 0; S.shield = 0;
      S.keys = 2; S.web = true; S.lavaTurn = 7; S.charge = new Array(12).fill(5); S.discount = new Set(); S.discCut = new Map(); S.perks = new Array(9).fill(0);
      S.armed = false; S.grade = 'normal'; S.over = false; S.settling = false; S.waiting = false; S.steps = 3; S.trail = {}; S.gate = 50; S.limit = 18; S.pCut = {}; S.used = false; S.lives = 0;
      S.grid = new Map([[0,[6,6,6,6,6,6,6]],[1,[0,0,0,0,0,0,0]],[2,[0,3,16,19,0,21,0]],[3,[0,0,17,0,0,20,0]]]);
      const p = document.getElementById('mnPanel'); if (p && p.open) p.close();
      MineScreen.draw('저장 테스트');
    }""")
    saved = page.evaluate("() => { const d = JSON.parse(localStorage.getItem('claw.mine.run.v7:guest') || '{}'); return { key: !!localStorage.getItem('claw.mine.run.v7:guest'), keys: d.keys, web: d.web, lavaTurn: d.lavaTurn, x: d.x, y: d.y, currentRun: d.currentRun }; }")
    check("체크포인트 claw.mine.run.v7 에 keys·web·lavaTurn 저장",
          saved["key"] and saved["keys"] == 2 and saved["web"] is True and saved["lavaTurn"] == 7 and saved["currentRun"] == "runA", saved)
    page.reload(wait_until="load"); page.wait_for_timeout(1300); dismiss(page)
    page.evaluate("() => ClawTown.game.showScreen('mine')"); page.wait_for_timeout(700); dismiss(page)
    st = state_snapshot(page)
    check("새로고침 뒤 keys·web·lavaTurn 복원 · 상태 표시(🔑 2 · 🕸️) 복원",
          st["keys"] == 2 and st["web"] is True and st["lavaTurn"] == 7 and st["x"] == 3 and st["y"] == 1 and
          st["keysHidden"] is False and st["webHidden"] is False and "저장한 탐험" in st["note"],
          {"keys": st["keys"], "web": st["web"], "lavaTurn": st["lavaTurn"], "x": st["x"], "y": st["y"], "note": st["note"], "keysHidden": st["keysHidden"], "webHidden": st["webHidden"]})
    # 예전 세이브(새 필드 없음)
    page.evaluate("""() => {
      const d = JSON.parse(localStorage.getItem('claw.mine.run.v7:guest'));
      delete d.keys; delete d.web; delete d.lavaTurn; d.currentRun = 'oldRun';
      d.grid = [[0,[6,6,6,6,6,6,6]],[1,[0,0,0,0,0,0,0]],[2,[0,0,0,0,0,0,0]]]; d.y = 1;
      localStorage.setItem('claw.mine.run.v7:guest', JSON.stringify(d));
    }""")
    page.reload(wait_until="load"); page.wait_for_timeout(1300); dismiss(page)
    page.evaluate("() => ClawTown.game.showScreen('mine')"); page.wait_for_timeout(700); dismiss(page)
    st = state_snapshot(page)
    check("예전 세이브(새 필드 없음) → keys 0 · web false · lavaTurn 0 으로 복원",
          st["keys"] == 0 and st["web"] is False and st["lavaTurn"] == 0 and st["y"] == 1 and st["keysHidden"] is True and st["webHidden"] is True,
          {"keys": st["keys"], "web": st["web"], "lavaTurn": st["lavaTurn"], "y": st["y"], "note": st["note"]})


# ---------------------------------------------------------------------------
# G. 화면 (390×844 KO/EN)
# ---------------------------------------------------------------------------
def ui_flow(b):
    print("[화면 390x844 KO/EN]", flush=True)
    page = boot(b, 390, 844, True, "M")
    # 실제 기믹 타일이 보이는 보드 구성 (마그마 동굴 200m)
    rows = {
        "198": [0, 1, 2, 3, 4, 5, 7], "199": [6, 0, 1, 2, 3, 4, 5], "200": [0, 0, 17, 0, 0, 0, 0],
        "201": [0, 19, 0, 0, 18, 0, 0], "202": [0, 0, 0, 0, 0, 0, 17], "203": [0, 0, 20, 0, 21, 0, 0],
        "204": [0, 1, 2, 3, 9, 5, 0], "205": [0, 0, 0, 0, 0, 0, 0], "206": [0, 0, 0, 6, 0, 0, 0],
        "207": [0, 1, 17, 0, 18, 0, 0], "208": [0, 0, 0, 0, 0, 0, 0]
    }
    setup(page, x=3, y=200, deep=206, rows=rows, team=[3, 0, 1], energy=24, cap=40, loot=12, rare=3, relic=1,
          keys=2, web=True, lavaTurn=4, note="🌋 용암 확산", seed=999, currentRun='ui')

    snap = page.evaluate("""() => {
      const cells = Array.from(document.querySelectorAll('#mnBoard .mn-cell'));
      const visibleT = new Set(cells.map(c => c.dataset.t));
      const imgs = Array.from(document.querySelectorAll('#mnBoard img.mn-tile'));
      const broken = Array.from(document.images).filter(im => im.offsetParent && im.complete && im.naturalWidth === 0).map(im => im.getAttribute('src'));
      const loaded = imgs.filter(im => im.complete && im.naturalWidth > 0).length;
      const stat = document.querySelector('.mn-stat').getBoundingClientRect();
      const gauge = document.querySelector('.mn-gauge').getBoundingClientRect();
      const web = document.getElementById('mnWeb').getBoundingClientRect();
      const keys = document.getElementById('mnKeys').getBoundingClientRect();
      const board = document.getElementById('mnBoard').getBoundingClientRect();
      const team = document.getElementById('mnTeam').getBoundingClientRect();
      const foot = document.querySelector('.mn-foot').getBoundingClientRect();
      return { cells: cells.length, visibleT: Array.from(visibleT), imgs: imgs.length, loaded, broken,
        scrollW: document.documentElement.scrollWidth, bodyW: document.body.scrollWidth, innerW: innerWidth,
        statW: Math.round(stat.width), gaugeW: Math.round(gauge.width), web: {w: Math.round(web.width), r: Math.round(web.right), h: Math.round(web.height), text: document.getElementById('mnWeb').textContent, hidden: document.getElementById('mnWeb').hidden},
        keys: {text: document.getElementById('mnKeys').textContent, hidden: document.getElementById('mnKeys').hidden, w: Math.round(keys.width)},
        board: {t: Math.round(board.top), b: Math.round(board.bottom), w: Math.round(board.width), h: Math.round(board.height)},
        team: {t: Math.round(team.top), b: Math.round(team.bottom)}, foot: {b: Math.round(foot.bottom)}, innerH: innerHeight,
        note: document.getElementById('mnNote').textContent };
    }""")
    report["stats"]["ui_ko"] = snap
    check("KO 보드: 새 타일 5종(17~21) 그림 로드 · 깨진 이미지 0",
          all(str(x) in snap["visibleT"] for x in [17, 18, 19, 20, 21]) and snap["loaded"] == snap["imgs"] and not snap["broken"],
          {"visibleT": snap["visibleT"], "imgs": snap["imgs"], "loaded": snap["loaded"], "broken": snap["broken"]})
    c17 = page.evaluate("""() => { const c=document.querySelector('#mnBoard .mn-cell[data-i="2"][data-j="200"]'); return c ? {disabled:c.disabled, cls:c.className, cost:(c.querySelector('i')||{}).textContent||'', label:c.getAttribute('aria-label')} : null; }""")
    check("KO 못 부수는 바위 칸: 비활성 · 비용 없음 · '채굴 불가' 라벨",
          c17 and c17["disabled"] and "blocked" in c17["cls"] and c17["cost"] == "" and "채굴 불가" in c17["label"], c17)
    check("KO 상태 줄: 🔑 2 · 에너지 바 옆 '🕸️ 다음 채굴 +1' 표시",
          snap["keys"]["hidden"] is False and "🔑 2" in snap["keys"]["text"] and snap["web"]["hidden"] is False and
          snap["web"]["text"] == "🕸️ 다음 채굴 +1", {"keys": snap["keys"], "web": snap["web"]})
    check("KO 레이아웃: 가로 넘침 0 · 상태/게이지/보드/탐험대/발걸음 줄 겹침 없음",
          snap["scrollW"] <= snap["innerW"] + 1 and snap["bodyW"] <= snap["innerW"] + 1 and snap["web"]["r"] <= snap["innerW"] and
          snap["board"]["b"] <= snap["team"]["t"] and snap["team"]["b"] <= snap["foot"]["b"] and snap["foot"]["b"] <= snap["innerH"],
          {"scrollW": snap["scrollW"], "innerW": snap["innerW"], "boardB": snap["board"]["b"], "teamT": snap["team"]["t"], "teamB": snap["team"]["b"], "footB": snap["foot"]["b"], "innerH": snap["innerH"]})
    shot(page, "m01_gimmicks_ko")

    # 안내판
    page.click("#mnHelp"); page.wait_for_timeout(450)
    g = page.evaluate("""() => {
      const b = document.getElementById('mnBook');
      const lis = Array.from(b.querySelectorAll('ul:last-of-type li')).map(li => li.innerText.replace(/\\s+/g, ' ').trim());
      const d = document.getElementById('mnGuide');
      return { text: b.innerText, count: lis.length, last5: lis.slice(-5), tip: b.innerText.includes('지역마다 기믹이 나와요'),
               overflowX: d.scrollWidth > d.clientWidth + 1 };
    }""")
    report["stats"]["guide_ko"] = {"count": g["count"], "last5": g["last5"], "tip": g["tip"]}
    check("KO 안내판: 블록 21종(t00~t21, 빈칸 제외) + 새 기믹 5종 이름·효과 표시",
          g["count"] == 21 and "못 부수는 바위 채굴 불가 · 우회 필요" in g["last5"][0] and
          "흐르는 용암 ⚡4 · 2턴마다 인접 칸 확산 · 얼음에 굳음" in g["last5"][1] and
          "열쇠 ⚡1 · 열쇠 획득" in g["last5"][2] and "잠긴 보물상자 ⚡2 · 열쇠 필요 · 고급 보상" in g["last5"][3] and
          "끈적 거미줄 ⚡1 · 다음 채굴 비용 +1" in g["last5"][4] and g["tip"] and not g["overflowX"],
          {"count": g["count"], "last5": g["last5"], "tip": g["tip"], "overflowX": g["overflowX"]})
    shot(page, "m02_guide_ko")
    page.click("#mnGuideClose"); page.wait_for_timeout(200)

    # EN
    page.evaluate("() => I18n.setLang('en')"); page.wait_for_timeout(600)
    setup(page, x=3, y=200, deep=206, rows=rows, team=[3, 0, 1], energy=24, cap=40, loot=12, rare=3, relic=1,
          keys=2, web=True, lavaTurn=4, note="🌋 용암 확산", seed=999, currentRun='ui')
    en = page.evaluate("""() => {
      const c = document.querySelector('#mnBoard .mn-cell[data-i="2"][data-j="200"]');
      const web = document.getElementById('mnWeb'), keys = document.getElementById('mnKeys');
      return { webText: web.textContent, webHidden: web.hidden, keysText: keys.textContent, keysHidden: keys.hidden,
        blockedLabel: c ? c.getAttribute('aria-label') : '', zone: document.getElementById('mnZone').textContent,
        zoneSub: document.getElementById('mnZoneSub').textContent, note: document.getElementById('mnNote').textContent,
        overflowX: document.documentElement.scrollWidth > innerWidth + 1 };
    }""")
    check("EN: '🕸️ Next dig +1' · 잠긴 바위 라벨 영어 · Magma Cavern · 한글 없음",
          en["webHidden"] is False and en["webText"] == "🕸️ Next dig +1" and en["keysHidden"] is False and
          "Unbreakable Rock" in en["blockedLabel"] and "Can't mine" in en["blockedLabel"] and not HANGUL.search(en["blockedLabel"]) and
          en["zone"] == "Magma Cavern" and not HANGUL.search(en["zone"] + en["zoneSub"]) and not HANGUL.search(en["note"]) and not en["overflowX"], en)
    shot(page, "m03_gimmicks_en")
    page.click("#mnHelp"); page.wait_for_timeout(500)
    g_en = page.evaluate("""() => {
      const b = document.getElementById('mnBook');
      const t = b.innerText;
      return { hangul: (t.match(/[\\uac00-\\ud7a3]/g) || []).slice(0, 20), has: ['Unbreakable Rock', "Can't mine · detour needed", 'Flowing Lava', 'Spreads to a neighbor every 2 turns', 'Key', 'Gain a key', 'Locked Treasure Chest', 'Needs a key · premium reward', 'Sticky Cobweb', 'Next dig costs +1', 'Area Gimmicks'].filter(x => t.includes(x)),
               overflowX: document.getElementById('mnGuide').scrollWidth > document.getElementById('mnGuide').clientWidth + 1 };
    }""")
    check("EN 안내판: 새 타일 5종 이름·효과 영어 · 남은 한글 0",
          not g_en["hangul"] and len(g_en["has"]) == 11 and not g_en["overflowX"], g_en)
    shot(page, "m04_guide_en")
    page.click("#mnGuideClose"); page.wait_for_timeout(200)

    # EN 잠긴 상자 안내 메시지
    page.evaluate("() => I18n.setLang('ko')"); page.wait_for_timeout(300)
    setup(page, x=3, y=0, rows={"0": [6, 6, 6, 6, 6, 6, 6], "1": [0, 0, 0, 20, 0, 0, 0]}, team=[3, 0, 1], energy=20, keys=0)
    page.evaluate("() => I18n.setLang('en')"); page.wait_for_timeout(450)
    setup(page, x=3, y=0, rows={"0": [6, 6, 6, 6, 6, 6, 6], "1": [0, 0, 0, 20, 0, 0, 0]}, team=[3, 0, 1], energy=20, keys=0)
    click_cell(page, 3, 1)
    note_en = page.evaluate("() => document.getElementById('mnNote').textContent")
    check("EN 잠긴 상자 클릭 안내: '🔒 You need a key' (한글 없음)", "You need a key" in note_en and not HANGUL.search(note_en), {"note": note_en})
    page.evaluate("() => I18n.setLang('ko')"); page.wait_for_timeout(300)
    page.context.close()


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = boot(b, 390, 844, True, "M")
        data_checks(page)
        generation_checks(page)
        rock_checks(page)
        key_chest_checks(page)
        web_checks(page)
        lava_checks(page)
        save_checks(page)
        page.context.close()
        ui_flow(b)
        b.close()
    report["console_errors"] = len(report["console"])
    report["page_errors"] = len(report["pageerrors"])
    report["http_errors"] = len(report["http"])
    report["failed_checks"] = [c["name"] for c in report["checks"] if not c["ok"]]
    report["pass"] = (not report["failed_checks"] and not report["console"] and not report["pageerrors"]
                      and not report["http"])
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
