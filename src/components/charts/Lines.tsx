import { useState } from 'react'
import { toLayout } from '../../core/settings/uiScale'
import { useWidth } from './useSize'
import './charts.css'

export interface Series { name: string; values: number[] }

interface Props {
  label: string
  series: Series[]
  height?: number
  /** Value range; defaults to the data's min..max. */
  domain?: [number, number]
  format?: (v: number) => string
  /** Name of the x step for the tooltip ("Turn", "Game"). */
  xName?: string
  /** Shaded bands (x ranges) for moments worth seeing. */
  bands?: [number, number][]
}

const PAD = { l: 36, r: 12, t: 12, b: 24 }

/** One axis, 2px lines, a crosshair tooltip, a legend for two or more series, and a table for screen readers. */
export function Lines({ label, series, height = 220, domain, format = (v) => String(Math.round(v)), xName = 'Turn', bands = [] }: Props) {
  const { ref, width } = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const n = Math.max(0, ...series.map((s) => s.values.length))
  const all = series.flatMap((s) => s.values)
  const [lo, hi] = domain ?? [Math.min(0, ...all), Math.max(1, ...all)]
  const span = hi - lo || 1
  const iw = Math.max(1, width - PAD.l - PAD.r)
  const ih = height - PAD.t - PAD.b
  const x = (i: number) => PAD.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw)
  const y = (v: number) => PAD.t + ih - ((v - lo) / span) * ih
  const ticks = [lo, lo + span / 2, hi]

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!n) return
    const box = e.currentTarget.getBoundingClientRect()
    // In the chart's own px: the page may be zoomed (Display size), so the drawn box isn't `width` wide.
    const px = toLayout(e.clientX, box.left, box.width, width) - PAD.l
    setHover(Math.max(0, Math.min(n - 1, Math.round(n <= 1 ? 0 : (px / iw) * (n - 1)))))
  }

  return (
    <figure className="chart" ref={ref}>
      <div className="chart__plot">
        <svg role="img" aria-label={label} width={width} height={height} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          {bands.map(([a, b], i) => n > 1 && <rect key={i} className="chart__band" x={x(a)} y={PAD.t} width={Math.max(2, x(b) - x(a))} height={ih} />)}
          {ticks.map((t, i) => (
            <g key={i}>
              <line className="chart__grid" x1={PAD.l} x2={width - PAD.r} y1={y(t)} y2={y(t)} />
              <text className="chart__tick" x={PAD.l - 6} y={y(t) + 4} textAnchor="end">{format(t)}</text>
            </g>
          ))}
          {series.map((s, si) => s.values.length > 0 && (
            <path key={s.name} className={`chart__line chart__line--${si + 1}`} d={s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')} />
          ))}
          {hover != null && (
            <g>
              <line className="chart__cross" x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + ih} />
              {series.map((s, si) => s.values[hover] != null && <circle key={s.name} className={`chart__dot chart__dot--${si + 1}`} cx={x(hover)} cy={y(s.values[hover])} r={4.5} />)}
            </g>
          )}
        </svg>
        {hover != null && (
          <div className="chart__tip" role="tooltip" style={{ left: Math.min(width - 140, Math.max(0, x(hover) + 10)) }}>
            <strong>{xName} {hover + 1}</strong>
            {series.map((s, si) => <span key={s.name}><i className={`swatch swatch--${si + 1}`} />{s.name} {s.values[hover] == null ? '—' : format(s.values[hover])}</span>)}
          </div>
        )}
      </div>
      {series.length > 1 && (
        <figcaption className="chart__legend">
          {series.map((s, si) => <span key={s.name}><i className={`swatch swatch--${si + 1}`} />{s.name}</span>)}
        </figcaption>
      )}
      {/* A wrapper: tables ignore the 1px box, so the table itself cannot be the hidden element. */}
      <div className="visually-hidden">
      <table>
        <caption>{label}</caption>
        <thead><tr><th>{xName}</th>{series.map((s) => <th key={s.name}>{s.name}</th>)}</tr></thead>
        <tbody>{Array.from({ length: n }, (_, i) => <tr key={i}><td>{i + 1}</td>{series.map((s) => <td key={s.name}>{s.values[i] == null ? '—' : format(s.values[i])}</td>)}</tr>)}</tbody>
      </table>
      </div>
    </figure>
  )
}
