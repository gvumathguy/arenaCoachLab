import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { useServices } from '../../core/services/appServices'
import { CONTACT_LABEL, ISSUE_LIMITS, categoryLabel, isUnread, ticketNumber } from '../../core/tickets'
import { IssueStatusChip } from './IssueParts'
import { cut, issueWhen, shown } from './issueText'
import { useTicket, useTicketMessages } from './useTickets'
import '../../components/button.css'
import '../../components/chip.css'
import './issues.css'

/** One chat bubble (live `_Bubble`): who and when above the text. */
function Bubble({ label, at, text, mine }: { label: string; at?: string; text: string; mine: boolean }) {
  return (
    <li className={`issues-bubble ${mine ? 'issues-bubble--mine' : ''}`}>
      <span className="issues-bubble__meta">{label}{at ? ` · ${issueWhen(at)}` : ''}</span>
      <span className="issues-bubble__text">{shown(text, ISSUE_LIMITS.body)}</span>
    </li>
  )
}

/** Settings › Your issues › one issue (live IssueThreadPage, the player's view). */
export function IssueThreadPage() {
  const { ticketId = '' } = useParams()
  const { tickets } = useServices()
  const ticket = useTicket(ticketId)
  const messages = useTicketMessages(ticketId)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null)
  const [announce, setAnnounce] = useState('')
  const marked = useRef('')
  const t = ticket.value

  // Read: lastSeenAt on the ticket, once per new reply from support (a later reply marks again).
  useEffect(() => {
    if (!t || !isUnread(t)) return
    const key = `${t.id}|${t.lastAdminReplyAt}`
    if (marked.current === key) return
    marked.current = key
    void tickets.markSeen(t.id).catch(() => {})
  }, [t, tickets])

  // Screen readers hear support's replies that arrive while the thread is open; not the ones
  // already there when it opened, and not the player's own.
  useEffect(() => {
    let seen: Set<string> | null = null
    return tickets.watchMessages(ticketId, (list) => {
      if (!seen) {
        seen = new Set(list.map((m) => m.id))
        return
      }
      const known = seen
      const fresh = list.filter((m) => m.fromAdmin && !known.has(m.id))
      for (const m of list) known.add(m.id)
      const last = fresh.at(-1)
      if (last) setAnnounce(`New reply from support: ${shown(last.text, 300)}`)
    })
  }, [ticketId, tickets])

  async function run(work: () => Promise<void>, done?: string) {
    setSending(true)
    setNote(null)
    try {
      await work()
      if (done) setNote({ text: done })
    } catch (e) {
      setNote({ text: `Couldn’t update the issue: ${e instanceof Error ? e.message : String(e)}`, error: true })
    } finally {
      setSending(false)
    }
  }

  function send(e?: FormEvent) {
    e?.preventDefault()
    const text = draft.trim()
    if (!text || !t || sending) return
    void run(async () => {
      await tickets.userReply(t.id, text)
      setDraft('')
    })
  }

  /** Enter sends, Shift+Enter is a new line (live EnterToSend). */
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send()
    }
  }

  const back = <Link className="issues-back" to="/app/settings/issues"><span aria-hidden="true">←</span> Your issues</Link>
  if (!t) {
    return (
      <section className="container issues">
        <PageHeader title="Issue" nav={back} />
        <p className={ticket.value === null || ticket.error ? 'panel-card issues-empty' : 'muted'} role="status">
          {ticket.value === null || ticket.error ? 'This issue isn’t available.' : 'Loading the issue…'}
        </p>
      </section>
    )
  }

  const closed = t.status === 'closed'
  return (
    <section className="container issues">
      <PageHeader title={cut(shown(t.subject, ISSUE_LIMITS.subject), 60) || 'Issue'} nav={back} className="issues-head" />
      <div className="panel-card issues-thread">
        <div className="issues-thread__head">
          <IssueStatusChip status={t.status} />
          <span className="issues-thread__meta">
            {ticketNumber(t)} · {categoryLabel(t.category)} · {CONTACT_LABEL[t.contactMethod]}{t.email ? ` (${shown(t.email, ISSUE_LIMITS.email)})` : ''}
          </span>
        </div>
        <p className="visually-hidden" role="status" data-testid="issue-announce">{announce}</p>
        <ol className="issues-bubbles" aria-label="Conversation">
          {(!t.fromSupport || t.body) && <Bubble label="Description" at={t.createdAt} text={t.body} mine />}
          {(messages.value ?? []).map((m) => <Bubble key={m.id} label={m.fromAdmin ? 'Arena Coach support' : 'You'} at={m.at} text={m.text} mine={!m.fromAdmin} />)}
        </ol>
        {messages.error && <p className="issues-error" role="alert">Couldn’t load the messages: {messages.error.message}</p>}
        {t.contactMethod === 'email' && <p className="issues-hint">We’ll reply by email to {t.email ? shown(t.email, ISSUE_LIMITS.email) : 'your address'}.</p>}
        {closed ? (
          <div className="issues-closed">
            <span>This issue is closed.</span>
            <button type="button" className="chip chip--sm" disabled={sending} onClick={() => void run(() => tickets.reopen(t.id), 'Issue reopened')}>Reopen</button>
          </div>
        ) : (
          <form className="issues-reply" onSubmit={send}>
            <label className="visually-hidden" htmlFor="issue-reply">Add a message</label>
            <textarea id="issue-reply" className="issues-input issues-reply__field" rows={1} placeholder="Add a message" maxLength={ISSUE_LIMITS.message} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} />
            <button type="submit" className="btn btn--primary issues-reply__send" disabled={sending || !draft.trim()} aria-label="Send">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12 20 4l-6 16-3-7-7-1Z" /></svg>
            </button>
          </form>
        )}
        <p className={note?.error ? 'issues-error' : 'issues-note'} role="status">{note?.text ?? ''}</p>
      </div>
    </section>
  )
}
