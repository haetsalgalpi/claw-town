"""새싹 광산 — 재능 1·2·3·4성(시크릿) 등급별 차등 검수 (390×844)

usage: python3 scripts/check_mine_talent_stars.py [--live]

보는 것
  A) 데이터 — STAR_BONUS · PASSIVE_CAP(0.88) · starLevel(1~4)
     · talentParams(k, lvl, stars) 12종 × 0~5각 × 1~4성을 독립 계산표와 비교
     · stars 생략/0/범위 밖 = 1성(또는 4성) 하위 호환
     · statText / statTextEn / gradeFx(k, lvl, grade, stars) 전 조합 비교
     · 확률형(extra·brave·chest·rainbow)은 항상 0.88 이하
  B) UI — 편성 모달 카드 · 탐험대 슬롯 · 재능 버튼 · 안내판 · 컷인(일반/대성공) ·
     공방 「인형 각성」 카드(전→후 · 충전 칸) · 도감 상세 · 영어 모드
     · 실제 로직 — 4성 천재 전략가(8)의 충전 −1(need 17), 4성 치유의 천사 회복 +9
  C) 콘솔·페이지·요청 오류 0 · 깨진 이미지 0 · 가로 넘침 0
"""
import json
import math
import os
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = '--live' in sys.argv
OUT = os.path.join(ROOT, 'screenshots/mine_talent_stars', 'live' if LIVE else 'local')
os.makedirs(OUT, exist_ok=True)
errors = []
failed = []
checks = []


def log_err(kind, text):
    errors.append('[%s] %s' % (kind, text))


def check(name, ok, detail=None):
    checks.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else ' :: ' + json.dumps(detail, ensure_ascii=False)[:700]), flush=True)


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = None
if LIVE:
    BASE = 'https://haetsalgalpi.github.io/claw-town/'
