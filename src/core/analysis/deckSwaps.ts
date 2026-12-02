import type { CardEntry, Deck, MatchResult } from '../models'
import { IMPACT_GAP, MIN_DRAWN_ADVICE, MIN_DRAWN_SHOWN, deckCardStats, type DeckCardStat } from './deckCards'
import type { DeckStrategy } from './deckStrategy'
import { archetypeName, opponentLabel } from './formatProfile'

/**
 * Card ideas and swaps for a deck (the live app's `swapCuts`, `visibleSwaps` and `deckTips` card
 * rules from deck_suggestions.dart).
 *
 * What to cut is the live app's rule, from the player's own games. What to try instead is where
 * the Lab differs: the live app searches Scryfall for the format's whole legal card pool; the Lab
 * makes no such request and offers only cards the player already owns a use for — this deck's
 * sideboard and their other decks of the same format — that fit the cut card's slot (same type,
 * about the same cost, in the deck's colors), with the player's own win rate with them.
 */

/** Games (with card detail) a deck needs before it gets suggestions: the live app's number. */
export const MIN_SUGGESTION_GAMES = 5
/** A card is "stuck" when it sat uncast in this many games and this share of them. */
export const MIN_STUCK_GAMES = 3
export const MIN_STUCK_SHARE = 0.2

const pct = (r: number | null) => (r == null ? '–' : `${Math.round(r * 100)}%`)

export interface CardTip {
  tone: 'good' | 'fix' | 'watch'
  title: string
  body: string
  /** Set on a cut suggestion: the card the player can mark Keep. */
  card?: string
}

export interface CardIdea {
  name: string
  grpId?: number
  manaValue?: number
  /** Where it comes from: this deck's sideboard, or another of the player's decks. */
  source: 'sideboard' | 'deck'
  /** The other deck's name. */
  from?: string
  /** The player's games with it drawn, and their win rate then (in the deck it comes from). */
  drawn: number
  winRateDrawn: number | null
  why: string
}

export interface DeckSwap {
  cut: string
  /** Why, in the player's own numbers. */
  why: string
  /** "2-drop creature", "3-mana instant". */
  slot: string
  reason: 'weak' | 'stuck'
  /** Every idea for the slot, best first. */
  ideas: CardIdea[]
}

/** A swap as shown: the first idea not dismissed. */
export interface ShownSwap extends DeckSwap {
  add?: CardIdea
}

const typeGroup = (c: CardEntry) => (c.type === 'creature' ? 'creature' : c.kind ?? c.type)
const inColors = (c: CardEntry, deck: Pick<Deck, 'colors'>) => c.colors.every((k) => deck.colors.includes(k))

function slotOf(c: CardEntry): string {
  const g = typeGroup(c)
  const what = g === 'creature' ? 'creature' : g === 'spell' || g === 'other' ? 'spell' : g
  if (c.manaValue == null) return what
  return g === 'creature' ? `${c.manaValue}-drop creature` : `${c.manaValue}-mana ${what}`
}

const isStuck = (r: DeckCardStat, games: number) => r.stuck >= MIN_STUCK_GAMES && games > 0 && r.stuck / games >= MIN_STUCK_SHARE
const isWeak = (r: DeckCardStat) => r.drawn >= MIN_DRAWN_ADVICE && (r.impact ?? 0) <= -IMPACT_GAP

/**
 * The card rules of the live app's "Deck changes to try": the card to keep, the one to consider
 * cutting (never a key piece of the plan: that one gets support advice), and a card that gets
 * stuck in hand. Only cards in the current list.
 */
