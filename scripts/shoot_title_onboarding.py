"""타이틀·로딩·임명장 오프닝 — 로컬 스크린샷 & 자동 검증 (feat/title-onboarding-v1)

usage: python3 scripts/shoot_title_onboarding.py [출력폴더]
기본 출력: /workspace/screenshots/title_onboarding_v2
(Linux 에서 chromium 공유 라이브러리: LD_LIBRARY_PATH=/workspace/browserlibs/usr/lib/x86_64-linux-gnu)

검증하는 흐름
  A. 390×844 KO (게스트 신규): 로딩 → 타이틀(비로그인) → 최초 동의 → 마이룸 → 임명장 봉투 → 개봉(도장)
     → 마이룸 밖(마을 지도) → 리나 첫 인사
  B. 320×568 KO: 타이틀 / 임명장 개봉 (잘림 0)
  C. 390×844 EN: 타이틀 / 임명장 개봉 (영어 문구)
  D. 390×844 KO (기존 계정 로그인 유지, 튜토리얼 완료 · 꼴초시은): 인사 배지 → 시작 → 임명장 없음
  E. 390×844 KO (신규 로그인 계정): 임명장 → 리나 첫 인사 → 기존 리나 튜토리얼(arrival 2번째 줄) 연결
  F. 390×844 KO (기존 게스트 세이브): 최초 동의 → 마이룸, 임명장 없음
  G. 320×568 KO/EN 리나 첫 인사: '대화 종료' 버튼이 HUD·대화 상자와 겹침 0
  + Google 버튼 준비 중 안내 · 기존 계정 로그인 모달 · 예약어 차단(시은/라라/admin/ADMIN), 꼴초시은 허용
  + 리나 첫 인사 '대화 종료' 버튼 겹침(390·320 KO/EN, 튜토리얼 연결 후) = 0
  + 콘솔 error / pageerror / 로컬 4xx 0
"""
import functools, json, os, sys, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else '/workspace/screenshots/title_onboarding_v2'
os.makedirs(OUT, exist_ok=True)


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

STUB = r"""
window.supabase = { createClient: () => ({
  from(){ return this; }, select(){ return this; }, order(){ return this; }, limit(){ return Promise.resolve({data:[],error:null}); },
  eq(){ return this; }, neq(){ return this; }, gt(){ return this; }, gte(){ return this; }, lte(){ return this; }, lt(){ return this; }, in(){ return this; }, is(){ return this; }, ilike(){ return this; }, filter(){ return this; },
  update(){ return this; }, insert(){ return Promise.resolve({data:null,error:null}); }, upsert(){ return Promise.resolve({data:null,error:null}); },
  maybeSingle(){ return Promise.resolve({data:null,error:null}); }, single(){ return Promise.resolve({data:null,error:null}); },
  delete(){ return this; },
  rpc: async (name, params) => {
    if (name === 'logout_player') return { data: { ok: true }, error: null };
    return { data: null, error: null };
  }
}) };
"""

ACC_ID_NEW = '22222222-2222-4222-8222-222222222222'
ACC_ID_OLD = '11111111-1111-4111-8111-111111111111'
ACC_ID_OLDCARE = '33333333-3333-4333-8333-333333333333'


def acc(acc_id, nick, title='sprout'):
    return {'id': acc_id, 'token': 'tok-test', 'nickname': nick, 'title_id': title, 'title_badge': '', 'coupons_used': 0, 'save_seq': 1}


