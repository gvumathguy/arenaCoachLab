import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import type { Deck, MatchResult } from '../../core/models'
import { gameFormat } from '../../core/stats'
import { useMatchEnded, useServices } from '../../core/services/appServices'
import '../../components/chip.css'
import './sync.css'

/**
 * The page for the format just played: Constructed › Pioneer, Limited, Brawl. The game's own
 * format when it has one (a deck can be played in several), else its deck's.
 */
export function formatRoute(deck: Pick<Deck, 'format'> | undefined, game?: Pick<MatchResult, 'format' | 'deckId'>): string {
  const format = game ? gameFormat(game, () => deck) : deck?.format
  if (!format) return '/app'
  if (format === 'Limited') return '/app/limited'
  if (format === 'Brawl') return '/app/brawl'
  return `/app/constructed/${format}`
}

/** Pages a finished match may move you from: the dashboard and the format pages (never mid-read elsewhere). */
const MOVABLE = /^\/app(\/(constructed|limited|brawl)(\/.*)?)?\/?$/

/**
 * After a match-end sync: on the dashboard or a format page, opens the format
 * just played (Constructed › Pioneer); anywhere, a short notice with the
 * result and a link to the match.
 */
export function MatchEndNotice() {
  const ended = useMatchEnded()
  const { decks } = useServices()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [shown, setShown] = useState<number | null>(null)
  const handled = useRef<number | null>(null)
  useEffect(() => {
    if (!ended || handled.current === ended.at) return
    handled.current = ended.at
    const g = ended.games[ended.games.length - 1]
    const route = formatRoute(decks.getDeck(g.deckId), g)
    if (MOVABLE.test(pathname) && pathname !== route) navigate(route)
    setShown(ended.at)
    const t = setTimeout(() => setShown((s) => (s === ended.at ? null : s)), 12_000)
    return () => clearTimeout(t)
  }, [ended, decks, navigate, pathname])

  const g = ended?.games[ended.games.length - 1]
  const games = ended && g ? ended.games.filter((x) => (x.matchId ?? x.id) === (g.matchId ?? g.id)) : []
  const deck = g ? decks.getDeck(g.deckId) : undefined
  const wins = g?.gameWins ?? games.filter((x) => x.won).length
  const losses = g?.gameLosses ?? games.filter((x) => !x.won).length
  // Arena's match result when the games carry it; else from the games (older saves).
  const outcome = g ? (g.matchOutcome ?? (g.bo === 'Bo3' ? (wins > losses ? 'win' : 'loss') : g.won ? 'win' : g.draw ? 'draw' : 'loss')) : 'loss'
  const won = outcome === 'win'
  // Arena's result against the game score: the match ended early (someone left between games).
  const left = g?.bo === 'Bo3' ? (won && wins <= losses ? 'opponent left' : outcome === 'loss' && wins >= losses && wins + losses > 0 ? 'you left' : undefined) : undefined
  return (
    <AnimatePresence>
      {g && shown === ended?.at && (
        <motion.div
          className={`match-end ${won ? 'is-w' : outcome === 'draw' ? 'is-d' : 'is-l'}`}
          role="status"
          data-testid="match-end"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8, transition: { duration: 0.15 } }}
          transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
        >
          <span className="match-end__result">{won ? 'Won' : outcome === 'draw' ? 'Drew' : 'Lost'}{g.bo === 'Bo3' ? ` ${wins}–${losses}` : ''}{left ? ` (${left})` : ''}</span>
          <span className="match-end__text">
            Synced the match you just played{g.opponentName ? <> vs <strong>{g.opponentName.split('#')[0]}</strong></> : ''}{deck ? <> with {deck.name}{deck.format !== 'Limited' && deck.format !== 'Brawl' ? ` (${deck.format})` : ''}</> : ''}.
          </span>
          <Link className="chip chip--sm connect__primary" to={`/app/matches/${g.matchId ?? g.id}`} onClick={() => setShown(null)}>Open match</Link>
          <button type="button" className="match-end__x" aria-label="Dismiss" onClick={() => setShown(null)}>×</button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
