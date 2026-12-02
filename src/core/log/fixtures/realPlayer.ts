/**
 * A real-shaped player for tests: Player.logs in Arena's shape (logBuilders) with Limited
 * runs, Brawl decks with commanders, and Timeless and Alchemy games, run through the real
 * parser and importer. Test-only.
 */
import { InMemoryCardService } from '../../services/cardService'
import type { ImportData } from '../../services/deckRepository'
import { parseLog } from '../mtgaLogParser'
import { importParsed } from '../toLab'
import { LAND, SPELL, auth, completed, connect, expand, game, gameRes, logTime, matchRes, playing, setDeck, type Res } from './logBuilders'

export const REAL_CARDS = new InMemoryCardService([
  { grpId: LAND, name: 'Forest', colors: [], typeLine: 'Basic Land — Forest' },
  { grpId: SPELL, name: 'Grizzly Bears', colors: ['G'], typeLine: 'Creature — Bear', manaValue: 2 },
  { grpId: 5000, name: 'Atraxa, Grand Unifier', colors: ['W', 'U', 'B', 'G'], typeLine: 'Legendary Creature — Phyrexian Angel', manaValue: 7 },
  { grpId: 5001, name: 'Kellan, the Kid', colors: ['G', 'W', 'U'], typeLine: 'Legendary Creature — Human Faerie Rogue', manaValue: 3 },
])

const LIMITED_40: [number, number][] = [[LAND, 17], [SPELL, 23]]
const HOUR = 3_600_000
const MINUTE = 60_000
/** Matches are an hour apart from here, in the order they are added (December: no clock change in any zone). */
const T0 = Date.UTC(2026, 11, 5, 12)

/** Builds one Player.log, match by match, each an hour after the one before. */
export class LogBuilder {
  private parts: string[] = [auth]
  private n = 0

  /** Arena sends the deck for an event (EventSetDeckV2) before its first match. */
  deck(eventId: string, deckId: string, format: string, main: [number, number][], extra: object = {}) {
    this.parts.push(setDeck(eventId, deckId, format, main, extra))
    return this
  }

  /** One match: `games` are the game results in order (true: won). A Bo3 has two or three. */
  match(matchId: string, eventId: string, games: boolean[], opts: { bo3?: boolean; deckCards?: [number, number][] } = {}) {
    const at = T0 + this.n++ * HOUR
    const bo3 = opts.bo3 ?? games.length > 1
    const wins = games.filter(Boolean).length
    const results: Res[] = [...games.map((w) => gameRes(w ? 1 : 2)), matchRes(wins > games.length - wins ? 1 : 2)]
    logTime(new Date(at))
    this.parts.push(playing(matchId, eventId, String(at)))
    if (opts.deckCards) this.parts.push(connect(expand(opts.deckCards)))
    games.forEach((w, i) => {
      logTime(new Date(at + (i + 1) * 10 * MINUTE))
      this.parts.push(...game({ matchId, gameNumber: i + 1, bo3, end: { results: [gameRes(w ? 1 : 2)] } }))
    })
    this.parts.push(completed(matchId, eventId, results, String(at + HOUR / 2)))
    logTime(null)
    return this
  }

  /** Bo1 matches of one event with one deck, ids `${prefix}-1`…; `results`: W and L in order. */
  bo1s(prefix: string, eventId: string, results: string) {
    ;[...results].forEach((r, i) => this.match(`${prefix}-${i + 1}`, eventId, [r === 'W']))
    return this
  }

  text = () => this.parts.join('\n')

  /** The log as a Sync would import it. */
  imported(): ImportData {
    const i = importParsed(parseLog(this.text()), REAL_CARDS)
    return { decks: i.decks, matches: i.matches, ranks: i.ranks, allDeckIds: i.allDeckIds, deletedDeckIds: i.deletedDeckIds }
  }
}

const PREMIER = 'PremierDraft_DSK_20240924'
const QUICK = 'QuickDraft_FDN_20241112'
const TRAD = 'TradDraft_DSK_20240924'

/**
 * A player with a bit of everything:
 * - Premier Draft DSK: a 7–2 trophy run (deck `draft-1`), then an entry left at 1–1 (`draft-2`)
 *   when a third (`draft-3`) started, which stands at 2–0.
 * - Quick Draft FDN: a finished 1–3 run (`quick-1`).
 * - Traditional Draft DSK (Bo3): a 3–0 trophy (`trad-1`), its second match won 2–1.
 * - Brawl: Atraxa in Historic Brawl (`brawl-atraxa`, 100 cards, 2–1) and on the Competitive
 *   ladder (1–0), and Kellan in Standard Brawl (`brawl-kellan`, 60 cards, 1–1).
 * - Constructed: Standard on the ladder (`std`, 1–0), Timeless (`tml`, 2–1), Alchemy (`alc`, 0–1).
 */
export function realPlayerLog(): LogBuilder {
  const b = new LogBuilder()
  b.deck(PREMIER, 'draft-1', 'Limited', LIMITED_40).bo1s('p1', PREMIER, 'WWLWWWLWW')
  b.deck(QUICK, 'quick-1', 'Limited', LIMITED_40).bo1s('q1', QUICK, 'LWLL')
  b.deck(PREMIER, 'draft-2', 'Limited', LIMITED_40).bo1s('p2', PREMIER, 'WL')
  b.deck(TRAD, 'trad-1', 'Limited', LIMITED_40)
    .match('t1-1', TRAD, [true, true])
    .match('t1-2', TRAD, [false, true, true])
    .match('t1-3', TRAD, [true, true])
  b.deck(PREMIER, 'draft-3', 'Limited', LIMITED_40).bo1s('p3', PREMIER, 'WW')
  b.deck('Play_Brawl_Historic', 'brawl-atraxa', 'HistoricBrawl', [[LAND, 40], [SPELL, 59]], { CommandZone: [{ cardId: 5000, quantity: 1 }] }).bo1s('ba', 'Play_Brawl_Historic', 'WLW')
  b.deck('Brawl_Ladder', 'brawl-atraxa', 'HistoricBrawl', [[LAND, 40], [SPELL, 59]], { CommandZone: [{ cardId: 5000, quantity: 1 }] }).bo1s('bc', 'Brawl_Ladder', 'W')
  b.deck('Play_Brawl', 'brawl-kellan', 'Brawl', [[LAND, 25], [SPELL, 34]], { CommandZone: [{ cardId: 5001, quantity: 1 }] }).bo1s('bk', 'Play_Brawl', 'WL')
  b.deck('Ladder', 'std', 'Standard', [[LAND, 24], [SPELL, 36]]).bo1s('s', 'Ladder', 'W')
  b.deck('Timeless_Ladder', 'tml', 'Timeless', [[LAND, 24], [SPELL, 36]]).bo1s('tm', 'Timeless_Ladder', 'WWL')
  b.deck('Alchemy_Play', 'alc', 'Alchemy', [[LAND, 24], [SPELL, 36]]).bo1s('al', 'Alchemy_Play', 'L')
  return b
}
