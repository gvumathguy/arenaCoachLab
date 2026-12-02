import { brawlVariantOf } from '../log/eventFormat'
import { BRAWL_VARIANTS, type BrawlVariant, type Commander, type Deck, type MatchResult } from '../models'
import { sortColors } from '../mana'
import { deckSize, gameFormat } from '../stats'

/**
 * Brawl from the player's own decks and games: commanders (the live app's brawl_stats.dart
 * `commanderStats`), Brawl decks and each game's variant. Pure.
 */

export { deckSize }

type DeckOf = (id: string) => Pick<Deck, 'cards' | 'format'> | undefined

/** A deck's commander cards (Arena's command zone): one, or two partners. */
const commanderCards = (d: Pick<Deck, 'cards'>) => d.cards.filter((c) => c.commander)

/** A deck's commander by name; partners are one commander with both names. Undefined when the list marks none. */
export function commanderName(d: Pick<Deck, 'cards'>): string | undefined {
  const names = commanderCards(d).map((c) => c.name)
  return names.length ? names.join(' + ') : undefined
}

/**
 * The commander a game was played with: the one kept on the game (stamped at import, so a
 * later commander swap leaves earlier games alone), else its deck's commander now.
 */
const commanderOfGame = (g: Pick<MatchResult, 'commander'>, deck?: Pick<Deck, 'cards'>) => g.commander ?? (deck ? commanderName(deck) : undefined)

/** Decks that are Brawl decks: built for it, or played in it. In the order given. */
export function brawlDecks(decks: readonly Deck[], games: readonly MatchResult[]): Deck[] {
  const byId = new Map(decks.map((d) => [d.id, d]))
  const played = new Set(games.filter((g) => gameFormat(g, (id) => byId.get(id)) === 'Brawl').map((g) => g.deckId))
  return decks.filter((d) => d.format === 'Brawl' || played.has(d.id))
}

/**
 * `Atraxa, Grand Unifier` → `cmd-atraxa-grand-unifier`: stable, and safe in a URL. A name
 * with no Latin letters or digits gets a hash of itself, so it still has an id of its own.
 */
function commanderId(name: string): string {
  const slug = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  if (slug) return `cmd-${slug}`
  let h = 5381
  for (const ch of name) h = (Math.imul(h, 33) ^ ch.codePointAt(0)!) >>> 0
  return `cmd-${h.toString(36)}`
}

/**
 * One commander per commander played, most played first (then by name). Each Brawl game
 * counts for the commander it was played with (`commanderOfGame`); a Brawl deck not played
 * yet still lists its commander. Decks sharing a commander are one commander. A Brawl deck
 * with no commander card and no game naming one makes none: it is still in `brawlDecks`.
 */
export function buildCommanders(decks: readonly Deck[], games: readonly MatchResult[]): Commander[] {
  const byId = new Map(decks.map((d) => [d.id, d]))
  /** Per commander: games per deck. */
  const by = new Map<string, Map<string, number>>()
  const count = (name: string, deckId: string, n: number) => {
    const ds = by.get(name) ?? new Map<string, number>()
    ds.set(deckId, (ds.get(deckId) ?? 0) + n)
    by.set(name, ds)
  }
  for (const g of games) {
    if (gameFormat(g, (id) => byId.get(id)) !== 'Brawl') continue
    const name = commanderOfGame(g, byId.get(g.deckId))
    if (name) count(name, g.deckId, 1)
  }
  for (const d of brawlDecks(decks, games)) {
    const name = commanderName(d)
    if (name) count(name, d.id, 0)
  }
  const total = (ds: Map<string, number>) => [...ds.values()].reduce((a, b) => a + b, 0)
  return [...by.entries()]
    .sort(([a, x], [b, y]) => total(y) - total(x) || a.localeCompare(b))
    .map(([name, ds]) => {
      // Most played first; a deck the data no longer has still holds its games.
      const ranked = [...ds.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
      // The commander's own colors (both partners'), from a deck that leads with it; without the card, the deck's.
      const led = ranked.map((id) => byId.get(id)).find((d) => d && commanderName(d) === name)
      const colors = led ? commanderCards(led).flatMap((c) => c.colors) : (byId.get(ranked[0])?.colors ?? [])
      return { id: commanderId(name), name, colors: sortColors(colors), deckId: ranked[0], deckIds: ranked }
    })
}

/**
 * A commander's games: the Brawl games played with it. A game that names no commander (and
 * whose deck marks none: demo data, an old import) goes by its deck.
 */
export function gamesOfCommander(c: Pick<Commander, 'name' | 'deckId' | 'deckIds'>, games: readonly MatchResult[], deckOf: DeckOf): MatchResult[] {
  const ids = c.deckIds ?? [c.deckId]
  return games.filter((g) => {
    if (gameFormat(g, deckOf) !== 'Brawl') return false
    const name = commanderOfGame(g, deckOf(g.deckId))
    return name ? name === c.name : ids.includes(g.deckId)
  })
}

/** A Brawl game's variant: what the import kept, else from its event and the deck's size. */
export function gameVariant(g: Pick<MatchResult, 'brawlVariant' | 'eventId'>, deck?: Pick<Deck, 'cards'>): BrawlVariant {
  return g.brawlVariant ?? brawlVariantOf(g.eventId, { deckSize: deck ? deckSize(deck) : undefined })
}

/** The variants among `games`, in display order. */
export function variantsPlayed(games: readonly MatchResult[], deckOf: (id: string) => Pick<Deck, 'cards'> | undefined): BrawlVariant[] {
  const seen = new Set(games.map((g) => gameVariant(g, deckOf(g.deckId))))
  return BRAWL_VARIANTS.filter((v) => seen.has(v))
}
