import { useState } from 'react'
import { toCsv, toJson } from '../../core/export'
import { useMatches, useServices } from '../../core/services/appServices'
import '../../components/chip.css'
import '../analysis/analysis.css'
import '../formats.css'
import '../settings/settings.css'

type Kind = 'CSV' | 'JSON'

export function ExportPage() {
  const { decks } = useServices()
  const matches = useMatches()
  const all = decks.listDecks()
  const [kind, setKind] = useState<Kind>('CSV')
  const [deck, setDeck] = useState('all')
  const [status, setStatus] = useState('')
  const games = [...matches].filter((m) => deck === 'all' || m.deckId === deck).sort((a, b) => a.playedAt.localeCompare(b.playedAt))
  const text = kind === 'CSV' ? toCsv(games, all) : toJson(games, all)
  const preview = text.split('\n').slice(0, 14).join('\n')

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setStatus(`Copied ${games.length} games as ${kind}.`)
    } catch {
      setStatus('Copy was blocked here. Select the preview and copy it by hand.')
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: kind === 'CSV' ? 'text/csv' : 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `arena-coach-lab.${kind.toLowerCase()}`
    a.click()
    URL.revokeObjectURL(url)
    setStatus('Download started. (Shared Lab links block downloads; use Copy there.)')
  }

  return (
    <section className="container fmt">
      <header className="fmt__head">
        <p className="eyebrow">Export</p>
        <h1>Export your games</h1>
        <p className="fmt__lede">Every game as a spreadsheet-ready CSV or as JSON. The live app sells this as the Data export pack; in the Lab it's free.</p>
      </header>
      <div className="fbar">
        <div className="seg" role="group" aria-label="File type">
          {(['CSV', 'JSON'] as const).map((k) => <button key={k} type="button" className={kind === k ? 'is-on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>)}
        </div>
        <label className="sel"><span>Deck</span>
          <select value={deck} onChange={(e) => setDeck(e.target.value)}>
            <option value="all">All decks</option>
            {all.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <button type="button" className="chip" onClick={copy}>Copy {kind}</button>
        <button type="button" className="chip" onClick={download}>Download</button>
      </div>
      <p role="status" className="muted">{status}</p>
      <div className="panel-card">
        <h2 className="panel-card__h">Preview <span className="muted" style={{ fontWeight: 400 }}>· {games.length} games</span></h2>
        <pre className="export-pre" aria-label="Preview">{preview}</pre>
      </div>
    </section>
  )
}
