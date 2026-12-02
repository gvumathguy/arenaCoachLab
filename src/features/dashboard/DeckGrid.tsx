import { CardArrow } from '../../components/CardArrow'
import { motion } from 'motion/react'
import { Link } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { colorLabel, deckAccent } from '../../core/mana'
import type { Deck, MatchResult } from '../../core/models'
import { deckSummary, formatPercent, formatRecord, matchCount } from '../../core/stats'

// One entrance per visit: cards rise in with a short, shrinking stagger (choreograph: 30–80ms, < 300ms total).
const delays = [0, 0.05, 0.09, 0.12, 0.14]

/** Above 50% reads as winning, below as losing; even stays neutral. */
const tone = (r: number | null) => (r == null || r === 0.5 ? '' : r > 0.5 ? 'is-up' : 'is-down')

export function DeckGrid({ decks, matches, carry = '' }: { decks: Deck[]; matches: MatchResult[]; carry?: string }) {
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
            <Link to={`/app/decks/${deck.id}${carry}`} className="deck-card card-link" style={{ ['--deck' as string]: accent.solid, ['--deck-g' as string]: accent.gradient }}><CardArrow />
              <span className="deck-card__edge" aria-hidden="true" />
              <span className="deck-card__top">
                <span className="deck-card__name">{deck.name}</span>
                <span className="deck-card__meta"><ManaPips colors={deck.colors} /> {deck.format}<span className="visually-hidden"> · {colorLabel(deck.colors)}</span></span>
              </span>
              <span className="deck-card__stats">
                <span className={`deck-card__rate num ${tone(s.winRate)}`}>{formatPercent(s.winRate)}</span>
                <span className="deck-card__rec num">{formatRecord(s.record)}</span>
              </span>
              <span className="deck-card__wl" aria-hidden="true">
                <b style={{ flexGrow: s.record.wins }} /><s style={{ flexGrow: s.record.losses }} />
              </span>
              <span className="deck-card__foot">
                <span>{matchCount(s.record)} {matchCount(s.record) === 1 ? 'match' : 'matches'}</span>
                <span className="deck-card__open">Open deck</span>
              </span>
            </Link>
          </motion.li>
        )
      })}
    </ul>
  )
}
