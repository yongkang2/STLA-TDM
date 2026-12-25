import { useEffect, useRef } from 'react'
import { useResolvedAppearance } from './preferences.ts'

const duration = 2200
const rings = [
  { tilt: -0.5, major: 1.62, minor: 0.5, count: 130, light: 1 },
  { tilt: 0.62, major: 1.36, minor: 0.82, count: 104, light: 0.8 },
  { tilt: -0.12, major: 1.86, minor: 0.42, count: 150, light: 0.6 },
  { tilt: 1.15, major: 1.1, minor: 0.62, count: 80, light: 0.5 },
]

interface OrbitPalette {
  base: readonly [string, string, string]
  glow: readonly [string, string, string]
  wash: readonly [string, string]
  starRgb: string
  starAlphaScale: number
  ringRgb: string
  ringAlphaScale: number
  accentRgb: string
  dotRgb: string
  dotAlphaScale: number
  coreRgb: readonly [string, string, string]
  coreAlpha: readonly [number, number]
}

const lightPalette: OrbitPalette = {
  base: ['#b8cde4', '#dce8f5', '#f1f5fb'],
  glow: ['rgba(104, 138, 188, .40)', 'rgba(124, 156, 200, .14)', 'rgba(139, 166, 201, 0)'],
  wash: ['rgba(86, 132, 196, .46)', 'rgba(102, 146, 192, 0)'],
  starRgb: '84, 114, 156',
  starAlphaScale: 1.15,
  ringRgb: '54, 90, 142',
  ringAlphaScale: 0.24,
  accentRgb: '44, 78, 132',
  dotRgb: '72, 108, 156',
  dotAlphaScale: 1.1,
  coreRgb: ['214, 232, 255', '94, 146, 245', '64, 116, 240'],
  coreAlpha: [0.56, 0.22],
}

