/* =========================================================
   mine-link.js — ⛏️ 새싹 광산 ↔ 클로 타운 실데이터 연결
   · MineLink      : 광산 재료 ↔ 공방 재료·코인·프로필 저장
   · MineGear      : 장신구 소유·제작·강화·장착·분해 (광산·공방 공용)
   · MineAccessories: 진열대 인형이 낀 생활 효과를 가구 효과 계산에 합친다
   저장 위치
     · profile.game.mine = { ore, rainbow, items[], next, sets[3], best, bestRunRainbow, relic, first25, lastRun,
         tickets:{ day, count }, stages:{ 'n1_1':{ stars, best }, … }, stageLast:{ mode, id } | null }
       tickets = 단일 입장권 풀 (상한 없음 · KST 자정 count < 5 → 5 · 옛 { day, freeUsed, bonus } 는 normalizeTickets 가 병합 이전)
       bestRunRainbow = 한 판에 얻은 무지개 원석 최고 기록(히든 칭호 '무지개 원석 사냥꾼' 판정 — 한 판 10개)
       tickets/stages/stageLast = 🗺️ 광산 스테이지 P1 (ClawMineStages 정규화 — 기존 필드와 호환)
     · 몽글솜·실타래·자투리 원단 → profile.game.workshop.stock
     · 코인 → profile.game.coins
   ========================================================= */
