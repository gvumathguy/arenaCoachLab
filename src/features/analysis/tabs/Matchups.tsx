import { matchups } from '../../../core/analysis/matchups'
import { summary } from '../../../core/analysis/summary'
import type { MatchResult } from '../../../core/models'
import { Kpis, pct, Rate, Section, Table } from '../parts'

export function Matchups({ games }: { games: MatchResult[] }) {
  const m = matchups(games)
  const enough = m.filter((x) => x.games >= 5)
  const best = [...enough].sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0))[0]
  const worst = [...enough].sort((a, b) => (a.winRate ?? 1) - (b.winRate ?? 1))[0]
  const s = summary(games)
  return (
    <>
      <Kpis items={[
        { lbl: 'Deck types faced', val: m.length, sub: `${s.matches} matches` },
        { lbl: 'Best matchup', val: best?.archetype ?? '—', sub: best ? pct(best.winRate) : 'needs 5 games' },
        { lbl: 'Worst matchup', val: worst?.archetype ?? '—', sub: worst ? pct(worst.winRate) : 'needs 5 games' },
        { lbl: 'After sideboard', val: pct(s.postBoard), sub: `game 1: ${pct(s.game1)}` },
      ]} />
      <Section title="Decks you face" sub={m[0] ? `${m[0].archetype} is your most common opponent: ${m[0].games} games.` : undefined}>
        <Table label="Matchups" head={['Deck type', 'Games', 'Win %', 'Match win %', 'After sideboard']}
          rows={m.map((x) => [x.archetype, <span className="num">{x.games}</span>, <Rate r={x.winRate} />, <Rate r={x.matchWinRate} />, <span className="num">{pct(x.postBoard)}</span>])} />
      </Section>
    </>
  )
}
