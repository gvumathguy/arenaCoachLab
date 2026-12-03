/** Header accents, drawn from what each page is about. Decorative: callers wrap them aria-hidden. */

/** Analysis: graph paper with your win-rate trend for the current filter, against the 50% line. */
export function PlotArt({ values: raw }: { values: number[] }) {
  const w = 560
  const h = 190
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
        <pattern id="art-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1" /></pattern>
        <linearGradient id="art-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity="0.38" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient>
        <linearGradient id="art-fade" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="0.25" stopColor="#fff" stopOpacity="1" /></linearGradient>
        <mask id="art-mask"><rect width={w} height={h} fill="url(#art-fade)" /></mask>
      </defs>
      <g mask="url(#art-mask)">
        <rect width={w} height={h} fill="url(#art-grid)" />
        <line x1="0" x2={w} y1={h / 2} y2={h / 2} stroke="currentColor" strokeOpacity="0.5" strokeDasharray="3 5" />
        {pts && <polygon points={`10,${h} ${pts} ${w - 10},${h}`} fill="url(#art-area)" />}
        {pts && <polyline points={pts} stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        {values.length > 1 && <circle cx={w - 10} cy={Math.round(h - 12 - values[values.length - 1] * (h - 24))} r="4.5" fill="currentColor" />}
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

/** The five colors in the app's own off-shades: brass for white, steel blue, silver for black, brick, sage. */
const FIELD_COLORS = ['#c9a96a', '#7b98b6', '#a7abb3', '#b2665c', '#6f9c7c']

/**
 * The dashboard's signature, the same every time: a field of tiles flowing
 * through the five colors left to right (W, U, B, R, G in the app's off-shades),
 * dithered where one color hands over to the next, denser toward the right,
 * with quiet outlines between. Not data: the app's mark on its home page.
 */
export function BrandField() {
  const cols = 58
  const rows = 7
  const size = 24
  const gap = 5
  const w = cols * size
  const h = rows * size
  // A fixed seed: the same field on every visit.
  let seed = 0x5eed
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const tiles: { x: number; y: number; fill: string | null; strong: boolean }[] = []
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const p = c / (cols - 1)
      // The left third sits under the fade that keeps the title clear: the flow spans what's visible.
      const q = Math.max(0, Math.min(1, (p - 0.3) / 0.7))
      // Where along W→U→B→R→G this column sits; between two colors, pick by chance (dithered hand-over).
      const f = Math.max(0, q * (FIELD_COLORS.length - 1) + (r - rows / 2) * 0.08)
      const lo = Math.max(0, Math.min(FIELD_COLORS.length - 1, Math.floor(f)))
      const hi = Math.min(FIELD_COLORS.length - 1, lo + 1)
      const color = rand() < f - lo ? FIELD_COLORS[hi] : FIELD_COLORS[lo]
      const v = rand()
      const filled = v < 0.16 + p * 0.3
      tiles.push({ x: c * size, y: r * size, fill: filled ? color : null, strong: filled && rand() < 0.45 })
    }
  }
  const s = size - gap
  return (
    <svg className="art-field" width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      {tiles.map((t, i) => t.fill
        ? <rect key={i} x={t.x} y={t.y} width={s} height={s} rx="4" fill={t.fill} fillOpacity={t.strong ? 0.9 : 0.45} />
        : <rect key={i} x={t.x + 0.75} y={t.y + 0.75} width={s - 1.5} height={s - 1.5} rx="4" fill="none" stroke="var(--accent)" style={{ strokeOpacity: 'var(--field-edge, 0.22)' }} strokeWidth="1.2" />)}
    </svg>
  )
}

/** A format's signature: bold diagonal ribbons, one per color you play there, as wide as its share. */
export function Ribbons({ colors }: { colors: { fill: string; share: number }[] }) {
  const w = 760
  const h = 420
  const total = 520
  let x = w - 40
  const bands = [...colors].reverse().map((c) => {
    const bw = Math.max(14, c.share * total)
    x -= bw + 10
    return { ...c, x: x + 10, bw }
  })
  return (
    <svg className="art-ribbons" width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      {bands.map((b, i) => (
        <polygon key={i} points={`${b.x + 180},0 ${b.x + 180 + b.bw},0 ${b.x + b.bw},${h} ${b.x},${h}`} fill={b.fill} />
      ))}
    </svg>
  )
}

