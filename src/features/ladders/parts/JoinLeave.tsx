import { useState } from 'react'
import { Sheet } from '../../../components/Sheet'
import { nowMs } from '../../../core/clock'
import { clampLatePct, daysLateAt, entriesClose, latePenaltyAt, playStarts, rankAllows, takesEntries, WAGER_START } from '../../../core/ladders/rules'
import type { Ladder } from '../../../core/models'
import { currentRank } from '../../../core/ranks'
import { useServices } from '../../../core/services/appServices'
import { YOU_ID } from '../../../core/services/ladderService'
import { useLadderStatus } from './ladderStatus'
import { safe, whenZone } from './memberShared'
import { decklistFormatAt } from '../../../core/ladders/decklist'
import { DecklistSheet, DECKLIST_UNCHECKED } from './Decklists'

/**
 * Your place on the ladder (the live app's Join button): join an open ladder
 * or ask to join one the organizer approves, with the warning when you'd
 * join late; leave, or cancel a request that's still waiting.
 */
export function JoinLeave({ ladder }: { ladder: Ladder }) {
  const { ladders, decks } = useServices()
  const { run, say } = useLadderStatus()
  const [asking, setAsking] = useState<'late' | 'leave' | null>(null)
  // Decklist required: joining asks for the list first (the organizer side's sheet).
  const [listing, setListing] = useState(false)
  const now = nowMs()
  const me = ladder.players.find((p) => p.id === YOU_ID)
  // The organizer needs nobody's approval on their own ladder.
  const open = ladder.access === 'open' || ladder.ownerId === YOU_ID

  if (me) {
    const active = me.status === 'active'
    const leave = () => {
      setAsking(null)
      void run(() => ladders.leave(ladder.id), active ? 'You’ve left the ladder.' : 'Request cancelled.')
    }
    return (
      <div>
        <button type="button" className="chip chip--sm" onClick={() => setAsking('leave')}>{active ? 'Leave' : 'Request pending · Cancel'}</button>
        <Sheet open={asking === 'leave'} title={active ? `Leave ${safe(ladder.name, 60)}?` : 'Cancel your request?'} onClose={() => setAsking(null)}>
          <p className="ladder-sheet__p">{active ? 'Your confirmed matches stop counting toward the standings.' : 'You can ask again later.'}</p>
          <div className="sheet__actions">
            <button type="button" className="chip chip--sm" onClick={() => setAsking(null)}>Cancel</button>
            <button type="button" className={`chip chip--sm ${active ? 'settings__yes' : 'connect__primary'}`} onClick={leave}>{active ? 'Leave' : 'Cancel request'}</button>
          </div>
        </Sheet>
      </div>
    )
  }

  const full = ladder.players.filter((p) => p.status === 'active').length >= ladder.maxPlayers
  const close = entriesClose(ladder)
  const label = ladder.locked ? 'Locked' : close !== null && now >= close ? 'Entries closed' : full ? 'Ladder full' : open ? 'Join ladder' : 'Ask to join'
  // Your Arena rank as the last Sync saw it (ladder formats are all Constructed).
  const myTier = () => currentRank(decks.ranks(), 'Constructed')?.tier ?? null
  const pct = latePenaltyAt(ladder, now)
  const days = daysLateAt(ladder, now)
  const perDay = clampLatePct(ladder.latePenaltyPct)
  const wager = ladder.scoring === 'wager'
  const started = whenZone(playStarts(ladder))

  const join = () => {
    setAsking(null)
    if (ladder.requireDecklist) return setListing(true)
    void run(() => ladders.join(ladder.id, { rank: myTier() }), open ? 'You’re on the ladder.' : 'Request sent to the organizer.')
  }
  const onJoin = () => {
    if (!rankAllows(ladder, myTier())) return say(`This ladder needs ${ladder.minRank} rank or higher. Sync after a ranked game to update your rank.`)
    // Joining late: say plainly how much less your wins count, before you join.
    if (pct > 0) setAsking('late')
    else join()
  }
  return (
    <div>
      <button type="button" className="chip chip--sm connect__primary" disabled={!takesEntries(ladder, now) || full} onClick={onJoin}>{label}</button>
      <Sheet open={asking === 'late'} title={`You’d join ${days} day${days === 1 ? '' : 's'} late`} onClose={() => setAsking(null)}>
        {wager ? (
          <>
            <p className="ladder-sheet__p">This ladder started {started}. Players who join more than 24 hours after the start begin with {perDay}% fewer ladder points for each day late.</p>
            <p className="ladder-sheet__p">If you join now, you start with {Math.round((WAGER_START * (100 - pct)) / 100)} points instead of {WAGER_START} ({pct}% fewer). The penalty grows by {perDay}% each day you wait.</p>
          </>
        ) : (
          <>
            <p className="ladder-sheet__p">This ladder started {started}. Players who join more than 24 hours after the start have their wins count {perDay}% less for each day late.</p>
            <p className="ladder-sheet__p">If you join now, every win you get on this ladder counts {pct}% less than everyone else’s, for the whole season. The penalty grows by {perDay}% each day you wait.</p>
          </>
        )}
        <div className="sheet__actions">
          <button type="button" className="chip chip--sm" onClick={() => setAsking(null)}>Not now</button>
          <button type="button" className="chip chip--sm connect__primary" onClick={join}>{wager ? `Join with ${pct}% fewer points` : `Join with ${pct}% less`}</button>
        </div>
      </Sheet>
      <DecklistSheet
        open={listing} onClose={() => setListing(false)} ladder={ladder} format={decklistFormatAt(ladder, now)}
        action={open ? 'Check and join' : 'Check and ask to join'}
        onSend={async (text) => {
          await ladders.join(ladder.id, { rank: myTier(), decklist: text })
          setListing(false)
          say(`${open ? 'You’re on the ladder.' : 'Request sent to the organizer.'} ${DECKLIST_UNCHECKED}`)
        }}
      />
    </div>
  )
}
