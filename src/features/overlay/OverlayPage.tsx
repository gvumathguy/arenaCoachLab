import { useState, useSyncExternalStore } from 'react'
import { PLAN_NAMES } from '../../core/billing/products'
import { PageHeader } from '../../components/PageHeader'
import { PackArt } from '../../components/HeaderArt'
import { CardName } from '../../components/CardName'
import { useLogFolder, usePlan, useServices } from '../../core/services/appServices'
import { detectOs } from '../../core/services/logSource'
import { overlayNotice } from '../../core/draft/overlayNotice'
import { breakdownOf, type PickRank } from '../../core/draft/pickScore'
import type { SuggestedDeck } from '../../core/draft/deckBuilder'
import type { CardRating } from '../../core/draft/ratingsAggregate'
import { BASIC_NAME, DEFAULT_LANDS, MAX_LANDS, MIN_LANDS, buildToArena, clampLands, suggestBuild, type Build } from '../../core/draft/landPlan'
import { copyText } from '../../core/download'
import { MANA, sortColors } from '../../core/mana'
import { MANA_ORDER } from '../../core/models'
import { ManaCost } from '../decks/DeckList'
import { ConnectLog } from '../sync/ConnectLog'
import { FREE } from '../../core/billing/tiers'
import { ProLock } from '../account/ProLock'
import { GAME_UNKNOWN, GameTracker, KeepTrackerSwitch, gameLabel, useTracksGames, waitingForGameNote } from './GameTracker'
import { RatingsCredit } from './RatingsCredit'
import { SetPicker } from './SetPicker'
import { LayoutRow, UsagePanel } from './OverlayExtras'
import { PoolLine } from './popout/PopParts'
import { sideboardLine } from './popout/PopoutPanel'
import { useDraftModel, type DraftModel } from './useDraftModel'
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
      <LayoutRow />
      <KeepTrackerSwitch />
      <p className="muted ovl-only">It only shows information. It never clicks or picks for you.</p>
      {!entitled && <ProLock compact title="Free: the overlay ranks the first pick of each pack">{PLAN_NAMES.pro} ranks every pick and suggests your 40 with the land split.</ProLock>}
      <LiveOverlay full={entitled} />
      <SetPickerForDraft />
      <UsagePanel />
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

/** "Choose your set", told which set the log names (when a draft is being followed). */
function SetPickerForDraft() {
  const live = useLiveDraft()
  useSyncExternalStore(live.subscribe, live.snapshot)
  return <SetPicker logSet={live.state()?.setCode} />
}

