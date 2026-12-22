// 파코(32), 공방 장인과 리나(8)의 아빠. 각 줄은 [표정, 대사, 선택 음성 경로].
(() => {
  const { game } = ClawTown,
    C = WorkshopData,
    K = WorkshopCore;
  const actor = { id: 'paco', name: '파코', portrait: (pose) => 'assets/paco/' + pose + '.webp' };
  const scenes = {
    visit: [
      ['default', '어서 와. 리나에게 이야기는 들었어. 내가 파코야.'],
      ['guide', '이곳은 정원에서 온 재료로 새로운 가구를 만드는 공방이야.'],
      ['sewing', '정원에서 키운 꽃이 가구를 만드는 좋은 재료가 되지.'],
      ['guide', '모은 재료로 도안을 얻고, 원하는 가구를 직접 만들어 봐.'],
      ['gentle', '궁금한 게 있으면 언제든 찾아와.'],
    ],
    plan: [['guide', '첫 도안을 얻었구나. 이제 필요한 재료를 모으면 가구를 만들 수 있어.']],
    craft: [['gentle', '어때? 직접 만든 가구는 조금 더 특별하게 느껴지지?']],
    doll: [['surprised', '이야, 제법인데? 리나가 봤으면 한참을 부러워했을 거야.', 'paco_04']],
    secretPlan: [
      ['surprised', '잠깐, 이건…!'],
      ['default', '하하, 나도 오랜만에 보는 도안이야.'],
    ],
    secretCraft: [['celebrate', '이 정도면 장인이라고 불러도 되겠는데?', 'paco_05']],
    complete: [
      ['gentle', '처음 공방에 찾아왔을 때가 생각나네. 그동안 고생 많았어.', 'paco_06'],
    ],
    season: [
      ['default', '새로운 도안들이 도착했어.'],
      ['guide', '이번에도 멋진 걸 만들어 보자.'],
    ],
    dex50: [['surprised', '어느새 이렇게 많이 모았어? 꽤 부지런한걸.']],
    dex100: [['celebrate', '대단한데? 이 마을에서 손꼽히는 수집가가 되겠어.', 'paco_07']],
    dex150: [['default', '이제는 나보다 인형을 더 잘 알겠는데?']],
    dex200: [['celebrate', '너와 리나만큼 인형을 아끼는 사람도 드물거야. 그치?', 'paco_08']],
  };
  const memories = [
    ['gentle', '아, 그 사진? 리나랑 소풍 갔을 때 찍은 거야.'],
    ['default', '저날 리나가 얼마나 신나 했는지 몰라.'],
    ['plush', '리나는 어릴 때부터 인형을 참 좋아했어. 지금도 그렇지만.', 'paco_09'],
    ['default', '내가 만든 가구의 첫 번째 손님은 언제나 리나였지.'],
    ['gentle', '공방 일을 마치고 리나와 함께 보내는 시간이 하루 중 가장 즐거워.'],
    ['default', '가끔 리나가 공방 일을 도와주겠다고 하는데, 오히려 일이 늘어날 때도 있지. 하하.'],
    ['plush', '저 토끼 인형도 내가 만들어 준 거야. 리나가 참 좋아했지.'],
  ];
  const owner = () => String(ClawCloud.account?.id ?? 'guest');
  // Copy on write: an unsuccessful workshop save must not enqueue a conversation.
  function mark(profile, key, prior = false) {
    const before = profile.paco;
    const seen = before?.owner === owner() ? before.events : {};
    if (seen[key]) return false;
    profile.paco = { owner: owner(), events: { ...seen, [key]: prior ? 'done' : 'queued' } };
    return true;
  }
  function visit(season, practice = false) {
    const s = game.state;
    let changed = mark(s, 'visit', practice);
    if (practice && s.paco.events.visit === 'queued') { s.paco.events.visit = 'done'; changed = true; }
    if (season) changed = mark(s, 'season:' + season.id) || changed;
    if (changed) game.writeProfile();
  }
  function transaction(next, cmd, gains) {
    const before = K.inventory(game.state);
    const crafted = Object.keys(before.crafted).some((k) => before.crafted[k]);
    const plans =
      gains.results?.filter((x) => x.plan).map((x) => x.plan) ?? (gains.plan ? [gains.plan] : []);
    if (plans.length) {
      mark(next, 'plan', crafted || Object.keys(before.plans).length > 0);
      const secret = plans.find((id) => K.plans.get(id)?.rank === 4);
      if (secret)
        mark(
          next,
          'secretPlan:' + cmd.season,
          !game.state.paco && (secret in before.plans || !!before.crafted[secret]),
        );
    }
    if (!gains.furniture) return;
    mark(next, 'craft', crafted);
    const id = gains.furniture;
    const belongs = (s) => C.sets[s.set].some((p) => p.id === id);
    // Older plans remain craftable. Use the latest applicable run for a retired set.
    const season = C.seasons
      .filter((s) => belongs(s) && Date.parse(s.start) <= Date.now())
      .sort((a, b) => Date.parse(b.start) - Date.parse(a.start))[0];
    if (!season) return;
    if (K.plans.get(id)?.rank === 4) mark(next, 'secretCraft:' + season.id);
    if (C.sets[season.set].every((p) => next.workshop.crafted[p.id] || MyRoom.state.owned[p.id]))
      mark(next, 'complete:' + season.id);
  }
  function discovery(before, next, id) {
    const found = (s, d) => s.found[d.id] || s.got[d.id] > 0;
    const known = game.dolls.filter((d) => found(before, d));
    const fresh = game.dolls.filter((d) => !found(before, d) && (d.id === id || found(next, d)));
    if (!fresh.length) return;
    const secret = (d) => d.grade === 'secret' || d.stars === 4;
    if (fresh.some(secret) && !known.some(secret)) mark(next, 'doll');
    for (const n of [50, 100, 150, 200])
      if (known.length < n && known.length + fresh.length >= n) mark(next, 'dex' + n);
  }
  function blocked() {
    return (
      window.Ethan?.active() ||
      window.WorkshopPractice?.active() ||
      NpcDialogue.busy ||
      document.hidden ||
      document.querySelector(
        '.modal[aria-hidden="false"],dialog[open],#wishHero.wishing,#screen-myroom-visit.active,.screen.active [data-shot-running]',
      ) ||
      (document.querySelector('#screen-room.active') && game.phase !== 'idle')
    );
  }
  function pump() {
    const log = game.state.paco;
    if (!log || log.owner !== owner()) return;
    const key = Object.keys(log.events).find(
      (k) =>
        log.events[k] === 'queued' &&
        scenes[k.split(':')[0]] &&
        (!(k === 'visit' || k.startsWith('season:')) ||
          document.querySelector('#screen-workshop.active')),
    );
    if (!key || blocked()) return;
    NpcDialogue.show(actor, key, scenes[key.split(':')[0]], () => {
      if (game.state.paco?.owner !== owner()) return;
      game.state.paco.events[key] = 'done';
      if (!game.writeProfile()) game.toast('대화 기록을 저장하지 못했어요.');
    });
  }
  /* 🖼️ 공방 사진 대사 — 최근 window 건과 같은 대사는 연달아 나오지 않게 뽑는다.
     window = min(3, memories.length - 1): 마지막 3회에 나온 인덱스는 후보에서 뺀다.
     새로고침 뒤에도 이어지도록 localStorage 에 남기고, 저장소를 쓸 수 없으면
     (사생활 보호 모드·용량 초과 등) 메모리 배열만으로 같은 규칙을 지킨다. */
  const PHOTO_RECENT_KEY = 'claw_paco_recent_photos';
  const photoWindow = Math.min(3, Math.max(0, memories.length - 1));
  let photoRecent = loadPhotoRecent();
  function loadPhotoRecent() {
    if (photoWindow <= 0) return [];
    try {
      const saved = JSON.parse(window.localStorage.getItem(PHOTO_RECENT_KEY) || '[]');
      if (!Array.isArray(saved)) return [];
      return saved
        .filter((i) => Number.isInteger(i) && i >= 0 && i < memories.length)
        .slice(-photoWindow);
    } catch (e) {
      return [];
    }
  }
  function savePhotoRecent() {
    try {
      window.localStorage.setItem(PHOTO_RECENT_KEY, JSON.stringify(photoRecent));
    } catch (e) {}
  }
  function pickPhotoIndex() {
    const recent = new Set(photoRecent.slice(-photoWindow));
    const pool = [];
    for (let i = 0; i < memories.length; i++) if (!recent.has(i)) pool.push(i);
    const choices = pool.length ? pool : memories.map((_, i) => i);
    return choices[Math.floor(Math.random() * choices.length)];
  }
  function rememberPhotoIndex(i) {
    if (photoWindow <= 0) return;
    photoRecent = photoRecent.concat(i).slice(-photoWindow);
    savePhotoRecent();
  }
  // The background uses right top / cover. Convert the tap to original photo coordinates.
  document.getElementById('bench').addEventListener('click', (e) => {
    const node = e.currentTarget;
    if (!node.classList.contains('ws-home') || e.target !== node || blocked()) return;
    const rect = node.getBoundingClientRect(),
      scale = Math.max(rect.width / 864, rect.height / 1536);
    const x = 864 - (rect.right - e.clientX) / scale,
      y = (e.clientY - rect.top) / scale;
    if (x < 552 || x > 845 || y < 245 || y > 480) return;
    const i = pickPhotoIndex();
    // 닫혀 있을 때(대화 중·차단)는 보여 준 것이 아니므로 최근 기록을 남기지 않는다.
    if (NpcDialogue.show(actor, 'photo' + i, [memories[i]], () => {})) rememberPhotoIndex(i);
  });
  window.Paco = { actor, transaction, discovery, visit };
  /* 180ms → 500ms 완화 + 숨김 탭에서는 타이머를 멈춘다 (상시 5.6Hz → 대기 2Hz, 숨김이면 0회) */
  let pacoTimer = 0;
  function syncPacoPoll() {
    if (document.hidden) {
      if (pacoTimer) { clearInterval(pacoTimer); pacoTimer = 0; }
    } else if (!pacoTimer) {
      pacoTimer = setInterval(pump, 500);
    }
  }
  document.addEventListener('visibilitychange', function () {
    syncPacoPoll();
    if (!document.hidden) queueMicrotask(pump);
  });
  syncPacoPoll();
})();
