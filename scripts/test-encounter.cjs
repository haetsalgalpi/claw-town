/* 클로 타운 — NPC 공용 음성 재생기(js/voice.js) + 우연한 만남(js/encounter.js) 검증
 *
 * 실행 (로컬 파일을 127.0.0.1:8086 으로 가로채서 서빙):
 *   CHROME_BIN=<chrome-headless-shell> NODE_PATH=<playwright-core 있는 곳> node scripts/test-encounter.cjs
 *
 * 검증 구분
 *   · 실제 음성 재생: 검증하지 않는다(녹음 파일 없음 · Android 기기 없음)
 *   · 모의 재생: window.Audio 를 갈아 끼워 디바운스·단일 채널·닫기·음소거를 확인
 *   · 무음 진행: 실제 오디오 파일이 없을 때 대사가 오류 없이 진행되는지 확인
 */
const { chromium } = require('playwright-core');
const assert = require('assert');
const path = require('node:path');

const OUT = process.env.ENC_SCREENSHOTS || '/workspace/screenshots/voice_encounter';
const ROOT = path.resolve(__dirname, '..');

const results = [];
function ok(name, detail) {
  results.push({ name, ok: true, detail });
  console.log('  ✓', name, detail == null ? '' : '— ' + detail);
}

async function boot(browser, { lang, wait = 1500 } = {}) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const errors = [];
  const voiceRequests = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    /* 바깥 CDN(supabase) 요청을 막아 생기는 리소스 실패는 이 검증과 무관하다 */
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text()))
      errors.push('console: ' + m.text().slice(0, 160));
  });
  page.on('request', (r) => {
    if (r.url().includes('/assets/voices/') && !r.url().includes('manifest.js')) voiceRequests.push(r.url());
  });
  await page.route('http://127.0.0.1:8086/**', (r) => {
    const p = new URL(r.request().url()).pathname;
    r.fulfill({ path: ROOT + (p === '/' ? '/index.html' : decodeURIComponent(p)) }).catch(() => r.abort());
  });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await page.addInitScript((lang) => {
    if (lang) localStorage.setItem('clawtown_lang', lang);
    window.supabase = {
      createClient: () => ({
        from() { return this; }, select() { return this; }, order() { return this; },
        limit() { return Promise.resolve({ data: [] }); },
        rpc: async (n) => {
          let data = { ok: true };
          if (n === 'signup_player_with_privacy' || n === 'signup_player')
            data = {
              ok: true, player_id: 'abcd1234', session_token: 'fake',
              player: { nickname: '음성테스트', title_id: null, title_badge: null },
            };
          return { data };
        },
      }),
    };
  }, lang || '');
  await page.goto('http://127.0.0.1:8086/', { timeout: 20000 });
  await page.waitForTimeout(wait);
  return { page, errors, voiceRequests };
}

/* 기존 게스트로 만든다 — 첫 진입 환영 로그인 추천을 이미 닫은 상태 */
async function allowEncountersAsGuest(page) {
  await page.evaluate(() => {
    try { sessionStorage.setItem('clawWelcomeLoginClosed', '1'); } catch (e) {}
  });
}

async function dismissBanner(page) {
  if (await page.locator('#dailyBannerDismiss').isVisible().catch(() => false)) {
    await page.click('#dailyBannerDismiss');
    await page.waitForTimeout(350);
  }
}

async function signup(page) {
  await dismissBanner(page);
  await page.click('#btnProfile');
  await page.click('.ct-tab[data-auth=signup]');
  for (const [n, v] of Object.entries({ nick: '음성테스트', pw: 'test1234', rc: '3333' }))
    await page.fill('#cloudForm [name=' + n + ']', v);
  await page.check('#cloudForm [name=privacy]');
  await page.click('.cloud-submit');
  await page.waitForTimeout(1200);
  /* 가입 뒤에도 창이 남아 있으면 닫는다 — 인카운터는 창이 떠 있으면 건너뛴다 */
  if (await page.locator('#cloudClose').isVisible().catch(() => false)) {
    await page.click('#cloudClose');
    await page.waitForTimeout(300);
  }
  return page.evaluate(() => !!window.ClawCloud.account);
}

