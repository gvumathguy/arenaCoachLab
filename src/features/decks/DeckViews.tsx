import { bestCard, troubleCard } from '../../core/analysis/cards'
import { deckHealth, nextSteps } from '../../core/analysis/advice'
import { sideboardPlans } from '../../core/analysis/sideboard'
import type { Deck, MatchResult } from '../../core/models'
import { formatPercent } from '../../core/stats'
import { DeckList } from './DeckList'

export function Suggestions({ deck, games }: { deck: Deck; games: MatchResult[] }) {
  const h = deckHealth(games)
  const trouble = troubleCard(games)
  const best = bestCard(games)
  const items: { tone: 'fix' | 'good' | 'watch'; title: string; body: string }[] = [
    ...nextSteps(games, [deck]).filter((s) => s.title !== 'Nothing urgent'),
    ...(trouble && (trouble.winRateWhenDrawn ?? 1) < 0.45 ? [{ tone: 'fix' as const, title: `${trouble.card} is underperforming`, body: `You win ${formatPercent(trouble.winRateWhenDrawn)} of the ${trouble.drawn} games you draw it. Trim a copy or lower the curve.` }] : []),
    ...(best && (best.winRateWhenDrawn ?? 0) >= 0.6 ? [{ tone: 'good' as const, title: `${best.card} is pulling its weight`, body: `${formatPercent(best.winRateWhenDrawn)} when drawn over ${best.drawn} games. Keep all copies.` }] : []),
    ...h.watch.map((w) => ({ tone: 'watch' as const, title: 'Weak spot', body: w })),
  ]
  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Suggestions</h2>
      <p className="muted deck-note">What to change in {deck.name}, from its {games.length} games.</p>
      <ul className="steps">
        {(items.length ? items : [{ tone: 'good' as const, title: 'Nothing to change yet', body: 'Play more games with this deck to sharpen the suggestions.' }]).map((s, i) => (
          <li key={i} className={`step step--${s.tone}`}>
            <span className="step__tone">{s.tone === 'fix' ? 'Fix' : s.tone === 'good' ? 'Keep' : 'Watch'}</span>
            <div><p className="step__title">{s.title}</p><p className="step__body">{s.body}</p></div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function SideboardPlans({ games }: { games: MatchResult[] }) {
  const plans = sideboardPlans(games)
  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Sideboard plans</h2>
      {plans.length === 0 ? <p className="muted">No Bo3 games with this deck yet, so there are no sideboard plans.</p> : (
        <ul className="deck-plans">
          {plans.map((p) => (
            <li key={p.opp} className="plan-row">
              <p className="plan-row__opp">vs {p.opp}</p>
              <p className="plan-row__swap">{p.swap}</p>
              <p className="plan-row__res num">{p.n} games · {formatPercent(p.rate)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function FullList({ deck }: { deck: Deck }) {
  const nonland = deck.cards.filter((c) => c.type !== 'land').reduce((n, c) => n + c.count, 0)
  const lands = deck.cards.filter((c) => c.type === 'land').reduce((n, c) => n + c.count, 0)
  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Decklist</h2>
      <p className="muted deck-note">{nonland} spells and creatures, {lands} lands.</p>
      <DeckList deck={deck} />
    </div>
  )
}
