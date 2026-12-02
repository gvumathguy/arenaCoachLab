import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Sheet } from '../../components/Sheet'
import type { LadderAccess, LadderScoring } from '../../core/models'
import { LADDER_FORMATS } from '../../core/ladders/rules'
import { useServices } from '../../core/services/appServices'
import { problem } from './parts/ladderStatus'
import '../../components/chip.css'

/**
 * Create a ladder (the live app's "Create a ladder", its first settings).
 * TODO(step 4, settings): description, phases (later formats by week), season
 * length and start (I start it / on a date), max players, minimum rank, late
 * penalty, weekly limit, matches from the Arena log; and Edit ladder.
 */
export function CreateLadderSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { ladders } = useServices()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [season, setSeason] = useState('Season 1')
  const [format, setFormat] = useState<string>(LADDER_FORMATS[0])
  const [bestOf, setBestOf] = useState<1 | 3>(1)
  const [access, setAccess] = useState<LadderAccess>('open')
  const [scoring, setScoring] = useState<LadderScoring>('elo')
  const [err, setErr] = useState('')
  async function save() {
    if (!name.trim()) return setErr('Give the ladder a name.')
    try {
      const id = await ladders.create({ name, season, format, bestOf, access, scoring })
      onClose()
      navigate(`/app/ladders/${id}`)
    } catch (e) {
      setErr(problem(e))
    }
  }
  return (
    <Sheet open={open} title="Create a ladder" onClose={onClose}>
      <label className="field"><span>Name</span><input value={name} onChange={(e) => { setName(e.target.value); setErr('') }} /></label>
      <label className="field"><span>Season</span><input value={season} onChange={(e) => setSeason(e.target.value)} /></label>
      <label className="field"><span>Format</span><select value={format} onChange={(e) => setFormat(e.target.value)}>{LADDER_FORMATS.map((f) => <option key={f}>{f}</option>)}</select></label>
      <label className="field"><span>Matches</span><select value={bestOf} onChange={(e) => setBestOf(e.target.value === '3' ? 3 : 1)}><option value="1">Best of 1</option><option value="3">Best of 3</option></select></label>
      <label className="field"><span>Who can join</span><select value={access} onChange={(e) => setAccess(e.target.value as LadderAccess)}><option value="open">Anyone</option><option value="approve">You approve</option></select></label>
      <label className="field"><span>Ranking</span><select value={scoring} onChange={(e) => setScoring(e.target.value as LadderScoring)}><option value="elo">Elo</option><option value="points">Points (3 per win)</option><option value="wager">Wager</option></select></label>
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>In the live app friends join through an invite link; here you add them by name.</p>
      {err && <p className="field__err" role="alert">{err}</p>}
      <div className="sheet__actions">
        <button type="button" className="chip chip--sm" onClick={onClose}>Cancel</button>
        <button type="button" className="chip chip--sm connect__primary" onClick={() => void save()}>Create</button>
      </div>
    </Sheet>
  )
}
