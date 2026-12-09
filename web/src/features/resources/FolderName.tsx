import { Tooltip } from 'antd'
import { useEffect, useRef, useState } from 'react'

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

export function FolderName({ name, active }: { name: string; active: boolean }) {
  const label = useRef<HTMLSpanElement>(null)
  const [display, setDisplay] = useState(name)
  const [hovered, setHovered] = useState(false)

  useEffect(() => {
    const element = label.current
    if (!element) return
    const measure = () => {
      const width = element.clientWidth
      if (!width) return
      const context = document.createElement('canvas').getContext('2d')
      if (!context) return
      context.font = getComputedStyle(element).font
      if (context.measureText(name).width <= width) {
        setDisplay(name)
        return
      }
      const characters = Array.from(graphemes.segment(name), ({ segment }) => segment)
      let lower = 0
      let upper = characters.length - 1
      let fitted = '…'
      while (lower <= upper) {
        const count = Math.floor((lower + upper) / 2)
        const tail = Math.floor(count * 0.4)
        const candidate = characters.slice(0, count - tail).join('') + '…'
          + characters.slice(characters.length - tail).join('')
        if (context.measureText(candidate).width <= width) {
          fitted = candidate
          lower = count + 1
        } else {
          upper = count - 1
        }
      }
      setDisplay(fitted)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [name])

  return (
    <Tooltip title={name} open={display !== name && (hovered || active)} onOpenChange={setHovered}>
      <span className="folder-name" ref={label}>
        <span aria-hidden="true">{display}</span>
      </span>
    </Tooltip>
  )
}
