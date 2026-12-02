import { useState } from 'react'
import { useWidth } from '../../components/charts/useSize'
import { toLayout } from '../../core/settings/uiScale'
import { TIERS, rankDetail, rankName, rankScore, seasonHistory } from '../../core/ranks'
import type { RankInfo, RankLadder } from '../../core/models'
import { useMatches, useServices } from '../../core/services/appServices'
import './ranks.css'

const LINE: Record<RankLadder, string> = { Constructed: 'var(--series-1)', Limited: 'var(--series-2)' }
const PAD = { l: 78, r: 14, t: 12, b: 34 }
const HEIGHT = 260
const YEAR = (iso?: string) => (iso ? new Date(iso).getUTCFullYear() : undefined)

/**
 * Rank over the seasons: one line per ladder, each point the final rank of a
 * season, on bands for Arena's tiers (Bronze to Mythic). Hover a season for
 * both ranks; a table under it lists every season.
 */
export function RankHistory({ ladders, table = false }: { ladders: RankLadder[]; table?: boolean }) {
  const { decks } = useServices()
  useMatches()
  const history = decks.ranks()
  const lines = ladders.map((l) => ({ ladder: l, points: seasonHistory(history, l) })).filter((l) => l.points.length)
  const { ref, width } = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  if (!lines.length) return <p className="muted">No rank history yet. Each Sync keeps the season’s rank, so this fills in season by season.</p>

  const seasons = [...new Set(lines.flatMap((l) => l.points.map((p) => p.season!)))].sort((a, b) => a - b)
  const iw = Math.max(1, width - PAD.l - PAD.r)
  const ih = HEIGHT - PAD.t - PAD.b
  const x = (season: number) => PAD.l + (seasons.length <= 1 ? iw / 2 : ((season - seasons[0]) / (seasons[seasons.length - 1] - seasons[0])) * iw)
  const y = (score: number) => PAD.t + ih - (score / 24) * ih
  const atOf = (season: number) => lines.flatMap((l) => l.points).find((p) => p.season === season)?.at
  // A year label where the year changes, skipped when it would crowd the one before.
  const yearMarks: number[] = []
  seasons.forEach((s, i) => {
    if (i > 0 && YEAR(atOf(s)) === YEAR(atOf(seasons[i - 1]))) return
    const last = yearMarks[yearMarks.length - 1]
    if (last != null && x(s) - x(last) < 44) yearMarks.pop()
    yearMarks.push(s)
  })
  const narrow = width < 520
  const every = Math.max(1, Math.ceil(seasons.length / (narrow ? 4 : 8)))

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    // In the chart's own px: the page may be zoomed (Display size), so the drawn box isn't `width` wide.
    const px = toLayout(e.clientX, box.left, box.width, width)
    let best = seasons[0]
    for (const s of seasons) if (Math.abs(x(s) - px) < Math.abs(x(best) - px)) best = s
    setHover(best)
  }
  const at = (l: { points: RankInfo[] }, s: number) => l.points.find((p) => p.season === s)

  return (
    <div className="rank-history">
      {lines.length > 1 && (
        <ul className="rank-history__legend" aria-hidden="true">
          {lines.map((l) => <li key={l.ladder}><span style={{ background: LINE[l.ladder] }} />{l.ladder}</li>)}
        </ul>
      )}
      <div ref={ref} className="rank-history__fig">
        {width > 0 && (
          <svg width={width} height={HEIGHT} role="img" aria-label={`${ladders.join(' and ')} rank by season`} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
            {TIERS.map((t, i) => (
              <g key={t}>
                <rect x={PAD.l} y={y((i + 1) * 4)} width={iw} height={y(i * 4) - y((i + 1) * 4)} className={`rank-band rank-band--${t.toLowerCase()}`} />
                <text x={PAD.l - 10} y={y(i * 4 + 2)} textAnchor="end" dominantBaseline="central" className="rank-history__tier">{t}</text>
              </g>
            ))}
            {seasons.map((s, i) => i % every === 0 || i === seasons.length - 1 ? (
              <text key={s} x={x(s)} y={HEIGHT - 18} textAnchor="middle" className="rank-history__tick">{s}</text>
            ) : null)}
            {yearMarks.map((s) => (
              <g key={`y${s}`}>
                <line x1={x(s)} x2={x(s)} y1={PAD.t} y2={HEIGHT - PAD.b} className="rank-history__year" />
                <text x={x(s) + 4} y={HEIGHT - 4} className="rank-history__tick rank-history__tick--year">{YEAR(atOf(s))}</text>
              </g>
            ))}
            {lines.map((l) => {
              // Gaps (seasons not seen) break the line.
              const segs: RankInfo[][] = []
              for (const p of l.points) {
                const last = segs[segs.length - 1]
                if (last && p.season! - last[last.length - 1].season! === 1) last.push(p)
                else segs.push([p])
              }
              return (
                <g key={l.ladder} style={{ color: LINE[l.ladder] }}>
                  {segs.map((seg, i) => <polyline key={i} points={seg.map((p) => `${x(p.season!)},${y(rankScore(p))}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />)}
                  {l.points.map((p) => <circle key={p.season} cx={x(p.season!)} cy={y(rankScore(p))} r={hover === p.season ? 5 : 3} fill="currentColor" stroke="var(--surface)" strokeWidth="1.5" />)}
                </g>
              )
            })}
            {hover != null && <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={HEIGHT - PAD.b} className="rank-history__cross" />}
          </svg>
        )}
        {hover != null && width > 0 && (
          <div className="rank-history__tip" style={{ left: Math.min(width - 190, Math.max(0, x(hover) - 95)) }} role="status">
            <strong>Season {hover}</strong>
            {lines.map((l) => {
              const p = at(l, hover)
              return <span key={l.ladder}>{lines.length > 1 ? `${l.ladder}: ` : ''}{p ? `${rankName(p)}${p.won != null ? ` · ${p.won}–${p.lost}` : ''}` : 'not seen'}</span>
            })}
          </div>
        )}
      </div>
      {table && lines.map((l) => (
        <details key={l.ladder} className="rank-history__table">
          <summary>Every season ({l.points.length})</summary>
          <div className="a-table-wrap">
            <table className="a-table" aria-label={`${l.ladder} rank by season`}>
              <thead><tr><th scope="col">Season</th><th scope="col">Rank</th><th scope="col">Detail</th><th scope="col">Record</th></tr></thead>
              <tbody>
                {[...l.points].reverse().map((p) => (
                  <tr key={p.season}><td className="num">{p.season}</td><td>{rankName(p)}</td><td className="muted">{rankDetail(p)}</td><td className="num">{p.won != null ? `${p.won}–${p.lost}` : '—'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}
    </div>
  )
}
