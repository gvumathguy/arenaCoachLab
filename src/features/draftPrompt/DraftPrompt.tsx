import { useEffect, useSyncExternalStore } from 'react'
import { PLAN_NAMES } from '../../core/billing/products'
import { Link, useLocation, useNavigate } from 'react-router'
import { usePlan, useServices, useSettings } from '../../core/services/appServices'
import type { DraftStart } from '../../core/services/draftWatch'
import { usePopout } from '../overlay/popout/PopoutProvider'
import '../../components/chip.css'
import './draftPrompt.css'

const TITLE_MARK = '● Draft started · '

/** Asks the browser for desktop notifications (from a click); true when allowed. */
export async function enableDraftNotifications(): Promise<boolean> {
  if (typeof Notification === 'undefined') return false
  if (Notification.permission === 'granted') return true
  if (Notification.permission === 'denied') return false
  return (await Notification.requestPermission()) === 'granted'
}

/**
 * "Use the overlay": when a Draft or Sealed event starts while the app is open,
 * a banner offers the overlay (subscribers) or says what it does (everyone
 * else). In a background tab the title gets a marker and, if allowed, a
 * desktop notification appears. Never on the overlay page itself.
 */
export function DraftPrompt() {
  const { draftWatch, settings } = useServices()
  const enabled = useSettings().draftPrompt !== false
  const billing = usePlan()
  const navigate = useNavigate()
  const onOverlay = useLocation().pathname.startsWith('/app/overlay')
  useSyncExternalStore(draftWatch?.subscribe ?? noopSubscribe, draftWatch?.snapshot ?? empty)
  const started = draftWatch?.started ?? null
  const subscribed = billing.has('limited_overlay')
  const popout = usePopout()

  useEffect(() => {
    if (!draftWatch || !enabled) return
    draftWatch.start()
    return () => draftWatch.stop()
  }, [draftWatch, enabled])

  // Opening the overlay is the answer: clear the prompt.
  useEffect(() => {
    if (onOverlay && started) draftWatch?.dismiss()
  }, [onOverlay, started, draftWatch])

  // Background tab: title marker and a desktop notification.
  useEffect(() => {
    if (!started || !enabled || typeof document === 'undefined') return
    const clean = () => {
      if (document.title.startsWith(TITLE_MARK)) document.title = document.title.slice(TITLE_MARK.length)
    }
    if (document.visibilityState === 'hidden') {
      if (!document.title.startsWith(TITLE_MARK)) document.title = TITLE_MARK + document.title
      notify(started, subscribed, () => navigate('/app/overlay'))
    }
    const vis = () => document.visibilityState === 'visible' && clean()
    document.addEventListener('visibilitychange', vis)
    return () => {
      document.removeEventListener('visibilitychange', vis)
      clean()
    }
  }, [started, enabled, subscribed, navigate])

  if (!started || !enabled || onOverlay) return null
  const what = started.sealed ? `Your ${started.label} pool is open` : `Your ${started.label} draft started`
  return (
    <div className="draft-prompt" role="region" aria-label="Draft started">
      <div className="draft-prompt__text">
        <strong>{what}.</strong>{' '}
        {subscribed
          ? 'Open the overlay beside Arena: it ranks each pack and suggests your build.'
          : `Open the overlay beside Arena: it ranks the first pick of each pack for free; ${PLAN_NAMES.pro} ranks every pick and suggests your 40.`}
      </div>
      <div className="draft-prompt__actions">
        {popout.supported && (
          // Opens the pop-up from this click (the browser needs it); clears the banner once it opened. No navigation.
          <button type="button" className="chip chip--sm connect__primary" onClick={() => { void popout.openWindow().then((ok) => { if (ok) draftWatch?.dismiss() }) }}>Pop out</button>
        )}
        <button type="button" className={`chip chip--sm ${popout.supported ? '' : 'connect__primary'}`} onClick={() => navigate('/app/overlay')}>Open overlay</button>
        {!subscribed && <Link className="chip chip--sm" to="/app/plans" onClick={() => draftWatch?.dismiss()}>See {PLAN_NAMES.pro}</Link>}
        <button type="button" className="chip chip--sm" onClick={() => draftWatch?.dismiss()}>Not now</button>
        <button type="button" className="connect__link" onClick={() => { settings.set({ draftPrompt: false }); draftWatch?.dismiss() }}>Don’t show again</button>
      </div>
    </div>
  )
}

const noopSubscribe = () => () => {}
const empty = () => ''

function notify(s: DraftStart, subscribed: boolean, open: () => void) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  try {
    const n = new Notification(s.sealed ? 'Your Sealed pool is open' : 'Your draft started', {
      body: subscribed ? 'Open the Arena Coach overlay to rank each pack.' : 'The Limited Overlay can rank each pack and suggest your build.',
      tag: `draft-${s.event}`,
    })
    n.onclick = () => {
      window.focus()
      open()
      n.close()
    }
  } catch {
    /* some browsers only allow notifications from a service worker */
  }
}
