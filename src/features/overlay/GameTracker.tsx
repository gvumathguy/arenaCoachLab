import { useEffect } from 'react'
import { CardName } from '../../components/CardName'
import { pct, trackerView } from '../../core/draft/deckTracker'
import type { MatchGameState } from '../../core/log/matchLog'
import { useCards, usePlan, useServices, useSettings } from '../../core/services/appServices'
import { PopColours } from './popout/PopParts'
import './tracker.css'

/**
 * The deck tracker for one game (live: `_trackerHtml`): cards left in your
 * library, lands and spells left, and every card of your deck with the copies
 * left and the chance to draw it. Your own list and your own cards only.
 * `names`: 'link' on the page (the name opens the card); 'plain' in the
 * pop-up, where a card preview would open in the Lab's tab, not the window.
 */
export function GameTracker({ game, names = 'plain' }: { game: MatchGameState; names?: 'plain' | 'link' }) {
  const cards = useCards()
  // Cards the bundled list doesn't know yet (the newest set): look them up so names show.
  const unknown = [...game.deck.keys()].filter((id) => !cards.byId(id)).join(',')
  useEffect(() => {
    if (unknown) void cards.resolve(unknown.split(',').map(Number))
  }, [unknown, cards])

  const v = trackerView(game, (id) => cards.byId(id))
  const share = v.lands + v.spells > 0 ? v.lands / (v.lands + v.spells) : 0
  return (
    <section className="trk" aria-label="Deck tracker">
      <p className="trk-left"><b>{v.left}</b> of {v.deckSize} cards left</p>
      <div className="trk-kinds">
        <span>Lands <b>{v.lands}</b></span>
        <div className="trk-bar" aria-hidden="true"><i style={{ width: `${Math.round(share * 100)}%` }} /></div>
        <span>Spells <b>{v.spells}</b></span>
      </div>
      <p className="trk-land">Land next draw <b>{pct(v.landOdds)}</b> · within {v.draws} draws <b>{pct(v.landWithin)}</b></p>
      <div className="trk-scroll">
        <table className="trk-table">
          <thead>
            <tr>
              <th scope="col">Left</th>
              <th scope="col">Card</th>
              <th scope="col" title="The chance your next draw is this card"><span className="visually-hidden">Chance on the </span>Next<span className="visually-hidden"> draw</span></th>
              <th scope="col" title={`The chance of at least one copy within your next ${v.draws} draws`}><span className="visually-hidden">Chance with</span>In {v.draws}<span className="visually-hidden"> draws</span></th>
            </tr>
          </thead>
          <tbody>
            {v.rows.map((r) => (
              <tr key={r.name} className={r.left ? '' : 'trk-out'}>
                <td>{r.left}/{r.total}</td>
                <th scope="row">
                  <span className="trk-card">
                    {names === 'link' ? <CardName name={r.name} grpId={r.grpId} className="trk-name" /> : <span className="trk-name" title={r.name}>{r.name}</span>}
                    {!r.land && <PopColours colours={r.colors} />}
                  </span>
                </th>
                <td>{r.left ? pct(r.odds) : '–'}</td>
                <td>{r.left ? pct(r.within) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {v.over && <p className="trk-note">Game over. The count starts again when the next game begins.</p>}
    </section>
  )
}

/** "Game 2", "Game 2 · over": the header line above the tracker. */
export const gameLabel = (g: MatchGameState) => `Game ${g.gameNumber}${g.over ? ' · over' : ''}`

/** After Complete (or between the event's matches): what happens next, by the switch and the plan. */
export function waitingForGameNote(tracks: boolean): string {
  return tracks
    ? 'The deck tracker starts as soon as a game of this event begins. This window fades away when you go back to Arena’s home screen.'
    : 'Good luck. This window fades away when your first match starts.'
}

/** The switch is on and the plan includes the overlay: the event's games are tracked. */
export function useTracksGames(): boolean {
  const keep = useSettings().keepTracker === true
  return usePlan().has('limited_overlay') && keep
}

/**
 * "Keep the deck tracker during games" (live: the switch on the Overlay page).
 * Only with the overlay plan, as in the live app; on the Overlay page and in Settings.
 */
export function KeepTrackerSwitch() {
  const { settings } = useServices()
  const on = useSettings().keepTracker === true
  if (!usePlan().has('limited_overlay')) return null
  return (
    <label className="settings__check">
      <input type="checkbox" checked={on} onChange={(e) => settings.set({ keepTracker: e.target.checked })} />
      <span>
        Keep the deck tracker during games{' '}
        <span className="muted">({on ? 'the overlay stays through your Limited games: cards left in your library and draw odds' : 'off: the overlay fades away when your first match starts'})</span>
      </span>
    </label>
  )
}
