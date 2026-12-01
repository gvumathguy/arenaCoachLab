import { matchups } from '../../../core/analysis/matchups'
import { summary } from '../../../core/analysis/summary'
import type { MatchResult } from '../../../core/models'
import { pct, Rate, Section, Table } from '../parts'

/** Most common swaps after game 1, by opponent. */
function plans(games: MatchResult[]) {
  const by = new Map<string, Map<string, { n: number; won: number }>>()
  for (const g of games) {
    if (!g.postBoard || !g.sideboard) continue
    const key = `+${g.sideboard.in.join(', +')} / −${g.sideboard.out.join(', −')}`
    const m = by.get(g.opponentArchetype ?? '—') ?? new Map()
    const cur = m.get(key) ?? { n: 0, won: 0 }
    m.set(key, { n: cur.n + 1, won: cur.won + (g.won ? 1 : 0) })
    by.set(g.opponentArchetype ?? '—', m)
  }
  return [...by.entries()].map(([opp, m]) => {
    const [swap, v] = [...m.entries()].sort((a, b) => b[1].n - a[1].n)[0]
    return { opp, swap, n: v.n, rate: v.won / v.n }
  }).sort((a, b) => b.n - a.n)
}

export function Sideboard({ games }: { games: MatchResult[] }) {
  const bo3 = games.filter((g) => g.bo === 'Bo3')
  const rows = matchups(bo3).map((m) => {
    const gs = bo3.filter((g) => g.opponentArchetype === m.archetype)
    const s = summary(gs)
    return { m, g1: s.game1, post: s.postBoard, n1: gs.filter((g) => g.gameNo === 1).length, n2: gs.filter((g) => g.postBoard).length }
  })
  const p = plans(bo3)
  return (
    <>
      <Section title="Did sideboarding help?" sub="Bo3 only: game 1 against games 2 and 3, by opponent.">
        {rows.length === 0 ? <p className="a-sec__sub">No Bo3 matches in these filters.</p> : (
          <Table label="Did sideboarding help" head={['Deck type', 'Game 1s', 'Game 1 %', 'After', 'After %', 'Change']}
            rows={rows.map((r) => [r.m.archetype, <span className="num">{r.n1}</span>, <Rate r={r.g1} />, <span className="num">{r.n2}</span>, <Rate r={r.post} />,
              <span className="num">{r.g1 == null || r.post == null ? '—' : `${r.post - r.g1 >= 0 ? '+' : '−'}${Math.abs(Math.round((r.post - r.g1) * 100))} pts`}</span>])} />
        )}
      </Section>
      <Section title="Sideboard plans" sub="Your most common swap against each deck, and how it went.">
        {p.length === 0 ? <p className="a-sec__sub">No post-board games in these filters.</p> : (
          <Table label="Sideboard plans" head={['Against', 'Swap', 'Games', 'Win %']} rows={p.map((x) => [x.opp, x.swap, <span className="num">{x.n}</span>, <span className="num">{pct(x.rate)}</span>])} />
        )}
      </Section>
    </>
  )
}
