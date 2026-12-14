import { useEffect, useRef, useState } from 'react'
import { reducedMotion } from './motion.ts'

export const rollMs = 400

/** Number that rolls to its new value within 400 ms (VD-032); with reduced motion it just changes. */
export function RollingNumber({ value }: { value: number }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    if (reducedMotion() || from.current === value) {
      from.current = value
      setShown(value)
      return
    }
    const start = from.current
    const t0 = performance.now()
    let frame = 0
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / rollMs)
      const current = Math.round(start + (value - start) * (1 - (1 - k) ** 3))
      from.current = current
      setShown(current)
      if (k < 1) frame = requestAnimationFrame(step)
      else from.current = value
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <span className="rolling-number" data-value={value}>{shown}</span>
}

/** Renders a translated sentence whose numbers roll together; the sentence stays one text node. */
export function RollingText({ format, values }: { format: (...numbers: number[]) => string; values: number[] }) {
  const key = values.join(',')
  const [shown, setShown] = useState(values)
  const from = useRef(values)
  useEffect(() => {
    const target = key.split(',').map(Number)
    if (reducedMotion() || target.every((value, index) => from.current[index] === value)) {
      from.current = target
      setShown(target)
      return
    }
    const start = from.current
    const t0 = performance.now()
    let frame = 0
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / rollMs)
      const current = target.map((value, index) => Math.round((start[index] ?? 0) + (value - (start[index] ?? 0)) * (1 - (1 - k) ** 3)))
      from.current = k < 1 ? current : target
      setShown(current)
      if (k < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [key])
  return <>{format(...shown)}</>
}