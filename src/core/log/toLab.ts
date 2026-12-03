import { commanderName } from '../brawl/commanders'
import { cardType, isLand, spellKind } from '../cards/cardInfo'
import { MANA_ORDER, type CardEntry, type Deck, type Format, type ManaColor, type MatchResult, type RankInfo, type RankLadder } from '../models'
import { TIERS } from '../ranks'
import type { CardService } from '../services/cardService'
import { boFromWinCondition, brawlVariantOf, classifyEvent, formatFromDeckFormat } from './eventFormat'
import { isPlayerCreated } from './mtgaLogParser'
import type { ArenaCard, ArenaDeck, ArenaMatch, ParsedLog, PlayerRank } from './types'
import { dedupeGames, type ArenaGame, type GameReplay } from './gameLog'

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
  /** Turn-by-turn replays, by game id (the MatchResult's id). */
  replays: Record<string, GameReplay>
}

/** Arena card lines as the Lab's deck entries, named and typed from the card list. */
export function entries(list: ArenaCard[], cards: CardService): CardEntry[] {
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
    // Brawl: the commander leads the list, marked, and counts in the deck's size and colors.
    const main = [...entries(d.commander ?? [], cards).map((c) => ({ ...c, commander: true })), ...entries(d.mainboard, cards)]
    const size = main.reduce((n, c) => n + c.count, 0)
    // A companion waits outside the game: with the sideboard (once, if Arena lists it there too).
    const inSide = new Set(d.sideboard.map((c) => c.grpId))
    const side = [...d.sideboard, ...(d.companions ?? []).filter((c) => !inSide.has(c.grpId))]
    decks.push({
      id: d.id,
      name: d.name,
      format: deckFormat(d, size),
      colors: deckColors(main),
      cards: main,
      sideboard: entries(side, cards),
      source: 'arena',
      updatedAt: d.lastUpdated,
      hidden: !isPlayerCreated(d) || undefined,
    })
  }
  const known = new Set(decks.map((d) => d.id))
  let unassigned = 0
  const matches: MatchResult[] = []
  const replays: Record<string, GameReplay> = {}
  const gamesByMatch = new Map<string, ArenaGame[]>()
  for (const g of dedupeGames(log.games ?? [])) gamesByMatch.set(g.matchId, [...(gamesByMatch.get(g.matchId) ?? []), g])
  for (const m of log.matches) {
    if (!m.deckId || !known.has(m.deckId)) {
      unassigned++
      continue
    }
    const deck = decks.find((d) => d.id === m.deckId)!
    // Turn by turn when the log has the games: one record per game, each with its replay.
    // A game without a game-over state (often a concession) takes its result from the match's per-game results.
    const games = (gamesByMatch.get(m.matchId) ?? [])
      .map((g) => withResult(g, m))
      .filter((g): g is ArenaGame => g != null)
      .sort((a, b) => a.gameNumber - b.gameNumber)
    // Bo: the GRE's matchWinCondition when it says, else the event id and the games played (draws too).
    const bo = boFromWinCondition((gamesByMatch.get(m.matchId) ?? []).find((g) => g.matchWinCondition)?.matchWinCondition)
    const ev = classifyEvent(m.eventId, { gamesInMatch: Math.max(m.gameResults?.length ?? 0, m.gameWins + m.gameLosses), deckFormat: deck.format, bo })
    const started = m.startedAt ? Date.parse(m.startedAt) : NaN
    const ended = m.endedAt ? Date.parse(m.endedAt) : NaN
    // Every record carries Arena's match result (only when the room says it), so the match counts as Arena
    // says even when a game is missing; without it, the match is worked out from its games.
    // Brawl: which variant, from the queue, the deck's Arena format and its size.
    // And the commander, kept on the game: a later swap in the deck leaves this game with the one it was played with.
    const commander = commanderName(deck)
    const brawl = ev.format === 'Brawl' ? { brawlVariant: brawlVariantOf(m.eventId, { deckFormat: log.decks[m.deckId]?.format, deckSize: deck.cards.reduce((n, c) => n + c.count, 0) }), ...(commander ? { commander } : {}) } : {}
    const shared = { deckId: m.deckId, format: ev.format, ...brawl, bo: ev.bo, opponentName: m.opponentName, eventId: m.eventId, eventName: ev.displayName, gameWins: m.gameWins, gameLosses: m.gameLosses, ...(m.matchScopeOutcome ? { matchOutcome: m.matchScopeOutcome } : {}) }
    if (games.length) {
      const byNumber = new Map(games.map((g) => [g.gameNumber, g]))
      const count = Math.max(games[games.length - 1].gameNumber, m.gameResults?.length ?? 0)
      let prev: MatchResult | undefined
      for (let n = 1; n <= count; n++) {
        const g = byNumber.get(n)
        if (g) {
          const r = gameResult(g, m, games[0], cards)
          prev = { ...r, ...shared }
          matches.push(prev)
          replays[r.id] = g.replay
          continue
        }
        // A game the room's results have and the GRE stream lacks (conceded before turn 1): a record from the room.
        const res = m.gameResults?.[n - 1]
        if (!res) continue
        const playedAt = prev?.playedAt ?? games.find((x) => x.gameNumber > n)?.startedAt ?? m.endedAt ?? m.startedAt ?? new Date(0).toISOString()
        // Who went first: game 1 from the match; later games, the loser of the previous game goes first on
        // Arena. After a drawn (or unknown) game the log can't say, so it's left unset.
        const before = prev?.gameNo === n - 1 ? (prev.draw ? 'draw' : prev.won ? 'win' : 'loss') : m.gameResults?.[n - 2]?.outcome
        const onPlay = n === 1 ? m.onPlay : before === 'loss' ? true : before === 'win' ? false : undefined
        const filled: MatchResult = {
          ...shared,
          id: gameId(m.matchId, n),
          matchId: m.matchId,
          gameNo: Math.min(3, n) as 1 | 2 | 3,
          postBoard: n > 1 || undefined,
          playedAt,
          won: res.outcome === 'win',
          draw: res.outcome === 'draw' || undefined,
          opponentColors: [],
          ...(onPlay != null ? { onPlay } : {}),
          turns: 0,
          ...(res.reason ? { endReason: res.reason } : {}),
        }
        matches.push(filled)
        prev = filled
      }
      if (ev.format === 'Limited' && deck.format !== 'Limited') deck.format = 'Limited'
      continue
    }
    matches.push({
      id: m.matchId,
      matchId: m.matchId,
      deckId: m.deckId,
      format: ev.format,
      ...brawl,
      playedAt: m.endedAt ?? m.startedAt ?? new Date(0).toISOString(),
      won: m.outcome === 'win',
      draw: m.outcome === 'draw' || undefined,
      opponentColors: [],
      ...(m.onPlay != null ? { onPlay: m.onPlay } : {}),
      turns: 0,
      bo: ev.bo,
      minutes: Number.isFinite(started) && Number.isFinite(ended) && ended > started ? Math.round((ended - started) / 60000) : undefined,
      opponentName: m.opponentName,
      eventId: m.eventId,
      eventName: ev.displayName,
      gameWins: m.gameWins,
      gameLosses: m.gameLosses,
      ...(m.matchScopeOutcome ? { matchOutcome: m.matchScopeOutcome } : {}),
    })
    // A Limited event's deck takes its event's format.
    if (ev.format === 'Limited' && deck.format !== 'Limited') deck.format = 'Limited'
  }
  return { decks, matches, ranks: ranksFrom(log.rank), playerName: log.playerName, unassigned, allDeckIds: log.allDeckIds, deletedDeckIds: log.deletedDeckIds ?? [], replays }
}

