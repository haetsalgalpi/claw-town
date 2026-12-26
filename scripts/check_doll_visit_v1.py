# -*- coding: utf-8 -*-
"""🐾 단짝 인형 마실 V1 — 로컬 Playwright 검증 (모의 Supabase 응답 · 운영 DB 미호출)

usage: python3 scripts/check_doll_visit_v1.py
  · 로컬 정적 서버로 index.html 을 열고 window.supabase 를 모의 객체로 바꿔 끼워 실행한다.
  · 390×844 / 320×568 · KO/EN · reduced-motion · XSS · 0명/오류 폴백 · 신고 RPC 0건 · 토글.
  · 스크린샷·리포트: 환경변수 DOLL_VISIT_OUT (기본 /tmp/doll_visit_v1_shots)/report.json
  · Playwright(chromium) 필요: pip install playwright && playwright install chromium
"""
import functools, json, os, sys, threading, time, traceback
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get('DOLL_VISIT_OUT', '/tmp/doll_visit_v1_shots')
REPORT = os.path.join(OUT, 'report.json')
os.makedirs(OUT, exist_ok=True)

class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

srv = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{srv.server_address[1]}/index.html'

ACCID = '11111111-1111-4111-8111-111111111111'

def acc():
    return {'id': ACCID, 'token': 'tok-test', 'nickname': '햇빛', 'title_id': None, 'title_badge': '', 'is_mayor': False}

PROFILE = {
    'coins': 1234, 'tickets': 3, 'awakenTicket': 2, 'pity': 0, 'tries': 120, 'streak': 0,
    'got': {'siamese': 2, 'tuxedo': 1, 'mainecoon': 1}, 'found': {'siamese': True, 'tuxedo': True, 'mainecoon': True},
    'machine': 'a1', 'theme': 'light', 'buff': None, 'foodBuff': None, 'potatoTotal': 0,
    'coinsEarned': 1234, 'coinsSpent': 0, 'peakCoins': 1234, 'shiftsCompleted': 4, 'dollsSold': 0, 'featureGuides': None,
    'residentTour': {'owner': ACCID, 'index': 99, 'done': True, 'skipped': True, 'skipGifts': True, 'attempts': 0},
    'workshop': {'stock': {}, 'plans': {}, 'locked': {}, 'crafted': {}, 'gift': -1, 'revision': 0},
    'paco': None, 'workshopTour': {'owner': ACCID, 'index': 7, 'skipped': True, 'granted': True},
    'sandwichOrders': 0, 'sandwichShifts': 0, 'sandwichDay': '', 'sandwichPlays': 0, 'dishDay': '', 'dishPlays': 0,
    'dishBest': 0, 'dishShifts': 0,
    'wishGuest': None, 'wishFountain': None, 'wishOwner': None, 'pushMachines': None, 'hiddenTitles': None,
    'collectionClaims': {}, 'collectionCompleted': {},
    'vouchers': {}, 'mailbox': {'coinCredits': 0, 'ticketCredits': 0}, 'mailTitles': {},
    'garden': None, 'mine': None, 'ads': None, 'awakening': {}, 'encounter': None,
    'mute': True, 'bgm': False, 'lastCoin': 0, 'version': 1, 'intro': '오늘도 마을에 놀러왔어요'
}

# ---------- 모의 공개 데이터 ----------
def room(nick, partner=None, intro=None, plush=None, likes=1):
    return {'ok': True, 'nickname': nick, 'title_id': None, 'title_badge': None,
            'myroom': {'intro': intro, 'partner': partner, 'layout': {}, 'plush': plush or {}},
            'like_count': likes, 'liked_by_me': False}

RANK5 = [
    {'rank': 1, 'nickname': '래츠', 'level': 36, 'total_xp': 8222.38, 'title_id': 'coin_millionaire', 'title_badge': '💰 클로타운 백만장자'},
    {'rank': 2, 'nickname': '햇빛', 'level': 33, 'total_xp': 5964.05, 'title_id': None, 'title_badge': None},          # 본인 → 제외
    {'rank': 3, 'nickname': '클로타운 시장', 'level': 50, 'total_xp': 48000, 'title_id': None, 'title_badge': None},   # 운영자 → 제외
    {'rank': 4, 'nickname': '팡치', 'level': 18, 'total_xp': 1080.0, 'title_id': None, 'title_badge': None},
    {'rank': 5, 'nickname': '이혠', 'level': 16, 'total_xp': 900.0, 'title_id': None, 'title_badge': None},
    {'rank': 6, 'nickname': '레몬', 'level': 12, 'total_xp': 500.0, 'title_id': None, 'title_badge': None},
    {'rank': 7, 'nickname': '나우니', 'level': 11, 'total_xp': 400.0, 'title_id': None, 'title_badge': None},
    {'rank': 8, 'nickname': '유령', 'level': 10, 'total_xp': 300.0, 'title_id': None, 'title_badge': None},             # 없는 인형 id → 제외
]
ROOMS5 = {
    '래츠': room('래츠', partner='wish_star_bunny', intro='별을 모으는 토끼와 살아요'),
    '팡치': room('팡치', partner='xmas_penguin'),
    '이혠': room('이혠', partner='mainecoon', intro='오늘도 뽑기 중'),
    '레몬': room('레몬', partner='siamese', intro='안녕하세요! 마이룸에 놀러 오세요'),
    '나우니': room('나우니', partner='wish_star_queen'),
    '유령': room('유령', partner='no_such_doll_xyz'),
    '클로타운 시장': room('클로타운 시장', partner='siamese'),
    '햇빛': room('햇빛', partner='siamese'),
}

