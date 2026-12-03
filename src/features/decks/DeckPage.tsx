import { AnimatePresence, motion } from 'motion/react'
import { DeckSilhouettes } from './DeckLines'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { colorLabel, deckAccent, deckWash } from '../../core/mana'
import { useDecks, useMatches, useServices } from '../../core/services/appServices'
import { deckSummary, formatPercent, formatRecord, recent, visibleDecks } from '../../core/stats'
import { DeckList } from './DeckList'
import { DeckTabs } from './DeckTabs'
import { FormatChips } from './FormatChips'
import { AllDecks } from './AllDecks'
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery'
import { effectiveFormat, formatCounts, inFormat, type FormatFilter } from './deckPicker'
import { RecentMatches } from './RecentMatches'
import { DeckMatchups, FullList, MostPlayed, SideboardPlans, Suggestions } from './DeckViews'
import { useDeckAdvice } from './useDeckAdvice'
import { WinRing } from './WinRing'
import { EarlyLine, flagClass, HighlightChip } from '../../components/Highlight'
import { judgeRate, MIN, whyLine } from '../../core/analysis/highlight'
import { DeckHistoryCard, ExportDeckSheet } from './DeckSheets'
import { useMemo, useState } from 'react'
import { FilterBar, FilterEmpty } from '../analysis/FilterBar'
import { FILTER_SCOPES, useFiltered, usePageFilter } from '../analysis/useFilter'
import '../../components/button.css'
import './decks.css'

const VIEWS = [
  { id: 'overview', label: 'Overview' }, { id: 'suggestions', label: 'Suggestions' }, { id: 'matchups', label: 'Matchups' },
  { id: 'sideboard', label: 'Sideboard plans' }, { id: 'list', label: 'Deck list' },
] as const

const NO_MENUS = [] as const