else:
    srv = ThreadingHTTPServer(('127.0.0.1', 0), partial(Q, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

# ---------- 독립 계산표 (mine-data.js 사본) ----------
AW_PARAM = {
    0:  {'shape': ['cross', 'rect', 'rect', 'rect', 'rect', 'rect'],
         'w': [1, 3, 5, 5, 7, 7], 'h': [1, 3, 3, 5, 5, 7],
         'greatShape': ['rect', 'rect', 'rect', 'rect', 'rect', 'rect'],
         'greatW': [3, 5, 5, 7, 7, 7], 'greatH': [3, 3, 5, 5, 7, 8],
         'gem': [0, 0, 0, 0, 0, 0]},
    1:  {'heal': [4, 6, 7, 9, 11, 13]},
    2:  {'extra': [0.15, 0.25, 0.32, 0.40, 0.48, 0.55]},
    3:  {'revive': [6, 10, 12, 14, 16, 18]},
    4:  {'jump': [3, 4, 4, 5, 6, 7]},
    5:  {'back': [2, 3, 3, 4, 5, 6]},
    6:  {'brave': [0.18, 0.25, 0.30, 0.35, 0.40, 0.45]},
    7:  {'shield': [2, 3, 3, 4, 5, 6]},
    8:  {'layers': [4, 5, 5, 6, 7, 8], 'cut': [1, 1, 2, 2, 3, 3]},
    9:  {'chest': [0.08, 0.24, 0.30, 0.35, 0.40, 0.44]},
    10: {'convert': [2, 4, 5, 6, 7, 8]},
    11: {'rainbow': [0.14, 0.23, 0.27, 0.30, 0.35, 0.40]},
}
STAR_BONUS = {
    0:  {'gem': [0, 0, 1, 2]},
    1:  {'heal': [0, 1, 2, 3]},
    2:  {'extra': [0, 0.03, 0.06, 0.10]},
    3:  {'revive': [0, 1, 2, 4]},
    4:  {'jump': [0, 0, 1, 2]},
    5:  {'back': [0, 0, 1, 2]},
    6:  {'brave': [0, 0.03, 0.06, 0.10]},
    7:  {'shield': [0, 0, 1, 2]},
    8:  {'layers': [0, 0, 1, 2], 'chargeCut': [0, 0, 0, 1]},
    9:  {'chest': [0, 0.03, 0.06, 0.10]},
    10: {'convert': [0, 0, 1, 2]},
    11: {'rainbow': [0, 0.03, 0.06, 0.10]},
}
CHARGE_CUT = [0, 0, 2, 2, 3, 3]
PCT = {'extra', 'brave', 'chest', 'rainbow'}
CAP = 0.88
STAR_MAX = 4


def expected_params(k, lv, stars):
    s = max(1, min(STAR_MAX, int(stars)))
    out = {}
    for key, arr in AW_PARAM[k].items():
        v = arr[lv]
        bonus = STAR_BONUS.get(k, {}).get(key)
        if bonus:
            v += bonus[s - 1]
            if key in PCT:
                v = min(CAP, v)
        out[key] = v
    out['lvl'] = lv
    out['stars'] = s
    out['chargeCut'] = CHARGE_CUT[lv] + (STAR_BONUS.get(k, {}).get('chargeCut', [0, 0, 0, 0])[s - 1])
    return out


def pct(v):
    return int(math.floor(v * 100 + 0.5))


def blast_label(v, great, en=False):
    sh = v['greatShape'] if great else v['shape']
    if sh == 'cross':
        return 'Cross (5)' if en else '십자 + (5칸)'
    return ('%d×%d' % (v['greatW'], v['greatH'])) if great else ('%d×%d' % (v['w'], v['h']))


def expected_stat_ko(k, lv, stars):
    v = expected_params(k, lv, stars)
    if k == 0:  return blast_label(v, False) + ' 무료 채굴' + (' · 원석 +%d' % v['gem'] if v.get('gem') else '')
    if k == 1:  return '에너지 +%d' % v['heal']
    if k == 2:  return '+1개 %d%%' % pct(v['extra'])
    if k == 3:  return '부활 시 에너지 %d' % v['revive']
    if k == 4:  return '최대 %d칸 이동' % v['jump']
    if k == 5:  return '%d층까지 복귀' % v['back']
    if k == 6:  return '에너지 %d%% 이하 −1' % pct(v['brave'])
    if k == 7:  return '무료 채굴 %d회' % v['shield']
    if k == 8:  return '%d층 −%d · 아래 %d칸' % (v['layers'], v['cut'], v['layers'])
    if k == 9:  return '상자 전환 %d%%' % pct(v['chest'])
    if k == 10: return '원석 %d칸 변환' % v['convert']
    if k == 11: return '무지개 %d%%' % pct(v['rainbow'])
    return ''


def expected_stat_en(k, lv, stars):
    v = expected_params(k, lv, stars)
    if k == 0:  return blast_label(v, False, True) + ' free dig' + (' · ore +%d' % v['gem'] if v.get('gem') else '')
    if k == 1:  return 'Energy +%d' % v['heal']
    if k == 2:  return '+1 ore %d%%' % pct(v['extra'])
    if k == 3:  return 'Revive at %d energy' % v['revive']
    if k == 4:  return 'Up to %d tiles' % v['jump']
    if k == 5:  return 'Back %d floors' % v['back']
    if k == 6:  return 'Cost −1 at %d%%' % pct(v['brave'])
    if k == 7:  return '%d free digs' % v['shield']
    if k == 8:  return '%d floors −%d' % (v['layers'], v['cut'])
    if k == 9:  return 'Chest %d%%' % pct(v['chest'])
    if k == 10: return 'Convert %d tiles' % v['convert']
    if k == 11: return 'Rainbow %d%%' % pct(v['rainbow'])
    return ''


def expected_fx(k, lv, grade, stars, en=False):
    v = expected_params(k, lv, stars)
    good = grade == 'good'
    if en:
        badge = 'Success bonus' if good else 'Perfect bonus'
        tag = 'Success' if good else 'Perfect'
    else:
        badge = '성공 보너스' if good else '대성공 보너스'
        tag = '성공' if good else '대성공'
    ko = not en
    if k == 0:
        gem = v['gem']
        suf = (' · 원석 +%d' % gem if ko else ' · ore +%d' % gem) if gem else ''
        if good:
            return {'grade': grade, 'badge': badge, 'tag': tag,
                    'main': blast_label(v, False, not ko) + (' 무료 채굴' if ko else ' free dig') + suf,
                    'add': '에너지 +2' if ko else 'Energy +2', 'delta': '⚡ +2' if ko else 'Energy +2'}
        return {'grade': grade, 'badge': badge, 'tag': tag,
                'main': blast_label(v, True, not ko) + (' 대폭파' if ko else ' big blast') + suf,
                'add': '범위 확장' if ko else 'wider range', 'delta': blast_label(v, True, not ko) + (' 폭파' if ko else ' blast')}
    if k == 1:
        heal = v['heal'] or 6
        heal = heal + 2 if good else min(14, int(math.floor(heal * 1.5 + 0.5)) + 2)
        return {'grade': grade, 'badge': badge, 'tag': tag,
                'main': ('에너지 +%d' % heal if ko else 'Energy +%d' % heal),
                'add': '+2' if good else ('×1.5 · 🛡️ +1' if ko else '×1.5 · Shield +1'),
                'delta': '+2' if good else ('🛡️ +1' if ko else 'Shield +1')}
    if k == 4:
        return {'grade': grade, 'badge': badge, 'tag': tag,
                'main': ('최대 %d칸 이동' % v['jump'] if ko else 'Up to %d tiles' % v['jump']),
                'add': ('에너지 +2' if ko else 'Energy +2') if good else ('이동 비용 0' if ko else 'Move cost 0'),
                'delta': ('⚡ +2' if ko else 'Energy +2') if good else ('이동비 0' if ko else 'Cost 0')}
    if k == 5:
        return {'grade': grade, 'badge': badge, 'tag': tag,
                'main': ('%d층까지 복귀' % v['back'] if ko else 'Back %d floors' % v['back']),
                'add': ('에너지 +2' if ko else 'Energy +2') if good else ('에너지 +4' if ko else 'Energy +4'),
                'delta': '⚡ +2' if good else '⚡ +4'}
    if k == 7:
        digs = v['shield'] + (1 if good else 2)
        return {'grade': grade, 'badge': badge, 'tag': tag,
                'main': ('무료 채굴 %d회' % digs if ko else '%d free digs' % digs),
                'add': '+1' if good else '+2',
                'delta': ('+1회' if ko else '+1 dig') if good else ('+2회' if ko else '+2 digs')}
    if k == 8:
        return {'grade': grade, 'badge': badge, 'tag': tag,
                'main': ('%d층 비용 −%d' % (v['layers'], v['cut']) if ko else '%d floors −%d' % (v['layers'], v['cut'])),
                'add': ('에너지 +2' if ko else 'Energy +2') if good else ('첫 보석 무료' if ko else 'First gem free'),
                'delta': ('⚡ +2' if ko else 'Energy +2') if good else ('첫 💎 무료' if ko else 'First gem free')}
    if k == 10:
        cnv = v['convert'] + (1 if good else 2)
        return {'grade': grade, 'badge': badge, 'tag': tag,
                'main': ('원석 %d칸 변환' % cnv if ko else 'Convert %d tiles' % cnv),
                'add': ('+1칸' if ko else '+1 tile') if good else ('🌈 무지개 승격' if ko else 'Rainbow upgrade'),
                'delta': ('+1칸' if ko else '+1 tile') if good else ('🌈 승격' if ko else 'Rainbow')}
    return None


# ---------- 화면에 띄울 인형 (재능별 1·2·3·4성) ----------
DOLLS = [
    'custard_pudding_duck', 'baby_seal', 'ribbon_cat', 'food_royal_tea_rabbit',   # 재능 0
    'dwarf_pudding', 'tulip_duck', 'ragdoll', 'mainecoon',                      # 재능 1
    'food_avocado', 'capybara_yuzu', 'fluffy_fox', 'strawberry_parfait_princess',  # 재능 2
    'magic_candle_ghost', 'moss_frog', 'rainbow_jelly', 'golden_potato_fairy',  # 재능 8
    'aurora_fox',                                                              # 재능 11 (4성)
]
AWAKENING = {'mainecoon': 1, 'fluffy_fox': 1, 'ribbon_cat': 2}

SEED = """
(function(){
  const dolls = __DOLLS__;
  const got = {}; dolls.forEach(d => got[d] = 4);
  const profile = {
    coins: 6200, tickets: 3, pity: 0, tries: 0, streak: 0, got, found: Object.assign({}, got),
    machine: 'a1', theme: 'light', buff: null, foodBuff: null, potatoTotal: 0,
    coinsEarned: 1200, coinsSpent: 300, peakCoins: 5000, shiftsCompleted: 4, dollsSold: 0,
    residentTour: { owner: 'guest', index: 99, done: true, skipped: true, skipGifts: true, attempts: 0 },
    paco: null,
    sandwichOrders: 0, sandwichShifts: 0, sandwichDay: '', sandwichPlays: 0,
    wishGuest: null, wishFountain: null, wishOwner: null,
    pushMachines: null, hiddenTitles: null, collectionClaims: {}, collectionCompleted: {},
    vouchers: {}, mailbox: { coinCredits: 0, ticketCredits: 0 }, mailTitles: {},
    garden: null, mute: true, bgm: false, lastCoin: Date.now(), version: 1,
    workshopTour: { owner: 'guest', index: 99, skipped: true, granted: true },
    featureGuides: { mine: true },
    awakening: __AWAKENING__,
    mine: { ore: 400, rainbow: 24, items: [], sets: [null, null, null], next: 1,
      best: 0, relic: 6, first25: true, lastRun: '', party: [] },
    workshop: { revision: 7, stock: { cotton: 1800, thread: 1500, cloth: 1200, button: 40, wood: 10,
      fabric: 8, paint: 6, parts: 5, gem: 24, piece: 12 },
      plans: {}, locked: {}, crafted: {}, gift: -1 }
  };
  localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(profile));
  localStorage.setItem('clawtown_lang', 'ko');
  const myroom = { v: 1, layout: {}, owned: {}, partner: null, granted: true, welcome: true,
    effectSlots: [null, null, null], unlockedEffectSlots: 3,
    plush: { main_display: ['mainecoon', 'fluffy_fox', 'golden_potato_fairy'], special_display: [] } };
  localStorage.setItem('claw_town_orig_v1:myroom', JSON.stringify(myroom));
  localStorage.removeItem('claw_town_orig_v1:account');
  Object.keys(localStorage).filter(k => k.indexOf('claw.mine.') === 0).forEach(k => localStorage.removeItem(k));
})();
""".replace('__DOLLS__', json.dumps(DOLLS)).replace('__AWAKENING__', json.dumps(AWAKENING))

CLEAR = """() => {
  document.querySelectorAll('.rt-skip').forEach(b => { try { b.click(); } catch(e){} });
  const t = document.getElementById('residentTour');
  if(t){ t.hidden = true; t.style.display = 'none'; }
  document.querySelectorAll('#modal.on, .modal.on').forEach(m => {
    m.classList.remove('on'); m.setAttribute('aria-hidden', 'true');
  });
  document.querySelectorAll('.mn-cutin').forEach(e => { if(e.parentNode) e.parentNode.removeChild(e); });
  try { ClawTown.game.closeDailyBanner && ClawTown.game.closeDailyBanner(); } catch(e){}
  try { ClawTown.game.state.paco = null; } catch(e){}
}"""

panel_errors = []
console_errs = []
page_errs = []

with sync_playwright() as pw:
    b = pw.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    page.on('console', lambda m: log_err('console', m.text + ' @ ' + str((m.location or {}).get('url', ''))) if m.type == 'error' else None)
    page.on('pageerror', lambda e: log_err('pageerror', str(e)))
    page.on('response', lambda r: log_err('http', '%s %s' % (r.status, r.url)) if r.status >= 400 else None)
    page.set_extra_http_headers({'Cache-Control': 'no-cache', 'Pragma': 'no-cache'})
    page.goto(BASE, wait_until='load')
    page.evaluate(SEED)
    page.reload(wait_until='load')
    page.wait_for_timeout(1100)
    page.evaluate(CLEAR)
    check('boot no errors', not errors, errors[:4])

    # ================= A) 데이터 =================
    data = page.evaluate("""() => {
      const D = MineData;
      const out = { params: [], stats: [], statsEn: [], fx: [], fxEn: [], compat: [], caps: [] };
      for(let k = 0; k < 12; k++){
        for(let lv = 0; lv <= 5; lv++){
          for(let st = 1; st <= 4; st++){
            out.params.push([k, lv, st, D.talentParams(k, lv, st)]);
            out.stats.push([k, lv, st, D.statText(k, lv, st)]);
            out.statsEn.push([k, lv, st, D.statTextEn(k, lv, st)]);
            if([0, 1, 4, 5, 7, 8, 10].indexOf(k) >= 0){
              out.fx.push(['good', k, lv, st, D.gradeFx(k, lv, 'good', st)]);
              out.fx.push(['great', k, lv, st, D.gradeFx(k, lv, 'great', st)]);
            }
          }
          out.compat.push([k, lv, D.talentParams(k, lv), D.statText(k, lv), D.statTextEn(k, lv)]);
        }
      }
      [undefined, null, 0, -2, 'x', 9].forEach(v => out.caps.push([String(v), D.starLevel(v)]));
      out.meta = { STAR_MAX: D.AW.STAR_MAX, CAP: D.AW.PASSIVE_CAP, BONUS: D.AW.STAR_BONUS, CHARGE_CUT: D.AW.CHARGE_CUT };
      out.passiveCaps = [2, 6, 9, 11].map(k => Math.max(...[0,1,2,3,4,5].flatMap(lv => [1,2,3,4].map(st =>
        D.talentParams(k, lv, st)[['extra','brave','chest','rainbow'][[2,6,9,11].indexOf(k)]]))));
      out.scripts = [...document.scripts].map(s => s.getAttribute('src') || '')
        .filter(s => /mine-data\\.js|js\\/mine\\.js|workshop-awaken\\.js|js\\/game\\.js/.test(s));
      return out;
    }""")
    check('A1 STAR_MAX=4 · PASSIVE_CAP=0.88 · STAR_BONUS 12종',
          data['meta']['STAR_MAX'] == 4 and abs(data['meta']['CAP'] - 0.88) < 1e-9 and
          all(str(k) in data['meta']['BONUS'] for k in range(12)), data['meta'])
    pb, sb = [], []
    for k, lv, st, p in data['params']:
        want = expected_params(k, lv, st)
        if p != want:
            pb.append({'k': k, 'lv': lv, 'st': st, 'got': p, 'want': want})
    check('A2 talentParams 12종 × 0~5각 × 1~4성 = 독립 계산표', not pb, pb[:3])
    sbad = [{'k': k, 'lv': lv, 'st': st, 'got': got, 'want': expected_stat_ko(k, lv, st)}
            for k, lv, st, got in data['stats'] if got != expected_stat_ko(k, lv, st)]
    check('A3 statText KO 전 조합', not sbad, sbad[:4])
    sbad_en = [{'k': k, 'lv': lv, 'st': st, 'got': got, 'want': expected_stat_en(k, lv, st)}
               for k, lv, st, got in data['statsEn'] if got != expected_stat_en(k, lv, st)]
    check('A4 statTextEn 전 조합', not sbad_en, sbad_en[:4])
    fbad = []
    for grade, k, lv, st, got in data['fx']:
        want = expected_fx(k, lv, grade, st)
        if got != want:
            fbad.append({'k': k, 'lv': lv, 'st': st, 'grade': grade, 'got': got, 'want': want})
    check('A5 gradeFx 성공·대성공 × 액티브 7종 × 0~5각 × 1~4성', not fbad, fbad[:3])
    cb = []
    for k, lv, p, st, en in data['compat']:
        if p != expected_params(k, lv, 1) or st != expected_stat_ko(k, lv, 1) or en != expected_stat_en(k, lv, 1):
            cb.append({'k': k, 'lv': lv})
    check('A6 stars 생략 = 1성 기준 하위 호환', not cb, cb[:5])
    check('A7 starLevel 경계값(생략·null·0·음수·문자·9) → 1 또는 4',
          [x[1] for x in data['caps']] == [1, 1, 1, 1, 1, 4], data['caps'])
    check('A8 패시브 확률 상한 ≤ 0.88 (행운·불굴·보물·별읽기 × 0~5각 × 1~4성)',
          all(v <= 0.88 + 1e-9 for v in data['passiveCaps']), data['passiveCaps'])
    check('A9 대표 수치 — 4성 치유 0각 +7 · 3성 행운 1각 31% · 4성 행운 1각 35% · 4성 책략 0각 6층 + 충전 −1',
          page.evaluate("""() => {
            const D = MineData;
            return [D.statText(1, 0, 4), D.statText(2, 1, 3), D.statText(2, 1, 4),
                    D.statText(8, 0, 4), D.talentParams(8, 0, 4).chargeCut, D.statText(0, 0, 3), D.statText(11, 0, 4)];
          }""") == ['에너지 +7', '+1개 31%', '+1개 35%', '6층 −1 · 아래 6칸', 1, '십자 + (5칸) 무료 채굴 · 원석 +1', '무지개 24%'])
    check('A10 캐시버스터 — game.js · mine-data.js(MineScoreGuide1) · mine.js · workshop-awaken.js',
          len(data['scripts']) == 4 and any('mine-data.js?v=MineScoreGuide1' in s for s in data['scripts'])
          and any('mine.js?v=MineScoreGuide1' in s for s in data['scripts'])
          and all('?v=' in s for s in data['scripts']), data['scripts'])
    # 실제 인형 성급과 재능 확인 (시드 인형들이 의도한 성급인지)
    tiers = page.evaluate("""() => {
      const out = {};
      __DOLLS__.forEach(id => {
        const d = ClawTown.game.dollById(id);
        out[id] = { k: MineData.talentOf(id), stars: d ? d.stars : 0, name: d ? d.name : null };
      });
      return out;
    }""".replace('__DOLLS__', json.dumps(DOLLS)))
    print('TIERS', json.dumps(tiers, ensure_ascii=False))
    check('A11 시드 인형 성급 — 재능 0/1/2/8 각 1·2·3·4성 존재',
          all(tiers[d]['stars'] == st for d, st in [
              ('custard_pudding_duck', 1), ('baby_seal', 2), ('ribbon_cat', 3), ('food_royal_tea_rabbit', 4),
              ('dwarf_pudding', 1), ('tulip_duck', 2), ('ragdoll', 3), ('mainecoon', 4),
              ('food_avocado', 1), ('capybara_yuzu', 2), ('fluffy_fox', 3), ('strawberry_parfait_princess', 4),
              ('magic_candle_ghost', 1), ('moss_frog', 2), ('rainbow_jelly', 3), ('golden_potato_fairy', 4),
              ('aurora_fox', 4)]), {d: tiers[d] for d in DOLLS})

    # ================= B) UI =================
    page.evaluate("() => ClawTown.game.showScreen('mine')")
    page.wait_for_timeout(900)
    page.evaluate(CLEAR)
    page.wait_for_timeout(250)
    # 편성 창 준비
    page.evaluate("""() => {
      const p = document.getElementById('mnPanel');
      if(p && p.open) p.close();
      MineScreen.ui.party = ['mainecoon', 'fluffy_fox', 'golden_potato_fairy'];
      MineScreen.ui.filter = 'all';
      document.getElementById('mnPartyBtn').click();
    }""")
    page.wait_for_timeout(500)
    page.evaluate(CLEAR)
    page.wait_for_timeout(150)
    page.screenshot(path=os.path.join(OUT, '01-panel.png'))
    panel = page.evaluate("""() => {
      const D = MineData;
      const cards = [...document.querySelectorAll('#mnPick .mn-card')];
      const cardInfo = cards.map(c => {
        const id = c.getAttribute('data-pick');
        const def = ClawTown.game.dollById(id);
        const k = D.talentOf(id), lv = DollAwaken.levelOf(id), st = def ? def.stars : 1;
        return { id, k, lv, st, text:(c.querySelector('.mn-card-stat') || {}).textContent || '',
                 want:D.statText(k, lv, st), stars:(c.querySelector('.mn-card-star') || {}).textContent || '',
                 clipped: (c.querySelector('.mn-card-stat') || {}).scrollWidth > (c.querySelector('.mn-card-stat') || {}).clientWidth + 1 };
      });
      const slots = [...document.querySelectorAll('#mnSlots .mn-slot.filled')].map(s => ({
        name:(s.querySelector('b') || {}).textContent || '', tag:(s.querySelector('.mn-slot-tag') || {}).textContent || ''
      }));
      return { cardCount:cards.length, cardInfo, slots,
        panelOverflow: Math.max(0, document.getElementById('mnPanel').scrollWidth - document.getElementById('mnPanel').clientWidth),
        docOverflow: Math.max(0, document.documentElement.scrollWidth - innerWidth) };
    }""")
    mismatch = [c for c in panel['cardInfo'] if c['text'] != c['want']]
    check('B1 편성 카드 — 인형 성급 반영 statText (%d장)' % panel['cardCount'], panel['cardCount'] >= 14 and not mismatch, mismatch[:4])
    byid = {c['id']: c for c in panel['cardInfo']}
    check('B2 카드 수치 등급 차이 — 4성 > 1성 (재능 0·1·2·8)',
          all(byid[d4]['text'] != byid[d1]['text'] and byid[d4]['text'] == byid[d4]['want'] for d1, d4 in [
              ('custard_pudding_duck', 'food_royal_tea_rabbit'), ('dwarf_pudding', 'mainecoon'),
              ('food_avocado', 'strawberry_parfait_princess'), ('magic_candle_ghost', 'golden_potato_fairy')]),
          {d1 + '/' + d4: {'1': byid[d1]['text'], '4': byid[d4]['text']} for d1, d4 in [
              ('dwarf_pudding', 'mainecoon'), ('fluffy_fox', 'strawberry_parfait_princess')]})
    check('B3 카드 예시 — 1성 행운 15% · 2성 18% · 3성 1각 31% · 4성 25%',
          [byid['food_avocado']['text'], byid['capybara_yuzu']['text'], byid['fluffy_fox']['text'],
           byid['strawberry_parfait_princess']['text']] == ['+1개 15%', '+1개 18%', '+1개 31%', '+1개 25%'],
          {k: byid[k]['text'] for k in ['food_avocado', 'capybara_yuzu', 'fluffy_fox', 'strawberry_parfait_princess']})
    check('B4 편성 3칸 슬롯 — 4성 맹이(1각) 에너지 +9 · 3성 솜털(1각) +1개 31% · 4성 황금감자 6층 −1',
          [s['tag'] for s in panel['slots']] == ['에너지 +9', '+1개 31%', '6층 −1 · 아래 6칸'], panel['slots'])
    check('B5 카드 수치 잘림 0 · 편성 창 가로 넘침 0',
          not any(c['clipped'] for c in panel['cardInfo']) and panel['panelOverflow'] == 0, panel['docOverflow'])

    # ---- 탐험 시작 → 실제 로직: 4성 책략 충전 −1, 4성 치유 회복 +9 ----
    page.evaluate("() => { MineScreen.begin(true); }")
    page.wait_for_timeout(450)
    start = page.evaluate("""() => {
      const S = MineScreen.state;
      const sub = k => (document.querySelector('#mnTeam .mn-member[data-k="' + k + '"] small') || {}).textContent || '';
      const fill = k => (document.querySelector('#mnTeam .mn-member[data-k="' + k + '"]') || {style:{}}).style.getPropertyValue('--fill');
      const out = { active:S.active.slice(), team:S.team.slice(), charge:S.charge.slice(),
        k8sub: sub(8), k8fill: fill(8), k1sub: sub(1), k1fill: fill(1), k2sub: sub(2) };
      S.energy = 10; S.charge = S.charge.map(() => 99); MineScreen.draw('');
      out.k1ready = sub(1);
      return out;
    }""")
    print('START', json.dumps(start, ensure_ascii=False))
    check('B6 실제 로직 — 4성 천재 전략가(0각) 충전 하한 17칸 · 시작 8/17',
          start['team'] == [1, 2, 8] and start['k8sub'] == '8/17' and start['k8fill'] == '47%', start)
    check('B7 실제 로직 — 4성 치유의 천사(1각) 재능 버튼 "회복 +9"',
          start['k1ready'] == '회복 +9', start['k1ready'])
    check('B8 실제 로직 — 3성 행운의 손(1각) 시작 충전 9칸 (need 18 · 패시브라 표시는 자동)',
          start['charge'][2] == 9 and start['k2sub'] == '자동', {'charge': start['charge'][2], 'sub': start['k2sub']})

    # ---- 안내판 ----
    page.evaluate("() => document.getElementById('mnHelp').click()")
    page.wait_for_timeout(450)
    guide = page.evaluate("""() => {
      const rows = [...document.querySelectorAll('#mnBook .mn-guide-list .mn-guide-talent')].map(li => ({
        name:(li.querySelector('b span') || {}).textContent || '',
        stat:(li.querySelector('.mn-g-stat') || {}).textContent || '',
        next:(li.querySelector('.mn-g-next') || {}).textContent || ''
      }));
      const dlg = document.getElementById('mnGuide');
      return { open: dlg ? dlg.open : false, rows,
        overflow: Math.max(0, dlg ? dlg.scrollWidth - dlg.clientWidth : 0) };
    }""")
    print('GUIDE', json.dumps(guide, ensure_ascii=False))
    check('B9 재능·블록 보기 — 팀 3명 수치·다음 각성 미리보기 모두 성급 반영',
          guide['open'] and len(guide['rows']) == 3 and
          guide['rows'][0]['stat'] == '에너지 +9' and '에너지 +10' in guide['rows'][0]['next'] and
          guide['rows'][1]['stat'] == '+1개 31%' and '+1개 38%' in guide['rows'][1]['next'] and
          guide['rows'][2]['stat'] == '6층 −1 · 아래 6칸' and '7층 −1 · 아래 7칸' in guide['rows'][2]['next'],
          guide['rows'])
    check('B10 안내판 가로 넘침 0', guide['overflow'] == 0, guide['overflow'])
    page.click('#mnGuideClose')
    page.wait_for_timeout(250)
    page.screenshot(path=os.path.join(OUT, '02-guide.png'))

    # ---- 컷인: 4성 치유의 천사 (1각, 일반 수치 9 → 대성공/성공 판정) ----
    page.evaluate("() => { const S=MineScreen.state; S.energy = 10; S.charge = S.charge.map(()=>99); MineScreen.draw(''); }")
    page.wait_for_timeout(150)
    page.click('#mnTeam .mn-member[data-k="1"]')
    page.wait_for_selector('.mn-cutin', timeout=2500)
    page.wait_for_timeout(180)
    base = page.evaluate("() => { const el=document.querySelector('.mn-cutin'); return el ? {stat:(el.querySelector('.mn-cutin-fx-base')||{}).textContent, lv:(el.querySelector('.mn-cutin-lv')||{}).textContent} : null; }")
    check('B11 컷인 기본 수치 — 4성 치유의 천사 1각 에너지 +9', base and base['stat'] == '에너지 +9' and base['lv'] == '★1각', base)
    page.screenshot(path=os.path.join(OUT, '03-cutin.png'))
    # 성공(+2) 판정 — 마커 ±23% 안, 대성공 ±9% 밖
    page.evaluate("""() => new Promise(res => {
      const host = document.querySelector('.mn-cutin-bar');
      const tick = () => {
        const p = parseFloat(host.style.getPropertyValue('--p')) || 0;
        if(p > 0.30 && p < 0.38){ document.querySelector('.mn-cutin').click(); res(p); return; }
        requestAnimationFrame(tick);
      };
      tick();
    })""")
    page.wait_for_timeout(100)
    gd = page.evaluate("""() => {
      const el = document.querySelector('.mn-cutin');
      if(!el) return {gone:true};
      const fx = el.querySelector('.mn-cutin-fx');
      return { verdict:(el.querySelector('.mn-cutin-verdict')||{}).textContent,
        main:(el.querySelector('.mn-cutin-fx-main')||{}).textContent,
        add:(el.querySelector('.mn-cutin-fx-add')||{}).textContent };
    }""")
    want_good = expected_fx(1, 1, 'good', 4)
    check('B12 컷인 성공 판정 — 성급 반영 효과(에너지 +11 · +2)',
          gd.get('verdict') == '성공!' and gd.get('main') == want_good['main'] and gd.get('add') == want_good['add'],
          {'got': gd, 'want': want_good})
    page.wait_for_selector('.mn-cutin', state='detached', timeout=3000)

    # ---- 공방 「인형 각성」 탭 ----
    page.evaluate("() => WorkshopAwaken.open('mainecoon')")
    page.wait_for_timeout(900)
    page.evaluate(CLEAR)
    page.wait_for_timeout(250)
    page.screenshot(path=os.path.join(OUT, '04-awaken-mainecoon.png'))
    awk1 = page.evaluate("""() => {
      const card = document.querySelector('#awakenPanel .wsa-card');
      if(!card) return {open:false};
      return { open:true, name:(card.querySelector('h3')||{}).textContent,
        stars:(card.querySelector('.wsa-stars')||{}).textContent,
        now:(card.querySelector('.wsa-compare .now > b')||{}).textContent,
        next:(card.querySelector('.wsa-compare .next > b')||{}).textContent,
        chargeNow:(card.querySelector('.wsa-compare .now .wsa-charge')||{}).textContent,
        chargeNext:(card.querySelector('.wsa-compare .next .wsa-charge')||{}).textContent,
        overflow: card.scrollWidth - card.clientWidth };
    }""")
    print('AWAKEN1', json.dumps(awk1, ensure_ascii=False))
    check('B13 각성 화면 — 4성 치유의 천사(1각) 전 에너지 +9 → 후 +10 · 충전 18 → 16',
          awk1.get('open') and awk1.get('stars') == '★★★★' and awk1.get('now') == '에너지 +9' and
          awk1.get('next') == '에너지 +10' and awk1.get('chargeNow') == '충전 18칸' and awk1.get('chargeNext') == '충전 16칸',
          awk1)
    check('B14 각성 카드 가로 넘침 0', awk1.get('overflow') == 0, awk1.get('overflow'))

    page.evaluate("() => WorkshopAwaken.open('golden_potato_fairy')")
    page.wait_for_timeout(700)
    page.evaluate(CLEAR)
    page.wait_for_timeout(200)
    page.screenshot(path=os.path.join(OUT, '05-awaken-strategist.png'))
    awk8 = page.evaluate("""() => {
      const card = document.querySelector('#awakenPanel .wsa-card');
      if(!card) return {open:false};
      return { open:true, name:(card.querySelector('h3')||{}).textContent,
        stars:(card.querySelector('.wsa-stars')||{}).textContent,
        now:(card.querySelector('.wsa-compare .now > b')||{}).textContent,
        next:(card.querySelector('.wsa-compare .next > b')||{}).textContent,
        chargeNow:(card.querySelector('.wsa-compare .now .wsa-charge')||{}).textContent,
        chargeNext:(card.querySelector('.wsa-compare .next .wsa-charge')||{}).textContent,
        overflow: card.scrollWidth - card.clientWidth };
    }""")
    print('AWAKEN8', json.dumps(awk8, ensure_ascii=False))
    check('B15 각성 화면 — 4성 천재 전략가(0각) 6층 −1 → 7층 −1 · 충전 17칸(4성 −1)',
          awk8.get('open') and awk8.get('stars') == '★★★★' and awk8.get('now') == '6층 −1 · 아래 6칸' and
          awk8.get('next') == '7층 −1 · 아래 7칸' and
          awk8.get('chargeNow') == '충전 17칸' and awk8.get('chargeNext') == '충전 17칸', awk8)
    page.evaluate("() => WorkshopAwaken.open('moss_frog')")
    page.wait_for_timeout(700)
    page.evaluate(CLEAR)
    awk8b = page.evaluate("""() => {
      const card = document.querySelector('#awakenPanel .wsa-card');
      return card ? { stars:(card.querySelector('.wsa-stars')||{}).textContent,
        now:(card.querySelector('.wsa-compare .now > b')||{}).textContent,
        chargeNow:(card.querySelector('.wsa-compare .now .wsa-charge')||{}).textContent } : null;
    }""")
    check('B16 각성 화면 — 2성 천재 전략가(0각) 4층 −1 · 충전 18칸 (4성과 차이)',
          awk8b and awk8b['stars'] == '★★' and awk8b['now'] == '4층 −1 · 아래 4칸' and awk8b['chargeNow'] == '충전 18칸', awk8b)

    # ---- 도감 상세 ----
    page.evaluate("() => { ClawTown.game.showScreen('dex'); }")
    page.wait_for_timeout(800)
    page.evaluate(CLEAR)
    page.wait_for_timeout(200)
    page.evaluate("""() => {
      const cards = [...document.querySelectorAll('#dexGrid .dex-card')];
      const hit = cards.find(c => c.textContent.indexOf('맹이') >= 0);
      if(hit) hit.click();
    }""")
    page.wait_for_timeout(650)
    dex = page.evaluate("""() => {
      const d = document.querySelector('.dex-detail');
      if(!d) return {open:false};
      const aw = d.querySelector('.dd-aw');
      return { open:true, name:(d.querySelector('h2')||{}).textContent,
        stat: aw ? aw.querySelector('.dd-aw-stat').textContent : null };
    }""")
    print('DEX', json.dumps(dex, ensure_ascii=False))
    page.screenshot(path=os.path.join(OUT, '06-dex.png'))
    check('B17 도감 상세 — 4성 맹이 각성 수치에 성급 반영 (+9 → +10)',
          dex.get('open') and dex.get('name') == '맹이' and '에너지 +9' in (dex.get('stat') or '') and '에너지 +10' in (dex.get('stat') or ''), dex)
    page.evaluate("() => { ClawTown.game.closeModal(); }")
    page.wait_for_timeout(300)

    # ---- 영어 모드 ----
    page.evaluate("() => { I18n.setLang('en'); }")
    page.wait_for_timeout(600)
    page.evaluate("() => WorkshopAwaken.open('mainecoon')")
    page.wait_for_timeout(700)
    page.evaluate(CLEAR)
    en = page.evaluate("""() => {
      const card = document.querySelector('#awakenPanel .wsa-card');
      const D = MineData;
      return { now: card ? (card.querySelector('.wsa-compare .now > b')||{}).textContent : null,
        statEn: [D.statText(1, 1, 4), D.statText(2, 1, 4), D.statText(8, 0, 4), D.statText(11, 0, 4)],
        statsEnFn: [D.statTextEn(1, 1, 4), D.statTextEn(2, 1, 4)] };
    }""")
    check('B18 영어 모드 — Energy +9 / +1 ore 35% / 6 floors −1 / Rainbow 24%',
          en.get('now') == 'Energy +9' and en.get('statEn') == ['Energy +9', '+1 ore 35%', '6 floors −1', 'Rainbow 24%'],
          en)
    page.evaluate("() => { I18n.setLang('ko'); }")
    page.wait_for_timeout(300)

    check('C1 콘솔·페이지·HTTP 오류 0', not errors, errors[:5])
    ctx.close()
    b.close()
    if srv:
        srv.shutdown()

failed = [c for c in checks if not c[1]]
print('\n=== %s — %d/%d passed ===' % ('LIVE' if LIVE else 'LOCAL', len(checks) - len(failed), len(checks)))
if failed:
    print('FAILED:')
    for name, _, detail in failed:
        print(' - %s :: %s' % (name, json.dumps(detail, ensure_ascii=False)[:400]))
    sys.exit(1)
