import { useState } from 'react'
import { copyText } from '../../core/download'
import { useServices } from '../../core/services/appServices'
import { LOG_PATHS, detectOs, type LogOs, type PickResult } from '../../core/services/logSource'
import { sanitize } from '../../core/coachQuota'
import { FIRST_GAMES } from '../../core/firstGames'
import { syncProblemText } from '../../core/syncProblems'
import '../../components/chip.css'
import './sync.css'

/** The folder was picked, and Chrome still never answered about it: what to try next. */
function stillStuck() {
  const t = syncProblemText('still-stuck', { mac: detectOs() === 'mac' })
  return `${t.title}. ${t.body}`
}

/**
 * Connects the folder (must run from a click): on success turns auto-sync on
 * and syncs; otherwise returns what to tell the player. A folder with no
 * Player.log yet is kept, with what is missing.
 */
export function useConnectFolder() {
  const { logs, sync, settings } = useServices()
  return async (startIn?: 'documents'): Promise<{ ok: boolean; msg: string; result: PickResult }> => {
    const result = await logs.pickFolder(startIn ? { startIn } : {})
    return { result, ...(await after(result)) }
  }
  async function after(r: PickResult): Promise<{ ok: boolean; msg: string }> {
    if (r === 'ok') {
      settings.set({ autoSync: true })
      void sync.sync()
      return { ok: true, msg: '' }
    }
    if (r === 'no-log') {
      // The folder is remembered anyway (a Mac's Documents › MTGA Logs before Arena has restarted): auto-sync picks the log up once Arena writes it.
      settings.set({ autoSync: true })
      // Sync says what is missing where Sync reports (the dashboard).
      void sync.sync()
      const mac = detectOs() === 'mac'
      return { ok: false, msg: `${FIRST_GAMES.noLog(sanitize(logs.folderName?.() || 'the folder you picked', 80), mac)}${mac ? '' : ' Wrong folder? Paste the path above into the picker’s address bar.'}` }
    }
    if (r === 'stuck') return { ok: false, msg: stillStuck() }
    if (r === 'unsupported') return { ok: false, msg: 'This browser can’t remember a folder. Use Chrome or Edge, or upload Player.log instead.' }
    return { ok: false, msg: '' }
  }
}

export function CopyPath({ path }: { path: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <span className="fguide__path">
      <code>{path}</code>
      <button
        type="button"
        className="chip chip--sm"
        onClick={async () => {
          setCopied(await copyText(path))
          setTimeout(() => setCopied(false), 2000)
        }}
      >
        {copied ? 'Copied' : 'Copy path'}
      </button>
    </span>
  )
}

/**
 * Before the folder picker opens: a browser can't open the picker at a path
 * (only Documents, Desktop and the like), so this gives the exact path to
 * paste into the picker's address bar. On a Mac, Chrome blocks Library, where
 * Arena writes its log: upload the file, or move the log with -logFile.
 */
export function FolderGuide({ onDone, onCancel, os: forcedOs, onUpload, picker = true }: { onDone?: () => void; onCancel?: () => void; os?: LogOs; onUpload?: () => void; /** False where the page has its own Connect button (the tutorial): the steps only. */ picker?: boolean }) {
  const os = forcedOs ?? detectOs()
  const connect = useConnectFolder()
  const [msg, setMsg] = useState('')
  const open = async (startIn?: 'documents') => {
    const r = await connect(startIn)
    setMsg(r.msg)
    if (r.ok) onDone?.()
  }
  return (
    <div className="fguide" role="region" aria-label="Find the MTGA folder">
      {os === 'mac' ? (
        <>
          <p>On a Mac, Arena writes its log inside <strong>Library</strong>, and Chrome doesn’t let websites open folders there. Two ways round it:</p>
          <ol>
            <li>
              <strong>Upload Player.log</strong> after you play: in the upload window press <kbd>⌘</kbd><kbd>⇧</kbd><kbd>G</kbd> and paste <CopyPath path={LOG_PATHS.mac} />
              {onUpload && <button type="button" className="chip chip--sm" onClick={onUpload}>Upload Player.log</button>}
            </li>
            <li>
              <strong>For auto-sync</strong>, have Arena write its log to Documents: make a folder named <em>MTGA Logs</em> in Documents, then add this launch option to Arena (Epic Games: Library › Arena › Manage › Launch options; Steam: Properties › Launch options), and restart Arena: <CopyPath path={LOG_PATHS.macLogFileOption} />
              <span className="muted"> (replace YOUR-NAME with your Mac user name). Then connect that folder{picker ? ':' : '.'}</span>
              {picker && <div className="fguide__actions">
                <button type="button" className="chip chip--sm connect__primary" onClick={() => void open('documents')}>Open the folder picker</button>
                <span className="muted">It opens in Documents: choose <strong>MTGA Logs</strong>.</span>
              </div>}
            </li>
          </ol>
        </>
      ) : (
        <>
          <ol>
            <li>Copy the folder’s path: <CopyPath path={LOG_PATHS.windows} /></li>
            <li>In the window that opens, click the <strong>address bar</strong> at the top, paste the path and press <kbd>Enter</kbd>.</li>
            <li>Click <strong>Select Folder</strong>, then <strong>View files</strong> when the browser asks.</li>
          </ol>
          <p className="muted fguide__note">Browsers can’t open the picker at a folder for you, and AppData is hidden, which is why the paste. Picked LocalLow or Wizards Of The Coast by mistake? That works too.{os === 'other' ? ` On a Mac the log is in ${LOG_PATHS.mac}.` : ''}</p>
          {(picker || onCancel) && <div className="fguide__actions">
            {picker && <button type="button" className="chip chip--sm connect__primary" onClick={() => void open()}>Open the folder picker</button>}
            {onCancel && <button type="button" className="connect__link" onClick={onCancel}>Cancel</button>}
          </div>}
        </>
      )}
      {os === 'mac' && onCancel && <button type="button" className="connect__link" onClick={onCancel}>Close</button>}
      {msg && <p className="connect__msg" role="status">{msg}</p>}
    </div>
  )
}
