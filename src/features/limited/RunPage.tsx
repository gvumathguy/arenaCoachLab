import { CardName } from '../../components/CardName'
import { PageHeader } from '../../components/PageHeader'
import { deckWash } from '../../core/mana'
import { Link, Navigate, useParams } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { RecentMatches } from '../decks/RecentMatches'
import { colorLabel } from '../../core/mana'
import { gamesOfRun, runSlots } from '../../core/limited/runs'
import type { LimitedRun } from '../../core/models'
import { useMatches, useServices } from '../../core/services/appServices'
import { deckSize } from '../../core/stats'
import '../formats.css'
import '../decks/decks.css'

export function RunPage() {
  const { runId = '' } = useParams()
  const { decks } = useServices()
  const matches = useMatches()
  const run = decks.getRun(runId)
  // Gone after a change of data (demo ↔ your own): back to the runs.
  if (!run) return <Navigate to="/app/limited" replace />
  // The deck can be missing (a game saved without its list): the run still shows, without the deck panel.
  const deck = decks.getDeck(run.deckId)
  const games = gamesOfRun(run, matches)
  const count = (...types: string[]) => (deck?.cards ?? []).filter((c) => types.includes(c.type)).reduce((n, c) => n + c.count, 0)
  const how = run.active ? 'This run is still going.' : run.gems != null ? `Finished with ${run.gems.toLocaleString('en')} gems.` : run.status === 'dropped' ? 'Ended early: a new entry of the event started before it finished.' : 'Finished.'
  return (
    <section className="container fmt">
      <Link className="matchp__back" to="/app/limited"><span aria-hidden="true">←</span> Limited</Link>
      <PageHeader title={<>{run.wins}–{run.losses}{run.active ? ' so far' : ''}</>} sub={<>{run.kind} · {run.setName}</>} lede={<>{how}{deck ? ` Deck: ${deck.name}.` : ''}</>} wash={deckWash(deck?.colors ?? [])}>
        <RunTrack run={run} />
      </PageHeader>
      <div className={deck ? 'fmt-two' : undefined}>
        {deck && (
          <div className="panel-card">
            <h2 className="panel-card__h">Deck profile</h2>
            <p className="fcard__meta" style={{ marginBottom: 12 }}><ManaPips colors={deck.colors} size={16} /> {colorLabel(deck.colors)} · {deckSize(deck) || 40} cards</p>
            <dl className="profile">
              <div><dt>Creatures</dt><dd className="num">{count('creature')}</dd></div>
              <div><dt>Spells</dt><dd className="num">{count('spell', 'other')}</dd></div>
              <div><dt>Lands</dt><dd className="num">{count('land')}</dd></div>
              <div><dt>Games</dt><dd className="num">{games.length}</dd></div>
            </dl>
          </div>
        )}
        <div className="panel-card">
          <h2 className="panel-card__h">Games</h2>
          <RecentMatches matches={games} label="Run games" />
        </div>
      </div>
      {run.picks.length > 0 && (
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
      )}
    </section>
  )
}

/** A run as its slots: wins toward seven and losses toward three, or three matches in a Bo3 event. */
function RunTrack({ run }: { run: LimitedRun }) {
  const { wins, losses } = run
  const slots = runSlots(run)
  const w = Math.max(slots.wins, wins)
  const l = Math.max(slots.losses, losses)
  return (
    <span className="run-track" aria-label={`${wins} wins of ${slots.wins}, ${losses} losses of ${slots.losses}`}>
      <span className="run-track__wins">{Array.from({ length: w }, (_, i) => <i key={i} className={i < wins ? 'is-on' : ''} />)}</span>
      <span className="run-track__losses">{Array.from({ length: l }, (_, i) => <i key={i} className={i < losses ? 'is-on' : ''} />)}</span>
    </span>
  )
}
