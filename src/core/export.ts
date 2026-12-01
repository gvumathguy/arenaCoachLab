import type { Deck, MatchResult } from './models'

const COLUMNS = ['date', 'deck', 'format', 'bo', 'game', 'result', 'opponent', 'turns', 'minutes'] as const

function row(g: MatchResult, decks: readonly Deck[]) {
  const d = decks.find((x) => x.id === g.deckId)
  return {
    date: g.playedAt.slice(0, 10),
    deck: d?.name ?? g.deckId,
    format: d?.format ?? '',
    bo: g.bo ?? 'Bo1',
    game: g.gameNo ?? 1,
    result: g.won ? 'win' : 'loss',
    opponent: g.opponentArchetype ?? '',
    turns: g.turns,
    minutes: g.minutes ?? '',
  }
}

const cell = (v: string | number) => {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(games: readonly MatchResult[], decks: readonly Deck[]): string {
  return [COLUMNS.join(','), ...games.map((g) => { const r = row(g, decks); return COLUMNS.map((c) => cell(r[c])).join(',') })].join('\n') + '\n'
}

export function toJson(games: readonly MatchResult[], decks: readonly Deck[]): string {
  return JSON.stringify(games.map((g) => row(g, decks)), null, 2)
}
