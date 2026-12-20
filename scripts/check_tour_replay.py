"""튜토리얼 다시 보기 — 화면 전환·버튼 라벨 검수.

사용: python3 scripts/check_tour_replay.py [out_dir] [base_url]

- ① 내 정보(프로필 창)에서 안내서를 열고 '리나 마을 안내 다시 보기'를 누르면
     안내서·프로필 창이 닫히고 첫 장면 배경이 마을 지도(map)로 바뀌는지
- ② 리나 장면 15개(대사 43줄)가 장면마다 맞는 화면으로 바뀌고,
     마지막 장면(bye)이 아니면 마지막 줄 버튼이 '다음 ▶', 마지막 장면만 '마치기 ♥'인지
- ③ '에단 정원 안내 다시 보기'를 누르면 정원(garden) 화면으로 바뀌고,
     1~9단계 마지막 줄은 '다음 ▶', 10단계 마지막 줄만 '마치기 ♥'인지
- ④ 다시 보기 동안·뒤에 진행 상태(tour)·보상(코인·티켓·인형·정원 씨앗)이 그대로인지
- ⑤ 영어 모드에서 버튼 라벨이 Next ▶ / Finish ♥ 로 번역되는지
- ⑥ 콘솔·페이지 예외 0건

외부 Supabase 요청은 가로채 401로 돌려보내 실제 계정·DB에 아무것도 쓰지 않는다.
"""
import os
import re
import sys
import json
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'screenshots/tour_replay/local')
os.makedirs(OUT, exist_ok=True)

class _Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

if len(sys.argv) > 2:
    BASE = sys.argv[2]
else:
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(_Quiet, directory=ROOT))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    BASE = 'http://127.0.0.1:%d/' % server.server_address[1]

results = []
def check(name, ok, detail=''):
    results.append({'check': name, 'ok': bool(ok), 'detail': detail})
    print(('PASS ' if ok else 'FAIL ') + name + (' — ' + str(detail) if detail else ''))

FAKE_ACCOUNT = {
    'id': '00000000-0000-4000-8000-000000000000',
    'token': 'local-test-token',
    'nickname': '테스트',
    'title_id': None,
    'title_badge': None,
}

SEED_JS = """(acc) => {
  const d = new Date();
  const day = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  localStorage.setItem('claw_town_orig_v1:dailyBannerSeen', JSON.stringify(day));
  localStorage.setItem('claw_town_orig_v1:account', JSON.stringify(acc));
  localStorage.setItem('claw_town_orig_v1:townGuide:' + acc.id, 'true');
}"""

GARDEN_DONE_JS = """() => {
  const g = ClawGarden.garden();
  g.tour = { started: true, currentStep: 11, step: 11, done: true, completed: true,
    skipped: false, granted: true, seedGiftClaimed: true, line: 0,
    events: { first_secret_plant: true, all_plots_unlocked: true, watering_can_max: true,
      plant_dex_50: true, plant_dex_100: true } };
  return ClawGarden.save();
}"""

STATE_JS = """() => {
  const g = ClawTown.game;
  const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o && o[k]]));
  return {
    residentTour: g.state.residentTour,
    coins: g.state.coins,
    tickets: g.state.tickets,
    got: g.state.got,
    shifts: g.state.shiftsCompleted,
    garden: pick(ClawGarden.garden(), ['tour', 'seeds', 'dex', 'harvests', 'planted', 'unlocked', 'can']),
    myroom: pick(MyRoom.state, ['owned', 'layout', 'partner', 'welcome']),
    tongue: { wish: g.wishState(null) },
  };
}"""

SCREEN_JS = """() => ({
  screen: document.querySelector('.screen.active')?.id || '',
  name: document.body.dataset.screen || '',
  cloudAria: document.getElementById('cloudModal').getAttribute('aria-hidden'),
  cloudOn: document.getElementById('cloudModal').classList.contains('on'),
  guideOpen: document.getElementById('townGuide').open,
  talk: !!document.querySelector('#residentTour.rt-guest') && !document.getElementById('residentTour').hidden,
  label: document.querySelector('#residentTour .rt-talk small')?.textContent || '',
  line: document.querySelector('#residentTour .rt-line')?.textContent || '',
  speaker: document.querySelector('#residentTour .rt-talk strong')?.textContent || '',
})"""