/** Sign in: a laptop, a phone and a tablet, each with a few bars, joined by dotted paths: one record on every device. */
export function SyncArt() {
  return (
    <svg width="300" height="170" viewBox="0 0 300 170" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <g strokeWidth="1.6" opacity="0.55"><rect x="18" y="40" width="110" height="72" rx="8" /><path d="M6 122h134" /></g>
      <g strokeWidth="1.6" opacity="0.75"><rect x="176" y="22" width="56" height="96" rx="10" /><path d="M198 30h12" /></g>
      <g strokeWidth="1.6" opacity="0.4"><rect x="244" y="64" width="48" height="70" rx="8" /></g>
      <path d="M128 76 C150 76 152 70 176 70" strokeWidth="1.4" strokeDasharray="2 6" opacity="0.8" />
      <path d="M232 92 C238 92 238 99 244 99" strokeWidth="1.4" strokeDasharray="2 6" opacity="0.8" />
      <g opacity="0.7" strokeWidth="1.4"><path d="M34 98v-14M46 98v-24M58 98v-18M70 98v-30M82 98v-22M94 98v-34M106 98v-26" /></g>
      <g opacity="0.85" strokeWidth="1.4"><path d="M186 104v-10M194 104v-18M202 104v-14M210 104v-24M218 104v-16" /></g>
      <circle cx="152" cy="73" r="3" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Coach: the Coach mark (the sidebar's icon path) traced four times around one centre, in the deck pages' contour hand. A still drawing. */
export function CoachArt({ path }: { path: string }) {
  const rings = [[1.18, 0.16], [1.1, 0.28], [1.03, 0.5], [0.96, 0.85]] as const
  return (
    <svg width="260" height="200" viewBox="0 0 260 200" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {rings.map(([s, o]) => (
        // 8x the 24-unit icon; the stroke shrinks with the scale so every contour draws at about 1.3px.
        <g key={s} transform={`translate(130 104) scale(${8 * s}) translate(-12 -12)`} strokeWidth={0.16 / s} opacity={o}><path d={path} /></g>
      ))}
    </svg>
  )
}

/** Export: rows of cells fading in from the left, running into a file with a down arrow. */
const LEDGER_ROWS = [[18, 30, 14, 22, 10], [22, 18, 26, 12, 16], [14, 34, 18, 20, 12], [26, 22, 12, 28, 10], [18, 28, 20, 14, 18], [20, 16, 30, 18, 12], [16, 26, 16, 24, 14]]
const LEDGER_CELLS = LEDGER_ROWS.flatMap((row, r) => {
  const xs = row.map((_, i) => 10 + row.slice(0, i).reduce((n, w) => n + w + 12, 0))
  return row.map((w, i) => ({ d: `M${xs[i]} ${22 + r * 20}h${w}`, opacity: 0.25 + r * 0.06 }))
})
export function LedgerArt() {
  return (
    <svg width="320" height="170" viewBox="0 0 320 170" fill="none" stroke="currentColor" strokeLinecap="round">
      <defs>
        <linearGradient id="art-ledger-fade" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="0.35" stopColor="#fff" /></linearGradient>
        <mask id="art-ledger-mask"><rect width="320" height="170" fill="url(#art-ledger-fade)" /></mask>
      </defs>
      <g mask="url(#art-ledger-mask)" strokeWidth="3">
        {LEDGER_CELLS.map((c) => <path key={c.d} d={c.d} opacity={c.opacity} />)}
      </g>
      <g strokeWidth="1.6" strokeLinejoin="round" opacity="0.9"><path d="M246 30h38l18 18v92h-56z" /><path d="M284 30v18h18" /><path d="M262 82v30M252 102l10 10 10-10" /></g>
    </svg>
  )
}
