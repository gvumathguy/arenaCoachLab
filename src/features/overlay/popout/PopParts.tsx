/** Small pieces of the draft pop-up. Plain CSS motion only: nothing here imports Motion (see popout.css). */
import { forwardRef, useEffect, useState } from 'react'
import { useHostWindow, useLiveDraft } from './PopoutProvider'
import type { ManaColor } from '../../../core/models'
import { curveCounts, fitLabel, type Fit, type Ranked } from '../../../core/draft/draftPicks'
import { breakdownText } from '../../../core/draft/pickScore'
import type { DraftModel } from '../useDraftModel'

const MV_LABELS = ['1', '2', '3', '4', '5', '6+']

/** 9px colour dots and the letters ("RW"; colourless "C"); the letters are what a screen reader hears. */
export function PopColours({ colours }: { colours: readonly ManaColor[] }) {
  const letters = colours.length ? colours.join('') : 'C'
  return (
    <span className="pop-colours" role="group" aria-label={`Colours: ${colours.length ? colours.join(' ') : 'colourless'}`}>
      <span className="pop-dots" aria-hidden="true">
        {(colours.length ? colours : ['C']).map((c) => <i key={c} className={`pop-dot pop-dot--${c}`} />)}
      </span>
      <span className="pop-letters" aria-hidden="true">{letters}</span>
    </span>
  )
}

/** Shape + word: filled square for Yours / Any deck, hollow for Adds X. */
export function PopFit({ fit }: { fit: Fit }) {
  return (
    <span className={`pop-fit pop-fit--${fit.kind}`}>
      <i aria-hidden="true" />
      {fitLabel(fit)}
    </span>
  )
}

/** Letter grade over the win rate (ATA for pick-order-only sets); one spoken sentence for both. */
export function PopGrade({ card, model, xl, pctOnly }: { card: Ranked; model: DraftModel; xl?: boolean; pctOnly?: boolean }) {
  const r = model.rating(card)
  const g = model.grade(card)
  const pct = r?.gih != null ? `${(r.gih * 100).toFixed(1)}%` : r?.ata != null ? `ATA ${r.ata.toFixed(1)}` : ''
  const spoken = g && r?.gih != null ? `Grade ${g.letter}, ${pct} win rate when drawn` : r?.gih != null ? `${pct} win rate when drawn` : r?.ata != null ? `Picked ${r.ata.toFixed(1)} on average` : 'No rating'
  if (pctOnly) return <span className="pop-pct"><span className="visually-hidden">{spoken}</span><span aria-hidden="true">{pct}</span></span>
  // No win rate behind the card: its estimated quality (0 to 100) stands where the letter would.
  const est = !g && r?.gih == null ? model.rank(card) : undefined
  if (est) {
    return (
      <>
        <span className="visually-hidden">Card quality {est.quality} of 100, an estimate{r?.ata != null ? `; picked ${r.ata.toFixed(1)} on average` : ''}</span>
        <span className={`pop-grade pop-grade--est ${xl ? 'pop-grade--xl' : ''}`} aria-hidden="true">{est.quality}</span>
        {xl && <span className="pop-pct" aria-hidden="true">{pct || 'estimate'}</span>}
      </>
    )
  }
  return (
    <>
      <span className="visually-hidden">{spoken}</span>
      <span className={`pop-grade ${xl ? 'pop-grade--xl' : ''} ${g ? '' : 'pop-grade--none'}`} aria-hidden="true">{g?.letter ?? '–'}</span>
      {xl && <span className="pop-pct" aria-hidden="true">{pct}</span>}
    </>
  )
}

/** The pick score (0 to 100): how strongly the card is recommended for your deck right now. Hover for what made it. */
export function PopScore({ card, model, label }: { card: Ranked; model: DraftModel; label?: boolean }) {
  const r = model.rank(card)
  if (!r) return null
  return (
    <span className="pop-ps" title={`Pick score ${r.pickScore} · ${breakdownText(r)}`}>
      <span className="visually-hidden">Pick score {r.pickScore}</span>
      <span aria-hidden="true">{label ? 'Pick ' : ''}{r.pickScore}</span>
    </span>
  )
}