# 장면별 화면과 대사 줄 수 (js/resident-tour.js)
RINA_SCENES = [
    ('arrival', 'screen-map', 3),
    ('lobby', 'screen-lobby', 2),
    ('miss1', 'screen-lobby', 1),
    ('miss2', 'screen-lobby', 1),
    ('prize', 'screen-lobby', 2),
    ('house', 'screen-myroom', 3),
    ('friends', 'screen-dex', 5),
    ('diner', 'screen-diner', 4),
    ('payday', 'screen-diner', 2),
    ('shop', 'screen-myroom-interior', 3),
    ('citizen', 'screen-myroom-interior', 2),
    ('decor', 'screen-myroom', 2),
    ('furnished', 'screen-myroom', 4),
    ('well', 'screen-events', 3),
    ('bye', 'screen-map', 6),
]
# 에단 단계별 대사 줄 수 (js/ethan.js)
ETHAN_STEPS = [1, 2, 1, 2, 3, 1, 3, 3, 3, 3]

def block_supabase(page):
    def handler(route, request):
        route.fulfill(status=401, content_type='application/json', body='{"message":"blocked in test"}')
    page.route('**/*supabase*/**', handler)
    page.route('**/*.supabase.co/**', handler)

def is_clean(msgs, errs):
    bad = [m for m in msgs if m['type'] == 'error' and 'supabase' not in m['text'] and 'Failed to load resource' not in m['text']]
    return bad, errs

def boot(page, lang='ko'):
    page.goto(BASE, wait_until='load')
    page.evaluate(SEED_JS, FAKE_ACCOUNT)
    page.evaluate("(l) => localStorage.setItem('clawtown_lang', l)", lang)
    page.reload(wait_until='load')
    page.wait_for_timeout(1300)
    # 신규 계정에 자동으로 뜬 '리나의 이사 안내'는 건너뛰기로 마쳐 둔다
    page.evaluate("() => { const s = document.querySelector('.rt-skip'); if (s) s.click(); }")
    page.wait_for_timeout(500)
    done = page.evaluate("() => ClawTown.game.state.residentTour?.done === true && !ResidentTour.active()")
    return done

def open_guide_from_profile(page):
    page.evaluate("() => { const m = document.querySelector('.modal.on'); if (m) return; }")
    page.click('#btnProfile')
    page.wait_for_timeout(450)
    opened = page.evaluate("() => document.getElementById('cloudModal').getAttribute('aria-hidden') === 'false' && !!document.querySelector('#cloudBody [data-act=\"town-guide\"]')")
    page.click('#cloudBody [data-act="town-guide"]')
    page.wait_for_timeout(350)
    return opened and page.evaluate("() => document.getElementById('townGuide').open && !!document.querySelector('#townGuide [data-tg-replay=\"rina\"]')")