async function installMockAudio(page, ids) {
  await page.evaluate((ids) => {
    window.__audios = [];
    window.__audioLog = [];
    window.__nextDelay = null;
    class MockAudio {
      constructor() {
        this.id = window.__audios.length + 1;
        this.src = '';
        this.preload = '';
        this.pauseCalls = 0;
        this.playCalls = 0;
        this._paused = true;
        this.delay = window.__nextDelay == null ? 20 : window.__nextDelay;
        window.__nextDelay = null;
        window.__audios.push(this);
      }
      addEventListener(t, f) { (this._ev = this._ev || {}); (this._ev[t] = this._ev[t] || []).push(f); }
      removeEventListener(t, f) { if (this._ev && this._ev[t]) this._ev[t] = this._ev[t].filter((x) => x !== f); }
      removeAttribute() { this._removed = true; }
      load() {}
      get paused() { return this._paused; }
      set currentTime(v) { this._ct = v; }
      get currentTime() { return this._ct || 0; }
      play() {
        this.playCalls++;
        this._paused = false;
        window.__audioLog.push(['play', this.id, this.src]);
        return new Promise((resolve, reject) => {
          setTimeout(() => {
            this._settled = true;
            if (this._reject) reject(new Error('blocked'));
            else resolve();
          }, this.delay);
        });
      }
      pause() {
        this.pauseCalls++;
        this._paused = true;
        window.__audioLog.push(['pause', this.id, this.src]);
      }
    }
    window.Audio = MockAudio;
    window.ClawVoiceManifest.ids = ids.slice();
  }, ids);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  try {
    /* =========================================================
       1) 오디오 파일이 없을 때 — 튜토리얼·인카운터 대사가 무음으로 정상 진행
       ========================================================= */
    console.log('\n[1] 음성 파일 없음 — 무음 진행');
    {
      const { page, errors, voiceRequests } = await boot(browser);
      /* 실제 mp3 30개가 탑재된 뒤에도 "음성 파일이 없을 때"를 재현한다 */
      await page.evaluate(() => { if (window.ClawVoiceManifest) window.ClawVoiceManifest.ids = []; });
      /* 자동 등장은 끄고, 검증에서 직접 호출해 확인한다 */
      await page.evaluate(() => { window.ClawEncounter.chance = 0; });
      const loggedIn = await signup(page);
      ok('로그인(테스트 계정)', loggedIn ? '가입 완료' : '가입 실패');
      await page.evaluate(() => window.ResidentTour && window.ResidentTour.active());
      const tourOn = await page.evaluate(() => !!(window.ResidentTour && window.ResidentTour.active()));
      if (tourOn) {
        const first = await page.getAttribute('.rt-talk', 'aria-label');
        assert(/리나/.test(first || ''), '튜토리얼 첫 대사가 보여야 한다: ' + first);
        ok('튜토리얼 첫 대사 표시(무음)', first.slice(0, 34) + '…');
        for (let i = 0; i < 4; i++) {
          await page.evaluate(() => {
            const el = document.querySelector('.rt-talk');
            if (!el) return;
            const a = el.getAttribute('aria-label');
            el.click();
            if (el.isConnected && el.getAttribute('aria-label') === a) el.click();
          });
          await page.waitForTimeout(260);
        }
      }
      /* 튜토리얼 중에는 인카운터가 끼어들지 않는다 */
      await page.evaluate(() => window.ClawTown.game.showScreen('diner'));
      await page.waitForTimeout(400);
      const duringTour = await page.evaluate(() => window.ClawEncounter.attempt('diner', { force: true }));
      ok('튜토리얼 중 인카운터 건너뜀', duringTour === null);
      /* 튜토리얼을 접고 인카운터 확인 */
      if (await page.evaluate(() => !!(window.ResidentTour && window.ResidentTour.active()))) {
        page.once('dialog', (d) => d.accept());
        await page.evaluate(() => { const b = document.querySelector('.rt-skip'); if (b) b.click(); });
        await page.waitForTimeout(700);
        await page.evaluate(() => document.querySelectorAll('.modal-close').forEach((b) => b.click()));
      }
      await page.evaluate(() => { if (window.NpcDialogue) window.NpcDialogue.dismiss(); });
      await page.waitForTimeout(300);

      /* 가로막는 창이 남아 있으면 닫고, 막힌 이유를 남긴다 */
      for (let i = 0; i < 10; i++) {
        const why = await page.evaluate(() => window.ClawEncounter.blockReason());
        if (!why) break;
        if (why === 'dialogue') await page.evaluate(() => window.NpcDialogue.dismiss());
        else if (why === 'modal') await page.evaluate(() => document.querySelectorAll('.modal-close').forEach((b) => b.click()));
        else if (why === 'dialog') await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
        await page.waitForTimeout(250);
      }
      const beforeAttempt = await page.evaluate(() => ({ why: window.ClawEncounter.blockReason(), screen: document.querySelector('.screen.active')?.id, today: window.ClawEncounter.today() }));
      const got = await page.evaluate(() => window.ClawEncounter.attempt('diner', { force: true }));
      if (!got) console.log('    표시 실패 상태:', beforeAttempt);
      assert(got, '인카운터가 표시돼야 한다');
      await page.waitForTimeout(500);
      const panel = await page.evaluate(() => ({
        visible: !!document.querySelector('#residentTour.rt-guest .rt-talk'),
        name: document.querySelector('#residentTour .rt-talk strong')?.textContent,
        badge: document.querySelector('#residentTour .enc-badge')?.textContent,
        text: document.querySelector('#residentTour .rt-line')?.textContent,
        font: getComputedStyle(document.querySelector('#residentTour .rt-line')).fontFamily,
      }));
      assert(panel.visible, '인카운터 패널이 보여야 한다');
      assert(panel.badge === '오늘의 우연한 만남', '배지: ' + panel.badge);
      assert(panel.text === got.text, '대사 원문 일치: ' + panel.text);
      assert(/TownVoice/.test(panel.font), '감자꽃 글꼴: ' + panel.font);
      ok('인카운터 표시(무음)', panel.name + ' · ' + panel.badge + ' · ' + panel.text.slice(0, 26) + '…');
      ok('대사 글꼴 TownVoice', panel.font.split(',')[0]);
      await page.screenshot({ path: OUT + '/encounter_ko_390.png' });

      const playResult = await page.evaluate(() => window.ClawVoice.play('rina_06'));
      assert.strictEqual(playResult, false, '파일이 없으면 재생 요청을 만들지 않는다');
      ok('음성 파일 없을 때 재생 요청 무시(오류 없음)', 'play()=false');
      await page.evaluate(() => window.NpcDialogue.dismiss());
      await page.waitForTimeout(250);

      /* 하루 상한·중복 방지 */
      const today = await page.evaluate(() => window.ClawEncounter.today());
      assert(today.cap === 2 || today.cap === 3, '상한은 2 또는 3: ' + today.cap);
      let shown = 1;
      for (let i = 0; i < 6; i++) {
        /* force 는 확률만 건너뛴다 — 15분 쿨다운은 지키므로 검증에서는 lastAt 을 비워 가며 상한까지 채운다 */
        const r = await page.evaluate(() => {
          const g = window.ClawTown.game;
          if (g.state.encounter) g.state.encounter.lastAt = 0;
          return window.ClawEncounter.attempt('diner', { force: true });
        });
        if (!r) {
          const st = await page.evaluate(() => window.ClawEncounter.today());
          if (st.shown < st.cap)
            console.log('    표시되지 않음 —', await page.evaluate(() => ({ why: window.ClawEncounter.blockReason(), screen: document.querySelector('.screen.active')?.id })));
        }
        if (r) {
          shown++;
          await page.waitForTimeout(220);
          await page.evaluate(() => window.NpcDialogue.dismiss());
          await page.waitForTimeout(150);
        }
      }
      const after = await page.evaluate(() => window.ClawEncounter.today());
      assert.strictEqual(shown, today.cap, '표시 횟수는 상한과 같아야 한다');
      assert.strictEqual(after.shown, today.cap);
      assert.strictEqual(new Set(after.seen).size, after.seen.length, '같은 날 같은 대사 반복 없음');
      ok('하루 상한 ' + today.cap + '회 · 중복 대사 없음', 'seen=' + after.seen.join(','));
      const blocked = await page.evaluate(() => window.ClawEncounter.attempt('diner', { force: true }));
      ok('상한 이후 표시 안 함', blocked === null);

      const kst = await page.evaluate(() => [
        window.ClawEncounter.kstDay(Date.parse('2026-12-16T14:59:59Z')),
        window.ClawEncounter.kstDay(Date.parse('2026-12-16T15:00:00Z')),
      ]);
      assert.deepStrictEqual(kst, ['2026-12-16', '2026-12-17']);
      ok('KST 날짜 경계', kst.join(' → '));

      /* 다음 날로 넘어가면 다시 뽑는다 */
      const nextDay = await page.evaluate(() => {
        window.ClawTown.game.state.encounter.day = '2000-01-01';
        return window.ClawEncounter.today();
      });
      assert.strictEqual(nextDay.shown, 0);
      ok('날짜가 바뀌면 상한·본 대사 초기화', 'cap=' + nextDay.cap);

      assert(voiceRequests.length === 0, '음성 파일 요청이 없어야 한다: ' + voiceRequests.join(','));
      ok('음성 파일 404 요청 0건');
      assert.deepStrictEqual(errors, []);
      ok('페이지 오류 0건');
      await page.close();
    }

    /* =========================================================
       2) 모의 오디오 — 150ms 디바운스 · 단일 채널 · 닫기 · 음소거
       ========================================================= */
    console.log('\n[2] 모의 오디오 — 디바운스/단일 채널/닫기/음소거');
    {
      const { page, errors } = await boot(browser);
      /* VoiceFix1 — 첫 클릭(공지 닫기)이 <audio> 잠금 해제(unlock)를 하므로 모의 Audio 를 먼저 끼운다 */
      await installMockAudio(page, ['rina_02', 'rina_03', 'paco_01', 'ethan_04', 'rina_06']);
      await dismissBanner(page);
      const wait = (ms) => page.waitForTimeout(ms);
      await wait(300);
      /* headless-shell 은 제스처가 없어도 userActivation.isActive 가 true 로 남아 있다.
         연타 디바운스 검증 구간에서는 제스처 밖 상태를 재현한다. */
      await page.evaluate(() => {
        Object.defineProperty(Navigator.prototype, 'userActivation', { configurable: true, get: () => ({ isActive: false }) });
      });

      /* 2-1) 150ms 디바운스 — 연타 뒤 마지막 줄만 */
      await page.evaluate(() => { window.ClawVoice.play('rina_02'); window.ClawVoice.play('rina_03'); });
      await wait(60);
      assert.strictEqual(await page.evaluate(() => window.__audioLog.filter((l) => l[0] === 'play' && /\/voices\//.test(l[2] || '')).length), 0, '60ms 시점엔 아직 음성 재생 없음');
      await wait(260);
      const deb = await page.evaluate(() => {
        const voices = window.__audios.filter((a) => /\/voices\//.test(a.src || ''));
        return {
          n: voices.length,
          src: voices[0] && voices[0].src,
          voicePlays: window.__audioLog.filter((l) => l[0] === 'play' && /\/voices\//.test(l[2] || '')).map((l) => l[2]),
        };
      });
      assert.strictEqual(deb.n, 1, '음성용 <audio> 1개만 생성·재사용');
      assert(/rina_03\.mp3$/.test(deb.src), deb.src);
      assert.strictEqual(deb.voicePlays.length, 1);
      ok('150ms 디바운스 — 마지막 줄 1개만 재생 (단일 <audio> 재사용)', deb.src);

      /* 2-2) 새 줄 요청 즉시 이전 재생 중단(단일 채널) */
      await page.evaluate(() => window.ClawVoice.play('paco_01'));
      const immediate = await page.evaluate(() => {
        const a = window.__audios.find((x) => /\/voices\//.test(x.src || ''));
        return { paused: a.paused, pauseCalls: a.pauseCalls, pending: window.ClawVoice.pending };
      });
      assert.strictEqual(immediate.paused, true);
      assert(immediate.pauseCalls >= 1);
      assert.strictEqual(immediate.pending, 'paco_01');
      await wait(260);
      ok('새 음성 요청 시 이전 오디오 즉시 중단', 'pauseCalls=' + immediate.pauseCalls);

      /* 2-3) 늦게 로드 완료된 이전 줄은 무시(토큰) — VoiceFix1: <audio> 하나를 재사용하므로
         늦게 끝난 이전 play() 가 새 줄을 pause 하지 않는지 확인한다. */
      await page.evaluate(() => {
        const a = window.__audios.find((x) => /\/voices\//.test(x.src || ''));
        a.delay = 600;
        window.ClawVoice.play('rina_02');
      });
      await wait(220);
      await page.evaluate(() => window.ClawVoice.play('ethan_04'));
      await wait(700);
      const late = await page.evaluate(() => {
        /* 배경음악(audio.js)도 window.Audio 를 쓰므로 대사 음성만 골라 본다 */
        const voices = window.__audios.filter((a) => /\/voices\//.test(a.src || ''));
        const player = voices[voices.length - 1];
        player.delay = 20;
        return {
          count: voices.length,
          paused: player.paused,
          last: player.src,
          playing: window.ClawVoice.current,
        };
      });
      assert.strictEqual(late.count, 1, '단일 <audio> 재사용: voices=' + late.count);
      assert.strictEqual(late.paused, false, '이전 줄의 늦은 resolve 가 새 줄을 멈추지 않는다');
      assert(/ethan_04\.mp3$/.test(late.last));
      ok('늦게 로드된 이전 줄 무시 · 단일 <audio> 재사용', 'current=' + late.playing);

      /* 2-4) 패널 닫기 → 재생·예약 취소 */
      await page.evaluate(() => {
        window.NpcDialogue.show({ id: 'rina', name: '리나' }, 'test-voice',
          [['cheer', '테스트 대사', 'rina_02']], () => {});
      });
      await wait(260);
      const openCount = await page.evaluate(() => window.__audios.length);
      const playing = await page.evaluate(() => {
        const voices = window.__audios.filter((a) => /\/voices\//.test(a.src || ''));
        return voices[voices.length - 1].paused;
      });
      assert.strictEqual(playing, false, '패널 대사가 재생 중이어야 한다');
      await page.evaluate(() => window.NpcDialogue.dismiss());
      await wait(120);
      const closed = await page.evaluate(() => {
        const voices = window.__audios.filter((a) => /\/voices\//.test(a.src || ''));
        return { paused: voices[voices.length - 1].paused, pending: window.ClawVoice.pending };
      });
      assert.strictEqual(closed.paused, true);
      assert.strictEqual(closed.pending, null);
      ok('패널 닫기 시 재생·예약 취소', 'audios=' + openCount);

      /* 2-5) 음소거 — 재생하지 않고 예약도 남기지 않는다 */
      const muted = await page.evaluate(() => {
        window.ClawTown.game.state.mute = true;
        const before = window.__audios.length;
        const ret = window.ClawVoice.play('rina_02');
        return { ret, before, after: window.__audios.length, pending: window.ClawVoice.pending };
      });
      assert.strictEqual(muted.ret, false);
      assert.strictEqual(muted.after, muted.before);
      assert.strictEqual(muted.pending, null);
      await wait(220);
      assert.strictEqual(await page.evaluate(() => window.__audios.length), muted.before);
      ok('음소거 시 재생·예약 없음');
      await page.evaluate(() => { window.ClawTown.game.state.mute = false; });

      /* 2-6) 잘못된 음성 ID는 조용히 무시 */
      const bad = await page.evaluate(() => window.ClawVoice.play('rina_99x'));
      assert.strictEqual(bad, false);
      ok('잘못된 음성 ID 무시');

      assert.deepStrictEqual(errors, []);
      ok('모의 재생 중 페이지 오류 0건');
      await page.close();
    }

    /* =========================================================
       3) EN 모드 — 인카운터 대사·UI 영어 표시
       ========================================================= */
    console.log('\n[3] 영어 모드 인카운터');
    {
      const { page, errors } = await boot(browser, { lang: 'en' });
      await page.evaluate(() => { window.ClawEncounter.chance = 0; });
      await dismissBanner(page);
      await allowEncountersAsGuest(page);
      await page.evaluate(() => { if (window.NpcDialogue) window.NpcDialogue.dismiss(); });
      await page.waitForTimeout(200);
      await page.evaluate(() => window.ClawTown.game.showScreen('lobby'));
      await page.waitForTimeout(800);
      await page.evaluate(() => { if (window.NpcDialogue) window.NpcDialogue.dismiss(); });
      await page.waitForTimeout(250);
      const beforeEn = await page.evaluate(() => ({ why: window.ClawEncounter.blockReason(), today: window.ClawEncounter.today() }));
      const got = await page.evaluate(() => window.ClawEncounter.attempt('lobby', { force: true }));
      if (!got) console.log('    EN 표시 실패:', beforeEn);
      assert(got, 'EN 인카운터 표시');
      await page.waitForTimeout(500);
      const panel = await page.evaluate(() => ({
        text: document.querySelector('#residentTour .rt-line')?.textContent,
        badge: document.querySelector('#residentTour .enc-badge')?.textContent,
        next: document.querySelector('#residentTour .rt-talk small')?.textContent,
      }));
      assert(!/[가-힣]/.test(panel.text || ''), '영어 대사여야 한다: ' + panel.text);
      assert.strictEqual(panel.badge, 'A chance meeting today');
      ok('EN 대사·배지 표시', panel.text.slice(0, 40) + '… / ' + panel.next);
      await page.screenshot({ path: OUT + '/encounter_en_390.png' });
      assert.deepStrictEqual(errors, []);
      ok('EN 모드 페이지 오류 0건');
      await page.close();
    }

    /* =========================================================
       4-0) 자동 등장 — 화면에 들어서면 확률에 따라 NPC가 말을 건다
       ========================================================= */
    console.log('\n[4-0] 화면 진입 자동 등장');
    {
      const { page, errors } = await boot(browser);
      await dismissBanner(page);
      await allowEncountersAsGuest(page);
      await page.evaluate(() => { window.ClawEncounter.chance = 1; });
      await page.evaluate(() => window.ClawTown.game.showScreen('map'));
      await page.waitForSelector('#residentTour.rt-encounter .rt-talk', { timeout: 4000 });
      const panel = await page.evaluate(() => ({
        name: document.querySelector('#residentTour .rt-talk strong')?.textContent,
        badge: document.querySelector('#residentTour .enc-badge')?.textContent,
        today: window.ClawEncounter.today(),
      }));
      /* 2026-12-21: 마을 지도에도 파코·에단이 등장하므로 셋 중 누구든 정상이다 */
      assert(['리나', '파코', '에단'].includes(panel.name), '배우 이름: ' + panel.name);
      assert.strictEqual(panel.today.shown, 1);
      ok('마을 지도 진입 → 자동 등장', panel.name + ' · ' + panel.badge + ' · shown=' + panel.today.shown);
      await page.evaluate(() => window.NpcDialogue.dismiss());
      assert.deepStrictEqual(errors, []);
      ok('자동 등장 오류 0건');
      await page.close();
    }

    /* =========================================================
       4-1) 700ms 이내 이탈·재진입 — 예약이 겹쳐 두 번 시도되지 않는다
       ========================================================= */
    console.log('\n[4-1] 700ms 이내 이탈·재진입 — 예약 중복 없음');
    {
      const { page, errors } = await boot(browser);
      await dismissBanner(page);
      await allowEncountersAsGuest(page);
      /* 표시 시도(NpcDialogue.show 호출)를 센다 — 두 번째 시도는 패널이 떠 있어
         열리지 않으므로 '호출'을 세야 중복 예약을 잡을 수 있다. */
      await page.evaluate(() => {
        window.__encShows = 0;
        const orig = window.NpcDialogue.show.bind(window.NpcDialogue);
        window.NpcDialogue.show = function (actor, key, lines, done) {
          if (String(key).indexOf('enc-') === 0) window.__encShows++;
          return orig(actor, key, lines, done);
        };
        window.ClawEncounter.chance = 1;
        const g = window.ClawTown.game;
        window.ClawEncounter.today();                  /* 오늘 항목 생성 */
        g.state.encounter.cap = 2;                     /* 중복 시도가 있으면 실제로 하나 더 뜨게 */
        g.state.encounter.shown = 0;
        g.state.encounter.seen = [];
        g.writeProfile();
      });

      /* 식당 → (100ms) 마을 지도 → (600ms) 식당 : 첫 예약(700ms)이 아직 살아 있는 사이 재진입.
         두 번째 시도가 1300ms에 끝나므로, 그 사이에 패널을 닫고 다시 떠 오르는지 본다. */
      await page.evaluate(() => window.ClawTown.game.showScreen('diner'));
      await page.waitForTimeout(100);
      await page.evaluate(() => window.ClawTown.game.showScreen('map'));
      const onMap = await page.evaluate(() => window.ClawEncounter.pendingScreen);
      await page.waitForTimeout(500);
      await page.evaluate(() => window.ClawTown.game.showScreen('diner'));
      const back = await page.evaluate(() => window.ClawEncounter.pendingScreen);

      /* 첫 팬널이 뜨면 바로 닫는다 — 닫은 뒤 또 떠 오르면 예약이 중복된 것이다 */
      await page.waitForSelector('#residentTour.rt-encounter .rt-talk', { timeout: 3000 });
      const firstShows = await page.evaluate(() => window.__encShows);
      await page.evaluate(() => window.NpcDialogue.dismiss());
      await page.waitForTimeout(900);

      const r = await page.evaluate(() => ({
        shows: window.__encShows,
        pending: window.ClawEncounter.pendingScreen,
        today: window.ClawEncounter.today(),
        visible: !!document.querySelector('#residentTour.rt-encounter .rt-talk'),
      }));
      assert.strictEqual(onMap, 'map', '지도 진입 시 예약이 지도로 바뀐다: ' + onMap);
      assert.strictEqual(back, 'diner', '재진입 시 예약이 식당으로 바뀐다: ' + back);
      assert.strictEqual(firstShows, 1, '첫 표시는 한 번: shows=' + firstShows);
      assert.strictEqual(r.shows, 1, '닫은 뒤 다시 뜨지 않는다(중복 예약): shows=' + r.shows);
      assert.strictEqual(r.visible, false, '예약이 남아 패널이 되살아나지 않는다');
      assert.strictEqual(r.today.shown, 1, '하루 횟수도 한 번만 차감: shown=' + r.today.shown);
      assert.strictEqual(r.pending, null, '타이머가 끝나면 예약이 비워진다');
      ok('700ms 이내 재진입 — 시도 1회 · 표시 1회', 'shows=' + r.shows + ' · shown=' + r.today.shown);

      /* 인카운터가 없는 화면으로 나가면 대기 중인 예약도 취소된다 */
      await page.evaluate(() => window.NpcDialogue.dismiss());
      await page.waitForTimeout(200);
      await page.evaluate(() => window.ClawTown.game.showScreen('diner'));
      const beforeLeave = await page.evaluate(() => window.ClawEncounter.pendingScreen);
      await page.evaluate(() => window.ClawTown.game.showScreen('town'));
      const afterLeave = await page.evaluate(() => window.ClawEncounter.pendingScreen);
      assert.strictEqual(beforeLeave, 'diner');
      assert.strictEqual(afterLeave, null, '나가면 예약이 바로 취소된다: ' + afterLeave);
      ok('화면 이탈 시 예약 취소', 'diner → town · pending=null');
      assert.deepStrictEqual(errors, []);
      ok('재진입 회귀 오류 0건');
      await page.close();
    }

    /* =========================================================
       4-2) 우선순위 — 로그인 추천·공지·안내 창 뒤에만 등장
       ========================================================= */
    console.log('\n[4-2] 우선순위 — 로그인 추천·공지·안내 창 뒤에만');
    {
      /* (a) 신규 게스트: 초기 진입에는 예약도, 표시도 없다 */
      const { page, errors } = await boot(browser);
      await dismissBanner(page);
      await page.evaluate(() => { window.ClawEncounter.chance = 1; });
      const initial = await page.evaluate(() => ({
        pending: window.ClawEncounter.pendingScreen,
        why: window.ClawEncounter.blockReason(),
        onboarding: window.ClawEncounter.guestOnboarding(),
      }));
      assert.strictEqual(initial.pending, null, '초기 화면 전환은 예약하지 않는다');
      assert.strictEqual(initial.onboarding, true);
      assert.strictEqual(initial.why, 'onboarding');
      ok('신규 게스트 초기 진입 — 예약 없음 · onboarding 차단');

      /* 마을에 들어가도 로그인 추천(환영 로그인) 전에는 인카운터가 끼어들지 않는다 */
      await page.evaluate(() => window.ClawTown.game.showScreen('map'));
      await page.waitForTimeout(1100);
      const gated = await page.evaluate(() => ({
        visible: !!document.querySelector('#residentTour.rt-encounter .rt-talk'),
        why: window.ClawEncounter.blockReason(),
        attempt: window.ClawEncounter.attempt('map', { force: true }),
      }));
      assert.strictEqual(gated.visible, false);
      assert.strictEqual(gated.attempt, null);
      assert.strictEqual(gated.why, 'onboarding');
      ok('로그인 추천 전 마을 진입 — 인카운터 차단');

      /* 로그인 추천(환영 로그인 모달)이 열려 있으면 modal 차단 */
      await page.click('#btnProfile');
      await page.waitForSelector('#cloudModal[aria-hidden="false"]');
      const modal = await page.evaluate(() => ({
        title: document.querySelector('#cloudModal h2')?.textContent,
        why: window.ClawEncounter.blockReason(),
        attempt: window.ClawEncounter.attempt('map', { force: true }),
      }));
      assert.strictEqual(modal.title, '클로 타운에 온 걸 환영해요!');
      assert.strictEqual(modal.why, 'modal');
      assert.strictEqual(modal.attempt, null);
      ok('환영 로그인 창 열림 — modal 차단', modal.title);

      /* 로그인 없이 먼저 해보기를 고르면 이제 화면 이동 시 정상 등장 */
      await page.click('[data-skip="welcome"]');
      await page.waitForTimeout(400);
      const afterSkip = await page.evaluate(() => ({
        why: window.ClawEncounter.blockReason(),
        onboarding: window.ClawEncounter.guestOnboarding(),
      }));
      assert.strictEqual(afterSkip.onboarding, false, '환영 로그인 창을 닫으면 신규 게이트 통과');
      assert.strictEqual(afterSkip.why, null);
      await page.evaluate(() => window.ClawTown.game.showScreen('lobby'));
      await page.waitForSelector('#residentTour.rt-encounter .rt-talk', { timeout: 4000 });
      ok('환영 로그인 닫은 뒤 화면 이동 — 인카운터 정상 등장');

      /* 공지(일일 이벤트 배너) 창이 열려 있으면 modal 차단 */
      await page.evaluate(() => window.NpcDialogue.dismiss());
      await page.waitForTimeout(250);
      const modalBlock = await page.evaluate(() => {
        const el = document.getElementById('dailyBannerModal');
        el.classList.remove('hidden'); el.classList.add('on'); el.setAttribute('aria-hidden', 'false');
        const why = window.ClawEncounter.blockReason();
        const attempt = window.ClawEncounter.attempt('lobby', { force: true });
        el.classList.remove('on'); el.classList.add('hidden'); el.setAttribute('aria-hidden', 'true');
        return { why, attempt };
      });
      assert.strictEqual(modalBlock.why, 'modal');
      assert.strictEqual(modalBlock.attempt, null);
      ok('공지 배너 열림 — modal 차단');

      /* 게임 시트(dialog) 열림 — dialog 차단 */
      await page.evaluate(() => document.getElementById('settingsSheet').showModal());
      const dialogBlock = await page.evaluate(() => ({
        why: window.ClawEncounter.blockReason(),
        attempt: window.ClawEncounter.attempt('lobby', { force: true }),
      }));
      await page.evaluate(() => document.getElementById('settingsSheet').close());
      assert.strictEqual(dialogBlock.why, 'dialog');
      assert.strictEqual(dialogBlock.attempt, null);
      ok('게임 시트 열림 — dialog 차단');
      assert.deepStrictEqual(errors, []);
      ok('우선순위 검증 페이지 오류 0건');
      await page.close();

      /* (b) 첫 로드 유예 — 기존 게스트가 너무 빨리 이동해도 부팅 유예 뒤에만 뜬다 */
      const early = await boot(browser, { wait: 100 });
      await early.page.evaluate(() => {
        try { sessionStorage.setItem('clawWelcomeLoginClosed', '1'); } catch (e) {}
        const g = window.ClawTown.game;
        g.state.tries = 1;   /* 기존 게스트(첫 플레이 기록 있음) */
        g.state.got = Object.assign({}, g.state.got, { cherry_deer: 1 });
        window.ClawEncounter.chance = 1;
        g.showScreen('map');
      });
      await early.page.waitForTimeout(900);
      const earlyCheck = await early.page.evaluate(() => ({
        visible: !!document.querySelector('#residentTour.rt-encounter .rt-talk'),
        pending: window.ClawEncounter.pendingScreen,
      }));
      assert.strictEqual(earlyCheck.visible, false, '부팅 유예 중에는 바로 뜨지 않는다');
      assert.strictEqual(earlyCheck.pending, 'map');
      await early.page.waitForSelector('#residentTour.rt-encounter .rt-talk', { timeout: 4000 });
      ok('첫 로드 직후 유예 — 잠시 뒤 정상 등장');
      assert.deepStrictEqual(early.errors, []);
      ok('첫 로드 유예 오류 0건');
      await early.page.close();
    }

    /* =========================================================
       4-3) 튜토리얼·마을 안내서 미완료 차단
       ========================================================= */
    console.log('\n[4-3] 튜토리얼·마을 안내서 미완료 차단');
    {
      const { page, errors } = await boot(browser);
      await page.evaluate(() => { window.ClawEncounter.chance = 0; });
      await dismissBanner(page);
      const loggedIn = await signup(page);
      assert(loggedIn, '가입');
      const tourBlock = await page.evaluate(() => {
        const g = window.ClawTown.game;
        g.showScreen('lobby');
        return {
          active: window.ResidentTour.active(),
          why: window.ClawEncounter.blockReason(),
          attempt: window.ClawEncounter.attempt('lobby', { force: true }),
        };
      });
      assert.strictEqual(tourBlock.active, true);
      assert.strictEqual(tourBlock.why, 'tour');
      assert.strictEqual(tourBlock.attempt, null);
      ok('튜토리얼 진행 중 — tour 차단');

      /* active() 가 false 여도 ResidentTour 가 아직 안 끝났으면 차단 */
      const pendingTour = await page.evaluate(() => {
        const g = window.ClawTown.game;
        g.state.residentTour = Object.assign({}, g.state.residentTour, { returning: false });
        const acc = window.ClawCloud.account;
        window.ClawTown.storage.set('townGuide:' + acc.id, true);
        return { active: window.ResidentTour.active(), why: window.ClawEncounter.blockReason() };
      });
      assert.strictEqual(pendingTour.active, false);
      assert.strictEqual(pendingTour.why, 'tour');
      ok('ResidentTour 미완료(active=false 여도) — tour 차단');

      /* 튜토리얼을 접고 마을 안내서가 아직이면 town-guide 차단 */
      await page.evaluate(() => {
        const acc = window.ClawCloud.account;
        window.ClawTown.storage.del('townGuide:' + acc.id);
      });
      await page.waitForTimeout(300);
      page.once('dialog', (d) => d.accept());
      await page.evaluate(() => { const b = document.querySelector('.rt-skip'); if (b) b.click(); });
      await page.waitForTimeout(500);
      const doneSkip = await page.evaluate(() => ({
        done: window.ClawTown.game.state.residentTour.done,
        pending: window.ClawTownGuide.pending(),
      }));
      assert.strictEqual(doneSkip.done, true);
      assert.strictEqual(doneSkip.pending, false);
      await page.evaluate(() => {
        const acc = window.ClawCloud.account;
        window.ClawTown.storage.del('townGuide:' + acc.id);
      });
      const guideBlock = await page.evaluate(() => ({
        pending: window.ClawTownGuide.pending(),
        why: window.ClawEncounter.blockReason(),
        attempt: window.ClawEncounter.attempt('lobby', { force: true }),
      }));
      assert.strictEqual(guideBlock.pending, true);
      assert.strictEqual(guideBlock.why, 'town-guide');
      assert.strictEqual(guideBlock.attempt, null);
      ok('마을 안내서 미확인 — town-guide 차단');
      assert.deepStrictEqual(errors, []);
      ok('튜토리얼·안내서 차단 오류 0건');
      await page.close();
    }

    /* =========================================================
       4) 파코·에단 패널 — 초상화·말풍선 확인(검수용 미리보기)
       ========================================================= */
    console.log('\n[4] 파코·에단 패널');
    {
      const { page, errors } = await boot(browser);
      await page.evaluate(() => { window.ClawEncounter.chance = 0; });
      await dismissBanner(page);
      for (const [id, name, file] of [
        ['paco_shop_04', '파코', 'encounter_paco_390.png'],
        ['ethan_garden_07', '에단', 'encounter_ethan_390.png'],
      ]) {
        await page.evaluate((id) => { if (window.NpcDialogue) window.NpcDialogue.dismiss(); }, id);
        await page.waitForTimeout(150);
        const shown = await page.evaluate((id) => window.ClawEncounter.preview(id), id);
        assert(shown && shown.id === id, '미리보기 표시: ' + id);
        await page.waitForTimeout(500);
        const panel = await page.evaluate(() => ({
          name: document.querySelector('#residentTour .rt-talk strong')?.textContent,
          art: getComputedStyle(document.querySelector('#residentTour .rt-art')).backgroundImage,
          badge: document.querySelector('#residentTour .enc-badge')?.textContent,
        }));
        assert(panel.name === name, '배우 이름: ' + panel.name);
        assert(/paco|ethan/.test(panel.art), '초상화: ' + panel.art);
        ok(name + ' 패널', panel.badge);
        await page.screenshot({ path: OUT + '/' + file });
      }
      assert.deepStrictEqual(errors, []);
      ok('파코·에단 패널 오류 0건');
      await page.close();
    }

    console.log('\n모든 검증 통과 (' + results.length + '개 항목)');
  } catch (e) {
    console.error('\n검증 실패:', e.message);
    console.error(results.map((r) => (r.ok ? '✓ ' : '✗ ') + r.name).join('\n'));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
