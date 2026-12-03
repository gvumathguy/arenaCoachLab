import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { LiveDraft, type Scheduler } from '../../../core/services/liveDraft'
import { faceResolver } from '../../../core/draft/deckTracker'
import { LiveGame } from '../../../core/services/liveGame'
import { FADE_MS, OverlayFlow } from '../../../core/services/overlayFlow'
import { useServices, useSettings } from '../../../core/services/appServices'
import type { OverlayLayout } from '../../../core/services/settingsStore'
import { OverlayTally } from '../../../core/draft/overlayUsage'
import { useDraftModel } from '../useDraftModel'
import { useTheme } from '../../../hooks/useTheme'
import { watchActivity } from '../../account/activity'
import { copyStyles, mirrorStyles } from './copyStyles'
import { PopoutPanel } from './PopoutPanel'
import './popout.css'

/** The pop-up window (Document Picture-in-Picture), as the page and the banner see it. */
export interface Popout {
  supported: boolean
  open: boolean
  /** Last open failure, shown under the button. */
  error?: string
  /** Closed during a Limited event: opening it again carries on where it was. */
  canReopen: boolean
  /** How many screens the browser says this computer has (null: it can't tell). */
  screens: number | null
  /** The pop-up opens small, for a corner over Arena (one screen chosen, or found). */
  compact: boolean
  /** Must be called synchronously from a click handler (the browser needs the click). Resolves whether it opened. */
  openWindow(): Promise<boolean>
  close(): void
}

interface PipApi {
  requestWindow(o: { width: number; height: number }): Promise<Window>
}
const pipApi = (): PipApi | undefined => (window as unknown as { documentPictureInPicture?: PipApi }).documentPictureInPicture

export const POPOUT_SIZE_KEY = 'acl-popout-size'
export const OPEN_FAILED = 'The browser didn’t open the pop-up. Try the button again.'
const clamp = (n: unknown, lo: number, hi: number, d: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : d)

/** The sizes the pop-up opens at: small for a corner over Arena on one screen, full size beside it on two. */
export const COMPACT_SIZE = { width: 300, height: 420 }
export const FULL_SIZE = { width: 360, height: 560 }

/** One screen chosen, or Auto on a computer with one screen. */
export const opensCompact = (layout: OverlayLayout, screens: number | null) => (layout === 'one' ? true : layout === 'two' ? false : screens === 1)

/**
 * The size to open at: the size the player last left it at under this layout
 * choice (written on close, clamped to 300–480 × 420–720), else the layout's own.
 */
function readSize(layout: OverlayLayout, compact: boolean): { width: number; height: number } {
  let saved: { w?: unknown; h?: unknown; layout?: unknown } = {}
  try {
    saved = JSON.parse(localStorage.getItem(POPOUT_SIZE_KEY) ?? '{}') ?? {}
  } catch {
    /* no saved size */
  }
  const d = compact ? COMPACT_SIZE : FULL_SIZE
  if ((saved.layout ?? 'auto') !== layout) return d
  return { width: clamp(saved.w, 300, 480, d.width), height: clamp(saved.h, 420, 720, d.height) }
}
function saveSize(w: number, h: number, layout: OverlayLayout) {
  try {
    localStorage.setItem(POPOUT_SIZE_KEY, JSON.stringify(layout === 'auto' ? { w, h } : { w, h, layout }))
  } catch {
    /* not remembered; fine */
  }
}

/**
 * How many screens this computer has: Chrome's screen details when the player
 * already allowed them (never asked for here), else whether the desktop spans
 * more than one screen; null when the browser doesn't say.
 */
export async function detectScreens(win: Window = window): Promise<number | null> {
  try {
    const w = win as Window & { getScreenDetails?: () => Promise<{ screens: unknown[] }> }
    if (w.getScreenDetails && win.navigator.permissions) {
      const p = await win.navigator.permissions.query({ name: 'window-management' as PermissionName })
      if (p.state === 'granted') return (await w.getScreenDetails()).screens.length
    }
  } catch {
    /* fall through */
  }
  const extended = (win.screen as Screen & { isExtended?: boolean } | undefined)?.isExtended
  return typeof extended === 'boolean' ? (extended ? 2 : 1) : null
}

/** Feature detection only: Chrome and Edge 116+ on desktop today; never on phones or Safari. */
export function popoutSupported() {
  return typeof window !== 'undefined' && 'documentPictureInPicture' in window && window.top === window
}

interface LiveDraftHandle {
  live: LiveDraft
  acquire(): void
  release(): void
}

const PopoutContext = createContext<Popout | null>(null)
const LiveDraftContext = createContext<LiveDraftHandle | null>(null)
const FlowContext = createContext<OverlayFlow | null>(null)
/** The window the pop-up's components render in (the pop-up's own, or the tab's on the page and in tests). */
const HostWindowContext = createContext<Window | null>(null)

export function usePopout(): Popout {
  const p = useContext(PopoutContext)
  if (!p) throw new Error('usePopout must be used inside <PopoutProvider>')
  return p
}

