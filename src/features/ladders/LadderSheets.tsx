import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Sheet } from '../../components/Sheet'
import type { Ladder } from '../../core/models'
import { nowMs } from '../../core/clock'
import { isOver, modBy, takesMatches, validScores } from '../../core/ladders/rules'
import { useServices, useUser } from '../../core/services/appServices'
import { LadderError, YOU_ID } from '../../core/services/ladderService'
import '../../components/chip.css'

/** A refused action's message (the live app's words), or a generic one. */
const problem = (e: unknown) => (e instanceof LadderError ? e.message : 'Couldn’t do that. Try again.')

export function NewLadderSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { ladders } = useServices()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [season, setSeason] = useState('Season 1')
  const [err, setErr] = useState('')
  async function save() {
    if (!name.trim()) return setErr('Give the ladder a name.')
    try {
      const id = await ladders.create({ name, season })
      onClose()
      navigate(`/app/ladders/${id}`)
    } catch (e) {
      setErr(problem(e))
    }
  }
  return (
    <Sheet open={open} title="New ladder" onClose={onClose}>
      <label className="field"><span>Name</span><input value={name} onChange={(e) => { setName(e.target.value); setErr('') }} /></label>
      {err && <p className="field__err" role="alert">{err}</p>}
      <label className="field"><span>Season</span><input value={season} onChange={(e) => setSeason(e.target.value)} /></label>
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>Everyone starts at 1500. In the live app friends join through an invite link; here you add them by name.</p>
      <div className="sheet__actions">
        <button type="button" className="chip chip--sm" onClick={onClose}>Cancel</button>
        <button type="button" className="chip chip--sm connect__primary" onClick={() => void save()}>Create ladder</button>
      </div>
    </Sheet>
  )
}

/** Manage a ladder: report a result (players), add a player and end the season (the organizer and mods). */
export function LadderAdmin({ ladder }: { ladder: Ladder }) {
  const { ladders } = useServices()
  const user = useUser()
  const opponents = ladder.players.filter((p) => !p.you && p.status === 'active')
  const [player, setPlayer] = useState('')
  const [opp, setOpp] = useState(opponents[0]?.id ?? '')
  const [winner, setWinner] = useState<'you' | 'them'>('you')
  const [msg, setMsg] = useState('')
  const [ending, setEnding] = useState(false)
  const now = nowMs()
  const runs = !!user?.admin || modBy(ladder, YOU_ID)
  const playing = ladder.players.some((p) => p.you && p.status === 'active')
  const name = (id: string) => ladder.players.find((p) => p.id === id)?.name ?? '—'
  const run = (f: () => Promise<void>, done: string) => f().then(() => setMsg(done), (e: unknown) => setMsg(problem(e)))
  if (isOver(ladder, now)) return <p className="muted">This ladder has ended; the standings are final.</p>
  return (
    <div className="ladder-admin">
      {runs && (
        <form className="settings__row" onSubmit={(e) => { e.preventDefault(); const n = player.trim(); void run(() => ladders.addPlayer(ladder.id, n), `${n} joined.`); setPlayer('') }}>
          <label className="field ladder-admin__grow"><span>Add a player</span><input value={player} onChange={(e) => setPlayer(e.target.value)} placeholder="Their Arena name" /></label>
          <button type="submit" className="chip chip--sm" disabled={!player.trim()}>Add</button>
        </form>
      )}
      {playing && opponents.length > 0 && takesMatches(ladder, now) && (
        <form className="settings__row" onSubmit={(e) => {
          e.preventDefault()
          const o = opponents.some((p) => p.id === opp) ? opp : opponents[0].id
          const w = winner === 'you' ? YOU_ID : o
          void run(() => ladders.reportMatch(ladder.id, { opponentId: o, winnerId: w, score: validScores(ladder.bestOf)[0] }), `Recorded: ${name(w)} won. It counts once ${name(o)} confirms.`)
        }}>
          <label className="field"><span>Opponent</span><select value={opp} onChange={(e) => setOpp(e.target.value)}>{opponents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label className="field"><span>Winner</span><select value={winner} onChange={(e) => setWinner(e.target.value as 'you' | 'them')}><option value="you">You</option><option value="them">{name(opp)}</option></select></label>
          <button type="submit" className="chip chip--sm connect__primary">Record result</button>
        </form>
      )}
      <p role="status" className="muted" style={{ margin: 0 }}>{msg}</p>
      {runs && (!ending ? (
        <button type="button" className="chip chip--sm" onClick={() => setEnding(true)}>End ladder…</button>
      ) : (
        <div className="settings__row">
          <span>End {ladder.name}? Standings freeze for everyone.</span>
          <button type="button" className="chip chip--sm settings__yes" onClick={() => void run(() => ladders.setStatus(ladder.id, 'ended'), 'Season ended.')}>End it</button>
          <button type="button" className="chip chip--sm" onClick={() => setEnding(false)}>Keep going</button>
        </div>
      ))}
    </div>
  )
}
