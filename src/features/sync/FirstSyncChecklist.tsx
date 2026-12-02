import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { sanitize } from '../../core/coachQuota'
import { AUTO_SYNC_NEEDS_CHROME, SETUP_ACTION_LABEL, firstSyncSteps, type SetupAction, type SetupFacts, type SetupItem, type SetupState } from '../../core/firstSync'
import type { MatchResult } from '../../core/models'
import { useAutoSync, useDataSource, useLogFolder, useLogSource, useServices, useSettings, useSyncState } from '../../core/services/appServices'
import { LOG_PATHS, detectOs } from '../../core/services/logSource'
import { gameFormat } from '../../core/stats'
import { syncProblemText } from '../../core/syncProblems'
import { useIsMobile } from '../../hooks/useIsMobile'
import { CopyPath, FolderGuide, useConnectFolder } from './FolderGuide'
import '../../components/chip.css'
import './sync.css'

/** The player's own games (none while the demo games are showing). */
function usePlayerGames(): MatchResult[] {
  const { decks } = useServices()
  const all = useSyncExternalStore(decks.subscribe, decks.allMatches)
  return useDataSource() === 'player' ? all : NONE
}
const NONE: MatchResult[] = []

/** What the checklist reads, from the real sync state: the folder, the last Sync's problem, Detailed Logs, the games in. */
export function useSetupFacts(): SetupFacts {
  const { logs } = useServices()
  const kind = useLogSource()
  const folder = useLogFolder()
  const sync = useSyncState()
  const auto = useAutoSync()
  const settings = useSettings()
  const phone = useIsMobile()
  const games = usePlayerGames().length
  const mac = detectOs() === 'mac'
  const denied = sync.problem === 'denied'
  const stuck = folder.state === 'stuck' || sync.problem === 'stuck'
  const needsPermission = denied || sync.problem === 'needs-permission' || auto?.paused === 'permission'
  return {
    phone,
    folderSupported: logs.canPickFolder(),
    mac,
    connected: kind === 'folder',
    needsReconnect: kind === 'folder' && (needsPermission || stuck),
    denied,
    stuck,
    noLog: folder.state === 'no-log' || sync.problem === 'no-log',
    folderName: folder.name,
    detailedLogs: sync.detailedLogs === 'on' ? true : sync.detailedLogs === 'off' ? false : undefined,
    autoSync: settings.autoSync,
    games,
    syncError: sync.problem === 'failed' ? syncProblemText('failed', { detail: sync.problemDetail }).body : undefined,
  }
}

const STATE_WORD: Record<SetupState, string> = { done: 'Done', failed: 'Needs fixing', current: 'Next', todo: 'To do' }

