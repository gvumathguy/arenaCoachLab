import type { Ladder, LadderPlayer } from '../models'

/** New ratings after a game (Elo, K = 32), rounded. */
export function elo(a: number, b: number, aWon: boolean, k = 32): [number, number] {
  const ea = 1 / (1 + 10 ** ((b - a) / 400))
  const sa = aWon ? 1 : 0
  const d = Math.round(k * (sa - ea))
  return [a + d, b - d]
}
import { Listeners } from './listeners'

export interface LadderService {
  list(): Ladder[]
  get(id: string): Ladder | undefined
  player(ladderId: string, playerId: string): LadderPlayer | undefined
  setNote(ladderId: string, matchId: string, note: string): void
  /** Starts a ladder with you in it. Returns its id. */
  create(name: string, season: string, you: { name: string; deckName: string }): string
  /** Adds a player by name (live: an invite link). */
  addPlayer(ladderId: string, name: string): void
  /** Records a result between two players; ratings move by Elo (K = 32). */
  recordMatch(ladderId: string, a: string, b: string, winner: string): void
  /** Ends the ladder: standings freeze. */
  end(ladderId: string): void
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

  private update(id: string, fn: (l: Ladder) => Ladder) {
    this.ladders = this.ladders.map((l) => (l.id === id ? fn(l) : l))
    this.listeners.notify()
  }

  create(name: string, season: string, you: { name: string; deckName: string }): string {
    const id = `ladder-${Date.now().toString(36)}`
    this.ladders = [...this.ladders, { id, name: name.trim(), season: season.trim() || 'Season 1', players: [{ id: 'you', name: you.name, rating: 1500, wins: 0, losses: 0, deckName: you.deckName, colors: [], you: true }], matches: [] }]
    this.listeners.notify()
    return id
  }

  addPlayer(ladderId: string, name: string) {
    const n = name.trim()
    if (!n) return
    this.update(ladderId, (l) => (l.ended || l.players.some((p) => p.name.toLowerCase() === n.toLowerCase()) ? l : {
      ...l, players: [...l.players, { id: `p-${Date.now().toString(36)}-${l.players.length}`, name: n, rating: 1500, wins: 0, losses: 0, deckName: '—', colors: [] }],
    }))
  }

  recordMatch(ladderId: string, a: string, b: string, winner: string) {
    if (a === b || (winner !== a && winner !== b)) return
    this.update(ladderId, (l) => {
      if (l.ended) return l
      const pa = l.players.find((p) => p.id === a)
      const pb = l.players.find((p) => p.id === b)
      if (!pa || !pb) return l
      const [ra, rb] = elo(pa.rating, pb.rating, winner === a)
      const players = l.players.map((p) =>
        p.id === a ? { ...p, rating: ra, wins: p.wins + (winner === a ? 1 : 0), losses: p.losses + (winner === a ? 0 : 1) }
        : p.id === b ? { ...p, rating: rb, wins: p.wins + (winner === b ? 1 : 0), losses: p.losses + (winner === b ? 0 : 1) } : p)
      return { ...l, players, matches: [...l.matches, { id: `m-${Date.now().toString(36)}-${l.matches.length}`, a, b, winner, playedAt: new Date().toISOString() }] }
    })
  }

  end(ladderId: string) {
    this.update(ladderId, (l) => ({ ...l, ended: true }))
  }

  reset() {
    this.ladders = structuredClone(this.initial)
    this.listeners.notify()
  }

  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
}