/** The list's top pick, large, with its grade in brass. */
export function PopHero({ card, model, reason, showFit, enter }: { card: Ranked; model: DraftModel; reason: string; showFit: boolean; enter: boolean }) {
  return (
    <article className={`pop-hero ${enter ? 'pop-enter' : ''}`} aria-label={`Top pick: ${card.name}`}>
      <div className="pop-hero-body">
        <p className="pop-hero-name"><span className="pop-name" title={card.name}>{card.name}</span></p>
        <p className="pop-meta">
          <PopColours colours={card.colors} />
          {showFit && <> <PopFit fit={card.fit} /></>}
          {reason && <span className={showFit ? 'pop-reg' : ''}> · {reason}</span>}
        </p>
      </div>
      <div className="pop-hero-grade">
        <PopGrade card={card} model={model} xl />
        <PopScore card={card} model={model} label />
      </div>
    </article>
  )
}

/** A ranked row: rank, grade, name and colours, then the fit tag (Best overall) or the win rate. */
export function PopRow({ card, rank, model, right, className = '', enterStep, why }: { card: Ranked; rank: number; model: DraftModel; right: 'fit' | 'pct' | 'both'; className?: string; enterStep?: number; why?: boolean }) {
  const enter = enterStep != null ? `pop-enter pop-enter--${Math.min(enterStep, 2)}` : ''
  const r = why ? model.rank(card) : undefined
  return (
    <li className={`pop-row ${right === 'both' ? 'pop-row--wide' : ''} ${r ? `pop-row--${r.tier} pop-row--why` : ''} ${enter} ${className}`}>
      <span className="pop-rank" aria-hidden="true">{rank}</span>
      <span className="pop-grade-cell"><PopGrade card={card} model={model} /></span>
      <span className="pop-row-name"><span className="pop-name" title={card.name}>{card.name}</span> <PopColours colours={card.colors} /></span>
      {right !== 'pct' && <PopFit fit={card.fit} />}
      {right !== 'fit' && <PopGrade card={card} model={model} pctOnly />}
      <PopScore card={card} model={model} />
      {r && <span className="pop-why">{breakdownText(r)}</span>}
    </li>
  )
}

/** 'auto' = watching: Live while reads keep coming, Paused after 5s without one. */
export type LiveKind = 'live' | 'done' | 'paused' | 'auto'
/** No read for this long: the Live dot turns to Paused (a throttled tab). */
export const PAUSED_AFTER_MS = 5000

export function PopLive({ kind }: { kind: LiveKind }) {
  if (kind === 'auto') return <PopLiveAuto />
  const label = kind === 'live' ? 'Live' : kind === 'done' ? 'Done' : 'Paused'
  return (
    <span className={`pop-live pop-live--${kind}`} title={kind === 'live' ? 'Reads the log every second' : undefined}>
      <i aria-hidden="true" />
      {label}
    </span>
  )
}

/** The once-a-second Paused check lives here, so only the dot re-renders, on the pop-up's own timer. */
function PopLiveAuto() {
  const live = useLiveDraft()
  const host = useHostWindow()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = host.setInterval(() => setNow(Date.now()), 1000)
    return () => host.clearInterval(t)
  }, [host])
  const recent = live.lastReadAt != null && now - live.lastReadAt < PAUSED_AFTER_MS
  return <PopLive kind={recent ? 'live' : 'paused'} />
}

export function PopHeader({ where, fresh, live }: { where: string; fresh: boolean; live: LiveKind }) {
  return (
    <header className="pop-hd">
      <span className="pop-where">{where}</span>
      {fresh && <span className="pop-new">New pack</span>}
      <PopLive kind={live} />
    </header>
  )
}

/** "Your colours: R 8 · W 5 · not counted 3": letters with counts, never colour alone. */
export function YoursLine({ model }: { model: DraftModel }) {
  const { colours: y, rows } = model
  if (!rows.length) return <p className="pop-yours">No picks yet: every colour is open</p>
  const nc = y.notCounted > 0 ? ` · not counted ${y.notCounted}` : ''
  if (!y.order.length) return <p className="pop-yours">Your colours: none counted yet{nc}</p>
  return (
    <p className="pop-yours">
      Your colours: <b>{y.order.map((c) => `${c} ${y.counts[c]}`).join(' · ')}</b>
      {y.counted === 1 && <span className="pop-reg"> (1 pick)</span>}
      {nc}
    </p>
  )
}

