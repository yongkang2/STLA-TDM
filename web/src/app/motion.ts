export function reducedMotion(): boolean {
  return typeof window === 'undefined' || typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function revealSection(target: Element | null) {
  if (!target || reducedMotion() || !target.animate) return
  return target.animate(
    [{ opacity: 0.65, translate: '0 3px' }, { opacity: 1, translate: '0 0' }],
    { duration: 170, easing: 'cubic-bezier(.22,.75,.25,1)' },
  )
}