(function(root){
  'use strict';

  function game(){ return root.ClawTown && root.ClawTown.game; }
  function cloud(){ return root.ClawCloud; }
  function D(){ return root.MineData; }
  function storage(){ return root.ClawTown && root.ClawTown.storage; }

  /* 공방 재고 객체를 반드시 붙어 있는 객체로 만든다 */
  function ws(){
    var g = game();
    if(!g) return null;
    if(!g.state.workshop || typeof g.state.workshop !== 'object') g.state.workshop = root.WorkshopCore.inventory({});
    var w = g.state.workshop;
    if(!w.stock || typeof w.stock !== 'object') w.stock = {};
    if(!Number.isSafeInteger(w.revision)) w.revision = 0;
    /* 공방 화면(workshop.js)이 그대로 읽는 칸 — 광산만 다녀온 세이브에도 빠지지 않게 채워 둔다 (PR #7 곁들여 고침) */
    ['plans', 'locked', 'crafted'].forEach(function(k){
      if(!w[k] || typeof w[k] !== 'object') w[k] = {};
    });
    if(!Number.isSafeInteger(w.gift)) w.gift = -1;
    return w;
  }

  /* ---------- 저장 상태 ---------- */
  function mine(){
    var g = game();
    if(!g) return null;
    if(!g.state.mine || typeof g.state.mine !== 'object') g.state.mine = {};
    var m = g.state.mine;
    /* 배열·항목 '객체'의 정체를 유지한 채 값만 다듬는다 —
       (새 배열로 갈아 끼우면 강화·장착·프리셋이 들고 있던 참조가 끊긴다) */
    if(!Array.isArray(m.items)) m.items = [];
    var accLen = (D() && D().ACC) ? D().ACC.length : 12;   /* 2026-12-23: 10종 → 12종(가넷 귀걸이·토파즈 브로치) */
    for(var ii = m.items.length - 1; ii >= 0; ii--){
      var it0 = m.items[ii];
      if(!it0 || typeof it0 !== 'object' || !Number.isSafeInteger(it0.uid) ||
         !Number.isSafeInteger(it0.t) || it0.t < 0 || it0.t >= accLen){ m.items.splice(ii, 1); }
    }
    m.items.forEach(function(it){
      it.lv = Math.min(5, Math.max(0, Math.floor(Number(it.lv) || 0)));
      it.owner = (typeof it.owner === 'string' && it.owner) ? it.owner : null;
    });
    if(!Array.isArray(m.sets)) m.sets = [null, null, null];
    while(m.sets.length < 3) m.sets.push(null);
    if(m.sets.length > 3) m.sets.length = 3;
    for(var si = 0; si < 3; si++){
      var set = m.sets[si];
      if(!set || typeof set !== 'object'){ m.sets[si] = null; continue; }
      /* 깨진/빈 세트(방 데이터가 없는 프리셋)는 저장된 세트로 보지 않는다 —
         패널이 '저장됨'으로 잘못 보여 주지 않도록 세트 자체를 빈칸(null)으로 정리한다. */
      var room0 = set.room;
      var roomOk = !!(room0 && typeof room0 === 'object' && !Array.isArray(room0) &&
        ((room0.layout && typeof room0.layout === 'object' && !Array.isArray(room0.layout)) ||
         (room0.plush && typeof room0.plush === 'object' && !Array.isArray(room0.plush))));
      if(!roomOk){ m.sets[si] = null; continue; }
      if(!Array.isArray(set.gear)) set.gear = [];
      else set.gear = set.gear.filter(function(x){
        return Array.isArray(x) && Number.isSafeInteger(x[0]) && typeof x[1] === 'string';
      }).map(function(x){ return [x[0], x[1]]; });
    }
    if(!Number.isSafeInteger(m.next) || m.next < 1){
      m.next = 1 + m.items.reduce(function(a, it){ return Math.max(a, it.uid); }, 0);
    }
    ['ore', 'rainbow', 'best', 'bestRunRainbow', 'relic'].forEach(function(k){
      if(!Number.isSafeInteger(m[k]) || m[k] < 0) m[k] = 0;
    });
    m.first25 = !!m.first25;
    if(typeof m.lastRun !== 'string') m.lastRun = '';
    /* 마지막 탐험대(최대 3마리 doll id) — 예전 세이브에는 없을 수 있어 빈 배열로 맞춘다 */
    if(!Array.isArray(m.party)) m.party = [];
    var cleanParty = [];
    m.party.forEach(function(id){
      if(typeof id === 'string' && id && cleanParty.indexOf(id) < 0 && cleanParty.length < 3) cleanParty.push(id);
    });
    if(cleanParty.length !== m.party.length || cleanParty.some(function(id, i){ return id !== m.party[i]; })){
      m.party = cleanParty;
    }
    /* 🗺️ 광산 스테이지 P1 — 입장권 · 스테이지 진행 · 마지막 도전 정규화.
       기존 state.mine 필드(best·bestRunRainbow 등)는 그대로 두고 하위 키만 맞춘다.
       🚀 P3 라이브(2026-12-26)부터 MINE_TICKETS_ENFORCED=true — 로그인 유저는 서버(get_mine_tickets · start_mine_stage_run · start_mine_run)가
       이 단일 풀을 진본으로 관리하고, 비로그인(게스트)만 이 기기 사본으로 차감한다. */
    var MSt = root.ClawMineStages;
    if(MSt && MSt.normalizeTickets && MSt.normalizeStagesState && MSt.normalizeStageLast){
      m.tickets = MSt.normalizeTickets(m.tickets);
      m.stages = MSt.normalizeStagesState(m.stages);
      m.stageLast = MSt.normalizeStageLast(m.stageLast);
      /* 🗺️ P2 — 최초 클리어 보상 지급 원장(stageClaims: stageId → 지급한 최대 별 0~3) · 대기 XP 누계(stageXp).
         기존 state.mine 필드·tickets/stages/stageLast 와 호환을 유지하며 손상 값만 정리한다. */
      if(!m.stageClaims || typeof m.stageClaims !== 'object' || Array.isArray(m.stageClaims)){
        m.stageClaims = {};
      } else {
        Object.keys(m.stageClaims).forEach(function(id){
          var v = Math.floor(Number(m.stageClaims[id]));
          if(!MSt.getStage || !MSt.getStage(id) || !isFinite(v) || v <= 0) delete m.stageClaims[id];
          else m.stageClaims[id] = Math.min(3, v);
        });
      }
      var sx = Number(m.stageXp);
      m.stageXp = (isFinite(sx) && sx > 0) ? Math.max(0, Math.floor(sx)) : 0;
    } else {
      /* 모듈이 아직 없을 때의 최소 방어 — 다음 호출에서 정식 정규화된다 */
      if(!m.tickets || typeof m.tickets !== 'object' || Array.isArray(m.tickets)) m.tickets = { day:'', count:5 };
      if(!m.stages || typeof m.stages !== 'object' || Array.isArray(m.stages)) m.stages = {};
      if(m.stageLast === undefined) m.stageLast = null;
      if(!m.stageClaims || typeof m.stageClaims !== 'object' || Array.isArray(m.stageClaims)) m.stageClaims = {};
      if(!Number.isFinite(Number(m.stageXp)) || Number(m.stageXp) < 0) m.stageXp = 0;
    }
    return m;
  }

  /* 🎫 P3: 서버 스테이지 제출(submit_mine_stage_run) 응답을 기다리는 동안에는 클라우드 자동 저장을 잠시 멈춘다.
     (제출이 save_seq 를 올리기 전에 이 기기 상태를 먼저 올리면 충돌 처리에서 광산 원석 델타가 빠질 수 있다)
     호출부(mine.js)가 응답을 받은 뒤 holdCloudSave(false) + pushSave 로 한 번에 올린다. */
  var holdCloud = false;
  function holdCloudSave(on){ holdCloud = !!on; return holdCloud; }

  function saveMine(){
    var g = game();
    if(!g) return false;
    try{
      if(g.writeProfile) g.writeProfile();
      if(!holdCloud && cloud() && cloud().saveSoon) cloud().saveSoon();
    }catch(e){ return false; }
    try{ document.dispatchEvent(new CustomEvent('mine:change')); }catch(e){}
    return true;
  }

  /* 🎫 P3: 서버가 확정한 단일 입장권 풀 { day, count } 를 기기 사본에 그대로 반영 (상한 없음) */
  function setTickets(t){
    var m = mine();
    if(!m) return null;
    var d = (t && typeof t === 'object') ? t : {};
    var MS = root.ClawMineStages;
    var day = (typeof d.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.day)) ? d.day : (MS && MS.kstDay ? MS.kstDay() : '');
    var n = Math.floor(Number(d.count));
    if(!isFinite(n) || n < 0) n = 0;
    m.tickets = (MS && MS.normalizeTickets) ? MS.normalizeTickets({ day: day, count: n }, null) : { day: day || '', count: n };
    saveMine();
    return m.tickets;
  }

  /* =========================================================
     ✨ DollAwaken — 인형 각성 (0~3각 · 표는 5각까지)
     저장: profile.game.awakening = { dollId: 단계 }
     재료: 같은 인형 중복(최소 1마리는 남김) + 일반/무지개 원석 + 유물
     · 실패해도 재료는 소모된다(성공 확률 100/90/75/55/40%).
     ========================================================= */
  function awakening(){
    var g = game();
    if(!g) return null;
    if(!g.state.awakening || typeof g.state.awakening !== 'object' || Array.isArray(g.state.awakening)){
      g.state.awakening = {};
    }
    var a = g.state.awakening, D0 = D();
    var max = D0 ? D0.AW.HARD_MAX : 5;
    Object.keys(a).forEach(function(id){
      var n = Math.floor(Number(a[id]));
      if(!id || !Number.isFinite(n) || n <= 0) delete a[id];
      else if(n > max) a[id] = max;
      else a[id] = n;
    });
    return a;
  }
  function ownedCount(dollId){
    var g = game();
    return (g && g.state.got && g.state.got[dollId]) ? Math.max(0, Math.floor(g.state.got[dollId])) : 0;
  }
  function levelOf(dollId){
    var a = awakening();
    var n = a && a[dollId] ? Math.floor(Number(a[dollId])) || 0 : 0;
    var max = D().AW.HARD_MAX;
    return Math.max(0, Math.min(max, n));
  }
  function total(){
    var a = awakening() || {};
    return Object.keys(a).reduce(function(s, id){ return s + (Math.floor(Number(a[id])) || 0); }, 0);
  }
  function possessed(){ return Object.keys(awakening() || {}).filter(function(id){ return levelOf(id) > 0; }).length; }
  /* 각성 티켓 보유 수 (서버 원장 잔액이 save_player 로 덮어쓰인 표시 캐시) */
  function awakenTickets(){
    var g = game();
    var n = g && g.state ? Number(g.state.awakenTicket) : 0;
    return isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  }
  /* 다음 각성에 필요한 것과 지금 가진 것
     · ticketOk: 같은 인형이 정확히 1마리 모자라고, 나머지 재료는 충분하며, 각성 티켓이 1장 이상일 때
       → [각성 티켓 1장으로 대체] 가능 (티켓은 각성 결과와 상관없이 소모) */
  function plan(dollId){
    var lvl = levelOf(dollId), D0 = D();
    if(lvl >= D0.AW.ACTIVE_MAX) return { lvl:lvl, max:true, activeMax:D0.AW.ACTIVE_MAX };
    var cost = D0.awakenCost(lvl);
    var m = mine() || {};
    var have = { dup:ownedCount(dollId) - 1, ore:(m.ore || 0), rainbow:(m.rainbow || 0), relic:(m.relic || 0) };
    var need = { dup:cost.dup, ore:cost.ore, rainbow:cost.rainbow, relic:cost.relic };
    var lack = [];
    ['dup', 'ore', 'rainbow', 'relic'].forEach(function(k){
      if(have[k] < need[k]) lack.push(k);
    });
    var tickets = awakenTickets();
    var dupShort = lack.length === 1 && lack[0] === 'dup' && (need.dup - have.dup) === 1;
    return { lvl:lvl, to:lvl + 1, max:false, activeMax:D0.AW.ACTIVE_MAX,
      rate:D0.awakenRate(lvl), need:need, have:have, lack:lack, ok:!lack.length,
      awakenTicket:tickets, dupTicketOk:dupShort, ticketOk:dupShort && tickets >= 1 };
  }
  /* 각성 실행 — 재료를 먼저 소모하고 확률을 굴린다. 성공하면 단계 +1.
     opts.useTicket: 서버 spend_awaken_ticket 성공 뒤에만 넘긴다 — 부족한 같은 인형 1마리 대신 티켓 사용(중복 인형은 소모하지 않음). */
  function tryLevel(dollId, opts){
    var g = game(), m = mine(), D0 = D();
    if(!g || !m) return { error:'저장 공간을 찾지 못했어요.' };
    var useTicket = !!(opts && opts.useTicket);
    var p = plan(dollId);
    if(p.max) return { error:'이미 ' + p.activeMax + '각이에요.' };
    if(useTicket){
      if(!p.dupTicketOk) return { error:'티켓으로 대체할 수 없는 재료가 부족해요 · ' + lackText(p), plan:p };
    } else if(!p.ok){
      return { error:'재료가 부족해요 · ' + lackText(p), plan:p };
    }
    /* 소모 — 중복 인형은 1마리를 남긴다 (티켓 대체 시에는 중복 인형을 쓰지 않는다) */
    var got = g.state.got || {};
    var before = Math.floor(got[dollId] || 0);
    if(!useTicket){
      if(before - p.need.dup < 1) return { error:'중복 인형이 부족해요.' };
      got[dollId] = before - p.need.dup;
    }
    if(!apply([0, 0, 0, -p.need.ore, -p.need.rainbow, 0])) return { error:'원석을 쓰지 못했어요.' };
    m.relic = Math.max(0, (m.relic || 0) - p.need.relic);
    /* 확률 판정 */
    var roll = Math.random() * 100;
    var success = roll < p.rate;
    var a = awakening();
    if(success) a[dollId] = p.to;
    else if(!a[dollId]) delete a[dollId];
    saveMine();
    return { ok:true, id:dollId, success:success, level:levelOf(dollId), to:p.to,
      rate:p.rate, roll:Math.round(roll * 10) / 10, need:p.need, ticketUsed:useTicket };
  }
  function materialName(k){
    return ({ dup:'같은 인형', ore:'일반 원석', rainbow:'무지개 원석', relic:'유물' })[k] || k;
  }
  function lackText(p){
    if(!p || !p.lack) return '';
    return p.lack.map(function(k){ return materialName(k) + ' ' + p.have[k] + '/' + p.need[k]; }).join(' · ');
  }
  function chargeCut(dollId){
    var D0 = D();
    return D0 && D0.AW ? D0.AW.CHARGE_CUT[levelOf(dollId)] : 0;
  }

  /* ---------- 진열대 · 보유 인형 ---------- */
  function shelf(){
    var out = [], seen = {};
    try{
      var plush = root.MyRoom && root.MyRoom.state && root.MyRoom.state.plush;
      if(plush && typeof plush === 'object'){
        Object.keys(plush).forEach(function(slot){
          (plush[slot] || []).forEach(function(id){
            if(id && !seen[id]){ seen[id] = true; out.push(id); }
          });
        });
      }
    }catch(e){}
    return out;
  }
  function ownedDolls(){
    var g = game();
    if(!g) return [];
    var got = g.state.got || {};
    return Object.keys(got).filter(function(id){ return got[id] > 0; })
      .map(function(id){
        var d = g.dollById ? g.dollById(id) : null;
        return d ? { id:id, name:d.name, stars:d.stars || 0, count:got[id] } : null;
      }).filter(Boolean);
  }

  /* ---------- 재료 ---------- */
  function stockOf(){
    var g = game(), m = mine(), w = ws();
    if(!g || !m || !w) return [0, 0, 0, 0, 0, 0];
    return [w.stock.cotton || 0, w.stock.thread || 0, w.stock.cloth || 0, m.ore || 0, m.rainbow || 0, g.state.coins || 0];
  }
  function read(){
    var m = mine() || {};
    return {
      stock: stockOf(),
      items: (m.items || []).map(function(it){ return Object.assign({}, it); }),
      shelf: shelf(),
      sets: (m.sets || []).map(function(s){ return s ? { room:s.room, gear:(s.gear || []).map(function(x){ return x.slice(); }) } : null; }),
      best: m.best || 0,
      bestRunRainbow: m.bestRunRainbow || 0,
      relic: m.relic || 0,
      first25: !!m.first25,
      lastRun: m.lastRun || '',
      party: (m.party || []).slice(),
      next: m.next || 1
    };
  }

  /* 재료를 실제로 더하고 뺀다 — vec = [솜,실,원단,원석,무지개,코인] (음수 = 소모) */
  function apply(vec){
    var g = game(), m = mine(), w = ws();
    if(!g || !m || !w) return false;
    var now = stockOf();
    for(var i = 0; i < 6; i++){
      if(!Number.isSafeInteger(vec[i]) || now[i] + vec[i] < 0) return false;
    }
    w.stock.cotton = Math.max(0, (w.stock.cotton || 0) + vec[0]);
    w.stock.thread = Math.max(0, (w.stock.thread || 0) + vec[1]);
    w.stock.cloth = Math.max(0, (w.stock.cloth || 0) + vec[2]);
    m.ore = Math.max(0, (m.ore || 0) + vec[3]);
    m.rainbow = Math.max(0, (m.rainbow || 0) + vec[4]);
    if(vec[0] || vec[1] || vec[2]) w.revision++;
    var coins = vec[5];
    if(coins > 0) g.earnCoins(coins);
    else if(coins < 0) g.spendCoins(-coins);
    return true;
  }

  /* 광산이 들고 있던 재료 스냅샷(bag.stock)과 달라진 만큼만 반영한다.
     광산 안에서 번 코인·원석은 여기서 한 번에 정산된다.
     · 코인 지급이 저장을 부르므로 맨 마지막에 한다 — 재료만 들어가고 판 번호(lastRun)는 빠진 채 저장되지 않게
     · 저장에 실패하면 모두 되돌리고 false. 다시 불러도 한 번만 들어간다 */
  function write(bag, baseline){
    var m = mine();
    if(!m || !bag || !Array.isArray(bag.stock) || !Array.isArray(baseline)) return false;
    var vec = bag.stock.map(function(n, i){ return (Number(n) || 0) - (Number(baseline[i]) || 0); });
    if(vec.some(function(n){ return !Number.isSafeInteger(n); })) return false;
    var g = game(), w = ws(), coins = vec[5];
    if(!g || !w || stockOf()[5] + coins < 0) return false;
    var back = { mine:Object.assign({}, m), stock:Object.assign({}, w.stock), money:{} };
    ['coins', 'coinsEarned', 'coinsSpent', 'peakCoins'].forEach(function(k){ back.money[k] = g.state[k]; });
    vec[5] = 0;
    if(!apply(vec)) return false;
    if(Array.isArray(bag.items)) m.items = bag.items.map(function(it){
      return { uid:it.uid, t:it.t, lv:it.lv, owner:it.owner || null };
    });
    if(Array.isArray(bag.sets)) m.sets = bag.sets;
    if(Number.isSafeInteger(bag.best)) m.best = Math.max(0, bag.best);
    /* 한 판 무지개 원석 최고 기록 — 줄어들지 않는다(히든 칭호 판정) */
    if(Number.isSafeInteger(bag.bestRunRainbow) && bag.bestRunRainbow >= 0){
      m.bestRunRainbow = Math.max(m.bestRunRainbow || 0, bag.bestRunRainbow);
    }
    if(Number.isSafeInteger(bag.relic)) m.relic = Math.max(0, bag.relic);
    if(bag.first25 !== undefined) m.first25 = !!bag.first25;
    if(typeof bag.lastRun === 'string') m.lastRun = bag.lastRun;
    if(Array.isArray(bag.party)){
      var cleanParty = [];
      bag.party.forEach(function(id){
        if(typeof id === 'string' && id && cleanParty.indexOf(id) < 0 && cleanParty.length < 3) cleanParty.push(id);
      });
      m.party = cleanParty;
    }
    if(Number.isSafeInteger(bag.next)) m.next = Math.max(1, bag.next);
    mine();   /* 다시 정리(방어) */
    try{
      if(coins > 0) g.earnCoins(coins); else if(coins < 0) g.spendCoins(-coins);
      if(!g.writeProfile || g.writeProfile() !== false){ saveMine(); return true; }
    }catch(e){}
    /* 공방 revision 은 되돌리지 않는다 — 줄어들면 옛 탭으로 보고 다음 저장을 막는다 */
    ['cotton', 'thread', 'cloth'].forEach(function(k){ if(!(k in back.stock)) delete w.stock[k]; });   /* 처음 얻는 재료는 칸 자체가 없었다 */
    Object.assign(m, back.mine); Object.assign(w.stock, back.stock); Object.assign(g.state, back.money);
    try{ if(coins && g.refreshWallet) g.refreshWallet(); }catch(e){}
    return false;
  }

  /* 🎫 입장권 추가 — 상점 광고 입장권·우편 등. 단일 풀 count 에 상한 없이 그대로 쌓는다
     (예: 5장 보유 + 우편 20장 = 25장 · 다음 자정에도 5 이상이라 충전 없음) */
  function addBonusTickets(n){
    var m = mine();
    if(!m) return null;
    var MS = root.ClawMineStages;
    var add = Math.max(0, Math.floor(Number(n) || 0));
    var before = (m.tickets && m.tickets.count) ? m.tickets.count : 0;
    var next = (MS && MS.grantBonusTickets)
      ? MS.grantBonusTickets(m.tickets, add)
      : Object.assign({}, m.tickets || { day:'', count:5 }, { count: before + add });
    m.tickets = next;
    saveMine();
    return { count: next.count, added: Math.max(0, next.count - before), capped: false };
  }

  /* =========================================================
     MineGear — 장신구 소유·제작·강화·장착
     ========================================================= */
  function show(v){
    return v.map(function(n, i){ return n ? D().MAT_NAMES[i] + ' ' + n : ''; }).filter(Boolean).join(' · ');
  }
  function describe(t, lv){
    var def = D().ACC[t];
    var v = def.scales[Math.max(0, Math.min(5, lv))];
    var unit = def.unit || '';
    if(def.kind === 'life' && unit === '%p') return def.label + ' +' + v + '%p';
    if(def.kind === 'life') return def.label + ' +' + v + '%';
    return def.label + ' +' + v + unit;
  }
  function find(uid){
    var m = mine();
    if(!m) return null;
    for(var i = 0; i < m.items.length; i++) if(m.items[i].uid === uid) return m.items[i];
    return null;
  }
  function itemOfDoll(dollId){
    var m = mine();
    if(!m || !dollId) return null;
    for(var i = 0; i < m.items.length; i++) if(m.items[i].owner === dollId) return m.items[i];
    return null;
  }
  function craft(t){
    var m = mine();
    if(!m) return { error:'저장 공간을 찾지 못했어요.' };
    var v = D().cost(t, -1);
    var now = stockOf();
    if(v.some(function(n, i){ return n > now[i]; })) return { error:'재료가 부족해요 · ' + show(v) };
    if(!apply(D().cost(t, -1).map(function(n){ return -n; }))) return { error:'재료를 쓰지 못했어요.' };
    var item = { uid: m.next++, t:t, lv:0, owner:null };
    m.items.push(item);
    saveMine();
    return { ok:true, uid:item.uid, name:D().ACC[t].name };
  }
  /* 강화 — 재료를 먼저 쓰고 확률을 굴린다. 실패해도 단계는 내려가지 않고 장신구도 그대로 남는다. */
  function upgrade(uid){
    var m = mine(), it = find(uid);
    if(!m || !it) return { error:'장신구를 찾지 못했어요.' };
    if(it.lv >= 5) return { error:'이미 최고 단계예요.' };
    var v = D().cost(it.t, it.lv);
    var now = stockOf();
    if(v.some(function(n, i){ return n > now[i]; })) return { error:'재료가 부족해요 · ' + show(v) };
    if(!apply(v.map(function(n){ return -n; }))) return { error:'재료를 쓰지 못했어요.' };
    var rate = D().upgradeRate(it.lv);
    var success = Math.random() * 100 < rate;
    if(success) it.lv++;
    saveMine();
    return { ok:true, success:success, lv:it.lv, rate:rate };
  }
  function equip(uid, dollId){
    var m = mine(), it = find(uid);
    if(!m || !it) return { error:'장신구를 찾지 못했어요.' };
    if(!dollId) return { error:'인형을 골라 주세요.' };
    var other = itemOfDoll(dollId);
    if(other) other.owner = null;
    it.owner = dollId;
    saveMine();
    return { ok:true };
  }
  function unequip(uid){
    var it = find(uid);
    if(!it) return { error:'장신구를 찾지 못했어요.' };
    it.owner = null;
    saveMine();
    return { ok:true };
  }
  /* 분해 환급 — 첫 제작비 + 지금 단계까지의 강화비를 한 번씩만 더해 절반. 실패로 쓴 재료는 세지 않는다. */
  function refund(it){
    var v = D().cost(it.t, -1);
    for(var lv = 0; lv < it.lv; lv++){
      v = v.map(function(n, i){ return n + D().cost(it.t, lv)[i]; });
    }
    return v.map(function(n, i){ return i < 4 ? Math.floor(n / 2) : 0; });
  }
  function dismantle(uid){
    var m = mine(), it = find(uid);
    if(!m || !it) return { error:'장신구를 찾지 못했어요.' };
    var back = refund(it);
    apply(back);
    m.items = m.items.filter(function(x){ return x.uid !== uid; });
    m.sets.forEach(function(s){ if(s) s.gear = s.gear.filter(function(g){ return g[0] !== uid; }); });
    saveMine();
    return { ok:true, back:show(back) };
  }

  /* ---------- 생활 효과 합산 (진열대에 놓인 인형만) ---------- */
  function lifeTotals(dollIds){
    var ids = dollIds || shelf();
    var m = mine();
    var out = { list: [], daily: {}, dailyList: [] };
    if(!m) return out;
    var seen = {};
    m.items.forEach(function(it){
      var def = D().ACC[it.t];
      if(!def || def.kind !== 'life' || !def.fx) return;
      if(!it.owner || ids.indexOf(it.owner) < 0) return;
      if(seen[it.uid]) return;
      seen[it.uid] = true;
      var value = def.scales[it.lv];
      var hit = out.list.filter(function(x){ return x.e === def.fx; })[0];
      if(hit){
        hit.value = Math.round((hit.value + value) * 100) / 100;
        hit.items.push(def.name);
        hit.text = hit.name + ' +' + hit.value + (def.unit || '');
      } else {
        out.list.push({
          e: def.fx, name: def.label, full: def.label, icon: '💍',
          type: def.unit === '%p' ? 'prob' : 'pct', value: value, unit: def.unit || '',
          text: def.label + ' +' + value + (def.unit || ''),
          cap: null, capped: false, items: [def.name], from: 'acc'
        });
      }
    });
    return out;
  }

  /* 가구 효과 합산(totals)에 장신구 생활 효과를 얹는다 */
  function merge(totals){
    var base = totals && Array.isArray(totals.list) ? totals : { list: [], daily: {}, dailyList: [] };
    var acc = lifeTotals();
    if(!acc.list.length) return base;
    var EFFECTS = (root.FurnitureFX && root.FurnitureFX.EFFECTS) || {};
    var out = {
      list: base.list.map(function(x){ return Object.assign({}, x, { items: (x.items || []).slice() }); }),
      daily: base.daily || {},
      dailyList: base.dailyList || []
    };
    acc.list.forEach(function(x){
      var def = EFFECTS[x.e] || {};
      var hit = out.list.filter(function(l){ return l.e === x.e; })[0];
      if(hit){
        hit.value = Math.round((hit.value + x.value) * 100) / 100;
        hit.items = (hit.items || []).concat(x.items);
        hit.from = 'mixed';
        hit.text = (hit.name || x.name) + ' +' + hit.value + (hit.unit || x.unit || '');
      } else {
        out.list.push(Object.assign({}, x, { items: x.items.slice() }));
      }
      var cap = def.cap;
      if(cap != null){
        out.list.forEach(function(l){
          if(l.e === x.e && Math.abs(l.value) > cap){
            l.value = l.value < 0 ? -cap : cap;
            l.capped = true;
          }
        });
      }
    });
    return out;
  }

  /* ---------- 황수정 귀걸이(t=2) 재료 판매 보너스 (2026-12-24) ----------
     · 진열대에 놓인 인형이 찬 황수정 귀걸이(t=2 · fx 03)만 따로 합산한다 · 생활 장신구라 감쇠 없음
     · 가구 03 · 핫초코 03 같은 다른 03 출처는 절대 섞지 않는다(섞으면 정가 역전)
     · 상한 30% — Math.min(30, raw) · 실제 지급·버림은 garden.js matSellGain() */
  var CITRINE_CAP = 30;
  function citrineRawPct(){
    var ids = shelf(), m = mine(), seen = {}, raw = 0;
    if(!m) return 0;
    (m.items || []).forEach(function(it, idx){
      if(!it || (it.t | 0) !== 2) return;
      var key = it.uid == null ? 'i' + idx : it.uid;
      if(seen[key]) return;
      var def = D().ACC[it.t];
      if(!def || def.kind !== 'life') return;
      if(!it.owner || ids.indexOf(it.owner) < 0) return;
      seen[key] = true;
      var lv = Math.max(0, Math.min(5, it.lv | 0));
      raw += Number(def.scales[lv]) || 0;
    });
    return Math.round(raw * 100) / 100;
  }
  function citrinePct(){
    var raw = citrineRawPct();
    if(!(raw > 0)) return 0;
    return Math.min(CITRINE_CAP, raw);
  }

  root.MineLink = {
    valid: function(){ return !!(game() && storage()); },
    read: read, write: write, apply: apply,
    addBonusTickets: addBonusTickets, addTickets: addBonusTickets, setTickets: setTickets,
    holdCloudSave: holdCloudSave,
    mine: mine, shelf: shelf, ownedDolls: ownedDolls, stockOf: stockOf,
    save: saveMine, show: show, describe: describe
  };
  root.MineGear = {
    list: function(){ return (mine() || { items: [] }).items.slice(); },
    find: find, itemOfDoll: itemOfDoll,
    craft: craft, upgrade: upgrade, equip: equip, unequip: unequip, dismantle: dismantle,
    refund: refund, describe: describe, show: show,
    cost: function(t, lv){ return D().cost(t, lv); },
    canPay: function(v){ var now = stockOf(); return !v.some(function(n, i){ return n > now[i]; }); }
  };
  root.MineAccessories = {
    activeDolls: function(){ return shelf(); },
    totals: lifeTotals,
    merge: merge,
    citrinePct: citrinePct,
    citrineRawPct: citrineRawPct,
    CITRINE_CAP: CITRINE_CAP
  };
  root.DollAwaken = {
    state: awakening,
    levelOf: levelOf, total: total, possessed: possessed, ownedCount: ownedCount,
    plan: plan, tryLevel: tryLevel, chargeCut: chargeCut,
    awakenTickets: awakenTickets,
    materialName: materialName, lackText: lackText,
    save: saveMine
  };
})(typeof window !== 'undefined' ? window : globalThis);
