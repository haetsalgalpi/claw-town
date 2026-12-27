/* 광산 주간 랭킹 화면 검증 — 실행: node scripts/test-weekly-rank.cjs */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8'), eq = assert.deepStrictEqual;
const load = search => { const w = { location: { search } }; new Function('window', 'document', read('js/weekly-rank.js'))(w, { readyState: 'loading', addEventListener() {}, getElementById: () => null }); return w.ClawWeeklyRank; };
const R = load(''), P = load('?rank=1'), H = 3600000;
eq([R.OPEN, R.preview, R.data], [false, false, null], '기본 꺼짐');
eq([P.preview, P.data.top.length, new Date(P.data.week).getUTCDay()], [true, 10, 1], '미리보기는 월요일 시작');
eq(P.data.ends, Date.parse(P.data.week + 'T00:00:00+09:00') + 7 * 24 * H, '끝 = 다음 월요일 0시(한국)');
eq([R.left(49 * H), R.left(24 * H), R.left(24 * H - 1), R.left(H - 1), R.left(-1)], ['2일 남음', '1일 남음', '23시간 남음', '곧 끝나요', '곧 끝나요']);
eq([{ from: 1, to: 1 }, { from: 4, to: 10 }, { from: 11, to: null }].map(R.ranks), ['1위', '4~10위', '참가']);
eq([R.shift('2027-01-04', -7), R.shift('2027-01-04', 6), R.md('2027-01-04')], ['2026-12-28', '2027-01-10', '1.4']);
eq(R.esc('<img src=x onerror="a">&\''), '&#60;img src=x onerror=&#34;a&#34;&#62;&#38;&#39;', '닉네임은 글자로만');
const html = read('index.html');
['id="wrOpen" hidden', 'id="wrDialog"', 'js/weekly-rank.js?v=', 'css/weekly-rank.css?v='].forEach(s => assert.ok(html.includes(s), s));
console.log('weekly rank OK');
