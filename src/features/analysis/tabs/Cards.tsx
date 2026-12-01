import { CardName } from '../../../components/CardName'
import { bestCard, cardStats, MIN_DRAWS, troubleCard } from '../../../core/analysis/cards'
import type { MatchResult } from '../../../core/models'
import { Kpis, pct, Rate, Section, Table } from '../parts'

export function Cards({ games }: { games: MatchResult[] }) {
  const stats = cardStats(games)
  const best = bestCard(games)
  const trouble = troubleCard(games)
  return (
    <>
      <Kpis items={[
        { lbl: 'Best card', val: best?.card ?? '—', sub: best ? `${pct(best.winRateWhenDrawn)} when drawn` : `needs ${MIN_DRAWS} draws` },
        { lbl: 'Trouble card', val: trouble?.card ?? '—', sub: trouble ? `${pct(trouble.winRateWhenDrawn)} when drawn` : `needs ${MIN_DRAWS} draws` },
        { lbl: 'Cards seen', val: stats.length, sub: 'distinct cards drawn' },
      ]} />
      <Section title="Cards you draw" sub={`Win rate in games where you drew the card. Small samples (under ${MIN_DRAWS} draws) read loosely.`}>
        <Table label="Cards you draw" head={['Card', 'Games drawn', 'Win % when drawn']}
          rows={stats.slice(0, 40).map((c) => [<CardName name={c.card} />, <span className="num">{c.drawn}</span>, <Rate r={c.winRateWhenDrawn} />])} />
      </Section>
    </>
  )
}
