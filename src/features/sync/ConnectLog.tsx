import { useRef, useState } from 'react'
import { useLogFolder, useLogSource, useServices, useSyncState } from '../../core/services/appServices'
import { LOG_LOCATIONS, detectOs } from '../../core/services/logSource'
import { DETAILED_LOGS, FIRST_GAMES } from '../../core/firstGames'
import { GAMES_SAFE, notSavedText, syncProblemText } from '../../core/syncProblems'
import { DetailedLogsStatus } from './DetailedLogs'
import { FolderGuide, useConnectFolder } from './FolderGuide'
import { useSessionState } from '../../hooks/useSessionState'
import '../../components/chip.css'
import './sync.css'

/**
 * Connect the Arena log: remember the MTGA folder (Chromium), upload
 * Player.log, or drop it anywhere. Then Sync reads it in the browser.
 */
export function ConnectLog({ compact = false }: { compact?: boolean }) {
  const { logs, sync } = useServices()
  const kind = useLogSource()
  const input = useRef<HTMLInputElement>(null)
  // The folder picker can't open at a path: the guide gives the path to paste first.
  const [guide, setGuide] = useState(false)

  return (
    <div className={`connect ${compact ? 'connect--compact' : ''}`}>
      <DetailedLogsStatus />
      {kind !== 'none' && (
        <p className="connect__now">
          Reading <strong>{logs.label()}</strong>
          <button type="button" className="connect__link" onClick={() => logs.disconnect()}>Disconnect</button>
        </p>
      )}
      <div className="connect__actions">
        {logs.canPickFolder() && (
          <button type="button" className="chip chip--sm connect__primary" aria-expanded={guide} onClick={() => setGuide((g) => !g)}>
            {kind === 'folder' ? 'Choose another folder' : 'Connect the MTGA folder'}
          </button>
        )}
        <button type="button" className="chip chip--sm" onClick={() => input.current?.click()}>Upload Player.log</button>
        <input
          ref={input}
          type="file"
          accept=".log,.txt,text/plain"
          multiple
          hidden
          data-testid="log-upload"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])]
            e.target.value = ''
            if (files.length && sync.syncFiles) void sync.syncFiles(files)
          }}
        />
      </div>
      {guide && <FolderGuide onDone={() => setGuide(false)} onCancel={() => setGuide(false)} onUpload={() => input.current?.click()} />}
      <p className="muted connect__hint">Or drop Player.log anywhere on this page. It’s read in your browser and never uploaded.</p>
      {!compact && (
        <details className="connect__where">
          <summary>Where is Player.log?</summary>
          <ol>
            <li>In Arena: <strong>Options → Account → Detailed Logs (Plugin Support)</strong>, on. Restart Arena.</li>
            {LOG_LOCATIONS.map((l) => (
              <li key={l.os}>
                <strong>{l.os}:</strong> <code>{l.path}</code> <span className="muted">{l.hint}</span>
              </li>
            ))}
            <li>Player-prev.log, next to it, holds your previous session; upload both to catch older games.</li>
          </ol>
        </details>
      )}
    </div>
  )
}

const PROBLEM_TEXT: Record<string, string> = {
  'no-source': 'Connect your Arena log first.',
  'needs-permission': 'Your browser needs one click to read the MTGA folder again. Press Sync.',
  'no-detailed-logs': `That log has no game data: Detailed Logs is off. ${DETAILED_LOGS.how} Play a game, then Sync.`,
  empty: FIRST_GAMES.noMatches,
}

type FixableProblem = 'stuck' | 'no-log' | 'failed' | 'denied'
const isFolderProblem = (p: string): p is FixableProblem => p === 'stuck' || p === 'no-log' || p === 'failed' || p === 'denied'

/**
 * The fixes for a folder Sync couldn't read (live app: the Sync problem
 * dialog): pick the folder again (the picker straight away, no "Allow" first:
 * a stuck folder would hang on it), upload the log instead, or the steps.
 */
