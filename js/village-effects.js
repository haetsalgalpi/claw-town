(() => {
  const host = document.querySelector("#screen-map .atlas");
  if (!host) return;
  const c = document.createElement("canvas"),
    g = c.getContext("2d");
  c.setAttribute("aria-hidden", "true");
  c.dataset.fx = "petals";
  c.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1";
  host.append(c);
  const motion = matchMedia("(prefers-reduced-motion: reduce)"),
    period = 20;
  let seed = 11,
    rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function tile(bubble) {
    const e = document.createElement("canvas");
    e.width = e.height = 100;
    const a = e.getContext("2d");
    a.translate(50, 50);
    if (bubble) {
      const bg = a.createRadialGradient(3, -3, 10, 0, 0, 46);
      bg.addColorStop(0, "#d9f8ff08");
      bg.addColorStop(0.68, "#b5eaff18");
      bg.addColorStop(0.92, "#d8bbff52");
      bg.addColorStop(1, "#fff9");
      a.beginPath();
      a.arc(0, 0, 45, 0, 7);
      a.fillStyle = bg;
      a.fill();
      const edge = a.createLinearGradient(-30, -42, 24, 44);
      [
        "#ffffff",
        "#ffcce9",
        "#a6f8ff",
        "#fff6b6",
        "#ffa7ef",
        "#c5fdff",
      ].forEach((col, i) => edge.addColorStop(i / 5, col));
      a.lineWidth = 3.8;
      a.strokeStyle = edge;
      a.stroke();
      for (let [r, s, t, w, col] of [
        [37, 3.84, 4.44, 6, "white"],
        [39, 0.54, 1.35, 4, "#ffecff"],
        [38, 1.65, 2.38, 3, "#89faff"],
      ]) {
        a.beginPath();
        a.arc(0, 0, r, s, t);
        a.lineCap = "round";
        a.lineWidth = w;
        a.strokeStyle = col;
        a.stroke();
      }
      a.beginPath();
      a.arc(-33, -14, 4, 0, 7);
      a.fillStyle = "white";
      a.fill();
    }
    return e;
  }
  // PR #29 미리보기의 벚꽃잎·꽃 아틀라스(768×512). 낱개 모양을 잘라 회전·흔들림을 준다.
  const atlas = new Image();
  atlas.src = "assets/village/day/petals-atlas.webp";
  const crops = [
    [165, 177, 119, 118],
    [1245, 66, 111, 83],
    [313, 398, 97, 61],
    [801, 482, 152, 135],
    [286, 716, 134, 124],
    [838, 840, 139, 106],
    [1044, 637, 83, 53],
    [432, 80, 219, 212],
    [1071, 235, 202, 182],
  ];
  let tiles = [atlas, tile(true)],
    lists = tiles.map((_, i) =>
      Array.from({ length: i ? 42 : 72 }, () => ({
        x: rand(),
        y: rand(),
        p: rand() * 6.28,
        v: rand() * 11 + 12,
        r: i ? 5 + rand() ** 2 * 13 : 3.5 + rand() * 5.5,
      })),
    );
  // ❄️ 겨울(Seasons1): 꽃잎·비눗방울 대신 가벼운 눈송이를 낮·밤 모두 흘린다.
  const seasonNow = () => document.documentElement.dataset.season || "winter";
  // 가을(Seasons1): 벚꽃잎 대신 단풍색으로 물들인 사본을 쓴다. (원본 아틀라스는 그대로)
  let petalSrc = atlas;
  function tintPetalAtlas() {
    if (seasonNow() !== "autumn") return;
    try {
      const e = document.createElement("canvas");
      e.width = 768;
      e.height = 512;
      const a = e.getContext("2d");
      a.filter = "hue-rotate(62deg) saturate(1.25) brightness(.96)";
      if (a.filter === "none") return;
      a.drawImage(atlas, 0, 0);
      petalSrc = e;
    } catch (err) {}
  }
  const snowTile = (() => {
    const e = document.createElement("canvas");
    e.width = e.height = 64;
    const a = e.getContext("2d"),
      gr = a.createRadialGradient(32, 32, 0, 32, 32, 30);
    gr.addColorStop(0, "#ffffffff");
    gr.addColorStop(0.5, "#ffffffcc");
    gr.addColorStop(1, "#ffffff00");
    a.fillStyle = gr;
    a.beginPath();
    a.arc(32, 32, 30, 0, 7);
    a.fill();
    return e;
  })();
  const snowList = Array.from({ length: 48 }, () => ({
    x: rand(),
    y: rand(),
    p: rand() * 6.28,
    v: rand() * 9 + 7,
    r: 1.3 + rand() * 2.3,
  }));
  let time = 1,
    id,
    last,
    onscreen = false;
  function drawSnow(t, W, H) {
    for (const s of snowList) {
      const y = (s.y + (t * s.v) / H + 10000) % 1,
        x = (s.x * W + Math.sin(t * 0.52 + s.p) * 17 + Math.sin(t * 0.23 + s.p) * 11 + W) % W,
        r = s.r * 2.6;
      g.globalAlpha =
        0.78 * Math.min(1, Math.min(y, 1 - y) * 22, x / 14, (W - x) / 14);
      g.drawImage(snowTile, x - r, y * H - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;
  }
  function draw(t) {
    let W = c.width / 2,
      H = c.height / 2;
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, W, H);
    if (seasonNow() === "winter") {
      drawSnow(t, W, H);
      return;
    }
    let u = t % (period * 2),
      mix;
    mix =
      u < 1
        ? 0.5 - u / 2
        : u < period - 1
          ? 0
          : u < period + 1
            ? (u - period + 1) / 2
            : u < 2 * period - 1
              ? 1
              : (2 * period + 1 - u) / 2;
    lists.forEach((list, i) => {
      let opacity = i ? mix : 1 - mix;
      if (opacity <= 0 || (!i && !petalSrc.naturalWidth && !petalSrc.width)) return;
      for (let s of list) {
        let y = (s.y + ((i ? -1 : 1) * t * s.v) / H + 10000) % 1;
        let x =
          (s.x * W +
            (i ? 0 : t * 9) +
            Math.sin(t * 0.79 + s.p) * 15 +
            Math.sin(t * 0.32 + s.p) * 12 +
            W) %
          W;
        let r = s.r * (i ? 1 + 0.045 * Math.sin(s.p + 2 * t) : 1);
        g.save();
        g.translate(x, y * H);
        g.globalAlpha =
          opacity *
          (i ? 0.84 : 0.91) *
          Math.min(1, Math.min(y, 1 - y) * 25, x / 14, (W - x) / 14);
        if (i) {
          let a = 0.043 * Math.sin(t * 2 + s.p);
          g.scale(1 + a, 1 - a);
          g.rotate(0.14 * Math.sin(t + s.p));
          g.drawImage(tiles[i], -r, -r, 2 * r, 2 * r);
        } else {
          const k = Math.floor(s.p * 12) % 19,
            idx = k < 17 ? k % 7 : 7 + (k % 2);
          const [a, b, w, h] = crops[idx],
            R = r * (idx > 6 ? 1.55 : 1.02);
          g.rotate(s.p + 0.62 * Math.sin(t * 1.17 + s.p) + 0.29 * t);
          if (idx < 7)
            g.scale(1, 0.48 + 0.52 * Math.abs(Math.sin(s.p + t * 1.73)));
          g.drawImage(
            petalSrc,
            (a - 6) / 2,
            (b - 6) / 2,
            (w + 12) / 2,
            (h + 12) / 2,
            -R,
            (-R * h) / w,
            2 * R,
            (2 * R * h) / w,
          );
        }
        g.restore();
      }
    });
  }
  function tick(ms) {
    /* 20fps — 꽃잎이 흐르는 결은 유지하고 그리는 횟수만 줄인다 */
    if (ms - last >= 50) {
      time += Math.min(0.1, (ms - last) / 1000);
      last = ms;
      draw(time);
    }
    id = requestAnimationFrame(tick);
  }
  function update() {
    cancelAnimationFrame(id);
    // 겨울 눈송이는 밤에도 보여야 하므로 겨울에는 숨기지 않는다.
    c.hidden =
      seasonNow() !== "winter" && document.documentElement.dataset.theme === "dark";
    if (c.hidden || document.hidden || !onscreen) return;
    draw(time);
    last = performance.now();
    if (!motion.matches) id = requestAnimationFrame(tick);
  }
  atlas.addEventListener("load", () => {
    tintPetalAtlas();
    if (motion.matches) update();
  });
  if (atlas.complete && atlas.naturalWidth) tintPetalAtlas();
  new ResizeObserver(() => {
    c.width = host.clientWidth * 2;
    c.height = host.clientHeight * 2;
    update();
  }).observe(host);
  new IntersectionObserver(([e]) => {
    onscreen = e.isIntersecting;
    update();
  }).observe(host);
  new MutationObserver(update).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  document.addEventListener("visibilitychange", update);
  motion.addEventListener("change", update);
  update();
})();

(() => {
  const host = document.querySelector("#screen-map .atlas");
  if (!host) return;
  const c = document.createElement("canvas");
  c.setAttribute("aria-hidden", "true");
  c.dataset.fx = "sky";
  c.style.cssText =
    "position:absolute;top:0;left:0;width:100%;height:auto;pointer-events:none;mix-blend-mode:screen";
  c.width = 1040;
  c.height = 520;
  host.append(c);
  const ctx = c.getContext("2d"),
    motion = matchMedia("(prefers-reduced-motion: reduce)");
  ctx.scale(2, 2);
  let seed = 35,
    rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const colors = ["#9fdcff", "#ffe5a4", "#e5c5ff", "#c3edff"];
  function sprite(col, star) {
    const el = document.createElement("canvas");
    el.width = el.height = 128;
    const g = el.getContext("2d");
    g.translate(64, 64);
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 64);
    for (const [p, a] of [
      [0, "ff"],
      [0.1, "c0"],
      [0.26, "52"],
      [0.56, "19"],
      [1, "00"],
    ])
      glow.addColorStop(p, col + a);
    g.fillStyle = glow;
    g.fillRect(-64, -64, 128, 128);
    g.fillStyle = "#fffef5";
    g.beginPath();
    if (star) {
      g.moveTo(0, -52);
      g.quadraticCurveTo(3, -4, 36, 0);
      g.quadraticCurveTo(3, 4, 0, 52);
      g.quadraticCurveTo(-3, 4, -36, 0);
      g.quadraticCurveTo(-3, -4, 0, -52);
    } else g.arc(0, 0, 10, 0, 7);
    g.fill();
    return el;
  }
  const dots = colors.map((x) => sprite(x, false)),
    stars = colors.map((x) => sprite(x, true));
  const fixed = [
    [23, 65],
    [116, 32],
    [170, 73],
    [224, 29],
    [336, 45],
    [394, 23],
    [470, 54],
    [429, 103],
    [501, 137],
    [450, 168],
    [73, 142],
    [33, 193],
    [104, 90],
    [261, 13],
    [365, 119],
  ].map(([x, y], i) => ({
    x,
    y,
    r: 6 + rand() * 5,
    f: 1.1 + rand(),
    p: rand() * 6,
    img: stars[i % 4],
  }));
  const dust = Array.from({ length: 82 }, (_, i) => ({
    x: rand() * 550 - 32,
    y: rand(),
    p: rand() * 6,
    v: 8 + rand() * 12,
    r: 2 + rand() * 4,
    img: (i % 6 ? dots : stars)[i % 4],
  }));
  function draw(t) {
    ctx.clearRect(0, 0, 520, 260);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (const [x, y] of [
      [520, 0],
      [520, 236],
      [427, 200],
      [411, 198],
      [385, 127],
      [369, 151],
      [348, 91],
      [333, 113],
      [306, 14],
      [285, 66],
      [269, 48],
      [254, 80],
      [239, 81],
      [224, 105],
      [205, 66],
      [184, 124],
      [172, 113],
      [154, 154],
      [134, 126],
      [107, 196],
      [78, 214],
      [0, 246],
    ])
      ctx.lineTo(x, y);
    ctx.closePath();
    ctx.clip();
    function paint(img, x, y, r, a) {
      if ((x - 68) ** 2 + (y - 50) ** 2 < 480) return;
      ctx.globalAlpha = a;
      ctx.drawImage(img, x - r, y - r, 2 * r, 2 * r);
    }
    for (const s of fixed) {
      let k = (1 + Math.sin(t * s.f + s.p)) / 2;
      paint(s.img, s.x, s.y, s.r * (0.48 + 0.65 * k), 0.32 + 0.67 * k);
    }
    for (const s of dust) {
      let u = (s.y + t / s.v) % 1,
        k = 0.67 + 0.32 * Math.sin(t * 2.2 + s.p);
      paint(
        s.img,
        s.x + u * 46 + 9 * Math.sin(u * 6 + s.p),
        u * 245,
        s.r * k,
        Math.sin(Math.PI * u) * k,
      );
    }
    ctx.restore();
  }
  let id,
    last = -100,
    visible = false;
  function tick(ms) {
    /* 20fps — 별빛 반짝임은 천천히 흐르는 결이라 충분하다 */
    if (ms - last >= 50) {
      draw(ms / 1000);
      last = ms;
    }
    id = requestAnimationFrame(tick);
  }
  function update() {
    cancelAnimationFrame(id);
    c.hidden = !(document.documentElement.dataset.theme === "dark");
    if (c.hidden || document.hidden || !visible) return;
    draw(1);
    if (!motion.matches) id = requestAnimationFrame(tick);
  }
  new MutationObserver(update).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  const sky = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    update();
  });
  sky.observe(c);
  motion.addEventListener("change", update);
  document.addEventListener("visibilitychange", update);
  update();
})();

