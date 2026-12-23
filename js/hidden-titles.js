(function(){
  'use strict';

  var titles = [
    ['hidden_retry', '다음엔 되겠지', '뽑기 10회 연속 실패'],
    ['hidden_lucky_day', '오늘은 내 날', '뽑기 5회 연속 성공'],
    ['hidden_hamsters', '햄스터 집착광공', '동일한 햄스터 인형 20개 동시 보유'],
    ['hidden_owl', '올빼미 주민', '한국 시간 새벽 2~5시 접속 누적 7일'],
    ['hidden_hoarder', '절대 안 팔아', '인형 100개 동시 보유'],
    ['hidden_potatoes', '감자에 진심인 편', '감자 알바 10회 연속 완료'],
    ['hidden_broke', '빈털터리', '누적 100코인 이상 소비한 상태에서 잔액 0코인 달성'],
    ['hidden_cats', '고양이에게 점령당함', '고양이 인형 7개 동시 진열'],
    ['hidden_one_more', '하나만 더…', '하루 뽑기 100회'],
    ['hidden_duplicates', '중복의 저주', '동일 인형 3회 연속 획득'],
    ['hidden_first_secret', '이게 왜 나와?', '하루 첫 뽑기에서 시크릿 인형 획득'],
    ['hidden_starter_room', '추억의 자취방', '가구 30개 이상 구매 후 기본 자취방으로 복귀'],
    /* ⛏️ 새싹 광산 — 한 판 무지개 원석 10개(mine.bestRunRainbow) 획득. 서버 _p0_hidden_title_ids 에도 같은 id 등록 */
    ['mine_rainbow_hunter', '무지개 원석 사냥꾼', '한 판에 무지개 원석 10개 획득', '무지개 빛이 쏟아지던 그 한 판, 당신은 운을 온전히 손에 넣었어요.']
  ].map(function(t){
    return { id:t[0], name:t[1], cond:t[2], desc:t[3] || '', icon:t[0]+'.png', category:'hidden', rarity:'hidden' };
  });
  var ids = titles.map(function(t){ return t.id; });

  function state(profile){
    if(!profile.hiddenTitles || typeof profile.hiddenTitles !== 'object'){
      profile.hiddenTitles = { unlocked:{}, nights:{}, resultStreak:-(profile.pity || 0), jobStreak:0,
        lastDoll:'', repeatDolls:0, pullDay:-1, dailyPulls:0 };
    }
    return profile.hiddenTitles;
  }
  function kst(now){ return new Date(now + 9*60*60*1000); }
  function beginPull(h, now){
    var day = Math.floor(kst(now).getTime()/86400000);
    if(day !== h.pullDay){ h.pullDay = day; h.dailyPulls = 0; }
    h.dailyPulls++;
    return h.dailyPulls === 1;
  }
  function result(h, won){
    if(won) h.resultStreak = Math.max(0,h.resultStreak)+1;
    else h.resultStreak = Math.min(0,h.resultStreak)-1;
  }
  function acquire(h, doll, first){
    h.repeatDolls = h.lastDoll === doll.id ? h.repeatDolls + 1 : 1;
    h.lastDoll = doll.id;
    if(first && doll.grade === 'secret') h.firstSecret = true;
  }
  function visit(h, now){
    var time = kst(now), hour = time.getUTCHours();
    if(h.unlocked[ids[3]] || hour < 2 || hour >= 5) return false;
    var day = Math.floor(time.getTime()/86400000);
    if(h.nights[day]) return false;
    h.nights[day] = true;
    return true;
  }
  function check(profile, room, dolls, starter){
    var h = state(profile), got = profile.got || {}, total = 0, hamster = false;
    var newlyUnlocked = false;
    function unlock(index, met){
      if(!met || h.unlocked[ids[index]]) return;
      h.unlocked[ids[index]] = true;
      newlyUnlocked = true;
    }
    Object.keys(got).forEach(function(id){
      var count = Math.max(0, Number(got[id]) || 0);
      if(!dolls[id]) return;
      total += count;
      if(dolls[id].species === 'hamster' && count >= 20) hamster = true;
    });
    unlock(0, h.resultStreak <= -10);
    unlock(1, h.resultStreak >= 5);
    unlock(2, hamster);
    unlock(3, Object.keys(h.nights).length >= 7);
    unlock(4, total >= 100);
    unlock(5, h.jobStreak >= 10);
    unlock(6, profile.coins === 0 && profile.coinsSpent >= 100);
    if(room){
      var remaining = Object.assign({}, got), cats = 0;
      Object.keys(room.plush || {}).forEach(function(slot){
        var item = room.itemById(room.layout[slot]);
        var capacity = item && item.plushSlots ? item.plushSlots.length : 0;
        room.plush[slot].slice(0,capacity).forEach(function(id){
          if(dolls[id] && dolls[id].species === 'cat' && remaining[id] > 0){
            remaining[id]--;
            cats++;
          }
        });
      });
      unlock(7, cats >= 7);
    }
    unlock(8, h.dailyPulls >= 100);
    unlock(9, h.repeatDolls >= 3);
    unlock(10, h.firstSecret);
    unlock(11, starter);
    /* ⛏️ 한 판 최고 무지개 원석(mine.bestRunRainbow) 10개 — 기존 기록이 있으면 그대로 소급, 없으면 다음 판부터 */
    unlock(12, !!(profile.mine && (Number(profile.mine.bestRunRainbow) || 0) >= 10));
    return newlyUnlocked;
  }

  window.ClawHiddenTitles = { titles:titles, state:state, beginPull:beginPull,
    result:result, acquire:acquire, visit:visit, check:check };
})();
