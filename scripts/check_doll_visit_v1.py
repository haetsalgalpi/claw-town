# -*- coding: utf-8 -*-
"""🐾 단짝 인형 마실 V1 — 로컬 Playwright 검증 (모의 Supabase 응답 · 운영 DB 미호출)

usage: python3 scripts/check_doll_visit_v1.py
  · 로컬 정적 서버로 index.html 을 열고 window.supabase 를 모의 객체로 바꿔 끼워 실행한다.
  · 390×844 / 320×568 · KO/EN · reduced-motion · XSS(+이모지 60자·방향 제어문자) · 0명/오류 폴백 · 신고 RPC 0건 · 토글.
  · 보완: 건물 핀(.map-pin 박스)·이름표(span) 겹침 실측 · 랭킹 행은 있으나 유효 후보 0 폴백 ·
    타임아웃(룸 응답/이미지 매달림) · :has() 제거 상태 .dv-obscured 토글 · cqw 미지원 폴백 CSS · 봄·여름·가을 배경.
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

# XSS · 긴 소개 · 진열장 폴백 · 이모지 60자 경계 · 방향 제어문자 시나리오
RANK_XSS = [
    {'rank': 1, 'nickname': '래츠', 'level': 36},
    {'rank': 2, 'nickname': '별<b>x</b>', 'level': 20},            # 닉네임에 태그
    {'rank': 3, 'nickname': '미미', 'level': 15},                   # partner 없음 → 진열장 인형 폴백
    {'rank': 5, 'nickname': '긴소개', 'level': 12},
    {'rank': 6, 'nickname': '이모지', 'level': 11},                 # 이모지 60코드포인트 경계 + 방향 제어문자
]
LONG_INTRO = '아주 긴 소개 ' + ('가나다라마바사 ' * 12) + '<img src=x onerror="window.__xss=1">'
EMOJI_INTRO = ('\U0001F600' * 60) + '가나다' + '\u202E' + 'evil' + '\u2066' + 'x' + '\u2069' + '\u200F' + '\u202A' + '\u202C'
ROOMS_XSS = {
    '래츠': room('래츠', partner='wish_star_bunny', intro='별을 모으는 토끼와 살아요 <img src=x onerror="window.__xss=1">'),
    '별<b>x</b>': room('별<b>x</b>', partner='xmas_penguin', intro='<b>굵게</b><script>window.__xss=1</script>'),
    '미미': room('미미', partner=None, plush={'main_display': [None, 'wish_star_queen'], 'special_display': []}),
    '이혠': room('이혠', partner='mainecoon'),
    '긴소개': room('긴소개', partner='siamese', intro=LONG_INTRO),
    '이모지': room('이모지', partner='xmas_penguin', intro=EMOJI_INTRO),
    '햇빛': room('햇빛'),
}

# 랭킹 행은 있지만 본인·운영자·긴 닉네임 필터 뒤 유효 후보가 0명인 경우 → get_rankings 폴백 검증
RANK_VALID0 = [
    {'rank': 1, 'nickname': '햇빛', 'level': 33},                                              # 본인
    {'rank': 2, 'nickname': '클로타운 시장', 'level': 50},                                      # 운영자
    {'rank': 3, 'nickname': '가' * 25, 'level': 5},                                               # 24자 초과 → 필터
]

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
        const rows = (M.mode === 'fallback') ? (M.ranking || []) : (M.mode === 'valid0' ? (M.rankings || []) : []);
        return { data: { ok: true, dex: rows, coins: [], likes: [], dolls: [], alba: [], potato: [], mine: [], awaken: [] }, error: null };
      }
      if (name === 'get_public_myroom') {
        if (M.mode === 'error') return { data: null, error: { message: 'mock down' } };
        if (M.mode === 'hang_room') return new Promise(() => {});   /* 응답이 매달린 상황 */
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

def boot(pg, mock, lang='ko', url=None):
    pg.goto(url or BASE, wait_until='load')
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
      const pinEls = [...document.querySelectorAll('#screen-map .map-pin')];
      const pins = pinEls.map(p => ({name:(p.querySelector('span')||p).textContent.trim(), box:R(p.querySelector('span')||p)}));
      const pinBoxes = pinEls.map(p => ({name:(p.querySelector('span')||p).textContent.trim(), box:R(p)}));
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
      const out = {pinsHit: [], pinBoxHit: [], topHit: 0, bottomHit: 0, hudHit: 0, dockHit: 0, visible: 0, pinBoxes: pinBoxes.length};
      for (const d of dolls) {
        /* 핀 버튼 박스 · 이름표 겹침은 화면 밖(스크롤 위·아래) 인형도 전부 포함해 버튼 박스 전체로 잰다 */
        for (const p of pins) { const a = inter(d.box, p.box); if (a > 0) out.pinsHit.push({doll: d.nick, pin: p.name, px: Math.round(a)}); }
        for (const p of pinBoxes) { const a = inter(d.box, p.box); if (a > 0) out.pinBoxHit.push({doll: d.nick, pin: p.name, px: Math.round(a)}); }
        /* 스크롤 컨테이너 밖은 잘려 보이지 않는다 — 보이는 영역만 잘라서 비교 */
        const vis = {l: Math.max(d.box.l, clip.l), t: Math.max(d.box.t, clip.t), r: Math.min(d.box.r, clip.r), b: Math.min(d.box.b, clip.b)};
        if (vis.r - vis.l < 2 || vis.b - vis.t < 2) continue;
        if (vis.b - vis.t >= 10) out.visible++;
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
    }""")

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
    checks['pin_box_overlap_max'] = max([max([h['px'] for h in o['pinBoxHit']] or [0]) for o in ovs])
    checks['pin_box_hit_seen'] = [o['pinBoxHit'] for o in ovs if o['pinBoxHit']][:3]
    checks['pin_boxes_checked'] = ovs[-1].get('pinBoxes')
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

    # ---- 모달 열면 레이어 숨김(포인터·노출 차단) — :has() CSS + JS .dv-obscured 클래스 둘 다 ----
    pg.evaluate("""() => { const m=document.getElementById('modal'); m.classList.remove('hidden'); m.classList.add('on'); }""")
    pg.wait_for_timeout(200)
    modal_state = pg.evaluate("""() => { const l=document.getElementById('dollVisitLayer'); const cs=getComputedStyle(l);
        const b=l.querySelector('.dv-doll'); return {vis:cs.visibility, pe:cs.pointerEvents, dollPE: b?getComputedStyle(b).pointerEvents:null,
        obsc:l.classList.contains('dv-obscured'), api:ClawDollVisit.isObscured()}; }""")
    checks['modal_blocks_layer'] = modal_state
    checks['modal_block_ok'] = (modal_state['vis'] == 'hidden' and modal_state['pe'] == 'none' and modal_state['obsc'] is True and modal_state['api'] is True)
    pg.evaluate("""() => { const m=document.getElementById('modal'); m.classList.remove('on'); m.classList.add('hidden'); }""")
    pg.wait_for_timeout(200)
    checks['after_modal_layer_visible'] = pg.evaluate("() => ({ vis: getComputedStyle(document.getElementById('dollVisitLayer')).visibility, obsc: document.getElementById('dollVisitLayer').classList.contains('dv-obscured') })")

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
                and checks['after_modal_layer_visible']['vis'] == 'visible' and checks['after_modal_layer_visible']['obsc'] is False
                and not checks['overflowX'] and checks['z_order_ok']
                and checks['pin_label_overlap_max'] == 0 and checks['pin_box_overlap_max'] == 0
                and checks['hud_overlap_max'] == 0 and checks['dock_overlap_max'] == 0
                and (checks['visitors_in_view'] or 0) >= 3 and checks['popup_place_ok'])
    ctx.close()
    return st

