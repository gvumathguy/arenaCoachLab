import type { CardEntry, Commander, Deck, LimitedRun, ManaColor, MatchResult, RankInfo, SpellKind } from './models'
import { hashSeed } from './rand'
import { EXTRA_DECKS } from './data/decks'
import { DEMO_SIDEBOARD, enrich, generateGames, runGames } from './data/games'
import { makeRun, runResults } from './data/limited'

// Invented card names. No real Magic card names or art.
const c = (name: string, count: number, colors: ManaColor[], type: CardEntry['type']): CardEntry => ({ name, count, colors, type })

/** The original five decks. Their games and records never change. */
const BASE_DECKS: Deck[] = [
  {
    id: 'ember-rush', name: 'Ember Rush', format: 'Standard', colors: ['R'],
    cards: [
      c('Cinder Whelp', 4, ['R'], 'creature'), c('Kiln Runner', 4, ['R'], 'creature'),
      c('Ashfoot Raider', 4, ['R'], 'creature'), c('Furnace Captain', 3, ['R'], 'creature'), c('Pyre Imp', 4, ['R'], 'creature'),
      c('Spark Volley', 4, ['R'], 'spell'), c('Quick Ignition', 4, ['R'], 'spell'),
      c('Blaze the Trail', 3, ['R'], 'spell'), c('Molten Verdict', 2, ['R'], 'spell'), c('Searing Jab', 4, ['R'], 'spell'), c('Kindle the Forge', 2, ['R'], 'spell'),
      c('Mountain', 22, [], 'land'),
    ],
  },
  {
    id: 'tidal-ward', name: 'Tidal Ward Control', format: 'Pioneer', colors: ['W', 'U'],
    cards: [
      c('Lighthouse Sentinel', 3, ['W'], 'creature'), c('Tide Oracle', 2, ['U'], 'creature'), c('Mistcaller', 2, ['U'], 'creature'), c('Gull Herald', 3, ['W'], 'creature'),
      c('Counter the Current', 4, ['U'], 'spell'), c('Dawn Sweep', 3, ['W'], 'spell'),
      c('Glimpse Beyond', 4, ['U'], 'spell'), c('Binding Halo', 4, ['W'], 'spell'),
      c('Stillwater Edict', 3, ['W', 'U'], 'spell'), c('Tide Turn', 3, ['U'], 'spell'), c('Shelter Vow', 2, ['W'], 'spell'), c('Archive of Ages', 2, [], 'other'), c('Quiet Archive', 2, [], 'other'),
      c('Harbor Crossing', 4, ['W', 'U'], 'land'), c('Plains', 9, [], 'land'), c('Island', 10, [], 'land'),
    ],
  },
  {
    id: 'rootrot', name: 'Rootrot Midrange', format: 'Standard', colors: ['B', 'G'],
    cards: [
      c('Mossgrave Hound', 4, ['G'], 'creature'), c('Bog Tender', 4, ['B', 'G'], 'creature'),
      c('Hollow Elk', 3, ['G'], 'creature'), c('Gloom Shepherd', 3, ['B'], 'creature'), c('Thornback Boar', 3, ['G'], 'creature'), c('Silt Wraith', 2, ['B'], 'creature'), c('Sporeling', 2, ['G'], 'creature'),
      c('Rot from Within', 4, ['B'], 'spell'), c('Overgrow', 3, ['G'], 'spell'),
      c('Last Harvest', 3, ['B', 'G'], 'spell'), c('Grave Bloom', 3, ['B', 'G'], 'spell'), c('Bitter Roots', 3, ['B'], 'spell'), 
      c('Fen Hollow', 4, ['B', 'G'], 'land'), c('Swamp', 9, [], 'land'), c('Forest', 10, [], 'land'),
    ],
  },
  {
    id: 'prism-court', name: 'Prism Court', format: 'Historic', colors: ['W', 'U', 'R', 'G'],
    cards: [
      c('Court Herald', 4, ['W', 'G'], 'creature'), c('Prism Drake', 3, ['U', 'R'], 'creature'),
      c('Wildspeaker Envoy', 3, ['G'], 'creature'), c('Spectrum Scout', 4, ['G'], 'creature'), c('Glint Mage', 3, ['U'], 'creature'), c('Fourfold Accord', 3, ['W', 'U', 'R', 'G'], 'spell'), c('Kaleidoscope', 3, [], 'other'),
      c('Refract', 4, ['U'], 'spell'), c('Sunburst Charm', 4, ['W', 'R'], 'spell'),
      c('Seek the Spectrum', 4, ['G'], 'spell'),
      c('Crossroads Plaza', 8, ['W', 'U', 'R', 'G'], 'land'), c('Forest', 5, [], 'land'),
      c('Island', 4, [], 'land'), c('Plains', 4, [], 'land'), c('Mountain', 4, [], 'land'),
    ],
  },
  {
    id: 'clockwork', name: 'Clockwork Draft', format: 'Limited', colors: [],
    cards: [
      c('Gearling', 4, [], 'creature'), c('Brass Sentry', 3, [], 'creature'), c('Rivet Hound', 2, [], 'creature'), c('Sprocket Swarm', 2, [], 'creature'),
      c('Steam Golem', 2, [], 'creature'), c('Cog Thrower', 3, [], 'creature'),
      c('Wind-up Titan', 1, [], 'creature'), c('Spare Parts', 2, [], 'other'), c("Tinker's Kit", 1, [], 'other'), c('Recall Protocol', 1, [], 'spell'),
      c('Overclock', 2, [], 'spell'), c('Wastes', 17, [], 'land'),
    ],
  },
]

