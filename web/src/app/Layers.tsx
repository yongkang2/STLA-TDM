import { ConfigProvider, Drawer, Modal, type DrawerProps, type ModalProps } from 'antd'
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { reducedMotion } from './motion.ts'
import { Spring1D, springPresets, type SpringOptions } from './spring.ts'

/*
 * Overlay layers (FL-005 C):
 *   - LayerDrawer (level 1): velocity-preserving spring (0.26s open / 0.20s close, damping 0.95),
 *     28% edge offset, 0.985 scale, subtle 0.015 depth push scoped strictly to <main class="page">,
 *     and immediate pointer-events release on close so underlying ledger rows stay clickable.
 *   - LayerModal (level 2): critically damped spring (0.20s open / 0.16s close, damping 1.0),
 *     8px lift and 0.965 scale with no overshoot.
 */

const noAntdMotion = { token: { motion: false } }

interface LayerPhysics {
  direction?: 1 | -1
  openSpring: SpringOptions
  closeSpring: SpringOptions
  apply: (panel: HTMLElement, mask: HTMLElement | null, progress: number) => void
  cleanup?: () => void
}

function drawerPhysics(direction: 1 | -1): LayerPhysics {
  const applyBgDepth = (progress: number) => {
    const page = document.querySelector<HTMLElement>('.prototype-workspace main .page')
    if (!page) return
    if (progress <= 0.002) {
      page.style.transform = ''
      page.style.transformOrigin = ''
    } else {
      page.style.transformOrigin = 'center top'
      page.style.transform = `scale(${(1 - 0.015 * Math.min(1, progress)).toFixed(4)})`
    }
  }
  return {
    direction,
    openSpring: springPresets.drawerOpen,
    closeSpring: springPresets.drawerClose,
    apply(panel, mask, progress) {
      const clamped = Math.max(0, Math.min(1.06, progress))
      const tx = direction * (1 - progress) * 28
      const sc = 0.985 + 0.015 * Math.min(1, progress)
      panel.style.transformOrigin = direction === 1 ? '100% 50%' : '0% 50%'
      panel.style.transform = `translate3d(${tx.toFixed(2)}%, 0, 0) scale(${sc.toFixed(4)})`
      panel.style.opacity = Math.max(0, Math.min(1, clamped * 1.15)).toFixed(3)
      if (mask) mask.style.opacity = Math.max(0, Math.min(1, clamped)).toFixed(3)
      applyBgDepth(progress)
    },
    cleanup() {
      applyBgDepth(0)
    },
  }
}

const modalPhysics: LayerPhysics = {
  openSpring: springPresets.modalOpen,
  closeSpring: springPresets.modalClose,
  apply(panel, mask, progress) {
    const clamped = Math.max(0, Math.min(1.04, progress))
    const ty = (1 - progress) * 8
    const sc = 0.965 + 0.035 * Math.min(1, progress)
    panel.style.transform = `translate3d(0, ${ty.toFixed(2)}px, 0) scale(${sc.toFixed(4)})`
    panel.style.opacity = Math.max(0, Math.min(1, clamped * 1.15)).toFixed(3)
    if (mask) mask.style.opacity = Math.max(0, Math.min(1, clamped)).toFixed(3)
  },
}

const rightDrawerPhysics = drawerPhysics(1)
const leftDrawerPhysics = drawerPhysics(-1)

// Sample the same spring at 120 Hz. Only transforms and opacity change during travel.
function animateRecord(panel: HTMLElement, mask: HTMLElement | null, open: boolean, direction: number,
  spring: Spring1D, onClose: () => void) {
  const page = document.querySelector<HTMLElement>('.prototype-workspace main .page')
  const target = open ? 1 : 0
  spring.target = target
  const frames = [{ value: spring.value, velocity: spring.velocity }]
  for (let i = 0; i < 120; i++) {
    spring.advance(1 / 120)
    frames.push({ value: spring.value, velocity: spring.velocity })
    if (Math.abs(spring.value - target) < .002 && Math.abs(spring.velocity) < .02) break
  }
  frames[frames.length - 1] = { value: target, velocity: 0 }
  const duration = (frames.length - 1) * 1000 / 120
  const options = { duration, fill: 'both' as const }
  panel.style.transformOrigin = direction === 1 ? '100% 50%' : '0% 50%'
  panel.style.opacity = ''
  panel.dataset.moving = 'true'
  const motion = panel.animate(frames.map(({ value }) => ({
    transform: `translate3d(${direction * (1 - value) * 28}%,0,0) scale(${.985 + .015 * Math.min(1, value)})`,
    opacity: Math.min(1, Math.max(0, value * 1.15)),
  })), options)
  const fade = mask?.animate(frames.map(({ value }) => ({ opacity: Math.max(0, Math.min(1, value)) })), options)
  if (page) page.style.transformOrigin = 'center top'
  const depth = page?.animate(frames.map(({ value }) => ({
    transform: `scale(${1 - .015 * Math.max(0, Math.min(1, value))})`,
  })), options)
  const cancel = () => {
    motion.onfinish = null
    motion.oncancel = null
    motion.cancel()
    fade?.cancel()
    depth?.cancel()
    delete panel.dataset.moving
  }
  let finished = false
  motion.oncancel = () => {
    delete panel.dataset.moving
  }
  motion.onfinish = () => {
    finished = true
    spring.setImmediate(target)
    if (page) page.style.transform = open ? 'scale(.985)' : ''
    if (!open) {
      panel.style.opacity = '0'
      // Keep the scrim invisible after the fade is canceled and before React unmounts it.
      if (mask) mask.style.opacity = '0'
    }
    cancel()
    if (!open) onClose()
  }
  return () => {
    if (!finished) {
      // Retarget from the displayed frame, including its velocity, on a quick reversal.
      const index = Math.round(Number(motion.currentTime) * 120 / 1000)
      const frame = frames[Math.min(frames.length - 1, Math.max(0, index))]!
      spring.value = frame.value
      spring.velocity = frame.velocity
      cancel()
    }
  }
}

