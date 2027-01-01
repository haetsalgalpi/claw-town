/* 🔍 도감 인형 검색 · 희귀도 · 재능 필터 검증 (전체 도감 탭)
   실행: node scripts/test-dex-search.cjs (playwright-core · CHROME_BIN)
   · 검색: 인형 이름(한/영) · 재능 이름(한/영), 여러 낱말은 모두 포함해야 함
   · 희귀도: DATA.GRADE 5등급(노멀·보통·레어·시크릿·기념) — 미발견 인형도 카드에 등급이 보이므로 그대로 거른다
   · 재능: 12종 — 미발견 인형의 재능은 도감에서 아직 보여 주지 않으므로 보유(발견) 인형만 걸린다
   · 이름 검색도 미발견 인형의 '???' 이름은 걸리지 않는다
   · 기존 기계 필터와 AND 조합, 초기화·× 지우기, 빈 결과 문구, 인형 교환·컬렉션 탭에서 숨김
   · 390/320 · 한/영 · 넘침·번역 검증. 외부 요청은 모두 막는다. */
'use strict';
const { chromium } = require('playwright-core'), assert = require('assert'), path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '..'), URL0 = 'http://127.0.0.1:8098/';
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };

const OWNED = ['siamese', 'ragdoll', 'mainecoon', 'tuxedo', 'tabby_bell_cat', 'pini_pink'];

/* ---------- 1) 정적 검사: 마크업 · 캐시버스터 · 번역 ---------- */
const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
['id="dexTools"', 'id="dexSearch"', 'id="dexSearchClear"', 'id="dexRarity"', 'id="dexTalent"', 'id="dexActive"', 'id="dexCount"', 'id="dexReset"']
  .forEach(s => ok(idx.includes(s), 'index.html ' + s));
ok(idx.includes('css/app.css?v=DexSearch1'), 'app.css 캐시버스터 DexSearch1');
ok(idx.includes('js/game.js?v=ConfessDex1'), 'game.js 캐시버스터 ConfessDex1');
ok(idx.includes('js/i18n-en.js?v=ConfessDex1'), 'i18n-en.js 캐시버스터 ConfessDex1');
const en = fs.readFileSync(path.join(ROOT, 'js/i18n-en.js'), 'utf8');
[['희귀도', 'Rarity'], ['재능', 'Talent'], ['희귀도 필터', 'Rarity filter'], ['검색어 지우기', 'Clear search'], ['조건에 맞는 인형이 없어요', 'No dolls match this filter.'], ['총 {0}종', '{0} found']]
  .forEach(([k, v]) => ok(en.includes(`"${k}": "${v}"`), 'EN 번역 ' + k));
