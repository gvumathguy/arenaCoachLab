import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { useServices, useUser } from '../../core/services/appServices'
import { BlockedDirectory, CompDirectory } from '../../core/services/adminService'
import { presetRange, type HealthRange } from '../../core/admin/health'
import type { AdminData, PlayerSummaries } from '../../core/admin/model'
import type { TroubleMaker, TroubleReport } from '../../core/admin/trouble'
import type { IssueTicket, TicketCounts } from '../../core/tickets'
import { sortTickets } from '../../core/tickets'
import { AllPlayersTab } from './AllPlayersTab'
import { BroadcastCard } from './BroadcastCard'
import { HealthCard } from './HealthCard'
import { ADMIN_PERIODS, GamesCard, OverlayCard, SubscriptionsCard, WebsiteCard, type AdminPeriod } from './MetricCards'
import { ErrorMonitoringCard, LaddersDiscordCard } from './SettingsCards'
import { SupportCard } from './SupportCard'
import { TroubleMakersCard } from './TroubleMakersCard'
import { UsersCard } from './UsersCard'
import { setAdminBadge } from './adminBadge'
import { AdminContext, Chip, fmtAgo, type AdminCtx } from './parts'
import '../../components/chip.css'
import '../analysis/analysis.css'
import '../settings/settings.css'
import '../support/issues.css'
import './admin.css'

type Tab = 'operations' | 'allPlayers'
const TAB_KEY = 'acl-admin-tab'
const readTab = (): Tab => { try { return localStorage.getItem(TAB_KEY) === 'allPlayers' ? 'allPlayers' : 'operations' } catch { return 'operations' } }

/**
 * Admin (live admin_page.dart; docs/ADMIN.md there): two tabs, Operations (users, games, overlay,
 * health and crashes, error monitoring, ladders on Discord, technical support, trouble makers,
 * subscriptions, website) and All players. Reads happen when the page opens and on Refresh; new
 * tickets, crashes and flags arrive live while it shows. Admins only: for anyone else the nav has
 * no Admin item and the page shows nothing.
 */
export function AdminPage({ now = Date.now }: { now?: () => number }) {
  const user = useUser()
  if (!user?.admin) return <section className="container admin" aria-label="Admin" />
  return <AdminInner uid={user.uid} email={user.email ?? ''} now={now} />
}

