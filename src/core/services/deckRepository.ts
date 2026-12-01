import type { Deck, MatchResult } from '../models'
import { Listeners } from './listeners'

export interface DeckRepository {
  listDecks(): Deck[]
  getDeck(id: string): Deck | undefined
  matchesFor(deckId: string): MatchResult[]
  allMatches(): MatchResult[]
  addMatches(matches: MatchResult[]): void
  /** Live data: called after any change. Returns an unsubscribe function. */
  subscribe(fn: () => void): () => void
}

export class InMemoryDeckRepository implements DeckRepository {
  private decks: Deck[]
  private matches: MatchResult[]
  private listeners = new Listeners()

  constructor(decks: Deck[], matches: MatchResult[]) {
    this.decks = [...decks]
    this.matches = [...matches]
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
