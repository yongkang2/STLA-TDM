"use strict";

const scene = document.getElementById("brand-scene");
const replay = document.getElementById("replay-scene");
const drawing = scene.getContext("2d");
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
const orbits = [
  { tilt: -0.44, major: 0.461, minor: 0.204, count: 118, light: 1 },
  { tilt: 0.71, major: 0.407, minor: 0.249, count: 102, light: 0.77 },
  { tilt: -0.31, major: 0.316, minor: 0.154, count: 81, light: 0.59 }
];
const duration = 1850;
let sceneWidth = 0;
let sceneHeight = 0;
let scale = 1;
let frame = 0;
let phase = 1;

function drawBrandScene(progress) {
  drawing.setTransform(scale, 0, 0, scale, 0, 0);
  drawing.clearRect(0, 0, sceneWidth, sceneHeight);
  const size = Math.min(sceneWidth, sceneHeight * 1.6);
  const cx = sceneWidth * 0.51;
  const cy = sceneHeight * 0.46;
  const halo = drawing.createRadialGradient(cx, cy, 0, cx, cy, size * 0.58);
  halo.addColorStop(0, "rgba(117, 151, 248, .23)");
  halo.addColorStop(0.58, "rgba(92, 126, 237, .09)");
  halo.addColorStop(1, "rgba(92, 126, 237, 0)");
  drawing.fillStyle = halo;
  drawing.fillRect(0, 0, sceneWidth, sceneHeight);

  const ease = 1 - Math.pow(1 - progress, 3);
  for (const [index, ring] of orbits.entries()) {
    const angle = ring.tilt - 0.32 * (1 - ease);
    drawing.save();
    drawing.translate(cx, cy);
    drawing.rotate(angle);

    drawing.strokeStyle = "rgba(160, 188, 255, .15)";
    drawing.lineWidth = 1;
    drawing.beginPath();
    drawing.ellipse(0, 0, size * ring.major, size * ring.minor, 0, 0, Math.PI * 2);
    drawing.stroke();

    for (let dot = 0; dot < ring.count; dot++) {
      const t = Math.PI * 2 * dot / ring.count;
      const arrival = Math.max(0, Math.min(1, (progress * 1.55 - dot / ring.count * 0.53 - index * 0.08)));
      const settle = 1 - Math.pow(1 - arrival, 3);
      const spread = 1 + (1 - settle) * 0.25;
      const depth = (Math.sin(t + index) + 1) / 2;
      const isAccent = dot % 19 === 0;
      const radius = size * (isAccent ? 0.0034 : 0.00095 + depth * 0.0019);
      const alpha = (0.2 + settle * 0.8) * (0.25 + depth * 0.64) * ring.light;

      drawing.fillStyle = isAccent ? "rgba(226, 236, 255, " + alpha + ")" : "rgba(157, 185, 255, " + alpha + ")";
      drawing.beginPath();
      drawing.arc(Math.cos(t) * size * ring.major * spread, Math.sin(t) * size * ring.minor * spread, radius, 0, Math.PI * 2);
      drawing.fill();
    }
    drawing.restore();
  }

  const focus = size * 0.005;
  drawing.fillStyle = "rgba(233, 241, 255, .9)";
  drawing.beginPath();
  drawing.arc(cx, cy, focus, 0, Math.PI * 2);
  drawing.fill();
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
  replay.disabled = true;
  function tick(now) {
    phase = Math.min(1, (now - start) / duration);
    if (sceneWidth && sceneHeight) drawBrandScene(phase);
    if (phase < 1) frame = requestAnimationFrame(tick);
    else replay.disabled = false;
  }
  frame = requestAnimationFrame(tick);
}

if (drawing) {
  sizeBrandScene();
  new ResizeObserver(sizeBrandScene).observe(scene);
  replay.hidden = reduced.matches;
  reduced.addEventListener("change", () => {
    replay.hidden = reduced.matches;
    replay.disabled = false;
    replayBrandScene();
  });
  if (!reduced.matches) replayBrandScene();
  window.addEventListener("pagehide", () => cancelAnimationFrame(frame));
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    phase = 1;
    replay.hidden = reduced.matches;
    replay.disabled = false;
    sizeBrandScene();
  });
}
