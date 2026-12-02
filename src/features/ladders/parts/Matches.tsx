import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Sheet } from '../../../components/Sheet'
import { gameLine } from '../../../core/analysis/matchReport'
import { nowMs } from '../../../core/clock'
import { logAgainstLadder, type LogIndex, type NotAddedMatch } from '../../../core/ladders/ladderLog'
import { ladderMatchNote, noteHover, type LadderMatchNote } from '../../../core/ladders/matchNote'
import { involves, overLimit } from '../../../core/ladders/rules'
import type { Ladder, LadderMatch } from '../../../core/models'
import { useServices } from '../../../core/services/appServices'
import { YOU_ID } from '../../../core/services/ladderService'
import { EnterResultSheet } from './EnterResultSheet'
import { useOptionalLadderStatus } from './ladderStatus'
import { NoteMark, NotePanel } from './memberParts'
import { dash, matchLine, noteLook, safe, useLog, useNames, when } from './memberShared'
import { useRunsLadder } from './useRunsLadder'

const SHOWN = 50
const NOT_ADDED_SHOWN = 10

/**
 * Every match on the ladder, newest first (the latest 50, the same Arena
 * match once): who beat whom, the score in games and whether it counts. The
 * full reason is on hover and at the top of the match's popout. Under them,
 * the matches in your Arena log against ladder players that weren't added,
 * each with why. Those who run the ladder correct a result from its row.
 */
