/* ❄️ Seasons1 — 계절 배경 8종 + 건물 눈 레이어 9종 + 알록달록 공방 검증 (순수 Node)
   실행: node scripts/test-village-seasons.cjs */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p));
const text = (p) => read(p).toString('utf8');
let n = 0;
function ok(cond, msg) {
  if (!cond) throw new Error('검증 실패: ' + msg);
  n++;
  console.log('  ✓ ' + msg);
}

const Seasons = require(path.join(ROOT, 'js/seasons.js'));

/* 1. 월 → 계절 경계 (시은 님 확정: 겨울 11·12·1·2 / 봄 3·4 / 여름 5·6·7·8 / 가을 9·10) */
const EXPECT = {
  1: 'winter', 2: 'winter', 3: 'spring', 4: 'spring', 5: 'summer', 6: 'summer',
  7: 'summer', 8: 'summer', 9: 'autumn', 10: 'autumn', 11: 'winter', 12: 'winter',
};
for (let m = 1; m <= 12; m++) ok(Seasons.seasonForMonth(m) === EXPECT[m], `월 경계 ${m}월 → ${EXPECT[m]}`);
ok(Seasons.seasonForMonth('12') === 'winter' && Seasons.seasonForMonth(3.0) === 'spring', '문자열/실수 월도 처리');

/* 2. 한국 시간(Asia/Seoul) 기준 월 — UTC 자정 경계 확인 */
ok(Seasons.seoulMonth(new Date('2026-12-31T15:30:00Z')) === 1, 'Seoul 2027-01-01 00:30 → 1월');
ok(Seasons.seoulMonth(new Date('2026-12-31T14:30:00Z')) === 12, 'Seoul 2026-12-31 23:30 → 12월');
ok(Seasons.seoulMonth(new Date('2026-03-31T15:00:00Z')) === 4, 'Seoul 4/1 00:00 → 4월');
ok(Seasons.seoulMonth(new Date('2026-05-31T15:01:00Z')) === 6, 'Seoul 6/1 00:01 → 6월');
ok(Seasons.seasonForMonth(Seasons.seoulMonth(new Date('2026-12-25T11:10:00Z'))) === 'winter', '2026-12-25 20:10 KST → winter');

/* 3. 현재 계절 — 2026-12-25(금) 20:10 KST는 겨울, 안전 훅 동작 */
ok(Seasons.currentSeason(new Date('2026-12-25T11:10:00Z')) === 'winter', 'currentSeason(2026-12-25 KST) = winter');
const prevHook = globalThis.__clawSeason;
globalThis.__clawSeason = 'summer';
ok(Seasons.currentSeason(new Date('2026-12-25T11:10:00Z')) === 'summer', '__clawSeason 훅 허용');
globalThis.__clawSeason = 'mars';
ok(Seasons.currentSeason(new Date('2026-12-25T11:10:00Z')) === 'winter', '잘못된 훅 값은 무시');
globalThis.__clawSeason = prevHook;

/* 4. 눈 레이어 매핑 — 9개 건물(trophy 제외), 낮/밤 공용 파일 */
const SNOW = ['castle', 'home', 'shop', 'garden', 'ethan', 'mine', 'arcade', 'cafe', 'workshop'];
ok(JSON.stringify(Seasons.SNOW_BUILDINGS) === JSON.stringify(SNOW), '눈 레이어 9종 목록 일치');
ok(!Seasons.SNOW_BUILDINGS.includes('trophy'), 'trophy 분수는 눈 레이어 제외');
for (const id of SNOW) {
  for (const mode of ['day', 'night']) {
    const info = Seasons.snowLayerFor(`assets/village/${mode}/${id}.webp`);
    ok(info && info.id === id && info.src === `assets/village/snow/${id}-snow.webp`, `snowLayerFor ${mode}/${id} → snow/${id}-snow.webp`);
  }
}
ok(Seasons.snowLayerFor('assets/village/day/trophy.webp') === null, 'trophy는 snowLayerFor null');
ok(Seasons.snowLayerFor('assets/village/seasons/day-winter.webp') === null, '계절 배경은 snowLayerFor null');
ok(Seasons.snowLayerFor('assets/village/day/castle.webp?v=1') !== null, '쿼리스트링 붙은 경로도 인식');

