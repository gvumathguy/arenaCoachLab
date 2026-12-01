/** The Lab's fixed "now". Nothing reads the real clock, so screens and tests never drift. */
export const NOW = '2026-12-01T00:00:00Z'
export const NOW_MS = Date.parse(NOW)
export const DAY_MS = 86_400_000
