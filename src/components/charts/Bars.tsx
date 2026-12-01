import { useState } from 'react'
import './charts.css'

interface Props {
  label: string
  data: { label: string; value: number | null; sub?: string }[]
  format: (v: number) => string
  /** Top of the scale; defaults to the largest value. */
  max?: number
  height?: number
  /** A reference line (e.g. 50%). */
  reference?: number
}

/** Columns as HTML (dataviz: bars are HTML with a % size), rounded data ends, a 2px gap, a tooltip per bar. */
export function Bars({ label, data, format, max, height = 180, reference }: Props) {
  const [hover, setHover] = useState<number | null>(null)
  const top = max ?? Math.max(0, ...data.map((d) => d.value ?? 0)) ?? 1
  const pct = (v: number | null) => (top > 0 && v != null ? Math.max(0, Math.min(100, (v / top) * 100)) : 0)
  return (
    <figure className="bars" role="img" aria-label={label}>
      <div className="bars__plot" style={{ height }}>
        {reference != null && top > 0 && <div className="bars__ref" style={{ bottom: `${pct(reference)}%` }}><span>{format(reference)}</span></div>}
        {data.map((d, i) => (
          <div key={d.label} className="bars__col" data-testid={`bar-${i}`}
            onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0}>
            <span className="bars__val num">{d.value == null ? '—' : format(d.value)}</span>
            <span className="bars__bar" style={{ height: `${pct(d.value)}%` }} />
            {hover === i && <span className="chart__tip bars__tip" role="tooltip">{d.label} · {d.value == null ? '—' : format(d.value)}{d.sub ? ` · ${d.sub}` : ''}</span>}
          </div>
        ))}
      </div>
      <div className="bars__axis">{data.map((d) => <span key={d.label}>{d.label}</span>)}</div>
    </figure>
  )
}
