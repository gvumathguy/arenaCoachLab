// What the overlay shows through a Limited event (live: overlay_controller.dart): the draft, the
// Complete step, the deck tracker in every game, and the fades (first match with the tracker off,
// Arena's home screen with it on).
import { describe, expect, it } from 'vitest'
import type { DraftState } from '../log/draftLog'
import type { MatchGameState } from '../log/matchLog'
import { OverlayFlow, type FlowInput } from './overlayFlow'

const EVENT = 'PremierDraft_TST_20260901'
const draft = (over: Partial<DraftState> = {}): DraftState => ({ sealed: false, event: EVENT, setCode: 'TST', pack: [1, 2], packNumber: 1, pickNumber: 1, picked: [], complete: false, ...over })
const done = draft({ complete: true, pack: [], picked: [1, 2, 3] })
const game = (over: Partial<MatchGameState> = {}): MatchGameState => {
  const deck = new Map([[1, 17], [2, 23]])
  return { matchId: 'm1', eventId: EVENT, gameNumber: 1, deck, remaining: deck, libraryCount: 33, deckSize: 40, left: 33, unaccounted: 0, over: false, ...over }
}
const input = (over: Partial<FlowInput> = {}): FlowInput => ({ draft: null, game: null, scene: null, caughtUp: true, missingStart: false, keepTracker: true, entitled: true, ...over })
/** A flow with the pop-up open. */
const opened = () => {
  const f = new OverlayFlow()
  f.windowOpened()
  return f
}

