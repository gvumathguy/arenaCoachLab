/**
 * Settings › Appearance › Display size (ported from the live app's ui_scale.dart): how big
 * everything is drawn. Auto grows the app on big monitors and leaves phones and laptops as
 * they are; a fixed size replaces it. Pure: the window's size in, a zoom factor out.
 */
export type DisplaySize = 'auto' | 'p90' | 'p100' | 'p115' | 'p130' | 'p150'

export const DISPLAY_SIZES: readonly { id: DisplaySize; label: string; factor: number | null }[] = [
  { id: 'auto', label: 'Auto', factor: null },
  { id: 'p90', label: '90%', factor: 0.9 },
  { id: 'p100', label: '100%', factor: 1 },
  { id: 'p115', label: '115%', factor: 1.15 },
  { id: 'p130', label: '130%', factor: 1.3 },
  { id: 'p150', label: '150%', factor: 1.5 },
]

export function parseDisplaySize(v: unknown): DisplaySize {
  return DISPLAY_SIZES.find((d) => d.id === v)?.id ?? 'auto'
}

/** Window widths (px) and the scale at each; linear between, flat after the last. */
const STOPS: readonly (readonly [number, number])[] = [[1600, 1], [1920, 1.15], [2560, 1.35], [3440, 1.6]]
/** A short window is never scaled into fewer rows than this. */
const MIN_HEIGHT = 640
/** Below this width (phones) nothing is drawn smaller than 100%: 90% would shrink touch targets under 44 px. */
const NO_SHRINK_BELOW = 600
/** A scaled-up layout keeps at least this width: the phone layout's minimum... */
const MIN_PHONE_WIDTH = 360
/** ...and the desktop layout's (PHONE_QUERY: the sidebar layout starts at 900 px). CSS breakpoints follow
 *  the real window, not the scaled one, so a desktop window must keep a desktop's width after scaling. */
export const DESKTOP_FROM = 900

/** The automatic scale for a window of this size. */
export function autoScale(width: number, height: number): number {
  let s = STOPS[0][1]
  if (width >= STOPS[STOPS.length - 1][0]) s = STOPS[STOPS.length - 1][1]
  else {
    for (let i = 1; i < STOPS.length; i++) {
      const [w0, s0] = STOPS[i - 1]
      const [w1, s1] = STOPS[i]
      if (width < w1) {
        s = width <= w0 ? s0 : s0 + ((s1 - s0) * (width - w0)) / (w1 - w0)
        break
      }
    }
  }
  return Math.max(1, Math.min(s, height / MIN_HEIGHT))
}

/** The scale used: Auto, or the chosen size, never so large that the layout gets narrower than it can be. */
export function effectiveScale(width: number, height: number, choice: DisplaySize): number {
  const f = DISPLAY_SIZES.find((d) => d.id === choice)?.factor ?? null
  if (f === null) return autoScale(width, height)
  if (f <= 1) return width < NO_SHRINK_BELOW ? 1 : f
  const floor = width >= DESKTOP_FROM ? DESKTOP_FROM : MIN_PHONE_WIDTH
  return Math.max(1, Math.min(f, width / floor))
}

// On a zoomed page the browser reports the pointer (clientX) and getBoundingClientRect in screen px,
// while the page lays out (SVG coordinates, left/top, scroll offsets) in its own px. These convert.

/** A pointer position as a coordinate inside an element: `drawn` is its width on screen, `laidOut` its own width. */
export function toLayout(client: number, boxStart: number, drawn: number, laidOut: number): number {
  const d = client - boxStart
  return drawn > 0 && laidOut > 0 ? (d * laidOut) / drawn : d
}

/** A box from getBoundingClientRect, in the page's own px. */
export function unscaleBox<B extends { left: number; top: number; right: number; bottom: number }>(box: B, scale: number): { left: number; top: number; right: number; bottom: number } {
  if (scale === 1) return { left: box.left, top: box.top, right: box.right, bottom: box.bottom }
  return { left: box.left / scale, top: box.top / scale, right: box.right / scale, bottom: box.bottom / scale }
}
