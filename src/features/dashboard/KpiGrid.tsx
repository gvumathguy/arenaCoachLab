import type { Deck, MatchResult } from '../../core/models'
import { hands } from '../../core/analysis/hands'
import { matchups } from '../../core/analysis/matchups'
import { summary } from '../../core/analysis/summary'
import { formatPercent, winRate } from '../../core/stats'

/** The ten key numbers, as the live dashboard shows them. */
export function KpiGrid({ games, decks }: { games: MatchResult[]; decks: Deck[] }) {
  const s = summary(games)
  const h = hands(games)
  const most = matchups(games)[0]
  const best = decks
    .map((d) => ({ d, gs: games.filter((g) => g.deckId === d.id) }))
    .filter((x) => x.gs.length >= 10)
    .sort((a, b) => (winRate(b.gs) ?? 0) - (winRate(a.gs) ?? 0))[0]
  const screw = h.screwFlood.find((x) => x.kind === 'screw')!.share
  const flood = h.screwFlood.find((x) => x.kind === 'flood')!.share
  const tiles: { lbl: string; val: React.ReactNode; sub?: string }[] = [
    { lbl: 'Matches', val: `${s.matches}`, sub: `${s.games} games` },
    { lbl: 'Match win rate', val: formatPercent(s.matchWinRate), sub: 'Bo3 counted once' },
    { lbl: 'Best deck', val: best ? best.d.name : '—', sub: best ? `${formatPercent(winRate(best.gs))} · ${best.gs.length} games` : 'needs 10 games' },
    { lbl: 'Streak', val: s.streak ? `${s.streak.kind}${s.streak.n}` : '—', sub: s.streak ? (s.streak.kind === 'W' ? 'wins in a row' : 'losses in a row') : undefined },
    {
      lbl: 'Last 10',
      val: `${s.last10.filter(Boolean).length}–${s.last10.filter((x) => !x).length}`,
      sub: undefined,
    },
    { lbl: 'Average game', val: s.avgMinutes == null ? '—' : `${s.avgMinutes.toFixed(1)} min`, sub: s.avgTurns == null ? undefined : `${s.avgTurns.toFixed(1)} turns` },
    { lbl: 'Mulligans', val: formatPercent(s.mulliganRate), sub: 'of games' },
    { lbl: 'Screw / flood', val: `${formatPercent(screw)} / ${formatPercent(flood)}`, sub: 'of games' },
    { lbl: 'Play / draw', val: `${formatPercent(s.onPlay)} / ${formatPercent(s.onDraw)}`, sub: 'win rate' },
    { lbl: 'Most faced', val: most ? most.archetype : '—', sub: most ? `${formatPercent(most.winRate)} · ${most.games} games` : undefined },
  ]
  return (
    <ul className="kpis" aria-label="Key numbers">
      {tiles.map((t) => (
        <li key={t.lbl} className="kpi">
          <span className="kpi__lbl">{t.lbl}</span>
          <span className="kpi__val">{t.val}</span>
          {t.lbl === 'Last 10' ? (
            <span className="kpi__dots" aria-label={`Last 10, newest first: ${s.last10.map((w) => (w ? 'W' : 'L')).join(' ')}`}>
              {s.last10.map((w, i) => <i key={i} className={w ? 'is-w' : 'is-l'} title={w ? 'Win' : 'Loss'} />)}
            </span>
          ) : t.sub && <span className="kpi__sub">{t.sub}</span>}
        </li>
      ))}
    </ul>
  )
}
