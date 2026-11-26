import { useEffect, useRef } from 'react'

const rings = [
  { tilt: -0.5, major: 1.62, minor: 0.5, count: 130, light: 1 },
  { tilt: 0.62, major: 1.36, minor: 0.82, count: 104, light: 0.8 },
  { tilt: -0.12, major: 1.86, minor: 0.42, count: 150, light: 0.6 },
  { tilt: 1.15, major: 1.1, minor: 0.62, count: 80, light: 0.5 },
]

function seeded(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Still star-orbit scene; the login page's entrance animation is added with the login feature.
function drawOrbit(g: CanvasRenderingContext2D, w: number, h: number) {
  const size = Math.min(w, h * 1.5) * 0.3
  const ox = w * 0.5
  const oy = h * 0.5

  const base = g.createLinearGradient(0, 0, w, h)
  base.addColorStop(0, '#080e26')
  base.addColorStop(0.55, '#101c4d')
  base.addColorStop(1, '#0a1334')
  g.fillStyle = base
  g.fillRect(0, 0, w, h)

  const glow = g.createRadialGradient(ox, oy, 0, ox, oy, size * 2.2)
  glow.addColorStop(0, 'rgba(70, 120, 255, .32)')
  glow.addColorStop(0.5, 'rgba(70, 120, 255, .1)')
  glow.addColorStop(1, 'rgba(70, 120, 255, 0)')
  g.fillStyle = glow
  g.fillRect(0, 0, w, h)

  const rand = seeded(11)
  for (let i = 0; i < 90; i++) {
    const x = rand() * w
    const y = rand() * h
    const r = 0.4 + rand() * 1.1
    const a = 0.15 + rand() * 0.5
    rand()
    g.fillStyle = `rgba(200, 220, 255, ${a})`
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }

  rings.forEach((ring, index) => {
    g.save()
    g.translate(ox, oy)
    g.rotate(ring.tilt)
    const major = size * ring.major
    const minor = size * ring.minor
    g.strokeStyle = `rgba(160, 195, 255, ${0.16 * ring.light})`
    g.lineWidth = 1
    g.beginPath()
    g.ellipse(0, 0, major, minor, 0, 0, Math.PI * 2)
    g.stroke()
    for (let dot = 0; dot < ring.count; dot++) {
      const t = (Math.PI * 2 * dot) / ring.count
      const depth = (Math.sin(t + index * 1.7) + 1) / 2
      const accent = dot % 17 === 0
      const alpha = (0.18 + depth * 0.72) * ring.light
      g.fillStyle = accent ? `rgba(225, 238, 255, ${alpha})` : `rgba(140, 180, 255, ${alpha})`
      g.beginPath()
      g.arc(Math.cos(t) * major, Math.sin(t) * minor, size * (accent ? 0.012 : 0.0035 + depth * 0.006), 0, Math.PI * 2)
      g.fill()
    }
    g.restore()
  })

  const core = g.createRadialGradient(ox, oy, 0, ox, oy, size * 0.5)
  core.addColorStop(0, 'rgba(220, 235, 255, .5)')
  core.addColorStop(0.3, 'rgba(110, 160, 255, .16)')
  core.addColorStop(1, 'rgba(80, 130, 255, 0)')
  g.fillStyle = core
  g.fillRect(0, 0, w, h)
}

export function BrandScene() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const g = canvas?.getContext('2d')
    if (!canvas || !g) {
      return
    }

    const render = () => {
      const box = canvas.getBoundingClientRect()
      const scale = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(box.width * scale)
      canvas.height = Math.round(box.height * scale)
      g.setTransform(scale, 0, 0, scale, 0, 0)
      drawOrbit(g, box.width, box.height)
    }

    render()
    const observer = new ResizeObserver(render)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])

  return <canvas ref={ref} className="brand-scene" aria-hidden="true" />
}
