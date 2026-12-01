import { AnimatedNumber } from '../../components/AnimatedNumber'
import type { MatchResult } from '../../core/models'
import { record, winRate } from '../../core/stats'

export function StatTiles({ matches }: { matches: MatchResult[] }) {
  const r = record(matches)
  const rate = winRate(matches) ?? 0
  return (
    <dl className="tiles">
      <div className="tile">
        <dt>Games tracked</dt>
        <dd className="tile__num num" data-testid="stat-games"><AnimatedNumber value={matches.length} /></dd>
        <dd className="tile__note">All formats</dd>
      </div>
      <div className="tile">
        <dt>Record</dt>
        <dd className="tile__num num" data-testid="stat-record">
          <span className="is-win"><AnimatedNumber value={r.wins} /></span><span className="tile__sep">–</span><span className="is-loss"><AnimatedNumber value={r.losses} /></span>
        </dd>
        <dd className="tile__note">Wins – losses</dd>
      </div>
      <div className="tile tile--rate">
        <dt>Win rate</dt>
        <dd className="tile__num num" data-testid="stat-rate"><AnimatedNumber value={rate * 100} format={(n) => `${Math.round(n)}%`} /></dd>
        {/* Petrol fill; the notch marks 50%. */}
        <span className="tile__meter" aria-hidden="true"><i style={{ transform: `scaleX(${rate})` }} /></span>
      </div>
    </dl>
  )
}
