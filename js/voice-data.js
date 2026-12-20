/* =========================================================
   js/voice-data.js — 장면 대사 ↔ 음성 ID 연결표
   ---------------------------------------------------------
   · key: NPC 대사 큐 id  = actor.id + '.' + step(key) + '.' + index
   · value: 음성 ID (rina_01~10 / paco_01~10 / ethan_01~10)
   · 여기에 있는 줄만 더빙이 재생되고, 나머지 줄은 텍스트로만 진행된다.
   · 대사 원문이 녹음 대본과 완전히 같을 때만 연결한다. 문장이 다르면
     더빙이 끝난 뒤 같은 말이 또 나와 어색해지기 때문이다.
   ========================================================= */
window.ClawVoiceCues = {
  /* 리나의 마을 안내(js/resident-tour.js) — 원문이 30선과 똑같은 줄만 */
  'rina.lobby.1': 'rina_02',
  'rina.miss1.1': 'rina_03',
  'rina.friends.1': 'rina_05',
  'rina.payday.1': 'rina_07',
  'rina.furnished.1': 'rina_08',

  /* 파코의 공방 대화(js/paco.js) — 시즌 id 가 붙는 큐(secretCraft:시즌·사진 photo2)는
     js/paco.js 줄 배열의 세 번째 값으로 음성 ID 를 적는다(paco_05·07·08·09). */
  'paco.visit.0': 'paco_01',
  'paco.visit.4': 'paco_02',
  'paco.craft.0': 'paco_03',
};
