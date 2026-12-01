import { useState } from 'react'
import { Link } from 'react-router'
import type { Deck, MatchResult } from '../../../core/models'
import { Section, Table } from '../parts'

const DAY = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })

export function Games({ games, decks }: { games: MatchResult[]; decks: Deck[] }) {
  const [all, setAll] = useState(false)
  const sorted = [...games].sort((a, b) => b.playedAt.localeCompare(a.playedAt))
  const shown = all ? sorted : sorted.slice(0, 50)
  const name = (id: string) => decks.find((d) => d.id === id)?.name ?? id
  return (
    <Section title="Every game" sub={`${games.length} games, newest first. Open one for its turn-by-turn view.`}>
      <Table label="Every game" head={['Date', 'Deck', 'Opponent', 'Match', 'Result', 'Turns', 'Length']}
        rows={shown.map((g) => [
          <span className="num">{DAY.format(new Date(g.playedAt))}</span>,
          name(g.deckId),
          g.opponentArchetype ?? '—',
          g.bo === 'Bo3' ? `Bo3 · game ${g.gameNo}` : 'Bo1',
          <Link to={`/app/matches/${g.matchId ?? g.id}`} className={`res res--${g.won ? 'w' : 'l'}`}>{g.won ? 'Win' : 'Loss'}</Link>,
          <span className="num">{g.turns}</span>,
          <span className="num">{g.minutes == null ? '—' : `${g.minutes} min`}</span>,
        ])} />
      {!all && sorted.length > 50 && <button type="button" className="chip chip--sm a-more" onClick={() => setAll(true)}>Show all {sorted.length}</button>}
    </Section>
  )
}
