import { CardArrow } from '../../components/CardArrow'
import { Link, Navigate, useParams } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { summary } from '../../core/analysis/summary'
import { colorLabel, deckAccent } from '../../core/mana'
import type { Format } from '../../core/models'
import { useMatches, useServices } from '../../core/services/appServices'
import { formatPercent, record } from '../../core/stats'
import '../../components/chip.css'
import '../formats.css'

const FORMATS: Format[] = ['Standard', 'Historic', 'Explorer']

export function ConstructedPage() {
  const { format: raw } = useParams()
  const { decks } = useServices()
  const matches = useMatches()
  if (raw && !FORMATS.includes(raw as Format)) return <Navigate to="/app/constructed" replace />
  const format = (raw as Format) ?? 'Standard'
  const rank = decks.ranks().find((r) => r.format === format)
  const fDecks = decks.listDecks().filter((d) => d.format === format)
  const games = matches.filter((m) => fDecks.some((d) => d.id === m.deckId))
  const s = summary(games)
  return (
    <section className="container fmt">
      <header className="fmt__head">
        <p className="eyebrow">Constructed</p>
        <h1>{format}</h1>
      </header>
      <nav className="fmt-chips" aria-label="Formats">
        {FORMATS.map((f) => <Link key={f} to={`/app/constructed/${f}`} replace className={`fmt-chip ${f === format ? 'is-on' : ''}`} aria-current={f === format ? 'page' : undefined}>{f}</Link>)}
      </nav>
      <div className="fmt-two">
        <div className="panel-card">
          <h2 className="panel-card__h">Rank</h2>
          {rank ? (
            <div className="rank">
              <span className="rank__gem" aria-hidden="true">{rank.tier[0]}</span>
              <div>
                <p className="rank__tier">{rank.tier}{rank.tier === 'Mythic' ? '' : ` ${rank.step}`}</p>
                <p className="rank__sub">{rank.mythicPercent ? `Top ${100 - rank.mythicPercent}% of Mythic` : `Step ${rank.step} of 4`} · this season</p>
              </div>
            </div>
          ) : <p className="muted">No rank yet in {format}.</p>}
        </div>
        <div className="panel-card">
          <h2 className="panel-card__h">This format</h2>
          <dl className="profile">
            <div><dt>Games</dt><dd className="num">{s.games}</dd></div>
            <div><dt>Win rate</dt><dd className="num">{formatPercent(s.gameWinRate)}</dd></div>
            <div><dt>Match win rate</dt><dd className="num">{formatPercent(s.matchWinRate)}</dd></div>
            <div><dt>Average game</dt><dd className="num">{s.avgMinutes == null ? '—' : `${s.avgMinutes.toFixed(1)} min`}</dd></div>
          </dl>
        </div>
      </div>
      <div className="panel-card">
        <h2 className="panel-card__h">{format} decks</h2>
        <ul className="cards3">
          {fDecks.map((d) => {
            const gs = matches.filter((m) => m.deckId === d.id)
            const r = record(gs)
            const a = deckAccent(d.colors)
            return (
              <li key={d.id}>
                <Link to={`/app/decks/${d.id}`} className="fcard card-link" style={{ ['--deck-g' as string]: a.gradient }}><CardArrow />
                  <span className="fcard__top"><span className="fcard__name">{d.name}</span><ManaPips colors={d.colors} size={16} /></span>
                  <span className="fcard__meta">{colorLabel(d.colors)}</span>
                  <span className="fcard__stats"><span className="num">{r.wins}–{r.losses}</span><span className="fcard__big num">{formatPercent(r.wins + r.losses ? r.wins / (r.wins + r.losses) : null)}</span></span>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
