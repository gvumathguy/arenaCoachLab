import { cardType } from '../cards/cardInfo'
import { gameId } from '../log/toLab'
import { classifyEvent } from '../log/eventFormat'
import { MANA_ORDER, type CardEntry, type Deck, type Format, type ManaColor, type MatchResult } from '../models'
import type { CardService } from '../services/cardService'
import { readZip } from './zip'

type Row = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

/** The tables of the old app's "Export my data" (json/*.json in its .zip, or the files themselves). */
export interface OldAppTables {
  games: Row[]
  decks?: Row[]
  deckLists?: Row[]
  cardsPerGame?: Row[]
}

/** Reads the old app's export: its .zip, or json files picked from inside it. */
export async function readOldAppExport(files: { name: string; bytes: Uint8Array }[]): Promise<OldAppTables> {
  const texts = new Map<string, string>()
  const dec = new TextDecoder()
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) for (const [name, b] of await readZip(f.bytes)) texts.set(name.split('/').pop()!, dec.decode(b))
    else texts.set(f.name.split('/').pop()!, dec.decode(f.bytes))
  }
  const table = (n: string) => {
    const t = texts.get(`${n}.json`)
    return t ? (JSON.parse(t) as Row[]) : undefined
  }
  const games = table('games')
  if (!games) throw new Error('No games.json in that export. Choose the .zip from the old app’s Settings › Your data › Export my data.')
  return { games, decks: table('decks'), deckLists: table('deck_lists'), cardsPerGame: table('cards_per_game') }
}

/** The old app's format labels as the Lab's. */
function formatOf(label?: string, event?: string): Format {
  const l = (label ?? '').toLowerCase()
  if (/draft|sealed|limited|cube/.test(l)) return 'Limited'
  if (l.includes('brawl')) return 'Brawl'
  if (l.includes('pioneer') || l.includes('explorer')) return 'Pioneer'
  if (l.includes('standard')) return 'Standard'
  if (l) return 'Historic'
  return classifyEvent(event).format
}

/**
 * The old app's export as the Lab's games and decks: one game record per game
 * (record, play or draw, turns, mulligans, opening lands, opponent, event,
 * cards seen and the opponent's colors), and the decks they were played with.
 * No turn-by-turn replay: the old app didn't keep one.
 */
