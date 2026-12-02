import { useEffect, useMemo, useRef, useState } from 'react'
import { nowMs } from '../../../core/clock'
import { fitsLadder, logAgainstLadder, type FoundMatch } from '../../../core/ladders/ladderLog'
import { ladderEntriesLine } from '../../../core/ladders/matchNote'
import { entered, involves, resultBy } from '../../../core/ladders/rules'
import type { Ladder, LadderMatch } from '../../../core/models'
import { useServices } from '../../../core/services/appServices'
import { YOU_ID } from '../../../core/services/ladderService'
import { EnterResultSheet } from './EnterResultSheet'
import { useLadderStatus } from './ladderStatus'
import { logReport, logResultLine, matchLine, safe, useLog, useNames, when } from './memberShared'

/**
 * What needs you on this ladder (the live ladder page's three lists):
 * matches found in your Arena log that couldn't be added by themselves,
 * results you and your opponent entered differently, and results added
 * against you to confirm.
 *
 * It also does what the live page does by itself after every Sync: Direct
 * Challenges in your log against ladder players are added, a result against
 * you that your own log shows the same way is confirmed, and a result added
 * mid-match (or that your finished log now shows differently) is taken back
 * and added again.
 */
export function ResultsInbox({ ladder }: { ladder: Ladder }) {
  const { ladders, decks } = useServices()
  const { run } = useLadderStatus()
  const log = useLog()
  const nameOf = useNames(ladder)
  // To the minute: the lists below only change when the ladder or your log does.
  const now = Math.floor(nowMs() / 60_000) * 60_000
  const [entering, setEntering] = useState<LadderMatch | null>(null)
  // Which of two same-named players a found match was against (by Arena match id).
  const [picks, setPicks] = useState<Record<string, string>>({})

  // Arena matches this page already added for you (once each), the ones
  // that couldn't be, and the results already confirmed or taken back.
  const reported = useRef(new Set<string>())
  const confirmed = useRef(new Set<string>())
  const corrected = useRef(new Set<string>())
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set())
  // A taken-back result is added again on the next pass.
  const [, setPass] = useState(0)

  // Results are for approved players: someone still waiting has nothing to decide.
  const playing = ladder.players.some((p) => p.id === YOU_ID && p.status === 'active')
  const { found } = useMemo(() => logAgainstLadder(ladder, log, now, YOU_ID, nameOf), [ladder, log, now, nameOf])
  const toConfirm = playing ? ladder.matches.filter((m) => m.status === 'pending' && m.opponentId === YOU_ID) : []
  const myDisputes = playing ? ladder.matches.filter((m) => m.status === 'disputed' && involves(m, YOU_ID)) : []

  // Runs after every render on purpose (no dependency list): each step is
  // made once-only by the refs above, which also survive StrictMode's second
  // run of the effect, so a repaint or a second pass never repeats a write.
  useEffect(() => {
    if (!playing) return
    // Both logs agree (who won and the score): confirmed without a tap.
    for (const m of ladder.matches) {
      if (m.status !== 'pending' || m.opponentId !== YOU_ID || !m.arenaMatchId || confirmed.current.has(m.id)) continue
      const mine = log.byId.get(m.arenaMatchId)
      if (!mine || mine.won === null || mine.won !== (m.winnerId === YOU_ID) || mine.score !== m.score) continue
      confirmed.current.add(m.id)
      void ladders.confirm(ladder.id, m.id, true).catch(() => {})
    }
    // A result you added while the match was still being played, or that your
    // finished log now shows differently: taken back and added again right.
    // Only your own reports (never the other player's, whoever runs the
    // ladder), never one a mod corrected, and only while the right result can
    // go straight back on: the ladder takes results and the log match fits.
    for (const m of ladder.matches) {
      const id = m.arenaMatchId
      if (!id || m.reporterId !== YOU_ID || corrected.current.has(m.id) || m.editedBy) continue
      const mine = log.byId.get(id)
      if (!mine || mine.won === null) continue
      if ((m.winnerId === YOU_ID) === mine.won && m.score === mine.score) continue
      if (!fitsLadder(ladder, mine, now)) continue
      corrected.current.add(m.id)
      const again = logReport(mine, m.opponentId)
      // Marked before the delete: its repaint must not add the match a second time.
      reported.current.add(id)
      void ladders.deleteMatch(ladder.id, m.id).then(async () => {
        try {
          await ladders.reportMatch(ladder.id, again)
        } catch {
          // Refused after all: it stays under "Found in your Arena log" to add by hand.
          setFailed((s) => new Set(s).add(id))
        }
        setPass((n) => n + 1)
      }, () => {})
    }
    // Direct Challenges against ladder players add themselves; any that fail
    // stay listed below with an Add result button. One that two players could
    // own is never added by itself.
    for (const f of found) {
      const id = f.match.matchId
      if (f.candidates || reported.current.has(id)) continue
      reported.current.add(id)
      void ladders.reportMatch(ladder.id, logReport(f.match, f.opponent.id)).catch(() => setFailed((s) => new Set(s).add(id)))
    }
  })

  const foundShown = found.filter((f) => f.candidates || failed.has(f.match.matchId))
  const addFound = (f: FoundMatch, opponentId: string) =>
    void run(() => ladders.reportMatch(ladder.id, logReport(f.match, opponentId)), `Result added. It closes as soon as ${nameOf(opponentId)}’s log confirms it.`)

  const enter = (m: LadderMatch, result: { winnerId: string; score: string }) => {
    setEntering(null)
    const agree = entered(m, YOU_ID, result.winnerId, result.score).status === 'confirmed'
    void run(() => ladders.enterResult(ladder.id, m.id, result), agree ? 'You both agree. The result counts.' : 'Saved. Your results differ, so it won’t count until you agree or a mod settles it.')
  }

  if (!foundShown.length && !myDisputes.length && !toConfirm.length) return null
  const ids = { found: `found-${ladder.id}`, sort: `sort-${ladder.id}`, confirm: `confirm-${ladder.id}` }
  return (
    <div className="ladder-admin">
      {foundShown.length > 0 && (
        <div className="ladder-inbox">
          <h3 className="ladder-admin__h" id={ids.found}>Found in your Arena log</h3>
          <p className="ladder-inbox__sub">Direct Challenges against ladder players that aren’t on the ladder yet</p>
          <ul className="lmatches" aria-labelledby={ids.found}>
            {foundShown.map((f) => {
              const deck = decks.getDeck(f.match.deckId)?.name
              const picked = f.candidates ? f.candidates.find((p) => p.id === picks[f.match.matchId]) : f.opponent
              return (
                <li key={`${f.match.matchId}|${f.opponent.id}`} className="lmatch ladder-item">
                  <div className="ladder-item__text">
                    <span>{logResultLine(f.match, f.candidates ? safe(f.match.opponent) : nameOf(f.opponent.id))}</span>
                    <span className="ladder-item__sub">{[f.match.formatLabel, deck ? safe(deck, 60) : null, f.match.playedAt !== null ? when(f.match.playedAt) : null].filter(Boolean).join(' · ')}</span>
                    {f.candidates && (
                      <>
                        <span className="ladder-item__sub">{f.candidates.length === 2 ? 'Two' : 'Several'} players on this ladder go by this Arena name. Pick the one you played.</span>
                        <label className="field ladder-item__pick">
                          <span>Which opponent?</span>
                          <select value={picks[f.match.matchId] ?? ''} onChange={(e) => setPicks((p) => ({ ...p, [f.match.matchId]: e.target.value }))}>
                            <option value="">Choose a player</option>
                            {f.candidates.map((p) => <option key={p.id} value={p.id}>{nameOf(p.id)}</option>)}
                          </select>
                        </label>
                      </>
                    )}
                  </div>
                  <div className="ladder-item__actions">
                    <button type="button" className="chip chip--sm connect__primary" disabled={!picked} onClick={() => picked && addFound(f, picked.id)}>Add result</button>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      {myDisputes.length > 0 && (
        <div className="ladder-inbox">
          <h3 className="ladder-admin__h" id={ids.sort}>Results to sort out</h3>
          <p className="ladder-inbox__sub">You and your opponent entered different results, so these don’t count yet. Agree on the right one, or ask the ladder’s mods to settle it.</p>
          <ul className="lmatches" aria-labelledby={ids.sort}>
            {myDisputes.map((m) => {
              const other = m.reporterId === YOU_ID ? m.opponentId : m.reporterId
              const theirs = resultBy(m, other)
              return (
                <li key={m.id} className="lmatch ladder-item">
                  <div className="ladder-item__text">
                    <span>{ladderEntriesLine(m, nameOf)}</span>
                    {m.escalatedBy && <span className="ladder-item__sub">Raised to the mods by {m.escalatedBy === YOU_ID ? 'you' : nameOf(m.escalatedBy)}. They’ll settle it.</span>}
                  </div>
                  <div className="ladder-item__actions">
                    {theirs && <button type="button" className="chip chip--sm connect__primary" onClick={() => void run(() => ladders.enterResult(ladder.id, m.id, theirs), 'You both agree. The result counts.')}>Agree with theirs</button>}
                    <button type="button" className="chip chip--sm" onClick={() => setEntering(m)}>Change mine</button>
                    {!m.escalatedBy && <button type="button" className="chip chip--sm" onClick={() => void run(() => ladders.raiseToMods(ladder.id, m.id), 'Sent to the ladder’s mods. They’ll settle it.')}>Ask a mod</button>}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      {toConfirm.length > 0 && (
        <div className="ladder-inbox">
          <h3 className="ladder-admin__h" id={ids.confirm}>Confirm your results</h3>
          <p className="ladder-inbox__sub">Your opponent added these results. Confirm if they’re right, or enter the result you saw.</p>
          <ul className="lmatches" aria-labelledby={ids.confirm}>
            {toConfirm.map((m) => (
              <li key={m.id} className="lmatch ladder-item">
                <div className="ladder-item__text">
                  <span>{matchLine(m, nameOf)}</span>
                  <span className="ladder-item__sub">Added {when(m.reportedAt)}{m.arenaMatchId ? ' · from their Arena log' : ''}</span>
                </div>
                <div className="ladder-item__actions">
                  <button type="button" className="chip chip--sm" onClick={() => setEntering(m)}>Different result</button>
                  <button type="button" className="chip chip--sm connect__primary" onClick={() => void run(() => ladders.confirm(ladder.id, m.id, true), 'Confirmed. The standings are updated.')}>Confirm</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <EnterResultSheet ladder={ladder} match={entering} mode="player" onClose={() => setEntering(null)} onSave={enter} />
    </div>
  )
}
