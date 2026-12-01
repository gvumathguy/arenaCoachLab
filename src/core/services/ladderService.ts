import type { Ladder, LadderPlayer } from '../models'
import { Listeners } from './listeners'

export interface LadderService {
  list(): Ladder[]
  get(id: string): Ladder | undefined
  player(ladderId: string, playerId: string): LadderPlayer | undefined
  setNote(ladderId: string, matchId: string, note: string): void
  reset(): void
  subscribe(fn: () => void): () => void
}

export class InMemoryLadderService implements LadderService {
  private ladders: Ladder[]
  private readonly initial: Ladder[]
  private listeners = new Listeners()

  constructor(ladders: Ladder[]) {
    this.initial = ladders
    this.ladders = structuredClone(ladders)
  }

  list = () => this.ladders
  get = (id: string) => this.ladders.find((l) => l.id === id)
  player = (ladderId: string, playerId: string) => this.get(ladderId)?.players.find((p) => p.id === playerId)

  setNote(ladderId: string, matchId: string, note: string) {
    // New objects so useSyncExternalStore readers see the change.
    this.ladders = this.ladders.map((l) => (l.id !== ladderId ? l : {
      ...l, matches: l.matches.map((m) => (m.id === matchId ? { ...m, note: note.trim() || undefined } : m)),
    }))
    this.listeners.notify()
  }

  reset() {
    this.ladders = structuredClone(this.initial)
    this.listeners.notify()
  }

  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
}