def scroll_to_doll(pg, nick):
    """해당 닉네임 인형이 보이도록 마을 스크롤을 옮긴다(스크린샷·탭 보조)"""
    pg.evaluate("""(nick) => {
        const b=[...document.querySelectorAll('#dollVisitLayer .dv-doll')].find(x => x.querySelector('.dv-doll-tag').textContent === nick);
        const sc=document.querySelector('#screen-map .village-scroll');
        const ar=document.querySelector('#screen-map .atlas').getBoundingClientRect();
        const br=b.getBoundingClientRect();
        const mid = (br.top + br.bottom) / 2 - ar.top + sc.scrollTop;
        sc.scrollTop = Math.max(0, Math.round(mid - sc.clientHeight / 2));
    }""", nick)
    pg.wait_for_timeout(250)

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
    checks['nicks'] = [d['nick'] for d in dolls]
    checks['nick_xss_literal'] = any(d['nick'] == '별<b>x</b>' and d['tagChildren'] == 0 for d in dolls)
    checks['plush_fallback'] = any(v['nickname'] == '미미' and v['dollId'] == 'wish_star_queen' for v in pg.evaluate("() => ClawDollVisit.list()"))
    vl = pg.evaluate("() => ClawDollVisit.list()")
    checks['long_intro_clamped'] = any(v['nickname'] == '긴소개' and len(v['intro']) <= 61 and v['intro'].endswith('…') for v in vl)
    # 이모지 60코드포인트 경계 · 방향 제어문자 제거
    emo = [v for v in vl if v['nickname'] == '이모지']
    emo_intro = emo[0]['intro'] if emo else ''
    checks['emoji_intro'] = emo_intro
    checks['emoji_cp_len'] = len(emo_intro)
    checks['emoji_boundary_ok'] = (len(emo_intro) == 61 and emo_intro.endswith('…')
        and all(not (0xD800 <= ord(c) <= 0xDFFF) for c in emo_intro))
    checks['bidi_stripped'] = (not any(ch in emo_intro for ch in '\u061c\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069'))
    checks['html_injected'] = pg.evaluate("""() => {
        const l=document.getElementById('dollVisitLayer');
        return {img: l.querySelectorAll('img').length, b: l.querySelectorAll('b').length - 1, script: l.querySelectorAll('script').length};
    }""")
    # XSS 닉네임 인형 탭 → 카드
    scroll_to_doll(pg, '별<b>x</b>')
    pg.evaluate("""() => { const b=[...document.querySelectorAll('#dollVisitLayer .dv-doll')].find(x => x.querySelector('.dv-doll-tag').textContent === '별<b>x</b>'); b.click(); }""")
    pg.wait_for_timeout(400)
    pop = pg.evaluate("""() => { const p=document.querySelector('#dollVisitLayer .dv-pop'); const intro=p.querySelector('.dv-pop-intro');
        return {line:p.querySelector('.dv-pop-line').textContent, introHidden:intro.hidden, introText:intro.textContent,
                introChildren:intro.children.length, xss: window.__xss, dialogs: 0}; }""")
    checks['popup_xss_doll'] = pop
    shot = snap(pg, '07_xss_popup.png'); report['shots'].append(shot)
    # 긴 소개 인형
    scroll_to_doll(pg, '긴소개')
    pg.evaluate("""() => { document.querySelector('#dollVisitLayer .dv-pop .dv-pop-close').click();
        const b=[...document.querySelectorAll('#dollVisitLayer .dv-doll')].find(x => x.querySelector('.dv-doll-tag').textContent === '긴소개'); b.click(); }""")
    pg.wait_for_timeout(400)
    pop2 = pg.evaluate("""() => { const p=document.querySelector('#dollVisitLayer .dv-pop'); const intro=p.querySelector('.dv-pop-intro'); const r=intro.getBoundingClientRect();
        return {introText:intro.textContent, introChildren:intro.children.length, len:intro.textContent.length,
                cpLen:Array.from(intro.textContent).length,
                h:+r.height.toFixed(1), w:+r.width.toFixed(1), xss: window.__xss}; }""")
    checks['popup_long_intro'] = pop2
    snap(pg, '08_xss_long_intro.png')
    # 이모지 + 방향 제어문자 인형 카드
    scroll_to_doll(pg, '이모지')
    pg.evaluate("""() => { document.querySelector('#dollVisitLayer .dv-pop .dv-pop-close').click();
        const b=[...document.querySelectorAll('#dollVisitLayer .dv-doll')].find(x => x.querySelector('.dv-doll-tag').textContent === '이모지'); b.click(); }""")
    pg.wait_for_timeout(400)
    pop3 = pg.evaluate("""() => { const p=document.querySelector('#dollVisitLayer .dv-pop'); const intro=p.querySelector('.dv-pop-intro');
        const t=intro.textContent; return {introText:t, cpLen:Array.from(t).length, children:intro.children.length,
          lone:Array.from(t).some(ch => { const c=ch.codePointAt(0); return c>=0xD800 && c<=0xDFFF; }), xss: window.__xss}; }""")
    checks['popup_emoji_intro'] = pop3
    shot = snap(pg, '081_xss_emoji_intro.png'); report['shots'].append(shot)
    gg = pg.evaluate("() => ({xss: window.__xss, dialogs: 0})")
    checks['xss_flag'] = gg['xss']
    checks['pageerrors'] = st['pageerrors']; checks['console_errors'] = st['console']; checks['local4xx'] = st['local4xx']
    st['ok'] = (gg['xss'] == 0 and not st['pageerrors'] and not st['console'] and not st['local4xx']
                and checks['nick_xss_literal'] and checks['plush_fallback'] and checks['long_intro_clamped']
                and checks['emoji_boundary_ok'] and checks['bidi_stripped']
                and pop['introChildren'] == 0 and pop2['introChildren'] == 0 and pop2['cpLen'] <= 61
                and pop3['children'] == 0 and pop3['cpLen'] <= 61 and pop3['lone'] is False)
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
    if kind == 'fallback':
        mock = {'mode': 'fallback', 'ranking': RANK5, 'rooms': ROOMS5}
    elif kind == 'valid0':
        # get_level_ranking 은 행을 주지만 본인·운영자·긴 닉네임 필터 뒤 유효 후보 0명 → get_rankings 폴백
        mock = {'mode': 'valid0', 'ranking': RANK_VALID0, 'rankings': RANK5, 'rooms': ROOMS5}
    else:
        mock = {'mode': 'ok', 'ranking': RANK5, 'rooms': ROOMS5}
    boot(pg, mock)
    enter_map(pg)
    pg.wait_for_timeout(1600)
    res = pg.evaluate("""() => ({ n: (window.ClawDollVisit ? ClawDollVisit.list().length : -1),
        nicks: (window.ClawDollVisit ? ClawDollVisit.list().map(v => v.nickname) : []),
        hidden: document.getElementById('dollVisitLayer') ? document.getElementById('dollVisitLayer').hidden : null,
        acct: (window.ClawCloud && ClawCloud.account) ? ClawCloud.account.nickname : null,
        rpc: [...new Set(window.__rpcCalls.map(c => c.name))],
        rank_calls: window.__rpcCalls.filter(c => c.name === 'get_rankings').length })""")
    checks['state'] = res
    shot = snap(pg, f'10_{kind}.png'); report['shots'].append(shot)
    if guest:
        checks['ok_kind'] = (res['n'] >= 3 and res['acct'] is None and res['hidden'] is False)
    elif kind == 'valid0':
        checks['ok_kind'] = (res['n'] >= 3 and 'get_rankings' in res['rpc'] and res['hidden'] is False
                             and '햇빛' not in res['nicks'] and '클로타운 시장' not in res['nicks']
                             and all(len(x) <= 24 for x in res['nicks']))
    else:
        checks['ok_kind'] = (res['n'] >= 3 and 'get_rankings' in res['rpc'])
    checks['pageerrors'] = st['pageerrors']; checks['console_errors'] = st['console']; checks['local4xx'] = st['local4xx']; checks['reqfailed'] = st['reqfailed']
    st['ok'] = (checks['ok_kind'] and not st['pageerrors'] and not st['console'] and not st['local4xx'] and not st['reqfailed'])
    ctx.close(); return st

