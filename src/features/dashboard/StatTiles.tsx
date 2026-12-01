import { AnimatedNumber } from '../../components/AnimatedNumber'
import type { MatchResult } from '../../core/models'
import { record, winRate } from '../../core/stats'

export function StatTiles({ matches }: { matches: MatchResult[] }) {
  const r = record(matches)
  const rate = winRate(matches) ?? 0
  return (
    <dl className="tiles">
      <div className="tile">
        <dt>Games this month</dt>
        <dd className="tile__num num" data-testid="stat-games"><AnimatedNumber value={matches.length} /></dd>
      </div>
      <div className="tile">
        <dt>Record</dt>
        <dd className="tile__num num" data-testid="stat-record">
          <AnimatedNumber value={r.wins} />–<AnimatedNumber value={r.losses} />
        </dd>
      </div>
      <div className="tile tile--rate">
        <dt>Win rate</dt>
        <dd className="tile__num num" data-testid="stat-rate"><AnimatedNumber value={rate * 100} format={(n) => `${Math.round(n)}%`} /></dd>
        <span className="tile__meter" aria-hidden="true"><i style={{ transform: `scaleX(${rate})` }} /></span>
      </div>
    </dl>
  )
}
