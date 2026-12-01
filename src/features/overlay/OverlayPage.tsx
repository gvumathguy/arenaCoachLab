import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { CardName } from '../../components/CardName'
import { cardType } from '../../core/cards/cardInfo'
import { rankPack } from '../../core/log/draftLog'
import { LiveDraft } from '../../core/services/liveDraft'
import { useCards, usePlan, useRatings, useServices, useSettings } from '../../core/services/appServices'
import { cardQuality } from '../../core/services/ratingsService'
import type { CardRating, SetRatings } from '../../core/draft/ratingsAggregate'
import { BASIC_NAME, DEFAULT_LANDS, MAX_LANDS, MIN_LANDS, buildToArena, clampLands, curveCenter, suggestBuild, type PoolCard } from '../../core/draft/landPlan'
import { copyText } from '../../core/download'
import { MANA, sortColors } from '../../core/mana'
import { MANA_ORDER } from '../../core/models'
import { ManaCost } from '../decks/DeckList'
import { useState } from 'react'
import { ConnectLog } from '../sync/ConnectLog'
import { FREE } from '../../core/billing/tiers'
import { ProLock } from '../account/ProLock'
import '../formats.css'
import '../settings/settings.css'
import './overlay.css'

/** The Limited overlay: watches Player.log while you draft and ranks the pack on screen. */
export function OverlayPage() {
  const billing = usePlan()
  const entitled = billing.has('limited_overlay')
  return (
    <section className="container fmt">
      <header className="fmt__head">
        <p className="eyebrow">Overlay</p>
        <h1>Limited overlay</h1>
        <p className="fmt__lede">Keep this open beside Arena while you draft: it reads the log every second and ranks the pack on screen. (The live app still lists the overlay as coming soon.)</p>
      </header>
      {!entitled && <ProLock compact title="Free: the overlay ranks the first pick of each pack">Pro ranks every pick and suggests your 40 with the land split.</ProLock>}
      <LiveOverlay full={entitled} />
    </section>
  )
}

function LiveOverlay({ full }: { full: boolean }) {
  const { logs } = useServices()
  const cards = useCards()
  const live = useMemo(() => new LiveDraft(logs), [logs])
  useSyncExternalStore(live.subscribe, live.snapshot)
  useEffect(() => {
    live.start()
    return () => live.stop()
  }, [live])
  const s = live.state()
  const { settings } = useServices()
  const lands = clampLands(useSettings().limitedLands ?? DEFAULT_LANDS)
  const ratings = useRatings(s?.setCode)
  // Cards the bundled list doesn't know yet (the newest set): look them up so names and costs show.
  const unknown = s ? [...s.pack, ...s.picked].filter((id) => !cards.byId(id)) : []
  const unknownKey = [...new Set(unknown)].join(',')
  useEffect(() => {
    if (unknownKey) void cards.resolve(unknownKey.split(',').map(Number))
  }, [unknownKey, cards])
  const info = (grpId: number): PoolCard => {
    const c = cards.byId(grpId)
    return { grpId, name: c?.name ?? `Card #${grpId}`, colors: c?.colors ?? [], manaValue: c?.manaValue, manaCost: c?.manaCost, type: cardType(c?.typeLine) }
  }
  const ratingOf = (c: PoolCard) => ratings?.cards[c.name] ?? ratings?.cards[c.name.split(' // ')[0]]
  const quality = (c: PoolCard) => cardQuality(ratingOf(c), ratings?.baseline)
  if (live.status === 'no-source' || live.status === 'needs-permission') {
    return (
      <div className="panel-card">
        <p>{live.status === 'no-source' ? 'Connect the MTGA folder so the overlay can follow the log as it grows.' : 'Press Sync once on the dashboard so the browser can read the folder again.'}</p>
        <ConnectLog compact />
      </div>
    )
  }
  if (!s) return <div className="panel-card"><p className="badge badge--live">Watching</p><p>Waiting for a draft. Start a Draft or Sealed event in Arena; the pack appears here.</p></div>
  const picked = s.picked.map(info)
  const ranked = rankPack(s.pack.map(info), picked, { lands, quality })
  const colorCount = new Map<string, number>()
  for (const p of picked) for (const c of p.colors) colorCount.set(c, (colorCount.get(c) ?? 0) + 1)
  return (
    <div className="overlay-live">
      <div className="panel-card">
        <p className="eyebrow">{s.sealed ? 'Sealed pool' : `${s.setCode ?? 'Draft'} · Pack ${s.packNumber}, pick ${s.pickNumber}`}</p>
        <RatingsCredit ratings={ratings} set={s.setCode} />
        {s.complete ? (
          <p>{s.sealed ? `Your pool: ${picked.length} cards.` : `Draft complete: ${picked.length} cards picked.`} Build your deck in Arena; the games will show under Limited after a Sync.</p>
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
      {full ? <BuildPanel picked={picked} lands={lands} quality={quality} onLands={(n) => settings.set({ limitedLands: clampLands(n) })} /> : (
        <div className="panel-card overlay-build"><h2 className="panel-card__h">Your build</h2><ProLock compact title="Your suggested 40 is part of Pro">Land count, playables against slots, the basics split and Copy for Arena.</ProLock></div>
      )}
      <div className="panel-card">
        <h2 className="panel-card__h">Your picks <span className="num muted">{picked.length}</span></h2>
        <p className="muted">{[...colorCount].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join(' · ') || 'No picks yet'}</p>
        <ul className="overlay-pool">{picked.slice(-15).reverse().map((c, i) => <li key={`${c.grpId}-${i}`}><CardName name={c.name} grpId={c.grpId} /></li>)}</ul>
      </div>
    </div>
  )
}

/** Your build: the land count (17 to start), playables against the slots it leaves, and the suggested 40. */
function BuildPanel({ picked, lands, quality, onLands }: { picked: PoolCard[]; lands: number; quality: (c: PoolCard) => number; onLands: (n: number) => void }) {
  const b = suggestBuild(picked, lands, quality)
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

/**
 * Credit for the numbers, kept visible at the top as 17Lands' usage guidelines ask:
 * where they come from, a link, and what this set has (win rates or pick order only).
 */
function RatingsCredit({ ratings, set }: { ratings?: SetRatings; set?: string }) {
  if (!ratings) return <p className="ratings-credit muted">{set ? `No card ratings for ${set} yet: ranking by colors and curve.` : 'Ranking by colors and curve.'}</p>
  return (
    <p className="ratings-credit">
      Card ratings from <a href={ratings.sourceUrl} target="_blank" rel="noreferrer noopener">17Lands</a> public data
      <span className="muted"> · {ratings.set} {ratings.event.replace(/([a-z])([A-Z])/g, '$1 $2')} · {ratings.baseline != null ? `${ratings.games.toLocaleString()} games` : 'pick order only so far'} · updated {ratings.datasetUpdated ?? ratings.builtAt}</span>
    </p>
  )
}
