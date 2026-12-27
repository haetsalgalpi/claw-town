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
  /* 하단 탭 — 누르면 아이콘이 움찔하고 짧은 소리가 한 번 난다 */
  dock.addEventListener('click', function (event) {
    var tab = event.target.closest('button');
    if (!tab) return;
    if (window.ClawAudio) window.ClawAudio.sfx('tab');
    tab.classList.remove('is-pop');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    void tab.offsetWidth;
    tab.classList.add('is-pop');
  });
  dock.addEventListener('animationend', function (event) {
    var tab = event.target.closest('button');
    if (tab) tab.classList.remove('is-pop');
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
    /* 탭 안의 다른 화면(마을 → 광산 등)에서는 들어온 탭 표시를 남긴다 */
    var tabs = Array.from(dock.querySelectorAll('[data-go]'));
    var current = tabs.find(function (tab) { return tab.dataset.go === name; });
    tabs.forEach(function (tab) {
      if (current ? tab === current : tab.hasAttribute('aria-current')) tab.setAttribute('aria-current', current ? 'page' : 'true');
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
