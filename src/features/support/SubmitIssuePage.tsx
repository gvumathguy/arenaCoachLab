import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { Button } from '../../components/Button'
import { useDataSource, usePlan, useServices, useUser } from '../../core/services/appServices'
import { versionLabel } from '../../core/settings/version'
import { CONTACT_LABEL, ISSUE_CATEGORIES, ISSUE_LIMITS, cleanEmail, cleanIssueText, emailOk, ticketNumber, type ContactMethod, type IssueCategory } from '../../core/tickets'
import { ContactIcon } from './IssueParts'
import { deviceLabel } from './issueText'
import '../../components/chip.css'
import './issues.css'

/** Settings › Support › Submit an issue (live issues.dart SubmitIssuePage). */
export function SubmitIssuePage() {
  const { tickets } = useServices()
  const billing = usePlan()
  const demo = useDataSource() === 'demo'
  const navigate = useNavigate()
  const [category, setCategory] = useState<IssueCategory>('bug')
  const [method, setMethod] = useState<ContactMethod>('chat')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [email, setEmail] = useState(useUser()?.email ?? '')
  const [errors, setErrors] = useState<{ subject?: string; body?: string; email?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const subjectRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    // Checked as it will be stored: cleaned first (an address over 254 characters is refused, never cut).
    const found = {
      subject: cleanIssueText(subject, ISSUE_LIMITS.subject) ? undefined : 'Add a short subject',
      body: cleanIssueText(body, ISSUE_LIMITS.body) ? undefined : 'Tell us what happened',
      email: method === 'email' && !emailOk(email) ? 'Enter the address we should reply to' : undefined,
    }
    setErrors(found)
    // The first field to fix gets the focus.
    const firstBad = found.subject ? subjectRef : found.body ? bodyRef : found.email ? emailRef : null
    if (firstBad) {
      firstBad.current?.focus()
      return
    }
    setBusy(true)
    setError(null)
    try {
      const t = await tickets.submit({
        category, subject, body, contactMethod: method,
        email: method === 'email' ? cleanEmail(email) : undefined,
        device: deviceLabel(),
        appVersion: versionLabel(typeof __BUILD_ID__ === 'undefined' ? undefined : __BUILD_ID__),
        plan: billing.planLabel(),
      })
      if (method === 'email') navigate('/app/settings/issues', { replace: true, state: { sent: ticketNumber(t) } })
      else navigate(`/app/settings/issues/${encodeURIComponent(t.id)}`, { replace: true })
    } catch (err) {
      setBusy(false)
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const fieldError = (id: string, text?: string) => text && <p className="issues-field__error" id={id}>{text}</p>

  return (
    <section className="container issues">
      <PageHeader title="Submit an issue" nav={<Link className="issues-back" to="/app/settings#help"><span aria-hidden="true">←</span> Back to Settings</Link>} />
      <form className="panel-card issues-form" onSubmit={submit} noValidate>
        <fieldset className="issues-choices">
          <legend className="issues-label">Category</legend>
          <div className="issues-choices__row">
            {ISSUE_CATEGORIES.map((c) => (
              <label key={c.id} className={`chip chip--sm issues-choice ${category === c.id ? 'is-on' : ''}`}>
                <input type="radio" name="issue-category" value={c.id} checked={category === c.id} onChange={() => setCategory(c.id)} />
                {c.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="issues-field">
          <label className="issues-label" htmlFor="issue-subject">Subject</label>
          <input ref={subjectRef} id="issue-subject" className="issues-input" value={subject} maxLength={ISSUE_LIMITS.subject} onChange={(e) => setSubject(e.target.value)} aria-invalid={!!errors.subject} aria-describedby={errors.subject ? 'issue-subject-error' : undefined} />
          <span className="issues-field__count" aria-hidden="true">{subject.length}/{ISSUE_LIMITS.subject}</span>
          {fieldError('issue-subject-error', errors.subject)}
        </div>

        <div className="issues-field">
          <label className="issues-label" htmlFor="issue-body">What happened?</label>
          <textarea ref={bodyRef} id="issue-body" className="issues-input issues-input--area" rows={5} value={body} maxLength={ISSUE_LIMITS.body} onChange={(e) => setBody(e.target.value)} aria-invalid={!!errors.body} aria-describedby={errors.body ? 'issue-body-error' : undefined} />
          <span className="issues-field__count" aria-hidden="true">{body.length}/{ISSUE_LIMITS.body}</span>
          {fieldError('issue-body-error', errors.body)}
        </div>

        <fieldset className="issues-choices">
          <legend className="issues-label">How should we reply?</legend>
          <div className="issues-choices__row">
            {(['chat', 'email'] as const).map((m) => (
              <label key={m} className={`chip chip--sm issues-choice ${method === m ? 'is-on' : ''}`}>
                <input type="radio" name="issue-contact" value={m} checked={method === m} onChange={() => setMethod(m)} />
                <ContactIcon email={m === 'email'} />
                {CONTACT_LABEL[m]}
              </label>
            ))}
          </div>
        </fieldset>

        {method === 'email' ? (
          <div className="issues-field">
            <label className="issues-label" htmlFor="issue-email">Reply to</label>
            <input ref={emailRef} id="issue-email" className="issues-input" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'issue-email-error' : 'issue-email-hint'} />
            {fieldError('issue-email-error', errors.email)}
            <p className="issues-hint" id="issue-email-hint">We keep this address with the issue only to reply.</p>
          </div>
        ) : (
          <p className="issues-hint">You’ll see our replies here, under Settings › Your issues.</p>
        )}
        <p className="issues-hint">We include your app version, device and account ID (not your email).</p>
        {demo && <p className="issues-hint">You’re looking at demo data, so this issue is kept only until you reload the page.</p>}
        {error && <p className="issues-error" role="alert">{error}</p>}
        <Button type="submit" className="issues-submit" disabled={busy}>
          {method === 'email' ? 'Submit and open email' : 'Submit and open chat'}
        </Button>
      </form>
    </section>
  )
}