export function fromOldAppExport(t: OldAppTables, cards: CardService): { decks: Deck[]; matches: MatchResult[] } {
  const seen = new Map<string, number[]>()
  const opp = new Map<string, number[]>()
  for (const r of t.cardsPerGame ?? []) {
    const k = `${r.match_id}#${r.game_number}`
    const id = num(r.card_id)
    if (id == null) continue
    if (r.kind === 'seen' || r.kind === 'opening_hand') seen.set(k, [...(seen.get(k) ?? []), id])
    if (r.kind === 'opponent_revealed') opp.set(k, [...(opp.get(k) ?? []), id])
  }
  const name = (id: number) => cards.byId(id)?.name ?? `Card #${id}`
  const isLand = (id: number) => cardType(cards.byId(id)?.typeLine) === 'land'

  // Decks: the export's tabs keyed by their Arena deck id, with the list as exported.
  const lists = new Map<string, Row[]>()
  for (const r of t.deckLists ?? []) lists.set(String(r.deck_id), [...(lists.get(String(r.deck_id)) ?? []), r])
  const decks = new Map<string, Deck>()
  const formatOfDeck = new Map<string, Format>()
  for (const g of t.games) if (str(g.deck_id)) formatOfDeck.set(String(g.deck_id), formatOf(str(g.format), str(g.event)))
  for (const d of t.decks ?? []) {
    const id = str(d.arena_deck_id) ?? str(d.deck_id)
    if (!id) continue
    const rows = lists.get(String(d.deck_id)) ?? []
    const entry = (r: Row): CardEntry => {
      const c = num(r.card_id) != null ? cards.byId(num(r.card_id)!) : undefined
      return c
        ? { name: c.name, count: num(r.count) ?? 1, colors: c.colors, type: cardType(c.typeLine), grpId: c.grpId, manaValue: c.manaValue, manaCost: c.manaCost }
        : { name: str(r.card_name) ?? `Card #${r.card_id}`, count: num(r.count) ?? 1, colors: [], type: 'other', grpId: num(r.card_id) }
    }
    const main = rows.filter((r) => r.board !== 'side').map(entry)
    const colors = MANA_ORDER.filter((c) => String(d.colors ?? '').includes(c))
    decks.set(id, { id, name: str(d.arena_deck_name) ?? str(d.name) ?? 'Deck', format: formatOfDeck.get(id) ?? (main.reduce((n, c) => n + c.count, 0) >= 99 ? 'Brawl' : 'Standard'), colors, cards: main, sideboard: rows.filter((r) => r.board === 'side').map(entry), source: 'arena' })
  }

  const games: MatchResult[] = []
  const byMatch = new Map<string, Row[]>()
  for (const g of t.games) byMatch.set(String(g.match_id), [...(byMatch.get(String(g.match_id)) ?? []), g])
  for (const [matchId, rows] of byMatch) {
    const wins = rows.filter((r) => r.won === true).length
    const losses = rows.filter((r) => r.won === false).length
    for (const r of rows) {
      const deckId = str(r.deck_id)
      if (!deckId) continue
      if (!decks.has(deckId)) decks.set(deckId, { id: deckId, name: str(r.deck_name) ?? 'Deck', format: formatOf(str(r.format), str(r.event)), colors: [], cards: [], source: 'arena' })
      const n = num(r.game_number) ?? 1
      const k = `${matchId}#${n}`
      const started = str(r.started_at) ? Date.parse(String(r.started_at)) : NaN
      const ended = str(r.ended_at) ? Date.parse(String(r.ended_at)) : NaN
      const oppColors = new Set<ManaColor>()
      for (const id of opp.get(k) ?? []) if (!isLand(id)) for (const c of cards.byId(id)?.colors ?? []) oppColors.add(c)
      const ev = classifyEvent(str(r.event), { gamesInMatch: rows.length })
      games.push({
        id: gameId(matchId, n),
        matchId,
        gameNo: Math.min(3, Math.max(1, n)) as 1 | 2 | 3,
        postBoard: n > 1 || undefined,
        deckId,
        playedAt: str(r.ended_at) ?? str(r.started_at) ?? new Date(0).toISOString(),
        won: r.won === true,
        draw: r.won == null || undefined,
        opponentColors: MANA_ORDER.filter((c) => oppColors.has(c)),
        onPlay: r.on_play === true,
        turns: num(r.my_turns) ?? 0,
        ...(num(r.turns) ? { gameTurns: num(r.turns) } : {}),
        ...(str(r.end_reason) ? { endReason: String(r.end_reason) } : {}),
        bo: r.match_type === 'Bo3' ? 'Bo3' : r.match_type === 'Bo1' ? 'Bo1' : ev.bo,
        minutes: Number.isFinite(started) && Number.isFinite(ended) && ended > started ? Math.max(1, Math.round((ended - started) / 60000)) : undefined,
        ...(num(r.mulligans) != null ? { keptCards: Math.max(5, 7 - num(r.mulligans)!) as 7 | 6 | 5 } : {}),
        ...(num(r.opening_lands) != null ? { landsInOpener: num(r.opening_lands) } : {}),
        drawn: [...new Set((seen.get(k) ?? []).filter((id) => !isLand(id)).map(name))],
        opponentName: str(r.opponent),
        eventId: str(r.event),
        eventName: str(r.event_name) ?? ev.displayName,
        gameWins: wins,
        gameLosses: losses,
      })
    }
  }
  return { decks: [...decks.values()], matches: games }
}

/**
 * Adds the old app's history to the player's data: only games and decks the
 * Lab doesn't have (a game synced from the log keeps its replay; a deck keeps
 * Arena's current list). Card names are looked up first. Returns games added.
 */
export async function importOldApp(
  t: OldAppTables,
  cards: CardService,
  repo: { allMatches(): MatchResult[]; getDeck(id: string): Deck | undefined; importData?(d: { decks: Deck[]; matches: MatchResult[] }): number },
): Promise<{ added: number; decks: number; total: number }> {
  const ids = new Set<number>()
  for (const r of [...(t.deckLists ?? []), ...(t.cardsPerGame ?? [])]) if (typeof r.card_id === 'number') ids.add(r.card_id)
  await cards.resolve([...ids])
  const data = fromOldAppExport(t, cards)
  const have = new Set(repo.allMatches().map((m) => m.id))
  const matches = data.matches.filter((m) => !have.has(m.id))
  const decks = data.decks.filter((d) => !repo.getDeck(d.id) && matches.some((m) => m.deckId === d.id))
  const added = repo.importData?.({ decks, matches }) ?? 0
  return { added, decks: decks.length, total: data.matches.length }
}