def tap_talk(page, n=1):
    for _ in range(n):
        page.click('#residentTour .rt-talk')
        page.wait_for_timeout(110)
    page.wait_for_timeout(120)

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, reduced_motion='reduce')
    page = ctx.new_page()
    page.set_default_timeout(8000)
    console, errors = [], []
    page.on('console', lambda m: console.append({'type': m.type, 'text': m.text}))
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    block_supabase(page)

    try:
        # ---------- ① 내 정보 → 안내서 → 리나 다시 보기 ----------
        booted = boot(page)
        check('신규 계정 리나 안내 완료 처리', booted)
        garden_saved = page.evaluate(GARDEN_DONE_JS)
        check('정원 안내 완료 상태 저장', garden_saved)
        before = page.evaluate(STATE_JS)
        page.wait_for_timeout(300)

        guide_ready = open_guide_from_profile(page)
        st0 = page.evaluate(SCREEN_JS)
        check('내 정보(프로필 창) 위에서 안내서가 열림', guide_ready and st0['cloudAria'] == 'false' and st0['cloudOn'], st0)
        page.screenshot(path=os.path.join(OUT, '01_profile_guide.png'))

        page.click('#townGuide [data-tg-replay="rina"]')
        page.wait_for_timeout(450)
        st1 = page.evaluate(SCREEN_JS)
        check('리나 다시 보기: 안내서·프로필 창이 닫히고 배경이 map 으로 전환',
              st1['guideOpen'] is False and st1['cloudOn'] is False and st1['cloudAria'] == 'true'
              and st1['screen'] == 'screen-map' and st1['name'] == 'map', st1)
        check('리나 다시 보기: 첫 대사·화자·다음 버튼',
              st1['talk'] and st1['speaker'] == '리나' and st1['line'].startswith('어? 처음 보는 얼굴이다!')
              and st1['label'] == '다음 ▶', {k: st1[k] for k in ('talk', 'speaker', 'line', 'label')})
        page.screenshot(path=os.path.join(OUT, '02_rina_arrival_map.png'))

        # ---------- ② 리나 15장면 43줄 ----------
        seen_screens, bad_screens, bad_labels = [], [], []
        total = 0
        for idx, (scene, want_screen, nlines) in enumerate(RINA_SCENES):
            st = page.evaluate(SCREEN_JS)
            seen_screens.append((scene, st['screen']))
            if st['screen'] != want_screen:
                bad_screens.append({'scene': scene, 'want': want_screen, 'got': st['screen']})
            if not st['talk']:
                bad_screens.append({'scene': scene, 'missing_dialogue': True, 'got': st})
                break
            for li in range(nlines):
                st = page.evaluate(SCREEN_JS)
                total += 1
                last_line = li == nlines - 1
                want_label = '마치기 ♥' if (last_line and idx == len(RINA_SCENES) - 1) else '다음 ▶'
                if st['label'] != want_label:
                    bad_labels.append({'scene': scene, 'line': li + 1, 'want': want_label, 'got': st['label']})
                if last_line and scene in ('lobby', 'house', 'shop', 'furnished'):
                    page.screenshot(path=os.path.join(OUT, '03_rina_%s_last.png' % scene))
                if li < nlines - 1:
                    tap_talk(page)
            tap_talk(page)  # 장면의 마지막 줄 → 다음 장면(마지막 장면은 종료)
            page.wait_for_timeout(120)
        st_end = page.evaluate(SCREEN_JS)
        check('리나 장면별 배경 화면 전환', not bad_screens and [s for _, s in seen_screens] == [w for _, w, _ in RINA_SCENES],
              {'bad': bad_screens, 'seen': seen_screens})
        check('리나 대사 43줄', total == 43, {'lines': total})
        check('리나 마지막 줄 버튼: 중간 장면은 다음 ▶, bye 만 마치기 ♥', not bad_labels, bad_labels[:6])
        check('리나 다시 보기 종료: 대화창이 닫힘', not st_end['talk'] and st_end['screen'] == 'screen-map', st_end)

        after_rina = page.evaluate(STATE_JS)
        check('리나 다시 보기 전후 진행 상태·보상 불변', before == after_rina,
              {k: [before[k], after_rina[k]] for k in before if before[k] != after_rina[k]})
        page.screenshot(path=os.path.join(OUT, '04_rina_done_map.png'))

        # ---------- ③ 내 정보 → 에단 다시 보기 ----------
        guide_ready = open_guide_from_profile(page)
        check('에단 테스트용 안내서 다시 열림', guide_ready)
        page.click('#townGuide [data-tg-replay="ethan"]')
        page.wait_for_timeout(500)
        st2 = page.evaluate(SCREEN_JS)
        check('에단 다시 보기: 안내서·프로필 창이 닫히고 배경이 garden 으로 전환',
              st2['guideOpen'] is False and st2['cloudOn'] is False and st2['cloudAria'] == 'true'
              and st2['screen'] == 'screen-garden' and st2['name'] == 'garden', st2)
        check('에단 다시 보기: 첫 대사·화자',
              st2['talk'] and st2['speaker'] == '에단' and st2['line'].startswith('안녕하세요!'), {k: st2[k] for k in ('talk', 'speaker', 'line', 'label')})
        page.screenshot(path=os.path.join(OUT, '05_ethan_garden.png'))

        ethan_bad_labels, ethan_bad_screens, ethan_lines = [], [], 0
        for si, nlines in enumerate(ETHAN_STEPS):
            step = si + 1
            for li in range(nlines):
                st = page.evaluate(SCREEN_JS)
                ethan_lines += 1
                if st['screen'] != 'screen-garden':
                    ethan_bad_screens.append({'step': step, 'line': li + 1, 'screen': st['screen']})
                if not st['talk']:
                    ethan_bad_screens.append({'step': step, 'line': li + 1, 'missing_dialogue': True})
                    break
                last_line = li == nlines - 1
                want_label = '마치기 ♥' if (last_line and step == 10) else '다음 ▶'
                if st['label'] != want_label:
                    ethan_bad_labels.append({'step': step, 'line': li + 1, 'want': want_label, 'got': st['label']})
                if last_line and step in (1, 5, 9, 10):
                    page.screenshot(path=os.path.join(OUT, '06_ethan_step%d_last.png' % step))
                tap_talk(page)
        st_ethan_end = page.evaluate(SCREEN_JS)
        check('에단 대사 22줄', ethan_lines == sum(ETHAN_STEPS), {'lines': ethan_lines})
        check('에단 다시 보기 동안 배경은 garden 유지', not ethan_bad_screens, ethan_bad_screens[:6])
        check('에단 마지막 줄 버튼: 1~9단계는 다음 ▶, 10단계만 마치기 ♥', not ethan_bad_labels, ethan_bad_labels[:6])
        check('에단 다시 보기 종료: 대화창이 닫힘', not st_ethan_end['talk'], st_ethan_end)

        after_ethan = page.evaluate(STATE_JS)
        check('에단 다시 보기 전후 진행 상태·보상 불변', before == after_ethan,
              {k: [before[k], after_ethan[k]] for k in before if before[k] != after_ethan[k]})

        bad, errs = is_clean(console, errors)
        check('모바일 컨텍스트 콘솔·페이지 오류 없음', not bad and not errs, {'console': bad[:5], 'pageerrors': errs[:5]})
        ctx.close()

        # ---------- ⑤ 영어 모드 ----------
        ctx_en = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, reduced_motion='reduce')
        page = ctx_en.new_page()
        page.set_default_timeout(8000)
        console_en, errors_en = [], []
        page.on('console', lambda m: console_en.append({'type': m.type, 'text': m.text}))
        page.on('pageerror', lambda e: errors_en.append(str(e)))
        page.on('dialog', lambda d: d.accept())
        block_supabase(page)
        booted_en = boot(page, 'en')
        page.evaluate(GARDEN_DONE_JS)
        page.wait_for_timeout(300)
        guide_ready = open_guide_from_profile(page)
        en_btn = page.evaluate("() => document.querySelector('#townGuide [data-tg-replay=\"rina\"]')?.textContent || ''")
        check('영어 모드: 안내서 다시 보기 버튼 번역', guide_ready and en_btn == "Replay Rina's town tour", en_btn)
        page.click('#townGuide [data-tg-replay="rina"]')
        page.wait_for_timeout(450)
        st = page.evaluate(SCREEN_JS)
        en_labels = [st['label']]
        tap_talk(page, 2)  # arrival 3줄 중 마지막 줄
        st = page.evaluate(SCREEN_JS)
        en_labels.append(st['label'])
        check('영어 모드: 리나 중간 장면 마지막 줄 Next ▶', st['screen'] == 'screen-map' and st['label'] == 'Next ▶', {'labels': en_labels, 'screen': st['screen']})
        tap_talk(page)  # 다음 장면(lobby)으로
        # 끝까지 넘겨 마지막 장면(bye) 마지막 줄 라벨 확인
        for _ in range(60):
            st = page.evaluate(SCREEN_JS)
            if not st['talk']:
                break
            if st['label'] in ('Finish ♥', '마치기 ♥'):
                break
            tap_talk(page)
        check('영어 모드: 리나 마지막 장면 마지막 줄 Finish ♥', st['talk'] and st['label'] == 'Finish ♥' and st['screen'] == 'screen-map', st)

        # 에단 영어 라벨
        if st['talk']:
            page.click('#residentTour .rt-skip')
            page.wait_for_timeout(300)
        guide_ready = open_guide_from_profile(page)
        page.click('#townGuide [data-tg-replay="ethan"]')
        page.wait_for_timeout(450)
        st = page.evaluate(SCREEN_JS)
        ethan_en = [st['label']]
        tap_talk(page)  # step1 1줄 → step2
        st = page.evaluate(SCREEN_JS)
        ethan_en.append(st['label'])
        for _ in range(80):
            st = page.evaluate(SCREEN_JS)
            if not st['talk'] or st['label'] == 'Finish ♥':
                break
            tap_talk(page)
        check('영어 모드: 에단 중간 단계 Next ▶ · 10단계 Finish ♥', st['talk'] and st['label'] == 'Finish ♥' and st['screen'] == 'screen-garden' and 'Next ▶' in ethan_en, {'labels': ethan_en, 'last': st})
        bad, errs = is_clean(console_en, errors_en)
        check('영어 모드 콘솔·페이지 오류 없음', not bad and not errs, {'console': bad[:5], 'pageerrors': errs[:5]})
        ctx_en.close()
    finally:
        browser.close()

failed = [r for r in results if not r['ok']]
print('\n%d / %d passed' % (len(results) - len(failed), len(results)))
if failed:
    sys.exit(1)
