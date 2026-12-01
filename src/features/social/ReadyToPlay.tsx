import { useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { useReady, useServices } from '../../core/services/appServices'
import { READY_FORMATS, READY_NOTE_MAX, readyBo1Only, readyLabel, type ReadyBo, type ReadyFormat } from '../../core/services/socialService'
import '../../components/chip.css'
import './social.css'

/** "Ready to play": show friends you're up for a game for the next hour, and see who else is. */
export function ReadyToPlay() {
  const { ready } = useServices()
  const state = useReady()
  const [open, setOpen] = useState(false)
  const [format, setFormat] = useState<ReadyFormat>(state?.format ?? 'Any')
  const [bo, setBo] = useState<ReadyBo>(state?.bestOf ?? 0)
  const [note, setNote] = useState(state?.note ?? '')
  return (
    <>
      <button type="button" className={`chip chip--sm ready-btn ${state ? 'is-on' : ''}`} onClick={() => setOpen(true)} aria-pressed={!!state}>
        <span className="ready-btn__dot" aria-hidden="true" />{state ? `Ready · ${readyLabel(state.format, state.bestOf)}` : 'Ready to play'}
      </button>
      <Sheet open={open} title="Ready to play" onClose={() => setOpen(false)}>
        <p className="muted" style={{ margin: 0 }}>Friends in your ladders see you’re up for a game for the next hour.</p>
        <label className="field"><span>Format</span>
          <select value={format} onChange={(e) => { const f = e.target.value as ReadyFormat; setFormat(f); if (readyBo1Only(f)) setBo(1) }}>{READY_FORMATS.map((f) => <option key={f}>{f}</option>)}</select>
        </label>
        <div className="seg" role="radiogroup" aria-label="Best of">
          {([0, 1, 3] as const).map((b) => (
            <button key={b} type="button" role="radio" aria-checked={bo === b} disabled={readyBo1Only(format) && b !== 1} className={bo === b ? 'is-on' : ''} onClick={() => setBo(b)}>{b === 0 ? 'Either' : `Bo${b}`}</button>
          ))}
        </div>
        <label className="field"><span>Note (optional)</span><input value={note} maxLength={READY_NOTE_MAX} onChange={(e) => setNote(e.target.value)} placeholder="testing a new list" /></label>
        <div className="sheet__actions">
          {state && <button type="button" className="chip chip--sm grow" onClick={() => { ready.clear(); setOpen(false) }}>Not ready any more</button>}
          <button type="button" className="chip chip--sm connect__primary" onClick={() => { ready.set(format, bo, note); setOpen(false) }}>{state ? 'Update' : 'I’m ready'}</button>
        </div>
        <div>
          <h3 className="ready__h">Friends ready now</h3>
          <ul className="ready__list">
            {ready.others().map((p) => <li key={p.name}><strong>{p.name}</strong> <span className="muted">{readyLabel(p.format, p.bestOf)}{p.note ? ` · “${p.note}”` : ''}</span></li>)}
          </ul>
          <p className="muted" style={{ fontSize: 13 }}>Lab: these friends are made up.</p>
        </div>
      </Sheet>
    </>
  )
}
