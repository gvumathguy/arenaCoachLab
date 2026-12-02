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
 * Draws the whole page at `scale`, as a browser's zoom does (CSS `zoom` on <html>; the layout
 * re-flows at the window's width divided by the scale). `--ui-scale` lets full-height rules
 * divide by it, since viewport units grow with the zoom (shell.css).
 */
export function useApplyUiScale(scale: number) {
  useEffect(() => {
    const style = document.documentElement.style
    if (scale === 1) {
      style.removeProperty('zoom')
      style.removeProperty('--ui-scale')
    } else {
      style.setProperty('zoom', String(scale))
      style.setProperty('--ui-scale', String(scale))
    }
  }, [scale])
}
