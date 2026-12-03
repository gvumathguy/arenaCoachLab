import { useEffect, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import {
  ACCOUNTS_PAGE, ACCOUNT_SORTS, PRESENCE_MAX, SECTION_LABELS, onlineLabel, onlineMatches, pickCount, safe, signInWith, sortedAccounts, statSeries,
  type AccountRow, type AccountSort, type AdminData, type OnlineUser,
} from '../../core/admin/model'
import { AdminThread } from './AdminThread'
import { BlockToggle, BlockedChip, useBlocked } from './BlockToggle'
import { PlanControl } from './PlanControl'
import { Card, Kpis, PipelinePending, SeriesBars, Sub, fmtClock, fmtCount, fmtMountain, useAdminCtx } from './parts'

/** Who is online, live (Realtime Database status/): undefined until the first answer. */
function useOnline(): { people?: OnlineUser[]; error?: string } {
  const { admin } = useAdminCtx()
  const [s, set] = useState<{ people?: OnlineUser[]; error?: string }>({})
  useEffect(() => admin.watchOnline((people) => set({ people }), (e) => set({ error: e.message })), [admin])
  return s
}
const sectionName = (s: string) => SECTION_LABELS[s] ?? safe(s, PRESENCE_MAX.section)
function forHow(since: number | undefined, now: number) {
  if (since == null) return 'unknown'
  const m = Math.floor((now - since) / 60_000)
  return m < 1 ? 'under a minute' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}

/** The Online now pop-out (live OnlineNowPanel): search, section, since; a name messages them; sign out on all devices. */
function OnlinePanel({ people, onClose }: { people?: OnlineUser[]; onClose: () => void }) {
  const { admin, me, notify, now } = useAdminCtx()
  const blocked = useBlocked()
  const [q, setQ] = useState('')
  const [msg, setMsg] = useState<OnlineUser | null>(null)
  const [signingOut, setSigningOut] = useState<OnlineUser | null>(null)
  const shown = (people ?? []).filter((p) => onlineMatches(p, q))
  const name = (p: OnlineUser) => safe(onlineLabel(p), p.tag ? PRESENCE_MAX.tag : PRESENCE_MAX.name)
  async function signOut(p: OnlineUser) {
    try {
      await admin.forceSignOut(p.uid)
      notify(`Signed ${name(p)} out on all devices.`)
    } catch (e) {
      notify(`Couldn’t sign them out: ${e instanceof Error ? e.message : String(e)}`, true)
    }
    setSigningOut(null)
  }
  return (
    <>
      <Sheet open={!msg} title={`Online now${people ? ` · ${fmtCount(people.length)}` : ''}`} onClose={onClose} wide>
        <p className="admin-muted">Tap a name to message them</p>
        <label className="field"><span className="visually-hidden">Search</span><input type="search" value={q} placeholder="Search by name, tag, Wizards ID or email" onChange={(e) => setQ(e.target.value)} /></label>
        {shown.length === 0 ? (
          <p className="admin-muted">{(people ?? []).length === 0 ? 'Nobody is online right now.' : `Nobody online matches “${safe(q)}”.`}</p>
        ) : (
          <ul className="admin-list" aria-label="Online now">
            {shown.map((p) => (
              <li key={p.uid} className="admin-list__row">
                <button type="button" className="admin-list__main" onClick={() => setMsg(p)} aria-label={`Message ${name(p)}`}>
                  <span className="admin-list__title">{name(p)} {blocked.isBlocked(p.uid) && <BlockedChip />}</span>
                  <span className="admin-muted">{safe(p.email ?? 'no email', PRESENCE_MAX.email)}</span>
                  <span className="admin-muted">{[p.section ? sectionName(p.section) : '', `since ${fmtClock(p.since)} (${forHow(p.since, now())})`, p.tabs > 1 ? `${p.tabs} tabs` : '', p.wizardsId ? `Wizards ID ${safe(p.wizardsId, PRESENCE_MAX.id)}` : ''].filter(Boolean).join(' · ')}</span>
                </button>
                <span className="admin-list__actions">
                  <PlanControl uid={p.uid} who={name(p)} />
                  <BlockToggle uid={p.uid} who={name(p)} email={safe(p.email ?? '', PRESENCE_MAX.email)} />
                  {p.uid !== me.uid && (signingOut?.uid === p.uid ? (
                    <span className="admin-confirm" role="group" aria-label={`Sign out ${name(p)}?`}>
                      <strong>Sign out {name(p)}?</strong>
                      <span className="admin-muted">They’re signed out on every device now and can sign in again whenever they like.</span>
                      <span className="admin-row"><button type="button" className="chip chip--sm" onClick={() => setSigningOut(null)}>Cancel</button><button type="button" className="chip chip--sm connect__primary" onClick={() => void signOut(p)}>Sign out</button></span>
                    </span>
                  ) : (
                    <button type="button" className="chip chip--sm" onClick={() => setSigningOut(p)}>Sign out on all devices</button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
      {msg && <MessagePlayer uid={msg.uid} who={name(msg)} onClose={() => setMsg(null)} />}
    </>
  )
}

/** Messages a player: their open thread an admin started, else a new one on the first send (live `openAdminMessage`). */
export function MessagePlayer({ uid, who, onClose }: { uid: string; who: string; onClose: () => void }) {
  const { tickets } = useAdminCtx()
  const [found, setFound] = useState<{ id?: string } | null>(null)
  useEffect(() => {
    let live = true
    tickets.openAdminThread(uid).then((t) => { if (live) setFound({ id: t?.id }) }, () => { if (live) setFound({}) })
    return () => { live = false }
  }, [tickets, uid])
  if (!found) return null
  return <AdminThread ticketId={found.id} newFor={found.id ? undefined : { uid, who }} onClose={onClose} />
}

/** The Registered pop-out (live AllAccountsPanel): every account, a page at a time, search, sort, Block toggle. */
function RegisteredPanel({ total, onClose }: { total?: number; onClose: () => void }) {
  const { admin } = useAdminCtx()
  const blocked = useBlocked()
  const [rows, setRows] = useState<AccountRow[]>([])
  const [next, setNext] = useState<string | undefined>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<AccountSort>('lastSignIn')
  async function load(token?: string) {
    setLoading(true)
    try {
      const page = await admin.listAccounts(token, ACCOUNTS_PAGE)
      setRows((r) => [...(token ? r : []), ...page.accounts])
      setNext(page.next)
      setError(false)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load() }, [])
  const shown = sortedAccounts(rows, q, sort)
  return (
    <Sheet open title={`Registered · ${fmtCount(total ?? rows.length)}`} onClose={onClose} wide>
      <p className="admin-muted">Everyone who has ever signed in, from sign-in records (includes people with no games). Times in Mountain time.</p>
      <div className="admin-row">
        <label className="field admin-grow"><span className="visually-hidden">Search</span><input type="search" value={q} placeholder="Search by email or name" onChange={(e) => setQ(e.target.value)} /></label>
        <label className="field admin-inline"><span>Sort</span><select value={sort} onChange={(e) => setSort(e.target.value as AccountSort)}>{ACCOUNT_SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      </div>
      {error && <p className="admin-error">Couldn’t list the accounts. Try again in a minute.</p>}
      {!loading && !error && shown.length === 0 && <p className="admin-muted">{rows.length ? `No account matches “${safe(q)}”.` : 'No accounts yet.'}</p>}
      <ul className="admin-list" aria-label="Registered accounts">
        {shown.map((a) => {
          const who = safe(a.name || a.email, 60)
          return (
            <li key={a.uid} className="admin-list__row">
              <span className="admin-list__main">
                <span className="admin-list__title">{safe(a.email || a.name || 'no email', 254)} {(blocked.isBlocked(a.uid) || a.disabled) && <BlockedChip />}</span>
                <span className="admin-muted">{[a.name && a.email ? safe(a.name, 60) : '', `joined ${fmtMountain(a.created)}`, `last sign-in ${fmtMountain(a.lastSignIn || a.created)}`, signInWith(a.providers)].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="admin-list__actions"><PlanControl uid={a.uid} who={who} /><BlockToggle uid={a.uid} who={who} email={safe(a.email, 254)} /></span>
            </li>
          )
        })}
      </ul>
      {next && <button type="button" className="chip chip--sm" disabled={loading} onClick={() => void load(next)}>{loading ? 'Loading…' : `Load more (next ${fmtCount(ACCOUNTS_PAGE)})`}</button>}
    </Sheet>
  )
}

/** Admin › Users (live _UsersCard): Online now (live), active, signed in, registered (opens every account), trend. */
export function UsersCard({ data }: { data: AdminData }) {
  const online = useOnline()
  const [open, setOpen] = useState<'online' | 'registered' | null>(null)
  const s = data.stats.users
  const v = (live: string, stat: string) => pickCount(data, live, 'users', stat)
  return (
    <Card id="admin-users" title="Users" sub="Who is online and signing in">
      <Kpis items={[
        { label: 'Online now', value: fmtCount(online.people?.length), sub: online.error ? 'Couldn’t read who is online' : 'live · click to see who', tone: 'win', onClick: () => setOpen('online'), testId: 'kpi-online' },
        { label: 'Active (5 min)', value: fmtCount(v('onlineNow', 'activeNow')), sub: 'active in the last 5 minutes' },
        { label: 'Signed in today', value: fmtCount(v('today', 'today')), sub: 'since 00:00 UTC' },
        { label: 'Last 7 days', value: fmtCount(v('week', 'week')), sub: 'distinct accounts' },
        { label: 'This month', value: fmtCount(v('month', 'month')), sub: 'signed in since the 1st' },
        { label: 'Registered', value: fmtCount(v('registered', 'registered')), sub: 'accounts, all time · click to see who', onClick: () => setOpen('registered'), testId: 'kpi-registered' },
        { label: 'New this month', value: fmtCount(v('newThisMonth', 'newThisMonth')), sub: 'accounts created' },
        { label: 'Seen since tracking', value: fmtCount(v('everSeen', 'everSeen')), sub: 'opened the app' },
        { label: 'With synced games', value: fmtCount(v('withGames', 'withGames')), sub: 'accounts' },
      ]} />
      <Sub>Signed in per day (30 days)</Sub>
      {s ? <SeriesBars points={statSeries(s)} what="accounts signed in" /> : <PipelinePending what="Daily sign-in trends" />}
      {open === 'online' && <OnlinePanel people={online.people} onClose={() => setOpen(null)} />}
      {open === 'registered' && <RegisteredPanel total={v('registered', 'registered')} onClose={() => setOpen(null)} />}
    </Card>
  )
}
