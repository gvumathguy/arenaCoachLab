import { useState, useSyncExternalStore } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { PackArt } from '../../components/HeaderArt'
import { CardName } from '../../components/CardName'
import { rankPack } from '../../core/log/draftLog'
import { usePlan, useServices } from '../../core/services/appServices'
import type { CardRating } from '../../core/draft/ratingsAggregate'
import { BASIC_NAME, DEFAULT_LANDS, MAX_LANDS, MIN_LANDS, buildToArena, clampLands, curveCenter, suggestBuild, type PoolCard } from '../../core/draft/landPlan'
import type { ManaColor } from '../../core/models'
import { copyText } from '../../core/download'
import { MANA, sortColors } from '../../core/mana'
import { MANA_ORDER } from '../../core/models'
import { ManaCost } from '../decks/DeckList'
import { ConnectLog } from '../sync/ConnectLog'
import { FREE } from '../../core/billing/tiers'
import { ProLock } from '../account/ProLock'
import { GAME_UNKNOWN, GameTracker, KeepTrackerSwitch, gameLabel, useTracksGames, waitingForGameNote } from './GameTracker'
import { RatingsCredit } from './RatingsCredit'
import { useDraftModel } from './useDraftModel'
import { useAcquireLiveDraft, useLiveDraft, useOverlayFlow, usePopout } from './popout/PopoutProvider'
import '../../components/chip.css'
import '../sync/sync.css'
import '../formats.css'
import '../settings/settings.css'
import './overlay.css'

/** The Limited overlay: watches Player.log while you draft and ranks the pack on screen. */
export function OverlayPage() {
  const billing = usePlan()
  const entitled = billing.has('limited_overlay')
  return (
    <section className="container fmt">
      <PageHeader title="Limited overlay" sub="Live draft help" lede="Keep this open beside Arena while you draft: it reads the log every second and ranks the pack on screen." art={<PackArt />} />
      <PopoutRow />
      <KeepTrackerSwitch />
      {!entitled && <ProLock compact title="Free: the overlay ranks the first pick of each pack">Pro ranks every pick and suggests your 40 with the land split.</ProLock>}
      <LiveOverlay full={entitled} />
    </section>
  )
}

/** Pop out (the small always-on-top window), its open state, or why this browser can't. */
function PopoutRow() {
  const pop = usePopout()
  if (!pop.supported) return <p className="muted overlay-popout">Pop-out needs Chrome or Edge on a computer. Here, keep this page beside Arena.</p>
  return (
    <div className="overlay-popout">
      {pop.open ? (
        <>
          <span className="muted">The overlay is open in its own window.</span>
          <button type="button" className="chip chip--sm" onClick={pop.close}>Close pop-up</button>
        </>
      ) : (
        <>
          <button type="button" className="chip chip--sm connect__primary" onClick={() => void pop.openWindow()}>{pop.canReopen ? 'Reopen pop-up' : 'Pop out'}</button>
          <span className="muted">{pop.canReopen ? 'Your event is still on: the pop-up picks up where it was.' : 'A small window that stays on top of Arena while you draft.'}</span>
        </>
      )}
      {pop.error && <p className="overlay-popout__error" role="alert">{pop.error}</p>}
    </div>
  )
}