function AdminInner({ uid, email, now }: { uid: string; email: string; now: () => number }) {
  const { admin, tickets } = useServices()
  const [tab, setTabState] = useState<Tab>(readTab)
  const [data, setData] = useState<AdminData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [loads, setLoads] = useState(0)
  const [period, setPeriod] = useState<AdminPeriod>('week')
  const [range, setRange] = useState<HealthRange>(() => presetRange('last7d', now()))
  const [list, setList] = useState<IssueTicket[]>([])
  const [counts, setCounts] = useState<TicketCounts | undefined>()
  const [trouble, setTrouble] = useState<TroubleReport | undefined>()
  const [filter, setFilter] = useState<{ uid: string; who: string; extra: IssueTicket[] } | undefined>()
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  const [toast, setToast] = useState<{ text: string; error?: boolean; n: number } | null>(null)
  const [players, setPlayers] = useState<{ data?: PlayerSummaries; loading: boolean; error?: string; at?: number }>({ loading: false })
  const [, tick] = useState(0)
  const blocked = useMemo(() => new BlockedDirectory(admin, () => uid), [admin, uid])
  const comp = useMemo(() => new CompDirectory(admin, () => uid), [admin, uid])
  const notify = useCallback((text: string, error?: boolean) => setToast((t) => ({ text, error, n: (t?.n ?? 0) + 1 })), [])
  const ctx: AdminCtx = useMemo(() => ({ admin, tickets, blocked, comp, notify, now, me: { uid, email } }), [admin, tickets, blocked, comp, notify, now, uid, email])

  const loadTickets = useCallback(async () => {
    const [l, c] = await Promise.all([tickets.adminList(), tickets.adminCounts()])
    setList(sortTickets(l))
    setCounts(c)
    setAdminBadge(tickets, c.open + c.inProgress)
  }, [tickets])
  const load = useCallback(async (announce = false) => {
    setLoading(true)
    try {
      const [d] = await Promise.all([admin.load(), loadTickets()])
      setData(d)
      setError('')
      setLoads((n) => n + 1)
      // Rolling ranges move with the clock; a custom range stays put.
      setRange((r) => (r.preset === 'custom' ? r : presetRange(r.preset, now())))
      if (announce) notify('Admin data refreshed')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [admin, loadTickets, notify, now])
  useEffect(() => { void load() }, [load])

  // Live: new tickets, crashes and flags while the page shows (each says so, and its row gets "New").
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    if (!data) return
    const off = admin.watchIssues((i) => {
      notify(i.label)
      setFresh((f) => new Set(f).add(i.id))
      if (i.kind === 'ticket') void loadTickets()
      else {
        // A burst of crashes reloads the lists once.
        clearTimeout(reloadTimer.current)
        reloadTimer.current = setTimeout(() => setLoads((n) => n + 1), 3000)
      }
    })
    return () => { off(); clearTimeout(reloadTimer.current) }
  }, [admin, data, loadTickets, notify])
  // "Loaded n ago" stays current.
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(t) }, [])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t) }, [toast])

  const loadPlayers = useCallback(async () => {
    setPlayers((p) => ({ ...p, loading: true, error: undefined }))
    try {
      const d = await admin.playerSummaries()
      setPlayers({ data: d, loading: false, at: now() })
      return d
    } catch (e) {
      setPlayers((p) => ({ ...p, loading: false, error: e instanceof Error ? e.message : String(e) }))
    }
  }, [admin, now])
  function setTab(t: Tab) {
    setTabState(t)
    try { localStorage.setItem(TAB_KEY, t) } catch { /* not remembered */ }
  }
  // Opening All players: the copy read this visit while fresh (a day), else one read.
  useEffect(() => {
    if (tab === 'allPlayers' && !players.loading && (!players.at || now() - players.at > 86_400_000)) void loadPlayers()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  async function showTicketsOf(m: TroubleMaker) {
    if (filter?.uid === m.uid) return setFilter(undefined)
    setFilter({ uid: m.uid, who: m.tag || m.uid, extra: [] })
    document.getElementById('admin-support')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
    try {
      const mine = await tickets.userTickets(m.uid)
      setFilter((f) => (f?.uid === m.uid ? { ...f, extra: mine } : f))
    } catch {
      /* the page's own tickets still show */
    }
  }

  const lede = tab === 'allPlayers'
    ? (players.loading && !players.data ? 'Reading player summaries…' : `All players · last refreshed ${fmtAgo(players.at, now())}`)
    : !data ? (error ? '' : 'Loading…') : `Live: new tickets, crashes and flags appear as they come · Loaded ${fmtAgo(data.loadedAt, now())} · ${data.stats.health?.updatedAtMs ? `pipeline ran ${fmtAgo(Number(data.stats.health.updatedAtMs), now())}` : 'data pipeline not deployed yet'}`
  return (
    <AdminContext.Provider value={ctx}>
      <section className="container fmt admin">
        <PageHeader title="Admin" tint="petrol" lede={lede} actions={tab === 'operations' ? <button type="button" className="chip chip--sm" disabled={loading} onClick={() => void load(true)}>Refresh</button> : undefined} />
        <div className="admin-tabs" role="tablist" aria-label="Admin views">
          {([['operations', 'Operations'], ['allPlayers', 'All players']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={`admin-tab${tab === id ? ' is-on' : ''}`} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
        {tab === 'allPlayers' ? (
          <AllPlayersTab data={players.data} loading={players.loading} error={players.error} refreshedAt={players.at} onRefresh={() => void loadPlayers().then((d) => d && notify(`Player summaries refreshed · ${d.reads} reads`))} />
        ) : (
          <>
            {data && (
              <div className="admin-chips admin-period" role="group" aria-label="Period">
                {ADMIN_PERIODS.map((p) => <Chip key={p.id} on={period === p.id} onClick={() => setPeriod(p.id)}>{p.label}</Chip>)}
              </div>
            )}
            {!data && error && <p className="admin-error" role="alert">Couldn’t load the admin data: {error}</p>}
            {!data && !error && <p className="admin-muted" role="status">Loading…</p>}
            {data && (
              <div className="admin-cards">
                <BroadcastCard />
                <UsersCard data={data} />
                <GamesCard data={data} />
                <OverlayCard />
                <HealthCard data={data} range={range} onRange={setRange} trouble={trouble} reloadKey={loads} fresh={fresh} />
                <ErrorMonitoringCard />
                <LaddersDiscordCard />
                <SupportCard tickets={list} counts={counts} filter={filter} onClearFilter={() => setFilter(undefined)} fresh={fresh} onChanged={() => void loadTickets()} />
                <TroubleMakersCard tickets={list} range={range} onRange={setRange} reloadKey={loads} onOpen={(m) => void showTicketsOf(m)} selectedUid={filter?.uid} onReport={setTrouble} />
                <SubscriptionsCard data={data} period={period} />
                <WebsiteCard data={data} period={period} />
              </div>
            )}
          </>
        )}
        {toast && <p key={toast.n} className={`admin-toast${toast.error ? ' is-error' : ''}`} role={toast.error ? 'alert' : 'status'}>{toast.text}</p>}
      </section>
    </AdminContext.Provider>
  )
}
