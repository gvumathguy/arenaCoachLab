import { useState } from 'react'
import { Link } from 'react-router'
import type { Deck, MatchResult } from '../../../core/models'
import { OpponentName } from '../../../components/OpponentName'
import { opponentLabel } from '../../../core/analysis/formatProfile'
import { letter } from '../../../core/analysis/util'
import { sanitize } from '../../../core/coachQuota'
import { Section, Table } from '../parts'

const DAY = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const RESULT = { W: 'Win', L: 'Loss', D: 'Draw' } as const

export function Games({ games, decks }: { games: MatchResult[]; decks: Deck[] }) {
  const [all, setAll] = useState(false)
  const sorted = [...games].sort((a, b) => b.playedAt.localeCompare(a.playedAt))
  const shown = all ? sorted : sorted.slice(0, 50)
  const name = (id: string) => decks.find((d) => d.id === id)?.name ?? id
  return (
    <Section title="Every game" sub={`${games.length} games, newest first. Open one for its turn-by-turn view.`}>
      {/* One real link per row, in its first cell, stretched over the row by CSS (.a-rowlink). */}
      <Table label="Every game" rowClass="a-rowlink" head={['Date', 'Deck', 'Opponent', 'Match', 'Result', 'Turns', 'Length']}
        rows={shown.map((g) => {
          const day = DAY.format(new Date(g.playedAt))
          const l = letter(g)
          const opp = opponentLabel(g)
          // Who it was, without Arena's #number: so a player can find a specific opponent.
          const who = g.opponentName ? sanitize(g.opponentName.split('#')[0], 40).trim() : ''
          return [
            <Link to={`/app/matches/${g.matchId ?? g.id}?game=${g.gameNo ?? 1}`} className="a-rowlink__a num"
              aria-label={`${day}: ${RESULT[l]} vs ${opp}${g.bo === 'Bo3' ? `, game ${g.gameNo ?? 1}` : ''}`}>{day}</Link>,
            name(g.deckId),
            <span className="a-opp"><span className="a-opp__deck"><OpponentName name={opp} type={g.opponentDeckType} /></span>{who && <span className="a-opp__who">{who}</span>}</span>,
            g.bo === 'Bo3' ? `Bo3 · game ${g.gameNo}` : 'Bo1',
            <span className={`res res--${l.toLowerCase()}`}>{RESULT[l]}</span>,
            <span className="num">{g.turns || '—'}</span>,
            <span className="num">{g.minutes == null ? '—' : `${g.minutes} min`}</span>,
          ]
        })} />
      {!all && sorted.length > 50 && <button type="button" className="chip chip--sm a-more" onClick={() => setAll(true)}>Show all {sorted.length}</button>}
    </Section>
  )
}
