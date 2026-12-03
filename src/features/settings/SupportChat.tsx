import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useServices } from '../../core/services/appServices'
import type { SupportMessage } from '../../core/services/supportService'
import { sanitize } from '../../core/coachQuota'

const dayKey = () => `acl-support-${new Date().toISOString().slice(0, 10)}`
const usedToday = () => {
  try {
    return Number(localStorage.getItem(dayKey()) ?? 0)
  } catch {
    return 0
  }
}

/** Settings › Help chat: answers about syncing, logs, plans and data. Nothing is kept after you leave. */
export function SupportChat() {
  const { support } = useServices()
  const [messages, setMessages] = useState<SupportMessage[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [used, setUsed] = useState(usedToday)
  const left = Math.max(0, support.limit - used)

  async function send(e: FormEvent) {
    e.preventDefault()
    const q = sanitize(draft.trim(), 500)
    if (!q || busy || left === 0) return
    setDraft('')
    const history = [...messages, { from: 'me' as const, text: q }]
    setMessages(history)
    setBusy(true)
    try {
      localStorage.setItem(dayKey(), String(used + 1))
    } catch {
      /* not counted */
    }
    setUsed(used + 1)
    const { reply } = await support.ask(messages, q)
    setMessages([...history, { from: 'support', text: reply }])
    setBusy(false)
  }

  return (
    <div className="support">
      <ol className="support__log" aria-label="Help chat" aria-live="polite">
        {messages.length === 0 && <li className="muted">Ask about syncing, Detailed Logs, plans or your data.</li>}
        {messages.map((m, i) => <li key={i} className={`support__msg support__msg--${m.from}`}>{m.text}</li>)}
        {busy && <li className="muted">Typing…</li>}
      </ol>
      <form className="settings__row" onSubmit={send}>
        <label className="visually-hidden" htmlFor="support-input">Question for help</label>
        <input id="support-input" className="settings__input support__input" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="How do I…" disabled={left === 0} />
        <button type="submit" className="chip chip--sm" disabled={!draft.trim() || busy || left === 0}>Ask</button>
      </form>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>{left} of {support.limit} messages left today · this chat isn’t saved</p>
      <div className="support__person">
        <span>Need a person? We reply in the app or by email.</span>
        <Link className="chip chip--sm support__issue-link" to="/app/settings/issues/new">Submit an issue</Link>
      </div>
    </div>
  )
}