def profile(game):
    base = {
        'coins': 20, 'tickets': 0, 'awakenTicket': 0, 'pity': 0, 'tries': 0, 'streak': 0,
        'got': {}, 'found': {}, 'machine': 'a1', 'theme': 'light', 'buff': None, 'foodBuff': None,
        'potatoTotal': 0, 'coinsEarned': 0, 'coinsSpent': 0, 'peakCoins': 20, 'shiftsCompleted': 0,
        'dollsSold': 0, 'featureGuides': None, 'residentTour': None, 'workshop': None, 'paco': None,
        'workshopTour': None, 'sandwichOrders': 0, 'sandwichShifts': 0, 'sandwichDay': '', 'sandwichPlays': 0,
        'dishDay': '', 'dishPlays': 0, 'dishBest': 0, 'dishShifts': 0, 'wishGuest': None, 'wishFountain': None,
        'wishOwner': None, 'pushMachines': None, 'hiddenTitles': None, 'collectionClaims': {},
        'collectionCompleted': {}, 'vouchers': {}, 'mailbox': {'coinCredits': 0, 'ticketCredits': 0},
        'mailTitles': {}, 'garden': None, 'mine': None, 'ads': None, 'awakening': None, 'encounter': None,
        'mute': True, 'bgm': False, 'lastCoin': 0, 'version': 1,
    }
    base.update(game)
    return base


def seed(storage):
    # 같은 페이지 안에서 새로고침(reload)할 때는 처음 심은 저장소를 그대로 둔다
    lines = ['try {', "if (!sessionStorage.getItem('__seeded')) {"]
    lines.append("localStorage.clear();")
    for k, v in storage.items():
        lines.append('localStorage.setItem(%s, %s);' % (json.dumps(k), json.dumps(v)))
    lines.append("sessionStorage.setItem('__seeded','1'); }")
    lines.append('} catch (e) {}')
    return '\n'.join(lines)


def new_ctx(browser, w, h, lang='ko', storage=None):
    ctx = browser.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True,
                              device_scale_factor=2, locale='ko-KR', timezone_id='Asia/Seoul')
    init = STUB + '\n' + seed(storage or {}) + '\ntry { localStorage.setItem("clawtown_lang", %s); } catch(e){}' % json.dumps(lang)
    ctx.add_init_script(init)
    # 외부 CDN(supabase-js)은 빈 스크립트로 채워 콘솔 네트워크 오류 0 — supabase 는 STUB 이 대신한다
    ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else (
        r.fulfill(status=200, content_type='application/javascript', body='')
        if 'supabase' in r.request.url else r.abort()))
    return ctx


report = {'checks': {}, 'shots': [], 'errors': []}


def watch(pg, tag):
    errs = []
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errs.append('console.' + m.type + ': ' + m.text) if m.type == 'error' else None)
    pg.on('response', lambda r: errs.append('http %s %s' % (r.status, r.url)) if r.url.startswith('http://127.0.0.1') and r.status >= 400 else None)
    pg.on('dialog', lambda d: d.accept())
    return errs


def shot(pg, name):
    path = os.path.join(OUT, name)
    pg.screenshot(path=path)
    report['shots'].append(name)


def rect(pg, sel):
    return pg.evaluate("""(sel) => { const e = document.querySelector(sel); if (!e) return null;
      const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
      return {x:+r.x.toFixed(1), y:+r.y.toFixed(1), w:+r.width.toFixed(1), h:+r.height.toFixed(1),
              right:+r.right.toFixed(1), bottom:+r.bottom.toFixed(1),
              vis: !!(r.width && r.height) && cs.display !== 'none' && cs.visibility !== 'hidden'}; }""", sel)


def in_view(r, w, h, tol=0.6):
    return bool(r and r['vis'] and r['x'] >= -tol and r['y'] >= -tol and r['right'] <= w + tol and r['bottom'] <= h + tol)


