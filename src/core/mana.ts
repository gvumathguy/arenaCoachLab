import { MANA_ORDER, type ManaColor } from './models'

export interface ManaSwatch {
  fill: string
  /** Text color that reads on `fill`. */
  ink: string
  name: string
}

/** Standard, easily recognizable WUBRG shades (same as the live app). */
export const MANA: Record<ManaColor, ManaSwatch> = {
  W: { fill: '#F4ECD0', ink: '#3A3220', name: 'White' },
  U: { fill: '#4B9FE0', ink: '#0B2238', name: 'Blue' },
  B: { fill: '#8A7B8E', ink: '#17121A', name: 'Black' },
  R: { fill: '#B3261E', ink: '#FFF4F2', name: 'Red' },
  G: { fill: '#3FA862', ink: '#0D2616', name: 'Green' },
}

export const COLORLESS = '#B9B4AA'
export const GOLD = '#D9B46A'

export function sortColors(colors: readonly ManaColor[]): ManaColor[] {
  return MANA_ORDER.filter((c) => colors.includes(c))
}

export function deckAccent(colors: readonly ManaColor[]): { solid: string; gradient: string } {
  const sorted = sortColors(colors)
  if (sorted.length === 0) return { solid: COLORLESS, gradient: `linear-gradient(90deg, ${COLORLESS}, ${COLORLESS})` }
  const fills = sorted.map((c) => MANA[c].fill)
  if (fills.length === 1) return { solid: fills[0], gradient: `linear-gradient(90deg, ${fills[0]}, ${fills[0]})` }
  return { solid: fills[0], gradient: `linear-gradient(90deg, ${fills.join(', ')})` }
}

/**
 * The soft glow behind a deck page: one radial glow per color, in WUBRG order from
 * left to right along the top edge, so a multicolor deck reads as all its colors
 * rather than only the first. A mono deck keeps one wide glow.
 */
export function deckWash(colors: readonly ManaColor[]): string {
  const sorted = sortColors(colors)
  const fills = sorted.length ? sorted.map((c) => MANA[c].fill) : [COLORLESS]
  if (fills.length === 1) return `radial-gradient(70% 100% at 20% 0%, ${fills[0]}, transparent 70%)`
  const step = 60 / (fills.length - 1)
  return fills.map((f, i) => `radial-gradient(45% 95% at ${Math.round(10 + i * step)}% 0%, ${f}, transparent 70%)`).join(', ')
}

export function colorLabel(colors: readonly ManaColor[]): string {
  const sorted = sortColors(colors)
  if (sorted.length === 0) return 'Colorless'
  if (sorted.length === 1) return `Mono-${MANA[sorted[0]].name}`
  return sorted.length >= 3 ? 'Multicolor' : sorted.map((c) => MANA[c].name).join('-')
}
