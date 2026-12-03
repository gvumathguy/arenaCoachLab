import { useEffect, useState, type FormEvent } from 'react'
import type { IssueTicket } from '../../core/tickets'
import { rangeLabel, type HealthRange } from '../../core/admin/health'
import { blockEmailSummary, safe, type FoundPlayer, type UserBrief } from '../../core/admin/model'
import {
  STANDARD_THRESHOLD, TICKET_STEP, TROUBLE_ROW_CAP, admits, clearedAt, flagReason, named, rankTroubleMakers, reasons, thresholdLabel,
  type TroubleMaker, type TroubleReport, type TroubleThreshold,
} from '../../core/admin/trouble'
import { BlockToggle, BlockedChip, useBlocked } from './BlockToggle'
import { PlanControl } from './PlanControl'
import { RangePicker } from './HealthCard'
import { Card, Chip, fmtAgo, fmtCount, useAdminCtx } from './parts'

/** Find a player by exact email (live FindPlayer, the findPlayer callable), with the Block toggle. */
function FindPlayer() {
  const { admin } = useAdminCtx()
  const blocked = useBlocked()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [found, setFound] = useState<FoundPlayer | null>(null)
  async function find(e: FormEvent) {
    e.preventDefault()
    const v = email.trim()
    setFound(null)
    if (!/^[^\s@]+@[^\s@]+$/.test(v)) return setNote('Enter a full email address.')
    setBusy(true)
    try {
      const p = await admin.findPlayer(v)
      setFound(p)
      setNote(p ? '' : 'No account with that email.')
    } catch (x) {
      setNote(`Couldn’t look that up: ${x instanceof Error ? x.message : String(x)}`)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="admin-find">
      <form className="admin-row" onSubmit={find}>
        <label className="field admin-grow"><span>Find a player</span><input type="email" value={email} placeholder="Their exact email" onChange={(e) => setEmail(e.target.value)} /></label>
        <button type="submit" className="chip chip--sm" disabled={busy}>{busy ? 'Finding…' : 'Find'}</button>
      </form>
      {note && <p role="status">{note}</p>}
      {found && (
        <div className="admin-list__row">
          <span className="admin-list__main"><span className="admin-list__title">{safe(found.name || found.email, 80)} {blocked.isBlocked(found.uid) && <BlockedChip />}</span><span className="admin-muted">{safe(found.email, 254)}</span></span>
          <span className="admin-list__actions"><PlanControl uid={found.uid} who={found.name || found.email} /><BlockToggle uid={found.uid} who={found.name || found.email} email={found.email} /></span>
        </div>
      )}
    </div>
  )
}

/** Admin › Trouble makers (live TroubleMakersCard): same range as Health; a row opens that account's tickets. */
export function TroubleMakersCard({ tickets, range, onRange, reloadKey, onOpen, selectedUid, onReport }: {
  tickets: IssueTicket[]
  range: HealthRange
  onRange: (r: HealthRange) => void
  reloadKey: number
  onOpen: (m: TroubleMaker) => void
  selectedUid?: string
  onReport: (r: TroubleReport) => void
}) {
  const { admin, now } = useAdminCtx()
  const blocked = useBlocked()
  const [threshold, setThreshold] = useState<TroubleThreshold>(STANDARD_THRESHOLD)
  const [showCleared, setShowCleared] = useState(false)
  const [blockedOnly, setBlockedOnly] = useState(false)
  const [rows, setRows] = useState<{ all: TroubleMaker[]; partial: boolean } | null>(null)
  const [briefs, setBriefs] = useState<Record<string, UserBrief>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    setLoading(true)
    setError('')
    void (async () => {
      try {
        const [inRange, flagged, attempts] = await Promise.all([admin.ticketsInRange(range), admin.flaggedPage(range, 200), admin.accessAttempts(range)])
        const all = rankTroubleMakers(range, [...new Map([...inRange.tickets, ...tickets].map((t) => [t.id, t])).values()], flagged.items, attempts)
        const b = await admin.userBriefs([...all.slice(0, TROUBLE_ROW_CAP * 2).map((m) => m.uid), ...blocked.all().map((x) => x.uid)])
        if (!live) return
        setBriefs(b)
        setRows({ all: all.map((m) => named(m, b[m.uid])), partial: inRange.partial || flagged.cursor != null })
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : String(e))
      } finally {
        if (live) setLoading(false)
      }
    })()
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin, range, reloadKey, tickets])
  const t = now()
  const admitted = (rows?.all ?? []).filter((m) => admits(threshold, m))
  const cleared = admitted.filter((m) => clearedAt(m, t)).length
  const shown = admitted.filter((m) => showCleared || !clearedAt(m, t)).slice(0, TROUBLE_ROW_CAP)
  const report: TroubleReport | undefined = rows ? { range, threshold: { ...threshold, label: thresholdLabel(threshold) }, rows: shown, partial: rows.partial, cleared } : undefined
  const reportKey = report ? `${report.rows.map((r) => r.uid).join()}|${thresholdLabel(threshold)}|${range.start}|${range.end}|${report.partial}` : ''
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (report) onReport(report) }, [reportKey])
  const step = (d: number) => setThreshold((x) => ({ ...x, minTickets: Math.min(TICKET_STEP.max, Math.max(TICKET_STEP.min, x.minTickets + d)) }))
  return (
    <Card id="admin-trouble" title="Trouble makers" sub="More than 5 tickets, 2+ flagged prompts, or tries at something not allowed" tone="loss">
      <FindPlayer />
      <RangePicker range={range} onRange={onRange} label="Trouble makers range" />
      <div className="admin-row">
        <span>At least</span>
        <button type="button" className="chip chip--sm" aria-label="Fewer tickets" onClick={() => step(-1)}>−</button>
        <span className="num" aria-live="polite">{threshold.minTickets} ticket{threshold.minTickets === 1 ? '' : 's'}</span>
        <button type="button" className="chip chip--sm" aria-label="More tickets" onClick={() => step(1)}>+</button>
        <Chip on={threshold.anyFlag} onClick={() => setThreshold((x) => ({ ...x, anyFlag: !x.anyFlag }))}>or 2+ flags</Chip>
        <Chip on={showCleared} onClick={() => setShowCleared((v) => !v)} label="Show cleared: accounts with nothing new for 7 days drop off the list; their history stays">Show cleared{cleared ? ` (${cleared})` : ''}</Chip>
        <Chip on={blockedOnly} onClick={() => setBlockedOnly((v) => !v)}>Blocked</Chip>
      </div>
      {blockedOnly ? (
        <>
          <p>{fmtCount(blocked.all().length)} blocked account{blocked.all().length === 1 ? '' : 's'}</p>
          {blocked.error && <p className="admin-error">Couldn’t read the blocked list: {blocked.error}</p>}
          {blocked.loaded && blocked.all().length === 0 && <p className="admin-muted">Nobody is blocked.</p>}
          <ul className="admin-list" aria-label="Blocked accounts">
            {blocked.all().map((b) => {
              const m = named({ uid: b.uid, tag: '', email: '', ticketsOpen: 0, tickets: 0, flags: 0, flagCategory: '', flagSource: '', attempts: 0, attemptWhat: '' }, briefs[b.uid])
              const who = m.tag || m.uid
              return (
                <li key={b.uid} className={`admin-list__row${b.uid === selectedUid ? ' is-selected' : ''}`}>
                  <button type="button" className="admin-list__main" onClick={() => onOpen(m)}>
                    <span className="admin-list__title">{safe(who, 80)}</span>
                    <span className="admin-muted">{[m.email ? safe(m.email, 254) : '', b.blockedAt ? `blocked ${fmtAgo(b.blockedAt, t)}` : '', b.reason ? `“${safe(b.reason, 120)}”` : '', blockEmailSummary(b)].filter(Boolean).join(' · ')}</span>
                  </button>
                  <span className="admin-list__actions"><BlockToggle uid={b.uid} who={who} email={m.email} /></span>
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        <>
          <p role="status">{rows ? `${fmtCount(shown.length)} account${shown.length === 1 ? '' : 's'} · ${thresholdLabel(threshold)} · ${rangeLabel(range)}${shown.length >= TROUBLE_ROW_CAP ? ` (the first ${TROUBLE_ROW_CAP})` : ''}` : loading ? 'Reading…' : 'Unavailable'}</p>
          {rows?.partial && <p className="admin-warn">More than 200 tickets or flags in this range: counts may be low. Pick a shorter range.</p>}
          {error && <p className="admin-error">Couldn’t read tickets and flags: {error}</p>}
          {rows && !shown.length && !loading && <p className="admin-muted">No account reaches the threshold in this range.</p>}
          <ul className="admin-list" aria-label="Trouble makers">
            {shown.map((m) => (
              <li key={m.uid} className={`admin-list__row${m.uid === selectedUid ? ' is-selected' : ''}`}>
                <button type="button" className="admin-list__main" onClick={() => onOpen(m)}>
                  <span className="admin-list__title">{m.tag ? safe(m.tag, 80) : m.uid} {blocked.isBlocked(m.uid) && <BlockedChip />}</span>
                  <span className="admin-muted">{[
                    `Why: ${reasons(threshold, m).join(', ')}`,
                    m.flags > 0 ? `flagged for ${safe(flagReason(m.flagCategory), 60)}${m.flagSource ? ` in ${m.flagSource === 'support' ? 'support chat' : 'the Coach'}` : ''} (${m.flags} flag${m.flags === 1 ? '' : 's'}${m.lastFlagAt ? `, last ${fmtAgo(m.lastFlagAt, t)}` : ''})` : '',
                    clearedAt(m, t) ? 'cleared: nothing new for 7 days' : '',
                    m.email ? safe(m.email, 254) : '',
                    `${m.ticketsOpen} open / ${m.tickets} ticket${m.tickets === 1 ? '' : 's'}`,
                    m.lastTicketAt ? `last ticket ${fmtAgo(m.lastTicketAt, t)}` : '',
                    m.attempts > 0 ? `last attempt: ${safe(m.attemptWhat, 40)}` : '',
                  ].filter(Boolean).join(' · ')}</span>
                </button>
                <span className="admin-list__actions"><BlockToggle uid={m.uid} who={m.tag || m.uid} email={m.email} /></span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="admin-muted">Listed: more than 5 tickets, 2 or more flagged Coach or support prompts (abuse, injection), or any try at something not allowed (admin-only functions, or restricted actions while blocked), in the range. Everyone else: Find a player above, or Online now. Tap an account for its tickets; Not blocked / Blocked switches whether it can use the app.</p>
    </Card>
  )
}
