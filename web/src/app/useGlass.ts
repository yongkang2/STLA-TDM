import { useSyncExternalStore } from 'react'

const solid = window.matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)')

function subscribe(update: () => void) {
  solid.addEventListener('change', update)
  return () => solid.removeEventListener('change', update)
}

export function useGlass() {
  return useSyncExternalStore(subscribe, () => !solid.matches && !!window.CSS?.supports?.('backdrop-filter', 'blur(1px)'))
}
