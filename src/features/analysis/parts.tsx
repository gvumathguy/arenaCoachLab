import type { ReactNode } from 'react'

export const pct = (r: number | null) => (r == null ? '—' : `${Math.round(r * 100)}%`)

export function Kpis({ items }: { items: { lbl: string; val: ReactNode; sub?: ReactNode }[] }) {
  return (
    <div className="a-kpis">
      {items.map((k) => (
        <div key={k.lbl} className="a-kpi"><span className="a-kpi__lbl">{k.lbl}</span><span className="a-kpi__val">{k.val}</span>{k.sub && <span className="a-kpi__sub">{k.sub}</span>}</div>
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

/** A rate with a quiet meter behind it; the number stays in the text color. */
export function Rate({ r }: { r: number | null }) {
  return (
    <span className="rate">
      <span className="rate__bar" aria-hidden="true"><i style={{ width: `${(r ?? 0) * 100}%` }} /></span>
      <span className="num">{pct(r)}</span>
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