/** The one shared LiveDraft (the page and the pop-up read the same state). */
export function useLiveDraft(): LiveDraft {
  const h = useContext(LiveDraftContext)
  if (!h) throw new Error('useLiveDraft must be used inside <PopoutProvider>')
  return h.live
}

/** Keeps the shared LiveDraft reading while the calling component is mounted. */
export function useAcquireLiveDraft() {
  const h = useContext(LiveDraftContext)
  useEffect(() => {
    if (!h) return
    h.acquire()
    return () => h.release()
  }, [h])
}

/**
 * Where the overlay is in a Limited event (the draft, waiting for a game, the
 * deck tracker), the same for the page and the pop-up; re-renders as it moves.
 */
export function useOverlayFlow(): OverlayFlow {
  const flow = useContext(FlowContext)
  if (!flow) throw new Error('useOverlayFlow must be used inside <PopoutProvider>')
  useSyncExternalStore(flow.subscribe, flow.snapshot)
  return flow
}

export function useHostWindow(): Window {
  return useContext(HostWindowContext) ?? window
}

const tabTimers = (): Scheduler => ({ setInterval: (fn, ms) => window.setInterval(fn, ms), clearInterval: (h) => window.clearInterval(h) })
const windowTimers = (w: Window): Scheduler => ({ setInterval: (fn, ms) => w.setInterval(fn, ms), clearInterval: (h) => w.clearInterval(h) })

/**
 * Owns the pop-up window, the shared LiveDraft and LiveGame, and the event
 * flow that says what the overlay shows. Mounted in AppShell so the pop-up
 * stays open while the player browses the Lab. The log is read while the
 * Overlay page is mounted or the pop-up is open (a ref count); while the
 * pop-up is open the timers run on the pop-up's window, which stays visible.
 */