// Deterministic pseudo-random generator so fixtures never change between runs.
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const OPPONENTS: ManaColor[][] = [['R'], ['U', 'B'], ['W'], ['B', 'G'], ['U', 'R'], ['G'], ['W', 'B'], ['R', 'G']]
// Rough target win rates so the decks feel different.
const WIN_BIAS: Record<string, number> = { 'ember-rush': 0.62, 'tidal-ward': 0.55, rootrot: 0.48, 'prism-court': 0.41, clockwork: 0.58 }
const GAMES: Record<string, number> = { 'ember-rush': 16, 'tidal-ward': 14, rootrot: 12, 'prism-court': 10, clockwork: 8 }

function makeMatches(prefix: string, startIso: string, days: number, perDeck: Record<string, number>, seed: number): MatchResult[] {
  const rand = mulberry32(seed)
  const start = Date.parse(startIso)
  const out: MatchResult[] = []
  for (const deck of BASE_DECKS) {
    const count = perDeck[deck.id] ?? 0
    for (let i = 0; i < count; i++) {
      out.push({
        id: `${prefix}-${deck.id}-${i}`,
        deckId: deck.id,
        playedAt: new Date(start + Math.floor(rand() * days * 24) * 3_600_000).toISOString(),
        won: rand() < WIN_BIAS[deck.id],
        opponentColors: OPPONENTS[Math.floor(rand() * OPPONENTS.length)],
        onPlay: rand() < 0.5,
        turns: 5 + Math.floor(rand() * 8),
      })
    }
  }
  return out.sort((a, b) => a.playedAt.localeCompare(b.playedAt))
}

const deckById = (id: string) => [...BASE_DECKS, ...EXTRA_DECKS].find((d) => d.id === id)!
const byDate = (a: MatchResult, b: MatchResult) => a.playedAt.localeCompare(b.playedAt)

/**
 * Demo spells are invented, so they have no type line: give each a stable
 * made-up group (an "other" card is an artifact) so the deck list splits them
 * the way it splits real cards.
 */
const DEMO_KINDS: SpellKind[] = ['instant', 'sorcery', 'enchantment', 'artifact', 'instant', 'sorcery']
function withKinds(d: Deck): Deck {
  return {
    ...d,
    cards: d.cards.map((card) => {
      const kind = card.kind || (card.type !== 'spell' && card.type !== 'other') ? card.kind
        : card.type === 'other' ? 'artifact' : DEMO_KINDS[hashSeed(card.name) % DEMO_KINDS.length]
      return { ...card, kind, manaCost: card.manaCost ?? demoCost(card), ...(card.type === 'land' ? {} : { manaValue: card.manaValue ?? demoManaValue(card) }) }
    }),
  }
}

/** A stable made-up mana value (1–5) for an invented demo card: the one its made-up cost adds up to. */
export const demoManaValue = (card: Pick<CardEntry, 'name'>) => 1 + (hashSeed(card.name) % 5)

