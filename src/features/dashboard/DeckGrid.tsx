import { CardArrow } from '../../components/CardArrow'
import { motion } from 'motion/react'
import { Link } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { EarlyLine, flagClass, HighlightChip } from '../../components/Highlight'
import { judgeRate, MIN, pickFlags, whyLine } from '../../core/analysis/highlight'
import { colorLabel, deckAccent } from '../../core/mana'
import type { Deck, MatchResult } from '../../core/models'
import { deckSummary, formatPercent, formatRecord, matchCount } from '../../core/stats'

// One entrance per visit: cards rise in with a short, shrinking stagger (choreograph: 30–80ms, < 300ms total).
const delays = [0, 0.05, 0.09, 0.12, 0.14]

export function DeckGrid({ decks, matches, carry = '' }: { decks: Deck[]; matches: MatchResult[]; carry?: string }) {
  // Rates are plain ink; only a flagged deck colours its number (at most one standout and one needs work in the grid).
  const rows = decks.map((deck) => {
    const s = deckSummary(deck, matches.filter((m) => m.deckId === deck.id))
    const decided = s.record.wins + s.record.losses
    return { deck, s, decided, j: judgeRate(s.record.wins, decided, MIN.deck) }
  })
  const flags = pickFlags(rows, (r) => r.j.flag, (r) => r.j.strength)
  return (
    <ul className="deck-grid" aria-label="Decks">
      {rows.map((row, i) => {
        const { deck, s } = row
        const flag = flags.get(row) ?? null
        const accent = deckAccent(deck.colors)
        return (
          <motion.li
            key={deck.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, delay: delays[i] ?? 0.14, ease: [0.23, 1, 0.32, 1] }}
          >
            <Link to={`/app/decks/${deck.id}${carry}`} className={`deck-card card-link ${flagClass(flag)}`} style={{ ['--deck' as string]: accent.solid, ['--deck-g' as string]: accent.gradient }}><CardArrow />
              <span className="deck-card__edge" aria-hidden="true" />
              <span className="deck-card__top">
                <span className="deck-card__name">{deck.name}</span>
                <span className="deck-card__meta"><ManaPips colors={deck.colors} /> {deck.format}<span className="visually-hidden"> · {colorLabel(deck.colors)}</span></span>
                <HighlightChip flag={flag} why={whyLine(flag, s.record.wins, row.decided, 'matches')} />
              </span>
              <span className="deck-card__stats">
                <span className="deck-card__rate num hl-num">{formatPercent(s.winRate)}</span>
                <span className="deck-card__rec num">{formatRecord(s.record)}</span>
              </span>
              <span className="deck-card__wl" aria-hidden="true">
                <b style={{ flexGrow: s.record.wins }} /><s style={{ flexGrow: s.record.losses }} />
              </span>
              <span className="deck-card__foot">
                {row.j.early ? <EarlyLine text={row.j.early} /> : <span>{matchCount(s.record)} {matchCount(s.record) === 1 ? 'match' : 'matches'}</span>}
                <span className="deck-card__open">Open deck</span>
              </span>
            </Link>
          </motion.li>
        )
      })}
    </ul>
  )
}
