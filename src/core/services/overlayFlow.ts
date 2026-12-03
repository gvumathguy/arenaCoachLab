import type { DraftState } from '../log/draftLog'
import { classifyEvent } from '../log/eventFormat'
import type { MatchGameState } from '../log/matchLog'
import { Listeners } from './listeners'

/**
 * What the overlay shows now: the draft views (packs, waiting, the finished
 * build), "waiting for your next game" after Complete, or the deck tracker.
 */
export type OverlayStage = 'draft' | 'waiting-game' | 'tracking' | 'game-unknown'

/** How long the pop-up takes to fade out before it closes (as in the live app). */
export const FADE_MS = 3000

export interface FlowInput {
  draft: DraftState | null
  game: MatchGameState | null
  /** The screen Arena last went to. */
  scene: string | null
  /** The game reader has looked at the log since it (re)started, so `game` and `scene` are current. */
  caughtUp: boolean
  /** A game is under way whose start (the deck list) is out of the log's reach: it can't be tracked. */
  missingStart: boolean
  /** Settings: keep the deck tracker during games. */
  keepTracker: boolean
  /** The plan includes the overlay: the tracker in every game (without it, the event's first game only). */
  entitled: boolean
}

/**
 * Follows a Limited event from its draft to Arena's home screen (the event
 * logic of the live app's overlay_controller.dart, without the window):
 * - the draft, then its finished build until Complete (or the first game);
 * - in every game of the event (Bo3 games 2 and 3 too) the deck tracker, when
 *   the plan includes it and "Keep the deck tracker" is on, or the pop-up was
 *   opened during that match; without the plan, only in the event's first game
 *   (game 1 of the first match seen; the free taste, tiers.ts `FREE.trackerGames`);
 * - with the tracker off, the pop-up fades when the event's first match starts;
 * - back on Arena's home screen the event is over and the pop-up fades.
 * The pop-up's owner reports the window opening and closing, and closes it
 * `FADE_MS` after `fading` is set. Holds no timers and reads nothing itself.
 */
export class OverlayFlow {
  stage: OverlayStage = 'draft'
  /** A Limited event is in progress (its draft or one of its games was seen). */
  inEvent = false
  /** The pop-up should fade out and close: Arena went home, or the first match started with the tracker off. */
  fading: 'home' | 'match' | null = null
  /** The game the tracker shows (set with stage 'tracking'). */
  game: MatchGameState | null = null

  private listeners = new Listeners()
  private last: FlowInput | null = null
  private open = false
  /** The window opened and the log hasn't been looked at since: no fade decision yet. */
  private pendingOpen = false
  private sawDraft = false
  private deckDone = false
  /** The match whose game was last seen in progress (its finished game stays up; an old match never shows). */
  private tracked: string | null = null
  /** The match the pop-up was opened during: its games track whatever the switch says. */
  private optIn: string | null = null
  /** The match the pop-up faded for (once per match). */
  private fadedFor: string | null = null
  private lastScene: string | null = null
  /** The pop-up has been open during this event (so there is something to reopen). */
  private wasOpen = false
  /** Without the plan: the match whose game 1 is this event's free tracked game. */
  private freeMatch: string | null = null

  /** Without the plan: this event's free tracked game has started (later games aren't tracked). */
  get freeGameUsed() {
    return this.freeMatch != null
  }

  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
  /** Goes up whenever anything a screen shows changed. */
  snapshot = () => this.version
  private version = 0
  private key = () => `${this.stage}|${this.inEvent}|${this.fading}|${this.open}`
  private changed() {
    this.version++
    this.listeners.notify()
  }

  /** The pop-up was closed during the event: it can be reopened where it was. */
  get canReopen() {
    return !this.open && this.inEvent && this.wasOpen
  }

  /** The pop-up opened (from the player's click). `caughtUp`: the game reader was already following the log. */
  windowOpened(caughtUp = true) {
    this.open = true
    this.wasOpen = true
    this.pendingOpen = true
    this.fading = null
    // Reopened mid-event it carries on where it was; otherwise it starts clean.
    if (!this.inEvent) {
      this.sawDraft = this.deckDone = false
      this.tracked = null
      this.freeMatch = null
    }
    // The screen Arena is on now is not "going home".
    this.lastScene = null
    if (this.last && !caughtUp) this.last = { ...this.last, caughtUp }
    this.rerun()
  }

