import { useState } from 'react'
import { ArchetypeCredit } from '../../components/ArchetypeCredit'
import { CardName } from '../../components/CardName'
import { ManaPips } from '../../components/ManaPips'
import { OpponentName } from '../../components/OpponentName'
import { deckHealth, nextSteps } from '../../core/analysis/advice'
import { MIN_DRAWN_SHOWN, MIN_OPENED_SHOWN, deckShape, mostPlayed, type DeckStats } from '../../core/analysis/deckCards'
import { MIN_SUGGESTION_GAMES, swapInsight, type ShownSwap } from '../../core/analysis/deckSwaps'
import { matchups } from '../../core/analysis/matchups'
import { flagRate, MIN, pickFlags, rateStrength, whyLine } from '../../core/analysis/highlight'
import { HighlightChip } from '../../components/Highlight'
import { sideboardPlans } from '../../core/analysis/sideboard'
import { MANA } from '../../core/mana'
import type { Deck, MatchResult } from '../../core/models'
import { useCards } from '../../core/services/appServices'
import { formatPercent } from '../../core/stats'
import { DeckList } from './DeckList'
import type { DeckAdvice } from './useDeckAdvice'

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
/** "Play 3 more games with this deck for card suggestions (2 so far)." */
const needsGames = (have: number) => `Play ${plural(MIN_SUGGESTION_GAMES - have, 'more game')} with this deck for card suggestions (${have} so far).`
/** Where a deck's ideas come from, said plainly: nothing is searched outside the player's own decks. */
const ideaSource = (deck: Deck) =>
  deck.format === 'Limited'
    ? 'Cards to try, not certainties: from this deck’s sideboard (the rest of your pool).'
    : `Cards to try, not certainties: from this deck’s sideboard and your other ${deck.format} decks. The wider ${deck.format} card pool and format legality aren’t checked yet.`

const Close = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
)

