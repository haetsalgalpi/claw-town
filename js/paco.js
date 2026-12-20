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
    doll: [
      ['surprised', '이야, 제법인데?'],
      ['celebrate', '리나가 봤으면 한참을 부러워했겠어.'],
    ],
    secretPlan: [
      ['surprised', '잠깐, 이건…!'],
      ['default', '하하, 나도 오랜만에 보는 도안이야.'],
    ],
    secretCraft: [['celebrate', '이 정도면 장인이라고 불러도 되겠는데?', 'paco_05']],
    complete: [
      ['gentle', '처음 공방에 찾아왔을 때가 생각나네.'],
      ['celebrate', '정말 멋진 작품들이야. 그동안 고생 많았어.'],
    ],
    season: [
      ['default', '새로운 도안들이 도착했어.'],
      ['guide', '이번에도 멋진 걸 만들어 보자.'],
    ],
    dex50: [['surprised', '어느새 이렇게 많이 모았어? 꽤 부지런한걸.']],
    dex100: [['celebrate', '대단한데? 이 마을에서 손꼽히는 수집가가 되겠어.', 'paco_07']],
    dex150: [['default', '이제는 나보다 인형을 더 잘 알겠는데?']],
    dex200: [['celebrate', '네가 모은 인형들로 작은 박물관을 만들어도 되겠어.', 'paco_08']],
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
  // The background uses right top / cover. Convert the tap to original photo coordinates.
  document.getElementById('bench').addEventListener('click', (e) => {
    const node = e.currentTarget;
    if (!node.classList.contains('ws-home') || e.target !== node || blocked()) return;
    const rect = node.getBoundingClientRect(),
      scale = Math.max(rect.width / 864, rect.height / 1536);
    const x = 864 - (rect.right - e.clientX) / scale,
      y = (e.clientY - rect.top) / scale;
    if (x < 552 || x > 845 || y < 245 || y > 480) return;
    const i = Math.floor(Math.random() * memories.length);
    NpcDialogue.show(actor, 'photo' + i, [memories[i]], () => {});
  });
  window.Paco = { actor, transaction, discovery, visit };
  setInterval(pump, 180);
})();
