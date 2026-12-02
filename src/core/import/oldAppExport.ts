import { cardType } from '../cards/cardInfo'
import { gameId } from '../log/toLab'
import { brawlVariantOf, classifyEvent } from '../log/eventFormat'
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

const NUMBERS = new Set(['game_number', 'turns', 'my_turns', 'mulligans', 'opp_mulligans', 'opening_lands', 'cards_drawn', 'lands_played', 'first_spell_turn', 'my_life', 'opp_life', 'damage_dealt', 'damage_taken', 'card_id', 'count', 'games', 'games_won', 'games_lost', 'matches', 'wins', 'losses', 'draws', 'win_rate'])
const BOOLEANS = new Set(['on_play', 'won', 'ranked', 'i_conceded', 'opponent_conceded'])

/** One of the export's CSV files as rows typed like its JSON (numbers and true/false where the column holds them; empty cells left out). */
export function parseCsv(text: string): Row[] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') { cell += '"'; i++ }
      else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else if (c !== '\r') cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  const [head = [], ...body] = rows
  const keys = head.map((k) => k.replace(/^\uFEFF/, '').trim())
  return body
    .filter((r) => r.some((v) => v !== ''))
    .map((r) => {
      const o: Row = {}
      keys.forEach((k, i) => {
        const v = r[i] ?? ''
        if (v === '') return
        if (BOOLEANS.has(k) && (v === 'true' || v === 'false')) o[k] = v === 'true'
        else if (NUMBERS.has(k) && Number.isFinite(Number(v))) o[k] = Number(v)
        else o[k] = v
      })
      return o
    })
}

/** Reads the old app's export: its .zip, or the json or csv files picked from inside it (a download prefix like `a4bfbc4f-games.csv` is fine). */
export async function readOldAppExport(files: { name: string; bytes: Uint8Array }[]): Promise<OldAppTables> {
  const texts = new Map<string, string>()
  const dec = new TextDecoder()
  const add = (name: string, text: string) => {
    const m = /(games|decks|deck_lists|cards_per_game)\.(json|csv)$/i.exec(name.split('/').pop()!)
    if (m && !texts.has(`${m[1].toLowerCase()}.json`)) texts.set(`${m[1].toLowerCase()}.${m[2].toLowerCase()}`, text)
  }
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) for (const [name, b] of await readZip(f.bytes)) add(name, dec.decode(b))
    else add(f.name, dec.decode(f.bytes))
  }
  const table = (n: string) => {
    const json = texts.get(`${n}.json`)
    if (json) return JSON.parse(json) as Row[]
    const csv = texts.get(`${n}.csv`)
    return csv ? parseCsv(csv) : undefined
  }
  const games = table('games')
  if (!games) throw new Error('No games file in that export. Choose the .zip from the old app’s Settings › Your data › Export my data, or its games, decks, deck_lists and cards_per_game files.')
  return { games, decks: table('decks'), deckLists: table('deck_lists'), cardsPerGame: table('cards_per_game') }
}

/** The old app's format label as the Lab's; undefined when it didn't know (`Unknown`, a Direct Challenge). */
function formatOf(label?: string, event?: string): Format | undefined {
  const l = (label ?? '').toLowerCase()
  if (/draft|sealed|limited|cube/.test(l)) return 'Limited'
  if (l.includes('brawl')) return 'Brawl'
  if (l.includes('pioneer') || l.includes('explorer')) return 'Pioneer'
  if (l.includes('standard')) return 'Standard'
  if (l.includes('timeless')) return 'Timeless'
  // Alchemy and the old app's `Other constructed` share the Other page, as they did there.
  if (/alchemy|other/.test(l)) return 'Other'
  if (l.includes('historic')) return 'Historic'
  if (l && l !== 'unknown') return undefined
  // No label: only an event id that names its format says it (not `Play`, `Ladder` or `DirectGame`).
  return event && /draft|sealed|cube|jumpstart|brawl|explorer|pioneer|historic|timeless|alchemy|standard/i.test(event) ? classifyEvent(event).format : undefined
}

