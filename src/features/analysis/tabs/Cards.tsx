import { CardName } from '../../../components/CardName'
import { bestCard, cardStats, MIN_DRAWS, MIN_DRAWS_PICK, troubleCard } from '../../../core/analysis/cards'
import { flagRate, MIN, pickFlags, rateStrength, whyLine } from '../../../core/analysis/highlight'
import type { MatchResult } from '../../../core/models'
import { Kpis, pct, Rate, Section, Table } from '../parts'

export function Cards({ games }: { games: MatchResult[] }) {
  const stats = cardStats(games)
  // Best and trouble are picked only among cards drawn in 20+ games; the tile is flagged only when the card passes the rule.
  const best = bestCard(games)
  const trouble = troubleCard(games)
  const bestFlag = best && flagRate(best.wins, best.drawn, MIN.card) === 'standout' ? 'standout' : null
  const troubleFlag = trouble && trouble !== best && flagRate(trouble.wins, trouble.drawn, MIN.card) === 'weak' ? 'weak' : null
  const shown = stats.slice(0, 40)
  // The table: one standout and one needs work at most, as chips in their rows.
  const rows = pickFlags(shown, (c) => flagRate(c.wins, c.drawn, MIN.card), (c) => rateStrength(c.wins, c.drawn))
  return (
    <>
      <Kpis items={[
        { lbl: 'Best card', val: best?.card ?? '—', sub: best ? `${pct(best.winRateWhenDrawn)} when drawn · ${best.drawn} games` : `needs ${MIN_DRAWS_PICK} games drawn`,
          flag: bestFlag, why: best ? whyLine(bestFlag, best.wins, best.drawn, 'games drawn') : '' },
        { lbl: 'Trouble card', val: trouble?.card ?? '—', sub: trouble ? `${pct(trouble.winRateWhenDrawn)} when drawn · ${trouble.drawn} games` : `needs ${MIN_DRAWS_PICK} games drawn`,
          flag: troubleFlag, why: trouble ? whyLine(troubleFlag, trouble.wins, trouble.drawn, 'games drawn') : '' },
        { lbl: 'Cards seen', val: stats.length, sub: 'distinct cards drawn' },
      ]} />
      <Section title="Cards you draw" sub={`Win rate in games where you drew the card. Small samples (under ${MIN_DRAWS} draws) read loosely; a card is flagged from ${MIN.card} games drawn.`}>
        <Table label="Cards you draw" head={['Card', 'Games drawn', 'Win % when drawn']}
          rows={shown.map((c) => {
            const flag = rows.get(c) ?? null
            return [<CardName name={c.card} />, <span className="num">{c.drawn}</span>, <Rate r={c.winRateWhenDrawn} flag={flag} why={whyLine(flag, c.wins, c.drawn, 'games drawn')} />]
          })} />
      </Section>
    </>
  )
}
