"""🛡️ 클로 타운 1.2 초안 검수 — privacy.html 보완 · 게임 내 방침 링크 · 출생연도(중립 연령 화면) · 신고 버튼 초안

usage: python3 scripts/check_privacy_age_report_draft.py
  로컬 서버(127.0.0.1)에서 390×844 뷰포트로 검수한다. 외부 요청(Supabase CDN)은 가짜 RPC 로 대체하므로
  실제 계정·라이브 DB·Play Console 에 아무것도 쓰지 않는다.

보는 것
  1) 회원가입 화면 — 출생연도 드롭다운(기본값 비어 있음, 올해~1930), 미선택 제출 차단
  2) 만 14세 미만(올해-11) 선택 — 안내 표시 · 가입 차단 · 게스트 버튼(계속 플레이 가능)
  3) 경계 연도(올해-14) — '올해 생일이 지났나요?'(예/아니오, 기본값 비어 있음)
     · 미선택 → 차단 안내 · 아니오 → 만 14세 미만 차단 + 게스트 안내 · 예 → 가입 허용
  4) 올해-13(항상 차단) · 올해-15(항상 허용) — 경계 연도가 아닌 해는 생일 질문 없이 즉시 판정
  5) 개인정보 수집·이용 안내 펼침 안의 privacy.html 링크 · privacy.html 렌더링(모바일)
  6) 영어 모드 — 새 문구 번역(경계 연도 질문 포함)
  7) 신고 버튼 초안 — 랭킹 행 · 방문 마이룸 머리(내 방은 숨김) · 클릭 시 안내 토스트
  8) 콘솔 오류 0 · 페이지 예외 0

  · 연도 기대값은 하드코딩하지 않고 실행 시점의 브라우저 연도(new Date().getFullYear())로 계산한다.
"""
import json
import os
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'screenshots', 'privacy_age_draft')
os.makedirs(OUT, exist_ok=True)

results = []
errors = []
shots = []


def check(name, ok, detail=None):
    results.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else ' :: ' + json.dumps(detail, ensure_ascii=False)[:500]))
    return bool(ok)


def browser_year(pg):
    """화면 스크립트가 쓰는 것과 같은 브라우저 연도(new Date().getFullYear())를 읽는다."""
    return int(pg.evaluate("() => new Date().getFullYear()"))


def shot(page, name, full=False):
    path = os.path.join(OUT, name + '.png')
    page.screenshot(path=path, full_page=full)
    shots.append(path)
    return path


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d' % srv.server_address[1]

# Supabase JS 대신 가짜 클라이언트. 테스트가 window.__rpcResponses 로 응답을 바꾼다.
STUB_JS = """
window.__rpcCalls = [];
window.__rpcResponses = {};
window.supabase = { createClient: function(){
  var chain = { select:function(){return chain;}, insert:function(){return chain;}, update:function(){return chain;},
    delete:function(){return chain;}, upsert:function(){return chain;}, order:function(){return chain;},
    limit:function(){return chain;}, eq:function(){return chain;}, in:function(){return chain;},
    maybeSingle:function(){return Promise.resolve({ data:null, error:null });},
    single:function(){return Promise.resolve({ data:null, error:null });},
    then:function(cb){ return Promise.resolve(cb({ data:[], error:null })); } };
  return {
    from: function(){ return chain; },
    rpc: function(name, params){
      window.__rpcCalls.push({ name: name, params: params || {} });
      var h = window.__rpcResponses[name];
      var data = typeof h === 'function' ? h(params || {}) : (h === undefined ? { ok: false, error: 'mock' } : h);
      return Promise.resolve({ data: data, error: null });
    },
    auth: { getSession: function(){ return Promise.resolve({ data: { session: null } }); },
            onAuthStateChange: function(){ return { data: { subscription: { unsubscribe: function(){} } } }; },
            signOut: function(){ return Promise.resolve({}); } },
    channel: function(){ return { on: function(){ return this; }, subscribe: function(){ return this; } }; }
  };
} };
"""

ACCOUNT_JS = """(acc) => {
  localStorage.setItem('claw_town_orig_v1:account', JSON.stringify(acc));
}"""


