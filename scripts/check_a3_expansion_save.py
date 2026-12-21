#!/usr/bin/env python3
"""🌿 a3 자연·판타지관 +12종 — 데이터·자산·번역·기존 저장 회귀 검수

usage: python3 scripts/check_a3_expansion_save.py

검수 항목
  A. 데이터·자산·번역 계약
     - 새 12종 ID·등급(easy 2 · mid 5 · hard 3 · secret 2), a3 풀 24종·한 판 목표 14마리
     - 원본 PNG 320×320·팔레트 PNG·모서리 투명·imgY 가 아래 여백과 맞음(하단 정렬)
     - 영문 번역(이름·설명·팁·기계 소개) 빈칸·한글 없음
  B. 기존 저장 회귀 (localStorage 프로필을 심고 새로고침)
     1) 확장 전 12종 완성자(스냅샷 collectionCompleted['machine:a3'] 있음 · 보상 수령 완료)
        → 12/24 표시지만 complete 유지 · 중복 보상 0 · 코인·보유 보존 · 옛 pit:a3 12마리 로드
     2) 확장 전 부분 수집 저장(5종) → 5/24 진행 중 · 새 pit:a3 자동 14마리(전부 a3 풀) · 재로드 유지
     3) 스냅샷 없는 옛 12종 저장 → 신규 기준 24종 미달로 진행 중(완성 아님 · 보상 없음)
     4) 24종 완성 신규 저장 → 완성·보상 170코인 1회 · 스냅샷 기록 · 재로드 유지
  C. 화면
     - 도감 컬렉션 카드: 완성자는 '12/24종' · '수령 완료'
     - 영어 모드 도감 a3 필터: 새 12종 영문 이름 표시 · 한글 이름 없음
"""
import functools
import json
import os
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = '/workspace/screenshots/a3_expansion_save'

OLD = ['cloud_sheep', 'star_ghost', 'crescent_cat', 'thunder_dragon', 'rainbow_jelly', 'aurora_fox',
       'snow_bunny', 'sun_lion', 'cactus_bear', 'starlight_unicorn', 'moon_rabbit', 'rainbow_alpaca']
NEW = ['drizzle_tadpole', 'dew_snail', 'maple_koala', 'frost_crane',
       'galaxy_elephant', 'moss_golem', 'pinwheel_squirrel', 'gale_wolf_pup',
       'comet_dolphin', 'stardust_bat', 'aurora_reindeer', 'sunset_haetae']
KO = {
    'drizzle_tadpole': '가랑비 올챙이', 'dew_snail': '이슬방울 달팽이', 'maple_koala': '단풍잎 코알라',
    'frost_crane': '서리꽃 두루미', 'galaxy_elephant': '은하수 아기 코끼리', 'moss_golem': '이끼 정령 골렘',
    'pinwheel_squirrel': '바람개비 다람쥐', 'gale_wolf_pup': '돌풍 아기 늑대', 'comet_dolphin': '혜성 돌고래',
    'stardust_bat': '별가루 박쥐', 'aurora_reindeer': '극광 순록', 'sunset_haetae': '노을 해태',
}
EN = {
    'drizzle_tadpole': 'Drizzle Tadpole', 'dew_snail': 'Dewdrop Snail', 'maple_koala': 'Maple Koala',
    'frost_crane': 'Frost Crane', 'galaxy_elephant': 'Milky Way Elephant', 'moss_golem': 'Moss Golem',
    'pinwheel_squirrel': 'Pinwheel Squirrel', 'gale_wolf_pup': 'Gale Wolf Pup',
    'comet_dolphin': 'Comet Dolphin', 'stardust_bat': 'Stardust Bat',
    'aurora_reindeer': 'Aurora Reindeer', 'sunset_haetae': 'Sunset Haetae',
}
GRADES = {'easy': 2, 'mid': 5, 'hard': 3, 'secret': 2}          # 새 12종
GRADES_TOTAL = {'easy': 2, 'mid': 8, 'hard': 10, 'secret': 4}    # 보강 후 24종

