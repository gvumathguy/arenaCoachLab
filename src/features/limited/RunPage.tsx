import { CardName } from '../../components/CardName'
import { PageHeader } from '../../components/PageHeader'
import { deckWash } from '../../core/mana'
import { Link, useParams } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { RecentMatches } from '../decks/RecentMatches'
import { colorLabel } from '../../core/mana'
import { useMatches, useServices } from '../../core/services/appServices'
import '../formats.css'
import '../decks/decks.css'

export function RunPage() {
  const { runId = '' } = useParams()
  const { decks } = useServices()
  const matches = useMatches()
  const run = decks.getRun(runId)!
  const deck = decks.getDeck(run.deckId)!
  const games = matches.filter((m) => m.runId === run.id).sort((a, b) => a.playedAt.localeCompare(b.playedAt))
  const creatures = deck.cards.filter((c) => c.type === 'creature').reduce((n, c) => n + c.count, 0)
  const spells = deck.cards.filter((c) => c.type === 'spell' || c.type === 'other').reduce((n, c) => n + c.count, 0)
  const lands = deck.cards.filter((c) => c.type === 'land').reduce((n, c) => n + c.count, 0)
  return (
    <section className="container fmt">
      <Link className="matchp__back" to="/app/limited"><span aria-hidden="true">←</span> Limited</Link>
      <PageHeader title={<>{run.wins}–{run.losses}{run.active ? ' so far' : ''}</>} sub={<>{run.kind} · {run.setName}</>} lede={<>{run.active ? 'This run is still going.' : `Finished with ${run.gems.toLocaleString('en')} gems.`} Deck: {deck.name}.</>} wash={deckWash(deck.colors)}>
        <RunTrack wins={run.wins} losses={run.losses} />
      </PageHeader>
      <div className="fmt-two">
        <div className="panel-card">
          <h2 className="panel-card__h">Deck profile</h2>
          <p className="fcard__meta" style={{ marginBottom: 12 }}><ManaPips colors={deck.colors} size={16} /> {colorLabel(deck.colors)} · 40 cards</p>
          <dl className="profile">
            <div><dt>Creatures</dt><dd className="num">{creatures}</dd></div>
            <div><dt>Spells</dt><dd className="num">{spells}</dd></div>
            <div><dt>Lands</dt><dd className="num">{lands}</dd></div>
            <div><dt>Games</dt><dd className="num">{games.length}</dd></div>
          </dl>
        </div>
        <div className="panel-card">
          <h2 className="panel-card__h">Games</h2>
          <RecentMatches matches={games} label="Run games" />
        </div>
      </div>
      <div className="panel-card">
        <h2 className="panel-card__h">Picks</h2>
        <div className="packs">
          {([1, 2, 3] as const).map((p) => (
            <div key={p} className="pack">
              <h3>Pack {p}</h3>
              <ol aria-label={`Pack ${p} picks`}>
                {run.picks.filter((x) => x.pack === p).map((x) => (
                  <li key={x.pick}><span className="pack__n num">P{x.pick}</span><span className={`dot dot--${x.colors[0] ?? 'C'}`} aria-label={x.colors[0] ?? 'Colorless'} /><span><CardName name={x.card} /></span></li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/** A run as its slots: wins toward seven, losses toward three (the Premier Draft limits). */
function RunTrack({ wins, losses }: { wins: number; losses: number }) {
  const w = Math.max(7, wins)
  const l = Math.max(3, losses)
  return (
    <span className="run-track" aria-label={`${wins} wins of 7, ${losses} losses of 3`}>
      <span className="run-track__wins">{Array.from({ length: w }, (_, i) => <i key={i} className={i < wins ? 'is-on' : ''} />)}</span>
      <span className="run-track__losses">{Array.from({ length: l }, (_, i) => <i key={i} className={i < losses ? 'is-on' : ''} />)}</span>
    </span>
  )
}
