import type { Commander, Deck, LimitedRun, MatchResult, RankInfo } from '../models'
import { Listeners } from './listeners'

export interface DeckRepository {
  listDecks(): Deck[]
  getDeck(id: string): Deck | undefined
  matchesFor(deckId: string): MatchResult[]
  allMatches(): MatchResult[]
  addMatches(matches: MatchResult[]): void
  /** The games of one match (one game for Bo1), in order; [] when unknown. */
  getMatch(matchId: string): MatchResult[]
  listRuns(): LimitedRun[]
  getRun(id: string): LimitedRun | undefined
  listCommanders(): Commander[]
  getCommander(id: string): Commander | undefined
  ranks(): RankInfo[]
  /** Back to the starting data (Settings → Reset). */
  reset(): void
  /** Live data: called after any change. Returns an unsubscribe function. */
  subscribe(fn: () => void): () => void
}

export class InMemoryDeckRepository implements DeckRepository {
  private decks: Deck[]
  private matches: MatchResult[]
  private listeners = new Listeners()

  private readonly initialMatches: MatchResult[]
  private readonly extras: { runs: LimitedRun[]; commanders: Commander[]; ranks: RankInfo[] }

  constructor(decks: Deck[], matches: MatchResult[], extras: Partial<{ runs: LimitedRun[]; commanders: Commander[]; ranks: RankInfo[] }> = {}) {
    this.decks = [...decks]
    this.matches = [...matches]
    this.initialMatches = [...matches]
    this.extras = { runs: extras.runs ?? [], commanders: extras.commanders ?? [], ranks: extras.ranks ?? [] }
  }

  getMatch = (matchId: string) =>
    this.matches.filter((m) => (m.matchId ?? m.id) === matchId).sort((a, b) => (a.gameNo ?? 1) - (b.gameNo ?? 1))
  listRuns = () => this.extras.runs
  getRun = (id: string) => this.extras.runs.find((r) => r.id === id)
  listCommanders = () => this.extras.commanders
  getCommander = (id: string) => this.extras.commanders.find((c) => c.id === id)
  ranks = () => this.extras.ranks

  reset() {
    this.matches = [...this.initialMatches]
    this.listeners.notify()
  }

  listDecks = () => this.decks
  getDeck = (id: string) => this.decks.find((d) => d.id === id)
  matchesFor = (deckId: string) => this.matches.filter((m) => m.deckId === deckId)
  allMatches = () => this.matches

  addMatches(matches: MatchResult[]): void {
    if (matches.length === 0) return
    // New array so React's useSyncExternalStore sees a change.
    this.matches = [...this.matches, ...matches]
    this.listeners.notify()
  }

  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
}
