// Runs a refresh on an interval only while the page is visible, and once more when it becomes visible again.
export function startPolling(refresh: () => void, intervalMs: number): () => void {
  const timer = window.setInterval(() => {
    if (!document.hidden) refresh()
  }, intervalMs)
  const resume = () => {
    if (!document.hidden) refresh()
  }
  document.addEventListener('visibilitychange', resume)
  return () => {
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', resume)
  }
}

// Keeps the previous reference when a refresh returns identical data, so unchanged polls do not re-render or replay list motion.
export function keepIfEqual<T>(previous: T, next: T): T {
  return JSON.stringify(previous) === JSON.stringify(next) ? previous : next
}
