export type ManaColor = 'W' | 'U' | 'B' | 'R' | 'G'

export const MANA_ORDER: readonly ManaColor[] = ['W', 'U', 'B', 'R', 'G']

/** Noncreature spell groups in a deck list, in display order. */
export const SPELL_KINDS = ['instant', 'sorcery', 'enchantment', 'artifact', 'planeswalker', 'battle'] as const
export type SpellKind = (typeof SPELL_KINDS)[number]

export interface CardEntry {
  name: string
  count: number
  colors: ManaColor[]
  type: 'creature' | 'spell' | 'land' | 'other'
  /** For noncreature, nonland cards: which deck-list group (from the card's type line). */
  kind?: SpellKind
  /** Arena card id, when the card came from a real log. */
  grpId?: number
  manaValue?: number
  manaCost?: string
  /** A Brawl deck's commander (Arena's command zone): listed with the deck's cards, apart in the list and export. */
  commander?: boolean
}

export interface MatchResult {
  id: string
  deckId: string
  /** ISO 8601, UTC */
  playedAt: string
  won: boolean
  opponentColors: ManaColor[]
  /** On the play; unset when the log can't say (a game filled in from the room after a drawn game). */
  onPlay?: boolean
  /** Your turns this game (the length of `timeline` and `landsByTurn`). */
  turns: number
  /** Arena's own turn count (each player's turn counted separately), from a real log. Shown in pairs: see `gameTurn`. */
  gameTurns?: number
  /** How the game ended, from a real log: Game, Concede, Timeout… */
  endReason?: string
  // Detail (always present in fixtures; optional so hand-built test games stay short)
  /** Games of one Bo3 match share it; a Bo1 game's matchId is its own id. */
  matchId?: string
  bo?: Bo
  gameNo?: 1 | 2 | 3
  /** Game 2 or 3 of a Bo3, after sideboarding. */
  postBoard?: boolean
  minutes?: number
  /** Cards in the hand you kept (7 minus mulligans, down to 0); unset when the game ended before a hand was kept. */
  keptCards?: number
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
  // From a real Player.log (the log gives a match, not each game's detail)
  /** A drawn game: neither won nor lost. */
  draw?: boolean
  /** Arena's result for the whole match (the room's final result), on every game of it; decides the match over its game records. */
  matchOutcome?: 'win' | 'loss' | 'draw'
  opponentName?: string
  /** Arena's event id, e.g. `Traditional_Ladder`. */
  eventId?: string
  /** The format the game was played in, when known (a deck can be played in several: a Standard deck in Pioneer Play). Else the deck's. */
  format?: Format
  /** Readable event name, e.g. `Ranked Standard · Bo3`. */
  eventName?: string
  /** Games won and lost in the match (Bo3: 2-1 and so on). */
  gameWins?: number
  gameLosses?: number
}

/**
 * Turns as players count them, in pairs: your 3rd turn and theirs are both
 * "turn 3", on the play or on the draw. Arena's log numbers each player's
 * turn separately (its 19 is turn 10).
 */
export const pairedTurn = (arenaTurn: number) => Math.ceil(arenaTurn / 2)

/** How long a game went, in paired turns. */
export const gameLength = (m: Pick<MatchResult, 'gameTurns' | 'turns'>) => (m.gameTurns ? pairedTurn(m.gameTurns) : m.turns)

export type Bo = 'Bo1' | 'Bo3'

export type Format = 'Standard' | 'Historic' | 'Pioneer' | 'Limited' | 'Brawl'

export interface Deck {
  id: string
  name: string
  format: Format
  colors: ManaColor[]
  cards: CardEntry[]
  sideboard?: CardEntry[]
  /** Where the deck came from: Arena's log, or demo data (unset). */
  source?: 'arena'
  /** ISO 8601: when Arena last changed it. */
  updatedAt?: string
  /** Kept out of Decks: a deck Arena handed out (precon, starter, Color Challenge), or one deleted in Arena. */
  hidden?: boolean
  /** The player deleted it in Arena (seen on a Sync). Its games still count. */
  deletedInArena?: boolean
  /** Earlier versions of the list, newest first (from Syncs that saw it change). */
  history?: { at: string; added: { name: string; count: number }[]; removed: { name: string; count: number }[] }[]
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
}

export interface Ladder {
  id: string
  name: string
  season: string
  /** Ended ladders keep their standings and take no more results. */
  ended?: boolean
  players: LadderPlayer[]
  matches: LadderMatch[]
}

export type RankTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Mythic'

/** Arena has two ranked ladders: Constructed (every constructed format) and Limited. */
export type RankLadder = 'Constructed' | 'Limited'

/** One ladder's rank in one season, as last seen on a Sync. */
export interface RankInfo {
  ladder: RankLadder
  tier: RankTier
  /** Tier 4 (lowest) to 1 within the rank; Mythic has none. */
  level: 1 | 2 | 3 | 4
  /** Pips earned toward the next tier. */
  step?: number
  /** Mythic: Arena's percentile (the share of Mythic players below you). */
  mythicPercent?: number
  /** Mythic: leaderboard place, when in the top 1,500. */
  mythicPlace?: number
  /** Arena's season number for this ladder. */
  season?: number
  won?: number
  lost?: number
  /** When this rank was seen (ISO). */
  at?: string
}
