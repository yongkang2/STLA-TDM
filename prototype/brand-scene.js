"use strict";

const scene = document.getElementById("brand-scene");
const drawing = scene.getContext("2d");
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
const duration = 2600;
const rings = [
  { tilt: -0.5, major: 1.62, minor: 0.5, count: 120, light: 1 },
  { tilt: 0.62, major: 1.36, minor: 0.82, count: 96, light: 0.75 },
  { tilt: -0.12, major: 1.86, minor: 0.42, count: 140, light: 0.55 }
];
const ribbons = [
  { y: 0.82, amp: 0.045, wave: 1.3, shift: 0.2, alpha: 0.5 },
  { y: 0.86, amp: 0.055, wave: 1.05, shift: 1.6, alpha: 0.34 },
  { y: 0.9, amp: 0.04, wave: 1.6, shift: 3.1, alpha: 0.22 }
];
let sceneWidth = 0;
let sceneHeight = 0;
let scale = 1;
let frame = 0;
let phase = 1;

const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const span = (t, from, to) => Math.max(0, Math.min(1, (t - from) / (to - from)));

function drawBackdrop(ox, oy, size) {
  const base = drawing.createLinearGradient(0, 0, sceneWidth, sceneHeight);
  base.addColorStop(0, "#080e26");
  base.addColorStop(0.55, "#101c4d");
  base.addColorStop(1, "#0a1334");
  drawing.fillStyle = base;
  drawing.fillRect(0, 0, sceneWidth, sceneHeight);
  const glow = drawing.createRadialGradient(ox, oy, 0, ox, oy, size * 1.5);
  glow.addColorStop(0, "rgba(70, 120, 255, .34)");
  glow.addColorStop(0.5, "rgba(48, 88, 214, .12)");
  glow.addColorStop(1, "rgba(48, 88, 214, 0)");
  drawing.fillStyle = glow;
  drawing.fillRect(0, 0, sceneWidth, sceneHeight);
}

function drawBeams(ox, oy, size, p) {
  const travel = (1 - easeOut(span(p, 0, 0.7))) * size * 0.9;
  drawing.save();
  drawing.globalCompositeOperation = "lighter";
  drawing.translate(ox - travel, oy + travel * 0.45);
  drawing.rotate(-0.62);
  for (const [offset, width, alpha] of [[-0.3, 0.7, 0.07], [0.02, 0.07, 0.22], [0.22, 0.3, 0.05]]) {
    const top = size * offset;
    const thickness = size * width;
    const beam = drawing.createLinearGradient(0, top, 0, top + thickness);
    const level = alpha * easeOut(span(p, 0, 0.5));
    beam.addColorStop(0, "rgba(120, 170, 255, 0)");
    beam.addColorStop(0.5, "rgba(160, 200, 255, " + level + ")");
    beam.addColorStop(1, "rgba(120, 170, 255, 0)");
    drawing.fillStyle = beam;
    drawing.fillRect(-sceneWidth, top, sceneWidth * 2, thickness);
  }
  drawing.restore();
}

function drawOrb(ox, oy, size, p) {
  const grow = easeOut(span(p, 0, 0.6));
  const radius = size * (0.8 + 0.2 * grow);
  drawing.save();
  drawing.globalAlpha = grow;
  const body = drawing.createRadialGradient(ox - radius * 0.35, oy - radius * 0.4, radius * 0.05, ox, oy, radius);
  body.addColorStop(0, "rgba(170, 205, 255, .22)");
  body.addColorStop(0.55, "rgba(70, 110, 230, .1)");
  body.addColorStop(0.88, "rgba(90, 140, 255, .2)");
  body.addColorStop(1, "rgba(190, 220, 255, .5)");
  drawing.fillStyle = body;
  drawing.beginPath();
  drawing.arc(ox, oy, radius, 0, Math.PI * 2);
  drawing.fill();
  drawing.lineWidth = 1.5;
  const rim = drawing.createLinearGradient(ox - radius, oy - radius, ox + radius, oy + radius);
  rim.addColorStop(0, "rgba(225, 240, 255, .85)");
  rim.addColorStop(0.45, "rgba(120, 170, 255, .12)");
  rim.addColorStop(1, "rgba(120, 190, 255, .55)");
  drawing.strokeStyle = rim;
  drawing.stroke();
  drawing.restore();
}

