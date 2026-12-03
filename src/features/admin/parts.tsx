import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Bars } from '../../components/charts/Bars'
import type { BlockedDirectory, AdminService, CompDirectory } from '../../core/services/adminService'
import type { TicketService } from '../../core/services/ticketService'
import type { StatPoint } from '../../core/admin/model'

/** What every admin card needs. */
export interface AdminCtx {
  admin: AdminService
  tickets: TicketService
  blocked: BlockedDirectory
  comp: CompDirectory
  /** A short message at the bottom of the screen (live's toast). */
  notify: (text: string, error?: boolean) => void
  now: () => number
  me: { uid: string; email: string }
}
export const AdminContext = createContext<AdminCtx | null>(null)
export function useAdminCtx(): AdminCtx {
  const c = useContext(AdminContext)
  if (!c) throw new Error('inside the Admin page only')
  return c
}

const NUM = new Intl.NumberFormat('en-US')
/** A count, or "—" when it couldn't be read. */
export const fmtCount = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? '—' : NUM.format(Math.round(n)))
export const fmtCompact = (n: number | null | undefined) => (n == null ? '—' : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n))
export const fmtUsd = (n: number | null | undefined) => (n == null ? '—' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n))
export const fmtPct = (r: number | null | undefined) => (r == null ? '—' : `${Math.round(r * 100)}%`)
/** "just now", "5 min ago", "3 h ago", "2 days ago" (live `fmtAgo`); "—" without a time. */
export function fmtAgo(t: string | number | undefined, now: number): string {
  if (t == null) return '—'
  const ms = typeof t === 'number' ? t : Date.parse(t)
  if (!Number.isFinite(ms)) return '—'
  const d = Math.max(0, now - ms)
  if (d < 60_000) return 'just now'
  if (d < 3_600_000) return `${Math.floor(d / 60_000)} min ago`
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)} h ago`
  const days = Math.floor(d / 86_400_000)
  return `${days} day${days === 1 ? '' : 's'} ago`
}
const CLOCK = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })
export const fmtClock = (ms?: number) => (ms == null ? '—' : CLOCK.format(new Date(ms)))
const MT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
/** A time in Mountain time, as live's admin lists show it. */
export const fmtMountain = (t?: string) => (t && Number.isFinite(Date.parse(t)) ? `${MT.format(new Date(t))} MT` : '—')

/** A card (live SectionContainer): title, one-line subtitle, contents. */
export function Card({ id, title, sub, children, tone }: { id?: string; title: string; sub?: string; children: ReactNode; tone?: 'petrol' | 'brass' | 'loss' | 'win' }) {
  return (
    <section className={`panel-card admin-card${tone ? ` admin-card--${tone}` : ''}`} id={id} aria-labelledby={id ? `${id}-h` : undefined}>
      <h2 className="panel-card__h" id={id ? `${id}-h` : undefined}>{title}</h2>
      {sub && <p className="admin-card__sub">{sub}</p>}
      {children}
    </section>
  )
}
export interface KpiItem { label: string; value: ReactNode; sub?: ReactNode; tone?: 'win' | 'loss' | 'warn'; onClick?: () => void; testId?: string }
/** A grid of numbers (live KpiGrid); a tile with `onClick` is a button. */
export function Kpis({ items }: { items: KpiItem[] }) {
  return (
    <div className="admin-kpis">
      {items.map((k) => {
        const inner = (
          <>
            <span className="admin-kpi__lbl">{k.label}</span>
            <span className={`admin-kpi__val num${k.tone ? ` admin-kpi__val--${k.tone}` : ''}`}>{k.value}</span>
            {k.sub && <span className="admin-kpi__sub">{k.sub}</span>}
          </>
        )
        return k.onClick ? (
          <button key={k.label} type="button" className="admin-kpi admin-kpi--btn" onClick={k.onClick} data-testid={k.testId}>{inner}</button>
        ) : (
          <div key={k.label} className="admin-kpi" data-testid={k.testId}>{inner}</div>
        )
      })}
    </div>
  )
}
export const Sub = ({ children }: { children: ReactNode }) => <h3 className="admin-sub">{children}</h3>
/** A part that needs live's data pipeline (adminRollup), which hasn't written anything. */
export const PipelinePending = ({ what }: { what: string }) => <p className="admin-pending">{what}: needs the data pipeline (live’s adminRollup function), which hasn’t run here.</p>
/** Name → count, largest first, with a quiet bar (live RankedList). */
export function RankedList({ entries, what, labels }: { entries: [string, number][]; what: string; labels?: Record<string, string> }) {
  if (!entries.length) return <p className="admin-muted">Nothing yet.</p>
  const top = entries[0][1] || 1
  return (
    <ul className="admin-ranked">
      {entries.slice(0, 10).map(([k, v]) => (
        <li key={k}>
          <span className="admin-ranked__name">{labels?.[k] ?? k}</span>
          <span className="admin-ranked__bar" aria-hidden="true"><i style={{ width: `${(v / top) * 100}%` }} /></span>
          <span className="num admin-ranked__n">{fmtCount(v)} {what}</span>
        </li>
      ))}
    </ul>
  )
}
/** A daily series as bars (live AdminBars). */
export function SeriesBars({ points, what, extraWhat }: { points: StatPoint[]; what: string; extraWhat?: string }) {
  if (!points.length) return <p className="admin-muted">No data yet.</p>
  return <Bars label={`${what} per day`} height={140} format={(v) => fmtCount(v)} data={points.map((p) => ({ label: p.day.slice(5), value: p.n, sub: extraWhat ? `${fmtCount(p.extra)} ${extraWhat}` : undefined }))} />
}
/** "New": arrived while the page was open. */
export const NewChip = () => <span className="admin-new">New</span>
/** A filter chip (aria-pressed). */
export function Chip({ on, onClick, children, disabled, label }: { on?: boolean; onClick: () => void; children: ReactNode; disabled?: boolean; label?: string }) {
  return <button type="button" className={`chip chip--sm${on ? ' chip--on' : ''}`} aria-pressed={on} disabled={disabled} aria-label={label} onClick={onClick}>{children}</button>
}

/** A promise's result for the component's life (re-run when `key` changes). */
export function useLoad<T>(key: string, load: () => Promise<T>): { value?: T; error?: string; loading: boolean; reload: () => void } {
  const [state, setState] = useState<{ key: string; value?: T; error?: string; n: number }>({ key: '', n: 0 })
  const [n, setN] = useState(0)
  useEffect(() => {
    let live = true
    load().then((value) => { if (live) setState({ key, value, n }) }, (e: unknown) => { if (live) setState({ key, error: e instanceof Error ? e.message : String(e), n }) })
    return () => { live = false }
    // `load` is rebuilt each render; `key` and the reload count say when to run it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, n])
  const mine = state.key === key && state.n === n
  return { value: mine || state.key === key ? state.value : undefined, error: mine ? state.error : undefined, loading: !mine, reload: () => setN((x) => x + 1) }
}
/** Something that subscribes (a store) re-renders the component. */
export function useStore(sub: (fn: () => void) => () => void, version: () => number) {
  const [, set] = useState(0)
  useEffect(() => sub(() => set(version())), [sub, version])
}