ok(en.includes('"인형 이름 또는 재능 검색": "Search name or talent"'), '검색창 placeholder 기존 번역 재사용');

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });

  async function open(w, h, lang) {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await c.addInitScript(l => localStorage.setItem('clawtown_lang', l), lang);
    const p = await c.newPage(), errors = [];
    p.setDefaultTimeout(9000);
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => d.accept());
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p.route(URL0 + '**', r => {
      const f = decodeURIComponent(new URL(r.request().url()).pathname);
      return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort());
    });
    await p.goto(URL0 + '?loading=off', { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.ClawTown && ClawTown.game && window.MineData);
    await p.addStyleTag({ content: '#dailyBannerModal, #residentTour { display: none !important; }' });
    await p.evaluate(owned => {
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      const s = ClawTown.game.state;
      s.residentTour = { index: 99, done: true, skipped: true };
      s.featureGuides = { mine: true, dex: true, events: true, workshop: true, garden: true };
      s.got = {}; s.found = {};
      owned.forEach(id => { s.got[id] = 1; s.found[id] = true; });
      ClawTown.game.showScreen('dex');
    }, OWNED);
    await p.waitForTimeout(180);
    return { c, p, errors, w, h, lang };
  }

  const snap = t => t.p.evaluate(() => {
    const gridCards = [...document.querySelectorAll('#dexGrid .dex-card')];
    const q = s => document.querySelector(s);
    const onOf = sel => { const e = q(sel); return e ? e.textContent.trim() : ''; };
    return {
      ids: gridCards.map(e => e.getAttribute('data-doll')),
      names: gridCards.map(e => (e.querySelector('.dc-name') || {}).textContent.trim()),
      gradeLabels: gridCards.map(e => ((e.querySelector('.dc-grade-l') || {}).textContent || '').trim()),
      locked: gridCards.filter(e => e.classList.contains('locked')).length,
      giftCards: gridCards.filter(e => e.classList.contains('memorial')).map(e => e.getAttribute('data-doll')),
      giftHead: !!q('#dexGrid .dex-section-head.memorial'),
      empty: onOf('#dexGrid .dex-empty'),
      count: onOf('#dexCount'),
      activeHidden: q('#dexActive').hidden,
      clearHidden: q('#dexSearchClear').hidden,
      toolsHidden: q('#dexTools').hidden,
      filtersHidden: q('#dexFilters').hidden,
      gridHidden: q('#dexGrid').hidden,
      swapHidden: q('#swapWrap').hidden,
      collectionHidden: q('#collectionWrap').hidden,
      inputVal: q('#dexSearch').value,
      rarityOn: q('#dexRarity .dex-chip.on') ? q('#dexRarity .dex-chip.on').getAttribute('data-rarity') : null,
      talentOn: q('#dexTalent .dex-chip.on') ? q('#dexTalent .dex-chip.on').getAttribute('data-talent') : null,
      rarLabels: [...document.querySelectorAll('#dexRarity .dex-chip')].map(e => e.textContent.trim()),
      talLabels: [...document.querySelectorAll('#dexTalent .dex-chip')].map(e => e.textContent.trim()),
      placeholder: q('#dexSearch').getAttribute('placeholder'),
      ariaSearch: q('#dexSearch').getAttribute('aria-label'),
      ariaClear: q('#dexSearchClear').getAttribute('aria-label'),
      rowLabels: [...document.querySelectorAll('.dex-row-label')].map(e => e.textContent.trim()),
      resetText: q('#dexReset').textContent.trim(),
      over: document.documentElement.scrollWidth > innerWidth,
      toolsBox: (() => { const r = q('#dexTools').getBoundingClientRect(); return { l: r.left, r: r.right, w: r.width }; })(),
    };
  });

  const meta = t => t.p.evaluate(() => {
    const g = ClawTown.game, D = g.dolls, MD = window.MineData, I = window.I18N_EN;
    const flat = {};
    (function walk(o) {
      if (!o || typeof o !== 'object') return;
      Object.keys(o).forEach(k => {
        if (k === 'meta') return;
        const v = o[k];
        if (typeof v === 'string') flat[k] = v; else if (v && typeof v === 'object') walk(v);
      });
    })(I);
    const found = id => !!(g.state.found[id] || (g.state.got[id] || 0) > 0);
    const info = {};
    D.forEach(d => {
      info[d.id] = { id: d.id, name: d.name, en: flat[d.name] || d.name, grade: d.grade, gift: !!d.commemorative,
        talent: d.commemorative ? -1 : MD.talentOf(d.id), found: found(d.id) };
    });
    return { info, talents: MD.TALENTS.map(x => ({ name: x.name, en: flat[x.name] || x.name })),
      gradeKeys: Object.keys(window.CLAW_DATA.GRADE), grades: window.CLAW_DATA.GRADE, lang: document.documentElement.lang };
  });

  const settle = t => t.p.waitForTimeout(130);
  const setSearch = async (t, v) => { await t.p.fill('#dexSearch', v); await settle(t); };
  const clickRarity = async (t, id) => { await t.p.click(`#dexRarity .dex-chip[data-rarity="${id}"]`); await settle(t); };
  const clickTalent = async (t, id) => { await t.p.click(`#dexTalent .dex-chip[data-talent="${id}"]`); await settle(t); };
  const clickReset = async t => { await t.p.click('#dexReset'); await settle(t); };

  async function run(w, h, lang) {
    const t = await open(w, h, lang), p = t.p, enMode = lang === 'en';
    const tag = `${w}-${lang}`;
    const m = await meta(t);
    const zh = id => (enMode ? m.info[id].en : m.info[id].name);
    const tr = async (ko, vars) => p.evaluate(([k, v]) => I18n.t(k, v), [ko, vars]);
    const expectedCount = async num => p.evaluate(num => I18n.t('총 {0}종', [num]), num);
    /* 표시 이름: 발견 인형은 번역 이름, 미발견은 '???' */
    const nameOf = id => m.info[id].found ? zh(id) : '???';
    /* 새 필터 기준 기대 목록 — 기본 도감에 보이는 카드(baseline) 안에서만 센다 */
    const expectQuery = (baseline, query) => {
      const q = query.replace(/\s+/g, ' ').trim().toLowerCase();
      return baseline.filter(id => {
        const d = m.info[id];
        if (!d.found) return false;
        const tal = d.talent >= 0 ? m.talents[d.talent] : null;
        const hay = [d.name, d.en, tal ? tal.name : '', tal ? tal.en : ''].join(' ').toLowerCase();
        return q.split(' ').every(tok => hay.includes(tok));
      });
    };
    const byRarity = (list, g) => list.filter(id => m.info[id].grade === g);
    const byTalentFound = (list, k) => list.filter(id => m.info[id].found && m.info[id].talent === k);

    /* ── 기본 상태 ── */
    let s = await snap(t), base = s.ids.slice();
    ok(base.length > 100, tag + ' 기본 도감 카드 ' + base.length);
    eq(s.toolsHidden, false, tag + ' 전체 도감에서 필터 바 보임');
    eq(s.activeHidden, true, tag + ' 기본에서는 결과 줄 숨김');
    eq(s.empty, '', tag + ' 기본 빈 결과 없음');
    eq(s.count, '', tag + ' 기본 결과 수 없음');
    eq(s.clearHidden, true, tag + ' 기본 × 버튼 숨김');
    eq(s.inputVal, '', tag + ' 기본 검색창 비어 있음');
    eq(s.rarityOn, 'all', tag + ' 희귀도 기본 전체');
    eq(s.talentOn, 'all', tag + ' 재능 기본 전체');
    eq(s.rarLabels, await p.evaluate(() => ['전체'].concat(Object.keys(window.CLAW_DATA.GRADE).map(k => window.CLAW_DATA.GRADE[k].label)).map(k => I18n.t(k))), tag + ' 희귀도 칩 라벨');
    eq(s.talLabels, await p.evaluate(() => ['전체'].concat(window.MineData.TALENTS.map(x => x.name)).map(k => I18n.t(k))), tag + ' 재능 칩 13개 라벨');
    eq(s.talLabels.length, 13, tag + ' 재능 칩 = 전체 + 12종');
    eq(s.placeholder, await tr('인형 이름 또는 재능 검색'), tag + ' placeholder 번역');
    eq(s.ariaSearch, await tr('인형 이름 또는 재능 검색'), tag + ' 검색창 aria-label');
    eq(s.ariaClear, await tr('검색어 지우기'), tag + ' × aria-label');
    eq(s.rowLabels, [await tr('희귀도'), await tr('재능')], tag + ' 줄 라벨');
    eq(s.resetText, await tr('초기화'), tag + ' 초기화 라벨');
    /* 기본 카드 이름·등급 표시 */
    eq(s.names, base.map(nameOf), tag + ' 기본 카드 이름(미발견 ???)');
    eq(s.locked, base.filter(id => !m.info[id].found).length, tag + ' 잠긴 카드 수');
    const gradeLabelText = async g => tr(m.grades[g].label);
    for (const g of m.gradeKeys) {
      const chipLabel = await gradeLabelText(g);
      const mine = base.filter(id => m.info[id].grade === g);
      ok(mine.length > 0 && mine.every((id, i) => s.gradeLabels[base.indexOf(id)] === chipLabel), tag + ' 카드 등급 라벨 ' + g + ' = ' + chipLabel);
    }
    if (enMode) {
      const korean = await p.evaluate(() => [...document.querySelectorAll('#dexTools .dex-chip, .dex-row-label, #dexActive button')].map(e => e.textContent).join(' '));
      ok(!/[가-힣]/.test(korean), tag + ' 영어 모드 필터 바 한글 없음');
      ok(!s.names.some(x => /[가-힣]/.test(x)), tag + ' 영어 모드 카드 이름 한글 없음');
      ok(s.gradeLabels.every(x => x && !/[가-힣]/.test(x)), tag + ' 영어 모드 등급 라벨 한글 없음');
    }

    /* ── 이름 검색: 한글·영문 어느 쪽으로도 ── */
    await setSearch(t, '랙');
    s = await snap(t);
    let exp = expectQuery(base, '랙');
    eq(exp, ['ragdoll'], tag + ' 기대: 랙 → 랙돌');
    eq(s.ids, exp, tag + ' 한글 이름 검색 "랙"');
    ok(s.ids.includes('ragdoll') && s.ids.length === 1, tag + ' "랙"은 보유 랙돌 1종');
    eq(s.names, exp.map(nameOf), tag + ' 검색 결과 이름 번역');
    eq(s.count, await expectedCount(exp.length), tag + ' 결과 수 ' + exp.length);
    eq(s.activeHidden, false, tag + ' 검색 시 결과 줄 표시');
    eq(s.clearHidden, false, tag + ' 검색 시 × 표시');
    /* × 버튼: 검색만 지운다 */
    await p.click('#dexSearchClear'); await settle(t);
    s = await snap(t);
    eq([s.inputVal, s.ids.length, s.activeHidden, s.clearHidden], ['', base.length, true, true], tag + ' × 지우기 → 기본 복귀');
    /* 영문 이름 검색 — 영어 모드에서도 한국어 모드에서도 */
    await setSearch(t, 'Ragdoll'); s = await snap(t);
    eq(s.ids, ['ragdoll'], tag + ' 영문 이름 검색 "Ragdoll"');
    await setSearch(t, 'Maeng'); s = await snap(t);
    eq(s.ids, ['mainecoon'], tag + ' 부분 영문 이름 검색 "Maeng"');
    /* 여러 낱말 AND */
    await setSearch(t, '치유 랙'); s = await snap(t);
    eq(s.ids, ['ragdoll'], tag + ' 여러 낱말 검색 "치유 랙"');

    /* ── 미발견 이름은 검색으로도 안 걸린다 ── */
    ok(!m.info.abyssinian.found, tag + ' 아비시니안은 미보유');
    await setSearch(t, '아비시니안'); s = await snap(t);
    eq(s.ids, [], tag + ' 미발견 이름 한글 검색 → 0');
    eq(s.empty, await tr('조건에 맞는 인형이 없어요'), tag + ' 빈 결과 문구');
    eq(s.count, await expectedCount(0), tag + ' 0종 표시');
    await setSearch(t, 'Abyssinian'); s = await snap(t);
    eq(s.ids, [], tag + ' 미발견 이름 영문 검색 → 0');
    /* 미발견 이름이 '???' 로만 보이는지 — 잠긴 카드 이름은 전부 ??? */
    await setSearch(t, 'zzzz-no-such'); s = await snap(t);
    eq([s.ids.length, s.empty], [0, await tr('조건에 맞는 인형이 없어요')], tag + ' 없는 이름 → 빈 결과');

    /* ── 재능 이름 검색 (한/영) ── */
    await setSearch(t, '파괴'); s = await snap(t); exp = expectQuery(base, '파괴');
    ok(exp.length >= 1 && exp.every(id => m.info[id].found && m.info[id].talent === 0), tag + ' 기대: 파괴 → 보유 재능0');
    eq(s.ids, exp, tag + ' 재능 이름 한글 검색 "파괴" (보유 인형만)');
    ok(s.ids.includes('siamese') && !s.ids.includes('pini_pink'), tag + ' 기념 인형은 재능 없음(제외)');
    await setSearch(t, 'Demolition'); s = await snap(t);
    eq(s.ids, exp, tag + ' 재능 영문 이름 검색 "Demolition"');
    await setSearch(t, 'Alchemist'); s = await snap(t);
    eq(s.ids, ['tuxedo'], tag + ' 재능 영문 이름 검색 "Alchemist"');
    await setSearch(t, '연금'); s = await snap(t);
    eq(s.ids, ['tuxedo'], tag + ' 재능 한글 검색 "연금"');
    await setSearch(t, '치유'); s = await snap(t); exp = expectQuery(base, '치유');
    eq(s.ids, exp, tag + ' 재능 "치유" → 보유 2종');
    eq(exp.slice().sort(), ['mainecoon', 'ragdoll'], tag + ' 치유 보유 = 맹이·랙돌');
    await clickReset(t);

    /* ── 희귀도 필터 ── */
    await clickRarity(t, 'hard'); s = await snap(t); exp = byRarity(base, 'hard');
    ok(exp.length > 20, tag + ' 레어 기대 수 ' + exp.length);
    eq(s.ids, exp, tag + ' 희귀도 레어');
    eq(s.names, exp.map(nameOf), tag + ' 레어 카드 이름(미발견 ???)');
    eq(s.locked, exp.filter(id => !m.info[id].found).length, tag + ' 레어 잠긴 카드 수(미발견도 포함)');
    eq(s.gradeLabels.every(x => x === s.rarLabels[3]), true, tag + ' 레어 카드 등급 라벨');
    eq(s.count, await expectedCount(exp.length), tag + ' 레어 결과 수');
    eq(s.giftHead, false, tag + ' 레어에는 기념 구역 없음');
    eq([s.rarityOn, s.talentOn], ['hard', 'all'], tag + ' 선택 상태 표시');
    await clickRarity(t, 'easy'); s = await snap(t); exp = byRarity(base, 'easy');
    eq(s.ids, exp, tag + ' 희귀도 노멀');
    ok(s.ids.includes('siamese') && s.ids.includes('tabby_bell_cat'), tag + ' 노멀에 보유 2종');
    /* 기념 등급 = 기념 인형 2종 */
    await clickRarity(t, 'memorial'); s = await snap(t);
    eq(s.ids, ['pini_pink', 'gipi_butter'], tag + ' 희귀도 기념 → 기념 인형 2종');
    eq(s.giftCards, ['pini_pink', 'gipi_butter'], tag + ' 기념 카드 2장');
    eq(s.giftHead, true, tag + ' 기념 구역 머리');
    eq(s.names, ['pini_pink', 'gipi_butter'].map(nameOf), tag + ' 기념 카드 이름');
    eq(s.locked, 1, tag + ' 기념 미보유 1장 잠김');
    await clickReset(t);
    s = await snap(t);
    eq([s.rarityOn, s.activeHidden, s.ids.length], ['all', true, base.length], tag + ' 초기화 → 기본 복귀');

    /* ── 재능 필터 (보유 인형만) ── */
    await clickTalent(t, '1'); s = await snap(t); exp = byTalentFound(base, 1);
    eq(exp.slice().sort(), ['mainecoon', 'ragdoll'], tag + ' 기대: 재능1 보유 = 랙돌·맹이');
    eq(s.ids, exp, tag + ' 재능 필터 치유의 천사 → 보유 2종');
    eq(s.names, exp.map(nameOf), tag + ' 재능 결과 이름(번역)');
    eq(s.locked, 0, tag + ' 재능 필터 결과에 잠긴 카드 없음');
    eq(s.count, await expectedCount(2), tag + ' 재능 결과 수 2');
    eq(s.talentOn, '1', tag + ' 재능 칩 선택 표시');
    /* 보유 인형이 없는 재능 → 미발견 인형의 재능은 드러나지 않는다 */
    const emptyTalent = [...Array(12).keys()].find(k => byTalentFound(base, k).length === 0);
    ok(emptyTalent !== undefined, tag + ' 보유 0인 재능 존재');
    const allWithTalent = base.filter(id => m.info[id].talent === emptyTalent);
    ok(allWithTalent.length > 0, tag + ' 그 재능의 미발견 인형은 있음(' + allWithTalent.length + ')');
    await clickTalent(t, String(emptyTalent)); s = await snap(t);
    eq(s.ids, [], tag + ' 보유 0인 재능 필터 → 0종(미발견 재능 비공개)');
    eq(s.empty, await tr('조건에 맞는 인형이 없어요'), tag + ' 재능 빈 결과 문구');
    /* 연금술사 → 보유 턱시도고양이만 */
    await clickTalent(t, '10'); s = await snap(t);
    eq(s.ids, ['tuxedo'], tag + ' 재능 연금술사 → 보유 턱시도고양이 1종');
    ok(base.filter(id => m.info[id].talent === 10).length > s.ids.length, tag + ' 연금술사 미발견 인형은 빠짐');
    /* 기념 인형은 재능 필터에서 빠진다 */
    await clickRarity(t, 'memorial'); s = await snap(t);
    eq([s.ids.length, s.empty], [0, await tr('조건에 맞는 인형이 없어요')], tag + ' 기념 + 재능 → 0종');
    await clickReset(t);

    /* ── 기존 기계 필터와 AND 조합 ── */
    const a1Name = await tr('동물 친구');
    await p.locator('#dexFilters .dfilter', { hasText: a1Name }).first().click(); await settle(t);
    s = await snap(t);
    const a1Ids = s.ids.slice();
    ok(a1Ids.length > 10 && a1Ids.length < base.length, tag + ' 동물 친구관 필터 ' + a1Ids.length);
    eq(s.activeHidden, true, tag + ' 기계 필터만으로는 결과 줄 안 뜸');
    await clickRarity(t, 'hard'); s = await snap(t); exp = byRarity(a1Ids, 'hard');
    eq(s.ids, exp, tag + ' 기계 + 희귀도 레어 AND');
    await clickTalent(t, '1'); s = await snap(t); exp = byTalentFound(byRarity(a1Ids, 'hard'), 1);
    eq(s.ids, exp, tag + ' 기계 + 희귀도 + 재능 AND');
    ok(s.ids.length >= 1 && s.ids.every(id => m.info[id].grade === 'hard' && m.info[id].talent === 1 && m.info[id].found), tag + ' AND 결과 조건 확인');
    await setSearch(t, '랙'); s = await snap(t);
    eq(s.ids, exp.filter(id => m.info[id].name.includes('랙') || m.info[id].en.toLowerCase().includes('랙')), tag + ' 기계 + 희귀도 + 재능 + 검색 AND');
    await setSearch(t, '맹'); s = await snap(t);
    ok(!s.ids.includes('mainecoon'), tag + ' 맹이는 시크릿이라 레어 AND에서 빠짐');
    await p.click('#dexSearchClear'); await settle(t); s = await snap(t);
    eq(s.ids, exp, tag + ' × 는 검색만 지우고 필터 유지');
    await clickReset(t); s = await snap(t);
    eq(s.ids, a1Ids, tag + ' 초기화는 새 필터만 지우고 기계 필터 유지');
    eq([s.rarityOn, s.talentOn, s.activeHidden, s.inputVal], ['all', 'all', true, ''], tag + ' 초기화 상태');
    /* 기계 필터를 전체로 되돌린다 */
    await p.locator('#dexFilters .dfilter', { hasText: await tr('전체') }).first().click(); await settle(t);
    s = await snap(t);
    eq(s.ids.length, base.length, tag + ' 기계 필터 전체 → 기본 카드 수');

    /* ── 탭 전환: 전체 도감에서만 보인다 ── */
    await clickRarity(t, 'hard');
    await p.click('.dex-tab[data-dex="swap"]'); await settle(t); s = await snap(t);
    eq([s.toolsHidden, s.filtersHidden, s.gridHidden, s.swapHidden], [true, true, true, false], tag + ' 인형 교환 탭: 필터 바 숨김');
    await p.click('.dex-tab[data-dex="collection"]'); await settle(t); s = await snap(t);
    eq([s.toolsHidden, s.collectionHidden], [true, false], tag + ' 컬렉션 탭: 필터 바 숨김');
    await p.click('.dex-tab[data-dex="all"]'); await settle(t); s = await snap(t);
    eq([s.toolsHidden, s.gridHidden, s.rarityOn], [false, false, 'hard'], tag + ' 전체 도감 복귀: 필터 바·선택 유지');
    await clickReset(t);

    /* ── 배치 · 넘침 · 탭 크기 ── */
    s = await snap(t);
    ok(!s.over, tag + ' 가로 넘침 없음');
    ok(s.toolsBox.l >= 0 && s.toolsBox.r <= w + 0.5, tag + ' 필터 바 화면 안 (' + Math.round(s.toolsBox.r) + '/' + w + ')');
    const layout = await p.evaluate(() => {
      const box = e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
      const tools = box(document.getElementById('dexTools'));
      const inp = box(document.getElementById('dexSearch'));
      const chips = [...document.querySelectorAll('#dexRarity .dex-chip')].map(box);
      const tal = document.getElementById('dexTalent');
      const talChips = [...tal.querySelectorAll('.dex-chip')];
      const overflow = [...document.querySelectorAll('#dexRarity .dex-chip, #dexTools .dex-row')].filter(e => e.scrollWidth > e.clientWidth + 1).length;
      const imgs = [...tal.querySelectorAll('img')];
      return {
        inpRightOk: inp.r <= tools.r + 0.5, inpLeftOk: inp.l >= tools.l - 0.5, inpH: inp.h,
        rarInside: chips.every(c => c.l >= tools.l - 0.5 && c.r <= tools.r + 0.5),
        rowOverflow: overflow,
        talScroll: tal.scrollWidth > tal.clientWidth,
        talImgs: imgs.length, talImgBroken: imgs.filter(im => !im.complete || !im.naturalWidth).length,
        chipMinH: Math.min(...chips.map(c => c.h), ...talChips.map(c => c.getBoundingClientRect().height)),
        labelsFit: [...document.querySelectorAll('.dex-row-label')].every(e => e.scrollWidth <= e.clientWidth + 1),
      };
    });
    ok(layout.inpLeftOk && layout.inpRightOk && layout.inpH >= 36, tag + ' 검색창 폭·높이 (' + Math.round(layout.inpH) + ')');
    ok(layout.rarInside && layout.rowOverflow === 0, tag + ' 희귀도 칩 줄 안에 들어옴');
    ok(layout.talScroll, tag + ' 재능 줄은 가로 스크롤');
    eq([layout.talImgs, layout.talImgBroken], [12, 0], tag + ' 재능 아이콘 12개 로드');
    ok(layout.chipMinH >= 26, tag + ' 칩 최소 높이 ' + layout.chipMinH.toFixed(1));
    ok(layout.labelsFit, tag + ' 줄 라벨 잘림 없음');
    /* 활성 상태에서도 넘침 없고 × 버튼이 검색창 안에 있다 */
    await clickRarity(t, 'secret'); s = await snap(t);
    exp = byRarity(base, 'secret');
    eq(s.ids, exp, tag + ' 희귀도 시크릿');
    ok(exp.includes('mainecoon') && exp.length > 1, tag + ' 시크릿에 보유 맹이 포함');
    await setSearch(t, 'zzz-q'); s = await snap(t);
    const xBox = await p.evaluate(() => {
      const i = document.getElementById('dexSearch').getBoundingClientRect(), x = document.getElementById('dexSearchClear').getBoundingClientRect();
      return { inside: x.left >= i.left && x.right <= i.right + 0.5 && x.top >= i.top - 0.5 && x.bottom <= i.bottom + 0.5, w: x.width, h: x.height };
    });
    ok(xBox.inside && xBox.w >= 28 && xBox.h >= 28, tag + ' × 버튼 자리·크기');
    ok(!s.over, tag + ' 활성 상태 가로 넘침 없음');
    eq([s.ids.length, s.empty], [0, await tr('조건에 맞는 인형이 없어요')], tag + ' 시크릿 + 없는 검색어 → 0종');
    await clickReset(t);

    /* ── 키보드 Esc: 검색 지우기 ── */
    await setSearch(t, 'Ragdoll');
    await p.focus('#dexSearch'); await p.keyboard.press('Escape'); await settle(t);
    s = await snap(t);
    eq([s.inputVal, s.activeHidden, s.ids.length], ['', true, base.length], tag + ' Esc로 검색 지우기');

    eq(t.errors, [], tag + ' 페이지 오류 없음');
    await t.c.close();
    return tag + ' OK (' + base.length + '종)';
  }

  const results = [];
  for (const [w, h, lang] of [[390, 844, 'ko'], [320, 568, 'ko'], [390, 844, 'en'], [320, 568, 'en']]) {
    try { results.push('PASS ' + await run(w, h, lang)); }
    catch (e) { console.log('FAIL', w + '-' + lang, e.message); await b.close(); process.exit(1); }
  }
  console.log(results.join('\n'));
  console.log('dex-search OK (' + n + ' checks)');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