def scenario_timeout(browser):
    """get_public_myroom 응답 매달림 · 인형 이미지 로드 매달림 → 4.5초 타임아웃으로 refresh 가 끝나고 loading 이 풀린다"""
    out = {'checks': {}, 'pageerrors': [], 'console': [], 'local4xx': []}
    checks = out['checks']
    # ---- A. 룸 응답 매달림 ----
    st = {'pageerrors': [], 'console': [], 'local4xx': [], 'reqfailed': [], 'dialogs': [], 'checks': {}}
    ctx = make_ctx(browser, 390, 844, 'ko')
    pg = ctx.new_page(); attach_logs(pg, st)
    boot(pg, {'mode': 'hang_room', 'ranking': RANK5, 'rooms': ROOMS5})
    pg.evaluate("() => { ClawTown.game.showScreen('map'); }")
    t0 = time.time()
    n1 = pg.evaluate("() => ClawDollVisit.refresh().then(list => list.length)")
    dt_room = round(time.time() - t0, 2)
    s1 = pg.evaluate("""() => ({ hidden: document.getElementById('dollVisitLayer').hidden,
        dolls: document.querySelectorAll('#dollVisitLayer .dv-doll').length, toast: document.getElementById('toast').classList.contains('on') })""")
    checks['room_hang_resolve_s'] = dt_room
    checks['room_hang'] = {'n': n1, **s1}
    # 매달림 해제(정상 응답) → 다음 refresh 는 새 요청으로 정상 동작(loading stuck 아님)
    pg.evaluate("() => { window.__mock.mode = 'ok'; }")
    t1 = time.time()
    n2 = pg.evaluate("() => ClawDollVisit.refresh().then(list => list.length)")
    checks['room_hang_then_ok_s'] = round(time.time() - t1, 2)
    checks['room_hang_then_ok_n'] = n2
    checks['room_timeout_ok'] = (3.8 <= dt_room <= 8.0 and n1 == 0 and s1['hidden'] is True and s1['dolls'] == 0
                                 and s1['toast'] is False and n2 >= 3 and checks['room_hang_then_ok_s'] < 4.0)
    out['pageerrors'] += st['pageerrors']; out['console'] += st['console']; out['local4xx'] += st['local4xx']
    ctx.close()
    # ---- B. 인형 이미지 로드 매달림 ----
    # (게임이 부팅 때 인형 이미지를 전부 미리 불러 둬서 네트워크 지연이 아니라 Image 로드 이벤트를 매단다)
    st2 = {'pageerrors': [], 'console': [], 'local4xx': [], 'reqfailed': [], 'dialogs': [], 'checks': {}}
    ctx2 = make_ctx(browser, 390, 844, 'ko')
    pg2 = ctx2.new_page(); attach_logs(pg2, st2)
    boot(pg2, {'mode': 'ok', 'ranking': RANK5, 'rooms': ROOMS5})
    pg2.evaluate("""() => {
        window.__RealImage = window.Image;
        window.__imgCalls = 0;
        window.Image = function(){
          window.__imgCalls++;
          const o = { naturalWidth: 1, naturalHeight: 1, onload: null, onerror: null, complete: false };
          Object.defineProperty(o, 'src', { get(){ return o.__src || ''; }, set(v){ o.__src = v; } });
          return o;   /* onload 를 영영 부르지 않는다 — 로드가 매달린 이미지 */
        };
    }""")
    pg2.evaluate("() => { ClawTown.game.showScreen('map'); }")
    t2 = time.time()
    m1 = pg2.evaluate("() => ClawDollVisit.refresh().then(list => list.length)")
    dt_img = round(time.time() - t2, 2)
    checks['img_objects_created'] = pg2.evaluate("() => window.__imgCalls")
    s2 = pg2.evaluate("""() => ({ hidden: document.getElementById('dollVisitLayer').hidden,
        dolls: document.querySelectorAll('#dollVisitLayer .dv-doll').length, toast: document.getElementById('toast').classList.contains('on') })""")
    checks['img_hang_resolve_s'] = dt_img
    checks['img_hang'] = {'n': m1, **s2}
    # Image 복구 후 정상 후보로 refresh → 빨리 채워지면 loading 이 풀리고 다음 재진입도 되는 것
    pg2.evaluate("() => { window.Image = window.__RealImage; window.__mock.mode = 'ok'; }")
    t3 = time.time()
    m2 = pg2.evaluate("() => ClawDollVisit.refresh().then(list => list.length)")
    checks['img_hang_then_ok_s'] = round(time.time() - t3, 2)
    checks['img_hang_then_ok_n'] = m2
    checks['img_timeout_ok'] = (checks['img_objects_created'] >= 1 and 3.8 <= dt_img <= 8.0 and m1 == 0
                                and s2['hidden'] is True and s2['dolls'] == 0 and s2['toast'] is False
                                and m2 >= 3 and checks['img_hang_then_ok_s'] < 4.0)
    out['pageerrors'] += st2['pageerrors']; out['console'] += st2['console']; out['local4xx'] += st2['local4xx']
    ctx2.close()
    out['ok'] = (checks['room_timeout_ok'] and checks['img_timeout_ok']
                 and not out['pageerrors'] and not out['console'] and not out['local4xx'])
    return out

