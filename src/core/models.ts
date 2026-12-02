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
  /** Distinct nonland cards the opponent showed this game (names); the archetype name comes from these. */
  opponentCards?: string[]
  /** Set with an MTGTop8 archetype name: the generic deck type under it ("Green-Black Midrange"). Unset on a fallback label. */
  opponentDeckType?: string
  /** Distinct nonland cards you drew this game. */
  drawn?: string[]
  /** Distinct nonland cards in the hand you kept. */
  opening?: string[]
  /** Nonland cards you cast, one entry per cast (a recast counts again). */
  cast?: string[]
  /**
   * Game 1 of a match: the list Arena started the match with, as [Arena card id, copies] (the sideboard when the
   * log gives it). The deck's versions are worked out from these (core/analysis/deckVersions.ts).
   */
  list?: DeckSnapshot
  /** Per turn, [you, them]. */
  timeline?: { life: [number, number][]; board: [number, number][]; hand: [number, number][] }
  sideboard?: { in: string[]; out: string[] }
  mana?: 'normal' | 'screw' | 'flood' | 'both'
  /** Demo data: the Limited run this game belongs to (the player's own runs list their matches). */
  runId?: string
  /** A Brawl game's variant, when the import could tell (else worked out from the event and the deck). */
  brawlVariant?: BrawlVariant
  /** Brawl: the commander the game was played with (partners: `A + B`), kept at import. Unset on older saves: then the deck's commander card. */
  commander?: string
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

/**
 * `Other`: the constructed formats with no page of their own (Alchemy, Pauper, Gladiator…),
 * as the live app groups them. Brawl's variants are a `BrawlVariant` on the game.
 */
export type Format = 'Standard' | 'Historic' | 'Pioneer' | 'Timeless' | 'Other' | 'Limited' | 'Brawl'

/** Brawl as Arena runs it: 60-card Standard Brawl, 100-card Historic Brawl, and its ranked ladder. */
export type BrawlVariant = 'Standard Brawl' | 'Historic Brawl' | 'Competitive Brawl'
export const BRAWL_VARIANTS: readonly BrawlVariant[] = ['Standard Brawl', 'Historic Brawl', 'Competitive Brawl']

/** A deck list as one match began with it: [Arena card id, copies]. Demo data uses names in place of ids. */
export interface DeckSnapshot {
  main: [number | string, number][]
  side?: [number | string, number][]
}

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
  /** The set's name (demo data), its code from the event id (`DSK`), or the event's name when it has no set (a cube). */
  setName: string
  /** How the event is played: `Premier Draft`, `Quick Draft`, `Traditional Draft`, `Sealed`, `Cube`… */
  kind: string
  startedAt: string
  /** Matches won and lost (a Bo3 counts once). */
  wins: number
  losses: number
  /** The prize, when known (demo data); Arena's log doesn't give it. */
  gems?: number
  /** Still being played: the newest entry of its event, short of the event's end. */
  active: boolean
  /** Runs built from the player's games: finished (reached the event's end), dropped (a newer entry of the event started first) or in progress. */
  status?: 'finished' | 'dropped' | 'inProgress'
  /** Bo3 events (Traditional Draft and Sealed) end after three matches; the others at 7 wins or 3 losses. */
  bo?: Bo
  deckId: string
  /** Runs built from the player's games: their matches, oldest first (demo games carry a `runId` instead). */
  matchIds?: string[]
  /** Draft picks, when known (demo data only: runs come from games, which hold no picks). */
  picks: { pack: 1 | 2 | 3; pick: number; card: string; colors: ManaColor[] }[]
}

