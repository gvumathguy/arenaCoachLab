import { MANA_ORDER, type ManaColor } from '../models'

/**
 * One symbol of a mana cost, as printed on the card:
 * - generic: a number (`{2}`), X, or another non-colored symbol (`{C}`, `{S}`), drawn as a gray pip with its text
 * - colored: one color (`{W}`), or two for hybrid (`{G/W}`), optionally Phyrexian (`{B/P}`)
 * - twobrid / colorless-hybrid (`{2/W}`, `{C/W}`): half gray with its text, half the color
 */
export type ManaSymbol =
  | { kind: 'generic'; text: string }
  | { kind: 'colored'; colors: ManaColor[]; phyrexian: boolean }
  | { kind: 'split'; text: string; color: ManaColor }

const isColor = (s: string): s is ManaColor => (MANA_ORDER as readonly string[]).includes(s)

/** Parses a cost like `{2}{W}{W}`; for a double-faced card (`{1}{G} // {3}`) only the front face. Unknown symbols are kept as gray text. */
export function parseManaCost(cost?: string): ManaSymbol[] {
  if (!cost) return []
  const front = cost.split(' // ')[0]
  const out: ManaSymbol[] = []
  for (const m of front.matchAll(/\{([^}]+)\}/g)) {
    const parts = m[1].toUpperCase().split('/')
    const phyrexian = parts.includes('P')
    const colors = parts.filter(isColor)
    const other = parts.filter((p) => p !== 'P' && !isColor(p))
    if (colors.length && other.length) out.push({ kind: 'split', text: other[0], color: colors[0] })
    else if (colors.length) out.push({ kind: 'colored', colors, phyrexian })
    else out.push({ kind: 'generic', text: parts.join('/') })
  }
  return out
}

/** Mana value of a cost (X counts 0; hybrid counts 1; `{2/W}` counts 2), as on the card. */
export function manaValueOf(cost?: string): number {
  return parseManaCost(cost).reduce((n, s) => {
    if (s.kind === 'generic') return n + (/^\d+$/.test(s.text) ? Number(s.text) : s.text === 'X' ? 0 : 1)
    if (s.kind === 'split') return n + (/^\d+$/.test(s.text) ? Number(s.text) : 1)
    return n + 1
  }, 0)
}
