import { PRODUCTION } from '../../../core/build'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { nowMs } from '../../../core/clock'
import { sanitize } from '../../../core/coachQuota'
import { runBy, started } from '../../../core/ladders/rules'
import type { Ladder } from '../../../core/models'
import { useServices, useUser } from '../../../core/services/appServices'
import { YOU_ID } from '../../../core/services/ladderService'
import { ConfirmSheet, type Asking } from './Confirm'
import { LadderFormSheet } from './LadderForm'
import { problem, useLadderStatus } from './ladderStatus'
import { useRunsLadder } from './useRunsLadder'

/** The organizer or an admin: picks mods and deletes the ladder (a mod can't). */
export function useOwnsLadder(ladder: Ladder): boolean {
  const user = useUser()
  return !!user?.admin || runBy(ladder, YOU_ID)
}

/**
 * Run this ladder (the live app's panel for the organizer, mods and admins):
 * Start season, Pause / Resume, End season, lock entries, Edit ladder, Delete
 * ladder, and each player's mod and remove buttons. "Add a player" is the
 * Lab's stand-in until real players can join.
 */
export function Manage({ ladder }: { ladder: Ladder }) {
  const { ladders } = useServices()
  const { run, say } = useLadderStatus()
  const navigate = useNavigate()
  const location = useLocation()
  const runs = useRunsLadder(ladder)
  const owns = useOwnsLadder(ladder)
  const [player, setPlayer] = useState('')
  const [asking, setAsking] = useState<Asking | null>(null)
  const [editing, setEditing] = useState(false)
  // Arriving from Create ladder: say what the sheet would have.
  const arrived = (location.state as { ladderSaid?: string } | null)?.ladderSaid
  useEffect(() => {
    if (arrived) say(arrived)
  }, [arrived, say])
  if (!runs) return null

  const now = nowMs()
  const active = ladder.players.filter((p) => p.status === 'active')
  const n = `${active.length} player${active.length === 1 ? '' : 's'}`
  const startSeason = () => setAsking({
    title: 'Start the season now?',
    body: `${ladder.access === 'open'
      ? `Matches start counting for the ${n} on the ladder, and new players can still join.`
      : `Entries close and the ${n} on the ladder are locked in.`} Matches already played between them since the ladder was made count too.`,
    action: 'Start season',
    go: () => void run(() => ladders.startSeason(ladder.id), 'Season started. Matches count now.'),
  })
  const endSeason = () => setAsking({
    title: 'End the season?',
    body: 'The standings freeze and no more results can be added.',
    action: 'End season',
    go: () => void ladders.setStatus(ladder.id, 'ended').then(() => navigate(`/app/ladders/${ladder.id}/results`), (e: unknown) => say(problem(e))),
  })
  const toggleMod = (id: string) => {
    const mod = ladder.mods.includes(id)
    void run(() => ladders.setMods(ladder.id, mod ? ladder.mods.filter((m) => m !== id) : [...ladder.mods, id]), mod ? 'No longer a mod.' : 'Made a mod.')
  }

  return (
    <div className="ladder-admin">
      <h3 className="ladder-admin__h">Run this ladder</h3>
      <div className="settings__row">
        {!started(ladder, now) && <button type="button" className="chip chip--sm connect__primary" onClick={startSeason}>Start season</button>}
        {ladder.status === 'active' && <button type="button" className="chip chip--sm" onClick={() => void run(() => ladders.setStatus(ladder.id, 'paused'), 'Paused.')}>Pause</button>}
        {ladder.status === 'paused' && <button type="button" className="chip chip--sm" onClick={() => void run(() => ladders.setStatus(ladder.id, 'active'), 'Running again.')}>Resume</button>}
        <button type="button" className="chip chip--sm" onClick={endSeason}>End season</button>
        {/* Lock: nobody new can join or ask to join. */}
        <button
          type="button" className={`chip chip--sm ${ladder.locked ? 'is-on' : ''}`} aria-pressed={ladder.locked}
          onClick={() => void run(() => ladders.setLocked(ladder.id, !ladder.locked), ladder.locked ? 'Unlocked. Players can join again.' : 'Locked. Nobody new can join.')}
        >{ladder.locked ? 'Locked: no new players' : 'Open to new players'}</button>
        <button type="button" className="chip chip--sm" onClick={() => setEditing(true)}>Edit ladder</button>
        {owns && <DeleteLadder ladder={ladder} />}
      </div>

      <h3 className="ladder-admin__h" id={`roster-${ladder.id}`}>Players</h3>
      <ul className="lmatches" aria-labelledby={`roster-${ladder.id}`}>
        {active.map((p) => {
          const pname = sanitize(p.name, 60)
          const owner = p.id === ladder.ownerId
          const mod = ladder.mods.includes(p.id)
          return (
            <li key={p.id} className="lmatch">
              <div className="lmatch__top">
                <span className="lroster__name">{pname}</span>
                {p.you && <span className="badge badge--live">You</span>}
                {owner && <span className="badge lroster__tag">Organizer</span>}
                {mod && <span className="badge lroster__tag">Mod</span>}
                <span className="ladder-req__actions">
                  {owns && !owner && (
                    <button type="button" className="chip chip--sm" aria-label={mod ? `Remove ${pname} as mod` : `Make ${pname} a mod`} onClick={() => toggleMod(p.id)}>{mod ? 'Remove as mod' : 'Make a mod'}</button>
                  )}
                  {!p.you && !owner && (
                    <button
                      type="button" className="chip chip--sm" aria-label={`Remove ${pname} from the ladder`}
                      onClick={() => setAsking({
                        title: `Remove ${sanitize(p.name, 40)}?`, body: 'Their matches stop counting toward the standings.', action: 'Remove', danger: true,
                        go: () => void run(() => ladders.removePlayer(ladder.id, p.id), 'Removed.'),
                      })}
                    >Remove</button>
                  )}
                </span>
              </div>
            </li>
          )
        })}
      </ul>
      {/* "Add a player" adds a made-up player: test site only (production has no dummy data). */}
      {PRODUCTION ? null : (
      <form className="settings__row" onSubmit={(e) => { e.preventDefault(); const who = sanitize(player.trim(), 60); void run(() => ladders.addPlayer(ladder.id, who), `${who} joined.`); setPlayer('') }}>
        <label className="field ladder-admin__grow"><span>Add a player</span><input value={player} onChange={(e) => setPlayer(e.target.value)} placeholder="Their Arena name" /></label>
        <button type="submit" className="chip chip--sm" disabled={!player.trim()}>Add</button>
      </form>
      )}

      <ConfirmSheet asking={asking} onClose={() => setAsking(null)} />
      <LadderFormSheet
        open={editing}
        onClose={() => setEditing(false)}
        ladder={ladder}
        onSave={async ({ startsAt: _start, ...edit }) => {
          await ladders.update(ladder.id, edit)
          setEditing(false)
          say('Ladder updated.')
        }}
      />
    </div>
  )
}

/** Delete ladder (the organizer or an admin), after asking; then back to the list. */
export function DeleteLadder({ ladder }: { ladder: Ladder }) {
  const { ladders } = useServices()
  const { say } = useLadderStatus()
  const navigate = useNavigate()
  const [asking, setAsking] = useState<Asking | null>(null)
  return (
    <>
      <button
        type="button" className="chip chip--sm settings__yes"
        onClick={() => setAsking({
          title: `Delete ${sanitize(ladder.name, 60)}?`, body: 'The ladder, its standings and every match result are removed for everyone. This can’t be undone.',
          action: 'Delete ladder', danger: true,
          // Back to the list only once it is really gone; a refusal is said here, on the ladder's page.
          go: () => void ladders.deleteLadder(ladder.id).then(() => navigate('/app/ladders'), (e: unknown) => say(problem(e))),
        })}
      >Delete ladder</button>
      <ConfirmSheet asking={asking} onClose={() => setAsking(null)} />
    </>
  )
}