export interface Commander {
  id: string
  name: string
  colors: ManaColor[]
  /** The deck it leads (the one played most, when several decks share the commander). */
  deckId: string
  /** Every deck with this commander, most played first (from the player's own decks). */
  deckIds?: string[]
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

// ---------------------------------------------------------------------------
// Ladders, as the live app keeps them (mtgArenaCoach ladder_service.dart).
// Ratings are never stored: standings are replayed from the matches
// (core/ladders/rules.ts). Times are ISO 8601, UTC.

export type LadderScoring = 'elo' | 'points' | 'wager'
/** Open: anyone joins at once. Approve: the organizer approves each player (live: "invite"). */
export type LadderAccess = 'open' | 'approve'
export type LadderStatus = 'active' | 'paused' | 'ended'

/** A later part of the season played in another format, from `from`. */
export interface LadderPhase {
  format: string
  from: string
}

/** A ladder's settings and constraints (everything but its players and matches). */
export interface LadderSettings {
  id: string
  name: string
  /** The Lab's season label ("Season 4"), shown next to the dates. */
  season: string
  description: string
  /** The first format (one of the live app's ladder formats). */
  format: string
  phases: LadderPhase[]
  bestOf: 1 | 3
  access: LadderAccess
  scoring: LadderScoring
  maxPlayers: number
  startsAt: string
  endsAt: string
  /** Entries close (and play starts) at this time; null: open all season, play from the start. */
  joinBy: string | null
  status: LadderStatus
  /** Nobody new can join or ask to. */
  locked: boolean
  ownerId: string
  ownerName: string
  /** Players the creator made mods. */
  mods: string[]
  /** The lowest Arena rank that may join; null: anyone. */
  minRank: RankTier | null
  /** Most matches against the same opponent in 7 days; 0: no limit. */
  maxPerOpponentWeek: number
  /** Late entry: wins count this % less per day late (0-50; 0: no penalty). */
  latePenaltyPct: number
  /** Matches must come from the reporter's synced Arena log. */
  requireLog: boolean
  /** Players send a decklist (Arena's export) to enter. */
  requireDecklist?: boolean
  /** Every player may open every decklist; otherwise only the organizer, mods and admins. */
  decklistsPublic?: boolean
}

/** A player's decklist on a ladder, kept in Arena's export format (live: ladders/{id}/decklists/{uid}). */
export interface LadderDecklist {
  playerId: string
  text: string
  /** The ladder format it was checked against. */
  format: string
  main: number
  side: number
  /** Brawl: the commander ("A & B" for partners). */
  commander?: string
  deckName?: string
  submittedAt: string
}

/** A player's entry on a ladder, as stored. */
export interface LadderEntry {
  id: string
  name: string
  status: 'active' | 'pending'
  joinedAt: string
  /** In-game name (no tag), to find matches against them in the log. */
  arenaName?: string
  discord?: string
  /** Their public profile's id, when they share one. */
  shareId?: string
  /** "Ready to play" until this time. */
  readyUntil?: string
  deckName: string
  colors: ManaColor[]
  /** The Lab's player (the acting user). */
  you?: boolean
}

export interface LadderMatch {
  id: string
  reporterId: string
  opponentId: string
  /** The reporter's result: who won and the score. */
  winnerId: string
  score: string
  status: 'pending' | 'confirmed' | 'disputed'
  reportedAt: string
  /** When it was played, from the Arena log. */
  playedAt?: string
  /** From the reporter's Arena log: the same Arena match counts once. */
  arenaMatchId?: string
  /** The opponent's own entry of the result, when they entered one. */
  claimWinnerId?: string
  claimScore?: string
  /** The player who raised a disputed match to the mods. */
  escalatedBy?: string
  /** Who corrected the result (the creator, a mod or an admin). */
  editedBy?: string
}

/** A player on a ladder, with their standing worked out from the matches. */
export interface LadderPlayer extends LadderEntry {
  /** Elo rating or points: exact (show it with `showRating`). Pending players sit at the start. */
  rating: number
  wins: number
  losses: number
  /** Joined late: wins count this % less (Wager: fewer starting points). */
  latePct: number
  daysLate: number
}

/** A ladder as stored: settings, entries and matches (no ratings). */
export interface LadderRecord extends LadderSettings {
  players: LadderEntry[]
  matches: LadderMatch[]
  /** Read through the ladder service, which says who may see which. */
  decklists?: LadderDecklist[]
}

/** A ladder as screens read it: players carry their standing. */
export interface Ladder extends LadderSettings {
  players: LadderPlayer[]
  matches: LadderMatch[]
}
