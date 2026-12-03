import { CardArrow } from '../../components/CardArrow'
import { OpponentName } from '../../components/OpponentName'
import { Link } from 'react-router'
import { flagClass, HighlightChip, type Flag } from '../../components/Highlight'
import { bestCard, MIN_DRAWS_PICK } from '../../core/analysis/cards'
import { hands } from '../../core/analysis/hands'
import { flagGap, flagRate, MIN, pickFlags, rateStrength, whyLine } from '../../core/analysis/highlight'
import { matchups } from '../../core/analysis/matchups'
import { summary } from '../../core/analysis/summary'
import type { MatchResult } from '../../core/models'
import { formatPercent } from '../../core/stats'

/** Games and wins in game 1 of Bo3 matches and after sideboarding: the two sides of the Sideboard tile. */
function boardSides(games: readonly MatchResult[]) {
  const g1 = games.filter((g) => g.bo === 'Bo3' && g.gameNo === 1)
  const pb = games.filter((g) => g.postBoard)
  return { g1: { k: g1.filter((g) => g.won).length, n: g1.length }, pb: { k: pb.filter((g) => g.won).length, n: pb.length } }
}

/** One tile per Analysis tab, each with the number that tab leads with. */
export function YourGames({ games, carry = '' }: { games: MatchResult[]; carry?: string }) {
  const s = summary(games)
  const m = matchups(games)
  const h = hands(games)
  const card = bestCard(games)
  const seven = h.byKept.find((k) => k.kept === 7 && k.onPlay === null)
  // Flags: the most-faced matchup by the matchup rule, and the sideboard gap (needs work when after-sideboard games trail game 1).
  const top = m[0]
  const topFlag: Flag = top ? flagRate(top.wins, top.games, MIN.matchup) : null
  const sides = boardSides(games)
  const sbFlag: Flag = flagGap(sides.g1, sides.pb).b
  const tiles: { tab: string; lbl: string; val: React.ReactNode; sub: string; flag?: Flag; strength?: number; why?: string }[] = [
    { tab: 'matchups', lbl: 'Matchups', val: top ? <OpponentName name={top.archetype} type={top.deckType} /> : '—', sub: top ? `most faced · ${formatPercent(top.winRate)}${top.deckType ? ' · name from MTGTop8' : ''}` : '',
      flag: topFlag, strength: top ? rateStrength(top.wins, top.games) : 0, why: top ? whyLine(topFlag, top.wins, top.games, 'games') : '' },
    { tab: 'hands', lbl: 'Mana & hands', val: formatPercent(seven?.winRate ?? null), sub: 'when you keep 7' },
    { tab: 'cards', lbl: 'Cards', val: card?.card ?? '—', sub: card ? `best card · ${formatPercent(card.winRateWhenDrawn)} when drawn` : `needs ${MIN_DRAWS_PICK} games drawn` },
    { tab: 'games', lbl: 'Games', val: s.avgTurns == null ? '—' : `${s.avgTurns.toFixed(1)} turns`, sub: 'average length' },
    { tab: 'sideboard', lbl: 'Sideboard', val: formatPercent(s.postBoard), sub: `after sideboarding · game 1 ${formatPercent(s.game1)}`,
      flag: sbFlag, strength: sides.g1.n && sides.pb.n ? sides.g1.k / sides.g1.n - sides.pb.k / sides.pb.n : 0,
      why: sbFlag ? `Needs work: ${formatPercent(s.postBoard)} after sideboarding against ${formatPercent(s.game1)} in game 1, a gap beyond luck` : '' },
  ]
  const flags = pickFlags(tiles, (t) => t.flag ?? null, (t) => t.strength ?? 0)
  return (
    <ul className="yg" aria-label="Your games">
      {tiles.map((t) => {
        const flag = flags.get(t) ?? null
        return (
          <li key={t.tab}>
            <Link to={`/app/analysis/${t.tab}${carry}`} className={`yg__tile card-link ${flagClass(flag)}`}><CardArrow />
              <span className="yg__lbl">{t.lbl}</span>
              {/* A rate takes the flag's colour; a name (the matchup) stays ink. */}
              <span className={`yg__val ${t.tab === 'sideboard' ? 'hl-num' : ''}`}>{t.val}</span>
              <span className="yg__sub">{t.sub}</span>
              <HighlightChip flag={flag} why={t.why ?? ''} />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