checks = []


def check(name, ok, detail=None):
    checks.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name +
          ('' if ok else ' :: ' + json.dumps(detail, ensure_ascii=False)[:700]))


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]


def base_profile(**kw):
    p = {
        'coins': 100, 'tickets': 0, 'pity': 0, 'tries': 0, 'streak': 0,
        'got': {}, 'found': {}, 'machine': 'a3', 'theme': 'light', 'buff': None, 'foodBuff': None,
        'potatoTotal': 0, 'coinsEarned': 0, 'coinsSpent': 0, 'peakCoins': 100,
        'shiftsCompleted': 0, 'dollsSold': 0, 'mute': True, 'bgm': False, 'version': 1,
        'residentTour': {'owner': 'guest', 'index': 99, 'done': True, 'skipped': True,
                         'skipGifts': True, 'attempts': 0},
        'workshopTour': {'owner': 'guest', 'index': 99, 'skipped': True, 'granted': True},
        'paco': None, 'encounter': None,
        'collectionCompleted': {}, 'collectionClaims': {},
    }
    p.update(kw)
    return p


def found_map(ids):
    return {i: True for i in ids}


def got_map(ids):
    return {i: 1 for i in ids}


def open_with(page, profile, pits=None, lang='ko'):
    page.goto(URL)
    page.wait_for_function('() => window.ClawTown && ClawTown.game && window.ClawCollections')
    page.evaluate("""(arg) => {
      localStorage.clear();
      const p = arg.profile;
      p.lastCoin = Date.now();
      localStorage.setItem('claw_town_orig_v1:profile', JSON.stringify(p));
      if (arg.pits) {
        for (const k in arg.pits) {
          localStorage.setItem('claw_town_orig_v1:pit:' + k, JSON.stringify(arg.pits[k]));
          localStorage.setItem('claw_town_orig_v1:refill:' + k, String(Date.now()));
        }
      }
      localStorage.setItem('clawtown_lang', arg.lang);
    }""", {'profile': profile, 'pits': pits or {}, 'lang': lang})
    page.reload()
    page.wait_for_function('() => window.ClawTown && ClawTown.game && window.ClawCollections')
    page.wait_for_timeout(450)


def a3_progress(page):
    return page.evaluate("""() => {
      const st = ClawTown.game.state;
      const g = ClawCollections.machines.find(m => m.machine === 'a3');
      const pr = ClawCollections.progress(st, g, 0);
      return {id: g.id, titleId: g.titleId, title: g.title, members: g.members.length,
              count: pr.count, goal: pr.goal, complete: pr.complete, claimed: pr.claimed, ready: pr.ready};
    }""")


def stored_profile(page):
    return page.evaluate("() => JSON.parse(localStorage.getItem('claw_town_orig_v1:profile'))")


def stored_pit(page, mid='a3'):
    return page.evaluate("(mid) => JSON.parse(localStorage.getItem('claw_town_orig_v1:pit:' + mid) || 'null')", mid)