/** The format a deck was played in most. */
function mostPlayed(formats: (Format | undefined)[]): Format | undefined {
  const n = new Map<Format, number>()
  for (const f of formats) if (f) n.set(f, (n.get(f) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]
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
  // A game the old app kept no deck for (often a draft's later games) goes with the deck
  // played in the same event, else a deck of its own for that event.
  const deckOfEvent = new Map<string, Set<string>>()
  for (const g of t.games) if (str(g.deck_id) && str(g.event)) deckOfEvent.set(String(g.event), (deckOfEvent.get(String(g.event)) ?? new Set()).add(String(g.deck_id)))
  const deckIdOf = (g: Row): string | undefined => {
    if (str(g.deck_id)) return String(g.deck_id)
    const ev = str(g.event)
    if (!ev) return undefined
    const known = deckOfEvent.get(ev)
    return known?.size === 1 ? [...known][0] : `old-app:${ev}`
  }
  const formatsOfDeck = new Map<string, (Format | undefined)[]>()
  for (const g of t.games) {
    const id = deckIdOf(g)
    if (id) formatsOfDeck.set(id, [...(formatsOfDeck.get(id) ?? []), formatOf(str(g.format), str(g.event))])
  }
  const formatOfDeck = new Map([...formatsOfDeck].flatMap(([id, fs]) => { const f = mostPlayed(fs); return f ? [[id, f] as const] : [] }))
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
      const deckId = deckIdOf(r)
      if (!deckId) continue
      const format = formatOf(str(r.format), str(r.event))
      if (!decks.has(deckId)) {
        const deckName = str(r.deck_name) && r.deck_name !== 'Unnamed deck' ? String(r.deck_name) : `${str(r.event_name) ?? 'Event'} deck`
        decks.set(deckId, { id: deckId, name: deckName, format: formatOfDeck.get(deckId) ?? 'Standard', colors: [], cards: [], source: 'arena' })
      }
      const n = num(r.game_number) ?? 1
      const k = `${matchId}#${n}`
      const started = str(r.started_at) ? Date.parse(String(r.started_at)) : NaN
      const ended = str(r.ended_at) ? Date.parse(String(r.ended_at)) : NaN
      const oppColors = new Set<ManaColor>()
      const oppNames = new Set<string>()
      for (const id of opp.get(k) ?? []) {
        const c = cards.byId(id)
        if (!c || isLand(id)) continue
        for (const col of c.colors) oppColors.add(col)
        oppNames.add(c.name)
      }
      const ev = classifyEvent(str(r.event), { gamesInMatch: rows.length })
      games.push({
        id: gameId(matchId, n),
        matchId,
        gameNo: Math.min(3, Math.max(1, n)) as 1 | 2 | 3,
        postBoard: n > 1 || undefined,
        deckId,
        ...(format ? { format } : {}),
        // Brawl: the old app's label names the variant (`Historic Brawl`); it also kept the commander's name.
        ...(format === 'Brawl' ? { brawlVariant: brawlVariantOf(str(r.event), { deckFormat: str(r.format), deckSize: decks.get(deckId)?.cards.reduce((k, c) => k + c.count, 0) }), ...(str(r.commander) ? { commander: str(r.commander) } : {}) } : {}),
        playedAt: str(r.ended_at) ?? str(r.started_at) ?? new Date(0).toISOString(),
        // The old app's `won`: true won, false lost, empty unknown (data_export.dart). Unknown is neither a
        // win nor a loss; the Lab has no "unknown", so it reads as a draw. A match is then a win or loss by its
        // decided games and a draw when they tie, as the old app counts it.
        won: r.won === true,
        draw: r.won == null || undefined,
        opponentColors: MANA_ORDER.filter((c) => oppColors.has(c)),
        ...(oppNames.size ? { opponentCards: [...oppNames].sort() } : {}),
        onPlay: r.on_play === true,
        turns: num(r.my_turns) ?? 0,
        ...(num(r.turns) ? { gameTurns: num(r.turns) } : {}),
        ...(str(r.end_reason) ? { endReason: String(r.end_reason) } : {}),
        bo: r.match_type === 'Bo3' ? 'Bo3' : r.match_type === 'Bo1' ? 'Bo1' : ev.bo,
        minutes: Number.isFinite(started) && Number.isFinite(ended) && ended > started ? Math.max(1, Math.round((ended - started) / 60000)) : undefined,
        ...(num(r.mulligans) != null ? { keptCards: Math.max(0, 7 - num(r.mulligans)!) } : {}),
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
  // Games the Lab lacks; a game it has without the opponent's cards keeps everything it knew and gains only those.
  const have = new Map(repo.allMatches().map((m) => [m.id, m]))
  const matches = data.matches.flatMap((m) => {
    const old = have.get(m.id)
    if (!old) return [m]
    return !old.opponentCards && m.opponentCards ? [{ ...old, opponentCards: m.opponentCards }] : []
  })
  const decks = data.decks.filter((d) => !repo.getDeck(d.id) && matches.some((m) => m.deckId === d.id))
  const added = repo.importData?.({ decks, matches }) ?? 0
  return { added, decks: decks.length, total: data.matches.length }
}