def skip_overlap(pg):
    """'대화 종료' 버튼(.rt-skip)이 상단 HUD(재화 칩·소리·메뉴)나 대화 상자·리나 그림과 겹치는 면적(px²).
    0 이면 겹침 없음. 390×844 · 320×568 KO/EN 모두 0 이어야 한다."""
    return pg.evaluate("""() => {
      const box = e => { if (!e) return null; const b = e.getBoundingClientRect();
        return b.width && b.height ? {x:b.x, y:b.y, r:b.right, b:b.bottom, w:b.width, h:b.height} : null; };
      const inter = (a, b) => a && b ? Math.max(0, Math.min(a.r, b.r) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.y, b.y)) : 0;
      const skip = box(document.querySelector('.rt-skip'));
      if (!skip) return {missing: true};
      const sels = {hud:'.game-hud', profile:'#btnProfile', coin:'.game-hud .chip.coin', ticket:'.game-hud .chip.ticket',
        voucher:'.game-hud .wallet .chip:not(.coin):not(.ticket)', sound:'#btnSound', menu:'.game-hud button[data-sheet]',
        talk:'.rt-talk', art:'.rt-art'};
      const out = {skip:[Math.round(skip.x), Math.round(skip.y), Math.round(skip.w), Math.round(skip.h)]};
      let total = 0;
      for (const [k, sel] of Object.entries(sels)) {
        const e = document.querySelector(sel);
        const cs = e && getComputedStyle(e);
        const a = e && cs.display !== 'none' && cs.visibility !== 'hidden' ? Math.round(inter(skip, box(e))) : 0;
        out['ov_' + k] = a; total += a;
      }
      out.total = total;
      out.in_view = skip.x >= -0.6 && skip.x + skip.w <= innerWidth + 0.6 && skip.y >= -0.6 && skip.y + skip.h <= innerHeight + 0.6;
      return out;
    }""")


def wait_title(pg):
    pg.wait_for_selector('#screen-title.active', timeout=12000)
    pg.wait_for_timeout(250)


def guest_consent(pg, year='2002'):
    pg.click('#toBtnGuest')
    pg.wait_for_selector('#toViewConsent:not([hidden])')
    pg.select_option('#toBirthYear', year)
    pg.check('#toAgreePrivacy')
    pg.check('#toAgreeTerms')
    pg.wait_for_timeout(80)
    pg.click('#toConsentSubmit')
    pg.wait_for_selector('#screen-myroom.active', timeout=6000)