  /** The pop-up closed (by the player, or after a fade). */
  windowClosed() {
    this.open = false
    this.pendingOpen = false
    this.fading = null
    this.rerun()
  }

  /** Complete, on the finished build: on to the event's games. */
  complete() {
    this.deckDone = true
    this.inEvent = true
    this.rerun()
  }

  /** The latest draft, game, screen and settings; works out the stage. */
  step(input: FlowInput) {
    const before = this.key()
    const prevGame = this.game
    this.last = input
    this.run(input)
    if (this.key() !== before || this.game !== prevGame) this.changed()
  }

  private rerun() {
    if (this.last) this.run(this.last)
    this.changed()
  }

  /** The game to track: one of a Limited event, in progress, or the finished game of the match already tracked. */
  private trackable(g: MatchGameState | null): MatchGameState | null {
    if (!g || !g.deck.size || !classifyEvent(g.eventId).limitedPool) return null
    if (!g.over) {
      this.tracked = g.matchId
      return g
    }
    return g.matchId === this.tracked ? g : null
  }

  private run({ draft: s, game, scene, caughtUp, missingStart, keepTracker, entitled }: FlowInput) {
    // Fading out: what is on screen stays until the window has closed.
    if (this.fading) return
    const g = this.trackable(game)

    // Opened during a match: the player wants it now, so it doesn't fade for this match.
    if (this.pendingOpen && caughtUp) {
      this.pendingOpen = false
      if (g) {
        this.fadedFor = g.matchId
        this.optIn = g.matchId
      }
    }

    // Arena went back to its home screen during the event: the event is over.
    if (caughtUp) {
      const was = this.lastScene
      this.lastScene = scene
      if (this.inEvent && was != null && scene !== was && scene === 'Home') {
        this.inEvent = false
        this.wasOpen = false
        this.deckDone = false
        this.tracked = null
        this.freeMatch = null
        if (this.open) {
          this.fading = 'home'
          return
        }
        this.setStage('draft', null)
        return
      }
    }

    const draftOver = !s || s.complete
    // A game of the event that was joined after its start: say why there is no tracker (only where one would show).
    const limitedGame = !!game && !game.over && classifyEvent(game.eventId).limitedPool
    if (!g && missingStart && draftOver && entitled && keepTracker && (this.inEvent || limitedGame)) {
      this.setStage('game-unknown', null)
      return
    }
    if (g && draftOver) {
      this.inEvent = true
      if ((keepTracker || this.optIn === g.matchId) && (entitled || this.freeGame(g))) {
        this.setStage('tracking', g)
        return
      }
      // The event's first match started and the tracker isn't wanted: the overlay's work is done.
      if (this.open && !this.pendingOpen && this.fadedFor !== g.matchId) {
        this.fadedFor = g.matchId
        this.fading = 'match'
        return
      }
      this.setStage('draft', null)
    } else if (!s) {
      this.setStage(this.inEvent ? 'waiting-game' : 'draft', null)
    } else if (s.complete) {
      if (this.sawDraft || s.sealed) this.inEvent = true
      this.setStage(this.deckDone ? 'waiting-game' : 'draft', null)
    } else {
      // A draft in progress: a new event, with its own free game.
      this.sawDraft = this.inEvent = true
      this.deckDone = false
      this.freeMatch = null
      this.setStage('draft', null)
    }
  }

  /** Without the plan: is this the event's free game? The first game 1 seen takes it. */
  private freeGame(g: MatchGameState): boolean {
    if (g.gameNumber !== 1) return false
    if (this.freeMatch == null && !g.over) this.freeMatch = g.matchId
    return this.freeMatch === g.matchId
  }

  private setStage(stage: OverlayStage, game: MatchGameState | null) {
    this.stage = stage
    this.game = game
  }
}
