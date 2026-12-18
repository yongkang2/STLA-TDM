(function (global) {
  'use strict';

  const Lab = (global.FluidityLab = global.FluidityLab || {});

  Lab.timeScale = 1;
  Lab.reducedMotion = function () {
    return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  };

  /**
   * Apple WWDC 2018 exact exponential momentum projection:
   * project(v, decel) = (v / 1000) * decel / (1 - decel)
   */
  Lab.project = function (initialVelocityPxPerSec, decelerationRate = 0.998) {
    return (initialVelocityPxPerSec / 1000) * decelerationRate / (1 - decelerationRate);
  };

  /**
   * Apple soft-boundary rubber-banding resistance.
   */
  Lab.rubberband = function (overshoot, dimension, constant = 0.55) {
    if (dimension <= 0) return 0;
    return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
  };

  /**
   * Convert Apple designer-friendly (response, dampingRatio) to physics (stiffness, damping).
   * omega = 2 * pi / response; stiffness = omega^2 * mass; damping = 2 * dampingRatio * omega * mass.
   */
  Lab.springParams = function (opts = {}) {
    const mass = Math.max(0.1, Number(opts.mass ?? 1));
    if (opts.stiffness !== undefined && opts.damping !== undefined && opts.response === undefined) {
      return { stiffness: Number(opts.stiffness), damping: Number(opts.damping), mass };
    }
    const response = Math.max(0.05, Number(opts.response ?? 0.28));
    const dampingRatio = opts.bounce !== undefined
      ? Math.max(0.1, 1 - Number(opts.bounce))
      : Math.max(0.1, Number(opts.dampingRatio ?? 1.0));
    const omega = (2 * Math.PI) / response;
    return {
      stiffness: omega * omega * mass,
      damping: 2 * dampingRatio * omega * mass,
      mass,
    };
  };

  /**
   * Real interruptible 1D physics spring solver with velocity preservation.
   */
  class Spring1D {
    constructor(initialValue = 0, opts = {}) {
      this.value = initialValue;
      this.target = initialValue;
      this.velocity = 0;
      this.opts = { response: 0.28, dampingRatio: 1.0, mass: 1, precision: 0.001, ...opts };
      this._raf = 0;
      this._last = 0;
      this._onUpdate = null;
      this._onRest = null;
    }

    configure(opts) {
      Object.assign(this.opts, opts);
      return this;
    }

    setImmediate(value) {
      this.stop();
      this.value = value;
      this.target = value;
      this.velocity = 0;
      if (this._onUpdate) this._onUpdate(this.value, this.velocity);
      return this;
    }

    setTarget(target, initialVelocity) {
      this.target = target;
      if (typeof initialVelocity === 'number' && !Number.isNaN(initialVelocity)) {
        this.velocity = initialVelocity;
      }
      if (Lab.reducedMotion()) {
        this.setImmediate(target);
        if (this._onRest) this._onRest(this.value);
        return this;
      }
      if (!this._raf) {
        this._last = performance.now();
        this._tick = this._tick.bind(this);
        this._raf = requestAnimationFrame(this._tick);
      }
      return this;
    }

    onUpdate(fn) { this._onUpdate = fn; return this; }
    onRest(fn) { this._onRest = fn; return this; }

    stop() {
      if (this._raf) cancelAnimationFrame(this._raf);
      this._raf = 0;
    }

    _tick(now) {
      const rawDt = Math.min(0.05, Math.max(0.0005, (now - this._last) / 1000));
      this._last = now;
      const dt = rawDt * Lab.timeScale;
      const { stiffness, damping, mass } = Lab.springParams(this.opts);

      // Sub-step integration at <= 2ms for rock-solid stability even at high stiffness / 2x speed
      const steps = Math.max(1, Math.ceil(dt / 0.002));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        const force = -stiffness * (this.value - this.target) - damping * this.velocity;
        const accel = force / mass;
        this.velocity += accel * h;
        this.value += this.velocity * h;
      }

      if (this._onUpdate) this._onUpdate(this.value, this.velocity);

      const p = this.opts.precision || 0.001;
      if (Math.abs(this.value - this.target) < p && Math.abs(this.velocity) < p * 10) {
        this.value = this.target;
        this.velocity = 0;
        this._raf = 0;
        if (this._onUpdate) this._onUpdate(this.value, 0);
        if (this._onRest) this._onRest(this.value);
      } else {
        this._raf = requestAnimationFrame(this._tick);
      }
    }
  }

  /**
   * Cubic-bezier evaluator for faithfully reproducing current (A) fixed-duration animations
   * (where interrupting resets velocity to 0 and runs the full duration).
   */
  function cubicBezier(p1x, p1y, p2x, p2y) {
    const cx = 3 * p1x, bx = 3 * (p2x - p1x) - cx, ax = 1 - cx - bx;
    const cy = 3 * p1y, by = 3 * (p2y - p1y) - cy, ay = 1 - cy - by;
    const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
    const sampleY = (t) => ((ay * t + by) * t + cy) * t;
    const sampleDerivX = (t) => (3 * ax * t + 2 * bx) * t + cx;
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      let t = x;
      for (let i = 0; i < 6; i++) {
        const dx = sampleX(t) - x;
        const d = sampleDerivX(t);
        if (Math.abs(dx) < 1e-5 || Math.abs(d) < 1e-6) break;
        t -= dx / d;
      }
      return sampleY(Math.max(0, Math.min(1, t)));
    };
  }

  class FixedTween1D {
    constructor(initialValue = 0) {
      this.value = initialValue;
      this.velocity = 0;
      this._raf = 0;
      this._onUpdate = null;
      this._onRest = null;
    }
    onUpdate(fn) { this._onUpdate = fn; return this; }
    onRest(fn) { this._onRest = fn; return this; }
    stop() { if (this._raf) cancelAnimationFrame(this._raf); this._raf = 0; }
    setImmediate(v) { this.stop(); this.value = v; this.velocity = 0; if (this._onUpdate) this._onUpdate(v, 0); return this; }
    to(target, durationMs, bezier = [0.22, 0.9, 0.3, 1], resetFromValue) {
      this.stop();
      if (typeof resetFromValue === 'number') this.value = resetFromValue;
      const from = this.value;
      const dur = Math.max(1, durationMs);
      const ease = cubicBezier(bezier[0], bezier[1], bezier[2], bezier[3]);
      if (Lab.reducedMotion()) {
        this.setImmediate(target);
        if (this._onRest) this._onRest(target);
        return this;
      }
      let elapsed = 0;
      let last = performance.now();
      let prevVal = from;
      const step = (now) => {
        const dtMs = Math.min(50, Math.max(0.5, now - last));
        last = now;
        elapsed += dtMs * Lab.timeScale;
        const k = Math.min(1, elapsed / dur);
        this.value = from + (target - from) * ease(k);
        this.velocity = (this.value - prevVal) / (Math.max(0.001, dtMs * Lab.timeScale / 1000));
        prevVal = this.value;
        if (this._onUpdate) this._onUpdate(this.value, this.velocity);
        if (k < 1) {
          this._raf = requestAnimationFrame(step);
        } else {
          this.value = target;
          this.velocity = 0;
          this._raf = 0;
          if (this._onUpdate) this._onUpdate(target, 0);
          if (this._onRest) this._onRest(target);
        }
      };
      this._raf = requestAnimationFrame(step);
      return this;
    }
  }

  /**
   * Scaled timeout helper so automated interrupt/loop demos honor speed selector (0.1x - 2x).
   */
  Lab.scaledTimeout = function (fn, ms) {
    return window.setTimeout(fn, Math.max(1, Math.round(ms / Lab.timeScale)));
  };

  /**
   * Scaled duration helper for CSS / WAAPI animations.
   */
  Lab.scaledMs = function (ms) {
    if (Lab.reducedMotion()) return 0.01;
    return Math.max(1, Math.round(ms / Lab.timeScale));
  };

  /**
   * Toggleable real-time Performance Monitor HUD (off by default).
   */
  class PerfHUD {
    constructor() {
      this.active = false;
      this.frames = [];
      this.drops = 0;
      this.longTasks = 0;
      this.lastInputMs = null;
      this._raf = 0;
      this._last = 0;
      this._ltObs = null;
      this._onPointerDown = this._onPointerDown.bind(this);
    }

    start() {
      if (this.active) return;
      this.active = true;
      this.reset();
      document.addEventListener('pointerdown', this._onPointerDown, true);
      try {
        this._ltObs = new PerformanceObserver((list) => {
          this.longTasks += list.getEntries().length;
        });
        this._ltObs.observe({ type: 'longtask', buffered: false });
      } catch {}
      this._last = performance.now();
      const tick = (now) => {
        if (!this.active) return;
        const dt = now - this._last;
        this._last = now;
        if (dt > 0.5 && dt < 2000) {
          this.frames.push(dt);
          if (this.frames.length > 180) this.frames.shift();
          if (dt > 16.67) this.drops++;
        }
        this._render();
        this._raf = requestAnimationFrame(tick);
      };
      this._raf = requestAnimationFrame(tick);
    }

    stop() {
      this.active = false;
      if (this._raf) cancelAnimationFrame(this._raf);
      this._raf = 0;
      document.removeEventListener('pointerdown', this._onPointerDown, true);
      try { this._ltObs?.disconnect(); } catch {}
    }

    reset() {
      this.frames = [];
      this.drops = 0;
      this.longTasks = 0;
      this.lastInputMs = null;
    }

    _onPointerDown() {
      const t0 = performance.now();
      requestAnimationFrame(() => {
        this.lastInputMs = performance.now() - t0;
      });
    }

    _render() {
      if (!this.frames.length) return;
      const latest = this.frames[this.frames.length - 1];
      const sorted = [...this.frames].sort((a, b) => a - b);
      const avg = sorted.reduce((a, b) => a + b, 0) / sorted.length;
      const fps = Math.min(240, Math.round(1000 / Math.max(1, avg)));
      const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
      const p99 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))];

      const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
      set('hud-fps', String(fps));
      set('hud-frame', latest.toFixed(1) + 'ms');
      set('hud-p95', p95.toFixed(1) + 'ms');
      set('hud-p99', p99.toFixed(1) + 'ms');
      set('hud-drops', String(this.drops));
      set('hud-lt', String(this.longTasks));
      set('hud-input', this.lastInputMs === null ? '-' : this.lastInputMs.toFixed(1) + 'ms');
      set('hud-nodes', String(document.querySelectorAll('*').length));

      const canvas = document.getElementById('hud-sparkline');
      if (canvas) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width, h = canvas.height;
        ctx.clearRect(0, 0, w, h);
        // 16.67ms budget line
        const yBudget = h - Math.min(h - 2, (16.67 / 40) * h);
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.35)';
        ctx.beginPath(); ctx.moveTo(0, yBudget); ctx.lineTo(w, yBudget); ctx.stroke();
        const step = w / 120;
        const recent = this.frames.slice(-120);
        recent.forEach((v, i) => {
          const barH = Math.min(h, (v / 40) * h);
          ctx.fillStyle = v > 33.3 ? '#f87171' : v > 16.67 ? '#fbbf24' : '#60a5fa';
          ctx.fillRect(i * step, h - barH, Math.max(1.2, step - 0.5), barH);
        });
      }
    }
  }

  Lab.Spring1D = Spring1D;
  Lab.FixedTween1D = FixedTween1D;
  Lab.cubicBezier = cubicBezier;
  Lab.perfHUD = new PerfHUD();

  Lab.toast = function (msg) {
    const region = document.getElementById('lab-toast-region');
    if (!region) return;
    const el = document.createElement('div');
    el.className = 'lab-toast';
    el.textContent = msg;
    region.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity 160ms ease';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 170);
    }, 2200);
  };
})(window);
