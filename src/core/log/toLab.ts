import { cardType, isLand, spellKind } from '../cards/cardInfo'
import { MANA_ORDER, type CardEntry, type Deck, type Format, type ManaColor, type MatchResult, type RankInfo, type RankLadder } from '../models'
import { TIERS } from '../ranks'
import type { CardService } from '../services/cardService'
import { classifyEvent, formatFromDeckFormat } from './eventFormat'
import { isPlayerCreated } from './mtgaLogParser'
import type { ArenaCard, ArenaDeck, ParsedLog, PlayerRank } from './types'

export interface Imported {
  decks: Deck[]
  matches: MatchResult[]
  ranks: RankInfo[]
  playerName?: string
  /** Matches the log had but no deck could be tied to. */
  unassigned: number
  /** Every deck the account has (login list and since), when the log shows it. */
  allDeckIds?: string[]
  /** Decks deleted in Arena during the log. */
  deletedDeckIds: string[]
}

function entries(list: ArenaCard[], cards: CardService): CardEntry[] {
  return list.map(({ grpId, count }) => {
    const c = cards.byId(grpId)
    return c
      ? { name: c.name, count, colors: c.colors, type: cardType(c.typeLine), kind: spellKind(c.typeLine), grpId, manaValue: c.manaValue, manaCost: c.manaCost }
      : { name: `Unknown card #${grpId}`, count, colors: [], type: 'other' as const, grpId }
  })
}

/** A deck's colors: those of its nonland cards (a splash of one or two cards counts). */
export function deckColors(cards: CardEntry[]): ManaColor[] {
  const seen = new Set<ManaColor>()
  for (const c of cards) if (c.type !== 'land') for (const col of c.colors) seen.add(col)
  return MANA_ORDER.filter((c) => seen.has(c))
}

function deckFormat(d: ArenaDeck, size: number): Format {
  if (d.limitedEvent) return 'Limited'
  const f = formatFromDeckFormat(d.format)
  if (f) return f
  if (size >= 40 && size <= 50) return 'Limited'
  if (size >= 99) return 'Brawl'
  return 'Standard'
}

/** The log's ranks (Constructed and Limited, current season) as the Lab's ranks. */
export function ranksFrom(rank?: PlayerRank): RankInfo[] {
  const out: RankInfo[] = []
  const one = (ladder: RankLadder, r?: PlayerRank['constructed']) => {
    const tier = TIERS.find((t) => t.toLowerCase() === r?.tier.toLowerCase())
    if (!r || !tier) return
    const level = Math.min(4, Math.max(1, r.level ?? 4)) as 1 | 2 | 3 | 4
    out.push({
      ladder, tier, level, step: r.step,
      mythicPercent: tier === 'Mythic' ? r.percentile : undefined,
      mythicPlace: tier === 'Mythic' && r.place ? r.place : undefined,
      season: r.season ?? (ladder === 'Constructed' ? rank?.seasonOrdinal : undefined),
      won: r.won, lost: r.lost, at: rank?.at,
    })
  }
  one('Constructed', rank?.constructed)
  one('Limited', rank?.limited)
  return out
}

/**
 * Turns a parsed log into the Lab's decks and games. Decks are the ones the
 * player built plus any deck a match was played with; card names come from
 * the card service (call `cards.resolve` with the log's ids first).
 */
export function importParsed(log: ParsedLog, cards: CardService): Imported {
  const usedIds = new Set(log.matches.map((m) => m.deckId).filter((x): x is string => !!x))
  const decks: Deck[] = []
  for (const d of Object.values(log.decks)) {
    const played = usedIds.has(d.id)
    if (!played && (!isPlayerCreated(d) || !d.mainboard.length)) continue
    const main = entries(d.mainboard, cards)
    const size = main.reduce((n, c) => n + c.count, 0)
    decks.push({
      id: d.id,
      name: d.name,
      format: deckFormat(d, size),
      colors: deckColors(main),
      cards: main,
      sideboard: entries(d.sideboard, cards),
      source: 'arena',
      updatedAt: d.lastUpdated,
      hidden: !isPlayerCreated(d) || undefined,
    })
  }
  const known = new Set(decks.map((d) => d.id))
  let unassigned = 0
  const matches: MatchResult[] = []
  for (const m of log.matches) {
    if (!m.deckId || !known.has(m.deckId)) {
      unassigned++
      continue
    }
    const ev = classifyEvent(m.eventId, { gamesInMatch: m.gameWins + m.gameLosses })
    const deck = decks.find((d) => d.id === m.deckId)!
    const started = m.startedAt ? Date.parse(m.startedAt) : NaN
    const ended = m.endedAt ? Date.parse(m.endedAt) : NaN
    matches.push({
      id: m.matchId,
      matchId: m.matchId,
      deckId: m.deckId,
      playedAt: m.endedAt ?? m.startedAt ?? new Date(0).toISOString(),
      won: m.outcome === 'win',
      draw: m.outcome === 'draw' || undefined,
      opponentColors: [],
      onPlay: m.onPlay ?? false,
      turns: 0,
      bo: ev.bo,
      minutes: Number.isFinite(started) && Number.isFinite(ended) && ended > started ? Math.round((ended - started) / 60000) : undefined,
      opponentName: m.opponentName,
      eventId: m.eventId,
      eventName: ev.displayName,
      gameWins: m.gameWins,
      gameLosses: m.gameLosses,
    })
    // A Limited event's deck takes its event's format.
    if (ev.format === 'Limited' && deck.format !== 'Limited') deck.format = 'Limited'
  }
  return { decks, matches, ranks: ranksFrom(log.rank), playerName: log.playerName, unassigned, allDeckIds: log.allDeckIds, deletedDeckIds: log.deletedDeckIds ?? [] }
}

/** Every card id a parsed log mentions (to resolve before importing). */
export function cardIds(log: ParsedLog): number[] {
  const ids = new Set<number>()
  for (const d of Object.values(log.decks)) for (const c of [...d.mainboard, ...d.sideboard]) ids.add(c.grpId)
  return [...ids]
}

/** What changed between two lists, by card name. */
export function listChange(before: CardEntry[], after: CardEntry[]) {
  const count = (l: CardEntry[]) => l.reduce((m, c) => m.set(c.name, (m.get(c.name) ?? 0) + c.count), new Map<string, number>())
  const a = count(before)
  const b = count(after)
  const added: { name: string; count: number }[] = []
  const removed: { name: string; count: number }[] = []
  for (const [name, n] of b) if (n > (a.get(name) ?? 0)) added.push({ name, count: n - (a.get(name) ?? 0) })
  for (const [name, n] of a) if (n > (b.get(name) ?? 0)) removed.push({ name, count: n - (b.get(name) ?? 0) })
  return { added, removed }
}

export { isLand }
