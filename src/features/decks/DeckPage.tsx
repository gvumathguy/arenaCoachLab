import { AnimatePresence, motion } from 'motion/react'
import { Link, useNavigate, useParams } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { colorLabel, deckAccent } from '../../core/mana'
import { useMatches, useServices } from '../../core/services/appServices'
import { deckSummary, formatPercent, recent } from '../../core/stats'
import { DeckList } from './DeckList'
import { DeckTabs } from './DeckTabs'
import { RecentMatches } from './RecentMatches'
import { FullList, SideboardPlans, Suggestions } from './DeckViews'
import { WinRing } from './WinRing'
import '../../components/button.css'
import './decks.css'

const VIEWS = [
  { id: 'overview', label: 'Overview' }, { id: 'suggestions', label: 'Suggestions' },
  { id: 'sideboard', label: 'Sideboard plans' }, { id: 'list', label: 'Deck list' },
] as const

export function DeckPage({ deckId }: { deckId: string }) {
  const { decks } = useServices()
  const navigate = useNavigate()
  const { tab: rawTab } = useParams()
  const tab = VIEWS.find((v) => v.id === rawTab)?.id ?? 'overview'
  const suffix = tab === 'overview' ? '' : `/${tab}`
  useMatches() // re-render after a Sync
  const deck = decks.getDeck(deckId)!
  const matches = decks.matchesFor(deckId)
  const s = deckSummary(deck, matches)
  const accent = deckAccent(deck.colors)
  const cards = deck.cards.reduce((n, c) => n + c.count, 0)
  const avgTurns = matches.length ? matches.reduce((n, m) => n + m.turns, 0) / matches.length : 0

  return (
    <section className="deck-page" style={{ ['--deck' as string]: accent.solid, ['--deck-g' as string]: accent.gradient }}>
      <div className="deck-page__wash" aria-hidden="true" />
      <div className="container deck-page__inner">
        <DeckTabs decks={decks.listDecks().filter((d) => d.format !== 'Brawl')} selectedId={deckId} onSelect={(id) => navigate(`/app/decks/${id}${suffix}`, { replace: true })} />

        {/* Tab content: a quick crossfade only. Tabs switch often, so no stagger (choreograph rule 2). */}
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={deckId}
            id="deck-panel"
            role="tabpanel"
            aria-labelledby={`tab-${deckId}`}
            className="deck-panel"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            <header className="deck-head">
              <div>
                <div className="deck-head__meta">
                  <ManaPips colors={deck.colors} size={22} />
                  <span>{deck.format} · {colorLabel(deck.colors)} · {cards} cards</span>
                </div>
                <h1>{deck.name}</h1>
              </div>
              <Link className="btn btn--primary deck-head__ask" to={`/app/coach?deck=${deck.id}`}>
                Ask the coach about this deck
              </Link>
            </header>

            <nav className="deck-views" aria-label="Deck views">
              {VIEWS.map((v) => (
                <Link key={v.id} to={`/app/decks/${deck.id}${v.id === 'overview' ? '' : `/${v.id}`}`} replace aria-current={v.id === tab ? 'page' : undefined} className={`deck-view ${v.id === tab ? 'is-on' : ''}`}>{v.label}</Link>
              ))}
            </nav>

            {tab === 'overview' && (<>
            <div className="deck-stats">
                <div className="deck-stat deck-stat--ring">
                  <WinRing rate={s.winRate} color={accent.solid} />
                  <div>
                    <p className="deck-stat__lbl">Win rate</p>
                    <p className="deck-stat__num num" data-testid="deck-rate">{formatPercent(s.winRate)}</p>
                  </div>
                </div>
                <div className="deck-stat">
                  <p className="deck-stat__lbl">Record</p>
                  <p className="deck-stat__num num" data-testid="deck-record">{s.record.wins}–{s.record.losses}</p>
                </div>
                <div className="deck-stat">
                  <p className="deck-stat__lbl">Average game</p>
                  <p className="deck-stat__num num">{avgTurns.toFixed(1)} <small>turns</small></p>
                </div>
              </div>
  
              <div className="deck-cols">
                <div className="panel-card">
                  <h2 className="panel-card__h">Recent games</h2>
                  <RecentMatches matches={recent(matches, 8)} />
                </div>
                <div className="panel-card">
                  <h2 className="panel-card__h">Decklist</h2>
                  <DeckList deck={deck} />
                </div>
              </div>
            </>)}
            {tab === 'suggestions' && <Suggestions deck={deck} games={matches} />}
            {tab === 'sideboard' && <SideboardPlans games={matches} />}
            {tab === 'list' && <FullList deck={deck} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  )
}