function useLayerMotion(open: boolean, layerClass: string, panelSelector: string, physics: LayerPhysics) {
  const [mounted, setMounted] = useState(open)
  const springRef = useRef<Spring1D | null>(null)
  if (open && !mounted) setMounted(true)

  useEffect(() => () => {
    springRef.current?.stop()
    physics.cleanup?.()
  }, [physics])

  useLayoutEffect(() => {
    if (!mounted) return
    const root = document.querySelector<HTMLElement>(`.${layerClass}`)
    const panel = root?.querySelector<HTMLElement>(panelSelector) ?? null
    const mask = root?.querySelector<HTMLElement>('.ant-drawer-mask, .ant-modal-mask') ?? null
    const wrap = root?.querySelector<HTMLElement>('.ant-drawer-content-wrapper, .ant-modal-wrap') ?? null

    // Release pointer-events on frame 1 of close so users never wait for exit to finish.
    const pe = open ? '' : 'none'
    if (mask) mask.style.pointerEvents = pe
    if (wrap) wrap.style.pointerEvents = pe
    if (panel) panel.style.pointerEvents = pe

    if (!panel || reducedMotion()) {
      springRef.current?.stop()
      springRef.current = null
      if (panel) {
        panel.style.transform = ''
        panel.style.opacity = ''
        delete panel.dataset.moving
      }
      if (mask) mask.style.opacity = ''
      physics.cleanup?.()
      // oxlint-disable-next-line react/set-state-in-effect -- Reduced motion closes the measured layer before paint.
      if (!open) setMounted(false)
      return
    }

    // A lazy portal can become visible after the opening layout effect has run.
    const spring = springRef.current ?? new Spring1D(open ? 0 : 1, { ...physics.openSpring, precision: 0.002 })
    springRef.current = spring
    spring.configure(open ? physics.openSpring : physics.closeSpring)
    if (physics.direction && root?.classList.contains('record-drawer') && typeof panel.animate === 'function') {
      return animateRecord(panel, mask, open, physics.direction, spring, () => {
        physics.cleanup?.()
        setMounted(false)
      })
    }
    physics.apply(panel, mask, spring.value)
    spring.onUpdate((v) => physics.apply(panel, mask, v))
    spring.onRest((v) => {
      if (!open && v <= 0.01) {
        physics.cleanup?.()
        setMounted(false)
      } else if (open && v >= 0.99) {
        panel.style.transform = ''
        panel.style.opacity = ''
      }
    })
    spring.setTarget(open ? 1 : 0)
  }, [open, mounted, layerClass, panelSelector, physics])

  return mounted
}

export interface LayerDrawerProps extends Omit<DrawerProps, 'title' | 'open'> {
  open: boolean
  title: ReactNode
  /** Where the layer comes from, such as the test a record belongs to. */
  context?: ReactNode
}

export function LayerDrawer({ open, title, context, children, extra, footer, rootClassName, size = 480, ...rest }: LayerDrawerProps) {
  const layerClass = `layer-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const mounted = useLayerMotion(open, layerClass, '.ant-drawer-content-wrapper', rest.placement === 'left' ? leftDrawerPhysics : rightDrawerPhysics)
  return (
    <ConfigProvider theme={noAntdMotion}>
      <Drawer
        {...rest}
        open={mounted}
        size={size}
        rootClassName={['layer-drawer', layerClass, rootClassName].filter(Boolean).join(' ')}
        title={
          <span className="layer-title">
            {context && <span className="layer-context">{context}</span>}
            <span className="layer-heading">{title}</span>
          </span>
        }
        extra={extra}
        footer={footer}
      >
        {children}
      </Drawer>
    </ConfigProvider>
  )
}

export function LayerModal({ open, rootClassName, children, title, footer, ...rest }: Omit<ModalProps, 'open'> & { open: boolean }) {
  const layerClass = `layer-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const mounted = useLayerMotion(open, layerClass, '.ant-modal', modalPhysics)
  return (
    <ConfigProvider theme={noAntdMotion}>
      <Modal
        {...rest}
        open={mounted}
        title={title}
        {...(footer !== undefined ? { footer } : {})}
        rootClassName={['layer-modal', layerClass, rootClassName].filter(Boolean).join(' ')}
      >
        {children}
      </Modal>
    </ConfigProvider>
  )
}
