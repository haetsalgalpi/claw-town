(function(){
  'use strict';
  var dialog = document.getElementById('townGuide');
  var body = dialog.querySelector('.town-guide-body');
  var back = dialog.querySelector('[data-guide=back]');
  var next = dialog.querySelector('[data-guide=next]');
  var dots = dialog.querySelector('.town-guide-dots');
  var store = window.ClawTown.storage;
  var page = 0;
  var activeAccount = null;
  var replay = false;
  var lastNavigation = 0;
  var waitingForVisit = !!new URLSearchParams(location.search).get('room') && !!window.ClawTown.cloud;
  var pages = [
    { title:'클로타운에 오신 것을 환영해요!', art:'room',
      intro:'인형을 뽑고, 취향을 모으고,\n나만의 작은 세계를 만들어 보세요.',
      cards:[
        ['assets/town/clawroom.png','인형뽑기','다양한 뽑기 기계를 직접 조작해 귀여운 인형을 모아요.'],
        ['📖','도감','인형을 수집하고 중복 인형을 교환해요.'],
        ['assets/town/myroom.png','마이룸','마음에 드는 가구와 인형으로 나만의 방을 꾸며요.'],
        ['⭐','컬렉션','테마를 완성하고 특별한 칭호를 획득해요.']
      ] },
    { title:'마을에는 더 많은 즐거움이 있어요!', art:'town',
      intro:'매일 조금씩,\n클로타운의 새로운 즐거움을 발견해요.',
      cards:[
        ['assets/ui/fountain-cat.png','소원의 분수','매일 소원을 빌고 특별한 보상을 받아요.'],
        ['assets/ui/badge-hall-of-fame.png','명예의 광장','다른 시민들의 순위를 확인해요.'],
        ['💗','마이룸 방문','다른 시민의 방에 놀러 가고 하트를 남겨요.'],
        ['💌','우편함','새로운 소식과 특별한 선물을 확인해요.'],
        ['🎁','친구 초대','친구를 초대하고 추천인 보상을 받아요.']
      ] }
  ];

  function paint(){
    var content = pages[page];
    body.innerHTML = '<h2 id="townGuideTitle" tabindex="-1">' + content.title + '</h2>' +
      '<div class="town-guide-art" aria-hidden="true" style="background-image:url(assets/ui/town-guide-' + content.art + '.jpg)"></div>' +
      '<p class="town-guide-intro">' + content.intro + '</p><ul>' +
      content.cards.map(function(card){
        var icon = card[0].startsWith('assets/') ? '<img src="' + card[0] + '" alt="">' : card[0];
        return '<li><span class="town-guide-icon" aria-hidden="true">' + icon +
          '</span><div><b>' + card[1] + '</b><small>' + card[2] + '</small></div></li>';
      }).join('') + '</ul>' +
      /* 튜토리얼 다시 보기 — 메인 화면 자리를 차지하지 않게 안내서 안쪽에만 둔다. */
      '<div class="town-guide-replay">' +
      '<b id="townGuideReplayTitle">튜토리얼 다시 보기</b>' +
      '<div class="tg-replay-row" role="group" aria-labelledby="townGuideReplayTitle">' +
      '<button type="button" class="tg-replay" data-tg-replay="rina">리나 마을 안내 다시 보기</button>' +
      '<button type="button" class="tg-replay" data-tg-replay="ethan">에단 정원 안내 다시 보기</button>' +
      '</div></div>';
    dots.textContent = page ? '○ ●' : '● ○';
    dots.setAttribute('aria-label', (page + 1) + ' / 2 페이지');
    back.textContent = page ? '← 이전' : (replay ? '닫기' : '건너뛰기');
    next.textContent = page ? '클로타운 시작하기!' : '다음 →';
    body.scrollTop = 0;
  }

  function open(manual){
    if(dialog.open) return;
    activeAccount = window.ClawCloud.account;
    replay = manual;
    page = 0;
    lastNavigation = 0;
    paint();
    dialog.showModal();
    dialog.querySelector('h2').focus();
  }

  function pending(){
    var account = window.ClawCloud.account;
    return !!account && !store.get('townGuide:' + account.id, false);
  }

  function finish(){
    if(!replay && activeAccount && activeAccount === window.ClawCloud.account){
      store.set('townGuide:' + activeAccount.id, true);
      window.ClawCloud.saveSoon();
    }
    dialog.close();
  }

  function navigate(forward){
    if(!dialog.open || Date.now() - lastNavigation < 250) return;
    lastNavigation = Date.now();
    if ((forward && page === 1) || (!forward && page === 0)) finish();
    else {
      page = forward ? 1 : 0;
      paint();
      dialog.querySelector('h2').focus();
    }
  }

  function maybeOpen(){
    if(window.ResidentTour?.active()) return;
    /* feat/title-onboarding-v1 — 임명장·리나 첫 인사가 끝나기 전에는 안내서를 덮지 않는다 */
    if(window.ClawOpening?.pending && window.ClawOpening.pending()) return;
    if(!waitingForVisit && pending() && document.querySelector('#screen-myroom.active') &&
       !document.querySelector('.modal.on, #cloudModal[aria-hidden="false"]')) open(false);
  }

  /* 처음 보는 안내서는 Esc 로 그냥 닫히지 않게 한다(건너뛰기·시작하기로만).
     내 정보에서 다시 열어 본 경우에는 Esc 로 닫아도 된다. */
  dialog.addEventListener('cancel', function(event){ if(!replay) event.preventDefault(); });
  back.addEventListener('click', function(){ navigate(false); });
  next.addEventListener('click', function(){ navigate(true); });
  /* 안내서 안의 튜토리얼 다시 보기 — 안내서를 닫고 리나·에단의 대사와 음성을 처음부터 재생한다. */
  body.addEventListener('click', function(event){
    var btn = event.target.closest('[data-tg-replay]');
    if(!btn) return;
    var who = btn.getAttribute('data-tg-replay');
    var api = who === 'rina' ? window.ResidentTour : (who === 'ethan' ? window.Ethan : null);
    if(!api || typeof api.replay !== 'function') return;
    var tourOn = api.active && api.active();
    if(tourOn || (window.NpcDialogue && window.NpcDialogue.busy)){
      var game = window.ClawTown && window.ClawTown.game;
      if(game && game.toast) game.toast('튜토리얼이 진행 중일 때는 다시 보기를 열 수 없어요.');
      return;
    }
    finish();
    api.replay();
  });
  document.addEventListener('claw:screen', function(event){
    var name = event.detail && event.detail.name;
    if(name === 'myroom') waitingForVisit = false;
    maybeOpen();
  });
  document.addEventListener('claw:account-closed', maybeOpen);
  /* 봉투를 '나중에 볼게요'/Esc로 닫은 세션 — 그 세션에서는 안내서를 막지 않는다(PR #49 모모 선택 개선) */
  document.addEventListener('claw:opening-deferred', maybeOpen);
  window.ClawTownGuide = {open:function(){ open(true); }, close:finish, pending:pending};
  document.addEventListener('DOMContentLoaded', maybeOpen);
})();
