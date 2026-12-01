import { useState } from 'react'
import { useAdmin, useUser } from '../../core/services/appServices'
import './admin.css'

/** The admin's message to everyone, at the top of the screen for signed-in players until they close it. */
export function BroadcastBanner() {
  const admin = useAdmin()
  const user = useUser()
  const note = admin.broadcast()
  const [closed, setClosed] = useState<string | null>(null)
  if (!user || !note || closed === note.until) return null
  return (
    <div className="broadcast" role="status">
      <p>{note.text}</p>
      <button type="button" className="sheet__x" aria-label="Close message" onClick={() => setClosed(note.until)}>×</button>
    </div>
  )
}
