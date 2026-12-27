/* =========================================================
   reserved-nicknames.js — 클로 타운 예약어 · 레어닉 차단 목록 (확정 102개)
   ---------------------------------------------------------
   · 근거 문서: work/claw-town-onboarding/RESERVED_NICKNAMES_FINAL.md (2026-12-26 18:08 KST 확정)
   · 적용 범위: **신규 가입(signup) · 닉네임 변경(change_nickname) 에서
     완전 일치(대소문자 무시) 차단만.** 부분 일치 차단이 아니다.
       예) '시은' 은 막고, 기존·신규 '꼴초시은' 처럼 '시은' 이 들어간 다른 닉네임은 그대로 허용.
   · 기존 유저 20명(햇빛·꼴초시은·미미·레몬·클로타운 시장 등)은 목록에 없고
     로그인·플레이·저장 어디에서도 이 모듈을 호출하지 않는다(영향 0).
   · 클라이언트 검증용이며, 서버 우회 방지를 위한 SQL 초안은
     docs/onboarding/reserved_nicknames_rpc_draft.sql 에 함께 둔다(운영 DB 미적용).
   · 브라우저(window.ClawReservedNicknames) 와 Node(module.exports) 양쪽에서 쓴다.
   ========================================================= */
(function (root) {
  'use strict';

  /* 1. 필수 차단 (본명 · 직접 지정 · 운영 사칭 · 핵심 NPC · 감성/자연) — 52개 */
  var ESSENTIAL = [
    /* 제작자 본명 (3) */
    '시은', '김시은', '시은이',
    /* 시은 님 직접 지정 (6) */
    '쇼콜라', '바닐라', '윤슬', '해환', '동주', '사랑',
    /* 운영·공식 사칭 (24) */
    '관리자', '운영자', '개발자', 'GM', 'admin', 'administrator', 'system', '공식',
    '클로타운', 'clawtown', '햇살갈피', 'haetsalgalpi', '시장', '시장님', '피니', '지피',
    '모모', '어드민', '매니저', '스태프', '공지', 'master', 'official', 'staff',
    /* 핵심 NPC (3) */
    '리나', '파코', '에단',
    /* 감성·자연·세계관 초레어 (16) */
    '행복', '희망', '하늘', '바다', '구름', '별빛', '달빛', '햇살',
    '노을', '새벽', '첫눈', '천사', '요정', '공주', '왕자', '핑크'
  ];

  /* 2. 메이플스토리 뉴네임 옥션 시즌1~5 실제 시세 상위 2글자 레어닉 — 50개 */
  var RARE_TWO_CHAR = [
    '라라', '스타', '하트', '루나', '아이', '사과', '여름', '겨울', '여우', '세계',
    '이별', '여신', '초코', '소리', '나나', '소녀', '우정', '토끼', '가을', '민트',
    '전설', '메리', '치즈', '딸기', '허니', '수지', '마리', '기사', '베리', '백호',
    '다크', '하니', '루비', '루시', '비비', '소년', '로즈', '인형', '야옹', '뮤즈',
    '뉴비', '바비', '해피', '보스', '코코', '자유', '고수', '리즈', '애기', '노아'
  ];

  var RESERVED = ESSENTIAL.concat(RARE_TWO_CHAR);

  /* 대소문자·앞뒤 공백만 정규화한다(한글/영문/숫자 그대로 유지). */
  function normalize(nick) {
    return String(nick == null ? '' : nick).trim().toLowerCase();
  }

  var INDEX = {};
  for (var i = 0; i < RESERVED.length; i++) INDEX[normalize(RESERVED[i])] = RESERVED[i];

  /* 완전 일치(대소문자 무시)만 차단한다. 'ADMIN'·'Admin'·' admin ' 모두 막힌다. */
  function isReserved(nick) {
    var key = normalize(nick);
    if (!key) return false;
    return Object.prototype.hasOwnProperty.call(INDEX, key);
  }

  /* 목록에 걸리면 목록에 적힌 원래 표기를, 아니면 빈 문자열을 돌려준다(디버그·검증용). */
  function matched(nick) {
    var key = normalize(nick);
    return (key && Object.prototype.hasOwnProperty.call(INDEX, key)) ? INDEX[key] : '';
  }

  var api = {
    list: RESERVED.slice(),
    essential: ESSENTIAL.slice(),
    rareTwoChar: RARE_TWO_CHAR.slice(),
    count: RESERVED.length,
    normalize: normalize,
    isReserved: isReserved,
    matched: matched
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ClawReservedNicknames = api;
})(typeof window !== 'undefined' ? window : globalThis);
