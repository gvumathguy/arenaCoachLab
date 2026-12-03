import { useEffect, useState, useSyncExternalStore } from 'react'
import { BLOCK_REASON_MAX, blockedToast, safe } from '../../core/admin/model'
import { useAdminCtx } from './parts'

/** The blocked list (re-renders when it changes; read once). */
export function useBlocked() {
  const { blocked } = useAdminCtx()
  useSyncExternalStore(blocked.subscribe, () => blocked.version)
  useEffect(() => { void blocked.ensureLoaded() }, [blocked])
  return blocked
}

const SUPPORT = 'support@arenacoach.io'
/** The note an admin sends a player they blocked (their own mail app; live `blockedNoticeUri`). */
export const blockedNoticeUri = (email: string) => `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Your Arena Coach account')}&body=${encodeURIComponent(`Hi,\n\nYour Arena Coach account has been suspended. For any correspondence, please reach out to ${SUPPORT}.\n\nArena Coach support\n`)}`

export const BlockedChip = () => <span className="admin-blocked">Blocked</span>

/**
 * Blocked / Not blocked (live BlockUserButton): a chip showing the state; pressing it asks to
 * switch (a reason for a block, shown to them). "Email them about the block" once blocked when
 * the email is known. Nothing on the admin's own row.
 */
export function BlockToggle({ uid, who, email = '' }: { uid: string; who: string; email?: string }) {
  const { me, notify } = useAdminCtx()
  const dir = useBlocked()
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  if (!uid || uid === me.uid) return null
  const blocked = dir.isBlocked(uid)
  const name = safe(who, 60) || uid
  async function go() {
    setBusy(true)
    try {
      if (blocked) await dir.unblock(uid)
      else await dir.block(uid, reason.slice(0, BLOCK_REASON_MAX))
      notify(blockedToast(name, !blocked))
      setAsking(false)
      setReason('')
    } catch (e) {
      notify(`Couldn’t ${blocked ? 'unblock' : 'block'}: ${e instanceof Error ? e.message : String(e)}`, true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <span className="admin-block">
      <button type="button" className={`chip chip--sm admin-block__chip${blocked ? ' is-blocked' : ''}`} aria-pressed={blocked} disabled={!dir.loaded || busy} title={blocked ? 'Unblock' : 'Block'} aria-label={`${blocked ? 'Blocked' : 'Not blocked'}: ${name}`} onClick={() => setAsking((a) => !a)}>
        {blocked ? 'Blocked' : 'Not blocked'}
      </button>
      {blocked && email && <a className="chip chip--sm" href={blockedNoticeUri(email)}>Email them about the block</a>}
      {asking && (
        <span className="admin-confirm" role="group" aria-label={blocked ? `Unblock ${name}?` : `Block ${name}?`}>
          <strong>{blocked ? `Unblock ${name}?` : `Block ${name}?`}</strong>
          <span className="admin-muted">
            {blocked
              ? 'They can sign in and use the app again, write tickets and share their profile (it republishes on their next sync).'
              : 'They are signed out within seconds and can’t sign in again: they see only “Your account has been blocked” with the support email. Their shared profile is taken down; no tickets or syncs until you unblock them.'}
          </span>
          {!blocked && (
            <label className="field admin-grow"><span>Reason (optional, shown to them)</span><textarea rows={2} maxLength={BLOCK_REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          )}
          <span className="admin-row">
            <button type="button" className="chip chip--sm" onClick={() => setAsking(false)}>Cancel</button>
            <button type="button" className={`chip chip--sm ${blocked ? 'connect__primary' : 'admin-danger'}`} disabled={busy} onClick={() => void go()}>{blocked ? 'Unblock' : 'Block'}</button>
          </span>
        </span>
      )}
    </span>
  )
}
