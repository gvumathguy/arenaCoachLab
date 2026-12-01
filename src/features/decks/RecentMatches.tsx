import { ManaPips } from '../../components/ManaPips'
import type { MatchResult } from '../../core/models'

const day = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

export function RecentMatches({ matches }: { matches: MatchResult[] }) {
  return (
    <ol className="games">
      {matches.map((m) => (
        <li key={m.id} className="games__row">
          <span className={`games__res ${m.won ? 'is-win' : 'is-loss'}`}>{m.won ? 'W' : 'L'}</span>
          <span className="games__vs">vs <ManaPips colors={m.opponentColors} size={16} /></span>
          <span className="games__meta">{m.onPlay ? 'On the play' : 'On the draw'} · turn {m.turns}</span>
          <time className="games__date" dateTime={m.playedAt}>{day.format(new Date(m.playedAt))}</time>
        </li>
      ))}
    </ol>
  )
}
