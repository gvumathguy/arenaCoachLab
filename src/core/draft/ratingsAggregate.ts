/**
 * Card ratings from 17Lands' public datasets (CC BY 4.0, credit 17Lands):
 * pure aggregation over CSV lines, used by scripts/build-ratings.mts and
 * tested on small samples. No I/O here.
 *
 * - Game data (one row per game, with deck_/opening_hand_/drawn_ columns per
 *   card): win rate when drawn (GIH WR: in the opening hand or drawn), win
 *   rate when in the deck (GP WR), and the set's overall win rate.
 * - Draft data (one row per pick): average pick position (ATA).
 */

export interface CardRating {
  /** Win rate in games where the card was in the opening hand or drawn (0–1). */
  gih?: number
  gihGames?: number
  /** Win rate in games where the card was in the deck. */
  gp?: number
  gpGames?: number
  /** Average pick position (1 = first pick of a pack), from draft picks. */
  ata?: number
  picks?: number
}

export interface SetRatings {
  set: string
  event: string
  source: '17Lands'
  sourceUrl: string
  license: 'CC BY 4.0'
  /** The dataset's own date (17Lands "last updated"). */
  datasetUpdated?: string
  builtAt: string
  games: number
  /** The set's overall win rate in the data (players on 17Lands win more than half). */
  baseline?: number
  cards: Record<string, CardRating>
}

/** Splits one CSV line, quoted fields included; stops after `maxFields` when given. */
export function splitCsv(line: string, maxFields = Infinity): string[] {
  if (!line.includes('"')) {
    if (maxFields === Infinity) return line.split(',')
    const out: string[] = []
    let start = 0
    while (out.length < maxFields) {
      const i = line.indexOf(',', start)
      if (i < 0) {
        out.push(line.slice(start))
        break
      }
      out.push(line.slice(start, i))
      start = i + 1
    }
    return out
  }
  const out: string[] = []
  let cur = ''
  let q = false
  for (let i = 0; i < line.length && out.length < maxFields; i++) {
    const c = line[i]
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (c === '"') q = false
      else cur += c
    } else if (c === '"') q = true
    else if (c === ',') {
      out.push(cur)
      cur = ''
    } else cur += c
  }
  if (out.length < maxFields) out.push(cur)
  return out
}

const truthy = (v: string | undefined) => v === 'True' || v === 'true' || v === '1'

/** Streams game-data rows: call add(line) for each line (the header first), then result(). */
export class GameAggregator {
  private wonIdx = -1
  private cards: { name: string; deck: number; hand: number; drawn: number }[] = []
  private stat = new Map<string, { gihG: number; gihW: number; gpG: number; gpW: number }>()
  games = 0
  wins = 0

  add(line: string) {
    if (!line) return
    const f = splitCsv(line)
    if (this.wonIdx < 0) {
      const col = new Map(f.map((h, i) => [h, i]))
      this.wonIdx = col.get('won') ?? -1
      if (this.wonIdx < 0) throw new Error('game data has no "won" column')
      for (const [h, i] of col) {
        if (!h.startsWith('deck_')) continue
        const name = h.slice(5)
        this.cards.push({ name, deck: i, hand: col.get(`opening_hand_${name}`) ?? -1, drawn: col.get(`drawn_${name}`) ?? -1 })
        this.stat.set(name, { gihG: 0, gihW: 0, gpG: 0, gpW: 0 })
      }
      return
    }
    const won = truthy(f[this.wonIdx]) ? 1 : 0
    this.games++
    this.wins += won
    for (const c of this.cards) {
      const s = this.stat.get(c.name)!
      if (Number(f[c.deck]) > 0) {
        s.gpG++
        s.gpW += won
      }
      if ((c.hand >= 0 && Number(f[c.hand]) > 0) || (c.drawn >= 0 && Number(f[c.drawn]) > 0)) {
        s.gihG++
        s.gihW += won
      }
    }
  }

  /** Per card: rates only where at least `minGames` games back them. */
  result(minGames = 200): { games: number; baseline?: number; cards: Record<string, CardRating> } {
    const cards: Record<string, CardRating> = {}
    for (const [name, s] of this.stat) {
      const r: CardRating = {}
      if (s.gihG >= minGames) Object.assign(r, { gih: round(s.gihW / s.gihG), gihGames: s.gihG })
      if (s.gpG >= minGames) Object.assign(r, { gp: round(s.gpW / s.gpG), gpGames: s.gpG })
      if (Object.keys(r).length) cards[name] = r
    }
    return { games: this.games, baseline: this.games ? round(this.wins / this.games) : undefined, cards }
  }
}

/** Streams draft-data rows (one per pick): average pick position per card. */
export class DraftAggregator {
  private pickIdx = -1
  private numIdx = -1
  private need = 0
  private stat = new Map<string, { n: number; sum: number }>()

  add(line: string) {
    if (!line) return
    if (this.pickIdx < 0) {
      const f = splitCsv(line)
      this.pickIdx = f.indexOf('pick')
      this.numIdx = f.indexOf('pick_number')
      if (this.pickIdx < 0 || this.numIdx < 0) throw new Error('draft data has no pick / pick_number column')
      this.need = Math.max(this.pickIdx, this.numIdx) + 1
      return
    }
    // Only the first fields are needed: stop splitting there (the rest is the whole pack).
    const f = splitCsv(line, this.need)
    const name = f[this.pickIdx]
    const n = Number(f[this.numIdx])
    if (!name || !Number.isFinite(n)) return
    const s = this.stat.get(name) ?? { n: 0, sum: 0 }
    s.n++
    s.sum += n + 1 // 17Lands counts picks from 0
    this.stat.set(name, s)
  }

  result(minPicks = 100): Record<string, CardRating> {
    const out: Record<string, CardRating> = {}
    for (const [name, s] of this.stat) if (s.n >= minPicks) out[name] = { ata: Math.round((s.sum / s.n) * 100) / 100, picks: s.n }
    return out
  }
}

const round = (x: number) => Math.round(x * 10000) / 10000

/** Joins game and draft results into one card table. */
export function mergeRatings(games: Record<string, CardRating>, picks: Record<string, CardRating>): Record<string, CardRating> {
  const out: Record<string, CardRating> = {}
  for (const name of new Set([...Object.keys(games), ...Object.keys(picks)])) out[name] = { ...games[name], ...picks[name] }
  return out
}
