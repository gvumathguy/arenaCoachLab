import { useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { CONTACT_LABEL, ISSUE_LIMITS, categoryLabel, sortTickets, type IssueTicket, type TicketCounts } from '../../core/tickets'
import { safe } from '../../core/admin/model'
import { ContactIcon, IssueStatusChip } from '../support/IssueParts'
import { AdminThread, closedByLine } from './AdminThread'
import { Card, Chip, Kpis, NewChip, Sub, fmtAgo, fmtCount, useAdminCtx } from './parts'

/** Tickets shown before "Show more". */
export const SUPPORT_COLLAPSED = 4

/** Admin › Technical support (live _SupportCard): counts, every ticket oldest open first, threads, remove, restore, delete. */
export function SupportCard({ tickets, counts, filter, onClearFilter, fresh, onChanged }: {
  tickets: IssueTicket[]
  counts?: TicketCounts
  /** Only this account's tickets (a Trouble makers row), with its own tickets read for it. */
  filter?: { uid: string; who: string; extra: IssueTicket[] }
  onClearFilter: () => void
  fresh: Set<string>
  onChanged: () => void
}) {
  const { tickets: service, notify, now } = useAdminCtx()
  const [expanded, setExpanded] = useState(false)
  const [showRemoved, setShowRemoved] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState<IssueTicket[] | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const all = filter ? sortTickets([...new Map([...filter.extra, ...tickets].filter((t) => t.uid === filter.uid).map((t) => [t.id, t])).values()]) : tickets
  const removedCount = all.filter((t) => t.removed).length
  const list = all.filter((t) => !!t.removed === showRemoved)
  const picked = list.filter((t) => selected.has(t.id))
  const shown = expanded ? list : list.slice(0, SUPPORT_COLLAPSED)
  async function act(ts: IssueTicket[], what: 'remove' | 'restore' | 'delete') {
    setBusy(true)
    try {
      if (what === 'delete') await service.deleteTickets(ts)
      else await service.setRemoved(ts, what === 'remove')
      notify(`${ts.length} ${what === 'remove' ? 'removed' : what === 'restore' ? 'restored' : 'deleted'}`)
      setSelected(new Set())
      onChanged()
    } catch (e) {
      notify(`Couldn’t do that: ${e instanceof Error ? e.message : String(e)}`, true)
    } finally {
      setBusy(false)
    }
  }
  const open_ = counts?.open
  return (
    <Card id="admin-support" title="Technical support" sub="Submitted issues: oldest open first" tone="petrol">
      <Kpis items={[
        { label: 'Open', value: fmtCount(open_), sub: 'awaiting a first reply', tone: (open_ ?? 0) > 0 ? 'warn' : undefined },
        { label: 'In progress', value: fmtCount(counts?.inProgress), sub: 'replied, not closed' },
        { label: 'Closed this month', value: fmtCount(counts?.closedMonth), sub: 'since the 1st (UTC)' },
        { label: 'Closed, all time', value: fmtCount(counts?.closed), sub: 'tickets' },
      ]} />
      <Sub>Tickets</Sub>
      {filter && (
        <div className="admin-row">
          <strong>Tickets from {safe(filter.who || filter.uid, 80)} ({fmtCount(list.length)})</strong>
          <button type="button" className="chip chip--sm" onClick={onClearFilter}>Show all</button>
        </div>
      )}
      <div className="admin-row">
        <Chip on={showRemoved} onClick={() => { setShowRemoved((v) => !v); setSelected(new Set()) }}>Removed ({fmtCount(removedCount)})</Chip>
        {picked.length > 0 && (
          <>
            <span>{picked.length} selected</span>
            <button type="button" className="chip chip--sm" disabled={busy} onClick={() => void act(picked, showRemoved ? 'restore' : 'remove')}>{showRemoved ? 'Restore' : 'Remove'}</button>
            <button type="button" className="chip chip--sm admin-danger" disabled={busy} onClick={() => setDeleting(picked)}>Delete</button>
          </>
        )}
      </div>
      {list.length === 0 ? <p className="admin-muted">{showRemoved ? 'No removed tickets.' : filter ? 'No tickets from this account.' : 'No tickets yet.'}</p> : (
        <ul className="admin-list" aria-label="Tickets">
          {shown.map((t) => (
            <li key={t.id} className={`admin-list__row${t.status === 'closed' ? ' is-closed' : ''}`}>
              <input type="checkbox" aria-label={`Select ${safe(t.subject, 60)}`} checked={selected.has(t.id)} onChange={() => setSelected((s) => { const n = new Set(s); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); return n })} />
              <span className={`admin-ticket__icon${t.status === 'closed' ? ' is-done' : ''}`}><ContactIcon email={t.contactMethod === 'email'} /></span>
              <button type="button" className="admin-list__main" onClick={() => setOpen(t.id)}>
                <span className="admin-list__title">{safe(t.subject, ISSUE_LIMITS.subject)}</span>
                <span className="admin-muted">{[categoryLabel(t.category), CONTACT_LABEL[t.contactMethod], fmtAgo(t.createdAt, now()), t.uid, t.status === 'closed' ? closedByLine(t) : '', t.removed ? `Removed by ${safe(t.removedBy ?? 'unknown', 254)}` : ''].filter(Boolean).join(' · ')}</span>
              </button>
              <span className="admin-list__actions">
                {fresh.has(t.id) && <NewChip />}
                <IssueStatusChip status={t.status} />
                <button type="button" className="chip chip--sm" disabled={busy} onClick={() => void act([t], t.removed ? 'restore' : 'remove')}>{t.removed ? 'Restore' : 'Remove'}</button>
                <button type="button" className="chip chip--sm admin-danger" disabled={busy} onClick={() => setDeleting([t])}>Delete permanently</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {list.length > SUPPORT_COLLAPSED && <button type="button" className="chip chip--sm" onClick={() => setExpanded((e) => !e)}>{expanded ? 'Show less' : `Show more (${fmtCount(list.length - SUPPORT_COLLAPSED)})`}</button>}
      <Sheet open={!!deleting} title={`Delete ${deleting?.length ?? 0} ticket${deleting?.length === 1 ? '' : 's'} permanently?`} onClose={() => setDeleting(null)}>
        <p>This deletes the ticket, its messages and its admin notes. This can’t be undone.</p>
        <div className="admin-row admin-row--end">
          <button type="button" className="chip chip--sm" onClick={() => setDeleting(null)}>Cancel</button>
          <button type="button" className="chip chip--sm admin-danger" onClick={() => { const d = deleting!; setDeleting(null); void act(d, 'delete') }}>Delete permanently</button>
        </div>
      </Sheet>
      {open && <AdminThread ticketId={open} onClose={() => { setOpen(null); onChanged() }} />}
    </Card>
  )
}
