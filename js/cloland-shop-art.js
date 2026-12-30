/* 기념품점 시험판 그림 — 가구 8장·상품 24장은 assets/cloland, 바닥·벽지 단추만 코드로 그린다.
   외형 1~5 의 가구 색은 단계별 원화가 오기 전까지 쓰는 임시 색 입히기다. */
(function () {
  'use strict';
  /* [나무, 나무 어두운 면, 판, 판 테두리, 꽃] · 0 기본, 1~5 은 Lv.10·20·30·40·50 외형 */
  var SKINS = [['#9a5f45', '#6d3f2f', '#8fa283', '#d9b978', '#eb8f8f'], ['#c69a6b', '#94693f', '#f3e4cb', '#c99b5b', '#f0a3a0'], ['#e9c3c9', '#c08c98', '#fff3ee', '#e0b26a', '#e8728f'],
    ['#8aa7a0', '#587a74', '#e3efe6', '#cfae69', '#f2a7b5'], ['#8d7bb0', '#5f4e84', '#ddd3ee', '#e6c46f', '#f1a9d0'], ['#f3e6c8', '#c8a45a', '#fffaf0', '#d8a43c', '#e36f86']];
  function flower(x, y, r, c) { var o = ''; for (var i = 0; i < 5; i++) { var a = i * 1.257 - 1.57; o += '<circle cx="' + (x + Math.cos(a) * r * .62).toFixed(1) + '" cy="' + (y + Math.sin(a) * r * .62).toFixed(1) + '" r="' + r * .52 + '" fill="' + c + '"/>'; } return o + '<circle cx="' + x + '" cy="' + y + '" r="' + r * .36 + '" fill="#f7d98a"/>'; }
  function rect(x, y, w, h, r, f, s, sw) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '" fill="' + f + '"' + (s ? ' stroke="' + s + '" stroke-width="' + (sw || 2) + '"' : '') + '/>'; }
  function svg(w, h, body) { return '<svg viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">' + body + '</svg>'; }
  var draw = {
    floor: function (c) { return svg(60, 60, rect(4, 4, 52, 52, 6, '#fff7ef', c[1]) + '<path d="M4 4h26v26H4zM30 30h26v26H30z" fill="' + c[4] + '" opacity=".75"/>'); },
    wall: function (c) { return svg(60, 60, rect(4, 4, 52, 52, 6, c[2], c[1]) + flower(20, 20, 7, c[4]) + flower(41, 38, 7, c[4])); }
  };
  var TINT = ['', 'sepia(.45) saturate(1.1)', 'sepia(.3) hue-rotate(-40deg) saturate(1.25)', 'hue-rotate(75deg) saturate(.8)', 'hue-rotate(195deg) saturate(.85)', 'sepia(.3) saturate(1.5) brightness(1.06)'];
  function img(name, css) { return '<img class="art" src="assets/cloland/' + name + '.webp" alt="" draggable="false"' + (css ? ' style="' + css + '"' : '') + '>'; }
  /* 상품 그림(256×256)에서 실제로 보이는 곳 [x, y, 폭, 높이]. 미니어처는 받침 위 인형 자리까지 */
  var SEEN = { postcard: [15, 41, 226, 174], bouquet: [38, 15, 179, 226], badge: [16, 15, 223, 226], bookmark: [59, 15, 138, 226], sticker: [15, 15, 226, 225], keyring: [52, 15, 151, 226], mug: [15, 31, 226, 193], candle: [29, 15, 197, 226],
    notebook: [16, 15, 224, 226], mirror: [22, 15, 212, 226], medal: [58, 15, 140, 226], tape: [15, 53, 226, 149], wreath: [15, 19, 226, 218], pouch: [15, 47, 226, 162], brooch: [15, 40, 226, 174], perfume: [50, 15, 155, 226], plate: [15, 15, 226, 225],
    ring: [15, 15, 226, 226], crystal: [34, 15, 188, 226], mini: [15, 15, 226, 226], necklace: [38, 15, 180, 226], castle: [15, 25, 226, 205], musicbox: [34, 15, 188, 226], snowglobe: [37, 15, 182, 226] };
  /* 빈 틀에 인형이 들어갈 자리 [x, y, 폭, 높이, 아래 맞춤] */
  var HOLE = { badge: [48, 48, 160, 160], keyring: [70, 116, 116, 102], pouch: [43, 70, 170, 122], mini: [35, 15, 186, 172, 1], mug: [44, 67, 106, 119], sticker: [50, 49, 146, 144], notebook: [68, 47, 144, 162], plate: [65, 65, 126, 126] };
  /* 인형 그림의 투명 여백 — 처음 쓸 때 한 번만 재고 기억한다. [전체 폭, 전체 높이, x, y, 폭, 높이] */
  var boxes = {};
  function pc(v) { return (v / 2.56).toFixed(2) + '%'; }
  function fitDoll(id, b) { var h = HOLE[id], k = Math.min(h[2] / b[4], h[3] / b[5]); return 'width:' + pc(b[0] * k) + ';height:' + pc(b[1] * k) + ';left:' + pc(h[0] + (h[2] - b[4] * k) / 2 - b[2] * k) + ';top:' + pc(h[1] + (h[3] - b[5] * k) / (h[4] ? 1 : 2) - b[3] * k); }
  function measure(src) {
    if (boxes[src]) return; boxes[src] = 'wait';
    var im = new Image();
    im.onload = function () {
      var W = im.naturalWidth, H = im.naturalHeight, b = [W, H, 0, 0, W, H], n = Math.min(1, 128 / Math.max(W, H)), w = Math.max(1, Math.round(W * n)), h = Math.max(1, Math.round(H * n)), c = document.createElement('canvas');
      try {
        c.width = w; c.height = h; var g = c.getContext('2d'); g.drawImage(im, 0, 0, w, h);
        var d = g.getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 >= 0) b = [W, H, x0 / w * W, y0 / h * H, (x1 + 1 - x0) / w * W, (y1 + 1 - y0) / h * H];
      } catch (e) {}
      boxes[src] = b;
      document.querySelectorAll('.goods>img[data-fit]').forEach(function (n) { if (n.getAttribute('src') === src) { n.style.cssText = fitDoll(n.dataset.fit, b); n.removeAttribute('data-fit'); } });
    };
    im.onerror = function () { delete boxes[src]; };
    im.src = src;
  }
  /* 상품 한 개 — 보이는 부분이 칸(--s)에 꼭 맞게. 화면 단추는 가운데, stand 는 진열대 바닥에 붙인다 */
  function goods(id, doll, stand) {
    var b = SEEN[id], k = 1 / Math.max(b[2], b[3]), over = '';
    if (HOLE[id] && doll) { var known = Array.isArray(boxes[doll]); over = '<img src="' + doll + '" alt="" draggable="false" ' + (known ? 'style="' + fitDoll(id, boxes[doll]) + '"' : 'data-fit="' + id + '"') + '>'; if (!known) measure(doll); }
    return '<span class="item"><i class="goods" style="width:' + (25600 * k).toFixed(2) + '%;left:' + (50 - (b[0] + b[2] / 2) * k * 100).toFixed(2) + '%;top:' + (stand ? 100 - (b[1] + b[3]) * k * 100 : 50 - (b[1] + b[3] / 2) * k * 100).toFixed(2) + '%">' + img('goods-' + id) + over + '</i></span>';
  }
  window.ClolandShopArt = { goods: goods, front: function () { return img('glass-front'); }, draw: function (id, skin) { return draw[id] ? draw[id](SKINS[skin] || SKINS[0]) : img(id, TINT[skin] && 'filter:' + TINT[skin]); }, swatch: function (n) { return SKINS[n]; } };
})();
