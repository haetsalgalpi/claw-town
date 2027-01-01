/* ❄️ 1월 출석판 배너 + 기존 배너 6개 정리 + 골동품 가게 칭호 아이콘 교체 검증
   실행: node scripts/test-jan-banner.cjs
   · js/data.js · js/paint-world.js · js/bubbly-bathhouse.js 의 EVENT_BANNERS
   · js/game.js bannerSeasonOpen(기간 게이트) · bannerList 의 first 정렬 · attendance 액션
   · js/i18n-en.js 문구 · index.html 캐시버스터 · assets/ui/banner-jan-attendance*.jpg
   · assets/titles/title_antique_shop_master.png (256×256 RGBA · 모서리 투명) */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

global.window = global;
global.window.addEventListener = () => {};
global.window.removeEventListener = () => {};
global.location = { search: '', href: 'http://localhost/', hostname: 'localhost' };
global.document = { readyState: 'loading', addEventListener() {}, getElementById: () => null,
  querySelector: () => null, querySelectorAll: () => [], dispatchEvent() {} };
['data', 'paint-world', 'bubbly-bathhouse'].forEach(f => require('../js/' + f + '.js'));
const D = global.CLAW_DATA;
const ids = D.EVENT_BANNERS.map(b => b.id);

/* ── 1) 남긴 배너 6개 + 새 1월 출석판 배너 = 7개 ── */
const KEPT = ['bubbly-bathhouse', 'paint-world', 'lost-mitten-desk', 'pearl-palace', 'diner', 'fountain'];
const REMOVED = ['welcome', 'night', 'claw', 'pity', 'dex', 'myroom'];
KEPT.forEach(id => ok(ids.includes(id), '유지 배너 ' + id));
REMOVED.forEach(id => ok(!ids.includes(id), '제거 배너 ' + id + ' 없음'));
ok(ids.length === 7 && ids.includes('jan-attendance'), '배너 7개 (기존 6 + 1월 출석판) — ' + ids.join(','));

/* ── 2) 1월 출석판 배너 정의 ── */
const b = D.EVENT_BANNERS.find(x => x.id === 'jan-attendance');
ok(b && b.first === true, 'first:true (1순위 정렬)');
ok(b.kicker === '1월 새해 이벤트' && b.title === '1월 출석판 오픈!', '제목·킥커');
ok(b.desc === '매일 출석하고 다이아 · 별조각 · 코인 받자', '설명');
ok(b.image === 'assets/ui/banner-jan-attendance.jpg' && b.imageEn === 'assets/ui/banner-jan-attendance-en.jpg', '국문/영문 그림 경로');
ok(b.imageHasText === true, 'imageHasText (그림에 문구가 구워짐)');
ok(b.season && b.season.start === '2027-01-01T00:00:00+09:00' && b.season.end === '2027-02-01T00:00:00+09:00', '운영 기간 2027-01-01 ~ 01-31 KST');
ok(b.action && b.action.attendance === true, 'action.attendance → 출석판 열기');
function jpegSize(buf) {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xFF) { i++; continue; }
    const m = buf[i + 1];
    if (m >= 0xC0 && m <= 0xC3) return [buf.readUInt16BE(i + 5), buf.readUInt16BE(i + 7)];
    if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return [0, 0];
}
['assets/ui/banner-jan-attendance.jpg', 'assets/ui/banner-jan-attendance-en.jpg'].forEach(p => {
  ok(fs.existsSync(path.join(ROOT, p)), p + ' 존재');
  const buf = fs.readFileSync(path.join(ROOT, p));
  ok(buf.slice(0, 2).toString('hex') === 'ffd8', p + ' JPEG');
  const sz = jpegSize(buf);
  ok(sz[1] === 2048 && sz[0] === 683, p + ' 2048×683 (' + sz[1] + '×' + sz[0] + ')');
  ok(buf.length > 50000 && buf.length < 400000, p + ' 크기 ' + buf.length);
});