function LiveOverlay({ full }: { full: boolean }) {
  const live = useLiveDraft()
  useAcquireLiveDraft()
  useSyncExternalStore(live.subscribe, live.snapshot)
  const s = live.state()
  const { settings } = useServices()
  const model = useDraftModel(s)
  const flow = useOverlayFlow()
  const tracks = useTracksGames(flow.freeGameUsed)
  const entitledNow = usePlan().has('limited_overlay')
  const { ratings } = model
  const ratingOf = model.rating
  const folder = useLogFolder()
  const [refused, setRefused] = useState(false)
  const notice = overlayNotice(live.status, live.detailedLogs, { folder: folder.name, mac: detectOs() === 'mac' })
  if (notice && live.status !== 'watching') {
    // The log can't be followed: why, and the fix in place.
    return (
      <div className="panel-card ovl-notice" role="alert">
        <p><strong>{notice.title}.</strong> {notice.body}</p>
        {notice.fix === 'reconnect' && (
          <div className="settings__row">
            <button type="button" className="chip chip--sm connect__primary" onClick={async () => setRefused(!(await live.reconnect()))}>Reconnect log folder</button>
            <span className="muted">{refused ? 'Chrome didn’t give access to the log folder. Try again, or press Sync in the top bar.' : 'Chrome asks once; choose Allow.'}</span>
          </div>
        )}
        <ConnectLog compact />
      </div>
    )
  }
  const logsOff = notice ? <div className="panel-card ovl-notice" role="alert"><p><strong>{notice.title}.</strong> {notice.body}</p></div> : null
  if (flow.stage === 'tracking' && flow.game) {
    return (
      <div className="panel-card overlay-tracker">
        <p className="eyebrow">{gameLabel(flow.game)}</p>
        <GameTracker game={flow.game} names="link" free={!entitledNow} />
      </div>
    )
  }
  if (flow.stage === 'game-unknown') return <div className="panel-card"><p className="badge badge--live">Watching</p><p><strong>{GAME_UNKNOWN.title}.</strong> {GAME_UNKNOWN.body}</p></div>
  if (flow.stage === 'waiting-game') return <div className="panel-card"><p className="badge badge--live">Watching</p><p>Waiting for your next game. {waitingForGameNote(tracks, !entitledNow && flow.freeGameUsed).replace(/This window/g, 'The pop-up')}</p></div>
  if (!s) return <>{logsOff}<div className="panel-card"><p className="badge badge--live">Watching</p><p>Waiting for a draft. Start a Draft or Sealed event in Arena; the pack appears here.</p></div></>
  const picked = model.picks
  // The pick score: card quality and what your counted picks need (set-aside and late picks don't steer).
  const ranked = model.ranked
  const y = model.colours
  return (
    <>
    {logsOff}
    <div className="overlay-live">
      <div className="panel-card">
        <p className="eyebrow">{s.sealed ? 'Sealed pool' : `${model.setCode ?? 'Draft'} · Pack ${s.packNumber}, pick ${s.pickNumber}`}</p>
        <RatingsCredit ratings={ratings} set={model.setCode} />
        {s.complete ? (
          <p>{s.sealed ? `Your pool: ${picked.length} cards.` : `Draft complete: ${picked.length} cards picked.`} Build your deck in Arena; the games will show under Limited after a Sync in the top bar.{' '}
            {full && <button type="button" className="connect__link" onClick={() => flow.complete()}>{tracks ? 'Complete: start tracking games' : 'Complete'}</button>}</p>
        ) : !full && (s.sealed || !FREE.overlayPicks.includes(s.pickNumber)) ? (
          <ProLock compact title={s.sealed ? `Sealed pool help is part of ${PLAN_NAMES.pro}` : `Pick ${s.pickNumber}: live pick help is part of ${PLAN_NAMES.pro}`}>{s.sealed ? `${PLAN_NAMES.pro} ranks your pool and suggests the 40.` : 'Free ranks the first pick of each pack; the next pack’s first pick is free again.'}</ProLock>
        ) : ranked.length ? (
          <ol className="overlay-picks" aria-label="Pack, best first">
            {ranked.map((r, i) => <PackRow key={`${r.card.grpId}-${i}`} r={r} stat={statOf(ratingOf(r.card))} />)}
          </ol>
        ) : <p className="muted">Between packs…</p>}
        <p className="muted overlay-note">
          Pick score, 0 to 100: {model.estimated ? 'an estimate of the card’s quality (rarity, what it does, cost)' : 'the card’s win rate when drawn'}, plus or minus what your picks need: your colours, the curve, creatures, removal, and from pick 11 synergy with your pool. Press a score for what made it.
        </p>
      </div>
      {full ? <BuildPanel model={model} sealed={s.sealed} onLands={(n) => settings.set({ limitedLands: clampLands(n) })} /> : (
        <div className="panel-card overlay-build"><h2 className="panel-card__h">Your build</h2><ProLock compact title={`Your suggested 40 is part of ${PLAN_NAMES.pro}`}>Land count, playables against slots, the basics split and Copy for Arena.</ProLock></div>
      )}
      <div className="panel-card">
        <h2 className="panel-card__h">Your picks <span className="num muted">{picked.length}</span></h2>
        <p className="muted">{!picked.length ? 'No picks yet' : `Your colours: ${y.order.map((c) => `${c} ${y.counts[c]}`).join(' · ') || 'none counted yet'}${y.notCounted ? ` · not counted ${y.notCounted}` : ''}`}</p>
        <div className="ovl-poolline"><PoolLine model={model} /></div>
        <ul className="overlay-pool">{picked.slice(-15).reverse().map((c, i) => <li key={`${c.grpId}-${i}`}><CardName name={c.name} grpId={c.grpId} /></li>)}</ul>
      </div>
    </div>
    </>
  )
}

