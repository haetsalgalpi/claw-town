(function(){
  'use strict';

  /* =========================================================
     audio.js — 클로 타운 소리 (효과음 + 배경음악)
     · 효과음은 외부 음원 파일 없이 WebAudio 파형으로 합성한다.
       (저작권 0% · 상업 이용 가능 · 추가 다운로드 없음)
     · 효과음: 크레인 모터/집게/출구, 푸쉬 장력/톡/툭/퐁, 등급별 획득
     · 배경음악: 시은 님의 오르골 녹음(assets/audio/bgm-orgel.mp3)과
       새싹 광산 곡(assets/audio/bgm-mine.mp3)을 화면에 따라 바꿔 루프한다.
     · 모바일 자동재생 정책: 첫 터치·클릭·키 입력에서 컨텍스트를 연다.
     · 음소거: master(효과음+배경음악) / bgm(배경음악만) 두 겹.
     · NPC 대사(js/voice.js)가 나오는 동안 배경음악을 살짝 낮춘다(duck).
     ========================================================= */

  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, sfxBus = null, bgmBus = null, comp = null, limiter = null;
  var enabled = true, bgmOn = true, unlocked = false;
  var masterLevel = 0.95, sfxLevel = 0.85;
  var noiseBuf = null;
  var motor = null, tension = null;

  /* =========================================================
     사운드 3채널 볼륨 (SoundVol1, 2026-12-25)
     · 채널: bgm(배경음악) · sfx(효과음) · voice(성우 목소리)
     · 눈금: 0 ~ 100. 0 = 끄기 · 50 = 지금 기본 볼륨(1.0×) · 100 = 더 크게(2.0× 부스트)
     · 게인 변환: vol === 0 ? 0 : vol / 50  (선형)
     · 기본값은 모두 50 — 50 일 때 기존 소리와 100% 같다.
     · 기기 저장: localStorage 'clawSoundVolumes' (JSON). 저장소가 막히면 메모리 값만 쓴다.
     ========================================================= */
  var VOL_KEY = 'clawSoundVolumes';
  var VOL_CHANNELS = ['bgm', 'sfx', 'voice'];
  var VOL_DEFAULT = 50;
  var volumes = loadVolumes();

  function getStore(){
    try { if(typeof localStorage !== 'undefined' && localStorage) return localStorage; } catch(e){}
    try { if(typeof window !== 'undefined' && window && window.localStorage) return window.localStorage; } catch(e){}
    return null;
  }
  function sanitizeVol(v){
    if(v === null || v === undefined || v === '') return null;
    var n = Number(v);
    if(!isFinite(n)) return null;
    n = Math.round(n);
    if(n < 0) n = 0;
    if(n > 100) n = 100;
    return n;
  }
  function defaultVolumes(){ return { bgm:VOL_DEFAULT, sfx:VOL_DEFAULT, voice:VOL_DEFAULT }; }
  function loadVolumes(){
    var out = defaultVolumes();
    var st = getStore();
    if(!st) return out;
    try {
      var raw = st.getItem(VOL_KEY);
      if(!raw) return out;
      var obj = JSON.parse(raw);
      if(!obj || typeof obj !== 'object') return out;
      for(var i = 0; i < VOL_CHANNELS.length; i++){
        var ch = VOL_CHANNELS[i];
        var v = sanitizeVol(obj[ch]);
        out[ch] = v == null ? VOL_DEFAULT : v;
      }
    } catch(e){ return defaultVolumes(); }
    return out;
  }
  function saveVolumes(){
    var st = getStore();
    if(!st) return false;
    try {
      st.setItem(VOL_KEY, JSON.stringify({ bgm:volumes.bgm, sfx:volumes.sfx, voice:volumes.voice }));
      return true;
    } catch(e){ return false; }
  }
  function gainOfVol(v){
    var n = sanitizeVol(v);
    if(n == null) n = VOL_DEFAULT;
    return n === 0 ? 0 : n / 50;
  }
  function volGain(ch){ return gainOfVol(volumes[ch]); }
  function getVolume(ch){ return VOL_CHANNELS.indexOf(ch) >= 0 ? volumes[ch] : null; }
  function getVolumes(){ return { bgm:volumes.bgm, sfx:volumes.sfx, voice:volumes.voice }; }

  function now(){ return ctx ? ctx.currentTime : 0; }
  function gainNode(v){
    var g = ctx.createGain(); g.gain.value = v; return g;
  }
  function makeNoise(seconds){
    var len = Math.max(1, Math.floor((ctx.sampleRate || 44100) * seconds));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate || 44100);
    var d = buf.getChannelData(0);
    for(var i=0;i<len;i++) d[i] = Math.random()*2 - 1;
    return buf;
  }
  function ensure(){
    if(ctx) return ctx;
    if(!AC) return null;
    try { ctx = new AC(); } catch(e){ return null; }
    try {
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 26; comp.ratio.value = 3;
      comp.attack.value = 0.004; comp.release.value = 0.25;
    } catch(e){ comp = null; }
    /* SoundVol1 — 100(2.0×) 부스트에서도 피크가 찌그러지지 않게 맨 끝에 소프트 리미터.
       50 이하 기본 레벨에서는 threshold(-6dB) 아래라 음색·크기를 거의 건드리지 않는다. */
    try {
      limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -6; limiter.knee.value = 12; limiter.ratio.value = 8;
      limiter.attack.value = 0.005; limiter.release.value = 0.1;
    } catch(e){ limiter = null; }
    master = gainNode(masterLevel);
    sfxBus = gainNode(sfxLevel * volGain('sfx'));
    bgmBus = gainNode(0);
    sfxBus.connect(master);
    bgmBus.connect(master);
    if(comp){
      master.connect(comp);
      if(limiter){ comp.connect(limiter); limiter.connect(ctx.destination); }
      else comp.connect(ctx.destination);
    } else if(limiter){ master.connect(limiter); limiter.connect(ctx.destination); }
    else master.connect(ctx.destination);
    try { noiseBuf = makeNoise(1.0); } catch(e){ noiseBuf = null; }
    return ctx;
  }
  function gate(){
    if(!enabled) return null;
    var c = ensure();
    if(!c) return null;
    if(c.state === 'suspended'){ try { c.resume(); } catch(e){} }
    return c;
  }
  function unlock(){
    var c = ensure();
    if(!c) return null;
    unlocked = true;
    if(c.state !== 'running'){ try { c.resume(); } catch(e){} }
    if(bgmOn && enabled) startBgm();
    return c;
  }

  /* ---------- 기본 음원 조각 ---------- */
  function tone(opt){
    var c = gate(); if(!c || !sfxBus) return;
    var t = now() + (opt.delay || 0);
    var dur = Math.max(0.02, opt.dur || 0.12);
    var o = c.createOscillator(), g = c.createGain();
    o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(opt.freq, t);
    if(opt.to && opt.to !== opt.freq){
      o.frequency.exponentialRampToValueAtTime(Math.max(20, opt.to), t + dur * (opt.glide || 1));
    }
    var peak = opt.gain == null ? 0.05 : opt.gain;
    var atk = opt.attack == null ? 0.008 : opt.attack;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var out = g;
    if(opt.lp){
      var f = c.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(opt.lp, t);
      if(opt.lpTo) f.frequency.exponentialRampToValueAtTime(opt.lpTo, t + dur);
      g.connect(f); out = f;
    }
    o.connect(g); out.connect(sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function ping(freq, delay, gain, dur, type){
    tone({ freq:freq, type:type || 'sine', dur:dur || 0.16, gain:gain == null ? 0.05 : gain, delay:delay || 0 });
  }
  function noise(opt){
    var c = gate(); if(!c || !sfxBus || !noiseBuf) return;
    var t = now() + (opt.delay || 0);
    var dur = Math.max(0.02, opt.dur || 0.08);
    var src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = noiseBuf;
    f.type = opt.filter || 'bandpass';
    f.frequency.setValueAtTime(opt.freq || 1200, t);
    if(opt.to) f.frequency.exponentialRampToValueAtTime(Math.max(60, opt.to), t + dur);
    f.Q.value = opt.q == null ? 1.2 : opt.q;
    var peak = opt.gain == null ? 0.04 : opt.gain;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(sfxBus);
    src.start(t); src.stop(t + dur + 0.03);
  }
  /* 음계 이름 → 주파수 */
  var STEP = { C:0, 'C#':1, D:2, 'D#':3, E:4, F:5, 'F#':6, G:7, 'G#':8, A:9, 'A#':10, B:11 };
  function hz(name, oct){
    if(typeof name === 'number') return name;
    var m = /^([A-G]#?)(-?\d)?$/.exec(String(name));
    if(!m) return 440;
    var o = m[2] != null ? parseInt(m[2], 10) : (oct == null ? 4 : oct);
    return 440 * Math.pow(2, (STEP[m[1]] + (o + 1) * 12 - 69) / 12);
  }
  /* 맑은 종소리 — 배음 여러 개를 한 번에 */
  var CHIME = [[1, .05, 1.0], [2.01, .026, .78], [3.02, .016, .58], [4.18, .011, .44], [5.46, .007, .34]];
  function chime(freq, delay, boost){
    var k = boost || 1;
    for(var i=0;i<CHIME.length;i++){
      tone({ freq:freq * CHIME[i][0], type:'sine', dur:CHIME[i][2] * 1.05,
             gain:CHIME[i][1] * k, delay:(delay || 0) + i * 0.004, attack:0.005 });
    }
  }
  /* 오르골/마림바 한 음 — 부드러운 어택과 긴 배출 */
  function box(freq, delay, gain, dur, type){
    tone({ freq:freq, type:type || 'triangle', dur:dur || 0.55, gain:gain == null ? 0.05 : gain,
           delay:delay || 0, attack:0.006 });
    tone({ freq:freq * 2.002, type:'sine', dur:(dur || 0.55) * 0.55,
           gain:(gain == null ? 0.05 : gain) * 0.36, delay:(delay || 0) + 0.004, attack:0.004 });
  }

  /* ---------- 효과음 ---------- */
  function sfx(name, opt){
    opt = opt || {};
    if(!gate()) return;
    var d = opt.delay || 0;
    switch(name){
      /* 크레인 */
      case 'motor': motorStart(); break;
      case 'motorStop': motorStop(); break;
      case 'grab':                                   /* 인형을 잡는 순간 — 경쾌한 딱 */
        noise({ freq:2600, filter:'highpass', dur:0.035, gain:0.055, q:0.8, delay:d });
        tone({ freq:1150, to:640, type:'sine', dur:0.07, gain:0.06, delay:d });
        break;
      case 'clawMiss':                               /* 빈 집게 — 아주 작은 딸깍 */
        noise({ freq:1800, filter:'highpass', dur:0.028, gain:0.022, delay:d });
        tone({ freq:520, to:420, type:'triangle', dur:0.06, gain:0.018, delay:d });
        break;
      case 'chute':                                  /* 출구로 떨어질 때 — 폭신한 퐁 */
      case 'pong':
        tone({ freq:430, to:150, type:'sine', dur:0.26, gain:0.085, delay:d, glide:0.75, attack:0.012 });
        tone({ freq:160, to:96, type:'triangle', dur:0.30, gain:0.035, delay:d, glide:0.9 });
        noise({ freq:520, to:200, filter:'lowpass', dur:0.12, gain:0.02, delay:d });
        break;
      /* 우연한 만남 — 마이룸 문 두드리는 소리 (똑똑 2번) */
      case 'knock':
        for(var k = 0; k < 2; k++){
          var kd = d + k * 0.16;
          tone({ freq:210, to:120, type:'triangle', dur:0.075, gain:0.075, delay:kd, glide:0.7 });
          noise({ freq:520, to:180, filter:'lowpass', dur:0.055, gain:0.055, q:0.9, delay:kd });
          noise({ freq:1400, filter:'bandpass', dur:0.02, gain:0.015, q:1.5, delay:kd });
        }
        break;
      /* 푸쉬 */
      case 'rod':                                    /* 막대가 뻗는 소리 (빗맞아도 이것만) */
        noise({ freq:700, to:2100, filter:'bandpass', dur:0.15, gain:0.05, q:1.1, delay:d });
        tone({ freq:210, to:150, type:'triangle', dur:0.14, gain:0.024, delay:d });
        break;
      case 'tok':                                    /* 막대가 인형에 닿음 */
        tone({ freq:640, to:560, type:'triangle', dur:0.075, gain:0.062, delay:d });
        noise({ freq:1500, filter:'bandpass', dur:0.045, gain:0.03, q:2.2, delay:d });
        break;
      case 'tuk':                                    /* 턱·가장자리에 걸림 — 더 낮고 둔탁하게 */
        tone({ freq:190, to:118, type:'triangle', dur:0.15, gain:0.075, delay:d, glide:0.7 });
        noise({ freq:380, to:180, filter:'lowpass', dur:0.10, gain:0.035, delay:d });
        break;
      /* 광산 — 칸 종류별 타격음 (js/mine.js 가 칸에 따라 골라 부른다) */
      case 'digDirt':                                /* 흙 — 짧고 둔탁한 툭 */
        noise({ freq:820, to:240, filter:'lowpass', dur:0.085, gain:0.05, q:0.8, delay:d });
        tone({ freq:150, to:96, type:'sine', dur:0.10, gain:0.055, delay:d, glide:0.9 });
        break;
      case 'digStone':                               /* 돌 — 단단하게 딱 */
        noise({ freq:1500, to:520, filter:'bandpass', dur:0.07, gain:0.045, q:1.6, delay:d });
        tone({ freq:230, to:132, type:'triangle', dur:0.10, gain:0.06, delay:d, glide:0.8 });
        break;
      case 'digRock':                                /* 암석·용암 — 묵직한 쿵 */
        tone({ freq:104, to:58, type:'sine', dur:0.17, gain:0.075, delay:d, glide:0.7 });
        noise({ freq:420, to:150, filter:'lowpass', dur:0.14, gain:0.045, q:0.9, delay:d });
        break;
      case 'digGem':                                 /* 보석 — 경쾌한 팅! */
        chime(hz('E6'), d, 0.9);
        chime(hz('B6'), d + 0.055, 0.45);
        noise({ freq:5200, filter:'highpass', dur:0.05, gain:0.016, delay:d });
        break;
      case 'digRainbow':                             /* 무지개 원석 — 반짝 오르는 세 음 */
        chime(hz('G6'), d, 0.7);
        chime(hz('C7'), d + 0.06, 0.5);
        chime(hz('E7'), d + 0.12, 0.3);
        break;
      case 'digRelic':                               /* 유물·수상한 알 — 작은 팡파르 */
        box(hz('G5'), d, 0.05, 0.4);
        box(hz('C6'), d + 0.09, 0.05, 0.45);
        chime(hz('G6'), d + 0.20, 0.55);
        break;
      case 'digBomb':                                /* 폭탄·균열 — 펑 */
        noise({ freq:1600, to:120, filter:'lowpass', dur:0.24, gain:0.085, q:0.7, delay:d });
        tone({ freq:180, to:48, type:'sine', dur:0.30, gain:0.08, delay:d, glide:0.6 });
        break;
      case 'digHeal':                                /* 버섯·에너지 결정 — 포근한 회복 */
        tone({ freq:440, to:700, type:'sine', dur:0.18, gain:0.045, delay:d, glide:1 });
        tone({ freq:880, to:1180, type:'sine', dur:0.12, gain:0.02, delay:d + 0.02 });
        break;
      case 'digChest':                               /* 보물상자 — 나무 딱 + 종 */
        tone({ freq:300, to:196, type:'triangle', dur:0.09, gain:0.05, delay:d });
        noise({ freq:900, filter:'bandpass', dur:0.05, gain:0.035, q:2, delay:d });
        chime(hz('G6'), d + 0.07, 0.5);
        break;
      case 'digBoost':                               /* 모래시계·자석 — 짧은 반짝 */
        box(hz('A5'), d, 0.04, 0.3, 'sine');
        chime(hz('E6'), d + 0.06, 0.4);
        break;
      /* 재능 컷인 — 슝- 하고 지나가는 스피드 + 묵직한 타격 + 반짝 */
      case 'skillCut':
        (function(){
          var k = opt.k == null ? 0 : Math.max(0, Math.min(11, opt.k));
          var scale = ['C6','D6','E6','G6','A6'];
          noise({ freq:300, to:4600, filter:'bandpass', dur:0.21, gain:0.05, q:0.9, delay:d });
          tone({ freq:172, to:54, type:'sine', dur:0.26, gain:0.085, delay:d + 0.03, glide:0.6 });
          noise({ freq:1100, to:180, filter:'lowpass', dur:0.13, gain:0.045, q:0.8, delay:d + 0.03 });
          box(hz(scale[k % 5]), d + 0.13, 0.05, 0.45, 'triangle');
          chime(hz(scale[(k + 2) % 5]), d + 0.21, 0.55);
        })();
        break;
      case 'mineSettle':                             /* 탐험 정산 — 성취감 있는 팡파르 */
        (function(){
          var arp = ['C5','E5','G5','C6'];
          for(var i=0;i<arp.length;i++) box(hz(arp[i]), d + i * 0.09, 0.05, 0.55, 'triangle');
          chime(hz('E6'), d + 0.40, 0.6);
          chime(hz('G6'), d + 0.50, 0.4);
          tone({ freq:hz('C4'), type:'sine', dur:1.0, gain:0.028, delay:d + 0.05, attack:0.1 });
        })();
        break;
      /* 타이밍 바 판정 — 일반 / 성공 / 대성공 */
      case 'timingMiss':                             /* 일반 — 짧고 무던 툭 */
        tone({ freq:300, to:240, type:'triangle', dur:0.09, gain:0.03, delay:d });
        noise({ freq:900, filter:'lowpass', dur:0.05, gain:0.02, delay:d });
        break;
      case 'timingGood':                             /* 성공 — 맑은 두 음 */
        chime(hz('G6'), d, 0.65);
        chime(hz('C7'), d + 0.07, 0.45);
        break;
      case 'timingGreat':                            /* 대성공 — 금빛 팡파르 */
        (function(){
          var arp = ['C6','E6','G6','C7'];
          for(var i=0;i<arp.length;i++) box(hz(arp[i]), d + i * 0.055, 0.055, 0.5, 'triangle');
          chime(hz('E7'), d + 0.24, 0.7);
          chime(hz('G7'), d + 0.32, 0.5);
          noise({ freq:5200, filter:'highpass', dur:0.16, gain:0.02, delay:d + 0.02 });
          tone({ freq:96, to:52, type:'sine', dur:0.34, gain:0.075, delay:d, glide:0.7 });
        })();
        break;
      /* 인형 각성 — 성공은 반짝 오르는 팡파르, 실패는 내려앉는 두 음 */
      case 'awaken':
        (function(){
          var arp = ['G5','B5','D6','G6','B6'];
          for(var i=0;i<arp.length;i++) box(hz(arp[i]), d + i * 0.075, 0.05, 0.6, 'triangle');
          chime(hz('D7'), d + 0.44, 0.7);
          chime(hz('G7'), d + 0.54, 0.45);
          noise({ freq:2400, to:6200, filter:'bandpass', dur:0.5, gain:0.03, q:0.9, delay:d + 0.06 });
          tone({ freq:hz('G3'), type:'sine', dur:1.2, gain:0.03, delay:d + 0.02, attack:0.12 });
        })();
        break;
      case 'awakenFail':
        tone({ freq:392, to:330, type:'triangle', dur:0.26, gain:0.045, delay:d, glide:0.9 });
        tone({ freq:262, to:196, type:'sine', dur:0.42, gain:0.05, delay:d + 0.18, glide:0.85 });
        noise({ freq:600, to:220, filter:'lowpass', dur:0.3, gain:0.022, delay:d + 0.04 });
        break;
      /* 알까기 */
      case 'sling':                                  /* 고무줄을 놓는 순간 — 팡 */
        (function(){
          var k = opt.g == null ? 1 : Math.max(.4, Math.min(1.3, opt.g));
          noise({ freq:520, to:2600, filter:'bandpass', dur:0.16, gain:0.072*k, q:0.85, delay:d });
          tone({ freq:168, to:64, type:'sine', dur:0.19, gain:0.075*k, delay:d, glide:0.55 });
          tone({ freq:940, to:320, type:'triangle', dur:0.10, gain:0.030*k, delay:d });
        })();
        break;
      case 'bump':                                   /* 인형끼리 부딪힘 — 포근한 툭 */
        (function(){
          var k = opt.g == null ? 1 : Math.max(.35, Math.min(1.2, opt.g));
          tone({ freq:320, to:190, type:'sine', dur:0.12, gain:0.052*k, delay:d, glide:0.8 });
          noise({ freq:900, filter:'bandpass', dur:0.05, gain:0.024*k, q:1.5, delay:d });
        })();
        break;
      case 'wall':                                   /* 벽·바닥에 부딪힘 — 낮은 툭 */
        (function(){
          var k = opt.g == null ? 1 : Math.max(.3, Math.min(1.1, opt.g));
          tone({ freq:232, to:132, type:'sine', dur:0.13, gain:0.048*k, delay:d, glide:0.7 });
          noise({ freq:300, to:170, filter:'lowpass', dur:0.09, gain:0.030*k, delay:d });
        })();
        break;
      /* 획득 */
      case 'gotCommon':                              /* ★·★★ — 짧은 두 음 */
        box(hz('E6'), d, 0.055, 0.34);
        box(hz('G6'), d + 0.105, 0.048, 0.42);
        break;
      case 'gotRare':                                /* ★★★ — 맑은 종소리 */
        chime(hz('E6'), d, 1);
        chime(hz('B6'), d + 0.10, 0.55);
        break;
      case 'gotSecret':                              /* ★★★★ — 한 박자 쉬고 작은 팡파르 */
        (function(){
          var arp = ['C5','E5','G5','C6','E6'];
          for(var i=0;i<arp.length;i++){
            box(hz(arp[i]), d + 0.20 + i * 0.085, 0.05, 0.5, 'triangle');
          }
          chime(hz('G6'), d + 0.60, 0.7);
          chime(hz('C7'), d + 0.72, 0.45);
          tone({ freq:hz('C4'), type:'sine', dur:0.9, gain:0.03, delay:d + 0.20, attack:0.08 });
        })();
        break;
      /* 🍽️ 접시 분류 스와이프 — 통마다 다른 소리 (js/dish.js, DishSwipe1) */
      case 'dishWash':                               /* ← 설거지통 — 보글 퐁당 */
        tone({ freq:360, to:150, type:'sine', dur:0.20, gain:0.07, delay:d, glide:0.7, attack:0.012 });
        tone({ freq:560, to:300, type:'sine', dur:0.10, gain:0.03, delay:d + 0.03 });
        noise({ freq:900, to:380, filter:'lowpass', dur:0.14, gain:0.026, q:0.8, delay:d + 0.01 });
        tone({ freq:640, to:880, type:'sine', dur:0.07, gain:0.024, delay:d + 0.09, attack:0.006 });
        break;
      case 'dishRack':                               /* → 건조대 — 맑은 두 음 */
        chime(hz('G6'), d, 0.8);
        chime(hz('C7'), d + 0.065, 0.55);
        noise({ freq:5200, filter:'highpass', dur:0.045, gain:0.012, delay:d });
        break;
      case 'dishTrash':                              /* ↓ 쓰레기통 — 작고 조용한 와장창(도자기 톡) */
        noise({ freq:1800, to:420, filter:'lowpass', dur:0.15, gain:0.022, q:0.9, delay:d });
        tone({ freq:210, to:120, type:'triangle', dur:0.09, gain:0.03, delay:d, glide:0.8 });
        (function(){
          var tinks = [[2500,2000,0.010],[2050,1650,0.045],[1700,1320,0.085],[1420,1080,0.125]];
          for(var ti=0;ti<tinks.length;ti++){
            tone({ freq:tinks[ti][0], to:tinks[ti][1], type:'sine', dur:0.055, gain:0.019 - ti*0.002,
                   delay:d + tinks[ti][2], attack:0.004 });
          }
        })();
        break;
      case 'dishVip':                                /* ↑ VIP 찬장 — 반짝 오르는 아르페지오 */
        (function(){
          var arp = ['C6','E6','G6','C7'];
          for(var vi=0;vi<arp.length;vi++) box(hz(arp[vi]), d + vi * 0.06, 0.05, 0.5, 'triangle');
          chime(hz('E7'), d + 0.26, 0.65);
          chime(hz('G7'), d + 0.34, 0.42);
          noise({ freq:3000, to:6400, filter:'bandpass', dur:0.36, gain:0.022, q:0.9, delay:d + 0.04 });
        })();
        break;
      case 'dishMiss':                               /* 실수 — 낮고 둔탁한 툭 */
        tone({ freq:190, to:110, type:'triangle', dur:0.16, gain:0.055, delay:d, glide:0.75 });
        noise({ freq:520, to:220, filter:'lowpass', dur:0.10, gain:0.03, q:0.9, delay:d });
        break;
      /* 기타 */
      case 'win':                                    /* 호환 — 작은 차임 */
        box(hz('G5'), d, 0.045, 0.3);
        chime(hz('C6'), d + 0.09, 0.6);
        break;
      case 'drop':                                   /* 호환 — 가구 배치 등 가벼운 퐁 */
        tone({ freq:380, to:170, type:'sine', dur:0.17, gain:0.05, delay:d, glide:0.8 });
        break;
      case 'slip':                                   /* 놓침 — 조용히 내려앉는 두 음 */
        box(hz('A4'), d, 0.035, 0.3, 'sine');
        box(hz('F4'), d + 0.12, 0.03, 0.36, 'sine');
        break;
      case 'tap':
        tone({ freq:1180, type:'sine', dur:0.045, gain:0.022, delay:d, attack:0.004 });
        break;
      case 'tab':                                    /* 하단 탭 — 말랑하게 톡 튀는 두 음 */
        tone({ freq:hz('E5'), to:hz('A5'), type:'triangle', dur:0.09, gain:0.04, delay:d, attack:0.004, glide:0.6 });
        tone({ freq:hz('E6'), type:'sine', dur:0.12, gain:0.018, delay:d + 0.05, attack:0.004 });
        break;
      case 'ticket':
        tone({ freq:900, type:'square', dur:0.07, gain:0.018, delay:d });
        tone({ freq:1240, type:'square', dur:0.09, gain:0.015, delay:d + 0.07 });
        break;
      case 'tension': setTension(opt.power || 0); break;
      default: break;
    }
  }

  /* ---------- 크레인 모터 (내려가는 동안만) ---------- */
  function motorStart(){
    var c = gate(); if(!c) return;
    motorStop(0.05);
    try {
      var t = now();
      var o1 = c.createOscillator(), o2 = c.createOscillator();
      var lfo = c.createOscillator(), lfoGain = c.createGain();
      var f = c.createBiquadFilter(), g = c.createGain();
      o1.type = 'sawtooth'; o1.frequency.value = 58;
      o2.type = 'triangle'; o2.frequency.value = 92;
      lfo.type = 'sine'; lfo.frequency.value = 23;
      lfoGain.gain.value = 6;                    /* 살짝 흔들리는 톱니 결 */
      lfo.connect(lfoGain); lfoGain.connect(o1.frequency);
      f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 0.9;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.034, t + 0.06);
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(sfxBus);
      o1.start(t); o2.start(t); lfo.start(t);
      motor = { o1:o1, o2:o2, lfo:lfo, g:g };
    } catch(e){ motor = null; }
  }
  function motorStop(fade){
    var m = motor; if(!m) return;
    motor = null;
    try {
      var t = now(), d = fade == null ? 0.12 : fade;
      m.g.gain.cancelScheduledValues(t);
      m.g.gain.setValueAtTime(Math.max(0.0001, m.g.gain.value), t);
      m.g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      m.o1.stop(t + d + 0.02); m.o2.stop(t + d + 0.02); m.lfo.stop(t + d + 0.02);
    } catch(e){}
  }

  /* ---------- 푸쉬 장력음 (당길수록 살짝 올라간다) ---------- */
  function setTension(power){
    var p = Math.max(0, Math.min(1, power || 0));
    if(p < 0.04){ tensionStop(); return; }
    var c = gate(); if(!c) return;
    var t = now();
    if(!tension){
      try {
        var o = c.createOscillator(), sub = c.createOscillator();
        var vib = c.createOscillator(), vibGain = c.createGain();
        var f = c.createBiquadFilter(), g = c.createGain();
        o.type = 'triangle'; sub.type = 'sine'; sub.frequency.value = 55;
        vib.type = 'sine'; vib.frequency.value = 5.6; vibGain.gain.value = 3.2;
        vib.connect(vibGain); vibGain.connect(o.frequency);
        f.type = 'lowpass'; f.frequency.value = 1100; f.Q.value = 1.4;
        g.gain.setValueAtTime(0.0001, t);
        o.connect(f); sub.connect(f); f.connect(g); g.connect(sfxBus);
        o.start(t); sub.start(t); vib.start(t);
        tension = { o:o, sub:sub, vib:vib, g:g, power:-1 };
      } catch(e){ tension = null; return; }
    }
    try {
      var base = 104 + 128 * p;
      tension.o.frequency.setTargetAtTime(base, t, 0.045);
      tension.sub.frequency.setTargetAtTime(55 + 22 * p, t, 0.08);
      var level = 0.010 + 0.014 * p;
      tension.g.gain.setTargetAtTime(level, t, 0.05);
      tension.power = p;
    } catch(e){}
  }
  function tensionStop(fade){
    var n = tension; if(!n) return;
    tension = null;
    try {
      var t = now(), d = fade == null ? 0.10 : fade;
      n.g.gain.cancelScheduledValues(t);
      n.g.gain.setValueAtTime(Math.max(0.0001, n.g.gain.value), t);
      n.g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      n.o.stop(t + d + 0.02); n.sub.stop(t + d + 0.02); n.vib.stop(t + d + 0.02);
    } catch(e){}
  }

  /* =========================================================
     배경음악 — 녹음 파일 두 곡을 화면에 따라 바꿔 튼다
       · 마을·마이룸·뽑기방·공방·정원 … assets/audio/bgm-orgel.mp3 (오르골)
       · 새싹 광산(#screen-mine)      … assets/audio/bgm-mine.mp3 (광산)
     · 곡마다 <audio loop> 요소 하나와 페이드용 GainNode 를 두고, 둘 다
       bgmBus(전체 배경음악 볼륨)에 물린다. 화면을 옮기면 두 곡을
       짧게 크로스페이드한다(bgmBus 는 그대로라 덕킹·음소거가 함께 걸린다).
     · 곡 요소를 만들 수 없으면 요소 볼륨으로 대신한다.
     · 모바일 자동재생 정책: 첫 제스처(unlock) 전에는 만들지도 재생하지도 않는다.
     ========================================================= */
  var BGM_TRACKS = {                 /* 이름 → 파일. 한 곡을 여러 화면이 같이 쓴다 */
    orgel: 'assets/audio/bgm-orgel.mp3',
    mine:  'assets/audio/bgm-mine.mp3'
  };
  var SCENE_TRACK = { town:'orgel', room:'orgel', push:'orgel', mine:'mine' };
  var BG_ON_LEVEL = 0.52;          /* 평소 배경음악 볼륨 */
  var BG_DUCK_LEVEL = 0.20;        /* NPC 대사가 나오는 동안 */
  var BG_XFADE = 0.9;              /* 화면 전환 크로스페이드(초) */
  var scene = 'town', curTrack = 'orgel', bgmStopTimer = null;
  var ducked = false, bgmOut = 0;
  var tracks = {};                 /* 이름 → { el, gain, routed, mix, stopTimer } */

  function bgmTarget(){ return ducked ? BG_DUCK_LEVEL : BG_ON_LEVEL; }
  function slotOf(name){ return tracks[name] || null; }
  function activeSlot(){ return slotOf(curTrack); }

  /* 곡 요소를 한 번만 만들고, 가능하면 곡 전용 GainNode 를 거쳐 bgmBus 에 물린다.
     물리면 볼륨·페이드·덕킹·음소거가 효과음과 같은 마스터 게인을 타므로
     iOS 처럼 element.volume 을 무시하는 브라우저에서도 똑같이 동작한다. */
  function trackSlot(name){
    if(tracks[name]) return tracks[name];
    var url = BGM_TRACKS[name];
    if(!url) return null;
    var el;
    try { el = new Audio(); } catch(e){ return null; }
    el.loop = true;
    el.preload = 'auto';
    try { el.setAttribute('playsinline', ''); } catch(e){}
    try { el.src = url; } catch(e){ return null; }
    var slot = { el:el, gain:null, routed:false, mix:0, stopTimer:null };
    if(ctx && bgmBus){
      try {
        var src = ctx.createMediaElementSource(el);
        var g = ctx.createGain();
        g.gain.value = 0.0001;
        src.connect(g); g.connect(bgmBus);
        slot.gain = g; slot.routed = true;
      } catch(e){ slot.routed = false; }
    }
    if(!slot.routed){ try { el.volume = 0; } catch(e){} }
    tracks[name] = slot;
    return slot;
  }

  /* 곡 하나의 비중(mix 0~1)을 페이드한다. 0 이 되면 잠시 뒤 요소를 멈춘다.
     두 곡을 맞바꿀 때는 equal-power(cos/sin) 곡선을 쓴다 — 서로 다른 곡을 겹칠 때
     합쳐진 소리 크기가 일정하게 유지되어, 전환 중에 소리가 꺼졌다 켜지는 느낌이 없다. */
  function setTrackMix(name, mix, fade){
    var s = trackSlot(name); if(!s) return;
    var v = Math.max(0, Math.min(1, mix));
    var f = fade == null ? BG_XFADE : fade;
    var from = s.mix;
    s.mix = v;
    if(v > 0.001 && s.stopTimer){ clearTimeout(s.stopTimer); s.stopTimer = null; }
    if(s.routed && s.gain){
      try {
        var t = now(), g = s.gain.gain;
        g.cancelScheduledValues(t);
        g.setValueAtTime(from, t);
        var N = 16, curve = new Float32Array(N);
        for(var i = 0; i < N; i++){
          var x = i / (N - 1) * Math.PI / 2;
          curve[i] = from * Math.cos(x) + v * Math.sin(x);
        }
        g.setValueCurveAtTime(curve, t, Math.max(0.02, f));
      } catch(e){}
    } else {
      /* 비라우팅 폴백: element.volume 은 1.0 을 넘을 수 없어 잘라 쓴다 */
      try { s.el.volume = Math.max(0, Math.min(1, v * bgmOut * volGain('bgm'))); } catch(e){}
    }
    if(v <= 0.001 && !s.el.paused){
      if(s.stopTimer) clearTimeout(s.stopTimer);
      s.stopTimer = setTimeout(function(){
        s.stopTimer = null;
        try { if(s.mix <= 0.001) s.el.pause(); } catch(e){}
      }, f * 1000 + 120);
    }
  }

  /* 배경음악 버스의 실제 게인 — 기본 레벨(0.52/0.20) × 채널 배율(0 ~ 2.0).
     웹오디오 GainNode 는 1.0 을 넘는 값도 그대로 통과시키므로 100(2.0×)까지 부스트된다.
     0 은 exponentialRamp 가 닿지 못하는 0.0001 바닥값으로 두어 사실상 무음. */
  function bgmBusGainFor(level){
    if(level <= 0.0005) return 0.0001;
    return Math.max(0.0001, Math.min(4, level * volGain('bgm')));
  }

  /* 전체 배경음악 볼륨(bgmBus) — 평소 0.52 · 덕킹 0.20 · 끔/음소거 0 (× bgm 채널 배율) */
  function setBgmOutput(level, fade){
    bgmOut = level <= 0.0005 ? 0 : Math.min(1, level);
    var v = bgmBusGainFor(level);
    var f = fade == null ? 0.35 : fade;
    if(bgmBus && ctx){
      try {
        var t = now();
        var cur = Math.max(0.0001, bgmBus.gain.value);
        bgmBus.gain.cancelScheduledValues(t);
        bgmBus.gain.setValueAtTime(cur, t);
        bgmBus.gain.exponentialRampToValueAtTime(v, t + f);
      } catch(e){}
    }
    /* 물리지 못한 곡은 요소 볼륨으로 같은 레벨을 만든다 */
    for(var k in tracks){
      var s = tracks[k];
      if(!s || s.routed || !s.el) continue;
      try { s.el.volume = Math.max(0, Math.min(1, s.mix * bgmOut * volGain('bgm'))); } catch(e){}
    }
  }

  /* 다음에 들어갈 곡을 미리 받아 둔다 — 광산에 들어가자마자 소리가 나도록 */
  function warmTrack(name){
    if(!BGM_TRACKS[name] || !ctx) return;
    var s = trackSlot(name);
    if(!s) return;
    try { if(s.el.readyState === 0) s.el.load(); } catch(e){}
  }
  /* 첫 곡이 시작된 뒤(1.5초)에 미리 받기 시작해 처음 로딩과 겹치지 않게 한다 */
  var warmTimer = null, warmed = {};
  function warmLater(name, ms){
    if(!BGM_TRACKS[name] || !ctx || warmed[name] || warmTimer) return;
    warmTimer = setTimeout(function(){
      warmTimer = null;
      warmed[name] = true;
      warmTrack(name);
    }, ms == null ? 1500 : ms);
  }

  function startBgm(){
    if(!bgmOn || !enabled) return;
    if(!unlocked) return;                 /* 첫 제스처 전에는 시도하지 않는다 */
    var c = ensure(); if(!c) return;
    if(c.state !== 'running'){ try { c.resume(); } catch(e){} }
    var name = curTrack;
    var s = trackSlot(name); if(!s) return;
    if(bgmStopTimer){ clearTimeout(bgmStopTimer); bgmStopTimer = null; }
    if(s.el.paused || Math.abs(bgmOut - bgmTarget()) > 0.01) setBgmOutput(bgmTarget(), 0.6);
    if(s.mix < 0.999) setTrackMix(name, 1, 0.6);
    if(scene === 'room') warmLater('mine', 1500);
    if(document.hidden) return;            /* 탭이 가려져 있으면 곡만 준비하고 기다린다 */
    if(!s.el.paused) return;
    try {
      var p = s.el.play();
      if(p && typeof p.then === 'function'){
        p.then(function(){
          /* 차단됐다가 풀린 경우 — 그 사이 꺼졌거나 다른 곡으로 바뀌었으면 다시 멈춘다 */
          if(!bgmOn || !enabled || curTrack !== name) setTrackMix(name, 0, 0.25);
        }, function(){
          /* 자동재생 차단 — 다음 제스처·화면 전환에서 다시 시도한다 */
          setBgmOutput(0, 0.05);
        });
      }
    } catch(e){}
  }

  function stopBgm(fade){
    if(bgmStopTimer){ clearTimeout(bgmStopTimer); bgmStopTimer = null; }
    var d = fade == null ? 0.4 : fade;
    setBgmOutput(0, d);
    /* 페이드가 끝난 뒤 실제로 멈춘다. 그 사이 다시 켜지면 멈추지 않는다. */
    bgmStopTimer = setTimeout(function(){
      bgmStopTimer = null;
      if(bgmOn && enabled && !document.hidden) return;
      for(var k in tracks){
        var s = tracks[k];
        if(!s || !s.el) continue;
        try { s.el.pause(); } catch(e){}
      }
    }, d * 1000 + 80);
  }

  /* 화면이 바뀌면 그 화면의 곡으로 크로스페이드한다.
     음악이 꺼져 있거나 첫 제스처 전이면 어느 곡인지만 기억해 두고,
     다시 켜지거나 처음 열릴 때 그 곡으로 시작한다. */
  function switchTrack(name, fade){
    if(!BGM_TRACKS[name]) name = 'orgel';
    var prev = curTrack;
    curTrack = name;
    if(prev === name) return;
    if(!bgmOn || !enabled || !unlocked) return;
    var c = ensure(); if(!c) return;
    if(c.state !== 'running'){ try { c.resume(); } catch(e){} }
    var s = trackSlot(name); if(!s) return;
    var f = fade == null ? BG_XFADE : fade;
    if(bgmStopTimer){ clearTimeout(bgmStopTimer); bgmStopTimer = null; }
    if(Math.abs(bgmOut - bgmTarget()) > 0.01) setBgmOutput(bgmTarget(), 0.4);
    /* 새 곡이 실제로 울리기 시작한 뒤에 바꾼다 — 먼저 예전 곡을 줄여 버리면
       받아 오는 동안 소리가 비는 일이 생긴다. */
    var swapped = false;
    function swap(){
      if(swapped) return;
      swapped = true;
      if(curTrack !== name){ setTrackMix(name, 0, 0.2); return; }  /* 그 사이 다른 곡으로 또 바뀜 */
      setTrackMix(name, 1, f);            /* 새 곡 페이드 인 */
      if(prev) setTrackMix(prev, 0, f);   /* 예전 곡은 같은 길이로 빠진다 */
    }
    var cap = setTimeout(swap, 2500);
    try {
      var p = s.el.play();
      if(p && typeof p.then === 'function'){
        p.then(function(){ clearTimeout(cap); swap(); },
               function(){ clearTimeout(cap); if(curTrack === name) setBgmOutput(0, 0.05); });
      } else { clearTimeout(cap); swap(); }
    } catch(e){ clearTimeout(cap); swap(); }
  }

  function setScene(name){
    scene = SCENE_TRACK[name] ? name : 'town';
    var want = SCENE_TRACK[scene];
    if(want !== curTrack) switchTrack(want);
    /* 마이룸(광산 입구)에서는 광산 곡을 미리 받아 둔다 */
    if(bgmOn && enabled && unlocked && scene === 'room') warmLater('mine', 1500);
  }

  /* NPC 대사(js/voice.js)가 시작·종료될 때 부른다 — 배경음악을 살짝 낮춘다.
     곡이 무엇이든 bgmBus(전체 배경음악 볼륨) 하나를 낮추므로 두 곡 모두 같이 덕킹된다. */
  function setDuck(on){
    on = !!on;
    if(ducked === on) return;
    ducked = on;
    if(bgmOut > 0) setBgmOutput(bgmTarget(), on ? 0.18 : 0.5);
  }

  /* ---------- 전체 설정 ---------- */
  function applyMaster(){
    if(!master) return;
    try { master.gain.setTargetAtTime(enabled ? masterLevel : 0.0001, now(), 0.05); } catch(e){}
  }
  function setMaster(v){
    enabled = !!v;
    applyMaster();
    if(enabled){ if(bgmOn) startBgm(); }
    else { tensionStop(0.05); motorStop(0.05); stopBgm(0.25); }
  }
  function setBgm(v){
    bgmOn = !!v;
    if(bgmOn && enabled) startBgm();
    else stopBgm(0.3);
  }
  function init(opt){
    opt = opt || {};
    if(typeof opt.master === 'boolean') enabled = opt.master;
    if(typeof opt.bgm === 'boolean') bgmOn = opt.bgm;
    if(ctx){ applyMaster(); applySfxGain(); applyBgmGain(); if(bgmOn && enabled) startBgm(); }
  }

  /* 채널 볼륨을 지금 소리에 바로 반영 */
  function applySfxGain(){
    if(!sfxBus || !ctx) return;
    try { sfxBus.gain.setTargetAtTime(sfxLevel * volGain('sfx'), now(), 0.02); } catch(e){}
  }
  function applyBgmGain(){
    if(!bgmBus || !ctx || bgmOut <= 0) return;
    try {
      var t = now();
      var cur = Math.max(0.0001, bgmBus.gain.value);
      bgmBus.gain.cancelScheduledValues(t);
      bgmBus.gain.setValueAtTime(cur, t);
      bgmBus.gain.exponentialRampToValueAtTime(bgmBusGainFor(bgmOut), t + 0.06);
    } catch(e){}
    for(var k in tracks){
      var s = tracks[k];
      if(!s || s.routed || !s.el) continue;
      try { s.el.volume = Math.max(0, Math.min(1, s.mix * bgmOut * volGain('bgm'))); } catch(e){}
    }
  }
  function emitVolume(ch, v){
    var detail = { channel: ch, value: v, volumes: getVolumes() };
    try {
      if(typeof window.dispatchEvent === 'function' && typeof window.CustomEvent === 'function'){
        window.dispatchEvent(new window.CustomEvent('claw:volume', { detail: detail }));
      }
    } catch(e){}
  }
  function setVolume(ch, val){
    if(VOL_CHANNELS.indexOf(ch) < 0) return false;
    var v = sanitizeVol(val);
    if(v == null) return volumes[ch];       /* NaN·빈 값은 무시하고 지금 값을 유지 */
    volumes[ch] = v;
    saveVolumes();
    if(ch === 'sfx') applySfxGain();
    else if(ch === 'bgm'){
      applyBgmGain();
      /* #btnBgm 이 꺼져 있어도 배경음악 슬라이더를 0보다 올리면 자동으로 켠다 */
      if(v > 0 && !bgmOn){ bgmOn = true; if(enabled) startBgm(); }
    }
    emitVolume(ch, v);
    return v;
  }

  /* 첫 사용자 제스처에서 오디오를 연다 (모바일 자동재생 정책) */
  ['pointerdown','touchstart','keydown','mousedown'].forEach(function(type){
    document.addEventListener(type, unlock, { capture:true, passive:true });
  });
  document.addEventListener('visibilitychange', function(){
    if(!ctx) return;
    if(document.hidden){ stopBgm(0.25); }
    else if(bgmOn && enabled){ try { ctx.resume(); } catch(e){} startBgm(); }
  });

  window.ClawAudio = {
    init: init, unlock: unlock, sfx: sfx,
    setMaster: setMaster, setBgm: setBgm, setScene: setScene,
    /* 특정 곡으로 직접 바꿀 때(화면과 상관없이) — setScene 이 화면 이름으로 이걸 부른다 */
    setTrack: function(name){ switchTrack(name); },
    setTension: setTension, motor: motorStart, motorStop: motorStop,
    chime: chime, box: box,
    duck: setDuck,                       /* js/voice.js 대사 재생 동안 BGM 낮추기 */
    /* SoundVol1 — 사운드 3채널 볼륨 (0 ~ 100, 기본 50) */
    getVolume: getVolume, getVolumes: getVolumes, setVolume: setVolume,
    volumeToGain: gainOfVol,
    /* js/voice.js 가 성우 <audio> 를 연결할 출력 노드 (리미터 → destination) */
    voiceInput: function(){ var c = ensure(); if(!c) return null; return limiter || c.destination; },
    get limiter(){ return limiter; },
    get enabled(){ return enabled; },
    get bgmEnabled(){ return bgmOn; },
    get state(){ return ctx ? ctx.state : 'none'; },
    get scene(){ return scene; },
    get track(){ return slotOf(curTrack) ? curTrack : null; },
    get bgmPlaying(){ var s = activeSlot(); return !!(s && !s.el.paused); },
    get bgmLevel(){ return bgmOut; },
    get bgmSrc(){ var s = activeSlot(); return s ? (s.el.currentSrc || s.el.src) : null; },
    /* 검수용 — 지금 화면의 <audio> 요소(loop·currentTime·readyState)와 곡 이름 */
    get bgmElement(){ var s = activeSlot(); return s ? s.el : null; },
    /* 검수용 — 곡 이름별 요소·비중(크로스페이드 확인) */
    trackElement: function(name){ var s = slotOf(name); return s ? s.el : null; },
    trackMix: function(name){ var s = slotOf(name); return s ? s.mix : null; },
    get bgmTracks(){ return Object.keys(tracks); },
    get ctx(){ return ctx; },
    /* 검수용 — 실제로 소리가 흐르는지 분석기로 재볼 수 있게 버스만 내준다 */
    get bus(){ return { master:master, sfx:sfxBus, bgm:bgmBus }; }
  };
})();
