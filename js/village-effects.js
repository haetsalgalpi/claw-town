(() => {
  const host = document.querySelector("#screen-map .atlas"),
    c = document.createElement("canvas"),
    g = c.getContext("2d");
  c.setAttribute("aria-hidden", "true");
  c.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1";
  if (!host) return;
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
    } else {
      let fill = a.createLinearGradient(-28, -33, 18, 36);
      fill.addColorStop(0, "#fff9f5");
      fill.addColorStop(0.52, "#ffcadf");
      fill.addColorStop(1, "#ef759d");
      a.beginPath();
      a.moveTo(0, -24);
      a.bezierCurveTo(-30, -65, -52, 0, 0, 44);
      a.bezierCurveTo(51, 1, 31, -62, 0, -24);
      a.fillStyle = fill;
      a.fill();
      a.strokeStyle = "#d46f9699";
      a.lineWidth = 2;
      a.stroke();
    }
    return e;
  }
  let tiles = [tile(false), tile(true)],
    lists = tiles.map((_, i) =>
      Array.from({ length: i ? 42 : 110 }, () => ({
        x: rand(),
        y: rand(),
        p: rand() * 6.28,
        v: rand() * 11 + 12,
        r: i ? 5 + rand() ** 2 * 13 : 3.5 + rand() * 5.5,
      })),
    );
  let time = 1,
    id,
    last,
    onscreen = false;
  function draw(t) {
    let W = c.width / 2,
      H = c.height / 2;
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, W, H);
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
      if (opacity <= 0) return;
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
        } else {
          g.rotate(s.p + t * 0.93 + 0.63 * Math.sin(t * 1.6 + s.p));
          g.scale(0.24 + 0.76 * Math.abs(Math.sin(s.p + 1.4 * t)), 1);
        }
        g.drawImage(tiles[i], -r, -r, 2 * r, 2 * r);
        g.restore();
      }
    });
  }
  function tick(ms) {
    if (ms - last >= 32) {
      time += Math.min(0.1, (ms - last) / 1000);
      last = ms;
      draw(time);
    }
    id = requestAnimationFrame(tick);
  }
  function update() {
    cancelAnimationFrame(id);
    c.hidden = document.documentElement.dataset.theme === "dark";
    if (c.hidden || document.hidden || !onscreen) return;
    draw(time);
    last = performance.now();
    if (!motion.matches) id = requestAnimationFrame(tick);
  }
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
  const host = document.querySelector("#screen-map .atlas"),
    c = document.createElement("canvas");
  c.setAttribute("aria-hidden", "true");
  c.style.cssText =
    "position:absolute;top:0;left:0;width:100%;height:auto;pointer-events:none;mix-blend-mode:screen";
  c.width = 1040;
  c.height = 520;
  if (!host) return;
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
    if (ms - last >= 32) {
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
