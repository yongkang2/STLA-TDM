"use strict";

(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const duration = 2800;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const span = (t, from, to) => Math.max(0, Math.min(1, (t - from) / (to - from)));
  const rings = [
    { tilt: -0.5, major: 1.62, minor: 0.5, count: 130, light: 1 },
    { tilt: 0.62, major: 1.36, minor: 0.82, count: 104, light: 0.8 },
    { tilt: -0.12, major: 1.86, minor: 0.42, count: 150, light: 0.6 },
    { tilt: 1.15, major: 1.1, minor: 0.62, count: 80, light: 0.5 }
  ];

  function seeded(seed) {
    let a = seed;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function drawOrbit(g, w, h, p) {
    const size = Math.min(w, h * 1.5) * 0.3;
    const ox = w * 0.5;
    const oy = h * 0.5;
    const base = g.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, "#080e26");
    base.addColorStop(0.55, "#101c4d");
    base.addColorStop(1, "#0a1334");
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const glow = g.createRadialGradient(ox, oy, 0, ox, oy, size * 2.2);
    glow.addColorStop(0, "rgba(70, 120, 255, .32)");
    glow.addColorStop(0.5, "rgba(70, 120, 255, .1)");
    glow.addColorStop(1, "rgba(70, 120, 255, 0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);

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

    const core = g.createRadialGradient(ox, oy, 0, ox, oy, size * 0.5);
    const level = easeOut(span(p, 0.1, 0.7));
    core.addColorStop(0, "rgba(220, 235, 255, " + 0.5 * level + ")");
    core.addColorStop(0.3, "rgba(110, 160, 255, " + 0.16 * level + ")");
    core.addColorStop(1, "rgba(80, 130, 255, 0)");
    g.fillStyle = core;
    g.fillRect(0, 0, w, h);
  }

  const canvas = document.getElementById("brand-scene");
  if (!canvas) return;
  const g = canvas.getContext("2d");
  const state = { w: 0, h: 0, scale: 1, p: 1, frame: 0 };

  function draw(p) {
    state.p = p;
    if (!state.w || !state.h) return;
    g.setTransform(state.scale, 0, 0, state.scale, 0, 0);
    drawOrbit(g, state.w, state.h, p);
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    state.w = box.width;
    state.h = box.height;
    state.scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(box.width * state.scale);
    canvas.height = Math.round(box.height * state.scale);
    draw(state.p);
  }

  function play() {
    cancelAnimationFrame(state.frame);
    if (!state.w || !state.h) return;
    if (reducedMotion.matches) {
      draw(1);
      return;
    }
    const start = performance.now();
    const tick = (now) => {
      draw(Math.min(1, (now - start) / duration));
      if (state.p < 1) state.frame = requestAnimationFrame(tick);
    };
    state.frame = requestAnimationFrame(tick);
  }

  resize();
  new ResizeObserver(resize).observe(canvas);
  if (canvas.dataset.motion === "play") {
    reducedMotion.addEventListener("change", play);
    document.querySelector(".auth-shell").addEventListener("click", (event) => {
      if (!event.target.closest(".auth-content")) play();
    });
    if (!reducedMotion.matches) play();
    window.addEventListener("pagehide", () => cancelAnimationFrame(state.frame));
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) draw(1);
    });
  }
})();