/* 5. 에셋 실존 + WebP 헤더/용량 */
function webpInfo(p) {
  const b = read(p);
  assert(b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP', p + ' WEBP 헤더');
  return b;
}
for (const s of ['spring', 'summer', 'autumn', 'winter']) {
  for (const mode of ['day', 'night']) {
    const p = `assets/village/seasons/${mode}-${s}.webp`;
    const b = webpInfo(p);
    ok(b.length > 200 * 1024 && b.length < 900 * 1024, `${p} 실존 (${(b.length / 1024).toFixed(0)}KB)`);
  }
}
for (const id of SNOW) {
  const p = `assets/village/snow/${id}-snow.webp`;
  const b = webpInfo(p);
  ok(b.length > 10 * 1024 && b.length < 200 * 1024, `${p} 실존 (${(b.length / 1024).toFixed(0)}KB)`);
}
ok(fs.existsSync(path.join(ROOT, 'assets/village/snow/trophy-snow.webp')) === false, 'trophy 눈 파일은 만들지 않음');
const wd = webpInfo('assets/village/day/workshop.webp'), wn = webpInfo('assets/village/night/workshop.webp');
ok(wd.length !== wn.length && wd.length > 30 * 1024 && wn.length > 30 * 1024, '알록달록 공방 day/night webp 교체됨');
ok(fs.statSync(path.join(ROOT, 'assets/village/day/workshop.webp')).size !== fs.statSync(path.join(ROOT, 'assets/village/night/workshop.webp')).size, '공방 낮/밤 파일 서로 다름');
ok(fs.existsSync(path.join(ROOT, 'assets/village/day/terrain.webp')) && fs.existsSync(path.join(ROOT, 'assets/village/night/terrain.webp')), '기존 terrain.webp 는 폴백으로 보존');

/* 6. index.html 연결 */
const idx = text('index.html');
ok(/<html[^>]*data-season="winter"/.test(idx), 'html 기본 data-season="winter" (12월 즉시 겨울)');
ok(idx.includes('<script src="js/seasons.js?v=Seasons1"></script>'), 'js/seasons.js?v=Seasons1 로드');
ok(idx.includes('css/game-shell.css?v=CastlePuff1'), 'game-shell.css?v=CastlePuff1 캐시버스터');
ok(idx.includes('js/village-effects.js?v=Seasons1'), 'village-effects.js?v=Seasons1 캐시버스터');
ok(idx.indexOf('js/seasons.js?v=Seasons1') < idx.indexOf('js/village-effects.js?v=Seasons1'), 'seasons.js 가 village-effects.js 보다 먼저');
ok(idx.indexOf('js/seasons.js?v=Seasons1') < idx.indexOf('</head>'), 'seasons.js 는 head 안에서 실행');
const dayImgs = (idx.match(/assets\/village\/day\/([a-z]+)\.webp/g) || []).map((s) => s.match(/\/([a-z]+)\.webp$/)[1]);
const nightImgs = (idx.match(/assets\/village\/night\/([a-z]+)\.webp/g) || []).map((s) => s.match(/\/([a-z]+)\.webp$/)[1]);
for (const id of SNOW) {
  ok(dayImgs.includes(id) && nightImgs.includes(id), `index.html 에 ${id} 낮·밤 건물 img 존재`);
}
ok(dayImgs.includes('trophy') && nightImgs.includes('trophy'), 'index.html 에 trophy 건물 img 존재(눈 없음)');
ok(!/snow-layer/.test(idx), 'index.html 에 snow-layer 하드코딩 없음 (JS가 겨울에만 주입)');

/* 7. CSS 계절 배경 8종 + 눈 레이어 규칙 */
const css = text('css/game-shell.css');
for (const s of ['spring', 'summer', 'autumn', 'winter']) {
  for (const mode of ['day', 'night']) {
    const re = new RegExp(`html\\[data-season="${s}"\\] \\.village-${mode} \\{ background-image:url\\(\\.\\./assets/village/${mode}/ground\\.svg\\),url\\(\\.\\./assets/village/seasons/${mode}-${s}\\.webp\\); \\}`);
    ok(re.test(css), `CSS ${s} ${mode} 배경 → seasons/${mode}-${s}.webp`);
  }
}
ok(/\.village-art img\.snow-layer \{ pointer-events:none; \}/.test(css), 'snow-layer pointer-events:none');
ok(/html\[data-theme="dark"\] \.village-night img\.snow-layer \{ filter:brightness\(\.76\) saturate\(\.92\) hue-rotate\(8deg\); \}/.test(css), '밤 눈 레이어 톤 보정 필터 (밤 건물에만)');
ok(/\.village-art > div \{ background-size:100% 100%; \}/.test(css), '배경 100% 100% 로 건물 좌표계(724×2172)에 맞춤');

/* 8. village-effects.js — 계절별 파티클, 겨울 눈송이, 발열 규칙(마을 밖 rAF 없음) */
const fx = text('js/village-effects.js');
ok(!fx.includes('assets/village/day/terrain.webp') && !fx.includes('assets/village/night/terrain.webp'), '바람 샘플러가 기존 terrain.webp 대신 계절 배경 사용');
ok(fx.includes('assets/village/seasons/day-" + windSeason + ".webp') && fx.includes('assets/village/seasons/night-" + windSeason + ".webp'), '바람 샘플러 계절 배경 경로');
ok(fx.includes('windWinter') && /if \(windWinter \|\| !visible \|\| document\.hidden\) return;/.test(fx), '겨울엔 바람·반딧불이 캔버스 정지');
ok(fx.includes('function drawSnow') && fx.includes('seasonNow() === "winter"'), '겨울 눈송이 파티클');
ok(/c\.hidden =\s*seasonNow\(\) !== "winter" && document\.documentElement\.dataset\.theme === "dark";/.test(fx), '눈송이는 겨울 밤에도 표시');
ok(/if \(!motion\.matches\) id = requestAnimationFrame\(tick\);/.test(fx), 'reduced-motion 존중 유지');
ok(fx.includes('IntersectionObserver') && fx.includes('visibilitychange'), '화면 밖/백그라운드에서 rAF 정지 유지');

/* 9. seasons.js — 겨울에만 snow-layer 주입, 중복 방지 */
const src = text('js/seasons.js');
ok(/dataset\.season !== 'winter'\) return 0/.test(src), '겨울이 아니면 snow-layer 미주입');
ok(src.includes("next.classList.contains('snow-layer')"), 'snow-layer 중복 주입 방지');
ok(!/alert\(|prompt\(|console\.log\(/.test(src), '디버그 UI/로그 없음');

console.log(`\n❄️ test-village-seasons: ${n} checks OK`);