// PR #29 — 산들바람(가지·잎 흔들림), 연못 수련잎과 물결, 밤 반딧불이.
// 좌표계는 지도 원화(724×2172) 그대로 쓰고, 낮/밤 지형 그림에서 잎·수련잎을 잘라
// 캔버스 위에서 다시 그려 흔든다. 반딧불이는 성·정원 주변에는 드문드문, 광산 쪽에 더 많이 띄운다.
(() => {
  const host = document.querySelector("#screen-map .atlas");
  if (!host) return;
  const c = document.createElement("canvas");
  c.setAttribute("aria-hidden", "true");
  c.dataset.fx = "wind";
  c.width = 724;
  c.height = 2172;
  c.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1";
  host.insertBefore(c, host.querySelector("canvas"));
  const g = c.getContext("2d"),
    sin = Math.sin,
    cos = Math.cos,
    motion = matchMedia("(prefers-reduced-motion: reduce)");
  // ❄️ 계절 배경(Seasons1)의 잎·수련잎을 샘플링한다. 겨울은 나뭇가지가 눈에 덮여 있어
  // 바람 흔들림·반딧불이를 끄고, 눈송이는 위 꽃잎 캔버스가 그린다.
  const windSeason = document.documentElement.dataset.season || "winter",
    windWinter = windSeason === "winter";
  const dayImg = new Image(),
    nightImg = new Image();
  if (windWinter) {
    dayImg.removeAttribute("src");
    nightImg.removeAttribute("src");
  } else {
    dayImg.src = "assets/village/seasons/day-" + windSeason + ".webp";
    nightImg.src = "assets/village/seasons/night-" + windSeason + ".webp";
  }
  let seed = 37;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Only localized branch fans and floating rosettes are sampled.
  const shapes = [];
  function cut(x, y, w, h, path, kind = 0, flip = false) {
    shapes.push({ x, y, w, h, path, kind, flip, p: rand() * 6.28 });
  }
  const leaves =
    "M4 48 Q-3 34 11 36 Q1 17 25 24 Q16 8 37 14 Q42 -6 55 12 Q76 0 71 23 Q97 15 87 37 Q107 36 94 53 Q99 72 79 66 Q83 87 64 78 Q52 92 41 78 Q13 95 23 68 Q-3 75 4 48";
  for (const [x, y, w, h] of [
    [56, 1190, 69, 57],
    [107, 1197, 62, 54],
    [30, 1214, 64, 52],
    [125, 1233, 66, 54],
    [66, 1232, 68, 54],
    [9, 1259, 53, 43],
    [616, 1135, 57, 48],
    [651, 1106, 68, 56],
    [669, 1150, 54, 46],
    [14, 417, 72, 53],
    [36, 356, 54, 46],
    [109, 320, 56, 48],
    [76, 373, 64, 47],
    [630, 710, 52, 42],
    [667, 692, 55, 46],
    [18, 691, 60, 39],
    [21, 728, 40, 35],
  ])
    cut(x, y, w, h, leaves);
  const fan =
    "M98 3 Q69 33 35 35 L43 42 L3 62 Q13 77 32 71 L21 88 Q44 87 63 67 L60 86 Q87 71 98 3";
  for (const [x, y, w] of [
    [666, 1410, 34],
    [704, 1372, 22],
    [596, 1454, 17],
    [650, 1571, 31],
    [684, 1708, 34],
    [31, 1911, 30],
    [123, 1962, 25],
    [182, 2038, 22],
    [706, 1910, 26],
    [656, 2048, 21],
    [417, 1643, 18],
    [669, 400, 21],
  ]) {
    for (let i = 0; i < 3; i++)
      for (let f = 0; f <= 1; f++) {
        const W = Math.round(w * (0.67 + i * 0.2));
        if (x + W * f <= 724)
          cut(x - W * (1 - f), y + ((i * w * 0.61) | 0), W, W, fan, 1, !!f);
      }
  }
  const pad =
    "M3 66 Q0 46 17 45 Q1 13 36 24 Q43 0 62 18 Q97 5 84 47 Q105 65 89 81 Q55 103 16 87 Z";
  for (const p of [
    [342, 708, 33, 24],
    [366, 723, 36, 22],
    [325, 742, 22, 13],
  ])
    cut(...p, pad, 2);
  function sample(s, img) {
    const e = document.createElement("canvas");
    e.width = s.w;
    e.height = s.h;
    const a = e.getContext("2d");
    a.save();
    a.scale(s.w / 100, s.h / 100);
    if (s.flip) {
      a.translate(100, 0);
      a.scale(-1, 1);
    }
    a.clip(new Path2D(s.path));
    a.setTransform(1, 0, 0, 1, 0, 0);
    a.drawImage(img, -s.x, -s.y);
    a.restore();
    return e;
  }
  const lights = Array.from({ length: 126 }, () => ({
    x: rand() * 724,
    y: 760 + 1345 * Math.sqrt(rand()),
    phase: rand() * 6.28,
    rate: 0.7 + rand() * 0.9,
    r: 9 + rand() ** 2 * 14,
  }));
  for (const [i, [x, y]] of [
    [92, 263],
    [600, 306],
    [174, 381],
    [527, 418],
    [65, 474],
    [391, 480],
    [644, 550],
    [207, 573],
    [483, 619],
    [49, 661],
    [326, 681],
    [593, 718],
    [252, 765],
    [456, 798],
    [656, 853],
    [118, 894],
    [398, 940],
  ].entries()) {
    lights.push({
      x,
      y,
      phase: ((i * 0.382) % 1) * Math.PI * 2,
      rate: 0.86 + rand() * 0.48,
      r: 14 + rand() * 6,
    });
  }
  const halo = document.createElement("canvas");
  halo.width = halo.height = 64;
  const hctx = halo.getContext("2d"),
    glow = hctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let [p, v] of [
    [0, "#ffffed"],
    [0.1, "#fffcb7"],
    [0.18, "#fff387b8"],
    [0.43, "#fbd75248"],
    [1, "#ffd45900"],
  ])
    glow.addColorStop(p, v);
  hctx.fillStyle = glow;
  hctx.fillRect(0, 0, 64, 64);
  const scroller = document.querySelector("#screen-map .village-scroll");
  let source,
    top = 0,
    end = 2172;
  function bounds() {
    const r = c.getBoundingClientRect();
    if (!r.height) {
      top = 0;
      end = 2172;
      return;
    }
    const k = 2172 / r.height,
      view = scroller
        ? scroller.getBoundingClientRect()
        : { top: 0, bottom: innerHeight };
    top = (view.top - r.top) * k - 90;
    end = (view.bottom - r.top) * k + 180;
  }
  function draw(t, night, img) {
    if (source !== img) {
      for (const s of shapes) s.tile = sample(s, img);
      source = img;
    }
    g.clearRect(0, 0, 724, 2172);
    for (const s of shapes) {
      const { x, y, w, h, kind, p } = s;
      if (y + h < top || y > end) continue;
      const gust = (0.5 + 0.5 * sin(t * 0.91 - x * 0.0039)) ** 5;
      const wind = 0.46 * sin(1.9 * t + p) + 0.16 * sin(3 * t + p) + gust;
      g.save();
      if (kind === 2) {
        const dx = 0.85 * sin(t * 1.28 + p),
          dy = 1.16 * sin(t * 1.68 + p);
        g.translate(x + w / 2, y + h * 0.7);
        const f = (t * 0.36 + p) % 1;
        g.beginPath();
        g.ellipse(dx, dy + 2, w * (0.34 + 0.27 * f), h * (0.14 + 0.13 * f), 0, 0.08, 3.04);
        g.strokeStyle = night ? "#b0ecff" : "#e6ffff";
        g.globalAlpha = 0.68 * sin(f * Math.PI);
        g.stroke();
        g.globalAlpha = 1;
        g.translate(dx, dy);
        g.rotate(0.035 * sin(t * 1.3 + p));
        g.drawImage(s.tile, -w / 2, -h * 0.7);
      } else {
        const pivot = kind ? (s.flip ? 0 : w) : w * 0.5,
          base = kind ? 0 : h * 0.92;
        g.translate(x + pivot, y + base);
        g.rotate((kind ? 0.11 : 0.067) * wind);
        g.drawImage(s.tile, -pivot, -base);
      }
      g.restore();
    }
    if (night) {
      g.save();
      g.globalCompositeOperation = "screen";
      for (const l of lights) {
        if (l.y < top || l.y > end) continue;
        const u = t * l.rate + l.phase,
          age = (u * 0.083) % 1;
        const X = l.x + 18 * sin(u * 0.67) + 7 * cos(u * 1.4),
          Y = l.y + 36 - 72 * age + 7 * sin(u * 1.22);
        g.globalAlpha =
          sin(age * Math.PI) * (0.48 + 0.52 * (0.5 + 0.5 * sin(2.75 * u)) ** 2);
        g.drawImage(halo, X - l.r, Y - l.r, 2 * l.r, 2 * l.r);
      }
      g.restore();
    }
  }
  let id,
    last = -100,
    visible = false;
  function step(ms) {
    /* 20fps — 바람·반딧불이도 20fps면 충분하다 */
    if (windWinter) return;
    if (ms - last >= 50) {
      bounds();
      const dark = document.documentElement.dataset.theme === "dark",
        pic = dark ? nightImg : dayImg;
      if (pic.complete && pic.naturalWidth) draw(ms / 1000, dark, pic);
      last = ms;
    }
    id = requestAnimationFrame(step);
  }
  function update() {
    cancelAnimationFrame(id);
    bounds();
    g.clearRect(0, 0, 724, 2172);
    if (windWinter || !visible || document.hidden) return;
    const dark = document.documentElement.dataset.theme === "dark",
      pic = dark ? nightImg : dayImg;
    if (pic.complete && pic.naturalWidth)
      draw(motion.matches ? 1 : performance.now() / 1000, dark, pic);
    last = performance.now();
    if (!motion.matches) id = requestAnimationFrame(step);
  }
  dayImg.addEventListener("load", update);
  nightImg.addEventListener("load", update);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    update();
  }).observe(c);
  new MutationObserver(update).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  if (scroller) scroller.addEventListener("scroll", bounds, { passive: true });
  addEventListener("resize", bounds);
  document.addEventListener("visibilitychange", update);
  motion.addEventListener("change", update);
  update();
})();