function FolderFixes({ problem }: { problem: FixableProblem }) {
  const { logs, sync } = useServices()
  const connect = useConnectFolder()
  const input = useRef<HTMLInputElement>(null)
  const [guide, setGuide] = useState(false)
  const [msg, setMsg] = useState('')
  const mac = detectOs() === 'mac'
  return (
    <>
      <p className="muted sync-problem__safe">{GAMES_SAFE}</p>
      <div className="connect__actions">
        {logs.canPickFolder() && (
          <button
            type="button"
            className="chip chip--sm connect__primary"
            onClick={async () => {
              const r = await connect(mac ? 'documents' : undefined)
              // A folder with no log is explained by the Sync that follows (this note), not twice.
              setMsg(r.result === 'no-log' ? '' : r.msg)
            }}
          >
            {problem === 'no-log' ? 'Pick another folder' : 'Pick the folder again'}
          </button>
        )}
        <button type="button" className="chip chip--sm" onClick={() => input.current?.click()}>Upload log instead</button>
        <button type="button" className="connect__link" aria-expanded={guide} onClick={() => setGuide((g) => !g)}>Show me how</button>
        <input
          ref={input}
          type="file"
          accept=".log,.txt,text/plain"
          multiple
          hidden
          data-testid="log-upload-fix"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])]
            e.target.value = ''
            if (files.length && sync.syncFiles) void sync.syncFiles(files)
          }}
        />
      </div>
      {msg && <p className="connect__msg" role="status">{msg}</p>}
      {guide && <FolderGuide onDone={() => setGuide(false)} onCancel={() => setGuide(false)} onUpload={() => input.current?.click()} />}
    </>
  )
}

/**
 * Why the last Sync saved nothing, in plain words, with the fixes; empty when
 * it worked. `only`: the problems to show (default: all but `hide`).
 * `onDismiss` adds a Dismiss button (the shell's copy can be put away).
 */
export function SyncProblemNote({ hide = [], only, role = 'alert', testId, onDismiss }: { hide?: string[]; only?: readonly string[]; role?: 'alert' | 'status'; testId?: string; onDismiss?: () => void } = {}) {
  const sync = useSyncState()
  const folder = useLogFolder()
  const p = sync.problem
  if (!p || hide.includes(p) || (only && !only.includes(p))) return null
  const dismiss = onDismiss && <button type="button" className="connect__link sync-problem__dismiss" onClick={onDismiss}>Dismiss</button>
  if (isFolderProblem(p)) {
    const t = syncProblemText(p, { folder: folder.name, mac: detectOs() === 'mac', detail: sync.problemDetail })
    return (
      <div className="sync-problem" role={role} data-testid={testId}>
        <p><strong>{t.title}.</strong> {t.body}</p>
        <FolderFixes problem={p} />
        {dismiss}
      </div>
    )
  }
  return (
    <div className="sync-problem" role={role} data-testid={testId}>
      <p>{p === 'not-saved' ? notSavedText(sync.problemDetail) : PROBLEM_TEXT[p]}</p>
      {p === 'no-source' && <ConnectLog compact />}
      {dismiss}
    </div>
  )
}

/** The problems worth saying on every page: not the routine "Allow" after a browser restart, and not "connect first" (those have their own places). */
const SHELL_PROBLEMS = ['stuck', 'no-log', 'denied', 'failed', 'no-detailed-logs', 'not-saved'] as const

/**
 * Above every page but the dashboard (which places its own note): what the
 * last Sync couldn't do, since Sync is in the top bar on every page. A status, not an
 * alert, and it can be put away: per problem, for this browser session.
 */
export function ShellSyncNote() {
  const sync = useSyncState()
  const [dismissed, setDismissed] = useSessionState<string>('acl-sync-note-dismissed', '')
  const p = sync.problem
  if (!p || p === dismissed || !(SHELL_PROBLEMS as readonly string[]).includes(p)) return null
  return <div className="shell__notes"><SyncProblemNote only={SHELL_PROBLEMS} role="status" testId="shell-sync-note" onDismiss={() => setDismissed(p)} /></div>
}
