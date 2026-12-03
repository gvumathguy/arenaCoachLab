/** What counts as the player being there (live inactivity.dart: a click, tap, scroll or key press). */
export const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const

/**
 * Calls `touched` on every click, tap, scroll or key press in `win` (the tab, or the
 * Picture-in-Picture pop-up, whose events never reach the tab). Returns the clean-up.
 */
export function watchActivity(win: Window, touched: () => void): () => void {
  const on = () => touched()
  for (const e of ACTIVITY_EVENTS) win.addEventListener(e, on, { passive: true, capture: true })
  return () => {
    for (const e of ACTIVITY_EVENTS) win.removeEventListener(e, on, { capture: true })
  }
}