function Mark({ state }: { state: SetupState }) {
  return (
    <svg className="fsc-step__mark" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      {state === 'done' && <><circle cx="10" cy="10" r="9" fill="currentColor" /><path d="M5.8 10.4l2.8 2.8 5.6-6" fill="none" stroke="var(--surface)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></>}
      {state === 'failed' && <><circle cx="10" cy="10" r="8.1" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M10 5.6v5.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><circle cx="10" cy="14" r="1.1" fill="currentColor" /></>}
      {state === 'current' && <><circle cx="10" cy="10" r="8.1" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="10" cy="10" r="4" fill="currentColor" /></>}
      {state === 'todo' && <circle cx="10" cy="10" r="8.1" fill="none" stroke="currentColor" strokeWidth="1.8" />}
    </svg>
  )
}

function StepRow({ item, busy, mac, onAction }: { item: SetupItem; busy: boolean; mac: boolean; onAction: (a: SetupAction) => void }) {
  const open = item.state === 'failed' || item.state === 'current'
  return (
    <li className={`fsc-step is-${item.state}`} data-testid={`setup-step-${item.id}`} data-state={item.state}>
      <Mark state={item.state} />
      <div className="fsc-step__body">
        <p className="fsc-step__title">{item.title}<span className="visually-hidden">: {STATE_WORD[item.state]}</span></p>
        {item.detail && (open || item.state === 'done') && <p className="fsc-step__detail">{item.detail}</p>}
        {open && item.fix && <p className="fsc-step__fix">{item.fix}</p>}
        {/* The path the fix says to paste, ready to copy. */}
        {open && item.id === 'folder' && item.action === 'connect' && !mac && <CopyPath path={LOG_PATHS.windows} />}
        {open && item.action && (
          <button type="button" className="chip chip--sm fsc-step__btn" disabled={busy && item.action !== 'howTo' && item.action !== 'openInChrome'} onClick={() => onAction(item.action!)}>
            {SETUP_ACTION_LABEL[item.action]}
          </button>
        )}
      </div>
    </li>
  )
}

/** "Show me how": the setup, step by step, for this computer (live app: the first-sync walkthrough). */
function HowTo({ onClose, onUpload }: { onClose: () => void; onUpload: () => void }) {
  const { logs } = useServices()
  return (
    <div className="fsc-how" role="region" aria-label="Set up sync">
      <h4>1. Turn on Detailed Logs</h4>
      <ul>
        <li>Open Arena. Click the gear icon in the top-right corner, then Options, then Account.</li>
        <li>Tick “Detailed Logs (Plugin Support)”.</li>
        <li>Quit Arena completely (not just minimise it) and open it again. Arena only records your games while this is on.</li>
      </ul>
      <h4>2. Connect Arena’s log</h4>
      {logs.canPickFolder() ? (
        <>
          <p>Follow the steps for your computer. The copy buttons fill in the paths for you.</p>
          <FolderGuide onUpload={onUpload} />
        </>
      ) : (
        <p>{AUTO_SYNC_NEEDS_CHROME}</p>
      )}
      <h4>3. How you’ll know it worked</h4>
      <ul>
        <li>Each step in the checklist turns green once it works.</li>
        <li>Play one game. When the match ends the checklist shows it, and your dashboard fills in.</li>
        <li>If a step needs fixing, it says exactly what to do.</li>
      </ul>
      <button type="button" className="connect__link" onClick={onClose}>Close</button>
    </div>
  )
}

/**
 * The live first-sync checklist (live app: FirstSyncChecklist): each step
 * green once it works, the one to do now marked, a failed one with its fix and
 * a button. On the empty dashboard and the tutorial's last step.
 */
export function FirstSyncChecklist({ showTitle = true }: { showTitle?: boolean }) {
  const { logs, sync, settings } = useServices()
  const facts = useSetupFacts()
  const pending = useSettings().firstSyncPending
  const connect = useConnectFolder()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [how, setHow] = useState(false)
  const [msg, setMsg] = useState('')
  const games = facts.games ?? 0

  // Seen with no games: the dashboard confirms the first ones once they arrive.
  useEffect(() => {
    if (games === 0 && !pending) settings.set({ firstSyncPending: true })
  }, [games, pending, settings])

  const steps = firstSyncSteps(facts)
  const done = steps.filter((s) => s.state === 'done').length
  const allDone = done === steps.length
  const mac = !!facts.mac

  async function run(work: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setMsg('')
    try {
      await work()
    } finally {
      setBusy(false)
    }
  }
  const pick = async () => {
    const r = await connect(mac ? 'documents' : undefined)
    // A folder with no log is this checklist's own "Find Arena's game log" step, not said twice.
    setMsg(r.result === 'no-log' ? '' : r.msg)
    if (r.result === 'ok' || r.result === 'no-log') await sync.sync()
  }
  function act(a: SetupAction) {
    if (a === 'howTo' || a === 'openInChrome') return setHow(true)
    if (a === 'connect') return void run(pick)
    // Asking again can't help a folder Chrome blocks or won't answer about: pick it again.
    if (a === 'reconnect') return void run(facts.stuck || facts.denied ? pick : async () => void (await sync.sync()))
    return void run(async () => {
      await logs.check?.()
      await sync.sync()
    })
  }

  return (
    <div className="fsc" data-testid="first-sync-checklist">
      {showTitle && (
        <>
          <div className="fsc__head">
            <h3>{allDone ? 'Sync is working' : 'Get your first games in'}</h3>
            <span className="fsc__count num" data-testid="first-sync-count">{done} of {steps.length}</span>
          </div>
          <p className="muted fsc__sub">{allDone ? 'New games now sync by themselves while Arena Coach is open.' : 'About two minutes, once. Each step turns green as soon as it works.'}</p>
          <div className="fsc__bar" aria-hidden="true"><span style={{ transform: `scaleX(${done / steps.length})` }} /></div>
        </>
      )}
      <ol className="fsc__steps" aria-label="Setup steps">
        {steps.map((s) => <StepRow key={s.id} item={s} busy={busy} mac={mac} onAction={act} />)}
      </ol>
      {msg && <p className="connect__msg" role="status">{msg}</p>}
      {!allDone && !facts.phone && (
        <div className="connect__actions">
          <button type="button" className="connect__link" aria-expanded={how} onClick={() => setHow((h) => !h)}>Show me how</button>
          <button type="button" className="connect__link" disabled={busy} onClick={() => input.current?.click()}>Upload log instead</button>
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept=".log,.txt,text/plain"
        multiple
        hidden
        data-testid="log-upload-checklist"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length && sync.syncFiles) void run(async () => void (await sync.syncFiles?.(files)))
        }}
      />
      {how && <HowTo onClose={() => setHow(false)} onUpload={() => input.current?.click()} />}
    </div>
  )
}