def new_page(browser, lang='ko', account=None, seed_js=None):
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, locale='ko-KR' if lang == 'ko' else 'en-US')
    page = ctx.new_page()
    msgs, errs = [], []

    def on_console(m):
        if m.type == 'error':
            msgs.append(m.text)
            errors.append(m.text)
    page.on('console', on_console)
    page.on('pageerror', lambda e: (errs.append(str(e)), errors.append(str(e))))

    def route_handler(route):
        url = route.request.url
        if url.startswith(BASE):
            return route.continue_()
        if 'cdn.jsdelivr.net' in url and 'supabase' in url:
            return route.fulfill(status=200, content_type='application/javascript', body='/* supabase stub */\n')
        return route.abort()

    page.route('**/*', route_handler)
    page.add_init_script(STUB_JS)
    page.add_init_script("try{localStorage.setItem('clawtown_lang','%s');}catch(e){}" % lang)
    if seed_js:
        page.add_init_script(seed_js)
    page.goto(BASE + '/index.html', wait_until='load', timeout=45000)
    page.wait_for_timeout(1800)
    dismiss_overlays(page)
    if account:
        page.evaluate(ACCOUNT_JS, account)
        page.reload(wait_until='load', timeout=45000)
        page.wait_for_timeout(1800)
        dismiss_overlays(page)
        # 부팅 동기화(get_player 등)가 끝날 여유 — 모의 응답은 즉시 돌아온다
        page.wait_for_timeout(400)
    return ctx, page, msgs, errs


def dismiss_overlays(page):
    for sel in ('#dailyBannerDismiss', '#dailyBannerClose'):
        try:
            if page.is_visible(sel):
                page.click(sel)
                page.wait_for_timeout(250)
        except Exception:
            pass
    page.evaluate("""() => {
      const b = document.getElementById('dailyBannerModal');
      if (b) { b.classList.add('hidden'); b.classList.remove('on'); b.setAttribute('aria-hidden', 'true'); }
      document.querySelectorAll('dialog[open]').forEach(d => { try { d.close(); } catch (e) {} });
    }""")
    page.wait_for_timeout(150)


def open_signup(page):
    page.evaluate("""() => {
      const m = document.getElementById('cloudModal');
      if (m) { m.classList.add('hidden'); m.classList.remove('on'); m.setAttribute('aria-hidden', 'true'); }
      const rb = document.getElementById('rankModal');
      if (rb) { rb.classList.add('hidden'); rb.classList.remove('on'); rb.setAttribute('aria-hidden', 'true'); }
      document.getElementById('btnProfile').click();
    }""")
    page.wait_for_timeout(500)
    tab = page.query_selector('.cloud-tabs [data-auth="signup"]')
    if tab and 'on' not in (tab.get_attribute('class') or ''):
        tab.click()
        page.wait_for_timeout(350)


def fill_signup(page, nick='새싹테스터', pw='test1234', rc='AB12', consent=True):
    page.fill('#cloudForm input[name="nick"]', nick)
    page.fill('#cloudForm input[name="pw"]', pw)
    page.fill('#cloudForm input[name="rc"]', rc)
    if consent:
        page.check('#cloudForm input[name="privacy"]')


SIGNUP_MOCK = """(p) => ({
  ok: true, player_id: '00000000-0000-4000-8000-000000000123', session_token: 'local-test-token',
  player: { nickname: p.p_nickname, title_id: null, title_badge: null, save_seq: 1,
            state: p.p_state || {}, referrer_nickname: null, coins: 20, tickets: 0 },
  coupons_used: 0
})"""

