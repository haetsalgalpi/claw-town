/* =========================================================
   예약어·레어닉 102개 차단 — Node 단위 검증 (feat/title-onboarding-v1)
   실행: node scripts/test-reserved-nicknames.cjs
   ---------------------------------------------------------
   확인 항목
     1) 목록 개수 102 (필수 52 + 레어 50), 대소문자 무시 중복 0
     2) 완전 일치만 차단: 시은·라라·admin·ADMIN·GM 등 차단, 꼴초시은·햇빛·미미·레몬·클로타운 시장 허용
     3) js/cloud.js 의 신규 가입·닉네임 변경 경로에 가드가 있고, 로그인(login)·저장 경로에는 없는지
     4) index.html 이 reserved-nicknames.js 를 cloud.js 보다 먼저 싣는지
     5) 예약어 목록이 확정 문서(102개)와 같은지(가능하면 RESERVED_NICKNAMES_FINAL.md 와 대조)
   ========================================================= */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const R = require(path.join(ROOT, 'js/reserved-nicknames.js'));

/* 1) 개수·중복 */
assert.strictEqual(R.count, 102, '예약어는 102개여야 한다');
assert.strictEqual(R.essential.length, 52, '필수 차단은 52개');
assert.strictEqual(R.rareTwoChar.length, 50, '레어닉 2글자는 50개');
const lower = R.list.map((s) => s.toLowerCase());
assert.strictEqual(new Set(lower).size, 102, '대소문자 무시 중복이 없어야 한다');
for (const n of R.list) assert.ok(typeof n === 'string' && n.length > 0, '빈 항목 금지');

/* 2) 완전 일치(대소문자 무시) 차단 + 기존 유저 허용 */
const blocked = ['시은', '김시은', '시은이', '라라', 'admin', 'ADMIN', 'Admin', ' admin ', 'GM', 'gm',
  '관리자', '클로타운', 'clawtown', '리나', '파코', '에단', '핑크', '첫눈', '노아', '뉴비', '시장', '시장님'];
for (const n of blocked) assert.strictEqual(R.isReserved(n), true, `차단되어야 함: ${n}`);
const allowed = ['꼴초시은', '햇빛', '미미', '레몬', '클로타운 시장', '시은이야', '라라라', 'admin2',
  '나의시은', '행복한날', '곰돌이', '초코우유', '리나팬'];
for (const n of allowed) assert.strictEqual(R.isReserved(n), false, `허용되어야 함: ${n}`);
assert.strictEqual(R.isReserved(''), false);
assert.strictEqual(R.isReserved(null), false);
assert.strictEqual(R.matched('ADMIN'), 'admin');

/* 3) cloud.js 가드 위치 — 가입·닉네임 변경만, 로그인은 그대로 */
const cloud = fs.readFileSync(path.join(ROOT, 'js/cloud.js'), 'utf8');
assert.ok(/function reservedNicknameError\(nick\)/.test(cloud), 'cloud.js 에 예약어 검사 함수가 있어야 한다');
assert.ok(/function signup\(nick, pw, rc, consent\)\{[\s\S]{0,400}?reservedNicknameError\(nick\)/.test(cloud),
  'signup() 이 예약어를 검사해야 한다');
assert.ok(/function changeNickname\(pw, nick\)\{[\s\S]{0,200}?reservedNicknameError\(nick\)/.test(cloud),
  'changeNickname() 이 예약어를 검사해야 한다');
assert.ok(/function login\(nick, pw\)\{[\s\S]{0,500}?rpc\('login_player'/.test(cloud),
  'login() 은 기존 그대로 login_player 를 불러야 한다');
assert.ok(!/function login\([^)]*\)\{[^}]*reservedNicknameError/.test(cloud), 'login() 에 예약어 차단이 들어가면 안 된다');
const signupCalls = cloud.match(/reservedNicknameError\(nick\)/g) || [];
assert.ok(signupCalls.length >= 4, '가입/변경 폼과 함수 양쪽에서 검사해야 한다');
assert.ok(/logout: logout/.test(cloud), 'ClawCloud.logout 이 타이틀 화면용으로 공개되어야 한다');

/* 4) index.html 로드 순서 */
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const iRes = html.indexOf('js/reserved-nicknames.js');
const iCloud = html.indexOf('<script src="js/cloud.js');
const iTo = html.indexOf('js/title-onboarding.js');
assert.ok(iRes > 0 && iCloud > 0 && iTo > 0, '세 스크립트가 index.html 에 있어야 한다');
assert.ok(iRes < iCloud, 'reserved-nicknames.js 는 cloud.js 보다 먼저 실려야 한다');
assert.ok(iCloud < iTo, 'title-onboarding.js 는 cloud.js 뒤에 실린다');
assert.ok(/id="screen-loading"/.test(html) && /id="screen-title"/.test(html), '로딩·타이틀 화면 마크업');
assert.ok(/id="openingOverlay"/.test(html), '임명장 오프닝 마크업');
assert.ok(/id="screen-myroom" class="screen mr-screen"/.test(html), '마이룸은 정적 active 가 아니어야 한다');

/* 5) 확정 문서 대조 (워크스페이스에 문서가 있으면) */
const doc = path.resolve(ROOT, '../claw-town-onboarding/RESERVED_NICKNAMES_FINAL.md');
if (fs.existsSync(doc)) {
  const md = fs.readFileSync(doc, 'utf8');
  const s1 = md.split('## 1.')[1].split('## 2.')[0];
  const s2 = md.split('## 2.')[1].split('## 3.')[0];
  let fromDoc = [];
  for (const line of s1.split('\n')) {
    if (!line.startsWith('- ')) continue;
    /* *(…)* 주석과 (…) 괄호 설명은 빼고 백틱 토큰만 모은다 */
    const clean = line.replace(/\*\(.*?\)\*/g, ' ').replace(/\([^)]*\)/g, ' ');
    fromDoc = fromDoc.concat((clean.match(/`([^`]+)`/g) || []).map((x) => x.slice(1, -1)));
  }
  const md2 = s2.match(/\|\s*\d+\s*\|\s*`([^`]+)`/g) || [];
  fromDoc = fromDoc.concat(md2.map((c) => c.match(/`([^`]+)`/)[1]));
  assert.strictEqual(fromDoc.length, 102, '문서 목록도 102개');
  const a = new Set(fromDoc.map((x) => x.toLowerCase()));
  const b = new Set(lower);
  assert.deepStrictEqual([...a].filter((x) => !b.has(x)), [], '문서에만 있는 항목');
  assert.deepStrictEqual([...b].filter((x) => !a.has(x)), [], '코드에만 있는 항목');
  console.log('문서 대조 OK: RESERVED_NICKNAMES_FINAL.md 102개 == js/reserved-nicknames.js 102개');
} else {
  console.log('참고: RESERVED_NICKNAMES_FINAL.md 가 워크스페이스에 없어 문서 대조는 건너뜀');
}

console.log('OK — 예약어 102개 검증 통과 (중복 0 · 완전 일치 차단 · 꼴초시은 허용 · 기존 5개 닉네임 허용)');
