/* 리나의 이사 안내. 보상은 기존 플레이 결과에서만 반영한다. */
(() => {
  'use strict';
  const { game, storage } = window.ClawTown;
  const certificate = 'citizen_certificate';
  const $ = (s) => document.querySelector(s);
  /* 지금 언어로 번역한다. refresh()가 120ms마다 문구를 다시 써 넣기 때문에, 한국어를
     그대로 넣고 I18n 관찰자에게 맡기면 영어 모드에서 번역 전 한국어가 잠깐씩 보인다. */
  const tr = (s) => (window.I18n ? I18n.t(s) : s);
  const tour = () => game.state.residentTour;
  const account = () => window.ClawCloud.account;
  const shifts = () => game.state.shiftsCompleted;
  const roomState = () => storage.get('myroom', {}) || {};
  const active = () =>
    !!(account() && tour()?.started && !tour().done && (tour().returning || !storage.get('townGuide:' + account().id, false)) &&
      /* feat/title-onboarding-v1 — 신규 유저의 임명장·리나 첫 인사가 끝나기 전에는 리나 투어를 비켜 둔다 */
      !(window.ClawOpening?.holdTour && window.ClawOpening.holdTour()));
  const free = () => active() && tour().step === 'pull' && !tour().first;
  const poses = {
    wave: 0,
    hug: 1,
    cheer: 2,
    point: 3,
    secret: 4,
    surprise: 5,
    praise: 6,
    sad: 7,
    proud: 8,
    excited: 2,
    success: 2,
  };
  // Each scene has a stable voice cue prefix and an action after its last line.
  const scenes = {
    arrival: [
      'toLobby',
      ['wave', '어? 처음 보는 얼굴이다! 혹시 오늘 우리 마을로 이사 온 사람이야? 반가워!'],
      ['cheer', '아직 마을에 대해 잘 모르지? 내가 구경시켜 줄게!'],
      ['point', '우리 마을에는 귀여운 인형이 아주 많아. 먼저 인형 뽑기방에 가 보자!'],
    ],
    lobby: [
      'pull',
      ['point', '짜잔! 여기는 내가 정말 좋아하는 인형 뽑기방이야!'],
      ['excited', '어떤 인형이 마음에 들어? 직접 뽑아 봐!'],
    ],
    miss1: ['pull', ['sad', '앗, 아깝다! 괜찮아. 다시 한번 해 보자!']],
    miss2: ['pull', ['cheer', '이번에는 꼭 성공할 수 있을 것 같은데? 내가 응원해 줄게!']],
    prize: [
      'toHome',
      ['success', '우와! 성공했다! 네 첫 번째 인형이네! 정말 귀엽다!'],
      ['point', '이 친구한테도 지낼 곳이 필요하겠지? 네 집으로 가 보자!'],
    ],
    house: [
      'partner',
      ['wave', '여기가 앞으로 네가 지낼 집이야!'],
      ['hug', '좋아하는 인형을 단짝으로 지정하면 집에서 함께 지낼 수 있어.'],
      ['point', '방금 뽑은 인형을 단짝으로 만들어 볼래?'],
    ],
    friends: [
      'toDiner',
      ['hug', '헤헤, 이제 집에 돌아오면 널 기다려 주는 친구가 있겠다!'],
      ['praise', '둘이 오래오래 사이좋게 지내야 해!'],
      ['cheer', '아직 보여 주고 싶은 곳이 잔뜩 남았어!'],
      ['point', '여기 있는 버튼을 누르면 언제든 마을로 나갈 수 있어.'],
      ['point', '이번에는 식당에 가 보자!'],
    ],
    diner: [
      'work',
      ['wave', '여기는 마을 식당이야! 맛있는 냄새가 나지?'],
      ['point', '여기서 일을 도와주면 돈을 받을 수 있어.'],
      ['excited', '그 돈으로 인형도 뽑고, 예쁜 가구도 살 수 있지!'],
      ['wave', '어떤 일인지 한번 해 보고 와! 기다리고 있을게!'],
    ],
    payday: [
      'toShop',
      ['praise', '다녀왔어? 고생했어!'],
      ['point', '열심히 일했으니까 이제 쇼핑하러 가 볼까?'],
    ],
    shop: [
      'buy',
      ['point', '여기는 우리 마을 상점이야. 집을 꾸밀 수 있는 예쁜 가구가 아주 많아!'],
      ['surprise', '참! 새로 이사 온 주민에게는 특별한 선물을 준대.'],
      ['proud', '클로타운 시민증이야! 처음 한 번은 무료로 받을 수 있으니까 꼭 챙겨!'],
    ],
    citizen: [
      'returnHome',
      ['proud', '우와! 이제 정말 우리 마을 주민이 된 것 같네!'],
      ['point', '시민증을 집에 예쁘게 장식해 두자!'],
    ],
    decor: [
      'place',
      ['point', '가구 꾸미기 메뉴를 열어 봐!'],
      ['cheer', '아까 받은 시민증을 찾아서 장식해 보자.'],
    ],
    furnished: [
      'toWell',
      ['proud', '잘 어울린다! 조금씩 네 집다운 모습이 되어 가는 것 같아.'],
      ['praise', '나중에는 더 예쁜 가구들로 가득 채워 보자!'],
      ['surprise', '아, 맞다! 마지막으로 꼭 알려 주고 싶은 게 있어!'],
      ['point', '아래 이벤트를 눌러 봐! 소원의 분수가 기다리고 있어.'],
    ],
    well: [
      'wish',
      ['point', '매일 이곳에서 소원을 빌면 작은 선물을 받을 수 있어!'],
      ['secret', '오늘은 어떤 소원을 빌 거야? 앗, 나한테는 말하면 안 돼!'],
      ['secret', '소원은 비밀로 해야 이루어진대!'],
    ],
    bye: [
      'done',
      ['hug', '쉿, 소원은 비밀이야! 네 소원, 꼭 이루어질 거야!'],
      ['wave', '이제 우리 마을이 조금 익숙해졌어?'],
      ['hug', '앞으로 좋아하는 인형도 잔뜩 만나고, 집도 예쁘게 꾸미면서 지내 봐!'],
      ['point', '나는 아빠가 운영하는 공방에 자주 있으니까 놀러 와!'],
      ['praise', '이제 우리 이웃이다! 내일도 같이 놀자!'],
      ['wave', '클로타운에 온 걸 진심으로 환영해!'],
    ],
  };

  function create() {
    return {
      started: true,
      workshopWelcome: true,
      run: Date.now(),
      revision: 0,
      step: 'arrival',
      line: 1,
      attempts: 0,
      first: null,
      partner: false,
      shifts: shifts(),
      worked: false,
      bought: false,
      placed: false,
      attended: false,
      done: false,
      skipped: false,
    };
  }
  // The old two-page town guide does not count as the playable tour.
  function introduceReturningPlayer() {
    if (!account()?.id || tour()?.started || tour()?.done) return;
    const state = create();
    state.returning = true;
    state.workshopWelcome = false; // Preserve legacy mail eligibility.
    game.state.residentTour = state;
    game.writeProfile();
  }
  ClawCloud.onChange(introduceReturningPlayer);
  introduceReturningPlayer();

  function start(state) {
    game.state.residentTour = state;
    MyRoom.state.welcome = true;
    storage.set('myroom', MyRoom.state);
    game.writeProfile();
    if (!$('#screen-myroom-visit.active')) game.showScreen('myroom');
    syncPoll();
  }
  function change(step, fields = {}, save = true) {
    Object.assign(tour(), fields, { step, line: 1, revision: tour().revision + 1 });
    if (save) game.writeProfile();
  }
  // Charge the attempt before motion. An interrupted final drop resumes the
  // same guaranteed attempt. Inventory and first ID share winDoll's save.
  function reserve() {
    const t = tour();
    if (!free() || (t.attempts >= 3 && !t.pending)) return false;
    const prev = { ...t };
    change('pull', { attempts: Math.min(3, t.attempts + 1), pending: true }, false);
    if (game.writeProfile()) {
      clear();
      return true;
    }
    Object.assign(t, prev);
    game.toast('저장 공간을 확인해 주세요');
    return false;
  }
  function miss() {
    if (free() && tour().pending && tour().attempts < 3)
      change('miss' + tour().attempts, { pending: false }, false);
  }
  function won(id) {
    if (free() && tour().pending) change('prize', { first: id, pending: false }, false);
  }
  function worked() {
    if (active() && tour().step === 'work') change('payday', { worked: true }, false);
  }
  window.ResidentTour = { create, start, active, free, reserve, miss, won, worked, replay,
    /* 임명장 오프닝이 끝난 뒤 기존 튜토리얼을 바로 다시 깨우는 신호(타이틀 개편) */
    kick: function(){ syncPoll(); refresh(); } };

  const root = document.createElement('div');
  root.id = 'residentTour';
  root.hidden = true;
  root.innerHTML =
    '<div class="rt-ring"></div><button class="rt-skip">건너뛰기</button>' +
    '<button class="rt-talk"><span class="rt-badge enc-badge"></span><span class="rt-art"></span>' +
    '<strong>리나</strong><span class="rt-line"></span><small>다음 ▶</small></button><div class="rt-hint"></div>';
  document.body.append(root);
  const ring = $('.rt-ring'),
    talk = $('.rt-talk'),
    hint = $('.rt-hint');
  const line = $('.rt-line'),
    art = $('.rt-art'),
    badge = $('.rt-badge');
  let cue = '',
    typing,
    target,
    allowed,
    text = '',
    lastRun;
  let guest = null;
  const skip = $('.rt-skip');
  /*
    대화 상자(말풍선) 높이가 바뀌면 건너뛰기 버튼을 그 오른쪽 위 모서리 위에 붙인다
    (resident-tour.css `#residentTour:has(.rt-talk:not([hidden])):not(.rt-feature) .rt-skip`).
    줄바꿈·글자 크기로 상자가 커져도 항상 12px 위에 뜨도록 ResizeObserver 로 잡는다.
  */
  if (window.ResizeObserver)
    new ResizeObserver(() => {
      if (talk.hidden) return;
      root.style.setProperty('--rt-talk-h', talk.offsetHeight + 'px');
    }).observe(talk);
  function closeGuest(complete) {
    const previous = guest;
    if (!previous) return;
    guest = null;
    clear();
    if (previous.actor.focus) {
      root.classList.remove('rt-feature', 'rt-above');
      skip.classList.remove('low');
      document.body.append(root);
    }
    root.classList.remove('rt-guest', 'rt-encounter');
    badge.textContent = '';
    art.style.removeProperty('background-image');
    art.style.removeProperty('background-size');
    talk.querySelector('strong').textContent = '리나';
    skip.textContent = '건너뛰기';
    if (complete) previous.done();
  }
  function guestLine() {
    const { key, lines, index, actor, base } = guest;
    actor.onLine?.(index);
    present(actor, key, index + base, lines[index], index === lines.length - 1);
    positionGuide();
  }

  // Native mine dialogs live in the top layer. Keep their buttons usable.
  function positionGuide() {
    if (!guest?.actor.focus) return;
    // Keep the block reference unobstructed until the player closes it.
    root.hidden = !!document.querySelector('#mnGuide[open]');
    if (root.hidden) return;
    const parent = document.querySelector('#screen-mine.active dialog[open]') || document.body;
    if (root.parentNode !== parent) parent.append(root);
    root.classList.add('rt-feature');
    target = guest.actor.focus(guest.index);
    const box = target?.getBoundingClientRect();
    ring.hidden = !box?.width || !box.height || box.bottom < 0 || box.top > innerHeight;
    const above = !ring.hidden && box.top + box.bottom > innerHeight;
    root.classList.toggle('rt-above', above);
    skip.classList.toggle('low', above);
    if (!ring.hidden) Object.assign(ring.style, {
      left: box.left - 3 + 'px', top: box.top - 3 + 'px',
      width: box.width + 6 + 'px', height: box.height + 6 + 'px',
    });
  }

  // Observe the real action after the game handles it, including controls it replaces.
  window.addEventListener('click', e => {
    if (!guest?.actor.focus || root.contains(e.target)) return;
    const current = guest, index = guest.index;
    const action = current.actor.action(index, e.target);
    if (action === 'block') {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    setTimeout(() => {
      if (guest !== current || guest.index !== index) return;
      if (action === 'next') advanceGuest();
      else if (action === 'stay') positionGuide();
      else closeGuest(true);
    }, 0);
  }, true);

  function advanceGuest() {
    if (++guest.index >= guest.lines.length) return closeGuest(true);
    guestLine();
  }
  window.NpcDialogue = {
    get busy() {
      return !!guest || active();
    },
    /* base: 첫 줄의 대사 ID 번호. 리나 장면 복습은 장면 배열 0번(행동)을 건너뛰므로
       1을 넘겨 원래 대사 ID(rina.arrival.1 등)와 음성 연결표를 그대로 쓴다. */
    show(actor, key, lines, done, base = 0) {
      if (this.busy || !lines.length) return false;
      guest = { actor, key, lines, index: 0, done, owner: account()?.id, base: Number(base) || 0 };
      document.body.append(root);
      root.hidden = false;
      syncPoll();
      root.classList.add('rt-guest');
      /* 우연한 만남(인카운터)은 따뜻한 색 패널과 배지로 구분한다 */
      root.classList.toggle('rt-encounter', !!actor.encounter);
      badge.textContent = actor.encounter && actor.badge ? actor.badge : '';
      if (!actor.portrait) art.style.backgroundSize = '300% 300%';
      skip.classList.remove('low');
      skip.textContent = actor.onSkip ? '건너뛰기' : '대화 종료';
      guestLine();
      return true;
    },
    cancel(id) { if (guest?.actor.id === id) closeGuest(false); },
    dismiss() {
      closeGuest(true);
    },
  };
  /* 리나 마을 안내 다시 보기 — 완료한 유저도 안내서에서 장면 대사와 음성을
     처음부터 다시 본다. 진행 상태(tour)·보상·저장은 건드리지 않고,
     장면 사이의 이동·행동 안내 없이 대화만 차례로 보여 준다. */
  const REPLAY_SCENES = [
    'arrival', 'lobby', 'miss1', 'miss2', 'prize', 'house', 'friends', 'diner', 'payday',
    'shop', 'citizen', 'decor', 'furnished', 'well', 'bye',
  ];
  /* 다시 보기는 장면마다 어울리는 화면을 배경으로 보여 준다. 사라진 화면 이름이 아니라
     실제 게임 화면 id 를 쓴다(상점은 myroom-interior, 소원의 분수는 events). */
  const REPLAY_SCREENS = {
    arrival: 'map',
    lobby: 'lobby', miss1: 'lobby', miss2: 'lobby', prize: 'lobby',
    house: 'myroom',
    friends: 'dex',
    diner: 'diner', payday: 'diner',
    shop: 'myroom-interior', citizen: 'myroom-interior',
    decor: 'myroom', furnished: 'myroom',
    well: 'events',
    bye: 'map',
  };
  /* 내 정보·우편·랭킹처럼 화면 위를 덮고 있던 창을 닫고 장면의 화면으로 옮긴다.
     다시 보기는 진행 상태·보상을 건드리지 않고 화면과 대사만 바꾼다. */
  function replayScreen(name) {
    if (!name) return;
    try {
      game.closeModal?.();
      game.closeDailyBanner?.();
      window.ClawCloud?.closeRankings?.();
      window.ClawMail?.close?.();
      window.ClawCloud?.close?.();
      if (document.querySelector('.screen.active')?.id !== 'screen-' + name) game.showScreen(name);
    } catch (e) {}
  }
  let replayAt = -1;
  function replaySkip() { replayAt = -1; return true; }
  function replayScene(i) {
    if (i >= REPLAY_SCENES.length) { replayAt = -1; return; }
    replayAt = i;
    const key = REPLAY_SCENES[i];
    const last = i === REPLAY_SCENES.length - 1;
    const opened = NpcDialogue.show(
      { id: 'rina', name: '리나', onSkip: replaySkip, nextLabel: last ? '마치기 ♥' : '다음 ▶' },
      key,
      scenes[key].slice(1),
      () => { if (replayAt === i) replayScene(i + 1); },
      1,
    );
    if (!opened) { replayAt = -1; return; }
    replayScreen(REPLAY_SCREENS[key]);
  }
  function replay() {
    if (active() || NpcDialogue.busy || replayAt >= 0) return false;
    replayScene(0);
    return replayAt === 0;
  }
  function stop() {
    clearInterval(typing);
    /* 세 NPC가 함께 쓰는 단일 음성 채널 — 예약된 재생까지 함께 취소한다 */
    if (window.ClawVoice) window.ClawVoice.stop();
    cue = '';
  }
  function clear() {
    if (root.hidden && !cue) return;
    stop();
    root.hidden = true;
    allowed = target = null;
    syncPoll();
  }
  function finish(skipped) {
    const previous = { ...tour() };
    if (skipped) tour().skipGifts = true;
    change('done', { done: true, skipped, pending: false }, false);
    if (!game.writeProfile()) {
      game.state.residentTour = previous;
      return game.toast('저장하지 못했어요. 다시 시도해 주세요.');
    }
    if (skipped) window.WorkshopPractice.reconcile();
    storage.set('townGuide:' + account().id, true);
    window.ClawCloud.saveSoon();
    clear();
    $('#grabSub').textContent = game.pullPrice() + ' 🪙';
  }
  $('.rt-skip').onclick = () => {
    if (guest) {
      if (!guest.actor.onSkip) return closeGuest(true);
      if (guest.actor.onSkip()) closeGuest(false);
      return;
    }
    if (
      active() &&
      confirm(
        '리나의 안내를 건너뛸까요? 시민증은 보관함에 지급돼요. 침대는 공방에서 받을 수 있어요.',
      )
    )
      finish(true);
  };
  function say(scene) {
    const { step, line } = tour();
    /* 대사를 한 줄로 합치면서 저장된 line 이 장면 끝을 넘어도 마지막 줄을 보여 준다. */
    const index = Math.min(Math.max(1, line || 1), scene.length - 1);
    present(
      { id: 'rina', name: '리나' },
      step,
      index,
      scene[index],
      step === 'bye' && index === scene.length - 1,
    );
  }
  function present(actor, step, index, [pose, phrase, voiceFile], last) {
    /* 상단 안내(focus)에서 하단으로 내린 건너뛰기 버튼이 대화 장면까지
       남아 대화창 '다음 ▶' 쪽과 겹치지 않게, 대화 시작 때 위치를 되돌린다.
       게스트 가이드는 present 뒤 positionGuide()가 위치를 다시 정한다. */
    skip.classList.remove('low');
    const id = actor.id + '.' + step + '.' + index;
    if (cue === id) return;
    stop();
    cue = id;
    target = allowed = null;
    ring.hidden = hint.hidden = true;
    talk.hidden = false;
    talk.querySelector('strong').textContent = actor.name;
    if (actor.portrait) {
      art.style.backgroundImage = 'url("' + actor.portrait(pose) + '")';
      art.style.backgroundPosition = 'center bottom';
    } else {
      const cell = poses[pose] ?? poses.wave;
      art.style.backgroundPosition = (cell % 3) * 50 + '% ' + Math.floor(cell / 3) * 50 + '%';
    }
    /* 영어 모드에서는 표시할 문장을 미리 번역해 둔다. 화면 글자를 나중에 I18n 이 바꾸면
       talk.onclick 의 "아직 타이핑 중" 비교(line.textContent !== text)가 계속 어긋나
       대화를 넘길 수 없게 된다. */
    text = tr(phrase);
    talk.setAttribute('aria-label', actor.name + ' · ' + text);
    talk.querySelector('small').textContent = last ? (actor.nextLabel || '마치기 ♥') : '다음 ▶';
    line.textContent = '';
    let count = 0;
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) line.textContent = text;
    else
      typing = setInterval(() => {
        line.textContent = text.slice(0, ++count);
        if (count >= text.length) clearInterval(typing);
      }, 34);
    document.dispatchEvent(new CustomEvent('claw:dialogue', { detail: { id, pose, text } }));
    /* 음성 큐: 줄에 적힌 값 → 배우별 표 → 리나 표 → 장면 연결표 순서.
       값이 음성 ID(rina_02 등)면 ClawVoice 가 경로와 재생을 맡고,
       예전처럼 경로가 적혀 있으면 그 파일을 같은 단일 채널로 재생한다.
       음소거·파일 없음은 ClawVoice 안에서 조용히 넘어간다. */
    const src =
      voiceFile ||
      actor.voices?.[id] ||
      (actor.id === 'rina' && window.RinaVoices?.[id]) ||
      window.ClawVoiceCues?.[id];
    if (src && window.ClawVoice) {
      if (window.ClawVoice.isValidId(src)) window.ClawVoice.play(src);
      else window.ClawVoice.playSrc(src);
    }
  }
  talk.onclick = () => {
    if ((!guest && !active()) || !cue) return;
    /* 대화 도중 언어를 바꾸면 text 는 이전 언어 그대로라 I18n 이 바꾼 화면 글자와
       비교가 어긋난다. 지금 언어로 다시 구한 문장과 견준다(한국어에서는 그대로 text). */
    const shown = tr(text);
    if (line.textContent !== shown) {
      clearInterval(typing);
      line.textContent = shown;
      return;
    }
    if (guest) return advanceGuest();
    const t = tour(),
      scene = scenes[t.step];
    stop();
    if (t.line + 1 < scene.length) {
      t.line++;
      t.revision++;
      game.writeProfile();
    } else if (scene[0] === 'done') return finish(false);
    else change(scene[0]);
    refresh();
  };

  // The mask follows the rendered control, including scrollable lists and
  // native modal sheets. Keep the sheet's top layer and focus behavior.
  function focus(selector, label, controls = selector) {
    stop();
    ring.classList.remove('rt-controls');
    talk.hidden = true;
    const node = $(selector);
    allowed = controls;
    if (!node || !node.getClientRects().length) {
      target = null;
      /* 안내할 버튼이 지금 화면에 없다(하단 독이 숨는 주방 알바 화면 등) —
         그대로 두면 누를 것이 없어 갇힌다. 지금 화면의 뒤로가기는 열어 둔다. */
      const exit = $('.screen.active .back');
      if (selector !== '.screen.active .back' && exit && exit.getClientRects().length)
        return focus('.screen.active .back', '화살표를 눌러 돌아가자!');
      ring.hidden = hint.hidden = true;
      return;
    }
    if (node !== target) {
      target = node;
      node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }
    const r = node.getBoundingClientRect();
    const x = Math.max(6, r.left),
      y = Math.max(6, r.top);
    const w = Math.min(innerWidth - 6, r.right) - x,
      h = Math.min(innerHeight - 6, r.bottom) - y;
    ring.hidden = w < 1 || h < 1;
    Object.assign(ring.style, {
      left: x - 4 + 'px',
      top: y - 4 + 'px',
      width: w + 8 + 'px',
      height: h + 8 + 'px',
    });
    hint.textContent = tr(label);
    hint.hidden = ring.hidden;
    hint.style.top =
      (y > innerHeight / 2 ? Math.max(8, y - 58) : Math.min(innerHeight - 62, y + h + 16)) + 'px';
    $('.rt-skip').classList.toggle('low', y < 90);
  }

  const home = () => focus('.game-dock [data-go="myroom"]', '마이룸으로 돌아가자!');
  const back = () => focus('.screen.active .back', '화살표를 눌러 돌아가자!');
  /* 집으로 돌아가라는 단계에서 하단 독이 숨는 화면(주방 알바 등)이면 마이룸 버튼이 없다.
     그때는 지금 화면의 뒤로가기로 먼저 빠져나가게 해서 안내가 끊기거나 갇히지 않게 한다. */
  function leave() {
    const dockHome = $('.game-dock [data-go="myroom"]');
    if (dockHome && dockHome.getClientRects().length) return home();
    const exit = $('.screen.active .back');
    if (exit && exit.getClientRects().length) return back();
    return focus('.screen.active [data-go="map"]', '마을 지도로 나가 보자!');
  }
  const go = (name, label) => focus('.screen.active [data-go="' + name + '"]', label);
  const mr = (act, v) => '[data-mr="' + act + '"]' + (v ? '[data-v="' + v + '"]' : '');
  const select = (act, v, label) => focus(mr(act, v), label);
  function decorate(partner) {
    if (!$('#decorSheet').open) focus('[data-sheet="decorSheet"]', '방 꾸미기를 열어 봐!');
    else if (partner) focus('#mrPartnerEntry', '나의 단짝을 골라 보자!');
    else focus('#decorSheet [data-go="myroom-interior"]', '가구를 꾸며 보자!');
  }
  function route(screen, t) {
    const ui = MyRoom.ui;
    const saved = roomState();
    const owned = saved.owned?.[certificate] || saved.layout?.wall_left === certificate;
    const shop = screen === 'myroom-interior';
    const house = screen === 'myroom';
    const map = screen === 'map';
    switch (t.step) {
      case 'toLobby':
      case 'pull':
        if (house) return focus('.game-dock [data-go="map"]', '마을 지도를 열어 봐!');
        if (map) return go('lobby', '분홍색 뽑기방으로 가자!');
        if (screen === 'lobby') {
          if (t.step === 'toLobby') return change('lobby');
          return focus(
            '#lobbyGrid .lobby-grid',
            '마음에 드는 집게 기계를 골라 봐!',
            '.machine-card:not(.is-push):not(.is-locked)',
          );
        }
        if (screen === 'room') {
          if (game.phase !== 'idle') return clear();
          $('#grabSub').textContent = tr('무료');
          if (!game.world.pit.length) return back();
          $('#cabHint').textContent = tr(
            `◀ ▶ 로 이동한 뒤 뽑기 · 무료 ${Math.min(3, t.attempts + 1)}번째 시도 (최대 3회)`
          );
          focus('#screen-room .controls', '좌우로 이동한 뒤 뽑기!', '#btnLeft,#btnRight,#btnGrab');
          ring.classList.add('rt-controls');
          hint.hidden = true;
          return;
        }
        return leave();
      case 'toHome':
        if (house) return change('house');
        return screen === 'room' ? back() : leave();
      case 'partner':
        if (saved.partner === t.first && game.state.got[t.first] > 0) {
          if (!house) return back();
          return change('friends', { partner: true });
        }
        if (house) return decorate(true);
        if (screen !== 'myroom-plush') return leave();
        if (ui.plushTab !== 'partner') return select('plush-tab', 'partner', '나의 단짝을 눌러 봐!');
        if (!ui.partnerChoosing) return select('partner-change', null, '첫 인형을 찾아보자!');
        if (ui.partnerPick !== t.first) return select('partner-pick', t.first, '방금 뽑은 친구야!');
        return select('partner-set', null, '단짝으로 맞이해 줘!');
      case 'toDiner':
      case 'work':
        if (t.worked || shifts() > t.shifts) return change('payday', { worked: true });
        if (house) return focus('.game-dock [data-go="map"]', '마을로 나가 보자!');
        if (map) return go('diner', '마을 식당은 여기에 있어!');
        if (screen === 'diner') {
          if (t.step === 'toDiner') return change('diner');
          return go('work', '주방 알바를 눌러 봐!');
        }
        if (screen === 'work') return focus('#albaList', '원하는 알바를 하나 골라 봐!', '[data-alba]');
        if (screen === 'potato') {
          if (game.potato.active) return clear();
          return focus('#btnPotato', '알바를 끝까지 해 보자!', '#btnPotato,#screen-potato .back');
        }
        if (screen === 'sandwich') {
          if (!$('#swReady').hidden)
            return focus('[data-sw="start"]', '알바를 시작해 봐!', '[data-sw="start"],[data-sw="exit"]');
          return clear();
        }
        return leave();
      case 'toShop':
      case 'buy':
        if (owned) return change('citizen', { bought: true });
        if (house) return focus('.game-dock [data-go="map"]', '마을에 있는 상점으로 가자!');
        if (map) return go('myroom-interior', '여기가 상점이야!');
        if (!shop) return back();
        if (t.step === 'toShop') return change('shop');
        if (ui.shopCat !== 'general') return select('shop-cat', 'general', '추천을 눌러 봐!');
        return select('certificate', null, '클로타운 시민증을 무료로 받자!');
      case 'returnHome':
        if (house) return change('decor');
        return leave();
      case 'place':
        if (!owned) return change('buy', { bought: false });
        if (saved.layout?.wall_left === certificate) {
          if (!house) return leave();
          return change('furnished', { placed: true });
        }
        if (house) return decorate(false);
        if (!shop) return leave();
        if (ui.shopCat !== 'furniture') return select('shop-cat', 'furniture', '가구를 눌러 봐!');
        if (ui.interiorTab !== 'kind') return select('int-tab', 'kind', '종류별로 찾아보자!');
        if (ui.pickerSlot && ui.pickerSlot !== 'wall_left')
          return select('pick-back', null, '다른 자리를 찾아보자!');
        if (!ui.pickerSlot) {
          if (!$(mr('slot', 'wall_left'))) return select('group', 'wall', '벽 장식을 찾아보자!');
          return select('slot', 'wall_left', '좌측 벽 장식을 골라 봐!');
        }
        if (ui.pickerSel !== certificate) {
          if (ui.pickerFilter !== 'owned') return select('pick-filter', 'owned', '보유한 가구만 볼까?');
          return select('pick', certificate, '시민증을 골라 봐!');
        }
        return select('apply', null, '적용하기를 눌러 줘!');
      case 'toWell':
      case 'wish':
        if (screen !== 'events') return focus('.game-dock [data-go="events"]', '아래 이벤트를 눌러 봐!');
        if ($('#fountainPanel').hidden) return focus('#fountainTab', '소원의 분수를 눌러 봐!');
        if (t.step === 'toWell') return change('well');
        if (window.ClawFountain.hasWishedToday()) return change('bye', { attended: true });
        if ($('#wishMake').disabled) return clear();
        return focus('#wishMake', '오늘의 소원을 빌어 봐!');
      default:
        clear();
    }
  }

  function refresh() {
    try {
      syncPoll();
      if (guest) {
        if (guest.owner !== account()?.id || active()) closeGuest(false);
        else { positionGuide(); syncPoll(); return; }
      }
      if (!active()) return clear();
      const t = tour(),
        screen = $('.screen.active')?.id.slice(7);
      if (!screen || screen === 'myroom-visit' || screen === 'loading' || screen === 'title' || $('.modal[aria-hidden="false"], #townGuide[open]'))
        return clear();
      if (lastRun !== t.run) {
        lastRun = t.run;
        if (t.pending && t.attempts < 3 && game.phase === 'idle') {
          miss();
          game.writeProfile();
        }
      }
      if (t.step === 'payday' && screen === 'sandwich' && !$('#swResult').hidden) {
        clear();
        return;
      }
      if (t.step === 'prize' && game.phase !== 'idle') return clear();
      if (t.step === 'partner' && !game.state.got[t.first]) {
        // Never manufacture a replacement or issue another free pull.
        const actual = Object.keys(game.state.got).find((id) => game.state.got[id] > 0);
        if (actual) change('partner', { first: actual });
        else return finish(true);
      }
      const parent = $('#decorSheet[open]') || document.body;
      if (root.parentNode !== parent) parent.append(root);
      root.hidden = false;
      if (scenes[t.step]) say(scenes[t.step]);
      else route(screen, t);
    } catch (error) {
      console.warn('마을 안내를 잠시 중단했어요', error);
      clear();
    }
  }
  window.addEventListener(
    'click',
    (e) => {
      if (!active() || root.contains(e.target)) return;
      if ($('.modal[aria-hidden="false"]')) return;
      if (root.hidden) {
        // Let the live game handle movement, quitting a shift and results.
        // Do not let a moving crane navigate away or use a refill ticket.
        if ($('#screen-room.active') && game.phase !== 'idle' && !e.target.closest('.controls')) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
        return;
      }
      if (!allowed || !e.target.closest(allowed)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  document.addEventListener('claw:screen', ({ detail }) => {
    if (guest?.actor.screen && guest.actor.screen !== detail.name) closeGuest(true);
    queueMicrotask(refresh);
  });
  document.addEventListener('claw:account-closed', refresh);
  ClawCloud.onChange(function () { syncPoll(); queueMicrotask(refresh); });
  document.addEventListener('visibilitychange', function () {
    syncPoll();
    if (!document.hidden) queueMicrotask(refresh);
  });
  document.addEventListener('click', () => queueMicrotask(refresh));
  document.addEventListener('close', refresh, true);
  window.addEventListener('resize', refresh);
  document.addEventListener(
    'scroll',
    () => {
      if (target) refresh();
    },
    true,
  );
  /* 120ms 폴링 — 리나 투어가 진행 중이거나 대화 패널(root)이 떠 있을 때만 돌린다.
     유휴 상태·숨김 탭에서는 예약 자체를 취소해 초당 8.3회 깨우던 타이머를 없앤다. */
  var pollTimer = 0;
  function pollWanted() {
    /* 리나 안내가 진행 중이거나, 위치를 따라가야 하는 안내(focus) 대화가 떠 있을 때만 */
    return !document.hidden && (
      (tour()?.started && !tour().done) ||
      (!!guest && !root.hidden && !!guest.actor.focus)
    );
  }
  function pollTick() {
    if (!pollWanted()) { syncPoll(); return; }
    refresh();
  }
  function syncPoll() {
    if (pollWanted()) {
      if (!pollTimer) pollTimer = setInterval(pollTick, 120);
    } else if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = 0;
    }
  }
  syncPoll();
})();