/** The colour lane: counted picks by colour (decoration; the line says the same in words). */
export function PopLane({ model }: { model: DraftModel }) {
  const y = model.colours
  return (
    <div className="pop-lane" aria-hidden="true">
      {y.order.map((c) => <i key={c} className={`pop-lane--${c}`} style={{ flexGrow: y.counts[c] }} />)}
    </div>
  )
}

/** Bars for 1, 2, 3, 4, 5, 6+ mana. */
export function PopCurve({ cards, label, tall, gaps = [] }: { cards: Parameters<typeof curveCounts>[0]; label: string; tall?: boolean; gaps?: readonly number[] }) {
  const counts = curveCounts(cards)
  const max = Math.max(1, ...counts)
  // `gaps`: mana values (1 to 6) the picks are short at; said in words too, never by the bar's look alone.
  const short = gaps.length ? `; short at ${gaps.map((v) => MV_LABELS[v - 1]).join(', ')}` : ''
  const spoken = counts.some(Boolean) ? `${label}: ${counts.map((n, i) => (n ? `${n} at ${MV_LABELS[i]}` : '')).filter(Boolean).join(', ')}${short}` : `${label}: none yet`
  return (
    <div className={`pop-curve ${tall ? 'pop-curve--tall' : ''}`} role="img" aria-label={spoken}>
      {counts.map((n, i) => (
        <div key={MV_LABELS[i]} className={gaps.includes(i + 1) ? 'pop-gap' : undefined}>
          <b style={{ height: `max(2px, ${Math.round((n / max) * 100)}%)` }} />
          <small>{MV_LABELS[i]}</small>
        </div>
      ))}
    </div>
  )
}

/** The mana values your counted picks are short at (from the third spell on). */
export function curveGaps(model: DraftModel): number[] {
  const ctx = model.context
  return ctx.picks >= 3 ? [1, 2, 3, 4, 5, 6].filter((v) => ctx.isGap(v)) : []
}

/** "9 creatures · 2 removal · short at 2": what the counted picks hold, and where the curve is thin. */
export function PoolLine({ model }: { model: DraftModel }) {
  const ctx = model.context
  if (!ctx.picks) return null
  const gaps = curveGaps(model)
  return (
    <p className="pop-pool">
      {ctx.creatures} creature{ctx.creatures === 1 ? '' : 's'} · {ctx.removal} removal · {ctx.others} other spell{ctx.others === 1 ? '' : 's'}
      {gaps.length > 0 && <> · <span className="pop-short">short at {gaps.map((v) => MV_LABELS[v - 1]).join(', ')}</span></>}
    </p>
  )
}

export const Chevron = ({ left }: { left?: boolean }) => (
  <svg className="pop-chev" viewBox="0 0 12 12" aria-hidden="true"><path d={left ? 'M7.5 2.5 4 6l3.5 3.5' : 'M4.5 2.5 8 6 4.5 9.5'} /></svg>
)

/** The tracker box at the top: your colours, Your picks ›, then the lane and (regular) the curve. */
export const PopTracker = forwardRef<HTMLButtonElement, { model: DraftModel; onPicks?: () => void; curve?: boolean }>(function PopTracker({ model, onPicks, curve = true }, ref) {
  return (
    <section className="pop-track" aria-label="Your colours">
      <YoursLine model={model} />
      {onPicks && model.rows.length > 0 && (
        <button ref={ref} type="button" className="pop-picks-link" onClick={onPicks}>Your picks <Chevron /></button>
      )}
      <div className={`pop-lc ${curve ? '' : 'pop-lc--lane'}`}>
        <PopLane model={model} />
        {curve && <div className="pop-reg"><PopCurve cards={model.counted} label="Counted picks by mana value" gaps={curveGaps(model)} /></div>}
      </div>
      <div className="pop-reg pop-track-pool"><PoolLine model={model} /></div>
    </section>
  )
})

/** One polite announcement per new pick (the message is set by the panel, 400ms after the pack shows). */
export function PopAnnouncer({ message }: { message: string }) {
  return <p className="visually-hidden" aria-live="polite" aria-atomic="true">{message}</p>
}

