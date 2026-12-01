/** Header accents, drawn from what each page is about. Decorative: callers wrap them aria-hidden. */

/** Analysis: graph paper with your win-rate trend for the current filter, against the 50% line. */
export function PlotArt({ values: raw }: { values: number[] }) {
  const w = 440
  const h = 150
  // About 48 points, each the average of its stretch: the shape of the trend, not every wobble.
  const n = Math.min(48, raw.length)
  const values = Array.from({ length: n }, (_, i) => {
    const a = Math.floor((i * raw.length) / n)
    const b = Math.max(a + 1, Math.floor(((i + 1) * raw.length) / n))
    const part = raw.slice(a, b)
    return part.reduce((x, y) => x + y, 0) / part.length
  })
  const pts = values.length > 1 ? values.map((v, i) => `${Math.round((i / (values.length - 1)) * (w - 20)) + 10},${Math.round(h - 12 - v * (h - 24))}`).join(' ') : ''
  return (
    <svg className="art-plot" width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none">
      <defs>
        <pattern id="art-grid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" stroke="currentColor" strokeOpacity="0.12" strokeWidth="1" /></pattern>
        <linearGradient id="art-fade" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="0.35" stopColor="#fff" stopOpacity="1" /></linearGradient>
        <mask id="art-mask"><rect width={w} height={h} fill="url(#art-fade)" /></mask>
      </defs>
      <g mask="url(#art-mask)">
        <rect width={w} height={h} fill="url(#art-grid)" />
        <line x1="0" x2={w} y1={h / 2} y2={h / 2} stroke="currentColor" strokeOpacity="0.35" strokeDasharray="3 5" />
        {pts && <polyline points={pts} stroke="currentColor" strokeOpacity="0.75" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />}
      </g>
    </svg>
  )
}

/** Ladders: rungs narrowing to the top spot. */
export function RungsArt() {
  return (
    <svg width="220" height="150" viewBox="0 0 220 150" fill="none">
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const y = 18 + i * 22
        const half = 30 + i * 14
        return (
          <g key={i} opacity={0.25 + (5 - i) * 0.12}>
            <line x1={110 - half} x2={110 + half} y1={y} y2={y} stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <circle cx={110 - half} cy={y} r="3" fill="currentColor" />
          </g>
        )
      })}
      <circle cx="110" cy="6" r="4.5" fill="var(--brass)" />
    </svg>
  )
}

/** Overlay: a fan of three packs. */
export function PackArt() {
  return (
    <svg width="200" height="150" viewBox="0 0 200 150" fill="none">
      {[-14, 0, 14].map((r, i) => (
        <g key={r} transform={`rotate(${r} 100 140)`}>
          <rect x="72" y="20" width="56" height="84" rx="7" fill="var(--surface)" stroke="currentColor" strokeOpacity={0.35 + i * 0.2} strokeWidth="1.5" />
          <rect x="80" y="30" width="40" height="5" rx="2.5" fill="currentColor" fillOpacity={0.2 + i * 0.1} />
        </g>
      ))}
    </svg>
  )
}
