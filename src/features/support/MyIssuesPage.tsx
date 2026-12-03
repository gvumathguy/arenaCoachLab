import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { useServices } from '../../core/services/appServices'
import { ISSUE_LIMITS, categoryLabel, isUnread } from '../../core/tickets'
import { NotInLab } from '../shell/NotInLab'
import { ContactIcon, IssueStatusChip } from './IssueParts'
import { issueWhen, shown } from './issueText'
import { useMyTickets, useSupportUnread } from './useTickets'
import '../../components/button.css'
import '../../components/chip.css'
import './issues.css'

/** Tickets the list shows before "Show more" (live MyIssuesPage.collapsed). */
const COLLAPSED = 4

/** Settings › Your issues (live MyIssuesPage): live while open; opening it clears the new-reply flag. */
export function MyIssuesPage() {
  const { tickets } = useServices()
  const { value: list, error } = useMyTickets()
  const unread = useSupportUnread()
  const [expanded, setExpanded] = useState(false)
  // An "Email me" issue just sent (the form comes back here).
  const sent = (useLocation().state as { sent?: string } | null)?.sent

  useEffect(() => {
    if (unread) void tickets.clearUnread().catch(() => {})
  }, [unread, tickets])

  const shownList = list ? (expanded ? list : list.slice(0, COLLAPSED)) : []
  return (
    <section className="container issues">
      <PageHeader
        title="Your issues"
        nav={<Link className="issues-back" to="/app/settings#help"><span aria-hidden="true">←</span> Back to Settings</Link>}
        actions={<Link className="btn btn--primary issues-new" to="/app/settings/issues/new">Submit an issue</Link>}
      />
      {sent && (
        <div className="issues-sent">
          <p role="status" className="issues-sent__text">Issue {sent} sent. We’ll reply by email.</p>
          <NotInLab action="open your email app with the issue number, so you could add screenshots" />
        </div>
      )}
      {error ? (
        <p className="issues-error" role="alert">Couldn’t load your issues: {error.message}</p>
      ) : !list ? (
        <p className="muted" role="status">Loading your issues…</p>
      ) : list.length === 0 ? (
        <p className="panel-card issues-empty">No issues yet. Submit one and we’ll reply here or by email.</p>
      ) : (
        <div className="panel-card issues-list-card">
          <ul className="issues-list">
            {shownList.map((t) => {
              const fresh = isUnread(t)
              return (
                <li key={t.id}>
                  <Link className="issues-row" to={`/app/settings/issues/${encodeURIComponent(t.id)}`}>
                    <span className="issues-row__icon">
                      <ContactIcon email={t.contactMethod === 'email'} />
                      {fresh && <span className="nav-dot issues-link__dot" aria-hidden="true" />}
                    </span>
                    <span className="issues-row__text">
                      <span className="issues-row__title">{shown(t.subject, ISSUE_LIMITS.subject)}</span>
                      <span className="issues-row__sub">{t.fromSupport ? 'From support' : categoryLabel(t.category)} · {issueWhen(t.createdAt)}{fresh ? ' · new reply' : ''}</span>
                    </span>
                    <IssueStatusChip status={t.status} />
                  </Link>
                </li>
              )
            })}
          </ul>
          {list.length > COLLAPSED && (
            <button type="button" className="chip chip--sm issues-more" onClick={() => setExpanded((x) => !x)}>
              {expanded ? 'Show less' : `Show more (${list.length - COLLAPSED})`}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