export function cardTips(deck: Pick<Deck, 'cards' | 'sideboard'>, games: readonly MatchResult[], plan: DeckStrategy): CardTip[] {
  const stats = deckCardStats(games)
  if (stats.games < MIN_SUGGESTION_GAMES) return []
  const current = new Set([...deck.cards, ...(deck.sideboard ?? [])].filter((c) => c.type !== 'land').map((c) => c.name))
  const rated = stats.cards.filter((r) => current.has(r.card) && r.drawn >= MIN_DRAWN_ADVICE && r.impact != null).sort((a, b) => b.impact! - a.impact!)
  const out: CardTip[] = []
  const numbers = (r: DeckCardStat) => `You win ${pct(r.winRateDrawn)} of the ${r.drawn} games you draw it and ${pct(r.winRateNotDrawn)} of the ${r.notDrawn} you don't.`
  const best = rated[0]
  if (best && best.impact! >= IMPACT_GAP) out.push({ tone: 'good', title: `Keep ${best.card}`, body: numbers(best) })
  const weak = [...rated].reverse().filter(isWeak)
  const cut = weak.find((r) => !plan.isKey(r.card))
  const backUp = weak.find((r) => plan.isKey(r.card))
  if (rated.length > 1 && cut) out.push({ tone: 'fix', title: `Consider cutting ${cut.card}`, body: `${numbers(cut)} ${plan.flexibleSlot}`, card: cut.card })
  if (backUp) out.push({ tone: 'watch', title: `Back up ${backUp.card}`, body: `${numbers(backUp)} ${plan.support(backUp.card)}` })
  const dead = stats.cards.filter((r) => current.has(r.card) && isStuck(r, stats.games)).sort((a, b) => b.stuck - a.stuck)[0]
  if (dead) {
    const key = plan.isKey(dead.card)
    out.push({
      tone: 'watch',
      title: `${dead.card} gets stuck in hand`,
      body: `Never cast in ${dead.stuck} of ${stats.games} games. ${key ? plan.support(dead.card, true) : `Trim it or lower the curve. ${plan.flexibleSlot}`}`,
      ...(key ? {} : { card: dead.card }),
    })
  }
  return out
}

/** Another of the player's decks, with its games (for the ideas' own win rates). */
export interface OtherDeck {
  deck: Deck
  games: readonly MatchResult[]
}

/**
 * Every swap the deck could make, worst card first: main-deck cards the deck clearly does worse
 * with when drawn (5+ games, 8+ points), then cards that keep getting stuck in hand. Never a land
 * or a key piece of the plan. Each with the cards that could take its slot.
 */
export function deckSwaps(deck: Deck, games: readonly MatchResult[], plan: DeckStrategy, others: readonly OtherDeck[] = [], max = 5): DeckSwap[] {
  const stats = deckCardStats(games)
  if (stats.games < MIN_SUGGESTION_GAMES) return []
  const deckRate = stats.games ? games.filter((g) => g.drawn !== undefined && g.won).length / stats.games : null
  const main = new Map(deck.cards.filter((c) => c.type !== 'land' && !c.commander).map((c) => [c.name, c]))
  const out: DeckSwap[] = []
  const add = (r: DeckCardStat, reason: DeckSwap['reason'], why: string) => {
    const c = main.get(r.card)
    if (!c || plan.isKey(r.card) || out.some((s) => s.cut === r.card)) return
    out.push({ cut: r.card, why, slot: slotOf(c), reason, ideas: slotIdeas(c, reason, deck, others) })
  }
  for (const r of stats.cards.filter(isWeak).sort((a, b) => a.impact! - b.impact!)) {
    add(r, 'weak', `${pct(r.winRateDrawn)} win rate when drawn over ${r.drawn} games, against ${pct(deckRate)} for the deck.`)
  }
  for (const r of stats.cards.filter((x) => isStuck(x, stats.games)).sort((a, b) => b.stuck - a.stuck)) {
    add(r, 'stuck', `Stuck in hand in ${r.stuck} of ${stats.games} games.`)
  }
  return out.slice(0, max)
}