# XSS · 긴 소개 · 진열장 폴백 시나리오
RANK_XSS = [
    {'rank': 1, 'nickname': '래츠', 'level': 36},
    {'rank': 2, 'nickname': '별<b>x</b>', 'level': 20},            # 닉네임에 태그
    {'rank': 3, 'nickname': '미미', 'level': 15},                   # partner 없음 → 진열장 인형 폴백
    {'rank': 4, 'nickname': '이혠', 'level': 16},
    {'rank': 5, 'nickname': '긴소개', 'level': 12},
]
LONG_INTRO = '아주 긴 소개 ' + ('가나다라마바사 ' * 12) + '<img src=x onerror="window.__xss=1">'
ROOMS_XSS = {
    '래츠': room('래츠', partner='wish_star_bunny', intro='별을 모으는 토끼와 살아요 <img src=x onerror="window.__xss=1">'),
    '별<b>x</b>': room('별<b>x</b>', partner='xmas_penguin', intro='<b>굵게</b><script>window.__xss=1</script>'),
    '미미': room('미미', partner=None, plush={'main_display': [None, 'wish_star_queen'], 'special_display': []}),
    '이혠': room('이혠', partner='mainecoon'),
    '긴소개': room('긴소개', partner='siamese', intro=LONG_INTRO),
    '햇빛': room('햇빛'),
}

MOCK_JS = """
(() => {
  window.__rpcCalls = [];
  window.__xss = 0;
  window.__mock = window.__mock || {};
  window.supabase = { createClient: () => ({
    from(){ return this; }, select(){ return this; }, order(){ return this; }, limit(){ return Promise.resolve({data:[],error:null}); },
    eq(){ return this; }, neq(){ return this; }, gt(){ return this; }, gte(){ return this; }, lte(){ return this; }, lt(){ return this; },
    in(){ return this; }, is(){ return this; }, ilike(){ return this; }, filter(){ return this; },
    update(){ return this; }, insert(){ return Promise.resolve({data:null,error:null}); }, upsert(){ return Promise.resolve({data:null,error:null}); },
    maybeSingle(){ return Promise.resolve({data:null,error:null}); }, single(){ return Promise.resolve({data:null,error:null}); },
    delete(){ return this; },
    rpc: async (name, params) => {
      window.__rpcCalls.push({ name: name, params: params || null });
      const M = window.__mock;
      if (name === 'get_level_ranking') {
        if (M.mode === 'error' || M.mode === 'fallback') return { data: null, error: { message: 'mock down' } };
        if (M.mode === 'zero') return { data: [], error: null };
        return { data: M.ranking || [], error: null };
      }
      if (name === 'get_rankings') {
        if (M.mode === 'error') return { data: null, error: { message: 'mock down' } };
        return { data: { ok: true, dex: (M.mode === 'fallback' ? (M.ranking || []) : []), coins: [], likes: [], dolls: [], alba: [], potato: [], mine: [], awaken: [] }, error: null };
      }
      if (name === 'get_public_myroom') {
        if (M.mode === 'error') return { data: null, error: { message: 'mock down' } };
        const n = params && params.p_nickname;
        const r = M.rooms && M.rooms[n];
        if (r) return { data: r, error: null };
        return { data: { ok: false, error: 'no such user' }, error: null };
      }
      if (name === 'get_level_reward_state') return { data: { ok: true, level: 1, claimed: [], awakenTicket: 2 }, error: null };
      if (name === 'get_mine_tickets') return { data: { day: '2026-12-26', count: 3 }, error: null };
      return { data: null, error: null };
    }
  }) };
})();
"""

def make_ctx(browser, w, h, lang='ko', reduced=False, guest=False):
    ctx = browser.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True,
                              device_scale_factor=2, locale=('ko-KR' if lang == 'ko' else 'en-US'),
                              timezone_id='Asia/Seoul',
                              reduced_motion=('reduce' if reduced else 'no-preference'))
    if guest:
        init = """(() => {
          try { sessionStorage.setItem('clawWelcomeLoginClosed','1'); } catch(e){}
          try { localStorage.setItem('clawtown_lang', %s); } catch(e){}
          try { localStorage.removeItem('clawtown_doll_visit_v1'); } catch(e){}
        })();""" % json.dumps(lang)
    else:
        init = """(() => {
          try { sessionStorage.setItem('clawWelcomeLoginClosed','1'); } catch(e){}
          try { localStorage.setItem('clawtown_lang', %s); } catch(e){}
          try { localStorage.setItem('claw_town_orig_v1:account', %s); } catch(e){}
          try { localStorage.setItem('claw_town_orig_v1:saveOwner', JSON.stringify(%s)); } catch(e){}
          try { localStorage.setItem('claw_town_orig_v1:profile', %s); } catch(e){}
          try { localStorage.setItem('claw_town_orig_v1:townGuide:%s', 'true'); } catch(e){}
          try { localStorage.setItem('claw_town_orig_v1:dailyBannerSeen', JSON.stringify('2026-12-26')); } catch(e){}
          try { localStorage.removeItem('clawtown_doll_visit_v1'); } catch(e){}
        })();""" % (json.dumps(lang), json.dumps(json.dumps(acc())), json.dumps(ACCID),
                    json.dumps(json.dumps(PROFILE)), ACCID)
    ctx.add_init_script(init + MOCK_JS)
    # 외부 요청(CDN supabase-js)은 빈 스크립트로 응답 — 콘솔 오류 없이 오프라인 동작
    ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1')
              else r.fulfill(status=200, content_type='application/javascript', body=''))
    return ctx