function LiveOverlay({ full }: { full: boolean }) {
  const live = useLiveDraft()
  useAcquireLiveDraft()
  useSyncExternalStore(live.subscribe, live.snapshot)
  const s = live.state()
  const { settings } = useServices()
  const model = useDraftModel(s)
  const flow = useOverlayFlow()
  const tracks = useTracksGames()
  const { ratings, lands, quality } = model
  const ratingOf = model.rating
  if (live.status === 'no-source' || live.status === 'needs-permission') {
    return (
      <div className="panel-card">
        <p>{live.status === 'no-source' ? 'Connect the MTGA folder so the overlay can follow the log as it grows.' : 'Press Sync once on the dashboard so the browser can read the folder again.'}</p>
        <ConnectLog compact />
      </div>
    )
  }
  if (flow.stage === 'tracking' && flow.game) {
    return (
      <div className="panel-card overlay-tracker">
        <p className="eyebrow">{gameLabel(flow.game)}</p>
        <GameTracker game={flow.game} names="link" />
      </div>
    )
  }
  if (flow.stage === 'game-unknown') return <div className="panel-card"><p className="badge badge--live">Watching</p><p><strong>{GAME_UNKNOWN.title}.</strong> {GAME_UNKNOWN.body}</p></div>
  if (flow.stage === 'waiting-game') return <div className="panel-card"><p className="badge badge--live">Watching</p><p>Waiting for your next game. {waitingForGameNote(tracks).replace(/This window/g, 'The pop-up')}</p></div>
  if (!s) return <div className="panel-card"><p className="badge badge--live">Watching</p><p>Waiting for a draft. Start a Draft or Sealed event in Arena; the pack appears here.</p></div>
  const picked = model.picks
  // Your colours come from the counted picks, as in the pop-up (set-aside and late picks don't steer).
  const ranked = rankPack(model.pack, model.counted, { lands, quality })
  const y = model.colours
  return (
    <div className="overlay-live">
      <div className="panel-card">
        <p className="eyebrow">{s.sealed ? 'Sealed pool' : `${s.setCode ?? 'Draft'} · Pack ${s.packNumber}, pick ${s.pickNumber}`}</p>
        <RatingsCredit ratings={ratings} set={s.setCode} />
        {s.complete ? (
          <p>{s.sealed ? `Your pool: ${picked.length} cards.` : `Draft complete: ${picked.length} cards picked.`} Build your deck in Arena; the games will show under Limited after a Sync.{' '}
            {full && <button type="button" className="connect__link" onClick={() => flow.complete()}>{tracks ? 'Complete: start tracking games' : 'Complete'}</button>}</p>
        ) : !full && (s.sealed || !FREE.overlayPicks.includes(s.pickNumber)) ? (
          <ProLock compact title={s.sealed ? 'Sealed pool help is part of Pro' : `Pick ${s.pickNumber}: live pick help is part of Pro`}>{s.sealed ? 'Pro ranks your pool and suggests the 40.' : 'Free ranks the first pick of each pack; the next pack’s first pick is free again.'}</ProLock>
        ) : ranked.length ? (
          <ol className="overlay-picks" aria-label="Pack, best first">
            {ranked.map((c, i) => (
              <li key={`${c.grpId}-${i}`} className={c.fits ? '' : 'is-off'}>
                <span className={`dot dot--${c.colors[0] ?? 'C'}`} aria-hidden="true" />
                <CardName name={c.name} grpId={c.grpId} />
                <span className="muted">{[statOf(ratingOf(c)), c.fits ? '' : 'off-color'].filter(Boolean).join(' · ') || (c.fits ? 'fits' : '')}</span>
              </li>
            ))}
          </ol>
        ) : <p className="muted">Between packs…</p>}
        <p className="muted overlay-note">
          Order: {ratings?.baseline != null ? 'win rate when drawn' : ratings ? 'how early 17Lands players pick it' : 'card type'}, your colors, and the curve for {lands} lands (centered near {curveCenter(lands)} mana).
        </p>
      </div>
      {full ? <BuildPanel picked={picked} colors={model.buildColours} lands={lands} quality={quality} onLands={(n) => settings.set({ limitedLands: clampLands(n) })} /> : (
        <div className="panel-card overlay-build"><h2 className="panel-card__h">Your build</h2><ProLock compact title="Your suggested 40 is part of Pro">Land count, playables against slots, the basics split and Copy for Arena.</ProLock></div>
      )}
      <div className="panel-card">
        <h2 className="panel-card__h">Your picks <span className="num muted">{picked.length}</span></h2>
        <p className="muted">{!picked.length ? 'No picks yet' : `Your colours: ${y.order.map((c) => `${c} ${y.counts[c]}`).join(' · ') || 'none counted yet'}${y.notCounted ? ` · not counted ${y.notCounted}` : ''}`}</p>
        <ul className="overlay-pool">{picked.slice(-15).reverse().map((c, i) => <li key={`${c.grpId}-${i}`}><CardName name={c.name} grpId={c.grpId} /></li>)}</ul>
      </div>
    </div>
  )
}

/** Your build: the land count (17 to start), playables against the slots it leaves, and the suggested 40. */
function BuildPanel({ picked, colors, lands, quality, onLands }: { picked: PoolCard[]; colors: ManaColor[]; lands: number; quality: (c: PoolCard) => number; onLands: (n: number) => void }) {
  const b = suggestBuild(picked, lands, quality, colors)
  const [msg, setMsg] = useState('')
  const basics = MANA_ORDER.filter((c) => b.basics[c])
  return (
    <div className="panel-card overlay-build">
      <h2 className="panel-card__h">Your build</h2>
      <div className="land-ctl" role="group" aria-label="Lands in your build">
        <button type="button" className="chip chip--sm" aria-label="Fewer lands" disabled={lands <= MIN_LANDS} onClick={() => onLands(lands - 1)}>−</button>
        <output aria-live="polite"><span className="num">{lands}</span> lands · <span className="num">{b.needed}</span> spells</output>
        <button type="button" className="chip chip--sm" aria-label="More lands" disabled={lands >= MAX_LANDS} onClick={() => onLands(lands + 1)}>+</button>
        {lands !== DEFAULT_LANDS && <button type="button" className="connect__link" onClick={() => onLands(DEFAULT_LANDS)}>Back to 17</button>}
      </div>
      <p className="muted" style={{ margin: 0 }}>
        {b.colors.length ? <>In <strong>{sortColors(b.colors).map((c) => MANA[c].name).join('-')}</strong>: </> : null}
        <span className="num">{b.playables}</span> playables for <span className="num">{b.needed}</span> slots{b.short ? ` · ${b.short} short` : ' · full deck'}
      </p>
      {b.spells.length > 0 && (
        <>
          <ul className="overlay-build__list" aria-label="Suggested spells">
            {b.spells.map((c, i) => (
              <li key={`${c.grpId}-${i}`}><CardName name={c.name} grpId={c.grpId} className="decklist__name" /><ManaCost cost={c.manaCost} /></li>
            ))}
          </ul>
          <p className="overlay-build__lands">{basics.map((c) => `${b.basics[c]} ${BASIC_NAME[c]}`).join(' · ') || 'No basics yet'}</p>
          <div className="settings__row">
            <button type="button" className="chip chip--sm" onClick={async () => setMsg((await copyText(buildToArena(b))) ? 'Copied: in Arena, import it into your deck.' : 'Copy was blocked here.')}>Copy for Arena</button>
            <span role="status" className="muted">{msg}</span>
          </div>
        </>
      )}
    </div>
  )
}

/** "GIH 63.4%" (win rate when drawn) or "ATA 2.1" (average pick), for a pack row. */
function statOf(r?: CardRating): string {
  if (r?.gih != null) return `${(r.gih * 100).toFixed(1)}% when drawn`
  if (r?.ata != null) return `picked ${r.ata.toFixed(1)} on avg`
  return ''
}
