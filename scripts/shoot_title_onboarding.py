"""타이틀·로딩·임명장 오프닝 — 로컬 스크린샷 & 자동 검증 (feat/title-onboarding-v1 · TitleOnboardV7)

usage: python3 scripts/shoot_title_onboarding.py [출력폴더]
기본 출력: /workspace/screenshots/title_onboarding_v5
(Linux 에서 chromium 공유 라이브러리: LD_LIBRARY_PATH=/workspace/browserlibs/usr/lib/x86_64-linux-gnu)

검증하는 흐름
  A. 390×844 KO (게스트 신규): 로딩 → 타이틀(비로그인) → Google 게이트(동의 시트 먼저) → 최초 동의(출생연도 미저장)
     → 마이룸 → 임명장 봉투 → 개봉(도장) → 마이룸 밖(마을 지도) → 리나 첫 인사 → 재접속(동의 기록 재사용)
  B. 320×568 KO: 타이틀 / 임명장 개봉 (잘림 0)
  C. 390×844 EN: 타이틀 / 동의 / 임명장 개봉 (영어 문구)
  D. 390×844 KO (기존 계정 로그인 유지, 튜토리얼 완료 · 꼴초시은): 인사 배지 → 시작 → 임명장 없음
  E. 390×844 KO (신규 로그인 계정): 임명장 → 리나 첫 인사 → 기존 리나 튜토리얼(arrival 2번째 줄) 연결
  F. 390×844 KO (기존 게스트 세이브): 최초 동의 → 마이룸, 임명장 없음
  G. 320×568 KO/EN 리나 첫 인사: '대화 종료' 버튼이 HUD·대화 상자와 겹침 0
  H. 390×844 KO 만 14세 미만(올해-10): ageOk:false · birthYear 키 없음 · 게스트 계속(무한 루프 0)
     · 인게임 회원가입 모달 제출 차단(안내 메시지 · RPC 0 · 계정 미생성)
  I. 390×844 KO 경계 연도(올해-14): 생일 전 → ageOk:false(게스트) / 생일 후 → ageOk:true 통과 · birthYear 없음
  J. 문서 버전 불일치(terms·privacy old-v0 · v1 birthYear 기록 · 작년 만 14세 미만 기록) → 재동의 시트 재노출
  K. 예약어 닉네임 변경: changeNickname('시은') 차단(RPC 0) · changeNickname('꼴초시은') 허용(RPC 호출)
  L. 320·390 KO/EN 봉투 '나중에 볼게요' → pending 해제(배너 표시) · 마이룸 재진입 시 재권유 · 봉투를 열기 전에는 리나 인사 없음
  M. 390×844 EN 만 14세 미만: Google 버튼 차단 토스트(영어) · OAuth 미호출 · 회원가입 폼 차단 문구(영어)
  N. 작년 ageOk:false(checkedYear=YEAR-1) 연도 경계(PR #49 모모 의견 2): isAgeBlocked false · needsAgeRecheck true
     → Google 버튼: 재확인 안내 토스트(틀린 '만 14세 미만' 미노출) + 동의 시트 재오픈 · OAuth 미호출
     → 인게임 회원가입 모달 제출: RPC 0 · 가입 모달 닫힘 · 재확인 안내 + 동의 시트 재오픈 → 재확인 뒤 올해 ageOk:true
     → EN: 재확인 안내 토스트·폼 오류 영어 · 올해 ageOk:false: 기존과 같은 만 14세 미만 차단 유지
  O. 임명장 원화(assets/ui/opening-letter.webp = PR #48 715f63f letter.webp, 720×900) — 390 KO · 390 EN · 320 KO · 320 EN:
     naturalWidth 720 · naturalHeight 900 · 4xx 0 · 꽃 인장 잔재(붉은 잉크) 0(인장 자리 554~683×723~843 + 안쪽 프레임),
     시장/MAYOR 도장 중심 (83.5%, 85.8%) · 폭 17% · 오른쪽 안쪽 선(약 93.5%)과 여유(레이아웃 원 · 회전 바운딩박스 · 스크린샷 픽셀 3가지),
     본문이 안쪽 프레임·성 그림 아래 안 · 도장과 겹침 0 · 종이 넘침 0 · EN 인장 'MAYOR' 가 안쪽 원을 넘지 않음
  P. 동작 줄이기(prefers-reduced-motion): 봉투를 열면 도장이 430ms 기다리지 않고 바로 표시 · 애니메이션 none
  + Google 버튼 준비 중 안내(동의 기록 있음일 때) · 기존 계정 로그인 모달 · 예약어 차단(시은/라라/admin/ADMIN), 꼴초시은 허용
  + 리나 첫 인사 '대화 종료' 버튼 겹침(390·320 KO/EN, 튜토리얼 연결 후) = 0
  + 모든 캡처에서 가로 넘침(scrollWidth > innerWidth) 0
  + 예약어 102개 목록 검증(JS 파일 ↔ RESERVED_NICKNAMES_FINAL.md · 브라우저 isReserved 전수)
  + 콘솔 error / pageerror / 로컬 4xx 0
"""
import datetime, functools, json, os, re, sys, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else '/workspace/screenshots/title_onboarding_v5'
os.makedirs(OUT, exist_ok=True)
TODAY = datetime.date.today()
YEAR = TODAY.year


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