// PR #29 — 분수·계곡·물가 물결(낮/밤 모두). 좌표는 지도 원화 580×480 영역(가로 580, 세로 480).
(() => {
  const map = document.querySelector("#screen-map .atlas");
  if (!map || map.querySelector("[data-fx=water]")) return;
  const el = document.createElement("canvas"),
    g = el.getContext("2d");
  el.dataset.fx = "water";
  el.setAttribute("aria-hidden", "true");
  el.width = 1160;
  el.height = 960;
  el.style.cssText =
    "position:absolute;pointer-events:none;left:0;top:" +
    (1260 / 2172) * 100 +
    "%;width:" +
    (580 / 724) * 100 +
    "%;height:" +
    (480 / 2172) * 100 +
    "%;z-index:1";
  map.append(el);
  g.scale(2, 2);
  g.lineCap = "round";
  let seed = 83;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const paths = [
    "M526 253 Q526 263 514 264 Q491 266 491 281 Q473 281 471 298 Q465 310 442 315",
    "M515 312 Q483 310 453 321 T392 321 Q373 317 350 332",
    "M478 309 Q451 311 435 317 T389 326 L381 338 Q350 337 327 352 L279 361 L264 371",
    "M457 325 Q432 320 411 333 T371 343 Q342 354 323 351 Q296 340 269 350 L236 355",
    "M351 332 Q316 331 296 338 T251 345 L214 344",
    "M122 385 Q102 390 95 395 L88 407 Q82 417 57 418 T0 430",
    "M119 393 Q104 396 99 413 Q94 421 70 425 T38 439 L30 469",
    "M78 406 Q58 411 47 410 T0 421",
  ];
  const streams = paths.map((d, i) => {
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", d);
    const len = Math.floor(p.getTotalLength());
    return {
      points: Array.from({ length: len + 1 }, (_, j) => p.getPointAtLength(j)),
      speed: [53, 31, 37, 28, 35, 44, 48, 32][i],
      drops: Array.from({ length: Math.ceil(len / 10) }, () => [
        rand(),
        rand() * 6 - 3,
        rand() * 8 + 2,
        rand() * 1.3 + 0.55,
      ]),
    };
  });
  function stroke(x, y, u, v, w, a) {
    g.globalAlpha = a;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(u, v);
    g.stroke();
  }
  function frame(t) {
    g.clearRect(0, 0, 580, 480);
    g.strokeStyle =
      document.documentElement.dataset.theme === "dark" ? "#a1eaff" : "#f2ffff";
    for (const { points: p, speed, drops } of streams) {
      const n = p.length - 1;
      for (const [phase, offset, size, w] of drops) {
        let j = (phase * n + t * speed) % n,
          a = p[Math.floor(j)],
          b = p[Math.min(n, Math.floor(j + size))],
          dy = offset + Math.sin(t * 4 + phase * 31);
        stroke(
          a.x,
          a.y + dy,
          b.x,
          b.y + dy + Math.sin(t * 6 + phase * 48),
          w,
          0.72 * Math.min(1, j / 10, (n - j) / 10),
        );
      }
    }
    for (const [x, y, dx] of [
      [166, 70, -2],
      [192, 75, 0],
      [215, 70, 2],
    ]) {
      for (let i = 0; i < 11; i++) {
        let h = (i * 0.371 + t * (1.4 + i * 0.061)) % 1,
          u = x + Math.sin(i * 2.7) * 4 + dx * h,
          v = y + (103 - y) * h * h;
        stroke(u, v, u + dx * 0.1, Math.min(104, v + 3 + 6 * h), 1.35, 0.36 + 0.32 * h);
      }
    }
    for (const [x, y, r] of [
      [164, 103, 10],
      [192, 108, 12],
      [217, 103, 10],
      [470, 306, 12],
      [91, 417, 14],
      [491, 282, 7],
    ]) {
      for (let i = 0; i < 2; i++) {
        let a = (t * 1.26 + i * 0.5 + x * 0.17) % 1;
        g.globalAlpha = 0.85 * (1 - a);
        g.lineWidth = 1;
        g.beginPath();
        g.ellipse(x, y, r * a, r * a * 0.32, 0, 0, Math.PI * 2);
        g.stroke();
      }
      for (let i = 0; i < 9; i++) {
        let a = (t * 2.8 + i * 0.376 + x) % 1,
          u = x + Math.cos(i * 9) * a * r * 0.72,
          v = y - 4 * a * (1 - a) * (2 + (i % 5));
        stroke(u, v, u + 0.4, v, 1.7, 0.9 * (1 - a * a));
      }
    }
  }
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let id,
    last = -100,
    visible = false;
  function tick(ms) {
    /* 20fps — 물결도 천천히 일렁이는 결이라 20fps로 충분하다 */
    if (ms - last >= 50) {
      frame(ms / 1000);
      last = ms;
    }
    id = requestAnimationFrame(tick);
  }
  function update() {
    cancelAnimationFrame(id);
    if (!visible || document.hidden) {
      g.clearRect(0, 0, 580, 480);
      return;
    }
    if (motion.matches) {
      frame(1);
      return;
    }
    last = performance.now();
    id = requestAnimationFrame(tick);
  }
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    update();
  }).observe(el);
  new MutationObserver(update).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  document.addEventListener("visibilitychange", update);
  motion.addEventListener("change", update);
  update();
})();