def scenario_no_has(browser):
    """스타일시트에서 body:has(...) 차단 규칙을 지운 채(:has() 미지원 WebView 와 같음) .dv-obscured 토글만으로 가려지는지"""
    st = {'pageerrors': [], 'console': [], 'local4xx': [], 'reqfailed': [], 'dialogs': [], 'checks': {}}
    checks = st['checks']
    ctx = make_ctx(browser, 390, 844, 'ko')
    pg = ctx.new_page(); attach_logs(pg, st)
    boot(pg, {'mode': 'ok', 'ranking': RANK5, 'rooms': ROOMS5})
    enter_map(pg)
    pg.wait_for_function("() => window.ClawDollVisit && ClawDollVisit.list().length > 0", timeout=8000)
    pg.wait_for_timeout(600)
    # 카드 요소를 한 번 만들어 둔다(열었다가 닫기) — 뒤에서 "가려진 동안 클릭해도 안 열리는지"를 보려고
    pg.evaluate("() => { document.querySelector('#dollVisitLayer .dv-doll').click(); }")
    pg.wait_for_timeout(250)
    pg.evaluate("() => { const c=document.querySelector('#dollVisitLayer .dv-pop-close'); if (c) c.click(); }")
    pg.wait_for_timeout(150)
    rm = pg.evaluate("""() => {
        let removed = 0, remain = 0;
        for (const sh of [...document.styleSheets]) {
          let rs; try { rs = sh.cssRules; } catch(e){ continue; }
          if (!rs) continue;
          for (let i = rs.length - 1; i >= 0; i--) {
            const sel = rs[i].selectorText || '';
            if (sel.indexOf(':has(') >= 0 && sel.indexOf('.dv-layer') >= 0) { sh.deleteRule(i); removed++; }
          }
        }
        for (const sh of [...document.styleSheets]) {
          let rs; try { rs = sh.cssRules; } catch(e){ continue; }
          if (!rs) continue;
          for (const r of rs) { const sel = r.selectorText || ''; if (sel.indexOf(':has(') >= 0 && sel.indexOf('.dv-layer') >= 0) remain++; }
        }
        return { removed, remain };
    }""")
    checks['has_rules_removed'] = rm
    wait_overlay = "() => new Promise(r => setTimeout(r, 120))"
    base = pg.evaluate("() => ({ vis: getComputedStyle(document.getElementById('dollVisitLayer')).visibility, obsc: ClawDollVisit.isObscured() })")
    checks['base'] = base
    # 1) .modal.on
    pg.evaluate("() => { const m=document.getElementById('modal'); m.classList.remove('hidden'); m.classList.add('on'); }")
    pg.wait_for_timeout(200)
    s1 = pg.evaluate("""() => { const l=document.getElementById('dollVisitLayer'); const cs=getComputedStyle(l);
        return { vis:cs.visibility, pe:cs.pointerEvents, obsc:l.classList.contains('dv-obscured'), api:ClawDollVisit.isObscured() }; }""")
    pg.evaluate("() => { const b=document.querySelector('#dollVisitLayer .dv-doll'); b.click(); }")
    pg.wait_for_timeout(200)
    s1b = pg.evaluate("() => { const p=document.getElementById('dollVisitLayer').querySelector('.dv-pop'); return { popHidden: p ? p.hidden : null }; }")
    checks['modal'] = {**s1, **s1b}
    pg.evaluate("() => { const m=document.getElementById('modal'); m.classList.remove('on'); m.classList.add('hidden'); }")
    pg.wait_for_timeout(200)
    s2 = pg.evaluate("() => ({ vis: getComputedStyle(document.getElementById('dollVisitLayer')).visibility, obsc: ClawDollVisit.isObscured() })")
    checks['after_modal'] = s2
    # 2) dialog[open]
    pg.evaluate("() => document.getElementById('settingsSheet').showModal()")
    pg.wait_for_timeout(200)
    s3 = pg.evaluate("() => ({ obsc: ClawDollVisit.isObscured(), vis: getComputedStyle(document.getElementById('dollVisitLayer')).visibility })")
    checks['dialog'] = s3
    pg.evaluate("() => document.getElementById('settingsSheet').close()")
    pg.wait_for_timeout(200)
    s4 = pg.evaluate("() => ({ obsc: ClawDollVisit.isObscured(), vis: getComputedStyle(document.getElementById('dollVisitLayer')).visibility })")
    checks['after_dialog'] = s4
    # 3) #residentTour
    pg.evaluate("() => { const rt=document.getElementById('residentTour'); rt.hidden=false; rt.style.display='block'; }")
    pg.wait_for_timeout(200)
    s5 = pg.evaluate("() => ({ obsc: ClawDollVisit.isObscured(), vis: getComputedStyle(document.getElementById('dollVisitLayer')).visibility })")
    checks['tour'] = s5
    pg.evaluate("() => { const rt=document.getElementById('residentTour'); rt.hidden=true; rt.style.display=''; }")
    pg.wait_for_timeout(200)
    s6 = pg.evaluate("() => ({ obsc: ClawDollVisit.isObscured(), vis: getComputedStyle(document.getElementById('dollVisitLayer')).visibility })")
    checks['after_tour'] = s6
    shot = snap(pg, '12_no_has_after.png'); report['shots'].append(shot)
    checks['pageerrors'] = st['pageerrors']; checks['console_errors'] = st['console']; checks['local4xx'] = st['local4xx']
    st['ok'] = (rm['removed'] >= 1 and rm['remain'] == 0 and base['vis'] == 'visible' and base['obsc'] is False
                and s1['vis'] == 'hidden' and s1['pe'] == 'none' and s1['obsc'] is True and s1['api'] is True
                and s1b['popHidden'] is True
                and s2['vis'] == 'visible' and s2['obsc'] is False
                and s3['obsc'] is True and s3['vis'] == 'hidden'
                and s4['obsc'] is False and s4['vis'] == 'visible'
                and s5['obsc'] is True and s5['vis'] == 'hidden'
                and s6['obsc'] is False and s6['vis'] == 'visible'
                and not st['pageerrors'] and not st['console'] and not st['local4xx'])
    ctx.close(); return st

