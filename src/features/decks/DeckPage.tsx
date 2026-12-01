import { AnimatePresence, motion } from 'motion/react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { colorLabel, deckAccent, deckWash } from '../../core/mana'
import { useDecks, useMatches, useServices } from '../../core/services/appServices'
import { deckSummary, formatPercent, recent, visibleDecks } from '../../core/stats'
import { DeckList } from './DeckList'
import { DeckTabs } from './DeckTabs'
import { FormatChips } from './FormatChips'
import { AllDecks } from './AllDecks'
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery'
import { effectiveFormat, formatCounts, inFormat, type FormatFilter } from './deckPicker'
import { RecentMatches } from './RecentMatches'
import { FullList, SideboardPlans, Suggestions } from './DeckViews'
import { WinRing } from './WinRing'
import { DeckChanges, DeckSettingsSheet, ExportDeckSheet, NewDeckSheet } from './DeckSheets'
import { useState } from 'react'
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
  useDecks() // and after a deck is edited
  const deck = decks.getDeck(deckId)!
  const matches = decks.matchesFor(deckId)
  const s = deckSummary(deck, matches)
  const accent = deckAccent(deck.colors)
  const cards = deck.cards.reduce((n, c) => n + c.count, 0)
  const pickable = visibleDecks(decks.listDecks()).filter((d) => d.format !== 'Brawl' || d.id === deckId)
  const [params] = useSearchParams()
  const phone = useMediaQuery(PHONE_QUERY)
  const fmt = effectiveFormat(params.get('fmt'), deck)
  const query = (f: FormatFilter) => (f === 'All' ? '' : `?fmt=${f}`)
  const openDeck = (id: string, f: FormatFilter = fmt) => navigate(`/app/decks/${id}${suffix}${query(f)}`, { replace: true })
  function chooseFormat(f: FormatFilter) {
    const shown = inFormat(pickable, f)
    openDeck(shown.some((d) => d.id === deckId) ? deckId : shown[0].id, f)
  }
  const timed = matches.filter((m) => m.turns > 0)
  const [sheet, setSheet] = useState<'settings' | 'export' | 'new' | null>(null)
  const avgTurns = timed.length ? timed.reduce((n, m) => n + m.turns, 0) / timed.length : 0

  return (
    <section className="deck-page" style={{ ['--deck' as string]: accent.solid, ['--deck-g' as string]: accent.gradient, ['--deck-wash' as string]: deckWash(deck.colors) }}>
      <div className="deck-page__wash" aria-hidden="true" />
      <div className="container deck-page__inner">
        <div className="deck-picker">
          <div className="deck-picker__row">
            <FormatChips counts={formatCounts(pickable)} value={fmt} onChange={chooseFormat} />
            <span className="deck-picker__end">
              <button type="button" className="chip chip--sm" onClick={() => setSheet('new')} aria-label="New deck">+ New deck</button>
              {!phone && <AllDecks decks={pickable} currentId={deckId} trigger="button" onPick={(d) => openDeck(d.id, d.format)} />}
            </span>
          </div>
          {phone ? (
            <AllDecks decks={pickable} currentId={deckId} trigger="switcher" record={`${s.record.wins}–${s.record.losses}`} onPick={(d) => openDeck(d.id, d.format)} />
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
                <button type="button" className="chip chip--sm" onClick={() => setSheet('settings')}>Deck settings</button>
                <button type="button" className="chip chip--sm" onClick={() => setSheet('export')}>Export</button>
                <Link className="btn btn--primary deck-head__ask" to={`/app/coach?deck=${deck.id}`}>
                  Ask the coach about this deck
                </Link>
              </div>
            </header>

            <nav className="deck-views" aria-label="Deck views">
              {VIEWS.map((v) => (
                <Link key={v.id} to={`/app/decks/${deck.id}${v.id === 'overview' ? '' : `/${v.id}`}${query(fmt)}`} replace aria-current={v.id === tab ? 'page' : undefined} className={`deck-view ${v.id === tab ? 'is-on' : ''}`}>{v.label}</Link>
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
                  <p className="deck-stat__num num">{avgTurns ? <>{avgTurns.toFixed(1)} <small>turns</small></> : '—'}</p>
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
              <DeckChanges deck={deck} />
            </>)}
            {tab === 'suggestions' && <Suggestions deck={deck} games={matches} />}
            {tab === 'sideboard' && <SideboardPlans games={matches} />}
            {tab === 'list' && <FullList deck={deck} />}
          </motion.div>
        </AnimatePresence>
      </div>
      <DeckSettingsSheet key={`s-${deck.id}-${sheet}`} deck={deck} open={sheet === 'settings'} onClose={() => setSheet(null)} />
      <ExportDeckSheet deck={deck} open={sheet === 'export'} onClose={() => setSheet(null)} />
      <NewDeckSheet open={sheet === 'new'} onClose={() => setSheet(null)} />
    </section>
  )
}