const DAY = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

/** The first few games synced, newest first: proof that sync works. Names come from the log, so they're cleaned first. */
export function FirstGamesList({ games, max = 3 }: { games: MatchResult[]; max?: number }) {
  const { decks } = useServices()
  const newest = [...games].sort((a, b) => b.playedAt.localeCompare(a.playedAt)).slice(0, max)
  return (
    <div className="fsc-games">
      <p className="fsc-games__h" aria-hidden="true">Your latest games</p>
      <ul aria-label="Your latest games">
        {newest.map((g) => {
          const mark = g.draw ? 'Draw' : g.won ? 'Win' : 'Loss'
          const deck = decks.getDeck(g.deckId)
          const when = new Date(g.playedAt)
          const parts = [
            g.opponentName ? `vs ${sanitize(g.opponentName, 60)}` : '',
            deck ? sanitize(deck.name, 60) : '',
            gameFormat(g, (id) => decks.getDeck(id)) ?? '',
            Number.isNaN(when.getTime()) ? '' : DAY.format(when),
          ].filter(Boolean)
          return (
            <li key={g.id}>
              <span className={`fsc-games__mark is-${mark.toLowerCase()}`}>{mark}</span>
              <span className="fsc-games__line">{parts.join(' · ')}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/**
 * On the dashboard, once: "Sync is working", with the first games, for a
 * player who saw the checklist before any game arrived. "Got it" puts it away.
 */
export function FirstSyncSuccess() {
  const { settings } = useServices()
  const pending = useSettings().firstSyncPending
  const games = usePlayerGames()
  if (!pending || games.length === 0) return null
  return (
    <div className="panel-card fsc-success" data-testid="first-sync-success" role="status">
      <div className="fsc-success__head">
        <span className="fsc-step is-done"><Mark state="done" /></span>
        <h2>Sync is working. Your first games are in.</h2>
      </div>
      <p className="muted">From now on, every game you finish shows up here when the match ends, while Arena Coach is open.</p>
      <FirstGamesList games={games} />
      <button type="button" className="chip chip--sm fsc-success__ok" onClick={() => settings.set({ firstSyncPending: false })}>Got it</button>
    </div>
  )
}