# ------------------------------------------------------------------ A. 390×844 KO 게스트 신규
def scenario_guest_390(browser):
    ctx = new_ctx(browser, 390, 844)
    pg = ctx.new_page()
    errs = watch(pg, 'guest390')
    pg.goto(BASE, wait_until='domcontentloaded')
    pg.wait_for_selector('#screen-loading.is-playing', timeout=8000)
    pg.wait_for_timeout(430)
    chk = report['checks']
    chk['loading_active'] = pg.evaluate("document.querySelector('.screen.active')?.id")
    chk['loading_pct_at_430ms'] = pg.evaluate("document.getElementById('toLoadPct').textContent")
    shot(pg, '01_390_ko_loading.png')
    wait_title(pg)
    chk['title_loading_finished'] = pg.evaluate("document.querySelector('.screen.active')?.id")
    shot(pg, '02_390_ko_title_guest.png')
    r = rect(pg, '#toBtnGuest'); chk['390_title_guest_btn_in_view'] = in_view(r, 390, 844)
    r = rect(pg, '#toBtnGoogle'); chk['390_title_google_btn_in_view'] = in_view(r, 390, 844)
    r = rect(pg, '#toBtnLogin'); chk['390_title_login_link_in_view'] = in_view(r, 390, 844)
    # Google 버튼: 플래그 OFF → 준비 중 안내
    pg.click('#toBtnGoogle'); pg.wait_for_timeout(120)
    chk['google_note_visible'] = pg.evaluate("!document.getElementById('toGoogleNote').hidden")
    shot(pg, '02b_390_ko_title_google_notice.png')
    # 기존 계정 로그인 링크 → 기존 계정 모달
    pg.click('#toBtnLogin'); pg.wait_for_timeout(350)
    chk['login_modal_open'] = pg.evaluate("document.getElementById('cloudModal').getAttribute('aria-hidden') === 'false'")
    chk['login_modal_has_form'] = pg.evaluate("!!document.querySelector('#cloudForm[data-mode=login]')")
    shot(pg, '02c_390_ko_title_login_modal.png')
    # 예약어 차단(회원가입 탭, '시은') — 클라이언트 검증
    pg.click('#cloudBody [data-auth="signup"]'); pg.wait_for_timeout(200)
    pg.fill('#cloudForm input[name="nick"]', '시은')
    pg.fill('#cloudForm input[name="pw"]', 'abcd')
    pg.fill('#cloudForm input[name="rc"]', 'AB12')
    pg.check('#cloudForm input[name="privacy"]')
    pg.click('#cloudForm .cloud-submit'); pg.wait_for_timeout(200)
    chk['reserved_signup_error'] = pg.evaluate("document.getElementById('cloudErr').textContent")
    pg.fill('#cloudForm input[name="nick"]', '꼴초시은')
    pg.click('#cloudForm .cloud-submit'); pg.wait_for_timeout(250)
    chk['allowed_nick_not_reserved_error'] = pg.evaluate("/사용할 수 없는 닉네임/.test(document.getElementById('cloudErr').textContent)")
    pg.evaluate("document.getElementById('cloudClose').click()")
    pg.wait_for_timeout(350)
    # 최초 동의 시트
    pg.click('#toBtnGuest'); pg.wait_for_selector('#toViewConsent:not([hidden])')
    pg.wait_for_timeout(320)
    shot(pg, '02d_390_ko_title_consent.png')
    r = rect(pg, '#toConsentSubmit'); chk['390_consent_submit_in_view'] = in_view(r, 390, 844)
    # 미동의 → 안내
    pg.select_option('#toBirthYear', '2002')
    pg.click('#toConsentSubmit'); pg.wait_for_timeout(120)
    chk['consent_requires_checks'] = pg.evaluate("document.getElementById('toConsentErr').textContent")
    # 경계 연도(2012) → 생일 질문
    pg.select_option('#toBirthYear', str(__import__('datetime').date.today().year - 14))
    pg.wait_for_timeout(100)
    chk['boundary_ask_visible'] = pg.evaluate("!document.getElementById('toBirthdayAsk').hidden")
    # 동의 완료 → 마이룸 → 임명장 봉투
    pg.select_option('#toBirthYear', '2002')
    pg.check('#toAgreePrivacy'); pg.check('#toAgreeTerms')
    pg.click('#toConsentSubmit')
    pg.wait_for_selector('#screen-myroom.active', timeout=6000)
    pg.wait_for_selector('#openingOverlay:not([hidden])', timeout=4000)
    pg.wait_for_timeout(350)
    chk['letter_overlay_on_myroom'] = pg.evaluate("document.querySelector('.screen.active')?.id + ' / ' + !document.getElementById('openingOverlay').hidden")
    shot(pg, '03_390_ko_letter_envelope.png')
    r = rect(pg, '#toEnvelope'); chk['390_envelope_in_view'] = in_view(r, 390, 844)
    # 봉투 탭 → 종이 + 도장 '톡'
    pg.locator('#toEnvelope').click(force=True)
    pg.wait_for_timeout(950)
    r = rect(pg, '#toLetter .to-letter-paper')
    chk['390_letter_paper_in_view'] = in_view(r, 390, 844)
    r = rect(pg, '#toLetterDone'); chk['390_letter_btn_in_view'] = in_view(r, 390, 844)
    chk['letter_stamp_opacity'] = pg.evaluate("getComputedStyle(document.querySelector('.to-stamp')).opacity")
    shot(pg, '04_390_ko_letter_open.png')
    # 닫고 → 마이룸 밖으로 (하단 독 '마을' 탭)
    pg.click('#toLetterDone'); pg.wait_for_timeout(420)
    chk['after_letter_screen'] = pg.evaluate("document.querySelector('.screen.active')?.id")
    chk['daily_banner_not_over_letter'] = pg.evaluate("document.getElementById('dailyBannerModal').classList.contains('hidden')")
    chk['guest_tour_not_running_yet'] = pg.evaluate("document.getElementById('residentTour').hidden")
    pg.click('.game-dock [data-go="map"]')
    pg.wait_for_selector('.rt-talk', state='visible', timeout=4000)
    pg.wait_for_timeout(900)
    chk['rina_greeting_text'] = pg.evaluate("document.querySelector('.rt-line').textContent")
    shot(pg, '05_390_ko_rina_greeting.png')
    so = skip_overlap(pg); chk['390_ko_greeting_skip_overlap'] = so
    chk['390_ko_greeting_skip_no_hud_overlap'] = (so.get('total') == 0 and so.get('in_view') is True)
    # 인사 마치기 (첫 탭에 닫히면 두 번째 탭은 건너뛴다)
    pg.click('.rt-talk'); pg.wait_for_timeout(250)
    if pg.locator('.rt-talk').is_visible():
        pg.click('.rt-talk')
    pg.wait_for_timeout(400)
    chk['guest_opening_done'] = pg.evaluate("JSON.parse(localStorage.getItem('claw_town_orig_v1:openingV1:guest'))?.done === true")
    chk['guest_greeting_closed'] = pg.evaluate("document.getElementById('residentTour').hidden")
    # 다시 마이룸 → 봉투 재등장 없음
    pg.click('.game-dock [data-go="myroom"]'); pg.wait_for_timeout(600)
    chk['guest_letter_not_repeated'] = pg.evaluate("document.getElementById('openingOverlay').hidden")
    # 재접속: 동의 기록이 있으니 '게스트로 시작하기' 한 번에 바로 마이룸 (0초 진입)
    pg.reload(wait_until='domcontentloaded')
    wait_title(pg)
    pg.click('#toBtnGuest'); pg.wait_for_timeout(450)
    chk['guest_relaunch_direct_myroom'] = pg.evaluate("document.querySelector('.screen.active')?.id")
    chk['guest_relaunch_no_consent_sheet'] = pg.evaluate("document.getElementById('toViewConsent').hidden")
    chk['guest_relaunch_no_letter'] = pg.evaluate("document.getElementById('openingOverlay').hidden")
    chk['console_errors_guest390'] = errs
    ctx.close()


