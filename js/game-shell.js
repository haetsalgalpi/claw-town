(function () {
  'use strict';
  var dock = document.querySelector('.game-dock');
  var roomView = document.getElementById('viewRoom');
  var tabScreens = ['dex', 'events'];
  var returnScreen = 'myroom';

  // Keep the last village position across visits. First visit opens at the shops.
  var village = document.querySelector('.village-scroll');
  var villageOpened = false;

  function setRoomView(enabled) {
    document.body.classList.toggle('room-view', enabled);
    roomView.setAttribute('aria-pressed', String(enabled));
    roomView.setAttribute('aria-label', enabled ? '메뉴 다시 보기' : '마이룸 감상');
  }
  roomView.addEventListener('click', function () {
    setRoomView(roomView.getAttribute('aria-pressed') !== 'true');
  });
  document.getElementById('tabProfile').addEventListener('click', function () {
    document.getElementById('btnProfile').click();
  });
  document.getElementById('hudGuide').addEventListener('click', function () {
    document.getElementById('settingsSheet').close();
    window.ClawTownGuide.open();
  });
  document.addEventListener('click', function (event) {
    var button = event.target.closest('button');
    if (!button) return;
    if (button.closest('.atlas')) document.dispatchEvent(new Event('claw:haptic'));
    if (button.dataset.sheet) document.getElementById(button.dataset.sheet).showModal();
    var dialog = button.closest('.game-sheet');
    if (dialog && button.matches('[data-dismiss], [data-go], #btnCoupon, #mrSaveCard')) dialog.close();
  }, true);

  document.addEventListener('claw:screen', function (event) {
    var name = event.detail.name;
    var previous = event.detail.previous;
    var screen = document.getElementById('screen-' + name);
    setRoomView(false);
    document.body.dataset.screen = name;
    dock.hidden = ['room', 'work', 'push', 'myroom-visit', 'garden'].includes(name);
    dock.querySelectorAll('[data-go]').forEach(function (tab) {
      if (tab.dataset.go === name) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
    if (tabScreens.includes(name)) {
      if (!tabScreens.includes(previous)) returnScreen = previous || 'myroom';
      var back = screen.querySelector('.back');
      back.dataset.go = returnScreen;
      back.textContent = returnScreen === 'myroom' ? '← 내 방으로' : '← 돌아가기';
    }
    if (screen) screen.scrollTop = 0;
    if (name === 'map' && !villageOpened) {
      village.scrollTop = village.firstElementChild.offsetTop + village.firstElementChild.offsetHeight * 0.46 - village.clientHeight / 2;
      villageOpened = true;
    }
  });
})();
