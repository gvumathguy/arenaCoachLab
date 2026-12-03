import { useEffect, useState } from 'react'
import { useServices, useUser } from '../../core/services/appServices'
import { broadcastLive, safe, BROADCAST_MAX, type Broadcast } from '../../core/admin/model'
import './admin.css'

/** Closing a message is remembered on this device, per message (live `broadcast_closed_<id>`). */
const closedKey = (id: string) => `acl-broadcast-closed-${id}`
function wasClosed(id: string) {
  try {
    return localStorage.getItem(closedKey(id)) === '1'
  } catch {
    return false
  }
}

/** The current broadcast (re-renders when it changes), for everyone signed in. */
export function useBroadcast(): Broadcast | null {
  const { admin } = useServices()
  const uid = useUser()?.uid
  const [b, setB] = useState<{ uid?: string; b: Broadcast | null }>({ b: null })
  useEffect(() => {
    if (!uid) return
    return admin.watchBroadcast((next) => setB({ uid, b: next }))
  }, [admin, uid])
  return uid && b.uid === uid ? b.b : null
}

/** At the top of the app for everyone signed in: the admin's message, with a close button (live BroadcastBanner). */
export function BroadcastBanner({ now = Date.now }: { now?: () => number }) {
  const b = useBroadcast()
  const [closed, setClosed] = useState<string | null>(null)
  if (!b || !broadcastLive(b, now()) || closed === b.id || wasClosed(b.id)) return null
  function close() {
    if (!b) return
    try {
      localStorage.setItem(closedKey(b.id), '1')
    } catch {
      /* closed for this visit only */
    }
    setClosed(b.id)
  }
  return (
    <div className="broadcast" role="status">
      <div className="broadcast__text">
        <strong>Message from Arena Coach</strong>
        <p>{safe(b.message, BROADCAST_MAX)}</p>
      </div>
      <button type="button" className="sheet__x" aria-label="Close message" onClick={close}>×</button>
    </div>
  )
}
