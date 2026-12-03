import { useEffect, useState, type FormEvent } from 'react'
import { Sheet } from '../../components/Sheet'
import { CONTACT_LABEL, ISSUE_LIMITS, STATUS_LABEL, categoryLabel, ticketNumber, type AdminNote, type IssueMessage, type IssueStatus, type IssueTicket } from '../../core/tickets'
import { safe } from '../../core/admin/model'
import { IssueStatusChip } from '../support/IssueParts'
import { fmtMountain, useAdminCtx } from './parts'
import { PlanControl } from './PlanControl'

/** "Closed by ana@… · Nov 8, 5:40 PM MT" (live `closedByLine`). */
export const closedByLine = (t: IssueTicket) => `${t.closedByEmail ? `Closed by ${safe(t.closedByEmail, 254)}` : 'Closed by: unknown'}${t.closedAt ? ` · ${fmtMountain(t.closedAt)}` : ''}`
/** Reply by email: the player's mail address, the ticket in the subject (live `issueReplyUri`). */
export const issueReplyUri = (t: IssueTicket) => `mailto:${encodeURIComponent(t.email ?? '')}?subject=${encodeURIComponent(`Re: Arena Coach support ${ticketNumber(t)}: ${t.subject}`)}&body=${encodeURIComponent(`Hi,\n\n\n\n-- \nArena Coach support · ticket ${ticketNumber(t)}\n`)}`