function drawRings(ox, oy, size, p) {
  const settle = 1 - easeOut(span(p, 0, 1));
  for (const [index, ring] of rings.entries()) {
    drawing.save();
    drawing.translate(ox, oy);
    drawing.rotate(ring.tilt - 0.45 * settle * (index % 2 ? -1 : 1));
    const major = size * ring.major;
    const minor = size * ring.minor;
    drawing.strokeStyle = "rgba(160, 195, 255, " + 0.16 * ring.light + ")";
    drawing.lineWidth = 1;
    drawing.beginPath();
    drawing.ellipse(0, 0, major, minor, 0, 0, Math.PI * 2);
    drawing.stroke();
    for (let dot = 0; dot < ring.count; dot++) {
      const t = Math.PI * 2 * dot / ring.count;
      const arrival = span(p * 1.6 - dot / ring.count * 0.6 - index * 0.1, 0, 1);
      const depth = (Math.sin(t * 1 + index * 1.7) + 1) / 2;
      const accent = dot % 17 === 0;
      const alpha = easeOut(arrival) * (0.18 + depth * 0.72) * ring.light;
      drawing.fillStyle = accent ? "rgba(225, 238, 255, " + alpha + ")" : "rgba(140, 180, 255, " + alpha + ")";
      drawing.beginPath();
      drawing.arc(Math.cos(t) * major, Math.sin(t) * minor, size * (accent ? 0.012 : 0.0035 + depth * 0.006), 0, Math.PI * 2);
      drawing.fill();
    }
    drawing.restore();
  }
}

function drawRibbons(p) {
  drawing.save();
  drawing.globalCompositeOperation = "lighter";
  for (const [index, ribbon] of ribbons.entries()) {
    const reach = easeOut(span(p, 0.1 + index * 0.08, 0.9));
    const steps = 160;
    drawing.beginPath();
    for (let i = 0; i <= steps * reach; i++) {
      const x = i / steps * sceneWidth;
      const u = i / steps;
      const y = sceneHeight * (ribbon.y + ribbon.amp * Math.sin(u * Math.PI * 2 * ribbon.wave + ribbon.shift)
        * Math.sin(u * Math.PI));
      if (i === 0) drawing.moveTo(x, y);
      else drawing.lineTo(x, y);
    }
    for (const [width, alpha] of [[7, 0.05], [1.4, 0.6]]) {
      const line = drawing.createLinearGradient(0, 0, sceneWidth, 0);
      line.addColorStop(0, "rgba(110, 170, 255, 0)");
      line.addColorStop(0.5, "rgba(140, 200, 255, " + alpha * ribbon.alpha + ")");
      line.addColorStop(1, "rgba(110, 170, 255, 0)");
      drawing.strokeStyle = line;
      drawing.lineWidth = width;
      drawing.stroke();
    }
  }
  drawing.restore();
}

function drawBrandScene(progress) {
  drawing.setTransform(scale, 0, 0, scale, 0, 0);
  const wide = sceneWidth >= 900;
  const size = Math.min(sceneWidth, sceneHeight) * (wide ? 0.3 : 0.26);
  const ox = sceneWidth * (wide ? 0.64 : 0.5);
  const oy = sceneHeight * (wide ? 0.44 : 0.3);
  drawBackdrop(ox, oy, size);
  drawBeams(ox, oy, size, progress);
  drawRings(ox, oy, size, progress);
  drawOrb(ox, oy, size, progress);
  drawRibbons(progress);
}

function sizeBrandScene() {
  const bounds = scene.getBoundingClientRect();
  sceneWidth = bounds.width;
  sceneHeight = bounds.height;
  scale = Math.min(window.devicePixelRatio || 1, 2);
  scene.width = Math.round(sceneWidth * scale);
  scene.height = Math.round(sceneHeight * scale);
  if (sceneWidth && sceneHeight) drawBrandScene(phase);
}

function replayBrandScene() {
  cancelAnimationFrame(frame);
  if (!drawing || !sceneWidth || !sceneHeight) return;
  if (reduced.matches) {
    phase = 1;
    drawBrandScene(phase);
    return;
  }
  const start = performance.now();
  function tick(now) {
    phase = Math.min(1, (now - start) / duration);
    drawBrandScene(phase);
    if (phase < 1) frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
}

if (drawing) {
  const animated = scene.dataset.motion === "play";
  sizeBrandScene();
  new ResizeObserver(sizeBrandScene).observe(scene);
  if (animated) {
    reduced.addEventListener("change", replayBrandScene);
    document.querySelector(".auth-shell").addEventListener("click", (event) => {
      if (!event.target.closest(".auth-content")) replayBrandScene();
    });
    if (!reduced.matches) replayBrandScene();
    window.addEventListener("pagehide", () => cancelAnimationFrame(frame));
    window.addEventListener("pageshow", (event) => {
      if (!event.persisted) return;
      phase = 1;
      sizeBrandScene();
    });
  }
}
