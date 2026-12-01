import type { CSSProperties, ReactNode } from 'react'
import { ManaPips } from '../../components/ManaPips'
import type { FormatProfile } from '../../core/analysis/formatProfile'
import { COLORLESS, MANA, deckWash } from '../../core/mana'
import type { ManaColor } from '../../core/models'
import { formatPercent } from '../../core/stats'
import './formatProfile.css'

const fill = (c: ManaColor | 'C') => (c === 'C' ? COLORLESS : MANA[c].fill)
const colorName = (c: ManaColor | 'C') => (c === 'C' ? 'Colorless' : MANA[c].name)

/**
 * A format page's header in the colors you actually play there: a wash from
 * your main colors behind the title, and a band splitting your games by color.
 * With no games yet it stays neutral.
 */
export function FormatHeader({ title, sub, profile, nav }: { title: string; sub?: ReactNode; profile: FormatProfile; nav?: ReactNode }) {
  const main = profile.colors.filter((c) => c.share >= 0.12 && c.color !== 'C').sort((a, b) => b.share - a.share).map((c) => c.color as ManaColor)
  const style = main.length ? ({ ['--fmt-wash' as string]: deckWash(main) } as CSSProperties) : undefined
  return (
    <header className={`fhead ${main.length ? 'has-wash' : ''}`} style={style}>
      <span className="fhead__wash" aria-hidden="true" />
      {nav}
      <h1 className="fhead__title">{title}</h1>
      {sub && <p className="fhead__sub">{sub}</p>}
      {profile.games > 0 && <ColorBand colors={profile.colors} />}
    </header>
  )
}

/** Your games split by deck color, as one band with a legend. */
export function ColorBand({ colors }: { colors: FormatProfile['colors'] }) {
  const label = colors.map((c) => `${colorName(c.color)} ${Math.round(c.share * 100)}%`).join(', ')
  return (
    <figure className="cband" aria-label={`Your games by deck color: ${label}`}>
      <span className="cband__bar" aria-hidden="true">
        {colors.map((c) => <i key={c.color} style={{ flexGrow: c.share, background: fill(c.color) }} />)}
      </span>
      <figcaption className="cband__legend" aria-hidden="true">
        {colors.map((c) => (
          <span key={c.color}><b style={{ background: fill(c.color) }} />{colorName(c.color)} <span className="num">{Math.round(c.share * 100)}%</span></span>
        ))}
      </figcaption>
    </figure>
  )
}

/** A win rate as a bar against the 50% line, with the number and sample size. */
function Meter({ label, split, lead }: { label: ReactNode; split: { games: number; winRate: number | null }; lead?: ReactNode }) {
  const v = split.winRate
  return (
    <div className="meter-row">
      <span className="meter-row__label">{lead}{label}</span>
      <span className={`meter ${v == null ? 'is-empty' : v >= 0.5 ? 'is-up' : 'is-down'}`} aria-hidden="true">
        <i style={{ width: `${Math.round((v ?? 0) * 100)}%` }} />
        <b />
      </span>
      <span className="meter-row__val num">{formatPercent(v)}</span>
      <span className="meter-row__n num">{split.games}</span>
    </div>
  )
}

const MANA_KIND = { normal: 'Smooth', screw: 'Screw', flood: 'Flood', both: 'Both' } as const

/** How you play a format: results, how games open, and who you face. */
export function FormatProfileView({ p, name }: { p: FormatProfile; name: string }) {
  if (!p.games) return <div className="panel-card"><p className="muted">No {name} games yet. Play one and it shows up here after a Sync.</p></div>
  return (
    <div className="fprof">
      <section className="panel-card fprof__results" aria-label="Results">
        <h2 className="panel-card__h">Results</h2>
        <p className="fprof__big"><span className="num">{formatPercent(p.winRate)}</span><span className="fprof__rec num">{p.wins}–{p.losses}</span></p>
        <span className="fprof__dots" aria-label={`Last ${p.last10.length}, newest first: ${p.last10.map((w) => (w ? 'W' : 'L')).join(' ')}`}>
          {p.last10.map((w, i) => <i key={i} className={w ? 'is-w' : 'is-l'} />)}
        </span>
        <dl className="fprof__list">
          <div><dt>Match win rate</dt><dd className="num">{formatPercent(p.matchWinRate)} <span className="muted">· {p.matches} matches</span></dd></div>
          {p.bo1.games > 0 && <div><dt>Bo1</dt><dd className="num">{formatPercent(p.bo1.winRate)} <span className="muted">· {p.bo1.games} games</span></dd></div>}
          {p.bo3.games > 0 && <div><dt>Bo3</dt><dd className="num">{formatPercent(p.bo3.winRate)} <span className="muted">· {p.bo3.games} matches</span></dd></div>}
          <div><dt>Average game</dt><dd className="num">{p.avgTurns == null ? '—' : `${p.avgTurns.toFixed(1)} turns`}{p.avgMinutes != null ? <span className="muted"> · {p.avgMinutes.toFixed(0)} min</span> : null}</dd></div>
        </dl>
      </section>

      <section className="panel-card fprof__open" aria-label="Openings and mana">
        <h2 className="panel-card__h">Openings and mana</h2>
        <div className="meters">
          <div className="meters__head"><span /><span /><span>Win rate</span><span>Games</span></div>
          <Meter label="On the play" split={p.onPlay} />
          <Meter label="On the draw" split={p.onDraw} />
          {p.mulligan && <>
            <Meter label="Kept seven" split={p.mulligan.kept7} />
            <Meter label="After a mulligan" split={p.mulligan.mulled} />
          </>}
        </div>
        {p.mulligan && <p className="fprof__note">You mulliganed in <strong className="num">{formatPercent(p.mulligan.rate)}</strong> of games.</p>}
        {p.mana && (
          <figure className="mbar" aria-label={`Mana: ${p.mana.map((m) => `${MANA_KIND[m.kind]} ${Math.round(m.share * 100)}%`).join(', ')}`}>
            <span className="mbar__bar" aria-hidden="true">{p.mana.filter((m) => m.share > 0).map((m) => <i key={m.kind} className={`is-${m.kind}`} style={{ flexGrow: m.share }} />)}</span>
            <figcaption className="mbar__legend">
              {p.mana.filter((m) => m.share > 0).map((m) => (
                <span key={m.kind}><b className={`is-${m.kind}`} />{MANA_KIND[m.kind]} <span className="num">{Math.round(m.share * 100)}%</span>{m.winRate != null && <span className="muted num"> · wins {formatPercent(m.winRate)}</span>}</span>
              ))}
            </figcaption>
          </figure>
        )}
        <p className="muted fprof__foot">{p.detailed < p.games ? `Mulligans and mana from the ${p.detailed} of ${p.games} games with turn-by-turn detail.` : 'Play/draw, mulligans and mana from every game.'}</p>
      </section>

      <section className="panel-card fprof__opp" aria-label="Who you face">
        <h2 className="panel-card__h">Who you face</h2>
        <div className="meters">
          <div className="meters__head"><span /><span /><span>Win rate</span><span>Games</span></div>
          {p.opponents.slice(0, 6).map((o) => (
            <Meter key={o.label} label={o.label} split={o} lead={o.colors.length ? <ManaPips colors={o.colors} size={14} /> : null} />
          ))}
        </div>
        {p.opponents.length > 6 && <p className="muted fprof__foot">And {p.opponents.length - 6} more. Analysis › Matchups has them all.</p>}
      </section>
    </div>
  )
}
