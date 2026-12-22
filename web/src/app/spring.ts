import { reducedMotion } from './motion.ts'

export interface SpringOptions {
  /** Apple response time in seconds (lower = snappier). */
  response?: number
  /** Apple damping ratio (1.0 = critically damped, no overshoot; < 1.0 = subtle bounce). */
  dampingRatio?: number
  mass?: number
  precision?: number
}

export const springPresets = {
  criticalFast: { response: 0.18, dampingRatio: 1.0 },
  criticalNav: { response: 0.22, dampingRatio: 1.0 },
  microRelease: { response: 0.165, dampingRatio: 0.94 },
  tabElastic: { response: 0.22, dampingRatio: 0.92 },
  drawerOpen: { response: 0.26, dampingRatio: 0.95 },
  drawerClose: { response: 0.20, dampingRatio: 0.95 },
  modalOpen: { response: 0.20, dampingRatio: 1.0 },
  modalClose: { response: 0.16, dampingRatio: 1.0 },
  toastReflow: { response: 0.24, dampingRatio: 1.0 },
} as const satisfies Record<string, SpringOptions>

/** Apple WWDC exponential momentum projection (decelerationRate ≈ 0.998 normal, 0.99 snappier). */
export function projectMomentum(initialVelocityPxPerSec: number, decelerationRate = 0.998): number {
  return (initialVelocityPxPerSec / 1000) * decelerationRate / (1 - decelerationRate)
}

/** Apple soft-boundary rubber-banding resistance. */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  if (dimension <= 0) return 0
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot))
}

function toPhysics(opts: SpringOptions) {
  const mass = Math.max(0.1, opts.mass ?? 1)
  const response = Math.max(0.05, opts.response ?? 0.24)
  const dampingRatio = Math.max(0.1, opts.dampingRatio ?? 1.0)
  const omega = (2 * Math.PI) / response
  return {
    stiffness: omega * omega * mass,
    damping: 2 * dampingRatio * omega * mass,
    mass,
  }
}

/**
 * Interruptible 1D physics spring with velocity preservation and sub-stepped integration.
 * Always retargets from the live presentation value and instantaneous velocity.
 */
export class Spring1D {
  value: number
  target: number
  velocity = 0
  private opts: Required<SpringOptions>
  private raf = 0
  private last = 0
  private updateListener?: (value: number, velocity: number) => void
  private restListener?: (value: number) => void

  constructor(initialValue = 0, opts: SpringOptions = {}) {
    this.value = initialValue
    this.target = initialValue
    this.opts = {
      response: opts.response ?? 0.24,
      dampingRatio: opts.dampingRatio ?? 1.0,
      mass: opts.mass ?? 1,
      precision: opts.precision ?? 0.001,
    }
  }

  configure(opts: SpringOptions): this {
    if (opts.response !== undefined) this.opts.response = opts.response
    if (opts.dampingRatio !== undefined) this.opts.dampingRatio = opts.dampingRatio
    if (opts.mass !== undefined) this.opts.mass = opts.mass
    if (opts.precision !== undefined) this.opts.precision = opts.precision
    return this
  }

  onUpdate(fn: (value: number, velocity: number) => void): this {
    this.updateListener = fn
    return this
  }

  onRest(fn: (value: number) => void): this {
    this.restListener = fn
    return this
  }

  setImmediate(value: number): this {
    this.stop()
    this.value = value
    this.target = value
    this.velocity = 0
    this.updateListener?.(this.value, 0)
    return this
  }

  setTarget(target: number, initialVelocity?: number): this {
    this.target = target
    if (typeof initialVelocity === 'number' && !Number.isNaN(initialVelocity)) {
      this.velocity = initialVelocity
    }
    if (reducedMotion()) {
      this.setImmediate(target)
      this.restListener?.(this.value)
      return this
    }
    if (!this.raf) {
      this.last = performance.now()
      this.raf = requestAnimationFrame(this.tick)
    }
    return this
  }

  stop(): void {
    if (this.raf) {
      cancelAnimationFrame(this.raf)
      this.raf = 0
    }
  }

  // Integration without scheduling a frame, also used to sample compositor keyframes.
  advance(dt: number) {
    const { stiffness, damping, mass } = toPhysics(this.opts)
    const steps = Math.max(1, Math.ceil(dt / 0.002))
    const h = dt / steps

    for (let i = 0; i < steps; i++) {
      const accel = (-stiffness * (this.value - this.target) - damping * this.velocity) / mass
      this.velocity += accel * h
      this.value += this.velocity * h
    }
  }

  private tick = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0.0005, (now - this.last) / 1000))
    this.last = now
    this.advance(dt)
    this.updateListener?.(this.value, this.velocity)

    const p = this.opts.precision
    if (Math.abs(this.value - this.target) < p && Math.abs(this.velocity) < p * 10) {
      this.value = this.target
      this.velocity = 0
      this.raf = 0
      this.updateListener?.(this.value, 0)
      this.restListener?.(this.value)
    } else {
      this.raf = requestAnimationFrame(this.tick)
    }
  }
}
