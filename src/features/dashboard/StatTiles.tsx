import { AnimatedNumber } from '../../components/AnimatedNumber'
import type { MatchResult } from '../../core/models'
import { matchCount, record, winRate } from '../../core/stats'
import { flagClass, HighlightChip } from '../../components/Highlight'
import { flagRate, MIN, whyLine } from '../../core/analysis/highlight'

/** `scope`: what the games are ("all formats", or the Formats filter's pick). */
export function StatTiles({ matches, scope = 'all formats' }: { matches: MatchResult[]; scope?: string }) {
  const r = record(matches)
  const rate = winRate(matches) ?? 0
  // The overall match win rate: flagged only over 50 decided matches, by the stat-highlight rule.
  const decided = r.wins + r.losses
  const flag = flagRate(r.wins, decided, MIN.overall)
  return (
    <dl className="tiles">
      <div className="tile">
        <dt>Matches tracked</dt>
        <dd className="tile__num num" data-testid="stat-matches"><AnimatedNumber value={matchCount(r)} /></dd>
        <dd className="tile__note" data-testid="stat-games">{matches.length} {matches.length === 1 ? 'game' : 'games'} · {scope}</dd>
      </div>
      <div className="tile">
        <dt>Record</dt>
        <dd className="tile__num num" data-testid="stat-record">
          <span className="is-win"><AnimatedNumber value={r.wins} /></span><span className="tile__sep">–</span><span className="is-loss"><AnimatedNumber value={r.losses} /></span>
          {r.draws > 0 && <><span className="tile__sep">–</span><span className="is-draw"><AnimatedNumber value={r.draws} /></span></>}
        </dd>
        <dd className="tile__note">{r.draws > 0 ? 'Match wins – losses – draws' : 'Match wins – losses'}</dd>
      </div>
      <div className={`tile tile--rate ${flagClass(flag)}`}>
        <dt>Win rate</dt>
        <dd className="tile__num num hl-num" data-testid="stat-rate"><AnimatedNumber value={rate * 100} format={(n) => `${Math.round(n)}%`} /></dd>
        {/* Petrol fill; the notch marks 50%. */}
        <span className="tile__meter" aria-hidden="true"><i style={{ transform: `scaleX(${rate})` }} /></span>
        {flag && <dd className="tile__flag"><HighlightChip flag={flag} why={whyLine(flag, r.wins, decided, 'matches')} /></dd>}
      </div>
    </dl>
  )
}
