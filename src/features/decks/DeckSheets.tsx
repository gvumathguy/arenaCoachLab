import { useEffect, useMemo, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { CardName } from '../../components/CardName'
import { arenaDeckText, deckFileName } from '../../core/deckText'
import { copyText, downloadText } from '../../core/download'
import type { Deck, MatchResult } from '../../core/models'
import { MIN_VERSION_MATCHES, deckHistory, enoughToCompare, type DeckVersion } from '../../core/analysis/deckVersions'
import { useCards } from '../../core/services/appServices'
import { listNameOf } from './useDeckAdvice'
import { formatPercent } from '../../core/stats'
import '../../components/chip.css'

/** Export: Arena's import format, to copy or download. */
export function ExportDeckSheet({ deck, open, onClose }: { deck: Deck; open: boolean; onClose: () => void }) {
  // The commander Arena logged; else (demo decks, older saves) the first single creature.
  const commander = deck.cards.find((c) => c.commander)?.name ?? (deck.format === 'Brawl' ? deck.cards.find((c) => c.type === 'creature' && c.count === 1)?.name : undefined)
  const text = arenaDeckText(deck, commander)
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  return (
    <Sheet open={open} title={`Export ${deck.name}`} onClose={onClose} wide>
      <p className="muted" style={{ margin: 0 }}>In Arena’s import format: copy it, then in Arena open Decks › Import.</p>
      <pre className="export-text" tabIndex={0} aria-label="Deck list in Arena format">{text}</pre>
      <div className="sheet__actions">
        <span className="grow muted" role="status">{copied === 'yes' ? 'Copied.' : copied === 'no' ? 'Your browser blocked copying; select the text instead.' : ''}</span>
        <button type="button" className="chip chip--sm" onClick={() => downloadText(deckFileName(deck.name), text)}>Download .txt</button>
        <button type="button" className="chip chip--sm connect__primary" onClick={async () => setCopied((await copyText(text)) ? 'yes' : 'no')}>Copy for Arena</button>
      </div>
    </Sheet>
  )
}

/** What changed in the list between Syncs, newest first. */
export function DeckChanges({ deck }: { deck: Deck }) {
  if (!deck.history?.length) return null
  const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Recent changes</h2>
      <ul className="deck-changes">
        {deck.history.slice(0, 5).map((h, i) => (
          <li key={`${h.at}-${i}`}>
            <span className="muted">{fmt.format(new Date(h.at))}</span>
            <span>
              {h.added.map((c) => <span key={`+${c.name}`} className="deck-changes__add">+{c.count} <CardName name={c.name} /> </span>)}
              {h.removed.map((c) => <span key={`-${c.name}`} className="deck-changes__cut">−{c.count} <CardName name={c.name} /> </span>)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

const day = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
const matchesText = (n: number) => `${n} ${n === 1 ? 'match' : 'matches'}`

/** "4 matches · 2–2 (50%)": the percent only once there are enough decided matches for it to mean something. */
function versionRecord(v: DeckVersion, filtered: boolean): string {
  if (!v.counted) return filtered ? 'No matches in this filter' : 'No matches yet'
  const wins = v.results.filter(Boolean).length
  const record = v.results.length ? ` · ${wins}–${v.results.length - wins}` : ''
  return `${matchesText(v.counted)}${record}${v.results.length >= MIN_VERSION_MATCHES ? ` (${formatPercent(v.winRate)})` : ''}`
}

/** How many versions show before "Show all". */
const VERSIONS_SHOWN = 5

/**
 * The deck's versions, newest first: each saved list the deck was played with, the cards in and
 * out of the 75, and the match win rate before and after (the live app's Changes card). Built
 * from every game of the deck; `counted` are the games under the page's filter, whose results count.
 * A deck whose games carry no list (saved by an older build, or Limited) falls back to the
 * changes seen between Syncs.
 */
export function DeckHistoryCard({ deck, games, counted }: { deck: Deck; games: readonly MatchResult[]; counted: readonly MatchResult[] }) {
  const cards = useCards()
  const version = cards.version()
  const [all, setAll] = useState(false)
  const history = useMemo(() => {
    const h = deckHistory(games, listNameOf(deck, cards), new Set(counted.map((m) => m.matchId ?? m.id)))
    // Cards neither the deck nor the card list could name (yet).
    return { ...h, unnamed: h.versions.filter((v) => Object.keys(v.cards).some((n) => /^Card #\d+$/.test(n))).length }
    // `version`: names arrive when the card list loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck, games, counted, cards, version])
  // The card list is still loading: a list of "Card #123" would read as changes that never happened.
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let on = true
    void cards.ready().then(() => { if (on) setLoaded(true) })
    return () => { on = false }
  }, [cards])
  if (history.unnamed > 0 && !loaded) {
    return (
      <div className="panel-card">
        <h2 className="panel-card__h">Changes</h2>
        <p className="muted" role="status">Loading card names…</p>
      </div>
    )
  }
  if (!history.versions.length) {
    if (deck.history?.length) return <DeckChanges deck={deck} />
    if (deck.format === 'Limited') return null
    return (
      <div className="panel-card">
        <h2 className="panel-card__h">Changes</h2>
        <p className="muted">{games.length ? 'These games were saved without the deck’s list. The history starts with the next match you sync.' : 'Play a match with this deck to start its history.'}</p>
      </div>
    )
  }
  const filtered = counted.length !== games.length
  const changes = [...history.changes].reverse()
  const first = history.versions[0]
  const shown = all ? changes : changes.slice(0, VERSIONS_SHOWN)
  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Changes</h2>
      <p className="muted deck-note">Cards swapped in and out of the 75 between matches, and how it went. Sideboarding during a match doesn’t count.</p>
      <ol className="deck-versions">
        {shown.map((c) => (
          <li key={c.after.n}>
            <h3 className="deck-versions__h">Version {c.after.n} <span className="muted">· {day.format(new Date(c.after.at))}</span></h3>
            <p className="deck-versions__cards">
              {c.commanderTo && <span>Commander: <CardName name={c.commanderFrom ?? ''} /> → <CardName name={c.commanderTo} /> </span>}
              {c.added.map((x) => <span key={`+${x.name}`} className="deck-changes__add">+{x.count} <CardName name={x.name} /> </span>)}
              {c.removed.map((x) => <span key={`-${x.name}`} className="deck-changes__cut">−{x.count} <CardName name={x.name} /> </span>)}
            </p>
            <p className="deck-versions__rate num">
              {enoughToCompare(c)
                ? `Win rate ${formatPercent(c.before.winRate)} in ${matchesText(c.before.results.length)} before → ${formatPercent(c.after.winRate)} in ${c.after.results.length} after`
                : `Not enough matches yet to compare win rates (${c.before.results.length} before, ${c.after.results.length} after; ${MIN_VERSION_MATCHES} each needed).`}
            </p>
          </li>
        ))}
        {(all || changes.length <= VERSIONS_SHOWN) && (
          <li>
            <h3 className="deck-versions__h">Version 1 · {history.unlisted ? 'first match with a saved list' : 'first played'} <span className="muted">{day.format(new Date(first.at))}</span></h3>
            <p className="deck-versions__rate num">{versionRecord(first, filtered)}</p>
            {history.unlisted > 0 && <p className="deck-versions__rate">{history.unlisted} {history.unlisted === 1 ? 'match was' : 'earlier matches were'} synced without a list, so changes before this one aren’t known.</p>}
          </li>
        )}
      </ol>
      {changes.length === 0 && <p className="muted deck-foot">No changes to this deck’s 75 yet.</p>}
      {changes.length > VERSIONS_SHOWN && <button type="button" className="deck-btn" onClick={() => setAll((v) => !v)}>{all ? 'Show fewer' : `Show all ${changes.length + 1} versions`}</button>}
    </div>
  )
}
