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
  // Detail (always present in fixtures; optional so hand-built test games stay short)
  /** Games of one Bo3 match share it; a Bo1 game's matchId is its own id. */
  matchId?: string
  bo?: Bo
  gameNo?: 1 | 2 | 3
  /** Game 2 or 3 of a Bo3, after sideboarding. */
  postBoard?: boolean
  minutes?: number
  keptCards?: 7 | 6 | 5
  landsInOpener?: number
  /** Lands on the battlefield at the end of each of your turns. */
  landsByTurn?: number[]
  opponentArchetype?: string
  /** Distinct nonland cards you drew this game. */
  drawn?: string[]
  /** Per turn, [you, them]. */
  timeline?: { life: [number, number][]; board: [number, number][]; hand: [number, number][] }
  sideboard?: { in: string[]; out: string[] }
  mana?: 'normal' | 'screw' | 'flood' | 'both'
  /** The Limited run this game belongs to. */
  runId?: string
}

export type Bo = 'Bo1' | 'Bo3'

export type Format = 'Standard' | 'Historic' | 'Explorer' | 'Limited' | 'Brawl'

export interface Deck {
  id: string
  name: string
  format: Format
  colors: ManaColor[]
  cards: CardEntry[]
}

export interface LimitedRun {
  id: string
  setName: string
  kind: 'Premier Draft' | 'Quick Draft' | 'Sealed'
  startedAt: string
  wins: number
  losses: number
  gems: number
  /** Still being played (fewer than 7 wins and 3 losses). */
  active: boolean
  deckId: string
  picks: { pack: 1 | 2 | 3; pick: number; card: string; colors: ManaColor[] }[]
}

export interface Commander {
  id: string
  name: string
  colors: ManaColor[]
  deckId: string
}

export interface LadderPlayer {
  id: string
  name: string
  rating: number
  wins: number
  losses: number
  deckName: string
  colors: ManaColor[]
  you?: boolean
}

export interface LadderMatch {
  id: string
  a: string
  b: string
  winner: string
  playedAt: string
  note?: string
}

export interface Ladder {
  id: string
  name: string
  season: string
  players: LadderPlayer[]
  matches: LadderMatch[]
}

export type RankTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Mythic'

export interface RankInfo {
  format: Format
  tier: RankTier
  step: 1 | 2 | 3 | 4
  mythicPercent?: number
}
