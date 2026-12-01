export type ManaColor = 'W' | 'U' | 'B' | 'R' | 'G'

export const MANA_ORDER: readonly ManaColor[] = ['W', 'U', 'B', 'R', 'G']

export interface CardEntry {
  name: string
  count: number
  colors: ManaColor[]
  type: 'creature' | 'spell' | 'land' | 'other'
}

export interface MatchResult {
  id: string
  deckId: string
  /** ISO 8601, UTC */
  playedAt: string
  won: boolean
  opponentColors: ManaColor[]
  onPlay: boolean
  turns: number
}

export type Format = 'Standard' | 'Historic' | 'Explorer' | 'Limited'

export interface Deck {
  id: string
  name: string
  format: Format
  colors: ManaColor[]
  cards: CardEntry[]
}
