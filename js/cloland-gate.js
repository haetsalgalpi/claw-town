/* 클로랜드 시험판 입구 — 마을 성을 이어서 5번 누르면 암호 창이 뜨고, 맞으면 기념품점 시험판으로 간다.
   공개된 정적 페이지라 진짜 잠금이 아니라 일반 유저가 우연히 들어가지 않게 하는 문이다. 실제 재화·서버와 연결되지 않은 화면만 연다. */
(function () {
  'use strict';
  var ON = true;   /* 시험이 끝나면 false — 성은 전처럼 연기만 피운다 */
  var PASS = 'clawtown_cloland_test', TAPS = 5, GAP = 1500, WANT = 3321557444;
  function mix(text) { var h = 2166136261; for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function isOpen() { try { return ON && sessionStorage.getItem(PASS) === '1'; } catch (e) { return false; } }
  function tryCode(code) {
    if (mix('cloland:' + String(code).trim()) !== WANT) return false;
    try { sessionStorage.setItem(PASS, '1'); } catch (e) { return false; }
    return true;
  }
  window.ClolandGate = { isOpen: isOpen, tryCode: tryCode };

  var castle = document.getElementById('castleTap');
  if (!castle || !ON) return;
  var taps = 0, last = 0;
  function t(ko, en) { return document.documentElement.lang === 'en' ? en : ko; }
  function go() {
    try { sessionStorage.setItem(PASS + '_theme', document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'); } catch (e) {}
    /* 마이룸 단짝 인형 번호만 읽어 넘긴다 — 기념품점 알바를 고용하면 계산대에 선다 */
    try { sessionStorage.setItem(PASS + '_mate', (window.MyRoom && window.MyRoom.partnerState().id) || ''); } catch (e) {}
    /* 황수정 귀걸이 보너스(%)도 읽기만 해서 넘긴다 */
    try { sessionStorage.setItem(PASS + '_bonus', (window.MineAccessories && window.MineAccessories.citrinePct()) || 0); } catch (e) {}
    location.href = 'cloland-shop.html';
  }
  /* 이 창에만 쓰는 모양 — 게임 공용 CSS 는 건드리지 않는다 */
  var CSS = '.cloland-gate form{display:grid;gap:10px}.cloland-gate input{width:100%;box-sizing:border-box;min-height:48px;padding:0 14px;border:2px solid #d7b5ab;border-radius:14px;background:#fffdf8;color:#5b3f4a;font:900 20px/1 system-ui;text-align:center;letter-spacing:.3em}' +
    '.cloland-gate form p{min-height:1.3em;margin:0;color:#b02a50;font-weight:800;text-align:center}.cloland-gate [type=submit]{min-height:46px;border:0;border-radius:14px;background:#a83d63;color:#fff;font:900 16px/1 system-ui}';
  function ask() {
    var box = document.createElement('dialog');
    box.className = 'game-sheet cloland-gate'; box.setAttribute('data-i18n-skip', '');
    box.innerHTML = '<style>' + CSS + '</style><header><h2></h2><button type="button" data-dismiss>✕</button></header><form><input type="password" inputmode="numeric" autocomplete="off" maxlength="12"><p role="alert"></p><button type="submit"></button></form>';
    var input = box.querySelector('input'), note = box.querySelector('p');
    box.querySelector('h2').textContent = t('암호를 입력해 주세요', 'Enter the code');
    box.querySelector('[data-dismiss]').setAttribute('aria-label', t('닫기', 'Close'));
    input.setAttribute('aria-label', t('암호', 'Code'));
    box.querySelector('[type=submit]').textContent = t('들어가기', 'Enter');
    box.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      if (tryCode(input.value)) { box.close(); go(); return; }
      input.value = ''; note.textContent = t('암호가 달라요', 'Wrong code'); input.focus();
    });
    box.addEventListener('close', function () { box.remove(); });
    document.body.appendChild(box); box.showModal(); input.focus();
  }
  castle.addEventListener('click', function () {
    var now = Date.now();
    taps = now - last <= GAP ? taps + 1 : 1; last = now;
    if (taps < TAPS) return;
    taps = 0;
    if (document.querySelector('.cloland-gate')) return;
    if (isOpen()) go(); else ask();
  });
})();