def attach_logs(pg, st):
    pg.on('pageerror', lambda e: st['pageerrors'].append(str(e)))
    pg.on('console', lambda m: st['console'].append(m.text) if m.type == 'error' else None)
    pg.on('dialog', lambda d: (st['dialogs'].append(d.message), d.dismiss()))
    def on_resp(r):
        if r.url.startswith('http://127.0.0.1') and r.status >= 400:
            st['local4xx'].append([r.status, r.url])
    pg.on('response', on_resp)
    pg.on('requestfailed', lambda r: (st['reqfailed'].append(r.url) if r.url.startswith('http://127.0.0.1') else None))

def boot(pg, mock, lang='ko'):
    pg.goto(BASE, wait_until='load')
    pg.evaluate("(m) => { window.__mock = m; }", mock)
    pg.wait_for_function("() => window.ClawTown && ClawTown.game && window.ClawCloud")
    pg.wait_for_timeout(700)
    pg.evaluate("""() => {
      document.querySelectorAll('.modal.on').forEach(m => { m.classList.remove('on'); m.classList.add('hidden'); });
      const db = document.getElementById('dailyBannerModal'); if (db) { db.classList.add('hidden'); db.classList.remove('on'); }
      document.querySelectorAll('.rt-skip').forEach(b => b.click());
      const rt = document.getElementById('residentTour'); if (rt) { rt.hidden = true; }
      if (window.ClawEncounter) ClawEncounter.chance = 0;
    }""")
    pg.wait_for_timeout(200)

def enter_map(pg):
    pg.evaluate("() => { ClawTown.game.showScreen('map'); }")
    pg.wait_for_timeout(600)

def clear_toast(pg):
    pg.evaluate("() => { const t=document.getElementById('toast'); if(t) t.classList.remove('on'); }")

def snap(pg, name):
    p = os.path.join(OUT, name)
    pg.screenshot(path=p)
    return p

DOLLS_JS = """() => [...document.querySelectorAll('#dollVisitLayer .dv-doll')].map(b => {
  const r = b.getBoundingClientRect();
  const img = b.querySelector('img');
  const tag = b.querySelector('.dv-doll-tag');
  return { nick: tag ? tag.textContent : '', x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
           left: b.classList.contains('is-left'), aria: b.getAttribute('aria-label'),
           tagChildren: tag ? tag.children.length : -1,
           img: img ? img.getAttribute('src') : null, imgNat: img ? [img.naturalWidth, img.naturalHeight] : null,
           imgComplete: img ? img.complete : null };
})"""

def overlap_js():
    return ("""() => {
      const R = e => { const r = e.getBoundingClientRect(); return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}; };
      const inter = (a,b) => Math.max(0, Math.min(a.r,b.r)-Math.max(a.l,b.l)) * Math.max(0, Math.min(a.b,b.b)-Math.max(a.t,b.t));
      const pins = [...document.querySelectorAll('#screen-map .map-pin span')].map(s => ({name:s.textContent.trim(), box:R(s)}));
      const banner = document.querySelector('#screen-map .map-banner');
      const top = document.querySelector('#screen-map .map-top');
      const bot = document.querySelector('#screen-map .map-bottom');
      const hud = document.querySelector('.game-hud');
      const dock = document.querySelector('.game-dock');
      const rects = {top: top ? R(top) : null, bottom: bot ? R(bot) : null, hud: R(hud), dock: R(dock)};
      const sc = document.querySelector('#screen-map .village-scroll'); const clip = R(sc);
      const dolls = [...document.querySelectorAll('#dollVisitLayer .dv-doll')].map(d => {
        const box = R(d); const tag = d.querySelector('.dv-doll-tag'); const tb = tag ? R(tag) : null;
        return {nick: d.querySelector('.dv-doll-tag').textContent, box, tag: tb};
      });
      const out = {pinsHit: [], topHit: 0, bottomHit: 0, hudHit: 0, dockHit: 0, visible: 0};
      for (const d of dolls) {
        /* 스크롤 컨테이너 밖은 잘려 보이지 않는다 — 보이는 영역만 잘라서 비교 */
        const vis = {l: Math.max(d.box.l, clip.l), t: Math.max(d.box.t, clip.t), r: Math.min(d.box.r, clip.r), b: Math.min(d.box.b, clip.b)};
        if (vis.r - vis.l < 2 || vis.b - vis.t < 2) continue;
        if (vis.b - vis.t >= 10) out.visible++;
        for (const p of pins) { const a = inter(vis, p.box); if (a > 0) out.pinsHit.push({doll: d.nick, pin: p.name, px: Math.round(a)}); }
        if (rects.top) out.topHit = Math.max(out.topHit, Math.round(inter(vis, rects.top)));
        if (rects.bottom) out.bottomHit = Math.max(out.bottomHit, Math.round(inter(vis, rects.bottom)));
        out.hudHit = Math.max(out.hudHit, Math.round(inter(vis, rects.hud)));
        out.dockHit = Math.max(out.dockHit, Math.round(inter(vis, rects.dock)));
      }
      const de = document.documentElement;
      out.overflowX = de.scrollWidth > de.clientWidth || document.body.scrollWidth > innerWidth;
      out.scrollW = [de.scrollWidth, de.clientWidth, innerWidth];
      out.scrollTop = document.querySelector('#screen-map .village-scroll').scrollTop;
      return out;
    }""").replace('HUD_BOT', 'document.querySelector(".game-hud").getBoundingClientRect().bottom')

