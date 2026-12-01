import { MANA_ORDER, type CardEntry, type ManaColor, type SpellKind } from '../models'

/** Card facts for an Arena card id (Scryfall `arena_id`). */
export interface CardInfo {
  grpId: number
  name: string
  /** Card colors (not color identity), WUBRG-sorted. */
  colors: ManaColor[]
  typeLine?: string
  manaValue?: number
  /** `{1}{W}{W}` */
  manaCost?: string
}

/** The bundled list's row: [name, type line, mana value, colors as "WU"]. */
export type CardRow = [string, string, number, string]

export function toColors(s: string): ManaColor[] {
  return MANA_ORDER.filter((c) => s.toUpperCase().includes(c))
}

export function fromRow(grpId: number, r: CardRow, manaCost?: string): CardInfo {
  return { grpId, name: r[0], typeLine: r[1], manaValue: r[2], colors: toColors(r[3] ?? ''), manaCost }
}

/** The front face is a land. */
export function isLand(typeLine?: string): boolean {
  return !!typeLine && /\bLand\b/.test(typeLine.split(' // ')[0])
}

/** The Lab's card type bucket for a type line. */
export function cardType(typeLine?: string): CardEntry['type'] {
  if (!typeLine) return 'other'
  const front = typeLine.split(' // ')[0]
  if (isLand(front)) return 'land'
  if (/\bCreature\b/.test(front)) return 'creature'
  if (/\b(Instant|Sorcery|Enchantment|Artifact|Planeswalker|Battle|Kindred)\b/.test(front)) return 'spell'
  return 'other'
}

/**
 * The deck-list group of a noncreature, nonland card from its type line (front
 * face): "Legendary Planeswalker — Jace" → planeswalker. Creatures and lands
 * (artifact creatures, artifact lands included) give undefined.
 */
export function spellKind(typeLine?: string): SpellKind | undefined {
  if (!typeLine) return undefined
  const front = typeLine.split(' // ')[0]
  if (/\b(Creature|Land)\b/.test(front)) return undefined
  if (/\bPlaneswalker\b/.test(front)) return 'planeswalker'
  if (/\bBattle\b/.test(front)) return 'battle'
  if (/\bInstant\b/.test(front)) return 'instant'
  if (/\bSorcery\b/.test(front)) return 'sorcery'
  if (/\bEnchantment\b/.test(front)) return 'enchantment'
  if (/\bArtifact\b/.test(front)) return 'artifact'
  return undefined
}

/** A double-faced card ("Front // Back"): the preview can flip. */
export const isDoubleFaced = (name: string) => name.includes(' // ')

/** Scryfall's card page for a name (an exact-name search lands on the card). */
export function scryfallCardUrl(name: string): string {
  return `https://scryfall.com/search?q=${encodeURIComponent(`!"${name}"`)}`
}

/**
 * Scryfall's image of the exact Arena printing, by Arena card id: right for
 * Alchemy rebalanced cards (A-), cards with an Arena-only name and Arena art.
 */
export function scryfallArenaImageUrl(grpId: number, back = false): string {
  const p = new URLSearchParams({ format: 'image', version: 'normal' })
  if (back) p.set('face', 'back')
  return `https://api.scryfall.com/cards/arena/${grpId}?${p}`
}

/** Scryfall's image of a card by exact name (the API redirects to the image); `back` for the back face. */
export function scryfallImageUrl(name: string, back = false): string {
  const p = new URLSearchParams({ exact: name, format: 'image', version: 'normal' })
  if (back) p.set('face', 'back')
  return `https://api.scryfall.com/cards/named?${p}`
}
