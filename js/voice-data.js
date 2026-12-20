/* =========================================================
   js/voice-data.js — 장면 대사 ↔ 음성 ID 연결표
   ---------------------------------------------------------
   · key: NPC 대사 큐 id  = actor.id + '.' + step(key) + '.' + index
   · value: 음성 ID (rina_01~10 / paco_01~10 / ethan_01~10, 추가 효과음은 rina_sfx_* 등)
   · 여기에 있는 줄과, 줄 배열의 세 번째 값으로 음성 ID를 적은 줄이 더빙으로 재생된다.
   · 대사 원문이 녹음 대본과 자연스럽게 어울리면 연결한다. 문장이 여러 줄로
     나뉘어 있던 대본은 한 줄로 합쳐 대사와 더빙이 함께 흐르게 했다
     (2026-12-20 — 나머지 13개 연결, paco_10 은 광산 첫 입장 안내 첫 줄).
   ========================================================= */
window.ClawVoiceCues = {
  /* 리나의 마을 안내(js/resident-tour.js) — 장면 배열 번호(1부터) 그대로 */
  'rina.arrival.1': 'rina_01',    /* 마을에 처음 온 이웃에게 (두 줄을 한 줄로 합침) */
  'rina.lobby.1': 'rina_02',
  'rina.miss1.1': 'rina_03',
  'rina.prize.1': 'rina_04',      /* 첫 뽑기 성공 (두 줄을 한 줄로 합침) */
  'rina.friends.1': 'rina_05',
  'rina.payday.1': 'rina_07',
  'rina.furnished.1': 'rina_08',
  'rina.bye.1': 'rina_09',        /* 소원을 빈 뒤 첫 마디 */
  'rina.bye.5': 'rina_10',        /* 첫 만남의 마무리 */

  /* 파코의 공방 대화(js/paco.js) — 시즌 id 가 붙는 큐(secretCraft:시즌·사진 photo2)와
     달성 보상은 줄 배열의 세 번째 값으로 음성 ID 를 적는다(paco_04·05·06·07·08·09). */
  'paco.visit.0': 'paco_01',
  'paco.visit.4': 'paco_02',
  'paco.craft.0': 'paco_03',

  /* 공방 이용 가이드 첫 대사(js/workshop-practice.js)와
     에단 정원 안내·달성 보상(js/ethan.js)은 줄 배열의 세 번째 값으로 적는다. */
};