export function DeckPage({ deckId }: { deckId: string }) {
  const { decks } = useServices()
  const navigate = useNavigate()
  const { tab: rawTab } = useParams()
  const tab = VIEWS.find((v) => v.id === rawTab)?.id ?? 'overview'
  const suffix = tab === 'overview' ? '' : `/${tab}`
  const everyGame = useMatches() // re-render after a Sync
  const everyDeck = useDecks() // and after a deck is edited
  const deck = decks.getDeck(deckId)!
  const played = useMemo(() => everyGame.filter((m) => m.deckId === deckId), [everyGame, deckId])
  // The live app's Decks filters: period and match type, shared by every deck. Every number below reads `matches`.
  const { filter, set, reset, search } = usePageFilter(FILTER_SCOPES.decks)
  // The filter is applied to every game once: this deck's are `matches`; the others' feed the swap ideas.
  const { games: filtered } = useFiltered(everyGame, filter, everyDeck, NO_MENUS)
  const matches = useMemo(() => filtered.filter((m) => m.deckId === deckId), [filtered, deckId])
  const advice = useDeckAdvice(deck, matches, filtered, everyDeck)
  const hidden = played.length > 0 && matches.length === 0
  const s = deckSummary(deck, matches)
  // The Win rate tile: the deck rule (20 decided matches), on the filtered games.
  const rateJudge = judgeRate(s.record.wins, s.record.wins + s.record.losses, MIN.deck)
  const accent = deckAccent(deck.colors)
  const cards = deck.cards.reduce((n, c) => n + c.count, 0)
  const pickable = visibleDecks(decks.listDecks()).filter((d) => d.format !== 'Brawl' || d.id === deckId)
  const [params] = useSearchParams()
  const phone = useMediaQuery(PHONE_QUERY)
  const fmt = effectiveFormat(params.get('fmt'), deck)
  /** The page's query for a format chip choice: `fmt`, plus the filter (it stays through deck and view switches). */
  const query = (f: FormatFilter) => {
    const q = new URLSearchParams(search())
    if (f === 'All') q.delete('fmt')
    else q.set('fmt', f)
    return q.size ? `?${q}` : ''
  }
  const openDeck = (id: string, f: FormatFilter = fmt) => navigate(`/app/decks/${id}${suffix}${query(f)}`, { replace: true })
  function chooseFormat(f: FormatFilter) {
    const shown = inFormat(pickable, f)
    openDeck(shown.some((d) => d.id === deckId) ? deckId : shown[0].id, f)
  }
  const timed = matches.filter((m) => m.turns > 0)
  const [exporting, setExporting] = useState(false)
  const avgTurns = timed.length ? timed.reduce((n, m) => n + m.turns, 0) / timed.length : 0

  return (
    <section className="deck-page" style={{ ['--deck' as string]: accent.solid, ['--deck-g' as string]: accent.gradient, ['--deck-wash' as string]: deckWash(deck.colors) }}>
      <div className="deck-page__wash" aria-hidden="true" />
      {/* The line art is the deck's own, whatever the filter. */}
      <DeckSilhouettes key={deck.id} deck={deck} games={played} />
      <div className="container deck-page__inner">
        <div className="deck-picker">
          <div className="deck-picker__row">
            <FormatChips counts={formatCounts(pickable)} value={fmt} onChange={chooseFormat} />
            {!phone && <AllDecks decks={pickable} currentId={deckId} trigger="button" onPick={(d) => openDeck(d.id, d.format)} />}
          </div>
          {phone ? (
            <AllDecks decks={pickable} currentId={deckId} trigger="switcher" record={formatRecord(s.record)} onPick={(d) => openDeck(d.id, d.format)} />
          ) : (
            <DeckTabs decks={inFormat(pickable, fmt)} selectedId={deckId} onSelect={(id) => openDeck(id)} />
          )}
        </div>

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
              <div className="deck-head__actions">
                <button type="button" className="chip chip--sm" onClick={() => setExporting(true)}>Export</button>
                <Link className="chip chip--sm deck-head__analysis" to={`/app/analysis?deck=${encodeURIComponent(deck.id)}`}>Analysis for this deck</Link>
                <Link className="btn btn--primary deck-head__ask" to={`/app/coach?deck=${deck.id}&from=deck`}>
                  Ask the coach about this deck
                </Link>
              </div>
            </header>

            <nav className="deck-views" aria-label="Deck views">
              {VIEWS.map((v) => (
                <Link key={v.id} to={`/app/decks/${deck.id}${v.id === 'overview' ? '' : `/${v.id}`}${query(fmt)}`} replace aria-current={v.id === tab ? 'page' : undefined} className={`deck-view ${v.id === tab ? 'is-on' : ''}`}>{v.label}</Link>
              ))}
            </nav>

            <FilterBar filter={filter} set={set} reset={reset} show={FILTER_SCOPES.decks.keys} count={matches.length} />
            {hidden && <FilterEmpty />}

            {tab === 'overview' && (<>
            {!hidden && <div className="deck-stats">
                <div className={`deck-stat deck-stat--ring ${flagClass(rateJudge.flag)}`}>
                  <WinRing rate={s.winRate} color={accent.solid} />
                  <div>
                    <p className="deck-stat__lbl">Win rate</p>
                    <p className="deck-stat__num num hl-num" data-testid="deck-rate">{formatPercent(s.winRate)}</p>
                    <HighlightChip flag={rateJudge.flag} why={whyLine(rateJudge.flag, s.record.wins, s.record.wins + s.record.losses, 'matches')} />
                    <EarlyLine text={rateJudge.early} />
                  </div>
                </div>
                <div className="deck-stat">
                  <p className="deck-stat__lbl">Record</p>
                  <p className="deck-stat__num num" data-testid="deck-record">{formatRecord(s.record)}</p>
                </div>
                <div className="deck-stat">
                  <p className="deck-stat__lbl">Average game</p>
                  <p className="deck-stat__num num">{avgTurns ? <>{avgTurns.toFixed(1)} <small>turns</small></> : '—'}</p>
                </div>
              </div>}

              <div className="deck-cols">
                {!hidden && <div className="panel-card">
                  <h2 className="panel-card__h">Recent games</h2>
                  <RecentMatches matches={recent(matches, 8)} />
                </div>}
                <div className="panel-card">
                  <h2 className="panel-card__h">Decklist</h2>
                  <DeckList deck={deck} />
                </div>
              </div>
              {!hidden && <MostPlayed stats={advice.stats} />}
              <DeckHistoryCard deck={deck} games={played} counted={matches} />
            </>)}
            {tab === 'suggestions' && !hidden && <Suggestions deck={deck} games={matches} advice={advice} />}
            {tab === 'matchups' && !hidden && <DeckMatchups games={matches} />}
            {tab === 'sideboard' && !hidden && <SideboardPlans games={matches} />}
            {tab === 'list' && <FullList deck={deck} games={matches} advice={advice} />}
          </motion.div>
        </AnimatePresence>
      </div>
      <ExportDeckSheet deck={deck} open={exporting} onClose={() => setExporting(false)} />
    </section>
  )
}
