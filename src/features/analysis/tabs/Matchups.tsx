import { flagRate, MIN, pickFlags, rateStrength, whyLine } from '../../../core/analysis/highlight'
import { matchups } from '../../../core/analysis/matchups'
import { summary } from '../../../core/analysis/summary'
import type { MatchResult } from '../../../core/models'
import { Kpis, pct, Rate, Section, Table } from '../parts'
import { OpponentName } from '../../../components/OpponentName'
import { useArchetypes } from '../../../core/services/appServices'

export function Matchups({ games }: { games: MatchResult[] }) {
  const m = matchups(games)
  // Best and worst need the matchup minimum (8 games), as the flags and Next steps do.
  const enough = m.filter((x) => x.games >= MIN.matchup)
  const best = [...enough].sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0))[0]
  const worst = [...enough].sort((a, b) => (a.winRate ?? 1) - (b.winRate ?? 1))[0]
  const bestFlag = best && flagRate(best.wins, best.games, MIN.matchup) === 'standout' ? 'standout' : null
  const worstFlag = worst && worst !== best && flagRate(worst.wins, worst.games, MIN.matchup) === 'weak' ? 'weak' : null
  const rowFlags = pickFlags(m, (x) => flagRate(x.wins, x.games, MIN.matchup), (x) => rateStrength(x.wins, x.games))
  const s = summary(games)
  const archetypes = useArchetypes()
  const named = m.some((x) => x.deckType)
  return (
    <>
      <Kpis items={[
        { lbl: 'Deck types faced', val: m.length, sub: `${s.matches} matches` },
        { lbl: 'Best matchup', val: best ? <OpponentName name={best.archetype} type={best.deckType} /> : '—', sub: best ? `${pct(best.winRate)} · ${best.games} games` : `needs ${MIN.matchup} games`,
          flag: bestFlag, why: best ? whyLine(bestFlag, best.wins, best.games, 'games') : '' },
        { lbl: 'Worst matchup', val: worst ? <OpponentName name={worst.archetype} type={worst.deckType} /> : '—', sub: worst ? `${pct(worst.winRate)} · ${worst.games} games` : `needs ${MIN.matchup} games`,
          flag: worstFlag, why: worst ? whyLine(worstFlag, worst.wins, worst.games, 'games') : '' },
        { lbl: 'After sideboard', val: pct(s.postBoard), sub: `game 1: ${pct(s.game1)}` },
      ]} />
      <Section title="Decks you face" sub={m[0] ? `${m[0].archetype} is your most common opponent: ${m[0].games} games.` : undefined}>
        <Table label="Matchups" head={['Deck type', 'Games', 'Win %', 'Match win %', 'After sideboard']}
          rows={m.map((x) => {
            const flag = rowFlags.get(x) ?? null
            return [<OpponentName name={x.archetype} type={x.deckType} />, <span className="num">{x.games}</span>, <Rate r={x.winRate} flag={flag} why={whyLine(flag, x.wins, x.games, 'games')} />, <Rate r={x.matchWinRate} />, <span className="num">{pct(x.postBoard)}</span>]
          })} />
        {named && archetypes && (
          <p className="matchups-credit">Archetype names from <a href={archetypes.url} target="_blank" rel="noreferrer noopener">MTGTop8</a><span className="muted"> · decks named when they show two of an archetype's signature cards, or the card it is named after · updated {archetypes.builtAt}</span></p>
        )}
        {m.some((x) => !x.deckType) && <p className="muted matchups-credit">Other decks go by their colors and the play style their cards point to; colors alone when too few of their cards were seen.</p>}
      </Section>
    </>
  )
}
