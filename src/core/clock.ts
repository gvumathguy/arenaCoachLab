/**
 * The Lab's "now". Demo data uses a fixed date so screens and tests never
 * drift; the player's own games use the real clock (see `setRealClock`).
 */
export const NOW = '2026-12-01T00:00:00Z'
export const DAY_MS = 86_400_000
/** The fixed demo "now". */
export const NOW_MS = Date.parse(NOW)

let real = false
/** Switch period filters to the real clock (the player's own games) or back to the demo date. */
export function setRealClock(on: boolean): void {
  real = on
}
/** Now, in ms: the real time for the player's games, the fixed demo date otherwise. */
export function nowMs(): number {
  return real ? Date.now() : NOW_MS
}
