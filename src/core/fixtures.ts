import type { CardEntry, Deck, ManaColor, MatchResult } from './models'

// Invented card names. No real Magic card names or art.
const c = (name: string, count: number, colors: ManaColor[], type: CardEntry['type']): CardEntry => ({ name, count, colors, type })

export const FIXTURE_DECKS: Deck[] = [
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
    id: 'tidal-ward', name: 'Tidal Ward Control', format: 'Explorer', colors: ['W', 'U'],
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
  for (const deck of FIXTURE_DECKS) {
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

export const FIXTURE_MATCHES: MatchResult[] = makeMatches('m', '2026-11-01T00:00:00Z', 28, GAMES, 7)

/** What a fake Sync "finds" in the log: newer games than the fixtures. */
export const SYNC_NEW_MATCHES: MatchResult[] = makeMatches(
  's', '2026-11-30T00:00:00Z', 1, { 'ember-rush': 2, 'tidal-ward': 2, rootrot: 1, 'prism-court': 1 }, 11,
)