export function Suggestions({ deck, games, advice }: { deck: Deck; games: MatchResult[]; advice: DeckAdvice }) {
  const { plan, stats, tips, shown } = advice
  const h = deckHealth(games)
  const items: { tone: 'fix' | 'good' | 'watch'; title: string; body: string; card?: string }[] = [
    ...tips,
    ...nextSteps(games, [deck]).filter((s) => s.title !== 'Nothing urgent'),
    ...h.watch.map((w) => ({ tone: 'watch' as const, title: 'Weak spot', body: w })),
  ]
  const keys = plan.shown.slice(0, 10)
  const withIdeas = shown.filter((s) => s.ideas.length)
  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Suggestions</h2>
      <p className="muted deck-note">What to change in {deck.name}, from its {plural(games.length, 'game')}.</p>
      <div className="deck-plan">
        <p className="deck-plan__line">Plan: {plan.plan}</p>
        {plan.engines.length > 0 && <p className="deck-plan__engines muted">Runs on {plan.engines.map((n, i) => <span key={n}>{i > 0 && ', '}<CardName name={n} /></span>)}</p>}
        {keys.length > 0 && (
          <>
            <h3 className="deck-sub">Key cards · never suggested as cuts</h3>
            <ul className="deck-keys" aria-label="Key cards">
              {keys.map((k) => (
                <li key={k.name} className={`deck-key ${k.role === 'kept' ? 'deck-key--kept' : ''}`}>
                  <span className="deck-key__text"><CardName name={k.name} /><span className="deck-key__why">{k.why}</span></span>
                  {k.role === 'kept' && <button type="button" className="deck-key__x" aria-label={`Stop keeping ${k.name}`} onClick={() => advice.setKeep(k.name, false)}><Close /></button>}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {stats.games < MIN_SUGGESTION_GAMES && <p className="deck-gate">{needsGames(stats.games)}</p>}
      <ul className="steps">
        {(items.length ? items : [{ tone: 'good' as const, title: 'Nothing to change yet', body: 'Play more games with this deck to sharpen the suggestions.' }]).map((s, i) => (
          <li key={i} className={`step step--${s.tone}`}>
            <span className="step__tone">{s.tone === 'fix' ? 'Fix' : s.tone === 'good' ? 'Keep' : 'Watch'}</span>
            <div>
              <p className="step__title">{s.title}</p>
              <p className="step__body">{s.body}</p>
              {s.card && <button type="button" className="deck-btn" aria-label={`Keep this card: ${s.card}`} onClick={() => advice.setKeep(s.card!, true)}>Keep this card</button>}
            </div>
          </li>
        ))}
      </ul>
      {withIdeas.length > 0 && (
        <section className="deck-ideas">
          <h3 className="deck-sub deck-sub--lead">Ideas to test</h3>
          <p className="muted deck-ideas__src">{ideaSource(deck)}</p>
          <div className="deck-ideas__grid">
            {withIdeas.map((s) => (
              <div key={s.cut} className="deck-idea">
                <p className="deck-idea__for">In place of <CardName name={s.cut} /> <span className="muted">({s.slot})</span></p>
                <ul>
                  {s.ideas.slice(0, 3).map((i) => (
                    <li key={i.name}>
                      <CardName name={i.name} grpId={i.grpId} className="deck-idea__name" />
                      <span className="deck-idea__why">{i.why}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
      {shown.length > 0 && withIdeas.length === 0 && <p className="muted deck-ideas__none">No card in your sideboard{deck.format === 'Limited' ? '' : ` or other ${deck.format} decks`} fits the slot of {shown.map((s) => s.cut).join(' or ')} yet.</p>}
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

/** Games against one deck type before a win rate shows (below it, the record alone): as Analysis › Matchups. */
const MIN_MATCHUP_GAMES = 5

/** The deck's record against each kind of opponent, most faced first. */
export function DeckMatchups({ games }: { games: MatchResult[] }) {
  const rows = matchups(games)
  const enough = rows.filter((m) => m.games >= MIN_MATCHUP_GAMES)
  // Best and worst are named decks only: "Unknown deck" is whatever the log couldn't tell apart.
  const named = enough.filter((m) => m.archetype !== 'Unknown deck')
  const best = [...named].sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0))[0]
  const worst = [...named].sort((a, b) => (a.winRate ?? 1) - (b.winRate ?? 1))[0]
  // One standout and one needs work at most, by the matchup rule (8 games); "Unknown deck" is never flagged.
  const flags = pickFlags(rows, (m) => (m.archetype === 'Unknown deck' ? null : flagRate(m.wins, m.games, MIN.matchup)), (m) => rateStrength(m.wins, m.games))
  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Matchups</h2>
      <p className="muted deck-note">
        {best && worst && (best.winRate ?? 0) > (worst.winRate ?? 0)
          ? <>Best against {best.archetype} ({formatPercent(best.winRate)} of {best.games} games), worst against {worst.archetype} ({formatPercent(worst.winRate)} of {worst.games}).</>
          : <>This deck’s games against each kind of deck, most faced first.</>}
      </p>
      {rows.length === 0 ? <p className="muted">No games with this deck yet.</p> : (
        <>
          <ul className="deck-mu">
            {rows.map((m) => {
              const rated = m.games >= MIN_MATCHUP_GAMES
              const flag = flags.get(m) ?? null
              return (
                <li key={m.archetype} className={`deck-mu__row ${flag ? `hl-pair is-${flag}` : ''}`}>
                  {/* The chip sits under the name: each row is its own grid, so a chip after the rate would push the columns out of line. */}
                  <span className="deck-mu__name"><OpponentName name={m.archetype} type={m.deckType} /><HighlightChip flag={flag} why={whyLine(flag, m.wins, m.games, 'games')} /></span>
                  <span className="deck-mu__games num">{plural(m.games, 'game')}</span>
                  <span className="deck-mu__rec num">{m.wins}–{m.losses}{m.draws ? `–${m.draws}` : ''}</span>
                  <span className="deck-mu__rate num hl-num">{rated ? formatPercent(m.winRate) : <span className="muted" title={`Needs ${MIN_MATCHUP_GAMES} games`}>—</span>}</span>
                  {rated && m.postBoardGames >= MIN_MATCHUP_GAMES && <span className="deck-mu__more">After sideboarding: {formatPercent(m.postBoard)} of {m.postBoardGames} games</span>}
                </li>
              )
            })}
          </ul>
          <p className="muted deck-foot">A win rate shows from {MIN_MATCHUP_GAMES} games against a deck type; with fewer, the record alone.</p>
          {rows.some((m) => m.deckType) && <ArchetypeCredit className="muted deck-foot" />}
        </>
      )}
    </div>
  )
}

/** The cards cast most, and how those games went (the live app's "Most played"). */
export function MostPlayed({ stats }: { stats: DeckStats }) {
  const rows = mostPlayed(stats)
  // Games won when it was cast: flagged from 20 games, one standout and one needs work at most.
  const wins = (c: (typeof rows)[number]) => Math.round((c.winRateCast ?? 0) * c.castGames)
  const flags = pickFlags(rows, (c) => flagRate(wins(c), c.castGames, MIN.card), (c) => rateStrength(wins(c), c.castGames))
  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Most played</h2>
      {rows.length === 0 ? <p className="muted">No cards cast in these games yet.</p> : (
        <>
          <p className="muted deck-note">The cards you cast most, and how those games went.</p>
          <ul className="deck-played">
            {rows.map((c) => {
              const flag = flags.get(c) ?? null
              return (
                <li key={c.card} className={flag ? `hl-pair is-${flag}` : undefined}>
                  <span className="deck-played__name"><CardName name={c.card} /><HighlightChip flag={flag} why={whyLine(flag, wins(c), c.castGames, 'games cast')} /></span>
                  <span className="deck-played__n num">cast {c.casts}× in {plural(c.castGames, 'game')}</span>
                  <span className="deck-played__rate num hl-num">{c.castGames >= MIN_DRAWN_SHOWN ? `${formatPercent(c.winRateCast)} won` : <span className="muted">too few games</span>}</span>
                </li>
              )
            })}
          </ul>
          <p className="muted deck-foot">From the {plural(stats.castKnown, 'game')} with casts recorded{stats.castKnown < stats.games ? ` (of ${stats.games}; games synced before casts were kept have none)` : ''}. A win rate shows from {MIN_DRAWN_SHOWN} games the card was cast in.</p>
        </>
      )}
    </div>
  )
}

/** One swap: the card to take out, the card to try, why, and what the player can do about it. */
function SwapCard({ deck, games, swap, advice }: { deck: Deck; games: MatchResult[]; swap: ShownSwap; advice: DeckAdvice }) {
  const insight = swapInsight(deck, games, swap.cut)
  const rest = swap.ideas.filter((i) => i.name !== swap.add?.name)
  return (
    <li className="deck-swap">
      <p className="deck-swap__line"><span className="deck-tag deck-tag--cut">Take out</span><CardName name={swap.cut} className="deck-swap__card" /><span className="muted">{swap.slot}</span></p>
      {swap.add
        ? <p className="deck-swap__line"><span className="deck-tag deck-tag--add">Try instead</span><CardName name={swap.add.name} grpId={swap.add.grpId} className="deck-swap__card" /></p>
        : <p className="deck-swap__line muted">Nothing in your sideboard{deck.format === 'Limited' ? '' : ` or other ${deck.format} decks`} fits this slot yet.</p>}
      <p className="deck-swap__why">{swap.why}</p>
      {swap.add && <p className="deck-swap__why">{swap.add.why}</p>}
      <div className="deck-swap__actions">
        {swap.add && <button type="button" className="deck-btn" onClick={() => advice.dismiss(swap.cut, swap.add!.name)}>Try another card</button>}
        <button type="button" className="deck-btn" onClick={() => advice.dismiss(swap.cut)}>Keep {swap.cut}</button>
      </div>
      <details className="deck-swap__more">
        <summary>Why, matchups and other options</summary>
        <h4>Against other decks</h4>
        {insight.matchups.length === 0 ? <p className="muted">Not enough games against any one deck type yet (2 or more with it drawn).</p> : (
          <ul>
            {insight.matchups.map((m) => <li key={m.label}>{m.text}</li>)}
          </ul>
        )}
        {insight.notes.length > 0 && (<><h4>Other things that went into it</h4><ul>{insight.notes.map((n) => <li key={n}>{n}</li>)}</ul></>)}
        {rest.length > 0 && (
          <>
            <h4>Other cards that can do the job</h4>
            <ul className="deck-swap__alts">
              {rest.map((i) => (
                <li key={i.name}>
                  <span><CardName name={i.name} grpId={i.grpId} /> <span className="muted">{i.why}</span></span>
                  <button type="button" className="deck-btn" aria-label={`Use this: ${i.name}`} onClick={() => advice.use(swap, i.name)}>Use this</button>
                </li>
              ))}
            </ul>
          </>
        )}
      </details>
    </li>
  )
}

function Swaps({ deck, games, advice }: { deck: Deck; games: MatchResult[]; advice: DeckAdvice }) {
  const [showDismissed, setShowDismissed] = useState(false)
  const { shown, dismissed, stats } = advice
  return (
    <div className="deck-swaps">
      {shown.length === 0 ? (
        <p className="muted">
          {stats.games < MIN_SUGGESTION_GAMES ? needsGames(stats.games)
            : dismissed.length ? 'No more swaps to suggest.'
            : 'No swaps to suggest: no card in the list clearly drags the deck down or keeps getting stuck in hand.'}
        </p>
      ) : (
        <>
          <p className="muted deck-swaps__note">{ideaSource(deck)}</p>
          <ul className="deck-swaps__list" aria-label="Suggested swaps">
            {shown.map((s) => <SwapCard key={s.cut} deck={deck} games={games} swap={s} advice={advice} />)}
          </ul>
        </>
      )}
      <p className="muted deck-swaps__note">Export and Copy use your current list.</p>
      {dismissed.length > 0 && (
        <div className="deck-swaps__gone">
          <button type="button" className="deck-btn" aria-expanded={showDismissed} onClick={() => setShowDismissed((v) => !v)}>{showDismissed ? 'Hide dismissed' : `Show dismissed (${dismissed.length})`}</button>
          {showDismissed && (
            <ul>
              {dismissed.map((d) => {
                const text = d.add ? `Cut ${d.cut} → ${d.add}` : `Keep ${d.cut} (suggestion removed)`
                return <li key={`${d.cut}|${d.add ?? ''}`}><span>{text}</span><button type="button" className="deck-btn" aria-label={`Restore: ${text}`} onClick={() => advice.restore(d.cut, d.add)}>Restore</button></li>
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

/** Bars for mana value 0 to 6+, each with its count; and each color's share of the colored spells. */
function Shape({ deck }: { deck: Deck }) {
  const cards = useCards()
  const s = deckShape(deck, (c) => ((c.grpId != null ? cards.byId(c.grpId) : undefined) ?? cards.byName(c.name))?.manaValue)
  const top = Math.max(1, ...s.curve)
  return (
    <aside className="deck-shape">
      <h3 className="deck-sub">Mana curve</h3>
      {s.spells - s.unknown === 0 ? <p className="muted">Mana values aren’t known for this deck’s cards.</p> : (
        <ol className="deck-curve" aria-label="Mana curve">
          {s.curve.map((n, mv) => (
            <li key={mv} aria-label={`${plural(n, 'card')} at mana value ${mv === 6 ? '6 or more' : mv}`}>
              <span className="deck-curve__n num" aria-hidden="true">{n}</span>
              <span className="deck-curve__bar" aria-hidden="true" style={{ height: `${3 + (61 * n) / top}px` }} />
              <span className="deck-curve__mv num" aria-hidden="true">{mv === 6 ? '6+' : mv}</span>
            </li>
          ))}
        </ol>
      )}
      {s.unknown > 0 && s.spells - s.unknown > 0 && <p className="muted deck-foot">{plural(s.unknown, 'card')} without a known mana value left out.</p>}
      {s.colors.length > 0 && (
        <>
          <h3 className="deck-sub">Colors</h3>
          <ul className="deck-colors">
            {s.colors.map((c) => <li key={c.color}><ManaPips colors={[c.color]} size={14} /><span>{MANA[c.color].name} {Math.round(c.share * 100)}%</span></li>)}
          </ul>
        </>
      )}
    </aside>
  )
}

/** The Deck list tab: the current list with each card's win rates, or the suggested list with its swaps; the curve beside it. */
export function FullList({ deck, games, advice }: { deck: Deck; games: MatchResult[]; advice: DeckAdvice }) {
  const [suggested, setSuggested] = useState(false)
  const cards = useCards()
  const s = deckShape(deck, (c) => ((c.grpId != null ? cards.byId(c.grpId) : undefined) ?? cards.byName(c.name))?.manaValue)
  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Decklist</h2>
      <p className="muted deck-note">{s.total} cards · {s.lands} lands{s.avgManaValue != null ? ` · average mana value ${s.avgManaValue.toFixed(1)}` : ''}</p>
      <div className="deck-seg" role="group" aria-label="Which list">
        <button type="button" aria-pressed={!suggested} onClick={() => setSuggested(false)}>Current list</button>
        <button type="button" aria-pressed={suggested} onClick={() => setSuggested(true)}>Suggested list</button>
      </div>
      {suggested && <Swaps deck={deck} games={games} advice={advice} />}
      <div className="deck-listwrap">
        <DeckList deck={deck} stats={suggested ? undefined : advice.byCard} swaps={suggested ? advice.shown : undefined} />
        <Shape deck={deck} />
      </div>
      {!suggested && (
        <p className="muted deck-foot">
          {advice.stats.games === 0
            ? 'Card win rates appear once this deck has games with card detail.'
            : `Your game win rate when the card is drawn (shown from ${MIN_DRAWN_SHOWN} games) or in your opening hand (from ${MIN_OPENED_SHOWN}), over ${plural(advice.stats.games, 'game')}${advice.stats.openingKnown < advice.stats.games ? `; opening hands are known for ${advice.stats.openingKnown} of them` : ''}. Games that ended in a draw are left out.`}
        </p>
      )}
    </div>
  )
}