/** The game with its result: its own game-over state, else the match's result for that game; null when neither says. */
function withResult(g: ArenaGame, m: ArenaMatch): ArenaGame | null {
  if (g.complete) return g
  const r = m.gameResults?.[g.gameNumber - 1]
  if (!r) return null
  const won = r.outcome === 'draw' ? null : r.outcome === 'win'
  return { ...g, complete: true, won, endReason: r.reason ?? g.endReason, replay: { ...g.replay, result: { won, ...(r.reason ? { reason: r.reason } : {}) } } }
}

/** A game's id: game 1 keeps the match id (so a Bo1 game, and older saved matches, keep theirs). */
export const gameId = (matchId: string, gameNumber: number) => (gameNumber <= 1 ? matchId : `${matchId}-g${gameNumber}`)

/** One game from the log as the Lab's game record (the fields the demo data has). */
function gameResult(g: ArenaGame, m: ArenaMatch, first: ArenaGame, cards: CardService): Omit<MatchResult, 'deckId'> & { id: string } {
  const isLandId = (id: number) => {
    const c = cards.byId(id)
    return c ? cardType(c.typeLine) === 'land' : false
  }
  const name = (id: number) => cards.byId(id)?.name ?? `Card #${id}`
  const mine = g.replay.turns.filter((t) => t.mine)
  const landsByTurn = mine.map((t) => t.battlefield[0].filter((c) => c.land).length)
  const n = landsByTurn.length
  const screw = n > 0 && Math.min(4, n) - landsByTurn[Math.min(3, n - 1)] >= 2
  const flood = n >= 6 && landsByTurn[n - 1] >= Math.ceil(n * 0.85)
  const opp = new Set<ManaColor>()
  const oppNames = new Set<string>()
  for (const id of g.oppCards) {
    const c = cards.byId(id)
    if (c && cardType(c.typeLine) !== 'land') {
      for (const col of c.colors) opp.add(col)
      oppNames.add(c.name)
    }
  }
  const nonland = (ids: number[]) => ids.filter((id) => !isLandId(id)).map(name)
  const tally = (ids: number[]): [number, number][] => [...ids.reduce((acc, id) => acc.set(id, (acc.get(id) ?? 0) + 1), new Map<number, number>())]
  const drawn = [...new Set([...g.openingHand, ...g.drawn.map(([, c]) => c)].filter((id) => !isLandId(id)).map(name))]
  const start = g.startedAt ? Date.parse(g.startedAt) : NaN
  const end = g.endedAt ? Date.parse(g.endedAt) : NaN
  // After game 1 of a Bo3: what changed between the 60s Arena connected with.
  let sideboard: MatchResult['sideboard']
  if (g.gameNumber > 1 && first.deckCards.length && g.deckCards.length) {
    const count = (l: number[]) => l.reduce((acc, id) => acc.set(id, (acc.get(id) ?? 0) + 1), new Map<number, number>())
    const a = count(first.deckCards)
    const b = count(g.deckCards)
    const inn: string[] = []
    const out: string[] = []
    for (const [id, k] of b) for (let i = a.get(id) ?? 0; i < k; i++) inn.push(name(id))
    for (const [id, k] of a) for (let i = b.get(id) ?? 0; i < k; i++) out.push(name(id))
    if (inn.length || out.length) sideboard = { in: inn, out }
  }
  return {
    id: gameId(m.matchId, g.gameNumber),
    matchId: m.matchId,
    gameNo: Math.min(3, Math.max(1, g.gameNumber)) as 1 | 2 | 3,
    postBoard: g.gameNumber > 1 || undefined,
    playedAt: g.endedAt ?? m.endedAt ?? m.startedAt ?? new Date(0).toISOString(),
    won: g.won === true,
    draw: g.won === null || undefined,
    opponentColors: MANA_ORDER.filter((c) => opp.has(c)),
    ...(oppNames.size ? { opponentCards: [...oppNames].sort() } : {}),
    ...((g.onPlay ?? m.onPlay) != null ? { onPlay: g.onPlay ?? m.onPlay } : {}),
    turns: n,
    gameTurns: g.turns,
    ...(g.endReason ? { endReason: g.endReason } : {}),
    minutes: Number.isFinite(start) && Number.isFinite(end) && end > start ? Math.max(1, Math.round((end - start) / 60000)) : undefined,
    // No kept hand when the game ended before turn 1 (a concession at the mulligan prompt).
    ...(g.turns > 0 || g.openingHand.length ? { keptCards: Math.max(0, 7 - g.mulligans), landsInOpener: g.openingLands } : {}),
    landsByTurn,
    drawn,
    ...(g.turns > 0 || g.openingHand.length ? { opening: [...new Set(nonland(g.openingHand))] } : {}),
    cast: nonland(g.cast.map(([, id]) => id)),
    // Game 1 only: the list as saved when the match began (later games are sideboarded).
    ...(g.gameNumber === 1 && g.deckCards.length ? { list: { main: tally(g.deckCards), ...(g.sideCards?.length ? { side: tally(g.sideCards) } : {}) } } : {}),
    timeline: {
      life: mine.map((t) => t.life),
      board: mine.map((t) => [t.battlefield[0].filter((c) => !c.land).length, t.battlefield[1].filter((c) => !c.land).length] as [number, number]),
      hand: mine.map((t) => [t.hand.length, t.oppHand] as [number, number]),
    },
    mana: screw && flood ? 'both' : screw ? 'screw' : flood ? 'flood' : 'normal',
    ...(sideboard ? { sideboard } : {}),
  }
}

/** Every card id a parsed log mentions (to resolve before importing). */
export function cardIds(log: ParsedLog): number[] {
  const ids = new Set<number>()
  for (const d of Object.values(log.decks)) for (const c of [...d.mainboard, ...d.sideboard, ...(d.commander ?? []), ...(d.companions ?? [])]) ids.add(c.grpId)
  // Games: what was drawn, cast and seen, so names, lands and colors are known.
  for (const g of log.games ?? []) {
    for (const id of [...g.openingHand, ...g.oppCards, ...g.deckCards, ...(g.sideCards ?? [])]) ids.add(id)
    for (const [, id] of [...g.drawn, ...g.cast, ...g.oppCast]) ids.add(id)
  }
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