# ------------------------------------------------------------------ B. 320×568 KO
def scenario_guest_320(browser):
    ctx = new_ctx(browser, 320, 568)
    pg = ctx.new_page()
    errs = watch(pg, 'guest320')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    chk = report['checks']
    chk['320_title_scroll_w'] = pg.evaluate("document.documentElement.scrollWidth")
    shot(pg, '06_320_ko_title_guest.png')
    for sel in ['#toLangBtn', '#toBtnGoogle', '#toBtnGuest', '#toBtnLogin']:
        chk['320_in_view ' + sel] = in_view(rect(pg, sel), 320, 568)
    # 동의 → 임명장 봉투 → 개봉
    pg.click('#toBtnGuest'); pg.wait_for_selector('#toViewConsent:not([hidden])')
    pg.select_option('#toBirthYear', '2002'); pg.check('#toAgreePrivacy'); pg.check('#toAgreeTerms')
    pg.click('#toConsentSubmit')
    pg.wait_for_selector('#openingOverlay:not([hidden])', timeout=5000)
    pg.wait_for_timeout(300)
    shot(pg, '07_320_ko_letter_envelope.png')
    pg.locator('#toEnvelope').click(force=True); pg.wait_for_timeout(950)
    r = rect(pg, '#toLetter .to-letter-paper'); chk['320_letter_paper_in_view'] = in_view(r, 320, 568)
    r = rect(pg, '#toLetterDone'); chk['320_letter_btn_in_view'] = in_view(r, 320, 568)
    chk['320_letter_scroll_w'] = pg.evaluate("document.documentElement.scrollWidth")
    shot(pg, '08_320_ko_letter_open.png')
    chk['console_errors_guest320'] = errs
    ctx.close()