describe('OverlayFlow', () => {
  it('the draft, then Complete, then waiting for the next game', () => {
    const f = opened()
    f.step(input({ draft: draft() }))
    expect([f.stage, f.inEvent]).toEqual(['draft', true])
    f.step(input({ draft: done }))
    expect(f.stage).toBe('draft') // the suggested build, until Complete
    f.complete()
    expect(f.stage).toBe('waiting-game')
    // Arena's room event clears the draft view: still waiting, not "waiting for a draft".
    f.step(input({ draft: null }))
    expect(f.stage).toBe('waiting-game')
  })

  it('a new draft after Complete shows its packs again', () => {
    const f = opened()
    f.step(input({ draft: draft() }))
    f.step(input({ draft: done }))
    f.complete()
    f.step(input({ draft: draft({ event: 'QuickDraft_TST_2' }) }))
    expect(f.stage).toBe('draft')
    f.step(input({ draft: { ...done, event: 'QuickDraft_TST_2' } }))
    expect(f.stage).toBe('draft')
  })

  it('tracker on: every game of the event tracks, a finished game stays up, and Arena’s home screen fades the window', () => {
    const f = opened()
    f.step(input({ draft: draft(), scene: 'Draft' }))
    f.step(input({ draft: done, scene: 'DeckBuilder' }))
    // The first game starts without Complete pressed: straight to the tracker.
    f.step(input({ game: game(), scene: 'DeckBuilder' }))
    expect([f.stage, f.fading]).toEqual(['tracking', null])
    f.step(input({ game: game({ over: true }), scene: 'DeckBuilder' }))
    expect(f.stage).toBe('tracking')
    f.step(input({ game: game({ gameNumber: 2 }), scene: 'DeckBuilder' }))
    expect(f.stage).toBe('tracking')
    f.step(input({ game: game({ gameNumber: 2, over: true }), scene: 'EventLanding' }))
    expect([f.stage, f.fading, f.inEvent]).toEqual(['tracking', null, true])
    // The next match of the event.
    f.step(input({ game: game({ matchId: 'm2' }), scene: 'EventLanding' }))
    expect(f.stage).toBe('tracking')
    f.step(input({ game: game({ matchId: 'm2', over: true }), scene: 'Home' }))
    expect([f.fading, f.inEvent]).toEqual(['home', false])
    // What is on screen stays while it fades; once closed, the event is over.
    expect(f.stage).toBe('tracking')
    f.windowClosed()
    expect([f.stage, f.fading, f.canReopen]).toEqual(['draft', null, false])
  })

  it('tracker off: the window fades when the event’s first match starts; reopened during that match it tracks', () => {
    const f = opened()
    f.step(input({ draft: draft(), keepTracker: false }))
    f.step(input({ draft: done, keepTracker: false }))
    f.step(input({ game: game(), keepTracker: false }))
    expect([f.fading, f.stage]).toEqual(['match', 'draft'])
    f.windowClosed()
    expect([f.fading, f.stage, f.canReopen]).toEqual([null, 'draft', true])
    // Reopened: the player wants it now.
    f.windowOpened()
    f.step(input({ game: game(), keepTracker: false }))
    expect([f.stage, f.fading]).toEqual(['tracking', null])
    // Game 2 of the same match keeps tracking; the next match fades again.
    f.step(input({ game: game({ gameNumber: 2 }), keepTracker: false }))
    expect(f.stage).toBe('tracking')
    f.step(input({ game: game({ matchId: 'm2' }), keepTracker: false }))
    expect(f.fading).toBe('match')
  })

  it('tracker off and opened during a match: no fade, the tracker shows (once the log has been read)', () => {
    const f = new OverlayFlow()
    f.step(input({ game: game(), keepTracker: false }))
    expect(f.stage).toBe('draft') // no window, switch off: nothing changes on the page
    f.windowOpened(false)
    // The log is still being caught up: no decision yet.
    f.step(input({ game: game(), keepTracker: false, caughtUp: false }))
    expect([f.stage, f.fading]).toEqual(['draft', null])
    f.step(input({ game: game(), keepTracker: false }))
    expect([f.stage, f.fading]).toEqual(['tracking', null])
  })

  it('without a window nothing fades: tracker on shows it on the page, home ends the event', () => {
    const f = new OverlayFlow()
    f.step(input({ game: game(), scene: 'EventLanding' }))
    expect([f.stage, f.fading]).toEqual(['tracking', null])
    f.step(input({ game: game({ over: true }), scene: 'Home' }))
    expect([f.stage, f.fading, f.inEvent]).toEqual(['draft', null, false])
  })

  it('not entitled: the event’s first game tracks (the free taste); its game 2 fades an open window, once', () => {
    const f = opened()
    f.step(input({ draft: done, entitled: false }))
    expect(f.freeGameUsed).toBe(false)
    f.step(input({ game: game(), entitled: false }))
    expect([f.stage, f.fading, f.freeGameUsed]).toEqual(['tracking', null, true])
    f.step(input({ game: game({ over: true }), entitled: false }))
    expect(f.stage).toBe('tracking') // the finished free game stays up
    f.step(input({ game: game({ gameNumber: 2 }), entitled: false }))
    expect(f.fading).toBe('match')
    f.windowClosed()
    f.windowOpened()
    // Reopened during that match: still not tracked (the free game was game 1), and no second fade.
    f.step(input({ game: game({ gameNumber: 2 }), entitled: false }))
    expect([f.stage, f.fading]).toEqual(['draft', null])
    // The event’s next match isn’t tracked either.
    f.step(input({ game: game({ matchId: 'm2' }), entitled: false }))
    expect(f.stage).toBe('draft')
  })

  it('not entitled: a new event (home screen, or a new draft) has a new free game; the switch off tracks nothing', () => {
    const f = opened()
    f.step(input({ draft: done, entitled: false, scene: 'DeckBuilder' }))
    f.step(input({ game: game(), entitled: false, scene: 'DeckBuilder' }))
    f.step(input({ game: game({ over: true }), entitled: false, scene: 'Home' }))
    expect(f.fading).toBe('home')
    f.windowClosed()
    f.windowOpened()
    f.step(input({ draft: draft({ event: 'QuickDraft_TST_2' }), entitled: false }))
    expect(f.freeGameUsed).toBe(false)
    f.step(input({ draft: { ...done, event: 'QuickDraft_TST_2' }, entitled: false }))
    f.step(input({ game: game({ matchId: 'm9' }), entitled: false }))
    expect(f.stage).toBe('tracking')
    // A new draft mid-event also starts a new event.
    f.step(input({ draft: draft({ event: 'QuickDraft_TST_3' }), entitled: false }))
    expect(f.freeGameUsed).toBe(false)

    const off = opened()
    off.step(input({ draft: done, entitled: false, keepTracker: false }))
    off.step(input({ game: game(), entitled: false, keepTracker: false }))
    expect([off.stage, off.fading, off.freeGameUsed]).toEqual(['draft', 'match', false])
  })

  it('not entitled: a game 2 seen first is not the event’s first game', () => {
    const f = opened()
    f.step(input({ draft: done, entitled: false }))
    f.step(input({ game: game({ gameNumber: 2 }), entitled: false }))
    expect([f.stage, f.freeGameUsed]).toEqual(['draft', false])
  })

  it('only Limited games with a deck list track; a game that ended before anyone looked never shows', () => {
    const f = opened()
    f.step(input({ game: game({ eventId: 'Ladder' }) }))
    expect(f.stage).toBe('draft')
    f.step(input({ game: game({ deck: new Map(), deckSize: 0 }) }))
    expect(f.stage).toBe('draft')
    f.step(input({ game: game({ matchId: 'old', over: true }) }))
    expect([f.stage, f.inEvent]).toEqual(['draft', false])
  })

  it('a pack on screen wins over a game left in the log', () => {
    const f = opened()
    f.step(input({ game: game() }))
    expect(f.stage).toBe('tracking')
    f.step(input({ draft: draft({ event: 'QuickDraft_TST_2' }), game: game({ over: true }) }))
    expect(f.stage).toBe('draft')
  })

  it('the screen Arena was already on when the window opened is not "going home"', () => {
    const f = opened()
    f.step(input({ draft: draft(), scene: 'Home' }))
    f.step(input({ draft: draft(), scene: 'Home' }))
    expect([f.fading, f.inEvent]).toEqual([null, true])
    f.step(input({ draft: draft(), scene: 'Draft' }))
    f.step(input({ draft: draft(), scene: 'Home' }))
    expect(f.fading).toBe('home')
    // Reopened at home: the scene it opens on doesn't close it again.
    f.windowClosed()
    f.windowOpened()
    f.step(input({ draft: draft(), scene: 'Home' }))
    expect(f.fading).toBeNull()
  })

  it('a game joined after its start (no deck list in reach) says why it is not tracked, during a Limited event', () => {
    const f = opened()
    f.step(input({ draft: draft() }))
    f.step(input({ draft: done }))
    const blind = game({ deck: new Map(), deckSize: 0, remaining: new Map() })
    f.step(input({ game: blind, missingStart: true }))
    expect([f.stage, f.fading]).toEqual(['game-unknown', null])
    // The next game is read from its start.
    f.step(input({ game: game({ gameNumber: 2 }) }))
    expect(f.stage).toBe('tracking')
  })

  it('a game with its start missing shows nothing outside a Limited event, without the plan, or with the tracker not wanted', () => {
    const blind = game({ eventId: '', deck: new Map(), deckSize: 0, remaining: new Map() })
    const a = new OverlayFlow()
    a.step(input({ game: blind, missingStart: true }))
    expect(a.stage).toBe('draft') // could be any game: the overlay is for Limited events
    const b = new OverlayFlow()
    b.step(input({ game: game({ deck: new Map(), deckSize: 0 }), missingStart: true, entitled: false }))
    expect(b.stage).toBe('draft')
    const c = new OverlayFlow()
    c.step(input({ game: game({ deck: new Map(), deckSize: 0 }), missingStart: true, keepTracker: false }))
    expect(c.stage).toBe('draft')
  })

  it('Reopen is offered only when the pop-up was open during the event and then closed', () => {
    const f = new OverlayFlow()
    f.step(input({ draft: draft() }))
    expect([f.inEvent, f.canReopen]).toEqual([true, false]) // never opened: nothing to reopen
    f.windowOpened()
    expect(f.canReopen).toBe(false)
    f.windowClosed()
    expect(f.canReopen).toBe(true)
  })

  it('tells its listeners only when something changed', () => {
    const f = opened()
    let n = 0
    f.subscribe(() => n++)
    f.step(input({ draft: draft() }))
    const after = n
    f.step(input({ draft: draft() }))
    expect(n).toBe(after)
    f.step(input({ game: game() }))
    expect(n).toBeGreaterThan(after)
  })
})
