import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App.tsx'
import { AppProviders } from './app/AppProviders.tsx'
import { RecoveryGate } from './features/recovery/RecoveryGate.tsx'
import './index.css'
import './app/controls.css'

// macOS-style auto-hiding scrollbars: reveal thumbs only while actively scrolling.
if (typeof window !== 'undefined') {
  const timers = new WeakMap<Element, number>()
  window.addEventListener(
    'scroll',
    (event) => {
      const target =
        event.target === document || event.target === window
          ? document.documentElement
          : event.target instanceof Element
            ? event.target
            : null
      if (!target) return
      target.setAttribute('data-scrolling', 'true')
      const prev = timers.get(target)
      if (prev) window.clearTimeout(prev)
      timers.set(
        target,
        window.setTimeout(() => {
          target.removeAttribute('data-scrolling')
          timers.delete(target)
        }, 850),
      )
    },
    { capture: true, passive: true },
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders>
      <RecoveryGate>
        <App />
      </RecoveryGate>
    </AppProviders>
  </StrictMode>,
)
