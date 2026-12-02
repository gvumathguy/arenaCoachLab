import { archetypeName, opponentType } from './analysis/formatProfile'
import type { Deck, MatchResult } from './models'

const COLUMNS = ['date', 'deck', 'format', 'event', 'bo', 'game', 'result', 'score', 'play', 'opponent', 'opponent_archetype', 'opponent_deck_type', 'turns', 'minutes'] as const

function row(g: MatchResult, decks: readonly Deck[]) {
  const d = decks.find((x) => x.id === g.deckId)
  return {
    date: g.playedAt.slice(0, 10),
    deck: d?.name ?? g.deckId,
    format: d?.format ?? '',
    event: g.eventName ?? '',
    bo: g.bo ?? 'Bo1',
    game: g.gameNo ?? 1,
    result: g.draw ? 'draw' : g.won ? 'win' : 'loss',
    score: g.gameWins != null ? `${g.gameWins}-${g.gameLosses ?? 0}` : '',
    play: g.onPlay == null ? '' : g.onPlay ? 'play' : 'draw',
    // Who it was, the archetype name (MTGTop8's, when their cards matched one) and the generic type, apart.
    opponent: g.opponentName ?? '',
    opponent_archetype: archetypeName(g) ?? '',
    opponent_deck_type: opponentType(g),
    turns: g.turns || '',
    minutes: g.minutes ?? '',
  }
}

/** A CSV cell. Text that a spreadsheet would run as a formula (screen names come from the log) gets a leading apostrophe. */
const cell = (v: string | number) => {
  const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(games: readonly MatchResult[], decks: readonly Deck[]): string {
  return [COLUMNS.join(','), ...games.map((g) => { const r = row(g, decks); return COLUMNS.map((c) => cell(r[c])).join(',') })].join('\n') + '\n'
}

export function toJson(games: readonly MatchResult[], decks: readonly Deck[]): string {
  return JSON.stringify(games.map((g) => row(g, decks)), null, 2)
}

/** A whole backup: every deck (with lists) and game, to restore later or move to another browser. */
export interface Backup {
  app: 'arena-coach-lab'
  version: 1
  exportedAt: string
  decks: Deck[]
  matches: MatchResult[]
}

export function toBackup(decks: readonly Deck[], matches: readonly MatchResult[], at = new Date().toISOString()): string {
  const b: Backup = { app: 'arena-coach-lab', version: 1, exportedAt: at, decks: [...decks], matches: [...matches] }
  return JSON.stringify(b)
}

/** Reads a backup file; throws a readable Error when it isn't one. Drops entries that don't look like decks or games. */
export function fromBackup(text: string): { decks: Deck[]; matches: MatchResult[] } {
  let j: unknown
  try {
    j = JSON.parse(text)
  } catch {
    throw new Error('That file isn’t a backup (not JSON).')
  }
  const b = j as Partial<Backup>
  if (!b || b.app !== 'arena-coach-lab' || !Array.isArray(b.decks) || !Array.isArray(b.matches)) throw new Error('That file isn’t an Arena Coach backup.')
  const decks = b.decks.filter((d): d is Deck => !!d && typeof d.id === 'string' && typeof d.name === 'string' && Array.isArray(d.cards) && Array.isArray(d.colors))
  const ids = new Set(decks.map((d) => d.id))
  const matches = b.matches.filter((m): m is MatchResult => !!m && typeof m.id === 'string' && typeof m.playedAt === 'string' && typeof m.won === 'boolean' && ids.has(m.deckId))
  return { decks, matches }
}
