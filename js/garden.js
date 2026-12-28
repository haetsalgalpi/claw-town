/* =========================================================
   마법의 정원 (Magic Garden) — V1 확정 기획 (2026-12-14)
   · 3×3 밭 9칸 · 씨앗 4종(재고) · 물뿌리개 Lv.1~10 · 정원 도감 24종
   · 수확 = 공방 재료(몽글솜·실타래·자투리 원단·별빛 단추) → 공방 가구 제작
   · 도감 등급 완성 보상 · 리나 정원 튜토리얼 8단계
   저장은 profile.game.garden 하나 (기기 저장 + Supabase save_player 그대로).
   일괄 파종/물주기/수확은 추후 BM용으로 코드에 남겨 두고 `garden.bulk` 로만 보인다.
   ========================================================= */
(function () {
  'use strict';

  var D = window.GardenData;
  var $ = function (id) { return document.getElementById(id); };
  var TOWN = window.ClawTown || (window.ClawTown = {});
  function game() { return TOWN.game; }
  function profile() { return game().state; }

  /* ---------- 작은 도우미 ---------- */
  function num(v, def) { v = Math.floor(Number(v)); return isFinite(v) ? v : def; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function fmt(n) { return (Math.round(Number(n || 0) * 10) / 10).toLocaleString('ko-KR'); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function timeText(ms) {
    ms = Math.max(0, ms);
    var s = Math.ceil(ms / 1000);
    if (s >= 3600) return Math.floor(s / 3600) + '시간 ' + pad2(Math.floor((s % 3600) / 60)) + '분';
    if (s >= 60) return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
    return '00:' + pad2(s);
  }
  function sound(name) { try { if (window.ClawAudio) window.ClawAudio.sfx(name); } catch (e) {} }
  var toastTimer = null;
  var GEM_ICO = '<img class="lr-inline-ico" src="assets/workshop/gem.webp" alt="" width="16" height="16">';
  function say(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function randInt(lo, hi) { return lo + Math.floor(Math.random() * (hi - lo + 1)); }
  function weighted(odds) {
    var roll = Math.random() * 100, acc = 0;
    for (var i = D.GRADE_ORDER.length - 1; i >= 0; i--) {
      var g = D.GRADE_ORDER[i];
      acc += odds[g] || 0;
      if (roll < acc) return g;
    }
    return 'common';
  }
  /* 소수점은 정수 확정 + 남은 확률로 +1 (예: 2.4 → 2개 + 40%로 1개 더) */
  function withFraction(v) {
    var n = Math.floor(v + 1e-9), frac = v - n;
    if (frac > 0 && Math.random() < frac) n += 1;
    return n;
  }
  /* 100%를 넘는 확률 — 정수 확정 + 나머지 확률 (예: 140% → 1개 + 40%) */
  function chanceCount(pct) {
    var n = Math.floor(pct / 100), rest = pct - n * 100;
    if (rest > 0 && Math.random() * 100 < rest) n += 1;
    return n;
  }

  /* ---------- 공방 재료 ---------- */
  var MAT_NAME = { cotton: '몽글솜', thread: '실타래', cloth: '자투리 원단', button: '별빛 단추', gem: '별빛 보석' };
  function workshopBag(create) {
    var p = profile();
    if (!p.workshop && create) {
      p.workshop = { revision: 0, stock: {}, plans: {}, locked: {}, crafted: {}, gift: -1 };
    }
    return p.workshop || null;
  }
  /* 판매 탭에서 파는 광산 재료(일반 원석·무지개 원석)는 profile.mine 에 있다.
     보유량은 언제나 저장된 상태에서 다시 읽어 초과 판매·연타를 막는다. */
  var MINE_SELL_KEYS = ['ore', 'rainbow'];
  function mineSellData() {
    try { return (window.MineData && window.MineData.MINE_SELL) || null; } catch (e) { return null; }
  }
  function minePiece() {
    try {
      if (window.MineLink && window.MineLink.mine) return window.MineLink.mine();
    } catch (e) {}
    var p = profile();
    return p && p.mine && typeof p.mine === 'object' ? p.mine : null;
  }
  function mineStock(key) {
    var m = minePiece();
    return m ? Math.max(0, Math.floor(Number(m[key]) || 0)) : 0;
  }
  function stockOf(key) {
    if (MINE_SELL_KEYS.indexOf(key) >= 0) return mineStock(key);
    var w = workshopBag(false); return w && w.stock ? (w.stock[key] || 0) : 0;
  }
  function addStock(key, n, bag) {
    n = Math.floor(n || 0);
    if (!n) return;
    var w = bag || workshopBag(true);
    if (!w) return;
    w.stock[key] = (w.stock[key] || 0) + n;
    w.revision = (w.revision || 0) + 1;
  }
  function fxctx() {
    try { return window.FurnitureFX && window.FurnitureFX.current ? window.FurnitureFX.current() : null; }
    catch (e) { return null; }
  }
  /* 분해 → 정원 수확으로 옮겨진 가구 효과 번호 */
  var MAT_FX = { cotton: '08', thread: '09', cloth: '10', button: '11' };

  /* ---------- 상태 ---------- */
  function emptyPlots() { var a = [], i; for (i = 0; i < D.PLOT_COUNT; i++) a.push(null); return a; }
  function freshGarden() {
    return {
      v: 2, can: 1, unlocked: D.FREE_PLOTS, plots: emptyPlots(), dex: {}, seeds: {},
      harvests: 0, planted: 0, dexRewards: {}, bulk: false, tour: null, seen: 0,
    };
  }
  function G() {
    var p = profile(), g = p.garden;
    if (!g || typeof g !== 'object' || Array.isArray(g)) { g = freshGarden(); p.garden = g; }
    if (!Array.isArray(g.plots)) g.plots = emptyPlots();
    while (g.plots.length < D.PLOT_COUNT) g.plots.push(null);
    if (g.plots.length > D.PLOT_COUNT) g.plots.length = D.PLOT_COUNT;
    g.plots = g.plots.map(function (pl) {
      if (!pl || typeof pl !== 'object') return null;
      if (!(pl.seed >= 1 && pl.seed <= 4)) return null;
      if (!D.plantById(pl.plant)) return null;
      if (!(pl.readyAt > 0)) return null;
      return pl;
    });
    g.can = clamp(num(g.can, 1), 1, 10);
    g.unlocked = clamp(num(g.unlocked, D.FREE_PLOTS), D.FREE_PLOTS, D.PLOT_COUNT);
    if (!g.dex || typeof g.dex !== 'object' || Array.isArray(g.dex)) g.dex = {};
    Object.keys(g.dex).forEach(function (k) {
      if (!D.plantById(k)) { delete g.dex[k]; return; }
      g.dex[k] = Math.max(0, num(g.dex[k], 0));
    });
    if (!g.seeds || typeof g.seeds !== 'object' || Array.isArray(g.seeds)) g.seeds = {};
    [1, 2, 3, 4].forEach(function (id) { g.seeds[id] = Math.max(0, num(g.seeds[id], 0)); });
    if (!g.dexRewards || typeof g.dexRewards !== 'object' || Array.isArray(g.dexRewards)) g.dexRewards = {};
    if (typeof g.bulk !== 'boolean') g.bulk = false;
    if (g.tour && typeof g.tour !== 'object') g.tour = null;
    g.harvests = Math.max(0, num(g.harvests, 0));
    g.planted = Math.max(0, num(g.planted, 0));
    return g;
  }
  function save() {
    const g=G(), saved=TOWN.storage.get('profile',{})?.garden;
    if ((saved?.revision||0) > (g.revision||0)) return false;
    g.revision=(g.revision||0)+1;
    if(game().writeProfile()) return true;
    g.revision--;
    return false;
  }
  function discover(g,p) {
    if(!p || p.registered || Date.now()<p.readyAt) return false;
    p.first=!g.dex[p.plant];
    g.dex[p.plant]=(g.dex[p.plant]||0)+1;
    if(p.first) (g.discoveredAt ||= {})[p.plant]=p.readyAt;
    p.registered=true;
    return true;
  }
  function blooms(){
    const g=G();
    if(!g.plots.some(p=>p && !p.registered && Date.now()>=p.readyAt)) return;
    const old=structuredClone(g);
    g.plots.filter(Boolean).sort((a,b)=>a.readyAt-b.readyAt).forEach(p=>discover(g,p));
    syncFlowerTitle(g);
    if(!save()) profile().garden=old;
  }

  /* ---------- 성장 ---------- */
  function stageOf(plot, now) {
    if (!plot) return 'empty';
    now = now || Date.now();
    if (plot.registered || now >= plot.readyAt) return 'bloomed';
    var total = Math.max(1000, plot.readyAt - plot.plantedAt);
    var r = (now - plot.plantedAt) / total;
    if (r >= 0.72) return 'bud';
    if (r >= 0.45) return 'sprout2';
    if (r >= 0.18) return 'sprout1';
    return 'planted';
  }
  function baseMs(seedId) { return D.seedById(seedId).seconds * 1000; }
  function readyCount() {
    var g = G(), now = Date.now(), n = 0;
    g.plots.forEach(function (p) { if (p && now >= p.readyAt) n++; });
    return n;
  }
  function seedTotal() {
    var g = G();
    return [1, 2, 3, 4].reduce(function (s, id) { return s + (g.seeds[id] || 0); }, 0);
  }
  function emptyPlotsCount() {
    var g = G(), n = 0;
    for (var i = 0; i < g.unlocked; i++) if (!g.plots[i]) n++;
    return n;
  }
  function dexCount() { return Object.keys(G().dex).length; }
  function dexGradeCount(grade) {
    var g = G(), list = D.plantsByGrade(grade);
    return list.filter(function (p) { return g.dex[p.id]; }).length;
  }

  /* ---------- 🌸 칭호 '꽃의 마법사' — 영구 소장 ----------
     조건은 '정원의 모든 꽃 수집 완료' = 도감(D.dex)이 지금 식물 종수를 다 채운 순간이다.
     조건을 채운 사실을 garden.titleEarned 에 남기므로, 나중에 새 꽃이 추가돼
     도감 종수가 늘어도(보유량·도감 기록이 줄어도) 이미 받은 칭호는 회수하지 않는다.
     이전 버전에서 '전체 24종' 보상을 이미 받은 세이브도 소장으로 이어 준다. */
  var FLOWER_TITLE = 'flower_magician';
  function titleBag(g) {
    g = g || G();
    if (!g.titleEarned || typeof g.titleEarned !== 'object' || Array.isArray(g.titleEarned)) g.titleEarned = {};
    return g.titleEarned;
  }
  function syncFlowerTitle(g) {
    g = g || G();
    var bag = titleBag(g);
    if (bag[FLOWER_TITLE]) return false;
    if (!(g.dexRewards && g.dexRewards.all) && Object.keys(g.dex || {}).length < D.PLANTS.length) return false;
    bag[FLOWER_TITLE] = true;
    return true;
  }
  function ensureFlowerTitle() {
    if (!syncFlowerTitle(G())) return false;
    save();
    return true;
  }

  /* =========================================================
     SVG 아트 — assets/garden 이미지가 없을 때의 그림
     ========================================================= */
  var uid = 0;
  function svg(inner, vb, cls) {
    return '<svg class="gd-sv' + (cls ? ' ' + cls : '') + '" viewBox="' + (vb || '0 0 100 112') + '" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }
  function star4(x, y, r, c, o) {
    return '<path d="M' + x + ' ' + (y - r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y +
      'Q' + x + ' ' + y + ' ' + x + ' ' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x - r) + ' ' + y +
      'Q' + x + ' ' + y + ' ' + x + ' ' + (y - r) + 'Z" fill="' + c + '" opacity="' + (o == null ? 1 : o) + '"/>';
  }
  function starPath(cx, cy, r, c, o) {
    var pts = [], i, a, rr;
    for (i = 0; i < 10; i++) {
      a = (-90 + i * 36) * Math.PI / 180;
      rr = i % 2 ? r * 0.45 : r;
      pts.push((cx + Math.cos(a) * rr).toFixed(1) + ',' + (cy + Math.sin(a) * rr).toFixed(1));
    }
    return '<polygon points="' + pts.join(' ') + '" fill="' + c + '" opacity="' + (o == null ? 1 : o) + '"/>';
  }
  function dot(x, y, r, c, o) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '" opacity="' + (o == null ? 1 : o) + '"/>'; }

  /* 줄기 + 잎 */
  function stemBlock(def, topY) {
    var leaf = def.c3 || '#8ccf9a';
    var dark = shade(leaf, -18);
    topY = topY == null ? 62 : topY;
    return '<path d="M50 108C48 ' + (topY + 30) + ' 52 ' + (topY + 12) + ' 50 ' + topY + '" stroke="' + dark + '" stroke-width="3.2" fill="none" stroke-linecap="round"/>' +
      '<path d="M50 96c-11 1-18-4-20-12 9-1 17 4 20 12z" fill="' + leaf + '"/>' +
      '<path d="M50 88c11 1 18-4 20-12-9-1-17 4-20 12z" fill="' + shade(leaf, 8) + '"/>' +
      '<path d="M50 102c-8 1-13-3-14-9 7-1 12 3 14 9z" fill="' + shade(leaf, -6) + '"/>';
  }
  function shade(hex, pct) {
    var h = String(hex || '#8ccf9a').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    var f = function (v) { return Math.max(0, Math.min(255, Math.round(v + 255 * pct / 100))); };
    return '#' + [f(r), f(g), f(b)].map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }
  function halo(def) {
    if (!def.glow) return '';
    return '<circle cx="50" cy="58" r="30" fill="' + def.c1 + '" opacity=".14"/>' +
      '<circle cx="50" cy="58" r="20" fill="' + def.c1 + '" opacity=".12"/>';
  }
  function sparkles(def) {
    if (!def.glow) return '';
    return star4(26, 40, 4.2, '#fff6c8', .95) + star4(74, 52, 3.4, '#fff6c8', .8) +
      star4(66, 26, 2.8, '#ffffff', .85) + star4(32, 66, 2.4, '#fff6c8', .7);
  }
  function petals(n, cx, cy, rx, ry, c, rot) {
    var out = '', i, a;
    for (i = 0; i < n; i++) {
      a = (rot || 0) + i * (360 / n);
      out += '<ellipse cx="' + cx + '" cy="' + (cy - ry * 0.68) + '" rx="' + rx + '" ry="' + ry +
        '" fill="' + c + '" transform="rotate(' + a + ' ' + cx + ' ' + cy + ')"/>';
    }
    return out;
  }

  /* 꽃 머리 — arch 별로 다르게 */
  function head(def) {
    var c1 = def.c1, c2 = def.c2, c3 = def.c3;
    switch (def.arch) {
      case 'poof':
        return dot(50, 56, 14, c1) + dot(37, 62, 11, c1) + dot(63, 62, 11, c1) +
          dot(42, 47, 10, c1) + dot(58, 47, 10, c1) +
          dot(46, 52, 7, c2, .85) + dot(58, 60, 6, c2, .7) + dot(38, 58, 4.5, c2, .75) +
          dot(50, 66, 5, shade(c1, -12), .9);
      case 'daisy':
        return petals(9, 50, 58, 6.2, 13, c1) + dot(50, 58, 7.4, c2) + dot(50, 58, 3.4, shade(c2, -22));
      case 'bell':
        return '<path d="M50 66c-4 6-4 10 0 12" stroke="' + shade(c3, -18) + '" stroke-width="2.4" fill="none"/>' +
          '<path d="M30 60c0-4 5-6 9-4-1 8 0 12 2 16-6 0-11-5-11-12z" fill="' + c1 + '"/>' +
          '<path d="M50 68c0-4 5-6 9-4-1 8 0 12 2 16-6 0-11-5-11-12z" fill="' + shade(c1, 6) + '"/>' +
          '<path d="M64 56c0-4 5-6 9-4-1 8 0 12 2 16-6 0-11-5-11-12z" fill="' + c1 + '"/>' +
          dot(34, 74, 2.2, c2) + dot(54, 82, 2.2, c2) + dot(68, 70, 2, c2);
      case 'clover': {
        var cols = def.rainbow ? ['#ffb3c7', '#ffe08a', '#a9d8ff'] : [c1, shade(c1, 10), shade(c1, -8)];
        return '<g transform="translate(50 58)">' +
          [0, 120, 240].map(function (a, i) {
            return '<path d="M0 2C-13 2-19-6-17-15-7-17 0-9 0 2Z" fill="' + cols[i % 3] +
              '" transform="rotate(' + a + ')"/>';
          }).join('') + dot(0, 0, 3, c2) + '</g>' +
          dot(34, 70, 2.2, c2) + dot(68, 68, 2, c2);
      }
      case 'drop': {
        var edge = shade(c1, -28);
        return '<path d="M37 52c-8 10-8 18 0 18s8-8 0-18z" fill="' + shade(c1, 2) + '" stroke="' + edge + '" stroke-width="1.1"/>' +
          '<path d="M50 62c-9 11-9 20 0 20s9-9 0-20z" fill="' + c1 + '" stroke="' + edge + '" stroke-width="1.1"/>' +
          '<path d="M63 52c-8 10-8 18 0 18s8-8 0-18z" fill="' + shade(c1, -4) + '" stroke="' + edge + '" stroke-width="1.1"/>' +
          '<path d="M46 70c0 5 2 8 4 9" stroke="#ffffff" stroke-width="1.6" opacity=".85" fill="none" stroke-linecap="round"/>' +
          '<path d="M33 60c0 4 1 6 3 7" stroke="#ffffff" stroke-width="1.3" opacity=".7" fill="none" stroke-linecap="round"/>' +
          dot(50, 52, 3.2, c2, .95) + dot(50, 52, 1.6, '#ffffff', .9);
      }
      case 'tulip':
        return '<path d="M33 62c0-19 8-28 17-28s17 9 17 28c-9 7-25 7-34 0z" fill="' + c1 + '"/>' +
          '<path d="M50 35c-5 6-6 18-4 27h8c2-9 1-21-4-27z" fill="' + shade(c1, 12) + '"/>' +
          '<path d="M40 36c-3 8-3 17-1 25" stroke="' + shade(c2, 30) + '" stroke-width="1.6" fill="none" opacity=".5"/>';
      case 'grass':
        return '<path d="M50 104c-9-14-15-27-17-43 11 7 16 18 18 30" fill="' + shade(c1, 2) + '"/>' +
          '<path d="M50 104c7-15 13-28 17-41-11 5-17 16-20 28" fill="' + shade(c1, -10) + '"/>' +
          '<path d="M50 104c-2-16-3-29-1-41 5 11 6 26 3 41" fill="' + shade(c3, 10) + '"/>' +
          '<path d="M36 104c-2-10-1-18 2-24 3 7 3 16 1 24" fill="' + shade(c1, -4) + '"/>' +
          '<path d="M64 104c2-10 1-18-2-24-3 7-3 16-1 24" fill="' + shade(c1, 6) + '"/>' +
          '<path d="M50 76c6-7 14-7 17-2-5 7-13 8-17 2z" fill="' + c2 + '"/>' +
          '<path d="M50 76c-6-7-14-7-17-2 5 7 13 8 17 2z" fill="' + shade(c2, 12) + '"/>' +
          '<path d="M47 78l-4 9M53 78l4 9" stroke="' + shade(c2, -16) + '" stroke-width="1.6" stroke-linecap="round" fill="none"/>' +
          dot(50, 76, 3, shade(c2, -18)) +
          dot(50, 76, 1.4, '#fff8ea', .9);
      case 'sunflower':
        return petals(13, 50, 58, 4.4, 15, c1) + dot(50, 58, 9.6, c2) + dot(46, 55, 1.6, '#6b4525', .5) +
          dot(53, 60, 1.6, '#6b4525', .5) + dot(50, 54, 1.4, '#6b4525', .5) + dot(49, 63, 1.4, '#6b4525', .5);
      case 'star': {
        var s = '';
        [0, 72, 144, 216, 288].forEach(function (a, i) {
          s += '<g transform="rotate(' + a + ' 50 58)">' + starPath(50, 42, 9, i % 2 ? c2 : c1) + '</g>';
        });
        return s + dot(50, 58, 5.4, '#fff3c8') + dot(50, 58, 2.6, c2);
      }
      case 'cluster': {
        var pts = [[50, 50], [38, 58], [62, 58], [44, 68], [56, 68], [50, 76], [50, 40]];
        return pts.map(function (pt, i) {
          var c = i % 2 ? c2 : c1;
          return '<g>' + petals(5, pt[0], pt[1], 3.4, 5.4, c) + dot(pt[0], pt[1], 2, shade(c2, -20), .8) + '</g>';
        }).join('');
      }
      case 'candle':
        return '<circle cx="50" cy="40" r="11" fill="' + c2 + '" opacity=".2"/>' +
          '<rect x="42" y="50" width="16" height="32" rx="6" fill="#fff6dc" stroke="' + shade(c2, 10) + '" stroke-width="1.2"/>' +
          '<path d="M42 62c2-4 5-4 7 0 2-4 5-4 7 0v20H42z" fill="' + shade(c1, -2) + '" opacity=".55"/>' +
          '<path d="M42 56c3 4 6 4 9 0" stroke="' + shade(c1, -16) + '" stroke-width="1.2" fill="none"/>' +
          '<path d="M50 38c4 5 5 9 0 12-5-3-4-7 0-12z" fill="' + c2 + '"/>' +
          '<path d="M50 42c2 2 2 5 0 6-2-1-2-4 0-6z" fill="#fff6c8"/>' +
          '<path d="M50 48v3" stroke="' + shade(c2, -30) + '" stroke-width="1.2"/>' +
          dot(35, 58, 1.8, c2, .8) + dot(66, 64, 1.6, c2, .7);
      case 'orchid': {
        var of = shade(c1, -10), oe = shade(c2, -30);
        return '<path d="M50 38c-9 1-13 8-11 15 7 2 13-4 11-15z" fill="' + of + '" stroke="' + oe + '" stroke-width=".7"/>' +
          '<path d="M50 38c9 1 13 8 11 15-7 2-13-4-11-15z" fill="' + shade(c1, -2) + '" stroke="' + oe + '" stroke-width=".7"/>' +
          '<path d="M35 57c-9 4-10 13-3 16 6-2 8-10 3-16z" fill="' + shade(c1, -14) + '" stroke="' + oe + '" stroke-width=".7"/>' +
          '<path d="M65 57c9 4 10 13 3 16-6-2-8-10-3-16z" fill="' + shade(c1, -14) + '" stroke="' + oe + '" stroke-width=".7"/>' +
          '<path d="M50 50c-7 9-7 18 0 22 7-4 7-13 0-22z" fill="' + c2 + '" stroke="' + oe + '" stroke-width=".7"/>' +
          dot(50, 60, 2.4, shade(c2, -34)) + dot(46, 46, 1) + dot(55, 47, 1);
      }
      case 'butterfly':
        return '<g transform="translate(50 58)">' +
          '<path d="M-3-2c-10-14-22-8-19 4 3 9 14 9 19-4z" fill="' + c1 + '"/>' +
          '<path d="M3-2c10-14 22-8 19 4-3 9-14 9-19-4z" fill="' + shade(c1, 10) + '"/>' +
          '<path d="M-3 4c-8 10-16 6-13-3 2-6 10-6 13 3z" fill="' + c2 + '"/>' +
          '<path d="M3 4c8 10 16 6 13-3-2-6-10-6-13 3z" fill="' + shade(c2, 10) + '"/>' +
          '<ellipse cx="0" cy="2" rx="2.4" ry="9" fill="#6b5678"/>' +
          '<path d="M-1-7c-3-4-6-5-8-5M1-7c3-4 6-5 8-5" stroke="#6b5678" stroke-width="1.2" fill="none" stroke-linecap="round"/>' +
          dot(-8, -6, 1.6, '#ffffff') + dot(8, -6, 1.6, '#ffffff') + '</g>';
      case 'rose':
        return '<circle cx="50" cy="58" r="17" fill="' + c1 + '"/>' +
          '<path d="M50 58c-6-8-14-4-14 4s8 12 14 6 2-14-6-14 -12 8-8 15" stroke="' + shade(c1, -22) +
          '" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
          '<path d="M50 62c-3-4-7-2-7 2s4 6 7 3" stroke="' + c2 + '" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
          '<path d="M36 54c-4 6-3 13 2 17" stroke="' + c2 + '" stroke-width="1.6" fill="none" opacity=".7"/>';
      case 'lily':
        return petals(6, 50, 58, 4.6, 16, c1) + petals(6, 50, 58, 2.4, 9, c2, 30) +
          '<path d="M50 52v12M44 54l4 10M56 54l-4 10" stroke="' + shade(c3, -10) + '" stroke-width="1.2"/>' +
          dot(50, 50, 2, '#ffe07a') + dot(44, 52, 1.6, '#ffe07a') + dot(56, 52, 1.6, '#ffe07a');
      case 'tree':
        return '<path d="M47 104h6V74h-6z" fill="#b98a63"/>' +
          '<path d="M50 78l-9-8M50 84l9-7" stroke="#b98a63" stroke-width="2.6" fill="none"/>' +
          dot(50, 56, 20, c3) + dot(34, 64, 12, shade(c3, -8)) + dot(66, 64, 12, shade(c3, 6)) +
          dot(50, 42, 11, shade(c3, 10)) +
          starPath(40, 56, 6, c1) + starPath(60, 52, 5, c2) + starPath(52, 70, 4.4, c1) +
          starPath(34, 68, 3.4, c2) + starPath(68, 70, 3.6, c1);
      case 'lotus': {
        var p = '';
        [0, 1, 2, 3, 4, 5, 6].forEach(function (i) {
          var a = -60 + i * 20;
          p += '<g transform="rotate(' + a + ' 50 80)"><path d="M50 80c-6-14-5-24 0-30 5 6 6 16 0 30z" fill="' +
            (i % 2 ? c1 : shade(c1, 10)) + '"/></g>';
        });
        return p + '<ellipse cx="50" cy="92" rx="30" ry="8" fill="' + shade(c3, -6) + '" opacity=".8"/>' +
          '<ellipse cx="50" cy="82" rx="13" ry="5" fill="' + c2 + '"/>' +
          dot(50, 80, 4, '#ffe07a', .9) +
          '<path d="M26 96c6 3 14 3 20 0M54 98c6 2 12 2 18-1" stroke="#bfe6ff" stroke-width="1.4" fill="none" opacity=".8"/>';
      }
      case 'crescent':
        return '<path d="M42 34c-12 6-16 20-9 30 7 10 22 10 29 0-11 3-20-4-20-15s7-16 16-15c-5-5-11-5-16 0z" fill="' + c1 + '"/>' +
          petals(4, 58, 54, 3.6, 8, c2, 20) +
          star4(38, 44, 3.4, '#fff6c8') + star4(64, 38, 2.8, '#ffffff') + star4(30, 66, 2.4, '#fff6c8');
      case 'glass':
        return '<path d="M28 92c0-26 10-44 22-44s22 18 22 44z" fill="#ffffff" opacity=".18"/>' +
          '<path d="M28 92c0-26 10-44 22-44s22 18 22 44" stroke="#cfe9ff" stroke-width="2.4" fill="none" stroke-linejoin="round"/>' +
          '<path d="M50 48v44M36 70h28" stroke="#cfe9ff" stroke-width="1" opacity=".5"/>' +
          petals(6, 50, 74, 3.4, 10, c2) + dot(50, 74, 4, c1) +
          '<path d="M36 58c-2 10-2 20 0 28" stroke="#ffffff" stroke-width="2" opacity=".55" fill="none"/>';
      case 'worldtree':
        return '<circle cx="50" cy="54" r="32" fill="' + c2 + '" opacity=".16"/>' +
          '<path d="M45 104h10V66l-5-6-5 6z" fill="#b98a63"/>' +
          '<path d="M50 72l-14-12M50 80l14-11" stroke="#a97a56" stroke-width="3.4" fill="none"/>' +
          dot(50, 48, 25, shade(c3, -12)) + dot(32, 58, 15, c3) + dot(68, 58, 15, shade(c3, 6)) +
          dot(50, 30, 14, shade(c3, 10)) +
          starPath(50, 46, 9, c1) + starPath(34, 42, 5, c1) + starPath(66, 40, 5.4, c1) +
          starPath(40, 62, 4, '#fff6c8') + starPath(60, 64, 3.6, '#fff6c8') +
          dot(24, 30, 3, c2, .9) + dot(76, 70, 2.6, c2, .8) + dot(58, 74, 2.2, '#ffffff', .7);
      case 'fairy':
        return '<ellipse cx="50" cy="86" rx="24" ry="10" fill="' + c1 + '" opacity=".9"/>' +
          petals(6, 50, 84, 5, 12, shade(c1, 8)) +
          dot(50, 84, 8, c2) +
          /* 자는 요정 */
          '<path d="M44 74c0-6 5-10 10-10s10 4 10 10-4 8-10 8-10-2-10-8z" fill="#ffe6d0"/>' +
          '<path d="M43 70c2-7 8-10 12-9-4 2-6 5-6 9-2-1-4-1-6 0z" fill="' + c2 + '"/>' +
          '<path d="M56 66c4-6 10-8 13-7-4 3-6 6-7 10-2-2-4-3-6-3z" fill="#ffffff" opacity=".8"/>' +
          '<path d="M45 77c2 2 4 2 6 0" stroke="#b07a6a" stroke-width="1.2" fill="none" stroke-linecap="round"/>' +
          '<path d="M50 78c-1 2-2 3-3 3" stroke="#e0a89a" stroke-width="1" fill="none"/>' +
          '<text x="66" y="60" font-size="9" fill="#ffffff" opacity=".85" font-family="system-ui">z</text>' +
          '<text x="71" y="53" font-size="7" fill="#ffffff" opacity=".7" font-family="system-ui">z</text>' +
          star4(34, 60, 3, '#fff6c8') + star4(68, 74, 2.6, '#fff6c8');
      case 'clock':
        return petals(8, 50, 58, 4.4, 15, c1) + dot(50, 58, 13, '#fff8ea') +
          '<circle cx="50" cy="58" r="13" fill="none" stroke="' + shade(c2, -20) + '" stroke-width="1.6"/>' +
          '<path d="M50 58v-8M50 58l6 4" stroke="#7a5c8a" stroke-width="1.8" stroke-linecap="round"/>' +
          dot(50, 50, 1.2, '#7a5c8a') + dot(50, 66, 1.2, '#7a5c8a') + dot(42, 58, 1.2, '#7a5c8a') + dot(58, 58, 1.2, '#7a5c8a') +
          star4(30, 40, 2.6, c2, .9) + star4(70, 46, 2.2, c2, .8);
      default:
        return petals(8, 50, 58, 5, 12, c1) + dot(50, 58, 6, c2);
    }
  }

  /* 땅에 닿는 그림자 — 어떤 그림이든 밭 흙 위에 자연스럽게 앉게 한다 */
  function groundShadow() {
    return '<ellipse cx="50" cy="106" rx="17" ry="4" fill="#5a3a22" opacity=".18"/>';
  }
  var OWN_STEM = { grass: 1, lotus: 1, tree: 1, worldtree: 1, fairy: 1 };
  function plantArt(def) {
    uid++;
    if (!def) return svg(groundShadow() + stemBlock({ c3: '#8ccf9a' }) + dot(50, 56, 8, '#ffc4dd'));
    var stem = OWN_STEM[def.arch] ? '' : stemBlock(def, def.arch === 'clock' ? 64 : 62);
    return svg(groundShadow() + halo(def) + stem + head(def) + sparkles(def));
  }

  /* 성장 단계별 그림 (이미지가 없을 때) */
  function stageArt(stage) {
    var leaf = '#8ccf9a', dark = '#6faa7d';
    switch (stage) {
      case 'planted':
        return svg('<ellipse cx="50" cy="96" rx="16" ry="6" fill="#c98f63" opacity=".55"/>' +
          dot(50, 92, 5, '#b57a4a') + dot(50, 92, 2.6, '#d9a273') +
          star4(60, 84, 2.6, '#ffe9a8', .9) + star4(40, 88, 2, '#fff6c8', .7));
      case 'watered':
        return svg('<ellipse cx="50" cy="96" rx="18" ry="6" fill="#8a5b3a" opacity=".45"/>' +
          dot(50, 94, 5, '#a06a44') +
          '<path d="M40 74c-3 6-3 9 0 9s3-3 0-9z" fill="#9fe6f5" opacity=".9"/>' +
          '<path d="M52 66c-3 6-3 9 0 9s3-3 0-9z" fill="#9fe6f5" opacity=".8"/>' +
          '<path d="M62 76c-3 6-3 9 0 9s3-3 0-9z" fill="#9fe6f5" opacity=".7"/>');
      case 'sprout1':
        return svg('<path d="M50 100c0-8 0-14 0-18" stroke="' + dark + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
          '<path d="M50 86c-10 0-14-5-14-11 7-1 13 4 14 11z" fill="' + leaf + '"/>' +
          '<path d="M50 84c9 0 13-5 13-11-7-1-12 4-13 11z" fill="' + shade(leaf, 8) + '"/>');
      case 'sprout2':
        return svg('<path d="M50 102c-1-10 1-18 0-26" stroke="' + dark + '" stroke-width="2.8" fill="none" stroke-linecap="round"/>' +
          '<path d="M50 92c-12 1-19-4-21-12 10-1 18 4 21 12z" fill="' + leaf + '"/>' +
          '<path d="M50 84c12 1 19-4 21-12-10-1-18 4-21 12z" fill="' + shade(leaf, 8) + '"/>' +
          '<path d="M50 74c-9 0-14-4-15-10 8-1 13 3 15 10z" fill="' + shade(leaf, -6) + '"/>' +
          '<path d="M50 68c8 0 13-4 14-10-7-1-12 3-14 10z" fill="' + leaf + '"/>');
      case 'bud':
        return svg('<path d="M50 104c-1-12 1-22 0-32" stroke="' + dark + '" stroke-width="3" fill="none" stroke-linecap="round"/>' +
          '<path d="M50 92c-12 1-19-4-21-12 10-1 18 4 21 12z" fill="' + leaf + '"/>' +
          '<path d="M50 84c12 1 19-4 21-12-10-1-18 4-21 12z" fill="' + shade(leaf, 8) + '"/>' +
          '<path d="M40 62c0-10 4-16 10-16s10 6 10 16c-6 6-14 6-20 0z" fill="#ffd0dc"/>' +
          '<path d="M44 60c-4 2-6 6-5 10 4 1 7-2 8-6z" fill="' + leaf + '"/>' +
          '<path d="M56 60c4 2 6 6 5 10-4 1-7-2-8-6z" fill="' + shade(leaf, 8) + '"/>');
      default:
        return svg('<ellipse cx="50" cy="98" rx="18" ry="6" fill="#c98f63" opacity=".35"/>');
    }
  }

  function plotFallbackArt(kind) {
    if (kind === 'locked') {
      return svg('<ellipse cx="50" cy="70" rx="44" ry="22" fill="#c9a06e"/>' +
        '<ellipse cx="50" cy="66" rx="44" ry="22" fill="#d8b384"/>' +
        '<path d="M20 62c8-7 16-5 20 2M60 56c7-5 14-2 16 4" stroke="#8fbf72" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
        dot(30, 54, 2.6, '#fff8e8') + dot(70, 58, 2.2, '#fff8e8'), '0 0 100 100');
    }
    return svg('<ellipse cx="50" cy="70" rx="44" ry="22" fill="#b9825a"/>' +
      '<ellipse cx="50" cy="65" rx="44" ry="22" fill="' + (kind === 'wet' ? '#9a6338' : '#c89165') + '"/>' +
      '<path d="M22 60c6 3 12 3 18 0M40 70c6 3 12 3 18 0M60 58c6 3 12 3 18 0" stroke="#8a5a35" stroke-width="1.6" fill="none" opacity=".5"/>' +
      dot(36, 58, 2, '#d8a97c') + dot(66, 64, 1.8, '#d8a97c'), '0 0 100 100');
  }

  function canArt(level) {
    var pal = [['#fff1d6','#e6c48f'],['#fff1d6','#e6c48f'],['#d7f6e6','#7fc9a6'],['#d7f6e6','#7fc9a6'],['#ffdcea','#ef93b5'],['#ffdcea','#ef93b5'],['#e4ecf6','#8fb6d6'],['#e4ecf6','#8fb6d6'],['#ffe9ad','#d19a2e'],['#ffe9ad','#d19a2e']][Math.max(1, Math.min(10, level)) - 1];
    var tone = pal[0], trim = pal[1];
    var star = level >= 9 ? star4(50, 44, 5, '#ffd97a') : '';
    return svg('<path d="M30 56h28c4 0 6 3 6 7v12c0 5-4 9-9 9H33c-5 0-9-4-9-9V63c0-4 2-7 6-7z" fill="' + tone +
      '" stroke="' + trim + '" stroke-width="2.4"/>' +
      '<path d="M38 56v-6c0-5 4-9 9-9s9 4 9 9" stroke="' + trim + '" stroke-width="2.6" fill="none"/>' +
      '<path d="M30 60L12 52" stroke="' + trim + '" stroke-width="5" stroke-linecap="round"/>' +
      '<ellipse cx="12" cy="51" rx="6" ry="7" fill="' + shade(tone, -6) + '" stroke="' + trim + '" stroke-width="1.6" transform="rotate(-24 12 51)"/>' +
      '<path d="M64 62c6 0 9 4 9 9s-4 8-8 8" stroke="' + trim + '" stroke-width="2.4" fill="none"/>' +
      '<path d="M34 72c1-6 4-9 8-10 1 5-2 9-8 10z" fill="#9fd6a8" opacity=".9"/>' + star, '0 0 100 100');
  }

  function seedArt(seed) {
    return svg('<ellipse cx="50" cy="54" rx="30" ry="34" fill="' + seed.c1 + '" stroke="' + shade(seed.c2, -10) + '" stroke-width="3"/>' +
      '<path d="M50 66c-9-2-14-9-14-16 8 0 13 6 14 16z" fill="' + seed.c2 + '" opacity=".85"/>' +
      '<path d="M50 66c9-2 14-9 14-16-8 0-13 6-14 16z" fill="' + seed.c2 + '" opacity=".7"/>' +
      '<path d="M50 66c0-6 0-10 0-14" stroke="' + shade(seed.c2, -12) + '" stroke-width="2" fill="none" stroke-linecap="round"/>',
      '0 0 100 100');
  }

  /* 완성 식물 그림은 아직 없다 — 목록(manifest)에 있는 파일만 불러와
     404 콘솔 오류 없이, 그림이 들어오면 자동으로 갈아끼운다. */
  var plantFiles = {};
  var plantFilesLoaded = false;
  function loadPlantManifest() {
    if (!window.fetch) return;
    fetch(D.ASSETS.plantManifest, { cache: 'no-cache' }).then(function (r) {
      return r.ok ? r.json() : null;
    }).then(function (j) {
      plantFilesLoaded = true;
      if (!j || !Array.isArray(j.files)) return;
      var changed = false;
      j.files.forEach(function (f) {
        var m = /^([a-z0-9_]+)\.(webp|png|jpg|jpeg)$/i.exec(String(f));
        if (!m) return;
        plantFiles[m[1]] = 'assets/garden/plants/' + f;
        changed = true;
      });
      if (changed && active) render();
    }).catch(function () { plantFilesLoaded = true; });
  }
  function plantImg(id) {
    var def = D.plantById(id);
    if (def && def.img) return def.img;       /* 완성 그림(경로가 데이터에 있음) */
    return plantFiles[id] || '';              /* 나중에 id.webp 로 추가되는 그림 */
  }

  /* 이미지가 있으면 그리고, 없으면(onerror) 숨겨 아래 SVG 를 보여 준다 */
  function imgOr(path, cls) {
    if (!path) return '';
    return '<img class="gd-img' + (cls ? ' ' + cls : '') + '" src="' + path + '" alt="" loading="lazy" decoding="async" onerror="this.style.display=\'none\'">';
  }


  /* =========================================================
     화면 그리기
     ========================================================= */
  var lastSig = '';
  var tickTimer = null;
  var active = false;

  function coinNow() { try { return game().coins(); } catch (e) { return 0; } }
  function wallet() { return { coins: coinNow(), gems: stockOf('gem') }; }
  /* 도구 스탯이 켜지면 배율은 찍은 성장 속도에서, 꺼져 있으면 물뿌리개 레벨에서 온다 */
  function canMul(lv) { return window.ClawTools?.growth() || D.canByLevel(lv || G().can).mul; }

  /* 물뿌리개 레벨 — 도구 화면이 켜지면 그쪽 값을 쓴다 */
  function canLv() { return window.ClawTools?.on ? window.ClawTools.level('can') : G().can; }

  function renderWallet() {
    var el = $('gdCoins'); if (el) el.textContent = fmt(coinNow());
    var gm = $('gdGems'); if (gm) gm.textContent = fmt(stockOf('gem'));
    var sc = $('gdSellCoins'); if (sc) sc.textContent = fmt(coinNow());
  }

  function renderCan() {
    var on = window.ClawTools?.on, g = { can: canLv() }, look = D.canByLevel(g.can), next = g.can < 10 ? D.canByLevel(g.can + 1) : null;
    var face = $('gdCanFace');
    if (face) face.innerHTML = imgOr(look.img) + canArt(g.can);
    var name = $('gdCanName');
    if (name) name.innerHTML = look.name + ' <em>Lv.' + g.can + '</em>';
    var eff = $('gdCanEffect');
    if (eff) eff.textContent = '물 주면 성장 ×' + canMul(g.can) + (on ? '' : next ? ' → ×' + canMul(g.can + 1) : ' (최고)');
    var btn = $('gdCanUp');
    if (btn) {
      if (on) { btn.textContent = '도구'; btn.disabled = false; btn.classList.remove('is-max'); }
      else if (!next) { btn.textContent = 'MAX'; btn.classList.add('is-max'); btn.disabled = true; }
      else {
        btn.disabled = false; btn.classList.remove('is-max');
        var lock = window.ClawMastery?.need('can', g.can) || 0;
        btn.innerHTML = '강화<i>' + (lock ? '🔒 농사 Lv.' + lock : fmt(next.coins) + (next.gems ? ' · ' + GEM_ICO + next.gems : '')) + '</i>';
      }
    }
  }

  function plotCell(i, g, now) {
    var unlocked = i < g.unlocked;
    var p = g.plots[i];
    var stage = unlocked ? stageOf(p, now) : 'locked';
    var label = D.STAGE_LABEL[stage] || '';
    var plotImg, artImg = '', artSvg = '', timer = '', extra = '';
    if (!unlocked) {
      plotImg = D.ASSETS.plot.locked;
      extra = '<span class="gd-lock"><b aria-hidden="true">🔒</b><i>' + fmt(D.PLOT_UNLOCK_COSTS[i - D.FREE_PLOTS] || 0) + '🪙</i></span>';
    } else if (!p) {
      plotImg = D.ASSETS.plot.empty;
      extra = '<span class="gd-plus" aria-hidden="true">＋</span>';
    } else {
      plotImg = D.ASSETS.plot[stage] || D.ASSETS.plot.planted;
      if (stage === 'bloomed') {
        artImg = plantImg(p.plant);
        artSvg = plantArt(D.plantById(p.plant));
        timer = '<span class="gd-timer is-ready">수확!</span>';
      } else {
        artImg = D.ASSETS.grow[stage] || '';
        artSvg = stageArt(stage);
        timer = '<span class="gd-timer' + (p.wateredAt ? '' : ' is-need') + '">' +
          (p.wateredAt ? '' : '💧 ') + timeText(p.readyAt - now) + '</span>';
      }
    }
    var pileKind = (!unlocked) ? 'locked' : (p ? 'wet' : 'dry');
    return '<button type="button" class="gd-plot gd-' + stage + '" role="gridcell" data-plot="' + i + '"' +
      (unlocked ? '' : ' data-locked="1"') + ' aria-label="' + (i + 1) + '번 밭 · ' + label + '">' +
      '<span class="gd-pile">' +
        (plotImg ? imgOr(plotImg) : '') + plotFallbackArt(pileKind) +
        (artImg || artSvg ? '<span class="gd-art">' + (artImg ? imgOr(artImg) : '') + artSvg + '</span>' : '') +
      '</span>' + timer + extra + '</button>';
  }

  function renderPlots(force) {
    var g = G(), now = Date.now(), grid = $('gdGrid');
    if (!grid) return;
    var sig = g.unlocked + '|' + g.plots.map(function (p) {
      return p ? (stageOf(p, now) + ':' + p.plant + ':' + p.seed + ':' + (p.wateredAt ? 'w' : '')) : '-';
    }).join(',');
    if (!force && sig === lastSig) {
      grid.querySelectorAll('.gd-plot').forEach(function (btn, i) {
        var p = g.plots[i], t = btn.querySelector('.gd-timer');
        if (!p || !t || btn.dataset.locked) return;
        var st = stageOf(p, now);
        if (st === 'bloomed') return;
        t.textContent = (p.wateredAt ? '' : '💧 ') + timeText(p.readyAt - now);
      });
      return;
    }
    lastSig = sig;
    var html = '';
    for (var i = 0; i < D.PLOT_COUNT; i++) html += plotCell(i, g, now);
    grid.innerHTML = html;
  }

  function renderSum() {
    var el = $('gdSum'), g = G();
    if (!el) return;
    var ready = readyCount();
    el.innerHTML = '<span>🌼 도감 ' + dexCount() + '/' + D.PLANTS.length + '</span>' +
      '<span>🌱 씨앗 ' + seedTotal() + '</span>' +
      (window.ClawMastery?.on ? '<span data-mastery="farm"></span>' : '') +
      (ready ? '<b class="gd-ready">수확할 꽃 ' + ready + '송이</b>' : '');
    window.ClawMastery?.paint();
  }

  function renderBadge() {
    var b = $('gardenBadge');
    if (!b) return;
    var n = readyCount();
    if (n > 0) { b.textContent = n > 9 ? '9+' : n; b.hidden = false; }
    else b.hidden = true;
  }

  function renderBulk() {
    var g = G(), on = !!g.bulk;
    ['gdWaterAll', 'gdHarvestAll'].forEach(function (id) {
      var b = $(id);
      if (b) b.hidden = !on;
    });
    var acts = document.querySelector('.gd-acts');
    if (acts) acts.classList.toggle('gd-no-bulk', !on);
  }

  /* ---------- 밤 무드등 — 문·랜턴 빛을 그림 좌표에 맞춘다 ---------- */
  /* 배경은 object-fit:cover 로 깔리므로, 같은 방식으로 늘어난 그림 상자 크기를
     계산해 발광 레이어를 그 위에 딱 맞춘다(그림 % 좌표 = 레이어 % 좌표). */
  function layoutGlow() {
    var scene = document.querySelector('#screen-garden .gd-scene');
    if (!scene) return;
    var bg = scene.querySelector('.gd-bg'),
      glow = scene.querySelector('.gd-night-glow');
    if (!bg || !glow) return;
    var w = scene.clientWidth,
      h = scene.clientHeight,
      nw = bg.naturalWidth || 864,
      nh = bg.naturalHeight || 1536;
    if (!w || !h) return;
    var s = Math.max(w / nw, h / nh),
      iw = nw * s,
      ih = nh * s;
    glow.style.width = iw + 'px';
    glow.style.height = ih + 'px';
    glow.style.left = (w - iw) / 2 + 'px';
    glow.style.top = '0px';
  }

  function render() {
    try { ensureFlowerTitle(); } catch (e) {}
    renderWallet(); renderCan(); renderPlots(true); renderSum(); renderBadge(); renderBulk();
    layoutGlow();
  }

  /* ---------- 애니메이션 · 보상 표시 ---------- */
  function floatText(cell, text, cls) {
    if (!cell) return;
    var s = document.createElement('span');
    s.className = 'gd-float' + (cls ? ' ' + cls : '');
    s.textContent = text;
    cell.appendChild(s);
    setTimeout(function () { s.remove(); }, 1500);
  }

  /* =========================================================
     동작 — 파종 · 물주기 · 수확
     ========================================================= */
  function spend(n) { return game().spendCoins(n); }
  function earn(n) { game().earnCoins(n); }

  function rollPlant(seed) {
    var grade = weighted(window.ClawTools?.odds(seed) || seed.odds);
    var list = D.plantsByGrade(grade);
    if (!list.length) list = D.plantsByGrade('common');
    return pick(list).id;
  }

  // Store the projected bloom time so the bounded boost also works offline.
  function projectFoodGrowth(plot, food, now){
    if(!plot || plot.readyAt <= now) return;
    var previous = plot.foodGrowth;
    if(previous && previous.until > now){
      var accelerated = Math.min(previous.until, plot.readyAt) - now;
      plot.readyAt += accelerated * previous.rate;
    }
    delete plot.foodGrowth;
    if(food?.effect !== 'growth' || food.expiresAt <= now) return;
    var rate = food.value / 100;
    var boostedMs = Math.min(food.expiresAt - now, (plot.readyAt - now) / (1 + rate));
    plot.readyAt -= boostedMs * rate;
    plot.foodGrowth = { until:food.expiresAt, rate:rate };
  }

  function applyFoodGrowth(next, now){
    if(!Array.isArray(next.garden?.plots)) return;
    next.garden = structuredClone(next.garden);
    next.garden.plots.forEach(function(plot){ projectFoodGrowth(plot, next.foodBuff, now); });
  }

  function plantSeed(seedId, plotIndex) {
    var g = G(), seed = D.seedById(seedId);
    var idx = (plotIndex == null) ? -1 : plotIndex;
    if (idx < 0) {
      for (var i = 0; i < g.unlocked; i++) if (!g.plots[i]) { idx = i; break; }
    }
    if (idx < 0 || idx >= g.unlocked) { say('빈 밭이 없어요 · 꽃을 수확하거나 밭을 열어 주세요'); return false; }
    if (g.plots[idx]) { say('이미 씨앗이 있는 밭이에요'); return false; }
    if (!(g.seeds[seed.id] > 0)) { say(seed.name + '이 없어요 · 씨앗 상점에서 사 주세요'); sound('clawMiss'); return false; }
    var now = Date.now();
    const old=structuredClone(g), t=g.tour;
    var food = game().activeFood?.(now);
    if(food?.effect !== 'seed' || Math.random() * 100 >= food.value) g.seeds[seed.id] -= 1;
    /* 어떤 꽃이 필지는 여기서 정해지고 저장된다 — 새로고침해도 바뀌지 않는다 */
    g.plots[idx] = {
      seed: seed.id, plant: rollPlant(seed),
      plantedAt: now, baseReadyAt: now + baseMs(seed.id),
      readyAt: now + baseMs(seed.id), wateredAt: null, mult: 1,
    };
    projectFoodGrowth(g.plots[idx], profile().foodBuff, now);
    g.planted++;
    if(t?.currentStep===4 && t.selected && !t.completed && seed.id===1){
      g.plots[idx].mentored=true;
      t.tutorialPlotId=idx;
      t.firstPlantCompleted=true;
      Ethan.advance(t,5);
    }
    if(!save()){profile().garden=old;say('파종을 저장하지 못했어요.');return false;}
    sound('tap'); lastSig = '';
    render();
    closeSheet('gdSeedSheet');
    closeSheet('gdSeedPickSheet');
    floatText($('gdGrid').querySelector('[data-plot="' + idx + '"]'), '🌱', 'is-plant');
    var left = g.plots[idx].readyAt - Date.now();
    say('🌱 ' + seed.name + '을(를) 심었어요 · ' + timeText(left) + ' 뒤에 필 거예요' + (g.can > 1 ? ' · 물을 주면 더 빨라요' : ''));
    return true;
  }

  function waterPlot(i, silent) {
    var g = G(), p = g.plots[i];
    if (!p || p.wateredAt) return false;
    var now = Date.now();
    if (now >= p.readyAt) return false;
    const old=structuredClone(g), t=g.tour;
    projectFoodGrowth(p, null, now);
    p.wateredAt = now;
    p.mult = canMul(g.can);
    p.readyAt = now + Math.max(1000, Math.round((p.readyAt - now) / p.mult));
    projectFoodGrowth(p, profile().foodBuff, now);
    if(p.mentored && t?.currentStep===5 && !t.completed && t.tutorialPlotId===i && !t.instantGrowthUsed){
      p.readyAt=now;
      t.instantGrowthUsed=t.firstWaterCompleted=t.firstBloomCompleted=true;
      discover(g,p);
      Ethan.advance(t,6);
    }
    if (!silent) {
      if(!save()){profile().garden=old;say('물 주기를 저장하지 못했어요.');return false;}
      sound('drop');
    }
    return true;
  }

  function water(i) {
    var g = G(), p = g.plots[i];
    if (!p) return;
    if (p.wateredAt) { say('이미 물을 줬어요 · ' + timeText(p.readyAt - Date.now()) + ' 뒤에 피어요'); return; }
    if (Date.now() >= p.readyAt) { say('이미 다 피었어요 · 수확해 주세요'); return; }
    var before = p.readyAt - Date.now();
    if(!waterPlot(i)) return;
    lastSig = '';
    render();
    floatText($('gdGrid').querySelector('[data-plot="' + i + '"]'), '💧', 'is-water');
    var after = g.plots[i].readyAt - Date.now();
    if(!p.registered) say('💧 물을 줬어요! 성장 ×' + canMul(g.can) + ' · ' + timeText(before) + ' → ' + timeText(after));
  }

  /* ---------- 🌱 정원 수확 XP (서버 검증 청구) ----------
     · 확정 값: js/level-data.js GARDEN_HARVEST_XP (일반 0.1 · 중급 0.33 · 고급 1.25 · 희귀 4)
     · 서버 claim_garden_harvest_xp 는 아직 수확 전인 세이브의 밭 상태(씨앗·심은 시각)와
       씨앗별 최소 성장 시간을 확인한 뒤 xp_ledger 유일 ref 로 지급한다.
     · 그래서 수확 결과 pushSave 보다 먼저 청구하고, 한 박자(다음 틱) 뒤 모아서 한 번에 보낸다
       — 일괄 수확도 RPC 1회. 비로그인(게스트)은 조용히 건너뛰고 바로 pushSave 만 한다. */
  var xpQueue = [], xpTimer = 0, xpToastBase = '';
  function xpText(amount) {
    var L = window.ClawLevel;
    var v = Math.round((Number(amount) || 0) * 100) / 100;
    return '+' + (L && L.fmtXp ? L.fmtXp(v) : String(v)) + ' XP';
  }
  function xpLoggedIn() {
    try { return !!(window.ClawCloud && window.ClawCloud.account); } catch (e) { return false; }
  }
  function pushHarvestSave() {
    try { if (window.ClawCloud && window.ClawCloud.pushSave) return window.ClawCloud.pushSave(); } catch (e) {}
    return null;
  }
  function queueHarvestXp(entry) {
    if (!xpLoggedIn()) { pushHarvestSave(); return; }
    xpQueue.push(entry);
    if (xpTimer) return;
    xpTimer = setTimeout(flushHarvestXp, 0);
  }
  function flushHarvestXp() {
    xpTimer = 0;
    var list = xpQueue; xpQueue = [];
    if (!list.length) { pushHarvestSave(); return; }
    var UI = window.ClawLevelUI;
    if (!UI || !UI.claimGardenHarvest) { pushHarvestSave(); return; }
    UI.claimGardenHarvest(list).then(function (gained) {
      pushHarvestSave();                  /* 수확 결과(재료·도감)는 청구 뒤 서버로 */
      if (!(gained > 0)) return;
      var line = '✨ ' + xpText(gained);
      say(xpToastBase ? (xpToastBase + ' · ' + line) : line);
    }).catch(function () { pushHarvestSave(); });
  }

  /* ---------- 수확 ---------- */
  function rollHarvest(plot) {
    var plant = D.plantById(plot.plant), seed = D.seedById(plot.seed);
    var trait = D.traitOf(plant), g = plant.grade;
    var range = D.GRADE_YIELD[g];
    var fx = fxctx();
    var multiEffect = fx && fx.any ? fx.any() : false;
    var matPct = multiEffect ? (fx.up('12') || 0) : 0;   /* 전체 수확 재료 % (한 번만) */
    var double = (multiEffect ? fx.chance('13') : false) || Math.random() * 100 < (window.ClawTools?.doubleHarvest() || 0);  /* 수확 결과 2배 (한 번만) */
    var out = { cotton: 0, thread: 0, cloth: 0, button: 0 };
    var notes = [];
    ['cotton', 'thread', 'cloth'].forEach(function (k) {
      var lo = range[k][0], hi = range[k][1];
      if (!hi) return;
      var base = randInt(lo, hi);
      if (!base) return;
      var v = base * seed.yieldMul * (trait.mul[k] || 1) * (1 + matPct / 100);
      var n = withFraction(v);
      /* 08~11 — 수확 시 해당 재료 1개 추가 확률 */
      if (multiEffect && MAT_FX[k] && fx.chance(MAT_FX[k])) n += 1;
      if (double) n *= 2;
      out[k] = n;
    });
    /* 별빛 단추 — 씨앗 등급 × 식물 등급, 별빛형은 ×2 */
    var chance = (D.BUTTON_CHANCE[plot.seed] && D.BUTTON_CHANCE[plot.seed][g]) || 0;
    chance *= trait.button || 1;
    var btn = chanceCount(chance);
    if (multiEffect && fx.chance('11')) btn += 1;
    if (double) btn *= 2;
    out.button = btn;
    if (matPct) notes.push('정원 수확량 +' + matPct + '% (별빛 단추 제외)');
    if (double) notes.push('수확 대성공 · 결과 2배');
    return { plant: plant, seed: seed, mats: out, notes: notes, earned: { button: btn }, buttonPct: chance };
  }

  function harvest(i, silent) {
    var g = G(), p = g.plots[i];
    if (!p || Date.now() < p.readyAt) return null;
    const old=structuredClone(g), oldBag=structuredClone(profile().workshop), t=g.tour;
    const guided=p.mentored && t?.currentStep===7 && !t.completed && t.tutorialPlotId===i;
    var res = rollHarvest(p);
    var bag = workshopBag(true);
    ['cotton', 'thread', 'cloth', 'button'].forEach(function (k) { addStock(k, res.mats[k], bag); });
    discover(g,p);
    const first=p.first;
    g.harvests++;
    g.plots[i]=null;
    if(guided){
      t.firstHarvestCompleted=true;
      Ethan.advance(t,8);
    }
    if(!save()){
      profile().garden=old;
      profile().workshop=oldBag;
      say('수확을 저장하지 못했어요. 다시 접속해 주세요.');
      return null;
    }
    /* 🌱 정원 수확 XP — 수확한 밭 정보로 서버에 청구한다(수확 결과 pushSave 는 청구 뒤에).
       서버가 아직 수확 전인 세이브의 밭 상태로 '그 씨앗이 그 시각에 심겨 있었다'를 확인한다. */
    queueHarvestXp({ plot: i, seed: p.seed, planted_at: p.plantedAt });
    window.ClawMastery?.harvest(p.seed);
    lastSig = '';
    render();
    var parts = [];
    ['cotton', 'thread', 'cloth', 'button'].forEach(function (k) {
      if (res.mats[k]) parts.push(MAT_NAME[k] + ' ' + res.mats[k]);
    });
    var cell = $('gdGrid') && $('gdGrid').querySelector('[data-plot="' + i + '"]');
    floatText(cell, parts.join(' · ') || '수확!', 'is-coin');
    if(guided){
      const result=document.createElement('dialog');
      result.className='game-sheet gd-sheet';
      result.innerHTML='<form method="dialog"><h2>'+res.plant.name+' 수확</h2><p>'+parts.join(' · ')+'</p><button class="btn primary">확인</button></form>';
      document.body.append(result);
      result.onclose=()=>result.remove();
      result.showModal();
    }else if (!silent) {
      sound(res.plant.grade === 'secret' ? 'gotSecret' : res.plant.grade === 'rare' ? 'gotRare' : 'gotCommon');
      xpToastBase = (first ? '🌼 새 꽃! ' : '🌼 ') + res.plant.name + ' 수확 · ' +
        (parts.length ? parts.join(' · ') : '재료 없음') + (res.notes.length ? ' (' + res.notes.join(' · ') + ')' : '');
      say(xpToastBase);
    }
    return res;
  }

  /* ---------- 일괄 기능 (BM 예정 · garden.bulk 로만 열린다) ---------- */
  function plantAll(seedId) {
    var g = G(), n = 0;
    for (var i = 0; i < g.unlocked; i++) {
      if (!g.plots[i] && g.seeds[seedId] > 0) { if (plantSeed(seedId, i)) n++; }
    }
    if (!n) say('심을 밭이나 씨앗이 없어요');
    return n;
  }
  function waterAll() {
    var g = G(), n = 0;
    for (var i = 0; i < D.PLOT_COUNT; i++) if (waterPlot(i, true)) n++;
    if (!n) { say('물을 줄 씨앗이 없어요 · 먼저 씨앗을 심어 주세요'); return 0; }
    save(); sound('drop'); lastSig = '';
    render();
    say('💧 ' + n + '칸에 물을 줬어요');
    return n;
  }
  function harvestAll() {
    var got = 0, mats = { cotton: 0, thread: 0, cloth: 0, button: 0 }, firsts = [];
    for (var i = 0; i < D.PLOT_COUNT; i++) {
      var r = harvest(i, true);
      if (!r) continue;
      got++;
      Object.keys(mats).forEach(function (k) { mats[k] += r.mats[k]; });
      if (G().dex[r.plant.id] === 1) firsts.push(r.plant.name);
    }
    if (!got) { say('아직 수확할 꽃이 없어요'); return 0; }
    render();
    sound('gotRare');
    xpToastBase = '🧺 ' + got + '송이 수확 · 몽글솜 ' + mats.cotton + ' · 실타래 ' + mats.thread +
      ' · 원단 ' + mats.cloth + (mats.button ? ' · 별빛 단추 ' + mats.button : '');
    say(xpToastBase);
    return got;
  }

  /* ---------- 물뿌리개 · 밭 ---------- */
  function upgradeCan() {
    if (window.ClawTools?.on) { openCanSheet(); return false; }
    var g = G(), next = g.can < 10 ? D.canByLevel(g.can + 1) : null;
    if (!next) { say('물뿌리개는 이미 최고 레벨이에요'); return false; }
    var lv = window.ClawMastery?.need('can', g.can) || 0;
    if (lv) { say('농사 Lv.' + lv + '에 강화할 수 있어요'); return false; }
    var coins = coinNow(), gems = stockOf('gem');
    if (coins < next.coins) { say('코인이 모자라요 · ' + fmt(next.coins) + '코인 필요'); sound('clawMiss'); return false; }
    if (gems < next.gems) { say('별빛 보석이 모자라요 · ' + next.gems + '개 필요 (도감 보상·공방)'); sound('clawMiss'); return false; }
    if (next.coins && !spend(next.coins)) return false;
    if (next.gems) {
      var bag = workshopBag(true);
      bag.stock.gem = Math.max(0, (bag.stock.gem || 0) - next.gems);
      bag.revision = (bag.revision || 0) + 1;
    }
    g.can += 1;
    save(); sound('ticket');
    render(); openCanSheet();
    say('💧 물뿌리개 Lv.' + g.can + '! 물 주면 성장 ×' + canMul(g.can));
    return true;
  }

  function unlockPlot(i) {
    var g = G();
    if (i < g.unlocked) return false;
    if (i !== g.unlocked) { say('앞쪽 밭부터 차례로 열 수 있어요'); return false; }
    var lv = window.ClawMastery?.need('plot', i) || 0;
    if (lv) { say('농사 Lv.' + lv + '에 열 수 있어요'); return false; }
    var cost = D.PLOT_UNLOCK_COSTS[i - D.FREE_PLOTS];
    if (coinNow() < cost) { say('코인이 모자라요 · ' + fmt(cost) + '코인 필요'); sound('clawMiss'); return false; }
    if (!spend(cost)) return false;
    g.unlocked = i + 1;
    save(); sound('ticket');
    closeSheet('gdUnlockSheet');
    lastSig = '';
    render();
    say('🪴 ' + (i + 1) + '번 밭을 열었어요!');
    return true;
  }

  /* =========================================================
     시트(모달)
     ========================================================= */
  function openSheet(id) {
    var d = $(id);
    if (!d || d.open) return;
    try { d.showModal(); } catch (e) { d.setAttribute('open', ''); }
  }
  function closeSheet(id) { var d = $(id); if (d && d.open) d.close(); }

  /* ---------- 씨앗 상점 (수량 구매 → 재고) ---------- */
  /* 물뿌리개 레벨이 낮으면 상점에서만 살 수 없다 — 이미 가진 씨앗을 심는 것은 언제나 자유 */
  function openSeedSheet() {
    var g = G(), list = $('gdSeedList'), sub = $('gdSeedSub');
    if (!list || !sub) return;
    sub.textContent = '씨앗을 사서 보관해 두고, 빈 밭을 눌러 심어요 · 개화 전까지 무슨 꽃인지 알 수 없어요';
    list.innerHTML = D.SEEDS.map(function (s) {
      var odds = D.GRADE_ORDER.filter(function (k) { return s.odds[k] > 0; }).map(function (k) {
        return D.GRADES[k].label + s.odds[k] + '%';
      }).join('·');
      var locked = canLv() < (s.reqCanLv || 1);
      var buy = locked
        ? '<div class="gd-seed-lock"><b>🔒 물뿌리개 Lv.' + s.reqCanLv + ' 해금</b></div>'
        : '<div class="gd-buy"><span class="gd-qty"><button type="button" data-step="-1" aria-label="줄이기">−</button><b>' +
          '<input type="number" min="1" max="99" value="1" aria-label="' + s.name + ' 수량">' +
          '</b><button type="button" data-step="1" aria-label="늘리기">＋</button></span>' +
          '<button type="button" class="gd-seed-buy" data-buy="' + s.id + '"><b>' + fmt(s.price) + '🪙</b><span>사기</span></button></div>';
      return '<article class="gd-seed' + (locked ? ' is-locked' : '') + '" data-seed="' + s.id + '">' +
        '<span class="gd-seed-art">' + imgOr(s.img) + seedArt(s) + '</span>' +
        '<div class="gd-seed-txt"><b>' + s.name + ' <em class="gd-own">보유 ' + (g.seeds[s.id] || 0) + '</em></b>' +
        '<small>' + s.line + '</small>' +
        '<em>' + odds + '</em></div>' + buy +
        '</article>';
    }).join('');
    openSheet('gdSeedSheet');
  }

  function buySeed(id, qty) {
    var g = G(), seed = D.seedById(id);
    qty = clamp(num(qty, 1), 1, 99);
    if (canLv() < (seed.reqCanLv || 1)) {
      say('🔒 물뿌리개 Lv.' + seed.reqCanLv + ' 해금 — 물뿌리개를 먼저 강화해 주세요');
      sound('clawMiss');
      return false;
    }
    var cost = seed.price * qty;
    if (coinNow() < cost) { say('코인이 모자라요 · ' + fmt(cost) + '코인 필요'); sound('clawMiss'); return false; }
    if (!spend(cost)) return false;
    g.seeds[seed.id] = (g.seeds[seed.id] || 0) + qty;
    save(); sound('tap');
    openSeedSheet();
    render();
    say('🌱 ' + seed.name + ' ' + qty + '개를 샀어요');
    return true;
  }

  /* ---------- 재료 판매 (정원 수확 재료 + 광산 원석 → 코인) ----------
     · 정원 재료: 몽글솜·실타래·자투리 원단 (workshop.stock)
     · 광산 재료: 일반 원석·무지개 원석 (mine.ore · mine.rainbow, MineData.MINE_SELL)
     · 별빛 단추·별빛 보석·유물·도안 조각처럼 핵심 재화는 팔지 않는다.
     정원 시트(#gdSellSheet)와 상점 판매 탭이 둘 다 이 sellMaterial 하나를 쓴다.
     한 번 누르면 바로 팔리는 1개 / 10개 / 전부 버튼 · 보유량을 다시 읽어 초과 판매와 연타를 막는다. */
  function sellMat(key) {
    if (D.SELL_MATS && D.SELL_MATS[key]) return D.SELL_MATS[key];
    var ms = mineSellData();
    return ms && ms.mats ? ms.mats[key] || null : null;
  }
  function sellPrice(key) {
    if (D.SELL_PRICES && D.SELL_PRICES[key]) return D.SELL_PRICES[key];
    var ms = mineSellData();
    return (ms && ms.prices && ms.prices[key]) || 0;
  }
  /* ---------- 황수정 귀걸이(t=2) 재료 판매 보너스 (2026-12-24) ----------
     · 가구 03·핫초코 03 같은 다른 03 출처는 섞지 않고 MineAccessories.citrinePct()만 읽는다
     · 상한 +30% · Math.floor 버림 — cotton 5×1.30=6.5→6 < 정가 7, thread 8×1.30=10.4→10 < 11,
       cloth 12×1.30=15.6→15 < 16 (round 면 16이 되어 정가와 같아지므로 반드시 floor) */
  var MAT_SELL_BONUS_CAP = 30;
  function matSellBonusPct() {
    try {
      var MA = window.MineAccessories;
      var p = (MA && typeof MA.citrinePct === 'function') ? Number(MA.citrinePct()) : 0;
      if (!isFinite(p) || p <= 0) return 0;
      return Math.min(MAT_SELL_BONUS_CAP, p);
    } catch (e) { return 0; }
  }
  /* pct 를 인자로 받으면 그 값으로, 생략하면 지금 황수정 귀걸이 보너스로 계산한다 */
  function matSellGain(price, qty, pct) {
    var p = (pct === undefined || pct === null) ? matSellBonusPct() : Number(pct);
    if (!isFinite(p) || p <= 0) p = 0;
    else p = Math.min(MAT_SELL_BONUS_CAP, p);
    return Math.floor(Number(price) * Number(qty) * (1 + p / 100) + 1e-9);
  }
  function fmtPct(p) { return String(Math.round(Number(p) * 100) / 100); }
  function sellEntry(key) {
    var m = sellMat(key);
    if (!m) return null;
    return { key: key, name: m.name, icon: m.icon || '', img: m.img || '', price: sellPrice(key), have: stockOf(key), bonusPct: matSellBonusPct() };
  }
  /* 상점 판매 탭이 읽는 목록 — 정원 재료·광산 재료를 나눠 돌려준다 */
  function sellCatalog() {
    var ms = mineSellData();
    return {
      garden: (D.SELL_ORDER || []).map(sellEntry).filter(Boolean),
      mine: ((ms && ms.order) || []).map(sellEntry).filter(Boolean),
    };
  }
  function sellSheetHTML() {
    var html = '<div class="gd-sell-wallet"><span>🪙 보유 코인</span><b id="gdSellCoins">' + fmt(coinNow()) + '</b></div>';
    var pct = matSellBonusPct();
    var pctTag = pct > 0 ? '<em class="gd-sell-bonus">💍 +' + fmtPct(pct) + '%</em>' : '';
    D.SELL_ORDER.forEach(function (key) {
      var m = D.SELL_MATS[key], price = sellPrice(key), have = stockOf(key);
      var off = have < 1 ? ' disabled' : '';
      var g1 = matSellGain(price, 1, pct), g10 = matSellGain(price, 10, pct), gall = matSellGain(price, Math.max(0, have), pct);
      html += '<article class="gd-sell-card' + (have ? '' : ' is-empty') + '" data-sell-mat="' + key + '">' +
        '<span class="gd-sell-art"><em aria-hidden="true">' + m.icon + '</em>' + imgOr(m.img) + '</span>' +
        '<div class="gd-sell-txt"><b>' + m.name + '</b>' +
          '<em class="gd-sell-have">보유 ' + fmt(have) + '개</em>' +
          '<small>개당 ' + fmt(price) + '🪙' + pctTag + '</small></div>' +
        '<div class="gd-sell-btns">' +
          '<button type="button" class="gd-sell-btn" data-sell="' + key + '" data-qty="1"' + off + '><b>1개</b><i>+' + fmt(g1) + '🪙</i></button>' +
          '<button type="button" class="gd-sell-btn" data-sell="' + key + '" data-qty="10"' + (have < 10 ? ' disabled' : '') + '><b>10개</b><i>+' + fmt(g10) + '🪙</i></button>' +
          '<button type="button" class="gd-sell-btn gd-sell-all" data-sell="' + key + '" data-qty="all"' + off + '><b>전부</b><i>+' + fmt(gall) + '🪙</i></button>' +
        '</div></article>';
    });
    return html;
  }
  function renderSellSheet() {
    var list = $('gdSellList'), sub = $('gdSellSub');
    if (!list) return;
    if (sub) sub.textContent = '정원에서 수확한 재료를 코인으로 팔아요 · 버튼을 누르면 바로 팔리고 코인이 들어와요';
    list.innerHTML = sellSheetHTML();
  }
  function openSellSheet() { renderSellSheet(); openSheet('gdSellSheet'); }

  /* ---------- 로그인한 계정의 판매는 서버가 한다 ----------
     세이브를 먼저 올리고 → 서버가 재료를 빼고 코인을 주고 → 서버 상태를 다시 받는다.
     · 기기가 코인을 더하지 않으므로 많이 팔아도 저장할 때 깎이지 않고, 두 기기에서 같은 재료를 팔아도 한 번만 팔린다
     · 답을 못 받으면 같은 번호로 다시 보내서 두 번 팔지 않는다
     · 기다리는 사이 로그아웃하거나 계정이 바뀌면 요청하지 않고, 늦은 답도 쓰지 않는다 */
  var selling = false, saleRefs = {};
  /* 팔렸지만 바뀐 보유량을 아직 못 받은 판매 { id, token, seq } — 받을 때까지 재료를 더 팔지 않는다. 계정이 바뀌면 상관없다 */
  var saleWait = null;
  function saleBehind() {
    var a = saleAccount(), w = saleWait;
    if (w && a && a.id === w.id && a.token === w.token && Number(a.save_seq) < w.seq) return true;
    if (!w || a) saleWait = null;
    return false;
  }
  function saleRender() {
    render();
    if ($('gdSellSheet') && $('gdSellSheet').open) renderSellSheet();
  }
  /* 새로 받기만 한다. 판매 요청은 다시 보내지 않는다 */
  function saleCatchUp() {
    var w = saleWait;
    selling = true;
    return window.ClawCloud.refresh().catch(function () {}).then(function () {
      var a = saleAccount();
      selling = false;
      if (!a || a.id !== w.id || a.token !== w.token) return 0;
      if (saleBehind()) { sound('clawMiss'); say('판매는 끝났어요 · 보유량을 아직 못 받았어요. 연결을 확인해 주세요'); }
      else say('보유량을 새로 받았어요. 확인하고 다시 팔아 주세요');
      saleRender();
      return 0;
    });
  }
  function saleAccount() { var c = window.ClawCloud; return (c && c.rpcRaw && c.account) || null; }
  function sellOnServer(key, qty, m) {
    var c = window.ClawCloud, seller = saleAccount(), id = seller.id, token = seller.token, slot = id + ':' + key + ':' + qty;
    var ref = saleRefs[slot] || (saleRefs[slot] = 'sale_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10));
    function same() { var a = saleAccount(); return !!a && a.id === id && a.token === token; }
    selling = true;
    return c.pushSave().then(function (s) {
      if (!same()) return null;
      if (s && s.conflict) return { ok: false, error: 'short' };
      if (!s || !s.ok) return null;
      return c.rpcRaw('sell_material', { p_player_id: id, p_token: token, p_item: key, p_qty: qty, p_ref: ref }).then(function (r) { return r && r.ok ? r.data : null; });
    }).then(function (d) {
      if (!same()) return 0;
      if (!d) { sound('clawMiss'); say('연결을 확인한 뒤 다시 시도해 주세요'); return 0; }
      delete saleRefs[slot];
      return c.refresh().then(function () {
        /* 판매 전에 시작된 새로 받기에 얹혔으면 한 번 더 받는다 */
        var a = saleAccount();
        return same() && Number(a.save_seq) < Number(d.save_seq) ? c.refresh() : null;
      }).then(function () {
        if (!same()) return 0;
        if (d.ok === true) {
          saleWait = { id: id, token: token, seq: Number(d.save_seq) };
          if (saleBehind()) { say('판매는 끝났어요 · 보유량을 아직 못 받았어요. 연결을 확인해 주세요'); return 0; }
        }
        if (d.ok !== true) { sound('clawMiss'); say('보유량이 바뀌었어요. 다시 확인해 주세요.'); return 0; }
        if (d.duplicate) { say('이미 판매됐어요 · 보유량을 확인해 주세요'); return 0; }
        soldOut(m, qty, Number(d.coins), Number(d.pct));
        return Number(d.coins);
      });
    }).catch(function () { if (same()) say('연결을 확인한 뒤 다시 시도해 주세요'); return 0; }).then(function (gain) {
      selling = false;
      saleRender();
      return gain;
    });
  }
  function soldOut(m, qty, gain, pct) {
    sound('gotCommon');
    say('🪙 ' + m.name + ' ' + qty + '개를 팔아 ' + fmt(gain) + '코인을 받았어요' + (pct > 0 ? ' · 💍 +' + fmtPct(pct) + '%' : ''));
  }

  /* qty 에 'all' 을 넘기면 지금 보유량을 다시 읽어 전부 판다(상점 판매 탭·정원 시트 공용)
     손님은 바로 받은 코인을, 로그인한 계정은 서버 답을 기다리는 Promise 를 돌려준다 */
  function sellMaterial(key, qty) {
    var m = sellMat(key), price = sellPrice(key);
    if (!m || !price || selling) return 0;
    if (saleAccount() && saleBehind()) return saleCatchUp();
    var isMine = MINE_SELL_KEYS.indexOf(key) >= 0;
    var bag = isMine ? null : workshopBag(false);
    var have = stockOf(key);
    if (qty === 'all') qty = have;
    qty = Math.floor(Number(qty));
    if (!(qty >= 1) || have < 1) { sound('clawMiss'); say('팔 수 있는 재료가 없어요'); return 0; }
    if (qty > have) { sound('clawMiss'); say('보유한 재료보다 많이 팔 수 없어요'); return 0; }
    if (saleAccount()) return sellOnServer(key, qty, m);
    if (isMine ? !minePiece() : (!bag || !bag.stock)) { sound('clawMiss'); say('팔 수 있는 재료가 없어요'); return 0; }
    var pct = matSellBonusPct();
    var gain = matSellGain(price, qty, pct);
    if (isMine) {
      var mm = minePiece();
      mm[key] = Math.max(0, have - qty);
      earn(gain);                     /* changeCoins + 기기 저장 + 지갑 HUD 갱신 */
      try { if (window.MineLink && window.MineLink.save) window.MineLink.save(); } catch (e) {}
    } else {
      bag.stock[key] = have - qty;
      bag.revision = (bag.revision || 0) + 1;
      earn(gain);                     /* changeCoins + 기기 저장 + 지갑 HUD 갱신 */
    }
    try { if (window.ClawCloud && window.ClawCloud.pushSave) window.ClawCloud.pushSave(); } catch (e) {}
    render();
    if ($('gdSellSheet') && $('gdSellSheet').open) renderSellSheet();
    soldOut(m, qty, gain, pct);
    return gain;
  }

  /* ---------- 빈 밭 → 가진 씨앗 고르기 ---------- */
  var pickTarget = null;
  function openSeedPick(plotIndex) {
    pickTarget = plotIndex;
    var g = G(), body = $('gdPickBody'), sub = $('gdPickSub');
    if (!body || !sub) return;
    sub.textContent = (plotIndex + 1) + '번 밭에 심을 씨앗을 골라요 · 심으면 1개를 써요';
    var any = seedTotal() > 0;
    body.innerHTML = (any ? '' : '<p class="gd-empty-pick">보유한 씨앗이 없어요.<br>씨앗 상점에서 먼저 사 주세요.</p>') +
      D.SEEDS.map(function (s) {
        var n = g.seeds[s.id] || 0;
        return '<article class="gd-seed is-pick' + (n ? '' : ' is-none') + '">' +
          '<span class="gd-seed-art">' + imgOr(s.img) + seedArt(s) + '</span>' +
          '<div class="gd-seed-txt"><b>' + s.name + '</b><small>' + s.line + '</small><em>보유 ' + n + '개</em></div>' +
          '<button type="button" class="gd-seed-buy" data-plant="' + s.id + '"' + (n ? '' : ' disabled') + '>심기</button>' +
          '</article>';
      }).join('') +
      '<button type="button" class="gd-big gd-shop-link" id="gdPickShop">🌱 씨앗 상점 열기</button>';
    openSheet('gdSeedPickSheet');
    var link = $('gdPickShop');
    if (link) link.onclick = function () { closeSheet('gdSeedPickSheet'); openSeedSheet(); };
  }

  /* ---------- 물뿌리개 강화 ---------- */
  function openCanSheet() {
    var g = G(), body = $('gdCanBody');
    if (window.ToolSheet?.open('can', render)) return;
    if (!body) return;
    var lv = g.can, cur = D.canByLevel(lv), next = lv < 10 ? D.canByLevel(lv + 1) : null;
    var coins = coinNow(), gems = stockOf('gem'), lock = next ? window.ClawMastery?.need('can', lv) || 0 : 0;
    body.innerHTML = '<div class="gd-cannow">' +
      '<span class="gd-cannow-art">' + imgOr(cur.img) + canArt(lv) + '</span>' +
      '<div><b>' + cur.name + ' Lv.' + lv + '</b><small>물을 주면 남은 성장 시간 ÷ ' + cur.mul + '</small></div></div>' +
      (next
        ? '<p class="gd-cannext">다음 <b>Lv.' + (lv + 1) + '</b> · ' + next.name +
          '<br>물 주면 성장 ×' + next.mul + ' (지금 ×' + cur.mul + ')' +
          '<br>비용 ' + fmt(next.coins) + '🪙' + (next.gems ? ' + ' + GEM_ICO + next.gems + ' (보유 ' + GEM_ICO + fmt(gems) + ')' : '') + '</p>' +
          '<button type="button" class="gd-big" id="gdCanBuy"' + (lock || coins < next.coins || gems < next.gems ? ' disabled' : '') + '>' + (lock ? '🔒 농사 Lv.' + lock : '강화하기') + '</button>'
        : '<p class="gd-cannext is-max">최고 레벨이에요 ✨</p>') +
      '<div class="gd-canlooks">' + [1, 3, 5, 7, 9].map(function (base) {
        var l = D.canByLevel(base);
        return '<span class="gd-canlook"><span>' + imgOr(l.img) + '</span><small>Lv.' + base + '~' + (base + 1) + '</small></span>';
      }).join('') + '</div>';
    openSheet('gdCanSheet');
    var buy = $('gdCanBuy');
    if (buy) buy.addEventListener('click', upgradeCan, { once: true });
  }

  function openUnlockSheet(i) {
    var g = G(), body = $('gdUnlockBody');
    if (!body) return;
    var next = g.unlocked;
    if (i !== next) {
      body.innerHTML = '<p class="gd-unlock-sub">' + (i + 1) + '번 밭은 아직 열 수 없어요.<br>' +
        (next < D.PLOT_COUNT ? '먼저 <b>' + (next + 1) + '번 밭</b>을 열어 주세요.' : '모든 밭을 열었어요!') + '</p>';
      openSheet('gdUnlockSheet');
      return;
    }
    var cost = D.PLOT_UNLOCK_COSTS[i - D.FREE_PLOTS], lv = window.ClawMastery?.need('plot', i) || 0;
    body.innerHTML = '<div class="gd-unlock-art">' + imgOr(D.ASSETS.plot.locked) + plotFallbackArt('locked') + '</div>' +
      '<p class="gd-unlock-sub"><b>' + (i + 1) + '번 밭</b>을 열면 꽃을 한 송이 더 심을 수 있어요.<br>' +
      '지금 ' + g.unlocked + '칸 → ' + (g.unlocked + 1) + '칸</p>' +
      '<button type="button" class="gd-big" id="gdUnlockBuy"' + (lv || coinNow() < cost ? ' disabled' : '') + '>' + (lv ? '🔒 농사 Lv.' + lv : '밭 열기 · ' + fmt(cost) + '🪙') + '</button>';
    openSheet('gdUnlockSheet');
    var buy = $('gdUnlockBuy');
    if (buy) buy.addEventListener('click', function () { unlockPlot(i); }, { once: true });
  }

  /* ---------- 정원 도감 + 등급 완성 보상 ---------- */
  function rewardText(r) {
    var out = [];
    if (r.coins) out.push(fmt(r.coins) + '코인');
    if (r.gems) out.push('별빛 보석 ' + r.gems + '개');
    if (r.seeds) Object.keys(r.seeds).forEach(function (id) {
      out.push(D.seedById(+id).name + ' ' + r.seeds[id] + '개');
    });
    if (r.title) out.push('칭호 「꽃의 마법사」');
    return out.join(' + ');
  }
  function rewardDone(key) {
    var g = G();
    if (key === 'all') return dexCount() >= D.PLANTS.length;
    return dexGradeCount(key) >= D.plantsByGrade(key).length;
  }
  function claimDexReward(key) {
    var g = G(), r = D.DEX_REWARDS[key];
    if (!r) return false;
    if (!rewardDone(key)) { say('아직 도감을 다 모으지 못했어요'); return false; }
    if (g.dexRewards[key]) { say('이미 받은 보상이에요'); return false; }
    if (r.coins) earn(r.coins);
    if (r.gems) addStock('gem', r.gems);
    if (r.seeds) Object.keys(r.seeds).forEach(function (id) { g.seeds[id] = (g.seeds[id] || 0) + r.seeds[id]; });
    if (r.title === FLOWER_TITLE) syncFlowerTitle(g);   /* 전체 보상의 칭호도 영구 소장으로 적는다 */
    g.dexRewards[key] = true;
    save(); sound('gotSecret');
    openDex();
    render();
    say('🎁 도감 보상 · ' + rewardText(r));
    return true;
  }

  function openDex() {
    var g = G(), body = $('gdDexBody');
    if (!body) return;
    var total = D.PLANTS.length, got = dexCount();
    var html = '<p class="gd-dex-top">도감 <b>' + got + '</b>/' + total + ' · 수확 <b>' + fmt(g.harvests) + '</b>번' +
      (got === total ? ' · <b class="gd-done">모두 모았어요! ✨</b>' : '') + '</p>';
    /* 등급 완성 보상 */
    html += '<section class="gd-dex-rewards"><h3>🎁 등급 완성 보상</h3>';
    ['common', 'uncommon', 'rare', 'secret', 'all'].forEach(function (key) {
      var r = D.DEX_REWARDS[key], done = rewardDone(key), claimed = !!g.dexRewards[key];
      var cur = key === 'all' ? got : dexGradeCount(key);
      var goal = key === 'all' ? total : D.plantsByGrade(key).length;
      html += '<div class="gd-rw' + (done ? ' is-done' : '') + (claimed ? ' is-claimed' : '') + '">' +
        '<b>' + r.label + ' <i>' + cur + '/' + goal + '</i></b>' +
        '<small>' + rewardText(r) + '</small>' +
        (claimed ? '<span class="gd-rw-state">수령 완료</span>'
          : '<button type="button" class="gd-rw-btn" data-claim="' + key + '"' + (done ? '' : ' disabled') + '>받기</button>') +
        '</div>';
    });
    html += '</section>';
    D.GRADE_ORDER.forEach(function (gk) {
      var grade = D.GRADES[gk], list = D.plantsByGrade(gk);
      var have = list.filter(function (p) { return g.dex[p.id]; }).length;
      html += '<section class="gd-dex-group"><h3><i style="--g:' + grade.color + '">' + grade.label + '</i>' +
        '<span>' + grade.name + '</span><b>' + have + '/' + list.length + '</b></h3><div class="gd-dex-grid">';
      list.forEach(function (p) {
        var n = g.dex[p.id] || 0;
        html += '<button type="button" class="gd-dex-cell' + (n ? ' is-got' : '') + '" data-dex="' + p.id + '" aria-label="' +
          (n ? p.name + ' · 개화 ' + n + '회' : '아직 발견하지 못한 식물') + '">' +
          '<span class="gd-dex-art">' + (n ? imgOr(plantImg(p.id)) + plantArt(p) : '<span style="display:block;position:absolute;inset:0;filter:brightness(0)">'+imgOr(plantImg(p.id))+plantArt(p)+'</span>') + '</span>' +
          '<span class="gd-dex-name">' + (n ? p.name : '???') + '</span>' +
          (n ? '<span class="gd-dex-n">' + n + '회</span>' : '') + '</button>';
      });
      html += '</div></section>';
    });
    body.innerHTML = html;
    openSheet('gdDexSheet');
  }

  function openPlant(id) {
    var g = G(), def = D.plantById(id), body = $('gdPlantBody');
    if (!body || !def) return;
    var grade = D.GRADES[def.grade], n = g.dex[id] || 0, trait = D.traitOf(def);
    var title = $('gdPlantTitle');
    if (title) title.textContent = def.name;
    body.innerHTML = '<div class="gd-detail-art' + (n ? ' is-got' : '') + '">' +
      (n ? imgOr(plantImg(id)) + plantArt(def) : plantArt(null)) + '</div>' +
      '<p class="gd-detail-grade" style="--g:' + grade.color + '">' + grade.label + ' ' + grade.name + ' · ' + trait.name + '</p>' +
      '<p class="gd-detail-desc">' + (n ? def.desc : '아직 발견하지 못한 식물이에요. 씨앗을 심고 기다리면 무슨 꽃이 필지 알 수 있어요.') + '</p>' +
      '<p class="gd-detail-trait">생산 특성 · ' + trait.line + ' / 기본 수확 ' + yieldText(def.grade) + '</p>' +
      '<p class="gd-detail-count">' + (n ? '지금까지 <b>' + n + '</b>번 피었어요' + (g.discoveredAt?.[id] ? ' · 첫 발견 '+new Date(g.discoveredAt[id]).toLocaleDateString('ko-KR') : '') : '정원 도감에서 잠금 상태예요') + '</p>' +
      '<button type="button" class="gd-big" data-dismiss>확인</button>';
    openSheet('gdPlantSheet');
  }
  function yieldText(grade) {
    var r = D.GRADE_YIELD[grade];
    var p = [];
    if (r.cotton[1]) p.push('몽글솜 ' + r.cotton[0] + '~' + r.cotton[1]);
    if (r.thread[1]) p.push('실타래 ' + r.thread[0] + '~' + r.thread[1]);
    if (r.cloth[1]) p.push('원단 ' + r.cloth[0] + '~' + r.cloth[1]);
    return p.join(' · ');
  }

  /* =========================================================
     이벤트
     ========================================================= */
  function bind() {
    var grid = $('gdGrid');
    if (grid) grid.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-plot]');
      if (!btn || !btn.closest('#gdGrid')) return;
      var i = Number(btn.getAttribute('data-plot'));
      var g = G();
      if (i >= g.unlocked) { sound('tap'); openUnlockSheet(i); return; }
      var p = g.plots[i];
      if (!p) { sound('tap'); openSeedPick(i); return; }
      var st = stageOf(p);
      if (st === 'bloomed') { harvest(i); return; }
      if (!p.wateredAt) { water(i); return; }
      sound('tap');
      say('🌱 씨앗이 자라고 있어요 · ' + timeText(p.readyAt - Date.now()) + ' 뒤에 필 거예요');
    });

    var shop = $('gdShopBtn');
    if (shop) shop.addEventListener('click', function () { sound('tap'); openSeedSheet(); });
    var dex = $('gdDexBtn');
    if (dex) dex.addEventListener('click', function () { sound('tap'); openDex(); });
    var sellBtn = $('gdSellBtn');
    if (sellBtn) sellBtn.addEventListener('click', function () { sound('tap'); openSellSheet(); });
    var sellList = $('gdSellList');
    if (sellList) sellList.addEventListener('click', function (e) {
      var b = e.target.closest('[data-sell]');
      if (!b || b.disabled) return;
      var key = b.getAttribute('data-sell'), q = b.getAttribute('data-qty');
      if (saleAccount()) sellList.querySelectorAll('[data-sell]').forEach(function (x) { x.disabled = true; });
      sellMaterial(key, q === 'all' ? 'all' : Number(q));
    });
    var wa = $('gdWaterAll');
    if (wa) wa.addEventListener('click', waterAll);
    var ha = $('gdHarvestAll');
    if (ha) ha.addEventListener('click', harvestAll);
    var up = $('gdCanUp');
    if (up) up.addEventListener('click', function () { sound('tap'); openCanSheet(); });

    var seedList = $('gdSeedList');
    if (seedList) {
      seedList.addEventListener('click', function (e) {
        var step = e.target.closest('[data-step]');
        var art = e.target.closest('.gd-seed');
        if (step && art) {
          var input = art.querySelector('input');
          input.value = clamp(num(input.value, 1) + Number(step.getAttribute('data-step')), 1, 99);
          return;
        }
        var buy = e.target.closest('[data-buy]');
        if (!buy) return;
        var card = buy.closest('.gd-seed');
        buySeed(Number(buy.getAttribute('data-buy')), card ? card.querySelector('input').value : 1);
      });
    }
    var pickBody = $('gdPickBody');
    if (pickBody) pickBody.addEventListener('click', function (e) {
      var b = e.target.closest('[data-plant]');
      if (!b) return;
      plantSeed(Number(b.getAttribute('data-plant')), pickTarget);
    });
    var dexBody = $('gdDexBody');
    if (dexBody) dexBody.addEventListener('click', function (e) {
      var claim = e.target.closest('[data-claim]');
      if (claim) { claimDexReward(claim.getAttribute('data-claim')); return; }
      var cell = e.target.closest('[data-dex]');
      if (cell) openPlant(cell.getAttribute('data-dex'));
    });

    ['gdSeedSheet', 'gdCanSheet', 'gdDexSheet', 'gdPlantSheet', 'gdUnlockSheet', 'gdSeedPickSheet', 'gdSellSheet'].forEach(function (id) {
      var d = $(id);
      if (!d) return;
      d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
    });

    document.addEventListener('claw:screen', function (e) {
      if (e.detail && e.detail.name === 'garden') start();
      else stop();
    });
  }

  /* ---------- 화면 들어가기/나가기 ---------- */
  function start() {
    active = true;
    blooms();
    lastSig = '';
    render();
    setTimeout(layoutGlow, 60);
    setTimeout(layoutGlow, 320);
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = setInterval(function () {
      if (!active) return;
      blooms();
      renderPlots(false);
      renderSum();
      renderCan();
    }, 1000);
  }
  function stop() {
    active = false;
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    renderBadge();
  }

  setInterval(function () { try { if (!active) renderBadge(); } catch (e) {} }, 15000);

  window.addEventListener('resize', layoutGlow);
  window.addEventListener('orientationchange', function () { setTimeout(layoutGlow, 120); });
  (function () {
    var bg = document.querySelector('#screen-garden .gd-bg');
    if (bg) { bg.addEventListener('load', layoutGlow); if (bg.complete) layoutGlow(); }
  })();

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
  try { renderBadge(); } catch (e) {}
  loadPlantManifest();

  window.ClawGarden = {
    open: function () { try { game().showScreen('garden'); } catch (e) {} },
    render: render, renderBadge: renderBadge,
    ensureFlowerTitle: ensureFlowerTitle,
    garden: G, save: save, foodGrowth: applyFoodGrowth, stageOf: stageOf, baseMs: baseMs,
    plant: plantSeed, water: water, harvest: harvest,
    /* 일괄 — BM 해금 시 garden.bulk = true 로 켠다 */
    plantAll: plantAll, waterAll: waterAll, harvestAll: harvestAll,
    setBulk: function (on) { G().bulk = !!on; save(); renderBulk(); return !!on; },
    rollHarvest: rollHarvest,
    upgradeCan: upgradeCan, unlockPlot: unlockPlot,
    openSeedSheet: openSeedSheet, openSeedPick: openSeedPick, openDex: openDex, openCanSheet: openCanSheet,
    openSellSheet: openSellSheet, sell: sellMaterial, sellPrice: sellPrice,
    sellCatalog: sellCatalog, sellEntry: sellEntry, sellHave: stockOf,
    sellGain: matSellGain, sellBonusPct: matSellBonusPct, sellBonusCap: MAT_SELL_BONUS_CAP,
    buySeed: buySeed, claimDexReward: claimDexReward, rewardDone: rewardDone,
    readyCount: readyCount, dexCount: dexCount, dexGradeCount: dexGradeCount,
    art: { plant: plantArt, stage: stageArt, can: canArt, seed: seedArt },
  };
})();
