import { useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { BROADCAST_MAX, BROADCAST_SHOW_MS, broadcastLive, safe } from '../../core/admin/model'
import { useBroadcast } from './BroadcastBanner'
import { Card, useAdminCtx } from './parts'

const ago = (ms: number) => (ms < 60_000 ? 'just now' : ms < 3_600_000 ? `${Math.floor(ms / 60_000)} min ago` : `${Math.floor(ms / 3_600_000)} h ago`)
const left = (ms: number) => (ms >= 3_600_000 ? `${Math.floor(ms / 3_600_000)} h` : `${Math.min(60, Math.max(1, Math.floor(ms / 60_000)))} min`)

/** Admin › Message everyone (live BroadcastCard): one message at a time, 280 characters, confirm, take down. */
export function BroadcastCard() {
  const { admin, notify, now } = useAdminCtx()
  const b = useBroadcast()
  const [text, setText] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const t = now()
  const live = !!b && broadcastLive(b, t)
  async function run(work: () => Promise<void>, done: string) {
    setBusy(true)
    try {
      await work()
      notify(done)
    } catch (e) {
      notify(`Couldn’t send: ${e instanceof Error ? e.message : String(e)}`, true)
    } finally {
      setBusy(false)
    }
  }
  const msg = text.trim()
  return (
    <Card id="admin-broadcast" title="Message everyone" sub="A note at the top of every signed-in player’s screen for 24 hours, until they close it" tone="petrol">
      <div className="admin-broadcast__now">
        <strong>{live ? 'Showing now' : 'Nothing showing'}</strong>
        {live && b ? (
          <>
            <p>{safe(b.message, BROADCAST_MAX)}</p>
            <p className="admin-muted">Sent {ago(t - Date.parse(b.sentAt))} · stops showing in {left(Date.parse(b.sentAt) + BROADCAST_SHOW_MS - t)}</p>
            <button type="button" className="chip chip--sm" disabled={busy} onClick={() => void run(() => admin.clearBroadcast(), 'Message taken down.')}>Take it down</button>
          </>
        ) : (
          <p className="admin-muted">Players see no message. Write one below to reach everyone signed in.</p>
        )}
      </div>
      <form className="admin-broadcast__form" onSubmit={(e) => { e.preventDefault(); if (msg) setConfirm(true) }}>
        <label className="field admin-grow">
          <span>{live ? 'New message (replaces the one showing)' : 'Message'}</span>
          <textarea rows={2} maxLength={BROADCAST_MAX} value={text} placeholder="e.g. Arena Coach will be down for maintenance at 9 PM MT for 10 minutes." onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="admin-row admin-row--end">
          <span className="admin-muted num">{text.length}/{BROADCAST_MAX}</span>
          <button type="submit" className="chip chip--sm connect__primary" disabled={busy || !msg}>Send to everyone</button>
        </div>
      </form>
      <Sheet open={confirm} title="Message everyone signed in?" onClose={() => setConfirm(false)}>
        <p>“{msg}”</p>
        <p className="admin-muted">It shows at the top of every signed-in player’s screen until they close it.</p>
        <div className="admin-row admin-row--end">
          <button type="button" className="chip chip--sm" onClick={() => setConfirm(false)}>Cancel</button>
          <button type="button" className="chip chip--sm connect__primary" onClick={() => { setConfirm(false); void run(async () => { await admin.sendBroadcast(msg); setText('') }, 'Sent to everyone signed in.') }}>Send</button>
        </div>
      </Sheet>
    </Card>
  )
}
