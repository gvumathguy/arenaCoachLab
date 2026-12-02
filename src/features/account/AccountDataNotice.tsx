import { useState } from 'react'
import { useCloud, useServices } from '../../core/services/appServices'
import '../../components/chip.css'
import '../sync/sync.css'

/**
 * Under the page header, only with the real backend: the account's games
 * could not be read or saved (with Try again), or this browser holds games
 * from before accounts that the player may add to theirs. Those are never
 * uploaded without this Yes.
 */
export function AccountDataNotice() {
  const { decks } = useServices()
  const cloud = useCloud()
  const [busy, setBusy] = useState(false)
  if (cloud.state === 'error') {
    return (
      <div className="reconnect" role="alert">
        <p>{cloud.error ?? 'Your account’s games could not be loaded.'}</p>
        <div className="reconnect__actions">
          <button type="button" className="chip chip--sm reconnect__btn" onClick={() => decks.retryCloud?.()}>Try again</button>
        </div>
      </div>
    )
  }
  const offer = cloud.offer
  if (!offer) return null
  const games = `${offer.games} ${offer.games === 1 ? 'game' : 'games'}`
  return (
    <div className="reconnect" role="region" aria-label="Games in this browser">
      <p>This browser holds {games} synced as {offer.playerName ?? 'an Arena account of yours'} before you had an account. Add them to your account?</p>
      <div className="reconnect__actions">
        <button type="button" className="chip chip--sm reconnect__btn" disabled={busy} onClick={() => { setBusy(true); void decks.acceptLocalOffer?.().finally(() => setBusy(false)) }}>Add them to my account</button>
        <button type="button" className="connect__link" disabled={busy} onClick={() => decks.declineLocalOffer?.()}>No, leave them</button>
      </div>
    </div>
  )
}
