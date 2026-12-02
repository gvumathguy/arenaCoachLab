import { CardArrow } from '../../components/CardArrow'
import { Link, useSearchParams } from 'react-router'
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

/** The variants in the URL (`?variant=historic`) and on a commander's card. */
const SHORT: Record<BrawlVariant, string> = { 'Standard Brawl': 'Standard', 'Historic Brawl': 'Historic', 'Competitive Brawl': 'Competitive' }
const slug = (v: BrawlVariant) => SHORT[v].toLowerCase()

export function BrawlPage() {
  const { decks } = useServices()
  const matches = useMatches()
  const [params] = useSearchParams()
  const deckOf = (id: string) => decks.getDeck(id)
  const variantOf = (m: (typeof matches)[number]) => gameVariant(m, deckOf(m.deckId))
  const all = matches.filter((m) => gameFormat(m, deckOf) === 'Brawl')
  // The variants play differently (60 or 100 cards, casual or ranked): each can be looked at alone.
  const variants = variantsPlayed(all, deckOf)
  const variant = variants.length > 1 ? variants.find((v) => slug(v) === params.get('variant')) : undefined
  const games = variant ? all.filter((m) => variantOf(m) === variant) : all
  const bDecks = brawlDecks(decks.listDecks(), all).filter((d) => !variant || games.some((m) => m.deckId === d.id))
  const p = formatProfile(games, bDecks)
  const commanders = decks.listCommanders()
    .map((c) => ({ c, gs: gamesOfCommander(c, games, deckOf) }))
    .filter((x) => !variant || x.gs.length)
  const listed = visibleDecks(bDecks)
  return (
    <section className="container fmt">
      <FormatHeader
        title="Brawl"
        profile={p}
        sub={<>{variant ?? 'One deck per commander'} · <span className="num">{commanders.length}</span> {commanders.length === 1 ? 'commander' : 'commanders'}, <span className="num">{p.games}</span> {p.games === 1 ? 'game' : 'games'}</>}
        nav={variants.length > 1 ? (
          <nav className="fmt-chips" aria-label="Brawl variants">
            <Link to="/app/brawl" replace className={`fmt-chip ${variant ? '' : 'is-on'}`} aria-current={variant ? undefined : 'page'}>All Brawl</Link>
            {variants.map((v) => <Link key={v} to={`/app/brawl?variant=${slug(v)}`} replace className={`fmt-chip ${v === variant ? 'is-on' : ''}`} aria-current={v === variant ? 'page' : undefined}>{v}</Link>)}
          </nav>
        ) : undefined}
      />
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
    </section>
  )
}