export function PopoutProvider({ children }: { children: ReactNode }) {
  const { logs, settings, billing, cards, overlayUsage, session } = useServices()
  const { theme } = useTheme()
  const layout = useSettings().overlayLayout ?? 'auto'
  const [screens, setScreens] = useState<number | null>(null)
  useEffect(() => {
    let on = true
    void detectScreens().then((n) => on && setScreens(n))
    return () => {
      on = false
    }
  }, [])
  const compact = opensCompact(layout, screens)
  const live = useMemo(() => new LiveDraft(logs), [logs])
  // Another face of a card (a back face, an adventure) is found in the deck by the card list's names.
  const game = useMemo(() => new LiveGame(logs, 1000, 'tracker', { faceOf: faceResolver((id) => cards.byId(id)) }), [logs, cards])
  // One flow per log source: a new source starts a new event.
  const flow = useMemo(() => new OverlayFlow(), [logs])
  const [pip, setPip] = useState<Window | null>(null)
  const [error, setError] = useState<string>()
  const opening = useRef(false)
  const cleanup = useRef<(() => void) | null>(null)
  const winRef = useRef<Window | null>(null)
  const mounted = useRef(false)
  const supported = popoutSupported()

  // The ref count lives with its LiveDraft: a new log source gets a new draft and a fresh count.
  const handle = useMemo<LiveDraftHandle>(() => {
    let users = 0
    return {
      live,
      acquire() {
        if (users++ === 0) {
          live.start(tabTimers())
          game.start(tabTimers())
        }
      },
      release() {
        if (users > 0 && --users === 0) {
          live.stop()
          game.stop()
        }
      },
    }
  }, [live, game])

  // The flow follows the draft, the game, the switch in Settings and the plan.
  useEffect(() => {
    const run = () => flow.step({ draft: live.state(), game: game.game(), scene: game.scene(), caughtUp: game.ready, missingStart: game.missingStart, keepTracker: settings.get().keepTracker === true, entitled: billing.has('limited_overlay') })
    run()
    const offs = [live.subscribe(run), game.subscribe(run), settings.subscribe(run), billing.subscribe(run)]
    return () => offs.forEach((off) => off())
  }, [flow, live, game, settings, billing])
  useSyncExternalStore(flow.subscribe, flow.snapshot)

  // New lines read for the draft or the game are activity (backend on: the day-idle sign-out).
  useEffect(() => {
    if (!session) return
    const touched = () => session.touched()
    const offs = [live.subscribe(touched), game.subscribe(touched)]
    return () => offs.forEach((off) => off())
  }, [session, live, game])

  const openWindow = useCallback(async () => {
    const api = pipApi()
    if (!supported || !api || opening.current || cleanup.current) return false
    opening.current = true
    let win: Window
    try {
      // The click's user activation is used here, before any other await.
      win = await api.requestWindow(readSize(layout, compact))
    } catch {
      if (mounted.current) setError(OPEN_FAILED)
      return false
    } finally {
      opening.current = false
    }
    // The Lab unmounted while the browser was opening it: close it again.
    if (!mounted.current) {
      win.close()
      return false
    }
    setError(undefined)
    overlayUsage?.opened()
    const doc = win.document
    doc.documentElement.lang = 'en'
    doc.documentElement.dataset.theme = theme
    doc.title = 'Arena Coach · Draft'
    copyStyles(document, doc)
    const unmirror = mirrorStyles(document, doc)
    doc.body.className = 'pop-body'
    handle.acquire()
    live.reschedule(windowTimers(win))
    game.reschedule(windowTimers(win))
    // Opened during a match, the tracker shows for it; `ready` says whether the game is already known.
    flow.windowOpened(game.ready)
    // The last good size while open (a closing window can report 0×0), saved on close.
    let size = { w: win.innerWidth, h: win.innerHeight }
    const onResize = () => {
      if (win.innerWidth > 0 && win.innerHeight > 0) size = { w: win.innerWidth, h: win.innerHeight }
    }
    win.addEventListener('resize', onResize)
    // The pop-up's clicks and key presses never reach the tab: they count as activity here.
    const unwatch = session ? watchActivity(win, () => session.touched()) : () => {}
    let done = false
    const onClose = () => {
      if (done) return
      done = true
      win.removeEventListener('resize', onResize)
      unwatch()
      if (size.w > 0 && size.h > 0) saveSize(size.w, size.h, layout)
      unmirror()
      live.reschedule(tabTimers())
      game.reschedule(tabTimers())
      handle.release()
      flow.windowClosed()
      cleanup.current = null
      winRef.current = null
      setPip(null)
    }
    winRef.current = win
    cleanup.current = onClose
    win.addEventListener('pagehide', onClose, { once: true })
    setPip(win)
    return true
  }, [supported, handle, live, game, flow, theme, layout, compact, overlayUsage, session])

  const close = useCallback(() => {
    pip?.close()
  }, [pip])

  // The pop-up follows the Lab's theme while open.
  useEffect(() => {
    if (pip) pip.document.documentElement.dataset.theme = theme
  }, [pip, theme])

  // The event's first match with the tracker off, or Arena's home screen: the pop-up fades out, then closes.
  // The wait runs on the pop-up's own timer (the Lab tab is hidden behind Arena, where timers slow down).
  const fading = flow.fading
  useEffect(() => {
    if (!pip || !fading) return
    const still = pip.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    pip.document.body.classList.add('pop-fading')
    const t = pip.setTimeout(() => pip.close(), still ? 0 : FADE_MS)
    return () => {
      pip.clearTimeout(t)
      pip.document.body.classList.remove('pop-fading')
    }
  }, [pip, fading])

  // The Lab unmounting (sign-out to the landing, tests) closes the pop-up too.
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      const w = winRef.current
      cleanup.current?.()
      w?.close()
    }
  }, [])

  const canReopen = flow.canReopen
  const popout = useMemo<Popout>(() => ({ supported, open: !!pip, error, canReopen, openWindow, close, screens, compact }), [supported, pip, error, canReopen, openWindow, close, screens, compact])

  return (
    <PopoutContext.Provider value={popout}>
      <LiveDraftContext.Provider value={handle}>
        <FlowContext.Provider value={flow}>
          {children}
          <UsageRecorder />
          {pip && createPortal(
            <HostWindowContext.Provider value={pip}>
              <PopoutPanel />
            </HostWindowContext.Provider>,
            pip.document.body,
          )}
        </FlowContext.Provider>
      </LiveDraftContext.Provider>
    </PopoutContext.Provider>
  )
}

/**
 * Counts the draft being followed for "Your overlay" (live: OverlayTally in the
 * controller): the packs shown, the picks made while one showed and how often
 * the pick was the top or a strong one. One summary is saved when the draft
 * completes, with the suggested deck; nothing is written per pick.
 */
function UsageRecorder() {
  const h = useContext(LiveDraftContext)!
  const { overlayUsage, billing } = useServices()
  useSyncExternalStore(h.live.subscribe, h.live.snapshot)
  const s = h.live.state()
  const model = useDraftModel(s)
  const tally = useRef(new OverlayTally())
  const entitled = billing.has('limited_overlay')
  const shown = model.ranked.map((r) => `${r.card.grpId}:${r.tier}`).join(',')
  const done = !!s?.complete
  const best = model.decks[0]
  useEffect(() => {
    if (!s || !overlayUsage) return
    // Only what the plan showed counts as assisted.
    tally.current.observe(s, entitled ? model.ranked.map((r) => ({ grpId: r.card.grpId, tier: r.tier })) : [])
    const id = model.key ?? s.event
    if (!done || !id || overlayUsage.has(id) || tally.current.event !== s.event) return
    // A draft already finished when the overlay first saw it wasn't assisted.
    if (!s.sealed && tally.current.packs === 0) return
    overlayUsage.save(tally.current.summary({ id, opens: overlayUsage.pendingOpens(), at: new Date(), deck: best?.spells.map((c) => c.name), deckColors: best?.title }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, shown, done, entitled, overlayUsage, best?.title])
  return null
}