/** One card of the pack: its name, its win rate, and its pick score, which opens what made it. */
function PackRow({ r, stat }: { r: PickRank; stat: string }) {
  const [open, setOpen] = useState(false)
  const off = r.adjustments.some((a) => a.by < 0 && /^Off /.test(a.reason))
  const c = r.card
  return (
    <li className={`ovl-pick ovl-pick--${r.tier}`}>
      <span className={`dot dot--${c.colors[0] ?? 'C'}`} aria-hidden="true" />
      <span className="ovl-pick__name">
        <CardName name={c.name} grpId={c.grpId} />
        <span className="muted ovl-pick__stat">{[r.tier === 'top' ? 'Top pick' : '', stat || (r.estimate ? 'estimate' : ''), off ? 'off colour' : r.reasons[0] ?? ''].filter(Boolean).join(' · ')}</span>
      </span>
      <button type="button" className="ovl-score" aria-expanded={open} aria-label={`Pick score ${r.pickScore}: ${open ? 'hide' : 'show'} what made it`} onClick={() => setOpen((o) => !o)}>
        <span className="num">{r.pickScore}</span>
      </button>
      {open && (
        <ul className="ovl-why" aria-label={`What made ${c.name}’s pick score`}>
          {breakdownOf(r).map((l) => (
            <li key={l.label}><span>{l.label}{!l.signed && r.estimate ? ' (estimate)' : ''}</span><span className="num">{l.signed ? `${l.points < 0 ? '−' : '+'}${Math.abs(l.points)}` : l.points}</span></li>
          ))}
          <li className="ovl-why__sum"><span>Pick score</span><span className="num">{r.pickScore}</span></li>
        </ul>
      )}
    </li>
  )
}

/**
 * Your build: up to three suggested decks (best first, one per colour pair) with the plan in plain
 * words, sideboard picks and the land split. The land count is yours to change (17 to start).
 * Before the draft is done (or with too few spells), the plain build in your counted colours.
 */
function BuildPanel({ model, sealed, onLands }: { model: DraftModel; sealed: boolean; onLands: (n: number) => void }) {
  const { lands, decks } = model
  const [tab, setTab] = useState(0)
  const deck: SuggestedDeck | undefined = decks[Math.min(tab, decks.length - 1)]
  const b: Build = deck ?? suggestBuild(model.picks, lands, model.quality, model.buildColours)
  const [msg, setMsg] = useState('')
  const basics = MANA_ORDER.filter((c) => b.basics[c])
  return (
    <div className="panel-card overlay-build">
      <h2 className="panel-card__h">{decks.length ? `Suggested deck from your ${sealed ? 'sealed pool' : 'picks'}` : 'Your build'}</h2>
      {decks.length > 1 && (
        <div className="ovl-tabs" role="tablist" aria-label="Suggested decks">
          {decks.map((d, i) => <button key={d.title} type="button" role="tab" aria-selected={deck === d} className="ovl-seg__b" onClick={() => setTab(i)}>{i === 0 ? 'Best' : `Option ${i + 1}`} · {d.title}</button>)}
        </div>
      )}
      <div className="land-ctl" role="group" aria-label="Lands in your build">
        <button type="button" className="chip chip--sm" aria-label="Fewer lands" disabled={lands <= MIN_LANDS} onClick={() => onLands(lands - 1)}>−</button>
        <output aria-live="polite"><span className="num">{lands}</span> lands · <span className="num">{b.needed}</span> spells</output>
        <button type="button" className="chip chip--sm" aria-label="More lands" disabled={lands >= MAX_LANDS} onClick={() => onLands(lands + 1)}>+</button>
        {lands !== DEFAULT_LANDS && <button type="button" className="connect__link" onClick={() => onLands(DEFAULT_LANDS)}>Back to 17</button>}
      </div>
      {deck ? (
        <>
          <p style={{ margin: 0 }}><strong>{deck.name}</strong> <span className="muted">· {deck.why.replace(/^[WUBRG]+: /, '')}</span></p>
          {deck.landHint && <p className="muted" style={{ margin: 0 }}>{deck.landHint}</p>}
          <dl className="ovl-plan">
            {deck.synopsis.map(([head, text]) => <div key={head}><dt>{head}</dt><dd>{text}</dd></div>)}
          </dl>
        </>
      ) : (
        <p className="muted" style={{ margin: 0 }}>
          {b.colors.length ? <>In <strong>{sortColors(b.colors).map((c) => MANA[c].name).join('-')}</strong>: </> : null}
          <span className="num">{b.playables}</span> playables for <span className="num">{b.needed}</span> slots{b.short ? ` · ${b.short} short` : ' · full deck'}
        </p>
      )}
      {b.spells.length > 0 && (
        <>
          <ul className="overlay-build__list" aria-label="Suggested spells">
            {b.spells.map((c, i) => (
              <li key={`${c.grpId}-${i}`}><CardName name={c.name} grpId={c.grpId} className="decklist__name" /><ManaCost cost={c.manaCost} /></li>
            ))}
          </ul>
          <p className="overlay-build__lands">{basics.map((c) => `${b.basics[c]} ${BASIC_NAME[c]}`).join(' · ') || 'No basics yet'}</p>
          {deck && deck.sideboard.length > 0 && <p className="muted" style={{ margin: 0 }}><strong>Sideboard picks:</strong> {sideboardLine(deck)}</p>}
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
