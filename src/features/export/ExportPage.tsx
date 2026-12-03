import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { dateSpan, EXPORT_COLUMNS, exportRows, fileSize, fromBackup, toBackup, toCsv, toJson, type ExportRow } from '../../core/export'
import { LedgerArt } from '../../components/HeaderArt'
import './export.css'
import { downloadText } from '../../core/download'
import { useRef } from 'react'
import { useDataSource, useMatches, usePlan, useServices } from '../../core/services/appServices'
import { Link } from 'react-router'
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
  const source = useDataSource()
  const billing = usePlan()
  // Exporting your own games uses a data export credit (live: $1.99 each, 50 a year with All access, 1 in the trial). Demo games are free.
  const [paidFor, setPaidFor] = useState('')
  const key = `${kind}|${deck}|${matches.length}`
  function allowed(): boolean {
    if (source !== 'player' || paidFor === key) return true
    if (billing.useExportCredit()) {
      setPaidFor(key)
      return true
    }
    setStatus('')
    setNeedCredit(true)
    return false
  }
  const [needCredit, setNeedCredit] = useState(false)
  const games = [...matches].filter((m) => deck === 'all' || m.deckId === deck).sort((a, b) => a.playedAt.localeCompare(b.playedAt))
  const text = kind === 'CSV' ? toCsv(games, all) : toJson(games, all)
  const preview = text.split('\n').slice(0, 14).join('\n')
  // The size of the file Download writes (UTF-8 bytes).
  const size = fileSize(new Blob([text]).size)
  const sample = exportRows(games.slice(0, PREVIEW_ROWS), all)

  async function copy() {
    if (!allowed()) return
    try {
      await navigator.clipboard.writeText(text)
      setStatus(`Copied ${games.length} games as ${kind}.`)
    } catch {
      setStatus('Copy was blocked here. Select the preview and copy it by hand.')
    }
  }
  function download() {
    if (!allowed()) return
    downloadText(`arena-coach-games.${kind.toLowerCase()}`, text, kind === 'CSV' ? 'text/csv' : 'application/json')
    setStatus('Download started. (Shared Lab links block downloads; use Copy there.)')
  }
  const restoreInput = useRef<HTMLInputElement>(null)
  const [backupStatus, setBackupStatus] = useState('')
  function backup() {
    downloadText(`arena-coach-backup-${new Date().toISOString().slice(0, 10)}.json`, toBackup(all, matches), 'application/json')
    setBackupStatus(`Backup of ${all.length} decks and ${matches.length} games started downloading.`)
  }
  async function restore(file: File) {
    try {
      const data = fromBackup(await file.text())
      const added = decks.importData?.(data) ?? 0
      setBackupStatus(`Restored ${data.decks.length} decks and ${added} new games into your games.`)
    } catch (e) {
      setBackupStatus(e instanceof Error ? e.message : 'That backup couldn’t be read.')
    }
  }

  return (
    <section className="container fmt">
      <PageHeader
        title="Export your games"
        lede="Every game as a spreadsheet-ready CSV or as JSON. Demo games export free; your own games use a data export, as in the live app."
        art={<LedgerArt />}
      >
        <Manifest span={dateSpan(games)} />
      </PageHeader>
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
        <button type="button" className="chip export-download" onClick={download} aria-label={`Download ${kind} (${size})`}>Download<span className="export-download__size" aria-hidden="true"> · {size}</span></button>
      </div>
      <p role="status" className="muted">{status}</p>
      {source === 'player' && !billing.complimentary?.() && (
        <p className="muted">Exporting your games uses one data export · <span className="num">{billing.state().exportCredits}</span> left{paidFor === key ? ' · this export is paid for' : ''}</p>
      )}
      {needCredit && (
        <div className="sync-problem" role="alert">
          <p>{billing.offersPurchases() ? 'You have no data exports left.' : 'Sign in to export your games.'} <Link className="connect__link" to={billing.offersPurchases() ? '/app/plans' : '/app/account'}>{billing.offersPurchases() ? 'Get one for $1.99, or start the free trial' : 'Sign in'}</Link></p>
        </div>
      )}
      <div className="panel-card export-preview">
        {kind === 'CSV' ? <>
          <h2 className="panel-card__h">Preview <span className="muted export-preview__count">· first {sample.length} of {games.length.toLocaleString('en')} games</span></h2>
          <ul className="export-cols" aria-label="Columns in the file">
            {EXPORT_COLUMNS.slice(0, SHOWN_COLUMNS).map((c) => <li key={c}>{c}</li>)}
            {EXPORT_COLUMNS.length > SHOWN_COLUMNS && <li title={EXPORT_COLUMNS.slice(SHOWN_COLUMNS).join(', ')}>+{EXPORT_COLUMNS.length - SHOWN_COLUMNS} more</li>}
          </ul>
          {sample.length > 0 ? (
            <div className="export-table-wrap">
              <table className="export-table" aria-label="Preview">
                <thead><tr>{PREVIEW_COLS.map((c) => <th key={c.key} scope="col" className={c.phone ? undefined : 'export-table__wide'}>{c.label}</th>)}</tr></thead>
                <tbody>
                  {sample.map((r, i) => (
                    <tr key={i}>
                      {PREVIEW_COLS.map((c) => {
                        const v = c.value(r)
                        const tone = c.key === 'result' ? (v === 'win' ? 'is-win' : v === 'loss' ? 'is-loss' : '') : ''
                        return <td key={c.key} className={`${c.phone ? '' : 'export-table__wide'} ${tone}`}>{v}</td>
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="muted">No games to export yet.</p>}
          <p className="muted export-preview__note">Win and loss are words in the file; the tint is only in this preview.</p>
        </> : <>
          <h2 className="panel-card__h">Preview <span className="muted export-preview__count">· {games.length.toLocaleString('en')} games</span></h2>
          <pre className="export-pre" aria-label="Preview">{preview}</pre>
        </>}
      </div>
      <div className="panel-card">
        <h2 className="panel-card__h">Backup and restore</h2>
        <p className="muted">Everything (decks with their lists, and every game) in one file, to keep or move to another browser. Restoring adds to your games; nothing is replaced.</p>
        <div className="settings__row">
          <button type="button" className="chip chip--sm" onClick={backup}>Download backup</button>
          <button type="button" className="chip chip--sm" onClick={() => restoreInput.current?.click()}>Restore a backup</button>
          <input ref={restoreInput} type="file" accept="application/json,.json" hidden data-testid="restore-input"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void restore(f) }} />
        </div>
        <p role="status" className="muted">{backupStatus}</p>
      </div>
    </section>
  )
}

/** What an export holds, counted from your data: games, matches, decks, opponents, and the days the export covers. */
function Manifest({ span }: { span: string }) {
  const { decks } = useServices()
  const matches = useMatches()
  const matchIds = new Set(matches.map((m) => m.matchId ?? m.id))
  const opponents = new Set(matches.map((m) => m.opponentName ?? m.opponentArchetype).filter(Boolean))
  const items: [string, number][] = [['games', matches.length], ['matches', matchIds.size], ['decks', decks.listDecks().length], ['opponents', opponents.size]]
  return (
    <ul className="manifest" aria-label="What an export holds">
      {items.map(([k, n]) => <li key={k}><span className="num">{n.toLocaleString('en')}</span> {k}</li>)}
      {span && <li>{span}</li>}
    </ul>
  )
}

/** Rows in the CSV preview table, and its columns (phones keep date, deck and result). */
const PREVIEW_ROWS = 6
const SHOWN_COLUMNS = 8
const PREVIEW_COLS: { key: string; label: string; phone?: boolean; value: (r: ExportRow) => string | number }[] = [
  { key: 'date', label: 'date', phone: true, value: (r) => r.date },
  { key: 'deck', label: 'deck', phone: true, value: (r) => r.deck },
  { key: 'format', label: 'format', value: (r) => r.format },
  { key: 'result', label: 'result', phone: true, value: (r) => r.result },
  { key: 'play', label: 'play', value: (r) => r.play },
  { key: 'opponent', label: 'opponent', value: (r) => r.opponent_archetype || r.opponent_deck_type },
  { key: 'turns', label: 'turns', value: (r) => r.turns },
]
