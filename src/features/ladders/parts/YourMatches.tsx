import type { Ladder } from '../../../core/models'
import { involves, matchTime, overLimit } from '../../../core/ladders/rules'
import { matchLabel } from './matchLabel'
import { YOU_ID } from '../../../core/services/ladderService'

const DAY = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

// TODO(step 4, results): confirm / different result / raise to mods on each match here (Results part actions).
export function YourMatches({ ladder }: { ladder: Ladder }) {
  const name = (id: string) => ladder.players.find((p) => p.id === id)?.name ?? id
  const over = overLimit(ladder, ladder.matches)
  const yours = ladder.matches.filter((m) => involves(m, YOU_ID))
  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Your matches</h2>
      <ul className="lmatches">
        {yours.map((m) => {
          const label = matchLabel(m, over, name)
          return <YourMatch key={m.id} label={`${name(m.reporterId)} vs ${name(m.opponentId)}`} won={m.winnerId === YOU_ID} when={`${label ? `${label} · ` : ''}${DAY.format(new Date(matchTime(m)))}`} />
        })}
      </ul>
    </div>
  )
}

function YourMatch({ label, won, when }: { label: string; won: boolean; when: string }) {
  return (
    <li className="lmatch">
      <div className="lmatch__top"><span className={`res res--${won ? 'w' : 'l'}`}>{won ? 'Win' : 'Loss'}</span><span>{label}</span><span className="muted">{when}</span></div>
    </li>
  )
}
