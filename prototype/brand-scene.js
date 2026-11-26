"use strict";

(() => {

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const span = (t, from, to) => Math.max(0, Math.min(1, (t - from) / (to - from)));

function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function backdrop(g, w, h, ax, ay, radius, tint) {
  const base = g.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, "#080e26");
  base.addColorStop(0.55, "#101c4d");
  base.addColorStop(1, "#0a1334");
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  const glow = g.createRadialGradient(ax, ay, 0, ax, ay, radius);
  glow.addColorStop(0, "rgba(" + tint + ", .32)");
  glow.addColorStop(0.5, "rgba(" + tint + ", .1)");
  glow.addColorStop(1, "rgba(" + tint + ", 0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);
}

function dotRings(g, ox, oy, size, p, rings) {
  const settle = 1 - easeOut(span(p, 0, 1));
  for (const [index, ring] of rings.entries()) {
    g.save();
    g.translate(ox, oy);
    g.rotate(ring.tilt - 0.45 * settle * (index % 2 ? -1 : 1));
    const major = size * ring.major;
    const minor = size * ring.minor;
    g.strokeStyle = "rgba(160, 195, 255, " + 0.16 * ring.light + ")";
    g.lineWidth = 1;
    g.beginPath();
    g.ellipse(0, 0, major, minor, 0, 0, Math.PI * 2);
    g.stroke();
    for (let dot = 0; dot < ring.count; dot++) {
      const t = Math.PI * 2 * dot / ring.count;
      const arrival = span(p * 1.6 - dot / ring.count * 0.6 - index * 0.1, 0, 1);
      const depth = (Math.sin(t + index * 1.7) + 1) / 2;
      const accent = dot % 17 === 0;
      const alpha = easeOut(arrival) * (0.18 + depth * 0.72) * ring.light;
      g.fillStyle = accent ? "rgba(225, 238, 255, " + alpha + ")" : "rgba(140, 180, 255, " + alpha + ")";
      g.beginPath();
      g.arc(Math.cos(t) * major, Math.sin(t) * minor, size * (accent ? 0.012 : 0.0035 + depth * 0.006), 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
}

const orbRings = [
  { tilt: -0.5, major: 1.62, minor: 0.5, count: 120, light: 1 },
  { tilt: 0.62, major: 1.36, minor: 0.82, count: 96, light: 0.75 },
  { tilt: -0.12, major: 1.86, minor: 0.42, count: 140, light: 0.55 }
];

const variants = {
  // 玻璃球体：半透明球体、星点环、斜向光带和底部流光
  orb: {
    duration: 2600,
    draw(g, w, h, p) {
      const wide = w >= 900;
      const size = Math.min(w, h) * (wide ? 0.3 : 0.26);
      const ox = w * (wide ? 0.64 : 0.5);
      const oy = h * (wide ? 0.44 : 0.3);
      backdrop(g, w, h, ox, oy, size * 1.5, "70, 120, 255");
      const travel = (1 - easeOut(span(p, 0, 0.7))) * size * 0.9;
      g.save();
      g.globalCompositeOperation = "lighter";
      g.translate(ox - travel, oy + travel * 0.45);
      g.rotate(-0.62);
      for (const [offset, width, alpha] of [[-0.3, 0.7, 0.07], [0.02, 0.07, 0.22], [0.22, 0.3, 0.05]]) {
        const top = size * offset;
        const thickness = size * width;
        const beam = g.createLinearGradient(0, top, 0, top + thickness);
        const level = alpha * easeOut(span(p, 0, 0.5));
        beam.addColorStop(0, "rgba(120, 170, 255, 0)");
        beam.addColorStop(0.5, "rgba(160, 200, 255, " + level + ")");
        beam.addColorStop(1, "rgba(120, 170, 255, 0)");
        g.fillStyle = beam;
        g.fillRect(-w, top, w * 2, thickness);
      }
      g.restore();
      dotRings(g, ox, oy, size, p, orbRings);
      const grow = easeOut(span(p, 0, 0.6));
      const radius = size * (0.8 + 0.2 * grow);
      g.save();
      g.globalAlpha = grow;
      const body = g.createRadialGradient(ox - radius * 0.35, oy - radius * 0.4, radius * 0.05, ox, oy, radius);
      body.addColorStop(0, "rgba(170, 205, 255, .22)");
      body.addColorStop(0.55, "rgba(70, 110, 230, .1)");
      body.addColorStop(0.88, "rgba(90, 140, 255, .2)");
      body.addColorStop(1, "rgba(190, 220, 255, .5)");
      g.fillStyle = body;
      g.beginPath();
      g.arc(ox, oy, radius, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 1.5;
      const rim = g.createLinearGradient(ox - radius, oy - radius, ox + radius, oy + radius);
      rim.addColorStop(0, "rgba(225, 240, 255, .85)");
      rim.addColorStop(0.45, "rgba(120, 170, 255, .12)");
      rim.addColorStop(1, "rgba(120, 190, 255, .55)");
      g.strokeStyle = rim;
      g.stroke();
      g.restore();
      g.save();
      g.globalCompositeOperation = "lighter";
      for (const [index, r] of [{ y: 0.82, amp: 0.045, wave: 1.3, shift: 0.2, alpha: 0.5 }, { y: 0.86, amp: 0.055, wave: 1.05, shift: 1.6, alpha: 0.34 }, { y: 0.9, amp: 0.04, wave: 1.6, shift: 3.1, alpha: 0.22 }].entries()) {
        const reach = easeOut(span(p, 0.1 + index * 0.08, 0.9));
        const steps = 160;
        g.beginPath();
        for (let i = 0; i <= steps * reach; i++) {
          const u = i / steps;
          const y = h * (r.y + r.amp * Math.sin(u * Math.PI * 2 * r.wave + r.shift) * Math.sin(u * Math.PI));
          if (i === 0) g.moveTo(u * w, y);
          else g.lineTo(u * w, y);
        }
        for (const [lineWidth, a] of [[7, 0.05], [1.4, 0.6]]) {
          const line = g.createLinearGradient(0, 0, w, 0);
          line.addColorStop(0, "rgba(110, 170, 255, 0)");
          line.addColorStop(0.5, "rgba(140, 200, 255, " + a * r.alpha + ")");
          line.addColorStop(1, "rgba(110, 170, 255, 0)");
          g.strokeStyle = line;
          g.lineWidth = lineWidth;
          g.stroke();
        }
      }
      g.restore();
    }
  },

  // 星轨：以星点环为主，呼应字标中的星点
  orbit: {
    duration: 2800,
    draw(g, w, h, p) {
      const size = Math.min(w, h * 1.5) * 0.3;
      const ox = w * 0.5;
      const oy = h * 0.5;
      backdrop(g, w, h, ox, oy, size * 2.2, "70, 120, 255");
      const rand = seeded(11);
      for (let i = 0; i < 90; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 0.4 + rand() * 1.1;
        const a = (0.15 + rand() * 0.5) * easeOut(span(p, rand() * 0.5, 0.8));
        g.fillStyle = "rgba(200, 220, 255, " + a + ")";
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
      dotRings(g, ox, oy, size, p, [
        { tilt: -0.5, major: 1.62, minor: 0.5, count: 130, light: 1 },
        { tilt: 0.62, major: 1.36, minor: 0.82, count: 104, light: 0.8 },
        { tilt: -0.12, major: 1.86, minor: 0.42, count: 150, light: 0.6 },
        { tilt: 1.15, major: 1.1, minor: 0.62, count: 80, light: 0.5 }
      ]);
      const core = g.createRadialGradient(ox, oy, 0, ox, oy, size * 0.5);
      const level = easeOut(span(p, 0.1, 0.7));
      core.addColorStop(0, "rgba(220, 235, 255, " + 0.5 * level + ")");
      core.addColorStop(0.3, "rgba(110, 160, 255, " + 0.16 * level + ")");
      core.addColorStop(1, "rgba(80, 130, 255, 0)");
      g.fillStyle = core;
      g.fillRect(0, 0, w, h);
    }
  },

  // 流光：多层半透明光带缓缓流过，类似官网的蓝色渐变分隔线
  aurora: {
    duration: 3000,
    draw(g, w, h, p) {
      backdrop(g, w, h, w * 0.5, h * 0.55, Math.max(w, h) * 0.7, "60, 110, 240");
      const bands = [
        { base: 0.3, amp: 0.07, f: 1.1, ph: 0.4, th: 0.16, c: "90, 150, 255" },
        { base: 0.42, amp: 0.09, f: 0.8, ph: 2.0, th: 0.2, c: "60, 110, 240" },
        { base: 0.55, amp: 0.08, f: 1.4, ph: 3.7, th: 0.14, c: "130, 195, 255" },
        { base: 0.68, amp: 0.1, f: 0.9, ph: 5.1, th: 0.22, c: "70, 100, 230" },
        { base: 0.8, amp: 0.06, f: 1.6, ph: 1.3, th: 0.12, c: "110, 170, 255" }
      ];
      const slide = (1 - easeOut(span(p, 0, 1))) * 2.4;
      g.save();
      g.globalCompositeOperation = "lighter";
      for (const [index, b] of bands.entries()) {
        const appear = easeOut(span(p, index * 0.08, 0.6 + index * 0.08));
        const steps = 120;
        const top = [];
        const bottom = [];
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const y = h * (b.base + b.amp * (Math.sin(u * Math.PI * 2 * b.f + b.ph + slide) + 0.5 * Math.sin(u * Math.PI * 4.4 * b.f + b.ph * 1.7 - slide)));
          const t = h * b.th * (0.55 + 0.45 * Math.sin(u * Math.PI * 1.4 * b.f + b.ph));
          top.push([u * w, y]);
          bottom.push([u * w, y + t]);
        }
        g.beginPath();
        top.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        for (let i = bottom.length - 1; i >= 0; i--) g.lineTo(bottom[i][0], bottom[i][1]);
        g.closePath();
        const fill = g.createLinearGradient(0, 0, w, 0);
        fill.addColorStop(0, "rgba(" + b.c + ", 0)");
        fill.addColorStop(0.5, "rgba(" + b.c + ", " + 0.16 * appear + ")");
        fill.addColorStop(1, "rgba(" + b.c + ", 0)");
        g.fillStyle = fill;
        g.fill();
        g.beginPath();
        top.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        const edge = g.createLinearGradient(0, 0, w, 0);
        edge.addColorStop(0, "rgba(180, 215, 255, 0)");
        edge.addColorStop(0.5, "rgba(180, 215, 255, " + 0.5 * appear + ")");
        edge.addColorStop(1, "rgba(180, 215, 255, 0)");
        g.strokeStyle = edge;
        g.lineWidth = 1.2;
        g.stroke();
      }
      g.restore();
    }
  },

  // 疾驰：向地平线汇聚的透视线和速度光线，呼应 FASTLANE
  road: {
    duration: 2600,
    draw(g, w, h, p) {
      const hz = h * 0.56;
      const vx = w * 0.5;
      backdrop(g, w, h, vx, hz, w * 0.6, "70, 120, 255");
      const e = easeOut(span(p, 0, 0.9));
      g.save();
      g.translate(vx, hz);
      g.scale(1, 0.32);
      const haze = g.createRadialGradient(0, 0, 0, 0, 0, w * 0.55);
      haze.addColorStop(0, "rgba(150, 195, 255, " + 0.38 * e + ")");
      haze.addColorStop(1, "rgba(80, 130, 255, 0)");
      g.fillStyle = haze;
      g.fillRect(-w, -h * 3, w * 2, h * 6);
      g.restore();
      g.save();
      g.globalCompositeOperation = "lighter";
      const horizon = g.createLinearGradient(0, 0, w, 0);
      horizon.addColorStop(0, "rgba(170, 205, 255, 0)");
      horizon.addColorStop(0.5, "rgba(190, 220, 255, " + 0.7 * e + ")");
      horizon.addColorStop(1, "rgba(170, 205, 255, 0)");
      g.strokeStyle = horizon;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(0, hz);
      g.lineTo(w, hz);
      g.stroke();
      for (let i = -14; i <= 14; i++) {
        const bx = vx + i * w * 0.11;
        const line = g.createLinearGradient(vx, hz, bx, h);
        line.addColorStop(0, "rgba(140, 190, 255, 0)");
        line.addColorStop(1, "rgba(140, 190, 255, " + 0.3 * e + ")");
        g.strokeStyle = line;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(vx, hz);
        g.lineTo(bx, h);
        g.stroke();
      }
      for (let k = 1; k <= 14; k++) {
        const t = (k - (1 - e)) / 14;
        if (t <= 0) continue;
        const y = hz + (h - hz) * Math.pow(t, 2.2);
        g.strokeStyle = "rgba(140, 190, 255, " + (0.05 + 0.2 * t) * e + ")";
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      const rand = seeded(5);
      const reach = Math.hypot(w, h) * 0.6;
      for (let i = 0; i < 70; i++) {
        const angle = rand() * Math.PI * 2;
        const s = rand();
        const head = reach * (0.1 + 0.9 * s) * e;
        const tail = head * (1 - 0.18 - rand() * 0.2);
        const dx = Math.cos(angle);
        const dy = Math.sin(angle) * 0.5;
        const streak = g.createLinearGradient(vx + dx * tail, hz + dy * tail, vx + dx * head, hz + dy * head);
        streak.addColorStop(0, "rgba(160, 205, 255, 0)");
        streak.addColorStop(1, "rgba(215, 235, 255, " + (0.2 + 0.6 * s) + ")");
        g.strokeStyle = streak;
        g.lineWidth = 0.6 + s * 1.2;
        g.beginPath();
        g.moveTo(vx + dx * tail, hz + dy * tail);
        g.lineTo(vx + dx * head, hz + dy * head);
        g.stroke();
      }
      g.restore();
    }
  },

  // 数据网络：节点和连线，呼应试验数据的归集与查找
  network: {
    duration: 2600,
    draw(g, w, h, p) {
      backdrop(g, w, h, w * 0.5, h * 0.5, Math.max(w, h) * 0.6, "60, 110, 240");
      const rand = seeded(7);
      const count = 90;
      const nodes = Array.from({ length: count }, () => ({ x: rand() * w, y: rand() * h, r: 1.2 + rand() * 1.8 }));
      const reach = Math.min(w, h) * 0.22;
      const visible = nodes.map((_, i) => easeOut(span(p, i / count * 0.65, i / count * 0.65 + 0.3)));
      g.save();
      g.globalCompositeOperation = "lighter";
      g.lineWidth = 1;
      for (let i = 0; i < count; i++) {
        for (let j = i + 1; j < count; j++) {
          const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
          if (d > reach) continue;
          g.strokeStyle = "rgba(140, 185, 255, " + (1 - d / reach) * 0.3 * Math.min(visible[i], visible[j]) + ")";
          g.beginPath();
          g.moveTo(nodes[i].x, nodes[i].y);
          g.lineTo(nodes[j].x, nodes[j].y);
          g.stroke();
        }
      }
      for (const [i, n] of nodes.entries()) {
        const accent = i % 9 === 0;
        if (accent) {
          const halo = g.createRadialGradient(n.x, n.y, 0, n.x, n.y, 22);
          halo.addColorStop(0, "rgba(150, 195, 255, " + 0.4 * visible[i] + ")");
          halo.addColorStop(1, "rgba(150, 195, 255, 0)");
          g.fillStyle = halo;
          g.fillRect(n.x - 22, n.y - 22, 44, 44);
        }
        g.fillStyle = "rgba(220, 235, 255, " + (accent ? 0.95 : 0.6) * visible[i] + ")";
        g.beginPath();
        g.arc(n.x, n.y, accent ? n.r * 1.6 : n.r, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
  },

  // 山脊线：层叠的起伏线条，像试验数据曲线
  ridge: {
    duration: 2800,
    draw(g, w, h, p) {
      backdrop(g, w, h, w * 0.5, h * 0.35, Math.max(w, h) * 0.6, "70, 120, 255");
      const lines = 30;
      for (let j = 0; j < lines; j++) {
        const rise = easeOut(span(p, j / lines * 0.5, j / lines * 0.5 + 0.5));
        const y0 = h * (0.3 + 0.66 * j / (lines - 1));
        const amp = h * 0.13 * (0.4 + 0.9 * j / lines) * rise;
        g.beginPath();
        for (let i = 0; i <= 160; i++) {
          const u = i / 160;
          const bump = Math.exp(-Math.pow((u - 0.5) / 0.22, 2));
          const y = y0 - bump * amp * (0.6 + 0.4 * Math.sin(u * 23 + j * 0.9)) * (0.55 + 0.45 * Math.cos(u * 9 + j * 0.4));
          if (i === 0) g.moveTo(0, y);
          else g.lineTo(u * w, y);
        }
        g.lineTo(w, h);
        g.lineTo(0, h);
        g.closePath();
        g.fillStyle = "#0c1640";
        g.fill();
        g.strokeStyle = "rgba(170, 205, 255, " + (0.22 + 0.5 * j / lines) * rise + ")";
        g.lineWidth = 1.1;
        g.stroke();
      }
    }
  }
};

function createScene(canvas, name) {
  const g = canvas.getContext("2d");
  const variant = variants[name] || variants.orb;
  const state = { w: 0, h: 0, scale: 1, p: 1, frame: 0 };
  const api = {
    draw(p) {
      state.p = p;
      if (!state.w || !state.h) return;
      g.setTransform(state.scale, 0, 0, state.scale, 0, 0);
      variant.draw(g, state.w, state.h, p);
    },
    resize() {
      const box = canvas.getBoundingClientRect();
      state.w = box.width;
      state.h = box.height;
      state.scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(box.width * state.scale);
      canvas.height = Math.round(box.height * state.scale);
      api.draw(state.p);
    },
    play() {
      cancelAnimationFrame(state.frame);
      if (!state.w || !state.h) return;
      if (reducedMotion.matches) {
        api.draw(1);
        return;
      }
      const start = performance.now();
      const tick = (now) => {
        api.draw(Math.min(1, (now - start) / variant.duration));
        if (state.p < 1) state.frame = requestAnimationFrame(tick);
      };
      state.frame = requestAnimationFrame(tick);
    },
    stop() { cancelAnimationFrame(state.frame); },
    get phase() { return state.p; }
  };
  return api;
}

function chosenBackground() {
  const asked = new URLSearchParams(window.location.search).get("bg");
  try {
    if (asked && variants[asked]) {
      localStorage.setItem("tdm-bg", asked);
      return asked;
    }
    const saved = localStorage.getItem("tdm-bg");
    if (saved && variants[saved]) return saved;
  } catch {
    // 本地存储不可用时使用默认背景
  }
  return asked && variants[asked] ? asked : "orb";
}

const sceneCanvas = document.getElementById("brand-scene");
if (sceneCanvas) {
  const scene = createScene(sceneCanvas, chosenBackground());
  window.brandScene = scene;
  scene.resize();
  new ResizeObserver(scene.resize).observe(sceneCanvas);
  if (sceneCanvas.dataset.motion === "play") {
    reducedMotion.addEventListener("change", scene.play);
    document.querySelector(".auth-shell").addEventListener("click", (event) => {
      if (!event.target.closest(".auth-content")) scene.play();
    });
    if (!reducedMotion.matches) scene.play();
    window.addEventListener("pagehide", scene.stop);
    window.addEventListener("pageshow", (event) => {
      if (!event.persisted) return;
      scene.draw(1);
    });
  }
}

window.createScene = createScene;
})();
