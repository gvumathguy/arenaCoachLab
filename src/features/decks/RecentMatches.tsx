import { Link } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { archetypeName, opponentLabel } from '../../core/analysis/formatProfile'
import type { MatchResult } from '../../core/models'

const day = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

export function RecentMatches({ matches, label = 'Recent games' }: { matches: MatchResult[]; label?: string }) {
  return (
    <ol className="games" aria-label={label}>
      {matches.map((m) => (
        <li key={m.id}>
          <Link to={`/app/matches/${m.matchId ?? m.id}`} className="games__row">
            <span className={`games__res ${m.won ? 'is-win' : m.draw ? 'is-draw' : 'is-loss'}`}>{m.won ? 'W' : m.draw ? 'D' : 'L'}</span>
            <span className="games__vs">vs {m.opponentColors.length ? <ManaPips colors={m.opponentColors} size={16} /> : m.opponentName ?? 'opponent'}</span>
            <span className="games__meta">{m.opponentColors.length || m.opponentArchetype ? `${opponentLabel(m)}${archetypeName(m) ? ` · ${m.opponentDeckType}` : ''}` : m.eventName ?? (m.onPlay == null ? '' : m.onPlay ? 'On the play' : 'On the draw')}{m.turns ? ` · turn ${m.turns}` : m.gameWins != null && m.bo === 'Bo3' ? ` · ${m.gameWins}–${m.gameLosses}` : ''}</span>
            <time className="games__date" dateTime={m.playedAt}>{day.format(new Date(m.playedAt))}</time>
          </Link>
        </li>
      ))}
    </ol>
  )
}
