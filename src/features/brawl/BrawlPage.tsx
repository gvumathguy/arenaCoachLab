import { CardArrow } from '../../components/CardArrow'
import { Link } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { brawlDecks, gameVariant, gamesOfCommander, variantsPlayed } from '../../core/brawl/commanders'
import { colorLabel, deckAccent } from '../../core/mana'
import type { BrawlVariant } from '../../core/models'
import { useMatches, useServices } from '../../core/services/appServices'
import { deckSize, formatPercent, formatRecord, gameFormat, matchCount, record, visibleDecks, winRate } from '../../core/stats'
import { formatProfile } from '../../core/analysis/formatProfile'
import { FormatHeader, FormatProfileView } from '../formatProfile/FormatProfile'
import '../../components/chip.css'
import '../formats.css'
import { applyFilter, filterOptions, isDefaultFilter } from '../../core/analysis/filters'
import { FilterBar, FilterEmpty } from '../analysis/FilterBar'
import { FILTER_SCOPES, usePageFilter } from '../analysis/useFilter'

/** The variants on a commander's card (and, lower-cased, in the URL: `?variant=historic`). */
const SHORT: Record<BrawlVariant, string> = { 'Standard Brawl': 'Standard', 'Historic Brawl': 'Historic', 'Competitive Brawl': 'Competitive' }
/** The bar's filters: the variant is the chips above the title. */
const BAR = FILTER_SCOPES.brawl.keys.filter((k) => k !== 'variant')

export function BrawlPage() {
  const { decks } = useServices()
  const matches = useMatches()
  const deckOf = (id: string) => decks.getDeck(id)
  const variantOf = (m: (typeof matches)[number]) => gameVariant(m, deckOf(m.deckId))
  const all = matches.filter((m) => gameFormat(m, deckOf) === 'Brawl')
  const everyDeck = decks.listDecks()
  // The live app's Brawl filters: variant, commander, deck, period and queue (Brawl is best of 1 only).
  const page = usePageFilter(FILTER_SCOPES.brawl, { deckIds: [...new Set(all.map((m) => m.deckId))] })
  // The variants play differently (60 or 100 cards, casual or ranked): each can be looked at alone.
  const variants = variantsPlayed(all, deckOf)
  const filter = variants.length > 1 ? page.filter : { ...page.filter, variant: 'all' as const }
  const variant = filter.variant === 'all' ? undefined : filter.variant
  const ctx = { commanders: decks.listCommanders() }
  const games = applyFilter(all, filter, everyDeck, ctx)
  const hidden = all.length > 0 && games.length === 0
  const narrowed = !isDefaultFilter(filter, FILTER_SCOPES.brawl.keys)
  const bDecks = brawlDecks(everyDeck, all).filter((d) => !narrowed || games.some((m) => m.deckId === d.id))
  const p = formatProfile(games, bDecks)
  const commanders = ctx.commanders
    .map((c) => ({ c, gs: gamesOfCommander(c, games, deckOf) }))
    .filter((x) => !narrowed || x.gs.length)
  const listed = visibleDecks(bDecks)
  return (
    <section className="container fmt">
      <FormatHeader
        title="Brawl"
        profile={p}
        sub={<>{variant ?? 'One deck per commander'} · <span className="num">{commanders.length}</span> {commanders.length === 1 ? 'commander' : 'commanders'}, <span className="num">{p.games}</span> {p.games === 1 ? 'game' : 'games'}</>}
        nav={variants.length > 1 ? (
          <nav className="fmt-chips" aria-label="Brawl variants">
            <Link to={`/app/brawl${page.search({ variant: 'all' })}`} replace className={`fmt-chip ${variant ? '' : 'is-on'}`} aria-current={variant ? undefined : 'page'}>All Brawl</Link>
            {variants.map((v) => <Link key={v} to={`/app/brawl${page.search({ variant: v })}`} replace className={`fmt-chip ${v === variant ? 'is-on' : ''}`} aria-current={v === variant ? 'page' : undefined}>{v}</Link>)}
          </nav>
        ) : undefined}
      />
      <FilterBar filter={filter} set={page.set} reset={page.reset} show={BAR} options={filterOptions(all, filter, everyDeck, ctx)} />
      {hidden ? <FilterEmpty /> : <>
      <FormatProfileView p={p} name={variant ?? 'Brawl'} />
      <h2 className="fmt__h2">Commanders</h2>
      <ul className="cards3" aria-label="Commanders">
        {commanders.map(({ c, gs }) => {
          const r = record(gs)
          const played = variants.length > 1 ? variants.filter((v) => gs.some((m) => variantOf(m) === v)) : []
          return (
            <li key={c.id}>
              <Link to={`/app/brawl/${c.id}`} className="fcard card-link" style={{ ['--deck-g' as string]: deckAccent(c.colors).gradient }}><CardArrow />
                <span className="fcard__top"><span className="fcard__name">{c.name}</span><ManaPips colors={c.colors} size={16} /></span>
                <span className="fcard__meta">{matchCount(r)} {matchCount(r) === 1 ? 'match' : 'matches'}{played.length ? ` · ${played.map((v) => SHORT[v]).join(' · ')}` : ''}</span>
                <span className="fcard__stats"><span className="num">{formatRecord(r)}</span><span className="fcard__big num">{formatPercent(winRate(gs))}</span></span>
              </Link>
            </li>
          )
        })}
      </ul>
      {listed.length > 0 && <>
        <h2 className="fmt__h2">Brawl decks</h2>
        <ul className="cards3" aria-label="Brawl decks">
          {listed.map((d) => {
            const gs = games.filter((m) => m.deckId === d.id)
            const r = record(gs)
            return (
              <li key={d.id}>
                <Link to={`/app/decks/${d.id}`} className="fcard card-link" style={{ ['--deck-g' as string]: deckAccent(d.colors).gradient }}><CardArrow />
                  <span className="fcard__top"><span className="fcard__name">{d.name}</span><ManaPips colors={d.colors} size={16} /></span>
                  <span className="fcard__meta">{colorLabel(d.colors)}{deckSize(d) ? ` · ${deckSize(d)} cards` : ''}</span>
                  <span className="fcard__stats"><span className="num">{formatRecord(r)}</span><span className="fcard__big num">{formatPercent(winRate(gs))}</span></span>
                </Link>
              </li>
            )
          })}
        </ul>
      </>}
      </>}
    </section>
  )
}
