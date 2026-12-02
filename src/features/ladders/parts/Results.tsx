import { useId, useState } from 'react'
import { Sheet } from '../../../components/Sheet'
import { nowMs } from '../../../core/clock'
import { logMatchProblem, narrow, type LogMatch } from '../../../core/ladders/ladderLog'
import { matchesThisWeek, takesMatches } from '../../../core/ladders/rules'
import type { Ladder } from '../../../core/models'
import { useServices } from '../../../core/services/appServices'
import { YOU_ID } from '../../../core/services/ladderService'
import { problem, useLadderStatus } from './ladderStatus'
import { Choice } from './memberParts'
import { logReport, logResultLine, safe, useLog, when } from './memberShared'

/**
 * Add a match result (the live app's dialog): pick the opponent, then the
 * match from your synced Arena log, or enter it by hand: who won and, for
 * best of 3, the score. Results against you, disputes and a mod's corrections
 * are in ResultsInbox, ModDisputes and Matches.
 */
export function Results({ ladder }: { ladder: Ladder }) {
  const [open, setOpen] = useState(false)
  const playing = ladder.players.some((p) => p.id === YOU_ID && p.status === 'active')
  if (!playing) return null
  const active = ladder.players.filter((p) => p.status === 'active').length
  return (
    <div>
      <button type="button" className="chip chip--sm connect__primary" disabled={!takesMatches(ladder, nowMs()) || active < 2} onClick={() => setOpen(true)}>Add a match result</button>
      <Sheet open={open} title="Add a match result" onClose={() => setOpen(false)}>
        {open && <Form ladder={ladder} onClose={() => setOpen(false)} />}
      </Sheet>
    </div>
  )
}

function Form({ ladder, onClose }: { ladder: Ladder; onClose: () => void }) {
  const { ladders, decks } = useServices()
  const { say } = useLadderStatus()
  const log = useLog()
  const group = useId()
  const now = nowMs()
  const opponents = ladder.players.filter((p) => p.id !== YOU_ID && p.status === 'active')
  const [oppId, setOppId] = useState('')
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [won, setWon] = useState<'won' | 'lost'>('won')
  const [score, setScore] = useState(ladder.bestOf === 3 ? '2-1' : '1-0')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const opp = opponents.find((p) => p.id === oppId)

  // Matches from your log against the opponent this season, not already on the ladder.
  const used = new Set(ladder.matches.map((m) => m.arenaMatchId))
  const fromLog: LogMatch[] = opp
    ? narrow(log.against(opp.arenaName ?? opp.name), { since: Date.parse(ladder.startsAt) }).filter((m) => !used.has(m.matchId)).slice(0, 6)
    : []
  const picked = fromLog.find((m) => m.matchId === pickedId) ?? null

  const cap = ladder.maxPerOpponentWeek
  const blocked = !opp
    ? null
    : cap > 0 && matchesThisWeek(ladder.matches, YOU_ID, opp.id, now) >= cap
      ? `You’ve played this opponent ${cap} time${cap === 1 ? '' : 's'} this week, the ladder’s limit.`
      : ladder.requireLog && !picked
        ? 'Pick the match from your Arena log (this ladder requires it).'
        : null

  async function send() {
    if (!opp) return
    setBusy(true)
    try {
      await ladders.reportMatch(ladder.id, picked ? logReport(picked, opp.id) : { opponentId: opp.id, winnerId: won === 'won' ? YOU_ID : opp.id, score })
      say('Result added. It counts once your opponent confirms.')
      onClose()
    } catch (e) {
      setErr(`Couldn’t add the result: ${problem(e)}`)
      setBusy(false)
    }
  }

  return (
    <>
      <label className="field">
        <span>Opponent</span>
        <select value={oppId} onChange={(e) => { setOppId(e.target.value); setPickedId(null); setErr('') }}>
          <option value="">Choose a player</option>
          {opponents.map((p) => {
            const name = safe(p.name)
            const arena = p.arenaName ? safe(p.arenaName) : ''
            return <option key={p.id} value={p.id}>{name}{arena && arena !== name ? ` (${arena})` : ''}</option>
          })}
        </select>
      </label>
      {opp && (
        <>
          <fieldset className="ladder-picks">
            <legend>From your Arena log</legend>
            {fromLog.length === 0 && <p className="ladder-sheet__note">No synced Direct Challenge against them this season. Challenge them in Arena (Direct Challenge), press Sync, then add the result here.</p>}
            {fromLog.map((m) => {
              const why = logMatchProblem(ladder, m, now)
              const deck = decks.getDeck(m.deckId)?.name
              return (
                <label key={m.matchId} className={`ladder-pick ${why ? 'is-off' : ''}`}>
                  <input type="radio" name={group} checked={pickedId === m.matchId} disabled={!!why} onChange={() => setPickedId(m.matchId)} />
                  <span className="ladder-pick__text">
                    <span>{logResultLine(m, safe(m.opponent))}</span>
                    <span className="ladder-pick__sub">{[deck ? safe(deck, 60) : null, m.playedAt !== null ? when(m.playedAt) : null, m.formatLabel, why].filter(Boolean).join(' · ')}</span>
                  </span>
                </label>
              )
            })}
            {!ladder.requireLog && (
              <label className="ladder-pick">
                <input type="radio" name={group} checked={!picked} onChange={() => setPickedId(null)} />
                <span className="ladder-pick__text"><span>Enter the result by hand (no rundown)</span></span>
              </label>
            )}
          </fieldset>
          {!ladder.requireLog && !picked && (
            <>
              <Choice legend="Result" value={won} onChange={setWon} options={[{ value: 'won', label: 'I won' }, { value: 'lost', label: 'I lost' }]} />
              {ladder.bestOf === 3 && <Choice legend="Games" value={score} onChange={setScore} options={[{ value: '2-0', label: '2–0' }, { value: '2-1', label: '2–1' }]} />}
            </>
          )}
        </>
      )}
      {blocked ? <p className="field__err">{blocked}</p> : <p className="ladder-sheet__note">Your opponent confirms it before it counts.</p>}
      {err && <p className="field__err" role="alert">{err}</p>}
      <div className="sheet__actions">
        <button type="button" className="chip chip--sm" onClick={onClose}>Cancel</button>
        <button type="button" className="chip chip--sm connect__primary" disabled={!opp || busy || !!blocked} onClick={() => void send()}>Add result</button>
      </div>
    </>
  )
}