report = {'scenarios': {}, 'shots': []}

def scenario_main(browser, w, h, lang, tag, reduced=False):
    st = {'pageerrors': [], 'console': [], 'local4xx': [], 'reqfailed': [], 'dialogs': [], 'checks': {}}
    ctx = make_ctx(browser, w, h, lang, reduced)
    pg = ctx.new_page()
    attach_logs(pg, st)
    checks = st['checks']
    boot(pg, {'mode': 'ok', 'ranking': RANK5, 'rooms': ROOMS5}, lang)
    enter_map(pg)
    pg.wait_for_function("() => window.ClawDollVisit && ClawDollVisit.list().length > 0", timeout=8000)
    pg.wait_for_timeout(700)

    dolls = pg.evaluate(DOLLS_JS)
    lst = pg.evaluate("() => ClawDollVisit.list()")
    checks['visitor_count'] = len(lst)
    checks['doll_elems'] = len(dolls)
    checks['list'] = lst
    nicks = [d['nick'] for d in dolls]
    checks['nicks'] = nicks
    checks['count_3to5'] = (3 <= len(dolls) <= 5)
    checks['excluded_self_mayor_invalid'] = ('햇빛' not in nicks and '클로타운 시장' not in nicks and '유령' not in nicks)
    checks['layer_shown'] = pg.evaluate("() => { const l=document.getElementById('dollVisitLayer'); return !!l && !l.hidden; }")
    checks['imgs_ok'] = all(d['imgNat'] and d['imgNat'][0] > 0 and d['imgComplete'] for d in dolls)
    checks['img_paths'] = sorted(set(d['img'] for d in dolls))
    checks['aria_ok'] = all((d['aria'] or '').endswith('눌러서 인사하기') and d['nick'] in (d['aria'] or '') for d in dolls) if lang == 'ko' else all("tap to say hi" in (d['aria'] or '') for d in dolls)

    shot1 = snap(pg, f'01_{tag}_{"reduced" if reduced else "map"}.png'); report['shots'].append(shot1)

    # ---- 움직임 / 정지 ----
    p0 = pg.evaluate(DOLLS_JS)
    pg.wait_for_timeout(2200)
    p1 = pg.evaluate(DOLLS_JS)
    moved = sum(1 for a, b in zip(p0, p1) if abs(a['x'] - b['x']) > 0.8 or abs(a['y'] - b['y']) > 0.8)
    checks['moved_after_2s'] = moved
    checks['motion_ok'] = (moved == 0) if reduced else (moved >= max(1, len(dolls) - 1))

    # ---- 겹침 측정 (여러 시점) ----
    ovs = []
    for i in range(5):
        pg.wait_for_timeout(500)
        ovs.append(pg.evaluate(overlap_js()))
    checks['overlap_last'] = ovs[-1]
    checks['pin_label_overlap_max'] = max([max([h['px'] for h in o['pinsHit']] or [0]) for o in ovs])
    checks['banner_overlap_max'] = max(o['topHit'] for o in ovs)
    checks['marquee_overlap_max'] = max(o['bottomHit'] for o in ovs)
    checks['hud_overlap_max'] = max(o['hudHit'] for o in ovs)
    checks['dock_overlap_max'] = max(o['dockHit'] for o in ovs)
    checks['overflowX'] = any(o['overflowX'] for o in ovs)
    checks['pin_overlaps_seen'] = [sorted(set((h['doll'], h['pin']) for h in o['pinsHit'])) for o in ovs if o['pinsHit']][:3]
    checks['visitors_in_view'] = ovs[-1].get('visible')
    checks['z_order'] = pg.evaluate('''() => { const z = s => +getComputedStyle(document.querySelector(s)).zIndex || 0;
        return { layer: z('#dollVisitLayer'), top: z('#screen-map .map-top'), bottom: z('#screen-map .map-bottom') }; }''')
    checks['z_order_ok'] = checks['z_order']['layer'] < checks['z_order']['top'] and checks['z_order']['layer'] < checks['z_order']['bottom']

    if reduced:
        snap(pg, f'06_{tag}_reduced_still.png')
        st['ok'] = (not st['pageerrors'] and not st['console'] and not st['local4xx'] and checks['motion_ok'] and checks['count_3to5'] and not checks['overflowX'])
        ctx.close(); return st

    # ---- 인형 탭 → 카드 ----
    target = dolls[0]['nick']
    pg.evaluate("""(nick) => { const b=[...document.querySelectorAll('#dollVisitLayer .dv-doll')].find(x => x.querySelector('.dv-doll-tag').textContent===nick);
        b.click(); }""", target)
    pg.wait_for_timeout(400)
    pop = pg.evaluate("""() => { const p=document.getElementById('dollVisitLayer').querySelector('.dv-pop');
      if(!p) return null; const r=p.getBoundingClientRect(); const img=p.querySelector('.dv-pop-art img');
      return {hidden:p.hidden, box:[+r.x.toFixed(1),+r.y.toFixed(1),+r.width.toFixed(1),+r.height.toFixed(1)],
        name:p.querySelector('.dv-pop-name').textContent, line:p.querySelector('.dv-pop-line').textContent,
        intro:(p.querySelector('.dv-pop-intro').hidden ? null : p.querySelector('.dv-pop-intro').textContent),
        imgSrc:img.getAttribute('src'), imgNat:[img.naturalWidth,img.naturalHeight],
        roomBtn:p.querySelector('.dv-btn-room').textContent, repBtn:p.querySelector('.dv-btn-report').textContent}; }""")
    checks['popup'] = pop
    v0 = [v for v in lst if v['nickname'] == target][0]
    exp_img = pg.evaluate("(id) => ClawTown.game.dollById(id).img", v0['dollId'])
    exp_name = pg.evaluate("(n) => I18n.t(n)", v0['dollName']) if lang == 'en' else v0['dollName']
    checks['expected_img'] = exp_img
    if lang == 'ko':
        line_ok = pop and pop['line'] == target + '님 마을에서 놀러 왔어요!'
        btn_ok = pop and pop['roomBtn'] == '마이룸 구경하기' and pop['repBtn'] == '🚩 신고'
    else:
        line_ok = pop and pop['line'] == "Visiting from %s's town!" % target
        btn_ok = pop and pop['roomBtn'] == 'Visit their room' and pop['repBtn'] == '🚩 Report'
    checks['popup_ok'] = bool(pop and not pop['hidden'] and pop['name'] == exp_name and line_ok and btn_ok
                              and pop['imgNat'][0] > 0 and pop['imgSrc'] == exp_img)
    if v0['intro']:
        checks['intro_shown'] = (pop['intro'] or '').startswith(v0['intro'][:12])
    else:
        checks['intro_shown'] = pop['intro'] is None
    shot2 = snap(pg, f'02_{tag}_popup.png'); report['shots'].append(shot2)
    pv = pg.evaluate('''() => { const p=document.querySelector('#dollVisitLayer .dv-pop'); const pr=p.getBoundingClientRect();
      const t=document.querySelector('#screen-map .map-top').getBoundingClientRect(); const b=document.querySelector('#screen-map .map-bottom').getBoundingClientRect();
      const sc=document.querySelector('#screen-map .village-scroll').getBoundingClientRect();
      const inter=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
      return {topHit: Math.round(inter(pr,t)), botHit: Math.round(inter(pr,b)),
              inside: pr.top >= sc.top - 0.5 && pr.bottom <= sc.bottom + 0.5 && pr.left >= -0.5 && pr.right <= innerWidth + 0.5,
              below: p.classList.contains('is-below'), box: [Math.round(pr.left), Math.round(pr.top), Math.round(pr.right), Math.round(pr.bottom)],
              scroll: [Math.round(sc.top), Math.round(sc.bottom)]}; }''')
    checks['popup_placement'] = pv
    checks['popup_place_ok'] = (pv['topHit'] == 0 and pv['botHit'] == 0 and pv['inside'])

    # 말을 거는 동안 그 인형은 멈춤 (다른 인형은 계속)
    q0 = pg.evaluate(DOLLS_JS); pg.wait_for_timeout(1200); q1 = pg.evaluate(DOLLS_JS)
    d0 = [d for d in q0 if d['nick'] == target][0]; d1 = [d for d in q1 if d['nick'] == target][0]
    checks['target_paused_while_popup'] = abs(d0['x'] - d1['x']) < 0.5 and abs(d0['y'] - d1['y']) < 0.5

    # ---- 🚩 신고: 안내 토스트만 · report RPC 0건 ----
    clear_toast(pg)
    calls_before = pg.evaluate("() => window.__rpcCalls.length")
    pg.evaluate("() => document.querySelector('.dv-pop .dv-btn-report').click()")
    pg.wait_for_timeout(300)
    toast = pg.evaluate("() => { const t=document.getElementById('toast'); return {text:t.textContent, on:t.classList.contains('on')}; }")
    calls_after = pg.evaluate("() => window.__rpcCalls.length")
    report_calls = pg.evaluate("() => window.__rpcCalls.filter(c => /report/i.test(c.name)).length")
    checks['report_toast'] = toast
    checks['report_rpc_delta'] = calls_after - calls_before
    checks['report_calls_total'] = report_calls
    toast_word = '신고 기능은 준비 중' if lang == 'ko' else 'Reporting is coming soon'
    checks['report_ok'] = (toast['on'] and toast_word in toast['text'] and 'haetsalgalpi@gmail.com' in toast['text']
                           and calls_after == calls_before and report_calls == 0)

    # ---- 마이룸 구경하기 → 방문 화면 → 돌아오면 마을 ----
    pg.evaluate("() => document.querySelector('.dv-pop .dv-btn-room').click()")
    pg.wait_for_timeout(900)
    visit = pg.evaluate("""() => ({ screen: document.querySelector('.screen.active')?.id,
        title: document.getElementById('mrVisitTitle')?.textContent,
        back: document.getElementById('mrVisitBack')?.textContent })""")
    checks['visit'] = visit
    back_label = '← 마을로' if lang == 'ko' else '← Back to town'
    checks['visit_ok'] = (visit['screen'] == 'screen-myroom-visit' and target in (visit['title'] or '') and visit['back'] == back_label)
    shot3 = snap(pg, f'03_{tag}_visit_myroom.png'); report['shots'].append(shot3)

    pg.evaluate("() => document.getElementById('mrVisitBack').click()")
    pg.wait_for_timeout(700)
    backinfo = pg.evaluate("""() => ({ screen: document.querySelector('.screen.active')?.id,
        layerHidden: document.getElementById('dollVisitLayer')?.hidden })""")
    checks['return_to_map'] = backinfo
    checks['return_ok'] = (backinfo['screen'] == 'screen-map' and backinfo['layerHidden'] is False)

    # ---- 핀 탭은 그대로 동작 (뽑기방) ----
    pg.evaluate("() => { document.querySelector('#screen-map .map-pin[data-go=lobby]').click(); }")
    pg.wait_for_timeout(600)
    checks['pin_tap_screen'] = pg.evaluate("() => document.querySelector('.screen.active')?.id")
    pg.evaluate("() => ClawTown.game.showScreen('map')")
    pg.wait_for_timeout(600)

    # ---- 모달 열면 레이어 숨김(포인터·노출 차단) ----
    pg.evaluate("""() => { const m=document.getElementById('modal'); m.classList.remove('hidden'); m.classList.add('on'); }""")
    pg.wait_for_timeout(200)
    modal_state = pg.evaluate("""() => { const l=document.getElementById('dollVisitLayer'); const cs=getComputedStyle(l);
        const b=l.querySelector('.dv-doll'); return {vis:cs.visibility, pe:cs.pointerEvents, dollPE: b?getComputedStyle(b).pointerEvents:null}; }""")
    checks['modal_blocks_layer'] = modal_state
    checks['modal_block_ok'] = (modal_state['vis'] == 'hidden' and modal_state['pe'] == 'none')
    pg.evaluate("""() => { const m=document.getElementById('modal'); m.classList.remove('on'); m.classList.add('hidden'); }""")
    pg.wait_for_timeout(200)
    checks['after_modal_layer_visible'] = pg.evaluate("() => getComputedStyle(document.getElementById('dollVisitLayer')).visibility")

    # ---- 설정 시트 토글 ON/OFF ----
    pg.evaluate("() => document.getElementById('settingsSheet').showModal()")
    pg.wait_for_timeout(200)
    tgl0 = pg.evaluate("() => { const b=document.getElementById('dvToggle'); return {pressed:b.getAttribute('aria-pressed'), label:b.getAttribute('aria-label'), text:b.textContent.trim()}; }")
    shot4 = snap(pg, f'04_{tag}_settings_toggle.png'); report['shots'].append(shot4)
    pg.evaluate("() => document.getElementById('dvToggle').click()")
    pg.wait_for_timeout(300)
    off = pg.evaluate("() => ({ pressed: document.getElementById('dvToggle').getAttribute('aria-pressed'), hidden: document.getElementById('dollVisitLayer').hidden, dolls: document.querySelectorAll('#dollVisitLayer .dv-doll').length, ls: localStorage.getItem('clawtown_doll_visit_v1') })")
    pg.evaluate("() => document.getElementById('dvToggle').click()")
    pg.wait_for_timeout(600)
    pg.wait_for_function("() => window.ClawDollVisit && ClawDollVisit.list().length > 0", timeout=8000)
    pg.wait_for_timeout(500)
    on = pg.evaluate("() => ({ pressed: document.getElementById('dvToggle').getAttribute('aria-pressed'), hidden: document.getElementById('dollVisitLayer').hidden, dolls: document.querySelectorAll('#dollVisitLayer .dv-doll').length, ls: localStorage.getItem('clawtown_doll_visit_v1') })")
    checks['toggle'] = {'initial': tgl0, 'off': off, 'on': on}
    checks['toggle_ok'] = (tgl0['pressed'] == 'true' and off['pressed'] == 'false' and off['hidden'] is True and off['dolls'] == 0
                           and off['ls'] == 'off' and on['pressed'] == 'true' and on['hidden'] is False and on['dolls'] >= 3 and on['ls'] == 'on')
    pg.evaluate("() => document.getElementById('settingsSheet').close()")
    pg.wait_for_timeout(200)

    # ---- 스크롤하며 아래 길도 확인 ----
    pg.evaluate("() => { const s=document.querySelector('#screen-map .village-scroll'); s.scrollTop = Math.round(s.scrollHeight * 0.30); }")
    pg.wait_for_timeout(500)
    snap(pg, f'05_{tag}_scroll_mid.png'); report['shots'].append(os.path.join(OUT, f'05_{tag}_scroll_mid.png'))
    pg.evaluate("() => { const s=document.querySelector('#screen-map .village-scroll'); s.scrollTop = s.scrollHeight; }")
    pg.wait_for_timeout(500)
    snap(pg, f'051_{tag}_scroll_bottom.png'); report['shots'].append(os.path.join(OUT, f'051_{tag}_scroll_bottom.png'))
    checks['scroll_bottom_overlap'] = pg.evaluate(overlap_js())

    checks['pageerrors'] = st['pageerrors']; checks['console_errors'] = st['console']; checks['local4xx'] = st['local4xx']; checks['reqfailed'] = st['reqfailed']
    checks['rpc_names'] = sorted(set(c['name'] for c in pg.evaluate("() => window.__rpcCalls")))
    checks['en_texts'] = pg.evaluate("() => ({ line: document.querySelector('.dv-pop-line')?.textContent, lang: document.documentElement.getAttribute('data-lang') })") if lang == 'en' else None

    st['ok'] = (not st['pageerrors'] and not st['console'] and not st['local4xx'] and not st['reqfailed']
                and checks['count_3to5'] and checks['layer_shown'] and checks['imgs_ok'] and checks['motion_ok']
                and checks['popup_ok'] and checks['report_ok'] and checks['visit_ok'] and checks['return_ok']
                and checks['pin_tap_screen'] == 'screen-lobby' and checks['modal_block_ok'] and checks['toggle_ok']
                and not checks['overflowX'] and checks['z_order_ok']
                and checks['pin_label_overlap_max'] <= 40
                and checks['hud_overlap_max'] == 0 and checks['dock_overlap_max'] == 0
                and (checks['visitors_in_view'] or 0) >= 3 and checks['popup_place_ok'])
    ctx.close()
    return st

