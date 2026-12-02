import { useEffect } from 'react'
import { currentUiScale } from './useUiScale'

/** The cards that glow under the pointer (see styles/glow.css). */
export const GLOW_SELECTOR = '.panel-card, .deck-stat, .fcard, .kpi, .tile, .deck-card'

/**
 * Follows the pointer with a soft glow on the card beneath it: one listener on
 * the document, one style write per frame. Returns a cleanup function.
 * Exported for tests; the app uses usePointerGlow.
 */
export function attachPointerGlow(root: Document = document): () => void {
  let frame = 0
  let pending: { el: HTMLElement; x: number; y: number } | null = null
  const move = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const el = (e.target as Element | null)?.closest?.(GLOW_SELECTOR) as HTMLElement | null
    if (!el) return
    const r = el.getBoundingClientRect()
    // Screen px to the card's own px (Display size may have the page zoomed).
    const scale = currentUiScale()
    pending = { el, x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale }
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      if (!pending) return
      pending.el.classList.add('has-glow')
      pending.el.style.setProperty('--gx', `${Math.round(pending.x)}px`)
      pending.el.style.setProperty('--gy', `${Math.round(pending.y)}px`)
      pending = null
    })
  }
  root.addEventListener('pointermove', move, { passive: true })
  return () => {
    root.removeEventListener('pointermove', move)
    if (frame) cancelAnimationFrame(frame)
  }
}

/** Turns the glow on for mouse users who haven't asked for reduced motion. */
export function usePointerGlow(): void {
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    return attachPointerGlow(document)
  }, [])
}