export function Matches({ ladder }: { ladder: Ladder }) {
  const { ladders } = useServices()
  const status = useOptionalLadderStatus()
  const log = useLog()
  const nameOf = useNames(ladder)
  const runs = useRunsLadder(ladder)
  // To the minute, so the lists are worked out again only when something changes.
  const now = Math.floor(nowMs() / 60_000) * 60_000
  const [openId, setOpenId] = useState<string | null>(null)
  const [editing, setEditing] = useState<LadderMatch | null>(null)
  const [skipped, setSkipped] = useState<NotAddedMatch | null>(null)

  const listed = useMemo(() => {
    // The same Arena match is listed once, even if both players reported it.
    const seen = new Set<string>()
    return [...ladder.matches]
      .sort((a, b) => Date.parse(a.reportedAt) - Date.parse(b.reportedAt))
      .filter((m) => !m.arenaMatchId || (!seen.has(m.arenaMatchId) && !!seen.add(m.arenaMatchId)))
      .reverse()
      .slice(0, SHOWN)
  }, [ladder.matches])
  const noteOf = useMemo(() => {
    const over = overLimit(ladder, ladder.matches)
    const members = new Set(ladder.players.map((p) => p.id))
    const active = new Set(ladder.players.filter((p) => p.status === 'active').map((p) => p.id))
    return (m: LadderMatch) => ladderMatchNote(ladder, m, { overLimit: over.has(m.id), members, active, nameOf })
  }, [ladder, nameOf])
  const { notAdded } = useMemo(() => logAgainstLadder(ladder, log, now, YOU_ID, nameOf), [ladder, log, now, nameOf])

  const open = listed.find((m) => m.id === openId) ?? null
  const act = (f: () => Promise<void>, done: string) => void (status ? status.run(f, done) : f().catch(() => {}))
  const save = (m: LadderMatch, result: { winnerId: string; score: string }) => {
    setEditing(null)
    act(() => ladders.editMatch(ladder.id, m.id, result), 'Result corrected. The standings are updated.')
  }
  const remove = (m: LadderMatch) => {
    setEditing(null)
    act(() => ladders.deleteMatch(ladder.id, m.id), 'Match removed.')
  }

  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Matches</h2>
      {listed.length === 0 && notAdded.length === 0 && <p className="muted" style={{ margin: 0 }}>No match results yet.</p>}
      {listed.length > 0 && (
        <ul className="lmatches" aria-label="Matches">
          {listed.map((m) => {
            const note = noteOf(m)
            const mine = involves(m, YOU_ID)
            const loser = m.winnerId === m.reporterId ? m.opponentId : m.reporterId
            return (
              <li key={m.id} className={`ladder-row ${mine ? 'is-mine' : ''}`}>
                <button type="button" className="ladder-row__main" title={noteHover(note)} onClick={() => setOpenId(m.id)}>
                  <NoteMark look={noteLook(note, m)} />
                  <span className="ladder-row__text">
                    <span className="ladder-row__line"><strong>{nameOf(m.winnerId)}</strong> <span className="ladder-row__beat">beat</span> {nameOf(loser)}</span>
                    <span className="ladder-row__sub">{note.label} · {when(m.reportedAt)}</span>
                  </span>
                  {m.score && <span className={`ladder-row__score ${mine ? `res res--${m.winnerId === YOU_ID ? 'w' : 'l'}` : ''}`}>Games {dash(m.score)}</span>}
                </button>
                {runs && (
                  <button type="button" className="ladder-row__edit" aria-label="Correct this result" title="Correct this result" onClick={() => setEditing(m)}>
                    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 16l.8-3.4L13.6 3.8a1.4 1.4 0 012 0l.6.6a1.4 1.4 0 010 2L7.4 15.2 4 16z" /><path d="M12.4 5l2.6 2.6" /></svg>
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {notAdded.length > 0 && (
        <>
          <h3 className="ladder-admin__h ladder-skipped__h" id={`skipped-${ladder.id}`}>From your Arena log, not added</h3>
          <ul className="lmatches" aria-labelledby={`skipped-${ladder.id}`}>
            {notAdded.slice(0, NOT_ADDED_SHOWN).map((s) => (
              <li key={`${s.match.matchId}|${s.opponent.id}`} className="ladder-row ladder-row--skipped">
                <button type="button" className="ladder-row__main" title={noteHover(s.note)} onClick={() => setSkipped(s)}>
                  <NoteMark look="out" />
                  <span className="ladder-row__text">
                    <span className="ladder-row__line">{skippedLine(s, nameOf)}</span>
                    <span className="ladder-row__sub">{s.note.label} · Games {dash(s.match.score)}{s.match.playedAt !== null ? ` · ${when(s.match.playedAt)}` : ''}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <Sheet open={!!open} title={open ? matchLine(open, nameOf) : ''} onClose={() => setOpenId(null)} wide>
        {open && <MatchDetail match={open} note={noteOf(open)} log={log} reporter={nameOf(open.reporterId)} onClose={() => setOpenId(null)} />}
      </Sheet>
      <Sheet open={!!skipped} title={skipped ? skippedLine(skipped, nameOf) : ''} onClose={() => setSkipped(null)}>
        {skipped && <SkippedDetail skipped={skipped} onClose={() => setSkipped(null)} />}
      </Sheet>
      <EnterResultSheet ladder={ladder} match={editing} mode="mod" onClose={() => setEditing(null)} onSave={save} onRemove={remove} />
    </div>
  )
}

/** "You beat Rookwater", from your side of a log match. */
const skippedLine = (s: NotAddedMatch, nameOf: (id: string) => string) => {
  // Two players on one Arena name: the log's own name, since it can't say which.
  const opp = s.candidates ? safe(s.match.opponent) : nameOf(s.opponent.id)
  return s.match.won === null ? `vs ${opp}` : s.match.won ? `You beat ${opp}` : `${opp} beat you`
}

/**
 * A ladder match's popout: why it counts, then its write-up. The live app
 * saves the reporter's game-by-game rundown with the match for everyone on
 * the ladder; the Lab has no server to keep it on, so the games show when
 * the match is in your own synced log.
 */
function MatchDetail({ match: m, note, log, reporter, onClose }: { match: LadderMatch; note: LadderMatchNote; log: LogIndex; reporter: string; onClose: () => void }) {
  const { decks } = useServices()
  const mine = m.arenaMatchId ? log.byId.get(m.arenaMatchId) : undefined
  const deck = mine ? decks.getDeck(mine.deckId)?.name : undefined
  return (
    <>
      <NotePanel note={note} match={m} />
      {!m.arenaMatchId ? (
        <p className="ladder-sheet__p">This result was entered by hand, so there’s no game-by-game rundown. Matches picked from a synced Arena log show what happened in each game.</p>
      ) : mine ? (
        <>
          <p className="ladder-sheet__note">{['From your Arena log', deck ? `deck: ${safe(deck, 80)}` : null, mine.playedAt !== null ? when(mine.playedAt) : null].filter(Boolean).join(' · ')}</p>
          <ol className="ladder-games" aria-label="Game by game">
            {mine.games.map((g, i) => <li key={g.id}>Game {i + 1}: {gameLine(g)}</li>)}
          </ol>
          {decks.getMatch(mine.matchId).length > 0 && <Link className="ladder-sheet__link" to={`/app/matches/${encodeURIComponent(mine.matchId)}`}>Open the full match</Link>}
        </>
      ) : (
        <p className="ladder-sheet__p">From {reporter}’s Arena log{m.playedAt ? ` · ${when(m.playedAt)}` : ''}. The game-by-game rundown stays with the player whose log it came from: the Lab keeps ladders in this browser, so another player’s games can’t be shown here.</p>
      )}
      <p className="ladder-sheet__note">Added {when(m.reportedAt)}</p>
      <div className="sheet__actions"><button type="button" className="chip chip--sm" onClick={onClose}>Close</button></div>
    </>
  )
}

function SkippedDetail({ skipped: s, onClose }: { skipped: NotAddedMatch; onClose: () => void }) {
  const { decks } = useServices()
  const deck = decks.getDeck(s.match.deckId)?.name
  const m = s.match
  return (
    <>
      <NotePanel note={s.note} />
      <p className="ladder-sheet__note">{['From your Arena log', m.formatLabel, `games ${dash(m.score)}`, deck ? `deck: ${safe(deck, 80)}` : null, m.playedAt !== null ? when(m.playedAt) : null].filter(Boolean).join(' · ')}</p>
      <div className="sheet__actions"><button type="button" className="chip chip--sm" onClick={onClose}>Close</button></div>
    </>
  )
}
