(() => {
  'use strict';
  const { game } = ClawTown;
  const guides = {
    'mine': [
      ['guide', '자, 세 친구가 기다리는구나. 블록 파괴, 회복, 원석 추가, 층 복귀까지 재능은 열두 가지란다. 함께 갈 인형을 골라 볼까?', 'paco_10'],
      ['default', '‘탐험 시작’으로 떠나는 첫길도 새 지형이란다. 새 지형에선 보상을 받고, 같은 지형에선 보상 없이 연습할 수 있지.'],
      ['thinking', '흙은 1, 돌은 2, 암석은 4, 용암은 6. 에너지가 바닥나면 탐험이 끝나지. 숫자가 작은 칸부터 캐 볼까?'],
      ['guide', '버섯은 기운을 채워 주고, 균열은 옆 블록까지 캐 주지. 땅굴은 층을 건너뛰고 모래시계는 재능을 가득 채워 줘. 나머진 블록 그림과 설명을 보렴.'],
      ['gentle', '충전된 재능은 인형을 눌러 써 보렴. 보석이랑 무지개 원석을 모으면 내 공방에 들러. ‘장신구’ 탭에서 만들어 친구에게 달아 주자꾸나.'],
      ['guide', '같은 인형이 남으면 공방의 ‘인형 각성’ 탭을 열어 보렴. 중복 인형과 원석으로 재능을 깨우는데, 성공 확률이 있으니 재료를 아껴 두어야 한단다.'],
    ],
    'myroom-fx': [
      ['point', '나도 처음엔 방에 놓기만 하면 되는 줄 알았어! 효과를 켜려면 여기 ‘가구 효과’ 칸에 직접 끼워야 해. 처음엔 세 칸이야!'],
    ],
    'diner': [
      ['hug', '킁킁, 맛있는 냄새! 난 놀러 가기 전에 여기서 밥부터 먹어.', 'rina_06'],
      ['hug', '음식마다 다른 효과가 15분 동안 이어지거든!'],
      ['cheer', '난 샌드위치 만드는 게 제일 재밌어! 여기서 감자를 깎거나 샌드위치를 만들면 코인도 벌 수 있어.'],
    ],
    'events': [
      ['secret', '쉿, 소원은 비밀이야! 네 소원, 꼭 이루어질 거야!', 'rina_09'],
      ['point', '여기서 하루 한 번 공짜로 빌 수 있어. 한국 시간으로 밤 12시가 되면 또 빌 수 있대!'],
    ],
    'dex': [
      ['point', '우리한테 어떤 친구가 더 필요할까? 여기 ‘컬렉션’을 톡 눌러 봐!'],
      ['proud', '한 테마의 친구들을 다 만나면 특별한 보상과 칭호를 받을 수 있어. 난 마지막 한 칸을 채울 때가 제일 신나!'],
    ],
  };

  const $ = selector => document.querySelector(selector);
  const panel = $('#mnPanel');
  const collection = '[data-dex="collection"]';

  function focus(screen, index, practice) {
    switch (screen) {
      case 'myroom-fx': return $('.fx-slot.empty') || $('.fx-slot');
      /* diner 가이드는 3줄(0·1 = 손님과 함께 먹기, 2 = 알바) — 2번째 줄부터 알바 버튼을 가리킨다 */
      case 'diner': return $(index >= 2 ? '#screen-diner .choice.work' : '#screen-diner .choice.guest');
      case 'events': return $('#wishMake');
      case 'dex': return (index && $('#collectionWrap:not([hidden]) .collection-card')) || $(collection);
      case 'mine':
        if (!practice || $('#mnGuide[open]')) return null;
        if (panel.open) {
          if (index === 0) return $('#mnPick');
          if (index === 1) return $('#mnStart:enabled') || $('#mnPick');
          if (index === 4) return $('#mnForge');
          return null;
        }
        if (index === 2) {
          const cells = Array.from(document.querySelectorAll('.mn-cell.near:enabled'));
          const cost = cell => Number(cell.querySelector('i')?.textContent) || Infinity;
          return cells.sort((a, b) => cost(a) - cost(b))[0];
        }
        if (index === 3) return $('#mnHelp');
        if (index === 4) return $('#mnTeam');
    }
    return null;
  }

  function action(screen, index, node, practice) {
    if (screen === 'dex' && !index && node.closest(collection)) return 'next';
    if (screen !== 'mine') return 'done';
    if (!practice) return 'block';
    if (node.closest('#mnHelp')) return 'stay';
    if (node.closest('#mnGuideClose')) return index === 3 ? 'next' : 'stay';
    if (node.closest('#mnGuide')) return 'stay';
    if (node.closest('[data-pick], [data-remove], #mnChips, #mnSearch, #mnPick')) {
      const card = node.closest('[data-pick]');
      if (index !== 0 || !card) return 'stay';
      const party = MineScreen.ui.party;
      /* 이미 고른 인형을 누르면 빠지므로 팀이 2명이 된다 — 다음 단계로 넘기지 않는다.
         새 인형을 눌러 팀이 3명이 되거나 다른 인형으로 바뀔 때만 넘긴다. */
      if (party.includes(card.getAttribute('data-pick'))) return 'stay';
      return party.length >= 2 ? 'next' : 'stay';
    }
    if (node.closest('#mnStart:enabled, #mnSame:enabled')) return index < 2 ? 'next' : 'stay';
    if (index === 2 && node.closest('.mn-cell.near:enabled')) return 'next';
    return 'done';
  }

  function show(screen, replay = false) {
    const state = game.state;
    if (NpcDialogue.busy || (!replay && state.featureGuides?.[screen])) return;
    const owner = window.ClawCloud?.account?.id;
    function finish() {
      if (owner !== window.ClawCloud?.account?.id || state.featureGuides?.[screen]) return;
      state.featureGuides = { ...state.featureGuides, [screen]: true };
      if (!game.writeProfile()) game.toast('대화 기록을 저장하지 못했어요.');
    }
    const mine = screen === 'mine';
    // Never prompt a restart or a move on a restored expedition or manual replay.
    const practice = mine && !replay && panel.open && MineScreen.state.over;
    const actor = {
      ...(mine ? Paco.actor : { id: 'rina', name: '리나' }),
      screen,
      focus: index => focus(screen, index, practice),
      action: (index, node) => action(screen, index, node, practice),
      onSkip: () => { finish(); return true; },
    };
    const lines = guides[screen].map(([pose, text, voice]) => [pose, I18n.t(text), voice]);
    if (mine && !practice) {
      /* 안내 다시 보기·탐험 복원 상태에서도 첫 줄과 paco_10 더빙("자, 세 친구가 기다리는구나…")은
         그대로 둔다. 둘째 줄 문구만 복원 상태에 맞게 다듬는다. */
      lines[2][1] = I18n.t('흙은 1, 돌은 2, 암석은 4, 용암은 6. 에너지가 다 떨어지면 탐험이 끝나니 블록의 숫자를 잘 보렴.');
    }
    NpcDialogue.show(actor, 'guide-' + screen, lines, finish);
  }

  document.addEventListener('claw:screen', ({ detail: { name } }) => {
    if (name !== 'mine' && Object.hasOwn(guides, name)) show(name);
  });
  $('#mnPanelTutorial').onclick = $('#mnTutorial').onclick = () => show('mine', true);
  window.FeatureGuides = { mine: () => show('mine') };
})();
