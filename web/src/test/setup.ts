// jsdom has no matchMedia, which Ant Design's responsive layout (Form, Row) needs.
// Tests run as with reduced motion: overlays and pages switch state at once, as they do for people who ask for it.
if (typeof window !== 'undefined' && !window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: query.includes('prefers-reduced-motion: reduce'),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  })
}

// Glisse checks capture on pointer-up even for a click. jsdom never captures
// pointers. Drag and release are exercised by the real-browser tests.
if (typeof Element !== 'undefined' && !('hasPointerCapture' in Element.prototype)) {
  Object.defineProperty(Element.prototype, 'hasPointerCapture', { writable: true, value: () => false })
}

// Ant Design's Select, Tree, and Table measure with ResizeObserver, which jsdom also lacks.
if (typeof window !== 'undefined' && !('ResizeObserver' in window)) {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Object.defineProperty(window, 'ResizeObserver', { writable: true, value: ResizeObserverStub })
  Object.defineProperty(globalThis, 'ResizeObserver', { writable: true, value: ResizeObserverStub })
}

// Ant Design is heavy in jsdom; the full suite runs files in parallel, so allow slow renders.
import { configure } from '@testing-library/react'

configure({ asyncUtilTimeout: 8000 })