# ------------------------------------------------------------------ C. 390×844 EN
def scenario_guest_en(browser):
    ctx = new_ctx(browser, 390, 844, lang='en')
    pg = ctx.new_page()
    errs = watch(pg, 'guest390en')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    chk = report['checks']
    chk['en_title_lang'] = pg.evaluate("document.documentElement.lang")
    chk['en_title_text'] = pg.evaluate("document.getElementById('toViewHome').innerText.replace(/\\s+/g,' ').trim()")
    chk['en_title_has_hangul'] = pg.evaluate("/[가-힣]/.test(document.getElementById('screen-title').innerText)")
    shot(pg, '09_390_en_title_guest.png')
    pg.click('#toBtnGuest'); pg.wait_for_selector('#toViewConsent:not([hidden])')
    pg.wait_for_timeout(320)
    shot(pg, '09b_390_en_title_consent.png')
    pg.select_option('#toBirthYear', '2002'); pg.check('#toAgreePrivacy'); pg.check('#toAgreeTerms')
    pg.click('#toConsentSubmit')
    pg.wait_for_selector('#openingOverlay:not([hidden])', timeout=5000)
    pg.wait_for_timeout(300)
    chk['en_envelope_text'] = pg.evaluate("document.getElementById('toEnvelopeHint').innerText.replace(/\\s+/g,' ').trim()")
    shot(pg, '09c_390_en_letter_envelope.png')
    pg.locator('#toEnvelope').click(force=True); pg.wait_for_timeout(950)
    chk['en_letter_title'] = pg.evaluate("document.getElementById('toLetterTitle').textContent")
    chk['en_letter_has_hangul'] = pg.evaluate("/[가-힣]/.test(document.getElementById('toLetter').innerText)")
    shot(pg, '10_390_en_letter_open.png')
    # 인사도 영어로
    pg.click('#toLetterDone'); pg.wait_for_timeout(350)
    pg.click('.game-dock [data-go="map"]')
    pg.wait_for_selector('.rt-talk', state='visible', timeout=4000)
    pg.wait_for_timeout(700)
    chk['en_rina_greeting'] = pg.evaluate("document.querySelector('.rt-line').textContent")
    shot(pg, '11_390_en_rina_greeting.png')
    so = skip_overlap(pg); chk['390_en_greeting_skip_overlap'] = so
    chk['390_en_greeting_skip_no_hud_overlap'] = (so.get('total') == 0 and so.get('in_view') is True)
    chk['console_errors_guest390en'] = errs
    ctx.close()


# ------------------------------------------------------------------ D. 기존 계정(튜토리얼 완료) 로그인 유지
def scenario_return_existing(browser):
    old_tour = {'started': True, 'done': True, 'skipped': True, 'step': 'done', 'line': 1, 'run': 1700000000000,
                'revision': 9, 'attempts': 0, 'first': None, 'partner': True, 'shifts': 4, 'worked': True,
                'bought': True, 'placed': True, 'attended': True}
    prof = profile({'coins': 1234, 'tickets': 3, 'tries': 120, 'shiftsCompleted': 4, 'coinsEarned': 1234,
                    'peakCoins': 1234, 'got': {'siamese': 2}, 'found': {'siamese': True},
                    'residentTour': old_tour})
    st = {
        'claw_town_orig_v1:account': json.dumps(acc(ACC_ID_OLD, '꼴초시은')),
        'claw_town_orig_v1:saveOwner': json.dumps(ACC_ID_OLD),
        'claw_town_orig_v1:profile': json.dumps(prof),
        'claw_town_orig_v1:townGuide:' + ACC_ID_OLD: json.dumps(True),
    }
    ctx = new_ctx(browser, 390, 844, storage=st)
    pg = ctx.new_page()
    errs = watch(pg, 'existing')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    chk = report['checks']
    chk['return_view_visible'] = pg.evaluate("!document.getElementById('toViewReturn').hidden && document.getElementById('toViewHome').hidden")
    chk['return_greet_nick'] = pg.evaluate("document.getElementById('toGreetNick').textContent")
    chk['return_home_hidden'] = pg.evaluate("document.getElementById('toViewHome').hidden")
    shot(pg, '12_390_ko_title_return.png')
    pg.click('#toBtnStart'); pg.wait_for_timeout(900)
    chk['existing_start_screen'] = pg.evaluate("document.querySelector('.screen.active')?.id")
    chk['existing_letter_overlay_hidden'] = pg.evaluate("document.getElementById('openingOverlay').hidden")
    chk['existing_tour_not_held'] = pg.evaluate("!window.ClawOpening.pending()")
    chk['existing_nick_kept'] = pg.evaluate("ClawCloud.account?.nickname")
    chk['existing_coins_kept'] = pg.evaluate("ClawTown.game.state.coins")
    chk['existing_daily_banner_or_guide'] = pg.evaluate("!document.getElementById('dailyBannerModal').classList.contains('hidden') || document.getElementById('townGuide').open")
    shot(pg, '13_390_ko_existing_myroom.png')
    # 계정 전환 / 로그아웃 → 비로그인 타이틀
    pg.evaluate("ClawTown.game.showScreen('title')"); pg.wait_for_timeout(300)
    pg.click('#toBtnSwitch'); pg.wait_for_timeout(500)
    chk['logout_back_to_home'] = pg.evaluate("!document.getElementById('toViewHome').hidden && !!document.getElementById('toViewReturn').hidden")
    chk['logout_clears_account'] = pg.evaluate("ClawCloud.account === null")
    chk['console_errors_existing'] = errs
    ctx.close()