/**
 * Cards that could take `cut`'s slot: the same type, within one mana of its cost (cheaper only
 * for a card that gets stuck), in the deck's colors and not already in the main deck. From the
 * deck's own sideboard, then the player's other decks of the same format (Limited: the sideboard
 * only, since that is the rest of the pool). Cards with a win rate of their own come first.
 */
export function slotIdeas(cut: CardEntry, reason: DeckSwap['reason'], deck: Deck, others: readonly OtherDeck[], limit = 6): CardIdea[] {
  const mv = cut.manaValue
  const lo = mv == null ? -Infinity : Math.max(0, reason === 'stuck' ? mv - 2 : mv - 1)
  const hi = mv == null ? Infinity : reason === 'stuck' ? mv : mv + 1
  const inMain = new Set(deck.cards.map((c) => c.name))
  const fits = (c: CardEntry) =>
    c.type !== 'land' && !c.commander && !inMain.has(c.name) && typeGroup(c) === typeGroup(cut) && inColors(c, deck) &&
    (c.manaValue == null ? mv == null : c.manaValue >= lo && c.manaValue <= hi)
  const ideas = new Map<string, CardIdea>()
  const slot = slotOf(cut)
  const fit = `Fills the same ${slot} slot, in your colors.`
  for (const c of deck.sideboard ?? []) {
    if (fits(c) && !ideas.has(c.name)) ideas.set(c.name, { name: c.name, grpId: c.grpId, manaValue: c.manaValue, source: 'sideboard', drawn: 0, winRateDrawn: null, why: `${fit} Already in your sideboard.` })
  }
  if (deck.format !== 'Limited') {
    for (const o of others) {
      if (o.deck.id === deck.id || o.deck.format !== deck.format) continue
      const stats = new Map(deckCardStats(o.games).cards.map((r) => [r.card, r]))
      for (const c of [...o.deck.cards, ...(o.deck.sideboard ?? [])]) {
        if (!fits(c)) continue
        const r = stats.get(c.name)
        const rated = !!r && r.drawn >= MIN_DRAWN_SHOWN
        const old = ideas.get(c.name)
        if (old && (old.source === 'sideboard' || old.drawn >= (rated ? r.drawn : 0))) continue
        ideas.set(c.name, {
          name: c.name, grpId: c.grpId, manaValue: c.manaValue, source: 'deck', from: o.deck.name,
          drawn: rated ? r.drawn : 0,
          winRateDrawn: rated ? r.winRateDrawn : null,
          why: `${fit} You play it in ${o.deck.name}${rated ? `: ${pct(r.winRateDrawn)} when drawn over ${r.drawn} games there.` : ` (fewer than ${MIN_DRAWN_SHOWN} games with it drawn, so no win rate yet).`}`,
        })
      }
    }
  }
  return [...ideas.values()]
    .sort((a, b) => (b.winRateDrawn ?? -1) - (a.winRateDrawn ?? -1) || Number(b.source === 'sideboard') - Number(a.source === 'sideboard') || a.name.localeCompare(b.name))
    .slice(0, limit)
}

/** The key a dismissed swap is saved under; no `add`: the whole suggestion was turned down (Keep). */
export const swapKey = (cut: string, add?: string) => `${cut.toLowerCase()}|${(add ?? '').toLowerCase()}`

/**
 * The swaps to show: each cut with its best idea not dismissed, at most `show`. A cut the player
 * kept, or whose every idea was dismissed, gives way to the next one.
 */
export function visibleSwaps(all: readonly DeckSwap[], dismissed: ReadonlySet<string>, show = 3): ShownSwap[] {
  const out: ShownSwap[] = []
  for (const s of all) {
    const left = s.ideas.filter((a) => !dismissed.has(swapKey(s.cut, a.name)))
    if (dismissed.has(swapKey(s.cut)) || (!left.length && s.ideas.length)) continue
    out.push({ ...s, add: left[0] })
    if (out.length >= show) break
  }
  return out
}

