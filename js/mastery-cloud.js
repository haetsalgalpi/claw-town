/* =========================================================
   mastery-cloud.js — 숙련도·도구를 서버와 주고받는 연결부 (수치·규칙은 mastery.js · tools.js)
   · mastery.js 의 ENABLED 가 꺼져 있으면 서버를 한 번도 부르지 않는다.
   · 로그인하고 서버 값을 받은 뒤에만 숙련도·도구가 켜진다. 게스트·오프라인은 지금 화면 그대로다.
   · 강화는 세이브를 먼저 올리고 → 서버가 비용을 빼고 → 서버 상태를 다시 받는다. 이 기기에서 따로 빼지 않는다.
   ========================================================= */
(function () {
  'use strict';
  var M = window.ClawMastery, T = window.ClawTools;
  if (!M || !M.enabled) return;
  var IDLE_MS = 600, GAP_MS = 20000;
  var who = null, loading = null, lastTry = 0, timer = 0, adClaim = '';

  function cloud() { return window.ClawCloud; }
  function account() { var c = cloud(); return (c && c.account) || null; }
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  /* 실패하거나 그사이 계정이 바뀌면 null */
  function call(name, args) {
    var a = account(), c = cloud();
    if (!a || !c.rpcRaw) return Promise.resolve(null);
    return c.rpcRaw(name, Object.assign({ p_player_id: a.id, p_token: a.token }, args)).then(function (r) {
      return account() && account().id === a.id && r && r.ok ? r.data : null;
    });
  }
  function nonce(head) { return head + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10); }
  function repaint() {
    M.paint();
    if (document.body.dataset.screen === 'garden' && window.ClawGarden) window.ClawGarden.render();
  }
  /* 도구는 처음 부를 때 서버 세이브의 물뿌리개 레벨을 가져가므로, 이 기기 저장이 끝난 뒤에 부른다 */
  function idle(tries) {
    var c = cloud();
    if (!c.saveIdle || c.saveIdle()) return Promise.resolve(true);
    return tries > 0 ? wait(IDLE_MS).then(function () { return idle(tries - 1); }) : Promise.resolve(false);
  }
  function load() {
    var id = who;
    if (loading || !id) return;
    lastTry = Date.now();
    loading = idle(12).then(function (ok) {
      return ok && who === id ? Promise.all([call('get_mastery'), call('get_tools')]) : null;
    }).then(function (r) {
      if (!r || who !== id || !r[0] || !r[1]) return;
      M.sync(r[0]); T.sync(r[1]);
      repaint();
    }).catch(function () {}).then(function () {
      loading = null;
      if (who && who !== id) load();
    });
  }
  function ensure() {
    var a = account(), id = a ? a.id : null;
    if (id !== who) {
      who = id; lastTry = 0; adClaim = '';
      M.clear(); T.clear(); repaint();
    }
    if (who && !M.on && Date.now() - lastTry > GAP_MS) load();
  }
  /* 수확·광산 정산 뒤 누적 점수 다시 받기. 잇달아 불러도 한 번만 */
  function refresh() {
    if (!M.on || timer) return;
    timer = setTimeout(function () {
      timer = 0;
      call('get_mastery').then(function (m) { if (m) { M.sync(m); repaint(); } }).catch(function () {});
    }, 800);
  }

  /* 도구 요청 — true 성공 · false 서버가 거절(최신 값은 반영됨) · null 연결 실패 */
  function done(d) {
    if (!d) return null;
    if (d.tools) T.sync(d.tools);
    return d.ok === true;
  }
  function fail() { return null; }
  function upgrade(id, lv) {
    return cloud().pushSave().then(function (saved) {
      return saved && saved.ok ? call('upgrade_tool', { p_tool: id, p_lv: lv, p_nonce: nonce('tool') }) : null;
    }).then(function (d) {
      var ok = done(d);
      return ok ? cloud().refresh().then(function () { return true; }) : ok;
    }).catch(fail);
  }
  function apply(id, set) { return call('set_tool_stats', { p_tool: id, p_stats: set }).then(done).catch(fail); }
  function reset(id, free) {
    var ref = free ? Promise.resolve(nonce('free')) : adRef();
    return ref.then(function (r) {
      return r ? call('reset_tool', { p_tool: id, p_method: free ? 'free' : 'ad', p_ref: r }) : null;
    }).then(function (d) {
      var ok = done(d);
      if (ok) adClaim = '';
      return ok;
    }).catch(fail);
  }
  /* 광고를 보고 받은 번호 하나로 한 번 초기화한다. 초기화가 실패하면 같은 번호를 다시 쓴다 */
  function adRef() {
    if (adClaim) return Promise.resolve(adClaim);
    return window.ClawAds.show('tool_reset').then(function (r) {
      if (!r || !r.ok) return '';
      var id = nonce('adtr');
      return call('claim_ad_reward', { p_claim_id: id, p_kind: 'tool_reset' }).then(function (d) {
        return d && d.ok === true ? (adClaim = id) : '';
      });
    });
  }

  T.server = { upgrade: upgrade, apply: apply, reset: reset };
  window.ClawMasteryCloud = { refresh: refresh, ensure: ensure };
  document.addEventListener('claw:screen', ensure);
  function init() { if (cloud() && cloud().onChange) cloud().onChange(ensure); ensure(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