# ------------------------------------------------------------------ E. 신규 로그인 계정 → 임명장 → 리나 → 기존 튜토리얼 연결
def scenario_return_new_account(browser):
    new_tour = {'started': True, 'workshopWelcome': True, 'run': 1790000000000, 'revision': 0, 'step': 'arrival',
                'line': 1, 'attempts': 0, 'first': None, 'partner': False, 'shifts': 0, 'worked': False,
                'bought': False, 'placed': False, 'attended': False, 'done': False, 'skipped': False}
    prof = profile({'residentTour': new_tour})
    st = {
        'claw_town_orig_v1:account': json.dumps(acc(ACC_ID_NEW, '리나테스트')),
        'claw_town_orig_v1:saveOwner': json.dumps(ACC_ID_NEW),
        'claw_town_orig_v1:profile': json.dumps(prof),
    }
    ctx = new_ctx(browser, 390, 844, storage=st)
    pg = ctx.new_page()
    errs = watch(pg, 'newacc')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    chk = report['checks']
    chk['newacc_title_return_nick'] = pg.evaluate("document.getElementById('toGreetNick').textContent")
    chk['newacc_tour_held_on_title'] = pg.evaluate("window.ClawOpening.holdTour() === true")
    pg.click('#toBtnStart')
    pg.wait_for_selector('#openingOverlay:not([hidden])', timeout=5000)
    pg.wait_for_timeout(350)
    chk['newacc_letter_on_myroom'] = True
    shot(pg, '14_390_ko_newacc_letter_envelope.png')
    pg.locator('#toEnvelope').click(force=True); pg.wait_for_timeout(950)
    shot(pg, '15_390_ko_newacc_letter_open.png')
    pg.click('#toLetterDone'); pg.wait_for_timeout(400)
    chk['newacc_tour_still_held'] = pg.evaluate("ClawTown.game.state.residentTour.step === 'arrival' && window.ClawOpening.holdTour() === true")
    pg.click('.game-dock [data-go="map"]')
    pg.wait_for_selector('.rt-talk', state='visible', timeout=4000)
    pg.wait_for_timeout(800)
    chk['newacc_rina_greeting'] = pg.evaluate("document.querySelector('.rt-line').textContent")
    shot(pg, '16_390_ko_newacc_rina_greeting.png')
    # 인사 마치기 → 기존 리나 튜토리얼(arrival 2번째 줄) 연결
    pg.click('.rt-talk'); pg.wait_for_timeout(120); pg.click('.rt-talk'); pg.wait_for_timeout(900)
    chk['newacc_tour_connected_step'] = pg.evaluate("ClawTown.game.state.residentTour.step")
    chk['newacc_tour_connected_line'] = pg.evaluate("ClawTown.game.state.residentTour.line")
    chk['newacc_tour_line_text'] = pg.evaluate("document.querySelector('.rt-line')?.textContent || ''")
    chk['newacc_tour_talk_visible'] = pg.evaluate("!document.getElementById('residentTour').hidden && !document.querySelector('.rt-talk').hidden")
    shot(pg, '17_390_ko_newacc_tour_connected.png')
    so = skip_overlap(pg); chk['390_ko_tour_connected_skip_overlap'] = so
    chk['390_ko_tour_connected_skip_no_hud_overlap'] = (so.get('total') == 0 and so.get('in_view') is True)
    chk['console_errors_newacc'] = errs
    ctx.close()