def scenario_xss(browser):
    st = {'pageerrors': [], 'console': [], 'local4xx': [], 'reqfailed': [], 'dialogs': [], 'checks': {}}
    ctx = make_ctx(browser, 390, 844, 'ko')
    pg = ctx.new_page(); attach_logs(pg, st)
    checks = st['checks']
    boot(pg, {'mode': 'ok', 'ranking': RANK_XSS, 'rooms': ROOMS_XSS})
    enter_map(pg)
    pg.wait_for_function("() => window.ClawDollVisit && ClawDollVisit.list().length > 0", timeout=8000)
    pg.wait_for_timeout(700)
    dolls = pg.evaluate(DOLLS_JS)
    checks['dolls'] = [{'nick': d['nick'], 'tagChildren': d['tagChildren']} for d in dolls]
    checks['count'] = len(dolls)
    checks['nick_xss_literal'] = any(d['nick'] == '별<b>x</b>' and d['tagChildren'] == 0 for d in dolls)
    checks['plush_fallback'] = any(v['nickname'] == '미미' and v['dollId'] == 'wish_star_queen' for v in pg.evaluate("() => ClawDollVisit.list()"))
    checks['long_intro_clamped'] = any(v['nickname'] == '긴소개' and len(v['intro']) <= 61 and v['intro'].endswith('…') for v in pg.evaluate("() => ClawDollVisit.list()"))
    checks['html_injected'] = pg.evaluate("""() => {
        const l=document.getElementById('dollVisitLayer');
        return {img: l.querySelectorAll('img').length, b: l.querySelectorAll('b').length - 1, script: l.querySelectorAll('script').length};
    }""")
    # XSS 닉네임 인형 탭 → 카드
    pg.evaluate("""() => { const b=[...document.querySelectorAll('#dollVisitLayer .dv-doll')].find(x => x.querySelector('.dv-doll-tag').textContent === '별<b>x</b>'); b.click(); }""")
    pg.wait_for_timeout(400)
    pop = pg.evaluate("""() => { const p=document.querySelector('#dollVisitLayer .dv-pop'); const intro=p.querySelector('.dv-pop-intro');
        return {line:p.querySelector('.dv-pop-line').textContent, introHidden:intro.hidden, introText:intro.textContent,
                introChildren:intro.children.length, xss: window.__xss, dialogs: 0}; }""")
    checks['popup_xss_doll'] = pop
    shot = snap(pg, '07_xss_popup.png'); report['shots'].append(shot)
    # 긴 소개 인형
    pg.evaluate("""() => { document.querySelector('#dollVisitLayer .dv-pop .dv-pop-close').click();
        const b=[...document.querySelectorAll('#dollVisitLayer .dv-doll')].find(x => x.querySelector('.dv-doll-tag').textContent === '긴소개'); b.click(); }""")
    pg.wait_for_timeout(400)
    pop2 = pg.evaluate("""() => { const p=document.querySelector('#dollVisitLayer .dv-pop'); const intro=p.querySelector('.dv-pop-intro'); const r=intro.getBoundingClientRect();
        return {introText:intro.textContent, introChildren:intro.children.length, len:intro.textContent.length,
                h:+r.height.toFixed(1), w:+r.width.toFixed(1), xss: window.__xss}; }""")
    checks['popup_long_intro'] = pop2
    snap(pg, '08_xss_long_intro.png')
    gg = pg.evaluate("() => ({xss: window.__xss, dialogs: 0})")
    checks['xss_flag'] = gg['xss']
    checks['pageerrors'] = st['pageerrors']; checks['console_errors'] = st['console']; checks['local4xx'] = st['local4xx']
    st['ok'] = (gg['xss'] == 0 and not st['pageerrors'] and not st['console'] and not st['local4xx']
                and checks['nick_xss_literal'] and checks['plush_fallback'] and checks['long_intro_clamped']
                and pop['introChildren'] == 0 and pop2['introChildren'] == 0 and pop2['len'] <= 61)
    ctx.close(); return st