/**
 * Constructed demo decks get a sideboard of the invented cards their Bo3 games bring in
 * (data/games.ts), so the deck page's swaps have something of the player's own to offer.
 */
function withSideboard(d: Deck): Deck {
  if (d.format === 'Limited' || d.format === 'Brawl' || d.sideboard || !d.colors.length) return d
  const counts = [3, 2, 3, 2, 3, 2]
  const sideboard = DEMO_SIDEBOARD.map((name, i): CardEntry => ({ name, count: counts[i], colors: [d.colors[i % d.colors.length]], type: i % 2 ? 'spell' : 'creature' }))
  return { ...d, sideboard }
}

/**
 * A stable made-up mana cost for an invented demo card (lands have none):
 * mana value 1–5, one or two pips in the card's colors, the rest generic.
 */
export function demoCost(card: CardEntry): string | undefined {
  if (card.type === 'land') return undefined
  const h = hashSeed(card.name)
  const mv = 1 + (h % 5)
  if (!card.colors.length) return `{${mv}}`
  const colored = Math.min(mv, card.colors.length > 1 ? card.colors.length : 1 + ((h >> 4) % 2))
  const pips = Array.from({ length: colored }, (_, i) => `{${card.colors[i % card.colors.length]}}`).join('')
  return (mv > colored ? `{${mv - colored}}` : '') + pips
}

export const FIXTURE_DECKS: Deck[] = [...BASE_DECKS, ...EXTRA_DECKS].map(withSideboard).map((d) => ({ ...withKinds(d), ...(d.sideboard ? { sideboard: withKinds({ ...d, cards: d.sideboard }).cards } : {}) }))

// The original 60 games, now with detail; Clockwork's games are its current Quick Draft run.
const BASE_MATCHES = makeMatches('m', '2026-11-01T00:00:00Z', 28, GAMES, 7)
  .map((m) => enrich(m, deckById(m.deckId), m.deckId === 'clockwork' ? { runId: 'run-clockwork' } : {}))

const RUN_SPECS = [
  { id: 'run-1', kind: 'Premier Draft', set: 0, wins: 7, losses: 1, active: false, deck: 'skyforge', startedAt: '2026-09-05T18:00:00Z' },
  { id: 'run-2', kind: 'Premier Draft', set: 0, wins: 3, losses: 3, active: false, deck: 'ashfall', startedAt: '2026-09-20T18:00:00Z' },
  { id: 'run-3', kind: 'Quick Draft', set: 1, wins: 5, losses: 3, active: false, deck: 'skyforge', startedAt: '2026-10-04T18:00:00Z' },
  { id: 'run-4', kind: 'Sealed', set: 1, wins: 7, losses: 2, active: false, deck: 'ashfall', startedAt: '2026-10-18T18:00:00Z' },
  { id: 'run-5', kind: 'Premier Draft', set: 2, wins: 2, losses: 3, active: false, deck: 'skyforge', startedAt: '2026-11-08T18:00:00Z' },
] as const

const RUN_MATCHES = RUN_SPECS.flatMap((r, i) =>
  runGames(deckById(r.deck), r.id, runResults(r.wins, r.losses, r.active, 500 + i), r.startedAt, 600 + i))

const NEW_DECK_GAMES = [
  generateGames({ deck: deckById('gilded-bastion'), bias: 0.57, matches: 45, bo3Share: 0.35, startIso: '2026-09-01T00:00:00Z', days: 89, seed: 701 }),
  generateGames({ deck: deckById('mindsilt'), bias: 0.49, matches: 45, bo3Share: 0.5, startIso: '2026-09-01T00:00:00Z', days: 89, seed: 702 }),
  generateGames({ deck: deckById('thornwake'), bias: 0.53, matches: 45, bo3Share: 0.3, startIso: '2026-09-01T00:00:00Z', days: 89, seed: 703 }),
  ...['brawl-matron', 'brawl-ixa', 'brawl-vesk', 'brawl-orin'].map((id, i) =>
    generateGames({ deck: deckById(id), bias: [0.6, 0.47, 0.52, 0.44][i], matches: 25, bo3Share: 0, startIso: '2026-09-01T00:00:00Z', days: 89, seed: 801 + i })),
].flat()