def scenario_season(browser, season, w=390, h=844, tag=None):
    """봄·여름·가을 배경에서도 레인·핀 겹침 0 인지 실측 (?season= 검증 훅 사용)"""
    tag = tag or f'{w}_{season}'
    st = {'pageerrors': [], 'console': [], 'local4xx': [], 'reqfailed': [], 'dialogs': [], 'checks': {}}
    checks = st['checks']
    ctx = make_ctx(browser, w, h, 'ko')
    pg = ctx.new_page(); attach_logs(pg, st)
    boot(pg, {'mode': 'ok', 'ranking': RANK5, 'rooms': ROOMS5}, url=BASE + '?season=' + season)
    enter_map(pg)
    pg.wait_for_function("() => window.ClawDollVisit && ClawDollVisit.list().length > 0", timeout=8000)
    pg.wait_for_timeout(700)
    info = pg.evaluate(r"""() => { const de=document.documentElement;
        const bgDay=getComputedStyle(document.querySelector('.village-day')).backgroundImage;
        return { season: de.dataset.season, bgDay, n: ClawDollVisit.list().length,
                 file: (bgDay.match(/seasons\/(day-[a-z]+)\.webp/)||[])[1] || null }; }""")
    checks['season_info'] = {k: v for k, v in info.items() if k != 'bgDay'}
    checks['bg_ok'] = (info['season'] == season and info['file'] == f'day-{season}' and info['n'] >= 3)
    ovs = []
    for i in range(5):
        pg.wait_for_timeout(500)
        ovs.append(pg.evaluate(overlap_js()))
    checks['pin_label_overlap_max'] = max([max([h['px'] for h in o['pinsHit']] or [0]) for o in ovs])
    checks['pin_box_overlap_max'] = max([max([h['px'] for h in o['pinBoxHit']] or [0]) for o in ovs])
    checks['overflowX'] = any(o['overflowX'] for o in ovs)
    shot = snap(pg, f'11_{tag}_map.png'); report['shots'].append(shot)
    pg.evaluate("() => { const s=document.querySelector('#screen-map .village-scroll'); s.scrollTop = Math.round(s.scrollHeight * 0.30); }")
    pg.wait_for_timeout(400)
    report['shots'].append(snap(pg, f'111_{tag}_mid.png'))
    pg.evaluate("() => { const s=document.querySelector('#screen-map .village-scroll'); s.scrollTop = Math.round(s.scrollHeight * 0.62); }")
    pg.wait_for_timeout(400)
    report['shots'].append(snap(pg, f'112_{tag}_low.png'))
    checks['pageerrors'] = st['pageerrors']; checks['console_errors'] = st['console']; checks['local4xx'] = st['local4xx']
    st['ok'] = (checks['bg_ok'] and checks['pin_label_overlap_max'] == 0 and checks['pin_box_overlap_max'] == 0
                and not checks['overflowX'] and not st['pageerrors'] and not st['console'] and not st['local4xx'])
    ctx.close(); return st

