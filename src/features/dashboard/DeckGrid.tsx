import { CardArrow } from '../../components/CardArrow'
import { motion } from 'motion/react'
import { Link } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { colorLabel, deckAccent } from '../../core/mana'
import type { Deck, MatchResult } from '../../core/models'
import { deckSummary, formatPercent } from '../../core/stats'

// One entrance per visit: cards rise in with a short, shrinking stagger (choreograph: 30–80ms, < 300ms total).
const delays = [0, 0.05, 0.09, 0.12, 0.14]

export function DeckGrid({ decks, matches }: { decks: Deck[]; matches: MatchResult[] }) {
  return (
    <ul className="deck-grid" aria-label="Decks">
      {decks.map((deck, i) => {
        const s = deckSummary(deck, matches.filter((m) => m.deckId === deck.id))
        const accent = deckAccent(deck.colors)
        return (
          <motion.li
            key={deck.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, delay: delays[i] ?? 0.14, ease: [0.23, 1, 0.32, 1] }}
          >
            <Link to={`/app/decks/${deck.id}`} className="deck-card card-link" style={{ ['--deck' as string]: accent.solid, ['--deck-g' as string]: accent.gradient }}><CardArrow />
              <span className="deck-card__edge" aria-hidden="true" />
              <span className="deck-card__top">
                <ManaPips colors={deck.colors} />
                <span className="deck-card__format">{deck.format}</span>
              </span>
              <span className="deck-card__name">{deck.name}</span>
              <span className="deck-card__meta">{colorLabel(deck.colors)}</span>
              <span className="deck-card__stats num">
                <span>{s.record.wins}–{s.record.losses}</span>
                <span className="deck-card__rate">{formatPercent(s.winRate)}</span>
              </span>
            </Link>
          </motion.li>
        )
      })}
    </ul>
  )
}
