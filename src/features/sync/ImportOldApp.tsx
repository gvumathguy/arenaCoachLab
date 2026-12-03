import { PRODUCTION } from '../../core/build'
import { useRef, useState } from 'react'
import { importOldApp, readOldAppExport } from '../../core/import/oldAppExport'
import { useServices } from '../../core/services/appServices'
import '../../components/chip.css'
import './sync.css'

/**
 * Brings the old app's history into the Lab: Arena's log only holds recent
 * sessions, so older matches live in the old app's export (.zip from its
 * Settings › Your data › Export my data). Read in this browser, never uploaded.
 */
export function ImportOldApp() {
  const { cards, decks } = useServices()
  const input = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  async function run(files: File[]) {
    setBusy(true)
    setMsg('')
    try {
      const t = await readOldAppExport(await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))))
      const r = await importOldApp(t, cards, decks)
      setMsg(r.added ? `Added ${r.added} ${r.added === 1 ? 'game' : 'games'} from the old app${r.decks ? ` and ${r.decks} ${r.decks === 1 ? 'deck' : 'decks'} you no longer have in Arena` : ''}. ${r.total - r.added} were already here.` : `Nothing new: all ${r.total} games are already here.`)
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'That file couldn’t be read.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="import-old" data-testid="import-old-app">
      <h3 className="import-old__h">Bring your history from the old app{!PRODUCTION && <> <span className="brand__tag">Lab</span></>}</h3>
      <p className="muted">For testing before the swap: Arena’s log only keeps your recent sessions, and your older matches are in the old app. Export them there (Settings › Your data › Export my data) and choose the .zip here (or its games, decks, deck_lists and cards_per_game files, CSV or JSON). Games already synced keep their play by play. After the swap your history comes with your account, so this goes away.</p>
      <div className="settings__row">
        <button type="button" className="chip chip--sm" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Importing…' : 'Choose the export (.zip)'}</button>
        <input ref={input} type="file" accept=".zip,.json,.csv,application/zip,application/json,text/csv" multiple hidden data-testid="import-old-input"
          onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void run(f) }} />
        <span role="status" className="muted">{msg}</span>
      </div>
    </div>
  )
}
