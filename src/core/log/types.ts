/** A card line as Arena logs it: grpId (Scryfall `arena_id`) and count. */
export interface ArenaCard {
  grpId: number
  count: number
}

/** A deck as seen in Player.log. */
export interface ArenaDeck {
  /** Arena's deck id (GUID). */
  id: string
  name: string
  /** Arena's deck Format attribute (`Standard`, `Explorer`, `HistoricBrawl`, ...). */
  format?: string
  mainboard: ArenaCard[]
  sideboard: ArenaCard[]
  /** Brawl: the commander (the deck JSON's CommandZone), apart from the main deck. */
  commander?: ArenaCard[]
  /** The deck JSON's Companions. */
  companions?: ArenaCard[]
  /** ISO 8601 */
  lastUpdated?: string
  /** A deck Arena handed out (precon, starter, Color Challenge) rather than one the player built. */
  arenaProvided: boolean
  /** The Draft/Sealed/Cube event this deck was built for. */
  limitedEvent?: string
}

export type MatchOutcome = 'win' | 'loss' | 'draw'

/** One completed match parsed from the log. */
export interface ArenaMatch {
  matchId: string
  /** The match result: Arena's (the MatchScope_Match entry), else worked out from the game results. */
  outcome: MatchOutcome
  /** Arena's own match result, only when the room's MatchScope_Match entry says it. */
  matchScopeOutcome?: MatchOutcome
  deckId?: string
  deckName?: string
  opponentName?: string
  eventId?: string
  onPlay?: boolean
  gameWins: number
  gameLosses: number
  /** Each game's result in order, from the room's final result (a game that ended by concession may only be here). */
  gameResults?: { outcome: MatchOutcome; reason?: string }[]
  /** ISO 8601 */
  startedAt?: string
  endedAt?: string
}

export interface LadderRank {
  /** Arena's season number for this ladder (constructedSeasonOrdinal / limitedSeasonOrdinal). */
  season?: number
  tier: string
  level?: number
  step?: number
  percentile?: number
  place?: number
  won: number
  lost: number
}

export interface PlayerRank {
  constructed?: LadderRank
  limited?: LadderRank
  seasonOrdinal?: number
  at?: string
}

/** Everything extracted from one or more Player.log files. */
export interface ParsedLog {
  playerName?: string
  playerId?: string
  /** Keyed by Arena deck id. */
  decks: Record<string, ArenaDeck>
  matches: ArenaMatch[]
  linesRead: number
  /** False when Detailed Logs (Plugin Support) looks off: no JSON API traffic at all. */
  detailedLogsEnabled: boolean
  rank?: PlayerRank
  /**
   * Every deck the account has, when the log shows it: the deck list Arena sends
   * at login (StartHook), plus decks created or changed after it. Undefined when
   * the log has no login list (then nothing can be called deleted by absence).
   */
  allDeckIds?: string[]
  /** Decks the player deleted in Arena during this log (Deck_DeleteDeck). */
  deletedDeckIds: string[]
  /** Every game played turn by turn (GRE messages), with its replay. */
  games?: import('./gameLog').ArenaGame[]
  /** Arena's own line at the top of the log; undefined when the log doesn't have it (a cut log). */
  detailedLogs?: 'on' | 'off'
}
