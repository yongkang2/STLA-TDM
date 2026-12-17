import { ConfigProvider, Drawer, Modal, type DrawerProps, type ModalProps } from 'antd'
import gsap from 'gsap'
import { CustomEase } from 'gsap/CustomEase'
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { reducedMotion } from './motion.ts'

/*
 * Overlay layers, chosen by how much the content holds and whether the page must stay readable beside it:
 *   - LayerDrawer (level 1): details, record forms and result lists that are read against the page; a light scrim keeps the ledger visible.
 *   - LayerModal (level 2): short decisions that block until answered; the most opaque surface.
 *   - Long multi-step work gets its own route instead of an overlay.
 * Ant Design keeps focus, Escape and the scrim; GSAP drives the entrance and exit so a quick close-and-reopen continues from where it is.
 * The layer stays mounted while it animates out, so callers keep rendering the last content until it is gone.
 */

const noAntdMotion = { token: { motion: false } }
gsap.registerPlugin(CustomEase)
const openEase = CustomEase.create('glass-open', '.22,1.32,.32,1')
const closeEase = CustomEase.create('glass-close', '.2,.74,.18,1')
const fadeEase = CustomEase.create('glass-fade', '.25,.1,.25,1')
const drawerOpenEase = CustomEase.create('glass-drawer-open', '.22,.9,.3,1')

interface LayerTiming { open: number, close: number, fade: number, openEase: gsap.EaseString | gsap.EaseFunction }
const modalTiming: LayerTiming = { open: 0.22, close: 0.22, fade: 0.15, openEase }
const drawerTiming: LayerTiming = { open: 0.3, close: 0.22, fade: 0.2, openEase: drawerOpenEase }

function useLayerMotion(open: boolean, layerClass: string, panelSelector: string, from: gsap.TweenVars, timing: LayerTiming = modalTiming) {
  const [mounted, setMounted] = useState(open)
  const shown = useRef(false)
  const scope = useRef<gsap.Context | null>(null)
  if (open && !mounted) setMounted(true)

  useEffect(() => () => scope.current?.revert(), [])

  useLayoutEffect(() => {
    if (!mounted) return
    const root = document.querySelector(`.${layerClass}`)
    const panel = root?.querySelector(panelSelector)
    const mask = root?.querySelector('.ant-drawer-mask, .ant-modal-mask')
    const targets = [panel, mask].filter(Boolean) as Element[]
    const finish = () => {
      shown.current = false
      setMounted(false)
    }
    // Cancel the pending close callback even when motion preferences change mid-flight.
    gsap.killTweensOf(targets)
    if (!panel || reducedMotion()) {
      if (panel) gsap.set(targets, { clearProps: 'transform,opacity' })
      if (open) shown.current = true
      else finish()
      return
    }
    scope.current ??= gsap.context(() => undefined)
    scope.current.add(() => {
      if (open) {
        if (!shown.current) {
          gsap.set(panel, { ...from, opacity: 0 })
          if (mask) gsap.set(mask, { opacity: 0 })
        }
        shown.current = true
        gsap.to(panel, { x: 0, y: 0, xPercent: 0, scale: 1, clearProps: 'transform,transformOrigin', duration: timing.open, ease: timing.openEase })
        gsap.to(targets, { opacity: 1, duration: timing.fade, ease: fadeEase })
      } else {
        gsap.to(panel, { ...from, duration: timing.close, ease: closeEase, onComplete: finish })
        gsap.to(targets, { opacity: 0, duration: timing.fade, ease: fadeEase })
      }
    })
  }, [open, mounted, layerClass, panelSelector, from, timing])

  return mounted
}

const rightDrawerFrom = { xPercent: 40, scale: 0.985, transformOrigin: '100% 50%' }
const leftDrawerFrom = { xPercent: -40, scale: 0.985, transformOrigin: '0% 50%' }
const modalFrom = { y: 8, scale: 0.978 }

export interface LayerDrawerProps extends Omit<DrawerProps, 'title' | 'open'> {
  open: boolean
  title: ReactNode
  /** Where the layer comes from, such as the test a record belongs to. */
  context?: ReactNode
}

export function LayerDrawer({ open, title, context, children, extra, footer, rootClassName, size = 480, ...rest }: LayerDrawerProps) {
  const layerClass = `layer-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const mounted = useLayerMotion(open, layerClass, '.ant-drawer-content-wrapper', rest.placement === 'left' ? leftDrawerFrom : rightDrawerFrom, drawerTiming)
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
  const mounted = useLayerMotion(open, layerClass, '.ant-modal', modalFrom)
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