const darkPalette: OrbitPalette = {
  base: ['#0c0e14', '#11131b', '#161822'],
  glow: ['rgba(52, 97, 200, .24)', 'rgba(52, 97, 200, .08)', 'rgba(52, 97, 200, 0)'],
  wash: ['rgba(88, 130, 232, .22)', 'rgba(88, 130, 232, 0)'],
  starRgb: '176, 198, 240',
  starAlphaScale: 0.85,
  ringRgb: '128, 162, 230',
  ringAlphaScale: 0.18,
  accentRgb: '130, 170, 255',
  dotRgb: '168, 194, 236',
  dotAlphaScale: 0.82,
  coreRgb: ['130, 172, 255', '76, 122, 230', '52, 97, 200'],
  coreAlpha: [0.34, 0.14],
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
const span = (t: number, from: number, to: number) => Math.max(0, Math.min(1, (t - from) / (to - from)))

function seeded(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function fillBackdrop(g: CanvasRenderingContext2D, w: number, h: number, palette: OrbitPalette) {
  const size = Math.min(w, h * 1.5) * 0.3
  const ox = w * 0.5
  const oy = h * 0.5

  const base = g.createLinearGradient(0, 0, w, h)
  base.addColorStop(0, palette.base[0])
  base.addColorStop(0.55, palette.base[1])
  base.addColorStop(1, palette.base[2])
  g.fillStyle = base
  g.fillRect(0, 0, w, h)

  const glow = g.createRadialGradient(ox, oy, 0, ox, oy, size * 2.2)
  glow.addColorStop(0, palette.glow[0])
  glow.addColorStop(0.5, palette.glow[1])
  glow.addColorStop(1, palette.glow[2])
  g.fillStyle = glow
  g.fillRect(0, 0, w, h)

  const washX = ox - size * 0.58
  const washY = oy + size * 0.08
  const wash = g.createRadialGradient(washX, washY, 0, washX, washY, size * 1.18)
  wash.addColorStop(0, palette.wash[0])
  wash.addColorStop(1, palette.wash[1])
  g.fillStyle = wash
  g.fillRect(0, 0, w, h)
}

// Draws the star-orbit scene at progress p (0 to 1); p = 1 is the still picture.
function drawOrbit(g: CanvasRenderingContext2D, w: number, h: number, p: number, palette: OrbitPalette, skipBackdrop = false) {
  const size = Math.min(w, h * 1.5) * 0.3
  const ox = w * 0.5
  const oy = h * 0.5

  if (!skipBackdrop) {
    fillBackdrop(g, w, h, palette)
  }

  const rand = seeded(11)
  for (let i = 0; i < 90; i++) {
    const x = rand() * w
    const y = rand() * h
    const r = 0.4 + rand() * 1.1
    const a = (0.15 + rand() * 0.5) * easeOut(span(p, rand() * 0.5, 0.8)) * palette.starAlphaScale
    g.fillStyle = `rgba(${palette.starRgb}, ${a})`
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }

  const settle = 1 - easeOut(span(p, 0, 1))
  rings.forEach((ring, index) => {
    g.save()
    g.translate(ox, oy)
    g.rotate(ring.tilt - 0.45 * settle * (index % 2 ? -1 : 1))
    const major = size * ring.major
    const minor = size * ring.minor
    g.strokeStyle = `rgba(${palette.ringRgb}, ${palette.ringAlphaScale * ring.light})`
    g.lineWidth = 1
    g.beginPath()
    g.ellipse(0, 0, major, minor, 0, 0, Math.PI * 2)
    g.stroke()
    for (let dot = 0; dot < ring.count; dot++) {
      const t = (Math.PI * 2 * dot) / ring.count
      const arrival = span(p * 1.6 - (dot / ring.count) * 0.6 - index * 0.1, 0, 1)
      const depth = (Math.sin(t + index * 1.7) + 1) / 2
      const accent = dot % 17 === 0
      const alpha = easeOut(arrival) * (0.18 + depth * 0.72) * ring.light * (accent ? 1 : palette.dotAlphaScale)
      g.fillStyle = accent ? `rgba(${palette.accentRgb}, ${alpha})` : `rgba(${palette.dotRgb}, ${alpha})`
      g.beginPath()
      g.arc(Math.cos(t) * major, Math.sin(t) * minor, size * (accent ? 0.012 : 0.0035 + depth * 0.006), 0, Math.PI * 2)
      g.fill()
    }
    g.restore()
  })

  const core = g.createRadialGradient(ox, oy, 0, ox, oy, size * 0.5)
  const level = easeOut(span(p, 0.1, 0.7))
  core.addColorStop(0, `rgba(${palette.coreRgb[0]}, ${palette.coreAlpha[0] * level})`)
  core.addColorStop(0.3, `rgba(${palette.coreRgb[1]}, ${palette.coreAlpha[1] * level})`)
  core.addColorStop(1, `rgba(${palette.coreRgb[2]}, 0)`)
  g.fillStyle = core
  g.fillRect(0, 0, w, h)
}

interface BrandSceneProps {
  // When set, the entrance animation plays on mount and again whenever `replayKey` changes.
  animate?: boolean
  replayKey?: number
  className?: string
}

export function BrandScene({ animate = false, replayKey = 0, className = 'brand-scene' }: BrandSceneProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const progress = useRef(1)
  const animatedKey = useRef<number | null>(null)
  const dark = useResolvedAppearance() === 'dark'

  useEffect(() => {
    const canvas = ref.current
    const g = canvas?.getContext('2d')
    if (!canvas || !g) {
      return
    }

    const palette = dark ? darkPalette : lightPalette
    let frame = 0
    let width = 0
    let height = 0
    let backdrop: HTMLCanvasElement | null = null

    const buildBackdrop = (w: number, h: number, scale: number) => {
      const off = document.createElement('canvas')
      off.width = Math.max(1, Math.round(w * scale))
      off.height = Math.max(1, Math.round(h * scale))
      const og = off.getContext('2d')
      if (!og) return null
      og.setTransform(scale, 0, 0, scale, 0, 0)
      fillBackdrop(og, w, h, palette)
      return off
    }

    // FL-008: Allocate canvas backing store only when dimensions change, never per animation frame.
    const syncSize = (forceBackdrop = false) => {
      const box = canvas.getBoundingClientRect()
      const scale = Math.min(window.devicePixelRatio || 1, 2)
      const nextW = Math.max(1, Math.round(box.width * scale))
      const nextH = Math.max(1, Math.round(box.height * scale))
      if (forceBackdrop || canvas.width !== nextW || canvas.height !== nextH || width !== box.width || height !== box.height) {
        width = box.width
        height = box.height
        canvas.width = nextW
        canvas.height = nextH
        g.setTransform(scale, 0, 0, scale, 0, 0)
        backdrop = buildBackdrop(width, height, scale)
      }
    }

    const render = () => {
      if (width === 0 || height === 0) syncSize(true)
      if (backdrop) g.drawImage(backdrop, 0, 0, width, height)
      drawOrbit(g, width, height, progress.current, palette, Boolean(backdrop))
    }

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const showStill = () => {
      cancelAnimationFrame(frame)
      progress.current = 1
      syncSize(true)
      render()
    }
    syncSize(true)
    const shouldAnimate = animate && !motion.matches && animatedKey.current !== replayKey
    if (shouldAnimate) {
      animatedKey.current = replayKey
      progress.current = 0
      const start = performance.now()
      const tick = (now: number) => {
        progress.current = Math.min(1, (now - start) / duration)
        render()
        if (progress.current < 1) {
          frame = requestAnimationFrame(tick)
        }
      }
      frame = requestAnimationFrame(tick)
    } else {
      showStill()
    }
    motion.addEventListener('change', showStill)

    const observer = new ResizeObserver(() => {
      syncSize()
      render()
    })
    observer.observe(canvas)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      motion.removeEventListener('change', showStill)
    }
  }, [animate, replayKey, dark])

  return <canvas ref={ref} className={className} aria-hidden="true" data-glisse-backdrop="" />
}
