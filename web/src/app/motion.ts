import gsap from 'gsap'

// One easing curve and three durations (seconds) for every coordinated transition; see docs/DESIGN.md#motion.
export const motion = {
  ease: 'power2.out',
  feedback: 0.12,
  enter: 0.2,
  exit: 0.15,
} as const

export function reducedMotion(): boolean {
  return typeof window === 'undefined' || typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// Fades and lifts freshly shown page content a few pixels; skipped under reduced motion.
export function enterContent(target: Element | null) {
  if (!target || reducedMotion()) return
  gsap.killTweensOf(target)
  gsap.fromTo(target, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: motion.enter, ease: motion.ease, clearProps: 'transform,opacity' })
}
