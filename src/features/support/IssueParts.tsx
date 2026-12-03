import { Link } from 'react-router'
import { STATUS_LABEL, type IssueStatus } from '../../core/tickets'
import { useSupportUnread } from './useTickets'
import './issues.css'

/** A small status label (live IssueStatusChip). */
export function IssueStatusChip({ status }: { status: IssueStatus }) {
  return <span className={`issues-status issues-status--${status}`}>{STATUS_LABEL[status]}</span>
}

/** Line icons for how the reply comes (live: chat_outlined, mail_outline). */
export function ContactIcon({ email }: { email: boolean }) {
  return (
    <svg className="issues-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {email ? (
        <>
          <rect x="3" y="5.5" width="18" height="13" rx="2" />
          <path d="m4 7 8 6 8-6" />
        </>
      ) : (
        <path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10l-4 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" />
      )}
    </svg>
  )
}

/**
 * Settings › Support: Submit an issue and Your issues (live GetSupportSection), with a dot and
 * "New reply from support" while support's reply is unread.
 */
export function SupportIssueLinks() {
  const unread = useSupportUnread()
  return (
    <ul className="issues-links" id="your-issues">
      <li>
        <Link className="issues-link" to="/app/settings/issues/new">
          <span className="issues-link__icon"><ContactIcon email={false} /></span>
          <span className="issues-link__text">
            <span className="issues-link__title">Submit an issue</span>
            <span className="issues-link__sub">Bug, sync, account or billing, feature request: chat with us here or get an email</span>
          </span>
        </Link>
      </li>
      <li>
        <Link className="issues-link" to="/app/settings/issues">
          <span className="issues-link__icon">
            <svg className="issues-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 4h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-3.5 3v-3H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
              <path d="M17 8h3a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-1v3l-3.5-3H12a2 2 0 0 1-2-2" />
            </svg>
            {unread && <span className="nav-dot issues-link__dot" aria-hidden="true" />}
          </span>
          <span className="issues-link__text">
            <span className="issues-link__title">Your issues</span>
            <span className="issues-link__sub">{unread ? 'New reply from support' : 'Status and replies to what you submitted'}</span>
          </span>
        </Link>
      </li>
    </ul>
  )
}