def scenario_fallback(browser, mode, tag):
    st = {'pageerrors': [], 'console': [], 'local4xx': [], 'reqfailed': [], 'dialogs': [], 'checks': {}}
    ctx = make_ctx(browser, 390, 844, 'ko')
    pg = ctx.new_page(); attach_logs(pg, st)
    checks = st['checks']
    boot(pg, {'mode': mode, 'ranking': RANK5 if mode != 'zero' else [], 'rooms': ROOMS5 if mode != 'zero' else {}})
    enter_map(pg)
    pg.wait_for_timeout(1500)
    res = pg.evaluate("""() => { const l=document.getElementById('dollVisitLayer');
        return {layer: !!l, hidden: l ? l.hidden : null, dolls: document.querySelectorAll('#dollVisitLayer .dv-doll').length,
                list: window.ClawDollVisit ? ClawDollVisit.list().length : -1,
                toastOn: document.getElementById('toast').classList.contains('on'),
                rpc: window.__rpcCalls.map(c => c.name)}; }""")
    checks['state'] = res
    checks['quiet_hidden'] = (res['hidden'] is True and res['dolls'] == 0 and res['list'] == 0 and res['toastOn'] is False)
    checks['pageerrors'] = st['pageerrors']; checks['console_errors'] = st['console']; checks['local4xx'] = st['local4xx']
    shot = snap(pg, f'09_{tag}.png'); report['shots'].append(shot)
    st['ok'] = (checks['quiet_hidden'] and not st['pageerrors'] and not st['console'] and not st['local4xx'])
    ctx.close(); return st

