import type { MatchResult } from '../models'
import { opponentLabel } from './formatProfile'

export interface SideboardPlan { opp: string; swap: string; n: number; rate: number }

/** The most common swap after game 1 against each opponent, and how it went. */
export function sideboardPlans(games: readonly MatchResult[]): SideboardPlan[] {
  const by = new Map<string, Map<string, { n: number; won: number }>>()
  for (const g of games) {
    if (!g.postBoard || !g.sideboard) continue
    const key = `+${g.sideboard.in.join(', +')} / −${g.sideboard.out.join(', −')}`
    const opp = opponentLabel(g)
    const m = by.get(opp) ?? new Map<string, { n: number; won: number }>()
    const cur = m.get(key) ?? { n: 0, won: 0 }
    m.set(key, { n: cur.n + 1, won: cur.won + (g.won ? 1 : 0) })
    by.set(opp, m)
  }
  return [...by.entries()].map(([opp, m]) => {
    const [swap, v] = [...m.entries()].sort((a, b) => b[1].n - a[1].n)[0]
    return { opp, swap, n: v.n, rate: v.won / v.n }
  }).sort((a, b) => b.n - a.n)
}