STUB = r"""
window.__rpcCalls = [];
window.supabase = { createClient: () => ({
  from(){ return this; }, select(){ return this; }, order(){ return this; }, limit(){ return Promise.resolve({data:[],error:null}); },
  eq(){ return this; }, neq(){ return this; }, gt(){ return this; }, gte(){ return this; }, lte(){ return this; }, lt(){ return this; }, in(){ return this; }, is(){ return this; }, ilike(){ return this; }, filter(){ return this; },
  update(){ return this; }, insert(){ return Promise.resolve({data:null,error:null}); }, upsert(){ return Promise.resolve({data:null,error:null}); },
  maybeSingle(){ return Promise.resolve({data:null,error:null}); }, single(){ return Promise.resolve({data:null,error:null}); },
  delete(){ return this; },
  rpc: async (name, params) => {
    try { (window.__rpcCalls = window.__rpcCalls || []).push(name); } catch (e) {}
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


CONSENT_LS_KEY = 'claw_town_orig_v1:onboardingConsentV1'


def consent_rec(**over):
    """현재 스키마(v2) 동의 기록 기본값 — 테스트에서 필요한 필드만 덮어쓴다."""
    rec = {
        'v': 2, 'privacy': 'claw-privacy-v1', 'terms': 'terms-draft-v1', 'ageOk': True,
        'checkedAt': '2026-12-26T00:00:00.000Z', 'checkedYear': YEAR,
    }
    rec.update(over)
    return rec


def read_consent(pg):
    rec = pg.evaluate("JSON.parse(localStorage.getItem(%s))" % json.dumps(CONSENT_LS_KEY))
    # 실제 저장값을 확인하고, 예전 필드가 남은 기록은 보고서에 복사하지 않는다.
    if not isinstance(rec, dict) or not rec:
        raise AssertionError('Missing consent record')
    if 'birthYear' in rec or 'at' in rec:
        raise AssertionError('Unexpected legacy consent field')
    return rec


def seed(storage):
    # 같은 페이지 안에서 새로고침(reload)할 때는 처음 심은 저장소를 그대로 둔다
    lines = ['try {', "if (!sessionStorage.getItem('__seeded')) {"]
    lines.append("localStorage.clear();")
    for k, v in storage.items():
        lines.append('localStorage.setItem(%s, %s);' % (json.dumps(k), json.dumps(v)))
    lines.append("sessionStorage.setItem('__seeded','1'); }")
    lines.append('} catch (e) {}')
    return '\n'.join(lines)


def new_ctx(browser, w, h, lang='ko', storage=None, reduced=False):
    ctx = browser.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True,
                              device_scale_factor=2, locale='ko-KR', timezone_id='Asia/Seoul',
                              reduced_motion='reduce' if reduced else 'no-preference')
    init = STUB + '\n' + seed(storage or {}) + '\ntry { localStorage.setItem("clawtown_lang", %s); } catch(e){}' % json.dumps(lang)
    ctx.add_init_script(init)
    # 외부 CDN(supabase-js)은 빈 스크립트로 채워 콘솔 네트워크 오류 0 — supabase 는 STUB 이 대신한다
    ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else (
        r.fulfill(status=200, content_type='application/javascript', body='')
        if 'supabase' in r.request.url else r.abort()))
    return ctx


report = {'checks': {}, 'shots': [], 'errors': [], 'scroll_overflows': [], 'reserved': {}, 'static': {}}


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
    dims = pg.evaluate("({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")
    if dims['sw'] > dims['iw']:
        report['scroll_overflows'].append({'shot': name, **dims})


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


def guest_consent(pg, year='2002', check_retry=False):
    pg.click('#toBtnGuest')
    pg.wait_for_selector('#toViewConsent:not([hidden])')
    pg.select_option('#toBirthYear', year)
    pg.check('#toAgreePrivacy')
    pg.check('#toAgreeTerms')
    pg.wait_for_timeout(80)
    if check_retry:
        # 이 페이지에서 동의 기록 쓰기만 한 번 실패시킨 뒤 실제 저장 경로로 재시도한다.
        pg.evaluate("""() => {
            const driver = ClawTown.storage.driver;
            const original = driver.set;
            driver.set = function(key, value) {
                if (key === ClawTown.storage.namespace + 'onboardingConsentV1') {
                    driver.set = original;
                    return false;
                }
                return original.call(this, key, value);
            };
        }""")
        pg.click('#toConsentSubmit')
        pg.wait_for_selector('#toConsentErr.on', timeout=2000)
        assert pg.locator('#toViewConsent').is_visible()
        assert pg.locator('#toConsentErr').inner_text().strip()
        assert pg.evaluate("key => localStorage.getItem(key) === null", CONSENT_LS_KEY)
    pg.click('#toConsentSubmit')
    pg.wait_for_selector('#screen-myroom.active', timeout=6000)


# ------------------------------------------------------------------ 임명장 원화(letter.webp) 검증 도우미
LETTER_JS = r"""async () => {
  const paper = document.querySelector('.to-letter-paper');
  const st = document.querySelector('.to-stamp');
  const pr = paper.getBoundingClientRect();
  const rr = b => ({x:+b.x.toFixed(2), y:+b.y.toFixed(2), w:+b.width.toFixed(2), h:+b.height.toFixed(2), right:+b.right.toFixed(2), bottom:+b.bottom.toFixed(2)});
  const out = {paper: rr(pr), win: {w: innerWidth, h: innerHeight}, dpr: devicePixelRatio};
  const m = getComputedStyle(paper).backgroundImage.match(/url\("(.*)"\)/);
  const img = new Image();
  img.src = m ? m[1] : '';
  await new Promise((ok, bad) => { img.onload = ok; img.onerror = () => bad(new Error('letter.webp load failed')); });
  out.img = {file: decodeURIComponent(img.src.split('/').slice(-1)[0]), nw: img.naturalWidth, nh: img.naturalHeight};
  const W = img.naturalWidth, H = img.naturalHeight;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', {willReadFrequently: true}); cx.drawImage(img, 0, 0);
  const d = cx.getImageData(0, 0, W, H).data;
  const px = (x, y) => { const i = (y * W + x) * 4; return [d[i], d[i+1], d[i+2], d[i+3]]; };
  const isLine = (x, y) => { const [R, G, B, A] = px(x, y); return A > 100 && R - G > 22 && R - B > 28; };
  const rCols = [], lCols = [], tRows = [], bRows = [];
  for (let x = 3; x <= 120; x++) if (isLine(x, 450)) lCols.push(x);
  for (let x = 560; x <= W - 4; x++) if (isLine(x, 450)) rCols.push(x);
  for (let y = 3; y <= 200; y++) if (isLine(200, y)) tRows.push(y);
  for (let y = H - 160; y <= H - 4; y++) if (isLine(200, y)) bRows.push(y);
  out.lines = {right: [Math.min(...rCols), Math.max(...rCols)], left: [Math.min(...lCols), Math.max(...lCols)],
               top: [Math.min(...tRows), Math.max(...tRows)], bottom: [Math.min(...bRows), Math.max(...bRows)]};
  // 꼭대기 성 그림의 맨 아래(y) — 안쪽 위 선(91~94)보다 아래로 내려온 그림 부분
  let castleBottom = 0;
  for (let x = 300; x <= 420; x += 4) for (let y = 96; y < 200; y++) if (isLine(x, y)) castleBottom = Math.max(castleBottom, y);
  out.castle_bottom = castleBottom;
  // 꽃 인장 잔재: 인장이 있던 자리(540~670 × 710~838 — 오른쪽 안쪽 선 674~684 와 모서리 장식 842+ 는 제외)와
  // 안쪽 프레임 전체(70~670 × 115~838 — 모서리 장식·테두리 선 제외)에서 붉은 잉크 픽셀
  const ink = (x, y) => { const [R, G, B, A] = px(x, y); return A > 100 && R - G > 45 && R - B > 40 && R > 150; };
  let sealPx = 0, innerPx = 0;
  for (let y = 710; y <= 838; y++) for (let x = 554; x <= 670; x++) if (ink(x, y)) sealPx++;
  for (let y = 115; y <= 838; y++) for (let x = 70; x <= 670; x++) if (ink(x, y)) innerPx++;
  out.ink = {flower_area: sealPx, inner_frame: innerPx};
  // 도장 — 회전 전 레이아웃 박스(offset*) 기준 중심·폭 %, 화면 바운딩 박스
  const off = {l: st.offsetLeft, t: st.offsetTop, w: st.offsetWidth, h: st.offsetHeight};
  const cs = getComputedStyle(st);
  const bbox = st.getBoundingClientRect();
  const cxv = pr.x + off.l, cyv = pr.y + off.t, rad = off.w / 2;
  const lineX = pr.x + pr.width * (out.lines.right[0] / W);
  const lineB = pr.y + pr.height * (out.lines.bottom[0] / H);
  out.stamp = {
    offset: off, center_pct: [+(off.l / pr.width * 100).toFixed(2), +(off.t / pr.height * 100).toFixed(2)],
    width_pct: +(off.w / pr.width * 100).toFixed(2), font_size: cs.fontSize, opacity: cs.opacity, transform: cs.transform,
    animation: cs.animationName, text: st.innerText.trim(), is_stamped: document.getElementById('toLetter').classList.contains('is-stamped'),
    circle: {left: +(cxv - rad).toFixed(2), top: +(cyv - rad).toFixed(2), right: +(cxv + rad).toFixed(2), bottom: +(cyv + rad).toFixed(2)},
    dom_bbox: rr(bbox),
    right_line_css: +lineX.toFixed(2), right_line_ratio: +(out.lines.right[0] / W).toFixed(4),
    circle_right_margin: +(lineX - (cxv + rad)).toFixed(2), dom_bbox_right_margin: +(lineX - bbox.right).toFixed(2),
    bottom_line_css: +lineB.toFixed(2), circle_bottom_margin: +(lineB - (cyv + rad)).toFixed(2)
  };
  const sp = st.querySelector('span');
  const sr = document.createRange(); sr.selectNodeContents(sp);
  out.stamp.inner_ring = {w: sp.clientWidth, scroll_w: sp.scrollWidth, text_w: +sr.getBoundingClientRect().width.toFixed(2)};
  // 본문 글자 실제 범위(Range) — 안쪽 프레임 안인지 · 도장과 겹치는지
  const frame = {left: pr.x + pr.width * (out.lines.left[1] / W), right: lineX, top: pr.y + pr.height * (out.lines.top[1] / H), bottom: lineB};
  const textRect = el => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return {x:+b.x.toFixed(2), y:+b.y.toFixed(2), w:+b.width.toFixed(2), h:+b.height.toFixed(2), right:+b.right.toFixed(2), bottom:+b.bottom.toFixed(2)}; };
  const bodies = paper.querySelectorAll('.to-letter-body');
  const texts = {h2: textRect(paper.querySelector('h2')), body1: textRect(bodies[0]), body2: textRect(bodies[1]), sign: textRect(paper.querySelector('.to-letter-sign'))};
  let inside = true; const margins = {};
  for (const k of Object.keys(texts)) {
    const t = texts[k];
    margins[k] = {left: +(t.x - frame.left).toFixed(2), right: +(frame.right - t.right).toFixed(2), top: +(t.y - frame.top).toFixed(2), bottom: +(frame.bottom - t.bottom).toFixed(2)};
    if (t.x < frame.left - 0.5 || t.right > frame.right + 0.5 || t.y < frame.top - 0.5 || t.bottom > frame.bottom + 0.5) inside = false;
  }
  out.frame = {left: +frame.left.toFixed(2), top: +frame.top.toFixed(2), right: +frame.right.toFixed(2), bottom: +frame.bottom.toFixed(2)};
  out.texts = texts; out.text_margins = margins; out.text_inside_frame = inside;
  out.h2_below_castle = texts.h2.y >= pr.y + pr.height * (out.castle_bottom / H) - 0.5;
  out.sign_vs_stamp_gap = +((cxv - rad) - texts.sign.right).toFixed(2);
  out.body2_vs_stamp_gap = +((cyv - rad) - texts.body2.bottom).toFixed(2);
  out.paper_overflow = {scroll_h: paper.scrollHeight, client_h: paper.clientHeight, scroll_w: paper.scrollWidth, client_w: paper.clientWidth};
  out.paper_anim = getComputedStyle(paper).animationName;
  return out;
}"""


def _letter_pixels(png_path, paper, line_ratio, dpr):
    """스크린샷 픽셀에서 도장 빨간 잉크의 실제 범위(CSS px) — 안쪽 오른쪽 선(x 94% 안쪽)과 닿는지."""
    import numpy as np
    from PIL import Image
    a = np.asarray(Image.open(png_path).convert('RGB')).astype(int)
    x0 = max(0, int(paper['x'] * dpr)); x1 = min(a.shape[1], int(paper['right'] * dpr) + 1)
    y0 = max(0, int(paper['y'] * dpr)); y1 = min(a.shape[0], int(paper['bottom'] * dpr) + 1)
    sub = a[y0:y1, x0:x1]
    R, G, B = sub[..., 0], sub[..., 1], sub[..., 2]
    red = (R - G > 90) & (R - B > 55) & (R > 140)
    ys, xs = np.where(red)
    line_x = paper['x'] + paper['w'] * line_ratio
    if len(xs) == 0:
        return {'found': 0, 'line_x': round(line_x, 2)}
    xc = (xs + x0) / dpr; yc = (ys + y0) / dpr
    return {
        'found': int(len(xs)), 'left': round(float(xc.min()), 2), 'right': round(float(xc.max()), 2),
        'top': round(float(yc.min()), 2), 'bottom': round(float(yc.max()), 2),
        'line_x': round(line_x, 2), 'right_margin_css': round(float(line_x - xc.max()), 2),
        'line_overlap_px': int((xc > line_x).sum()),
        'inside_circle': bool(abs((xc.min() + xc.max()) / 2 - (paper['x'] + paper['w'] * 0.835)) < 12),
    }


def letter_art_check(pg, tag, shot_name):
    """임명장 원화·도장·본문 배치 검증 결과를 report['letter'][tag] 에 남긴다(스크린샷 픽셀 분석 포함)."""
    a = pg.evaluate(LETTER_JS)
    a['pixels'] = _letter_pixels(os.path.join(OUT, shot_name), a['paper'], a['lines']['right'][0] / a['img']['nw'], a['dpr'])
    st = a['stamp']
    a['ok'] = {
        'img_720x900': a['img']['nw'] == 720 and a['img']['nh'] == 900,
        'no_seal_remnant': a['ink']['flower_area'] == 0 and a['ink']['inner_frame'] == 0,
        'stamp_center_83_5_85_8': abs(st['center_pct'][0] - 83.5) <= 0.3 and abs(st['center_pct'][1] - 85.8) <= 0.3,
        'stamp_width_17': abs(st['width_pct'] - 17.0) <= 0.4,
        'stamp_stamped_opacity': st['is_stamped'] and st['opacity'] == '1',
        'circle_clear_of_line': st['circle_right_margin'] > 1.0,
        'dom_bbox_clear_of_line': st['dom_bbox_right_margin'] > 0.4,
        'pixel_clear_of_line': a['pixels'].get('found', 0) > 0 and a['pixels']['line_overlap_px'] == 0 and a['pixels']['right_margin_css'] > 1.0,
        'text_inside_frame': a['text_inside_frame'],
        'h2_below_castle': a['h2_below_castle'],
        'text_not_over_stamp': a['sign_vs_stamp_gap'] > 0 and a['body2_vs_stamp_gap'] > 0,
        'stamp_text_fits_ring': st['inner_ring']['scroll_w'] <= st['inner_ring']['w'] and st['inner_ring']['text_w'] <= st['inner_ring']['w'] - 2,
        'no_paper_overflow': a['paper_overflow']['scroll_h'] <= a['paper_overflow']['client_h'] + 1 and a['paper_overflow']['scroll_w'] <= a['paper_overflow']['client_w'] + 1,
    }
    a['ok_all'] = all(a['ok'].values())
    report.setdefault('letter', {})[tag] = a
    return a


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
    # Google 버튼: 동의 기록이 없으면 OAuth·안내보다 먼저 동의 시트를 띄운다(동의·연령 게이트)
    pg.click('#toBtnGoogle'); pg.wait_for_timeout(180)
    chk['google_gate_opens_consent'] = pg.evaluate("!document.getElementById('toViewConsent').hidden && document.getElementById('toViewHome').hidden")
    chk['google_gate_note_still_hidden'] = pg.evaluate("document.getElementById('toGoogleNote').hidden")
    shot(pg, '02b_390_ko_title_google_gate_consent.png')
    pg.click('#toConsentCancel'); pg.wait_for_timeout(200)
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
    pg.select_option('#toBirthYear', str(YEAR - 14))
    pg.wait_for_timeout(100)
    chk['boundary_ask_visible'] = pg.evaluate("!document.getElementById('toBirthdayAsk').hidden")
    # 동의 완료 → 마이룸 → 임명장 봉투
    pg.select_option('#toBirthYear', '2002')
    pg.check('#toAgreePrivacy'); pg.check('#toAgreeTerms')
    pg.click('#toConsentSubmit')
    pg.wait_for_selector('#screen-myroom.active', timeout=6000)
    rec = read_consent(pg)
    chk['guest_consent_record'] = rec
    chk['guest_consent_no_birthyear'] = ('birthYear' not in rec)
    chk['guest_consent_keys'] = sorted(rec.keys()) if rec else None
    chk['guest_consent_ageOk_true'] = bool(rec and rec.get('ageOk') is True and rec.get('checkedYear') == YEAR)
    chk['guest_consent_helpers'] = pg.evaluate("ClawTitleOnboarding.isAgeOk() === true && ClawTitleOnboarding.isAgeBlocked() === false && ClawTitleOnboarding.hasConsentRecord() === true")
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
    letter_art_check(pg, '390_ko', '04_390_ko_letter_open.png')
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
    # 동의 기록이 유효한 상태에서는 Google 버튼이 기존처럼 준비 중 안내를 띄운다
    pg.click('#toBtnGoogle'); pg.wait_for_timeout(150)
    chk['google_note_visible_after_consent'] = pg.evaluate("!document.getElementById('toGoogleNote').hidden && document.getElementById('toViewHome').hidden === false")
    shot(pg, '02e_390_ko_title_google_notice.png')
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
    letter_art_check(pg, '320_ko', '08_320_ko_letter_open.png')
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
    chk['en_consent_note'] = pg.evaluate("document.querySelector('#toViewConsent .to-note').textContent")
    shot(pg, '09b_390_en_title_consent.png')
    pg.select_option('#toBirthYear', '2002'); pg.check('#toAgreePrivacy'); pg.check('#toAgreeTerms')
    pg.click('#toConsentSubmit')
    pg.wait_for_selector('#openingOverlay:not([hidden])', timeout=5000)
    rec = read_consent(pg)
    chk['en_consent_no_birthyear'] = bool(rec and ('birthYear' not in rec) and rec.get('ageOk') is True)
    pg.wait_for_timeout(300)
    chk['en_envelope_text'] = pg.evaluate("document.getElementById('toEnvelopeHint').innerText.replace(/\\s+/g,' ').trim()")
    shot(pg, '09c_390_en_letter_envelope.png')
    pg.locator('#toEnvelope').click(force=True); pg.wait_for_timeout(950)
    chk['en_letter_title'] = pg.evaluate("document.getElementById('toLetterTitle').textContent")
    chk['en_letter_has_hangul'] = pg.evaluate("/[가-힣]/.test(document.getElementById('toLetter').innerText)")
    shot(pg, '10_390_en_letter_open.png')
    letter_art_check(pg, '390_en', '10_390_en_letter_open.png')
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
    rec = read_consent(pg)
    chk['oldguest_consent_no_birthyear'] = bool(rec and ('birthYear' not in rec) and rec.get('ageOk') is True)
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


# ------------------------------------------------------------------ H. 만 14세 미만 → ageOk:false · 게스트 계속 · 가입 차단
def scenario_age_under14(browser):
    ctx = new_ctx(browser, 390, 844)
    pg = ctx.new_page()
    errs = watch(pg, 'under14')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    chk = report['checks']
    young = str(YEAR - 10)
    pg.click('#toBtnGuest'); pg.wait_for_selector('#toViewConsent:not([hidden])')
    pg.select_option('#toBirthYear', young)
    pg.wait_for_timeout(120)
    chk['under14_young_notice_visible'] = pg.evaluate("!document.getElementById('toAgeYoung').hidden")
    chk['under14_submit_label'] = pg.evaluate("document.getElementById('toConsentSubmit').textContent")
    shot(pg, '20a_390_ko_consent_under14.png')
    pg.check('#toAgreePrivacy'); pg.check('#toAgreeTerms')
    pg.click('#toConsentSubmit')
    pg.wait_for_selector('#screen-myroom.active', timeout=6000)
    pg.wait_for_selector('#openingOverlay:not([hidden])', timeout=4000)
    pg.wait_for_timeout(300)
    rec = read_consent(pg)
    chk['under14_consent_record'] = rec
    chk['under14_record_keys'] = sorted(rec.keys()) if rec else None
    chk['under14_record_no_birthyear'] = ('birthYear' not in rec)
    chk['under14_record_ageOk_false'] = rec.get('ageOk') is False
    chk['under14_record_checkedYear'] = rec.get('checkedYear') == YEAR
    chk['under14_helpers'] = pg.evaluate("ClawTitleOnboarding.isAgeBlocked() === true && ClawTitleOnboarding.isAgeOk() === false && ClawTitleOnboarding.hasConsentRecord() === true")
    # 게스트 플레이는 그대로 — 임명장 열기 → 마을로
    pg.locator('#toEnvelope').click(force=True); pg.wait_for_timeout(950)
    pg.click('#toLetterDone'); pg.wait_for_timeout(420)
    chk['under14_guest_letter_opened'] = pg.evaluate("ClawOpening.activeOpening().letterOpened === true")
    pg.click('.game-dock [data-go="map"]')
    pg.wait_for_selector('.rt-talk', state='visible', timeout=4000)
    pg.wait_for_timeout(700)
    chk['under14_guest_greeting'] = pg.evaluate("document.querySelector('.rt-line').textContent")
    pg.click('.rt-talk'); pg.wait_for_timeout(250)
    if pg.locator('.rt-talk').is_visible():
        pg.click('.rt-talk')
    pg.wait_for_timeout(300)
    # 인게임 회원가입 모달 → 제출 차단
    pg.evaluate("ClawCloud.open('login')")
    pg.wait_for_selector('#cloudModal[aria-hidden="false"]')
    pg.wait_for_timeout(300)
    pg.click('#cloudBody [data-auth="signup"]')
    pg.wait_for_selector('#cloudForm[data-mode=signup]')
    pg.fill('#cloudForm input[name="nick"]', '작은친구')
    pg.fill('#cloudForm input[name="pw"]', 'abcd')
    pg.fill('#cloudForm input[name="rc"]', 'AB12')
    pg.check('#cloudForm input[name="privacy"]')
    pg.evaluate("window.__rpcCalls = []")
    pg.click('#cloudForm .cloud-submit'); pg.wait_for_timeout(300)
    chk['under14_signup_error'] = pg.evaluate("document.getElementById('cloudErr').textContent")
    chk['under14_signup_blocked'] = chk['under14_signup_error'] == '만 14세 미만은 계정을 만들 수 없어요. 게스트로 플레이해 주세요.'
    chk['under14_signup_no_rpc'] = pg.evaluate("!(window.__rpcCalls || []).includes('signup_player_with_privacy')")
    chk['under14_signup_still_guest'] = pg.evaluate("ClawCloud.account === null")
    chk['under14_signup_form_still_open'] = pg.evaluate("!!document.querySelector('#cloudForm[data-mode=signup]')")
    shot(pg, '20_390_ko_age_under14_signup_blocked.png')
    # 같은 해 ageOk:false 기록 — 재접속해도 동의 시트 무한 루프 없이 게스트로 바로 진입
    pg.evaluate("document.getElementById('cloudClose').click()"); pg.wait_for_timeout(350)
    pg.reload(wait_until='domcontentloaded')
    wait_title(pg)
    pg.click('#toBtnGuest'); pg.wait_for_timeout(500)
    chk['under14_relaunch_screen'] = pg.evaluate("document.querySelector('.screen.active')?.id")
    chk['under14_relaunch_no_consent_sheet'] = pg.evaluate("document.getElementById('toViewConsent').hidden")
    chk['under14_relaunch_no_loop'] = (chk['under14_relaunch_screen'] == 'screen-myroom' and chk['under14_relaunch_no_consent_sheet'] is True)
    chk['console_errors_under14'] = errs
    ctx.close()


# ------------------------------------------------------------------ I. 경계 연도(올해-14) 생일 전/후
def scenario_age_boundary(browser):
    chk = report['checks']
    year = str(YEAR - 14)
    # (1) 생일 전 → 만 14세 미만과 같은 'young' 판정 → 게스트만
    ctx = new_ctx(browser, 390, 844)
    pg = ctx.new_page()
    errs = watch(pg, 'boundaryNo')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    pg.click('#toBtnGuest'); pg.wait_for_selector('#toViewConsent:not([hidden])')
    pg.select_option('#toBirthYear', year); pg.wait_for_timeout(120)
    chk['boundary_ask_visible'] = pg.evaluate("!document.getElementById('toBirthdayAsk').hidden")
    pg.select_option('#toBirthdayPassed', 'no'); pg.wait_for_timeout(120)
    chk['boundary_no_young_notice'] = pg.evaluate("!document.getElementById('toAgeYoung').hidden")
    chk['boundary_no_submit_label'] = pg.evaluate("document.getElementById('toConsentSubmit').textContent")
    shot(pg, '21a_390_ko_consent_boundary_before_birthday.png')
    pg.check('#toAgreePrivacy'); pg.check('#toAgreeTerms'); pg.click('#toConsentSubmit')
    pg.wait_for_selector('#screen-myroom.active', timeout=6000); pg.wait_for_timeout(250)
    rec = read_consent(pg)
    chk['boundary_no_record'] = rec
    chk['boundary_no_ageOk_false_nobirthyear'] = bool(rec and rec.get('ageOk') is False and ('birthYear' not in rec))
    chk['boundary_no_blocked'] = pg.evaluate("ClawTitleOnboarding.isAgeBlocked() === true && ClawTitleOnboarding.isAgeOk() === false")
    chk['console_errors_boundaryNo'] = errs
    ctx.close()
    # (2) 생일 후 → 통과(ageOk:true) · birthYear 없음
    ctx = new_ctx(browser, 390, 844)
    pg = ctx.new_page()
    errs = watch(pg, 'boundaryYes')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    pg.click('#toBtnGuest'); pg.wait_for_selector('#toViewConsent:not([hidden])')
    pg.select_option('#toBirthYear', year); pg.wait_for_timeout(120)
    pg.select_option('#toBirthdayPassed', 'yes'); pg.wait_for_timeout(120)
    chk['boundary_yes_young_notice_hidden'] = pg.evaluate("document.getElementById('toAgeYoung').hidden")
    chk['boundary_yes_submit_label'] = pg.evaluate("document.getElementById('toConsentSubmit').textContent")
    shot(pg, '21b_390_ko_consent_boundary_after_birthday.png')
    pg.check('#toAgreePrivacy'); pg.check('#toAgreeTerms'); pg.click('#toConsentSubmit')
    pg.wait_for_selector('#screen-myroom.active', timeout=6000); pg.wait_for_timeout(250)
    rec = read_consent(pg)
    chk['boundary_yes_record'] = rec
    chk['boundary_yes_ageOk_true_nobirthyear'] = bool(rec and rec.get('ageOk') is True and ('birthYear' not in rec) and rec.get('checkedYear') == YEAR)
    chk['boundary_yes_age_ok_helper'] = pg.evaluate("ClawTitleOnboarding.isAgeOk() === true && ClawTitleOnboarding.isAgeBlocked() === false")
    chk['console_errors_boundaryYes'] = errs
    ctx.close()


# ------------------------------------------------------------------ J. 문서 버전 불일치·구버전 기록 → 재동의 시트
def scenario_version_mismatch(browser):
    chk = report['checks']
    cases = [
        ('terms_old', dict(consent_rec(terms='old-v0')), True),
        ('privacy_old', dict(consent_rec(privacy='old-v0')), False),
        ('legacy_v1_birthyear', {'v': 1, 'birthYear': 1999, 'ageOk': True, 'privacy': 'claw-privacy-v1',
                                 'terms': 'terms-draft-v1', 'at': 1700000000000}, False),
        ('under14_last_year', dict(consent_rec(ageOk=False, checkedYear=YEAR - 1)), False),
    ]
    for name, rec, take_shot in cases:
        st = {CONSENT_LS_KEY: json.dumps(rec)}
        ctx = new_ctx(browser, 390, 844, storage=st)
        pg = ctx.new_page()
        errs = watch(pg, 'vmis_' + name)
        pg.goto(BASE, wait_until='domcontentloaded')
        wait_title(pg)
        chk['vmis_' + name + '_hasConsentRecord'] = pg.evaluate("ClawTitleOnboarding.hasConsentRecord()")
        pg.click('#toBtnGuest'); pg.wait_for_timeout(450)
        chk['vmis_' + name + '_consent_sheet_shown'] = pg.evaluate("!document.getElementById('toViewConsent').hidden && document.querySelector('.screen.active')?.id === 'screen-title'")
        chk['vmis_' + name + '_not_entered_game'] = pg.evaluate("document.querySelector('.screen.active')?.id !== 'screen-myroom'")
        if name == 'legacy_v1_birthyear':
            after = read_consent(pg)
            chk['vmis_legacy_v1_birthyear_stripped'] = bool(after is not None and ('birthYear' not in after) and ('at' not in after))
        if take_shot:
            shot(pg, '21c_390_ko_version_mismatch_consent_reshown.png')
        chk['console_errors_vmis_' + name] = errs
        ctx.close()


# ------------------------------------------------------------------ K. 예약어 닉네임 변경 (changeNickname)
def scenario_nickname_change(browser):
    old_tour = {'started': True, 'done': True, 'skipped': True, 'step': 'done', 'line': 1, 'run': 1700000000000,
                'revision': 9, 'attempts': 0, 'first': None, 'partner': True, 'shifts': 4, 'worked': True,
                'bought': True, 'placed': True, 'attended': True}
    prof = profile({'coins': 1234, 'tries': 120, 'got': {'siamese': 2}, 'found': {'siamese': True}, 'residentTour': old_tour})
    st = {
        'claw_town_orig_v1:account': json.dumps(acc(ACC_ID_OLD, '꼴초시은')),
        'claw_town_orig_v1:saveOwner': json.dumps(ACC_ID_OLD),
        'claw_town_orig_v1:profile': json.dumps(prof),
        'claw_town_orig_v1:townGuide:' + ACC_ID_OLD: json.dumps(True),
    }
    ctx = new_ctx(browser, 390, 844, storage=st)
    pg = ctx.new_page()
    errs = watch(pg, 'nickchange')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    chk = report['checks']
    chk['nickchange_account'] = pg.evaluate("ClawCloud.account?.nickname")
    pg.evaluate("window.__rpcCalls = []")
    r_block = pg.evaluate("ClawCloud.changeNickname('pw1234', '시은')")
    chk['nickchange_reserved_blocked'] = bool(r_block and r_block.get('ok') is False and '사용할 수 없는 닉네임' in (r_block.get('error') or ''))
    chk['nickchange_reserved_error'] = (r_block or {}).get('error')
    chk['nickchange_reserved_no_rpc'] = pg.evaluate("!(window.__rpcCalls || []).includes('change_nickname')")
    r_admin = pg.evaluate("ClawCloud.changeNickname('pw1234', 'ADMIN')")
    chk['nickchange_admin_case_insensitive_blocked'] = bool(r_admin and r_admin.get('ok') is False and '사용할 수 없는 닉네임' in (r_admin.get('error') or ''))
    pg.evaluate("window.__rpcCalls = []")
    r_allow = pg.evaluate("ClawCloud.changeNickname('pw1234', '꼴초시은')")
    chk['nickchange_allowed_not_reserved_error'] = not ('사용할 수 없는 닉네임' in ((r_allow or {}).get('error') or ''))
    chk['nickchange_allowed_called_rpc'] = pg.evaluate("(window.__rpcCalls || []).includes('change_nickname')")
    chk['nickchange_allowed_result'] = r_allow
    chk['console_errors_nickchange'] = errs
    ctx.close()


# ------------------------------------------------------------------ L. 봉투 '나중에 볼게요' → pending 해제 · 재권유 · 인사는 개봉 후에만
LATER_CASES = ((390, 844, 'ko'), (320, 568, 'ko'), (390, 844, 'en'), (320, 568, 'en'))


def later_prefix(width, lang):
    # 기존 390 KO 보고서 키 유지
    return '' if (width, lang) == (390, 'ko') else f'{width}_{lang}_'


def scenario_envelope_later(browser):
    for width, height, lang in LATER_CASES:
        tag = f'{width}_{lang}'
        ctx = new_ctx(browser, width, height, lang=lang)
        checks = {}
        try:
            _check_envelope_later(ctx, tag, checks)
        except Exception as exc:
            report['errors'].append(f'envelope_later_{tag}: {exc!r}')
        finally:
            prefix = later_prefix(width, lang)
            report['checks'].update({prefix + k: v for k, v in checks.items()})
            ctx.close()


def _check_envelope_later(ctx, tag, chk):
    pg = ctx.new_page()
    report['checks']['console_errors_later' + ('' if tag == '390_ko' else '_' + tag)] = watch(pg, 'later_' + tag)
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    guest_consent(pg, '2002', check_retry=True)
    chk['later_consent_retry_saved'] = pg.evaluate(
        "key => JSON.parse(localStorage.getItem(key))?.ageOk === true", CONSENT_LS_KEY)
    pg.wait_for_selector('#openingOverlay:not([hidden])', timeout=4000)
    pg.wait_for_timeout(300)
    # '나중에 볼게요'
    pg.click('#toEnvelopeLater'); pg.wait_for_timeout(400)
    chk['later_overlay_hidden'] = pg.evaluate("document.getElementById('openingOverlay').hidden")
    chk['later_deferred_true'] = pg.evaluate("ClawOpening.deferred() === true")
    chk['later_pending_false'] = pg.evaluate("ClawOpening.pending() === false && ClawOpening.holdTour() === false")
    chk['later_not_done_not_opened'] = pg.evaluate("(() => { const r = ClawOpening.activeOpening(); return r && r.done === false && r.letterOpened === false; })()")
    # 그 세션에서는 첫 방문 배너가 막히지 않는다 (opening-deferred → scheduleDailyBanner)
    try:
        pg.wait_for_selector('#dailyBannerModal:not(.hidden)', timeout=3500)
        banner_shown = True
    except Exception:
        banner_shown = False
    chk['later_daily_banner_shown'] = banner_shown and pg.evaluate("!document.getElementById('dailyBannerModal').classList.contains('hidden')")
    shot(pg, f'23_{tag}_envelope_later_daily_banner.png')
    if banner_shown:
        pg.click('#dailyBannerClose'); pg.wait_for_timeout(350)
        chk['later_banner_closed'] = pg.evaluate("document.getElementById('dailyBannerModal').classList.contains('hidden')")
    # 계정 창을 닫은 뒤 예약된 봉투 재확인(250ms)까지 기다린다.
    pg.evaluate("ClawCloud.open('login')")
    pg.wait_for_selector('#cloudModal[aria-hidden="false"]')
    pg.click('#cloudClose')
    pg.wait_for_selector('#cloudModal.hidden', state='attached')
    pg.wait_for_timeout(450)
    chk['later_account_close_keeps_deferred'] = pg.evaluate(
        "document.getElementById('openingOverlay').hidden && ClawOpening.deferred()"
        " && !ClawOpening.pending() && !ClawOpening.holdTour()")
    # 마을로 나가도 봉투를 열기 전에는 리나 인사가 뜨지 않는다
    pg.click('.game-dock [data-go="map"]'); pg.wait_for_timeout(800)
    chk['later_no_greeting_before_letter'] = not pg.locator('.rt-talk').is_visible()
    # 마이룸 재진입 → 봉투를 다시 권한다
    pg.click('.game-dock [data-go="myroom"]'); pg.wait_for_timeout(600)
    chk['later_reentry_envelope_shown'] = pg.evaluate("!document.getElementById('openingOverlay').hidden")
    chk['later_reentry_deferred_reset'] = pg.evaluate("ClawOpening.deferred() === false && ClawOpening.pending() === true")
    shot(pg, f'24_{tag}_envelope_reprompt.png')
    # 다시 '나중에' → 이번에는 봉투를 열어 임명장을 받는다
    pg.click('#toEnvelopeLater'); pg.wait_for_timeout(350)
    chk['later_second_pending_false'] = pg.evaluate("ClawOpening.pending() === false")
    pg.click('.game-dock [data-go="map"]'); pg.wait_for_timeout(500)
    pg.click('.game-dock [data-go="myroom"]'); pg.wait_for_timeout(600)
    chk['later_second_reentry_shown'] = pg.evaluate("!document.getElementById('openingOverlay').hidden")
    pg.locator('#toEnvelope').click(force=True); pg.wait_for_timeout(950)
    pg.click('#toLetterDone'); pg.wait_for_timeout(420)
    chk['later_letter_opened'] = pg.evaluate("ClawOpening.activeOpening().letterOpened === true")
    pg.click('.game-dock [data-go="map"]')
    pg.wait_for_selector('.rt-talk', state='visible', timeout=4000)
    pg.wait_for_timeout(700)
    chk['later_greeting_after_open'] = pg.evaluate("document.querySelector('.rt-line').textContent")
    shot(pg, f'25_{tag}_later_then_open_greeting.png')
    pg.click('.rt-talk'); pg.wait_for_timeout(250)
    if pg.locator('.rt-talk').is_visible():
        pg.click('.rt-talk')
    pg.wait_for_timeout(350)
    chk['later_opening_done'] = pg.evaluate("ClawOpening.activeOpening().done === true")


# ------------------------------------------------------------------ M. EN 만 14세 미만 — Google 차단 · 가입 폼 차단 문구
def scenario_en_age_gate(browser):
    st = {CONSENT_LS_KEY: json.dumps(consent_rec(ageOk=False))}
    ctx = new_ctx(browser, 390, 844, lang='en', storage=st)
    pg = ctx.new_page()
    errs = watch(pg, 'enAge')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    chk = report['checks']
    pg.evaluate("(() => { window.__googleCalls = 0; ClawCloud.signInWithGoogle = function(){ window.__googleCalls++; }; return true; })()")
    pg.click('#toBtnGoogle'); pg.wait_for_timeout(250)
    chk['en_age_google_blocked_toast'] = pg.evaluate("document.getElementById('toast').textContent")
    chk['en_age_google_not_called'] = pg.evaluate("window.__googleCalls === 0")
    chk['en_age_google_no_consent_sheet'] = pg.evaluate("document.getElementById('toViewConsent').hidden")
    shot(pg, '22_390_en_age_under14_google_blocked.png')
    # 게스트로는 바로 들어간다(같은 해 ageOk:false 기록) → 인게임 가입 폼 차단 문구 영어
    pg.click('#toBtnGuest'); pg.wait_for_timeout(500)
    chk['en_age_guest_enters_directly'] = pg.evaluate("document.querySelector('.screen.active')?.id")
    chk['en_age_no_consent_sheet'] = pg.evaluate("document.getElementById('toViewConsent').hidden")
    # 신규 게스트라 임명장 봉투가 떠 있다 — '나중에'로 닫고(세션 배너 해제) 모달을 연다
    pg.wait_for_selector('#openingOverlay:not([hidden])', timeout=4000)
    pg.click('#toEnvelopeLater'); pg.wait_for_timeout(400)
    pg.evaluate("ClawCloud.open('login')")
    pg.wait_for_selector('#cloudModal[aria-hidden="false"]')
    pg.wait_for_timeout(300)
    pg.click('#cloudBody [data-auth="signup"]')
    pg.wait_for_selector('#cloudForm[data-mode=signup]')
    pg.fill('#cloudForm input[name="nick"]', 'tinyfriend')
    pg.fill('#cloudForm input[name="pw"]', 'abcd')
    pg.fill('#cloudForm input[name="rc"]', 'AB12')
    pg.check('#cloudForm input[name="privacy"]')
    pg.evaluate("window.__rpcCalls = []")
    pg.click('#cloudForm .cloud-submit'); pg.wait_for_timeout(350)
    chk['en_age_signup_error'] = pg.evaluate("document.getElementById('cloudErr').textContent")
    chk['en_age_signup_error_is_en'] = chk['en_age_signup_error'] == "Under 14 can't create an account. Please play as a guest."
    chk['en_age_signup_no_rpc'] = pg.evaluate("!(window.__rpcCalls || []).includes('signup_player_with_privacy')")
    shot(pg, '22b_390_en_age_under14_signup_blocked.png')
    chk['console_errors_enAge'] = errs
    ctx.close()


# ------------------------------------------------------------------ N. 작년 ageOk:false(checkedYear=YEAR-1) — 올해 재확인 안내 + 동의 시트 재오픈 (모모 id=238 의견 2)
RECHECK_KO = '올해 연령 확인이 다시 필요해요. 생년월일 확인 화면을 열어 드릴게요.'
RECHECK_EN = "We need to re-check your age for this year. We'll open the birth-date check for you."
UNDER14_KO = '만 14세 미만은 계정을 만들 수 없어요. 게스트로 플레이해 주세요.'


def scenario_age_recheck(browser):
    chk = report['checks']
    stale = dict(consent_rec(ageOk=False, checkedYear=YEAR - 1))

    # (1) 390×844 KO 타이틀 — 헬퍼 경계 · Google 버튼 → 재확인 안내 + 동의 시트(틀린 '만 14세 미만' 없음)
    ctx = new_ctx(browser, 390, 844, storage={CONSENT_LS_KEY: json.dumps(stale)})
    pg = ctx.new_page()
    errs = watch(pg, 'recheckKo')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    chk['recheck_last_year_helpers'] = pg.evaluate(
        "ClawTitleOnboarding.isAgeBlocked() === false && ClawTitleOnboarding.needsAgeRecheck() === true"
        " && ClawTitleOnboarding.isAgeOk() === false && ClawTitleOnboarding.hasConsentRecord() === false")
    pg.evaluate("(() => { window.__googleCalls = 0; ClawCloud.signInWithGoogle = function(){ window.__googleCalls++; }; return true; })()")
    pg.click('#toBtnGoogle'); pg.wait_for_timeout(300)
    chk['recheck_google_toast'] = pg.evaluate("document.getElementById('toast').textContent")
    chk['recheck_google_toast_is_recheck'] = (chk['recheck_google_toast'] == RECHECK_KO)
    chk['recheck_google_toast_not_under14'] = ('만 14세 미만' not in (chk['recheck_google_toast'] or ''))
    chk['recheck_google_not_called'] = pg.evaluate("window.__googleCalls === 0")
    chk['recheck_google_consent_sheet'] = pg.evaluate(
        "document.querySelector('.screen.active')?.id === 'screen-title'"
        " && !document.getElementById('toViewConsent').hidden && document.getElementById('toViewHome').hidden"
        " && document.getElementById('cloudModal').classList.contains('hidden')")
    shot(pg, '26_390_ko_age_recheck_google_toast_consent.png')
    # 시트 취소 → 홈 · 게스트 버튼도 (작년 기록은 올해 유효하지 않으니) 동의 시트 재노출
    pg.click('#toConsentCancel'); pg.wait_for_timeout(200)
    chk['recheck_consent_cancel_home'] = pg.evaluate("!document.getElementById('toViewHome').hidden && document.getElementById('toViewConsent').hidden")
    pg.click('#toBtnGuest'); pg.wait_for_timeout(250)
    chk['recheck_guest_reopens_consent'] = pg.evaluate("!document.getElementById('toViewConsent').hidden && document.getElementById('toViewHome').hidden")
    # 재확인 완료(2002년생 → 올해 만 14세 이상) → 마이룸 · 기록이 올해 ageOk:true 로 갱신
    pg.select_option('#toBirthYear', '2002'); pg.check('#toAgreePrivacy'); pg.check('#toAgreeTerms')
    pg.click('#toConsentSubmit')
    pg.wait_for_selector('#screen-myroom.active', timeout=6000); pg.wait_for_timeout(250)
    rec = read_consent(pg)
    chk['recheck_resolved_record'] = rec
    chk['recheck_resolved_ok'] = bool(rec and rec.get('ageOk') is True and rec.get('checkedYear') == YEAR)
    chk['recheck_resolved_helpers'] = pg.evaluate(
        "ClawTitleOnboarding.isAgeBlocked() === false && ClawTitleOnboarding.needsAgeRecheck() === false && ClawTitleOnboarding.isAgeOk() === true")
    chk['console_errors_recheckKo'] = errs
    ctx.close()

    # (2) 390×844 KO 인게임 회원가입 모달 — 작년 기록 → RPC 0 · 틀린 문구 X · 재확인 안내 + 시트 재오픈 · 모달 닫힘
    ctx = new_ctx(browser, 390, 844, storage={CONSENT_LS_KEY: json.dumps(stale)})
    pg = ctx.new_page()
    errs = watch(pg, 'recheckForm')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    # 해가 바뀌는 중 이미 마이룸에 있던 상태를 재현 — 동의 기록은 작년 그대로
    pg.evaluate("ClawTown.game.showScreen('myroom'); ClawCloud.open('login');")
    pg.wait_for_selector('#cloudModal[aria-hidden="false"]')
    pg.wait_for_timeout(300)
    pg.click('#cloudBody [data-auth="signup"]')
    pg.wait_for_selector('#cloudForm[data-mode=signup]')
    pg.fill('#cloudForm input[name="nick"]', '해넘김친구')
    pg.fill('#cloudForm input[name="pw"]', 'abcd')
    pg.fill('#cloudForm input[name="rc"]', 'AB12')
    pg.check('#cloudForm input[name="privacy"]')
    pg.evaluate("(() => { window.__rpcCalls = []; window.__googleCalls = 0; ClawCloud.signInWithGoogle = function(){ window.__googleCalls++; }; return true; })()")
    pg.click('#cloudForm .cloud-submit'); pg.wait_for_timeout(500)
    chk['recheck_form_cloud_err'] = pg.evaluate("document.getElementById('cloudErr')?.textContent || ''")
    chk['recheck_form_toast'] = pg.evaluate("document.getElementById('toast').textContent")
    chk['recheck_form_toast_is_recheck'] = (chk['recheck_form_toast'] == RECHECK_KO)
    chk['recheck_form_cloud_err_is_recheck'] = (chk['recheck_form_cloud_err'] == RECHECK_KO)
    chk['recheck_form_no_under14_text'] = pg.evaluate(
        "!document.body.innerText.includes('만 14세 미만은 계정을 만들 수 없어요')"
        " && !document.getElementById('toast').textContent.includes('만 14세 미만')")
    chk['recheck_form_no_rpc'] = pg.evaluate("!(window.__rpcCalls || []).includes('signup_player_with_privacy')")
    chk['recheck_form_no_google'] = pg.evaluate("window.__googleCalls === 0")
    chk['recheck_form_still_guest'] = pg.evaluate("ClawCloud.account === null")
    chk['recheck_form_modal_closed'] = pg.evaluate(
        "document.getElementById('cloudModal').classList.contains('hidden') && document.getElementById('cloudModal').getAttribute('aria-hidden') === 'true'")
    chk['recheck_form_consent_sheet'] = pg.evaluate(
        "document.querySelector('.screen.active')?.id === 'screen-title' && !document.getElementById('toViewConsent').hidden")
    chk['recheck_form_record_still_last_year'] = pg.evaluate(
        "ClawTitleOnboarding.needsAgeRecheck() === true && ClawTitleOnboarding.isAgeBlocked() === false")
    shot(pg, '27_390_ko_age_recheck_signup_form_to_consent.png')
    # 재확인 시트에서 2002년생으로 동의 → 마이룸 복귀 · 올해 ageOk:true
    pg.select_option('#toBirthYear', '2002'); pg.check('#toAgreePrivacy'); pg.check('#toAgreeTerms')
    pg.click('#toConsentSubmit')
    pg.wait_for_selector('#screen-myroom.active', timeout=6000); pg.wait_for_timeout(250)
    chk['recheck_form_after_consent_screen'] = pg.evaluate("document.querySelector('.screen.active')?.id")
    chk['recheck_form_after_consent_ageOk'] = pg.evaluate(
        "ClawTitleOnboarding.isAgeOk() === true && ClawTitleOnboarding.isAgeBlocked() === false && ClawTitleOnboarding.needsAgeRecheck() === false")
    chk['console_errors_recheckForm'] = errs
    ctx.close()

    # (3) 390×844 EN — 재확인 안내 문구 영어
    ctx = new_ctx(browser, 390, 844, lang='en', storage={CONSENT_LS_KEY: json.dumps(stale)})
    pg = ctx.new_page()
    errs = watch(pg, 'recheckEn')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    pg.evaluate("(() => { window.__googleCalls = 0; ClawCloud.signInWithGoogle = function(){ window.__googleCalls++; }; return true; })()")
    pg.click('#toBtnGoogle'); pg.wait_for_timeout(300)
    chk['recheck_en_google_toast'] = pg.evaluate("document.getElementById('toast').textContent")
    chk['recheck_en_google_toast_is_en'] = (chk['recheck_en_google_toast'] == RECHECK_EN)
    chk['recheck_en_google_not_called'] = pg.evaluate("window.__googleCalls === 0")
    chk['recheck_en_consent_sheet'] = pg.evaluate("!document.getElementById('toViewConsent').hidden && document.querySelector('.screen.active')?.id === 'screen-title'")
    shot(pg, '28_390_en_age_recheck_google_toast_consent.png')
    pg.click('#toConsentCancel'); pg.wait_for_timeout(200)
    pg.evaluate("ClawTown.game.showScreen('myroom'); ClawCloud.open('login');")
    pg.wait_for_selector('#cloudModal[aria-hidden="false"]')
    pg.wait_for_timeout(300)
    pg.click('#cloudBody [data-auth="signup"]')
    pg.wait_for_selector('#cloudForm[data-mode=signup]')
    pg.fill('#cloudForm input[name="nick"]', 'newyearfriend')
    pg.fill('#cloudForm input[name="pw"]', 'abcd')
    pg.fill('#cloudForm input[name="rc"]', 'AB12')
    pg.check('#cloudForm input[name="privacy"]')
    pg.evaluate("window.__rpcCalls = [];")
    pg.click('#cloudForm .cloud-submit'); pg.wait_for_timeout(500)
    chk['recheck_en_form_cloud_err'] = pg.evaluate("document.getElementById('cloudErr')?.textContent || ''")
    chk['recheck_en_form_toast'] = pg.evaluate("document.getElementById('toast').textContent")
    chk['recheck_en_form_toast_is_en'] = (chk['recheck_en_form_toast'] == RECHECK_EN)
    chk['recheck_en_form_cloud_err_to_en'] = (chk['recheck_en_form_cloud_err'] == RECHECK_EN)
    chk['recheck_en_form_no_rpc'] = pg.evaluate("!(window.__rpcCalls || []).includes('signup_player_with_privacy')")
    chk['recheck_en_form_sheet'] = pg.evaluate("!document.getElementById('toViewConsent').hidden && document.querySelector('.screen.active')?.id === 'screen-title'")
    chk['console_errors_recheckEn'] = errs
    ctx.close()

    # (4) 390×844 KO 올해 ageOk:false — 기존과 동일하게 '만 14세 미만' 차단(Google 0회) · needsAgeRecheck false
    ctx = new_ctx(browser, 390, 844, storage={CONSENT_LS_KEY: json.dumps(dict(consent_rec(ageOk=False)))})
    pg = ctx.new_page()
    errs = watch(pg, 'recheckThisYear')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    chk['thisyear_helpers'] = pg.evaluate(
        "ClawTitleOnboarding.isAgeBlocked() === true && ClawTitleOnboarding.needsAgeRecheck() === false"
        " && ClawTitleOnboarding.isAgeOk() === false && ClawTitleOnboarding.hasConsentRecord() === true")
    pg.evaluate("(() => { window.__googleCalls = 0; ClawCloud.signInWithGoogle = function(){ window.__googleCalls++; }; return true; })()")
    pg.click('#toBtnGoogle'); pg.wait_for_timeout(250)
    chk['thisyear_google_toast'] = pg.evaluate("document.getElementById('toast').textContent")
    chk['thisyear_google_blocked_under14'] = (chk['thisyear_google_toast'] == UNDER14_KO)
    chk['thisyear_google_not_called'] = pg.evaluate("window.__googleCalls === 0")
    chk['thisyear_google_no_consent_sheet'] = pg.evaluate("document.getElementById('toViewConsent').hidden")
    chk['console_errors_recheckThisYear'] = errs
    ctx.close()


# ------------------------------------------------------------------ O. 320×568 EN 임명장 (영문 인장 MAYOR)
def scenario_letter_320_en(browser):
    ctx = new_ctx(browser, 320, 568, lang='en')
    pg = ctx.new_page()
    errs = watch(pg, 'letter320en')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    pg.click('#toBtnGuest'); pg.wait_for_selector('#toViewConsent:not([hidden])')
    pg.select_option('#toBirthYear', '2002'); pg.check('#toAgreePrivacy'); pg.check('#toAgreeTerms')
    pg.click('#toConsentSubmit')
    pg.wait_for_selector('#openingOverlay:not([hidden])', timeout=5000)
    pg.wait_for_timeout(300)
    pg.locator('#toEnvelope').click(force=True); pg.wait_for_timeout(950)
    chk = report['checks']
    r = rect(pg, '#toLetter .to-letter-paper'); chk['320_en_letter_paper_in_view'] = in_view(r, 320, 568)
    r = rect(pg, '#toLetterDone'); chk['320_en_letter_btn_in_view'] = in_view(r, 320, 568)
    chk['320_en_letter_has_hangul'] = pg.evaluate("/[가-힣]/.test(document.getElementById('toLetter').innerText)")
    chk['320_en_stamp_text'] = pg.evaluate("document.querySelector('.to-stamp').innerText.trim()")
    shot(pg, '29_320_en_letter_open.png')
    letter_art_check(pg, '320_en', '29_320_en_letter_open.png')
    chk['console_errors_letter320en'] = errs
    ctx.close()


# ------------------------------------------------------------------ P. 동작 줄이기 — 도장이 기다리지 않고 바로 표시
def scenario_letter_reduced_motion(browser):
    ctx = new_ctx(browser, 390, 844, reduced=True)
    pg = ctx.new_page()
    errs = watch(pg, 'letterReduced')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    chk = report['checks']
    chk['reduced_motion_media'] = pg.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
    pg.click('#toBtnGuest'); pg.wait_for_selector('#toViewConsent:not([hidden])')
    pg.select_option('#toBirthYear', '2002'); pg.check('#toAgreePrivacy'); pg.check('#toAgreeTerms')
    pg.click('#toConsentSubmit')
    pg.wait_for_selector('#openingOverlay:not([hidden])', timeout=5000)
    pg.wait_for_timeout(300)
    pg.locator('#toEnvelope').click(force=True)
    pg.wait_for_timeout(80)   # 430ms 를 기다리지 않은 시점
    chk['reduced_stamp_immediate_opacity'] = pg.evaluate("getComputedStyle(document.querySelector('.to-stamp')).opacity")
    chk['reduced_stamp_immediate_class'] = pg.evaluate("document.getElementById('toLetter').classList.contains('is-stamped')")
    chk['reduced_stamp_animation'] = pg.evaluate("getComputedStyle(document.querySelector('.to-stamp')).animationName")
    chk['reduced_paper_animation'] = pg.evaluate("getComputedStyle(document.querySelector('.to-letter-paper')).animationName")
    chk['reduced_paper_opacity'] = pg.evaluate("getComputedStyle(document.querySelector('.to-letter-paper')).opacity")
    pg.wait_for_timeout(320)   # 봉투 자리표시(.to-envelope-wrap)가 260ms 에 숨어 편지가 제자리에 앉은 뒤
    shot(pg, '30_390_ko_letter_reduced_motion.png')
    letter_art_check(pg, '390_ko_reduced', '30_390_ko_letter_reduced_motion.png')
    chk['console_errors_letterReduced'] = errs
    ctx.close()


# ------------------------------------------------------------------ 예약어 102개 검증 (Python + Playwright — node 없음)
def verify_reserved(browser):
    out = report['reserved']
    js_path = os.path.join(ROOT, 'js', 'reserved-nicknames.js')
    js_src = open(js_path, encoding='utf-8').read()

    def arr(name):
        m = re.search(r'var\s+' + name + r'\s*=\s*\[(.*?)\];', js_src, re.S)
        body = re.sub(r'/\*.*?\*/', '', m.group(1), flags=re.S)
        body = re.sub(r'//[^\n]*', '', body)
        return re.findall(r"'([^']*)'", body)

    essential = arr('ESSENTIAL')
    rare = arr('RARE_TWO_CHAR')
    js_list = essential + rare
    out['essential_count'] = len(essential)
    out['rare_count'] = len(rare)
    out['js_count'] = len(js_list)
    norm = [x.strip().lower() for x in js_list]
    out['duplicates'] = sorted({x for x in norm if norm.count(x) > 1})
    out['count_102'] = (len(essential) == 52 and len(rare) == 50 and len(js_list) == 102)
    out['no_duplicates'] = (len(out['duplicates']) == 0)

    # 문서(RESERVED_NICKNAMES_FINAL.md) 대조
    doc_path = os.path.join(os.path.dirname(ROOT), 'claw-town-onboarding', 'RESERVED_NICKNAMES_FINAL.md')
    doc_tokens = None
    if os.path.exists(doc_path):
        md = open(doc_path, encoding='utf-8').read()
        sec1 = md.split('## 1.')[1].split('## 2.')[0]
        doc_essential = []
        for line in sec1.splitlines():
            if not line.startswith('- **'):
                continue
            body = line.split('**:', 1)[1]
            body = re.sub(r'\*\([^)]*\)\*', '', body)   # 괄호 주석(꼴초시은 등) 제외
            doc_essential += re.findall(r'`([^`]+)`', body)
        sec2 = md.split('## 2.')[1].split('## 3.')[0]
        doc_rare = re.findall(r'^\|\s*\d+\s*\|\s*`([^`]+)`', sec2, re.M)
        doc_tokens = doc_essential + doc_rare
        out['doc_essential_count'] = len(doc_essential)
        out['doc_rare_count'] = len(doc_rare)
        out['doc_count'] = len(doc_tokens)
        out['matches_doc'] = (sorted(x.strip().lower() for x in doc_tokens) == sorted(norm))
        if not out['matches_doc']:
            out['doc_only'] = sorted(set(x.strip().lower() for x in doc_tokens) - set(norm))[:20]
            out['js_only'] = sorted(set(norm) - set(x.strip().lower() for x in doc_tokens))[:20]
    else:
        out['doc'] = 'missing: ' + doc_path

    # 브라우저 실검증 — 102개 전수 isReserved + 대소문자/공백 변형 + 허용 목록
    ctx = new_ctx(browser, 390, 844)
    pg = ctx.new_page()
    errs = watch(pg, 'reserved')
    pg.goto(BASE, wait_until='domcontentloaded')
    wait_title(pg)
    api = pg.evaluate("""() => {
      const R = window.ClawReservedNicknames;
      const all = R.list.slice();
      const blocked = all.filter(n => !R.isReserved(n));                // 원형 그대로는 모두 막혀야
      const upperBlocked = all.filter(n => /[a-z]/i.test(n)).map(n => n.toUpperCase()).filter(n => !R.isReserved(n));
      const paddedOk = all.filter(n => !R.isReserved('  ' + n + '  '));
      const allow = ['꼴초시은', '햇빛', '미미', '레몬', '시온', '시은이2', '꼴초시은2', '클로타운 시장', '리나2', 'happy'];
      const allowNotBlocked = allow.filter(n => R.isReserved(n));       // 하나도 막히면 안 됨
      const apiOk = typeof R.count === 'number' && R.count === 102 && Array.isArray(R.list) &&
                    R.essential.length === 52 && R.rareTwoChar.length === 50;
      const cloudApi = { shieun: ClawCloud.isReservedNickname('시은'), ggolcho: ClawCloud.isReservedNickname('꼴초시은'),
                         admin: ClawCloud.isReservedNickname('ADMIN'), lala: ClawCloud.isReservedNickname('라라') };
      return { count: R.count, blocked, upperBlocked, paddedOk, allowNotBlocked, apiOk, cloudApi,
               matched: R.matched('Admin'), sample: [R.isReserved('시은'), R.isReserved('꼴초시은')] };
    }""")
    out['browser'] = api
    out['browser_all_102_blocked'] = (len(api['blocked']) == 0 and api['count'] == 102 and api['apiOk'])
    out['browser_ascii_upper_blocked'] = (len(api['upperBlocked']) == 0)
    out['browser_padded_blocked'] = (len(api['paddedOk']) == 0)
    out['browser_allowed_not_blocked'] = (len(api['allowNotBlocked']) == 0)
    out['cloud_api_ok'] = (api['cloudApi'] == {'shieun': True, 'ggolcho': False, 'admin': True, 'lala': True})
    out['console_errors_reserved'] = errs
    ctx.close()

    # 정적 확인 — cloud.js 가드 위치 · login()/저장 경로 무변경
    csrc = open(os.path.join(ROOT, 'js', 'cloud.js'), encoding='utf-8').read()
    st = report['static']
    st['has_age_blocked_error'] = 'function ageBlockedError(' in csrc
    m_signup = re.search(r'function signup\(nick, pw, rc, consent\)\{(.*?)\n  function login\(', csrc, re.S)
    st['signup_guard_first'] = bool(m_signup and 'ageBlockedError()' in m_signup.group(1)[:400])
    m_login = re.search(r'function login\(nick, pw\)\{(.*?)\n  function [a-zA-Z]+\(', csrc, re.S)
    st['login_untouched_by_age_or_reserved'] = bool(m_login and 'ageBlockedError' not in m_login.group(1) and 'reservedNicknameError' not in m_login.group(1))
    st['signup_form_guard'] = 'var ageErr = ageBlockedError();' in csrc
    st['recheck_guard_in_signup_and_form'] = (csrc.count('ageRecheckError()') >= 3 and 'reopenAgeRecheckSheet(); return;' in csrc)
    st['change_nickname_guard'] = bool(re.search(r'function changeNickname\(pw, nick\)\{\s*var reserved = reservedNicknameError\(nick\);', csrc))
    st['nick_form_guard'] = csrc.count("if (reservedNicknameError(nick)) return errEl(reservedNicknameError(nick));") >= 1
    st['signup_rpc_still_privacy'] = "p_privacy_version: consent" in csrc
    tsrc = open(os.path.join(ROOT, 'js', 'title-onboarding.js'), encoding='utf-8').read()
    st['is_age_blocked_checks_year'] = bool(re.search(r'function isAgeBlocked\(\)\{\s*var rec = readConsent\(\);\s*return !!\(rec && rec\.ageOk === false && rec\.checkedYear === currentYear\(\)\);', tsrc))
    st['needs_age_recheck_helper'] = bool(re.search(r'function needsAgeRecheck\(\)\{\s*var rec = readConsent\(\);\s*return !!\(rec && rec\.ageOk === false && rec\.checkedYear !== currentYear\(\)\);', tsrc))
    st['recheck_exports'] = all(k in tsrc for k in ['needsAgeRecheck: needsAgeRecheck', 'openAgeRecheck: openAgeRecheck', 'ageRecheckMessage'])
    st['recheck_text_i18n_en'] = ('"올해 연령 확인이 다시 필요해요. 생년월일 확인 화면을 열어 드릴게요.": "We need to re-check your age for this year.' in open(os.path.join(ROOT, 'js', 'i18n-en.js'), encoding='utf-8').read())
    html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
    cssrc = open(os.path.join(ROOT, 'css', 'title-onboarding.css'), encoding='utf-8').read()
    st['opening_assets_current'] = opening_assets_current(html)
    st['letter_webp_asset'] = os.path.exists(os.path.join(ROOT, 'assets', 'ui', 'opening-letter.webp'))
    st['letter_css_applied'] = ('url(../assets/ui/opening-letter.webp)' in cssrc and 'aspect-ratio: 4 / 5' in cssrc
                                and 'left: 83.5%; top: 85.8%' in cssrc and 'width: 17%; aspect-ratio: 1 / 1' in cssrc
                                and 'translate(-50%, -50%) rotate(-9deg) scale(1)' in cssrc and 'container-type: inline-size' in cssrc)
    st['letter_preloaded'] = "'assets/ui/opening-letter.webp'" in tsrc.split('var LOAD_IMAGES')[1].split('];')[0]
    st['letter_reduced_motion_immediate'] = ("matchMedia('(prefers-reduced-motion: reduce)')" in tsrc and 'if (reducedMotion) stampNow();' in tsrc
                                             and 'setTimeout(stampNow, 430)' in tsrc)
    st['title_consent_fields'] = all(k in tsrc for k in ['checkedAt', 'checkedYear', 'ageOk: ok', 'TERMS_VERSION'])
    st['google_guard_before_flag'] = tsrc.index('function startGoogle(){') < tsrc.index('if (GOOGLE_AUTH_ENABLED) {', tsrc.index('function startGoogle(){'))
    st['npc_warn'] = "console.warn('[title-onboarding] NpcDialogue.show failed', e)" in tsrc
    st['opening_deferred_event'] = "claw:opening-deferred" in tsrc and "claw:opening-deferred" in open(os.path.join(ROOT, 'js', 'game.js'), encoding='utf-8').read()


def opening_assets_current(html):
    expected = {
        'css/title-onboarding.css': 'TitleOnboardV5',
        'js/title-onboarding.js': 'TitleOnboardV7',
        'js/i18n-en.js': 'TitleLetter1',
        'js/encounter.js': 'OpeningGuard1',
        'js/cloud.js': 'TitleOnboardV4',
    }
    urls = re.findall(r'<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"', html)
    return all([u for u in urls if u.split('?')[0] == path] == [path + '?v=' + version]
               for path, version in expected.items())


def required_failures(report):
    required = (
        'guest_consent_no_birthyear', 'en_consent_no_birthyear', 'oldguest_consent_no_birthyear',
        'under14_record_no_birthyear', 'boundary_no_ageOk_false_nobirthyear',
        'boundary_yes_ageOk_true_nobirthyear', 'vmis_legacy_v1_birthyear_stripped',
    )
    later_checks = (
        'later_consent_retry_saved', 'later_deferred_true', 'later_pending_false', 'later_not_done_not_opened',
        'later_no_greeting_before_letter', 'later_second_pending_false',
        'later_second_reentry_shown', 'later_letter_opened',
        'later_overlay_hidden', 'later_account_close_keeps_deferred', 'later_reentry_envelope_shown',
        'later_reentry_deferred_reset', 'later_opening_done',
    )
    required += tuple(later_prefix(w, lang) + k for w, _, lang in LATER_CASES for k in later_checks)
    failures = [k for k in required if report['checks'].get(k) is not True]
    if report['static'].get('opening_assets_current') is not True:
        failures.append('opening_assets_current')
    return failures


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for fn in (scenario_guest_390, scenario_guest_320, scenario_guest_en, scenario_return_existing,
                   scenario_return_new_account, scenario_existing_guest, scenario_small_greetings,
                   scenario_age_under14, scenario_age_boundary, scenario_version_mismatch,
                   scenario_nickname_change, scenario_envelope_later, scenario_en_age_gate,
                   scenario_age_recheck, scenario_letter_320_en, scenario_letter_reduced_motion, verify_reserved):
            try:
                fn(browser)
            except Exception as e:
                report['errors'].append('%s: %r' % (fn.__name__, e))
        browser.close()
    # 콘솔 오류 집계
    all_errs = {k: v for k, v in report['checks'].items() if k.startswith('console_errors_') and v}
    report['console_errors_total'] = sum(len(v) for v in all_errs.values())
    report['required_failures'] = required_failures(report)
    report['reserved_all_ok'] = all(report['reserved'].get(k) for k in (
        'count_102', 'no_duplicates', 'matches_doc', 'browser_all_102_blocked', 'browser_ascii_upper_blocked',
        'browser_padded_blocked', 'browser_allowed_not_blocked', 'cloud_api_ok')) if report['reserved'] else False
    letter = report.get('letter') or {}
    report['letter_ok'] = bool(letter) and all(v.get('ok_all') for v in letter.values())
    report['letter_ok_map'] = {k: v.get('ok') for k, v in letter.items()}
    with open(os.path.join(OUT, 'report.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
    print(json.dumps(report, ensure_ascii=False, indent=1))
    if (report['errors'] or report['console_errors_total'] or report['scroll_overflows'] or not report['reserved_all_ok']
            or report['required_failures'] or not report['letter_ok']):
        sys.exit(1)


if __name__ == '__main__':
    main()
