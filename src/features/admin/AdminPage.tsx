import { useState } from 'react'
import { Navigate } from 'react-router'
import { Bars } from '../../components/charts/Bars'
import { Kpis, Section, Table } from '../analysis/parts'
import { isTroubleMaker } from '../../core/services/adminService'
import { useAdmin, useUser } from '../../core/services/appServices'
import '../../components/chip.css'
import '../analysis/analysis.css'
import '../formats.css'
import '../settings/settings.css'
import '../../components/sheet.css'
import './admin.css'

const WHEN = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** Admin (allowlisted accounts only): users and who's online, health and crashes, support tickets, plans, broadcast, trouble makers. Made-up data. */
export function AdminPage() {
  const user = useUser()
  const admin = useAdmin()
  const [text, setText] = useState('')
  const [showRemoved, setShowRemoved] = useState(false)
  if (!user?.admin) return <Navigate to="/app" replace />
  const accounts = admin.accounts()
  const online = accounts.filter((a) => a.online)
  const paid = accounts.filter((a) => a.plan !== 'Free' && a.plan !== 'Trial')
  const tickets = admin.tickets().filter((t) => showRemoved || t.status !== 'removed').sort((a, b) => Number(a.status !== 'open') - Number(b.status !== 'open') || a.openedAt.localeCompare(b.openedAt))
  const traffic = admin.traffic()
  const name = (uid: string) => accounts.find((a) => a.uid === uid)?.name ?? uid
  const note = admin.broadcast()
  return (
    <section className="container fmt admin">
      <header className="fmt__head"><p className="eyebrow">Admin</p><h1>Admin</h1><p className="fmt__lede">Lab: every number here is made up. Blocks, tickets and the broadcast work in this browser.</p></header>
      <Kpis items={[
        { lbl: 'Online now', val: online.length, sub: `of ${accounts.length} accounts` },
        { lbl: 'Paying', val: paid.length, sub: `${accounts.filter((a) => a.plan === 'Trial').length} on a trial` },
        { lbl: 'Open tickets', val: admin.tickets().filter((t) => t.status === 'open').length },
        { lbl: 'Crash kinds', val: admin.crashes().length, sub: `${admin.crashes().filter((c) => c.isNew).length} new` },
      ]} />

      <Section title="Message everyone" sub="A note at the top of every signed-in player’s screen for 24 hours, until they close it.">
        {note ? (
          <div className="settings__row"><p style={{ margin: 0 }}>Showing: “{note.text}” until {WHEN.format(new Date(note.until))}</p><button type="button" className="chip chip--sm" onClick={() => admin.clearBroadcast()}>Take it down</button></div>
        ) : (
          <form className="settings__row" onSubmit={(e) => { e.preventDefault(); admin.sendBroadcast(text); setText('') }}>
            <label className="field admin__grow"><span>Message</span><input value={text} maxLength={280} onChange={(e) => setText(e.target.value)} placeholder="Arena is down for maintenance until 18:00 UTC" /></label>
            <button type="submit" className="chip chip--sm connect__primary" disabled={!text.trim()}>Send to everyone</button>
          </form>
        )}
      </Section>

      <Section title="Users" sub="Who is online and signing in">
        <Table label="Users" head={['Player', 'Plan', 'Games', 'Last seen', 'Now', '']} rows={accounts.map((a) => [
          <span>{a.name} <span className="muted">{a.email}</span></span>,
          a.plan,
          <span className="num">{a.games}</span>,
          WHEN.format(new Date(a.lastSeen)),
          a.online ? <span className="admin__on">● {a.section}</span> : <span className="muted">—</span>,
          <button type="button" className="chip chip--sm" onClick={() => admin.setBlocked(a.uid, !a.blocked)}>{a.blocked ? 'Unblock' : 'Block'}</button>,
        ])} />
      </Section>

      <Section title="Trouble makers" sub="More than 5 tickets, or 2+ flagged Coach prompts">
        <Table label="Trouble makers" head={['Player', 'Tickets', 'Flagged prompts', 'Status']} rows={accounts.filter(isTroubleMaker).map((a) => [a.name, <span className="num">{a.tickets}</span>, <span className="num">{a.flaggedPrompts}</span>, a.blocked ? 'Blocked' : 'Active'])} />
      </Section>

      <Section title="Health and crashes" sub="Crash reports from players’ browsers; a new kind of crash sends an alert">
        <Table label="Crash issues" head={['Error', 'Where', 'Times', 'Players', 'Last seen']} rows={admin.crashes().map((c) => [
          <span>{c.isNew && <span className="badge badge--live" style={{ marginRight: 6 }}>New</span>}<code className="admin__code">{c.message}</code></span>, c.where, <span className="num">{c.count}</span>, <span className="num">{c.users}</span>, WHEN.format(new Date(c.lastSeen)),
        ])} />
      </Section>

      <Section title="Technical support" sub="Submitted issues: oldest open first">
        <label className="settings__check"><input type="checkbox" checked={showRemoved} onChange={(e) => setShowRemoved(e.target.checked)} /><span>Show removed</span></label>
        <ul className="admin__tickets">
          {tickets.map((t) => (
            <li key={t.id} className={`admin__ticket is-${t.status}`}>
              <div><strong>{t.subject}</strong> <span className="muted">· {name(t.uid)} · {WHEN.format(new Date(t.openedAt))} · {t.status}</span></div>
              <p>{t.body}</p>
              <div className="settings__row">
                {t.status === 'open' && <button type="button" className="chip chip--sm" onClick={() => admin.setTicket(t.id, 'answered')}>Mark answered</button>}
                {t.status !== 'removed' ? <button type="button" className="chip chip--sm" onClick={() => admin.setTicket(t.id, 'removed')}>Remove</button> : <button type="button" className="chip chip--sm" onClick={() => admin.setTicket(t.id, 'open')}>Restore</button>}
                <button type="button" className="chip chip--sm settings__yes" onClick={() => admin.deleteTicket(t.id)}>Delete permanently</button>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Website" sub="Visits over the last 14 days">
        <Bars label="Visits per day" format={(v) => String(Math.round(v))} data={traffic.map((t) => ({ label: t.day.slice(5), value: t.visits, sub: `${t.syncs} syncs` }))} />
      </Section>
    </section>
  )
}