/** What the player dismissed, as (cut, add) pairs, for "Show dismissed". */
export function dismissedSwaps(all: readonly DeckSwap[], dismissed: ReadonlySet<string>): { cut: string; add?: string }[] {
  return all.flatMap((s) => [
    ...s.ideas.filter((a) => dismissed.has(swapKey(s.cut, a.name))).map((a) => ({ cut: s.cut, add: a.name })),
    ...(dismissed.has(swapKey(s.cut)) ? [{ cut: s.cut }] : []),
  ])
}

/** "Use this": the ideas before `name` step aside, so it becomes the one shown. */
export function pickIdea(swap: DeckSwap, name: string, dismissed: ReadonlySet<string>): Set<string> {
  const next = new Set(dismissed)
  next.delete(swapKey(swap.cut, name))
  for (const a of swap.ideas) {
    if (a.name === name) break
    next.add(swapKey(swap.cut, a.name))
  }
  return next
}

/** How the deck does against one kind of opponent in the games `card` was drawn, beside its rate against them overall. */
export interface SwapMatchup { label: string; deckType?: string; games: number; drawnRate: number | null; deckRate: number | null }

/** The rundown behind a swap (the live app's `swapInsight`): the card against the decks it met, and what else went into it. */
export interface SwapInsight { matchups: SwapMatchup[]; notes: string[] }

/** Games with the card drawn against one deck type before it gets a line, and per side for play/draw; opening hands. */
export const MIN_INSIGHT_MATCHUP = 2
export const MIN_INSIGHT_SIDE = 3

export function swapInsight(deck: Pick<Deck, 'cards'>, games: readonly MatchResult[], card: string): SwapInsight {
  const detailed = games.filter((g) => g.drawn !== undefined)
  const drew = (g: MatchResult) => g.drawn!.includes(card)
  const rate = (gs: readonly MatchResult[]) => (gs.length ? gs.filter((g) => g.won).length / gs.length : null)
  const by = new Map<string, MatchResult[]>()
  for (const g of detailed) {
    const label = opponentLabel(g)
    if (label === 'Unknown deck') continue
    by.set(label, [...(by.get(label) ?? []), g])
  }
  const matchups = [...by.entries()]
    .map(([label, gs]): SwapMatchup => ({ label, ...(gs.find(archetypeName) ? { deckType: gs.find(archetypeName)!.opponentDeckType } : {}), games: gs.filter(drew).length, drawnRate: rate(gs.filter(drew)), deckRate: rate(gs) }))
    .filter((m) => m.games >= MIN_INSIGHT_MATCHUP)
    .sort((a, b) => b.games - a.games || a.label.localeCompare(b.label))
    .slice(0, 5)
  const notes: string[] = []
  const entry = deck.cards.find((c) => c.name === card)
  if (entry?.manaValue != null) {
    const same = deck.cards.filter((c) => c.type !== 'land' && c.name !== card && c.manaValue === entry.manaValue).reduce((n, c) => n + c.count, 0)
    notes.push(`Curve: ${same === 0 ? 'no other' : same} ${same === 0 ? '' : 'other '}${entry.manaValue}-mana spell${same === 1 || same === 0 ? '' : 's'} in the list${same >= 6 ? ', a crowded spot' : ''}.`)
  }
  const onPlay = detailed.filter((g) => drew(g) && g.onPlay === true)
  const onDraw = detailed.filter((g) => drew(g) && g.onPlay === false)
  if (onPlay.length >= MIN_INSIGHT_SIDE && onDraw.length >= MIN_INSIGHT_SIDE) notes.push(`Play or draw: ${pct(rate(onPlay))} on the play (${onPlay.length} games), ${pct(rate(onDraw))} on the draw (${onDraw.length}).`)
  const opened = detailed.filter((g) => g.opening?.includes(card))
  if (opened.length >= MIN_INSIGHT_SIDE) notes.push(`Openers: ${pct(rate(opened))} when it's in the opening hand (${opened.length} games).`)
  return { matchups, notes }
}