/**
 * Demo games say which queue they were played in (Arena's event ids), so the Queue filter has
 * something to show: about two constructed matches in three are ranked and the rest are the
 * play queue; Brawl is its play queue. Limited games go by their run.
 */
const QUEUE_PREFIX: Partial<Record<Deck['format'], string>> = { Standard: '', Historic: 'Historic_', Pioneer: 'Explorer_', Timeless: 'Timeless_', Other: 'Alchemy_' }
function withQueue(m: MatchResult): MatchResult {
  const format = deckById(m.deckId).format
  if (format === 'Limited') return m
  if (format === 'Brawl') return { ...m, eventId: 'Play_Brawl' }
  const ranked = hashSeed(m.matchId ?? m.id) % 3 !== 0
  return { ...m, eventId: `${m.bo === 'Bo3' ? 'Traditional_' : ''}${QUEUE_PREFIX[format] ?? ''}${ranked ? 'Ladder' : 'Play'}` }
}

export const FIXTURE_MATCHES: MatchResult[] = [...BASE_MATCHES, ...RUN_MATCHES, ...NEW_DECK_GAMES].sort(byDate).map(withQueue)

/** What a fake Sync "finds" in the log: newer games than the fixtures. */
export const SYNC_NEW_MATCHES: MatchResult[] = makeMatches(
  's', '2026-11-30T00:00:00Z', 1, { 'ember-rush': 2, 'tidal-ward': 2, rootrot: 1, 'prism-court': 1 }, 11,
).map((m) => withQueue(enrich(m, deckById(m.deckId))))

export const FIXTURE_RUNS: LimitedRun[] = [
  makeRun({ id: 'run-clockwork', kind: 'Quick Draft', set: 3, wins: 6, losses: 2, active: true, deck: deckById('clockwork'), startedAt: '2026-11-01T00:00:00Z' }, 900),
  ...RUN_SPECS.map((r, i) => makeRun({ ...r, kind: r.kind, deck: deckById(r.deck) }, 901 + i)),
]

export const FIXTURE_COMMANDERS: Commander[] = [
  { id: 'matron', name: 'Verdant Matron', colors: ['G', 'W'], deckId: 'brawl-matron' },
  { id: 'ixa', name: 'Stormcaller Ixa', colors: ['U', 'R'], deckId: 'brawl-ixa' },
  { id: 'vesk', name: 'Vesk, Grave Tutor', colors: ['B'], deckId: 'brawl-vesk' },
  { id: 'orin', name: 'Orin of the Forge', colors: ['R', 'W'], deckId: 'brawl-orin' },
]

export { FIXTURE_LADDERS } from './data/ladders'

/**
 * Demo ranks: Arena's two ladders over two years of monthly seasons (89–112),
 * the final rank seen each season, climbing with the odd setback. Season 112 is
 * this season.
 */
const DEMO_TIERS: RankInfo['tier'][] = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Mythic']
function demoRankHistory(ladder: RankInfo['ladder'], start: number, end: number, skip: number[]): RankInfo[] {
  const out: RankInfo[] = []
  for (let season = 89; season <= 112; season++) {
    if (skip.includes(season)) continue
    const t = (season - 89) / 23
    const wobble = ((hashSeed(`${ladder}${season}`) % 5) - 2) * 0.7
    const score = Math.max(0, Math.min(23.4, start + (end - start) * Math.sqrt(t) + wobble))
    const month = new Date(Date.UTC(2024, 11 + (season - 89), 28, 20))
    const won = 20 + (hashSeed(`${season}w${ladder}`) % 30)
    if (score >= 20) out.push({ ladder, season, tier: 'Mythic', level: 1, mythicPercent: Math.round(((score - 20) / 4) * 100), won, lost: won - 6, at: month.toISOString() })
    else {
      const tierIdx = Math.floor(score / 4)
      const level = (4 - Math.floor(score - tierIdx * 4)) as 1 | 2 | 3 | 4
      out.push({ ladder, season, tier: DEMO_TIERS[tierIdx], level, step: hashSeed(`${season}s${ladder}`) % 6, won, lost: won - 2, at: month.toISOString() })
    }
  }
  return out
}

export const FIXTURE_RANKS: RankInfo[] = [
  ...demoRankHistory('Constructed', 8, 23.4, [93]),
  ...demoRankHistory('Limited', 5, 14.6, [90, 97, 98]),
]