with sync_playwright() as p:
    browser = p.chromium.launch()

    # ---------- 1~4. 한국어 가입 화면 · 연령 화면 · 방침 링크 ----------
    ctx, page, msgs, errs = new_page(browser, 'ko')
    YEAR = browser_year(page)
    BOUNDARY = YEAR - 14        # 경계 연도 — 올해 생일이 지났는지 물어본다
    ALWAYS_OK = YEAR - 15       # 항상 허용 (만 15세 이상)
    ALWAYS_BLOCKED = YEAR - 13  # 항상 차단 (만 13세 이하)
    UNDER14 = YEAR - 11         # 만 14세 미만 일반 화면 확인용
    page.evaluate("() => { window.__rpcResponses['signup_player_with_privacy'] = %s; }" % SIGNUP_MOCK)
    open_signup(page)

    info = page.evaluate("""() => {
      const form = document.getElementById('cloudForm');
      const sel = form && form.querySelector('select[name="birthyear"]');
      const opts = sel ? [...sel.options].map(o => ({v: o.value, t: o.textContent})) : [];
      return {
        mode: form && form.getAttribute('data-mode'),
        hasSelect: !!sel, value: sel ? sel.value : null,
        selectedIndex: sel ? sel.selectedIndex : -1,
        first: opts[0] || null, count: opts.length, years: opts.slice(1, 4).map(o => o.v),
        lastYear: opts.length ? opts[opts.length - 1].v : null,
        hint: (document.querySelector('.cloud-age-hint') || {}).textContent || '',
        noticeHidden: (document.getElementById('birthAgeBlock') || {}).hidden,
        submitDisabled: !!form.querySelector('.cloud-submit').disabled,
        loginHasSelect: !!document.querySelector('#cloudForm[data-mode="login"] select[name="birthyear"]'),
      };
    }""")
    check('가입 화면에 출생연도 드롭다운이 있다', info['mode'] == 'signup' and info['hasSelect'], info)
    check('기본값이 비어 있다(특정 연도 유도 없음)', info['value'] == '' and info['selectedIndex'] == 0 and info['first']['v'] == '', info)
    check('연도 목록 %d→1930 (브라우저 연도 %d 기준)' % (YEAR, YEAR),
          info['count'] == (YEAR - 1930 + 1) + 1 and info['first']['t'] == '출생연도 선택'
          and info['years'] == [str(YEAR), str(YEAR - 1), str(YEAR - 2)] and info['lastYear'] == '1930', info)
    check('안내 문구 표시 · 연령 차단 박스는 숨김 · 제출 가능', '만 14세 이상' in info['hint']
          and info['noticeHidden'] is True and info['submitDisabled'] is False, info)
    shot(page, '01_signup_ko_unselected')

    # 미선택 제출 → 오류, RPC 호출 없음
    fill_signup(page)
    page.click('#cloudForm .cloud-submit')
    page.wait_for_timeout(300)
    r = page.evaluate("""() => ({
      err: (document.getElementById('cloudErr') || {}).textContent || '',
      calls: window.__rpcCalls.filter(c => c.name === 'signup_player_with_privacy').length
    })""")
    check('출생연도 미선택 제출 차단', '출생연도를 선택해 주세요' in r['err'] and r['calls'] == 0, r)

    # 만 14세 미만(올해-11) → 안내 표시 · 가입 차단 · 게스트 버튼
    page.select_option('#cloudForm select[name="birthyear"]', str(UNDER14))
    page.wait_for_timeout(250)
    r = page.evaluate("""() => {
      const block = document.getElementById('birthAgeBlock');
      return {
        blockHidden: block.hidden,
        text: block.textContent,
        guestBtn: !!(block.querySelector('[data-guest]')),
        submitDisabled: document.querySelector('#cloudForm .cloud-submit').disabled,
        err: (document.getElementById('cloudErr') || {}).textContent || ''
      };
    }""")
    check('만 14세 미만 선택 시 안내 표시 · 가입 차단',
          r['blockHidden'] is False and '만 14세 미만은 계정을 만들 수 없어요' in r['text']
          and '게스트로 계속 놀 수 있어요' in r['text'] and r['submitDisabled'] is True and r['guestBtn'], r)
    shot(page, '02_signup_ko_under14_blocked')
    # 버튼이 disabled 여도 submit 이벤트가 오면 검증에서 막는다
    bypass = page.evaluate("""() => {
      const form = document.getElementById('cloudForm');
      form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      return { err: (document.getElementById('cloudErr') || {}).textContent || '',
               calls: window.__rpcCalls.filter(c => c.name === 'signup_player_with_privacy').length };
    }""")
    check('만 14세 미만 제출 우회도 검증에서 차단', '만 14세 이상만' in bypass['err'] and bypass['calls'] == 0, bypass)

    # 올해-13(경계 연도 다음 해) — 경계 연도가 아니므로 생일 질문 없이 항상 차단
    page.select_option('#cloudForm select[name="birthyear"]', str(ALWAYS_BLOCKED))
    page.wait_for_timeout(250)
    r = page.evaluate("""() => ({
      qHidden: document.getElementById('birthdayQBlock').hidden,
      blockHidden: document.getElementById('birthAgeBlock').hidden,
      submitDisabled: document.querySelector('#cloudForm .cloud-submit').disabled,
      err: (document.getElementById('cloudErr') || {}).textContent || ''
    })""")
    check('%d년생(항상 차단) — 생일 질문 없음 · 만 14세 미만 안내 · 가입 차단' % ALWAYS_BLOCKED,
          r['qHidden'] is True and r['blockHidden'] is False and r['submitDisabled'] is True, r)
    bypass13 = page.evaluate("""() => {
      const form = document.getElementById('cloudForm');
      form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      return { err: (document.getElementById('cloudErr') || {}).textContent || '',
               calls: window.__rpcCalls.filter(c => c.name === 'signup_player_with_privacy').length };
    }""")
    check('%d년생 제출 우회도 차단' % ALWAYS_BLOCKED,
          '만 14세 이상만' in bypass13['err'] and bypass13['calls'] == 0, bypass13)

    # 게스트 계속하기 → 모달 닫힘 + 토스트 (만 14세 미만 안내가 보이는 상태)
    page.click('#birthAgeBlock [data-guest]')
    page.wait_for_timeout(500)
    g = page.evaluate("""() => ({
      toast: (document.getElementById('toast') || {}).textContent || '',
      modalHidden: document.getElementById('cloudModal').getAttribute('aria-hidden') === 'true',
      calls: window.__rpcCalls.filter(c => c.name === 'signup_player_with_privacy').length
    })""")
    check('게스트로 계속하기 — 모달 닫힘 · 안내 토스트 · 가입 RPC 0건',
          '게스트로 계속할게요' in g['toast'] and g['modalHidden'] and g['calls'] == 0, g)

    # 링크 확인: 개인정보 수집·이용 안내 안 privacy.html
    open_signup(page)
    page.click('details.cloud-privacy summary')
    page.wait_for_timeout(250)
    lk = page.evaluate("""() => {
      const a = document.querySelector('details.cloud-privacy a[href="privacy.html"]');
      const d = document.querySelector('details.cloud-privacy');
      return { open: d.open, href: a ? a.getAttribute('href') : null, target: a ? a.getAttribute('target') : null,
               text: a ? a.textContent : '', rel: a ? a.getAttribute('rel') : null };
    }""")
    check('가입 안내 <details class="cloud-privacy"> 안에 privacy.html 링크',
          lk['open'] and lk['href'] == 'privacy.html' and lk['target'] == '_blank' and '개인정보처리방침 전문 보기' in lk['text'], lk)
    shot(page, '03_signup_ko_privacy_details_link')

    # 링크 클릭 → 새 탭 privacy.html 렌더링
    with ctx.expect_page() as popinfo:
        page.click('details.cloud-privacy a[href="privacy.html"]')
    pp = popinfo.value
    pp.wait_for_load_state('load')
    pp.wait_for_timeout(300)
    pcheck = pp.evaluate("""() => {
      const txt = document.body.innerText;
      return { url: location.href, title: document.title,
               has: (s) => txt.includes(s),
               overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
               todo: (txt.match(/\\[콘솔 확인 후 확정\\]/g) || []).length,
               checks: {
                 localStorage: txt.includes('localStorage'), jsdelivr: txt.includes('jsDelivr'), ghpages: txt.includes('GitHub Pages'),
                 anon: txt.includes('탈퇴한 주민'), ref: txt.includes('?ref='), room: txt.includes('?room='),
                 coupon: txt.includes('쿠폰'), reset: txt.includes('비밀번호 재설정'), likes: txt.includes('좋아요'),
                 board: txt.includes('전광판'), age: txt.includes('만 14세'), existing: txt.includes('2026-12-14 이전'),
                 backup: txt.includes('백업 보존 기간'), log: txt.includes('서버 접속·오류 로그'),
                 reportItem: txt.includes('신고 기록') && txt.includes('신고 사유'), reportRetention: txt.includes('신고 기록 보존 기간'),
                 english: txt.includes('Privacy Policy (English Summary)'), enReport: txt.includes('report records')
               } };
    }""")
    bad_terms = [k for k, v in pcheck['checks'].items() if not v]
    check('privacy.html 새 탭 렌더링 · 보완 항목 포함', pcheck['url'].endswith('/privacy.html') and not bad_terms,
          {'bad': bad_terms, 'url': pcheck['url']})
    check('privacy.html 미확인 수치·리전·보존 기간은 [콘솔 확인 후 확정] 표시', pcheck['todo'] >= 6, pcheck['todo'])
    check('privacy.html 모바일 가로 넘침 없음', pcheck['overflow'] is False, pcheck['overflow'])
    shot(pp, '04_privacy_html_mobile')
    pp.screenshot(path=os.path.join(OUT, '05_privacy_html_mobile_full.png'), full_page=True)
    shots.append(os.path.join(OUT, '05_privacy_html_mobile_full.png'))
    pp.close()
    page.wait_for_timeout(200)

    # 경계 연도(올해-14) — 생일 전후가 갈리므로 질문과 3가지 상태를 본다
    open_signup(page)
    page.select_option('#cloudForm select[name="birthyear"]', str(BOUNDARY))
    page.wait_for_timeout(250)
    r = page.evaluate("""() => {
      const q = document.getElementById('birthdayQBlock');
      const s = document.getElementById('cloudBirthdayPassed');
      const ask = document.getElementById('birthdayAskNote');
      return {
        boundary: new Date().getFullYear() - 14,
        qHidden: q.hidden, qText: q.textContent,
        hasSelect: !!s, value: s ? s.value : null,
        opts: s ? [...s.options].map(o => ({ v: o.value, t: o.textContent })) : [],
        asked: !!document.querySelector('#cloudForm label select[name="birthdaypassed"]'),
        askVisible: ask ? !ask.hidden && ask.getBoundingClientRect().height > 0 : false,
        blockHidden: document.getElementById('birthAgeBlock').hidden,
        submitDisabled: document.querySelector('#cloudForm .cloud-submit').disabled
      };
    }""")
    check('경계 연도(%d) 선택 시 올해 생일 질문 표시 · 기본값 비어 있음(중립)' % BOUNDARY,
          r['boundary'] == BOUNDARY and r['qHidden'] is False and '올해 생일이 지났나요?' in r['qText']
          and r['hasSelect'] and r['value'] == '' and r['asked']
          and [o['v'] for o in r['opts']] == ['', 'yes', 'no']
          and [o['t'] for o in r['opts']] == ['선택해 주세요', '예', '아니오'], r)
    check('경계 연도 · 생일 미선택 → 차단 안내 표시 · 가입 버튼 막힘',
          r['askVisible'] and r['blockHidden'] is True and r['submitDisabled'] is True, r)
    shot(page, '06a_boundary_%d_unanswered' % BOUNDARY)
    fill_signup(page)
    ask_bypass = page.evaluate("""() => {
      const form = document.getElementById('cloudForm');
      form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      return { err: (document.getElementById('cloudErr') || {}).textContent || '',
               calls: window.__rpcCalls.filter(c => c.name === 'signup_player_with_privacy').length };
    }""")
    check('경계 연도 · 생일 미선택 제출 우회도 차단', '생일이 지났는지 선택해 주세요' in ask_bypass['err']
          and ask_bypass['calls'] == 0, ask_bypass)

    # 아니오 → 만 14세 미만 차단 + 게스트 안내
    page.select_option('#cloudForm select[name="birthdaypassed"]', 'no')
    page.wait_for_timeout(250)
    r = page.evaluate("""() => {
      const block = document.getElementById('birthAgeBlock');
      const ask = document.getElementById('birthdayAskNote');
      return {
        blockHidden: block.hidden, blockText: block.textContent,
        guestBtn: !!block.querySelector('[data-guest]'),
        askVisible: ask ? !ask.hidden : null,
        submitDisabled: document.querySelector('#cloudForm .cloud-submit').disabled,
        err: (document.getElementById('cloudErr') || {}).textContent || ''
      };
    }""")
    check('경계 연도 · 생일 아니오 → 만 14세 미만 차단 · 게스트 계속 안내',
          r['blockHidden'] is False and '만 14세 미만은 계정을 만들 수 없어요' in r['blockText']
          and '게스트로 계속 놀 수 있어요' in r['blockText'] and r['guestBtn']
          and r['askVisible'] is False and r['submitDisabled'] is True, r)
    shot(page, '06b_boundary_%d_no_blocked' % BOUNDARY)
    fill_signup(page)
    no_bypass = page.evaluate("""() => {
      const form = document.getElementById('cloudForm');
      form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      return { err: (document.getElementById('cloudErr') || {}).textContent || '',
               calls: window.__rpcCalls.filter(c => c.name === 'signup_player_with_privacy').length };
    }""")
    check('경계 연도 · 생일 아니오 제출 우회도 차단', '만 14세 이상만' in no_bypass['err'] and no_bypass['calls'] == 0, no_bypass)

    # 예 → 가입 허용
    page.select_option('#cloudForm select[name="birthdaypassed"]', 'yes')
    page.wait_for_timeout(250)
    r = page.evaluate("""() => ({
      qHidden: document.getElementById('birthdayQBlock').hidden,
      blockHidden: document.getElementById('birthAgeBlock').hidden,
      askVisible: !document.getElementById('birthdayAskNote').hidden,
      submitDisabled: document.querySelector('#cloudForm .cloud-submit').disabled,
      err: (document.getElementById('cloudErr') || {}).textContent || ''
    })""")
    check('경계 연도 · 생일 예 → 질문 유지 · 차단 해제 · 가입 가능',
          r['qHidden'] is False and r['blockHidden'] is True and r['askVisible'] is False
          and r['submitDisabled'] is False and r['err'] == '', r)
    shot(page, '06c_boundary_%d_yes_allowed' % BOUNDARY)

    # 올해-15(경계 연도 이전 해) — 생일 질문 없이 항상 허용
    page.select_option('#cloudForm select[name="birthyear"]', str(ALWAYS_OK))
    page.wait_for_timeout(250)
    r = page.evaluate("""() => ({
      qHidden: document.getElementById('birthdayQBlock').hidden,
      blockHidden: document.getElementById('birthAgeBlock').hidden,
      submitDisabled: document.querySelector('#cloudForm .cloud-submit').disabled
    })""")
    check('%d년생(항상 허용) — 생일 질문 없음 · 안내 없음 · 가입 가능' % ALWAYS_OK,
          r['qHidden'] is True and r['blockHidden'] is True and r['submitDisabled'] is False, r)

    # 경계 연도 + 예 로 모의 가입 — 생년월일·생일 값은 서버로 보내지 않는다
    page.select_option('#cloudForm select[name="birthyear"]', str(BOUNDARY))
    page.wait_for_timeout(200)
    r = page.evaluate("() => ({ value: document.getElementById('cloudBirthdayPassed').value })")
    check('연도를 다시 고르면 생일 답이 비워진다(남은 값으로 통과하지 않음)', r['value'] == '', r)
    page.select_option('#cloudForm select[name="birthdaypassed"]', 'yes')
    page.wait_for_timeout(250)
    fill_signup(page, nick='새싹테스터', pw='test1234', rc='AB12')
    page.click('#cloudForm .cloud-submit')
    page.wait_for_timeout(700)
    r = page.evaluate("""() => {
      const c = window.__rpcCalls.filter(x => x.name === 'signup_player_with_privacy');
      const keys = c.length ? Object.keys(c[0].params) : [];
      return { calls: c.length, keys: keys,
               badKeys: keys.filter(k => /birth|age[_-]?gate|^p_age$/i.test(k)),
               params: c.length ? c[0].params : null,
               loggedIn: !!(window.ClawCloud && window.ClawCloud.isLoggedIn()),
               profile: !!document.querySelector('#roomIntroForm'),
               err: (document.getElementById('cloudErr') || {}).textContent || '' };
    }""")
    check('경계 연도 · 생일 예 가입 허용 — 모의 RPC 호출 · 프로필 표시',
          r['calls'] == 1 and r['params']['p_nickname'] == '새싹테스터'
          and r['params']['p_privacy_version'] == 'claw-privacy-v1'
          and len(r['badKeys']) == 0
          and r['loggedIn'] and r['profile'],
          {'calls': r['calls'], 'badKeys': r['badKeys'], 'loggedIn': r['loggedIn'], 'profile': r['profile'], 'err': r['err']})
    shot(page, '06_signup_ko_allowed_mock_profile')

    # 로그인 화면은 그대로(출생연도 없음)
    ctx2, page2, msgs2, errs2 = new_page(browser, 'ko')
    page2.evaluate("() => document.getElementById('btnProfile').click()")
    page2.wait_for_timeout(500)
    login_info = page2.evaluate("""() => ({
      mode: (document.getElementById('cloudForm') || {getAttribute:()=>null}).getAttribute('data-mode'),
      select: !!document.querySelector('#cloudForm select[name="birthyear"]'),
      labels: [...document.querySelectorAll('#cloudForm label')].map(l => l.childNodes[0].textContent.trim())
    })""")
    check('기존 로그인 화면은 그대로(출생연도 없음)', login_info['mode'] == 'login' and not login_info['select'], login_info)
    ctx2.close()

    # 올해-15 — 경계 연도 이전 해는 생일 질문 없이 모의 가입까지 허용
    ctx3, page3, msgs3, errs3 = new_page(browser, 'ko')
    page3.evaluate("() => { window.__rpcResponses['signup_player_with_privacy'] = %s; }" % SIGNUP_MOCK)
    open_signup(page3)
    page3.select_option('#cloudForm select[name="birthyear"]', str(ALWAYS_OK))
    page3.wait_for_timeout(250)
    fill_signup(page3, nick='오래된테스터', pw='test1234', rc='AB12')
    page3.click('#cloudForm .cloud-submit')
    page3.wait_for_timeout(700)
    r11 = page3.evaluate("""() => {
      const c = window.__rpcCalls.filter(x => x.name === 'signup_player_with_privacy');
      return { calls: c.length, params: c.length ? c[0].params : null,
               loggedIn: !!(window.ClawCloud && window.ClawCloud.isLoggedIn()) };
    }""")
    check('%d년생 가입 허용 — 모의 RPC 호출 · 로그인' % ALWAYS_OK,
          r11['calls'] == 1 and r11['params']['p_nickname'] == '오래된테스터' and r11['loggedIn'], r11)
    check('%d년생 흐름 콘솔 오류 0 · 페이지 예외 0' % ALWAYS_OK, len(msgs3) == 0 and len(errs3) == 0, {'console': msgs3, 'errs': errs3})
    ctx3.close()

    # 프로필(내 정보)의 방침 링크는 모의 가입 후 프로필 화면에서 확인
    page.evaluate("""() => {
      document.querySelectorAll('dialog[open]').forEach(d => { try { d.close(); } catch (e) {} });
      window.ClawCloud.open('info');
    }""")
    page.wait_for_timeout(450)
    prof = page.evaluate("""() => {
      const a = document.querySelector('.cloud-privacy-row');
      const card = document.querySelector('#cloudModal .modal-card');
      return { href: a ? a.getAttribute('href') : null, text: a ? a.textContent : '',
               visible: !!(card && card.getBoundingClientRect().width > 0) };
    }""")
    check('내 정보에 개인정보처리방침 링크', prof['href'] == 'privacy.html' and '개인정보처리방침' in prof['text'] and prof['visible'], prof)
    page.evaluate("() => { const a = document.querySelector('.cloud-privacy-row'); if (a) a.scrollIntoView({ block: 'center' }); }")
    page.wait_for_timeout(250)
    shot(page, '07_profile_privacy_row')
    check('한국어 흐름 콘솔 오류 0 · 페이지 예외 0', len(msgs) == 0 and len(errs) == 0, {'console': msgs, 'errs': errs})
    ctx.close()

    # ---------- 5. 영어 모드 ----------
    ctx, page, msgs, errs = new_page(browser, 'en')
    open_signup(page)
    en = page.evaluate("""() => {
      const sel = document.querySelector('#cloudForm select[name="birthyear"]');
      const details = document.querySelector('details.cloud-privacy');
      return {
        label: sel ? sel.closest('label').childNodes[0].textContent.trim() : '',
        first: sel ? sel.options[0].textContent : '',
        hint: (document.querySelector('.cloud-age-hint') || {}).textContent || '',
        summary: (details && details.querySelector('summary') || {}).textContent || '',
        link: (details && details.querySelector('a[href="privacy.html"]') || {}).textContent || '',
        consent: (document.querySelector('#cloudForm .cloud-check') || {}).textContent.trim()
      };
    }""")
    check('영어 모드 — 출생연도·안내·방침 링크 번역',
          en['label'] == 'Birth year' and en['first'] == 'Select birth year'
          and en['hint'] == 'Accounts are available for ages 14 and up.'
          and en['summary'] == 'Personal Data Collection and Use'
          and en['link'] == 'View the full Privacy Policy', en)
    page.select_option('#cloudForm select[name="birthyear"]', str(UNDER14))
    page.wait_for_timeout(250)
    en2 = page.evaluate("""() => {
      const b = document.getElementById('birthAgeBlock');
      return { text: b.textContent, guest: (b.querySelector('[data-guest]') || {}).textContent || '',
               disabled: document.querySelector('#cloudForm .cloud-submit').disabled };
    }""")
    check('영어 모드 — 만 14세 미만 안내·게스트 버튼 번역',
          'Users under 14 cannot create an account' in en2['text']
          and en2['guest'] == 'Continue as a guest without logging in' and en2['disabled'], en2)
    shot(page, '08_signup_en_under14')
    page.select_option('#cloudForm select[name="birthyear"]', str(BOUNDARY))
    page.wait_for_timeout(250)
    en3 = page.evaluate("""() => {
      const q = document.getElementById('birthdayQBlock');
      const s = document.getElementById('cloudBirthdayPassed');
      const lab = s ? s.closest('label') : null;
      const ask = document.getElementById('birthdayAskNote');
      return { qHidden: q.hidden,
               label: lab ? lab.childNodes[0].textContent.trim() : '',
               opts: s ? [...s.options].map(o => o.textContent) : [],
               note: (q.querySelector('.cloud-note') || {}).textContent || '',
               ask: ask ? ask.textContent : '', askVisible: ask ? !ask.hidden : false,
               disabled: document.querySelector('#cloudForm .cloud-submit').disabled };
    }""")
    check('영어 모드 — 경계 연도 생일 질문·선택지·안내 번역',
          en3['qHidden'] is False and en3['label'] == 'Has your birthday already passed this year?'
          and en3['opts'] == ['Please select', 'Yes', 'No']
          and "We don't store your date of birth" in en3['note']
          and en3['ask'] == 'Answer whether your birthday has passed to create an account.'
          and en3['askVisible'] and en3['disabled'], en3)
    shot(page, '08b_signup_en_boundary')
    check('영어 흐름 콘솔 오류 0 · 페이지 예외 0', len(msgs) == 0 and len(errs) == 0, {'console': msgs, 'errs': errs})
    ctx.close()

    # ---------- 6. 신고 버튼 초안(랭킹 행 · 방문 마이룸 머리) ----------
    acc = {'id': '00000000-0000-4000-8000-000000000777', 'token': 'local-test-token', 'nickname': '햇빛',
           'title_id': None, 'title_badge': None, 'save_seq': 1}
    ctx, page, msgs, errs = new_page(browser, 'ko', account=acc)
    page.evaluate("""() => {
      window.__rpcResponses['get_rankings'] = (p) => ({
        ok: true, kind: p.p_kind,
        mine: [
          { rank: 1, nickname: '달빛토끼', title_id: null, title_badge: '🐰', mine_best: 120, doll_count: 6 },
          { rank: 2, nickname: '햇빛', title_id: null, title_badge: '☀️', mine_best: 80, doll_count: 4 },
          { rank: 3, nickname: '클로타운 시장', title_id: null, title_badge: '🏛️', mine_best: 10, doll_count: 1 }
        ],
        me: { nickname: '햇빛', mine_rank: 2, mine_best: 80, dex_count: 4, awaken_total: 0, coin_count: 30, like_count: 0 },
        dex: [], awaken: [], coins: [], likes: []
      });
      window.__rpcResponses['get_public_myroom'] = (p) => ({
        ok: true, nickname: p.p_nickname, title_id: null, like_count: 3, liked_by_me: false,
        myroom: { intro: '안녕하세요', layout: {}, owned: {} }
      });
      window.ClawCloud.openRankings('mine');
    }""")
    page.wait_for_timeout(700)
    rk = page.evaluate("""() => {
      const rows = [...document.querySelectorAll('#rankBody .rk-row')];
      return rows.map(r => ({
        name: (r.querySelector('.rk-name') || {}).textContent || '',
        report: !!r.querySelector('.rk-report'),
        aria: (r.querySelector('.rk-report') || {getAttribute:()=>null}).getAttribute('aria-label'),
        visit: !!r.querySelector('.rk-visit')
      }));
    }""")
    names = [r['name'] for r in rk]
    check('랭킹 행 신고 버튼 — 다른 유저 행에만 표시',
          names == ['달빛토끼', '햇빛', '클로타운 시장']
          and rk[0]['report'] and not rk[1]['report'] and not rk[2]['report']
          and rk[0]['aria'] == '이 플레이어 신고' and all(r['visit'] for r in rk), rk)
    # 행 가로 넘침 확인
    ov = page.evaluate("""() => [...document.querySelectorAll('#rankBody .rk-row')].some(r => r.getBoundingClientRect().right > window.innerWidth + 0.5)""")
    check('랭킹 행(신고 버튼 포함) 가로 넘침 없음', ov is False, ov)
    shot(page, '09_rank_report_buttons')

    # 신고 버튼 클릭 → 접수 없이 안내 토스트
    calls_before = page.evaluate("() => window.__rpcCalls.length")
    page.click('#rankBody .rk-report')
    page.wait_for_timeout(300)
    t = page.evaluate("""() => ({ toast: document.getElementById('toast').textContent,
                                  calls: window.__rpcCalls.length,
                                  reportCalls: window.__rpcCalls.filter(c => /report/i.test(c.name)).length })""")
    check('신고 버튼 클릭 — RPC 호출 없이 준비 중 안내',
          '신고 기능은 준비 중' in t['toast'] and t['calls'] == calls_before and t['reportCalls'] == 0, t)

    # 방문 마이룸 머리 신고 버튼 (남의 방 → 표시 / 내 방 → 숨김)
    page.evaluate("() => { window.ClawCloud.closeRankings(); window.ClawCloud.visitMyRoom('달빛토끼'); }")
    page.wait_for_timeout(700)
    v1 = page.evaluate("""() => {
      const b = document.getElementById('mrVisitReport');
      return { hidden: b.hidden, aria: b.getAttribute('aria-label'), title: document.getElementById('mrVisitTitle').textContent,
               inHead: !!b.closest('.mr-visit-head') };
    }""")
    check('방문 마이룸 머리에 신고 버튼 표시', v1['hidden'] is False and v1['aria'] == '이 방 신고'
          and v1['inHead'] and '달빛토끼' in v1['title'], v1)
    shot(page, '10_visit_myroom_report_button')
    page.click('#mrVisitReport')
    page.wait_for_timeout(300)
    t2 = page.evaluate("() => document.getElementById('toast').textContent")
    check('방문 마이룸 신고 버튼 클릭 — 준비 중 안내', '신고 기능은 준비 중' in t2, t2)

    page.evaluate("() => window.ClawCloud.visitMyRoom('햇빛')")
    page.wait_for_timeout(700)
    v2 = page.evaluate("() => document.getElementById('mrVisitReport').hidden")
    check('내 방을 볼 때는 신고 버튼 숨김', v2 is True, v2)
    check('신고 UI 흐름 콘솔 오류 0 · 페이지 예외 0', len(msgs) == 0 and len(errs) == 0, {'console': msgs, 'errs': errs})
    ctx.close()

    browser.close()

srv.shutdown()
passed = sum(1 for _, ok in results if ok)
print('\n%d/%d passed · shots=%d · errors=%d' % (passed, len(results), len(shots), len(errors)))
sys.exit(0 if passed == len(results) and not errors else 1)