def scenario_cq_fallback(browser):
    """@supports not (width:1cqw) 폴백 블록을 강제로 켜서 cqw 와 같은 크기가 나오는지 비교"""
    st = {'pageerrors': [], 'console': [], 'local4xx': [], 'reqfailed': [], 'dialogs': [], 'checks': {}}
    checks = st['checks']
    ctx = make_ctx(browser, 390, 844, 'ko')
    pg = ctx.new_page(); attach_logs(pg, st)
    boot(pg, {'mode': 'ok', 'ranking': RANK5, 'rooms': ROOMS5})
    enter_map(pg)
    pg.wait_for_function("() => window.ClawDollVisit && ClawDollVisit.list().length > 0", timeout=8000)
    pg.wait_for_timeout(600)
    pg.evaluate("() => { document.querySelector('#dollVisitLayer .dv-doll').click(); }")
    pg.wait_for_timeout(350)
    MEASURE = """() => {
        const atlas=document.querySelector('#screen-map .atlas'); const im=document.querySelector('#dollVisitLayer .dv-doll-art img');
        const pop=document.querySelector('#dollVisitLayer .dv-pop'); const tag=document.querySelector('#dollVisitLayer .dv-doll-tag');
        const cs=e=>getComputedStyle(e);
        return { atlasW: atlas.clientWidth, imgH: +im.getBoundingClientRect().height.toFixed(2),
                 popW: +pop.getBoundingClientRect().width.toFixed(2), popRadius: cs(pop).borderTopLeftRadius,
                 tagMaxW: cs(tag).maxWidth, tagFont: cs(tag).fontSize, popPadL: cs(pop).paddingLeft,
                 popArtW: +document.querySelector('#dollVisitLayer .dv-pop-art').getBoundingClientRect().width.toFixed(2),
                 unit: cs(document.getElementById('dollVisitLayer')).getPropertyValue('--dv-u').trim() };
    }"""
    before = pg.evaluate(MEASURE)
    inj = pg.evaluate("""async () => {
        const txt = await (await fetch('css/doll-visit.css')).text();
        const need = '@supports not (width: 1cqw)';
        const has = txt.indexOf(need) >= 0;
        const forced = txt.replace(need, '@supports (display: block)');
        const st = document.createElement('style'); st.id = 'dvCqFallbackTest'; st.textContent = forced; document.head.appendChild(st);
        return { has, len: txt.length };
    }""")
    pg.wait_for_timeout(250)
    after = pg.evaluate(MEASURE)
    checks['css_has_supports_block'] = inj
    checks['before'] = before; checks['after'] = after
    same = all(abs(before[k] - after[k]) <= 0.6 for k in ('imgH', 'popW', 'popArtW')) and before['popRadius'] == after['popRadius']
    checks['fallback_parity_ok'] = (inj['has'] and same and after['unit'] != '' and abs(after['imgH'] - 0.13 * after['atlasW']) <= 0.6)
    tap = pg.evaluate("""() => { const b=document.querySelector('#dollVisitLayer .dv-btn-report'); const r=b.getBoundingClientRect();
        return { w:+r.width.toFixed(1), h:+r.height.toFixed(1), right:+r.right.toFixed(1), inside: r.left>=0 && r.right<=innerWidth+0.5 }; }""")
    checks['report_btn'] = tap
    checks['overflowX'] = pg.evaluate("() => document.documentElement.scrollWidth > document.documentElement.clientWidth")
    report['shots'].append(snap(pg, '13_cq_fallback_popup.png'))
    checks['pageerrors'] = st['pageerrors']; checks['console_errors'] = st['console']; checks['local4xx'] = st['local4xx']
    st['ok'] = (checks['fallback_parity_ok'] and tap['inside'] and not checks['overflowX']
                and not st['pageerrors'] and not st['console'] and not st['local4xx'])
    ctx.close(); return st