/* ── 3) bannerSeasonOpen — 기간 전 시장만 · 기간 중 모두 · 끝나면 모두 숨김 ── */
const game = read('js/game.js');
function extractFn(src, name) {
  const i = src.indexOf('function ' + name + '(');
  let s = src.indexOf('{', i), d = 0;
  for (let j = s; j < src.length; j++) {
    if (src[j] === '{') d++;
    else if (src[j] === '}') { d--; if (d === 0) return src.slice(i, j + 1); }
  }
  throw new Error('not found ' + name);
}
/* bannerSeasonOpen 이 부르는 기간 함수도 같은 시계로 함께 실행한다 */
const openSrc = ['seasonStartMs', 'seasonEndMs', 'bannerSeasonOpen'].map(n => extractFn(game, n)).join('\n');
function openAt(iso, mayor) {
  const T = Date.parse(iso), C = class extends Date { static now() { return T; } };
  const f = new Function('isMayorAccount', 'Date', openSrc + '\nreturn bannerSeasonOpen;')(() => mayor, C);
  return f(b);
}
ok(openAt('2026-12-31T23:59:59+09:00', false) === false, '12/31 일반 계정 숨김');
ok(openAt('2026-12-31T23:59:59+09:00', true) === true, '12/31 시장 계정 미리 보기');
ok(openAt('2027-01-01T00:00:00+09:00', false) === true, '1/1 00:00 공개');
ok(openAt('2027-01-31T23:59:59+09:00', false) === true, '1/31까지 노출');
ok(openAt('2027-02-01T00:00:00+09:00', false) === false, '2/1 00:00 숨김');
ok(openAt('2027-02-01T00:00:00+09:00', true) === false, '2/1 시장도 숨김');
ok(/list\.sort\(function\(a, b\)\{ return \(b && b\.first \? 1 : 0\) - \(a && a\.first \? 1 : 0\); \}\)/.test(game), 'bannerList first 정렬');
ok(/function bannerImage\(b\)/.test(game) && /im\.src = bannerImage\(b\)/.test(game), 'bannerImage 언어별 그림 선택');
ok(game.includes("if(a.attendance){") && game.includes("seasonTab.click()"), 'attendance 액션 → 시즌 이벤트 탭');
ok(game.includes("claw:i18n", 0) && /claw:i18n[\s\S]{0,200}renderEventsInto\(car\)/.test(game), 'claw:i18n 배너 다시 그리기');

/* ── 4) EN 번역 · 캐시버스터 ── */
const en = read('js/i18n-en.js');
[['"1월 새해 이벤트": "January New Year Event"', 'EN 킥커'],
 ['"1월 출석판 오픈!": "January Check-in is Open!"', 'EN 제목'],
 ['"매일 출석하고 다이아 · 별조각 · 코인 받자": "Check in every day for Diamonds · Star Pieces · Coins"', 'EN 설명']]
  .forEach(([s, m]) => ok(en.includes(s), m));
const idx = read('index.html');
['js/data.js?v=TailorJan1', 'js/game.js?v=ConfessDex1', 'js/i18n-en.js?v=ConfessDex1', 'js/cloud.js?v=JanBan1', 'js/mailbox.js?v=SubClean1']
  .forEach(s => ok(idx.includes(s), 'index.html ' + s));

/* ── 5) 골동품 가게 칭호 아이콘 교체 ── */
const tp = path.join(ROOT, 'assets/titles/title_antique_shop_master.png');
const tbuf = fs.readFileSync(tp);
ok(tbuf.slice(1, 4).toString() === 'PNG', '칭호 PNG 시그니처');
ok(tbuf.readUInt32BE(16) === 256 && tbuf.readUInt32BE(20) === 256, '칭호 256×256');
ok(tbuf[25] === 6, '칭호 RGBA(6)');
ok(tbuf.length > 20000 && tbuf.length < 400000, '칭호 크기 ' + tbuf.length + 'B');
ok(/TITLE_ICON_VER = 'AntiqueTitle1'/.test(read('js/cloud.js')), 'cloud.js TITLE_ICON_VER 갱신');
ok(/TITLE_ICON_VER = 'AntiqueTitle1'/.test(read('js/mailbox.js')), 'mailbox.js TITLE_ICON_VER 갱신');
ok(game.includes("assets/titles/'+group.icon+'?v=AntiqueTitle1'") && game.includes("assets/titles/'+group.title.icon+'?v=AntiqueTitle1'"), 'game.js 칭호 배지 ?v=AntiqueTitle1');

console.log('jan-banner OK (' + n + ' checks)');
