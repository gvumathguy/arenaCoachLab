import type { ReactNode } from 'react'
import { flagClass, HighlightChip, type Flag } from '../../components/Highlight'

export const pct = (r: number | null) => (r == null ? '—' : `${Math.round(r * 100)}%`)

/** A KPI tile; `flag` (already capped to one of each per row by the caller) tints it and adds the chip under the sub line. */
export interface KpiItem { lbl: string; val: ReactNode; sub?: ReactNode; flag?: Flag; why?: string }

export function Kpis({ items }: { items: KpiItem[] }) {
  return (
    <div className="a-kpis">
      {items.map((k) => (
        <div key={k.lbl} className={`a-kpi ${flagClass(k.flag ?? null)}`}>
          <span className="a-kpi__lbl">{k.lbl}</span><span className="a-kpi__val hl-num">{k.val}</span>{k.sub && <span className="a-kpi__sub">{k.sub}</span>}
          <HighlightChip flag={k.flag ?? null} why={k.why ?? ''} />
        </div>
      ))}
    </div>
  )
}

export function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="panel-card a-sec">
      <h2 className="panel-card__h">{title}</h2>
      {sub && <p className="a-sec__sub">{sub}</p>}
      {children}
    </section>
  )
}

/** A rate with a quiet meter behind it; the number stays in the text color. In a table a flag is the chip after it (no row tint). */
export function Rate({ r, flag = null, why = '' }: { r: number | null; flag?: Flag; why?: string }) {
  return (
    <span className="rate">
      <span className="rate__bar" aria-hidden="true"><i style={{ width: `${(r ?? 0) * 100}%` }} /></span>
      <span className="num">{pct(r)}</span>
      <HighlightChip flag={flag} why={why} />
    </span>
  )
}

/** `rowClass` styles every body row (e.g. `a-rowlink`, a row whose first cell holds a link stretched over it). */
export function Table({ label, head, rows, rowClass }: { label: string; head: ReactNode[]; rows: ReactNode[][]; rowClass?: string }) {
  return (
    <div className="a-table-wrap">
      <table className="a-table" aria-label={label}>
        <thead><tr>{head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className={rowClass}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

export function Empty() {
  return <p className="a-empty">No games match these filters. Widen the period or pick another deck or format.</p>
}