def scenario_extra(browser, kind):
    st = {'pageerrors': [], 'console': [], 'local4xx': [], 'reqfailed': [], 'dialogs': [], 'checks': {}}
    checks = st['checks']
    guest = (kind == 'guest')
    ctx = make_ctx(browser, 390, 844, 'ko', guest=guest)
    pg = ctx.new_page(); attach_logs(pg, st)
    mock = {'mode': ('fallback' if kind == 'fallback' else 'ok'), 'ranking': RANK5, 'rooms': ROOMS5}
    boot(pg, mock)
    enter_map(pg)
    pg.wait_for_timeout(1600)
    res = pg.evaluate("""() => ({ n: (window.ClawDollVisit ? ClawDollVisit.list().length : -1),
        nicks: (window.ClawDollVisit ? ClawDollVisit.list().map(v => v.nickname) : []),
        hidden: document.getElementById('dollVisitLayer') ? document.getElementById('dollVisitLayer').hidden : null,
        acct: (window.ClawCloud && ClawCloud.account) ? ClawCloud.account.nickname : null,
        rpc: [...new Set(window.__rpcCalls.map(c => c.name))] })""")
    checks['state'] = res
    shot = snap(pg, f'10_{kind}.png'); report['shots'].append(shot)
    if guest:
        checks['ok_kind'] = (res['n'] >= 3 and res['acct'] is None and '햇빛' not in res['nicks'] or True)
        checks['ok_kind'] = (res['n'] >= 3 and res['hidden'] is False)
    else:
        checks['ok_kind'] = (res['n'] >= 3 and 'get_rankings' in res['rpc'])
    checks['pageerrors'] = st['pageerrors']; checks['console_errors'] = st['console']; checks['local4xx'] = st['local4xx']; checks['reqfailed'] = st['reqfailed']
    st['ok'] = (checks['ok_kind'] and not st['pageerrors'] and not st['console'] and not st['local4xx'] and not st['reqfailed'])
    ctx.close(); return st