function useWatch<T>(key: string, start: (on: (v: T) => void) => () => void): T | undefined {
  const [s, set] = useState<{ key: string; v?: T }>({ key: '' })
  useEffect(() => {
    if (!key) return
    return start((v) => set({ key, v }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return s.key === key ? s.v : undefined
}

/** Admins' private notes on a ticket (live AdminNotesSection): only admins see them; the author deletes their own. */
function AdminNotes({ ticketId }: { ticketId: string }) {
  const { tickets, me, notify } = useAdminCtx()
  const [notes, setNotes] = useState<AdminNote[] | null>(null)
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [n, setN] = useState(0)
  useEffect(() => {
    let live = true
    tickets.adminNotes(ticketId).then((l) => { if (live) setNotes(l) }, (e: unknown) => { if (live) setErr(String(e instanceof Error ? e.message : e)) })
    return () => { live = false }
  }, [tickets, ticketId, n])
  async function add(e: FormEvent) {
    e.preventDefault()
    try {
      await tickets.addAdminNote(ticketId, text)
      setText('')
      setN((x) => x + 1)
    } catch (x) {
      notify(`Couldn’t save the note: ${x instanceof Error ? x.message : String(x)}`, true)
    }
  }
  return (
    <div className="admin-notes">
      <h3 className="admin-sub">Admin notes</h3>
      <p className="admin-muted">Only admins see these; the user never does.</p>
      {err && <p className="admin-error">Couldn’t load the notes: {err}</p>}
      {notes?.length === 0 && <p className="admin-muted">No notes yet.</p>}
      <ul className="admin-notes__list">
        {notes?.map((x) => (
          <li key={x.id}>
            <span className="admin-muted">{safe(x.authorEmail, 254) || 'An admin'} · {fmtMountain(x.createdAt)}</span>
            <span className="admin-notes__text">{x.text}</span>
            {x.authorUid === me.uid && (
              <button type="button" className="chip chip--sm" onClick={() => { if (window.confirm('Delete this note? It is removed for every admin.')) void tickets.deleteAdminNote(ticketId, x.id).then(() => setN((k) => k + 1)) }}>Delete</button>
            )}
          </li>
        ))}
      </ul>
      <form className="admin-row" onSubmit={add}>
        <label className="field admin-grow"><span className="visually-hidden">Add a note for admins</span><textarea rows={2} maxLength={ISSUE_LIMITS.adminNote} placeholder="Add a note for admins" value={text} onChange={(e) => setText(e.target.value)} /></label>
        <button type="submit" className="chip chip--sm" disabled={!text.trim()}>Add note</button>
      </form>
    </div>
  )
}

/**
 * One ticket as admin (live IssueThreadPage with adminUid): the description and chat, a reply,
 * the status, for email tickets Reply by email and Mark replied, and the admin notes. With
 * `newFor` and no ticket: a thread the admin starts with that player on the first send.
 */
export function AdminThread({ ticketId, newFor, onClose }: { ticketId?: string; newFor?: { uid: string; who: string }; onClose: () => void }) {
  const { tickets, notify } = useAdminCtx()
  const [id, setId] = useState(ticketId ?? '')
  const t = useWatch<IssueTicket | null>(id, (on) => tickets.watchTicket(id, on))
  const messages = useWatch<IssueMessage[]>(id, (on) => tickets.watchMessages(id, on))
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  async function run(work: () => Promise<void>, done?: string) {
    setBusy(true)
    try {
      await work()
      if (done) notify(done)
    } catch (e) {
      notify(`Couldn’t update the issue: ${e instanceof Error ? e.message : String(e)}`, true)
    } finally {
      setBusy(false)
    }
  }
  function send(e: FormEvent) {
    e.preventDefault()
    const text = draft.trim()
    if (!text) return
    void run(async () => {
      if (!id && newFor) setId((await tickets.adminStartThread(newFor.uid, text)).id)
      else if (t) await tickets.adminReply(t, text)
      setDraft('')
    })
  }
  const title = !id && newFor ? `Message ${safe(newFor.who, 60)}` : t ? safe(t.subject, 60) || 'Issue' : 'Issue'
  return (
    <Sheet open title={title} onClose={onClose} wide>
      {!id && newFor ? (
        <p className="admin-muted">Start a conversation. They see it in the app right away, under Help.</p>
      ) : t === undefined ? (
        <p className="admin-muted">Loading the issue…</p>
      ) : t === null ? (
        <p>This issue isn’t available.</p>
      ) : (
        <div className="admin-thread">
          <div className="admin-row">
            <IssueStatusChip status={t.status} />
            <span className="admin-muted">{ticketNumber(t)} · {categoryLabel(t.category)} · {CONTACT_LABEL[t.contactMethod]}{t.email ? ` (${safe(t.email, 254)})` : ''}</span>
          </div>
          <p className="admin-muted">Account {t.uid} · {t.plan} · {t.device} · {t.appVersion} · {fmtMountain(t.createdAt)}</p>
          <PlanControl uid={t.uid} who={t.email ?? t.uid} />
          {t.status === 'closed' && <p className="admin-muted">{closedByLine(t)}</p>}
          <div className="admin-row">
            {t.contactMethod === 'email' && t.email && (
              <>
                <a className="chip chip--sm" href={issueReplyUri(t)}>Reply by email</a>
                <button type="button" className="chip chip--sm" disabled={busy} onClick={() => void run(() => tickets.markReplied(t), 'Marked replied')}>Mark replied</button>
              </>
            )}
            <label className="field admin-inline">
              <span>Change status</span>
              <select value={t.status} disabled={busy} onChange={(e) => { const v = e.target.value as IssueStatus; void run(() => tickets.setStatus(t, v), `Status: ${STATUS_LABEL[v]}`) }}>
                {(['open', 'in_progress', 'closed'] as IssueStatus[]).map((s) => <option key={s} value={s}>{s === 'open' && t.status === 'closed' ? 'Reopen' : STATUS_LABEL[s]}</option>)}
              </select>
            </label>
          </div>
          <ol className="issues-bubbles" aria-label="Conversation">
            {(!t.fromSupport || t.body) && <li className="issues-bubble"><span className="issues-bubble__meta">Description · {fmtMountain(t.createdAt)}</span><span className="issues-bubble__text">{t.body}</span></li>}
            {(messages ?? []).map((m) => (
              <li key={m.id} className={`issues-bubble ${m.fromAdmin ? 'issues-bubble--mine' : ''}`}><span className="issues-bubble__meta">{m.fromAdmin ? 'Arena Coach support' : 'User'} · {fmtMountain(m.at)}</span><span className="issues-bubble__text">{m.text}</span></li>
            ))}
          </ol>
          {t.contactMethod === 'email' && <p className="admin-muted">We’ll reply by email to {t.email ?? 'your address'}.</p>}
        </div>
      )}
      {(t || (!id && newFor)) && (
        <form className="admin-row" onSubmit={send}>
          <label className="field admin-grow"><span className="visually-hidden">{id ? 'Reply' : 'Message the user'}</span><textarea rows={2} maxLength={ISSUE_LIMITS.message} placeholder={id ? 'Reply' : 'Message the user'} value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
          <button type="submit" className="chip chip--sm connect__primary" disabled={busy || !draft.trim()}>Send</button>
        </form>
      )}
      {t && <AdminNotes ticketId={t.id} />}
    </Sheet>
  )
}
