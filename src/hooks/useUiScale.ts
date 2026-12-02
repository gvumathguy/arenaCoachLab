import { useEffect, useSyncExternalStore } from 'react'
import { effectiveScale, type DisplaySize } from '../core/settings/uiScale'

const onResize = (fn: () => void) => {
  window.addEventListener('resize', fn)
  return () => window.removeEventListener('resize', fn)
}

/** The scale the app is drawn at for this window and Display size choice, to two decimals (1.15 = 115%). */
export function useUiScale(choice: DisplaySize): number {
  const width = useSyncExternalStore(onResize, () => window.innerWidth)
  const height = useSyncExternalStore(onResize, () => window.innerHeight)
  return Math.round(effectiveScale(width, height, choice) * 100) / 100
}

/**
 * The scale the page is drawn at right now (1 when not zoomed). Pointer positions and
 * getBoundingClientRect are in screen px on a zoomed page; code that mixes them with layout px
 * (a popover's left/top, a glow's offset, a scroll position) divides by this.
 */
export function currentUiScale(): number {
  const v = Number(document.documentElement.style.getPropertyValue('--ui-scale'))
  return v > 0 ? v : 1
}

/**
 * Settings › Appearance, applied to the whole page and taken off again when the app unmounts.
 * Display size: draws the page at `scale`, as a browser's zoom does (CSS `zoom` on <html>; the layout
 * re-flows at the window's width divided by the scale). `--ui-scale` lets full-height rules divide by
 * it, since viewport units grow with the zoom (tokens.css), and is what currentUiScale reads.
 * Highlight clickable items: an attribute the card styles key on (cards.css).
 */
export function useApplyAppearance(scale: number, highlightClickable: boolean) {
  useEffect(() => {
    const style = document.documentElement.style
    if (scale !== 1) {
      style.setProperty('zoom', String(scale))
      style.setProperty('--ui-scale', String(scale))
    }
    return () => {
      style.removeProperty('zoom')
      style.removeProperty('--ui-scale')
    }
  }, [scale])
  useEffect(() => {
    document.documentElement.toggleAttribute('data-highlight-clickable', highlightClickable)
    return () => document.documentElement.removeAttribute('data-highlight-clickable')
  }, [highlightClickable])
}