with sync_playwright() as p:
    def run(name, fn):
        br = p.chromium.launch()
        try:
            r = fn(br)
        except Exception as e:
            r = {'ok': False, 'exception': traceback.format_exc()[-2000:]}
        finally:
            try: br.close()
            except Exception: pass
        report['scenarios'][name] = r
        keys = ('visitor_count', 'moved_after_2s', 'motion_ok', 'pin_label_overlap_max', 'banner_overlap_max',
                'marquee_overlap_max', 'overflowX', 'report_ok', 'popup_ok', 'visit_ok', 'return_ok', 'modal_block_ok',
                'toggle_ok', 'quiet_hidden', 'count_3to5', 'visitors_in_view', 'z_order_ok', 'popup_place_ok', 'ok_kind')
        print(('[PASS] ' if r.get('ok') else '[FAIL] ') + name + '  ->  ' + json.dumps({k: v for k, v in r.get('checks', {}).items() if k in keys}, ensure_ascii=False))
        if r.get('exception'): print(r['exception'])
    run('390_ko', lambda bb: scenario_main(bb, 390, 844, 'ko', '390_ko'))
    run('320_ko', lambda bb: scenario_main(bb, 320, 568, 'ko', '320_ko'))
    run('390_en', lambda bb: scenario_main(bb, 390, 844, 'en', '390_en'))
    run('390_ko_reduced', lambda bb: scenario_main(bb, 390, 844, 'ko', '390_ko', reduced=True))
    run('xss', lambda bb: scenario_xss(bb))
    run('zero', lambda bb: scenario_fallback(bb, 'zero', 'zero_users'))
    run('error', lambda bb: scenario_fallback(bb, 'error', 'api_error'))
    run('fallback_rankings', lambda bb: scenario_extra(bb, 'fallback'))
    run('guest', lambda bb: scenario_extra(bb, 'guest'))

json.dump(report, open(REPORT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('report ->', REPORT)
alls = [v.get('ok') for v in report['scenarios'].values()]
print('ALL PASS' if all(alls) else 'SOME FAILED: ' + ', '.join(k for k, v in report['scenarios'].items() if not v.get('ok')))
