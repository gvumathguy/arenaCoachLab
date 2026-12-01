import { useEffect, useState } from 'react'
import { CardName } from '../../components/CardName'
import { standoutCards, type Standout } from '../../core/analysis/standouts'
import { GRID_H, GRID_W, artContours } from '../../core/cards/artContours'
import { COLORLESS, GOLD, MANA } from '../../core/mana'
import type { Deck, MatchResult } from '../../core/models'

const lineColor = (s: Standout) => (s.card.colors.length === 1 ? MANA[s.card.colors[0]].fill : s.card.colors.length > 1 ? GOLD : COLORLESS)

function useStandoutLines(deck: Deck, games: readonly MatchResult[]) {
  const picks = standoutCards(deck, games)
  const key = picks.map((p) => p.card.grpId).join(',')
  const [lines, setLines] = useState<{ key: string; paths: (string[] | null)[] }>({ key: '', paths: [] })
  useEffect(() => {
    let live = true
    if (!key) return
    void Promise.all(key.split(',').map((id) => artContours(Number(id)))).then((paths) => {
      if (live) setLines({ key, paths })
    })
    return () => {
      live = false
    }
  }, [key])
  return lines.key === key ? picks.map((s, i) => ({ s, p: lines.paths[i] })).filter((x): x is { s: Standout; p: string[] } => !!x.p) : []
}

/**
 * The deck header's accent: minimal line art of the deck's standout cards
 * (best win rate when drawn, else its staples), traced from their art at
 * runtime as a few contour lines in each card's color. Nothing until the
 * lines are ready; decks without Arena ids keep the color wash.
 */
export function DeckSilhouettes({ deck, games }: { deck: Deck; games: readonly MatchResult[] }) {
  const ready = useStandoutLines(deck, games)
  if (!ready.length) return null
  return (
    <div className={`deck-lines deck-lines--${ready.length}`} aria-hidden="true">
      {ready.map(({ s, p }) => (
        <svg key={s.card.grpId} viewBox={`0 0 ${GRID_W} ${GRID_H}`} preserveAspectRatio="xMidYMid slice" style={{ color: lineColor(s) }}>
          {/* The detail line light, the subject's outline bold. */}
          {p.map((d, i) => <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth={i ? 2 : 1.1} strokeOpacity={i ? 0.9 : 0.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
        </svg>
      ))}
    </div>
  )
}

/** Which cards the outlines are, and why (hover a name for the card itself). */
export function DeckLinesCredit({ deck, games }: { deck: Deck; games: readonly MatchResult[] }) {
  const ready = useStandoutLines(deck, games)
  if (!ready.length) return null
  return (
    <span className="deck-lines__credit">
      Outlines: {ready.map(({ s }, i) => (
        <span key={s.card.grpId}>{i ? ', ' : ''}<CardName name={s.card.name} grpId={s.card.grpId} /> <span className="deck-lines__why">({s.why})</span></span>
      ))}
    </span>
  )
}
