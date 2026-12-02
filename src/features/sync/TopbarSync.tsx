import { useEffect, useId, useRef, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { useServices, useSyncPhase, useSyncState } from '../../core/services/appServices'
import type { SyncPhase } from '../../core/services/syncService'
import { ALLOW_EVERY_VISIT_TIP } from '../../core/syncProblems'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { AutoSyncToggle, agoText, autoSyncShort, useAutoSyncFacts, useNow, useSyncWarning, type AutoSyncFacts } from './AutoSyncToggle'
import './topbarSync.css'

const STEPS: { phase: SyncPhase; label: string }[] = [
  { phase: 'reading', label: 'Reading Player.log' },
  { phase: 'parsing', label: 'Finding new games' },
  { phase: 'merging', label: 'Adding them to your decks' },
]

/** Below this the cluster is one icon button that opens a sheet (the bar has no room for words). */
export const SYNC_ICON_QUERY = '(max-width: 720px)'

/** How long "Synced · 3 new games" holds the line before it goes back to when the last sync was. */
const RESULT_MS = 8000

const resultText = (added: number) => `Synced · ${added === 0 ? 'no new games' : `${added} new ${added === 1 ? 'game' : 'games'}`}`
const lastText = (lastSyncedAt: string | null, now: number) => (lastSyncedAt ? `Synced ${agoText(lastSyncedAt, now)}` : 'Never synced')

/**
 * The one line beside Sync: the step while a sync runs, else the standing
 * problem (`warning`, in a few words), else what the sync just found (while
 * `fresh`), else when the last sync was.
 */
export function syncSummary(f: { phase: SyncPhase; fresh: boolean; added: number; warning: string; lastSyncedAt: string | null; now: number }): string {
  const step = STEPS.find((s) => s.phase === f.phase)
  if (step) return step.label
  if (f.warning) return f.warning
  if (f.phase === 'saved' && f.fresh) return resultText(f.added)
  return lastText(f.lastSyncedAt, f.now)
}

type SyncLook = 'busy' | 'warn' | 'ok' | 'paused' | 'off' | 'idle'

interface SyncView {
  busy: boolean
  look: SyncLook
  summary: string
  last: string
  /** What the last Sync found, while its result stands; '' otherwise. */
  result: string
  /** The result with the log's totals, for the details. */
  resultDetail: string
  warning: { full: string; short: string }
  auto: AutoSyncFacts | null
  allowTip: boolean
  run: () => void
  dismissTip: () => void
}

function useSyncView(): SyncView {
  const { sync } = useServices()
  const phase = useSyncPhase()
  // Also follows the one-time tip (it arrives with the Sync's result).
  const { allowTip, lastSyncedAt } = useSyncState()
  const warning = useSyncWarning()
  const auto = useAutoSyncFacts()
  const now = useNow()
  // A result is news for a few seconds; a new Sync makes the next one news again.
  const [stale, setStale] = useState(false)
  useEffect(() => {
    if (phase !== 'saved') return
    const t = setTimeout(() => setStale(true), RESULT_MS)
    return () => {
      clearTimeout(t)
      setStale(false)
    }
  }, [phase])
  const busy = phase === 'reading' || phase === 'parsing' || phase === 'merging'
  const saved = phase === 'saved'
  const autoShort = auto ? autoSyncShort(auto) : null
  const look: SyncLook = busy ? 'busy' : warning.short ? 'warn' : autoShort === 'Auto off' ? 'off' : autoShort === 'Auto paused' ? 'paused' : lastSyncedAt ? 'ok' : 'idle'
  const added = sync.lastAdded ?? 0
  return {
    busy,
    look,
    summary: syncSummary({ phase, fresh: !stale, added, warning: warning.short, lastSyncedAt, now }),
    last: lastText(lastSyncedAt, now),
    result: saved ? resultText(added) : '',
    resultDetail: saved ? `${added === 0 ? 'No new games' : `${added} new ${added === 1 ? 'game' : 'games'}`}${sync.report ? ` · ${sync.report.decks} decks, ${sync.report.games} games in the log` : ''}` : '',
    warning,
    auto,
    allowTip: !!allowTip,
    run: () => {
      if (!busy) void sync.sync()
    },
    dismissTip: () => sync.dismissAllowTip?.(),
  }
}

const SyncIcon = () => (
  <svg className="tsync__icon" viewBox="0 0 20 20" aria-hidden="true">
    <path d="M16 8a6 6 0 0 0-10.6-3M4 12a6 6 0 0 0 10.6 3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M5.5 1.8v3.4H9M14.5 18.2v-3.4H11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const WarnIcon = () => (
  <svg className="tsync__warn-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path d="M8 1.6 15 14H1L8 1.6Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M8 6.2v3.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="8" cy="11.8" r="0.9" fill="currentColor" />
  </svg>
)

/** The state at a glance: a dot (filled when synced and watching, hollow when not), or the warning mark. Never colour alone: the words beside it say the same. */
const Mark = ({ look }: { look: SyncLook }) => (look === 'warn' ? <WarnIcon /> : <span className="tsync__dot" aria-hidden="true" />)

function Tip({ view }: { view: SyncView }) {
  return (
    <p className="tsync__tip">
      <span>{ALLOW_EVERY_VISIT_TIP}</span>
      <button type="button" className="tsync__tip-x" aria-label="Close tip" onClick={view.dismissTip}>×</button>
    </p>
  )
}

/** Everything behind the cluster: when the last sync was and what it found, the problem in full, and the Auto-sync switch. `action`: with the state mark and the Sync button (the phone sheet, where the bar has neither). */
function SyncDetails({ view, action = false }: { view: SyncView; action?: boolean }) {
  return (
    <div className="tsync__details" data-state={view.look} data-testid="sync-details">
      <div className="tsync__when">
        <p className="tsync__last">
          {/* A problem has its own mark, on the note below. */}
          {action && view.look !== 'warn' && <Mark look={view.look} />}
          <span data-testid="sync-last">{view.last}</span>
        </p>
        {/* The step of a running Sync, then what it found. */}
        {(view.busy || view.resultDetail) && <p className="tsync__found" data-testid="sync-found">{view.busy ? `${view.summary}…` : view.resultDetail}</p>}
      </div>
      {view.warning.full && (
        <p className="tsync__problem" data-testid="sync-warning">
          <WarnIcon />
          <span>{view.warning.full}</span>
        </p>
      )}
      {view.auto && <AutoSyncToggle facts={view.auto} />}
      {view.allowTip && <Tip view={view} />}
      {action && (
        <button type="button" className={`tsync__go ${view.busy ? 'is-busy' : ''}`} aria-busy={view.busy} aria-label={view.busy ? `Syncing: ${view.summary}` : undefined} onClick={view.run}>
          {view.busy ? <span className="tsync__spin" aria-hidden="true" /> : <SyncIcon />}
          <span>{view.busy ? 'Syncing' : 'Sync'}</span>
        </button>
      )}
    </div>
  )
}

/**
 * Sync, once, in the app's top bar beside the account and the theme toggle:
 * the Sync button, then a status that says when the last sync was (or the step
 * of a running one, what it found, or the problem in a few words) and whether
 * auto-sync is on. The status opens the details with the Auto-sync switch.
 * On a narrow bar it is one icon button with a state badge, and the details
 * (with Sync) open as a sheet. What Sync couldn't do is explained, with its
 * fixes, by the note the shell shows above the page.
 */
export function TopbarSync() {
  const view = useSyncView()
  const icon = useMediaQuery(SYNC_ICON_QUERY)
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const popped = open && !icon
  useEffect(() => {
    if (!popped) return
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      trigger.current?.focus()
    }
    window.addEventListener('pointerdown', away)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', away)
      window.removeEventListener('keydown', key)
    }
  }, [popped])
  const { busy, look, summary, auto } = view
  // One live region for both layouts: what a Sync found, and the standing problem in full.
  // There only while it has something to say, so it never competes with a page's own status.
  const live = (view.result || view.warning.full) && (
    <p className="visually-hidden" role="status">
      {view.result}
      {view.result && view.warning.full ? ' ' : ''}
      {view.warning.full && <span data-testid="autosync-warn">{view.warning.full}</span>}
    </p>
  )

  if (icon) {
    return (
      <div className="tsync tsync--icon" data-testid="topbar-sync" data-layout="icon" data-state={look} ref={root}>
        <button type="button" className="tsync__icon-btn" aria-haspopup="dialog" aria-label={`Sync status: ${summary}`} onClick={() => setOpen(true)}>
          {busy ? <span className="tsync__spin" aria-hidden="true" /> : <SyncIcon />}
          <span className="tsync__badge" aria-hidden="true">{look === 'warn' ? '!' : ''}</span>
        </button>
        {live}
        {view.allowTip && !open && <Tip view={view} />}
        <Sheet open={open} title="Sync" onClose={() => setOpen(false)}>
          <SyncDetails view={view} action />
        </Sheet>
      </div>
    )
  }

  return (
    <div className="tsync" data-testid="topbar-sync" data-layout="bar" data-state={look} ref={root}>
      <div className="tsync__group">
        <button type="button" className={`tsync__btn ${busy ? 'is-busy' : ''}`} aria-busy={busy} aria-label={busy ? `Syncing: ${summary}` : undefined} onClick={view.run}>
          {busy ? <span className="tsync__spin" aria-hidden="true" /> : <SyncIcon />}
          {/* The word stays put while it runs (the spinner and the status beside it say it is running), so the bar doesn't shift. */}
          <span>Sync</span>
        </button>
        <button type="button" ref={trigger} className="tsync__status" aria-expanded={popped} aria-controls={popped ? id : undefined} onClick={() => setOpen((o) => !o)}>
          <Mark look={look} />
          {/* Keyed by what kind of line it is, so a new kind fades in and "4 min ago" ticking over doesn't. */}
          <span key={busy ? summary : look} className="tsync__text" data-testid="sync-summary">{summary}</span>
          {auto && <span className="tsync__auto" data-testid="sync-auto">{autoSyncShort(auto)}</span>}
          <span className="visually-hidden">, sync details</span>
          <svg className="tsync__chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      {live}
      {popped && (
        <div id={id} className="tsync__pop" role="group" aria-label="Sync details">
          <SyncDetails view={view} />
        </div>
      )}
      {view.allowTip && !popped && <Tip view={view} />}
    </div>
  )
}
