import { useRef, useState } from 'react'
import { useLogSource, useServices, useSyncState } from '../../core/services/appServices'
import { LOG_LOCATIONS } from '../../core/services/logSource'
import { DETAILED_LOGS, FIRST_GAMES } from '../../core/firstGames'
import { DetailedLogsStatus } from './DetailedLogs'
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
  const [msg, setMsg] = useState('')

  async function pick() {
    const r = await logs.pickFolder()
    if (r === 'ok') {
      setMsg('')
      void sync.sync()
    } else if (r === 'no-log') setMsg('That folder has no Player.log. Pick the MTGA folder below, with Detailed Logs on.')
    else if (r === 'unsupported') setMsg('This browser can’t remember a folder. Upload Player.log instead.')
  }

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
          <button type="button" className="chip chip--sm connect__primary" onClick={() => void pick()}>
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
      <p className="muted connect__hint">Or drop Player.log anywhere on this page. It’s read in your browser and never uploaded.</p>
      {msg && <p className="connect__msg" role="status">{msg}</p>}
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
  failed: 'The log couldn’t be read.',
}

/** Why the last Sync saved nothing, in plain words; empty when it worked. */
export function SyncProblemNote({ hide = [] }: { hide?: string[] } = {}) {
  const sync = useSyncState()
  const p = sync.problem
  if (!p || hide.includes(p)) return null
  return (
    <div className="sync-problem" role="alert">
      <p>{PROBLEM_TEXT[p]}{p === 'failed' && sync.problemDetail ? ` ${sync.problemDetail}` : ''}</p>
      {(p === 'no-source' || p === 'failed') && <ConnectLog compact />}
    </div>
  )
}
