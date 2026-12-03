import { Bars } from '../../../components/charts/Bars'
import { Lines } from '../../../components/charts/Lines'
import { nextSteps } from '../../../core/analysis/advice'
import { summary } from '../../../core/analysis/summary'
import { overallFlags, summaryFlags, type SummaryKey } from '../../../core/analysis/statFlags'
import { HighlightChip } from '../../../components/Highlight'
import { lastTally } from '../../../core/analysis/util'
import { monthly, rolling } from '../../../core/analysis/trends'
import type { Deck, MatchResult } from '../../../core/models'
import { Kpis, pct, Section } from '../parts'

const MONTH = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })

export function Overview({ games, decks }: { games: MatchResult[]; decks: Deck[] }) {
  const s = summary(games)
  const steps = nextSteps(games, decks)
  const roll = rolling(games, Math.min(20, Math.max(2, games.length)))
  const overall = overallFlags(games)
  const pairs = summaryFlags(games)
  const summaryRows: [string, string, SummaryKey | null][] = [
    ['On the play', pct(s.onPlay), 'onPlay'], ['On the draw', pct(s.onDraw), 'onDraw'], ['Game 1 (Bo3)', pct(s.game1), 'game1'], ['After sideboard', pct(s.postBoard), 'postBoard'],
    ['Mulligan rate', pct(s.mulliganRate), 'mulligan'], ['Average turns', s.avgTurns == null ? '—' : s.avgTurns.toFixed(1), null],
    ['Streak', s.streak ? `${s.streak.kind}${s.streak.n}` : '—', null], ['Last 10', lastTally(s.last10), null],
  ]
  return (
    <>
      <Kpis items={[
        { lbl: 'Game win rate', val: pct(s.gameWinRate), sub: `${s.games} games`, ...overall.game },
        { lbl: 'Match win rate', val: pct(s.matchWinRate), sub: `${s.matches} matches`, ...overall.match },
        { lbl: 'Games', val: s.games, sub: `${s.matches} matches` },
        { lbl: 'Average game', val: s.avgMinutes == null ? '—' : `${s.avgMinutes.toFixed(1)} min`, sub: 'per game' },
      ]} />
      <Section title="At a glance" sub="Your strengths, things to fix and the key numbers.">
        <ul className="glance">
          {steps.map((st) => <li key={st.title} className={`glance__item glance__item--${st.tone}`}><p className="glance__t">{st.title}</p><p>{st.body}</p></li>)}
        </ul>
      </Section>
      <Section title="Summary">
        <dl className="sumgrid">
          {summaryRows.map(([k, v, key]) => {
            const f = key ? pairs[key] : undefined
            return (
              <div key={k} className={f ? `hl-pair ${f.flag === 'weak' ? 'is-weak' : 'is-standout'}` : undefined}>
                <dt>{k}</dt><dd className="num hl-num">{v}</dd>
                {f && <dd className="sumgrid__flag"><HighlightChip flag={f.flag} why={f.why} /></dd>}
              </div>
            )
          })}
        </dl>
      </Section>
      <div className="a-two">
        <Section title="Monthly win rates">
          <Bars label="Win rate by month" format={(v) => pct(v)} max={1} reference={0.5}
            data={monthly(games).map((m) => ({ label: MONTH.format(new Date(`${m.month}-01T00:00:00Z`)), value: m.winRate, sub: `${m.games} games` }))} />
        </Section>
        <Section title="Win rate over time">
          <Lines label="Rolling win rate" xName="Game" domain={[0, 1]} format={(v) => pct(v)} height={200} series={[{ name: 'Win rate', values: roll.map((r) => r.winRate) }]} />
        </Section>
      </div>
    </>
  )
}
