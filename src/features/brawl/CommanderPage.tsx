import { Link, useParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { deckWash } from '../../core/mana'
import { ManaPips } from '../../components/ManaPips'
import { bestCard } from '../../core/analysis/cards'
import { summary } from '../../core/analysis/summary'
import { colorLabel } from '../../core/mana'
import { useMatches, useServices } from '../../core/services/appServices'
import { formatPercent, recent } from '../../core/stats'
import { RecentMatches } from '../decks/RecentMatches'
import '../formats.css'
import '../decks/decks.css'

export function CommanderPage() {
  const { commanderId = '' } = useParams()
  const { decks } = useServices()
  const matches = useMatches()
  const c = decks.getCommander(commanderId)!
  const deck = decks.getDeck(c.deckId)!
  const games = matches.filter((m) => m.deckId === deck.id)
  const s = summary(games)
  const best = bestCard(games)
  return (
    <section className="container fmt">
      <Link className="matchp__back" to="/app/brawl"><span aria-hidden="true">←</span> Brawl</Link>
      <PageHeader title={c.name} sub={<><ManaPips colors={c.colors} size={14} /> {colorLabel(c.colors)} · 100 cards</>} wash={deckWash(c.colors)} />
      <div className="panel-card">
        <dl className="profile" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
          <div><dt>Games</dt><dd className="num">{s.games}</dd></div>
          <div><dt>Win rate</dt><dd className="num">{formatPercent(s.gameWinRate)}</dd></div>
          <div><dt>Average game</dt><dd className="num">{s.avgTurns == null ? '—' : `${s.avgTurns.toFixed(1)} turns`}</dd></div>
          <div><dt>Best card</dt><dd>{best?.card ?? '—'}</dd></div>
        </dl>
      </div>
      <div className="panel-card">
        <h2 className="panel-card__h">Recent games</h2>
        <RecentMatches matches={recent(games, 12)} />
      </div>
    </section>
  )
}
