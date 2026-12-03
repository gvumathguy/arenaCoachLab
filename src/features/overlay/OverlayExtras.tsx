import { useState } from 'react'
import { useDataSource, useMatches, useOverlayUsage, useServices, useSettings } from '../../core/services/appServices'
import type { OverlayLayout } from '../../core/services/settingsStore'
import { nowMs } from '../../core/clock'
import { overlayUsage, type RunResults } from '../../core/draft/overlayUsage'
import { usePopout } from './popout/PopoutProvider'

const LAYOUTS: [OverlayLayout, string][] = [['auto', 'Auto'], ['one', 'One screen'], ['two', 'Two screens']]

/**
 * One screen or two (live app: `_Layout` and `_OneScreenTip`): the pop-up opens
 * small for a corner over Arena, or full size beside it. On one screen Arena
 * must be windowed, or the pop-up can't sit on top of it.
 */
export function LayoutRow() {
  const { settings } = useServices()
  const s = useSettings()
  const pop = usePopout()
  if (!pop.supported) return null
  const layout = s.overlayLayout ?? 'auto'
  const found = pop.screens == null ? 'Auto' : pop.screens === 1 ? 'Auto (one screen found)' : `Auto (${pop.screens} screens found)`
  return (
    <div className="ovl-layout">
      <div className="ovl-layout__row">
        <span className="ovl-layout__label" id="ovl-layout-l">Screens</span>
        <div className="ovl-seg" role="group" aria-labelledby="ovl-layout-l">
          {LAYOUTS.map(([value, label]) => (
            <button key={value} type="button" className="ovl-seg__b" aria-pressed={layout === value} onClick={() => settings.set({ overlayLayout: value })}>{value === 'auto' ? found : label}</button>
          ))}
        </div>
        <span className="muted">{pop.compact ? 'Opens small, for a corner on top of Arena. It reopens at the size you leave it.' : 'Opens full size, to put beside Arena or on your other screen.'}</span>
      </div>
      {pop.compact && !s.oneScreenTipSeen && (
        <div className="ovl-tip" role="note">
          <p><strong>Playing on one screen?</strong> Set Arena to Windowed or Borderless (Options › Graphics), so the overlay stays on top. On a Mac, don’t use macOS full screen (the green button).</p>
          <button type="button" className="chip chip--sm" onClick={() => settings.set({ oneScreenTipSeen: true })}>Got it</button>
        </div>
      )}
    </div>
  )
}

const PERIODS: [string, number | null][] = [['All time', null], ['90 days', 90], ['30 days', 30]]
const pct = (v: number | null) => (v == null ? '—' : `${Math.round(v * 100)}%`)
const DAY = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

/**
 * "Your overlay" (live app: `_UsageDashboard`): how much the overlay was used,
 * how often you took its pick, and how overlay-assisted drafts did against the
 * rest. Counted on this device; nothing is sent anywhere.
 */
export function UsagePanel() {
  const { decks, facts } = useServices()
  const usage = useOverlayUsage()
  useMatches() // re-renders after a Sync, before the runs are read
  const demo = useDataSource() === 'demo'
  const [days, setDays] = useState<number | null>(null)
  const from = days == null ? undefined : new Date(nowMs() - days * 86_400_000)
  // Demo games are made up: the overlay's own drafts are never compared with them.
  const u = overlayUsage(usage.drafts(), demo ? [] : decks.listRuns(), { pendingOpens: usage.pendingOpens(), from })
  const none = u.drafts.length === 0 && u.opens === 0
  return (
    <section className="panel-card ovl-usage" aria-labelledby="ovl-usage-h">
      <div className="ovl-usage__head">
        <h2 className="panel-card__h" id="ovl-usage-h">Your overlay</h2>
        <div className="ovl-seg" role="group" aria-label="Period">
          {PERIODS.map(([label, d]) => <button key={label} type="button" className="ovl-seg__b" aria-pressed={days === d} onClick={() => setDays(d)}>{label}</button>)}
        </div>
      </div>
      {none ? (
        <p className="muted">No drafts yet. Draft with the overlay open and your numbers show here. Counted on this device only.</p>
      ) : (
        <>
          <dl className="ovl-stats">
            <div><dt>Times opened</dt><dd className="num">{u.opens}</dd></div>
            <div><dt>Drafts assisted</dt><dd className="num">{u.drafts.length}</dd></div>
            <div><dt>Packs shown</dt><dd className="num">{u.packs}</dd></div>
            <div><dt>Picks made</dt><dd className="num">{u.picks}</dd></div>
            <div><dt>Took the top pick</dt><dd className="num">{pct(u.topRate)}</dd></div>
            <div><dt>Took a top or strong pick</dt><dd className="num">{pct(u.strongRate)}</dd></div>
          </dl>
          {!demo && <div className="ovl-usage__vs"><Results label="With the overlay" r={u.assisted} /><Results label="Without it" r={u.unassisted} /></div>}
          <p className="muted ovl-usage__foot">
            {u.lastUsed ? `Last used ${DAY.format(new Date(u.lastUsed))}. ` : ''}
            {u.bySet.length > 0 && `By set: ${u.bySet.map(([set, n]) => `${facts?.setName(set) ?? set} ${n}`).join(' · ')}. `}
            Counted on this device only.
          </p>
        </>
      )}
    </section>
  )
}

function Results({ label, r }: { label: string; r: RunResults }) {
  return (
    <div className="ovl-vs">
      <h3 className="ovl-vs__h">{label}</h3>
      {r.runs === 0 ? (
        <p className="muted">No draft runs yet.</p>
      ) : (
        <p>
          <span className="num ovl-vs__big">{pct(r.winRate)}</span> of matches won · <span className="num">{r.avgWins?.toFixed(1)}</span> wins a run · <span className="num">{r.runs}</span> run{r.runs === 1 ? '' : 's'} · <span className="num">{r.trophies}</span> {r.trophies === 1 ? 'trophy' : 'trophies'}
        </p>
      )}
    </div>
  )
}