with sync_playwright() as p:
    ONLY = [x.strip() for x in os.environ.get('DOLL_VISIT_ONLY', '').split(',') if x.strip()]   # 디버깅용: 시나리오 이름 목록만 실행
    def run(name, fn):
        if ONLY and name not in ONLY: return
        br = p.chromium.launch()
        try:
            r = fn(br)
        except Exception as e:
            r = {'ok': False, 'exception': traceback.format_exc()[-2000:]}
        finally:
            try: br.close()
            except Exception: pass
        report['scenarios'][name] = r
        keys = ('visitor_count', 'moved_after_2s', 'motion_ok', 'pin_label_overlap_max', 'pin_box_overlap_max', 'pin_boxes_checked',
                'banner_overlap_max', 'marquee_overlap_max', 'overflowX', 'report_ok', 'popup_ok', 'visit_ok', 'return_ok',
                'modal_block_ok', 'toggle_ok', 'quiet_hidden', 'count_3to5', 'visitors_in_view', 'z_order_ok', 'popup_place_ok',
                'ok_kind', 'emoji_boundary_ok', 'bidi_stripped', 'room_timeout_ok', 'img_timeout_ok', 'bg_ok',
                'fallback_parity_ok')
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
    run('fallback_valid0', lambda bb: scenario_extra(bb, 'valid0'))
    run('guest', lambda bb: scenario_extra(bb, 'guest'))
    run('timeout', lambda bb: scenario_timeout(bb))
    run('no_has', lambda bb: scenario_no_has(bb))
    run('cqw_fallback', lambda bb: scenario_cq_fallback(bb))
    run('season_spring', lambda bb: scenario_season(bb, 'spring'))
    run('season_summer', lambda bb: scenario_season(bb, 'summer'))
    run('season_autumn', lambda bb: scenario_season(bb, 'autumn'))
    run('season_spring_320', lambda bb: scenario_season(bb, 'spring', 320, 568, '320_spring'))

json.dump(report, open(REPORT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('report ->', REPORT)
alls = [v.get('ok') for v in report['scenarios'].values()]
print('ALL PASS' if all(alls) else 'SOME FAILED: ' + ', '.join(k for k, v in report['scenarios'].items() if not v.get('ok')))