def main():
    os.makedirs(OUT, exist_ok=True)

    # ── A-1. 자산(PNG) 검사는 브라우저 밖에서 ─────────────────────────────
    h_expected = 2.06
    for did in NEW:
        path = os.path.join(ROOT, 'assets', 'dolls', did + '.png')
        ok = os.path.isfile(path)
        check('A 자산 %s.png 존재' % did, ok, path)
        if not ok:
            continue
        im = Image.open(path)
        rgba = im.convert('RGBA')
        a = np.asarray(rgba)[:, :, 3]
        ys, xs = np.where(a > 8)
        bm = im.size[1] - 1 - int(ys.max()) if len(ys) else -1
        corners = [int(a[0, 0]), int(a[0, -1]), int(a[-1, 0]), int(a[-1, -1])]
        check('A 자산 %s 320×320 팔레트 PNG' % did,
              im.size == (320, 320) and im.mode == 'P', {'size': im.size, 'mode': im.mode})
        check('A 자산 %s 모서리 α0 · 내용 있음' % did,
              corners == [0, 0, 0, 0] and len(ys) > 100, {'corners': corners, 'pixels': int(len(ys))})
        check('A 자산 %s 25KB 이하 경량 PNG' % did,
              os.path.getsize(path) <= 25 * 1024, os.path.getsize(path))

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(viewport={'width': 390, 'height': 844})
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))

        # ── A-2. 데이터·번역 계약 ─────────────────────────────────────────
        page.goto(URL)
        page.wait_for_function('() => window.ClawTown && ClawTown.game && window.ClawCollections')
        page.wait_for_timeout(400)
        data = page.evaluate("""(arg) => {
          const g = ClawTown.game, d = g.dolls;
          const a3 = g.machines.find(m => m.id === 'a3');
          const cols = ClawCollections.machines.find(m => m.machine === 'a3');
          const byId = {}; d.forEach(x => byId[x.id] = x);
          const grades = {}; a3.pool.forEach(x => grades[x.grade] = (grades[x.grade] || 0) + 1);
          const flat = {}; Object.keys(window.I18N_EN).forEach(k => {
            const sec = window.I18N_EN[k];
            if (sec && typeof sec === 'object') Object.keys(sec).forEach(kk => { flat[kk] = sec[kk]; });
          });
          const rows = arg.new.map(id => {
            const x = byId[id] || null;
            return x ? {id, name: x.name, desc: x.desc, tip: x.tip, grade: x.grade, stars: x.stars,
              weight: x.weight, size: x.size, grip: x.grip, img: x.img, imgScale: x.imgScale,
              imgY: x.imgY === undefined ? 0 : x.imgY, cog: x.cog,
              enName: flat[x.name] || null, enDesc: flat[x.desc] || null, enTip: flat[x.tip] || null} : {id};
          });
          return {dollCount: d.length, a3Len: a3.pool.length, a3Ids: a3.pool.map(x => x.id),
            target: a3.target || null, grades, colsMembers: cols.members.length,
            colsTitleId: cols.titleId, colsTitle: cols.title, colsGoalFromPool: cols.members.length,
            blurb: a3.blurb, blurbEn: flat[a3.blurb] || null, rows};
        }""", {'new': NEW})
        check('A a3 풀 24종', data['a3Len'] == 24, data['a3Len'])
        check('A a3 한 판 목표 14마리', data['target'] == 14, data['target'])
        check('A 기존 12종 유지 + 새 12종', set(OLD + NEW) == set(data['a3Ids']), sorted(set(OLD + NEW) ^ set(data['a3Ids'])))
        check('A 보강 후 등급 분포 easy2·mid8·hard10·secret4', data['grades'] == GRADES_TOTAL, data['grades'])
        new_grades = {}
        for row in data['rows']:
            if 'grade' in row:
                new_grades[row['grade']] = new_grades.get(row['grade'], 0) + 1
        check('A 신규 12종 등급 분포 easy2·mid5·hard3·secret2', new_grades == GRADES, new_grades)
        check('A 컬렉션 목표 자동 24종 (members)', data['colsMembers'] == 24, data['colsMembers'])
        check('A 칭호 collection_a3 · 숲속의 수집가 유지', data['colsTitleId'] == 'collection_a3' and data['colsTitle'] == '숲속의 수집가',
              [data['colsTitleId'], data['colsTitle']])
        check('A 기계 소개 영문 있음', bool(data['blurbEn']), data['blurbEn'])
        for row in data['rows']:
            did = row['id']
            if 'name' not in row:
                check('A 데이터 %s 존재' % did, False)
                continue
            check('A 데이터 %s 이름·설명·팁·이미지' % (did,),
                  row['name'] == KO[did] and bool(row['desc']) and bool(row['tip']) and
                  row['img'] == 'assets/dolls/%s.png' % did and float(row['imgScale']) == 2.06,
                  {k: row.get(k) for k in ('name', 'img', 'imgScale')})
            check('A 수치 %s 등급 별·무게·크기·집기·cog' % did,
                  row['stars'] == {'easy': 1, 'mid': 2, 'hard': 3, 'secret': 4}[row['grade']] and
                  row['grade'] in GRADES and float(row['weight']) > 0 and float(row['size']) > 0 and
                  float(row['grip']) > 0 and isinstance(row['cog'], dict),
                  {k: row.get(k) for k in ('grade', 'stars', 'weight', 'size', 'grip', 'cog')})
            check('A 번역 %s 영문 이름·설명·팁' % did,
                  row['enName'] == EN[did] and bool(row['enDesc']) and bool(row['enTip']) and
                  not any('\uac00' <= ch <= '\ud7a3' for ch in row['enName'] + row['enDesc'] + row['enTip']),
                  {'enName': row['enName'], 'enDesc': row['enDesc'], 'enTip': row['enTip']})
            # imgY 는 원본 PNG 아래 여백만큼 그림을 내려 발밑을 몸체 바닥에 맞춘다
            path = os.path.join(ROOT, 'assets', 'dolls', did + '.png')
            if os.path.isfile(path):
                im = Image.open(path).convert('RGBA')
                a = np.asarray(im)[:, :, 3]
                ys, _ = np.where(a > 8)
                bm = im.size[1] - 1 - int(ys.max())
                exp = -0.03 + (bm / 320.0) * h_expected
                check('A imgY %s 하단 정렬(%+.2f)' % (did, row['imgY']), abs(row['imgY'] - exp) <= 0.025,
                      {'imgY': row['imgY'], 'expected': round(exp, 3), 'bottom_margin': bm})
        check('A 콘솔·페이지 오류 0 (초기 로드)', not errors, errors[:3])

        # ── B-1. 확장 전 12종 완성자(스냅샷 있음 · 수령 완료) ──────────────
        pit_old = {'v': 1, 'list': [{'id': d, 'x': round(0.22 + i * 0.045, 4), 'y': 0.82, 'a': 0} for i, d in enumerate(OLD)]}
        p1 = base_profile(coins=123, peakCoins=400, tries=40, pity=3,
                          got=got_map(OLD), found=found_map(OLD),
                          collectionCompleted={'machine:a3': True},
                          collectionClaims={'machine:a3': 170})
        open_with(page, p1, pits={'a3': pit_old})
        pr1 = a3_progress(page)
        check('B1 완성자 진행률 12/24 · complete 유지 · claimed', pr1['count'] == 12 and pr1['goal'] == 24 and
              pr1['complete'] and pr1['claimed'] and not pr1['ready'], pr1)
        pit1 = page.evaluate("() => ({len: ClawTown.game.world.pit.length, ids: ClawTown.game.world.pit.map(b => b.id), machine: ClawTown.game.state.machine})")
        check('B1 옛 pit:a3 12마리 그대로 로드', pit1['machine'] == 'a3' and pit1['len'] == 12 and
              all(i in OLD for i in pit1['ids']), pit1)
        wrote = page.evaluate("() => ClawTown.game.writeProfile()")
        sp1 = stored_profile(page)
        check('B1 저장 성공 · 코인 123 유지(보상 중복 0)', wrote and sp1['coins'] == 123, {'wrote': wrote, 'coins': sp1.get('coins')})
        check('B1 스냅샷·수령 기록 유지', sp1['collectionCompleted'].get('machine:a3') is True and
              sp1['collectionClaims'].get('machine:a3') == 170,
              {'completed': sp1.get('collectionCompleted'), 'claims': sp1.get('collectionClaims')})
        check('B1 found 12종 유지 · 새 12종 안 섞임', set(k for k, v in sp1['found'].items() if v) == set(OLD), sorted(sp1['found'].keys()))
        pr1b = a3_progress(page)
        check('B1 저장 뒤에도 12/24 · complete 유지', pr1b['count'] == 12 and pr1b['goal'] == 24 and pr1b['complete'], pr1b)

        # 화면: 도감 컬렉션 카드
        page.evaluate("""() => {
          document.querySelectorAll('.rt-skip').forEach(b => { try { b.click(); } catch (e) {} });
          ClawTown.game.closeDailyBanner && ClawTown.game.closeDailyBanner();
          ClawTown.game.showScreen('dex');
          const tab = document.querySelector('.dex-tab[data-dex="collection"]');
          if (tab) tab.click();
        }""")
        page.wait_for_timeout(500)
        card_txt = page.evaluate("""() => {
          const cards = [...document.querySelectorAll('#collectionWrap .collection-card')];
          const c = cards.find(x => x.innerText.includes('자연·판타지관'));
          return c ? c.innerText.replace(/\\n+/g, ' | ') : '';
        }""")
        check('C1 도감 컬렉션 카드 12/24종 · 수령 완료', '12/24종' in card_txt and '수령 완료' in card_txt, card_txt[:300])
        page.evaluate("""() => {
          const c = [...document.querySelectorAll('#collectionWrap .collection-card')].find(x => x.innerText.includes('자연·판타지관'));
          if (c) c.scrollIntoView({block: 'center'});
        }""")
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(OUT, 'collection_a3_legacy_390.png'))

        # ── B-2. 확장 전 부분 수집 저장(5종) → 새 pit 14마리 ───────────────
        p2 = base_profile(coins=77, got=got_map(OLD[:5]), found=found_map(OLD[:5]))
        open_with(page, p2)
        pr2 = a3_progress(page)
        check('B2 부분 저장 5/24 진행 중', pr2['count'] == 5 and pr2['goal'] == 24 and
              not pr2['complete'] and not pr2['ready'], pr2)
        pit2 = stored_pit(page)
        pool2 = set(page.evaluate("() => ClawTown.game.machines.find(m => m.id === 'a3').pool.map(d => d.id)"))
        lst2 = (pit2 or {}).get('list') or []
        check('B2 빈 pit → 한 판 14마리 자동 채움 · 전부 a3 풀', len(lst2) == 14 and
              all(it.get('id') in pool2 for it in lst2), {'len': len(lst2), 'ids': [it.get('id') for it in lst2]})
        page.evaluate("() => ClawTown.game.writeProfile()")
        sp2 = stored_profile(page)
        check('B2 부분 저장 스냅샷 없음 · found 5종 유지',
              'machine:a3' not in (sp2.get('collectionCompleted') or {}) and
              set(k for k, v in sp2['found'].items() if v) == set(OLD[:5]), sp2.get('collectionCompleted'))
        page.reload()
        page.wait_for_function('() => window.ClawTown && ClawTown.game && window.ClawTown.game.state')
        page.wait_for_timeout(400)
        pr2b = a3_progress(page)
        pit2b = page.evaluate("() => ClawTown.game.world.pit.length")
        check('B2 재로드 후에도 5/24 · pit 14마리 유지', pr2b['count'] == 5 and pr2b['goal'] == 24 and pit2b == 14,
              {'progress': pr2b, 'pit': pit2b})

        # ── B-3. 스냅샷 없는 옛 12종 저장 → 신규 기준 24종 미달 ───────────
        p3 = base_profile(got=got_map(OLD), found=found_map(OLD))
        open_with(page, p3)
        pr3 = a3_progress(page)
        check('B3 스냅샷 없는 12종 저장은 12/24 진행 중(완성·보상 아님)',
              pr3['count'] == 12 and pr3['goal'] == 24 and not pr3['complete'] and not pr3['ready'], pr3)
        cl3 = page.evaluate("() => { const st = ClawTown.game.state; const r = ClawCollections.claim(st, 'all', 'machine:a3'); return r; }")
        check('B3 보상 청구 0', not cl3.get('claims'), cl3)
        page.evaluate("() => ClawTown.game.writeProfile()")
        sp3 = stored_profile(page)
        check('B3 스냅샷 새로 쓰지 않음', 'machine:a3' not in (sp3.get('collectionCompleted') or {}), sp3.get('collectionCompleted'))

        # ── B-4. 24종 완성 신규 저장 → 보상 1회 · 스냅샷 · 재로드 ─────────
        p4 = base_profile(coins=50, got=got_map(OLD + NEW), found=found_map(OLD + NEW))
        open_with(page, p4)
        pr4 = a3_progress(page)
        check('B4 24종 완성 · 보상 받기 가능', pr4['count'] == 24 and pr4['goal'] == 24 and
              pr4['complete'] and not pr4['claimed'] and pr4['ready'], pr4)
        cl4 = page.evaluate("() => { const st = ClawTown.game.state; const r = ClawCollections.claim(st, 'all', 'machine:a3'); return r; }")
        check('B4 보상 machine:a3 170코인 1회', cl4.get('claims') == {'machine:a3': 170} and cl4.get('coins') == 170, cl4)
        page.evaluate("() => ClawTown.game.writeProfile()")
        sp4 = stored_profile(page)
        check('B4 저장 시 완성 스냅샷 기록', sp4['collectionCompleted'].get('machine:a3') is True, sp4.get('collectionCompleted'))
        page.reload()
        page.wait_for_function('() => window.ClawTown && ClawTown.game && window.ClawTown.game.state')
        page.wait_for_timeout(400)
        pr4b = a3_progress(page)
        check('B4 재로드 후 24/24 · ready 유지', pr4b['count'] == 24 and pr4b['goal'] == 24 and pr4b['ready'], pr4b)
        cl4b = page.evaluate("""() => {
          const st = ClawTown.game.state; st.collectionClaims['machine:a3'] = 170;
          const r = ClawCollections.claim(st, 'all', 'machine:a3');
          return {claims: r.claims, coins: r.coins};
        }""")
        check('B4 수령 완료 뒤 중복 청구 0', not cl4b.get('claims'), cl4b)
        pr4c = a3_progress(page)
        check('B4 수령 완료 표시', pr4c['complete'] and pr4c['claimed'] and not pr4c['ready'], pr4c)

        # ── C-2. 영어 모드 도감 a3 필터 ───────────────────────────────────
        p5 = base_profile(got=got_map(OLD + NEW), found=found_map(OLD + NEW))
        open_with(page, p5, lang='en')
        page.evaluate("""() => {
          document.querySelectorAll('.rt-skip').forEach(b => { try { b.click(); } catch (e) {} });
          ClawTown.game.closeDailyBanner && ClawTown.game.closeDailyBanner();
          ClawTown.game.showScreen('dex');
        }""")
        page.wait_for_timeout(400)
        clicked = page.evaluate("""() => {
          const b = [...document.querySelectorAll('#dexFilters .dfilter')].find(x => /Nature|자연/.test(x.textContent));
          if (b) { b.click(); return b.textContent; } return '';
        }""")
        page.wait_for_timeout(400)
        grid_txt = page.evaluate("() => document.getElementById('dexGrid').innerText")
        missing_en = [en for en in EN.values() if en not in grid_txt]
        hangul_ko = [ko for ko in KO.values() if ko in grid_txt]
        check('C2 영어 모드 a3 필터 선택', bool(clicked), clicked)
        check('C2 새 12종 영문 이름 12/12 표시', not missing_en, {'missing': missing_en, 'filter': clicked})
        check('C2 한글 이름 남지 않음', not hangul_ko, hangul_ko)
        check('C2 콘솔·페이지 오류 0 (전체 시나리오)', not errors, errors[:3])
        page.screenshot(path=os.path.join(OUT, 'dex_a3_en_390.png'))

        browser.close()
    srv.shutdown()

    failed = [c for c in checks if not c[1]]
    print('\n총 %d항목 · 통과 %d · 실패 %d' % (len(checks), len(checks) - len(failed), len(failed)))
    if failed:
        sys.exit(1)


if __name__ == '__main__':
    main()
