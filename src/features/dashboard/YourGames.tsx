import { CardArrow } from '../../components/CardArrow'
import { OpponentName } from '../../components/OpponentName'
import { Link } from 'react-router'
import { bestCard } from '../../core/analysis/cards'
import { hands } from '../../core/analysis/hands'
import { matchups } from '../../core/analysis/matchups'
import { summary } from '../../core/analysis/summary'
import type { MatchResult } from '../../core/models'
import { formatPercent } from '../../core/stats'

/** One tile per Analysis tab, each with the number that tab leads with. */
export function YourGames({ games, carry = '' }: { games: MatchResult[]; carry?: string }) {
  const s = summary(games)
  const m = matchups(games)
  const h = hands(games)
  const card = bestCard(games)
  const seven = h.byKept.find((k) => k.kept === 7 && k.onPlay === null)
  const tiles = [
    { tab: 'matchups', lbl: 'Matchups', val: m[0] ? <OpponentName name={m[0].archetype} type={m[0].deckType} /> : '—', sub: m[0] ? `most faced · ${formatPercent(m[0].winRate)}${m[0].deckType ? ' · name from MTGTop8' : ''}` : '' },
    { tab: 'hands', lbl: 'Mana & hands', val: formatPercent(seven?.winRate ?? null), sub: 'when you keep 7' },
    { tab: 'cards', lbl: 'Cards', val: card?.card ?? '—', sub: card ? `best card · ${formatPercent(card.winRateWhenDrawn)} when drawn` : 'needs 5 draws' },
    { tab: 'games', lbl: 'Games', val: s.avgTurns == null ? '—' : `${s.avgTurns.toFixed(1)} turns`, sub: 'average length' },
    { tab: 'sideboard', lbl: 'Sideboard', val: formatPercent(s.postBoard), sub: `after sideboarding · game 1 ${formatPercent(s.game1)}` },
  ]
  return (
    <ul className="yg" aria-label="Your games">
      {tiles.map((t) => (
        <li key={t.tab}>
          <Link to={`/app/analysis/${t.tab}${carry}`} className="yg__tile card-link"><CardArrow />
            <span className="yg__lbl">{t.lbl}</span>
            <span className="yg__val">{t.val}</span>
            <span className="yg__sub">{t.sub}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
