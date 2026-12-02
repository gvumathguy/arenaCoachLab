import type { MatchResult } from '../models'
import { rate, won } from './util'

export interface Hands {
  byLands: { lands: number; games: number; winRate: number | null }[]
  /** onPlay null = play and draw together. Kept 5 holds every keep of five or fewer. */
  byKept: { kept: 7 | 6 | 5; onPlay: boolean | null; games: number; winRate: number | null }[]
  screwFlood: { kind: 'normal' | 'screw' | 'flood' | 'both'; games: number; share: number; winRate: number | null }[]
}

export function hands(games: readonly MatchResult[]): Hands {
  // Only games with a kept hand: one conceded at the mulligan prompt has none (not "seven with no lands").
  const withHand = games.filter((g) => g.keptCards != null || g.landsInOpener != null)
  const lands = [...new Set(withHand.map((g) => g.landsInOpener ?? 0))].sort((a, b) => a - b)
  const byKept: Hands['byKept'] = []
  for (const kept of [7, 6, 5] as const) {
    const gs = withHand.filter((g) => Math.max(5, g.keptCards ?? 7) === kept)
    if (!gs.length) continue
    byKept.push({ kept, onPlay: null, games: gs.length, winRate: rate(gs, won) })
    for (const onPlay of [true, false]) {
      const side = gs.filter((g) => g.onPlay === onPlay)
      if (side.length) byKept.push({ kept, onPlay, games: side.length, winRate: rate(side, won) })
    }
  }
  return {
    byLands: lands.map((l) => { const gs = withHand.filter((g) => (g.landsInOpener ?? 0) === l); return { lands: l, games: gs.length, winRate: rate(gs, won) } }),
    byKept,
    screwFlood: (['normal', 'screw', 'flood', 'both'] as const).map((kind) => {
      const gs = games.filter((g) => (g.mana ?? 'normal') === kind)
      return { kind, games: gs.length, share: games.length ? gs.length / games.length : 0, winRate: rate(gs, won) }
    }),
  }
}