# ------------------------------------------------------------------ F. 기존 게스트 세이브(놀이 기록 있음) → 임명장 없음
def scenario_existing_guest(browser):
    old_prof = profile({'coins': 90, 'tries': 12, 'got': {'siamese': 2}, 'found': {'siamese': True},
                        'coinsEarned': 70, 'shiftsCompleted': 1})
    st = {'claw_town_orig_v1:profile': json.dumps(old_prof)}
    ctx = new_ctx(browser, 390, 844, storage=st)
    pg = ctx.new_page()
    errs = watch(pg, 'oldguest')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    pg.click('#toBtnGuest'); pg.wait_for_selector('#toViewConsent:not([hidden])')
    pg.select_option('#toBirthYear', '1999'); pg.check('#toAgreePrivacy'); pg.check('#toAgreeTerms')
    pg.click('#toConsentSubmit')
    pg.wait_for_selector('#screen-myroom.active', timeout=6000)
    pg.wait_for_timeout(700)
    chk = report['checks']
    chk['oldguest_no_letter'] = pg.evaluate("document.getElementById('openingOverlay').hidden")
    chk['oldguest_opening_pending_false'] = pg.evaluate("window.ClawOpening.pending() === false")
    chk['oldguest_coins_kept'] = pg.evaluate("ClawTown.game.state.coins")
    chk['console_errors_oldguest'] = errs
    ctx.close()


# ------------------------------------------------------------------ G. 320×568 KO/EN 리나 첫 인사 — '대화 종료' 버튼 겹침 0
def _small_greeting(browser, lang, tag):
    ctx = new_ctx(browser, 320, 568, lang=lang)
    pg = ctx.new_page()
    errs = watch(pg, 'greet320' + lang)
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    pg.click('#toBtnGuest'); pg.wait_for_selector('#toViewConsent:not([hidden])')
    pg.select_option('#toBirthYear', '2002'); pg.check('#toAgreePrivacy'); pg.check('#toAgreeTerms')
    pg.click('#toConsentSubmit')
    pg.wait_for_selector('#openingOverlay:not([hidden])', timeout=5000)
    pg.wait_for_timeout(300)
    pg.locator('#toEnvelope').click(force=True); pg.wait_for_timeout(950)
    pg.click('#toLetterDone'); pg.wait_for_timeout(400)
    pg.click('.game-dock [data-go="map"]')
    pg.wait_for_selector('.rt-talk', state='visible', timeout=4000)
    pg.wait_for_timeout(900)
    chk = report['checks']
    chk[tag + '_greeting_text'] = pg.evaluate("document.querySelector('.rt-line').textContent")
    chk[tag + '_scroll_w'] = pg.evaluate("document.documentElement.scrollWidth")
    shot(pg, tag + '_rina_greeting.png')
    so = skip_overlap(pg); chk[tag + '_skip_overlap'] = so
    chk[tag + '_skip_no_hud_overlap'] = (so.get('total') == 0 and so.get('in_view') is True)
    chk['console_errors_' + tag] = errs
    ctx.close()


def scenario_small_greetings(browser):
    _small_greeting(browser, 'ko', '18_320_ko')
    _small_greeting(browser, 'en', '19_320_en')


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for fn in (scenario_guest_390, scenario_guest_320, scenario_guest_en, scenario_return_existing, scenario_return_new_account, scenario_existing_guest, scenario_small_greetings):
            try:
                fn(browser)
            except Exception as e:
                report['errors'].append('%s: %r' % (fn.__name__, e))
        browser.close()
    # 콘솔 오류 집계
    all_errs = {k: v for k, v in report['checks'].items() if k.startswith('console_errors_') and v}
    report['console_errors_total'] = sum(len(v) for v in all_errs.values())
    with open(os.path.join(OUT, 'report.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
    print(json.dumps(report, ensure_ascii=False, indent=1))
    if report['errors'] or report['console_errors_total']:
        sys.exit(1)


if __name__ == '__main__':
    main()
