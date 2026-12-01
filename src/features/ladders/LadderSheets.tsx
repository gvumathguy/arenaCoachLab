import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Sheet } from '../../components/Sheet'
import type { Ladder } from '../../core/models'
import { useServices, useUser } from '../../core/services/appServices'
import '../../components/chip.css'

export function NewLadderSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { ladders, decks } = useServices()
  const user = useUser()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [season, setSeason] = useState('Season 1')
  const [err, setErr] = useState('')
  function save() {
    if (!name.trim()) return setErr('Give the ladder a name.')
    const you = user?.displayName ?? user?.email?.split('@')[0] ?? 'You'
    const id = ladders.create(name, season, { name: you, deckName: decks.listDecks()[0]?.name ?? '—' })
    onClose()
    navigate(`/app/ladders/${id}`)
  }
  return (
    <Sheet open={open} title="New ladder" onClose={onClose}>
      <label className="field"><span>Name</span><input value={name} onChange={(e) => { setName(e.target.value); setErr('') }} /></label>
      {err && <p className="field__err" role="alert">{err}</p>}
      <label className="field"><span>Season</span><input value={season} onChange={(e) => setSeason(e.target.value)} /></label>
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>Everyone starts at 1500. In the live app friends join through an invite link; here you add them by name.</p>
      <div className="sheet__actions">
        <button type="button" className="chip chip--sm" onClick={onClose}>Cancel</button>
        <button type="button" className="chip chip--sm connect__primary" onClick={save}>Create ladder</button>
      </div>
    </Sheet>
  )
}

/** Manage a ladder: add a player, record a result, end the season. */
export function LadderAdmin({ ladder }: { ladder: Ladder }) {
  const { ladders } = useServices()
  const [player, setPlayer] = useState('')
  const [a, setA] = useState(ladder.players[0]?.id ?? '')
  const [b, setB] = useState(ladder.players[1]?.id ?? '')
  const [winner, setWinner] = useState<'a' | 'b'>('a')
  const [msg, setMsg] = useState('')
  const [ending, setEnding] = useState(false)
  const name = (id: string) => ladder.players.find((p) => p.id === id)?.name ?? '—'
  if (ladder.ended) return <p className="muted">This ladder has ended; the standings are final.</p>
  return (
    <div className="ladder-admin">
      <form className="settings__row" onSubmit={(e) => { e.preventDefault(); ladders.addPlayer(ladder.id, player); setMsg(player.trim() ? `${player.trim()} joined.` : ''); setPlayer('') }}>
        <label className="field ladder-admin__grow"><span>Add a player</span><input value={player} onChange={(e) => setPlayer(e.target.value)} placeholder="Their Arena name" /></label>
        <button type="submit" className="chip chip--sm" disabled={!player.trim()}>Add</button>
      </form>
      {ladder.players.length >= 2 && (
        <form className="settings__row" onSubmit={(e) => {
          e.preventDefault()
          if (a === b) return setMsg('Pick two different players.')
          ladders.recordMatch(ladder.id, a, b, winner === 'a' ? a : b)
          setMsg(`Recorded: ${name(winner === 'a' ? a : b)} won.`)
        }}>
          <label className="field"><span>Player</span><select value={a} onChange={(e) => setA(e.target.value)}>{ladder.players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label className="field"><span>vs</span><select value={b} onChange={(e) => setB(e.target.value)}>{ladder.players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label className="field"><span>Winner</span><select value={winner} onChange={(e) => setWinner(e.target.value as 'a' | 'b')}><option value="a">{name(a)}</option><option value="b">{name(b)}</option></select></label>
          <button type="submit" className="chip chip--sm connect__primary">Record result</button>
        </form>
      )}
      <p role="status" className="muted" style={{ margin: 0 }}>{msg}</p>
      {!ending ? (
        <button type="button" className="chip chip--sm" onClick={() => setEnding(true)}>End ladder…</button>
      ) : (
        <div className="settings__row">
          <span>End {ladder.name}? Standings freeze for everyone.</span>
          <button type="button" className="chip chip--sm settings__yes" onClick={() => ladders.end(ladder.id)}>End it</button>
          <button type="button" className="chip chip--sm" onClick={() => setEnding(false)}>Keep going</button>
        </div>
      )}
    </div>
  )
}
