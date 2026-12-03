import { useEffect } from 'react'
import { CardName } from '../../components/CardName'
import { pct, trackerView } from '../../core/draft/deckTracker'
import type { MatchGameState } from '../../core/log/matchLog'
import { PLAN_NAMES } from '../../core/billing/products'
import { useCards, usePlan, useServices, useSettings } from '../../core/services/appServices'
import { PopColours } from './popout/PopParts'
import './tracker.css'

/**
 * The deck tracker for one game (live: `_trackerHtml`): cards left in your
 * library, lands and spells left, and every card of your deck with the copies
 * left and the chance to draw it. Your own list and your own cards only.
 * `names`: 'link' on the page (the name opens the card); 'plain' in the
 * pop-up, where a card preview would open in the Lab's tab, not the window.
 * `free`: the player has no overlay plan, so this is the event's free game.
 */
export function GameTracker({ game, names = 'plain', free = false }: { game: MatchGameState; names?: 'plain' | 'link'; free?: boolean }) {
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
      {free && <p className="trk-note trk-free">{FREE_TRACKER_NOTE}</p>}
      <p className="trk-left"><b>{v.left}</b> of {v.deckSize} cards left</p>
      <div className="trk-kinds">
        <span>Lands <b>{v.lands}</b></span>
        <div className="trk-bar" aria-hidden="true"><i style={{ width: `${Math.round(share * 100)}%` }} /></div>
        <span>Spells <b>{v.spells}</b></span>
      </div>
      <p className="trk-land">Land next draw <b>{pct(v.landOdds, v.approximate)}</b> · within {v.draws} draws <b>{pct(v.landWithin, v.approximate)}</b></p>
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
                <td>{r.left ? pct(r.odds, v.approximate) : '–'}</td>
                <td>{r.left ? pct(r.within, v.approximate) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {v.over && <p className="trk-note">Game over. The count starts again when the next game begins.</p>}
      {v.approximate && <p className="trk-note">{approximateNote(game.unaccounted)}</p>}
      <p className="trk-note">Odds assume a shuffled library: after a scry or a tutor you know more than this does.</p>
    </section>
  )
}

/** Why the odds carry a "~": the cards counted as left don't add up to Arena's library count. */
function approximateNote(unaccounted: number): string {
  if (unaccounted > 0) return `~ Odds are approximate: ${unaccounted} ${unaccounted === 1 ? 'card of yours is' : 'cards of yours are'} unaccounted for (out of your library where the log doesn’t show which).`
  return '~ Odds are approximate: your cards in play don’t add up to your list (a copy or another face of a card).'
}

/** A game of the event joined after its start: why there is no tracker. */
export const GAME_UNKNOWN = {
  title: 'Can’t track this game',
  body: 'Its start, with your deck list, is too far back in Arena’s log. Join the game from the start to track it; your next game will be tracked.',
} as const

/** Said on the free game's tracker, so the next game not being tracked is no surprise. */
export const FREE_TRACKER_NOTE = `Free: the tracker covers the first game of each event. ${PLAN_NAMES.pro} tracks every game.`

/** "Game 2", "Game 2 · over": the header line above the tracker. */
export const gameLabel = (g: MatchGameState) => `Game ${g.gameNumber}${g.over ? ' · over' : ''}`

/** Said before the first match when the tracker is off (or not in the plan), so the window closing is no surprise. */
export const CLOSES_AT_MATCH = 'This window closes when your first match starts.'

/**
 * After Complete (or between the event's matches): what happens next, by the switch and the plan.
 * `freeUsed`: no overlay plan, and this event's free tracked game is behind them.
 */
export function waitingForGameNote(tracks: boolean, freeUsed = false): string {
  if (tracks) return 'The deck tracker starts as soon as a game of this event begins. This window fades away when you go back to Arena’s home screen.'
  if (freeUsed) return `Good luck. Free tracks the first game of each event; ${PLAN_NAMES.pro} tracks every game. This window closes when your next game starts.`
  return `Good luck. ${CLOSES_AT_MATCH}`
}

/**
 * The switch is on and a game of the event will be tracked: every game with the overlay
 * plan, the event's first game without it (`freeUsed`: that game has started).
 */
export function useTracksGames(freeUsed: boolean): boolean {
  const keep = useSettings().keepTracker === true
  const entitled = usePlan().has('limited_overlay')
  return keep && (entitled || !freeUsed)
}

/**
 * "Keep the deck tracker during games" (live: the switch on the Overlay page, overlay plan only).
 * Shown to everyone: without the plan it covers the event's first game (the free taste).
 * On the Overlay page and in Settings.
 */
export function KeepTrackerSwitch() {
  const { settings } = useServices()
  const on = useSettings().keepTracker === true
  const free = !usePlan().has('limited_overlay')
  const what = on
    ? free
      ? 'free: the first game of each event, with cards left in your library and draw odds'
      : 'the overlay stays through your Limited games: cards left in your library and draw odds'
    : free
      ? 'free: the first game of each event; off: the overlay fades away when your first match starts'
      : 'off: the overlay fades away when your first match starts'
  return (
    <label className="settings__check">
      <input type="checkbox" checked={on} onChange={(e) => settings.set({ keepTracker: e.target.checked })} />
      <span>
        Keep the deck tracker during games{' '}
        <span className="muted">({what})</span>
      </span>
    </label>
  )
}
